import { describe, expect, it } from 'vitest';
import { adminActions, adminSections, AdminStore, changedFields, filterFlags, isAdminUser, validReason } from './merchant-admin';

function store(overrides: Partial<AdminStore>): AdminStore {
  return {
    id: 's', name: 'Don Pepe', rubro: 'almacen', address: 'Av. Rivadavia 5100', barrio: null, lat: -34.6, lng: -58.4,
    phone: '1145678901', cuit: null, version: 'v1', status: 'activo', statusReason: null, requestedAt: '2026-12-10T10:00:00Z',
    approvedAt: null, statusChangedAt: '2026-12-10T10:00:00Z', ownerEmail: 'a@x.com',
    members: [{ userId: 'u1', nickname: 'Pepe', role: 'owner', joinedAt: '2026-12-10T10:00:00Z' }], pendingChanges: 0,
    nameCheck: 'aprobado', ownerPhotoRejections: 0,
    ...overrides,
  };
}

describe('isAdminUser', () => {
  it('solo con role admin en app_metadata', () => {
    expect(isAdminUser({ app_metadata: { role: 'admin' } })).toBe(true);
    expect(isAdminUser({ app_metadata: { provider: 'google' } })).toBe(false);
    expect(isAdminUser({})).toBe(false);
    expect(isAdminUser(null)).toBe(false);
  });
});

describe('changedFields', () => {
  it('solo lo que cambió, con — para lo vacío', () => {
    expect(changedFields({
      before: { name: 'Don Pepe', rubro: 'almacen', barrio: null, phone: '1145678901', cuit: null },
      after: { name: 'Don Pepe 2', rubro: 'almacen', barrio: 'Caballito', phone: '1145678901', cuit: null },
    })).toEqual([
      { field: 'name', label: 'Nombre', before: 'Don Pepe', after: 'Don Pepe 2' },
      { field: 'barrio', label: 'Barrio', before: '—', after: 'Caballito' },
    ]);
  });
});

describe('adminSections', () => {
  it('solicitudes por fecha (la más vieja primero) y el resto por nombre', () => {
    const sections = adminSections([
      store({ id: '1', name: 'Zeta', status: 'activo' }),
      store({ id: '2', name: 'B', status: 'solicitado', requestedAt: '2026-12-11T10:00:00Z' }),
      store({ id: '3', name: 'A', status: 'solicitado', requestedAt: '2026-12-09T10:00:00Z' }),
      store({ id: '4', name: 'Álamo', status: 'baja' }),
    ]);
    expect(sections.requests.map(s => s.id)).toEqual(['3', '2']);
    expect(sections.stores.map(s => s.id)).toEqual(['4', '1']);
  });
});

describe('adminActions', () => {
  it('según el estado', () => {
    expect(adminActions(store({ status: 'solicitado' }))).toEqual(['approve', 'reject']);
    expect(adminActions(store({ status: 'activo' }))).toEqual(['suspend']);
    expect(adminActions(store({ status: 'suspendido' }))).toEqual(['reactivate']);
    expect(adminActions(store({ status: 'rechazado' }))).toEqual([]);
  });

  it('en baja: reactivar con dueño; sin dueño, primero asignarlo', () => {
    expect(adminActions(store({ status: 'baja' }))).toEqual(['reactivate', 'delete']);
    expect(adminActions(store({ status: 'baja', ownerEmail: null, members: [] }))).toEqual(['assign', 'delete']);
  });
});

describe('validReason', () => {
  it('de 1 a 200 caracteres', () => {
    expect(validReason('  ')).toBe(false);
    expect(validReason('Falta la altura')).toBe(true);
    expect(validReason('a'.repeat(201))).toBe(false);
  });
});

describe('filterFlags', () => {
  it('sin marcas con el nombre aprobado y menos de 3 rechazos', () => {
    expect(filterFlags(store({ ownerPhotoRejections: 2 }))).toEqual([]);
    expect(filterFlags(store({ nameCheck: null, ownerPhotoRejections: null }))).toEqual([]);
  });

  it('3 rechazos seguidos del dueño y el nombre sin revisar', () => {
    expect(filterFlags(store({ ownerPhotoRejections: 3, nameCheck: 'sin_revisar' }))).toEqual([
      'El dueño tiene 3 fotos rechazadas seguidas',
      'El filtro no revisó el nombre',
    ]);
    expect(filterFlags(store({ ownerPhotoRejections: 5 }))).toEqual(['El dueño tiene 3 fotos rechazadas seguidas']);
  });
});
