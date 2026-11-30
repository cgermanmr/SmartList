'use client';

import { Check } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

// ── Aviso fijo abajo (Mis aportes, página del comercio, detalle e Historial: specs 40, 42 y 43) ─────

/** Un aviso a la vez, durante 3 s. Al ocultarse la página con <Activity>, se quita */
export function useNotice() {
  const [notice, setNotice] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => () => {
    clearTimeout(timer.current);
    setNotice(null);
  }, []);

  function show(text: string) {
    clearTimeout(timer.current);
    setNotice(text);
    timer.current = setTimeout(() => setNotice(null), 3000);
  }

  return { notice, show };
}

/** La región queda montada para que se anuncie */
export default function BottomNotice({ notice }: { notice: string | null }) {
  return (
    <div role="status" className="pointer-events-none fixed inset-x-4 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-10 flex justify-center md:bottom-14">
      {notice && (
        <p className="flex min-w-0 max-w-sm items-start gap-2 rounded-xl bg-primary-900 px-4 py-3 text-sm font-semibold text-white shadow-lg">
          <Check aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-accent-400" />
          <span className="min-w-0 break-words">{notice}</span>
        </p>
      )}
    </div>
  );
}
