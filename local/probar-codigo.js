// Control estático de Codigo.gs ANTES de pegarlo en Apps Script.
// Importa porque ese pegado es a ciegas: si hay un typo en un nombre de función,
// la app queda rota en producción y solo se descubre abriéndola.
const fs = require('fs'), path = require('path');
const ruta = process.argv[2] || path.join(__dirname, '..', 'apps-script', 'Codigo.gs');
const src = fs.readFileSync(ruta, 'utf8');

let fallas = 0;
const chequear = (nombre, cond, detalle) => {
  if (cond) console.log('  ok    ' + nombre);
  else { fallas++; console.log('  FALLA ' + nombre + '\n        ' + detalle); }
};

// Deja solo el código: sin comentarios y sin el contenido de los textos, porque
// en castellano abundan cosas como "a la vez (" que parecen llamadas a función.
const soloCodigo = src
  .replace(/\/\*[\s\S]*?\*\//g, ' ')
  .replace(/\/\/.*/g, ' ')
  .replace(/'(?:[^'\\\n]|\\.)*'/g, "''")
  .replace(/"(?:[^"\\\n]|\\.)*"/g, '""');

chequear('parsea como JavaScript', (() => {
  try { new Function(src); return true; } catch (e) { return 'no parsea: ' + e.message; }
})() === true, 'un error de sintaxis rompe la app entera al desplegar');

// Las de arriba de todo (las que se pueden llamar desde cualquier lado).
const declaradas = new Set((src.match(/^function\s+([A-Za-z_$][\w$]*)/gm) || []).map(l => l.replace(/^function\s+/, '')));
const constantes = new Set((src.match(/^var\s+([A-Za-z_$][\w$]*)/gm) || []).map(l => l.replace(/^var\s+/, '')));
// Y las de adentro de una función: "var marcar = function (...)", indentadas.
// Sin esto el control marcaba como inexistentes a funciones que sí existen.
const locales = new Set((soloCodigo.match(/(?:^|[\s;{(])(?:var|let|const)\s+([A-Za-z_$][\w$]*)\s*=/gm) || [])
  .map(l => l.replace(/^[\s;{(]*(?:var|let|const)\s+/, '').replace(/\s*=$/, '')));

const conocidas = new Set(['function','if','for','while','switch','catch','return','typeof','new','var','else','do',
  'String','Number','Boolean','Array','Object','Math','Date','JSON','RegExp','Error','isFinite','isNaN',
  'parseFloat','parseInt','encodeURIComponent','decodeURIComponent',
  // servicios de Google que solo existen dentro de Apps Script
  'Sheets','HtmlService','ContentService','PropertiesService','CacheService','Utilities','SpreadsheetApp','UrlFetchApp','Logger']);
const metodos = new Set(['filter','map','forEach','reduce','some','every','indexOf','join','split','slice','replace',
  'match','test','trim','toLowerCase','toUpperCase','push','pop','sort','concat','keys','values','stringify','parse',
  'round','min','max','floor','ceil','abs','getTime','toISOString','charAt','getFullYear','getMonth','getDate',
  'exec','apply','call','valueOf','toString','setProperty','getProperty','put','get','remove','createTextOutput',
  'setMimeType','createTemplateFromFile','evaluate','setTitle','addMetaTag','getScriptCache','getScriptProperties',
  'computeDigest','batchGet','getContent','includes','startsWith','endsWith','padStart','find','reverse','splice']);

// Ojo: NO consumir el carácter de antes. Con /(^|[^\w$.])nombre\(/ el paréntesis
// de la llamada externa se consume y la llamada de adentro —construirEstado(
// leerPlanilla())— queda sin delimitador y no se ve. Es el caso que importa.
// Y sin contar la propia declaración: "function leerRango(" también calza con el
// patrón de llamada, así que antes toda función figuraba como usada y el control
// de código muerto no podía fallar nunca.
const sinDeclaraciones = soloCodigo.replace(/\bfunction\s+[A-Za-z_$][\w$]*\s*\(/g, 'function (');
const llamadas = new Set();
const re = /(?<![\w$.])([a-z][A-Za-z0-9_$]*)\s*\(/g;
let m;
while ((m = re.exec(sinDeclaraciones)) !== null) llamadas.add(m[1]);

const faltan = [...llamadas].filter(n => !declaradas.has(n) && !constantes.has(n) && !locales.has(n)
                                        && !conocidas.has(n) && !metodos.has(n));
chequear('todas las funciones que se llaman existen',
  faltan.length === 0, 'se llaman y no están declaradas: ' + faltan.join(', '));

const entradas = ['doGet','doPost','configurarPin','autorizarCalendario','autorizarEscritura','conectarToDo','terminarToDo'];  // las llama Google o se ejecutan desde el editor
const muertas = [...declaradas].filter(n => !llamadas.has(n) && entradas.indexOf(n) === -1);
chequear('no hay funciones que no use nadie',
  muertas.length === 0, 'código muerto: ' + muertas.join(', '));

chequear('sigue sin usar SpreadsheetApp',
  !/SpreadsheetApp\s*\./.test(soloCodigo),
  'usarlo obliga a pedir permiso de ESCRITURA sobre todas las planillas de la cuenta');

// La app SÍ escribe en la planilla desde el 1/12 (poner Hecho a un recordatorio),
// y Google no tiene un permiso más chico que `spreadsheets`. Lo que se cuida
// ahora es que esa escritura sea UNA, en UNA función chica que valida pestaña,
// columna, fila y valor (ver escribirEstadoRecordatorio_ y probar-lectura.js,
// que la prueba funcionando). Cualquier otra forma de escribir tiene que fallar acá.
const usosDeSheets = [...soloCodigo.matchAll(/Sheets\s*\.\s*Spreadsheets\s*\.\s*(?:Values\s*\.\s*)?([A-Za-z]+)/g)].map(m => m[0].replace(/\s+/g, ''));
const permitidosSheets = ['Sheets.Spreadsheets.get', 'Sheets.Spreadsheets.Values.get', 'Sheets.Spreadsheets.Values.batchGet', 'Sheets.Spreadsheets.Values.update'];
const raros = usosDeSheets.filter(u => permitidosSheets.indexOf(u) === -1);
chequear('de la API de Sheets solo se usan get, batchGet y una escritura (update)',
  raros.length === 0, 'usa además: ' + [...new Set(raros)].join(', ') + ' (append, batchUpdate, clear… no)');

const llamadasUpdate = soloCodigo.match(/Values\s*\.\s*update\s*\(/g) || [];
const cuerpoEscritura = (src.match(/function escribirEstadoRecordatorio_\([^)]*\)\s*\{[\s\S]*?\n\}\n/) || [''])[0];
const soloCuerpo = cuerpoEscritura.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/\/\/.*/g, ' ');
chequear('hay UNA sola escritura en la planilla (Values.update) y está dentro de escribirEstadoRecordatorio_',
  llamadasUpdate.length === 1 && /Values\s*\.\s*update\s*\(/.test(soloCuerpo),
  'escrituras en el código: ' + llamadasUpdate.length + (cuerpoEscritura ? '' : '; no encuentro la función'));
chequear('la función de escritura valida la pestaña, la columna, la fila y el valor antes de escribir',
  cuerpoEscritura !== '' && soloCuerpo.indexOf('Values') > soloCuerpo.indexOf('HOJA_RECORDATORIOS') &&
  soloCuerpo.indexOf('Values') > soloCuerpo.indexOf('COLUMNA_ESTADO_RECORDATORIO') &&
  soloCuerpo.indexOf('Values') > soloCuerpo.indexOf('esFilaDeDatos_') &&
  soloCuerpo.indexOf('Values') > soloCuerpo.indexOf('VALORES_ESTADO_RECORDATORIO'),
  'la escritura tiene que venir después de las cuatro validaciones');
chequear('los valores permitidos son solo Hecho y Pendiente, y la columna es la E',
  /var VALORES_ESTADO_RECORDATORIO = \['Hecho', 'Pendiente'\];/.test(src) && /var COLUMNA_ESTADO_RECORDATORIO = 'E';/.test(src),
  'cambió lo que la app puede escribir');

// Lo de Microsoft sale por UN solo lugar, y nunca a otro servidor.
chequear('todo pedido a Microsoft sale por pedirAMicrosoft_ (una sola llamada a UrlFetchApp)',
  (soloCodigo.match(/UrlFetchApp\s*\./g) || []).length === 1 && /function pedirAMicrosoft_[\s\S]*?UrlFetchApp\.fetch/.test(soloCodigo),
  'una llamada suelta a UrlFetchApp puede ir a cualquier dirección');
chequear('las direcciones de Microsoft son las de login.microsoftonline.com y graph.microsoft.com',
  [...src.matchAll(/'(https?:\/\/[^']+)'/g)].map(m => m[1]).filter(u => !/^https:\/\/(login\.microsoftonline\.com|graph\.microsoft\.com)\//.test(u)).length === 0,
  'hay una dirección que no es de Microsoft en el código');

// El servidor no sirve ninguna página. Una página de HtmlService trae
// google.script.run, y por ahí se puede llamar a leerPlanilla() sin el PIN.
chequear('el servidor no sirve ninguna página (no usa HtmlService)',
  !/HtmlService\s*\./.test(soloCodigo),
  'con una página servida por Apps Script, cualquiera con la URL lee la planilla sin PIN');

chequear('el PIN no se puede fijar desde la URL',
  !/\.\s*configurar\b/.test(soloCodigo),
  'si la URL pública fija el PIN, el primero que llega pone el suyo');

console.log('\n' + (fallas === 0 ? 'CÓDIGO VERIFICADO — listo para pegar en Apps Script' : fallas + ' FALLAS'));
process.exit(fallas ? 1 : 0);
