# SPEC 39 — Página de favoritos

> **Estado:** Implementada
> **Depende de:** [SPEC 15](15-precios-y-comercios-cercanos.md), [SPEC 19](19-restyling-base-y-navegacion.md), [SPEC 37](37-productos-favoritos.md)
> **Fecha:** 2026-11-28
> **Objetivo:** Una pestaña **Favoritos** en la barra de navegación, con su ícono, que abre una página con todos los productos favoritos.

## Por qué existe esta spec

La spec 37 puso los favoritos en una sección arriba en Buscar y descartó a propósito una pestaña propia ("la barra
inferior ya tiene 5 pestañas y en el celular va justa"). En el uso, los favoritos quedan mezclados con la búsqueda y la
barra de ubicación, y no hay un lugar fijo para verlos todos.

Esta spec revierte esa decisión: los favoritos pasan a su propia pestaña, como Historial o la Calculadora, y Buscar deja
de tener la sección. Para que entren 6 pestañas a 375 px, la etiqueta "Calculadora" pasa a "Calcular".

## Alcance

**Incluye:**

- Ruta nueva `/favoritos` (`src/app/favoritos/page.tsx`) con la pestaña **Favoritos** (ícono `Star` de lucide) en la
  barra de navegación, después de Buscar.
- La etiqueta de la pestaña de la calculadora pasa de "Calculadora" a "Calcular" (la página no cambia).
- La página muestra todos los productos favoritos, del último marcado al primero, con **la misma tarjeta de Buscar**.
- La tarjeta de Buscar se extrae a un componente compartido (`src/components/ProductCard.tsx`), usado por Buscar y por
  Favoritos.
- Un filtro de texto propio de la página, sobre los favoritos.
- La barra de ubicación (`LocationBar`) arriba, para los comercios cercanos de cada tarjeta.
- Desmarcar un favorito en la página lo saca de la lista y muestra un aviso con **Deshacer**.
- Buscar pierde la sección **Favoritos**, el título **Tus productos** y el botón **Agregar todos al carrito** de la
  spec 37; los favoritos siguen primero en la lista.
- Se borran `missingFromCart` (`lib/favorites.ts`) y `addItemsToCart` (`lib/store.ts`) con sus tests: solo los usaba ese
  botón.

**Fuera de alcance:**

- Un botón para agregar varios favoritos al carrito a la vez (se quita; se agrega de a uno con **Añadir Carrito**).
- Casillas para elegir qué favoritos agregar.
- Resultados de **En Precios Claros** en la página: el filtro busca solo entre los favoritos.
- Ordenar los favoritos a mano, alfabéticamente o agruparlos (listas).
- Un contador de favoritos sobre el ícono de la pestaña.
- Alertas de precio bajo (la spec que sigue a la 37).
- Cambios en el detalle del producto, la oferta del lector o la estrella (`FavoriteButton`).

## Reglas

### Navegación

- `LINKS` de `src/components/NavBar.tsx` queda en este orden:

| Pestaña | Ruta | Ícono |
|---|---|---|
| Buscar | `/` | `Search` |
| Favoritos | `/favoritos` | `Star` |
| Cargar | `/upload` | `CirclePlus` |
| Carrito | `/cart` | `ShoppingCart` |
| Historial | `/purchases` | `ReceiptText` |
| Calcular | `/calculadora` | `Calculator` |

- La pestaña Favoritos se activa en `/favoritos`, con `aria-current="page"` y la píldora, como las demás.
- "Calcular" vale en todos los tamaños (barra inferior y barra de arriba desde `md`). El `<h1>` de la calculadora sigue
  diciendo "Calculadora de precio unitario".
- A 375 px las 6 pestañas tienen el mismo ancho (~62 px) y ninguna etiqueta se corta.

### Página Favoritos (`/favoritos`)

- `<h1>` visible: "Favoritos".
- Debajo, la `LocationBar` (solo con Supabase, como en Buscar).
- **Sin ningún favorito:** "Todavía no tenés favoritos", "Tocá la estrella de un producto en Buscar para tenerlo acá."
  y el link **Ir a Buscar** (`.btn-secondary`). Sin filtro.
- **Con favoritos:**
  - El filtro: campo `type="search"` con el label "Filtrar favoritos" (`sr-only`) y el placeholder "Filtrar favoritos".
  - Los favoritos que pasan el filtro (`filterProducts`, las mismas reglas que Buscar: nombre, marca, categoría y EAN),
    del último marcado al primero (`splitFavorites(...).favorites`).
  - Una tarjeta por favorito (`ProductCard`), en la grilla de Buscar (`grid-cols-1 md:grid-cols-2 lg:grid-cols-3`).
  - Con texto y sin coincidencias: "Ningún favorito coincide con "<texto>"".
- La tarjeta es la de Buscar, sin cambios: imagen, nombre, categoría, estrella, último precio y variación, comercios
  cercanos ("Desde $X…", **Ver comercios** con la lista, **Agregar** por comercio y **Mapa**), **Ver Detalles** y
  **Añadir Carrito** o los controles de cantidad.
- Las consultas son las de Buscar, con los EAN de los favoritos visibles: referencias de los que no tienen precio propio
  (`useSepaReferenceLookup`, para **Añadir Carrito** y "Buscando precio…"), comercios cercanos (`useNearbyPrices`),
  precios del grupo con ubicación (`useGroupPrices`), imágenes (`useSepaImages`) y fotos (`useProductPhotos`). Una
  consulta de cada una por pantalla.
- Agregar al carrito desde una tarjeta (sin comercio o en un comercio) muestra el aviso "<nombre> en el carrito", como
  en Buscar.
- Un mapa (`BranchMap`) para toda la página, como en Buscar.
- Lo que se marca o desmarca en otra pantalla (Buscar, el detalle, el lector) se ve en la página al volver.

### Desmarcar en la página

- Tocar la estrella de una tarjeta la desmarca (`toggleFavorite`) y la tarjeta sale de la lista enseguida.
- Aparece el aviso fijo de abajo "<nombre> ya no es favorito" con el botón **Deshacer**, durante 5 s.
- **Deshacer** vuelve a marcar el producto con **el mismo `favoriteAt` que tenía**: vuelve a su lugar en la lista. El
  aviso se cierra.
- Desmarcar otro mientras se ve el aviso lo reemplaza: solo se puede deshacer el último.
- Un aviso de "en el carrito" también reemplaza al de **Deshacer** (un aviso a la vez).
- Al ocultarse la página (`<Activity>`) el aviso se quita y ya no se puede deshacer.
- Si el producto ya no existe al tocar **Deshacer** (se eliminó en otra pestaña o llegó un borrado de la cuenta), no
  pasa nada y el aviso se cierra.
- Con cuenta, desmarcar y deshacer son dos cambios del producto que se encolan como cualquier otro (spec 21).

### Buscar

- Se quitan los títulos **Favoritos** y **Tus productos** y el botón **Agregar todos al carrito** / **Agregar los N que
  faltan** / **Buscando precios…**.
- Con el buscador vacío o con texto, una sola lista sin títulos: los favoritos que coinciden primero (del último marcado
  al primero) y después el resto en el orden de hoy.
- La estrella en las tarjetas, en **En Precios Claros** y en la oferta del lector no cambia.

## Modelo de datos

No hay datos nuevos: se reusa `Product.favoriteAt` de la spec 37. No hay claves nuevas en `localStorage` ni cambios en la
base.

Acción nueva en `src/lib/store.ts`, para **Deshacer**:

```typescript
// Vuelve a marcar el producto con esa fecha; no hace nada si el producto no existe
restoreFavorite: (id: string, favoriteAt: string) => void;
```

Se borran:

```typescript
// src/lib/favorites.ts
missingFromCart(favorites: Product[], cart: CartItem[]): Product[]
// src/lib/store.ts
addItemsToCart: (items: CartItem[]) => void;
```

## UI/UX

- Ícono de la pestaña: `Star` de lucide, con el mismo trazo que las demás (2, y 2,4 activa), sin relleno.
- El aviso de **Deshacer** usa el mismo estilo del aviso de Buscar (`bg-primary-900`, texto blanco, fijo abajo, por
  encima de la barra inferior), con `role="status"`. El botón **Deshacer** va a la derecha del texto, en `accent-400`,
  con 44 px de toque y `pointer-events-auto` (la región del aviso es `pointer-events-none`).
- El filtro usa `.input-field`, a todo el ancho, con el ícono `Search` adentro a la izquierda.
- El diseño visual se revisa al implementar con `/frontend-design` y `/ui-ux-pro-max`.
- 375 px sin scroll horizontal en la página y en la barra de navegación.

## Plan de implementación

1. **Deshacer (TDD):** `restoreFavorite` en `store.ts`, con tests en `store.test.ts`: marca con la fecha recibida, no
   cambia nada más del producto, no hace nada con un `id` que no existe.
   **Verificar:** `npm test`.
2. **Tarjeta compartida:** extraer `renderCard` de `src/app/page.tsx` a `src/components/ProductCard.tsx` (el producto y
   lo que la pantalla ya consultó por props: estadísticas y carrito, comercios cercanos, precios del grupo, imagen,
   "Buscando precio…", comercios abiertos y las acciones). Buscar la usa sin cambios visibles.
   **Verificar:** en el navegador, Buscar se ve y funciona igual (agregar, cantidad, Ver comercios, Mapa, estrella).
3. **Buscar sin la sección:** quitar los títulos y el botón de la spec 37, dejar una sola lista con los favoritos
   primero; borrar `missingFromCart` y `addItemsToCart` con sus tests.
   **Verificar:** `npm test`; en el navegador, con el buscador vacío los favoritos van primero y sin títulos.
4. **Página Favoritos:** `src/app/favoritos/page.tsx` (`'use client'`) con el título, la `LocationBar`, el filtro, la
   lista de `ProductCard`, los estados vacíos, el aviso "en el carrito" y el mapa.
   **Verificar:** en el navegador, `/favoritos` con ninguno, uno y varios favoritos, y con el filtro.
5. **Deshacer en la página:** al desmarcar, la tarjeta sale y aparece el aviso con **Deshacer** (`restoreFavorite`).
   **Verificar:** en el navegador, desmarcar, deshacer y ver el producto en su lugar; desmarcar dos seguidos.
6. **Navegación:** la pestaña Favoritos después de Buscar y "Calcular" en `LINKS` de `NavBar.tsx`.
   **Verificar:** en el navegador a 375 px, 6 pestañas sin etiquetas cortadas; la activa en `/favoritos`.
7. **Docs:** `CLAUDE.md` (estructura, rutas, Búsqueda, la sección nueva de Favoritos, Layout y PWA, Estado Actual) y una
   nota en la spec 37 que remita a esta para la sección de Buscar y el botón **Agregar todos**.

## Criterios de aceptación

- [ ] La barra de navegación tiene 6 pestañas: Buscar, Favoritos, Cargar, Carrito, Historial y Calcular.
- [ ] La pestaña Favoritos lleva el ícono `Star` y queda activa (`aria-current="page"`, píldora) en `/favoritos`.
- [ ] A 375 px ninguna etiqueta de la barra se corta y no hay scroll horizontal.
- [ ] Desde `md`, la barra de arriba muestra las mismas 6 pestañas.
- [ ] La página de la calculadora no cambia; solo la etiqueta de su pestaña dice "Calcular".
- [ ] `/favoritos` sin favoritos muestra "Todavía no tenés favoritos", la indicación y **Ir a Buscar**, sin filtro.
- [ ] `/favoritos` con favoritos muestra todos, el último marcado primero, con la misma tarjeta de Buscar.
- [ ] El filtro deja solo los favoritos que coinciden por nombre, marca, categoría o EAN.
- [ ] Con un texto que no coincide se ve "Ningún favorito coincide con "<texto>"".
- [ ] **Añadir Carrito** en una tarjeta de Favoritos agrega el producto en "Sin comercio" con el mismo precio que en
      Buscar y muestra "<nombre> en el carrito".
- [ ] Con ubicación, cada favorito con EAN muestra "Desde $X…" y **Ver comercios** abre la lista con **Agregar** y
      **Mapa**.
- [ ] Desmarcar un favorito en la página lo saca de la lista y muestra "<nombre> ya no es favorito" con **Deshacer**
      durante 5 s.
- [ ] **Deshacer** lo vuelve a marcar en el mismo lugar de la lista que tenía.
- [ ] Desmarcar dos seguidos deja deshacer solo el último.
- [ ] Un producto marcado o desmarcado en el detalle aparece o desaparece de Favoritos al volver.
- [ ] Buscar no tiene los títulos **Favoritos** ni **Tus productos** ni el botón **Agregar todos al carrito**.
- [ ] En Buscar, con el buscador vacío o con texto, los favoritos van primero.
- [ ] `restoreFavorite` marca con la fecha recibida y no hace nada con un producto que no existe (test).
- [ ] `missingFromCart` y `addItemsToCart` ya no existen en el código.
- [ ] `npm run lint`, `npm test` y `npm run build` sin errores ni warnings.

## Decisiones

- **Sí:** pestaña propia en la barra. Elegido así por el usuario; revierte el "No: pestaña nueva" de la spec 37.
- **Sí:** 6 pestañas y "Calculadora" pasa a "Calcular". A 375 px cada pestaña tiene ~62 px y "Calculadora" en 11 px no
  entra; "Calcular" sí, y sigue siendo claro.
- **No:** reemplazar la pestaña de la calculadora o poner la estrella en el header. Sacar la calculadora de la barra la
  esconde; el header ya tiene logo, WhatsApp, cuenta y total del carrito.
- **Sí:** Favoritos después de Buscar. Es lo que más se usa para armar la compra y queda al lado de donde se marcan.
- **Sí:** quitar la sección de Buscar. Una sola casa para los favoritos y Buscar más corto.
- **Sí:** los favoritos siguen primero en la lista de Buscar, con el buscador vacío también. Mantiene lo útil de la
  spec 37 sin títulos, y es una sola regla para los dos casos.
- **Sí:** la misma tarjeta de Buscar, extraída a `ProductCard`. Dos tarjetas distintas para el mismo producto se
  separarían con el tiempo.
- **Sí:** filtro de texto con `filterProducts`. Elegido así por el usuario; las mismas reglas que Buscar.
- **No:** resultados de Precios Claros en el filtro. Favoritos muestra solo lo propio; para el catálogo está Buscar.
- **Sí:** el último marcado primero. Es el orden de la spec 37 (`splitFavorites`).
- **Sí:** desmarcar saca la tarjeta con **Deshacer** (5 s). Elegido así por el usuario: la lista muestra solo favoritos
  y un toque sin querer se corrige.
- **Sí:** **Deshacer** devuelve el `favoriteAt` original y no la hora actual. Con la hora actual el producto subiría al
  primer lugar.
- **No:** el botón **Agregar todos al carrito** ni casillas para elegir. Elegido así por el usuario: en Favoritos se
  agrega con **Añadir Carrito** de cada tarjeta, como en Buscar.
- **Sí:** borrar `missingFromCart` y `addItemsToCart`. Sin el botón no los usa nadie.
- **No:** contador de favoritos en la pestaña. El contador amarillo es del carrito; otro número en la barra competiría
  con él.
- **Sí:** `LocationBar` en la página. La tarjeta muestra comercios cercanos, que dependen de la ubicación.

## Riesgos

| Riesgo | Mitigación |
|---|---|
| Extraer la tarjeta rompe algo de Buscar (Ver comercios, cantidad, "Buscando precio…") | Paso propio en el plan (2), sin cambios visibles, verificado en el navegador antes de crear la página. |
| Con 6 pestañas, una etiqueta más larga en el futuro no entra a 375 px | La regla queda escrita: a 375 px ninguna etiqueta se corta; se revisa al agregar una pestaña. |
| Cache Components mantiene hasta 3 rutas ocultas: una pestaña más hace que otra se desmonte antes | Las páginas ya guardan lo importante en el store; solo se pierde estado local (pestaña, filtro) de la ruta más vieja. |
| Desmarcar con la cuenta y deshacer en seguida sube dos cambios | Se encolan por `collection + id` (spec 21): queda uno solo, el último. |

## Qué **no** entra en esta spec

- Agregar varios favoritos al carrito a la vez, con botón o con casillas.
- Productos de Precios Claros en la página Favoritos.
- Listas, orden a mano u orden alfabético.
- Contador de favoritos en la pestaña.
- Alertas de precio bajo.

Cada uno de esos, si llega, va en su propia spec.
