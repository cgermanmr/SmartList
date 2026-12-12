'use client';

import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AuthState, useAuth } from '@/components/useAuth';
import { fetchMyMerchantStore, MyMerchantStore } from '@/lib/merchant';

// ── Comercio del usuario en el área /comercio (spec 44) ──────
// Uno para todo el layout: el encabezado muestra el nombre y el menú aparece con comercio. Cada página lo vuelve a
// pedir al mostrarse (con <Activity> sus efectos corren de nuevo): así se ve, por ejemplo, la aprobación del admin.

type Result = { key: string; ok: true; store: MyMerchantStore | null } | { key: string; ok: false };

export interface MerchantState {
  auth: AuthState;
  status: 'loading' | 'error' | 'ready';
  /** null sin comercio (o mientras carga) */
  store: MyMerchantStore | null;
  /** Vuelve a pedirlo mostrando "Cargando…" (Reintentar) */
  retry: () => void;
  /** Lo vuelve a pedir sin pasar por "Cargando…"; si falla, queda lo anterior */
  refresh: () => Promise<void>;
  /** Como refresh, salvo que la última consulta sea de hace menos de 2 s (al abrir, la pide el proveedor) */
  refreshIfStale: () => Promise<void>;
}

const MerchantContext = createContext<MerchantState | null>(null);

export function MerchantProvider({ children }: { children: React.ReactNode }) {
  const auth = useAuth();
  const userId = auth.status === 'in' ? auth.user.id : null;
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<Result | null>(null);
  const key = userId ? `${userId}|${attempt}` : '';
  const lastFetch = useRef(0);

  useEffect(() => {
    if (!key) return undefined;
    let stale = false;
    lastFetch.current = Date.now();
    fetchMyMerchantStore().then(
      store => { if (!stale) setResult({ key, ok: true, store }); },
      () => { if (!stale) setResult(prev => (prev?.key === key && prev.ok ? prev : { key, ok: false })); },
    );
    return () => { stale = true; };
  }, [key]);

  const refresh = useCallback(async () => {
    if (!key) return;
    lastFetch.current = Date.now();
    try {
      const store = await fetchMyMerchantStore();
      setResult({ key, ok: true, store });
    } catch { /* queda lo anterior */ }
  }, [key]);

  const refreshIfStale = useCallback(async () => {
    if (Date.now() - lastFetch.current >= 2000) await refresh();
  }, [refresh]);

  const retry = useCallback(() => setAttempt(a => a + 1), []);
  const current = result?.key === key ? result : null;
  const value: MerchantState = {
    auth,
    status: !current ? 'loading' : current.ok ? 'ready' : 'error',
    store: current?.ok ? current.store : null,
    retry,
    refresh,
    refreshIfStale,
  };

  return <MerchantContext.Provider value={value}>{children}</MerchantContext.Provider>;
}

export function useMerchant(): MerchantState {
  const value = useContext(MerchantContext);
  if (!value) throw new Error('useMerchant fuera de MerchantProvider');
  return value;
}

/** Lo vuelve a pedir cada vez que la página se muestra */
export function useRefreshOnShow(): void {
  const { refreshIfStale } = useMerchant();
  useEffect(() => { void refreshIfStale(); }, [refreshIfStale]);
}
