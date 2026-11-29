# SPEC 43 — Eliminar una compra del historial

> **Estado:** Borrador
> **Depende de:** [SPEC 02](02-boton-repetir-historial.md), [SPEC 03](03-panel-gasto-mensual.md), [SPEC 21](21-cuenta-y-sincronizacion.md), [SPEC 33](33-eliminar-producto.md)
> **Fecha:** 2026-11-29
> **Objetivo:** Eliminar desde Historial una compra entera, con un aviso que permite deshacerlo durante 5 segundos, sin tocar los precios que registró.

## Por qué existe esta spec

El historial no deja borrar nada. Una compra registrada por error, dos veces o en el comercio equivocado queda para
siempre. Cuenta en el gasto del mes (spec 03) y bloquea **Eliminar producto** (spec 33) y **Eliminar** comercio
(spec 40).

El número 42 queda para *Editar productos y precios*, que las specs 40 y 41, `CLAUDE.md` y `docs/` ya nombran así.

## Alcance

**Incluye:**

- **Eliminar compra** en el pie de la compra expandida de `/purchases`, al lado de **Compartir por WhatsApp**.
- Se borra al tocar, sin confirmación. Aparece el aviso fijo abajo "Compra del dd/mm/aaaa eliminada" con **Deshacer**
  durante 5 s.
- **Deshacer** vuelve a poner la compra en su lugar, expandida.
- Los precios que registró la compra al pagarla **quedan** en el historial de precios.
- Con cuenta, la compra se elimina en todos los dispositivos (sincronización de la spec 21, sin cambios en el motor).
- Acciones nuevas `deletePurchase` y `restorePurchase` en el store.

**Fuera de alcance:**

- Quitar un ítem de una compra o editar una compra (monto, comercio, medio de pago, fecha).
- Borrar todo el historial o elegir varias compras.
- Eliminar desde Gastos o desde la página del comercio (spec 40).
- Borrar los precios que registró la compra: no guardan de qué compra salieron.
- Papelera o recuperar una compra después de los 5 s.

## Reglas

### Eliminar

- Cualquier compra se puede eliminar. No hay casos deshabilitados.
- `deletePurchase(id)` saca la compra de `purchases` en **un solo `set`**. Productos, precios, carrito, calculadora y
  visita no cambian (conservan su referencia).
- Devuelve `{ purchase, index }` para el aviso, o `null` si la compra no existe (no hace nada).
- La compra desaparece de la lista enseguida. Si era la única, se ve el estado vacío ("No hay compras registradas") con el
  aviso encima.

### El aviso y Deshacer

- Aviso fijo abajo, por encima de la barra inferior, con el mismo aspecto que el de Favoritos (spec 39): texto
  "Compra del 28/10/2026 eliminada" (fecha local de la compra, `dd/mm/aaaa`) y el botón **Deshacer** (`accent-400`,
  44 px, `pointer-events-auto`). `role="status"`.
- Dura **5 s**. Un aviso a la vez: eliminar otra compra lo reemplaza, y la eliminación anterior queda firme.
- Al ocultarse la página con `<Activity>` el aviso se quita: la eliminación queda firme.
- **Deshacer** llama a `restorePurchase(purchase)`: la compra vuelve en su lugar (orden por fecha, la más reciente
  primero, como la deja `mergeRemote`) y **expandida**. Si ya existe una compra con ese `id`, no hace nada.
- **Foco:** al eliminar, el foco pasa a **Deshacer**. Al deshacer, vuelve a **Eliminar compra** de la compra restaurada.
  Si el aviso se va con el foco en **Deshacer**, el foco pasa al `<h1>` de la página.

### Qué cambia en otras pantallas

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

- El borrado viaja como cualquier otro (`deleted`, con `data` nulo), encolado por `onUserDataChange`.
- **Deshacer** después de que el borrado ya subió vuelve a subir la compra con un `modifiedAt` posterior: gana el último
  (spec 21), y vuelve también en los otros dispositivos.
- `restoreUsedProducts` (spec 33) no cambia. Si en otro dispositivo se eliminó un producto que solo esta compra usaba, el
  producto vuelve mientras la compra exista. Una vez eliminada, ya no la cuenta como uso.

## Modelo de datos

Sin estructuras guardadas nuevas, sin claves nuevas de `localStorage` y sin migraciones.

```typescript
// src/lib/store.ts — acciones nuevas
/** Saca la compra en un solo cambio; null si no existe */
deletePurchase: (id: string) => { purchase: Purchase; index: number } | null;
/** Vuelve a poner una compra eliminada, ordenada por fecha (la más reciente primero); si el id ya existe, nada */
restorePurchase: (purchase: Purchase) => void;
```

## UI/UX

Pie de la compra expandida (hoy: total y **Compartir por WhatsApp**):

```
┌──────────────────────────────────────────────┐
│ ...ítems de la compra...                     │
├──────────────────────────────────────────────┤
│                         Total: $12.345,00    │
│ [WhatsApp] Compartir por WhatsApp            │
│ [x] Eliminar compra                          │
└──────────────────────────────────────────────┘

  ┌────────────────────────────────────────────┐
  │ Compra del 28/10/2026 eliminada   Deshacer │
  └────────────────────────────────────────────┘
```

- **Eliminar compra**: 44 px, texto rojo (`text-red-700`) sobre blanco con borde, ícono `Trash2` con `aria-hidden`.
  Separado de **Compartir** y de **Repetir**, que son de uso frecuente.
- `aria-label="Eliminar compra del 28/10/2026 16:05"` (fecha y hora, por si hay dos el mismo día).
- A 320 px el pie va en columna y el aviso parte el texto sin empujar a **Deshacer**.
- Diseño con `/frontend-design` y `/ui-ux-pro-max` al implementar.

## Plan de implementación

1. **Store (TDD):** `deletePurchase` y `restorePurchase` en `src/lib/store.ts`, con tests en `store.test.ts`: saca solo esa
   compra; productos, precios, carrito y visita conservan su referencia; id inexistente devuelve `null` sin `set`;
   `restorePurchase` la pone por fecha entre las demás; restaurar dos veces no la duplica.
   **Verificar:** `npm test`.
2. **Sincronización (test):** en los tests del motor (`sync-engine`), eliminar una compra encola un solo registro
   `purchases` con `deleted: true`; restaurarla encola la compra otra vez; un producto borrado en otro dispositivo que solo
   usaba esa compra no se restaura después de eliminarla.
   **Verificar:** `npm test`.
3. **Historial:** en `src/app/purchases/page.tsx`, el botón **Eliminar compra** en el pie de la compra expandida, el aviso
   con **Deshacer** (5 s, uno a la vez, quitado con `<Activity>`), la compra restaurada expandida y el manejo del foco.
   **Verificar:** eliminar y deshacer; eliminar dos seguidas (la primera queda firme); eliminar la única compra; navegar a
   otra pestaña con el aviso abierto y volver; teclado de punta a punta.
4. **Docs:** `CLAUDE.md` (Historial de compras, Estado Actual), `/privacidad` (en *Cómo borrar tus datos*: "Podés
   eliminar una compra desde Historial; los precios que registró quedan") y `docs/pruebas-pendientes.md` con la prueba en
   dos dispositivos.

**A revisar a mano (sin test automático):** con una cuenta de prueba y dos dispositivos, eliminar una compra en uno y ver
que desaparece en el otro; eliminarla y deshacer después de que subió, y ver que vuelve en los dos.

## Criterios de aceptación

- [ ] **Eliminar compra** en una compra expandida la saca de la lista y muestra "Compra del dd/mm/aaaa eliminada" con
      **Deshacer**.
- [ ] Después de eliminar, el historial de precios del producto conserva el precio que registró esa compra.
- [ ] Productos, carrito, calculadora y las demás compras no cambian.
- [ ] **Deshacer** dentro de los 5 s la vuelve a poner en su lugar, expandida, y el foco queda en su **Eliminar compra**.
- [ ] Pasados 5 s el aviso se va y la compra no vuelve al recargar.
- [ ] Eliminar otra compra con el aviso abierto lo reemplaza; la primera no se puede deshacer.
- [ ] Ir a otra pestaña con el aviso abierto y volver: el aviso no está y la compra sigue eliminada.
- [ ] Eliminar la única compra muestra "No hay compras registradas"; **Deshacer** la trae de vuelta.
- [ ] La tarjeta del gasto del mes y `/gastos` dejan de contarla.
- [ ] Un producto cuya única compra era esa pasa a poder eliminarse en su detalle (si no tiene código de barras).
- [ ] Con cuenta, la compra desaparece en el otro dispositivo; si se deshizo después de subir, vuelve en los dos.
- [ ] Teclado y lector de pantalla: el foco pasa a **Deshacer** al eliminar y el aviso se anuncia.
- [ ] 320 y 375 px sin scroll horizontal; `npm run lint`, `npm test` y `npm run build` sin errores ni warnings.

## Decisiones

- **Los precios quedan** (elegido por el usuario). Un precio no guarda de qué compra salió, y buscarlos por producto,
  monto, comercio y hora podría borrar uno cargado a mano en ese momento. Los precios son lo que se vio en la góndola,
  aunque la compra no valga. Si un precio está mal, se corrige en el detalle (o con la spec 42). Descartado: borrarlos
  también, o una casilla en la confirmación.
- **Una compra entera** (elegido por el usuario). Descartado: quitar ítems sueltos (recalcula total, gastos y lo
  compartido) y borrar todo el historial.
- **Deshacer 5 s y no confirmación** (elegido por el usuario), como en Favoritos (spec 39) y en la visita (spec 41). Una
  compra no tiene foto ni archivos en Storage: deshacer solo vuelve a poner un registro. Descartado: `ConfirmDialog` como
  en la spec 33, y los dos juntos.
- **Se borra al tocar, no al vencer el aviso.** Postergar el borrado obligaría a esconder la compra sin sacarla del store.
  Un borrado que ya subió se deshace subiéndola otra vez.
- **Vuelve por fecha y no por índice:** después de sincronizar, `mergeRemote` ordena las compras por fecha. Por índice
  podría quedar en otro lugar en el otro dispositivo.
- **Vuelve expandida:** es como estaba al eliminarla, y el foco tiene dónde volver.
- **En el pie de la compra expandida** y no al lado de **Repetir**: el encabezado ya tiene dos botones, y eliminar viendo
  los ítems evita borrar la compra equivocada.
- **Número 43** (elegido por el usuario): las referencias a la spec 42 (*Editar productos y precios*) siguen valiendo.

## Riesgos

| Riesgo | Mitigación |
|---|---|
| Eliminar la compra equivocada | Solo desde la compra expandida, con los ítems a la vista, y **Deshacer** 5 s |
| Otro dispositivo, sin señal, todavía muestra la compra y la usa para **Repetir** | Se acepta: Repetir no cambia la compra; al conectarse, desaparece |
| El usuario espera que se borren los precios | El texto de `/privacidad` lo dice; la spec 42 permite borrar precios sueltos |

## Qué **no** entra en esta spec

- Quitar ítems o editar una compra.
- Borrar todo el historial o varias compras a la vez.
- Eliminar desde Gastos o desde la página del comercio.
- Borrar los precios que registró la compra.
- Papelera o recuperar después de los 5 s.

Cada una, si llega, va en su propia spec.
