'use client';

import { ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { filterStores, OwnStore, storeCounts, storePageUrl } from '@/lib/own-stores';
import { EmptyList, FilterField, OriginPill, ShowMore } from './ui';

const PAGE = 50;

/** Pestaña Comercios: todos los comercios propios, del usado más recientemente al más viejo */
export default function StoresTab({ stores, query, onQuery }: {
  stores: OwnStore[]; query: string; onQuery: (value: string) => void;
}) {
  const [limit, setLimit] = useState(PAGE);

  if (stores.length === 0) {
    return <EmptyList title="Todavía no cargaste comercios" text="Se suman al cargar un precio o al comprar en un comercio." />;
  }

  const visible = filterStores(stores, query);

  return (
    <>
      <FilterField id="filtro-comercios" label="Filtrar comercios" value={query}
        onChange={value => { onQuery(value); setLimit(PAGE); }} />
      {visible.length === 0 ? (
        <p className="py-12 text-center text-lg text-gray-500">Ningún comercio coincide con &quot;{query.trim()}&quot;</p>
      ) : (
        <>
          <ul className="card mt-4 divide-y divide-gray-200 overflow-hidden">
            {visible.slice(0, limit).map(store => <StoreRow key={store.key} store={store} />)}
          </ul>
          <ShowMore remaining={visible.length - limit} step={PAGE} onMore={() => setLimit(l => l + PAGE)} />
        </>
      )}
    </>
  );
}

function StoreRow({ store }: { store: OwnStore }) {
  const place = store.store.address ?? store.store.barrio;
  return (
    <li>
      <Link href={storePageUrl(store.key)} className="list-row">
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2">
            <span className="min-w-0 truncate font-semibold">{store.store.name}</span>
            {store.fromSepa && <OriginPill fromSepa />}
          </span>
          {place && <span className="block truncate text-sm text-gray-600">{place}</span>}
          <span className="block text-sm text-gray-500">{storeCounts(store)}</span>
        </span>
        <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-gray-500" />
      </Link>
    </li>
  );
}
