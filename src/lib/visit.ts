import { Price, StoreRef, Visit } from './models';
import { loadFromStorage, removeFromStorage, VISIT_KEY } from './storage';
import { priceStoreRef, storeKey } from './store';

// Visita a un comercio (spec 41): funciones puras de la pantalla Cargar en un comercio.

/** Horas que dura una visita: pasadas, no se carga al abrir la app */
export const VISIT_HOURS = 12;

function isStoreRef(value: unknown): value is StoreRef {
  if (!value || typeof value !== 'object') return false;
  const s = value as Record<string, unknown>;
  const optionalText = (key: string) => s[key] === undefined || typeof s[key] === 'string';
  const optionalNumber = (key: string) => s[key] === undefined || (typeof s[key] === 'number' && Number.isFinite(s[key]));
  return typeof s.name === 'string' && s.name.trim() !== ''
    && ['barrio', 'address', 'sepaId', 'chain'].every(optionalText)
    && ['lat', 'lng'].every(optionalNumber);
}

/** La visita guardada; con una forma inválida o con más de 12 h desde que empezó, null */
export function parseVisit(raw: unknown, now: number): Visit | null {
  if (!raw || typeof raw !== 'object') return null;
  const v = raw as Record<string, unknown>;
  if (!isStoreRef(v.store) || typeof v.startedAt !== 'string') return null;
  if (!Array.isArray(v.priceIds) || !v.priceIds.every(id => typeof id === 'string')) return null;
  const started = new Date(v.startedAt).getTime();
  if (Number.isNaN(started) || now - started > VISIT_HOURS * 3_600_000) return null;
  return { store: v.store, startedAt: v.startedAt, priceIds: v.priceIds as string[] };
}

/**
 * La visita guardada en localStorage; una inválida o vencida se borra y no se carga. Vive acá y no en storage.ts para
 * que storage.ts no dependa del store (visit.ts usa storeKey)
 */
export function loadVisit(now: number): Visit | null {
  const raw = loadFromStorage<unknown>(VISIT_KEY, null);
  const visit = parseVisit(raw, now);
  if (!visit && raw !== null) removeFromStorage(VISIT_KEY);
  return visit;
}

/** Precios del producto en ese comercio (storeKey), del más reciente al más viejo */
function pricesAt(prices: Price[], productId: string, store: StoreRef): Price[] {
  const key = storeKey(store);
  if (!key) return [];
  return byRecent(prices.filter(p => p.productId === productId && storeKey(priceStoreRef(p)) === key));
}

function byRecent(prices: Price[]): Price[] {
  return [...prices].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
}

function sameLocalDay(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

/** El precio más reciente del producto en ese comercio con fecha de hoy (día local); null si no hay */
export function todayPriceAt(prices: Price[], productId: string, store: StoreRef, now: number): Price | null {
  const today = new Date(now);
  return pricesAt(prices, productId, store).find(p => sameLocalDay(new Date(p.date), today)) ?? null;
}

/** El último precio del producto en ese comercio; null si no hay */
export function lastPriceAt(prices: Price[], productId: string, store: StoreRef): Price | null {
  return pricesAt(prices, productId, store)[0] ?? null;
}

/** El último precio del producto en otro comercio (con comercio); null si no hay */
export function lastPriceElsewhere(prices: Price[], productId: string, store: StoreRef): Price | null {
  const key = storeKey(store);
  const others = prices.filter(p => {
    if (p.productId !== productId) return false;
    const other = storeKey(priceStoreRef(p));
    return other !== '' && other !== key;
  });
  return byRecent(others)[0] ?? null;
}

/** Monto escrito como número mayor que 0 (con coma o punto); null si está vacío, es 0 o no es un número */
export function parseAmount(text: string): number | null {
  const amount = Number(text.replace(',', '.'));
  return text.trim() !== '' && Number.isFinite(amount) && amount > 0 ? amount : null;
}

/** Los precios de la visita que todavía existen, del último guardado al primero */
export function visitPrices(visit: Visit, prices: Price[]): Price[] {
  const byId = new Map(prices.map(p => [p.id, p]));
  return visit.priceIds.flatMap(id => byId.get(id) ?? []).reverse();
}
