'use client';

import { ScanBarcode } from 'lucide-react';
import Link from 'next/link';
import { KeyboardEvent, useEffect, useEffectEvent, useRef, useState } from 'react';
import BottomNotice, { useNotice } from '@/components/BottomNotice';
import EditPriceDialog, { focusHeadingIfLost, PriceEdit, usePriceDelete } from '@/components/EditPriceDialog';
import EditProductDialog from '@/components/EditProductDialog';
import { useNow } from '@/components/useNow';
import { Product } from '@/lib/models';
import { ownPriceRows, ownStores } from '@/lib/own-stores';
import { useStore } from '@/lib/store';
import PricesTab from './PricesTab';
import ProductsTab from './ProductsTab';
import StoresTab from './StoresTab';
import { BackLink } from './ui';

// ── Mis aportes (spec 40) ───────────────────────────────────
// Los comercios, productos y precios propios, con los datos del teléfono: funciona sin cuenta y sin Supabase

type Tab = 'stores' | 'products' | 'prices';
const TABS: Tab[] = ['stores', 'products', 'prices'];
const LABELS: Record<Tab, string> = { stores: 'Comercios', products: 'Productos', prices: 'Precios' };

export default function MyContributionsPage() {
  const products = useStore(s => s.products);
  const prices = useStore(s => s.prices);
  const cart = useStore(s => s.cart);
  const purchases = useStore(s => s.purchases);
  const now = useNow().getTime();
  // Pestaña y filtros: estado local, se conservan al volver con <Activity>
  const [tab, setTab] = useState<Tab>('stores');
  const [queries, setQueries] = useState<Record<Tab, string>>({ stores: '', products: '', prices: '' });
  const tabRefs = useRef<Record<Tab, HTMLButtonElement | null>>({ stores: null, products: null, prices: null });
  const heading = useRef<HTMLHeadingElement>(null);
  const notice = useNotice();
  const { show } = notice;
  // Editar precios (spec 42) y borrarlos con confirmación (spec 43)
  const [priceEdit, setPriceEdit] = useState<PriceEdit | null>(null);
  const removePrice = usePriceDelete(text => {
    show(text);
    focusHeadingIfLost(heading);
  });
  // Editar productos cargados a mano (spec 42): se guarda el id, el modal usa el producto actual
  const [productEditId, setProductEditId] = useState<string | null>(null);
  const productEdit = productEditId ? products.find(p => p.id === productEditId) ?? null : null;

  const stores = ownStores(prices, cart, purchases, now);
  const rows = ownPriceRows(prices, products);
  const counts: Record<Tab, number> = { stores: stores.length, products: products.length, prices: rows.length };

  // Aviso que dejó la página del comercio: "<nombre> eliminado", en la pestaña Comercios (como en Buscar, spec 33)
  const flash = useStore(s => s.flash);
  const setFlash = useStore(s => s.setFlash);
  const takeFlash = useEffectEvent((text: string) => {
    setTab('stores');
    show(text);
    setFlash(null);
  });
  useEffect(() => {
    if (flash === null) return;
    const timer = setTimeout(() => takeFlash(flash));
    return () => clearTimeout(timer);
  }, [flash]);

  // Flechas, Inicio y Fin recorren las pestañas (patrón de pestañas de WAI-ARIA)
  function onTabKey(e: KeyboardEvent<HTMLButtonElement>) {
    const index = TABS.indexOf(tab);
    const next = e.key === 'ArrowRight' ? TABS[(index + 1) % TABS.length]
      : e.key === 'ArrowLeft' ? TABS[(index + TABS.length - 1) % TABS.length]
        : e.key === 'Home' ? TABS[0]
          : e.key === 'End' ? TABS[TABS.length - 1]
            : null;
    if (!next) return;
    e.preventDefault();
    setTab(next);
    tabRefs.current[next]?.focus();
  }

  function priceSaved() {
    setPriceEdit(null);
    show('Precio actualizado');
    focusHeadingIfLost(heading);
  }

  function productSaved(text: string) {
    setProductEditId(null);
    show(text);
    focusHeadingIfLost(heading);
  }

  function productDeleted(product: Product) {
    setProductEditId(null);
    show(`${product.name} eliminado`);
    focusHeadingIfLost(heading);
  }

  function deleteFromDialog(edit: PriceEdit) {
    setPriceEdit(null);
    removePrice.request(edit.price, edit.productName);
  }

  const setQuery = (key: Tab) => (value: string) => setQueries(q => ({ ...q, [key]: value }));

  return (
    <div className="mx-auto max-w-2xl">
      <BackLink href="/cuenta">Cuenta</BackLink>
      <h1 ref={heading} tabIndex={-1} className="mb-4 text-3xl font-bold focus:outline-none">Mis aportes</h1>

      {/* Cargar en un comercio (spec 41): con una visita en curso la sigue; si no, pide el comercio */}
      <Link href="/cargar-en" className="btn-primary mb-5 flex w-full items-center justify-center gap-2">
        <ScanBarcode aria-hidden="true" className="size-5" />
        Cargar en un comercio
      </Link>

      <div role="tablist" aria-label="Mis aportes" className="mb-5 flex border-b border-gray-200">
        {TABS.map(key => {
          const active = key === tab;
          return (
            <button
              key={key}
              ref={el => { tabRefs.current[key] = el; }}
              type="button"
              role="tab"
              id={`aportes-tab-${key}`}
              aria-selected={active}
              aria-controls={`aportes-panel-${key}`}
              tabIndex={active ? 0 : -1}
              onClick={() => setTab(key)}
              onKeyDown={onTabKey}
              className={`-mb-px inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 whitespace-nowrap border-b-2 px-1 py-3 font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-500 ${
                active ? 'border-primary-700 text-primary-700' : 'border-transparent text-gray-500 hover:text-primary-700'}`}>
              {LABELS[key]}
              <span className={`rounded-full px-1.5 text-xs tabular-nums ${active ? 'bg-primary-100' : 'bg-gray-100'}`}>
                <span className="sr-only">(</span>{counts[key]}<span className="sr-only">)</span>
              </span>
            </button>
          );
        })}
      </div>

      {TABS.map(key => (
        <div
          key={key}
          role="tabpanel"
          id={`aportes-panel-${key}`}
          aria-labelledby={`aportes-tab-${key}`}
          hidden={key !== tab}>
          {key === 'stores' && <StoresTab stores={stores} query={queries.stores} onQuery={setQuery('stores')} />}
          {key === 'products' && (
            <ProductsTab products={products} prices={prices} query={queries.products} onQuery={setQuery('products')}
              onEdit={product => setProductEditId(product.id)} />
          )}
          {key === 'prices' && (
            <PricesTab rows={rows} query={queries.prices} onQuery={setQuery('prices')}
              onEdit={row => setPriceEdit({ price: row.price, productName: row.product.name })}
              onDelete={row => removePrice.request(row.price, row.product.name)} />
          )}
        </div>
      ))}

      <EditProductDialog product={productEdit} onClose={() => setProductEditId(null)} onSaved={productSaved}
        onDeleted={productDeleted} />
      <EditPriceDialog edit={priceEdit} onClose={() => setPriceEdit(null)} onSaved={priceSaved} onDelete={deleteFromDialog} />
      {removePrice.dialog}
      <BottomNotice notice={notice.notice} />
    </div>
  );
}
