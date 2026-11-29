'use client';

import { Check, Store } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import { FormEvent, useEffect, useEffectEvent, useId, useRef, useState } from 'react';
import { ManualEanError } from '@/components/ManualProductFields';
import PriceProductPicker, { useEanLookup } from '@/components/PriceProductPicker';
import PriceStorePicker from '@/components/PriceStorePicker';
import { EanAnswer } from '@/components/useManualEan';
import { useNow } from '@/components/useNow';
import { formatDayMonth, formatMoney } from '@/lib/format';
import { toGtin13 } from '@/lib/gtin';
import { uniqueId } from '@/lib/ids';
import { Price, StoreRef, Visit } from '@/lib/models';
import { storePageUrl } from '@/lib/own-stores';
import { PhotoDraft } from '@/lib/photo';
import { savePhoto } from '@/lib/photo-sync';
import { priceAt, PriceProductChoice, resolvePriceProduct } from '@/lib/price-form';
import { checkEan, ProductForm } from '@/lib/product-form';
import { getNearbyPrices, NearBranch, sepaEnabled } from '@/lib/sepa';
import { priceStoreRef, storeKey, useStore } from '@/lib/store';
import { lastPriceAt, lastPriceElsewhere, parseAmount, todayPriceAt, visitPrices } from '@/lib/visit';
import VisitList from './VisitList';

// ── Cargar en un comercio (spec 41) ─────────────────────────
// Con un comercio elegido, un producto tras otro: leer o buscar, escribir el precio y guardar. La visita (comercio y
// lista de lo cargado) vive en el store y en localStorage: sobrevive a una recarga y a ir a otra sección

function pricesLabel(n: number): string {
  return n === 1 ? '1 precio' : `${n} precios`;
}

export default function LoadVisit() {
  const visit = useStore(s => s.visit);
  const startVisit = useStore(s => s.startVisit);

  // Sin visita no hay otra que reemplazar: se empieza sin preguntar
  if (!visit) {
    return (
      <div className="mx-auto max-w-2xl">
        <h1 className="text-3xl font-bold">Cargar en un comercio</h1>
        <p className="mb-4 mt-1 text-gray-700">Elegí el comercio donde estás.</p>
        <PriceStorePicker title="Comercio" value={null} onChange={store => { if (store) startVisit(store); }} />
      </div>
    );
  }

  // Una visita nueva empieza con el formulario vacío
  return <VisitScreen key={visit.startedAt} visit={visit} />;
}

// ── Con visita ──────────────────────────────────────────────

interface Errors {
  product?: string;
  name?: string;
  ean?: ManualEanError;
  amount?: string;
}

type Field = 'scan' | 'product' | 'ean' | 'amount';

/** Aviso fijo de abajo: "<producto> $X" (3 s) o "Precio de <producto> borrado" con Deshacer (5 s). Uno a la vez */
interface Notice {
  text: string;
  undo?: { price: Price; index: number };
}

function VisitScreen({ visit }: { visit: Visit }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const prices = useStore(s => s.prices);
  const products = useStore(s => s.products);
  const addProduct = useStore(s => s.addProduct);
  const saveVisitPrice = useStore(s => s.saveVisitPrice);
  const deletePrice = useStore(s => s.deletePrice);
  const restoreVisitPrice = useStore(s => s.restoreVisitPrice);
  const now = useNow().getTime();
  const amountId = useId();
  const { store } = visit;

  const [choice, setChoice] = useState<PriceProductChoice | null>(null);
  const [query, setQuery] = useState('');
  const [knownEan, setKnownEan] = useState<EanAnswer | null>(null);
  const [amount, setAmount] = useState('');
  const [errors, setErrors] = useState<Errors>({});
  const { searching, resolve, cancel } = useEanLookup(chooseProduct);

  const scanButton = useRef<HTMLButtonElement>(null);
  const productInput = useRef<HTMLInputElement>(null);
  const eanInput = useRef<HTMLInputElement>(null);
  const amountInput = useRef<HTMLInputElement>(null);
  const saving = useRef(false);
  const [focusTarget, setFocusTarget] = useState<{ field: Field; n: number } | null>(null);

  useEffect(() => {
    if (!focusTarget) return;
    if (focusTarget.field === 'scan') (scanButton.current ?? productInput.current)?.focus();
    if (focusTarget.field === 'product') productInput.current?.focus();
    if (focusTarget.field === 'ean') eanInput.current?.focus();
    if (focusTarget.field === 'amount') amountInput.current?.focus();
  }, [focusTarget]);

  function focus(field: Field) {
    setFocusTarget(prev => ({ field, n: (prev?.n ?? 0) + 1 }));
  }

  // ── Aviso ──────────────────────────────────────────────────
  const [notice, setNotice] = useState<Notice | null>(null);
  const noticeTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  // Al ocultarse la página con <Activity> el aviso se quita
  useEffect(() => () => {
    clearTimeout(noticeTimer.current);
    setNotice(null);
  }, []);

  function show(next: Notice, ms: number) {
    setNotice(next);
    clearTimeout(noticeTimer.current);
    noticeTimer.current = setTimeout(() => setNotice(null), ms);
  }

  // ── ?ean=…&monto=… (oferta del lector en Buscar) ──────────
  // Se aplican una vez, cuando cambian, y la dirección vuelve a /cargar-en. El monto de la URL gana al de hoy
  const urlEan = toGtin13(searchParams.get('ean') ?? '');
  const urlAmount = parseAmount(searchParams.get('monto') ?? '');
  const appliedEan = useRef<string | null>(null);
  const presetAmount = useRef<number | null>(null);
  const applyUrl = useEffectEvent((ean: string, value: number | null) => {
    presetAmount.current = value;
    scan(ean);
    router.replace('/cargar-en', { scroll: false });
  });

  useEffect(() => {
    if (urlEan === appliedEan.current) return;
    appliedEan.current = urlEan;
    if (urlEan) applyUrl(urlEan, urlAmount);
  }, [urlEan, urlAmount]);

  // Un producto propio elegido y después eliminado (spec 33) deja de estar elegido
  if (choice?.kind === 'own' && !products.some(p => p.id === choice.product.id)) setChoice(null);

  function chooseProduct(next: PriceProductChoice | null, answer: EanAnswer | null = null) {
    if (choice?.kind === 'new' && choice.photo) URL.revokeObjectURL(choice.photo.url);
    setChoice(next);
    setKnownEan(answer);
    setErrors(e => ({ ...e, product: next ? undefined : e.product, name: undefined, ean: undefined, amount: undefined }));
    if (!next) return;
    // El precio empieza con el de la URL o, si ya se cargó hoy acá, con ese monto
    const today = next.kind === 'own'
      ? todayPriceAt(useStore.getState().prices, next.product.id, store, Date.now())
      : null;
    const preset = presetAmount.current ?? today?.amount ?? null;
    presetAmount.current = null;
    setAmount(preset === null ? '' : String(preset));
    focus(next.kind === 'new' ? 'product' : 'amount');
  }

  function scan(ean: string) {
    setQuery('');
    resolve(ean);
  }

  function changeProduct() {
    cancel();
    chooseProduct(null);
    setAmount('');
    focus('product');
  }

  function editForm(patch: Partial<ProductForm>) {
    setChoice(c => (c?.kind === 'new' ? { ...c, form: { ...c.form, ...patch } } : c));
    setErrors(e => ({ ...e, name: 'name' in patch ? undefined : e.name, ean: 'ean' in patch ? undefined : e.ean }));
  }

  function setPhoto(photo: PhotoDraft | null) {
    setChoice(c => (c?.kind === 'new' ? { ...c, photo: photo ?? undefined } : c));
  }

  function manualEanError(form: ProductForm): ManualEanError | undefined {
    const { status } = checkEan(form.ean, useStore.getState().products);
    return status === 'invalid' || status === 'duplicate' ? status : undefined;
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (saving.current) return;
    const value = parseAmount(amount);
    const next: Errors = {
      product: choice ? undefined : 'Elegí el producto',
      name: choice?.kind === 'new' && !choice.form.name.trim() ? 'Completá el nombre' : undefined,
      ean: choice?.kind === 'new' ? manualEanError(choice.form) : undefined,
      amount: choice && value === null ? 'Completá el precio' : undefined,
    };
    setErrors(next);
    if (next.product || next.name) return focus('product');
    if (next.ean) return focus('ean');
    if (next.amount) return focus('amount');
    if (!choice || value === null) return;

    const { product, isNew } = resolvePriceProduct(choice, useStore.getState().products, uniqueId());
    // Spec 27: primero la foto en IndexedDB y después el producto con `photo`; si falla, el producto va sin foto
    const draft = choice.kind === 'new' ? choice.photo : undefined;
    let photoFailed = false;
    if (draft && isNew) {
      saving.current = true;
      try {
        product.photo = await savePhoto(draft.blob);
      } catch {
        photoFailed = true;
      } finally {
        saving.current = false;
      }
    }
    if (draft) URL.revokeObjectURL(draft.url);
    if (isNew) addProduct(product);
    // Con un precio de hoy en este comercio, se reemplaza el más reciente
    const today = isNew ? null : todayPriceAt(useStore.getState().prices, product.id, store, Date.now());
    saveVisitPrice(priceAt({ id: uniqueId(), productId: product.id, amount: value, store, date: new Date() }), today?.id);

    show({ text: `${product.name} $${formatMoney(value)}${photoFailed ? '. No se pudo guardar la foto.' : ''}` }, 3000);
    cancel();
    setChoice(null);
    setQuery('');
    setAmount('');
    focus('scan');
  }

  // ── Lista ──────────────────────────────────────────────────
  function remove(price: Price, productName: string) {
    const index = visit.priceIds.indexOf(price.id);
    deletePrice(price.id);
    show({ text: `Precio de ${productName} borrado`, undo: { price, index } }, 5000);
  }

  function undo() {
    if (notice?.undo) restoreVisitPrice(notice.undo.price, notice.undo.index);
    clearTimeout(noticeTimer.current);
    setNotice(null);
  }

  const loaded = visitPrices(visit, prices);
  const chosenProductId = choice?.kind === 'own' ? choice.product.id : null;
  const chosenEan = choice?.kind === 'own' ? choice.product.ean : choice?.kind === 'sepa' ? choice.sepa.ean : undefined;

  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="sr-only">Cargar en {store.name}</h1>
      <VisitBar visit={visit} count={loaded.length} />

      <form onSubmit={e => void submit(e)} noValidate className="mt-3 space-y-4">
        <PriceProductPicker
          value={choice}
          onChoose={next => { cancel(); chooseProduct(next); }}
          onChangeProduct={changeProduct}
          query={query}
          onQueryChange={text => { setQuery(text); cancel(); }}
          searching={searching}
          onScan={scan}
          onManual={(form, answer) => { cancel(); chooseProduct({ kind: 'new', form }, answer); }}
          knownEan={knownEan}
          onEditForm={editForm}
          onPhoto={setPhoto}
          onUse={next => chooseProduct(next)}
          error={errors.product}
          nameError={errors.name}
          eanError={errors.ean}
          inputRef={productInput}
          eanRef={eanInput}
          scanRef={scanButton}
          bigScan
          imageSize={64}
        />

        {choice && (
          <section className="card p-4">
            {choice.kind !== 'new' && (
              <PriceContext productId={chosenProductId} ean={chosenEan} store={store} prices={prices} now={now} />
            )}
            <label htmlFor={amountId} className="mb-2 block font-semibold">Precio ($)</label>
            <div className="flex gap-2">
              <input
                id={amountId}
                ref={amountInput}
                value={amount}
                onChange={e => { setAmount(e.target.value); setErrors(er => ({ ...er, amount: undefined })); }}
                type="number"
                inputMode="decimal"
                enterKeyHint="done"
                min="0"
                step="0.01"
                placeholder="Ej: 4300"
                aria-invalid={errors.amount ? true : undefined}
                aria-describedby={errors.amount ? `${amountId}-error` : undefined}
                className="input-field min-w-0 flex-1 scroll-mt-36 text-lg tabular-nums"
              />
              <button type="submit" className="btn-primary shrink-0 px-6">Guardar</button>
            </div>
            {errors.amount && <p id={`${amountId}-error`} role="alert" className="mt-1 text-sm text-red-700">{errors.amount}</p>}
          </section>
        )}
      </form>

      <VisitList rows={loaded} onRemove={remove} />

      {/* Aviso fijo abajo, como el de Buscar. La región queda montada; solo el botón recibe toques */}
      <div role="status" className="pointer-events-none fixed inset-x-4 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-20 flex justify-center md:bottom-14">
        {notice && (
          <div className="flex min-w-0 max-w-sm items-center gap-2 rounded-xl bg-primary-900 py-1 pl-4 pr-1 text-sm font-semibold text-white shadow-lg">
            {notice.undo ? (
              <>
                <span className="min-w-0 flex-1 break-words py-2">{notice.text}</span>
                <button
                  type="button"
                  onClick={undo}
                  className="pointer-events-auto min-h-11 shrink-0 rounded-lg px-3 font-bold text-accent-400 hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-400">
                  Deshacer
                </button>
              </>
            ) : (
              <p className="flex min-w-0 items-start gap-2 py-2 pr-3">
                <Check aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-accent-400" />
                <span className="min-w-0 break-words">{notice.text}</span>
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

// ── Comercio fijo arriba ────────────────────────────────────

/** El cartel del comercio: fijo arriba de <main> mientras se carga, con "N cargados" y Terminar */
function VisitBar({ visit, count }: { visit: Visit; count: number }) {
  const router = useRouter();
  const endVisit = useStore(s => s.endVisit);
  const setFlash = useStore(s => s.setFlash);
  const { store } = visit;
  const detail = store.address ?? store.barrio;

  function finish() {
    endVisit();
    if (count === 0) {
      router.push('/upload');
      return;
    }
    setFlash(`Cargaste ${pricesLabel(count)} en ${store.name}`);
    router.push(storePageUrl(storeKey(store)));
  }

  return (
    // -top-6 compensa el py-6 de <main>, como el buscador de Buscar (spec 29)
    <div className="sticky -top-6 z-10 -mx-4 bg-gray-50 px-4 pb-1 pt-2">
      <div className="flex items-center gap-3 rounded-2xl bg-primary-700 py-2 pl-3 pr-2 text-white shadow-sm">
        <Store aria-hidden="true" className="size-6 shrink-0 text-accent-400" />
        <div className="min-w-0 flex-1">
          <p className="font-display text-lg font-semibold leading-tight break-words">{store.name}</p>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm text-primary-100">
            {detail && <span className="min-w-0 break-words">{detail}</span>}
            <span className="rounded-full bg-accent-400 px-2 text-xs font-bold leading-5 text-gray-900 tabular-nums">
              {count === 1 ? '1 cargado' : `${count} cargados`}
            </span>
          </p>
        </div>
        <button type="button" onClick={finish}
          className="min-h-11 shrink-0 rounded-xl bg-white/15 px-3 font-semibold text-white hover:bg-white/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-400">
          Terminar
        </button>
      </div>
    </div>
  );
}

// ── Contexto del precio ─────────────────────────────────────

/** El precio que informa Precios Claros en la sucursal del comercio; undefined mientras carga, sin precio o con error */
function useBranchPrice(ean: string | undefined, store: StoreRef): number | undefined {
  const sepaId = store.sepaId;
  const key = ean && sepaId && sepaEnabled ? `${ean}|${sepaId}` : null;
  const [result, setResult] = useState<{ key: string; price: number | null } | null>(null);

  useEffect(() => {
    if (!key || !ean || !sepaId) return;
    let alive = true;
    // getNearbyPrices solo usa el id de la sucursal para consultar (y su caché por EAN + sucursal)
    const branch: NearBranch = {
      id: sepaId, chain: store.chain ?? '', name: store.name, address: store.address ?? null,
      barrio: store.barrio ?? null, localidad: null, provincia: null, lat: store.lat ?? null, lng: store.lng ?? null,
      updated: '', distanceKm: 0,
    };
    getNearbyPrices([ean], [branch]).then(
      byEan => { if (alive) setResult({ key, price: byEan.get(ean)?.[0]?.price ?? null }); },
      () => { if (alive) setResult({ key, price: null }); },
    );
    return () => { alive = false; };
  }, [key, ean, sepaId, store]);

  return result && result.key === key && result.price !== null ? result.price : undefined;
}

function PriceContext({ productId, ean, store, prices, now }: {
  productId: string | null; ean?: string; store: StoreRef; prices: Price[]; now: number;
}) {
  const branchPrice = useBranchPrice(ean, store);
  const today = productId ? todayPriceAt(prices, productId, store, now) : null;
  const here = productId && !today ? lastPriceAt(prices, productId, store) : null;
  const elsewhere = productId && !today && !here ? lastPriceElsewhere(prices, productId, store) : null;
  if (!today && !here && !elsewhere && branchPrice === undefined) return null;

  return (
    <div className="mb-3 space-y-1 text-sm tabular-nums">
      {today && (
        <p role="status" className="font-semibold text-blue-700">
          Ya lo cargaste hoy acá: ${formatMoney(today.amount)}. Al guardar se reemplaza.
        </p>
      )}
      {here && (
        <p className="text-gray-700">La última vez acá: ${formatMoney(here.amount)} · {formatDayMonth(here.date)}</p>
      )}
      {elsewhere && (
        <p className="text-gray-700">
          Último precio ${formatMoney(elsewhere.amount)} · {formatDayMonth(elsewhere.date)} en {priceStoreRef(elsewhere).name}
        </p>
      )}
      {branchPrice !== undefined && (
        <p className="text-gray-700">Precios Claros informa ${formatMoney(branchPrice)} acá</p>
      )}
    </div>
  );
}
