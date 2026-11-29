'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { StoreRef } from '@/lib/models';
import { storeKey, useStore } from '@/lib/store';
import { visitPrices } from '@/lib/visit';
import ConfirmDialog from './ConfirmDialog';

function pricesLabel(n: number): string {
  return n === 1 ? '1 precio' : `${n} precios`;
}

/**
 * Empezar una visita en un comercio e ir a /cargar-en (spec 41). Con una visita en otro comercio que ya tiene precios,
 * antes pregunta; sin precios la reemplaza y en el mismo comercio sigue la que está. `dialog` va en la página
 */
export function useStartVisit() {
  const router = useRouter();
  const startVisit = useStore(s => s.startVisit);
  const [pending, setPending] = useState<{ store: StoreRef; current: StoreRef; count: number } | null>(null);

  function begin(store: StoreRef) {
    const { visit, prices } = useStore.getState();
    const count = visit ? visitPrices(visit, prices).length : 0;
    if (visit && count > 0 && storeKey(visit.store) !== storeKey(store)) {
      setPending({ store, current: visit.store, count });
      return;
    }
    startVisit(store);
    router.push('/cargar-en');
  }

  function confirm() {
    if (!pending) return;
    // Primero se termina la otra: startVisit en otro comercio la reemplaza
    useStore.getState().endVisit();
    startVisit(pending.store);
    setPending(null);
    router.push('/cargar-en');
  }

  const dialog = (
    <ConfirmDialog
      open={pending !== null}
      title={pending ? `¿Empezar en ${pending.store.name}?` : ''}
      message={pending
        ? `Ya estás cargando en ${pending.current.name} (${pricesLabel(pending.count)}). ¿Terminar esa visita y empezar en ${pending.store.name}?`
        : ''}
      confirmLabel="Empezar acá"
      onConfirm={confirm}
      onCancel={() => setPending(null)}
    />
  );

  return { begin, dialog };
}
