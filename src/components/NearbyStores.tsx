'use client';

import { Map as MapIcon } from 'lucide-react';
import { useState } from 'react';
import { formatDayMonth, formatIsoDate, formatMoney } from '@/lib/format';
import { formatDistance, LatLng } from '@/lib/geo';
import { GroupPrice, groupPriceNote, groupPricesNear } from '@/lib/group';
import { Price, StoreRef } from '@/lib/models';
import { compareNearbyRows, nearbySummary } from '@/lib/nearby-stores';
import { ownPricesNear } from '@/lib/price-form';
import type { ValidationStatus } from '@/lib/price-validation';
import { isStaleDate, latestBranchDate, NearbyPrice, storeRefFromBranch } from '@/lib/sepa';
import { priceStoreRef, storeKey } from '@/lib/store';
import ValidationBadge from './ValidationBadge';

/** Comercios que se ven antes de tocar "Ver más", si no se pide otro límite */
const VISIBLE_STORES = 10;

function distanceLabel(km: number, approx: boolean): string {
  return `${approx ? 'aprox. ' : ''}${formatDistance(km)}`;
}

function nearbyCount(count: number): string {
  return count === 1 ? 'en 1 comercio cerca' : `en ${count} comercios cerca`;
}

// ── Resumen de un producto ───────────────────────────────────

interface LineProps {
  /** Precios cercanos ya ordenados; 'loading' mientras se buscan */
  prices: NearbyPrice[] | 'loading';
  approx: boolean;
  /** Precios cargados a mano (getRecentStorePrices): cuentan los de un comercio dentro del radio (spec 38) */
  ownPrices?: Price[];
  /** Precios del grupo del producto: cuentan los de un comercio dentro del radio que no son Dudosos (spec 38) */
  groupPrices?: GroupPrice[];
  /** Ubicación de la app y radio: para la distancia de los precios propios y del grupo */
  origin?: LatLng;
  radiusKm?: number;
}

/**
 * "Desde $X · <cadena> — <distancia>" y "en N comercios cerca": el menor precio cercano (a igual precio, el más cerca)
 * entre Precios Claros, los precios propios y los del grupo dentro del radio; uno propio o del grupo suma
 * " · cargado por vos" / " · cargado por <apodo>" (spec 38)
 */
export function NearbyLine({ prices, approx, ownPrices = [], groupPrices = [], origin, radiusKm }: LineProps) {
  if (prices === 'loading') return <span className="block text-sm text-gray-600">Buscando precios…</span>;
  const summary = nearbySummary(
    prices,
    ownPricesNear(ownPrices, origin, radiusKm).near,
    groupPricesNear(groupPrices, origin, radiusKm),
  );
  if (!summary) return <span className="block text-sm text-gray-600">Sin precio en comercios cercanos</span>;
  const { best, count } = summary;
  return (
    <span className="block text-sm text-gray-700 break-words">
      Desde <strong className="font-semibold text-gray-900 tabular-nums">${formatMoney(best.price)}</strong>
      {' · '}{best.name} — {distanceLabel(best.distanceKm, approx)}
      {best.who && ` · cargado por ${best.who}`}
      <span className="block text-gray-600">{nearbyCount(count)}</span>
    </span>
  );
}

// ── Lista de comercios ───────────────────────────────────────

interface Props {
  id?: string;
  /** Nombre del producto, para el aria-label de cada botón */
  productName: string;
  /** Precios en los comercios cercanos, ya ordenados por precio y distancia */
  prices: NearbyPrice[];
  approx: boolean;
  /**
   * Precios cargados a mano (getRecentStorePrices). Los de un comercio con coordenadas dentro del radio se mezclan
   * con los de Precios Claros, con su distancia y Mapa (spec 26); los de un comercio sin coordenadas también se
   * ordenan por precio, sin distancia ni "Más barato" (spec 38); los de un comercio fuera del radio van al final
   */
  ownPrices?: Price[];
  /**
   * Precios del grupo de este producto (spec 22, latestGroupPrices): solo los de un comercio con coordenadas dentro
   * del radio, mezclados con los demás con su distancia, "Cargado por Ana · 12/11" y Mapa. Con la insignia de su
   * estado (spec 23); uno Dudoso nunca lleva "Más barato"
   */
  groupPrices?: GroupPrice[];
  /** Ubicación de la app y radio: para la distancia de los precios propios y del grupo */
  origin?: LatLng;
  radiusKm?: number;
  /** Elegir un comercio con su precio; sin esto las filas no llevan botón */
  onChoose?: (store: StoreRef, price: number) => void;
  /** Texto del botón de cada fila */
  action?: string;
  /** Comercio actual del ítem (storeKey): su fila dice "Actual" en lugar del botón */
  currentKey?: string;
  /** Ver un comercio en el mapa; sin esto (o si el comercio no tiene coordenadas) la fila no lleva el botón */
  onMap?: (store: StoreRef) => void;
  /** Filas que se ven antes de tocar "Ver N más"; por defecto 10 */
  limit?: number;
}

interface Row {
  key: string;
  store: StoreRef;
  price: number;
  /** Dirección y localidad, o el barrio de un precio propio */
  detail: string;
  /** Distancia, o "Cargado por vos · dd/mm" */
  aside: string;
  /** "Cargado por vos · dd/mm" (o "Cargado por Ana · dd/mm") debajo, en un precio propio o del grupo con distancia */
  note?: string;
  /** Estado de un precio del grupo (spec 23) */
  validation?: ValidationStatus;
  distanceKm: number;
  cheapest: boolean;
  /** Botón Mapa: las sucursales y los precios propios dentro del radio */
  mappable: boolean;
}

function ownLabel(price: Price): string {
  return `Cargado por vos · ${formatDayMonth(price.date)}`;
}

function storeDetail(store: StoreRef): string {
  return store.address ? [store.address, store.barrio].filter(Boolean).join(', ') : store.barrio ?? '';
}

function ownDetail(price: Price): string {
  return storeDetail(priceStoreRef(price));
}

/** Fila de un precio propio sin distancia (sin punto en el mapa o fuera del radio): "Cargado por vos" a la derecha */
function ownRestRow(p: Price): Row {
  return {
    key: `propio-${p.id}`,
    store: priceStoreRef(p),
    price: p.amount,
    detail: ownDetail(p),
    aside: ownLabel(p),
    distanceKm: Infinity,
    cheapest: false,
    mappable: false,
  };
}

/**
 * Comercios que tienen un producto: nombre, dirección, distancia, precio y botón. Hasta 10 (o `limit`) y "Ver más"; el más barato
 * de los cercanos (empatados, todos) se marca con fondo y con texto, no solo con color. En 375 px cada fila apila
 * nombre y dirección arriba y precio y botón abajo.
 */
export default function NearbyStores({ id, productName, prices, approx, ownPrices = [], groupPrices = [], origin, radiusKm, onChoose, action = 'Agregar', currentKey, onMap, limit = VISIBLE_STORES }: Props) {
  const [showAll, setShowAll] = useState(false);
  const [today] = useState(() => new Date());
  const own = ownPricesNear(ownPrices, origin, radiusKm);
  const group = groupPricesNear(groupPrices, origin, radiusKm);

  // Sucursales, precios propios y del grupo dentro del radio y precios propios sin punto en el mapa (spec 38), por
  // precio y después distancia; a igual precio, los sin punto (sin distancia) van después
  const near: Row[] = [
    ...prices.map(p => ({
      key: p.branch.id,
      store: storeRefFromBranch(p.branch),
      price: p.price,
      detail: [p.branch.address, p.branch.barrio ?? p.branch.localidad].filter(Boolean).join(', '),
      aside: distanceLabel(p.distanceKm, approx),
      distanceKm: p.distanceKm,
      cheapest: false,
      mappable: true,
    })),
    ...own.near.map(({ price: p, distanceKm }) => ({
      key: `propio-${p.id}`,
      store: priceStoreRef(p),
      price: p.amount,
      detail: ownDetail(p),
      aside: distanceLabel(distanceKm, approx),
      note: ownLabel(p),
      distanceKm,
      cheapest: false,
      mappable: true,
    })),
    ...group.map(({ price: p, distanceKm }) => ({
      key: `grupo-${p.memberId}-${storeKey(p.store)}`,
      store: p.store,
      price: p.amount,
      detail: storeDetail(p.store),
      aside: distanceLabel(distanceKm, approx),
      note: groupPriceNote(p),
      validation: p.validation.status,
      distanceKm,
      cheapest: false,
      mappable: true,
    })),
    ...own.unplaced.map(ownRestRow),
  ].sort(compareNearbyRows);
  // "Más barato" solo entre las filas con distancia; los del grupo Dudosos no cuentan (spec 23)
  const counts = (row: Row) => Number.isFinite(row.distanceKm) && row.validation !== 'dudoso';
  const lowest = near.find(counts)?.price;

  // Los precios propios de un comercio con punto fuera del radio, al final
  const rows: Row[] = [
    ...near.map(row => ({ ...row, cheapest: counts(row) && row.price === lowest })),
    ...own.far.map(ownRestRow),
  ];
  const visible = showAll ? rows : rows.slice(0, limit);
  const hidden = rows.length - visible.length;
  const date = latestBranchDate(prices.map(p => p.branch));

  return (
    <div id={id}>
      <ul className="divide-y divide-gray-200 overflow-hidden rounded-xl border border-gray-200 bg-white">
        {visible.map(row => {
          const current = currentKey !== undefined && storeKey(row.store) === currentKey;
          return (
            <li key={row.key} className={`px-3 py-3 sm:flex sm:items-center sm:gap-4 ${row.cheapest ? 'bg-green-50' : ''}`}>
              <div className="min-w-0 sm:flex-1">
                <div className="flex items-baseline gap-2">
                  <span className="min-w-0 flex-1 break-words font-semibold text-gray-900">{row.store.name}</span>
                  <span className="shrink-0 text-sm text-gray-600">{row.aside}</span>
                </div>
                {row.detail && <p className="text-sm text-gray-600 break-words">{row.detail}</p>}
                {row.note && (
                  <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-gray-600">
                    <span>{row.note}</span>
                    {row.validation && <ValidationBadge status={row.validation} />}
                  </p>
                )}
              </div>
              <div className="mt-2 flex items-center justify-between gap-3 sm:mt-0 sm:shrink-0 sm:justify-end">
                <span className="flex flex-wrap items-center gap-x-2">
                  <span className={`font-display text-xl font-semibold tabular-nums ${row.cheapest ? 'text-green-800' : 'text-gray-900'}`}>
                    ${formatMoney(row.price)}
                  </span>
                  {row.cheapest && (
                    <span className="rounded-full bg-green-100 px-2 text-xs font-semibold text-green-800">Más barato</span>
                  )}
                </span>
                <span className="flex shrink-0 items-center gap-2">
                  {onMap && row.mappable && row.store.lat !== undefined && row.store.lng !== undefined && (
                    <button
                      type="button"
                      onClick={() => onMap(row.store)}
                      aria-label={`Ver ${row.store.name} en el mapa`}
                      className="btn-secondary inline-flex min-w-11 items-center justify-center gap-1.5 px-2.5 text-sm sm:px-3">
                      <MapIcon aria-hidden="true" className="size-5" />
                      <span aria-hidden="true" className="hidden sm:inline">Mapa</span>
                    </button>
                  )}
                  {current ? (
                    <span className="inline-flex min-h-11 shrink-0 items-center text-sm font-semibold text-primary-700">Actual</span>
                  ) : onChoose && (
                    <button
                      type="button"
                      onClick={() => onChoose(row.store, row.price)}
                      aria-label={`${action} ${productName} en ${row.store.name}`}
                      className="btn-primary shrink-0 px-4 text-sm">
                      {action}
                    </button>
                  )}
                </span>
              </div>
            </li>
          );
        })}
      </ul>

      {hidden > 0 && (
        <button type="button" onClick={() => setShowAll(true)} className="btn-secondary mt-2 w-full text-sm">
          Ver {hidden} más
        </button>
      )}

      {date && (
        <p className={`mt-2 text-xs ${isStaleDate(date, today) ? 'font-semibold text-amber-800' : 'text-gray-600'}`}>
          Precios de lista informados a Precios Claros el {formatIsoDate(date)} — SEPA (CC-BY-4.0)
        </p>
      )}
    </div>
  );
}
