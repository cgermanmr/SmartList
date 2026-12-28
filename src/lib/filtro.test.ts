import { describe, expect, it } from 'vitest';
import {
  formatSeconds, merchantPhotoPath, photoAuthorLabel, photoContextLine, photoDeciderLabel, photosToReviewLabel,
  suspendedMembersLabel, photoStatusLabel, photoStatusTone, reasonLabel, REJECT_REASONS, textVerdictLabel, textVerdictTone,
} from './filtro';
import { REJECT_REASON_VALUES } from '../../supabase/functions/_shared/filtro-reglas';

describe('filtro: textos', () => {
  it('los motivos son los mismos que acepta la función', () => {
    expect(REJECT_REASONS.map(r => r.value)).toEqual(REJECT_REASON_VALUES);
  });

  it('cada motivo tiene su texto', () => {
    expect(reasonLabel('no_es_el_producto')).toBe('No parece el producto');
    expect(reasonLabel('contenido_no_permitido')).toBe('Contenido no permitido');
    expect(reasonLabel('mala_calidad')).toBe('La foto no se ve bien');
  });

  it('aprobada verde, dudosa y pendiente ámbar, rechazada y retirada rojo', () => {
    expect(photoStatusTone('aprobada')).toBe('green');
    expect(photoStatusTone('dudosa')).toBe('amber');
    expect(photoStatusTone('pendiente')).toBe('amber');
    expect(photoStatusTone('rechazada')).toBe('red');
    expect(photoStatusTone('retirada')).toBe('red');
    expect(photoStatusLabel('dudosa')).toBe('Dudosa');
  });

  it('veredicto de un texto', () => {
    expect(textVerdictLabel('sin_revisar')).toBe('Sin revisar');
    expect(textVerdictTone('aprobado')).toBe('green');
    expect(textVerdictTone('rechazado')).toBe('red');
    expect(textVerdictTone('sin_revisar')).toBe('amber');
  });

  it('segundos con coma decimal', () => {
    expect(formatSeconds(400)).toBe('0,4 s');
    expect(formatSeconds(2140)).toBe('2,1 s');
    expect(formatSeconds(0)).toBe('0,0 s');
  });
});

describe('filtro: fotos de un comercio', () => {
  const photo = { id: 'f1', storeId: 's1', name: 'Yerba', brand: 'Playadito', presentation: null };

  it('camino del archivo', () => {
    expect(merchantPhotoPath(photo)).toBe('s1/f1.jpg');
  });

  it('contexto sin lo que falta', () => {
    expect(photoContextLine(photo)).toBe('Yerba · Playadito');
    expect(photoContextLine({ name: 'Pan', brand: null, presentation: '1 kg' })).toBe('Pan · 1 kg');
  });

  it('autor', () => {
    expect(photoAuthorLabel({ authorIsMe: true, authorNickname: 'Pepe' })).toBe('Vos');
    expect(photoAuthorLabel({ authorIsMe: false, authorNickname: 'Juan' })).toBe('Juan');
    expect(photoAuthorLabel({ authorIsMe: false, authorNickname: null })).toBe('Ex integrante');
  });

  it('quién decidió, según quién mira', () => {
    expect(photoDeciderLabel({ decidedAs: 'filtro' }, 'owner')).toBe('El filtro');
    expect(photoDeciderLabel({ decidedAs: 'owner' }, 'owner')).toBe('Vos');
    expect(photoDeciderLabel({ decidedAs: 'owner' }, 'admin')).toBe('El dueño');
    expect(photoDeciderLabel({ decidedAs: 'admin' }, 'owner')).toBe('El Changuito');
    expect(photoDeciderLabel({ decidedAs: null }, 'owner')).toBeNull();
  });

  it('avisos de Inicio en singular y plural', () => {
    expect(photosToReviewLabel(1)).toBe('1 foto por revisar');
    expect(photosToReviewLabel(4)).toBe('4 fotos por revisar');
    expect(suspendedMembersLabel(1)).toBe('1 integrante con la subida de fotos suspendida');
    expect(suspendedMembersLabel(2)).toBe('2 integrantes con la subida de fotos suspendida');
  });
});
