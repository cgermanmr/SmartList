'use client';

import { ArrowLeft, Check, Search } from 'lucide-react';
import Link from 'next/link';
import { ReactNode, useEffect, useRef, useState } from 'react';

// ── Piezas compartidas de Mis aportes y la página del comercio (spec 40) ─────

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

/**
 * Aviso fijo abajo con el estilo del de Buscar (3 s). La región queda montada para que se anuncie; al ocultarse la
 * página con <Activity>, el aviso se quita
 */
export function useNotice(): { notice: string | null; show: (text: string) => void } {
  const [notice, setNotice] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => () => {
    clearTimeout(timer.current);
    setNotice(null);
  }, []);

  function show(text: string) {
    setNotice(text);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setNotice(null), 3000);
  }

  return { notice, show };
}

export function BottomNotice({ text }: { text: string | null }) {
  return (
    <div role="status" className="pointer-events-none fixed inset-x-4 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-10 flex justify-center md:bottom-14">
      {text && (
        <p className="flex min-w-0 max-w-sm items-start gap-2 rounded-xl bg-primary-900 px-4 py-3 text-sm font-semibold text-white shadow-lg">
          <Check aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-accent-400" />
          <span className="min-w-0 break-words">{text}</span>
        </p>
      )}
    </div>
  );
}
