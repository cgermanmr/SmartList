# SPEC 37 — Productos favoritos

> **Estado:** Implementada
> **Depende de:** [SPEC 18](18-agregar-al-carrito-sin-alta.md), [SPEC 21](21-cuenta-y-sincronizacion.md), [SPEC 24](24-comercios-cercanos-en-el-lector.md), [SPEC 29](29-buscador-fijo-en-buscar.md), [SPEC 36](36-vinculo-solo-en-productos-a-mano.md)
> **Fecha:** 2026-11-27
> **Objetivo:** Marcar productos como favoritos con una estrella y tenerlos arriba en Buscar, con un botón para pasar al carrito los que faltan.
>
> **Nota:** la [SPEC 39](39-pagina-de-favoritos.md) quitó de Buscar la sección **Favoritos**, el título **Tus
> productos** y el botón **Agregar todos al carrito** (con `missingFromCart` y `addItemsToCart`): los favoritos tienen
> su propia pestaña y en Buscar siguen primero, en una sola lista sin títulos.

## Por qué existe esta spec

Buscar sin texto muestra todos los productos propios en el orden en que se guardaron. Los de todas las semanas (yerba,
leche, pan) quedan mezclados con los que se cargaron una sola vez, y para armar el carrito hay que buscarlos uno por uno.

Es la primera de dos specs que salen de la idea "Favoritos / Alertas de precio bajo" de `docs/ideas.md`. La segunda
(alertas de precio bajo sobre los favoritos) depende de esta y va en su propia spec.

## Alcance

**Incluye:**

- Campo nuevo `Product.favoriteAt`: la fecha en que se marcó; sin el campo, no es favorito.
- Botón de estrella (`FavoriteButton`) en cuatro lugares: la tarjeta de un producto propio en Buscar, el detalle del
  producto, cada resultado de **En Precios Claros** en Buscar y la oferta del lector (propio o del catálogo).
- Marcar un resultado del catálogo crea el producto propio con `productFromSepa`, igual que **Agregar al carrito**.
- Sección **Favoritos** arriba en Buscar con el buscador vacío, y los favoritos primero cuando hay texto.
- Botón **Agregar todos al carrito** / **Agregar los N que faltan** en la sección Favoritos.
- Con cuenta, la marca viaja dentro del producto en `user_records` (spec 21), sin cambios en la base.
- `dedupeByEan` conserva la marca más reciente de los productos duplicados.

**Fuera de alcance:**

- Alertas de precio bajo (spec siguiente).
- Estrella en el carrito, el historial, Cargar precio u otras pantallas.
- Favoritos en el carrito o la compra compartidos (spec 31): el link no lleva la marca.
- Ordenar los favoritos a mano, agruparlos o ponerles nombre (listas).
- Una pestaña o página propia de favoritos.
- Un límite de cantidad de favoritos.

## Reglas

### Marcar y desmarcar

- Tocar la estrella de un producto propio lo marca (`favoriteAt` = ahora, ISO) o lo desmarca (se borra `favoriteAt`).
  No hay confirmación ni aviso: la estrella cambia en el lugar.
- Tocar la estrella de un resultado del catálogo (Buscar o la oferta del lector):
  - si ya hay un producto propio con ese EAN (`toGtin13`), lo marca;
  - si no, lo crea con `productFromSepa` (origen `'sepa'`, sin categoría, spec 36) y `favoriteAt`, en **un solo `set`**.
  - No agrega nada al carrito ni registra precios. No muestra aviso.
  - El producto pasa a los propios y sale de **En Precios Claros**, como pasa con **Agregar al carrito** (spec 18).
- Cambiar el nombre, el vínculo, la foto o cualquier otro dato de un producto no cambia `favoriteAt`.
- **Eliminar producto** (spec 33) no cambia: ser favorito no bloquea y la confirmación dice lo mismo. La marca se va con
  el producto.
- Un producto creado por **Repetir compra**, un carrito compartido o Cargar precio no es favorito.

### Buscar

- **Buscador vacío, con al menos un favorito:**
  - Primero la sección **Favoritos** (`<h2>`), con los favoritos del más reciente al más viejo (`favoriteAt`).
  - Después **Tus productos** (`<h2>`), con el resto en el orden de hoy.
  - Las tarjetas son las mismas de hoy, con la estrella.
- **Buscador vacío, sin favoritos:** la lista de hoy, sin títulos de sección.
- **Con texto:** una sola lista filtrada (`filterProducts`), con los favoritos que coinciden primero (del más reciente al
  más viejo) y después el resto en el orden de hoy. Sin títulos de sección. **En Precios Claros** no cambia.
- Desmarcar un favorito en la sección lo pasa enseguida a **Tus productos**. Si era el último, desaparecen los títulos.

### Agregar todos al carrito

- Va en el encabezado de la sección **Favoritos** (solo con el buscador vacío).
- Los **que faltan** son los favoritos sin ítem en el carrito (por `productId`). Los que ya están se saltean: no cambia
  su cantidad, su comercio ni su precio.
- El texto del botón:
  - **Agregar todos al carrito** si no hay ninguno en el carrito;
  - **Agregar los N que faltan** si hay alguno;
  - sin botón si están todos.
- Cada uno entra en "Sin comercio", con cantidad 1 y `initialCartPrice` (último precio propio; si no, la referencia
  SEPA; si no, $0), igual que **Añadir Carrito** de una tarjeta.
- Mientras se busca la referencia de algún favorito que falta, con EAN y sin precio propio, el botón dice **Buscando
  precios…**, deshabilitado y con `aria-busy`. Si la consulta falla, se habilita y esos entran en $0 (el carrito pide
  completar el precio, spec 18).
- Todos entran en **un solo `set`**: un cambio para la persistencia y la sincronización.
- Después, el aviso fijo de abajo que ya usa Buscar: "N favoritos en el carrito" (uno: "<nombre> en el carrito"), con
  `role="status"`, 3 s.

### Sincronización

- `favoriteAt` es parte del `Product`: marcar o desmarcar es un cambio del producto y se encola como cualquier otro.
  Gana el último cambio del producto, como en toda la sincronización (spec 21).
- `dedupeByEan`: el producto que queda (el de `id` menor) toma el `favoriteAt` más reciente entre los duplicados. Si
  ninguno lo tiene, queda sin marca. Si eso cambia el producto que queda, se encola como el resto de lo que cambian los
  dedupe.

## Modelo de datos

```typescript
// src/lib/models.ts
interface Product {
  // ...los campos de hoy
  favoriteAt?: string;  // ISO: cuándo se marcó como favorito; sin el campo, no es favorito
}
```

Funciones puras nuevas en `src/lib/favorites.ts`:

```typescript
isFavorite(product: Product): boolean
// Favoritos del más reciente al más viejo y el resto en el orden recibido
splitFavorites(products: Product[]): { favorites: Product[]; rest: Product[] }
// Los favoritos sin ítem en el carrito, en el mismo orden
missingFromCart(favorites: Product[], cart: CartItem[]): Product[]
```

Acciones nuevas en `src/lib/store.ts`:

```typescript
toggleFavorite: (id: string) => void;
favoriteSepa: (sepa: SepaProduct) => Product;    // marca el propio con ese EAN o lo crea con productFromSepa
addItemsToCart: (items: CartItem[]) => void;     // un solo set; ignora los productId que ya están
```

No hay claves nuevas en `localStorage` ni cambios en la base: `preciolocal_products` y `user_records` guardan el
producto entero.

## UI/UX

- `src/components/FavoriteButton.tsx`: botón de solo ícono de 44 × 44 px con `Star` de lucide (`aria-hidden`).
  - `aria-pressed` con el estado y `aria-label="Favorito: <nombre>"` (el mismo marcado o no).
  - Sin marcar: contorno en `gray-500`. Marcado: relleno y contorno en `primary-700`.
  - Foco visible con el anillo de la app.
- Dónde va la estrella:
  - **Tarjeta de Buscar:** a la derecha del nombre, en la misma fila que la imagen.
  - **Detalle:** a la derecha del `<h1>`.
  - **En Precios Claros:** a la derecha de la fila, **hermana** del botón o link de la fila (no puede ir adentro de un
    botón).
  - **Oferta del lector:** a la derecha del nombre del producto (propio o del catálogo).
- El botón **Agregar todos al carrito** es `.btn-secondary` y va a la derecha del título **Favoritos**. En pantallas
  angostas pasa debajo del título.
- El diseño visual se revisa al implementar con `/frontend-design` y `/ui-ux-pro-max`.
- 375 px sin scroll horizontal.

## Plan de implementación

1. **Modelo y funciones (TDD):** `favoriteAt` en `models.ts`; `src/lib/favorites.ts` con `isFavorite`,
   `splitFavorites` y `missingFromCart`, y `favorites.test.ts`: orden por `favoriteAt`, el resto conserva su orden,
   lista vacía, todos en el carrito, ninguno en el carrito.
   **Verificar:** `npm test`.
2. **Acciones (TDD):** `toggleFavorite`, `favoriteSepa` y `addItemsToCart` en `store.ts`, con tests en
   `store.test.ts`: marcar y desmarcar, `favoriteSepa` con y sin producto propio con ese EAN (también con el EAN en
   otro formato), un solo `set` al crear, `addItemsToCart` saltea los que ya están.
   **Verificar:** `npm test`.
3. **Duplicados (TDD):** `dedupeByEan` en `sync.ts` conserva el `favoriteAt` más reciente; tests con el favorito en el
   que queda, en el que se va, en los dos y en ninguno.
   **Verificar:** `npm test`.
4. **Estrella:** `FavoriteButton.tsx`, en la tarjeta de Buscar (`app/page.tsx`) y en el detalle
   (`ProductDetail.tsx`).
   **Verificar:** en el navegador, marcar y desmarcar en los dos lugares, y recargar.
5. **Estrella en el catálogo:** en las filas de **En Precios Claros** (`app/page.tsx`) y en `ScanOffer.tsx`, con
   `favoriteSepa` en los del catálogo y `toggleFavorite` en un propio.
   **Verificar:** en el navegador, marcar un resultado del catálogo: sale de la sección y aparece en Favoritos.
6. **Secciones de Buscar:** `splitFavorites` con el buscador vacío (títulos **Favoritos** y **Tus productos**) y los
   favoritos primero con texto.
   **Verificar:** en el navegador, con y sin favoritos, con y sin texto.
7. **Agregar todos:** botón en la sección Favoritos con `missingFromCart`, `initialCartPrice`, la espera de las
   referencias (`ownLookup.isLoading`) y `addItemsToCart`; el aviso.
   **Verificar:** en el navegador, con ninguno, algunos y todos en el carrito.
8. **Docs:** `CLAUDE.md` (modelo `Product`, Búsqueda, Detalle de producto, Estado Actual), `docs/ideas.md` (Favoritos
   → spec 37) y `docs/pruebas-pendientes.md` con la prueba de dos dispositivos.

**A revisar a mano (sin test automático):** con una cuenta de prueba, marcar un favorito en la computadora y verlo
marcado en el celular; desmarcarlo en el celular y verlo desmarcado en la computadora.

## Criterios de aceptación

- [ ] La tarjeta de un producto propio en Buscar tiene la estrella; tocarla lo marca y otra vez lo desmarca, sin aviso.
- [ ] El detalle del producto tiene la estrella junto al nombre y muestra el mismo estado que Buscar.
- [ ] La estrella tiene `aria-pressed` con el estado, `aria-label="Favorito: <nombre>"` y 44 px de toque.
- [ ] Marcar un resultado de **En Precios Claros** crea el producto propio (origen `'sepa'`, sin categoría), sin
      agregarlo al carrito ni mostrar aviso; el resultado sale de la sección y el producto aparece en **Favoritos**.
- [ ] Marcar un resultado del catálogo cuyo EAN ya tiene un producto propio marca ese producto y no crea otro.
- [ ] En la oferta del lector, la estrella marca un propio o crea y marca uno del catálogo.
- [ ] Con el buscador vacío y algún favorito, se ven **Favoritos** (el último marcado primero) y **Tus productos** con el
      resto.
- [ ] Con el buscador vacío y sin favoritos, Buscar se ve como antes, sin títulos de sección.
- [ ] Con texto, los favoritos que coinciden van primero y no hay títulos de sección.
- [ ] Desmarcar el último favorito hace desaparecer los dos títulos.
- [ ] Sin ningún favorito en el carrito, el botón dice **Agregar todos al carrito**; con algunos, **Agregar los N que
      faltan**; con todos, no está.
- [ ] **Agregar los N que faltan** no cambia la cantidad, el comercio ni el precio de los que ya estaban.
- [ ] Los agregados entran en "Sin comercio", cantidad 1, con el último precio propio o la referencia, y $0 si no hay
      ninguno.
- [ ] Mientras carga la referencia de un favorito que falta, el botón dice **Buscando precios…** y está deshabilitado.
- [ ] Después de agregar se ve "N favoritos en el carrito" durante 3 s.
- [ ] Al recargar la página, los favoritos y su orden se conservan.
- [ ] Un producto sin código y sin compras marcado como favorito se puede eliminar como antes.
- [ ] `dedupeByEan` deja en el producto que queda el `favoriteAt` más reciente de los duplicados (test).
- [ ] Con cuenta, un favorito marcado en un dispositivo aparece marcado en el otro (prueba a mano).
- [ ] 375 px sin scroll horizontal en Buscar, el detalle y la oferta del lector.
- [ ] `npm run lint`, `npm test` y `npm run build` sin errores ni warnings.

## Decisiones

- **Sí:** dos specs, favoritos primero y alertas después. Las alertas se calculan sobre los favoritos y cada spec queda
  chica y verificable.
- **Sí:** `favoriteAt` dentro de `Product`. Se guarda en `preciolocal_products` y viaja con la cuenta sin tocar la
  base ni el motor de sincronización.
- **No:** una colección `favorites` aparte. Sería otra clave, otra colección en `user_records` y otro dedupe para un
  solo dato por producto.
- **Sí:** guardar la fecha y no un booleano. Da el orden ("último marcado primero") sin otro campo.
- **Sí:** estrella en las tarjetas propias, el detalle, el catálogo y el lector. Marcar desde el catálogo es el camino
  más corto para un producto que todavía no es propio.
- **Sí:** marcar desde el catálogo crea el producto con `productFromSepa`. Es lo mismo que hace **Agregar al carrito**
  y deja el origen `'sepa'` (spec 36).
- **No:** aviso al marcar, tampoco desde el catálogo. Elegido así por el usuario; el producto aparece en Favoritos.
- **Sí:** sección arriba con el buscador vacío. Los favoritos quedan a mano sin un paso más.
- **No:** filtro "Solo favoritos" ni pestaña nueva. La barra inferior ya tiene 5 pestañas y en el celular va justa.
- **Sí:** con texto, los favoritos primero y sin títulos. Con pocos resultados, dos títulos serían ruido.
- **No:** pista "Tocá la estrella…" sin favoritos. La estrella en cada tarjeta ya lo explica.
- **Sí:** **Agregar todos** saltea los que ya están en el carrito. Sumar 1 a lo que ya se eligió cambiaría el carrito sin
  que se note.
- **Sí:** esperar las referencias antes de agregar, como "Buscando precio…" de la spec 18. Sin eso, un favorito entraría
  en $0 teniendo referencia.
- **Sí:** ser favorito no bloquea **Eliminar producto** y la confirmación no cambia.
- **Sí:** `dedupeByEan` conserva la marca más reciente. Sin eso, un favorito marcado sin conexión en un dispositivo se
  perdería al juntarse con el mismo producto del otro.
- **No:** estrella en el carrito. Elegido así por el usuario; queda fuera de alcance.
- **No:** llevar la marca en el carrito compartido. Es un dato personal de quien comparte.
- **Sí:** estrella en `primary-700`, no en el amarillo de la marca. El amarillo sobre blanco no llega al contraste de
  3:1 que pide un ícono, y en la app el amarillo es de marca, no de estado.
- **No:** cambios en `/privacidad`. La marca es parte del producto, que ya está descrito ahí.

## Riesgos

| Riesgo | Mitigación |
|---|---|
| Otro dispositivo con la versión anterior edita un producto y le borra `favoriteAt` | Las acciones del store copian el producto con spread y conservan los campos que no conocen; si un formulario lo rearmara entero, gana el último cambio, como en toda la sincronización. |
| Con muchos favoritos, **Agregar todos** espera las referencias de varios EAN | Buscar ya pide en una sola consulta las referencias de los productos propios con EAN; el botón espera solo los que faltan sin precio propio. |
| Marcar un favorito en un dispositivo y editar el mismo producto en otro sin conexión: gana el último cambio y la marca puede perderse o volver | Es el comportamiento de toda la sincronización (spec 21); el caso es raro y se corrige tocando la estrella. |
| La estrella al lado del nombre le quita ancho en 375 px | El nombre ya usa `break-words`; la estrella es de ancho fijo y se revisa a 375 px. |

## Qué **no** entra en esta spec

- Alertas de precio bajo (spec siguiente).
- Estrella en el carrito, el historial u otras pantallas.
- Favoritos en el carrito compartido.
- Listas, orden a mano o una página de favoritos.

Cada uno de esos, si llega, va en su propia spec.
