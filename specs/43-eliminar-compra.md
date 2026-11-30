# SPEC 43 — Eliminar una compra y confirmar los borrados

> **Estado:** Implementado
> **Depende de:** [SPEC 02](02-boton-repetir-historial.md), [SPEC 03](03-panel-gasto-mensual.md), [SPEC 21](21-cuenta-y-sincronizacion.md), [SPEC 33](33-eliminar-producto.md), [SPEC 39](39-pagina-de-favoritos.md), [SPEC 40](40-mis-aportes-y-editar-comercios.md), [SPEC 41](41-cargar-en-un-comercio.md), [SPEC 42](42-editar-productos-y-precios.md)
> **Fecha:** 2026-11-29 (ampliada el 2026-11-30: confirmación en lugar de Deshacer)
> **Objetivo:** Eliminar desde Historial una compra entera, sin tocar los precios que registró, y pedir confirmación en
> lugar de Deshacer en todos los borrados de la app.

## Por qué existe esta spec

El historial no deja borrar nada. Una compra registrada por error, dos veces o en el comercio equivocado queda para
siempre. Cuenta en el gasto del mes (spec 03) y bloquea **Eliminar producto** (spec 33) y **Eliminar** comercio
(spec 40).

Además, borrar un precio (specs 41 y 42) se hacía al tocar, con **Deshacer** durante 5 s, y desmarcar un favorito
(spec 39) también tenía **Deshacer**. Un aviso de 5 s se pierde fácil: se va al cambiar de pantalla y obliga a
reaccionar rápido. Esta spec pasa todos los borrados a una **confirmación** antes de borrar, como **Eliminar producto**
(spec 33) y **Eliminar** comercio (spec 40), y quita **Deshacer** de la app. **Reemplaza** lo que las specs 39, 41 y 42
dicen de Deshacer.

## Alcance

**Incluye:**

- **Eliminar compra** en el pie de la compra expandida de `/purchases`, al lado de **Compartir por WhatsApp**, con
  confirmación (`ConfirmDialog`).
- Los precios que registró la compra al pagarla **quedan** en el historial de precios.
- Con cuenta, la compra se elimina en todos los dispositivos (sincronización de la spec 21, sin cambios en el motor).
- **Borrar un precio** pide confirmación en todos los lugares: Precios de Mis aportes, la página del comercio, el detalle
  del producto, el modal **Editar precio** (spec 42) y **Cargados ahora** de la visita (spec 41).
- **Favoritos** (spec 39): desmarcar la estrella saca la tarjeta sin aviso y sin confirmación.
- **Sin Deshacer en la app:** el aviso fijo de abajo queda solo para avisos de 3 s.
- Acción nueva `deletePurchase` en el store; se quitan `restorePrice`, `restoreVisitPrice` y `restoreFavorite`, que solo
  servían para Deshacer.

**Fuera de alcance:**

- Quitar un ítem de una compra o editar una compra (monto, comercio, medio de pago, fecha).
- Borrar todo el historial o elegir varias compras.
- Eliminar desde Gastos o desde la página del comercio (spec 40).
- Borrar los precios que registró la compra: no guardan de qué compra salieron.
- Papelera o recuperar una compra o un precio después de borrarlos.
- Cambiar las confirmaciones que ya existen (eliminar producto, eliminar comercio, cerrar sesión, borrar la cuenta) o los
  `confirm()` nativos del carrito y del detalle.

## Reglas

### La confirmación

- Es `ConfirmDialog` (`<dialog>` nativo), sin cambios en el componente: título, mensaje, **Cancelar** y el botón de
  confirmar en rojo (`danger`). Cierra con Escape, con **Cancelar** o tocando afuera, sin cambiar nada.
- **Cancelar** devuelve el foco al botón que la abrió (lo hace el `<dialog>`).
- Al confirmar, el borrado se hace en **un solo `set`** y aparece el aviso fijo de abajo de 3 s (`useNotice` y
  `BottomNotice`). El foco pasa al `<h1>` de la página (la fila ya no está); en la visita, a **Leer código** (o al
  buscador), como después de guardar.
- Al ocultarse la página con `<Activity>` la confirmación se cierra sin borrar (lo hace `ConfirmDialog`).

### Eliminar una compra

- Cualquier compra se puede eliminar. No hay casos deshabilitados.
- Confirmación: título "¿Eliminar la compra del 28/10/2026 16:05?" (fecha y hora locales de la compra con
  `formatDateTime`, las mismas del encabezado), mensaje "Los precios que registró quedan en tu historial de precios. No
  se puede deshacer." y botón **Eliminar compra**.
- `deletePurchase(id)` saca la compra de `purchases` en **un solo `set`**. Productos, precios, carrito, calculadora y
  visita no cambian (conservan su referencia). Si la compra no existe, no hace nada.
- Aviso "Compra del 28/10/2026 16:05 eliminada" (3 s). Si era la única, se ve el estado vacío ("No hay compras
  registradas") con el aviso encima.
- El `<h1>` de la página ("Historial de Compras") suma `ref` y `tabIndex={-1}` sin contorno de foco, como el de Mis
  aportes.

### Borrar un precio (specs 41 y 42)

- Confirmación: título "¿Borrar el precio de <producto>?", mensaje "$1.200,00 del 28/11/2026 en Coto. No se puede
  deshacer." (sin comercio, sin "en …") y botón **Borrar precio**.
- Al confirmar, `deletePrice` (también lo saca de la visita) y el aviso "Precio de <producto> borrado" (3 s).
- **Desde el modal Editar precio:** **Borrar** cierra el modal y abre la confirmación; **Cancelar** devuelve el foco a
  **Editar** de la fila.
- Los `aria-label` de los botones Borrar no cambian.

### Favoritos (spec 39)

- Desmarcar la estrella en la página Favoritos saca la tarjeta enseguida, sin aviso y sin confirmación: desmarcar no
  borra datos y se vuelve a marcar desde Buscar. El foco pasa al `<h1>` "Favoritos" (suma `ref` y `tabIndex={-1}`).
- El aviso "<nombre> en el carrito" (3 s) no cambia.

### Qué cambia en otras pantallas al eliminar una compra

Todo se recalcula desde `purchases`, sin código nuevo:

| Pantalla | Efecto |
|---|---|
| Tarjeta del gasto del mes y `/gastos` | Dejan de contar la compra |
| Detalle del producto | **Eliminar producto** puede habilitarse si era su única compra (spec 33) |
| Mis aportes y página del comercio | Bajan los conteos "N compras" y "En N compras"; **Eliminar** comercio puede habilitarse (spec 40) |
| Cargar precio (Comercios que usaste) | El comercio puede dejar de aparecer si solo salía de esa compra |
| Historial de precios, Comercios cercanos, referencias | Sin cambios: los precios quedan |
| Un link de la compra ya compartido (spec 31) | Sigue funcionando: es una copia que viaja entera en el link |

### Con cuenta y dos dispositivos

- El borrado de una compra viaja como cualquier otro (`deleted`, con `data` nulo), encolado por `onUserDataChange`.
- `restoreUsedProducts` (spec 33) no cambia. Si en otro dispositivo se eliminó un producto que solo esta compra usaba, el
  producto vuelve mientras la compra exista. Una vez eliminada, ya no la cuenta como uso.

## Modelo de datos

Sin estructuras guardadas nuevas, sin claves nuevas de `localStorage` y sin migraciones.

```typescript
// src/lib/store.ts — acción nueva
/** Saca la compra en un solo cambio; si no existe, nada. Los precios que registró quedan */
deletePurchase: (id: string) => void;

// Se quitan (solo servían para Deshacer): restorePrice, restoreVisitPrice y restoreFavorite
```

```typescript
// src/components/BottomNotice.tsx — sin Deshacer
useNotice(): { notice, show(text) }   // 3 s, uno a la vez; se quita al ocultarse la página
```

## UI/UX

Pie de la compra expandida (hoy: total y **Compartir por WhatsApp**):

```
Celular (en columna):

┌──────────────────────────────────────────────┐
│ ...ítems de la compra...                     │
├──────────────────────────────────────────────┤
│                         Total: $12.345,00    │
│ [WhatsApp] Compartir por WhatsApp            │
│ [Trash2]   Eliminar compra                   │
└──────────────────────────────────────────────┘

Desde sm (una fila):

│ [WhatsApp] Compartir  [Trash2] Eliminar compra        Total: $12.345,00 │
└─────────────────────────────────────────────────────────────────────────┘

  ┌───────────────────────────────────────────────────┐
  │ ¿Eliminar la compra del 28/10/2026 16:05?         │
  │ Los precios que registró quedan en tu historial   │
  │ de precios. No se puede deshacer.                 │
  │                  [Cancelar] [Eliminar compra]     │
  └───────────────────────────────────────────────────┘

  ┌──────────────────────────────────────────┐
  │ ✓ Compra del 28/10/2026 16:05 eliminada  │
  └──────────────────────────────────────────┘
```

- **Eliminar compra**: el mismo estilo que **Eliminar producto** (`DeleteProduct`, spec 33): botón de 44 px con borde,
  fondo blanco, ícono `Trash2` (`aria-hidden`) y texto en rojo. Lejos de **Repetir**, que está en el encabezado.
  `aria-label="Eliminar compra del 28/10/2026 16:05"`.
- **Pie:** en el celular, en columna: total, **Compartir por WhatsApp** y **Eliminar compra**. Desde `sm`, una fila:
  **Compartir** y **Eliminar compra** juntos a la izquierda y el total a la derecha.
- Los botones Borrar de los precios no cambian de lugar ni de estilo.
- Diseño con `/frontend-design` y `/ui-ux-pro-max` al implementar.

## Plan de implementación

1. **Store (TDD):** `deletePurchase` en `src/lib/store.ts` y quitar `restorePrice`, `restoreVisitPrice` y
   `restoreFavorite`, con sus tests en `store.test.ts`: saca solo esa compra en un solo cambio; productos, precios,
   carrito y visita conservan su referencia; id inexistente no hace `set`.
   **Verificar:** `npm test`.
2. **Sincronización (test):** en los tests del motor (`sync-engine`), eliminar una compra encola un solo registro
   `purchases` con `deleted: true`; un producto borrado en otro dispositivo que solo usaba esa compra no se restaura
   después de eliminarla.
   **Verificar:** `npm test`.
3. **Aviso sin Deshacer y borrar precios con confirmación:** `BottomNotice` sin Deshacer; `usePriceDelete`
   (`EditPriceDialog.tsx`) con `ConfirmDialog`, en Mis aportes, la página del comercio y el detalle (filas y modal);
   **Cargados ahora** de la visita; Favoritos sin aviso al desmarcar.
   **Verificar:** en cada lugar, borrar confirmando, cancelar (el precio queda y el foco vuelve a Borrar), borrar desde
   el modal; desmarcar un favorito.
4. **Historial:** en `src/app/purchases/page.tsx`, **Eliminar compra** con `ConfirmDialog`, el aviso y el `<h1>` con
   `ref` y `tabIndex={-1}`.
   **Verificar:** eliminar confirmando y cancelando; eliminar la única compra; navegar a otra pestaña con la
   confirmación abierta y volver; teclado de punta a punta; 320 y 375 px.
5. **Docs:** `CLAUDE.md` (Historial, Favoritos, Cargar en un comercio, Mis aportes, Detalle, Arquitectura y Estado
   Actual), `/privacidad` (en *Cómo borrar tus datos*: "Podés eliminar una compra desde Historial; los precios que
   registró quedan") y `docs/pruebas-pendientes.md` (la prueba en dos dispositivos y las pruebas de Deshacer que ya no
   aplican).

**A revisar a mano (sin test automático):** con una cuenta de prueba y dos dispositivos, eliminar una compra en uno y ver
que desaparece en el otro.

## Criterios de aceptación

- [ ] **Eliminar compra** en una compra expandida pide confirmación; al confirmar, la saca de la lista y muestra "Compra
      del dd/mm/aaaa hh:mm eliminada".
- [ ] **Cancelar** (o Escape) no cambia nada y el foco vuelve a **Eliminar compra**.
- [ ] Después de eliminar, el historial de precios del producto conserva el precio que registró esa compra.
- [ ] Productos, carrito, calculadora y las demás compras no cambian; la compra no vuelve al recargar.
- [ ] Ir a otra pestaña con la confirmación abierta y volver: la confirmación no está y la compra sigue.
- [ ] Eliminar la única compra muestra "No hay compras registradas".
- [ ] La tarjeta del gasto del mes y `/gastos` dejan de contarla.
- [ ] Un producto cuya única compra era esa pasa a poder eliminarse en su detalle (si no tiene código de barras).
- [ ] Con cuenta, la compra desaparece en el otro dispositivo.
- [ ] Borrar un precio pide confirmación en Precios de Mis aportes, la página del comercio, el detalle, el modal Editar
      precio y Cargados ahora; al confirmar se borra con el aviso "Precio de <producto> borrado"; al cancelar queda.
- [ ] Desmarcar un favorito en la página Favoritos saca la tarjeta sin aviso ni confirmación y el foco queda en el
      `<h1>`.
- [ ] No queda ningún **Deshacer** en la app.
- [ ] Teclado y lector de pantalla: la confirmación se anuncia con su título y mensaje, Escape la cierra y, después de
      borrar, el foco queda en el `<h1>` (en la visita, en **Leer código**).
- [ ] El pie va en columna en el celular y en una fila desde `sm` (Compartir y Eliminar a la izquierda, total a la
      derecha).
- [ ] 320 y 375 px sin scroll horizontal; `npm run lint`, `npm test` y `npm run build` sin errores ni warnings.

## Decisiones

- **Confirmación en lugar de Deshacer, en toda la app** (elegido por el usuario, después de implementar la primera
  versión con Deshacer). Un aviso de 5 s se pierde al cambiar de pantalla y obliga a reaccionar rápido; la confirmación
  es la que ya usan eliminar un producto (spec 33) y un comercio (spec 40). Reemplaza el Deshacer de las specs 39, 41 y
  42. Descartado: los dos juntos, y una spec aparte para los otros lugares.
- **Favoritos sin aviso ni confirmación** (elegido por el usuario): desmarcar no borra datos y se vuelve a marcar desde
  Buscar con un toque.
- **Se quitan las acciones de Deshacer** (`restorePrice`, `restoreVisitPrice`, `restoreFavorite`) y el botón de
  `BottomNotice`: sin quien las use serían código muerto.
- **Los precios quedan** (elegido por el usuario). Un precio no guarda de qué compra salió, y buscarlos por producto,
  monto, comercio y hora podría borrar uno cargado a mano en ese momento. Los precios son lo que se vio en la góndola,
  aunque la compra no valga. Si un precio está mal, se edita o se borra suelto (spec 42). Descartado: borrarlos
  también, o una casilla en la confirmación.
- **Una compra entera** (elegido por el usuario). Descartado: quitar ítems sueltos (recalcula total, gastos y lo
  compartido) y borrar todo el historial.
- **En el pie de la compra expandida** y no al lado de **Repetir**: el encabezado ya tiene dos botones, y eliminar viendo
  los ítems evita borrar la compra equivocada.
- **Fecha y hora** en la confirmación, el aviso y el `aria-label` (elegido por el usuario): dos compras del mismo día no
  se confunden. Descartado: solo la fecha.
- **Botón como Eliminar producto** (elegido por el usuario): con borde, `Trash2` y texto en rojo, como en la spec 33.
  Descartado: solo ícono gris (`ROW_DELETE_BUTTON` de Mis aportes), que se pierde en un pie con texto.
- **Junto a Compartir desde `sm`** (elegido por el usuario): el pie sigue siendo una fila. Descartado: una fila aparte
  debajo, que suma alto a cada compra expandida.
- **Número 43** (elegido por el usuario): las referencias a la spec 42 (*Editar productos y precios*) siguen valiendo.

## Riesgos

| Riesgo | Mitigación |
|---|---|
| Eliminar la compra equivocada | Solo desde la compra expandida, con los ítems a la vista, y la confirmación nombra fecha y hora |
| Un toque de más en la visita, donde se borra seguido | Se acepta a cambio de no perder un precio por un toque |
| Otro dispositivo, sin señal, todavía muestra la compra y la usa para **Repetir** | Se acepta: Repetir no cambia la compra; al conectarse, desaparece |
| El usuario espera que se borren los precios | La confirmación y `/privacidad` lo dicen; la spec 42 permite borrar precios sueltos |

## Qué **no** entra en esta spec

- Quitar ítems o editar una compra.
- Borrar todo el historial o varias compras a la vez.
- Eliminar desde Gastos o desde la página del comercio.
- Borrar los precios que registró la compra.
- Papelera o recuperar lo borrado.
- Cambiar las confirmaciones existentes o los `confirm()` nativos.

Cada una, si llega, va en su propia spec.
