'use client';

import { Pencil, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { DELETE_PRICE_ATTR, deletePriceLabel, editPriceLabel } from '@/components/EditPriceDialog';
import { formatDate, formatMoney } from '@/lib/format';
import { filterPriceRows, PriceRow } from '@/lib/own-stores';
import { EmptyList, FilterField, ROW_DELETE_BUTTON, ROW_ICON_BUTTON, ShowMore } from './ui';

const PAGE = 50;

/**
 * Pestaña Precios: del más nuevo al más viejo; cada fila abre el detalle del producto y lleva Editar y Borrar (spec 42)
 */
export default function PricesTab({ rows, query, onQuery, onEdit, onDelete }: {
  rows: PriceRow[]; query: string; onQuery: (value: string) => void;
  onEdit: (row: PriceRow) => void; onDelete: (row: PriceRow) => void;
}) {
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
            {filtered.slice(0, limit).map(row => {
              const { price, product, store } = row;
              return (
                <li key={price.id} className="flex items-center pr-1">
                  <Link href={`/product/${product.id}`} className="list-row min-w-0 flex-1">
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
                  </Link>
                  <button type="button" onClick={() => onEdit(row)} aria-label={editPriceLabel(price, product.name)}
                    className={ROW_ICON_BUTTON}>
                    <Pencil aria-hidden="true" className="size-5" />
                  </button>
                  <button type="button" onClick={() => onDelete(row)} aria-label={deletePriceLabel(price, product.name)}
                    {...{ [DELETE_PRICE_ATTR]: price.id }} className={ROW_DELETE_BUTTON}>
                    <Trash2 aria-hidden="true" className="size-5" />
                  </button>
                </li>
              );
            })}
          </ul>
          <ShowMore remaining={filtered.length - limit} step={PAGE} onMore={() => setLimit(l => l + PAGE)} />
        </>
      )}
    </>
  );
}
