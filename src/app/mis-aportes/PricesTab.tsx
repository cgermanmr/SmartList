'use client';

import { ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { formatDate, formatMoney } from '@/lib/format';
import { filterPriceRows, PriceRow } from '@/lib/own-stores';
import { EmptyList, FilterField, ShowMore } from './ui';

const PAGE = 50;

/** Pestaña Precios: del más nuevo al más viejo; cada fila abre el detalle del producto */
export default function PricesTab({ rows, query, onQuery }: { rows: PriceRow[]; query: string; onQuery: (value: string) => void }) {
  const [limit, setLimit] = useState(PAGE);

  if (rows.length === 0) return <EmptyList title="Todavía no cargaste precios" />;

  const filtered = filterPriceRows(rows, query);

  return (
    <>
      <FilterField id="filtro-precios" label="Filtrar precios" value={query}
        onChange={value => { onQuery(value); setLimit(PAGE); }} />
      {filtered.length === 0 ? (
        <p className="py-12 text-center text-lg text-gray-500">Ningún precio coincide con &quot;{query.trim()}&quot;</p>
      ) : (
        <>
          <ul className="card mt-4 divide-y divide-gray-200 overflow-hidden">
            {filtered.slice(0, limit).map(({ price, product, store }) => (
              <li key={price.id}>
                <Link href={`/product/${product.id}`} className="list-row">
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline justify-between gap-3">
                      <span className="min-w-0 truncate font-semibold">{product.name}</span>
                      <span className="shrink-0 font-semibold tabular-nums">${formatMoney(price.amount)}</span>
                    </span>
                    <span className="flex items-baseline justify-between gap-3 text-sm">
                      <span className={`min-w-0 truncate ${store ? 'text-gray-600' : 'text-gray-500'}`}>{store ?? 'Sin comercio'}</span>
                      <span className="shrink-0 tabular-nums text-gray-500">{formatDate(price.date)}</span>
                    </span>
                  </span>
                  <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-gray-500" />
                </Link>
              </li>
            ))}
          </ul>
          <ShowMore remaining={filtered.length - limit} step={PAGE} onMore={() => setLimit(l => l + PAGE)} />
        </>
      )}
    </>
  );
}
