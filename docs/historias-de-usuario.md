# Historias de usuario y criterios de aceptación

Especificación funcional de MuzzaBot. Los criterios se verificaron contra el código de `main` y la aplicación publicada en <https://muzzabuddy.vercel.app/>.

**Convenciones**

- `[x]` indica un criterio cumplido. `[ ]` indica un criterio no cumplido o parcial, con su justificación.
- **Implementación** enumera los archivos principales y los tests asociados. Las rutas son relativas a la raíz del repositorio o a `src/` y `src/lib/`.
- Los límites, umbrales y tiempos son los definidos en el código.
- Las capturas se obtuvieron de la aplicación publicada el 23/12/2026, con datos de ejemplo. El error de la HU-18 se provocó interrumpiendo la conexión de red.

**Roles:** *encargado* (planifica y cierra los turnos), *dueño* (configura el local y analiza los resultados) y *desarrollador* (mantiene la aplicación).

## Índice

| Épica | Historias |
| --- | --- |
| [A. Planificación del turno](#a-planificación-del-turno) | [HU-01](#hu-01-estimar-la-demanda-de-un-turno) demanda · [HU-02](#hu-02-consultar-el-clima-del-turno) clima · [HU-03](#hu-03-considerar-feriados-y-fiestas) feriados y fiestas · [HU-04](#hu-04-considerar-los-partidos) partidos · [HU-05](#hu-05-simular-escenarios) escenarios |
| [B. Compras y stock](#b-compras-y-stock) | [HU-06](#hu-06-obtener-la-lista-de-compras-y-la-preparación) compras · [HU-07](#hu-07-planificar-varios-días-y-modificar-el-plan) varios días · [HU-08](#hu-08-verificar-si-el-stock-de-un-insumo-es-suficiente) stock suficiente · [HU-09](#hu-09-registrar-el-stock-por-chat) stock por chat · [HU-10](#hu-10-consultar-el-stock-e-importar-un-conteo) stock por archivo |
| [C. Cierre y análisis](#c-cierre-y-análisis) | [HU-11](#hu-11-registrar-las-ventas-del-turno) ventas · [HU-12](#hu-12-comparar-las-ventas-con-la-estimación) resumen · [HU-13](#hu-13-consultar-el-historial-de-ventas) historial |
| [D. Configuración del local](#d-configuración-del-local) | [HU-14](#hu-14-importar-las-ventas-históricas) importar ventas · [HU-15](#hu-15-administrar-la-carta-y-las-recetas) recetas · [HU-16](#hu-16-configurar-horarios-y-ubicación) horarios y ubicación |
| [E. Interacción con el chat](#e-interacción-con-el-chat) | [HU-17](#hu-17-consultar-en-lenguaje-natural) chat · [HU-18](#hu-18-conocer-el-estado-de-la-respuesta) estados · [HU-19](#hu-19-retomar-una-conversación) historial del chat · [HU-20](#hu-20-organizar-las-conversaciones) renombrar y eliminar · [HU-21](#hu-21-calificar-una-respuesta) feedback · [HU-22](#hu-22-usar-la-app-con-teclado-lector-de-pantalla-o-celular) accesibilidad y móvil · [HU-23](#hu-23-elegir-los-colores) colores |
| [F. Operación y mantenimiento](#f-operación-y-mantenimiento) | [HU-24](#hu-24-inspeccionar-cómo-se-resolvió-una-respuesta) debug · [HU-25](#hu-25-tolerar-la-caída-de-una-api-externa) errores de APIs · [HU-26](#hu-26-proteger-el-endpoint-y-los-datos) seguridad · [HU-27](#hu-27-registrar-la-actividad) observabilidad · [HU-28](#hu-28-detectar-regresiones-con-tests) tests · [HU-29](#hu-29-instalar-y-publicar-la-app) instalación |

---

## A. Planificación del turno

### HU-01. Estimar la demanda de un turno

**Como** encargado, **quiero** consultar la cantidad estimada de pizzas por sabor que se venderán en un turno, **para** planificar la producción sin faltantes ni excedentes.

**Criterios de aceptación**

- [x] `predictDemand` consulta en paralelo clima, feriados y partidos en una única invocación, sin que el usuario deba solicitarlos.
- [x] El valor lo calcula el código: promedio de los últimos 8 turnos normales del mismo día de la semana y turno, multiplicado por un factor para cada condición detectada y cada sabor.
- [x] Una condición con menos de 3 turnos de muestra no modifica el resultado (factor 1), y la respuesta lo informa.
- [x] La tarjeta presenta unidades por sabor, total, condiciones detectadas y efecto porcentual de cada una.
- [x] Si la consulta no especifica el turno, se informan mediodía, noche y el total calculado por el código. Si un turno carece de historial, se aclara que el total no lo incluye.
- [x] Para fechas a más de 16 días, sin pronóstico disponible, se indica que el valor es un promedio y se informan el mínimo y el máximo de los turnos promediados.
- [x] Un sabor nuevo se promedia desde su primera venta, con indicación de la cantidad de turnos considerados.
- [x] El cálculo excluye las ventas de la fecha consultada y las posteriores, lo que permite evaluar el modelo sobre fechas pasadas.
- [x] La respuesta cita las fuentes consultadas y omite las que fallaron.
- [x] En las últimas 10 semanas del historial sintético, el error absoluto medio es inferior al del promedio simple: 11,2 contra 14,8 pizzas por turno (140 turnos).

**Implementación:** `src/lib/tools/predictDemand.ts`, `src/lib/forecast.ts`, `src/lib/domain/demand.ts`, `scripts/evaluate-demand.ts`. Tests: `forecast.test.ts`, `domain/demand.test.ts`.

![Predicción de un día con los dos turnos](capturas/prediccion.png)

### HU-02. Consultar el clima del turno

**Como** encargado, **quiero** consultar la temperatura y la lluvia previstas para el horario del turno, **para** anticipar su efecto en la demanda.

**Criterios de aceptación**

- [x] `getForecast` devuelve la temperatura promedio y la lluvia acumulada en el horario configurado del turno, no en el día completo.
- [x] Las condiciones se determinan por código: lluvia desde 1 mm acumulado y frío con un promedio inferior a 14 °C.
- [x] La consulta utiliza la ubicación registrada del local. Si no puede leerse, se informa la falta del dato en lugar de utilizar otra ubicación.
- [x] Una fecha a más de 16 días se rechaza sin consultar la API.
- [x] Las horas sin dato se descartan. Si ninguna tiene datos, el resultado es la ausencia de clima, no un valor cero.
- [x] La respuesta cita Open-Meteo como fuente.

**Implementación:** `src/lib/tools/getForecast.ts`, `src/lib/clients/openMeteo.ts`, `src/lib/domain/weather.ts`. Tests: `tools/getForecast.test.ts`, `domain/weather.test.ts`.

### HU-03. Considerar feriados y fiestas

**Como** encargado, **quiero** que la estimación considere los feriados nacionales y las fiestas, **para** no planificar una fecha especial como un día común.

**Criterios de aceptación**

- [x] `getHolidays` consulta Nager.Date y considera únicamente los feriados de alcance nacional (`global`).
- [x] La respuesta de cada año se conserva 12 horas en memoria.
- [x] Nochebuena y Fin de Año a la noche, Navidad y Año Nuevo se clasifican como fiesta: no reciben el factor de feriado y se excluyen de los promedios.
- [x] En una fiesta, la respuesta aclara que el valor corresponde a un día común y consulta si el local abre. El código determina si corresponde la consulta.
- [x] La consulta no se repite si ya se realizó para esa fiesta o si el usuario confirmó la apertura.

**Implementación:** `src/lib/signals/holidays.ts`, `src/lib/domain/specialDays.ts`, `src/lib/tools/openQuestion.ts`. Tests: `signals/holidays.test.ts`, `domain/specialDays.test.ts`, `tools/openQuestion.test.ts`.

![Predicción de una fiesta, con la pregunta final](capturas/fiesta.png)

### HU-04. Considerar los partidos

**Como** encargado, **quiero** consultar los partidos importantes que coinciden con el turno, **para** prever los aumentos de demanda.

**Criterios de aceptación**

- [x] `getMatches` devuelve los partidos de la Selección, Boca, River y las finales, con hora local, turno e importancia.
- [x] La importancia se determina por código: alta para la Selección, el Superclásico y las finales; media para otros partidos de Boca o River. Solo la alta modifica la predicción.
- [x] Cada día requiere dos fechas UTC, para incluir los partidos desde las 21:00. Si una falla, se informa el error en lugar de un resultado parcial.
- [x] Cada respuesta se conserva 24 horas en una caché compartida. Una fecha con error no vuelve a consultarse durante 10 minutos.
- [x] Con la clave ausente o rechazada, o con el cupo agotado, la predicción continúa sin partidos y lo informa.
- [ ] Disponibilidad de partidos en la aplicación publicada al 23/12/2026: **el cupo mensual gratuito de footballdata.io (1.000 consultas) está agotado**. Hasta su renovación, la respuesta informa que el dato no está disponible.
- [ ] Cobertura de la Liga Profesional y la Libertadores: no incluidas en el plan gratuito.

**Implementación:** `src/lib/clients/footballData.ts`, `src/lib/signals/matches.ts`, `src/lib/domain/matches.ts`. Tests: `signals/matches.test.ts`, `domain/matches.test.ts`.

### HU-05. Simular escenarios

**Como** encargado, **quiero** consultar el pronóstico de demanda con otras condiciones de clima, feriado o partido, **para** planificar la producción cuando el clima es incierto.

**Criterios de aceptación**

- [x] `predictDemand` admite el parámetro `scenario`, que fuerza o descarta lluvia, frío, feriado o partido sobre la misma fecha y turno.
- [x] La condición supuesta reemplaza al dato real y la tarjeta la identifica como supuesta.
- [x] Una condición supuesta no se atribuye a la fuente que reemplaza.
- [x] Las instrucciones del modelo exigen comparar el escenario con el resultado anterior.

**Implementación:** `src/lib/forecast.ts`, `src/components/cardsUi.ts`. Tests: `forecast.test.ts`, `components/cardsUi.test.ts`.

![Escenario de lluvia con el panel de debug abierto](capturas/debug.png)

---

## B. Compras y stock

### HU-06. Obtener la lista de compras y la preparación

**Como** encargado, **quiero** obtener la lista de insumos a comprar y las cantidades a preparar para un turno, **para** contar con lo necesario sin comprar en exceso.

**Criterios de aceptación**

- [x] `buildShoppingList` calcula demanda por receta, aplica el margen (10 % por defecto, configurable de 0 a 50 %), descuenta el stock y redondea hacia arriba a la unidad de compra.
- [x] El resultado incluye la preparación previa: bollos de masa y kilogramos de salsa.
- [x] Los insumos cubiertos por el stock se informan por separado, sin cantidad a comprar.
- [x] Si no existe un conteo de stock, se informa.
- [x] El resultado se valida con el schema `ShoppingPlan` de Zod antes de presentarse.
- [x] La tarjeta permite marcar los insumos comprados y copiar la lista. Las marcas se persisten.
- [x] La lista se guarda con la predicción de origen, para compararla al cierre. Si el guardado falla, la lista se presenta con un aviso.

**Implementación:** `src/lib/shoppingList.ts`, `src/lib/domain/shopping.ts`, `src/lib/data/shoppingStore.ts`, `src/app/api/conversations/[id]/bought/route.ts`. Tests: `shoppingList.test.ts`, `domain/shopping.test.ts`, `bought/route.test.ts`.

![Lista de compras con insumos tildados](capturas/compras.png)

### HU-07. Planificar varios días y modificar el plan

**Como** encargado, **quiero** obtener una única lista de compras para varios días y modificar sus condiciones, **para** actualizar el plan sin rehacer los cálculos.

**Criterios de aceptación**

- [x] La lista admite hasta 7 días, consecutivos o no, con selección de turnos para cada uno.
- [x] Cada día se predice con sus propias condiciones. El stock se descuenta una sola vez y el redondeo se aplica sobre el total.
- [x] Los turnos ya finalizados del día en curso se excluyen, con aviso.
- [x] Es posible excluir un turno o modificar sus condiciones. El cálculo se repite con el cambio, la respuesta compara ambos resultados y las instrucciones exigen mantenerlo en las consultas siguientes.
- [x] Se informa cuando un cambio no afecta a ningún turno de la lista.
- [x] Las listas con condiciones supuestas no se guardan para el cierre.

**Implementación:** `src/lib/tools/buildShoppingList.ts`, `src/lib/shoppingList.ts`. Tests: `tools/buildShoppingList.test.ts`, `shoppingList.test.ts`.

![Lista recalculada después de cerrar un turno](capturas/compras-cambio.png)

### HU-08. Verificar si el stock de un insumo es suficiente

**Como** encargado, **quiero** consultar si el stock de un insumo cubre la demanda estimada de una fecha, **para** decidir si es necesario reponerlo.

**Criterios de aceptación**

- [x] El código determina el resultado (`stockAnswer`) entre tres posibles: suficiente, suficiente sin el margen o insuficiente.
- [x] El insumo se reconoce por nombre, por apodo y con errores de escritura.
- [x] Si el insumo no integra ninguna receta, no se emite un resultado.
- [ ] Transcripción literal del resultado: el modelo tiene la instrucción de reproducirlo, pero en ocasiones lo parafrasea. Los valores de la tarjeta no se modifican.

**Implementación:** `src/lib/domain/shopping.ts`, `src/lib/domain/names.ts`. Tests: `domain/shopping.test.ts`.

![Respuesta a si alcanza un insumo](capturas/alcanza.png)

### HU-09. Registrar el stock por chat

**Como** encargado, **quiero** registrar en el chat las cantidades disponibles de cada insumo, **para** mantener el stock actualizado sin completar formularios.

**Criterios de aceptación**

- [x] El modelo extrae insumo, cantidad y unidad, y Zod valida la entrada.
- [x] El código identifica el insumo y convierte la unidad de medida: media bolsa de harina equivale a 12,5 kg.
- [x] Una unidad incompatible con el insumo se rechaza con su motivo.
- [x] Antes de guardar se presentan los datos interpretados y los no reconocidos, y se solicita confirmación.
- [x] La confirmación se verifica por código (`wasShownBefore`): el guardado exige que el usuario haya visto esos mismos valores y respondido después. El parámetro `confirm: true` no es suficiente.
- [x] Si la respuesta se detiene antes del guardado, los datos no se registran.

**Implementación:** `src/lib/tools/updateStock.ts`, `src/lib/tools/confirmation.ts`, `src/lib/domain/units.ts`. Tests: `stock.test.ts`, `tools/confirmation.test.ts`, `tools/saveTools.test.ts`, `domain/units.test.ts`.

![Vista previa del stock, antes de confirmar](capturas/stock-chat.png)

### HU-10. Consultar el stock e importar un conteo

**Como** encargado, **quiero** consultar el último conteo de stock e importar uno nuevo desde un archivo, **para** que la lista de compras descuente las existencias reales.

**Criterios de aceptación**

- [x] La pantalla "Stock" presenta la cantidad de cada insumo y la fecha del último conteo, en modo de solo lectura.
- [x] El stock puede consultarse también por chat, completo o por insumo (`getStock`).
- [x] "Importar stock" ofrece una planilla CSV con todos los insumos y su unidad.
- [x] Una cantidad vacía conserva el valor registrado; no se interpreta como cero.
- [x] Se admite el formato numérico local ("1.500" es mil quinientos; "12,5", doce y medio) y cantidades en kilogramos, gramos, bolsas, latas y unidades.
- [x] La vista previa muestra el valor anterior y el nuevo. Un error en cualquier fila impide el guardado (422) y se detalla la corrección necesaria.

**Implementación:** `src/lib/stock.ts`, `src/lib/domain/stockCsv.ts`, `src/app/api/stock/`. Tests: `stock.test.ts`, `domain/stockCsv.test.ts`, `api/stock/import/route.test.ts`, `tools/getStock.test.ts`.

| Último conteo | Vista previa de la importación |
| --- | --- |
| ![Stock](capturas/stock.png) | ![Vista previa del stock importado](capturas/importar-stock-previa.png) |

---

## C. Cierre y análisis

### HU-11. Registrar las ventas del turno

**Como** encargado, **quiero** registrar las unidades vendidas por sabor en un turno, **para** incorporarlas al historial que usan las próximas estimaciones.

**Criterios de aceptación**

- [x] El código asocia cada nombre mencionado con un sabor de la carta, suma las repeticiones e informa los nombres no reconocidos.
- [x] El turno es obligatorio; si no se indica, se solicita.
- [x] Se rechazan las ventas de turnos futuros o no iniciados.
- [x] El guardado requiere vista previa y confirmación, con la misma verificación por código de la HU-09.
- [x] Si el turno ya tiene ventas registradas, se informa que serán reemplazadas.
- [x] El turno se registra con su clima, feriado y partido. Sin datos de clima, se asignan 18 °C sin lluvia, identificados como simulados, y se informa.
- [ ] Inferencia del turno a partir de la expresión "anoche": en las pruebas, el modelo en ocasiones solicita el turno de todos modos. No produce registros incorrectos.

**Implementación:** `src/lib/tools/saveShiftSales.ts`, `src/lib/closing.ts`, `src/lib/data/sales.ts`. Tests: `closing.test.ts`, `tools/saveTools.test.ts`.

![Vista previa de las ventas, antes de confirmar](capturas/ventas-chat.png)

### HU-12. Comparar las ventas con la estimación

**Como** dueño, **quiero** consultar la diferencia entre las ventas reales y las estimadas, **para** evaluar la planificación y ajustar las compras.

**Criterios de aceptación**

- [x] `getDailySummary` devuelve un JSON validado con Zod, con ventas, previsión y diferencia por sabor y en total. Un resultado que no cumple el schema no se presenta.
- [x] La previsión se toma de la lista guardada para ese turno o, en su ausencia, se calcula en el momento. El resultado indica el origen.
- [x] El sobrante o faltante de cada insumo se calcula con las recetas y se identifica como estimado, dado que no proviene de un conteo.
- [x] Una diferencia de hasta 5 % se clasifica como "justo".
- [x] Sin turno especificado, se resume el día completo. Si falta registrar uno, se presenta el otro con un aviso.
- [x] Una fecha futura se reemplaza por el mismo día de la semana ya transcurrido, con la aclaración correspondiente.

**Implementación:** `src/lib/tools/getDailySummary.ts`, `src/lib/closing.ts`, `src/lib/domain/summary.ts`. Tests: `closing.test.ts`, `domain/summary.test.ts`.

![Resumen de un día](capturas/resumen.png)

### HU-13. Consultar el historial de ventas

**Como** dueño, **quiero** consultar las ventas históricas por sabor, día de la semana y mes, **para** fundamentar las decisiones sobre la carta y la producción.

**Criterios de aceptación**

- [x] `getSalesHistory` agrupa por sabor, día de la semana o mes, con filtros de fecha, turno y día.
- [x] Los días de la semana se comparan por promedio, ya que su cantidad puede variar en el período.
- [x] Los meses con días sin registrar se identifican como incompletos.
- [x] El orden de mayor a menor lo calcula el código.
- [x] El resultado se presenta en un gráfico de barras con el período abarcado.
- [x] Si ningún turno cumple los filtros, se informa el motivo.

**Implementación:** `src/lib/tools/getSalesHistory.ts`, `src/lib/domain/salesHistory.ts`. Tests: `domain/salesHistory.test.ts`, `tools/getSalesHistory.test.ts`.

![Ventas agrupadas en un gráfico](capturas/historial.png)

---

## D. Configuración del local

### HU-14. Importar las ventas históricas

**Como** dueño, **quiero** importar las ventas históricas del local desde un archivo CSV, **para** que las estimaciones se basen en datos propios.

**Criterios de aceptación**

- [x] La pantalla documenta las columnas requeridas (`fecha;turno;producto;unidades`) y ofrece una plantilla válida para importar.
- [x] Se admiten coma, punto y coma o tabulación, fechas `18/12/2026` o `2026-12-18`, columnas en cualquier orden y codificación UTF-8 o Windows-1252.
- [x] Límites: 1 MB, 8.000 filas, 366 días de antigüedad y entre 0 y 2.000 unidades por fila.
- [x] La vista previa resume el contenido e identifica los turnos a reemplazar, sin guardar datos ni consultar APIs.
- [x] Un error en cualquier fila impide el guardado completo, con detalle de las filas a corregir (422).
- [x] El servidor vuelve a validar el archivo al confirmar.
- [x] El clima y los feriados se completan por código, con consultas por período: un año requiere dos consultas de clima. Los partidos se consultan con un máximo de 7 fechas; si se supera, se informa.
- [x] La pantalla indica el último turno con ventas y la fecha de la última carga.
- [x] Si falla el registro de las ventas, se eliminan los turnos creados en la misma operación.

**Implementación:** `src/lib/salesImport.ts`, `src/lib/domain/salesCsv.ts`, `src/lib/signals/past.ts`, `src/app/api/sales/import/route.ts`. Tests: `salesImport.test.ts`, `domain/salesCsv.test.ts`.

| Instrucciones | Errores por fila | Vista previa |
| --- | --- | --- |
| ![Importar ventas](capturas/importar-ventas.png) | ![Errores del archivo](capturas/importar-ventas-errores.png) | ![Vista previa](capturas/importar-ventas-previa.png) |

### HU-15. Administrar la carta y las recetas

**Como** dueño, **quiero** consultar, modificar y agregar recetas, **para** que la lista de compras refleje la elaboración real de cada producto.

**Criterios de aceptación**

- [x] La pantalla "Recetas" presenta cada producto con sus insumos y cantidades.
- [x] "Nueva receta" incorpora un sabor con insumos existentes o nuevos, en gramos, mililitros o unidades.
- [x] Cada receta admite entre 1 y 20 insumos, sin repeticiones, con un máximo de 2 kg, 2 litros o 50 unidades por pizza.
- [x] Un nombre equivalente al de otro sabor se rechaza con indicación del conflicto (409).
- [x] La siguiente lista de compras utiliza la receta actualizada.
- [x] Si el guardado falla, se restaura la receta anterior.
- [x] "Sacar de la carta" requiere confirmación, conserva receta y ventas, y es reversible.

**Implementación:** `src/lib/products.ts`, `src/lib/domain/recipe.ts`, `src/lib/data/inventory.ts`, `src/app/api/products/`. Tests: `products.test.ts`, `data/inventory.test.ts`, `api/products/[id]/route.test.ts`.

| Carta | Edición |
| --- | --- |
| ![Recetas](capturas/recetas.png) | ![Editar una receta](capturas/receta-editar.png) |

### HU-16. Configurar horarios y ubicación

**Como** dueño, **quiero** configurar la ubicación del local y el horario de cada turno, **para** que las estimaciones usen el clima correspondiente.

**Criterios de aceptación**

- [x] El horario de cada turno se define en horas enteras. Los valores superpuestos o invertidos se rechazan con su motivo.
- [x] La ubicación se selecciona mediante una búsqueda de barrios y localidades de Argentina, con confirmación previa al guardado.
- [x] Se advierte al salir con cambios sin guardar.
- [x] Los cambios rigen desde la consulta siguiente, dado que estos datos no utilizan caché.
- [x] El servidor valida coordenadas y horarios con Zod.

**Implementación:** `src/app/administrador/page.tsx`, `src/components/AdminPanel.tsx`, `src/lib/domain/restaurant.ts`, `src/lib/clients/openMeteoPlaces.ts`. Tests: `domain/restaurant.test.ts`, `clients/openMeteoPlaces.test.ts`, `api/restaurant/route.test.ts`.

| Menú | Configuración |
| --- | --- |
| ![Menú Administrador](capturas/administrador-menu.png) | ![Configuración](capturas/configuracion.png) |

---

## E. Interacción con el chat

### HU-17. Consultar en lenguaje natural

**Como** encargado, **quiero** realizar consultas en lenguaje natural, **para** obtener información de producción sin aprender a usar otro sistema.

**Criterios de aceptación**

- [x] El modelo selecciona entre 10 tools según la consulta y el contexto. El código no contiene reglas de enrutamiento por palabras clave.
- [x] Cada respuesta admite la ejecución encadenada de tools, con un máximo de 6 pasos.
- [x] El modelo recibe los últimos 20 mensajes, lo que permite resolver referencias a consultas anteriores.
- [x] Las fechas relativas se resuelven con un calendario en hora de Buenos Aires. El día de la semana lo determina el código, que detecta inconsistencias entre el día y la fecha indicados por el usuario.
- [x] La respuesta se transmite en streaming.
- [x] La pantalla inicial ofrece tres consultas de ejemplo.
- [x] Las instrucciones establecen el rechazo de consultas ajenas al dominio. El cumplimiento depende del modelo: no existe un filtro adicional.

**Implementación:** `src/app/api/chat/route.ts`, `src/lib/prompts/system.ts`, `src/lib/tools/index.ts`, `src/lib/tools/dayNames.ts`. Tests: `prompts/system.test.ts`, `tools/dayNames.test.ts`, `domain/askedDates.test.ts`.

![Pantalla de inicio](capturas/inicio.png)

### HU-18. Conocer el estado de la respuesta

**Como** encargado, **quiero** conocer el estado de cada respuesta: en curso, completa, detenida o con error, **para** determinar si la información está completa.

**Criterios de aceptación**

- [x] **Validación:** los mensajes vacíos o de más de 1.000 caracteres no se envían y se informa el motivo. El servidor repite la validación (400).
- [x] **Carga:** se presenta un indicador por cada fuente en consulta.
- [x] **Falla parcial:** se identifica la fuente con error y la respuesta continúa con los datos restantes.
- [x] **Error:** se presenta un mensaje en español, sin detalles internos, con opción de reintento.
- [x] **Éxito:** solo las respuestas finalizadas se identifican como "Respuesta completa".
- [x] **Detención:** el usuario puede interrumpir la respuesta, también en el servidor. El estado "Respuesta detenida" se conserva al recargar. Si la interrupción ocurre durante un guardado confirmado, se advierte que pudo haberse completado.

**Implementación:** `src/components/Chat.tsx`, `src/components/chatUi.ts`, `src/components/ticksUi.ts`, `src/lib/stopped.ts`. Tests: `components/chatUi.test.ts`, `components/ticksUi.test.ts`, `stopped.test.ts`.

| Carga | Error |
| --- | --- |
| ![Cargando](capturas/estado-carga.png) | ![Error con reintento](capturas/estado-error.png) |
| **Validación** | **Frenada** |
| ![Mensaje demasiado largo](capturas/estado-validacion.png) | ![Respuesta detenida](capturas/estado-detenida.png) |

### HU-19. Retomar una conversación

**Como** encargado, **quiero** acceder a las conversaciones anteriores, **para** retomarlas en otro momento o desde otro dispositivo.

**Criterios de aceptación**

- [x] Los mensajes se guardan en Supabase con sus tarjetas y resultados. La consulta del usuario se guarda antes de invocar al modelo.
- [x] Cada conversación dispone de una URL propia (`/?c=<id>`) y la barra lateral presenta las 20 más recientes.
- [x] Si el guardado falla, la respuesta se presenta con un aviso.
- [x] El texto en redacción se conserva al iniciarse una conversación nueva.
- [ ] Privacidad entre usuarios: la demo no tiene autenticación, por lo que las conversaciones son compartidas.

**Implementación:** `src/lib/chatStore.ts`, `src/components/chatSession.ts`, `src/app/page.tsx`. Tests: `chatStore.test.ts`, `components/chatSession.test.ts`.

### HU-20. Organizar las conversaciones

**Como** encargado, **quiero** identificar cada conversación por su título, renombrarla y eliminarla, **para** mantener el historial organizado.

**Criterios de aceptación**

- [x] El modelo genera un título de hasta 60 caracteres, validado con Zod, sin demorar la respuesta (tiempo máximo: 8 segundos).
- [x] Si la generación falla, se conserva el comienzo del primer mensaje. Un título definido por el usuario no se reemplaza.
- [x] El código corrige el día de la semana del título cuando no corresponde a la fecha.
- [x] El menú de cada conversación permite renombrarla (de 1 a 60 caracteres) y eliminarla con confirmación.
- [x] La eliminación incluye mensajes, calificaciones y registros de tools. Las listas de compras se conservan para el cierre.

**Implementación:** `src/lib/titles.ts`, `src/components/ConversationMenu.tsx`, `src/app/api/conversations/[id]/route.ts`. Tests: `titles.test.ts`, `api/conversations/[id]/route.test.ts`.

| Menú | Confirmación |
| --- | --- |
| ![Menú de una conversación](capturas/conversacion-menu.png) | ![Confirmar eliminación](capturas/conversacion-eliminar.png) |

### HU-21. Calificar una respuesta

**Como** encargado, **quiero** calificar la utilidad de una respuesta e indicar el motivo, **para** aportar información para mejorar el servicio.

**Criterios de aceptación**

- [x] Cada respuesta admite una calificación positiva o negativa.
- [x] La calificación negativa ofrece tres motivos: "El número", "Faltó un dato" y "No se entiende".
- [x] Se registra una única calificación por mensaje, modificable y revocable.
- [x] La calificación se persiste en `message_feedback` y se recupera al recargar.

**Implementación:** `src/components/MessageFoot.tsx`, `src/app/api/feedback/route.ts`. Tests: `components/chatSession.test.ts`, `api/conversations/[id]/route.test.ts`.

![Motivos de una calificación negativa](capturas/feedback.png)

### HU-22. Usar la app con teclado, lector de pantalla o celular

**Como** encargado, **quiero** utilizar la aplicación con teclado, lector de pantalla o celular, **para** acceder a la información en distintas condiciones de trabajo.

**Criterios de aceptación**

- [x] Enter envía el mensaje y Shift + Enter inserta un salto de línea.
- [x] Los estados y las respuestas se anuncian mediante `role="status"` y `aria-live`; los errores, mediante `role="alert"`.
- [x] Los botones sin texto incluyen `aria-label` y el foco del teclado es visible.
- [x] Los diálogos utilizan el elemento nativo `<dialog>` con un título asociado.
- [x] Las animaciones respetan `prefers-reduced-motion`.
- [x] En pantallas pequeñas, la barra lateral se presenta como panel desplegable.
- [ ] Auditoría formal de accesibilidad (WCAG o pruebas con usuarios de lectores de pantalla): no realizada.

**Implementación:** `src/components/Chat.tsx`, `src/app/globals.css`.

| Inicio en el celular | Predicción en el celular |
| --- | --- |
| <img src="capturas/movil-inicio.png" alt="Inicio en el celular" width="280"> | <img src="capturas/movil-prediccion.png" alt="Predicción en el celular" width="280"> |

### HU-23. Elegir los colores

**Como** encargado, **quiero** elegir la paleta de colores y el modo claro u oscuro, **para** adaptar la lectura a la iluminación del local.

**Criterios de aceptación**

- [x] Se ofrecen seis paletas en modo claro y oscuro. Sin una preferencia definida, se aplica el tema del sistema.
- [x] La preferencia se guarda en el navegador y se aplica antes del primer renderizado.
- [x] Un valor almacenado inválido se reemplaza por el predeterminado, sin afectar al restante.

**Implementación:** `src/components/look.ts`, `src/components/LookControls.tsx`. Tests: `components/look.test.ts`.

![Selector de paletas en modo oscuro](capturas/paletas.png)

---

## F. Operación y mantenimiento

### HU-24. Inspeccionar cómo se resolvió una respuesta

**Como** desarrollador, **quiero** consultar las tools ejecutadas en cada respuesta, con sus argumentos, resultados y tiempos, **para** verificar el origen de los datos informados.

**Criterios de aceptación**

- [x] El panel de debug presenta las tools en orden de ejecución, con argumentos, resultado y duración en milisegundos.
- [x] Informa los tokens de entrada, en caché y de salida, y la duración total.
- [x] Las respuestas con datos externos enumeran sus fuentes con enlace.
- [x] La información se guarda con el mensaje y permanece disponible al recargar.

**Implementación:** `src/components/DebugPanel.tsx`, `src/lib/tools/runLog.ts`. Tests: `tools/runLog.test.ts`, `components/chatUi.test.ts`. Captura: la de la [HU-05](#hu-05-simular-escenarios).

### HU-25. Tolerar la caída de una API externa

**Como** desarrollador, **quiero** centralizar las llamadas externas en un cliente HTTP con manejo de fallas, **para** que la caída de una API no interrumpa la respuesta.

**Criterios de aceptación**

- [x] Cada llamada tiene un timeout de 8 segundos (4 en la consulta de partidos), sin reintento.
- [x] Ante una respuesta 5xx o un error de red, se realiza un reintento.
- [x] Ante un 429 con `Retry-After` de hasta 2 segundos, se espera y se reintenta una vez. En los demás casos se interrumpe y se informa la espera, si la API la indica.
- [x] La respuesta se valida con Zod; una estructura inesperada se trata como error.
- [x] El cliente no lanza excepciones: devuelve un resultado tipado (`timeout`, `rate_limited`, `http_error`, `invalid_response` o `network`) y su descripción en español.
- [x] La predicción continúa sin la fuente que falló y lo informa.

**Implementación:** `src/lib/http.ts`, `src/lib/signals/gather.ts`. Tests: `http.test.ts`, `signals/gather.test.ts`.

### HU-26. Proteger el endpoint y los datos

**Como** desarrollador, **quiero** limitar y validar los pedidos que recibe el servidor, **para** controlar el consumo de OpenAI y proteger los datos.

**Criterios de aceptación**

- [x] `/api/chat` admite 10 mensajes por minuto por cliente. Al superar el límite, responde 429 con `Retry-After`.
- [x] El cuerpo del pedido y los mensajes se validan con Zod y `safeValidateUIMessages` antes de invocar al modelo.
- [x] Las claves residen únicamente en el servidor. Row Level Security está habilitado sin políticas, por lo que la clave pública no permite el acceso a los datos.
- [x] Las respuestas 500 no exponen detalles internos.
- [x] Todas las respuestas incluyen Content-Security-Policy, `X-Frame-Options`, `X-Content-Type-Options` y `Referrer-Policy`.
- [ ] Rate limit global: el conteo es independiente en cada instancia de Vercel. Unificarlo requiere un almacenamiento compartido, como Redis.
- [ ] Autenticación: excluida por decisión de diseño. Ver [Sin login](../README.md#sin-login).

**Implementación:** `src/app/api/chat/route.ts`, `src/lib/rateLimit.ts`, `src/lib/env.ts`, `next.config.ts`. Tests: `rateLimit.test.ts`.

### HU-27. Registrar la actividad

**Como** desarrollador, **quiero** registrar cada respuesta y cada ejecución de una tool, **para** diagnosticar incidentes.

**Criterios de aceptación**

- [x] Cada ejecución se registra en `tool_runs` con argumentos, resultado, estado y duración.
- [x] Un resultado `ok: false` se registra como error, con su motivo.
- [x] Se emiten logs en JSON de cada respuesta (tokens, duración y tools), de cada tool y de las respuestas detenidas.
- [x] El registro no demora la respuesta al usuario.

**Implementación:** `src/lib/tools/runLog.ts`, `src/lib/data/toolRuns.ts`. Tests: `tools/runLog.test.ts`.

### HU-28. Detectar regresiones con tests

**Como** desarrollador, **quiero** disponer de tests automatizados que no dependan de servicios externos, **para** detectar regresiones al modificar el código.

**Criterios de aceptación**

- [x] El proyecto cuenta con 324 tests en Vitest, con APIs y base de datos simuladas: no requieren claves ni consumen cupo.
- [x] La cobertura incluye la lógica de negocio, el cliente HTTP, las tools, los importadores y parte de las rutas.
- [x] TypeScript y ESLint finalizan sin errores.
- [ ] Tests de punta a punta en navegador y evaluación automática de las respuestas del modelo: no implementados.

**Implementación:** `vitest.config.mts`, archivos `*.test.ts`. Comando: `npm test`.

### HU-29. Instalar y publicar la app

**Como** desarrollador, **quiero** instalar y ejecutar el proyecto con las instrucciones del repositorio, **para** evaluarlo y mantenerlo sin asistencia.

**Criterios de aceptación**

- [x] `.env.example` documenta todas las variables. Si falta una obligatoria, el error del servidor la identifica.
- [x] Las migraciones y el seed crean la base completa con datos de ejemplo.
- [x] El seed se genera con un script determinista: una misma semilla produce los mismos datos.
- [x] La aplicación está publicada en Vercel: <https://muzzabuddy.vercel.app/>.

**Implementación:** [`README.md`](../README.md#instalación-local), `.env.example`, `supabase/`, `scripts/generate-seed.ts`. Tests: `scripts/generate-seed.test.ts`.
