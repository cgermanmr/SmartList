import type { Metadata, Viewport } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import AccountButton from '@/components/AccountButton';
import EnvBadge from '@/components/EnvBadge';
import Logo from '@/components/Logo';
import { APP_ENV, envLabel, merchantIconPath, pageTitle } from '@/lib/app-env';
import { MerchantProvider } from './MerchantContext';
import MerchantNav, { MerchantNavLinks } from './MerchantNav';
import MerchantStoreName from './MerchantStoreName';

// ── Changuito Comercios (spec 44) ─────
// Otra app sobre la misma base: su encabezado (un cartel amarillo, al revés que El Changuito), su menú y su manifest.
// No hidrata el store del vecino: el comercio vive en la base.

const ENV_LABEL = envLabel(APP_ENV);

export const metadata: Metadata = {
  // absolute: sin la plantilla del layout raíz (que agregaría otra vez DEV o LOCAL)
  title: { absolute: pageTitle('Changuito Comercios', APP_ENV), template: pageTitle('%s · Comercios', APP_ENV) },
  description: 'Tu comercio en El Changuito: el local y el equipo',
  manifest: '/comercio/manifest.json',
  icons: {
    icon: merchantIconPath(APP_ENV),
    // Lo genera comercio/apple-icon.tsx
    apple: { url: '/comercio/apple-icon', sizes: '180x180', type: 'image/png' },
  },
};

export const viewport: Viewport = {
  themeColor: '#ffd23f',
};

export default function MerchantLayout({ children }: LayoutProps<'/comercio'>) {
  return (
    <MerchantProvider>
      {/* Como en la consulta: en el celular el menú es el último hijo y el scroll es de <main> */}
      <div className="flex h-dvh flex-col bg-gray-50">
        <header className="bg-accent-400 pt-[env(safe-area-inset-top)] text-gray-900">
          <div className="mx-auto flex h-14 max-w-3xl items-center justify-between gap-3 px-4">
            <Link
              href="/comercio"
              aria-label={ENV_LABEL ? `Changuito Comercios, versión ${ENV_LABEL}` : undefined}
              className="-ml-3 flex min-h-11 min-w-0 items-center gap-2 rounded-xl pl-3 pr-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gray-900">
              <Logo className="h-7 w-7 shrink-0 text-primary-700" />
              <span className="flex min-w-0 flex-col leading-tight">
                <span className="flex min-w-0 items-center gap-2">
                  <span className="truncate font-display text-lg font-semibold">Changuito Comercios</span>
                  <EnvBadge onAccent />
                </span>
                <MerchantStoreName />
              </span>
            </Link>
            <AccountButton onAccent />
          </div>
        </header>

        {/* usePathname necesita un Suspense arriba: mientras tanto, sin pestaña activa */}
        <Suspense fallback={<MerchantNavLinks pathname={null} />}>
          <MerchantNav />
        </Suspense>

        <main className="mx-auto w-full max-w-3xl flex-1 overflow-y-auto px-4 py-6">
          {children}
        </main>
      </div>
    </MerchantProvider>
  );
}
