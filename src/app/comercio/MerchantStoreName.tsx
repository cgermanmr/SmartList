'use client';

import { useMerchant } from './MerchantContext';

/** El nombre del comercio debajo de "Changuito Comercios", como en un cartel; sin comercio, nada */
export default function MerchantStoreName() {
  const { store } = useMerchant();
  if (!store) return null;
  return <span className="truncate text-sm font-semibold text-gray-800">{store.name}</span>;
}
