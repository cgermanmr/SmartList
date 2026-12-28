# Estructura del proyecto

Qué hay en cada carpeta y archivo de El Changuito. Leer para ubicar dónde vive algo o antes de crear un archivo
nuevo. Al agregar, mover o borrar un archivo, actualizar este árbol.

```
.github/workflows/ci.yml        # lint + test + build en cada push a main/dev y en cada PR
.github/workflows/sepa.yml      # ETL del SEPA: 15:30 y 21:30 hora argentina y a mano (opción force); desactivado
                                #   desde el 21/11/2026 (403 del portal), ver scripts/sepa/CLAUDE.md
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
│                               #   20261124000000_validacion_endurecer.sql (huella del precio votado, spec 23),
│                               #   20261211000000_comercios.sql (comercios, equipo, cambios y funciones del admin, spec 44),
│                               #   20261212000000_comercios_aprobar_version.sql (Aprobar solo los datos vistos, spec 44),
│                               #   20261213110739_filtro.sql (fotos, textos, buckets y permiso de fotos, spec 45),
│                               #   20261213110740_filtro_nombre.sql (el nombre exige el veredicto; va después de
│                               #   desplegar la función, spec 45),
│                               #   20261228000000_filtro_seguridad.sql (rechazos de quien sale, el rechazo del nombre
│                               #   manda y reservas de los límites, spec 45),
│                               #   20261228000001_filtro_suspension_fuera.sql (las decisiones sobre fotos de quien
│                               #   ya salió también cuentan, spec 45)
├── functions/                  # Edge Functions (Deno; fuera de tsconfig y ESLint salvo _shared/)
│   ├── filtro/index.ts         # Filtro de fotos y textos (spec 45): /foto, /texto y /decidir; omni-moderation y Claude
│   └── _shared/filtro-reglas.ts # Lógica pura del filtro con tests (filtro-reglas.test.ts): combinación de capas,
│                               #   validaciones, día de Argentina, prompts y esquemas de salida de Claude
└── prod-ca-2021.crt            # Certificado público de Supabase para la conexión SSL
public/
├── icon.svg                    # Ícono de la app y favicon (changuito amarillo sobre berenjena)
├── icon-maskable.svg           # El mismo dibujo en el 60 % central, con el fondo a sangre (purpose maskable)
├── icon-dev.svg, icon-local.svg # Los de DEV y LOCAL (spec 32): colores invertidos y cinta con el texto en trazos
├── icon-dev-maskable.svg, icon-local-maskable.svg # Los mismos para el recorte redondo
└── icon-comercio*.svg          # Changuito Comercios (spec 44): changuito berenjena sobre amarillo; -maskable, -dev y -local
                                #   (cinta en tinta)
src/
├── app/                        # App Router: cada carpeta = ruta, page.tsx = página
│   ├── layout.tsx              # Raíz mínima (spec 44): html, body, fuentes de next/font, metadata (con Open Graph e
│   │                           #   íconos) y viewport; sin header ni manifest
│   ├── apple-icon.tsx          # apple-touch-icon: PNG de 180 × 180 del entorno (ImageResponse, en el build; spec 32)
│   ├── manifest.json/route.ts  # Manifest de la PWA según el entorno, estático (spec 32)
│   ├── opengraph-image.tsx     # Imagen de la vista previa del link (1200 × 630, ImageResponse, en el build; spec 30)
│   ├── globals.css             # Tailwind v4 + @theme (primary, accent, gray, fuentes) + @layer components
│   ├── (consulta)/             # Grupo de rutas de El Changuito (spec 44; el paréntesis no va en la URL)
│   │   ├── layout.tsx          # Header (Logo, AppName, WhatsAppButton, CartSummary), NavBar, <StoreHydrator>{children},
│   │   │                       #   SyncManager, footer (desde md) y manifest /manifest.json
│   │   ├── page.tsx            # Buscar
│   │   ├── upload/             # page.tsx (Suspense) + UploadForm.tsx (useSearchParams): tabs cargar precio /
│   │   │                       #   agregar producto; ?tab=producto&ean=… abre agregar producto completado;
│   │   │                       #   PriceForm.tsx: pestaña Cargar precio (spec 26) y ?tab=precio&ean=…&monto=…
│   │   ├── product/[id]/       # page.tsx (Suspense) + ProductDetail.tsx (useParams); vincular con el catálogo
│   │   ├── cart/page.tsx       # Carrito y checkout con medio de pago
│   │   │                       #   compartido/ (spec 31): page.tsx (vista previa, lee location.hash) + LoadDialog.tsx
│   │   │                       #   (Combinar / Reemplazar) + InstalledAppNotice.tsx (Copiar link en el iPhone)
│   │   ├── purchases/page.tsx  # Historial de compras, Repetir compra, tarjeta del gasto del mes (link a /gastos)
│   │   ├── gastos/page.tsx     # Panel de gasto mensual: selector de mes, resumen, gráfico y desgloses
│   │   ├── calculadora/page.tsx # Calculadora de precio unitario
│   │   ├── favoritos/page.tsx  # Favoritos (spec 39): filtro y ProductCard de cada favorito; desmarcar la saca sin aviso
│   │   ├── cuenta/             # page.tsx (sesión, estado de la sincronización, sección Grupo y Por validar (N), fila Mis
│   │   │                       #   aportes, sección Comercio y Administración (spec 44), cerrar sesión, borrar la cuenta)
│   │   ├── grupo/              # page.tsx (estados: sin Supabase, sin sesión, cargando, error) + CreateGroup.tsx
│   │   │                       #   (sin grupo) + GroupView.tsx (nombre, Por validar (N), invitar, integrantes, apodo,
│   │   │                       #   Compartir mis precios, salir); unirse/: page.tsx (Suspense) + JoinGroup.tsx
│   │   │                       #   (useSearchParams); validar/page.tsx: Por validar (spec 23)
│   │   ├── mis-aportes/        # Mis aportes (spec 40): page.tsx (pestañas con contador, aviso de flash, modales de editar
│   │   │                       #   producto y precio: spec 42) + StoresTab.tsx, ProductsTab.tsx (Editar en los cargados a
│   │   │                       #   mano), PricesTab.tsx (Editar y Borrar) y ui.tsx (BackLink, FilterField, OriginPill,
│   │   │                       #   EmptyList, ShowMore, ROW_ICON_BUTTON, ROW_DELETE_BUTTON); comercio/: page.tsx (Suspense)
│   │   │                       #   + StorePage.tsx (useSearchParams: ?k=<storeKey>; encabezado, Editar, Mapa, Eliminar,
│   │   │                       #   productos desplegables con Editar y Borrar en cada precio y Editar producto; el aviso y
│   │   │                       #   borrar precios viven en la página) + EditStoreDialog.tsx (OtherStoreForm con initial,
│   │   │                       #   juntar, aviso del grupo)
│   │   ├── cargar-en/          # Cargar en un comercio (spec 41): page.tsx (Suspense) + LoadVisit.tsx (useSearchParams:
│   │   │                       #   ?ean=&monto=; sin visita, PriceStorePicker; con visita, VisitBar fija, producto, contexto
│   │   │                       #   del precio, Precio y Guardar, avisos) + VisitList.tsx (Cargados ahora: Editar en línea
│   │   │                       #   y Borrar con confirmación)
│   │   └── privacidad/page.tsx # Qué se guarda, dónde y cómo borrarlo (Server Component)
│   ├── comercio/               # Changuito Comercios (spec 44): layout.tsx (encabezado amarillo, MerchantProvider, menú,
│   │                           #   manifest y theme propios), MerchantContext.tsx (sesión y comercio; useRefreshOnShow),
│   │                           #   MerchantGate.tsx (sin Supabase, sin sesión, error, sin comercio), MerchantNav.tsx
│   │                           #   (Inicio, Local, Equipo y Fotos solo para el dueño), MerchantStoreName.tsx, page.tsx
│   │                           #   (Inicio) + RequestStore.tsx (solicitud) + MerchantHome.tsx (estado y avisos del
│   │                           #   dueño), MerchantStoreForm.tsx (datos, punto en el mapa y nombre por el filtro),
│   │                           #   apple-icon.tsx, manifest.json/route.ts (buildMerchantManifest); local/: page.tsx +
│   │                           #   LocalView.tsx (datos, Editar, Enviar de nuevo, Cancelar, Dar de baja); equipo/: page.tsx
│   │                           #   + TeamView.tsx (invitación, integrantes, Sacar, Puede subir fotos, apodo, Salir);
│   │                           #   fotos/: page.tsx + PhotosView.tsx (spec 45: Por revisar, Publicadas, Retiradas);
│   │                           #   unirse/: page.tsx (Suspense) + JoinMerchant.tsx (useSearchParams: ?c=<código>)
│   ├── admin/                  # Administración (spec 44): layout.tsx (noindex), page.tsx (sin sesión, sin acceso) +
│   │                           #   AdminPanel.tsx (Solicitudes, Cambios por revisar, Comercios; motivo, asignar dueño,
│   │                           #   baja definitiva; Fotos publicadas, spec 45) + FilterTester.tsx (Probar el filtro)
│   └── not-found.tsx           # Redirige a /
├── assets/                     # Rubik-SemiBold.ttf (OFL, Rubik-OFL.txt) para opengraph-image: el build no la descarga
├── components/
│   ├── AppName.tsx             # "El Changuito" en el header; con carrito y menos de 430 px, sr-only (spec 30)
│   ├── EnvBadge.tsx            # Etiqueta DEV / LOCAL del header; nada en producción (spec 32); onAccent: sobre amarillo
│   ├── SignInForm.tsx          # Entrar con Google o mail → código de 6 dígitos; redirectTo, title (en /cuenta, /grupo/unirse
│   │                           #   y /comercio)
│   ├── AppleIconImage.tsx      # appleIcon({ background, color, band }): el PNG del iPhone de El Changuito y de Comercios
│   ├── MerchantStatusBadge.tsx # Etiqueta de estado del comercio con ícono y texto (spec 44); TONE_CLASS y TONE_ICON
│   ├── FilterBadge.tsx         # Veredicto del filtro (estado de una foto o de un texto) con ícono y texto (spec 45)
│   ├── MerchantPhotoCard.tsx   # Una foto de un comercio (spec 45): Aprobar, Rechazar o Retirar con motivo y confirmación
│   ├── useMyMerchantStore.ts   # Hook: el comercio propio en /cuenta; se vuelve a pedir al mostrarse (spec 44)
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
│   ├── AccountButton.tsx       # Ícono de cuenta del header (inicial con sesión; punto ámbar si falla hace > 1 h); onAccent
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
│   ├── AddressField.tsx        # Campo Dirección con sugerencias de Georef (combobox en el flujo, no flotante); required
│   │                           #   y errorId (spec 44)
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
    ├── merchant.ts             # Comercio (spec 44): tipos, RUBROS, MAX_MERCHANT_MEMBERS, validaciones (teléfono, CUIT con
    │                           #   dígito verificador, apodo, punto), formulario (validateMerchantForm), estado
    │                           #   (canEditStore, canInvite, statusLabel, statusText), links (invitación, WhatsApp,
    │                           #   OpenStreetMap), merchantErrorMessage y las llamadas a la base (merchantCall); spec 45:
    │                           #   normalizeStoreName, setMemberPhotoUpload y myMerchantPhotos
    ├── merchant-admin.ts       # Administración (spec 44): isAdminUser, AdminStore, AdminChange, changedFields,
    │                           #   adminSections, adminActions, validReason, filterFlags (spec 45) y las llamadas admin_*
    ├── filtro.ts               # Filtro (spec 45): tipos, REJECT_REASONS, textos de estados y autores, filterPhoto,
    │                           #   filterText, decidePhoto (Edge Function) y URLs de las fotos (firmadas y públicas)
    ├── group.ts                # Grupos (spec 22): tipos, funciones puras (defaultNickname, validaciones, inviteUrl,
    │                           #   groupErrorMessage, groupPriceFromRow, latestGroupPrices, groupPricesNear,
    │                           #   groupPriceNote, pendingPriceFromRow), llamadas a las funciones de la base,
    │                           #   getGroupPrices (caché 5 min) y los votos (votePrice, unvotePrice,
    │                           #   fetchPendingValidations, fetchOwnPriceVotes; spec 23)
    ├── price-validation.ts     # Validación (spec 23): tipos, priceValidation, myVote, validationSummary,
    │                           #   pendingValidations, votesFromJson, ownVotesByPrice
    ├── app-env.ts              # Entorno del build (spec 32): resolveAppEnv (lo usa next.config.ts), APP_ENV, envLabel,
    │                           #   installName, pageTitle, iconPath y buildManifest; merchantInstallName,
    │                           #   merchantIconPath y buildMerchantManifest (Changuito Comercios, spec 44)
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
