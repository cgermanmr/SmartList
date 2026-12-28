'use client';

import { Check, CircleAlert, Copy, LogOut, RefreshCw, Share2, UserMinus } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { FormEvent, useEffect, useId, useRef, useState } from 'react';
import ConfirmDialog from '@/components/ConfirmDialog';
import { initialOf } from '@/lib/format';
import {
  canInvite, leaveMerchantStore, MAX_MERCHANT_MEMBERS, MerchantMember, merchantInviteUrl, MyMerchantStore,
  regenerateMerchantInvite, removeMerchantMember, setMemberPhotoUpload, setMerchantNickname, validMerchantNickname,
} from '@/lib/merchant';
import { useMerchant } from '../MerchantContext';

const TEXT_BUTTON =
  'inline-flex min-h-11 items-center gap-1.5 rounded-xl px-2 font-semibold text-primary-700 hover:bg-primary-50 ' +
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 disabled:opacity-50';

type Section = 'invite' | 'members' | 'me' | 'leave';
type Confirming = { kind: 'remove'; member: MerchantMember } | { kind: 'regenerate' } | { kind: 'leave' } | null;

/** Invitar (dueño, con el comercio activo), integrantes, tu nombre y salir (empleado) */
export default function TeamView({ store }: { store: MyMerchantStore }) {
  const { refresh } = useMerchant();
  const router = useRouter();
  const owner = store.myRole === 'owner';
  const active = store.status === 'activo';
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<{ section: Section; text: string } | null>(null);
  const [confirming, setConfirming] = useState<Confirming>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const noticeTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(noticeTimer.current), []);
  const me = store.members.find(member => member.isMe);

  function showNotice(text: string) {
    setNotice(text);
    clearTimeout(noticeTimer.current);
    noticeTimer.current = setTimeout(() => setNotice(null), 3000);
  }

  /** Corre una acción de la base: el error queda junto a su sección y el comercio se vuelve a pedir */
  async function run(section: Section, id: string, action: () => Promise<unknown>): Promise<boolean> {
    setBusy(id);
    setError(null);
    try {
      await action();
      return true;
    } catch (e) {
      setError({ section, text: (e as Error).message });
      return false;
    } finally {
      await refresh();
      setBusy(null);
      setConfirming(null);
    }
  }

  const errorOf = (section: Section) => error?.section === section
    ? <p role="alert" className="mt-2 text-sm text-red-700">{error.text}</p>
    : null;

  return (
    <div className="mx-auto max-w-lg">
      <h1 className="mb-4 text-3xl font-bold">Equipo</h1>

      {owner && (
        canInvite(store.status) && store.inviteCode ? (
          <InviteCard
            store={store}
            code={store.inviteCode}
            busy={busy === 'regenerate'}
            error={errorOf('invite')}
            onCopied={() => showNotice('Link copiado')}
            onCopyFailed={() => setError({ section: 'invite', text: 'No se pudo copiar el link. Copialo desde el campo.' })}
            onRegenerate={() => setConfirming({ kind: 'regenerate' })}
          />
        ) : (store.status === 'solicitado' || store.status === 'rechazado') && (
          <p className="card p-5 text-gray-700">Vas a poder sumar a tu equipo cuando se apruebe el comercio.</p>
        )
      )}

      <section aria-labelledby="team-members" className="card mt-4 p-5">
        <h2 id="team-members" className="text-lg font-semibold">
          Integrantes ({store.members.length} de {MAX_MERCHANT_MEMBERS})
        </h2>
        <ul className="mt-2 divide-y divide-gray-200">
          {store.members.map(member => (
            <MemberRow
              key={member.userId}
              member={member}
              canRemove={owner && active && member.role === 'employee'}
              busy={busy === `remove-${member.userId}`}
              onRemove={() => setConfirming({ kind: 'remove', member })}
              photos={member.role === 'employee' && (owner || member.isMe)
                ? { viewer: owner ? 'owner' : 'self', editable: owner && active, busy: busy === `photos-${member.userId}` }
                : null}
              onTogglePhotos={() => {
                const { userId } = member;
                void run('members', `photos-${userId}`, () => setMemberPhotoUpload(userId, !member.canUploadPhotos));
              }}
            />
          ))}
        </ul>
        {errorOf('members')}
      </section>

      {me && (
        <NicknameCard nickname={me.nickname} busy={busy === 'nickname'} error={errorOf('me')}
          onSave={nickname => run('me', 'nickname', () => setMerchantNickname(nickname))} />
      )}

      {!owner && (
        <div className="mt-8 border-t border-gray-200 pt-5">
          <p className="text-sm text-gray-600">Dejás de ser parte del equipo de {store.name}.</p>
          <button
            type="button"
            onClick={() => setConfirming({ kind: 'leave' })}
            disabled={busy !== null}
            className="mt-2 inline-flex min-h-11 items-center gap-1.5 rounded-xl px-1 font-semibold text-red-700 hover:text-red-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 disabled:opacity-50">
            <LogOut aria-hidden="true" className="size-4" /> Salir del comercio
          </button>
          {errorOf('leave')}
        </div>
      )}

      <ConfirmDialog
        open={confirming?.kind === 'remove'}
        title={confirming?.kind === 'remove' ? `¿Sacar a ${confirming.member.nickname} del equipo?` : ''}
        message="Deja de ser parte del comercio. El link de invitación cambia: el anterior deja de servir."
        confirmLabel={busy?.startsWith('remove-') ? 'Sacando…' : 'Sacar'}
        danger
        busy={busy !== null}
        onConfirm={() => {
          if (confirming?.kind !== 'remove') return;
          const { userId } = confirming.member;
          void run('members', `remove-${userId}`, () => removeMerchantMember(userId));
        }}
        onCancel={() => setConfirming(null)}
      />
      <ConfirmDialog
        open={confirming?.kind === 'regenerate'}
        title="¿Generar un link nuevo?"
        message="El link anterior deja de servir."
        confirmLabel={busy === 'regenerate' ? 'Generando…' : 'Generar link nuevo'}
        busy={busy !== null}
        onConfirm={() => void run('invite', 'regenerate', regenerateMerchantInvite)}
        onCancel={() => setConfirming(null)}
      />
      <ConfirmDialog
        open={confirming?.kind === 'leave'}
        title={`¿Salir de ${store.name}?`}
        message="Dejás de ser parte del equipo. Para volver, el dueño te tiene que mandar el link de nuevo."
        confirmLabel={busy === 'leave' ? 'Saliendo…' : 'Salir del comercio'}
        danger
        busy={busy !== null}
        onConfirm={() => void run('leave', 'leave', leaveMerchantStore).then(done => { if (done) router.push('/comercio'); })}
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

// ── Invitar ──────────────────────────────────────────────────

interface InviteCardProps {
  store: MyMerchantStore;
  code: string;
  busy: boolean;
  error: React.ReactNode;
  onCopied: () => void;
  onCopyFailed: () => void;
  onRegenerate: () => void;
}

function InviteCard({ store, code, busy, error, onCopied, onCopyFailed, onRegenerate }: InviteCardProps) {
  const url = merchantInviteUrl(window.location.origin, code);
  const canShare = typeof navigator.share === 'function';
  const inputId = useId();
  const full = store.members.length >= MAX_MERCHANT_MEMBERS;

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      onCopied();
    } catch {
      onCopyFailed();
    }
  }

  async function share() {
    try {
      await navigator.share({ title: store.name, text: `Sumate al equipo de ${store.name} en Changuito Comercios`, url });
    } catch { /* lo cerró sin compartir */ }
  }

  return (
    <section aria-labelledby="team-invite" className="card p-5">
      <h2 id="team-invite" className="text-lg font-semibold">Invitar</h2>
      <p className="mt-1 text-sm text-gray-600">
        {full
          ? `El equipo está completo (${MAX_MERCHANT_MEMBERS} integrantes).`
          : 'Mandale este link a quien trabaja con vos. Cada uno entra con su propia cuenta.'}
      </p>
      <label htmlFor={inputId} className="sr-only">Link de invitación</label>
      <input
        id={inputId}
        readOnly
        value={url}
        onFocus={e => e.currentTarget.select()}
        className="input-field mt-3 truncate text-gray-700"
      />
      <div className={`mt-3 grid gap-2 ${canShare ? 'grid-cols-2' : 'grid-cols-1'}`}>
        <button type="button" onClick={() => void copy()} className="btn-primary inline-flex items-center justify-center gap-2">
          <Copy aria-hidden="true" className="size-4" /> Copiar link
        </button>
        {canShare && (
          <button type="button" onClick={() => void share()} className="btn-secondary inline-flex items-center justify-center gap-2">
            <Share2 aria-hidden="true" className="size-4" /> Compartir
          </button>
        )}
      </div>
      <button type="button" onClick={onRegenerate} disabled={busy} className={`${TEXT_BUTTON} -ml-2 mt-2`}>
        <RefreshCw aria-hidden="true" className="size-4" /> Generar link nuevo
      </button>
      {error}
    </section>
  );
}

// ── Integrantes ──────────────────────────────────────────────

interface MemberRowProps {
  member: MerchantMember;
  canRemove: boolean;
  busy: boolean;
  onRemove: () => void;
  /** Permiso de subir fotos (spec 45): el dueño lo ve en cada empleado y el empleado en su fila; null, nada */
  photos: { viewer: 'owner' | 'self'; editable: boolean; busy: boolean } | null;
  onTogglePhotos: () => void;
}

function MemberRow({ member, canRemove, busy, onRemove, photos, onTogglePhotos }: MemberRowProps) {
  const notes = [member.isMe && 'Vos', member.role === 'owner' && 'Dueño'].filter(Boolean).join(' · ');
  return (
    <li className="py-2">
      <div className="flex min-h-14 items-center gap-3">
        <span aria-hidden="true"
          className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary-100 font-display font-semibold text-primary-800">
          {initialOf(member.nickname)}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{member.nickname}</p>
          {notes && <p className="text-sm text-gray-600">{notes}</p>}
        </div>
        {canRemove && (
          <button type="button" onClick={onRemove} disabled={busy} aria-label={`Sacar a ${member.nickname} del equipo`}
            className={`${TEXT_BUTTON} shrink-0 text-red-700 hover:bg-red-50`}>
            <UserMinus aria-hidden="true" className="size-4" /> Sacar
          </button>
        )}
      </div>
      {photos && (
        <div className="pl-13">
          {photos.viewer === 'owner'
            ? <OwnerPhotoPermission member={member} editable={photos.editable} busy={photos.busy} onToggle={onTogglePhotos} />
            : <OwnPhotoPermission member={member} />}
        </div>
      )}
    </li>
  );
}

// ── Permiso de subir fotos (spec 45) ─────────────────────────

const SUSPENDED_NOTE = 'flex items-start gap-1.5 rounded-xl bg-amber-50 px-3 py-1.5 text-sm font-semibold text-amber-900';

/** El dueño: interruptor con el comercio activo; si no, el permiso de solo lectura */
function OwnerPhotoPermission({ member, editable, busy, onToggle }: {
  member: MerchantMember; editable: boolean; busy: boolean; onToggle: () => void;
}) {
  const allowed = member.canUploadPhotos === true;
  return (
    <>
      {editable ? (
        <button type="button" role="switch" aria-checked={allowed} onClick={onToggle} disabled={busy}
          aria-label={`${member.nickname} puede subir fotos`}
          className="-ml-1 inline-flex min-h-11 items-center gap-3 rounded-xl px-1 text-gray-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 disabled:opacity-50">
          <span aria-hidden="true"
            className={`relative inline-flex h-6 w-10 shrink-0 rounded-full transition-colors motion-reduce:transition-none ${allowed ? 'bg-primary-700' : 'bg-gray-300'}`}>
            <span className={`absolute top-0.5 size-5 rounded-full bg-white shadow-sm transition-transform motion-reduce:transition-none ${allowed ? 'translate-x-4.5' : 'translate-x-0.5'}`} />
          </span>
          <span className="text-sm font-semibold">{busy ? 'Guardando…' : 'Puede subir fotos'}</span>
        </button>
      ) : (
        <p className="text-sm text-gray-700">{allowed ? 'Puede subir fotos' : 'No puede subir fotos'}</p>
      )}
      {member.photoSuspendedAt && (
        <p className={SUSPENDED_NOTE}>
          <CircleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" /> Subida suspendida: 3 fotos rechazadas seguidas
        </p>
      )}
    </>
  );
}

/** El empleado, en su propia fila */
function OwnPhotoPermission({ member }: { member: MerchantMember }) {
  if (member.photoSuspendedAt) {
    return (
      <p className={SUSPENDED_NOTE}>
        <CircleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
        Tu subida de fotos está suspendida: 3 fotos rechazadas seguidas. Hablá con el dueño.
      </p>
    );
  }
  return (
    <p className="text-sm text-gray-700">
      {member.canUploadPhotos ? 'Podés subir fotos' : 'El dueño te sacó el permiso de subir fotos'}
    </p>
  );
}

// ── Tu nombre en el comercio ─────────────────────────────────

interface NicknameCardProps {
  nickname: string;
  busy: boolean;
  error: React.ReactNode;
  onSave: (nickname: string) => Promise<boolean>;
}

function NicknameCard({ nickname, busy, error, onSave }: NicknameCardProps) {
  const [draft, setDraft] = useState(nickname);
  const [invalid, setInvalid] = useState(false);
  const inputId = useId();
  const changed = draft.trim() !== nickname;

  // El apodo guardado cambió (otro teléfono, o recién guardado): el campo lo toma si no se estaba editando
  const [saved, setSaved] = useState(nickname);
  if (saved !== nickname) {
    setSaved(nickname);
    if (draft.trim() === saved) setDraft(nickname);
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!validMerchantNickname(draft)) { setInvalid(true); return; }
    if (changed) await onSave(draft);
  }

  return (
    <section className="card mt-4 p-5">
      <form onSubmit={e => void save(e)} noValidate>
        <label htmlFor={inputId} className="mb-1 block font-semibold">Tu nombre en el comercio</label>
        <div className="flex gap-2">
          <input
            id={inputId}
            value={draft}
            onChange={e => { setDraft(e.target.value); setInvalid(false); }}
            maxLength={30}
            autoComplete="nickname"
            aria-invalid={invalid || undefined}
            aria-describedby={`${inputId}-hint`}
            className="input-field min-w-0 flex-1"
          />
          {changed && (
            <button type="submit" disabled={busy} className="btn-primary shrink-0">{busy ? 'Guardando…' : 'Guardar'}</button>
          )}
        </div>
        {invalid
          ? <p role="alert" className="mt-1 text-sm text-red-700">Escribí tu nombre en el comercio</p>
          : <p id={`${inputId}-hint`} className="mt-1 text-sm text-gray-600">Así te ve tu equipo. Tu mail no se muestra.</p>}
      </form>
      {error}
    </section>
  );
}
