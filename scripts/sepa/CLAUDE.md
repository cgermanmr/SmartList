# ETL del SEPA e imágenes

Carga diaria de los precios de Precios Claros (SEPA) y de las imágenes de productos en Supabase. Detalle completo,
reglas y números medidos en la [SPEC 08](../../specs/08-base-sepa-supabase.md) (base y carga), la
[SPEC 09](../../specs/09-actualizacion-diaria-sepa.md) (carga diaria), la
[SPEC 13](../../specs/13-precios-por-sucursal-sepa.md) (sucursales y precios por sucursal) y la
[SPEC 17](../../specs/17-imagenes-de-productos.md) (imágenes). Las tablas, funciones y migraciones de la base están en
[`supabase/CLAUDE.md`](../../supabase/CLAUDE.md).

## Carga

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
- **Carga diaria:** tarea programada de Windows "El Changuito - SEPA ETL", todos los días a las 04:00 (carga el
  archivo publicado el día anterior); el workflow `SEPA` de GitHub Actions está desactivado por el 403 del portal
  (ver *Dónde corre*). A mano sigue funcionando `npm run sepa:etl`, y el bloqueo evita que pise a la tarea

## Dónde corre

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

## Solución de problemas

- **`sepa:etl` da `ENOTFOUND db.<ref>.supabase.co`** — la conexión directa es solo IPv6: usar la cadena del *Session pooler*
- **`sepa:etl` da `SELF_SIGNED_CERT_IN_CHAIN`** — falta o cambió `supabase/prod-ca-2021.crt` (Project Settings → Database → SSL Configuration)
- **`sepa:etl` termina con "Más de 3 días sin precios nuevos"** — no hubo carga `ok` reciente: revisar los logs de
  la tarea programada (`%LOCALAPPDATA%\el-changuito\logs\sepa-etl-*.log`) y las filas de `sepa_cargas`
- **`sepa:etl` termina como `omitida — otra carga en curso`** — otra carga (la tarea programada u otra a mano) tiene
  el bloqueo: esperar a que termine; si el proceso murió, Postgres lo suelta al cerrarse la conexión
- **El workflow SEPA de GitHub falla con `package_show … respondió 403 Forbidden`** — el portal
  `datos.produccion.gob.ar` bloquea las IP de los runners (desde el 17/11/2026; desde una conexión argentina responde
  200 con el mismo código y `User-Agent`). Por eso el workflow está desactivado y la carga corre en la tarea
  programada local (ver *Dónde corre*). Una nube cualquiera (routines, Edge Functions, un VPS) probablemente
  reciba el mismo 403: hace falta una IP argentina
- **La tarea programada no corrió** — necesita la sesión de Windows iniciada (bloqueada sirve). Ver la última
  ejecución: `Get-ScheduledTask 'El Changuito - SEPA*' | Get-ScheduledTaskInfo`; correrla ya:
  `Start-ScheduledTask 'El Changuito - SEPA ETL'`. Si `npm` no se encuentra, Node tiene que estar en el `PATH` del
  usuario o del sistema (no en el perfil de PowerShell)
- **No llega el mail de la tarea** — el final del log del día dice por qué: "Sin aviso por mail: falta …" (correr
  `scripts\sepa\set-mail.ps1`) o "No se pudo mandar el mail: …" (contraseña revocada o cambiada, o el servidor
  rechaza al remitente: volver a correr `set-mail.ps1`). Revisar también la carpeta de spam; con un SMTP que no es
  el de la casilla del remitente, el dominio del remitente tiene que estar verificado en ese proveedor
