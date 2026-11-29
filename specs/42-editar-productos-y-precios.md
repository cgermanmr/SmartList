# SPEC 42 — Editar productos y precios

> **Estado:** Implementado
> **Depende de:** [SPEC 21](21-cuenta-y-sincronizacion.md), [SPEC 23](23-validacion-de-precios.md), [SPEC 26](26-cargar-precio-en-el-comercio.md), [SPEC 27](27-fotos-propias.md), [SPEC 33](33-eliminar-producto.md), [SPEC 36](36-vinculo-solo-en-productos-a-mano.md), [SPEC 40](40-mis-aportes-y-editar-comercios.md), [SPEC 41](41-cargar-en-un-comercio.md)
> **Fecha:** 2026-11-29
> **Objetivo:** Editar un producto cargado a mano y editar o borrar cualquier precio propio, desde Mis aportes, la página del comercio y el detalle del producto, con un modal para cada uno.

## Por qué existe esta spec

Un producto cargado a mano con un error de tipeo ("Yerba Playadito 1kg" sin la marca) queda así para siempre: el
detalle solo cambia la foto, el vínculo y la estrella. Un precio solo se corrige en el monto, en línea, en el detalle.
Si se cargó en el comercio equivocado o con otra fecha, no se puede arreglar, y fuera de la visita (spec 41) tampoco se
puede borrar.

La spec 40 dejó las filas de Productos y Precios llevando al detalle, y anunció que esta spec sumaría **Editar** en la
misma fila.

## Alcance

**Incluye:**

- **Editar producto** (`EditProductDialog`), solo en los productos cargados a mano (`!isFromSepa`): nombre, marca,
  presentación, categoría y foto.
- **Eliminar producto** al pie de ese modal, con las reglas y la confirmación de la spec 33.
- **Editar precio** (`EditPriceDialog`), en cualquier precio propio: monto, día y comercio.
- **Borrar precio** al tocar, con **Deshacer** durante 5 s, desde la fila y desde el modal.
- Entradas: la pestaña Productos y la pestaña Precios de Mis aportes, la página del comercio y el detalle del producto.
- En el detalle, el modal reemplaza la edición del monto en línea del historial de precios.
- Con votos del grupo sobre el precio, el modal avisa que dejan de contar.
- Acciones nuevas en el store: `editProduct`, `editPrice` y `restorePrice`.

**Fuera de alcance:**

- Editar un producto de Precios Claros (spec 36: sus datos son los del catálogo).
- Cambiar el código de barras en el modal: sigue con **Vincular**, **Cambiar vínculo** y **Quitar vínculo** del detalle.
- Dejar un precio sin comercio.
- Cambiar los ítems de una compra al editar o borrar un precio que registró esa compra (spec 43: un precio no guarda
  de qué compra salió).
- Cambiar el nombre en las compras del historial.
- Editar varios precios o productos a la vez.
- Editar la hora de un precio.
- Juntar dos productos.

## Reglas

### Editar producto

- Solo los productos con `isFromSepa(product) === false` (los cargados a mano y los guardados antes sin origen). Un
  producto de Precios Claros no muestra **Editar** en ningún lado.
- Campos, con los mismos componentes de Agregar producto:
  - **Nombre** (obligatorio): "Completá el nombre". Se guarda sin espacios de más.
  - **Marca**, **Presentación** (`SizeInput`), **Categoría** (`CategoryInput`, con `categorySuggestions`) y **Foto**
    (`PhotoField`), opcionales. Vacíos, el campo se borra del producto (no queda como texto vacío). La presentación va
    completa (número mayor a 0 y unidad) o no va, como en `productFromForm`.
- El modal abre con los datos del producto (`formFromProduct`). **Guardar cambios** aplica todo en un solo cambio; si
  no cambió nada, cierra sin tocar el store.
- **Foto**: como en los formularios de la spec 27, la nueva vive en memoria hasta guardar. Al guardar: primero
  `savePhoto` (IndexedDB), después `editProduct` con `photo` y, al final, `discardPhoto` de la anterior. Quitarla
  deja el producto sin `photo` y descarta la anterior. Si IndexedDB falla, se guardan los demás cambios y el aviso suma
  " No se pudo guardar la foto.". En el detalle, **Cambiar foto** y **Quitar foto** siguen como están.
- `editProduct(id, product)` reemplaza el producto y, en el **mismo `set`**, pasa el nombre nuevo a `productName` de
  su ítem del carrito. Las compras no cambian: guardan el nombre con el que se compró.
- Los campos que el modal no muestra se conservan: `id`, `ean`, `origin`, `favoriteAt` e `image`.
- Con un grupo, los demás integrantes ven el nombre nuevo en **Por validar** y en sus votos. Los votos no cambian: la
  huella (spec 23) no incluye el nombre.
- Al guardar: aviso "Producto actualizado" (3 s).

### Eliminar producto desde el modal

- Al pie del modal, **Eliminar producto** con las reglas de la spec 33 (`deleteBlockedReason`): con compras o con
  código de barras, deshabilitado (`aria-disabled`) con el motivo. Mismo `ConfirmDialog` y mismo mensaje
  (`deleteMessage`).
- En Mis aportes y en la página del comercio: al confirmar se cierra el modal, la fila desaparece y aparece el aviso
  "<nombre> eliminado" (3 s). La página no cambia.
- En el detalle: como en la spec 33, va a Buscar reemplazando el detalle en el historial, con el `flash`.
- En el detalle, el **Eliminar producto** del pie se queda: un producto de Precios Claros no tiene modal y ahí sigue
  viendo el motivo.

### Editar precio

- Cualquier precio propio, de cualquier producto (también de Precios Claros y los que registró el checkout).
- Campos:
  - **Precio ($)** (obligatorio, teclado decimal): vacío, 0 o no numérico → "Completá el precio".
  - **Fecha** (`<input type="date">`, `max` = hoy en hora local): vacía → "Completá la fecha"; posterior a hoy → "La
    fecha no puede ser posterior a hoy". Cambiar el día conserva la hora y los minutos locales del precio
    (`withDay`); si así queda en el futuro (hoy, a una hora que todavía no llegó), queda en ahora.
  - **Comercio** (`PriceStorePicker` con el título "Comercio"): GPS (sucursales a menos de 200 m), Comercios que usaste
    y Otro comercio, como en Cargar precio. Abre con el comercio del precio (`priceStoreRef`) elegido. No hay opción
    "Sin comercio": un precio no puede quedar sin comercio.
- Un precio guardado antes **sin comercio** abre con el bloque Comercio sin elegir y la nota "Este precio no tiene
  comercio". Se puede guardar cambiando solo el monto o la fecha; sigue sin comercio hasta que se elija uno.
- Con un comercio nuevo, el precio se reescribe como en `priceAt`: `storeRef`, `store` = su nombre y `barrio` = el suyo
  o "Sin especificar".
- `editPrice(id, price)` reemplaza el precio en un solo `set`. Sin cambios, el modal cierra sin tocar el store.
- No junta precios: si en el comercio nuevo ya hay otro precio del mismo producto ese día, quedan los dos.
- **Visita (spec 41):** si el precio es de la visita en curso y pasa a otro comercio (otro `storeKey`), sale de
  **Cargados ahora** en el mismo `set`. Cambiar el monto o la fecha no lo saca.
- La compra que registró el precio no cambia.
- Al guardar: aviso "Precio actualizado" (3 s).

### Aviso de votos

- Con sesión, el modal pide los votos de ese precio (`useOwnPriceVotes([price.id])`). Si hay votos que cuentan
  (`priceValidation(...).votes.length > 0`), muestra el aviso ámbar "Los votos de tu grupo sobre este precio dejan de
  contar si cambiás el precio, la fecha o el comercio."
- Sin sesión, sin grupo, mientras carga o si la consulta falla, no hay aviso.

### Borrar precio

- En la fila (ícono `Trash2`, 44 px, `aria-label="Borrar precio de <producto> $X del dd/mm/aaaa"`) y al pie del modal
  (**Borrar precio**, en rojo).
- Se borra al tocar, sin confirmación (`deletePrice`, que ya lo saca de la visita). Aviso fijo abajo "Precio de
  <producto> borrado" con **Deshacer** (`accent-400`, 44 px, `pointer-events-auto`) durante **5 s**, como en la visita.
- **Deshacer** llama a `restorePrice(price, visitIndex)`: vuelve el mismo precio (mismo `id`) y, si estaba en la visita
  en curso, a su posición en ella. Si ya existe un precio con ese `id`, no hace nada.
- Un aviso a la vez: borrar otro precio o cualquier otro aviso lo reemplaza, y el borrado anterior queda firme. Al
  ocultarse la página con `<Activity>` el aviso se quita.
- **Foco:** al borrar, pasa a **Deshacer**. Al deshacer, vuelve al **Borrar** de la fila restaurada. Si el aviso se va
  con el foco en **Deshacer**, o si el botón que abrió el modal ya no está (el precio pasó a otro comercio), el foco va
  al `<h1>`.
- Borrar un precio no borra el producto.

### Entradas

| Pantalla | Producto | Precio |
|---|---|---|
| Mis aportes · Productos | Ícono **Editar** (`Pencil`, 44 px) al lado de la fila, solo en los cargados a mano | — |
| Mis aportes · Precios | — | Íconos **Editar** y **Borrar** al lado de la fila |
| Página del comercio | **Editar producto** junto a **Ver detalle** en el producto desplegado (cargados a mano) | **Editar** y **Borrar** en cada precio del producto desplegado |
| Detalle del producto | **Editar producto** (`btn-secondary`) debajo de los datos, antes de los botones del vínculo (cargados a mano) | El lápiz de cada precio del historial abre el modal; suma **Borrar** |

- La fila sigue llevando al detalle: los íconos son hermanos del link, no van adentro.
- `aria-label` de los íconos: "Editar <producto>", "Editar precio de <producto> $X del dd/mm/aaaa".
- En la página del comercio, un precio que pasa a otro comercio desaparece de la lista; un producto que se queda sin
  precios ni carrito ni compras ahí, también (`storeProducts`).

### Con cuenta

- Productos, precios y carrito viajan como cualquier cambio (`onUserDataChange`); sin cambios en el motor de la spec 21.
- La foto nueva se sube y la anterior se borra del bucket en la vuelta siguiente (`syncPhotos`, spec 27).
- **Deshacer** después de que el borrado subió vuelve a subir el precio con un `modifiedAt` posterior: gana el último.

## Modelo de datos

Sin estructuras guardadas nuevas, sin claves nuevas de `localStorage` y sin migraciones.

```typescript
// src/lib/store.ts — acciones nuevas
/** Reemplaza el producto y pasa su nombre al ítem del carrito, en un solo cambio; si no existe, nada */
editProduct: (id: string, product: Product) => void;
/** Reemplaza el precio; si era de la visita y cambió de comercio, sale de ella. Un solo cambio; si no existe, nada */
editPrice: (id: string, price: Price) => void;
/** Vuelve a poner un precio borrado; con visitIndex, también en la visita en curso. Si el id ya existe, nada */
restorePrice: (price: Price, visitIndex: number | null) => void;

// src/lib/product-form.ts
/** El formulario con los datos del producto */
formFromProduct(product: Product): ProductForm;
/** El producto editado (campos vacíos sin la clave; conserva id, ean, origin, favoriteAt e image), o null si no cambió */
editedProduct(product: Product, form: ProductForm): Product | null;

// src/lib/price-form.ts
/** "aaaa-mm-dd" del día local del precio, para <input type="date"> */
priceDay(date: Date | string): string;
/** El mismo momento del día local en otro día; si queda en el futuro, now */
withDay(date: Date | string, day: string, now: Date): Date;
/** El precio editado (con un comercio nuevo, como priceAt), o null si no cambió */
editedPrice(price: Price, input: { amount: number; day: string; store: StoreRef | null }, now: Date): Price | null;
```

`restoreVisitPrice` de la spec 41 pasa a llamar a `restorePrice`.

## UI/UX

```
Editar producto (pantalla completa en el celular, tarjeta desde sm)
┌──────────────────────────────────────────────┐
│ Editar producto                          [x] │
│ Nombre *        [Yerba Playadito 1 kg     ]  │
│ Marca           [Playadito               ]  │
│ Presentación    [1    ] [kg ▾]               │
│ Categoría       [Almacen                 ]  │
│ Foto (opcional) [img] Cambiar · Quitar       │
│                                              │
│ [ Guardar cambios ]  [ Cancelar ]            │
│ ──────────────────────────────────────────── │
│ [🗑] Eliminar producto                        │
└──────────────────────────────────────────────┘

Editar precio
┌──────────────────────────────────────────────┐
│ Editar precio                            [x] │
│ Yerba Playadito 1 kg                         │
│ Precio ($) *    [3.450,00   ]                │
│ Fecha *         [28/11/2026 ]                │
│ Comercio        Coto — Caballito  [Cambiar]  │
│ ⚠ Los votos de tu grupo sobre este precio…   │
│                                              │
│ [ Guardar cambios ]  [ Cancelar ]            │
│ ──────────────────────────────────────────── │
│ [🗑] Borrar precio                            │
└──────────────────────────────────────────────┘
```

- `<dialog>` con `showModal()` como `EditStoreDialog` (spec 40): cierra con Escape y devuelve el foco; se cierra al
  ocultarse la página con `<Activity>`. El mapa de *Otro comercio* abre encima.
- Errores junto a su campo y el foco en el primero, como en Cargar precio.
- **Eliminar producto** y **Borrar precio** separados de **Guardar cambios** por una línea, en rojo (`text-red-700`).
- El aviso con **Deshacer** reutiliza `BottomNotice` de Mis aportes, que suma una acción opcional; el detalle usa el
  mismo componente.
- A 320 px los íconos de la fila no empujan el monto: el nombre se trunca.
- Diseño con `/frontend-design` y `/ui-ux-pro-max` al implementar.

## Plan de implementación

1. **Funciones puras (TDD):** `formFromProduct` y `editedProduct` en `src/lib/product-form.ts`; `priceDay`, `withDay` y
   `editedPrice` en `src/lib/price-form.ts`, con sus tests: campos vacíos sin la clave, presentación incompleta fuera,
   sin cambios → `null`, se conservan `ean`, `origin` y `favoriteAt`; `withDay` conserva la hora local y no pasa de
   `now`; un comercio nuevo reescribe `storeRef`, `store` y `barrio`; un precio sin comercio y `store: null` sigue sin
   comercio.
   **Verificar:** `npm test`.
2. **Store (TDD):** `editProduct`, `editPrice` y `restorePrice` en `src/lib/store.ts`, y `restoreVisitPrice` sobre
   `restorePrice`, con tests en `store.test.ts`: renombrar pasa el nombre al carrito y no a las compras; id inexistente
   sin `set`; un precio de la visita que cambia de comercio sale de ella y uno que cambia de monto no; `restorePrice` con
   y sin `visitIndex`, y dos veces no duplica.
   **Verificar:** `npm test`.
3. **Aviso con acción:** `BottomNotice` y `useNotice` de `src/app/mis-aportes/ui.tsx` suman **Deshacer** opcional (5 s
   con acción, 3 s sin ella) y el manejo del foco.
   **Verificar:** `npm run lint`; los avisos de Mis aportes siguen igual.
4. **`EditPriceDialog`** (`src/components/`): campos, validación, `PriceStorePicker`, aviso de votos, **Guardar
   cambios** y **Borrar precio**. Se usa en la pestaña Precios (íconos **Editar** y **Borrar** en la fila) y en los
   precios desplegados de la página del comercio.
   **Verificar:** editar monto, fecha y comercio; borrar y deshacer; un precio de la visita a otro comercio.
5. **`EditProductDialog`** (`src/components/`): campos, foto y **Eliminar producto**. `DeleteProduct` recibe qué hacer
   después de eliminar (quedarse con el aviso o ir a Buscar). Se usa en la pestaña Productos y en la página del comercio.
   **Verificar:** renombrar y ver el carrito; cambiar y quitar la foto; eliminar uno sin compras y ver el aviso.
6. **Detalle:** **Editar producto** debajo de los datos; el historial de precios abre `EditPriceDialog` desde el lápiz
   (se quita la edición en línea) y suma **Borrar** con el aviso.
   **Verificar:** editar y borrar desde el detalle; Eliminar desde el modal va a Buscar.
7. **Docs:** `CLAUDE.md` (estructura, Arquitectura, Mis aportes, Detalle de producto, Estado Actual),
   `docs/features/08-consulta-y-aportes.md` (spec 42 hecha) y `docs/pruebas-pendientes.md` con la prueba en dos
   dispositivos.

**A revisar a mano (sin test automático):** con una cuenta de prueba y dos dispositivos, renombrar un producto y cambiar
de comercio un precio en uno y verlo en el otro; borrar un precio, deshacer después de que subió y ver que vuelve en los
dos; con un grupo, votar un precio desde otra cuenta y ver el aviso al editarlo.

## Criterios de aceptación

- [ ] Un producto cargado a mano muestra **Editar** en Productos, en la página del comercio y en el detalle; uno de
      Precios Claros no lo muestra en ninguno.
- [ ] Cambiar nombre, marca, presentación y categoría se ve en Buscar, el detalle y Mis aportes; vaciar la marca la saca.
- [ ] Renombrar un producto que está en el carrito cambia su nombre en el carrito; el historial de compras conserva el
      viejo.
- [ ] Sin el nombre, "Completá el nombre" y no guarda.
- [ ] Cambiar la foto desde el modal la muestra en el detalle; la anterior ya no está en IndexedDB.
- [ ] **Eliminar producto** en el modal respeta la spec 33 (deshabilitado con compras o con código, con el motivo); en
      Mis aportes queda en la página con "<nombre> eliminado"; en el detalle va a Buscar.
- [ ] Editar el monto, la fecha y el comercio de un precio se ve en el detalle, en Mis aportes y en la página de cada
      comercio.
- [ ] La fecha no acepta un día posterior a hoy y conserva la hora del precio.
- [ ] El modal no ofrece "Sin comercio"; un precio viejo sin comercio se guarda cambiando solo el monto.
- [ ] Con votos que cuentan sobre el precio, aparece el aviso ámbar; sin sesión, no.
- [ ] **Borrar** saca el precio y muestra "Precio de <producto> borrado" con **Deshacer**; dentro de los 5 s vuelve igual.
- [ ] Borrar otro precio con el aviso abierto lo reemplaza; el primero no se puede deshacer.
- [ ] Un precio de la visita en curso que pasa a otro comercio sale de **Cargados ahora**; uno borrado y deshecho vuelve
      a su lugar en la lista.
- [ ] La compra que registró un precio editado o borrado no cambia.
- [ ] En el detalle ya no hay edición del monto en línea: el lápiz abre el modal.
- [ ] Teclado y lector de pantalla: modales con foco atrapado y devuelto; el foco pasa a **Deshacer** al borrar.
- [ ] 320 y 375 px sin scroll horizontal; `npm run lint`, `npm test` y `npm run build` sin errores ni warnings.

## Decisiones

- **Solo los productos cargados a mano** (elegido por el usuario). Los de Precios Claros llevan los datos del catálogo y
  no se vuelven a vincular (spec 36). Descartado: editarlos todos.
- **Nombre, marca, presentación, categoría y foto** (elegido por el usuario). Descartado: el código de barras en el
  modal, que ya tiene **Vincular** / **Cambiar vínculo** / **Quitar vínculo** y la validación de `checkEan`.
- **El carrito toma el nombre nuevo, las compras no** (elegido por el usuario). Una compra es un registro de lo que se
  compró.
- **Un modal único por tipo** en Mis aportes, la página del comercio y el detalle (elegido por el usuario). La edición
  en línea del detalle se va: dos maneras de editar un precio confunden.
- **Monto, día y comercio** (elegido por el usuario). La hora no: el día alcanza para corregir una carga tardía. Se
  conserva la hora local para que el orden del día no cambie.
- **Un precio no puede quedar sin comercio** (elegido por el usuario). Un precio sin comercio no sirve para Comercios
  cercanos ni para el grupo.
- **Borrar al tocar con Deshacer 5 s** (elegido por el usuario), como la visita (spec 41), Favoritos (spec 39) y la
  compra (spec 43).
- **Aviso de votos solo si hay votos que cuentan** (elegido por el usuario). Usa `my_price_votes`, que el detalle ya
  pide. Descartado: avisar siempre que se comparten los precios, como Editar comercio (spec 40).
- **Eliminar producto también en el modal** (elegido por el usuario), y en el detalle también al pie: un producto de
  Precios Claros no tiene modal y ahí ve el motivo. En Mis aportes se queda en la página (elegido por el usuario).
- **La compra no cambia** (elegido por el usuario): el precio no guarda de qué compra salió (spec 43).
- **Sale de la visita si cambia de comercio** (elegido por el usuario): la visita es de un comercio.
- **No junta precios del mismo día y comercio:** la visita (spec 41) reemplaza el de hoy, pero acá el usuario corrige un
  registro puntual. Si quedan dos, borra uno.
- **`restorePrice` general:** `restoreVisitPrice` siempre ponía el precio en la visita, aunque no fuera de ella.

## Riesgos

| Riesgo | Mitigación |
|---|---|
| Borrar el precio equivocado desde una fila | **Deshacer** 5 s con el foco en el botón; el `aria-label` nombra producto, monto y fecha |
| Editar el monto anula votos del grupo sin que se note | Aviso ámbar cuando hay votos que cuentan |
| Otro dispositivo sin señal sigue usando el nombre viejo en su carrito | Gana el último cambio al sincronizar; se vuelve a editar si hace falta |
| La foto nueva no se guarda (IndexedDB) | Se guardan los demás cambios y el aviso lo dice, como en la spec 27 |

## Qué **no** entra en esta spec

- Editar productos de Precios Claros o su código de barras.
- Dejar un precio sin comercio o editar su hora.
- Cambiar compras al editar o borrar precios.
- Editar o borrar varios a la vez, o juntar productos.

Cada una, si llega, va en su propia spec.
