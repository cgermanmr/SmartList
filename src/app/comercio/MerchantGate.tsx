'use client';

import { RefreshCw, Store } from 'lucide-react';
import Link from 'next/link';
import SignInForm from '@/components/SignInForm';
import { AccountUser, verifyEmailCode } from '@/lib/auth';
import { MyMerchantStore } from '@/lib/merchant';
import { useMerchant, useRefreshOnShow } from './MerchantContext';

interface Props {
  /** Título de la página en los casos que no son el comercio */
  title: string;
  /** Con sesión y sin comercio; por defecto, un link a /comercio */
  noStore?: (user: AccountUser) => React.ReactNode;
  children: (store: MyMerchantStore, user: AccountUser) => React.ReactNode;
}

export const LOADING = <p role="status" className="py-12 text-center text-gray-500">Cargando…</p>;

/**
 * Lo común de cada página del área: sin Supabase, sin sesión (entrar), cargando, error o sin comercio. Con comercio,
 * la página. Al mostrarse vuelve a pedir el comercio
 */
export default function MerchantGate({ title, noStore, children }: Props) {
  const { auth, status, store, retry } = useMerchant();
  useRefreshOnShow();

  if (auth.status === 'off') {
    return (
      <div className="mx-auto max-w-lg">
        <h1 className="mb-4 text-3xl font-bold">{title}</h1>
        <p className="card p-5 text-gray-600">Changuito Comercios no está disponible</p>
      </div>
    );
  }
  if (auth.status === 'loading') return LOADING;
  if (auth.status === 'out') {
    return (
      <div className="mx-auto max-w-lg">
        <SignInForm
          onCodeEntered={verifyEmailCode}
          redirectTo="/comercio"
          title="Entrá con tu cuenta para sumar tu comercio"
          intro="Con la misma cuenta de El Changuito. Si trabajás en un comercio, entrá con el link que te mandó el dueño."
        />
      </div>
    );
  }
  if (status === 'loading') return LOADING;
  if (status === 'error') {
    return (
      <div className="mx-auto max-w-lg">
        <h1 className="mb-4 text-3xl font-bold">{title}</h1>
        <div role="alert" className="card p-5">
          <p className="text-gray-700">No se pudo cargar el comercio</p>
          <button type="button" onClick={retry} className="btn-secondary mt-4 inline-flex w-full items-center justify-center gap-2">
            <RefreshCw aria-hidden="true" className="size-4" /> Reintentar
          </button>
        </div>
      </div>
    );
  }
  if (!store) {
    return noStore ? noStore(auth.user) : (
      <div className="mx-auto max-w-lg">
        <h1 className="mb-4 text-3xl font-bold">{title}</h1>
        <div className="card flex items-start gap-3 p-5">
          <Store aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-primary-700" />
          <div>
            <p className="text-gray-700">Todavía no sos parte de un comercio.</p>
            <Link href="/comercio" className="btn-primary mt-4">Sumá tu comercio</Link>
          </div>
        </div>
      </div>
    );
  }
  return children(store, auth.user);
}
