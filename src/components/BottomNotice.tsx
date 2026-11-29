'use client';

import { Check } from 'lucide-react';
import { RefObject, useEffect, useRef, useState } from 'react';

// ── Aviso fijo abajo (Mis aportes, página del comercio y detalle: specs 40 y 42) ─────

export interface Notice {
  text: string;
  /** Con Deshacer: dura 5 s y el foco pasa al botón */
  onUndo?: () => void;
  /** Distinto en cada aviso, para volver a enfocar Deshacer aunque el texto se repita */
  n: number;
}

let nextNotice = 0;

/**
 * Un aviso a la vez: 3 s, o 5 s con Deshacer. Al ocultarse la página con <Activity>, se quita. Si el aviso se va con el
 * foco en Deshacer, el foco pasa a `heading` (un <h1> con tabIndex -1)
 */
export function useNotice(heading?: RefObject<HTMLElement | null>) {
  const [notice, setNotice] = useState<Notice | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const undoButton = useRef<HTMLButtonElement | null>(null);

  useEffect(() => () => {
    clearTimeout(timer.current);
    setNotice(null);
  }, []);

  /** El foco no se pierde cuando el botón Deshacer desaparece */
  function keepFocus() {
    if (undoButton.current && document.activeElement === undoButton.current) heading?.current?.focus();
  }

  function show(text: string, onUndo?: () => void) {
    if (!onUndo) keepFocus();
    clearTimeout(timer.current);
    setNotice({ text, onUndo, n: ++nextNotice });
    timer.current = setTimeout(() => {
      keepFocus();
      setNotice(null);
    }, onUndo ? 5000 : 3000);
  }

  /** Deshacer: quita el aviso y corre la acción, que decide dónde queda el foco */
  function undo() {
    const run = notice?.onUndo;
    clearTimeout(timer.current);
    setNotice(null);
    run?.();
  }

  return { notice, show, undo, undoButton };
}

/** La región queda montada para que se anuncie; solo el botón recibe toques */
export default function BottomNotice({ notice, undo, undoButton }: Pick<ReturnType<typeof useNotice>, 'notice' | 'undo' | 'undoButton'>) {
  useEffect(() => {
    if (notice?.onUndo) undoButton.current?.focus();
  }, [notice, undoButton]);

  return (
    <div role="status" className="pointer-events-none fixed inset-x-4 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-10 flex justify-center md:bottom-14">
      {notice && (notice.onUndo ? (
        <div className="flex min-w-0 max-w-sm items-center gap-2 rounded-xl bg-primary-900 py-1 pl-4 pr-1 text-sm font-semibold text-white shadow-lg">
          <span className="min-w-0 flex-1 break-words py-2">{notice.text}</span>
          <button
            ref={undoButton}
            type="button"
            onClick={undo}
            className="pointer-events-auto min-h-11 shrink-0 rounded-lg px-3 font-bold text-accent-400 hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-400">
            Deshacer
          </button>
        </div>
      ) : (
        <p className="flex min-w-0 max-w-sm items-start gap-2 rounded-xl bg-primary-900 px-4 py-3 text-sm font-semibold text-white shadow-lg">
          <Check aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-accent-400" />
          <span className="min-w-0 break-words">{notice.text}</span>
        </p>
      ))}
    </div>
  );
}
