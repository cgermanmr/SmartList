import { describe, expect, it } from 'vitest';
import { isFavorite, splitFavorites } from './favorites';
import type { Product } from './models';

const product = (id: string, favoriteAt?: string): Product => ({ id, name: `Producto ${id}`, favoriteAt });

describe('isFavorite', () => {
  it('con favoriteAt es favorito; sin el campo, no', () => {
    expect(isFavorite(product('1', '2026-11-20T10:00:00.000Z'))).toBe(true);
    expect(isFavorite(product('1'))).toBe(false);
  });
});

describe('splitFavorites', () => {
  it('los favoritos del más reciente al más viejo y el resto en el orden recibido', () => {
    const products = [
      product('1'),
      product('2', '2026-11-20T10:00:00.000Z'),
      product('3'),
      product('4', '2026-11-25T10:00:00.000Z'),
      product('5'),
      product('6', '2026-11-01T10:00:00.000Z'),
    ];
    const { favorites, rest } = splitFavorites(products);
    expect(favorites.map(p => p.id)).toEqual(['4', '2', '6']);
    expect(rest.map(p => p.id)).toEqual(['1', '3', '5']);
  });

  it('lista vacía', () => {
    expect(splitFavorites([])).toEqual({ favorites: [], rest: [] });
  });

  it('sin favoritos, todo queda en el resto en el mismo orden', () => {
    const products = [product('3'), product('1'), product('2')];
    const { favorites, rest } = splitFavorites(products);
    expect(favorites).toEqual([]);
    expect(rest.map(p => p.id)).toEqual(['3', '1', '2']);
  });

  it('a igual fecha conserva el orden recibido', () => {
    const at = '2026-11-20T10:00:00.000Z';
    const { favorites } = splitFavorites([product('2', at), product('1', at)]);
    expect(favorites.map(p => p.id)).toEqual(['2', '1']);
  });

  it('no cambia el array recibido', () => {
    const products = [product('1', '2026-11-01T10:00:00.000Z'), product('2', '2026-11-20T10:00:00.000Z')];
    splitFavorites(products);
    expect(products.map(p => p.id)).toEqual(['1', '2']);
  });
});
