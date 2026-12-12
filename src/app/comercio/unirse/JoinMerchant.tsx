'use client';

import { RefreshCw, Store, TriangleAlert } from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { FormEvent, useEffect, useId, useState } from 'react';
import SignInForm from '@/components/SignInForm';
import { AccountUser, verifyEmailCode } from '@/lib/auth';
import { defaultNickname } from '@/lib/group';
import {
  joinMerchantStore, MAX_MERCHANT_MEMBERS, MerchantInvitePreview, previewMerchantInvite, rubroLabel,
  validMerchantNickname,
} from '@/lib/merchant';
import { supabase } from '@/lib/supabase';
import { useMerchant } from '../MerchantContext';
import { LOADING } from '../MerchantGate';

type Preview =
  | { key: string; state: 'ok'; invitation: MerchantInvitePreview }
  | { key: string; state: 'invalid' }
  | { key: string; state: 'error' };

const MESSAGE = 'card flex items-start gap-3 p-5 text-gray-700';
const INVALID = 'El link de invitación no es válido o cambió. Pedile uno nuevo al dueño del comercio.';
const FULL = `El equipo está completo (${MAX_MERCHANT_MEMBERS} integrantes).`;

/** /comercio/unirse?c=<código>: a qué comercio invitan y, con sesión, tu nombre y Sumarme */
export default function JoinMerchant() {
  const code = useSearchParams().get('c')?.trim() ?? '';
  const { auth } = useMerchant();
  const [attempt, setAttempt] = useState(0);
  const [preview, setPreview] = useState<Preview | null>(null);
  const key = code ? `${code}|${attempt}` : '';

  useEffect(() => {
    if (!key || !supabase) return undefined;
    let stale = false;
    previewMerchantInvite(code).then(
      invitation => { if (!stale) setPreview(invitation ? { key, state: 'ok', invitation } : { key, state: 'invalid' }); },
      () => { if (!stale) setPreview({ key, state: 'error' }); },
    );
    return () => { stale = true; };
  }, [key, code]);

  const current = preview?.key === key ? preview : null;

  let content: React.ReactNode;
  if (!supabase) {
    content = <p className="card p-5 text-gray-600">Changuito Comercios no está disponible</p>;
  } else if (!code || current?.state === 'invalid') {
    content = (
      <>
        <h1 className="mb-4 text-3xl font-bold">Sumarte a un comercio</h1>
        <Notice text={INVALID} />
      </>
    );
  } else if (!current) {
    content = LOADING;
  } else if (current.state === 'error') {
    content = (
      <div role="alert" className="card p-5">
        <p className="text-gray-700">No se pudo consultar la invitación. Revisá la conexión.</p>
        <button type="button" onClick={() => setAttempt(a => a + 1)}
          className="btn-secondary mt-4 inline-flex w-full items-center justify-center gap-2">
          <RefreshCw aria-hidden="true" className="size-4" /> Reintentar
        </button>
      </div>
    );
  } else {
    const { invitation } = current;
    const full = invitation.members >= MAX_MERCHANT_MEMBERS;
    content = (
      <>
        <InvitationHeader invitation={invitation} />
        {auth.status === 'loading' && LOADING}
        {auth.status === 'out' && (
          full ? <Notice text={FULL} /> : (
            <SignInForm
              onCodeEntered={verifyEmailCode}
              redirectTo={`/comercio/unirse?c=${encodeURIComponent(code)}`}
              title="Entrá con tu cuenta para sumarte"
              intro="Cada integrante del equipo entra con su propia cuenta. Tu mail no se muestra."
            />
          )
        )}
        {auth.status === 'in' && <SignedIn user={auth.user} code={code} invitation={invitation} full={full} />}
      </>
    );
  }

  return <div className="mx-auto max-w-lg">{content}</div>;
}

function InvitationHeader({ invitation }: { invitation: MerchantInvitePreview }) {
  const place = [rubroLabel(invitation.rubro), invitation.barrio].filter(Boolean).join(', ');
  return (
    <header className="mb-5 flex items-start gap-3">
      <span aria-hidden="true" className="flex size-12 shrink-0 items-center justify-center rounded-full bg-accent-400 text-primary-700">
        <Store className="size-6" />
      </span>
      <div className="min-w-0">
        <h1 className="break-words text-2xl font-bold">
          Te invitaron al equipo de {invitation.name}{' '}
          <span className="font-sans text-lg font-semibold text-gray-600">({place})</span>
        </h1>
        <p className="mt-1 text-gray-600">
          {invitation.members === 1 ? '1 integrante' : `${invitation.members} integrantes`}
        </p>
      </div>
    </header>
  );
}

function Notice({ text }: { text: string }) {
  return (
    <p role="alert" className={MESSAGE}>
      <TriangleAlert aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-amber-700" />
      {text}
    </p>
  );
}

// ── Con sesión ───────────────────────────────────────────────

interface SignedInProps {
  user: AccountUser;
  code: string;
  invitation: MerchantInvitePreview;
  full: boolean;
}

function SignedIn({ user, code, invitation, full }: SignedInProps) {
  const { status, store, retry, refresh } = useMerchant();
  const router = useRouter();
  const [nickname, setNickname] = useState(() => defaultNickname({ email: user.email, user_metadata: { full_name: user.name } }));
  const [invalid, setInvalid] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const inputId = useId();

  if (status === 'loading') return LOADING;
  if (status === 'error') {
    return (
      <div role="alert" className="card p-5">
        <p className="text-gray-700">No se pudo cargar tu comercio</p>
        <button type="button" onClick={retry} className="btn-secondary mt-4 inline-flex w-full items-center justify-center gap-2">
          <RefreshCw aria-hidden="true" className="size-4" /> Reintentar
        </button>
      </div>
    );
  }

  if (store) {
    // La vista previa no trae el id: el mismo nombre, rubro y barrio es el mismo comercio (la base lo vuelve a verificar)
    const same = store.name === invitation.name && store.rubro === invitation.rubro
      && (store.barrio ?? null) === (invitation.barrio ?? null);
    return (
      <div className={MESSAGE}>
        <Store aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-primary-700" />
        <div>
          <p>
            {same
              ? 'Ya sos parte de este equipo.'
              : `Ya sos parte de ${store.name}. Para sumarte a otro tenés que salir de ese.`}
          </p>
          <Link href={same ? '/comercio' : '/comercio/equipo'} className="btn-secondary mt-4">
            {same ? 'Ir a tu comercio' : 'Ir a Equipo'}
          </Link>
        </div>
      </div>
    );
  }

  if (full) return <Notice text={FULL} />;

  async function join(event: FormEvent) {
    event.preventDefault();
    if (!validMerchantNickname(nickname)) { setInvalid(true); return; }
    setBusy(true);
    setError(null);
    try {
      await joinMerchantStore(code, nickname);
      await refresh();
      router.push('/comercio');
    } catch (e) {
      setError((e as Error).message);
      await refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={e => void join(e)} noValidate className="card p-5">
      <label htmlFor={inputId} className="mb-1 block font-semibold">Tu nombre en el comercio</label>
      <input
        id={inputId}
        value={nickname}
        onChange={e => { setNickname(e.target.value); setInvalid(false); }}
        maxLength={30}
        autoComplete="nickname"
        aria-invalid={invalid || undefined}
        aria-describedby={`${inputId}-hint`}
        className="input-field"
      />
      {invalid
        ? <p role="alert" className="mt-1 text-sm text-red-700">Escribí tu nombre en el comercio</p>
        : <p id={`${inputId}-hint`} className="mt-1 text-sm text-gray-600">Así te ve el equipo. Tu mail no se muestra.</p>}
      <button type="submit" disabled={busy} className="btn-primary mt-4 w-full">{busy ? 'Sumándote…' : 'Sumarme'}</button>
      {error && <p role="alert" className="mt-2 text-sm text-red-700">{error}</p>}
    </form>
  );
}
