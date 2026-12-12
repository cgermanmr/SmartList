import { ACCENT, appleIcon, INK, PRIMARY } from '@/components/AppleIconImage';

// Ícono de inicio del iPhone de Changuito Comercios (spec 44): al revés que El Changuito, changuito violeta sobre
// amarillo; en DEV y LOCAL la franja va en tinta para no confundirse con el de El Changuito

export const size = { width: 180, height: 180 };
export const contentType = 'image/png';

export default function AppleIcon() {
  return appleIcon({ background: ACCENT, color: PRIMARY, band: INK });
}
