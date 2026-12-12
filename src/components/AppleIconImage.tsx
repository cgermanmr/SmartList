import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ImageResponse } from 'next/og';
import Logo from '@/components/Logo';
import { APP_ENV, envLabel } from '@/lib/app-env';

// Ícono de inicio del iPhone, que no usa los SVG (spec 32). Se genera en el build, cuadrado y opaco: las esquinas las
// redondea el sistema. Es el mismo dibujo de public/icon*.svg, con las medidas de 192 px llevadas a 180.
// Lo usan app/apple-icon.tsx (El Changuito) y app/comercio/apple-icon.tsx (Changuito Comercios, spec 44).

export const APPLE_ICON_SIZE = { width: 180, height: 180 };

// primary-700, accent-400 y gray-900: acá no llegan las variables de globals.css
export const PRIMARY = '#5b2a86';
export const ACCENT = '#ffd23f';
export const INK = '#1f1630';

interface Colors {
  /** Fondo y changuito en producción */
  background: string;
  color: string;
  /** Franja de DEV o LOCAL; en esos entornos el fondo es siempre amarillo y el changuito violeta */
  band: string;
}

const rubikSemiBold = readFile(join(process.cwd(), 'src/assets/Rubik-SemiBold.ttf'));

export async function appleIcon({ background, color, band }: Colors): Promise<ImageResponse> {
  const label = envLabel(APP_ENV);
  return new ImageResponse(
    (
      <div
        style={{
          position: 'relative',
          width: '100%',
          height: '100%',
          display: 'flex',
          background: label ? ACCENT : background,
          color: label ? PRIMARY : color,
          fontFamily: 'Rubik',
        }}>
        {label ? (
          <>
            <div style={{ position: 'absolute', left: 36, top: 7, display: 'flex' }}>
              <Logo size={112} />
            </div>
            <div
              style={{
                position: 'absolute',
                left: 0,
                bottom: 0,
                width: '100%',
                height: 51,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                background: band,
                color: ACCENT,
                fontSize: 40,
                lineHeight: 1,
                letterSpacing: '0.05em',
              }}>
              {label}
            </div>
          </>
        ) : (
          <div style={{ position: 'absolute', left: 31, top: 34, display: 'flex' }}>
            <Logo size={118} />
          </div>
        )}
      </div>
    ),
    { ...APPLE_ICON_SIZE, fonts: [{ name: 'Rubik', data: await rubikSemiBold, style: 'normal', weight: 600 }] },
  );
}
