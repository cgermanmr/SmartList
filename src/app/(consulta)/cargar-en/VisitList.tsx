'use client';

import { Pencil, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { KeyboardEvent, useEffect, useId, useRef, useState } from 'react';
import ProductImage from '@/components/ProductImage';
import { useProductPhotos } from '@/components/useProductPhotos';
import { useSepaImages } from '@/components/useSepaImages';
import { formatMoney, formatTime } from '@/lib/format';
import { Price, Product } from '@/lib/models';
import { productImageSrc } from '@/lib/photo';
import { useStore } from '@/lib/store';
import { parseAmount } from '@/lib/visit';

const ICON_BUTTON = 'flex size-11 shrink-0 items-center justify-center rounded-xl transition-colors focus-visible:outline-none focus-visible:ring-2';

/** "Cargados ahora (N)": los precios de la visita, del último al primero, con Editar y Borrar (spec 41) */
export default function VisitList({ rows, onRemove }: {
  rows: Price[];
  onRemove: (price: Price, productName: string) => void;
}) {
  const products = useStore(s => s.products);
  const byId = new Map(products.map(p => [p.id, p]));
  const shown = rows.flatMap(price => {
    const product = byId.get(price.productId);
    return product ? [{ price, product }] : [];
  });
  const images = useSepaImages(shown.map(r => r.product.ean));
  const photoUrl = useProductPhotos(shown.map(r => r.product));
  const [editing, setEditing] = useState<string | null>(null);

  return (
    <section aria-labelledby="visit-loaded" className="mt-6">
      <h2 id="visit-loaded" className="mb-3 text-xl font-semibold">
        Cargados ahora <span className="tabular-nums">({shown.length})</span>
      </h2>
      {shown.length === 0 ? (
        <p className="card p-5 text-gray-600">Todavía no cargaste precios en esta visita.</p>
      ) : (
        <ul className="card divide-y divide-gray-200 overflow-hidden">
          {shown.map(({ price, product }) => (
            <Row
              key={price.id}
              price={price}
              product={product}
              imageSrc={productImageSrc(product, photoUrl(product), product.ean ? images.get(product.ean) : undefined)}
              editing={editing === price.id}
              onEdit={() => setEditing(price.id)}
              onDone={() => setEditing(null)}
              onRemove={() => { setEditing(null); onRemove(price, product.name); }}
            />
          ))}
        </ul>
      )}
    </section>
  );
}

function Row({ price, product, imageSrc, editing, onEdit, onDone, onRemove }: {
  price: Price;
  product: Product;
  imageSrc?: string;
  editing: boolean;
  onEdit: () => void;
  onDone: () => void;
  onRemove: () => void;
}) {
  const updatePrice = useStore(s => s.updatePrice);
  const inputId = useId();
  const editButton = useRef<HTMLButtonElement>(null);
  const refocus = useRef(false);

  // Al terminar de editar, el foco vuelve a Editar cuando ya se dibujó
  useEffect(() => {
    if (editing || !refocus.current) return;
    refocus.current = false;
    editButton.current?.focus();
  }, [editing]);

  function finish() {
    refocus.current = true;
    onDone();
  }

  return (
    <li className="flex items-start gap-3 px-3 py-3">
      <ProductImage src={imageSrc} name={product.name} size={40} />
      <div className="min-w-0 flex-1">
        <Link href={`/product/${product.id}`}
          className="font-semibold break-words text-gray-900 underline-offset-2 hover:text-primary-700 hover:underline focus-visible:rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500">
          {product.name}
        </Link>
        {editing ? (
          <AmountEditor id={inputId} initial={price.amount} name={product.name}
            onSave={amount => { updatePrice(price.id, amount); finish(); }} onCancel={finish} />
        ) : (
          <p className="text-sm text-gray-600 tabular-nums">
            <span className="font-semibold text-gray-900">${formatMoney(price.amount)}</span> · {formatTime(price.date)}
          </p>
        )}
      </div>
      {!editing && (
        <>
          <button ref={editButton} type="button" onClick={onEdit} aria-label={`Editar precio de ${product.name}`}
            className={`${ICON_BUTTON} text-primary-700 hover:bg-primary-50 focus-visible:ring-primary-500`}>
            <Pencil aria-hidden="true" className="size-5" />
          </button>
          <button type="button" onClick={onRemove} aria-label={`Borrar precio de ${product.name}`}
            className={`${ICON_BUTTON} text-red-700 hover:bg-red-50 focus-visible:ring-red-500`}>
            <Trash2 aria-hidden="true" className="size-5" />
          </button>
        </>
      )}
    </li>
  );
}

/** El monto en un campo en línea: Enter o Guardar lo cambia, Escape o Cancelar vuelve sin cambios */
function AmountEditor({ id, initial, name, onSave, onCancel }: {
  id: string; initial: number; name: string; onSave: (amount: number) => void; onCancel: () => void;
}) {
  const [text, setText] = useState(String(initial));
  const input = useRef<HTMLInputElement>(null);
  const value = parseAmount(text);

  useEffect(() => {
    input.current?.focus();
    input.current?.select();
  }, []);

  function onKey(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter') {
      // Dentro de la lista no hay <form>, pero el Enter no tiene que llegar a ningún otro lado
      e.preventDefault();
      if (value !== null) onSave(value);
    }
    if (e.key === 'Escape') {
      e.preventDefault();
      onCancel();
    }
  }

  return (
    <div className="mt-1">
      <label htmlFor={id} className="sr-only">Precio de {name} ($)</label>
      <input
        id={id}
        ref={input}
        value={text}
        onChange={e => setText(e.target.value)}
        onKeyDown={onKey}
        type="number"
        inputMode="decimal"
        enterKeyHint="done"
        min="0"
        step="0.01"
        className="input-field tabular-nums"
      />
      <div className="mt-2 flex gap-2">
        <button type="button" onClick={() => { if (value !== null) onSave(value); }} disabled={value === null}
          className="btn-primary flex-1">
          Guardar
        </button>
        <button type="button" onClick={onCancel} className="btn-secondary flex-1">Cancelar</button>
      </div>
    </div>
  );
}
