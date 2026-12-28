import { MAX_REJECTIONS_IN_ROW, type MerchantPhoto } from './filtro';
import { merchantCall, MerchantRole, MerchantStatus, Rubro } from './merchant';

// ── Administración de comercios (spec 44) ────────────────────
// Rol admin en app_metadata (lo pone el dueño de la base por SQL). La app lo usa solo para mostrar /admin y su link:
// cada función admin_* lo vuelve a verificar en la base con is_admin().

/** El rol viaja en el JWT: después de ponerlo por SQL hay que cerrar sesión y volver a entrar */
export function isAdminUser(user: { app_metadata?: Record<string, unknown> } | null | undefined): boolean {
  return user?.app_metadata?.role === 'admin';
}

export interface AdminMember {
  userId: string;
  nickname: string;
  role: MerchantRole;
  joinedAt: string;
}

export interface AdminStore {
  id: string;
  name: string;
  rubro: Rubro;
  address: string;
  barrio: string | null;
  lat: number;
  lng: number;
  phone: string;
  cuit: string | null;
  version: string;       // versión de los datos: Aprobar la manda y la base rechaza si cambiaron
  status: MerchantStatus;
  statusReason: string | null;
  requestedAt: string;
  approvedAt: string | null;
  statusChangedAt: string;
  /** null: sin dueño (borró su cuenta) */
  ownerEmail: string | null;
  members: AdminMember[];
  pendingChanges: number;
  /** Veredicto del filtro sobre el nombre (spec 45); null en los comercios de antes */
  nameCheck: 'aprobado' | 'sin_revisar' | null;
  /** Fotos rechazadas seguidas del dueño; null sin dueño */
  ownerPhotoRejections: number | null;
}

export type ChangeData = Partial<Record<'name' | 'rubro' | 'address' | 'barrio' | 'lat' | 'lng' | 'phone' | 'cuit', string | number | null>>;

export interface AdminChange {
  id: string;
  storeId: string;
  storeName: string;
  changedByEmail: string | null;
  changedAt: string;
  before: ChangeData;
  after: ChangeData;
}

// ── Funciones puras ──────────────────────────────────────────

const FIELD_LABELS: Record<keyof ChangeData, string> = {
  name: 'Nombre', rubro: 'Rubro', address: 'Dirección', barrio: 'Barrio', lat: 'Latitud', lng: 'Longitud',
  phone: 'Teléfono', cuit: 'CUIT',
};

/** Los datos que cambiaron, en el orden del formulario */
export function changedFields(change: Pick<AdminChange, 'before' | 'after'>):
  { field: keyof ChangeData; label: string; before: string; after: string }[] {
  const show = (value: string | number | null | undefined) => (value === null || value === undefined || value === '' ? '—' : String(value));
  return (Object.keys(FIELD_LABELS) as (keyof ChangeData)[])
    .filter(field => show(change.before[field]) !== show(change.after[field]))
    .map(field => ({ field, label: FIELD_LABELS[field], before: show(change.before[field]), after: show(change.after[field]) }));
}

export interface AdminSections {
  requests: AdminStore[];
  stores: AdminStore[];
}

/** Solicitudes (la más vieja primero) y el resto por nombre */
export function adminSections(stores: AdminStore[]): AdminSections {
  const byDate = (a: AdminStore, b: AdminStore) => a.requestedAt.localeCompare(b.requestedAt);
  return {
    requests: stores.filter(s => s.status === 'solicitado').sort(byDate),
    stores: stores.filter(s => s.status !== 'solicitado').sort((a, b) => a.name.localeCompare(b.name, 'es')),
  };
}

/** Acciones de cada estado en la lista de comercios */
export type AdminAction = 'approve' | 'reject' | 'suspend' | 'reactivate' | 'assign' | 'delete';

export function adminActions(store: Pick<AdminStore, 'status' | 'ownerEmail' | 'members'>): AdminAction[] {
  const hasOwner = store.members.some(m => m.role === 'owner');
  switch (store.status) {
    case 'solicitado':
      return ['approve', 'reject'];
    case 'activo':
      return ['suspend'];
    case 'suspendido':
      return ['reactivate'];
    case 'baja':
      return hasOwner ? ['reactivate', 'delete'] : ['assign', 'delete'];
    case 'rechazado':
      return [];
  }
}

/** Las marcas del filtro en un comercio (spec 45) */
export function filterFlags(store: Pick<AdminStore, 'nameCheck' | 'ownerPhotoRejections'>): string[] {
  const flags: string[] = [];
  if ((store.ownerPhotoRejections ?? 0) >= MAX_REJECTIONS_IN_ROW) flags.push('El dueño tiene 3 fotos rechazadas seguidas');
  if (store.nameCheck === 'sin_revisar') flags.push('El filtro no revisó el nombre');
  return flags;
}

export function validReason(text: string): boolean {
  const length = text.trim().length;
  return length >= 1 && length <= 200;
}

// ── Llamadas a la base ───────────────────────────────────────

export async function fetchAdminStores(): Promise<AdminStore[]> {
  return (await merchantCall<AdminStore[] | null>('admin_merchant_stores')) ?? [];
}

export async function fetchAdminChanges(): Promise<AdminChange[]> {
  return (await merchantCall<AdminChange[] | null>('admin_merchant_changes')) ?? [];
}

/** Aprobar una solicitud necesita `version` (la de los datos que se vieron); reactivar, rechazar y suspender, no */
export async function setMerchantStatus(storeId: string, status: 'activo' | 'rechazado' | 'suspendido',
  options: { reason?: string; version?: string } = {}): Promise<void> {
  await merchantCall('admin_set_merchant_status', {
    p_store_id: storeId,
    p_status: status,
    p_reason: options.reason?.trim() ?? null,
    p_version: options.version ?? null,
  });
}

/** A un integrante (userId) o a la cuenta de un mail */
export async function assignMerchantOwner(storeId: string, owner: { userId: string } | { email: string }): Promise<void> {
  await merchantCall('admin_assign_merchant_owner', {
    p_store_id: storeId,
    p_user_id: 'userId' in owner ? owner.userId : null,
    p_email: 'email' in owner ? owner.email.trim() : null,
  });
}

export async function reviewMerchantChange(changeId: string): Promise<void> {
  await merchantCall('admin_review_merchant_change', { p_change_id: changeId });
}

export async function deleteMerchantStore(storeId: string): Promise<void> {
  await merchantCall('admin_delete_merchant_store', { p_store_id: storeId });
}

/** Las últimas 50 fotos publicadas de todos los comercios, con el nombre del comercio (spec 45) */
export async function fetchAdminRecentPhotos(): Promise<MerchantPhoto[]> {
  return (await merchantCall<MerchantPhoto[] | null>('admin_recent_photos')) ?? [];
}
