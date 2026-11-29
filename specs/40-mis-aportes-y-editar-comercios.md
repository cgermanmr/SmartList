# SPEC 40 — Mis aportes y editar comercios

> **Estado:** Implementado
> **Depende de:** [SPEC 14](14-carrito-por-comercio.md), [SPEC 21](21-cuenta-y-sincronizacion.md), [SPEC 23](23-validacion-de-precios.md), [SPEC 26](26-cargar-precio-en-el-comercio.md), [SPEC 33](33-eliminar-producto.md), [SPEC 35](35-direccion-y-punto-del-comercio.md), [SPEC 36](36-vinculo-solo-en-productos-a-mano.md)
> **Fecha:** 2026-11-29
> **Objetivo:** Una página **Mis aportes**, a la que se entra desde Cuenta, que lista los comercios, productos y precios propios, con una página por comercio que muestra sus productos y precios y permite editarlo o eliminarlo.

## Por qué existe esta spec

Hoy no hay un lugar donde ver todo lo que uno cargó. Un comercio cargado a mano no se puede corregir. No tiene un
catálogo propio: va **copiado** en cada `Price.storeRef` (y `store` / `barrio`), en cada `CartItem.store` y en cada
`Purchase` (`store`, `barrio` y el `store` de cada ítem). Un error de tipeo ("Cotto") o una dirección mal puesta queda
para siempre. Y "Coto" en "Caballito" y "Coto" sin barrio son dos comercios distintos (`storeKey`).

Esta spec agrega la página, la página de cada comercio y la edición de comercios, que es lo nuevo y lo más delicado: un
cambio reescribe muchos registros a la vez. Siguen dos specs:

- **Spec 41 — Cargar en un comercio:** elegir un comercio y leer un producto tras otro para cargarle el precio, o darlo
  de alta si no aparece.
- **Spec 42 — Editar productos y precios** desde Mis aportes y desde la página del comercio.

## Alcance

**Incluye:**

- Ruta nueva `/mis-aportes` (`src/app/mis-aportes/page.tsx`), con un link desde `/cuenta` que se ve con sesión y sin ella.
- Tres pestañas con contador: **Comercios (N)**, **Productos (N)** y **Precios (N)**, cada una con su filtro de texto.
- **Comercios**: todos los comercios propios (de precios, carrito y compras), agrupados por `storeKey`. Cada uno abre su
  página.
- **Página del comercio** (`/mis-aportes/comercio?k=<storeKey>`): sus datos con **Editar**, **Mapa** y **Eliminar**, y
  debajo **todos sus productos**, cada uno con sus precios en ese comercio y el link a su detalle.
- **Editar** un comercio cargado a mano (nombre, dirección, barrio y punto) con el formulario de *Otro comercio*
  (`OtherStoreForm`, spec 35) en un modal. El cambio se aplica a **todos** sus precios, ítems del carrito y compras, en un
  solo `set`.
- Si el nombre y el barrio nuevos coinciden con otro comercio propio, se avisa y, al confirmar, **se juntan**.
- **Eliminar** un comercio cargado a mano que no está en ninguna compra: se borran sus precios y sus ítems del carrito
  pasan a "Sin comercio".
- Con sesión, en un grupo y con **Compartir mis precios**, el modal avisa que los votos del grupo sobre esos precios dejan
  de contar.
- Las sucursales de Precios Claros (`sepaId`) aparecen en la lista y tienen su página, con sus productos y **Mapa**,
  pero sin **Editar** ni **Eliminar**.
- **Productos**: todos los productos propios, con la etiqueta "Precios Claros" o "A mano" (`isFromSepa`). Cada fila abre
  el detalle.
- **Precios**: todos los precios propios, del más nuevo al más viejo. Cada fila abre el detalle del producto.
- `OtherStoreForm` recibe un comercio inicial para editarlo.

**Fuera de alcance:**

- Editar o eliminar un producto o un precio desde Mis aportes o desde la página del comercio (spec 42). Mientras tanto,
  cada uno lleva al detalle, donde ya se edita el monto en línea y se cambian la foto y el vínculo.
- Cargar precios o productos desde la página del comercio (spec 41: modo de carga en un comercio).
- Editar o eliminar una sucursal de Precios Claros.
- Eliminar un comercio que está en alguna compra, o cambiar algo de las compras que no sea el comercio editado.
- Un catálogo de comercios (`Store` con `id`): los comercios siguen copiados dentro de cada registro.
- Separar los precios cargados a mano de los que registró el checkout (`Price.source`).
- Un acceso desde la barra de navegación o desde Cargar.
- Compartir los comercios con el grupo o con otros usuarios.

## Reglas

### Entrada

- En `/cuenta`, una fila **Mis aportes** con chevron y debajo "N comercios · N productos · N precios", que lleva a
  `/mis-aportes`. Se ve en todos los estados de la página: sin sesión, con sesión y con la sesión vencida.
- `/mis-aportes` funciona sin cuenta y sin Supabase: los datos son los del teléfono.
- Arriba de la página, el link "Cuenta" con flecha para volver (como en `/grupo`) y el `<h1>` "Mis aportes".
- No está en la barra de navegación: ninguna pestaña queda activa.

### Pestañas

- `role="tablist"` con **Comercios (N)**, **Productos (N)** y **Precios (N)**, en ese orden. Abre en Comercios.
- La pestaña elegida y el texto de cada filtro son estado local: se conservan al volver con `<Activity>` y se pierden al
  recargar.
- Cada pestaña tiene su filtro (`type="search"`, label `sr-only`, ícono `Search` adentro):
  - Comercios: nombre, dirección o barrio, sin distinguir mayúsculas ni acentos.
  - Productos: `filterProducts` (nombre, marca, categoría y EAN, como Buscar).
  - Precios: el nombre del producto o el del comercio.
- Cada lista muestra hasta 50 filas y "Ver 50 más".
- Con un filtro sin coincidencias: "Ningún comercio coincide con "<texto>"" (o "producto" / "precio").

### Comercios

- **De dónde salen** (`ownStores`): el comercio de cada precio (`priceStoreRef`, solo si tiene nombre), de cada ítem del
  carrito con `store` y de cada compra (el `store` de sus ítems o, si no tiene, `store` + `barrio` de la compra). Se
  agrupan por `storeKey`.
- **Qué datos se muestran:** los del uso más reciente (por la fecha del precio o la compra; el carrito cuenta como ahora).
  Si ese no tiene dirección o punto, se completan con los del uso más reciente que los tenga.
- **Orden:** del usado más recientemente al más viejo.
- **Fila:** un link (`.list-row`, chevron) a la página del comercio, con el nombre, la dirección o el barrio (si tiene),
  la etiqueta "Precios Claros" en una sucursal del SEPA y la línea "8 productos · 12 precios · 3 compras · 1 en el
  carrito" (solo las partes mayores a 0).
- **Vacía:** "Todavía no cargaste comercios" y "Se suman al cargar un precio o al comprar en un comercio." con el link
  **Cargar un precio** (`/upload?tab=precio`, `.btn-secondary`).

### Página del comercio (`/mis-aportes/comercio?k=<storeKey>`)

- `src/app/mis-aportes/comercio/page.tsx` (Server Component con `<Suspense>`) envuelve a `StorePage.tsx`, que lee `k`
  con `useSearchParams` (Cache Components lo exige). El link usa `encodeURIComponent(storeKey)`.
- Arriba, el link "Mis aportes" con flecha para volver.
- **Encabezado:** el nombre como `<h1>`, la dirección y el barrio, la etiqueta "Precios Claros" o "A mano", y la línea
  de conteos de la fila.
- **Acciones:** **Editar** y **Eliminar** (solo sin `sepaId`) y **Mapa** (con coordenadas, `BranchMap`). En una sucursal
  del SEPA, en lugar de Editar y Eliminar: "Sucursal de Precios Claros: sus datos no se editan."
- **Productos** (`storeProducts`): cada producto propio que tiene un precio, un ítem del carrito o un ítem de una compra
  en ese comercio. Primero el que tiene el precio más reciente ahí y al final el que tiene el más viejo. Los que no
  tienen precios ahí van después, por nombre.
  - Filtro (`filterProducts`) si hay más de 10.
  - Cada fila: imagen de 40 px (`ProductImage`, con la foto propia primero), nombre, "Último $X · dd/mm" del precio más
    reciente en ese comercio (o "Sin precios acá"), "N precios" y, si corresponde, "En el carrito" o "En 2 compras".
  - La fila es un botón (`aria-expanded`, chevron) que la despliega. Una desplegada a la vez.
  - Desplegada: sus precios en ese comercio, del más nuevo al más viejo, con monto y fecha `dd/mm/aaaa`, y el link **Ver
    detalle** a `/product/[id]`.
  - Hasta 20 productos y "Ver N más".
  - Un producto que ya no existe (un ítem de compra de un producto eliminado) no se muestra.
  - Sin productos: "Este comercio no tiene productos".
  - Una consulta de imágenes (`useSepaImages`) y una de fotos (`useProductPhotos`).
- **Comercio que no existe** (`k` vacío, inválido o eliminado en otra pestaña): "Este comercio ya no está en tus aportes"
  con el link **Ir a Mis aportes**.
- La página se actualiza sola con el store: un precio cargado en otra pantalla aparece al volver.

### Editar un comercio

- **Editar** abre un modal (`<dialog>`, pantalla completa en el celular, tarjeta desde `sm`) titulado "Editar comercio",
  con `OtherStoreForm` completado con los datos que muestra la fila: nombre, dirección, barrio y punto. El botón dice
  **Guardar cambios**.
- El formulario funciona igual que en Cargar precio: sugerencias de Georef, **Marcar en el mapa**, **Quitar** el punto y
  **Completar la dirección** (spec 35).
- Lo que se guarda **reemplaza** los datos del comercio en todos sus registros. Quitar la dirección o el punto los quita
  de todos (a diferencia de "Cambiar comercio" del carrito, que no borra lo que había).
- **Registros que cambian** (`applyStoreEdit`), todos los que tienen el `storeKey` del comercio editado:
  - Cada precio: `storeRef` = el comercio editado, `store` = su nombre y `barrio` = el suyo o `NO_BARRIO`.
  - Cada ítem del carrito: `store` = el comercio editado. El precio y la cantidad no cambian.
  - Cada compra: `store` y `barrio` de la compra (sin `barrio` si el editado no tiene) y el `store` de cada ítem que tenía
    ese comercio. El total, los montos y la fecha no cambian.
- El comercio editado nunca lleva `sepaId` ni `chain`.
- Los cambios van en **un solo `set`**. Con cuenta, cada registro cambiado se encola como cualquier otro (spec 21).
- Si nada cambió, **Guardar cambios** cierra el modal sin tocar nada.
- Al guardar: el modal se cierra, la página muestra los datos nuevos y aparece el aviso fijo abajo "Comercio
  actualizado" (`role="status"`, 3 s). Si cambió el `storeKey`, la dirección pasa a la clave nueva con
  `router.replace` (no suma una entrada al historial del navegador).
- **Coincide con otro comercio:** si el `storeKey` nuevo es distinto del anterior y es el de otro comercio propio sin
  `sepaId`, antes de guardar se abre un `ConfirmDialog`: "Ya tenés <nombre> (<barrio>). Se van a juntar en un solo
  comercio, con los datos que escribiste." con **Juntar** y **Cancelar**. Al confirmar, los registros de los **dos**
  comercios quedan con los datos editados. Cancelar vuelve al formulario sin perder lo escrito.
- **Aviso del grupo:** con sesión, en un grupo (`useMyGroup`) y con **Compartir mis precios**, el modal muestra debajo del
  formulario "Los votos de tu grupo sobre los precios de este comercio dejan de contar." (la huella del precio incluye
  `store`, `barrio` y `storeRef`, spec 23). Sin grupo, sin compartir o sin sesión no dice nada.
- El modal se cierra con Escape, con **Cancelar** y al ocultarse la página con `<Activity>`, sin guardar.

### Eliminar un comercio

- **Eliminar** solo está habilitado si el comercio no está en ninguna compra. Si está, el botón queda deshabilitado
  (`aria-disabled`, se puede enfocar) con el motivo en `aria-describedby`: "No se puede eliminar: está en 3 compras de tu
  historial. Podés editarlo." (con 1, "en 1 compra").
- Al tocarlo, un `ConfirmDialog` (`danger`): "¿Eliminar <nombre>?" con "Se borran sus N precios y sus N productos del
  carrito pasan a "Sin comercio". No se puede deshacer." (solo las partes mayores a 0). Con sesión suma "También en tus
  otros dispositivos.".
- Al confirmar (`deleteStore`), en un solo `set`: se borran los precios con ese `storeKey` y los ítems del carrito con ese
  comercio quedan sin `store` (precio y cantidad no cambian). Los productos no se borran.
- Después: va a `/mis-aportes` reemplazando la página del comercio en el historial del navegador, con el aviso
  "<nombre> eliminado" (3 s) en la pestaña Comercios. El aviso pasa con `flash` del store, como al eliminar un producto
  (spec 33): Mis aportes lo muestra y lo borra.
- `deleteStore` vuelve a revisar las compras y devuelve `false` sin cambiar nada si el comercio está en alguna (otra
  pestaña pudo registrar una compra mientras tanto).

### Productos

- Todos los productos propios, por nombre (`localeCompare` en `es`).
- Cada fila es un link a `/product/[id]` (`.list-row`): imagen de 40 px (`ProductImage`, con la foto propia primero),
  nombre, la línea "Marca · 500 g" (lo que exista), la etiqueta "Precios Claros" o "A mano" y "N precios" (o "Sin
  precios").
- Una consulta de imágenes (`useSepaImages`) y una de fotos (`useProductPhotos`) para las filas visibles.
- **Vacía:** "Todavía no tenés productos" con el link **Cargar un precio**.

### Precios

- Todos los precios propios, del más nuevo al más viejo (`new Date(p.date)`).
- Cada fila es un link al detalle del producto: nombre del producto, monto, comercio (nombre y barrio, o "Sin comercio")
  y fecha `dd/mm/aaaa`.
- Un precio cuyo producto ya no existe no se muestra.
- **Vacía:** "Todavía no cargaste precios" con el link **Cargar un precio**.

## Modelo de datos

No hay datos nuevos ni claves nuevas en `localStorage`, ni cambios en la base. Los comercios siguen copiados dentro de cada
registro.

Módulo nuevo `src/lib/own-stores.ts`, sin React:

```typescript
interface OwnStore {
  key: string;        // storeKey
  store: StoreRef;    // los datos que se muestran: el uso más reciente, con dirección y punto completados
  fromSepa: boolean;  // tiene sepaId: se ve, no se edita
  products: number;   // productos distintos (los de storeProducts)
  prices: number;     // precios con ese comercio
  purchases: number;  // compras que lo usan (en la compra o en algún ítem)
  inCart: number;     // ítems del carrito con ese comercio
  lastUsed: number;   // ms del uso más reciente (el carrito cuenta como now)
}

ownStores(prices: Price[], cart: CartItem[], purchases: Purchase[], now: number): OwnStore[]
filterStores(stores: OwnStore[], query: string): OwnStore[]

interface StoreProduct {
  product: Product;
  prices: Price[];     // sus precios en ese comercio, del más nuevo al más viejo
  inCart: boolean;
  purchases: number;   // compras con ese producto en ese comercio
}
// Los productos de la página del comercio, en el orden de la página
storeProducts(key: string, products: Product[], prices: Price[], cart: CartItem[], purchases: Purchase[]): StoreProduct[]
mergeTarget(stores: OwnStore[], key: string, edited: StoreRef): OwnStore | null  // el otro comercio con el storeKey nuevo
applyStoreEdit(
  data: { prices: Price[]; cart: CartItem[]; purchases: Purchase[] },
  keys: string[],     // el editado y, si se juntan, el otro
  edited: StoreRef,
): { prices: Price[]; cart: CartItem[]; purchases: Purchase[] }  // la misma referencia en lo que no cambió
storeDeleteBlockedReason(store: OwnStore): string | null
```

Acciones nuevas en `src/lib/store.ts`:

```typescript
// Reescribe el comercio de esas claves en precios, carrito y compras, en un solo set
editStore: (keys: string[], store: StoreRef) => void;
// Borra sus precios y lo saca del carrito; false sin cambios si está en alguna compra o tiene sepaId
deleteStore: (key: string) => boolean;
```

`OtherStoreForm` suma una prop:

```typescript
initial?: StoreRef;  // completa nombre, dirección, barrio y punto ("marcado en el mapa") para editar
```

## UI/UX

- Pestañas como las de Cargar: 44 px, la activa en `primary-700` con `aria-selected`.
- Filas de comercio en una `.card` con `.list-row`. La etiqueta "Precios Claros" o "A mano" es una píldora chica en
  `primary-50` con texto `primary-700`.
- **Editar** (`Pencil`), **Mapa** (`MapPin`) y **Eliminar** (`Trash2`, en rojo) con ícono y texto, 44 px. En el celular,
  Mapa puede ir solo con ícono y `aria-label="Ver <comercio> en el mapa"`.
- La fila **Mis aportes** de Cuenta lleva el ícono `ClipboardList` y el estilo de la fila **Grupo**.
- Avisos fijos abajo con el estilo del de Buscar (`bg-primary-900`, `role="status"`, por encima de la barra inferior).
- El diseño visual se revisa al implementar con `/frontend-design` y `/ui-ux-pro-max`.
- 375 px sin scroll horizontal.

## Plan de implementación

1. **Lista de comercios (TDD):** `ownStores` y `filterStores` en `src/lib/own-stores.ts`, con tests. Casos: precios,
   carrito y compras viejas (solo `store` + `barrio`) del mismo comercio se juntan por `storeKey`. Gana el uso más
   reciente, con dirección y punto completados. Orden. Conteos. Sucursal del SEPA con `fromSepa`. Precios sin comercio
   afuera.
   **Verificar:** `npm test`.
2. **Editar (TDD):** `mergeTarget` y `applyStoreEdit`, con tests. Casos: reescribe precios (`storeRef`, `store`,
   `barrio`), carrito y compras (compra e ítems). No toca montos, cantidades, fechas ni otros comercios. Quitar la
   dirección o el punto los quita. Juntar dos claves. Misma referencia sin cambios. `editStore` en `store.ts` con un
   test de un solo `set`.
   **Verificar:** `npm test`.
3. **Eliminar (TDD):** `storeDeleteBlockedReason` y `deleteStore`, con tests. Casos: bloqueado con compras y con
   `sepaId`. Borra sus precios y deja sin comercio sus ítems del carrito. No borra productos.
   **Verificar:** `npm test`.
4. **Formulario para editar:** prop `initial` en `OtherStoreForm`. Cargar precio y el carrito no cambian.
   **Verificar:** en el navegador, Otro comercio en Cargar precio y en el carrito funciona igual.
5. **Productos del comercio (TDD):** `storeProducts`, con tests. Casos: productos de precios, carrito y compras del
   comercio, sin repetir. Orden por el precio más reciente ahí y los sin precio al final. Productos eliminados afuera.
   **Verificar:** `npm test`.
6. **Página y pestaña Comercios:** `src/app/mis-aportes/page.tsx` con el link de vuelta, las pestañas, la lista de
   comercios con filtro y los estados vacíos. Productos y Precios vacías por ahora.
   **Verificar:** en el navegador, `/mis-aportes` con comercios a mano, del SEPA y solo de compras.
7. **Página del comercio:** `src/app/mis-aportes/comercio/` con el encabezado, Mapa, la lista de productos desplegables
   con sus precios y **Ver detalle**, y el estado "ya no está".
   **Verificar:** en el navegador, un comercio a mano, una sucursal del SEPA y una clave inválida en la dirección.
8. **Editar en la página del comercio:** modal con `OtherStoreForm`, el `ConfirmDialog` de juntar, el aviso del grupo y el aviso
   "Comercio actualizado".
   **Verificar:** en el navegador, editar el nombre, ver la dirección con la clave nueva y ver el cambio en el detalle de un producto, en el carrito, en el
   historial y en Gastos. Juntar "Cotto" con "Coto". Quitar el punto.
9. **Eliminar en la página del comercio:** botón con motivo, `ConfirmDialog` y aviso.
   **Verificar:** en el navegador, eliminar un comercio sin compras, volver a Mis aportes con el aviso y ver sus precios
   fuera del detalle y su ítem en "Sin
   comercio". Ver el motivo en uno con compras.
10. **Pestañas Productos y Precios:** listas con filtro, links al detalle y estados vacíos.
   **Verificar:** en el navegador, con productos de Precios Claros y a mano, y con precios sin comercio.
11. **Entrada desde Cuenta:** la fila **Mis aportes** con los contadores en `/cuenta`, con sesión y sin ella.
   **Verificar:** en el navegador, sin sesión y con sesión.
12. **Docs:** `CLAUDE.md` (estructura, rutas, la sección nueva de Mis aportes, Cuenta, Estado Actual) y las specs 41 y 42
    en `docs/` como siguientes pasos.

## Criterios de aceptación

- [ ] `/cuenta` muestra la fila **Mis aportes** con "N comercios · N productos · N precios", con sesión y sin ella.
- [ ] `/mis-aportes` tiene las pestañas **Comercios (N)**, **Productos (N)** y **Precios (N)**, y abre en Comercios.
- [ ] Un comercio que aparece en precios, en el carrito y en una compra se ve una sola vez, con los tres conteos.
- [ ] "Coto" sin barrio y "Coto" en Caballito se ven como dos comercios.
- [ ] Una compra de antes, sin `store` en los ítems, suma su comercio a la lista.
- [ ] El filtro de Comercios encuentra por nombre, dirección o barrio, sin importar los acentos.
- [ ] Tocar un comercio abre su página con sus datos, **Editar**, **Mapa** (con coordenadas) y **Eliminar**.
- [ ] La página del comercio lista todos los productos con un precio, un ítem del carrito o una compra en ese comercio,
      sin repetir.
- [ ] Desplegar un producto muestra sus precios en ese comercio y **Ver detalle** lleva a su detalle.
- [ ] Un precio cargado en ese comercio desde Cargar precio aparece en su página al volver.
- [ ] Con una clave que no existe en la dirección, la página dice "Este comercio ya no está en tus aportes".
- [ ] Una sucursal de Precios Claros tiene su página con sus productos y **Mapa**, sin **Editar** ni **Eliminar**.
- [ ] **Editar** abre el formulario completado con nombre, dirección, barrio y punto del comercio.
- [ ] Cambiar el nombre de un comercio lo cambia en todos sus precios (detalle del producto y Comercios cercanos), en el
      carrito, en el historial de compras y en Gastos.
- [ ] Editar un comercio no cambia ningún monto, cantidad, total ni fecha.
- [ ] Quitar el punto de un comercio lo quita de todos sus registros: deja de tener **Mapa**.
- [ ] Editar "Cotto" a "Coto" con el mismo barrio que otro "Coto" pide confirmar y, al confirmar, queda un solo comercio
      con los precios de los dos.
- [ ] Con un grupo y **Compartir mis precios**, el modal muestra el aviso de los votos; sin grupo, no.
- [ ] **Eliminar** está deshabilitado con el motivo en un comercio que está en alguna compra.
- [ ] Eliminar un comercio sin compras borra sus precios y deja sus ítems del carrito en "Sin comercio" con el mismo
      precio y cantidad.
- [ ] Después de eliminar, se vuelve a Mis aportes con el aviso y **Atrás** no vuelve a la página del comercio.
- [ ] Después de editar un comercio cambiándole el nombre, la dirección de su página tiene la clave nueva.
- [ ] Eliminar un comercio no borra ningún producto.
- [ ] Con cuenta, una edición y una eliminación llegan a otro dispositivo de la cuenta.
- [ ] La pestaña Productos lista todos los productos propios, con "Precios Claros" o "A mano", y cada fila abre el detalle.
- [ ] La pestaña Precios lista todos los precios, del más nuevo al más viejo, y cada fila abre el detalle del producto.
- [ ] Cargar precio y "Cambiar comercio" del carrito siguen funcionando igual con `OtherStoreForm`.
- [ ] `ownStores`, `storeProducts`, `applyStoreEdit`, `storeDeleteBlockedReason`, `editStore` y `deleteStore` tienen tests.
- [ ] 375 px sin scroll horizontal en `/mis-aportes`, en la página del comercio y en el modal.
- [ ] `npm run lint`, `npm test` y `npm run build` sin errores ni warnings.

## Decisiones

- **Sí:** dividir en tres specs. Elegido así por el usuario: esta con la página y los comercios, la 41 con el modo de
  carga en un comercio y la 42 con editar productos y precios. Los comercios son lo nuevo y lo más delicado, y la carga
  en el comercio suma aportes nuevos antes de editar los viejos.
- **Sí:** una página por comercio con todos sus productos. Elegido así por el usuario: al editar un comercio se ve qué
  tiene y se va a cada producto. Una fila desplegable en la lista quedaba larga.
- **No:** la lista de productos dentro del modal de Editar. Lo alarga y al ir a un detalle se pierde lo escrito.
- **Sí:** agrupar por producto en la página del comercio. Responde "qué productos tengo acá" y cada uno lleva a su
  detalle. Los precios del producto se ven al desplegarlo.
- **Sí:** la página del comercio con `?k=<storeKey>` y no `/mis-aportes/comercio/[key]`. La clave tiene `|` y espacios, y
  no hay un `id` de comercio. `useSearchParams` con `<Suspense>`, como Cargar.
- **Sí:** `flash` para el aviso después de eliminar, como la spec 33. La página del comercio ya no existe al mostrarse el
  aviso.
- **Sí:** el nombre "Mis aportes" y la entrada desde Cuenta. Elegido así por el usuario. Retoma el nombre del feature 08
  ("aportes") y la barra no tiene lugar para otra pestaña.
- **Sí:** la fila en Cuenta también sin sesión. Los datos son del teléfono: no hace falta cuenta para verlos.
- **No:** ícono propio en el header ni pestaña. El header ya tiene logo, WhatsApp, cuenta y total del carrito. Sin
  Supabase no hay ícono de cuenta: la página solo se abre con la dirección (no pasa en producción).
- **Sí:** pestañas con contador. Elegido así por el usuario: en el celular evita una página larga.
- **Sí:** todos los productos y precios propios, con la etiqueta de origen. Elegido así por el usuario. Un precio no
  guarda si salió de Cargar o del checkout.
- **No:** `Price.source`. Los precios de antes no lo tendrían y la lista quedaría a medias.
- **Sí:** el comercio se identifica con `storeKey`, como en el carrito y "Comercios que usaste". Es la única identidad que
  existe hoy.
- **No:** un catálogo de comercios con `id`. Necesita migrar todos los registros y la sincronización. Queda para el
  prerrequisito "Catálogo de comercios" de `docs/README.md`.
- **Sí:** editar reescribe precios, carrito y compras. Elegido así por el usuario: si no, Gastos y "Comercios que usaste"
  partirían el comercio en dos.
- **Sí:** lo editado reemplaza todo, también la dirección y el punto quitados. En este formulario se ven los datos
  actuales: quitar algo es a propósito.
- **Sí:** juntar con aviso cuando el comercio nuevo coincide con otro. Elegido así por el usuario. Sirve para arreglar
  duplicados.
- **Sí:** al juntar, los registros de los dos comercios quedan con los datos editados. Si no, el mismo `storeKey` tendría
  dos direcciones.
- **No:** editar sucursales de Precios Claros. Elegido así por el usuario: sus datos vienen del catálogo y se identifican
  por `sepaId`.
- **Sí:** eliminar solo sin compras. Elegido así por el usuario: el historial no se toca, igual que con los productos
  (spec 33). Con compras, se puede editar.
- **Sí:** eliminar borra sus precios. Elegido así por el usuario. Un precio sin comercio no sirve para Comercios cercanos
  ni para el grupo.
- **Sí:** el carrito queda en "Sin comercio" al eliminar, con el mismo precio. El ítem es una compra pendiente: no se
  pierde.
- **Sí:** avisar de los votos solo si se comparten los precios. Elegido así por el usuario. La huella incluye `store`,
  `barrio` y `storeRef`: cualquier edición los anula.
- **No:** cambiar la huella de la base para conservar los votos. Un precio con otro comercio es otro precio para quien lo
  votó.
- **Sí:** en esta spec las filas de Productos y Precios y los productos de la página del comercio llevan al detalle.
  Elegido así por el usuario. El detalle ya edita el monto, la foto y el vínculo. La spec 42 agrega Editar en la misma
  fila.
- **No:** un botón "Cargar precios acá" en la página del comercio en esta spec. Es la entrada natural del modo de carga y
  llega con la spec 41.

## Riesgos

| Riesgo | Mitigación |
|---|---|
| Una edición reescribe cientos de registros y, con cuenta, encola todos | Un solo `set`. La cola tiene uno por `collection + id` y sube de a 500 (spec 21). |
| Otro dispositivo sigue cargando precios con el nombre viejo antes de sincronizar | El comercio vuelve a aparecer con el nombre viejo. Se edita de nuevo y se junta con el aviso. |
| Juntar por error dos comercios distintos | El `ConfirmDialog` nombra el comercio con el que se junta. No se puede deshacer, igual que eliminar. |
| Editar un comercio compartido anula los votos del grupo | El modal lo avisa si se comparten los precios. |
| Una compra se registra en otra pestaña mientras se confirma eliminar | `deleteStore` vuelve a revisar las compras y no cambia nada si hay alguna. |
| Muchos precios hacen lenta la pestaña Precios | Se muestran de a 50 y las imágenes se piden solo para las filas visibles. |
| La clave cambia al editar y un link viejo (otra pestaña, Atrás) queda sin comercio | `router.replace` a la clave nueva y el estado "Este comercio ya no está" con el link a Mis aportes. |

## Qué **no** entra en esta spec

- Cargar precios o productos desde un comercio, con el lector seguido (spec 41).
- Editar o eliminar productos y precios desde Mis aportes o la página del comercio (spec 42).
- Editar o eliminar sucursales de Precios Claros.
- Eliminar un comercio que está en alguna compra.
- Un catálogo de comercios con `id`.
- Distinguir los precios cargados a mano de los del checkout.
- Un acceso desde la barra de navegación, el header o Cargar.

Cada uno de esos, si llega, va en su propia spec.
