// Prueba leerPlanilla() con un servicio Sheets falso. Es la única parte que toca
// Google, así que sin esto se despliega código que nunca corrió ni una vez.
const fs = require('fs'), path = require('path');
const fixture = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixture.json'), 'utf8'));

// La API real recorta las celdas vacías del final de cada fila: el stub hace lo
// mismo, para que la prueba enfrente los mismos datos irregulares que producción.
const recortar = (filas) => filas.map(f => {
  const c = f.slice();
  while (c.length && (c[c.length - 1] === '' || c[c.length - 1] == null)) c.pop();
  return c;
});

const llamadas = [];
// Los nombres de las pestañas los escribe Leo: la prueba los cambia al final
// para comprobar que la app no depende de las mayúsculas exactas.
let nombreEspera = 'Lista de espera', nombreGift = 'Gift Cards', nombrePanel = 'Panel';
const titulos = () => [
  'Clorofila — Master contactos 2026 v5 DEFINITIVO', nombrePanel, nombreEspera,
  nombreGift, 'Curso Octubre 2026', 'Tapeo 07-08-2026', 'Recordatorios', 'Eventos y empresas',
  ...Object.keys(fixture.hojas)
].filter(Boolean);

// La API de verdad rechaza un rango cuya pestaña no existe. Sin esto, la prueba
// de "le cambiaron el nombre al Panel" pasaría por la razón equivocada.
const hojaDelRango = (r) => String(r).replace(/^'/, '').replace(/'?!.*$/, '').replace(/''/g, "'");
const exigirQueExista = (rango) => {
  const h = hojaDelRango(rango);
  if (!titulos().includes(h)) throw new Error('Unable to parse range: ' + rango);
};
const igual = (a, b) => String(a).trim().toLowerCase() === String(b).trim().toLowerCase();
const Sheets = {
  Spreadsheets: {
    get: (id, opts) => {
      llamadas.push({ op: 'get', id, fields: opts && opts.fields });
      return { sheets: titulos().map(t => ({ properties: { title: t } })) };
    },
    Values: {
      get: (id, rango, opts) => {
        llamadas.push({ op: 'values.get', rango, render: opts.valueRenderOption });
        exigirQueExista(rango);
        const base = opts.valueRenderOption === 'FORMULA' ? fixture.panelFormulas : fixture.panelValores;
        return { values: recortar(base) };
      },
      batchGet: (id, opts) => {
        llamadas.push({ op: 'batchGet', ranges: opts.ranges });
        return { valueRanges: opts.ranges.map(r => {
          const nombre = r.replace(/^'/, '').replace(/'!A:[KNW]$/, '').replace(/''/g, "'");
          if (igual(nombre, nombreEspera)) {
            return { values: [
              ['nombre','email','celular','edición'],
              ['Ana Espera','ana@ejemplo.com','099111222','Taller de tapeo — 18/09/2026'],
              ['Beto Espera','beto@ejemplo.com','','Otro taller que no existe']
            ]};
          }
          if (igual(nombre, 'Recordatorios')) {
            return { values: [
              ['Qué','Para cuándo','Hora','Detalle','Estado','Quién lo cargó','Cargado el'],
              ['Decidir algo de prueba','','','Detalle inventado','Pendiente','Prueba',''],
              ['Algo ya hecho','','','','Hecho','','']
            ]};
          }
          if (igual(nombre, 'Eventos y empresas')) {
            // La API corta cada fila en el rango pedido: con A:N no llegaría el Estado (S).
            const fila = ['13/10/2026','Grupo Inventado','Fulana','f@ejemplo.com','','WhatsApp','https://ejemplo.com/chat','Despedida','',
              'viernes 6/11/2026','19 h','11','1.500','16.500','3.300','13.200','','','Confirmado con seña','','Esperar','',''];
            const hasta = /A:W$/.test(r) ? 23 : 14;
            return { values: [['Cargado el','Empresa / grupo'], fila.slice(0, hasta)] };
          }
          if (igual(nombre, nombreGift)) {
            return { values: [
              ['nombre','de','email','monto','usada'],
              ['Regalada A','Menganita','a@ejemplo.com','2600',''],
              ['Regalada B','Pedro','b@ejemplo.com','12200','sí']
            ]};
          }
          return { values: recortar(fixture.hojas[nombre] || []) };
        })};
      }
    }
  }
};

// Las respuestas de Leo a los recordatorios viven en las propiedades del script.
const PropertiesService = { getScriptProperties: () => ({ getProperties: () => ({
  'PIN_HASH': 'no es una respuesta',
  'respuesta:decidir algo': JSON.stringify({ texto: 'sí', cuando: '2026-10-05T14:00:00.000Z' })
}) }) };
const sandbox = { Sheets, PropertiesService, SpreadsheetApp: undefined, HtmlService: {}, Utilities: {}, console };
const src = fs.readFileSync(path.join(__dirname, '..', 'apps-script', 'Codigo.gs'), 'utf8');
const decl = (src.match(/^(?:function|var)\s+([A-Za-z_$][\w$]*)/gm) || [])
  .map(l => l.replace(/^(?:function|var)\s+/, ''));
const api = new Function(...Object.keys(sandbox),
  src + '\nreturn {' + decl.map(n => n + ':' + n).join(',') + '};'
).call({}, ...Object.values(sandbox));

let fallas = 0;
const chequear = (nombre, cond, detalle) => {
  if (cond) console.log('  ok    ' + nombre);
  else { fallas++; console.log('  FALLA ' + nombre + '\n        ' + detalle); }
};

console.log('\n--- leerPlanilla() con la API de Sheets ---');
const crudo = api.leerPlanilla();
const leidas = Object.keys(crudo.hojas);

chequear('trae las respuestas de Leo y nada más de las propiedades del script',
  JSON.stringify(crudo.respuestas) === JSON.stringify({ 'decidir algo': { texto: 'sí', cuando: '2026-10-05T14:00:00.000Z' } }),
  JSON.stringify(crudo.respuestas));

chequear('nunca llama a SpreadsheetApp',
  !/SpreadsheetApp\s*\./.test(src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*/g, '')),
  'si lo usa, Google exige permiso de ESCRITURA sobre todas las planillas de la cuenta');

chequear('lee las 3 pestañas de Inscriptos',
  ['Inscriptos Agosto 2026','Inscriptos Septiembre 2026','Inscriptos Octubre 2026'].every(n => leidas.includes(n)),
  'leyó: ' + leidas.join(', '));

chequear('"Lista de espera" y "Gift Cards" NO entran como inscriptos',
  !leidas.includes('Lista de espera') && !leidas.includes('Gift Cards'),
  'no ocupan cupo; contarlas rompería todos los números. Leyó: ' + leidas.join(', '));

chequear('pero SÍ se leen aparte',
  !!(crudo.extras && crudo.extras['Lista de espera'] && crudo.extras['Gift Cards']),
  'sin ellas no se puede saber a quién llamar cuando algo se llena');

chequear('«Eventos y empresas» se lee aparte y hasta la W',
  !leidas.includes('Eventos y empresas') && !!(crudo.extras && crudo.extras['Eventos y empresas'])
    && crudo.extras['Eventos y empresas'][1][18] === 'Confirmado con seña' && crudo.extras['Eventos y empresas'][1][20] === 'Esperar',
  'el Estado y el Próximo paso están en la S y la U: leyendo hasta la N, todos los grupos salían como «Consulta». ' +
  JSON.stringify((crudo.extras || {})['Eventos y empresas']));

chequear('pide las fórmulas del Panel, no solo los valores',
  llamadas.some(l => l.render === 'FORMULA') && /COUNTIF/i.test(crudo.panelFormulas.map(f => f[3]).join(' ')),
  'sin las fórmulas no puede ligar cada persona a su edición');

chequear('trae todas las pestañas en UNA sola llamada',
  llamadas.filter(l => l.op === 'batchGet').length === 1,
  'llamadas: ' + JSON.stringify(llamadas.map(l => l.op)));

chequear('con el Panel de hoy no dice que está lleno',
  crudo.panelLleno === false, 'panelLleno quedó ' + crudo.panelLleno);

chequear('empareja las filas cortas hasta la columna N',
  Object.values(crudo.hojas).every(f => f.every(x => x.length === 14)),
  'la API recorta las celdas vacías del final; sin emparejar, la K (Edición) o la M (Alergias) a veces no existen');

console.log('\n--- construirEstado() de punta a punta ---');
// Cuántas ediciones hay sale del propio Panel del fixture, no de un número fijo:
// con datos nuevos el número cambia y la prueba no tiene que ponerse en rojo por eso.
const edicionesPanel = fixture.panelValores.slice(1).filter(r => String(r[1] || '').trim()).length;
// La fecha queda fija en el 9/9: la lista de espera de mentira de arriba espera
// el tapeo del 18/09, y los avisos de espera dependen de que ese taller no haya
// pasado todavía.
const estado = api.construirEstado(crudo, new Date(2026, 8, 9));
chequear('arma el estado completo sin explotar',
  edicionesPanel > 0 && estado.ediciones.length === edicionesPanel &&
  Object.values(estado.resumen).every(v => typeof v === 'boolean' || Number.isFinite(v)),
  'ediciones: ' + estado.ediciones.length + ' de ' + edicionesPanel + ' — ' + JSON.stringify(estado.resumen));
chequear('los conteos cuadran contra el Panel',
  estado.ediciones.every(e => e.personas.length === e.anotados),
  estado.ediciones.filter(e => e.personas.length !== e.anotados).map(e => e.edicion).join(', '));
chequear('el JSON viaja al navegador sin romperse',
  JSON.parse(JSON.stringify(estado)).ediciones.length === edicionesPanel, 'no serializa');

console.log('\n--- lista de espera y gift cards ---');
chequear('lee la lista de espera',
  estado.espera.length === 2, JSON.stringify(estado.espera));
chequear('liga a la persona con la edición que espera',
  estado.espera[0].edicion === 'Taller de tapeo — 18/09/2026',
  'quedó: ' + estado.espera[0].edicion);
chequear('si no puede ligarla, igual la muestra',
  estado.espera[1].edicion === null && estado.espera[1].nombre === 'Beto Espera',
  'se perdió una persona de la lista de espera');
chequear('arma el WhatsApp de quien espera',
  estado.espera[0].whatsapp === '59899111222', 'quedó: ' + estado.espera[0].whatsapp);
chequear('avisa que hay alguien esperando en una edición llena',
  estado.alertas.some(a => a.tipo === 'espera' && /Ana Espera/.test(a.texto)),
  'el tapeo está 12/12 y hay alguien esperando: tiene que avisar');
chequear('lee las gift cards y distingue usadas de sin usar',
  estado.giftCards.length === 2 && estado.giftCards[0].usada === false && estado.giftCards[1].usada === true,
  JSON.stringify(estado.giftCards));
chequear('cuenta las gift cards sin usar en el resumen',
  estado.resumen.giftSinUsar === 1, 'dio ' + estado.resumen.giftSinUsar);

console.log('\n--- quién repite ---');
// A propósito NO se imprimen los nombres: esta salida se pega en cualquier lado.
const repetidores = {};
estado.ediciones.forEach(e => e.personas.forEach(p => { if (p.veces > 1) repetidores[p.email || p.nombre] = p.veces; }));
const cuantos = Object.keys(repetidores).length;
const maximo = cuantos ? Math.max(...Object.values(repetidores)) : 0;
chequear('detecta a los que vinieron más de una vez',
  cuantos > 0, 'no encontró ninguno, y en la planilla hay gente repetida');
console.log('        ' + cuantos + ' personas repiten; la que más vino estuvo ' + maximo + ' veces');

chequear('a quien espera un taller que todavía no pasó NO le dice que ya pasó',
  !estado.alertas.some(a => a.tipo === 'espera_vieja' && /Ana Espera/.test(a.texto)),
  'el aviso de "ya pasó" salió para el tapeo del 18/09, que al 9/9 todavía no pasó');

console.log('\n--- Quien espera un taller que ya pasó ---');
// Importa porque la alerta de "está lleno y hay alguien esperando" solo mira
// ediciones vigentes: sin esto, esa persona no aparece en ningún lado y se
// queda esperando para siempre. Pasa de verdad: hay 2 así en la planilla.
{
  const HH = ['nombre','email','celular','actividad','horario','medio','comprobante','monto','verif','fecha','Edición'];
  const VIEJO = 'Taller de tapeo — 07/08/2026', NUEVO = 'Taller de tapeo — 18/12/2026';
  const f = (n, ed) => [n, n.toLowerCase() + '@x.com', '', '', '', '', '', '2600', '', '', ed];
  const armar = (conOtraFecha) => api.construirEstado({
    panelValores: [['Actividad','Edición','Cupo','Anotados','Quedan','Estado'],
      ['Taller de tapeo', VIEJO, '12', '1', '11', 'Cerrado']].concat(
      conOtraFecha ? [['Taller de tapeo', NUEVO, '12', '1', '11', 'Abierto']] : []),
    panelFormulas: [['','','','','',''],
      ['','','',"=COUNTIF('Inscriptos'!K:K;B2)",'','']].concat(
      conOtraFecha ? [['','','',"=COUNTIF('Inscriptos'!K:K;B3)",'','']] : []),
    hojas: { 'Inscriptos': [HH, f('Ana', VIEJO)].concat(conOtraFecha ? [f('Beto', NUEVO)] : []) },
    extras: { 'Lista de espera': [
      ['LISTA DE ESPERA: se llena sola.'],
      ['nombre','email','celular','Espera para'],
      ['Fulana','f@x.com','099111222','Taller de tapeo 07/08/2026']] }
  }, new Date(2026, 10, 1));

  const conProxima = armar(true);
  const a1 = (conProxima.alertas || []).filter(x => x.tipo === 'espera_vieja');
  chequear('avisa que quedó esperando algo que ya pasó',
    a1.length === 1 && /Fulana/.test(a1[0].texto), JSON.stringify(a1));
  chequear('y le ofrece la próxima fecha con lugar',
    a1.length === 1 && /18\/12\/2026/.test(a1[0].detalle) && /11 lugares/.test(a1[0].detalle),
    a1.length ? a1[0].detalle : '(sin alerta)');

  // El caso real: la próxima fecha existe pero está LLENA. Decir "no hay otra
  // fecha" ahí es lo contrario de la verdad, y encima esa persona es
  // justamente a quien hay que llamar si alguien larga.
  const llena = api.construirEstado({
    panelValores: [['Actividad','Edición','Cupo','Anotados','Quedan','Estado'],
      ['Taller de tapeo', VIEJO, '12', '1', '11', 'Cerrado'],
      ['Taller de tapeo', NUEVO, '12', '12', '0', 'Abierto']],
    panelFormulas: [['','','','','',''],
      ['','','',"=COUNTIF('Inscriptos'!K:K;B2)",'',''],
      ['','','',"=COUNTIF('Inscriptos'!K:K;B3)",'','']],
    hojas: { 'Inscriptos': [HH, f('Ana', VIEJO)].concat(
      Array.from({ length: 12 }, (_, i) => f('P' + i, NUEVO))) },
    extras: { 'Lista de espera': [
      ['LISTA DE ESPERA: se llena sola.'],
      ['nombre','email','celular','Espera para'],
      ['Fulana','f@x.com','099111222','Taller de tapeo 07/08/2026']] }
  }, new Date(2026, 10, 1));
  const a3 = (llena.alertas || []).filter(x => x.tipo === 'espera_vieja');
  chequear('si la próxima está llena, lo dice en vez de decir que no hay',
    a3.length === 1 && /está llena/.test(a3[0].detalle) && !/No hay otra fecha/.test(a3[0].detalle),
    a3.length ? a3[0].detalle : '(sin alerta)');
  chequear('y dice que es a quien llamar si alguien larga',
    a3.length === 1 && /a quien llamar/.test(a3[0].detalle),
    a3.length ? a3[0].detalle : '(sin alerta)');

  const sinProxima = armar(false);
  const a2 = (sinProxima.alertas || []).filter(x => x.tipo === 'espera_vieja');
  chequear('si no hay otra fecha, lo dice igual',
    a2.length === 1 && /No hay otra fecha/.test(a2[0].detalle),
    a2.length ? a2[0].detalle : '(sin alerta)');

  // Ana esperó, le escribieron, se anotó y fue: su fila de espera quedó. No
  // "quedó esperando" nada, y mandarla a la próxima fecha es un llamado de más.
  const fue = api.construirEstado({
    panelValores: [['Actividad','Edición','Cupo','Anotados','Quedan','Estado'],
      ['Taller de tapeo', VIEJO, '12', '1', '11', 'Cerrado']],
    panelFormulas: [['','','','','',''], ['','','',"=COUNTIF('Inscriptos'!K:K;B2)",'','']],
    hojas: { 'Inscriptos': [HH, f('Ana', VIEJO)] },
    extras: { 'Lista de espera': [['nombre','email','celular','Espera para'],
      ['Ana', 'ana@x.com', '', 'Taller de tapeo 07/08/2026']] }
  }, new Date(2026, 10, 1));
  chequear('si ya fue a ese taller, no avisa que quedó esperando',
    !(fue.alertas || []).some(x => x.tipo === 'espera_vieja'),
    JSON.stringify((fue.alertas || []).filter(x => x.tipo === 'espera_vieja')));
}

console.log('\n--- Se liberó un lugar y hay gente esperando ---');
// Importa porque el aviso de la lista de espera salía solo con la edición
// llena, cuando no hay nada que hacer, y desaparecía justo cuando alguien
// cancelaba: el momento de escribirle a quien espera. Datos inventados.
{
  const HH = ['nombre','email','celular','actividad','horario','medio','comprobante','monto','verif','fecha','Edición'];
  const ED = 'Taller de prueba — 20/12/2099';
  const f = (n) => [n, n.toLowerCase() + '@ejemplo.com', '', '', '', '', '', '2600', '', '', ED];
  const armar = (anotados, esperan, estadoPanel) => api.construirEstado({
    panelValores: [['Actividad','Edición','Cupo','Anotados','Quedan','Estado'],
      ['Taller de prueba', ED, '12', String(anotados), String(12 - anotados), estadoPanel || 'Abierto']],
    panelFormulas: [['','','','','',''], ['','','',"=COUNTIF('Inscriptos'!K:K;B2)",'','']],
    hojas: { 'Inscriptos': [HH].concat(Array.from({ length: anotados }, (_, i) => f('Persona' + i))) },
    extras: { 'Lista de espera': [['nombre','email','celular','Espera para']].concat(
      esperan.map(n => [n, n.toLowerCase() + '@ejemplo.com', '', ED])) }
  }, new Date(2026, 8, 9));
  const deTipo = (est, t) => (est.alertas || []).filter(a => a.tipo === t);

  const unaEspera = armar(11, ['Zulema']);
  const c1 = deTipo(unaEspera, 'espera_con_lugar');
  chequear('con un lugar libre y alguien esperando, avisa que hay que escribirle',
    c1.length === 1 && c1[0].nivel === 'media' && /Zulema/.test(c1[0].texto) && /1 lugar\b/.test(c1[0].texto),
    JSON.stringify(c1));
  chequear('ese aviso no habla de plata (puede ir a cualquier lado)',
    c1.length === 1 && c1[0].conPlata === false, JSON.stringify(c1));

  const dos = armar(9, ['Zulema', 'Zacarías']);
  const c2 = deTipo(dos, 'espera_con_lugar');
  chequear('con dos esperando en la misma edición, UN solo aviso que los cuenta',
    c2.length === 1 && /2 personas/.test(c2[0].texto) && /3 lugares/.test(c2[0].texto),
    JSON.stringify(c2));

  const llena = armar(12, ['Zulema']);
  chequear('con la edición llena sigue el aviso de siempre y no el de "hay lugar"',
    deTipo(llena, 'espera').length === 1 && deTipo(llena, 'espera_con_lugar').length === 0,
    JSON.stringify(llena.alertas.map(a => a.tipo)));

  const cerrada = armar(11, ['Zulema'], 'Cerrado');
  chequear('si la edición está cerrada, no manda a escribirle',
    deTipo(cerrada, 'espera_con_lugar').length === 0, JSON.stringify(cerrada.alertas.map(a => a.tipo)));

  // El recorrido normal: se libera lugar, Leo le escribe, la persona se anota y
  // su fila de la lista de espera queda (la app no escribe, nadie la borra).
  // Sin cruzarlos, el aviso de "es el momento de escribirle" seguía ahí para
  // siempre, mandándolo a escribirle a alguien que ya estaba anotado.
  const yaSeAnoto = api.construirEstado({
    panelValores: [['Actividad','Edición','Cupo','Anotados','Quedan','Estado'],
      ['Taller de prueba', ED, '12', '2', '10', 'Abierto']],
    panelFormulas: [['','','','','',''], ['','','',"=COUNTIF('Inscriptos'!K:K;B2)",'','']],
    hojas: { 'Inscriptos': [HH,
      ['Zulema Inventada', 'zulema@ejemplo.com', '', '', '', '', '', '2600', '', '', ED],
      ['Zacarías Inventado', 'zaca@ejemplo.com', '094000111', '', '', '', '', '2600', '', '', ED]] },
    extras: { 'Lista de espera': [['nombre','email','celular','Espera para'],
      ['Zulema Inventada', ' Zulema@Ejemplo.com', '', ED],          // el mismo mail, escrito distinto
      ['Zacarías', 'otro-mail@ejemplo.com', '094 000 111', ED],       // otro mail, el mismo celular
      ['Yolanda Inventada', 'yolanda@ejemplo.com', '', ED]] }
  }, new Date(2026, 8, 9));
  const c3 = deTipo(yaSeAnoto, 'espera_con_lugar');
  chequear('quien ya se anotó (mismo mail o mismo celular) no cuenta como que espera',
    c3.length === 1 && /Yolanda/.test(c3[0].texto) && /está esperando/.test(c3[0].texto) &&
    !/Zulema|Zacar/.test(c3[0].texto + c3[0].detalle),
    JSON.stringify(c3));
  chequear('y la lista de espera lo dice, para que la tarjeta no lo cuente',
    yaSeAnoto.espera.filter(x => x.yaAnotado).length === 2 && !yaSeAnoto.espera[2].yaAnotado,
    JSON.stringify(yaSeAnoto.espera.map(x => [x.nombre, !!x.yaAnotado])));

  const llenaYaAnotado = armar(12, ['Persona3']);
  chequear('con la edición llena, tampoco avisa que espera alguien que ya está adentro',
    deTipo(llenaYaAnotado, 'espera').length === 0, JSON.stringify(deTipo(llenaYaAnotado, 'espera')));
}

console.log('\n--- La fecha de inscripción que llega al teléfono ---');
// La columna J la llena el Tally ("16/09/2026 10:00:00") o se escribe a mano
// ("4/09/2026", "(ver Tikzet)"). Al teléfono va solo el día, ya entendido: el
// texto crudo se queda en el servidor, y leerlo en el navegador con new Date()
// daba el 9 de abril para "4/09/2026".
{
  const HH = ['nombre','email','celular','actividad','horario','medio','comprobante','monto','verif','fecha','Edición'];
  const ED = 'Taller de prueba — 20/12/2099';
  // También "2026-08-14 10:22:33": en la pestaña de agosto hay filas así. Sin
  // entenderlas, esa gente no decía "se anotó el", no entraba en "Se anotaron N
  // en los últimos 7 días" y la cuenta de "sin fecha" se la achacaba a Tikzet.
  const fechas = ['16/09/2026 10:00:00', '4/9/2026', '(ver Tikzet)', '', '31/02/2026',
                  '2026-08-14 10:22:33', '2026-8-4', '2026-02-31 09:00:00'];
  const est = api.construirEstado({
    panelValores: [['Actividad','Edición','Cupo','Anotados','Quedan','Estado'],
      ['Taller de prueba', ED, '12', String(fechas.length), '', 'Abierto']],
    panelFormulas: [['','','','','',''], ['','','',"=COUNTIF('Inscriptos'!K:K;B2)",'','']],
    hojas: { 'Inscriptos': [HH].concat(fechas.map((x, i) =>
      ['Persona' + i, 'p' + i + '@ejemplo.com', '', '', '', '', '', '2600', '', x, ED])) },
    extras: {}
  }, new Date(2026, 8, 20));
  const dias = ((est.ediciones[0] || {}).personas || []).map(p => p.anotadoEl);
  chequear('entiende la fecha del Tally, la escrita a mano y la de año primero, siempre como día/mes',
    JSON.stringify(dias) === JSON.stringify(['16/09/2026', '04/09/2026', null, null, null,
                                             '14/08/2026', '04/08/2026', null]),
    'quedó: ' + JSON.stringify(dias));
  const alTelefono = api.paraElTelefono(est);
  const p0 = alTelefono.ediciones[0].personas[0];
  chequear('al teléfono llega el día y no el texto de la columna',
    p0.anotadoEl === '16/09/2026' && !('fecha' in p0), JSON.stringify(p0));
  const conGrupo = JSON.parse(JSON.stringify(est));
  conGrupo.eventos = [{ grupo: 'Grupo de prueba', ultimoContacto: 'historial largo de prueba', proximoPaso: 'llamar' }];
  const ev0 = api.paraElTelefono(conGrupo).eventos[0];
  chequear('el historial de contactos de los grupos no viaja al teléfono (la página no lo usa y pesaba un tercio)',
    !('ultimoContacto' in ev0) && ev0.proximoPaso === 'llamar' && ev0.grupo === 'Grupo de prueba', JSON.stringify(ev0));
}

console.log('\n--- El Panel llega al tope de filas que se leen ---');
// Importa porque de ahí en más una edición nueva no aparece en la app, y nadie
// se entera. La alerta ya se probaba con la marca puesta a mano; esto prueba la
// cuenta que decide si está lleno, que es lo que se rompe sin que se note.
{
  const getReal = Sheets.Spreadsheets.Values.get;
  const conFilas = (n) => {
    // El relleno lleva algo en la columna A y nada en la Edición: la API no
    // devuelve filas vacías, y así no se inventa ninguna edición.
    Sheets.Spreadsheets.Values.get = (id, rango, opts) => {
      const r = getReal(id, rango, opts);
      const values = r.values.slice(0, n);
      while (values.length < n) values.push(['relleno']);
      return { values };
    };
    try { return api.leerPlanilla(); } finally { Sheets.Spreadsheets.Values.get = getReal; }
  };
  const tope = api.FILAS_PANEL;
  const lleno = conFilas(tope);
  chequear('con ' + tope + ' filas (FILAS_PANEL) se marca lleno',
    lleno.panelLleno === true, 'panelLleno quedó ' + lleno.panelLleno);
  chequear('y la alerta llega al estado',
    api.construirEstado(lleno, new Date(2026, 8, 9)).alertas.some(a => a.tipo === 'panel_lleno'),
    'no salió la alerta panel_lleno');
  chequear('con una fila menos todavía no',
    conFilas(tope - 1).panelLleno === false, 'avisa antes de tiempo');
}

console.log('\n--- Si las pestañas se llaman con otras mayúsculas ---');
// Importa porque: con comparación exacta, "Lista de Espera" hacía que esa vista
// quedara vacía para siempre y la app no decía nada.
nombreEspera = 'Lista de Espera';
nombreGift = 'Gift cards';
const crudo2 = api.leerPlanilla();
chequear('encuentra "Lista de Espera" con E mayúscula',
  !!(crudo2.extras && crudo2.extras['Lista de espera']),
  'extras leídos: ' + Object.keys(crudo2.extras || {}).join(', '));
chequear('encuentra "Gift cards" con c minúscula',
  !!(crudo2.extras && crudo2.extras['Gift Cards']),
  'extras leídos: ' + Object.keys(crudo2.extras || {}).join(', '));
chequear('y siguen sin contar como inscriptos',
  !Object.keys(crudo2.hojas).some(n => /lista de espera|gift/i.test(n)),
  'se colaron en los cupos: ' + Object.keys(crudo2.hojas).join(', '));
const estado2 = api.construirEstado(crudo2, new Date(2026, 8, 9));
chequear('la lista de espera llega igual a la app',
  estado2.espera.length === 2 && estado2.resumen.giftSinUsar === 1,
  'espera: ' + estado2.espera.length + ', gift sin usar: ' + estado2.resumen.giftSinUsar);
nombreEspera = 'Lista de espera'; nombreGift = 'Gift Cards';

console.log('\n--- Cuando se rompe algo: qué mensaje ve Leo ---');
// Importa porque: "Unable to parse range: Panel!A1:F500" no le dice a nadie qué
// hacer, y Leo va a estar editando la planilla todo el tiempo.
nombrePanel = 'PANEL';
let sirve = true, dijo = '';
try { api.leerPlanilla(); } catch (e) { sirve = false; dijo = e.message; }
chequear('si el Panel se llama "PANEL", la app lo encuentra igual',
  sirve, 'se rompió con: ' + dijo);

nombrePanel = null;   // la pestaña ya no está
let mensaje = '';
try { api.leerPlanilla(); } catch (e) { mensaje = api.explicarError(e); }
chequear('si no está el Panel, dice cuál falta y qué pestañas hay',
  /No encuentro la pestaña "Panel"/.test(mensaje) && /Inscriptos Agosto 2026/.test(mensaje),
  'dijo: ' + mensaje);

nombrePanel = 'Panel';
chequear('un error de Google se traduce a algo accionable',
  /Le cambiaron el nombre a una pestaña/.test(api.explicarError(new Error('Unable to parse range: X!A1:B2'))),
  'dijo: ' + api.explicarError(new Error('Unable to parse range: X!A1:B2')));
chequear('y no se pierde el texto original de Google',
  /Google dijo/.test(api.explicarError(new Error('Requested entity was not found.'))),
  'sin el original no hay con qué buscar el problema de verdad');
chequear('los mensajes que ya están en castellano no se tocan',
  api.explicarError(new Error('PIN incorrecto.')) === 'PIN incorrecto.',
  'quedó: ' + api.explicarError(new Error('PIN incorrecto.')));

console.log('\n--- Lo que sale hacia el teléfono: solo lo que la pantalla usa ---');
// Importa porque: todo lo que manda doGet queda guardado entero, en texto plano,
// en el almacenamiento del navegador del celular. Hasta el 23/9 viajaban el
// comprobante de cada pago (texto libre: números de operación y de cuenta,
// "mismo pago que…" con el nombre de otra persona), el mail de quien regaló una
// gift card y de quién la usó, y el monto de gente que no ocupa cupo. La página
// no mostraba nada de eso. El servidor los sigue usando para sus cuentas (pagos
// compartidos, columna de verificación); al teléfono no le sirven.
{
  const { crear, cargarCon } = require('./entorno-google.js');
  const PIN_DE_PRUEBA = '314159';
  const s4 = crear({ sheetsFalso: Sheets });
  const G4 = cargarCon(s4);
  s4.PropertiesService.getScriptProperties().setProperty('PIN_HASH', G4.hashPin(PIN_DE_PRUEBA));
  const r = JSON.parse(G4.doGet({ parameter: { formato: 'json', pin: PIN_DE_PRUEBA } }).getContent());

  const QUE_NO_SALEN = {
    personas:    ['comprobante', 'idPago', 'verificado', 'esTikzet', 'fecha', 'montoTexto'],
    pendientes:  ['comprobante', 'idPago', 'verificado', 'esTikzet', 'fecha', 'montoTexto'],
    giftCards:   ['email', 'usadaPor'],
    fueraDeCupo: ['email', 'montoTexto', 'monto']
  };
  const sobrantes = (est) => {
    const vistos = [];
    const mirar = (donde, lista) => (lista || []).forEach(x => QUE_NO_SALEN[donde].forEach(k => {
      if (k in x) vistos.push(donde + '.' + k);
    }));
    (est.ediciones || []).forEach(e => { mirar('personas', e.personas); mirar('pendientes', e.pendientes); });
    mirar('giftCards', est.giftCards);
    mirar('fueraDeCupo', est.fueraDeCupo);
    return [...new Set(vistos)];
  };
  const personasDe = (est) => (est.ediciones || []).reduce((a, e) => a.concat(e.personas || []), []);

  chequear('doGet con el PIN trae personas y gift cards (si no, lo de abajo no probaría nada)',
    r.ok === true && personasDe(r.estado).length > 0 && (r.estado.giftCards || []).length > 0,
    'respuesta: ' + JSON.stringify(r).slice(0, 200));
  // Con esto la página se da cuenta de que habla con un servidor de otra
  // versión (ver FORMA_ESTADO en Codigo.gs).
  chequear('doGet manda la versión de la forma del estado',
    r.ok === true && typeof r.estado.forma === 'number' && r.estado.forma === G4.FORMA_ESTADO,
    'forma: ' + (r.ok ? r.estado.forma : r.error));
  // Responder un recordatorio desde la app (doPost), de punta a punta.
  {
    const rec = (r.ok ? r.estado.alertas : []).filter(a => a.tipo === 'recordatorio')[0];
    const post = (cuerpo) => JSON.parse(G4.doPost({ postData: { contents: JSON.stringify(cuerpo) } }).getContent());
    const guardadas = () => Object.keys(s4.PropertiesService.getScriptProperties().getProperties()).filter(k => /^respuesta:/.test(k));
    chequear('hay un recordatorio pendiente para probar la respuesta', !!(rec && rec.clave), 'sin recordatorios en los datos');
    if (rec) {
      const mal = post({ pin: '000000', accion: 'responder', clave: rec.clave, texto: 'no' });
      chequear('responder con el PIN equivocado no guarda nada', mal.ok === false && guardadas().length === 0, JSON.stringify(mal).slice(0, 200));
      s4.CacheService.getScriptCache().remove('intentos_pin');
      const bien = post({ pin: PIN_DE_PRUEBA, accion: 'responder', clave: rec.clave, texto: 'Sí, hacelo' });
      const resp = bien.ok ? bien.estado.alertas.filter(a => a.tipo === 'recordatorio_respondido' && a.clave === rec.clave)[0] : null;
      chequear('responder con el PIN guarda y devuelve el estado con la respuesta',
        !!resp && resp.respuesta === 'Sí, hacelo' && guardadas().length === 1, JSON.stringify(bien).slice(0, 200));
      const otra = post({ pin: PIN_DE_PRUEBA, accion: 'borrar todo', clave: rec.clave });
      chequear('el servidor no hace nada más que responder', otra.ok === false && guardadas().length === 1, JSON.stringify(otra).slice(0, 200));
      const vacia = post({ pin: PIN_DE_PRUEBA, accion: 'responder', clave: rec.clave, texto: '' });
      chequear('responder vacío borra la respuesta', vacia.ok === true && guardadas().length === 0, JSON.stringify(vacia).slice(0, 200));
    }
  }
  chequear('doGet no manda comprobantes, mails ni montos que la pantalla no muestra',
    r.ok === true && sobrantes(r.estado).length === 0,
    'salen igual: ' + (r.ok ? sobrantes(r.estado).join(', ') : r.error));

  // fueraDeCupo depende de la fecha de hoy y puede venir vacío: se prueba el
  // recorte directo, con una persona inventada.
  const completo = api.construirEstado(crudo, new Date(2026, 8, 9));
  completo.fueraDeCupo = [{ nombre: 'Persona Inventada', email: 'inventada@ejemplo.com', edicion: 'Taller inventado',
    actividad: 'Taller', montoTexto: '$ 1.234', monto: 1234, hoja: 'Inscriptos Inventados', fila: 7 }];
  const antes = JSON.stringify(completo);
  let recortado = null, error = '';
  try { recortado = api.paraElTelefono(completo); } catch (e) { error = e.message; }
  chequear('el recorte también saca lo que no se usa de "No ocupan cupo"',
    !!recortado && sobrantes(recortado).length === 0 &&
    recortado.fueraDeCupo[0].nombre === 'Persona Inventada' && recortado.fueraDeCupo[0].edicion === 'Taller inventado',
    recortado ? 'salen igual: ' + sobrantes(recortado).join(', ') : 'no hay recorte: ' + error);
  chequear('el recorte no toca el estado del servidor',
    JSON.stringify(completo) === antes,
    'construirEstado todavía usa "verificado" para las alertas: borrarlo del original rompe cuentas');

  // Lo que la página SÍ usa tiene que llegar igual. hoja y fila son la clave con
  // la que persona() encuentra a alguien; mail y celular, los botones de contacto.
  const QUE_SI_SALEN = ['nombre', 'email', 'celular', 'whatsapp', 'horario', 'medioPago', 'monto', 'saldo',
                        'estadoPago', 'veces', 'nota', 'hoja', 'fila', 'anotadoEl'];
  const perdidos = [];
  if (recortado) {
    const orig = personasDe(completo), rec = personasDe(recortado);
    if (orig.length !== rec.length) perdidos.push('personas: ' + orig.length + ' → ' + rec.length);
    orig.forEach((p, i) => QUE_SI_SALEN.forEach(k => {
      if (k in p && JSON.stringify(p[k]) !== JSON.stringify((rec[i] || {})[k])) perdidos.push(k);
    }));
    if (JSON.stringify(completo.resumen) !== JSON.stringify(recortado.resumen)) perdidos.push('resumen');
    if (recortado.ediciones.some((e, i) => e.pendientes.length !== completo.ediciones[i].pendientes.length)) perdidos.push('pendientes');
    const g0 = completo.giftCards[0], g1 = recortado.giftCards[0] || {};
    ['nombre', 'deQuien', 'actividad', 'monto', 'estado', 'usada'].forEach(k => {
      if (JSON.stringify(g0[k]) !== JSON.stringify(g1[k])) perdidos.push('giftCards.' + k);
    });
  }
  chequear('y todo lo que la pantalla usa llega igual',
    !!recortado && perdidos.length === 0,
    recortado ? 'se perdió: ' + [...new Set(perdidos)].join(', ') : 'no hay recorte: ' + error);
}

console.log('\n--- La agenda de hoy: calendario, visitas y recordatorios ---');
// Importa porque: la pantalla «Hoy» es lo primero que mira Leo cada mañana. Un
// evento sin título, el orden cambiado o un mail del título guardado en el
// teléfono son errores que no se ven al probarla a mano un día cualquiera.
// Las fechas son siempre relativas a hoy: con una fija, la prueba se rompe sola mañana.
{
  const { crear, cargarCon } = require('./entorno-google.js');
  const AHORA = new Date();
  const hoy0 = new Date(AHORA.getFullYear(), AHORA.getMonth(), AHORA.getDate());
  const diaMas = (n) => new Date(hoy0.getFullYear(), hoy0.getMonth(), hoy0.getDate() + n);
  const dma = (d) => String(d.getDate()).padStart(2, '0') + '/' + String(d.getMonth() + 1).padStart(2, '0') + '/' + d.getFullYear();
  const titulos = (l) => l.map(e => e.titulo);

  // --- armarAgenda: la parte pura ---
  const cruda = [
    { titulo: 'Clase de la tarde', todoElDia: false, hora: '16:30', horaFin: '18:00' },
    { titulo: '   ', todoElDia: false, hora: '08:00', horaFin: '09:00' },
    { titulo: 'Cumpleaños de Fulano Test', todoElDia: true, hora: '', horaFin: '' },
    { titulo: '', todoElDia: true, hora: '', horaFin: '' },
    { titulo: 'Proveedor de verduras', todoElDia: false, hora: '09:15', horaFin: '09:45' },
    { titulo: 'Feriado de prueba', todoElDia: true, hora: '', horaFin: '' },
    { titulo: null, todoElDia: false, hora: '07:00', horaFin: '' },
    { titulo: 'Reunión temprano', todoElDia: false, hora: '08:00', horaFin: '08:30' }
  ];
  const copia = JSON.stringify(cruda);
  const ag = api.armarAgenda(cruda);
  chequear('armarAgenda deja afuera los eventos sin título, con espacios o nulos',
    ag.length === 5 && ag.every(e => e.titulo.trim() !== ''), JSON.stringify(titulos(ag)));
  chequear('armarAgenda pone primero los de todo el día, en el orden en que vinieron',
    JSON.stringify(titulos(ag).slice(0, 2)) === JSON.stringify(['Cumpleaños de Fulano Test', 'Feriado de prueba']), JSON.stringify(titulos(ag)));
  chequear('y después por hora, de la más temprana a la más tarde',
    JSON.stringify(titulos(ag).slice(2)) === JSON.stringify(['Reunión temprano', 'Proveedor de verduras', 'Clase de la tarde']), JSON.stringify(titulos(ag)));
  chequear('los de todo el día salen con hora vacía y los otros conservan hora y horaFin',
    ag[0].todoElDia === true && ag[0].hora === '' && ag[0].horaFin === '' &&
    ag[4].todoElDia === false && ag[4].hora === '16:30' && ag[4].horaFin === '18:00', JSON.stringify(ag));
  chequear('cada evento trae solo titulo, todoElDia, hora y horaFin',
    ag.every(e => Object.keys(e).sort().join() === 'hora,horaFin,titulo,todoElDia'), JSON.stringify(ag[0]));
  chequear('armarAgenda no toca la lista que recibe', JSON.stringify(cruda) === copia, 'la lista cambió');
  chequear('con la misma hora, conserva el orden del calendario',
    JSON.stringify(titulos(api.armarAgenda([
      { titulo: 'Uno', todoElDia: false, hora: '10:00', horaFin: '' }, { titulo: 'Dos', todoElDia: false, hora: '10:00', horaFin: '' },
      { titulo: 'Tres', todoElDia: false, hora: '10:00', horaFin: '' }]))) === JSON.stringify(['Uno', 'Dos', 'Tres']), 'cambió el orden');
  chequear('sin lista (o con una lista vacía) devuelve una lista vacía',
    api.armarAgenda().length === 0 && api.armarAgenda([]).length === 0, 'no devolvió []');
  const tapada = api.armarAgenda([
    { titulo: 'Llamar a mengana@ejemplo.com por el menú', todoElDia: false, hora: '10:00', horaFin: '' },
    { titulo: 'Pasar por la cédula 1.234.567-8 y el cel 099 123 456', todoElDia: true, hora: '', horaFin: '' }]);
  chequear('tapa los mails y los números largos de los títulos: quedan guardados en el teléfono',
    !/@|ejemplo\.com|1\.234|099 123/.test(JSON.stringify(tapada)) && /Llamar a … por el menú/.test(tapada[1].titulo), JSON.stringify(tapada));
  chequear('un número corto (una hora, una cantidad) no se tapa',
    api.armarAgenda([{ titulo: 'Taller de 12 personas a las 19', todoElDia: false, hora: '19:00', horaFin: '' }])[0].titulo === 'Taller de 12 personas a las 19', 'se tapó de más');

  // --- leerAgendaHoy_: convierte los CalendarEvent y no rompe si Google falla ---
  const evento = (titulo, todoElDia, ini, fin) => ({
    getTitle: () => titulo, isAllDayEvent: () => todoElDia, getStartTime: () => ini, getEndTime: () => fin });
  const a = (h, m) => new Date(hoy0.getFullYear(), hoy0.getMonth(), hoy0.getDate(), h, m);
  let pidioElDia = null;
  const dosDig = (n) => String(n).padStart(2, '0');
  const entorno = (calendario) => Object.assign(crear({ sheetsFalso: Sheets }), {
    CalendarApp: calendario,
    Session: { getScriptTimeZone: () => 'America/Montevideo' },
    Utilities: Object.assign({}, crear({ sheetsFalso: Sheets }).Utilities,
      { formatDate: (d, zona, formato) => zona === 'America/Montevideo' && formato === 'HH:mm' ? dosDig(d.getHours()) + ':' + dosDig(d.getMinutes()) : 'formato inesperado' })
  });
  const conEventos = entorno({ getDefaultCalendar: () => ({ getEventsForDay: (dia) => {
    pidioElDia = dia;
    return [evento('Clase', false, a(19, 0), a(21, 30)), evento('', false, a(8, 0), a(9, 0)),
            evento('Día del patrimonio', true, hoy0, diaMas(1)), evento('Compras', false, a(9, 5), a(10, 0))];
  } }) });
  const GC = cargarCon(conEventos);
  const leida = GC.leerAgendaHoy_(AHORA);
  chequear('leerAgendaHoy_ pide el calendario predeterminado del día que se le da',
    pidioElDia === AHORA, 'pidió: ' + pidioElDia);
  chequear('y arma los eventos: todo el día primero, después por hora, sin el de título vacío',
    JSON.stringify(leida) === JSON.stringify({ eventos: [
      { titulo: 'Día del patrimonio', todoElDia: true, hora: '', horaFin: '' },
      { titulo: 'Compras', todoElDia: false, hora: '09:05', horaFin: '10:00' },
      { titulo: 'Clase', todoElDia: false, hora: '19:00', horaFin: '21:30' }] }), JSON.stringify(leida));
  const sinPermiso = cargarCon(entorno({ getDefaultCalendar: () => { throw new Error('No tienes permiso para llamar a CalendarApp.getDefaultCalendar'); } }));
  chequear('si falta el permiso del calendario, devuelve una lista vacía y el aviso, sin romper',
    JSON.stringify(sinPermiso.leerAgendaHoy_(AHORA)) === JSON.stringify({ eventos: [], error: 'No pude leer el calendario.' }),
    JSON.stringify(sinPermiso.leerAgendaHoy_(AHORA)));
  chequear('sin CalendarApp (como en estas pruebas) tampoco rompe',
    JSON.stringify(api.leerAgendaHoy_(AHORA)) === JSON.stringify({ eventos: [], error: 'No pude leer el calendario.' }), JSON.stringify(api.leerAgendaHoy_(AHORA)));

  // --- doGet y doPost mandan la agenda, fuera de construirEstado ---
  const PIN = '271828';
  const prepararPin = (g, e) => e.PropertiesService.getScriptProperties().setProperty('PIN_HASH', g.hashPin(PIN));
  prepararPin(GC, conEventos);
  const rg = JSON.parse(GC.doGet({ parameter: { formato: 'json', pin: PIN } }).getContent());
  chequear('doGet manda la agenda dentro del estado',
    rg.ok === true && rg.estado.agenda && rg.estado.agenda.eventos.length === 3 && !rg.estado.agenda.error, JSON.stringify(rg).slice(0, 200));
  const entorno2 = entorno({ getDefaultCalendar: () => { throw new Error('sin permiso'); } });
  const GC2 = cargarCon(entorno2);
  prepararPin(GC2, entorno2);
  const rg2 = JSON.parse(GC2.doGet({ parameter: { formato: 'json', pin: PIN } }).getContent());
  chequear('si el calendario falla, doGet responde bien igual, con todo lo demás y el aviso',
    rg2.ok === true && rg2.estado.agenda.error === 'No pude leer el calendario.' && rg2.estado.ediciones.length > 0, JSON.stringify(rg2).slice(0, 200));
  const rec = rg.ok ? rg.estado.alertas.filter(x => x.tipo === 'recordatorio')[0] : null;
  if (rec) {
    const rp = JSON.parse(GC.doPost({ postData: { contents: JSON.stringify({ pin: PIN, accion: 'responder', clave: rec.clave, texto: 'Hecho, gracias' }) } }).getContent());
    chequear('doPost devuelve el estado con la agenda: la página lo reemplaza entero y se perdería',
      rp.ok === true && rp.estado.agenda && rp.estado.agenda.eventos.length === 3, JSON.stringify(rp).slice(0, 200));
  } else chequear('hay un recordatorio para probar doPost', false, 'sin recordatorios en los datos');
  chequear('construirEstado (la parte pura) no trae la agenda: la agrega doGet',
    !('agenda' in api.construirEstado(crudo, AHORA)), 'la trae');

  // --- hoyEnElEstudio: lo del estudio que es de hoy ---
  const encabezadoPanel = ['Actividad', 'Edición', 'Cupo', 'Anotados', 'Quedan', 'Estado'];
  const crudoHoy = (visitas, recs) => ({
    panelValores: [encabezadoPanel, ['Taller', 'Taller de prueba', '10', '0', '10', 'Abierto']],
    panelFormulas: [['', '', '', '', '', ''], ['', '', '', "=COUNTIF('Inscriptos Prueba'!K:K;B2)", '', '']],
    hojas: { 'Inscriptos Prueba': [['nombre', 'email', 'celular', 'actividad', 'horario', 'medio', 'comprobante', 'monto', 'verif', 'fecha', 'Edición']] },
    extras: {
      'Pagos en persona': [['Nombre', 'x', 'Edición', 'Día', 'Hora', 'Monto', 'Estado', 'Tally', 'Notas']].concat(visitas),
      'Recordatorios': [['Qué', 'Para cuándo', 'Hora', 'Detalle', 'Estado', 'Quién lo cargó', 'Cargado el']].concat(recs)
    }
  });
  const v = (nombre, dia, hora, estado, edicion) => [nombre, '', edicion || 'Taller de prueba', dma(dia), hora, '', estado, '', ''];
  const r = (que, dia, hora, estado) => [que, dia ? dma(dia) : '', hora, '', estado, '', ''];
  const eh = api.construirEstado(crudoHoy([
    v('Mengana Prueba', diaMas(0), '19:00', 'Pendiente'),
    v('Fulano Test', diaMas(0), '10:30', ''),
    v('Zutana Prueba', diaMas(0), '', 'Pendiente'),
    v('Pagó Prueba', diaMas(0), '11:00', 'Pagó'),
    v('Mañana Prueba', diaMas(1), '09:00', 'Pendiente'),
    v('Ayer Prueba', diaMas(-1), '09:00', 'Pendiente'),
    v('No Vino Prueba', diaMas(0), '12:00', 'No vino')
  ], [
    r('Llamar al proveedor de prueba', diaMas(0), '15:00', 'Pendiente'),
    r('Comprar verduras de prueba', diaMas(0), '9.30 h', 'Pendiente'),
    r('Algo sin hora de prueba', diaMas(0), '', 'Pendiente'),
    r('Algo ya hecho', diaMas(0), '08:00', 'Hecho'),
    r('Algo delegado', diaMas(0), '08:30', 'Delegado'),
    r('Algo cancelado', diaMas(0), '08:45', 'Cancelado'),
    r('Algo de mañana', diaMas(1), '08:00', 'Pendiente'),
    r('Algo de ayer', diaMas(-1), '08:00', 'Pendiente'),
    r('Algo sin fecha', null, '08:00', 'Pendiente')
  ]), AHORA);
  chequear('el estado trae hoyEnElEstudio con visitas y recordatoriosHoy',
    !!eh.hoyEnElEstudio && Array.isArray(eh.hoyEnElEstudio.visitas) && Array.isArray(eh.hoyEnElEstudio.recordatoriosHoy),
    JSON.stringify(eh.hoyEnElEstudio));
  chequear('las visitas son solo las de hoy que siguen pendientes (un estado vacío cuenta como pendiente), por hora y sin hora al final',
    JSON.stringify(eh.hoyEnElEstudio.visitas.map(x => x.nombre)) === JSON.stringify(['Fulano Test', 'Mengana Prueba', 'Zutana Prueba']),
    JSON.stringify(eh.hoyEnElEstudio.visitas));
  chequear('cada visita trae solo nombre, hora y edición',
    JSON.stringify(eh.hoyEnElEstudio.visitas[1]) === JSON.stringify({ nombre: 'Mengana Prueba', hora: '19:00', edicion: 'Taller de prueba' }),
    JSON.stringify(eh.hoyEnElEstudio.visitas[1]));
  chequear('los recordatorios son solo los de hoy y pendientes (ni hechos, ni delegados, ni cancelados, ni otros días), por hora',
    JSON.stringify(eh.hoyEnElEstudio.recordatoriosHoy.map(x => x.que)) === JSON.stringify(['Comprar verduras de prueba', 'Llamar al proveedor de prueba', 'Algo sin hora de prueba']),
    JSON.stringify(eh.hoyEnElEstudio.recordatoriosHoy));
  chequear('cada recordatorio trae solo qué y hora',
    JSON.stringify(eh.hoyEnElEstudio.recordatoriosHoy[1]) === JSON.stringify({ que: 'Llamar al proveedor de prueba', hora: '15:00' }),
    JSON.stringify(eh.hoyEnElEstudio.recordatoriosHoy[1]));
  const vacioHoy = api.construirEstado(crudoHoy([], []), AHORA).hoyEnElEstudio;
  chequear('sin nada para hoy, las dos listas vienen vacías (nunca faltan)',
    JSON.stringify(vacioHoy) === JSON.stringify({ visitas: [], recordatoriosHoy: [] }), JSON.stringify(vacioHoy));
  const ayerSolo = api.construirEstado(crudoHoy([v('Ayer Prueba', diaMas(-1), '09:00', 'Pendiente')], [r('Algo de ayer', diaMas(-1), '08:00', 'Pendiente')]), AHORA).hoyEnElEstudio;
  chequear('lo atrasado no entra en hoy: eso va en las alertas',
    ayerSolo.visitas.length === 0 && ayerSolo.recordatoriosHoy.length === 0, JSON.stringify(ayerSolo));
  chequear('un «aprobar en Tikzet» que ya se aprobó no figura hoy, igual que en las alertas',
    api.armarHoyEnElEstudio([], [{ estado: 'pendiente', fecha: hoy0, que: 'Aprobar en Tikzet a Fulano Test', hora: '10:00' },
                                 { estado: 'pendiente', fecha: hoy0, que: 'Aprobar en Tikzet a Mengana Prueba', hora: '11:00' }],
      [{ nombre: 'Fulano Test', medioPago: 'Tikzet', comprobante: '', verificado: 'Verificado' }], AHORA)
      .recordatoriosHoy.map(x => x.que).join() === 'Aprobar en Tikzet a Mengana Prueba', 'no se filtró');
  chequear('la forma del estado es la 6', api.FORMA_ESTADO === 6 && eh.forma === 6, 'forma ' + eh.forma);

  // --- lo que sale hacia el teléfono ---
  const hostil = api.construirEstado(crudoHoy(
    [v('Mengana Prueba mengana@ejemplo.com', diaMas(0), '10:00', 'Pendiente', 'Taller, cel 099 123 456')],
    [r('Pasar por la cédula 1.234.567-8 de Fulano Test', diaMas(0), '11:00', 'Pendiente')]), AHORA);
  const alTelefono = api.paraElTelefono(hostil);
  chequear('hoyEnElEstudio llega al teléfono con mails y números largos tapados',
    !/@|ejemplo\.com|099 123|1\.234/.test(JSON.stringify(alTelefono.hoyEnElEstudio)) &&
    /Fulano Test/.test(JSON.stringify(alTelefono.hoyEnElEstudio)), JSON.stringify(alTelefono.hoyEnElEstudio));
  chequear('y solo lleva esas dos listas, con los campos de la pantalla',
    Object.keys(alTelefono.hoyEnElEstudio).sort().join() === 'recordatoriosHoy,visitas' &&
    Object.keys(alTelefono.hoyEnElEstudio.visitas[0]).sort().join() === 'edicion,hora,nombre' &&
    Object.keys(alTelefono.hoyEnElEstudio.recordatoriosHoy[0]).sort().join() === 'hora,que', JSON.stringify(alTelefono.hoyEnElEstudio));
  chequear('el recorte no toca lo que usa el servidor',
    /@/.test(JSON.stringify(hostil.hoyEnElEstudio)), 'se tapó el original');
}

console.log('\n--- Tareas: poner Hecho a un recordatorio (la única escritura en la planilla) ---');
// Importa porque: desde el 1/12 la app escribe en la Master Sheet, y Google no da un
// permiso más chico que el de toda la planilla. El cerrojo es esta función: si falla,
// un toque de más o una fila corrida marca OTRA tarea, o pisa otra pestaña. Las
// fechas son relativas a hoy y los nombres, inventados.
{
  const { crear, cargarCon } = require('./entorno-google.js');
  const AHORA = new Date();
  const dmaT = (n) => { const d = new Date(AHORA.getFullYear(), AHORA.getMonth(), AHORA.getDate() + n); return String(d.getDate()).padStart(2, '0') + '/' + String(d.getMonth() + 1).padStart(2, '0') + '/' + d.getFullYear(); };
  const PIN = '161803';
  const ERR_CAMBIO = 'Ese recordatorio cambió en la planilla; tocá Actualizar';
  const HREC = ['Qué', 'Para cuándo', 'Hora', 'Detalle', 'Estado', 'Quién lo cargó', 'Cargado el'];
  const nuevasFilas = () => [HREC,
    ['Llamar a Mengana Prueba', dmaT(0), '10:00', 'Detalle inventado', 'Pendiente', 'Prueba', ''],
    ['Pedir verduras a Fulano Test', dmaT(1), '', '', 'Pendiente', '', ''],
    ['Algo cancelado de prueba', '', '', '', 'Cancelado', '', ''],
    ['Algo delegado de prueba', '', '', '', 'Delegado', '', ''],
    ['Algo ya hecho de prueba', '', '', '', 'Hecho', '', ''],
    ['Escribir a zutana@ejemplo.com 099123456', dmaT(-1), '', '', 'Pendiente', '', '']];
  let filasRec = nuevasFilas();
  const escrituras = [], lecturas = [];
  const SheetsW = { Spreadsheets: { get: Sheets.Spreadsheets.get, Values: {
    batchGet: (id, opts) => {
      const r = Sheets.Spreadsheets.Values.batchGet(id, opts);
      r.valueRanges = r.valueRanges.map((vr, i) => /^'Recordatorios'/.test(opts.ranges[i]) ? { values: filasRec.map(f => f.slice()) } : vr);
      return r;
    },
    get: (id, rango, opts) => {
      const m = rango.match(/^'Recordatorios'!A(\d+):E(\d+)$/);
      if (!m) return Sheets.Spreadsheets.Values.get(id, rango, opts);
      lecturas.push(rango);
      const f = filasRec[Number(m[1]) - 1];
      return f ? { values: [f.slice(0, 5)] } : {};
    },
    update: (recurso, id, rango, opts) => {
      escrituras.push({ recurso, id, rango, opts });
      const m = rango.match(/^'Recordatorios'!E(\d+)$/);
      if (m && filasRec[Number(m[1]) - 1]) filasRec[Number(m[1]) - 1][4] = recurso.values[0][0];
      return {};
    }
  } } };
  const ent = crear({ sheetsFalso: SheetsW });
  ent.UrlFetchApp = { fetch: () => { throw new Error('sin red en esta prueba'); } };
  ent.Logger = { log() {} };
  const GT = cargarCon(ent);
  ent.PropertiesService.getScriptProperties().setProperty('PIN_HASH', GT.hashPin(PIN));
  const post = (cuerpo, pin) => JSON.parse(GT.doPost({ postData: { contents: JSON.stringify(Object.assign({ pin: pin === undefined ? PIN : pin }, cuerpo)) } }).getContent());
  const hecho = (fila, clave, accion) => post({ accion: accion || 'hecho', tipo: 'recordatorio', fila, clave });
  const reiniciar = () => { filasRec = nuevasFilas(); escrituras.length = 0; lecturas.length = 0; ent.CacheService.getScriptCache().remove('intentos_pin'); };
  const KLLAMAR = 'llamar a mengana prueba', KVERD = 'pedir verduras a fulano test';

  // --- el cerrojo: escribirEstadoRecordatorio_ ---
  const intenta = (...args) => { try { GT.escribirEstadoRecordatorio_(...args); return null; } catch (e) { return e.message; } };
  chequear('la función de escritura acepta Recordatorios, columna E, fila de datos y Hecho o Pendiente',
    intenta('Recordatorios', 'E', 7, 'Hecho') === null && intenta('recordatorios', 'E', 2, 'Pendiente') === null && escrituras.length === 2, JSON.stringify(escrituras));
  chequear('y escribe EXACTAMENTE esa celda, con USER_ENTERED, y nada más',
    JSON.stringify(escrituras[0]) === JSON.stringify({ recurso: { values: [['Hecho']] }, id: GT.ID_PLANILLA, rango: "'Recordatorios'!E7", opts: { valueInputOption: 'USER_ENTERED' } }), JSON.stringify(escrituras[0]));
  escrituras.length = 0;
  const rechazos = [
    ['otra pestaña', ['Pagos en persona', 'E', 3, 'Hecho']], ['una pestaña de inscriptos', ['Inscriptos Octubre 2026', 'E', 3, 'Hecho']],
    ['sin pestaña', [undefined, 'E', 3, 'Hecho']], ['la columna D', ['Recordatorios', 'D', 3, 'Hecho']], ['la columna A', ['Recordatorios', 'A', 3, 'Hecho']],
    ['la columna F', ['Recordatorios', 'F', 3, 'Hecho']], ['una columna con fila adentro (E5)', ['Recordatorios', 'E5', 3, 'Hecho']],
    ['un rango (E:E)', ['Recordatorios', 'E:E', 3, 'Hecho']], ['minúscula', ['Recordatorios', 'e', 3, 'Hecho']],
    ['la fila del encabezado (1)', ['Recordatorios', 'E', 1, 'Hecho']], ['la fila 0', ['Recordatorios', 'E', 0, 'Hecho']],
    ['una fila negativa', ['Recordatorios', 'E', -4, 'Hecho']], ['una fila con decimales', ['Recordatorios', 'E', 2.5, 'Hecho']],
    ['una fila en texto', ['Recordatorios', 'E', '3', 'Hecho']], ['una fila con rango en texto', ['Recordatorios', 'E', '3:99', 'Hecho']],
    ['una fila NaN', ['Recordatorios', 'E', NaN, 'Hecho']], ['una fila infinita', ['Recordatorios', 'E', Infinity, 'Hecho']],
    ['una fila nula', ['Recordatorios', 'E', null, 'Hecho']], ['una lista de filas', ['Recordatorios', 'E', [3, 4], 'Hecho']],
    ['el valor Cancelado', ['Recordatorios', 'E', 3, 'Cancelado']], ['el valor Delegado', ['Recordatorios', 'E', 3, 'Delegado']],
    ['«hecho» en minúscula', ['Recordatorios', 'E', 3, 'hecho']], ['un valor vacío', ['Recordatorios', 'E', 3, '']],
    ['una fórmula', ['Recordatorios', 'E', 3, '=1+1']], ['un valor con espacio', ['Recordatorios', 'E', 3, 'Hecho ']],
    ['sin valor', ['Recordatorios', 'E', 3]], ['un valor en una lista', ['Recordatorios', 'E', 3, ['Hecho']]]
  ];
  rechazos.forEach(([que, args]) => {
    const e = intenta(...args);
    chequear('la función de escritura rechaza ' + que + ' y no escribe nada', !!e && escrituras.length === 0, 'respondió: ' + e + ' / escrituras: ' + escrituras.length);
  });

  // --- la parte pura ---
  const fila5 = (que, estado) => [que, '', '', '', estado];
  const vn = (accion, fila, clave) => { try { return GT.valorNuevoDeRecordatorio(accion, fila, clave); } catch (e) { return 'ERROR: ' + e.message; } };
  chequear('valorNuevoDeRecordatorio: hecho → «Hecho», reabrir → «Pendiente»',
    vn('hecho', fila5('Algo', 'Pendiente'), 'algo') === 'Hecho' && vn('reabrir', fila5('Algo', 'Hecho'), 'algo') === 'Pendiente', '');
  chequear('un Estado vacío cuenta como pendiente, y hecho sobre hecho no es un error',
    vn('hecho', fila5('Algo', ''), 'algo') === 'Hecho' && vn('hecho', fila5('Algo', 'Hecho'), 'algo') === 'Hecho', '');
  chequear('compara el Qué normalizado: con mayúsculas, acentos y espacios de más igual encuentra su clave',
    vn('hecho', fila5('  LLAMAR  a Mengana Prueba ', 'Pendiente'), KLLAMAR) === 'Hecho' && vn('hecho', fila5('Reunión ÓTRA', 'Pendiente'), 'reunion otra') === 'Hecho', '');
  chequear('si el Qué de la fila no es la clave, corta con el aviso de que cambió',
    vn('hecho', fila5('Otra cosa', 'Pendiente'), KLLAMAR) === 'ERROR: ' + ERR_CAMBIO && vn('hecho', [], KLLAMAR) === 'ERROR: ' + ERR_CAMBIO &&
    vn('hecho', undefined, KLLAMAR) === 'ERROR: ' + ERR_CAMBIO && vn('hecho', fila5('Algo', 'Pendiente'), '') === 'ERROR: ' + ERR_CAMBIO &&
    vn('hecho', fila5('Algo', 'Pendiente'), undefined) === 'ERROR: ' + ERR_CAMBIO, '');
  chequear('no pisa lo que alguien pasó a Cancelado, Anulado o Delegado',
    ['Cancelado', 'Anulado', 'Delegado'].every(e => vn('hecho', fila5('Algo', e), 'algo') === 'ERROR: ' + ERR_CAMBIO && vn('reabrir', fila5('Algo', e), 'algo') === 'ERROR: ' + ERR_CAMBIO), '');
  chequear('una acción que no es hecho ni reabrir no devuelve ningún valor', /ERROR/.test(vn('borrar', fila5('Algo', 'Pendiente'), 'algo')) && /ERROR/.test(vn(undefined, fila5('Algo', 'Pendiente'), 'algo')), '');

  // --- de punta a punta con doPost ---
  reiniciar();
  const r1 = hecho(2, KLLAMAR);
  chequear('hecho: relee la fila antes de escribir (lee A2:E2) y escribe SOLO Recordatorios!E2 con «Hecho»',
    r1.ok === true && lecturas.join() === "'Recordatorios'!A2:E2" && escrituras.length === 1 && escrituras[0].rango === "'Recordatorios'!E2" &&
    escrituras[0].recurso.values[0][0] === 'Hecho' && escrituras[0].opts.valueInputOption === 'USER_ENTERED', JSON.stringify(r1).slice(0, 200) + JSON.stringify(escrituras));
  const quedan = (r) => (r.estado.recordatorios || []).map(x => x.clave);
  chequear('y devuelve el estado nuevo: ese recordatorio ya no está pendiente y los demás siguen',
    quedan(r1).indexOf(KLLAMAR) === -1 && quedan(r1).indexOf(KVERD) !== -1 && r1.estado.forma === GT.FORMA_ESTADO && !!r1.estado.agenda && !!r1.estado.todo, JSON.stringify(quedan(r1)));
  const r2 = hecho(2, KLLAMAR, 'reabrir');
  chequear('reabrir (Deshacer): escribe «Pendiente» en la misma celda y el recordatorio vuelve',
    r2.ok === true && escrituras.length === 2 && escrituras[1].rango === "'Recordatorios'!E2" && escrituras[1].recurso.values[0][0] === 'Pendiente' && quedan(r2).indexOf(KLLAMAR) !== -1, JSON.stringify(escrituras));

  reiniciar();
  const sinEscribir = (nombre, r, esperado) => chequear(nombre,
    r.ok === false && escrituras.length === 0 && (esperado ? r.error === esperado : true) && JSON.stringify(filasRec) === JSON.stringify(nuevasFilas()), JSON.stringify(r).slice(0, 200) + ' escrituras: ' + escrituras.length);
  sinEscribir('una clave que no es la de esa fila (alguien reordenó): no escribe y dice que cambió', hecho(3, KLLAMAR), ERR_CAMBIO);
  sinEscribir('la clave de la otra fila tampoco', hecho(2, KVERD), ERR_CAMBIO);
  sinEscribir('sin clave: no escribe', hecho(2, ''), ERR_CAMBIO);
  sinEscribir('sin clave (undefined): no escribe', post({ accion: 'hecho', tipo: 'recordatorio', fila: 2 }), ERR_CAMBIO);
  sinEscribir('una clave que es una lista con la clave adentro: no escribe', post({ accion: 'hecho', tipo: 'recordatorio', fila: 2, clave: [KLLAMAR] }), ERR_CAMBIO);
  sinEscribir('una fila que ya no existe (borraron filas): no escribe', hecho(40, KLLAMAR), ERR_CAMBIO);
  [1, 0, -2, 2.5, '2', null, 1e21].forEach(f => sinEscribir('fila inválida ' + JSON.stringify(f) + ': no escribe', hecho(f, KLLAMAR)));
  chequear('con una fila inválida ni siquiera lee la planilla', lecturas.length === 0 || lecturas.every(l => /^'Recordatorios'!A(2|3|40):E/.test(l)), lecturas.join());
  sinEscribir('una fila cancelada no se marca como hecha', hecho(4, 'algo cancelado de prueba'), ERR_CAMBIO);
  sinEscribir('una fila delegada tampoco', hecho(5, 'algo delegado de prueba'), ERR_CAMBIO);
  sinEscribir('ni se reabre una cancelada', hecho(4, 'algo cancelado de prueba', 'reabrir'), ERR_CAMBIO);
  sinEscribir('el PIN equivocado no escribe', post({ accion: 'hecho', tipo: 'recordatorio', fila: 2, clave: KLLAMAR }, '000000'));
  ent.CacheService.getScriptCache().remove('intentos_pin');
  sinEscribir('sin PIN no escribe', post({ accion: 'hecho', tipo: 'recordatorio', fila: 2, clave: KLLAMAR }, ''));
  ent.CacheService.getScriptCache().remove('intentos_pin');
  sinEscribir('una acción rara sobre recordatorios no escribe', post({ accion: 'borrar', tipo: 'recordatorio', fila: 2, clave: KLLAMAR }));
  sinEscribir('un tipo raro no escribe', post({ accion: 'hecho', tipo: 'inscripto', fila: 2, clave: KLLAMAR }));
  sinEscribir('sin tipo no escribe', post({ accion: 'hecho', fila: 2, clave: KLLAMAR }));
  const idem = hecho(6, 'algo ya hecho de prueba');
  chequear('Hecho sobre algo ya hecho no es un error (se toca dos veces desde dos teléfonos)', idem.ok === true && escrituras.length === 1 && escrituras[0].rango === "'Recordatorios'!E6", JSON.stringify(idem).slice(0, 150));
  reiniciar();
  const unaSola = hecho(3, KVERD);
  chequear('cada pedido escribe UNA sola celda: ninguna otra fila ni columna cambió',
    unaSola.ok === true && escrituras.length === 1 && JSON.stringify(filasRec.map((f, i) => i === 2 ? f.slice(0, 4) : f)) === JSON.stringify(nuevasFilas().map((f, i) => i === 2 ? f.slice(0, 4) : f)) && filasRec[2][4] === 'Hecho', JSON.stringify(filasRec[2]));

  // --- qué recordatorios llegan a Tareas ---
  reiniciar();
  const rg = JSON.parse(GT.doGet({ parameter: { formato: 'json', pin: PIN } }).getContent());
  chequear('el estado trae recordatorios con fila, qué, día, hora y clave, solo los pendientes (ni hechos, ni cancelados, ni delegados)',
    rg.ok === true && Array.isArray(rg.estado.recordatorios) && rg.estado.recordatorios.length === 3 &&
    rg.estado.recordatorios.every(x => Object.keys(x).sort().join() === 'clave,dia,fila,hora,que') &&
    JSON.stringify(rg.estado.recordatorios.map(x => x.fila)) === JSON.stringify([2, 3, 7]), JSON.stringify(rg.estado.recordatorios));
  chequear('al teléfono van los mails y los números largos tapados; la fila y la clave no se tocan',
    !/@|ejemplo\.com|099123456/.test(rg.estado.recordatorios[2].que) && rg.estado.recordatorios[2].fila === 7 && /099123456/.test(rg.estado.recordatorios[2].clave), JSON.stringify(rg.estado.recordatorios[2]));
  chequear('la forma del estado es la 6', GT.FORMA_ESTADO === 6 && rg.estado.forma === 6, 'forma ' + rg.estado.forma);
  const conRespuesta = GT.construirEstado({ panelValores: [['Actividad', 'Edición', 'Cupo', 'Anotados', 'Quedan', 'Estado']], panelFormulas: [[]], hojas: {},
    extras: { Recordatorios: filasRec }, respuestas: { [KLLAMAR]: { texto: 'sí', cuando: AHORA.toISOString() } } }, AHORA);
  chequear('lo que Leo ya respondió desde la app no figura en Tareas: lo hace Claude',
    conRespuesta.recordatorios.map(x => x.clave).indexOf(KLLAMAR) === -1 && conRespuesta.recordatorios.length === 2, JSON.stringify(conRespuesta.recordatorios.map(x => x.clave)));
}

console.log('\n--- Tareas: el To Do de Microsoft (la parte pura) ---');
{
  const hoy = new Date(2026, 11, 2, 10, 0);   // la comparación es contra el día que se le da: acá no importa cuál es hoy
  const g = (dia) => ({ dateTime: dia + 'T03:00:00.0000000', timeZone: 'UTC' });
  chequear('el vencimiento en UTC se pasa a hora de Montevideo (03:00 UTC es la medianoche del mismo día; 02:00 UTC es el día anterior)',
    api.fechaDeVencimiento(g('2026-12-03')) === '03/12/2026' && api.fechaDeVencimiento({ dateTime: '2026-12-03T02:00:00.0000000', timeZone: 'UTC' }) === '02/12/2026' &&
    api.fechaDeVencimiento({ dateTime: '2027-01-01T01:30:00.0000000', timeZone: 'UTC' }) === '31/12/2026', '');
  chequear('si Graph ya lo manda en hora de Montevideo, el día es el que dice',
    api.fechaDeVencimiento({ dateTime: '2026-12-03T00:00:00.0000000', timeZone: 'America/Montevideo' }) === '03/12/2026', '');
  chequear('sin vencimiento o con basura, queda vacío',
    api.fechaDeVencimiento(null) === '' && api.fechaDeVencimiento(undefined) === '' && api.fechaDeVencimiento({}) === '' && api.fechaDeVencimiento({ dateTime: 'mañana' }) === '', '');
  chequear('buscarListaToDo encuentra «Clorofila» sin importar mayúsculas, acentos ni espacios, y no confunde otras',
    api.buscarListaToDo([{ id: 'a', displayName: 'Tareas' }, { id: 'b', displayName: '  CLOROFILA ' }]).id === 'b' &&
    api.buscarListaToDo([{ id: 'c', displayName: 'Clorofíla' }]).id === 'c' &&
    api.buscarListaToDo([{ id: 'd', displayName: 'Clorofila 2' }, { id: 'e', displayName: 'Mi clorofila' }]) === null && api.buscarListaToDo([]) === null && api.buscarListaToDo(undefined) === null, '');
  const t = (id, title, dia, importance, status) => ({ id, title, status: status || 'notStarted', importance: importance || 'normal', dueDateTime: dia ? g(dia) : null });
  const crudas = [t('id-normal-sin', 'Normal sin fecha de prueba', null), t('id-futura-1', 'Futura de prueba', '2026-12-09'),
    t('id-vencida-1', 'Vencida hace poco de prueba', '2026-12-01'), t('id-hecha-001', 'Ya completada de prueba', '2026-12-01', 'normal', 'completed'),
    t('id-import-sin', 'Importante sin fecha de prueba', null, 'high'), t('id-vencida-2', 'Vencida hace mucho de prueba', '2026-11-20'),
    t('id-sintitulo', '   ', '2026-12-01'), t('id-hoy-0001', 'Vence hoy de prueba', '2026-12-02'), t('id-import-fut', 'Importante futura de prueba', '2026-12-05', 'high')];
  const copiaCrudas = JSON.stringify(crudas);
  const armadas = api.armarToDo(crudas, hoy);
  chequear('armarToDo deja afuera las completadas y las de título vacío',
    armadas.length === 7 && !armadas.some(x => /completada|sintitulo/.test(x.titulo + x.id)), JSON.stringify(armadas.map(x => x.titulo)));
  chequear('las ordena: importantes y vencidas primero (por fecha), después por vencimiento, sin fecha al final',
    JSON.stringify(armadas.map(x => x.titulo)) === JSON.stringify(['Vencida hace mucho de prueba', 'Vencida hace poco de prueba', 'Importante futura de prueba',
      'Importante sin fecha de prueba', 'Vence hoy de prueba', 'Futura de prueba', 'Normal sin fecha de prueba']),
    JSON.stringify(armadas.map(x => x.titulo)));
  chequear('cada tarea trae solo id, título, vence (dd/mm/aaaa) e importance',
    armadas.every(x => Object.keys(x).sort().join() === 'id,importance,titulo,vence') && armadas[0].vence === '20/11/2026' && armadas[0].importance === 'normal' && armadas[2].importance === 'high' && armadas[6].vence === '', JSON.stringify(armadas[0]));
  chequear('armarToDo no toca lo que recibe', JSON.stringify(crudas) === copiaCrudas, 'la lista cambió');
  const tapadas = api.armarToDo([t('id-con-mail-1', 'Escribir a mengana@ejemplo.com por el menú', null), t('id-con-cel-01', 'Llamar al 099 123 456 y comprar 12 huevos', null)], hoy);
  chequear('los mails y los números largos se tapan en los títulos (quedan guardados en el teléfono); un número corto no',
    !/@|ejemplo\.com|099 123/.test(JSON.stringify(tapadas)) && tapadas[0].titulo === 'Escribir a … por el menú' && /comprar 12 huevos/.test(tapadas[1].titulo), JSON.stringify(tapadas));
  chequear('sin tareas, o con basura en la lista, devuelve una lista vacía y no rompe',
    api.armarToDo(undefined, hoy).length === 0 && api.armarToDo([null, {}, { id: 'x' }, { title: 'sin id' }], hoy).length === 0, '');
}

console.log('\n--- Tareas: el To Do de Microsoft (con Graph de mentira) ---');
{
  const { crear, cargarCon } = require('./entorno-google.js');
  const PIN = '577215';
  const AUT = 'https://login.microsoftonline.com/common/oauth2/v2.0';
  const GRAPH = 'https://graph.microsoft.com/v1.0';
  const pedidos = [];
  let guion = {};
  const respuesta = (codigo, cuerpo) => ({ getResponseCode: () => codigo, getContentText: () => (typeof cuerpo === 'string' ? cuerpo : JSON.stringify(cuerpo)) });
  const sheetsT = { Spreadsheets: { get: Sheets.Spreadsheets.get, Values: Sheets.Spreadsheets.Values } };
  const montar = () => {
    const ent = crear({ sheetsFalso: sheetsT });
    ent.Logger = { log: (t) => registro.push(String(t)) };
    ent.UrlFetchApp = { fetch: (url, o) => {
      pedidos.push({ url, metodo: String((o && o.method) || 'get').toLowerCase(), o: o || {} });
      const quien = Object.keys(guion).filter(k => new RegExp(k).test(url) && new RegExp('^' + (guion[k].metodo || 'get') + '$').test(String((o && o.method) || 'get').toLowerCase()))[0];
      if (!quien) return respuesta(500, {});
      const r = guion[quien];
      return typeof r.resp === 'function' ? r.resp(url, o) : respuesta(r.codigo || 200, r.resp);
    } };
    const G = cargarCon(ent);
    ent.PropertiesService.getScriptProperties().setProperty('PIN_HASH', G.hashPin(PIN));
    return { ent, G, props: ent.PropertiesService.getScriptProperties() };
  };
  const registro = [];
  const sinPedidos = () => { pedidos.length = 0; registro.length = 0; };
  const hoyM = new Date(2026, 11, 2, 10, 0);
  const dueEn = (dia) => ({ dateTime: dia + 'T00:00:00.0000000', timeZone: 'America/Montevideo' });
  const LISTAS = { value: [{ id: 'LISTA-OTRA-0001', displayName: 'Personal' }, { id: 'LISTA-CLORO-0001', displayName: 'Clorofila' }] };
  const TAREAS = { value: [
    { id: 'TAREA-VIEJA-0001', title: 'Renovar el seguro de prueba', status: 'notStarted', importance: 'high', dueDateTime: dueEn('2026-11-25') },
    { id: 'TAREA-MAIL-00001', title: 'Escribir a mengana@ejemplo.com', status: 'notStarted', importance: 'normal', dueDateTime: dueEn('2026-12-03') }] };
  const conectado = (extra) => Object.assign({
    [AUT + '/token']: { metodo: 'post', resp: { access_token: 'ACCESO-1', refresh_token: 'REFRESCO-1', expires_in: 3600 } },
    [GRAPH + '/me/todo/lists\\?']: { resp: LISTAS },
    ['/lists/LISTA-CLORO-0001/tasks\\?']: { resp: TAREAS }
  }, extra || {});

  // --- sin conectar ---
  {
    sinPedidos(); guion = conectado();
    const { G } = montar();
    const r = G.leerToDo_(hoyM);
    chequear('sin sesión de Microsoft devuelve {conectado:false} y no pide nada por la red', JSON.stringify(r) === '{"conectado":false}' && pedidos.length === 0, JSON.stringify(r) + ' pedidos: ' + pedidos.length);
  }
  // --- leer ---
  {
    sinPedidos(); guion = conectado();
    const { G, props } = montar();
    props.setProperty('TODO_REFRESH_TOKEN', 'REFRESCO-0');
    const r = G.leerToDo_(hoyM);
    chequear('con sesión trae las tareas de la lista Clorofila, ordenadas, con los títulos tapados',
      Object.keys(r).join() === 'tareas' && r.tareas.length === 2 && r.tareas[0].titulo === 'Renovar el seguro de prueba' && r.tareas[0].vence === '25/11/2026' && r.tareas[0].importance === 'high' &&
      r.tareas[1].titulo === 'Escribir a …' && !/@/.test(JSON.stringify(r)), JSON.stringify(r));
    const gets = pedidos.filter(p => /\/tasks\?/.test(p.url));
    chequear('pide solo la lista Clorofila y solo las no completadas, con la hora de Montevideo',
      gets.length === 1 && /LISTA-CLORO-0001/.test(gets[0].url) && !/LISTA-OTRA/.test(pedidos.map(p => p.url).join()) && /status%20ne%20'completed'/.test(gets[0].url) &&
      /America\/Montevideo/.test(gets[0].o.headers.Prefer) && /^Bearer ACCESO-1$/.test(gets[0].o.headers.Authorization), JSON.stringify(gets.map(p => p.url)));
    chequear('el token nuevo se guarda cuando Microsoft devuelve uno distinto, y el de acceso se reusa sin volver a pedirlo',
      props.getProperty('TODO_REFRESH_TOKEN') === 'REFRESCO-1' && (G.leerToDo_(hoyM), pedidos.filter(p => /\/token$/.test(p.url)).length === 1), props.getProperty('TODO_REFRESH_TOKEN'));
    const pedidoToken = pedidos.filter(p => /\/token$/.test(p.url))[0];
    chequear('el pedido de renovación usa el cliente público, el refresh_token y el alcance pedido',
      pedidoToken.o.payload.client_id === '14d82eec-204b-4c2f-b7e8-296a70dab67e' && pedidoToken.o.payload.grant_type === 'refresh_token' && pedidoToken.o.payload.refresh_token === 'REFRESCO-0' && pedidoToken.o.payload.scope === 'Tasks.ReadWrite offline_access', JSON.stringify(pedidoToken.o.payload));
  }
  // --- fallas: la app sigue ---
  const ERR = '{"tareas":[],"error":"No pude leer el To Do."}';
  [
    ['Microsoft rechaza la sesión', conectado({ [AUT + '/token']: { metodo: 'post', codigo: 400, resp: { error: 'invalid_grant' } } }), ERR],
    ['la lista de tareas da error 500', conectado({ ['/lists/LISTA-CLORO-0001/tasks\\?']: { codigo: 500, resp: {} } }), ERR],
    ['las listas dan error 401', conectado({ [GRAPH + '/me/todo/lists\\?']: { codigo: 401, resp: {} } }), ERR],
    ['Microsoft devuelve basura', conectado({ ['/lists/LISTA-CLORO-0001/tasks\\?']: { resp: 'no es json' } }), '{"tareas":[]}'],
    ['se corta la red', conectado({ [GRAPH + '/me/todo/lists\\?']: { resp: () => { throw new Error('DNS error'); } } }), ERR]
  ].forEach(([nombre, g, esperado]) => {
    sinPedidos(); guion = g;
    const { G, props } = montar();
    props.setProperty('TODO_REFRESH_TOKEN', 'REFRESCO-0');
    let r, tiro = '';
    try { r = JSON.stringify(G.leerToDo_(hoyM)); } catch (e) { tiro = e.message; }
    chequear('si falla (' + nombre + ') no tira: devuelve la lista vacía y el aviso', !tiro && r === esperado, tiro || r);
  });
  {
    sinPedidos(); guion = conectado({ [GRAPH + '/me/todo/lists\\?']: { resp: { value: [{ id: 'X', displayName: 'Personal' }] } } });
    const { G, props } = montar(); props.setProperty('TODO_REFRESH_TOKEN', 'REFRESCO-0');
    const r = G.leerToDo_(hoyM);
    chequear('si no existe la lista Clorofila lo dice, sin tirar', r.tareas.length === 0 && /No encuentro la lista Clorofila/.test(r.error), JSON.stringify(r));
    const entSin = crear({ sheetsFalso: sheetsT }); const Gs = cargarCon(entSin);
    entSin.PropertiesService.getScriptProperties().setProperty('TODO_REFRESH_TOKEN', 'x');
    chequear('sin UrlFetchApp (falta el permiso) tampoco rompe', JSON.stringify(Gs.leerToDo_(hoyM)) === ERR, JSON.stringify(Gs.leerToDo_(hoyM)));
  }
  // --- conectar ---
  {
    sinPedidos(); guion = { [AUT + '/devicecode']: { metodo: 'post', resp: { user_code: 'ABCD1234', device_code: 'CODIGO-DISPOSITIVO', expires_in: 900, interval: 5, verification_uri: 'https://microsoft.com/devicelogin' } },
      [AUT + '/token']: { metodo: 'post', resp: { error: 'authorization_pending' } } };
    const { G, props } = montar();
    G.conectarToDo();
    const pd = pedidos[0];
    chequear('conectarToDo pide el código con el cliente público y el alcance Tasks.ReadWrite offline_access',
      /devicecode$/.test(pd.url) && pd.o.payload.client_id === '14d82eec-204b-4c2f-b7e8-296a70dab67e' && pd.o.payload.scope === 'Tasks.ReadWrite offline_access', JSON.stringify(pd));
    chequear('guarda el device_code en las propiedades y escribe el código y la dirección en el registro, para que Leo lo tipee',
      props.getProperty('TODO_DEVICE_CODE') === 'CODIGO-DISPOSITIVO' && registro.some(l => /ABCD1234/.test(l)) && registro.some(l => /microsoft\.com\/devicelogin/.test(l)), registro.join(' | '));
    chequear('no escribe el device_code en el registro', !registro.some(l => /CODIGO-DISPOSITIVO/.test(l)), registro.join(' | '));
    sinPedidos();
    G.terminarToDo();
    chequear('terminarToDo sin que Leo haya escrito el código todavía avisa y no guarda ninguna sesión',
      !props.getProperty('TODO_REFRESH_TOKEN') && props.getProperty('TODO_DEVICE_CODE') === 'CODIGO-DISPOSITIVO' && registro.some(l => /Todavía no/.test(l)), registro.join(' | '));
    guion = { [AUT + '/token']: { metodo: 'post', resp: { access_token: 'A', refresh_token: 'REFRESCO-NUEVO', expires_in: 3600 } } };
    sinPedidos();
    G.terminarToDo();
    const pt = pedidos[0];
    chequear('terminarToDo canjea el código y guarda el refresh_token; el device_code se borra',
      props.getProperty('TODO_REFRESH_TOKEN') === 'REFRESCO-NUEVO' && !props.getProperty('TODO_DEVICE_CODE') &&
      pt.o.payload.grant_type === 'urn:ietf:params:oauth:grant-type:device_code' && pt.o.payload.device_code === 'CODIGO-DISPOSITIVO', JSON.stringify(pt.o.payload));
    chequear('y no escribe el refresh_token en el registro', !registro.some(l => /REFRESCO-NUEVO/.test(l)), registro.join(' | '));
    let sinCodigo = '';
    try { montar().G.terminarToDo(); } catch (e) { sinCodigo = e.message; }
    chequear('terminarToDo sin haber pedido el código antes dice qué hacer', /conectarToDo/.test(sinCodigo), sinCodigo);
  }
  // --- tachar desde la app: doPost ---
  {
    sinPedidos();
    const patch = (cod) => ({ [GRAPH + '/me/todo/lists/LISTA-CLORO-0001/tasks/[A-Za-z0-9_=-]+$']: { metodo: 'patch', codigo: cod || 200, resp: { id: 'x' } } });
    guion = conectado(patch());
    const { G, props } = montar(); props.setProperty('TODO_REFRESH_TOKEN', 'REFRESCO-0');
    const post = (cuerpo, pin) => JSON.parse(G.doPost({ postData: { contents: JSON.stringify(Object.assign({ pin: pin === undefined ? PIN : pin }, cuerpo)) } }).getContent());
    const parches = () => pedidos.filter(p => p.metodo === 'patch');
    const ok = post({ accion: 'hecho', tipo: 'todo', id: 'TAREA-VIEJA-0001' });
    chequear('hecho sobre una tarea del To Do hace un PATCH con status completed, sobre la lista Clorofila',
      ok.ok === true && parches().length === 1 && parches()[0].url === GRAPH + '/me/todo/lists/LISTA-CLORO-0001/tasks/TAREA-VIEJA-0001' &&
      JSON.parse(parches()[0].o.payload).status === 'completed' && /^Bearer ACCESO-1$/.test(parches()[0].o.headers.Authorization), JSON.stringify(parches().map(p => [p.url, p.o.payload])));
    chequear('y devuelve el estado nuevo, con el To Do releído', ok.ok && !!ok.estado.todo && ok.estado.forma === G.FORMA_ESTADO && !!ok.estado.agenda, JSON.stringify(ok).slice(0, 200));
    sinPedidos();
    const re = post({ accion: 'reabrir', tipo: 'todo', id: 'TAREA-VIEJA-0001' });
    chequear('reabrir (Deshacer) hace PATCH con status notStarted', re.ok === true && parches().length === 1 && JSON.parse(parches()[0].o.payload).status === 'notStarted', JSON.stringify(parches().map(p => p.o.payload)));
    sinPedidos();
    // Pasar para otro día (22/12).
    const enDias = (n) => { const f = new Date(); f.setHours(0, 0, 0, 0); f.setDate(f.getDate() + n); const d2 = x => ('0' + x).slice(-2); return [d2(f.getDate()), d2(f.getMonth() + 1), f.getFullYear()]; };
    const sem = enDias(7), mv = post({ accion: 'mover', tipo: 'todo', id: 'TAREA-VIEJA-0001', dia: sem.join('/') });
    chequear('mover cambia solo el vencimiento, al día pedido y en hora de Montevideo', mv.ok === true && parches().length === 1 &&
      parches()[0].o.payload === JSON.stringify({ dueDateTime: { dateTime: sem[2] + '-' + sem[1] + '-' + sem[0] + 'T00:00:00', timeZone: 'America/Montevideo' } }), JSON.stringify(parches().map(p => p.o.payload)));
    sinPedidos();
    [undefined, '', null, 20270101, ['01/01/2027'], '1/1/2027', '31/02/2027', '45/13/2027', enDias(-1).join('/'), enDias(400).join('/'), 'mañana'].forEach(dia => {
      const r = post({ accion: 'mover', tipo: 'todo', id: 'TAREA-VIEJA-0001', dia });
      chequear('un día que no sirve (' + JSON.stringify(dia) + ') no toca el To Do', r.ok === false && /Ese día no sirve/.test(r.error) && pedidos.length === 0, JSON.stringify(r).slice(0, 120));
    });
    chequear('hoy sirve como día nuevo', post({ accion: 'mover', tipo: 'todo', id: 'TAREA-VIEJA-0001', dia: enDias(0).join('/') }).ok === true, '');
    sinPedidos();
    chequear('mover un recordatorio de la planilla no existe', post({ accion: 'mover', tipo: 'recordatorio', fila: 2, clave: 'x', dia: sem.join('/') }).ok === false && pedidos.length === 0, '');
    ['', undefined, null, 'x', '../me/todo/lists', 'TAREA/OTRA/COSA-1', 'TAREA?x=1&y=2', 'TAREA CON ESPACIO', 'TAREA-VIEJA-0001\n', 'a'.repeat(401), 12345678, ['TAREA-VIEJA-0001'], { id: 'TAREA-VIEJA-0001' }].forEach(id => {
      const r = post({ accion: 'hecho', tipo: 'todo', id });
      chequear('un id inválido (' + String(JSON.stringify(id)).slice(0, 30) + ') no toca el To Do', r.ok === false && parches().length === 0, JSON.stringify(r).slice(0, 120));
    });
    chequear('ni siquiera se pidió el token o la lista con un id inválido', pedidos.length === 0, pedidos.map(p => p.url).join());
    const mal = post({ accion: 'hecho', tipo: 'todo', id: 'TAREA-VIEJA-0001' }, '000000');
    chequear('con el PIN equivocado no hay ningún pedido a Microsoft', mal.ok === false && pedidos.length === 0, JSON.stringify(mal));
    // una lista Clorofila que no existe: no se parcha nada
    sinPedidos();
    guion = conectado(Object.assign(patch(), { [GRAPH + '/me/todo/lists\\?']: { resp: { value: [{ id: 'LISTA-OTRA-0001', displayName: 'Personal' }] } } }));
    const m2 = montar(); m2.props.setProperty('TODO_REFRESH_TOKEN', 'REFRESCO-0');
    const r2 = JSON.parse(m2.G.doPost({ postData: { contents: JSON.stringify({ pin: PIN, accion: 'hecho', tipo: 'todo', id: 'TAREA-VIEJA-0001' }) } }).getContent());
    chequear('sin la lista Clorofila no se parcha nada (nunca una tarea de otra lista)', r2.ok === false && parches().length === 0 && /No encuentro la lista Clorofila/.test(r2.error), JSON.stringify(r2));
    // 404 y fallas
    sinPedidos();
    guion = conectado(patch(404));
    const m3 = montar(); m3.props.setProperty('TODO_REFRESH_TOKEN', 'REFRESCO-0');
    const r3 = JSON.parse(m3.G.doPost({ postData: { contents: JSON.stringify({ pin: PIN, accion: 'hecho', tipo: 'todo', id: 'TAREA-AJENA-0001' }) } }).getContent());
    chequear('una tarea que no está en la lista (404) da un aviso y la app sigue', r3.ok === false && /ya no está en la lista Clorofila/.test(r3.error), JSON.stringify(r3));
    guion = conectado(patch(500));
    const m4 = montar(); m4.props.setProperty('TODO_REFRESH_TOKEN', 'REFRESCO-0');
    const r4 = JSON.parse(m4.G.doPost({ postData: { contents: JSON.stringify({ pin: PIN, accion: 'hecho', tipo: 'todo', id: 'TAREA-VIEJA-0001' }) } }).getContent());
    chequear('si Microsoft falla (500) lo dice en castellano', r4.ok === false && /^No pude actualizar el To Do/.test(r4.error), JSON.stringify(r4));
    const m5 = montar();
    const r5 = JSON.parse(m5.G.doPost({ postData: { contents: JSON.stringify({ pin: PIN, accion: 'hecho', tipo: 'todo', id: 'TAREA-VIEJA-0001' }) } }).getContent());
    chequear('sin sesión de Microsoft dice que el To Do no está conectado', r5.ok === false && /El To Do no está conectado/.test(r5.error), JSON.stringify(r5));
  }
  // --- todo lo que sale a la red ---
  {
    const permitidos = /^https:\/\/(login\.microsoftonline\.com\/common\/oauth2\/v2\.0\/(devicecode|token)|graph\.microsoft\.com\/v1\.0\/me\/todo\/lists[^ ]*)$/;
    // pedidos de todas las corridas de arriba
    const fuera = pedidos.filter(p => !permitidos.test(p.url) || ['get', 'post', 'patch'].indexOf(p.metodo) === -1);
    chequear('todos los pedidos de esta prueba fueron a Microsoft, y solo get, post o patch (nunca delete)', fuera.length === 0 && pedidos.length > 0, JSON.stringify(fuera.map(p => p.metodo + ' ' + p.url)));
    sinPedidos(); guion = conectado(); const m = montar(); m.props.setProperty('TODO_REFRESH_TOKEN', 'R'); m.G.leerToDo_(hoyM);
    const sale = pedidos.map(p => p.metodo + ' ' + p.url.replace(/\?.*/, ''));
    chequear('leer el To Do solo hace get a las listas, get a las tareas de Clorofila y la renovación del token',
      sale.every(x => /^(post .*\/token|get .*\/me\/todo\/lists|get .*\/lists\/LISTA-CLORO-0001\/tasks)$/.test(x)), sale.join(' | '));
  }
  // --- doGet manda estado.todo ---
  {
    sinPedidos(); guion = conectado();
    const { G, props } = montar(); props.setProperty('TODO_REFRESH_TOKEN', 'REFRESCO-0');
    const r = JSON.parse(G.doGet({ parameter: { formato: 'json', pin: PIN } }).getContent());
    chequear('doGet manda estado.todo con las tareas', r.ok === true && r.estado.todo.tareas.length === 2, JSON.stringify(r).slice(0, 200));
    sinPedidos(); guion = conectado({ [AUT + '/token']: { metodo: 'post', codigo: 400, resp: { error: 'invalid_grant' } } });
    const m = montar(); m.props.setProperty('TODO_REFRESH_TOKEN', 'REFRESCO-0');
    const r2 = JSON.parse(m.G.doGet({ parameter: { formato: 'json', pin: PIN } }).getContent());
    chequear('si el To Do falla, doGet responde bien igual, con todo lo demás y el aviso', r2.ok === true && r2.estado.todo.error === 'No pude leer el To Do.' && r2.estado.ediciones.length > 0, JSON.stringify(r2).slice(0, 200));
    const m3 = montar();
    const r3 = JSON.parse(m3.G.doGet({ parameter: { formato: 'json', pin: PIN } }).getContent());
    chequear('sin conectar, doGet manda {conectado:false}', r3.ok === true && JSON.stringify(r3.estado.todo) === '{"conectado":false}', JSON.stringify(r3.estado.todo));
  }
}

console.log('\n' + (fallas === 0 ? 'LECTURA VERIFICADA' : fallas + ' FALLAS'));
process.exit(fallas ? 1 : 0);
