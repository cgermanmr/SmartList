import { Archive, CircleAlert, CircleCheck, Clock, LucideIcon } from 'lucide-react';
import { MerchantStatus, statusLabel, StatusTone, statusTone } from '@/lib/merchant';

// Estado de un comercio (spec 44): siempre con ícono y texto, nunca solo con color

export const TONE_CLASS: Record<StatusTone, string> = {
  green: 'bg-green-50 text-green-800',
  amber: 'bg-amber-50 text-amber-900',
  red: 'bg-red-50 text-red-800',
  gray: 'bg-gray-100 text-gray-800',
};

export const TONE_ICON: Record<StatusTone, LucideIcon> = {
  green: CircleCheck,
  amber: Clock,
  red: CircleAlert,
  gray: Archive,
};

export default function MerchantStatusBadge({ status }: { status: MerchantStatus }) {
  const tone = statusTone(status);
  const Icon = TONE_ICON[tone];
  return (
    <span className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-sm font-semibold ${TONE_CLASS[tone]}`}>
      <Icon aria-hidden="true" className="size-4" />
      {statusLabel(status)}
    </span>
  );
}
