'use client';

import MerchantGate from '../MerchantGate';
import PhotosView from './PhotosView';

/** Fotos del comercio (spec 45): las que el dueño revisa, las publicadas y las retiradas */
export default function MerchantPhotosPage() {
  return (
    <MerchantGate title="Fotos">
      {store => <PhotosView store={store} />}
    </MerchantGate>
  );
}
