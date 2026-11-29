import { describe, expect, it } from 'vitest';
import { Price, StoreRef, Visit } from './models';
import { NO_BARRIO } from './store';
import { lastPriceAt, lastPriceElsewhere, parseAmount, parseVisit, todayPriceAt, VISIT_HOURS, visitPrices } from './visit';

// Fechas en hora local: "hoy" es el día local, igual en Argentina y en el CI en UTC

const COTO: StoreRef = { name: 'Coto', barrio: 'Caballito', address: 'Av. Rivadavia 5000' };
const DIA: StoreRef = { name: 'Día', barrio: 'Almagro' };
const SUCURSAL: StoreRef = { name: 'Coto — Caballito', sepaId: '10-1-123', chain: 'Coto' };

function price(id: string, productId: string, date: Date, store?: StoreRef, amount = 100): Price {
  return {
    id, productId, amount, date,
    barrio: store?.barrio ?? NO_BARRIO,
    ...(store && { store: store.name, storeRef: store }),
  };
}

describe('parseVisit', () => {
  const now = new Date(2026, 10, 29, 18, 0).getTime();
  const visit: Visit = { store: COTO, startedAt: new Date(2026, 10, 29, 10, 0).toISOString(), priceIds: ['a', 'b'] };

  it('devuelve la visita guardada', () => {
    expect(parseVisit(JSON.parse(JSON.stringify(visit)), now)).toEqual(visit);
  });

  it('una sucursal del SEPA con coordenadas es válida', () => {
    const store = { ...SUCURSAL, lat: -34.6, lng: -58.4 };
    expect(parseVisit({ ...visit, store }, now)?.store).toEqual(store);
  });

  it(`vence a las ${VISIT_HOURS} h`, () => {
    const started = new Date(2026, 10, 29, 6, 0).getTime();
    const raw = { ...visit, startedAt: new Date(started).toISOString() };
    expect(parseVisit(raw, started + VISIT_HOURS * 3_600_000)).not.toBeNull();
    expect(parseVisit(raw, started + VISIT_HOURS * 3_600_000 + 1)).toBeNull();
  });

  it('una forma inválida es null', () => {
    expect(parseVisit(null, now)).toBeNull();
    expect(parseVisit('visita', now)).toBeNull();
    expect(parseVisit({ ...visit, store: undefined }, now)).toBeNull();
    expect(parseVisit({ ...visit, store: { name: '  ' } }, now)).toBeNull();
    expect(parseVisit({ ...visit, store: { name: 'Coto', lat: '1' } }, now)).toBeNull();
    expect(parseVisit({ ...visit, startedAt: 'ayer' }, now)).toBeNull();
    expect(parseVisit({ ...visit, startedAt: 12 }, now)).toBeNull();
    expect(parseVisit({ ...visit, priceIds: 'a' }, now)).toBeNull();
    expect(parseVisit({ ...visit, priceIds: ['a', 2] }, now)).toBeNull();
  });
});

describe('todayPriceAt', () => {
  const now = new Date(2026, 10, 29, 18, 0).getTime();

  it('el más reciente de hoy en ese comercio', () => {
    const prices = [
      price('1', 'p', new Date(2026, 10, 29, 9, 0), COTO, 100),
      price('2', 'p', new Date(2026, 10, 29, 11, 0), COTO, 110),
      price('3', 'p', new Date(2026, 10, 28, 20, 0), COTO, 90),
    ];
    expect(todayPriceAt(prices, 'p', COTO, now)?.id).toBe('2');
  });

  it('hoy es el día local: las 00:30 cuentan, las 23:50 de ayer no', () => {
    const prices = [price('ayer', 'p', new Date(2026, 10, 28, 23, 50), COTO)];
    expect(todayPriceAt(prices, 'p', COTO, now)).toBeNull();
    const early = [price('hoy', 'p', new Date(2026, 10, 29, 0, 30), COTO)];
    expect(todayPriceAt(early, 'p', COTO, now)?.id).toBe('hoy');
  });

  it('lee la fecha guardada como string', () => {
    const prices = [{ ...price('1', 'p', new Date(2026, 10, 29, 9, 0), COTO), date: new Date(2026, 10, 29, 9, 0).toISOString() as unknown as Date }];
    expect(todayPriceAt(prices, 'p', COTO, now)?.id).toBe('1');
  });

  it('otro comercio u otro producto no cuentan', () => {
    const prices = [
      price('1', 'p', new Date(2026, 10, 29, 9, 0), DIA),
      price('2', 'q', new Date(2026, 10, 29, 9, 0), COTO),
      price('3', 'p', new Date(2026, 10, 29, 9, 0)),
    ];
    expect(todayPriceAt(prices, 'p', COTO, now)).toBeNull();
  });

  it('el mismo comercio por storeKey, aunque cambie la dirección o las mayúsculas', () => {
    const prices = [price('1', 'p', new Date(2026, 10, 29, 9, 0), { name: ' coto ', barrio: 'caballito' })];
    expect(todayPriceAt(prices, 'p', COTO, now)?.id).toBe('1');
  });

  it('un precio de antes sin storeRef (store + barrio) cuenta', () => {
    const old: Price = { id: '1', productId: 'p', amount: 100, date: new Date(2026, 10, 29, 9, 0), barrio: 'Caballito', store: 'Coto' };
    expect(todayPriceAt([old], 'p', COTO, now)?.id).toBe('1');
  });

  it('una sucursal del SEPA por sepaId', () => {
    const prices = [price('1', 'p', new Date(2026, 10, 29, 9, 0), { ...SUCURSAL, name: 'Otro nombre' })];
    expect(todayPriceAt(prices, 'p', SUCURSAL, now)?.id).toBe('1');
  });
});

describe('lastPriceAt y lastPriceElsewhere', () => {
  const prices = [
    price('coto-viejo', 'p', new Date(2026, 9, 1), COTO, 80),
    price('coto', 'p', new Date(2026, 10, 1), COTO, 90),
    price('dia', 'p', new Date(2026, 10, 20), DIA, 95),
    price('sin-comercio', 'p', new Date(2026, 10, 25)),
    price('otro', 'q', new Date(2026, 10, 26), DIA),
  ];

  it('lastPriceAt: el último en ese comercio', () => {
    expect(lastPriceAt(prices, 'p', COTO)?.id).toBe('coto');
    expect(lastPriceAt(prices, 'p', SUCURSAL)).toBeNull();
  });

  it('lastPriceElsewhere: el último en otro comercio, sin los que no tienen comercio', () => {
    expect(lastPriceElsewhere(prices, 'p', COTO)?.id).toBe('dia');
    expect(lastPriceElsewhere(prices, 'p', DIA)?.id).toBe('coto');
    expect(lastPriceElsewhere(prices, 'r', COTO)).toBeNull();
  });
});

describe('visitPrices', () => {
  it('del último al primero, sin los que ya no existen', () => {
    const visit: Visit = { store: COTO, startedAt: new Date().toISOString(), priceIds: ['a', 'borrado', 'b', 'c'] };
    const prices = [
      price('c', 'p', new Date(2026, 10, 29, 12), COTO),
      price('a', 'p', new Date(2026, 10, 29, 10), COTO),
      price('b', 'q', new Date(2026, 10, 29, 11), COTO),
      price('x', 'q', new Date(2026, 10, 29, 11), COTO),
    ];
    expect(visitPrices(visit, prices).map(p => p.id)).toEqual(['c', 'b', 'a']);
  });
});

describe('parseAmount', () => {
  it('acepta coma o punto; vacío, 0 o texto es null', () => {
    expect(parseAmount('4300')).toBe(4300);
    expect(parseAmount('4300,5')).toBe(4300.5);
    expect(parseAmount('12.25')).toBe(12.25);
    expect(parseAmount('')).toBeNull();
    expect(parseAmount('  ')).toBeNull();
    expect(parseAmount('0')).toBeNull();
    expect(parseAmount('-3')).toBeNull();
    expect(parseAmount('abc')).toBeNull();
  });
});
