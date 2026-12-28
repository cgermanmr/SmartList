# Arquitectura en detalle

Cómo funciona cada subsistema de El Changuito, spec por spec, y los modelos de datos. Los patrones generales
(App Router, Cache Components, store, persistencia) están resumidos en el [`CLAUDE.md`](../CLAUDE.md) de la raíz;
acá está el detalle. Leer la sección del subsistema antes de tocar su código.

## Patrones por subsistema

- **App Router** — una carpeta por ruta con `page.tsx`. Las páginas son Client Components (`'use client'`) porque
  todos los datos propios viven en `localStorage`.
- **Grupos de rutas** ([SPEC 44](../specs/44-cuenta-de-comercio-local-y-equipo.md)) — `app/layout.tsx` solo tiene
  `html`, `body`, fuentes, metadatos e íconos. Las páginas de El Changuito están en `app/(consulta)/`, cuyo layout pone
  header, menú, pie, `StoreHydrator`, `SyncManager` y el manifiesto `/manifest.json`. `app/comercio/` y `app/admin/`
  tienen layout propio, sin store ni sincronización: lo que muestran viene de la base. El título usa
  `title.absolute` para que la plantilla del raíz no repita la etiqueta DEV/LOCAL.
- **Render solo en el cliente** — `StoreHydrator` (en el layout de `(consulta)`) llama a `hydrate()` en un `useEffect` y muestra
  "Cargando…" hasta entonces. El servidor solo prerenderiza el shell (header, nav, footer).
- **Cache Components** — Next oculta las páginas con `<Activity>` en vez de desmontarlas (hasta 3 rutas): el estado
  local de una página (pestaña, formulario, paso de pago) se conserva al volver. Los hooks de URL (`useParams`,
  `usePathname`) en rutas dinámicas, y `useSearchParams` en cualquier ruta, necesitan un `<Suspense>` arriba, o el
  build falla. Como la página no se desmonta, `UploadForm` aplica `?tab=producto&ean=…` cuando cambia la URL (ajuste
  de estado durante el render), no con una `key` que borraría lo escrito.
  `Date.now()` / `Math.random()` no pueden ejecutarse durante el prerender: generarlos en handlers o en funciones
  que se llamen en el cliente (`defaultPrices()`, `newId()`).
- **Entorno del build** ([SPEC 32](../specs/32-identificar-version-dev.md)) — `next.config.ts` lo calcula una vez con
  `resolveAppEnv` (variables `VERCEL` y `VERCEL_ENV`) y lo escribe en el código (`env: { APP_ENV }`): `production`
  (sin marca), `preview` (**DEV**: `dev` y los PR) o `local` (**LOCAL**: fuera de Vercel). En Vercel sin un
  `VERCEL_ENV` conocido, **el build falla**. Todo lo que cambia por entorno sale de `APP_ENV` (`lib/app-env.ts`)
- **Validación de navegación instantánea** — `experimental.instantInsights.validationLevel: 'manual-warning'` en
  `next.config.ts`: solo se validan los segmentos que exporten `instant`.
- **Estado (Zustand)** — un único `useStore` en `src/lib/store.ts`. Las páginas leen con selectores
  (`useStore(s => s.cart)`) y llaman acciones (`useStore(s => s.addToCart)`). Las consultas derivadas son funciones
  puras que reciben la colección: `getPricesForProduct(prices, id)`, `getPriceStats(prices, id)`,
  `getCartTotal(cart)`, `getLastPurchasedPrice(purchases, id)`, `filterProducts(products, query)`,
  `groupCartByStore(cart)`, `getCartStores(cart)`, `storeKey(store)`, `initialCartPrice(prices, id, reference?)`,
  `getRecentStorePrices(prices, id, now)`, `priceStoreRef(price)`, `purchasesWithProduct(purchases, id)`.
  `flash` (no se guarda) es un aviso que deja una página para la siguiente: Buscar lo muestra y lo borra (spec 33).
  Fuera de React: `useStore.getState()`.
- **Patrón de mutación** — las acciones devuelven arrays y objetos nuevos (`map` con spread), nunca mutan los existentes.
- **Persistencia** — una suscripción al store guarda en su clave cada colección que cambió, solo después de hidratar.
- **Cuenta y sincronización** ([SPEC 21](../specs/21-cuenta-y-sincronizacion.md)) — **local primero**: el store sigue
  siendo la fuente de la UI y sigue guardando en `localStorage`. La suscripción de persistencia avisa cada cambio
  de productos, precios, carrito, compras o calculadora (`onUserDataChange`); el motor (`sync-engine.ts`) calcula
  los registros cambiados por referencia (`changesToRecords`: las acciones nunca mutan) y los encola en
  `preciolocal_outbox` (uno por `collection + id`), solo si el teléfono tiene cuenta (`preciolocal_sync.userId`),
  también con la sesión vencida. Con sesión, `syncNow` sube la cola (`upsert` a `user_records`; `acknowledge` solo
  saca lo enviado con el mismo `modifiedAt`) y baja las filas con `synced_at` posterior al cursor menos 5 min
  (`pullSince`); `mergeRemote` gana la fila salvo un pendiente local más nuevo (fechas comparadas como fechas), y
  después `dedupeByEan` (queda el producto de `id` menor, con el `favoriteAt` más reciente de los duplicados: spec 37) y `dedupeCart` (un ítem por producto: el más reciente);
  lo que cambian los dedupe se encola. Lo bajado se aplica sin volver a la cola. Nunca dos vueltas a la vez.
  Disparadores: al iniciar sesión, `online`, `visibilitychange` y 2 s después del último cambio. Primera sesión
  en el teléfono: sube todo salvo los datos de ejemplo sin usar (`withoutSamples`) y baja la cuenta; otro usuario
  que el guardado: descarta lo local. Cerrar sesión vacía el teléfono (la ubicación queda); una cuenta borrada desde
  otro dispositivo (`user_not_found` al retomar o FK `23503`) deja los datos sin cuenta. **La ubicación no se
  sincroniza.** Sin Supabase no hay cuenta
- **Eliminar un producto** ([SPEC 33](../specs/33-eliminar-producto.md)) — `deleteProduct(id)` saca el producto, sus
  precios y su ítem del carrito en **un solo `set`**; con código de barras o con alguna compra no hace nada y devuelve
  `false`. La foto la borra después `DeleteProduct` (`discardPhoto`). Con cuenta, los borrados de productos se suben
  **al final** de la cola (`pushOrder`). Al bajar, `restoreUsedProducts` (entre `mergeRemote` y `dedupeByEan`) trae de
  vuelta un producto que otro dispositivo eliminó y este tenía, si lo usa un precio (los de ejemplo no cuentan), el
  carrito o una compra: como estaba, sin la foto. Se encola con `restoreTime`, siempre posterior al borrado aunque el
  reloj atrase: con una fecha anterior la base conservaría el borrado y se restauraría en cada vuelta
- **Mis aportes y editar comercios** ([SPEC 40](../specs/40-mis-aportes-y-editar-comercios.md)) — no hay un catálogo de
  comercios: `ownStores` los junta por `storeKey` desde los precios (`priceStoreRef`), el carrito y las compras (el
  `store` de los ítems o, en una compra de antes, `store` + `barrio`). Muestra los datos del uso más reciente (el
  carrito cuenta como ahora), con la dirección y el punto del uso más reciente que los tenga. `editStore(keys, store)`
  reescribe en **un solo `set`** (`applyStoreEdit`) cada precio (`storeRef`, `store`, `barrio` o `NO_BARRIO`), ítem del
  carrito y compra (`store` y `barrio` de la compra y el `store` de sus ítems) de esas claves; lo editado reemplaza todo,
  nunca lleva `sepaId` ni `chain`, no edita claves `sepa:` y lo que no cambia conserva su referencia. Con el `storeKey`
  de otro comercio propio, `mergeTarget` lo encuentra y se juntan las dos claves. `deleteStore(key)` borra sus precios y
  saca el comercio de sus ítems del carrito, salvo con alguna compra (`purchasesWithStore`) o `sepaId`: entonces
  devuelve `false` sin cambiar nada. La página del comercio vive en `?k=<storeKey>` (`storePageUrl`); después de editar
  con otra clave, `router.replace` a la nueva; después de eliminar, `router.replace('/mis-aportes')` con `flash`
- **Visita a un comercio** ([SPEC 41](../specs/41-cargar-en-un-comercio.md)) — `visit` del store (`{ store, startedAt,
  priceIds }`, una a la vez) se guarda en `preciolocal_visit` y **no se sincroniza** (no pasa por `onUserDataChange`); sus
  precios y productos sí, como cualquier otro. `hydrate` la carga con `loadVisit` (en `visit.ts` y no en `storage.ts`:
  `visit.ts` usa `storeKey` del store y `storage.ts` no puede depender de él); vencida (más de 12 h) o inválida, borra la
  clave. `startVisit` en el mismo `storeKey` sigue la que está. `saveVisitPrice(price, replaceId?)` guarda el precio o
  cambia monto y fecha del de hoy en ese comercio (`todayPriceAt`, el más reciente) y suma el id a la visita, en **un solo
  `set`**; `deletePrice` (general, también para la spec 42) lo saca de la visita. `editStore` cambia `visit.store` si tiene una de las claves editadas y `deleteStore` termina la
  visita de ese comercio. `resetUserData` y `forgetAccount` (cuenta borrada desde otro dispositivo) también la borran
- **Editar productos y precios** ([SPEC 42](../specs/42-editar-productos-y-precios.md)) — `editProduct(id, product)`
  reemplaza el producto y pasa el nombre a `productName` de su ítem del carrito en **un solo `set`** (las compras guardan
  el nombre con el que se compró). Solo los cargados a mano (`!isFromSepa`) tienen Editar; el modal no toca `ean`,
  `origin`, `favoriteAt` ni `image` (`editedProduct`: campos vacíos sin la clave; sin cambios, `null` y no se guarda). La
  foto nueva sigue la regla de la spec 27: `savePhoto`, el producto con `photo` y después `discardPhoto` de la anterior.
  `editPrice(id, price)` reemplaza el precio (`editedPrice`: un comercio nuevo como `priceAt`; con `store` null, el
  comercio no cambia) y, si era de la visita y cambia de `storeKey`, lo saca de ella en el mismo `set`. No junta
  precios del mismo día y comercio. Un precio no puede quedar sin comercio; uno viejo sin comercio se guarda igual si
  solo cambian monto o día. Borrar es `deletePrice` después de confirmar (`usePriceDelete`, spec 43). El aviso de votos usa `useOwnPriceVotes([id])`: solo con votos
  que cuentan. Editar o borrar un precio no cambia la compra que lo registró
- **Origen del producto** ([SPEC 36](../specs/36-vinculo-solo-en-productos-a-mano.md)) — `Product.origin` se escribe al
  crearlo: `'sepa'` desde `productFromSepa` (Buscar, el lector, Cargar precio con un resultado del catálogo, un carrito
  compartido con el EAN en el catálogo) y en Agregar producto si el EAN guardado es el del último producto del catálogo
  que completó el formulario; `'manual'` en todo lo demás (formulario de Cargar precio aunque el código esté en el
  catálogo, carrito compartido fuera del catálogo, Repetir compra). Vincular, cambiar o quitar el vínculo no lo cambian.
  Los productos guardados antes lo reciben con `withOrigins` (`inferOrigin`: con código y sin categoría, `'sepa'`) en
  dos lugares: `hydrate`, en un segundo `set` que se guarda y, con cuenta, se encola; y `applyRows`, después de
  `dedupeByEan`, para las filas bajadas sin origen (otro dispositivo con la versión anterior), que vuelven a subir.
  `withOrigins` devuelve el mismo array si no cambió nada. Sin origen, `isFromSepa` es `false`
- **Catálogo SEPA (solo lectura)** — `lib/supabase.ts` crea el cliente con `NEXT_PUBLIC_SUPABASE_URL` y
  `NEXT_PUBLIC_SUPABASE_ANON_KEY` (clave publishable `sb_publishable_…`), sin sesión. Si falta alguna, `supabase` es
  `null`, `sepaEnabled` es `false` y la UI no muestra nada del catálogo (el resto funciona igual). `lib/sepa.ts`
  consulta `sepa_productos`: por texto, cada palabra en la descripción o la marca sin importar los acentos
  (`imatch` con `accentPattern`), o por EAN; hasta 20 resultados, primero los que están en más cadenas. Las
  consultas llevan `.retry(false)`: sin conexión el error ("No se pudo consultar Precios Claros") sale enseguida
- **Precio de referencia** ([SPEC 12](../specs/12-precio-de-referencia-sepa.md)) — `getSepaPrices(eans)` lee
  `sepa_precios` con el nombre de `sepa_banderas` en **una sola consulta** (`in`) para todos los EAN de la pantalla.
  Caché de módulo por EAN durante la sesión (guarda la promesa, también los "sin precios"; si falla, se borra). El
  precio de cada cadena es su **mediana** entre sucursales; la referencia es el **promedio** de esas medianas (cada
  cadena cuenta una vez). `vsReference` compara con ±5 % de margen (`referenceStatus`). Las pantallas usan
  `useSepaReferences`: sin EAN, sin Supabase, sin precios o con error no muestran nada (ni error ni tarjeta vacía).
  Las respuestas se acumulan en el hook: al cambiar los EAN, solo los nuevos quedan cargando
  (`useSepaReferenceLookup().isLoading(ean)`)
- **Lista de comercios cercanos** ([SPEC 20](../specs/20-lista-de-comercios-cercanos.md)): "N comercios cerca" es un
  link que abre el modal `NearbyBranchesDialog` (pantalla completa en el celular, tarjeta desde `sm`): "N comercios
  a menos de R km" (con localidad, "… de <localidad>"; con 40, "Los 40 más cercanos, …") y una fila por sucursal
  con nombre, dirección y distancia ("aprox." con localidad), de la más cercana a la más lejana; la primera en
  `primary-700`. Tocar una fila abre `BranchMap` encima (con ruta si la ubicación es de GPS); al cerrarlo se
  vuelve a la lista. Sin consultas nuevas: sale de `useNearBranches`. También en la tarjeta del detalle
- **¿Dónde conviene el carrito?** ([SPEC 25](../specs/25-donde-conviene-el-carrito.md)): `basketLines` toma los ítems
  con EAN (en cualquier grupo). `useBasketComparison` usa las sucursales del radio con `useNearbyPrices` (mismas
  llamadas y caché de la spec 15) y, sin ubicación, sin sucursales o si esa consulta falla, las cadenas con las
  referencias que el carrito ya pidió (`useSepaReferenceLookup`; sin consulta nueva). `compareNearby` /
  `compareChains` arman una opción por sucursal o cadena con al menos un producto: total = precio × cantidad de los
  que tiene; ahorro = precio actual − precio de la opción, solo de los que tienen precio en el carrito (los de $0 no
  cuentan; `null` si no queda ninguno); orden por cantidad de productos, total, distancia y nombre. "Pasar todo"
  llama a `moveCartItems(store, moves)`: un solo `set` (un cambio para la persistencia y la sincronización)
- **Comercios cercanos** ([SPEC 15](../specs/15-precios-y-comercios-cercanos.md)) — **la ubicación no sale del dispositivo**
  (excepciones: la ruta del mapa, ver *Mapa y ruta*, y la dirección de un punto, ver *Dirección y punto*):
  `getSepaBranches()` baja todas las sucursales una vez por sesión (de a 1.000 filas, caché de módulo) y
  `nearestBranches` calcula las distancias en el navegador (haversine, línea recta): hasta **40** dentro del radio
  (1, 3, 5 o 10 km; 3 por defecto). `getNearbyPrices(eans, sucursales)` llama a `sepa_precios_en_sucursales` solo
  con los EAN y los `id` de las sucursales, **una llamada** por búsqueda (de a 20 EAN), con caché por EAN +
  sucursal: cambiar de ubicación o de radio solo pide lo que falta. Las pantallas usan `useNearbyPrices(eans)`,
  cuyo `get(ean)` devuelve la lista ordenada por precio y distancia, `'loading'` o `undefined` (sin EAN, sin
  ubicación, sin comercios en el radio o con error): con `undefined` la pantalla queda como sin ubicación, sin
  mensajes de error. El permiso de ubicación se pide solo al tocar "Usar mi ubicación" (`getCurrentPosition` sin
  alta precisión, 10 s, `maximumAge` 5 min; se guarda redondeada a 4 decimales). La alternativa manual
  (`branchLocalities`) usa el **barrio** de la sucursal o, si no tiene, la localidad (la columna localidad sola no
  sirve: en CABA casi todo dice "Capital Federal"), y el punto es la **mediana** de las coordenadas; con una
  localidad las distancias dicen "aprox.". El comercio del carrito sale de `storeRefFromBranch`
  (`"<cadena> — <sucursal>"`, `sepaId`, `chain` con el nombre de la cadena, dirección, barrio y coordenadas)
- **Mapa y ruta** ([SPEC 16](../specs/16-mapa-y-como-llegar.md)) — `BranchMap` carga Leaflet y su CSS con `import()`
  dentro de un efecto, la primera vez que se abre un mapa (chunks aparte: no entran en el JS ni en el CSS inicial,
  ni se ejecutan en el prerender). El mapa se crea al montarse el contenido del modal y se destruye
  (`map.remove()`) en la limpieza; el modal se cierra también al ocultarse la página con `<Activity>`. El evento
  `close` del `<dialog>` se ignora si el modal ya está abierto otra vez (llega en una tarea aparte y cerraría un
  mapa reabierto enseguida). Los marcadores son `L.divIcon` con SVG propio y el nombre con `textContent`. El
  origen es `location` del store **solo si `source === 'gps'`**. La ruta (`getRoute`) se pide al OSRM público de
  `routing.openstreetmap.de` con 8 s de límite y caché de módulo por puntos + modo (un fallo no se guarda); sin
  respuesta, línea recta punteada. **Es una excepción a "la ubicación no sale del dispositivo"**: las
  coordenadas viajan a ese servicio solo al abrir un mapa con ubicación de GPS, y el modal lo avisa. El link a
  Google Maps (`googleMapsUrl`) nunca lleva `origin`. Sin conexión (`navigator.onLine`) o si no carga Leaflet, el
  modal queda sin mapa
- **Dirección y punto de un comercio nuevo** ([SPEC 35](../specs/35-direccion-y-punto-del-comercio.md)) —
  `searchAddresses` consulta Georef con el texto y los ids de los **15 departamentos** de centro más cercano a la
  referencia (el punto del GPS o marcado en el formulario; si no, la ubicación de la app): **nunca lleva coordenadas**,
  la distancia se calcula acá. Sin referencia, sin resultados cerca o sin los departamentos (se piden una vez por sesión,
  2 s de espera), todo el país; con coma, `localidad` y después `departamento` ("CABA": Georef no encuentra el nombre
  completo); una altura que no existe vuelve a buscar sin ella (`unknownNumber`). Georef devuelve **una fila por
  cuadra** y sin orden: se piden hasta 1.000 y `parseGeoref` las junta por calle, altura y localidad. 5 s para toda la
  búsqueda; caché por texto y zona. Con una calle elegida se busca solo su altura, en su localidad. El formulario es un
  borrador (`StoreDraft`) con funciones puras: el punto de una sugerencia se descarta al escribir en Dirección (vuelve el
  del GPS si no se había quitado), el marcado no. `reverseAddress` (Nominatim, 8 s, la nueva cancela la anterior) se
  llama **solo** con **Completar la dirección** o al confirmar en el mapa un punto movido (más de 3 m), y los dos lugares
  lo avisan; si mientras tanto se escribe en Dirección o cambia el punto, la respuesta se descarta. En el mapa el zoom se
  hace sobre el centro (`touchZoom: 'center'`…) para no correr el punto
- **Imágenes de productos** ([SPEC 17](../specs/17-imagenes-de-productos.md)) — el SEPA no trae imágenes: el script
  `sepa:images` guarda en `sepa_imagenes` la URL de la imagen de cada EAN (Open Food Facts primero, después el portal
  Precios Claros). La app **no guarda imágenes en el dispositivo**: las busca por EAN al mostrar, así que los
  productos creados antes también la tienen y vincular / quitar el vínculo la trae / la saca. La URL que se muestra
  sale de `productImageSrc(product, foto, imágenes.get(product.ean))`: la foto propia (spec 27), `product.image`
  (reservado, sin uso) y la del catálogo.
  `getSepaImages(eans)` lee `sepa_imagenes` (`url` no nula) de a 100 EAN con `.retry(false)`, con caché de módulo por
  EAN como `getSepaPrices` (también los "sin imagen"; un fallo no se guarda). Las pantallas usan `useSepaImages`:
  **una consulta por pantalla** (Buscar: una para los propios y otra en `SepaResults` para el catálogo; el historial
  solo pide las de la compra expandida). `ProductImage` es un `<img>` común (no `next/image`: el optimizador de
  Vercel tiene cuota) con `loading="lazy"`, `decoding="async"`, `referrerPolicy="no-referrer"`, `alt=""` y tamaño fijo;
  el marcador con la inicial (`initialOf`) está siempre debajo y la imagen se muestra al cargar: la fila no cambia de
  alto ni con imagen rota (`onError` la quita; un `src` nuevo olvida el fallo). Las imágenes se piden al sitio de
  origen: Open Food Facts o el portal ven la IP del dispositivo y la imagen pedida, sin `Referer`
- **Fotos propias** ([SPEC 27](../specs/27-fotos-propias.md)) — una foto opcional por producto propio, **privada**:
  "Solo la ves vos" (la supervisión y el compartir son de la spec 28). `compressPhoto` decodifica con
  `createImageBitmap(file, { imageOrientation: 'from-image' })`, dibuja en un canvas con fondo blanco y el lado mayor
  en 800 px como máximo (`fitWithin`) y exporta JPEG con calidad 0,82, 0,7, 0,6 y 0,5 hasta quedar en 200 KB (acepta
  hasta 300 KB; si no, repite a 600 px): volver a codificar descarta todo el EXIF. En los formularios la foto vive en
  memoria (`PhotoDraft`) hasta guardar: primero `savePhoto` (IndexedDB) y después el producto con `photo`; si
  IndexedDB falla, el producto se guarda sin foto y el aviso lo dice. **Cada foto nueva tiene un `id` nuevo**
  (`uniqueId()`): cambiarla crea otro archivo y `discardPhoto` borra el anterior del teléfono (y, si ya estaba en la
  cuenta, lo anota en `photo_deletes`). `Product.photo` viaja dentro del producto en `user_records`; los archivos
  van aparte: en cada vuelta de `syncNow`, después de los registros, `syncPhotos` sube las fotos sin subir que usa
  algún producto a `fotos-propias/<userId>/<id>.jpg`, borra del bucket las de `photo_deletes` y borra del teléfono
  las que ya no usa ningún producto (salvo las recién guardadas). Un error de Storage no cambia el estado de la
  sincronización: se reintenta en la vuelta siguiente. Otro teléfono de la cuenta baja la foto al mostrarla
  (`useProductPhotos`: URL firmada de 60 s, solo con sesión; un fallo no se guarda y se reintenta en cada cambio de
  estado de la sincronización). Cerrar sesión u otro usuario vacían IndexedDB; una cuenta borrada desde otro
  dispositivo deja las fotos sin subir; **Borrar mi cuenta** borra antes los archivos de la carpeta del usuario y,
  si eso falla, no borra la cuenta
- **Grupos y precios compartidos** ([SPEC 22](../specs/22-grupos-y-precios-compartidos.md)) — con cuenta, **un grupo
  a la vez** de hasta 20 integrantes (`group_members.user_id` único). Tablas `groups` y `group_members` con RLS y
  **sin permisos directos**: todo pasa por funciones `security definer` (`search_path = ''`) que validan con
  `auth.uid()` y levantan un código (`invalid_code`, `group_full`, `already_in_group`, `not_in_group`, `not_admin`,
  `invalid_name`) que la app traduce con `groupErrorMessage` (supabase-js lo deja en `error.message`). Quien crea el
  grupo lo administra; al salir (o borrar la cuenta) el trigger pasa el rol al integrante más antiguo, y el grupo
  vacío se borra. Invitación: link permanente `/grupo/unirse?c=<código>` (12 caracteres url-safe), regenerable por
  quien administra; `group_preview` (también sin sesión) da solo nombre y cantidad. `join_group(código, apodo,
  p_leave)` con `p_leave` sale del grupo actual en la misma transacción ("Salir y unirme"; si el nuevo está completo
  no sale de ninguno). Los integrantes se ven por **apodo**, nunca por mail. **Los precios no se copian**:
  `group_prices(eans)` lee a pedido en `user_records` los de los **demás** integrantes con `share_prices`, de
  productos con ese EAN, de los últimos 60 días (fechas ISO comparadas como texto), hasta 20 EAN por llamada, con
  índices parciales por `(user_id, data->>'ean')` y `(user_id, data->>'productId')`. En la app,
  `getGroupPrices` (de a 20 EAN) guarda la promesa por EAN **5 minutos** (también los "sin precios"; un fallo no
  se guarda); `clearGroupPrices` la vacía y sube una versión que escuchan los hooks, al crear, unirse, salir, sacar
  a alguien, cambiar **Compartir mis precios** y en `forgetAccount` (cerrar sesión, otra cuenta, cuenta borrada).
  `useGroupPrices(eans)` solo consulta con sesión y devuelve por EAN `latestGroupPrices` (el último de cada
  integrante en cada comercio, por precio y después el más nuevo); `groupPriceFromRow` arma el comercio desde
  `storeRef` o `store` + `barrio` y descarta los que no tienen comercio. Buscar y el lector piden los precios del
  grupo solo con ubicación (se muestran solo dentro del radio, `groupPricesNear`); el detalle, siempre.
  El login desde la invitación vuelve a esa página (`signInWithGoogle(redirectTo)` / `sendEmailCode(…, redirectTo)`,
  solo rutas propias; las Redirect URLs de Auth ya cubren `/**`)
- **Validación de precios del grupo** ([SPEC 23](../specs/23-validacion-de-precios.md)) — cualquier integrante salvo el
  autor vota un precio que el grupo ve: **Está bien** (`ok`) o **No coincide** (`no`, con "¿Cuánto viste?" opcional),
  uno por integrante y precio. Tabla `price_votes` (clave `owner_id, price_id, voter_id`) con RLS y sin permisos
  directos: `vote_price` controla que el autor sea otro integrante del mismo grupo con `share_prices` y que el precio
  sea visible (no borrado, producto con EAN, con comercio, 60 días; si no, `price_not_found`) y **toma el monto de
  `user_records`** (la app no lo manda). La app manda la **huella** (`fingerprint`, md5 de EAN, monto en centavos,
  fecha y comercio; la dan `group_prices` y `pending_validations`) del precio que mostró: si ya no es la misma,
  `price_changed`. El voto la guarda y las funciones solo devuelven los votos con la huella actual: si el autor cambia
  el vínculo, el comercio, la fecha o el monto, dejan de contar. Claves foráneas `(group_id, owner_id)` y
  `(group_id, voter_id)` a
  `group_members` en cascada: salir, ser sacado o borrar la cuenta borra los votos de esa persona y sobre sus precios.
  `group_prices` suma `price_id`, `product_name` y `votes` (jsonb, con el apodo, nunca el mail). **El estado se
  calcula en la app** (`priceValidation`): solo cuentan los votos cuyo monto votado es igual al actual (en centavos,
  `centsDiff`); *Validado* con 2 o más `ok` y más `ok` que `no`, *Dudoso* con 2 o más `no` y al menos tantos `no`
  como `ok` (el empate va a Dudoso). Los Dudosos se ven pero no llevan "Más barato" en `NearbyStores`, no entran en
  el "Desde $X" de `NearbyLine` (spec 38) ni en `cheapestNear` de "¿Cuánto sale acá?"; un más barato del grupo Validado suma ", validado". Cada voto llama a
  `refreshGroupPrices`: las pantallas vuelven a pedir y conservan lo anterior mientras tanto (`clearGroupPrices` lo
  descarta). "Por validar" sale de `pending_validations()` (14 días, hasta
  200) filtrado con `pendingValidations` (el último de cada integrante en cada comercio por producto, sin lo votado
  ni lo validado); la página conserva lo votado hasta la próxima visita (`visit` de `usePendingValidations`). El
  autor ve los votos en su historial con `my_price_votes(ids)`, contados contra el monto local
- **Cuenta de comercio, local y equipo** ([SPEC 44](../specs/44-cuenta-de-comercio-local-y-equipo.md)) — el
  comercio vive **en la base, no en el teléfono** (un equipo necesita una sola verdad): tablas `merchant_stores`,
  `merchant_members` y `merchant_store_changes`, con RLS y sin permisos directos; todo pasa por funciones
  `security definer` que validan con `auth.uid()` y lanzan el error ya en español (`raise exception`, código P0001).
  `merchantCall` (`lib/merchant.ts`) lo devuelve tal cual (`merchantErrorMessage`); cualquier otro error es "No se
  pudo guardar. Revisá la conexión." No hay cola sin conexión: cada acción espera la respuesta.
  - **Un comercio a la vez** por usuario (`merchant_members.user_id` único), como dueño o empleado; hasta 10
    integrantes. Estados: `solicitado` → `activo` / `rechazado`; `activo` ⇄ `suspendido`; `baja` (lógica: se
    conservan datos y equipo) y, desde ahí, reactivar o baja definitiva (borra). Rechazado: el dueño corrige y
    **Enviar de nuevo**. Solo con el comercio activo hay link de invitación y se suma o saca gente; en suspendido o
    baja los empleados se conservan sin acceso.
  - **Datos privados**: `my_merchant_store` da teléfono, CUIT y código de invitación solo al dueño (el código, solo
    en activo); el equipo ve apodos, nunca mails. Las funciones `merchant_check_data` y `merchant_valid_cuit`
    repiten en la base las validaciones de `validateMerchantForm` (teléfono 8–15 dígitos, CUIT con dígito
    verificador, punto dentro de Argentina).
  - **Invitación**: link permanente `/comercio/unirse?c=<código>` (reusa `group_new_invite_code`), regenerable;
    sacar a alguien también lo cambia. `merchant_invite_preview` (también sin sesión) da nombre, rubro, barrio y
    cantidad. `JoinMerchant` decide "ya sos parte de este comercio" comparando nombre, rubro y barrio (la vista previa
    no trae el id; la base lo verifica igual).
  - **Cambios del dueño**: edita libremente; con el comercio activo o suspendido, el trigger
    `merchant_stores_log_change` guarda antes y después en `merchant_store_changes`, que el admin marca **Revisado**.
    En revisión no se registran: por eso **Aprobar** manda la `version` de los datos que vio el admin
    (`merchant_data_version`, un md5) y la base rechaza la aprobación si cambiaron; `/admin` recarga y muestra los
    nuevos.
  - **Borrar la cuenta del dueño**: la cascada borra su fila de `merchant_members` y el trigger
    `merchant_members_after_delete` borra una solicitud o pasa el comercio a `baja` sin dueño; el admin asigna otro
    con `admin_assign_merchant_owner` (un integrante o un mail con cuenta).
  - **Rol admin**: `app_metadata.role = 'admin'`, puesto por SQL (ver `supabase/CLAUDE.md`). `is_admin()` lo lee del
    JWT; en la app, `isAdminUser` (`lib/merchant-admin.ts`) lo pone en `AccountUser.admin` (`useAuth`), que solo
    decide qué se muestra: la base rechaza a quien no lo tiene.
  - **UI**: `MerchantProvider` (`comercio/MerchantContext.tsx`) tiene la sesión y el comercio para Inicio, Local y
    Equipo, y vuelve a pedirlo al mostrarse cada página (`useRefreshOnShow`, como mucho cada 2 s); `MerchantGate`
    resuelve sin Supabase, sin sesión, error y sin comercio. En `/cuenta`, `useMyMerchantStore` lo pide aparte.
- **Filtro automático de fotos y textos** ([SPEC 45](../specs/45-filtro-automatico-de-fotos-y-textos.md)) — lo que
  publica un comercio pasa por la **Edge Function `filtro`** (Deno, `supabase/functions/filtro/`), el primer código de
  servidor con secretos: identifica al usuario con su JWT y usa la clave de servicio para las tablas y Storage.
  - **Dos capas**: OpenAI `omni-moderation-latest` (gratis; si marca, rechaza y no se llama a la segunda) y Claude
    Haiku 5.5 con salida estructurada (`veredicto`, `motivo`, `detalle`), que mira si la foto es el producto del
    contexto, si hay personas, texto ofensivo, memes o capturas, y si se ve bien. La combinación es pura y con tests
    (`supabase/functions/_shared/filtro-reglas.ts`, que Vitest incluye): alguna capa rechaza → **rechazada**; alguna
    falló (error, sin clave o más de 20 s) → **pendiente**; Claude dice dudosa → **dudosa**; si no → **aprobada**. Los
    textos: `rechazado`, `sin_revisar` o `aprobado`.
  - **Fotos**: llegan comprimidas con `compressPhoto` (spec 27). `filtro_reserve_photo` revisa el permiso y el límite
    de 50 por día (desde las 0 h de Argentina, `argentinaDayStart`) y crea la fila `pendiente` en un solo paso, con la
    fila del integrante bloqueada: pedidos simultáneos no pasan el límite, y la fila cuenta aunque el filtro no
    responda. La aprobada va al bucket público `fotos-comercios`, la dudosa o pendiente al privado
    `fotos-comercios-pendientes` y la rechazada no se guarda. El resultado del filtro solo se guarda si la foto sigue
    `pendiente`: si el dueño decidió mientras el filtro revisaba, manda su decisión y el archivo subido se borra.
    `/filtro/decidir`: el dueño aprueba (copia al público; si otro decidió antes, lo copiado se borra), rechaza o
    retira; el admin de El Changuito solo retira. Retirar borra el archivo antes de cambiar el estado: si el borrado
    falla, la foto sigue publicada y se puede retirar de nuevo.
  - **Quién sube**: un integrante de un comercio activo con `can_upload_photos`. El trigger
    `merchant_photos_after_decision` cuenta los rechazos seguidos del autor (una aprobada vuelve a cero); con 3, el
    empleado pierde el permiso y el dueño se lo devuelve en Equipo. El dueño no se suspende solo: `/admin` lo marca.
    Un empleado con rechazos o sin permiso que sale del comercio (o al que sacan) deja su estado en
    `merchant_photo_strikes` y lo recupera si vuelve: salir y volver con el link no levanta la suspensión. Las
    decisiones sobre sus fotos que llegan después de que salió también se cuentan ahí (con 3, vuelve suspendido).
  - **Nombre del comercio**: `MerchantStoreForm` llama a `/filtro/texto` antes de guardar (solo si el nombre cambió;
    reusa un veredicto de hace menos de 10 minutos). La función reserva la revisión en `moderation_texts`
    (`filtro_reserve_text`: hasta 30 por hora, `revisando`) y le pone el veredicto, y `request_merchant_store` /
    `update_merchant_store` exigen esa fila (mismo usuario y texto, últimos 15 minutos, `aprobado` o `sin_revisar`):
    llamar a la base sin pasar por el filtro falla. Un rechazo en esos 15 minutos manda aunque haya otra revisión
    después: reintentar no hace pasar un nombre rechazado. El nombre se normaliza igual en los tres lugares
    (`normalizeStoreName`, `normalizeText`, `merchant_normalize_name`). `sin_revisar` deja guardar y marca
    `name_check` para el admin.
  - **App**: `lib/filtro.ts` (tipos, textos de motivos y estados, `filterPhoto` / `filterText` / `decidePhoto` con
    `supabase.functions.invoke`; los errores de la función llegan en español, sin respuesta "Revisá la conexión"), las
    URLs firmadas de las pendientes (`pendingPhotoUrls`, solo el dueño por la política de Storage) y públicas de las
    aprobadas. `MerchantPhotoCard` muestra una foto en Fotos de `/comercio` y en `/admin`.
  - **Suspender Claude** es borrar el secreto `ANTHROPIC_API_KEY`: todo sigue funcionando con las fotos pendientes
    para el dueño y los nombres `sin_revisar` (ver `supabase/CLAUDE.md`).
  - **Instalación aparte**: `/comercio/manifest.json` (`buildMerchantManifest` en `lib/app-env.ts`) con `id`,
    `scope` y `start_url` `/comercio`, así Changuito Comercios se instala como otra app; íconos con los colores
    invertidos (y la cinta DEV/LOCAL en tinta) y `apple-icon` propio (`components/AppleIconImage.tsx`, compartido).
- **Compartir el carrito** ([SPEC 31](../specs/31-compartir-carrito-por-whatsapp.md)) — una **copia del momento** que
  viaja entera en el link, después del `#` de `/cart/compartido` (no llega a ningún servidor: sin base, sin cuenta y
  sin vencimiento). `sharedFromItems` deja producto, cantidad, precio (un ítem en $0, sin precio) y comercio: un
  producto con EAN y precio de referencia viaja solo con el EAN, los demás también con el nombre; un comercio con
  `sepaId`, solo nombre y `sepaId`; uno a mano, nombre, barrio y dirección, **nunca las coordenadas**. Formato versión
  1: registros separados por `.` y campos por `-`, números en base 36 y textos en base 62 (solo letras, dígitos, `.`
  y `-`); el último registro lleva la cantidad de productos, para detectar un link cortado. `decodeSharedCart` valida
  todo (1 a 100 productos, textos de hasta 200 caracteres, `toGtin13`…): un dato inválido invalida el link. El mensaje
  (`shareMessage`) lista hasta 40; el link lleva todos y es siempre el de producción. La página lee `location.hash` con
  `useSyncExternalStore`: `null` en el prerender y mientras la dirección todavía es la de otra página (al navegar
  cambia recién al mostrarse); al volver a mostrarse con `<Activity>` se suscribe y lee de nuevo. `loadSharedCart(load,
  merge)` agrega productos e ítems en un solo `set`
- **Códigos de barras** — `ean` se guarda siempre como GTIN-13 (`toGtin13`) y es único entre los productos propios
  (`checkEan`). Marca y presentación se copian del catálogo al agregar o vincular y no se actualizan solas
- **Lector de códigos de barras** ([SPEC 11](../specs/11-lector-codigo-de-barras.md)) — `createDetector` usa el
  `BarcodeDetector` nativo si soporta EAN-13, EAN-8, UPC-A y UPC-E (Chrome en Android); si no, importa el ponyfill
  `barcode-detector/ponyfill` la primera vez que se abre el lector. Su `.wasm` se sirve desde el propio dominio
  (`/zxing_reader.wasm?v=<versión>`, configurado con `prepareZXingModule`), nunca desde el CDN por defecto: lo copia
  el `postinstall` desde `node_modules` y está en `.gitignore`. Se analiza un cuadro cada ~150 ms, nunca dos a la
  vez, y un código se acepta con 2 lecturas iguales seguidas que pasen `toGtin13` (`createConfirmer`). La cámara
  se apaga al detectar, al cerrar, al desmontar y al ocultarse la página con `<Activity>`; en ese último caso
  también se cierra el `<dialog>` (un modal oculto dejaría inerte la página a la que se navegó). `BarcodeScanner`
  se renderiza en `document.body` con un portal, porque los botones del lector están dentro de `<form>`, y el envío del
  ingreso manual hace `stopPropagation` (los eventos de React atraviesan el portal). La cámara exige **HTTPS**
  (o `localhost`): sin él no existe `getUserMedia` y no se muestra el botón del lector
- **IDs** — `newId()` (`Date.now().toString()`) y `uniqueId()` (con sufijo aleatorio) de `src/lib/ids.ts` (sin UUID).
  El lint (`react-hooks/purity`) no deja llamar a `Date.now()` directamente en el cuerpo de un componente.
- **Diálogos** — `alert()` / `confirm()` nativos del navegador (carrito y detalle); modal propio en el historial;
  `ConfirmDialog` (`<dialog>`) en `/cuenta`, `/grupo`, al eliminar un producto y en la página del comercio, y (spec 43)
  al borrar un precio y al eliminar una compra: la app no tiene **Deshacer**;
  `EditProductDialog` y `EditPriceDialog` (spec 42) en Mis aportes, la página del comercio y el detalle;
  `<dialog>` nativo con `showModal()` en el detalle (`SepaLinkDialog`: cierra con Escape y devuelve el foco), en el
  carrito (`CartStoreDialog`, se cierra también al ocultarse la página con `<Activity>`; ignora el `close` del mapa que
  se abre encima, que React propaga) y en el lector de códigos
  de barras (`BarcodeScanner`, a pantalla completa).

## Modelos de Datos (`src/lib/models.ts`)

Los del comercio (spec 44) no están en `models.ts` ni en el store: `MerchantStoreData`, `MyMerchantStore` y
`MerchantMember` en `src/lib/merchant.ts`, y `AdminStore` / `AdminChange` en `src/lib/merchant-admin.ts`. Los del
filtro (spec 45), `MerchantPhoto`, `PhotoStatus`, `RejectReason` y `TextVerdict`, en `src/lib/filtro.ts`.

```typescript
interface Product {
  id: string;
  name: string;
  category?: string;  // opcional (spec 18): los creados desde el catálogo no tienen; vacía no se guarda
  image?: string;     // reservado (spec 17); no se usa para la foto propia; la imagen del catálogo no se guarda
  ean?: string;       // GTIN-13 (toGtin13); único entre los productos propios
  brand?: string;
  size?: number;      // presentación: 500
  sizeUnit?: Unit;    // va junto con size: los dos o ninguno
  photo?: ProductPhoto;  // foto propia (spec 27): el archivo está en IndexedDB y, con cuenta, en el bucket privado
  origin?: ProductOrigin;  // 'sepa' | 'manual' (spec 36); opcional solo para los guardados antes de la migración
  favoriteAt?: string;     // spec 37: ISO, cuándo se marcó como favorito; sin el campo, no es favorito
}

interface ProductPhoto {
  id: string;        // uniqueId(); cambia con cada foto nueva
  takenAt: string;   // ISO, al elegirla
}

interface Price {
  id: string;
  productId: string;
  amount: number;
  date: Date;        // string ISO cuando viene de localStorage
  barrio: string;    // NO_BARRIO ("Sin especificar") si no se conoce
  store?: string;    // nombre del comercio; con storeRef, igual a storeRef.name
  storeRef?: StoreRef;  // spec 26: comercio completo (sucursal SEPA o a mano, con coordenadas si se usó el GPS);
                        // priceStoreRef lo usa primero. store y barrio se siguen escribiendo para lo que ya los lee
}

interface StoreRef {   // comercio de un ítem del carrito o de un precio; viaja dentro, sin catálogo
  name: string;
  barrio?: string;
  address?: string;
  sepaId?: string;     // id de sepa_sucursales si viene del SEPA (spec 15)
  chain?: string;      // nombre de la cadena si viene del SEPA (spec 03); las compras de antes no lo tienen
  lat?: number;
  lng?: number;
}

interface CartItem {
  id: string;
  productId: string;
  productName: string;
  price: number;
  quantity: number;
  subtotal: number;  // price * quantity, se recalcula en cada cambio
  store?: StoreRef;  // sin store → grupo "Sin comercio"
}

interface Purchase {
  id: string;
  date: string;      // ISO
  items: CartItem[];
  total: number;
  barrio?: string;   // solo si se conoce
  store?: string;    // una compra por comercio
  paymentMethod?: string;  // label ('Efectivo'); la versión Angular guardaba el id ('efectivo'): leer con paymentLabel
}

interface Visit {      // spec 41: la visita en curso a un comercio; solo en el teléfono
  store: StoreRef;     // completo (sucursal SEPA o a mano, con coordenadas si tiene)
  startedAt: string;   // ISO; vence a las 12 h
  priceIds: string[];  // precios guardados en la visita, del primero al último
}
```

Tipos de la calculadora (no se relacionan con `Product` ni `Price`):

```typescript
type Magnitude = 'peso' | 'volumen' | 'unidades';
type Unit = 'g' | 'kg' | 'ml' | 'l' | 'u';
type PromoType = 'ninguna' | 'nxm' | 'enesima' | 'descuento';

interface Promo {          // plano: los campos que no usa el tipo quedan en null
  type: PromoType;
  take: number | null;     // NxM: unidades que se llevan
  pay: number | null;      // NxM: unidades que se pagan
  nth: number | null;      // N-ésima: unidad con descuento
  percent: number | null;  // N-ésima y descuento directo: % de descuento
}

interface Presentation {
  id: string;
  label: string;           // vacío → "Presentación N"
  price: number | null;
  quantity: number | null;
  unit: Unit;
  promo: Promo;
}

interface CalculatorState {
  magnitude: Magnitude;
  presentations: Presentation[];  // entre 2 y 6
}
```
