'use client';

import MerchantGate from './MerchantGate';
import MerchantHome from './MerchantHome';
import RequestStore from './RequestStore';

/** Inicio de Changuito Comercios (spec 44): sin comercio, la solicitud; con comercio, su estado */
export default function MerchantHomePage() {
  return (
    <MerchantGate title="Changuito Comercios" noStore={user => <RequestStore user={user} />}>
      {store => <MerchantHome store={store} />}
    </MerchantGate>
  );
}
