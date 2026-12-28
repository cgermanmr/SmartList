import { describe, expect, it } from 'vitest';
import {
  argentinaDayStart, combinePhotoVerdict, combineTextVerdict, isGtin13, isJpeg, Layer1Result, normalizeText,
  parseClaudeVerdict, parseModeration, PHOTO_VERDICT_SCHEMA, photoContextText, photoUserText, PhotoLayer2Result,
  TEXT_VERDICT_SCHEMA, TextLayer2Result, validatePhotoContext, validateTextInput,
} from './filtro-reglas.ts';

const clean: Layer1Result = { ok: true, flagged: false, categories: [] };
const flagged: Layer1Result = { ok: true, flagged: true, categories: ['sexual'] };
const failed: Layer1Result = { ok: false, error: 'timeout' };
const photo = (veredicto: 'aprobada' | 'dudosa' | 'rechazada', motivo?: 'mala_calidad'): PhotoLayer2Result =>
  ({ ok: true, veredicto, motivo, detalle: 'x' });
const photoFailed: PhotoLayer2Result = { ok: false, error: 'sin clave' };
const text = (veredicto: 'aprobado' | 'rechazado'): TextLayer2Result => ({ ok: true, veredicto, detalle: 'x' });
const textFailed: TextLayer2Result = { ok: false, error: 'sin clave' };

describe('combinePhotoVerdict', () => {
  it('la capa 1 marcada rechaza con contenido_no_permitido, sin capa 2', () => {
    expect(combinePhotoVerdict(flagged, null)).toEqual({ status: 'rechazada', reason: 'contenido_no_permitido' });
  });

  it('la capa 2 rechaza con su motivo, aunque la capa 1 haya fallado', () => {
    expect(combinePhotoVerdict(clean, photo('rechazada', 'mala_calidad')))
      .toEqual({ status: 'rechazada', reason: 'mala_calidad' });
    expect(combinePhotoVerdict(failed, photo('rechazada', 'mala_calidad')))
      .toEqual({ status: 'rechazada', reason: 'mala_calidad' });
  });

  it('una capa que falla sin rechazo deja la foto pendiente', () => {
    expect(combinePhotoVerdict(failed, photo('aprobada'))).toEqual({ status: 'pendiente' });
    expect(combinePhotoVerdict(clean, photoFailed)).toEqual({ status: 'pendiente' });
    expect(combinePhotoVerdict(failed, photoFailed)).toEqual({ status: 'pendiente' });
    expect(combinePhotoVerdict(clean, null)).toEqual({ status: 'pendiente' });
  });

  it('la falla pesa más que la duda', () => {
    expect(combinePhotoVerdict(failed, photo('dudosa'))).toEqual({ status: 'pendiente' });
  });

  it('dudosa y aprobada con la capa 1 limpia', () => {
    expect(combinePhotoVerdict(clean, photo('dudosa'))).toEqual({ status: 'dudosa' });
    expect(combinePhotoVerdict(clean, photo('aprobada'))).toEqual({ status: 'aprobada' });
  });
});

describe('combineTextVerdict', () => {
  it('rechazado si alguna capa rechaza', () => {
    expect(combineTextVerdict(flagged, null)).toBe('rechazado');
    expect(combineTextVerdict(clean, text('rechazado'))).toBe('rechazado');
    expect(combineTextVerdict(failed, text('rechazado'))).toBe('rechazado');
  });

  it('sin_revisar si alguna falla y ninguna rechaza', () => {
    expect(combineTextVerdict(failed, text('aprobado'))).toBe('sin_revisar');
    expect(combineTextVerdict(clean, textFailed)).toBe('sin_revisar');
    expect(combineTextVerdict(failed, textFailed)).toBe('sin_revisar');
  });

  it('aprobado con las dos capas limpias', () => {
    expect(combineTextVerdict(clean, text('aprobado'))).toBe('aprobado');
  });
});

describe('validatePhotoContext', () => {
  it('normaliza los espacios y deja afuera los vacíos', () => {
    expect(validatePhotoContext({ name: '  Yerba   Playadito ', brand: ' ', presentation: '1 kg', ean: '' }))
      .toEqual({ ok: true, context: { name: 'Yerba Playadito', presentation: '1 kg' } });
  });

  it('acepta un EAN válido', () => {
    expect(validatePhotoContext({ name: 'Yerba', ean: '7790387010015' }))
      .toEqual({ ok: true, context: { name: 'Yerba', ean: '7790387010015' } });
  });

  it('rechaza nombre vacío o largo, marca y presentación largas, y EAN inválido', () => {
    expect(validatePhotoContext({ name: '' }).ok).toBe(false);
    expect(validatePhotoContext({ name: null }).ok).toBe(false);
    expect(validatePhotoContext({ name: 'a'.repeat(81) }).ok).toBe(false);
    expect(validatePhotoContext({ name: 'a'.repeat(80) }).ok).toBe(true);
    expect(validatePhotoContext({ name: 'x', brand: 'b'.repeat(41) }).ok).toBe(false);
    expect(validatePhotoContext({ name: 'x', presentation: 'p'.repeat(31) }).ok).toBe(false);
    expect(validatePhotoContext({ name: 'x', ean: '7790387010019' })).toEqual({ ok: false, error: 'El código de barras no es válido' });
    expect(validatePhotoContext({ name: 'x', ean: '779038701001' }).ok).toBe(false);
  });
});

describe('validateTextInput', () => {
  it('acepta un nombre y le saca los espacios de más', () => {
    expect(validateTextInput('nombre_comercio', '  Almacén   Don Pepe ')).toEqual({ ok: true, kind: 'nombre_comercio', text: 'Almacén Don Pepe' });
  });

  it('rechaza otro tipo, vacío y más de 60 caracteres', () => {
    expect(validateTextInput('apodo', 'Pepe').ok).toBe(false);
    expect(validateTextInput('nombre_comercio', '   ').ok).toBe(false);
    expect(validateTextInput('nombre_comercio', 3).ok).toBe(false);
    expect(validateTextInput('nombre_comercio', 'a'.repeat(61)).ok).toBe(false);
    expect(validateTextInput('nombre_comercio', 'a'.repeat(60)).ok).toBe(true);
  });
});

describe('isJpeg, isGtin13 y normalizeText', () => {
  it('reconoce un JPEG por sus primeros bytes', () => {
    expect(isJpeg(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe(true);
    expect(isJpeg(new Uint8Array([0x89, 0x50, 0x4e, 0x47]))).toBe(false);
    expect(isJpeg(new Uint8Array([0xff, 0xd8]))).toBe(false);
  });

  it('valida el dígito verificador del GTIN-13', () => {
    expect(isGtin13('7790387010015')).toBe(true);
    expect(isGtin13('7790387010013')).toBe(false);
    expect(isGtin13('779038701001a')).toBe(false);
  });

  it('normaliza los espacios', () => {
    expect(normalizeText(' a \n\t b ')).toBe('a b');
  });
});

describe('argentinaDayStart', () => {
  it('las 0 h de la Argentina son las 3 h UTC', () => {
    expect(argentinaDayStart(new Date('2026-12-12T15:30:00Z')).toISOString()).toBe('2026-12-12T03:00:00.000Z');
  });

  it('entre las 0 h y las 3 h UTC todavía es el día anterior en la Argentina', () => {
    expect(argentinaDayStart(new Date('2026-12-13T02:59:00Z')).toISOString()).toBe('2026-12-12T03:00:00.000Z');
    expect(argentinaDayStart(new Date('2026-12-13T03:00:00Z')).toISOString()).toBe('2026-12-13T03:00:00.000Z');
  });
});

describe('parseModeration', () => {
  it('lee flagged y las categorías marcadas', () => {
    expect(parseModeration({ results: [{ flagged: true, categories: { sexual: true, violence: false } }] }))
      .toEqual({ ok: true, flagged: true, categories: ['sexual'] });
    expect(parseModeration({ results: [{ flagged: false, categories: {} }] }))
      .toEqual({ ok: true, flagged: false, categories: [] });
  });

  it('una respuesta inesperada cuenta como falla', () => {
    expect(parseModeration({}).ok).toBe(false);
    expect(parseModeration(null).ok).toBe(false);
    expect(parseModeration({ results: [{ categories: {} }] }).ok).toBe(false);
  });
});

describe('parseClaudeVerdict', () => {
  it('foto aprobada y dudosa, sin motivo', () => {
    expect(parseClaudeVerdict('{"veredicto":"aprobada","motivo":"ninguno","detalle":"Se ve la yerba."}', 'foto'))
      .toEqual({ ok: true, veredicto: 'aprobada', detalle: 'Se ve la yerba.' });
    expect(parseClaudeVerdict('{"veredicto":"dudosa","motivo":"mala_calidad","detalle":"Una mano tapa la etiqueta"}', 'foto'))
      .toEqual({ ok: true, veredicto: 'dudosa', detalle: 'Una mano tapa la etiqueta' });
  });

  it('foto rechazada con su motivo, o no_es_el_producto si falta', () => {
    expect(parseClaudeVerdict('{"veredicto":"rechazada","motivo":"contenido_no_permitido","detalle":"Insulto escrito"}', 'foto'))
      .toEqual({ ok: true, veredicto: 'rechazada', motivo: 'contenido_no_permitido', detalle: 'Insulto escrito' });
    expect(parseClaudeVerdict('{"veredicto":"rechazada","motivo":"ninguno","detalle":"Es un meme"}', 'foto'))
      .toEqual({ ok: true, veredicto: 'rechazada', motivo: 'no_es_el_producto', detalle: 'Es un meme' });
  });

  it('recorta el detalle a 200 caracteres', () => {
    const result = parseClaudeVerdict(JSON.stringify({ veredicto: 'aprobada', motivo: 'ninguno', detalle: 'a'.repeat(300) }), 'foto');
    expect(result.ok && result.detalle.length).toBe(200);
  });

  it('textos', () => {
    expect(parseClaudeVerdict('{"veredicto":"rechazado","detalle":"Es un insulto"}', 'texto'))
      .toEqual({ ok: true, veredicto: 'rechazado', detalle: 'Es un insulto' });
    expect(parseClaudeVerdict('{"veredicto":"aprobada","detalle":"x"}', 'texto').ok).toBe(false);
  });

  it('JSON inválido o veredicto desconocido cuenta como falla', () => {
    expect(parseClaudeVerdict('no es json', 'foto').ok).toBe(false);
    expect(parseClaudeVerdict('null', 'foto').ok).toBe(false);
    expect(parseClaudeVerdict('{"veredicto":"quizas"}', 'foto').ok).toBe(false);
  });
});

describe('prompts y esquemas', () => {
  it('el contexto de la foto lleva solo lo que hay', () => {
    expect(photoContextText({ name: 'Yerba', presentation: '1 kg' })).toBe('Yerba · 1 kg');
    expect(photoUserText({ name: 'Yerba', ean: '7790387010013' })).toContain('Código de barras: 7790387010013');
    expect(photoUserText({ name: 'Yerba' })).not.toContain('Marca');
  });

  it('los esquemas exigen todos sus campos y nada más', () => {
    expect(PHOTO_VERDICT_SCHEMA.required).toEqual(['veredicto', 'motivo', 'detalle']);
    expect(PHOTO_VERDICT_SCHEMA.additionalProperties).toBe(false);
    expect(TEXT_VERDICT_SCHEMA.required).toEqual(['veredicto', 'detalle']);
  });
});
