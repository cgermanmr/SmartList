import { Suspense } from 'react';
import LoadVisit from './LoadVisit';

// useSearchParams (?ean= y ?monto= de la oferta del lector) necesita un Suspense arriba con Cache Components
export default function LoadVisitRoute() {
  return (
    <Suspense fallback={<p className="text-center text-gray-500 py-12" role="status">Cargando…</p>}>
      <LoadVisit />
    </Suspense>
  );
}
