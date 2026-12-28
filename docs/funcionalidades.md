# Funcionalidades

Qué hace hoy cada pantalla de El Changuito: textos, estados, avisos y comportamiento. Leer la sección de una pantalla
antes de cambiarla. Al implementar un feature, actualizar su sección y *Estado actual*.

## Búsqueda (`/`)
- **Orden y buscador fijo** ([SPEC 29](../specs/29-buscador-fijo-en-buscar.md)): sin título a la vista (el `<h1>` es
  `sr-only`; el campo dice "Buscar productos" como placeholder), la barra de ubicación, el buscador y los
  resultados. El buscador (campo + lector) es `sticky` arriba de `<main>` (`-top-6`, por su `py-6`) con el fondo de la
  app. Con puntero táctil, al enfocar el campo o al escribir la primera letra la página sube de golpe hasta dejarlo
  arriba (solo hacia abajo), para que el teclado no tape los resultados; mientras hay texto, el área de resultados
  tiene `min-h-dvh` para que siempre se pueda subir. En la computadora no se mueve
- **Favoritos** ([SPEC 37](../specs/37-productos-favoritos.md)): estrella (`FavoriteButton`, 44 px, `aria-pressed`,
  `aria-label="Favorito: <nombre>"`; contorno `gray-500`, marcada rellena en `primary-700`) a la derecha del nombre en
  cada tarjeta propia, en cada fila de **En Precios Claros** (hermana del botón de la fila) y en la oferta del lector.
  Marcar guarda `favoriteAt` (ISO) y desmarcar borra el campo (`toggleFavorite`), sin aviso. En el catálogo,
  `favoriteSepa` marca el propio con ese EAN o lo crea con `productFromSepa` (origen `'sepa'`) ya marcado, en un solo
  `set`, sin carrito ni aviso: sale de **En Precios Claros**. Una sola lista sin títulos, con el buscador vacío o con
  texto: los favoritos que coinciden primero (del último marcado al primero, `splitFavorites`) y después el resto en
  su orden ([SPEC 39](../specs/39-pagina-de-favoritos.md): la sección Favoritos y **Agregar todos al carrito** de la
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
- **Agregar al carrito desde el catálogo** ([SPEC 18](../specs/18-agregar-al-carrito-sin-alta.md), `addSepaToCart`):
  usa el producto propio con ese EAN o lo crea con `productFromSepa` (nombre sugerido, marca, presentación y EAN,
  sin categoría), sin pasar por el formulario. Entra en "Sin comercio" con `initialCartPrice` (último precio
  propio; si no, el promedio de referencia; si no, $0); si ya estaba suma 1 y conserva su comercio. No registra
  precios. Aviso fijo abajo "<nombre> en el carrito" con un ícono de check (`role="status"`, 3 s), por encima de la barra inferior; el producto pasa a los propios y
  sale de la sección del catálogo
- Botón **Leer código de barras** (ícono) al lado del buscador: muestra la oferta del lector (`ScanOffer`,
  [SPEC 24](../specs/24-comercios-cercanos-en-el-lector.md)) sin salir de Buscar. Un producto propio con ese EAN: "Ya
  tenés <nombre>.", "Último precio $Y · dd/mm" (si tiene), **Agregar al carrito** (`initialCartPrice`; espera la
  referencia solo sin precio propio) y **Ver detalle**. Si no es propio, consulta el catálogo: si está, ofrece
  **Agregar al carrito** (igual que en la sección del catálogo, con "Editar antes de agregar"); si no está o falla la
  consulta, "Agregar producto", que navega a `/upload?tab=producto&ean=…`, y al lado **Cargar precio acá**
  ([SPEC 26](../specs/26-cargar-precio-en-el-comercio.md)). En un propio o del catálogo, el link **Cargar precio acá**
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
- **Comercios cercanos** ([SPEC 15](../specs/15-precios-y-comercios-cercanos.md), con ubicación): cada resultado del
  catálogo y cada producto propio con EAN muestra "Desde $X · <cadena> — <distancia>" y "en N comercios cerca"
  ("Sin precio en comercios cercanos" si ninguno lo tiene; "Buscando precios…" mientras tanto). El resumen
  (`NearbyLine`, [SPEC 38](../specs/38-orden-por-precio-en-comercios-cercanos.md), `nearbySummary`) elige el menor precio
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
  Con un grupo ([SPEC 22](../specs/22-grupos-y-precios-compartidos.md)), los precios del grupo de un comercio con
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

## Cargar (`/upload`)
- **Con una visita activa** (spec 41), arriba de la pestaña Cargar precio: "Estás cargando en <comercio> · N precios" con
  **Seguir** (a `/cargar-en`). En la tarjeta Comercio, con uno elegido, el link **Cargar varios acá** debajo de **Cambiar**
  empieza una visita ahí (`useStartVisit`)
- Tab **Cargar precio** ([SPEC 26](../specs/26-cargar-precio-en-el-comercio.md), `PriceForm`): tres tarjetas en orden,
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
  - **Cargar a mano** ([SPEC 34](../specs/34-cargar-producto-a-mano.md), `manualOffer`): con algo escrito y la búsqueda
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

## Otro comercio (`OtherStoreForm`, [SPEC 35](../specs/35-direccion-y-punto-del-comercio.md))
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

## Lector de códigos de barras (`BarcodeScanner`)
- Modal negro a pantalla completa: video de la cámara trasera (`facingMode: { ideal: 'environment' }`), recuadro guía
  horizontal con una línea animada (`animate-scan`, solo con `motion-safe`), "Apuntá al código de barras", botón ✕
  (`aria-label="Cerrar lector"`) y "Escribir el código"
- "Preparando el lector…" mientras se pide el permiso y se carga el detector; al detectar vibra (80 ms)
- Errores, siempre con el ingreso manual abierto: permiso denegado ("Sin permiso para usar la cámara…"), sin cámara
  o sin `getUserMedia` ("Este dispositivo no tiene cámara disponible.") y falla del detector ("No se pudo iniciar el lector.")
- Ingreso manual: valida con `toGtin13` (ignora espacios); inválido → "Código de barras inválido"

## Mapa del comercio (`BranchMap`, [SPEC 16](../specs/16-mapa-y-como-llegar.md))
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

## Detalle de producto (`/product/[id]`)
- Imagen de 160 px junto al nombre (centrada arriba en el celular) o el cuadro con la inicial: la foto propia
  primero, si no la del catálogo
- Estrella de favorito a la derecha del `<h1>` ([SPEC 37](../specs/37-productos-favoritos.md)); ser favorito no cambia
  **Eliminar producto**
- **Foto propia** ([SPEC 27](../specs/27-fotos-propias.md)), debajo de la imagen y guardada enseguida: con foto, "Tu
  foto · Solo la ves vos", **Cambiar foto** y **Quitar foto** (`confirm('¿Quitar la foto?')`; vuelve la del catálogo
  o la inicial); sin foto, la atribución "Imagen: Open Food Facts (CC-BY-SA)" si la imagen es de ahí (`imageSource`)
  y **Agregar foto**. "Preparando la foto…" mientras se comprime; un archivo que no es una imagen → "No se pudo leer
  la imagen. Probá con otra." y no cambia nada
- Línea gris debajo del nombre: "Marca · 500 g · EAN 7793704000911" (lo que exista); "Categoría: X" solo si tiene
- **Editar producto** ([SPEC 42](../specs/42-editar-productos-y-precios.md), `btn-secondary`, solo los cargados a mano)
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
- **Eliminar producto** ([SPEC 33](../specs/33-eliminar-producto.md), `DeleteProduct`), al pie: solo los que no tienen código
  de barras y no están en ninguna compra. Si no, el botón queda deshabilitado (`aria-disabled`, se puede enfocar) con el
  motivo en `aria-describedby`: "No se puede eliminar: está en 2 compras de tu historial.", "No se puede eliminar: es un
  producto de Precios Claros." (spec 36) o, cargado a mano, que tiene código (con Supabase, "Quitá el vínculo
  primero"); con las compras, siempre el de las compras. También mientras se prepara una foto.
  `ConfirmDialog` nombra lo que se pierde (precios, foto, carrito y, con sesión, todos los dispositivos) y "No se puede
  deshacer.". Al confirmar va a Buscar reemplazando el detalle en el historial del navegador, con el aviso "<nombre>
  eliminado" (3 s). Cargar precio suelta el producto si estaba elegido (el comercio y el monto quedan) y la oferta del
  lector de ese producto se cierra

## Carrito (`/cart`)
- **Agrupado por comercio** ([SPEC 14](../specs/14-carrito-por-comercio.md), `groupCartByStore`): una tarjeta por
  comercio en el orden en que se agregó su primer ítem, "Sin comercio" al final. Encabezado con nombre (`truncate`),
  dirección o barrio, cantidad de productos y subtotal; pie "Total: $X en N comercios" y "Vaciar carrito" (con `confirm`)
- `storeKey` identifica el comercio: `sepaId` si existe; si no, nombre + barrio sin mayúsculas ni espacios de más
  ("Coto" y " coto" son el mismo grupo, con el nombre del primer ítem)
- **¿Dónde conviene?** ([SPEC 25](../specs/25-donde-conviene-el-carrito.md), `CartCompareCard`, arriba de los grupos;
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
- **Mapa** ([SPEC 16](../specs/16-mapa-y-como-llegar.md)): botón de solo ícono en el encabezado de cada comercio con
  coordenadas (los del SEPA y los que tienen punto) y, con 2 o más, **Ver recorrido** junto al total: todos esos comercios en el orden
  del carrito, hasta 9 ("Se muestran los primeros 9 comercios"). Los que no tienen coordenadas se aclaran en el
  mapa ("1 comercio sin ubicación no aparece en el mapa")
- **Compartir por WhatsApp** ([SPEC 31](../specs/31-compartir-carrito-por-whatsapp.md), `ShareCartLink`): debajo del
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

## Carrito compartido (`/cart/compartido`, [SPEC 31](../specs/31-compartir-carrito-por-whatsapp.md))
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

## Historial de compras (`/purchases`)
- **Tarjeta del gasto del mes** (solo con compras), link a `/gastos`: "Noviembre: $5.000,00" y debajo la variación
  contra el mes anterior ("54,5 % menos que octubre" en verde, "X % más…" en rojo, "Igual que…" en azul), "Todavía
  no compraste este mes" o nada si el mes anterior no tiene compras; "Ver gastos" con chevron
- Lista expandible de compras (`aria-expanded` / `aria-controls`); el medio de pago se muestra con `paymentLabel`
  (una compra vieja con `'efectivo'` dice "Efectivo")
- **Compartir por WhatsApp** en el pie de la compra expandida (spec 31): "Compra del dd/mm/aaaa" con su fecha local
- **Eliminar compra** ([SPEC 43](../specs/43-eliminar-compra.md)) en el mismo pie, con el estilo de **Eliminar producto**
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

## Gastos (`/gastos`, [SPEC 03](../specs/03-panel-gasto-mensual.md))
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

## Cuenta (`/cuenta`, [SPEC 21](../specs/21-cuenta-y-sincronizacion.md))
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
- Sección **Comercio** (spec 44, con sesión): sin comercio, "¿Tenés un comercio?" / **Sumá tu comercio**; con
  comercio, su nombre, la etiqueta de estado y **Ir a Changuito Comercios**; las dos a `/comercio`. Se vuelve a pedir
  cada vez que se muestra la página. Con rol admin, debajo, **Administración** (`/admin`)
- **¿Borrar tu cuenta?** suma una línea si sos el dueño de un comercio: "Tu comercio <nombre> queda dado de baja. El
  equipo y los datos se conservan por si alguien lo reactiva." (activo, suspendido o en baja) o "Se cancela la
  solicitud de <nombre>." (en revisión o rechazado)
- Buscar sin productos propios: "Todavía no tenés productos" / "Buscá un producto en Precios Claros o leé su código
  de barras"

## Grupo (`/grupo` y `/grupo/unirse`, [SPEC 22](../specs/22-grupos-y-precios-compartidos.md))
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
- **Por validar** (`/grupo/validar`, [SPEC 23](../specs/23-validacion-de-precios.md)): link "Grupo" con flecha para
  volver; "Precios que cargó tu grupo en los últimos 14 días. Si sabés cuánto salen, contá si están bien." Una fila
  por precio (`pendingValidations`): imagen de 48 px (una consulta), nombre del producto del autor, marca y
  presentación, comercio con dirección o barrio, precio, "Cargado por Ana · 12/11", insignia, resumen de votos y
  **Está bien** / **No coincide**. Votar no saca la fila mientras la página está abierta (queda marcada para
  cambiarlo o quitarlo); al volver, ya no está. Hasta 20 y "Ver N más". Vacía: "No hay precios por validar" /
  "Cuando alguien del grupo cargue un precio, aparece acá.". Sin Supabase, "Los grupos no están disponibles"; sin
  sesión, "Entrá con tu cuenta para validar precios" con **Entrar**; sin grupo, "Unite a un grupo para validar
  precios" con **Ir al grupo**; "Cargando…"; si falla, "No se pudo cargar" con **Reintentar**

## Favoritos (`/favoritos`, [SPEC 39](../specs/39-pagina-de-favoritos.md))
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

## Mis aportes (`/mis-aportes`, [SPEC 40](../specs/40-mis-aportes-y-editar-comercios.md))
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

## Cargar en un comercio (`/cargar-en`, [SPEC 41](../specs/41-cargar-en-un-comercio.md))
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

## Calculadora de precio unitario (`/calculadora`)
- Herramienta independiente: no lee ni modifica productos, precios, carrito ni compras
- Magnitud fija por comparación: **Peso** (`g`, `kg`), **Volumen** (`ml`, `l`) o **Unidades** (`u`); al cambiarla, todas las unidades pasan a la de defecto (`g`, `ml`, `u`) y se conservan precios, cantidades y promos
- De **2 a 6 presentaciones**, cada una con nombre opcional, precio, cantidad y unidad
- Promoción opcional por presentación: NxM (3x2), % de descuento en la N-ésima unidad ("70% en la 2da" = la 2da cuesta 30 %), % de descuento directo; las promos asumen **lote completo** y muestran la leyenda "llevando N"
- Resultado en vivo normalizado a **$/kg**, **$/l** o **$/u**: la más conveniente en verde (todas las empatadas), `+X %` en las demás, "Completar datos" en las inválidas; hay ganador solo con al menos 2 válidas
- Cálculo en `lib/unit-price.ts` (`toBaseQuantity`, `lotOf`, `unitPrice`, `compare`), sin dependencias de React
- Cada cambio se guarda en `preciolocal_calculator`; "Nueva comparación" vuelve al estado inicial sin confirmar

## Changuito Comercios (`/comercio`, [SPEC 44](../specs/44-cuenta-de-comercio-local-y-equipo.md))
- Área propia con su layout (no hidrata el store): **encabezado amarillo** (`accent-400`) con el logo, "Changuito
  Comercios", la etiqueta DEV/LOCAL en tinta, el nombre del comercio y la cuenta; menú (**Inicio**, **Local**,
  **Equipo** y, solo para el dueño, **Fotos**, spec 45) que solo aparece con comercio. Se instala aparte: `/comercio/manifest.json` (nombre
  "Changuito Comercios", `scope` y `start_url` `/comercio`, color `accent-400`), íconos `icon-comercio*.svg` (colores
  invertidos; cinta DEV/LOCAL en tinta) y `comercio/apple-icon.tsx`
- Sin Supabase: "Changuito Comercios no está disponible". Sin sesión: `SignInForm` (vuelve a
  `/comercio`). Error al leer: aviso con **Reintentar**
- **Inicio sin comercio**: formulario de solicitud (`MerchantStoreForm`): nombre, rubro, dirección con sugerencias y
  **punto en el mapa** (obligatorios), barrio, teléfono de contacto (obligatorio, privado), CUIT (opcional, con dígito
  verificador) y "Tu nombre en el comercio". El foco va al primer error. **Enviar solicitud**
- **Inicio con comercio**: etiqueta de estado con ícono y texto (En revisión, Rechazado, Activo, Suspendido, Dado de
  baja), qué significa y el motivo si lo hay; links a Local y Equipo; **Ir a El Changuito**. El dueño ve además, en
  ámbar y con link, "N foto(s) por revisar" (a Fotos) y "N integrante(s) con la subida de fotos suspendida" (a
  Equipo) (spec 45)
- **Nombre del comercio** (spec 45): al pedir el alta o cambiar el nombre, el formulario lo pasa por el filtro antes
  de guardar ("Revisando el nombre…"). Rechazado: "Ese nombre no está permitido. Elegí otro." junto al campo; sin
  conexión: "No se pudo revisar el nombre. Revisá la conexión."; más de 30 por hora: "Probaste muchos nombres
  seguidos. Esperá un rato."
- **Local** (`/comercio/local`): los datos (teléfono y CUIT solo para el dueño). El dueño: **Editar** (en revisión,
  rechazado, activo o suspendido; con el comercio aprobado, el admin ve el cambio), **Enviar de nuevo** (rechazado),
  **Cancelar la solicitud** (en revisión o rechazado; confirma y vuelve a la solicitud) y **Dar de baja el comercio**
  (activo o suspendido; confirma). Aviso "Datos guardados"
- **Equipo** (`/comercio/equipo`): el dueño, con el comercio activo, ve el **link de invitación** con Copiar,
  Compartir y **Generar link nuevo** (confirma). Integrantes (hasta 10) con "Vos" y "Dueño"; el dueño puede **Sacar** a
  un empleado (confirma; también cambia el link). **Tu nombre en el comercio** editable. El empleado: **Salir del
  comercio** (confirma). En baja o suspendido, los empleados se conservan sin acceso. Permiso de fotos (spec 45): el
  dueño ve en cada empleado el interruptor **Puede subir fotos** (`role="switch"`, 44 px; solo con el comercio activo,
  si no de solo lectura) y, si está suspendido, "Subida suspendida: 3 fotos rechazadas seguidas"; darle el permiso lo
  reactiva. El empleado ve en su fila "Podés subir fotos", "El dueño te sacó el permiso de subir fotos" o "Tu subida
  de fotos está suspendida: 3 fotos rechazadas seguidas. Hablá con el dueño."
- **Fotos** (`/comercio/fotos`, spec 45, solo el dueño; un empleado ve "Las fotos las revisa el dueño del
  comercio."): **Por revisar (N)** (dudosas y pendientes de todo el equipo, la más vieja primero, con foto por URL
  firmada, contexto, autor —"Vos" o "Ex integrante"—, fecha y lo que dijo el filtro o "El filtro no respondió";
  **Aprobar** y **Rechazar** con motivo), **Publicadas** (la más nueva primero, quién la aprobó; **Retirar** con
  motivo y confirmación: "La foto deja de publicarse y se borra.") y **Retiradas** (las últimas 20, con motivo y
  quién: "Vos" o "El Changuito"). Con el comercio suspendido o dado de baja, solo lectura. Estados con color y texto:
  aprobada verde, dudosa y pendiente ámbar, rechazada y retirada rojo
- **Unirse** (`/comercio/unirse?c=<código>`): nombre, rubro, barrio y "N integrantes" del comercio; sin sesión, entrar
  primero; "Tu nombre en el comercio" y **Sumarme**. Avisos: link inválido o cambiado, equipo completo, ya
  sos parte de este comercio o de otro

## Administración (`/admin`, [SPEC 44](../specs/44-cuenta-de-comercio-local-y-equipo.md))
- Layout propio con encabezado en tinta "Administración" y **Ir a El Changuito**; `noindex`. Sin sesión, entrar; sin
  rol admin, "No tenés acceso a esta página."
- **Solicitudes**: comercios en revisión, con dirección (link a OpenStreetMap), teléfono (llamar y WhatsApp), CUIT y
  mail del dueño; **Aprobar** y **Rechazar** (motivo obligatorio)
- **Cambios por revisar**: antes y después de cada campo cambiado en un comercio aprobado; **Revisado**
- **Comercios**: activos, suspendidos y dados de baja. **Suspender** (activo; motivo obligatorio), **Reactivar**
  (suspendido, o en baja con dueño), **Asignar dueño** (en baja sin dueño: un integrante o un mail con cuenta) y
  **Baja definitiva** (solo en baja; confirma y borra el comercio y su equipo). La baja la da el dueño, no el admin. Con
  el filtro (spec 45), las marcas "El dueño tiene 3 fotos rechazadas seguidas" y "El filtro no revisó el nombre"
- **Fotos publicadas** (spec 45): las últimas 50 aprobadas de todos los comercios, con el comercio, el autor y quién
  la aprobó ("El filtro" o "El dueño"); **Retirar** con motivo y confirmación ("La foto deja de publicarse y se borra.
  El comercio ve que la retiró El Changuito."). El admin no aprueba ni rechaza fotos
- **Probar el filtro** (spec 45): una foto (comprimida como en el teléfono) con nombre, marca, presentación y código
  de barras, o un nombre de comercio, y **Probar** ("Revisando…"): lo que dijo cada capa con su tiempo y el resultado.
  No guarda nada

## Layout y PWA
- Las páginas de El Changuito están en el grupo de rutas `(consulta)`, cuyo layout pone header, menú y pie;
  `/comercio` y `/admin` tienen el suyo (spec 44)
- **Shell** ([SPEC 19](../specs/19-restyling-base-y-navegacion.md)): contenedor flex de alto `dvh`; el scroll es de `<main>`
- **Header** compacto en `primary-700`: logo y nombre (link a `/`), el botón de WhatsApp, la cuenta y, con productos en el carrito, el total como link
  a `/cart` (`aria-label="Carrito: N productos, total $X"`)
- **Compartir por WhatsApp** ([SPEC 30](../specs/30-compartir-por-whatsapp.md), `WhatsAppButton`): link a `wa.me` fuera del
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
- **DEV y LOCAL** ([SPEC 32](../specs/32-identificar-version-dev.md)): fuera de producción cambian el nombre instalado
  ("DEV Changuito" / "LOCAL Changuito"), el título de la pestaña ("DEV · El Changuito", con `template` en la metadata),
  los íconos (colores invertidos y cinta) y el header, con la etiqueta `EnvBadge` al lado del nombre, dentro del link a
  `/` (`aria-label="El Changuito, versión DEV"`). La etiqueta se ve siempre: cede el nombre y, a 320 px con carrito, el
  logo. La vista previa del link y lo que se comparte son los de producción
- `/manifest.json` (route handler: `app/manifest.ts` cambiaría la dirección) con `display: standalone` → instalable
  desde el navegador; en producción su contenido no cambia. `theme-color` en `viewport` del layout. Dos íconos SVG por
  entorno (`any` y `maskable`) y, para el iPhone, `apple-icon.tsx` en PNG opaco. El link `apple-touch-icon` va en
  `icons.apple` de la metadata: con `icons` definido, Next no agrega solo el del archivo
- **No hay service worker**: la app no funciona offline sin conexión inicial (los datos sí persisten en localStorage)

## Estado actual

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
- [x] Cuenta de comercio: solicitud con aprobación del admin, datos del local, equipo de hasta 10 con link de
  invitación, baja lógica y página `/admin`; Changuito Comercios instalable aparte (spec 44)
- [x] Filtro automático de fotos y nombres de los comercios (OpenAI omni-moderation y Claude Haiku 5.5 en una Edge
  Function), revisión del dueño en Fotos, permiso y suspensión por empleado, Fotos publicadas y Probar el filtro en
  `/admin` (spec 45)
- [ ] Supabase: tiempo real (Fase 2)
