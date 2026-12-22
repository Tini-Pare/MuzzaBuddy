# MuzzaBot: copiloto de producción para pizzerías

MuzzaBot es un chat con IA que le dice al encargado de una pizzería cuántas pizzas de cada variedad va a vender en el próximo turno y, con eso, qué tiene que comprar y preparar. La estimación tiene en cuenta el clima, el día, los feriados y los partidos de fútbol importantes. La demo corre sobre **Pomodoro & Basilico**, una pizzería ficticia de Palermo (CABA).

- **App:** [PENDIENTE: link de Vercel]
- **Video demo (2-3 min):** [PENDIENTE: Loom o YouTube unlisted]

> README provisional. Lo marcado como **[PENDIENTE]** depende del deploy o de código que todavía no está.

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

**Qué necesidad cubre.** En una pizzería chica, la compra y la preparación del turno se deciden a ojo. Si se quedan cortos, a las 22 no hay más bollos de masa o se acabó la muzzarella, y se pierden ventas. Si se pasan, tiran masa leudada, salsa y verdura cortada. La demanda cambia mucho con la lluvia, el frío, los feriados y los partidos, y no cambia igual para todas las variedades: un viernes o un feriado se venden muchas más napolitanas que un martes.

**Para quién es.** Dueños y encargados de pizzerías (y de otros locales de comida con pocas variedades y mucha preparación previa) que planifican la compra y la mise en place de cada turno.

**Por qué lo usarían.** Con una pregunta en lenguaje natural, el encargado recibe una decisión concreta para su local, no información general:

- **Antes de comprar:** cuántas pizzas de cada variedad esperar en el turno, explicado según el clima, el día, los feriados y los partidos.
- **Antes del turno:** la lista de insumos a comprar y lo que hay que dejar preparado (bollos de masa, salsa, verdura cortada).
- **Al cierre:** cómo le fue contra lo previsto, con faltantes y sobrantes. Esos datos mejoran la próxima estimación.

Una búsqueda en Google no resuelve esto: MuzzaBot cruza las ventas propias del local, por variedad, con el clima por hora, los feriados y el fixture, y calcula la respuesta para ese turno y ese local.

**Caso de ejemplo.** Pomodoro & Basilico tiene un mediodía tranquilo y una noche fuerte. Vende muzzarella, napolitana, fugazzeta, margherita y especial **[PENDIENTE: confirmar la carta de la demo]**. Las noches de lluvia y frío, los viernes, los feriados y los partidos de la Selección o los clásicos suben las ventas, y la napolitana sube más que el resto.

---

## User stories

### 1. Saber cuánto voy a vender

**Como** encargado de una pizzería,
**quiero** saber cuántas pizzas de cada variedad voy a vender en un turno,
**para** no quedarme corto ni preparar de más.

Criterios de aceptación:

- [ ] Al preguntar por un turno ("¿cómo viene el viernes a la noche?"), el bot consulta el pronóstico, los feriados y los partidos sin que el usuario se lo pida.
- [ ] La respuesta incluye las pizzas estimadas por variedad, el total y los factores que influyeron (lluvia, temperatura, día, feriado, partido).
- [ ] El cálculo lo hace el código a partir del historial guardado, no el modelo.
- [ ] Si una API externa falla, el bot lo dice y estima sin ese factor, aclarando que es menos preciso.
- [ ] La respuesta cita la fuente de cada dato externo (pronóstico, feriado, partido).

### 2. Saber qué comprar y preparar

**Como** encargado,
**quiero** que el bot convierta la estimación en una lista de compras y de preparación,
**para** dejar todo listo antes de que abra el turno.

Criterios de aceptación:

- [ ] El bot devuelve los insumos a comprar con cantidad y unidad (kg de muzzarella, kg de tomate, atados de albahaca, ...), calculados con las recetas del local.
- [ ] Incluye lo que hay que preparar: bollos de masa, salsa, verdura cortada.
- [ ] Si el usuario dice lo que ya tiene en stock, el bot lo descuenta.
- [ ] Suma un margen de seguridad configurable y dice cuál usó.
- [ ] La lista se devuelve como JSON validado con un schema y se muestra como tabla, lista para copiar.

### 3. Revisar cómo fue el turno

**Como** dueño del negocio,
**quiero** comparar lo que vendí con lo que se había previsto,
**para** ajustar las compras y que la próxima estimación sea mejor.

Criterios de aceptación:

- [ ] El usuario carga las ventas del turno por variedad, escritas en el chat.
- [ ] El bot muestra lo vendido contra lo previsto por variedad, y qué faltó o sobró.
- [ ] El resumen se genera como JSON validado con un schema y se muestra como tarjeta.
- [ ] Las ventas del turno se suman al historial que usa la estimación.

### 4. Conversación que no se pierde

**Como** encargado,
**quiero** que la conversación quede guardada,
**para** retomarla más tarde o desde otro dispositivo.

Criterios de aceptación:

- [ ] Al recargar la página, el historial sigue ahí (cada conversación tiene su link, `/?c=<id>`).
- [ ] El bot usa lo dicho antes en la conversación (por ejemplo, el stock ya informado) sin pedirlo de nuevo.
- [ ] Cada respuesta se puede calificar con pulgar arriba o abajo, y la calificación se guarda.

---

## Qué hace MuzzaBot

El modelo decide qué tools llamar según la conversación:

| Tool | Qué hace | Fuente |
| --- | --- | --- |
| `getForecast` | Pronóstico por hora del turno (lluvia, temperatura) | [Open-Meteo](https://open-meteo.com) (API externa) |
| `getHolidays` | Feriados de Argentina para la fecha | [Nager.Date](https://date.nager.at) (API externa) |
| `getFootballMatches` | Partidos del día y si alguno es importante (Selección, clásicos, finales) | [TheSportsDB](https://www.thesportsdb.com) (API externa) **[PENDIENTE: confirmar la API]** |
| `predictDemand` | Pizzas estimadas por variedad para el turno | Historial de ventas en Supabase |
| `buildPrepList` | Insumos a comprar y preparación, a partir de la estimación y las recetas | Recetas en Supabase |
| `getShiftSummary` | Vendido contra previsto, con faltantes y sobrantes, en JSON validado | Supabase |

**Fuera del alcance:** cadetes, reparto y recorridos; stock en tiempo real; integración con el sistema de caja; varios locales por cuenta; modelos predictivos complejos.

**Datos de ejemplo:** el historial de la demo es sintético y está marcado como tal. Lo genera un script determinista para Pomodoro & Basilico, con casi un año de turnos (5/1 al 20/12/2026) y ventas por variedad. Sirve para mostrar el flujo, no para validar la precisión.

---

## Instalación local

Requisitos: Node 20 o superior, una cuenta de Supabase y una key de OpenAI.

```bash
git clone https://github.com/Tini-Pare/MuzzaBuddy.git
cd MuzzaBuddy
npm install
cp .env.example .env.local   # completar las variables de la tabla de abajo
```

Base de datos (en el SQL Editor de Supabase, en este orden):

1. `supabase/migrations/20261221120000_init_schema.sql`: crea las tablas.
2. `supabase/seed.sql`: carga la pizzería, la carta, las recetas y el historial.

Para regenerar los datos simulados:

```bash
npx tsx scripts/generate-seed.ts > supabase/seed.sql
```

Después:

```bash
npm run dev    # http://localhost:3000
npm test       # Vitest
```

### Variables de entorno

Se validan con Zod al arrancar (`src/lib/env.ts`): si falta una, el error dice cuál.

| Variable | Para qué | Dónde se consigue |
| --- | --- | --- |
| `OPENAI_API_KEY` | LLM: intención, respuesta y JSON | platform.openai.com |
| `OPENAI_MODEL` | Modelo a usar. Por defecto `gpt-5.4-mini` | — |
| `SUPABASE_URL` | URL del proyecto de Supabase | Project Settings > API |
| `SUPABASE_SERVICE_ROLE_KEY` | Acceso desde el servidor. Nunca se expone al navegador | Project Settings > API |
| `THESPORTSDB_API_KEY` | Partidos de fútbol. Opcional: por defecto usa la key pública gratuita `123` | thesportsdb.com |

Open-Meteo y Nager.Date no necesitan key. La ubicación del local (para el clima) está en la tabla `restaurants`.

---

## Arquitectura

**Stack:** Next.js 16 (App Router) con TypeScript, Vercel AI SDK 7 con OpenAI, Zod 4, Supabase y Vitest. Deploy en Vercel.

```
Navegador (Next.js + React)
  │  useChat: streaming, estados de carga / error / éxito, tablas y tarjetas, feedback
  ▼
POST /api/chat  (Route Handler)
  │  1. valida el body con Zod (id de conversación, mensajes)
  │  2. arma las instrucciones del sistema con la fecha de hoy en Buenos Aires
  │  3. streamText(modelo, instrucciones, últimos 20 mensajes, tools, stopWhen: stepCountIs(5))
  │  4. al terminar el stream, guarda la conversación en Supabase
  ▼
Tools (el modelo decide cuáles llamar)
  ├─ getForecast ──────── Open-Meteo ─────── clima por hora del turno
  ├─ getHolidays ──────── Nager.Date ─────── feriados de Argentina
  ├─ getFootballMatches ─ TheSportsDB ────── partidos del día + regla de "partido importante"
  ├─ predictDemand ────── lógica propia ──── promedios sobre el historial de ventas
  ├─ buildPrepList ────── lógica propia ──── estimación × recetas + margen − stock
  └─ getShiftSummary ──── Supabase ───────── vendido vs previsto, JSON validado con Zod
```

Cada tool tiene tres partes separadas: el `inputSchema` (Zod) que ve el modelo, un cliente HTTP que valida la respuesta de la API, y una función pura con la lógica de negocio, que se testea sin red.

```
src/
  app/
    api/chat/route.ts     endpoint del chat
    page.tsx
  components/Chat.tsx
  lib/
    clients/              un cliente por API externa (openMeteo.ts, nagerDate.ts, theSportsDb.ts)
    domain/               lógica de negocio pura (estimación, lista de compras, resumen)
    tools/                definición de cada tool para el AI SDK
    prompts/system.ts     instrucciones y ejemplos few-shot
    http.ts               fetch con timeout, reintento, 429 y validación
    env.ts                variables de entorno validadas
    chatStore.ts          persistencia de conversaciones
scripts/generate-seed.ts  datos simulados
supabase/                 migración y seed
```

### Modelo de datos (Supabase)

| Tabla | Guarda |
| --- | --- |
| `restaurants` | el local, con su ubicación (para el pronóstico) |
| `products` | la carta: cada sabor de pizza |
| `ingredients` | insumos, con su unidad, su unidad de compra (bolsa, barra, lata) y el stock contado |
| `recipe_items` | cuánto de cada insumo lleva cada sabor |
| `shift_history` | un turno por fila: pedidos, clima, feriado y partido |
| `shift_product_sales` | unidades vendidas por sabor en cada turno |
| `football_matches` | partidos importantes (Selección, clásicos, finales) |
| `shopping_lists` / `shopping_list_items` | cada lista de compras generada, con la estimación que la originó |
| `conversations` | una fila por conversación, con su título |
| `messages` | los mensajes en el formato del AI SDK (`parts` en jsonb), en orden |
| `message_feedback` | pulgar arriba o abajo, uno por mensaje |
| `tool_runs` | cada llamada a una tool: argumentos, resultado, duración y error |

Row Level Security está activado sin políticas: solo el servidor, con la service role key, lee y escribe.

---

## Decisiones técnicas y trade-offs

### Por qué estas APIs

| API | Por qué | Trade-off |
| --- | --- | --- |
| Open-Meteo | Pronóstico por hora sin key. Gratis para uso no comercial: 10.000 llamadas por día y 600 por minuto | Un producto comercial necesitaría el plan pago |
| Nager.Date | Feriados de Argentina sin key, con una respuesta simple | Solo feriados nacionales |
| TheSportsDB | Fixture de la Liga Profesional y de otras competencias con una key pública gratuita (30 pedidos por minuto) | El plan gratuito devuelve pocos eventos por consulta. Qué partido es "importante" lo decide una regla propia, no la API |

Elegí APIs sin key o con key pública para que cualquiera pueda clonar el proyecto y correrlo en minutos.

### Por qué Vercel AI SDK y no LangChain

El SDK trae tool calling nativo con schemas de Zod, streaming y el bucle de varios pasos (`stopWhen`) con muy poco código, y está pensado para Next.js. LangChain suma abstracciones que este caso no necesita y que harían más difícil explicar cada línea.

### La lógica de negocio queda fuera del LLM

El modelo interpreta la intención, elige las tools y redacta la respuesta. Los números los calcula el código:

- **Estimación por promedios:** parte del promedio de pizzas vendidas en los últimos turnos del mismo día y turno (por ejemplo, viernes noche). Después aplica un factor por cada condición (lluvia, frío, feriado, partido importante). Cada factor es el promedio de ventas con esa condición dividido el promedio sin ella, calculado sobre el mismo historial.
- **Por variedad:** cada variedad tiene su propia participación en cada condición. Así el bot capta, por ejemplo, que los viernes y feriados la napolitana pesa más.
- **Lista de compras:** `pizzas estimadas por variedad × receta`, sumado por insumo, más un margen de seguridad (por defecto 10 %), menos el stock que informe el usuario, redondeado a la unidad de compra. **[PENDIENTE: confirmar el margen]**
- **Partido importante:** una regla propia decide si un partido mueve la demanda (Selección, clásicos, finales y equipos con mucha hinchada en la zona).

**Por qué promedios y no un modelo más complejo:** con un historial corto, un modelo complejo sobreajusta. Un promedio por condición se explica en una frase ("los viernes de lluvia vendés 18 % más") y el encargado puede verificarlo con su experiencia. Lo comparo contra el promedio simple del mismo día y turno usando el error absoluto medio (MAE). **[PENDIENTE: MAE de los dos métodos]**

### Manejo de errores y casos borde

Todas las llamadas externas pasan por `fetchJson` (`src/lib/http.ts`):

- **Timeout** de 8 segundos (`AbortSignal.timeout`).
- **Un reintento** ante un error 5xx o un error de red.
- **429 (rate limit):** no reintenta. Devuelve `rate_limited` para que el bot avise y siga con lo que tiene.
- **Validación:** la respuesta se parsea con Zod. Si no cumple el schema, se trata como error y no le llega al modelo.
- **Resultado tipado:** nunca lanza una excepción. Devuelve `{ ok: true, data }` o `{ ok: false, reason }` (`timeout`, `rate_limited`, `http_error`, `invalid_response`, `network`), y el modelo le explica al usuario qué pasó.

| Caso | Qué hace el bot |
| --- | --- |
| Falla una API externa (clima, feriados o partidos) | Estima sin ese factor y avisa que es menos preciso |
| Fecha fuera del pronóstico (más de 16 días) | Lo dice y estima sin clima |
| Pocos turnos parecidos en el historial | Usa el promedio general del turno y lo aclara |
| Una variedad nueva sin historial | La deja fuera de la estimación y lo dice |
| Ventas o stock mal cargados (variedad que no existe, número negativo) | Lo rechaza la validación con Zod y el bot pide corregirlo |
| Mensaje vacío, demasiado largo o request mal formada | Se rechaza en el cliente y en el servidor (400) |
| Pregunta fuera de tema | El bot reencauza la conversación hacia la operación del local |

### Estrategia de prompts

- **Instrucciones del sistema** (`src/lib/prompts/system.ts`): presentan a MuzzaBot como copiloto de Pomodoro & Basilico, incluyen la fecha de hoy en Buenos Aires y fijan las reglas. Responde en español, no inventa números (todo número sale de una tool), cita la fuente de cada dato externo y pregunta si falta un dato clave (fecha, turno, stock).
- **Few-shot:** ejemplos cortos de qué tools llamar según la pregunta. Por ejemplo, "¿cómo viene el viernes?" lleva a `getForecast` + `getHolidays` + `getFootballMatches` + `predictDemand`, y "¿qué compro para mañana?" agrega `buildPrepList`.
- **Descripciones de las tools** escritas para el modelo: cuándo usar cada una y cuándo no.
- **Historial:** al modelo van los últimos 20 mensajes de la conversación, para que recuerde el stock o las ventas ya cargadas sin gastar tokens de más.
- **Salida estructurada:** `buildPrepList` y `getShiftSummary` devuelven objetos validados con Zod que la interfaz muestra como tabla y como tarjeta.

---

## Bonus implementados

**[PENDIENTE: dejar marcados solo los que estén terminados]**

- [ ] **Streaming** de respuestas (Vercel AI SDK)
- [ ] **Sistema de feedback:** pulgar arriba o abajo por respuesta, guardado en `message_feedback`
- [ ] **Panel de debug:** tools llamadas, argumentos, tiempos y tokens por mensaje (desde `tool_runs`)
- [ ] **Tests con Vitest:** cliente HTTP (timeout, 429, schema inválido), generador del seed, estimación por promedios y lista de compras
- [ ] **Tool calling nativo y few-shot** (valorados en la consigna)

---

## Capturas

**[PENDIENTE]**

1. Estimación de un turno con partido y lluvia, con los factores y las fuentes.
2. Lista de compras y preparación.
3. Tarjeta de vendido contra previsto.
4. Panel de debug abierto.

---

## Limitaciones conocidas

- El historial de la demo es sintético: muestra el flujo, no valida la precisión.
- Las ventas por variedad se cargan a mano en el chat. No hay integración con la caja.
- El stock no se guarda: el usuario lo informa cuando pide la lista.
- Qué partido es "importante" sale de una regla fija, no de datos de audiencia.
- El plan gratuito de TheSportsDB devuelve pocos eventos por consulta.
- El pronóstico llega hasta 16 días. Más allá no hay clima.
- Un solo local y sin login: cualquiera con el link ve la misma demo.
- El uso gratuito de Open-Meteo es solo para fines no comerciales.
- El endpoint del chat no tiene rate limiting propio.

## Mejoras futuras

- Importar las ventas por variedad desde el sistema de caja.
- Guardar el stock y descontarlo solo con cada venta.
- Aprender qué partidos mueven la demanda a partir del propio historial.
- Login y varios locales por cuenta, con políticas de Row Level Security en Supabase.
- Rate limiting por IP en `/api/chat`.
- Mandar la lista de compras por WhatsApp al proveedor.
