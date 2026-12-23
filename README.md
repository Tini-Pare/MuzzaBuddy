# MuzzaBot: copiloto de producción para pizzerías

MuzzaBot es un chat con IA que le dice al encargado de una pizzería cuántas pizzas de cada sabor va a vender en el próximo turno y, con eso, qué tiene que comprar y preparar. La estimación tiene en cuenta el día, el clima, los feriados y los partidos de fútbol importantes. La demo corre sobre **Pomodoro & Basilico**, una pizzería ficticia de Palermo (CABA).

- **App:** [PENDIENTE: link de Vercel]
- **Para entrar:** usuario `test_admin`. [PENDIENTE: decidir cómo se comparte la contraseña]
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
- **Al cierre:** cómo les fue contra lo previsto y cuánto se estima que sobró o faltó de cada insumo. Ese turno entra al historial y mejora la próxima estimación.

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
- [x] Se puede preguntar por un escenario: "¿y si llueve?". La tarjeta muestra lo supuesto en lugar del dato real.
- [x] En Nochebuena, Navidad, Fin de Año y Año Nuevo aclara que el número es el de un día común y pregunta si el local abre.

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
- [x] Sirve para varios días, seguidos o salteados ("los próximos 3 días", "solo las noches de esta semana", hasta 7 por lista). El modelo decide qué días y turnos cubrir; el código predice cada uno con su clima, feriados y partidos, y devuelve una sola lista. Los turnos de hoy que ya terminaron no se cuentan.
- [x] Usa lo hablado: si después dicen "¿y si cerramos la noche de Navidad?" o "¿y si el viernes no llueve?", repite el cálculo anterior con ese cambio y compara antes y ahora. El cambio sigue valiendo en las preguntas siguientes. Las listas con condiciones supuestas no se guardan para el cierre.
- [x] Si preguntan "¿me alcanza la harina para mañana?", el veredicto lo calcula el código (`stockAnswer`), no el modelo.
- [x] Devuelve la preparación: bollos de masa y kg de salsa.
- [x] El resultado se valida con Zod y se muestra como tarjeta con casillas para tildar y un botón para copiar.
- [x] La lista se guarda para compararla al cierre.

### 4. Cerrar el turno y comparar con lo previsto

**Como** dueño, **quiero** cargar lo que se vendió y ver la diferencia con lo previsto, **para** saber qué sobró, qué faltó y ajustar las compras.

- [x] El encargado escribe las ventas ("salieron 40 muzzas, 25 napo y 12 fugazzetas") y el código asocia cada nombre a un sabor.
- [x] Antes de guardar, el bot repite lo que entendió y pide confirmación.
- [x] El turno se guarda con el clima, el feriado y el partido reales, así la próxima predicción lo usa.
- [x] `getDailySummary` devuelve un objeto validado con Zod: vendido contra previsto por sabor, diferencia en % y sobrante o faltante estimado de insumos (según las recetas, no es stock contado). Si no cumple el schema, no se muestra. Sin turno, resume el día completo.

### 5. Conversación que no se pierde

**Como** encargado, **quiero** que la conversación quede guardada, **para** retomarla más tarde.

- [x] Al recargar, el historial sigue ahí. Cada conversación tiene su link (`/?c=<id>`) y aparece en la barra lateral.
- [x] El modelo recibe los últimos 20 mensajes, así usa lo dicho antes.
- [x] La respuesta se puede frenar: se corta también en el servidor y al recargar queda como "Respuesta detenida".
- [x] Cada respuesta se puede calificar con pulgar arriba o abajo y un motivo.
- [x] La IA le pone un título corto y formal a cada conversación nueva, con la fecha del turno, sin demorar la respuesta. Si falla, queda el comienzo del primer mensaje; un nombre puesto a mano no se pisa.
- [x] Las conversaciones se pueden renombrar desde el menú `⋯` de la barra lateral.
- [x] Las conversaciones se pueden eliminar desde el menú `⋯` de la barra lateral, con confirmación. Las listas de compras se conservan.

### 6. Usar mis propias ventas y mi carta

**Como** dueño, **quiero** importar las ventas que ya tengo y agregar mis sabores, **para** que la predicción salga de mi local y no de datos de ejemplo.

- [x] "Importar ventas" explica las columnas del CSV y trae una plantilla para descargar.
- [x] Antes de guardar muestra un resumen y qué turnos se reemplazan. Si hay errores, dice en qué filas y no guarda nada. Un turno de hoy que todavía no empezó se rechaza.
- [x] El clima y los feriados de cada turno los completa el código.
- [x] Antes de elegir el archivo muestra hasta qué turno hay ventas, cuándo se cargaron por última vez y cuándo se contó el stock, para no repetir la carga. Si todos los turnos del archivo ya estaban, la vista previa lo dice.
- [x] Un sabor nuevo se agrega desde "Recetas", con su nombre y su receta por pizza.
- [x] Un sabor nuevo se predice con sus primeras ventas, y el bot avisa de cuántos turnos sale el número.
- [x] Todo pide usuario y contraseña, también las rutas de la API.

### 7. Configurar mi local

**Como** dueño, **quiero** decir dónde está mi local y en qué horario trabaja cada turno, **para** que la predicción use el clima que me toca.

- [x] "Administrador", en la barra lateral, abre un menú con "Importar ventas", "Stock", "Recetas", "Configuración" y "Salir de la cuenta". "Configuración" es una página con los horarios, la ubicación y la cuenta. "Volver al chat" lleva siempre al chat, a la conversación en la que estabas.
- [x] Se cambian las horas de cada turno. Si se pisan o están al revés, no se guardan y dice por qué. Si se sale sin guardar, avisa.
- [x] La ubicación se elige buscando el barrio o la localidad, sin escribir coordenadas. Entiende "caba" y "capital federal", y pide confirmar antes de guardar.
- [x] La predicción, el cierre y la importación usan el horario y la ubicación nuevos desde el pedido siguiente.
- [x] Se puede cambiar la contraseña escribiendo la actual y dos veces la nueva, y ver lo que se escribe, también al entrar.

### 8. Ver y corregir mis recetas

**Como** dueño, **quiero** ver qué lleva cada pizza y poder cambiarlo, **para** que la lista de compras siga lo que se hace en la cocina.

- [x] "Recetas" muestra cada producto de la carta con sus insumos y cantidades por pizza.
- [x] Se cambian cantidades, se quitan insumos y se agregan otros, existentes o nuevos, en gramos, mililitros o unidades.
- [x] "Nueva receta" agrega un sabor a la carta. Es el único lugar para hacerlo.
- [x] El título y los botones quedan siempre a la vista: se desplaza solo la lista.
- [x] Las recetas nuevas y las editadas pasan los mismos controles: sin insumos repetidos ni cantidades imposibles.
- [x] La lista de compras siguiente ya usa la receta nueva. Si falla el guardado, vuelve a quedar la anterior.
- [x] "Sacar de la carta" quita una pizza de las predicciones y las compras sin borrar su receta ni sus ventas. Pide confirmación y se puede volver a poner.

### 9. Ver y actualizar el stock

**Como** encargado, **quiero** ver el último conteo de cada insumo y cargar uno nuevo desde un archivo, **para** que la lista de compras descuente lo que de verdad tengo.

- [x] "Stock" muestra la fecha del último conteo y la cantidad de cada insumo. Es solo para ver, así nadie pisa un número sin querer.
- [x] "Importar stock" da una planilla con todos los insumos y su unidad: se completa la cantidad y se sube como CSV.
- [x] Lo que queda vacío no cambia. Se puede contar en kg, gramos, bolsas o latas; "1.500" es mil quinientos y "12,5" es doce y medio.
- [x] Antes de guardar muestra el antes y el ahora de cada insumo. Si hay errores, dice en qué filas y no guarda nada.

---

## Qué hace MuzzaBot

El modelo decide qué tools llamar según la conversación:

| Tool | Qué hace | Fuente |
| --- | --- | --- |
| `getForecast` | Clima del turno: temperatura promedio y lluvia en sus horas | [Open-Meteo](https://open-meteo.com) |
| `getHolidays` | Si la fecha es feriado nacional y cuál | [Nager.Date](https://date.nager.at) |
| `getMatches` | Partidos del día de la Selección, Boca, River y finales, con turno e importancia | [footballdata.io](https://footballdata.io) |
| `predictDemand` | Pizzas por sabor para un turno o para el día (los dos turnos y el total), con las condiciones detectadas | Las tres APIs + historial en Supabase |
| `getStock` | El stock cargado, entero o de un insumo, y cuándo se contó | Supabase |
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
2. `supabase/migrations/20261223150000_shift_hours.sql`: agrega los horarios de los turnos.
3. `supabase/seed.sql`: carga el local, la carta, las recetas, el stock inicial y el historial.

```bash
npm run create-user -- test_admin   # crea la cuenta y pide la contraseña
npm run dev    # http://localhost:3000
npm test       # Vitest, sin red
npm run format # ordena el formato del código con Prettier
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
| `SESSION_SECRET` | Firma la cookie de sesión. Mínimo 32 caracteres | `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` |
| `FOOTBALLDATA_API_KEY` | Partidos de fútbol | footballdata.io/signup (plan gratis) |

Todas menos `FOOTBALLDATA_API_KEY` se validan con Zod (`src/lib/env.ts`): si falta una, el error dice cuál. Sin `FOOTBALLDATA_API_KEY` la app funciona y avisa que no pudo consultar partidos. Open-Meteo y Nager.Date no piden key.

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
  │  4. streamText(instrucciones, últimos 20 mensajes resumidos, tools, stopWhen: stepCountIs(6))
  │  5. manda tokens y tiempos de cada tool en la metadata del mensaje
  │  6. al terminar, guarda la respuesta
  ▼
Tools (el modelo elige)            cada ejecución se mide y se guarda en tool_runs
  ├─ getForecast ─────── Open-Meteo
  ├─ getHolidays ─────── Nager.Date
  ├─ getMatches ──────── footballdata.io + regla de importancia
  ├─ predictDemand ───── señales en paralelo + promedios sobre el historial
  ├─ getStock ────────── último conteo de cada insumo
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
  app/api/products/route.ts   carta con recetas e insumos; alta de un producto
  app/api/products/[id]/route.ts   cambiar la receta de un producto, sacarlo de la carta o volver a ponerlo
  app/api/stock/route.ts      leer el último conteo de stock
  app/api/stock/import/route.ts   importar un conteo: vista previa y confirmación
  app/api/sales/import/route.ts   importar ventas: última carga, vista previa y confirmación
  app/api/login, app/api/logout, app/login   entrar y salir
  app/administrador           página de horarios, ubicación y contraseña
  app/api/restaurant/route.ts   guardar los horarios y la ubicación del local
  app/api/places/route.ts     buscar un barrio o localidad
  app/api/password/route.ts   cambiar la contraseña
  proxy.ts                    pide sesión en todas las pantallas y rutas
  components/                 Chat, tarjetas, panel de debug (lógica de formato en *Ui.ts, con tests)
  lib/
    clients/                  un cliente por API (openMeteo, openMeteoPlaces, nagerDate, footballData)
    signals/                  feriados, partidos y la junta de señales de un turno
    domain/                   lógica pura: fechas, clima, demanda, nombres, unidades, compras, resumen, CSV de ventas y de stock, recetas
    data/                     acceso a Supabase
    tools/                    definición de cada tool para el AI SDK
    forecast.ts, shoppingList.ts, stock.ts, closing.ts   orquestan dominio + datos + APIs
    http.ts                   fetch con timeout, reintento, 429 y validación
scripts/                      generador del seed, evaluación de la predicción y alta de cuentas
supabase/                     migraciones y seed
```

### Modelo de datos

| Tabla | Guarda |
| --- | --- |
| `restaurants` | el local, su ubicación y el horario de cada turno |
| `products` | los sabores |
| `ingredients` | insumos, unidad, unidad de compra y stock contado |
| `recipe_items` | cuánto de cada insumo lleva cada sabor |
| `shift_history` | un turno por fila: pedidos, clima, feriado y partido |
| `shift_product_sales` | unidades vendidas por sabor en cada turno |
| `shopping_lists` / `shopping_list_items` | cada lista generada, con la predicción que la originó. Si cubre varios días hay una fila por fecha, para poder cerrar cualquiera de esos turnos |
| `conversations` / `messages` | el chat, en el formato del AI SDK |
| `message_feedback` | una calificación por mensaje |
| `tool_runs` | cada llamada a una tool: argumentos, resultado, estado y duración |
| `login_attempts` | intentos fallidos de contraseña de los últimos 10 minutos: IP, usuario y hora |
| `football_matches` | quedó en el esquema, pero la app no la usa: los partidos salen solo de la API |

Row Level Security está activado sin políticas: solo el servidor, con la service role key, lee y escribe. Las cuentas viven en Supabase Auth (`auth.users`), que guarda las contraseñas con hash.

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
- **Fiestas** (`domain/specialDays.ts`): Nochebuena y Fin de Año a la noche, Navidad y Año Nuevo no son un feriado más: muchos locales cierran. No se les aplica el factor de feriado ni entran en los promedios de otros días. Como el historial no tiene ninguna, el bot no inventa un ajuste: da el número de un día común, lo aclara y pregunta si abren. Si la persona ya lo dijo lo entiende el modelo (`openConfirmed`); agregar o no la pregunta lo decide el código (`tools/openQuestion.ts`).
- **Lista de compras** (`domain/shopping.ts`): pizzas por sabor × receta, sumado por insumo, × (1 + margen), menos stock, redondeado hacia arriba a la unidad de compra. Si cubre varios días, primero se suman las pizzas: el stock se descuenta una sola vez y se redondea sobre el total, no por día.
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

### Login

- **Cuentas en Supabase Auth, sesión propia.** Supabase guarda y comprueba la contraseña. Si es correcta, el servidor deja una cookie `HttpOnly` con el usuario y el vencimiento (7 días), firmada con HMAC-SHA256 (`src/lib/session.ts`): se puede leer, pero no cambiar sin romper la firma. Así no hay que renovar tokens ni consultar la base en cada pedido. El costo: una sesión no se puede anular antes de que venza, salvo cambiando `SESSION_SECRET`, que cierra todas.
- **Todo cerrado por defecto.** `src/proxy.ts` pide sesión en cualquier ruta que no sea entrar, salir o la imagen de vista previa del link, así una ruta nueva nace protegida. Cada route handler con datos vuelve a comprobarla, para no depender de un solo control.
- **Usuario y no email.** Supabase pide un email, así que `test_admin` es por dentro `test_admin@muzzabot.local`. No hay registro abierto: las cuentas se crean con `npm run create-user`, que usa la service role key. En Supabase hay que apagar "Allow new users to sign up" (Authentication → Sign In / Providers); si no, su API acepta registros con la clave pública aunque la app no tenga esa pantalla.
- **Límite de intentos en la base.** 5 fallidos cada 10 minutos por IP y 20 por minuto por cuenta, para quien cambia de IP. Se cuentan en Supabase, no en memoria, así todas las instancias de Vercel ven lo mismo. Cada intento se anota antes de mirar la contraseña y se borra si era correcta; la función SQL los anota de a uno, para que muchos pedidos a la vez no pasen juntos. La espera por cuenta es corta a propósito: con una larga, cualquiera podría dejar afuera al dueño. Si no se puede contar, no se entra: el login depende de la misma base.
- **Cambiar la contraseña pide la actual.** El usuario sale de la cookie firmada, no del pedido, así nadie cambia la de otra cuenta. Comparte el límite de intentos con el login. Las sesiones que ya estaban abiertas siguen hasta que vencen.

### Headers de seguridad

`next.config.ts` manda en todas las respuestas una Content-Security-Policy que solo permite recursos del propio dominio, y headers que impiden mostrar la app dentro de otra página (`X-Frame-Options`), adivinar el tipo de un archivo (`X-Content-Type-Options`) y pasar la dirección completa a otros sitios (`Referrer-Policy`). El costo: la CSP acepta scripts escritos en la página (`'unsafe-inline'`). Evitarlo pide un nonce por pedido, y eso obligaría a generar cada página de nuevo en vez de servir el armazón estático.

### Administrador

- **Horas enteras.** El pronóstico viene por hora, así que un turno desde las 19:30 no cambiaría el cálculo. Los turnos son dos y terminan como máximo a las 24.
- **Barrio y no dirección.** El buscador de Open-Meteo encuentra barrios y localidades, sin key, y alcanza: el pronóstico no cambia de una cuadra a otra. Busca solo en Argentina, porque los feriados y la hora también son de acá.
- **Sin caché.** Los horarios y la ubicación se leen de la base en cada consulta: con caché en memoria, algunas instancias de Vercel seguirían con los datos de antes.
- **Sin ubicación de repuesto.** Si no se puede leer la ubicación, el bot avisa que no tiene clima en vez de usar el de otro lugar.

### Importar ventas y productos nuevos

- **Sin el modelo.** Leer un CSV es una tarea exacta: la hace el código (`domain/salesCsv.ts`). Acepta coma o punto y coma, `18/12/2026` o `2026-12-18`, y la codificación de Excel.
- **Todo o nada.** Con un error en cualquier fila no se guarda nada. Al confirmar, el servidor vuelve a validar el archivo: no confía en la vista previa.
- **Pocas consultas.** El clima se pide por período y no por turno: un año son dos pedidos, uno al archivo de Open-Meteo y otro al pronóstico. Los partidos se consultan solo si el archivo tiene hasta 7 fechas, por el límite de 1.000 consultas por mes; si no, el turno queda sin partido (o con el que ya tenía) y se avisa.
- **Pedidos estimados.** El CSV no los trae: se calculan como pizzas / 1,7, igual que en el chat. La predicción no los usa.
- **Sabor nuevo.** Se promedia solo desde su primera venta: contar los turnos anteriores como cero lo haría parecer mucho menos vendido.
- **Sin transacciones.** La API de Supabase no las tiene entre tablas: si falla el segundo paso, el código borra lo que creó en el primero.
- **Editar una receta reemplaza la receta completa.** El formulario manda todos los insumos, así guardar dos veces da lo mismo. Primero se guardan los que van y después se borran los que sobran; si algo falla, el código vuelve a escribir la receta anterior. Las recetas no tienen caché: el cambio vale desde la consulta siguiente.
- **El stock se ve en un lado y se actualiza en otro.** La pantalla es de solo lectura y el conteo entra por dos caminos que muestran qué cambia antes de guardar: un CSV, para contar todo, o el chat, para corregir un par de insumos. La cantidad de una fila vacía no se toma como cero.
- **Sacar de la carta no borra.** El producto queda con `active = false`. Desde hoy la predicción lo ignora, pero los turnos en los que se vendió conservan sus ventas y se siguen pudiendo resumir.
- **Última carga.** `shift_history.created_at` se actualiza también al reemplazar un turno, así dice cuándo se cargó lo que hay ahora.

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
| Ventas de un turno futuro, o de hoy que no empezó | Se rechazan |
| No se pudo guardar la lista o la conversación | La respuesta se muestra igual y avisa |
| Mensaje vacío, largo o mal formado | Se rechaza en el cliente y en el servidor (400) |
| CSV con errores | No se guarda nada y dice qué corregir en cada fila |
| Producto nuevo que se confunde con otro ("Muzza") | Se rechaza y dice con cuál |
| Sesión vencida | La pantalla lleva al login y la API responde 401 |
| Turnos que se pisan o terminan antes de empezar | No se guardan y dice cuál corregir |
| Más de 5 contraseñas incorrectas en 10 minutos, al entrar o al cambiarla | 429 con el tiempo a esperar |
| Demasiados mensajes seguidos | 429 con los segundos a esperar |
| Pregunta fuera de tema | El bot reencauza sin llamar tools |

### Estrategia de prompts

- **Instrucciones** (`src/lib/prompts/system.ts`): rol, fecha de hoy en Buenos Aires, turnos y sabores, y reglas: no inventar números, citar fuentes, pasar fechas relativas a YYYY-MM-DD, mostrar los dos turnos y el total si no se aclara cuál (al cargar ventas, preguntarlo), explicar los `ok: false`.
- **Qué tool usar** para cada tipo de pregunta, y **ejemplos few-shot** (un turno, un escenario hipotético, una pregunta fuera de tema).
- **Confirmación en dos pasos** para todo lo que escribe en la base (stock y ventas): primero `confirm: false`, después `confirm: true`.
- **Historial:** los últimos 20 mensajes. De las preguntas anteriores, los resultados de la predicción y de las compras van resumidos (`src/lib/compactHistory.ts`): cantidades, condiciones y avisos, sin el detalle del cálculo. En una charla de 8 preguntas, lo que se reenvía de la charla baja entre 40 % y 57 %. En la base se guarda todo.
- **Salida estructurada:** las tools devuelven objetos tipados; el resumen del turno además se valida con Zod antes de mostrarse.

---

## Bonus implementados

- [x] **Streaming** de respuestas, con pastillas que muestran en vivo qué se consultó (clima, feriados, partidos, demanda, compras): giran, terminan en tilde o avisan si falló.
- [x] **Feedback:** pulgar arriba o abajo con motivo, guardado en `message_feedback` y visible al recargar.
- [x] **Panel de debug:** por respuesta, las tools en orden con argumentos, salida y tiempo, y los tokens de entrada y salida.
- [x] **Tests:** 331 tests con Vitest, sin red (cliente HTTP, predicción, compras, unidades, cierre, tools con fetch simulado).
- [x] **Rate limiting:** 10 mensajes por minuto por cliente en `/api/chat` y 5 contraseñas incorrectas cada 10 minutos por IP en `/api/login` y `/api/password`, contadas en la base.
- [x] **Observabilidad:** cada tool queda en `tool_runs` y se loguea en JSON, igual que cada respuesta (tokens, duración, tools).
- [x] **Accesibilidad:** Enter envía y Shift + Enter hace salto de línea, `aria-live` en el chat, botones con `aria-label`, respeta `prefers-reduced-motion`. El estado del chat (pensando, escribiendo, error, listo) también se anuncia a los lectores de pantalla.

---

## Capturas

[PENDIENTE: plan del turno, lista de compras, resumen y panel de debug]

---

## Limitaciones conocidas

- El historial es sintético: muestra el flujo, no valida la precisión.
- El plan gratis de footballdata.io no trae la Liga Profesional ni la Libertadores, así que un Boca-River por la liga no se detecta.
- No hay integración con la caja: las ventas se cargan en el chat o con un CSV.
- Se importa hasta un año de ventas, y la predicción lee los 1.000 turnos más nuevos.
- Los productos se pueden agregar y se les puede cambiar la receta, y sacarlos de la carta, pero no cambiarles el nombre ni borrarlos, y todos cuentan como pizzas (un bollo cada uno).
- El stock es una foto que carga el encargado, no un inventario.
- El pronóstico llega hasta 16 días y el clima pasado, hasta unos 90.
- Si al cerrar un turno no hay clima, se guarda con 18 °C y sin lluvia, marcado como simulado.
- Un solo local: todas las cuentas ven las mismas conversaciones y ventas. No hay roles ni recuperación de contraseña: si se pierde, se define otra con `npm run create-user`.
- Al cambiar una receta, el resumen de un turno viejo calcula sus insumos con la receta nueva: no se guardan versiones.
- Al cambiar los horarios o la ubicación, los turnos ya guardados conservan el clima con el que se cargaron.
- La caché y el límite de mensajes del chat son en memoria: en Vercel cada instancia lleva su cuenta.

## Mejoras futuras

- Conectar el sistema de caja, sin pasar por un CSV.
- Descontar el stock con cada venta.
- Aprender qué partidos mueven la demanda a partir del historial.
- Varios locales, con roles y políticas de Row Level Security.
- Caché y límite del chat compartidos (por ejemplo, Redis).
- Mandar la lista de compras por WhatsApp al proveedor.
