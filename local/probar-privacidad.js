// Cruza los datos reales de la planilla contra TODO lo que se publica: los
// archivos del repo (que es público) y la página que sirve GitHub Pages.
//
// Existe porque pasó: el 11/9/2026 entraron al repo, como "ejemplos" del
// buscador, dos celulares y un nombre completo de clientas reales, y quedaron
// publicados en la página. Ninguna prueba lo vio.
//
// No imprime ningún dato: solo archivo, línea y de qué tipo es lo que coincide.
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const base = path.join(__dirname, '..');
const rutaFixture = path.join(__dirname, 'fixture.json');

if (!fs.existsSync(rutaFixture)) {
  console.log('FALLA: falta local/fixture.json (no está en git a propósito). Bajalo con: node local/bajar-fixture.js');
  process.exit(1);
}
const fixture = JSON.parse(fs.readFileSync(rutaFixture, 'utf8'));

// Lo que identifica a una persona: nombre completo, mail y celular (los últimos
// 8 dígitos, que es lo que queda igual escrito con 0, con +598 o con espacios).
const nombres = new Set(), mails = new Set(), celulares = new Set();
const tablas = [...Object.values(fixture.hojas || {}), ...Object.values(fixture.extras || {})];
// La cuenta del negocio no es una persona: va en los links al chat de «Eventos
// y empresas» (authuser=…) y en el código, a propósito.
const PROPIOS = ['nutreclorofila@gmail.com'];
for (const t of tablas) {
  // La primera fila es el encabezado: «Cargado el» no es el nombre de nadie.
  for (const fila of t.slice(1)) {
    // Las filas de prueba del formulario (edición con PRUEBA, como en
    // esFilaDePrueba) traen datos inventados, como el 099123456 de los
    // ejemplos: no son de nadie (13/11).
    // También con PRUEBA en el nombre, como abajo con los de la app en vivo (26/12).
    if (/\bPRUEBA\b/.test(String(fila[0] || '') + ' ' + String(fila[10] || ''))) continue;
    // Una gift card nuestra de prueba lo dice en la nota, con estas palabras.
    if (fila.some(c => /\(PRUEBA, anulada\)/.test(String(c || '')))) continue;
    for (const celda of fila) {
      const c = String(celda || '').trim();
      (c.match(/[\w.+-]+@[\w-]+\.[\w.]+/g) || []).forEach(m => { if (!PROPIOS.includes(m.toLowerCase())) mails.add(m.toLowerCase()); });
      const d = c.replace(/\D/g, '');
      if (/^(598)?0?9\d{7}$/.test(d)) celulares.add(d.slice(-8));
    }
    const n = String(fila[0] || '').trim();
    const palabras = n.split(/\s+/);
    if (palabras.length >= 2 && palabras.length <= 4 && n.length <= 40 && palabras.every(p => /^[A-Za-zÁÉÍÓÚÜÑáéíóúüñ'.-]{2,}$/.test(p))) {
      nombres.add(n.toLowerCase());
    }
  }
}
// Los nombres del día, de la app en vivo (18/12: un apellido de una alumna
// nueva se coló en un comentario y el fixture, de noviembre, no lo tenía).
// Sin conexión se sigue con el fixture y se avisa.
let vivos = 0;
try {
  const pin = fs.readFileSync(path.join(__dirname, 'pin.txt'), 'utf8').trim();
  const url = fs.readFileSync(path.join(base, 'web', 'index.html'), 'utf8').match(/URL_API = "([^"]+)"/)[1];
  const crudo = execFileSync('curl', ['-sL', '--max-time', '60', url + '?formato=json&pin=' + encodeURIComponent(pin)],
    { stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 64 * 1024 * 1024 }).toString();
  const est = JSON.parse(crudo).estado;
  const sumar = n => { n = String(n || '').trim(); if (/\bPRUEBA\b/.test(n)) return;
    const pal = n.split(/\s+/);
    if (pal.length >= 2 && pal.length <= 5 && n.length <= 50) { nombres.add(n.toLowerCase()); vivos++; } };
  (est.ediciones || []).forEach(e => (e.personas || []).forEach(p => sumar(p.nombre)));
  (est.espera || []).forEach(x => sumar(x.nombre));
} catch (e) {
  console.log('  (no pude bajar los nombres del día: se cruza solo con el fixture)');
}

// Apellidos sueltos: la palabra después del nombre, de 5 letras o más, que no
// sea una palabra común. Se compara palabra entera y sin tildes.
const sinTilde = t => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const COMUNES = new Set(['maria', 'fernanda', 'cristina', 'gabriela', 'alejandra', 'victoria', 'carolina',
  'paula', 'laura', 'andrea', 'natalia', 'sofia', 'lucia', 'florencia', 'valentina', 'camila', 'agustina',
  'martinez', 'rodriguez', 'gonzalez', 'fernandez', 'garcia', 'perez', 'lopez', 'sanchez', 'gomez', 'diaz',
  'silva', 'pereira', 'santos', 'campos', 'flores', 'torres', 'castro', 'ramos', 'rosas', 'vidal', 'blanco',
  'moreno', 'romero', 'suarez', 'alvarez', 'nunez', 'cabrera', 'molina', 'medina', 'sosa', 'acosta', 'nieves',
  'mendez', 'pablo', 'juan', 'jose', 'carlos', 'daniel', 'martin', 'andres',
  // Lo que se anota junto al nombre en la planilla y no es un apellido.
  'prueba', 'inscripta', 'inscripto', 'familia', 'grupo', 'empresa', 'mama', 'papa', 'hermana', 'hermano',
  'taller', 'invitado', 'invitada', 'acompanante', 'favor', 'amiga', 'amigo', 'pareja', 'regalo']);
const apellidos = new Set();
for (const n of nombres) {
  sinTilde(n).split(/\s+/).slice(1).forEach(w => {
    w = w.replace(/[^a-zñ'-]/g, '');
    if (w.length >= 5 && !COMUNES.has(w)) apellidos.add(w);
  });
}

if (!nombres.size || !celulares.size) {
  console.log('FALLA: el fixture no trae nombres o celulares; el cruce no probaría nada');
  process.exit(1);
}

const hallados = [];
function revisar(donde, texto) {
  texto.split('\n').forEach((linea, i) => {
    const bajo = linea.toLowerCase();
    const digitos = linea.replace(/\D/g, '');
    const tipos = [];
    for (const n of nombres) if (bajo.includes(n)) { tipos.push('nombre completo'); break; }
    const palabrasLinea = new Set(sinTilde(linea).split(/[^a-zñ'-]+/));
    for (const ap of apellidos) if (palabrasLinea.has(ap)) { tipos.push('apellido'); break; }
    for (const m of mails) if (bajo.includes(m)) { tipos.push('mail'); break; }
    for (const c of celulares) if (digitos.includes(c)) { tipos.push('celular'); break; }
    if (tipos.length) hallados.push(donde + ':' + (i + 1) + '  ' + tipos.join(' + '));
  });
}

const archivos = execFileSync('git', ['ls-files'], { cwd: base }).toString().trim().split('\n')
  .filter(a => a && !/package-lock\.json$/.test(a));
archivos.forEach(a => revisar(a, fs.readFileSync(path.join(base, a), 'utf8')));

// La página publicada, tal como está en la rama gh-pages (si la rama está bajada).
try {
  revisar('gh-pages:index.html', execFileSync('git', ['show', 'origin/gh-pages:index.html'], { cwd: base, stdio: ['ignore', 'pipe', 'ignore'] }).toString());
} catch (e) {
  console.log('  (no está bajada la rama gh-pages: se revisa solo el repo)');
}

console.log('  cruzados ' + archivos.length + ' archivos contra ' + nombres.size + ' nombres, ' +
  mails.size + ' mails y ' + celulares.size + ' celulares reales (' +
  apellidos.size + ' apellidos; ' + vivos + ' nombres del día)');
if (hallados.length) {
  console.log('\nFALLA: datos de personas reales en lo que se publica:');
  hallados.forEach(h => console.log('  ' + h));
  console.log('\nReemplazalos por inventados. Nunca copiar un dato de la planilla a un comentario o a una prueba.');
  process.exit(1);
}
console.log('\nNINGÚN DATO REAL en lo que se publica');
