'use client';

import Link from 'next/link';
import { useAuth } from '@/components/useAuth';
import AdminPanel from './AdminPanel';

/** Administración de comercios (spec 44): solicitudes, cambios por revisar y comercios */
export default function AdminPage() {
  const auth = useAuth();

  if (auth.status === 'loading') return <p role="status" className="py-12 text-center text-gray-500">Cargando…</p>;
  if (auth.status === 'in' && auth.user.admin) return <AdminPanel />;

  return (
    <div className="mx-auto max-w-lg">
      <h1 className="mb-4 text-3xl font-bold">Administración</h1>
      {auth.status === 'off' && <p className="card p-5 text-gray-600">La administración no está disponible</p>}
      {auth.status === 'out' && (
        <div className="card p-5">
          <p className="text-gray-700">Entrá con tu cuenta para administrar los comercios.</p>
          <Link href="/cuenta" className="btn-primary mt-4 w-full">Entrar</Link>
        </div>
      )}
      {auth.status === 'in' && <p role="alert" className="card p-5 text-gray-700">No tenés acceso a esta página.</p>}
    </div>
  );
}
