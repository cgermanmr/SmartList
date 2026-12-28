import { FunctionsHttpError } from '@supabase/supabase-js';
import type { StatusTone } from './merchant';
import { supabase } from './supabase';

// ── Filtro automático de fotos y textos (spec 45) ────────────
// La Edge Function `filtro` revisa cada foto y cada nombre con dos capas (OpenAI omni-moderation y Claude Haiku 5.5)
// y guarda el resultado. Acá: los tipos, los textos que ve el comercio y las llamadas con supabase.functions.invoke.
// La lógica de las capas está en supabase/functions/_shared/filtro-reglas.ts.

export type PhotoStatus = 'pendiente' | 'aprobada' | 'dudosa' | 'rechazada' | 'retirada';
export type RejectReason = 'no_es_el_producto' | 'contenido_no_permitido' | 'mala_calidad';
export type TextVerdict = 'aprobado' | 'rechazado' | 'sin_revisar';
export type TextKind = 'nombre_comercio';
export type FilterMode = 'comercio' | 'prueba';
export type PhotoAction = 'aprobar' | 'rechazar' | 'retirar';

export interface PhotoContext {
  name: string;
  brand?: string;
  presentation?: string;
  ean?: string;          // GTIN-13
}

export const REJECT_REASONS: readonly { value: RejectReason; label: string }[] = [
  { value: 'no_es_el_producto', label: 'No parece el producto' },
  { value: 'contenido_no_permitido', label: 'Contenido no permitido' },
  { value: 'mala_calidad', label: 'La foto no se ve bien' },
];

export const MAX_PHOTOS_PER_DAY = 50;
export const MAX_REJECTIONS_IN_ROW = 3;

/** Resultado de cada capa, como lo devuelve la función en modo prueba */
export type Layer1Result =
  | { ok: true; flagged: boolean; categories: string[] }
  | { ok: false; error: string };

export type PhotoLayer2Result =
  | { ok: true; veredicto: 'aprobada' | 'dudosa' | 'rechazada'; motivo?: RejectReason; detalle: string }
  | { ok: false; error: string };

export type TextLayer2Result =
  | { ok: true; veredicto: 'aprobado' | 'rechazado'; detalle: string }
  | { ok: false; error: string };

/** capa2 null: no se llamó porque la capa 1 marcó la foto o el texto */
export interface FilterDetail<L2> {
  capa1: Layer1Result;
  capa2: L2 | null;
  ms: { capa1: number; capa2: number | null };
}

export interface PhotoFilterResponse {
  id?: string;                 // solo en modo comercio
  status: PhotoStatus;
  reason?: RejectReason | null;
  result?: FilterDetail<PhotoLayer2Result>;   // solo en modo prueba
}

export interface TextFilterResponse {
  verdict: TextVerdict;
  result?: FilterDetail<TextLayer2Result>;    // solo en modo prueba
}

/** Una foto de un comercio, como la devuelven my_merchant_photos y admin_recent_photos */
export interface MerchantPhoto {
  id: string;
  storeId: string;
  name: string;
  brand: string | null;
  presentation: string | null;
  ean: string | null;
  status: PhotoStatus;
  reason: RejectReason | null;
  /** Lo que dijo Claude; null si no respondió */
  detail: string | null;
  /** null: el autor ya no está en el comercio */
  authorNickname: string | null;
  authorIsMe: boolean;
  createdAt: string;
  decidedAt: string | null;
  decidedAs: 'filtro' | 'owner' | 'admin' | null;
  storeName?: string;    // solo en admin_recent_photos
}

export interface MerchantPhotos {
  toReview: MerchantPhoto[];
  published: MerchantPhoto[];
  withdrawn: MerchantPhoto[];
}

export const PENDING_PHOTOS_BUCKET = 'fotos-comercios-pendientes';
export const PUBLIC_PHOTOS_BUCKET = 'fotos-comercios';

/** El mismo camino en los dos buckets */
export function merchantPhotoPath(photo: Pick<MerchantPhoto, 'storeId' | 'id'>): string {
  return `${photo.storeId}/${photo.id}.jpg`;
}

// ── Textos ───────────────────────────────────────────────────

/** "Yerba Playadito · Playadito · 1 kg": el nombre y lo que haya de marca y presentación */
export function photoContextLine(photo: Pick<MerchantPhoto, 'name' | 'brand' | 'presentation'>): string {
  return [photo.name, photo.brand, photo.presentation].filter(Boolean).join(' · ');
}

/** "Vos" si la subió quien mira, "Ex integrante" si ya no está */
export function photoAuthorLabel(photo: Pick<MerchantPhoto, 'authorIsMe' | 'authorNickname'>): string {
  if (photo.authorIsMe) return 'Vos';
  return photo.authorNickname ?? 'Ex integrante';
}

/** Quién aprobó o retiró la foto, según quién mira: el dueño (Fotos) o el admin de El Changuito */
export function photoDeciderLabel(photo: Pick<MerchantPhoto, 'decidedAs'>, viewer: 'owner' | 'admin'): string | null {
  switch (photo.decidedAs) {
    case 'filtro':
      return 'El filtro';
    case 'owner':
      return viewer === 'owner' ? 'Vos' : 'El dueño';
    case 'admin':
      return viewer === 'admin' ? 'Vos' : 'El Changuito';
    case null:
      return null;
  }
}

/** "1 foto por revisar", "3 fotos por revisar" */
export function photosToReviewLabel(count: number): string {
  return count === 1 ? '1 foto por revisar' : `${count} fotos por revisar`;
}

/** "1 integrante con la subida de fotos suspendida" */
export function suspendedMembersLabel(count: number): string {
  return count === 1
    ? '1 integrante con la subida de fotos suspendida'
    : `${count} integrantes con la subida de fotos suspendida`;
}

export function reasonLabel(reason: RejectReason): string {
  return REJECT_REASONS.find(r => r.value === reason)?.label ?? reason;
}

export function photoStatusLabel(status: PhotoStatus): string {
  switch (status) {
    case 'aprobada':
      return 'Aprobada';
    case 'dudosa':
      return 'Dudosa';
    case 'pendiente':
      return 'Pendiente';
    case 'rechazada':
      return 'Rechazada';
    case 'retirada':
      return 'Retirada';
  }
}

/** Aprobada verde, dudosa y pendiente ámbar, rechazada y retirada rojo */
export function photoStatusTone(status: PhotoStatus): StatusTone {
  switch (status) {
    case 'aprobada':
      return 'green';
    case 'dudosa':
    case 'pendiente':
      return 'amber';
    case 'rechazada':
    case 'retirada':
      return 'red';
  }
}

export function textVerdictLabel(verdict: TextVerdict): string {
  switch (verdict) {
    case 'aprobado':
      return 'Aprobado';
    case 'rechazado':
      return 'Rechazado';
    case 'sin_revisar':
      return 'Sin revisar';
  }
}

export function textVerdictTone(verdict: TextVerdict): StatusTone {
  switch (verdict) {
    case 'aprobado':
      return 'green';
    case 'rechazado':
      return 'red';
    case 'sin_revisar':
      return 'amber';
  }
}

/** Milisegundos como "0,4 s" */
export function formatSeconds(ms: number): string {
  return `${(ms / 1000).toLocaleString('es-AR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} s`;
}

// ── Llamadas a la función ────────────────────────────────────

export const OFFLINE_SAVE = 'No se pudo guardar. Revisá la conexión.';
export const OFFLINE_TEXT_CHECK = 'No se pudo revisar el nombre. Revisá la conexión.';

/** La función responde { error: '<texto en español>' }; sin respuesta (sin conexión), el texto de `offline` */
async function filterErrorMessage(error: unknown, offline: string): Promise<string> {
  if (error instanceof FunctionsHttpError) {
    const body = await (error.context as Response).json().catch(() => null) as { error?: unknown } | null;
    if (typeof body?.error === 'string') return body.error;
    return 'Algo falló. Probá de nuevo.';
  }
  return offline;
}

async function invoke<T>(route: string, body: FormData | Record<string, unknown>, offline: string): Promise<T> {
  if (!supabase) throw new Error('Supabase no está configurado');
  const { data, error } = await supabase.functions.invoke<T>(`filtro/${route}`, { body });
  if (error) throw new Error(await filterErrorMessage(error, offline));
  return data as T;
}

/** Revisa una foto ya comprimida (compressPhoto). En modo comercio la guarda; en modo prueba (admin) solo la revisa */
export function filterPhoto(file: Blob, context: PhotoContext, mode: FilterMode): Promise<PhotoFilterResponse> {
  const form = new FormData();
  form.append('file', file, 'foto.jpg');
  form.append('name', context.name);
  if (context.brand) form.append('brand', context.brand);
  if (context.presentation) form.append('presentation', context.presentation);
  if (context.ean) form.append('ean', context.ean);
  form.append('mode', mode);
  return invoke<PhotoFilterResponse>('foto', form, OFFLINE_SAVE);
}

/** Revisa un texto. En modo comercio queda anotado (lo exige la base al guardar el nombre) */
export function filterText(kind: TextKind, text: string, mode: FilterMode): Promise<TextFilterResponse> {
  return invoke<TextFilterResponse>('texto', { kind, text, mode }, OFFLINE_TEXT_CHECK);
}

/** El dueño aprueba o rechaza una dudosa o pendiente, o retira una publicada; el admin solo retira */
export async function decidePhoto(photoId: string, action: PhotoAction, reason?: RejectReason): Promise<PhotoStatus> {
  const { status } = await invoke<{ status: PhotoStatus }>('decidir', { photoId, action, reason }, OFFLINE_SAVE);
  return status;
}

// ── Archivos ─────────────────────────────────────────────────

/** URL pública de una foto aprobada (bucket público, con caché de una hora) */
export function publicPhotoUrl(photo: Pick<MerchantPhoto, 'storeId' | 'id'>): string | undefined {
  return supabase?.storage.from(PUBLIC_PHOTOS_BUCKET).getPublicUrl(merchantPhotoPath(photo)).data.publicUrl;
}

/** URLs firmadas (una hora) de las fotos por revisar; solo el dueño del comercio puede pedirlas. Sin URL, sin foto */
export async function pendingPhotoUrls(photos: Pick<MerchantPhoto, 'storeId' | 'id'>[]): Promise<Record<string, string>> {
  if (!supabase || photos.length === 0) return {};
  const { data, error } = await supabase.storage.from(PENDING_PHOTOS_BUCKET)
    .createSignedUrls(photos.map(merchantPhotoPath), 3600);
  if (error || !data) return {};
  const urls: Record<string, string> = {};
  photos.forEach((photo, i) => {
    const url = data[i]?.signedUrl;
    if (url) urls[photo.id] = url;
  });
  return urls;
}
