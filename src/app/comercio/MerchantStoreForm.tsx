'use client';

import { MapPin, MapPinOff } from 'lucide-react';
import { FormEvent, useId, useRef, useState } from 'react';
import AddressField from '@/components/AddressField';
import PointMapDialog from '@/components/PointMapDialog';
import { reverseAddress } from '@/lib/address';
import { filterText, TextVerdict } from '@/lib/filtro';
import { LatLng } from '@/lib/geo';
import {
  MerchantErrors, MerchantField, MerchantForm, merchantDataFromForm, MerchantStoreData, normalizeStoreName, RUBROS,
  Rubro, validateMerchantForm, validMerchantNickname,
} from '@/lib/merchant';
import { applyReverse, chooseSuggestion, mapCenter, markPoint, removePoint, typeAddress, typeBarrio } from '@/lib/store-draft';

const LINK_CLASS = 'inline-flex min-h-11 items-center px-1 text-sm font-semibold text-primary-700 underline underline-offset-2 hover:text-primary-800 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500';
const LABEL = 'mb-1 block font-semibold';
const HINT = 'mt-1 text-sm text-gray-600';

/** Un nombre revisado hace menos que esto no se vuelve a revisar (la base acepta la revisión por 15 minutos) */
const NAME_CHECK_REUSE_MS = 10 * 60 * 1000;

/** Orden de los campos: el foco va al primero con error */
const FIELD_ORDER: MerchantField[] = ['name', 'rubro', 'address', 'barrio', 'point', 'phone', 'cuit'];

interface Props {
  initial: MerchantForm;
  /** Solo en la solicitud: "Tu nombre en el comercio" */
  nickname?: string;
  submitLabel: string;
  busyLabel: string;
  busy: boolean;
  /** Error de la base, junto al botón */
  submitError: string | null;
  onSubmit: (data: MerchantStoreData, nickname: string) => void;
  onCancel?: () => void;
}

/**
 * Datos del local (spec 44): nombre, rubro, dirección con sugerencias, barrio, punto en el mapa (spec 35), teléfono y
 * CUIT. Sirve para la solicitud y para editar. Sin la ubicación guardada del vecino: el mapa arranca en el país o
 * en el GPS si se pide desde el mapa
 */
export default function MerchantStoreForm({
  initial, nickname: initialNickname, submitLabel, busyLabel, busy, submitError, onSubmit, onCancel,
}: Props) {
  const id = useId();
  const [form, setForm] = useState(initial);
  const [nickname, setNickname] = useState(initialNickname ?? '');
  const [errors, setErrors] = useState<MerchantErrors & { nickname?: string }>({});
  const [mapOpen, setMapOpen] = useState(false);
  const [reverse, setReverse] = useState<'idle' | 'loading' | 'failed'>('idle');
  // Escribir en Dirección o cambiar el punto descarta la respuesta que esté en camino
  const request = useRef(0);
  const mapButtonRef = useRef<HTMLButtonElement>(null);
  const withNickname = initialNickname !== undefined;
  // Filtro del nombre (spec 45): la solicitud siempre lo revisa; editar, solo si el nombre cambió
  const [checkingName, setCheckingName] = useState(false);
  const lastCheck = useRef<{ name: string; verdict: TextVerdict; at: number } | null>(null);
  const savedName = withNickname ? null : normalizeStoreName(initial.draft.name);
  const { draft } = form;
  const { point } = draft;

  const fieldId = (field: MerchantField | 'nickname') => `${id}-${field}`;

  function clear(field: MerchantField | 'nickname') {
    setErrors(e => (e[field] ? { ...e, [field]: undefined } : e));
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (checkingName) return;
    const next: MerchantErrors & { nickname?: string } = validateMerchantForm(form);
    if (withNickname && !validMerchantNickname(nickname)) next.nickname = 'Escribí tu nombre en el comercio';
    setErrors(next);
    const first = [...FIELD_ORDER, 'nickname' as const].find(field => next[field]);
    if (first) {
      // El punto no es un campo: el foco va al botón del mapa
      (first === 'point' ? mapButtonRef.current : document.getElementById(fieldId(first)))?.focus();
      return;
    }
    const data = merchantDataFromForm(form);
    if (data.name !== savedName) {
      const problem = await checkName(data.name);
      if (problem) {
        setErrors(e => ({ ...e, name: problem }));
        document.getElementById(fieldId('name'))?.focus();
        return;
      }
    }
    onSubmit(data, nickname.trim());
  }

  /** Pasa el nombre por el filtro; devuelve el error para mostrar junto al campo, o null si se puede guardar */
  async function checkName(name: string): Promise<string | null> {
    const previous = lastCheck.current;
    let verdict = previous && previous.name === name && Date.now() - previous.at < NAME_CHECK_REUSE_MS
      ? previous.verdict
      : null;
    if (!verdict) {
      setCheckingName(true);
      try {
        verdict = (await filterText('nombre_comercio', name, 'comercio')).verdict;
        lastCheck.current = { name, verdict, at: Date.now() };
      } catch (e) {
        return (e as Error).message;
      } finally {
        setCheckingName(false);
      }
    }
    return verdict === 'rechazado' ? 'Ese nombre no está permitido. Elegí otro.' : null;
  }

  // ── Punto ──────────────────────────────────────────────────

  function dropReverse() {
    request.current++;
    setReverse('idle');
  }

  /** Busca la dirección del punto y reemplaza la escrita. Se puede guardar sin esperar */
  function findAddress(target: LatLng) {
    const current = ++request.current;
    setReverse('loading');
    void reverseAddress(target).then(found => {
      if (current !== request.current) return;
      setReverse(found ? 'idle' : 'failed');
      if (found) setForm(f => ({ ...f, draft: applyReverse(f.draft, found) }));
    });
  }

  function confirmPoint(target: LatLng, moved: boolean) {
    setMapOpen(false);
    if (!moved && point) return;
    dropReverse();
    setForm(f => ({ ...f, draft: markPoint(f.draft, target) }));
    clear('point');
    if (moved) findAddress(target);
  }

  function removeThePoint() {
    dropReverse();
    setForm(f => ({ ...f, draft: removePoint(f.draft) }));
    mapButtonRef.current?.focus();
  }

  const errorText = (field: MerchantField | 'nickname') => errors[field] && (
    <p id={`${fieldId(field)}-error`} role="alert" className="mt-1 text-sm text-red-700">{errors[field]}</p>
  );
  const invalid = (field: MerchantField | 'nickname') => (errors[field] ? {
    'aria-invalid': true as const,
    'aria-describedby': `${fieldId(field)}-error`,
  } : {});

  return (
    <form onSubmit={e => void submit(e)} noValidate className="space-y-4">
      <div>
        <label htmlFor={fieldId('name')} className={LABEL}>Nombre del comercio</label>
        <input id={fieldId('name')} value={draft.name} maxLength={60} autoComplete="organization"
          placeholder="Por ejemplo, Almacén Don Pepe"
          onChange={e => { const name = e.target.value; setForm(f => ({ ...f, draft: { ...f.draft, name } })); clear('name'); }}
          aria-required="true" {...invalid('name')} className="input-field" />
        {errorText('name')}
      </div>

      <div>
        <label htmlFor={fieldId('rubro')} className={LABEL}>Rubro</label>
        <select id={fieldId('rubro')} value={form.rubro}
          onChange={e => { const rubro = e.target.value as Rubro | ''; setForm(f => ({ ...f, rubro })); clear('rubro'); }}
          aria-required="true" {...invalid('rubro')} className="input-field">
          <option value="">Elegí el rubro</option>
          {RUBROS.map(r => <option key={r.value} value={r.value}>{r.label}</option>)}
        </select>
        {errorText('rubro')}
      </div>

      <div>
        <AddressField id={fieldId('address')} draft={draft} required
          errorId={errors.address ? `${fieldId('address')}-error` : undefined}
          onSubmit={() => { /* Enter sin sugerencia no envía la solicitud */ }}
          onType={address => { dropReverse(); setForm(f => ({ ...f, draft: typeAddress(f.draft, address) })); clear('address'); }}
          onChoose={(suggestion, number) => {
            dropReverse();
            setForm(f => ({ ...f, draft: chooseSuggestion(f.draft, suggestion, number) }));
            clear('address');
            clear('point');
          }} />
        {errorText('address')}
      </div>

      <div>
        <label htmlFor={fieldId('barrio')} className={LABEL}>
          Barrio <span className="font-normal text-gray-500">(opcional)</span>
        </label>
        <input id={fieldId('barrio')} value={draft.barrio} maxLength={60} autoComplete="off" placeholder="Por ejemplo, Caballito"
          onChange={e => { const barrio = e.target.value; setForm(f => ({ ...f, draft: typeBarrio(f.draft, barrio) })); clear('barrio'); }}
          {...invalid('barrio')} className="input-field" />
        {errorText('barrio')}
      </div>

      {/* Punto en el mapa: obligatorio, con él el comercio aparece en el lugar justo */}
      <div className={`rounded-xl px-3 pt-2 pb-1 ${errors.point ? 'bg-red-50' : 'bg-gray-100'}`}>
        <p role="status" className="flex items-center gap-2 text-sm font-semibold text-gray-800">
          {point
            ? <MapPin aria-hidden="true" className="size-4 shrink-0 text-primary-700" />
            : <MapPinOff aria-hidden="true" className="size-4 shrink-0 text-gray-500" />}
          {point ? 'Punto marcado en el mapa' : 'Sin punto en el mapa'}
        </p>
        <div className="flex flex-wrap items-center gap-x-4">
          <button ref={mapButtonRef} type="button" onClick={() => setMapOpen(true)} {...invalid('point')} className={LINK_CLASS}>
            {point ? 'Ver o ajustar' : 'Marcar en el mapa'}
          </button>
          {point && <button type="button" onClick={removeThePoint} aria-label="Quitar el punto" className={LINK_CLASS}>Quitar</button>}
        </div>
        <div role="status">
          {reverse === 'loading' && <p className="mb-1 text-sm text-gray-600">Buscando la dirección…</p>}
          {reverse === 'failed' && (
            <p className="mb-1 text-sm text-gray-700">
              No encontramos la dirección de este punto. Revisá que coincida con la escrita.
            </p>
          )}
        </div>
        {errorText('point')}
      </div>

      <div>
        <label htmlFor={fieldId('phone')} className={LABEL}>Teléfono de contacto</label>
        <input id={fieldId('phone')} type="tel" inputMode="tel" value={form.phone} maxLength={25} autoComplete="tel"
          placeholder="Por ejemplo, 11 4567-8901"
          onChange={e => { const phone = e.target.value; setForm(f => ({ ...f, phone })); clear('phone'); }}
          aria-required="true" {...invalid('phone')} className="input-field" />
        {errorText('phone') ?? <p className={HINT}>Para confirmar los datos del comercio. Lo ve solo el administrador de El Changuito.</p>}
      </div>

      <div>
        <label htmlFor={fieldId('cuit')} className={LABEL}>
          CUIT <span className="font-normal text-gray-500">(opcional)</span>
        </label>
        <input id={fieldId('cuit')} inputMode="numeric" value={form.cuit} maxLength={13} autoComplete="off" placeholder="20-12345678-6"
          onChange={e => { const cuit = e.target.value; setForm(f => ({ ...f, cuit })); clear('cuit'); }}
          {...invalid('cuit')} className="input-field" />
        {errorText('cuit') ?? <p className={HINT}>Lo ve solo el administrador de El Changuito.</p>}
      </div>

      {withNickname && (
        <div>
          <label htmlFor={fieldId('nickname')} className={LABEL}>Tu nombre en el comercio</label>
          <input id={fieldId('nickname')} value={nickname} maxLength={30} autoComplete="nickname"
            onChange={e => { setNickname(e.target.value); clear('nickname'); }}
            aria-required="true" {...invalid('nickname')} className="input-field" />
          {errorText('nickname') ?? <p className={HINT}>Así te ve tu equipo. Tu mail no se muestra.</p>}
        </div>
      )}

      <div className="flex gap-2 pt-1">
        <button type="submit" disabled={busy || checkingName} className="btn-primary flex-1">
          {checkingName ? 'Revisando el nombre…' : busy ? busyLabel : submitLabel}
        </button>
        {onCancel && <button type="button" onClick={onCancel} disabled={busy || checkingName} className="btn-secondary">Cancelar</button>}
      </div>
      {submitError && <p role="alert" className="text-sm text-red-700">{submitError}</p>}

      <PointMapDialog open={mapOpen} center={mapCenter(draft, null)} onConfirm={confirmPoint}
        onClose={() => setMapOpen(false)} />
    </form>
  );
}
