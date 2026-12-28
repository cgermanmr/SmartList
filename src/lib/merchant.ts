import type { LatLng } from './geo';
import { draftFromStore, emptyDraft, StoreDraft } from './store-draft';
import type { MerchantPhotos } from './filtro';
import { supabase } from './supabase';

// ── Cuenta de comercio, local y equipo (spec 44) ─────────────
// El comercio vive en la base (merchant_stores y merchant_members), no en el teléfono: un comercio con varios
// empleados necesita una sola verdad compartida. Un comercio a la vez por usuario, como dueño o como empleado.

export type MerchantStatus = 'solicitado' | 'rechazado' | 'activo' | 'suspendido' | 'baja';
export type MerchantRole = 'owner' | 'employee';
export type Rubro = 'almacen' | 'autoservicio' | 'verduleria' | 'carniceria'
  | 'fiambreria' | 'panaderia' | 'dietetica' | 'otro';

export const RUBROS: readonly { value: Rubro; label: string }[] = [
  { value: 'almacen', label: 'Almacén' },
  { value: 'autoservicio', label: 'Autoservicio' },
  { value: 'verduleria', label: 'Verdulería' },
  { value: 'carniceria', label: 'Carnicería' },
  { value: 'fiambreria', label: 'Fiambrería' },
  { value: 'panaderia', label: 'Panadería' },
  { value: 'dietetica', label: 'Dietética' },
  { value: 'otro', label: 'Otro' },
];

export const MAX_MERCHANT_MEMBERS = 10;
export const MERCHANT_CONTACT = 'elchanguito.app@gmail.com';
const NAME_MAX = 60;
const ADDRESS_MAX = 120;
const BARRIO_MAX = 60;
const NICKNAME_MAX = 30;

/** Lo que se edita del local */
export interface MerchantStoreData {
  name: string;
  rubro: Rubro;
  address: string;
  barrio?: string;
  lat: number;
  lng: number;
  phone: string;       // solo dígitos
  cuit?: string;       // 11 dígitos
}

export interface MerchantMember {
  userId: string;
  nickname: string;
  role: MerchantRole;
  joinedAt: string;
  isMe: boolean;
  /** Puede subir fotos (spec 45). null: de otro integrante, que un empleado no ve */
  canUploadPhotos: boolean | null;
  /** Desde cuándo está suspendido por 3 fotos rechazadas seguidas */
  photoSuspendedAt: string | null;
}

export interface MyMerchantStore extends Omit<MerchantStoreData, 'phone' | 'cuit'> {
  id: string;
  status: MerchantStatus;
  statusReason?: string;
  requestedAt: string;
  statusChangedAt: string;
  myRole: MerchantRole;
  members: MerchantMember[];
  phone?: string;       // solo el dueño
  cuit?: string;        // solo el dueño
  inviteCode?: string;  // solo el dueño y en activo
  photosToReview?: number;  // solo el dueño: dudosas y pendientes (spec 45)
}

// ── Funciones puras ──────────────────────────────────────────

export function rubroLabel(rubro: Rubro): string {
  return RUBROS.find(r => r.value === rubro)?.label ?? 'Otro';
}

/** Solo los dígitos: sin espacios, guiones, paréntesis ni + */
export function normalizePhone(text: string): string {
  return text.replace(/\D/g, '');
}

export function validPhone(text: string): boolean {
  return /^\d{8,15}$/.test(normalizePhone(text));
}

/** 11 dígitos (con o sin guiones) y dígito verificador válido (pesos 5, 4, 3, 2, 7, 6, 5, 4, 3, 2; módulo 11) */
export function isValidCuit(text: string): boolean {
  const cuit = normalizePhone(text);
  if (!/^\d{11}$/.test(cuit) || /[^\d\s-]/.test(text.trim())) return false;
  const weights = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2];
  const sum = weights.reduce((total, weight, i) => total + Number(cuit[i]) * weight, 0);
  const check = (11 - (sum % 11)) % 11;
  return check < 10 && check === Number(cuit[10]);
}

/** 20123456786 → 20-12345678-6 */
export function formatCuit(cuit: string): string {
  return cuit.length === 11 ? `${cuit.slice(0, 2)}-${cuit.slice(2, 10)}-${cuit.slice(10)}` : cuit;
}

function lengthBetween(text: string, max: number): boolean {
  const length = text.trim().length;
  return length >= 1 && length <= max;
}

export function validMerchantNickname(text: string): boolean {
  return lengthBetween(text, NICKNAME_MAX);
}

/** Coordenadas dentro de la Argentina continental, como las sucursales del SEPA */
export function validStorePoint(point: LatLng | null | undefined): point is LatLng {
  return !!point && point.lat >= -56 && point.lat <= -21 && point.lng >= -74 && point.lng <= -53;
}

// ── Formulario del local ─────────────────────────────────────

/** Nombre, dirección, barrio y punto con el borrador de la spec 35; el resto, aparte */
export interface MerchantForm {
  draft: StoreDraft;
  rubro: Rubro | '';
  phone: string;
  cuit: string;
}

export type MerchantField = 'name' | 'rubro' | 'address' | 'barrio' | 'point' | 'phone' | 'cuit';
export type MerchantErrors = Partial<Record<MerchantField, string>>;

export function emptyMerchantForm(): MerchantForm {
  return { draft: emptyDraft(), rubro: '', phone: '', cuit: '' };
}

/** Para editar: los datos guardados, con el punto como marcado en el mapa */
export function merchantFormFrom(store: MyMerchantStore): MerchantForm {
  return {
    draft: draftFromStore({ name: store.name, address: store.address, barrio: store.barrio, lat: store.lat, lng: store.lng }),
    rubro: store.rubro,
    phone: store.phone ?? '',
    cuit: store.cuit ? formatCuit(store.cuit) : '',
  };
}

/** Errores por campo; vacío si se puede enviar */
export function validateMerchantForm(form: MerchantForm): MerchantErrors {
  const errors: MerchantErrors = {};
  const { draft } = form;
  if (!draft.name.trim()) errors.name = 'Escribí el nombre del comercio';
  else if (draft.name.trim().length > NAME_MAX) errors.name = `El nombre no puede pasar de ${NAME_MAX} caracteres`;
  if (!form.rubro) errors.rubro = 'Elegí el rubro';
  if (!draft.address.trim()) errors.address = 'Escribí la dirección';
  else if (draft.address.trim().length > ADDRESS_MAX) {
    errors.address = `La dirección no puede pasar de ${ADDRESS_MAX} caracteres`;
  }
  if (draft.barrio.trim().length > BARRIO_MAX) errors.barrio = `El barrio no puede pasar de ${BARRIO_MAX} caracteres`;
  if (!validStorePoint(draft.point)) errors.point = 'Marcá el punto en el mapa';
  if (!validPhone(form.phone)) errors.phone = 'El teléfono tiene que tener entre 8 y 15 números';
  if (form.cuit.trim() && !isValidCuit(form.cuit)) errors.cuit = 'El CUIT no es válido';
  return errors;
}

/**
 * El nombre como lo revisa el filtro y lo guarda la base (spec 45): sin espacios en los extremos y con los de adentro
 * juntos. La base exige que este mismo texto haya pasado por el filtro
 */
export function normalizeStoreName(name: string): string {
  return name.replace(/\s+/g, ' ').trim();
}

/** Los datos para la base; solo con un formulario sin errores */
export function merchantDataFromForm(form: MerchantForm): MerchantStoreData {
  const { draft } = form;
  const barrio = draft.barrio.trim();
  const cuit = normalizePhone(form.cuit);
  return {
    name: normalizeStoreName(draft.name),
    rubro: form.rubro as Rubro,
    address: draft.address.trim(),
    ...(barrio ? { barrio } : {}),
    lat: draft.point?.lat ?? 0,
    lng: draft.point?.lng ?? 0,
    phone: normalizePhone(form.phone),
    ...(cuit ? { cuit } : {}),
  };
}

// ── Estado ───────────────────────────────────────────────────

/** Qué se puede hacer en cada estado (la base lo vuelve a verificar) */
export function canEditStore(status: MerchantStatus): boolean {
  return status !== 'baja';
}

export function canInvite(status: MerchantStatus): boolean {
  return status === 'activo';
}

/** Tono del estado para la etiqueta: siempre va con su texto */
export type StatusTone = 'green' | 'amber' | 'red' | 'gray';

export function statusTone(status: MerchantStatus): StatusTone {
  switch (status) {
    case 'activo':
      return 'green';
    case 'solicitado':
      return 'amber';
    case 'rechazado':
    case 'suspendido':
      return 'red';
    case 'baja':
      return 'gray';
  }
}

export function statusLabel(status: MerchantStatus): string {
  switch (status) {
    case 'solicitado':
      return 'En revisión';
    case 'rechazado':
      return 'Rechazado';
    case 'activo':
      return 'Activo';
    case 'suspendido':
      return 'Suspendido';
    case 'baja':
      return 'Dado de baja';
  }
}

/** Título y explicación del estado para el equipo; el teléfono solo lo tiene el dueño */
export function statusText(store: Pick<MyMerchantStore, 'status' | 'statusReason' | 'phone'>):
  { title: string; detail: string } {
  const reason = store.statusReason ?? '';
  switch (store.status) {
    case 'solicitado':
      return {
        title: 'Tu solicitud está en revisión',
        detail: store.phone
          ? `Te vamos a contactar al ${store.phone} para confirmar los datos.`
          : 'El dueño del comercio va a recibir la respuesta.',
      };
    case 'rechazado':
      return { title: 'Tu solicitud no fue aprobada', detail: reason };
    case 'activo':
      return { title: 'Tu comercio está activo', detail: '' };
    case 'suspendido':
      return { title: 'El comercio está suspendido', detail: reason };
    case 'baja':
      return {
        title: 'El comercio está dado de baja',
        detail: `${reason ? `${reason}. ` : ''}Para reactivarlo o darlo de baja definitiva, escribinos a ${MERCHANT_CONTACT}.`,
      };
  }
}

export function merchantInviteUrl(origin: string, code: string): string {
  return `${origin}/comercio/unirse?c=${encodeURIComponent(code)}`;
}

/** Link a WhatsApp con 10 dígitos (código de área sin 0 + número sin 15): +54 9 …; si no, null */
export function whatsappLink(phone: string): string | null {
  const digits = normalizePhone(phone);
  return digits.length === 10 ? `https://wa.me/549${digits}` : null;
}

export function osmLink(lat: number, lng: number): string {
  return `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=18/${lat}/${lng}`;
}

/** Un error de la base (raise exception: código P0001) trae su mensaje en español; cualquier otro, de conexión */
export function merchantErrorMessage(error: { code?: string; message?: string }): string {
  return error.code === 'P0001' && error.message ? error.message : 'No se pudo guardar. Revisá la conexión.';
}

// ── Llamadas a la base ───────────────────────────────────────
// Todas con .retry(false): sin conexión el error sale enseguida. El Error que lanzan ya trae el mensaje para mostrar.

function client() {
  if (!supabase) throw new Error('Supabase no está configurado');
  return supabase;
}

export async function merchantCall<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await client().rpc(fn, args).retry(false);
  if (error) throw new Error(merchantErrorMessage(error));
  return data as T;
}

function dataArgs(data: MerchantStoreData): Record<string, unknown> {
  return {
    p_name: data.name, p_rubro: data.rubro, p_address: data.address, p_barrio: data.barrio ?? null,
    p_lat: data.lat, p_lng: data.lng, p_phone: data.phone, p_cuit: data.cuit ?? null,
  };
}

/** El comercio propio con su equipo, o null sin comercio */
export async function fetchMyMerchantStore(): Promise<MyMerchantStore | null> {
  const store = await merchantCall<MyMerchantStore | null>('my_merchant_store');
  return store && withoutNulls(store);
}

/** La base manda null en lo que falta: en la app, ausente */
function withoutNulls(store: MyMerchantStore): MyMerchantStore {
  return Object.fromEntries(Object.entries(store).filter(([, value]) => value !== null)) as unknown as MyMerchantStore;
}

export async function requestMerchantStore(data: MerchantStoreData, nickname: string): Promise<void> {
  await merchantCall('request_merchant_store', { ...dataArgs(data), p_nickname: nickname.trim() });
}

export async function updateMerchantStore(data: MerchantStoreData): Promise<void> {
  await merchantCall('update_merchant_store', dataArgs(data));
}

export async function resendMerchantRequest(): Promise<void> {
  await merchantCall('resend_merchant_request');
}

export async function cancelMerchantRequest(): Promise<void> {
  await merchantCall('cancel_merchant_request');
}

export async function deactivateMerchantStore(): Promise<void> {
  await merchantCall('deactivate_merchant_store');
}

export interface MerchantInvitePreview {
  name: string;
  rubro: Rubro;
  barrio: string | null;
  members: number;
}

/** De un comercio activo; null si el código no existe o cambió. También sin sesión */
export async function previewMerchantInvite(code: string): Promise<MerchantInvitePreview | null> {
  const rows = await merchantCall<MerchantInvitePreview[]>('merchant_invite_preview', { p_code: code });
  return rows?.[0] ?? null;
}

export async function joinMerchantStore(code: string, nickname: string): Promise<void> {
  await merchantCall('join_merchant_store', { p_code: code, p_nickname: nickname.trim() });
}

/** Código nuevo: el link anterior deja de servir */
export function regenerateMerchantInvite(): Promise<string> {
  return merchantCall<string>('regenerate_merchant_invite');
}

export async function removeMerchantMember(userId: string): Promise<void> {
  await merchantCall('remove_merchant_member', { p_user_id: userId });
}

export async function leaveMerchantStore(): Promise<void> {
  await merchantCall('leave_merchant_store');
}

export async function setMerchantNickname(nickname: string): Promise<void> {
  await merchantCall('set_merchant_nickname', { p_nickname: nickname.trim() });
}

// ── Fotos (spec 45) ──────────────────────────────────────────

/** El dueño da o saca el permiso de subir fotos a un empleado; darlo también levanta la suspensión */
export async function setMemberPhotoUpload(userId: string, allowed: boolean): Promise<void> {
  await merchantCall('set_member_photo_upload', { p_user_id: userId, p_allowed: allowed });
}

/** Las fotos del comercio, solo para el dueño (un empleado recibe "Las fotos las revisa el dueño del comercio.") */
export async function myMerchantPhotos(): Promise<MerchantPhotos> {
  return merchantCall<MerchantPhotos>('my_merchant_photos');
}
