# MuzzaBot: copiloto de producción para pizzerías

MuzzaBot es un chat con IA que le dice al encargado de una pizzería cuántas pizzas de cada sabor va a vender en el próximo turno y, con eso, qué tiene que comprar y preparar. La estimación tiene en cuenta el día, el clima, los feriados y los partidos de fútbol importantes. La demo corre sobre **Pomodoro & Basilico**, una pizzería ficticia de Palermo (CABA).

- **App publicada:** <https://muzzabuddy.vercel.app/> (se abre sin usuario ni contraseña)
- **Historias de usuario:** [29 historias con sus criterios de aceptación](docs/historias-de-usuario.md)

![Predicción de un día, con los dos turnos y las fuentes](docs/capturas/prediccion.png)

**Para probarla en dos minutos:**

1. "¿Cuántas pizzas preparo mañana a la noche?" y después "¿y si llueve?".
2. "¿Qué compro para los próximos 3 días?" y después "¿y si mañana al mediodía no abrimos?".
3. "¿Cuál es la pizza más vendida los viernes?".
4. El botón de debug, arriba a la derecha, muestra qué tools eligió el modelo, con qué datos y cuánto tardaron.

> Al 23/12/2026 está agotado el cupo mensual gratis de la API de partidos. La app sigue prediciendo con clima, feriados e historial, y el bot avisa que no pudo consultarlos.

---

## Índice

1. [El problema](#el-problema)
2. [Cómo cumple la consigna](#cómo-cumple-la-consigna)
3. [User stories](#user-stories)
4. [Qué hace MuzzaBot](#qué-hace-muzzabot)
5. [Capturas](#capturas)
6. [Instalación local](#instalación-local)
7. [Arquitectura](#arquitectura)
8. [Decisiones técnicas y trade-offs](#decisiones-técnicas-y-trade-offs)
9. [Bonus implementados](#bonus-implementados)
10. [Limitaciones conocidas](#limitaciones-conocidas)
11. [Mejoras futuras](#mejoras-futuras)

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

## Cómo cumple la consigna

| Requisito | Cómo se resuelve | Detalle |
| --- | --- | --- |
| Historial persistente | Supabase, un link por conversación | [HU-19](docs/historias-de-usuario.md#hu-19-retomar-una-conversación) |
| Input validado | En el cliente y otra vez en el servidor, con Zod | [HU-18](docs/historias-de-usuario.md#hu-18-conocer-el-estado-de-la-respuesta), [HU-26](docs/historias-de-usuario.md#hu-26-proteger-el-endpoint-y-los-datos) |
| Estados de carga, error y éxito | Pastillas por dato, aviso con reintento, "Respuesta completa" | [HU-18](docs/historias-de-usuario.md#hu-18-conocer-el-estado-de-la-respuesta) |
| OpenAI interpreta la intención y responde | Tool calling con Vercel AI SDK, en streaming | [HU-17](docs/historias-de-usuario.md#hu-17-consultar-en-lenguaje-natural) |
| JSON estructurado | Resumen, lista de compras y títulos validados con Zod | [HU-06](docs/historias-de-usuario.md#hu-06-obtener-la-lista-de-compras-y-la-preparación), [HU-12](docs/historias-de-usuario.md#hu-12-comparar-las-ventas-con-la-estimación), [HU-20](docs/historias-de-usuario.md#hu-20-organizar-las-conversaciones) |
| Al menos una API externa | Tres: Open-Meteo, Nager.Date y footballdata.io | [HU-02](docs/historias-de-usuario.md#hu-02-consultar-el-clima-del-turno), [HU-03](docs/historias-de-usuario.md#hu-03-considerar-feriados-y-fiestas), [HU-04](docs/historias-de-usuario.md#hu-04-considerar-los-partidos) |
| Errores HTTP, rate limits, timeouts y validación | Un solo cliente con resultado tipado (`src/lib/http.ts`) | [HU-25](docs/historias-de-usuario.md#hu-25-tolerar-la-caída-de-una-api-externa) |
| Al menos dos tools que elija el LLM | Diez, sin rutas fijas por palabras clave | [Tabla de tools](#qué-hace-muzzabot) |
| Persistencia | Conversaciones, ventas, stock, recetas, listas y registros | [Modelo de datos](#modelo-de-datos) |

**Por qué no es un wrapper.** El modelo entiende el pedido, elige las tools y redacta. La predicción, la compra, las conversiones de unidades y la decisión de guardar son código con tests. El panel de debug permite comprobarlo en cada respuesta.

---

## User stories

Son 29 historias y 167 criterios de aceptación: 158 cumplidos y 9 marcados como no cumplidos, con el motivo. Cada una tiene sus criterios, los archivos que la resuelven y sus tests en [docs/historias-de-usuario.md](docs/historias-de-usuario.md).

| Historia | Como / quiero / para |
| --- | --- |
| [HU-01](docs/historias-de-usuario.md#hu-01-estimar-la-demanda-de-un-turno) | **Como** encargado, **quiero** consultar la cantidad estimada de pizzas por sabor que se venderán en un turno, **para** planificar la producción sin faltantes ni excedentes. |
| [HU-02](docs/historias-de-usuario.md#hu-02-consultar-el-clima-del-turno) | **Como** encargado, **quiero** consultar la temperatura y la lluvia previstas para el horario del turno, **para** anticipar su efecto en la demanda. |
| [HU-03](docs/historias-de-usuario.md#hu-03-considerar-feriados-y-fiestas) | **Como** encargado, **quiero** que la estimación considere los feriados nacionales y las fiestas, **para** no planificar una fecha especial como un día común. |
| [HU-04](docs/historias-de-usuario.md#hu-04-considerar-los-partidos) | **Como** encargado, **quiero** consultar los partidos importantes que coinciden con el turno, **para** prever los aumentos de demanda. |
| [HU-05](docs/historias-de-usuario.md#hu-05-simular-escenarios) | **Como** encargado, **quiero** consultar el pronóstico de demanda con otras condiciones de clima, feriado o partido, **para** planificar la producción cuando el clima es incierto. |
| [HU-06](docs/historias-de-usuario.md#hu-06-obtener-la-lista-de-compras-y-la-preparación) | **Como** encargado, **quiero** obtener la lista de insumos a comprar y las cantidades a preparar para un turno, **para** contar con lo necesario sin comprar en exceso. |
| [HU-07](docs/historias-de-usuario.md#hu-07-planificar-varios-días-y-modificar-el-plan) | **Como** encargado, **quiero** obtener una única lista de compras para varios días y modificar sus condiciones, **para** actualizar el plan sin rehacer los cálculos. |
| [HU-08](docs/historias-de-usuario.md#hu-08-verificar-si-el-stock-de-un-insumo-es-suficiente) | **Como** encargado, **quiero** consultar si el stock de un insumo cubre la demanda estimada de una fecha, **para** decidir si es necesario reponerlo. |
| [HU-09](docs/historias-de-usuario.md#hu-09-registrar-el-stock-por-chat) | **Como** encargado, **quiero** registrar en el chat las cantidades disponibles de cada insumo, **para** mantener el stock actualizado sin completar formularios. |
| [HU-10](docs/historias-de-usuario.md#hu-10-consultar-el-stock-e-importar-un-conteo) | **Como** encargado, **quiero** consultar el último conteo de stock e importar uno nuevo desde un archivo, **para** que la lista de compras descuente las existencias reales. |
| [HU-11](docs/historias-de-usuario.md#hu-11-registrar-las-ventas-del-turno) | **Como** encargado, **quiero** registrar las unidades vendidas por sabor en un turno, **para** incorporarlas al historial que usan las próximas estimaciones. |
| [HU-12](docs/historias-de-usuario.md#hu-12-comparar-las-ventas-con-la-estimación) | **Como** dueño, **quiero** consultar la diferencia entre las ventas reales y las estimadas, **para** evaluar la planificación y ajustar las compras. |
| [HU-13](docs/historias-de-usuario.md#hu-13-consultar-el-historial-de-ventas) | **Como** dueño, **quiero** consultar las ventas históricas por sabor, día de la semana y mes, **para** fundamentar las decisiones sobre la carta y la producción. |
| [HU-14](docs/historias-de-usuario.md#hu-14-importar-las-ventas-históricas) | **Como** dueño, **quiero** importar las ventas históricas del local desde un archivo CSV, **para** que las estimaciones se basen en datos propios. |
| [HU-15](docs/historias-de-usuario.md#hu-15-administrar-la-carta-y-las-recetas) | **Como** dueño, **quiero** consultar, modificar y agregar recetas, **para** que la lista de compras refleje la elaboración real de cada producto. |
| [HU-16](docs/historias-de-usuario.md#hu-16-configurar-horarios-y-ubicación) | **Como** dueño, **quiero** configurar la ubicación del local y el horario de cada turno, **para** que las estimaciones usen el clima correspondiente. |
| [HU-17](docs/historias-de-usuario.md#hu-17-consultar-en-lenguaje-natural) | **Como** encargado, **quiero** realizar consultas en lenguaje natural, **para** obtener información de producción sin aprender a usar otro sistema. |
| [HU-18](docs/historias-de-usuario.md#hu-18-conocer-el-estado-de-la-respuesta) | **Como** encargado, **quiero** conocer el estado de cada respuesta: en curso, completa, detenida o con error, **para** determinar si la información está completa. |
| [HU-19](docs/historias-de-usuario.md#hu-19-retomar-una-conversación) | **Como** encargado, **quiero** acceder a las conversaciones anteriores, **para** retomarlas en otro momento o desde otro dispositivo. |
| [HU-20](docs/historias-de-usuario.md#hu-20-organizar-las-conversaciones) | **Como** encargado, **quiero** identificar cada conversación por su título, renombrarla y eliminarla, **para** mantener el historial organizado. |
| [HU-21](docs/historias-de-usuario.md#hu-21-calificar-una-respuesta) | **Como** encargado, **quiero** calificar la utilidad de una respuesta e indicar el motivo, **para** aportar información para mejorar el servicio. |
| [HU-22](docs/historias-de-usuario.md#hu-22-usar-la-app-con-teclado-lector-de-pantalla-o-celular) | **Como** encargado, **quiero** utilizar la aplicación con teclado, lector de pantalla o celular, **para** acceder a la información en distintas condiciones de trabajo. |
| [HU-23](docs/historias-de-usuario.md#hu-23-elegir-los-colores) | **Como** encargado, **quiero** elegir la paleta de colores y el modo claro u oscuro, **para** adaptar la lectura a la iluminación del local. |
| [HU-24](docs/historias-de-usuario.md#hu-24-inspeccionar-cómo-se-resolvió-una-respuesta) | **Como** desarrollador, **quiero** consultar las tools ejecutadas en cada respuesta, con sus argumentos, resultados y tiempos, **para** verificar el origen de los datos informados. |
| [HU-25](docs/historias-de-usuario.md#hu-25-tolerar-la-caída-de-una-api-externa) | **Como** desarrollador, **quiero** centralizar las llamadas externas en un cliente HTTP con manejo de fallas, **para** que la caída de una API no interrumpa la respuesta. |
| [HU-26](docs/historias-de-usuario.md#hu-26-proteger-el-endpoint-y-los-datos) | **Como** desarrollador, **quiero** limitar y validar los pedidos que recibe el servidor, **para** controlar el consumo de OpenAI y proteger los datos. |
| [HU-27](docs/historias-de-usuario.md#hu-27-registrar-la-actividad) | **Como** desarrollador, **quiero** registrar cada respuesta y cada ejecución de una tool, **para** diagnosticar incidentes. |
| [HU-28](docs/historias-de-usuario.md#hu-28-detectar-regresiones-con-tests) | **Como** desarrollador, **quiero** disponer de tests automatizados que no dependan de servicios externos, **para** detectar regresiones al modificar el código. |
| [HU-29](docs/historias-de-usuario.md#hu-29-instalar-y-publicar-la-app) | **Como** desarrollador, **quiero** instalar y ejecutar el proyecto con las instrucciones del repositorio, **para** evaluarlo y mantenerlo sin asistencia. |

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

## Capturas

Sacadas de la app publicada. El resto está junto a cada historia, en [docs/historias-de-usuario.md](docs/historias-de-usuario.md).

| Lista de compras de varios días | Vendido contra previsto |
| --- | --- |
| ![Lista de compras](docs/capturas/compras.png) | ![Resumen del día](docs/capturas/resumen.png) |
| **Panel de debug, con un escenario de lluvia** | **Historial de ventas** |
| ![Panel de debug](docs/capturas/debug.png) | ![Historial de ventas](docs/capturas/historial.png) |
| **Confirmación antes de guardar** | **Error con reintento** |
| ![Vista previa del stock](docs/capturas/stock-chat.png) | ![Estado de error](docs/capturas/estado-error.png) |
| **Recetas** | **Paletas y modo oscuro** |
| ![Recetas](docs/capturas/recetas.png) | ![Paletas](docs/capturas/paletas.png) |

---

## Instalación local

Requisitos: Node 22.12 o superior (lo piden Vitest, el AI SDK y el cliente de Supabase), un proyecto de Supabase, una key de OpenAI y una de footballdata.io.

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

`supabase/migrations/20261223190000_login_attempts.sql` no hace falta: quedó de un login que saqué y la app no lo usa.

```bash
npm run dev    # http://localhost:3000
npm test       # Vitest, sin red
npm run lint   # ESLint
npm run build  # compilación de producción
npm run format # ordena el formato del código con Prettier
npx tsx scripts/evaluate-demand.ts            # error de la predicción
npx tsx scripts/generate-seed.ts > supabase/seed.sql   # regenerar los datos
```

### Variables de entorno

| Variable | Para qué | Dónde se consigue |
| --- | --- | --- |
| `OPENAI_API_KEY` | El modelo de lenguaje | platform.openai.com |
| `OPENAI_MODEL` | Opcional. Modelo a usar, por defecto `gpt-5.4-mini` | platform.openai.com/docs/models |
| `SUPABASE_URL` | URL del proyecto | Supabase > Project Settings > API |
| `SUPABASE_SERVICE_ROLE_KEY` | Acceso desde el servidor. Nunca llega al navegador | Supabase > Project Settings > API |
| `FOOTBALLDATA_API_KEY` | Opcional. Partidos de fútbol | footballdata.io/signup (plan gratis) |

Todas menos `FOOTBALLDATA_API_KEY` se validan con Zod (`src/lib/env.ts`): si falta una obligatoria, el error del servidor dice cuál. Sin `FOOTBALLDATA_API_KEY` la app funciona y avisa que no pudo consultar partidos. Open-Meteo y Nager.Date no piden key.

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
  app/api/conversations/[id]/bought/route.ts   guardar los insumos tildados de una lista
  app/api/products/route.ts   carta con recetas e insumos; alta de un producto
  app/api/products/[id]/route.ts   cambiar la receta de un producto, sacarlo de la carta o volver a ponerlo
  app/api/stock/route.ts      leer el último conteo de stock
  app/api/stock/import/route.ts   importar un conteo: vista previa y confirmación
  app/api/sales/import/route.ts   importar ventas: última carga, vista previa y confirmación
  app/administrador           página de horarios y ubicación
  app/api/restaurant/route.ts   guardar los horarios y la ubicación del local
  app/api/places/route.ts     buscar un barrio o localidad
  components/                 Chat, tarjetas, panel de debug (lógica de formato en *Ui.ts, con tests)
  lib/
    clients/                  un cliente por API (openMeteo, openMeteoPlaces, nagerDate, footballData)
    signals/                  feriados, partidos y la junta de señales de un turno
    domain/                   lógica pura: fechas, clima, demanda, nombres, unidades, compras, resumen, CSV de ventas y de stock, recetas
    data/                     acceso a Supabase
    tools/                    definición de cada tool para el AI SDK
    forecast.ts, shoppingList.ts, stock.ts, closing.ts   orquestan dominio + datos + APIs
    http.ts                   fetch con timeout, reintento, 429 y validación
docs/                         historias de usuario y capturas
scripts/                      generador del seed y evaluación de la predicción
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
| `football_matches` | quedó en el esquema, pero la app no la usa: los partidos salen solo de la API |
| `login_attempts` | quedó del login que saqué: la app no la usa |

Row Level Security está activado sin políticas: solo el servidor, con la service role key, lee y escribe.

---

## Decisiones técnicas y trade-offs

### Por qué estas APIs

| API | Por qué | Trade-off |
| --- | --- | --- |
| Open-Meteo | Pronóstico por hora sin key, y también los últimos ~90 días para guardar el clima real al cerrar un turno | Uso gratuito solo no comercial. Pronostica hasta 16 días |
| Nager.Date | Feriados de Argentina sin key, una respuesta por año que se guarda en caché | Solo feriados nacionales; no trae todos los días no laborables |
| footballdata.io | API de fixtures con plan gratis | 1.000 consultas por mes (cada fecha usa 2, porque la API agrupa los días en UTC), por eso cada respuesta se guarda un día, y 5 ligas: el gratis trae el Mundial y la Copa Argentina, no la Liga Profesional ni la Libertadores (plan Pro). Pide key |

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
- **Fechas lejanas.** A más de 16 días no hay pronóstico del tiempo, así que el número es el promedio de los últimos turnos de ese día de la semana. El bot lo aclara y da el rango: el turno más flojo y el más fuerte de ese promedio.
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

### Sin login

La app se abre sin usuario ni contraseña, para que se pueda probar desde el link. Tuvo login y lo saqué: la consigna no lo pide y frenaba a quien la evalúa. El costo es que cualquiera con el link puede usar el chat y cambiar los datos de ejemplo, y todos ven las mismas conversaciones. Para un local real, volvería a hacer falta.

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

- **Timeout** de 8 segundos (4 para los partidos), sin reintento.
- **Un reintento** ante 5xx o error de red.
- **429:** si la API pide esperar hasta 2 segundos (`Retry-After`), espera y reintenta una vez; si pide más, devuelve `rate_limited` con los segundos.
- **Validación** con Zod: si la respuesta no cumple el schema, se trata como error.
- **Nunca lanza:** devuelve `{ ok: true, data }` o `{ ok: false, reason }`, y la tool le pasa al modelo un motivo en español.

| Caso | Qué hace |
| --- | --- |
| Falla el clima, los feriados o los partidos | Predice sin esa condición y lo avisa |
| Se agota el límite mensual de partidos | Las fechas ya consultadas siguen saliendo de la caché de Next, compartida entre instancias; para el resto, avisa |
| Fecha a más de 16 días | getForecast lo rechaza sin llamar a la API |
| Pocos turnos con una condición | Factor 1 y una nota |
| Sin clave de footballdata.io o clave rechazada | Sigue sin partidos y lo dice |
| Insumo o sabor que no existe | No se guarda y el bot pregunta |
| Ventas de un turno futuro, o de hoy que no empezó | Se rechazan |
| No se pudo guardar la lista o la conversación | La respuesta se muestra igual y avisa |
| Mensaje vacío, largo o mal formado | Se rechaza en el cliente y en el servidor (400) |
| CSV con errores | No se guarda nada y dice qué corregir en cada fila |
| Producto nuevo que se confunde con otro ("Muzza") | Se rechaza y dice con cuál |
| Turnos que se pisan o terminan antes de empezar | No se guardan y dice cuál corregir |
| Demasiados mensajes seguidos | 429 con los segundos a esperar |
| Pregunta fuera de tema | El bot no la hace, ni en parte, y vuelve al local sin llamar tools |

### Estrategia de prompts

- **Instrucciones** (`src/lib/prompts/system.ts`): rol, fecha de hoy en Buenos Aires, turnos y sabores, y reglas: no inventar números, citar fuentes, pasar fechas relativas a YYYY-MM-DD, mostrar los dos turnos y el total si no se aclara cuál (al cargar ventas, preguntarlo), explicar los `ok: false`.
- **Qué tool usar** para cada tipo de pregunta, y **ejemplos few-shot** (una compra de varios días, un cambio sobre esa compra, un pedido fuera de tema).
- **Confirmación en dos pasos** para todo lo que escribe en la base (stock y ventas): primero `confirm: false`, después `confirm: true`. No depende solo del prompt: `tools/confirmation.ts` rechaza el guardado si la persona no vio antes esos mismos valores.
- **Historial:** los últimos 20 mensajes. De las preguntas anteriores, los resultados de la predicción y de las compras van resumidos (`src/lib/compactHistory.ts`): cantidades, condiciones y avisos, sin el detalle del cálculo. En una charla de 8 preguntas, lo que se reenvía de la charla baja entre 40 % y 57 %. En la base se guarda todo.
- **Consumo:** una consulta con una tool usa entre 10.000 y 12.000 tokens de entrada, según la charla. La misma consulta de prueba pasó de 13.600 a 10.300 al recortar las instrucciones, los schemas de las tools y lo que el modelo recibe de cada resultado (`toModelOutput`). Las instrucciones y las tools van siempre iguales y al principio, así OpenAI las toma de su caché y las cobra más baratas: el panel de debug muestra cuántos fueron.
- **Salida estructurada:** las tools devuelven objetos tipados; el resumen del turno, la lista de compras y los títulos además se validan con Zod antes de usarse.

---

## Bonus implementados

- [x] **Streaming** de respuestas, con pastillas que muestran en vivo qué se consultó (clima, feriados, partidos, demanda, compras): giran, terminan en tilde o avisan si falló.
- [x] **Feedback:** pulgar arriba o abajo con motivo, guardado en `message_feedback` y visible al recargar.
- [x] **Panel de debug:** por respuesta, las tools en orden con argumentos, salida y tiempo, y los tokens de entrada y salida.
- [x] **Tests:** 324 tests con Vitest, sin red (cliente HTTP, predicción, compras, unidades, cierre, tools con fetch simulado).
- [x] **Rate limiting:** 10 mensajes por minuto por cliente en `/api/chat`.
- [x] **Observabilidad:** cada tool queda en `tool_runs` y se loguea en JSON, igual que cada respuesta (tokens, duración, tools).
- [x] **Accesibilidad:** Enter envía y Shift + Enter hace salto de línea, `aria-live` en el chat, botones con `aria-label`, respeta `prefers-reduced-motion`. El estado del chat (pensando, escribiendo, error, listo) también se anuncia a los lectores de pantalla.

---

## Limitaciones conocidas

- El historial es sintético: muestra el flujo, no valida la precisión.
- El plan gratis de footballdata.io no trae la Liga Profesional ni la Libertadores, así que un Boca-River por la liga no se detecta.
- No hay integración con la caja: las ventas se cargan en el chat o con un CSV.
- Se importa hasta un año de ventas, y la predicción lee los 1.000 turnos más nuevos.
- Los productos se pueden agregar y se les puede cambiar la receta, y sacarlos de la carta, pero no cambiarles el nombre ni borrarlos, y todos cuentan como pizzas (un bollo cada uno).
- El stock es una foto que carga el encargado, no un inventario.
- El pronóstico llega hasta 16 días y, al cerrar un turno por el chat, el clima pasado llega hasta unos 90. La importación usa el archivo histórico para lo anterior.
- Si al cerrar un turno no hay clima, se guarda con 18 °C y sin lluvia, marcado como simulado.
- Un solo local y sin login: todos los que abren el link ven y pueden cambiar las mismas conversaciones, ventas, stock y recetas.
- Al cambiar una receta, el resumen de un turno viejo calcula sus insumos con la receta nueva: no se guardan versiones.
- Al cambiar los horarios o la ubicación, los turnos ya guardados conservan el clima con el que se cargaron.
- La caché de los feriados (12 horas), la del historial de ventas (10 minutos) y el límite de mensajes del chat son en memoria: en Vercel cada instancia lleva la suya. Una venta recién cargada puede tardar hasta 10 minutos en contar en otra instancia. La de los partidos sí es compartida.
- El cupo gratis de partidos (1.000 consultas por mes) se agotó en diciembre de 2026. Hasta que se renueve, la predicción sale sin ese dato y lo avisa.
- El modelo puede redactar distinto dos veces, y a veces pregunta un dato que ya se entendía, como el turno en "anoche salieron 40 muzzas". Los números y lo que se guarda no dependen de eso.
- No hay tests de punta a punta en navegador ni evaluación automática de las respuestas del modelo.

## Mejoras futuras

- Conectar el sistema de caja, sin pasar por un CSV.
- Descontar el stock con cada venta.
- Aprender qué partidos mueven la demanda a partir del historial.
- Varios locales, con login, roles y políticas de Row Level Security.
- Caché del historial y límite del chat compartidos entre instancias (por ejemplo, Redis).
- Evaluar las respuestas del modelo con un conjunto fijo de preguntas en cada cambio de instrucciones.
- Mandar la lista de compras por WhatsApp al proveedor.
