'use client';

import { TriangleAlert } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import ConfirmDialog from '@/components/ConfirmDialog';
import OtherStoreForm from '@/components/OtherStoreForm';
import { useAuth } from '@/components/useAuth';
import { useMyGroup } from '@/components/useMyGroup';
import { StoreRef } from '@/lib/models';
import { mergeTarget, OwnStore } from '@/lib/own-stores';
import { storeKey, useStore } from '@/lib/store';

interface Props {
  open: boolean;
  store: OwnStore;
  /** Todos los comercios propios: para saber si el editado coincide con otro */
  stores: OwnStore[];
  onClose: () => void;
  /** Se guardó: la clave del comercio editado */
  onSaved: (key: string) => void;
}

const FIELDS: (keyof StoreRef)[] = ['name', 'barrio', 'address', 'lat', 'lng'];

/**
 * "Editar comercio" (spec 40): el formulario de Otro comercio completado con los datos del comercio, en un `<dialog>`
 * (pantalla completa en el celular, tarjeta desde sm). Cierra con Escape, con Cancelar y al ocultarse la página con
 * <Activity>, sin guardar
 */
export default function EditStoreDialog({ open, store, stores, onClose, onSaved }: Props) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!open || !dialog) return;
    if (!dialog.open) dialog.showModal();
    return () => dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-label="Editar comercio"
      // React propaga el close de los diálogos que se abren encima (el mapa del formulario): solo vale el propio
      onClose={e => { if (e.target === e.currentTarget) onClose(); }}
      className="m-0 h-dvh max-h-none w-full max-w-none overflow-y-auto bg-white p-0 text-gray-900 backdrop:bg-black/50 sm:m-auto sm:h-fit sm:max-h-[calc(100dvh-4rem)] sm:w-[calc(100%-2rem)] sm:max-w-md sm:rounded-2xl sm:shadow-xl">
      {open && <EditForm store={store} stores={stores} onClose={onClose} onSaved={onSaved} />}
    </dialog>
  );
}

/** Se monta al abrir: cada apertura empieza con los datos actuales del comercio */
function EditForm({ store, stores, onClose, onSaved }: Omit<Props, 'open'>) {
  const editStore = useStore(s => s.editStore);
  const auth = useAuth();
  const { group } = useMyGroup(auth.status === 'in' ? auth.user.id : null);
  /** Lo escrito, mientras se confirma juntarlo con otro comercio */
  const [merging, setMerging] = useState<{ edited: StoreRef; target: OwnStore } | null>(null);

  function save(edited: StoreRef) {
    // Sin cambios: cierra sin tocar nada
    if (FIELDS.every(field => edited[field] === store.store[field])) {
      onClose();
      return;
    }
    const target = mergeTarget(stores, store.key, edited);
    if (target) {
      setMerging({ edited, target });
      return;
    }
    apply([store.key], edited);
  }

  function apply(keys: string[], edited: StoreRef) {
    editStore(keys, edited);
    onSaved(storeKey(edited));
  }

  const target = merging?.target.store;

  return (
    <div className="p-5">
      <OtherStoreForm title="Editar comercio" initial={store.store} submitLabel="Guardar cambios" onSave={save}
        onCancel={onClose} />
      {/* La huella del precio votado incluye el comercio (spec 23): editarlo anula los votos */}
      {group?.sharePrices && (
        <p className="mt-4 flex items-start gap-2 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <TriangleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          Los votos de tu grupo sobre los precios de este comercio dejan de contar.
        </p>
      )}
      <ConfirmDialog
        open={merging !== null}
        title="¿Juntar los dos comercios?"
        message={target
          ? `Ya tenés ${target.name}${target.barrio ? ` (${target.barrio})` : ''}. Se van a juntar en un solo comercio, con los datos que escribiste.`
          : ''}
        confirmLabel="Juntar"
        onConfirm={() => { if (merging) apply([store.key, merging.target.key], merging.edited); setMerging(null); }}
        onCancel={() => setMerging(null)}
      />
    </div>
  );
}
