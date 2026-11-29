// Formato de números y fechas en es-AR (1.234,56 · 28/10/2026 16:05)

const numberFormats = new Map<string, Intl.NumberFormat>();

/** Número con entre `minDecimals` y `maxDecimals` decimales */
export function formatNumber(value: number, minDecimals = 2, maxDecimals = minDecimals): string {
  const key = `${minDecimals}-${maxDecimals}`;
  let format = numberFormats.get(key);
  if (!format) {
    format = new Intl.NumberFormat('es-AR', { minimumFractionDigits: minDecimals, maximumFractionDigits: maxDecimals });
    numberFormats.set(key, format);
  }
  return format.format(value);
}

/** Importe con 2 decimales, sin el signo $ */
export function formatMoney(value: number): string {
  return formatNumber(value, 2);
}

/** Presentación de un producto: "500 g", "1.000 ml", "1,5 l" */
export function formatSize(size: number, unit: string): string {
  return `${formatNumber(size, 0, 3)} ${unit}`;
}

/** Inicial de un nombre: su primera letra o número, en mayúscula ("¡Yerba!" → "Y"); '' si no tiene ninguno */
export function initialOf(name: string): string {
  return name.match(/[\p{L}\p{N}]/u)?.[0].toLocaleUpperCase('es-AR') ?? '';
}

/** Variación porcentual con signo y 1 decimal: "+5,3%" */
export function formatPctChange(current: number, previous: number): string {
  const pct = ((current - previous) / previous) * 100;
  return `${pct > 0 ? '+' : ''}${formatNumber(pct, 1)}%`;
}

const dateTimeFormat = new Intl.DateTimeFormat('es-AR', {
  day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false,
});

const shortDateTimeFormat = new Intl.DateTimeFormat('es-AR', {
  day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false,
});

const dayMonthFormat = new Intl.DateTimeFormat('es-AR', { day: '2-digit', month: '2-digit' });

const dateFormat = new Intl.DateTimeFormat('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric' });

/** dd/MM/yyyy HH:mm */
export function formatDateTime(date: Date | string): string {
  return dateTimeFormat.format(new Date(date)).replace(',', '');
}

/** Tiempo desde una fecha ISO: "recién", "hace 5 min", "hace 3 h" o, con un día o más, "el dd/MM/yyyy HH:mm" */
export function formatTimeAgo(iso: string, now: Date): string {
  const minutes = Math.floor((now.getTime() - Date.parse(iso)) / 60_000);
  if (minutes < 1) return 'recién';
  if (minutes < 60) return `hace ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `hace ${hours} h`;
  return `el ${formatDateTime(iso)}`;
}

/** dd/MM/yy HH:mm */
export function formatShortDateTime(date: Date | string): string {
  return shortDateTimeFormat.format(new Date(date)).replace(',', '');
}

/** dd/MM/yyyy */
export function formatDate(date: Date | string): string {
  return dateFormat.format(new Date(date));
}

const timeFormat = new Intl.DateTimeFormat('es-AR', { hour: '2-digit', minute: '2-digit', hour12: false });

/** HH:mm (spec 41) */
export function formatTime(date: Date | string): string {
  return timeFormat.format(new Date(date));
}

/** dd/MM */
export function formatDayMonth(date: Date | string): string {
  return dayMonthFormat.format(new Date(date));
}

/** Porcentaje sin signo con hasta 1 decimal: "9,9 %", "8 %" */
export function formatPct(value: number): string {
  return `${formatNumber(value, 0, 1)} %`;
}

/** dd/MM/yyyy de una fecha 'YYYY-MM-DD' (sin pasar por Date: a medianoche UTC sería el día anterior en Argentina) */
export function formatIsoDate(iso: string): string {
  const [year, month, day] = iso.slice(0, 10).split('-');
  return `${day}/${month}/${year}`;
}

// ── Meses ('YYYY-MM') ─────────────────────────────────────
// Nombres propios en lugar de Intl: el nombre corto de Intl cambia según la versión de ICU ('sept', 'sep.')

export const MONTH_NAMES = [
  'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
  'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre',
];

function monthIndex(month: string): number {
  return Number(month.slice(5, 7)) - 1;
}

/** Nombre del mes en minúscula: '2026-10' → 'octubre' */
export function monthName(month: string): string {
  return MONTH_NAMES[monthIndex(month)] ?? month;
}

/** Mes y año: '2026-11' → 'Noviembre 2026' */
export function formatMonth(month: string): string {
  const name = monthName(month);
  return `${name.charAt(0).toUpperCase()}${name.slice(1)} ${month.slice(0, 4)}`;
}

/** Nombre corto del mes: '2026-09' → 'sep' */
export function shortMonth(month: string): string {
  return monthName(month).slice(0, 3);
}
