# Pruebas pendientes

Pruebas a mano de lo que ya está implementado y tiene criterios de aceptación sin marcar. Al 24/11/2026.

Al terminar cada parte: marcar los criterios en la spec, anotar acá lo que falló y, cuando no quede nada, borrar este
archivo.

## Ya verificado (no hace falta repetirlo)

- `npm run lint`, `npm test` (697 tests) y `npm run build`, sin errores.
- **Base (specs 22, 23 y 27):** 62 comprobaciones con las migraciones en un Postgres local y descartable, con 40
  usuarios simulados. Grupo completo con 20, roles, link regenerado, salir y unirme, nuevo administrador, grupo vacío
  borrado, 14 y 60 días, productos sin EAN, Compartir apagado, quien está fuera del grupo, quién puede votar, monto
  tomado de la base, votos que caen al cambiar monto, comercio, fecha o vínculo, `price_changed`, `size` de `1e400`,
  votos borrados al salir, ser sacado o borrar la cuenta, fotos ajenas y ningún mail en las respuestas.
- **Producción (solo lectura):** permisos de las funciones, RLS de las tablas, bucket `fotos-propias` privado con sus
  políticas y claves foráneas en cascada.
- **`/privacidad`:** el texto cubre lo que piden las specs 22, 23 y 27.

No se probó la interfaz, ni Storage real, ni el login.

## Preparación

- **Usar la preview de `dev`**, que tiene el mismo código que producción:
  <https://elchanguito-git-dev-cgermanmrs-projects.vercel.app>
- **No probar la cuenta en el navegador o el teléfono donde están los datos reales en
  <https://elchanguito.vercel.app>:** al entrar se suben a esa cuenta y **cerrar sesión los borra del teléfono**. La
  preview guarda sus datos aparte.
- La preview usa **la misma base de Supabase que producción**. Usar cuentas de Google de prueba y borrarlas al final.
- **Ana:** ventana normal. **Beto:** otro perfil de Chrome o incógnito. **Celular:** segundo dispositivo de Ana.
- Los precios del grupo se guardan 5 minutos: **recargar** antes de mirar un cambio del otro.

## Parte 1 — Fotos, grupos y validación (specs 22, 23 y 27; ~40 min)

### Fotos sin cuenta (spec 27)

- [x] **1.** Cargar precio → buscar algo que no exista → "Cargar … a mano", elegir foto: dice "Solo la ves vos.". Guardar: se ve en Buscar
      y en el detalle, también después de recargar.
- [x] **2.** Agregar producto: elegir uno del catálogo con imagen y sumarle una foto: se ve la propia. En el detalle,
      **Cambiar foto** la cambia y **Quitar foto** pide confirmación y vuelve la del catálogo. "Solo la ves vos" también
      está en el detalle.
- [x] **3.** Elegir como foto un archivo que no sea imagen: "No se pudo leer la imagen. Probá con otra." y nada cambia.
- [x] **4.** En Cargar precio, elegir foto y tocar **Cambiar** producto: la foto desaparece y en DevTools → Application →
      IndexedDB → `el-changuito` → `photos` no hay una nueva.
- [ ] **5.** Con una foto sacada con el celular: en IndexedDB es `image/jpeg` y pesa 200 KB o menos (300 KB como mucho).

### Grupo (spec 22)

- [ ] **6.** Ana entra y crea un grupo con nombre y apodo: figura como "Administra".
- [ ] **7.** Beto abre el link **sin sesión**: "Te invitaron a <grupo> (1 integrante)". Entra con Google, **vuelve a esa
      página**, elige un apodo y se une: va a `/grupo`. Ana lo ve al recargar.
- [ ] **8.** Beto no ve "Sacar", "Cambiar nombre" ni "Generar link nuevo".
- [ ] **9.** Ana cambia el nombre del grupo y genera un link nuevo: el link anterior dice "El link de invitación no es
      válido o cambió…".
- [ ] **10.** Ana carga un precio bajo de un producto con código: **Usar mi ubicación** → **Otro comercio acá**.
- [ ] **11.** Beto, con ubicación cerca, busca ese producto: "Cargado por Ana · dd/mm", distancia, Mapa, Agregar y "Más
      barato" (si es el menor). En el detalle está **Precios del grupo**, también sin ubicación.
- [ ] **12.** Beto lee el código y escribe un monto mayor en "¿Cuánto sale acá?": "En <comercio> — <distancia> sale $X
      menos (Ana · dd/mm)".
- [ ] **13.** Ana apaga **Compartir mis precios**: Beto, al recargar, deja de verlo. Volver a prenderlo.
- [ ] **14.** Sin sesión o sin conexión, Buscar, el lector y el detalle se ven como antes, sin mensajes del grupo.

### Validación (spec 23)

- [ ] **15.** "Por validar (1)" aparece en Cuenta y en Grupo de Beto con la misma cantidad que la lista.
- [ ] **16.** En el detalle, Beto toca **Está bien**: queda marcado; otra vez lo quita; **No coincide** lo cambia y
      "¿Cuánto viste?" guarda: "No coincide para vos ($3.400,00)".
- [ ] **17.** Al volver a Por validar, ese precio ya no está y el contador baja (en Cuenta no aparece con 0).
- [ ] **18.** Ana ve el voto y el apodo de Beto en el historial del producto.
- [ ] **19.** Con Beto mirando el precio, Ana cambia el monto y espera a "Sincronizado". Beto vota **sin recargar**: "El
      precio cambió mientras lo mirabas. Revisalo y votá de nuevo.", aparece el precio nuevo y no queda el voto.
- [ ] **20.** *(Opcional, con una tercera cuenta.)* Dos "Está bien" → **Validado** en Comercios cercanos, Precios del
      grupo y el historial de Ana, y ", validado" en "¿Cuánto sale acá?". Dos "No coincide" → **Dudoso**, sin "Más
      barato". El cálculo ya está cubierto por tests: acá se miran las insignias.

### Dos dispositivos y cierre (specs 21, 22 y 27)

- [ ] **21.** Ana agrega una foto en la computadora. En el celular, con la misma cuenta, aparece y sigue viéndose **sin
      conexión** (sin recargar).
- [ ] **22.** Ana cambia esa foto. Revisar en el bucket `fotos-propias` que el archivo anterior ya no esté.
- [ ] **23.** Ana cierra sesión en el celular: no quedan fotos ni datos. Al volver a entrar, todo reaparece.
- [ ] **24.** Beto agrega una foto y usa **Borrar mi cuenta**: Ana ya no lo ve en el grupo. Revisar en la base que no
      queden filas suyas ni archivos en el bucket.
- [ ] **25.** En el celular (375 px), ninguna pantalla se desplaza hacia los costados.

## Parte 2 — Resto de lo implementado

### Cuenta y sincronización (spec 21)

- [ ] **26.** Entrar con el código por mail. **Bloqueada** hasta configurar el SMTP propio (hoy Supabase manda solo el
      link, en inglés y a miembros de la organización).
- [ ] **27.** Un precio cargado en un dispositivo aparece en el otro al abrir la app o volver a ella.
- [ ] **28.** Sin señal en los dos, cada uno carga un precio distinto: al conectarse, los dos tienen los dos.
- [ ] **29.** El mismo producto (mismo código) agregado en los dos sin señal: queda uno solo, con los precios de los dos.
- [ ] **30.** Cambiar la cantidad de un ítem del carrito en uno y después en el otro: queda la última en los dos. Quitar
      un ítem en uno lo quita en el otro.

### Lector (spec 24)

- [x] **31.** Con ubicación, leer un código del catálogo: "Desde $X · …", los 3 más baratos, "Ver N más", Mapa, y
      **Agregar** lo deja en ese comercio y a ese precio.
- [x] **32.** Leer un producto propio no sale de Buscar: "Ya tenés <nombre>.", último precio, **Agregar al carrito** y
      **Ver detalle**.
- [x] **33.** Sin ubicación: resumen por cadena, "Ver precios por cadena" y "Activá tu ubicación arriba para ver comercios
      cercanos".
- [x] **34.** "¿Cuánto sale acá?": mayor que el más barato cercano (rojo), menor (verde), contra la referencia sin
      cercanos, y "La última vez pagaste…" en uno propio. Con monto, **Agregar al carrito** usa ese precio en "Sin
      comercio". Leer otro código lo vacía.
- [x] **35.** Un código fuera del catálogo ofrece "Agregar producto".

### ¿Dónde conviene el carrito? (spec 25)

- [x] **36.** Con 2 o más productos con código aparece la tarjeta; con 0 o 1, no. "Tiene N de M", total y ahorro coinciden
      con los precios (los de $0 no cuentan); los sin código se aclaran.
- [x] **37.** Modal: 10 opciones y "Ver N más", faltantes al desplegar, el radio recalcula, Mapa encima del modal, y las
      sucursales sin ningún producto se cuentan en el pie.
- [x] **38.** **Pasar todo a este comercio**: pasan solo los que tiene, a su precio y con su cantidad; aviso "N productos
      pasaron a…"; después, "Tu carrito ya está en este comercio". Un ítem en $0 deja de pedir precio.
- [x] **39.** Sin ubicación compara por cadena y no ofrece "Pasar todo". Cambiar de pestaña con el modal abierto no
      bloquea la página.

### Cargar precio en el comercio (spec 26)

- [x] **40.** Sin comercio: "Elegí el comercio" y no guarda. "Otro comercio" con solo el nombre guarda con barrio "Sin
      especificar".
- [x] **41.** A menos de 200 m de una sucursal, "¿Estás en…?" con la distancia. No cambia la ubicación de Buscar. Sin
      permiso: "Sin permiso para usar tu ubicación. Elegí el comercio a mano."
- [x] **42.** "Comercios que usaste" (hasta 5). Después de guardar queda el comercio y se limpian producto y precio.
- [x] **43.** Producto del catálogo, código desconocido (pide Nombre) y sin código: cada uno se crea **al guardar**; elegir
      y tocar "Cambiar" no crea nada.
- [x] **44.** "Cargar precio acá" desde el lector lleva el producto y el monto.
- [x] **45.** Un precio propio con coordenadas dentro del radio aparece en Comercios cercanos con distancia, "Cargado por
      vos · dd/mm" y Mapa.

### Buscador fijo (spec 29)

- [ ] **46.** En el celular, tocar el campo lo sube arriba de todo y se ven los primeros resultados con el teclado abierto,
      también con pocos resultados. En la computadora no se mueve.
- [x] **47.** El buscador queda fijo al desplazar; el lector, el mapa y el aviso "… en el carrito" quedan por encima.

### Sueltos (specs 11 y 15 a 19)

- [ ] **48.** iPhone: el lector lee un código sin abrir el video a pantalla completa, y enfocar un campo no hace zoom.
- [x] **49.** La cámara se apaga al detectar, al cerrar y al cambiar de página.
- [x] **50.** Con el permiso de ubicación denegado se ve el mensaje y se puede elegir localidad; las distancias dicen
      "aprox.".
- [x] **51.** Las filas de "Cerca tuyo" en "Cambiar comercio" no tienen botón Mapa.
- [x] **52.** Imágenes (o la inicial) en "Buscar en Precios Claros" de Agregar producto, el modal de vincular, la oferta
      del lector y una compra expandida del historial.
- [ ] **53.** El favicon y el ícono instalado muestran el changuito; el aviso "… en el carrito" se ve entero sobre la
      barra inferior.

### Compartir el carrito (spec 31)

Antes de la producción, cambiar a mano el dominio del link por el de la preview (el link es siempre el de producción).

- [ ] **54.** Android e iPhone, con y sin la app instalada, y WhatsApp Web: **Compartir por WhatsApp** abre WhatsApp con
      la lista y el link completo; al tocarlo se ve la vista previa.
- [ ] **55.** En los tres, listas de 40 y de 100 productos con nombre (sin código): WhatsApp no corta el mensaje y el link
      abre. Si falla, bajar `MAX_MESSAGE_ITEMS` o `MAX_SHARED_ITEMS` y anotarlo en las decisiones de la spec.
- [ ] **56.** iPhone: en Safari aparece **Copiar link**; pegarlo en la app instalada (Carrito → Cargar un carrito
      compartido) muestra la vista previa. En la app instalada y en Android no aparece el aviso.
- [ ] **57.** Con sesión, el carrito cargado y los productos nuevos aparecen en el otro dispositivo.

### Versión de dev (spec 32)

En Vercel, antes de publicar: *Automatically expose System Environment Variables* encendida. **Desinstalar la app de
dev borra sus datos si no tiene cuenta** (en el iPhone, siempre): son datos de prueba, pero revisar antes que sea la de
dev. Producción no hace falta reinstalarla, salvo para ver el ícono nuevo en el iPhone.

- [x] **58.** Preview de `dev`, en la computadora: etiqueta DEV, pestaña "DEV · El Changuito", favicon amarillo con la
      cinta y `/manifest.json` con "DEV Changuito".
- [ ] **59.** Android: desinstalar la de dev, instalarla de nuevo desde la preview y tener también la de producción. Se
      distinguen por el nombre y el ícono; el recorte no corta el changuito ni el texto.
- [ ] **60.** iPhone: lo mismo. El ícono de las dos es el PNG (changuito, no una captura de la página) y se lee DEV.
- [ ] **61.** Producción, apenas se publica: sin etiqueta, pestaña "El Changuito" y `/manifest.json` con "El Changuito".
      La app ya instalada en Android sigue siendo la misma.

### Eliminar un producto (spec 33)

Con una cuenta de prueba en dos dispositivos (A y B) y un producto sin código de barras, con 2 precios y una foto.

- [ ] **62.** Eliminarlo en A: la confirmación dice "Se elimina en todos tus dispositivos."; desaparece de B, y la foto ya
      no está en el bucket `fotos-propias`.
- [ ] **63.** B sin señal: cargarle un precio. Eliminarlo en A y sincronizar. Conectar B: el producto vuelve en los dos,
      sin la foto y solo con el precio de B, y `/cuenta` queda en "Sincronizado" (no se repite). Lo mismo si B, sin señal,
      le cambió la cantidad en el carrito o lo compró.
- [ ] **64.** Lo mismo que la 63 con el reloj de B atrasado 10 minutos.
- [ ] **65.** Con TalkBack o VoiceOver, en un producto que está en una compra: el botón se anuncia deshabilitado y se lee
      el motivo.

### Dirección y punto del comercio (spec 35)

En la calle, con el celular, en **Cargar precio**.

- [ ] **66.** **Usar mi ubicación** → **Otro comercio acá** → **Completar la dirección**: la calle es la correcta y la
      altura, cercana.
- [ ] **67.** **Ver o ajustar**: mover el mapa y hacer zoom con los dedos. El pin no se corre al acercar; **Usar este
      punto** cambia la dirección.
- [ ] **68.** Escribir una dirección con el teclado abierto: se ven las sugerencias y se puede elegir una con el dedo. Al
      elegir una calle, el teclado sigue abierto para escribir la altura.
- [ ] **69.** Lo mismo en el carrito, en **Cambiar comercio**.
- [ ] **70.** Con TalkBack o VoiceOver: se anuncia la cantidad de direcciones y se puede elegir una; en el mapa se lee el
      nombre del mapa y cuándo falta acercarlo.

### Origen del producto (spec 36)

Con una cuenta de prueba que ya tenga productos creados antes de la spec 36, en dos dispositivos (A y B).

- [ ] **71.** Abrir la versión nueva en A: en `user_records`, las filas de `products` suben con `origin` (`'sepa'` los que
      tienen código y no tienen categoría, `'manual'` los demás), y `/cuenta` queda en "Sincronizado".
- [ ] **72.** Abrir B: los productos bajan con el mismo origen y no se vuelven a subir (la segunda vuelta no encola nada).
- [ ] **73.** En A, el detalle de un producto agregado desde Buscar no muestra **Cambiar vínculo** ni **Quitar vínculo**;
      uno cargado a mano y vinculado después, sí.

### Productos favoritos (spec 37)

Con una cuenta de prueba en dos dispositivos (A: la computadora, B: el celular).

- [ ] **74.** En A, marcar un producto con la estrella: después de sincronizar, en B aparece marcado y en la sección
      **Favoritos** de Buscar.
- [ ] **75.** En B, desmarcarlo: en A queda desmarcado y vuelve a **Tus productos**.
- [ ] **76.** En A, sin conexión, marcar desde **En Precios Claros** un producto que B ya tiene (el mismo EAN): al
      reconectar queda un solo producto, marcado, en los dos.
- [ ] **77.** En el celular con red lenta: con un favorito con código, sin precio propio y fuera del carrito, **Agregar
      todos al carrito** dice **Buscando precios…** y está deshabilitado hasta que llega la referencia.

### Mis aportes (spec 40)

Verificado en la computadora (build local, sin cuenta): las pestañas, el filtro, la página del comercio, editar,
juntar, quitar el punto, eliminar, Atrás después de eliminar y 375 px sin desplazamiento horizontal.

- [ ] **78.** En el celular, `/mis-aportes`, la página de un comercio y el modal **Editar comercio** a pantalla completa,
      sin desplazamiento horizontal.
- [ ] **79.** Con una cuenta de prueba en un grupo y **Compartir mis precios** prendido, **Editar** muestra "Los votos de
      tu grupo sobre los precios de este comercio dejan de contar."; con el interruptor apagado o sin grupo, no.
- [ ] **80.** Con la misma cuenta en dos dispositivos: renombrar un comercio en A cambia sus precios, carrito y compras
      en B; eliminar uno en A borra sus precios en B y deja sus ítems del carrito en "Sin comercio".
- [ ] **81.** Con sesión, la confirmación de **Eliminar** suma "También en tus otros dispositivos.".

### Cargar en un comercio (spec 41)

Verificado en la computadora (build local, sin cuenta): elegir el comercio, cargar un propio, uno del catálogo, uno a
mano y uno con un código que no está, el contexto (último acá, último en otro, Precios Claros en una sucursal), el
reemplazo del precio de hoy, Editar, Escape, Borrar y Deshacer, recargar, Seguir, Terminar con y sin precios, la
confirmación de otra visita, Cargar precios acá, Cargar varios acá, Cargar en un comercio, `?ean=&monto=`, editar y
eliminar el comercio de la visita, la visita vencida y 375 px sin desplazamiento horizontal.

- [ ] **82.** En el celular, en un comercio: **Leer código** abre el lector, un código propio o del catálogo queda
      elegido con el teclado numérico abierto en Precio y, al guardar, el foco vuelve a **Leer código**. El lector no se
      abre solo.
- [ ] **83.** En la oferta del lector de Buscar, **Cargar varios en un comercio** (con y sin monto en "¿Cuánto sale
      acá?") lleva a `/cargar-en` con el producto y el monto.
- [ ] **84.** En el iPhone, cargar dos precios, salir a otra app hasta que Safari recargue la página y volver: el
      comercio y la lista siguen.
- [ ] **85.** Con cuenta: un precio guardado en la visita llega a la base sin tocar **Terminar** y aparece en otro
      dispositivo; la visita (comercio y lista) no aparece en el otro. Cerrar sesión borra la visita.

### Editar productos y precios (spec 42)

Verificado en la computadora (build local, sin cuenta): editar monto, día y comercio de un precio desde Precios, la
página del comercio y el detalle; "Elegí el comercio" al tocar Cambiar sin elegir otro; un día posterior a hoy; el día
nuevo con la misma hora; un precio viejo sin comercio guardado con otro monto; borrar y deshacer con el foco en Deshacer
y de vuelta en Borrar; el aviso que vence con el foco en el título; el último precio de un comercio (la página dice "ya
no está" y Deshacer lo trae); renombrar un producto (el carrito toma el nombre); vaciar la marca; "Completá el nombre";
cambiar y quitar la foto (IndexedDB); Eliminar deshabilitado con una compra; eliminar desde el modal en Mis aportes (se
queda con el aviso) y en el detalle (va a Buscar); un producto de Precios Claros sin Editar; 320 px sin desplazamiento
horizontal.

- [ ] **86.** Con cuenta y dos dispositivos: renombrar un producto y pasar un precio a otro comercio en uno; los dos
      cambios aparecen en el otro.
- [ ] **87.** Con cuenta y dos dispositivos: borrar un precio (con la confirmación de la spec 43) en uno; desaparece en
      el otro.
- [ ] **88.** Con un grupo: votar un precio propio desde otra cuenta del grupo y abrir **Editar precio**: aparece el
      aviso ámbar de los votos. Sin votos, no aparece.
- [ ] **89.** Con cuenta: cambiar la foto de un producto desde el modal; en el otro dispositivo se ve la foto nueva y la
      anterior se borra del bucket.
- [ ] **90.** En el celular: el modal de editar precio con el teclado abierto deja ver el campo y **Guardar cambios**;
      Borrar desde una fila con TalkBack o VoiceOver anuncia la confirmación y, al confirmar, "Precio de … borrado".

### Eliminar una compra y confirmar los borrados (spec 43)

Desde la spec 43 la app no tiene **Deshacer**: lo que las pruebas de las specs 39, 41 y 42 verificaron de Deshacer ya
no aplica.

Verificado en la computadora (build local, sin cuenta): eliminar una compra con el teclado (la confirmación abre con el
foco en Cancelar, Escape la cierra sin borrar y devuelve el foco al botón, Tab y Enter confirman y el foco queda en el
título); los precios que registró quedan; la confirmación abierta se cierra al ir al carrito y volver, sin borrar; la
única compra ("No hay compras registradas"); el pie en una fila desde `sm` y en columna a 320 y 375 px, sin
desplazamiento horizontal. Borrar un precio con confirmación desde Precios de Mis aportes, el modal Editar precio
(Cancelar devuelve el foco a Editar), la página del comercio, el detalle y Cargados ahora (al confirmar, el foco a Leer
código). Desmarcar un favorito: la tarjeta se va sin aviso y el foco queda en el título.

- [ ] **91.** Con cuenta y dos dispositivos: eliminar una compra en uno; desaparece en el otro.
- [ ] **92.** En el celular con TalkBack o VoiceOver: **Eliminar compra** anuncia la confirmación con su título y su
      mensaje y, al confirmar, "Compra del … eliminada".
- [ ] **93.** En el celular, en una visita: borrar varios precios seguidos desde **Cargados ahora** con la confirmación
      no resulta incómodo (si lo es, anotarlo para una spec nueva).

### Cuenta de comercio, local y equipo (spec 44)

La migración `20261211000000_comercios.sql` está aplicada (12/12/2026). Antes de probar: ponerle el rol admin a una
cuenta de prueba por SQL (comando en `supabase/CLAUDE.md`; después, cerrar sesión y volver a entrar).

Verificado en la computadora: las funciones de la base en un Postgres local y descartable (24 comprobaciones:
validaciones, un comercio a la vez, límite de 10, sacar y cambiar el link, baja, borrar la cuenta del dueño en activo y
en revisión, sin acceso directo a las tablas, todas las acciones del admin y el rechazo sin rol); la interfaz a 375 px
con la base simulada (solicitud con mapa, Inicio, Local, Equipo, unirse, `/admin`, la sección Comercio de `/cuenta` y
la línea nueva de **¿Borrar tu cuenta?**); todas las rutas de El Changuito en la misma URL después del grupo
`(consulta)`.

- [x] **94.** Con la cuenta de Ana: pedir el alta de un comercio en `/comercio`; Inicio dice "En revisión". Con la
      cuenta admin, en `/admin` aparece en **Solicitudes** con teléfono, CUIT y mail; **Aprobar**: Ana ve "Activo".
- [x] **95.** Rechazar con motivo: Ana ve el motivo, corrige en Local y **Enviar de nuevo** lo vuelve a "En revisión".
- [ ] **96.** Con el comercio activo: Ana comparte el link de invitación y Beto se suma desde `/comercio/unirse`; Beto
      no ve el teléfono ni el CUIT ni el link. Ana saca a Beto: el link viejo ya no sirve.
- [x] **97.** Ana edita el comercio activo: en `/admin`, **Cambios por revisar** muestra antes y después; **Revisado**
      lo saca de la lista.
- [x] **98.** Suspender y reactivar desde `/admin`; Ana da de baja el comercio y el admin lo reactiva; otra baja y
      **Baja definitiva**.
Quedan para después (12/12/2026): completar la 96 con una segunda cuenta y hacer la 99 (con una cuenta de prueba,
nunca la real), la 100 y la 101.

- [ ] **99.** Borrar la cuenta del dueño de un comercio activo: el comercio queda dado de baja sin dueño, con el
      equipo; en `/admin`, **Asignar dueño** a Beto y **Reactivar**.
- [ ] **100.** Instalar Changuito Comercios desde `/comercio` en Android: queda como otra app (nombre, ícono amarillo
      y abre en `/comercio`), aparte de El Changuito. En el iPhone, el ícono de "Agregar a pantalla de inicio".
- [ ] **101.** Entrar con Google o con el mail desde `/comercio` y desde `/comercio/unirse`: vuelve a la misma página.

### Filtro automático de fotos y textos (spec 45)

Antes de probar, en este orden (comandos en `supabase/CLAUDE.md`): aplicar `20261213110739_filtro.sql`, cargar
`OPENAI_API_KEY` y `ANTHROPIC_API_KEY`, poner el límite de gasto mensual en la consola de Anthropic, desplegar la
función `filtro` y, recién después, aplicar `20261213110740_filtro_nombre.sql`.

Verificado en la computadora: la lógica pura del filtro (27 pruebas), las funciones de la base en un Postgres local
(suspensión al tercer rechazo del empleado y no del dueño, una aprobada vuelve a cero, permisos, URL firmada solo para
el dueño, el nombre exige el veredicto de los últimos 15 minutos); la interfaz a 375 px con la base y la función
simuladas (Fotos, Equipo, Inicio, `/admin` y el formulario del nombre).

- [x] **102.** En `/admin`, **Probar el filtro** con la foto de un producto y su nombre: muestra las dos capas y
      "Aprobada". Con una captura de pantalla o un meme: "Rechazada" o "Dudosa", nunca "Aprobada". Con la foto de un
      producto y el nombre de otro: "Rechazada" (No parece el producto) o "Dudosa". No quedan filas ni archivos.
- [x] **103.** **Probar el filtro** con un nombre de comercio común y con un insulto del lunfardo.
- [ ] **104.** Con la cuenta de un empleado, subir una foto con `curl` (modo comercio): aprobada, queda en
      `fotos-comercios` y se abre sin sesión; rechazada, sin archivo y con su motivo. Un empleado y el admin reciben
      error al aprobar con `/decidir`; un empleado no puede pedir la URL firmada de una pendiente.
- [ ] **105.** Tres rechazos seguidos de un empleado: pierde **Puede subir fotos**, lo ve en Equipo y el dueño ve el
      aviso en Inicio y en Equipo; el dueño le devuelve el permiso y vuelve a subir. Con rechazo, aprobada y rechazo,
      no queda suspendido.
- [ ] **106.** Tres rechazos seguidos del dueño: `/admin` muestra "El dueño tiene 3 fotos rechazadas seguidas" y el
      dueño sigue subiendo.
- [ ] **107.** En Fotos, el dueño aprueba una dudosa (pasa al bucket público), rechaza otra (se borra el archivo) y
      retira una publicada (deja de abrirse pasada la caché y aparece en Retiradas con "Vos"). El admin retira otra
      desde **Fotos publicadas**: el dueño la ve con "El Changuito".
- [ ] **108.** Pedir un comercio con un insulto como nombre: "Ese nombre no está permitido. Elegí otro." y no se crea.
      Llamar a `request_merchant_store` desde la consola del navegador sin pasar por el filtro: "Falta revisar el
      nombre. Probá de nuevo."
- [ ] **109.** Con `ANTHROPIC_API_KEY` borrada: una foto queda pendiente ("El filtro no respondió" en Por revisar) y un
      nombre se guarda con la marca "El filtro no revisó el nombre" en `/admin`; al volver a cargar la clave, el filtro
      usa Claude de nuevo.
- [ ] **110.** La foto 51 del día de un integrante y la revisión de texto 31 de la hora reciben sus avisos.

## Resultados

Pruebas del 25/11/2026 en la computadora (Chrome, build local de `dev` con la base real de Precios Claros, sin
cuenta). La cámara, el GPS, la falta de permisos y las fallas de red se simularon desde la página.

| Prueba | Fecha | Resultado |
|---|---|---|
| 1–4 | 25/11 | Bien. |
| 5 | 25/11 | Parcial: con una imagen de 3000 × 2000 generada, queda en JPEG de 137 KB. Falta con una foto del celular. |
| 14 | 25/11 | Parcial: sin sesión, Buscar, el lector y el detalle no hablan del grupo. Falta sin conexión. |
| 25 | 25/11 | Parcial: 14 pantallas a 320 y 375 px, sin desplazamiento horizontal, en su estado inicial (sin modales abiertos). Falta en el celular. |
| 31–45 | 25/11 | Bien. En la 31 la oferta muestra los 3 más baratos y "Ver 35 más"; en la 34 se vieron las tres líneas, la de la última compra y la de la referencia. |
| 46 | — | No se puede en la computadora (necesita puntero táctil). |
| 47 | 25/11 | Bien: a 375 px el buscador queda fijo debajo del header; el aviso va después en el DOM con el mismo z-index y el lector y el mapa son `<dialog>` modales. |
| 49 | 25/11 | Bien al cerrar y al cambiar de página (con una cámara simulada). Falta al detectar un código real. |
| 50–52 | 25/11 | Bien. |
| 53 | 25/11 | Parcial: el aviso queda entero sobre la barra inferior a 375 px y el favicon es el changuito. Falta el ícono instalado. |
| 54 | 25/11 | Parcial: el link de una compra arma el mensaje y la vista previa abre; Combinar suma bien. Falta WhatsApp. |
| 55 | 25/11 | Parcial: con 40 productos el link a wa.me tiene 8.564 caracteres; con 100, 13.347 (el mensaje lista 40 y el link lleva los 100; la vista previa los muestra). Con 101, "Se pueden compartir hasta 100 productos". Falta ver si WhatsApp lo corta. |
| 56 | 25/11 | Parcial: pegar el mensaje con un link de otro dominio abre la vista previa; un texto sin link dice "No hay un carrito compartido en ese texto". Falta el iPhone. |
| 58 | 25/11 | Bien. |
| 61 | 25/11 | Parcial: producción sin etiqueta, título "El Changuito" y manifest "El Changuito". Falta la app instalada en Android. |
| 65 | 25/11 | Parcial: el botón tiene `aria-disabled`, se puede enfocar y `aria-describedby` lee "No se puede eliminar: está en 1 compra de tu historial.". Falta con TalkBack o VoiceOver. |
| 70 | 25/11 | Parcial: la cantidad de direcciones se anuncia en un `role="status"` y el mapa tiene nombre y el aviso del zoom. Falta con TalkBack o VoiceOver. |
| 94 | 12/12 | Bien, con la base real y una sola cuenta (dueño y admin a la vez), en el build de desarrollo a 375 px: validación (CUIT inválido, punto), solicitud, Solicitudes con teléfono, CUIT y mail, Aprobar. |
| 95 | 12/12 | Bien: Rechazar sin motivo no deja; con motivo, el dueño lo ve; Editar y Enviar de nuevo la vuelve a En revisión. |
| 96 | 12/12 | Parcial: el link aparece solo con el comercio activo; la vista previa abre sin sesión; Generar link nuevo invalida el anterior; con el propio link, "Ya sos parte de este equipo". La base rechaza pedir otro comercio y unirse con un link inválido, `anon` no puede llamar a `admin_*` y nadie lee las tablas directo. Falta la segunda cuenta (sumarse, no ver teléfono ni CUIT, Sacar). |
| 97 | 12/12 | Bien: nombre y teléfono antes y después; Revisado la saca. |
| 98 | 12/12 | Bien: Suspender con motivo (el dueño lo ve), Reactivar, baja del dueño (con confirmación), Reactivar con el mismo equipo, otra baja y Baja definitiva (confirma; la base queda sin filas de comercios). En `/cuenta`, la sección Comercio, Administración y la línea de ¿Borrar tu cuenta? con el comercio real. |
| 102 | 28/12 | Bien, con la función desplegada y las dos claves, en el build de desarrollo: Probar el filtro con fotos dio lo esperado en las dos capas; la base queda sin filas de fotos ni de textos y sin archivos en los buckets. |
| 103 | 28/12 | Bien: un nombre común aprobado y un insulto rechazado. |
