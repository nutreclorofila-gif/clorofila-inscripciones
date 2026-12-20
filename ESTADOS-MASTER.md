# Estados que reconoce la app en la planilla Master

Sirve para que quien carga la planilla use solo los valores de texto que la app «Clorofila Hoy» sabe leer en cada columna de estado.

**Cómo se compara.** La app mira el comienzo del texto y no distingue mayúsculas (ni tildes, salvo donde se aclara). Por eso se puede agregar detalle después del valor: fecha, motivo, nombre. «Cancelado 19/12 (se hace en marzo)» se lee como «Cancelado». El valor tiene que ir al principio de la celda. Las pocas columnas donde la app busca la palabra en cualquier parte del texto lo dicen en su sección.

Fuente: `apps-script/Codigo.gs` y `avisos/Avisos.gs`. Los avisos por mail leen las mismas pestañas y columnas de «Pagos en persona» y «Recordatorios».

---

## Reglas rápidas (las columnas que pidió Inscripciones, 20/12)

Se compara el comienzo del texto, sin distinguir mayúsculas. Después del valor podés agregar fecha o motivo.

**«Inscriptos …», columna I «pago verificado»**
- Vacía, o empieza con «Verificado»: el pago se da por bueno y no sale ningún aviso. Ej.: «Verificado (Leo 19/12: «entró»)». Es lo que se escribe cuando Leo dice «entró».
- «Pendiente de aprobación» (lo escribe el Check): el pago queda en duda (chip «Revisar», sigue sumando al cobrado) y sale el aviso rojo «falta aprobar su inscripción en Tikzet». Se va cuando se cambia por «Verificado».
- «Rechazada en Tikzet» (lo escribe el Check): igual, en duda, con el aviso rojo «su inscripción figura rechazada — revisar». Si la persona no sigue, marcá «Baja …» en la Edición (K).
- Empieza con «Sin verificar», «Pendiente», «No verificado», «Falta verificar», «Dudoso», «Revisar» o «Rechazado» (en realidad, cualquier cosa que empiece con «No»): el pago queda en duda y sale el aviso rojo «falta confirmar su pago en el banco». Si además dice «duplicado» en cualquier parte, el aviso es de posible pago duplicado.
- Empieza con «Completo», «Saldado» o «Dado por completo» (solo curso): se da por saldada aunque haya pagado menos.
- Empieza con «Incobrable» (solo curso): lo que falta sale de las cuentas. Ej.: «Incobrable (no sigue, 17/12)».
- No uses: «No se reclama» (empieza con «No» y se lee como pago en duda) ni «OK», «Sí» o «Transferencia» (no hacen daño, pero tampoco dicen nada: usá «Verificado»).
- La columna J de estas pestañas es «fecha inscripción»: no tiene estados, es libre (la app la usa como fecha, dd/mm/aaaa).
- Desplegables: no van (Inscripciones, 20/12). La validación de Sheets compara el texto entero y acá siempre se agrega detalle después del valor.

**«Pagos en cuotas», columna I «Estado»**
- Empieza con «Pagada» (o «Pagado»): la cuota se cobró.
- Empieza con «Pendiente»: la cuota está por cobrar.
- «Anulada»: no cuenta ni como pagada ni como pendiente.

**«Pagos en cuotas», columna J «Observaciones»** (de acá sale el vencimiento)
- Contiene «Vence el 15/04/2027» (o «Vence 15/04/2027»): vence ese día.
- Contiene «Vence en abril 2027» o «Vence en abril / mayo 2027»: vence el 1.º del (primer) mes.
- Una cuota Pendiente sin ninguna de esas dos formas se cuenta como ya vencida. El resto del texto es libre.

**«Gift Cards», columna H «Estado»**
- «Pendiente»: entró la compra y el pago no se confirmó.
- «Sin usar» (o «Libre»): pagada y por usar.
- «Canjeada» (o «Usada»): ya se usó.
- «Anulada» (o «Cancelada», «Devuelta»): no cuenta.

**«Gift Cards», columnas I «Usada por» y J «Fecha de uso»**
- Texto libre: el nombre como figura en Inscriptos, y la fecha dd/mm/aaaa.
- Si cualquiera de las dos tiene algo escrito, la app da la tarjeta por canjeada aunque el Estado diga otra cosa. Dejalas vacías mientras no se use.

---

## Pestaña «Panel», columna F «Estado» (una fila por edición)

| Escribí | Qué hace la app |
|---|---|
| Abierto | La edición está abierta: aparece entre lo que viene. También lee «Abierta». |
| Cerrado | La edición está cerrada. Si además no tiene a nadie anotado, deja de figurar como vigente. También lee «Cerrada». |
| Cancelado 19/12 (motivo) | La edición no se hace: no figura como vigente ni suma al cupo, aunque tenga gente anotada. También lee «Anulado». |

---

## Pestañas de inscriptos, columna I «pago verificado»

Vacío significa «sin opinión»: no cambia nada.

| Escribí | Qué hace la app |
|---|---|
| Completo | Solo en el curso: da a la persona por saldada aunque haya pagado menos y deja de reclamarle lo que falta. También lee «Saldado» y «Dado por completo». |
| Incobrable (motivo) | Solo en el curso: lo que falta cobrar sale de las cuentas. Lo que ya pagó sigue sumando al cobrado. |
| Sin verificar | El pago no se da por bueno: sigue sumando al cobrado, pero aparece con el estado «Revisar» y sale un aviso con la plata en duda. También lo leen como «sin verificar»: No verificado, Falta verificar, Pendiente, Dudoso, Revisar, Rechazado, No, Falso. |
| Sin verificar: posible duplicado | Igual que «Sin verificar», y la nota dice «Posible pago duplicado». La palabra «duplicado» la busca en cualquier parte del texto, pero el texto tiene que empezar con uno de los valores de «Sin verificar». |

Aclaraciones:

- No uses «No se reclama»: la app también lo lee como «No…» (pago sin verificar) y lo marca «Revisar». Para dar a alguien por saldado, «Completo».
- Un recordatorio de «aprobar en Tikzet» se da por aprobado cuando ninguna fila de esa persona tiene la palabra «pendiente» o «sin verific» en esta columna (acá sí la busca en cualquier parte del texto).

---

## Pestañas de inscriptos, columna K «Edición» (marcas intencionales)

La edición de una fila que no coincide con ninguna del Panel genera un aviso, salvo que empiece con uno de estos valores o lleve la marca indicada.

| Escribí | Qué hace la app |
|---|---|
| Reubicado | Fila intencional: no da el aviso de «no entra en ninguna edición del Panel». |
| Lista de espera | Ídem. |
| En espera | Ídem (pagó otra fecha y entra si queda lugar; no ocupa cupo). |
| Baja | Ídem (se fue, con o sin devolución). |
| Cancelado | Ídem. |
| Anulado | Ídem. |
| Gift card | Ídem. |
| No asiste | Ídem (pagó y avisó que no viene). |
| PASADA a Marzo 2027 f14 (fecha) | Ídem (la persona se pasó a otro grupo; la fila vieja queda como rastro). |
| CRÉDITO PARA FEBRERO (motivo) | Ídem (no vino y usa la entrada en otra fecha). |
| NO VINO (motivo) | Ídem (no vino, con o sin pago). |
| No inscripta (o No inscripto) | Marca de alguien que no se inscribió. La palabra se busca en cualquier parte de la Edición o del horario, no solo al comienzo. No da aviso ni va a «fuera de cupo». |
| PRUEBA | Fila de prueba. Se busca en cualquier parte de la Edición, en mayúsculas. No da aviso ni va a «fuera de cupo». |
| (posible duplicado) | Lo escribe el formulario del curso. Da el aviso «posible inscripción duplicada, no cuenta en el cupo». |

---

## Pestaña «Pagos en persona», columna G «Estado»

| Escribí | Qué hace la app |
|---|---|
| Pendiente | Visita por venir: aparece en la portada y en los mails de aviso. También lee «Confirmado», y una celda vacía cuenta como Pendiente. |
| Pagó | Ya pagó. Si no figura en la pestaña de inscriptos y no tiene «Sí» en Tally, sale el aviso «pagó en persona y falta anotarla». También lee «Pagado» (todo lo que empieza con «Pag»). |
| No vino | No pagó ni vino: sale de lo pendiente y no da aviso. También lee: No viene, No va, Sin pago, No pagó, No inscripta. |
| Cancelado | La visita se cayó: sale de lo pendiente y no da aviso. También lee «Anulado». |

Columna H «Tally»:

| Escribí | Qué hace la app |
|---|---|
| Sí | Cuenta como ya anotada: apaga el aviso «pagó en persona y falta anotarla». |

---

## Pestaña «Recordatorios», columna E «Estado»

| Escribí | Qué hace la app |
|---|---|
| Pendiente | Aparece en Tareas y en los avisos. Una celda vacía cuenta como Pendiente. |
| Hecho | Cerrado: sale de lo pendiente. Es el único valor que escribe la app (junto con Pendiente, al deshacer). |
| Delegado | Lo lleva otra sesión: no cuenta como pendiente y no viaja al teléfono. |
| Cancelado 19/12 (motivo) | Cerrado: sale de lo pendiente. También lee «Anulado». |
| Cerrado: Incobrable (detalle) | Cerrado: sale de lo pendiente. Vale cualquier texto que empiece con «Cerrad». |

Si un recordatorio está en Cancelado o Delegado, la app no lo pisa al tocar Hecho.

En esta pestaña no uses «Confirmado» ni «Pagó»: la app no los reconoce.

---

## Pestaña «Eventos y empresas», columna S «Estado»

| Escribí | Qué hace la app |
|---|---|
| Consulta | Primer contacto. Una celda vacía cuenta como Consulta. |
| Propuesta | Ya se mandó la propuesta. |
| Confirmado | El grupo confirmó. |
| Realizado | El evento ya se hizo. Si tiene total cargado y saldo en cero, la app lo pasa a Cobrado sola. |
| Cobrado | Hecho y pagado del todo. |
| Cancelado 19/12 (motivo) | El grupo se cayó. También lee «Anulado», «No va» y «Perdido». |
| Descartado | Lo descartó Clorofila (no le sirve). Distinto de un grupo que se cayó. |
| Auspicio | Compromiso hecho, sin fecha ni cobro. |
| Contactada | Alianza en conversación, sin cobro. |

Columna R «Comprobante»:

| Escribí | Qué hace la app |
|---|---|
| Sin verificar | La seña no se vio todavía en el banco: sale un aviso rojo, salvo que el Estado sea Cancelado, Descartado o Cobrado. Se busca en cualquier parte del texto. También lee: Falta verificar, No verificado, Pendiente de verificar, Pendiente de aprobar. Se saca la marca cuando la seña se ve en el banco. |

---

## Pestaña «Lista de espera» (columna donde se escribe qué quiere: «Espera para», «Edición», «Quiere», «Taller»…)

| Escribí | Qué hace la app |
|---|---|
| Resuelto 29/10: anotado en el 20/11 | La persona ya no espera: sale de la lista y de Cupos. Tiene que estar al comienzo del texto. |
| (…) no queda en espera | Ídem. Esta frase se busca en cualquier parte del texto. |
| PRUEBA | Fila de prueba: no cuenta como alguien esperando. Se busca como palabra, en mayúsculas, en el nombre o en lo que quiere. |

---

## Pestaña «Pagos en cuotas»

Columna «Estado»:

| Escribí | Qué hace la app |
|---|---|
| Pagada | La cuota se cobró: suma a lo cobrado de la alumna. También lee «Pagado». |
| Pendiente | La cuota está por cobrar: entra en lo que le falta y en «próxima cuota». |
| Anulada | La cuota no se cobra: no cuenta como pagada ni como pendiente, y deja de aparecer. (La app no tiene una regla escrita para «Anulada»: simplemente no la cuenta en ninguna de las dos.) |

Columna «Observaciones» (la fecha de vencimiento se saca de acá):

| Escribí | Qué hace la app |
|---|---|
| Vence el 29/09/2026 | Fecha exacta de vencimiento (dd/mm/aaaa). También sirve «Vence 29/09/2026». |
| Vence en abril 2027 | Vence el 1.º de ese mes. También sirve «Vence en abril de 2027». |
| Vence en abril/mayo 2027 | Toma el primer mes (1.º de abril de 2027). |

Si una cuota Pendiente no tiene una fecha que la app pueda leer, se cuenta como ya vencida.

---

## Pestaña «Gift Cards», columna «Estado» (también se llama «Situación», «Usada» o «Canjeada»)

| Escribí | Qué hace la app |
|---|---|
| Pendiente | Entró la compra y el pago no se confirmó: no cuenta como plata cobrada ni como lugar futuro. |
| Libre | Pago confirmado y todavía sin usar: cuenta como plata cobrada y lugar por venir. «Libre» no tiene una regla propia: queda así porque no es ninguno de los otros valores. También lee: Sin usar, Sin canjear, No usada, No, Vigente, Activa, Disponible. |
| Canjeada el 12/8 | Ya se usó: sale de la plata que todavía hay que cubrir. También lee: Usada, Entregada, Sí, X. Ojo: «Cobrada» también cuenta como canjeada. Estos se buscan en cualquier parte del texto, pero los negativos de la fila anterior se miran primero (por eso «Sin usar» no se lee como usada). |
| Anulada | No es plata cobrada ni un lugar futuro. También lee: Cancelada, Devuelta, Reembolsada. |

Aclaración: si «Usada por» o «Fecha de uso» tienen algo escrito, la app la da por canjeada aunque el Estado diga otra cosa.

---

## Lo que no está en la lista

La app compara contra los valores de arriba y nada más. Un valor desconocido no cuenta como pendiente. Qué pasa depende de la columna:

- **Panel (F), Pagos en persona (G) y Recordatorios (E):** el valor desconocido aparece como aviso ámbar «Revisar: el Estado de …», que dice de quién y qué dice, y no se cuenta como pendiente. En el Panel la edición queda como cerrada. Ejemplos: «Agendado» en Recordatorios, o «Hecho» en Pagos en persona (ahí se usa Pagó, No vino o Cancelado).
- **Pago verificado (I):** un valor desconocido no tiene ningún efecto. No da aviso.
- **Eventos y empresas (S):** un valor desconocido queda como «otro»: no da aviso y no se cuenta en ninguno de los estados de arriba.
- **Pagos en cuotas (Estado):** un valor desconocido no cuenta ni como pagada ni como pendiente, sin aviso.
- **Gift Cards (Estado):** un valor desconocido se lee como cobrada y sin usar, sin aviso. Conviene usar solo los valores de la lista.

Ante la duda, usá exactamente el primer valor de cada tabla.
