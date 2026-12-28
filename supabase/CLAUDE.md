# Base de datos (Supabase)

Tablas, funciones, Storage, Edge Functions y configuración de Auth de El Changuito. Leer antes de escribir una
migración o una consulta nueva (`src/lib/sepa.ts`, `group.ts`, `sync-remote.ts`, `photo-sync.ts`, `auth.ts`,
`merchant.ts`, `merchant-admin.ts`, `filtro.ts`). El ETL que carga las
tablas `sepa_*` está en [`scripts/sepa/CLAUDE.md`](../scripts/sepa/CLAUDE.md).

## Tablas

Precios de referencia de las grandes cadenas, de [Precios Claros (SEPA)](../docs/features/06-precios-sepa.md). Detalle
completo, reglas y números medidos en la [SPEC 08](../specs/08-base-sepa-supabase.md) (base y carga), la
[SPEC 09](../specs/09-actualizacion-diaria-sepa.md) (carga diaria) y la [SPEC 13](../specs/13-precios-por-sucursal-sepa.md)
(sucursales y precios por sucursal).

- **Uso desde la app:** solo lectura con la clave publishable de `sepa_productos`
  ([SPEC 10](../specs/10-productos-con-codigo-de-barras.md)) y de `sepa_precios` + `sepa_banderas` para el precio de
  referencia ([SPEC 12](../specs/12-precio-de-referencia-sepa.md)), y de `sepa_sucursales` +
  `sepa_precios_en_sucursales` para los comercios cercanos ([SPEC 15](../specs/15-precios-y-comercios-cercanos.md))
- **Proyecto:** `bjzeknajhrbtormkuunj` (`https://bjzeknajhrbtormkuunj.supabase.co`); el MCP de `.mcp.json` sirve para
  consultar e inspeccionar, no para aplicar migraciones
- **Tablas** (`public`, RLS con lectura pública salvo `sepa_cargas`):

| Tabla | Contenido |
|---|---|
| `sepa_banderas` | Cadenas (`id` = `comercio-bandera`, p. ej. `10-1`), sucursales y fecha de la última carga |
| `sepa_productos` | EAN (GTIN-13), descripción, marca, presentación normalizada, cantidad de banderas con precio |
| `sepa_precios` | Mínimo, mediana y máximo por EAN × bandera, sucursales que lo informan |
| `sepa_sucursales` | Sucursal (`id` = `comercio-bandera-sucursal`, p. ej. `10-1-123`): nombre, tipo, dirección, barrio, localidad, provincia (`AR-C`), `lat`/`lng` (null si no son válidas) y `pos` |
| `sepa_precios_sucursal` | Por EAN × bandera: `precios` (distintos, de menor a mayor) e `indices` (uno por sucursal en el orden de `pos`: posición en `precios`, 0 = no informa) |
| `sepa_cargas` | Registro de cada ejecución: estado `ok` / `omitida` / `error`, conteos, omitidos y detalle |
| `sepa_imagenes` | Por EAN: `url` de la imagen (`null` = se buscó y no hay), `fuente` (`off` / `preciosclaros`) y `revisado`; sin clave foránea a `sepa_productos` (spec 17) |
| `user_records` | Datos de cada usuario (spec 21): `user_id`, `collection` (`products` / `prices` / `cart` / `purchases` / `settings`), `id`, `data` (JSON del registro), `deleted`, `modified_at` (dispositivo; gana el último) y `synced_at` (servidor; cursor). RLS: cada usuario lee, crea y modifica solo sus filas; sin delete. Trigger `user_records_touch`; `delete_my_account()` borra el usuario y sus filas en cascada |
| `groups` | Grupos (spec 22): `id`, `name` (1–40), `invite_code` (único) y `created_at`. RLS sin políticas ni permisos: solo las funciones |
| `price_votes` | Votos (spec 23): `group_id`, `owner_id` (autor), `price_id`, `voter_id`, `verdict` (`ok` / `no`), `amount` (monto votado, de `user_records`), `seen` ("¿Cuánto viste?", solo con `no`), `fingerprint` (huella del precio votado) y `created_at`. RLS sin permisos: solo las funciones `vote_price`, `unvote_price`, `group_prices` (con `votes`), `pending_validations` y `my_price_votes`. Cascada desde `group_members` |
| `group_members` | Integrantes (spec 22): `group_id`, `user_id` (único: un grupo a la vez; cascada al borrar la cuenta), `nickname` (1–30), `role` (`admin` / `member`), `share_prices` y `joined_at`. Trigger `group_members_after_delete` (nuevo administrador o grupo borrado). Funciones: `create_group`, `group_preview` (también `anon`), `join_group`, `my_group`, `rename_group`, `regenerate_invite`, `remove_member`, `set_nickname`, `set_share_prices`, `leave_group` y `group_prices` |
| `merchant_stores` | Comercios de Changuito Comercios (spec 44): `name` (1–60), `rubro`, `address` (1–120), `barrio`, `lat`/`lng` (dentro de Argentina), `phone` (8–15 dígitos), `cuit` (11 dígitos con dígito verificador, opcional), `status` (`solicitado` / `rechazado` / `activo` / `suspendido` / `baja`), `status_reason` (≤ 200), `invite_code` (único), `requested_at`, `approved_at`, `status_changed_at` y `name_check` (spec 45: `aprobado` / `sin_revisar`, vacío en los comercios de antes). Trigger `merchant_stores_log_change`: con el comercio activo o suspendido, cada cambio de datos queda en `merchant_store_changes` |
| `merchant_members` | Equipo (spec 44): `store_id`, `user_id` (único: un comercio a la vez; cascada al borrar la cuenta), `role` (`owner` / `employee`, un solo dueño por comercio), `nickname` (1–30), `joined_at` y, desde la spec 45, `can_upload_photos`, `photo_rejections_in_row` y `photo_suspended_at`. Trigger `merchant_members_after_delete`: si se va el dueño, una solicitud (`solicitado` / `rechazado`) se borra y un comercio pasa a `baja` sin dueño ("Cuenta del dueño borrada") |
| `merchant_store_changes` | Cambios de datos de un comercio aprobado (spec 44): `store_id`, `changed_by`, `before` y `after` (JSON), `changed_at` y `reviewed_at` |
| `merchant_photos` | Fotos de los comercios (spec 45): `store_id`, `uploaded_by` (null si se borró la cuenta), `product_name` (1–80), `brand`, `presentation`, `ean` (GTIN-13), `status` (`pendiente` / `aprobada` / `dudosa` / `rechazada` / `retirada`), `reason` (`no_es_el_producto` / `contenido_no_permitido` / `mala_calidad`), `filter_result` (JSON de las dos capas), `created_at`, `decided_at`, `decided_by` y `decided_as` (`filtro` / `owner` / `admin`). Trigger `merchant_photos_after_decision`: una aprobada vuelve a cero la cuenta de rechazos seguidos del autor; una rechazada o retirada suma uno y, con 3, el empleado pierde `can_upload_photos` (el dueño no) |
| `moderation_texts` | Veredictos del filtro sobre textos (spec 45): `user_id`, `kind` (`nombre_comercio`), `text` (normalizado), `verdict` (`aprobado` / `rechazado` / `sin_revisar`, y `revisando` mientras la Edge Function espera al filtro), `result` y `created_at`. Solo la escribe la Edge Function |
| `merchant_photo_strikes` | Estado de fotos de un empleado que salió del comercio o lo sacaron (spec 45): `store_id`, `user_id`, `can_upload_photos`, `photo_rejections_in_row` y `photo_suspended_at`; solo si tenía rechazos o no tenía permiso. Las decisiones sobre sus fotos que llegan después de salir se suman acá (con 3, sin permiso). Al volver al mismo comercio lo recupera (trigger `merchant_members_restore_strikes`) y la fila se borra. Cascada con el comercio y con la cuenta |

- **Storage** (spec 27): bucket **privado** `fotos-propias`, JPEG de hasta 300 KB (`file_size_limit` 307200,
  `allowed_mime_types` `image/jpeg`), un archivo por foto en `<user_id>/<id>.jpg`. Políticas en `storage.objects`
  para `authenticated`: leer, subir y borrar solo la carpeta propia (`storage.foldername(name)[1] = auth.uid()`);
  sin update (cada foto nueva es un archivo nuevo). Postgres no borra archivos de Storage: los borra la app antes
  de `delete_my_account`. Fotos de los comercios (spec 45): bucket **privado** `fotos-comercios-pendientes` (dudosas
  y pendientes) y bucket **público** `fotos-comercios` (aprobadas), JPEG de hasta 300 KB, en `<store_id>/<photo_id>.jpg`.
  Solo la Edge Function sube, mueve y borra (clave de servicio); el dueño lee las pendientes de su comercio con URL
  firmada (política con `is_merchant_owner`). Las rechazadas no se guardan y las retiradas se borran
- **Precio por sucursal** (spec 13): `sepa_precios_en_sucursales(eans, sucursales)` devuelve `ean`, `sucursal` y
  `precio` de cada producto en cada sucursal que lo informa; ignora lo que pase de 20 EAN y 40 sucursales. Arreglos
  por EAN × bandera en lugar de una fila por sucursal (serían 14 millones). `pos` se asigna en cada carga por
  `id_sucursal`, y sucursales y arreglos de una bandera se escriben juntos en la misma transacción: las sucursales
  se reemplazan enteras; los arreglos, solo si cambiaron (`is distinct from`), para no dejar cada día una copia
  muerta del tamaño de la tabla.
  Coordenadas válidas: latitud entre −56 y −21, longitud entre −74 y −53, distintas de 0
- **Comercios** (spec 44): las tres tablas `merchant_*` tienen RLS sin políticas ni permisos: todo pasa por funciones
  `security definer` que validan los datos y lanzan errores en español (`raise exception`, código P0001), que la app
  muestra tal cual. Del comerciante: `request_merchant_store`, `my_merchant_store` (teléfono, CUIT y link solo para el
  dueño), `update_merchant_store`, `resend_merchant_request`, `cancel_merchant_request`, `deactivate_merchant_store`,
  `merchant_invite_preview` (también `anon`), `join_merchant_store` (hasta 10 integrantes),
  `regenerate_merchant_invite`, `remove_merchant_member` (también cambia el link), `leave_merchant_store` y
  `set_merchant_nickname`. Del admin (fallan con "No tenés acceso" sin el rol): `admin_merchant_stores`,
  `admin_merchant_changes`, `admin_set_merchant_status` (aprobar una solicitud exige la `version` de los datos que
  devuelve `admin_merchant_stores`, hash de `merchant_data_version`), `admin_assign_merchant_owner`,
  `admin_review_merchant_change` y `admin_delete_merchant_store` (baja definitiva, solo desde `baja`)
- **Filtro de fotos y textos** (spec 45): del dueño, `my_merchant_photos` (por revisar, publicadas y las últimas 20
  retiradas; un empleado recibe "Las fotos las revisa el dueño del comercio.") y `set_member_photo_upload` (dar el
  permiso también levanta la suspensión). `my_merchant_store` suma `photosToReview` (dueño) y el permiso de fotos de
  cada integrante (el empleado solo ve el suyo). Del admin, `admin_recent_photos` (las últimas 50 aprobadas) y, en
  `admin_merchant_stores`, `nameCheck` y `ownerPhotoRejections`. `request_merchant_store` y `update_merchant_store`
  (si cambia el nombre) exigen una fila de `moderation_texts` del usuario con ese nombre, de los últimos 15 minutos,
  `aprobado` o `sin_revisar`, y ningún rechazo en esa ventana ("Ese nombre no está permitido. Elegí otro." / "Falta
  revisar el nombre. Probá de nuevo."), guardan el nombre normalizado (`merchant_normalize_name`, igual que
  `normalizeText`) y ponen `name_check`. Solo para la Edge Function (`service_role`): `filtro_reserve_text` (cuenta
  las de la última hora y reserva una fila `revisando`, con un bloqueo por usuario) y `filtro_reserve_photo` (con la
  fila del integrante bloqueada, revisa comercio activo, permiso y límite del día, y crea la foto `pendiente`); sus
  errores son claves (`text_limit`, `daily_limit`, `suspended`…) que la función traduce
- **Rol admin** (spec 44): `is_admin()` lee `auth.jwt()->'app_metadata'->>'role' = 'admin'`. Se pone por SQL (el
  usuario no puede cambiar su `app_metadata`), y la persona tiene que cerrar sesión y volver a entrar para que el
  token lo traiga:

  ```sql
  update auth.users set raw_app_meta_data = raw_app_meta_data || '{"role":"admin"}' where email = '<mail>';
  ```

- **Migraciones:** `npx supabase db push --linked` (requiere `npx supabase login` y `link` la primera vez)

## Edge Functions

- **`filtro`** (spec 45, `supabase/functions/filtro/index.ts`, Deno; la lógica pura con tests en
  `supabase/functions/_shared/filtro-reglas.ts`): `POST /filtro/foto` (multipart; modo `comercio` para un integrante
  de un comercio activo con permiso, hasta 50 por día; modo `prueba` solo admin, sin guardar), `POST /filtro/texto`
  (hasta 30 por hora; modo `prueba` solo admin) y `POST /filtro/decidir` (el dueño aprueba, rechaza o retira; el admin
  solo retira). Capa 1: OpenAI `omni-moderation-latest`; capa 2: Claude Haiku 5.5 con salida estructurada. Una capa
  que falla o tarda más de 20 s deja la foto `pendiente` y el texto `sin_revisar`. `verify_jwt = true` en
  `config.toml`; CORS para producción, previews y `localhost:4200`
- **Secretos** (no van al repositorio): `npx supabase secrets set OPENAI_API_KEY=… ANTHROPIC_API_KEY=…`. Límite de
  gasto mensual en la consola de Anthropic. `SUPABASE_URL` y `SUPABASE_SERVICE_ROLE_KEY` las pone Supabase
- **Desplegar:** `npx supabase functions deploy filtro`. Orden la primera vez: migración `20261213110739_filtro.sql`,
  secretos, despliegue y, recién después, la migración `20261213110740_filtro_nombre.sql` (sin la función, nadie
  podría pedir un comercio)
- **Suspender Claude** sin desplegar código: `npx supabase secrets unset ANTHROPIC_API_KEY` (las fotos que
  omni-moderation no rechaza quedan pendientes para el dueño y los nombres se guardan `sin_revisar`). Para volver:
  `npx supabase secrets set ANTHROPIC_API_KEY=…`

## Auth

- **Cuenta (spec 21), configuración de Auth en `supabase/config.toml`** (se aplica con `npx supabase config diff` y
  `npx supabase config push`): Site URL `https://elchanguito.vercel.app`; Redirect URLs `http://localhost:4200/**`,
  la de producción y la preview de `dev` (`elchanguito-git-dev-cgermanmrs-projects.vercel.app`; **sin comodines**:
  cualquiera puede crear en Vercel un proyecto cuyo dominio encaje y recibir el código del login); código de 6
  dígitos; Google con el cliente web del proyecto "El Changuito" de Google Cloud (cuenta `elchanguito.app@gmail.com`,
  app **en producción**, redirect `https://bjzeknajhrbtormkuunj.supabase.co/auth/v1/callback`). Los secretos van en
  `supabase/.env` (ignorado), que la CLI lee sola: `SUPABASE_AUTH_EXTERNAL_GOOGLE_SECRET`. **Pendiente:** SMTP propio
  (sin él, Supabase manda el mail en inglés, solo con el link y solo a miembros de la organización, y el plan
  gratis no deja cambiar las plantillas); con él se descomentan las plantillas de `supabase/templates/`
