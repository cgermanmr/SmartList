'use client';

import MerchantGate from '../MerchantGate';
import TeamView from './TeamView';

/** Equipo del comercio (spec 44): invitar, integrantes, tu nombre y salir */
export default function MerchantTeamPage() {
  return (
    <MerchantGate title="Equipo">
      {store => <TeamView store={store} />}
    </MerchantGate>
  );
}
