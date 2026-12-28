'use client';

import { ArrowRight, Check, CircleAlert, ExternalLink, MessageCircle, Phone, RefreshCw } from 'lucide-react';
import { FormEvent, useCallback, useEffect, useId, useState } from 'react';
import ConfirmDialog from '@/components/ConfirmDialog';
import MerchantPhotoCard from '@/components/MerchantPhotoCard';
import MerchantStatusBadge from '@/components/MerchantStatusBadge';
import { MerchantPhoto, publicPhotoUrl } from '@/lib/filtro';
import { formatDateTime } from '@/lib/format';
import { formatCuit, MAX_MERCHANT_MEMBERS, osmLink, rubroLabel, whatsappLink } from '@/lib/merchant';
import {
  AdminAction, adminActions, AdminChange, adminSections, AdminStore, assignMerchantOwner, changedFields,
  deleteMerchantStore, fetchAdminChanges, fetchAdminRecentPhotos, fetchAdminStores, filterFlags, reviewMerchantChange,
  setMerchantStatus, validReason,
} from '@/lib/merchant-admin';
import FilterTester from './FilterTester';

const TEXT_BUTTON =
  'inline-flex min-h-11 items-center gap-1.5 rounded-xl px-2 font-semibold text-primary-700 hover:bg-primary-50 ' +
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 disabled:opacity-50';
const LINK = 'inline-flex min-h-11 items-center gap-1.5 font-semibold text-primary-700 underline underline-offset-2 hover:text-primary-800';

type Data = { stores: AdminStore[]; changes: AdminChange[]; photos: MerchantPhoto[] };

function fetchAll(): Promise<Data> {
  return Promise.all([fetchAdminStores(), fetchAdminChanges(), fetchAdminRecentPhotos()])
    .then(([stores, changes, photos]) => ({ stores, changes, photos }));
}

/** Las listas de comercios (cada acción vuelve a pedir todo) y Probar el filtro (spec 45) */
export default function AdminPanel() {
  const [data, setData] = useState<Data | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  const load = useCallback(async () => {
    setData(await fetchAll());
    setFailed(false);
  }, []);

  useEffect(() => {
    let stale = false;
    fetchAll().then(
      all => { if (!stale) { setData(all); setFailed(false); } },
      () => { if (!stale) setFailed(true); },
    );
    return () => { stale = true; };
  }, [attempt]);

  if (failed && !data) {
    return (
      <div role="alert" className="card mx-auto max-w-lg p-5">
        <p className="text-gray-700">No se pudo cargar</p>
        <button type="button" onClick={() => setAttempt(a => a + 1)} className="btn-secondary mt-4 inline-flex w-full items-center justify-center gap-2">
          <RefreshCw aria-hidden="true" className="size-4" /> Reintentar
        </button>
      </div>
    );
  }
  if (!data) return <p role="status" className="py-12 text-center text-gray-500">Cargando…</p>;

  const { requests, stores } = adminSections(data.stores);
  const reload = async () => { try { await load(); } catch { /* queda lo anterior */ } };

  return (
    <div className="space-y-8">
      <h1 className="text-3xl font-bold">Comercios</h1>

      <Section id="admin-requests" title={`Solicitudes (${requests.length})`} empty="No hay solicitudes por revisar.">
        {requests.map(store => <StoreCard key={store.id} store={store} onDone={reload} />)}
      </Section>

      <Section id="admin-changes" title={`Cambios por revisar (${data.changes.length})`} empty="No hay cambios por revisar.">
        {data.changes.map(change => <ChangeCard key={change.id} change={change} onDone={reload} />)}
      </Section>

      <Section id="admin-stores" title={`Comercios (${stores.length})`} empty="Todavía no hay comercios aprobados.">
        {stores.map(store => <StoreCard key={store.id} store={store} onDone={reload} />)}
      </Section>

      <Section id="admin-photos" title={`Fotos publicadas (${data.photos.length})`} empty="Todavía no hay fotos publicadas."
        hint="Las últimas 50 de todos los comercios. Retirá una solo si el comercio aprobó algo que no corresponde.">
        {data.photos.map(photo => (
          <MerchantPhotoCard key={photo.id} photo={photo} imageUrl={publicPhotoUrl(photo)} viewer="admin" actions="withdraw"
            withdrawMessage="La foto deja de publicarse y se borra. El comercio ve que la retiró El Changuito." onDone={reload} />
        ))}
      </Section>

      <FilterTester />
    </div>
  );
}

function Section({ id, title, empty, hint, children }: {
  id: string; title: string; empty: string; hint?: string; children: React.ReactNode[];
}) {
  return (
    <section aria-labelledby={id}>
      <h2 id={id} className={`${hint ? '' : 'mb-3 '}text-xl font-semibold`}>{title}</h2>
      {hint && <p className="mb-3 text-gray-600">{hint}</p>}
      {children.length === 0
        ? <p className="text-gray-600">{empty}</p>
        : <ul className="grid grid-cols-1 gap-4 md:grid-cols-2">{children.map((child, i) => <li key={i}>{child}</li>)}</ul>}
    </section>
  );
}

// ── Un comercio ──────────────────────────────────────────────

type Pending = 'reject' | 'suspend' | 'assign' | null;

function StoreCard({ store, onDone }: { store: AdminStore; onDone: () => Promise<void> }) {
  const [pending, setPending] = useState<Pending>(null);
  const [busy, setBusy] = useState<AdminAction | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const actions = adminActions(store);
  const flags = filterFlags(store);
  const whatsapp = whatsappLink(store.phone);

  async function run(action: AdminAction, call: () => Promise<void>): Promise<boolean> {
    setBusy(action);
    setError(null);
    try {
      await call();
      setPending(null);
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    } finally {
      setConfirmDelete(false);
      await onDone();
      setBusy(null);
    }
  }

  return (
    <article className="card h-full p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h3 className="min-w-0 break-words text-lg font-semibold">{store.name}</h3>
        <MerchantStatusBadge status={store.status} />
      </div>
      {store.statusReason && <p className="mt-1 text-sm text-gray-700">Motivo: {store.statusReason}</p>}
      {flags.length > 0 && (
        <ul className="mt-2 space-y-1">
          {flags.map(flag => (
            <li key={flag} className="flex items-start gap-1.5 rounded-xl bg-amber-50 px-3 py-1.5 text-sm font-semibold text-amber-900">
              <CircleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" /> {flag}
            </li>
          ))}
        </ul>
      )}
      <p className="mt-2 text-gray-700">
        {rubroLabel(store.rubro)} · {store.address}{store.barrio ? `, ${store.barrio}` : ''}
      </p>

      <div className="mt-1 flex flex-wrap gap-x-4">
        <a href={osmLink(store.lat, store.lng)} target="_blank" rel="noreferrer" className={LINK}>
          Ver en el mapa <ExternalLink aria-hidden="true" className="size-3.5" />
          <span className="sr-only">(se abre OpenStreetMap)</span>
        </a>
        <a href={`tel:${store.phone}`} className={LINK}>
          <Phone aria-hidden="true" className="size-4" /> {store.phone}
        </a>
        {whatsapp && (
          <a href={whatsapp} target="_blank" rel="noreferrer" className={LINK}>
            <MessageCircle aria-hidden="true" className="size-4" /> WhatsApp
          </a>
        )}
      </div>

      <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
        <dt className="text-gray-600">CUIT</dt><dd>{store.cuit ? formatCuit(store.cuit) : '—'}</dd>
        <dt className="text-gray-600">Dueño</dt><dd className="break-all">{store.ownerEmail ?? 'Sin dueño'}</dd>
        <dt className="text-gray-600">Integrantes</dt><dd>{store.members.length} de {MAX_MERCHANT_MEMBERS}</dd>
        <dt className="text-gray-600">Solicitud</dt><dd>{formatDateTime(store.requestedAt)}</dd>
        {store.approvedAt && <><dt className="text-gray-600">Aprobación</dt><dd>{formatDateTime(store.approvedAt)}</dd></>}
        <dt className="text-gray-600">Último estado</dt><dd>{formatDateTime(store.statusChangedAt)}</dd>
      </dl>

      {actions.length > 0 && !pending && (
        <div className="mt-4 flex flex-wrap gap-2">
          {actions.includes('approve') && (
            <button type="button" disabled={busy !== null} onClick={() => void run('approve', () => setMerchantStatus(store.id, 'activo', { version: store.version }))} className="btn-primary">
              {busy === 'approve' ? 'Aprobando…' : 'Aprobar'}
            </button>
          )}
          {actions.includes('reactivate') && (
            <button type="button" disabled={busy !== null} onClick={() => void run('reactivate', () => setMerchantStatus(store.id, 'activo'))} className="btn-primary">
              {busy === 'reactivate' ? 'Reactivando…' : 'Reactivar'}
            </button>
          )}
          {actions.includes('assign') && (
            <button type="button" disabled={busy !== null} onClick={() => setPending('assign')} className="btn-primary">Asignar dueño</button>
          )}
          {actions.includes('reject') && (
            <button type="button" disabled={busy !== null} onClick={() => setPending('reject')} className="btn-secondary">Rechazar</button>
          )}
          {actions.includes('suspend') && (
            <button type="button" disabled={busy !== null} onClick={() => setPending('suspend')} className="btn-secondary">Suspender</button>
          )}
          {actions.includes('delete') && (
            <button type="button" disabled={busy !== null} onClick={() => setConfirmDelete(true)}
              className={`${TEXT_BUTTON} text-red-700 hover:bg-red-50`}>
              Baja definitiva
            </button>
          )}
        </div>
      )}

      {(pending === 'reject' || pending === 'suspend') && (
        <ReasonForm
          label={pending === 'reject' ? 'Motivo del rechazo' : 'Motivo de la suspensión'}
          submitLabel={pending === 'reject' ? 'Rechazar' : 'Suspender'}
          busy={busy !== null}
          onCancel={() => { setPending(null); setError(null); }}
          onSubmit={reason => void run(pending, () => setMerchantStatus(store.id, pending === 'reject' ? 'rechazado' : 'suspendido', { reason }))}
        />
      )}
      {pending === 'assign' && (
        <AssignForm
          store={store}
          busy={busy !== null}
          onCancel={() => { setPending(null); setError(null); }}
          onSubmit={owner => void run('assign', () => assignMerchantOwner(store.id, owner))}
        />
      )}
      {error && <p role="alert" className="mt-2 text-sm text-red-700">{error}</p>}

      <ConfirmDialog
        open={confirmDelete}
        title={`¿Dar de baja definitiva ${store.name}?`}
        message="Se borran el comercio, su equipo y sus cambios. No se puede deshacer."
        confirmLabel={busy === 'delete' ? 'Borrando…' : 'Baja definitiva'}
        danger
        busy={busy !== null}
        onConfirm={() => void run('delete', () => deleteMerchantStore(store.id))}
        onCancel={() => setConfirmDelete(false)}
      />
    </article>
  );
}

function ReasonForm({ label, submitLabel, busy, onSubmit, onCancel }: {
  label: string; submitLabel: string; busy: boolean; onSubmit: (reason: string) => void; onCancel: () => void;
}) {
  const id = useId();
  const [reason, setReason] = useState('');
  const [invalid, setInvalid] = useState(false);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!validReason(reason)) { setInvalid(true); return; }
    onSubmit(reason);
  }

  return (
    <form onSubmit={submit} noValidate className="mt-4">
      <label htmlFor={id} className="mb-1 block font-semibold">{label}</label>
      <textarea id={id} value={reason} maxLength={200} rows={2} autoFocus
        onChange={e => { setReason(e.target.value); setInvalid(false); }}
        aria-invalid={invalid || undefined} aria-describedby={`${id}-hint`} className="input-field" />
      {invalid
        ? <p role="alert" className="mt-1 text-sm text-red-700">Escribí el motivo (hasta 200 caracteres)</p>
        : <p id={`${id}-hint`} className="mt-1 text-sm text-gray-600">Lo ve todo el equipo del comercio.</p>}
      <div className="mt-2 flex gap-2">
        <button type="submit" disabled={busy} className="btn-primary">{submitLabel}</button>
        <button type="button" onClick={onCancel} disabled={busy} className="btn-secondary">Cancelar</button>
      </div>
    </form>
  );
}

function AssignForm({ store, busy, onSubmit, onCancel }: {
  store: AdminStore; busy: boolean; onSubmit: (owner: { userId: string } | { email: string }) => void; onCancel: () => void;
}) {
  const id = useId();
  const [choice, setChoice] = useState(store.members[0]?.userId ?? 'email');
  const [email, setEmail] = useState('');
  const [invalid, setInvalid] = useState(false);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (choice !== 'email') { onSubmit({ userId: choice }); return; }
    if (!email.trim()) { setInvalid(true); return; }
    onSubmit({ email });
  }

  return (
    <form onSubmit={submit} noValidate className="mt-4 space-y-3">
      <div>
        <label htmlFor={`${id}-who`} className="mb-1 block font-semibold">Nuevo dueño</label>
        <select id={`${id}-who`} value={choice} onChange={e => { setChoice(e.target.value); setInvalid(false); }} className="input-field">
          {store.members.map(member => <option key={member.userId} value={member.userId}>{member.nickname} (del equipo)</option>)}
          <option value="email">Otra cuenta, por mail</option>
        </select>
      </div>
      {choice === 'email' && (
        <div>
          <label htmlFor={`${id}-email`} className="mb-1 block font-semibold">Mail de la cuenta</label>
          <input id={`${id}-email`} type="email" value={email} autoComplete="off"
            onChange={e => { setEmail(e.target.value); setInvalid(false); }}
            aria-invalid={invalid || undefined} className="input-field" />
          {invalid && <p role="alert" className="mt-1 text-sm text-red-700">Escribí el mail de una cuenta de El Changuito</p>}
        </div>
      )}
      <p className="text-sm text-gray-600">Después, Reactivar.</p>
      <div className="flex gap-2">
        <button type="submit" disabled={busy} className="btn-primary">Asignar</button>
        <button type="button" onClick={onCancel} disabled={busy} className="btn-secondary">Cancelar</button>
      </div>
    </form>
  );
}

// ── Un cambio ────────────────────────────────────────────────

function ChangeCard({ change, onDone }: { change: AdminChange; onDone: () => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fields = changedFields(change);

  async function review() {
    setBusy(true);
    setError(null);
    try {
      await reviewMerchantChange(change.id);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      await onDone();
      setBusy(false);
    }
  }

  return (
    <article className="card h-full p-5">
      <h3 className="break-words text-lg font-semibold">{change.storeName}</h3>
      <p className="mt-1 text-sm text-gray-600">
        {change.changedByEmail ?? 'Cuenta borrada'}, {formatDateTime(change.changedAt)}
      </p>
      <dl className="mt-3 space-y-2">
        {fields.map(field => (
          <div key={field.field}>
            <dt className="text-sm font-semibold text-gray-600">{field.label}</dt>
            <dd className="break-words">
              <del className="text-gray-600">{field.before}</del>
              <span className="sr-only"> cambió a </span>
              <ArrowRight aria-hidden="true" className="mx-1 inline size-4 align-[-2px] text-gray-500" />
              <ins className="font-semibold no-underline">{field.after}</ins>
            </dd>
          </div>
        ))}
      </dl>
      <button type="button" onClick={() => void review()} disabled={busy} className="btn-secondary mt-4 inline-flex items-center gap-2">
        <Check aria-hidden="true" className="size-4" /> {busy ? 'Guardando…' : 'Revisado'}
      </button>
      {error && <p role="alert" className="mt-2 text-sm text-red-700">{error}</p>}
    </article>
  );
}
