import type { GroupNearPrice } from './group';
import type { OwnNearPrice } from './price-form';
import { NearbyPrice, storeRefFromBranch } from './sepa';
import { priceStoreRef, storeKey } from './store';

// ── Comercios cercanos: orden de la lista y resumen (spec 38) ─────

export interface NearbyBest {
  price: number;
  /** Cadena (sucursal de Precios Claros) o nombre del comercio (propio o del grupo) */
  name: string;
  distanceKm: number;
  /** '' en una sucursal; 'vos' en un precio propio; el apodo en uno del grupo */
  who: string;
}

export interface NearbySummary {
  best: NearbyBest;
  /** Comercios distintos (storeKey) entre los candidatos */
  count: number;
}

/**
 * Orden de las filas mezcladas de NearbyStores: precio, después distancia (las sin distancia, con Infinity, quedan
 * después de las que la tienen) y por último key, para que el orden no cambie entre renders
 */
export function compareNearbyRows(
  a: { price: number; distanceKm: number; key: string },
  b: { price: number; distanceKm: number; key: string },
): number {
  if (a.price !== b.price) return a.price - b.price;
  if (a.distanceKm !== b.distanceKm) return a.distanceKm < b.distanceKm ? -1 : 1;
  return a.key.localeCompare(b.key);
}

/**
 * Mejor precio cercano para "Desde $X" y cantidad de comercios para "en N comercios cerca": entre las sucursales de
 * Precios Claros, los precios propios dentro del radio y los del grupo dentro del radio que no son Dudosos. El mejor
 * es el de menor precio; a igual precio, el más cerca; a igual precio y distancia, la sucursal, después el propio y
 * después el del grupo. undefined sin ningún candidato
 */
export function nearbySummary(
  prices: NearbyPrice[],
  own: OwnNearPrice[],
  group: GroupNearPrice[],
): NearbySummary | undefined {
  const candidates: (NearbyBest & { key: string })[] = [
    ...prices.map(p => ({
      price: p.price, name: p.branch.chain, distanceKm: p.distanceKm, who: '', key: storeKey(storeRefFromBranch(p.branch)),
    })),
    ...own.map(({ price, distanceKm }) => {
      const store = priceStoreRef(price);
      return { price: price.amount, name: store.name, distanceKm, who: 'vos', key: storeKey(store) };
    }),
    ...group
      .filter(({ price }) => price.validation.status !== 'dudoso')
      .map(({ price, distanceKm }) => ({
        price: price.amount, name: price.store.name, distanceKm, who: price.member, key: storeKey(price.store),
      })),
  ];
  if (candidates.length === 0) return undefined;

  // El orden de la lista ya pone la sucursal antes que el propio y el propio antes que el del grupo
  const best = candidates.reduce((a, b) =>
    b.price < a.price || (b.price === a.price && b.distanceKm < a.distanceKm) ? b : a);
  const { price, name, distanceKm, who } = best;
  return { best: { price, name, distanceKm, who }, count: new Set(candidates.map(c => c.key)).size };
}
