// Mira la app con los datos de hoy, sin publicar nada:
//   node local/vista-viva.js CARPETA   deja CARPETA/index.html (se elige la solapa con #hash)
//   node local/vista-viva.js           solo revisa: montos fuera de Plata y cuentas por solapa
// La página que arma lleva datos de personas: CARPETA tiene que estar FUERA del
// repositorio, que es público. No imprime el PIN ni la dirección con el PIN.
const fs = require('fs'), path = require('path');
const { API } = require('./generar-web.js');
const { paraIncrustarEnScript } = require('./generar-preview.js');
const { cargarUI } = require('./ui.js');
const base = path.join(__dirname, '..');
const carpeta = process.argv[2] ? path.resolve(process.argv[2]) : '';
if (carpeta && !path.relative(base, carpeta).startsWith('..')) {
  console.error('La carpeta tiene que estar fuera del repositorio: lleva datos de personas.');
  process.exit(1);
}
(async () => {
  const pin = fs.readFileSync(path.join(__dirname, 'pin.txt'), 'utf8').trim();
  const r = JSON.parse(await (await fetch(API + '?formato=json&pin=' + encodeURIComponent(pin))).text());
  if (!r.ok) throw new Error(r.error);
  const ui = cargarUI(r.estado);
  console.log('datos de', r.estado.generadoEn);
  const vistas = { Hoy: ui.vistaInicio(), Tareas: ui.vistaTareas(), Cupos: ui.vistaCupos(), Regalos: ui.vistaRegalos(), Gente: ui.vistaGente('') };
  Object.keys(vistas).forEach((n) => {
    const m = vistas[n].replace(/<[^>]+>/g, '|').match(/[^|]{0,40}(\$|\b\d{1,3}\.\d{3}\b)[^|]{0,20}/g) || [];
    console.log(n + ':', m.length ? 'MONTOS A LA VISTA → ' + m.join(' / ') : 'sin montos');
  });
  if (!carpeta) return;
  const js = paraIncrustarEnScript;
  const stub = "<script>try{localStorage.clear();localStorage.setItem('clorofila_pin','000000')}catch(e){}\n" +
    "window.fetch=function(){var t=JSON.stringify({ok:true,estado:" + js(r.estado) + "});return Promise.resolve({ok:true,status:200,text:function(){return Promise.resolve(t)}})};\n" +
    "window.addEventListener('load',function(){setTimeout(function(){if(location.hash){SOLAPA=location.hash.slice(1);pintarSolapas();pintarPanel()}},300)});</script>\n";
  fs.mkdirSync(carpeta, { recursive: true });
  fs.writeFileSync(path.join(carpeta, 'index.html'), fs.readFileSync(path.join(base, 'web', 'index.html'), 'utf8').replace('<script>', () => stub + '<script>'));
  console.log('listo:', path.join(carpeta, 'index.html'));
})().catch((e) => { console.error('No se pudo:', e.message); process.exit(1); });
