'use client';

import MerchantGate from '../MerchantGate';
import LocalView from './LocalView';

/** Datos del local (spec 44): verlos, editarlos (el dueño), enviar de nuevo, cancelar la solicitud o dar de baja */
export default function MerchantLocalPage() {
  return (
    <MerchantGate title="Datos del local">
      {store => <LocalView store={store} />}
    </MerchantGate>
  );
}
