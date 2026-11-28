import { Star } from 'lucide-react';

// ── Estrella de favorito (spec 37) ─────────────────────────────

interface FavoriteButtonProps {
  /** Nombre del producto para el aria-label (el mismo marcado o no: el estado lo dice aria-pressed) */
  name: string;
  favorite: boolean;
  onToggle: () => void;
  className?: string;
}

/** Botón de solo ícono de 44 × 44 px: contorno gris sin marcar, relleno berenjena marcado. Sin aviso: cambia en el lugar */
export default function FavoriteButton({ name, favorite, onToggle, className = '' }: FavoriteButtonProps) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={favorite}
      aria-label={`Favorito: ${name}`}
      className={`flex size-11 shrink-0 items-center justify-center rounded-xl hover:bg-primary-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-offset-2 motion-safe:transition-transform motion-safe:active:scale-90 ${favorite ? 'text-primary-700' : 'text-gray-500'} ${className}`}>
      <Star aria-hidden="true" className="size-6" fill={favorite ? 'currentColor' : 'none'} strokeWidth={2} />
    </button>
  );
}
