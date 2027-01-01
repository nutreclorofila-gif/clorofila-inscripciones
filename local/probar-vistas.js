// Pasa un estado por las cuatro solapas y comprueba que ninguna explota.
// Importa porque la página publicada y el Apps Script se despliegan por separado:
// la página tiene que aguantar un backend más viejo, o Leo abre la app y ve una
// pantalla en blanco sin saber por qué.
const fs = require('fs'), path = require('path');
const base = path.join(__dirname, '..');

const { cargarUI } = require('./ui.js');

let fallas = 0, corridos = 0;
function correr(nombre, fn) {
  corridos++;
  try {
    const html = fn();
    if (typeof html !== 'string') throw new Error('no devolvió HTML sino ' + typeof html);
    if (/undefined|NaN|\[object Object\]/.test(html)) {
      throw new Error('quedó un "' + html.match(/undefined|NaN|\[object Object\]/)[0] + '" a la vista');
    }
    console.log('  ok    ' + nombre + '  (' + html.length + ' caracteres)');
  } catch (e) {
    fallas++;
    console.log('  FALLA ' + nombre + '\n        ' + e.message);
  }
}

function probarEstado(titulo, estado) {
  console.log('\n--- ' + titulo + ' ---');
  const ui = cargarUI(estado);
  correr('solapa Inicio',  () => ui.vistaInicio());
  correr('solapa Cupos',   () => ui.vistaCupos());
  correr('solapa Plata',   () => ui.vistaPlata());
  correr('solapa Gente',   () => ui.vistaGente(''));
  correr('solapa Alertas', () => ui.vistaAlertas());

  // El buscador tiene que filtrar de verdad: si devuelve lo mismo con cualquier
  // texto, Leo escribe un nombre, ve la lista entera y cree que la app no anda.
  corridos++;
  const todos = ui.vistaGente('');
  const nada = ui.vistaGente('zqxjkbwv');
  const cuantos = (h) => (h.match(/class="persona"/g) || []).length;
  if (cuantos(nada) === 0 && (cuantos(todos) > 0 || titulo.indexOf('vacía') !== -1)) {
    console.log('  ok    el buscador filtra  (' + cuantos(todos) + ' -> 0)');
  } else {
    fallas++;
    console.log('  FALLA el buscador no filtra: ' + cuantos(todos) + ' personas con texto vacío, ' +
                cuantos(nada) + ' buscando algo que no existe');
  }

  // El buscador tiene que aguantar cómo escribe la gente de verdad.
  const buscar = [
    ['sin acento encuentra con acento', 'Úrsula Méndez', '098765110', 'ursula', true],
    ['el apellido solo', 'Úrsula Méndez', '098765110', 'mendez', true],
    ['las palabras en cualquier orden', 'Úrsula Méndez', '098765110', 'mendez ursula', true],
    ['la ñ', 'Ana Núñez', '091234567', 'nunez', true],
    ['la á, que es la más común acá', 'Tomás Rodríguez', '091234567', 'tomas', true],
    ['la Á con mayúscula', 'Álvaro Ángel', '091234567', 'alvaro angel', true],
    ['la é y la ó juntas', 'José Colón', '091234567', 'jose colon', true],
    ['el celular con espacios', 'Úrsula Méndez', '098765110', '098 765 110', true],
    ['el celular como viene de WhatsApp', 'Úrsula Méndez', '098765110', '+598 98 765 110', true],
    ['solo los últimos dígitos', 'Úrsula Méndez', '098765110', '765110', true],
    ['un celular cargado con el país', 'Úrsula Méndez', '59894561230', '094 561 230', true],
    ['otro celular NO coincide', 'Úrsula Méndez', '098765110', '091111111', false],
    ['otro nombre NO coincide', 'Úrsula Méndez', '098765110', 'pedro', false],
    ['quien no tiene celular no aparece por número', 'Sin Celular', '', '098765110', false]
  ];
  buscar.forEach(([nombre, quien, cel, q, esperado]) => {
    corridos++;
    const r = ui.coincideBusqueda(quien + ' x@y.com ' + cel, cel, q);
    if (r === esperado) console.log('  ok    buscador: ' + nombre);
    else { fallas++; console.log('  FALLA buscador: ' + nombre + ' — buscando ' + JSON.stringify(q) +
                                 ' dio ' + r + ' y esperaba ' + esperado); }
  });

  // Esa lista se pega en el grupo o se le manda a la cocina.
  corridos++;
  const edCopia = {
    titulo: 'Taller de tapeo', subtitulo: '18/09/2026', anotados: 3, cupo: 12,
    personas: [
      { nombre: 'Ana', estadoPago: 'completo', saldo: 0 },
      { nombre: 'Beto', estadoPago: 'parcial', saldo: 9200 },
      { nombre: '', estadoPago: 'sin_pago', saldo: 0 }
    ]
  };
  ui.copiarLista(edCopia, { textContent: '' });
  const copiado = ui.verCopiado() || '';
  const problemas = [];
  if (!/Ana/.test(copiado) || !/Beto/.test(copiado)) problemas.push('faltan nombres');
  if (/\$/.test(copiado) || /Debe|Pagó|Sin pago/.test(copiado)) problemas.push('lleva el estado de pago');
  if (!/Taller de tapeo/.test(copiado) || !/3 de 12/.test(copiado)) problemas.push('falta el encabezado');
  if (!/\(sin nombre\)/.test(copiado)) problemas.push('se pierde el que no tiene nombre cargado');
  if (!problemas.length) console.log('  ok    la lista que se copia lleva nombres y no plata');
  else { fallas++; console.log('  FALLA copiar la lista: ' + problemas.join(', ') + '\n        quedó: ' + JSON.stringify(copiado)); }

  // El "en 8 días" de cada tarjeta: es lo que dice qué hay que mirar hoy.
  const comoElServidor = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).toISOString();
  const enDias = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return comoElServidor(d); };
  [[-30, 'ya pasó', 'ya'], [-1, 'ya pasó', 'ya'], [0, 'ES HOY', 'ya'], [1, 'es mañana', 'pronto'],
   [2, 'en 2 días', 'pronto'], [7, 'en 7 días', 'pronto'], [8, 'en 8 días', '']].forEach(([n, texto, clase]) => {
    corridos++;
    const r = ui.cuandoEs(enDias(n));
    if (r && r.texto === texto && r.clase === clase) console.log('  ok    cuándo es: ' + n + ' días -> "' + texto + '"');
    else { fallas++; console.log('  FALLA cuándo es: ' + n + ' días dio ' + JSON.stringify(r) + ', esperaba "' + texto + '"'); }
  });
  corridos++;
  if (ui.cuandoEs(null) === null && ui.cuandoEs('cualquier cosa') === null && ui.hora('no es fecha') === '') {
    console.log('  ok    sin fecha o con basura no rompe nada');
  } else { fallas++; console.log('  FALLA una fecha inválida no se maneja bien'); }

  // La plata no puede aparecer en lo primero que se ve. La app se abre en el
  // local y en la calle, con gente al lado.
  corridos++;
  // Desde el 14/11 la portada es Inicio (sin la tira de totales); Cupos sigue sin montos.
  const barra = ui.vistaInicio();
  const cupos = ui.vistaCupos();
  const montos = (h) => (h.match(/\$\s?[\d.]+/g) || []);
  if (montos(barra).length === 0 && montos(cupos).length === 0) {
    console.log('  ok    no hay ningún monto en la portada');
  } else {
    fallas++;
    console.log('  FALLA se ve plata en la portada: Inicio ' + JSON.stringify(montos(barra)) +
                ', solapa Cupos ' + JSON.stringify(montos(cupos)));
  }

  // Y tampoco con alertas altas que hablan de plata: esas se muestran arriba de
  // Cupos, así que su detalle no puede llevar montos.
  corridos++;
  const conAlertas = JSON.parse(JSON.stringify(estado));
  conAlertas.alertas = [
    { nivel:'alta', tipo:'sin_verificar', edicion:'X', conPlata:true,
      texto:'Fulana: hay un pago sin verificar',
      detalle:'La planilla dice "no" y esos $ 2.600 están sumando al cobrado.' },
    { nivel:'alta', tipo:'precio_viejo', edicion:'', conPlata:true,
      texto:'El precio del curso que usa la app quedó viejo',
      detalle:'La mayoría paga $ 13.500 pero la app calcula contra $ 12.200.' },
    { nivel:'alta', tipo:'formula', edicion:'Y', conPlata:false,
      texto:'No se pudo leer cómo cuenta "Y"',
      detalle:'La fórmula cuenta lo que dice B2, pero esta es la fila 5.' },
    // Sin la marca: es lo que manda el Apps Script que todavía está desplegado.
    { nivel:'alta', tipo:'sin_verificar', edicion:'Z',
      texto:'Zutano: hay un pago sin verificar',
      detalle:'Esos $ 5.400 están sumando al cobrado.' }
  ];
  const ui2 = cargarUI(conAlertas);
  const cupos2 = ui2.vistaInicio();
  const m2 = montos(cupos2);
  if (m2.length === 0 && /pago sin verificar/.test(cupos2) && /fila 5/.test(cupos2)) {
    console.log('  ok    las alertas altas se ven en la portada, pero sin los montos');
  } else {
    fallas++;
    console.log('  FALLA montos en la portada: ' + JSON.stringify(m2) +
                (/fila 5/.test(cupos2) ? '' : ' — y se perdió el detalle de las que no hablan de plata'));
  }

  // El aviso de "se anotó gente" también se ve en la portada: sin montos.
  corridos++;
  const uiN = cargarUI(estado, {
    desde: Date.now() - 26 * 60 * 60 * 1000,
    gente: [{ nombre: 'Fulana', edicion: 'X' }, { nombre: 'Mengano', edicion: 'X' },
            { nombre: 'Zutano', edicion: 'X' }, { nombre: 'Perengano', edicion: 'X' }]
  });
  const banner = uiN.avisoDeNovedades();
  if (/Se anotaron 4 personas/.test(banner) && /y 1 más/.test(banner) && montos(banner).length === 0
      && /desde hace 1 día/.test(banner)) {
    console.log('  ok    avisa quién se anotó, sin montos y sin listar a todos');
  } else {
    fallas++;
    console.log('  FALLA el aviso de novedades quedó: ' + banner);
  }

  corridos++;
  if (cargarUI(estado, null).avisoDeNovedades() === '' &&
      cargarUI(estado, { desde: Date.now(), gente: [] }).avisoDeNovedades() === '') {
    console.log('  ok    si no se anotó nadie, no muestra nada');
  } else {
    fallas++;
    console.log('  FALLA muestra el aviso sin novedades');
  }

  // Pero tiene que seguir estando a un toque.
  corridos++;
  const conPlata = montos(ui.vistaPlata()).length;
  const hayPlata = (estado.ediciones || []).some(e => e.recaudado > 0);
  if (!hayPlata || conPlata > 0) {
    console.log('  ok    la solapa Plata sigue mostrando los montos (' + conPlata + ')');
  } else {
    fallas++;
    console.log('  FALLA se escondió la plata también en la solapa Plata');
  }

  // Y tiene que encontrar a alguien concreto.
  const alguien = (estado.ediciones || []).flatMap(e => e.personas || [])[0];
  if (alguien && alguien.nombre) {
    corridos++;
    const buscado = ui.vistaGente(alguien.nombre.split(' ')[0]);
    if (cuantos(buscado) >= 1 && cuantos(buscado) < cuantos(todos)) {
      console.log('  ok    buscar un nombre lo encuentra  (' + cuantos(buscado) + ' de ' + cuantos(todos) + ')');
    } else {
      fallas++;
      console.log('  FALLA buscar un nombre dio ' + cuantos(buscado) + ' de ' + cuantos(todos));
    }
  }
}

const archivo = process.argv[2];
if (archivo) {
  const d = JSON.parse(fs.readFileSync(archivo, 'utf8'));
  probarEstado('Datos vivos del backend que está desplegado', d.estado || d);
} else {
  const { cargar } = require('./cargar.js');
  const G = cargar();
  const fixture = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixture.json'), 'utf8'));
  probarEstado('Backend nuevo (el de este repo)', G.construirEstado(fixture, new Date(2026, 8, 9, 15, 30)));

  // Lo que de verdad llega al teléfono: doGet recorta el comprobante, los mails de
  // las gift cards y otros datos que la pantalla no muestra. Si alguna solapa los
  // usara, acá quedaría un "undefined" a la vista.
  if (typeof G.paraElTelefono !== 'function') {
    fallas++; corridos++;
    console.log('\n--- Lo que manda doGet, recortado ---\n  FALLA no existe paraElTelefono en Codigo.gs');
  } else {
    const entero = G.construirEstado(fixture, new Date(2026, 8, 9, 15, 30));
    const recortado = G.paraElTelefono(entero);
    probarEstado('Lo que manda doGet, recortado', recortado);
    // Más fuerte que "no explota": las cuatro solapas tienen que salir idénticas
    // con y sin el recorte. Si difieren, se sacó algo que la pantalla sí mostraba.
    // Lo único que el recorte cambia a la vista, a propósito: los números largos de
    // las notas de los anulados («No ocupan cupo») se tapan.
    const enteroTapado = JSON.parse(JSON.stringify(entero));
    (enteroTapado.fueraDeCupo || []).forEach(f => { f.edicion = G.taparNumeros(f.edicion); });
    // Y los mails de los avisos, más los números de las notas de una visita (24/12).
    (enteroTapado.alertas || []).forEach(x => {
      x.texto = G.taparMails(x.texto); x.detalle = G.taparMails(x.detalle);
      if (x.tipo === 'pago_en_persona') x.detalle = G.taparNumeros(x.detalle);
    });
    const a = cargarUI(enteroTapado), b = cargarUI(recortado);
    const distintas = ['vistaCupos', 'vistaPlata', 'vistaGente', 'vistaAlertas'].filter(v => a[v]() !== b[v]());
    corridos++;
    if (distintas.length === 0) console.log('  ok    las cuatro solapas quedan idénticas con y sin el recorte');
    else { fallas++; console.log('  FALLA el recorte cambió lo que se ve en: ' + distintas.join(', ')); }
  }

  // Backend viejo: sin los campos que se agregaron después.
  const viejo = G.construirEstado(fixture, new Date(2026, 8, 9, 15, 30));
  delete viejo.espera; delete viejo.giftCards;
  (viejo.ediciones || []).forEach(e => (e.personas || []).forEach(p => { delete p.veces; delete p.whatsapp; }));
  probarEstado('Backend viejo: sin espera, sin gift cards, sin repetidores', viejo);

  // Planilla recién estrenada: todo vacío.
  probarEstado('Planilla vacía', G.construirEstado({ panelValores: [['Actividad','Edición','Cupo','Anotados','Quedan','Estado']], panelFormulas: [['','','','','','']], hojas: {}, extras: {} }, new Date()));
}

// El curso lleva solo el mes en el nombre. Para saber si ya pasó se toma el
// último día del mes, y eso está bien; pero la tarjeta usaba esa misma fecha
// para el "en N días" y para el orden: el curso de octubre decía "en 38 días"
// el 23/9 y quedaba abajo de un taller del 16/10.
console.log('\n--- El curso se cuenta y se ordena por cuándo empieza ---');
{
  const { cargar } = require('./cargar.js');
  const G = cargar();
  const MESES = ['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];
  const COMO_SE_DICE = ['enero','febrero','marzo','abril','mayo','junio','julio','agosto','setiembre','octubre','noviembre','diciembre'];
  // El día va fijo en el 20: desde el 17/12 un curso a más de tres semanas va en otra
  // sección, y con la fecha real esta prueba fallaba sola los primeros días de cada mes.
  const DeVerdad = Date, ahora = new Date();
  const hoy = new Date(ahora.getFullYear(), ahora.getMonth(), 20, 12);
  global.Date = class extends DeVerdad {
    constructor(...a) { if (a.length) super(...a); else super(hoy.getTime()); }
    static now() { return hoy.getTime(); }
  };
  const dd = (n) => (n < 10 ? '0' : '') + n;
  const conCurso = (mes) => {
    const curso = 'Curso de cocina — ' + MESES[mes.getMonth()] + ' ' + mes.getFullYear() + ' (Jueves 10-12h)';
    const taller = 'Taller de prueba — 16/' + dd(mes.getMonth() + 1) + '/' + mes.getFullYear();
    return G.construirEstado({
      panelValores: [['Actividad','Edición','Cupo','Anotados','Quedan','Estado'],
        ['Taller de prueba', taller, '12', '0', '12', 'Abierto'],
        ['Curso de cocina', curso, '15', '0', '15', 'Abierto']],
      panelFormulas: [['','','','','',''],
        ['','','',"=COUNTIF('Inscriptos Prueba'!K:K;B2)",'',''],
        ['','','',"=COUNTIF('Inscriptos Prueba'!K:K;B3)",'','']],
      hojas: { 'Inscriptos Prueba': [['nombre','email','celular','actividad','horario','medio','comprobante','monto','verif','fecha','Edición']] },
      extras: {}
    }, hoy);
  };
  const cuandoDelCurso = (html) => {
    const trozo = html.slice(html.indexOf('Curso de cocina'));
    const m = trozo.match(/class="cuando[^"]*">([^<]*)</);
    return m ? m[1] : '(sin cuándo)';
  };

  const siguiente = new Date(hoy.getFullYear(), hoy.getMonth() + 1, 1);
  const cupos = cargarUI(conCurso(siguiente)).vistaCupos();
  corridos++;
  if (cupos.indexOf('Curso de cocina') !== -1 && cupos.indexOf('Curso de cocina') < cupos.indexOf('Taller de prueba')) {
    console.log('  ok    el curso del mes que viene queda antes que un taller del 16 de ese mes');
  } else { fallas++; console.log('  FALLA el curso quedó después del taller del 16: se ordena por el fin de mes'); }
  corridos++;
  const esperado = 'en ' + COMO_SE_DICE[siguiente.getMonth()];
  if (cuandoDelCurso(cupos) === esperado) console.log('  ok    la tarjeta del curso dice "' + esperado + '"');
  else { fallas++; console.log('  FALLA la tarjeta del curso dice "' + cuandoDelCurso(cupos) + '" y esperaba "' + esperado + '"'); }

  const esteMes = cuandoDelCurso(cargarUI(conCurso(new Date(hoy.getFullYear(), hoy.getMonth(), 1))).vistaCupos());
  corridos++;
  if (esteMes === 'este mes') console.log('  ok    el curso de este mes dice "este mes", no cuántos días faltan para fin de mes');
  else { fallas++; console.log('  FALLA el curso de este mes dice "' + esteMes + '"'); }
  global.Date = DeVerdad;
}

// Una fila del Panel con el Cupo sin cargar ya no desaparece: la tarjeta tiene
// que mostrarla sin inventar números ("de null", "0 de más").
console.log('\n--- Tarjeta con el Cupo sin cargar ---');
{
  const { cargar } = require('./cargar.js');
  const G = cargar();
  const e = G.construirEstado({
    panelValores: [['Actividad','Edición','Cupo','Anotados','Quedan','Estado'],
      ['Taller de prueba', 'Taller de prueba — 20/12/2099', '', '1', '', 'Abierto']],
    panelFormulas: [['','','','','',''], ['','','',"=COUNTIF('Inscriptos Prueba'!K:K;B2)",'','']],
    hojas: { 'Inscriptos Prueba': [['nombre','email','celular','actividad','horario','medio','comprobante','monto','verif','fecha','Edición'],
      ['Ana','a@x.com','','','','','','2600','','','Taller de prueba — 20/12/2099']] },
    extras: {}
  }, new Date());
  const ui = cargarUI(e);
  const html = ui.vistaCupos();
  corridos++;
  if (!/null|de más|>Lleno</.test(html) && /Cupo sin cargar/.test(html)) console.log('  ok    la tarjeta dice "Cupo sin cargar" y no inventa lugares');
  else { fallas++; console.log('  FALLA la tarjeta con el cupo vacío quedó: ' + (html.match(/class="cifra">[\s\S]*?<\/div>/) || [html.slice(0, 300)])[0]); }
  if (e.ediciones[0]) ui.copiarLista(e.ediciones[0], { textContent: '' });
  const copiado = ui.verCopiado() || '';
  corridos++;
  if (!/null/.test(copiado) && /Ana/.test(copiado)) console.log('  ok    la lista copiada no dice "de null"');
  else { fallas++; console.log('  FALLA la lista copiada quedó: ' + JSON.stringify(copiado)); }
}

// El uso de todos los días: escribirle a alguien desde donde aparece, ver a
// quien espera y saber quién se anotó. Todo inventado, y pasado por el mismo
// recorte que doGet, que es lo que de verdad llega al teléfono.
console.log('\n--- Escribirle a la gente desde donde aparece ---');
{
  const { cargar } = require('./cargar.js');
  const G = cargar();
  const dd = (n) => (n < 10 ? '0' : '') + n;
  const haceDias = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return dd(d.getDate()) + '/' + dd(d.getMonth() + 1) + '/' + d.getFullYear(); };
  const ED = 'Taller de prueba — 20/12/2099';
  const HH = ['nombre','email','celular','actividad','horario','medio','comprobante','monto','verif','fecha','Edición'];
  const armar = (anotados, masEspera) => G.paraElTelefono(G.construirEstado({
    panelValores: [['Actividad','Edición','Cupo','Anotados','Quedan','Estado'],
      ['Taller de prueba', ED, '12', String(anotados), '', 'Abierto']],
    panelFormulas: [['','','','','',''], ['','','',"=COUNTIF('Inscriptos'!K:K;B2)",'','']],
    hojas: { 'Inscriptos': [HH,
      ['Carla Inventada', 'carla@ejemplo.com', '094000123', '', '', '', '', '', '', haceDias(2), ED],
      ['Dario Inventado', 'dario@ejemplo.com', '', '', '', 'Transferencia', '', '2600', '', '(ver Tikzet)', ED]
    ].concat(Array.from({ length: anotados - 2 }, (_, i) => ['Relleno' + i, 'r' + i + '@ejemplo.com', '', '', '', '', '', '2600', '', '', ED])) },
    extras: { 'Lista de espera': [['nombre','email','celular','Espera para'],
      ['Elsa Espera', 'elsa@ejemplo.com', '094000789', ED],
      ['Fabio Espera', 'fabio@ejemplo.com', '094000456', 'curso de los jueves, el que viene']].concat(masEspera || []) }
  }, new Date()));
  const est = armar(2);
  const ui = cargarUI(est);
  const chequeo = (nombre, cond, detalle) => {
    corridos++;
    if (cond) console.log('  ok    ' + nombre);
    else { fallas++; console.log('  FALLA ' + nombre + '\n        ' + detalle); }
  };
  const filas = (h) => h.match(/<div class="persona"[^>]*>/g) || [];
  const claves = (h) => filas(h).map(f => (f.match(/data-quien="([^"]*)"/) || [])[1]);
  const trozoDesde = (h, titulo) => {
    const i = h.indexOf(titulo);
    if (i === -1) return '';
    const fin = h.indexOf('class="seccion"', i);
    return h.slice(i, fin === -1 ? undefined : fin);
  };

  // 17/12: en Plata, los grupos sin anotados van juntos en un renglón; el curso
  // que ya empezó lleva el mes de su pestaña.
  {
    const base0 = est;
    const ed = (o) => Object.assign({}, base0.ediciones[0], { personas: [], pendientes: [], restricciones: [], vigente: true, saldo: 0, porVencer: 0 }, o);
    const pl = cargarUI(Object.assign({}, base0, { ediciones: [
      ed({ id: 'p1', subtitulo: 'Vacia Uno', edicion: 'Vacia Uno', anotados: 0, recaudado: 0 }),
      ed({ id: 'p2', subtitulo: 'Con Gente', edicion: 'Con Gente', anotados: 3, recaudado: 7800 }),
      ed({ id: 'p3', subtitulo: 'Martes 19-21h', edicion: 'Curso — Martes 19-21h', anotados: 13, recaudado: 161400, saldo: 4800, cobrando: true, vigente: false,
           regla: { hoja: 'Inscriptos Agosto 2026' } }),
      ed({ id: 'p4', subtitulo: 'Vacia Dos', edicion: 'Vacia Dos', anotados: 0, recaudado: 0 })] })).vistaPlata();
    const pe = trozoDesde(pl, 'Por edición');
    chequeo('en Plata, los grupos sin anotados van juntos en un renglón y no uno por uno con $ 0',
      /class="vacio-renglon">Sin anotados todavía: Vacia Uno · Vacia Dos</.test(pl) && !/<div class="nom">Vacia (Uno|Dos)</.test(pl) && /<div class="nom">Con Gente</.test(pe),
      pe.replace(/<[^>]+>/g, ' ').slice(0, 300));
    chequeo('en Plata, el curso que ya empezó dice de qué mes es',
      /<div class="nom">Curso de agosto · Martes 19-21h</.test(pl) && !/<div class="nom">Con Gente · /.test(pl), pe.replace(/<[^>]+>/g, ' ').slice(0, 300));
  }
  // En Plata, "Falta que paguen" es de donde sale el cobro: tocar a quien debe
  // tiene que abrir su WhatsApp, sin pasar por Cupos a buscarlo.
  const deben = trozoDesde(ui.vistaPlata(), 'Falta que paguen');
  chequeo('en Plata, cada persona de "Falta que paguen" se puede tocar',
    filas(deben).length > 0 && claves(deben).every(Boolean),
    filas(deben).length + ' filas, sin clave: ' + claves(deben).filter(k => !k).length);
  // En Gente se busca a quien escribió por WhatsApp: de ahí mismo se le contesta.
  const gente = ui.vistaGente('');
  chequeo('en Gente, cada persona se puede tocar',
    filas(gente).length === 2 && claves(gente).every(Boolean),
    filas(gente).length + ' filas, sin clave: ' + claves(gente).filter(k => !k).length);
  const deCarla = claves(deben)[0];
  chequeo('y es la misma clave que en Cupos: se abre en un lado y queda abierta en el otro',
    !!deCarla && claves(gente).indexOf(deCarla) !== -1, 'Plata ' + deCarla + ' / Gente ' + claves(gente).join(','));
  chequeo('sin tocar a nadie, no hay botones de contacto a la vista',
    !/wa\.me/.test(ui.vistaPlata()) && !/wa\.me/.test(gente), 'aparecieron solos');
  ui.abrirContacto(deCarla);
  chequeo('al tocar a quien debe, aparece su WhatsApp en Plata',
    /wa\.me\/59894000123/.test(ui.vistaPlata()), trozoDesde(ui.vistaPlata(), 'Falta que paguen').slice(0, 300));
  chequeo('y también en Gente',
    /wa\.me\/59894000123/.test(ui.vistaGente('carla')), ui.vistaGente('carla').slice(0, 300));

  // La lista de espera: lo que no se pudo atar a una fecha se veía en ningún
  // lado; lo que sí, solo adentro de su tarjeta.
  const cupos = ui.vistaCupos();
  chequeo('quien espera algo que no se pudo atar a una fecha aparece en Cupos',
    /Fabio Espera/.test(cupos) && /curso de los jueves, el que viene/.test(cupos),
    'no aparece: ' + cupos.slice(-400));
  chequeo('quien espera una fecha concreta sigue adentro de su tarjeta, no en esa lista',
    !/Elsa Espera/.test(cupos), 'se coló afuera de la tarjeta');
  const suelta = claves(trozoDesde(cupos, 'Esperan lugar'))[0];
  if (suelta) ui.abrirContacto(suelta);
  chequeo('y se le puede escribir desde ahí',
    !!suelta && /wa\.me\/59894000456/.test(ui.vistaCupos()), 'clave: ' + suelta);

  // Con lugar libre y gente esperando, la tarjeta no puede decir lo mismo que
  // cuando está llena: es el momento de escribirles.
  const pie = (h) => (h.match(/class="pie">([\s\S]*?)<\/div>/) || [])[1] || '';
  chequeo('con lugar y alguien esperando, la tarjeta dice que hay lugar',
    /1 esperando, y hay lugar/.test(pie(cupos)), 'el pie quedó: ' + pie(cupos));
  const llena = cargarUI(armar(12)).vistaCupos();
  chequeo('llena, dice solo que espera',
    /1 esperando lugar/.test(pie(llena)) && !/hay lugar/.test(pie(llena)), 'el pie quedó: ' + pie(llena));
  // En una edición cerrada o que ya pasó no hay a quién escribirle por ese lugar.
  const variante = (cambio) => { const d = JSON.parse(JSON.stringify(armar(2))); d.ediciones.forEach(cambio); return cargarUI(d).vistaCupos(); };
  const cerrada = variante(e => { e.abierta = false; });
  chequeo('cerrada con lugar, NO dice que hay lugar',
    /1 esperando lugar/.test(pie(cerrada)) && !/hay lugar/.test(pie(cerrada)), 'el pie quedó: ' + pie(cerrada));
  const pasada = variante(e => { e.vigente = false; });
  chequeo('ya pasada con lugar, NO dice que hay lugar',
    !/hay lugar/.test(pie(pasada)), 'el pie quedó: ' + pie(pasada));
  // Carla se anotó y su fila de la lista de espera quedó: no es alguien más a
  // quien escribirle, y "2 esperando, y hay lugar" lo mandaba a buscarla.
  const conCarla = cargarUI(armar(2, [['Carla', '', '094000123', ED]])).vistaCupos();
  chequeo('quien espera pero ya se anotó no cuenta en el pie de la tarjeta',
    /1 esperando, y hay lugar/.test(pie(conCarla)), 'el pie quedó: ' + pie(conCarla));

  // La fecha de inscripción: de la planilla, no de lo que recuerde el teléfono.
  const conFecha = ui.persona({ nombre: 'X', estadoPago: 'completo', hoja: 'H', fila: 2, anotadoEl: '16/09/2026' });
  const sinFecha = ui.persona({ nombre: 'X', estadoPago: 'completo', hoja: 'H', fila: 3, anotadoEl: null });
  chequeo('la persona muestra cuándo se anotó, si la planilla lo dice',
    /se anotó el 16\/09/.test(conFecha) && !/se anotó/.test(sinFecha), conFecha + ' / ' + sinFecha);
  const porFecha = cargarUI(est, { porFecha: true, desde: null, sinFecha: 1,
    gente: [{ nombre: 'Carla Inventada', edicion: ED }] }).avisoDeNovedades();
  chequeo('sin nada guardado, el aviso sale por la fecha de la planilla y lo dice',
    /Se anotó 1 persona en los últimos 7 días/.test(porFecha) && /según la planilla/.test(porFecha) &&
    /Carla Inventada/.test(porFecha) && !/NaN|undefined|null/.test(porFecha) && montos(porFecha).length === 0,
    porFecha);
  chequeo('y avisa que hay anotados sin fecha, para no creer que la lista está completa',
    /1 sin fecha/.test(porFecha), porFecha);
  // Sin fecha también queda quien tiene una que no se entiende: decir que son
  // todas ventas de Tikzet era echarle la culpa a Tikzet sin saberlo.
  chequeo('y no dice que todos los sin fecha son ventas de Tikzet',
    !/las ventas de Tikzet no la traen\)/.test(porFecha), porFecha);
}
// La tarjeta abierta de Cupos es la vista que más se usa para ver quién viene, y
// ninguna prueba la abría: persona() y su chip de pago no se pintaban nunca.
// Otra instancia de la interfaz, a propósito: abierta se ven montos por diseño,
// y la de arriba es la que comprueba que la portada no los muestre.
console.log('\n--- La tarjeta abierta de Cupos ---');
{
  const { cargar } = require('./cargar.js');
  const G = cargar();
  const ED = 'Curso de cocina — Diciembre 2099';
  const est = G.paraElTelefono(G.construirEstado({
    panelValores: [['Actividad','Edición','Cupo','Anotados','Quedan','Estado'],
      ['Curso de cocina', ED, '15', '2', '13', 'Abierto']],
    panelFormulas: [['','','','','',''], ['','','',"=COUNTIF('Inscriptos'!K:K;B2)",'','']],
    hojas: { 'Inscriptos': [['nombre','email','celular','actividad','horario','medio','comprobante','monto','verif','fecha','Edición'],
      ['Hugo Inventado', 'hugo@ejemplo.com', '', '', 'Jueves', 'Transferencia', '', '3000', '', '', ED],
      ['Irene Inventada', 'irene@ejemplo.com', '', '', 'Jueves', 'Transferencia', '', '12200', '', '', ED]] },
    extras: {}
  }, new Date()));
  const ui = cargarUI(est);
  const hugo = est.ediciones[0].personas.filter(p => p.nombre === 'Hugo Inventado')[0] || {};
  const chequeo = (nombre, cond, detalle) => {
    corridos++;
    if (cond) console.log('  ok    ' + nombre);
    else { fallas++; console.log('  FALLA ' + nombre + '\n        ' + detalle); }
  };
  chequeo('el armado tiene una seña con saldo distinto de lo que pagó',
    hugo.estadoPago === 'parcial' && hugo.saldo > 0 && hugo.saldo !== hugo.monto, JSON.stringify(hugo));
  const cerrada = ui.vistaCupos();
  ui.abrirTodas();
  const abierta = ui.vistaCupos();
  chequeo('al abrir la tarjeta aparece la gente',
    /Hugo Inventado/.test(abierta) && /Irene Inventada/.test(abierta) && !/Hugo Inventado/.test(cerrada),
    'cerrada: ' + /Hugo/.test(cerrada) + ', abierta: ' + /Hugo/.test(abierta));
  chequeo('el chip de quien debe dice cuánto le falta, no cuánto pagó',
    abierta.indexOf('Debe ' + ui.plata(hugo.saldo)) !== -1 && abierta.indexOf('Debe ' + ui.plata(hugo.monto)) === -1,
    (abierta.match(/class="chip parcial">[^<]*/) || ['(sin chip)'])[0]);
  chequeo('y quien pagó todo dice "Pagó", sin monto en el chip',
    /class="chip completo">Pagó</.test(abierta), (abierta.match(/class="chip completo">[^<]*/) || ['(sin chip)'])[0]);
  ui.cerrarTodas();
  chequeo('al cerrarla, la portada vuelve a no mostrar plata',
    montos(ui.vistaCupos()).length === 0, JSON.stringify(montos(ui.vistaCupos())));
}

// Las gift cards sin usar son plata cobrada por adelantado. La pestaña no está
// en el fixture y ninguna prueba pintaba esa parte de Plata: se podían sumar
// también las usadas y nada se ponía rojo. Se carga por el camino real, con los
// encabezados de la planilla más una columna de importe.
{
  const { cargar } = require('./cargar.js');
  const G = cargar();
  const fx = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixture.json'), 'utf8'));
  const HGC = ['Código', 'Actividad', 'Comprada por', 'Email comprador', 'Fecha de compra',
               'Destinatario', 'Contacto destinatario', 'Estado', 'Usada por (nombre en Inscriptos)', 'Fecha de uso'];
  const conGift = (encabezados, filas) => {
    const crudo = JSON.parse(JSON.stringify(fx));
    crudo.extras = Object.assign({}, crudo.extras, { 'Gift Cards': [encabezados].concat(filas) });
    return G.construirEstado(crudo, new Date(2026, 8, 9, 15, 30));
  };
  const est = conGift(HGC.concat('Monto'), [
    ['GC-901', 'Taller de tapeo', 'Sara Inventada', 'sara@ejemplo.com', '01/07/2026', 'Olga Inventada', '', 'Libre', '', '', '1000'],
    ['GC-902', 'Taller de tapeo', 'Sara Inventada', 'sara@ejemplo.com', '01/07/2026', 'Pablo Inventado', '', 'Libre', '', '', '2000'],
    ['GC-903', 'Curso de cocina', 'Tito Inventado', 'tito@ejemplo.com', '01/06/2026', 'Rita Inventada', '', 'Libre', 'Rita Inventada', '20/08/2026', '5000']]);
  probarEstado('Gift cards en Plata', est);
  const ui = cargarUI(est);
  const seccion = (h) => h.slice(h.indexOf('>Gift cards<'), h.indexOf('>Tikzet<'));
  const gift = seccion(ui.vistaPlata());
  const chequeo = (nombre, cond) => {
    corridos++;
    if (cond) console.log('  ok    ' + nombre);
    else { fallas++; console.log('  FALLA ' + nombre + '\n        la sección quedó: ' + gift.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').slice(0, 300)); }
  };
  chequeo('cuenta las vendidas', /3 vendidas en total/.test(gift));
  chequeo('el número grande son las 2 sin usar', /class="grande">2<\/span><span class="de">sin usar/.test(gift));
  chequeo('lo cobrado por adelantado suma solo las sin usar',
    gift.indexOf(ui.plata(3000) + '</b>cobrado por adelantado') !== -1 && gift.indexOf(ui.plata(8000)) === -1);
  chequeo('la lista muestra las sin usar y quién las compró',
    /Olga Inventada/.test(gift) && /Pablo Inventado/.test(gift) && /la compró Sara Inventada/.test(gift));
  chequeo('y no la que ya se usó', !/Rita Inventada/.test(gift));

  // Leo, 24/10: «lo que no aparece son las gift cards». Van también en Cupos, sin plata.
  {
    const conAnulada = conGift(HGC.concat('Monto'), [
      ['GC-921', 'Taller de tapeo', 'Sara Inventada', 'sara@ejemplo.com', '01/07/2026', 'Olga Inventada', '', 'Libre', '', '', '1000'],
      ['GC-922', 'Cena y taller', 'Tito Inventado', 'tito@ejemplo.com', '01/07/2026', 'Nora Inventada', '', 'Anulada', '', '', '5200'],
      ['GC-923', 'Taller de tapeo', 'Ana Inventada', 'ana@ejemplo.com', '01/07/2026', 'Lía Inventada', '', 'Pendiente', '', '', '2600']]);
    probarEstado('Gift cards con una anulada', conAnulada);
    const uc = cargarUI(conAnulada), cu = uc.vistaCupos(), pl = seccion(uc.vistaPlata());
    // 22/12: tienen su solapa, Regalos; en Cupos queda el botón que lleva ahí.
    const secc = uc.vistaRegalos();
    const chc = (nombre, cond) => {
      corridos++;
      if (cond) console.log('  ok    ' + nombre);
      else { fallas++; console.log('  FALLA ' + nombre + '\n        Cupos: ' + secc.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').slice(0, 300)); }
    };
    const partes = secc.split('<div class="seccion">');
    chc('en Regalos van los sin usar, con quién lo compró, el código, la fecha y sin montos',
      /^Sin usar \(1\)/.test(partes[1]) && /Olga Inventada/.test(partes[1]) && /regalo de Sara Inventada/.test(partes[1]) &&
      /GC-921 · comprado el 01\/07/.test(partes[1]) && !/\$/.test(secc));
    chc('el que falta pagar va en su sección, y la solapa lo cuenta en el globo',
      /^Falta confirmar el pago \(1\)/.test(partes[2]) && /Lía Inventada/.test(partes[2]) && uc.regalosPorConfirmar().length === 1 &&
      /\['regalos', 'Regalos', regalosPorConfirmar\(\)\.length, false\]/.test(fs.readFileSync(path.join(base, 'apps-script', 'Index.html'), 'utf8')));
    chc('en Cupos queda solo el camino a Regalos', /data-ir="regalos">Regalos sin usar \(1\)/.test(cu) && !/Olga Inventada/.test(cu));
    chc('sin la columna «Tarjeta enviada» no se dice que falte', !/falta enviar/.test(secc));
    // La columna está: una enviada, una sin enviar. Y un crédito que figura usado.
    const conEnvio = conGift(HGC.concat(['Monto', 'Tarjeta enviada']), [
      ['GC-931', 'Taller de tapeo', 'Sara Inventada', 'sara@ejemplo.com', '4/12/2026 12:40:20', 'Enviada Prueba', '', 'Libre', '', '', '1000', '04/12/2026 13:00'],
      ['GC-932', 'Taller de tapeo', 'Sara Inventada', 'sara@ejemplo.com', '4/12/2026', 'Falta Prueba', '', 'Libre', '', '', '1000', ''],
      ['GC-933', 'Taller de tapeo', 'Sara Inventada', 'sara@ejemplo.com', '4/12/2026', 'Credito Prueba', '', 'Usada', 'CRÉDITO PARA FEBRERO: motivo reservado', '20/11/2026', '1000', 'x'],
      ['GC-934', 'Taller de tapeo', 'Sara Inventada', 'sara@ejemplo.com', '4/12/2026', 'Usada Prueba', '', 'Usada', 'Alguien', '20/11/2026', '1000', 'x']]);
    const ue = cargarUI(conEnvio), re = ue.vistaRegalos();
    const tramo = (n) => re.slice(re.indexOf(n), re.indexOf(n) + 330).split('class="persona"')[0];
    chc('avisa la tarjeta que falta enviar, y no la enviada', /falta enviar la tarjeta/.test(tramo('Falta Prueba')) && !/falta enviar/.test(tramo('Enviada Prueba')));
    chc('un crédito no queda entre los usados: se ve para qué mes, sin el motivo',
      /Le queda crédito para febrero<\/div>/.test(re) && re.indexOf('Credito Prueba') < re.indexOf('<details>') && re.indexOf('Usada Prueba') > re.indexOf('<details>') &&
      /Ya usados \(1\)/.test(re) && !/motivo reservado/.test(JSON.stringify(G.paraElTelefono(conEnvio).giftCards)));
    const bus = ue.vistaGente('gc-932');
    chc('el buscador de Gente encuentra un regalo por su código, con su estado', /Regalos \(1\)/.test(bus) && /Falta Prueba/.test(bus) && />Sin usar</.test(bus));
    chc('y no trae los anulados', !/Nora Inventada/.test(uc.vistaGente('nora')) && /Regalos \(1\)/.test(uc.vistaGente('olga')));
    chc('la anulada no aparece ni cuenta, en Cupos ni en Plata',
      !/Nora Inventada/.test(cu + secc) && !/Nora Inventada/.test(pl) && conAnulada.resumen.giftSinUsar === 1 && /1 vendida en total/.test(pl) && pl.indexOf(uc.plata(5200)) === -1);
  }

  // 28/12: la que regaló la casa sumaba como vendida y como cobrada.
  {
    const conCasa = conGift(HGC.concat('Monto'), [
      ['GC-941', 'Taller de tapeo', 'Sara Inventada', 'sara@ejemplo.com', '01/07/2026', 'Olga Inventada', '', 'Libre', '', '', '1000'],
      ['GC-942', 'Taller de tapeo', 'Tito Inventado', 'tito@ejemplo.com', '01/07/2026', 'Pablo Inventado', '', 'Usada', 'Pablo Inventado', '20/08/2026', '2000'],
      ['GC-943', 'Otro monto', 'Clorofila (regalo por un cambio de fecha)', '', '01/07/2026', 'Regalada Inventada', '', 'Libre', '', '', '500'],
      ['GC-944', 'Taller de tapeo', 'Ana de Clorofila', 'ana@ejemplo.com', '01/07/2026', 'Lía Inventada', '', 'Libre', '', '', '3000']]);
    probarEstado('Gift cards con una que regaló la casa', conCasa);
    const uk = cargarUI(conCasa), pk = seccion(uk.vistaPlata());
    const chk = (nombre, ok) => {
      if (ok) { corridos++; console.log('  ok  ' + nombre); }
      else { fallas++; console.log('  FALLA ' + nombre + '\n        la sección quedó: ' + pk.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').slice(0, 400)); }
    };
    chk('la que regaló la casa no suma a lo cobrado, y la de quien solo menciona a Clorofila sí', pk.indexOf(uk.plata(4000) + '</b>cobrado por adelantado') !== -1);
    chk('ni cuenta como vendida', /3 vendidas en total/.test(pk));
    chk('pero sigue sin usar, en Plata y en Regalos', /class="grande">3<\/span><span class="de">sin usar/.test(pk) && /Sin usar \(3\)/.test(uk.vistaRegalos()) && /Regalada Inventada/.test(uk.vistaRegalos()));
    chk('y en la lista dice que la regaló Clorofila', /la regaló Clorofila, no suma a lo cobrado/.test(pk) && !/la compró Clorofila/.test(pk));
  }

  // Pendientes de pago (Estado «Pendiente»): no suman a lo cobrado ni a las sin
  // usar, y salen aparte con comprador, qué regala e importe.
  {
    const conPend = conGift(HGC.concat(['Importe', 'Tarjeta enviada']), [
      ['GC-911', 'Taller de tapeo', 'Sara Inventada', 'sara@ejemplo.com', '12/10/2026', 'Olga Inventada', '', 'Libre', '', '', '1000', '13/10/2026'],
      ['GC-912', 'Curso de cocina', 'Tito Inventado', 'tito@ejemplo.com', '12/10/2026', 'Pablo Inventado', '', 'Pendiente', '', '', '7000', ''],
      ['GC-913', 'Taller de tapeo', 'Ana Inventada', 'ana@ejemplo.com', '01/06/2026', 'Rita Inventada', '', 'Libre', '', '', '2000', 'entregada a mano antes de la automatización']]);
    probarEstado('Gift cards con pendientes', conPend);
    const hp = seccion(cargarUI(conPend).vistaPlata());
    const chp = (nombre, cond) => {
      corridos++;
      if (cond) console.log('  ok    ' + nombre);
      else { fallas++; console.log('  FALLA ' + nombre + '\n        la sección quedó: ' + hp.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').slice(0, 400)); }
    };
    chp('el resumen separa 2 cobradas sin usar y 1 pendiente',
      conPend.resumen.giftSinUsar === 2 && conPend.resumen.giftPendientes === 1);
    chp('el número grande no cuenta la pendiente', /class="grande">2<\/span><span class="de">sin usar/.test(hp));
    chp('lo cobrado por adelantado no suma la pendiente',
      hp.indexOf(ui.plata(3000) + '</b>cobrado por adelantado') !== -1 && hp.indexOf(ui.plata(10000)) === -1);
    chp('"vendidas en total" no cuenta la pendiente', /2 vendidas en total/.test(hp));
    chp('hay un bloque de pendientes de confirmar pago', /pendientes de confirmar pago/.test(hp));
    const bloque = hp.slice(hp.indexOf('pendientes de confirmar pago'));
    chp('la pendiente muestra comprador, qué regala e importe',
      /Tito Inventado/.test(bloque) && /Curso de cocina/.test(bloque) && bloque.indexOf(ui.plata(7000)) !== -1);
    const arriba = hp.slice(0, hp.indexOf('pendientes de confirmar pago'));
    chp('y no aparece entre las cobradas', !/Tito Inventado/.test(arriba) && !/Pablo Inventado/.test(arriba));
    chp('la de «entregada a mano» figura cobrada, no usada ni pendiente', /Rita Inventada/.test(arriba));
    // Con todo pendiente: cero cobradas y el bloque de pendientes.
    const todoPend = conGift(HGC.concat(['Importe']), [
      ['GC-921', 'Taller de tapeo', 'Sara Inventada', 'sara@ejemplo.com', '12/10/2026', 'Olga Inventada', '', 'Pendiente', '', '', '1000']]);
    const ht = seccion(cargarUI(todoPend).vistaPlata());
    chp('con todas pendientes no hay plata cobrada por adelantado ni vendidas',
      ht.slice(0, ht.indexOf('pendientes de confirmar pago')).indexOf(ui.plata(1000)) === -1 && /0 vendidas en total/.test(ht));
  }

  // La pestaña de hoy no tiene columna de importe: no se inventa un $ 0.
  const sinMonto = conGift(HGC, [
    ['GC-901', 'Taller de tapeo', 'Sara Inventada', 'sara@ejemplo.com', '01/07/2026', 'Olga Inventada', '', 'Libre', '', '']]);
  const gift2 = seccion(cargarUI(sinMonto).vistaPlata());
  corridos++;
  if (sinMonto.resumen.giftSinMonto && gift2.indexOf('$') === -1 && /Sin importe cargado en la planilla\./.test(gift2)) {
    console.log('  ok    sin columna de importe no muestra plata y dice que falta');
  } else {
    fallas++;
    console.log('  FALLA sin importe la sección quedó: ' + gift2.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').slice(0, 300));
  }
}

function montos(h) { return h.match(/\$\s?[\d.]+/g) || []; }

console.log('\n--- Solapa Grupos (Eventos y empresas) ---');
{
  // Datos inventados, ya como salen del servidor.
  const g = (o) => Object.assign({ fila: 2, grupo: 'Grupo', contacto: '', canal: '', chat: '', tipo: '', formato: '',
    fechaTexto: '', fecha: '', horario: '', personas: '', precio: null, total: null, sena: null, saldo: null,
    estado: 'consulta', estadoTexto: '', ultimoContacto: '', proximoPaso: '' }, o);
  const eventos = [
    g({ grupo: 'Propuesta Uno', estado: 'propuesta', fechaTexto: 'fines de noviembre', personas: '8 a 10', precio: 2100 }),
    g({ grupo: 'Cobrado Viejo', estado: 'cobrado', fecha: '2026-09-01', fechaTexto: '1/9/2026', total: 5000, saldo: 0 }),
    g({ grupo: 'Descartado Uno', estado: 'descartado', fecha: '2026-11-20' }),
    g({ grupo: 'Descartado Dos', estado: 'descartado' }),
    g({ grupo: 'Cancelado Uno', estado: 'cancelado' }),
    g({ grupo: 'Confirmado Tarde', estado: 'confirmado', fecha: '2026-12-10', fechaTexto: 'jueves 10/12' }),
    g({ grupo: 'Confirmado Pronto', estado: 'confirmado', fecha: '2026-11-06', fechaTexto: 'viernes 6/11/2026', horario: '19 a 22:30',
        personas: '11', total: 16500, sena: 3300, saldo: 13200, proximoPaso: 'Confirmar el horario',
        chat: 'https://business.facebook.com/latest/inbox/all?selected_item_id=1&thread_type=WEC_MESSAGE', canal: 'WhatsApp' })
  ];
  const datosBase = JSON.parse(fs.readFileSync(path.join(base, 'local', 'fixture.json'), 'utf8'));
  const ui = cargarUI(Object.assign({}, datosBase, { eventos }));
  correr('solapa Grupos con datos', () => ui.vistaGrupos());
  const h = ui.vistaGrupos();
  const pos = (t) => h.indexOf(t);
  corridos++;
  if (pos('Confirmado Pronto') !== -1 && pos('Confirmado Pronto') < pos('Confirmado Tarde') && pos('Confirmado Tarde') < pos('Propuesta Uno')
      && pos('Propuesta Uno') < pos('Cobrado Viejo')) {
    console.log('  ok    arriba los confirmados por fecha, después las propuestas, al final lo cobrado');
  } else { fallas++; console.log('  FALLA el orden de los grupos: ' + ['Confirmado Pronto','Confirmado Tarde','Propuesta Uno','Cobrado Viejo'].map(pos).join(', ')); }
  corridos++;
  const plegado = h.slice(h.indexOf('<details><summary>Cobrados'));
  if (h.indexOf('<details><summary>Cobrados') !== -1 && plegado.indexOf('Cobrado Viejo') !== -1 && plegado.indexOf('</details>') > plegado.indexOf('Cobrado Viejo')) {
    console.log('  ok    lo cobrado y lo cancelado quedan plegados');
  } else { fallas++; console.log('  FALLA lo cobrado no quedó adentro del plegado'); }
  corridos++;
  const resumen = (plegado.match(/<summary>([^<]*)<\/summary>/) || [])[1] || '';
  if (resumen === 'Cobrados (1) · Cancelados (1) · Descartados (2)' && plegado.indexOf('Descartado Uno') !== -1 && / · Descartado<\/small>/.test(plegado) && plegado.indexOf('Descartado Dos') !== -1
      && h.slice(0, h.indexOf('<details>')).indexOf('Descartado') === -1) {
    console.log('  ok    lo descartado va plegado con su conteo, y no en propuestas ni consultas');
  } else { fallas++; console.log('  FALLA lo descartado: «' + resumen + '» / arriba del plegado: ' + (h.slice(0, h.indexOf('<details>')).indexOf('Descartado') !== -1)); }
  corridos++;
  const tarjeta = h.slice(pos('Confirmado Pronto'), pos('Confirmado Tarde'));
  const falta = ['viernes 6/11/2026 · 19 a 22:30', '11 personas', '$\u00a016.500', '$\u00a03.300', '$\u00a013.200', 'Confirmar el horario',
    'href="https://business.facebook.com/latest/inbox/all?selected_item_id=1&amp;thread_type=WEC_MESSAGE"', 'Confirmado'].filter(t => tarjeta.indexOf(t) === -1);
  if (!falta.length) console.log('  ok    la tarjeta dice fecha, horario, personas, total, seña, saldo, próximo paso y el chat');
  else { fallas++; console.log('  FALLA a la tarjeta le falta: ' + falta.join(' | ')); }
  corridos++;
  const texto = h.slice(pos('Propuesta Uno'));
  if (/fines de noviembre/.test(texto) && /8 a 10</.test(texto) && !/8 a 10 personas/.test(texto) && /\$\u00a02\.100<\/b> por persona/.test(texto)) {
    console.log('  ok    fecha y personas en texto se muestran tal cual, y sin total va el precio por persona');
  } else { fallas++; console.log('  FALLA la tarjeta con texto: ' + texto.slice(0, 300)); }

  // Un grupo por cada lugar donde va texto de la planilla. Primero se comprueba
  // que estén dibujados: si no, el escape no se estaría probando.
  corridos++;
  const enPropuesta = cargarUI(Object.assign({}, datosBase, { eventos: [g({ grupo: 'Propuesta Con Total', estado: 'propuesta', total: 14700, saldo: 14700 })] })).vistaGrupos();
  if (/\$\u00a014\.700/.test(enPropuesta) && !/Saldo/.test(enPropuesta)) console.log('  ok    en una propuesta va el total y no el saldo');
  else { fallas++; console.log('  FALLA la propuesta muestra saldo o no muestra el total: ' + enPropuesta.slice(0, 300)); }

  const hostil = cargarUI(Object.assign({}, datosBase, { eventos: [
    g({ grupo: '<img src=x onerror=alert(1)>', contacto: '<u>c</u>', tipo: '<s>t</s>', formato: '<em>f</em>', fechaTexto: '<q>d</q>',
        horario: '<kbd>h</kbd>', personas: '<sub>p</sub>', proximoPaso: '<script>x</script>', canal: '<mark>w</mark>',
        estado: 'propuesta', chat: 'https://x.com/a"b' }),
    // «"><b>» no sirve de prueba: la tarjeta misma tiene '<div class="dato"><b>'.
    g({ grupo: 'Estado raro', estado: 'x" onmouseover="alert(1)', estadoTexto: '<i>raro</i>' })] })).vistaGrupos();
  corridos++;
  if ((hostil.match(/class="grupo"/g) || []).length !== 2) { fallas++; console.log('  FALLA no se dibujaron los dos grupos hostiles: un estado raro no puede esconder un grupo'); }
  else if (!/<img|<script|<i>|onmouseover="|a"b|<u>|<s>|<em>|<q>|<kbd>|<sub>|<mark>/.test(hostil)) console.log('  ok    lo escrito en la pestaña se escapa, y un estado raro igual se muestra');
  else { fallas++; console.log('  FALLA quedó HTML sin escapar: ' + hostil.slice(0, 300)); }

  // Cupos: los confirmados y los realizados, mezclados por fecha con las ediciones,
  // sin tocar los cupos de arriba. Fechas relativas a hoy: las ediciones del
  // fixture son las que estén vigentes cuando se bajó.
  console.log('\n--- Grupos confirmados en Cupos ---');
  const iso = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const enDias = (n) => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + n); return d; };
  // Un estado de verdad (Cupos usa ediciones, alertas, espera…), con dos ediciones a mano.
  const Gc = require('./cargar.js').cargar();
  const estBase = Gc.paraElTelefono(Gc.construirEstado(datosBase, new Date()));
  const molde = Object.assign({}, estBase.ediciones[0], { personas: [], pendientes: [], restricciones: [], abierta: true, esCurso: false });
  const ediciones = [
    Object.assign({}, molde, { id: 'ed-pronto', subtitulo: 'Edicion Pronto', edicion: 'Edicion Pronto', inicio: enDias(3).toISOString(), fecha: enDias(3).toISOString(), vigente: true }),
    Object.assign({}, molde, { id: 'ed-tarde', subtitulo: 'Edicion Tarde', edicion: 'Edicion Tarde', inicio: enDias(30).toISOString(), fecha: enDias(30).toISOString(), vigente: true })
  ];
  const enCupos = [
    g({ fila: 7, grupo: 'Grupo Medio', estado: 'confirmado', fecha: iso(enDias(10)), fechaTexto: 'viernes 6/11', horario: '19 a 22:30', personas: '11',
        total: 16500, sena: 3300, saldo: 13200, proximoPaso: 'Confirmar el horario', chat: 'https://x.com/chat', canal: 'WhatsApp' }),
    g({ fila: 8, grupo: 'Grupo Realizado', estado: 'realizado', fecha: iso(enDias(-2)), fechaTexto: 'el sábado', total: 9000, sena: 2000, saldo: 7000 }),
    g({ fila: 9, grupo: 'Grupo Sin Fecha', estado: 'confirmado', fechaTexto: 'un jueves de diciembre', personas: '8 a 10' }),
    g({ fila: 10, grupo: 'Grupo Propuesta', estado: 'propuesta', fecha: iso(enDias(5)) }),
    g({ fila: 11, grupo: 'Grupo Descartado', estado: 'descartado', fecha: iso(enDias(5)) }),
    g({ fila: 12, grupo: 'Grupo Cancelado', estado: 'cancelado', fecha: iso(enDias(5)) }),
    g({ fila: 13, grupo: 'Grupo Cobrado', estado: 'cobrado', fecha: iso(enDias(5)) })
  ];
  const conGrupos = Object.assign({}, estBase, { ediciones, eventos: enCupos });
  const uiC = cargarUI(conGrupos);
  correr('solapa Cupos con grupos', () => uiC.vistaCupos());
  const c = uiC.vistaCupos();
  const pc = (t) => c.indexOf(t);
  corridos++;
  if (pc('Grupo Realizado') !== -1 && pc('Grupo Realizado') > pc('falta cerrar') && pc('Grupo Sin Fecha') < pc('falta cerrar') && pc('Edicion Pronto') < pc('Grupo Medio')
      && pc('Grupo Medio') < pc('Edicion Tarde') && pc('Edicion Tarde') < pc('Grupo Sin Fecha')) {
    console.log('  ok    los grupos van entre las ediciones, por fecha, y los que ya pasaron abajo, en «falta cerrar»');
  } else { fallas++; console.log('  FALLA el orden en Cupos: ' + ['Grupo Realizado','Edicion Pronto','Grupo Medio','Edicion Tarde','Grupo Sin Fecha'].map(pc).join(', ')); }
  // 17/12: los grupos del curso que empiezan en más de tres semanas van juntos al
  // final, un renglón cada uno; el que empieza pronto sigue con su tarjeta.
  corridos++;
  const cursoUI = cargarUI(Object.assign({}, conGrupos, {
    espera: [{ edicion: 'Curso Lejos Uno', nombre: 'Ya Adentro Prueba', yaAnotado: true }, { edicion: 'Curso Lejos Uno', nombre: 'Sigue Afuera Prueba', yaAnotado: false }],
    ediciones: ediciones.concat([
    Object.assign({}, molde, { id: 'ed-cl1', esCurso: true, restricciones: [{ nombre: 'Rita Renglon', texto: 'Sin maní de prueba' }], anotados: 1, cupo: 14, quedan: 13, subtitulo: 'Curso Lejos Uno', edicion: 'Curso Lejos Uno', inicio: enDias(60).toISOString(), fecha: enDias(60).toISOString(), vigente: true }),
    Object.assign({}, molde, { id: 'ed-cl2', esCurso: true, anotados: 0, cupo: 14, quedan: 14, subtitulo: 'Curso Lejos Dos', edicion: 'Curso Lejos Dos', inicio: enDias(40).toISOString(), fecha: enDias(40).toISOString(), vigente: true }),
    Object.assign({}, molde, { id: 'ed-cp', esCurso: true, anotados: 5, cupo: 14, quedan: 9, subtitulo: 'Curso Pronto', edicion: 'Curso Pronto', inicio: enDias(7).toISOString(), fecha: enDias(7).toISOString(), vigente: true })]) }));
  const vcl = cursoUI.vistaCupos(), q = (t) => vcl.indexOf(t);
  const secc = q('Curso de cocina: grupos que empiezan más adelante (2)');
  const renglones = vcl.slice(secc).match(/class="curso-renglon"/g) || [];
  cursoUI.abrir('ed-cl1');
  const vcl2 = cursoUI.vistaCupos();
  if (secc !== -1 && q('Curso Pronto') < q('Grupo Sin Fecha') && q('Grupo Sin Fecha') < secc && secc < q('Curso Lejos Dos') && q('Curso Lejos Dos') < q('Curso Lejos Uno')
      && renglones.length === 2 && /Curso Lejos Uno<small>1 esperando, y hay lugar<\/small><\/span><span class="cr-cuenta"><span><b class="hay">1 de 14<\/b><\/span><span>13 libres<\/span>/.test(vcl) && !/data-copiar="ed-cl1"/.test(vcl)
      && /Todavía no se anotó nadie|data-copiar="ed-cl1"/.test(vcl2.slice(vcl2.indexOf('Curso Lejos Uno')))) {
    console.log('  ok    los cursos que empiezan en más de tres semanas van juntos al final, un renglón cada uno, por fecha, y se abren al tocarlos');
  } else { fallas++; console.log('  FALLA los cursos lejanos en Cupos: ' + [q('Curso Pronto'), q('Grupo Sin Fecha'), secc, q('Curso Lejos Dos'), q('Curso Lejos Uno'), renglones.length].join(', ')); }
  corridos++;
  const tramoUno = vcl2.slice(vcl2.indexOf('Curso Lejos Uno'));
  if (/Sin maní de prueba/.test(vcl.slice(secc)) && /Sigue Afuera Prueba/.test(tramoUno) && !/Ya Adentro Prueba/.test(vcl2)) {
    console.log('  ok    el renglón del curso muestra su restricción sin abrirlo, y al abrirlo lista solo a quien sigue esperando');
  } else { fallas++; console.log('  FALLA la restricción o la espera en el renglón del curso: ' + tramoUno.replace(/<[^>]+>/g, ' ').slice(0, 300)); }
  corridos++;
  const fuera = ['Grupo Propuesta', 'Grupo Descartado', 'Grupo Cancelado', 'Grupo Cobrado'].filter(t => pc(t) !== -1);
  if (!fuera.length) console.log('  ok    propuestas, descartados, cancelados y cobrados no van en Cupos');
  else { fallas++; console.log('  FALLA están en Cupos: ' + fuera.join(', ')); }
  // 14/11, Leo: «una pantalla principal y Cupos que sea una pestaña, pero que en
  // la principal esté lo más importante de cupos». Próximas fechas: dos semanas,
  // y al menos tres; los grupos confirmados entran, lo pasado y lo sin fecha no.
  corridos++;
  const ini = uiC.vistaInicio();
  const pi = (t) => ini.indexOf(t);
  const noVan = ['Grupo Realizado', 'Grupo Sin Fecha', 'Grupo Propuesta', 'Grupo Cobrado'].filter(t => pi(t) !== -1);
  if (pi('Edicion Pronto') !== -1 && pi('Edicion Pronto') < pi('Grupo Medio') && pi('Grupo Medio') < pi('Cómo vienen las inscripciones') && pi('Cómo vienen las inscripciones') < pi('data-abrir="ed-tarde"') && !noVan.length
      && /seña cobrada/.test(ini.slice(pi('Grupo Medio'))) && /data-abrir="ed-pronto"/.test(ini) && /data-abrir="grupo-7"/.test(ini) && /data-ir="cupos"/.test(ini) && !/\$/.test(ini)) {
    console.log('  ok    Inicio muestra las próximas fechas por orden, con los grupos confirmados, lo que sigue en «Cómo vienen», sin plata, y lleva a Cupos');
  } else { fallas++; console.log('  FALLA próximas fechas en Inicio: ' + ['Edicion Pronto','Grupo Medio','Cómo vienen','data-abrir="ed-tarde"'].map(pi).join(', ') + ' / no van: ' + noVan.join(', ')); }
  corridos++;
  const recT = (fila, que) => ({ fila, que, dia: '15/10/2026', hora: '', clave: que.toLowerCase() });
  const conMonto = cargarUI(Object.assign({}, conGrupos, { recordatorios: [recT(2, 'CUOTA ATRASADA: Fulana Prueba debe la 3 ($4.800)')] })).vistaTareas();
  if (!/\$/.test(conMonto) && /Fulana Prueba debe la 3/.test(conMonto)) console.log('  ok    un recordatorio con monto no muestra la plata en Tareas');
  else { fallas++; console.log('  FALLA plata en Tareas: ' + (conMonto.match(/[^>]*\$[^<]*/g) || []).join(' | ')); }
  // 23/11: «Google Ads suspendido (US$ 5,44)» salía «(USun monto)» y «$U 10.000» quedaba a la vista.
  corridos++;
  const otrasMonedas = cargarUI(Object.assign({}, conGrupos, { recordatorios: [
    recT(2, 'Google Ads suspendido por pago vencido (US$ 5,44): pagar para reactivar'),
    recT(3, 'Meta Ads: se está por alcanzar el límite de $U 10.000'),
    recT(4, 'Cobrar a Mengana Prueba U$S 20 del brunch')] })).vistaTareas();
  if (!/\$|USun|U\$S|\d+,\d\d|10\.000/.test(otrasMonedas) && /Google Ads suspendido por pago vencido: pagar/.test(otrasMonedas) && /límite de un monto/.test(otrasMonedas) && /Mengana Prueba un monto del brunch/.test(otrasMonedas)) {
    console.log('  ok    US$, $U y U$S tampoco muestran la plata en Tareas');
  } else { fallas++; console.log('  FALLA otras monedas en Tareas: ' + (otrasMonedas.match(/(?:Google Ads|Meta Ads|Cobrar)[^<]*/g) || []).join(' | ')); }
  corridos++;
  const muchas = cargarUI(Object.assign({}, conGrupos, { eventos: [], ediciones: [3, 5, 8, 20, 40].map((d, i) =>
    Object.assign({}, molde, { id: 'ed-' + i, subtitulo: 'Fecha' + d, edicion: 'Fecha' + d, titulo: 'Fecha' + d, inicio: enDias(d).toISOString(), fecha: enDias(d).toISOString(), vigente: true })) }));
  const nProx = muchas.proximasFechas().length;
  if (nProx === 3) console.log('  ok    las próximas fechas son las de dos semanas (y no las de dentro de 20 o 40 días si ya hay tres)');
  else { fallas++; console.log('  FALLA próximas fechas: esperaba 3, hay ' + nProx); }
  // 29/12: «¿cómo vienen las inscripciones?», sin tener que ir a Cupos.
  {
    const chk = (nombre, ok, det) => { corridos++; if (ok) console.log('  ok    ' + nombre); else { fallas++; console.log('  FALLA ' + nombre + '\n        ' + String(det).slice(0, 700)); } };
    // En el futuro lejano, para que el día en que se corre no cambie el mes ni lo pase a «Próximas».
    const an = new Date().getFullYear() + 2, dd = (m, d) => new Date(an, m - 1, d).toISOString();
    const ed = (id, titulo, m, d, anotados, cupo, mas) => Object.assign({}, molde, { id, titulo, edicion: titulo + ' ' + id, subtitulo: id, inicio: dd(m, d), fecha: dd(m, d),
      fechaEsMes: false, anotados, cupo, quedan: cupo === null ? null : cupo - anotados, vigente: true }, mas);
    const cu = (id, sub, anotados) => ed(id, 'Curso de cocina', 3, 1, anotados, 14, { esCurso: true, fechaEsMes: true, subtitulo: sub });
    const uv = cargarUI(Object.assign({}, conGrupos, { eventos: [], ediciones: [
      ed('v1', 'Taller de Helados', 2, 3, 0, 12), ed('v2', 'Cena y taller de tapeo', 2, 4, 1, 12), ed('v3', 'Taller de Helados', 2, 5, 11, 12),
      ed('v4', 'Taller de Pan Sin Gluten con Masa Madre', 2, 16, 12, 12), ed('v5', 'Curso de Quesos Vegetales', 2, 17, 13, 12), ed('v6', 'Taller de Alfajores Veganos y Sin Gluten', 2, 25, 2, null),
      cu('c1', 'Marzo (Jueves 10-12h)', 4), cu('c2', 'Marzo (Miércoles 19-21h)', 3),
      ed('v7', 'Taller de Hongos', 3, 10, 1, 12),
      ed('viejo', 'Taller Cerrado', 2, 20, 5, 12, { vigente: false }), Object.assign({}, ed('ya', 'Taller Pronto', 2, 1, 7, 12), { inicio: enDias(3).toISOString(), fecha: enDias(3).toISOString() })] }));
    const h = uv.comoVienen(), t = h.replace(/<\/(span|button|div|b)>/g, ' ').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ');
    const dia = (m, d) => ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'][new Date(an, m - 1, d).getDay()] + ' ' + d;
    chk('«Cómo vienen» separa talleres y curso por mes, con el total de anotados de cada uno', /Talleres de febrero 39 anotados/.test(t) && /Curso de marzo 7 anotados/.test(t) && /Talleres de marzo 1 anotado Hongos/.test(t) && t.indexOf('Talleres de febrero') < t.indexOf('Curso de marzo'), t);
    chk('las dos fechas de un taller van en el mismo renglón, cada una con anotados y libres',
      t.indexOf('Helados ' + dia(2, 3) + ' · 0 de 12 12 libres ' + dia(2, 5) + ' · 11 de 12 1 libre Tapeo ' + dia(2, 4) + ' · 1 de 12 11 libres') !== -1, t);
    chk('dice Lleno, los de más y el cupo sin cargar', /Pan \S+ 16 · 12 de 12 Lleno/.test(t) && /Quesos Vegetales \S+ 17 · 13 de 12 1 de más/.test(t) && /Alfajores \S+ 25 · 2 cupo sin cargar/.test(t), t);
    chk('cada grupo del curso va con su horario, sin un día inventado', /Jueves 10-12h 4 de 14 10 libres Miércoles 19-21h 3 de 14 11 libres/.test(t), t);
    chk('lo cerrado no va, y lo de las próximas dos semanas no se repite', !/Cerrado|Pronto/.test(t) && /Próximas fechas/.test(uv.vistaInicio()) && uv.vistaInicio().split('Taller Pronto').length === 2, t);
    chk('al tocar una fecha se abre su tarjeta, y no hay montos', ['v1', 'v2', 'v3', 'v4', 'v5', 'v6', 'c1', 'c2'].every(x => h.indexOf('data-abrir="' + x + '"') !== -1) && !/\$/.test(h), h);
    chk('un nombre con HTML se escapa', !/<img/.test(cargarUI(Object.assign({}, conGrupos, { eventos: [], ediciones: [ed('x"><img src=y>', '<img src=x>', 2, 3, 0, 12), Object.assign(cu('c9', '(<img src=z>)', 1))] })).comoVienen()), '');
    const nada = cargarUI(Object.assign({}, conGrupos, { eventos: [], ediciones: [] })).vistaInicio();
    chk('sin nada por venir lo dice, sin títulos vacíos', /No hay talleres ni grupos por venir/.test(nada) && !/Cómo vienen|Próximas fechas/.test(nada), nada);
  }
  corridos++;
  const conGift = cargarUI(Object.assign({}, conGrupos, { giftCards: [{ nombre: 'Regalada Prueba', actividad: 'Tapeo', usada: false, pendiente: false }] }));
  if (conGift.vistaInicio().indexOf('Regalada Prueba') === -1 && conGift.vistaCupos().indexOf('Regalada Prueba') === -1 && conGift.vistaRegalos().indexOf('Regalada Prueba') !== -1
      && !/class="pend"/.test(uiC.vistaCupos()) && !/class="pend"/.test(uiC.vistaInicio())) {
    console.log('  ok    los regalos no se repiten: están en su solapa y no en Inicio ni en Cupos');
  } else { fallas++; console.log('  FALLA gift cards en la solapa equivocada'); }
  corridos++;
  const tg = c.slice(pc('Grupo Medio') - 400, pc('Edicion Tarde'));
  // «en 10 días»: la fecha es de acá, no de Greenwich (que en Uruguay cae el día antes).
  const faltaC = ['Grupo privado', 'en 10 días', 'viernes 6/11 · 19 a 22:30', '11 personas', 'ver el saldo'].filter(t => tg.indexOf(t) === -1);
  if (!faltaC.length && !/\$/.test(tg)) console.log('  ok    la tarjeta del grupo dice «Grupo privado», fecha, horario y personas, sin plata a la vista');
  else { fallas++; console.log('  FALLA la tarjeta del grupo en Cupos: falta ' + faltaC.join(' | ') + (/\$/.test(tg) ? ' / muestra plata sin tocar' : '')); }
  corridos++;
  uiC.abrir('grupo-7');
  const abierto = uiC.vistaCupos();
  const ta = abierto.slice(abierto.indexOf('Grupo Medio'), abierto.indexOf('Edicion Tarde'));
  if (/Saldo a cobrar <b>\$\u00a013\.200<\/b>/.test(ta) && /Confirmar el horario/.test(ta) && /href="https:\/\/x\.com\/chat"/.test(ta)) {
    console.log('  ok    al tocarla muestra el saldo a cobrar, el próximo paso y el chat');
  } else { fallas++; console.log('  FALLA al tocar la tarjeta del grupo: ' + ta.slice(0, 300)); }
  corridos++;
  const sinG = cargarUI(Object.assign({}, conGrupos, { eventos: [] }));
  if ((c.match(/lugares? libres?/g) || []).length === (sinG.vistaCupos().match(/lugares? libres?/g) || []).length) {
    console.log('  ok    los grupos no suman a los cupos ni a los lugares libres');
  } else { fallas++; console.log('  FALLA los grupos cambian los cupos o los lugares libres'); }
  corridos++;
  // 22/12: lo que está en charla va en renglones; la tarjeta quedó para lo confirmado.
  corridos++;
  const tHostil = cargarUI(conGrupos).tarjetaGrupo(g({ grupo: '<img src=x>', estado: 'x" onmouseover="alert(1)', estadoTexto: '<i>raro</i>' }));
  if (/class="nom">&lt;img/.test(tHostil) && !/<img|<i>|onmouseover="/.test(tHostil) && /class="chip ev-otro"/.test(tHostil)) console.log('  ok    la tarjeta del grupo también escapa el nombre y el estado');
  else { fallas++; console.log('  FALLA la tarjeta del grupo pinta algo sin escapar\n        ' + tHostil.slice(0, 300)); }
  const hostilC = cargarUI(Object.assign({}, conGrupos, { eventos: [g({ fila: 5, grupo: '<img src=x onerror=alert(1)>', estado: 'confirmado',
    fecha: iso(enDias(4)), fechaTexto: '<q>d</q>', horario: '<kbd>h</kbd>', personas: '<sub>p</sub>', proximoPaso: '<script>x</script>',
    canal: '<mark>w</mark>', chat: 'https://x.com/a"b', total: 1, saldo: 1 })] }));
  hostilC.abrir('grupo-5');
  const hc = hostilC.vistaCupos();
  if (hc.indexOf('Grupo privado') === -1 || hc.indexOf('Saldo a cobrar') === -1) { fallas++; console.log('  FALLA no se dibujó el grupo hostil abierto en Cupos: el escape no se está probando'); }
  else if (!/<img|<script|a"b|<q>|<kbd>|<sub>|<mark>/.test(hc)) console.log('  ok    en Cupos lo escrito en la pestaña también se escapa');
  else { fallas++; console.log('  FALLA quedó HTML sin escapar en Cupos: ' + hc.slice(0, 300)); }
  // 17/12 (AyL): «18 a 20:30 (llegamos 17:15; …)» ocupaba tres renglones en la portada.
  corridos++;
  const conParen = cargarUI(Object.assign({}, conGrupos, { eventos: [g({ fila: 9, grupo: 'Grupo Paren', estado: 'confirmado',
    fecha: iso(enDias(4)), fechaTexto: 'jueves 9/9 (lo eligieron)', horario: '18 a 20:30 (llegamos 17:15)', total: 100, sena: 20, saldo: 80 })] }));
  const cerrada = conParen.vistaCupos();
  conParen.abrir('grupo-9');
  const abiertaP = conParen.vistaCupos();
  if (/jueves 9\/9 · 18 a 20:30</.test(cerrada) && !/llegamos|lo eligieron/.test(cerrada) && /llegamos 17:15/.test(abiertaP) && /lo eligieron/.test(abiertaP)) {
    console.log('  ok    en la portada del grupo, el día y la hora sin paréntesis; enteros al tocarla');
  } else { fallas++; console.log('  FALLA los paréntesis en la portada del grupo: ' + cerrada.slice(cerrada.indexOf('Grupo Paren'), cerrada.indexOf('Grupo Paren') + 300)); }

  corridos++;
  const sinCerrados = cargarUI(Object.assign({}, datosBase, { eventos: [eventos[0]] })).vistaGrupos();
  if (/<summary>Cobrados \(0\) · Cancelados \(0\) · Descartados \(0\)<\/summary>/.test(sinCerrados) && /Ninguno por ahora/.test(sinCerrados)) {
    console.log('  ok    sin cobrados, cancelados ni descartados, los tres conteos dicen 0');
  } else { fallas++; console.log('  FALLA los conteos en cero: ' + (sinCerrados.match(/<summary>[^<]*/) || ['sin plegado'])[0]); }

  corridos++;
  const conAuspicio = cargarUI(Object.assign({}, datosBase, { eventos: [eventos[0], g({ grupo: 'Auspicio Uno', estado: 'auspicio', estadoTexto: 'Auspicio sí' }),
    g({ grupo: 'Alianza Uno', estado: 'contactada', estadoTexto: 'Contactada 19/10', total: 5000 })] }));
  const ha = conAuspicio.vistaGrupos(), ca = conAuspicio.gruposEnCupos().map(x => x.grupo).join(',');
  const iA = ha.indexOf('Auspicios (1)'), iP = ha.indexOf('<summary>En conversación (');
  if (iA !== -1 && iP !== -1 && iA < ha.indexOf('Auspicio Uno') && ha.indexOf('Auspicio Uno') < iP && /ev-auspicio">Auspicio</.test(ha) && ca.indexOf('Auspicio Uno') === -1) {
    console.log('  ok    los auspicios van en su sección, no entre las propuestas ni en Cupos');
  } else { fallas++; console.log('  FALLA los auspicios: ' + [iA, ha.indexOf('Auspicio Uno'), iP, ca.indexOf('Auspicio Uno')].join(',')); }
  corridos++;
  const iC = ha.indexOf('Contactadas (1)'), tC = ha.slice(ha.indexOf('Alianza Uno'), ha.indexOf('Alianza Uno') + 900);
  if (iC !== -1 && iP < iC && iC < ha.indexOf('Alianza Uno') && ha.indexOf('Alianza Uno') < ha.indexOf('<summary>Cobrados') && / · Contactada<\/small>/.test(ha)
      && !/Saldo/.test(tC) && ca.indexOf('Alianza Uno') === -1) {
    console.log('  ok    las contactadas van plegadas en «En conversación», sin saldo, y no en Cupos');
  } else { fallas++; console.log('  FALLA las contactadas: ' + [iC, ha.indexOf('Alianza Uno'), iP, /Saldo/.test(tC)].join(',')); }

  // 24/10: el próximo paso largo va en dos renglones y entero al tocarlo; la seña de una propuesta es pedida.
  corridos++;
  const largo = 'Esperar respuesta. '.repeat(12) + '<img src=x onerror=alert(1)>' + ' — 26/11 nota vieja <img src=y onerror=alert(2)> — (antes) 20/11 otra nota';
  const hp = cargarUI(Object.assign({}, datosBase, { eventos: [
    g({ grupo: 'Paso Largo', estado: 'propuesta', proximoPaso: largo, total: 10000, sena: 2000, saldo: 8000 }),
    g({ grupo: 'Paso Corto', estado: 'confirmado', proximoPaso: 'Cobrar el saldo', total: 10000, sena: 2000, saldo: 8000 })] })).vistaGrupos();
  const tLargo = hp.slice(hp.indexOf('Paso Largo')), tCorto = hp.slice(hp.indexOf('Paso Corto'), hp.indexOf('Paso Corto') + 1200);
  if (/<details class="paso"><summary><b>Próximo paso:<\/b> Esperar respuesta/.test(tLargo) && !/<img/.test(hp)
      && /<div class="paso"><b>Próximo paso:<\/b> Cobrar el saldo<\/div>/.test(tCorto)
      && /\.grupo details\.paso:not\(\[open\]\) > summary \{[^}]*-webkit-line-clamp: 2/.test(fs.readFileSync(path.join(base, 'apps-script', 'Index.html'), 'utf8'))) {
    console.log('  ok    el próximo paso largo va en dos renglones y se abre al tocarlo; el corto, entero; los dos escapados');
  } else { fallas++; console.log('  FALLA el próximo paso: ' + tLargo.slice(0, 300)); }
  // 17/12 (AyL, 3.500 letras): a la vista solo la última nota; las anteriores, plegadas y contadas.
  corridos++;
  const resumenPaso = (tLargo.match(/<details class="paso"><summary>([\s\S]*?)<\/summary>/) || [])[1] || '';
  if (!/nota vieja/.test(resumenPaso) && /<details class="historial"><summary>Notas anteriores \(2\)<\/summary><p>26\/11 nota vieja/.test(tLargo) && /<p>20\/11 otra nota<\/p>/.test(tLargo)) {
    console.log('  ok    el próximo paso muestra solo la última nota; las anteriores van plegadas, contadas y sin «(antes)»');
  } else { fallas++; console.log('  FALLA el próximo paso: ' + tLargo.slice(0, 300)); }
  // 13/11: en la columna del formato quedan párrafos copiados del chat; la
  // tarjeta se veía rara. Largo: dos renglones y entero al tocarlo, como el paso.
  corridos++;
  const hf = cargarUI(Object.assign({}, datosBase, { eventos: [
    g({ grupo: 'Formato Largo', estado: 'confirmado', formato: 'Pidió una propuesta a medida. '.repeat(8) + '<b>x</b>', total: 10000, sena: 2000, saldo: 8000 }),
    g({ grupo: 'Formato Corto', estado: 'confirmado', formato: 'Tapeo privado', total: 10000, sena: 2000, saldo: 8000 })] })).vistaGrupos();
  const fLargo = hf.slice(hf.indexOf('Formato Largo'), hf.indexOf('Formato Corto')), fCorto = hf.slice(hf.indexOf('Formato Corto'), hf.indexOf('Formato Corto') + 1200);
  if (/<details class="dato"><summary>Pidió una propuesta/.test(fLargo) && !/<b>x<\/b>/.test(hf)
      && /<span class="k">Qué<\/span><span class="v">Tapeo privado<\/span>/.test(fCorto)
      && /\.grupo details\.dato:not\(\[open\]\) > summary \{[^}]*-webkit-line-clamp: 2/.test(fs.readFileSync(path.join(base, 'apps-script', 'Index.html'), 'utf8'))) {
    console.log('  ok    el formato largo va en dos renglones y se abre al tocarlo; el corto, entero; escapados');
  } else { fallas++; console.log('  FALLA el formato largo: ' + fLargo.slice(0, 300)); }
  corridos++;
  const tProp = tLargo.slice(0, 1500);
  if (/Seña pedida <b>/.test(tProp) && !/Saldo/.test(tProp.slice(0, tProp.indexOf('Próximo paso'))) && /Seña cobrada <b>/.test(tCorto) && /Saldo a cobrar <b>/.test(tCorto)) {
    console.log('  ok    en una propuesta dice «Seña pedida» y no lleva saldo; en un confirmado, «Seña cobrada» y saldo');
  } else { fallas++; console.log('  FALLA la seña: ' + tProp.slice(0, 400).replace(/<[^>]+>/g, ' ')); }

  // Leo, 24/10: «aparecen muchos grupos que no están confirmados ni nada… es mucha información».
  corridos++;
  const charla = h.slice(h.indexOf('<details><summary>En conversación (1)'), h.indexOf('<details><summary>Cobrados'));
  if (h.indexOf('<details><summary>En conversación (1)') !== -1 && charla.indexOf('Propuesta Uno') !== -1
      && h.slice(0, h.indexOf('<details>')).indexOf('Propuesta Uno') === -1) {
    console.log('  ok    las propuestas y consultas sin seña van plegadas en «En conversación», con su conteo');
  } else { fallas++; console.log('  FALLA las propuestas no quedaron plegadas: ' + (h.match(/<summary>[^<]*/g) || []).join(' | ')); }
  corridos++;
  // 14/11, Leo: «habría que sacar los grupos que pasaron».
  const ayer = new Date(); ayer.setDate(ayer.getDate() - 3);
  const isoAyer = ayer.getFullYear() + '-' + String(ayer.getMonth() + 1).padStart(2, '0') + '-' + String(ayer.getDate()).padStart(2, '0');
  const hpas = cargarUI(Object.assign({}, datosBase, { eventos: [
    g({ grupo: 'Consulta Pasada', estado: 'consulta', fecha: isoAyer, fechaTexto: 'miércoles ' + ayer.getDate() + '/' + (ayer.getMonth() + 1) }),
    g({ grupo: 'Consulta A Definir', estado: 'consulta', fecha: isoAyer, fechaTexto: 'a definir (pidieron el ' + ayer.getDate() + '/' + (ayer.getMonth() + 1) + ')' }),
    g({ grupo: 'Consulta Futura', estado: 'consulta' })] })).vistaGrupos();
  const enConv = hpas.slice(hpas.indexOf('<summary>En conversación'), hpas.indexOf('<details><summary>Cobrados'));
  const cerr = hpas.slice(hpas.indexOf('<details><summary>Cobrados'));
  if (enConv.indexOf('Consulta Pasada') === -1 && cerr.indexOf('Consulta Pasada') !== -1 && /Fecha pasada sin confirmar \(1\)/.test(cerr)
      && enConv.indexOf('Consulta A Definir') !== -1 && enConv.indexOf('Consulta Futura') !== -1) {
    console.log('  ok    una consulta con la fecha ya pasada sale de «En conversación» y queda plegada con lo cerrado');
  } else { fallas++; console.log('  FALLA grupos pasados: ' + (hpas.match(/<summary>[^<]*/g) || []).join(' | ')); }
  corridos++;
  const hs = cargarUI(Object.assign({}, datosBase, { eventos: [g({ grupo: 'Propuesta Con Seña', estado: 'propuesta', sena: 2000, total: 10000, saldo: 8000 }),
    g({ grupo: 'Consulta Sola', estado: 'consulta' })] })).vistaGrupos();
  const arriba = hs.slice(0, hs.indexOf('<details>'));
  if (!/Con seña/.test(arriba) && arriba.indexOf('Propuesta Con Seña') === -1 && arriba.indexOf('Consulta Sola') === -1
      && hs.indexOf('<summary>En conversación (2)') !== -1) {
    console.log('  ok    una propuesta con la seña pedida también va plegada (la seña no está pagada)');
  } else { fallas++; console.log('  FALLA con seña: ' + arriba.slice(0, 300)); }
  corridos++;
  const soloCharla = cargarUI(Object.assign({}, datosBase, { eventos: [g({ grupo: 'Consulta Sola', estado: 'consulta' })] })).vistaGrupos();
  if (/^<div class="vacio">No hay grupos confirmados\.<\/div><details><summary>En conversación \(1\)/.test(soloCharla)) {
    console.log('  ok    sin confirmados lo dice, y la charla sigue plegada abajo');
  } else { fallas++; console.log('  FALLA sin confirmados: ' + soloCharla.slice(0, 200)); }

  const sinServidor = Object.assign({}, datosBase); delete sinServidor.eventos;
  correr('solapa Grupos con un servidor viejo (sin eventos)', () => cargarUI(sinServidor).vistaGrupos());
  correr('solapa Grupos vacía', () => cargarUI(Object.assign({}, datosBase, { eventos: [] })).vistaGrupos());
}

// Las piezas se prueban sueltas; esto comprueba que estén enchufadas.
console.log('\n--- Que las piezas estén conectadas ---');
const fuente = fs.readFileSync(path.join(base, 'apps-script', 'Index.html'), 'utf8');
[['el aviso de novedades se pinta en Inicio, después de la agenda, lo urgente y las tareas',
  /var html = tarjetaAgenda\(\) \+ urgentes\.map\(avisoSinPlata\)\.join\(''\) \+[\s\S]{0,140}\(\/class="ag-mas"\/\.test\(tarjetaAgenda\(\)\) \? '' : renglonDeTareas\(\)\) \+ avisoDeNovedades\(\);/],
 ['y Hoy no lo pinta dos veces', /SOLAPA === 'inicio'\) p\.innerHTML = viejo \+ vistaInicio\(\);/],
 ['y NO en Plata, que es donde están los montos', /SOLAPA === 'plata'\) p\.innerHTML = viejo \+ vistaPlata/],
 ['cada estado que llega del servidor pasa por recibirEstado', /recibirEstado\(/],
 ['ya no se guarda la caché por afuera de recibirEstado', /^(?![\s\S]*guardarCache\(nuevo)/]
].forEach(([nombre, re]) => {
  corridos++;
  if (re.test(fuente)) console.log('  ok    ' + nombre);
  else { fallas++; console.log('  FALLA ' + nombre); }
});
const cuantos = (fuente.match(/recibirEstado\(/g) || []).length;
corridos++;
// 6 lugares traen datos: entrar con el PIN, la apertura, Actualizar, Responder (que
// devuelve el estado nuevo), y tachar una tarea (Hecho y su Deshacer). Más la definición: 7.
if (cuantos === 7) console.log('  ok    se usa en los 6 lugares que traen datos (más su definición)');
else { fallas++; console.log('  FALLA recibirEstado aparece ' + cuantos + ' veces, esperaba 7'); }


// El curso que ya empezó y se sigue pagando en cuotas: cerró la inscripción, así
// que no es vigente, pero hay plata por cobrar. Antes Plata solo miraba las
// vigentes y esas cuotas no aparecían en ningún lado. Datos inventados.
{
  console.log('\n--- Plata muestra el curso que se sigue cobrando en cuotas ---');
  const G = require('./cargar.js').cargar();
  const H = ['nombre','email','celular','actividad','horario','medio','comprobante','monto','verif','fecha','Edición'];
  const ed = 'Curso de cocina — Martes 19-21h';
  const crudo = {
    panelValores: [['Actividad','Edición','Cupo','Anotados','Quedan','Estado'],
      ['Curso de cocina', ed, '15', '2', '13', 'Cerrado']],
    panelFormulas: [['','','','','',''], ['','','', "=COUNTIF('Inscriptos Agosto 2026'!K:K;B2)", '','']],
    hojas: { 'Inscriptos Agosto 2026': [H,
      ['Carla Cuotas', 'carla@ejemplo.uy', '094000123', '', 'Martes', 'transferencia', '1', '4800', '', '', ed],
      ['Dora Sinplan', 'dora@ejemplo.uy', '', '', 'Martes', 'transferencia', '2', '4800', '', '', ed]] },
    extras: { 'Pagos en cuotas': [
      ['Alumno','Email','Grupo','Cuota','Monto','Fecha de pago','Medio','Comprobante','Estado','Observaciones'],
      // Una sola cuota en septiembre, el segundo mes de un curso de agosto: le toca la segunda.
      ['Carla Cuotas', 'carla@ejemplo.uy', 'Martes', '1', '4800', '', '', '', 'Pagada', '']] },
    generadoEn: new Date(2026, 8, 23).toISOString()
  };
  const est = JSON.parse(JSON.stringify(G.paraElTelefono(G.construirEstado(crudo, new Date(2026, 8, 23)))));
  const ui = cargarUI(est);
  const h = ui.vistaPlata();
  const deben = h.slice(h.indexOf('Falta que paguen'));
  [
    ['la edición aparece en "Por edición"', /Martes 19-21h/.test(h.slice(0, h.indexOf('Falta que paguen')))],
    ['a quien le toca la segunda cuota figura en "Falta que paguen"', /Carla Cuotas/.test(deben) && /cuota de septiembre/.test(deben)],
    ['quien no figura en la pestaña de cuotas no se lista como deudora', !/Dora Sinplan/.test(deben)],
    ['el total de arriba cuenta esa cuota', /Falta cobrar <b>\$\s?4\.800/.test(h)],
    ['y la tercera, que no venció, va aparte como "más adelante"', /Más adelante <b>\$\s?4\.800/.test(h)],
    ['quien está al día dice "Al día", no "undefined"', (() => {
      const alDia = JSON.parse(JSON.stringify(est));
      alDia.ediciones[0].personas.forEach(p => { if (p.nombre === 'Carla Cuotas') { p.estadoPago = 'al_dia'; p.saldo = 0; } });
      const g = cargarUI(alDia).vistaGente('');
      return /chip al_dia">Al día</.test(g) && !/undefined/.test(g);
    })()]
  ].forEach(([nombre, ok]) => {
    corridos++;
    if (ok) console.log('  ok    ' + nombre);
    else { fallas++; console.log('  FALLA ' + nombre + '\n        ' + h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').slice(0, 400)); }
  });
}

// Muchos recordatorios no pueden llenar la portada de tarjetas rojas: el 5/10
// hubo 12 alertas altas y Leo dijo «quedó con muchísimas alertas la app».
{
  console.log('\n--- Muchos recordatorios: la portada no se llena, van a Tareas ---');
  const { cargar } = require('./cargar.js');
  const G = cargar();
  const HREC = ['Qué','Para cuándo','Hora','Detalle','Estado','Quién lo cargó','Cargado el'];
  const recs = [];
  for (let i = 1; i <= 9; i++) recs.push(['Cosa de prueba número ' + i, i <= 5 ? '05/10/2026' : '', '', 'Detalle largo de la cosa ' + i, 'Pendiente', '', '']);
  recs.push(['Cosa para más adelante', '20/10/2026', '', 'Detalle', 'Pendiente', '', '']);
  const crudo = {
    panelValores: [['Actividad','Edición','Cupo','Anotados','Quedan','Estado'], ['Curso de cocina', 'Curso de cocina — Octubre 2026', '15', '0', '15', 'Abierto']],
    panelFormulas: [['','','','','',''], ['','','',"=COUNTIF('Inscriptos Octubre 2026'!K:K;B2)",'','']],
    hojas: { 'Inscriptos Octubre 2026': [['nombre','email','celular','actividad','horario','medio','comprobante','monto','verif','fecha','Edición']] },
    extras: { 'Recordatorios': [HREC].concat(recs),
              'Pagos en persona': [['Nombre','Canal','Edición','Día acordado','Hora','Monto','Estado','Tally','Notas','Cargado el'],
                                   ['Visita Prueba', '', 'Curso de cocina — Octubre 2026', '', '', '', 'Pendiente', '', '', '']] }
  };
  const est = JSON.parse(JSON.stringify(G.paraElTelefono(G.construirEstado(crudo, new Date(2026, 9, 5, 10)))));
  const ui = cargarUI(est);
  const c = ui.vistaInicio(), a = ui.vistaAlertas();
  const tarjetas = (h) => (h.match(/class="aviso /g) || []).length;
  [
    ['la portada ya no tiene la tarjeta «Pendientes»: los recordatorios no se listan en Hoy',
      !/class="pend/.test(c) && !/>Pendientes</.test(c) && !c.includes('Cosa de prueba número') && !/tarjetaPendientes/.test(fuente)],
    ['en su lugar, un renglón que cuenta las tareas y lleva a Tareas', /data-ir="tareas"><span>10 tareas pendientes<\/span>/.test(c)],
    ['el renglón no muestra el detalle de los recordatorios', !c.includes('Detalle largo de la cosa')],
    ['en Alertas lo de HOY va antes que lo que no tiene fecha', a.indexOf('Cosa de prueba número 5') < a.indexOf('Cosa de prueba número 6') && (() => {
      const e2 = JSON.parse(JSON.stringify(est)); e2.alertas.reverse();
      const a2 = cargarUI(e2).vistaAlertas(); return a2.indexOf('número 1<') < a2.indexOf('número 9<'); })()],
    ['la visita sigue en Alertas', /Visita Prueba viene al estudio a pagar/.test(a)],
    ['dentro de cada grupo de Alertas no se repite «— HOY» en cada título (ya lo dice el subtítulo del grupo)', !/<summary>[^<]*— HOY/.test(a) && /<summary>Cosa de prueba número 1</.test(a)],
    ['en Alertas los recordatorios también van agrupados', /grupo-recs">Hoy</.test(a) && /grupo-recs">Más adelante</.test(a)],
    ['en Alertas cada recordatorio y la visita tienen su detalle, plegado', (a.match(/<details class="rec/g) || []).length === 11 && a.includes('Detalle largo de la cosa 3')],
    ['en Alertas los recordatorios no son tarjetas grandes', tarjetas(a) <= 2]
  ].forEach(([nombre, ok]) => {
    corridos++;
    if (ok) console.log('  ok    ' + nombre);
    else { fallas++; console.log('  FALLA ' + nombre + '\n        cupos: ' + tarjetas(c) + ' tarjetas; alertas: ' + tarjetas(a)); }
  });
}

// Responder un recordatorio desde el celu (Leo, 5/10: «decir que Paula puede
// hacer octubre y noviembre, y que Claude lo sepa»).
{
  console.log('\n--- Responder recordatorios desde la app ---');
  const { cargar } = require('./cargar.js');
  const G = cargar();
  const HREC = ['Qué','Para cuándo','Hora','Detalle','Estado','Quién lo cargó','Cargado el'];
  const crudo = {
    panelValores: [['Actividad','Edición','Cupo','Anotados','Quedan','Estado'], ['Curso de cocina', 'Curso de cocina — Octubre 2026', '15', '0', '15', 'Abierto']],
    panelFormulas: [['','','','','',''], ['','','',"=COUNTIF('Inscriptos Octubre 2026'!K:K;B2)",'','']],
    hojas: { 'Inscriptos Octubre 2026': [['nombre','email','celular','actividad','horario','medio','comprobante','monto','verif','fecha','Edición']] },
    extras: { 'Recordatorios': [HREC,
      ['Decidir si Prueba puede ir', '05/10/2026', '', 'Preguntó por mensaje', 'Pendiente', 'Seguimiento', ''],
      ['Decidir otra cosa', '05/10/2026', '', 'Detalle', 'Pendiente', '', ''],
      ['Algo delegado', '', '', 'Lo hace: auditoría', 'Delegado', '', '']] },
    respuestas: { 'decidir si prueba puede ir': { texto: 'Sí <b>puede</b> octubre y noviembre', cuando: '2026-10-05T14:00:00.000Z' } }
  };
  const est = JSON.parse(JSON.stringify(G.paraElTelefono(G.construirEstado(crudo, new Date(2026, 9, 5, 10)))));
  const ui = cargarUI(est);
  const c = ui.vistaInicio(), a = ui.vistaAlertas();
  const seccionResp = a.split('Ya respondiste')[1] || '';
  [
    ['cada recordatorio pendiente tiene su botón Responder', /data-responder="decidir otra cosa">Responder</.test(a)],
    ['lo ya respondido va en su sección, con la respuesta a la vista', /Ya respondiste: lo hace Claude \(1\)/.test(a) && seccionResp.includes('Decidir si Prueba puede ir')],
    ['lo ya respondido se puede corregir', /data-responder="decidir si prueba puede ir">Cambiar la respuesta</.test(a)],
    ['la respuesta se muestra escapada, no como HTML', a.includes('&lt;b&gt;puede&lt;/b&gt;') && !a.includes('<b>puede</b>')],
    ['lo delegado no se muestra en ningún lado', !/Algo delegado/.test(a) && !/Algo delegado/.test(c) && !/Lo están haciendo las sesiones/.test(a)],
    ['lo respondido no cuenta en Tareas ni en el renglón de Hoy: lo hace Claude', /data-ir="tareas"><span>1 tarea pendiente<\/span>/.test(c) &&
      !/Decidir si Prueba/.test(ui.vistaTareas()) && /Decidir otra cosa/.test(ui.vistaTareas())],
    ['la respuesta va por POST, no en la dirección', /method: 'POST'/.test(fuente) && !/accion=responder/.test(fuente)],
    ['si falla, lo escrito no se pierde', /Lo que escribiste sigue acá/.test(fuente)],
    ['al guardar, la pantalla va hasta la confirmación (lo respondido se muda de sección)', /querySelector\('\.resp-ok'\)[\s\S]{0,80}scrollIntoView/.test(fuente)]
  ].forEach(([nombre, ok]) => {
    corridos++;
    if (ok) console.log('  ok    ' + nombre);
    else { fallas++; console.log('  FALLA ' + nombre); }
  });
}

// Leo, 5/10: «no me pongas los carteles de restricción adelante, no tiene
// sentido» / «eso es para cada actividad».
{
  console.log('\n--- Las restricciones van en su actividad, no adelante ---');
  const { cargar } = require('./cargar.js');
  const G = cargar();
  const H = ['nombre','email','celular','actividad','horario','medio','comprobante','monto','verif','fecha','Edición','', 'Alergias'];
  // Fecha relativa a hoy: con el 20/11 fijo, la prueba se rompió cuando esa fecha pasó (23/11).
  const enCinco = new Date(); enCinco.setDate(enCinco.getDate() + 5);
  const dd = (n) => String(n).padStart(2, '0');
  const ED = 'Taller de tapeo — ' + dd(enCinco.getDate()) + '/' + dd(enCinco.getMonth() + 1) + '/' + enCinco.getFullYear();
  const crudo = {
    panelValores: [['Actividad','Edición','Cupo','Anotados','Quedan','Estado'], ['Taller de tapeo', ED, '12', '2', '10', 'Abierto']],
    panelFormulas: [['','','','','',''], ['','','',"=COUNTIF('Inscriptos Noviembre 2026'!K:K;B2)",'','']],
    hojas: { 'Inscriptos Noviembre 2026': [H,
      ['Persona Prueba', 'p@ejemplo.com', '', 'Taller de tapeo', '', 'Tikzet', 'Tikzet - Pago aprobado', '2600', '', '01/11/2026', ED, '', 'Sin <b>gluten</b>'],
      ['Otra Prueba', 'o@ejemplo.com', '', 'Taller de tapeo', '', 'Tikzet', 'Tikzet - Pago aprobado', '2600', '', '01/11/2026', ED, '', 'No sé']] },
    extras: {}
  };
  const est = JSON.parse(JSON.stringify(G.paraElTelefono(G.construirEstado(crudo, new Date()))));
  const ui = cargarUI(est);
  const c = ui.vistaInicio(), a = ui.vistaAlertas();
  [
    ['no hay cartel de restricción en la portada', !/Restricción alimentaria/.test(c) && !/class="aviso[^"]*">[^]*?gluten/.test(c.split('class="tarjeta')[0])],
    ['la restricción está en la tarjeta de su actividad, a la vista', /class="restr"><b>Restricción:<\/b> Persona Prueba — Sin &lt;b&gt;gluten&lt;\/b&gt;/.test(ui.vistaCupos())],
    ['y en Inicio la fecha avisa que hay una restricción', /prox-marca">1 restricción</.test(c)],
    ['«No sé» no aparece como restricción', !c.includes('Otra Prueba —')],
    ['tampoco va en Alertas', !/gluten/.test(a)]
  ].forEach(([nombre, ok]) => {
    corridos++;
    if (ok) console.log('  ok    ' + nombre);
    else { fallas++; console.log('  FALLA ' + nombre + '\n        ' + c.slice(0, 300)); }
  });
}

{
  console.log('\n--- Lo que no ocupa cupo va plegado ---');
  const est = { forma: 3, generadoEn: new Date().toISOString(), hoy: new Date().toISOString(), ediciones: [], giftCards: [], espera: [], alertas: [],
    fueraDeCupo: [{ nombre: 'Persona Anulada', edicion: 'Anulado — duplicado' }] };
  let c = '';
  try { c = cargarUI(est).vistaCupos(); } catch (e) { c = 'ERROR ' + e.message; }
  corridos++;
  if (/<details><summary>1 anotado que no ocupa cupo[^<]*<\/summary>(?:(?!<\/details>)[\s\S])*Persona Anulada/.test(c)) console.log('  ok    los anulados van plegados, con la cantidad');
  else { fallas++; console.log('  FALLA los anulados van plegados, con la cantidad\n        ' + c.slice(0, 300)); }
}

{
  console.log('\n--- Gente: el acompañante va debajo de quien lo trae ---');
  const per = (nombre) => ({ nombre, estadoPago: 'pago', hoja: 'H', fila: nombre.length });
  const est = { forma: 3, generadoEn: new Date().toISOString(), hoy: new Date().toISOString(), giftCards: [], espera: [], alertas: [], fueraDeCupo: [],
    ediciones: [{ id: 'e1', edicion: 'Taller X', titulo: 'Taller X', vigente: true, personas: [per('Zoe Prueba'), per('Acompañante sin nombre de Zoe Prueba'), per('Bea Prueba')], pendientes: [] }] };
  let g = '';
  try { g = cargarUI(est).vistaGente(''); } catch (e) { g = 'ERROR ' + e.message; }
  const i = (t) => g.indexOf('>' + t + '<');
  corridos++;
  if (i('Bea Prueba') >= 0 && i('Bea Prueba') < i('Zoe Prueba') && i('Zoe Prueba') < i('Acompañante sin nombre de Zoe Prueba')) console.log('  ok    el acompañante queda debajo de quien lo trae');
  else { fallas++; console.log('  FALLA el acompañante queda debajo de quien lo trae\n        ' + [i('Bea Prueba'), i('Zoe Prueba'), i('Acompañante sin nombre de Zoe Prueba')]); }
}

// 29/12 (Leo: «chequeá cómo quedó, más que nada lo visual»): las fechas se leen igual
// que en Hoy, y la tarjeta de Cupos lleva la fecha y cuántos van en un solo renglón.
{
  console.log('\n--- Las fechas se leen igual en todas las solapas ---');
  const DIAS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
  const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  const dma = (f) => ('0' + f.getDate()).slice(-2) + '/' + ('0' + (f.getMonth() + 1)).slice(-2) + '/' + f.getFullYear();
  const linda = (f) => DIAS[f.getDay()] + ' ' + f.getDate() + ' de ' + MESES[f.getMonth()];
  const viene = new Date(); viene.setHours(12, 0, 0, 0); viene.setDate(viene.getDate() + 40);
  const vieja = new Date(viene.getFullYear() - 2, 4, 9, 12);
  const ed = (id, f, mas) => Object.assign({ id, titulo: 'Taller de prueba', subtitulo: dma(f), edicion: 'Taller de prueba — ' + dma(f), inicio: f.toISOString(), fecha: f.toISOString(),
    anotados: 1, cupo: 12, quedan: 11, ocupacion: 1 / 12, abierta: true, vigente: true, recaudado: 100, saldo: 0, pendientes: [], restricciones: [],
    personas: [{ nombre: 'Persona ' + id, estadoPago: 'completo', hoja: 'H', fila: id.length }] }, mas);
  const est = { forma: 3, generadoEn: new Date().toISOString(), hoy: new Date().toISOString(), giftCards: [], espera: [], alertas: [], fueraDeCupo: [],
    resumen: { tikzet: { entradas: 0, recaudado: 0, porEdicion: [], historico: { entradas: 0 } } },
    ediciones: [ed('viene', viene), ed('vieja-x', vieja, { vigente: false, abierta: false })] };
  const u = cargarUI(est);
  const cu = u.vistaCupos(), ge = u.vistaGente('');
  const chf = (que, bien, d) => { corridos++; if (bien) console.log('  ok    ' + que); else { fallas++; console.log('  FALLA ' + que + '\n        ' + d); } };
  chf('en Cupos la fecha va con su día y al lado cuántos van',
    cu.indexOf('<div class="cupo-fila"><div class="cual">' + linda(viene) + '</div><div class="cifra"><span class="grande">1</span><span class="de">de 12</span></div></div>') !== -1, cu.slice(0, 700));
  chf('los lugares libres siguen a la vista, al pie de la tarjeta', /class="pie"><span><b>11<\/b> lugares libres<\/span>/.test(cu), cu.slice(0, 900));
  chf('en Gente, el taller arriba y su fecha abajo', ge.indexOf('Taller de prueba<small>' + linda(viene) + '</small>') !== -1, ge.slice(0, 500));
  chf('lo que pasó otro año lleva el año', ge.indexOf(linda(vieja) + ' de ' + vieja.getFullYear() + '<') !== -1 && ge.indexOf(linda(viene) + ' de ') === -1, ge);
  chf('no queda ninguna fecha con barras en Cupos ni en Gente', !/\d\d\/\d\d\/\d{4}/.test(cu + ge), (cu + ge).match(/.{40}\d\d\/\d\d\/\d{4}/));
  const css = require('fs').readFileSync(require('path').join(__dirname, '../apps-script/Index.html'), 'utf8');
  chf('lo plegado se ve como botón, con una sola flecha', /\.fl, details:not\(\[class\]\) > summary::after, details\.rec > summary::after \{\s*content: ''/.test(css) && !/[▾▴]/.test(cu + ge) && /class="fl"/.test(cu) && /class="fl"/.test(ge), 'quedó una flecha escrita');
  // 1/1: doce talleres de febrero eran doce tarjetas grandes.
  const lejos = (n, mas) => ed('lejos-' + n, new Date(new Date().getFullYear(), new Date().getMonth(), new Date().getDate() + 30 + n), mas);
  const cerca = lejos(-20);
  const conLejos = (l) => cargarUI(Object.assign({}, est, { ediciones: [cerca].concat(l) })).vistaCupos();
  const cuatro = conLejos([lejos(4), lejos(1, { titulo: 'Taller de Pan Sin Gluten', pendientes: [{}] }), lejos(2, { abierta: false }), lejos(3)]);
  const sl = cuatro.slice(cuatro.indexOf('Talleres que vienen más adelante (4)'));
  const dia = (n) => linda(new Date(new Date().getFullYear(), new Date().getMonth(), new Date().getDate() + 30 + n));
  chf('los talleres que faltan más de tres semanas van juntos, un renglón cada uno y por fecha',
    cuatro.indexOf('Talleres que vienen más adelante (4)') > cuatro.indexOf('cupo-fila') && (sl.match(/class="curso-renglon"/g) || []).length === 4 &&
    [1, 2, 3, 4].map((n) => sl.indexOf(dia(n))).every((p, i, a) => p !== -1 && (!i || p > a[i - 1])), sl.slice(0, 900));
  chf('el renglón dice el taller, cuántos van, los libres, y avisa si falta un pago o está cerrado',
    sl.indexOf('<span class="cr-nom">Pan<small>' + dia(1) + ' · 1 con el pago pendiente</small></span><span class="cr-cuenta"><span><b class="hay">1 de 12</b></span><span>11 libres</span></span>') !== -1 &&
    sl.indexOf(dia(2) + ' · cerrada') !== -1, sl.slice(0, 900));
  chf('con pocos talleres lejos siguen en tarjeta', !/más adelante/.test(conLejos([lejos(1), lejos(2), lejos(3)])), '');
  chf('las solapas quedan fijas al bajar y no tapan lo que se abre', /nav \{[^}]*position: sticky; top: 0/.test(css) && !/header \{[^}]*sticky/.test(css) && /\.cabeza \{ scroll-margin-top/.test(css), '');
  chf('en Tareas, lo pendiente es un círculo vacío', /\.tilde \{[^}]*color: transparent/.test(css) && /\.tilde::before \{[^}]*border: 2px solid var\(--tenue\)/.test(css), '');
  // Plata: un pago a favor no es «$ 0», y las cuotas van debajo del importe.
  const plataDe = (mas) => cargarUI(Object.assign({}, est, { tikzet: est.resumen.tikzet, ediciones: [ed('viene', viene, mas)] })).vistaPlata();
  const persona = (x) => ({ nombre: 'Ana Prueba', hoja: 'H', fila: 2, estadoPago: x });
  chf('en Plata, quien entra con un pago anterior dice «Cubierto» y no «$ 0»',
    /class="importe"><small>Cubierto<\/small><\/span>/.test(plataDe({ recaudado: 0, personas: [persona('cubierto')] })) &&
    !/Cubierto/.test(plataDe({ recaudado: 0, personas: [persona('cubierto'), persona('sin_pago')] })), plataDe({ recaudado: 0, personas: [persona('cubierto')] }).slice(0, 1500));
  chf('en Plata, las cuotas que faltan van debajo de lo cobrado', /<small>\+ \$\s?4\.800 en cuotas<\/small>/.test(plataDe({ recaudado: 9600, porVencer: 4800, personas: [persona('al_dia')] })), '');
  const curso = cargarUI(Object.assign({}, est, { ediciones: [ed('viene', viene, { titulo: 'Curso de cocina', subtitulo: 'Marzo 2099 (Jueves 10-12h)' }), ed('vieja-x', vieja, { titulo: 'Curso de cocina', subtitulo: 'Marzo 2020 (Jueves 10-12h)', vigente: false })] })).vistaGente('');
  chf('el grupo del curso se lee «Marzo · Jueves 10-12h», con el año solo si ya pasó', />Marzo · Jueves 10-12h</.test(curso) && />Marzo 2020 · Jueves 10-12h</.test(curso), curso.slice(0, 900));
}

// Revisión de diseño del 5/10: contraste AA (4,5) en los dos modos y 44 px para el dedo.
{
  console.log('\n--- Contraste y tamaño táctil ---');
  const claro = {}, oscuro = {};
  const root = fuente.match(/:root\s*\{([^}]*)\}/)[1];
  const dark = fuente.match(/@media \(prefers-color-scheme: dark\)\s*\{\s*:root[^{]*\{([^}]*)\}/)[1];
  root.replace(/--([\w-]+):\s*(#[0-9A-Fa-f]{6})/g, (m, k, v) => { claro[k] = v; });
  Object.assign(oscuro, claro);
  dark.replace(/--([\w-]+):\s*(#[0-9A-Fa-f]{6})/g, (m, k, v) => { oscuro[k] = v; });
  const lum = (h) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255)
    .map(v => v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4))
    .reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0);
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const pares = [['tenue', 'fondo'], ['tenue', 'papel'], ['tenue', 'crema'], ['ambar', 'ambar-fondo'], ['dorado', 'crema'],
                 ['texto', 'papel'], ['papel', 'rojo'], ['rojo', 'papel']];
  const flojos = [];
  [['claro', claro], ['oscuro', oscuro]].forEach(([modo, t]) => pares.forEach(([c, f]) => {
    const r = ratio(t[c], t[f]); if (r < 4.5) flojos.push(modo + ' ' + c + '/' + f + ' ' + r.toFixed(2));
  }));
  const toques = ['.solapa {', '.refrescar {', 'details.rec > summary {', '.responder {', 'details > summary {'];
  const sinAlto = toques.filter(sel => { const i = fuente.indexOf('  ' + sel); return i < 0 || !/min-height:\s*44px/.test(fuente.slice(i, fuente.indexOf('}', i))); });
  [
    ['todos los textos secundarios pasan el contraste en los dos modos', flojos.length === 0, flojos.join(', ')],
    ['el numerito rojo no usa blanco fijo (en modo oscuro el rojo es claro)', /\.globo \{[^}]*color: var\(--papel\)/.test(fuente), ''],
    ['lo que se toca mide al menos 44 px de alto', sinAlto.length === 0, sinAlto.join(', ')]
  ].forEach(([nombre, ok, det]) => {
    corridos++;
    if (ok) console.log('  ok    ' + nombre);
    else { fallas++; console.log('  FALLA ' + nombre + '\n        ' + det); }
  });
}

// La agenda de «Hoy» (1/12): lo primero que ve Leo al abrir la app. Calendario,
// visitas que vienen a pagar y recordatorios de hoy en una lista corta, con el
// día en español. Es la portada: nada de plata, y todo lo que viene de afuera
// (títulos de Google Calendar, texto de la planilla) escapado.
console.log('\n--- Hoy: la agenda del día ---');
{
  const datos = JSON.parse(fs.readFileSync(path.join(base, 'local', 'fixture.json'), 'utf8'));
  const Gh = require('./cargar.js').cargar();
  const AHORA = new Date();
  const est = JSON.parse(JSON.stringify(Gh.paraElTelefono(Gh.construirEstado(datos, AHORA))));
  const conAgenda = (agenda, hoyEstudio) => {
    const e = JSON.parse(JSON.stringify(est));
    delete e.agenda; delete e.hoyEnElEstudio;
    if (agenda !== undefined) e.agenda = agenda;
    if (hoyEstudio !== undefined) e.hoyEnElEstudio = hoyEstudio;
    return e;
  };
  const inicio = (agenda, hoyEstudio) => cargarUI(conAgenda(agenda, hoyEstudio)).vistaInicio();
  const ev = (titulo, todoElDia, hora, horaFin) => ({ titulo, todoElDia, hora: hora || '', horaFin: horaFin || '' });
  const filas = (h) => (h.match(/class="ag-fila"/g) || []).length;
  const pos = (h, t) => h.indexOf(t);
  const chequear = (nombre, ok, detalle) => {
    corridos++;
    if (ok) console.log('  ok    ' + nombre);
    else { fallas++; console.log('  FALLA ' + nombre + (detalle ? '\n        ' + String(detalle).slice(0, 300) : '')); }
  };

  const dias = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
  const meses = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  const titulo = 'Hoy, ' + dias[AHORA.getDay()] + ' ' + AHORA.getDate() + ' de ' + meses[AHORA.getMonth()];
  const lleno = inicio(
    { eventos: [ev('Clase de prueba', false, '19:00', '21:30'), ev('Feriado de prueba', true), ev('Compras de prueba', false, '09:00', '09:45'),
                ev('   ', false, '08:00', '08:30'), ev('', true), ev('Cumpleaños de Fulano Test', true)] },
    { visitas: [{ nombre: 'Mengana Prueba', hora: '10:30', edicion: 'Taller de prueba' }, { nombre: 'Zutana Test', hora: '', edicion: '' }],
      recordatoriosHoy: [{ que: 'Llamar a Fulano Test', hora: '12:00' }, { que: 'Cosa sin hora de prueba', hora: '' }] });

  chequear('la agenda dice «Hoy,» y el día de hoy en español, con la fecha', lleno.indexOf('>' + titulo + '<') !== -1, titulo);
  chequear('la agenda es lo primero de la pantalla, arriba de los pendientes y de las próximas fechas',
    lleno.indexOf('<div class="agenda">') === 0 && pos(lleno, 'class="agenda"') < pos(lleno, 'Cómo vienen las inscripciones'), lleno.slice(0, 80));
  chequear('sigue todo lo que ya tenía Inicio: lo que viene y el botón a Cupos',
    /Cómo vienen las inscripciones/.test(lleno) && /data-ir="cupos"/.test(lleno), '');
  const orden = ['Feriado de prueba', 'Cumpleaños de Fulano Test', 'Compras de prueba', 'Viene Mengana Prueba · Taller de prueba',
                 'Llamar a Fulano Test', 'Clase de prueba', 'Viene Zutana Test', 'Cosa sin hora de prueba'].map(t => pos(lleno, t));
  chequear('el orden: todo el día primero, después por hora mezclando calendario, visitas y recordatorios, y lo sin hora al final',
    orden.every(i => i !== -1) && orden.every((x, i) => i === 0 || orden[i - 1] < x), JSON.stringify(orden));
  chequear('los eventos de todo el día dicen «Todo el día» y los otros su hora de inicio y de fin',
    (lleno.match(/Todo el día/g) || []).length === 2 && /19:00<small>21:30<\/small>/.test(lleno), '');
  const repetida = inicio({ eventos: [ev('Mengana paga el curso', false, '10:30')] },
    { visitas: [{ nombre: 'Mengána Prueba', hora: '10:30', edicion: 'Taller de prueba' }, { nombre: 'Zutana Test', hora: '10:30', edicion: '' },
                { nombre: 'Perengana Test', hora: '11:00', edicion: '' }],
      recordatoriosHoy: [{ que: 'Cobrarle a Perengana', hora: '12:00' }] });
  chequear('una visita que Leo ya anotó en el calendario a la misma hora no se repite como «Viene …»; las otras sí',
    /Mengana paga el curso/.test(repetida) && !/Viene Mengána/.test(repetida) && /Viene Zutana Test/.test(repetida) &&
    /Viene Perengana Test/.test(repetida) && /Cobrarle a Perengana/.test(repetida), repetida.replace(/<[^>]+>/g, ' '));
  chequear('un evento sin título (vacío o solo espacios) no aparece, aunque el servidor lo mande',
    filas(lleno) === 8 && !/08:00/.test(lleno), 'filas: ' + filas(lleno));

  const conError = inicio({ eventos: [], error: 'No pude leer el calendario.' }, { visitas: [], recordatoriosHoy: [] });
  chequear('si el calendario no se pudo leer, lo dice en una línea chica',
    /class="ag-error">No pude leer el calendario</.test(conError) && /\.ag-error \{[^}]*font-size: 12px/.test(fuente), '');
  chequear('y con el calendario sin leer no dice «Nada agendado» (no se sabe)', !/Nada agendado para hoy/.test(conError), '');
  const conErrorYVisita = inicio({ eventos: [], error: 'x' }, { visitas: [{ nombre: 'Mengana Prueba', hora: '10:30', edicion: '' }], recordatoriosHoy: [] });
  chequear('con el calendario sin leer, las visitas de hoy se ven igual',
    /Viene Mengana Prueba/.test(conErrorYVisita) && /No pude leer el calendario/.test(conErrorYVisita), '');

  const conSinHora = inicio({ eventos: [ev('Clase de prueba', false, '10:00', '11:00')] },
    { visitas: [], recordatoriosHoy: [{ que: 'Llamar sin hora de prueba', hora: '' }] });
  const soloSinHora = inicio({ eventos: [] }, { visitas: [], recordatoriosHoy: [{ que: 'Llamar sin hora de prueba', hora: '' }] });
  chequear('lo que no tiene hora va abajo, bajo «Sin hora»; si nada tiene hora, sin rótulo',
    pos(conSinHora, 'Clase de prueba') !== -1 && pos(conSinHora, 'Clase de prueba') < pos(conSinHora, '<div class="ag-sep">Sin hora</div>') &&
    pos(conSinHora, '<div class="ag-sep">Sin hora</div>') < pos(conSinHora, 'Llamar sin hora de prueba') &&
    (conSinHora.match(/ag-sep/g) || []).length === 1 && /Llamar sin hora de prueba/.test(soloSinHora) && !/ag-sep/.test(soloSinHora), conSinHora.slice(0, 500));
  const vacia = inicio({ eventos: [] }, { visitas: [], recordatoriosHoy: [] });
  chequear('sin nada para hoy dice «Nada agendado para hoy»', /Nada agendado para hoy/.test(vacia) && filas(vacia) === 0 && !/No pude leer/.test(vacia), '');

  // Lo guardado de otro día no se muestra como la agenda de hoy.
  {
    const e = conAgenda({ eventos: [ev('Clase de prueba', false, '19:00')] }, { visitas: [], recordatoriosHoy: [] });
    const ayer = new Date(AHORA); ayer.setDate(ayer.getDate() - 1);
    e.hoy = ayer.toISOString();
    const vieja = cargarUI(e).vistaInicio();
    chequear('una agenda guardada de ayer no se muestra como la de hoy: dice de qué día es y pide Actualizar',
      !/Clase de prueba/.test(vieja) && new RegExp('Lo guardado es del ' + ayer.getDate() + '/' + (ayer.getMonth() + 1) + '\\.').test(vieja) &&
      /Tocá Actualizar/.test(vieja) && vieja.indexOf('>' + titulo + '<') !== -1, vieja.slice(0, 200));
  }

  // Los datos que el teléfono tenía guardados de antes no traen agenda ni hoyEnElEstudio.
  let sinAgenda = '', fallo = '';
  try { sinAgenda = inicio(undefined, undefined); } catch (e) { fallo = e.message; }
  chequear('un estado sin agenda ni hoyEnElEstudio (datos viejos del teléfono) no rompe y muestra el día',
    !fallo && sinAgenda.indexOf('>' + titulo + '<') !== -1 && /Nada agendado para hoy/.test(sinAgenda) && /Cómo vienen las inscripciones/.test(sinAgenda), fallo);
  correr('solapa Hoy sin agenda', () => inicio(undefined, undefined));
  correr('solapa Hoy con agenda', () => lleno);
  correr('solapa Hoy con la agenda a medias (sin listas)', () => inicio({}, {}));
  correr('solapa Hoy con agenda en null', () => inicio(null, null));

  // Es la portada: sin montos. Los títulos del calendario y las notas de la planilla
  // los escribe Leo a mano y a veces llevan un precio.
  const conMonto = inicio({ eventos: [ev('Cobrar $4.800 a Fulano Test', false, '10:00'), ev('Seña de U$S 20 del grupo', true)] },
    { visitas: [{ nombre: 'Mengana Prueba', hora: '11:00', edicion: 'Brunch ($ 1.500)' }], recordatoriosHoy: [{ que: 'Pasar US$ 5,44 al banco', hora: '12:00' }] });
  chequear('un monto en un título sale como «un monto», en eventos, visitas y recordatorios',
    /Cobrar un monto a Fulano Test/.test(conMonto) && /Seña de un monto del grupo/.test(conMonto) &&
    /Pasar un monto al banco/.test(conMonto) && /Viene Mengana Prueba · Brunch</.test(conMonto), conMonto.slice(0, 600));
  chequear('y no queda ningún $ en la agenda', !/\$/.test(conMonto.split('Cómo vienen')[0]), '');

  const hostil = inicio({ eventos: [ev('<img src=x onerror=alert(1)>Fulano Test', false, '10:00'), ev('"><script>alert(2)</script>', true)] },
    { visitas: [{ nombre: '<b>Mengana Prueba</b>', hora: '<i>9</i>', edicion: '<u>x</u>' }], recordatoriosHoy: [{ que: '<svg onload=alert(3)>', hora: '' }] });
  // Hasta donde termina la agenda: desde tres semanas antes del tapeo abajo van las
  // próximas fechas, que tienen su propia <b>, y esta prueba iba a fallar sola el 21/1.
  const agendaHostil = hostil.split(/Cómo vienen|class="prox"/)[0];
  chequear('los títulos y nombres con HTML se escapan: no queda ninguna etiqueta de afuera',
    !/<(img|script|svg|b>|i>|u>)/.test(agendaHostil) && /&lt;img src=x onerror=alert\(1\)&gt;Fulano Test/.test(agendaHostil), agendaHostil.slice(0, 400));

  chequear('la solapa se muestra como «Hoy» (por dentro sigue siendo inicio)',
    /\['inicio', 'Hoy', 0, false\]/.test(fuente) && !/\['inicio', 'Inicio'/.test(fuente) && /var SOLAPA = 'inicio'/.test(fuente), '');
}

// La pantalla Tareas (2/12): recordatorios de la planilla y To Do de Microsoft, cada
// uno con su ✓. Las fechas son siempre relativas a hoy (con una fija, la prueba se
// rompe sola mañana) y los nombres, inventados.
console.log('\n--- Tareas: recordatorios de la planilla y To Do ---');
{
  const datos = JSON.parse(fs.readFileSync(path.join(base, 'local', 'fixture.json'), 'utf8'));
  const Gt = require('./cargar.js').cargar();
  const AHORA = new Date();
  const hoy0 = new Date(AHORA.getFullYear(), AHORA.getMonth(), AHORA.getDate());
  const diaMas = (n) => new Date(hoy0.getFullYear(), hoy0.getMonth(), hoy0.getDate() + n);
  const dma = (d) => String(d.getDate()).padStart(2, '0') + '/' + String(d.getMonth() + 1).padStart(2, '0') + '/' + d.getFullYear();
  const base0 = JSON.parse(JSON.stringify(Gt.paraElTelefono(Gt.construirEstado(datos, AHORA))));
  const conTareas = (recordatorios, todo) => {
    const e = JSON.parse(JSON.stringify(base0));
    delete e.recordatorios; delete e.todo;
    if (recordatorios !== undefined) e.recordatorios = recordatorios;
    if (todo !== undefined) e.todo = todo;
    return e;
  };
  const rec = (fila, que, dia, hora) => ({ fila, que, dia: dia ? dma(dia) : '', hora: hora || '', clave: que.toLowerCase() });
  const td = (id, titulo, vence, importance) => ({ id, titulo, vence: vence ? dma(vence) : '', importance: importance || 'normal' });
  const chequear = (nombre, ok, detalle) => {
    corridos++;
    if (ok) console.log('  ok    ' + nombre);
    else { fallas++; console.log('  FALLA ' + nombre + (detalle ? '\n        ' + String(detalle).slice(0, 400) : '')); }
  };
  const pos = (h, t) => h.indexOf(t);
  const enOrden = (h, lista) => { const p = lista.map(t => pos(h, t)); return p.every(i => i !== -1) && p.every((x, i) => i === 0 || p[i - 1] < x); };

  // --- el orden de los recordatorios ---
  const recs = [
    rec(9, 'Sin fecha uno de prueba', null), rec(8, 'Futuro lejano de prueba', diaMas(9), '10:00'),
    rec(7, 'Atrasado reciente de prueba', diaMas(-1), '09:00'), rec(6, 'Hoy tarde de prueba', diaMas(0), '18:00'),
    rec(5, 'Atrasado viejo de prueba', diaMas(-6), '08:00'), rec(4, 'Hoy sin hora de prueba', diaMas(0), ''),
    rec(3, 'Mañana de prueba', diaMas(1), ''), rec(2, 'Hoy temprano de prueba', diaMas(0), '08:30'),
    rec(10, 'Sin fecha dos de prueba', null)
  ];
  const ui = cargarUI(conTareas(recs, { tareas: [] }));
  const v = ui.vistaTareas();
  chequear('los recordatorios van: atrasados (el más viejo primero), después por fecha y hora, y sin fecha al final',
    enOrden(v, ['Atrasado viejo de prueba', 'Atrasado reciente de prueba', 'Hoy temprano de prueba', 'Hoy tarde de prueba',
                'Hoy sin hora de prueba', 'Mañana de prueba', 'Futuro lejano de prueba', 'Sin fecha uno de prueba', 'Sin fecha dos de prueba']),
    ui.ordenarRecordatorios(recs).map(r => r.que).join(' | '));
  chequear('cada renglón tiene un botón ✓ de 44 px o más, con su nombre para el lector de pantalla',
    (v.match(/class="tilde"/g) || []).length === 9 && /\.tilde \{[^}]*width: 48px; height: 48px/.test(fuente) &&
    /aria-label="Marcar como hecho: Mañana de prueba"/.test(v), '');
  chequear('el atrasado dice «atrasado» con el día y los de hoy dicen «hoy» con su hora',
    /class="tarea-d ya">atrasado \d+\/\d+ 08:00</.test(v) && /tarea-d">hoy 18:00</.test(v) && /tarea-d">mañana</.test(v), v.replace(/<[^>]+>/g, ' '));
  chequear('el globo de la solapa Tareas cuenta lo que hay, y va en rojo si hay algo atrasado',
    (() => { ui.pintarSolapas(); const h = ui.verEscrito('solapas'); return /Tareas<span class="globo">9<\/span>/.test(h); })(), ui.verEscrito('solapas'));
  chequear('Tareas es la segunda solapa, después de Hoy',
    (() => { const h = ui.verEscrito('solapas'); return enOrden(h, ['>Hoy<', 'data-solapa="tareas"', 'data-solapa="cupos"']) || /data-solapa="inicio"[^>]*>Hoy<\/button><button[^>]*data-solapa="tareas"/.test(h); })(), ui.verEscrito('solapas'));
  const sinAtrasos = cargarUI(conTareas([rec(2, 'Mañana de prueba', diaMas(1))], { tareas: [] }));
  sinAtrasos.pintarSolapas();
  chequear('sin nada atrasado el globo va en dorado', /Tareas<span class="globo suave">1</.test(sinAtrasos.verEscrito('solapas')), sinAtrasos.verEscrito('solapas'));
  const nadaPendiente = cargarUI(conTareas([], { tareas: [] }));
  nadaPendiente.pintarSolapas();
  chequear('sin tareas no hay globo', !/Tareas<span/.test(nadaPendiente.verEscrito('solapas')) && /No hay recordatorios pendientes/.test(nadaPendiente.vistaTareas()), '');

  // --- el orden del To Do ---
  const tareas = [
    td('idnormal00001', 'Normal sin fecha de prueba', null), td('idfuturo00001', 'Futura de prueba', diaMas(5)),
    td('idvencida0001', 'Vencida hace poco de prueba', diaMas(-1)), td('idimport00001', 'Importante sin fecha de prueba', null, 'high'),
    td('idvencida0002', 'Vencida hace mucho de prueba', diaMas(-8)), td('idhoy00000001', 'Vence hoy de prueba', diaMas(0)),
    td('idimport00002', 'Importante futura de prueba', diaMas(3), 'high')
  ];
  const uiT = cargarUI(conTareas([], { tareas }));
  const vt = uiT.vistaTareas();
  chequear('el To Do va en grupos: Hoy, Atrasadas (la más reciente primero), Importantes; los recordatorios; y al final lo de más adelante',
    enOrden(vt, ['>Hoy (1)<', 'Vence hoy de prueba', '>Atrasadas (2)<', 'Vencida hace poco de prueba', 'Vencida hace mucho de prueba',
                 '>Importantes (2)<', 'Importante futura de prueba', 'Importante sin fecha de prueba', 'Recordatorios de la planilla',
                 '<details id="todoResto"', 'Futura de prueba', 'Normal sin fecha de prueba']) && /<div class="seccion">Tu To Do<\/div>/.test(vt),
    uiT.ordenarToDo(tareas).map(t => t.titulo).join(' | '));
  chequear('«Tu To Do» va arriba de «Recordatorios de la planilla»', pos(vt, 'Tu To Do') !== -1 && pos(vt, 'Tu To Do') < pos(vt, 'Recordatorios de la planilla'), '');
  chequear('el To Do también tiene su ✓, y marca lo importante',
    (vt.match(/class="tilde"/g) || []).length === 7 && /data-tipo="todo" data-id="idnormal00001"/.test(vt) && /class="imp">importante</.test(vt), '');
  // 22/12: importes sin el signo, el día inventado del curso y los ceros de Plata.
  chequear('los importes sin signo también se sacan de los títulos',
    uiT.sinMontos('Factura (tapeo 14/12, $27.600: seña 5.040 + saldo 22.560)') === 'Factura (tapeo 14/12, un monto: seña + saldo)' &&
    uiT.sinMontos('Cuota de 4.800 y total: 12.200,50') === 'Cuota y total', uiT.sinMontos('Factura (tapeo 14/12, $27.600: seña 5.040 + saldo 22.560)') + ' / ' + uiT.sinMontos('Cuota de 4.800 y total: 12.200,50'));
  chequear('«unos 8.800 pesos» también es un importe', uiT.sinMontos('Tarjeta: tener unos 8.800 pesos antes del lunes') === 'Tarjeta: tener un monto antes del lunes' && uiT.sinMontos('3 personas y 20 pesosos') === '3 personas y 20 pesosos', uiT.sinMontos('Tarjeta: tener unos 8.800 pesos antes del lunes'));
  chequear('«3.100 en total» también es un importe', uiT.sinMontos('¿Sigue el aviso, $100 por día (3.100 en total)?') === '¿Sigue el aviso, un monto por día?' && uiT.sinMontos('Son 3.100 en total') === 'Son un monto en total' && uiT.sinMontos('Son $3.100 en total') === 'Son un monto en total',
    uiT.sinMontos('¿Sigue el aviso, $100 por día (3.100 en total)?') + ' / ' + uiT.sinMontos('Son 3.100 en total') + ' / ' + uiT.sinMontos('Son $3.100 en total'));
  chequear('y lo que no es plata queda igual', ['1.200 folletos', '12 personas en total', '1.200 folletos en total', 'pagar el 12/12', 'cuota 2 de 3', 'Factura 2027', 'cuota 1.º de marzo'].every(x => uiT.sinMontos(x) === x), '');
  const curso = { id: 'c1', titulo: 'Curso', subtitulo: 'Marzo (Jueves)', edicion: 'Curso — Marzo', cupo: 14, anotados: 4, quedan: 10, restricciones: [], abierta: true };
  const enMarzo = new Date(2099, 2, 1).getTime();
  const conMes = uiT.filaProxima({ t: enMarzo, e: Object.assign({ fechaEsMes: true }, curso) }), conDia = uiT.filaProxima({ t: enMarzo, e: curso });
  chequear('en Próximas fechas, el curso que solo dice el mes muestra «marzo» y no un día', /class="prox-dia">marzo</.test(conMes) && !/1\/3/.test(conMes) && /class="prox-dia">dom 1\/3</.test(conDia), conMes);
  chequear('y si ese mes empieza hoy no dice «HOY»', !/HOY| ya"/.test(uiT.filaProxima({ t: hoy0.getTime(), e: Object.assign({ fechaEsMes: true }, curso) })), '');
  const sinDeuda = JSON.parse(JSON.stringify(base0));
  sinDeuda.ediciones.forEach(e => { e.pendientes = []; e.saldo = 0; });
  Object.assign(sinDeuda.resumen, { saldo: 0, pendientes: 0 });
  Object.assign(sinDeuda.tikzet, { entradas: 0, recaudado: 0, sinMonto: 0, porEdicion: [] });
  const plSin = cargarUI(sinDeuda).vistaPlata();
  chequear('sin deudas, Plata lo dice una sola vez; y sin entradas de Tikzet va un renglón, no una tarjeta en cero',
    /Sin saldos pendientes/.test(plSin) && !/Falta que paguen|Está todo cobrado|con algo pendiente/.test(plSin) && /Tikzet: sin entradas en lo que viene/.test(plSin) && plSin.indexOf('Tikzet: sin entradas') > plSin.indexOf('Lo que está en cero') && !/Todas con su monto/.test(plSin), plSin.replace(/<[^>]+>/g, ' ').slice(0, 300));
  const plazos = cargarUI(conTareas([], { tareas: [td('idplazo000001', 'Lejana', diaMas(8)), td('idplazo000002', 'Suelta', null), td('idplazo000003', 'Cercana', diaMas(7))] })).vistaTareas();
  chequear('lo de más adelante va por plazo: próximos 7 días, más adelante y sin fecha',
    enOrden(plazos, ['más adelante y sin fecha (3)', '>Próximos 7 días (1)<', 'Cercana', '>Más adelante (1)<', 'Lejana', '>Sin fecha (1)<', 'Suelta']), plazos.replace(/<[^>]+>/g, ' '));
  const alMover = uiT.opcionesDeDia('idvencida0001', 'Con <b> & "comillas"');
  chequear('cada tarea del To Do se puede tocar para cambiarle el día, y la atrasada lo dice',
    (vt.match(/data-mover="/g) || []).length === 7 && (vt.match(/<u>cambiar día<\/u>/g) || []).length === 2 && !/data-pasar/.test(vt), '');
  chequear('las opciones son mañana, en una semana y en un mes, con la fecha entera y el título escapado',
    ['Mañana', 'En una semana', 'En un mes'].every(x => alMover.indexOf('>' + x + '<') !== -1) && [1, 7, 30].every(n => { const f = new Date(); f.setHours(12, 0, 0, 0); f.setDate(f.getDate() + n); return alMover.indexOf('data-pasar="' + ('0' + f.getDate()).slice(-2) + '/' + ('0' + (f.getMonth() + 1)).slice(-2) + '/' + f.getFullYear() + '"') !== -1; }) && !/<b>/.test(alMover), alMover);
  chequear('los recordatorios de la planilla no ofrecen cambiar el día', !/data-mover/.test(cargarUI(conTareas(recs, { tareas: [] })).vistaTareas()), '');
  const juntas = cargarUI(conTareas(recs, { tareas }));
  juntas.pintarSolapas();
  chequear('el globo suma los recordatorios y lo del To Do para hoy (importantes, vencidas y de hoy)', /Tareas<span class="globo">14<\/span>/.test(juntas.verEscrito('solapas')), juntas.verEscrito('solapas'));
  chequear('lo del To Do para más adelante o sin fecha va plegado aparte, con su cuenta y su ✓',
    (() => { const i = pos(vt, '<details id="todoResto"'); if (i === -1) return false;
             const pleg = vt.slice(i, vt.indexOf('</details>', i));
             return /To Do: más adelante y sin fecha \(2\)/.test(pleg) && /Futura de prueba/.test(pleg) && /Normal sin fecha de prueba/.test(pleg) &&
                    !/Vence hoy de prueba|Vencida hace|Importante/.test(pleg) && (pleg.match(/class="tilde"/g) || []).length === 2 &&
                    !/<details id="todoResto" open/.test(vt); })(), vt.replace(/<[^>]+>/g, ' '));
  chequear('«Más adelante» queda abierto si Leo lo abrió, aunque el panel se repinte al tocar ✓',
    /if \(ev\.target && ev\.target\.id === 'todoResto'\) TODO_RESTO_ABIERTO = ev\.target\.open;/.test(fuente) &&
    /\(TODO_RESTO_ABIERTO \? ' open' : ''\)/.test(fuente), '');
  // Leo, 17/12: 40 atrasadas en fila tapaban todo. Cinco a la vista; el resto, plegado.
  const muchasAtr = []; for (let i = 1; i <= 8; i++) muchasAtr.push(td('idatras0000' + i, 'Atrasada ' + i + ' de prueba', diaMas(-i)));
  const va = cargarUI(conTareas([], { tareas: muchasAtr })).vistaTareas();
  chequear('con más de cinco atrasadas, las cinco más recientes a la vista y las otras plegadas, con su cuenta',
    (() => { const i = pos(va, '<details id="todoAtrasadas"'); if (i === -1) return false;
             const pleg = va.slice(i, va.indexOf('</details>', i)), vis = va.slice(0, i);
             return />Atrasadas \(8\)</.test(va) && /Ver 3 atrasadas más viejas/.test(pleg) &&
               [1, 2, 3, 4, 5].every(n => vis.indexOf('Atrasada ' + n + ' de') !== -1) && [6, 7, 8].every(n => pleg.indexOf('Atrasada ' + n + ' de') !== -1) &&
               !/<details id="todoAtrasadas" open/.test(va); })(), va.replace(/<[^>]+>/g, ' '));
  chequear('las atrasadas plegadas quedan abiertas si Leo las abrió',
    /if \(ev\.target && ev\.target\.id === 'todoAtrasadas'\) TODO_ATRASADAS_ABIERTO = ev\.target\.open;/.test(fuente) &&
    /\(TODO_ATRASADAS_ABIERTO \? ' open' : ''\)/.test(fuente) && !/todoAtrasadas/.test(vt), '');
  const conPrefijo = cargarUI(conTareas([], { tareas: [td('idprefijo0001', '5 MÁS ADELANTE · Revisar la ficha de prueba', diaMas(0)),
    td('idprefijo0002', '1 GRUPOS · Llamar a un grupo de prueba', diaMas(0)), td('idprefijo0003', '2026 es el año de prueba', diaMas(0))] })).vistaTareas();
  chequear('el To Do se muestra sin el prefijo de orden de la secretaria («5 MÁS ADELANTE · …»), y no toca otros números',
    />Revisar la ficha de prueba</.test(conPrefijo) && />Llamar a un grupo de prueba</.test(conPrefijo) && />2026 es el año de prueba</.test(conPrefijo) &&
    !/MÁS ADELANTE ·|GRUPOS ·/.test(conPrefijo) && />Hoy \(3\)</.test(conPrefijo) && !/Atrasadas|Importantes/.test(conPrefijo), conPrefijo.replace(/<[^>]+>/g, ' '));
  const hoyMezcla = cargarUI(conTareas([], { tareas: [td('idhoynorm0001', 'De hoy normal de prueba', diaMas(0)),
    td('idhoyimp00001', 'De hoy importante de prueba', diaMas(0), 'high')] })).vistaTareas();
  chequear('dentro de «Hoy», lo importante va primero',
    enOrden(hoyMezcla, ['>Hoy (2)<', 'De hoy importante de prueba', 'De hoy normal de prueba']), hoyMezcla.replace(/<[^>]+>/g, ' '));
  chequear('nombres, renglones de Plata y próximas fechas van hasta en dos renglones, sin «…» en uno solo',
    ['.persona .nom', '.persona .sub', '.prox-nom'].every(sel => {
      const m = fuente.match(new RegExp(sel.replace(/\./g, '\\.').replace(/ /g, '\\s+') + '\\s*\\{([^}]*)\\}'));
      return m && /-webkit-line-clamp: 2/.test(m[1]) && !/nowrap/.test(m[1]);
    }), '');
  chequear('el monto no se parte: entre «$» y el número va un espacio que no corta',
    cargarUI(base0).plata(4800) === '$\u00a04.800' && cargarUI(base0).plata(-1500) === '-$\u00a01.500', cargarUI(base0).plata(4800));
  chequear('un título largo se corta a tres renglones en pantalla',
    /\.tarea-tt \{[^}]*-webkit-line-clamp: 3/.test(fuente) && /<span class="tarea-tt">/.test(conPrefijo), '');
  const conGente = Object.assign(JSON.parse(JSON.stringify(base0)), { ediciones: [
    { id: 'ev1', titulo: 'Taller', subtitulo: 'que viene', edicion: 'Taller que viene', vigente: true,
      personas: [{ nombre: 'Ana Prueba', hoja: 'H', fila: 2, estadoPago: 'completo' }] },
    { id: 'ev2', titulo: 'Taller', subtitulo: 'pasado', edicion: 'Taller pasado', vigente: false,
      personas: [{ nombre: 'Beto Prueba', hoja: 'H', fila: 3, estadoPago: 'completo' }, { nombre: 'Ceci Prueba', hoja: 'H', fila: 4, estadoPago: 'completo' }] }] });
  const uiGente = cargarUI(conGente);
  const genteSin = uiGente.vistaGente(''), genteBusca = uiGente.vistaGente('beto');
  chequear('en Gente, sin buscar, arriba la gente de fechas que vienen y las pasadas plegadas con su cuenta',
    pos(genteSin, 'Ana Prueba') !== -1 && pos(genteSin, 'Ana Prueba') < pos(genteSin, '<details id="gentePasada"') &&
    pos(genteSin, 'Beto Prueba') > pos(genteSin, '<details id="gentePasada"') && (genteSin.match(/Beto Prueba/g) || []).length === 1 &&
    /De fechas que ya pasaron \(2\)<\/summary>[\s\S]*Beto Prueba[\s\S]*Ceci Prueba[\s\S]*<\/details>/.test(genteSin) &&
    /<details class="gente-grupo" data-gente="ev1"><summary><span>Taller<small>que viene<\/small><\/span><b>1<i class="fl"><\/i><\/b>/.test(genteSin) &&
    !/<details id="gentePasada" open/.test(genteSin), genteSin.replace(/<[^>]+>/g, ' '));
  chequear('al buscar en Gente aparecen también las de fechas pasadas, sin plegar',
    /Beto Prueba/.test(genteBusca) && !/gentePasada/.test(genteBusca) && /Inscriptos \(1\)/.test(genteBusca) && !/Ana Prueba/.test(genteBusca), genteBusca.replace(/<[^>]+>/g, ' '));
  // 22/12: el buscador de Gente busca en todo.
  const uiTodo = cargarUI(Object.assign(JSON.parse(JSON.stringify(conGente)), {
    espera: [{ nombre: 'Zoila Espera', quiere: 'tapeo', celular: '099000111' }],
    eventos: [{ fila: 9, grupo: 'Zoila Empresa', contacto: 'Rosa', fechaTexto: 'marzo ($ 5.000)', estado: 'propuesta' }] }));
  const zoila = uiTodo.vistaGente('zoila');
  chequear('el buscador de Gente también encuentra lista de espera y grupos, sin montos',
    /Lista de espera \(1\)/.test(zoila) && /Grupos y empresas \(1\)/.test(zoila) && !/\$/.test(zoila) && /No hay nadie con eso/.test(uiTodo.vistaGente('xyzxyz')), zoila);
  chequear('el grupo que Leo abrió en Gente sigue abierto al repintar',
    /ev\.target\.dataset\.gente\) GENTE_ABIERTA\[ev\.target\.dataset\.gente\] = ev\.target\.open;/.test(fuente) && /GENTE_ABIERTA\[e\.id\] \? ' open'/.test(fuente), '');
  // Hoy: hasta cuatro tareas sin hora; el resto se cuenta y está en Tareas.
  const hoyTx = (d => ('0' + d.getDate()).slice(-2) + '/' + ('0' + (d.getMonth() + 1)).slice(-2) + '/' + d.getFullYear())(new Date());
  const tareasHoy = (n) => cargarUI(Object.assign(JSON.parse(JSON.stringify(base0)), { hoy: new Date().toISOString(), agenda: { eventos: [] }, hoyEnElEstudio: { visitas: [], recordatoriosHoy: [] },
    todo: { tareas: Array.from({ length: n }, (_, i) => ({ id: 't' + i, titulo: 'Tarea nro ' + i, vence: hoyTx, importance: 'normal' })) } }));
  const ag8 = tareasHoy(8).tarjetaAgenda(), ag5 = tareasHoy(5).tarjetaAgenda();
  chequear('con ocho tareas para hoy, la agenda muestra cuatro y manda a Tareas por las otras; con cinco, todas',
    (ag8.match(/Tarea nro/g) || []).length === 4 && /y 4 más para hoy, en Tareas/.test(ag8) && (ag5.match(/Tarea nro/g) || []).length === 5 && !/ag-mas/.test(ag5), ag8.replace(/<[^>]+>/g, ' '));
  chequear('y ahí Hoy no repite el renglón de tareas pendientes',
    !/class="ir-tareas"/.test(tareasHoy(8).vistaInicio()) && /class="ir-tareas"/.test(tareasHoy(5).vistaInicio()), '');
  chequear('bajo «Hoy (n)» de Tareas no se repite «hoy» en cada renglón',
    /Hoy \(5\)/.test(tareasHoy(5).vistaTareas()) && !/>hoy</.test(tareasHoy(5).vistaTareas()), '');
  chequear('«De fechas que ya pasaron» y «Para hacer» quedan abiertos si Leo los abrió',
    /if \(ev\.target && ev\.target\.id === 'gentePasada'\) GENTE_PASADA_ABIERTA = ev\.target\.open;/.test(fuente) &&
    /\(GENTE_PASADA_ABIERTA \? ' open' : ''\)/.test(fuente) &&
    /if \(ev\.target && ev\.target\.id === 'alertasParaHacer'\) ALERTAS_PARA_HACER_ABIERTO = ev\.target\.open;/.test(fuente), '');
  const conAlerta = Object.assign(JSON.parse(JSON.stringify(base0)), { alertas: [
    { tipo: 'recordatorio', nivel: 'alta', texto: 'Llamar a alguien de prueba — HOY', detalle: 'detalle de prueba', clave: 'llamar de prueba' }] });
  const alertasV = cargarUI(conAlerta).vistaAlertas();
  chequear('en Alertas los recordatorios van plegados, con acceso a Tareas, donde se tachan',
    /<details class="para-hacer" id="alertasParaHacer"><summary>Para hacer \(1\) · se tachan en Tareas<\/summary><button class="ver-cupos" type="button" data-ir="tareas">Ir a Tareas ›<\/button>/.test(alertasV) &&
    /Llamar a alguien de prueba/.test(alertasV), alertasV.slice(0, 400));
  const soloFuturas = cargarUI(conTareas([], { tareas: [td('idfuturo00002', 'Solo futura de prueba', diaMas(4))] })).vistaTareas();
  chequear('si en el To Do no hay nada para hoy, lo dice, y lo demás queda plegado',
    /Nada para hoy en el To Do/.test(soloFuturas) && /To Do: más adelante y sin fecha \(1\)/.test(soloFuturas), soloFuturas.replace(/<[^>]+>/g, ' '));
  // Plata: «Por edición» por fecha, no en el orden de la planilla.
  const desordenadas = Object.assign(JSON.parse(JSON.stringify(base0)), { ediciones: [
    { id: 'p3', titulo: 'Taller', subtitulo: 'Tercera de prueba', edicion: 'Tercera', vigente: true, inicio: '2027-03-10', anotados: 1, recaudado: 0, saldo: 0, pendientes: [], personas: [] },
    { id: 'p0', titulo: 'Taller', subtitulo: 'Sin fecha de prueba', edicion: 'Sin fecha', vigente: true, anotados: 1, recaudado: 0, saldo: 0, pendientes: [], personas: [] },
    { id: 'p1', titulo: 'Taller', subtitulo: 'Primera de prueba', edicion: 'Primera', cobrando: true, inicio: '2026-10-07', anotados: 1, recaudado: 0, saldo: 0, pendientes: [], personas: [] },
    { id: 'p2', titulo: 'Taller', subtitulo: 'Segunda de prueba', edicion: 'Segunda', vigente: true, fecha: '2026-12-15', anotados: 1, recaudado: 0, saldo: 0, pendientes: [], personas: [] }] });
  const plataOrden = cargarUI(desordenadas).vistaPlata();
  chequear('en Plata, «Por edición» va por fecha y lo que no tiene fecha al final',
    enOrden(plataOrden, ['Primera de prueba', 'Segunda de prueba', 'Tercera de prueba', 'Sin fecha de prueba']), plataOrden.replace(/<[^>]+>/g, ' ').slice(0, 600));

  // --- sin montos, escapado, sin la clave en pantalla ---
  const cuotas = cargarUI(conTareas([rec(2, 'Cobrar a Mengana Prueba la cuota ($4.800) y US$ 20', diaMas(0))],
    { tareas: [td('idmonto000001', 'Pagar $U 10.000 a Fulano Test', diaMas(0))] })).vistaTareas();
  chequear('los montos de los títulos no se ven en Tareas (ni en el botón ✓ ni en el lector de pantalla)',
    !/\$|US\$|\$U|4\.800|10\.000/.test(cuotas) && /Cobrar a Mengana Prueba la cuota y un monto/.test(cuotas) && /Pagar un monto a Fulano Test/.test(cuotas), cuotas);
  const hostil = cargarUI(conTareas([rec(2, '<img src=x onerror=alert(1)>Fulano Test', diaMas(0))],
    { tareas: [td('idhostil00001', '<script>alert(2)</script>', diaMas(0))] })).vistaTareas();
  chequear('los títulos con HTML se escapan', !/<(img|script)/.test(hostil) && /&lt;img src=x/.test(hostil) && /&lt;script&gt;/.test(hostil), hostil.slice(0, 300));

  // --- To Do sin conectar, con error y datos viejos ---
  const noConectado = cargarUI(conTareas(recs, { conectado: false })).vistaTareas();
  chequear('con el To Do sin conectar dice «El To Do todavía no está conectado» y siguen los recordatorios',
    /El To Do todavía no está conectado/.test(noConectado) && /Mañana de prueba/.test(noConectado), noConectado.slice(0, 200));
  const conError = cargarUI(conTareas(recs, { tareas: [], error: 'No pude leer el To Do.' })).vistaTareas();
  chequear('con error en el To Do lo dice y siguen los recordatorios',
    /class="tarea-mal">No pude leer el To Do\.</.test(conError) && /Mañana de prueba/.test(conError) && !/todavía no está conectado/.test(conError), conError.slice(0, 200));
  const sinTodo = cargarUI(conTareas(recs, undefined));
  chequear('con datos viejos sin To Do dice «Tocá Actualizar» y no explota',
    /Tocá Actualizar para ver tu To Do/.test(sinTodo.vistaTareas()) && /Mañana de prueba/.test(sinTodo.vistaTareas()), sinTodo.vistaTareas().slice(0, 200));
  const sinNada = cargarUI(conTareas(undefined, undefined));
  chequear('con datos viejos sin recordatorios ni To Do tampoco explota: pide Actualizar',
    /Tocá Actualizar para ver los recordatorios/.test(sinNada.vistaTareas()) && !/undefined|NaN/.test(sinNada.vistaTareas()), sinNada.vistaTareas());
  chequear('y con datos a medias (todo en null, tareas que no es lista) tampoco',
    (() => { try { const a = cargarUI(conTareas(null, null)); const b = cargarUI(conTareas([], { tareas: 'x' })); return !/undefined|NaN/.test(a.vistaTareas() + b.vistaTareas()) && a.cantidadDeTareas() === 0; } catch (e) { return e.message; } })(), '');
  correr('solapa Tareas con datos', () => ui.vistaTareas());
  correr('solapa Tareas con datos viejos', () => sinNada.vistaTareas());
  correr('solapa Tareas con el To Do sin conectar', () => cargarUI(conTareas(recs, { conectado: false })).vistaTareas());

  // --- Hoy: ya no tiene Pendientes y sí el renglón con la cantidad ---
  const hoyUi = cargarUI(conTareas(recs, { tareas }));
  const hoyH = hoyUi.vistaInicio();
  chequear('Hoy no trae la tarjeta «Pendientes» ni los títulos de las tareas',
    !/class="pend/.test(hoyH) && !/>Pendientes</.test(hoyH) && !/Atrasado viejo de prueba/.test(hoyH) && !/Normal sin fecha de prueba/.test(hoyH), '');
  chequear('Hoy trae «14 tareas pendientes ›» bajo la agenda, y lleva a Tareas',
    /<button class="ir-tareas" type="button" data-ir="tareas"><span>14 tareas pendientes<\/span><span>›<\/span><\/button>/.test(hoyH) &&
    pos(hoyH, 'class="agenda"') < pos(hoyH, 'ir-tareas') && pos(hoyH, 'ir-tareas') < pos(hoyH, 'Cómo vienen'), hoyH.slice(0, 300));
  chequear('con una sola tarea dice «1 tarea pendiente» y sin tareas no hay renglón',
    /1 tarea pendiente</.test(cargarUI(conTareas([rec(2, 'Una sola de prueba', diaMas(1))], { tareas: [] })).vistaInicio()) &&
    !/ir-tareas/.test(cargarUI(conTareas([], { tareas: [] })).vistaInicio()) && !/ir-tareas/.test(cargarUI(conTareas(undefined, undefined)).vistaInicio()), '');

  // --- Hoy: las del To Do que vencen hoy van en la agenda, sin hora, al final ---
  const agenda = (todoLista) => {
    const e = conTareas([], { tareas: todoLista });
    e.agenda = { eventos: [{ titulo: 'Clase de prueba', todoElDia: false, hora: '19:00', horaFin: '21:00' }] };
    e.hoyEnElEstudio = { visitas: [], recordatoriosHoy: [{ que: 'Recordatorio de hoy sin hora', hora: '' }] };
    e.hoy = AHORA.toISOString();
    return cargarUI(e).vistaInicio().split('class="ir-tareas"')[0];
  };
  const ag = agenda([td('idhoyuno00001', 'To Do de hoy de prueba', diaMas(0)), td('idmanana00001', 'To Do de mañana de prueba', diaMas(1)),
                     td('idayer0000001', 'To Do de ayer de prueba', diaMas(-1)), td('idsinfecha001', 'To Do sin fecha de prueba', null)]);
  chequear('en la agenda de Hoy entran las del To Do que vencen hoy, sin hora, al final',
    enOrden(ag, ['Clase de prueba', 'Recordatorio de hoy sin hora', 'To Do de hoy de prueba']) &&
    !/To Do de mañana|To Do de ayer|To Do sin fecha/.test(ag), ag.replace(/<[^>]+>/g, ' '));
  chequear('y sin montos ni HTML',
    !/\$/.test(agenda([td('idhoydos00001', 'Cobrar ($ 500) <b>hoy</b>', diaMas(0))])) &&
    /Cobrar &lt;b&gt;hoy&lt;\/b&gt;/.test(agenda([td('idhoydos00001', 'Cobrar ($ 500) <b>hoy</b>', diaMas(0))])), '');

  // --- el ✓ no manda nada hasta que pasan los 6 segundos ---
  chequear('el servidor se avisa recién a los 6 segundos de tocar ✓, no al tocarlo',
    /var ESPERA_DESHACER = 6000;/.test(fuente) && /setTimeout\(function \(\) \{ mandarTarea\(k\); \}, ESPERA_DESHACER\)/.test(fuente), '');
  chequear('un ✓ de un recordatorio manda fila y clave; uno del To Do manda el id, y los dos van por POST',
    /accion: accion, tipo: 'todo', id: d\.id/.test(fuente) && /accion: accion, tipo: 'recordatorio', fila: d\.fila, clave: d\.clave/.test(fuente) && /method: 'POST'/.test(fuente), '');
}

console.log('\n' + (corridos - fallas) + '/' + corridos + ' pasan');
if (fallas) process.exit(1);
