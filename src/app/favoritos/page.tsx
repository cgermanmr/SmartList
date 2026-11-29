'use client';

import { Check, Search, Star } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import BranchMap from '@/components/BranchMap';
import LocationBar from '@/components/LocationBar';
import ProductCard from '@/components/ProductCard';
import { useGroupPrices } from '@/components/useGroupPrices';
import { useNearbyPrices } from '@/components/useNearby';
import { useProductPhotos } from '@/components/useProductPhotos';
import { useSepaImages } from '@/components/useSepaImages';
import { useSepaReferenceLookup } from '@/components/useSepaReferences';
import { splitFavorites } from '@/lib/favorites';
import { uniqueId } from '@/lib/ids';
import { CartItem, Product, StoreRef } from '@/lib/models';
import { productImageSrc } from '@/lib/photo';
import { mapStops, MapStop } from '@/lib/route';
import { filterProducts, getPriceStats, getRecentStorePrices, initialCartPrice, useStore } from '@/lib/store';

// ── Favoritos (spec 39) ─────────────────────────────────────

/** Aviso fijo de abajo: "en el carrito" (3 s) o "ya no es favorito" con Deshacer (5 s). Uno a la vez */
interface Notice {
  text: string;
  /** El favorito desmarcado y la fecha que tenía, para volver a su lugar */
  undo?: { id: string; favoriteAt: string };
}

export default function FavoritesPage() {
  const products = useStore(s => s.products);
  const prices = useStore(s => s.prices);
  const cart = useStore(s => s.cart);
  const location = useStore(s => s.location);
  const addToCart = useStore(s => s.addToCart);
  const updateQuantity = useStore(s => s.updateQuantity);
  const removeFromCart = useStore(s => s.removeFromCart);
  const toggleFavorite = useStore(s => s.toggleFavorite);
  const restoreFavorite = useStore(s => s.restoreFavorite);
  const [query, setQuery] = useState('');
  /** Favorito con la lista de comercios desplegada (uno a la vez) */
  const [storesOpenId, setStoresOpenId] = useState<string | null>(null);
  const [now] = useState(() => new Date());
  // Un solo mapa para toda la página
  const [mapStop, setMapStop] = useState<MapStop[] | null>(null);
  const showMap = (store: StoreRef) => setMapStop(mapStops([store]));
  const [notice, setNotice] = useState<Notice | null>(null);
  const noticeTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  // Todos los favoritos y los que pasan el filtro, del último marcado al primero
  const allFavorites = splitFavorites(products).favorites;
  const visible = splitFavorites(filterProducts(products, query)).favorites;

  // Las mismas consultas de Buscar, con los EAN de los favoritos visibles: una de cada una por pantalla
  const lookup = useSepaReferenceLookup(visible.filter(p => p.ean && !getPriceStats(prices, p.id)).map(p => p.ean));
  const eans = visible.map(p => p.ean);
  const nearby = useNearbyPrices(eans);
  // Precios del grupo (spec 22): solo con ubicación, como en Buscar
  const groupPrices = useGroupPrices(location ? eans : []);
  const images = useSepaImages(eans);
  const photoUrl = useProductPhotos(visible);

  // Al ocultarse la página (<Activity>) el aviso se quita: ya no se puede deshacer
  useEffect(() => () => {
    clearTimeout(noticeTimer.current);
    setNotice(null);
  }, []);

  function show(next: Notice, ms: number) {
    setNotice(next);
    clearTimeout(noticeTimer.current);
    noticeTimer.current = setTimeout(() => setNotice(null), ms);
  }

  function closeNotice() {
    clearTimeout(noticeTimer.current);
    setNotice(null);
  }

  // ── Desmarcar y Deshacer ───────────────────────────────────
  function unmark(product: Product) {
    const favoriteAt = product.favoriteAt;
    toggleFavorite(product.id);
    if (favoriteAt === undefined) return;
    if (storesOpenId === product.id) setStoresOpenId(null);
    show({ text: `${product.name} ya no es favorito`, undo: { id: product.id, favoriteAt } }, 5000);
  }

  // Vuelve con la misma fecha: a su lugar en la lista. Si el producto ya no existe, restoreFavorite no hace nada
  function undo() {
    if (notice?.undo) restoreFavorite(notice.undo.id, notice.undo.favoriteAt);
    closeNotice();
  }

  // ── Carrito ────────────────────────────────────────────────
  function showAdded(name: string) {
    show({ text: `${name} en el carrito` }, 3000);
  }

  /** Ítem "Sin comercio", cantidad 1, con el último precio propio o la referencia (o $0), como en Buscar */
  function add(product: Product) {
    const reference = product.ean ? lookup.references.get(product.ean)?.reference : undefined;
    const price = initialCartPrice(prices, product.id, reference);
    const item: CartItem = {
      id: uniqueId(), productId: product.id, productName: product.name, price, quantity: 1, subtotal: price,
    };
    addToCart(item);
    showAdded(product.name);
  }

  function addAt(product: Product, store: StoreRef, price: number) {
    addToCart({
      id: uniqueId(), productId: product.id, productName: product.name, price, quantity: 1, subtotal: price, store,
    });
    showAdded(product.name);
  }

  function renderCard(product: Product) {
    const near = nearby.get(product.ean);
    const cartItem = cart.find(i => i.productId === product.id);
    return (
      <ProductCard
        key={product.id}
        product={product}
        imageSrc={productImageSrc(product, photoUrl(product), product.ean ? images.get(product.ean) : undefined)}
        stats={getPriceStats(prices, product.id)}
        cartItem={cartItem}
        near={near}
        approx={nearby.approx}
        radiusKm={nearby.radiusKm}
        origin={location ?? undefined}
        ownStorePrices={near === undefined ? [] : getRecentStorePrices(prices, product.id, now)}
        groupPrices={product.ean ? groupPrices.get(product.ean) : undefined}
        loading={lookup.isLoading(product.ean)}
        storesOpen={storesOpenId === product.id}
        onToggleStores={() => setStoresOpenId(storesOpenId === product.id ? null : product.id)}
        onToggleFavorite={() => unmark(product)}
        onAdd={() => add(product)}
        onAddAt={(store, price) => addAt(product, store, price)}
        onRemove={() => { if (cartItem) removeFromCart(cartItem.id); }}
        onChangeQuantity={qty => { if (cartItem && qty > 0) updateQuantity(cartItem.id, qty); }}
        onMap={showMap}
      />
    );
  }

  return (
    <div>
      <h1 className="mb-4 text-3xl font-bold">Favoritos</h1>

      <LocationBar />

      {allFavorites.length === 0 ? (
        <div className="flex flex-col items-center py-12 text-center">
          {/* La misma píldora que marca la pestaña activa, con la estrella de la barra */}
          <span className="mb-4 flex h-12 w-16 items-center justify-center rounded-full bg-primary-100 text-primary-700">
            <Star aria-hidden="true" className="size-7" strokeWidth={2} />
          </span>
          <p className="text-lg font-semibold text-gray-900">Todavía no tenés favoritos</p>
          <p className="mt-1 max-w-xs text-gray-600">Tocá la estrella de un producto en Buscar para tenerlo acá.</p>
          <Link href="/" className="btn-secondary mt-5">Ir a Buscar</Link>
        </div>
      ) : (
        <>
          <div className="relative mt-3">
            <label htmlFor="filtro-favoritos" className="sr-only">Filtrar favoritos</label>
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-3 top-1/2 size-5 -translate-y-1/2 text-gray-500"
            />
            <input
              id="filtro-favoritos"
              type="search"
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder="Filtrar favoritos"
              className="input-field pl-10"
            />
          </div>

          {visible.length === 0 ? (
            <p className="py-12 text-center text-lg text-gray-500">Ningún favorito coincide con &quot;{query.trim()}&quot;</p>
          ) : (
            <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">{visible.map(renderCard)}</div>
          )}
        </>
      )}

      {/* Aviso fijo abajo, como el de Buscar. La región queda montada; solo el botón recibe toques */}
      <div role="status" className="pointer-events-none fixed inset-x-4 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-10 flex justify-center md:bottom-14">
        {notice && (
          <div className="flex min-w-0 max-w-sm items-center gap-2 rounded-xl bg-primary-900 py-1 pl-4 pr-1 text-sm font-semibold text-white shadow-lg">
            {notice.undo ? (
              <>
                <span className="min-w-0 flex-1 break-words py-2">{notice.text}</span>
                <button
                  type="button"
                  onClick={undo}
                  className="pointer-events-auto min-h-11 shrink-0 rounded-lg px-3 font-bold text-accent-400 hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-400">
                  Deshacer
                </button>
              </>
            ) : (
              <p className="flex min-w-0 items-start gap-2 py-2 pr-3">
                <Check aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-accent-400" />
                <span className="min-w-0 break-words">{notice.text}</span>
              </p>
            )}
          </div>
        )}
      </div>

      <BranchMap stops={mapStop} onClose={() => setMapStop(null)} />
    </div>
  );
}
