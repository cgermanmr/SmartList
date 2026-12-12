import type { Metadata } from 'next';
import Link from 'next/link';
import EnvBadge from '@/components/EnvBadge';
import Logo from '@/components/Logo';
import { APP_ENV, pageTitle } from '@/lib/app-env';

// ── Administración (spec 44) ─────
// Layout propio y simple: no se instala ni tiene manifest. La página se ve solo con rol admin y cada acción la vuelve a
// verificar la base.

export const metadata: Metadata = {
  title: { absolute: pageTitle('Administración', APP_ENV) },
  robots: { index: false, follow: false },
};

export default function AdminLayout({ children }: LayoutProps<'/admin'>) {
  return (
    <div className="flex h-dvh flex-col bg-gray-50">
      <header className="bg-gray-900 pt-[env(safe-area-inset-top)] text-white">
        <div className="mx-auto flex h-13 max-w-4xl items-center justify-between gap-3 px-4">
          <p className="flex min-w-0 items-center gap-2 font-display text-lg font-semibold">
            <Logo className="h-6 w-6 shrink-0 text-accent-400" />
            <span className="truncate">Administración</span>
            <EnvBadge />
          </p>
          <Link href="/"
            className="flex min-h-11 shrink-0 items-center rounded-xl px-2 text-sm font-semibold hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white">
            Ir a El Changuito
          </Link>
        </div>
      </header>
      <main className="mx-auto w-full max-w-4xl flex-1 overflow-y-auto px-4 py-6">{children}</main>
    </div>
  );
}
