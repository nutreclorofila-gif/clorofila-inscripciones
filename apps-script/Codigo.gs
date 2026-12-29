/**
 * Clorofila — Inscripciones en el celu
 * ------------------------------------
 * App web de lectura, con UNA sola escritura: poner Hecho (o volver a Pendiente)
 * en la columna E de la pestaña Recordatorios, desde la pantalla Tareas. Todo lo
 * demás de la planilla es de solo lectura. Además lee el calendario de Leo y su
 * lista «Clorofila» de Microsoft To Do, y puede marcar tareas de esa lista.
 * Lee la Master Sheet y arma el estado de cada edición: cupos, plata y gente.
 *
 * Se despliega como "Aplicación web". La implementación ya existe: se actualiza
 * con ./desplegar.sh, o a mano en Implementar → Administrar implementaciones →
 * lápiz → Versión nueva. NO crear una nueva: cambia la URL y la página sigue
 * hablando con la vieja, que queda con el código anterior.
 *   Ejecutar como: Yo (nutreclorofila@gmail.com)
 *   Quién tiene acceso: Cualquiera
 *
 * Ese "cualquiera" es a propósito y NO significa que los datos estén a la vista.
 * Tiene que ser así porque la app se sirve desde otra dirección (GitHub Pages) y
 * el navegador llama a este servidor sin sesión de Google; con "solo yo" esas
 * llamadas vuelven 403 y la app no carga nunca. Lo que cuida los datos es que este
 * servidor no sirve ninguna página y nada sale de acá hasta que llega el PIN correcto.
 *
 * Toda la lógica de cálculo vive en funciones puras que reciben los datos ya
 * leídos, así se puede probar sin Google (ver local/probar.js).
 */

var ID_PLANILLA = '1C3UfC__jr3F0x_XWp5lRvL47MLjQqOwTa9wURKuXZBQ';

/**
 * Versión de la forma del estado que se manda al teléfono. La página tiene la
 * suya (FORMA_ESPERADA en Index.html) y, si no coinciden, lo avisa en pantalla.
 *
 * Existe porque la página (GitHub Pages) y este servidor se publican por
 * separado, y el teléfono además guarda datos de hasta tres días: la página
 * dibujaba en silencio con un servidor de otra versión, con campos que le
 * faltaban. Se sube en 1, acá y en Index.html a la vez, cada vez que el estado
 * gana, pierde o cambia un campo que la página lee. verificar.sh controla que
 * los dos números sean iguales.
 */
var FORMA_ESTADO = 6;

/**
 * Precios de referencia. Solo se usan para calcular SALDO del curso de cocina,
 * que es donde hay un precio fijo conocido. Los talleres tienen precio variable
 * (Tikzet cobra distinto según la edición), así que ahí no se calcula deuda:
 * se muestra si hay pago cargado o no.
 *
 * El curso dura 3 meses y se paga de dos formas (texto oficial del curso):
 * $4.800 por mes, o $12.200 todo junto, que es el pago bonificado. Pagando por
 * mes son 3 x $4.800 = $14.400. Hasta el 23/9 la app calculaba todas las deudas
 * contra $12.200: a quien pagaba la primera cuota le decía que faltaban $7.400,
 * cuando faltan dos cuotas ($9.600).
 */
var PRECIOS = {
  cursoTotal: 12200,
  cursoCuota: 4800,
  cursoMeses: 3,
  // Por debajo de esto no es un pago del curso sino un monto mal leído: "2
  // entradas 10400" se lee como 2, y la app decía "Seña, le falta $ 12.198". La
  // seña real más chica que hubo fue de $ 2.000, así que el piso no toca a nadie.
  cursoMinimo: 1000
};

/**
 * Hasta qué fila del Panel se lee. La app está pensada para usarse siempre, y
 * cada taller o curso nuevo suma una fila: con un tope corto, en algún momento
 * las ediciones nuevas dejarían de aparecer sin que nadie se entere. Leer de más
 * no cuesta nada — la API no devuelve las filas vacías.
 */
var FILAS_PANEL = 500;

/** Pestañas que NO son ediciones y no cuentan en ningún cupo. */
var HOJAS_IGNORADAS = ['Lista de espera', 'Gift Cards', 'Pagos en cuotas', 'Panel', 'Sin pestaña del mes (webhook)', 'Pagos en persona', 'Recordatorios', 'Eventos y empresas'];

/** De acá salen todas las ediciones: sin esta pestaña la app no tiene nada que mostrar. */
var HOJA_PANEL = 'Panel';

/**
 * Pestañas que no ocupan cupo pero sí hay que mirar: cuando un taller se llena,
 * lo que se necesita es a quién llamar; y una gift card cobrada sin usar es plata
 * cobrada y un lugar que alguien va a usar más adelante (las pendientes de pago
 * todavía no).
 */
var HOJA_ESPERA = 'Lista de espera';
var HOJA_GIFT = 'Gift Cards';
var HOJA_CUOTAS = 'Pagos en cuotas';

/**
 * Donde el webhook del formulario deja una inscripción cuando no existe la
 * pestaña «Inscriptos [Mes] [Año]» de su edición. Ahí no cuenta en ningún cupo:
 * cualquier fila que quede es alguien que pagó y hay que mover a mano.
 */
var HOJA_SIN_MES = 'Sin pestaña del mes (webhook)';

/**
 * Quien queda en pasar por el estudio a pagar en mano. Lo carga la sesión que
 * contesta los mensajes, una fila por visita: Nombre, Canal, Edición, Día
 * acordado (dd/mm/aaaa), Hora, Monto, Estado (Pendiente / Pagó / No vino /
 * Cancelado), Tally (Sí), Notas, Cargado el. Si queda solo en el chat, Leo no
 * se entera de que alguien viene con la plata.
 */
var HOJA_VISITAS = 'Pagos en persona';

/**
 * Cualquier cosa importante que Leo no se puede olvidar (pedido suyo, 4/10/2026).
 * La cargan las sesiones que atienden mensajes y la planilla: Qué, Para cuándo
 * (dd/mm/aaaa), Hora, Detalle, Estado (Pendiente / Hecho / Cancelado), Quién lo
 * cargó, Cargado el. Los mails los manda el proyecto aparte de avisos.
 */
var HOJA_RECORDATORIOS = 'Recordatorios';

/**
 * Eventos privados de empresas y grupos (pedido de Leo, 14/10/2026: «que se vea
 * bien la información de empresas y grupos»). La cargan las sesiones que
 * atienden mensajes. Va de la A a la W: Cargado el, Empresa / grupo, Contacto,
 * Email, Celular, Canal, Link al chat, Tipo, Formato / menú, Fecha del evento,
 * Horario, Personas, Precio por persona, Total, Seña, Saldo, Medio de pago,
 * Comprobante, Estado, Último contacto, Próximo paso, Factura, Notas. La app
 * solo la lee. Al teléfono NO van el mail, el celular, el comprobante, la
 * factura ni las notas (las notas copian chats enteros).
 */
var HOJA_EVENTOS = 'Eventos y empresas';

/**
 * Las respuestas de Leo a los recordatorios, escritas desde la app (pedido suyo,
 * 5/10/2026: «decir que Paula puede hacer octubre y noviembre, y que Claude lo
 * sepa»). Van a las propiedades del script y NO a la planilla: la única celda
 * que la app escribe es el Estado de un recordatorio (ver escribirEstadoRecordatorio_).
 * Las sesiones de Claude las leen con local/respuestas.js, hacen lo que dicen y ponen Hecho.
 */
var PROP_RESPUESTA = 'respuesta:';
var MAX_LARGO_RESPUESTA = 1000;

/** Prefijos de la columna K que son intencionales, no errores de carga. */
// «En espera»: pagó otra fecha y entra solo si queda lugar (14/11); no ocupa cupo.
// «Baja …»: se fue (con o sin devolución); salía como fila suelta (17/11, una baja del pan del 1/12).
// «NO ASISTEN …»: pagó y avisó que no viene, cerrado por Leo (17/12); salía como fila suelta.
// «PASADA a Marzo 2027 f14 …», «CRÉDITO PARA FEBRERO …», «NO VINO …» (19-20/12):
// marcas de Inscripciones que salían como «no entra en ninguna edición».
var PREFIJOS_INTENCIONALES = ['Reubicado', 'Lista de espera', 'En espera', 'Baja', 'Cancelado', 'Anulado', 'Gift card', 'No asiste',
  'Pasada', 'Pasado', 'Crédito', 'Credito', 'No vino'];


/* ======================================================================
   1. ENTRADA WEB
   ====================================================================== */

/**
 * Los errores de la API de Sheets llegan en inglés y no dicen qué hacer
 * ("Unable to parse range: Panel!A1:F500"). Acá se traducen a algo accionable.
 * El texto original va entre paréntesis, que sirve cuando hay que buscar el
 * problema de verdad.
 */
function explicarError(err) {
  var m = String((err && err.message) || err || 'Error desconocido');

  // Los mensajes que escribe esta app ya están en castellano y ya explican.
  if (/^(PIN|El PIN|Falta configurar|Demasiados intentos|No encuentro|Escribí el PIN|Ese recordatorio|Esa tarea|El To Do|No pude|La app)/.test(m)) return m;

  var causas = [
    [/unable to parse range|invalid range|rango/i,
     'Le cambiaron el nombre a una pestaña que la app necesita, o la borraron.'],
    [/requested entity was not found|not found|notfound/i,
     'No encuentro la planilla. Fijate si la movieron, la borraron o cambió el ID.'],
    [/permission|forbidden|not authorized|no tiene autorización/i,
     'La cuenta que corre la app perdió el acceso a la planilla.'],
    [/quota|rate limit|too many requests|429/i,
     'Google frenó las consultas por unos minutos. Probá de nuevo en un rato.'],
    [/timeout|deadline|exceeded maximum execution time/i,
     'La planilla tardó demasiado en responder. Probá de nuevo.'],
    [/service invoked too many times|servicio/i,
     'Google limitó la app por hoy. Vuelve a andar sola mañana.'],
    [/sheets is not defined|advanced service/i,
     'Falta activar el servicio Sheets en el proyecto de Apps Script (Servicios → Sheets API v4).']
  ];
  for (var i = 0; i < causas.length; i++) {
    if (causas[i][0].test(m)) return causas[i][1] + ' (Google dijo: "' + m + '")';
  }
  return m;
}

function doGet(e) {
  var p = (e && e.parameter) || {};

  // Único modo que devuelve algo: el estado como JSON, con el PIN. La app vive en
  // GitHub Pages porque abrirla en script.google.com falla en navegadores con
  // varias cuentas de Google, que es el caso de este equipo. ContentService sí
  // manda las cabeceras CORS que hacen falta; HtmlService no.
  if (p.formato === 'json') {
    var salida;
    try {
      // El PIN NO se puede fijar desde acá, solo con configurarPin() en el editor.
      // Antes había un ?configurar= que aceptaba el primer PIN que llegara si no
      // había ninguno guardado: justo al cambiarlo (borrar el viejo, poner el
      // nuevo) quedaba una ventana en la que cualquiera con la URL ponía el suyo.
      verificarPin(p.pin);
      var estado = paraElTelefono(construirEstado(leerPlanilla()));
      // La agenda va afuera de construirEstado, que es puro y se prueba con datos
      // falsos: leer el calendario necesita Google y su propio permiso.
      estado.agenda = leerAgendaHoy_(new Date());
      // Igual que la agenda: el To Do vive en Microsoft, no en la planilla, y si
      // no se puede leer la app sigue andando con el aviso.
      estado.todo = leerToDo_(new Date());
      salida = { ok: true, estado: estado };
    } catch (err) {
      salida = { ok: false, error: explicarError(err) };
    }
    return ContentService
      .createTextOutput(JSON.stringify(salida))
      .setMimeType(ContentService.MimeType.JSON);
  }

  // Fuera del modo JSON no se sirve NINGUNA página, y eso es lo que cierra la
  // puerta. Una página de HtmlService trae google.script.run, que deja llamar
  // desde el navegador a cualquier función de este archivo que no termine en
  // "_" — leerPlanilla() incluida, sin pasar por el PIN. Mientras se servía la
  // app desde acá, cualquiera con esta URL (que es pública: está en la página de
  // GitHub Pages) podía leer la planilla entera. La app vive en GitHub Pages y
  // habla solo por el modo JSON de arriba, que siempre pide el PIN.
  return ContentService.createTextOutput(
    'Clorofila — Inscripciones. Esta dirección solo responde a la app; ' +
    'no muestra nada por sí sola.');
}

/**
 * Lo que la app escribe, y nada más:
 *  - 'responder': la respuesta de Leo a un recordatorio (va a las propiedades
 *    del script, no a la planilla);
 *  - 'hecho' / 'reabrir' de tipo 'recordatorio': el Estado (columna E) de UNA fila
 *    de la pestaña Recordatorios, por la única función de escritura de este
 *    archivo (escribirEstadoRecordatorio_);
 *  - 'hecho' / 'reabrir' de tipo 'todo': completar o reabrir una tarea de la lista
 *    «Clorofila» de Microsoft To Do;
 *  - 'mover' de tipo 'todo': cambiarle el vencimiento a una tarea de esa lista.
 * Pide el PIN igual que la lectura. Va por POST para que el texto no viaje en la
 * dirección. Devuelve el estado nuevo, así la app lo muestra sin otro pedido.
 */
function doPost(e) {
  var salida;
  try {
    var d = {};
    try { d = JSON.parse((e && e.postData && e.postData.contents) || '{}'); } catch (x) {}
    verificarPin(d.pin);
    var crudo;
    if (d.accion === 'responder') {
      crudo = leerPlanilla();
      var props = PropertiesService.getScriptProperties();
      var cambio = cambioDeRespuesta(leerRecordatorios((crudo.extras || {})[HOJA_RECORDATORIOS]),
                                     crudo.respuestas, d.clave, d.texto, new Date());
      cambio.borrar.forEach(function (k) { props.deleteProperty(PROP_RESPUESTA + k); });
      if (cambio.guardar) props.setProperty(PROP_RESPUESTA + cambio.clave, JSON.stringify(cambio.guardar));
      crudo.respuestas = leerRespuestas();
    } else if ((d.accion === 'hecho' || d.accion === 'reabrir') && d.tipo === 'recordatorio') {
      cambiarRecordatorio_(d.accion, d.fila, d.clave);
      // Se vuelve a leer DESPUÉS de escribir: el estado que se devuelve tiene que
      // mostrar el cambio, no la planilla de antes.
      crudo = leerPlanilla();
    } else if ((d.accion === 'hecho' || d.accion === 'reabrir' || d.accion === 'mover') && d.tipo === 'todo') {
      cambiarToDo_(d.accion, d.id, d.dia);
      crudo = leerPlanilla();
    } else {
      throw new Error('La app pidió algo que el servidor no hace.');
    }
    var estadoNuevo = paraElTelefono(construirEstado(crudo));
    // Igual que en doGet: la respuesta trae el estado completo y la página lo
    // reemplaza entero, así que sin la agenda desaparecería al responder.
    estadoNuevo.agenda = leerAgendaHoy_(new Date());
    estadoNuevo.todo = leerToDo_(new Date());
    salida = { ok: true, estado: estadoNuevo };
  } catch (err) {
    salida = { ok: false, error: explicarError(err) };
  }
  return ContentService
    .createTextOutput(JSON.stringify(salida))
    .setMimeType(ContentService.MimeType.JSON);
}

/** Las respuestas guardadas: { clave del recordatorio: {texto, cuando} }. */
function leerRespuestas() {
  var todas = PropertiesService.getScriptProperties().getProperties();
  var res = {};
  Object.keys(todas).forEach(function (k) {
    if (k.indexOf(PROP_RESPUESTA) !== 0) return;
    try { res[k.slice(PROP_RESPUESTA.length)] = JSON.parse(todas[k]); } catch (x) {}
  });
  return res;
}

/**
 * Qué guardar y qué borrar. Solo se responde un recordatorio que sigue
 * Pendiente en la planilla; el texto vacío borra la respuesta. De paso se
 * borran las de recordatorios que ya no están pendientes (Hecho, Cancelado,
 * borrados), para que no queden guardadas para siempre.
 */
function cambioDeRespuesta(recordatorios, guardadas, clave, texto, ahora) {
  var t = String(texto === null || texto === undefined ? '' : texto)
    .replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '').trim();
  if (t.length > MAX_LARGO_RESPUESTA) {
    throw new Error('La respuesta es muy larga: el máximo son ' + MAX_LARGO_RESPUESTA + ' letras.');
  }
  var pendientes = {};
  (recordatorios || []).forEach(function (r) { if (r.estado === 'pendiente') pendientes[r.clave] = true; });
  if (!clave || !pendientes[clave]) {
    throw new Error('Ese recordatorio ya no está pendiente en la planilla: alguien lo cambió. Tocá Actualizar.');
  }
  var borrar = Object.keys(guardadas || {}).filter(function (k) { return !pendientes[k]; });
  if (!t) borrar.push(clave);
  return { clave: clave, guardar: t ? { texto: t, cuando: ahora.toISOString() } : null, borrar: borrar };
}


/* ======================================================================
   1-bis. PIN
   ----------------------------------------------------------------------
   La app está publicada con acceso anónimo a propósito: pedir cuenta de
   Google la vuelve inusable cuando el navegador tiene varias sesiones
   abiertas (pasa en el Chrome de escritorio, con tres cuentas). El PIN
   reemplaza esa puerta: la URL sola no muestra nada.
   ====================================================================== */

var PROP_PIN = 'PIN_HASH';
var MAX_INTENTOS = 8;

function verificarPin(pin) {
  var cache = CacheService.getScriptCache();
  var intentos = Number(cache.get('intentos_pin') || 0);
  if (intentos >= MAX_INTENTOS) {
    throw new Error('Demasiados intentos fallados. Probá de nuevo en 15 minutos.');
  }

  var guardado = PropertiesService.getScriptProperties().getProperty(PROP_PIN);
  if (!guardado) {
    throw new Error('Falta configurar el PIN: ejecutá configurarPin() una vez desde el editor.');
  }

  if (hashPin(String(pin === null || pin === undefined ? '' : pin)) !== guardado) {
    cache.put('intentos_pin', String(intentos + 1), 900);
    throw new Error('PIN incorrecto.');
  }
  cache.remove('intentos_pin');
}

/** Nunca se guarda el PIN en claro, ni en el código ni en las propiedades. */
function hashPin(pin) {
  var bytes = Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256, pin + '|clorofila-inscripciones|v1', Utilities.Charset.UTF_8);
  return bytes.map(function (b) { return ((b & 0xFF) + 0x100).toString(16).slice(1); }).join('');
}

/**
 * Fija o cambia el PIN. Es el ÚNICO camino: se ejecuta desde el editor de Apps
 * Script, con el PIN escrito en PIN_NUEVO. Pisa el que haya sin tener que
 * borrarlo antes, así que nunca queda un momento sin PIN. Después de correrla
 * hay que volver a dejar 'PONER_ACA' (y no guardar nunca el número en el repo):
 * lo que queda guardado es el hash, no el número.
 */
function configurarPin() {
  var PIN_NUEVO = 'PONER_ACA';
  if (PIN_NUEVO === 'PONER_ACA') throw new Error('Escribí el PIN en la constante PIN_NUEVO y volvé a ejecutar.');
  PropertiesService.getScriptProperties().setProperty(PROP_PIN, hashPin(PIN_NUEVO));
  return 'PIN configurado.';
}

/* ======================================================================
   2. LECTURA (única parte que toca Google)
   ====================================================================== */

/**
 * Lee la planilla con la API de Sheets (servicio avanzado "Sheets").
 *
 * NO se usa SpreadsheetApp: es más cómodo para escribir y no hace falta. Desde
 * que la app puede marcar Hecho un recordatorio (1/12) el permiso es
 * `.../auth/spreadsheets`, que para Google es lectura Y escritura sobre todas las
 * planillas de la cuenta (no existe uno más chico). Lo que lo compensa es que la
 * ÚNICA escritura del código es escribirEstadoRecordatorio_ —una celda, con dos
 * valores posibles— y probar-codigo.js falla si aparece otra.
 */
function leerPlanilla() {
  var meta = Sheets.Spreadsheets.get(ID_PLANILLA, { fields: 'sheets.properties.title' });
  var titulos = (meta.sheets || []).map(function (h) { return h.properties.title; });

  // Se busca por nombre real y no fijo: si un día la pestaña se llamara "PANEL"
  // o "panel", con el nombre fijo la app se rompía entera con un error de Google
  // en inglés que no dice qué pasó.
  var panelReal = buscarHoja(titulos, HOJA_PANEL);
  if (!panelReal) {
    throw new Error('No encuentro la pestaña "' + HOJA_PANEL + '" en la planilla, y de ahí salen ' +
      'todas las ediciones. Las pestañas que hay son: ' + titulos.join(', ') + '.');
  }
  var rangoPanel = "'" + panelReal.replace(/'/g, "''") + "'!A1:F" + FILAS_PANEL;

  var valores = leerRango(rangoPanel, 'FORMATTED_VALUE');
  var formulas = leerRango(rangoPanel, 'FORMULA');

  // Qué pestañas hay que leer: las que empiezan con "Inscriptos", más cualquier
  // otra que las fórmulas del Panel nombren. Así, si mañana una edición apunta a
  // una pestaña con otro nombre, la app la sigue en vez de dar un descuadre falso.
  var nombradas = {};
  formulas.forEach(function (f) {
    hojasDeFormula(f[3]).forEach(function (n) { nombradas[normalizarNombre(n)] = true; });
  });

  var ignoradas = HOJAS_IGNORADAS.map(normalizarNombre);
  var aLeer = titulos.filter(function (n) {
    if (ignoradas.indexOf(normalizarNombre(n)) !== -1) return false;
    return /^inscriptos /i.test(String(n).trim()) || nombradas[normalizarNombre(n)];
  });

  // Van aparte de las de inscriptos: no cuentan en ningún cupo. Se buscan sin
  // exigir mayúsculas exactas: "Gift cards" tiene que valer igual que "Gift Cards".
  var extrasALeer = [];
  var nombreReal = {};
  [[HOJA_ESPERA, 'espera'], [HOJA_GIFT, 'gift'], [HOJA_CUOTAS, 'cuotas'], [HOJA_SIN_MES, 'sinMes'], [HOJA_VISITAS, 'visitas'], [HOJA_RECORDATORIOS, 'recordatorios'], [HOJA_EVENTOS, 'eventos']].forEach(function (par) {
    var real = buscarHoja(titulos, par[0]);
    if (real) { extrasALeer.push(real); nombreReal[real] = par[0]; }
  });

  // Todo en UNA sola llamada: las de inscriptos y las pestañas extra, todas
  // hasta la N.
  var hojas = {};
  var extras = {};
  // Inscriptos hasta la N: de la L en adelante van las notas a mano (por
  // ejemplo, una restricción alimentaria), que la app muestra como alerta.
  var todas = aLeer.map(function (n) { return { nombre: n, rango: "'" + n.replace(/'/g, "''") + "'!A:N", ancho: 14, extra: false }; })
    .concat(extrasALeer.map(function (n) {
      // Eventos y empresas llega hasta la W: estado, próximo paso y lo demás están después de la N.
      var ancha = nombreReal[n] === HOJA_EVENTOS;
      return { nombre: n, rango: "'" + n.replace(/'/g, "''") + "'!A:" + (ancha ? 'W' : 'N'), ancho: ancha ? 23 : 14, extra: true };
    }));

  if (todas.length) {
    var resp = Sheets.Spreadsheets.Values.batchGet(ID_PLANILLA, {
      ranges: todas.map(function (x) { return x.rango; }),
      valueRenderOption: 'FORMATTED_VALUE',
      dateTimeRenderOption: 'FORMATTED_STRING'
    });
    (resp.valueRanges || []).forEach(function (vr, i) {
      var d = todas[i];
      var filas = rellenar(vr.values || [], d.ancho);
      if (d.extra) extras[nombreReal[d.nombre] || d.nombre] = filas;
      else hojas[d.nombre] = filas;
    });
  }

  return {
    panelLleno: valores.length >= FILAS_PANEL,
    panelValores: valores,
    panelFormulas: formulas,
    hojas: hojas,
    extras: extras,
    respuestas: leerRespuestas(),
    generadoEn: new Date().toISOString()
  };
}

/**
 * En qué fila están los encabezados de verdad.
 *
 * "Lista de espera" arranca con un renglón de título que explica qué es la
 * pestaña. Tomando la fila 1 a ciegas, esa frase quedaba como nombre de columna
 * y no se leía ni una persona — y desde afuera parecía que no había nadie
 * esperando. Los encabezados son la primera fila con varias celdas cortas.
 */
function filaDeEncabezados(filas) {
  for (var i = 0; i < Math.min(filas.length, 10); i++) {
    var celdas = (filas[i] || []).map(function (c) { return String(c || '').trim(); })
      .filter(function (c) { return c; });
    if (celdas.length < 2) continue;                                  // un título suelto
    var todasCortas = celdas.every(function (c) { return c.length <= 40; });
    if (todasCortas) return i;
  }
  return -1;
}

/**
 * Convierte una hoja en objetos usando la fila 1 como nombres de columna.
 * Se busca por nombre y no por posición porque estas pestañas las arma Leo a
 * mano y el orden de las columnas puede cambiar sin aviso.
 */
function porEncabezado(filas) {
  if (!filas || filas.length < 2) return [];
  var inicio = filaDeEncabezados(filas);
  if (inicio === -1) return [];
  var claves = filas[inicio].map(function (c) { return String(c || '').trim().toLowerCase(); });
  var salida = [];
  for (var i = inicio + 1; i < filas.length; i++) {
    var o = { _fila: i + 1 }, vacia = true;
    for (var j = 0; j < claves.length; j++) {
      if (!claves[j]) continue;
      var v = String(filas[i][j] === undefined ? '' : filas[i][j]).trim();
      o[claves[j]] = v;
      if (v) vacia = false;
    }
    if (!vacia) salida.push(o);
  }
  return salida;
}

/**
 * Nombre de pestaña normalizado. Las pestañas las nombra Leo a mano: si un día
 * escribe "Lista de Espera" o "Gift cards", con comparación exacta la app las
 * ignora y esas dos vistas quedan vacías sin decir nada.
 */
function normalizarNombre(n) {
  return String(n || '').trim().toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/[áàä]/g, 'a').replace(/[éèë]/g, 'e').replace(/[íìï]/g, 'i')
    .replace(/[óòö]/g, 'o').replace(/[úùü]/g, 'u');
}

/** Busca una pestaña por nombre sin exigir mayúsculas ni acentos exactos. */
function buscarHoja(titulos, nombre) {
  var buscado = normalizarNombre(nombre);
  for (var i = 0; i < titulos.length; i++) {
    if (normalizarNombre(titulos[i]) === buscado) return titulos[i];
  }
  return null;
}

/**
 * Busca una columna probando varios nombres, y dice CUÁL usó.
 *
 * `usadas` son las columnas que ya se llevó otro campo: una columna alimenta un
 * campo y nada más. Sin eso, un encabezado como "mail de quien compró" lo
 * agarraba el campo del mail Y el de "quién regala", y la app mostraba el mail
 * en los dos lados.
 */
function campoConClave(obj, nombres, usadas) {
  usadas = usadas || {};
  var libre = function (k) { return !usadas[k] && obj[k]; };

  for (var i = 0; i < nombres.length; i++) {
    var k = nombres[i].toLowerCase();
    if (libre(k)) return { valor: obj[k], clave: k };
  }
  // Último intento: cualquier columna que CONTENGA el texto buscado, para
  // tolerar encabezados tipo "monto abonado". Solo con palabras de 4 letras o
  // más: con "de" o "id" engancha cualquier encabezado.
  var claves = Object.keys(obj);
  for (var n = 0; n < nombres.length; n++) {
    if (nombres[n].length < 4) continue;
    for (var c = 0; c < claves.length; c++) {
      if (claves[c].indexOf(nombres[n].toLowerCase()) !== -1 && libre(claves[c])) {
        return { valor: obj[claves[c]], clave: claves[c] };
      }
    }
  }
  return { valor: '', clave: null };
}

/**
 * Marca como ya tomadas las columnas de fecha. Se usa ANTES de buscar campos de
 * texto libre como "qué actividad quiere" o "quién la compró": un encabezado
 * como "Fecha del taller" o "Fecha de compra" engancha por la palabra suelta y
 * la app termina mostrando una fecha donde va un nombre.
 */
function apartarFechas(obj, tomadas) {
  Object.keys(obj).forEach(function (k) {
    if (k.indexOf('fecha') === 0 || k.indexOf('día') === 0 || k.indexOf('dia ') === 0) tomadas[k] = true;
  });
  return tomadas;
}

/** Las columnas que tiene una pestaña, para poder decirlo en una alerta. */
function columnasDe(filas) {
  if (!filas || !filas.length) return [];
  var i = filaDeEncabezados(filas);
  return (filas[i === -1 ? 0 : i] || []).map(function (c) { return String(c || '').trim(); })
    .filter(function (c) { return c; });
}

function leerRango(rango, render) {
  var r = Sheets.Spreadsheets.Values.get(ID_PLANILLA, rango, {
    valueRenderOption: render,
    dateTimeRenderOption: 'FORMATTED_STRING'
  });
  return rellenar(r.values || [], 6);
}

/**
 * La API omite las celdas vacías del final de cada fila, así que las filas
 * llegan con largos distintos. Acá se emparejan para que el resto del código
 * pueda contar con que la columna K siempre existe.
 */
function rellenar(filas, ancho) {
  return filas.map(function (f) {
    var salida = [];
    for (var i = 0; i < ancho; i++) {
      salida.push(f[i] === undefined || f[i] === null ? '' : String(f[i]));
    }
    return salida;
  });
}

/* ======================================================================
   3. PARSERS (funciones puras — se prueban sin Google)
   ====================================================================== */

/**
 * Saca el monto abonado de la columna H, que viene escrita a mano y es un
 * desastre. Casos reales de la planilla que tiene que resolver:
 *   "12200"                             -> 12200
 *   "$ 12200 pesos"                     -> 12200
 *   "12.200"  /  "$12.200"              -> 12200   (punto de miles, locale es_ES)
 *   "4800$"   /  "5200l"                -> 4800 / 5200
 *   "2.600"                             -> 2600
 *   "$433,33"                           -> 433.33  (coma decimal)
 *   "10400 (4 personas)"                -> 10400
 *   "3000 de 12200 (seña) — saldo $9.200" -> 3000   (el primero es lo abonado)
 *   "12,200"  /  "12 200"               -> 12200   (coma o espacio de miles)
 *   "5200 (2 x 2600)"                   -> 5200    (el total primero, el detalle después)
 *   "2 x 5200"                          -> null     (no dice el total: que se mire)
 *   "USD 100"  /  "U$S 150"             -> null     (no son pesos)
 *   "no tengo / ya esta pago"           -> null     (hay texto pero ningún número)
 *   ""                                  -> null
 * Devuelve null cuando no hay número, para poder distinguir "no pagó" de
 * "está mal cargado" en vez de asumir cero.
 *
 * Las formas de coma y espacio de miles, dólares y "N x M" no están hoy en la
 * planilla, pero la columna la escribe a mano quien se inscribe: con la coma
 * siempre decimal, "12,200" en el curso daba 12,2 y la app decía que a alguien
 * que pagó todo le faltaban $ 12.188.
 */
function parsearMonto(texto) {
  if (texto === null || texto === undefined) return null;
  if (typeof texto === 'number') return isFinite(texto) ? texto : null;

  var s = String(texto).trim();
  if (!s) return null;

  // Dólares: sumarlos como pesos da un cobrado falso. Mejor que se mire a mano.
  if (/u\$s|us\$|\busd\b|d[oó]lar/i.test(s)) return null;

  // Primero el número con espacio de miles ("12 200"), que sin esto se cortaba
  // en el espacio y daba 12. Si no hay, el de siempre.
  var m = s.match(/\d{1,3}(?: \d{3})+(?![\d.,])|\d[\d.,]*/);
  if (!m) return null;

  // "2 x 5200": el primer número es cuántos, no cuánto. "5200 (2 x 2600)" sí
  // sirve, porque ahí el primero es el total: solo se descarta si la x viene
  // pegada al primer número.
  if (/^[x×]\s*\d/i.test(s.slice(m.index + m[0].length).trim())) return null;

  var num = m[0].replace(/ /g, '').replace(/[.,]+$/, '');

  // "12,200": coma de miles. Tres cifras exactas después de cada coma y ningún
  // punto; "$433,33" y "1,5" siguen siendo decimales.
  if (/^\d{1,3}(,\d{3})+$/.test(num)) num = num.replace(/,/g, '');

  if (num.indexOf(',') !== -1) {
    // Hay coma: la coma es el decimal, el punto es separador de miles.
    num = num.replace(/\./g, '').replace(',', '.');
  } else if (num.indexOf('.') !== -1) {
    var partes = num.split('.');
    var ultima = partes[partes.length - 1];
    // "12.200" son miles; "433.33" es decimal.
    num = (ultima.length === 3) ? partes.join('') : partes.join('.');
  }

  var valor = parseFloat(num);
  return isFinite(valor) ? valor : null;
}

/**
 * ¿El pago de esta fila lo cubre otra persona? Pasa con acompañantes cargados
 * en su propia fila (ocupan cupo pero no tienen monto) y con gift cards.
 */
function estaCubiertoPorOtro(fila) {
  var texto = ((fila.comprobante || '') + ' ' + (fila.nombre || '') + ' ' + (fila.medioPago || '')).toLowerCase();
  // A propósito NO entra acá "ya está pago" a secas: eso es alguien afirmando que
  // pagó, no un pago rastreable. Va a "revisar" para que se mire, no se dé por bueno.
  // Sí entran los que apuntan a OTRO pago concreto que sí existe en la planilla.
  return /mismo pago|acompañante|acompanante|ya fue enviado por|gift card/.test(texto);
}

function esInvitado(fila) {
  var texto = (fila.comprobante || '') + ' ' + (fila.nombre || '') + ' ' + (fila.medioPago || '') + ' ' + (fila.montoTexto || '');
  return /invitad[oa]|cortes[ií]a|sin cargo/i.test(texto);
}

function usaPagoAFavor(fila) {
  var texto = (fila.comprobante || '') + ' ' + (fila.nombre || '') + ' ' + (fila.medioPago || '') + ' ' + (fila.montoTexto || '');
  return /\ba favor\b/i.test(texto);
}

/**
 * Identificador de pago para detectar el mismo comprobante repetido en varias
 * filas. Se queda con la tira de dígitos más larga del comprobante, que es lo
 * único estable: el resto es texto libre ("BBVA (mismo pago que Fulana)").
 */
function idDePago(comprobante) {
  if (!comprobante) return '';
  var digitos = String(comprobante).match(/\d{6,}/g);
  if (!digitos || !digitos.length) return '';
  // Sin número de comprobante no hay forma de saber si dos filas son el mismo
  // pago. Comparar el texto libre daba falsos positivos: muchas filas de Tikzet
  // dicen literalmente "Tikzet - Pago aprobado (2 entradas)" sin ser el mismo pago.
  return digitos.sort(function (a, b) { return b.length - a.length; })[0];
}

var MESES = {
  enero: 0, febrero: 1, marzo: 2, abril: 3, mayo: 4, junio: 5, julio: 6,
  agosto: 7, septiembre: 8, setiembre: 8, octubre: 9, noviembre: 10, diciembre: 11
};

/**
 * Saca la fecha de una edición para saber si ya pasó.
 * Los talleres la llevan en el nombre ("Taller de tapeo — 18/09/2026"); el
 * curso lleva solo el mes ("Curso de cocina — Octubre 2026"), y en ese caso se
 * toma el último día del mes, que es hasta cuándo sigue siendo actual.
 * Devuelve null si el nombre no dice ninguna fecha (ediciones viejas del curso
 * como "Curso de cocina — Martes 19-21h").
 */
function fechaDeEdicion(texto) {
  var s = String(texto || '');
  var dma = s.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (dma) {
    var dia = Number(dma[1]), mes = Number(dma[2]), anio = Number(dma[3]);
    var f = new Date(anio, mes - 1, dia);
    // Una fecha que no existe (31/02) la corre sola al mes siguiente y la app
    // diría que el taller es otro día, sin avisar. Mejor decir que no se entiende.
    if (f.getDate() !== dia || f.getMonth() !== mes - 1 || f.getFullYear() !== anio) return null;
    return f;
  }

  var mes = s.toLowerCase().match(/(enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|setiembre|octubre|noviembre|diciembre)\s+(\d{4})/);
  if (mes) return new Date(Number(mes[2]), MESES[mes[1]] + 1, 0);

  return null;
}

/**
 * El día en que se anotó alguien (columna J), como "16/09/2026", o null.
 *
 * La columna la llena el Tally con hora ("16/09/2026 10:00:00") o se escribe a
 * mano ("4/9/2026"); en las ventas de Tikzet dice "(ver Tikzet)". Al teléfono va
 * solo esto, ya entendido, y no el texto de la celda: leerlo allá con
 * new Date() toma el día como mes, y "4/09/2026" salía 9 de abril.
 *
 * Y a veces viene con el año primero ("2026-08-14 10:22:33"): en la pestaña de
 * agosto hay 17 filas así. Hasta el 23/9 se leía solo día/mes; esa gente no
 * decía "se anotó el", no entraba en "Se anotaron N en los últimos 7 días" y
 * se sumaba a los "sin fecha", que el aviso le achacaba a Tikzet.
 */
/**
 * «Vence en abril 2027» (o «abril / mayo 2027»: se toma el primero) → «01/04/2027».
 * Sin esto la cuota quedaba sin fecha y se contaba como ya vencida (18/12: una alumna
 * salía con «le toca pagar $ 9.600» por las cuotas de abril y mayo).
 */
function venceEnMes(obs) {
  var m = sinTildesBasico(String(obs || '')).match(
    /vence\S*\s+(?:en\s+)?(enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|setiembre|octubre|noviembre|diciembre)(?:\s*\/\s*[a-z]+)?\s+(?:de\s+)?(\d{4})/);
  if (!m) return null;
  var mes = m[1] === 'setiembre' ? 9 : NOMBRES_MES.indexOf(m[1]) + 1;
  return '01/' + (mes < 10 ? '0' : '') + mes + '/' + m[2];
}

function sinTildesBasico(t) {
  return t.toLowerCase().replace(/[áàä]/g, 'a').replace(/[éèë]/g, 'e').replace(/[íìï]/g, 'i').replace(/[óòö]/g, 'o').replace(/[úùü]/g, 'u');
}

function fechaDeInscripcion(texto) {
  var t = String(texto || '').trim();
  var m = t.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  var alReves = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (alReves) m = [alReves[0], alReves[3], alReves[2], alReves[1]];
  if (!m) return null;
  var dia = Number(m[1]), mes = Number(m[2]), anio = Number(m[3]);
  var f = new Date(anio, mes - 1, dia);
  if (f.getDate() !== dia || f.getMonth() !== mes - 1) return null;
  var dd = function (n) { return (n < 10 ? '0' : '') + n; };
  return dd(dia) + '/' + dd(mes) + '/' + anio;
}

/**
 * Cuándo EMPIEZA una edición, que no es lo mismo que hasta cuándo sigue
 * vigente. En el taller es el mismo día. En el curso, que lleva solo el mes, es
 * el 1.º: usando el último día del mes, la tarjeta del curso de octubre decía
 * "en 38 días" el 23/9 y quedaba abajo de los talleres del 2 y del 16/10.
 */
function inicioDeEdicion(texto) {
  var fin = fechaDeEdicion(texto);
  if (!fin) return null;
  if (/\d{1,2}\/\d{1,2}\/\d{4}/.test(String(texto || ''))) return { fecha: fin, esMes: false };
  return { fecha: new Date(fin.getFullYear(), fin.getMonth(), 1), esMes: true };
}

/** Vigente = todavía no pasó, o está marcada Abierto en el Panel. */
function estaVigente(texto, abierta, hoy) {
  var f = fechaDeEdicion(texto);
  if (f === null) return !!abierta;
  var corte = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate());
  return f >= corte || !!abierta;
}

/**
 * COUNTIF de Sheets: ignora mayúsculas y acepta * como comodín.
 * Se replica acá para poder ligar cada persona a su edición igual que el Panel.
 */
function coincideCriterio(valor, criterio) {
  var v = String(valor === null || valor === undefined ? '' : valor).trim().toLowerCase();
  var c = String(criterio === null || criterio === undefined ? '' : criterio).trim().toLowerCase();
  if (c.indexOf('*') === -1) return v === c;
  var regex = '^' + c.split('*').map(function (parte) {
    return parte.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }).join('.*') + '$';
  return new RegExp(regex).test(v);
}

/**
 * Lee la fórmula de la columna "Anotados" del Panel para saber QUÉ filas
 * pertenecen a esa edición. La fórmula es la única fuente de verdad del mapeo
 * grupo -> horario (que "Jueves 10-12h" es el grupo "Mañana*" solo lo dice la
 * fórmula, no hay ninguna columna que lo diga).
 *
 *   =COUNTIF('Inscriptos Agosto 2026'!K:K;B2)
 *   =COUNTIFS('Inscriptos Octubre 2026'!K:K;"Curso de cocina — Octubre 2026";
 *             'Inscriptos Octubre 2026'!E:E;"Mañana*")
 *
 * Devuelve { regla } si la entendió, o { motivo } explicando por qué no.
 * El motivo se muestra en la alerta: si un día una fórmula queda rara, lo que
 * hace falta es saber QUÉ tiene de raro, no que la app diga "no se pudo leer".
 */
function analizarFormula(formula, edicion, filaPanel) {
  var f = String(formula || '').trim();
  if (!f) return { motivo: 'la celda Anotados no tiene fórmula: el número está escrito a mano.' };

  var cuantos = (f.match(/COUNTIFS?\s*\(/gi) || []).length;
  if (!cuantos) return { motivo: 'la fórmula no usa COUNTIF ni COUNTIFS.' };
  if (cuantos > 1) {
    return { motivo: 'la fórmula suma más de un COUNTIF. La app sabe leer uno solo, ' +
                     'así que no puede saber qué filas son de esta edición.' };
  }

  var args = argumentosDeFuncion(f, 'COUNTIFS') || argumentosDeFuncion(f, 'COUNTIF');
  if (!args) return { motivo: 'la fórmula tiene los paréntesis sin cerrar.' };
  if (args.length % 2 !== 0) return { motivo: 'la fórmula tiene un rango sin su criterio.' };

  var regla = { hoja: '', criterioK: null, criterioE: null, origen: 'formula' };
  for (var i = 0; i < args.length; i += 2) {
    var rango = parsearRango(args[i]);
    if (!rango) return { motivo: 'no se entiende el rango ' + args[i].trim() + '.' };
    if (regla.hoja && normalizarNombre(regla.hoja) !== normalizarNombre(rango.hoja)) {
      return { motivo: 'la fórmula cuenta en dos pestañas a la vez (' + regla.hoja + ' y ' + rango.hoja + ').' };
    }
    regla.hoja = rango.hoja;

    if (rango.columna !== 'K' && rango.columna !== 'E') {
      return { motivo: 'la fórmula mira la columna ' + rango.columna + '. La app espera K (Edición) y, en el curso, E (horario).' };
    }

    var crit = parsearCriterio(args[i + 1], edicion, filaPanel);
    if (crit.motivo) return { motivo: crit.motivo };
    if (rango.columna === 'K') regla.criterioK = crit.valor;
    else regla.criterioE = crit.valor;
  }

  if (regla.criterioK === null) {
    return { motivo: 'la fórmula no cuenta por la columna K (Edición), que es la que dice a qué edición va cada anotado.' };
  }
  return { regla: regla };
}

/**
 * Saca los argumentos de COUNTIF(...) respetando comillas y paréntesis
 * anidados, así una fórmula envuelta en IFERROR o con ";" adentro de un texto
 * no la confunde.
 */
function argumentosDeFuncion(formula, nombre) {
  var f = String(formula);
  var re = new RegExp(nombre + '\\s*\\(', 'i');
  var m = re.exec(f);
  if (!m) return null;

  var nivel = 1, comilla = null, actual = '', args = [];
  for (var i = m.index + m[0].length; i < f.length; i++) {
    var c = f.charAt(i);
    if (comilla) {
      if (c === comilla && f.charAt(i + 1) === comilla) { actual += c + c; i++; continue; }
      if (c === comilla) comilla = null;
      actual += c;
      continue;
    }
    if (c === '"' || c === "'") { comilla = c; actual += c; continue; }
    if (c === '(') { nivel++; actual += c; continue; }
    if (c === ')') {
      nivel--;
      if (nivel === 0) { args.push(actual); return args; }
      actual += c;
      continue;
    }
    if ((c === ';' || c === ',') && nivel === 1) { args.push(actual); actual = ''; continue; }
    actual += c;
  }
  return null;
}

/**
 * 'Inscriptos Agosto 2026'!K:K  ->  { hoja: 'Inscriptos Agosto 2026', columna: 'K' }
 * Acepta la pestaña sin comillas (cuando el nombre es una sola palabra), los
 * $ de las referencias absolutas y los rangos acotados tipo K2:K500.
 */
function parsearRango(texto) {
  var s = String(texto || '').trim();
  var m = s.match(/^(?:'((?:[^']|'')+)'|([^'!]+))!\s*\$?([A-Za-z]{1,2})\$?\d*\s*:\s*\$?([A-Za-z]{1,2})\$?\d*$/);
  if (!m) return null;
  var hoja = (m[1] !== undefined ? m[1].replace(/''/g, "'") : m[2]).trim();
  if (!hoja) return null;
  var c1 = m[3].toUpperCase(), c2 = m[4].toUpperCase();
  if (c1 !== c2) return null;   // rango de varias columnas: no se sabe qué mira
  return { hoja: hoja, columna: c1 };
}

/**
 * Todas las pestañas que nombra una fórmula, con comillas o sin ellas. Se usa
 * para saber qué hay que leer: tiene que aceptar exactamente lo mismo que
 * parsearRango, o la app arma una regla que apunta a una pestaña que no leyó.
 */
function hojasDeFormula(formula) {
  var re = /(?:'((?:[^']|'')+)'|([A-Za-z0-9_\u00C0-\u024F][A-Za-z0-9_\u00C0-\u024F ]*))!\s*\$?[A-Za-z]{1,2}/g;
  var salida = [], m;
  while ((m = re.exec(String(formula || ''))) !== null) {
    var h = (m[1] !== undefined ? m[1].replace(/''/g, "'") : m[2]).trim();
    if (h && salida.indexOf(h) === -1) salida.push(h);
  }
  return salida;
}

/**
 * El criterio puede ser un texto ("Mañana*") o la celda de la columna B de la
 * misma fila del Panel, que es la Edición. Si apunta a OTRA fila, es un
 * copiar-pegar mal hecho: esa fórmula está contando la edición de al lado.
 */
function parsearCriterio(texto, edicion, filaPanel) {
  var s = String(texto || '').trim();

  var literal = s.match(/^"([\s\S]*)"$/);
  if (literal) return { valor: literal[1].replace(/""/g, '"') };

  var ref = s.match(/^\$?([A-Za-z]{1,2})\$?(\d+)$/);
  if (ref) {
    var col = ref[1].toUpperCase(), fila = Number(ref[2]);
    if (col !== 'B') {
      return { motivo: 'el criterio apunta a la celda ' + s + '. La app espera la columna B, que es donde está la Edición.' };
    }
    if (filaPanel && fila !== filaPanel) {
      return { motivo: 'la fórmula cuenta lo que dice B' + fila + ', pero esta es la fila ' + filaPanel +
                       '. Quedó apuntando a otra edición (copiar y pegar mal hecho).' };
    }
    return { valor: edicion };
  }

  return { motivo: 'no se entiende el criterio ' + s + '.' };
}


/* ======================================================================
   4. ARMADO DEL ESTADO (función pura: datos crudos -> lo que ve la app)
   ====================================================================== */

function construirEstado(crudo, ahora) {
  var hoy = ahora || new Date();
  var filas = aplanarInscriptos(crudo.hojas);
  filas.panelLleno = !!crudo.panelLleno;
  filas.panelColumnas = revisarColumnasDelPanel(crudo.panelValores);
  var ediciones = leerEdicionesDelPanel(crudo.panelValores, crudo.panelFormulas, hoy);

  // leerPlanilla lee TODA pestaña que exista y que nombre una fórmula. Si la
  // pestaña de la regla no está entre las leídas, es que no existe: la fórmula
  // tiene el nombre mal escrito ("Novienbre") y la edición queda con 0 personas.
  var leidas = {};
  Object.keys(crudo.hojas || {}).forEach(function (n) { leidas[normalizarNombre(n)] = true; });

  // Cada fila entra en UNA sola edición. Si dos filas del Panel comparten la misma
  // regla (un copiar-pegar mal hecho), la segunda no se vuelve a quedar con la misma
  // persona: eso inflaría los anotados y el recaudado sin que se note.
  var usadas = {};
  var duplicadas = [];
  var cuotas = leerCuotas((crudo.extras || {})[HOJA_CUOTAS]);
  ediciones.forEach(function (ed) {
    if (ed.regla && !leidas[normalizarNombre(ed.regla.hoja)]) ed.pestanaInexistente = true;
    ed.personas = filas.filter(function (f) {
      if (!ed.regla) return false;
      // Normalizado: en Sheets los nombres de pestaña no distinguen mayúsculas, así
      // que la fórmula puede decir "inscriptos diciembre" y la pestaña llamarse
      // "Inscriptos Diciembre". Comparando literal, la edición quedaba sin gente.
      if (normalizarNombre(f.hoja) !== normalizarNombre(ed.regla.hoja)) return false;
      if (!coincideCriterio(f.edicion, ed.regla.criterioK)) return false;
      if (ed.regla.criterioE && !coincideCriterio(f.horario, ed.regla.criterioE)) return false;
      if (usadas[f.clave]) {
        duplicadas.push({ fila: f, edicion: ed.edicion, ya: usadas[f.clave] });
        return false;
      }
      return true;
    }).map(function (f) { usadas[f.clave] = ed.edicion; return evaluarPago(f, ed); });

    // La celda Anotados da error: se muestran las filas que hay, que es un número
    // real, en vez del 0 que no dice nadie. Nunca null: la página lo imprime tal cual.
    if (ed.anotadosIlegible) {
      ed.anotados = ed.personas.length;
      ed.quedan = ed.cupo === null ? null : ed.cupo - ed.anotados;
      ed.ocupacion = ed.cupo > 0 ? Math.min(ed.anotados / ed.cupo, 1) : 0;
    }

    aplicarCuotas(ed, cuotas);
    separarLoQueNoVencio(ed, hoy);
    calcularPlata(ed);
  });

  var vigentes = ediciones.filter(function (e) { return e.vigente; });
  // Lo que falta cobrar incluye el curso que ya empezó y sigue pagándose en
  // cuotas, aunque ya no sea "vigente" (cerró la inscripción y el nombre no dice
  // fecha). Lo cobrado, no: esa tarjeta habla de lo que viene.
  var cobrando = ediciones.filter(function (e) { return e.vigente || e.cobrando; });
  marcarRepetidores(ediciones);
  var espera = leerEspera((crudo.extras || {})[HOJA_ESPERA], ediciones);
  marcarQuienYaSeAnoto(espera, ediciones);
  var gift = leerGiftCards((crudo.extras || {})[HOJA_GIFT]);
  var sinMes = leerSinMes((crudo.extras || {})[HOJA_SIN_MES]);
  var visitas = leerVisitas((crudo.extras || {})[HOJA_VISITAS]);
  var recordatorios = leerRecordatorios((crudo.extras || {})[HOJA_RECORDATORIOS], crudo.respuestas);
  var eventos = leerEventos((crudo.extras || {})[HOJA_EVENTOS], hoy);
  var alertas = detectarAlertas(ediciones, filas, usadas, hoy, duplicadas, espera, gift, cuotas, sinMes, visitas, recordatorios, eventos);
  var hoyEnElEstudio = armarHoyEnElEstudio(visitas, recordatorios, filas, hoy);
  var tareasDeLaPlanilla = recordatoriosParaTareas(recordatorios, filas);

  return {
    forma: FORMA_ESTADO,
    generadoEn: crudo.generadoEn,
    hoy: hoy.toISOString(),
    ediciones: ediciones,
    alertas: alertas,
    espera: espera,
    giftCards: gift,
    movimientos: movimientosDePlata(filas, ediciones, cuotas, gift, eventos, hoy),
    tapeo: lugaresDeTapeo(ediciones, filas, gift, hoy),
    eventos: eventos,
    hoyEnElEstudio: hoyEnElEstudio,
    recordatorios: tareasDeLaPlanilla,
    fueraDeCupo: listarFueraDeCupo(filas, usadas, hoy),
    tikzet: resumirTikzet(ediciones),
    resumen: {
      vigentes: vigentes.length,
      abiertas: vigentes.filter(function (e) { return e.abierta; }).length,
      anotados: sumar(vigentes, 'anotados'),
      cupo: sumar(vigentes, 'cupo'),
      libres: sumar(vigentes, 'quedan'),
      recaudado: sumar(vigentes, 'recaudado'),
      saldo: sumar(cobrando, 'saldo'),
      porVencer: sumar(cobrando, 'porVencer'),
      pendientes: cobrando.reduce(function (a, e) { return a + e.pendientes.length; }, 0),
      enEspera: espera.length,
      // Cobradas y sin usar: las pendientes de pago NO entran acá.
      giftSinUsar: gift.filter(function (g) { return !g.usada && !g.pendiente && !g.anulada; }).length,
      giftPendientes: gift.filter(function (g) { return g.pendiente; }).length,
      // Va en el resumen y no colgado del array: las propiedades de un array no
      // sobreviven a JSON.stringify y nunca llegarían al navegador.
      giftSinMonto: !!gift.faltaElMonto,
      esperaIlegible: !!espera.noSeSupoLeer,
      alertasAltas: alertas.filter(function (a) { return a.nivel === 'alta'; }).length,
      alertasTotal: alertas.length
    }
  };
}

/**
 * Lo que sale hacia el teléfono: el estado sin los datos que la pantalla no usa.
 *
 * Todo lo que manda doGet queda guardado entero, en texto plano, en el
 * almacenamiento del navegador del celular (para abrir la app sin señal). Hasta
 * el 23/9 viajaba el comprobante de cada pago, que es texto libre: en casi la
 * mitad había números de operación o de cuenta, y en varios el nombre de otra
 * persona ("mismo pago que…"). También el mail de las gift cards y de quién las
 * usó, y el monto de la gente que no ocupa cupo. La página no mostraba nada de
 * eso.
 *
 * El recorte va acá, a la salida, y no en evaluarPago: construirEstado todavía
 * necesita el comprobante para encontrar pagos compartidos y "verificado" para
 * sus alertas. Se trabaja sobre una copia para no tocar el estado del servidor.
 * hoja y fila se quedan: son la clave con la que la página encuentra a alguien.
 */
var NO_VAN_AL_TELEFONO = {
  persona:     ['comprobante', 'idPago', 'verificado', 'esTikzet', 'aFavor', 'fecha', 'montoTexto', 'primerPago',
                'planCuotas', 'aclaracion', 'aclaracionSuelta', 'cuotasHechas',
                // Ya viaja armada en su alerta; la página no la lee de la persona.
                'restriccion'],
  giftCard:    ['email', 'usadaPor'],
  fueraDeCupo: ['email', 'montoTexto', 'monto'],
  // El historial de contactos de cada grupo: la página no lo muestra y era casi
  // un tercio de lo que bajaba el teléfono en cada carga (medido 8/12: 116 KB).
  evento:      ['ultimoContacto']
};

function paraElTelefono(estado) {
  var copia = JSON.parse(JSON.stringify(estado));
  var sacar = function (lista, campos) {
    (lista || []).forEach(function (x) {
      campos.forEach(function (c) { delete x[c]; });
    });
  };
  (copia.ediciones || []).forEach(function (ed) {
    // Número de la transferencia y a nombre de quiénes: sirve para la alerta de
    // comprobante repetido, que ya va armada. La página no lo usa, y quedaba
    // guardado en el teléfono (hasta el 29/9).
    delete ed.pagosCompartidos;
    sacar(ed.personas, NO_VAN_AL_TELEFONO.persona);
    sacar(ed.pendientes, NO_VAN_AL_TELEFONO.persona);
    // El medio de pago se escribe a mano y a veces trae el número de cuenta (26/12).
    (ed.personas || []).concat(ed.pendientes || []).forEach(function (p) {
      if (p.medioPago) p.medioPago = taparNumeros(p.medioPago);
    });
  });
  sacar(copia.giftCards, NO_VAN_AL_TELEFONO.giftCard);
  sacar(copia.fueraDeCupo, NO_VAN_AL_TELEFONO.fueraDeCupo);
  // En los anulados la columna K es una nota a mano, y trae celulares y números de
  // comprobante («celular 09…», «Mercado Pago 18…»): visto el 5/10 en la portada.
  (copia.fueraDeCupo || []).forEach(function (f) { f.edicion = taparNumeros(f.edicion); });
  // En «Eventos y empresas» el texto es libre: el 14/10 la columna Contacto de un
  // grupo traía un celular. Se tapan números largos y mails en todo lo que se
  // escribe a mano (el link del chat se revisa aparte y lleva el mail del negocio).
  (copia.eventos || []).forEach(function (e) {
    ['grupo', 'contacto', 'canal', 'tipo', 'formato', 'personas', 'ultimoContacto', 'proximoPaso', 'estadoTexto'].forEach(function (k) {
      if (e[k]) e[k] = taparMails(taparNumeros(e[k]));
    });
  });
  sacar(copia.eventos, NO_VAN_AL_TELEFONO.evento);
  // «Hoy en el estudio» sale de textos escritos a mano (nombre, edición, el Qué
  // del recordatorio): se tapan mails y números largos, igual que en Eventos.
  var tapar = function (t) { return taparMails(taparNumeros(t)); };
  var hoyEstudio = copia.hoyEnElEstudio || { visitas: [], recordatoriosHoy: [] };
  hoyEstudio.visitas = (hoyEstudio.visitas || []).map(function (v) {
    return { nombre: tapar(v.nombre), hora: tapar(v.hora), edicion: tapar(v.edicion) };
  });
  hoyEstudio.recordatoriosHoy = (hoyEstudio.recordatoriosHoy || []).map(function (r) {
    return { que: tapar(r.que), hora: tapar(r.hora) };
  });
  copia.hoyEnElEstudio = hoyEstudio;
  // El detalle de una alerta copia notas escritas a mano: el 24/12 la de una visita
  // traía el mail y todo el historial de la charla. Los números largos se tapan solo
  // en las notas (visitas): en las demás hay cuentas de plata que quedarían rotas.
  (copia.alertas || []).forEach(function (a) {
    a.texto = taparMails(a.texto);
    a.detalle = taparMails(a.detalle);
    if (a.tipo === 'pago_en_persona') a.detalle = taparNumeros(a.detalle);
  });
  // Los recordatorios de la pantalla Tareas también son texto escrito a mano. La
  // fila y la clave NO se tapan: son con lo que el servidor reconoce cuál es.
  copia.recordatorios = (copia.recordatorios || []).map(function (r) {
    return { fila: r.fila, que: tapar(r.que), dia: r.dia, hora: tapar(r.hora), clave: r.clave };
  });
  return copia;
}

/**
 * De las notas de una visita, solo la última: se van agregando adelante, separadas
 * por « — » y la fecha («10/12 20:14 … — 1/12 …»). El historial queda en la planilla.
 */
function ultimaNota(notas) {
  return String(notas || '').split(/\s+[—–]\s+(?=(?:Mail:|\d{1,2}\/\d{1,2}))/)[0].trim();
}

/** Tapa los mails escritos en un texto. */
function taparMails(texto) {
  return String(texto == null ? '' : texto).replace(/[^\s@<>()"',;:]+@[^\s@<>()"',;:]+\.[^\s@<>()"',;:]+/g, '…');
}

/** Tapa los números largos (6 cifras o más, con puntos o guiones): celulares, cédulas, comprobantes. */
function taparNumeros(texto) {
  return String(texto == null ? '' : texto).replace(/\d(?:[\d.\- ]*\d){5,}/g, '…');
}

/**
 * Lo que pasa HOY en el estudio, para la agenda de la pantalla «Hoy»: las
 * visitas que vienen a pagar y los recordatorios con fecha de hoy, los dos
 * todavía pendientes, ordenados por hora. Sale de las mismas pestañas que ya
 * leen las alertas, pero con el día exacto: las alertas mezclan hoy, mañana y
 * lo atrasado, y la agenda solo quiere hoy.
 *
 * Un recordatorio de «aprobar en Tikzet» ya aprobado no se lista, igual que en
 * las alertas: aparecería hoy en la agenda un pendiente que ya está resuelto.
 */
function armarHoyEnElEstudio(visitas, recordatorios, filas, hoy) {
  var esHoy = function (f) {
    return !!f && f.getFullYear() === hoy.getFullYear() && f.getMonth() === hoy.getMonth() &&
           f.getDate() === hoy.getDate();
  };
  var porHora = function (a, b) {
    var x = minutosDeHora(a.hora), y = minutosDeHora(b.hora);
    if (x === null && y === null) return a.orden - b.orden;
    if (x === null) return 1;
    if (y === null) return -1;
    return x === y ? a.orden - b.orden : x - y;
  };
  var vs = (visitas || []).filter(function (v) { return v.estado === 'pendiente' && esHoy(v.fecha); })
    .map(function (v, i) { return { nombre: v.nombre, hora: v.hora, edicion: v.edicion, orden: i }; })
    .sort(porHora)
    .map(function (v) { return { nombre: v.nombre, hora: v.hora, edicion: v.edicion }; });
  var rs = (recordatorios || []).filter(function (r) {
    return r.estado === 'pendiente' && esHoy(r.fecha) && !tikzetYaAprobado(r, filas);
  }).map(function (r, i) { return { que: r.que, hora: r.hora, orden: i }; })
    .sort(porHora)
    .map(function (r) { return { que: r.que, hora: r.hora }; });
  return { visitas: vs, recordatoriosHoy: rs };
}

/**
 * Minutos desde la medianoche de una hora escrita a mano («19:00», «9.30 h»,
 * «19h»), o null si no es una hora (una franja como «después de las 9»), para
 * ordenar: lo que no se puede ordenar va al final, no se pierde.
 */
function minutosDeHora(texto) {
  var m = String(texto || '').trim().match(/^(\d{1,2})(?:[:.h](\d{2}))?\s*(?:h|hs)?$/i);
  if (!m || Number(m[1]) > 23 || (m[2] && Number(m[2]) > 59)) return null;
  return Number(m[1]) * 60 + Number(m[2] || 0);
}

/**
 * Los eventos de hoy del calendario de Leo, listos para el teléfono. Si el
 * calendario no se puede leer (falta el permiso, que se pide una sola vez al
 * volver a desplegar), devuelve la lista vacía y el aviso: la app sigue
 * funcionando con todo lo demás en vez de caerse por esto.
 */
function leerAgendaHoy_(hoy) {
  try {
    var zona = Session.getScriptTimeZone();
    var cruda = CalendarApp.getDefaultCalendar().getEventsForDay(hoy).map(function (ev) {
      var todoElDia = ev.isAllDayEvent();
      return {
        titulo: ev.getTitle(),
        todoElDia: todoElDia,
        hora: todoElDia ? '' : Utilities.formatDate(ev.getStartTime(), zona, 'HH:mm'),
        horaFin: todoElDia ? '' : Utilities.formatDate(ev.getEndTime(), zona, 'HH:mm')
      };
    });
    return { eventos: armarAgenda(cruda) };
  } catch (err) {
    return { eventos: [], error: 'No pude leer el calendario.' };
  }
}

/**
 * Para correr UNA vez desde el editor (Ejecutar → autorizarCalendario): hace
 * que Google pida el permiso de leer el calendario. Las funciones que terminan
 * en "_" no aparecen en el menú del editor, por eso va aparte. Solo lee el
 * nombre del calendario; no cambia nada.
 */
function autorizarCalendario() {
  Logger.log('Calendario autorizado: ' + CalendarApp.getDefaultCalendar().getName());
}

/**
 * Parte pura de la agenda (se prueba sin Google): recibe objetos simples
 * {titulo, todoElDia, hora, horaFin}, descarta los de título vacío, los ordena
 * (primero los de todo el día, después por hora) y tapa mails y números largos
 * de los títulos, porque lo que sale de acá queda guardado en el teléfono.
 */
function armarAgenda(lista) {
  return (lista || []).map(function (e, i) {
    return { titulo: String(e && e.titulo != null ? e.titulo : '').trim(), todoElDia: !!(e && e.todoElDia),
             hora: String((e && e.hora) || ''), horaFin: String((e && e.horaFin) || ''), orden: i };
  }).filter(function (e) {
    return e.titulo !== '';
  }).sort(function (a, b) {
    if (a.todoElDia !== b.todoElDia) return a.todoElDia ? -1 : 1;
    if (a.hora !== b.hora) return a.hora === '' ? 1 : b.hora === '' ? -1 : (a.hora < b.hora ? -1 : 1);
    return a.orden - b.orden;
  }).map(function (e) {
    return { titulo: taparMails(taparNumeros(e.titulo)), todoElDia: e.todoElDia,
             hora: e.todoElDia ? '' : e.hora, horaFin: e.todoElDia ? '' : e.horaFin };
  });
}

/* ======================================================================
   TAREAS: recordatorios de la planilla (con ✓) y To Do de Microsoft
   ====================================================================== */

/**
 * Los recordatorios que siguen en juego para la pantalla Tareas: pendientes, sin
 * que Leo los haya respondido (esos ya los hace Claude), y sin el «aprobar en
 * Tikzet» que ya se aprobó. Son los mismos filtros de las alertas, así Tareas y
 * Alertas no se contradicen. Solo lo que la pantalla usa: fila y clave son con lo
 * que el servidor reconoce cuál marcar.
 */
function recordatoriosParaTareas(recordatorios, filas) {
  return (recordatorios || []).filter(function (r) {
    return r.estado === 'pendiente' && !r.respuesta && !tikzetYaAprobado(r, filas);
  }).map(function (r) {
    return { fila: r.fila, que: r.que, dia: r.dia || '', hora: r.hora, clave: r.clave };
  });
}

var COLUMNA_ESTADO_RECORDATORIO = 'E';
var VALORES_ESTADO_RECORDATORIO = ['Hecho', 'Pendiente'];
var ERROR_RECORDATORIO_CAMBIO = 'Ese recordatorio cambió en la planilla; tocá Actualizar';

/** Una fila de datos de la planilla: entero de 2 en adelante (la 1 es el encabezado). */
function esFilaDeDatos_(fila) {
  return typeof fila === 'number' && isFinite(fila) && Math.floor(fila) === fila && fila >= 2;
}

/**
 * LA ÚNICA ESCRITURA EN LA PLANILLA de toda la app. Cambia una sola celda: el
 * Estado (columna E) de una fila de la pestaña Recordatorios, a «Hecho» o a
 * «Pendiente» (Deshacer). Valida todo ella misma, sin confiar en quien la llama:
 * un error de código más arriba no puede escribir en otra pestaña, otra columna,
 * la fila del encabezado ni otro valor. USER_ENTERED para que la celda quede
 * como si Leo la hubiera escrito (con RAW pisaba el formato de la lista
 * desplegable). El permiso `spreadsheets` es todo o nada para Google; este es el
 * cerrojo chico que lo compensa, y probar-codigo.js controla que no haya otra
 * escritura en el archivo.
 */
function escribirEstadoRecordatorio_(hoja, columna, fila, valor) {
  if (normalizarNombre(hoja) !== normalizarNombre(HOJA_RECORDATORIOS)) {
    throw new Error('La app solo escribe en la pestaña ' + HOJA_RECORDATORIOS + '.');
  }
  if (columna !== COLUMNA_ESTADO_RECORDATORIO) {
    throw new Error('La app solo escribe en la columna ' + COLUMNA_ESTADO_RECORDATORIO + ' (Estado).');
  }
  if (!esFilaDeDatos_(fila)) throw new Error('La app no escribe en esa fila.');
  if (VALORES_ESTADO_RECORDATORIO.indexOf(valor) === -1) {
    throw new Error('La app solo escribe Hecho o Pendiente.');
  }
  Sheets.Spreadsheets.Values.update({ values: [[valor]] }, ID_PLANILLA,
    "'" + HOJA_RECORDATORIOS + "'!" + COLUMNA_ESTADO_RECORDATORIO + fila,
    { valueInputOption: 'USER_ENTERED' });
}

/**
 * Parte pura de «Hecho» y «Deshacer»: con la fila tal como está AHORA en la
 * planilla (A a E) decide qué escribir, o corta. Corta si el Qué de esa fila ya no
 * es el recordatorio que Leo tocó (alguien reordenó o borró filas: sin esto se
 * marcaba OTRA tarea), y si alguien lo pasó a Cancelado o Delegado, para no pisar
 * esa decisión. Hecho sobre Hecho y Pendiente sobre Pendiente no son un error.
 */
function valorNuevoDeRecordatorio(accion, fila, clave) {
  var f = fila || [];
  if (typeof clave !== 'string' || !clave || normalizarNombre(f[0]) !== clave) throw new Error(ERROR_RECORDATORIO_CAMBIO);
  var e = normalizarNombre(f[4]);
  var actual = /^hech/.test(e) ? 'hecho' : /^cancel|^anul/.test(e) ? 'cancelado' : /^deleg/.test(e) ? 'delegado' : 'pendiente';
  if (actual === 'cancelado' || actual === 'delegado') throw new Error(ERROR_RECORDATORIO_CAMBIO);
  if (accion === 'hecho') return 'Hecho';
  if (accion === 'reabrir') return 'Pendiente';
  throw new Error('La app pidió algo que el servidor no hace.');
}

/** Relee la fila, comprueba que sigue siendo ese recordatorio y recién ahí escribe. */
function cambiarRecordatorio_(accion, fila, clave) {
  if (!esFilaDeDatos_(fila)) throw new Error(ERROR_RECORDATORIO_CAMBIO);
  var r = Sheets.Spreadsheets.Values.get(ID_PLANILLA,
    "'" + HOJA_RECORDATORIOS + "'!A" + fila + ':E' + fila, { valueRenderOption: 'FORMATTED_VALUE' });
  var valor = valorNuevoDeRecordatorio(accion, (r.values || [])[0], clave);
  escribirEstadoRecordatorio_(HOJA_RECORDATORIOS, COLUMNA_ESTADO_RECORDATORIO, fila, valor);
  return valor;
}

/**
 * Para correr UNA vez desde el editor (Ejecutar → autorizarEscritura): hace que
 * Google pida el permiso nuevo sobre la planilla (ya no es solo lectura). Solo
 * lee el título de la planilla; no cambia nada.
 */
function autorizarEscritura() {
  Logger.log('Planilla autorizada: ' + Sheets.Spreadsheets.get(ID_PLANILLA, { fields: 'properties.title' }).properties.title);
}

/* ---------- Microsoft To Do (lista «Clorofila») ---------- */

// Cliente público de Microsoft para Graph («Microsoft Graph Command Line Tools»),
// el mismo que usa la herramienta local de la secretaria. La sesión de este
// servidor es PROPIA: su refresh_token vive en las propiedades del script y no se
// comparte con la de la compu.
var MS_CLIENT_ID = '14d82eec-204b-4c2f-b7e8-296a70dab67e';
var MS_AUTORIDAD = 'https://login.microsoftonline.com/common/oauth2/v2.0';
var MS_ALCANCE = 'Tasks.ReadWrite offline_access';
var MS_GRAPH = 'https://graph.microsoft.com/v1.0';
var MS_PAGINAS_MAXIMAS = 5;
var NOMBRE_LISTA_TODO = 'clorofila';
var PROP_TODO_REFRESH = 'TODO_REFRESH_TOKEN';
var PROP_TODO_CODIGO = 'TODO_DEVICE_CODE';
var CACHE_TODO_ACCESO = 'todo_acceso';
var ERROR_TODO_LEER = 'No pude leer el To Do.';
// Los ids de Graph son texto en base64 con - y _ (a veces =). Sirve para no
// armar una dirección con lo que mande cualquiera que tenga el PIN.
var ID_TAREA_TODO = /^[A-Za-z0-9_\-=]{8,400}$/;

/** El único lugar que habla con Microsoft: todo pedido sale por acá. */
function pedirAMicrosoft_(url, opciones) {
  var o = opciones || {};
  o.muteHttpExceptions = true;
  var resp = UrlFetchApp.fetch(url, o);
  var cuerpo = {};
  try { cuerpo = JSON.parse(resp.getContentText() || '{}'); } catch (x) {}
  return { codigo: resp.getResponseCode(), cuerpo: cuerpo };
}

/**
 * PASO 1 para conectar el To Do (se corre UNA vez desde el editor, y otra vez si
 * Microsoft cierra la sesión): pide un código de dispositivo. Lo escribe en el
 * registro de ejecución; Leo lo tipea en microsoft.com/devicelogin con su cuenta.
 */
function conectarToDo() {
  var r = pedirAMicrosoft_(MS_AUTORIDAD + '/devicecode', {
    method: 'post', payload: { client_id: MS_CLIENT_ID, scope: MS_ALCANCE } });
  if (!r.cuerpo.user_code || !r.cuerpo.device_code) {
    throw new Error('Microsoft no dio el código: ' + (r.cuerpo.error_description || r.codigo));
  }
  PropertiesService.getScriptProperties().setProperty(PROP_TODO_CODIGO, r.cuerpo.device_code);
  Logger.log('CÓDIGO: ' + r.cuerpo.user_code);
  Logger.log('Entrá a https://microsoft.com/devicelogin, escribí ese código e iniciá sesión con la cuenta del To Do.');
  Logger.log('Después volvé acá y ejecutá terminarToDo(). El código dura unos 15 minutos.');
}

/** PASO 2: canjea el código ya escrito por la sesión y guarda el refresh_token. */
function terminarToDo() {
  var props = PropertiesService.getScriptProperties();
  var codigo = props.getProperty(PROP_TODO_CODIGO);
  if (!codigo) throw new Error('Primero ejecutá conectarToDo() y escribí el código en Microsoft.');
  var r = pedirAMicrosoft_(MS_AUTORIDAD + '/token', {
    method: 'post', payload: { grant_type: 'urn:ietf:params:oauth:grant-type:device_code',
                               client_id: MS_CLIENT_ID, device_code: codigo } });
  if (r.cuerpo.error === 'authorization_pending') {
    Logger.log('Todavía no escribiste el código en microsoft.com/devicelogin. Hacelo y volvé a ejecutar terminarToDo().');
    return;
  }
  if (!r.cuerpo.refresh_token) {
    throw new Error('No se pudo conectar el To Do: ' + (r.cuerpo.error_description || r.cuerpo.error || r.codigo) +
                    '. Ejecutá conectarToDo() de nuevo.');
  }
  props.setProperty(PROP_TODO_REFRESH, r.cuerpo.refresh_token);
  props.deleteProperty(PROP_TODO_CODIGO);
  CacheService.getScriptCache().remove(CACHE_TODO_ACCESO);
  Logger.log('To Do conectado.');
}

/**
 * El token para hablar con Graph, o null si no hay sesión o Microsoft la rechazó
 * (en ese caso la app sigue andando sin To Do). Se guarda unos minutos en la
 * memoria del script, y si Microsoft devuelve un refresh_token distinto se
 * guarda el nuevo: el viejo deja de servir.
 */
function tokenToDo_() {
  var props = PropertiesService.getScriptProperties();
  var refresh = props.getProperty(PROP_TODO_REFRESH);
  if (!refresh) return null;
  var cache = CacheService.getScriptCache();
  var guardado = cache.get(CACHE_TODO_ACCESO);
  if (guardado) return guardado;
  var r = pedirAMicrosoft_(MS_AUTORIDAD + '/token', {
    method: 'post', payload: { grant_type: 'refresh_token', client_id: MS_CLIENT_ID,
                               refresh_token: refresh, scope: MS_ALCANCE } });
  if (!r.cuerpo.access_token) return null;
  if (r.cuerpo.refresh_token && r.cuerpo.refresh_token !== refresh) {
    props.setProperty(PROP_TODO_REFRESH, r.cuerpo.refresh_token);
  }
  cache.put(CACHE_TODO_ACCESO, r.cuerpo.access_token,
            Math.max(60, Math.min(Number(r.cuerpo.expires_in || 3600) - 120, 3000)));
  return r.cuerpo.access_token;
}

/** GET a Graph con paginación (hasta MS_PAGINAS_MAXIMAS páginas). Devuelve la lista de «value». */
function leerDeGraph_(token, ruta) {
  var todo = [];
  var url = MS_GRAPH + ruta;
  for (var i = 0; i < MS_PAGINAS_MAXIMAS && url; i++) {
    // Con este encabezado Graph devuelve las fechas en hora de Montevideo; sin él
    // las manda en UTC y armarToDo también lo sabe convertir.
    var r = pedirAMicrosoft_(url, { method: 'get', headers: {
      Authorization: 'Bearer ' + token, Prefer: 'outlook.timezone="America/Montevideo"' } });
    if (r.codigo !== 200) throw new Error(ERROR_TODO_LEER);
    todo = todo.concat(r.cuerpo.value || []);
    url = r.cuerpo['@odata.nextLink'] || null;
  }
  return todo;
}

/** La lista «Clorofila» entre las listas de Graph (sin importar mayúsculas ni acentos), o null. */
function buscarListaToDo(listas) {
  var l = (listas || []).filter(function (x) {
    return x && normalizarNombre(x.displayName) === NOMBRE_LISTA_TODO && x.id;
  })[0];
  return l || null;
}

/**
 * El vencimiento de Graph ({dateTime, timeZone}) como dd/mm/aaaa en hora de
 * Montevideo, o '' si no tiene. En UTC se pasa a hora de Montevideo (UTC-3, sin
 * horario de verano desde 2015): una tarea que vence «el 2» llega como las 03:00
 * UTC del 2 y como las 00:00 del 2 si se pidió ya en hora local.
 */
function fechaDeVencimiento(v) {
  var m = v && String(v.dateTime || '').match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
  if (!m) return '';
  var d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5])));
  if (!v.timeZone || v.timeZone === 'UTC') d = new Date(d.getTime() - 3 * 60 * 60 * 1000);
  var dd = function (n) { return (n < 10 ? '0' : '') + n; };
  return dd(d.getUTCDate()) + '/' + dd(d.getUTCMonth() + 1) + '/' + d.getUTCFullYear();
}

/** dd/mm/aaaa → Date a medianoche local, o null. */
function fechaDeDia_(dma) {
  var m = String(dma || '').match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  return m ? new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1])) : null;
}

/**
 * Parte pura del To Do (se prueba sin Microsoft): del JSON de tareas de Graph
 * deja las que siguen sin completar y con título, con título, id, vencimiento
 * (dd/mm/aaaa) e importance, y las ordena: primero las importantes y las
 * vencidas, después por vencimiento, las sin fecha al final, y a igualdad como
 * vinieron. Los títulos pasan por taparMails y taparNumeros porque la lista
 * queda guardada en el teléfono.
 */
function armarToDo(tareas, hoy) {
  var dia0 = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate());
  var lista = (tareas || []).filter(function (t) {
    return t && t.status !== 'completed' && t.id && String(t.title || '').trim() !== '';
  }).map(function (t, i) {
    var vence = fechaDeVencimiento(t.dueDateTime);
    var f = fechaDeDia_(vence);
    return { id: String(t.id), titulo: taparMails(taparNumeros(String(t.title).trim())), vence: vence,
             importance: t.importance || 'normal', _urgente: t.importance === 'high' || (!!f && f < dia0),
             _t: f ? f.getTime() : Infinity, _i: i };
  });
  lista.sort(function (a, b) {
    if (a._urgente !== b._urgente) return a._urgente ? -1 : 1;
    if (a._t !== b._t) return a._t < b._t ? -1 : 1;
    return a._i - b._i;
  });
  return lista.map(function (t) {
    return { id: t.id, titulo: t.titulo, vence: t.vence, importance: t.importance };
  });
}

/**
 * Lo que va en estado.todo: {conectado:false} si nunca se conectó, {tareas:[…]}
 * con las pendientes de la lista «Clorofila», o {tareas:[], error} si algo falló
 * (sin sesión, sin red, sin la lista). Nunca tira: sin To Do la app anda igual.
 */
function leerToDo_(hoy) {
  try {
    if (!PropertiesService.getScriptProperties().getProperty(PROP_TODO_REFRESH)) return { conectado: false };
    var token = tokenToDo_();
    if (!token) throw new Error(ERROR_TODO_LEER);
    var lista = buscarListaToDo(leerDeGraph_(token, '/me/todo/lists?$top=100'));
    if (!lista) return { tareas: [], error: 'No encuentro la lista Clorofila en el To Do.' };
    var crudas = leerDeGraph_(token, '/me/todo/lists/' + encodeURIComponent(lista.id) + '/tasks?$top=100&$filter=' +
      encodeURIComponent("status ne 'completed'"));
    return { tareas: armarToDo(crudas, hoy || new Date()) };
  } catch (err) {
    return { tareas: [], error: ERROR_TODO_LEER };
  }
}

/**
 * El vencimiento nuevo como lo pide Graph, o tira. Solo un día que exista, de hoy
 * a un año: mover una tarea es sacarla de atrasadas, no mandarla al pasado.
 */
function vencimientoNuevo_(dia, hoy) {
  var f = typeof dia === 'string' ? fechaDeDia_(dia) : null;
  var m = f && dia.split('/');
  var dias = f ? Math.round((f - new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate())) / 86400000) : -1;
  // Un día que no existe (31/02) Date lo corre al mes siguiente: alcanza con mirar el mes.
  if (!f || f.getMonth() !== Number(m[1]) - 1 || dias < 0 || dias > 366) {
    throw new Error('Ese día no sirve para la tarea.');
  }
  return { dateTime: m[2] + '-' + m[1] + '-' + m[0] + 'T00:00:00', timeZone: 'America/Montevideo' };
}

/**
 * Completa, reabre o pasa para otro día una tarea del To Do. Solo toca tareas de la lista
 * «Clorofila»: la dirección se arma con el id de ESA lista, así un id de otra
 * lista da 404 y no cambia nada. Nunca borra.
 */
function cambiarToDo_(accion, id, dia) {
  // Solo texto: String(12345678) o String(['x']) pasarían la expresión sin ser un id.
  if (typeof id !== 'string' || !ID_TAREA_TODO.test(id)) throw new Error('Esa tarea no es válida.');
  var cambio = accion === 'mover' ? { dueDateTime: vencimientoNuevo_(dia, new Date()) }
                                  : { status: accion === 'hecho' ? 'completed' : 'notStarted' };
  var token = tokenToDo_();
  if (!token) throw new Error('El To Do no está conectado o Microsoft cerró la sesión. Hay que ejecutar conectarToDo() de nuevo.');
  var lista = buscarListaToDo(leerDeGraph_(token, '/me/todo/lists?$top=100'));
  if (!lista) throw new Error('No encuentro la lista Clorofila en el To Do.');
  var r = pedirAMicrosoft_(MS_GRAPH + '/me/todo/lists/' + encodeURIComponent(lista.id) + '/tasks/' + encodeURIComponent(id), {
    method: 'patch', contentType: 'application/json',
    headers: { Authorization: 'Bearer ' + token },
    payload: JSON.stringify(cambio) });
  if (r.codigo === 404) throw new Error('Esa tarea ya no está en la lista Clorofila; tocá Actualizar.');
  if (r.codigo !== 200) throw new Error('No pude actualizar el To Do.');
}

/**
 * Marca cuántas veces vino cada persona. Se cruza por mail, que es lo único
 * estable: el nombre viene escrito distinto cada vez ("Fulana Pérez" /
 * "Fulana Perez Rodriguez"). Sirve para saber a quién ya conocés.
 */
function marcarRepetidores(ediciones) {
  var cuenta = {};
  ediciones.forEach(function (ed) {
    ed.personas.forEach(function (p) {
      var k = (p.email || '').trim().toLowerCase();
      if (!k) return;
      cuenta[k] = (cuenta[k] || 0) + 1;
    });
  });
  ediciones.forEach(function (ed) {
    ed.personas.forEach(function (p) {
      var k = (p.email || '').trim().toLowerCase();
      p.veces = k ? cuenta[k] : 1;
    });
  });
}

/**
 * Lista de espera. Es la pestaña que se mira cuando algo se llena: quién quiere
 * entrar si alguien larga. Se liga a la edición por texto porque ahí se escribe
 * a mano. Si no se puede ligar, la página la muestra igual en Cupos, abajo de
 * las tarjetas, con lo que escribió que quiere. Hasta el 23/9 este comentario
 * prometía esa "lista general" y la lista no existía: quien esperaba algo
 * ambiguo ("tapeo octubre" con dos fechas en el mes) no se veía en ningún lado.
 */
function leerEspera(filas, ediciones) {
  var crudas = porEncabezado(filas);

  var leidas = crudas.map(function (o) {
    // Una columna la agarra UN campo y nadie más, igual que en las gift cards:
    // sin esto, un encabezado como "Fecha del taller" se leía como la edición
    // que la persona quiere, y la alerta terminaba nombrando una fecha.
    var tomadas = {};
    var marcar = function (r) { if (r.clave) tomadas[r.clave] = true; return r.valor; };

    var quien   = marcar(campoConClave(o, ['nombre', 'quien espera', 'quien'], tomadas));
    var correo  = marcar(campoConClave(o, ['email', 'mail', 'correo'], tomadas));
    var celular = marcar(campoConClave(o, ['celular', 'whatsapp', 'teléfono', 'telefono', 'contacto'], tomadas));
    apartarFechas(o, tomadas);
    var texto   = marcar(campoConClave(o,
      ['espera para', 'edición', 'edicion', 'quiere', 'espera', 'actividad', 'taller', 'curso'], tomadas));

    return {
      nombre: quien,
      email: correo,
      celular: celular,
      whatsapp: paraWhatsapp(celular),
      quiere: texto,
      edicion: ligarAEdicion(texto, ediciones),
      fila: o._fila
    };
  }).filter(function (x) { return x.nombre || x.email; });
  // «RESUELTO 29/10: anotado en el 20/11 (no queda en espera)»: ya no espera
  // nada, y en Cupos salía como «Esperan lugar, pero no sé para qué fecha» (14/11).
  // Se leyó bien: cuenta como leída, no como pestaña ilegible.
  var lista = leidas.filter(function (x) { return !/^resuelt|no queda en espera/i.test(String(x.quiere || '')); })
    // Una fila de prueba («PRUEBA Ordenar canje», 8/12) no es nadie esperando:
    // salía al pie de Cupos (17/12). Con mayúsculas, como en esFilaDePrueba.
    .filter(function (x) { return !/\bPRUEBA\b/.test(String(x.nombre || '') + ' ' + String(x.quiere || '')); });

  // Sin esto, una lista vacía y una pestaña que no se supo leer se ven igual
  // desde afuera: las dos dan cero.
  lista.columnas = columnasDe(filas);
  lista.filasEnLaPestana = crudas.length;
  lista.noSeSupoLeer = crudas.length > 0 && leidas.length === 0;
  lista.sinColumnaEdicion = lista.length > 0 && lista.every(function (x) { return !x.quiere; });
  return lista;
}

/**
 * Marca a quien espera una edición en la que YA está anotado. Es el recorrido
 * normal: se libera lugar, Leo le escribe, la persona se anota por el Tally, y
 * su fila de la lista de espera queda, porque la app no escribe y nadie la
 * borra. Sin esto el aviso de "Hay lugar y Fulana está esperando" seguía ahí
 * para siempre, mandándolo a escribirle a alguien que ya estaba adentro.
 *
 * Se cruza por mail (sin mayúsculas ni espacios) o por celular ya normalizado,
 * como en el resto de la app: el nombre se escribe distinto cada vez.
 */
function marcarQuienYaSeAnoto(espera, ediciones) {
  (espera || []).forEach(function (x) {
    var ed = (ediciones || []).filter(function (e) { return e.edicion === x.edicion; })[0];
    if (!ed) return;
    var mail = String(x.email || '').trim().toLowerCase();
    x.yaAnotado = (ed.personas || []).some(function (p) {
      return (mail && String(p.email || '').trim().toLowerCase() === mail) ||
             (x.whatsapp && p.whatsapp === x.whatsapp);
    });
  });
}

/**
 * Liga un texto escrito a mano ("tapeo 18/9") con una edición del Panel.
 * Solo liga cuando NO hay dudas: si el texto le calza a dos ediciones (poner
 * "taller" a secas le calza a todas), se deja sin ligar. Ligarlo a una
 * cualquiera es peor que no ligarlo: la alerta nombraría la edición equivocada.
 */
function ligarAEdicion(texto, ediciones) {
  var t = String(texto || '').trim().toLowerCase();
  if (!t) return null;

  var exactas = (ediciones || []).filter(function (e) { return e.edicion.toLowerCase() === t; });
  if (exactas.length === 1) return exactas[0].edicion;

  var parecidas = (ediciones || []).filter(function (e) {
    var n = e.edicion.toLowerCase();
    return n.indexOf(t) !== -1 || t.indexOf(n) !== -1;
  });
  if (parecidas.length === 1) return parecidas[0].edicion;

  // Último intento: por la fecha. En la planilla se escribe "Taller de tapeo
  // 07/08/2026" y en el Panel "Taller de tapeo — 07/08/2026": ninguno contiene
  // al otro por la raya, pero la fecha es la misma y eso no se presta a dudas.
  var fecha = (t.match(/\d{1,2}\/\d{1,2}\/\d{4}/) || [])[0];
  if (!fecha) return null;
  var porFecha = (ediciones || []).filter(function (e) {
    return e.edicion.indexOf(fecha) !== -1;
  });
  return porFecha.length === 1 ? porFecha[0].edicion : null;
}

/**
 * Los recordatorios con algo en "Qué" (sin el encabezado). La clave es el Qué
 * normalizado, no la fila: las filas se corren si alguien inserta una arriba.
 * respuestas: las que Leo escribió desde la app (ver PROP_RESPUESTA).
 */
function leerRecordatorios(filas, respuestas) {
  var res = [];
  (filas || []).slice(1).forEach(function (f, i) {
    var que = String(f[0] || '').trim();
    if (!que) return;
    var dia = fechaDeInscripcion(f[1]);
    var p = dia ? dia.split('/') : null;
    var e = normalizarNombre(f[4]);
    res.push({
      fila: i + 2, que: que, dia: dia,
      fecha: p ? new Date(Number(p[2]), Number(p[1]) - 1, Number(p[0])) : null,
      hora: String(f[2] || '').trim(), detalle: String(f[3] || '').trim(),
      // Lo que no se reconoce no es pendiente (14/12: «Agendado 2027…» salía en Tareas).
      // «Cerrado: Incobrable (…)» (17/12) también cierra: salía como Estado que no entiendo.
      estado: !e || /^pend/.test(e) ? 'pendiente' : /^hech|^cancel|^anul|^cerrad/.test(e) ? 'cerrado'
            : /^deleg/.test(e) ? 'delegado' : 'desconocido',
      estadoTexto: String(f[4] || '').trim(),
      quien: String(f[5] || '').trim(),
      clave: normalizarNombre(que)
    });
    var r = res[res.length - 1];
    var resp = (respuestas || {})[r.clave];
    if (r.estado === 'pendiente' && resp && resp.texto) r.respuesta = resp;
  });
  return res;
}

/**
 * Un recordatorio de «aprobar en Tikzet» cuya persona ya está cargada con un
 * pago de Tikzet y ninguna de sus filas dice pendiente: Leo ya lo aprobó. Sin
 * fila, o con alguna fila pendiente, sigue el aviso (sin aprobar no hay QR).
 */
function tikzetYaAprobado(r, filas) {
  if (!/aprobar en tikzet/i.test(r.que)) return false;
  var que = normalizarNombre(r.que);
  var suyas = (filas || []).filter(function (f) {
    var n = normalizarNombre(f.nombre);
    return n.indexOf(' ') > 0 && que.indexOf(n) >= 0 && /tikzet/i.test(f.medioPago + ' ' + f.comprobante);
  });
  return suyas.length > 0 && suyas.every(function (f) { return !/pendiente|sin verific/i.test(f.verificado); });
}

/** Las visitas de "Pagos en persona" con nombre (sin el encabezado). */
function leerVisitas(filas) {
  var res = [];
  (filas || []).slice(1).forEach(function (f, i) {
    var nombre = String(f[0] || '').trim();
    if (!nombre) return;
    var dia = fechaDeInscripcion(f[3]);
    var e = normalizarNombre(f[6]);
    // Un Estado que no se reconoce no cuenta como pendiente (14/12: «No viene» y
    // «Sin pago» salían en rojo como visitas por venir). Se avisa aparte.
    var estado = !e || /^pend|^confirm/.test(e) ? 'pendiente' : /^pag/.test(e) ? 'pago'
               : /^no vin|^no vien|^no va\b|^sin pago|^no pag|^no inscript/.test(e) ? 'no_vino'
               : /^cancel|^anul/.test(e) ? 'cancelado' : 'desconocido';
    var p = dia ? dia.split('/') : null;
    res.push({
      fila: i + 2, nombre: nombre, edicion: String(f[2] || '').trim(),
      dia: dia, fecha: p ? new Date(Number(p[2]), Number(p[1]) - 1, Number(p[0])) : null,
      hora: String(f[4] || '').trim(),
      monto: Number(String(f[5] || '').replace(/[^\d]/g, '')) || 0,
      estado: estado, estadoTexto: String(f[6] || '').trim(), tally: /^s[ií]/i.test(String(f[7] || '').trim()),
      notas: String(f[8] || '').trim()
    });
  });
  return res;
}

/**
 * Las filas de "Eventos y empresas" con grupo escrito, solo con lo que la
 * pantalla muestra. La fecha y las personas a veces son texto («fines de
 * noviembre», «8 a 10»): se mandan tal cual, y la fecha además se lee para
 * ordenar si trae un día (la primera que aparezca, «jueves 10/12 o 17/12» → 10/12).
 */
function leerEventos(filas, hoy) {
  var res = [];
  (filas || []).slice(1).forEach(function (f, i) {
    var grupo = String(f[1] || '').trim();
    if (!grupo) return;
    var texto = function (c) { return String(f[c] == null ? '' : f[c]).trim(); };
    var e = normalizarNombre(f[18]);
    var estado = !e ? 'consulta' : /^consult/.test(e) ? 'consulta' : /^propuesta/.test(e) ? 'propuesta'
               : /^confirm/.test(e) ? 'confirmado' : /^realiz/.test(e) ? 'realizado'
               : /^cobrad/.test(e) ? 'cobrado' : /^cancel|^anul|^no va|^perdid/.test(e) ? 'cancelado'
             // Descartado: lo descartó Clorofila (no le sirve), distinto de un grupo que se cayó.
             : /^descart/.test(e) ? 'descartado'
             // Auspicio: un compromiso hecho, sin fecha ni cobro («Auspicio sí», ADESU, 19/10).
             : /^auspici/.test(e) ? 'auspicio'
             // Contactada: una alianza en conversación, sin cobro (Dudú Atelier, 19/10).
             : /^contactad/.test(e) ? 'contactada' : 'otro';
    var total = parsearMonto(f[13]), sena = parsearMonto(f[14]), saldo = parsearMonto(f[15]);
    if (saldo === null && total !== null) saldo = total - (sena || 0);
    // Hecho y pago del todo es cobrado, aunque nadie cambió el Estado: salía como
    // «hecho, falta cobrar» (14/11, Leo: «en los grupos hay cosas que ya pagaron»).
    if (estado === 'realizado' && total > 0 && saldo === 0) estado = 'cobrado';
    var chat = texto(6);
    res.push({
      fila: i + 2, grupo: grupo, contacto: texto(2), canal: texto(5),
      // Solo un link de verdad: el texto va a un href en el teléfono.
      chat: /^https:\/\/[^\s"'<>]+$/.test(chat) ? chat : '',
      tipo: texto(7), formato: texto(8),
      fechaTexto: texto(9), fecha: fechaDeEvento(f[9], hoy), horario: texto(10),
      personas: texto(11), precio: parsearMonto(f[12]),
      total: total, sena: sena, saldo: saldo,
      estado: estado, estadoTexto: texto(18),
      ultimoContacto: texto(19), proximoPaso: texto(20),
      // Solo si la seña está sin verificar en el banco; el comprobante no viaja.
      senaSinVerificar: /sin verific|falta verific|no verificad|pendiente[ ]de[ ](?:verific|aprob)/i.test(texto(17))
    });
  });
  return res;
}

/** El primer día que aparezca en el texto («viernes 6/11/2026», «10/12»), como aaaa-mm-dd; '' si no hay. */
function fechaDeEvento(texto, hoy) {
  var m = String(texto == null ? '' : texto).match(/(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?/);
  if (!m) return '';
  var dia = Number(m[1]), mes = Number(m[2]);
  var anio = m[3] ? Number(m[3]) : null;
  if (anio !== null && anio < 100) anio += 2000;
  if (anio === null) {
    // Sin año: el de hoy, salvo que haya pasado hace más de dos meses (en
    // octubre, «15/1» es el enero que viene).
    anio = hoy.getFullYear();
    if (new Date(anio, mes - 1, dia) < new Date(hoy.getFullYear(), hoy.getMonth() - 2, hoy.getDate())) anio++;
  }
  var d = new Date(anio, mes - 1, dia);
  if (d.getDate() !== dia || d.getMonth() !== mes - 1) return '';
  var dd = function (n) { return (n < 10 ? '0' : '') + n; };
  return anio + '-' + dd(mes) + '-' + dd(dia);
}

/** Filas con algo escrito en la pestaña de reserva del webhook (sin el encabezado). */
function leerSinMes(filas) {
  var res = [];
  (filas || []).slice(1).forEach(function (f, i) {
    var lleno = f.slice(0, 11).some(function (v) { return String(v || '').trim() !== ''; });
    if (!lleno) return;
    res.push({ fila: i + 2, nombre: String(f[0] || '').trim(), edicion: String(f[10] || '').trim() });
  });
  return res;
}

function leerGiftCards(filas) {
  var columnas = columnasDe(filas);
  var sinMonto = false;
  var hayColumnaEnviada = columnas.some(function (c) { return /enviada/i.test(c); });

  var lista = porEncabezado(filas).map(function (o) {
    // El orden importa: cada columna se la lleva UN solo campo. Primero los que
    // tienen nombres inequívocos, y al final "de quién", que es el más vago.
    var tomadas = {};
    var marcar = function (r) { if (r.clave) tomadas[r.clave] = true; return r.valor; };

    // Las columnas de canje van PRIMERO y por separado: "Usada por (nombre en
    // Inscriptos)" contiene la palabra "usada", así que si la agarraba el campo
    // del estado, una gift card canjeada mostraba el nombre de quien la usó
    // como si fuera su estado — y seguía contando como sin usar.
    var codigo  = marcar(campoConClave(o, ['código', 'codigo'], tomadas));
    var compra  = marcar(campoConClave(o, ['fecha de compra', 'fecha compra'], tomadas));
    var envio   = campoConClave(o, ['tarjeta enviada', 'enviada'], tomadas);
    marcar(envio);
    var usadaPor = marcar(campoConClave(o, ['usada por', 'usado por', 'canjeada por', 'canjeado por'], tomadas));
    var fechaUso = marcar(campoConClave(o, ['fecha de uso', 'fecha uso', 'fecha de canje'], tomadas));
    var estado   = marcar(campoConClave(o, ['estado', 'situación', 'situacion', 'usada', 'usado', 'canjeada'], tomadas));

    var quien   = marcar(campoConClave(o, ['destinatario', 'nombre', 'para'], tomadas));
    var correo  = marcar(campoConClave(o, ['email', 'mail', 'correo', 'contacto'], tomadas));
    var importe = campoConClave(o, ['monto', 'importe', 'precio', 'valor', 'total', 'abonado', 'pagado'], tomadas);
    marcar(importe);
    apartarFechas(o, tomadas);
    var actividad = marcar(campoConClave(o, ['actividad', 'taller', 'curso'], tomadas));
    // Ojo con los términos cortos: "compra" a secas engancha "Fecha de compra" y
    // la app mostraba la fecha como si fuera quién regaló. Van completos.
    var deQuien = marcar(campoConClave(o,
      ['comprada por', 'comprado por', 'comprada', 'comprado', 'comprador', 'regala', 'de'], tomadas));

    var monto = parsearMonto(importe.valor);
    if (monto === null) sinMonto = true;

    var usada = estaUsada(estado) || !!usadaPor || !!fechaUso;
    // Anulada (o devuelta): no es plata cobrada ni un lugar futuro. Contaba como
    // «sin usar» (24/10: 5 en vez de 4).
    var anulada = !usada && /^(anulad|cancelad|devuelt|reembols)/i.test(String(estado || '').trim());

    // «CRÉDITO PARA FEBRERO: no vino…» en Usada por (22/12): figura usada, pero la
    // clase se le debe. Al teléfono va solo el mes, no el motivo.
    var credito = /^cr[eé]dito para\s+([a-záéíóúñ]+)/i.exec(String(usadaPor || '').trim());

    return {
      codigo: /^GC-\d+$/i.test(String(codigo || '').trim()) ? String(codigo).trim().toUpperCase() : '',
      comprada: fechaDeInscripcion(compra) || '',
      // null: la planilla no tiene la columna, así que no se sabe. El texto queda acá.
      enviada: hayColumnaEnviada ? !!String(envio.valor || '').trim() : null,
      credito: credito ? credito[1].toLowerCase() : '',
      nombre: quien,
      deQuien: deQuien,
      deLaCasa: laRegaloClorofila(deQuien),
      email: correo,
      actividad: actividad,
      monto: monto,
      estado: estado,
      usadaPor: usadaPor,
      // Canjeada si lo dice el estado, o si hay alguien anotado como que la usó,
      // o si tiene fecha de uso. Cualquiera de las tres alcanza.
      usada: usada,
      anulada: anulada,
      // Tres situaciones: pendiente de pago (entró sola, Leo todavía no confirmó
      // que pagaron), cobrada sin usar y usada. Una pendiente NO es plata
      // cobrada ni un lugar futuro. Si ya figura usada, manda eso.
      pendiente: !usada && !anulada && estaPendiente(estado),
      fila: o._fila
    };
  }).filter(function (x) { return x.nombre || x.email || x.monto; });

  // Sin monto no se puede decir cuánto hay cobrado por adelantado, y mostrar $0
  // como si fuera un dato medido es peor que no mostrar nada.
  lista.columnas = columnas;
  lista.faltaElMonto = lista.length > 0 && lista.every(function (g) { return g.monto === null; });
  return lista;
}

/**
 * ¿La gift card ya se canjeó? La columna se escribe a mano y puede decir "No",
 * "Sin usar", "Sí", "Usada" o "Canjeada el 12/8". Los negativos se miran
 * primero: "sin usar" contiene "usar", y darla por usada la sacaría de la
 * plata que todavía hay que cubrir.
 */
function estaUsada(texto) {
  var t = String(texto || '').trim().toLowerCase();
  if (!t) return false;
  if (/^(no|sin usar|sin canjear|no usada|pendiente|vigente|activa|disponible)/.test(t)) return false;
  return /^(s[ií]|x)$/.test(t) || /(usad|canjead|entregad|cobrad)/.test(t);
}

/**
 * ¿La regaló Clorofila? «Comprada por» empieza con «Clorofila» («Clorofila (regalo
 * por…)»). La tarjeta vale y ocupa un lugar cuando se use, pero nadie la pagó: no es
 * una venta ni plata cobrada (28/12).
 */
function laRegaloClorofila(deQuien) {
  return /^clorofila[\s(,:.]/i.test(String(deQuien || '').trim() + ' ');
}

/**
 * ¿La gift card todavía espera que se confirme el pago? Desde el 12/10/2026 las
 * compras entran solas a la pestaña con Estado «Pendiente»; Leo las pasa a
 * «Libre» cuando confirma el pago. Solo mira el Estado: «Tarjeta enviada» u
 * otras columnas nuevas no participan.
 */
function estaPendiente(texto) {
  return /^pendiente/.test(String(texto || '').trim().toLowerCase());
}

/**
 * Gente cargada en las pestañas de inscriptos que a propósito no ocupa cupo de
 * ninguna edición: gift cards, reubicados, lista de espera. No son errores,
 * pero conviene tenerlos a la vista para que no se olviden.
 */
// Las pruebas del formulario del curso («… (PRUEBA, anulada)», 9/11) no son gente:
// no van a fuera de cupo ni dan el aviso de que no entran en ninguna edición.
function esFilaDePrueba(f) {
  return /\bPRUEBA\b/.test(f.edicion || '');
}

/**
 * Fila que se deja a propósito como marca de alguien que NO se inscribió («Sin pago,
 * no inscripta», 9/12). No es una inscripción perdida: no se
 * avisa que no tiene grupo ni edición, y no va a «fuera de cupo». Leo, 14/12: «me
 * sigue apareciendo en rojo».
 */
function esNoInscripta(f) {
  return /\bno inscript[oa]s?\b/i.test((f.horario || '') + ' ' + (f.edicion || ''));
}

function listarFueraDeCupo(filas, usadas, hoy) {
  return filas.filter(function (f) {
    if (usadas[f.clave] || !f.edicion) return false;
    if (esFilaDePrueba(f) || esNoInscripta(f)) return false;
    return estaVigente(f.hoja, false, hoy) || estaVigente(f.edicion, false, hoy);
  }).map(function (f) {
    return {
      nombre: f.nombre, email: f.email, edicion: f.edicion,
      actividad: f.actividad, montoTexto: f.montoTexto,
      monto: parsearMonto(f.montoTexto), hoja: f.hoja, fila: f.fila
    };
  });
}

function sumar(lista, campo) {
  return lista.reduce(function (acc, x) { return acc + (Number(x[campo]) || 0); }, 0);
}

/**
 * Dónde está cada columna de una pestaña de inscriptos, buscada por el
 * encabezado de la fila 1: [campo, posición de siempre, palabra que la delata].
 *
 * Se leían todas por posición. Si se intercambiaban H (monto abonado) e I (pago
 * verificado), ninguna fórmula del Panel se enteraba —solo miran K y E— y la app
 * leía el monto de la columna vacía: cobrado $ 0 y todos "Sin pago", sin una
 * alerta alta. Las palabras son cortas a propósito ("verif", "medio"): hay
 * pestañas con los encabezados abreviados.
 *
 * E (horario) y K (Edición) NO se buscan: esas las fija la fórmula del Panel
 * (COUNTIFS sobre K y E). Si se mueven, Sheets reescribe la fórmula y ya salta
 * la alerta de fórmula; leerlas en otro lado haría que la app y el Panel cuenten
 * cosas distintas.
 */
var COLUMNAS_INSCRIPTOS = [
  ['nombre', 0, /nombre/], ['email', 1, /mail/], ['celular', 2, /celu|tel/],
  ['actividad', 3, /actividad/], ['medioPago', 5, /medio/],
  ['comprobante', 6, /comprobante/], ['montoTexto', 7, /monto/],
  ['verificado', 8, /verif/], ['fecha', 9, /fecha/]
];

/** Cómo se llama cada campo en la alerta, que la lee Leo y no el código. */
var NOMBRE_COLUMNA = {
  nombre: 'nombre', email: 'email', celular: 'celular', actividad: 'actividad',
  medioPago: 'medio de pago', comprobante: 'número de comprobante', montoTexto: 'monto abonado',
  verificado: 'pago verificado', fecha: 'fecha de inscripción'
};

function columnasDeInscriptos(encabezados) {
  var enc = (encabezados || []).map(function (c) { return normalizarNombre(c); });
  var idx = {}, faltan = [], tomadas = { 4: true, 10: true };
  COLUMNAS_INSCRIPTOS.forEach(function (c) {
    var j = -1;
    for (var k = 0; k < enc.length; k++) {
      if (!tomadas[k] && c[2].test(enc[k])) { j = k; break; }
    }
    // Si no está, se lee en su lugar de siempre en vez de poner la plata en $ 0.
    // Puede ser la columna equivocada, y por eso se avisa.
    if (j === -1) { idx[c[0]] = c[1]; faltan.push(c[0]); }
    else { idx[c[0]] = j; tomadas[j] = true; }
  });
  return { idx: idx, faltan: faltan };
}

/** Junta todas las pestañas "Inscriptos ..." en una sola lista de personas. */
function aplanarInscriptos(hojas) {
  var salida = [];
  salida.columnasRaras = [];
  Object.keys(hojas).forEach(function (nombreHoja) {
    if (HOJAS_IGNORADAS.indexOf(nombreHoja) !== -1) return;
    var filas = hojas[nombreHoja] || [];
    var columnas = columnasDeInscriptos(filas[0]);
    var col = columnas.idx;
    // Una pestaña recién creada, sin nadie, no tiene nada que leer mal.
    if (columnas.faltan.length && filas.length > 1) {
      salida.columnasRaras.push({ hoja: nombreHoja, faltan: columnas.faltan });
    }
    var celda = function (f, campo) { return (f[col[campo]] || '').trim(); };
    // La columna de alergias que trae el formulario (hoy la M, "Alergias").
    var colAlergias = (filas[0] || []).map(function (c) { return normalizarNombre(c); })
      .findIndex(function (c) { return /alergi|restricci/.test(c); });
    for (var i = 1; i < filas.length; i++) {
      var f = filas[i] || [];
      var nombre = celda(f, 'nombre');
      var edicion = (f[10] || '').trim();
      if (!nombre && !edicion) continue;
      salida.push({
        clave: nombreHoja + '#' + (i + 1),
        hoja: nombreHoja,
        fila: i + 1,
        nombre: nombre,
        email: celda(f, 'email'),
        celular: celda(f, 'celular'),
        actividad: celda(f, 'actividad'),
        horario: (f[4] || '').trim(),
        medioPago: celda(f, 'medioPago'),
        comprobante: celda(f, 'comprobante'),
        montoTexto: celda(f, 'montoTexto'),
        verificado: celda(f, 'verificado'),
        fecha: celda(f, 'fecha'),
        edicion: edicion,
        restriccion: restriccionDe(f, colAlergias)
      });
    }
  });
  return salida;
}

/**
 * Restricción alimentaria de alguien anotado. Es lo que Leo tiene que tener a
 * mano el día del taller, y hasta el 1/10 la app no leía nada después de la K.
 * Sale de dos lados:
 *  - La columna "Alergias" del formulario: cualquier respuesta que no sea un
 *    no ("No", "Ninguna", "-").
 *  - Una nota a mano de la L en adelante que lo diga con todas las letras
 *    ("RESTRICCIÓN: no puede comer pimienta"). La L tiene sobre todo notas de
 *    pago con cédulas y números de operación: esas no son alertas y no salen.
 */
var SENIAS_DE_RESTRICCION = /restricci|alergi|al[eé]rgic|intoleran|cel[ií]ac|no[ ](?:puede|debe)[ ]comer|no[ ]come[ ]/i;
// «No sé» también es que no tiene (Leo, 5/10: «si dicen no sé es que no tiene»).
var RESPUESTA_NEGATIVA = /^(?:no|ningun[oa]?|nada|-+|n\/a|ns|nose|no[ ]s[eé]|no[ ]lo[ ]s[eé]|no[ ]sabe|no,?[ ]ningun[oa]|ningun[oa][ ](?:que[ ]sepa|conocida|alergia|restricci[oó]n)|no[ ]tengo[ ]?(?:ninguna|alergias|restricciones)?|sin[ ](?:alergias|restricciones))[.!]?$/i;
// Una nota a mano cuenta solo si ES una restricción: empieza diciéndolo o lleva
// el rótulo. «Mail y alergias los dio por WhatsApp» no es una (visto el 19/10).
var NOTA_DE_RESTRICCION = /^\s*(?:restricci|alergi|al[eé]rgic|intoleran|cel[ií]ac|no[ ](?:puede|debe)[ ]comer|no[ ]come[ ])|(?:restricci[oó]n(?:[ ]alimentaria)?|alergias?)\s*:/i;
// Una respuesta que no dice a qué («Leve», «Sí»): se muestra, pero aclarado.
var RESPUESTA_VAGA = /^(?:s[ií]|leves?|poc[oa]s?|algo|algunas?|a[ ]veces)[.!]?$/i;

function restriccionDe(fila, colAlergias) {
  var notas = [];
  for (var j = 11; j < (fila || []).length; j++) {
    var t = String(fila[j] == null ? '' : fila[j]).trim();
    if (!t) continue;
    var esLaDeAlergias = j === colAlergias;
    if (esLaDeAlergias) {
      // «Ninguna («No tengo ninguna alergia», 14/10)»: el no, con una aclaración atrás.
      var nucleo = t.split(/\s*[(«"—]/)[0].replace(/[.,;:!\s]+$/, '');
      if (RESPUESTA_NEGATIVA.test(t) || RESPUESTA_NEGATIVA.test(nucleo)) continue;
      notas.push(RESPUESTA_VAGA.test(t) ? '«' + t + '» (no dijo a qué)' : t);
    } else if (SENIAS_DE_RESTRICCION.test(t) && NOTA_DE_RESTRICCION.test(t)) {
      notas.push(t.replace(/^restricci[oó]n( alimentaria)?\s*:\s*/i, ''));
    }
  }
  return notas.join(' · ');
}

/**
 * El Panel se lee por posición: Edición en B, Cupo en C, Anotados en D y Estado
 * en F (el rango llega hasta F). Si se agrega una columna entre Quedan y Estado,
 * el Estado pasa a G, no se lee, y todas las ediciones quedan como cerradas sin
 * que nada lo diga. Se mira la fila 1 y se avisa qué esperaba y qué encontró.
 */
var COLUMNAS_PANEL = [[1, 'B', 'Edición', /edici/], [2, 'C', 'Cupo', /cupo/],
                      [3, 'D', 'Anotados', /anotad/], [5, 'F', 'Estado', /estado/]];

function revisarColumnasDelPanel(valores) {
  var enc = (valores || [])[0];
  if (!enc) return [];
  var raras = [];
  COLUMNAS_PANEL.forEach(function (c) {
    var dice = String(enc[c[0]] == null ? '' : enc[c[0]]).trim();
    if (!c[3].test(normalizarNombre(dice))) raras.push({ columna: c[1], esperaba: c[2], dice: dice });
  });
  return raras;
}

/**
 * Cada fila del Panel que tenga Edición es una edición de verdad.
 *
 * Antes se exigía también un Cupo con número, "para saltear la fila de la
 * fórmula de avisos". Pero esa fila no tiene Edición, y con el Cupo vacío, con
 * #REF! o escrito en letras desaparecía una edición entera con su gente y su
 * plata. Ahora queda, con cupo null, y sale una alerta.
 */
function leerEdicionesDelPanel(valores, formulas, hoy) {
  var salida = [];
  for (var i = 1; i < valores.length; i++) {
    var v = valores[i] || [];
    var edicion = (v[1] || '').trim();
    if (!edicion) continue;  // saltea la fila de la fórmula de avisos
    var cupo = parsearMonto(v[2]);

    // Una celda con error (#REF!, #N/A) se leía como 0 anotados. Se marca, y
    // construirEstado pone en su lugar las filas que encontró. Se mira el '#'
    // antes de parsear porque parsearMonto('#DIV/0!') agarra el 0.
    var textoAnotados = String(v[3] == null ? '' : v[3]).trim();
    var anotadosLeidos = /^#/.test(textoAnotados) ? null : parsearMonto(textoAnotados);
    var anotados = anotadosLeidos === null ? 0 : anotadosLeidos;

    var estado = (v[5] || '').trim();
    // "Abierta" también: la edición es femenino y escribirlo así es lo natural.
    // Con /^abierto/ quedaba todo como cerrado sin que nada lo dijera.
    var abierta = /^abiert[oa]/i.test(estado);
    // «Cancelado 19/12 (…)» (Leo, 19/12: el curso de febrero no se hace, todo a
    // marzo). No es un Estado raro ni sigue vigente aunque tenga gente anotada.
    var cancelada = /^(cancel|anul)/i.test(estado);
    var partes = edicion.split('—');
    var fecha = fechaDeEdicion(edicion);
    var inicio = inicioDeEdicion(edicion);
    var analisis = analizarFormula((formulas[i] || [])[3], edicion, i + 1);

    salida.push({
      id: 'ed' + (i + 1),
      filaPanel: i + 1,
      actividad: (v[0] || '').trim(),
      edicion: edicion,
      titulo: (partes[0] || edicion).trim(),
      subtitulo: partes.slice(1).join('—').trim(),
      cupo: cupo,
      cupoTexto: String(v[2] == null ? '' : v[2]).trim(),
      anotados: anotados,
      anotadosIlegible: anotadosLeidos === null ? (textoAnotados || '(vacía)') : '',
      pestanaInexistente: false,
      // Sin cupo no se sabe cuántos lugares quedan. null y no cupo - anotados:
      // null - 4 da -4, y la edición salía como sobrecupo con una alerta alta falsa.
      quedan: cupo === null ? null : cupo - anotados,
      ocupacion: cupo > 0 ? Math.min(anotados / cupo, 1) : 0,
      estado: estado,
      abierta: abierta,
      cancelada: cancelada,
      estadoRaro: !!estado && !/^(abiert|cerrad|cancel|anul)/i.test(estado),
      // fecha es hasta cuándo sigue vigente (en el curso, el último día del mes);
      // inicio es cuándo empieza, que es lo que sirve para ordenar y para el
      // "en N días". fechaEsMes: el nombre solo dice el mes, no el día.
      fecha: fecha ? fecha.toISOString() : null,
      inicio: inicio ? inicio.fecha.toISOString() : null,
      fechaEsMes: !!(inicio && inicio.esMes),
      // Cerrada y sin nadie anotado: no se hace (Leo, 19/10, por pastas del 29/10:
      // «¿por qué aparece?»). No va entre lo que viene ni suma al cupo de arriba.
      vigente: !cancelada && estaVigente(edicion, abierta, hoy) && (abierta || anotados > 0),
      esCurso: /curso de cocina/i.test(edicion),
      regla: analisis.regla || null,
      motivoFormula: analisis.motivo || '',
      personas: [],
      recaudado: 0,
      saldo: 0,
      pagosCompartidos: []
    });
  }
  return salida;
}

/** Decide en qué situación de pago está cada persona. */
/**
 * Arma el número para wa.me. Los celulares están cargados de cualquier forma:
 * "59891234567", "099123456", "43001234", "598099123456". Se normaliza a formato
 * internacional uruguayo; si no se puede, se devuelve vacío y no se muestra el botón,
 * que es mejor que ofrecer un link que abre un chat con el número equivocado.
 */
function paraWhatsapp(celular) {
  var d = String(celular || '').replace(/\D/g, '');
  if (!d) return '';
  if (d.indexOf('598') === 0) d = d.slice(3);          // ya trae el país
  d = d.replace(/^0+/, '');                            // 099... -> 99...
  if (d.length === 8 && d.charAt(0) === '9') return '598' + d;   // celular uruguayo
  return '';                                            // fijo o incompleto: no arriesgar
}

/**
 * La columna I de las pestañas de inscriptos se llama "pago verificado" y hoy
 * está vacía en las 102 filas: nadie la usa. Si algún día se empieza a usar, un
 * "no" ahí tiene que pesar — sin esto, un pago marcado como no verificado
 * seguiría figurando como plata cobrada.
 *
 * Vacío significa "sin opinión", que es exactamente como está hoy: mientras la
 * columna siga en blanco, esto no cambia absolutamente nada.
 */
function pagoDesmentido(texto) {
  var t = String(texto || '').trim().toLowerCase();
  if (!t) return false;
  return /^(no|false|falso|pendiente|sin verificar|no verificad|dudos|revisar|rechazad|falta verificar)/.test(t);
}

/**
 * "completo" (o "saldado") en la columna pago verificado: Leo decidió que esa
 * persona no debe nada aunque haya pagado menos, como quien pagó $12.000 por el
 * curso y él dijo «dejalo en 12000». Sin esto la app le seguía reclamando $200.
 */
function pagoSaldado(texto) {
  return /^(completo|saldado|dado por completo|no se reclama)/.test(String(texto || '').trim().toLowerCase());
}

// «a las» solo delante de una hora («19:00», «9», «9.30 h»). Una franja escrita
// («después de las 9») salía «HOY a las después de las 9» (22/10).
function aLaHora(hora) {
  if (!hora) return '';
  return /^\d{1,2}(?:[:.]\d{2})?\s*(?:h|hs)?$/i.test(hora) ? ' a las ' + hora : ', ' + hora;
}

/**
 * El formulario del curso carga el monto ANTES de que la persona pague. Con Mercado
 * Pago, «sin verificar» y sin comprobante, todavía no hay ningún pago (26/12: la app
 * sumaba esos $ 12.200 a lo cobrado y le pedía a Leo que dijera «entró»). Cuando
 * paga, la fila pasa a tener comprobante o «Verificado» y vuelve a contar.
 * Una transferencia sin comprobante no entra acá: esa puede estar hecha.
 */
function anotadoSinPagar(f) {
  var medio = String(f.medioPago || '');
  return /mercado\s*pago/i.test(medio) && !/GC-\d+/i.test(medio) && !String(f.comprobante || '').trim() &&
    /^sin verificar/i.test(String(f.verificado || '').trim()) && !/duplicad/i.test(f.verificado);
}

function evaluarPago(f, ed) {
  var p = {
    nombre: f.nombre, email: f.email, celular: f.celular, horario: f.horario,
    whatsapp: paraWhatsapp(f.celular),
    medioPago: f.medioPago, comprobante: f.comprobante, montoTexto: f.montoTexto,
    fecha: f.fecha, hoja: f.hoja, fila: f.fila, verificado: f.verificado,
    restriccion: f.restriccion || '',
    anotadoEl: fechaDeInscripcion(f.fecha),
    esTikzet: /tikzet/i.test(f.medioPago + ' ' + f.comprobante),
    idPago: idDePago(f.comprobante)
  };

  var monto = parsearMonto(f.montoTexto);
  p.monto = monto;
  // Lo que dice la pestaña de inscriptos. p.monto puede crecer después con las
  // cuotas; el aviso de precio viejo tiene que mirar este, el de la inscripción.
  p.primerPago = monto;
  p.saldo = 0;

  if (monto && anotadoSinPagar(f)) {
    p.monto = p.primerPago = null;
    p.estadoPago = 'sin_pago';
    p.nota = 'Se anotó con tarjeta, falta que pague';
    return p;
  }

  if (monto === null || monto === 0) {
    // Un invitado de Leo no paga: con «0» en el monto salía «El monto no se
    // entiende» (22/10). Tiene que decir que es invitado en el nombre, el
    // comprobante o el medio de pago; un «0» solo sigue yendo a revisar.
    if (esInvitado(f)) {
      p.estadoPago = 'cubierto';
      p.nota = 'Invitado, sin cargo';
    } else if (usaPagoAFavor(f)) {
      // Pagó antes algo que no se hizo y lo usa acá (24/10: un taller de mayo
      // que se suspendió). Lo que pagó no está en ninguna pestaña: no se suma.
      p.estadoPago = 'cubierto';
      p.nota = 'Usa un pago a favor';
      p.aFavor = true;
    } else if (estaCubiertoPorOtro(f)) {
      p.estadoPago = 'cubierto';
      p.nota = 'Lo cubre otro pago';
    } else if (f.montoTexto) {
      p.estadoPago = 'revisar';
      p.nota = 'El monto no se entiende: "' + f.montoTexto + '"';
    } else {
      p.estadoPago = 'sin_pago';
      p.nota = 'Sin pago cargado';
    }
    return p;
  }

  // En el curso no hay otra red: detectarMontosRaros solo mira talleres. Un monto
  // que no puede ser ni una seña es algo que se leyó mal, y tratarlo como seña
  // inventa una deuda de casi el total.
  // Una gift card que cubre una parte del curso (formulario del curso, 9/11):
  // H tiene lo que cubre, que puede ser menos que una seña. No es un monto mal
  // leído: va a la cuenta del curso y queda debiendo el resto.
  var giftParcial = /c[oó]digo\s+GC-\d+.*cubre una parte/i.test(f.medioPago || '');
  if (ed.esCurso && monto < PRECIOS.cursoMinimo && !giftParcial) {
    p.estadoPago = 'revisar';
    p.nota = 'Monto demasiado chico para el curso: "' + f.montoTexto + '"';
    return p;
  }

  if (ed.esCurso) {
    cuentaDelCurso(p, monto, 0);
  } else {
    // Talleres: el precio varía por edición (Tikzet cobra distinto), así que
    // no se calcula deuda. Si hay plata cargada, se da por pago.
    p.estadoPago = 'completo';
  }

  // Él mismo marcó que ese pago no está verificado: no se le puede dar por bueno.
  // El monto sigue sumando al cobrado (es lo que dice la planilla), pero sale
  // una alerta con la plata que está en duda.
  if (pagoDesmentido(f.verificado)) {
    p.estadoPago = 'revisar';
    p.enDuda = p.monto;
    // Corto: en Plata salía entera la nota de la columna (14/11). La nota sigue
    // en el detalle del aviso rojo.
    p.nota = /duplicad/i.test(f.verificado) ? 'Posible pago duplicado, sin verificar' : 'Pago sin verificar en el banco';
  }
  return p;
}

/**
 * Cuánto le falta a alguien del curso, según lo que ya pagó en total.
 *
 *  - $12.200 o más: pagó el curso entero (el pago bonificado, o las cuotas).
 *  - Un plan acordado en "Pagos en cuotas" (cuotas pendientes con su monto
 *    escrito): le falta lo que dice el plan. Pasa cuando se arregla distinto,
 *    como una seña y dos cuotas de otro monto.
 *  - Múltiplo exacto de la cuota: paga por mes, le faltan las cuotas que quedan.
 *  - Cualquier otro monto es una seña: le falta hasta el pago bonificado.
 */
function cuentaDelCurso(p, cobrado, porVenir) {
  p.saldo = 0;
  delete p.cuotasHechas;
  if (cobrado >= PRECIOS.cursoTotal) {
    p.estadoPago = 'completo';
    delete p.nota;
    return;
  }
  // Leo, 17/12: quien dejó de pagar el curso y dijo que no va a pagar sale de lo
  // que falta cobrar. Se marca en «pago verificado» (Incobrable …); lo que ya
  // pagó sigue sumando al cobrado.
  if (/^incobrable/i.test(String(p.verificado || '').trim())) {
    p.estadoPago = 'incobrable';
    p.nota = 'Incobrable: no va a pagar lo que falta («' + String(p.verificado).trim() + '»)';
    return;
  }
  if (pagoSaldado(p.verificado)) {
    p.estadoPago = 'completo';
    p.nota = 'Dado por completo («' + String(p.verificado).trim() + '» en pago verificado)';
    return;
  }
  p.estadoPago = 'parcial';
  if (porVenir > 0) {
    p.saldo = porVenir;
    p.nota = 'Paga con un plan acordado, le falta ' + plata(p.saldo);
  } else if (cobrado % PRECIOS.cursoCuota === 0) {
    var hechas = cobrado / PRECIOS.cursoCuota;
    p.cuotasHechas = hechas;
    p.saldo = PRECIOS.cursoCuota * (PRECIOS.cursoMeses - hechas);
    p.nota = 'Pagó ' + hechas + ' de ' + PRECIOS.cursoMeses + ' cuotas, le falta ' + plata(p.saldo);
  } else {
    p.saldo = PRECIOS.cursoTotal - cobrado;
    p.nota = 'Seña, le falta ' + plata(p.saldo);
  }
}

/**
 * El medio de pago en una palabra. La celda se escribe a mano y trae números de
 * cuenta y de operación («transferencia BROU a BROU (cuenta 000…)»): no viajan.
 */
function medioCorto(texto) {
  var t = normalizarNombre(texto);
  return /tikzet/.test(t) ? 'Tikzet' : /mercado ?pago/.test(t) ? 'Mercado Pago' : /transf/.test(t) ? 'Transferencia'
    : /\boca\b/.test(t) ? 'OCA' : /abitab|redpagos/.test(t) ? 'Abitab o RedPagos' : /efectivo/.test(t) ? 'Efectivo'
    : /debito|posnet|tarjeta/.test(t) ? 'Tarjeta' : '';
}

/** La seña de un grupo en pie que todavía no se vio en el banco. */
function senaPorConfirmar(g) {
  return g.senaSinVerificar && ['cancelado', 'descartado', 'cobrado'].indexOf(g.estado) === -1;
}

var DIAS_QUE_ENTRO = 7;

/**
 * Lo que Leo pregunta en los chats (Análisis, 26/12): qué entró en los últimos 7
 * días y qué espera que él diga «entró». Una fila por pago, lo más nuevo primero.
 *
 * El día es el que tiene la planilla: en un inscripto, el de la inscripción; en una
 * cuota, el del pago; en un regalo, el de la compra. Las señas de grupos no tienen
 * columna con el día: están en «falta confirmar» y no en «entró».
 * No se cuenta dos veces: quien usó un regalo ya figura en el regalo, y la cuota 1
 * es el pago de la inscripción.
 */
function movimientosDePlata(filas, ediciones, cuotas, gift, eventos, hoy) {
  var dia0 = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate());
  var hace = function (dma) { var f = fechaDeDia_(dma); return f ? Math.round((dia0 - f) / 86400000) : null; };
  var reciente = function (dma) { var n = hace(dma); return n !== null && n >= 0 && n < DIAS_QUE_ENTRO; };
  var entro = [], falta = [];
  ediciones.forEach(function (ed) {
    ed.personas.forEach(function (p) {
      var crudo = String(p.medioPago || '') + ' ' + String(p.comprobante || '');
      if (!p.primerPago || /\bGC-\d+/i.test(crudo) || /^anulad/i.test(String(p.verificado || '').trim())) return;
      var x = { nombre: p.nombre, monto: p.primerPago, dia: p.anotadoEl || '', medio: medioCorto(p.medioPago), que: ed.titulo };
      // «Rechazada» no espera un «entró»: ya se sabe que no.
      if (/^rechazad/i.test(String(p.verificado || '').trim())) return;
      if (p.enDuda) { falta.push(x); return; }
      if (!reciente(p.anotadoEl)) return;
      // Una transferencia sin nada en «pago verificado» todavía no la vio nadie. Las de
      // Tikzet y Mercado Pago las confirma el sistema.
      if (x.medio === 'Transferencia' && !String(p.verificado || '').trim()) falta.push(x); else entro.push(x);
    });
  });
  (cuotas || []).forEach(function (c) {
    if (c.pagada && c.numero > 1 && c.monto && reciente(c.pagadaEl)) {
      entro.push({ nombre: c.nombre, monto: c.monto, dia: c.pagadaEl, medio: c.medio, que: 'Cuota ' + c.numero + ' del curso' });
    }
  });
  (gift || []).forEach(function (g) {
    if (g.anulada || g.deLaCasa || !g.monto) return;
    var x = { nombre: g.deQuien || g.nombre, monto: g.monto, dia: g.comprada, medio: '', que: ('Regalo ' + g.codigo).trim() };
    if (g.pendiente) falta.push(x); else if (reciente(g.comprada)) entro.push(x);
  });
  (eventos || []).forEach(function (g) {
    if (!senaPorConfirmar(g)) return;
    falta.push({ nombre: g.grupo, monto: g.sena, dia: '', medio: '', que: 'Seña del grupo' });
  });
  var nuevoPrimero = function (a, b) { var x = hace(a.dia), y = hace(b.dia); return (x === null ? 1e6 : x) - (y === null ? 1e6 : y); };
  return { dias: DIAS_QUE_ENTRO, entro: entro.sort(nuevoPrimero), falta: falta.sort(nuevoPrimero) };
}

/** Lo que cuesta un tapeo. Para saber si una gift card de «Otro monto» son tapeos justos. */
var PRECIO_TAPEO = 2600;

/**
 * Lugares de tapeo ya pagos y sin fecha: gift cards libres y créditos. La regla es la
 * de cupo_tapeo() en vigilar_canje.py (Tarjetas de regalo, 26/12). Si cambia una,
 * cambia la otra: son el mismo número en dos lugares.
 */
function lugaresDeTapeo(ediciones, filas, gift, hoy) {
  var dia0 = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate());
  var abiertas = ediciones.filter(function (e) {
    return /tapeo/i.test(e.actividad + ' ' + e.edicion) && !e.fechaEsMes && e.fecha && e.abierta && !e.cancelada &&
           e.cupo !== null && new Date(e.fecha) >= dia0;
  });
  var deRegalos = (gift || []).reduce(function (n, g) {
    if (!/^libre$/i.test(String(g.estado || '').trim())) return n;
    var act = String(g.actividad || '').toLowerCase();
    if (act.indexOf('tapeo') !== -1) return n + (act.indexOf('para dos') !== -1 ? 2 : 1);
    return n + (act.indexOf('otro monto') !== -1 && g.monto > 0 && g.monto % PRECIO_TAPEO === 0 ? g.monto / PRECIO_TAPEO : 0);
  }, 0);
  var creditos = (filas || []).filter(function (f) {
    return /tapeo/i.test(f.actividad) && /^cr[eé]dito/i.test(String(f.edicion || '').trim());
  }).length;
  var quedan = abiertas.reduce(function (n, e) { return n + Math.max(e.quedan || 0, 0); }, 0);
  // Para vender: los que quedan menos los ya pagos sin fecha, que van a ocupar alguno (29/12).
  return { fechas: abiertas.length, quedan: quedan, sinFecha: deRegalos + creditos,
           paraVender: Math.max(quedan - deRegalos - creditos, 0), ids: abiertas.map(function (e) { return e.id; }) };
}

/**
 * Pestaña "Pagos en cuotas": una fila por cuota de cada alumna del curso. En la
 * pestaña de inscriptos queda solo el primer pago; las cuotas siguientes se
 * anotan acá. Hasta el 23/9 la app no la leía, y a quien ya había pagado la
 * segunda cuota le seguía marcando la deuda como si no.
 *
 * Se toma solo lo que hace falta para la cuenta. Comprobante, medio y
 * observaciones traen números de cuenta y de operación, y no salen de acá. De
 * Observaciones se saca únicamente la fecha de vencimiento ("VENCE EL 29/09/2026").
 */
function leerCuotas(filas) {
  return porEncabezado(filas).map(function (o) {
    var tomadas = {};
    var marcar = function (r) { if (r.clave) tomadas[r.clave] = true; return r.valor; };
    var nombre = marcar(campoConClave(o, ['alumno', 'alumna', 'nombre'], tomadas));
    var correo = marcar(campoConClave(o, ['email', 'mail', 'correo'], tomadas));
    var numero = marcar(campoConClave(o, ['cuota'], tomadas));
    var monto  = marcar(campoConClave(o, ['monto', 'importe'], tomadas));
    var estado = marcar(campoConClave(o, ['estado'], tomadas));
    var obs    = marcar(campoConClave(o, ['observaciones', 'notas', 'nota'], tomadas));
    var vence  = String(obs || '').match(/vence\S*\s+(?:el\s+)?(\d{1,2}\/\d{1,2}\/\d{4})/i);
    return {
      nombre: nombre,
      email: String(correo || '').trim().toLowerCase(),
      numero: parsearMonto(numero),
      monto: parsearMonto(monto),
      pagada: /^pagad[ao]/i.test(String(estado || '').trim()),
      pendiente: /^pendiente/i.test(String(estado || '').trim()),
      vence: vence ? fechaDeInscripcion(vence[1]) : venceEnMes(obs),
      pagadaEl: fechaDeInscripcion(marcar(campoConClave(o, ['fecha de pago', 'fecha pago'], {}))) || '',
      medio: medioCorto(marcar(campoConClave(o, ['medio'], {}))),
      fila: o._fila,
      ligada: false
    };
  }).filter(function (c) { return c.nombre || c.email; });
}

/**
 * Suma a cada persona del curso las cuotas que tiene en "Pagos en cuotas".
 * Se liga por mail, que es lo que no cambia; por nombre solo si a alguna de las
 * dos filas le falta el mail. Una cuota pagada sin el monto escrito se cuenta
 * como una cuota común, y la nota lo dice.
 *
 * Deja p.monto como el total cobrado (es lo que suma a lo cobrado de la
 * edición) y, si hay una cuota por venir con fecha, p.proximaCuota.
 */
function aplicarCuotas(ed, cuotas) {
  if (!ed.esCurso || !cuotas || !cuotas.length) return;
  // Mails que usan dos o más personas de la edición (una pagó por las dos). Con
  // esos, el mail no dice de quién es la cuota: hasta el 30/9 a cada una se le
  // sumaba la de la otra, y quedaban "al día" debiendo una cuota.
  var usos = {};
  ed.personas.forEach(function (p) {
    var m = String(p.email || '').trim().toLowerCase();
    if (m) usos[m] = (usos[m] || 0) + 1;
  });
  ed.personas.forEach(function (p) {
    var mail = String(p.email || '').trim().toLowerCase();
    var suyas = cuotas.filter(function (c) {
      if (c.email && mail) {
        if (c.email !== mail) return false;
        return usos[mail] < 2 || mismaPersona(c.nombre, p.nombre);
      }
      return !!c.nombre && normalizarNombre(c.nombre) === normalizarNombre(p.nombre);
    });
    if (!suyas.length) return;
    suyas.forEach(function (c) { c.ligada = true; });

    // Él mismo la marcó como no verificada: eso manda sobre cualquier cuenta.
    if (p.enDuda) return;

    var pagadas = suyas.filter(function (c) { return c.pagada; });
    var porVenir = suyas.filter(function (c) { return c.pendiente; });
    var sinMonto = pagadas.filter(function (c) { return !c.monto; }).length;
    var cobrado = pagadas.length
      ? pagadas.reduce(function (a, c) { return a + (c.monto || PRECIOS.cursoCuota); }, 0)
      : (p.monto || 0);   // todavía ninguna cuota pagada anotada: vale la inscripción

    p.monto = cobrado;
    p.cuotasPagadas = pagadas.length;
    var plan = porVenir.filter(function (c) { return c.monto; });
    cuentaDelCurso(p, cobrado, plan.reduce(function (a, c) { return a + c.monto; }, 0));
    if (plan.length) p.planCuotas = plan.map(function (c) { return { monto: c.monto, vence: c.vence }; });
    if (sinMonto) {
      p.aclaracion = ' (' + sinMonto + (sinMonto === 1 ? ' cuota pagada sin el monto escrito, se cuenta' :
        ' cuotas pagadas sin el monto escrito, se cuentan') + ' de ' + plata(PRECIOS.cursoCuota) + ')';
      // Para separarLoQueNoVencio, que arma la nota de nuevo con frases enteras.
      p.aclaracionSuelta = p.aclaracion.slice(2, -1);
      if (p.nota) p.nota += p.aclaracion;
    }

    var proxima = porVenir.filter(function (c) { return c.vence; })
      .sort(function (a, b) { return fechaOrdenable(a.vence) < fechaOrdenable(b.vence) ? -1 : 1; })[0];
    if (proxima && p.estadoPago === 'parcial') {
      p.proximaCuota = { numero: proxima.numero, monto: proxima.monto, vence: proxima.vence };
    }
  });

  // El curso ya empezó y cerró la inscripción, pero se siguen cobrando cuotas:
  // tiene que seguir apareciendo en lo que falta cobrar. Solo cuenta a quien
  // figura en "Pagos en cuotas": del resto de una edición vieja no se sabe si
  // pagó por otro lado, y listarlos a todos como deudores sería ruido.
  if (!ed.vigente) {
    var enCuotas = ed.personas.filter(function (p) { return p.cuotasPagadas !== undefined && p.saldo > 0; });
    if (enCuotas.length) ed.cobrando = true;
  }
}

/**
 * Si dos nombres son de la misma persona: iguales sin acentos ni mayúsculas, o
 * uno con todas las palabras del otro ("Sara Gómez" / "Sara Gómez Ruiz"). Con
 * una sola palabra no alcanza: "Sara" puede ser cualquiera.
 */
function mismaPersona(a, b) {
  var x = normalizarNombre(a), y = normalizarNombre(b);
  if (!x || !y) return false;
  if (x === y) return true;
  var corto = x.length <= y.length ? x : y, largo = corto === x ? y : x;
  var palabras = corto.split(' ');
  if (palabras.length < 2) return false;
  var del_largo = largo.split(' ');
  return palabras.every(function (w) { return del_largo.indexOf(w) !== -1; });
}

var NOMBRES_MES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto',
  'septiembre', 'octubre', 'noviembre', 'diciembre'];

/**
 * El 1.º del mes en que empezó el curso. Las ediciones nuevas lo dicen en el
 * nombre ("Octubre 2026"); las de agosto no ("Martes 19-21h"), pero su pestaña
 * sí: "Inscriptos Agosto 2026". null si no se puede saber.
 */
/**
 * Ediciones del curso cuyo nombre no dice cuándo empezaron. Desde octubre el
 * nombre lleva el mes ("Octubre 2026"), pero las de agosto se llaman por el
 * grupo. Antes el mes salía solo del nombre de su pestaña ("Inscriptos Agosto
 * 2026"): al archivar esa pestaña se perdía y el cálculo de cuotas les exigía
 * las tres. Una edición nueva sin mes en el nombre se agrega acá.
 */
var INICIO_DE_EDICIONES_SIN_FECHA = {
  'curso de cocina — martes 19-21h': '2026-08',
  'curso de cocina — miercoles 10-12h': '2026-08',
  'curso de cocina — sabados quincenal': '2026-08'
};

function inicioDelCurso(ed) {
  if (ed.inicio) {
    var i = new Date(ed.inicio);
    return new Date(i.getFullYear(), i.getMonth(), 1);
  }
  var fijo = INICIO_DE_EDICIONES_SIN_FECHA[normalizarNombre(ed.edicion)];
  if (fijo) return new Date(Number(fijo.slice(0, 4)), Number(fijo.slice(5, 7)) - 1, 1);
  var m = String((ed.regla && ed.regla.hoja) || '').toLowerCase()
    .match(/(enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|setiembre|octubre|noviembre|diciembre)\s+(\d{4})/);
  return m ? new Date(Number(m[2]), MESES[m[1]], 1) : null;
}

/**
 * Cuántas cuotas tendría que haber pagado hoy quien paga por mes: una por cada
 * mes de curso que ya empezó. La primera se paga al inscribirse, así que antes
 * de que arranque ya es una. Sin saber cuándo empezó, se exigen todas: mejor
 * mostrar una deuda de más que esconder una.
 */
function cuotasExigibles(ed, hoy) {
  var ini = inicioDelCurso(ed);
  if (!ini) return PRECIOS.cursoMeses;
  var meses = (hoy.getFullYear() - ini.getFullYear()) * 12 + hoy.getMonth() - ini.getMonth();
  return Math.max(1, Math.min(PRECIOS.cursoMeses, meses + 1));
}

/**
 * Separa lo que ya venció de lo que se paga más adelante.
 *
 * Quien paga por mes paga la segunda cuota en su segundo mes de curso: en
 * septiembre, alguien del curso de octubre con la primera cuota paga está al
 * día. Hasta el 29/9 la app lo ponía en "Falta que paguen" con $ 9.600 y una
 * alerta, como si debiera. Ahora queda "al_dia", y lo que falta pagar más
 * adelante va en p.falta, aparte de p.saldo (lo vencido).
 *
 * Con un plan acordado, mandan las fechas del plan: vence lo que tiene fecha de
 * hoy o anterior, y lo que no tiene fecha (no se sabe cuándo, así que se
 * cobra). Una seña sin plan se sigue debiendo entera: no hay cuotas de por medio.
 */
function separarLoQueNoVencio(ed, hoy) {
  if (!ed.esCurso) return;
  var dd = function (n) { return (n < 10 ? '0' : '') + n; };
  var hoyOrdenable = hoy.getFullYear() + '-' + dd(hoy.getMonth() + 1) + '-' + dd(hoy.getDate());
  var ini = inicioDelCurso(ed);
  ed.personas.forEach(function (p) {
    if (p.estadoPago !== 'parcial') return;
    var falta = p.saldo, vencido, cuando, queToca;
    var mesDe = function (n) { return ini ? NOMBRES_MES[(ini.getMonth() + n) % 12] : ''; };
    if (p.planCuotas) {
      vencido = p.planCuotas.filter(function (c) { return !c.vence || fechaOrdenable(c.vence) <= hoyOrdenable; })
        .reduce(function (a, c) { return a + c.monto; }, 0);
      var prox = p.proximaCuota;
      var venceHoy = prox && fechaOrdenable(prox.vence) === hoyOrdenable;
      cuando = prox ? 'la próxima vence el ' + prox.vence.slice(0, 5) : '';
      queToca = plata(vencido) + (venceHoy ? ', que vence hoy' : '');
    } else if (p.cuotasHechas !== undefined) {
      var atrasadas = Math.max(0, cuotasExigibles(ed, hoy) - p.cuotasHechas);
      vencido = atrasadas * PRECIOS.cursoCuota;
      cuando = ini ? 'la próxima es en ' + mesDe(p.cuotasHechas) : '';
      queToca = (atrasadas === 1 && ini ? 'la cuota de ' + mesDe(p.cuotasHechas) : atrasadas + ' cuotas') +
        ' (' + plata(vencido) + ')';
    } else {
      return;
    }
    p.falta = falta;
    p.saldo = vencido;
    var cuenta = p.planCuotas ? 'Paga con un plan acordado' :
      'Pagó ' + p.cuotasHechas + ' de ' + PRECIOS.cursoMeses + ' cuotas';
    var total = 'En total faltan ' + plata(falta) + '.';
    if (!vencido) {
      p.estadoPago = 'al_dia';
      p.nota = cuenta + ', está al día' + (cuando ? '; ' + cuando : '') + '. ' + total;
    } else {
      p.nota = cuenta + '; le toca pagar ' + queToca + '.' + (falta > vencido ? ' ' + total : '');
    }
    if (p.aclaracionSuelta) {
      p.nota += ' ' + p.aclaracionSuelta.charAt(0).toUpperCase() + p.aclaracionSuelta.slice(1) + '.';
    }
  });
}

/** "29/09/2026" -> "2026-09-29", para poder comparar fechas como texto. */
function fechaOrdenable(dma) {
  var m = String(dma || '').match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  return m ? m[3] + '-' + m[2] + '-' + m[1] : '9999';
}

/**
 * Recaudado y saldo de la edición. No deduplica montos automáticamente: si el
 * mismo comprobante aparece en varias filas CON monto, se avisa aparte en vez
 * de decidir por cuenta propia si fue un pago o cuatro.
 */
function calcularPlata(ed) {
  ed.recaudado = ed.personas.reduce(function (acc, p) { return acc + (p.monto || 0); }, 0);
  ed.saldo = ed.personas.reduce(function (acc, p) { return acc + (p.saldo || 0); }, 0);
  // Cuotas que todavía no vencieron: no es deuda, pero es plata que va a entrar.
  ed.porVencer = ed.personas.reduce(function (acc, p) {
    return acc + (p.falta ? p.falta - (p.saldo || 0) : 0);
  }, 0);

  var porId = {};
  ed.personas.forEach(function (p) {
    if (!p.idPago || !p.monto) return;
    (porId[p.idPago] = porId[p.idPago] || []).push(p);
  });
  ed.pagosCompartidos = Object.keys(porId)
    .filter(function (k) { return porId[k].length > 1; })
    .map(function (k) {
      return {
        comprobante: k,
        cuanto: porId[k].reduce(function (a, p) { return a + p.monto; }, 0),
        quienes: porId[k].map(function (p) { return p.nombre; })
      };
    });

  ed.pendientes = ed.personas.filter(function (p) {
    return p.estadoPago === 'parcial' || p.estadoPago === 'sin_pago' || p.estadoPago === 'revisar';
  });

  // Edición del curso que ya empezó: lo que falta cobrar es solo lo de quien
  // figura en "Pagos en cuotas" (ver aplicarCuotas).
  if (ed.cobrando) {
    ed.pendientes = ed.pendientes.filter(function (p) { return p.cuotasPagadas !== undefined && p.saldo > 0; });
    ed.saldo = ed.pendientes.reduce(function (acc, p) { return acc + (p.saldo || 0); }, 0);
    ed.porVencer = ed.personas.reduce(function (acc, p) {
      return acc + (p.cuotasPagadas !== undefined && p.falta ? p.falta - (p.saldo || 0) : 0);
    }, 0);
  }
}


/* ======================================================================
   5. ALERTAS — solo lo que necesita que alguien haga algo
   ====================================================================== */

/**
 * El precio del curso es el único número escrito a mano en toda la app
 * (PRECIOS). Si algún día cambia y nadie toca el código, los saldos quedan mal
 * en silencio: la app diría que falta plata que ya está paga, o al revés.
 *
 * Esto no adivina el precio nuevo ni lo usa para calcular: mira lo que está
 * pagando la gente y avisa si ya no se parece a lo que dice el código.
 */
function revisarPrecioDelCurso(ediciones) {
  var montos = [];
  ediciones.forEach(function (ed) {
    if (!ed.esCurso || !ed.vigente) return;
    // El pago de la inscripción, no el total: con las cuotas sumadas, tres
    // personas que van por la segunda cuota ($9.600) parecían un precio nuevo.
    ed.personas.forEach(function (p) { if (p.primerPago) montos.push(p.primerPago); });
  });
  if (montos.length < 3) return null;   // con dos pagos no hay nada que concluir

  var frecuente = masFrecuente(montos);
  if (!frecuente || frecuente.veces < 3) return null;
  if (frecuente.valor === PRECIOS.cursoTotal || frecuente.valor === PRECIOS.cursoCuota) return null;

  return {
    nivel: 'alta', tipo: 'precio_viejo', edicion: '',
    texto: 'El precio del curso que usa la app quedó viejo',
    detalle: 'La mayoría está pagando ' + plata(frecuente.valor) + ' (' + frecuente.veces + ' de ' +
             montos.length + ' pagos), pero la app calcula las deudas contra ' + plata(PRECIOS.cursoTotal) +
             '. Mientras siga así, lo que falta cobrar está mal. Hay que actualizar PRECIOS en el código.'
  };
}

/**
 * Un monto muchísimo más chico que el resto de su taller. No se puede saber el
 * precio de un taller (varía por edición, y hay quien paga por dos o por
 * cuatro), así que no se calcula deuda: solo se avisa de lo que no puede ser
 * un pago de verdad, como $433 en un taller donde todos pagan miles.
 */
function detectarMontosRaros(ediciones) {
  var alertas = [];
  ediciones.forEach(function (ed) {
    if (ed.esCurso || !ed.vigente) return;
    var montos = ed.personas.map(function (p) { return p.monto; }).filter(function (m) { return m; });
    if (montos.length < 4) return;      // sin varios pagos no hay con qué comparar
    var corte = mediana(montos) / 3;
    ed.personas.forEach(function (p) {
      if (!p.monto || p.monto >= corte) return;
      alertas.push({
        nivel: 'media', tipo: 'monto_raro', edicion: ed.edicion,
        texto: p.nombre + ': ' + plata(p.monto) + ' es muy poco para este taller',
        detalle: 'El resto de "' + ed.edicion + '" paga alrededor de ' + plata(mediana(montos)) +
                 '. Está en ' + p.hoja + ', fila ' + p.fila + '. Suma al cobrado como si fuera un pago entero.'
      });
    });
  });
  return alertas;
}

function masFrecuente(nums) {
  var cuenta = {}, mejor = null;
  nums.forEach(function (n) {
    cuenta[n] = (cuenta[n] || 0) + 1;
    if (!mejor || cuenta[n] > mejor.veces) mejor = { valor: Number(n), veces: cuenta[n] };
  });
  return mejor;
}

function mediana(nums) {
  var o = nums.slice().sort(function (a, b) { return a - b; });
  var m = Math.floor(o.length / 2);
  return o.length % 2 ? o[m] : (o[m - 1] + o[m]) / 2;
}

function detectarAlertas(todasLasEdiciones, filas, usadas, hoy, duplicadas, esperaGlobal, giftGlobal, cuotas, sinMes, visitas, recordatorios, eventos) {
  var alertas = [];
  // Una edición que ya pasó no se arregla: alertar sobre ella es solo ruido.
  var ediciones = todasLasEdiciones.filter(function (e) { return e.vigente; });
  var abiertas = ediciones;

  // a) El Panel dice un número y las filas dicen otro: alguna fórmula quedó mal.
  ediciones.forEach(function (ed) {
    if (!ed.regla) {
      alertas.push({
        nivel: 'alta', tipo: 'formula', edicion: ed.edicion,
        texto: 'No se pudo leer cómo cuenta "' + ed.edicion + '"',
        detalle: 'Fila ' + ed.filaPanel + ' del Panel, columna Anotados: ' +
                 (ed.motivoFormula || 'no tiene el formato esperado.') +
                 ' Mientras esté así, la app no puede mostrar la gente de esta edición.'
      });
      return;
    }
    // La pestaña va primero: con el nombre mal escrito la celda también da #REF!,
    // y la causa es una sola. Dos alertas por lo mismo confunden.
    if (ed.pestanaInexistente) {
      alertas.push({
        nivel: 'alta', tipo: 'pestana_inexistente', edicion: ed.edicion,
        texto: '"' + ed.edicion + '" cuenta en una pestaña que no existe',
        detalle: 'La fórmula de la fila ' + ed.filaPanel + ' del Panel cuenta en "' + ed.regla.hoja +
                 '", y esa pestaña no está en la planilla. Revisá cómo está escrito el nombre. ' +
                 'Mientras tanto la app no puede mostrar la gente de esta edición ni cuántos lugares quedan.'
      });
      return;
    }
    if (ed.anotadosIlegible) {
      alertas.push({
        nivel: 'alta', tipo: 'anotados_ilegible', edicion: ed.edicion,
        texto: ed.edicion + ': la celda Anotados del Panel no tiene un número',
        detalle: 'Fila ' + ed.filaPanel + ' del Panel: la celda Anotados ' +
                 (ed.anotadosIlegible === '(vacía)' ? 'está vacía' : 'dice ' + ed.anotadosIlegible) +
                 '. La app muestra ' + ed.anotados + ', que son las filas que encontró para esta edición.'
      });
      return;
    }
    if (ed.personas.length !== ed.anotados) {
      alertas.push({
        nivel: 'alta', tipo: 'descuadre', edicion: ed.edicion,
        texto: ed.edicion + ': el Panel dice ' + ed.anotados + ' y hay ' + ed.personas.length + ' fila' + (ed.personas.length === 1 ? '' : 's'),
        detalle: 'Los dos números salen de la misma planilla, así que uno de los dos está mal. Mirá la fila ' + ed.filaPanel + ' del Panel.'
      });
    }
  });

  // a-bis) Dos filas del Panel se pelean por la misma persona.
  (duplicadas || []).forEach(function (d) {
    alertas.push({
      nivel: 'alta', tipo: 'doble_conteo', edicion: d.edicion,
      texto: (d.fila.nombre || 'Una fila sin nombre') + ' cae en dos ediciones a la vez',
      detalle: 'Cuenta en "' + d.ya + '" y también en "' + d.edicion + '". Se la contó una sola vez, ' +
               'en la primera. Dos filas del Panel están usando la misma regla — revisá la columna Anotados.'
    });
  });

  // a-ter) El Panel llegó al tope que se lee: de acá en más, una edición nueva
  // no aparecería y nadie se enteraría. Mejor avisar antes de que pase.
  if (filas.panelLleno) {
    alertas.push({
      nivel: 'alta', tipo: 'panel_lleno', edicion: '',
      texto: 'El Panel llegó a la fila ' + FILAS_PANEL,
      detalle: 'La app lee hasta ahí. Si agregás más ediciones, no las va a mostrar. ' +
               'Hay que subir FILAS_PANEL en el código.'
    });
  }

  // a-quater) Las columnas del Panel no están donde la app las lee.
  var panelRaro = filas.panelColumnas || [];
  if (panelRaro.length) {
    alertas.push({
      nivel: 'alta', tipo: 'panel_columnas', edicion: '',
      texto: 'Las columnas del Panel no están donde la app las busca',
      detalle: 'La app lee la Edición en la columna B, el Cupo en la C, los Anotados en la D y el Estado en la F. ' +
               panelRaro.map(function (r) {
                 return 'La ' + r.columna + ' tendría que decir "' + r.esperaba + '" y dice "' + (r.dice || '(vacía)') + '"';
               }).join('. ') +
               '. Si agregaste una columna, pasala a la derecha de Estado. Mientras tanto, lo que muestra la app puede estar mal.'
    });
  }

  // a-quinquies) Una pestaña de inscriptos sin alguna de sus columnas. Solo las
  // que tienen algo que ver con lo que viene: una pestaña vieja no se arregla.
  var hojasVigentes = {};
  ediciones.forEach(function (ed) { if (ed.regla) hojasVigentes[normalizarNombre(ed.regla.hoja)] = true; });
  (filas.columnasRaras || []).forEach(function (c) {
    if (!hojasVigentes[normalizarNombre(c.hoja)] && !estaVigente(c.hoja, false, hoy)) return;
    var plataEnJuego = c.faltan.indexOf('montoTexto') !== -1 || c.faltan.indexOf('verificado') !== -1;
    alertas.push({
      nivel: plataEnJuego ? 'alta' : 'media', tipo: 'columnas', edicion: '',
      texto: 'En "' + c.hoja + '" no encuentro la columna ' +
             c.faltan.map(function (k) { return NOMBRE_COLUMNA[k] || k; }).join(', '),
      detalle: 'La busco por el título de la fila 1. Como no está, la leo en su lugar de siempre, ' +
               'y puede ser la columna equivocada. Revisá los títulos de esa pestaña.'
    });
  });

  // a-sexies) El Cupo del Panel no es un número. La edición se muestra igual, con
  // su gente y su plata, pero no se sabe cuántos lugares quedan.
  ediciones.forEach(function (ed) {
    if (ed.cupo !== null) return;
    alertas.push({
      nivel: ed.abierta ? 'alta' : 'media', tipo: 'cupo_ilegible', edicion: ed.edicion,
      texto: ed.edicion + ': el Cupo no se entiende',
      detalle: 'Fila ' + ed.filaPanel + ' del Panel, columna Cupo: ' +
               (ed.cupoTexto ? 'dice "' + ed.cupoTexto + '"' : 'está vacía') +
               '. La gente y la plata se muestran igual, pero no se sabe cuántos lugares quedan.'
    });
  });

  // b) Sobrecupo. (Con el cupo sin cargar, quedan es null y null < 0 da false.)
  //    Solo antes de que empiece: Leo, 24/10, sobre el curso de octubre ya en
  //    marcha con uno de más, «el cartel rojo no tiene sentido». Ya no hay nada que hacer.
  var hoyCero = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate());
  ediciones.forEach(function (ed) {
    var empezo = ed.inicio && new Date(ed.inicio) < hoyCero;
    if (ed.quedan < 0 && !empezo) {
      alertas.push({
        nivel: ed.abierta ? 'alta' : 'media', tipo: 'sobrecupo', edicion: ed.edicion,
        texto: ed.edicion + ': hay ' + Math.abs(ed.quedan) + ' persona' + (Math.abs(ed.quedan) === 1 ? '' : 's') + ' de más',
        detalle: 'Cupo ' + ed.cupo + ', anotados ' + ed.anotados + '.'
      });
    }
  });

  // c) Curso: fila cuyo horario no cae en ningún grupo. Esa inscripción no la
  //    cuenta nadie y desaparece del cupo sin avisar.
  var gruposPorK = {};
  ediciones.forEach(function (ed) {
    if (!ed.regla || !ed.regla.criterioE) return;
    var k = normalizarNombre(ed.regla.hoja) + '||' + ed.regla.criterioK;
    (gruposPorK[k] = gruposPorK[k] || []).push(ed.regla.criterioE);
  });
  Object.keys(gruposPorK).forEach(function (k) {
    var partes = k.split('||');
    filas.forEach(function (f) {
      if (normalizarNombre(f.hoja) !== normalizarNombre(partes[0])) return;
      if (!coincideCriterio(f.edicion, partes[1])) return;
      if (esNoInscripta(f)) return;
      var entra = gruposPorK[k].some(function (c) { return coincideCriterio(f.horario, c); });
      if (!entra) {
        alertas.push({
          nivel: 'alta', tipo: 'sin_grupo', edicion: partes[1],
          texto: (f.nombre || 'Una fila sin nombre') + ' no cuenta en ningún grupo del curso',
          detalle: 'Su horario dice "' + (f.horario || '(vacío)') + '", que no coincide con ' + gruposPorK[k].join(' / ') + '. Está en ' + f.hoja + ', fila ' + f.fila + '. No suma al cupo de nadie.'
        });
      }
    });
  });

  // d) Filas que no pertenecen a ninguna edición del Panel.
  filas.forEach(function (f) {
    if (usadas[f.clave]) return;
    var intencional = PREFIJOS_INTENCIONALES.some(function (p) {
      return f.edicion.toLowerCase().indexOf(p.toLowerCase()) === 0;
    });
    if (intencional || !f.edicion || esFilaDePrueba(f) || esNoInscripta(f)) return;
    if (!estaVigente(f.hoja, false, hoy) && !estaVigente(f.edicion, false, hoy)) return;
    alertas.push({
      nivel: 'media', tipo: 'huerfana', edicion: f.edicion,
      // «(posible duplicado)» lo pone el formulario del curso (9/11): no es una
      // edición mal escrita, es alguien que puede haberse anotado dos veces.
      texto: (f.nombre || 'Una fila sin nombre') + (/posible duplicad/i.test(f.edicion)
        ? ': posible inscripción duplicada, no cuenta en el cupo' : ' no entra en ninguna edición del Panel'),
      detalle: 'Su Edición dice "' + f.edicion + '". Está en ' + f.hoja + ', fila ' + f.fila + '.'
    });
  });

  // e) Mismo comprobante cargado con monto en varias filas: puede estar
  //    inflando el recaudado (o puede ser un pago grupal bien cargado).
  ediciones.forEach(function (ed) {
    ed.pagosCompartidos.forEach(function (pc) {
      alertas.push({
        nivel: 'media', tipo: 'comprobante_repetido', edicion: ed.edicion,
        texto: 'El comprobante ' + pc.comprobante + ' está cargado ' + pc.quienes.length + ' veces con monto',
        detalle: 'Suma ' + plata(pc.cuanto) + ' entre ' + pc.quienes.join(', ') + '. Si fue un solo pago, el recaudado de "' + ed.edicion + '" está inflado.'
      });
    });
  });

  // f) Plata que falta en ediciones abiertas.
  abiertas.forEach(function (ed) {
    ed.pendientes.forEach(function (p) {
      // Un pago sin verificar ya tiene su aviso alto (f-quater): dos por lo
      // mismo, y uno con todo el texto de la columna, confunden (14/11).
      if (p.enDuda) return;
      alertas.push({
        nivel: p.estadoPago === 'revisar' ? 'media' : 'media',
        tipo: 'pago', edicion: ed.edicion,
        texto: p.nombre + ' — ' + p.nota,
        detalle: ed.edicion + (p.email ? ' · ' + p.email : '')
      });
    });
  });

  // f-bis) El precio del curso que usa la app dejó de coincidir con lo que paga
  //        la gente, y los saldos calculados están mal.
  var precio = revisarPrecioDelCurso(todasLasEdiciones);
  if (precio) alertas.push(precio);

  // f-ter) Montos que no pueden ser un pago de verdad.
  detectarMontosRaros(ediciones).forEach(function (a) { alertas.push(a); });

  // f-quater) Pagos que él mismo marcó como no verificados y siguen sumando al cobrado.
  ediciones.forEach(function (ed) {
    ed.personas.forEach(function (p) {
      if (!p.enDuda) return;
      alertas.push({
        nivel: 'alta', tipo: 'sin_verificar', edicion: ed.edicion,
        // El monto va en el detalle, no en el texto: el texto se muestra en la
        // portada y ahí no se muestra plata.
        // «sin verificar — posible duplicado de la fila N» (formulario del curso,
        // 9/11): no es un pago más por confirmar, puede ser el mismo dos veces.
        // Leo, 18/12: veía en rojo «hay un pago sin verificar» y no entendía qué era.
        // Dice qué falta y cómo se va.
        // «Pendiente de aprobación» y «Rechazada en Tikzet» los escribe el Check (20/12):
        // el cartel dice qué falta en cada caso.
        texto: p.nombre + (/duplicad/i.test(p.verificado) ? ': posible pago duplicado, sin verificar'
          : /^rechazad/i.test(String(p.verificado).trim()) ? ': su inscripción figura rechazada — revisar'
          : /aprobaci|tikzet/i.test(p.verificado) ? ': falta aprobar su inscripción en Tikzet'
          : ': falta confirmar su pago en el banco'),
        // Corto (14/11, Leo: «poné más corta la info de Mary»): la nota, la plata y dónde.
        detalle: plata(p.enDuda) + ' que ya suman a lo cobrado. En la planilla dice «' + p.verificado +
                 '» (columna «pago verificado», fila ' + p.fila + ' de ' + p.hoja + '). Cuando se vea en el banco, ' +
                 'se cambia por «Verificado» y el aviso se va.'
      });
    });
  });

  // f-quater-b) Señas de grupos sin verificar en el banco. Inscripciones, 26/10:
  //    la de un tapeo privado estaba así y Leo no la veía en la app. Se marca con
  //    «sin verificar» en el Comprobante (R) de «Eventos y empresas».
  (eventos || []).forEach(function (g) {
    if (!senaPorConfirmar(g)) return;
    alertas.push({
      nivel: 'alta', tipo: 'sin_verificar', edicion: '',
      texto: g.grupo + ': la seña está sin verificar en el banco',
      detalle: (g.sena ? 'Seña de ' + plata(g.sena) + '. ' : '') + 'Cuando la veas en el banco, sacá «sin verificar» ' +
               'del Comprobante (columna R) de «' + HOJA_EVENTOS + '», fila ' + g.fila + '.'
    });
  });

  // f-quinquies) En Gift Cards no se encontró la columna del monto. La app no
  //              puede inventar el dato, pero sí decir qué columnas vio.
  if (giftGlobal && giftGlobal.faltaElMonto) {
    alertas.push({
      nivel: 'media', tipo: 'gift_sin_monto', edicion: '',
      texto: 'No sé cuánto valen las ' + giftGlobal.length + ' gift cards',
      detalle: 'En la pestaña "' + HOJA_GIFT + '" no encontré una columna con el importe. ' +
               'Las columnas que hay son: ' + (giftGlobal.columnas || []).join(', ') + '. ' +
               'Mientras tanto no se cuentan como plata cobrada por adelantado.'
    });
  }

  // f-sexies) Hay gente en la lista de espera pero la app no pudo leerla. Una
  //           lista vacía y una pestaña ilegible dan cero las dos: hay que
  //           poder distinguirlas.
  if (esperaGlobal && esperaGlobal.noSeSupoLeer) {
    alertas.push({
      nivel: 'alta', tipo: 'espera_ilegible', edicion: '',
      texto: 'Hay ' + esperaGlobal.filasEnLaPestana + ' en la lista de espera y no pude leer ninguna',
      detalle: 'En la pestaña "' + HOJA_ESPERA + '" no encontré ni nombre ni mail. ' +
               'Las columnas que hay son: ' + (esperaGlobal.columnas || []).join(', ') + '.'
    });
  }
  if (esperaGlobal && esperaGlobal.sinColumnaEdicion) {
    alertas.push({
      nivel: 'media', tipo: 'espera_sin_edicion', edicion: '',
      texto: 'No sé qué está esperando la gente de la lista de espera',
      detalle: 'En la pestaña "' + HOJA_ESPERA + '" no encontré una columna que diga qué taller o curso ' +
               'quiere cada uno. Las columnas que hay son: ' + (esperaGlobal.columnas || []).join(', ') + '. ' +
               'Se muestran igual en Cupos, abajo de todo, pero no se pueden ligar a su edición.'
    });
  }

  // f-septies) La edición trae algo con forma de fecha que no se entiende.
  todasLasEdiciones.forEach(function (ed) {
    if (ed.fecha) return;
    if (!/\d{1,2}\/\d{1,2}\/\d{2,4}/.test(ed.edicion)) return;
    alertas.push({
      nivel: 'media', tipo: 'fecha_rara', edicion: ed.edicion,
      texto: 'No entiendo la fecha de "' + ed.edicion + '"',
      detalle: 'Fila ' + ed.filaPanel + ' del Panel. La fecha tiene que ir como 18/09/2026, con el ' +
               'año de cuatro cifras y un día que exista. Sin fecha, la edición solo aparece mientras ' +
               'esté marcada Abierto, y no muestra cuánto falta.'
    });
  });

  // f-octies-b) Una edición cancelada que todavía no pasó y tiene gente anotada:
  //             hay que pasarla a otro grupo (19/12, curso de febrero → marzo).
  todasLasEdiciones.forEach(function (ed) {
    if (!ed.cancelada || !ed.anotados) return;
    if (ed.fecha && new Date(ed.fecha) < new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate())) return;
    var n = ed.anotados;
    alertas.push({
      nivel: 'alta', tipo: 'cancelada_con_gente', edicion: ed.edicion,
      // Inscripciones, 19/12: que no parezca un error; la alumna está eligiendo grupo.
      texto: ed.edicion + ' (cancelado): ' + n + (n === 1 ? ' persona esperando' : ' personas esperando') +
             ' elegir su grupo nuevo',
      detalle: 'En el Panel (fila ' + ed.filaPanel + ') dice «' + ed.estado + '». Cuando elija' + (n === 1 ? '' : 'n') +
               ' y se pase' + (n === 1 ? '' : 'n') + ' a la planilla del grupo nuevo, el aviso se va solo. ' +
               'Hasta entonces, lo que pagó no se ve en Plata.'
    });
  });

  // f-octies) El Estado dice algo que no es Abierto ni Cerrado: la app lo toma
  //           como cerrado. Importa en lo que viene, y en las ediciones sin fecha,
  //           que dependen de estar Abiertas para aparecer.
  todasLasEdiciones.forEach(function (ed) {
    if (!ed.estadoRaro) return;
    // Por la fecha, no por vigente: una cerrada sin gente ya no es vigente, pero
    // un Estado raro en algo que viene hay que verlo igual.
    if (ed.fecha && !estaVigente(ed.edicion, ed.abierta, hoy)) return;
    alertas.push({
      nivel: 'media', tipo: 'estado_raro', edicion: ed.edicion,
      texto: 'Revisar: el Estado de «' + ed.edicion + '» en el Panel («' + ed.estado + '»)',
      detalle: 'Fila ' + ed.filaPanel + ' del Panel. Tiene que empezar con Abierto, Cerrado o Cancelado. ' +
               'Mientras tanto figura como cerrada.'
    });
  });

  // g) Tikzet sin monto: es carga manual, es donde más se rompe.
  ediciones.forEach(function (ed) {
    ed.personas.forEach(function (p) {
      if (!p.esTikzet) return;
      if (p.monto || p.estadoPago === 'cubierto') return;
      alertas.push({
        nivel: 'media', tipo: 'tikzet', edicion: ed.edicion,
        texto: p.nombre + ': venta de Tikzet sin monto cargado',
        detalle: 'Fila ' + p.fila + ' de ' + p.hoja + '. Las ventas de Tikzet se cargan a mano, cruzá contra el panel de Tikzet.'
      });
    });
  });

  // g-bis) Está lleno y hay gente esperando: si alguien larga, hay a quién llamar.
  //        Y si HAY lugar, que es cuando se puede hacer algo: alguien canceló, o
  //        se anotó en la espera de algo que no estaba lleno. Antes este aviso
  //        salía solo con la edición llena y se callaba justo al liberarse un
  //        lugar; la tarjeta decía "1 esperando lugar" igual en los dos casos.
  var conLugar = {};
  (esperaGlobal || []).forEach(function (x) {
    if (!x.edicion) return;
    // Ya se anotó en esa misma edición: no hay a quién escribirle.
    if (x.yaAnotado) return;
    var ed = ediciones.filter(function (e) { return e.edicion === x.edicion; })[0];
    // Sin cupo cargado no se sabe si está llena: decirlo sería inventarlo.
    if (!ed || ed.quedan === null) return;
    if (ed.quedan > 0) {
      // Cerrada no se anota nadie más, haya lugar o no: no hay a quién avisar.
      if (!ed.abierta) return;
      (conLugar[ed.edicion] = conLugar[ed.edicion] || { ed: ed, gente: [] }).gente.push(x);
      return;
    }
    alertas.push({
      nivel: 'info', tipo: 'espera', edicion: ed.edicion,
      texto: x.nombre + ' está esperando lugar en ' + ed.edicion,
      detalle: 'Esa edición está llena. Si alguien larga, hay a quién llamar.'
    });
  });
  // Uno por edición, no uno por persona: con tres esperando son tres avisos
  // iguales que dicen lo mismo, y lo que hay que hacer es uno solo.
  Object.keys(conLugar).forEach(function (k) {
    var ed = conLugar[k].ed, gente = conLugar[k].gente;
    var uno = gente.length === 1;
    alertas.push({
      nivel: 'media', tipo: 'espera_con_lugar', edicion: ed.edicion,
      texto: 'Hay ' + ed.quedan + (ed.quedan === 1 ? ' lugar' : ' lugares') + ' en ' + ed.edicion + ' y ' +
             (uno ? (gente[0].nombre || 'alguien') + ' está esperando' : gente.length + ' personas están esperando'),
      detalle: (uno ? 'Es el momento de escribirle. Su contacto está' :
                      'Es el momento de escribirles: ' +
                      gente.map(function (x) { return x.nombre || 'sin nombre'; }).join(', ') + '. Sus contactos están') +
               ' en Cupos, adentro de la tarjeta de esa edición.'
    });
  });

  // g-ter) Alguien quedó esperando un taller que YA PASÓ. Sin esto no aparece en
  //        ningún lado: la alerta de arriba solo mira ediciones vigentes, así que
  //        esa persona se queda esperando para siempre y nadie la llama.
  (esperaGlobal || []).forEach(function (x) {
    if (!x.edicion) return;
    var ed = todasLasEdiciones.filter(function (e) { return e.edicion === x.edicion; })[0];
    // Si fue a ese taller, no quedó esperando nada.
    if (!ed || ed.vigente || x.yaAnotado) return;

    // La próxima fecha de lo mismo, HAYA O NO lugar. Decir "no hay otra fecha"
    // cuando en realidad la hay pero está llena es peor que no decir nada: esa
    // persona es justamente a quien llamar si alguien larga.
    var proxima = ediciones
      .filter(function (e) { return normalizarNombre(e.titulo) === normalizarNombre(ed.titulo); })
      .sort(function (a, b) {
        return String(a.fecha || '9999') < String(b.fecha || '9999') ? -1 : 1;
      })[0];

    var queHacer;
    if (!proxima) {
      queHacer = 'No hay otra fecha de eso todavía.';
    } else if (proxima.quedan === null) {
      queHacer = 'La próxima es "' + proxima.edicion + '", pero su cupo no está cargado en el Panel.';
    } else if (proxima.quedan > 0) {
      queHacer = 'Hay otra fecha con lugar: "' + proxima.edicion + '", ' + proxima.quedan +
                 (proxima.quedan === 1 ? ' lugar libre.' : ' lugares libres.');
    } else {
      queHacer = 'La próxima es "' + proxima.edicion + '", pero está llena. ' +
                 'Si alguien larga, esta persona es a quien llamar.';
    }

    alertas.push({
      nivel: 'media', tipo: 'espera_vieja', edicion: ed.edicion,
      texto: (x.nombre || 'Alguien') + ' quedó esperando un taller que ya pasó',
      detalle: 'Esperaba "' + ed.edicion + '". ' + queHacer
    });
  });

  // h-cero) Lleno y el Estado sigue en Abierto. El Estado se escribe a mano en
  //         el Panel: si nadie lo pasa a Cerrado, la venta sigue y se pasa del cupo.
  //         El curso no: se anota a mano, sin venta automática, y Leo lo deja
  //         Abierto mientras dura para ver a los alumnos (12/10/2026).
  abiertas.forEach(function (ed) {
    if (ed.abierta && !ed.esCurso && ed.cupo > 0 && ed.quedan === 0) {
      alertas.push({
        nivel: 'media', tipo: 'lleno_abierto', edicion: ed.edicion,
        texto: ed.edicion + ': está lleno y sigue Abierto',
        detalle: 'Anotados ' + ed.anotados + ' de ' + ed.cupo + '. En el Panel (fila ' + ed.filaPanel + ') el Estado ' +
                 'sigue en Abierto: pasalo a Cerrado y cortá la venta (Tikzet en 0, formulario) para que no se ' +
                 'anote nadie de más.'
      });
    }
  });

  // h) Casi lleno (buena noticia, pero hay que actuar).
  abiertas.forEach(function (ed) {
    // Un curso que ya empezó sigue Abierto todo el año: «queda 1 lugar» ahí no
    // pide nada (9/11, curso de octubre). Igual que el sobrecupo.
    var yaEmpezo = ed.inicio && new Date(ed.inicio) < hoyCero;
    if (ed.cupo > 0 && ed.quedan > 0 && ed.ocupacion >= 0.7 && !yaEmpezo) {
      alertas.push({
        nivel: 'info', tipo: 'casi_lleno', edicion: ed.edicion,
        texto: ed.edicion + (ed.quedan === 1 ? ': queda 1 lugar' : ': quedan ' + ed.quedan + ' lugares'),
        detalle: 'Está al ' + Math.round(ed.ocupacion * 100) + '% del cupo.'
      });
    }
  });

  // h-bis) Restricciones alimentarias: NO son alertas. Van en la tarjeta de
  //        cada actividad (ed.restricciones). Leo, 5/10: «no me pongas los
  //        carteles de restricción adelante, no tiene sentido» / «eso es para
  //        cada actividad».
  ediciones.forEach(function (ed) {
    ed.restricciones = ed.personas.filter(function (p) { return p.restriccion; }).map(function (p) {
      return { nombre: p.nombre || 'Alguien sin nombre cargado', texto: p.restriccion };
    });
  });

  // i) Cuotas del curso: una que venció sin figurar pagada, y una fila de
  //    "Pagos en cuotas" que no es de nadie anotado (mail mal escrito, o una
  //    alumna que falta en la pestaña de inscriptos): esa plata no se ve en
  //    ningún lado.
  var corte = hoy.getFullYear() + '-' + ('0' + (hoy.getMonth() + 1)).slice(-2) + '-' + ('0' + hoy.getDate()).slice(-2);
  todasLasEdiciones.forEach(function (ed) {
    if (!ed.esCurso || !(ed.vigente || ed.cobrando)) return;
    ed.personas.forEach(function (p) {
      var c = p.proximaCuota;
      if (!c || fechaOrdenable(c.vence) >= corte) return;
      alertas.push({
        nivel: 'alta', tipo: 'cuota_vencida', edicion: ed.edicion,
        texto: (p.nombre || 'Alguien') + ': cuota vencida',
        detalle: 'La cuota ' + (c.numero || '') + (c.monto ? ' de ' + plata(c.monto) : '') + ' venció el ' +
                 c.vence + ' y en "Pagos en cuotas" no figura pagada. En total le falta ' + plata(p.falta || p.saldo) + '.'
      });
    });
  });
  var sueltas = {};
  (cuotas || []).forEach(function (c) {
    if (c.ligada) return;
    var k = c.email || normalizarNombre(c.nombre);
    (sueltas[k] = sueltas[k] || []).push(c);
  });
  // Una baja («Baja …» en la Edición de inscriptos) sí está anotada: decir «no
  // la encuentro» era falso (9/11). Avisa solo si le quedan cuotas pendientes.
  var bajas = {};
  (filas || []).forEach(function (f) {
    if (!/^baja/i.test(String(f.edicion || '').trim())) return;
    if (f.email) bajas[String(f.email).trim().toLowerCase()] = true;
    if (f.nombre) bajas[normalizarNombre(f.nombre)] = true;
  });
  Object.keys(sueltas).forEach(function (k) {
    var cs = sueltas[k];
    if (bajas[k] || bajas[normalizarNombre(cs[0].nombre)]) {
      var pend = cs.filter(function (c) { return c.pendiente; });
      if (!pend.length) return;
      alertas.push({
        nivel: 'media', tipo: 'cuota_de_baja', edicion: '',
        texto: (cs[0].nombre || cs[0].email) + ' se dio de baja y le quedan cuotas pendientes',
        detalle: 'En "Pagos en cuotas" (fila' + (pend.length === 1 ? ' ' : 's ') +
                 pend.map(function (c) { return c.fila; }).join(', ') + ') siguen en Pendiente. Si no se cobran, ' +
                 'pasalas a Anulada y deja de aparecer.'
      });
      return;
    }
    alertas.push({
      nivel: 'media', tipo: 'cuota_sin_inscripta', edicion: '',
      texto: (cs[0].nombre || cs[0].email) + ' tiene cuotas pero no la encuentro anotada',
      detalle: 'En "Pagos en cuotas" (fila' + (cs.length === 1 ? ' ' : 's ') +
               cs.map(function (c) { return c.fila; }).join(', ') + ') hay cuotas suyas, pero ninguna persona ' +
               'del curso tiene ese mail' + (cs[0].email ? '' : ' ni ese nombre') + '. Mientras tanto, esa plata ' +
               'no se suma en ningún lado. Revisá que el mail sea el mismo que en la pestaña de inscriptos.'
    });
  });

  // j) Inscripciones que el formulario no pudo ubicar en la pestaña de su mes.
  (sinMes || []).forEach(function (r) {
    alertas.push({
      nivel: 'alta', tipo: 'sin_pestana_mes', edicion: r.edicion,
      texto: (r.nombre || 'Alguien') + ': inscripción sin pestaña del mes',
      detalle: 'El formulario la dejó en la pestaña "' + HOJA_SIN_MES + '" (fila ' + r.fila + ')' +
               (r.edicion ? ', para "' + r.edicion + '"' : '') + ', porque no existía la pestaña de su mes. ' +
               'Ahí no cuenta en ningún cupo: hay que crear la pestaña «Inscriptos [Mes] [Año]» y mover la fila.'
    });
  });

  // k) Pagos en persona. Alta con día puesto; sin día no hay nada para hacer hoy y
  //    quedaba en rojo semanas (24/12): va en ámbar. Con día, para que quede arriba en
  //    la portada; el título dice el día (HOY / MAÑANA) y nunca montos, que la
  //    portada taparía. Cuando pagó y no figura anotada, falta el Tally.
  var hoyDia = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate());
  (visitas || []).forEach(function (v) {
    var donde = 'En la pestaña "' + HOJA_VISITAS + '", fila ' + v.fila + '.';
    if (v.estado === 'desconocido') {
      alertas.push({
        nivel: 'media', tipo: 'estado_desconocido', edicion: v.edicion,
        // 20/12 (Leo, mejoras): un Estado desconocido es un «Revisar» que dice quién y qué.
        texto: 'Revisar: el Estado de la visita de ' + v.nombre + ' («' + v.estadoTexto + '»)',
        detalle: 'Dice «' + v.estadoTexto + '» y no la cuento como pendiente. Usá Pendiente, Pagó, No vino o Cancelado. ' + donde
      });
      return;
    }
    if (v.estado === 'pendiente') {
      var texto;
      if (!v.fecha) {
        texto = v.nombre + ' viene al estudio a pagar — día a confirmar';
      } else {
        var dias = Math.round((v.fecha - hoyDia) / 86400000);
        var cuando = dias === 0 ? 'HOY' : dias === 1 ? 'MAÑANA' : 'el ' + v.dia.slice(0, 5);
        texto = dias < 0
          ? v.nombre + ': tenía que venir a pagar el ' + v.dia.slice(0, 5) + ' — ¿vino?'
          : v.nombre + ' viene al estudio a pagar — ' + cuando + aLaHora(v.hora);
      }
      // Si la edición dice "sin confirmar", lo que hay que decidir es el grupo,
      // no solo el día: tiene que estar en el título, que es lo que se ve.
      var grupo = (v.edicion.match(/\(([^)]*sin confirmar[^)]*)\)/i) || [])[1];
      if (grupo) texto += ' — ' + grupo.replace(/^grupo sin confirmar/i, 'GRUPO SIN CONFIRMAR') + '?';
      alertas.push({
        nivel: v.fecha || grupo ? 'alta' : 'media', tipo: 'pago_en_persona', edicion: v.edicion,
        texto: texto,
        detalle: (v.edicion ? v.edicion + '. ' : '') +
                 (v.monto ? 'Trae ' + plata(v.monto) + '. ' : '') +
                 (v.notas ? ultimaNota(v.notas).replace(/[.\s]+$/, '') + '. ' : '') +
                 'Cuando pague, poné Pagó en la columna Estado (o No vino). ' + donde
      });
      return;
    }
    if (v.estado === 'pago' && !v.tally && !filas.some(function (f) { return mismaPersona(f.nombre, v.nombre); })) {
      alertas.push({
        nivel: 'media', tipo: 'pago_sin_tally', edicion: v.edicion,
        // Leo, 18/10/2026: ya no se usa Tally; los datos entran a la planilla a mano o desde Tikzet.
        texto: v.nombre + ' pagó en persona y falta anotarla',
        detalle: 'No figura en la pestaña de inscriptos y no ocupa su lugar' +
                 (v.edicion ? ' en "' + v.edicion + '"' : '') + '. Cargala ahí como una venta de Tikzet; ' +
                 'cuando aparezca anotada, la alerta se va sola (o poné Sí en la columna Tally). ' + donde
      });
    }
  });

  // l) Recordatorios. Alta si es para hoy o mañana, si pasó o si no tiene fecha
  //    (sin fecha no hay otro momento en que aparezca); media si falta más.
  (recordatorios || []).forEach(function (r) {
    // Delegado: lo está haciendo otra sesión (el seguimiento de una conversación,
    // por ejemplo). Leo, 15/10/2026: «en la app quedan los pendientes importantes,
    // no de conversaciones... como alguien que pasa por el espacio, alguien que
    // falta pagar, no cada mensaje». No viaja al teléfono.
    if (r.estado === 'delegado') return;
    if (r.estado === 'desconocido') {
      alertas.push({
        nivel: 'media', tipo: 'estado_desconocido', edicion: '',
        texto: 'Revisar: el Estado del recordatorio «' + (r.que.length > 60 ? r.que.slice(0, 57) + '…' : r.que) + '»',
        detalle: '«' + r.que + '» dice «' + r.estadoTexto + '» y no lo cuento como pendiente. ' +
                 'Usá Pendiente, Hecho, Delegado o Cancelado. En la pestaña "Recordatorios", fila ' + r.fila + '.'
      });
      return;
    }
    if (r.estado !== 'pendiente') return;
    // «Aprobar en Tikzet a X»: cuando Leo aprueba, la rutina saca el «Pendiente
    // de aprobación» de la fila de X, pero nadie le pone Hecho al recordatorio
    // y seguía en la portada (13/11, Leo: «hay cosas que ya se resolvieron»).
    if (tikzetYaAprobado(r, filas)) return;
    // Leo ya contestó desde la app: deja de ser suyo hasta que una sesión lo haga.
    if (r.respuesta) {
      var c = new Date(r.respuesta.cuando);
      var dosDig = function (n) { return (n < 10 ? '0' : '') + n; };
      alertas.push({
        nivel: 'info', tipo: 'recordatorio_respondido', edicion: '', texto: r.que, clave: r.clave,
        respuesta: r.respuesta.texto, fila: r.fila, quien: r.quien,
        detalle: 'Respondiste' + (isNaN(c) ? '' : ' el ' + dosDig(c.getDate()) + '/' + dosDig(c.getMonth() + 1) +
                 ' a las ' + dosDig(c.getHours()) + ':' + dosDig(c.getMinutes())) + ': «' + r.respuesta.texto + '». ' +
                 'Claude lo lee y lo hace; cuando esté, pone Hecho. En la pestaña "' + HOJA_RECORDATORIOS + '", fila ' + r.fila + '.'
      });
      return;
    }
    var dias = r.fecha ? Math.round((r.fecha - hoyDia) / 86400000) : null;
    var cuando = dias === null ? 'sin fecha'
               : dias < 0 ? 'era para el ' + r.dia.slice(0, 5) + ', ¿se hizo?'
               : (dias === 0 ? 'HOY' : dias === 1 ? 'MAÑANA' : 'el ' + r.dia.slice(0, 5)) + aLaHora(r.hora);
    alertas.push({
      nivel: dias === null || dias <= 1 ? 'alta' : 'media', tipo: 'recordatorio', edicion: '', clave: r.clave,
      texto: r.que + ' — ' + cuando,
      detalle: (r.detalle ? r.detalle.replace(/[.\s]+$/, '') + '. ' : '') +
               (r.quien ? 'Lo cargó: ' + r.quien + '. ' : '') +
               'Cuando esté, poné Hecho en la columna Estado (o Cancelado). En la pestaña "' +
               HOJA_RECORDATORIOS + '", fila ' + r.fila + '.'
    });
  });

  // Se marca sola: la portada no muestra el detalle de las que hablan de plata.
  // Calcularlo acá y no a mano evita que una alerta nueva se olvide de marcarse.
  alertas.forEach(function (a) {
    a.conPlata = /\$/.test((a.texto || '') + ' ' + (a.detalle || ''));
  });

  var orden = { alta: 0, media: 1, info: 2 };
  return alertas.sort(function (a, b) { return orden[a.nivel] - orden[b.nivel]; });
}


/* ======================================================================
   6. TIKZET
   ====================================================================== */

function resumirTikzet(ediciones) {
  var porEdicion = [];
  var vig = { entradas: 0, recaudado: 0, sinMonto: 0 };
  var hist = { entradas: 0, recaudado: 0, sinMonto: 0 };

  ediciones.forEach(function (ed) {
    // Quien usa acá una entrada que compró para otra fecha ya está contado donde la compró
    // (29/12: una sola compra salía dos veces). «Cubierto» no alcanza: también lo está quien
    // entró en la compra de otra persona, y esa entrada sí es una más.
    var suyas = ed.personas.filter(function (p) { return p.esTikzet && !p.aFavor; });
    if (!suyas.length) return;
    var monto = suyas.reduce(function (a, p) { return a + (p.monto || 0); }, 0);
    var faltantes = suyas.filter(function (p) { return !p.monto && p.estadoPago !== 'cubierto'; }).length;

    if (ed.vigente) {
      vig.entradas += suyas.length; vig.recaudado += monto; vig.sinMonto += faltantes;
      porEdicion.push({
        edicion: ed.edicion, titulo: ed.titulo, subtitulo: ed.subtitulo,
        entradas: suyas.length, recaudado: monto, sinMonto: faltantes
      });
    } else {
      // El histórico también cuenta las que no tienen monto: sin eso, el total
      // sale incompleto y se muestra como si fuera lo que Tikzet realmente trajo.
      hist.entradas += suyas.length; hist.recaudado += monto; hist.sinMonto += faltantes;
    }
  });

  return {
    entradas: vig.entradas, recaudado: vig.recaudado, sinMonto: vig.sinMonto,
    porEdicion: porEdicion, historico: hist
  };
}


/* ======================================================================
   7. FORMATO
   ====================================================================== */

/** $ 12.200 — con punto de miles, como se escribe en Uruguay. */
function plata(n) {
  var v = Math.round(Number(n) || 0);
  var signo = v < 0 ? '-' : '';
  return signo + '$ ' + String(Math.abs(v)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}
