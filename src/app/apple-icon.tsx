import { ACCENT, appleIcon, PRIMARY } from '@/components/AppleIconImage';

// Ícono de inicio del iPhone de El Changuito: changuito amarillo sobre violeta (spec 32)

export const size = { width: 180, height: 180 };
export const contentType = 'image/png';

export default function AppleIcon() {
  return appleIcon({ background: PRIMARY, color: ACCENT, band: PRIMARY });
}
