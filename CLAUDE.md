# El Changuito — Next.js 16

Lo que hace falta en cualquier tarea: propósito, stack, patrones, convenciones, puesta en marcha y despliegue. El
detalle de cada pantalla, de cada subsistema y de la base está en archivos aparte (ver *Más detalle*). Roadmap,
features futuros e ideas viven en [`docs/`](docs/README.md).

@AGENTS.md

> Next.js 16 cambió APIs y convenciones (Cache Components, Partial Prefetching, `instant`). Antes de usar una API
> de Next, leer la guía correspondiente en `node_modules/next/dist/docs/`.

## Propósito del Proyecto

**El Changuito** es una PWA para que los vecinos registren y consulten precios de productos en distintos
comercios/barrios, armen un carrito de compras comparando contra precios anteriores y lleven un historial de compras.

- UI completamente en **español** (números y fechas en `es-AR`: `1.234,56`, `28/10/2026 16:05`; moneda `$`)
- **Local primero:** los datos propios viven en `localStorage` (y las fotos en IndexedDB). Una cuenta optativa (Google
  o código por mail) los sincroniza con Supabase ([SPEC 21](specs/21-cuenta-y-sincronizacion.md)); sin cuenta, todo
  queda en el teléfono. Con cuenta, un grupo de hasta 20 personas comparte y valida precios (specs 22 y 23)
- **Catálogo de Precios Claros (SEPA):** una base Supabase de solo lectura, actualizada a diario por una tarea
  programada de Windows en una PC con IP argentina, da productos por código de barras, precios de referencia por
  cadena, sucursales y precios en los comercios cercanos (specs 08–18)
- Objetivo: lista de precios personal/familiar para comparar compras entre fechas y analizar la suba de precios y el gasto
- Roadmap: Fase 2 (Supabase: Postgres + Auth + Realtime) en curso, Fase 3 (React Native móvil), Fase 4
  (microservicios) — detalle en [`docs/roadmap.md`](docs/roadmap.md)
- Hasta la [SPEC 06](specs/06-migracion-nextjs-vercel.md) la app era Angular 19; se llamaba **PrecioLocal** hasta la
  [SPEC 07](specs/07-nombre-el-changuito.md). Las specs 01–02 describen la versión Angular

---

## Stack Tecnológico

| Tecnología | Versión | Rol |
|---|---|---|
| Next.js | 16.4 | Framework (App Router, Turbopack, `cacheComponents` + `partialPrefetching`) |
| React | 19.3 | UI |
| TypeScript | ^5 | Lenguaje (strict + `noImplicitReturns`, `noFallthroughCasesInSwitch`, `noImplicitOverride`) |
| Tailwind CSS | ^4 | Estilos (utility-first, mobile-first; loader `@tailwindcss/turbopack`, sin `tailwind.config.js`) |
| Zustand | ^5 | Estado global |
| @supabase/supabase-js | ^2.119 | Catálogo SEPA desde el navegador (clave publishable) y, con cuenta, auth, sincronización de `user_records` (spec 21) y fotos propias en Storage (spec 27) |
| barcode-detector | ^3.2 | Ponyfill de `BarcodeDetector` (ZXing en WebAssembly) para el lector de códigos de barras |
| leaflet | ^1.9 | Mapa del comercio con teselas de OpenStreetMap; se carga con `import()` al abrir el primer mapa |
| lucide-react | ^1.73 | Íconos SVG (solo entran al bundle los que se usan); no se usan emojis como ícono |
| Vitest | ^5 | Tests de la lógica pura |
| ESLint | ^9 | Lint (`eslint-config-next`: core-web-vitals + typescript + reglas del React Compiler) |
| Node.js | ≥ 24 | Runtime (local, CI y Vercel); los scripts del ETL corren como `.ts` sin compilar |
| Supabase | CLI ^2 | Postgres de la base SEPA: migraciones en `supabase/migrations/`, carga con `pg` |
| Supabase Edge Functions | Deno | `supabase/functions/filtro` (spec 45): filtro de fotos y textos de los comercios con OpenAI omni-moderation y Claude Haiku 5.5 (`@anthropic-ai/sdk`); fuera de `tsconfig` y ESLint salvo `_shared/` |

---

## Más detalle (leer según la tarea)

Estos archivos no se cargan solos: abrir el que corresponda antes de empezar.

| Archivo | Qué tiene | Leerlo antes de… |
|---|---|---|
| [`docs/funcionalidades.md`](docs/funcionalidades.md) | Qué hace cada pantalla (textos, estados, avisos) y el *Estado actual* | Cambiar o agregar algo en una pantalla |
| [`docs/arquitectura.md`](docs/arquitectura.md) | Cada subsistema spec por spec (sincronización, grupos, votos, visita, comercios cercanos, mapa, direcciones, fotos, compartir) y los modelos de datos | Tocar `src/lib/` o el store, o una pantalla que usa ese subsistema |
| [`docs/estructura.md`](docs/estructura.md) | Qué hay en cada carpeta y archivo | Crear un archivo o buscar dónde vive algo |
| [`supabase/CLAUDE.md`](supabase/CLAUDE.md) | Tablas, funciones, RLS, Storage y Auth | Escribir una migración o una consulta nueva a Supabase |
| [`scripts/sepa/CLAUDE.md`](scripts/sepa/CLAUDE.md) | ETL del SEPA, imágenes, tareas programadas y workflows | Tocar el ETL o diagnosticar una carga |
| [`docs/solucion-de-problemas.md`](docs/solucion-de-problemas.md) | Problemas conocidos de la app y su solución | Diagnosticar un error de build, cámara, PWA o Supabase |

Los `CLAUDE.md` de `supabase/` y `scripts/sepa/` también se cargan solos al trabajar con archivos de esas carpetas.

---

## Arquitectura y Patrones

Lo general. El detalle de cada subsistema está en [`docs/arquitectura.md`](docs/arquitectura.md).

- **App Router** — una carpeta por ruta con `page.tsx`. Las páginas son Client Components (`'use client'`) porque
  todos los datos propios viven en `localStorage`.
- **Grupos de rutas** ([SPEC 44](specs/44-cuenta-de-comercio-local-y-equipo.md)) — el layout raíz solo tiene `html`,
  `body`, fuentes y metadatos. Las páginas de El Changuito viven en `src/app/(consulta)/` (el paréntesis no va en la
  URL), cuyo layout pone header, menú, `StoreHydrator` y `SyncManager`. `/comercio` (Changuito Comercios: encabezado
  amarillo, menú propio, manifiesto `/comercio/manifest.json`) y `/admin` tienen layout propio y no hidratan el store.
- **Render solo en el cliente** — `StoreHydrator` (en el layout de `(consulta)`) llama a `hydrate()` en un `useEffect` y muestra
  "Cargando…" hasta entonces. El servidor solo prerenderiza el shell (header, nav, footer).
- **Cache Components** — Next oculta las páginas con `<Activity>` en vez de desmontarlas (hasta 3 rutas): el estado
  local de una página (pestaña, formulario, paso de pago) se conserva al volver. Los hooks de URL (`useParams`,
  `usePathname`) en rutas dinámicas, y `useSearchParams` en cualquier ruta, necesitan un `<Suspense>` arriba, o el
  build falla. Como la página no se desmonta, lo que llega por la URL se aplica cuando cambia la URL (ajuste de estado
  durante el render), no con una `key` que borraría lo escrito. Modales, cámara y avisos se cierran al ocultarse la
  página. `Date.now()` / `Math.random()` no pueden ejecutarse durante el prerender: generarlos en handlers o en
  funciones que se llamen en el cliente (`defaultPrices()`, `newId()`).
- **Entorno del build** ([SPEC 32](specs/32-identificar-version-dev.md)) — `next.config.ts` lo calcula una vez con
  `resolveAppEnv` (variables `VERCEL` y `VERCEL_ENV`) y lo escribe en el código (`env: { APP_ENV }`): `production`
  (sin marca), `preview` (**DEV**: `dev` y los PR) o `local` (**LOCAL**: fuera de Vercel). En Vercel sin un
  `VERCEL_ENV` conocido, **el build falla**. Todo lo que cambia por entorno sale de `APP_ENV` (`lib/app-env.ts`)
- **Validación de navegación instantánea** — `experimental.instantInsights.validationLevel: 'manual-warning'` en
  `next.config.ts`: solo se validan los segmentos que exporten `instant`.
- **Estado (Zustand)** — un único `useStore` en `src/lib/store.ts`. Las páginas leen con selectores
  (`useStore(s => s.cart)`) y llaman acciones (`useStore(s => s.addToCart)`). Las consultas derivadas son funciones
  puras que reciben la colección (`getPriceStats(prices, id)`, `getCartTotal(cart)`, `storeKey(store)`…). `flash` (no
  se guarda) es un aviso que deja una página para la siguiente. Fuera de React: `useStore.getState()`.
- **Patrón de mutación** — las acciones devuelven arrays y objetos nuevos (`map` con spread), nunca mutan los
  existentes. Una acción que cambia varias colecciones lo hace en **un solo `set`** (un cambio para la persistencia y
  la sincronización).
- **Persistencia** — una suscripción al store guarda en su clave cada colección que cambió, solo después de hidratar.
- **Sincronización** ([SPEC 21](specs/21-cuenta-y-sincronizacion.md)) — el store sigue siendo la fuente de la UI; con
  cuenta, cada cambio de productos, precios, carrito, compras o calculadora se encola y se sube a `user_records`, y lo
  bajado se mezcla (`mergeRemote`). La ubicación y la visita no se sincronizan. Detalle en la arquitectura.
- **La ubicación no sale del dispositivo** — las distancias se calculan en el navegador. Excepciones, siempre
  avisadas en la UI: la ruta del mapa (OSRM, solo con GPS) y la dirección de un punto (Nominatim, solo a pedido).
- **Supabase es opcional** — sin `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `supabase` es
  `null`, no hay cuenta y la UI no muestra nada del catálogo; el resto funciona igual. Las consultas llevan
  `.retry(false)` y usan caché de módulo por EAN que guarda la promesa (un fallo no se guarda): **una consulta por
  pantalla** para todos sus EAN. Sin datos o con error, la pantalla no muestra nada (ni error ni tarjeta vacía),
  salvo que la spec diga otra cosa.
- **Códigos de barras** — `ean` se guarda siempre como GTIN-13 (`toGtin13`) y es único entre los productos propios
  (`checkEan`).
- **Imágenes** — `<img>` común con `loading="lazy"` y `referrerPolicy="no-referrer"`, nunca `next/image` (el
  optimizador de Vercel tiene cuota).
- **IDs** — `newId()` (`Date.now().toString()`) y `uniqueId()` (con sufijo aleatorio) de `src/lib/ids.ts` (sin UUID);
  los registros nuevos usan `uniqueId`. El lint (`react-hooks/purity`) no deja llamar a `Date.now()` directamente en
  el cuerpo de un componente.
- **Diálogos** — `ConfirmDialog` (`<dialog>`) para confirmar borrados (la app no tiene **Deshacer**, spec 43);
  `<dialog>` nativo con `showModal()` para los modales; `alert()` / `confirm()` nativos solo en carrito y detalle.

### Persistencia (localStorage)

| Clave | Contenido | Valor inicial |
|---|---|---|
| `preciolocal_products` | `Product[]` | `[]` (sin datos de ejemplo desde la spec 21) |
| `preciolocal_prices` | `Price[]` | `[]` |
| `preciolocal_cart` | `CartItem[]` | `[]` |
| `preciolocal_purchases` | `Purchase[]` (más reciente primero) | `[]` |
| `preciolocal_calculator` | `CalculatorState` (última comparación) | Peso, 2 presentaciones vacías en `g` (`defaultCalculator()`) |
| `preciolocal_location` | `{ location: UserLocation \| null, radiusKm }` | Sin ubicación, 3 km |
| `preciolocal_outbox` | `SyncRecord[]`: cambios sin subir a la cuenta (spec 21) | sin clave |
| `preciolocal_sync` | `{ userId, cursor }`: dueño de los datos del teléfono y último `synced_at` bajado | sin clave |
| `preciolocal_visit` | `Visit`: la visita en curso a un comercio (spec 41); no se sincroniza | sin clave |

Las fotos propias (spec 27) no van en `localStorage`: están en **IndexedDB**, base `el-changuito`, almacén `photos`
(`{ id, blob, uploaded }`, un JPEG por foto) y almacén `photo_deletes` (ids de fotos de la cuenta que hay que borrar
del bucket). Sin IndexedDB, la app sigue sin fotos.

La sesión de Supabase la guarda supabase-js en su propia clave (`sb-<ref>-auth-token`). Los datos de ejemplo de
antes (`id` `'1'`–`'8'` y precios `'1'`–`'3'`) se conservan si ya estaban guardados, pero no suben a la cuenta salvo
que algo propio los use.

El formato es el mismo que usaba la versión Angular: no hace falta migrar datos. Los campos de `Product` de la
spec 10 (`ean`, `brand`, `size`, `sizeUnit`) son opcionales: los productos guardados antes siguen sirviendo. Lo
mismo `CartItem.store` (spec 14): un carrito guardado antes queda entero en "Sin comercio". `category` es opcional
desde la spec 18: los productos guardados la conservan; los creados desde el catálogo no la tienen.
Las claves conservan el prefijo `preciolocal_` del nombre anterior a propósito (cambiarlo dejaría sin datos a quien
ya usa la app).
`loadFromStorage<T>` / `saveToStorage<T>` envuelven todo en try/catch (fallback a defaults; ignora cuota excedida).
`preciolocal_location` se valida al cargar (`parseLocationState`): si algo no es válido, sin ubicación y 3 km.
`preciolocal_calculator` además se valida al cargar (`loadCalculator`): si la magnitud, el largo (2–6) o la forma de
alguna presentación no es válida, se usa el estado inicial.
Al leer de localStorage, `Price.date` vuelve como **string**: siempre comparar con `new Date(p.date)`.

### Rutas

| Path | Archivo | Nav | Función |
|---|---|---|---|
| `/` | `app/(consulta)/page.tsx` | Buscar | Búsqueda de productos |
| `/favoritos` | `app/(consulta)/favoritos/page.tsx` | Favoritos | Los productos favoritos, con filtro (spec 39) |
| `/upload` | `app/(consulta)/upload/page.tsx` | Cargar | Cargar precio o producto nuevo; `?tab=producto&ean=…` |
| `/cart` | `app/(consulta)/cart/page.tsx` | Carrito | Carrito y checkout |
| `/cart/compartido` | `app/(consulta)/cart/compartido/page.tsx` | Carrito | Vista previa de un carrito o una compra compartidos (datos en el `#`) |
| `/purchases` | `app/(consulta)/purchases/page.tsx` | Historial | Historial de compras |
| `/gastos` | `app/(consulta)/gastos/page.tsx` | Historial | Panel de gasto mensual (se abre desde Historial) |
| `/calculadora` | `app/(consulta)/calculadora/page.tsx` | Calcular | Comparar presentaciones por precio unitario |
| `/product/[id]` | `app/(consulta)/product/[id]/page.tsx` | — | Detalle del producto |
| `/cuenta` | `app/(consulta)/cuenta/page.tsx` | — (ícono del header) | Entrar, estado de la sincronización, salir, borrar la cuenta |
| `/mis-aportes` | `app/(consulta)/mis-aportes/page.tsx` | — (desde Cuenta) | Comercios, productos y precios propios (spec 40) |
| `/mis-aportes/comercio` | `app/(consulta)/mis-aportes/comercio/page.tsx` | — | Un comercio (`?k=<storeKey>`): sus productos, Cargar precios acá, Editar, Mapa y Eliminar |
| `/cargar-en` | `app/(consulta)/cargar-en/page.tsx` | Cargar | Cargar en un comercio: un producto tras otro en la visita (`?ean=…&monto=…`) |
| `/grupo` | `app/(consulta)/grupo/page.tsx` | — (desde Cuenta) | Crear un grupo o, con grupo, invitar, integrantes, apodo, compartir, salir |
| `/grupo/unirse` | `app/(consulta)/grupo/unirse/page.tsx` | — | Unirse con el link de invitación (`?c=<código>`) |
| `/grupo/validar` | `app/(consulta)/grupo/validar/page.tsx` | — (desde Grupo y Cuenta) | Por validar: votar los precios del grupo de los últimos 14 días |
| `/privacidad` | `app/(consulta)/privacidad/page.tsx` | — | Qué se guarda y cómo borrarlo |
| `/comercio` | `app/comercio/page.tsx` | Inicio (menú propio) | Changuito Comercios (spec 44): pedir el alta o el estado del comercio |
| `/comercio/local` | `app/comercio/local/page.tsx` | Local | Datos del comercio: Editar, Enviar de nuevo, Cancelar la solicitud, Dar de baja |
| `/comercio/equipo` | `app/comercio/equipo/page.tsx` | Equipo | Invitación, integrantes, apodo, Puede subir fotos, Sacar y Salir del comercio |
| `/comercio/fotos` | `app/comercio/fotos/page.tsx` | Fotos (solo el dueño) | Fotos del comercio (spec 45): Por revisar, Publicadas y Retiradas |
| `/comercio/unirse` | `app/comercio/unirse/page.tsx` | — | Sumarse a un comercio con el link de invitación (`?c=<código>`) |
| `/admin` | `app/admin/page.tsx` | — (desde Cuenta, solo con rol admin) | Solicitudes, cambios por revisar, comercios, fotos publicadas y Probar el filtro |
| otra | `app/not-found.tsx` | — | Redirige a `/` |

---

## Puesta en Marcha

Requisitos: Node.js ≥ 24.

```bash
npm install        # primera vez (el postinstall copia el .wasm del lector a public/)
npm run dev        # next dev -p 4200 → http://localhost:4200
```

El puerto 4200 es el mismo que usaba la versión Angular: así se ven los datos que ya estaban en ese origen.

### Scripts

```bash
npm run dev        # Dev server (Turbopack, hot reload)
npm run build      # Build de producción (.next/)
npm start          # Sirve el build de producción en :4200
npm run lint       # ESLint
npm test           # Vitest (una pasada)
npm run test:watch # Vitest en modo watch
npm run sepa:etl   # ETL del SEPA: baja el ZIP del día y lo carga en Supabase (ver scripts/sepa/CLAUDE.md)
npm run sepa:images # Imágenes de productos → sepa_imagenes (ver scripts/sepa/CLAUDE.md)
```

Problemas conocidos y su solución: [`docs/solucion-de-problemas.md`](docs/solucion-de-problemas.md) (los del ETL, en
[`scripts/sepa/CLAUDE.md`](scripts/sepa/CLAUDE.md)).

---

## Convenciones del Código

- **TypeScript strict** completo; alias `@/*` → `src/*`
- Páginas en `src/app/<ruta>/page.tsx`; componentes compartidos en `src/components/` (PascalCase, `export default`);
  lógica sin UI en `src/lib/`
- Componentes de página con `'use client'`; los `page.tsx` que necesiten `Suspense` quedan como Server Component y
  envuelven a un componente cliente colocado al lado (ver `product/[id]/`)
- Formularios controlados con `useState`; inputs con `id` + `<label htmlFor>`; números del store con `NumberInput`
- Formato siempre con `src/lib/format.ts` (nunca `toFixed` para mostrar)
- Tailwind exclusivamente para estilos; clases reutilizables en `globals.css` (`@layer components`): `.btn-primary`, `.btn-secondary`, `.card`, `.input-field`, `.list-row` (fila tocable de una lista)
- Íconos siempre de `lucide-react`, con `aria-hidden="true"`; un botón de solo ícono lleva `aria-label`. Sin emojis ni
  símbolos (✕ ✓ ←) como ícono. Excepciones en SVG propio: `Logo` y el logo de WhatsApp (lucide no trae marcas)
- Toque mínimo de 44 px (`min-h-11`) en botones, pestañas y botones de solo ícono; texto sobre blanco no más claro que `gray-500`
- Grids responsivos: `grid-cols-1 md:grid-cols-2 lg:grid-cols-3`
- Comentarios de sección en el código con el estilo `// ── Título ─────`
- Textos de UI y comentarios en español
- Tests `*.test.ts` junto al módulo que prueban
- Finales de línea LF (forzado por `.gitattributes`)

### Agregar una página nueva

1. Crear `src/app/(consulta)/<nombre>/page.tsx` con `'use client'` (en `src/app/comercio/` si es de Changuito Comercios)
2. Agregar el link en `LINKS` de `src/components/NavBar.tsx`
3. Si necesita datos nuevos: modelo en `models.ts`, clave `preciolocal_*` y default en `storage.ts`, campo + acciones
   en `store.ts` y su línea en la suscripción de persistencia, con tests en `store.test.ts`

### Checklist de calidad

- [ ] `npm run lint`, `npm test` y `npm run build` sin errores ni warnings
- [ ] Responsive en móvil (375 px sin scroll horizontal)
- [ ] Validaciones de formularios completas
- [ ] Accesibilidad básica (labels, `aria-*` en botones de solo ícono)

---

## Configuración de Estilos

Tokens en `@theme` de `src/app/globals.css` ([SPEC 19](specs/19-restyling-base-y-navegacion.md)):

| Token | Hex | Uso |
|---|---|---|
| `primary-50` | `#f7f3fb` | Hover de filas, fondo de `.btn-secondary` |
| `primary-100` | `#ede4f6` | Píldora de la pestaña activa |
| `primary-200` | `#dbc9ec` | Focus ring de inputs |
| `primary-500` | `#8253b3` | Borde de input en focus |
| `primary-700` | `#5b2a86` | **Color de marca** (header, botones, pestaña activa, `theme_color` PWA) |
| `primary-800` | `#48216b` | Hover de `.btn-primary` |
| `primary-900` | `#371a52` | `active` de `.btn-primary`, aviso de Buscar |
| `accent-400` | `#ffd23f` | **Acento** (amarillo cartel): logo, contador del carrito y, en DEV y LOCAL, etiqueta e íconos |
| `gray-50` | `#faf8fc` | Fondo de la app, `background_color` PWA |
| `gray-200` | `#e7e2ee` | Bordes de tarjetas |
| `gray-500` | `#6f6780` | Texto secundario (el más claro permitido sobre blanco) |
| `gray-900` | `#1f1630` | Texto principal (tinta) |

- La escala `gray-*` de Tailwind está **redefinida** con neutros apenas violáceos: `text-gray-*`, `bg-gray-*` y
  `border-gray-*` ya usan los de la marca
- **El amarillo es de marca, no de estado**: los avisos siguen en ámbar. Texto sobre amarillo en `gray-900`
- Verde, rojo, azul y ámbar (más barato, más caro, igual, completar precio) son los de Tailwind, sin cambios
- **Tipografía** con `next/font/google` (archivos servidos desde el propio dominio): **Rubik** en `h1`–`h3` y con
  `font-display`; **Nunito Sans** en el resto (`--font-sans`). Cifras tabulares en toda la app
- Formas: `.card` con `rounded-2xl`; botones e inputs con `rounded-xl` y 44 px de alto; inputs con texto de 16 px
  (regla global, para que el iPhone no haga zoom al enfocarlos)
- Ningún hex de marca en componentes: en SVG se usa `var(--color-primary-700)` (ver `PriceChart`). Excepción:
  `opengraph-image.tsx` y `apple-icon.tsx`, que se dibujan sin CSS

---

## Build y Despliegue

- **CI** — `.github/workflows/ci.yml` (Node 24): `npm ci → lint → test → build` en cada push a `main`/`dev` y en cada PR
- **SEPA** — la carga diaria corre en una tarea programada de Windows en una PC con IP argentina (el portal bloquea a
  GitHub Actions desde el 17/11/2026) y las imágenes en el workflow `sepa-images.yml`: ver
  [`scripts/sepa/CLAUDE.md`](scripts/sepa/CLAUDE.md)
- **Vercel** — proyecto `elchanguito`, repo `cgermanmr/SmartList`; **`main` → producción** (https://elchanguito.vercel.app), `dev` y PRs → URL de preview automática
  - El build necesita `VERCEL_ENV` (spec 32): dejar encendida *Settings → Environment Variables → Automatically expose
    System Environment Variables*. Si falla con "No se conoce el entorno de Vercel…", está apagada. Sin ella y sin
    `VERCEL`, producción saldría como LOCAL: mirar la preview de `dev` antes de mergear a `main`
  - Un build de otro entorno en la computadora: `VERCEL=1 VERCEL_ENV=production npm run build` (y lo mismo con `npm start`)
- Flujo: rama por spec desde `dev` → merge a `dev` (preview) → merge `dev` → `main` (producción)
- **Auth de Supabase** — configuración en `supabase/config.toml`: ver [`supabase/CLAUDE.md`](supabase/CLAUDE.md)
- Supabase: `NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_ANON_KEY` cargadas **a mano** en Vercel
  (*Settings → Environment Variables*), no con la integración del Marketplace, que crearía un proyecto nuevo; en
  local, `.env.local` (ignorado por git). La clave es la **publishable** (`sb_publishable_…`), la que Supabase
  recomienda hoy; la variable conserva el nombre `ANON_KEY`
- Variables de entorno (plantilla en `.env.example`):

| Variable | Dónde | Uso |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Vercel y `.env.local` | App: lectura del catálogo y los precios SEPA (specs 10 y 12) |
| `SUPABASE_DB_URL` | `.env.local` (lo usan las tareas programadas) y secret de GitHub Actions | ETL SEPA: cadena del *Session pooler* (puerto 5432). **Nunca** con prefijo `NEXT_PUBLIC_` |
| `OPENAI_API_KEY`, `ANTHROPIC_API_KEY` | Secretos de las Edge Functions (`npx supabase secrets set`), nunca en la app ni en el repositorio | Filtro de fotos y textos (spec 45); sin una, esa capa cuenta como falla. Despliegue y cómo suspender Claude en [`supabase/CLAUDE.md`](supabase/CLAUDE.md) |

- El build no necesita cargar ninguna variable de entorno (`VERCEL` y `VERCEL_ENV` las pone Vercel): sin las de Supabase, la app funciona sin el catálogo

### Instalar en el móvil

- **Android (Chrome)**: menú ⋮ → "Instalar app"
- **iPhone (Safari)**: Compartir → "Agregar a pantalla de inicio"

---

## Deuda Técnica Conocida

- `localStorage` sin cifrado ni validación de esquema (salvo la calculadora); la sincronización entre dispositivos
  necesita cuenta (spec 21).
- Sin tests de componentes ni end-to-end (solo lógica pura en `src/lib`).
- Sin service worker.
- `alert()` / `confirm()` nativos en carrito y detalle.

---

## Roadmap

Fases técnicas en [`docs/roadmap.md`](docs/roadmap.md). Features planificados (calculadora de precio unitario,
comparación por comercio, lista compartida, promociones de comercios, pedidos a comercios), su priorización y
prerrequisitos en [`docs/README.md`](docs/README.md). Ideas sin analizar en [`docs/ideas.md`](docs/ideas.md).

---

## Documentación

- Este archivo describe **lo que existe hoy** y tiene que quedar corto: solo lo que hace falta en cualquier tarea.
  El detalle va en los archivos de *Más detalle*.
- Al implementar un feature, actualizar donde corresponda: la pantalla y el *Estado actual* en
  [`docs/funcionalidades.md`](docs/funcionalidades.md), el subsistema y los modelos en
  [`docs/arquitectura.md`](docs/arquitectura.md), los archivos nuevos en [`docs/estructura.md`](docs/estructura.md),
  la base en [`supabase/CLAUDE.md`](supabase/CLAUDE.md) y el ETL en [`scripts/sepa/CLAUDE.md`](scripts/sepa/CLAUDE.md).
  Este archivo cambia solo si cambia algo general (stack, patrones, convenciones, rutas, persistencia, despliegue).
- [`docs/`](docs/README.md) contiene **lo que viene**: roadmap, un archivo por feature e ideas.
- [`specs/`](specs/) contiene una spec por cambio, con alcance, decisiones y criterios de aceptación.
- `README.md` queda como presentación breve para GitHub.
