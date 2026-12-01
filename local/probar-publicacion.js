// La página que usa Leo es web/index.html publicada en la rama gh-pages. Esta
// suite controla que esa página sea la de este código y que publicarla sea parte
// del mismo camino que el servidor.
//
// Existe porque pasó: hasta el 23/9/2026 todas las suites leían
// apps-script/Index.html y ninguna miraba web/index.html, así que la
// verificación daba verde con la página publicada vieja, editada a mano o rota
// (se probó reemplazándola por "<h1>rota</h1>"). Y desplegar.sh subía el
// servidor y terminaba en "LISTO" sin tocar la página: un arreglo de la pantalla
// quedaba en la copia de Apps Script, que no abre nadie, y el teléfono seguía
// con la vieja. La publicación se hacía a mano y sin receta escrita.
//
// Lo de gh-pages se prueba de verdad, contra un repositorio de mentira en una
// carpeta temporal: nunca toca este repositorio ni la red.
const fs = require('fs'), path = require('path'), os = require('os');
const { execFileSync, spawnSync } = require('child_process');
const base = path.join(__dirname, '..');

let fallas = 0, corridos = 0;
function caso(nombre, ok, detalle) {
  corridos++;
  if (ok) { console.log('  ok    ' + nombre); return; }
  fallas++;
  console.log('  FALLA ' + nombre + (detalle !== undefined ? '\n        ' + String(detalle).slice(0, 400) : ''));
}
const leer = (r) => fs.readFileSync(path.join(base, r), 'utf8');

console.log('\n--- web/index.html es la página de apps-script/Index.html ---');
let gw = {};
try { gw = require('./generar-web.js'); } catch (e) { caso('local/generar-web.js se puede cargar sin escribir nada', false, e.message); }
const index = leer('apps-script/Index.html');
const web = leer('web/index.html');
caso('generar-web.js expone generar() y alDia() para poder controlarlo',
  typeof gw.generar === 'function' && typeof gw.alDia === 'function', Object.keys(gw).join(', ') || 'no exporta nada');
if (typeof gw.generar === 'function' && typeof gw.alDia === 'function') {
  caso('web/index.html coincide con lo que se genera desde Index.html (si no: node local/generar-web.js)',
    gw.generar(index) === web);
  caso('una página editada a mano se nota',
    gw.alDia(index, web.replace('</body>', '<p>retoque a mano</p></body>')) === false);
  caso('una página vieja (Index.html cambió y no se regeneró) se nota',
    gw.alDia(index.replace('</body>', '<!-- cambio nuevo --></body>'), web) === false);
  caso('una página rota se nota', gw.alDia(index, '<h1>rota</h1>') === false);
  caso('la página al día no se marca como vieja', gw.alDia(index, web) === true);
}
{
  const r = spawnSync('node', [path.join(__dirname, 'generar-web.js'), '--comprobar'], { cwd: base, encoding: 'utf8' });
  caso('"node local/generar-web.js --comprobar" pasa y no escribe nada',
    r.status === 0 && leer('web/index.html') === web, (r.stdout || '') + (r.stderr || ''));
}

console.log('\n--- La URL del servidor está escrita en un solo lugar ---');
// Estaba dos veces (desplegar.sh y generar-web.js) y nada controlaba que
// coincidieran. Si se desfasan, desplegar.sh actualiza una implementación y la
// página le habla a otra.
const desplegar = leer('desplegar.sh');
caso('desplegar.sh no tiene una copia propia de la URL',
  !/AKfyc/.test(desplegar), (desplegar.match(/.*AKfyc.*/) || [''])[0]);
caso('desplegar.sh la toma de generar-web.js', /node local\/generar-web\.js --id/.test(desplegar));
{
  const r = spawnSync('node', [path.join(__dirname, 'generar-web.js'), '--id'], { cwd: base, encoding: 'utf8' });
  const id = (r.stdout || '').trim();
  caso('"generar-web.js --id" da la implementación que usa la página publicada',
    r.status === 0 && /^AKfyc[\w-]+$/.test(id) && web.indexOf('/macros/s/' + id + '/exec') !== -1, id || r.stderr);
}

console.log('\n--- desplegar.sh publica la página, después del servidor ---');
{
  const pos = (re) => { const m = desplegar.match(re); return m ? m.index : -1; };
  const revisa = pos(/local\/publicar-pagina\.sh --revisar/);
  const sube = pos(/\$CLASP push/);
  const comprueba = pos(/curl /);
  const publica = pos(/^local\/publicar-pagina\.sh(\s+#.*)?$/m);
  const version = pos(/e\.forma/);
  // publicar-pagina.sh corre verificar.sh salvo que le digan qué commit ya se
  // verificó. desplegar.sh lo dice recién después de que la verificación pasó;
  // si no, verifica tres veces lo mismo.
  const verifica = pos(/^\.\/verificar\.sh /m);
  const avisa = pos(/^export VERIFICADO_EN=\$\(git rev-parse HEAD\)/m);
  caso('le avisa a publicar-pagina.sh qué commit verificó, después de verificar',
    verifica !== -1 && avisa > verifica && avisa < revisa, 'verificar en ' + verifica + ', aviso en ' + avisa);
  caso('antes de subir nada, controla que la página esté commiteada y al día',
    revisa !== -1 && sube !== -1 && revisa < sube, 'revisar en ' + revisa + ', clasp push en ' + sube);
  // El orden importa: la página nueva lee campos que agrega el servidor nuevo.
  // Si se publica primero la página y el servidor falla, Leo queda con una
  // pantalla que espera datos que nadie le manda.
  caso('publica la página recién cuando el servidor nuevo respondió bien',
    publica !== -1 && comprueba !== -1 && publica > comprueba, 'publicar en ' + publica + ', comprobación en ' + comprueba);
  // Si clasp deploy no dejó el código nuevo en la implementación, el servidor
  // responde bien pero con la versión anterior: publicar la página ahí es
  // justo el desfase que se quiere evitar.
  caso('antes de publicar la página, controla que el servidor que responde sea el nuevo',
    version !== -1 && version < publica && /FORMA_ESPERADA/.test(desplegar), 'control de versión en ' + version);
}

console.log('\n--- La app se puede instalar en el celular como «Clorofila Hoy» ---');
{
  const cabeza = index.split('</head>')[0];
  const tiene = (re) => re.test(cabeza);
  caso('el título de la pestaña es «Clorofila Hoy»', /<title>Clorofila Hoy<\/title>/.test(cabeza), (cabeza.match(/<title>.*<\/title>/) || [''])[0]);
  caso('el encabezado visible dice «Clorofila Hoy»', /<h1>Clorofila Hoy<\/h1>/.test(index));
  caso('enlaza el manifest', tiene(/<link rel="manifest" href="manifest\.webmanifest">/));
  caso('trae el ícono de iPhone', tiene(/<link rel="apple-touch-icon" href="icono-180\.png">/));
  caso('se abre como app en iPhone y en Android',
    tiene(/<meta name="apple-mobile-web-app-capable" content="yes">/) && tiene(/<meta name="mobile-web-app-capable" content="yes">/));
  caso('el nombre bajo el ícono de iPhone es «Clorofila Hoy»', tiene(/<meta name="apple-mobile-web-app-title" content="Clorofila Hoy">/));
  caso('la barra de estado de iPhone es la común', tiene(/<meta name="apple-mobile-web-app-status-bar-style" content="default">/));
  caso('el color del tema es el verde de Clorofila', tiene(/<meta name="theme-color" content="#2D4A3E">/));
  let m = {};
  try { m = JSON.parse(leer('web/manifest.webmanifest')); } catch (e) { caso('web/manifest.webmanifest es un JSON válido', false, e.message); }
  caso('el manifest se llama «Clorofila Hoy», en español',
    m.name === 'Clorofila Hoy' && m.short_name === 'Clorofila Hoy' && m.lang === 'es', JSON.stringify([m.name, m.short_name, m.lang]));
  caso('el manifest arranca en "./" dentro de su carpeta, a pantalla completa',
    m.start_url === './' && m.scope === './' && m.display === 'standalone', JSON.stringify([m.start_url, m.scope, m.display]));
  caso('los colores del manifest son los de la app', m.background_color === '#FAFAF7' && m.theme_color === '#2D4A3E');
  const iconos = m.icons || [];
  const de = (px, proposito) => iconos.filter(i => i.sizes === px + 'x' + px && i.type === 'image/png' &&
    (proposito ? i.purpose === proposito : !i.purpose || i.purpose === 'any'));
  caso('el manifest declara íconos de 192 y 512, y el de 512 también «maskable»',
    de(192).length === 1 && de(512).length === 1 && de(512, 'maskable').length === 1, JSON.stringify(iconos));
  const png = (nombre) => fs.readFileSync(path.join(base, 'web', nombre));
  [180, 192, 512].forEach(px => {
    let b = null;
    try { b = png('icono-' + px + '.png'); } catch (e) { /* lo dice el caso */ }
    caso('web/icono-' + px + '.png es un PNG de ' + px + 'x' + px,
      !!b && b.slice(1, 4).toString() === 'PNG' && b.readUInt32BE(16) === px && b.readUInt32BE(20) === px);
  });
  caso('cada ícono que nombra el manifest existe', iconos.every(i => fs.existsSync(path.join(base, 'web', i.src))));
  // Un service worker puede dejar páginas viejas guardadas en el teléfono: la
  // app ya guarda sus datos para abrir sin señal, y la página se actualiza al abrirla.
  caso('no registra ningún service worker', !/serviceWorker/.test(index) && !fs.existsSync(path.join(base, 'web', 'sw.js')));
}

console.log('\n--- Servidor y página hablan la misma versión ---');
{
  const enCodigo = (leer('apps-script/Codigo.gs').match(/var FORMA_ESTADO = (\d+);/) || [])[1];
  const enPagina = (index.match(/var FORMA_ESPERADA = (\d+);/) || [])[1];
  caso('Codigo.gs y la página declaran el mismo número de versión',
    enCodigo !== undefined && enCodigo === enPagina, 'servidor: ' + enCodigo + ', página: ' + enPagina);
}

console.log('\n--- local/publicar-pagina.sh contra un gh-pages de mentira ---');
const script = path.join(base, 'local', 'publicar-pagina.sh');
if (!fs.existsSync(script)) {
  caso('existe local/publicar-pagina.sh', false);
} else {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'clorofila-publicar-'));
  const env = Object.assign({}, process.env, {
    GIT_AUTHOR_NAME: 'Prueba', GIT_AUTHOR_EMAIL: 'prueba@ejemplo.invalid',
    GIT_COMMITTER_NAME: 'Prueba', GIT_COMMITTER_EMAIL: 'prueba@ejemplo.invalid',
    GIT_CONFIG_NOSYSTEM: '1', HOME: tmp
  });
  // Si quedó exportada de un desplegar.sh, el script se saltearía la
  // verificación de mentira y las pruebas de abajo no probarían nada.
  delete env.VERIFICADO_EN;
  const git = (cwd, ...a) => execFileSync('git', a, { cwd, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  const correr = (cwd, ...a) => spawnSync('bash', [path.join(cwd, 'local', 'publicar-pagina.sh'), ...a], { cwd, env, encoding: 'utf8' });
  try {
    // El remoto, con un gh-pages que tiene su propia historia y una página vieja.
    const remoto = path.join(tmp, 'remoto.git');
    git(tmp, 'init', '-q', '--bare', remoto);
    const semilla = path.join(tmp, 'semilla');
    fs.mkdirSync(semilla);
    git(semilla, 'init', '-q', '-b', 'gh-pages');
    fs.writeFileSync(path.join(semilla, 'index.html'), '<h1>página vieja</h1>\n');
    git(semilla, 'add', 'index.html');
    git(semilla, 'commit', '-q', '-m', 'Página vieja');
    git(semilla, 'push', '-q', remoto, 'gh-pages');

    // El proyecto: solo lo que el script necesita, commiteado en main.
    const obra = path.join(tmp, 'obra');
    ['local', 'apps-script', 'web'].forEach(d => fs.mkdirSync(path.join(obra, d), { recursive: true }));
    const paraInstalar = ['web/manifest.webmanifest', 'web/icono-180.png', 'web/icono-192.png', 'web/icono-512.png'];
    for (const f of ['local/generar-web.js', 'local/publicar-pagina.sh', 'apps-script/Index.html', 'web/index.html', ...paraInstalar]) {
      fs.copyFileSync(path.join(base, f), path.join(obra, f));
    }
    // Un verificar.sh de mentira: el de verdad correría esta misma suite
    // adentro de sí misma. Deja una marca para saber que lo llamaron, y se
    // rompe cuando existe local/verificacion-rota.
    fs.writeFileSync(path.join(obra, 'verificar.sh'),
      '#!/bin/bash\ncd "$(dirname "$0")"\necho x >> local/verificaciones\n' +
      '[ -f local/verificacion-rota ] && { echo "1 FALLA una prueba"; exit 1; }\necho "TODO VERIFICADO"\n');
    fs.chmodSync(path.join(obra, 'verificar.sh'), 0o755);
    fs.writeFileSync(path.join(obra, '.gitignore'), 'local/verificaciones\nlocal/verificacion-rota\n');
    const verificaciones = () => {
      try { return fs.readFileSync(path.join(obra, 'local', 'verificaciones'), 'utf8').split('\n').filter(Boolean).length; }
      catch (e) { return 0; }
    };
    git(obra, 'init', '-q', '-b', 'main');
    git(obra, 'add', '-A');
    git(obra, 'commit', '-q', '-m', 'La app, de prueba');
    git(obra, 'remote', 'add', 'origin', remoto);
    const enGhPages = () => git(remoto, 'show', 'gh-pages:index.html') + '\n';
    const commitsGhPages = () => Number(git(remoto, 'rev-list', '--count', 'gh-pages'));
    const paginaObra = () => fs.readFileSync(path.join(obra, 'web', 'index.html'), 'utf8');

    const rev = correr(obra, '--revisar');
    caso('--revisar con todo commiteado pasa y no publica nada',
      rev.status === 0 && commitsGhPages() === 1, rev.stdout + rev.stderr);

    caso('--revisar también corre ./verificar.sh', verificaciones() === 1, 'veces: ' + verificaciones());

    const r1 = correr(obra);
    caso('publica web/index.html en gh-pages', r1.status === 0 && enGhPages() === paginaObra(), r1.stdout + r1.stderr);
    // Para instalarla en el celular hacen falta el manifest y los íconos al lado
    // de la página: sin ellos «Agregar a inicio» deja un atajo común, sin nombre ni ícono.
    const archivoEnGhPages = (f) => execFileSync('git', ['show', 'gh-pages:' + f], { cwd: remoto, env, stdio: ['ignore', 'pipe', 'pipe'] });
    caso('publica también el manifest y los tres íconos, byte por byte',
      ['manifest.webmanifest', 'icono-180.png', 'icono-192.png', 'icono-512.png'].every(
        f => archivoEnGhPages(f).equals(fs.readFileSync(path.join(obra, 'web', f)))), r1.stdout + r1.stderr);
    caso('antes de publicar corre ./verificar.sh', verificaciones() === 2, 'veces: ' + verificaciones());
    caso('suma un commit a la historia de gh-pages, no la pisa', commitsGhPages() === 2, 'commits: ' + commitsGhPages());
    const mensaje = git(remoto, 'log', '-1', '--format=%B', 'gh-pages');
    const corto = git(obra, 'rev-parse', '--short', 'HEAD');
    caso('el commit de gh-pages dice de qué commit de main sale', mensaje.indexOf(corto) !== -1, mensaje);
    caso('no deja carpetas de trabajo colgadas', git(obra, 'worktree', 'list').split('\n').length === 1,
      git(obra, 'worktree', 'list'));

    const r2 = correr(obra);
    caso('si gh-pages ya tiene esta página, no hace otro commit',
      r2.status === 0 && commitsGhPages() === 2, r2.stdout + r2.stderr);

    // Una página nueva, commiteada, con la verificación en rojo. Pasó el
    // 23/9/2026 en una copia de prueba: con un error de sintaxis en Index.html
    // el script decía "página publicada" y verificar.sh salía con 1.
    fs.appendFileSync(path.join(obra, 'apps-script', 'Index.html'), '\n<!-- cambio nuevo -->\n');
    execFileSync('node', [path.join(obra, 'local', 'generar-web.js')], { cwd: obra, env, stdio: 'pipe' });
    git(obra, 'commit', '-q', '-am', 'Un cambio en la página');
    const cabeza = git(obra, 'rev-parse', 'HEAD');
    fs.writeFileSync(path.join(obra, 'local', 'verificacion-rota'), '');
    const r4 = correr(obra);
    caso('si la verificación no pasa, no publica', r4.status !== 0 && commitsGhPages() === 2, r4.stdout + r4.stderr);
    caso('y lo dice, con lo que falló', /verificación/i.test(r4.stdout) && /FALLA una prueba/.test(r4.stdout), r4.stdout + r4.stderr);
    const rev3 = correr(obra, '--revisar');
    caso('--revisar tampoco da por buena una página que no pasa la verificación', rev3.status !== 0, rev3.stdout + rev3.stderr);
    // desplegar.sh ya corrió verificar.sh y avisa con el commit que verificó.
    // Una variable que quedó exportada de otro commit no alcanza.
    const r5 = spawnSync('bash', [path.join(obra, 'local', 'publicar-pagina.sh')],
      { cwd: obra, env: Object.assign({}, env, { VERIFICADO_EN: 'otro-commit' }), encoding: 'utf8' });
    caso('VERIFICADO_EN de otro commit no saltea la verificación', r5.status !== 0 && commitsGhPages() === 2, r5.stdout + r5.stderr);
    const antes = verificaciones();
    const r6 = spawnSync('bash', [path.join(obra, 'local', 'publicar-pagina.sh')],
      { cwd: obra, env: Object.assign({}, env, { VERIFICADO_EN: cabeza }), encoding: 'utf8' });
    caso('llamado desde desplegar.sh (VERIFICADO_EN con este commit) no verifica dos veces y publica',
      r6.status === 0 && commitsGhPages() === 3 && verificaciones() === antes, r6.stdout + r6.stderr);
    fs.unlinkSync(path.join(obra, 'local', 'verificacion-rota'));

    // Un cambio en Index.html sin commitear: se publicaría algo que no está en
    // ningún commit de main y nadie sabría de dónde salió.
    fs.appendFileSync(path.join(obra, 'apps-script', 'Index.html'), '\n<!-- cambio sin commitear -->\n');
    const rev2 = correr(obra, '--revisar');
    caso('--revisar se planta con Index.html sin commitear', rev2.status !== 0 && commitsGhPages() === 3, rev2.stdout + rev2.stderr);
    const r3 = correr(obra);
    caso('con cambios sin commitear no publica', r3.status !== 0 && commitsGhPages() === 3, r3.stdout + r3.stderr);
    caso('y dice qué hacer, en castellano', /commit/i.test(r3.stdout + r3.stderr) && !/fatal:/.test(r3.stdout), r3.stdout + r3.stderr);
    git(obra, 'checkout', '-q', '--', 'apps-script/Index.html');

    // El manifest y los íconos cuentan igual que la página.
    // «Ya tiene esta página» no alcanza si solo cambió un ícono.
    const icono = path.join(obra, 'web', 'icono-192.png');
    fs.appendFileSync(icono, Buffer.from([0, 1, 2, 3]));
    const r7 = correr(obra);
    caso('un ícono modificado sin commitear frena la publicación', r7.status !== 0 && commitsGhPages() === 3, r7.stdout + r7.stderr);
    git(obra, 'commit', '-q', '-am', 'Un ícono nuevo');
    const r8 = correr(obra);
    caso('si solo cambió un ícono, publica igual (no dice que ya está todo)',
      r8.status === 0 && commitsGhPages() === 4 && archivoEnGhPages('icono-192.png').equals(fs.readFileSync(icono)), r8.stdout + r8.stderr);
    const r9 = correr(obra);
    caso('y con todo igual otra vez, no hace otro commit', r9.status === 0 && commitsGhPages() === 4, r9.stdout + r9.stderr);
    const manifest = path.join(obra, 'web', 'manifest.webmanifest');
    const textoManifest = fs.readFileSync(manifest, 'utf8');
    fs.writeFileSync(manifest, textoManifest.replace('Clorofila Hoy', 'Otro nombre'));
    git(obra, 'commit', '-q', '-am', 'Otro nombre');
    const r10 = correr(obra);
    caso('si solo cambió el manifest, publica igual',
      r10.status === 0 && commitsGhPages() === 5 && /Otro nombre/.test(archivoEnGhPages('manifest.webmanifest').toString()), r10.stdout + r10.stderr);
    fs.unlinkSync(manifest);
    const r11 = correr(obra);
    caso('si falta el manifest, no publica y lo dice', r11.status !== 0 && /manifest/.test(r11.stdout) && commitsGhPages() === 5, r11.stdout + r11.stderr);
    git(obra, 'checkout', '-q', '--', 'web/manifest.webmanifest');
    fs.copyFileSync(icono, path.join(obra, 'web', 'icono-96.png'));
    const r12 = correr(obra);
    caso('un ícono nuevo sin commitear (archivo suelto) no se publica',
      r12.status !== 0 && /commite/.test(r12.stdout) && commitsGhPages() === 5, r12.stdout + r12.stderr);
  } catch (e) {
    caso('el repositorio de mentira se pudo armar', false, (e.stderr || '') + e.message);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

console.log('\n' + (corridos - fallas) + '/' + corridos + ' pasan');
if (fallas) process.exit(1);
