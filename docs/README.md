# Documentación de El Changuito — ideas y features futuros

El Changuito es una lista de precios **personal/familiar**: registrar lo que se paga, comparar compras de una
fecha a otra, ver cómo suben los precios y cuánto se gasta. Esta carpeta reúne lo que **todavía no existe**
en la app (features analizados, roadmap por fases e ideas sueltas) y el detalle de lo que ya existe.

> El estado actual de la app está en el [`CLAUDE.md`](../CLAUDE.md) de la raíz (lo general: arquitectura,
> convenciones, despliegue), en los archivos de detalle de esta carpeta (tabla de abajo) y en el
> [`README.md`](../README.md) de la raíz.

## Contenido

| Archivo | Para qué sirve |
|---|---|
| [`features/`](features/) | Un archivo por feature, con problema, alcance MVP, modelo de datos y dependencias |
| [`roadmap.md`](roadmap.md) | Fases técnicas del proyecto (backend, móvil, microservicios) |
| [`pruebas-pendientes.md`](pruebas-pendientes.md) | Pruebas a mano de lo implementado que todavía no se verificó |
| [`ideas.md`](ideas.md) | Bandeja de ideas sin analizar; cuando una madura, pasa a `features/` |
| [`funcionalidades.md`](funcionalidades.md) | Estado actual: qué hace hoy cada pantalla y la lista de lo implementado |
| [`arquitectura.md`](arquitectura.md) | Estado actual: cada subsistema spec por spec y los modelos de datos |
| [`estructura.md`](estructura.md) | Estado actual: qué hay en cada carpeta y archivo |
| [`solucion-de-problemas.md`](solucion-de-problemas.md) | Problemas conocidos de la app y su solución |

## Features priorizados

Orden sugerido según dependencias técnicas: primero lo que se puede hacer con `localStorage`, después lo que
necesita backend.

| # | Feature | Fase | Estado | Depende de |
|---|---|---|---|---|
| 01 | [Calculadora de precio unitario](features/01-calculadora-precio-unitario.md) | 1 | Hecho | — |
| 02 | [Comparación por comercio](features/02-comparacion-por-comercio.md) | 1 | Parcial (spec 14: carrito por comercio) | Catálogo de comercios |
| 03 | [Lista de compras compartida](features/03-lista-compartida.md) | 2 | Idea | Backend + auth, tiempo real |
| 04 | [Promociones y productos de comercios de cercanía](features/04-promociones-comercios.md) | 2–3 | Reemplazado por 09 | — |
| 05 | [Pedidos a comercios](features/05-pedidos-a-comercios.md) | 3–4 | Idea | 03, 09 |
| 06 | [Precios de referencia (SEPA)](features/06-precios-sepa.md) | 1–2 | Hecho (specs 08–12) | Supabase (solo lectura), ETL diario |
| 07 | [Precios cercanos y extensiones del SEPA](features/07-precios-cercanos-sepa.md) | 1–2 | Hecho (specs 13 y 15–18) | 06, geolocalización; historial: Fase 2 |
| 08 | [Consulta de precios y aportes de los usuarios](features/08-consulta-y-aportes.md) | 1–2 | Hecho (specs 22–27 y 40–42; la 28, no aprobada) | 07; fotos: cuenta (spec 21) y Storage |
| 09 | [El Changuito para comercios](features/09-el-changuito-para-comercios.md) | 2–3 | En curso (specs 44 y 45 hechas; 46–52 por escribir) | 02, 21, roles, código de servidor con secretos, service worker, cobros |

**Estados posibles:** Idea · Analizado · En curso · Parcial · Hecho · Reemplazado.

## Prerrequisitos transversales

Piezas que no son features en sí, pero que varios features necesitan. Conviene resolverlas una sola vez.

| Prerrequisito | Lo necesitan | Notas |
|---|---|---|
| **Catálogo de comercios** (`Store`) | 02, 05, 09 | Hoy el comercio va copiado en cada precio, ítem del carrito y compra, y se identifica con `storeKey` (sin mayúsculas ni espacios de más: "Coto" y " coto" son el mismo; "Coto" sin barrio y en Caballito, dos). Desde la [spec 40](../specs/40-mis-aportes-y-editar-comercios.md) se edita o se junta reescribiendo todos esos registros |
| **Presentación del producto** (tamaño + unidad) | 01, 02, 06 | Resuelto en la [spec 10](../specs/10-productos-con-codigo-de-barras.md): `size` + `sizeUnit` opcionales en `Product`, cargados a mano o desde el catálogo SEPA. Falta usarlos para comparar $/kg o $/l |
| **Backend + autenticación** | 03, 05, 09 | Fase 2 del [roadmap](roadmap.md): Supabase |
| **Roles** (comerciante, empleado, admin) | 05, 09 | Desde la [spec 44](../specs/44-cuenta-de-comercio-local-y-equipo.md): dueño y empleado de un comercio (`merchant_members.role`) y admin en `app_metadata.role`, puesto por SQL |
| **Código de servidor con secretos** | 09 (filtro de fotos, Web Push, webhooks de pago) | Edge Functions de Supabase o route handlers de Next. Desde la [spec 45](../specs/45-filtro-automatico-de-fotos-y-textos.md): la Edge Function `filtro`, con los secretos de OpenAI y Anthropic |
| **Service worker** | 03 (offline), 09 (push) | Hoy la PWA solo tiene `manifest.json` |
| **Cobros** | 09 (suscripción del comerciante) | Mercado Pago (suscripciones) con webhook; facturación electrónica |

## Cómo agregar un feature

1. Si es solo una idea, anotarla en [`ideas.md`](ideas.md).
2. Cuando se analiza, crear `features/NN-nombre-corto.md` con la plantilla de abajo y sumarlo a la tabla.
3. Al implementarlo, actualizar el **Estado** acá y en el archivo del feature, y reflejar lo nuevo en
   [`funcionalidades.md`](funcionalidades.md) (la pantalla y *Estado actual*).

### Plantilla

```markdown
# NN — Nombre del feature

- **Estado:** Idea
- **Fase:** 1

## Problema
## Qué existe hoy
## Alcance MVP
## Evolución futura
## Modelo de datos propuesto
## UI/UX
## Dependencias
## Preguntas abiertas
```
