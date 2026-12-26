// Revisa lo que la app le muestra HOY a Leo, con los datos reales, y lista lo
// que se ve raro: textos que no corresponden donde aparecen. Para cada cosa dice
// en qué fila de la Master está y qué hay que cambiar.
//
// Leo, 19/10/2026: «¿por qué no queda bien automatizado todo?» / «encontrá una
// solución». La app lee la planilla sola, pero la planilla la escriben a mano
// varios chats, y cada forma nueva de escribir algo salía rara en el celular
// hasta que Leo la veía. Esto lo corre la rutina «Check inscripciones» (10 y 18 h),
// que arregla la planilla antes de que Leo lo vea.
//
//   node local/revisar-app.js          → lista (sale con 1 si encontró algo)
//   node local/revisar-app.js --json   → lo mismo en JSON
//
// No imprime el PIN, ni mails, ni celulares.
const fs = require('fs'), path = require('path');


// Lo que delata que un texto no es una restricción sino una nota de trámite.
const TRAMITE = /tally|pag[oóa]|comprobante|inscrip|transfer|\$|mercado ?pago|whatsapp|mail|cuota|se le (?:dijo|escribi)|leo \d|\d{1,2}\/\d{1,2}/i;
// Un recordatorio Pendiente que es seguimiento de una conversación (va Delegado).
// 22/10: pasaban «¿compró…?», «¿es la misma…?», «esperar respuesta», «eligió el
// viernes», «audios sin escuchar» y los que nombran el chat («(IG)», «(WA, tapeo)»).
const SEGUIMIENTO = new RegExp([
  /¿\s*(?:eligi|contest|respond|se hace|le lleg|confirm[oó]|vuelve|vino|compr[oó]|es (?:la|el) mism)/.source,
  /sin respuesta|no contest|no respondi|esperar (?:la )?respuesta|\beligi[oó]\b|audios? sin escuchar|dice que pag/.source,
  /\((?:WA|IG|WhatsApp|Instagram)\b/.source
].join('|'), 'i');
// Una nota de trámite metida en el nombre.
const NOTA_EN_EL_NOMBRE = /;|\([^)]*\b(?:falta|faltan|cargar|pendiente|mail|celular|pag[oóa]|confirm|verificar)[^)]*\)/i;
// Lo que sí es de Leo aunque nombre el chat: alguien que debe o viene a pagar.
const DEUDA = /cuota|\bdeben?\b|falta pagar|viene a pagar|a cobrar|cobrarle/i;
// Un trámite que hace una sesión, no Leo (20/10: «Melania…: verificar su celular»).
const TRAMITE_DE_SESION = /:\s*(?:verificar|confirmar|conseguir|pedir(?:le)?|corregir|cargar|actualizar|revisar)\s+(?:(?:su|el|la|los|las)\s+)?(?:celular|mail|correo|nombre|n[uú]mero|dato|fila|comprobante)/i;

const tapar = (t) => String(t || '')
  .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '<mail>')
  .replace(/\d(?:[\d .-]*\d){7,}/g, '<número>');

function revisar(est) {
  const hallazgos = [];
  const add = (que, donde, arreglo) => hallazgos.push({ que: tapar(que), donde, arreglo });

  // 1) Restricciones: tienen que ser cortas y hablar de comida.
  (est.ediciones || []).filter((e) => e.vigente).forEach((e) => {
    (e.restricciones || []).forEach((r) => {
      const p = (e.personas || []).find((x) => x.nombre === r.nombre) || {};
      const donde = p.hoja ? `«${p.hoja}» fila ${p.fila} (${r.nombre})` : `${e.edicion} (${r.nombre})`;
      if (r.texto.length > 90 || TRAMITE.test(r.texto)) {
        add(`Restricción con texto de trámite en «${e.subtitulo || e.edicion}»: «${r.texto.slice(0, 120)}»`, donde,
          'Si la persona no tiene restricción, en la columna Alergias poné «No». Si la nota de la L no es una restricción, ' +
          'que no diga «alergia/restricción/intolerancia/celíaca» al principio ni lleve «Restricción:».');
      }
    });
  });

  // 2) Recordatorios Pendiente que son seguimiento de un chat (Leo, 15/10: van Delegado).
  (est.alertas || []).filter((a) => a.tipo === 'recordatorio').forEach((a) => {
    if ((SEGUIMIENTO.test(a.texto) || TRAMITE_DE_SESION.test(a.texto)) && !DEUDA.test(a.texto)) {
      // La fila es la del final («En la pestaña "Recordatorios", fila N.»): el
      // Detalle que escribió la sesión puede nombrar otra antes (22/10: «Noviembre fila 3»).
      const fila = (/Recordatorios", fila (\d+)\.?\s*$/.exec(a.detalle || '') || [])[1];
      add(`Recordatorio Pendiente que es seguimiento de un chat o un trámite: «${a.texto.slice(0, 120)}»`,
        'pestaña «Recordatorios»' + (fila ? ' fila ' + fila : ' (buscar por el Qué)'),
        'Estado «Delegado» y «Lo hace: Seguimiento» al principio del Detalle. En la app quedan solo visitas, deudas y decisiones de Leo.');
    }
  });

  // 3) Avisos que todavía hablan de Tally (Leo, 18/10: ya no se usa).
  (est.alertas || []).forEach((a) => {
    if (/tally/i.test(a.texto)) add(`Aviso que nombra Tally: «${a.texto.slice(0, 120)}»`, 'texto que arma la app o la planilla',
      'Si sale de un recordatorio, reescribirlo sin Tally; si lo arma la app, avisar a la sesión de la app.');
  });

  // 4) Lo que se ve debajo de cada persona: horario, medio de pago, monto. Cortos.
  (est.ediciones || []).filter((e) => e.vigente).forEach((e) => {
    (e.personas || []).forEach((p) => {
      ['horario', 'medioPago'].forEach((k) => {
        if (String(p[k] || '').length > 45) {
          add(`Texto largo en «${k === 'medioPago' ? 'Medio de pago' : 'Horario'}» de ${p.nombre}: «${String(p[k]).slice(0, 80)}»`,
            `«${p.hoja}» fila ${p.fila}`, 'Dejar solo el dato (ej.: «Transferencia», «Mañana»); el resto va en la nota de la L.');
        }
      });
      if (/\d{6,}|@/.test(p.nombre || '')) {
        add(`Nombre con números o mail: «${p.nombre}»`, `«${p.hoja}» fila ${p.fila}`, 'Dejar solo el nombre y apellido.');
      } else if (NOTA_EN_EL_NOMBRE.test(p.nombre || '')) {
        // 22/10: «Fulano (invitado de Leo; faltan nombre completo y mail)». Una
        // aclaración de quién es («(padre de Fulana)») no es una nota y queda.
        add(`Nombre con una nota adentro: «${p.nombre}»`, `«${p.hoja}» fila ${p.fila}`,
          'Dejar el nombre (y «invitado» si lo es); lo que falta cargar va a un recordatorio Delegado.');
      }
    });
  });

  // 5) Grupos con un Estado que la app no entiende (cae en «propuesta o consulta»).
  (est.eventos || []).filter((g) => g.estado === 'otro').forEach((g) => {
    add(`Grupo con Estado que no se entiende: «${g.estadoTexto}» (${g.grupo})`, `«Eventos y empresas» fila ${g.fila}`,
      'Usar uno de: Consulta, Propuesta enviada, Confirmado con seña, Realizado, Cobrado, Cancelado, Descartado.');
  });

  // 6) Una actividad que viene, sin fecha legible en el nombre: no se puede ordenar.
  (est.ediciones || []).filter((e) => e.vigente && !e.fecha).forEach((e) => {
    add(`Actividad sin fecha legible: «${e.edicion}»`, 'Panel, columna B',
      'El nombre tiene que terminar en la fecha (dd/mm/aaaa) o en el mes («Octubre 2026»).');
  });

  // 7) Un mail en un texto: solo va en el contacto de cada persona. El 24/12 un aviso
  //    llevaba al teléfono el mail y todo el historial de una charla.
  (est.alertas || []).forEach((a) => {
    if (/@[\w-]+\.\w/.test(a.texto + ' ' + a.detalle)) {
      add(`Aviso con un mail a la vista: «${a.texto.slice(0, 100)}»`, 'texto que arma la app', 'Avisar a la sesión de la app ([PEDIDO]).');
    }
    // Leo, 17/12: «es larguísimo cuando entro». Un detalle así es un historial pegado.
    if (String(a.detalle || '').length > 700) {
      add(`Aviso con un detalle larguísimo (${a.detalle.length} letras): «${a.texto.slice(0, 100)}»`, 'la nota de donde sale (la fila está al final del detalle)',
        'Dejar adelante lo último en una o dos frases, separado del resto con « — » y la fecha.');
    }
  });

  // 8) En rojo solo lo que sigue sin resolver. Leo lo encontró ya resuelto tres veces
  //    (Pagos en duda del 14/12 y el 20/12, visita sin día del 24/12).
  (est.alertas || []).filter((a) => a.nivel === 'alta' && a.tipo !== 'recordatorio').forEach((a) => {
    add(`En rojo: «${a.texto.slice(0, 120)}»`, (/En la pestaña [^.]*|fila \d+/.exec(a.detalle || '') || ['ver el detalle en la app'])[0],
      'Buscar a la persona con hechos.py: si ya se resolvió, corregir el Estado en la Master. Si sigue vigente está bien en rojo: no tocar ni avisarle a Leo por esto.');
  });

  return hallazgos;
}

/** Los importes van solo en Plata: se mira la pantalla ya dibujada, no los datos. */
function montosALaVista(vistas) {
  const hallazgos = [];
  Object.keys(vistas).forEach((n) => {
    (vistas[n].replace(/<[^>]+>/g, '|').match(/[^|]{0,60}(?:\$\s?\d|\b\d{1,3}\.\d{3}\b)[^|]{0,20}/g) || []).forEach((m) => {
      hallazgos.push({ que: tapar(`Importe a la vista en ${n}: «${m.trim()}»`), donde: 'texto escrito a mano (To Do, recordatorio o nota)',
        arreglo: 'Sacar el importe del título. Si está bien escrito y se ve igual, avisar a la sesión de la app ([PEDIDO]).' });
    });
  });
  return hallazgos;
}

/**
 * Cómo salió la última corrida larga de la noche. launchd no puede escribir en
 * Documentos (macOS se lo niega), así que el aviso a los hechos se perdía: el 24/12
 * falló y no se enteró nadie. El resultado queda en el proyecto y se lee desde acá.
 */
function corridaDeLaNoche(texto, modificado, ahora) {
  const mal = (que) => [{ que, donde: 'local/ultima-corrida-larga.txt', arreglo: 'Avisar a la sesión de la app ([PEDIDO]). No es un problema de los datos ni para Leo.' }];
  if (texto === null) return mal('Las pruebas largas de la noche no dejaron resultado');
  const dias = (ahora - modificado) / 86400000;
  if (dias > 3) return mal(`Las pruebas largas de la noche no corren desde hace ${Math.floor(dias)} días`);
  if (/^\d+\/\d+ [\d:]+ no corrí/.test(texto)) return mal('Las pruebas largas de la noche no corrieron: había cambios sin guardar');
  const m = /(\d+)\/(\d+) mutaciones detectadas/.exec(texto);
  if (!m || m[1] !== m[2] || /no pude aplicarla/.test(texto)) return mal('Las pruebas largas de la noche encontraron un problema: ' + (m ? m[0] : 'no terminaron'));
  return [];
}

if (require.main === module) (async () => {
  const PIN = fs.readFileSync(path.join(__dirname, 'pin.txt'), 'utf8').trim();
  const WEB = fs.readFileSync(path.join(__dirname, '..', 'web', 'index.html'), 'utf8');
  const URL_API = (WEB.match(/URL_API = "([^"]+)"/) || [])[1];
  const r = await fetch(URL_API + '?formato=json&pin=' + encodeURIComponent(PIN));
  const d = JSON.parse(await r.text());
  if (!d.ok) { console.log('La app respondió con error: ' + d.error); process.exit(2); }
  const ui = require('./ui.js').cargarUI(d.estado);
  const LARGA = path.join(__dirname, 'ultima-corrida-larga.txt');
  const hay = fs.existsSync(LARGA);
  const h = revisar(d.estado)
    .concat(montosALaVista({ Hoy: ui.vistaInicio(), Tareas: ui.vistaTareas(), Cupos: ui.vistaCupos(), Regalos: ui.vistaRegalos(), Gente: ui.vistaGente('') }))
    .concat(corridaDeLaNoche(hay ? fs.readFileSync(LARGA, 'utf8') : null, hay ? fs.statSync(LARGA).mtimeMs : 0, Date.now()));
  if (process.argv.includes('--json')) console.log(JSON.stringify(h, null, 1));
  else if (!h.length) console.log('La app se ve bien: nada raro en lo que le muestra a Leo.');
  else {
    console.log(h.length + (h.length === 1 ? ' cosa rara' : ' cosas raras') + ' en lo que la app le muestra a Leo:\n');
    h.forEach((x, i) => console.log(`${i + 1}. ${x.que}\n   Dónde: ${x.donde}\n   Arreglo: ${x.arreglo}\n`));
  }
  process.exit(h.length ? 1 : 0);
})().catch((e) => { console.log('No pude revisar la app: ' + e.name); process.exit(2); });

module.exports = { revisar, montosALaVista, corridaDeLaNoche, SEGUIMIENTO, DEUDA, TRAMITE_DE_SESION };
