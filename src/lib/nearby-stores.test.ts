import { describe, expect, it } from 'vitest';
import type { GroupNearPrice, GroupPrice } from './group';
import type { Price, StoreRef } from './models';
import { compareNearbyRows, nearbySummary } from './nearby-stores';
import type { OwnNearPrice } from './price-form';
import type { ValidationStatus } from './price-validation';
import type { NearbyPrice } from './sepa';

function branch(id: string, price: number, distanceKm: number, chain = 'Coto'): NearbyPrice {
  return {
    ean: '7790000000001', price, distanceKm,
    branch: {
      id, chain, name: `Sucursal ${id}`, address: null, barrio: null, localidad: null, provincia: 'AR-C',
      lat: -34.6, lng: -58.4, updated: '2026-11-27',
    },
  };
}

function own(id: string, amount: number, distanceKm: number, storeRef: StoreRef = { name: `Almacén ${id}`, lat: -34.6, lng: -58.4 }): OwnNearPrice {
  const price: Price = {
    id, productId: 'p1', amount, date: new Date('2026-11-20'), barrio: 'Almagro', store: storeRef.name, storeRef,
  };
  return { price, distanceKm };
}

function group(id: string, amount: number, distanceKm: number, status: ValidationStatus = 'sin_validar', member = 'Ana'): GroupNearPrice {
  const price: GroupPrice = {
    ean: '7790000000001', amount, date: '2026-11-20', store: { name: `Kiosco ${id}`, lat: -34.6, lng: -58.4 },
    member, memberId: `u-${id}`, priceId: id, fingerprint: 'f', validation: { status, votes: [] },
  };
  return { price, distanceKm };
}

// ── compareNearbyRows ─────────────────────────────────────

describe('compareNearbyRows', () => {
  const sort = (rows: { price: number; distanceKm: number; key: string }[]) =>
    [...rows].sort(compareNearbyRows).map(r => r.key);

  it('ordena por precio, de menor a mayor', () => {
    expect(sort([
      { price: 300, distanceKm: 1, key: 'a' },
      { price: 100, distanceKm: Infinity, key: 'b' },
      { price: 200, distanceKm: 0.5, key: 'c' },
    ])).toEqual(['b', 'c', 'a']);
  });

  it('a igual precio, las que tienen distancia primero (de la más cerca a la más lejos) y después las sin distancia', () => {
    expect(sort([
      { price: 100, distanceKm: Infinity, key: 'a' },
      { price: 100, distanceKm: 2, key: 'b' },
      { price: 100, distanceKm: 0.5, key: 'c' },
    ])).toEqual(['c', 'b', 'a']);
  });

  it('a igual precio y distancia, por key', () => {
    expect(sort([
      { price: 100, distanceKm: Infinity, key: 'propio-2' },
      { price: 100, distanceKm: Infinity, key: 'propio-1' },
      { price: 100, distanceKm: 1, key: 'z' },
      { price: 100, distanceKm: 1, key: 'y' },
    ])).toEqual(['y', 'z', 'propio-1', 'propio-2']);
  });
});

// ── nearbySummary ─────────────────────────────────────────

describe('nearbySummary', () => {
  it('sin candidatos, undefined', () => {
    expect(nearbySummary([], [], [])).toBeUndefined();
  });

  it('el mejor es una sucursal: la cadena, sin quién', () => {
    const summary = nearbySummary([branch('10-1-1', 200, 0.4, 'Coto'), branch('10-1-2', 150, 1.2, 'Dia')], [own('a', 180, 0.3)], []);
    expect(summary).toEqual({ best: { price: 150, name: 'Dia', distanceKm: 1.2, who: '' }, count: 3 });
  });

  it('el mejor es un precio propio: el nombre del comercio y "vos"', () => {
    const summary = nearbySummary([branch('10-1-1', 200, 0.4)], [own('a', 120, 0.35)], []);
    expect(summary?.best).toEqual({ price: 120, name: 'Almacén a', distanceKm: 0.35, who: 'vos' });
  });

  it('el mejor es un precio del grupo: el nombre del comercio y el apodo', () => {
    const summary = nearbySummary([branch('10-1-1', 200, 0.4)], [own('a', 150, 0.3)], [group('g', 110, 0.8, 'validado', 'Lucía')]);
    expect(summary?.best).toEqual({ price: 110, name: 'Kiosco g', distanceKm: 0.8, who: 'Lucía' });
  });

  it('un Dudoso del grupo no cuenta ni para el mejor ni para N', () => {
    const summary = nearbySummary([branch('10-1-1', 200, 0.4)], [], [group('g', 50, 0.1, 'dudoso')]);
    expect(summary).toEqual({ best: { price: 200, name: 'Coto', distanceKm: 0.4, who: '' }, count: 1 });
  });

  it('solo Dudosos del grupo: undefined', () => {
    expect(nearbySummary([], [], [group('g', 50, 0.1, 'dudoso')])).toBeUndefined();
  });

  it('a igual precio, el más cerca', () => {
    const summary = nearbySummary([branch('10-1-1', 100, 0.9)], [own('a', 100, 0.2)], []);
    expect(summary?.best.who).toBe('vos');
  });

  it('a igual precio y distancia: la sucursal, después el propio y después el del grupo', () => {
    expect(nearbySummary([branch('10-1-1', 100, 0.5)], [own('a', 100, 0.5)], [group('g', 100, 0.5)])?.best.who).toBe('');
    expect(nearbySummary([], [own('a', 100, 0.5)], [group('g', 100, 0.5)])?.best.who).toBe('vos');
  });

  it('sin sucursales, el mejor de los propios y del grupo', () => {
    const summary = nearbySummary([], [own('a', 300, 0.5)], [group('g', 250, 1)]);
    expect(summary).toEqual({ best: { price: 250, name: 'Kiosco g', distanceKm: 1, who: 'Ana' }, count: 2 });
  });

  it('N no repite un comercio que es propio y sucursal a la vez (mismo sepaId)', () => {
    const atBranch = own('a', 180, 0.4, { name: 'Coto — Sucursal 10-1-1', sepaId: '10-1-1', lat: -34.6, lng: -58.4 });
    const summary = nearbySummary([branch('10-1-1', 200, 0.4), branch('10-1-2', 210, 1)], [atBranch], []);
    expect(summary?.count).toBe(2);
  });

  it('N no repite dos precios del grupo del mismo comercio', () => {
    const a = group('g', 100, 0.5, 'sin_validar', 'Ana');
    const b = { ...group('g', 110, 0.5, 'sin_validar', 'Pedro') };
    expect(nearbySummary([], [], [a, b])?.count).toBe(1);
  });
});
