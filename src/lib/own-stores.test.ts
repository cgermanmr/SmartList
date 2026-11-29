import { describe, expect, it } from 'vitest';
import { CartItem, Price, Purchase, StoreRef } from './models';
import {
  applyStoreEdit, filterPriceRows, filterStores, mergeTarget, ownPriceRows, ownStores, storeCounts, storeDeleteBlockedReason, storeDeleteMessage,
  storePageUrl, storeProducts,
} from './own-stores';
import { NO_BARRIO } from './store';

const NOW = new Date('2026-11-29T12:00:00.000Z').getTime();

function price(id: string, productId: string, date: string, store?: StoreRef, amount = 100): Price {
  return {
    id, productId, amount, date: new Date(date), barrio: store?.barrio ?? NO_BARRIO,
    ...(store && { store: store.name, storeRef: store }),
  };
}

/** Precio guardado antes de la spec 26: solo store + barrio */
function oldPrice(id: string, productId: string, date: string, store: string, barrio = NO_BARRIO): Price {
  return { id, productId, amount: 100, date: date as unknown as Date, barrio, store };
}

function item(id: string, productId: string, store?: StoreRef): CartItem {
  return { id, productId, productName: `Producto ${productId}`, price: 10, quantity: 1, subtotal: 10, ...(store && { store }) };
}

function purchase(id: string, date: string, items: CartItem[], store?: string, barrio?: string): Purchase {
  return {
    id, date, items, total: items.reduce((s, i) => s + i.subtotal, 0),
    ...(store && { store }), ...(barrio && { barrio }),
  };
}

const COTO: StoreRef = { name: 'Coto', barrio: 'Caballito', address: 'Av. Rivadavia 5000', lat: -34.6, lng: -58.43 };
const LUNA: StoreRef = { name: 'Super Luna', barrio: 'Almagro' };
const SEPA: StoreRef = { name: 'Carrefour — Caballito', sepaId: '10-1-123', chain: 'Carrefour', lat: -34.61, lng: -58.44 };

describe('ownStores', () => {
  it('sin datos no hay comercios', () => {
    expect(ownStores([], [], [], NOW)).toEqual([]);
  });

  it('precios, carrito y compras del mismo comercio se juntan por storeKey', () => {
    const stores = ownStores(
      [price('a', 'p1', '2026-11-01T10:00:00.000Z', COTO), price('b', 'p2', '2026-11-02T10:00:00.000Z', { ...COTO, name: ' coto ' })],
      [item('i1', 'p3', COTO)],
      [purchase('c1', '2026-10-01T10:00:00.000Z', [item('x', 'p1')], 'Coto', 'Caballito')],
      NOW,
    );
    expect(stores).toHaveLength(1);
    expect(stores[0]).toMatchObject({ key: 'coto|caballito', prices: 2, inCart: 1, purchases: 1, products: 3, fromSepa: false });
  });

  it('una compra de antes (sin store en los ítems) suma su comercio', () => {
    const [store] = ownStores([], [], [purchase('c1', '2026-10-01T10:00:00.000Z', [item('x', 'p1')], 'Kiosco', 'Boedo')], NOW);
    expect(store).toMatchObject({ key: 'kiosco|boedo', store: { name: 'Kiosco', barrio: 'Boedo' }, purchases: 1, products: 1 });
  });

  it('una compra con ítems con comercio usa el de los ítems', () => {
    const [store] = ownStores([], [], [purchase('c1', '2026-10-01T10:00:00.000Z', [item('x', 'p1', LUNA), item('y', 'p2', LUNA)], 'Super Luna', 'Almagro')], NOW);
    expect(store).toMatchObject({ key: 'super luna|almagro', store: LUNA, purchases: 1, products: 2 });
  });

  it('el barrio "Sin especificar" de una compra no es un barrio', () => {
    const [store] = ownStores([], [], [purchase('c1', '2026-10-01T10:00:00.000Z', [item('x', 'p1')], 'Kiosco', NO_BARRIO)], NOW);
    expect(store.key).toBe('kiosco|');
    expect(store.store).toEqual({ name: 'Kiosco' });
  });

  it('"Coto" sin barrio y "Coto" en Caballito son dos comercios', () => {
    const stores = ownStores([
      price('a', 'p1', '2026-11-01T10:00:00.000Z', { name: 'Coto' }),
      price('b', 'p1', '2026-11-02T10:00:00.000Z', COTO),
    ], [], [], NOW);
    expect(stores.map(s => s.key)).toEqual(['coto|caballito', 'coto|']);
  });

  it('precios sin comercio quedan afuera', () => {
    expect(ownStores([price('a', 'p1', '2026-11-01T10:00:00.000Z'), oldPrice('b', 'p1', '2026-11-01T10:00:00.000Z', '  ')], [item('i', 'p1')], [
      purchase('c', '2026-11-01T10:00:00.000Z', [item('x', 'p1')]),
    ], NOW)).toEqual([]);
  });

  it('un precio de antes (solo store + barrio) cuenta', () => {
    const [store] = ownStores([oldPrice('a', 'p1', '2026-11-01T10:00:00.000Z', 'Coto', 'Caballito')], [], [], NOW);
    expect(store).toMatchObject({ key: 'coto|caballito', store: { name: 'Coto', barrio: 'Caballito' }, prices: 1 });
  });

  it('muestra los datos del uso más reciente', () => {
    const [store] = ownStores([
      price('a', 'p1', '2026-11-01T10:00:00.000Z', { ...COTO, name: 'COTO', address: 'Vieja 1' }),
      price('b', 'p1', '2026-11-05T10:00:00.000Z', COTO),
    ], [], [], NOW);
    expect(store.store).toEqual(COTO);
    expect(store.lastUsed).toBe(new Date('2026-11-05T10:00:00.000Z').getTime());
  });

  it('completa la dirección y el punto con los del uso más reciente que los tenga', () => {
    const [store] = ownStores([
      price('a', 'p1', '2026-11-01T10:00:00.000Z', { name: 'Coto', barrio: 'Caballito', lat: -34.1, lng: -58.1 }),
      price('b', 'p1', '2026-11-03T10:00:00.000Z', { name: 'Coto', barrio: 'Caballito', address: 'Rivadavia 1' }),
      price('c', 'p1', '2026-11-02T10:00:00.000Z', { name: 'Coto', barrio: 'Caballito', address: 'Rivadavia 2', lat: -34.2, lng: -58.2 }),
      price('d', 'p1', '2026-11-05T10:00:00.000Z', { name: 'Coto', barrio: 'Caballito' }),
    ], [], [], NOW);
    expect(store.store).toEqual({ name: 'Coto', barrio: 'Caballito', address: 'Rivadavia 1', lat: -34.2, lng: -58.2 });
  });

  it('el carrito cuenta como ahora', () => {
    const [store] = ownStores(
      [price('a', 'p1', '2026-11-05T10:00:00.000Z', { ...COTO, address: 'Otra 1' })],
      [item('i', 'p2', COTO)], [], NOW,
    );
    expect(store.store).toEqual(COTO);
    expect(store.lastUsed).toBe(NOW);
  });

  it('del usado más recientemente al más viejo', () => {
    const stores = ownStores(
      [price('a', 'p1', '2026-11-01T10:00:00.000Z', COTO), price('b', 'p1', '2026-11-03T10:00:00.000Z', LUNA)],
      [],
      [purchase('c', '2026-11-04T10:00:00.000Z', [item('x', 'p1')], 'Kiosco')],
      NOW,
    );
    expect(stores.map(s => s.store.name)).toEqual(['Kiosco', 'Super Luna', 'Coto']);
  });

  it('cuenta productos distintos, precios, compras e ítems del carrito', () => {
    const [store] = ownStores(
      [
        price('a', 'p1', '2026-11-01T10:00:00.000Z', LUNA), price('b', 'p1', '2026-11-02T10:00:00.000Z', LUNA),
        price('c', 'p2', '2026-11-02T10:00:00.000Z', LUNA), price('d', 'p9', '2026-11-02T10:00:00.000Z', COTO),
      ],
      [item('i1', 'p2', LUNA), item('i2', 'p3', LUNA), item('i3', 'p4')],
      [
        purchase('c1', '2026-10-01T10:00:00.000Z', [item('x', 'p5', LUNA)], 'Super Luna', 'Almagro'),
        purchase('c2', '2026-10-02T10:00:00.000Z', [item('y', 'p1', LUNA)], 'Super Luna', 'Almagro'),
        purchase('c3', '2026-10-03T10:00:00.000Z', [item('z', 'p6', COTO)], 'Coto', 'Caballito'),
      ],
      NOW,
    );
    expect(store).toMatchObject({ key: 'super luna|almagro', products: 4, prices: 3, inCart: 2, purchases: 2 });
  });

  it('una sucursal del SEPA lleva fromSepa', () => {
    const [store] = ownStores([price('a', 'p1', '2026-11-01T10:00:00.000Z', SEPA)], [], [], NOW);
    expect(store).toMatchObject({ key: 'sepa:10-1-123', fromSepa: true, store: SEPA });
  });
});

describe('filterStores', () => {
  const stores = ownStores([
    price('a', 'p1', '2026-11-01T10:00:00.000Z', COTO),
    price('b', 'p1', '2026-11-02T10:00:00.000Z', { name: 'Almacén Doña Rosa', barrio: 'Boedo' }),
    price('c', 'p1', '2026-11-03T10:00:00.000Z', LUNA),
  ], [], [], NOW);

  it('sin texto devuelve todos', () => {
    expect(filterStores(stores, '  ')).toBe(stores);
  });

  it.each([
    ['por nombre', 'coto', ['Coto']],
    ['sin acentos', 'almacen dona', ['Almacén Doña Rosa']],
    ['por dirección', 'rivadavia', ['Coto']],
    ['por barrio', 'ALMAGRO', ['Super Luna']],
    ['cada palabra en algún campo', 'luna almagro', ['Super Luna']],
    ['sin coincidencias', 'jumbo', []],
  ])('%s', (_label, query, names) => {
    expect(filterStores(stores, query).map(s => s.store.name)).toEqual(names);
  });
});

describe('mergeTarget', () => {
  const stores = ownStores([
    price('a', 'p1', '2026-11-01T10:00:00.000Z', { name: 'Cotto', barrio: 'Caballito' }),
    price('b', 'p1', '2026-11-02T10:00:00.000Z', COTO),
    price('c', 'p1', '2026-11-03T10:00:00.000Z', SEPA),
  ], [], [], NOW);

  it('el otro comercio con el storeKey nuevo', () => {
    expect(mergeTarget(stores, 'cotto|caballito', { name: 'coto', barrio: 'caballito ' })?.key).toBe('coto|caballito');
  });

  it('null si la clave no cambia o no hay otro', () => {
    expect(mergeTarget(stores, 'coto|caballito', { name: 'Coto', barrio: 'Caballito', address: 'Otra 1' })).toBeNull();
    expect(mergeTarget(stores, 'cotto|caballito', { name: 'Coto', barrio: 'Boedo' })).toBeNull();
  });
});

describe('applyStoreEdit', () => {
  const EDITED: StoreRef = { name: 'Coto', barrio: 'Caballito', address: 'Av. Rivadavia 5100' };
  const COTTO: StoreRef = { name: 'Cotto', barrio: 'Caballito', address: 'Rivadavia 5000', lat: -34.6, lng: -58.43 };

  function data() {
    return {
      prices: [
        price('a', 'p1', '2026-11-01T10:00:00.000Z', COTTO, 1500),
        oldPrice('b', 'p2', '2026-11-02T10:00:00.000Z', 'cotto', 'Caballito'),
        price('c', 'p1', '2026-11-03T10:00:00.000Z', LUNA, 1600),
      ],
      cart: [item('i1', 'p1', COTTO), item('i2', 'p2', LUNA), item('i3', 'p3')],
      purchases: [
        purchase('c1', '2026-10-01T10:00:00.000Z', [item('x', 'p1', COTTO), item('y', 'p2', COTTO)], 'Cotto', 'Caballito'),
        purchase('c2', '2026-10-02T10:00:00.000Z', [item('z', 'p1')], 'Cotto', 'Caballito'),
        purchase('c3', '2026-10-03T10:00:00.000Z', [item('w', 'p1', LUNA)], 'Super Luna', 'Almagro'),
      ],
    };
  }

  it('reescribe los precios: storeRef, store y barrio', () => {
    const before = data();
    const after = applyStoreEdit(before, ['cotto|caballito'], EDITED);
    expect(after.prices[0]).toEqual({ ...before.prices[0], storeRef: EDITED, store: 'Coto', barrio: 'Caballito' });
    expect(after.prices[1]).toEqual({ ...before.prices[1], storeRef: EDITED, store: 'Coto', barrio: 'Caballito' });
    expect(after.prices[2]).toBe(before.prices[2]);
  });

  it('sin barrio, el precio queda con "Sin especificar" y la compra sin barrio', () => {
    const edited = { name: 'Coto' };
    const after = applyStoreEdit(data(), ['cotto|caballito'], edited);
    expect(after.prices[0].barrio).toBe(NO_BARRIO);
    expect(after.purchases[0]).not.toHaveProperty('barrio');
    expect(after.purchases[0].store).toBe('Coto');
  });

  it('reescribe el carrito sin tocar precio ni cantidad', () => {
    const before = data();
    const after = applyStoreEdit(before, ['cotto|caballito'], EDITED);
    expect(after.cart[0]).toEqual({ ...before.cart[0], store: EDITED });
    expect(after.cart[1]).toBe(before.cart[1]);
    expect(after.cart[2]).toBe(before.cart[2]);
  });

  it('reescribe las compras (la compra y sus ítems) sin tocar totales, montos ni fechas', () => {
    const before = data();
    const after = applyStoreEdit(before, ['cotto|caballito'], EDITED);
    expect(after.purchases[0]).toEqual({
      ...before.purchases[0], store: 'Coto', barrio: 'Caballito',
      items: before.purchases[0].items.map(i => ({ ...i, store: EDITED })),
    });
    // Compra de antes: solo store + barrio
    expect(after.purchases[1]).toEqual({ ...before.purchases[1], store: 'Coto', barrio: 'Caballito' });
    expect(after.purchases[1].items).toBe(before.purchases[1].items);
    expect(after.purchases[2]).toBe(before.purchases[2]);
  });

  it('quitar la dirección o el punto los quita de todos', () => {
    const edited = { name: 'Cotto', barrio: 'Caballito' };
    const after = applyStoreEdit(data(), ['cotto|caballito'], edited);
    expect(after.prices[0].storeRef).toEqual(edited);
    expect(after.cart[0].store).toEqual(edited);
    expect(after.purchases[0].items[0].store).toEqual(edited);
  });

  it('junta dos claves con los datos editados', () => {
    const before = data();
    const after = applyStoreEdit(before, ['cotto|caballito', 'super luna|almagro'], EDITED);
    expect(after.prices.map(p => p.storeRef)).toEqual([EDITED, EDITED, EDITED]);
    expect(after.cart.map(i => i.store)).toEqual([EDITED, EDITED, undefined]);
    expect(after.purchases.map(p => p.store)).toEqual(['Coto', 'Coto', 'Coto']);
  });

  it('sin cambios devuelve las mismas referencias', () => {
    const before = {
      prices: [price('a', 'p1', '2026-11-01T10:00:00.000Z', EDITED)],
      cart: [item('i1', 'p1', EDITED)],
      purchases: [purchase('c1', '2026-10-01T10:00:00.000Z', [item('x', 'p1', EDITED)], 'Coto', 'Caballito')],
    };
    const after = applyStoreEdit(before, ['coto|caballito'], { ...EDITED });
    expect(after.prices).toBe(before.prices);
    expect(after.cart).toBe(before.cart);
    expect(after.purchases).toBe(before.purchases);
  });

  it('otra clave no cambia nada', () => {
    const before = data();
    const after = applyStoreEdit(before, ['jumbo|'], EDITED);
    expect(after.prices).toBe(before.prices);
    expect(after.cart).toBe(before.cart);
    expect(after.purchases).toBe(before.purchases);
  });
});

describe('storeDeleteBlockedReason', () => {
  const base = { key: 'coto|', store: { name: 'Coto' }, fromSepa: false, products: 1, prices: 1, purchases: 0, inCart: 0, lastUsed: NOW };

  it('sin compras ni sepaId se puede eliminar', () => {
    expect(storeDeleteBlockedReason(base)).toBeNull();
  });

  it.each([
    [1, 'No se puede eliminar: está en 1 compra de tu historial. Podés editarlo.'],
    [3, 'No se puede eliminar: está en 3 compras de tu historial. Podés editarlo.'],
  ])('con %i compras', (purchases, text) => {
    expect(storeDeleteBlockedReason({ ...base, purchases })).toBe(text);
  });

  it('una sucursal de Precios Claros no se elimina', () => {
    expect(storeDeleteBlockedReason({ ...base, fromSepa: true })).toBe('No se puede eliminar: es una sucursal de Precios Claros.');
  });
});

describe('storeProducts', () => {
  const products = [
    { id: 'p1', name: 'Leche' }, { id: 'p2', name: 'Yerba' }, { id: 'p3', name: 'Arroz' }, { id: 'p4', name: 'Pan' },
    { id: 'p5', name: 'Café' },
  ];

  it('productos de precios, carrito y compras del comercio, sin repetir y en orden', () => {
    const list = storeProducts('super luna|almagro', products,
      [
        price('a', 'p1', '2026-11-01T10:00:00.000Z', LUNA), price('b', 'p2', '2026-11-05T10:00:00.000Z', LUNA),
        price('c', 'p1', '2026-11-03T10:00:00.000Z', LUNA), price('d', 'p5', '2026-11-09T10:00:00.000Z', COTO),
      ],
      [item('i1', 'p4', LUNA), item('i2', 'p1', LUNA), item('i3', 'p5')],
      [purchase('c1', '2026-10-01T10:00:00.000Z', [item('x', 'p3', LUNA), item('y', 'p1', LUNA)], 'Super Luna', 'Almagro')],
    );
    expect(list.map(sp => sp.product.id)).toEqual(['p2', 'p1', 'p3', 'p4']);
    expect(list[1]).toMatchObject({ inCart: true, purchases: 1 });
    expect(list[1].prices.map(p => p.id)).toEqual(['c', 'a']);
    expect(list[0]).toMatchObject({ inCart: false, purchases: 0 });
    expect(list[2]).toMatchObject({ prices: [], inCart: false, purchases: 1 });
    expect(list[3]).toMatchObject({ prices: [], inCart: true, purchases: 0 });
  });

  it('una compra de antes cuenta todos sus productos', () => {
    const list = storeProducts('kiosco|', products, [], [], [
      purchase('c1', '2026-10-01T10:00:00.000Z', [item('x', 'p3'), item('y', 'p2')], 'Kiosco'),
      purchase('c2', '2026-10-02T10:00:00.000Z', [item('z', 'p3')], 'Kiosco'),
    ]);
    expect(list.map(sp => [sp.product.id, sp.purchases])).toEqual([['p3', 2], ['p2', 1]]);
  });

  it('un producto que ya no existe no se muestra', () => {
    const list = storeProducts('super luna|almagro', products, [price('a', 'gone', '2026-11-01T10:00:00.000Z', LUNA)], [], [
      purchase('c1', '2026-10-01T10:00:00.000Z', [item('x', 'gone2', LUNA)], 'Super Luna', 'Almagro'),
    ]);
    expect(list).toEqual([]);
  });

  it('otro comercio no tiene productos', () => {
    expect(storeProducts('jumbo|', products, [price('a', 'p1', '2026-11-01T10:00:00.000Z', LUNA)], [], [])).toEqual([]);
  });
});

describe('storeCounts', () => {
  const base = { key: 'coto|', store: { name: 'Coto' }, fromSepa: false, products: 0, prices: 0, purchases: 0, inCart: 0, lastUsed: NOW };

  it('solo las partes mayores a 0, en singular o plural', () => {
    expect(storeCounts({ ...base, products: 8, prices: 12, purchases: 3, inCart: 1 }))
      .toBe('8 productos · 12 precios · 3 compras · 1 en el carrito');
    expect(storeCounts({ ...base, products: 1, prices: 1, purchases: 1 })).toBe('1 producto · 1 precio · 1 compra');
    expect(storeCounts({ ...base, products: 2, inCart: 2 })).toBe('2 productos · 2 en el carrito');
  });
});

describe('storePageUrl', () => {
  it('lleva la clave codificada', () => {
    expect(storePageUrl('coto|caballito')).toBe('/mis-aportes/comercio?k=coto%7Ccaballito');
    expect(storePageUrl('super luna|')).toBe('/mis-aportes/comercio?k=super%20luna%7C');
  });
});

describe('storeDeleteMessage', () => {
  const base = { key: 'coto|', store: { name: 'Coto' }, fromSepa: false, products: 1, prices: 0, purchases: 0, inCart: 0, lastUsed: NOW };

  it.each([
    [{ prices: 3, inCart: 2 }, false, 'Se borran sus 3 precios y sus 2 productos del carrito pasan a "Sin comercio". No se puede deshacer.'],
    [{ prices: 1, inCart: 1 }, false, 'Se borra su precio y su producto del carrito pasa a "Sin comercio". No se puede deshacer.'],
    [{ prices: 4 }, false, 'Se borran sus 4 precios. No se puede deshacer.'],
    [{ inCart: 2 }, false, 'Sus 2 productos del carrito pasan a "Sin comercio". No se puede deshacer.'],
    [{ prices: 2 }, true, 'Se borran sus 2 precios. No se puede deshacer. También en tus otros dispositivos.'],
  ])('%o', (counts, signedIn, text) => {
    expect(storeDeleteMessage({ ...base, ...counts }, signedIn)).toBe(text);
  });
});

describe('ownPriceRows', () => {
  const products = [{ id: 'p1', name: 'Leche' }, { id: 'p2', name: 'Yerba Playadito' }];
  const rows = ownPriceRows([
    price('a', 'p1', '2026-11-01T10:00:00.000Z', COTO),
    oldPrice('b', 'p2', '2026-11-05T10:00:00.000Z', 'Almacén Doña Rosa'),
    price('c', 'p1', '2026-11-03T10:00:00.000Z'),
    price('d', 'gone', '2026-11-09T10:00:00.000Z', COTO),
  ], products);

  it('del más nuevo al más viejo, sin los de productos que ya no existen', () => {
    expect(rows.map(r => r.price.id)).toEqual(['b', 'c', 'a']);
  });

  it('el comercio con su barrio, o nada sin comercio', () => {
    expect(rows.map(r => r.store)).toEqual(['Almacén Doña Rosa', undefined, 'Coto, Caballito']);
  });

  it.each([
    ['por producto', 'playadito', ['b']],
    ['por comercio, sin acentos', 'almacen', ['b']],
    ['por barrio', 'caballito', ['a']],
    ['sin texto', ' ', ['b', 'c', 'a']],
  ])('filtra %s', (_label, query, ids) => {
    expect(filterPriceRows(rows, query).map(r => r.price.id)).toEqual(ids);
  });
});
