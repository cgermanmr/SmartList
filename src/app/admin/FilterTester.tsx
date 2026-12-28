'use client';

import { ImagePlus } from 'lucide-react';
import { ChangeEvent, FormEvent, useEffect, useId, useState } from 'react';
import FilterBadge from '@/components/FilterBadge';
import {
  FilterDetail, filterPhoto, filterText, formatSeconds, Layer1Result, PhotoFilterResponse, PhotoLayer2Result,
  reasonLabel, TextFilterResponse, TextLayer2Result,
} from '@/lib/filtro';
import { formatNumber } from '@/lib/format';
import { toGtin13 } from '@/lib/gtin';
import { compressPhoto } from '@/lib/photo';

// ── Probar el filtro (spec 45) ───────────────────────────────
// Modo prueba: la función revisa la foto o el nombre y devuelve lo que dijo cada capa, sin guardar nada.

const LABEL = 'mb-1 block font-semibold';
const OPTIONAL = <span className="font-normal text-gray-500">(opcional)</span>;

export default function FilterTester() {
  return (
    <section aria-labelledby="admin-filter">
      <h2 id="admin-filter" className="text-xl font-semibold">Probar el filtro</h2>
      <p className="mb-3 text-gray-600">Revisa una foto o un nombre como lo haría con un comercio, sin guardar nada.</p>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <PhotoTester />
        <TextTester />
      </div>
    </section>
  );
}

// ── Foto ─────────────────────────────────────────────────────

type Picked = { blob: Blob; url: string };

function PhotoTester() {
  const id = useId();
  const [picked, setPicked] = useState<Picked | null>(null);
  const [compressing, setCompressing] = useState(false);
  const [fields, setFields] = useState({ name: '', brand: '', presentation: '', ean: '' });
  const [invalid, setInvalid] = useState<{ photo?: string; name?: string; ean?: string }>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [answer, setAnswer] = useState<PhotoFilterResponse | null>(null);

  // La URL de la vista previa se libera al cambiar de foto o al salir
  useEffect(() => (picked ? () => URL.revokeObjectURL(picked.url) : undefined), [picked]);

  async function choose(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setCompressing(true);
    setInvalid(v => ({ ...v, photo: undefined }));
    try {
      // Igual que en el teléfono: JPEG de hasta 800 px y sin EXIF
      const blob = await compressPhoto(file);
      setPicked({ blob, url: URL.createObjectURL(blob) });
      setAnswer(null);
    } catch {
      setInvalid(v => ({ ...v, photo: 'No se pudo leer esa imagen. Probá con otra.' }));
    } finally {
      setCompressing(false);
    }
  }

  function set(field: keyof typeof fields, value: string) {
    setFields(f => ({ ...f, [field]: value }));
    if (field === 'name' || field === 'ean') setInvalid(v => ({ ...v, [field]: undefined }));
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    const name = fields.name.trim();
    const ean = fields.ean.trim() ? toGtin13(fields.ean.trim()) : undefined;
    const problems = {
      photo: picked ? undefined : 'Elegí una foto',
      name: name ? undefined : 'Escribí el nombre del producto',
      ean: ean === null ? 'El código de barras no es válido' : undefined,
    };
    setInvalid(problems);
    if (!picked || problems.name || problems.ean) return;

    setBusy(true);
    setError(null);
    setAnswer(null);
    try {
      setAnswer(await filterPhoto(picked.blob, {
        name,
        brand: fields.brand.trim() || undefined,
        presentation: fields.presentation.trim() || undefined,
        ean: ean ?? undefined,
      }, 'prueba'));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const describedBy = (field: 'photo' | 'name' | 'ean') => (invalid[field] ? { 'aria-invalid': true, 'aria-describedby': `${id}-${field}-error` } : {});
  const errorText = (field: 'photo' | 'name' | 'ean') =>
    invalid[field] && <p id={`${id}-${field}-error`} role="alert" className="mt-1 text-sm text-red-700">{invalid[field]}</p>;

  return (
    <form onSubmit={e => void submit(e)} noValidate aria-labelledby={`${id}-title`} className="card space-y-3 p-5">
      <h3 id={`${id}-title`} className="text-lg font-semibold">Foto</h3>

      <div>
        <div className="flex items-center gap-3">
          {picked && (
            // eslint-disable-next-line @next/next/no-img-element -- <img> común, nunca next/image (cuota de Vercel)
            <img src={picked.url} alt="La foto elegida" loading="lazy" referrerPolicy="no-referrer"
              className="size-20 shrink-0 rounded-xl border border-gray-200 bg-gray-100 object-cover" />
          )}
          <div className="min-w-0">
            <input id={`${id}-photo`} type="file" accept="image/*" onChange={e => void choose(e)} disabled={compressing || busy}
              {...describedBy('photo')} className="peer sr-only" />
            <label htmlFor={`${id}-photo`}
              className="btn-secondary inline-flex cursor-pointer items-center gap-2 peer-focus-visible:ring-2 peer-focus-visible:ring-primary-500 peer-focus-visible:ring-offset-2 peer-disabled:opacity-50">
              <ImagePlus aria-hidden="true" className="size-5" />
              {compressing ? 'Preparando…' : picked ? 'Cambiar foto' : 'Elegir foto'}
            </label>
            {picked && <p className="mt-1 text-sm text-gray-600">{formatNumber(picked.blob.size / 1024, 0)} KB, ya comprimida</p>}
          </div>
        </div>
        {errorText('photo')}
      </div>

      <div>
        <label htmlFor={`${id}-name`} className={LABEL}>Nombre del producto</label>
        <input id={`${id}-name`} value={fields.name} maxLength={80} autoComplete="off" placeholder="Por ejemplo, Yerba Playadito"
          onChange={e => set('name', e.target.value)} aria-required="true" {...describedBy('name')} className="input-field" />
        {errorText('name')}
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor={`${id}-brand`} className={LABEL}>Marca {OPTIONAL}</label>
          <input id={`${id}-brand`} value={fields.brand} maxLength={40} autoComplete="off"
            onChange={e => set('brand', e.target.value)} className="input-field" />
        </div>
        <div>
          <label htmlFor={`${id}-presentation`} className={LABEL}>Presentación {OPTIONAL}</label>
          <input id={`${id}-presentation`} value={fields.presentation} maxLength={30} autoComplete="off" placeholder="1 kg"
            onChange={e => set('presentation', e.target.value)} className="input-field" />
        </div>
      </div>
      <div>
        <label htmlFor={`${id}-ean`} className={LABEL}>Código de barras {OPTIONAL}</label>
        <input id={`${id}-ean`} value={fields.ean} inputMode="numeric" maxLength={14} autoComplete="off"
          onChange={e => set('ean', e.target.value)} {...describedBy('ean')} className="input-field" />
        {errorText('ean')}
      </div>

      <button type="submit" disabled={busy || compressing} className="btn-primary w-full sm:w-auto">
        {busy ? 'Revisando…' : 'Probar'}
      </button>
      <div role="status">{busy && <span className="sr-only">Revisando…</span>}</div>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      {answer?.result && (
        <Report detail={answer.result} layer2={l2 => <PhotoLayer2 result={l2} />} final={<FilterBadge status={answer.status} />} />
      )}
    </form>
  );
}

function PhotoLayer2({ result }: { result: PhotoLayer2Result }) {
  if (!result.ok) return <Failed error={result.error} />;
  return (
    <>
      <span className="flex flex-wrap items-center gap-2">
        <FilterBadge status={result.veredicto} />
        {result.motivo && <span className="text-sm font-semibold text-gray-800">{reasonLabel(result.motivo)}</span>}
      </span>
      {result.detalle && <q className="mt-1 block text-gray-700">{result.detalle}</q>}
    </>
  );
}

// ── Nombre ───────────────────────────────────────────────────

function TextTester() {
  const id = useId();
  const [text, setText] = useState('');
  const [invalid, setInvalid] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [answer, setAnswer] = useState<TextFilterResponse | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const clean = text.trim().replace(/\s+/g, ' ');
    if (!clean) { setInvalid(true); return; }
    setBusy(true);
    setError(null);
    setAnswer(null);
    try {
      setAnswer(await filterText('nombre_comercio', clean, 'prueba'));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={e => void submit(e)} noValidate aria-labelledby={`${id}-title`} className="card space-y-3 p-5">
      <h3 id={`${id}-title`} className="text-lg font-semibold">Nombre de un comercio</h3>
      <div>
        <label htmlFor={`${id}-text`} className={LABEL}>Nombre</label>
        <input id={`${id}-text`} value={text} maxLength={60} autoComplete="off" placeholder="Por ejemplo, Almacén Don Pepe"
          onChange={e => { setText(e.target.value); setInvalid(false); }}
          aria-required="true" aria-invalid={invalid || undefined} aria-describedby={invalid ? `${id}-error` : undefined}
          className="input-field" />
        {invalid && <p id={`${id}-error`} role="alert" className="mt-1 text-sm text-red-700">Escribí un nombre</p>}
      </div>
      <button type="submit" disabled={busy} className="btn-primary w-full sm:w-auto">{busy ? 'Revisando…' : 'Probar'}</button>
      <div role="status">{busy && <span className="sr-only">Revisando…</span>}</div>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      {answer?.result && (
        <Report detail={answer.result} layer2={l2 => <TextLayer2 result={l2} />} final={<FilterBadge verdict={answer.verdict} />} />
      )}
    </form>
  );
}

function TextLayer2({ result }: { result: TextLayer2Result }) {
  if (!result.ok) return <Failed error={result.error} />;
  return (
    <>
      <FilterBadge verdict={result.veredicto} />
      {result.detalle && <q className="mt-1 block text-gray-700">{result.detalle}</q>}
    </>
  );
}

// ── Lo que dijo cada capa ────────────────────────────────────

function Report<L2>({ detail, layer2, final }: {
  detail: FilterDetail<L2>; layer2: (result: L2) => React.ReactNode; final: React.ReactNode;
}) {
  return (
    <dl className="divide-y divide-gray-200 rounded-xl border border-gray-200">
      <Row title="Capa 1: moderación" ms={detail.ms.capa1}><Layer1 result={detail.capa1} /></Row>
      <Row title="Capa 2: Claude" ms={detail.ms.capa2}>
        {detail.capa2 === null
          ? <span className="text-gray-700">No se consultó: la capa 1 ya la marcó</span>
          : layer2(detail.capa2)}
      </Row>
      <Row title="Resultado">{final}</Row>
    </dl>
  );
}

function Row({ title, ms, children }: { title: string; ms?: number | null; children: React.ReactNode }) {
  return (
    <div className="px-3 py-2.5">
      <dt className="flex items-baseline justify-between gap-2 text-sm font-semibold text-gray-600">
        {title}
        {ms !== undefined && ms !== null && <span className="font-normal tabular-nums">{formatSeconds(ms)}</span>}
      </dt>
      <dd className="mt-1 break-words">{children}</dd>
    </div>
  );
}

function Layer1({ result }: { result: Layer1Result }) {
  if (!result.ok) return <Failed error={result.error} />;
  if (!result.flagged) return <span className="text-gray-800">Sin marcas</span>;
  return (
    <span className="text-red-800">
      <span className="font-semibold">Marcada</span>
      {result.categories.length > 0 && `: ${result.categories.join(', ')}`}
    </span>
  );
}

function Failed({ error }: { error: string }) {
  return <span className="text-amber-900"><span className="font-semibold">No respondió</span>: {error}</span>;
}
