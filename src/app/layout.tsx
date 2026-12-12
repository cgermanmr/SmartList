import type { Metadata, Viewport } from 'next';
import { Nunito_Sans, Rubik } from 'next/font/google';
import { APP_ENV, iconPath, pageTitle } from '@/lib/app-env';
import { APP_DESCRIPTION, APP_URL } from '@/lib/share';
import './globals.css';

// Fuentes servidas desde el propio dominio: Rubik para títulos y precios, Nunito Sans para el texto
const rubik = Rubik({ subsets: ['latin'], display: 'swap', variable: '--font-rubik' });
const nunitoSans = Nunito_Sans({ subsets: ['latin'], display: 'swap', variable: '--font-nunito-sans' });

export const metadata: Metadata = {
  // Las imágenes de la vista previa (opengraph-image) se publican con la dirección de producción
  metadataBase: new URL(APP_URL),
  // La vista previa del link (openGraph) es la de producción en todos los entornos (spec 32)
  title: { default: pageTitle('El Changuito', APP_ENV), template: pageTitle('%s', APP_ENV) },
  description: APP_DESCRIPTION,
  // Sin `url` ni canonical: un link a otra página (por ejemplo, una invitación a un grupo) conserva su dirección
  openGraph: {
    type: 'website',
    locale: 'es_AR',
    siteName: 'El Changuito',
    title: 'El Changuito',
    description: APP_DESCRIPTION,
  },
  icons: {
    icon: iconPath(APP_ENV),
    // Lo genera apple-icon.tsx; con `icons` definido acá, Next no agrega solo el link
    apple: { url: '/apple-icon', sizes: '180x180', type: 'image/png' },
  },
};

export const viewport: Viewport = {
  themeColor: '#5b2a86',
  // La app llega hasta los bordes: el header y la barra inferior suman el área segura (notch y barra de gestos)
  viewportFit: 'cover',
};

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="es" className={`${rubik.variable} ${nunitoSans.variable}`}>
      <body>
        {children}
      </body>
    </html>
  );
}
