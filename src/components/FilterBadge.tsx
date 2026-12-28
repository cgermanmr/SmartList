import { photoStatusLabel, photoStatusTone, PhotoStatus, textVerdictLabel, textVerdictTone, TextVerdict } from '@/lib/filtro';
import { TONE_CLASS, TONE_ICON } from './MerchantStatusBadge';

// Veredicto del filtro (spec 45): con ícono y texto, nunca solo con color

export default function FilterBadge(props: { status: PhotoStatus } | { verdict: TextVerdict }) {
  const tone = 'status' in props ? photoStatusTone(props.status) : textVerdictTone(props.verdict);
  const label = 'status' in props ? photoStatusLabel(props.status) : textVerdictLabel(props.verdict);
  const Icon = TONE_ICON[tone];
  return (
    <span className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-sm font-semibold ${TONE_CLASS[tone]}`}>
      <Icon aria-hidden="true" className="size-4" />
      {label}
    </span>
  );
}
