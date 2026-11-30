# El Changuito — Next.js 16

Estado actual del proyecto: propósito, arquitectura, funcionalidades, puesta en marcha y despliegue.
Roadmap, features futuros e ideas viven en [`docs/`](docs/README.md).

@AGENTS.md

> Next.js 16 cambió APIs y convenciones (Cache Components, Partial Prefetching, `instant`). Antes de usar una API
> de Next, leer la guía correspondiente en `node_modules/next/dist/docs/`.

## Propósito del Proyecto

**El Changuito** es una PWA para que los vecinos registren y consulten precios de productos en distintos
comercios/barrios, armen un carrito de compras comparando contra precios anteriores y lleven un historial de compras.

- UI completamente en **español** (números y fechas en `es-AR`: `1.234,56`, `28/10/2026 16:05`; moneda `$`)
- Fase actual: **Fase 1 — Frontend Next.js con localStorage**, publicado en Vercel, y comienzo de la **Fase 2**:
  cuenta optativa (Google o código por mail) que sincroniza los datos propios con Supabase
  ([SPEC 21](specs/21-cuenta-y-sincronizacion.md)); sin cuenta, todo queda en el teléfono. Aparte, una base
  Supabase de solo lectura con los precios de Precios Claros (SEPA), actualizada a diario por una tarea programada
  de Windows en una PC con IP argentina (el portal bloquea a GitHub Actions desde el 17/11/2026)
  ([SPEC 08](specs/08-base-sepa-supabase.md), [SPEC 09](specs/09-actualizacion-diaria-sepa.md)). La app consulta
  su catálogo de productos para cargar y vincular productos por código de barras
  ([SPEC 10](specs/10-productos-con-codigo-de-barras.md)) y sus precios por cadena como referencia
  ([SPEC 12](specs/12-precio-de-referencia-sepa.md)), y sus sucursales para mostrar el precio en los comercios
  cercanos ([SPEC 15](specs/15-precios-y-comercios-cercanos.md)); los datos propios siguen en localStorage. El mapa
  de un comercio con la ruta para llegar usa OpenStreetMap ([SPEC 16](specs/16-mapa-y-como-llegar.md)); las direcciones
  de un comercio nuevo se sugieren con Georef (datos.gob.ar) y su punto se marca en el mapa
  ([SPEC 35](specs/35-direccion-y-punto-del-comercio.md)). Las imágenes
  de los productos con código de barras salen de Open Food Facts y del portal Precios Claros, resueltas por un script
  semanal ([SPEC 17](specs/17-imagenes-de-productos.md)); cada producto propio puede llevar una foto propia, privada,
  en el teléfono y con cuenta en un bucket privado ([SPEC 27](specs/27-fotos-propias.md)). Con cuenta, un grupo
  de hasta 20 personas comparte sus precios de productos con código de barras
  ([SPEC 22](specs/22-grupos-y-precios-compartidos.md)) y los valida con "Está bien" / "No coincide"
  ([SPEC 23](specs/23-validacion-de-precios.md))
- Objetivo: lista de precios personal/familiar para comparar compras entre fechas y analizar la suba de precios y el gasto
- Roadmap: Fase 2 (Supabase: Postgres + Auth + Realtime), Fase 3 (React Native móvil), Fase 4 (microservicios) — detalle en [`docs/roadmap.md`](docs/roadmap.md)
- Hasta la [SPEC 06](specs/06-migracion-nextjs-vercel.md) la app era Angular 19; las specs 01–02 describen esa versión
- Se llamaba **PrecioLocal** hasta la [SPEC 07](specs/07-nombre-el-changuito.md)

---

## Stack Tecnológico

| Tecnología | Versión | Rol |
|---|---|---|
| Next.js | 16.4 | Framework (App Router, Turbopack, `cacheComponents` + `partialPrefetching`) |
| React | 19.3 | UI |
| TypeScript | ^5 | Lenguaje (strict + `noImplicitReturns`, `noFallthroughCasesInSwitch`, `noImplicitOverride`) |
| Tailwind CSS | ^4 | Estilos (utility-first, mobile-first; loader `@tailwindcss/turbopack`, sin `tailwind.config.js`) |
| Zustand | ^5 | Estado global |
| @supabase/supabase-js | ^2.119 | Catálogo SEPA desde el navegador (clave publishable) y, con cuenta, auth, sincronización de `user_records` (spec 21) y fotos propias en Storage (spec 27) |
| barcode-detector | ^3.2 | Ponyfill de `BarcodeDetector` (ZXing en WebAssembly) para el lector de códigos de barras |
| leaflet | ^1.9 | Mapa del comercio con teselas de OpenStreetMap; se carga con `import()` al abrir el primer mapa |
| lucide-react | ^1.73 | Íconos SVG (solo entran al bundle los que se usan); no se usan emojis como ícono |
| Vitest | ^5 | Tests de la lógica pura |
| ESLint | ^9 | Lint (`eslint-config-next`: core-web-vitals + typescript + reglas del React Compiler) |
| Node.js | ≥ 24 | Runtime (local, CI y Vercel); los scripts del ETL corren como `.ts` sin compilar |
| Supabase | CLI ^2 | Postgres de la base SEPA: migraciones en `supabase/migrations/`, carga con `pg` |

---

## Estructura del Proyecto

```
.github/workflows/ci.yml        # lint + test + build en cada push a main/dev y en cada PR
.github/workflows/sepa.yml      # ETL del SEPA: 15:30 y 21:30 hora argentina y a mano (opción force); desactivado
                                #   desde el 21/11/2026 (403 del portal), ver Build y Despliegue
.github/workflows/sepa-images.yml # Imágenes de productos: domingos 06:00 hora argentina y a mano
docs/                           # Roadmap, features futuros (features/NN-*.md) e ideas
specs/                          # Specs NN-*.md (una por cambio)
.mcp.json                       # MCP de Supabase del proyecto (sin secretos)
.env.example                    # Variables de entorno; las reales van en .env.local (ignorado)
scripts/copy-zxing-wasm.ts      # postinstall: copia el .wasm de ZXing a public/ (no se versiona)
scripts/sepa/                   # ETL del SEPA (Node + TypeScript sin compilar), con sus *.test.ts
├── etl.ts                      # Punto de entrada: --file, --dry-run, --force; chequeo previo, descarga con reintentos,
│                               #   estadísticas, regla de 3 días, código de salida
├── read-zip.ts                 # Lectura en streaming del ZIP externo, los ZIP internos y los CSV
├── clean.ts                    # Limpieza pura de campos (EAN, precios, presentación, pie de archivo, sucursales)
├── aggregate.ts                # Agregación por EAN × bandera (mínimo, mediana, máximo, sucursales) y por sucursal
├── load.ts                     # Carga en una transacción con pg, bloqueo de sesión y registro en sepa_cargas
├── summary.ts                  # Resumen Markdown de la ejecución para el job summary de GitHub
├── images.ts                   # npm run sepa:images: imágenes por EAN de Open Food Facts y del portal → sepa_imagenes
├── run-local.ps1               # Corre sepa:etl o sepa:images, guarda el log en %LOCALAPPDATA%\el-changuito\logs
│                               #   y manda el mail con el resultado
├── install-tasks.ps1           # Registra las tareas programadas de Windows (ETL diario, imágenes los domingos)
└── set-mail.ps1                # Configura el SMTP de los avisos (Gmail por defecto); contraseña cifrada con DPAPI
supabase/
├── config.toml                 # Proyecto de la CLI (supabase init)
├── migrations/                 # SQL versionado: 20261031000000_sepa.sql, 20261116000000_sepa_sucursales.sql,
│                               #   20261117000000_sepa_imagenes.sql, 20261118000000_user_records.sql,
│                               #   20261122000000_fotos_propias.sql (bucket privado, spec 27),
│                               #   20261123000000_grupos.sql y 20261123000001_grupos_trigger_privado.sql (spec 22),
│                               #   20261123000003_validacion.sql (votos, spec 23),
│                               #   20261124000000_validacion_endurecer.sql (huella del precio votado, spec 23)
└── prod-ca-2021.crt            # Certificado público de Supabase para la conexión SSL
public/
├── icon.svg                    # Ícono de la app y favicon (changuito amarillo sobre berenjena)
├── icon-maskable.svg           # El mismo dibujo en el 60 % central, con el fondo a sangre (purpose maskable)
├── icon-dev.svg, icon-local.svg # Los de DEV y LOCAL (spec 32): colores invertidos y cinta con el texto en trazos
└── icon-dev-maskable.svg, icon-local-maskable.svg # Los mismos para el recorte redondo
src/
├── app/                        # App Router: cada carpeta = ruta, page.tsx = página
│   ├── layout.tsx              # Header (Logo, AppName, WhatsAppButton, CartSummary), NavBar,
│   │                           #   <StoreHydrator>{children}, footer (desde md); fuentes de next/font, metadata
│   │                           #   (con Open Graph) y viewport
│   ├── apple-icon.tsx          # apple-touch-icon: PNG de 180 × 180 del entorno (ImageResponse, en el build; spec 32)
│   ├── manifest.json/route.ts  # Manifest de la PWA según el entorno, estático (spec 32)
│   ├── opengraph-image.tsx     # Imagen de la vista previa del link (1200 × 630, ImageResponse, en el build; spec 30)
│   ├── globals.css             # Tailwind v4 + @theme (primary, accent, gray, fuentes) + @layer components
│   ├── page.tsx                # Buscar
│   ├── upload/                 # page.tsx (Suspense) + UploadForm.tsx (useSearchParams): tabs cargar precio /
│   │                           #   agregar producto; ?tab=producto&ean=… abre agregar producto completado;
│   │                           #   PriceForm.tsx: pestaña Cargar precio (spec 26) y ?tab=precio&ean=…&monto=…
│   ├── product/[id]/           # page.tsx (Suspense) + ProductDetail.tsx (useParams); vincular con el catálogo
│   ├── cart/page.tsx           # Carrito y checkout con medio de pago
│   │                           #   compartido/ (spec 31): page.tsx (vista previa, lee location.hash) + LoadDialog.tsx
│   │                           #   (Combinar / Reemplazar) + InstalledAppNotice.tsx (Copiar link en el iPhone)
│   ├── purchases/page.tsx      # Historial de compras, Repetir compra, tarjeta del gasto del mes (link a /gastos)
│   ├── gastos/page.tsx         # Panel de gasto mensual: selector de mes, resumen, gráfico y desgloses
│   ├── calculadora/page.tsx    # Calculadora de precio unitario
│   ├── favoritos/page.tsx      # Favoritos (spec 39): filtro y ProductCard de cada favorito; desmarcar la saca sin aviso
│   ├── cuenta/                 # page.tsx (sesión, estado de la sincronización, sección Grupo y Por validar (N), fila Mis
│   │                           #   aportes, cerrar sesión, borrar la cuenta) + SignInForm.tsx (Google o mail → código de 6 dígitos; redirectTo, title)
│   ├── grupo/                  # page.tsx (estados: sin Supabase, sin sesión, cargando, error) + CreateGroup.tsx
│   │                           #   (sin grupo) + GroupView.tsx (nombre, Por validar (N), invitar, integrantes, apodo,
│   │                           #   Compartir mis precios, salir); unirse/: page.tsx (Suspense) + JoinGroup.tsx
│   │                           #   (useSearchParams); validar/page.tsx: Por validar (spec 23)
│   ├── mis-aportes/            # Mis aportes (spec 40): page.tsx (pestañas con contador, aviso de flash, modales de editar
│   │                           #   producto y precio: spec 42) + StoresTab.tsx, ProductsTab.tsx (Editar en los cargados a
│   │                           #   mano), PricesTab.tsx (Editar y Borrar) y ui.tsx (BackLink, FilterField, OriginPill,
│   │                           #   EmptyList, ShowMore, ROW_ICON_BUTTON, ROW_DELETE_BUTTON); comercio/: page.tsx (Suspense)
│   │                           #   + StorePage.tsx (useSearchParams: ?k=<storeKey>; encabezado, Editar, Mapa, Eliminar,
│   │                           #   productos desplegables con Editar y Borrar en cada precio y Editar producto; el aviso y
│   │                           #   borrar precios viven en la página) + EditStoreDialog.tsx (OtherStoreForm con initial,
│   │                           #   juntar, aviso del grupo)
│   ├── cargar-en/              # Cargar en un comercio (spec 41): page.tsx (Suspense) + LoadVisit.tsx (useSearchParams:
│   │                           #   ?ean=&monto=; sin visita, PriceStorePicker; con visita, VisitBar fija, producto, contexto
│   │                           #   del precio, Precio y Guardar, avisos) + VisitList.tsx (Cargados ahora: Editar en línea
│   │                           #   y Borrar con confirmación)
│   ├── privacidad/page.tsx     # Qué se guarda, dónde y cómo borrarlo (Server Component)
│   └── not-found.tsx           # Redirige a /
├── assets/                     # Rubik-SemiBold.ttf (OFL, Rubik-OFL.txt) para opengraph-image: el build no la descarga
├── components/
│   ├── AppName.tsx             # "El Changuito" en el header; con carrito y menos de 430 px, sr-only (spec 30)
│   ├── EnvBadge.tsx            # Etiqueta DEV / LOCAL del header; nada en producción (spec 32)
│   ├── WhatsAppButton.tsx      # Link de WhatsApp para compartir la app (spec 30)
│   ├── WhatsAppIcon.tsx        # Logo de WhatsApp en SVG propio (currentColor)
│   ├── ShareCartLink.tsx       # "Compartir por WhatsApp" de un carrito, un comercio o una compra (spec 31): botón o
│   │                           #   ícono; con más de 100 productos, el texto del tope
│   ├── PasteCartDialog.tsx     # "Cargar un carrito compartido": link y <dialog> para pegar el mensaje o el link
│   ├── useSharedCart.ts        # Hook de la vista previa: catálogo de los EAN no propios (con retry), sucursales y
│   │                           #   referencias; nombre y comercio de cada ítem y resolve() para cargar
│   ├── NavBar.tsx              # Barra inferior en el celular, arriba desde md; activo con usePathname (y las rutas
│   │                           #   de `match`: Historial en /gastos); NavLinks sin activo como fallback
│   ├── CartBadge.tsx           # Contador del carrito sobre el ícono de su pestaña
│   ├── CartSummary.tsx         # Total del carrito en el header, link a /cart
│   ├── Logo.tsx                # Changuito de la marca en SVG (el mismo de icon.svg)
│   ├── StoreHydrator.tsx       # Carga localStorage en el cliente antes de mostrar las páginas
│   ├── SyncManager.tsx         # Arranca/para la sincronización según la sesión; online y visibilitychange
│   ├── useAuth.ts              # Hook: sesión de Supabase (off / loading / out / in)
│   ├── useNow.ts               # Reloj compartido cada 30 s (0 en el prerender) para "hace N min"
│   ├── AccountButton.tsx       # Ícono de cuenta del header (inicial con sesión; punto ámbar si falla hace > 1 h)
│   ├── ConfirmDialog.tsx       # <dialog> de confirmación (cerrar sesión con pendientes, borrar la cuenta, eliminar)
│   ├── DeleteProduct.tsx       # "Eliminar producto" al pie del detalle (spec 33) y del modal Editar producto (spec 42:
│   │                           #   onDeleted se queda en la página, inDialog): botón, motivo y confirmación
│   ├── BottomNotice.tsx        # Aviso fijo abajo (specs 40, 42 y 43): useNotice() (3 s, uno a la vez; se quita
│   │                           #   al ocultarse la página) y BottomNotice. Sin Deshacer (spec 43)
│   ├── EditPriceDialog.tsx     # Modal "Editar precio" (spec 42): monto, día y comercio (PriceStorePicker), aviso de votos y
│   │                           #   Borrar; usePriceDelete (borrar con ConfirmDialog, spec 43: request y dialog),
│   │                           #   deletePriceMessage, focusHeadingIfLost y los aria-label de las filas
│   ├── EditProductDialog.tsx   # Modal "Editar producto" (spec 42): nombre, marca, presentación, categoría y foto propia
│   │                           #   (la que tiene, una nueva o ninguna) y Eliminar producto al pie
│   ├── FavoriteButton.tsx      # Estrella de favorito (spec 37): solo ícono, 44 px, aria-pressed
│   ├── ProductCard.tsx         # Tarjeta de un producto propio de Buscar y Favoritos (spec 39): recibe lo consultado
│   │                           #   por la pantalla (estadísticas, carrito, comercios cercanos, grupo, imagen) y las acciones
│   ├── NumberInput.tsx         # Input numérico sobre un valor del store (conserva el texto mientras se edita)
│   ├── PriceChart.tsx          # Gráfico de tendencia en SVG propio
│   ├── SpendingChart.tsx       # Gasto de 6 meses en barras de HTML; cada mes con compras es un botón que lo elige
│   ├── SpendingBreakdown.tsx   # Desglose del mes (por comercio o medio de pago): monto, % y barra horizontal
│   ├── SpendingVariation.tsx   # "X % más" (rojo) / "X % menos" (verde) / "Igual" (azul) / "—"
│   ├── useSepaSearch.ts        # Hook: consulta al catálogo con espera de 300 ms; estado idle/loading/done/error
│   ├── SepaResults.tsx         # Mensajes y lista de resultados del catálogo (cada fila la arma quien lo usa)
│   ├── SepaSearch.tsx          # Buscador "Buscar en Precios Claros" que devuelve el producto elegido
│   ├── SepaLinkDialog.tsx      # Modal <dialog> de "Vincular con Precios Claros" / "Cambiar vínculo"
│   ├── useSepaReferences.ts    # Hooks: precio de referencia de varios EAN en una sola consulta (getSepaPrices);
│   │                           #   useSepaReferenceLookup suma isLoading(ean) para esperar antes de agregar
│   ├── SepaPriceTable.tsx      # Lista de precios por cadena; ReferenceLine ("Promedio $X · más barato en…") y Chevron
│   ├── ReferencePrice.tsx      # Tarjeta "Precio de referencia" del detalle; colores de la comparación
│   ├── DuplicateProduct.tsx    # Aviso "Ya tenés este producto: <nombre>" con link a su detalle
│   ├── BarcodeScanner.tsx      # Lector de códigos de barras: <dialog> a pantalla completa con la cámara e ingreso manual
│   ├── ScanButton.tsx          # Botón que abre el lector; solo si el navegador puede pedir la cámara; variant 'big':
│   │                           #   "Leer código" a todo el ancho (spec 41)
│   ├── useStartVisit.tsx       # Hook: empezar una visita e ir a /cargar-en; con otra visita con precios, ConfirmDialog
│   │                           #   "Empezar acá" (spec 41)
│   ├── ScanOffer.tsx           # Oferta del lector en Buscar (spec 24): propio o del catálogo, comercios cercanos
│   │                           #   (resumen + 3), precios por cadena, "¿Cuánto sale acá?" y "Cargar precio acá"; ScanResult
│   ├── PriceStorePicker.tsx    # Bloque "Comercio" de Cargar precio: GPS (sucursales a menos de 200 m), comercios
│   │                           #   usados, "Otro comercio" / "Otro comercio acá"; elegido con "Cambiar"
│   ├── OtherStoreForm.tsx      # Formulario "Otro comercio" de Cargar precio y del carrito (spec 35): nombre, dirección,
│   │                           #   barrio y la fila del punto (Marcar en el mapa, Quitar, Completar la dirección); con
│   │                           #   `initial`, "Editar comercio" de Mis aportes (spec 40)
│   ├── AddressField.tsx        # Campo Dirección con sugerencias de Georef (combobox en el flujo, no flotante)
│   ├── useAddressSearch.ts     # Hook: sugerencias para lo escrito, con espera de 400 ms
│   ├── PointMapDialog.tsx      # Modal "Marcar el comercio": pin fijo en el centro y el mapa se mueve
│   ├── useLeafletMap.ts        # Hook: crea y destruye el mapa de Leaflet (BranchMap y PointMapDialog)
│   ├── PriceProductPicker.tsx  # Bloque "Producto" de Cargar precio: propios y del catálogo, lector y "Cargar … a mano"
│   │                           #   (spec 34); useEanLookup (resuelve un código leído o de la URL)
│   ├── ManualProductFields.tsx # Formulario del producto nuevo de Cargar precio (spec 34), con el aviso del código y
│   │                           #   "Usar este producto"
│   ├── useManualEan.ts         # Hook: el código de ese formulario (propio, en Precios Claros, fuera, falló)
│   ├── CategoryInput.tsx       # Campo Categoría con sugerencias propias y fijas (Cargar precio y Agregar producto)
│   ├── SizeInput.tsx           # Campo Presentación: número y unidad (los mismos dos formularios)
│   ├── PhotoField.tsx          # Campo "Foto (opcional)" (spec 27): botón, input file oculto, compresión, vista previa,
│   │                           #   Cambiar, Quitar, "Solo la ves vos."; usePhotoPicker y PhotoStatus (también el detalle)
│   ├── CatalogActions.tsx      # AddToCartButton ("Buscando precio…") y EditLink, de Buscar y de la oferta del lector
│   ├── CartStoreDialog.tsx     # Modal <dialog> "Cambiar comercio" de un ítem del carrito; sección "Cerca tuyo"
│   ├── CartCompareCard.tsx     # Tarjeta "¿Dónde conviene?" del carrito: la mejor opción y "Comparar N comercios"
│   ├── CartCompareDialog.tsx   # Modal con las opciones (sucursales o cadenas), medidor de cobertura, faltantes,
│   │                           #   "Pasar todo a este comercio" y Mapa; OptionSummary compartido con la tarjeta
│   ├── useBasketComparison.ts  # Hook: elige sucursales (useNearbyPrices) o cadenas (referencias) y ordena las opciones
│   ├── useNearby.ts            # Hooks: useSepaBranches (todas las sucursales), useNearBranches (las del radio) y
│   │                           #   useNearbyPrices (precio de varios EAN en los comercios cercanos, una consulta)
│   ├── LocationBar.tsx         # "Usar mi ubicación" / "Elegir localidad"; con ubicación, radio, Cambiar y Quitar
│   │                           #   y el link "N comercios cerca" que abre la lista
│   ├── NearbyBranchesDialog.tsx # Modal <dialog> con los comercios del radio por distancia; tocar uno abre su mapa
│   ├── NearbyStores.tsx        # Lista de comercios con dirección, distancia, precio y botón; precios propios dentro
│   │                           #   del radio y sin punto mezclados (specs 26 y 38); NearbyLine ("Desde $X…", spec 38)
│   ├── NearbyStoresCard.tsx    # Tarjeta "Comercios cercanos" del detalle
│   ├── BranchMap.tsx           # Modal <dialog> con el mapa (Leaflet) de un comercio o del recorrido del carrito:
│   │                           #   marcadores, ruta a pie / en auto, "Usar mi ubicación" y "Abrir en Google Maps"
│   ├── useSepaImages.ts        # Hook: imágenes de varios EAN en una sola consulta (getSepaImages), acumuladas
│   ├── useMyGroup.ts           # Hook: el grupo propio (my_group) con retry y refresh (spec 22)
│   ├── useGroupPrices.ts       # Hook: precios del grupo de varios EAN (getGroupPrices), solo con sesión (spec 22)
│   ├── GroupPricesCard.tsx     # Tarjeta "Precios del grupo" del detalle (spec 22): insignia, resumen y votos (spec 23)
│   ├── ValidationBadge.tsx     # Insignia "Validado" (verde) / "Dudoso" (ámbar) de un precio del grupo (spec 23)
│   ├── PriceVoteButtons.tsx    # "Está bien" / "No coincide" (aria-pressed), "¿Cuánto viste?" y errores (spec 23)
│   ├── usePendingValidations.ts # Hook: pending_validations() y el filtro de pendientes; visita y retry (spec 23)
│   ├── useOwnPriceVotes.ts     # Hook: votos del grupo sobre los precios propios (my_price_votes, spec 23)
│   ├── useProductPhotos.ts     # Hook: object URL de la foto propia de cada producto (caché de módulo por id); baja
│   │                           #   las que faltan con sesión; forgetPhotoUrl
│   └── ProductImage.tsx        # Imagen del producto (40/48/64/160 px) o cuadro con la inicial si no hay o no carga
└── lib/                        # Sin dependencias de React salvo store.ts (zustand)
    ├── models.ts               # Interfaces: Product, Price, CartItem, Purchase + tipos de la calculadora
    ├── storage.ts              # Claves preciolocal_*, datos de ejemplo, loadFromStorage/saveToStorage/loadCalculator
    ├── store.ts                # useStore (estado + acciones) y consultas puras (getPriceStats, getCartTotal, ...)
    ├── unit-price.ts           # Funciones puras de la calculadora (precio unitario, promos, comparación)
    ├── price-form.ts           # Cargar precio (spec 26): PriceProductChoice, storesAtPoint, recentStores, otherStore,
    │                           #   resolvePriceProduct, priceAt, manualProductForm y manualOffer (spec 34); ownPricesNear
    │                           #   (precios propios en Comercios cercanos: near, unplaced y far, spec 38); editar un precio
    │                           #   (spec 42): priceDay, withDay (otro día a la misma hora, nunca futuro), priceStoreOrNull
    │                           #   y editedPrice
    ├── nearby-stores.ts        # Comercios cercanos (spec 38): compareNearbyRows (orden de la lista) y nearbySummary
    │                           #   ("Desde $X" entre Precios Claros, propios y del grupo dentro del radio, y N)
    ├── shelf-price.ts          # "¿Cuánto sale acá?" (spec 24): shelfComparison contra el más barato cercano (sin los
    │                           #   Dudosos del grupo) o la referencia, y contra el último precio propio; centsDiff
    ├── basket.ts               # ¿Dónde conviene el carrito?: basketLines, compareNearby, compareChains, savingsLine,
    │                           #   withoutEanLabel (spec 25)
    ├── format.ts               # formatMoney, formatNumber, formatPctChange, formatDate, formatDateTime, formatTime,
    │                           #   initialOf, ... (es-AR);
    │                           #   meses con nombres propios: formatMonth, monthName, shortMonth
    ├── payment-methods.ts      # PAYMENT_METHODS (sin íconos), NO_PAYMENT y paymentLabel (id o label → label)
    ├── spending.ts             # Gasto mensual desde Purchase: monthKey, availableMonths, monthSummary,
    │                           #   lastMonthsTotals, monthVariation, byStore (por cadena o comercio), byPayment
    ├── ids.ts                  # newId() / uniqueId() (los registros nuevos usan uniqueId: spec 21)
    ├── geo.ts                  # distanceKm (haversine) y formatDistance ("350 m", "1,2 km")
    ├── address.ts              # Direcciones (spec 35): parseAddressQuery, formatStreet, parseGeoref, searchAddresses
    │                           #   (Georef, caché de sesión) y reverseAddress (Nominatim)
    ├── store-draft.ts          # Estado del formulario "Otro comercio" (spec 35): emptyDraft, typeAddress,
    │                           #   chooseSuggestion, markPoint, removePoint, applyReverse, mapCenter, draftStore;
    │                           #   draftFromStore (editar un comercio, spec 40)
    ├── route.ts                # Ruta del mapa: getRoute (OSRM, caché y 8 s de límite), parseOsrmRoute, googleMapsUrl,
    │                           #   formatDuration, mapStops (paradas a partir de comercios con coordenadas)
    ├── location.ts             # UserLocation, RADIUS_OPTIONS, parseLocationState, gpsLocation, requestPosition
    ├── gtin.ts                 # Validar y normalizar códigos de barras a GTIN-13 (también lo usa el ETL)
    ├── barcode.ts              # Lector: cameraAvailable, createDetector (nativo o ponyfill), createConfirmer
    ├── supabase.ts             # Cliente de Supabase con sesión (PKCE); null si faltan las variables
    ├── auth.ts                 # Google, código por mail, borrar la cuenta (antes, sus fotos del bucket); displayName,
    │                           #   validEmail, validCode
    ├── photo.ts                # Fotos propias (spec 27): fitWithin, photoPath, unreferencedPhotos, pendingUploads,
    │                           #   productImageSrc (qué imagen se muestra), compressPhoto (canvas → JPEG sin EXIF)
    ├── photo-store.ts          # IndexedDB `el-changuito`: almacenes photos ({ id, blob, uploaded }) y photo_deletes
    ├── photo-sync.ts           # savePhoto, discardPhoto, syncPhotos (subir, borrar del bucket, limpiar), downloadPhoto,
    │                           #   deleteAllRemotePhotos, clearLocalPhotos, releaseLocalPhotos
    ├── group.ts                # Grupos (spec 22): tipos, funciones puras (defaultNickname, validaciones, inviteUrl,
    │                           #   groupErrorMessage, groupPriceFromRow, latestGroupPrices, groupPricesNear,
    │                           #   groupPriceNote, pendingPriceFromRow), llamadas a las funciones de la base,
    │                           #   getGroupPrices (caché 5 min) y los votos (votePrice, unvotePrice,
    │                           #   fetchPendingValidations, fetchOwnPriceVotes; spec 23)
    ├── price-validation.ts     # Validación (spec 23): tipos, priceValidation, myVote, validationSummary,
    │                           #   pendingValidations, votesFromJson, ownVotesByPrice
    ├── app-env.ts              # Entorno del build (spec 32): resolveAppEnv (lo usa next.config.ts), APP_ENV, envLabel,
    │                           #   installName, pageTitle, iconPath y buildManifest
    ├── share.ts                # Compartir (spec 30): APP_URL, APP_DESCRIPTION, SHARE_TEXT y whatsappUrl (wa.me)
    ├── product-delete.ts       # Eliminar producto (spec 33): deleteBlockedReason y deleteMessage
    ├── favorites.ts            # Favoritos (spec 37): isFavorite y splitFavorites (los favoritos del más reciente al
    │                           #   más viejo y el resto en su orden)
    ├── visit.ts                # Visita a un comercio (spec 41): VISIT_HOURS, parseVisit, loadVisit, todayPriceAt,
    │                           #   lastPriceAt, lastPriceElsewhere, visitPrices y parseAmount
    ├── own-stores.ts           # Mis aportes (spec 40): ownStores, filterStores, storeCounts, storePageUrl, storeProducts,
    │                           #   mergeTarget, applyStoreEdit, storeDeleteBlockedReason, storeDeleteMessage,
    │                           #   purchasesWithStore, ownPriceRows y filterPriceRows
    ├── shared-cart.ts          # Compartir el carrito (spec 31): sharedFromItems, shareMessage, encodeSharedCart /
    │                           #   decodeSharedCart, findSharedPayload, sharedCartUrl, resolveSharedCart
    ├── privacy.ts              # PRIVACY_CONTACT: El Changuito · elchanguito.app@gmail.com
    ├── sync.ts                 # Sincronización pura: diffCollection, cola (enqueue/acknowledge), mergeRemote,
    │                           #   dedupeByEan (con el favoriteAt más reciente, spec 37), dedupeCart, withoutSamples,
    │                           #   pullSince, pushOrder,
    │                           #   restoreUsedProducts y restoreTime (spec 33)
    ├── sync-remote.ts          # Llamadas a user_records: pushRecords (upsert de a 500), pullRows (de a 1.000)
    ├── sync-engine.ts          # Motor: cola persistida, startSync/stopSync/syncNow, primera sesión, cerrar sesión,
    │                           #   cuenta borrada; vuelta de fotos (syncPhotos) y syncUserId; useSyncStatus para la UI
    ├── sepa.ts                 # Consultas a sepa_productos (searchSepaProducts, getSepaProduct,
    │                           #   getSepaProducts de a 100 EAN) y sepa_precios
    │                           #   (getSepaPrices, con caché); referenceSummary, vsReference y funciones puras;
    │                           #   sucursales y precios cercanos (getSepaBranches, nearestBranches,
    │                           #   getNearbyPrices, branchLocalities, storeRefFromBranch); imágenes
    │                           #   (getSepaImages, con caché; imageSource)
    ├── product-form.ts         # Formulario de producto: checkEan, formFromSepa, productFromForm, sepaLinkChanges, categorySuggestions;
    │                           #   productFromSepa (producto propio desde el catálogo, sin categoría); origen (spec 36):
    │                           #   inferOrigin, withOrigins, isFromSepa; editar (spec 42): formFromProduct y editedProduct
    └── *.test.ts               # Tests de Vitest junto a cada módulo
```

---

## Arquitectura y Patrones

- **App Router** — una carpeta por ruta con `page.tsx`. Las páginas son Client Components (`'use client'`) porque
  todos los datos propios viven en `localStorage`.
- **Render solo en el cliente** — `StoreHydrator` (en el layout) llama a `hydrate()` en un `useEffect` y muestra
  "Cargando…" hasta entonces. El servidor solo prerenderiza el shell (header, nav, footer).
- **Cache Components** — Next oculta las páginas con `<Activity>` en vez de desmontarlas (hasta 3 rutas): el estado
  local de una página (pestaña, formulario, paso de pago) se conserva al volver. Los hooks de URL (`useParams`,
  `usePathname`) en rutas dinámicas, y `useSearchParams` en cualquier ruta, necesitan un `<Suspense>` arriba, o el
  build falla. Como la página no se desmonta, `UploadForm` aplica `?tab=producto&ean=…` cuando cambia la URL (ajuste
  de estado durante el render), no con una `key` que borraría lo escrito.
  `Date.now()` / `Math.random()` no pueden ejecutarse durante el prerender: generarlos en handlers o en funciones
  que se llamen en el cliente (`defaultPrices()`, `newId()`).
- **Entorno del build** ([SPEC 32](specs/32-identificar-version-dev.md)) — `next.config.ts` lo calcula una vez con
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
- **Cuenta y sincronización** ([SPEC 21](specs/21-cuenta-y-sincronizacion.md)) — **local primero**: el store sigue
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
- **Eliminar un producto** ([SPEC 33](specs/33-eliminar-producto.md)) — `deleteProduct(id)` saca el producto, sus
  precios y su ítem del carrito en **un solo `set`**; con código de barras o con alguna compra no hace nada y devuelve
  `false`. La foto la borra después `DeleteProduct` (`discardPhoto`). Con cuenta, los borrados de productos se suben
  **al final** de la cola (`pushOrder`). Al bajar, `restoreUsedProducts` (entre `mergeRemote` y `dedupeByEan`) trae de
  vuelta un producto que otro dispositivo eliminó y este tenía, si lo usa un precio (los de ejemplo no cuentan), el
  carrito o una compra: como estaba, sin la foto. Se encola con `restoreTime`, siempre posterior al borrado aunque el
  reloj atrase: con una fecha anterior la base conservaría el borrado y se restauraría en cada vuelta
- **Mis aportes y editar comercios** ([SPEC 40](specs/40-mis-aportes-y-editar-comercios.md)) — no hay un catálogo de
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
- **Visita a un comercio** ([SPEC 41](specs/41-cargar-en-un-comercio.md)) — `visit` del store (`{ store, startedAt,
  priceIds }`, una a la vez) se guarda en `preciolocal_visit` y **no se sincroniza** (no pasa por `onUserDataChange`); sus
  precios y productos sí, como cualquier otro. `hydrate` la carga con `loadVisit` (en `visit.ts` y no en `storage.ts`:
  `visit.ts` usa `storeKey` del store y `storage.ts` no puede depender de él); vencida (más de 12 h) o inválida, borra la
  clave. `startVisit` en el mismo `storeKey` sigue la que está. `saveVisitPrice(price, replaceId?)` guarda el precio o
  cambia monto y fecha del de hoy en ese comercio (`todayPriceAt`, el más reciente) y suma el id a la visita, en **un solo
  `set`**; `deletePrice` (general, también para la spec 42) lo saca de la visita. `editStore` cambia `visit.store` si tiene una de las claves editadas y `deleteStore` termina la
  visita de ese comercio. `resetUserData` y `forgetAccount` (cuenta borrada desde otro dispositivo) también la borran
- **Editar productos y precios** ([SPEC 42](specs/42-editar-productos-y-precios.md)) — `editProduct(id, product)`
  reemplaza el producto y pasa el nombre a `productName` de su ítem del carrito en **un solo `set`** (las compras guardan
  el nombre con el que se compró). Solo los cargados a mano (`!isFromSepa`) tienen Editar; el modal no toca `ean`,
  `origin`, `favoriteAt` ni `image` (`editedProduct`: campos vacíos sin la clave; sin cambios, `null` y no se guarda). La
  foto nueva sigue la regla de la spec 27: `savePhoto`, el producto con `photo` y después `discardPhoto` de la anterior.
  `editPrice(id, price)` reemplaza el precio (`editedPrice`: un comercio nuevo como `priceAt`; con `store` null, el
  comercio no cambia) y, si era de la visita y cambia de `storeKey`, lo saca de ella en el mismo `set`. No junta
  precios del mismo día y comercio. Un precio no puede quedar sin comercio; uno viejo sin comercio se guarda igual si
  solo cambian monto o día. Borrar es `deletePrice` después de confirmar (`usePriceDelete`, spec 43). El aviso de votos usa `useOwnPriceVotes([id])`: solo con votos
  que cuentan. Editar o borrar un precio no cambia la compra que lo registró
- **Origen del producto** ([SPEC 36](specs/36-vinculo-solo-en-productos-a-mano.md)) — `Product.origin` se escribe al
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
- **Precio de referencia** ([SPEC 12](specs/12-precio-de-referencia-sepa.md)) — `getSepaPrices(eans)` lee
  `sepa_precios` con el nombre de `sepa_banderas` en **una sola consulta** (`in`) para todos los EAN de la pantalla.
  Caché de módulo por EAN durante la sesión (guarda la promesa, también los "sin precios"; si falla, se borra). El
  precio de cada cadena es su **mediana** entre sucursales; la referencia es el **promedio** de esas medianas (cada
  cadena cuenta una vez). `vsReference` compara con ±5 % de margen (`referenceStatus`). Las pantallas usan
  `useSepaReferences`: sin EAN, sin Supabase, sin precios o con error no muestran nada (ni error ni tarjeta vacía).
  Las respuestas se acumulan en el hook: al cambiar los EAN, solo los nuevos quedan cargando
  (`useSepaReferenceLookup().isLoading(ean)`)
- **Lista de comercios cercanos** ([SPEC 20](specs/20-lista-de-comercios-cercanos.md)): "N comercios cerca" es un
  link que abre el modal `NearbyBranchesDialog` (pantalla completa en el celular, tarjeta desde `sm`): "N comercios
  a menos de R km" (con localidad, "… de <localidad>"; con 40, "Los 40 más cercanos, …") y una fila por sucursal
  con nombre, dirección y distancia ("aprox." con localidad), de la más cercana a la más lejana; la primera en
  `primary-700`. Tocar una fila abre `BranchMap` encima (con ruta si la ubicación es de GPS); al cerrarlo se
  vuelve a la lista. Sin consultas nuevas: sale de `useNearBranches`. También en la tarjeta del detalle
- **¿Dónde conviene el carrito?** ([SPEC 25](specs/25-donde-conviene-el-carrito.md)): `basketLines` toma los ítems
  con EAN (en cualquier grupo). `useBasketComparison` usa las sucursales del radio con `useNearbyPrices` (mismas
  llamadas y caché de la spec 15) y, sin ubicación, sin sucursales o si esa consulta falla, las cadenas con las
  referencias que el carrito ya pidió (`useSepaReferenceLookup`; sin consulta nueva). `compareNearby` /
  `compareChains` arman una opción por sucursal o cadena con al menos un producto: total = precio × cantidad de los
  que tiene; ahorro = precio actual − precio de la opción, solo de los que tienen precio en el carrito (los de $0 no
  cuentan; `null` si no queda ninguno); orden por cantidad de productos, total, distancia y nombre. "Pasar todo"
  llama a `moveCartItems(store, moves)`: un solo `set` (un cambio para la persistencia y la sincronización)
- **Comercios cercanos** ([SPEC 15](specs/15-precios-y-comercios-cercanos.md)) — **la ubicación no sale del dispositivo**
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
- **Mapa y ruta** ([SPEC 16](specs/16-mapa-y-como-llegar.md)) — `BranchMap` carga Leaflet y su CSS con `import()`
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
- **Dirección y punto de un comercio nuevo** ([SPEC 35](specs/35-direccion-y-punto-del-comercio.md)) —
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
- **Imágenes de productos** ([SPEC 17](specs/17-imagenes-de-productos.md)) — el SEPA no trae imágenes: el script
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
- **Fotos propias** ([SPEC 27](specs/27-fotos-propias.md)) — una foto opcional por producto propio, **privada**:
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
- **Grupos y precios compartidos** ([SPEC 22](specs/22-grupos-y-precios-compartidos.md)) — con cuenta, **un grupo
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
- **Validación de precios del grupo** ([SPEC 23](specs/23-validacion-de-precios.md)) — cualquier integrante salvo el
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
- **Compartir el carrito** ([SPEC 31](specs/31-compartir-carrito-por-whatsapp.md)) — una **copia del momento** que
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
- **Lector de códigos de barras** ([SPEC 11](specs/11-lector-codigo-de-barras.md)) — `createDetector` usa el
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

### Persistencia (localStorage)

| Clave | Contenido | Valor inicial |
|---|---|---|
| `preciolocal_products` | `Product[]` | `[]` (sin datos de ejemplo desde la spec 21) |
| `preciolocal_prices` | `Price[]` | `[]` |
| `preciolocal_cart` | `CartItem[]` | `[]` |
| `preciolocal_purchases` | `Purchase[]` (más reciente primero) | `[]` |
| `preciolocal_calculator` | `CalculatorState` (última comparación) | Peso, 2 presentaciones vacías en `g` (`defaultCalculator()`) |
| `preciolocal_location` | `{ location: UserLocation \| null, radiusKm }` | Sin ubicación, 3 km |
| `preciolocal_outbox` | `SyncRecord[]`: cambios sin subir a la cuenta (spec 21) | sin clave |
| `preciolocal_sync` | `{ userId, cursor }`: dueño de los datos del teléfono y último `synced_at` bajado | sin clave |
| `preciolocal_visit` | `Visit`: la visita en curso a un comercio (spec 41); no se sincroniza | sin clave |

Las fotos propias (spec 27) no van en `localStorage`: están en **IndexedDB**, base `el-changuito`, almacén `photos`
(`{ id, blob, uploaded }`, un JPEG por foto) y almacén `photo_deletes` (ids de fotos de la cuenta que hay que borrar
del bucket). Sin IndexedDB, la app sigue sin fotos.

La sesión de Supabase la guarda supabase-js en su propia clave (`sb-<ref>-auth-token`). Los datos de ejemplo de
antes (`id` `'1'`–`'8'` y precios `'1'`–`'3'`) se conservan si ya estaban guardados, pero no suben a la cuenta salvo
que algo propio los use.

El formato es el mismo que usaba la versión Angular: no hace falta migrar datos. Los campos de `Product` de la
spec 10 (`ean`, `brand`, `size`, `sizeUnit`) son opcionales: los productos guardados antes siguen sirviendo. Lo
mismo `CartItem.store` (spec 14): un carrito guardado antes queda entero en "Sin comercio". `category` es opcional
desde la spec 18: los productos guardados la conservan; los creados desde el catálogo no la tienen.
Las claves conservan el prefijo `preciolocal_` del nombre anterior a propósito (cambiarlo dejaría sin datos a quien
ya usa la app).
`loadFromStorage<T>` / `saveToStorage<T>` envuelven todo en try/catch (fallback a defaults; ignora cuota excedida).
`preciolocal_location` se valida al cargar (`parseLocationState`): si algo no es válido, sin ubicación y 3 km.
`preciolocal_calculator` además se valida al cargar (`loadCalculator`): si la magnitud, el largo (2–6) o la forma de
alguna presentación no es válida, se usa el estado inicial.
Al leer de localStorage, `Price.date` vuelve como **string**: siempre comparar con `new Date(p.date)`.

### Rutas

| Path | Archivo | Nav | Función |
|---|---|---|---|
| `/` | `app/page.tsx` | Buscar | Búsqueda de productos |
| `/favoritos` | `app/favoritos/page.tsx` | Favoritos | Los productos favoritos, con filtro (spec 39) |
| `/upload` | `app/upload/page.tsx` | Cargar | Cargar precio o producto nuevo; `?tab=producto&ean=…` |
| `/cart` | `app/cart/page.tsx` | Carrito | Carrito y checkout |
| `/cart/compartido` | `app/cart/compartido/page.tsx` | Carrito | Vista previa de un carrito o una compra compartidos (datos en el `#`) |
| `/purchases` | `app/purchases/page.tsx` | Historial | Historial de compras |
| `/gastos` | `app/gastos/page.tsx` | Historial | Panel de gasto mensual (se abre desde Historial) |
| `/calculadora` | `app/calculadora/page.tsx` | Calcular | Comparar presentaciones por precio unitario |
| `/product/[id]` | `app/product/[id]/page.tsx` | — | Detalle del producto |
| `/cuenta` | `app/cuenta/page.tsx` | — (ícono del header) | Entrar, estado de la sincronización, salir, borrar la cuenta |
| `/mis-aportes` | `app/mis-aportes/page.tsx` | — (desde Cuenta) | Comercios, productos y precios propios (spec 40) |
| `/mis-aportes/comercio` | `app/mis-aportes/comercio/page.tsx` | — | Un comercio (`?k=<storeKey>`): sus productos, Cargar precios acá, Editar, Mapa y Eliminar |
| `/cargar-en` | `app/cargar-en/page.tsx` | Cargar | Cargar en un comercio: un producto tras otro en la visita (`?ean=…&monto=…`) |
| `/grupo` | `app/grupo/page.tsx` | — (desde Cuenta) | Crear un grupo o, con grupo, invitar, integrantes, apodo, compartir, salir |
| `/grupo/unirse` | `app/grupo/unirse/page.tsx` | — | Unirse con el link de invitación (`?c=<código>`) |
| `/grupo/validar` | `app/grupo/validar/page.tsx` | — (desde Grupo y Cuenta) | Por validar: votar los precios del grupo de los últimos 14 días |
| `/privacidad` | `app/privacidad/page.tsx` | — | Qué se guarda y cómo borrarlo |
| otra | `app/not-found.tsx` | — | Redirige a `/` |

---

## Modelos de Datos (`src/lib/models.ts`)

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

---

## Funcionalidades (Fase 1)

### Búsqueda (`/`)
- **Orden y buscador fijo** ([SPEC 29](specs/29-buscador-fijo-en-buscar.md)): sin título a la vista (el `<h1>` es
  `sr-only`; el campo dice "Buscar productos" como placeholder), la barra de ubicación, el buscador y los
  resultados. El buscador (campo + lector) es `sticky` arriba de `<main>` (`-top-6`, por su `py-6`) con el fondo de la
  app. Con puntero táctil, al enfocar el campo o al escribir la primera letra la página sube de golpe hasta dejarlo
  arriba (solo hacia abajo), para que el teclado no tape los resultados; mientras hay texto, el área de resultados
  tiene `min-h-dvh` para que siempre se pueda subir. En la computadora no se mueve
- **Favoritos** ([SPEC 37](specs/37-productos-favoritos.md)): estrella (`FavoriteButton`, 44 px, `aria-pressed`,
  `aria-label="Favorito: <nombre>"`; contorno `gray-500`, marcada rellena en `primary-700`) a la derecha del nombre en
  cada tarjeta propia, en cada fila de **En Precios Claros** (hermana del botón de la fila) y en la oferta del lector.
  Marcar guarda `favoriteAt` (ISO) y desmarcar borra el campo (`toggleFavorite`), sin aviso. En el catálogo,
  `favoriteSepa` marca el propio con ese EAN o lo crea con `productFromSepa` (origen `'sepa'`) ya marcado, en un solo
  `set`, sin carrito ni aviso: sale de **En Precios Claros**. Una sola lista sin títulos, con el buscador vacío o con
  texto: los favoritos que coinciden primero (del último marcado al primero, `splitFavorites`) y después el resto en
  su orden ([SPEC 39](specs/39-pagina-de-favoritos.md): la sección Favoritos y **Agregar todos al carrito** de la
  spec 37 se quitaron; los favoritos tienen su página). Cada tarjeta propia es un `ProductCard`
- Filtro en tiempo real (`filterProducts`): cada palabra del texto tiene que estar en el nombre, la **marca** o la
  categoría, sin distinguir mayúsculas ni acentos ("playadito" encuentra la yerba y el mate cocido de esa marca;
  "yerba playadito", la "Yerba" de marca PLAYADITO). Si el texto sin espacios son solo dígitos, también los
  productos cuyo EAN los contiene; un GTIN válido en otro formato (EAN-8, UPC-A, GTIN-14 con 0) encuentra el
  GTIN-13 guardado
- **Solo se agrega con la búsqueda terminada:** mientras se buscan los precios de un producto, su botón de agregar
  (catálogo, lector y "Añadir Carrito" de un propio con EAN sin precio propio) dice "Buscando precio…",
  deshabilitado (`aria-busy`); si la consulta falla, se habilita
- Sección **En Precios Claros** debajo de los productos propios (con al menos 3 caracteres y Supabase configurado):
  hasta 20 resultados del catálogo sin los que ya tienen un producto propio. Sin propios que coincidan no hay
  mensaje (la sección queda pegada al buscador); sin Supabase, "No se encontraron productos"
  - Cuando llegan los resultados, una sola consulta de precios para todos; cada uno con precios suma la línea
    "Promedio $X · más barato en <cadena> $Y" y la fila es un botón (`aria-expanded`, chevron) que despliega la
    lista por cadena (`SepaPriceTable`) con el botón **Agregar al carrito**. Uno desplegado a la vez; escribir lo cierra
  - Sin precios (o mientras cargan, o si falla la consulta de precios) la fila muestra los datos y, a la derecha,
    el botón **Agregar al carrito** (`aria-label="Agregar <descripción> al carrito"`)
  - En los dos casos, debajo, el link optativo "Editar antes de agregar" a `/upload?tab=producto&ean=…`
- **Agregar al carrito desde el catálogo** ([SPEC 18](specs/18-agregar-al-carrito-sin-alta.md), `addSepaToCart`):
  usa el producto propio con ese EAN o lo crea con `productFromSepa` (nombre sugerido, marca, presentación y EAN,
  sin categoría), sin pasar por el formulario. Entra en "Sin comercio" con `initialCartPrice` (último precio
  propio; si no, el promedio de referencia; si no, $0); si ya estaba suma 1 y conserva su comercio. No registra
  precios. Aviso fijo abajo "<nombre> en el carrito" con un ícono de check (`role="status"`, 3 s), por encima de la barra inferior; el producto pasa a los propios y
  sale de la sección del catálogo
- Botón **Leer código de barras** (ícono) al lado del buscador: muestra la oferta del lector (`ScanOffer`,
  [SPEC 24](specs/24-comercios-cercanos-en-el-lector.md)) sin salir de Buscar. Un producto propio con ese EAN: "Ya
  tenés <nombre>.", "Último precio $Y · dd/mm" (si tiene), **Agregar al carrito** (`initialCartPrice`; espera la
  referencia solo sin precio propio) y **Ver detalle**. Si no es propio, consulta el catálogo: si está, ofrece
  **Agregar al carrito** (igual que en la sección del catálogo, con "Editar antes de agregar"); si no está o falla la
  consulta, "Agregar producto", que navega a `/upload?tab=producto&ean=…`, y al lado **Cargar precio acá**
  ([SPEC 26](specs/26-cargar-precio-en-el-comercio.md)). En un propio o del catálogo, el link **Cargar precio acá**
  queda debajo de "¿Cuánto sale acá?": lleva a `/upload?tab=precio&ean=…` (con `&monto=…` si hay un monto escrito).
  Debajo, **Cargar varios en un comercio** (spec 41) lleva a `/cargar-en?ean=…` con el mismo monto (también en un código
  que no está, debajo de sus botones).
  Escribir en el buscador o leer otro código
  cierra la oferta (`key={scan.ean}`: nada pasa de un producto a otro)
  - **Comercios cercanos** (con ubicación, un `useNearbyPrices` propio de la oferta): `NearbyLine` y `NearbyStores`
    con los **3** más baratos abiertos (`limit`) y "Ver N más", con **Agregar** (en ese comercio y a ese precio) y
    **Mapa**; en un propio, sus precios cargados a mano al final. Sin precio cercano, cargando, sin ubicación o con
    error: el resumen por cadena y "Ver precios por cadena". Sin ubicación suma "Activá tu ubicación arriba para ver
    comercios cercanos"
  - **¿Cuánto sale acá?** (propio o del catálogo; teclado decimal, no se guarda): con un monto mayor a 0,
    `shelfComparison` contra el más barato cercano ("Más barato que en los comercios cerca" en verde, "Igual que en
    <cadena> — <distancia>" en azul, "En <cadena> — <distancia> sale $X menos" en rojo; el más barato puede ser un
    precio del grupo dentro del radio, spec 22, y entonces la línea suma "(Ana · 12/11)", o "(Ana · 12/11,
    validado)" si está Validado; los Dudosos no cuentan, spec 23; a igual precio, el más cerca) o, sin cercanos con precio,
    contra la referencia (`referenceLabel`); en un propio con precios, "La última vez pagaste $Y (dd/mm): $X más /
    menos" o "… lo mismo". Cada línea con flecha (hacia dónde está el precio de la góndola) y `aria-live`; sin nada
    contra qué comparar, "Sin precios para comparar". Con monto, **Agregar al carrito** entra en "Sin comercio" a ese
    precio (`addSepaToCart` con `at` sin comercio); si ya estaba, suma 1 y conserva comercio y precio. No registra precios
- Muestra la imagen (64 px, o el cuadro con la inicial), categoría (si tiene), último precio y variación % respecto
  al precio anterior (`getPriceStats().previous`). Los resultados del catálogo (también en Agregar producto y en el
  modal de vincular) y la oferta del lector llevan la imagen de 48 px a la izquierda
- "Añadir Carrito" con `initialCartPrice` (la referencia SEPA si tiene EAN y no tiene precio propio; nunca el `100`
  de antes) y ajustar cantidad / quitar desde la misma tarjeta
- Navegación al detalle del producto
- **Barra de ubicación** (`LocationBar`, arriba del buscador, solo con Supabase): sin ubicación, "Activá tu
  ubicación para ver comercios cercanos" con **Usar mi ubicación** y "Elegir localidad" (buscador de barrios y
  localidades con sucursales); con ubicación, su nombre, el `select` de radio, "Cambiar" y "Quitar" (borra
  ubicación y radio), y la cantidad de comercios cerca. Sin comercios en el radio: "No hay comercios de Precios
  Claros a menos de N km" con el botón "Buscar a M km". Permiso denegado → "Sin permiso para usar tu ubicación.
  Podés elegir tu localidad."; sin señal → "No se pudo obtener tu ubicación."; en los dos casos se abre el selector
- **Comercios cercanos** ([SPEC 15](specs/15-precios-y-comercios-cercanos.md), con ubicación): cada resultado del
  catálogo y cada producto propio con EAN muestra "Desde $X · <cadena> — <distancia>" y "en N comercios cerca"
  ("Sin precio en comercios cercanos" si ninguno lo tiene; "Buscando precios…" mientras tanto). El resumen
  (`NearbyLine`, [SPEC 38](specs/38-orden-por-precio-en-comercios-cercanos.md), `nearbySummary`) elige el menor precio
  entre las sucursales, los precios propios dentro del radio y los del grupo dentro del radio que no son Dudosos (a
  igual precio, el más cerca; después sucursal, propio y grupo); uno propio o del grupo dice "Desde $X · <comercio> —
  <distancia> · cargado por vos" / "· cargado por Ana", y N cuenta los comercios distintos (`storeKey`) de esos
  candidatos. Al desplegarlo
  (la fila del catálogo, o "Ver comercios" en la tarjeta propia), la lista de comercios (`NearbyStores`): hasta
  10 y "Ver N más", por precio y después distancia, con dirección, distancia, precio y **Agregar**
  (`aria-label="Agregar <producto> en <comercio>"`); el más barato lleva "Más barato". En un producto propio se
  suman sus precios cargados a mano de los últimos 60 días que tienen comercio (el último de cada comercio,
  `storeKey`), con "Cargado por vos · dd/mm": los de un comercio con coordenadas **dentro del radio** (spec 26,
  `ownPricesNear`) se mezclan con los de Precios Claros por precio y distancia, con su distancia y Mapa ("Más
  barato" cuenta también esos); los de un comercio **sin coordenadas** (spec 38) también se ordenan por precio (a igual
  precio, después de los que tienen distancia), sin distancia, sin Mapa y nunca con "Más barato"; los de un comercio
  con coordenadas fuera del radio van al final. `compareNearbyRows` ordena las filas.
  Con un grupo ([SPEC 22](specs/22-grupos-y-precios-compartidos.md)), los precios del grupo de un comercio con
  coordenadas dentro del radio se mezclan igual, con "Cargado por Ana · 12/11", distancia, Mapa y Agregar (también
  en los resultados del catálogo, que abren la lista aunque solo haya precios del grupo); fuera del radio solo se
  ven en el detalle. Cada fila del grupo lleva la insignia **Validado** o **Dudoso** (spec 23); una Dudosa nunca
  lleva "Más barato" (el más barato se elige entre las demás). Pie "Precios de lista informados a Precios Claros el dd/mm/aaaa", en
  ámbar con más de 7 días
  - **Agregar** en un comercio: crea el producto si no existe (`addSepaToCart` con `at`) y lo deja en el carrito
    con ese comercio y ese precio; si ya estaba, suma 1 y pasa a ellos. No registra precios
  - En el catálogo, debajo de la lista quedan "Agregar sin comercio" (el de la spec 18) y "Editar antes de
    agregar". Un resultado sin precio cercano despliega la lista por cadena de la spec 12
  - Sin ubicación (o si falla la consulta) todo queda como en la spec 12: resumen y lista por cadena
  - Cada comercio con coordenadas lleva el botón **Mapa** (`aria-label="Ver <comercio> en el mapa"`; solo ícono
    en el celular), que abre el mapa del comercio (ver *Mapa del comercio*). Los precios cargados a mano solo lo
    llevan dentro del radio

### Cargar (`/upload`)
- **Con una visita activa** (spec 41), arriba de la pestaña Cargar precio: "Estás cargando en <comercio> · N precios" con
  **Seguir** (a `/cargar-en`). En la tarjeta Comercio, con uno elegido, el link **Cargar varios acá** debajo de **Cambiar**
  empieza una visita ahí (`useStartVisit`)
- Tab **Cargar precio** ([SPEC 26](specs/26-cargar-precio-en-el-comercio.md), `PriceForm`): tres tarjetas en orden,
  **Comercio**, **Producto** y **Precio**, y "Guardar precio". Queda montada al cambiar de pestaña (`hidden`): el
  comercio elegido se conserva al navegar y se pierde al recargar. Validación al guardar, con el error junto al
  campo y el foco en el primero: "Elegí el comercio", "Elegí el producto", "Completá el nombre" y "Código
  de barras inválido" (producto nuevo) y "Completá el precio" (vacío, 0 o no numérico)
  - **Comercio** (`PriceStorePicker`, obligatorio): **Usar mi ubicación** (con `geolocationAvailable`) hace una
    lectura de alta precisión (`requestPosition({ highAccuracy: true })`) que **no cambia la ubicación de la app**,
    baja las sucursales recién ahí y ofrece hasta 3 a menos de **200 m** (`storesAtPoint`) como "¿Estás en…?", con
    dirección y distancia (la más cercana en `primary-700`), y debajo "Otro comercio acá" (guarda las coordenadas
    de la lectura, redondeadas a 4 decimales). Sin sucursales a menos de 200 m: "No hay comercios de Precios Claros
    a menos de 200 m" con ese formulario abierto. Errores: "Sin permiso para usar tu ubicación. Elegí el comercio a
    mano." / "No se pudo obtener tu ubicación. Elegí el comercio a mano.". **Comercios que usaste** (`recentStores`:
    hasta 5 de precios y compras, del más reciente, distintos por `storeKey`) y **Otro comercio** (nombre
    obligatorio, dirección, barrio y punto opcionales, ver *Otro comercio*; no es un `<form>`: Enter usa el comercio). El
    barrio ya no es obligatorio. Elegido: nombre, dirección o barrio, ícono de ubicación si tiene coordenadas, **Cambiar** y
    **Cargar varios acá** (spec 41)
  - **Producto** (`PriceProductPicker`): "Buscá un producto" con "Tus productos" (`filterProducts`, hasta 5) y "En
    Precios Claros" (sin los propios, imagen de 48 px), el lector y la carga a mano. Un código leído
    (`useEanLookup`): propio → ese; en el catálogo → el del catálogo; fuera, con error o sin Supabase → el formulario
    del producto nuevo con el código; "Buscando el código…" mientras tanto y una respuesta vieja se descarta. Elegido:
    imagen, nombre (del catálogo, el sugerido), marca y presentación, "Precios Claros" si es del catálogo y
    **Cambiar**, que vuelve al buscador con el texto buscado y el foco (vacío si se llegó por el lector o la URL)
  - **Cargar a mano** ([SPEC 34](specs/34-cargar-producto-a-mano.md), `manualOffer`): con algo escrito y la búsqueda
    terminada, debajo de los resultados. Sin ninguno, destacada: "No encontramos "…" en tus productos ni en Precios
    Claros." (sin Supabase, solo "en tus productos"; si falla, "No se pudo consultar Precios Claros"; con un código
    válido, "El código … no está…") y el botón **Cargar "…" a mano** (o **Cargar el código … a mano**), en lugar de la
    sección del catálogo. Con resultados, o con menos de 3 caracteres, discreta: **¿No está? Cargar "…" a mano**
  - **Producto nuevo** (`ManualProductFields`, se abre con el foco en Nombre): Nombre (obligatorio, con lo buscado),
    Código de barras con lector, Marca, Presentación, Categoría y Foto (`PhotoField`), opcionales. El código
    (`useManualEan`: al leerlo o 300 ms después de escribirlo; no se repite la consulta que acaba de hacer el buscador
    o el lector) avisa: de un propio, "Ya tenés este producto: …" y no deja guardar; en Precios Claros, "Este código
    está en Precios Claros: …" y deja guardar lo escrito (los dos con **Usar este producto**, que descarta lo
    completado y lleva el foco a Precio); "El código … no está en Precios Claros." o "No se pudo consultar Precios
    Claros.". Inválido, recién al guardar. Cambiar descarta lo completado y la foto
  - **Precio**: "Precio ($)" con teclado decimal; con precios propios, "Último precio $Y · dd/mm"
  - **Guardar**: el producto se resuelve recién ahí (`resolvePriceProduct`: propio; A → el propio con ese EAN si
    apareció mientras tanto, si no `productFromSepa`; nuevo → `productFromForm`, sin espacios de más), y se registra
    `priceAt` (`storeRef`, `store` = su nombre, `barrio` = el suyo o "Sin especificar"). Aviso fijo abajo "Precio guardado:
    <producto> $X en <comercio>. Solo lo ves vos." (3 s; con " No se pudo guardar la foto." si falló IndexedDB).
    **Queda el comercio**; producto, foto y monto se limpian y el foco vuelve al buscador
  - `?tab=precio&ean=…&monto=…` abre la pestaña con el producto resuelto como al leer el código y el monto (> 0),
    cuando cambia la URL (el código, una sola vez aunque la página vuelva a mostrarse); al guardar, la URL queda en
    `?tab=precio`. La oferta del lector de Buscar lleva ahí con **Cargar precio acá** (suma `&monto=` si hay algo en
    "¿Cuánto sale acá?")
- Tab **producto**: nombre (requerido, "Completá el nombre"); "Categoría (opcional)", código de barras, marca,
  **foto** (`PhotoField`, spec 27) y presentación (número + unidad), opcionales. Sin categoría, el producto se guarda
  sin `category`. Las sugerencias de categoría (`categorySuggestions`, también en Cargar precio) son las de los
  productos propios y las 8 fijas, sin repetir por mayúsculas ni acentos
- Buscador **Buscar en Precios Claros** (espera de 300 ms, "Buscando…", "Sin resultados", error): al elegir un
  resultado completa nombre sugerido (descripción en formato título sin la marca repetida), marca, presentación y
  EAN, todo editable; la categoría es manual (opcional) y el foco pasa a ella
- Código de barras inválido → "Código de barras inválido"; ya usado por otro producto → "Ya tenés este producto"
  con link; en ambos casos no guarda
- `?tab=producto&ean=…` abre la pestaña producto completada con `getSepaProduct`; si el EAN no está en el catálogo,
  solo con el EAN (vacía si no es válido). Al guardar, la URL queda en `?tab=producto`
- Botón **Leer código de barras** (ícono) en el tab producto (al lado del código de barras): propio → "Ya tenés este
  producto" con link; en el catálogo → completa el formulario igual que el buscador; si no, completa solo el EAN y
  deja el resto como estaba
- Mensajes de éxito/error del tab producto que se ocultan a los 3 s

### Otro comercio (`OtherStoreForm`, [SPEC 35](specs/35-direccion-y-punto-del-comercio.md))
- El mismo formulario en Cargar precio ("Usar este comercio") y en "Cambiar comercio" del carrito ("Mover a este
  comercio"): Nombre ("Completá el nombre del comercio"), Dirección, Barrio y punto, opcionales. Sin elegir una sugerencia
  la dirección se guarda como texto
- **Sugerencias** desde 3 caracteres, hasta 6, de la más cercana a la más lejana: "Av. Caseros 2500" y "Comuna 4, CABA · a
  250 m" ("aprox." con localidad); pie "Direcciones: Georef — datos.gob.ar". Flechas para recorrer, Enter elige la
  resaltada (sin resaltada, usa el comercio), Escape cierra solo la lista. "Caseros 2500, Olivos" busca en esa localidad.
  Con altura completa dirección y punto; una calle sola pide "Agregá la altura" y después busca solo en esa calle. Avisos:
  "Buscando direcciones…", "No encontramos esa dirección. Podés marcarla en el mapa.", "No encontramos esa altura. Elegí
  la calle y marcá el punto en el mapa." y "No se pudo validar la dirección. Podés guardarla igual."
- **Punto**: "Sin punto en el mapa" con **Marcar en el mapa**; "Punto: tu ubicación" / "el de la dirección" / "marcado en
  el mapa" con **Ver o ajustar** y **Quitar**; el del GPS ("Otro comercio acá"), con la dirección vacía, también
  **Completar la dirección** ("El punto se envía a OpenStreetMap")
- **Marcar el comercio** (`PointMapDialog`): el pin queda fijo en el centro y se mueve el mapa (también con las flechas, +
  y −); se abre en el punto, la calle elegida, la ubicación de la app o todo el país. **Usar mi ubicación** solo centra el
  mapa. **Usar este punto** pide zoom 16 ("Acercá el mapa para marcar el punto"); con el punto movido busca su dirección,
  que reemplaza la escrita, y el barrio si está vacío o lo había completado la app. Sin dirección: "No encontramos la
  dirección de este punto. Revisá que coincida con la escrita." Sin conexión, "No se pudo cargar el mapa"

### Lector de códigos de barras (`BarcodeScanner`)
- Modal negro a pantalla completa: video de la cámara trasera (`facingMode: { ideal: 'environment' }`), recuadro guía
  horizontal con una línea animada (`animate-scan`, solo con `motion-safe`), "Apuntá al código de barras", botón ✕
  (`aria-label="Cerrar lector"`) y "Escribir el código"
- "Preparando el lector…" mientras se pide el permiso y se carga el detector; al detectar vibra (80 ms)
- Errores, siempre con el ingreso manual abierto: permiso denegado ("Sin permiso para usar la cámara…"), sin cámara
  o sin `getUserMedia` ("Este dispositivo no tiene cámara disponible.") y falla del detector ("No se pudo iniciar el lector.")
- Ingreso manual: valida con `toGtin13` (ignora espacios); inválido → "Código de barras inválido"

### Mapa del comercio (`BranchMap`, [SPEC 16](specs/16-mapa-y-como-llegar.md))
- Modal a pantalla completa en el celular (tarjeta centrada desde `sm`): nombre y dirección del comercio, mapa de
  OpenStreetMap con su marcador (color de marca) y, abajo, el botón **Abrir en Google Maps** (pestaña nueva, sin
  origen en la URL: Google usa la posición del dispositivo)
- **Con ubicación de GPS**: marcador azul "Vos" y la ruta por las calles, con la leyenda "1,7 km · 23 min a pie" y
  el selector **A pie / En auto** (`aria-pressed`); "Buscando la ruta…" mientras llega. Si el servicio no responde
  (o tarda más de 8 s), línea recta punteada y "350 m en línea recta", sin error ni selector. Debajo, "Para marcar
  la ruta, tu ubicación se envía a OpenStreetMap."
- **Con localidad elegida a mano o sin ubicación**: solo el comercio, centrado, sin ruta ni consultas, y el botón
  **Usar mi ubicación**: al aceptar, la ubicación guardada pasa a ser la de GPS en toda la app y aparecen el
  marcador y la ruta. Permiso denegado → "Sin permiso para usar tu ubicación."; sin señal → "No se pudo obtener
  tu ubicación."
- **Recorrido** (desde el carrito): "Recorrido: N comercios", marcadores numerados, la ruta que los une en orden y
  la lista numerada de paradas; el link de Google Maps lleva las paradas intermedias como `waypoints`
- Cierra con Escape o con el botón de cerrar (`aria-label="Cerrar mapa"`) y devuelve el foco al botón que lo abrió.
  Sin conexión: nombre, dirección y el botón de Google Maps, sin mapa
- Se abre desde Buscar y el detalle (botón "Mapa" de cada comercio) y desde el carrito; no desde "Cambiar
  comercio" ni desde el historial

### Detalle de producto (`/product/[id]`)
- Imagen de 160 px junto al nombre (centrada arriba en el celular) o el cuadro con la inicial: la foto propia
  primero, si no la del catálogo
- Estrella de favorito a la derecha del `<h1>` ([SPEC 37](specs/37-productos-favoritos.md)); ser favorito no cambia
  **Eliminar producto**
- **Foto propia** ([SPEC 27](specs/27-fotos-propias.md)), debajo de la imagen y guardada enseguida: con foto, "Tu
  foto · Solo la ves vos", **Cambiar foto** y **Quitar foto** (`confirm('¿Quitar la foto?')`; vuelve la del catálogo
  o la inicial); sin foto, la atribución "Imagen: Open Food Facts (CC-BY-SA)" si la imagen es de ahí (`imageSource`)
  y **Agregar foto**. "Preparando la foto…" mientras se comprime; un archivo que no es una imagen → "No se pudo leer
  la imagen. Probá con otra." y no cambia nada
- Línea gris debajo del nombre: "Marca · 500 g · EAN 7793704000911" (lo que exista); "Categoría: X" solo si tiene
- **Editar producto** ([SPEC 42](specs/42-editar-productos-y-precios.md), `btn-secondary`, solo los cargados a mano)
  debajo de los datos: abre `EditProductDialog`; al guardar, "Producto actualizado" (3 s). Eliminar desde el modal hace lo
  mismo que el del pie
- Con Supabase: sin EAN, **Vincular con Precios Claros**; con EAN y cargado a mano, **Cambiar vínculo** y **Quitar
  vínculo**; un producto de Precios Claros (`isFromSepa`, spec 36) no lleva ninguno de los dos.
  Vincular completa marca y presentación solo si están vacías; cambiar las reemplaza por las del catálogo; quitar
  pide confirmación y borra solo el EAN. Ninguno cambia el nombre ni la categoría (`sepaLinkChanges`)
- Estadísticas: actual, mínimo, máximo, promedio (`getPriceStats`)
- Con EAN y precios en el catálogo, tarjeta **Precio de referencia · Precios Claros** (`ReferencePrice`): "Actualizado
  hoy/ayer/hace N días" ("Datos del dd/mm/aaaa" con más de 7 días), promedio entre cadenas con el badge de comparación
  contra el último precio propio (verde "X % por debajo de la referencia", azul "En línea con la referencia", rojo
  "X % por encima…"; ±5 %), cadena más barata, rango y la lista por cadena. Sin EAN no consulta
- Con EAN, tarjeta **Comercios cercanos** (`NearbyStoresCard`) después de la de referencia: la `LocationBar` y,
  con ubicación, el resumen y la misma lista de comercios de Buscar, con "Agregar" por comercio
- Con EAN y precios del grupo, tarjeta **Precios del grupo** (`GroupPricesCard`, spec 22) después de Comercios
  cercanos: una fila por precio (`latestGroupPrices`) con comercio, dirección o barrio, precio, "Cargado por Ana ·
  12/11" y, con ubicación y coordenadas, la distancia ("aprox." con localidad); **Mapa** con coordenadas y
  **Agregar** (en ese comercio y a ese precio). Hasta 10 y "Ver N más"; pie "Precios cargados por tu grupo en los
  últimos 60 días." También fuera del radio y sin ubicación. Cada fila (spec 23) con la insignia, el resumen de votos
  ("Validado por Ana y Lucía", "No coincide para Lucía ($3.400,00) y Pedro", "Está bien para Ana · No coincide para
  Pedro"; el propio es "vos") y **Está bien** / **No coincide** (`PriceVoteButtons`: 44 px, `aria-pressed`, tocar el
  marcado quita el voto; después de No coincide, "¿Cuánto viste? (opcional)" con Guardar; error junto a los botones)
- Historial de precios (spec 23): con sesión y grupo, cada precio propio con votos que cuentan muestra la insignia y
  el resumen de los votos con los apodos
- Gráfico de tendencia en **SVG propio** (`PriceChart`, sin librerías), solo si hay más de 3 precios
- Historial de precios con barrio, tienda y fecha; cada uno con **Editar** (lápiz: `EditPriceDialog`, spec 42) y
  **Borrar** (con confirmación, spec 43: "¿Borrar el precio de <producto>?" y después "Precio de <producto> borrado")
- Agregar al carrito con el precio actual
- **Eliminar producto** ([SPEC 33](specs/33-eliminar-producto.md), `DeleteProduct`), al pie: solo los que no tienen código
  de barras y no están en ninguna compra. Si no, el botón queda deshabilitado (`aria-disabled`, se puede enfocar) con el
  motivo en `aria-describedby`: "No se puede eliminar: está en 2 compras de tu historial.", "No se puede eliminar: es un
  producto de Precios Claros." (spec 36) o, cargado a mano, que tiene código (con Supabase, "Quitá el vínculo
  primero"); con las compras, siempre el de las compras. También mientras se prepara una foto.
  `ConfirmDialog` nombra lo que se pierde (precios, foto, carrito y, con sesión, todos los dispositivos) y "No se puede
  deshacer.". Al confirmar va a Buscar reemplazando el detalle en el historial del navegador, con el aviso "<nombre>
  eliminado" (3 s). Cargar precio suelta el producto si estaba elegido (el comercio y el monto quedan) y la oferta del
  lector de ese producto se cierra

### Carrito (`/cart`)
- **Agrupado por comercio** ([SPEC 14](specs/14-carrito-por-comercio.md), `groupCartByStore`): una tarjeta por
  comercio en el orden en que se agregó su primer ítem, "Sin comercio" al final. Encabezado con nombre (`truncate`),
  dirección o barrio, cantidad de productos y subtotal; pie "Total: $X en N comercios" y "Vaciar carrito" (con `confirm`)
- `storeKey` identifica el comercio: `sepaId` si existe; si no, nombre + barrio sin mayúsculas ni espacios de más
  ("Coto" y " coto" son el mismo grupo, con el nombre del primer ítem)
- **¿Dónde conviene?** ([SPEC 25](specs/25-donde-conviene-el-carrito.md), `CartCompareCard`, arriba de los grupos;
  con 2 o más ítems con EAN y Supabase): la mejor opción con nombre, distancia ("aprox." con localidad), un medidor
  de cobertura (un segmento por producto), "Tiene N de M · $total" y el ahorro: "$X menos que ahora" en verde, "$X
  más que ahora" en rojo (", en los N que tiene" si no tiene todos), "Tu carrito ya está en este comercio" o nada sin
  diferencia. Sin ubicación compara por cadena ("Precio promedio de la cadena en todo el país…"). "Buscando precios
  cerca…" mientras carga; "N productos sin código no se pueden comparar"; sin opciones, "Ningún comercio cercano
  tiene tus productos" y el botón abre igual el modal
  - **Comparar N comercios** abre `CartCompareDialog` (pantalla completa en el celular, tarjeta desde `sm`): la
    `LocationBar` (cambiar el radio recalcula), "N comercios a menos de R km" o "N cadenas", 10 opciones y "Ver N
    más"; la primera con el badge "Conviene". Cada fila despliega (una a la vez) "No tiene: …" y, en sucursales,
    **Pasar todo a este comercio** (`aria-label="Pasar N productos a <comercio>"`) y **Mapa** (encima del modal).
    Pie: "N comercios cercanos no tienen ninguno de tus productos" y la fecha de los datos (ámbar con más de 7 días)
  - **Pasar todo** (`moveCartItems`): los ítems que esa sucursal informa pasan a ella con su precio (misma cantidad;
    un ítem en $0 queda con precio); los demás no cambian. Sin confirmación: cierra el modal y muestra el aviso fijo
    "N productos pasaron a <comercio>" (`role="status"`, 3 s). No registra precios
- **Un producto, un comercio**: un producto está una sola vez; `addToCart` de uno que ya está suma 1 y, si el ítem
  nuevo trae comercio, lo pasa a ese comercio y precio
- **Cerca tuyo** en "Cambiar comercio" (ítems con EAN, con ubicación): las sucursales cercanas con su precio; al
  elegir una cambian el comercio **y el precio** del ítem (la cantidad no)
- **Cambiar comercio** (link debajo de cada ítem, `CartStoreDialog`): comercios ya usados (`getCartStores`), "Sin
  comercio" u "Otro comercio" (el formulario de *Otro comercio*). No cambia cantidad ni precio
  (`setCartItemStore(itemId, store, price?)`; el precio solo con `price`). Los demás ítems del mismo comercio
  (`storeKey`) toman su dirección y su punto, en un solo cambio; uno escrito sin ninguno de los dos no borra los que había
- **Mapa** ([SPEC 16](specs/16-mapa-y-como-llegar.md)): botón de solo ícono en el encabezado de cada comercio con
  coordenadas (los del SEPA y los que tienen punto) y, con 2 o más, **Ver recorrido** junto al total: todos esos comercios en el orden
  del carrito, hasta 9 ("Se muestran los primeros 9 comercios"). Los que no tienen coordenadas se aclaran en el
  mapa ("1 comercio sin ubicación no aparece en el mapa")
- **Compartir por WhatsApp** ([SPEC 31](specs/31-compartir-carrito-por-whatsapp.md), `ShareCartLink`): debajo del
  total, el carrito entero; en el pie de cada comercio (con más de un grupo y sin el medio de pago abierto), un ícono
  de 44 px con solo sus productos. Link a `wa.me` con la lista agrupada por comercio, subtotales, total y el link a
  `/cart/compartido`. También con ítems sin precio. Con más de 100 productos, "Se pueden compartir hasta 100 productos"
- **Cargar un carrito compartido** (al pie, también con el carrito vacío): `<dialog>` para pegar el mensaje o el link
  (de cualquier dominio) y **Ver carrito**; si no lo hay, "No hay un carrito compartido en ese texto"
- Imagen de 40 px a la izquierda del nombre de cada ítem (una consulta para todo el carrito)
- Editar cantidad y precio de cada ítem; eliminar
- **Ítem sin precio** (entró en $0 desde el catálogo, spec 18): campo en ámbar con "Completar precio" y sin
  comparaciones; el botón de compra de su grupo queda deshabilitado con "Completá los precios para comprar" hasta
  que todos sus ítems tengan precio (tampoco se confirma si el medio de pago ya estaba abierto): nunca se registra
  un `Price` de $0
- Badge comparando contra el precio de la **última compra** (`getLastPurchasedPrice`): verde más barato, rojo más caro, azul igual
- Ítems con EAN: línea "Ref. $X · 8 % arriba" (o "abajo", "en línea") con los mismos colores, comparando el precio del
  ítem contra la referencia SEPA; una sola consulta para todo el carrito
- **Checkout por comercio**: "Comprar en <comercio>" ("Registrar compra" en "Sin comercio") abre el medio de pago de
  ese grupo (un grupo a la vez): efectivo, débito, crédito 1 cuota, crédito en cuotas, transferencia/QR, cheque
  (`PAYMENT_METHODS` de `lib/payment-methods.ts`; los íconos, en el carrito); se guarda el label. En
  "Sin comercio" se pueden escribir barrio y comercio, los dos opcionales
- Al confirmar un grupo: guarda **un** `Purchase` con sus ítems (`store` = comercio, `barrio` solo si se conoce),
  **registra cada precio pagado en el historial de precios** (barrio `Sin especificar` si no se conoce; con
  comercio, también `storeRef` con el comercio del grupo, spec 26) y saca del
  carrito solo esos ítems (`removeCartItems`); los demás grupos quedan

### Carrito compartido (`/cart/compartido`, [SPEC 31](specs/31-compartir-carrito-por-whatsapp.md))
- Vista previa de solo lectura: "Carrito compartido" o "Compra del dd/mm/aaaa", "N productos · $total", una tarjeta por
  comercio (nombre, dirección o barrio, subtotal) y por ítem imagen de 40 px, nombre (propio, del catálogo, del link o
  "Producto <EAN>"), "2 × $1.600,00" y subtotal, o "Sin precio". Abrirla no cambia ningún dato
- **Cargar en mi carrito** (fijo abajo): con el carrito vacío, carga y va a `/cart`; con productos, **Combinar**,
  **Reemplazar** o **Cancelar** (`LoadDialog`). "Buscando productos…" deshabilitado mientras se consultan el catálogo
  (los EAN no propios), las sucursales (si hay un `sepaId`) y las referencias que hacen falta; si fallan las dos
  últimas se carga igual. Si falla el catálogo, "No se pudo consultar Precios Claros" con **Reintentar**, y el botón
  queda deshabilitado solo si a algún producto le falta el nombre
- La carga (`resolveSharedCart`): usa el producto propio con ese EAN (o, sin EAN, con el mismo nombre) o lo crea sin
  categoría; de un carrito vale el precio del link (sin precio, `initialCartPrice`); de una compra, el último propio, la
  referencia o el del link. Combinar suma la cantidad y conserva comercio y precio. No registra precios
- Errores: "El link no es válido.", "El link está incompleto. Pedí que te lo manden de nuevo." y "Este link es de una
  versión más nueva de la app. Recargá la página.", con **Ir al carrito**
- En Safari del iPhone fuera de la app instalada (`navigator.standalone === false`): **Copiar link**, para pegarlo en la
  app ("Link copiado", 3 s)

### Historial de compras (`/purchases`)
- **Tarjeta del gasto del mes** (solo con compras), link a `/gastos`: "Noviembre: $5.000,00" y debajo la variación
  contra el mes anterior ("54,5 % menos que octubre" en verde, "X % más…" en rojo, "Igual que…" en azul), "Todavía
  no compraste este mes" o nada si el mes anterior no tiene compras; "Ver gastos" con chevron
- Lista expandible de compras (`aria-expanded` / `aria-controls`); el medio de pago se muestra con `paymentLabel`
  (una compra vieja con `'efectivo'` dice "Efectivo")
- **Compartir por WhatsApp** en el pie de la compra expandida (spec 31): "Compra del dd/mm/aaaa" con su fecha local
- **Eliminar compra** ([SPEC 43](specs/43-eliminar-compra.md)) en el mismo pie, con el estilo de **Eliminar producto**
  (borde, `Trash2`, texto en rojo; `aria-label="Eliminar compra del dd/mm/aaaa hh:mm"`). El pie va en columna en el
  celular (total, Compartir, Eliminar) y desde `sm` en una fila (Compartir y Eliminar a la izquierda, el total a la
  derecha). Pide confirmación (`ConfirmDialog`: "¿Eliminar la compra del dd/mm/aaaa hh:mm?", "Los precios que registró
  quedan en tu historial de precios. No se puede deshacer." y **Eliminar compra** en rojo); Cancelar o Escape devuelven
  el foco al botón. Al confirmar, `deletePurchase` (un solo `set`; los precios que registró **quedan**), el aviso "Compra
  del dd/mm/aaaa hh:mm eliminada" (3 s) y el foco al `<h1>`. Con cuenta el borrado viaja como cualquier otro
- Por ítem: imagen de 40 px (por el EAN del producto propio; si el producto ya no existe, la inicial del nombre
  guardado) y variación % del precio pagado vs último precio registrado
- "Repetir" (botón hermano del de expandir, con `aria-label` "Repetir compra del dd/MM/yyyy"): si el carrito tiene
  ítems abre un modal para **combinar o reemplazar** (`loadPurchaseToCart(purchase, merge)`); usa el precio actual
  registrado de cada producto y navega a `/cart`. Los ítems vuelven al comercio de la compra (el `StoreRef` guardado
  en el ítem o `{ name: store, barrio }`); al combinar, un ítem que ya estaba conserva su comercio. Un ítem cuyo
  producto no existe lo vuelve a crear con el mismo `id` y el nombre de la compra, en el mismo `set` (spec 33)

### Gastos (`/gastos`, [SPEC 03](specs/03-panel-gasto-mensual.md))
- No está en la barra de navegación: se abre desde la tarjeta de Historial, que queda activa (`match` en `NavBar`).
  Link "Historial" con flecha para volver
- Todo se calcula desde `purchases` (`lib/spending.ts`), sin datos nuevos. El mes de una compra es el de su fecha en
  **hora local** (una compra del 31/10 a las 22:00 cuenta en octubre)
- **Selector de mes** (`ChevronLeft` · "Noviembre 2026" · `ChevronRight`, botones de 44 px con `aria-label`): recorre
  los meses con compras y el actual; abre en el mes actual (estado local, se conserva con `<Activity>`)
- **Resumen** en 4 tarjetas: total del mes, compras, ticket promedio y "Vs. <mes anterior>" con la variación
  (`monthVariation`; "—" si alguno de los dos meses no tiene compras; "Igual" con menos de 0,05 %)
- **Gráfico** (`SpendingChart`): los 6 meses calendario que terminan en el elegido, en barras de HTML; el elegido en
  `primary-700`, los demás en `primary-200`; cada mes con compras es un botón (`aria-pressed`, `aria-label` "Septiembre
  2026: $6.000,00") que lo elige; un mes sin compras muestra solo la línea base
- **Desgloses** (`SpendingBreakdown`): "Por comercio" y "Por medio de pago", de mayor a menor monto, con % y barra.
  Por comercio (`byStore`): las sucursales del SEPA se suman por **cadena** (bandera de `sepaId`, nombre de
  `StoreRef.chain` o, en compras de antes, el texto anterior a `' — '`); los propios por nombre sin mayúsculas ni
  espacios de más; sin comercio, "Sin comercio". Por medio de pago (`byPayment`): `paymentLabel` suma el id viejo y
  el label; sin medio, "Sin especificar"
- Mes actual sin compras: $0,00, 0 compras, "—" y "Todavía no compraste este mes" con "Ir al carrito" en lugar de
  los desgloses. Sin ninguna compra: "Todavía no hay compras" con "Ir al carrito", sin selector

### Cuenta (`/cuenta`, [SPEC 21](specs/21-cuenta-y-sincronizacion.md))
- Optativa; se llega con el ícono de cuenta del header (sin sesión `CircleUser`; con sesión, la inicial)
- Sin sesión: **Continuar con Google** o "Tu mail" + **Enviarme el código**; después, "Te mandamos un mail a …" con
  el campo **Código** (6 dígitos, `one-time-code`), **Entrar** (`verifyOtp`), "Reenviar el mail" a los 60 s y "Usar
  otro mail". El mail trae el código y el link: en la app instalada del iPhone (no comparte datos con Safari) solo
  sirve el código, y debajo de Google dice "Si no vuelve a la app, entrá con tu mail". Con la sesión vencida, aviso
  "Tu sesión venció. Entrá de nuevo para sincronizar"
- Con sesión: nombre y mail; "Sincronizado hace N min" / "Sincronizando…" / "N cambios sin subir · Sin conexión" /
  "No se pudo sincronizar" con **Reintentar**; **Cerrar sesión** (sincroniza antes; con pendientes, confirma "Hay N
  cambios sin subir. Si cerrás sesión, se pierden."; también borra las fotos del teléfono); **Borrar mi cuenta** con
  confirmación (borra antes las fotos del bucket y después `delete_my_account`; la membresía del grupo se borra en
  cascada)
- Sección **Grupo** (spec 22): el nombre del grupo y "N integrantes", o "Compartí precios con tu familia o tus
  amigos" / "Crear o unirte a un grupo"; lleva a `/grupo`. Con precios por validar, debajo el link **Por validar
  (N)** a `/grupo/validar` (spec 23; no aparece con 0)
- Fila **Mis aportes** (spec 40, ícono `ClipboardList`) con "N comercios · N productos · N precios", a `/mis-aportes`;
  se ve sin Supabase, sin sesión y con sesión
- Buscar sin productos propios: "Todavía no tenés productos" / "Buscá un producto en Precios Claros o leé su código
  de barras"

### Grupo (`/grupo` y `/grupo/unirse`, [SPEC 22](specs/22-grupos-y-precios-compartidos.md))
- No está en la barra de navegación: se llega desde Cuenta (link "Cuenta" con flecha para volver) o con el link de
  invitación. Sin Supabase, "Los grupos no están disponibles"; sin sesión, "Entrá con tu cuenta para crear un grupo o
  unirte a uno" con **Entrar**; "Cargando…" y, si falla `my_group`, "No se pudo cargar el grupo" con **Reintentar**
- **Sin grupo**: "Compartí precios con tu familia o tus amigos", **Nombre del grupo** y **Tu nombre en el grupo**
  (sugerido: la primera palabra del nombre de la cuenta, `defaultNickname`) y **Crear grupo**; debajo, "Para unirte a
  un grupo, pedile el link a alguien que ya esté."
- **Con grupo**: el nombre como título (quien administra: **Cambiar nombre** en línea, Enter guarda y Escape
  cancela) con las iniciales de los integrantes y "Vos y N integrantes más"; la fila **Por validar** con la cantidad
  (sin número con 0) y chevron, a `/grupo/validar` (spec 23); **Invitar**: el link en un campo de
  solo lectura, **Copiar link** (aviso fijo "Link copiado", 3 s), **Compartir** (con `navigator.share`: "Sumate a
  <grupo> en El Changuito") y, para quien administra, **Generar link nuevo** (confirma "El link anterior deja de
  servir."); **Integrantes (N de 20)** con la inicial, el apodo, "Vos" y "Administra", y **Sacar** para quien
  administra (`ConfirmDialog`); **Tu nombre en el grupo** (Guardar aparece al cambiarlo); el interruptor
  **Compartir mis precios** (`role="switch"`) con qué ve el grupo; **Salir del grupo** en rojo con `ConfirmDialog`
  ("Sos el único integrante: al salir se borra el grupo." si está solo). Los errores van junto a su sección
  (`role="alert"`); `not_in_group` o `not_admin` vuelven a pedir el grupo
- **Unirse** (`/grupo/unirse?c=…`): "Te invitaron a <grupo> (N integrantes)" (`group_preview`, también sin sesión).
  Sin sesión, `SignInForm` con "Entrá con tu cuenta para unirte" y la vuelta del login a esta página; sin grupo,
  **Tu nombre en el grupo**, qué ve el grupo y **Unirme al grupo**; en este grupo, "Ya estás en este grupo" con **Ver
  el grupo**; en otro, "Ya estás en <actual>. Para unirte a <nuevo> tenés que salir de ese." y **Salir y unirme**
  (`ConfirmDialog`). Código inexistente o regenerado: "El link de invitación no es válido o cambió. Pedile uno nuevo
  a alguien del grupo."; completo: "El grupo está completo (20 integrantes)."; al unirse, lleva a `/grupo`
- **Por validar** (`/grupo/validar`, [SPEC 23](specs/23-validacion-de-precios.md)): link "Grupo" con flecha para
  volver; "Precios que cargó tu grupo en los últimos 14 días. Si sabés cuánto salen, contá si están bien." Una fila
  por precio (`pendingValidations`): imagen de 48 px (una consulta), nombre del producto del autor, marca y
  presentación, comercio con dirección o barrio, precio, "Cargado por Ana · 12/11", insignia, resumen de votos y
  **Está bien** / **No coincide**. Votar no saca la fila mientras la página está abierta (queda marcada para
  cambiarlo o quitarlo); al volver, ya no está. Hasta 20 y "Ver N más". Vacía: "No hay precios por validar" /
  "Cuando alguien del grupo cargue un precio, aparece acá.". Sin Supabase, "Los grupos no están disponibles"; sin
  sesión, "Entrá con tu cuenta para validar precios" con **Entrar**; sin grupo, "Unite a un grupo para validar
  precios" con **Ir al grupo**; "Cargando…"; si falla, "No se pudo cargar" con **Reintentar**

### Favoritos (`/favoritos`, [SPEC 39](specs/39-pagina-de-favoritos.md))
- Pestaña **Favoritos** (ícono `Star`) después de Buscar. `<h1>` "Favoritos" y debajo la `LocationBar`
- Sin ningún favorito: la estrella en una píldora `primary-100`, "Todavía no tenés favoritos", "Tocá la estrella de un
  producto en Buscar para tenerlo acá." y **Ir a Buscar** (`.btn-secondary`), sin filtro
- Con favoritos: el filtro (`type="search"`, "Filtrar favoritos", ícono `Search` adentro) con `filterProducts` (nombre,
  marca, categoría y EAN, como Buscar) y los que pasan, del último marcado al primero (`splitFavorites`), con la misma
  tarjeta de Buscar (`ProductCard`) en la misma grilla. Sin coincidencias: "Ningún favorito coincide con "<texto>"". No
  muestra resultados de Precios Claros
- Las consultas de Buscar con los EAN de los favoritos visibles, una de cada una: referencias de los que no tienen
  precio propio (**Añadir Carrito** y "Buscando precio…"), comercios cercanos, precios del grupo con ubicación,
  imágenes y fotos. Un `BranchMap` para toda la página. Agregar (sin comercio o en un comercio) muestra "<nombre> en el
  carrito" (3 s)
- **Desmarcar** la estrella saca la tarjeta enseguida, sin aviso ni confirmación (spec 43: ya no hay **Deshacer**), y
  el foco pasa al `<h1>` "Favoritos". Al ocultarse la página con `<Activity>` el aviso "en el carrito" se quita

### Mis aportes (`/mis-aportes`, [SPEC 40](specs/40-mis-aportes-y-editar-comercios.md))
- Se llega desde la fila de Cuenta (link "Cuenta" con flecha para volver); no está en la barra. Funciona sin cuenta y sin
  Supabase: son los datos del teléfono
- Pestañas (`role="tablist"`, flechas, Inicio y Fin) **Comercios (N)**, **Productos (N)** y **Precios (N)**; abre en
  Comercios. Pestaña y filtros son estado local (se conservan con `<Activity>`). Cada una con su filtro, hasta 50 filas y
  "Ver 50 más"; sin coincidencias, "Ningún comercio coincide con "…"" (o producto / precio)
- **Comercios** (`ownStores`, del usado más recientemente): nombre, la dirección o el barrio, "Precios Claros" en una
  sucursal del SEPA y "8 productos · 12 precios · 3 compras · 1 en el carrito" (`storeCounts`); cada fila abre la página
  del comercio. Filtro por nombre, dirección o barrio. Vacía: "Todavía no cargaste comercios" con **Cargar un precio**
- **Productos**: por nombre, con imagen de 40 px, "Marca · 500 g", "Precios Claros" o "A mano" (`isFromSepa`) y "N
  precios"; cada fila abre el detalle y, en los cargados a mano, el lápiz **Editar** (spec 42) abre `EditProductDialog`
  ("Producto actualizado"; eliminar desde ahí se queda en la página con "<nombre> eliminado"). Vacía: "Todavía no tenés
  productos"
- **Precios** (`ownPriceRows`, del más nuevo; sin los de productos que ya no existen): producto, monto, comercio y barrio
  (o "Sin comercio") y `dd/mm/aaaa`; abre el detalle. **Editar** (`EditPriceDialog`: monto, fecha y comercio, "Precio
  actualizado") y **Borrar** (con confirmación, spec 43) al lado de cada fila (spec 42). Filtro por producto o comercio. Vacía:
  "Todavía no cargaste precios"
- Muestra y borra el `flash` ("<nombre> eliminado", 3 s) y pasa a Comercios
- Arriba de las pestañas, **Cargar en un comercio** (spec 41): a `/cargar-en` (con visita la sigue; sin visita pide el
  comercio)
- **Página del comercio** (`/mis-aportes/comercio?k=…`): link "Mis aportes", nombre (`<h1>`), dirección y barrio, "A
  mano" o "Precios Claros" y los conteos. **Cargar precios acá** (spec 41, también en las sucursales: empieza la visita y
  va a `/cargar-en`), **Editar**, **Mapa** (con coordenadas; solo ícono en el celular) y **Eliminar**;
  una sucursal del SEPA no tiene Editar ni Eliminar ("Sucursal de Precios Claros: sus datos no se editan."). Productos
  (`storeProducts`: con precio, carrito o compra ahí; primero el del precio más reciente, los sin precio por nombre): imagen,
  "Último $X · dd/mm · N precios" o "Sin precios acá", "En el carrito" / "En 2 compras"; la fila despliega (una a la vez)
  sus precios ahí, cada uno con **Editar** y **Borrar** (spec 42), **Editar producto** (cargados a mano) y **Ver
  detalle**. Hasta 20 y "Ver N más"; filtro con más de 10. Clave que no existe: "Este comercio ya
  no está en tus aportes" con **Ir a Mis aportes**. Muestra y borra el `flash` "Cargaste N precios en <comercio>" (spec 41)
- **Editar** (`EditStoreDialog`, pantalla completa en el celular): `OtherStoreForm` con `initial` y **Guardar cambios**;
  sin cambios cierra sin tocar nada. Con el nombre y el barrio de otro comercio propio, `ConfirmDialog` "Ya tenés Coto
  (Caballito). Se van a juntar…" con **Juntar**. Con un grupo y **Compartir mis precios**, el aviso ámbar "Los votos de
  tu grupo sobre los precios de este comercio dejan de contar.". Al guardar, "Comercio actualizado" (3 s)
- **Eliminar**: con compras, deshabilitado con "No se puede eliminar: está en N compras de tu historial. Podés
  editarlo."; si no, `ConfirmDialog` con `storeDeleteMessage` ("Se borran sus N precios y sus N productos del carrito
  pasan a "Sin comercio". No se puede deshacer.", con sesión "También en tus otros dispositivos.")

### Cargar en un comercio (`/cargar-en`, [SPEC 41](specs/41-cargar-en-un-comercio.md))
- Fuera de la barra (activa la pestaña Cargar, `match`). Entradas: **Cargar precios acá** (página del comercio), **Cargar
  varios acá** (Cargar precio), **Cargar en un comercio** (Mis aportes) y **Cargar varios en un comercio** (oferta del
  lector en Buscar, a `/cargar-en?ean=…` con `&monto=…` si hay algo en "¿Cuánto sale acá?"). Con una visita en otro
  comercio que tiene precios, `ConfirmDialog` "Ya estás cargando en <comercio> (N precios). ¿Terminar esa visita y empezar
  en <nuevo>?" con **Empezar acá**; sin precios la reemplaza sin preguntar
- **Sin visita:** "Cargar en un comercio", "Elegí el comercio donde estás." y `PriceStorePicker` (GPS, usados y otro); al
  elegir, empieza la visita. Con `?ean=`, el producto aparece después de elegir el comercio
- **Con visita:** el comercio fijo arriba (`sticky -top-6`, como el buscador de Buscar): cartel `primary-700` con nombre,
  dirección o barrio, "N cargados" en `accent-400` y **Terminar**. Debajo, `PriceProductPicker` con `bigScan`: **Leer
  código** (`ScanButton` 'big', 56 px; sin cámara no está) y "o buscá el producto" con Tus productos, Precios Claros y
  Cargar a mano (spec 34). El lector nunca se abre solo. Un código se resuelve con `useEanLookup`
- **Producto elegido:** imagen de 64 px y **Cambiar**; el foco va a Precio (a Nombre en uno nuevo). Contexto: "Ya lo
  cargaste hoy acá: $X. Al guardar se reemplaza." (azul, `role="status"`; el campo empieza con ese monto), si no "La última
  vez acá: $Y · dd/mm" o "Último precio $Y · dd/mm en <comercio>"; en una sucursal (`sepaId`), "Precios Claros informa $Z
  acá" (`getNearbyPrices` con esa sucursal; nada mientras carga o si falla). El monto de `?monto=` gana al de hoy
- **Guardar** (Enter en Precio, `enterKeyHint="done"`): validación de Cargar precio sin el comercio; `resolvePriceProduct`,
  la foto como en Cargar precio y `saveVisitPrice(priceAt(…), today?.id)`. Aviso "<producto> $X" (3 s); producto, monto y
  buscador se limpian y el foco vuelve a **Leer código** (o al buscador). `?ean=&monto=` se aplican una vez y la dirección
  vuelve a `/cargar-en` (`router.replace`)
- **Cargados ahora (N)** (`visitPrices`, del último al primero; sin los borrados): imagen de 40 px, nombre (link al
  detalle), monto y `hh:mm` (`formatTime`). **Editar** (`Pencil`, 44 px): campo en línea, Enter o **Guardar** cambia el
  monto (`updatePrice`), Escape o **Cancelar** vuelve sin cambios, vacío o 0 no se guarda; el foco vuelve a Editar.
  **Borrar** (`Trash2`): confirmación (spec 43); al confirmar, `deletePrice`, "Precio de <producto> borrado" (3 s) y
  el foco a **Leer código** (o al buscador); Cancelar lo devuelve a Borrar. Borrar no borra el producto. Vacía: "Todavía no cargaste precios en
  esta visita."
- **Terminar:** `endVisit`; con precios va a la página del comercio con el `flash` "Cargaste N precios en <comercio>"; sin
  precios, a `/upload`. Salir de la pantalla, cerrar la app o recargar no la termina

### Calculadora de precio unitario (`/calculadora`)
- Herramienta independiente: no lee ni modifica productos, precios, carrito ni compras
- Magnitud fija por comparación: **Peso** (`g`, `kg`), **Volumen** (`ml`, `l`) o **Unidades** (`u`); al cambiarla, todas las unidades pasan a la de defecto (`g`, `ml`, `u`) y se conservan precios, cantidades y promos
- De **2 a 6 presentaciones**, cada una con nombre opcional, precio, cantidad y unidad
- Promoción opcional por presentación: NxM (3x2), % de descuento en la N-ésima unidad ("70% en la 2da" = la 2da cuesta 30 %), % de descuento directo; las promos asumen **lote completo** y muestran la leyenda "llevando N"
- Resultado en vivo normalizado a **$/kg**, **$/l** o **$/u**: la más conveniente en verde (todas las empatadas), `+X %` en las demás, "Completar datos" en las inválidas; hay ganador solo con al menos 2 válidas
- Cálculo en `lib/unit-price.ts` (`toBaseQuantity`, `lotOf`, `unitPrice`, `compare`), sin dependencias de React
- Cada cambio se guarda en `preciolocal_calculator`; "Nueva comparación" vuelve al estado inicial sin confirmar

### Layout y PWA
- **Shell** ([SPEC 19](specs/19-restyling-base-y-navegacion.md)): contenedor flex de alto `dvh`; el scroll es de `<main>`
- **Header** compacto en `primary-700`: logo y nombre (link a `/`), el botón de WhatsApp, la cuenta y, con productos en el carrito, el total como link
  a `/cart` (`aria-label="Carrito: N productos, total $X"`)
- **Compartir por WhatsApp** ([SPEC 30](specs/30-compartir-por-whatsapp.md), `WhatsAppButton`): link a `wa.me` fuera del
  link a `/`, en otra pestaña, con el mensaje y **siempre** la dirección de producción (`APP_URL`); no manda datos del
  usuario. Con productos en el carrito y menos de 430 px el nombre pasa a `sr-only` (`AppName`) y queda el logo; desde
  430 px se trunca si el total es muy largo
- **Vista previa del link** (Open Graph): `metadataBase` de producción, título, `APP_DESCRIPTION` y
  `opengraph-image.tsx` (estática; lo importante en el cuadrado central de 630 px). Sin `og:url` ni canonical: un link
  a otra página conserva su dirección. En la preview, `og:image` apunta a producción
- **Navegación**: en el celular, barra inferior de 6 pestañas de igual ancho (~62 px a 375 px; ícono sobre etiqueta de
  11 px): Buscar, Favoritos, Cargar, Carrito, Historial y Calcular ("Calculadora" no entraba, spec 39). Último
  hijo del layout (`order-last`, no `position: fixed`); desde `md` va arriba, debajo del header. La activa lleva
  `aria-current="page"`, color `primary-700` y una píldora `primary-100` detrás del ícono; en `/product/[id]` ninguna
- **Contador del carrito** (`CartBadge`) en amarillo sobre el ícono de su pestaña; "99+" si pasa de 99
- **Footer** solo desde `md`
- **Áreas seguras**: `viewportFit: 'cover'` y `env(safe-area-inset-*)` en el header y la barra inferior
- **DEV y LOCAL** ([SPEC 32](specs/32-identificar-version-dev.md)): fuera de producción cambian el nombre instalado
  ("DEV Changuito" / "LOCAL Changuito"), el título de la pestaña ("DEV · El Changuito", con `template` en la metadata),
  los íconos (colores invertidos y cinta) y el header, con la etiqueta `EnvBadge` al lado del nombre, dentro del link a
  `/` (`aria-label="El Changuito, versión DEV"`). La etiqueta se ve siempre: cede el nombre y, a 320 px con carrito, el
  logo. La vista previa del link y lo que se comparte son los de producción
- `/manifest.json` (route handler: `app/manifest.ts` cambiaría la dirección) con `display: standalone` → instalable
  desde el navegador; en producción su contenido no cambia. `theme-color` en `viewport` del layout. Dos íconos SVG por
  entorno (`any` y `maskable`) y, para el iPhone, `apple-icon.tsx` en PNG opaco. El link `apple-touch-icon` va en
  `icons.apple` de la metadata: con `icons` definido, Next no agrega solo el del archivo
- **No hay service worker**: la app no funciona offline sin conexión inicial (los datos sí persisten en localStorage)

---

## Puesta en Marcha

Requisitos: Node.js ≥ 24.

```bash
npm install        # primera vez (el postinstall copia el .wasm del lector a public/)
npm run dev        # next dev -p 4200 → http://localhost:4200
```

El puerto 4200 es el mismo que usaba la versión Angular: así se ven los datos que ya estaban en ese origen.

### Scripts

```bash
npm run dev        # Dev server (Turbopack, hot reload)
npm run build      # Build de producción (.next/)
npm start          # Sirve el build de producción en :4200
npm run lint       # ESLint
npm test           # Vitest (una pasada)
npm run test:watch # Vitest en modo watch
npm run sepa:etl   # ETL del SEPA: baja el ZIP del día y lo carga en Supabase (ver Base de precios SEPA)
npm run sepa:images # Imágenes de productos → sepa_imagenes (ver Base de precios SEPA)
```

### Solución de problemas

- **Puerto 4200 ocupado** — Windows PowerShell: `Get-Process node | Stop-Process -Force`; Mac/Linux: `lsof -ti:4200 | xargs kill -9`
- **Módulos rotos** — borrar `node_modules`, `.next` y `package-lock.json`, luego `npm install`
- **Datos viejos / de ejemplo** — DevTools → Application → Local Storage → borrar las claves `preciolocal_*`
- **`LayoutProps` no encontrado en `tsc`** — es un tipo global que genera Next: correr `npm run build` (o `npx next typegen`)
- **Build falla por `useParams`/`usePathname` fuera de Suspense o por `Date.now()` en prerender** — ver *Cache Components* en Arquitectura
- **PWA no se instala** — requiere HTTPS (automático en Vercel) y un `/manifest.json` válido
- **No aparece el botón del lector de códigos** — el navegador no tiene `getUserMedia`: pasa sin HTTPS (por ejemplo, abriendo la app
  desde otro equipo por la IP local). Para probar en el celular, usar la URL de preview de Vercel
- **"Sin permiso para usar la cámara"** — el permiso quedó bloqueado para el sitio: habilitarlo desde el candado de la
  barra de direcciones (Chrome) o en *Configuración → Safari → Cámara* (iPhone). Chrome también lo bloquea solo
  después de varios avisos cerrados sin responder
- **"No se pudo iniciar el lector"** — no cargó `/zxing_reader.wasm`: falta en `public/` (correr `npm install`, que
  ejecuta el `postinstall`) o falló la red
- **No aparece nada de Precios Claros** — faltan `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_ANON_KEY` (con
  esos nombres exactos: `…_PUBLISHABLE_KEY` no sirve). Se copian al código en el build: después de cargarlas en
  `.env.local` o en Vercel hay que volver a compilar o desplegar
- **"No se pudo consultar Precios Claros"** — sin conexión, o Supabase no responde (proyecto pausado, clave
  revocada): revisar la URL y la clave en *Project Settings → API*
- **`sepa:etl` da `ENOTFOUND db.<ref>.supabase.co`** — la conexión directa es solo IPv6: usar la cadena del *Session pooler*
- **`sepa:etl` da `SELF_SIGNED_CERT_IN_CHAIN`** — falta o cambió `supabase/prod-ca-2021.crt` (Project Settings → Database → SSL Configuration)
- **`sepa:etl` termina con "Más de 3 días sin precios nuevos"** — no hubo carga `ok` reciente: revisar los logs de
  la tarea programada (`%LOCALAPPDATA%\el-changuito\logs\sepa-etl-*.log`) y las filas de `sepa_cargas`
- **`sepa:etl` termina como `omitida — otra carga en curso`** — otra carga (la tarea programada u otra a mano) tiene
  el bloqueo: esperar a que termine; si el proceso murió, Postgres lo suelta al cerrarse la conexión
- **El workflow SEPA de GitHub falla con `package_show … respondió 403 Forbidden`** — el portal
  `datos.produccion.gob.ar` bloquea las IP de los runners (desde el 17/11/2026; desde una conexión argentina responde
  200 con el mismo código y `User-Agent`). Por eso el workflow está desactivado y la carga corre en la tarea
  programada local (ver *Build y Despliegue*). Una nube cualquiera (routines, Edge Functions, un VPS) probablemente
  reciba el mismo 403: hace falta una IP argentina
- **La tarea programada no corrió** — necesita la sesión de Windows iniciada (bloqueada sirve). Ver la última
  ejecución: `Get-ScheduledTask 'El Changuito - SEPA*' | Get-ScheduledTaskInfo`; correrla ya:
  `Start-ScheduledTask 'El Changuito - SEPA ETL'`. Si `npm` no se encuentra, Node tiene que estar en el `PATH` del
  usuario o del sistema (no en el perfil de PowerShell)
- **No llega el mail de la tarea** — el final del log del día dice por qué: "Sin aviso por mail: falta …" (correr
  `scripts\sepa\set-mail.ps1`) o "No se pudo mandar el mail: …" (contraseña revocada o cambiada, o el servidor
  rechaza al remitente: volver a correr `set-mail.ps1`). Revisar también la carpeta de spam; con un SMTP que no es
  el de la casilla del remitente, el dominio del remitente tiene que estar verificado en ese proveedor

---

## Base de precios SEPA (Supabase)

Precios de referencia de las grandes cadenas, de [Precios Claros (SEPA)](docs/features/06-precios-sepa.md). Detalle
completo, reglas y números medidos en la [SPEC 08](specs/08-base-sepa-supabase.md) (base y carga), la
[SPEC 09](specs/09-actualizacion-diaria-sepa.md) (carga diaria) y la [SPEC 13](specs/13-precios-por-sucursal-sepa.md)
(sucursales y precios por sucursal).

- **Uso desde la app:** solo lectura con la clave publishable de `sepa_productos`
  ([SPEC 10](specs/10-productos-con-codigo-de-barras.md)) y de `sepa_precios` + `sepa_banderas` para el precio de
  referencia ([SPEC 12](specs/12-precio-de-referencia-sepa.md)), y de `sepa_sucursales` +
  `sepa_precios_en_sucursales` para los comercios cercanos ([SPEC 15](specs/15-precios-y-comercios-cercanos.md))
- **Proyecto:** `bjzeknajhrbtormkuunj` (`https://bjzeknajhrbtormkuunj.supabase.co`); el MCP de `.mcp.json` sirve para
  consultar e inspeccionar, no para aplicar migraciones
- **Tablas** (`public`, RLS con lectura pública salvo `sepa_cargas`):

| Tabla | Contenido |
|---|---|
| `sepa_banderas` | Cadenas (`id` = `comercio-bandera`, p. ej. `10-1`), sucursales y fecha de la última carga |
| `sepa_productos` | EAN (GTIN-13), descripción, marca, presentación normalizada, cantidad de banderas con precio |
| `sepa_precios` | Mínimo, mediana y máximo por EAN × bandera, sucursales que lo informan |
| `sepa_sucursales` | Sucursal (`id` = `comercio-bandera-sucursal`, p. ej. `10-1-123`): nombre, tipo, dirección, barrio, localidad, provincia (`AR-C`), `lat`/`lng` (null si no son válidas) y `pos` |
| `sepa_precios_sucursal` | Por EAN × bandera: `precios` (distintos, de menor a mayor) e `indices` (uno por sucursal en el orden de `pos`: posición en `precios`, 0 = no informa) |
| `sepa_cargas` | Registro de cada ejecución: estado `ok` / `omitida` / `error`, conteos, omitidos y detalle |
| `sepa_imagenes` | Por EAN: `url` de la imagen (`null` = se buscó y no hay), `fuente` (`off` / `preciosclaros`) y `revisado`; sin clave foránea a `sepa_productos` (spec 17) |
| `user_records` | Datos de cada usuario (spec 21): `user_id`, `collection` (`products` / `prices` / `cart` / `purchases` / `settings`), `id`, `data` (JSON del registro), `deleted`, `modified_at` (dispositivo; gana el último) y `synced_at` (servidor; cursor). RLS: cada usuario lee, crea y modifica solo sus filas; sin delete. Trigger `user_records_touch`; `delete_my_account()` borra el usuario y sus filas en cascada |
| `groups` | Grupos (spec 22): `id`, `name` (1–40), `invite_code` (único) y `created_at`. RLS sin políticas ni permisos: solo las funciones |
| `price_votes` | Votos (spec 23): `group_id`, `owner_id` (autor), `price_id`, `voter_id`, `verdict` (`ok` / `no`), `amount` (monto votado, de `user_records`), `seen` ("¿Cuánto viste?", solo con `no`), `fingerprint` (huella del precio votado) y `created_at`. RLS sin permisos: solo las funciones `vote_price`, `unvote_price`, `group_prices` (con `votes`), `pending_validations` y `my_price_votes`. Cascada desde `group_members` |
| `group_members` | Integrantes (spec 22): `group_id`, `user_id` (único: un grupo a la vez; cascada al borrar la cuenta), `nickname` (1–30), `role` (`admin` / `member`), `share_prices` y `joined_at`. Trigger `group_members_after_delete` (nuevo administrador o grupo borrado). Funciones: `create_group`, `group_preview` (también `anon`), `join_group`, `my_group`, `rename_group`, `regenerate_invite`, `remove_member`, `set_nickname`, `set_share_prices`, `leave_group` y `group_prices` |

- **Storage** (spec 27): bucket **privado** `fotos-propias`, JPEG de hasta 300 KB (`file_size_limit` 307200,
  `allowed_mime_types` `image/jpeg`), un archivo por foto en `<user_id>/<id>.jpg`. Políticas en `storage.objects`
  para `authenticated`: leer, subir y borrar solo la carpeta propia (`storage.foldername(name)[1] = auth.uid()`);
  sin update (cada foto nueva es un archivo nuevo). Postgres no borra archivos de Storage: los borra la app antes
  de `delete_my_account`
- **Precio por sucursal** (spec 13): `sepa_precios_en_sucursales(eans, sucursales)` devuelve `ean`, `sucursal` y
  `precio` de cada producto en cada sucursal que lo informa; ignora lo que pase de 20 EAN y 40 sucursales. Arreglos
  por EAN × bandera en lugar de una fila por sucursal (serían 14 millones). `pos` se asigna en cada carga por
  `id_sucursal`, y sucursales y arreglos de una bandera se escriben juntos en la misma transacción: las sucursales
  se reemplazan enteras; los arreglos, solo si cambiaron (`is distinct from`), para no dejar cada día una copia
  muerta del tamaño de la tabla.
  Coordenadas válidas: latitud entre −56 y −21, longitud entre −74 y −53, distintas de 0
- **ETL:** `npm run sepa:etl` baja el ZIP más reciente del dataset `sepa-precios` a un temporal, lo lee en streaming
  (sin cargar ningún CSV entero), limpia, agrega y carga todo en **una sola transacción**. Opciones:
  `-- --file ruta.zip` (ZIP local), `-- --dry-run` (sin base, solo estadísticas), `-- --force` (saltea las reglas de fecha
  y el chequeo previo). La consulta a CKAN y la descarga se intentan hasta 4 veces (esperas de 1, 2 y 4 min)
- **Chequeo previo:** antes de descargar compara el `last_modified` del ZIP más reciente (UTC) con el `inicio` de la
  última carga `ok` de mayor `fecha_archivo`; si no es posterior, termina con "sin archivo nuevo" en segundos, sin
  bajar el ZIP y **sin fila** en `sepa_cargas`. No aplica con `--force`, `--file` ni `--dry-run`
- **Una carga a la vez:** `loadSepa` toma `pg_try_advisory_lock(hashtext('sepa_etl'))` antes de las reglas y lo
  suelta al terminar; si está tomado, registra `omitida` con "otra carga en curso". Necesita el *Session pooler*
  (el *Transaction pooler* no sostiene bloqueos de sesión)
- **Reglas de carga:** se omite un archivo más viejo que la última carga `ok` o de una fecha ya cargada (salvo
  `--force`); el **freno de seguridad** rechaza siempre un archivo con menos del 50 % de las filas de la última carga
  `ok`; una bandera que no viene conserva sus precios, sus sucursales y sus arreglos hasta 14 días
- **Más de 3 días:** si termina sin error pero la `fecha_archivo` más reciente con carga `ok` tiene más de 3 días
  (hora argentina), o no hay ninguna, sale con código 1 para que llegue el aviso. No aplica con `--dry-run`
- **Código de salida:** 0 con `ok`, `omitida` o "sin archivo nuevo"; 1 con `error`, descarga fallida (sin fila en
  `sepa_cargas`) o la regla de 3 días
- **Resumen:** si existe `GITHUB_STEP_SUMMARY`, agrega una tabla Markdown con el resultado, los números y la duración
  de descarga, lectura y carga, también si falla (`scripts/sepa/summary.ts`)
- **Números (02/11/2026):** 23 banderas, 75.216 productos, 236.058 precios; base de 98 MB; lectura ~2 min y carga
  3 a 6 min. El 04/11, en local, la lectura tardó ~3 min y la carga 8,5 a 10 min (~13 min en total)
- **Números con sucursales (16/11/2026, archivo del 15/11, en local):** 2.618 sucursales (1 sin coordenadas),
  237.562 arreglos con 21,8 millones de índices; `sepa_precios_sucursal` 73 MB, `sepa_sucursales` 1 MB, base de
  175 MB (freno de la spec 13: 300 MB) que no crece al repetir la carga; lectura 2 min 45 s con 820 MB de memoria y
  carga 7 min 25 s
- **Imágenes** (spec 17, `npm run sepa:images`, con `SUPABASE_DB_URL`): 1) lee en streaming el **export diario de
  Open Food Facts** (`en.openfoodfacts.org.products.csv.gz`, ~1,5 GB, separado por tabulaciones; no se guarda) con el
  `User-Agent` `ElChanguito/2.0 (https://elchanguito.vercel.app)`, y guarda `image_small_url` (200 px) de los EAN del
  catálogo, sin filtrar por país. No usa la API de búsqueda: tiene un límite global y devolvía 503 aun a un pedido
  cada 6,5 s; 2) a los EAN sin imagen les hace un `HEAD` a
  `imagenes.preciosclaros.gob.ar/productos/<ean>.jpg` (200 → URL; otro código → `null`), de mayor a menor cantidad
  de banderas, **hasta 5.000 por ejecución**, 5 a la vez, guardando de a 500. Un EAN no se vuelve a revisar hasta
  pasados 90 días; Open Food Facts reemplaza siempre al portal. Si el export no se puede leer entero (3 intentos), lo
  leído se guarda y las imágenes de Open Food Facts que ya estaban no se tocan. Resumen en consola y en `GITHUB_STEP_SUMMARY`; código 1 solo
  si no pudo conectarse a la base. Con el export (17/11/2026, en local, 10 min): 4,9 millones de filas leídas,
  8.569 productos del catálogo con imagen de Open Food Facts; con 3 ejecuciones del portal (15.000 EAN, los de más
  cadenas), 10.664 de 76.710 productos con imagen (13,9 %). El portal se termina de recorrer en unas 15 ejecuciones
- **Migraciones:** `npx supabase db push --linked` (requiere `npx supabase login` y `link` la primera vez)
- **Carga diaria:** tarea programada de Windows "El Changuito - SEPA ETL", todos los días a las 04:00 (carga el
  archivo publicado el día anterior); el workflow `SEPA` de GitHub Actions está desactivado por el 403 del portal
  (ver *Build y Despliegue*). A mano sigue funcionando `npm run sepa:etl`, y el bloqueo evita que pise a la tarea

---

## Convenciones del Código

- **TypeScript strict** completo; alias `@/*` → `src/*`
- Páginas en `src/app/<ruta>/page.tsx`; componentes compartidos en `src/components/` (PascalCase, `export default`);
  lógica sin UI en `src/lib/`
- Componentes de página con `'use client'`; los `page.tsx` que necesiten `Suspense` quedan como Server Component y
  envuelven a un componente cliente colocado al lado (ver `product/[id]/`)
- Formularios controlados con `useState`; inputs con `id` + `<label htmlFor>`; números del store con `NumberInput`
- Formato siempre con `src/lib/format.ts` (nunca `toFixed` para mostrar)
- Tailwind exclusivamente para estilos; clases reutilizables en `globals.css` (`@layer components`): `.btn-primary`, `.btn-secondary`, `.card`, `.input-field`, `.list-row` (fila tocable de una lista)
- Íconos siempre de `lucide-react`, con `aria-hidden="true"`; un botón de solo ícono lleva `aria-label`. Sin emojis ni
  símbolos (✕ ✓ ←) como ícono. Excepciones en SVG propio: `Logo` y el logo de WhatsApp (lucide no trae marcas)
- Toque mínimo de 44 px (`min-h-11`) en botones, pestañas y botones de solo ícono; texto sobre blanco no más claro que `gray-500`
- Grids responsivos: `grid-cols-1 md:grid-cols-2 lg:grid-cols-3`
- Comentarios de sección en el código con el estilo `// ── Título ─────`
- Textos de UI y comentarios en español
- Tests `*.test.ts` junto al módulo que prueban
- Finales de línea LF (forzado por `.gitattributes`)

### Agregar una página nueva

1. Crear `src/app/<nombre>/page.tsx` con `'use client'`
2. Agregar el link en `LINKS` de `src/components/NavBar.tsx`
3. Si necesita datos nuevos: modelo en `models.ts`, clave `preciolocal_*` y default en `storage.ts`, campo + acciones
   en `store.ts` y su línea en la suscripción de persistencia, con tests en `store.test.ts`

### Checklist de calidad

- [ ] `npm run lint`, `npm test` y `npm run build` sin errores ni warnings
- [ ] Responsive en móvil (375 px sin scroll horizontal)
- [ ] Validaciones de formularios completas
- [ ] Accesibilidad básica (labels, `aria-*` en botones de solo ícono)

---

## Configuración de Estilos

Tokens en `@theme` de `src/app/globals.css` ([SPEC 19](specs/19-restyling-base-y-navegacion.md)):

| Token | Hex | Uso |
|---|---|---|
| `primary-50` | `#f7f3fb` | Hover de filas, fondo de `.btn-secondary` |
| `primary-100` | `#ede4f6` | Píldora de la pestaña activa |
| `primary-200` | `#dbc9ec` | Focus ring de inputs |
| `primary-500` | `#8253b3` | Borde de input en focus |
| `primary-700` | `#5b2a86` | **Color de marca** (header, botones, pestaña activa, `theme_color` PWA) |
| `primary-800` | `#48216b` | Hover de `.btn-primary` |
| `primary-900` | `#371a52` | `active` de `.btn-primary`, aviso de Buscar |
| `accent-400` | `#ffd23f` | **Acento** (amarillo cartel): logo, contador del carrito y, en DEV y LOCAL, etiqueta e íconos |
| `gray-50` | `#faf8fc` | Fondo de la app, `background_color` PWA |
| `gray-200` | `#e7e2ee` | Bordes de tarjetas |
| `gray-500` | `#6f6780` | Texto secundario (el más claro permitido sobre blanco) |
| `gray-900` | `#1f1630` | Texto principal (tinta) |

- La escala `gray-*` de Tailwind está **redefinida** con neutros apenas violáceos: `text-gray-*`, `bg-gray-*` y
  `border-gray-*` ya usan los de la marca
- **El amarillo es de marca, no de estado**: los avisos siguen en ámbar. Texto sobre amarillo en `gray-900`
- Verde, rojo, azul y ámbar (más barato, más caro, igual, completar precio) son los de Tailwind, sin cambios
- **Tipografía** con `next/font/google` (archivos servidos desde el propio dominio): **Rubik** en `h1`–`h3` y con
  `font-display`; **Nunito Sans** en el resto (`--font-sans`). Cifras tabulares en toda la app
- Formas: `.card` con `rounded-2xl`; botones e inputs con `rounded-xl` y 44 px de alto; inputs con texto de 16 px
  (regla global, para que el iPhone no haga zoom al enfocarlos)
- Ningún hex de marca en componentes: en SVG se usa `var(--color-primary-700)` (ver `PriceChart`). Excepción:
  `opengraph-image.tsx` y `apple-icon.tsx`, que se dibujan sin CSS

---
## Build y Despliegue

- **CI** — `.github/workflows/ci.yml` (Node 24): `npm ci → lint → test → build` en cada push a `main`/`dev` y en cada PR
- **SEPA en una PC local (vigente desde el 21/11/2026)** — el portal `datos.produccion.gob.ar` responde **403** a
  los runners de GitHub Actions desde el 17/11/2026, así que la carga corre en una PC con IP argentina que queda
  encendida, con dos tareas programadas de Windows del usuario:

| Tarea | Cuándo | Qué corre | Estado |
|---|---|---|---|
| El Changuito - SEPA ETL | Todos los días, 04:00 | `npm run sepa:etl` | Habilitada |
| El Changuito - SEPA imagenes | Domingos, 06:00 | `npm run sepa:images` | Deshabilitada: el workflow de imágenes de GitHub funciona; de reserva |

  - Las registra (o actualiza) `scripts/sepa/install-tasks.ps1`; con `-EnableImages` deja habilitada también la de
    imágenes: `powershell -NoProfile -ExecutionPolicy Bypass -File scripts\sepa\install-tasks.ps1 [-EnableImages]`
  - Las dos llaman a `scripts/sepa/run-local.ps1 -Script <sepa:etl|sepa:images>`, que corre el script en el repo
    con las variables de `.env.local` (`SUPABASE_DB_URL`) y guarda un log por día en
    `%LOCALAPPDATA%\el-changuito\logs\<sepa-etl|sepa-images>-AAAA-MM-DD.log` (se borran a los 30 días)
  - Despiertan la PC si está suspendida y, si estaba apagada, corren apenas se prende; límite de 1 hora y nunca dos
    a la vez. Necesitan la sesión de Windows iniciada
  - **Aviso por mail de cada corrida**, salga bien o mal: `run-local.ps1` manda a `elchanguito.app@gmail.com` un
    mail con asunto `[El Changuito] SEPA ETL: <ok | omitida | sin archivo nuevo | FALLÓ> · dd/mm/aaaa hh:mm` y la
    salida de la corrida en el cuerpo. `FALLÓ` es cualquier código distinto de 0 (403 del portal, error de carga,
    regla de "más de 3 días")
  - **Servidor SMTP genérico**, configurado una vez con `scripts/sepa/set-mail.ps1` en una ventana de PowerShell
    propia (`Get-Credential` abre el cuadro de la contraseña). Por defecto Gmail (`smtp.gmail.com:587`, usuario y
    remitente `elchanguito.app@gmail.com`, con una **contraseña de aplicación** de myaccount.google.com/apppasswords,
    que pide verificación en dos pasos); con `-SmtpHost`, `-Port`, `-User`, `-From` y `-To`, cualquier otro (Brevo,
    Mailgun, SendGrid o el del proveedor de internet), `-NoAuth` sin usuario y `-NoSsl` sin STARTTLS. **Solo
    STARTTLS (587 o 25)**: `System.Net.Mail` no soporta el TLS directo del 465. Manda un mail de prueba y solo si
    sale guarda servidor, puerto, remitente, destinatario y credencial en `%LOCALAPPDATA%\el-changuito\mail.xml`,
    con la contraseña cifrada con DPAPI (solo la lee ese usuario en esa PC; nada en el repo). Sin ese archivo no
    hay mail y el log lo dice; si el envío falla, queda "No se pudo mandar el mail: …" en el log y el código de
    salida no cambia
  - Los `.ps1` se guardan en **UTF-8 con BOM**: sin BOM, PowerShell 5.1 los lee como ANSI y rompe los acentos
  - A mano: `Start-ScheduledTask 'El Changuito - SEPA ETL'`, o `npm run sepa:etl` como siempre
- **SEPA en GitHub Actions (desactivado)** — `.github/workflows/sepa.yml` (Node 24): `npm ci → npm run sepa:etl` con
  el secret `SUPABASE_DB_URL`. Desactivado con `gh workflow disable sepa.yml` (el archivo queda igual); si el portal
  vuelve a responderles a los runners, se reactiva con `gh workflow enable sepa.yml` y se deshabilita la tarea local
  - Programado a las **15:30 y 21:30 hora argentina** (`30 18` y `30 0` UTC; el portal publica ~13:20). Los cron
    solo corren desde `main`; la segunda corrida suele terminar en segundos con "sin archivo nuevo"
  - A mano: *Actions → SEPA → Run workflow*, con la opción `force` para volver a cargar un archivo ya cargado
  - `concurrency: sepa` sin cancelar y `timeout-minutes: 30`; el resumen de cada ejecución queda en el *job summary*
  - Si falla, GitHub manda un mail a quien modificó por última vez el `cron`. Un repo público con 60 días sin
    actividad desactiva los workflows programados: reactivarlos desde *Actions*
- **SEPA imágenes** — `.github/workflows/sepa-images.yml` (Node 24): `npm ci → npm run sepa:images` con el secret
  `SUPABASE_DB_URL`; los **domingos a las 06:00 hora argentina** (`0 9 * * 0` UTC) y a mano (*Actions → SEPA
  imágenes → Run workflow*, para adelantar el recorrido del portal); `concurrency: sepa-images` sin cancelar y
  `timeout-minutes: 60`. **Sigue funcionando desde GitHub** (corrida a mano del 21/11/2026: 173 imágenes del portal,
  0 sin respuesta): `imagenes.preciosclaros.gob.ar` no bloquea a los runners. Ese portal responde **403 cuando la
  imagen no existe** (y 200 cuando existe), así que un 403 ahí no es un bloqueo. Si algún día el workflow falla por
  el portal o deja de encontrar imágenes, `gh workflow disable sepa-images.yml` y
  `Enable-ScheduledTask 'El Changuito - SEPA imagenes'` (o `install-tasks.ps1 -EnableImages`)
- **Vercel** — proyecto `elchanguito`, repo `cgermanmr/SmartList`; **`main` → producción** (https://elchanguito.vercel.app), `dev` y PRs → URL de preview automática
  - El build necesita `VERCEL_ENV` (spec 32): dejar encendida *Settings → Environment Variables → Automatically expose
    System Environment Variables*. Si falla con "No se conoce el entorno de Vercel…", está apagada. Sin ella y sin
    `VERCEL`, producción saldría como LOCAL: mirar la preview de `dev` antes de mergear a `main`
  - Un build de otro entorno en la computadora: `VERCEL=1 VERCEL_ENV=production npm run build` (y lo mismo con `npm start`)
- Flujo: rama por spec desde `dev` → merge a `dev` (preview) → merge `dev` → `main` (producción)
- **Cuenta (spec 21), configuración de Auth en `supabase/config.toml`** (se aplica con `npx supabase config diff` y
  `npx supabase config push`): Site URL `https://elchanguito.vercel.app`; Redirect URLs `http://localhost:4200/**`,
  la de producción y la preview de `dev` (`elchanguito-git-dev-cgermanmrs-projects.vercel.app`; **sin comodines**:
  cualquiera puede crear en Vercel un proyecto cuyo dominio encaje y recibir el código del login); código de 6
  dígitos; Google con el cliente web del proyecto "El Changuito" de Google Cloud (cuenta `elchanguito.app@gmail.com`,
  app **en producción**, redirect `https://bjzeknajhrbtormkuunj.supabase.co/auth/v1/callback`). Los secretos van en
  `supabase/.env` (ignorado), que la CLI lee sola: `SUPABASE_AUTH_EXTERNAL_GOOGLE_SECRET`. **Pendiente:** SMTP propio
  (sin él, Supabase manda el mail en inglés, solo con el link y solo a miembros de la organización, y el plan
  gratis no deja cambiar las plantillas); con él se descomentan las plantillas de `supabase/templates/`
- Supabase: `NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_ANON_KEY` cargadas **a mano** en Vercel
  (*Settings → Environment Variables*), no con la integración del Marketplace, que crearía un proyecto nuevo; en
  local, `.env.local` (ignorado por git). La clave es la **publishable** (`sb_publishable_…`), la que Supabase
  recomienda hoy; la variable conserva el nombre `ANON_KEY`
- Variables de entorno (plantilla en `.env.example`):

| Variable | Dónde | Uso |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Vercel y `.env.local` | App: lectura del catálogo y los precios SEPA (specs 10 y 12) |
| `SUPABASE_DB_URL` | `.env.local` (lo usan las tareas programadas) y secret de GitHub Actions | ETL SEPA: cadena del *Session pooler* (puerto 5432). **Nunca** con prefijo `NEXT_PUBLIC_` |

- El build no necesita cargar ninguna variable de entorno (`VERCEL` y `VERCEL_ENV` las pone Vercel): sin las de Supabase, la app funciona sin el catálogo

### Instalar en el móvil

- **Android (Chrome)**: menú ⋮ → "Instalar app"
- **iPhone (Safari)**: Compartir → "Agregar a pantalla de inicio"

---

## Deuda Técnica Conocida

- `localStorage` sin cifrado ni validación de esquema (salvo la calculadora); la sincronización entre dispositivos
  necesita cuenta (spec 21).
- Sin tests de componentes ni end-to-end (solo lógica pura en `src/lib`).
- Sin service worker.
- `alert()` / `confirm()` nativos en carrito y detalle.

---

## Roadmap

Fases técnicas en [`docs/roadmap.md`](docs/roadmap.md). Features planificados (calculadora de precio unitario,
comparación por comercio, lista compartida, promociones de comercios, pedidos a comercios), su priorización y
prerrequisitos en [`docs/README.md`](docs/README.md). Ideas sin analizar en [`docs/ideas.md`](docs/ideas.md).

---

## Estado Actual

- [x] Búsqueda y filtrado de productos en tiempo real
- [x] Carga de precios y de productos nuevos con validación
- [x] Detalle de producto con estadísticas, gráfico de tendencia e historial editable
- [x] Carrito con cantidades/precios editables y comparación contra última compra
- [x] Checkout con medio de pago y registro automático de precios pagados
- [x] Historial de compras con recarga al carrito (reemplazar/combinar)
- [x] Calculadora de precio unitario con promociones y última comparación guardada
- [x] Persistencia en localStorage
- [x] PWA instalable (manifest)
- [x] Next.js 16 + Vercel con CI (lint, tests, build)
- [ ] Service worker / modo offline
- [x] Base de precios SEPA en Supabase con carga manual (`npm run sepa:etl`)
- [x] Actualización diaria del SEPA (spec 09); desde el 21/11/2026 en una tarea programada local, por el 403 del portal a GitHub Actions
- [x] Sucursales y precios por sucursal en la base SEPA (spec 13)
- [x] Productos con código de barras, marca y presentación; búsqueda y vínculo con el catálogo SEPA (spec 10)
- [x] Lector de códigos de barras con la cámara en Buscar, Cargar precio y Agregar producto (spec 11)
- [x] Precio de referencia SEPA por cadena en Buscar, el lector, el detalle y el carrito (spec 12)
- [x] Carrito agrupado por comercio con checkout por comercio (spec 14)
- [x] Agregar al carrito desde el catálogo sin dar de alta el producto; categoría opcional (spec 18)
- [x] Precios y comercios cercanos con ubicación o localidad en Buscar, el detalle y el carrito (spec 15)
- [x] Restyling: paleta berenjena y amarillo, Rubik + Nunito Sans, íconos de lucide y barra de navegación inferior (spec 19)
- [x] Mapa del comercio con la ruta para llegar y recorrido del carrito (spec 16)
- [x] Imágenes de productos por EAN (Open Food Facts y portal Precios Claros) con marcador de inicial (spec 17)
- [x] Panel de gasto mensual por cadena o comercio y por medio de pago, desde Historial (spec 03)
- [x] Lista de comercios cercanos por distancia con su mapa, desde la barra de ubicación (spec 20)
- [x] ¿Dónde conviene el carrito? Comparación contra las sucursales cercanas o las cadenas y "Pasar todo" (spec 25)
- [x] Comercios cercanos en el lector, producto propio sin salir de Buscar y "¿Cuánto sale acá?" (spec 24)
- [x] Buscador fijo arriba en Buscar, sin título a la vista ni mensaje sin propios (spec 29)
- [x] Cargar precio en el comercio: comercio por GPS o a mano, cualquier producto sin darlo de alta antes y
  `Price.storeRef`; precios propios en Comercios cercanos (spec 26)
- [x] Cuenta optativa con Google o código por mail y sincronización de los datos con Supabase (spec 21)
- [x] Fotos propias de los productos: comprimidas, en el teléfono y con cuenta en un bucket privado; "Solo la ves
  vos" (spec 27)
- [x] Grupos con link de invitación y precios compartidos en Comercios cercanos, "¿Cuánto sale acá?" y el detalle
  (spec 22)
- [x] Validación de los precios del grupo: "Está bien" / "No coincide", Validado y Dudoso (los Dudosos no cuentan
  como el más barato), página "Por validar" y los votos en el historial del autor (spec 23)
- [x] Compartir la app por WhatsApp desde el header y vista previa del link con imagen (spec 30)
- [x] Compartir por WhatsApp el carrito, un comercio o una compra, con un link que muestra la lista y la carga (spec 31)
- [x] Versiones DEV y LOCAL distinguibles por nombre, ícono, título y etiqueta en el header; ícono PNG para el iPhone
  (spec 32)
- [x] Cargar a mano, al cargar un precio, un producto que no aparece: nombre, código, marca, presentación, categoría y
  foto (spec 34)
- [x] Dirección con sugerencias y punto en el mapa de un comercio nuevo, en Cargar precio y en el carrito (spec 35)
- [x] Eliminar desde su detalle un producto sin código de barras y sin compras, también en los demás dispositivos (spec 33)
- [x] Origen de cada producto (Precios Claros o a mano): Cambiar y Quitar vínculo solo en los cargados a mano (spec 36)
- [x] Productos favoritos: estrella en Buscar, el catálogo, el lector y el detalle; los favoritos primero en Buscar
  (spec 37)
- [x] Comercios cercanos por precio: los precios propios sin punto en el mapa entran en el orden y "Desde $X" cuenta
  los propios y los del grupo dentro del radio (spec 38)
- [x] Página Favoritos en su propia pestaña, con filtro; "Calculadora" pasa a "Calcular" en la
  barra (spec 39)
- [x] Mis aportes desde Cuenta: comercios, productos y precios propios; página de cada comercio con sus productos;
  editar (también juntar dos) o eliminar un comercio cargado a mano (spec 40)
- [x] Cargar en un comercio: un producto tras otro (leer, buscar o a mano) con el comercio fijo, último precio acá y el
  de Precios Claros en la sucursal, reemplazo del precio de hoy y la lista de la visita con editar y borrar;
  la visita sobrevive a una recarga (spec 41)
- [x] Editar productos cargados a mano (nombre, marca, presentación, categoría y foto) y editar el monto, el día y el
  comercio de cualquier precio o borrarlo, desde Mis aportes, la página del comercio y el detalle (spec 42)
- [x] Eliminar una compra entera desde Historial (los precios que registró quedan) y confirmación en lugar de Deshacer
  en todos los borrados (spec 43)
- [ ] Supabase: tiempo real (Fase 2)

---

## Documentación

- Este archivo describe **lo que existe hoy**. Al implementar un feature, actualizar *Funcionalidades* y *Estado Actual*.
- [`docs/`](docs/README.md) contiene **lo que viene**: roadmap, un archivo por feature e ideas.
- [`specs/`](specs/) contiene una spec por cambio, con alcance, decisiones y criterios de aceptación.
- `README.md` queda como presentación breve para GitHub.
