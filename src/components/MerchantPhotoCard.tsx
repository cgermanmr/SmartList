'use client';

import { Check, ImageOff, X } from 'lucide-react';
import { FormEvent, useId, useState } from 'react';
import ConfirmDialog from '@/components/ConfirmDialog';
import FilterBadge from '@/components/FilterBadge';
import {
  decidePhoto, MerchantPhoto, PhotoAction, photoAuthorLabel, photoContextLine, photoDeciderLabel, reasonLabel,
  REJECT_REASONS, RejectReason,
} from '@/lib/filtro';
import { formatDateTime } from '@/lib/format';

// ── Una foto de un comercio (spec 45) ────────────────────────
// En Fotos de /comercio (el dueño) y en Fotos publicadas de /admin. Por revisar: Aprobar y Rechazar (con motivo).
// Publicada: Retirar (motivo y confirmación). Sin acciones con el comercio suspendido o dado de baja.

export type PhotoCardActions = 'review' | 'withdraw' | 'none';

interface Props {
  photo: MerchantPhoto;
  /** URL firmada (por revisar) o pública (publicada); sin URL, un recuadro sin foto */
  imageUrl?: string;
  viewer: 'owner' | 'admin';
  actions: PhotoCardActions;
  /** Texto de la confirmación de Retirar */
  withdrawMessage?: string;
  /** Después de cada acción, bien o mal: vuelve a pedir la lista */
  onDone: () => Promise<void>;
}

export default function MerchantPhotoCard({ photo, imageUrl, viewer, actions, withdrawMessage, onDone }: Props) {
  const [picking, setPicking] = useState<'rechazar' | 'retirar' | null>(null);
  const [confirming, setConfirming] = useState<RejectReason | null>(null);
  const [busy, setBusy] = useState<PhotoAction | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const decider = photoDeciderLabel(photo, viewer);
  const showImage = imageUrl && failedUrl !== imageUrl;

  async function run(action: PhotoAction, reason?: RejectReason) {
    setBusy(action);
    setError(null);
    try {
      await decidePhoto(photo.id, action, reason);
      setPicking(null);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setConfirming(null);
      await onDone();
      setBusy(null);
    }
  }

  return (
    <article className="card h-full p-4">
      <div className="flex gap-3">
        {/* Una retirada ya no tiene archivo */}
        {photo.status !== 'retirada' && <div className="size-24 shrink-0 overflow-hidden rounded-xl border border-gray-200 bg-gray-100">
          {showImage ? (
            // eslint-disable-next-line @next/next/no-img-element -- <img> común, nunca next/image (cuota de Vercel)
            <img src={imageUrl} alt={`Foto de ${photo.name}`} loading="lazy" referrerPolicy="no-referrer"
              onError={() => setFailedUrl(imageUrl)} className="size-full object-cover" />
          ) : (
            <span className="flex size-full flex-col items-center justify-center gap-1 text-xs text-gray-600">
              <ImageOff aria-hidden="true" className="size-5" /> Sin foto
            </span>
          )}
        </div>}

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-start justify-between gap-x-2 gap-y-1">
            <h3 className="min-w-0 break-words font-semibold">{photoContextLine(photo)}</h3>
            {photo.status !== 'aprobada' && <FilterBadge status={photo.status} />}
          </div>
          {photo.ean && <p className="text-sm tabular-nums text-gray-600">{photo.ean}</p>}
          {photo.storeName && <p className="break-words text-sm font-semibold text-gray-800">{photo.storeName}</p>}
          <p className="mt-1 text-sm text-gray-600">
            Subida por {photoAuthorLabel(photo)}, {formatDateTime(photo.createdAt)}
          </p>
          {photo.status === 'aprobada' && decider && <p className="text-sm text-gray-600">Aprobada por {decider}</p>}
          {photo.status === 'retirada' && (
            <p className="text-sm text-gray-800">
              {photo.reason && <span className="font-semibold">{reasonLabel(photo.reason)}. </span>}
              {decider && `Retirada por ${decider}`}{photo.decidedAt && `, ${formatDateTime(photo.decidedAt)}`}
            </p>
          )}
        </div>
      </div>

      {(photo.status === 'dudosa' || photo.status === 'pendiente') && (
        <p className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900">
          {photo.status === 'pendiente' || !photo.detail
            ? 'El filtro no respondió'
            : <>Filtro: <q>{photo.detail}</q></>}
        </p>
      )}

      {actions === 'review' && !picking && (
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" onClick={() => void run('aprobar')} disabled={busy !== null}
            className="btn-primary inline-flex items-center gap-1.5">
            <Check aria-hidden="true" className="size-4" /> {busy === 'aprobar' ? 'Aprobando…' : 'Aprobar'}
          </button>
          <button type="button" onClick={() => { setPicking('rechazar'); setError(null); }} disabled={busy !== null}
            className="btn-secondary inline-flex items-center gap-1.5">
            <X aria-hidden="true" className="size-4" /> Rechazar
          </button>
        </div>
      )}
      {actions === 'withdraw' && !picking && (
        <button type="button" onClick={() => { setPicking('retirar'); setError(null); }} disabled={busy !== null}
          className="btn-secondary mt-3">
          Retirar
        </button>
      )}

      {picking && (
        <ReasonPicker
          action={picking}
          busy={busy !== null}
          onCancel={() => { setPicking(null); setError(null); }}
          onSubmit={reason => (picking === 'rechazar' ? void run('rechazar', reason) : setConfirming(reason))}
        />
      )}
      {error && <p role="alert" className="mt-2 text-sm text-red-700">{error}</p>}

      <ConfirmDialog
        open={confirming !== null}
        title={`¿Retirar la foto de ${photo.name}?`}
        message={withdrawMessage ?? 'La foto deja de publicarse y se borra.'}
        confirmLabel={busy === 'retirar' ? 'Retirando…' : 'Retirar'}
        danger
        busy={busy !== null}
        onConfirm={() => { if (confirming) void run('retirar', confirming); }}
        onCancel={() => setConfirming(null)}
      />
    </article>
  );
}

function ReasonPicker({ action, busy, onSubmit, onCancel }: {
  action: 'rechazar' | 'retirar'; busy: boolean; onSubmit: (reason: RejectReason) => void; onCancel: () => void;
}) {
  const id = useId();
  const [reason, setReason] = useState<RejectReason | null>(null);
  const [invalid, setInvalid] = useState(false);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!reason) { setInvalid(true); return; }
    onSubmit(reason);
  }

  return (
    <form onSubmit={submit} noValidate className="mt-3">
      <fieldset aria-describedby={invalid ? `${id}-error` : undefined}>
        <legend className="mb-1 font-semibold">{action === 'rechazar' ? 'Motivo del rechazo' : 'Motivo para retirarla'}</legend>
        {REJECT_REASONS.map(option => (
          <label key={option.value} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl px-2 hover:bg-primary-50">
            <input type="radio" name={`${id}-reason`} value={option.value} checked={reason === option.value}
              onChange={() => { setReason(option.value); setInvalid(false); }}
              className="size-5 accent-primary-700" />
            {option.label}
          </label>
        ))}
      </fieldset>
      {invalid && <p id={`${id}-error`} role="alert" className="mt-1 text-sm text-red-700">Elegí el motivo</p>}
      <div className="mt-2 flex flex-wrap gap-2">
        <button type="submit" disabled={busy} className="btn-primary">
          {busy ? (action === 'rechazar' ? 'Rechazando…' : 'Retirando…') : action === 'rechazar' ? 'Rechazar' : 'Retirar'}
        </button>
        <button type="button" onClick={onCancel} disabled={busy} className="btn-secondary">Cancelar</button>
      </div>
    </form>
  );
}
