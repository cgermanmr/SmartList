import { distanceKm, LatLng } from './geo';
import { toGtin13 } from './gtin';
import { Price, Product, Purchase, StoreRef } from './models';
import type { PhotoDraft } from './photo';
import { EMPTY_PRODUCT_FORM, ProductForm, productFromForm, productFromSepa } from './product-form';
import { isSearchableQuery, NearBranch, nearestBranches, SepaBranch, SepaProduct } from './sepa';
import { NO_BARRIO, priceStoreRef, sameStore, storeKey } from './store';

// Funciones puras de la pestaña "Cargar precio" (spec 26): comercio, producto y el precio a registrar.

/** Producto elegido en Cargar precio, antes de guardar */
export type PriceProductChoice =
  | { kind: 'own'; product: Product }
  | { kind: 'sepa'; sepa: SepaProduct }                         // caso A
  | { kind: 'new'; form: ProductForm; photo?: PhotoDraft };     // cargado a mano (spec 34); foto: spec 27

/** Radio para ofrecer "¿Estás en…?" con la posición del GPS */
const AT_POINT_KM = 0.2;
const AT_POINT_LIMIT = 3;
const RECENT_STORES_LIMIT = 5;

/** Sucursales a menos de 200 m de un punto, de la más cercana, hasta 3 */
export function storesAtPoint(branches: SepaBranch[], point: LatLng): NearBranch[] {
  return nearestBranches(branches, point, AT_POINT_KM, AT_POINT_LIMIT);
}

/** Comercio de una compra guardada como texto; el barrio "Sin especificar" no es un barrio */
function purchaseStores(purchase: Purchase): StoreRef[] {
  const fromItems = purchase.items.flatMap(i => (i.store ? [i.store] : []));
  if (fromItems.length > 0) return fromItems;
  return purchase.store ? [priceStoreRef({ store: purchase.store, barrio: purchase.barrio ?? NO_BARRIO })] : [];
}

/** Comercios de los precios y las compras, del más reciente, distintos por storeKey, hasta 5 */
export function recentStores(prices: Price[], purchases: Purchase[]): StoreRef[] {
  const candidates = [
    ...prices.map(p => ({ time: new Date(p.date).getTime(), stores: p.store?.trim() || p.storeRef ? [priceStoreRef(p)] : [] })),
    ...purchases.map(p => ({ time: new Date(p.date).getTime(), stores: purchaseStores(p) })),
  ].sort((a, b) => b.time - a.time);

  const seen = new Set<string>();
  const result: StoreRef[] = [];
  for (const { stores } of candidates) {
    for (const store of stores) {
      const key = storeKey(store);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      result.push(store);
      if (result.length === RECENT_STORES_LIMIT) return result;
    }
  }
  return result;
}

function clean(text: string): string {
  return text.trim().replace(/\s+/g, ' ');
}

function round4(value: number): number {
  return Math.round(value * 10_000) / 10_000;
}

/** "Otro comercio": nombre, dirección y barrio sin espacios de más; coordenadas redondeadas a 4 decimales */
export function otherStore(input: { name: string; address: string; barrio: string; point?: LatLng }): StoreRef {
  const store: StoreRef = { name: clean(input.name) };
  const address = clean(input.address);
  const barrio = clean(input.barrio);
  if (address) store.address = address;
  if (barrio) store.barrio = barrio;
  if (input.point) {
    store.lat = round4(input.point.lat);
    store.lng = round4(input.point.lng);
  }
  return store;
}

/**
 * El producto a usar: el existente o uno nuevo (isNew). Un EAN que ya tiene un propio (apareció mientras tanto por la
 * sincronización) usa ese propio: el EAN es único entre los productos propios
 */
export function resolvePriceProduct(choice: PriceProductChoice, products: Product[], newId: string):
  { product: Product; isNew: boolean } {
  if (choice.kind === 'own') return { product: choice.product, isNew: false };

  const rawEan = choice.kind === 'sepa' ? choice.sepa.ean : choice.form.ean.trim();
  const ean = rawEan ? toGtin13(rawEan) ?? rawEan : undefined;
  const existing = ean ? products.find(p => p.ean === ean) : undefined;
  if (existing) return { product: existing, isNew: false };

  if (choice.kind === 'sepa') return { product: productFromSepa({ ...choice.sepa, ean: ean! }, newId), isNew: true };

  const { form } = choice;
  const cleaned = { ...form, name: clean(form.name), category: clean(form.category), brand: clean(form.brand) };
  return { product: productFromForm(cleaned, newId, ean), isNew: true };
}

// ── Cargar a mano (spec 34) ────────────────────────────────

/** Formulario con el que se abre la carga a mano: lo escrito va al nombre o, si es un código válido, al código */
export function manualProductForm(query: string): ProductForm {
  const text = query.trim();
  const ean = toGtin13(text);
  return ean ? { ...EMPTY_PRODUCT_FORM, ean } : { ...EMPTY_PRODUCT_FORM, name: text };
}

/**
 * La oferta "Cargar … a mano" debajo de los resultados: destacada (con mensaje) si no hay ninguno, discreta al final
 * si los hay o si el texto es muy corto para el catálogo. null: sin texto o todavía buscando
 */
export function manualOffer({ query, ownCount, catalog, catalogEnabled }: {
  query: string;
  ownCount: number;
  catalog: { status: 'idle' | 'loading' | 'done' | 'error'; count: number };
  catalogEnabled: boolean;
}): { prominent: boolean; message: string | null; label: string } | null {
  const text = query.trim();
  if (!text || catalog.status === 'loading') return null;

  const ean = toGtin13(text);
  const label = ean ? `Cargar el código ${ean} a mano` : `Cargar "${text}" a mano`;
  if (ownCount > 0 || catalog.count > 0 || !isSearchableQuery(text)) {
    return { prominent: false, message: null, label: `¿No está? ${label}` };
  }
  if (catalog.status === 'error') return { prominent: true, message: 'No se pudo consultar Precios Claros', label };

  const places = catalogEnabled ? 'en tus productos ni en Precios Claros' : 'en tus productos';
  const message = ean ? `El código ${ean} no está ${places}.` : `No encontramos "${text}" ${places}.`;
  return { prominent: true, message, label };
}

// ── Precios propios en "Comercios cercanos" ────────────────

export interface OwnNearPrice {
  price: Price;
  distanceKm: number;
}

/**
 * Separa los precios propios (getRecentStorePrices) para la lista de comercios cercanos (spec 38): `near`, los de un
 * comercio con coordenadas dentro del radio, con su distancia; `unplaced`, los de un comercio sin coordenadas (se
 * ordenan por precio con los demás, sin distancia); `far`, los de un comercio con coordenadas fuera del radio, al
 * final. Sin ubicación o sin radio no hay distancia: todos van a `far`. Cada grupo conserva el orden recibido
 */
export function ownPricesNear(prices: Price[], origin: LatLng | undefined, radiusKm: number | undefined):
  { near: OwnNearPrice[]; unplaced: Price[]; far: Price[] } {
  const near: OwnNearPrice[] = [];
  const unplaced: Price[] = [];
  const far: Price[] = [];
  for (const price of prices) {
    if (!origin || radiusKm === undefined) {
      far.push(price);
      continue;
    }
    const { lat, lng } = priceStoreRef(price);
    if (lat === undefined || lng === undefined) {
      unplaced.push(price);
      continue;
    }
    const distance = distanceKm(origin, { lat, lng });
    if (distance <= radiusKm) near.push({ price, distanceKm: distance });
    else far.push(price);
  }
  return { near, unplaced, far };
}

/** El Price a registrar, con store y barrio a partir del storeRef */
export function priceAt(input: { id: string; productId: string; amount: number; store: StoreRef; date: Date }): Price {
  const { id, productId, amount, store, date } = input;
  return { id, productId, amount, date, barrio: store.barrio || NO_BARRIO, store: store.name, storeRef: store };
}

// ── Editar precio (spec 42) ──────────────────────────────────

/** "aaaa-mm-dd" del día local del precio, para <input type="date"> */
export function priceDay(date: Date | string): string {
  const d = new Date(date);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** El mismo momento del día local en otro día ("aaaa-mm-dd"); si así queda en el futuro, now */
export function withDay(date: Date | string, day: string, now: Date): Date {
  const original = new Date(date);
  const [year, month, dayOfMonth] = day.split('-').map(Number);
  const moved = new Date(year, month - 1, dayOfMonth, original.getHours(), original.getMinutes(),
    original.getSeconds(), original.getMilliseconds());
  return moved.getTime() > now.getTime() ? new Date(now) : moved;
}

/** El comercio del precio, o null si no tiene (un precio de antes sin comercio) */
export function priceStoreOrNull(price: Price): StoreRef | null {
  const store = priceStoreRef(price);
  return storeKey(store) ? store : null;
}

/**
 * El precio editado: monto, día (con la misma hora) y comercio (como priceAt). Con store null el comercio no cambia
 * (un precio sin comercio sigue sin comercio). null si no cambió nada
 */
export function editedPrice(
  price: Price, input: { amount: number; day: string; store: StoreRef | null }, now: Date,
): Price | null {
  const { amount, day, store } = input;
  const amountChanged = amount !== price.amount;
  const dayChanged = day !== priceDay(price.date);
  const storeChanged = store !== null && !sameStore(store, priceStoreOrNull(price) ?? undefined);
  if (!amountChanged && !dayChanged && !storeChanged) return null;
  const edited: Price = { ...price, amount, date: dayChanged ? withDay(price.date, day, now) : price.date };
  if (!storeChanged) return edited;
  return { ...edited, barrio: store.barrio || NO_BARRIO, store: store.name, storeRef: store };
}
