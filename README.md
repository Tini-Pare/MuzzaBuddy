# MuzzaBot: copiloto de producción para pizzerías

MuzzaBot es un chat con IA que le dice al encargado de una pizzería cuántas pizzas de cada sabor va a vender en el próximo turno y, con eso, qué tiene que comprar y preparar. La estimación tiene en cuenta el día, el clima, los feriados y los partidos de fútbol importantes. La demo corre sobre **Pomodoro & Basilico**, una pizzería ficticia de Palermo (CABA).

- **App:** [PENDIENTE: link de Vercel]
- **Video demo (2-3 min):** [PENDIENTE]

---

## Índice

1. [El problema](#el-problema)
2. [User stories](#user-stories)
3. [Qué hace MuzzaBot](#qué-hace-muzzabot)
4. [Instalación local](#instalación-local)
5. [Arquitectura](#arquitectura)
6. [Decisiones técnicas y trade-offs](#decisiones-técnicas-y-trade-offs)
7. [Bonus implementados](#bonus-implementados)
8. [Capturas](#capturas)
9. [Limitaciones conocidas](#limitaciones-conocidas)
10. [Mejoras futuras](#mejoras-futuras)

---

## El problema

**Qué necesidad cubre.** En una pizzería chica, la compra y la preparación del turno se deciden a ojo. Si se quedan cortos, a las 22 no hay más bollos o se acabó la muzzarella y se pierden ventas. Si se pasan, tiran masa leudada y verdura cortada. La demanda cambia con la lluvia, el frío, los feriados y los partidos, y no cambia igual para todos los sabores: un viernes o un feriado se venden muchas más napolitanas que un martes.

**Para quién es.** Dueños y encargados de pizzerías con delivery propio (y de otros locales con pocos productos y mucha preparación previa) que planifican la compra y la mise en place de cada turno.

**Por qué lo usarían.** Con una pregunta en lenguaje natural reciben una decisión concreta para su local:

- **Antes de comprar:** cuántas pizzas de cada sabor esperar en el turno, y por qué.
- **Antes del turno:** qué comprar, redondeado a bolsas, barras o latas, y cuántos bollos y cuánta salsa dejar listos.
- **Al cierre:** cómo les fue contra lo previsto y qué insumos sobraron o faltaron. Ese turno entra al historial y mejora la próxima estimación.

Una búsqueda en Google no resuelve esto: MuzzaBot cruza las ventas propias por sabor con el pronóstico por hora, los feriados y el fixture, y calcula la respuesta para ese turno y ese local.

**Caso de ejemplo.** Pomodoro & Basilico abre al mediodía y a la noche y vende seis sabores: muzzarella, napolitana, jamón y morrones, fugazzeta, calabresa y cuatro quesos. Los viernes y feriados sube la napolitana, con frío sube la fugazzeta y con partido de la Selección suben la muzzarella y la calabresa.

---

## User stories

### 1. Saber cuánto voy a vender

**Como** encargado, **quiero** saber cuántas pizzas de cada sabor voy a vender en un turno, **para** no quedarme corto ni preparar de más.

- [x] Al preguntar por un turno ("¿cuántas pizzas preparo el viernes a la noche?"), `predictDemand` consulta sola el pronóstico, los feriados y los partidos.
- [x] La respuesta muestra las pizzas por sabor, el total y cuánto movió cada condición (tarjeta "Qué preparar").
- [x] El cálculo lo hace el código a partir del historial guardado, no el modelo.
- [x] Si una API externa falla, la condición queda en "no" y el bot lo avisa.
- [x] Cada respuesta cita sus fuentes (Open-Meteo, Nager.Date, footballdata.io, historial del local).
- [x] Si no se aclara el turno, muestra mediodía, noche y el total del día, sumado por el código. Si falta un turno, avisa que el total no lo incluye.
- [x] Se puede preguntar por un escenario: "¿y si llueve?".

### 2. Cargar el stock hablando

**Como** encargado, **quiero** decirle al bot qué tengo ("me quedan 12 kg de muzza y media bolsa de harina"), **para** no llenar un formulario.

- [x] El modelo arma `{ insumo, cantidad, unidad }` y Zod lo valida.
- [x] El código reconoce el insumo ("muzza", "morrones") y convierte la unidad: media bolsa de harina son 12,5 kg.
- [x] Antes de guardar, el bot repite lo que entendió y pide confirmación. Lo que no reconoce no se guarda.
- [x] Si nadie cargó stock, la lista de compras lo dice.

### 3. Saber qué comprar y preparar

**Como** encargado, **quiero** saber qué comprar y cuánto preparar antes del turno, **para** no quedarme sin napolitanas un viernes ni comprar de más un martes.

- [x] `buildShoppingList` recalcula la demanda y la multiplica por las recetas.
- [x] Suma un margen (10 % por defecto, configurable), resta el stock y redondea a la unidad de compra.
- [x] Lo que alcanza con el stock no se compra, pero se informa.
- [x] Devuelve la preparación: bollos de masa y kg de salsa.
- [x] El resultado se valida con Zod y se muestra como tarjeta con casillas para tildar y un botón para copiar.
- [x] La lista se guarda para compararla al cierre.

### 4. Cerrar el turno y comparar con lo previsto

**Como** dueño, **quiero** cargar lo que se vendió y ver la diferencia con lo previsto, **para** saber qué sobró, qué faltó y ajustar las compras.

- [x] El encargado escribe las ventas ("salieron 40 muzzas, 25 napo y 12 fugazzetas") y el código asocia cada nombre a un sabor.
- [x] Antes de guardar, el bot repite lo que entendió y pide confirmación.
- [x] El turno se guarda con el clima, el feriado y el partido reales, así la próxima predicción lo usa.
- [x] `getDailySummary` devuelve un objeto validado con Zod: vendido contra previsto por sabor, diferencia en % e insumos que sobraron o faltaron. Si no cumple el schema, no se muestra. Sin turno, resume el día completo.

### 5. Conversación que no se pierde

**Como** encargado, **quiero** que la conversación quede guardada, **para** retomarla más tarde.

- [x] Al recargar, el historial sigue ahí. Cada conversación tiene su link (`/?c=<id>`) y aparece en la barra lateral.
- [x] El modelo recibe los últimos 20 mensajes, así usa lo dicho antes.
- [x] Cada respuesta se puede calificar con pulgar arriba o abajo y un motivo.
- [x] Las conversaciones se pueden renombrar desde el menú `⋯` de la barra lateral.
- [x] Las conversaciones se pueden eliminar desde el menú `⋯` de la barra lateral, con confirmación. Las listas de compras se conservan.

---

## Qué hace MuzzaBot

El modelo decide qué tools llamar según la conversación:

| Tool | Qué hace | Fuente |
| --- | --- | --- |
| `getForecast` | Clima del turno: temperatura promedio y lluvia en sus horas | [Open-Meteo](https://open-meteo.com) |
| `getHolidays` | Si la fecha es feriado nacional y cuál | [Nager.Date](https://date.nager.at) |
| `getMatches` | Partidos del día de la Selección, Boca, River y finales, con turno e importancia | [footballdata.io](https://footballdata.io) |
| `predictDemand` | Pizzas por sabor para un turno o para el día (los dos turnos y el total), con las condiciones detectadas | Las tres APIs + historial en Supabase |
| `updateStock` | Carga el stock contado, en dos pasos (mostrar y confirmar) | Supabase |
| `buildShoppingList` | Lista de compras y preparación | Recetas y stock en Supabase |
| `saveShiftSales` | Guarda las ventas de un turno, en dos pasos | Supabase + las tres APIs |
| `getDailySummary` | Vendido contra previsto e insumos, de un turno o del día | Supabase |
| `getSalesHistory` | Ventas pasadas por sabor, día de la semana o mes, en un gráfico de barras, con filtros de fechas, turno y día de la semana | Historial en Supabase |

**Fuera del alcance:** cadetes y reparto, stock en tiempo real, integración con la caja, varios locales por cuenta.

**Datos de ejemplo:** el historial es sintético y lo genera `scripts/generate-seed.ts` de forma determinista: un año de turnos (5/1 al 20/12/2026) con ventas por sabor que dependen del día, el clima, los feriados y los partidos.

---

## Instalación local

Requisitos: Node 20 o superior, un proyecto de Supabase, una key de OpenAI y una de footballdata.io.

```bash
git clone https://github.com/Tini-Pare/MuzzaBuddy.git
cd MuzzaBuddy
npm install
cp .env.example .env.local   # completar las variables de la tabla
```

Base de datos (en el SQL Editor de Supabase, en este orden):

1. `supabase/migrations/20261221120000_init_schema.sql`: crea las tablas.
2. `supabase/seed.sql`: carga el local, la carta, las recetas, el stock inicial y el historial.

```bash
npm run dev    # http://localhost:3000
npm test       # Vitest, sin red
npx tsx scripts/evaluate-demand.ts            # error de la predicción
npx tsx scripts/generate-seed.ts > supabase/seed.sql   # regenerar los datos
```

### Variables de entorno

| Variable | Para qué | Dónde se consigue |
| --- | --- | --- |
| `OPENAI_API_KEY` | El modelo de lenguaje | platform.openai.com |
| `OPENAI_MODEL` | Modelo a usar. Por defecto `gpt-5.4-mini` | |
| `SUPABASE_URL` | URL del proyecto | Supabase > Project Settings > API |
| `SUPABASE_SERVICE_ROLE_KEY` | Acceso desde el servidor. Nunca llega al navegador | Supabase > Project Settings > API |
| `FOOTBALLDATA_API_KEY` | Partidos de fútbol | footballdata.io/signup (plan gratis) |

Las primeras cuatro se validan con Zod (`src/lib/env.ts`): si falta una, el error dice cuál. Sin `FOOTBALLDATA_API_KEY` la app funciona y avisa que no pudo consultar partidos. Open-Meteo y Nager.Date no piden key.

---

## Arquitectura

**Stack:** Next.js 16 (App Router) con TypeScript, Vercel AI SDK 7 con OpenAI, Zod 4, Supabase y Vitest. Deploy en Vercel.

```
Navegador (React, useChat)
  │  streaming, estados de carga / error / éxito, tarjetas, paletas, feedback, panel de debug
  ▼
POST /api/chat
  │  1. límite de 10 mensajes por minuto por cliente (429 con Retry-After)
  │  2. valida el body con Zod y los mensajes con safeValidateUIMessages
  │  3. guarda el mensaje del usuario en Supabase
  │  4. streamText(instrucciones, últimos 20 mensajes, tools, stopWhen: stepCountIs(6))
  │  5. manda tokens y tiempos de cada tool en la metadata del mensaje
  │  6. al terminar, guarda la respuesta
  ▼
Tools (el modelo elige)            cada ejecución se mide y se guarda en tool_runs
  ├─ getForecast ─────── Open-Meteo
  ├─ getHolidays ─────── Nager.Date
  ├─ getMatches ──────── footballdata.io + regla de importancia
  ├─ predictDemand ───── señales en paralelo + promedios sobre el historial
  ├─ updateStock ─────── reconocimiento de nombres + conversión de unidades
  ├─ buildShoppingList ─ demanda × recetas + margen − stock, redondeo a packs
  ├─ saveShiftSales ──── ventas + clima/feriado/partido reales → historial
  ├─ getDailySummary ─── vendido vs previsto, validado con Zod
  └─ getSalesHistory ─── suma del historial por sabor
```

```
src/
  app/api/chat/route.ts       endpoint del chat
  app/api/feedback/route.ts   calificaciones
  app/api/conversations/[id]/route.ts   leer, renombrar o eliminar una conversación
  components/                 Chat, tarjetas, panel de debug (lógica de formato en *Ui.ts, con tests)
  lib/
    clients/                  un cliente por API (openMeteo, nagerDate, footballData)
    signals/                  feriados, partidos y la junta de señales de un turno
    domain/                   lógica pura: fechas, clima, demanda, nombres, unidades, compras, resumen
    data/                     acceso a Supabase
    tools/                    definición de cada tool para el AI SDK
    forecast.ts, shoppingList.ts, stock.ts, closing.ts   orquestan dominio + datos + APIs
    http.ts                   fetch con timeout, reintento, 429 y validación
scripts/                      generador del seed y evaluación de la predicción
supabase/                     migración y seed
```

### Modelo de datos

| Tabla | Guarda |
| --- | --- |
| `restaurants` | el local y su ubicación |
| `products` | los sabores |
| `ingredients` | insumos, unidad, unidad de compra y stock contado |
| `recipe_items` | cuánto de cada insumo lleva cada sabor |
| `shift_history` | un turno por fila: pedidos, clima, feriado y partido |
| `shift_product_sales` | unidades vendidas por sabor en cada turno |
| `shopping_lists` / `shopping_list_items` | cada lista generada, con la predicción que la originó |
| `conversations` / `messages` | el chat, en el formato del AI SDK |
| `message_feedback` | una calificación por mensaje |
| `tool_runs` | cada llamada a una tool: argumentos, resultado, estado y duración |
| `football_matches` | quedó en el esquema, pero la app no la usa: los partidos salen solo de la API |

Row Level Security está activado sin políticas: solo el servidor, con la service role key, lee y escribe.

---

## Decisiones técnicas y trade-offs

### Por qué estas APIs

| API | Por qué | Trade-off |
| --- | --- | --- |
| Open-Meteo | Pronóstico por hora sin key, y también los últimos ~90 días para guardar el clima real al cerrar un turno | Uso gratuito solo no comercial. Pronostica hasta 16 días |
| Nager.Date | Feriados de Argentina sin key, una respuesta por año que se guarda en caché | Solo feriados nacionales; no trae todos los días no laborables |
| footballdata.io | API de fixtures con plan gratis | 1.000 consultas por mes (cada fecha usa 2, porque la API agrupa los días en UTC) y 5 ligas: el gratis trae el Mundial y la Copa Argentina, no la Liga Profesional ni la Libertadores (plan Pro). Pide key |

Antes probé TheSportsDB: la key pública gratis devuelve solo 3 partidos por día, así que no servía.

### Por qué Vercel AI SDK y no LangChain

Trae tool calling nativo con schemas de Zod, streaming y el bucle de varios pasos con muy poco código, y está pensado para Next.js. LangChain suma abstracciones que este caso no necesita.

### La lógica de negocio queda fuera del LLM

El modelo interpreta la intención, elige las tools y redacta. Los números los calcula el código:

- **Predicción por promedios** (`src/lib/domain/demand.ts`):
  1. **Base:** promedio de los últimos 8 turnos "normales" (sin lluvia, frío, feriado ni partido) del mismo día de la semana y turno.
  2. **Factor por condición y por sabor:** ventas en los turnos que tuvieron solo esa condición, divididas por la base de esos mismos turnos. Si hay menos de 3 turnos con esa condición, el factor es 1 y el bot lo avisa.
  3. **Predicción** = base × factores de las condiciones del día.
- **Lista de compras** (`domain/shopping.ts`): pizzas por sabor × receta, sumado por insumo, × (1 + margen), menos stock, redondeado hacia arriba a la unidad de compra.
- **Partido importante** (`domain/matches.ts`): Selección, Superclásico o final es importancia alta; otro partido de Boca o River es media. Solo la alta cuenta para la predicción.
- **Nombres y unidades** (`domain/names.ts`, `domain/units.ts`): "muzzas", "napo" o "morrones" se asocian por código, no por el modelo.

**Por qué promedios y no una regresión.** Con un historial corto, un modelo más complejo sobreajusta. Un promedio por condición se explica en una frase ("los feriados la napolitana sube 39 %") y el encargado lo puede comparar con su experiencia.

**Cuánto mejora.** `scripts/evaluate-demand.ts` predice cada turno de las últimas 10 semanas del historial usando solo los datos anteriores, y compara contra el promedio simple del mismo día y turno (error absoluto medio, en pizzas):

| | MuzzaBot | Promedio simple |
| --- | --- | --- |
| Total del turno (140 turnos) | **11,2** | 14,8 |
| Turnos con lluvia, frío, feriado o partido (42) | **19,2** | 28,0 |
| Por sabor (840 casos) | **3,6** | 3,8 |

La evaluación usa las condiciones que realmente ocurrieron, como si el pronóstico fuera perfecto, y datos simulados.

**Por qué los dos turnos y no la media.** Si la pregunta no dice el turno, el bot muestra mediodía, noche y el total. A la noche se vende varias veces más que al mediodía, así que la media no serviría para preparar ninguno de los dos.

### Estados del chat y paletas

- **Carga:** la mascota piensa hasta que termina la respuesta y cada pastilla gira mientras se consulta su dato. **Error:** un aviso con botón para reintentar. **Éxito:** cada respuesta que llegó al cierre dice "Respuesta completa"; si se frenó o falló, no lo dice.
- **Seis paletas en claro y oscuro:** los colores son variables CSS que dependen de `data-palette` y `data-theme` en `<html>`, así ningún componente sabe qué paleta está activa. La elección se guarda en `localStorage` y un script en el `<head>` la aplica antes del primer pintado, para que no parpadee. Sin elección, se usa Albahaca con el tema del sistema.

### Manejo de errores y casos borde

Todas las llamadas externas pasan por `fetchJson` (`src/lib/http.ts`):

- **Timeout** de 8 segundos.
- **Un reintento** ante 5xx o error de red.
- **429:** si la API pide esperar hasta 2 segundos (`Retry-After`), espera y reintenta una vez; si pide más, devuelve `rate_limited` con los segundos.
- **Validación** con Zod: si la respuesta no cumple el schema, se trata como error.
- **Nunca lanza:** devuelve `{ ok: true, data }` o `{ ok: false, reason }`, y la tool le pasa al modelo un motivo en español.

| Caso | Qué hace |
| --- | --- |
| Falla el clima, los feriados o los partidos | Predice sin esa condición y lo avisa |
| Fecha a más de 16 días | getForecast lo rechaza sin llamar a la API |
| Pocos turnos con una condición | Factor 1 y una nota |
| Sin clave de footballdata.io o clave rechazada | Sigue sin partidos y lo dice |
| Insumo o sabor que no existe | No se guarda y el bot pregunta |
| Ventas de un turno futuro | Se rechazan |
| No se pudo guardar la lista o la conversación | La respuesta se muestra igual y avisa |
| Mensaje vacío, largo o mal formado | Se rechaza en el cliente y en el servidor (400) |
| Demasiados mensajes seguidos | 429 con los segundos a esperar |
| Pregunta fuera de tema | El bot reencauza sin llamar tools |

### Estrategia de prompts

- **Instrucciones** (`src/lib/prompts/system.ts`): rol, fecha de hoy en Buenos Aires, turnos y sabores, y reglas: no inventar números, citar fuentes, pasar fechas relativas a YYYY-MM-DD, mostrar los dos turnos y el total si no se aclara cuál (al cargar ventas, preguntarlo), explicar los `ok: false`.
- **Qué tool usar** para cada tipo de pregunta, y **ejemplos few-shot** (un turno, un escenario hipotético, una pregunta fuera de tema).
- **Confirmación en dos pasos** para todo lo que escribe en la base (stock y ventas): primero `confirm: false`, después `confirm: true`.
- **Historial:** los últimos 20 mensajes.
- **Salida estructurada:** las tools devuelven objetos tipados; el resumen del turno además se valida con Zod antes de mostrarse.

---

## Bonus implementados

- [x] **Streaming** de respuestas, con pastillas que muestran en vivo qué se consultó (clima, feriados, partidos, demanda, compras): giran, terminan en tilde o avisan si falló.
- [x] **Feedback:** pulgar arriba o abajo con motivo, guardado en `message_feedback` y visible al recargar.
- [x] **Panel de debug:** por respuesta, las tools en orden con argumentos, salida y tiempo, y los tokens de entrada y salida.
- [x] **Tests:** 159 tests con Vitest, sin red (cliente HTTP, predicción, compras, unidades, cierre, tools con fetch simulado).
- [x] **Rate limiting:** 10 mensajes por minuto por cliente en `/api/chat`.
- [x] **Observabilidad:** cada tool queda en `tool_runs` y se loguea en JSON, igual que cada respuesta (tokens, duración, tools).
- [x] **Accesibilidad:** Enter envía y Shift + Enter hace salto de línea, `aria-live` en el chat, botones con `aria-label`, respeta `prefers-reduced-motion`. El estado del chat (pensando, escribiendo, error, listo) también se anuncia a los lectores de pantalla.

---

## Capturas

[PENDIENTE: plan del turno, lista de compras, resumen y panel de debug]

---

## Limitaciones conocidas

- El historial es sintético: muestra el flujo, no valida la precisión.
- El plan gratis de footballdata.io no trae la Liga Profesional ni la Libertadores, así que un Boca-River por la liga no se detecta.
- No hay integración con la caja: las ventas se cargan a mano en el chat.
- El stock es una foto que carga el encargado, no un inventario.
- El pronóstico llega hasta 16 días y el clima pasado, hasta unos 90.
- Si al cerrar un turno no hay clima, se guarda con 18 °C y sin lluvia, marcado como simulado.
- Un solo local y sin login: cualquiera que tenga el link puede ver, renombrar y eliminar las conversaciones.
- La caché y el rate limit son en memoria: en Vercel cada instancia lleva su cuenta.

## Mejoras futuras

- Importar las ventas desde el sistema de caja.
- Descontar el stock con cada venta.
- Aprender qué partidos mueven la demanda a partir del historial.
- Login y varios locales, con políticas de Row Level Security.
- Caché y rate limit compartidos (por ejemplo, Redis).
- Mandar la lista de compras por WhatsApp al proveedor.
