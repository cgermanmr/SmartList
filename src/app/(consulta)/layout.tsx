import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import AccountButton from '@/components/AccountButton';
import AppName from '@/components/AppName';
import CartSummary from '@/components/CartSummary';
import EnvBadge from '@/components/EnvBadge';
import Logo from '@/components/Logo';
import NavBar, { NavLinks } from '@/components/NavBar';
import StoreHydrator from '@/components/StoreHydrator';
import SyncManager from '@/components/SyncManager';
import WhatsAppButton from '@/components/WhatsAppButton';
import { APP_ENV, envLabel } from '@/lib/app-env';

// ── Layout de la consulta (la app del vecino) ─────
// Header, menú, carrito y datos propios en localStorage. El área /comercio y /admin tienen su propio layout (spec 44).

// DEV o LOCAL; null en producción (spec 32)
const ENV_LABEL = envLabel(APP_ENV);

export const metadata: Metadata = {
  manifest: '/manifest.json',
};

export default function ConsultaLayout({ children }: LayoutProps<'/'>) {
  // En el celular la navegación es el último hijo (order-last): el scroll es de <main> y nada queda tapado
  return (
    <div className="flex h-dvh flex-col bg-gray-50">
      <header className="bg-primary-700 pt-[env(safe-area-inset-top)] text-white">
        <div className="mx-auto flex h-13 max-w-6xl items-center justify-between gap-3 px-4">
          <div className="flex min-w-0 items-center">
            {/* El relleno lateral suma área de toque: sin el nombre a la vista, el logo solo mide 28 px */}
            <Link
              href="/"
              aria-label={ENV_LABEL ? `El Changuito, versión ${ENV_LABEL}` : undefined}
              className={`-ml-3 flex min-h-11 min-w-0 items-center gap-2 rounded-xl pl-3 pr-1 font-display text-xl font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white ${ENV_LABEL ? 'max-[359px]:gap-1 max-[359px]:pr-0' : ''}`}>
              {/* Con etiqueta, a 320 px y con carrito no entra todo: cede el logo, no la etiqueta ni el total */}
              <Logo className={`h-7 w-7 text-accent-400 ${ENV_LABEL ? 'min-w-0' : 'shrink-0'}`} />
              <AppName />
              <EnvBadge />
            </Link>
            <WhatsAppButton />
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <AccountButton />
            <CartSummary />
          </div>
        </div>
      </header>

      {/* usePathname espera la URL en las rutas dinámicas: mientras tanto, nav sin link activo */}
      <Suspense fallback={<NavLinks pathname={null} />}>
        <NavBar />
      </Suspense>

      <main className="flex-1 overflow-y-auto max-w-6xl mx-auto w-full px-4 py-6">
        <StoreHydrator>
          <SyncManager />
          {children}
        </StoreHydrator>
      </main>

      <footer className="hidden bg-gray-800 py-3 text-center text-xs text-white md:block">
        El Changuito © 2024 - PWA para comparar precios
      </footer>
    </div>
  );
}
