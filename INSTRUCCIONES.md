# Clorofila — Inscripciones en el celu

App web para ver el estado de las inscripciones desde el teléfono. Es de lectura, con dos excepciones
chicas: tachar con ✓ un recordatorio de la planilla (una sola celda, la del Estado) y tachar una tarea del
To Do de Microsoft (ver *Tareas y To Do*).
Misma familia que `~/Proyectos/clorofila-comandas`: un solo archivo, sin build, mobile-first.

## URL

**https://nutreclorofila-gif.github.io/clorofila-inscripciones/** — se abre con un PIN de
6 dígitos. El PIN queda guardado en el teléfono: se escribe una sola vez.

(Sigue existiendo en `clorofila-inscripciones.netlify.app` una copia **vieja**, del 9/9, de
cuando la página vivía ahí. Se conserva a pedido de Leo y no se vuelve a publicar: gasta
créditos de Netlify. Habla con la misma API y trae los datos de hoy, pero muestra lo cobrado
en la portada, no tiene botón Salir y guarda el PIN para siempre. No se usa ni se comparte.
Si algún teléfono la abrió, borrar a mano los datos de ese sitio en el navegador.)

Desde Safari en el celu: **Compartir → Añadir a pantalla de inicio** y queda como una app.

## Cómo está armado (y por qué así)

Son dos piezas:

| Pieza | Dónde | Qué hace |
|---|---|---|
| Página | GitHub Pages, repo público `nutreclorofila-gif/clorofila-inscripciones`, rama `gh-pages` | Todo lo que se ve. Un solo HTML. Gratis, cuota aparte de Netlify. |
| API | Apps Script de `nutreclorofila` | Lee la Master Sheet y devuelve los números en JSON. |

**Por qué la página no vive en Apps Script**, que sería más simple: abrir una web app de
Apps Script falla en cualquier navegador con **varias cuentas de Google logueadas** — Google
reescribe la URL agregando `/u/1/` y esa forma devuelve *"No se pudo abrir el archivo en
este momento"*. En el Chrome de escritorio hay tres cuentas, así que ahí no había forma de
abrirla. Sirviendo la página desde GitHub Pages y hablando con la API por `fetch` con
`credentials:'omit'`, no viajan cookies de sesión y el problema desaparece en todos lados.

## El PIN

La API está publicada con acceso anónimo (si no, vuelve el problema de arriba), así que el
PIN es lo único que separa la URL de los datos personales de los inscriptos:

- El servidor **no sirve ninguna página**: solo contesta al modo JSON, y los datos no salen
  hasta que llega el PIN correcto. (Hasta el 23/9/2026 servía la app por HtmlService, y
  esa página traía `google.script.run`, que dejaba leer la planilla sin el PIN.)
- En el servidor se guarda **hasheado** (SHA-256); en el teléfono queda en claro, para no
  pedirlo cada vez (ver *Lo que queda guardado en el teléfono*). Nunca en el código ni en el repo.
- **8 intentos cada 15 minutos.** A ese ritmo, probar los 1.000.000 de PINs llevaría años.
- **Se fija o se cambia solo desde el editor de Apps Script**: escribir el PIN en
  `PIN_NUEVO`, adentro de `configurarPin()`, ejecutar esa función y volver a dejar
  `'PONER_ACA'` (nunca guardar el número en el repo). Pisa al anterior sin tener que borrar
  nada, así que nunca queda un momento sin PIN.

Por la URL **no se puede** fijar ni cambiar. Hasta el 23/9/2026 existía `?configurar=`, que
aceptaba el PIN del primero que llegara si no había ninguno guardado: justo al cambiarlo
(borrar el viejo, poner el nuevo) cualquiera con la URL podía poner el suyo.

## Agregar un taller o un curso nuevo

**No hay que tocar la app.** Alcanza con cargarlo en la pestaña **Panel** como se hace hoy,
y la app lo muestra sola en cuanto le des a Actualizar.

Para un **taller**: una fila con la fecha en la Edición y `COUNTIF` sobre la columna K.
```
Taller de risotto | Taller de risotto — 03/12/2026 | 10 | =COUNTIF('Inscriptos Diciembre 2026'!K:K;B7) | =C7-D7 | Abierto
```

Para un **curso con grupos**: una fila por grupo, con `COUNTIFS` sobre K (genérica) y E (el
horario), igual que los del curso de octubre.

También hay que tener creada la pestaña `Inscriptos <Mes> <Año>`; la app la detecta sola por
el nombre, y no se rompe si todavía está vacía.

La fórmula podés escribirla como te salga. La app entiende `;` o `,`, la pestaña con
comillas o sin ellas, `$K:$K`, `K2:K500`, `$B$5`, envuelta en `IFERROR`, en minúsculas, y
en el curso da igual el orden de los pares (K primero o E primero). Si aun así no la
entiende, no se queda callada: saca una alerta alta diciendo qué tiene de raro —
*"cuenta lo que dice B2, pero esta es la fila 5"*, *"mira la columna D"*, *"suma más de un
COUNTIF"*.

Probado el 9/9/2026 simulando un taller de una actividad que nunca existió, un curso nuevo
con dos grupos y una pestaña de un mes nuevo: la app tomó las tres cosas sin tocar código.
El 10/9 se agregaron 12 formas distintas de escribir la fórmula (`local/probar-planilla-a-mano.js`).

El Panel se lee hasta la fila **500**. Si alguna vez se llegara a ese tope, la app avisa con
una alerta alta en vez de dejar de mostrar ediciones en silencio.

**Lo que la app aguanta y lo que avisa**, para no mostrar un número que parece bueno y no lo es:

- **Cupo vacío, con error o en letras**: la edición se muestra igual, con su gente y su plata,
  y sale una alerta. Antes desaparecía entera.
- **Anotados con `#REF!`** o una fórmula que cuenta en una pestaña que **no existe** (el
  nombre mal escrito): alerta alta. Antes se leía como 0 y la tarjeta decía "12 lugares libres".
- **El Estado** puede decir `Abierto` o `Abierta`. Cualquier otra cosa se toma como cerrada, y avisa.
- **En el Panel**, Edición, Cupo, Anotados y Estado tienen que seguir en B, C, D y F. Si se
  agrega una columna, va a la derecha de Estado; si no, alerta alta.
- **En las pestañas de inscriptos** las columnas se buscan por el título de la fila 1, así que
  se pueden reordenar. Salvo E (horario) y K (Edición), que son las que nombra la fórmula del Panel.
- **Montos**: entiende `12.200`, `12,200`, `12 200` y `$433,33`. Lo que no puede ser plata en
  pesos (`USD 100`, `2 x 5200` sin el total) queda para revisar en vez de sumarse.

## Qué muestra

| Solapa | Qué hay |
|---|---|
| **Hoy** (por dentro sigue siendo `inicio`) | Arriba de todo, la **agenda del día** («Hoy, martes 1 de diciembre»): los eventos de todo el día de su Google Calendar y, por hora, los eventos con hora, las visitas que vienen a pagar hoy («Viene Fulana · edición»), los recordatorios de hoy y, al final y sin hora, las tareas del To Do que vencen hoy; sin montos. De lo que no tiene hora se muestran cuatro y el resto se cuenta: «y 6 más para hoy, en Tareas ›» (22/12). Si entran todas, bajo la agenda va un renglón chico «N tareas pendientes ›» que lleva a Tareas. Si el calendario no se pudo leer dice «No pude leer el calendario»; si no hay nada, «Nada agendado para hoy». Debajo, lo de siempre. La pantalla principal (Leo, 14/11: «una pantalla principal y Cupos que sea una pestaña, pero que en la principal esté lo más importante de cupos»). Solo lo importante: los avisos rojos (sin montos) y **Próximas fechas**: un renglón por taller, curso o grupo confirmado que empieza en las próximas dos semanas (y un grupo más lejano si está entre los tres primeros), con el día, cuántos anotados y cuántos lugares libres o «Lleno», y si hay restricciones o gente esperando con lugar. Al tocar un renglón se abre su tarjeta en Cupos. Después, **Cómo vienen las inscripciones** (29/12): lo que empieza más adelante, por mes, los talleres por un lado y el curso por otro, con el total de anotados; cada taller es un renglón con sus fechas al lado («mié 3 · 0 de 12 / 12 libres») y cada grupo del curso, otro. Al tocar una fecha se abre su tarjeta. Abajo, «Ver todos los cupos». Las gift cards, lo pasado y lo anulado no van acá (Leo, 14/11: «no sé si tiene sentido verlo, sí ver cosas importantes»). |
| **Tareas** (segunda solapa, con globo de cantidad) | Lo que Leo tiene que hacer, con un **círculo** de 48 px en cada renglón para marcarlo hecho: vacío mientras está pendiente, como en el To Do; el ✓ aparece al tocarlo (1/1). Dos grupos: **«Tu To Do»** (la lista «Clorofila» de Microsoft To Do: importantes y vencidas primero, después por vencimiento) y **«Recordatorios de la planilla»** (los que siguen Pendiente: atrasados primero, el más viejo arriba; después por fecha y hora; sin fecha al final). Sin montos. Al tocar el texto de una tarea del To Do se abre «Mañana · En una semana · En un mes» para pasarla a otro día (22/12; en las atrasadas se lee «cambiar día»): cambia solo el vencimiento, con los mismos 6 segundos para deshacer. Al tocar ✓ el renglón se va y abajo aparece «Hecho · Deshacer» durante 6 segundos: recién ahí se avisa al servidor; si toca Deshacer antes, no se mandó nada. Si el pedido ya salió, Deshacer manda «reabrir». Si el servidor dice que no, el renglón vuelve y se ve el error. Si el To Do no está conectado dice «El To Do todavía no está conectado». Los datos guardados de un servidor viejo dicen «Tocá Actualizar». Los recordatorios que Leo ya respondió desde la app no figuran: los hace Claude. |
| **Cupos** | Una tarjeta por edición vigente (una que está **Cerrada y sin nadie anotado** no se hace: no aparece ni suma al cupo de arriba) con `anotados / cupo` en número grande, barra de ocupación, cobrado y cuántos deben. Se toca la tarjeta y se despliega la gente. Cuando hay cuatro talleres o más que faltan más de tres semanas, esos van juntos en «Talleres que vienen más adelante», un renglón cada uno, igual que los grupos del curso (1/1): dice cuántos van, los libres y, si pasa, que alguien espera, que falta un pago o que está cerrado. Si hay gente esperando, el pie lo dice, y en verde *"esperando, y hay lugar"* cuando hay lugar libre. Quien está en la lista de espera pero ya se anotó en esa misma edición (mismo mail o mismo celular) no cuenta como que espera, ni acá ni en Alertas. Entre las ediciones, por fecha, los grupos privados confirmados de «Eventos y empresas» (ver *Grupos*), que no suman a ningún cupo. Abajo, las ediciones pasadas o cerradas, colapsadas, y la gente de la lista de espera que no se pudo atar a una fecha, con lo que escribió que quiere. |
| **Plata** | Cobrado total de lo que viene, desglose por edición (con las cuotas que faltan debajo de lo cobrado, y «Cubierto» en vez de «$ 0» cuando todos entran con un regalo o un pago anterior), lista de quién debe y cuánto, y el bloque de Tikzet. Incluye el curso que ya empezó y se sigue pagando en cuotas, aunque haya cerrado la inscripción: ahí figura solo quien está en la pestaña "Pagos en cuotas". |
| **Regalos** (22/12, con globo si hay un pago por confirmar) | Los regalos (gift cards): sin usar, los que esperan que se confirme el pago, los que quedaron con crédito para otro mes y, plegados, los usados. Ver *Regalos*. |
| **Grupos** | Los confirmados en su tarjeta; lo que está en conversación y lo cerrado, plegado y con un renglón por grupo que se abre al tocarlo. Ver *Grupos*. |
| **Gente** | Un buscador por nombre, mail o celular que busca en todo: inscriptos (con su estado de pago), regalos (también por código), lista de espera y grupos. Sin buscar, un renglón por taller o grupo, que se abre al tocarlo; lo que ya pasó, plegado. |
| **Alertas** (el globo cuenta lo que se ve ahí; los recordatorios se cuentan en Tareas) | Quien viene a pagar va en rojo si tiene día y en ámbar si todavía no lo dijo; del historial de sus notas llega solo la última, sin mails ni celulares (24/12). Solo lo que necesita que alguien haga algo: descuadres, sobrecupo, pagos incompletos, Tikzet sin cargar, y *"Hay 2 lugares en … y Fulana está esperando"* cuando se libera lugar en una edición abierta con gente en la lista de espera (un aviso por edición). Si no hay nada, no hay nada. |

Además:

- **Tocar a una persona abre su contacto**: botón de WhatsApp y de mail. Funciona en la
  tarjeta de Cupos, en *Falta que paguen* de Plata, en Gente y en la lista de espera, y lo
  abierto en un lado queda abierto en los otros. En Alertas no: los avisos son de una
  edición, no de una persona. El celular se
  normaliza a formato uruguayo (`099123456` → `598099123456`); si es un fijo o está
  incompleto **no se ofrece el botón**, para no abrir un chat con el número equivocado.
- **Las ediciones se ordenan por fecha**, lo más próximo primero, con `ES HOY` /
  `es mañana` / `en N días`. El curso, que en el nombre lleva solo el mes, se ordena por el
  1.º de ese mes y dice `en octubre` o `este mes`: contar hasta fin de mes daba un plazo falso.
- **Copiar la lista de anotados** de una edición: título, cupo y solo los nombres (sin estado
  de pago ni montos), para pegarla en el grupo o mandarla a la cocina.
- **Funciona sin señal**: guarda el último estado en el teléfono y lo muestra enseguida al
  abrir, mientras busca lo nuevo, con un cartel en las ocho solapas que dice de cuándo es y
  por qué no es lo de ahora. Lo guardado va junto al PIN con que se obtuvo, pero como el PIN
  también queda guardado, quien abra la app en el teléfono desbloqueado la ve: lo que protege
  es el bloqueo del teléfono y el botón **Salir** (ver *Lo que queda guardado en el teléfono*).

## Cuando algo falla

La app dice qué pasó y no toca el PIN, salvo que el servidor lo rechace:

| Qué pasó | Qué ve Leo |
|---|---|
| El servidor dice **"PIN incorrecto"** (se cambió el PIN) | La puerta del PIN. Se borran el PIN **y** los datos guardados. |
| Cualquier otro error del servidor (pestaña renombrada, cuota de Google, demasiados intentos) | El motivo en castellano. El PIN sigue guardado y hay un botón **Reintentar**. |
| Google contesta con su página de error (el 403 cuando se revoca el permiso) | "Google no mandó los datos (error 403). Puede que haya que volver a autorizar la app." |
| El teléfono está sin señal | "El teléfono está sin señal." |
| El pedido queda colgado | A los 8 segundos avisa que sigue esperando; a los 30 corta y lo dice. |
| La página y el servidor quedaron de versiones distintas (se publicó uno solo, o el teléfono tiene la página vieja) | Un aviso en las ocho solapas, sin montos: *"Cerrá la app y abrila de nuevo"* o *"Tocá Actualizar"*, y si sigue, que hay que volver a publicar. Ver *Desplegar cambios*. |

Si hay datos guardados, en todos los casos menos el primero se muestran esos datos con el
motivo en el cartel amarillo. Lo prueba `local/probar-arranque.js`.

## De dónde salen los números

De la Master Sheet `1C3UfC__jr3F0x_XWp5lRvL47MLjQqOwTa9wURKuXZBQ`. Nada está hardcodeado:
cuando entra una inscripción nueva, el botón **Actualizar** la trae.

Los cupos salen de la pestaña **Panel** tal como está. Para saber qué personas
pertenecen a cada edición, la app **lee la fórmula de la columna "Anotados"** del Panel
en vez de reimplementar la regla. Eso importa porque conviven dos convenciones:

- **Talleres:** la Edición (columna K) lleva la fecha y se cuenta con `COUNTIF` sobre K.
- **Curso de cocina:** la columna K es genérica (`Curso de cocina — Octubre 2026`) y el
  grupo lo define la **columna E "horario"** (`Mañana` / `Tarde` / `Sábados`).
  Que "Jueves 10-12h" sea el grupo "Mañana" **solo lo dice la fórmula** — no hay ninguna
  columna que lo diga. Por eso se lee la fórmula: si mañana cambia, la app la sigue sola.

Si una fila del curso tiene la columna E vacía o con un valor que no matchea ningún grupo,
esa persona no la cuenta nadie y desaparece del cupo. La app lo levanta como alerta alta.

**Dar un curso por pagado aunque falte plata.** Si decidís no cobrar una diferencia (por
ejemplo, alguien pagó $12.000 y le dijiste «dejalo en 12000»), escribí `completo` en la
columna I («pago verificado») de su fila de inscriptos. La app la da por paga, no le
reclama nada y en su ficha dice «Dado por completo». También sirve `saldado`. Un `no` en
esa misma columna hace lo contrario: el pago pasa a Revisar.

## Lo que NO hace por su cuenta

- **No deduplica montos.** Si el mismo número de comprobante aparece cargado con monto en
  varias filas, avisa ("el comprobante X está cargado 3 veces") en vez de decidir sola si
  fue un pago o tres. En la planilla hay casos de las dos formas.
- **No calcula deuda en los talleres**, porque el precio varía por edición (Tikzet cobra
  distinto). Solo dice si hay pago cargado o no. El saldo se calcula únicamente en el curso,
  donde el precio es fijo (en `PRECIOS`, arriba de todo): $12.200 pagando todo junto (el pago
  bonificado), o $4.800 por mes durante 3 meses ($14.400). Quien pagó un múltiplo exacto de
  $4.800 paga por mes y le faltan las cuotas que quedan; cualquier otro monto es una seña y le
  falta hasta $12.200.

## Restricciones alimentarias

La app lee las pestañas de inscriptos hasta la columna N. Si alguien anotado tiene una
restricción alimentaria, se ve **en la tarjeta de su actividad** (Cupos), siempre a la vista:
«Restricción: Nombre — lo que dijo». No es una alerta ni va en la portada (Leo, 5/10: «no me
pongas los carteles de restricción adelante» / «eso es para cada actividad»). Sale de dos lados:

- La columna **«Alergias»** del formulario (hoy la M): cualquier respuesta que no sea un no
  ("No", "Ninguna", "-"). **«No sé» cuenta como que no tiene** (Leo, 5/10), igual que «ns»,
  «no lo sé» o «ninguna que sepa»; «no sé si soy celíaca» sí cuenta.
- Una **nota a mano** de la L en adelante que lo diga con todas las letras: «RESTRICCIÓN: no
  puede comer pimienta», o que hable de alergia, intolerancia, celiaquía o "no puede comer".
  Las demás notas de la L (cédulas, números de operación) no cuentan y no viajan al
  teléfono.

## Inscripciones sin pestaña del mes

Si alguien se inscribe en una edición y todavía no existe su pestaña «Inscriptos [Mes]
[Año]», el webhook del formulario la deja en **«Sin pestaña del mes (webhook)»** y manda un
mail. Esa pestaña no cuenta en ningún cupo. Mientras tenga alguna fila escrita, la app
muestra una **alerta alta** con el nombre y la edición. Se arregla creando la pestaña del
mes (mismo encabezado que las otras) y moviendo la fila; cuando la pestaña de reserva queda
vacía, la alerta se va sola.

## Grupos (Eventos y empresas)

La solapa **Grupos** muestra la pestaña **«Eventos y empresas»** de la Master: los eventos
privados de empresas y grupos (pedido de Leo, 14/10/2026). Solo la lee; no cuenta en ningún
cupo ni da alertas.

- Una tarjeta por fila con Empresa / grupo: contacto y tipo, fecha y horario, personas,
  formato, total, seña y saldo (o el precio por persona si todavía no hay total), el estado
  con color, el **próximo paso** y un botón **Abrir el chat** (columna G).
- A la vista, solo lo que está en pie: los **confirmados** (y los hechos que falta cobrar),
  por fecha, y los **auspicios**. Si no
  hay ninguno, dice «No hay grupos confirmados.». Las **propuestas y consultas** (y los
  de un estado que no se reconoce) y las **contactadas** van plegadas en «En conversación (n)»:
  Leo, 24/10, «aparecen muchos grupos que no están confirmados ni nada, que solamente nosotros
  les escribimos; es mucha información». La Seña cargada en una propuesta es la que se le pidió,
  no una pagada: no la saca del plegado. Los
  **cobrados, cancelados y descartados**, plegados al final con el conteo de cada uno
  («Cobrados (1) · Cancelados (2) · Descartados (0)»). Los tres conteos van siempre,
  aunque sean cero.
- En una propuesta o consulta va el total y, si está cargada, la «Seña pedida» (la que se le
  pidió, no una pagada); el saldo aparece solo cuando el grupo está confirmado o hecho (24/10).
- Un **próximo paso** de más de 140 caracteres va cortado en dos renglones; al tocarlo se lee
  entero (24/10: muchos son casi una copia del chat). Lo mismo el **formato / menú** (13/11:
  en esa columna quedan párrafos del chat y la tarjeta se veía rara).
- Los **confirmados y los hechos** van **también en Cupos**, mezclados por fecha con los
  cursos y talleres: «Grupo privado», el nombre, fecha y horario, y personas. El saldo a
  cobrar, el próximo paso y el chat aparecen al tocar la tarjeta (en Cupos, que es la
  portada, la plata no se ve sin tocar). No suman a los cupos ni a los lugares libres.
- La fecha y las personas pueden ser texto («fines de noviembre», «8 a 10»): se muestran
  tal cual. Para ordenar se usa el primer día que aparezca en la fecha («jueves 10/12 o
  17/12» → 10/12).
- Una **consulta o propuesta cuya fecha ya pasó** sin confirmarse sale de «En conversación» y va
  plegada abajo, en «Fecha pasada sin confirmar», junto a Cobrados, Cancelados y Descartados
  (Leo, 14/11: «habría que sacar los grupos que pasaron»). No se borra ni cambia la planilla.
  «A definir», «sin fecha» o «pospuesto» en la fecha no cuentan como fecha pasada.
- **Realizado con saldo 0** (total cargado y nada por cobrar) cuenta como **Cobrado** aunque nadie
  cambió el Estado (14/11: dos grupos pagos salían «hecho, falta cobrar»).
- La columna O es la **seña cobrada** (desde el 14/11, Inscripciones dejó ahí solo lo pagado; la
  pedida va en AA). En un confirmado la tarjeta dice «Seña cobrada»; en Inicio, el renglón del grupo
  dice «seña cobrada» o «sin seña cargada», sin montos (Leo: «aparece confirmado pero no sé si
  pagaron la seña»).
- El Estado se lee por cómo empieza: Consulta, Propuesta…, Confirmado…, Realizado, Cobrado,
  Cancelado, Descartado, Auspicio, Contactada. Vacío cuenta como Consulta. **Auspicio** (todo lo que empiece
  así, ej. «Auspicio sí»): un compromiso hecho, sin fecha ni cobro; va en su sección
  «Auspicios», a la vista debajo de los confirmados, y no aparece en Cupos. **Contactada**
  (ej. «Contactada 19/10»): una alianza en conversación, sin cobro; va en «Contactadas», dentro
  del plegado «En conversación». Un estado nuevo así se agrega en `SECCIONES_PROPIAS`
  (Index.html, con `true` si va a la vista), `ESTADO_GRUPO` y `leerEventos`. **Descartado** es distinto de
  Cancelado (lo descartó Clorofila, no se cayó el grupo), pero va al mismo plegado.
- El link del chat solo se muestra si empieza con `https://`.
- **Al teléfono no viajan** el mail, el celular, el medio de pago, el comprobante, la factura
  ni las notas: las notas copian chats enteros. Si hace falta algo de eso, está en la planilla.
  Y si en una columna de texto (Contacto, Próximo paso, etc.) se escribe un celular o un mail,
  se tapa con «…» antes de viajar.
- Se lee de la A a la W. No mover las columnas: la app las toma por posición.

## Pagos en persona

Cuando alguien queda en pasar por el estudio a pagar en mano, se carga una fila en la
pestaña **«Pagos en persona»** de la Master: Nombre, Canal, Edición, Día acordado
(dd/mm/aaaa), Hora, Monto, Estado, Tally, Notas, Cargado el.

- Mientras el Estado sea **Pendiente** (o esté vacío), la app muestra una **alerta alta**
  arriba de todo en la portada, con el día: «viene a pagar HOY / MAÑANA / el dd/mm», o
  «sin día acordado». Si el día pasó y sigue Pendiente, avisa que no se marcó.
- Al cobrar: Estado = **Pagó**. Si la persona todavía no aparece anotada en su edición,
  sale una alerta media «falta anotarla», que se va sola cuando se carga en su pestaña de
  inscriptos (o con Sí en la columna Tally). Desde el 18/10 Tally no se usa: se carga como
  una venta de Tikzet.
- **No vino** o **Cancelado** cierran la visita sin alerta.
- La pestaña nunca cuenta como edición ni ocupa cupo.

## Recordatorios

Para cualquier cosa importante que no se puede olvidar (pedido de Leo, 4/10/2026), una fila
en la pestaña **«Recordatorios»** de la Master: Qué, Para cuándo (dd/mm/aaaa, o vacío),
Hora, Detalle, Estado (Pendiente / Hecho / Cancelado), Quién lo cargó, Cargado el.

- En la app: **alerta alta** si es para hoy, mañana, ya pasó («¿se hizo?») o no tiene fecha;
  **media** si falta más. Con Hecho o Cancelado se va sola.
- **«Aprobar en Tikzet a X»** se va sola de la app cuando X ya está cargada con un pago de
  Tikzet y ninguna de sus filas dice pendiente o sin verificar en «pago verificado» (13/11:
  Leo había aprobado y el aviso seguía). Sin fila de X, sigue. En la planilla igual va Hecho.
- **Delegado** (con «Lo hace: <sesión>» al principio del Detalle): lo resuelve una sesión, no Leo.
  **No aparece en la app** ni en los mails. Leo, 15/10/2026: «en la app quedan los pendientes
  importantes, no de conversaciones», como alguien que pasa por el estudio o alguien que debe
  plata. El seguimiento de un chat (¿eligió fecha?, ¿contestó la propuesta?) va como Delegado.
- En la portada ya no hay tarjeta «Pendientes» (2/12): los recordatorios están en la solapa **Tareas**,
  con su ✓, y en Hoy queda el renglón «N tareas pendientes ›». El detalle sigue en Alertas.
- Por mail (proyecto `avisos/`): uno al cargarlo, y entra en el resumen diario de las 9
  junto con los pagos en persona; uno si pasó la fecha y sigue Pendiente.
- **Responder desde el celu** (5/10): cada recordatorio Pendiente tiene un botón «Responder».
  La respuesta se guarda en las propiedades del script (`respuesta:<Qué normalizado>`), NO en
  la planilla. Va por POST (`doPost`), con el PIN.
  Lo respondido sale de Tareas y pasa a «Ya respondiste: lo hace Claude» (en Alertas). Las sesiones
  la leen con `node local/respuestas.js`, la hacen y ponen Hecho: ahí la respuesta se borra
  sola (cada envío limpia las de filas que ya no están Pendiente). Texto vacío = borrarla.
- **Quién la mantiene al día:** la rutina Check inscripciones (paso 7e) ejecuta las respuestas,
  cierra lo que ya tiene evidencia de resuelto y carga lo nuevo; Seguimiento y la sesión de
  auditoría cierran sus filas en el momento.

## Tareas y To Do

La solapa **Tareas** junta los recordatorios Pendiente de la planilla y la lista **«Clorofila»** del
Microsoft To Do de Leo, cada uno con su ✓ (ver la tabla de *Qué muestra*). El ✓ de un recordatorio pone
**Hecho** en la columna E de su fila; el de una tarea del To Do la marca como completada en Microsoft.
Deshacer vuelve a **Pendiente** o a «sin empezar». Nunca borra nada.

**Conectar el To Do (una sola vez, y otra vez si Microsoft cierra la sesión).** La app tiene su sesión
PROPIA de Microsoft, aparte de la de `todo.py` en la compu: no comparten archivo ni token. Se hace desde el
editor de Apps Script (la sesión de Leo, con la cuenta `nutreclorofila`), después de desplegar:

1. Ejecutar **`autorizarEscritura()`**. Es lo que hace que Google pida el permiso nuevo sobre la planilla
   (ya no es solo lectura); Leo lo acepta. Solo lee el título de la planilla. Si pide también el permiso de
   «conectarse a un servicio externo» (`script.external_request`), aceptarlo.
2. Ejecutar **`conectarToDo()`**. En el registro de ejecución aparece un código («CÓDIGO: ABCD1234») y la
   dirección `https://microsoft.com/devicelogin`. **Leo lo tipea él**, en esa página, iniciando sesión con la
   cuenta de Microsoft donde está el To Do. El código dura unos 15 minutos.
3. Con el código ya escrito, ejecutar **`terminarToDo()`**. Si dice «Todavía no escribiste el código», falta el
   paso anterior. Con «To Do conectado.» ya está: el refresh_token queda en las propiedades del script
   (`TODO_REFRESH_TOKEN`; no se escribe en el registro ni en el repo).

Mientras no se conecte, la solapa dice «El To Do todavía no está conectado» y todo lo demás anda igual. Si
Microsoft rechaza la sesión, la solapa dice «No pude leer el To Do.» y hay que repetir los pasos 2 y 3.
`conectarToDo()` y `terminarToDo()` son funciones de editor (por eso no terminan en «_»): no se pueden
llamar desde la URL pública, que solo responde a `doGet` y `doPost` con el PIN.

El permiso de Microsoft es `Tasks.ReadWrite` (el más chico que ofrece Graph: toda la cuenta de To Do, no una
lista). Lo que lo limita es el código: solo lee y parcha tareas de la lista cuyo nombre es «Clorofila», con el
id de ESA lista, y el id de la tarea tiene que ser texto con la forma de un id de Graph. Los títulos pasan por
`taparMails` y `taparNumeros` antes de ir al teléfono. En Hoy, la agenda suma las tareas que vencen ese día,
sin hora, al final.

## Pagos en cuotas

En la pestaña de inscriptos queda solo el primer pago. Las cuotas siguientes se anotan en
**"Pagos en cuotas"**, una fila por cuota (Alumno, Email, Grupo, Cuota, Monto, Estado…), y la app
las suma a cada persona del curso:

- Se liga **por mail**, igual al de la pestaña de inscriptos (sin importar mayúsculas). Si una
  cuota no se puede ligar a nadie, sale una alerta: esa plata no se estaría sumando.
- Cuenta lo que tiene Estado **Pagada**. Una pagada **sin el monto escrito** se cuenta como una
  cuota de $4.800, y la nota de esa persona lo dice.
- Las **Pendiente con monto escrito** son un plan acordado distinto (una seña y dos cuotas de
  otro valor): lo que le falta es la suma de esas cuotas.
- Si en Observaciones dice **"VENCE EL dd/mm/aaaa"**, la nota muestra la próxima fecha, y si pasa
  sin que la cuota figure pagada, sale una alerta alta.
- De esa pestaña **no sale nada al teléfono** más que la cuenta: comprobante, medio y
  observaciones tienen números de cuenta y de operación.

**Al día.** Quien paga por mes paga la segunda cuota en su segundo mes de curso, y la tercera
en el tercero. Mientras tenga pagas las cuotas de los meses que ya empezaron (la primera se
paga al inscribirse), figura **"Al día"**: no aparece en "Falta que paguen" ni en las alertas.
El mes de inicio sale del nombre de la edición ("Octubre 2026") o, en las de agosto, de su
pestaña ("Inscriptos Agosto 2026"); si no se puede saber, se le exigen todas las cuotas. Con
un plan acordado mandan las fechas del plan. En Plata, **"Falta cobrar"** es solo lo que ya
venció, y las cuotas que todavía no vencieron van aparte como **"Más adelante"**.
- **Escribe UNA sola celda en la planilla** (desde el 2/12): el Estado (columna E) de una fila de la
  pestaña Recordatorios, a «Hecho» o a «Pendiente» (Deshacer). Google no tiene un permiso más chico que el
  de toda la planilla, así que los scopes que pide ahora son `spreadsheets` (antes `spreadsheets.readonly`),
  `calendar.readonly` (solo lee el calendario predeterminado de Leo) y `script.external_request` (para
  hablar con Microsoft). Lo que compensa el permiso grande es que la ÚNICA escritura del código es
  `escribirEstadoRecordatorio_`, que valida la pestaña, la columna, la fila y el valor, y que
  `local/probar-codigo.js` falla si aparece cualquier otra (`append`, `batchUpdate`, `clear`, `SpreadsheetApp`…).
  Antes de escribir, el servidor relee esa fila y, si el Qué ya no es el recordatorio que Leo tocó (alguien
  reordenó filas), no escribe y dice «Ese recordatorio cambió en la planilla; tocá Actualizar». Tampoco pisa un
  Cancelado o un Delegado. Lo demás que guarda son las respuestas a los recordatorios, en las propiedades del
  script (ver Recordatorios).
- **Instalarla en el celular («Clorofila Hoy»).** `web/manifest.webmanifest` y los `web/icono-*.png` (que genera
  `python3 local/generar-iconos.py`) se publican en `gh-pages` junto con la página, con `local/publicar-pagina.sh`.
  No hay service worker a propósito: dejaría páginas viejas guardadas.

## Desplegar cambios

Son dos piezas y se publican en este orden: **primero el servidor, después la página.** La
página nueva lee campos que agrega el servidor nuevo; al revés, si el servidor falla, en el
teléfono queda una pantalla que espera datos que nadie le manda. Si igual quedan de versiones
distintas, la app lo avisa en las ocho solapas (*"Los datos vienen de una versión anterior
de la app"* o *"Esta pantalla es más vieja que los datos"*): la marca es `FORMA_ESTADO` en
`Codigo.gs` y `FORMA_ESPERADA` en `Index.html`, y se suben juntas, en 1, cada vez que el
estado gana, pierde o cambia un campo que la página lee.

### Lo rápido: `./desplegar.sh`

```bash
./desplegar.sh "qué trae esta versión"
```

Verifica, sube el código y actualiza **la implementación que ya existe** — la URL no cambia.
Consulta la app de verdad, muestra los números y controla que el servidor que responde sea
el nuevo. Recién ahí publica la página en GitHub Pages (rama `gh-pages`, con
`local/publicar-pagina.sh`). Si la verificación no pasa, **no sube nada**. Si
`apps-script/Index.html` o `web/index.html` tienen cambios sin commitear, tampoco: la página
publicada tiene que salir de un commit de `main`. Y si no encuentra la implementación que
usa la página, no crea otra: cambiaría la URL.

**Dos cosas, una sola vez**, antes del primer uso:

1. Activar la API en <https://script.google.com/home/usersettings> → *API de Apps Script*: **Activada**
2. Autorizar: `./node_modules/.bin/clasp login` (abre el navegador; entrar con nutreclorofila@gmail.com)

Esto existe porque **el editor de Apps Script se cuelga cuando falta memoria en el Mac**: con
menos de ~150 MB libres el diálogo de despliegue deja de responder. Por la terminal no hay
navegador y el problema desaparece.

`.clasp.json` y `~/.clasprc.json` NO van al repo: el segundo tiene las credenciales.

### A mano (si clasp no está disponible)

**1. La API** (`apps-script/Codigo.gs`): pegar en
[el editor](https://script.google.com/u/1/home/projects/13XHxKVCAS693-LHSTZhyQOMzy5vhXfax4Yxz4WRe2Xv6chb-kx4CvL67/edit)
→ guardar → **Implementar → Administrar implementaciones → lápiz → Versión: Versión nueva →
Implementar**. Si se crea una implementación nueva en vez de editar la existente, cambia la
URL: hay que cambiarla en `ID_IMPLEMENTACION` de `local/generar-web.js` (es el único lugar
donde está escrita; `desplegar.sh` la toma de ahí), regenerar la página y publicarla. Si se
edita `web/index.html` a mano, el cambio se pierde la próxima vez que se regenera.

**2. La página** (`web/index.html`, que se genera desde `apps-script/Index.html`), recién
cuando la API nueva responde:
```bash
node local/generar-web.js        # regenera web/index.html; commitearlo
local/publicar-pagina.sh         # corre ./verificar.sh; si pasa, lo sube a la rama gh-pages y comprueba que quedó igual
```
Si la verificación no pasa, `publicar-pagina.sh` no publica nada y muestra lo que falló.
GitHub tarda uno o dos minutos en servirla. En el teléfono, cerrar la app y abrirla de nuevo.

⛔ **La página NO se publica en Netlify**: gasta créditos. El sitio de Netlify
(`netlify.toml`) queda como está, sin tocarlo ni borrarlo.

⚠️ Al copiar código al portapapeles para pegarlo, usar **`LC_CTYPE=UTF-8 pbcopy`**. Sin eso,
`pbcopy` convierte a MacRoman y rompe los acentos — y la lógica del curso compara contra
`"Mañana"` y `"Sábados"`, así que se rompen los conteos en silencio.

## Verificar

```bash
./verificar.sh                  # corre las 15 suites; tiene que pasar entero antes de subir
node local/bajar-fixture.js     # refresca local/fixture.json con los datos de hoy
node local/generar-preview.js   # arma local/preview.html para mirarla en el navegador
node local/probar-las-pruebas.js  # rompe el código a propósito y controla que la suite se dé cuenta
```

⛔ **`probar-las-pruebas.js` no se corre en segundo plano ni con cambios sin commitear.**
Mientras corre, los archivos del proyecto están **rotos a propósito**. Si en ese rato se hace
`git add -A && git commit`, el commit se lleva el código mutado — pasó el 13/9/2026 y quedó
pusheado un `Codigo.gs` sin el escape del XSS. El script ahora se planta solo si el árbol
está sucio.

⚠️ **`probar-las-pruebas.js` es el control más importante y no está en `verificar.sh`** (tarda
unos minutos: corre la suite entera una vez por mutación). Correlo cada vez que se toquen las
pruebas. Una prueba que nunca falla no prueba nada, y eso no se ve leyéndola.

| Suite | Qué prueba |
|---|---|
| `local/probar-codigo.js` | Control estático de `Codigo.gs` **antes de pegarlo**: que parsee, que no llame funciones que no existen, que no vuelva a usar `SpreadsheetApp`, que la ÚNICA escritura en la planilla sea la de `escribirEstadoRecordatorio_` (y que valide pestaña, columna, fila y valor), que todo pedido a Microsoft salga por un solo lugar y que el servidor no sirva ninguna página (sin `HtmlService`). |
| `local/probar.js` | Los conteos contra el Panel real, edición por edición: anotados, cupo y personas. |
| `local/casos-limite.js` | Escenarios plausibles de la planilla que podrían romperla, incluidas las alertas de sobrecupo, fórmula que no se entiende y Panel lleno. |
| `local/probar-lectura.js` | `leerPlanilla()` con un Sheets falso: qué pestañas lee y cuáles no, y cuándo el Panel llegó al tope de filas que se leen. Y que `doGet` no mande al teléfono comprobantes, mails ni montos que la pantalla no muestra, y sí su marca de versión. También la escritura de «Hecho» (fila inválida, clave que no coincide, valor, columna o pestaña fuera de lo permitido: no escribe nada) y el To Do de Microsoft con un Graph de mentira (la parte pura, la sesión, las fallas, el id de la tarea y que todo pedido vaya a Microsoft). |
| `local/probar-avisos.js` | Los mails de «Pagos en persona» y «Recordatorios» (`avisos/Avisos.gs`): aviso al cargar una visita, un resumen por día desde las 9 con HOY / Mañana en el asunto, una vez si el día pasó sin marcar, nada si no hay pendientes, y sin datos de contacto. |
| `local/probar-pin.js` | Que sin el PIN correcto no salga nada, y el freno a los intentos. |
| `local/probar-planilla-a-mano.js` | Cómo se puede escribir la fórmula del Panel, la lista de espera y las gift cards, y que lo que no se pudo leer termine en una alerta. |
| `local/probar-cache.js` | Qué queda guardado en el teléfono, cuándo vence y que "Salir" lo borre. |
| `local/probar-vistas.js` | Las cinco solapas con datos nuevos, con un backend viejo y con la planilla vacía. También la tarjeta de Cupos abierta (el chip dice cuánto falta, no cuánto pagó) y las gift cards de Plata (lo cobrado por adelantado suma solo las cobradas sin usar; las de Estado «Pendiente» van aparte, como «pendientes de confirmar pago»). Y la solapa Tareas: el orden, el globo, el ✓, sin montos, el To Do sin conectar, con error y con datos viejos, y que Hoy ya no tenga la tarjeta Pendientes. |
| `local/probar-plata.js` | La lógica de plata: señas, precio del curso, montos raros, comprobantes repetidos, columna de verificación, y los totales de arriba ("Falta cobrar", lugares libres, pendientes), que suman solo lo que viene. |
| `local/probar-xss.js` | Datos hostiles del Tally público: el escape al incrustar, y que al pintarlos no quede ninguna etiqueta ni ningún manejador vivo — incluidos los enlaces de contacto, que es donde el dato entra dentro de un `href`, la gente de adentro de cada tarjeta de Cupos y las gift cards. |
| `local/probar-privacidad.js` | Cruza los nombres, mails y celulares reales del fixture contra todo lo que está en el repo (que es público) y contra la página publicada en `gh-pages`. |
| `local/probar-arranque.js` | Qué ve Leo cuando algo falla al abrir la app, en la puerta del PIN y al tocar Actualizar: que un error del servidor no borre el PIN ni se disfrace de "Sin conexión", que el PIN rechazado borre todo, el límite de espera, el cartel de datos viejos y el aviso de versiones distintas en las cinco solapas. Y el flujo del ✓ de Tareas con relojes a mano: que no se mande nada hasta los 6 segundos, que Deshacer antes no mande nada, que Deshacer con el pedido en camino mande «reabrir» y que, si falla, el renglón vuelva. |
| `local/probar-publicacion.js` | Que `web/index.html` sea exactamente lo que sale de `Index.html`, que la URL del servidor esté escrita en un solo lugar, que `desplegar.sh` publique la página después del servidor, y `local/publicar-pagina.sh` de punta a punta contra un `gh-pages` de mentira (sin red), incluido que no publique si `verificar.sh` no pasa. |
| `local/probar-documentacion.js` | Que este documento no vuelva a decir cosas que dejaron de ser ciertas: la receta de Netlify, la copia "que funciona igual", el PIN "nunca en claro", cuántas suites hay. |

Cada suite imprime al final cuántos casos pasan; ese es el número de verdad, por eso la tabla
no lo repite.

## Buscar gente

El buscador de la solapa **Gente** ignora los acentos y la ñ: "ursula" encuentra a
*Úrsula*, "tomas" a *Tomás*, "nunez" a *Núñez*. Las palabras van en cualquier orden
("mendez ursula" encuentra a *Úrsula Méndez*).

Si lo que escribís son números, busca por celular en cualquier formato: `098765110`,
`098 765 110`, `+598 98 765 110` o solo los últimos dígitos. Sirve para pegar directo lo
que copiaste de WhatsApp.

## La plata no se ve en la portada

Un recordatorio escrito con monto («debe la 3 ($4.800)») sale en Tareas sin el
monto (17/11, y desde el 2/12 en Tareas y no en la portada); el monto se ve en Alertas, al abrirlo.

Lo primero que aparece al abrir la app es **Hoy**: la agenda del día, pendientes, avisos, próximas fechas y cómo vienen las inscripciones.
Ningún monto: ni ahí, ni en las tarjetas de cada edición de Cupos. La tira de arriba con
anotados, lugares libres y pagos pendientes se sacó el 14/11 (Leo: «no sé si tiene sentido»:
sumaba cursos y talleres juntos); los lugares libres se ven por fecha en Inicio. La app se abre en el local y
en la calle, con gente al lado.

Lo cobrado vive entero en la solapa **Plata**, a un toque: el total, lo que falta cobrar,
el desglose por edición, quién debe y las gift cards.

El botón **"Copiar la lista de anotados"** copia **solo los nombres**, con el título y el
cupo. Esa lista se pega en el grupo o se le manda a la cocina: antes copiaba también el
estado de pago (*"Mengano — Debe $ 9.200"*), o sea que contaba quién debe y cuánto.

Hay una prueba que lo garantiza (`local/probar-vistas.js`): si algún día un monto vuelve a
la portada, la verificación falla. Comprobado devolviéndolo a propósito.

## Qué cambió desde la última vez

Al abrirla, si se anotó alguien desde la última vez que la abriste, aparece arriba:
*"Se anotaron 2 personas desde hace 6 h — Fulana, Mengano"*. Si no cambió nada, no aparece
nada. Sin montos, como todo lo de la portada.

Si en el teléfono no hay nada guardado con qué comparar (la primera vez, después de
**Salir** o después de 3 días sin abrirla), usa la fecha de inscripción de la planilla
(columna J): *"Se anotaron 3 personas en los últimos 7 días (según la planilla)"*. Las
ventas de Tikzet dicen *(ver Tikzet)* en esa columna y no tienen fecha: el aviso dice
cuántas quedaron afuera (Tikzet va como ejemplo, no como la causa), para que la lista no
parezca completa. La fecha se lee a mano como día/mes (`new Date("4/09/2026")` da 9 de
abril), y también con el año primero (*2026-08-14 10:22:33*, como vienen algunas filas de
agosto). Cada persona en la tarjeta de Cupos
muestra además *"se anotó el 16/09"* cuando la planilla lo dice.

La comparación es **por mail** (o por nombre si no hay mail), nunca por número de fila:
insertar una fila en la planilla correría todas las demás y la app diría que se anotaron
doce personas de golpe.

## Lo que queda guardado en el teléfono

La app guarda el último estado en el navegador del celular para poder abrirla sin señal.
**Eso incluye nombres, mails y celulares, en texto plano.** El PIN también queda guardado,
sin cifrar, para no pedirlo cada vez: la app se abre sola, con o sin señal, y quien tenga el
teléfono desbloqueado ve todo sin escribir ningún PIN. El PIN es la puerta de la app desde
otro teléfono, no cifra lo guardado. Lo que protege acá es el bloqueo del teléfono, el
vencimiento de 3 días y el botón **Salir** (usalo si prestás el teléfono).

Por eso:
- Llega **solo lo que la pantalla muestra**. El comprobante de cada pago (números de
  operación o de cuenta, "mismo pago que…"), si está verificado, el texto de la columna de
  fecha y el monto tal como se escribió se quedan en el servidor, que los usa para sus
  cuentas y sus alertas. De la fecha llega solo el día, ya entendido (`anotadoEl`,
  *"16/09/2026"*), porque la pantalla lo muestra. Tampoco llegan el mail de las gift cards ni el de quién las usó, ni el mail
  y el monto de la gente que no ocupa cupo. El recorte lo hace `paraElTelefono()` en
  `Codigo.gs`, a la salida de `doGet`.
- Vence a los **3 días**. Además de por privacidad, porque mostrar la plata de la semana
  pasada como si fuera de hoy es peor que no mostrar nada.
- Hay un botón **Salir** arriba a la derecha, que borra el PIN y los datos del teléfono.
- Si el servidor rechaza el PIN guardado (porque se cambió, por ejemplo al perder el
  teléfono), la app borra el PIN **y** los datos. Antes borraba solo el PIN, y lo guardado
  quedaba para siempre: sin PIN guardado la app nunca lo volvía a leer, así que ni vencía.

## Lo que encontró la revisión (y ya está arreglado)

Cuatro cosas que no se veían leyendo el código y aparecieron al probarlo:

1. **XSS explotable desde el formulario de Tally.** Los nombres los escribe cualquiera en
   un form público. `JSON.stringify` no escapa `</script>`, así que un nombre como
   `</script><script>…` cerraba el bloque y ejecutaba código arbitrario en la sesión de
   Google de quien abriera la app. Verificado con una carga real: se ejecutaba y la app
   ni cargaba. Se arregló escapando `<` (y U+2028/2029) en `paraIncrustarEnScript()`.
2. **Doble conteo.** Si dos filas del Panel usaban la misma regla, la misma persona
   contaba en las dos ediciones e inflaba el recaudado en silencio. Ahora cada fila entra
   en una sola edición y sale una alerta alta diciendo cuáles se pisan.
3. **`"ya esta pago"` se daba por pagado.** Un texto sin monto no prueba nada; ahora va
   a "Revisar" en vez de esconder plata que puede faltar.
4. **La app se podía embeber en un iframe ajeno** (`XFrameOptionsMode.ALLOWALL`, que no
   hacía falta). Se sacó.

También se endureció `leerPlanilla()`: en vez de adivinar las pestañas por el prefijo
"Inscriptos", lee además las que nombren las fórmulas del Panel, así una edición que
apunte a otra pestaña no produce un descuadre falso.

### Segunda vuelta (10/9/2026)

5. **De 12 formas plausibles de escribir la fórmula del Panel, la app entendía 6.** Cada
   edición nueva es una fórmula copiada; con la pestaña sin comillas, con `$K:$K`, con
   `K2:K500` o con `COUNTIFS` usando `B5`, la edición aparecía **sin gente**. Ahora se
   parsean los argumentos de verdad, y cuando no se puede, la alerta dice por qué.
6. **El descubrimiento de pestañas tenía su propio regex** y también exigía comillas:
   armaba reglas apuntando a pestañas que no había leído.
7. **La lista de espera ligaba `"taller"` a secas a una edición cualquiera** — la última
   que coincidiera — y la alerta nombraba la equivocada. Ahora liga solo si no hay dudas.
8. **Las gift cards leían `"Fecha de compra"` como el nombre de quien regala**, y daban
   por no usada una que dice `"Canjeada el 12/8"`.
9. **La caché del teléfono no vencía nunca y no había forma de borrarla.** Ver arriba.
10. **Tres celulares y el nombre de una clienta reales habían quedado en comentarios del
    código**, en un repo público. Reemplazados por ejemplos inventados y sacados de toda
    la historia del repo.

⚠️ `local/fixture.json`, `local/estado.json`, `local/preview.html` y `local/preview-xss.html`
tienen datos personales reales (nombres, mails, celulares). No subirlos a ningún lado —
están en `.gitignore`.

### Tercera vuelta (10/9/2026)

11. **El precio del curso estaba escrito a mano y nada avisaba si quedaba viejo.** El día
    que cambie, los saldos se calcularían contra el precio anterior en silencio. Ahora la
    app mira lo que está pagando la gente y avisa si dejó de coincidir. No adivina el
    precio nuevo ni lo usa para calcular.
12. **La columna "pago verificado" se leía y no se usaba.** Está vacía en las 102 filas,
    pero el día que se use, un "no" ahí tiene que pesar. Ahora pasa a Revisar y sale una
    alerta con la plata en duda.
13. **Los nombres de pestaña se comparaban exactos.** Si un día fuera "Lista de Espera" o
    "Gift cards", esas vistas quedaban vacías **para siempre y sin ninguna alerta**.
14. **La caché del teléfono y el botón Salir**, verificados en el navegador contra la
    planilla real. Ahí apareció que quedaban 8px entre "Actualizar" y "Salir": en un
    celular se tocaba uno por el otro.

### Cuarta vuelta (10/9/2026) — revisar las pruebas, no el código

15. **La suite "datos hostiles" no probaba nada.** Generaba una página envenenada con tres
    cargas de XSS y **nunca miraba si el veneno se ejecutaba**; el único control real estaba
    dentro de un `if` que hoy nunca se cumple. Se podía sacar el escape del XSS —el bug más
    grave que tuvo este proyecto— y la verificación seguía diciendo "TODO VERIFICADO".
    Descubierto rompiendo el código a propósito, no leyéndolo.
16. **Los enlaces de contacto no se pintaban en ninguna prueba.** `contacto()` solo se
    dibuja al tocar a la persona, y es el ÚNICO lugar donde un dato entra dentro de un
    atributo (`href="mailto:..."`), que es justo donde importa escapar las comillas.
17. **`local/inyeccion.js` no lo corría nadie.** Después lo usó la suite de XSS para
    comprobar que lo que `doGet` incrustaba pasara por el camino escapado. Se borró el
    23/9/2026: desde ese día el servidor no sirve ninguna página y no incrusta nada.
18. **`verificar.sh` decía "TODO VERIFICADO" con pruebas en rojo** (faltaba `pipefail`).

Cada mutación de la lista `MUTACIONES` de `local/probar-las-pruebas.js` tiene que detectarse;
cuántas son y cuántas se detectan lo dice el script al terminar, no este documento.

⚠️ **Nunca copiar un dato de la planilla a un comentario o a una prueba.** El repo es
público. Para los ejemplos van números y nombres inventados con la misma forma. Las
pruebas tampoco imprimen nombres por pantalla: esa salida se pega en cualquier lado.

## Pagos por confirmar en el banco

Salen en rojo en la portada, sin montos («Fulana: hay un pago sin verificar»; el monto, al tocar):
- **Inscriptos**: «pago verificado» (columna I) que empieza con «no», «pendiente», «sin verificar»,
  «falta verificar»… Una compra de Tikzet pendiente de aprobación se carga con «Pendiente de
  aprobación» ahí.
- **Grupos** (26/10, pedido de Inscripciones): el Comprobante (columna R de «Eventos y empresas»)
  dice «sin verificar», «falta verificar», «no verificado» o «pendiente de aprobación», y el grupo
  no está cancelado, descartado ni cobrado. El comprobante no viaja al teléfono: solo la marca.

## Formulario del curso (9/11, pedido de «ordenar sheet»)

- «sin verificar — posible duplicado de la fila N» en «pago verificado» sale como «Fulana: posible
  pago duplicado, sin verificar», distinto de un pago sin verificar común.
- Un pago sin verificar sale **una sola vez** (el aviso rojo), no también como «falta que pague»
  con todo el texto de la columna (14/11).
- En Plata, «Falta que paguen», dice corto «Pago sin verificar en el banco» (antes, la nota
  entera de la columna). La nota completa queda en el detalle del aviso, en Alertas.
- En la lista de espera, una fila cuyo «Espera para» empieza con «RESUELTO» o dice «no queda en
  espera» ya no cuenta como que espera (14/11).
- «EN ESPERA: …» en la Edición (pagó otra fecha y entra solo si queda lugar, 14/11) no ocupa
  cupo y no avisa que no entra en ninguna edición. Lo mismo «Baja …» (17/11: una baja con
  devolución del pan del 1/12 salía como fila suelta).
- «Código GC-… (cubre una parte)» en el medio de pago: lo que cubre la gift card va a la cuenta del
  curso aunque sea menos que una seña, y queda debiendo el resto (antes: «Monto demasiado chico»).
- Una fila con «PRUEBA» en la Edición no aparece entre los que no ocupan cupo ni da el aviso de
  que no entra en ninguna edición. Una con «(posible duplicado)» sale como «Fulana: posible
  inscripción duplicada, no cuenta en el cupo».

## Bajas con cuotas

Quien tiene «Baja …» en la Edición de inscriptos y cuotas en «Pagos en cuotas» no sale como «no la
encuentro anotada» (9/11: era falso). Si le quedan cuotas en Pendiente, sale «se dio de baja y le
quedan cuotas pendientes»; pasándolas a Anulada deja de aparecer.

## Sobrecupo

Avisa cuando una edición tiene más anotados que cupo (y «queda 1 lugar» cuando está casi llena),
**solo hasta el día en que empieza**
(ese día incluido). Una vez que empezó ya no hay nada que hacer: Leo, 24/10, sobre el curso de
octubre en marcha con uno de más, «el cartel rojo no tiene sentido». La tarjeta sigue diciendo
«15 de 14».

## Regalos

Leo no encontró las gift cards dos veces (24/10 y 22/12): estaban abajo en Cupos y al final de
Plata, y ninguna solapa decía «Regalos». Desde el 22/12 tienen la suya. Cada renglón dice para
quién es, qué taller, quién lo compró, el código (GC-…) y el día de compra, sin montos: los
importes siguen en Plata. En ámbar, «falta enviar la tarjeta» si la columna «Tarjeta enviada»
de ese regalo está vacía. Si «Usada por» empieza con «CRÉDITO PARA FEBRERO», no va con los
usados sino en «Le queda crédito para febrero». Al teléfono llega solo el mes, no el motivo ni
el mail. En Cupos queda un botón que lleva a la solapa, y en Inicio no van (14/11). Una gift
card con Estado «Anulada», «Cancelada», «Devuelta» o «Reembolsada» no se muestra ni se cuenta.

## Revisar lo que ve Leo

Desde el 25/12 `local/revisar-app.js` mira además lo que hasta ese día encontraba Leo en el
celular: qué está en rojo (para confirmar si ya se resolvió), mails o historiales pegados en un
aviso, importes fuera de Plata y cómo salieron las pruebas largas de la noche. Lo corre la rutina
«Check inscripciones» a las 10 y a las 18, y también `desplegar.sh` al final.

`node local/revisar-app.js` pide a la app real lo que hoy le muestra a Leo y lista lo que se ve
raro, con la fila de la Master y el arreglo: restricciones con texto de trámite, recordatorios
Pendiente que son seguimiento de un chat o un trámite de una sesión, como «verificar su celular» (van Delegado), avisos que nombran Tally, textos largos
debajo de cada persona, Estados de grupos que no se entienden y actividades sin fecha legible.
Desde el 22/10 cuenta como seguimiento todo recordatorio que nombra el chat («(IG)», «(WA, tapeo)»),
pregunta «¿compró…?» o «¿es la misma…?», dice «esperar respuesta», «eligió», «dice que pagó» o
«audios sin escuchar», salvo que sea una deuda («cuota», «debe», «viene a pagar»). También marca un
nombre con una nota adentro («Fulano (invitado de Leo; faltan…)»). Sus casos están en
`local/casos-limite.js`, sección 14.

Dos textos de la app, 22/10: la hora de un recordatorio o una visita lleva «a las» solo si es una
hora («19:00», «9»); si está escrita («después de las 9») va después de una coma. Un inscripto con
monto 0 que dice «invitado», «cortesía» o «sin cargo» en el nombre, el comprobante o el medio de
pago queda «Cubierto» con la nota «Invitado, sin cargo»; si dice «a favor» («(taller a favor)»:
pagó antes algo que no se hizo y lo usa acá, 24/10), queda «Cubierto» con «Usa un pago a favor».
Un 0 solo sigue yendo a revisar.
Lo corre la rutina «Check inscripciones» (paso 4c, 10 y 18 h), que arregla la planilla en el
momento, y también `desplegar.sh` al final. Leo, 19/10/2026: «¿por qué no queda bien
automatizado todo?».

## Plata: qué entró y qué falta confirmar (26/12)

Arriba de «Por edición» van dos bloques. Los arma `movimientosDePlata` en el servidor.

- **Falta que digas «entró»**: lo que tiene «sin verificar» o «Pendiente de aprobación» en «pago
  verificado», una transferencia de los últimos 7 días con esa columna vacía, un regalo
  «Pendiente» y la seña de un grupo marcada sin verificar.
- **Quien se anotó con tarjeta y no pagó** (26/12) no va ahí ni suma a lo cobrado: sale en «Falta que
  paguen» como «Se anotó con tarjeta, falta que pague». Es la fila con Mercado Pago, «sin verificar» y
  sin comprobante, porque el formulario carga el monto antes del pago. Al poner el comprobante o
  «Verificado» vuelve a contar. Lo decide `anotadoSinPagar`.
- **Una gift card que regaló Clorofila** (28/12) no es una venta: no suma a lo cobrado, ni a las
  vendidas, ni a «entró». Sigue «sin usar» en Regalos y en Plata. Se reconoce porque «Comprada por»
  empieza con «Clorofila», así que hay que cargarla así. Lo decide `laRegaloClorofila`.
- **Entró en los últimos 7 días**: inscripciones, cuotas y regalos, con el día que tiene la
  planilla. Un regalo usado y la cuota 1 no se repiten. Las señas y los saldos de grupos no están:
  la planilla no guarda qué día entraron, y la pantalla lo dice.
- Lo que está en cero va plegado al final.

En Cupos, «Tapeo: quedan N para vender · N pagos sin fecha» cuenta los regalos libres y los créditos. Es la
regla de `cupo_tapeo` en `vigilar_canje.py` (check-mecanico): si cambia una, cambia la otra.

`local/ejemplo-plata.js` es una planilla inventada, para las pruebas y para capturas sin datos de nadie.
