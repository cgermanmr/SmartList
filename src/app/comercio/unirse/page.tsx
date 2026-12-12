import { Suspense } from 'react';
import { LOADING } from '../MerchantGate';
import JoinMerchant from './JoinMerchant';

/** Sumarse al equipo de un comercio con el link de invitación (spec 44): useSearchParams necesita un Suspense arriba */
export default function JoinMerchantPage() {
  return (
    <Suspense fallback={LOADING}>
      <JoinMerchant />
    </Suspense>
  );
}
