import { APP_ENV, buildMerchantManifest } from '@/lib/app-env';

/** Manifest de Changuito Comercios según el entorno (spec 44), estático, como el de El Changuito */
export function GET() {
  return Response.json(buildMerchantManifest(APP_ENV));
}
