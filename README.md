# MuzzaBot: copiloto de producción para pizzerías

MuzzaBot es una aplicación web de chat con IA que estima la demanda de pizzas por sabor de cada turno y, a partir de esa estimación, calcula la lista de compras y la preparación previa. El cálculo combina el historial de ventas del local con el pronóstico del tiempo, los feriados nacionales y los partidos de fútbol relevantes. La demo opera con los datos de **Pomodoro & Basilico**, una pizzería ficticia de Palermo (CABA).

- **Aplicación publicada:** <https://muzzabuddy.vercel.app/> (acceso sin autenticación)
- **Video demo:** <https://youtu.be/FEmBp9gatBc> (2:24, sin audio, con subtítulos)
- **Historias de usuario:** [29 historias con sus criterios de aceptación](docs/historias-de-usuario.md)

![Predicción para el sábado 26/12 a la noche, con la demanda por sabor](docs/capturas/prediccion.png)

**Recorrido de prueba sugerido:**

1. "¿Cuántas pizzas preparo mañana a la noche?", seguido de "¿y si llueve?": predicción y simulación de un escenario.
2. "¿Qué compro para los próximos 3 días?", seguido de "¿y si mañana al mediodía no abrimos?": lista de compras y recálculo con contexto.
3. "¿Cuál es la pizza más vendida los viernes?": consulta sobre el historial.
4. En la pantalla de inicio, la consulta de ejemplo sobre el último turno con ventas: comparación entre lo vendido y lo previsto.
5. Panel de debug, en la esquina superior derecha: tools ejecutadas, argumentos, resultados y tiempos.

> **Estado al 24/12/2026:** el cupo mensual gratuito de la API de partidos está agotado. La predicción continúa con clima, feriados e historial, y la respuesta informa que ese dato no está disponible.

---

## Índice

1. [Definición del producto](#definición-del-producto)
2. [Cumplimiento de la consigna](#cumplimiento-de-la-consigna)
3. [Historias de usuario](#historias-de-usuario)
4. [Funcionalidad y tools](#funcionalidad-y-tools)
5. [Capturas](#capturas)
6. [Instalación local](#instalación-local)
7. [Arquitectura](#arquitectura)
8. [Decisiones técnicas y trade-offs](#decisiones-técnicas-y-trade-offs)
9. [Bonus implementados](#bonus-implementados)
10. [Limitaciones conocidas](#limitaciones-conocidas)
11. [Mejoras futuras](#mejoras-futuras)

---

## Definición del producto

**Problema.** En una pizzería de pequeña escala, la compra de insumos y la preparación de cada turno suelen definirse por intuición. Una estimación baja produce faltantes y ventas perdidas; una estimación alta produce desperdicio de masa e insumos frescos. La demanda varía con el día de la semana, la lluvia, el frío, los feriados y los partidos, y el efecto es distinto para cada sabor.

**Público objetivo.** Dueños y encargados de pizzerías con delivery propio que planifican la compra y la producción de cada turno. El modelo es aplicable a otros locales gastronómicos con una carta acotada y preparación previa intensiva.

**Propuesta de valor.** A partir de una consulta en lenguaje natural, el usuario obtiene un resultado calculado para su local:

- **Antes de la compra:** demanda estimada por sabor y efecto de cada condición.
- **Antes del turno:** insumos a comprar, redondeados a la unidad comercial, y cantidad de bollos y salsa a preparar.
- **Al cierre:** desvío entre lo vendido y lo previsto, y sobrante o faltante estimado de cada insumo. Las ventas registradas se incorporan al historial y alimentan las predicciones siguientes.

A diferencia de un buscador o de un asistente de propósito general, MuzzaBot cruza datos propios del local con fuentes externas y aplica un cálculo determinista y verificable.

**Caso de ejemplo.** Pomodoro & Basilico opera en dos turnos, mediodía y noche, con seis sabores: muzzarella, napolitana, jamón y morrones, fugazzeta, calabresa y cuatro quesos. En los datos de ejemplo, la napolitana aumenta los viernes y feriados, la fugazzeta con frío, y la muzzarella y la calabresa con partidos de la Selección.

---

## Cumplimiento de la consigna

| Requisito | Implementación | Detalle |
| --- | --- | --- |
| Historial persistente | Persistencia en Supabase, con una URL por conversación | [HU-19](docs/historias-de-usuario.md#hu-19-retomar-una-conversación) |
| Input validado | Validación en el cliente y en el servidor, con Zod | [HU-18](docs/historias-de-usuario.md#hu-18-conocer-el-estado-de-la-respuesta), [HU-26](docs/historias-de-usuario.md#hu-26-limitar-y-validar-los-pedidos) |
| Estados de carga, error y éxito | Indicadores por fuente, error con reintento y confirmación de respuesta completa | [HU-18](docs/historias-de-usuario.md#hu-18-conocer-el-estado-de-la-respuesta) |
| OpenAI interpreta la intención y responde | Tool calling y streaming con Vercel AI SDK | [HU-17](docs/historias-de-usuario.md#hu-17-consultar-en-lenguaje-natural) |
| JSON estructurado | Resumen, lista de compras y títulos, validados con Zod | [HU-06](docs/historias-de-usuario.md#hu-06-obtener-la-lista-de-compras-y-la-preparación), [HU-12](docs/historias-de-usuario.md#hu-12-comparar-las-ventas-con-la-estimación), [HU-20](docs/historias-de-usuario.md#hu-20-organizar-las-conversaciones) |
| Al menos una API externa | Tres: Open-Meteo, Nager.Date y footballdata.io | [HU-02](docs/historias-de-usuario.md#hu-02-consultar-el-clima-del-turno), [HU-03](docs/historias-de-usuario.md#hu-03-considerar-feriados-y-fiestas), [HU-04](docs/historias-de-usuario.md#hu-04-considerar-los-partidos) |
| Errores HTTP, rate limits, timeouts y validación | Cliente HTTP único con resultado tipado (`src/lib/http.ts`) | [HU-25](docs/historias-de-usuario.md#hu-25-tolerar-la-caída-de-una-api-externa) |
| Al menos dos tools seleccionadas por el LLM | Diez tools, sin enrutamiento por palabras clave | [Tabla de tools](#funcionalidad-y-tools) |
| Persistencia | Conversaciones, ventas, stock, recetas, listas y registros | [Modelo de datos](#modelo-de-datos) |

**Criterio anti-wrapper.** El modelo interpreta la intención, selecciona las tools y redacta la respuesta. La predicción, el cálculo de compras, la conversión de unidades y la autorización del guardado se implementan en código con tests. El panel de debug permite verificarlo en cada respuesta.

---

## Historias de usuario

La especificación comprende 29 historias y 162 criterios de aceptación. El detalle, con los archivos y tests asociados a cada historia, está en [docs/historias-de-usuario.md](docs/historias-de-usuario.md).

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
| [HU-26](docs/historias-de-usuario.md#hu-26-limitar-y-validar-los-pedidos) | **Como** desarrollador, **quiero** limitar y validar los pedidos que recibe el servidor, **para** controlar el consumo de OpenAI y rechazar entradas inválidas. |
| [HU-27](docs/historias-de-usuario.md#hu-27-registrar-la-actividad) | **Como** desarrollador, **quiero** registrar cada respuesta y cada ejecución de una tool, **para** diagnosticar incidentes. |
| [HU-28](docs/historias-de-usuario.md#hu-28-detectar-regresiones-con-tests) | **Como** desarrollador, **quiero** disponer de tests automatizados que no dependan de servicios externos, **para** detectar regresiones al modificar el código. |
| [HU-29](docs/historias-de-usuario.md#hu-29-instalar-y-publicar-la-app) | **Como** desarrollador, **quiero** instalar y ejecutar el proyecto con las instrucciones del repositorio, **para** evaluarlo y mantenerlo sin asistencia. |

---

## Funcionalidad y tools

El modelo selecciona las tools a ejecutar según la consulta y el contexto de la conversación:

| Tool | Función | Fuente |
| --- | --- | --- |
| `getForecast` | Temperatura promedio y lluvia acumulada en el horario del turno | [Open-Meteo](https://open-meteo.com) |
| `getHolidays` | Feriado nacional correspondiente a una fecha | [Nager.Date](https://date.nager.at) |
| `getMatches` | Partidos de la Selección, Boca, River y finales, con turno e importancia | [footballdata.io](https://footballdata.io) |
| `predictDemand` | Demanda por sabor de un turno o de un día completo, con las condiciones detectadas | Las tres APIs e historial en Supabase |
| `getStock` | Stock registrado, completo o de un insumo, con la fecha del conteo | Supabase |
| `updateStock` | Registro del stock contado, con vista previa y confirmación | Supabase |
| `buildShoppingList` | Lista de compras y preparación, para uno o varios días | Las tres APIs, historial, recetas y stock en Supabase |
| `saveShiftSales` | Registro de las ventas de un turno, con vista previa y confirmación | Supabase y las tres APIs |
| `getDailySummary` | Comparación entre ventas y previsión, por turno o por día | Supabase |
| `getSalesHistory` | Ventas históricas por sabor, día de la semana o mes, con filtros de fecha, turno y día | Supabase |

**Fuera de alcance:** gestión de cadetes y reparto, stock en tiempo real, integración con sistemas de caja y operación con múltiples locales.

**Datos de ejemplo.** El historial es sintético. `scripts/generate-seed.ts` lo genera de forma determinista: turnos del 5/1 al 20/12/2026, con ventas por sabor en función del día, el clima, los feriados y los partidos. La aplicación publicada incluye además ventas de ejemplo del 21 al 23/12/2026, registradas desde la propia aplicación.

---

## Capturas

Obtenidas de la aplicación publicada. Las restantes acompañan a cada historia en [docs/historias-de-usuario.md](docs/historias-de-usuario.md).

| Lista de compras de varios días | Ventas y previsión |
| --- | --- |
| ![Lista de compras](docs/capturas/compras.png) | ![Resumen del martes 22/12 a la noche](docs/capturas/resumen.png) |
| **Panel de debug con un escenario de lluvia** | **Historial de ventas** |
| ![Panel de debug](docs/capturas/debug.png) | ![Historial de ventas](docs/capturas/historial.png) |
| **Confirmación previa al guardado** | **Error con reintento** |
| ![Vista previa del stock](docs/capturas/stock-chat.png) | ![Estado de error](docs/capturas/estado-error.png) |
| **Recetas** | **Paletas y modo oscuro** |
| ![Recetas](docs/capturas/recetas.png) | ![Paletas](docs/capturas/paletas.png) |

---

## Instalación local

**Requisitos:** Node 22.12 o superior (versión exigida por Vitest, el AI SDK y el cliente de Supabase), un proyecto de Supabase y una clave de OpenAI. La clave de footballdata.io es opcional.

```bash
git clone https://github.com/Tini-Pare/MuzzaBuddy.git
cd MuzzaBuddy
npm install
cp .env.example .env.local   # completar las variables de la tabla
```

**Base de datos.** Ejecutar en el SQL Editor de Supabase, en este orden:

1. `supabase/migrations/20261221120000_init_schema.sql`: esquema inicial.
2. `supabase/migrations/20261223150000_shift_hours.sql`: horarios de los turnos.
3. `supabase/seed.sql`: local, carta, recetas, stock inicial e historial.

```bash
npm run dev    # servidor de desarrollo en http://localhost:3000
npm test       # tests con Vitest, sin acceso a la red
npm run lint   # ESLint
npm run build  # compilación de producción
npm run format # formato con Prettier
npx tsx scripts/evaluate-demand.ts            # evaluación del error de la predicción
npx tsx scripts/generate-seed.ts > supabase/seed.sql   # regeneración de los datos de ejemplo
```

### Variables de entorno

| Variable | Obligatoria | Uso | Origen |
| --- | --- | --- | --- |
| `OPENAI_API_KEY` | Sí | Acceso al modelo de lenguaje | platform.openai.com |
| `OPENAI_MODEL` | No | Modelo a utilizar. Valor por defecto: `gpt-5.4-mini` | platform.openai.com/docs/models |
| `SUPABASE_URL` | Sí | URL del proyecto | Supabase > Project Settings > API |
| `SUPABASE_SERVICE_ROLE_KEY` | Sí | Acceso a la base desde el servidor. No se expone al navegador | Supabase > Project Settings > API |
| `FOOTBALLDATA_API_KEY` | No | Consulta de partidos | footballdata.io/signup (plan gratuito) |

`src/lib/env.ts` valida con Zod las variables de OpenAI y Supabase; ante una ausencia, el error del servidor identifica la variable. Sin `FOOTBALLDATA_API_KEY`, la aplicación funciona e informa que no pudo consultar los partidos. Open-Meteo y Nager.Date no requieren clave.

---

## Arquitectura

**Stack:** Next.js 16 (App Router), React 19, TypeScript, Vercel AI SDK 7 con OpenAI, Zod 4, Supabase y Vitest. Despliegue en Vercel.

```
Navegador (React, useChat)
  │  streaming, estados de carga / error / éxito, tarjetas, paletas, feedback, panel de debug
  ▼
POST /api/chat
  │  1. límite de 10 mensajes por minuto por cliente (429 con Retry-After)
  │  2. valida el body con Zod y los mensajes con safeValidateUIMessages
  │  3. guarda el mensaje del usuario en Supabase
  │  4. streamText(instrucciones, últimos 20 mensajes resumidos, tools, stopWhen: stepCountIs(6))
  │  5. envía tokens y tiempos de cada tool en la metadata del mensaje
  │  6. al terminar, guarda la respuesta
  ▼
Tools (selección del modelo)       cada ejecución se mide y se guarda en tool_runs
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
  app/api/conversations/[id]/bought/route.ts   guardar los insumos marcados de una lista
  app/api/products/route.ts   carta con recetas e insumos; alta de un producto
  app/api/products/[id]/route.ts   cambiar la receta de un producto, retirarlo de la carta o reincorporarlo
  app/api/stock/route.ts      leer el último conteo de stock
  app/api/stock/import/route.ts   importar un conteo: vista previa y confirmación
  app/api/sales/import/route.ts   importar ventas: última carga, vista previa y confirmación
  app/administrador           página de horarios y ubicación
  app/api/restaurant/route.ts   guardar los horarios y la ubicación del local
  app/api/places/route.ts     buscar un barrio o localidad
  components/                 Chat, tarjetas, panel de debug (lógica de formato en *Ui.ts, con tests)
  lib/
    clients/                  cliente de cada API (openMeteo, openMeteoPlaces, nagerDate, footballData)
    signals/                  feriados, partidos y combinación de las señales de un turno
    domain/                   lógica pura: fechas, clima, demanda, nombres, unidades, compras, resumen, CSV de ventas y de stock, recetas
    data/                     acceso a Supabase
    tools/                    definición de cada tool para el AI SDK
    forecast.ts, shoppingList.ts, stock.ts, closing.ts   orquestan dominio + datos + APIs
    http.ts                   fetch con timeout, reintento, 429 y validación
docs/                         historias de usuario y capturas
scripts/                      generador del seed y evaluación de la predicción
supabase/                     migraciones y seed
```

El código separa cuatro responsabilidades: `domain/` contiene lógica pura sin acceso a red ni base; `clients/` y `data/` encapsulan las APIs y Supabase; los módulos de orquestación combinan ambos, y `tools/` expone esas operaciones al modelo con un schema de entrada.

### Modelo de datos

| Tabla | Contenido |
| --- | --- |
| `restaurants` | Local, ubicación y horario de cada turno |
| `products` | Sabores de la carta |
| `ingredients` | Insumos, unidad de medida, unidad de compra y stock contado |
| `recipe_items` | Cantidad de cada insumo por sabor |
| `shift_history` | Un registro por turno: pedidos, clima, feriado y partido |
| `shift_product_sales` | Unidades vendidas por sabor y turno |
| `shopping_lists` / `shopping_list_items` | Listas generadas, con la predicción de origen. Una lista de varios días genera un registro por fecha, lo que permite cerrar cada turno por separado |
| `conversations` / `messages` | Conversaciones, en el formato de mensajes del AI SDK |
| `message_feedback` | Una calificación por mensaje |
| `tool_runs` | Ejecuciones de tools: argumentos, resultado, estado y duración |
| `football_matches` | Sin uso: los partidos se obtienen de la API |

Row Level Security está habilitado sin políticas: solo el servidor, mediante la service role key, accede a los datos.

---

## Decisiones técnicas y trade-offs

### Selección de APIs externas

| API | Justificación | Trade-off |
| --- | --- | --- |
| Open-Meteo | Pronóstico por hora sin clave. Incluye los últimos 90 días aproximadamente, lo que permite registrar el clima real al cerrar un turno | Uso gratuito limitado a fines no comerciales. Horizonte de 16 días |
| Nager.Date | Feriados de Argentina sin clave. Una única respuesta por año, apta para caché | Cubre feriados nacionales, no todos los días no laborables |
| footballdata.io | API de fixtures con plan gratuito | 1.000 consultas mensuales. Cada fecha consume 2, porque la API agrupa los días en UTC; por eso cada respuesta se conserva 24 horas. El plan gratuito incluye 5 competencias, entre ellas el Mundial y la Copa Argentina, pero no la Liga Profesional ni la Libertadores |

Se evaluó TheSportsDB y se descartó: su clave pública gratuita devuelve solo 3 partidos por día.

### Vercel AI SDK en lugar de LangChain

El AI SDK ofrece tool calling con schemas de Zod, streaming y ejecución en varios pasos, con integración directa en Next.js. LangChain agrega abstracciones que este caso de uso no requiere.

### Lógica de negocio fuera del LLM

El modelo interpreta la intención, selecciona las tools y redacta la respuesta. Los valores numéricos los calcula el código:

- **Predicción por promedios** (`src/lib/domain/demand.ts`):
  1. **Base:** promedio de los últimos 8 turnos normales (sin lluvia, frío, feriado ni partido) del mismo día de la semana y turno.
  2. **Factor por condición y sabor:** cociente entre las ventas de los turnos que presentaron únicamente esa condición y la base de esos mismos turnos. Con menos de 3 turnos de muestra, el factor es 1 y la respuesta lo informa.
  3. **Predicción:** base multiplicada por los factores de las condiciones detectadas.
- **Fiestas** (`domain/specialDays.ts`): Nochebuena y Fin de Año a la noche, Navidad y Año Nuevo reciben un tratamiento propio, porque muchos locales no abren. No se les aplica el factor de feriado y se excluyen de los promedios. Al no existir antecedentes en el historial, se informa el valor de un día común como referencia y se consulta si el local abre. En las listas de compras, cada día de fiesta indica al modelo qué condiciones modifican el valor, para que no atribuya la variación a la fiesta. El modelo interpreta si el usuario ya lo confirmó (`openConfirmed`); el código decide si corresponde la consulta (`tools/openQuestion.ts`).
- **Fechas fuera del horizonte del pronóstico:** a más de 16 días, el resultado es el promedio histórico de ese día de la semana, acompañado por el mínimo y el máximo de los turnos promediados.
- **Lista de compras** (`domain/shopping.ts`): demanda por receta, agregada por insumo, más el margen, menos el stock, con redondeo hacia arriba a la unidad de compra. En listas de varios días, el stock se descuenta una sola vez y el redondeo se aplica sobre el total.
- **Importancia de los partidos** (`domain/matches.ts`): alta para la Selección, el Superclásico y las finales; media para otros partidos de Boca o River. Solo la importancia alta modifica la predicción.
- **Desvíos del resumen** (`flavorHighlights`, en `domain/summary.ts`): el código determina qué sabores quedaron más cerca y más lejos de lo previsto, en porcentaje. El modelo solo los redacta.
- **Nombres y unidades** (`domain/names.ts`, `domain/units.ts`): la normalización de apodos, plurales y unidades de medida se resuelve por código.

**Promedios en lugar de regresión.** Con un historial de menos de un año, un modelo de mayor complejidad presenta riesgo de sobreajuste. Un factor por condición es interpretable y el encargado puede contrastarlo con su experiencia.

**Evaluación.** `scripts/evaluate-demand.ts` predice cada turno de las últimas 10 semanas con los datos anteriores a esa fecha y compara el resultado con el promedio simple del mismo día y turno. Error absoluto medio, en pizzas:

| Segmento | MuzzaBot | Promedio simple |
| --- | --- | --- |
| Total del turno (140 turnos) | **11,2** | 14,8 |
| Turnos con lluvia, frío, feriado o partido (42) | **19,2** | 28,0 |
| Por sabor (840 casos) | **3,6** | 3,8 |

La evaluación utiliza datos sintéticos y las condiciones efectivamente ocurridas, equivalentes a un pronóstico perfecto. No constituye una medida de precisión en un local real.

**Resultado por turno en lugar de un promedio diario.** Si la consulta no especifica el turno, se informan mediodía, noche y total. El volumen nocturno es varias veces superior al del mediodía, por lo que un promedio no sería útil para planificar ninguno de los dos.

### Sin login

La aplicación no requiere autenticación, para facilitar su evaluación desde el link; la consigna no la exige. Una versión anterior la incluía y se retiró. Como contrapartida, cualquier persona con el link comparte las conversaciones y puede modificar los datos de ejemplo. Un uso productivo requiere reincorporarla.

### Headers de seguridad

`next.config.ts` define una Content-Security-Policy restringida al propio dominio, `X-Frame-Options`, `X-Content-Type-Options` y `Referrer-Policy`. La política admite scripts en línea (`'unsafe-inline'`): eliminarlos exige un nonce por pedido, incompatible con servir la estructura estática de cada página.

### Configuración del local

- **Horarios en horas enteras:** el pronóstico tiene resolución horaria, por lo que una fracción no modificaría el cálculo. Se admiten dos turnos, con finalización máxima a las 24.
- **Ubicación por barrio o localidad:** el buscador de Open-Meteo no requiere clave y su precisión es suficiente para el pronóstico. La búsqueda se limita a Argentina, en concordancia con los feriados y la zona horaria.
- **Lectura sin caché:** horarios y ubicación se leen de la base en cada consulta, para evitar valores desactualizados entre instancias de Vercel.
- **Sin ubicación alternativa:** si la ubicación no puede leerse, se informa la ausencia de clima en lugar de utilizar otra.

### Importación de datos y administración de la carta

- **Procesamiento determinista:** los CSV se interpretan por código (`domain/salesCsv.ts`), sin intervención del modelo. Se admiten distintos separadores, formatos de fecha y la codificación de Excel.
- **Validación completa del archivo:** un error en cualquier fila impide el guardado completo. El servidor vuelve a validar el archivo al confirmar.
- **Consumo acotado de APIs:** el clima se solicita por período, no por turno; un año requiere dos consultas. Los partidos se consultan solo si el archivo contiene hasta 7 fechas. En caso contrario, se conserva el dato existente o se registra el turno sin partido, y se informa.
- **Pedidos estimados:** el CSV no los incluye y se calculan como pizzas / 1,7. La predicción no utiliza ese valor.
- **Sabores nuevos:** el promedio se calcula desde la primera venta. Computar los turnos anteriores como cero subestimaría la demanda.
- **Compensación ante fallas:** la API de Supabase no ofrece transacciones entre tablas. Si falla un paso, el código revierte los anteriores: elimina los registros creados o restaura la receta previa.
- **Edición idempotente de recetas:** el formulario envía la receta completa, por lo que repetir el guardado produce el mismo resultado.
- **Stock con lectura y escritura separadas:** la pantalla es de solo lectura. La actualización se realiza por CSV o por chat, siempre con vista previa. Una cantidad vacía no se interpreta como cero.
- **Baja lógica de productos:** retirar un producto de la carta lo marca con `active = false`, sin eliminar su receta ni sus ventas.
- **Fecha de última carga:** `shift_history.created_at` se actualiza también al reemplazar un turno.

### Interfaz

- **Estados:** carga con indicador por fuente consultada, error con opción de reintento y éxito señalado como "Respuesta completa". Una respuesta detenida o fallida no recibe esa indicación.
- **Pantalla de inicio:** la consulta de ejemplo sobre el cierre nombra el último turno con ventas registradas, por lo que siempre dispone de datos.
- **Tarjetas y fuentes:** si el modelo repite una consulta con el mismo resultado, se presenta una sola tarjeta. Las fuentes de las consultas fallidas no se citan.
- **Temas:** seis paletas en modo claro y oscuro, implementadas con variables CSS sobre `data-palette` y `data-theme`. La preferencia se guarda en `localStorage` y se aplica antes del primer renderizado, lo que evita el parpadeo inicial.

### Manejo de errores y casos borde

Las llamadas a APIs de datos externas se realizan mediante `fetchJson` (`src/lib/http.ts`):

- **Timeout:** 8 segundos, o 4 en la consulta de partidos, sin reintento.
- **Reintento:** uno, ante respuestas 5xx o errores de red.
- **Rate limit (429):** si `Retry-After` indica hasta 2 segundos, se espera y se reintenta una vez. Con un valor mayor, o sin ese header, se devuelve `rate_limited`.
- **Validación:** una respuesta que no cumple el schema de Zod se trata como error.
- **Resultado tipado:** la función no lanza excepciones. Devuelve `{ ok: true, data }` o `{ ok: false, reason }`, y la tool informa al modelo el motivo en español.

| Caso | Comportamiento |
| --- | --- |
| Falla de la API de clima, feriados o partidos | La predicción continúa sin esa condición y lo informa |
| Cupo mensual de partidos agotado | Se utilizan las fechas en caché, compartida entre instancias; para el resto se informa la falta del dato |
| Fecha a más de 16 días | `getForecast` la rechaza sin consultar la API |
| Muestra insuficiente para una condición | Factor 1 y aclaración en la respuesta |
| Clave de footballdata.io ausente o rechazada | La operación continúa sin partidos y lo informa |
| Insumo o sabor no reconocido | No se guarda y se solicita aclaración |
| Ventas de un turno futuro o no iniciado | Se rechazan |
| Falla al guardar la lista o la conversación | La respuesta se muestra con un aviso |
| Mensaje vacío, extenso o con formato inválido | Rechazo en el cliente y en el servidor (400) |
| CSV con errores | No se guarda y se detallan las filas a corregir (422) |
| Producto con nombre equivalente a uno existente | Rechazo con indicación del conflicto (409) |
| Turnos superpuestos o con horario invertido | No se guardan y se indica cuál corregir |
| Exceso de mensajes por minuto | 429 con los segundos de espera |
| Consulta ajena al dominio | Las instrucciones indican rechazarla sin ejecutar tools y ofrecer una alternativa del dominio |

### Estrategia de prompts

- **Instrucciones** (`src/lib/prompts/system.ts`): rol, fecha y calendario en hora de Buenos Aires, turnos, sabores y reglas de comportamiento, entre ellas no generar valores numéricos propios, citar las fuentes e informar los resultados con `ok: false`.
- **Selección de tools:** criterios de uso por tipo de consulta y ejemplos few-shot de compras de varios días, modificación de un cálculo previo, ayuda sobre la aplicación y consultas ajenas al dominio.
- **Confirmación en dos pasos:** las tools que escriben datos se invocan primero con `confirm: false` y luego con `confirm: true`. El control no depende del prompt: `tools/confirmation.ts` rechaza el guardado si el usuario no vio previamente esos mismos valores.
- **Contexto:** se envían los últimos 20 mensajes. Los resultados de predicciones y compras anteriores se resumen (`src/lib/compactHistory.ts`), lo que reduce entre 40 % y 57 % el historial reenviado en una conversación de 8 consultas. La base conserva los datos completos. Una consulta detenida antes de recibir respuesta se envía marcada como tal (`closeStopped`, en `src/lib/stopped.ts`), para que el modelo no la responda junto con la siguiente.
- **Consumo:** una consulta con una tool utiliza entre 10.000 y 12.000 tokens de entrada. En la consulta de referencia, la optimización de instrucciones, schemas y resultados (`toModelOutput`) redujo el consumo de 13.600 a 10.300. Las instrucciones y tools preceden a los mensajes para aprovechar la caché de prompts de OpenAI; el panel de debug informa los tokens en caché.
- **Salida estructurada:** las tools devuelven objetos tipados. El resumen, la lista de compras y los títulos se validan además con Zod antes de su uso.

---

## Bonus implementados

- [x] **Streaming:** respuestas progresivas, con indicadores en tiempo real de cada fuente consultada y su resultado.
- [x] **Feedback:** calificación positiva o negativa con motivo, persistida en `message_feedback`.
- [x] **Panel de debug:** tools ejecutadas por respuesta, con argumentos, resultado y duración, y consumo de tokens.
- [x] **Tests:** 335 tests con Vitest, sin acceso a la red. Cubren el cliente HTTP, la predicción, las compras, las unidades, el cierre y las tools.
- [x] **Rate limiting:** 10 mensajes por minuto por cliente en `/api/chat`.
- [x] **Observabilidad:** registro de cada tool en `tool_runs` y logs en JSON de tools y respuestas, con tokens y duración.
- [x] **Accesibilidad:** operación por teclado, regiones `aria-live`, etiquetas `aria-label`, estados anunciados a lectores de pantalla y soporte de `prefers-reduced-motion`.

---

## Limitaciones conocidas

- El historial es sintético: demuestra el funcionamiento, no la precisión en un local real.
- El plan gratuito de footballdata.io no incluye la Liga Profesional ni la Libertadores, por lo que un Superclásico de liga no se detecta.
- El cupo gratuito de partidos (1.000 consultas mensuales) se agotó en diciembre de 2026. Hasta su renovación, la predicción omite ese dato y lo informa.
- No existe integración con sistemas de caja: las ventas se registran por chat o CSV.
- La importación admite hasta un año de ventas y la predicción utiliza los 1.000 turnos más recientes.
- Los productos no pueden renombrarse ni eliminarse, y todos se computan como pizzas de un bollo.
- El stock corresponde al último conteo registrado; no se descuenta con las ventas.
- El pronóstico alcanza 16 días. En el cierre de un turno por chat, el clima histórico alcanza unos 90 días; la importación utiliza el archivo histórico para fechas anteriores.
- Un turno cerrado sin datos de clima se registra con 18 °C y sin lluvia, identificado como simulado.
- La aplicación opera con un único local y sin autenticación: los datos son compartidos por todos los usuarios.
- Las recetas no se versionan: el resumen de un turno anterior utiliza la receta vigente.
- Un cambio de horario o ubicación no recalcula el clima de los turnos ya registrados.
- La caché de feriados (12 horas), la del historial (10 minutos) y el rate limit residen en la memoria de cada instancia de Vercel. Una venta reciente puede demorar hasta 10 minutos en reflejarse en otra instancia.

## Mejoras futuras

- Integración con el sistema de caja.
- Descuento automático del stock con cada venta.
- Cálculo de la importancia de los partidos a partir del historial.
- Soporte de múltiples locales, con autenticación, roles y políticas de Row Level Security.
- Caché del historial y rate limit compartidos entre instancias, por ejemplo con Redis.
- Evaluación automática de las respuestas del modelo con un conjunto fijo de consultas.
- Envío de la lista de compras al proveedor por WhatsApp.
