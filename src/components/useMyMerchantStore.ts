import { useEffect, useState } from 'react';
import { fetchMyMerchantStore, MyMerchantStore } from '@/lib/merchant';

type Result = { key: string; ok: true; store: MyMerchantStore | null } | { key: string; ok: false };

export interface MyMerchantStoreState {
  status: 'loading' | 'error' | 'ready';
  /** null sin comercio (o mientras carga) */
  store: MyMerchantStore | null;
}

/**
 * El comercio del usuario (spec 44) fuera del área /comercio (en /cuenta). Se pide al montar y cada vez que la página
 * vuelve a mostrarse; mientras tanto queda lo anterior
 */
export function useMyMerchantStore(userId: string | null): MyMerchantStoreState {
  const [result, setResult] = useState<Result | null>(null);
  const key = userId ?? '';

  useEffect(() => {
    if (!key) return undefined;
    let stale = false;
    fetchMyMerchantStore().then(
      store => { if (!stale) setResult({ key, ok: true, store }); },
      () => { if (!stale) setResult(prev => (prev?.key === key && prev.ok ? prev : { key, ok: false })); },
    );
    return () => { stale = true; };
  }, [key]);

  const current = result?.key === key ? result : null;
  return {
    status: !current ? 'loading' : current.ok ? 'ready' : 'error',
    store: current?.ok ? current.store : null,
  };
}
