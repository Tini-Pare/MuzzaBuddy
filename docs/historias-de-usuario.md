# Historias de usuario y criterios de aceptación

Todas las historias de MuzzaBot, con criterios verificables contra el código de `main` y la app publicada en <https://muzzabuddy.vercel.app/>.

**Cómo leerlo**

- `[x]` cumplido y presente en el código. `[ ]` no cumplido o cumplido a medias, con el motivo al lado.
- **Dónde está** nombra los archivos que resuelven la historia y los tests que la cubren. Las rutas son relativas a la raíz del repo.
- Los números (límites, umbrales, tiempos) son los que usa el código, no aproximados.
- Las capturas se sacaron en producción el 23/12/2026, sobre los datos de ejemplo. El error de la HU-18 se provocó cortando el pedido de red.

**Roles:** *encargado* (planifica y cierra el turno), *dueño* (configura el local y mira resultados) y *desarrollador* (mantiene la app).

## Índice

| Épica | Historias |
| --- | --- |
| [A. Planificar el turno](#a-planificar-el-turno) | [HU-01](#hu-01-saber-cuánto-voy-a-vender) demanda · [HU-02](#hu-02-conocer-el-clima-del-turno) clima · [HU-03](#hu-03-tener-en-cuenta-feriados-y-fiestas) feriados y fiestas · [HU-04](#hu-04-tener-en-cuenta-los-partidos) partidos · [HU-05](#hu-05-probar-escenarios) escenarios |
| [B. Comprar y controlar el stock](#b-comprar-y-controlar-el-stock) | [HU-06](#hu-06-saber-qué-comprar-y-preparar) compras · [HU-07](#hu-07-planificar-varios-días-y-cambiar-el-plan) varios días · [HU-08](#hu-08-saber-si-me-alcanza-un-insumo) ¿me alcanza? · [HU-09](#hu-09-cargar-el-stock-hablando) stock por chat · [HU-10](#hu-10-ver-el-stock-e-importar-un-conteo) stock por archivo |
| [C. Cerrar el turno y aprender](#c-cerrar-el-turno-y-aprender) | [HU-11](#hu-11-cargar-las-ventas-del-turno) ventas · [HU-12](#hu-12-comparar-lo-vendido-con-lo-previsto) resumen · [HU-13](#hu-13-consultar-el-historial-de-ventas) historial |
| [D. Adaptar la app a mi local](#d-adaptar-la-app-a-mi-local) | [HU-14](#hu-14-importar-las-ventas-que-ya-tengo) importar ventas · [HU-15](#hu-15-administrar-la-carta-y-las-recetas) recetas · [HU-16](#hu-16-configurar-horarios-y-ubicación) horarios y ubicación |
| [E. Conversar](#e-conversar) | [HU-17](#hu-17-hacer-una-pregunta-en-lenguaje-natural) chat · [HU-18](#hu-18-saber-en-qué-estado-está-la-respuesta) estados · [HU-19](#hu-19-retomar-una-conversación) historial del chat · [HU-20](#hu-20-ordenar-mis-conversaciones) renombrar y eliminar · [HU-21](#hu-21-calificar-una-respuesta) feedback · [HU-22](#hu-22-usarlo-con-teclado-lector-de-pantalla-o-celular) accesibilidad y móvil · [HU-23](#hu-23-elegir-los-colores) colores |
| [F. Operar y mantener](#f-operar-y-mantener) | [HU-24](#hu-24-ver-cómo-se-resolvió-una-respuesta) debug · [HU-25](#hu-25-tolerar-la-caída-de-una-api-externa) errores de APIs · [HU-26](#hu-26-proteger-el-endpoint-y-los-datos) seguridad · [HU-27](#hu-27-registrar-lo-que-pasa) observabilidad · [HU-28](#hu-28-cambiar-el-código-sin-miedo) tests · [HU-29](#hu-29-instalar-y-publicar-la-app) instalación |

---

## A. Planificar el turno

### HU-01. Saber cuánto voy a vender

**Como** encargado, **quiero** saber cuántas pizzas de cada sabor voy a vender en un turno, **para** no quedarme corto ni preparar de más.

**Criterios de aceptación**

- [x] Ante "¿cuántas pizzas preparo el viernes a la noche?" el modelo llama a `predictDemand`, que consulta en paralelo clima, feriados y partidos sin que se los pidan.
- [x] El número lo calcula el código, no el modelo: promedio de los últimos 8 turnos normales del mismo día de la semana y turno, por un factor para cada condición detectada y cada sabor.
- [x] Una condición con menos de 3 turnos de muestra no ajusta (factor 1) y la respuesta lo aclara.
- [x] La tarjeta muestra unidades por sabor, total, condiciones detectadas y cuánto movió cada una en porcentaje.
- [x] Si no se aclara el turno, devuelve mediodía, noche y la suma del día hecha por el código. Si a un turno le falta historial, avisa que el total no lo incluye.
- [x] A más de 16 días, donde no hay pronóstico, aclara que es un promedio y da el mínimo y el máximo de los turnos promediados.
- [x] Un sabor nuevo se promedia solo desde su primera venta y se informa de cuántos turnos sale el número.
- [x] La predicción no usa ventas del mismo día ni posteriores, para que una fecha pasada se pueda evaluar sin hacer trampa.
- [x] Cita las fuentes consultadas y no cita las que fallaron.
- [x] En la evaluación sobre las últimas 10 semanas se equivoca menos que el promedio simple: 11,2 contra 14,8 pizzas por turno (140 turnos, datos sintéticos).

**Dónde está:** `src/lib/tools/predictDemand.ts`, `src/lib/forecast.ts`, `src/lib/domain/demand.ts`, `scripts/evaluate-demand.ts`. Tests: `forecast.test.ts`, `domain/demand.test.ts`.

![Predicción de un día con los dos turnos](capturas/prediccion.png)

### HU-02. Conocer el clima del turno

**Como** encargado, **quiero** el pronóstico de las horas en que trabajo, **para** anticipar cómo viene el turno.

**Criterios de aceptación**

- [x] `getForecast` devuelve temperatura promedio y milímetros de lluvia solo de las horas del turno configurado, no del día entero.
- [x] El código decide las condiciones: lluvia desde 1 mm acumulado y frío por debajo de 14 °C de promedio.
- [x] Usa la ubicación guardada del local. Si no se puede leer, responde que no tiene el clima en vez de usar otra ubicación.
- [x] Una fecha a más de 16 días se rechaza sin llamar a la API.
- [x] Las horas sin dato se ignoran; si no hay ninguna, el resultado es "sin datos" y no cero.
- [x] La respuesta cita Open-Meteo.

**Dónde está:** `src/lib/tools/getForecast.ts`, `src/lib/clients/openMeteo.ts`, `src/lib/domain/weather.ts`. Tests: `tools/getForecast.test.ts`, `domain/weather.test.ts`.

### HU-03. Tener en cuenta feriados y fiestas

**Como** encargado, **quiero** que se consideren los feriados y las fiestas, **para** no planificar un 25 de diciembre como un viernes cualquiera.

**Criterios de aceptación**

- [x] `getHolidays` consulta Nager.Date y usa solo los feriados de todo el país (`global`).
- [x] La respuesta de cada año se guarda 12 horas en memoria.
- [x] Nochebuena y Fin de Año a la noche, Navidad y Año Nuevo se tratan como fiesta: no llevan factor de feriado ni entran en los promedios de otros días.
- [x] En una fiesta el bot dice que el número es el de un día común y pregunta si el local abre. Que la pregunta aparezca lo decide el código, no el modelo.
- [x] No repite la pregunta si ya la hizo por esa fiesta o si la persona ya dijo que abre.

**Dónde está:** `src/lib/signals/holidays.ts`, `src/lib/domain/specialDays.ts`, `src/lib/tools/openQuestion.ts`. Tests: `signals/holidays.test.ts`, `domain/specialDays.test.ts`, `tools/openQuestion.test.ts`.

![Predicción de una fiesta, con la pregunta final](capturas/fiesta.png)

### HU-04. Tener en cuenta los partidos

**Como** encargado, **quiero** saber si hay un partido importante durante el turno, **para** prepararme para el pico de pedidos.

**Criterios de aceptación**

- [x] `getMatches` devuelve los partidos de la Selección, Boca, River y las finales, con hora local, turno e importancia.
- [x] La importancia la decide una regla en código: alta para Selección, Superclásico y finales; media para otro partido de Boca o River. Solo la alta mueve la predicción.
- [x] Consulta dos fechas UTC por día para no perder los partidos de las 21:00 en adelante. Si falla una, avisa en vez de mostrar la mitad.
- [x] Cada respuesta se guarda 24 horas en una caché compartida, y una fecha que falló no se vuelve a pedir por 10 minutos.
- [x] Sin clave, con la clave rechazada o con el cupo agotado, la predicción sigue sin partidos y el bot lo dice.
- [ ] Partidos visibles en la app publicada al 23/12/2026: **el cupo mensual gratis de footballdata.io (1.000 consultas) está agotado**. Hasta que se renueve, el bot avisa que no pudo consultarlos.
- [ ] Liga Profesional y Libertadores: el plan gratis no las incluye.

**Dónde está:** `src/lib/clients/footballData.ts`, `src/lib/signals/matches.ts`, `src/lib/domain/matches.ts`. Tests: `signals/matches.test.ts`, `domain/matches.test.ts`.

### HU-05. Probar escenarios

**Como** encargado, **quiero** preguntar por el pronóstico ("¿y si llueve?"), **para** decidir con margen cuando el clima es dudoso.

**Criterios de aceptación**

- [x] El modelo vuelve a llamar a `predictDemand` con la misma fecha y turno, y el parámetro `scenario` (lluvia, frío, feriado o partido, en sí o no).
- [x] Lo supuesto reemplaza al dato real y la tarjeta lo muestra como supuesto.
- [x] Un dato supuesto no se cita como si viniera de la API reemplazada.
- [x] La respuesta compara el escenario con el resultado anterior.

**Dónde está:** `src/lib/forecast.ts`, `src/components/cardsUi.ts`. Tests: `forecast.test.ts`, `components/cardsUi.test.ts`.

![Escenario de lluvia con el panel de debug abierto](capturas/debug.png)

---

## B. Comprar y controlar el stock

### HU-06. Saber qué comprar y preparar

**Como** encargado, **quiero** la lista de compras y la preparación del turno, **para** no quedarme sin insumos ni comprar de más.

**Criterios de aceptación**

- [x] `buildShoppingList` calcula demanda por receta, suma el margen (10 % por defecto, de 0 a 50 %), resta el stock y redondea hacia arriba a la unidad de compra (bolsa, barra, lata).
- [x] Devuelve también la preparación: bollos de masa y kilos de salsa.
- [x] Lo que alcanza con el stock no se compra, pero se informa aparte.
- [x] Si nunca se contó el stock, lo avisa.
- [x] El resultado se valida con el schema `ShoppingPlan` de Zod antes de mostrarse.
- [x] La tarjeta permite tildar lo comprado y copiar la lista. Los tildes se guardan y siguen al recargar.
- [x] La lista se guarda con la predicción que la originó, para compararla al cierre. Si no se puede guardar, se muestra igual y avisa.

**Dónde está:** `src/lib/shoppingList.ts`, `src/lib/domain/shopping.ts`, `src/lib/data/shoppingStore.ts`, `src/app/api/conversations/[id]/bought/route.ts`. Tests: `shoppingList.test.ts`, `domain/shopping.test.ts`, `bought/route.test.ts`.

![Lista de compras con insumos tildados](capturas/compras.png)

### HU-07. Planificar varios días y cambiar el plan

**Como** encargado, **quiero** una sola compra para varios días y poder corregirla hablando, **para** no rehacer la cuenta cuando cambia algo.

**Criterios de aceptación**

- [x] Acepta días seguidos o salteados, con los turnos que haga falta en cada uno, hasta 7 días por lista.
- [x] Cada día se predice con sus propias condiciones. El stock se descuenta una sola vez y se redondea sobre el total, no por día.
- [x] Los turnos de hoy que ya terminaron quedan afuera y se avisa.
- [x] "¿Y si el sábado al mediodía no abrimos?" recalcula el mismo período con ese cambio y cuenta el antes y el ahora. El cambio sigue valiendo en las preguntas siguientes.
- [x] Un cambio que no toca ningún turno de la lista se avisa.
- [x] Una lista con condiciones supuestas no se guarda para el cierre.

**Dónde está:** `src/lib/tools/buildShoppingList.ts`, `src/lib/shoppingList.ts`. Tests: `tools/buildShoppingList.test.ts`, `shoppingList.test.ts`.

![Lista recalculada después de cerrar un turno](capturas/compras-cambio.png)

### HU-08. Saber si me alcanza un insumo

**Como** encargado, **quiero** preguntar "¿me alcanza la harina para mañana?", **para** decidir rápido si tengo que salir a comprar.

**Criterios de aceptación**

- [x] El veredicto (`stockAnswer`) lo arma el código: alcanza, alcanza justo sin el margen, o no alcanza.
- [x] Reconoce el insumo aunque esté mal escrito o con apodo.
- [x] Si el insumo no está en ninguna receta, no afirma que alcanza.
- [ ] Texto idéntico al del código: el modelo tiene la instrucción de copiarlo, pero a veces lo parafrasea. El veredicto y los números de la tarjeta no cambian.

**Dónde está:** `src/lib/domain/shopping.ts`, `src/lib/domain/names.ts`. Tests: `domain/shopping.test.ts`.

![Respuesta a si alcanza un insumo](capturas/alcanza.png)

### HU-09. Cargar el stock hablando

**Como** encargado, **quiero** escribir "me quedan 12 kg de muzza y media bolsa de harina", **para** no llenar un formulario.

**Criterios de aceptación**

- [x] El modelo extrae insumo, cantidad y unidad, y Zod valida esa entrada.
- [x] El código asocia el nombre al insumo y convierte la unidad: media bolsa de harina son 12,5 kg.
- [x] Una unidad que no corresponde (litros de harina) se rechaza con el motivo.
- [x] Antes de guardar muestra lo que entendió y lo que no, y pide confirmación.
- [x] La confirmación se controla en código (`wasShownBefore`): solo se guarda si la persona vio exactamente esos valores y después escribió. Que el modelo mande `confirm: true` no alcanza.
- [x] Si la respuesta se frena antes de guardar, no se guarda.

**Dónde está:** `src/lib/tools/updateStock.ts`, `src/lib/tools/confirmation.ts`, `src/lib/domain/units.ts`. Tests: `stock.test.ts`, `tools/confirmation.test.ts`, `tools/saveTools.test.ts`, `domain/units.test.ts`.

![Vista previa del stock, antes de confirmar](capturas/stock-chat.png)

### HU-10. Ver el stock e importar un conteo

**Como** encargado, **quiero** ver el último conteo y cargar uno nuevo desde un archivo, **para** que la compra descuente lo que de verdad tengo.

**Criterios de aceptación**

- [x] "Stock" muestra cada insumo con su cantidad y la fecha del último conteo, en modo solo lectura.
- [x] También se puede preguntar en el chat, entero o por un insumo (`getStock`).
- [x] "Importar stock" ofrece una planilla CSV con todos los insumos y su unidad.
- [x] Una cantidad vacía no cambia el insumo; no se toma como cero.
- [x] "1.500" se lee mil quinientos y "12,5", doce y medio. Acepta kg, gramos, bolsas, latas y unidades.
- [x] Antes de guardar muestra el antes y el ahora. Con un error en cualquier fila no guarda nada (422) y dice cuál corregir.

**Dónde está:** `src/lib/stock.ts`, `src/lib/domain/stockCsv.ts`, `src/app/api/stock/`. Tests: `stock.test.ts`, `domain/stockCsv.test.ts`, `api/stock/import/route.test.ts`, `tools/getStock.test.ts`.

| Último conteo | Vista previa de la importación |
| --- | --- |
| ![Stock](capturas/stock.png) | ![Vista previa del stock importado](capturas/importar-stock-previa.png) |

---

## C. Cerrar el turno y aprender

### HU-11. Cargar las ventas del turno

**Como** encargado, **quiero** escribir lo que se vendió, **para** que el turno entre al historial y mejore las próximas predicciones.

**Criterios de aceptación**

- [x] "Salieron 40 muzzas, 25 napo y 12 fugazzetas" se asocia por código a los sabores de la carta. El mismo sabor dicho dos veces se suma y lo no reconocido queda aparte.
- [x] El turno es obligatorio: si falta, el bot lo pregunta.
- [x] Un turno futuro, o de hoy que todavía no empezó, se rechaza.
- [x] Muestra lo entendido y pide confirmación, con el mismo control en código de la HU-09.
- [x] Si el turno ya tenía ventas, avisa que se reemplazan.
- [x] Guarda el clima, el feriado y el partido de ese turno. Sin clima disponible usa 18 °C sin lluvia, marcado como simulado, y avisa.
- [ ] Deducir el turno de "anoche": en las pruebas el bot a veces lo pregunta igual. Es una pregunta de más, no un dato mal guardado.

**Dónde está:** `src/lib/tools/saveShiftSales.ts`, `src/lib/closing.ts`, `src/lib/data/sales.ts`. Tests: `closing.test.ts`, `tools/saveTools.test.ts`.

![Vista previa de las ventas, antes de confirmar](capturas/ventas-chat.png)

### HU-12. Comparar lo vendido con lo previsto

**Como** dueño, **quiero** ver la diferencia entre lo vendido y lo previsto, **para** ajustar las compras.

**Criterios de aceptación**

- [x] `getDailySummary` devuelve un JSON validado con Zod: vendido, previsto y diferencia por sabor y en total. Si no cumple el schema, no se muestra.
- [x] Compara contra la lista guardada de ese turno; si no hay, calcula la predicción en el momento y dice cuál usó.
- [x] Estima el sobrante o el faltante de cada insumo con las recetas y lo presenta como estimado, porque nadie lo contó.
- [x] Una diferencia de hasta 5 % se muestra como "justo".
- [x] Sin turno resume el día. Si falta cargar uno, muestra el otro y avisa.
- [x] Si la fecha que llega es futura, usa el último día igual que ya pasó y lo aclara.

**Dónde está:** `src/lib/tools/getDailySummary.ts`, `src/lib/closing.ts`, `src/lib/domain/summary.ts`. Tests: `closing.test.ts`, `domain/summary.test.ts`.

![Resumen de un día](capturas/resumen.png)

### HU-13. Consultar el historial de ventas

**Como** dueño, **quiero** preguntar qué se vende más y cuándo, **para** decidir la carta y los horarios.

**Criterios de aceptación**

- [x] `getSalesHistory` suma por sabor, por día de la semana o por mes, con filtros de fechas, turno y día.
- [x] Los días se comparan por promedio, porque un período puede tener más lunes que domingos.
- [x] Un mes con días sin cargar se marca como incompleto.
- [x] El orden de mayor a menor viene calculado, para que el modelo no ordene números.
- [x] Se muestra como gráfico de barras y la respuesta dice qué fechas abarca.
- [x] Si no hay turnos que cumplan el filtro, lo explica.

**Dónde está:** `src/lib/tools/getSalesHistory.ts`, `src/lib/domain/salesHistory.ts`. Tests: `domain/salesHistory.test.ts`, `tools/getSalesHistory.test.ts`.

![Ventas agrupadas en un gráfico](capturas/historial.png)

---

## D. Adaptar la app a mi local

### HU-14. Importar las ventas que ya tengo

**Como** dueño, **quiero** subir mis ventas en un CSV, **para** que la predicción salga de mi local y no de datos de ejemplo.

**Criterios de aceptación**

- [x] Explica las columnas (`fecha;turno;producto;unidades`) y ofrece una plantilla que se puede volver a importar tal cual.
- [x] Acepta coma, punto y coma o tabulación, `18/12/2026` o `2026-12-18`, columnas en otro orden y archivos de Excel (UTF-8 con BOM o Windows-1252).
- [x] Límites: 1 MB, 8.000 filas, hasta 366 días hacia atrás y unidades de 0 a 2.000.
- [x] Antes de guardar muestra un resumen y qué turnos se reemplazan. La vista previa no guarda ni consulta APIs.
- [x] Todo o nada: con un error no se guarda nada y se listan las filas a corregir (422).
- [x] Al confirmar, el servidor valida el archivo otra vez.
- [x] El código completa clima y feriados pidiendo por período: un año son dos consultas de clima. Los partidos se consultan solo si hay hasta 7 fechas, y si no, se avisa.
- [x] Muestra hasta qué turno hay ventas y cuándo se cargaron, para no repetir.
- [x] Si falla el segundo paso del guardado, borra los turnos nuevos que había creado.

**Dónde está:** `src/lib/salesImport.ts`, `src/lib/domain/salesCsv.ts`, `src/lib/signals/past.ts`, `src/app/api/sales/import/route.ts`. Tests: `salesImport.test.ts`, `domain/salesCsv.test.ts`.

| Instrucciones | Errores por fila | Vista previa |
| --- | --- | --- |
| ![Importar ventas](capturas/importar-ventas.png) | ![Errores del archivo](capturas/importar-ventas-errores.png) | ![Vista previa](capturas/importar-ventas-previa.png) |

### HU-15. Administrar la carta y las recetas

**Como** dueño, **quiero** ver, cambiar y agregar recetas, **para** que la compra siga lo que se hace en la cocina.

**Criterios de aceptación**

- [x] "Recetas" muestra cada pizza con sus insumos y cantidades.
- [x] "Nueva receta" agrega un sabor, con insumos existentes o nuevos, en gramos, mililitros o unidades.
- [x] Una receta tiene de 1 a 20 insumos, sin repetir, con un máximo de 2 kg, 2 litros o 50 unidades por pizza.
- [x] Un nombre que se confunde con otro sabor se rechaza (409) y dice con cuál.
- [x] La lista de compras siguiente ya usa la receta nueva.
- [x] Si falla el guardado, el código vuelve a escribir la receta anterior.
- [x] "Sacar de la carta" pide confirmación, no borra receta ni ventas, y se puede deshacer.

**Dónde está:** `src/lib/products.ts`, `src/lib/domain/recipe.ts`, `src/lib/data/inventory.ts`, `src/app/api/products/`. Tests: `products.test.ts`, `data/inventory.test.ts`, `api/products/[id]/route.test.ts`.

| Carta | Edición |
| --- | --- |
| ![Recetas](capturas/recetas.png) | ![Editar una receta](capturas/receta-editar.png) |

### HU-16. Configurar horarios y ubicación

**Como** dueño, **quiero** indicar dónde está mi local y el horario de cada turno, **para** que se use el clima que me toca.

**Criterios de aceptación**

- [x] Se editan las horas de los dos turnos, en horas enteras. Si se pisan o están al revés, no se guardan y dice por qué.
- [x] La ubicación se busca por barrio o localidad de Argentina, entiende "caba" y "capital federal", y se confirma antes de guardar.
- [x] Al salir con cambios sin guardar, avisa.
- [x] El cambio vale desde la consulta siguiente, porque estos datos no se guardan en caché.
- [x] El servidor vuelve a validar coordenadas y horas con Zod.

**Dónde está:** `src/app/administrador/page.tsx`, `src/components/AdminPanel.tsx`, `src/lib/domain/restaurant.ts`, `src/lib/clients/openMeteoPlaces.ts`. Tests: `domain/restaurant.test.ts`, `clients/openMeteoPlaces.test.ts`, `api/restaurant/route.test.ts`.

| Menú | Configuración |
| --- | --- |
| ![Menú Administrador](capturas/administrador-menu.png) | ![Configuración](capturas/configuracion.png) |

---

## E. Conversar

### HU-17. Hacer una pregunta en lenguaje natural

**Como** encargado, **quiero** preguntar con mis palabras, **para** no aprender a usar otro sistema.

**Criterios de aceptación**

- [x] El modelo elige entre 10 tools según el mensaje y la charla. No hay palabras clave ni rutas fijas en el código.
- [x] Puede encadenar tools, con un máximo de 6 pasos por respuesta.
- [x] Usa los últimos 20 mensajes: "¿y si llueve?" o "esos días" se entienden por lo anterior.
- [x] Las fechas relativas se resuelven con un calendario en hora de Buenos Aires. El día de la semana lo pone el código, y si la persona lo nombró mal, el bot lo corrige.
- [x] La respuesta llega en streaming.
- [x] El inicio propone tres preguntas de ejemplo.
- [x] Las instrucciones le piden rechazar lo que no es del local y ofrecer algo que sí. Depende del modelo: no hay un filtro aparte.

**Dónde está:** `src/app/api/chat/route.ts`, `src/lib/prompts/system.ts`, `src/lib/tools/index.ts`, `src/lib/tools/dayNames.ts`. Tests: `prompts/system.test.ts`, `tools/dayNames.test.ts`, `domain/askedDates.test.ts`.

![Pantalla de inicio](capturas/inicio.png)

### HU-18. Saber en qué estado está la respuesta

**Como** encargado, **quiero** ver si está pensando, si falló o si terminó, **para** saber si puedo confiar en lo que leo.

**Criterios de aceptación**

- [x] **Validación:** un mensaje vacío o de más de 1.000 caracteres no se envía y explica por qué. El servidor repite el control (400).
- [x] **Carga:** la mascota piensa y una pastilla por dato (Clima, Feriados, Partidos, Demanda…) gira mientras se consulta.
- [x] **Falla parcial:** la pastilla del dato que falló lo indica y la respuesta sigue con el resto.
- [x] **Error:** mensaje en español, sin detalles internos, con botón para reintentar.
- [x] **Éxito:** solo una respuesta que llegó al cierre dice "Respuesta completa".
- [x] **Frenada:** se puede cortar. Se detiene también en el servidor y al recargar sigue como "Respuesta detenida". Si se frenó durante un guardado confirmado, avisa que pudo haberse guardado.

**Dónde está:** `src/components/Chat.tsx`, `src/components/chatUi.ts`, `src/components/ticksUi.ts`, `src/lib/stopped.ts`. Tests: `components/chatUi.test.ts`, `components/ticksUi.test.ts`, `stopped.test.ts`.

| Carga | Error |
| --- | --- |
| ![Cargando](capturas/estado-carga.png) | ![Error con reintento](capturas/estado-error.png) |
| **Validación** | **Frenada** |
| ![Mensaje demasiado largo](capturas/estado-validacion.png) | ![Respuesta detenida](capturas/estado-detenida.png) |

### HU-19. Retomar una conversación

**Como** encargado, **quiero** que la charla quede guardada, **para** seguirla más tarde o en otro dispositivo.

**Criterios de aceptación**

- [x] Los mensajes se guardan en Supabase con sus tarjetas y resultados. La pregunta se guarda antes de llamar al modelo.
- [x] Cada conversación tiene su link (`/?c=<id>`) y la barra lateral muestra las 20 más recientes.
- [x] Si falla el guardado, la respuesta se muestra igual con un aviso.
- [x] Lo que se estaba escribiendo se conserva al llegar una conversación nueva.
- [ ] Conversaciones privadas: la demo no tiene login, así que todos los que abren el link ven las mismas.

**Dónde está:** `src/lib/chatStore.ts`, `src/components/chatSession.ts`, `src/app/page.tsx`. Tests: `chatStore.test.ts`, `components/chatSession.test.ts`.

### HU-20. Ordenar mis conversaciones

**Como** encargado, **quiero** que cada charla tenga un título claro y poder renombrarla o eliminarla, **para** encontrar lo que busco.

**Criterios de aceptación**

- [x] La IA genera un título de hasta 60 caracteres validado con Zod, sin demorar la respuesta (tiempo máximo: 8 segundos).
- [x] Si falla, queda el comienzo del primer mensaje. Un nombre puesto a mano no se pisa.
- [x] Si el título nombra un día de la semana que no corresponde a la fecha, el código lo corrige.
- [x] El menú `⋯` permite renombrar (de 1 a 60 caracteres) y eliminar, con confirmación.
- [x] Al eliminar se borran mensajes, calificaciones y registros de tools. Las listas de compras se conservan para el cierre.

**Dónde está:** `src/lib/titles.ts`, `src/components/ConversationMenu.tsx`, `src/app/api/conversations/[id]/route.ts`. Tests: `titles.test.ts`, `api/conversations/[id]/route.test.ts`.

| Menú | Confirmación |
| --- | --- |
| ![Menú de una conversación](capturas/conversacion-menu.png) | ![Confirmar eliminación](capturas/conversacion-eliminar.png) |

### HU-21. Calificar una respuesta

**Como** encargado, **quiero** marcar si una respuesta me sirvió, **para** que se sepa qué corregir.

**Criterios de aceptación**

- [x] Cada respuesta tiene pulgar arriba y abajo.
- [x] El pulgar abajo ofrece motivos: "El número", "Faltó un dato", "No se entiende".
- [x] Hay una calificación por mensaje: se puede cambiar, y volver a tocarla la saca.
- [x] Se guarda en `message_feedback` y sigue ahí al recargar.

**Dónde está:** `src/components/MessageFoot.tsx`, `src/app/api/feedback/route.ts`. Tests: `components/chatSession.test.ts`, `api/conversations/[id]/route.test.ts`.

![Motivos de una calificación negativa](capturas/feedback.png)

### HU-22. Usarlo con teclado, lector de pantalla o celular

**Como** encargado, **quiero** manejar el chat con el teclado, con un lector de pantalla o desde el celular, **para** consultarlo como me resulte posible y desde la cocina.

**Criterios de aceptación**

- [x] Enter envía y Shift + Enter agrega una línea.
- [x] El estado del chat y las respuestas se anuncian con `role="status"` y `aria-live`; los errores, con `role="alert"`.
- [x] Los botones de solo ícono tienen `aria-label` y el foco del teclado es visible.
- [x] Los diálogos usan `<dialog>` nativo, con título asociado.
- [x] Las animaciones respetan `prefers-reduced-motion`.
- [x] En pantallas chicas la barra lateral se despliega con un botón.
- [ ] Auditoría formal (WCAG o prueba con usuarios de lector de pantalla): no se hizo.

**Dónde está:** `src/components/Chat.tsx`, `src/app/globals.css`.

| Inicio en el celular | Predicción en el celular |
| --- | --- |
| <img src="capturas/movil-inicio.png" alt="Inicio en el celular" width="280"> | <img src="capturas/movil-prediccion.png" alt="Predicción en el celular" width="280"> |

### HU-23. Elegir los colores

**Como** encargado, **quiero** elegir la paleta y el modo claro u oscuro, **para** leerlo bien de día y de noche.

**Criterios de aceptación**

- [x] Hay seis paletas, cada una en claro y oscuro. Sin elección, manda el tema del sistema.
- [x] La elección se guarda en el navegador y se aplica antes del primer pintado, sin parpadeo.
- [x] Un valor guardado inválido vuelve al inicial sin perder el otro.

**Dónde está:** `src/components/look.ts`, `src/components/LookControls.tsx`. Tests: `components/look.test.ts`.

![Selector de paletas en modo oscuro](capturas/paletas.png)

---

## F. Operar y mantener

### HU-24. Ver cómo se resolvió una respuesta

**Como** desarrollador, **quiero** ver qué tools eligió el modelo y con qué datos, **para** comprobar que la respuesta no es inventada.

**Criterios de aceptación**

- [x] El panel "Cómo lo resolvió" muestra las tools en orden, con argumentos, resultado y milisegundos.
- [x] Muestra tokens de entrada, tokens tomados de la caché de OpenAI, tokens de salida y duración total.
- [x] Las respuestas con datos externos listan sus fuentes con link.
- [x] La información queda en el mensaje y se ve también al recargar.

**Dónde está:** `src/components/DebugPanel.tsx`, `src/lib/tools/runLog.ts`. Tests: `tools/runLog.test.ts`, `components/chatUi.test.ts`. Captura: la de la [HU-05](#hu-05-probar-escenarios).

### HU-25. Tolerar la caída de una API externa

**Como** desarrollador, **quiero** un único cliente HTTP que maneje las fallas, **para** que una API caída no rompa la respuesta.

**Criterios de aceptación**

- [x] Timeout de 8 segundos (4 para partidos). Un timeout no se reintenta.
- [x] Un reintento ante 5xx o error de red.
- [x] Ante un 429 espera y reintenta una vez si `Retry-After` pide hasta 2 segundos; si no, corta e informa cuánto falta.
- [x] La respuesta se valida con Zod: una forma inesperada es un error, no un dato.
- [x] Nunca lanza: devuelve un resultado tipado (`timeout`, `rate_limited`, `http_error`, `invalid_response` o `network`) y un motivo en español.
- [x] La predicción sigue sin el dato que falló y lo avisa.

**Dónde está:** `src/lib/http.ts`, `src/lib/signals/gather.ts`. Tests: `http.test.ts`, `signals/gather.test.ts`.

### HU-26. Proteger el endpoint y los datos

**Como** desarrollador, **quiero** limitar y validar lo que entra, **para** cuidar el gasto de OpenAI y la base.

**Criterios de aceptación**

- [x] `/api/chat` acepta 10 mensajes por minuto por cliente y después responde 429 con `Retry-After`.
- [x] El body y los mensajes se validan (Zod y `safeValidateUIMessages`) antes de llamar al modelo.
- [x] Las claves viven solo en el servidor. Row Level Security está activado sin políticas, así que la clave pública no lee nada.
- [x] Los errores 500 no muestran el detalle interno.
- [x] Todas las respuestas llevan Content-Security-Policy, `X-Frame-Options`, `X-Content-Type-Options` y `Referrer-Policy`.
- [ ] Límite global: la cuenta es por instancia de Vercel. Compartirla pide Redis o similar.
- [ ] Autenticación: no hay, por decisión. Ver [Sin login](../README.md#sin-login).

**Dónde está:** `src/app/api/chat/route.ts`, `src/lib/rateLimit.ts`, `src/lib/env.ts`, `next.config.ts`. Tests: `rateLimit.test.ts`.

### HU-27. Registrar lo que pasa

**Como** desarrollador, **quiero** un registro de cada respuesta y cada tool, **para** investigar un problema después.

**Criterios de aceptación**

- [x] Cada ejecución se guarda en `tool_runs` con argumentos, resultado, estado y duración.
- [x] Un `ok: false` cuenta como error, con su motivo.
- [x] Se escriben logs JSON de cada respuesta (tokens, duración, tools), de cada tool y de las respuestas frenadas.
- [x] Guardar el registro no demora la respuesta.

**Dónde está:** `src/lib/tools/runLog.ts`, `src/lib/data/toolRuns.ts`. Tests: `tools/runLog.test.ts`.

### HU-28. Cambiar el código sin miedo

**Como** desarrollador, **quiero** tests rápidos y sin red, **para** tocar una regla y saber enseguida si rompí algo.

**Criterios de aceptación**

- [x] 324 tests con Vitest, con las APIs y la base simuladas: no gastan cupo ni necesitan claves.
- [x] Cubren la lógica de negocio (demanda, compras, unidades, fechas, resumen), el cliente HTTP, las tools, los importadores y parte de las rutas.
- [x] TypeScript y ESLint pasan sin errores.
- [ ] Tests de punta a punta en navegador y evaluación automática de las respuestas del modelo: no hay.

**Dónde está:** `vitest.config.mts`, archivos `*.test.ts`. Comando: `npm test`.

### HU-29. Instalar y publicar la app

**Como** desarrollador, **quiero** levantar el proyecto siguiendo el README, **para** probarlo sin ayuda.

**Criterios de aceptación**

- [x] `.env.example` tiene todas las variables, explicadas. Si falta una obligatoria, el error del servidor dice cuál.
- [x] Las migraciones y el seed crean la base completa, con un año de datos de ejemplo.
- [x] El seed se genera con un script determinista: la misma semilla da los mismos datos.
- [x] La app está publicada en Vercel: <https://muzzabuddy.vercel.app/>.

**Dónde está:** [`README.md`](../README.md#instalación-local), `.env.example`, `supabase/`, `scripts/generate-seed.ts`. Tests: `scripts/generate-seed.test.ts`.
