# SPEC 45 — Filtro automático de fotos y textos

> **Estado:** Implementado
> **Depende de:** [SPEC 27](27-fotos-propias.md), [SPEC 44](44-cuenta-de-comercio-local-y-equipo.md)
> **Fecha:** 2026-12-12
> **Objetivo:** Que toda foto y todo nombre que publique un comercio pasen antes por un filtro automático de dos
> capas (OpenAI omni-moderation y Claude Haiku 5.5) en una Edge Function, con las dudosas a cargo del dueño del
> comercio y responsabilidad por integrante.

## Por qué existe esta spec

Es la segunda spec del [feature 09](../docs/features/09-el-changuito-para-comercios.md). Uno de sus principios es
que **nada se publica sin pasar por el filtro automático**: el dueño delega la carga en sus empleados, y un empleado
puede hacer una broma. La [spec 28](28-fotos-de-la-comunidad.md) no se aprobó justamente por eso: publicaba fotos sin
un filtro ni un responsable.

Los productos del comercio llegan con la spec 46. Esta spec arma **el motor** para que la 46 solo tenga que poner el
botón de subir:

- La Edge Function `filtro`, el primer código de servidor del proyecto con secretos.
- Los buckets de fotos pendientes y publicadas, y el registro de cada foto con su autor.
- La cola de revisión manual, **a cargo del dueño del comercio** en `/comercio/fotos`: lo que el filtro no puede
  decidir lo decide el comercio, no el administrador de El Changuito.
- Un **banco de pruebas** en `/admin` para calibrar el filtro con fotos reales y de bromas.
- La responsabilidad por integrante: límite diario, suspensión de la subida y el permiso que da el dueño.
- El filtro de textos, aplicado ya al **nombre del comercio**, que el vecino va a ver en la spec 47.

Ningún servicio solo cubre todo (análisis del feature 09): omni-moderation detecta lo sexual y lo violento pero no
sabe si la foto es el producto, ni ve un gesto o un texto ofensivo escrito en la foto. Claude con visión cubre eso.

## Alcance

**Incluye:**

- **Edge Function `filtro`** (Supabase, Deno) con tres rutas: `/foto`, `/texto` y `/decidir`. Secretos
  `OPENAI_API_KEY` y `ANTHROPIC_API_KEY`.
- **Dos capas**: capa 1, OpenAI `omni-moderation-latest`; capa 2, Claude Haiku 5.5 (`claude-haiku-5-5`) con salida
  estructurada.
- **Fotos**: bucket privado `fotos-comercios-pendientes` y bucket público `fotos-comercios`; tabla `merchant_photos`
  con autor, contexto, estado, motivo y el resultado de cada capa.
- **Resultado de una foto**: aprobada (pasa al bucket público), dudosa (la revisa el dueño), rechazada (se borra el
  archivo, queda el registro) o pendiente (el filtro no respondió: la revisa el dueño).
- **Fotos** en `/comercio` (`/comercio/fotos`, solo el dueño): **Por revisar** (Aprobar, Rechazar), **Publicadas**
  (Retirar) y **Retiradas**. Inicio avisa cuántas hay por revisar.
- **Textos**: el nombre del comercio al solicitar el alta y al editarlo, por las dos capas. La base exige un
  veredicto reciente del filtro para guardarlo.
- **Responsabilidad por integrante**: hasta 50 fotos por día; 3 rechazos seguidos suspenden la subida del empleado;
  el dueño da o saca **Puede subir fotos** en Equipo.
- **`/admin`**: **Probar el filtro** (foto o texto, sin guardar nada), **Fotos publicadas** (Retirar, como último
  recurso) y la marca de un dueño con 3 rechazos seguidos. El admin de El Changuito no aprueba fotos.
- **Equipo e Inicio** de `/comercio`: el permiso y el aviso de suspensión.
- Párrafo en `/privacidad`: las fotos y los nombres se mandan a OpenAI y a Anthropic para filtrarlos.

**Fuera de alcance (para otras specs):**

- Subir fotos desde `/comercio` y la lista de fotos para todo el equipo, con su estado y motivo: spec 46.
- Delegar la revisión de fotos en un empleado: solo el dueño revisa.
- Productos y precios del comercio, y el filtro de sus nombres y descripciones: spec 46.
- Mostrar las fotos y el comercio en la consulta: spec 47.
- **"Denunciar"** foto o precio: spec 47 (hasta entonces nada del comercio se ve en la consulta).
- Filtro de las condiciones de una promoción: spec 50.
- **Términos de uso para comercios** (licencia de las fotos, responsabilidad por lo publicado): spec 46.
- Filtrar el apodo en el equipo: solo lo ven los integrantes.
- Filtrar las fotos propias del vecino (spec 27): siguen privadas.
- Elegir el modelo de Claude desde la app o compararlos en el banco de pruebas: Haiku 5.5 fijo.
- Avisos por mail o push al dueño o al admin.
- Borrar los archivos de un comercio dado de baja definitiva.

## Reglas

### Capas y veredicto de una foto

1. **Capa 1, omni-moderation**: recibe la foto y el texto del contexto. Si marca `flagged`, la foto queda
   **rechazada** con el motivo `contenido_no_permitido` y no se llama a la capa 2.
2. **Capa 2, Claude Haiku 5.5**: recibe la foto y el contexto (nombre, marca, presentación y EAN si lo hay). Devuelve
   con salida estructurada `veredicto` (`aprobada`, `dudosa` o `rechazada`), `motivo` (si rechaza) y `detalle` (una
   frase en español, hasta 200 caracteres, para quien revisa). Busca: que sea un producto y coincida con el contexto;
   personas, gestos, texto ofensivo escrito en la foto, símbolos de odio, memes y capturas de pantalla; foto
   borrosa, oscura o cortada.
3. **Combinación** (función pura `combinePhotoVerdict`):
   - alguna capa rechaza → **rechazada**;
   - si no, alguna capa falló (error, sin clave o más de 20 s) → **pendiente**;
   - si no, la capa 2 dice dudosa → **dudosa**;
   - si no → **aprobada**.

| Estado | Archivo | Qué ve quién |
|---|---|---|
| `aprobada` | Se copia a `fotos-comercios` (público) y se borra de pendientes | Publicada (se muestra desde la spec 47) |
| `dudosa` | Queda en `fotos-comercios-pendientes` | Por revisar, en Fotos de `/comercio` (dueño) |
| `pendiente` | Queda en `fotos-comercios-pendientes` | Por revisar, en Fotos de `/comercio` (dueño), con "El filtro no respondió" |
| `rechazada` | Se borra | El registro con el motivo (el equipo lo ve desde la spec 46) |
| `retirada` | Se borra del bucket público | El dueño o el admin de El Changuito la retiró después de aprobada; el dueño la ve en Retiradas |

### Quién decide

- **El filtro** aprueba y rechaza solo. Lo que rechaza queda rechazado: nadie lo puede aprobar después (el archivo
  ya no existe).
- **El dueño del comercio** decide las dudosas y las pendientes de todo su equipo, **también las suyas**, y puede
  retirar cualquier foto publicada de su comercio. Solo el dueño: no se delega en un empleado.
- **El admin de El Changuito** no aprueba ni rechaza fotos. Puede **retirar** una foto publicada de cualquier
  comercio, como último recurso ante algo inapropiado que el comercio aprobó, sin tener que suspender todo el
  comercio (spec 44).
- El dueño decide solo con el comercio `activo`. En `suspendido` y `baja`, Fotos queda de solo lectura.

### Motivos de rechazo

| Valor | Texto que ve el comercio |
|---|---|
| `no_es_el_producto` | No parece el producto |
| `contenido_no_permitido` | Contenido no permitido |
| `mala_calidad` | La foto no se ve bien |

El dueño o el admin elige uno de los tres al rechazar o retirar.

### Quién sube y límites

- `/foto` en modo **comercio** acepta solo a un integrante de un comercio `activo` con **Puede subir fotos**.
  Errores, con el texto tal cual: "Tu comercio no está activo", "No tenés permiso para subir fotos", "Tu subida de
  fotos está suspendida".
- **Hasta 50 fotos por día** por integrante, contando todas las subidas desde las 0 h de Argentina
  (`America/Argentina/Buenos_Aires`): "Llegaste al límite de 50 fotos por día. Seguí mañana."
- La foto llega comprimida desde el teléfono con `compressPhoto` de la spec 27 (JPEG, hasta 800 px, sin EXIF). La
  función rechaza lo que no sea JPEG (por sus primeros bytes) o pase de 300 KB.
- **Contexto**: nombre obligatorio (1 a 80 caracteres), marca (hasta 40), presentación (hasta 30) y EAN (GTIN-13
  válido), opcionales.
- Cada foto guarda `uploaded_by`. Si el autor deja el comercio, la foto sigue siendo del comercio.

### Rechazos seguidos y suspensión

- Cuentan como rechazo: una rechazada por el filtro, una dudosa o pendiente que el dueño rechaza, y una aprobada que
  el dueño o el admin de El Changuito retira. Una aprobada (por el filtro o por el dueño) vuelve la cuenta a cero.
  Una pendiente por falla no suma.
- Con **3 rechazos seguidos**:
  - **empleado**: pierde **Puede subir fotos** y queda la fecha de la suspensión;
  - **dueño**: no se suspende solo; su comercio aparece en Comercios de `/admin` con "El dueño tiene 3 fotos
    rechazadas seguidas". El admin de El Changuito decide si suspende el comercio (spec 44).
- El dueño devuelve el permiso con **Puede subir fotos** en Equipo: la cuenta vuelve a cero y se borra la fecha.
- Un trigger sobre `merchant_photos` actualiza la cuenta del autor cuando cambia el estado, si el autor sigue en el
  comercio.

### Textos

- `/texto` recibe `{ kind: 'nombre_comercio', text }` (el texto, sin espacios de más, de 1 a 60 caracteres).
- Las dos capas: omni-moderation con el texto y Claude Haiku 5.5, que conoce los insultos del lunfardo y decide si
  el texto es un nombre de comercio aceptable.
- Combinación (`combineTextVerdict`): alguna capa rechaza → `rechazado`; si no, alguna falló → `sin_revisar`; si no →
  `aprobado`.
- La función anota cada veredicto en `moderation_texts` (solo ella escribe ahí).
- `request_merchant_store` y `update_merchant_store` (si cambia el nombre) exigen una fila de ese usuario, para ese
  `kind` y ese texto, de los últimos 15 minutos y no rechazada:
  - rechazada: "Ese nombre no está permitido. Elegí otro.";
  - sin fila: "Falta revisar el nombre. Probá de nuevo.".
- `sin_revisar` deja guardar (el admin ve el nombre en Solicitudes y en Cambios por revisar) y marca el comercio
  con `name_check = 'sin_revisar'`. El admin ve "El filtro no revisó el nombre".
- Hasta **30 revisiones de texto por hora** por usuario: "Probaste muchos nombres seguidos. Esperá un rato.".
- El formulario de Local (`MerchantStoreForm`) llama a `/texto` antes de guardar y muestra el rechazo junto al campo
  nombre (`role="alert"`). Si la función no responde (sin conexión), "No se pudo revisar el nombre. Revisá la
  conexión.".
- Los comercios creados antes de esta spec quedan con `name_check` vacío y sin marca.

### `/admin`

Dos secciones nuevas, además de las de la spec 44. El admin de El Changuito no tiene cola de fotos por revisar.

- **Probar el filtro** (modo **prueba**, solo admin): no sube archivos ni crea filas.
  - Foto: elegir una foto (se comprime igual que en el teléfono), nombre, marca, presentación y EAN, y **Probar**.
    Muestra la capa 1 (marcada o no, y sus categorías), la capa 2 (veredicto, motivo y detalle), el resultado
    combinado y el tiempo de cada capa.
  - Texto: escribir un nombre y **Probar**. Muestra lo mismo para el texto.
  - Mientras espera: "Revisando…".
- **Fotos publicadas**: las últimas 50 `aprobada` de todos los comercios (por el filtro o por su dueño), con la foto,
  el contexto, el comercio, el apodo del autor y quién la aprobó ("El filtro" o "El dueño"). **Retirar** (elegir el
  motivo y confirmar con `ConfirmDialog`: "La foto deja de publicarse y se borra. El comercio ve que la retiró El
  Changuito.").
- En **Comercios**: "El dueño tiene 3 fotos rechazadas seguidas" y "El filtro no revisó el nombre" cuando
  corresponde.
- Errores junto al botón (`role="alert"`); "Cargando…" y "No se pudo cargar" con **Reintentar**, como en la
  spec 44.

### Fotos (`/comercio/fotos`, solo el dueño)

- Nueva pestaña **Fotos** en el menú de `/comercio` (Inicio, Local, Equipo, Fotos), visible **solo para el dueño**.
  Un empleado que entra por la URL ve "Las fotos las revisa el dueño del comercio.". La spec 46 la abre a todo el
  equipo con la lista de fotos de cada uno.
- **Por revisar (N)**: `dudosa` y `pendiente` del comercio, la más vieja primero. Cada una con la foto (URL firmada
  del bucket privado), el contexto, el apodo del autor ("Vos" si es del dueño, "Ex integrante" si ya no está), la
  fecha y lo que dijo el filtro (el `detalle` de Claude, o "El filtro no respondió"). **Aprobar** y **Rechazar**
  (elegir el motivo). Vacía: "No hay fotos por revisar."
- **Publicadas**: las `aprobada` del comercio, la más nueva primero, con el autor y quién la aprobó. **Retirar**
  (elegir el motivo y confirmar con `ConfirmDialog`: "La foto deja de publicarse y se borra.").
- **Retiradas**: las últimas 20 `retirada`, con el motivo y quién la retiró ("Vos" o "El Changuito").
- Errores junto al botón (`role="alert"`); "Cargando…" y "No se pudo cargar" con **Reintentar**; sin conexión, "No se
  pudo guardar. Revisá la conexión.", como en la spec 44.
- **Inicio del dueño**: con fotos por revisar, "N foto(s) por revisar" con link a Fotos.

### Equipo e Inicio (`/comercio`)

- **Dueño**, en cada empleado de Integrantes: interruptor **Puede subir fotos** (44 px, `role="switch"`). Si está
  suspendido: "Subida suspendida: 3 fotos rechazadas seguidas" (ámbar, con texto, no solo color). Volver a darle el
  permiso lo reactiva.
- **Empleado**, en su propia fila: "Podés subir fotos", "El dueño te sacó el permiso de subir fotos" o "Tu subida de
  fotos está suspendida: 3 fotos rechazadas seguidas. Hablá con el dueño.".
- **Inicio del dueño**: con algún empleado suspendido, "N integrante(s) con la subida de fotos suspendida" con link
  a Equipo.
- El interruptor se ve solo con el comercio `activo`; en `suspendido` y `baja`, el permiso se muestra de solo
  lectura.

### Costo y cómo suspender Claude

- omni-moderation es gratis; Claude Haiku 5.5 cuesta ~US$ 0,0003 por foto y fracciones de centavo por nombre.
- Se pone un **límite de gasto mensual** en la consola de Anthropic: al llegar al límite, la API deja de responder y
  el filtro sigue como si la capa 2 fallara.
- **Suspender Claude** es borrar el secreto (`supabase secrets unset ANTHROPIC_API_KEY`), sin desplegar código:
  - las fotos que omni-moderation no rechaza quedan **pendientes** y las revisa el dueño de cada comercio en Fotos;
  - los nombres se guardan con `sin_revisar` y el admin ve la marca.
- Para volver a usarlo, se carga de nuevo el secreto. Los dos comandos quedan en `supabase/CLAUDE.md`.

### `/privacidad`

En "Si tenés un comercio": las fotos y los nombres que publica el comercio pasan por un filtro automático; para eso
se mandan a OpenAI y a Anthropic, que no los usan para entrenar sus modelos según sus condiciones para la API; cada
foto guarda quién la subió; las rechazadas se borran y queda solo el motivo.

## Modelo de datos

### Supabase (migración nueva `supabase/migrations/<fecha>_filtro.sql`)

```sql
alter table public.merchant_members
  add column can_upload_photos       boolean     not null default true,
  add column photo_rejections_in_row integer     not null default 0,
  add column photo_suspended_at      timestamptz;

alter table public.merchant_stores
  add column name_check text check (name_check in ('aprobado', 'sin_revisar'));

create table public.merchant_photos (
  id            uuid        primary key default gen_random_uuid(),
  store_id      uuid        not null references public.merchant_stores (id) on delete cascade,
  uploaded_by   uuid        references auth.users (id) on delete set null,
  product_name  text        not null check (char_length(product_name) between 1 and 80),
  brand         text        check (char_length(brand) <= 40),
  presentation  text        check (char_length(presentation) <= 30),
  ean           text        check (ean ~ '^[0-9]{13}$'),
  status        text        not null default 'pendiente'
                check (status in ('pendiente', 'aprobada', 'dudosa', 'rechazada', 'retirada')),
  reason        text        check (reason in ('no_es_el_producto', 'contenido_no_permitido', 'mala_calidad')),
  filter_result jsonb,       -- { capa1: {...}, capa2: {...}, error?: string, ms: {...} }
  created_at    timestamptz not null default now(),
  decided_at    timestamptz,
  decided_by    uuid        references auth.users (id) on delete set null,  -- null: el filtro
  decided_as    text        check (decided_as in ('filtro', 'owner', 'admin'))  -- "El filtro", "Vos" / "El dueño", "El Changuito"
);
create index merchant_photos_author_day on public.merchant_photos (uploaded_by, created_at);
create index merchant_photos_store on public.merchant_photos (store_id, status, created_at);

create table public.moderation_texts (
  id         uuid        primary key default gen_random_uuid(),
  user_id    uuid        not null references auth.users (id) on delete cascade,
  kind       text        not null check (kind in ('nombre_comercio')),
  text       text        not null check (char_length(text) between 1 and 60),
  verdict    text        not null check (verdict in ('aprobado', 'rechazado', 'sin_revisar')),
  result     jsonb,
  created_at timestamptz not null default now()
);
create index moderation_texts_lookup on public.moderation_texts (user_id, kind, created_at desc);
```

- RLS activado en las dos tablas nuevas **sin permisos directos**: la Edge Function escribe con la clave de servicio
  y la app lee con funciones `security definer` con `set search_path = ''`, como en la spec 44.
- **Buckets**: `fotos-comercios-pendientes` (privado) y `fotos-comercios` (público), los dos con `file_size_limit`
  307200 y `allowed_mime_types` `image/jpeg`. Ruta `<store_id>/<photo_id>.jpg`. Solo la Edge Function sube y borra.
  Una política de `select` en `storage.objects` deja al **dueño** leer las pendientes de la carpeta de su comercio
  (`public.is_merchant_owner((storage.foldername(name))[1]::uuid)`) para pedir URLs firmadas. El admin de El
  Changuito no lee las pendientes. El bucket público se sube con `cacheControl` de 1 hora.
- `public.is_merchant_owner(store_id)`: `true` si el usuario es el dueño de ese comercio (`security definer`).
- Trigger `merchant_photos_after_decision` (`after update of status`): suma o reinicia
  `photo_rejections_in_row` del autor y, en un empleado que llega a 3, pone `can_upload_photos = false` y
  `photo_suspended_at = now()`.

### Funciones de la base

| Función | Quién | Qué hace |
|---|---|---|
| `my_merchant_store()` | Integrante | Suma `canUploadPhotos` y `photoSuspendedAt` de cada integrante (el dueño los ve de todos; el empleado, los suyos) |
| `set_member_photo_upload(user_id, allowed)` | Dueño, comercio `activo` | Da o saca el permiso a un empleado; al darlo, cuenta en cero y sin fecha de suspensión |
| `request_merchant_store(...)`, `update_merchant_store(...)` | Dueño | Exigen el veredicto de `moderation_texts` para el nombre y guardan `name_check` |
| `admin_merchant_stores()` | Admin | Suma `ownerPhotoRejections` (3 o más) y `nameCheck` |
| `my_merchant_photos()` | Dueño | Las fotos de su comercio en tres listas: por revisar (`dudosa` y `pendiente`, la más vieja primero), publicadas (`aprobada`, la más nueva primero) y las últimas 20 retiradas; con contexto, apodo del autor (o vacío), `detalle` del filtro, `decided_as` y la cantidad por revisar. Error para un empleado |
| `admin_recent_photos()` | Admin | Las últimas 50 `aprobada` de todos los comercios, con comercio, autor y `decided_as` |

Las decisiones sobre fotos (Aprobar, Rechazar y Retirar del dueño; Retirar del admin) pasan por la ruta `/decidir`
de la Edge Function, porque mueven y borran archivos de Storage.

### Edge Function `supabase/functions/filtro/`

| Ruta | Quién | Entrada | Salida |
|---|---|---|---|
| `POST /filtro/foto` | Integrante (modo `comercio`) o admin (modo `prueba`) | `multipart/form-data`: `file`, `name`, `brand?`, `presentation?`, `ean?`, `mode` | `{ id?, status, reason?, result }` (`id` solo en modo comercio; `result` con el detalle de cada capa solo en modo prueba) |
| `POST /filtro/texto` | Cualquier usuario con sesión (modo `prueba`: admin, sin anotar) | `{ kind, text, mode }` | `{ verdict, result? }` |
| `POST /filtro/decidir` | Dueño del comercio de la foto (`activo`): `aprobar` y `rechazar` una `dudosa` o `pendiente`, `retirar` una `aprobada`. Admin de El Changuito: solo `retirar` | `{ photoId, action: 'aprobar' \| 'rechazar' \| 'retirar', reason? }` | `{ status }` |

- `verify_jwt = true` en `supabase/config.toml`. La función identifica al usuario con su JWT y usa la clave de
  servicio (variables que Supabase pone solas) para Storage y las tablas.
- CORS para los orígenes de la app (producción, previews de Vercel y `localhost:4200`).
- Errores con `{ error: '<texto en español>' }` y el código HTTP que corresponda.
- Sin `OPENAI_API_KEY` o `ANTHROPIC_API_KEY`, esa capa cuenta como falla: las fotos quedan pendientes y los textos
  `sin_revisar`.

Código:

- `supabase/functions/filtro/index.ts`: rutas, autenticación, Storage y llamadas a los servicios (Deno).
- `supabase/functions/_shared/filtro-reglas.ts`: lógica pura, sin APIs de Deno: `combinePhotoVerdict`,
  `combineTextVerdict`, `validatePhotoContext`, `isJpeg`, `argentinaDayStart`, el prompt y el esquema de salida de
  Claude y `parseClaudeVerdict`. Con tests en `filtro-reglas.test.ts`.
- `vitest.config.ts` suma `supabase/functions/**/*.test.ts`. `tsconfig.json` y ESLint excluyen
  `supabase/functions/filtro/` (Deno), no `_shared/`.

### En la app

```typescript
// src/lib/filtro.ts
export type PhotoStatus = 'pendiente' | 'aprobada' | 'dudosa' | 'rechazada' | 'retirada';
export type RejectReason = 'no_es_el_producto' | 'contenido_no_permitido' | 'mala_calidad';
export type TextVerdict = 'aprobado' | 'rechazado' | 'sin_revisar';

export interface PhotoContext {
  name: string;
  brand?: string;
  presentation?: string;
  ean?: string;          // GTIN-13
}
```

- `REJECT_REASONS` (valor y texto), `MAX_PHOTOS_PER_DAY = 50`, `MAX_REJECTIONS_IN_ROW = 3`.
- Llamadas con `supabase.functions.invoke`: `filterPhoto(file, context, mode)`, `filterText(kind, text, mode)` y
  `decidePhoto(photoId, action, reason)`. Sin tests (como `merchant.ts`).
- `src/lib/merchant.ts`: `MerchantMember` suma `canUploadPhotos` y `photoSuspendedAt?`; `setMemberPhotoUpload` y
  `myMerchantPhotos`.
- `src/lib/merchant-admin.ts`: `adminRecentPhotos` y los campos nuevos de los comercios.
- `src/app/comercio/fotos/` con `page.tsx` y su componente cliente; `MerchantNav` suma **Fotos** solo para el dueño.
- Ningún dato nuevo en `localStorage` ni en el store de Zustand.

## UI/UX

```
┌ Administración ──────────────────────────────────┐
│ Probar el filtro                                 │
│  [ Elegir foto ]  Nombre [__________]            │
│  Marca [______]  Presentación [____]  [ Probar ] │
│  Capa 1: sin marcas · 0,4 s                      │
│  Capa 2: dudosa — "Se ve una mano tapando la     │
│          etiqueta" · 2,1 s                       │
│  Resultado: dudosa                               │
└──────────────────────────────────────────────────┘

┌ [logo] Changuito Comercios ── Almacén Don Pepe ┐
│ Por revisar (2)                                │
│  [foto]  Pan de campo                          │
│          Subida por Juan · 12/12/2026 10:31    │
│          Filtro: "No se ve el producto"        │
│          [ Aprobar ]  [ Rechazar ]             │
│ Publicadas (14)                                │
│  [foto]  Yerba Playadito 1 kg · El filtro      │
│          [ Retirar ]                           │
├────────────────────────────────────────────────┤
│  Inicio     Local     Equipo     Fotos         │
└────────────────────────────────────────────────┘
```

- El diseño de Fotos en `/comercio`, de las secciones nuevas de `/admin` y del interruptor de Equipo se hace con `/frontend-design` y
  `/ui-ux-pro-max`, con los tokens de la spec 19 y las clases de `globals.css`.
- Veredictos con color y texto: aprobada verde, dudosa y pendiente ámbar, rechazada y retirada rojo.
- Las fotos con `<img>` común, `loading="lazy"` y `referrerPolicy="no-referrer"`, nunca `next/image`.
- Íconos de `lucide-react` con `aria-hidden="true"`; botones de 44 px; 375 px sin scroll horizontal.

## Plan de implementación

1. **Migración `<fecha>_filtro.sql`**: columnas nuevas, `merchant_photos`, `moderation_texts`, buckets,
   `is_merchant_owner` y la política del dueño, trigger de rechazos seguidos, `set_member_photo_upload`,
   `my_merchant_photos`, `admin_recent_photos` y los campos nuevos de `my_merchant_store` y `admin_merchant_stores`. **Sin** exigir todavía el veredicto del
   nombre. Prueba con SQL: insertar fotos y cambiar su estado suspende a un empleado al tercer rechazo y no al dueño.
2. **`supabase/functions/_shared/filtro-reglas.ts`** con sus tests; `vitest.config.ts`, `tsconfig.json` y ESLint
   ajustados. `npm run lint`, `npm test` y `npm run build` sin errores.
3. **Edge Function, ruta `/texto`** y `/foto` en modo **prueba**; `[functions.filtro]` en `supabase/config.toml`;
   secretos con `supabase secrets set`; límite de gasto mensual en la consola de Anthropic; despliegue con `supabase functions deploy filtro`. Prueba con `curl` y el
   JWT de una cuenta admin: un nombre aceptable, un insulto y una foto de un producto.
4. **`/foto` en modo comercio y `/decidir`**: permisos, límite diario, buckets, veredicto y las decisiones del dueño
   y del admin. Prueba con `curl` y una cuenta de empleado: aprobada en el bucket público, rechazada sin archivo,
   suspensión al tercer rechazo; un empleado y el admin reciben error al aprobar.
5. **`src/lib/filtro.ts`** y **Probar el filtro** en `/admin`.
6. **Fotos** en `/comercio` (`/comercio/fotos` y la pestaña en `MerchantNav`, solo el dueño): Por revisar,
   Publicadas y Retiradas; aviso en Inicio.
7. **Fotos publicadas** en `/admin` con **Retirar**, y las dos marcas en Comercios.
8. **Equipo e Inicio**: interruptor **Puede subir fotos**, textos del empleado y aviso del dueño.
9. **Nombre del comercio**: `MerchantStoreForm` llama a `/texto` antes de guardar; migración nueva que hace que
   `request_merchant_store` y `update_merchant_store` exijan el veredicto y guarden `name_check`. Se aplica
   **después** de desplegar la función.
10. **`/privacidad`**: el párrafo del filtro.
11. **Documentación**: tablas, buckets, funciones, Edge Function, secretos y despliegue en `supabase/CLAUDE.md`;
    subsistema del filtro en `docs/arquitectura.md`; Fotos, `/admin` y Equipo en `docs/funcionalidades.md`; archivos
    nuevos en `docs/estructura.md`; la ruta `/comercio/fotos`, Edge Functions en el stack y los secretos en las
    variables de la documentación general; spec 45 hecha, la pregunta abierta del modelo resuelta y la revisión a
    cargo del dueño en el feature 09.

## Criterios de aceptación

- [ ] **Probar el filtro** con la foto de un producto y su nombre muestra las dos capas y el resultado "aprobada".
- [ ] **Probar el filtro** con una captura de pantalla o un meme devuelve "rechazada" o "dudosa", nunca "aprobada".
- [ ] **Probar el filtro** con una foto del producto y un nombre de otro producto devuelve "rechazada" (No parece el
  producto) o "dudosa".
- [ ] **Probar el filtro** no crea filas en `merchant_photos` ni archivos en los buckets.
- [ ] Una cuenta sin rol admin recibe un error al llamar a `/foto` en modo prueba.
- [ ] Un empleado recibe un error al llamar a `/decidir`, y el admin de El Changuito recibe un error al aprobar o
  rechazar.
- [ ] La pestaña **Fotos** aparece solo para el dueño; un empleado que entra a `/comercio/fotos` ve "Las fotos las
  revisa el dueño del comercio.".
- [ ] Un empleado no puede pedir la URL firmada de una foto pendiente; el dueño de otro comercio tampoco.
- [ ] Un empleado de un comercio activo sube una foto (con `curl`) y queda una fila con su `uploaded_by`.
- [ ] Una foto aprobada está en `fotos-comercios` y se abre por su URL pública sin sesión; no queda en pendientes.
- [ ] Una foto rechazada no tiene archivo en ningún bucket y su fila tiene estado y motivo.
- [ ] Con `ANTHROPIC_API_KEY` borrada, una foto queda `pendiente` y aparece en Por revisar del dueño con "El filtro
  no respondió".
- [ ] Con una foto dudosa, Inicio del dueño muestra "1 foto por revisar" con link a Fotos.
- [ ] La foto 51 del día de un integrante recibe "Llegaste al límite de 50 fotos por día. Seguí mañana.".
- [ ] Un integrante de un comercio `suspendido` recibe "Tu comercio no está activo".
- [ ] Al tercer rechazo seguido, el empleado pierde **Puede subir fotos**, ve "Tu subida de fotos está suspendida…" y
  el dueño ve el aviso en Inicio y en Equipo.
- [ ] Una foto aprobada entre dos rechazos reinicia la cuenta: con rechazo, aprobada y rechazo, el empleado no queda
  suspendido.
- [ ] Al tercer rechazo seguido del dueño, su comercio muestra "El dueño tiene 3 fotos rechazadas seguidas" en
  `/admin` y el dueño puede seguir subiendo.
- [ ] El dueño devuelve **Puede subir fotos** y el empleado vuelve a subir.
- [ ] El dueño aprueba una dudosa de un empleado y pasa al bucket público; rechaza otra y se borra su archivo.
- [ ] El dueño aprueba una dudosa suya y queda publicada con "Vos" como quien la aprobó.
- [ ] El dueño retira una publicada: deja de abrirse por su URL pública (pasada la caché), aparece en Retiradas con
  "Vos" y suma un rechazo al autor.
- [ ] El admin de El Changuito retira una publicada desde **Fotos publicadas**: el dueño la ve en Retiradas con "El
  Changuito" y el motivo, y suma un rechazo al autor.
- [ ] Con el comercio `suspendido`, Fotos se ve sin **Aprobar**, **Rechazar** ni **Retirar**.
- [ ] Solicitar un comercio con un insulto como nombre muestra "Ese nombre no está permitido. Elegí otro." junto al
  campo y no lo crea.
- [ ] Llamar a `request_merchant_store` desde el navegador sin pasar por `/texto` falla con "Falta revisar el
  nombre. Probá de nuevo.".
- [ ] Con `ANTHROPIC_API_KEY` borrada, una foto que omni-moderation no rechaza queda `pendiente` y un nombre se
  guarda con `sin_revisar`, sin desplegar código; al volver a cargar la clave, el filtro usa Claude de nuevo.
- [ ] Con las dos claves borradas, el nombre se guarda y el comercio aparece en `/admin` con "El filtro no revisó el
  nombre".
- [ ] La revisión de texto 31 de la hora de un usuario recibe "Probaste muchos nombres seguidos. Esperá un rato.".
- [ ] `/privacidad` dice que las fotos y los nombres del comercio se mandan a OpenAI y a Anthropic para filtrarlos.
- [ ] Fotos, las secciones nuevas de `/admin` y Equipo se ven sin scroll horizontal a 375 px.
- [ ] `npm run lint`, `npm test` y `npm run build` sin errores ni warnings.

## Decisiones

- **Motor y banco de pruebas en esta spec; subir desde `/comercio`, en la 46** (elegido por el usuario). La 46 solo
  pone el botón. Descartado: una sección "Fotos" en `/comercio` sin productos (UI que puede quedar huérfana) y unir
  la 45 con la 46 (spec demasiado grande).
- **Dos capas: omni-moderation y Claude** (elegido por el usuario, como propuso el feature 09). Una segunda opinión
  independiente y gratis antes de Claude. Costo aceptado: dos claves, dos proveedores que ven los datos y dos puntos
  de falla. Descartado: solo Claude.
- **Claude Haiku 5.5 fijo** (elegido por el usuario), ~US$ 0,0003 por foto. Descartado: Opus 5.5 y un modelo
  configurable comparado en el banco de pruebas.
- **Claude se usa en fotos y textos, y se suspende si el costo sube mucho** (elegido por el usuario). Suspender es
  borrar el secreto: todo va a la revisión del dueño sin tocar el código. Descartado: un filtro sin costo solo con
  omni-moderation (no ve si la foto es el producto, ni memes, gestos o texto ofensivo en la foto).
- **Edge Function de Supabase** (elegido): tiene la clave de servicio para mover archivos entre buckets sin
  exponerla. Descartado: route handler de Next (habría que cargar `service_role` en Vercel).
- **Una sola función con tres rutas** (`/foto`, `/texto`, `/decidir`): un despliegue y el código compartido en un
  lugar.
- **Lo aprobado se publica; a mano solo dudosas y pendientes** (elegido por el usuario). **Retirar** cubre lo que
  se escapa. Descartado: revisar todo a mano en el piloto, y solo automático sin cola.
- **La revisión manual es del dueño del comercio, no del admin de El Changuito** (elegido por el usuario): la
  responsabilidad por lo que publica el comercio es del comercio, y la revisión no depende de que El Changuito
  tenga tiempo. Descartado: la cola en `/admin` (la primera versión de esta spec) y un esquema mixto (el dueño
  revisa las de sus empleados y el admin las del dueño).
- **El dueño decide también sus propias dudosas** (elegido por el usuario): coherente con que el responsable sea el
  comercio. Lo que el filtro rechaza no lo puede aprobar nadie. Descartado: rechazar sola una dudosa del dueño.
- **Solo el dueño revisa, sin delegar** (elegido por el usuario): un solo responsable y un permiso menos. Delegar en
  un empleado puede ir en otra spec si un comercio lo pide.
- **El admin de El Changuito conserva Probar el filtro, Retirar y la marca del dueño** (elegido por el usuario):
  Retirar es el último recurso ante algo inapropiado que el comercio aprobó, sin suspender todo el comercio. El
  admin no lee las pendientes: no participa de la revisión.
- **Fotos en una pestaña propia de `/comercio`** (elegido por el usuario): Por revisar, Publicadas y Retiradas, solo
  para el dueño. La 46 la abre a todo el equipo. Descartado: una sección en Inicio (queda chica con los productos).
- **Retiradas con quién la retiró** ("Vos" o "El Changuito"): el dueño se entera de que El Changuito sacó una foto
  sin avisos por mail ni push.
- **Si el filtro no responde, la foto queda pendiente y la revisa el dueño** (elegido por el usuario): nada se
  publica sin revisión. Descartado: rechazar y pedir reintentar.
- **La rechazada se borra; queda el registro** (elegido por el usuario): no se guarda contenido obsceno ni ajeno.
  Descartado: conservarla 30 días (necesita una limpieza programada).
- **50 fotos por día y 3 rechazos seguidos** (elegido por el usuario). El dueño no se suspende solo: se marca para
  el admin, que es quien puede suspender el comercio.
- **Cuentan los rechazos del filtro y del dueño, y las retiradas; una aprobada reinicia** (elegido por el usuario).
  Las fallas del servicio no son culpa del autor.
- **Responsabilidad por integrante en esta spec** (elegido por el usuario): la función ya acepta fotos de los
  integrantes y la 46 solo agrega el botón.
- **Tres motivos de rechazo fijos** (elegido por el usuario): textos claros para el comercio y sin texto libre que
  revisar.
- **El equipo no ve sus fotos hasta la 46** (elegido por el usuario): la lista para todos va con los productos. El
  dueño ya las ve en esta spec porque las revisa.
- **Filtro de textos, por ahora solo el nombre del comercio** (elegido por el usuario): es el único texto del
  comercio que va a ver el vecino. El apodo lo ve solo el equipo.
- **Textos por las dos capas; si fallan, se guarda** (elegido por el usuario): el admin ya ve el nombre en
  Solicitudes y en Cambios por revisar, y la marca "El filtro no revisó el nombre" le avisa.
- **La base exige el veredicto del nombre** (elegido por el usuario): `moderation_texts`, escrita solo por la Edge
  Function, con 15 minutos de validez. Saltear la app no sirve. Descartado: que solo la app llame al filtro.
- **30 revisiones de texto por hora por usuario**: acota el costo si alguien llama a `/texto` en un bucle; alcanza
  para probar varios nombres al solicitar el alta.
- **Banco de pruebas sin guardar nada** (elegido por el usuario): calibra el filtro sin ensuciar la cola ni los
  buckets.
- **"Denunciar" en la 47 y términos para comercios en la 46** (elegido por el usuario): hasta la 47 nada del
  comercio se ve en la consulta.
- **Estado `retirada`**, que el feature 09 no tenía: distingue una foto que estuvo publicada de una que nunca lo
  estuvo.
- **La foto se comprime en el teléfono con `compressPhoto` de la spec 27**: menos datos, sin EXIF y el mismo tamaño
  máximo que el bucket.

Tomadas al implementar:

- **`my_merchant_store` suma `photosToReview`** (solo el dueño) para el aviso de Inicio, sin pedir todas las fotos.
- **El dueño siempre puede subir**: `can_upload_photos` y la suspensión son solo de los empleados.
- **La fila se crea `pendiente` antes de filtrar**: cuenta para el límite del día aunque el filtro no responda; si
  falla la subida del archivo, se borra.
- **La aprobada por el filtro va directo al bucket público**, sin pasar por pendientes.
- **El nombre se normaliza igual en la app, la función y la base** (espacios de los extremos fuera y los de adentro
  juntos), y la base guarda ese nombre: el texto revisado y el guardado son el mismo.
- **El formulario reusa un veredicto de hace menos de 10 minutos** para el mismo nombre: reintentar después de un
  error de conexión no gasta otra revisión.

Correcciones de la revisión de seguridad (migración `20261228000000_filtro_seguridad.sql` y la Edge Function):

- **Salir y volver no levanta la suspensión**: el estado de fotos de un empleado que sale o al que sacan queda en
  `merchant_photo_strikes` y lo recupera si vuelve al mismo comercio. Los rechazos de sus fotos que el dueño decide
  después de que salió también se suman ahí (migración `20261228000001_filtro_suspension_fuera.sql`), y guardar ese
  estado bloquea la fila del integrante para no perder una decisión simultánea.
- **El rechazo de un nombre manda** durante los 15 minutos, aunque otra revisión del mismo nombre diga aprobado o
  sin revisar: reintentar no hace pasar un insulto.
- **Los límites se reservan antes de filtrar** (`filtro_reserve_text` y `filtro_reserve_photo`): la cuenta y el
  alta de la fila van juntas, y pedidos simultáneos no pasan los 30 textos por hora ni las 50 fotos por día.
- **La decisión del dueño gana al filtro**: si el dueño decide mientras el filtro revisa, el resultado del filtro no
  se guarda y el archivo subido se borra. Al aprobar, si otro decidió antes, se borra la copia publicada.
- **Retirar borra el archivo antes de cambiar el estado**: si el borrado falla, la foto sigue publicada y se puede
  retirar de nuevo.

## Riesgos

| Riesgo | Mitigación |
|---|---|
| omni-moderation marca un nombre legítimo ("Carnicería El Cuchillo") como violento | El banco de pruebas lo muestra antes de aplicarlo; si pasa con un comercio real, el admin lo ve y se ajusta el umbral por categoría en `filtro-reglas.ts` |
| Claude aprueba una broma que no ve (un texto chico en un rincón) | El dueño y el admin pueden **Retirar**; la retirada suma un rechazo al autor. "Denunciar" llega con la 47 |
| El dueño aprueba algo inapropiado o una foto que no es el producto (por descuido o a propósito) | El admin de El Changuito la retira desde **Fotos publicadas** y el dueño lo ve en Retiradas; la retirada suma un rechazo y, con 3 seguidos del dueño, el comercio se marca en `/admin` para suspenderlo (spec 44). "Denunciar" llega con la 47 |
| El dueño no revisa y las dudosas se acumulan | No se publica nada sin revisar; Inicio le muestra cuántas hay. Es un problema del comercio, no de la consulta |
| Con Claude suspendido, el dueño tiene que revisar todas las fotos | Es temporal y está a la vista: todas llegan a Por revisar con "El filtro no respondió" |
| Se aplica la migración que exige el veredicto del nombre antes de desplegar la función y nadie puede solicitar un comercio | El paso 9 va después del 3; el plan lo dice. Para volver atrás, la migración anterior queda sin el chequeo |
| El código Deno rompe `next build` o el lint (`Deno`, imports `npm:`) | `tsconfig.json` y ESLint excluyen `supabase/functions/filtro/`; la lógica pura vive en `_shared/` sin APIs de Deno |
| La Edge Function no se despliega con el CI | Despliegue a mano con `supabase functions deploy filtro`, documentado en `supabase/CLAUDE.md`, como las migraciones |
| Probar la función en local necesita Docker (`supabase functions serve`) | Se prueba desplegada en el proyecto con `curl` y el banco de pruebas de `/admin` |
| La baja definitiva de un comercio borra las filas pero no los archivos de los buckets | Riesgo aceptado en el piloto: los archivos sin fila se ven por la carpeta `<store_id>/` y se limpian a mano desde el panel de Supabase |
| La foto retirada sigue en la caché de la red o de un navegador | `cacheControl` de 1 hora al subirla al bucket público |
| Las fotos y los nombres salen hacia OpenAI y Anthropic | Párrafo en `/privacidad`; la foto va sin EXIF; los términos para comercios llegan con la 46 |
| El gasto de Claude crece más de lo previsto (muchos comercios o un abuso) | Límite de gasto mensual en la consola de Anthropic, 50 fotos por día por integrante, 30 textos por hora por usuario; si hace falta, se suspende Claude borrando el secreto y todo pasa a la revisión del dueño |
| El plan gratis de Storage (1 GB) | Fotos de hasta 300 KB, las rechazadas se borran y las aprobadas no tienen copia en pendientes |

## Qué **no** entra en esta spec

- Subir fotos desde `/comercio` y la lista de fotos para todo el equipo (spec 46).
- Delegar la revisión de fotos en un empleado.
- Que el admin de El Changuito apruebe o rechace fotos.
- Productos y precios del comercio, y el filtro de sus textos (spec 46).
- Fotos y comercios en la consulta del vecino (spec 47).
- "Denunciar" foto o precio (spec 47).
- Condiciones de las promociones (spec 50).
- Términos de uso para comercios (spec 46).
- Filtrar el apodo y las fotos propias del vecino.
- Elegir o comparar modelos de Claude.
- Avisos por mail o push.
- Limpiar los archivos de un comercio dado de baja definitiva.

Cada una, si llega, va en su propia spec.
