'use client';

import { ArrowLeft, Search } from 'lucide-react';
import Link from 'next/link';
import { ReactNode } from 'react';

// ── Piezas compartidas de Mis aportes y la página del comercio (spec 40) ─────

/** Botón de solo ícono de una fila (Editar, Borrar): 44 px, hermano del link de la fila */
export const ROW_ICON_BUTTON = 'flex size-11 shrink-0 items-center justify-center rounded-xl text-gray-500 transition-colors hover:bg-primary-50 hover:text-primary-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500';

/** El mismo, para borrar */
export const ROW_DELETE_BUTTON = 'flex size-11 shrink-0 items-center justify-center rounded-xl text-gray-500 transition-colors hover:bg-red-50 hover:text-red-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500';

/** Link de vuelta con flecha, como el de /grupo */
export function BackLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link
      href={href}
      className="-ml-2 mb-1 inline-flex min-h-11 items-center gap-1 rounded-xl px-2 font-semibold text-primary-700 hover:bg-primary-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500">
      <ArrowLeft aria-hidden="true" className="size-5" /> {children}
    </Link>
  );
}

/** Filtro de una lista: type="search", label sr-only e ícono adentro */
export function FilterField({ id, label, value, onChange }: {
  id: string; label: string; value: string; onChange: (value: string) => void;
}) {
  return (
    <div className="relative">
      <label htmlFor={id} className="sr-only">{label}</label>
      <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-5 -translate-y-1/2 text-gray-500" />
      <input
        id={id}
        type="search"
        value={value}
        onChange={e => onChange(e.target.value)}
        placeholder={label}
        autoComplete="off"
        className="input-field pl-10"
      />
    </div>
  );
}

/** "Precios Claros" o "A mano": píldora chica */
export function OriginPill({ fromSepa }: { fromSepa: boolean }) {
  return (
    <span className="inline-flex shrink-0 items-center rounded-full bg-primary-50 px-2 py-0.5 text-xs font-semibold text-primary-700">
      {fromSepa ? 'Precios Claros' : 'A mano'}
    </span>
  );
}

/** Lista vacía: el qué y el link a Cargar un precio */
export function EmptyList({ title, text }: { title: string; text?: string }) {
  return (
    <div className="flex flex-col items-center py-12 text-center">
      <p className="text-lg font-semibold text-gray-900">{title}</p>
      {text && <p className="mt-1 max-w-xs text-gray-600">{text}</p>}
      <Link href="/upload?tab=precio" className="btn-secondary mt-5">Cargar un precio</Link>
    </div>
  );
}

/** "Ver N más": suma hasta `step` filas */
export function ShowMore({ remaining, step, onMore }: { remaining: number; step: number; onMore: () => void }) {
  if (remaining <= 0) return null;
  return (
    <button type="button" onClick={onMore} className="btn-secondary mt-3 w-full">
      Ver {Math.min(step, remaining)} más
    </button>
  );
}
