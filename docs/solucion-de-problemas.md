# Solución de problemas

Problemas conocidos de la app y cómo resolverlos. Los del ETL del SEPA y las tareas programadas están en
[`scripts/sepa/CLAUDE.md`](../scripts/sepa/CLAUDE.md).

- **Puerto 4200 ocupado** — Windows PowerShell: `Get-Process node | Stop-Process -Force`; Mac/Linux: `lsof -ti:4200 | xargs kill -9`
- **Módulos rotos** — borrar `node_modules`, `.next` y `package-lock.json`, luego `npm install`
- **Datos viejos / de ejemplo** — DevTools → Application → Local Storage → borrar las claves `preciolocal_*`
- **`LayoutProps` no encontrado en `tsc`** — es un tipo global que genera Next: correr `npm run build` (o `npx next typegen`)
- **Build falla por `useParams`/`usePathname` fuera de Suspense o por `Date.now()` en prerender** — ver *Cache Components* en *Arquitectura y Patrones* del [`CLAUDE.md`](../CLAUDE.md)
- **PWA no se instala** — requiere HTTPS (automático en Vercel) y un `/manifest.json` válido
- **No aparece el botón del lector de códigos** — el navegador no tiene `getUserMedia`: pasa sin HTTPS (por ejemplo, abriendo la app
  desde otro equipo por la IP local). Para probar en el celular, usar la URL de preview de Vercel
- **"Sin permiso para usar la cámara"** — el permiso quedó bloqueado para el sitio: habilitarlo desde el candado de la
  barra de direcciones (Chrome) o en *Configuración → Safari → Cámara* (iPhone). Chrome también lo bloquea solo
  después de varios avisos cerrados sin responder
- **"No se pudo iniciar el lector"** — no cargó `/zxing_reader.wasm`: falta en `public/` (correr `npm install`, que
  ejecuta el `postinstall`) o falló la red
- **No aparece nada de Precios Claros** — faltan `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_ANON_KEY` (con
  esos nombres exactos: `…_PUBLISHABLE_KEY` no sirve). Se copian al código en el build: después de cargarlas en
  `.env.local` o en Vercel hay que volver a compilar o desplegar
- **"No se pudo consultar Precios Claros"** — sin conexión, o Supabase no responde (proyecto pausado, clave
  revocada): revisar la URL y la clave en *Project Settings → API*
