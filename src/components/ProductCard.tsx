'use client';

import Link from 'next/link';
import { AddToCartButton } from '@/components/CatalogActions';
import FavoriteButton from '@/components/FavoriteButton';
import NearbyStores, { NearbyLine } from '@/components/NearbyStores';
import NumberInput from '@/components/NumberInput';
import ProductImage from '@/components/ProductImage';
import { Chevron } from '@/components/SepaPriceTable';
import { isFavorite } from '@/lib/favorites';
import { formatMoney, formatPctChange } from '@/lib/format';
import type { LatLng } from '@/lib/geo';
import { GroupPrice, groupPricesNear } from '@/lib/group';
import type { CartItem, Price, Product, StoreRef } from '@/lib/models';
import type { NearbyPrice } from '@/lib/sepa';
import type { PriceStats } from '@/lib/store';

// ── Tarjeta de un producto propio (Buscar y Favoritos, spec 39) ─────

interface ProductCardProps {
  product: Product;
  /** Foto propia o imagen del catálogo (productImageSrc) */
  imageSrc: string | undefined;
  stats: PriceStats | null;
  /** Su ítem del carrito, si está */
  cartItem: CartItem | undefined;
  /** Precios en los comercios cercanos (useNearbyPrices.get): undefined sin EAN, sin ubicación o con error */
  near: NearbyPrice[] | 'loading' | undefined;
  approx: boolean;
  radiusKm: number;
  /** Ubicación de la app: la distancia de los precios propios y del grupo */
  origin: LatLng | undefined;
  /** Precios cargados a mano en comercios (getRecentStorePrices) */
  ownStorePrices: Price[];
  /** Precios del grupo de su EAN (useGroupPrices) */
  groupPrices: GroupPrice[] | undefined;
  /** "Buscando precio…": la referencia de un producto sin precio propio todavía no llegó */
  loading: boolean;
  /** La pantalla pidió desplegar su lista de comercios (una a la vez) */
  storesOpen: boolean;
  onToggleStores: () => void;
  onToggleFavorite: () => void;
  onAdd: () => void;
  /** Agregar desde una fila de comercio: en ese comercio y a ese precio */
  onAddAt: (store: StoreRef, price: number) => void;
  onRemove: () => void;
  onChangeQuantity: (quantity: number) => void;
  onMap: (store: StoreRef) => void;
}

export default function ProductCard({
  product, imageSrc, stats, cartItem, near, approx, radiusKm, origin, ownStorePrices, groupPrices, loading, storesOpen,
  onToggleStores, onToggleFavorite, onAdd, onAddAt, onRemove, onChangeQuantity, onMap,
}: ProductCardProps) {
  // Comercios cercanos: solo con EAN y con ubicación; los precios cargados a mano van al final de la lista
  const groupNear = groupPricesNear(groupPrices ?? [], origin, radiusKm);
  const hasStores = Array.isArray(near) && near.length + ownStorePrices.length + groupNear.length > 0;
  const open = storesOpen && hasStores;
  const storesId = 'comercios-' + product.id;
  const priceColor = stats && stats.previous !== null && stats.current > stats.previous
    ? 'text-red-600'
    : stats && stats.previous !== null && stats.current < stats.previous
      ? 'text-green-600'
      : 'text-primary-700';

  return (
    <div className="card p-4">
      <div className="flex items-start gap-3 mb-3">
        <ProductImage src={imageSrc} name={product.name} size={64} />
        <div className="min-w-0 flex-1">
          <h3 className="font-bold text-lg break-words">{product.name}</h3>
          {product.category && <p className="text-sm text-gray-600">{product.category}</p>}
        </div>
        <FavoriteButton
          name={product.name}
          favorite={isFavorite(product)}
          onToggle={onToggleFavorite}
          className="-mr-2 -mt-2"
        />
      </div>

      {stats && (
        <div className="mb-4">
          <div className="flex items-baseline gap-2 mb-1">
            <p className={`text-2xl font-bold ${priceColor}`}>${formatMoney(stats.current)}</p>
            {stats.previous !== null && stats.current !== stats.previous && (
              <span className={`text-sm font-semibold ${stats.current > stats.previous ? 'text-red-500' : 'text-green-500'}`}>
                ({formatPctChange(stats.current, stats.previous)})
              </span>
            )}
          </div>
          <div className="flex gap-3 text-xs text-gray-500">
            {stats.previous !== null && <span>Anterior: ${formatMoney(stats.previous)}</span>}
            <span>Promedio: ${formatMoney(stats.avg)}</span>
          </div>
        </div>
      )}

      {near !== undefined && (
        <div className="mb-4">
          <NearbyLine
            prices={near}
            approx={approx}
            ownPrices={ownStorePrices}
            groupPrices={groupPrices}
            origin={origin}
            radiusKm={radiusKm}
          />
          {hasStores && (
            <button
              type="button"
              onClick={onToggleStores}
              aria-expanded={open}
              aria-controls={storesId}
              className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-primary-700 hover:text-primary-800">
              Ver comercios
              <Chevron open={open} />
            </button>
          )}
          {open && Array.isArray(near) && (
            <NearbyStores
              id={storesId}
              productName={product.name}
              prices={near}
              approx={approx}
              ownPrices={ownStorePrices}
              groupPrices={groupPrices}
              origin={origin}
              radiusKm={radiusKm}
              onChoose={onAddAt}
              onMap={onMap}
            />
          )}
        </div>
      )}

      {cartItem ? (
        <>
          {/* Producto ya en carrito: controles de cantidad y borrado */}
          <div className="flex items-center gap-2 mb-2">
            <button
              onClick={onRemove}
              className="text-red-400 hover:text-red-600 transition-colors flex size-11 shrink-0 items-center justify-center rounded-lg -ml-2"
              title="Quitar del carrito"
              aria-label={`Quitar ${product.name} del carrito`}>
              <svg xmlns="http://www.w3.org/2000/svg" className="w-5 h-5" viewBox="0 0 24 24" fill="none"
                   stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <polyline points="3 6 5 6 21 6" />
                <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
                <path d="M10 11v6M14 11v6" />
                <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />
              </svg>
            </button>
            <div className="flex items-center border border-primary-300 rounded-xl overflow-hidden flex-1">
              <button
                onClick={() => onChangeQuantity(cartItem.quantity - 1)}
                aria-label="Restar uno"
                className="min-h-11 min-w-11 px-3 text-primary-700 hover:bg-primary-50 font-bold text-lg leading-none">−</button>
              <NumberInput
                value={cartItem.quantity}
                onValueChange={onChangeQuantity}
                min="1"
                aria-label={`Cantidad de ${product.name}`}
                className="w-12 text-center text-sm font-semibold border-x border-primary-300 min-h-11 focus:outline-none"
              />
              <button
                onClick={() => onChangeQuantity(cartItem.quantity + 1)}
                aria-label="Sumar uno"
                className="min-h-11 min-w-11 px-3 text-primary-700 hover:bg-primary-50 font-bold text-lg leading-none">+</button>
            </div>
            <span className="text-sm font-bold text-primary-700 whitespace-nowrap">
              ${formatMoney(cartItem.subtotal)}
            </span>
          </div>
          <Link href={`/product/${product.id}`} className="btn-secondary w-full block text-center">
            Ver Detalles
          </Link>
        </>
      ) : (
        <div className="flex gap-2">
          <Link href={`/product/${product.id}`} className="btn-secondary flex-1 text-center">
            Ver Detalles
          </Link>
          <AddToCartButton
            name={product.name}
            loading={loading}
            onClick={onAdd}
            className="flex-1">
            Añadir Carrito
          </AddToCartButton>
        </div>
      )}
    </div>
  );
}
