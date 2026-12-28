# 09 — El Changuito para comercios

- **Estado:** En curso (specs 44 y 45 hechas; specs 46–52 por escribir)
- **Fase:** 2–3 (requiere backend, roles, código de servidor con secretos y cobros)

> Analizado el 11/12/2026. Reúne y reemplaza al [feature 04](04-promociones-comercios.md) (promociones y productos de
> comercios de cercanía), que queda como referencia. Ordena las specs 44 a 52.

## Problema

Dos lados del mismo hueco:

- **El vecino** no encuentra en la app el almacén, la verdulería, la carnicería o el autoservicio del barrio: no están
  en Precios Claros (SEPA), y lo que cargan otros vecinos es privado o queda dentro de un grupo (specs 21–23).
- **El comerciante** no tiene una vidriera de precios para los vecinos de la zona, ni una herramienta simple para
  controlar el stock, los vencimientos y sus precios frente a la competencia.

La idea: el dueño (o su equipo) da de alta su comercio, con dirección y punto en el mapa, y carga sus productos y
precios escaneando los códigos, también los que no están en el catálogo. El vecino ve ese comercio y sus precios al
buscar, como una fuente más. El comerciante tiene, además, herramientas propias: stock con punto de reposición y
avisos, vencimientos para armar promociones, la comparación de sus precios con los de la zona y avisos a quienes
siguen su comercio. Se monetiza con una **suscripción del comerciante**, gratis durante un período de prueba.

## Qué existe hoy

| Pieza | Qué hay | Para qué sirve acá |
|---|---|---|
| Comercio con dirección y punto | [Spec 35](../../specs/35-direccion-y-punto-del-comercio.md): `StoreRef` con dirección, coordenadas y punto en el mapa | Alta del local |
| Carga seguida en un comercio | [Spec 41](../../specs/41-cargar-en-un-comercio.md): `/cargar-en`, un producto tras otro con el lector | Base de la carga de precios del comerciante |
| Lector de códigos | [Spec 11](../../specs/11-lector-codigo-de-barras.md) | Escanear la mercadería |
| Catálogo y precios del SEPA | `sepa_productos`, `sepa_sucursales`, `sepa_precios_sucursal` (specs 08–13) | Producto por EAN y comparación con las sucursales cercanas |
| Comercios cercanos y mapa | Specs 15, 16 y 20 | Donde aparecen los comercios adheridos |
| Fotos | [Spec 27](../../specs/27-fotos-propias.md): compresión a ~800 px, sin EXIF | Fotos de los productos del comercio |
| Cuenta | [Spec 21](../../specs/21-cuenta-y-sincronizacion.md): Google o código por mail | La cuenta del comerciante y de sus empleados |

Falta:

- **Roles** de usuario (comerciante, empleado, admin). La [spec 28](../../specs/28-fotos-de-la-comunidad.md), no aprobada,
  proponía un rol admin en `app_metadata`.
- **Service worker y Web Push** para las notificaciones (hoy la PWA solo tiene `manifest.json`).
- **Código de servidor con secretos**: Web Push, el filtro de fotos y los webhooks de pago.
- **Cobros.**
- **Verificar** que quien se anota es el dueño del comercio.

## Las dos apps: misma base, área aparte

Decidido el 11/12/2026. La app del comerciante **no es un proyecto aparte**:

- Mismo repo, mismo despliegue en Vercel y misma base Supabase.
- Una sección `/comercio` con **su propio layout, su menú y su propio manifest** (`scope: /comercio`, nombre
  "Changuito Comercios"): se instala como otra app en el teléfono y se siente como otra app.
- La misma cuenta de Supabase, con el rol de comerciante o empleado.
- **Los datos del comercio viven primero en el servidor** (tablas propias con RLS), a diferencia de la consulta, que
  guarda primero en el teléfono (`localStorage` + `user_records`). Un comercio con varios empleados necesita una sola
  verdad compartida.
- Los precios del comercio llegan a la consulta sin integrar nada: es la misma base.

Una app separada (repo y despliegue propios) duplicaría la configuración, los componentes, el CI y Vercel, para un
solo desarrollador. Un "modo comerciante" dentro de la misma app mezclaría dos públicos en el mismo menú.

## Principios y antiobjetivos

- **Neutral** (decidido el 11/12/2026): el comercio paga por las **herramientas**, no por el lugar en que aparece. En
  la consulta figura según precio y distancia, igual que el SEPA. Nada de "destacado" ni "patrocinado": si el
  comercio que paga aparece antes que uno más barato, la app pierde lo que la hace útil.
- **Los datos de los vecinos no se venden ni se muestran al comerciante**: ni grupos, ni identidades, ni ubicación.
  El comerciante ve cuántos lo siguen, no quiénes.
- **La ubicación del vecino no sale del dispositivo** (regla de la spec 15): la lista de comercios adheridos (son
  pocos) se baja entera y se filtra en el navegador, como las sucursales del SEPA.
- **Lo publicado tiene un responsable**: el comercio está identificado y se puede suspender, y cada empleado tiene su
  propia cuenta. Es lo que le faltó a la spec 28.
- **Nada se publica sin pasar por el filtro automático** (fotos y textos, ver abajo).

## Alcance MVP

Por etapas:

1. **Piloto gratis** con 1 a 3 comercios conocidos (specs 44–48): alta, filtro, carga de precios, vidriera en la
   consulta y comparación con la zona.
2. **Herramientas** (specs 49–51): stock, vencimientos y promociones, seguidores y avisos.
3. **Cobro** (spec 52), cuando el piloto confirme que hay interés.

### Serie de specs

| Spec | Nombre | Qué hace | Depende de |
|---|---|---|---|
| 44 | [Cuenta de comercio, local y equipo](../../specs/44-cuenta-de-comercio-local-y-equipo.md) (hecha) | Rol de comerciante; solicitud y aprobación manual; local con dirección y punto (spec 35); invitar empleados con cuenta propia y rol `empleado`; área `/comercio` con layout, nav y manifest propios | 21, 35 |
| 45 | [Filtro automático de fotos y textos](../../specs/45-filtro-automatico-de-fotos-y-textos.md) (hecha) | Edge Function con omni-moderation y Claude Haiku 5.5 con visión; buckets de pendientes y de públicas; las dudosas y pendientes las revisa **el dueño del comercio** (no el admin, que solo puede retirar una publicada); autor de cada foto, 50 por día y suspensión por empleado; el nombre del comercio pasa por el filtro. "Denunciar" queda para la spec 47 | 44, 27 |
| 46 | Precios y productos del comercio | Escanear y cargar precios; alta de productos sin EAN o fuera del catálogo, con foto (por el filtro de la 45); carga seguida al estilo de la spec 41; datos en Supabase | 44, 45, 11, 41 |
| 47 | Comercios adheridos en la consulta | Tercera fuente en Comercios cercanos, "¿Cuánto sale acá?", el detalle, el mapa y "¿Dónde conviene el carrito?"; orden neutral; "Denunciar precio" | 46, 15, 16, 25 |
| 48 | Comparar con la zona | Por producto con EAN: el precio del comercio frente al mínimo y la mediana de las sucursales del SEPA cercanas a su punto; "Más caro que la zona en N productos" | 46, 13 |
| 49 | Stock y punto de reposición | Cantidad, movimientos (ingreso, venta, ajuste), punto de reposición, lista "Para reponer" y aviso en el panel | 46 |
| 50 | Vencimientos y promociones | Lotes con fecha de vencimiento, "Vence pronto", promoción desde un lote o un producto, con vigencia (textos por el filtro); promociones visibles en la consulta | 49, 47 |
| 51 | Seguir comercio y avisos | Service worker, Web Push (claves VAPID, route handler con secreto), "Seguir comercio" en la consulta, límite de frecuencia; avisos de stock al comerciante | 47, 50 |
| 52 | Suscripción y período de prueba | Planes, prueba gratis, Mercado Pago (suscripciones) con webhook, qué se bloquea al vencer | 44 |

Las specs se escriben de a una cuando se decide arrancar cada una.

- **El filtro (45) va antes** de que se publique cualquier foto o texto del comercio.
- **La vidriera (46–47)** es lo que suma valor a la consulta.
- **La comparación con la zona (48)** es lo que más le interesa al comerciante: sale casi gratis con los datos del
  SEPA que ya se cargan a diario.

## Fotos y textos: filtro automático

El comerciante puede subir fotos de sus productos, pero **pasan por un filtro automático antes de publicarse**. El
dueño puede delegar la carga en un empleado, y un empleado puede hacer una broma.

### El riesgo

- Una foto que no es del producto: un meme, una persona, una captura de pantalla.
- Una foto obscena o violenta, con un gesto o un texto ofensivo, o con símbolos de odio.
- Insultos en el nombre de un producto, en su descripción o en las condiciones de una promoción.

### Ningún servicio solo cubre todo

- Los clasificadores de contenido (OpenAI omni-moderation, Google SafeSearch, AWS Rekognition, Sightengine) detectan
  desnudos y violencia, pero **no saben si la foto es el producto que dice ser**.
- `omni-moderation`, en imágenes, cubre solo sexual, violencia y autolesiones: no ve un texto insultante escrito en
  la foto ni un gesto.
- Hace falta, además, un **modelo de visión** que compare la foto con la descripción y busque lo que el clasificador
  no ve.

### Servicios

Precios aproximados de diciembre de 2026, a confirmar en cada sitio al escribir la spec 45:

| Servicio | Qué cubre | Costo aprox. |
|---|---|---|
| OpenAI `omni-moderation-latest` | Imagen: sexual, violencia, autolesiones. Texto: además, acoso y odio | Gratis (con límites de uso) |
| AWS Rekognition Moderation | Desnudos, violencia, gestos groseros, símbolos de odio | ~US$ 1 cada 1.000 imágenes |
| Sightengine | Desnudos, gestos ofensivos, texto en la imagen (según su documentación; a verificar) | ~US$ 1 cada 1.000 imágenes |
| Google Cloud Vision SafeSearch | 5 categorías por probabilidad | Por imagen, a confirmar |
| Claude con visión y salida estructurada | ¿Es un producto? ¿Coincide con nombre, marca y presentación? ¿Hay personas, gestos, texto ofensivo, símbolos, memes o capturas? | Claude Opus 5.5: ~US$ 0,007 por foto (~1.200 tokens de entrada). Claude Haiku 5.5: ~US$ 0,0003, a evaluar con un juego de fotos de prueba |

Con cualquiera de las opciones, el filtro cuesta centavos de dólar por cada cien fotos: no pesa frente a la
suscripción.

### Propuesta: dos capas

En una **Supabase Edge Function**, el primer código de servidor del proyecto con secretos (las claves de los
servicios):

1. **En el teléfono:** compresión y sin EXIF, como en la spec 27.
2. **Subida a un bucket privado de pendientes**, con estado `pendiente`. Fuera del comercio, nadie la ve todavía.
3. **Capa 1, omni-moderation** (gratis). Si da positivo, la foto se rechaza y se borra.
4. **Capa 2, Claude con visión.** Recibe la foto, el nombre, la marca y la presentación, y devuelve `aprobada`,
   `rechazada` o `dudosa`, con un motivo.
5. **Resultado:**
   - aprobada: pasa al bucket público y se muestra;
   - dudosa: va a una cola de revisión manual (`/admin`, solo con rol admin);
   - rechazada: el comercio ve el motivo ("No parece el producto", "Contenido no permitido").
6. **Textos:** el nombre, la descripción y las condiciones de una promoción pasan por omni-moderation (texto, gratis)
   antes de publicarse.

### Responsabilidad dentro del comercio

- Cada empleado tiene **su propia cuenta**, invitada por el dueño con el rol `empleado`. Nada de contraseña
  compartida.
- Cada foto y cada texto guardan quién los subió. El dueño ve "Subido por" y puede quitarle a un empleado el permiso
  de subir fotos o darlo de baja.
- Límite de fotos por día por empleado. Con N rechazos seguidos, se le suspende la subida de fotos y se le avisa al
  dueño.
- En la consulta, **"Denunciar foto"**: con N denuncias la foto se oculta hasta que alguien la revisa.

### Privacidad

Las fotos y los textos se mandan a OpenAI y a Anthropic para filtrarlos. Hay que decirlo en los términos para
comercios y en `/privacidad`.

## Evolución futura

- Pedidos a comercios ([feature 05](05-pedidos-a-comercios.md)): el vecino manda su lista y la retira preparada.
- Estadísticas para el comercio: vistas, búsquedas que lo mostraron, seguidores.
- Alerta al vecino cuando un producto de su lista o de su historial entra en promoción en un comercio cercano.
- Cupones canjeables en el local.
- Importar precios y stock desde una planilla o desde un sistema de punto de venta.
- Comercios con varias sucursales.

## Modelo de datos propuesto

Tablas nuevas en Supabase, con RLS. El comerciante y sus empleados escriben solo en las de su comercio; la consulta lee
solo lo publicado de los comercios activos.

```typescript
interface MerchantStore {      // merchant_stores
  id: string;
  ownerId: string;             // auth.users
  name: string;
  address: string;
  barrio?: string;
  lat: number;
  lng: number;
  status: 'solicitado' | 'activo' | 'suspendido' | 'baja';
  verifiedAt?: string;         // aprobación manual en el piloto
  createdAt: string;
}

interface MerchantMember {     // merchant_members
  storeId: string;
  userId: string;
  role: 'dueño' | 'empleado';
  canUploadPhotos: boolean;
  joinedAt: string;
}

interface MerchantProduct {    // merchant_products (el StoreProduct del feature 04)
  id: string;
  storeId: string;
  ean?: string;                // GTIN-13; sin código: pan, fiambre, verdura
  name: string;
  brand?: string;
  size?: number;
  sizeUnit?: string;
  price?: number;
  photoId?: string;            // merchant_photos
  updatedAt: string;           // "actualizado hace 2 días" en la consulta
  updatedBy: string;
}

interface MerchantPhoto {      // merchant_photos
  id: string;
  storeId: string;
  uploadedBy: string;
  status: 'pendiente' | 'aprobada' | 'rechazada' | 'dudosa';
  reason?: string;
  reviewedAt?: string;
  reports: number;             // "Denunciar foto"
}

interface StockItem {          // stock_items + stock_moves
  productId: string;
  quantity: number;
  reorderPoint?: number;       // punto de reposición
}

interface StockLot {           // stock_lots
  id: string;
  productId: string;
  quantity: number;
  expiresOn: string;           // ISO (fecha)
}

interface Promotion {          // promotions (del feature 04)
  id: string;
  storeId: string;
  productId?: string;          // puede ser genérica ("20% en verdulería")
  lotId?: string;              // promoción por vencimiento
  title: string;
  promoPrice?: number;
  regularPrice?: number;
  conditions?: string;
  validFrom: string;
  validTo: string;
}

interface StoreFollow {        // store_follows
  userId: string;
  storeId: string;
  notify: boolean;
}

interface MerchantSubscription { // merchant_subscriptions
  storeId: string;
  plan: string;
  status: 'prueba' | 'activa' | 'vencida' | 'cancelada';
  trialEndsAt?: string;
  provider: 'mercadopago';
  providerId?: string;
}
```

Más `push_subscriptions` (spec 51). Las fotos y los veredictos de textos (spec 45) están en `merchant_photos` y
`moderation_texts` (ver `supabase/CLAUDE.md`).

## UI/UX

Panel del comercio (`/comercio`), con su propio menú:

```
┌ Changuito Comercios ─────────── Almacén Don Pepe ┐
│ Precios   Stock   Vence pronto   Zona   Promos   │
├──────────────────────────────────────────────────┤
│ [ Leer código ]   [ Buscar producto ]            │
│                                                  │
│ Para reponer: 3 productos                        │
│ Vencen esta semana: 2 lotes     [ Crear promo ]  │
│ Más caro que la zona en 5 productos              │
│                                                  │
│ 128 productos · 42 seguidores                    │
└──────────────────────────────────────────────────┘
```

En la consulta, el comercio adherido es una fuente más, junto a las sucursales del SEPA y los precios del grupo:

```
Comercios cercanos
  Día — Av. Rivadavia 5100 · 300 m        $ 1.250
  Almacén Don Pepe · 450 m                $ 1.180
    Precio del comercio · actualizado hace 2 días
  Coto — Av. Cabildo 2280 · 1,2 km        $ 1.310
```

- El orden es por precio o distancia, igual para todos: el comercio adherido no se destaca.
- "Seguir comercio" en su ficha, y su promoción vigente si tiene una.

## Monetización

- **Prueba gratis** de N días desde que se aprueba el comercio.
- **Suscripción mensual** con Mercado Pago (suscripciones / preapproval), con un webhook que actualiza el estado.
- Al vencer, se bloquean las **herramientas** (stock, vencimientos, comparación, promociones, avisos).
- **Facturación** electrónica (ARCA).
- Antes de cobrar, el piloto tiene que mostrar que los comerciantes usan las herramientas, no solo la vidriera.

## Dependencias

- Cuenta (spec 21) y **roles**: comerciante, empleado, admin.
- **Código de servidor con secretos**: Edge Functions de Supabase (filtro, webhook de pago) y route handlers de Next
  (Web Push).
- **Supabase Storage** con un bucket privado de pendientes y uno público de fotos aprobadas.
- **Service worker + Web Push** (spec 51). En iOS solo funciona con la PWA instalada (iOS 16.4 o posterior).
- **Cobros** con Mercado Pago (spec 52).
- Feature 02 (comparación por comercio): un comercio adherido es la primera entidad `Store` con `id` propio.

## Preguntas abiertas

- **Verificación del dueño:** propuesta para el piloto, aprobación manual (un admin habla con el comerciante).
  Después: ¿CUIT, foto de la fachada con el cartel, un código por correo postal?
- **Prueba gratis:** ¿cuántos días? ¿Precio de la suscripción? ¿Un plan o varios?
- **Al vencer la suscripción:** propuesta, que los precios publicados sigan visibles (gratis), porque alimentan la
  consulta, y se bloqueen solo las herramientas.
- ¿Cuántos empleados por comercio?
- ¿Un comercio con varias sucursales es una cuenta o varias?
- ¿Cuánto vale un precio del comercio sin actualizar? ¿Se oculta después de N días?
- ~~¿El filtro de fotos usa Claude Opus 5.5 o alcanza con Haiku 5.5?~~ Resuelta en la spec 45: Haiku 5.5, con
  **Probar el filtro** en `/admin` para revisar fotos reales y de bromas; lo dudoso lo decide el dueño del comercio.
- ¿Cómo se resuelven las denuncias de precios ("este precio no es el de la góndola")? ¿Pesan los votos de los vecinos
  (spec 23)?
- Términos de uso para comercios (licencia de las fotos, responsabilidad por lo publicado) y texto nuevo en
  `/privacidad`.
- Si los comercios adheridos pasan a ser centrales, actualizar el propósito ("lista personal/familiar") en
  [`docs/README.md`](../README.md) y en la documentación del proyecto.
