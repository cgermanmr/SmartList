'use client';

import { useState } from 'react';
import { AccountUser } from '@/lib/auth';
import { defaultNickname } from '@/lib/group';
import { emptyMerchantForm, MerchantStoreData, requestMerchantStore } from '@/lib/merchant';
import { useMerchant } from './MerchantContext';
import MerchantStoreForm from './MerchantStoreForm';

/** Sin comercio: la solicitud de alta (spec 44) */
export default function RequestStore({ user }: { user: AccountUser }) {
  const { refresh } = useMerchant();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [initial] = useState(emptyMerchantForm);

  async function send(data: MerchantStoreData, nickname: string) {
    setBusy(true);
    setError(null);
    try {
      await requestMerchantStore(data, nickname);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      // También si falló porque ya tenía comercio (otro teléfono): se muestra el que tiene
      await refresh();
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-lg">
      <h1 className="text-3xl font-bold">Sumá tu comercio a El Changuito</h1>
      <p className="mt-2 text-gray-700">
        Completá los datos del local. Te vamos a contactar para confirmarlos y, cuando lo aprobemos, vas a poder sumar a
        tu equipo.
      </p>
      <div className="card mt-5 p-5">
        <MerchantStoreForm
          initial={initial}
          nickname={defaultNickname({ email: user.email, user_metadata: { full_name: user.name } })}
          submitLabel="Enviar solicitud"
          busyLabel="Enviando…"
          busy={busy}
          submitError={error}
          onSubmit={(data, nickname) => void send(data, nickname)}
        />
      </div>
      <p className="mt-5 text-gray-600">Si trabajás en un comercio, pedile el link de invitación al dueño.</p>
    </div>
  );
}
