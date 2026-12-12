'use client';

import { Check, ExternalLink, MapPin, Pencil, Send, Trash2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import ConfirmDialog from '@/components/ConfirmDialog';
import MerchantStatusBadge from '@/components/MerchantStatusBadge';
import {
  cancelMerchantRequest, canEditStore, deactivateMerchantStore, formatCuit, MERCHANT_CONTACT, merchantFormFrom,
  MerchantStoreData, MyMerchantStore, osmLink, resendMerchantRequest, rubroLabel, statusText, updateMerchantStore,
} from '@/lib/merchant';
import { useMerchant } from '../MerchantContext';
import MerchantStoreForm from '../MerchantStoreForm';

const TEXT_BUTTON =
  'inline-flex min-h-11 items-center gap-1.5 rounded-xl px-2 font-semibold text-primary-700 hover:bg-primary-50 ' +
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 disabled:opacity-50';
const DANGER_BUTTON =
  'inline-flex min-h-11 items-center gap-1.5 rounded-xl px-1 font-semibold text-red-700 hover:text-red-800 ' +
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 disabled:opacity-50';

type Action = 'save' | 'resend' | 'cancel' | 'deactivate';

export default function LocalView({ store }: { store: MyMerchantStore }) {
  const { refresh } = useMerchant();
  const router = useRouter();
  const owner = store.myRole === 'owner';
  const editable = owner && canEditStore(store.status);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState<Action | null>(null);
  const [error, setError] = useState<{ action: Action; text: string } | null>(null);
  const [confirming, setConfirming] = useState<'cancel' | 'deactivate' | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const noticeTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(noticeTimer.current), []);
  const editRef = useRef<HTMLButtonElement>(null);

  function showNotice(text: string) {
    setNotice(text);
    clearTimeout(noticeTimer.current);
    noticeTimer.current = setTimeout(() => setNotice(null), 3000);
  }

  /** Corre una acción de la base; el error queda junto a su botón y el comercio se vuelve a pedir */
  async function run(action: Action, call: () => Promise<void>): Promise<boolean> {
    setBusy(action);
    setError(null);
    try {
      await call();
      return true;
    } catch (e) {
      setError({ action, text: (e as Error).message });
      return false;
    } finally {
      await refresh();
      setBusy(null);
      setConfirming(null);
    }
  }

  async function save(data: MerchantStoreData) {
    if (await run('save', () => updateMerchantStore(data))) {
      setEditing(false);
      showNotice('Datos guardados');
      requestAnimationFrame(() => editRef.current?.focus());
    }
  }

  const errorOf = (action: Action) => error?.action === action
    ? <p role="alert" className="mt-2 text-sm text-red-700">{error.text}</p>
    : null;

  // Con la página oculta (<Activity>) o el estado cambiado (otro teléfono, el admin), se deja de editar
  if (editing && !editable) setEditing(false);

  if (editing) {
    return (
      <div className="mx-auto max-w-lg">
        <h1 className="mb-4 text-3xl font-bold">Editar el local</h1>
        <div className="card p-5">
          <MerchantStoreForm
            initial={merchantFormFrom(store)}
            submitLabel="Guardar"
            busyLabel="Guardando…"
            busy={busy === 'save'}
            submitError={error?.action === 'save' ? error.text : null}
            onSubmit={data => void save(data)}
            onCancel={() => { setEditing(false); setError(null); requestAnimationFrame(() => editRef.current?.focus()); }}
          />
        </div>
      </div>
    );
  }

  const { title, detail } = statusText(store);
  const showStatus = store.status !== 'activo';

  return (
    <div className="mx-auto max-w-lg">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-3xl font-bold">Datos del local</h1>
        <MerchantStatusBadge status={store.status} />
      </div>

      {showStatus && (
        <p className="mb-4 rounded-xl bg-gray-100 px-4 py-3 text-gray-800">
          <span className="font-semibold">{title}.</span> {detail}
        </p>
      )}

      <section aria-labelledby="local-data" className="card p-5">
        <h2 id="local-data" className="sr-only">Datos</h2>
        <dl className="grid grid-cols-1 gap-x-4 gap-y-3 sm:grid-cols-[auto_1fr]">
          <Row label="Nombre">{store.name}</Row>
          <Row label="Rubro">{rubroLabel(store.rubro)}</Row>
          <Row label="Dirección">{store.address}</Row>
          <Row label="Barrio">{store.barrio ?? <span className="text-gray-500">Sin barrio</span>}</Row>
          <Row label="Punto">
            <a href={osmLink(store.lat, store.lng)} target="_blank" rel="noreferrer"
              className="inline-flex items-center gap-1.5 font-semibold text-primary-700 underline underline-offset-2 hover:text-primary-800">
              <MapPin aria-hidden="true" className="size-4" /> Ver en el mapa
              <ExternalLink aria-hidden="true" className="size-3.5" />
              <span className="sr-only">(se abre OpenStreetMap)</span>
            </a>
          </Row>
          {owner && <Row label="Teléfono">{store.phone}</Row>}
          {owner && <Row label="CUIT">{store.cuit ? formatCuit(store.cuit) : <span className="text-gray-500">Sin CUIT</span>}</Row>}
        </dl>
        {editable && (
          <button ref={editRef} type="button" onClick={() => { setError(null); setEditing(true); }} className={`${TEXT_BUTTON} -ml-2 mt-3`}>
            <Pencil aria-hidden="true" className="size-4" /> Editar
          </button>
        )}
        {!owner && <p className="mt-4 text-sm text-gray-600">Solo el dueño puede cambiar los datos del local.</p>}
        {owner && (store.status === 'activo' || store.status === 'suspendido') && (
          <p className="mt-3 text-sm text-gray-600">
            Los cambios quedan registrados para que El Changuito los revise.
          </p>
        )}
      </section>

      {owner && store.status === 'rechazado' && (
        <div className="mt-4">
          <button type="button" onClick={() => void run('resend', resendMerchantRequest)} disabled={busy !== null}
            className="btn-primary inline-flex w-full items-center justify-center gap-2">
            <Send aria-hidden="true" className="size-4" /> {busy === 'resend' ? 'Enviando…' : 'Enviar de nuevo'}
          </button>
          <p className="mt-1 text-sm text-gray-600">Corregí los datos con Editar antes de enviarla.</p>
          {errorOf('resend')}
        </div>
      )}

      {owner && (store.status === 'solicitado' || store.status === 'rechazado') && (
        <div className="mt-8 border-t border-gray-200 pt-5">
          <button type="button" onClick={() => setConfirming('cancel')} disabled={busy !== null} className={DANGER_BUTTON}>
            <Trash2 aria-hidden="true" className="size-4" /> Cancelar la solicitud
          </button>
          {errorOf('cancel')}
        </div>
      )}

      {owner && (store.status === 'activo' || store.status === 'suspendido') && (
        <div className="mt-8 border-t border-gray-200 pt-5">
          <p className="text-sm text-gray-600">El comercio deja de estar activo para todo el equipo. Los datos se conservan.</p>
          <button type="button" onClick={() => setConfirming('deactivate')} disabled={busy !== null} className={`${DANGER_BUTTON} mt-2`}>
            <Trash2 aria-hidden="true" className="size-4" /> Dar de baja el comercio
          </button>
          {errorOf('deactivate')}
        </div>
      )}

      <ConfirmDialog
        open={confirming === 'cancel'}
        title="¿Cancelar la solicitud?"
        message="Se borran los datos del comercio."
        confirmLabel={busy === 'cancel' ? 'Cancelando…' : 'Cancelar la solicitud'}
        danger
        busy={busy !== null}
        onConfirm={() => void run('cancel', cancelMerchantRequest).then(done => { if (done) router.push('/comercio'); })}
        onCancel={() => setConfirming(null)}
      />
      <ConfirmDialog
        open={confirming === 'deactivate'}
        title={`¿Dar de baja ${store.name}?`}
        message={`El comercio deja de estar activo para todo el equipo. Los datos se conservan: para reactivarlo, escribinos a ${MERCHANT_CONTACT}.`}
        confirmLabel={busy === 'deactivate' ? 'Dando de baja…' : 'Dar de baja'}
        danger
        busy={busy !== null}
        onConfirm={() => void run('deactivate', deactivateMerchantStore)}
        onCancel={() => setConfirming(null)}
      />

      {/* Aviso fijo abajo, como el de Grupo. La región queda montada */}
      <div role="status" className="pointer-events-none fixed inset-x-4 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-10 flex justify-center md:bottom-6">
        {notice && (
          <p className="flex max-w-sm items-start gap-2 rounded-xl bg-primary-900 px-4 py-3 text-sm font-semibold text-white shadow-lg">
            <Check aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-accent-400" />
            {notice}
          </p>
        )}
      </div>
    </div>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <>
      <dt className="text-sm font-semibold text-gray-600 sm:pt-0.5">{label}</dt>
      <dd className="-mt-2 break-words sm:mt-0">{children}</dd>
    </>
  );
}
