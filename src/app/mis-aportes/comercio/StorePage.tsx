'use client';

import { MapPin, Pencil, ScanBarcode, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { RefObject, useEffect, useEffectEvent, useId, useRef, useState } from 'react';
import BottomNotice, { useNotice } from '@/components/BottomNotice';
import BranchMap from '@/components/BranchMap';
import ConfirmDialog from '@/components/ConfirmDialog';
import EditPriceDialog, {
  DELETE_PRICE_ATTR, deletePriceLabel, editPriceLabel, focusHeadingIfLost, PriceEdit, usePriceDelete,
} from '@/components/EditPriceDialog';
import EditProductDialog from '@/components/EditProductDialog';
import ProductImage from '@/components/ProductImage';
import { Chevron } from '@/components/SepaPriceTable';
import { useAuth } from '@/components/useAuth';
import { useNow } from '@/components/useNow';
import { useProductPhotos } from '@/components/useProductPhotos';
import { useSepaImages } from '@/components/useSepaImages';
import { useStartVisit } from '@/components/useStartVisit';
import { formatDate, formatDayMonth, formatMoney } from '@/lib/format';
import { Price, Product } from '@/lib/models';
import { isFromSepa } from '@/lib/product-form';
import {
  OwnStore, ownStores, storeCounts, storeDeleteBlockedReason, storeDeleteMessage, storePageUrl, storeProducts,
  StoreProduct,
} from '@/lib/own-stores';
import { productImageSrc } from '@/lib/photo';
import { mapStops, MapStop } from '@/lib/route';
import { filterProducts, useStore } from '@/lib/store';
import { BackLink, FilterField, OriginPill, ROW_DELETE_BUTTON, ROW_ICON_BUTTON, ShowMore } from '../ui';
import EditStoreDialog from './EditStoreDialog';

/** Productos que se muestran de entrada; "Ver N más" muestra el resto */
const FIRST = 20;
/** Con más productos que estos aparece el filtro */
const FILTER_FROM = 10;

const ACTION = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border px-4 font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2';

/** Página de un comercio propio (spec 40): sus datos, Editar, Mapa y Eliminar, y todos sus productos con sus precios */
export default function StorePage() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const products = useStore(s => s.products);
  const prices = useStore(s => s.prices);
  const cart = useStore(s => s.cart);
  const purchases = useStore(s => s.purchases);
  const now = useNow().getTime();
  const heading = useRef<HTMLHeadingElement>(null);
  const notice = useNotice(heading);
  const { show } = notice;
  // Borrar un precio puede dejar el comercio sin usos: el aviso con Deshacer vive acá, fuera de la vista del comercio
  const root = useRef<HTMLDivElement>(null);
  const removePrice = usePriceDelete(notice, root, heading);
  /** Clave nueva después de editar, hasta que la dirección la tenga (router.replace es asincrónico) */
  const [moved, setMoved] = useState<{ from: string; to: string } | null>(null);
  /** Se eliminó: no hay que mostrar "ya no está" mientras se sale */
  const [leaving, setLeaving] = useState(false);

  // Aviso que dejó Cargar en un comercio al terminar: "Cargaste N precios en <comercio>" (spec 41)
  const flash = useStore(s => s.flash);
  const setFlash = useStore(s => s.setFlash);
  const takeFlash = useEffectEvent((text: string) => {
    show(text);
    setFlash(null);
  });
  useEffect(() => {
    if (flash === null) return;
    const timer = setTimeout(() => takeFlash(flash));
    return () => clearTimeout(timer);
  }, [flash]);

  const param = searchParams.get('k') ?? '';
  const key = moved && moved.from === param ? moved.to : param;
  const stores = ownStores(prices, cart, purchases, now);
  const store = key ? stores.find(s => s.key === key) : undefined;

  if (leaving) return null;

  function saved(to: string) {
    show('Comercio actualizado');
    if (to === key) return;
    setMoved({ from: param, to });
    router.replace(storePageUrl(to), { scroll: false });
  }

  return (
    <div ref={root}>
      {store ? (
        <StoreView
          key={store.key}
          store={store}
          stores={stores}
          list={storeProducts(store.key, products, prices, cart, purchases)}
          notice={notice}
          heading={heading}
          onSaved={saved}
          onDeleted={() => setLeaving(true)}
          onDeletePrice={removePrice}
        />
      ) : (
        <div className="mx-auto max-w-2xl">
          <BackLink href="/mis-aportes">Mis aportes</BackLink>
          <div className="flex flex-col items-center py-12 text-center">
            <h1 ref={heading} tabIndex={-1} className="text-lg font-semibold text-gray-900 focus:outline-none">
              Este comercio ya no está en tus aportes
            </h1>
            <Link href="/mis-aportes" className="btn-secondary mt-5">Ir a Mis aportes</Link>
          </div>
        </div>
      )}
      <BottomNotice {...notice} />
    </div>
  );
}

interface ViewProps {
  store: OwnStore;
  stores: OwnStore[];
  list: StoreProduct[];
  notice: ReturnType<typeof useNotice>;
  /** El <h1>: recibe el foco si el aviso se va con el foco en Deshacer */
  heading: RefObject<HTMLHeadingElement | null>;
  onSaved: (key: string) => void;
  onDeleted: () => void;
  /** Borrar un precio con Deshacer (spec 42) */
  onDeletePrice: (price: Price, productName: string) => void;
}

function StoreView({ store, stores, list, notice, heading, onSaved, onDeleted, onDeletePrice }: ViewProps) {
  const router = useRouter();
  const auth = useAuth();
  const deleteStore = useStore(s => s.deleteStore);
  const setFlash = useStore(s => s.setFlash);
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [map, setMap] = useState<MapStop[] | null>(null);
  const reasonId = useId();
  const { begin, dialog } = useStartVisit();
  // Editar y borrar los precios del comercio y editar sus productos (spec 42)
  const [priceEdit, setPriceEdit] = useState<PriceEdit | null>(null);
  const [productEditId, setProductEditId] = useState<string | null>(null);
  const productEdit = productEditId ? list.find(sp => sp.product.id === productEditId)?.product ?? null : null;

  const { name, address, barrio } = store.store;
  const place = [address, barrio].filter(Boolean).join(', ');
  const stops = mapStops([store.store]);
  const reason = storeDeleteBlockedReason(store);

  function remove() {
    setDeleting(false);
    // Mientras se confirmaba pudo registrarse una compra en otra pestaña o llegar por la sincronización
    if (!deleteStore(store.key)) return;
    onDeleted();
    setFlash(`${name} eliminado`);
    router.replace('/mis-aportes');
  }

  const rowActions: RowActions = {
    edit: (price, productName) => setPriceEdit({ price, productName }),
    remove: onDeletePrice,
    editProduct: product => setProductEditId(product.id),
  };

  return (
    <div className="mx-auto max-w-2xl">
      <BackLink href="/mis-aportes">Mis aportes</BackLink>

      <header className="mb-4">
        <h1 ref={heading} tabIndex={-1} className="break-words text-3xl font-bold focus:outline-none">{name}</h1>
        {place && <p className="mt-1 break-words text-gray-700">{place}</p>}
        <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-gray-500">
          <OriginPill fromSepa={store.fromSepa} />
          <span>{storeCounts(store)}</span>
        </p>
      </header>

      <div className="mb-6 flex flex-wrap gap-2">
        {/* Cargar en un comercio (spec 41): también en una sucursal de Precios Claros */}
        <button type="button" onClick={() => begin(store.store)}
          className={`${ACTION} border-primary-700 bg-primary-700 text-white hover:bg-primary-800 focus-visible:ring-primary-500`}>
          <ScanBarcode aria-hidden="true" className="size-5" /> Cargar precios acá
        </button>
        {!store.fromSepa && (
          <button type="button" onClick={() => setEditing(true)}
            className={`${ACTION} border-primary-200 bg-primary-50 text-primary-700 hover:bg-primary-100 focus-visible:ring-primary-500`}>
            <Pencil aria-hidden="true" className="size-5" /> Editar
          </button>
        )}
        {stops.length > 0 && (
          <button type="button" onClick={() => setMap(stops)} aria-label={`Ver ${name} en el mapa`}
            className={`${ACTION} border-primary-200 bg-primary-50 text-primary-700 hover:bg-primary-100 focus-visible:ring-primary-500`}>
            <MapPin aria-hidden="true" className="size-5" />
            {/* En el celular, solo el ícono */}
            <span aria-hidden="true" className="hidden sm:inline">Mapa</span>
          </button>
        )}
        {!store.fromSepa && (
          // aria-disabled y no disabled: con el teclado se llega al botón y se lee el motivo
          <button type="button" onClick={() => { if (!reason) setDeleting(true); }}
            aria-disabled={reason ? true : undefined}
            aria-describedby={reason ? reasonId : undefined}
            className={`${ACTION} bg-white ${reason
              ? 'cursor-not-allowed border-gray-200 text-gray-500 focus-visible:ring-gray-500'
              : 'border-red-200 text-red-700 hover:bg-red-50 active:bg-red-100 focus-visible:ring-red-500'}`}>
            <Trash2 aria-hidden="true" className="size-5" /> Eliminar
          </button>
        )}
      </div>
      {!store.fromSepa && reason && <p id={reasonId} className="-mt-4 mb-6 text-sm text-gray-500">{reason}</p>}
      {store.fromSepa && (
        <p className="-mt-3 mb-6 text-sm text-gray-600">Sucursal de Precios Claros: sus datos no se editan.</p>
      )}

      <ProductList list={list} rowActions={rowActions} />

      {!store.fromSepa && (
        <EditStoreDialog open={editing} store={store} stores={stores} onClose={() => setEditing(false)}
          onSaved={key => { setEditing(false); onSaved(key); }} />
      )}
      <ConfirmDialog
        open={deleting}
        title={`¿Eliminar ${name}?`}
        message={storeDeleteMessage(store, auth.status === 'in')}
        confirmLabel="Eliminar"
        danger
        onConfirm={remove}
        onCancel={() => setDeleting(false)}
      />
      <BranchMap stops={map} onClose={() => setMap(null)} />
      {dialog}
      <EditProductDialog
        product={productEdit}
        onClose={() => setProductEditId(null)}
        onSaved={text => { setProductEditId(null); notice.show(text); focusHeadingIfLost(heading); }}
        onDeleted={product => { setProductEditId(null); notice.show(`${product.name} eliminado`); focusHeadingIfLost(heading); }}
      />
      <EditPriceDialog
        edit={priceEdit}
        onClose={() => setPriceEdit(null)}
        onSaved={() => { setPriceEdit(null); notice.show('Precio actualizado'); focusHeadingIfLost(heading); }}
        onDelete={edit => { setPriceEdit(null); onDeletePrice(edit.price, edit.productName); }}
      />
    </div>
  );
}

// ── Productos del comercio ───────────────────────────────────

/** Editar y Borrar de cada precio y Editar producto (spec 42) */
interface RowActions {
  edit: (price: Price, productName: string) => void;
  remove: (price: Price, productName: string) => void;
  editProduct: (product: Product) => void;
}

function ProductList({ list, rowActions }: { list: StoreProduct[]; rowActions: RowActions }) {
  const [query, setQuery] = useState('');
  const [all, setAll] = useState(false);
  /** Producto desplegado (uno a la vez) */
  const [openId, setOpenId] = useState<string | null>(null);

  const ids = new Set(filterProducts(list.map(sp => sp.product), query).map(p => p.id));
  const filtered = list.filter(sp => ids.has(sp.product.id));
  const visible = all ? filtered : filtered.slice(0, FIRST);
  const images = useSepaImages(visible.map(sp => sp.product.ean));
  const photoUrl = useProductPhotos(visible.map(sp => sp.product));

  return (
    <section aria-labelledby="store-products">
      <h2 id="store-products" className="mb-3 text-xl font-semibold">Productos</h2>
      {list.length === 0 && <p className="card p-5 text-gray-600">Este comercio no tiene productos</p>}
      {list.length > FILTER_FROM && (
        <div className="mb-3">
          <FilterField id="filtro-productos-comercio" label="Filtrar productos" value={query}
            onChange={value => { setQuery(value); setAll(false); }} />
        </div>
      )}
      {list.length > 0 && filtered.length === 0 && (
        <p className="py-12 text-center text-lg text-gray-500">Ningún producto coincide con &quot;{query.trim()}&quot;</p>
      )}
      {visible.length > 0 && (
        <ul className="card divide-y divide-gray-200 overflow-hidden">
          {visible.map(sp => (
            <ProductRow key={sp.product.id} item={sp} open={openId === sp.product.id} rowActions={rowActions}
              imageSrc={productImageSrc(sp.product, photoUrl(sp.product), sp.product.ean ? images.get(sp.product.ean) : undefined)}
              onToggle={() => setOpenId(openId === sp.product.id ? null : sp.product.id)} />
          ))}
        </ul>
      )}
      {!all && <ShowMore remaining={filtered.length - FIRST} step={Infinity} onMore={() => setAll(true)} />}
    </section>
  );
}

function ProductRow({ item, open, imageSrc, onToggle, rowActions }: {
  item: StoreProduct; open: boolean; imageSrc?: string; onToggle: () => void; rowActions: RowActions;
}) {
  const { product, prices, inCart, purchases } = item;
  const panelId = `precios-${product.id}`;
  const [latest] = prices;
  const usage = [
    inCart && 'En el carrito',
    purchases > 0 && (purchases === 1 ? 'En 1 compra' : `En ${purchases} compras`),
  ].filter(Boolean).join(' · ');

  return (
    <li>
      <button type="button" onClick={onToggle} aria-expanded={open} aria-controls={panelId} className="list-row">
        <ProductImage src={imageSrc} name={product.name} size={40} />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold">{product.name}</span>
          <span className="block text-sm text-gray-600">
            {latest
              ? `Último $${formatMoney(latest.amount)} · ${formatDayMonth(latest.date)} · ${prices.length === 1 ? '1 precio' : `${prices.length} precios`}`
              : 'Sin precios acá'}
          </span>
          {usage && <span className="block text-sm text-gray-500">{usage}</span>}
        </span>
        <Chevron open={open} />
      </button>
      {open && (
        <div id={panelId} className="border-t border-gray-200 bg-gray-50 px-3 py-3">
          {prices.length > 0 ? (
            <ul className="divide-y divide-gray-200">
              {prices.map(price => (
                <li key={price.id} className="flex items-center gap-3 py-1">
                  <span className="min-w-0 flex-1 text-gray-700">{formatDate(price.date)}</span>
                  <span className="shrink-0 font-semibold tabular-nums">${formatMoney(price.amount)}</span>
                  <span className="flex shrink-0">
                    <button type="button" onClick={() => rowActions.edit(price, product.name)}
                      aria-label={editPriceLabel(price, product.name)} className={ROW_ICON_BUTTON}>
                      <Pencil aria-hidden="true" className="size-5" />
                    </button>
                    <button type="button" onClick={() => rowActions.remove(price, product.name)}
                      aria-label={deletePriceLabel(price, product.name)} {...{ [DELETE_PRICE_ATTR]: price.id }}
                      className={ROW_DELETE_BUTTON}>
                      <Trash2 aria-hidden="true" className="size-5" />
                    </button>
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="py-1 text-sm text-gray-600">Sin precios en este comercio.</p>
          )}
          <div className="mt-2 flex flex-wrap gap-2">
            {/* Spec 42: solo los cargados a mano */}
            {!isFromSepa(product) && (
              <button type="button" onClick={() => rowActions.editProduct(product)}
                className="btn-secondary inline-flex flex-1 items-center justify-center gap-2">
                <Pencil aria-hidden="true" className="size-4" />
                Editar producto
              </button>
            )}
            <Link href={`/product/${product.id}`} className="btn-secondary flex-1">Ver detalle</Link>
          </div>
        </div>
      )}
    </li>
  );
}
