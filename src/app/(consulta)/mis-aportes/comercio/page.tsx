import { Suspense } from 'react';
import StorePage from './StorePage';

// useSearchParams (la clave del comercio en ?k=) necesita un Suspense arriba con Cache Components
export default function StoreRoute() {
  return (
    <Suspense fallback={<p className="text-center text-gray-500 py-12" role="status">Cargando…</p>}>
      <StorePage />
    </Suspense>
  );
}
