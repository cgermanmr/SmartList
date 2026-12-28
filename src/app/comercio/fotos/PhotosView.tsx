'use client';

import { RefreshCw } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import MerchantPhotoCard from '@/components/MerchantPhotoCard';
import { MerchantPhotos, pendingPhotoUrls, publicPhotoUrl } from '@/lib/filtro';
import { myMerchantPhotos, MyMerchantStore, statusLabel } from '@/lib/merchant';
import { useMerchant } from '../MerchantContext';

// ── Fotos (spec 45) ──────────────────────────────────────────
// Solo el dueño: decide las dudosas y pendientes de todo el equipo (también las suyas) y retira las publicadas.
// Con el comercio suspendido o dado de baja, todo queda de solo lectura.

type Loaded = { photos: MerchantPhotos; urls: Record<string, string> };

async function loadPhotos(): Promise<Loaded> {
  const photos = await myMerchantPhotos();
  return { photos, urls: await pendingPhotoUrls(photos.toReview) };
}

export default function PhotosView({ store }: { store: MyMerchantStore }) {
  if (store.myRole !== 'owner') {
    return (
      <div className="mx-auto max-w-lg">
        <h1 className="mb-4 text-3xl font-bold">Fotos</h1>
        <p className="card p-5 text-gray-700">Las fotos las revisa el dueño del comercio.</p>
      </div>
    );
  }
  return <OwnerPhotos store={store} />;
}

function OwnerPhotos({ store }: { store: MyMerchantStore }) {
  const { refresh } = useMerchant();
  const [data, setData] = useState<Loaded | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const active = store.status === 'activo';

  // Se vuelve a pedir cada vez que la página se muestra (con <Activity> el efecto corre de nuevo)
  useEffect(() => {
    let stale = false;
    loadPhotos().then(
      loaded => { if (!stale) { setData(loaded); setFailed(false); } },
      () => { if (!stale) setFailed(true); },
    );
    return () => { stale = true; };
  }, [attempt]);

  /** Después de decidir: las fotos y el aviso de Inicio */
  const reload = useCallback(async () => {
    try {
      setData(await loadPhotos());
    } catch { /* queda lo anterior */ }
    await refresh();
  }, [refresh]);

  if (failed && !data) {
    return (
      <div className="mx-auto max-w-lg">
        <h1 className="mb-4 text-3xl font-bold">Fotos</h1>
        <div role="alert" className="card p-5">
          <p className="text-gray-700">No se pudo cargar</p>
          <button type="button" onClick={() => setAttempt(a => a + 1)} className="btn-secondary mt-4 inline-flex w-full items-center justify-center gap-2">
            <RefreshCw aria-hidden="true" className="size-4" /> Reintentar
          </button>
        </div>
      </div>
    );
  }
  if (!data) return <p role="status" className="py-12 text-center text-gray-500">Cargando…</p>;

  const { toReview, published, withdrawn } = data.photos;

  return (
    <div className="mx-auto max-w-3xl space-y-8">
      <div>
        <h1 className="text-3xl font-bold">Fotos</h1>
        {!active && (
          <p className="mt-2 rounded-xl bg-gray-100 px-3 py-2 text-gray-800">
            Con el comercio {statusLabel(store.status).toLowerCase()}, las fotos se ven pero no se pueden aprobar, rechazar
            ni retirar.
          </p>
        )}
      </div>

      <Section id="photos-review" title={`Por revisar (${toReview.length})`} empty="No hay fotos por revisar."
        hint="Las que el filtro no aprobó solo: vos decidís si se publican.">
        {toReview.map(photo => (
          <MerchantPhotoCard key={photo.id} photo={photo} imageUrl={data.urls[photo.id]} viewer="owner"
            actions={active ? 'review' : 'none'} onDone={reload} />
        ))}
      </Section>

      <Section id="photos-published" title={`Publicadas (${published.length})`} empty="Todavía no hay fotos publicadas.">
        {published.map(photo => (
          <MerchantPhotoCard key={photo.id} photo={photo} imageUrl={publicPhotoUrl(photo)} viewer="owner"
            actions={active ? 'withdraw' : 'none'} onDone={reload} />
        ))}
      </Section>

      <Section id="photos-withdrawn" title={`Retiradas (${withdrawn.length})`} empty="No hay fotos retiradas."
        hint={withdrawn.length > 0 ? 'Las últimas 20. Sus archivos ya se borraron.' : undefined}>
        {withdrawn.map(photo => (
          <MerchantPhotoCard key={photo.id} photo={photo} viewer="owner" actions="none" onDone={reload} />
        ))}
      </Section>
    </div>
  );
}

function Section({ id, title, empty, hint, children }: {
  id: string; title: string; empty: string; hint?: string; children: React.ReactNode[];
}) {
  return (
    <section aria-labelledby={id}>
      <h2 id={id} className="text-xl font-semibold">{title}</h2>
      {hint && <p className="text-sm text-gray-600">{hint}</p>}
      {children.length === 0
        ? <p className="mt-2 text-gray-600">{empty}</p>
        : <ul className="mt-3 grid grid-cols-1 gap-4 md:grid-cols-2">{children.map((child, i) => <li key={i}>{child}</li>)}</ul>}
    </section>
  );
}
