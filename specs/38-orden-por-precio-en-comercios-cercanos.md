# SPEC 38 — Orden por precio en Comercios cercanos

> **Estado:** Implementada
> **Depende de:** [SPEC 15](15-precios-y-comercios-cercanos.md), [SPEC 22](22-grupos-y-precios-compartidos.md), [SPEC 23](23-validacion-de-precios.md), [SPEC 26](26-cargar-precio-en-el-comercio.md)
> **Fecha:** 2026-11-28
> **Objetivo:** Que un precio propio de un comercio sin punto en el mapa se ordene por precio en la lista de comercios cercanos y que el resumen "Desde $X" tenga en cuenta los precios propios y del grupo dentro del radio.

## Por qué existe esta spec

En Buscar, **Ver comercios** de un producto propio muestra la lista ordenada por precio, pero un comercio cargado a mano
aparece último aunque tenga el precio más barato. Pasa porque la spec 26 mezcla por precio solo los precios propios de
un comercio **con coordenadas dentro del radio**: los que no tienen punto en el mapa (un comercio escrito a mano sin
marcarlo, o un precio guardado antes de la spec 26) van siempre al final (`ownPricesNear` en `lib/price-form.ts`).

Además, el resumen de arriba ("Desde $X · <cadena> — <distancia>", `NearbyLine`) resume solo Precios Claros. Aunque
un comercio propio o del grupo dentro del radio tenga un precio menor, el resumen dice otro precio.

## Alcance

**Incluye:**

- Los precios propios de un comercio **sin coordenadas** se ordenan por precio con los demás en `NearbyStores`; a igual
  precio, después de los que tienen distancia.
- El resumen `NearbyLine` elige el precio más bajo entre las sucursales de Precios Claros, los precios propios de un
  comercio dentro del radio y los precios del grupo dentro del radio que no son Dudosos.
- "en N comercios cerca" cuenta los comercios distintos de esas tres fuentes.
- El cambio vale en todos los lugares que usan `NearbyStores` y `NearbyLine`: la tarjeta de un producto propio y los
  resultados de **En Precios Claros** en Buscar, la oferta del lector y la tarjeta **Comercios cercanos** del detalle.
- La lógica de orden y del resumen pasa a funciones puras en `src/lib/nearby-stores.ts`, con tests.

**Fuera de alcance:**

- Los precios propios de un comercio **con coordenadas fuera del radio**: siguen al final, como hoy.
- La insignia "Más barato": sigue saliendo solo de las filas dentro del radio (no de las que no tienen punto).
- "¿Cuánto sale acá?" (`shelfComparison`, spec 24): no cambia, sigue sin los precios propios.
- "¿Dónde conviene?" del carrito (spec 25) y la sección **Cerca tuyo** de "Cambiar comercio".
- Los precios del grupo fuera del radio (siguen viéndose solo en el detalle) y los Dudosos en el resumen.
- Pedir que se marque el punto de los comercios que no lo tienen.

## Reglas

### Lista de comercios (`NearbyStores`)

`ownPricesNear` separa los precios propios (`getRecentStorePrices`) en tres grupos:

| Grupo | Cuáles | Dónde van | Distancia y Mapa |
|---|---|---|---|
| `near` | Comercio con coordenadas a una distancia ≤ radio | Mezclados por precio (como hoy) | Sí, con "Cargado por vos · dd/mm" debajo |
| `unplaced` | Comercio sin `lat` / `lng` | Mezclados por precio (**nuevo**) | No; "Cargado por vos · dd/mm" a la derecha, como hoy |
| `far` | Comercio con coordenadas fuera del radio | Al final, en su orden (como hoy) | No; "Cargado por vos · dd/mm" a la derecha |

Sin ubicación o sin radio no hay distancia: todos van a `far`, como hoy (la lista solo se muestra con ubicación).

**Orden de las filas mezcladas** (sucursales, propios `near`, del grupo dentro del radio y propios `unplaced`):

1. Precio, de menor a mayor.
2. A igual precio, las que tienen distancia, de la más cerca a la más lejos; después las `unplaced`.
3. A igual precio y distancia, por `key` (como hoy), para que el orden no cambie entre renders.

Después de las mezcladas, las `far`.

**"Más barato"** se calcula como hoy: el menor precio entre las filas con distancia que no son Dudosas (sucursales,
propios `near` y del grupo). Una fila `unplaced` nunca lleva la insignia, aunque quede primera por precio.

### Resumen (`NearbyLine`)

Candidatos:

- Las sucursales de Precios Claros (`NearbyPrice[]`, como hoy).
- Los precios propios `near` (dentro del radio, con su distancia). **No** los `unplaced` ni los `far`.
- Los precios del grupo dentro del radio (`groupPricesNear`) que no son Dudosos (`validation.status !== 'dudoso'`).

El mejor es el de menor precio; a igual precio, el más cerca; a igual precio y distancia, primero la sucursal, después
el propio y después el del grupo.

| Mejor | Texto |
|---|---|
| Sucursal de Precios Claros | `Desde $X · <cadena> — <distancia>` (como hoy) |
| Precio propio | `Desde $X · <nombre del comercio> — <distancia> · cargado por vos` |
| Precio del grupo | `Desde $X · <nombre del comercio> — <distancia> · cargado por <apodo>` |

La distancia lleva "aprox." con una localidad elegida a mano, como hoy.

Debajo, `en N comercios cerca` (`en 1 comercio cerca` con uno), donde N es la cantidad de comercios **distintos**
(`storeKey`) entre todos los candidatos: un precio propio en una sucursal de Precios Claros (`sepaId`) y esa sucursal
cuentan una vez.

Estados:

- Precios Claros cargando (`'loading'`): "Buscando precios…", como hoy.
- Sin ningún candidato: "Sin precio en comercios cercanos", como hoy.
- Sin sucursales con precio pero con un propio o del grupo dentro del radio: el resumen de ese precio (antes decía
  "Sin precio en comercios cercanos").

## Modelo de datos

Sin datos nuevos ni cambios en `localStorage`, `user_records` ni la base. Cambian tipos y funciones:

```typescript
// src/lib/price-form.ts
export function ownPricesNear(prices: Price[], origin: LatLng | undefined, radiusKm: number | undefined):
  { near: OwnNearPrice[]; unplaced: Price[]; far: Price[] };   // antes: { near; rest }

// src/lib/nearby-stores.ts (nuevo)
export interface NearbyBest {
  price: number;
  /** Cadena (sucursal de Precios Claros) o nombre del comercio (propio o del grupo) */
  name: string;
  distanceKm: number;
  /** '' en una sucursal; 'vos' en un precio propio; el apodo en uno del grupo */
  who: string;
}

export interface NearbySummary {
  best: NearbyBest;
  /** Comercios distintos (storeKey) entre los candidatos */
  count: number;
}

/** Mejor precio cercano y cantidad de comercios; undefined sin ningún candidato */
export function nearbySummary(
  prices: NearbyPrice[],
  own: OwnNearPrice[],
  group: GroupNearPrice[],
): NearbySummary | undefined;

/** Orden de las filas mezcladas de NearbyStores: precio, distancia (las sin distancia al final) y key */
export function compareNearbyRows(
  a: { price: number; distanceKm: number; key: string },
  b: { price: number; distanceKm: number; key: string },
): number;
```

Las filas `unplaced` usan `distanceKm: Infinity`, así `compareNearbyRows` las deja después de las que tienen distancia
a igual precio. `NearbyLine` recibe además `ownPrices`, `groupPrices`, `origin` y `radiusKm` (los mismos props de
`NearbyStores`) y llama a `ownPricesNear`, `groupPricesNear` y `nearbySummary`.

## UI/UX

- No hay componentes nuevos ni textos nuevos en la lista: solo cambia el lugar de las filas `unplaced`.
- En el resumen, " · cargado por vos" / " · cargado por <apodo>" va en la misma línea que el comercio y la distancia,
  con el mismo estilo (`text-gray-700`); el precio sigue en negrita y con cifras tabulares.
- A 375 px el resumen ya usa `break-words`: un nombre largo con "cargado por …" se parte en dos líneas sin scroll
  horizontal.

## Plan de implementación

1. **Separar los precios propios (TDD):** `ownPricesNear` devuelve `{ near, unplaced, far }`; actualizar sus tests en
   `price-form.test.ts`: con punto dentro del radio, en el borde (= radio), fuera, sin coordenadas, sin ubicación (todos
   a `far`) y un precio guardado antes de la spec 26 (sin `storeRef`, va a `unplaced`).
   **Verificar:** `npm test`.
2. **Orden y resumen (TDD):** `src/lib/nearby-stores.ts` con `compareNearbyRows` y `nearbySummary`, y
   `nearby-stores.test.ts`: orden por precio; empate de precio con y sin distancia; mejor sucursal, propio y del grupo;
   un Dudoso del grupo no cuenta; empate de precio y distancia (sucursal antes que propio antes que grupo); N sin
   repetir un comercio que es propio y sucursal a la vez; sin candidatos.
   **Verificar:** `npm test`.
3. **Lista:** `NearbyStores` usa `unplaced` en las filas mezcladas (con `distanceKm: Infinity`, `mappable: false`, el
   `aside` "Cargado por vos · dd/mm" y sin `note`), `compareNearbyRows` para ordenar, `far` al final y "Más barato" solo
   entre las filas con distancia finita que no son Dudosas.
   **Verificar:** en el navegador, un producto propio con un precio en un comercio sin punto más barato que las
   sucursales aparece primero, sin "Más barato"; uno fuera del radio sigue al final.
4. **Resumen:** `NearbyLine` recibe `ownPrices`, `groupPrices`, `origin` y `radiusKm` y usa `nearbySummary`; pasarle esos
   props en `app/page.tsx` (tarjeta propia y resultados del catálogo, este último sin `ownPrices`), `ScanOffer.tsx` y
   `NearbyStoresCard.tsx`.
   **Verificar:** en el navegador, con un precio propio dentro del radio más barato que las sucursales, el resumen dice
   "Desde $X · <comercio> — <distancia> · cargado por vos" y N lo suma.
5. **Docs:** `CLAUDE.md` (Arquitectura → *Comercios cercanos* y *Validación*, Funcionalidades → Búsqueda / Comercios
   cercanos, la línea "`NearbyLine` resume solo Precios Claros", Estructura → `lib/nearby-stores.ts` y Estado Actual).

**A revisar a mano (sin test automático):** con una cuenta de prueba en un grupo, un precio de otro integrante dentro del
radio más barato que las sucursales aparece en el resumen con "cargado por <apodo>"; al marcarlo **No coincide** con dos
integrantes (Dudoso), el resumen vuelve al siguiente.

## Criterios de aceptación

- [ ] En **Ver comercios** de un producto propio, un precio propio de un comercio sin punto en el mapa se ordena por
      precio con las sucursales: si es el más barato, queda primero.
- [ ] A igual precio, ese precio propio queda después de las filas que tienen distancia.
- [ ] Una fila sin punto muestra "Cargado por vos · dd/mm" a la derecha, sin distancia ni botón **Mapa**, como antes.
- [ ] Una fila sin punto nunca lleva "Más barato"; la insignia va en la fila más barata con distancia que no es Dudosa.
- [ ] Un precio propio de un comercio con punto fuera del radio sigue al final de la lista.
- [ ] Un precio propio con punto dentro del radio sigue mezclado como antes, con distancia y **Mapa**.
- [ ] Con un precio propio dentro del radio más barato que las sucursales, el resumen dice
      "Desde $X · <comercio> — <distancia> · cargado por vos".
- [ ] Con un precio del grupo dentro del radio más barato, el resumen dice "… · cargado por <apodo>".
- [ ] Un precio del grupo Dudoso no aparece en el resumen ni suma en N.
- [ ] Un precio propio sin punto o fuera del radio no aparece en el resumen ni suma en N.
- [ ] "en N comercios cerca" cuenta las sucursales y los comercios propios y del grupo dentro del radio, sin repetir uno
      que es a la vez propio y sucursal.
- [ ] Sin sucursales con precio pero con un precio propio dentro del radio, el resumen muestra ese precio en lugar de
      "Sin precio en comercios cercanos".
- [ ] El cambio se ve igual en la tarjeta de Buscar, en los resultados de **En Precios Claros** (solo el grupo), en la
      oferta del lector y en la tarjeta **Comercios cercanos** del detalle.
- [ ] Mientras cargan los precios de Precios Claros, el resumen sigue diciendo "Buscando precios…".
- [ ] "¿Cuánto sale acá?" no cambia.
- [ ] 375 px sin scroll horizontal en Buscar, el detalle y la oferta del lector.
- [ ] `npm run lint`, `npm test` y `npm run build` sin errores ni warnings.

## Decisiones

- **Sí:** los precios propios sin punto se ordenan por precio. Es el caso que se ve hoy: un comercio escrito a mano en
  "Otro comercio" sin marcar el punto queda último aunque sea el más barato.
- **Sí:** a igual precio, después de los que tienen distancia. Uno con distancia dice dónde queda; a igual precio es la
  opción más útil.
- **No:** mezclar por precio los propios fuera del radio. Elegido así por el usuario: un comercio que se sabe lejos no
  compite con los cercanos.
- **No:** "Más barato" en una fila sin punto. Elegido así por el usuario: la insignia dice "cerca" y de esa fila no se
  sabe dónde queda. Queda la rareza de que la primera fila no lleve la insignia (ver Riesgos).
- **Sí:** el resumen incluye los propios y los del grupo dentro del radio. Elegido así por el usuario; cambia la
  decisión de las specs 22 y 26 ("`NearbyLine` resume solo Precios Claros").
- **No:** los propios sin punto en el resumen. Elegido así por el usuario: el resumen habla de comercios cerca y de
  esos no se sabe la distancia. Por eso el resumen y la primera fila de la lista pueden no coincidir.
- **No:** los Dudosos del grupo en el resumen ni en N, igual que en "Más barato" (spec 23) y en "¿Cuánto sale acá?".
- **Sí:** N cuenta los comercios distintos de los candidatos del resumen (por `storeKey`). Así el número coincide con
  lo que el resumen compara, y un precio propio cargado en una sucursal de Precios Claros no cuenta dos veces.
- **Sí:** " · cargado por vos" / " · cargado por <apodo>" en el resumen. Sin eso no se distingue un precio de lista de
  uno cargado a mano, que puede ser de hasta 60 días atrás.
- **Sí:** el orden y el resumen en `lib/nearby-stores.ts`, con tests. Hoy el orden vive en el componente sin test, y
  la regla de empates es fácil de romper.
- **No:** cambiar "¿Cuánto sale acá?". Es otra comparación (contra el precio de la góndola) y no se pidió.

## Riesgos

| Riesgo | Mitigación |
|---|---|
| La primera fila (un propio sin punto) no lleva "Más barato" y la segunda sí: puede confundir | Es lo elegido: la fila sin punto muestra "Cargado por vos · dd/mm" a la derecha y no tiene distancia, así se ve que es distinta. Si confunde en el uso, otra spec puede darle una insignia propia. |
| El resumen y la primera fila no coinciden cuando la más barata es una sin punto | Mismo motivo: el resumen habla de comercios cerca. Se revisa en el navegador junto con el riesgo anterior. |
| Un precio propio viejo (hasta 60 días) gana el resumen frente al precio de lista del día | El texto dice "cargado por vos" y la lista muestra la fecha; `getRecentStorePrices` ya limita a 60 días. |
| Un precio del grupo sin votos (ni Validado ni Dudoso) gana el resumen y es incorrecto | Es el mismo criterio que "¿Cuánto sale acá?" (spec 23): solo los Dudosos se descartan; la validación lo corrige. |
| Cambiar la firma de `ownPricesNear` rompe a otro que la use | Hoy solo la usa `NearbyStores`; el build y los tests lo detectan. |

## Qué **no** entra en esta spec

- Precios propios fuera del radio mezclados por precio.
- Una insignia para el más barato sin punto en el mapa.
- Precios propios en "¿Cuánto sale acá?" y en "¿Dónde conviene?".
- Pedir que se marque el punto de los comercios que no lo tienen.

Cada uno de esos, si llega, va en su propia spec.
