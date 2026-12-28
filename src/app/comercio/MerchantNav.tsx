'use client';

import { House, Images, LucideIcon, Store, Users } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useMerchant } from './MerchantContext';

const LINKS: { href: string; label: string; icon: LucideIcon; ownerOnly?: boolean }[] = [
  { href: '/comercio',        label: 'Inicio', icon: House },
  { href: '/comercio/local',  label: 'Local',  icon: Store },
  { href: '/comercio/equipo', label: 'Equipo', icon: Users },
  { href: '/comercio/fotos',  label: 'Fotos',  icon: Images, ownerOnly: true },   // spec 45: solo el dueño
];

function isActive(href: string, pathname: string | null) {
  if (pathname === null) return false;
  return href === '/comercio' ? pathname === href : pathname === href || pathname.startsWith(href + '/');
}

/**
 * Menú de Changuito Comercios, con las mismas medidas que el de El Changuito: abajo en el celular, arriba desde md.
 * Solo con comercio: sin comercio, el área es el formulario de solicitud
 */
export function MerchantNavLinks({ pathname }: { pathname: string | null }) {
  const { store } = useMerchant();
  if (!store) return null;

  return (
    <nav
      aria-label="Comercio"
      className="order-last z-40 border-t border-gray-200 bg-white pb-[env(safe-area-inset-bottom)] md:order-none md:border-t-0 md:border-b md:pb-0">
      <div className="mx-auto flex max-w-3xl md:gap-2 md:px-4">
        {LINKS.filter(link => !link.ownerOnly || store.myRole === 'owner').map(link => {
          const active = isActive(link.href, pathname);
          const Icon = link.icon;
          return (
            <Link
              key={link.href}
              href={link.href}
              aria-current={active ? 'page' : undefined}
              className={`flex min-h-14 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 px-0.5 text-[11px] font-semibold transition-colors hover:text-primary-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-500 md:min-h-12 md:flex-none md:flex-row md:gap-2 md:px-3 md:text-base ${active ? 'text-primary-700' : 'text-gray-500'}`}>
              <span className={`flex h-7 w-12 items-center justify-center rounded-full md:w-10 ${active ? 'bg-primary-100' : ''}`}>
                <Icon aria-hidden="true" className="h-6 w-6 md:h-5 md:w-5" strokeWidth={active ? 2.4 : 2} />
              </span>
              <span className="max-w-full truncate">{link.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

export default function MerchantNav() {
  return <MerchantNavLinks pathname={usePathname()} />;
}
