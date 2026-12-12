# SPEC 44 — Cuenta de comercio, local y equipo

> **Estado:** Implementado
> **Depende de:** [SPEC 21](21-cuenta-y-sincronizacion.md), [SPEC 22](22-grupos-y-precios-compartidos.md), [SPEC 32](32-identificar-version-dev.md), [SPEC 35](35-direccion-y-punto-del-comercio.md)
> **Fecha:** 2026-12-11
> **Objetivo:** Que un comerciante solicite el alta de su local desde un área `/comercio` instalable como otra app,
> que un administrador la apruebe en `/admin` y que el dueño sume a su equipo con un link de invitación.

## Por qué existe esta spec

Es la primera spec del [feature 09](../docs/features/09-el-changuito-para-comercios.md) (El Changuito para
comercios). Todo lo que viene después (filtro de fotos, precios del comercio, vidriera en la consulta, comparación
con la zona, stock, promociones, avisos y suscripción) necesita antes tres cosas que hoy no existen:

- **Un comercio identificado y aprobado**, con dirección y punto, del que alguien se hace responsable.
- **Un equipo**: el dueño y sus empleados, cada uno con su propia cuenta, sin contraseñas compartidas.
- **Un área aparte**, `/comercio`, con su layout, su menú y su manifest, que se instala en el teléfono como
  "Changuito Comercios".

Además, por primera vez la app necesita un **rol admin**: alguien tiene que aprobar las solicitudes, suspender un
comercio y decidir sobre las bajas. La [spec 28](28-fotos-de-la-comunidad.md), no aprobada, proponía el rol en
`app_metadata`; esta spec lo crea con ese mecanismo.

En esta spec el comercio **todavía no publica nada**: no carga precios (spec 46) ni aparece en la consulta
(spec 47). Lo que se arma acá es la cuenta, el local y el equipo.

## Alcance

**Incluye:**

- **Grupos de rutas**: las páginas del vecino pasan a `src/app/(consulta)/` con el layout de hoy; el layout raíz
  queda con `html`, fuentes y metadata común. Las URLs no cambian.
- **Área `/comercio`** con layout, menú (Inicio, Local, Equipo), manifest propio (`scope: /comercio`, nombre
  "Changuito Comercios") e ícono con los colores invertidos, con variantes DEV y LOCAL (spec 32).
- **Solicitud de alta**: nombre, rubro, dirección y punto en el mapa (spec 35), teléfono de contacto y CUIT
  opcional. Queda en estado **solicitado**.
- **En revisión**: el dueño corrige los datos o cancela la solicitud.
- **Rechazo con motivo**: el dueño corrige y **Envía de nuevo**, o cancela.
- **Comercio activo**: el dueño edita los datos; cada cambio queda registrado para que el admin lo revise.
- **Equipo** de hasta **10 integrantes** (contando al dueño): link de invitación permanente y regenerable, como en
  la spec 22; "Tu nombre en el comercio"; el dueño saca a un empleado; el empleado sale.
- **Un comercio a la vez** por usuario, como dueño o como empleado.
- **Baja lógica**: el dueño da de baja el comercio; los datos y el equipo se conservan. Solo el admin lo reactiva o
  le da la **baja definitiva**.
- **Borrar la cuenta del dueño** deja el comercio dado de baja y sin dueño; el admin le asigna uno nuevo para
  reactivarlo.
- **Rol admin** en `app_metadata`, puesto a mano por SQL.
- **Página `/admin`**: solicitudes (aprobar, rechazar con motivo), cambios por revisar y comercios (suspender,
  reactivar, asignar dueño, baja definitiva).
- **Entrada desde `/cuenta`**: sección **Comercio** y, para el admin, link a **Administración**. El link directo a
  `/comercio` también sirve.
- Aviso en **Borrar mi cuenta** cuando el usuario es dueño de un comercio.
- Párrafo **"Si tenés un comercio"** en `/privacidad`.

**Fuera de alcance:**

- Filtro de fotos y textos, cola de revisión de fotos, "Denunciar", permiso `canUploadPhotos` y límites por
  empleado: spec 45.
- Productos y precios del comercio: spec 46.
- El comercio en la consulta (Comercios cercanos, mapa, carrito): spec 47.
- Comparar con la zona, stock, vencimientos, promociones, seguidores y avisos: specs 48 a 51.
- Suscripción, período de prueba y cobro: spec 52.
- Términos de uso para comercios (licencia de las fotos, responsabilidad por lo publicado): con la spec 45 o 46.
- Avisos al admin cuando llega una solicitud (mail, push): el admin entra a `/admin`.
- Avisos al comerciante cuando se aprueba o se rechaza (mail, push): lo ve al entrar a `/comercio`.
- Varios comercios o varias sucursales por cuenta.
- Traspasar el comercio a otro dueño desde la app: solo el admin asigna dueño, y solo a un comercio dado de baja.
- Verificación del dueño por CUIT contra ARCA, foto de la fachada o código por correo postal.
- Invitación por mail o con link de un solo uso.
- Varios administradores con permisos distintos.

## Reglas

### Estados del comercio

| Estado | Qué significa | Cómo se llega |
|---|---|---|
| `solicitado` | Solicitud en revisión | El dueño la envía, o la vuelve a enviar después de un rechazo |
| `rechazado` | El admin la rechazó con un motivo | El admin, desde `solicitado` |
| `activo` | Aprobado | El admin aprueba (`solicitado`), reactiva (`suspendido` o `baja`, con dueño) |
| `suspendido` | El admin lo suspendió con un motivo | El admin, desde `activo` |
| `baja` | Baja lógica: datos y equipo se conservan | El dueño ("Dar de baja el comercio") desde `activo` o `suspendido`, o el borrado de la cuenta del dueño |

- **Cancelar la solicitud** (`solicitado` o `rechazado`) **borra** el comercio: nunca estuvo activo.
- **Baja definitiva** (solo el admin, solo desde `baja`) borra el comercio, su equipo y sus cambios.
- `rechazado`, `suspendido` y `baja` guardan un motivo (`status_reason`). El de `baja` lo pone la base: "Dado de baja
  por el dueño" o "Cuenta del dueño borrada".
- Cada cambio de estado actualiza `status_changed_at`. La aprobación guarda además `approved_at`.

### Un comercio a la vez

- `merchant_members.user_id` es único: un usuario está en un solo comercio, como dueño o como empleado, en
  cualquier estado (también `baja`).
- Con un comercio en `baja`, el dueño no puede pedir otro: "Tu comercio <nombre> está dado de baja. Para reactivarlo
  o darlo de baja definitiva, escribinos a elchanguito.app@gmail.com.".
- Un empleado de un comercio en `suspendido` o `baja` puede **Salir del comercio** y sumarse a otro.
- Estar en un comercio no tiene relación con estar en un grupo (spec 22): son independientes.

### Solicitud y datos del local

| Campo | Regla |
|---|---|
| **Nombre del comercio** | Obligatorio, 1 a 60 caracteres (sin espacios de más) |
| **Rubro** | Obligatorio: Almacén, Autoservicio, Verdulería, Carnicería, Fiambrería, Panadería, Dietética u Otro |
| **Dirección** | Obligatoria, 1 a 120 caracteres, con `AddressField` y sus sugerencias (spec 35) |
| **Barrio** | Opcional, hasta 60 caracteres; lo completa la sugerencia elegida |
| **Punto en el mapa** | Obligatorio, con `PointMapDialog` (spec 35); latitud entre −56 y −21, longitud entre −74 y −53 |
| **Teléfono de contacto** | Obligatorio: entre 8 y 15 dígitos, sin contar espacios, guiones, paréntesis ni `+`. Solo lo ven el dueño y el admin |
| **CUIT** | Opcional: 11 dígitos (con o sin guiones) y dígito verificador válido. Solo lo ven el dueño y el admin |
| **Tu nombre en el comercio** | Obligatorio, 1 a 30 caracteres, completado con `defaultNickname` (spec 22) |

- El formulario no usa `OtherStoreForm` ni la ubicación guardada del vecino: el área `/comercio` no hidrata el store
  de Zustand. Usa `AddressField`, `PointMapDialog` y las funciones de `store-draft.ts`.
- Errores junto a cada campo (`role="alert"`): "Escribí el nombre del comercio", "Elegí el rubro", "Escribí la
  dirección", "Marcá el punto en el mapa", "El teléfono tiene que tener entre 8 y 15 números", "El CUIT no es
  válido".
- **Enviar solicitud** crea el comercio en `solicitado` y al usuario como dueño.

### Mientras está en revisión o rechazado

- `solicitado`: "Tu solicitud está en revisión. Te vamos a contactar al <teléfono> para confirmar los datos." Se
  pueden editar los datos y **Cancelar la solicitud** (`ConfirmDialog`: "Se borran los datos del comercio.").
- `rechazado`: "Tu solicitud no fue aprobada: <motivo>". Se pueden editar los datos, **Enviar de nuevo** (vuelve a
  `solicitado`) o **Cancelar la solicitud**.
- En los dos estados no se puede invitar al equipo: "Vas a poder sumar a tu equipo cuando se apruebe el comercio."

### Comercio activo: editar y cambios

- Solo el dueño edita los datos del local; los empleados los ven.
- Se puede editar en `solicitado`, `rechazado`, `activo` y `suspendido`; en `baja`, no.
- En `activo` y `suspendido`, cada edición que cambia algún dato del local guarda una fila en
  `merchant_store_changes` con los datos de antes y los de después. El admin la ve en **Cambios por revisar** y la
  marca **Revisado**. Las ediciones en `solicitado` y `rechazado` no se registran: el admin ve los datos al aprobar.

### Equipo e invitación

- **Hasta 10 integrantes**, contando al dueño.
- Link: `<origin>/comercio/unirse?c=<código>`, 12 caracteres url-safe generados en la base, único.
- Solo el dueño ve el link, lo copia, lo comparte y lo regenera (**Generar link nuevo**, con confirmación: "El link
  anterior deja de servir."), y solo con el comercio `activo`.
- **Compartir** con `navigator.share` si existe ("Sumate al equipo de <comercio> en Changuito Comercios"); si no,
  **Copiar link** (aviso "Link copiado", `role="status"`, 3 s).
- `/comercio/unirse?c=…`:
  - Siempre muestra "Te invitaron al equipo de <comercio> (<rubro>, <barrio>)" con `merchant_invite_preview(código)`,
    que se puede llamar sin sesión y devuelve solo nombre, rubro, barrio y cantidad de integrantes, y solo de un
    comercio `activo`.
  - **Sin sesión**: "Entrá con tu cuenta para sumarte" y `SignInForm` con `redirectTo` a la misma URL.
  - **Con sesión y sin comercio**: "Tu nombre en el comercio" y **Sumarme**; al sumarse, a `/comercio`.
  - **Ya en ese comercio**: "Ya sos parte de este equipo" y link a `/comercio`.
  - **En otro comercio**: "Ya sos parte de <comercio actual>. Para sumarte a otro tenés que salir de ese." Sin botón
    para salir desde acá (el dueño no puede salir; el empleado sale desde Equipo).
  - Código inválido, cambiado o de un comercio que no está `activo`: "El link de invitación no es válido o cambió.
    Pedile uno nuevo al dueño del comercio."
  - Equipo completo: "El equipo está completo (10 integrantes)."
- **Integrantes (N de 10)**: apodo, "Vos" en el propio, "Dueño" en el dueño. El dueño ve **Sacar** en los demás
  (`ConfirmDialog`: "¿Sacar a <apodo> del equipo?"). Sacar a alguien también cambia el link, como en los grupos:
  con el anterior podía volver a entrar.
- Cualquiera cambia **Tu nombre en el comercio**.
- El empleado ve **Salir del comercio** (`ConfirmDialog`). El dueño no sale: da de baja el comercio.
- El mail de los integrantes nunca se muestra en el equipo.

### Baja lógica

- **Dar de baja el comercio** (dueño, en `activo` o `suspendido`), en Local, en rojo, con `ConfirmDialog`: "El
  comercio deja de estar activo para todo el equipo. Los datos se conservan: para reactivarlo, escribinos a
  elchanguito.app@gmail.com."
- En `suspendido` y `baja`, todo el equipo ve en Inicio el estado y el motivo; Local y Equipo quedan de solo lectura
  (salvo **Salir del comercio** para el empleado y **Tu nombre en el comercio**).
- Las membresías se conservan: al reactivar vuelve el mismo equipo.

### Borrar la cuenta

- La membresía del usuario se borra en cascada, como hoy en grupos. Un trigger sobre `merchant_members` actúa cuando
  se borra la del **dueño**:
  - comercio en `solicitado` o `rechazado`: se borra (como cancelar la solicitud);
  - comercio en `activo`, `suspendido` o `baja`: queda en `baja`, sin dueño, con el motivo "Cuenta del dueño
    borrada". Datos y empleados se conservan.
- El borrado de un empleado solo lo saca del equipo.
- En `/cuenta`, el diálogo **¿Borrar tu cuenta?** suma una línea si el usuario es dueño:
  - en `activo`, `suspendido` o `baja`: "Tu comercio <nombre> queda dado de baja. El equipo y los datos se conservan
    por si alguien lo reactiva.";
  - en `solicitado` o `rechazado`: "Se cancela la solicitud de <nombre>."

### Rol admin

- `raw_app_meta_data.role = 'admin'` en `auth.users`, puesto a mano por SQL (el usuario no puede cambiar su
  `app_metadata`). El comando queda en `supabase/CLAUDE.md`.
- La base lo verifica con `public.is_admin()`, que lee `auth.jwt() -> 'app_metadata' ->> 'role'`. Todas las
  funciones `admin_*` empiezan con ese chequeo.
- La app lo lee de la sesión (`user.app_metadata.role`) solo para mostrar el link y la página: la seguridad está en
  la base.
- El JWT toma el rol nuevo al renovarse: después de ponerlo hay que cerrar sesión y volver a entrar.

### Página `/admin`

- Layout propio y simple (encabezado "Administración" y link a El Changuito); no se instala y no tiene manifest.
- Sin Supabase: "La administración no está disponible". Sin sesión: link a `/cuenta`. Sin rol admin: "No tenés
  acceso a esta página."
- Tres secciones, cada una con la cantidad en el título:
  - **Solicitudes** (`solicitado`, la más vieja primero): todos los datos, el mail del dueño, **Aprobar** y
    **Rechazar** (pide el motivo, 1 a 200 caracteres).
  - **Cambios por revisar** (sin `reviewed_at`, el más viejo primero): comercio, quién lo cambió, fecha, cada dato
    que cambió con antes y después, y **Revisado**.
  - **Comercios** (todos los demás estados, por nombre), con el estado como etiqueta y el motivo si tiene:
    - `activo`: **Suspender** (pide el motivo);
    - `suspendido`: **Reactivar**;
    - `baja` con dueño: **Reactivar** y **Baja definitiva**;
    - `baja` sin dueño: **Asignar dueño** y **Baja definitiva**;
    - `rechazado`: solo lectura.
- Cada comercio muestra: nombre, rubro, dirección y barrio, link "Ver en el mapa" a OpenStreetMap con el punto,
  teléfono (link `tel:` y, con 10 dígitos, link a WhatsApp), CUIT, mail del dueño, integrantes (N de 10) y fechas
  (solicitud, aprobación, último cambio de estado).
- **Asignar dueño**: elegir a un integrante del equipo o escribir el mail de una cuenta existente que no esté en
  otro comercio. El integrante elegido pasa de empleado a dueño; una cuenta nueva entra como dueño (cuenta en el
  límite de 10). Después, **Reactivar**.
- **Baja definitiva**: `ConfirmDialog` ("Se borran el comercio, su equipo y sus cambios. No se puede deshacer.").
- Errores de las acciones junto al botón (`role="alert"`); "Cargando…" mientras llega la lista y, si falla, "No se
  pudo cargar" con **Reintentar**.

### Área `/comercio`

- Sin Supabase: "Changuito Comercios no está disponible".
- Sin sesión: "Entrá con tu cuenta para sumar tu comercio" y `SignInForm` con `redirectTo` a `/comercio`.
- Con sesión y sin comercio: "Sumá tu comercio a El Changuito" con el formulario de solicitud y "Si trabajás en un
  comercio, pedile el link de invitación al dueño.".
- Con comercio, menú **Inicio**, **Local**, **Equipo**:
  - **Inicio** (`/comercio`): estado con su texto y motivo, nombre, rubro y dirección, "N integrantes" y link "Ir a
    El Changuito" (`/`).
  - **Local** (`/comercio/local`): datos con **Editar** (dueño), **Enviar de nuevo**, **Cancelar la solicitud** o
    **Dar de baja el comercio** según el estado.
  - **Equipo** (`/comercio/equipo`): invitación (dueño y `activo`), integrantes, tu nombre y **Salir del comercio**
    (empleado).
- Encabezado: logo, "Changuito Comercios", `EnvBadge` y, con comercio, su nombre; `AccountButton` lleva a `/cuenta`.
- "Cargando…" mientras llega `my_merchant_store()`; si falla, "No se pudo cargar el comercio" con **Reintentar**.
- Sin conexión, las acciones fallan con "No se pudo guardar. Revisá la conexión." (los datos del comercio viven en
  el servidor: no hay cola sin conexión).

### `/cuenta` y `/privacidad`

- `/cuenta` con sesión suma la sección **Comercio**:
  - sin comercio: "¿Tenés un comercio?" con link **Sumá tu comercio** (`/comercio`);
  - con comercio: su nombre, el estado y link **Ir a Changuito Comercios** (`/comercio`).
- Con rol admin, además, link **Administración** (`/admin`).
- `/privacidad` suma **"Si tenés un comercio"**: se guardan el nombre, el rubro, la dirección, el punto, el teléfono
  y el CUIT; el teléfono, el CUIT y el mail del dueño los ve solo el administrador de El Changuito, para verificar el
  comercio; el equipo ve los apodos, nunca los mails; dar de baja el comercio conserva los datos hasta la baja
  definitiva, que se pide por mail.

## Modelo de datos

### Supabase (migración nueva `supabase/migrations/<fecha>_comercios.sql`)

```sql
create table public.merchant_stores (
  id                uuid        primary key default gen_random_uuid(),
  name              text        not null check (char_length(name) between 1 and 60),
  rubro             text        not null check (rubro in ('almacen', 'autoservicio', 'verduleria', 'carniceria',
                                                         'fiambreria', 'panaderia', 'dietetica', 'otro')),
  address           text        not null check (char_length(address) between 1 and 120),
  barrio            text        check (char_length(barrio) <= 60),
  lat               double precision not null check (lat between -56 and -21),
  lng               double precision not null check (lng between -74 and -53),
  phone             text        not null check (phone ~ '^[0-9]{8,15}$'),     -- solo dígitos
  cuit              text        check (cuit ~ '^[0-9]{11}$'),                 -- dígito verificador en la función
  status            text        not null default 'solicitado'
                    check (status in ('solicitado', 'rechazado', 'activo', 'suspendido', 'baja')),
  status_reason     text        check (char_length(status_reason) <= 200),
  invite_code       text        not null unique,
  requested_at      timestamptz not null default now(),
  approved_at       timestamptz,
  status_changed_at timestamptz not null default now()
);

create table public.merchant_members (
  store_id  uuid        not null references public.merchant_stores (id) on delete cascade,
  user_id   uuid        not null unique references auth.users (id) on delete cascade,  -- un comercio a la vez
  nickname  text        not null check (char_length(nickname) between 1 and 30),
  role      text        not null check (role in ('owner', 'employee')),
  joined_at timestamptz not null default now(),
  primary key (store_id, user_id)
);
create unique index merchant_members_one_owner on public.merchant_members (store_id) where role = 'owner';

create table public.merchant_store_changes (
  id          uuid        primary key default gen_random_uuid(),
  store_id    uuid        not null references public.merchant_stores (id) on delete cascade,
  changed_by  uuid        references auth.users (id) on delete set null,
  changed_at  timestamptz not null default now(),
  before      jsonb       not null,   -- name, rubro, address, barrio, lat, lng, phone, cuit
  after       jsonb       not null,
  reviewed_at timestamptz
);
```

- RLS activado en las tres tablas **sin permisos directos** para `anon` ni `authenticated`: todo pasa por funciones
  `security definer` con `set search_path = ''`, como los grupos (spec 22).
- "Sin dueño" = ninguna fila `role = 'owner'` para el comercio.
- Trigger `merchant_members_after_delete`: si la fila borrada es del dueño y el comercio todavía existe, lo borra
  (`solicitado`, `rechazado`) o lo pasa a `baja` con "Cuenta del dueño borrada" (`activo`, `suspendido`, `baja`). En
  el borrado en cascada de un comercio (cancelar, baja definitiva) el comercio ya no existe y no hace nada.
- Trigger `merchant_stores_log_change` (`before update`): en `activo` o `suspendido`, si cambia alguno de los datos
  del local, inserta la fila en `merchant_store_changes` con `changed_by = auth.uid()`.

### Funciones

Del comerciante (`authenticated`, salvo la vista previa):

| Función | Qué hace |
|---|---|
| `request_merchant_store(name, rubro, address, barrio, lat, lng, phone, cuit, nickname)` | Crea el comercio en `solicitado` y al usuario como dueño. Falla si ya está en un comercio |
| `my_merchant_store()` | El comercio del usuario con su rol, el equipo (apodo, rol, `joined_at`, si es "Vos") y, para el dueño, `phone`, `cuit` e `invite_code` (este solo en `activo`). Nada si no tiene comercio |
| `update_merchant_store(name, rubro, address, barrio, lat, lng, phone, cuit)` | Dueño; todo estado salvo `baja` |
| `resend_merchant_request()` | Dueño; `rechazado` → `solicitado`, borra el motivo |
| `cancel_merchant_request()` | Dueño; en `solicitado` o `rechazado`, borra el comercio |
| `deactivate_merchant_store()` | Dueño; `activo` o `suspendido` → `baja` con "Dado de baja por el dueño" |
| `merchant_invite_preview(code)` | También `anon`: nombre, rubro, barrio e integrantes de un comercio `activo` |
| `join_merchant_store(code, nickname)` | Suma al usuario como empleado: comercio `activo`, menos de 10, sin otro comercio |
| `regenerate_merchant_invite()` | Dueño; `activo` |
| `remove_merchant_member(user_id)` | Dueño; saca a un empleado (no a sí mismo) |
| `leave_merchant_store()` | Empleado; sale del equipo |
| `set_merchant_nickname(nickname)` | Cualquier integrante |

Del admin (`authenticated`, con `is_admin()`):

| Función | Qué hace |
|---|---|
| `is_admin()` | `true` si el JWT trae `app_metadata.role = 'admin'` |
| `admin_merchant_stores()` | Todos los comercios con sus datos, su `version` (hash de los datos, `merchant_data_version`), el mail del dueño (o vacío), integrantes y la cantidad de cambios sin revisar |
| `admin_merchant_changes()` | Cambios sin `reviewed_at`, con el nombre del comercio y el mail de quien cambió |
| `admin_set_merchant_status(store_id, status, reason, version)` | Aprobar, rechazar (motivo obligatorio), suspender (motivo obligatorio) o reactivar, con las transiciones de la tabla de estados; reactivar desde `baja` exige dueño. Aprobar una solicitud exige la `version` de los datos que vio el admin: si no coincide, "Los datos del comercio cambiaron desde que abriste la página. Revisalos de nuevo antes de aprobar." (migración `20261212000000_comercios_aprobar_version.sql`) |
| `admin_assign_merchant_owner(store_id, user_id, email)` | Un comercio en `baja` sin dueño: promueve a un integrante (`user_id`) o suma como dueño a la cuenta del `email` si no está en otro comercio |
| `admin_review_merchant_change(change_id)` | Marca el cambio como revisado |
| `admin_delete_merchant_store(store_id)` | Baja definitiva, solo desde `baja` |

- Errores con mensajes en español que la app muestra tal cual (por ejemplo, "Ya sos parte de un comercio", "El
  equipo está completo").
- El CUIT se valida en la base y en la app con el mismo algoritmo (pesos 5, 4, 3, 2, 7, 6, 5, 4, 3, 2; módulo 11).

### En la app

```typescript
// src/lib/merchant.ts
export type MerchantStatus = 'solicitado' | 'rechazado' | 'activo' | 'suspendido' | 'baja';
export type MerchantRole = 'owner' | 'employee';
export type Rubro = 'almacen' | 'autoservicio' | 'verduleria' | 'carniceria'
  | 'fiambreria' | 'panaderia' | 'dietetica' | 'otro';

export interface MerchantStoreData {   // lo que se edita
  name: string;
  rubro: Rubro;
  address: string;
  barrio?: string;
  lat: number;
  lng: number;
  phone: string;       // solo dígitos
  cuit?: string;       // 11 dígitos
}

export interface MerchantMember {
  userId: string;
  nickname: string;
  role: MerchantRole;
  joinedAt: string;
  isMe: boolean;
}

export interface MyMerchantStore extends Omit<MerchantStoreData, 'phone' | 'cuit'> {
  id: string;
  status: MerchantStatus;
  statusReason?: string;
  myRole: MerchantRole;
  members: MerchantMember[];
  phone?: string;       // solo el dueño
  cuit?: string;        // solo el dueño
  inviteCode?: string;  // solo el dueño y en activo
}
```

- `RUBROS` (valor y etiqueta), `MAX_MERCHANT_MEMBERS = 10`, `MERCHANT_CONTACT = 'elchanguito.app@gmail.com'`.
- Funciones puras con tests en `merchant.test.ts`: `normalizePhone`, `isValidCuit`, `validateMerchantStore`
  (devuelve los errores por campo), `statusText` (texto de cada estado), `whatsappLink` (con 10 dígitos),
  `merchantInviteUrl`.
- Llamadas a la base (sin tests, como `group.ts`): una por función de la tabla.
- `src/lib/merchant-admin.ts`: tipos y llamadas de las funciones `admin_*`, más `isAdminUser(user)`.
- Ningún dato nuevo en `localStorage` ni en el store de Zustand: el comercio vive en la base.
- `buildMerchantManifest(env)` en `src/lib/app-env.ts`: nombre "Changuito Comercios" (con la etiqueta DEV o LOCAL
  adelante, como `installName`), `id`, `start_url` y `scope` `/comercio` (con `/comercio/`, el `start_url` quedaría fuera del alcance), color
  `accent-400`, íconos `icon-comercio*`.

## UI/UX

```
┌ [logo] Changuito Comercios ── Almacén Don Pepe ┐
├────────────────────────────────────────────────┤
│ Tu comercio está activo                        │
│ Almacén · Av. Rivadavia 5100, Caballito        │
│ 3 integrantes                                  │
│                                                │
│ Ir a El Changuito                              │
├────────────────────────────────────────────────┤
│   Inicio        Local        Equipo            │
└────────────────────────────────────────────────┘
```

- El diseño de `/comercio` y `/admin` se hace con `/frontend-design` y `/ui-ux-pro-max`, con los tokens de la spec 19
  y las clases de `globals.css` (`.card`, `.btn-primary`, `.btn-secondary`, `.input-field`, `.list-row`).
- El estado se muestra con un color por tipo: `activo` verde, `solicitado` ámbar, `rechazado` y `suspendido` rojo,
  `baja` gris. Siempre con texto, nunca solo con color.
- Íconos de `lucide-react` con `aria-hidden="true"`; botones de 44 px; 375 px sin scroll horizontal.
- Ícono de la app instalada: el mismo changuito en `primary-700` sobre fondo `accent-400` (al revés que El
  Changuito), en `public/icon-comercio.svg`, `icon-comercio-maskable.svg` y las variantes `-dev` y `-local` con la
  marca de la spec 32. La franja de DEV y LOCAL va en `gray-900` (tinta), no en violeta: los íconos DEV y LOCAL de El
  Changuito ya son amarillos con el changuito violeta y serían iguales. `src/app/comercio/apple-icon.tsx` lo dibuja para
  el iPhone.

## Plan de implementación

1. **Grupos de rutas.** Mover las páginas del vecino a `src/app/(consulta)/` y su header, menú, `StoreHydrator`,
   `SyncManager` y footer a `src/app/(consulta)/layout.tsx`, con `manifest: '/manifest.json'`. El layout raíz queda
   con `html`, `body`, fuentes, metadata común e íconos. `SignInForm` pasa de `src/app/cuenta/` a `src/components/`.
   `not-found.tsx`, `opengraph-image.tsx`, `apple-icon.tsx` y `manifest.json/` quedan en la raíz. Prueba: todas las
   URLs de hoy funcionan igual; `npm run lint`, `npm test` y `npm run build` sin errores.
2. **Migración `<fecha>_comercios.sql`**: tablas, índice, triggers, `is_admin()` y funciones del comerciante. Prueba
   en Supabase con dos cuentas: solicitar, editar, cancelar, invitar no permitido en `solicitado`.
3. **Funciones del admin** en la misma migración (o una segunda, si la primera ya se aplicó). Prueba con SQL: aprobar,
   rechazar, suspender, reactivar, asignar dueño, baja definitiva, y que una cuenta sin rol reciba error.
4. **`src/lib/merchant.ts`** con tipos, constantes, funciones puras y sus tests; llamadas a la base.
5. **Área `/comercio`**: `src/app/comercio/layout.tsx` (encabezado y menú propios), `manifest.json/route.ts` con
   `buildMerchantManifest`, íconos en `public/` y `apple-icon.tsx`. Inicio con los casos sin Supabase, sin sesión,
   sin comercio (formulario de solicitud, `MerchantStoreForm`) y con comercio (estado).
6. **Local** (`/comercio/local`): datos, **Editar**, **Enviar de nuevo**, **Cancelar la solicitud** y **Dar de baja
   el comercio**.
7. **Equipo** (`/comercio/equipo`) y **`/comercio/unirse`**: invitación, integrantes, apodo, sacar y salir.
8. **`/admin`**: `src/lib/merchant-admin.ts`, layout y página con Solicitudes, Cambios por revisar y Comercios.
9. **`/cuenta` y `/privacidad`**: sección Comercio, link Administración, línea nueva en **¿Borrar tu cuenta?** y
   párrafo "Si tenés un comercio".
10. **Documentación**: rutas, "Agregar una página nueva" (ahora en `(consulta)`) y la estructura en la
    documentación general del proyecto; pantallas en `docs/funcionalidades.md`; subsistema y modelos en
    `docs/arquitectura.md`; archivos nuevos en `docs/estructura.md`; tablas, funciones, rol admin y el comando para
    ponerlo en `supabase/CLAUDE.md`; spec 44 hecha en el feature 09.

## Criterios de aceptación

- [ ] Después de mover las páginas a `(consulta)`, todas las rutas de hoy responden en la misma URL con el mismo
  header, menú y carrito.
- [ ] `/comercio` no muestra el header, el menú ni el carrito del vecino, y su manifest tiene `scope` `/comercio` y
  nombre "Changuito Comercios" (con "DEV" o "LOCAL" adelante fuera de producción).
- [ ] En Android, instalar desde `/comercio` agrega un ícono amarillo con el changuito violeta, distinto del de El
  Changuito, que abre en `/comercio`.
- [ ] Sin sesión, `/comercio` muestra el formulario para entrar y, al entrar con el código por mail, vuelve a
  `/comercio`.
- [ ] La solicitud no se envía sin nombre, rubro, dirección, punto o teléfono, ni con un CUIT con dígito verificador
  inválido, y muestra el error junto al campo.
- [ ] Al enviar la solicitud, Inicio muestra "Tu solicitud está en revisión…" y Equipo no ofrece el link de
  invitación.
- [ ] Un usuario con comercio que llama a `request_merchant_store` o a `join_merchant_store` recibe un error.
- [ ] Cancelar la solicitud borra el comercio y `/comercio` vuelve a mostrar el formulario.
- [ ] Una cuenta sin rol admin ve "No tenés acceso a esta página." en `/admin` y recibe un error al llamar a
  cualquier función `admin_*` desde el navegador.
- [ ] El admin aprueba una solicitud y el dueño ve el comercio activo y el link de invitación.
- [ ] El admin rechaza con un motivo; el dueño ve el motivo, corrige y **Envía de nuevo**, y la solicitud vuelve a
  aparecer en Solicitudes.
- [ ] Con el comercio activo, editar el nombre deja una fila en **Cambios por revisar** con el nombre de antes y el
  de después; **Revisado** la saca de la lista.
- [ ] Un empleado entra con el link, elige su apodo y ve el comercio en Inicio; en Local no ve **Editar**, ni el
  teléfono ni el CUIT.
- [ ] Con 10 integrantes, un link de invitación muestra "El equipo está completo (10 integrantes)."
- [ ] **Generar link nuevo** hace que el link anterior muestre "El link de invitación no es válido o cambió…".
- [ ] El dueño saca a un empleado y ese empleado ve `/comercio` sin comercio en su próxima carga.
- [ ] Ninguna pantalla del equipo muestra el mail de un integrante.
- [ ] **Dar de baja el comercio** lo deja en `baja`; el empleado ve el estado y puede **Salir del comercio**; el
  dueño no puede editar ni pedir otro comercio.
- [ ] El admin reactiva un comercio en `baja` con dueño y vuelve el mismo equipo.
- [ ] Borrar la cuenta del dueño de un comercio activo lo deja en `baja` con "Cuenta del dueño borrada" y los
  empleados siguen en el equipo; el diálogo de borrar la cuenta lo avisa antes.
- [ ] Borrar la cuenta del dueño de un comercio en `solicitado` borra el comercio.
- [ ] El admin asigna como dueño a un empleado de un comercio sin dueño, lo reactiva, y ese empleado ve **Editar**.
- [ ] **Baja definitiva** borra el comercio y sus integrantes quedan sin comercio.
- [ ] `/cuenta` muestra la sección Comercio; el link **Administración** aparece solo con rol admin.
- [ ] `/privacidad` tiene el párrafo "Si tenés un comercio".
- [ ] Sin las variables de Supabase, `/comercio` y `/admin` muestran que no están disponibles y el resto de la app
  funciona igual.
- [ ] `/comercio`, sus páginas y `/admin` se ven sin scroll horizontal a 375 px.
- [ ] `npm run lint`, `npm test` y `npm run build` sin errores ni warnings.

## Decisiones

- **Aprobación en una pantalla `/admin` con rol admin** (elegido por el usuario). Descartado: aprobar con SQL desde
  el panel de Supabase (menos trabajo ahora, pero la 45 necesita igual el rol y una cola de revisión).
- **Rol admin en `app_metadata`, puesto por SQL** (elegido): el usuario no lo puede cambiar, viaja en el JWT y no
  necesita una tabla. Descartado: tabla `admins` (un join en cada chequeo). Costo aceptado: hay que volver a entrar
  para que el rol tome efecto.
- **Rol de comerciante por membresía, no global** (elegido): `owner` o `employee` es del comercio, en
  `merchant_members`. Un rol global en `app_metadata` duplicaría lo mismo y quedaría desfasado al salir de un equipo.
- **Valores `owner` / `employee` en la base** (como `admin` / `member` de los grupos), con textos "Dueño" y
  "Empleado" en la UI. El análisis del feature 09 usaba `dueño` / `empleado`: se evita la `ñ` en valores de la base.
- **Un comercio a la vez** (elegido): una sola pantalla sin selector, como los grupos. Descartado: varios comercios
  (selector y permisos por comercio). Varias sucursales queda en la evolución futura del feature 09.
- **Link permanente y regenerable, como los grupos** (elegido): reusa el patrón de la spec 22 y se comparte por
  WhatsApp. Descartado: link de un solo uso (más estados) e invitación por mail (depende del SMTP propio, pendiente).
- **Equipo de hasta 10** (elegido): alcanza para un comercio de barrio y acota el daño de un link filtrado.
- **Grupos de rutas** (elegido): cada área tiene su layout sin condiciones. Descartado: layout raíz que decide por
  `pathname` (mezcla las dos apps y complica el prerender del shell). Costo aceptado: un movimiento grande de
  archivos en el primer paso.
- **`/comercio` no hidrata el store de Zustand**: los datos del comercio viven en la base, y así el comerciante no
  carga los datos del vecino (ni dispara su sincronización) al usar el panel.
- **Datos de la solicitud** (elegidos): nombre, rubro, dirección y punto obligatorios, teléfono obligatorio y
  privado para la verificación manual, CUIT opcional con dígito verificador. Descartado: verificar el CUIT contra
  ARCA (otro servicio, otra spec).
- **Rubro con lista cerrada**: sirve para la consulta (spec 47) y no necesita el filtro de textos (spec 45).
- **En revisión: editar y cancelar; invitar recién con el comercio activo** (elegido). Descartado: invitar antes de
  la aprobación (si se rechaza, el equipo queda colgado de un comercio que no existe).
- **Rechazo con motivo y "Enviar de nuevo"** (elegido). Descartado: rechazo final (obliga a cargar todo de nuevo por
  un error en un dato).
- **El dueño edita libre y el admin revisa los cambios** (elegido). Descartado: que el cambio vuelva a revisión
  (más estados y datos "pendientes") y que solo el admin edite (fricción). El filtro de textos llega en la spec 45.
- **Baja lógica, con reactivación y baja definitiva solo del admin** (elegido por el usuario): una baja por error o
  por un tema comercial se puede revertir. Descartado: borrar en cascada.
- **Cancelar una solicitud sí borra**: nunca estuvo activa, no hay relación comercial que recuperar, y deja libre al
  usuario para pedir otra.
- **Borrar la cuenta del dueño: baja sin dueño y el admin reasigna** (elegido). Descartado: bloquear el borrado de
  la cuenta (el usuario tiene derecho a borrarla) y que borrar la cuenta borre el comercio (contradice la baja
  lógica). El traspaso automático al empleado más antiguo, como en los grupos, se descartó: le daría el comercio a
  alguien que nadie verificó.
- **Membresías conservadas durante la suspensión y la baja** (elegido): al reactivar vuelve el mismo equipo. El
  empleado puede salir para sumarse a otro comercio.
- **Contacto por mail para reactivar** (`elchanguito.app@gmail.com`, la cuenta del proyecto): sin pantalla de
  "Pedir reactivación" mientras sean pocos comercios.
- **Cambios registrados solo en `activo` y `suspendido`**: antes de la aprobación el admin ve los datos completos al
  revisar la solicitud.
- **Entrada desde `/cuenta` y por link directo** (elegido). Descartado: un link en el menú del vecino (mezcla los
  públicos).
- **Ícono con los colores invertidos** (elegido): se distingue en la pantalla de inicio sin diseñar un logo nuevo.
- **Sin avisos de solicitudes ni de aprobación**: con 1 a 3 comercios en el piloto, el admin entra a `/admin` y llama
  al comerciante. Los avisos necesitan mail propio o Web Push (spec 51).
- **Párrafo en `/privacidad` en esta spec** (elegido): ya se guardan teléfono y CUIT. Los términos de uso para
  comercios van con la publicación (specs 45–46).

## Riesgos

| Riesgo | Mitigación |
|---|---|
| El movimiento a `(consulta)` rompe imports relativos, `Suspense` o el prerender de alguna página | Paso 1 aislado y sin cambios de comportamiento; lint, tests y build antes de seguir; recorrer todas las rutas en la preview de `dev` |
| El manifest de El Changuito (`start_url` `/`, sin `scope`) también abarca `/comercio`: un link a `/comercio` puede abrirse dentro de la app del vecino instalada | El área funciona igual dentro de cualquiera de las dos; cada manifest tiene su propio `id`. Si molesta, poner `scope` en el manifest del vecino es otra spec |
| El rol admin puesto por SQL no se ve hasta renovar el token | Documentado en `supabase/CLAUDE.md`: cerrar sesión y volver a entrar |
| Un link de invitación filtrado suma a desconocidos al equipo | Límite de 10, el dueño ve el equipo, saca integrantes y regenera el link. En esta spec el equipo todavía no publica nada |
| El trigger de la baja choca con el borrado en cascada de un comercio | El trigger verifica que el comercio todavía exista antes de actuar; probado en el paso 2 con cancelar y con la baja definitiva |
| Un comercio en `baja` sin dueño queda para siempre si nadie escribe | Aparece en Comercios de `/admin` con "Cuenta del dueño borrada": el admin decide la baja definitiva |
| El dueño edita la solicitud mientras el admin la revisa y el admin aprueba datos que no vio (los cambios en `solicitado` no se registran) | Encontrado por la revisión de seguridad después de implementar: Aprobar manda la versión de los datos que se vieron y la base rechaza si cambiaron; `/admin` recarga y muestra los datos nuevos |
| Las Redirect URLs de Auth no aceptan `/comercio` o `/comercio/unirse` | Verificar en `supabase/config.toml` que las de producción, `dev` y local terminen en `/**`; ajustar con `config push` si no |

## Qué **no** entra en esta spec

- Filtro de fotos y textos, denuncias y permisos por empleado (spec 45).
- Productos, precios y carga del comercio (spec 46).
- El comercio en la consulta del vecino (spec 47).
- Comparar con la zona, stock, vencimientos, promociones, seguidores y avisos (specs 48–51).
- Suscripción y cobro (spec 52).
- Términos de uso para comercios.
- Avisos por mail o push de solicitudes, aprobaciones y rechazos.
- Varios comercios por cuenta, sucursales y traspaso del comercio desde la app.
- Verificación del CUIT contra ARCA u otras formas de verificar al dueño.

Cada una, si llega, va en su propia spec.
