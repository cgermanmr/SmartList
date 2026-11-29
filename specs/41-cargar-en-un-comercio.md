# SPEC 41 — Cargar en un comercio

> **Estado:** Implementado
> **Depende de:** [SPEC 11](11-lector-codigo-de-barras.md), [SPEC 24](24-comercios-cercanos-en-el-lector.md), [SPEC 26](26-cargar-precio-en-el-comercio.md), [SPEC 34](34-cargar-producto-a-mano.md), [SPEC 35](35-direccion-y-punto-del-comercio.md), [SPEC 40](40-mis-aportes-y-editar-comercios.md)
> **Fecha:** 2026-11-29
> **Objetivo:** Una pantalla de carga seguida en la que, con un comercio elegido, se lee o busca un producto tras otro y se le carga el precio (o se lo da de alta si no aparece), con la lista de lo cargado en la visita.

## Por qué existe esta spec

El escenario: estoy en un comercio, tengo tiempo y quiero aportar muchos precios. Cargar precio (spec 26) conserva el
comercio después de guardar, pero cada producto pasa por tres tarjetas. No hay un resumen de lo que ya cargué y, si el
iPhone recarga la página, el comercio elegido se pierde.

Esta spec agrega una pantalla propia para ese caso. El comercio queda fijo arriba y cada producto es leer o buscar,
escribir el precio y guardar. Debajo está la lista de la visita, donde lo cargado se puede corregir o borrar. La visita
sobrevive a una recarga.

## Alcance

**Incluye:**

- Ruta nueva `/cargar-en` (`src/app/cargar-en/page.tsx`), fuera de la barra de navegación (activa la pestaña Cargar).
- **Visita**: el comercio elegido, cuándo empezó y los precios guardados en ella, en `localStorage` (`preciolocal_visit`).
  No se sincroniza. Termina con **Terminar** o sola a las 12 h.
- Elegir el comercio en la misma pantalla si no hay visita (el bloque Comercio de Cargar precio: GPS, usados y otro).
- Cada producto empieza con el botón grande **Leer código** o con el buscador de Cargar precio (tus productos y Precios
  Claros) y **Cargar a mano** (spec 34). Un código que no aparece abre el formulario del producto nuevo con el código.
- Junto al precio: el último precio en ese comercio (o el último en otro) y, en una sucursal de Precios Claros, el precio
  que informa ahí.
- Si el producto ya tiene un precio de hoy en ese comercio, se avisa y **Guardar** lo reemplaza.
- Lista **Cargados ahora (N)** con editar el monto y borrar cada precio.
- Entradas: la página del comercio (spec 40), la tarjeta Comercio de Cargar precio, Mis aportes y la oferta del lector en
  Buscar.
- Con una visita activa, Cargar precio muestra "Estás cargando en <comercio>" con **Seguir**.
- Acción nueva `deletePrice` en el store (borrar un precio de la visita).

**Fuera de alcance:**

- Editar productos o precios fuera de la visita (spec 42).
- Que el lector quede abierto y lea varios códigos seguidos sin cerrarse.
- La comparación completa de "¿Cuánto sale acá?" (spec 24) contra los comercios cercanos.
- Sincronizar la visita con otros dispositivos.
- Una visita en varios comercios a la vez.
- Promociones, ofertas o precios con descuento.
- Sonido al leer un código (el lector ya vibra).

## Reglas

### La visita

- Una sola visita a la vez: `{ store, startedAt, priceIds }` (ver *Modelo de datos*).
- **Empezar** (`startVisit(store)`): guarda la visita con el comercio, `startedAt` = ahora y `priceIds` vacío.
- Si ya hay una visita en **otro** comercio (otro `storeKey`) con precios cargados, antes de empezar se abre un
  `ConfirmDialog`: "Ya estás cargando en <comercio> (N precios). ¿Terminar esa visita y empezar en <nuevo>?" con
  **Empezar acá** y **Cancelar**. Si la visita anterior no tiene precios, se reemplaza sin preguntar. En el mismo
  comercio, se sigue con la que está.
- **Cada producto y cada precio se guarda en el momento** de tocar **Guardar**, como en Cargar precio: en el teléfono
  enseguida y, con cuenta, en la base en la vuelta de sincronización siguiente (2 s después del último cambio, spec 21).
  La visita no guarda nada aparte ni espera a **Terminar**.
- **Salir de la pantalla no termina la visita:** ir a otra sección, cerrar la app o recargar la página la deja como
  estaba. Al volver a `/cargar-en` (o con **Seguir** en Cargar precio) se sigue en el mismo comercio con la misma lista.
- **Terminar** (`endVisit`): borra la visita. Los precios guardados quedan. Si cargó alguno, va a la página del comercio
  (`/mis-aportes/comercio?k=…`, spec 40) con el aviso "Cargaste N precios en <comercio>" (`flash`). Si no cargó ninguno,
  va a `/upload`.
- **Vencida:** una visita con `startedAt` de hace más de 12 h no se carga al hidratar: se borra.
- La visita en sí (comercio en curso y lista "Cargados ahora") no se sincroniza: no pasa por `onUserDataChange`. Sus
  precios y productos sí, como cualquier otro.
- Caso borde: **cerrar sesión** vacía el teléfono (spec 21) y por eso también borra la visita (`resetUserData`). Lo mismo
  pasa al entrar con otra cuenta o con una cuenta borrada desde otro dispositivo. Lo cargado ya está en la base y se ve en
  la página del comercio (spec 40). Solo se pierde la lista de esa visita.
- Si un precio de `priceIds` ya no existe (borrado en el detalle u otro dispositivo), la lista no lo muestra.

### Pantalla `/cargar-en`

- `page.tsx` (Server Component con `<Suspense>`) envuelve a `LoadVisit.tsx`, que lee `?ean=` y `?monto=` con
  `useSearchParams`.
- **Sin visita:** el título "Cargar en un comercio", "Elegí el comercio donde estás." y el bloque Comercio de Cargar precio
  (`PriceStorePicker`: **Usar mi ubicación** con "¿Estás en…?", **Comercios que usaste** y **Otro comercio**). Al elegir,
  empieza la visita.
- **Con visita**, de arriba abajo:
  1. **Comercio** fijo arriba (`sticky`): nombre, dirección o barrio, "N cargados" y **Terminar**.
  2. **Producto**, sin elegir: el botón grande **Leer código** (`ScanBarcode`, a todo el ancho, `.btn-primary`) y debajo
     el buscador "o buscá el producto" con "Tus productos", "En Precios Claros" y **Cargar a mano** (los mismos de
     `PriceProductPicker`, spec 34). Sin cámara (`cameraAvailable` falso), sin el botón grande.
  3. **Producto elegido:** imagen de 64 px, nombre, marca y presentación, "Precios Claros" si es del catálogo y
     **Cambiar**. Debajo, el contexto (ver *Contexto del precio*), el campo **Precio ($)** con el foco y teclado decimal y
     el botón **Guardar**.
  4. **Producto nuevo** (código que no aparece o **Cargar a mano**): el formulario `ManualProductFields` de la spec 34
     (nombre obligatorio, código, marca, presentación, categoría y foto), después el campo Precio y **Guardar**.
  5. **Cargados ahora (N)**: la lista de la visita.
- El lector no se abre solo: cada producto empieza tocando **Leer código** (o buscando).
- Un código leído se resuelve como en Cargar precio (`useEanLookup`): propio, del catálogo o producto nuevo con el código,
  con "Buscando el código…" mientras tanto.

### Contexto del precio

- Si el producto tiene precios propios en ese comercio (`storeKey`): "La última vez acá: $Y · dd/mm".
- Si no, y tiene precios en otro comercio: "Último precio $Y · dd/mm en <comercio>".
- En una sucursal de Precios Claros (`sepaId`) y un producto con EAN: "Precios Claros informa $Z acá"
  (`sepa_precios_en_sucursales` por `getNearbyPrices`, con su caché, con la sucursal del comercio). Mientras carga no se
  muestra nada. Si no lo informa o falla, tampoco.
- **Ya cargado hoy:** si hay un precio propio del producto en ese comercio con fecha de hoy (día local), se muestra el aviso
  "Ya lo cargaste hoy acá: $X. Al guardar se reemplaza." (texto azul, `role="status"`) y el campo Precio empieza con ese
  monto.

### Guardar

- Validación como en Cargar precio: "Elegí el producto", "Completá el nombre", "Código de barras inválido" y "Completá
  el precio" (vacío, 0 o no numérico), con el error junto al campo y el foco en el primero.
- El producto se resuelve recién ahí (`resolvePriceProduct`, spec 26). El precio es `priceAt(producto, comercio de la
  visita, monto)`, con la fecha de ahora.
- **Reemplazo:** con un precio de hoy en ese comercio, `saveVisitPrice` cambia el monto y la fecha de ese precio en lugar
  de sumar otro. Si había más de uno de hoy, se reemplaza el más reciente.
- `saveVisitPrice` guarda el precio (o el reemplazo) y suma su `id` al final de `priceIds` (sin repetir), en un solo
  `set`. Con cuenta, el precio se encola como cualquier otro.
- Si falla la foto (IndexedDB), el producto se guarda sin foto, como en Cargar precio.
- Después: aviso fijo abajo "<producto> $X" con un ícono de check (`role="status"`, 3 s). El producto, el formulario y el
  monto se limpian, y el foco vuelve a **Leer código** (o al buscador sin cámara).

### Cargados ahora

- Título "Cargados ahora (N)". Una fila por precio de la visita, del último al primero: imagen de 40 px, nombre del
  producto, monto y hora (`hh:mm`).
- **Editar** (`Pencil`, `aria-label="Editar precio de <producto>"`): el monto pasa a un campo en línea. Enter o
  **Guardar** lo cambia (`updatePrice`). Escape o **Cancelar** vuelve sin cambios. Un monto vacío o 0 no se guarda.
- **Borrar** (`Trash2`, `aria-label="Borrar precio de <producto>"`): borra el precio enseguida (`deletePrice`) y muestra el
  aviso "Precio de <producto> borrado" con **Deshacer** durante 5 s, como en Favoritos (spec 39). **Deshacer** vuelve a
  guardar el mismo precio (mismo `id`, monto y fecha) en su lugar de la lista.
- Borrar un precio no borra el producto, aunque se haya creado en la visita.
- Cada nombre es un link al detalle del producto.
- Sin precios: "Todavía no cargaste precios en esta visita."

### Entradas

- **Página del comercio** (spec 40): botón **Cargar precios acá** (`ScanBarcode`), también en las sucursales de Precios
  Claros. Empieza la visita con ese comercio y va a `/cargar-en`.
- **Cargar precio:** en la tarjeta Comercio, con un comercio elegido, el link **Cargar varios acá** al lado de
  **Cambiar**. Empieza la visita con ese comercio y va a `/cargar-en`.
- **Mis aportes** (spec 40): arriba de las pestañas, el botón **Cargar en un comercio**. Va a `/cargar-en`: con visita,
  sigue esa; sin visita, pide el comercio.
- **Oferta del lector en Buscar** (spec 24): debajo de **Cargar precio acá**, el link **Cargar varios en un comercio**, a
  `/cargar-en?ean=…` (con `&monto=…` si hay algo en "¿Cuánto sale acá?"). Con visita, el producto aparece elegido con el
  monto. Sin visita, primero pide el comercio y después lo muestra elegido. Al aplicarlos, la URL queda en `/cargar-en`
  (`router.replace`).
- **Con visita activa**, arriba de la pestaña Cargar precio: "Estás cargando en <comercio> · N precios" con **Seguir**
  (a `/cargar-en`).

## Modelo de datos

Clave nueva en `localStorage`:

| Clave | Contenido | Valor inicial |
|---|---|---|
| `preciolocal_visit` | `Visit \| null`: la visita en curso | sin clave |

```typescript
// src/lib/models.ts
interface Visit {
  store: StoreRef;     // el comercio de la visita, completo (sucursal SEPA o a mano, con coordenadas si tiene)
  startedAt: string;   // ISO
  priceIds: string[];  // precios guardados en la visita, del primero al último
}
```

Módulo nuevo `src/lib/visit.ts`, sin React:

```typescript
VISIT_HOURS = 12
parseVisit(raw: unknown, now: number): Visit | null          // forma inválida o vencida → null
todayPriceAt(prices: Price[], productId: string, store: StoreRef, now: number): Price | null
                                                              // el más reciente de hoy (día local) con ese storeKey
lastPriceAt(prices: Price[], productId: string, store: StoreRef): Price | null
lastPriceElsewhere(prices: Price[], productId: string, store: StoreRef): Price | null
visitPrices(visit: Visit, prices: Price[]): Price[]          // los que existen, del último al primero
```

Estado y acciones nuevas en `src/lib/store.ts`:

```typescript
visit: Visit | null;
startVisit: (store: StoreRef) => void;
endVisit: () => void;
// Guarda el precio (o reemplaza el monto y la fecha de replaceId) y suma su id a la visita, en un solo set
saveVisitPrice: (price: Price, replaceId?: string) => void;
// Borra un precio y lo saca de la visita
deletePrice: (priceId: string) => void;
// Vuelve a poner un precio borrado, en su lugar de la visita (Deshacer)
restoreVisitPrice: (price: Price, index: number) => void;
```

- `storage.ts`: `loadVisit` con `parseVisit` y su línea en la suscripción de persistencia.
- `hydrate` carga la visita (vencida → se borra la clave).
- `resetUserData` también deja `visit` en `null`.
- No hay cambios en la base.

## UI/UX

- El comercio fijo arriba con el fondo de la app, como el buscador de Buscar (spec 29), para que se vea mientras se
  carga.
- **Leer código** es el botón más grande de la pantalla: a todo el ancho, 56 px de alto, ícono y texto.
- El campo Precio es de 16 px o más, con `inputMode="decimal"` y `enterKeyHint="done"`: Enter guarda.
- Editar y Borrar en la lista son botones de solo ícono de 44 px con `aria-label`.
- Avisos fijos abajo con el estilo del de Buscar. El de **Deshacer**, con el botón en `accent-400` como en Favoritos.
- El diseño visual se revisa al implementar con `/frontend-design` y `/ui-ux-pro-max`.
- 375 px sin scroll horizontal.

## Plan de implementación

1. **Visita (TDD):** `Visit` en `models.ts`, `src/lib/visit.ts` con `parseVisit`, `todayPriceAt`, `lastPriceAt`,
   `lastPriceElsewhere` y `visitPrices`, con tests. Casos: vencida a las 12 h, forma inválida, "hoy" en día local, otro
   comercio no cuenta, precios borrados fuera de la lista.
   **Verificar:** `npm test`.
2. **Store (TDD):** `visit`, `startVisit`, `endVisit`, `saveVisitPrice` (nuevo y reemplazo), `deletePrice`,
   `restoreVisitPrice`, la clave `preciolocal_visit` en `storage.ts`, `hydrate` y `resetUserData`, con tests en
   `store.test.ts`. `editStore` (spec 40) también actualiza `visit.store` si tiene una de las claves editadas, y
   `deleteStore` termina la visita de ese comercio.
   **Verificar:** `npm test`.
3. **Pantalla sin visita:** `src/app/cargar-en/` con `PriceStorePicker` y empezar la visita. La pestaña Cargar se activa
   en `/cargar-en` (`match` en `NavBar`).
   **Verificar:** en el navegador, elegir un comercio por GPS, uno usado y uno nuevo.
4. **Cargar un producto:** el comercio fijo con **Terminar**, **Leer código**, el buscador, el producto elegido o nuevo, el
   precio y **Guardar**.
   **Verificar:** en el navegador, cargar un propio, uno del catálogo, uno a mano y uno con un código que no está.
5. **Contexto y reemplazo:** las líneas de último precio, el precio de Precios Claros en la sucursal y el aviso de hoy con
   el reemplazo.
   **Verificar:** en el navegador, cargar dos veces el mismo producto y ver un solo precio de hoy en su detalle.
6. **Cargados ahora:** la lista con Editar, Borrar y **Deshacer**.
   **Verificar:** en el navegador, editar un monto, borrar uno, deshacer, y recargar la página con la lista entera.
7. **Entradas:** **Cargar precios acá** en la página del comercio, **Cargar varios acá** en Cargar precio, **Cargar en un
   comercio** en Mis aportes, **Cargar varios en un comercio** en la oferta del lector (`?ean=&monto=`), el aviso
   **Seguir** en Cargar precio y el `ConfirmDialog` de otra visita.
   **Verificar:** en el navegador, cada entrada, y empezar en otro comercio con una visita en curso.
8. **Docs:** `CLAUDE.md` (estructura, rutas, persistencia con `preciolocal_visit`, la sección nueva de Cargar en un
   comercio, Cargar, Estado Actual).

## Criterios de aceptación

- [ ] `/cargar-en` sin visita pide el comercio con **Usar mi ubicación**, **Comercios que usaste** y **Otro comercio**.
- [ ] Con visita, el comercio queda fijo arriba con "N cargados" y **Terminar**.
- [ ] **Leer código** abre el lector. Al leer un código propio o del catálogo, el producto aparece elegido con el foco en
      Precio.
- [ ] Un código que no está abre el formulario del producto nuevo con el código completado.
- [ ] Un producto sin código se puede buscar o cargar a mano en la misma pantalla.
- [ ] El lector nunca se abre solo.
- [ ] Con precios en ese comercio se ve "La última vez acá: $Y · dd/mm"; si no, el último en otro comercio.
- [ ] En una sucursal de Precios Claros que informa el producto se ve "Precios Claros informa $Z acá".
- [ ] Guardar suma el precio con el comercio de la visita, limpia el producto y deja el foco en **Leer código**.
- [ ] Con un precio de hoy en ese comercio se ve el aviso, el campo empieza con ese monto y guardar lo reemplaza: el detalle
      muestra un solo precio de hoy ahí.
- [ ] **Cargados ahora** lista los precios de la visita, del último al primero.
- [ ] **Editar** cambia el monto en línea; Escape cancela.
- [ ] **Borrar** saca el precio y **Deshacer** lo vuelve a poner en su lugar, con el mismo monto y fecha.
- [ ] Borrar un precio de un producto creado en la visita no borra el producto.
- [ ] Recargar la página conserva el comercio y la lista de la visita.
- [ ] Ir a otra sección y volver a `/cargar-en` sigue la misma visita, con la misma lista.
- [ ] Con cuenta, un precio guardado en la visita llega a la base sin tocar **Terminar**.
- [ ] Una visita de hace más de 12 h no aparece al abrir la app.
- [ ] **Terminar** con precios lleva a la página del comercio con "Cargaste N precios en <comercio>".
- [ ] Empezar en otro comercio con una visita con precios pide confirmar.
- [ ] **Cargar precios acá** (página del comercio), **Cargar varios acá** (Cargar precio), **Cargar en un comercio** (Mis
      aportes) y **Cargar varios en un comercio** (oferta del lector) llevan a `/cargar-en`.
- [ ] Desde la oferta del lector con un monto, el producto aparece elegido con ese monto.
- [ ] Con una visita activa, Cargar precio muestra "Estás cargando en <comercio>" con **Seguir**.
- [ ] Cerrar sesión borra la visita.
- [ ] Editar en Mis aportes el comercio de la visita cambia el comercio fijo arriba; eliminarlo termina la visita.
- [ ] Con cuenta, los precios de la visita llegan a otro dispositivo; la visita no.
- [ ] `parseVisit`, `todayPriceAt`, `saveVisitPrice`, `deletePrice` y `restoreVisitPrice` tienen tests.
- [ ] 375 px sin scroll horizontal en `/cargar-en`.
- [ ] `npm run lint`, `npm test` y `npm run build` sin errores ni warnings.

## Decisiones

- **Sí:** pantalla propia (`/cargar-en`) y no un modo dentro de Cargar precio. Elegido así por el usuario: el comercio
  fijo y un solo paso por producto. Reusa `PriceStorePicker`, `PriceProductPicker` y `ManualProductFields`.
- **Sí:** cuatro entradas (página del comercio, Cargar precio, Mis aportes y la oferta del lector). Elegido así por el
  usuario.
- **Sí:** la visita en `localStorage`. Elegido así por el usuario: en el súper el iPhone recarga la página al volver a la
  app. También sirve para un comercio que todavía no está en ningún registro (uno nuevo o una sucursal sin precios).
- **No:** pasar el comercio por la URL. Un comercio a mano no tiene `id`, y una sucursal o un comercio nuevo no están en
  Mis aportes.
- **No:** sincronizar la visita. Es de ese teléfono y de ese momento.
- **Sí:** vence a las 12 h. Una visita olvidada no aparece al otro día con el comercio de ayer.
- **Sí:** el botón **Leer código** cada vez, sin abrir el lector solo. Elegido así por el usuario: es más predecible.
- **No:** el lector abierto leyendo códigos seguidos. Cada producto necesita su precio antes del siguiente.
- **Sí:** productos sin código con el buscador y a mano. Elegido así por el usuario: pan, fiambre y verdura son lo que el
  SEPA no tiene.
- **Sí:** último precio acá y el de Precios Claros en la sucursal. Elegido así por el usuario: ayuda a notar un error de
  tipeo sin pedir ubicación.
- **No:** la comparación completa de "¿Cuánto sale acá?". Pide ubicación y más consultas, y no hace falta para cargar.
- **Sí:** reemplazar el precio de hoy en ese comercio. Elegido así por el usuario: el historial no se llena de duplicados
  del mismo día.
- **Sí:** la lista de la visita con editar y borrar. Elegido así por el usuario. Corregir enseguida es más fácil que
  buscarlo después.
- **Sí:** borrar con **Deshacer**, sin confirmar. En el comercio se carga rápido, y un toque sin querer se corrige igual
  que en Favoritos.
- **Sí:** borrar un precio no borra el producto creado en la visita. Un producto con código no se puede eliminar (spec 33)
  y uno sin código se elimina desde su detalle.
- **Sí:** confirmar antes de reemplazar una visita con precios en otro comercio. Sin precios, no hay nada que perder.
- **Sí:** cerrar sesión borra la visita. Su comercio y sus precios pueden ser de la cuenta que se va.
- **Sí:** `deletePrice` como acción general. La spec 42 la reusa para borrar precios desde Mis aportes.

## Riesgos

| Riesgo | Mitigación |
|---|---|
| El iPhone recarga la página en medio de una carga y se pierde lo escrito sin guardar | La visita y lo guardado sobreviven. Se pierde solo el producto en curso, que es un paso. |
| Reemplazar el precio de hoy pisa uno que se cargó a propósito dos veces (cambió en el día) | El aviso dice que se reemplaza antes de guardar. Para guardar los dos, se carga desde Cargar precio. |
| Un precio reemplazado y compartido con el grupo cambia de huella y pierde los votos | Es el mismo comportamiento que editar el monto en el detalle (spec 23). |
| La visita queda con un comercio que se editó en Mis aportes | `editStore` (spec 40) también actualiza `visit.store` si tiene el `storeKey` editado. Si se eliminó, la visita se termina. |
| Sin conexión no se resuelve un código del catálogo | `useEanLookup` cae en el formulario del producto nuevo con el código, como en Cargar precio. |

## Qué **no** entra en esta spec

- Editar productos o precios fuera de la visita (spec 42).
- El lector abierto leyendo códigos seguidos.
- La comparación de "¿Cuánto sale acá?" contra los comercios cercanos.
- Visitas sincronizadas o en varios comercios.
- Promociones u ofertas.

Cada uno de esos, si llega, va en su propia spec.
