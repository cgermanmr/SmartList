'use client';

import { Trash2, TriangleAlert, X } from 'lucide-react';
import { FormEvent, RefObject, useEffect, useId, useRef, useState } from 'react';
import ConfirmDialog from '@/components/ConfirmDialog';
import PriceStorePicker from '@/components/PriceStorePicker';
import { useOwnPriceVotes } from '@/components/useOwnPriceVotes';
import { formatDate, formatMoney } from '@/lib/format';
import { Price, StoreRef } from '@/lib/models';
import { editedPrice, priceDay, priceStoreOrNull } from '@/lib/price-form';
import { priceValidation } from '@/lib/price-validation';
import { priceStoreRef, useStore } from '@/lib/store';
import { parseAmount } from '@/lib/visit';

// ── Editar y borrar un precio propio (spec 42) ─────────────────

/** Lo que se está editando: el precio y el nombre del producto, para el título y los avisos */
export interface PriceEdit {
  price: Price;
  productName: string;
}

interface Props {
  edit: PriceEdit | null;
  onClose: () => void;
  /** Se guardó con cambios */
  onSaved: () => void;
  /** Borrar precio, desde el pie del modal: quien lo usa cierra el modal y pide la confirmación */
  onDelete: (edit: PriceEdit) => void;
}

/**
 * "Editar precio": monto, día y comercio, en un `<dialog>` (pantalla completa en el celular, tarjeta desde sm). Cierra
 * con Escape, con Cancelar y al ocultarse la página con <Activity>, sin guardar
 */
export default function EditPriceDialog({ edit, onClose, onSaved, onDelete }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const open = edit !== null;

  useEffect(() => {
    const dialog = ref.current;
    if (!open || !dialog) return;
    if (!dialog.open) dialog.showModal();
    return () => dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-label="Editar precio"
      // React propaga el close de los diálogos que se abren encima (el mapa de Otro comercio): solo vale el propio
      onClose={e => { if (e.target === e.currentTarget) onClose(); }}
      className="m-0 h-dvh max-h-none w-full max-w-none overflow-y-auto bg-white p-0 text-gray-900 backdrop:bg-black/50 sm:m-auto sm:h-fit sm:max-h-[calc(100dvh-4rem)] sm:w-[calc(100%-2rem)] sm:max-w-md sm:rounded-2xl sm:shadow-xl">
      {edit && (
        <EditForm key={edit.price.id} edit={edit} onClose={onClose} onSaved={onSaved} onDelete={() => onDelete(edit)} />
      )}
    </dialog>
  );
}

type Field = 'amount' | 'day' | 'store';

/** Se monta al abrir: cada apertura empieza con los datos actuales del precio */
function EditForm({ edit, onClose, onSaved, onDelete }: { edit: PriceEdit; onClose: () => void; onSaved: () => void; onDelete: () => void }) {
  const { price, productName } = edit;
  const editPrice = useStore(s => s.editPrice);
  const original = priceStoreOrNull(price);
  const [amount, setAmount] = useState(String(price.amount));
  const [day, setDay] = useState(priceDay(price.date));
  const [store, setStore] = useState<StoreRef | null>(original);
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
  // El máximo del campo Fecha: hoy, calculado al abrir (no en el prerender)
  const [today] = useState(() => priceDay(new Date()));
  // Votos que cuentan sobre este precio (spec 23): solo con sesión y grupo; mientras carga o con error, ninguno
  const votes = useOwnPriceVotes([price.id]).get(price.id) ?? [];
  const voted = priceValidation(votes, price.amount).votes.length > 0;

  const amountId = useId();
  const dayId = useId();
  const amountInput = useRef<HTMLInputElement>(null);
  const dayInput = useRef<HTMLInputElement>(null);
  const storeBlock = useRef<HTMLElement>(null);

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const value = parseAmount(amount);
    const next: Partial<Record<Field, string>> = {
      amount: value === null ? 'Completá el precio' : undefined,
      day: !day ? 'Completá la fecha' : day > today ? 'La fecha no puede ser posterior a hoy' : undefined,
      // Un precio con comercio no puede quedar sin él: "Cambiar" sin elegir otro no se guarda
      store: original && !store ? 'Elegí el comercio' : undefined,
    };
    setErrors(next);
    if (next.amount) return amountInput.current?.focus();
    if (next.day) return dayInput.current?.focus();
    if (next.store) return storeBlock.current?.querySelector<HTMLElement>('button, input')?.focus();
    const edited = editedPrice(price, { amount: value!, day, store }, new Date());
    if (edited) {
      editPrice(price.id, edited);
      onSaved();
    } else {
      onClose();
    }
  }

  return (
    <form onSubmit={submit} noValidate className="p-5">
      <div className="mb-4 flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <h2 className="text-xl font-bold">Editar precio</h2>
          <p className="mt-1 break-words text-gray-700">{productName}</p>
        </div>
        <button type="button" onClick={onClose} aria-label="Cerrar"
          className="-mr-2 -mt-1 flex size-11 shrink-0 items-center justify-center rounded-xl text-gray-500 hover:bg-gray-100 hover:text-gray-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500">
          <X aria-hidden="true" className="size-5" />
        </button>
      </div>

      <div className="space-y-4">
        <div>
          <label htmlFor={amountId} className="mb-2 block font-semibold">Precio ($) *</label>
          <input
            id={amountId}
            ref={amountInput}
            value={amount}
            onChange={e => { setAmount(e.target.value); setErrors(er => ({ ...er, amount: undefined })); }}
            type="number"
            inputMode="decimal"
            min="0"
            step="0.01"
            aria-invalid={errors.amount ? true : undefined}
            aria-describedby={errors.amount ? `${amountId}-error` : undefined}
            className="input-field text-lg tabular-nums"
          />
          {errors.amount && <p id={`${amountId}-error`} role="alert" className="mt-1 text-sm text-red-700">{errors.amount}</p>}
        </div>

        <div>
          <label htmlFor={dayId} className="mb-2 block font-semibold">Fecha *</label>
          <input
            id={dayId}
            ref={dayInput}
            value={day}
            onChange={e => { setDay(e.target.value); setErrors(er => ({ ...er, day: undefined })); }}
            type="date"
            max={today}
            aria-invalid={errors.day ? true : undefined}
            aria-describedby={errors.day ? `${dayId}-error` : undefined}
            className="input-field tabular-nums"
          />
          {errors.day && <p id={`${dayId}-error`} role="alert" className="mt-1 text-sm text-red-700">{errors.day}</p>}
        </div>

        <div>
          {!original && !store && <p className="mb-2 text-sm text-gray-600">Este precio no tiene comercio.</p>}
          <PriceStorePicker ref={storeBlock} title="Comercio" value={store} error={errors.store}
            onChange={next => { setStore(next); setErrors(er => ({ ...er, store: undefined })); }} />
        </div>

        {/* La huella del precio votado incluye monto, fecha y comercio (spec 23): cambiarlos anula los votos */}
        {voted && (
          <p className="flex items-start gap-2 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
            <TriangleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            Los votos de tu grupo sobre este precio dejan de contar si cambiás el precio, la fecha o el comercio.
          </p>
        )}

        <div className="flex flex-wrap gap-2">
          <button type="submit" className="btn-primary flex-1">Guardar cambios</button>
          <button type="button" onClick={onClose} className="btn-secondary flex-1">Cancelar</button>
        </div>
      </div>

      <div className="mt-6 border-t border-gray-200 pt-4">
        <button type="button" onClick={onDelete}
          className="inline-flex min-h-11 items-center gap-2 rounded-xl px-3 font-semibold text-red-700 hover:bg-red-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500">
          <Trash2 aria-hidden="true" className="size-5" />
          Borrar precio
        </button>
      </div>
    </form>
  );
}

// ── Borrar con confirmación ────────────────────────────────────

/** "Borrar precio de Leche $1.200,00 del 28/11/2026": nombra producto, monto y fecha */
export function deletePriceLabel(price: Price, productName: string): string {
  return `Borrar precio de ${productName} $${formatMoney(price.amount)} del ${formatDate(price.date)}`;
}

/** "Editar precio de Leche $1.200,00 del 28/11/2026" */
export function editPriceLabel(price: Price, productName: string): string {
  return `Editar precio de ${productName} $${formatMoney(price.amount)} del ${formatDate(price.date)}`;
}

/**
 * Después de cerrar un modal: si el botón que lo abrió ya no está (el precio pasó a otro comercio, el producto se
 * eliminó), el foco va al <h1> en lugar de perderse
 */
export function focusHeadingIfLost(heading: RefObject<HTMLElement | null>) {
  requestAnimationFrame(() => {
    if (document.activeElement === document.body || document.activeElement === null) heading.current?.focus();
  });
}

/**
 * Borrar un precio con confirmación (spec 43, en lugar del Deshacer de la spec 42). `request` abre la confirmación;
 * `dialog` va en la página. Al confirmar se borra (también sale de la visita) y `onDeleted` recibe el aviso
 * "Precio de <producto> borrado"; quien lo usa decide dónde queda el foco. Cancelar devuelve el foco a Borrar
 */
export function usePriceDelete(onDeleted: (text: string) => void) {
  const deletePrice = useStore(s => s.deletePrice);
  const [pending, setPending] = useState<PriceEdit | null>(null);

  function confirm() {
    if (!pending) return;
    deletePrice(pending.price.id);
    setPending(null);
    onDeleted(`Precio de ${pending.productName} borrado`);
  }

  const dialog = (
    <ConfirmDialog
      open={pending !== null}
      title={pending ? `¿Borrar el precio de ${pending.productName}?` : ''}
      message={pending ? deletePriceMessage(pending.price) : ''}
      confirmLabel="Borrar precio"
      danger
      onConfirm={confirm}
      onCancel={() => setPending(null)}
    />
  );

  return { request: (price: Price, productName: string) => setPending({ price, productName }), dialog };
}

/** "$1.200,00 del 28/11/2026 en Coto. No se puede deshacer." (sin comercio, sin "en …") */
export function deletePriceMessage(price: Price): string {
  const store = priceStoreRef(price)?.name;
  return `$${formatMoney(price.amount)} del ${formatDate(price.date)}${store ? ` en ${store}` : ''}. No se puede deshacer.`;
}
