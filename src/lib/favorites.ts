import type { CartItem, Product } from './models';

// ── Productos favoritos (spec 37) ───────────────────

/** Marcado como favorito: tiene la fecha en que se marcó */
export function isFavorite(product: Product): boolean {
  return product.favoriteAt != null;
}

/** Favoritos del más reciente al más viejo y el resto en el orden recibido */
export function splitFavorites(products: Product[]): { favorites: Product[]; rest: Product[] } {
  const favorites: Product[] = [];
  const rest: Product[] = [];
  for (const p of products) (isFavorite(p) ? favorites : rest).push(p);
  // sort es estable: a igual fecha queda el orden recibido
  favorites.sort((a, b) => favoriteTime(b) - favoriteTime(a));
  return { favorites, rest };
}

/** Los favoritos sin ítem en el carrito (por productId), en el mismo orden */
export function missingFromCart(favorites: Product[], cart: CartItem[]): Product[] {
  const inCart = new Set(cart.map(i => i.productId));
  return favorites.filter(p => !inCart.has(p.id));
}

function favoriteTime(p: Product): number {
  const t = p.favoriteAt ? new Date(p.favoriteAt).getTime() : NaN;
  return Number.isNaN(t) ? 0 : t;
}
