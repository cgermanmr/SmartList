import { CartItem, Price, Product, Purchase, StoreRef } from './models';
import { foldText, NO_BARRIO, priceStoreRef, purchaseStoreRef, storeKey } from './store';

// Mis aportes (spec 40): los comercios propios salen de los precios, el carrito y las compras, agrupados por storeKey.
// No hay un catálogo de comercios: cada registro lleva su copia. Funciones puras, sin React.

export interface OwnStore {
  key: string;        // storeKey
  store: StoreRef;    // los datos que se muestran: el uso más reciente, con dirección y punto completados
  fromSepa: boolean;  // tiene sepaId: se ve, no se edita
  products: number;   // productos distintos (los de storeProducts)
  prices: number;     // precios con ese comercio
  purchases: number;  // compras que lo usan (en la compra o en algún ítem)
  inCart: number;     // ítems del carrito con ese comercio
  lastUsed: number;   // ms del uso más reciente (el carrito cuenta como now)
}

// ── Comercios de cada registro ───────────────────────────────

/** Comercio de un precio, o undefined si no tiene (sin nombre ni sepaId) */
export function priceStore(price: Price): StoreRef | undefined {
  const store = priceStoreRef(price);
  return storeKey(store) ? store : undefined;
}

/**
 * Comercios de una compra, cada uno con los productos que se compraron ahí: los de sus ítems o, en una compra de antes
 * (sin comercio en los ítems), el de la compra (store + barrio) con todos sus productos
 */
export function purchaseStores(purchase: Purchase): { key: string; store: StoreRef; productIds: string[] }[] {
  const byKey = new Map<string, { key: string; store: StoreRef; productIds: string[] }>();
  for (const item of purchase.items) {
    const key = storeKey(item.store);
    if (!key || !item.store) continue;
    const entry = byKey.get(key);
    if (entry) entry.productIds.push(item.productId);
    else byKey.set(key, { key, store: item.store, productIds: [item.productId] });
  }
  if (byKey.size > 0) return [...byKey.values()];
  const store = purchaseStoreRef(purchase);
  const key = storeKey(store);
  return store && key ? [{ key, store, productIds: purchase.items.map(i => i.productId) }] : [];
}

// ── Lista de comercios ───────────────────────────────────────

interface Acc {
  key: string;
  uses: { time: number; store: StoreRef }[];
  productIds: Set<string>;
  prices: number;
  purchases: number;
  inCart: number;
}

function hasPoint(store: StoreRef): boolean {
  return store.lat !== undefined && store.lng !== undefined;
}

/** Los datos del uso más reciente; sin dirección o sin punto, los del uso más reciente que los tenga */
function shownStore(uses: { time: number; store: StoreRef }[]): StoreRef {
  const sorted = [...uses].sort((a, b) => b.time - a.time).map(u => u.store);
  const [latest] = sorted;
  const store: StoreRef = { ...latest };
  if (!store.address) {
    const address = sorted.find(s => s.address)?.address;
    if (address) store.address = address;
  }
  if (!hasPoint(store)) {
    const located = sorted.find(hasPoint);
    if (located) {
      store.lat = located.lat;
      store.lng = located.lng;
    }
  }
  return store;
}

/** Todos los comercios propios, del usado más recientemente al más viejo */
export function ownStores(prices: Price[], cart: CartItem[], purchases: Purchase[], now: number): OwnStore[] {
  const accs = new Map<string, Acc>();
  const acc = (key: string): Acc => {
    let entry = accs.get(key);
    if (!entry) {
      entry = { key, uses: [], productIds: new Set(), prices: 0, purchases: 0, inCart: 0 };
      accs.set(key, entry);
    }
    return entry;
  };

  for (const price of prices) {
    const store = priceStore(price);
    if (!store) continue;
    const entry = acc(storeKey(store));
    entry.uses.push({ time: new Date(price.date).getTime(), store });
    entry.productIds.add(price.productId);
    entry.prices++;
  }
  for (const item of cart) {
    const key = storeKey(item.store);
    if (!key || !item.store) continue;
    const entry = acc(key);
    entry.uses.push({ time: now, store: item.store });
    entry.productIds.add(item.productId);
    entry.inCart++;
  }
  for (const purchase of purchases) {
    const time = new Date(purchase.date).getTime();
    for (const { key, store, productIds } of purchaseStores(purchase)) {
      const entry = acc(key);
      entry.uses.push({ time, store });
      for (const id of productIds) entry.productIds.add(id);
      entry.purchases++;
    }
  }

  return [...accs.values()]
    .map(entry => {
      const store = shownStore(entry.uses);
      return {
        key: entry.key,
        store,
        fromSepa: !!store.sepaId,
        products: entry.productIds.size,
        prices: entry.prices,
        purchases: entry.purchases,
        inCart: entry.inCart,
        lastUsed: Math.max(...entry.uses.map(u => u.time)),
      };
    })
    .sort((a, b) => b.lastUsed - a.lastUsed || a.store.name.localeCompare(b.store.name, 'es'));
}

function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

/** "8 productos · 12 precios · 3 compras · 1 en el carrito": solo las partes mayores a 0 */
export function storeCounts(store: OwnStore): string {
  return [
    store.products > 0 && plural(store.products, 'producto', 'productos'),
    store.prices > 0 && plural(store.prices, 'precio', 'precios'),
    store.purchases > 0 && plural(store.purchases, 'compra', 'compras'),
    store.inCart > 0 && `${store.inCart} en el carrito`,
  ].filter(Boolean).join(' · ');
}

/** Página del comercio: la clave va en ?k= (tiene "|" y espacios, y no hay un id de comercio) */
export function storePageUrl(key: string): string {
  return `/mis-aportes/comercio?k=${encodeURIComponent(key)}`;
}

/** Cada palabra del texto en el nombre, la dirección o el barrio, sin distinguir mayúsculas ni acentos */
export function filterStores(stores: OwnStore[], query: string): OwnStore[] {
  const words = foldText(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return stores;
  return stores.filter(({ store }) => {
    const haystack = foldText([store.name, store.address, store.barrio].filter(Boolean).join(' '));
    return words.every(word => haystack.includes(word));
  });
}

// ── Editar ───────────────────────────────────────────────────

/** El otro comercio propio (sin sepaId) cuyo storeKey es el del editado; null si la clave no cambia o no hay otro */
export function mergeTarget(stores: OwnStore[], key: string, edited: StoreRef): OwnStore | null {
  const next = storeKey(edited);
  if (!next || next === key) return null;
  return stores.find(s => s.key === next && !s.fromSepa) ?? null;
}

const STORE_FIELDS: (keyof StoreRef)[] = ['name', 'barrio', 'address', 'sepaId', 'chain', 'lat', 'lng'];

function sameStore(a: StoreRef | undefined, b: StoreRef): boolean {
  return !!a && STORE_FIELDS.every(field => a[field] === b[field]);
}

/** Cambia los elementos que devuelven otro objeto; sin ninguno, la misma referencia */
function mapChanged<T>(list: T[], change: (item: T) => T): T[] {
  let changed = false;
  const next = list.map(item => {
    const result = change(item);
    if (result !== item) changed = true;
    return result;
  });
  return changed ? next : list;
}

/**
 * Reescribe el comercio de esas claves en precios, carrito y compras: lo editado reemplaza todo (también la dirección y
 * el punto quitados). No toca montos, cantidades, totales ni fechas. Lo que no cambia conserva su referencia
 */
export function applyStoreEdit(
  data: { prices: Price[]; cart: CartItem[]; purchases: Purchase[] },
  keys: string[],
  edited: StoreRef,
): { prices: Price[]; cart: CartItem[]; purchases: Purchase[] } {
  const matches = (store: StoreRef | undefined) => {
    const key = storeKey(store);
    return key !== '' && keys.includes(key);
  };
  const barrio = edited.barrio ?? NO_BARRIO;

  const prices = mapChanged(data.prices, price => {
    if (!matches(priceStoreRef(price))) return price;
    if (sameStore(price.storeRef, edited) && price.store === edited.name && price.barrio === barrio) return price;
    return { ...price, storeRef: edited, store: edited.name, barrio };
  });

  const withStore = (item: CartItem): CartItem =>
    matches(item.store) && !sameStore(item.store, edited) ? { ...item, store: edited } : item;

  const cart = mapChanged(data.cart, withStore);

  const purchases = mapChanged(data.purchases, purchase => {
    const items = mapChanged(purchase.items, withStore);
    const own = matches(purchaseStoreRef(purchase))
      && (purchase.store !== edited.name || purchase.barrio !== edited.barrio);
    if (items === purchase.items && !own) return purchase;
    const next: Purchase = { ...purchase, items };
    if (own) {
      next.store = edited.name;
      if (edited.barrio) next.barrio = edited.barrio;
      else delete next.barrio;
    }
    return next;
  });

  return { prices, cart, purchases };
}

// ── Eliminar ─────────────────────────────────────────────────

/** Por qué no se puede eliminar el comercio; null si se puede (sin compras y sin sepaId) */
export function storeDeleteBlockedReason(store: OwnStore): string | null {
  if (store.fromSepa) return 'No se puede eliminar: es una sucursal de Precios Claros.';
  if (store.purchases > 0) {
    const count = store.purchases === 1 ? '1 compra' : `${store.purchases} compras`;
    return `No se puede eliminar: está en ${count} de tu historial. Podés editarlo.`;
  }
  return null;
}

/** Lo que se pierde al eliminar: los precios y los ítems del carrito que pasan a "Sin comercio" */
export function storeDeleteMessage(store: OwnStore, signedIn: boolean): string {
  const prices = store.prices === 1 ? 'se borra su precio' : store.prices > 1 ? `se borran sus ${store.prices} precios` : '';
  const cart = store.inCart === 1
    ? 'su producto del carrito pasa a "Sin comercio"'
    : store.inCart > 1 ? `sus ${store.inCart} productos del carrito pasan a "Sin comercio"` : '';
  const lost = [prices, cart].filter(Boolean).join(' y ');
  return [
    lost && `${lost.charAt(0).toUpperCase()}${lost.slice(1)}.`,
    'No se puede deshacer.',
    signedIn && 'También en tus otros dispositivos.',
  ].filter(Boolean).join(' ');
}

/** Cantidad de compras que usan el comercio (en la compra o en algún ítem) */
export function purchasesWithStore(purchases: Purchase[], key: string): number {
  return purchases.filter(p => purchaseStores(p).some(s => s.key === key)).length;
}

// ── Productos de un comercio ─────────────────────────────────

export interface StoreProduct {
  product: Product;
  prices: Price[];     // sus precios en ese comercio, del más nuevo al más viejo
  inCart: boolean;
  purchases: number;   // compras con ese producto en ese comercio
}

/**
 * Los productos propios con un precio, un ítem del carrito o un ítem de una compra en ese comercio: primero el del precio
 * más reciente ahí; los que no tienen precios ahí, después, por nombre. Un producto que ya no existe no se muestra
 */
export function storeProducts(
  key: string, products: Product[], prices: Price[], cart: CartItem[], purchases: Purchase[],
): StoreProduct[] {
  const byId = new Map<string, StoreProduct>();
  const known = new Map(products.map(p => [p.id, p]));
  const entry = (productId: string): StoreProduct | undefined => {
    const product = known.get(productId);
    if (!product) return undefined;
    let found = byId.get(productId);
    if (!found) {
      found = { product, prices: [], inCart: false, purchases: 0 };
      byId.set(productId, found);
    }
    return found;
  };

  for (const price of prices) {
    if (storeKey(priceStoreRef(price)) === key) entry(price.productId)?.prices.push(price);
  }
  for (const item of cart) {
    const found = storeKey(item.store) === key ? entry(item.productId) : undefined;
    if (found) found.inCart = true;
  }
  for (const purchase of purchases) {
    const here = purchaseStores(purchase).find(s => s.key === key);
    if (!here) continue;
    for (const id of new Set(here.productIds)) {
      const found = entry(id);
      if (found) found.purchases++;
    }
  }

  const time = (price: Price) => new Date(price.date).getTime();
  const list = [...byId.values()];
  for (const sp of list) sp.prices.sort((a, b) => time(b) - time(a));
  const withPrices = list.filter(sp => sp.prices.length > 0).sort((a, b) => time(b.prices[0]) - time(a.prices[0]));
  const without = list.filter(sp => sp.prices.length === 0)
    .sort((a, b) => a.product.name.localeCompare(b.product.name, 'es'));
  return [...withPrices, ...without];
}

// ── Precios ──────────────────────────────────────────────────

export interface PriceRow {
  price: Price;
  product: Product;
  /** "Coto, Caballito"; undefined sin comercio */
  store?: string;
}

/** Los precios propios del más nuevo al más viejo; un precio cuyo producto ya no existe no se muestra */
export function ownPriceRows(prices: Price[], products: Product[]): PriceRow[] {
  const byId = new Map(products.map(p => [p.id, p]));
  const time = (price: Price) => new Date(price.date).getTime();
  return prices
    .flatMap(price => {
      const product = byId.get(price.productId);
      if (!product) return [];
      const store = priceStore(price);
      return [{ price, product, ...(store && { store: [store.name, store.barrio].filter(Boolean).join(', ') }) }];
    })
    .sort((a, b) => time(b.price) - time(a.price));
}

/** Cada palabra del texto en el nombre del producto o el del comercio, sin distinguir mayúsculas ni acentos */
export function filterPriceRows(rows: PriceRow[], query: string): PriceRow[] {
  const words = foldText(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return rows;
  return rows.filter(row => {
    const haystack = foldText(`${row.product.name} ${row.store ?? ''}`);
    return words.every(word => haystack.includes(word));
  });
}
