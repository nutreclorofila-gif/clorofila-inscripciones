// Qué ve Leo cuando algo falla: al abrir la app, al escribir el PIN y al tocar
// Actualizar. Carga el JavaScript real de la página, con la URL de la API
// puesta (el camino de GitHub Pages), un fetch que responde lo que le digamos,
// relojes de mentira y un DOM que recuerda lo que se pintó.
//
// Existe porque pasó: el 23/9/2026 Google devolvió un 403 en HTML (se había
// revocado el permiso del Apps Script). La app borró el PIN guardado y le pidió
// a Leo "Volvé a escribir el PIN", así que buscó el problema en su clave. Y con
// datos guardados, el cartel decía "Sin conexión… cuando tengas señal" teniendo
// señal. Ninguna prueba ejecutaba arrancar(), la puerta ni Actualizar.
const fs = require('fs'), path = require('path');
const base = path.join(__dirname, '..');
const { cargar } = require('./cargar.js');

const html = fs.readFileSync(path.join(base, 'apps-script', 'Index.html'), 'utf8');
const js = html.split('<script>')[1].split('</script>')[0];

// Un estado inventado, armado por el mismo servidor. Nadie de acá existe.
const G = cargar();
const ESTADO = G.construirEstado({
  panelValores: [['Actividad', 'Edición', 'Cupo', 'Anotados', 'Quedan', 'Estado'],
    ['Taller de prueba', 'Taller de prueba — 20/12/2099', '10', '2', '8', 'Abierto']],
  panelFormulas: [['', '', '', '', '', ''], ['', '', '', "=COUNTIF('Inscriptos Prueba'!K:K;B2)", '', '']],
  hojas: { 'Inscriptos Prueba': [
    ['nombre', 'email', 'celular', 'actividad', 'horario', 'medio', 'comprobante', 'monto', 'verif', 'fecha', 'Edición'],
    ['Zenobia Inventada', 'zenobia@ejemplo.invalid', '', '', '', '', '', '2600', '', '', 'Taller de prueba — 20/12/2099'],
    ['Teodulfo Ficticio', 'teodulfo@ejemplo.invalid', '', '', '', '', '', '', '', '', 'Taller de prueba — 20/12/2099']] },
  extras: {}
}, new Date());

// Los ids que están en la página desde el principio, fuera del JavaScript.
const ESTATICOS = new Set([...(html.split('<script>')[0] + html.split('</script>').slice(1).join(''))
  .matchAll(/id="([^"]+)"/g)].map(m => m[1]));

const PIN = '424242';
const HORA = 60 * 60 * 1000;

// ---------- respuestas del servidor ----------
const R = {
  json: (obj) => () => Promise.resolve({ ok: true, status: 200,
    text: () => Promise.resolve(JSON.stringify(obj)), json: () => Promise.resolve(obj) }),
  datos: () => R.json({ ok: true, estado: ESTADO }),
  error: (mensaje) => R.json({ ok: false, error: mensaje }),
  // La página de error de Google: HTML, y r.json() explota en inglés.
  html: (status) => () => Promise.resolve({ ok: false, status: status,
    text: () => Promise.resolve('<!DOCTYPE html><html><body>Error</body></html>'),
    json: () => Promise.reject(new SyntaxError('Unexpected token \'<\', "<!DOCTYPE "... is not valid JSON')) }),
  vacia: () => () => Promise.resolve({ ok: true, status: 200,
    text: () => Promise.resolve(''), json: () => Promise.reject(new SyntaxError('Unexpected end of JSON input')) }),
  // Sin señal, o Google sin cabeceras CORS: Safari dice "Load failed".
  sinRed: () => () => Promise.reject(new TypeError('Load failed')),
  // Se corta la señal a mitad de la respuesta: llegó el encabezado, no el cuerpo.
  cortada: () => () => Promise.resolve({ ok: true, status: 200,
    text: () => Promise.reject(new TypeError('Load failed')), json: () => Promise.reject(new TypeError('Load failed')) }),
  // Una respuesta que llega cuando la prueba lo dice.
  diferida: (control) => () => new Promise((res) => { control.soltar = () => R.datos()().then(res); }),
  // Señal débil: el pedido queda colgado hasta que alguien lo corte.
  colgado: () => (opts) => new Promise((res, rej) => {
    const s = opts && opts.signal;
    if (s) s.addEventListener('abort', () => rej(new DOMException('The user aborted a request.', 'AbortError')));
  })
};

const MENSAJES = {
  pinMal: 'PIN incorrecto.',
  intentos: 'Demasiados intentos fallados. Probá de nuevo en 15 minutos.',
  sinConfigurar: 'Falta configurar el PIN: ejecutá configurarPin() una vez desde el editor.',
  cuota: 'Google frenó las consultas por unos minutos. Probá de nuevo en un rato. (Google dijo: "quota")',
  pestana: 'Le cambiaron el nombre a una pestaña que la app necesita, o la borraron. (Google dijo: "Unable to parse range")'
};

// ---------- el teléfono de mentira ----------
function montar(op) {
  op = op || {};
  const almacen = {};
  if (op.pin) almacen.clorofila_pin = op.pin;
  if (op.cache) almacen.clorofila_ultimo = JSON.stringify({ pin: op.cachePin || op.pin || PIN, estado: op.cacheEstado || ESTADO, cuando: Date.now() - op.cache });
  const localStorage = {
    getItem: (k) => (k in almacen ? almacen[k] : null),
    setItem: (k, v) => { almacen[k] = String(v); },
    removeItem: (k) => { delete almacen[k]; }
  };

  const nodos = {};
  // Lo que se pinta con innerHTML se va cuando se pinta otra cosa encima, como
  // en el navegador: getElementById devuelve null para lo que ya no está. Antes
  // devolvía siempre un nodo, nuevo o viejo, y no se podía probar nada que
  // dependiera de si el buscador de Gente seguía en pantalla.
  const borrar = (h) => { if (nodos[h.id] === h) delete nodos[h.id]; h._hijos.forEach(borrar); };
  function nuevoNodo(id) {
    const clases = new Set(), oyentes = {};
    const n = {
      id: id, value: '', disabled: false, dataset: {}, _html: '', _texto: '', _hijos: [],
      classList: { add: (c) => clases.add(c), remove: (c) => clases.delete(c), contains: (c) => clases.has(c) },
      addEventListener: (ev, fn) => { (oyentes[ev] = oyentes[ev] || []).push(fn); },
      disparar: (ev, datos) => (oyentes[ev] || []).forEach(fn => fn.call(n, Object.assign({ target: n }, datos || {}))),
      focus() {}, appendChild() {}, removeChild() {}, select() {},
      querySelector: () => null, querySelectorAll: () => [], closest: () => null, style: {}
    };
    Object.defineProperty(n, 'innerHTML', {
      get: () => n._html,
      set: (v) => {
        n._hijos.forEach(borrar);
        n._hijos = [];
        n._html = String(v);
        n._texto = n._html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
        // Lo que se pinta adentro reemplaza a los nodos que había con esos ids.
        const re = /id="([^"]+)"[^>]*>([^<]*)/g;
        let m;
        while ((m = re.exec(n._html))) {
          const hijo = nuevoNodo(m[1]);
          hijo._texto = m[2].replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
          nodos[m[1]] = hijo;
          n._hijos.push(hijo);
        }
      }
    });
    Object.defineProperty(n, 'textContent', {
      get: () => n._texto,
      set: (v) => { n._texto = String(v); n._html = n._texto; }
    });
    // Como en el HTML de verdad: los botones de la cabecera arrancan con sus clases.
    if (id === 'btnRefrescar' || id === 'btnSalir' || id === 'error') {
      const etiqueta = (html.match(new RegExp('<[^>]*id="' + id + '"[^>]*>')) || [''])[0];
      ((etiqueta.match(/class="([^"]*)"/) || [])[1] || '').split(/\s+/).filter(Boolean).forEach(c => clases.add(c));
      if (id === 'btnRefrescar') n._texto = 'Actualizar';
    }
    return n;
  }
  const nodo = (id) => nodos[id] || (nodos[id] = nuevoNodo(id));
  // Todo lo pintado adentro de un nodo, también lo que se pintó después en sus hijos.
  const todo = (n) => n._html + n._hijos.map(todo).join('');
  const document = {
    getElementById: (id) => nodos[id] || (ESTATICOS.has(id) ? nodo(id) : null),
    querySelector: () => nuevoNodo(''), querySelectorAll: () => [],
    createElement: () => nuevoNodo(''), body: nuevoNodo('body'), addEventListener() {},
    execCommand() {}
  };

  // Relojes a mano: nada vence hasta que la prueba lo diga.
  let relojes = [], sigId = 1;
  const setTimeout = (fn, ms) => { const id = sigId++; relojes.push({ id, fn, ms: ms || 0 }); return id; };
  const clearTimeout = (id) => { relojes = relojes.filter(r => r.id !== id); };
  const pasar = (ms) => {
    const ya = relojes.filter(r => r.ms <= ms);
    relojes = relojes.filter(r => r.ms > ms);
    ya.forEach(r => r.fn());
  };

  const cola = (op.respuestas || []).slice();
  const pedidos = [];
  const fetch = (url, opciones) => {
    pedidos.push({ url, opciones });
    const r = cola.shift();
    if (!r) return new Promise(() => {});
    return r(opciones);
  };

  const navigator = { onLine: op.onLine !== false, clipboard: null };
  const window = { AbortController, addEventListener() {}, confirm: () => true, scrollTo() {}, location: { href: '' } };

  const api = new Function('document', 'localStorage', 'window', 'navigator', 'setTimeout', 'clearTimeout', 'fetch',
    "var URL_API = 'https://api.prueba.invalid/exec';\n" + js +
    '\nreturn { ver: function () { return { DATOS: DATOS, DESDE_CACHE: DESDE_CACHE }; },' +
    ' solapa: function (s) { SOLAPA = s; pintarPanel(); } };')
    (document, localStorage, window, navigator, setTimeout, clearTimeout, fetch);

  return {
    api, almacen, pedidos, nodo, pasar,
    todo: () => todo(nodo('panel')),
    agregar: (r) => cola.push(r),
    puerta: () => /class="puerta"/.test(nodo('panel').innerHTML),
    panel: () => nodo('panel').textContent,
    abierta: () => !!api.ver().DATOS && !/class="puerta"/.test(nodo('panel').innerHTML)
  };
}

const esperar = () => new Promise(r => setImmediate(r));
async function asentar() { for (let i = 0; i < 8; i++) await esperar(); }

let fallas = 0, corridos = 0;
function caso(nombre, ok, detalle) {
  corridos++;
  if (ok) { console.log('  ok    ' + nombre); return; }
  fallas++;
  console.log('  FALLA ' + nombre + (detalle !== undefined ? '\n        ' + JSON.stringify(detalle).slice(0, 400) : ''));
}
// Lo que el motor del navegador dice en inglés no le sirve a Leo.
const JERGA = /Unexpected|JSON|token|Load failed|Failed to fetch|NetworkError|AbortError|aborted/i;

(async () => {
  console.log('\n--- Al abrir la app, con el PIN guardado y sin datos guardados ---');
  {
    const t = montar({ pin: PIN, respuestas: [R.error(MENSAJES.pinMal)] });
    await asentar();
    caso('"PIN incorrecto" borra el PIN y pide escribirlo', t.puerta() && !('clorofila_pin' in t.almacen), t.almacen);
  }
  for (const [nombre, resp, busca] of [
    ['"Demasiados intentos"', R.error(MENSAJES.intentos), /Demasiados intentos/],
    ['"Falta configurar el PIN"', R.error(MENSAJES.sinConfigurar), /Falta configurar/],
    ['Google frenó las consultas', R.error(MENSAJES.cuota), /Google frenó/],
    ['un 403 en HTML de Google', R.html(403), /Google/],
    ['un 500 en HTML de Google', R.html(500), /Google/],
    ['una respuesta vacía', R.vacia(), /Google/]
  ]) {
    const t = montar({ pin: PIN, respuestas: [resp] });
    await asentar();
    const texto = t.panel();
    caso(nombre + ': el PIN sigue guardado', t.almacen.clorofila_pin === PIN, t.almacen);
    caso(nombre + ': no pide el PIN de nuevo', !t.puerta() && !/Volvé a escribir/.test(texto), texto);
    caso(nombre + ': dice el motivo, en castellano', busca.test(texto) && !JERGA.test(texto) && !/Sin conexión/.test(texto), texto);
  }
  {
    const t = montar({ pin: PIN, respuestas: [R.sinRed()], onLine: false });
    await asentar();
    const texto = t.panel();
    caso('sin señal: el PIN sigue guardado', t.almacen.clorofila_pin === PIN, t.almacen);
    caso('sin señal: lo dice, sin inglés', /señal/i.test(texto) && !JERGA.test(texto) && !t.puerta(), texto);
  }
  {
    // Con "señal" según el teléfono, pero el pedido rebota: puede ser Google
    // sin cabeceras (el 403 real llega así), no necesariamente la señal.
    const t = montar({ pin: PIN, respuestas: [R.sinRed()], onLine: true });
    await asentar();
    const texto = t.panel();
    caso('el pedido rebota con señal: no culpa solo a la señal ni habla en inglés',
      /Google/.test(texto) && !JERGA.test(texto) && t.almacen.clorofila_pin === PIN, texto);
  }
  {
    const t = montar({ pin: PIN, respuestas: [R.error(MENSAJES.intentos), R.datos()] });
    await asentar();
    const boton = t.nodo('reintentar');
    boton.disparar('click');
    await asentar();
    caso('el botón Reintentar vuelve a pedir y abre la app', t.pedidos.length === 2 && t.abierta(), t.pedidos.length);
  }
  {
    const t = montar({ pin: PIN, respuestas: [R.json({ ok: false })] });
    await asentar();
    caso('una respuesta {ok:false} no se toma como datos', !t.api.ver().DATOS);
  }

  console.log('\n--- Al abrir la app, con datos guardados de hace 2 h ---');
  {
    const t = montar({ pin: PIN, cache: 2 * HORA, respuestas: [R.error(MENSAJES.pestana)] });
    await asentar();
    const texto = t.panel();
    caso('error del servidor: muestra lo guardado', t.abierta());
    caso('error del servidor: el cartel dice el motivo y no culpa a la señal',
      /cambiaron el nombre a una pestaña/.test(texto) && !/Sin conexión|cuando tengas señal/.test(texto), texto);
    caso('error del servidor: sigue diciendo de cuándo es', /hace 2 h/.test(texto), texto);
  }
  {
    const t = montar({ pin: PIN, cache: 2 * HORA, respuestas: [R.html(403)] });
    await asentar();
    const texto = t.panel();
    caso('403 en HTML: muestra lo guardado y habla de Google, sin inglés',
      t.abierta() && /Google/.test(texto) && !JERGA.test(texto) && !/cuando tengas señal/.test(texto), texto);
  }
  {
    const t = montar({ pin: PIN, cache: 2 * HORA, respuestas: [R.sinRed()], onLine: false });
    await asentar();
    const texto = t.panel();
    caso('sin señal: muestra lo guardado y dice que no hay señal', t.abierta() && /señal/.test(texto) && !JERGA.test(texto), texto);
  }
  {
    // Leo cambió el PIN porque perdió el teléfono: lo guardado tiene que irse.
    const t = montar({ pin: PIN, cache: 2 * HORA, respuestas: [R.error(MENSAJES.pinMal)] });
    await asentar();
    caso('"PIN incorrecto": pide el PIN y NO muestra lo guardado', t.puerta() && !t.api.ver().DATOS);
    caso('"PIN incorrecto": borra el PIN y los datos del teléfono', Object.keys(t.almacen).length === 0, Object.keys(t.almacen));
  }

  console.log('\n--- Con señal débil: el pedido queda colgado ---');
  {
    const t = montar({ pin: PIN, cache: 1 * HORA, respuestas: [R.colgado()] });
    await asentar();
    const texto = t.panel();
    caso('lo guardado se ve enseguida, sin esperar la respuesta', t.abierta(), texto);
    caso('y avisa que está buscando lo nuevo', /Actualizando/.test(texto) && /hace 1 h/.test(texto), texto);
    t.nodo('btnRefrescar').disparar('click');
    await asentar();
    caso('Actualizar no dispara un segundo pedido mientras espera', t.pedidos.length === 1, t.pedidos.length);
    caso('el pedido lleva límite de espera', !!(t.pedidos[0].opciones && t.pedidos[0].opciones.signal));
    t.pasar(10 * 60 * 1000);
    await asentar();
    const despues = t.panel();
    caso('si no contesta a tiempo, corta y lo dice', /no contestó a tiempo/.test(despues) && t.abierta() && !JERGA.test(despues), despues);
    caso('el PIN sigue guardado', t.almacen.clorofila_pin === PIN);
  }
  {
    const t = montar({ pin: PIN, respuestas: [R.colgado()] });
    await asentar();
    caso('sin datos guardados: dice que está buscando', /Buscando/.test(t.panel()), t.panel());
    caso('y Actualizar no está a la vista mientras tanto', t.nodo('btnRefrescar').classList.contains('oculto'));
    t.pasar(10 * 1000);
    await asentar();
    caso('pasado un rato, avisa que la planilla todavía no contestó', /todavía no contestó/i.test(t.panel()), t.panel());
    t.pasar(10 * 60 * 1000);
    await asentar();
    const texto = t.panel();
    caso('al final corta, con el motivo y sin pedir el PIN',
      /no contestó a tiempo/.test(texto) && !t.puerta() && t.almacen.clorofila_pin === PIN, texto);
  }
  {
    // Se muestra lo guardado y enseguida llega la respuesta buena: la reemplaza.
    const t2 = montar({ pin: PIN, cache: 1 * HORA, respuestas: [R.datos()] });
    await asentar();
    caso('cuando llegan los datos nuevos, el cartel de viejos desaparece',
      t2.abierta() && !/class="viejo"/.test(t2.nodo('panel').innerHTML) && !t2.api.ver().DESDE_CACHE, t2.panel());
    caso('y Actualizar vuelve a estar disponible', !t2.nodo('btnRefrescar').disabled && !t2.nodo('btnRefrescar').classList.contains('oculto'));
  }

  {
    const t = montar({ pin: PIN, respuestas: [R.cortada()] });
    await asentar();
    const texto = t.panel();
    caso('la señal se corta a mitad de la respuesta: lo dice enseguida, sin esperar el corte',
      /Google|señal/.test(texto) && !/Buscando/.test(texto) && !JERGA.test(texto), texto);
  }
  {
    // Tocó Salir mientras se buscaba: lo que llega después no puede volver a
    // guardarse ni abrir la app, o Salir no sirve justo cuando más apuro hay.
    const control = {};
    const t = montar({ pin: PIN, cache: 1 * HORA, respuestas: [R.diferida(control)] });
    await asentar();
    t.nodo('btnSalir').disparar('click');
    control.soltar();
    await asentar();
    caso('Salir mientras busca: lo que llega después no se guarda', Object.keys(t.almacen).length === 0, Object.keys(t.almacen));
    caso('Salir mientras busca: queda en la puerta', t.puerta() && !t.api.ver().DATOS);
  }

  console.log('\n--- Escribiendo en el buscador de Gente mientras se busca lo nuevo ---');
  // Lo guardado se muestra con las solapas andando mientras el pedido sigue en
  // camino, y Google tarda unos segundos: da tiempo a ir a Gente y escribir.
  // Cuando llegaba la respuesta se rehacía el buscador vacío: se borraba lo
  // escrito y el celular cerraba el teclado.
  async function escribiendo(respuesta, desenlace) {
    const t = montar({ pin: PIN, cache: 1 * HORA, respuestas: [respuesta] });
    await asentar();
    t.api.solapa('gente');
    const b = t.nodo('buscador');
    b.value = 'zeno';
    b.disparar('input');
    await desenlace(t);
    await asentar();
    return { t, b };
  }
  {
    const control = {};
    const { t, b } = await escribiendo(R.diferida(control), async () => control.soltar());
    const lista = t.nodo('listaGente').textContent;
    caso('llegan los datos nuevos: lo escrito sigue ahí', t.nodo('buscador').value === 'zeno', t.nodo('buscador').value);
    caso('llegan los datos nuevos: el buscador no se rehace (no se cierra el teclado)', t.nodo('buscador') === b);
    caso('llegan los datos nuevos: la lista sigue filtrada',
      /Zenobia/.test(lista) && !/Teodulfo/.test(lista), lista);
    caso('llegan los datos nuevos: el cartel de viejos se va', !/class="viejo"/.test(t.todo()) && !t.api.ver().DESDE_CACHE);
  }
  {
    const { t, b } = await escribiendo(R.colgado(), async (t) => t.pasar(10 * 60 * 1000));
    const texto = t.todo();
    caso('el pedido se corta: lo escrito sigue ahí y el buscador es el mismo',
      t.nodo('buscador') === b && b.value === 'zeno', t.nodo('buscador') && t.nodo('buscador').value);
    caso('el pedido se corta: el cartel dice que no contestó', /no contestó a tiempo/.test(texto), texto.slice(0, 200));
  }
  {
    // Ir a otra solapa y volver sí empieza de cero: es otra búsqueda.
    const t = montar({ pin: PIN, cache: 1 * HORA, respuestas: [R.datos()] });
    await asentar();
    t.api.solapa('gente');
    t.nodo('buscador').value = 'zeno';
    t.api.solapa('cupos');
    t.api.solapa('gente');
    caso('volver a Gente desde otra solapa arranca con el buscador vacío',
      t.nodo('buscador').value === '' && /Teodulfo/.test(t.nodo('listaGente').textContent));
  }

  console.log('\n--- La puerta: escribir el PIN y tocar Entrar ---');
  async function entrar(t, pin) {
    t.nodo('pin').value = pin;
    t.nodo('entrar').disparar('click');
    await asentar();
  }
  {
    const t = montar({ respuestas: [R.html(403)] });
    await asentar();
    await entrar(t, PIN);
    const aviso = t.nodo('malPin').textContent;
    caso('403 en HTML: lo dice en castellano, sin "Sin conexión"', /Google/.test(aviso) && !JERGA.test(aviso) && !/Sin conexión/.test(aviso), aviso);
    caso('403 en HTML: no borra lo que escribió', t.nodo('pin').value === PIN, t.nodo('pin').value);
  }
  {
    const t = montar({ respuestas: [R.error(MENSAJES.pinMal)] });
    await asentar();
    await entrar(t, '111111');
    caso('"PIN incorrecto": lo dice y vacía el campo', /PIN incorrecto/.test(t.nodo('malPin').textContent) && t.nodo('pin').value === '');
    caso('"PIN incorrecto": no guarda nada', Object.keys(t.almacen).length === 0, Object.keys(t.almacen));
  }
  {
    const t = montar({ cache: 2 * HORA, respuestas: [R.error(MENSAJES.pestana)] });
    await asentar();
    await entrar(t, PIN);
    caso('con datos guardados de ese PIN y error del servidor: los muestra con el motivo',
      t.abierta() && /cambiaron el nombre a una pestaña/.test(t.panel()), t.panel());
  }
  {
    const t = montar({ cache: 2 * HORA, respuestas: [R.error(MENSAJES.pinMal)] });
    await asentar();
    await entrar(t, PIN);
    caso('"PIN incorrecto" con datos guardados: no los muestra', !t.api.ver().DATOS && t.puerta());
  }
  {
    const t = montar({ respuestas: [R.json({ ok: false })] });
    await asentar();
    await entrar(t, PIN);
    caso('una respuesta {ok:false} no deja entrar', !t.api.ver().DATOS && t.puerta());
  }

  console.log('\n--- El botón Actualizar, con la app abierta ---');
  async function abierta(respuestaDespues) {
    const t = montar({ pin: PIN, respuestas: [R.datos(), respuestaDespues] });
    await asentar();
    t.nodo('btnRefrescar').disparar('click');
    await asentar();
    return t;
  }
  {
    const t = await abierta(R.html(403));
    const caja = t.nodo('error');
    caso('403 en HTML: avisa en castellano y no pide el PIN',
      !caja.classList.contains('oculto') && /Google/.test(caja.textContent) && !JERGA.test(caja.textContent) && !t.puerta(), caja.textContent);
    caso('403 en HTML: el PIN sigue guardado', t.almacen.clorofila_pin === PIN);
  }
  {
    const t = await abierta(R.error(MENSAJES.sinConfigurar));
    caso('"Falta configurar el PIN": no borra el PIN guardado', t.almacen.clorofila_pin === PIN && !t.puerta(), t.almacen);
  }
  {
    const t = await abierta(R.error(MENSAJES.pinMal));
    caso('"PIN incorrecto": pide el PIN', t.puerta());
    caso('"PIN incorrecto": borra el PIN y los datos del teléfono', Object.keys(t.almacen).length === 0, Object.keys(t.almacen));
  }

  console.log('\n--- El cartel de datos viejos, en las cuatro solapas ---');
  {
    const t = montar({ pin: PIN, cache: 30 * HORA, respuestas: [R.sinRed()], onLine: false });
    await asentar();
    for (const s of ['cupos', 'plata', 'gente', 'alertas']) {
      if (!t.api.ver().DATOS) { caso('solapa ' + s + ': hay datos guardados para mostrar', false); continue; }
      t.api.solapa(s);
      caso('solapa ' + s + ': tiene el cartel', /class="viejo"/.test(t.todo()), t.panel().slice(0, 120));
    }
    const t2 = montar({ pin: PIN, cache: 26 * HORA, respuestas: [R.sinRed()], onLine: false });
    await asentar();
    caso('dice "hace 1 día", no "hace 1 días"', /hace 1 día\b/.test(t2.panel()) && !/hace 1 días/.test(t2.panel()), t2.panel());
  }

  console.log('\n--- Página y servidor de versiones distintas ---');
  // La página (GitHub Pages) y el servidor (Apps Script) se publican por
  // separado, y el teléfono puede tener guardada una página vieja o datos de
  // hasta tres días de un servidor anterior. Sin marca de versión, la página
  // dibujaba igual y en silencio con campos que faltaban. Ahora lo dice, sin
  // montos (se ve en la portada), en las cuatro solapas.
  {
    const conForma = (f) => { const e = JSON.parse(JSON.stringify(ESTADO)); if (f === undefined) delete e.forma; else e.forma = f; return e; };
    const actual = ESTADO.forma;
    const enLasCuatro = (t) => ['cupos', 'plata', 'gente', 'alertas'].every(s => { t.api.solapa(s); return /desfase/.test(t.todo()); });
    const aviso = (t) => (t.todo().match(/<div class="aviso media desfase">[\s\S]*?<\/div><\/div>/) || [''])[0];

    const igual = montar({ pin: PIN, respuestas: [R.datos()] });
    await asentar();
    const hayAlguno = ['cupos', 'plata', 'gente', 'alertas'].some(s => { igual.api.solapa(s); return /desfase/.test(igual.todo()); });
    caso('con el servidor de este mismo código no aparece ningún aviso de versión',
      igual.abierta() && typeof actual === 'number' && !hayAlguno, 'forma del servidor: ' + actual);

    const viejo = montar({ pin: PIN, respuestas: [R.json({ ok: true, estado: conForma(undefined) })] });
    await asentar();
    caso('un servidor anterior a la marca de versión se nota, en las cuatro solapas', viejo.abierta() && enLasCuatro(viejo), viejo.panel().slice(0, 200));
    caso('el aviso no muestra plata', viejo.abierta() && aviso(viejo) !== '' && aviso(viejo).indexOf('$') === -1, aviso(viejo));

    const nuevo = montar({ pin: PIN, respuestas: [R.json({ ok: true, estado: conForma((actual || 0) + 1) })] });
    await asentar();
    caso('un servidor más nuevo que la página se nota, y dice que hay que volver a abrirla',
      nuevo.abierta() && enLasCuatro(nuevo) && /abrila de nuevo/.test(aviso(nuevo)), aviso(nuevo));

    const guardado = montar({ pin: PIN, cache: 2 * HORA, cacheEstado: conForma(undefined), respuestas: [R.sinRed()], onLine: false });
    await asentar();
    caso('lo guardado por un servidor anterior también se nota, sin señal',
      !!guardado.api.ver().DATOS && enLasCuatro(guardado), guardado.panel().slice(0, 200));
  }

  console.log('\n--- Tareas: ✓, «Hecho · Deshacer» y los 6 segundos ---');
  // El ✓ de Tareas no manda nada al tocarlo: el renglón se va, aparece «Hecho · Deshacer»
  // y a los 6 segundos recién se avisa al servidor. Esto prueba el flujo entero con la
  // página real, un teléfono de mentira y relojes a mano: si se manda antes de tiempo,
  // Deshacer no puede cumplir lo que promete. Nombres inventados, fechas relativas a hoy.
  {
    const hoy0 = new Date(); hoy0.setHours(0, 0, 0, 0);
    const dma = (n) => { const d = new Date(hoy0.getFullYear(), hoy0.getMonth(), hoy0.getDate() + n); return String(d.getDate()).padStart(2, '0') + '/' + String(d.getMonth() + 1).padStart(2, '0') + '/' + d.getFullYear(); };
    const crudoT = (filas) => ({
      panelValores: [['Actividad', 'Edición', 'Cupo', 'Anotados', 'Quedan', 'Estado'], ['Taller de prueba', 'Taller de prueba — 20/12/2099', '10', '0', '10', 'Abierto']],
      panelFormulas: [['', '', '', '', '', ''], ['', '', '', "=COUNTIF('Inscriptos Prueba'!K:K;B2)", '', '']],
      hojas: { 'Inscriptos Prueba': [['nombre', 'email', 'celular', 'actividad', 'horario', 'medio', 'comprobante', 'monto', 'verif', 'fecha', 'Edición']] },
      extras: { Recordatorios: [['Qué', 'Para cuándo', 'Hora', 'Detalle', 'Estado', 'Quién lo cargó', 'Cargado el']].concat(filas) }
    });
    const estadoCon = (filas, todo) => {
      const e = JSON.parse(JSON.stringify(G.paraElTelefono(G.construirEstado(crudoT(filas), new Date()))));
      e.todo = todo; e.agenda = { eventos: [] };
      return e;
    };
    const FILAS = [['Llamar a Mengana Prueba', dma(0), '10:00', '', 'Pendiente', '', ''], ['Pedir verduras a Fulano Test', dma(1), '', '', 'Pendiente', '', '']];
    const TODO = { tareas: [{ id: 'AAMkAGI2prueba01', titulo: 'Renovar el seguro de prueba', vence: dma(-2), importance: 'normal' }] };
    const CON = estadoCon(FILAS, TODO);
    const SIN_LLAMAR = estadoCon(FILAS.slice(1), TODO);
    const SIN_TODO = estadoCon(FILAS, { tareas: [] });
    const KEY = 'r|2|llamar a mengana prueba';
    const toque = (sel, dataset) => ({ closest: (q) => (q === sel ? { dataset } : null) });
    const tildeLlamar = () => toque('[data-hecho]', { tipo: 'recordatorio', fila: '2', titulo: 'Llamar a Mengana Prueba' });
    const tildeTodo = () => toque('[data-hecho]', { tipo: 'todo', id: 'AAMkAGI2prueba01', titulo: 'Renovar el seguro de prueba' });
    const hecho = (t, tilde) => t.nodo('panel').disparar('click', { target: tilde });
    const deshacer = (t, k) => t.nodo('avisoTareas').disparar('click', { target: toque('[data-deshacer]', { deshacer: k }) });
    const cuerpoDe = (p) => JSON.parse(p.opciones.body);
    const abrirTareas = async (respuestas) => {
      const t = montar({ pin: PIN, respuestas: [R.json({ ok: true, estado: CON })].concat(respuestas || []) });
      await asentar();
      t.api.solapa('tareas');
      return t;
    };

    {
      const t = await abrirTareas();
      caso('Tareas muestra el recordatorio y el To Do con su ✓', /Llamar a Mengana Prueba/.test(t.todo()) && /Renovar el seguro de prueba/.test(t.todo()) && (t.todo().match(/class="tilde"/g) || []).length === 3, t.panel());
      hecho(t, tildeLlamar());
      caso('al tocar ✓ el renglón se va y no se mandó NADA (solo el pedido de abrir la app)',
        !/Llamar a Mengana Prueba/.test(t.todo()) && t.pedidos.length === 1, t.pedidos.length);
      caso('abajo aparece «Hecho» con el botón Deshacer', /Hecho/.test(t.nodo('avisoTareas').innerHTML) && /data-deshacer/.test(t.nodo('avisoTareas').innerHTML), t.nodo('avisoTareas').innerHTML);
      t.pasar(5999);
      await asentar();
      caso('a los 5,9 segundos todavía no se mandó nada', t.pedidos.length === 1, t.pedidos.length);
      deshacer(t, KEY);
      caso('Deshacer antes de los 6 segundos devuelve el renglón y el aviso se va',
        /Llamar a Mengana Prueba/.test(t.todo()) && t.nodo('avisoTareas').innerHTML === '', t.nodo('avisoTareas').innerHTML);
      t.pasar(10 * 60 * 1000);
      await asentar();
      caso('y pasado el tiempo tampoco se manda nada: no hay nada que revertir', t.pedidos.length === 1, t.pedidos.length);
    }
    {
      const t = await abrirTareas([R.json({ ok: true, estado: SIN_LLAMAR })]);
      hecho(t, tildeLlamar());
      t.pasar(6000);
      await asentar();
      const p = t.pedidos[1];
      caso('a los 6 segundos sale UN pedido POST con la acción, la fila y la clave',
        t.pedidos.length === 2 && p.opciones.method === 'POST' && cuerpoDe(p).accion === 'hecho' && cuerpoDe(p).tipo === 'recordatorio' &&
        cuerpoDe(p).fila === 2 && cuerpoDe(p).clave === 'llamar a mengana prueba' && cuerpoDe(p).pin === PIN, p && p.opciones.body);
      caso('el POST va con el PIN dentro del cuerpo, no en la dirección', !/pin=/.test(p.url), p.url);
      caso('si el servidor dice que sí, el renglón no vuelve y el aviso se va',
        !/Llamar a Mengana Prueba/.test(t.todo()) && /Pedir verduras a Fulano Test/.test(t.todo()) && t.nodo('avisoTareas').innerHTML === '', t.nodo('avisoTareas').innerHTML + ' / ' + t.panel());
    }
    {
      const control = {};
      const colgada = () => new Promise((res) => { control.soltar = (estado) => res({ ok: true, status: 200, text: () => Promise.resolve(JSON.stringify({ ok: true, estado })) }); });
      const t = await abrirTareas([colgada, R.json({ ok: true, estado: CON })]);
      hecho(t, tildeLlamar());
      t.pasar(6000);
      await asentar();
      deshacer(t, KEY);
      caso('Deshacer con el pedido ya en camino no manda «reabrir» todavía: espera a que conteste', t.pedidos.length === 2 && cuerpoDe(t.pedidos[1]).accion === 'hecho', t.pedidos.length);
      control.soltar(SIN_LLAMAR);
      await asentar();
      caso('cuando contesta, se manda «reabrir» con la misma fila y clave',
        t.pedidos.length === 3 && cuerpoDe(t.pedidos[2]).accion === 'reabrir' && cuerpoDe(t.pedidos[2]).fila === 2 && cuerpoDe(t.pedidos[2]).clave === 'llamar a mengana prueba', t.pedidos.length);
      caso('y el renglón vuelve, con el aviso ya cerrado', /Llamar a Mengana Prueba/.test(t.todo()) && t.nodo('avisoTareas').innerHTML === '', t.nodo('avisoTareas').innerHTML);
    }
    {
      // Pasar una tarea del To Do para otro día (22/12).
      const ID = 'AAMkAGI2prueba01', movida = estadoCon(FILAS, { tareas: [Object.assign({}, TODO.tareas[0], { vence: dma(7) })] });
      const t = await abrirTareas([R.json({ ok: true, estado: movida })]);
      const abrirDias = () => hecho(t, toque('[data-mover]', { mover: ID }));
      abrirDias();
      caso('tocar la tarea abre los tres días, y tocarla de nuevo los cierra', (t.todo().match(/data-pasar/g) || []).length === 3 && (abrirDias(), !/data-pasar/.test(t.todo())), t.panel());
      abrirDias();
      const elegir = () => hecho(t, toque('[data-pasar]', { id: ID, pasar: dma(7), titulo: 'Renovar el seguro de prueba' }));
      elegir();
      caso('al elegir el día el renglón se va, abajo dice a qué día pasa y no se mandó nada',
        !/Renovar el seguro/.test(t.todo()) && t.nodo('avisoTareas').innerHTML.indexOf('Pasa al ' + dma(7).slice(0, 5)) !== -1 && t.pedidos.length === 1, t.nodo('avisoTareas').innerHTML);
      deshacer(t, 't|' + ID);
      t.pasar(20000); await asentar();
      caso('Deshacer a tiempo no manda nada y la tarea vuelve', t.pedidos.length === 1 && /Renovar el seguro/.test(t.todo()) && !/data-pasar/.test(t.todo()), t.pedidos.length);
      elegir(); t.pasar(6000);
      caso('ya mandado, no se ofrece Deshacer', !/data-deshacer/.test(t.nodo('avisoTareas').innerHTML), t.nodo('avisoTareas').innerHTML);
      await asentar();
      const c = cuerpoDe(t.pedidos[1]);
      caso('a los 6 segundos se manda «mover» con el día, y la tarea reaparece con su fecha nueva',
        t.pedidos.length === 2 && c.accion === 'mover' && c.tipo === 'todo' && c.id === ID && c.dia === dma(7) && /Renovar el seguro/.test(t.todo()) && !/cambiar día/.test(t.todo()) && t.nodo('avisoTareas').innerHTML === '', JSON.stringify(Object.assign(c, { pin: '' })));
    }
    {
      const t = await abrirTareas([R.error('Ese recordatorio cambió en la planilla; tocá Actualizar')]);
      hecho(t, tildeLlamar());
      t.pasar(6000);
      await asentar();
      caso('si el servidor dice que no, el renglón vuelve y se muestra el error',
        /Llamar a Mengana Prueba/.test(t.todo()) && /Ese recordatorio cambió en la planilla/.test(t.nodo('avisoTareas').innerHTML) && /role="alert"/.test(t.nodo('avisoTareas').innerHTML), t.nodo('avisoTareas').innerHTML);
      caso('un error del servidor no borra el PIN ni cierra la app', t.almacen.clorofila_pin === PIN && t.abierta(), t.almacen);
    }
    {
      const t = await abrirTareas([R.sinRed()]);
      hecho(t, tildeLlamar());
      t.pasar(6000);
      await asentar();
      caso('sin señal el renglón vuelve y el error está en castellano, sin inglés',
        /Llamar a Mengana Prueba/.test(t.todo()) && /Google|señal/.test(t.nodo('avisoTareas').innerHTML) && !JERGA.test(t.nodo('avisoTareas').innerHTML), t.nodo('avisoTareas').innerHTML);
    }
    {
      const t = await abrirTareas([R.json({ ok: true, estado: SIN_TODO })]);
      hecho(t, tildeTodo());
      caso('un ✓ del To Do también espera: no se manda al tocarlo', t.pedidos.length === 1 && !/Renovar el seguro/.test(t.todo()), t.pedidos.length);
      t.pasar(6000);
      await asentar();
      caso('y a los 6 segundos manda la acción con el id de la tarea',
        t.pedidos.length === 2 && cuerpoDe(t.pedidos[1]).accion === 'hecho' && cuerpoDe(t.pedidos[1]).tipo === 'todo' && cuerpoDe(t.pedidos[1]).id === 'AAMkAGI2prueba01' && !('fila' in cuerpoDe(t.pedidos[1])), t.pedidos[1] && t.pedidos[1].opciones.body);
    }
    {
      const t = await abrirTareas([R.json({ ok: true, estado: SIN_LLAMAR })]);
      hecho(t, tildeLlamar());
      hecho(t, tildeLlamar());
      t.pasar(6000);
      await asentar();
      caso('tocar dos veces el mismo ✓ manda un solo pedido', t.pedidos.length === 2, t.pedidos.length);
    }
    {
      // Tachar, Deshacer y volver a tachar el mismo renglón: la cuenta vieja no puede
      // seguir viva y mandar el pedido por su cuenta (o mandarlo dos veces).
      const t = await abrirTareas([R.json({ ok: true, estado: SIN_LLAMAR })]);
      hecho(t, tildeLlamar());
      deshacer(t, KEY);
      hecho(t, tildeLlamar());
      t.pasar(6000);
      await asentar();
      caso('tachar, deshacer y volver a tachar manda un solo pedido, no uno por cada toque', t.pedidos.length === 2, t.pedidos.length);
    }
    {
      const t = await abrirTareas([R.json({ ok: true, estado: SIN_LLAMAR })]);
      hecho(t, tildeLlamar());
      t.nodo('btnSalir').disparar('click');
      t.pasar(10 * 60 * 1000);
      await asentar();
      caso('si toca Salir mientras espera, no se manda nada', t.pedidos.length === 1 && t.nodo('avisoTareas').innerHTML === '', t.pedidos.length);
    }
    {
      const t = montar({ pin: PIN, respuestas: [R.json({ ok: true, estado: CON })] });
      await asentar();
      const hoyPantalla = t.todo();
      caso('Hoy muestra el renglón «3 tareas pendientes ›» y no la tarjeta Pendientes',
        /3 tareas pendientes/.test(hoyPantalla) && !/>Pendientes</.test(hoyPantalla) && !/class="pend/.test(hoyPantalla), t.panel().slice(0, 300));
      hecho(t, tildeLlamar());
      caso('al tachar una, el renglón de Hoy y el globo de Tareas cuentan una menos al instante',
        /2 tareas pendientes/.test(t.todo()) && /Tareas<span class="globo"[^>]*>2</.test(t.nodo('solapas').innerHTML), t.nodo('solapas').innerHTML);
    }
  }

  console.log('\n--- Los colores ---');
  {
    // Una variable que no existe no da error: el color se hereda sin avisar.
    // Así quedó el botón Salir con el color del texto en vez del gris.
    const definidas = new Set((html.match(/--[\w-]+(?=\s*:)/g) || []));
    const usadas = [...new Set((html.match(/var\((--[\w-]+)\)/g) || []).map(v => v.slice(4, -1)))];
    const faltan = usadas.filter(v => !definidas.has(v));
    caso('toda variable de color que se usa está definida', faltan.length === 0, faltan);
  }

  console.log('\n' + (corridos - fallas) + '/' + corridos + ' pasan');
  if (fallas) process.exit(1);
})().catch(e => { console.log('FALLA la prueba explotó: ' + (e && e.stack || e)); process.exit(1); });
