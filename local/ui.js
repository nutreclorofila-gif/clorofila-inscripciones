// Carga el JavaScript de la página real en Node, con un DOM de mentira.
// Lo usan las pruebas de vistas y la de datos hostiles: las dos necesitan
// pintar la interfaz de verdad, no una imitación.
const fs = require('fs'), path = require('path');
const base = path.join(__dirname, '..');

function cargarUI(datos, novedades) {
  const html = fs.readFileSync(path.join(base, 'apps-script', 'Index.html'), 'utf8');
  const js = html.split('<script>')[1].split('</script>')[0];

  const nodo = () => ({
    textContent: '', value: '', disabled: false, dataset: {},
    classList: { add() {}, remove() {}, contains: () => false },
    addEventListener() {}, appendChild() {}, removeChild() {}, focus() {},
    querySelector: () => null, querySelectorAll: () => []
  });
  const escrito = {};
  const document = {
    getElementById: (id) => {
      const n = nodo();
      Object.defineProperty(n, 'innerHTML', { get: () => escrito[id] || '', set: (v) => { escrito[id] = v; } });
      return n;
    },
    querySelector: () => nodo(), querySelectorAll: () => [],
    createElement: nodo, body: nodo(), addEventListener() {}
  };
  const localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
  const window = { google: null, addEventListener() {}, confirm: () => false, location: { href: '' } };

  // Portapapeles de mentira, para poder ver qué se copia.
  const copiado = { texto: null };
  const navigator = { clipboard: { writeText: (t) => { copiado.texto = t; return Promise.resolve(); } } };

  const api = new Function('document', 'localStorage', 'window', 'navigator', 'setTimeout', 'fetch',
    js + '\nDATOS = arguments[6]; NOVEDADES = arguments[7] || null;' +
    '\nreturn {tarjetaGrupo,sinMontos,filaProxima,opcionesDeDia,vistaRegalos,regalosPorConfirmar,tarjetaAgenda,vistaTareas,ordenarRecordatorios,ordenarToDo,cantidadDeTareas,hayTareasAtrasadas,pintarSolapas,vistaCupos,vistaPlata,vistaGente,vistaGrupos,tarjetaGrupoEnCupos,gruposEnCupos,fechaLocal,vistaAlertas,vistaInicio,proximasFechas,comoVienen,tallerCorto,avisoDeNovedades,contacto,persona,enEspera,coincideBusqueda,sinAcentos,copiarLista,cuandoEs,hora,plata,esc,' +
    // Lo mismo que tocar a una persona: abre sus botones de contacto.
    'abrirContacto:function(k){CONTACTOS[k]=true;},' +
    // Lo mismo que tocar cada tarjeta de Cupos. Sin esto ninguna prueba pintaba
    // la gente de adentro (persona(), su chip de pago, la espera de esa edición):
    // se podía sacar el escape del nombre y todo seguía en verde. Con las
    // tarjetas abiertas se ven montos a propósito: cerrarlas antes de mirar la portada.
    'abrirTodas:function(){DATOS.ediciones.forEach(function(e){ABIERTAS[e.id]=true;});},' +
    'cerrarTodas:function(){ABIERTAS={};},' +
    // Lo mismo que tocar una tarjeta suelta (un grupo en Cupos: 'grupo-<fila>').
    'abrir:function(id){ABIERTAS[id]=true;}};')
    (document, localStorage, window, navigator, () => {},
     () => Promise.reject(new Error('sin red')), datos, novedades);
  api.verEscrito = (id) => escrito[id] || '';
  api.verCopiado = () => copiado.texto;
  return api;
}

module.exports = { cargarUI };
