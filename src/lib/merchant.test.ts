import { describe, expect, it } from 'vitest';
import {
  canEditStore, canInvite, emptyMerchantForm, formatCuit, isValidCuit, MERCHANT_CONTACT, MerchantForm,
  merchantDataFromForm, merchantErrorMessage, merchantFormFrom, merchantInviteUrl, MyMerchantStore, normalizePhone,
  normalizeStoreName,
  osmLink, rubroLabel, statusLabel, statusText, statusTone, validateMerchantForm, validMerchantNickname, validPhone,
  validStorePoint, whatsappLink,
} from './merchant';
import { emptyDraft } from './store-draft';

function form(overrides: Partial<MerchantForm> = {}, draft: Partial<MerchantForm['draft']> = {}): MerchantForm {
  return {
    draft: {
      ...emptyDraft(), name: 'Almacén Don Pepe', address: 'Av. Rivadavia 5100', barrio: 'Caballito',
      point: { lat: -34.6, lng: -58.43, source: 'marked' }, ...draft,
    },
    rubro: 'almacen', phone: '(011) 4567-8901', cuit: '', ...overrides,
  };
}

const STORE: MyMerchantStore = {
  id: 's1', name: 'Don Pepe', rubro: 'verduleria', address: 'Av. Rivadavia 5100', barrio: 'Caballito', lat: -34.6,
  lng: -58.43, status: 'activo', requestedAt: '2026-12-11T10:00:00Z', statusChangedAt: '2026-12-11T10:00:00Z',
  myRole: 'owner', members: [], phone: '1145678901', cuit: '20123456786', inviteCode: 'abc',
};

// ── Teléfono y CUIT ───────────────────────────────────────

describe('normalizePhone / validPhone', () => {
  it('deja solo los dígitos', () => {
    expect(normalizePhone('+54 (011) 4567-8901')).toBe('5401145678901');
  });

  it('entre 8 y 15 dígitos', () => {
    expect(validPhone('4567-890')).toBe(false);
    expect(validPhone('4567-8901')).toBe(true);
    expect(validPhone('1'.repeat(15))).toBe(true);
    expect(validPhone('1'.repeat(16))).toBe(false);
    expect(validPhone('')).toBe(false);
  });
});

describe('isValidCuit / formatCuit', () => {
  it('acepta un CUIT con dígito verificador válido, con o sin guiones', () => {
    expect(isValidCuit('20-12345678-6')).toBe(true);
    expect(isValidCuit('20123456786')).toBe(true);
    expect(isValidCuit(' 20 12345678 6 ')).toBe(true);
  });

  it('rechaza el dígito verificador equivocado, el largo o letras', () => {
    expect(isValidCuit('20-12345678-5')).toBe(false);
    expect(isValidCuit('2012345678')).toBe(false);
    expect(isValidCuit('20-12345678-6x')).toBe(false);
  });

  it('verificador 11 → 0, y un resultado de 10 no es válido', () => {
    expect(isValidCuit('30000000007')).toBe(true);   // suma 15 → 11 - 4 = 7
    expect(isValidCuit('27000000006')).toBe(true);   // suma 38 → 11 - 5 = 6
    expect(isValidCuit('20000000060')).toBe(true);   // suma 22 → 11 - 0 = 11 → 0
    expect(isValidCuit('20000000010')).toBe(false);  // suma 12 → 11 - 1 = 10: no hay CUIT válido
  });

  it('formatCuit agrega los guiones', () => {
    expect(formatCuit('20123456786')).toBe('20-12345678-6');
  });
});

describe('validMerchantNickname / validStorePoint', () => {
  it('apodo de 1 a 30 sin contar los espacios de los costados', () => {
    expect(validMerchantNickname('  Ana ')).toBe(true);
    expect(validMerchantNickname('   ')).toBe(false);
    expect(validMerchantNickname('a'.repeat(31))).toBe(false);
  });

  it('punto dentro de la Argentina', () => {
    expect(validStorePoint({ lat: -34.6, lng: -58.4 })).toBe(true);
    expect(validStorePoint({ lat: 40.4, lng: -3.7 })).toBe(false);
    expect(validStorePoint(null)).toBe(false);
  });
});

// ── Formulario ────────────────────────────────────────────

describe('validateMerchantForm', () => {
  it('sin errores con los datos completos', () => {
    expect(validateMerchantForm(form())).toEqual({});
  });

  it('un formulario vacío marca los obligatorios, no el barrio ni el CUIT', () => {
    expect(validateMerchantForm(emptyMerchantForm())).toEqual({
      name: 'Escribí el nombre del comercio',
      rubro: 'Elegí el rubro',
      address: 'Escribí la dirección',
      point: 'Marcá el punto en el mapa',
      phone: 'El teléfono tiene que tener entre 8 y 15 números',
    });
  });

  it('CUIT inválido', () => {
    expect(validateMerchantForm(form({ cuit: '20-12345678-5' }))).toEqual({ cuit: 'El CUIT no es válido' });
  });

  it('largos máximos', () => {
    const errors = validateMerchantForm(form({}, { name: 'a'.repeat(61), address: 'b'.repeat(121), barrio: 'c'.repeat(61) }));
    expect(Object.keys(errors).sort()).toEqual(['address', 'barrio', 'name']);
  });

  it('un punto fuera del país no sirve', () => {
    expect(validateMerchantForm(form({}, { point: { lat: 40, lng: -3, source: 'marked' } })))
      .toEqual({ point: 'Marcá el punto en el mapa' });
  });
});

describe('merchantDataFromForm / merchantFormFrom', () => {
  it('normaliza el teléfono y el CUIT, recorta y omite lo vacío', () => {
    expect(merchantDataFromForm(form({ cuit: '20-12345678-6' }, { name: ' Don Pepe ', barrio: ' ' }))).toEqual({
      name: 'Don Pepe', rubro: 'almacen', address: 'Av. Rivadavia 5100', lat: -34.6, lng: -58.43, phone: '01145678901',
      cuit: '20123456786',
    });
  });

  it('el nombre queda con los espacios de adentro juntos, como lo revisa el filtro', () => {
    expect(merchantDataFromForm(form({}, { name: '  Almacén   Don\tPepe ' })).name).toBe('Almacén Don Pepe');
    expect(normalizeStoreName(' a  b ')).toBe('a b');
  });

  it('el formulario de edición trae los datos guardados con el punto marcado', () => {
    const edit = merchantFormFrom(STORE);
    expect(edit.rubro).toBe('verduleria');
    expect(edit.cuit).toBe('20-12345678-6');
    expect(edit.draft.point).toEqual({ lat: -34.6, lng: -58.43, source: 'marked' });
    expect(merchantDataFromForm(edit)).toEqual({
      name: 'Don Pepe', rubro: 'verduleria', address: 'Av. Rivadavia 5100', barrio: 'Caballito', lat: -34.6,
      lng: -58.43, phone: '1145678901', cuit: '20123456786',
    });
  });
});

// ── Estado ────────────────────────────────────────────────

describe('estado', () => {
  it('se edita en todo estado salvo la baja; se invita solo activo', () => {
    expect(canEditStore('suspendido')).toBe(true);
    expect(canEditStore('baja')).toBe(false);
    expect(canInvite('activo')).toBe(true);
    expect(canInvite('solicitado')).toBe(false);
  });

  it('tono y etiqueta', () => {
    expect(statusTone('activo')).toBe('green');
    expect(statusTone('solicitado')).toBe('amber');
    expect(statusTone('rechazado')).toBe('red');
    expect(statusTone('baja')).toBe('gray');
    expect(statusLabel('solicitado')).toBe('En revisión');
  });

  it('en revisión, con el teléfono del dueño', () => {
    expect(statusText({ status: 'solicitado', phone: '1145678901' })).toEqual({
      title: 'Tu solicitud está en revisión',
      detail: 'Te vamos a contactar al 1145678901 para confirmar los datos.',
    });
  });

  it('rechazado y suspendido muestran el motivo', () => {
    expect(statusText({ status: 'rechazado', statusReason: 'Falta la altura' }).detail).toBe('Falta la altura');
    expect(statusText({ status: 'suspendido', statusReason: 'Precios falsos' }).title).toBe('El comercio está suspendido');
  });

  it('baja: el motivo y el contacto para reactivarlo', () => {
    expect(statusText({ status: 'baja', statusReason: 'Dado de baja por el dueño' }).detail)
      .toBe(`Dado de baja por el dueño. Para reactivarlo o darlo de baja definitiva, escribinos a ${MERCHANT_CONTACT}.`);
  });
});

// ── Links y errores ───────────────────────────────────────

describe('links', () => {
  it('invitación', () => {
    expect(merchantInviteUrl('https://elchanguito.vercel.app', 'a-b_c')).toBe('https://elchanguito.vercel.app/comercio/unirse?c=a-b_c');
  });

  it('WhatsApp solo con 10 dígitos', () => {
    expect(whatsappLink('11 4567-8901')).toBe('https://wa.me/5491145678901');
    expect(whatsappLink('01145678901')).toBeNull();
  });

  it('OpenStreetMap con el punto', () => {
    expect(osmLink(-34.6, -58.43)).toBe('https://www.openstreetmap.org/?mlat=-34.6&mlon=-58.43#map=18/-34.6/-58.43');
  });

  it('rubro', () => {
    expect(rubroLabel('dietetica')).toBe('Dietética');
  });
});

describe('merchantErrorMessage', () => {
  it('el mensaje de la base se muestra tal cual', () => {
    expect(merchantErrorMessage({ code: 'P0001', message: 'Ya sos parte de un comercio' })).toBe('Ya sos parte de un comercio');
  });

  it('cualquier otro error es de conexión', () => {
    expect(merchantErrorMessage({ message: 'TypeError: Failed to fetch' })).toBe('No se pudo guardar. Revisá la conexión.');
    expect(merchantErrorMessage({ code: '42501', message: 'permission denied' })).toBe('No se pudo guardar. Revisá la conexión.');
  });
});
