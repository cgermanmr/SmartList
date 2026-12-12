'use client';

import { ArrowLeft, ChevronRight, Store, Users } from 'lucide-react';
import Link from 'next/link';
import { TONE_CLASS, TONE_ICON } from '@/components/MerchantStatusBadge';
import { MyMerchantStore, rubroLabel, statusText, statusTone } from '@/lib/merchant';

/** Inicio con comercio: el estado con su motivo, el local y el equipo */
export default function MerchantHome({ store }: { store: MyMerchantStore }) {
  const tone = statusTone(store.status);
  const Icon = TONE_ICON[tone];
  const { title, detail } = statusText(store);
  const members = store.members.length;

  return (
    <div className="mx-auto max-w-lg">
      <h1 className="break-words text-3xl font-bold">{store.name}</h1>
      <p className="mt-1 text-gray-700">
        {rubroLabel(store.rubro)} · {store.address}{store.barrio ? `, ${store.barrio}` : ''}
      </p>

      <section aria-labelledby="merchant-status" className={`mt-5 flex items-start gap-3 rounded-2xl p-5 ${TONE_CLASS[tone]}`}>
        <Icon aria-hidden="true" className="mt-0.5 size-6 shrink-0" />
        <div className="min-w-0">
          <h2 id="merchant-status" className="text-lg font-semibold">{title}</h2>
          {detail && <p className="mt-1 break-words">{detail}</p>}
        </div>
      </section>

      <ul className="card mt-4 divide-y divide-gray-200 overflow-hidden">
        <li>
          <Link href="/comercio/local" className="list-row min-h-14">
            <Store aria-hidden="true" className="size-5 shrink-0 text-primary-700" />
            <span className="min-w-0 flex-1 font-semibold">Datos del local</span>
            <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-gray-500" />
          </Link>
        </li>
        <li>
          <Link href="/comercio/equipo" className="list-row min-h-14">
            <Users aria-hidden="true" className="size-5 shrink-0 text-primary-700" />
            <span className="min-w-0 flex-1 font-semibold">Equipo</span>
            <span className="text-gray-600">{members === 1 ? '1 integrante' : `${members} integrantes`}</span>
            <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-gray-500" />
          </Link>
        </li>
      </ul>

      <Link href="/"
        className="-ml-2 mt-6 inline-flex min-h-11 items-center gap-1 rounded-xl px-2 font-semibold text-primary-700 hover:bg-primary-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500">
        <ArrowLeft aria-hidden="true" className="size-5" /> Ir a El Changuito
      </Link>
    </div>
  );
}
