'use client';

import { Camera, ImageOff, X } from 'lucide-react';
import { FormEvent, useEffect, useId, useRef, useState } from 'react';
import CategoryInput from '@/components/CategoryInput';
import DeleteProduct from '@/components/DeleteProduct';
import { PhotoStatus, usePhotoPicker } from '@/components/PhotoField';
import ProductImage from '@/components/ProductImage';
import SizeInput from '@/components/SizeInput';
import { forgetPhotoUrl, useProductPhotos } from '@/components/useProductPhotos';
import { Product, ProductPhoto } from '@/lib/models';
import type { PhotoDraft } from '@/lib/photo';
import { discardPhoto, savePhoto } from '@/lib/photo-sync';
import { editedProduct, formFromProduct, ProductForm } from '@/lib/product-form';
import { useStore } from '@/lib/store';

// ── Editar un producto cargado a mano (spec 42) ────────────────

interface Props {
  /** El producto a editar (cargado a mano); null, cerrado */
  product: Product | null;
  onClose: () => void;
  /** Se guardó: el texto del aviso ("Producto actualizado", con " No se pudo guardar la foto." si falló IndexedDB) */
  onSaved: (notice: string) => void;
  /** Eliminado desde el pie del modal. Sin esto, va a Buscar con el flash (spec 33) */
  onDeleted?: (product: Product) => void;
  /** El detalle: mientras se sale después de eliminar, no muestra "Producto no encontrado" */
  onLeaving?: (leaving: boolean) => void;
}

/**
 * "Editar producto": nombre, marca, presentación, categoría y foto, y "Eliminar producto" al pie, en un `<dialog>`
 * (pantalla completa en el celular, tarjeta desde sm). Cierra con Escape, con Cancelar y al ocultarse la página con
 * <Activity>, sin guardar
 */
export default function EditProductDialog({ product, onClose, onSaved, onDeleted, onLeaving }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const open = product !== null;

  useEffect(() => {
    const dialog = ref.current;
    if (!open || !dialog) return;
    if (!dialog.open) dialog.showModal();
    return () => dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-label="Editar producto"
      // React propaga el close de los diálogos que se abren encima (la confirmación de eliminar): solo vale el propio
      onClose={e => { if (e.target === e.currentTarget) onClose(); }}
      className="m-0 h-dvh max-h-none w-full max-w-none overflow-y-auto bg-white p-0 text-gray-900 backdrop:bg-black/50 sm:m-auto sm:h-fit sm:max-h-[calc(100dvh-4rem)] sm:w-[calc(100%-2rem)] sm:max-w-md sm:rounded-2xl sm:shadow-xl">
      {product && (
        <EditForm key={product.id} product={product} onClose={onClose} onSaved={onSaved}
          onDeleted={onDeleted} onLeaving={onLeaving} />
      )}
    </dialog>
  );
}

/** La foto del modal: la que tiene, una nueva (en memoria hasta guardar) o ninguna */
type PhotoChoice = { kind: 'keep' } | { kind: 'new'; draft: PhotoDraft } | { kind: 'none' };

/** Se monta al abrir: cada apertura empieza con los datos actuales del producto */
function EditForm({ product, onClose, onSaved, onDeleted, onLeaving }: Omit<Props, 'product'> & { product: Product }) {
  const editProduct = useStore(s => s.editProduct);
  const [form, setForm] = useState<ProductForm>(() => formFromProduct(product));
  const [nameError, setNameError] = useState('');
  const [photo, setPhoto] = useState<PhotoChoice>({ kind: 'keep' });
  const [saving, setSaving] = useState(false);
  const nameId = useId();
  const brandId = useId();
  const sizeId = useId();
  const categoryId = useId();
  const nameInput = useRef<HTMLInputElement>(null);

  // La vista previa de una foto nueva se libera al cerrar
  const draftUrl = photo.kind === 'new' ? photo.draft.url : null;
  useEffect(() => () => { if (draftUrl) URL.revokeObjectURL(draftUrl); }, [draftUrl]);

  const picker = usePhotoPicker(blob => setPhoto({ kind: 'new', draft: { blob, url: URL.createObjectURL(blob) } }));
  const busy = picker.busy || saving;

  function update(patch: Partial<ProductForm>) {
    setForm(f => ({ ...f, ...patch }));
  }

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    if (!form.name.trim()) {
      setNameError('Completá el nombre');
      nameInput.current?.focus();
      return;
    }
    const edited = editedProduct(product, form);
    if (!edited && photo.kind === 'keep') {
      onClose();
      return;
    }

    const next: Product = { ...(edited ?? product) };
    const previous = product.photo;
    let photoFailed = false;
    if (photo.kind === 'new') {
      // Como en los formularios (spec 27): primero IndexedDB y después el producto con la foto
      setSaving(true);
      let saved: ProductPhoto | null = null;
      try {
        saved = await savePhoto(photo.draft.blob);
      } catch {
        photoFailed = true;
      }
      setSaving(false);
      if (saved) next.photo = saved;
    } else if (photo.kind === 'none') {
      delete next.photo;
    }

    const photoChanged = next.photo !== previous;
    if (!edited && !photoChanged) {
      // Solo una foto nueva, y no se pudo guardar: el producto queda como estaba
      onSaved('No se pudo guardar la foto.');
      return;
    }
    editProduct(product.id, next);
    // La foto anterior se borra del teléfono y, si estaba en la cuenta, del bucket en la próxima sincronización
    if (previous && photoChanged) {
      forgetPhotoUrl(previous.id);
      void discardPhoto(previous.id).catch(() => undefined);
    }
    onSaved(photoFailed ? 'Producto actualizado. No se pudo guardar la foto.' : 'Producto actualizado');
  }

  return (
    <form onSubmit={e => void submit(e)} noValidate className="p-5">
      <div className="mb-4 flex items-start gap-2">
        <h2 className="min-w-0 flex-1 text-xl font-bold">Editar producto</h2>
        <button type="button" onClick={onClose} aria-label="Cerrar"
          className="-mr-2 -mt-1 flex size-11 shrink-0 items-center justify-center rounded-xl text-gray-500 hover:bg-gray-100 hover:text-gray-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500">
          <X aria-hidden="true" className="size-5" />
        </button>
      </div>

      <div className="space-y-4">
        <div>
          <label htmlFor={nameId} className="mb-2 block font-semibold">Nombre *</label>
          <input
            id={nameId}
            ref={nameInput}
            value={form.name}
            onChange={e => { update({ name: e.target.value }); setNameError(''); }}
            autoComplete="off"
            aria-invalid={nameError ? true : undefined}
            aria-describedby={nameError ? `${nameId}-error` : undefined}
            className="input-field"
          />
          {nameError && <p id={`${nameId}-error`} role="alert" className="mt-1 text-sm text-red-700">{nameError}</p>}
        </div>

        <div>
          <label htmlFor={brandId} className="mb-2 block font-semibold">Marca (opcional)</label>
          <input id={brandId} value={form.brand} onChange={e => update({ brand: e.target.value })} autoComplete="off"
            className="input-field" />
        </div>

        <div>
          <label htmlFor={sizeId} className="mb-2 block font-semibold">Presentación (opcional)</label>
          <SizeInput id={sizeId} size={form.size} unit={form.sizeUnit} onChange={update} />
        </div>

        <div>
          <label htmlFor={categoryId} className="mb-2 block font-semibold">Categoría (opcional)</label>
          <CategoryInput id={categoryId} value={form.category} onChange={category => update({ category })} />
        </div>

        <PhotoChooser product={product} name={form.name} choice={photo} picker={picker}
          onRemove={() => { picker.clearError(); setPhoto({ kind: 'none' }); }} />

        <div className="flex flex-wrap gap-2">
          <button type="submit" disabled={busy} aria-busy={saving || undefined} className="btn-primary flex-1">
            {saving ? 'Guardando…' : 'Guardar cambios'}
          </button>
          <button type="button" onClick={onClose} className="btn-secondary flex-1">Cancelar</button>
        </div>
      </div>

      <div className="mt-6 border-t border-gray-200 pt-4">
        <DeleteProduct product={product} busy={busy} onDeleted={onDeleted} onLeaving={onLeaving} inDialog />
      </div>
    </form>
  );
}

const PHOTO_ACTION = 'inline-flex min-h-11 items-center gap-1.5 rounded-xl px-3 text-sm font-semibold text-primary-700 hover:bg-primary-50 active:bg-primary-100 disabled:opacity-50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500';

/** Campo Foto del modal: como PhotoField, pero empieza con la foto que ya tiene el producto */
function PhotoChooser({ product, name, choice, picker, onRemove }: {
  product: Product; name: string; choice: PhotoChoice; picker: ReturnType<typeof usePhotoPicker>; onRemove: () => void;
}) {
  const titleId = useId();
  const photoUrl = useProductPhotos([product]);
  const has = choice.kind === 'new' || (choice.kind === 'keep' && product.photo !== undefined);
  const src = choice.kind === 'new' ? choice.draft.url : choice.kind === 'keep' ? photoUrl(product) : undefined;

  return (
    <div role="group" aria-labelledby={titleId}>
      <p id={titleId} className="mb-2 block font-semibold">Foto (opcional)</p>
      {picker.input}
      {has ? (
        <div className="flex items-center gap-3">
          <ProductImage src={src} name={name || product.name} size={64} />
          <div className="min-w-0 flex-1">
            <div className="-ml-3 flex flex-wrap">
              <button type="button" onClick={picker.open} disabled={picker.busy} aria-label="Cambiar la foto"
                className={PHOTO_ACTION}>
                <Camera aria-hidden="true" className="size-4" />
                Cambiar
              </button>
              <button type="button" onClick={onRemove} disabled={picker.busy} aria-label="Quitar la foto"
                className={PHOTO_ACTION}>
                <ImageOff aria-hidden="true" className="size-4" />
                Quitar
              </button>
            </div>
            <p className="text-sm text-gray-600">Solo la ves vos.</p>
          </div>
        </div>
      ) : (
        <button type="button" onClick={picker.open} disabled={picker.busy}
          className="btn-secondary inline-flex items-center gap-2">
          <Camera aria-hidden="true" className="size-5" />
          Agregar foto
        </button>
      )}
      <PhotoStatus busy={picker.busy} error={picker.error} />
    </div>
  );
}
