// Casos límite: escenarios plausibles de la planilla que podrían romper la app.
// Cada caso dice qué espera y por qué importa.
const { cargar } = require('./cargar.js');
const G = cargar();

let fallas = 0, corridos = 0;
function caso(nombre, porque, fn) {
  corridos++;
  try {
    const r = fn();
    if (r === true) { console.log('  ok   ' + nombre); return; }
    fallas++;
    console.log('  FALLA ' + nombre + '\n        ' + r + '\n        importa porque: ' + porque);
  } catch (e) {
    fallas++;
    console.log('  ERROR ' + nombre + '\n        ' + e.message + '\n        importa porque: ' + porque);
  }
}

const H = ['nombre','email','celular','actividad','horario','medio','comprobante','monto','verif','fecha','Edición'];
const fila = (o) => [o.nombre||'', o.email||'', '', o.actividad||'', o.horario||'', o.medio||'',
                     o.comprobante||'', o.monto||'', '', o.fecha||'', o.edicion||''];
const HOY = new Date(2026, 9, 15); // 15 de octubre de 2026

console.log('\n--- 1. Curso con grupos de distinta vigencia ---');
caso(
  'un grupo cerrado del mismo curso no dispara "no cuenta en ningún grupo"',
  'el Panel tiene grupos que se cierran uno por uno; un falso positivo acá haría desconfiar de todas las alertas',
  () => {
    const crudo = {
      panelValores: [
        ['Actividad','Edición','Cupo','Anotados','Quedan','Estado'],
        ['Curso de cocina','Curso de cocina — Octubre 2026 (Mañana)','15','1','14','Abierto'],
        ['Curso de cocina','Curso de cocina — Octubre 2026 (Tarde)','15','1','14','Cerrado']
      ],
      panelFormulas: [
        ['','','','','',''],
        ['','','','=COUNTIFS(\'Inscriptos Octubre 2026\'!K:K;"Curso de cocina — Octubre 2026";\'Inscriptos Octubre 2026\'!E:E;"Mañana*")','',''],
        ['','','','=COUNTIFS(\'Inscriptos Octubre 2026\'!K:K;"Curso de cocina — Octubre 2026";\'Inscriptos Octubre 2026\'!E:E;"Tarde*")','','']
      ],
      hojas: { 'Inscriptos Octubre 2026': [H,
        fila({nombre:'Ana', actividad:'Curso de cocina', horario:'Mañana', monto:'12200', edicion:'Curso de cocina — Octubre 2026'}),
        fila({nombre:'Beto', actividad:'Curso de cocina', horario:'Tarde', monto:'12200', edicion:'Curso de cocina — Octubre 2026'})
      ]},
      generadoEn: HOY.toISOString()
    };
    const e = G.construirEstado(crudo, HOY);
    const falsas = e.alertas.filter(a => a.tipo === 'sin_grupo');
    return falsas.length === 0 ? true
      : 'levantó ' + falsas.length + ' alerta(s) falsa(s): ' + falsas.map(a => a.texto).join(' | ');
  }
);

console.log('\n--- 2. Fila del curso con horario que no matchea ningún grupo ---');
caso(
  'SÍ avisa cuando el horario no cae en ningún grupo',
  'es el agujero real: esa persona no suma al cupo de nadie y desaparece sin aviso',
  () => {
    const crudo = {
      panelValores: [
        ['Actividad','Edición','Cupo','Anotados','Quedan','Estado'],
        ['Curso de cocina','Curso de cocina — Octubre 2026 (Mañana)','15','1','14','Abierto']
      ],
      panelFormulas: [['','','','','',''],
        ['','','','=COUNTIFS(\'Inscriptos Octubre 2026\'!K:K;"Curso de cocina — Octubre 2026";\'Inscriptos Octubre 2026\'!E:E;"Mañana*")','','']],
      hojas: { 'Inscriptos Octubre 2026': [H,
        fila({nombre:'Ana', actividad:'Curso de cocina', horario:'Mañana', monto:'12200', edicion:'Curso de cocina — Octubre 2026'}),
        fila({nombre:'Perdida', actividad:'Curso de cocina', horario:'', monto:'12200', edicion:'Curso de cocina — Octubre 2026'})
      ]},
      generadoEn: HOY.toISOString()
    };
    const e = G.construirEstado(crudo, HOY);
    const a = e.alertas.filter(x => x.tipo === 'sin_grupo');
    return a.length === 1 && /Perdida/.test(a[0].texto) ? true
      : 'esperaba 1 alerta sobre "Perdida", hubo ' + a.length + ': ' + a.map(x=>x.texto).join(' | ');
  }
);

caso(
  'una fila marcada «Sin pago, no inscripta» no avisa: ni sin grupo, ni sin edición, ni fuera de cupo',
  'es una marca a propósito de alguien que no se anotó (14/12): en rojo hacía creer que había una inscripción perdida',
  () => {
    const crudo = {
      panelValores: [
        ['Actividad','Edición','Cupo','Anotados','Quedan','Estado'],
        ['Curso de cocina','Curso de cocina — Octubre 2026 (Mañana)','15','1','14','Abierto']
      ],
      panelFormulas: [['','','','','',''],
        ['','','','=COUNTIFS(\'Inscriptos Octubre 2026\'!K:K;"Curso de cocina — Octubre 2026";\'Inscriptos Octubre 2026\'!E:E;"Mañana*")','','']],
      hojas: { 'Inscriptos Octubre 2026': [H,
        fila({nombre:'Ana', actividad:'Curso de cocina', horario:'Mañana', monto:'12200', edicion:'Curso de cocina — Octubre 2026'}),
        fila({nombre:'Marca', actividad:'Curso de cocina', horario:'Sin pago, no inscripta (consultó por la mañana)', monto:'', edicion:'Curso de cocina — Octubre 2026'}),
        fila({nombre:'Perdida', actividad:'Curso de cocina', horario:'', monto:'12200', edicion:'Curso de cocina — Octubre 2026'})
      ]},
      generadoEn: HOY.toISOString()
    };
    const e = G.construirEstado(crudo, HOY);
    const deMarca = e.alertas.filter(x => /Marca/.test(x.texto));
    const perdida = e.alertas.filter(x => x.tipo === 'sin_grupo' && /Perdida/.test(x.texto));
    const fuera = (e.fueraDeCupo || []).filter(x => x.nombre === 'Marca');
    return deMarca.length === 0 && perdida.length === 1 && fuera.length === 0 ? true
      : 'alertas de la marca: ' + deMarca.map(x => x.texto).join(' | ') + ' · Perdida: ' + perdida.length + ' · fuera de cupo: ' + fuera.length;
  }
);

console.log('\n--- 3. Panel con basura ---');
caso(
  'ignora la fila de la fórmula de avisos y las filas vacías',
  'el Panel real tiene una fórmula suelta en A11 en el medio de la tabla',
  () => {
    const crudo = {
      panelValores: [
        ['Actividad','Edición','Cupo','Anotados','Quedan','Estado'],
        ['Taller','Taller — 20/10/2026','12','2','10','Abierto'],
        ['⚠️ algo'], [], ['','','','','',''],
        ['Taller','Taller — 25/10/2026','12','0','12','Abierto']
      ],
      panelFormulas: [['','','','','',''],
        ['','','','=COUNTIF(\'Inscriptos Octubre 2026\'!K:K;B2)','',''],
        [''],[],['','','','','',''],
        ['','','','=COUNTIF(\'Inscriptos Octubre 2026\'!K:K;B6)','','']],
      hojas: { 'Inscriptos Octubre 2026': [H,
        fila({nombre:'Ana', monto:'2600', edicion:'Taller — 20/10/2026'}),
        fila({nombre:'Beto', monto:'2600', edicion:'Taller — 20/10/2026'})
      ]},
      generadoEn: HOY.toISOString()
    };
    const e = G.construirEstado(crudo, HOY);
    return e.ediciones.length === 2 ? true : 'leyó ' + e.ediciones.length + ' ediciones en vez de 2';
  }
);

console.log('\n--- 4. Hoja de inscriptos vacía ---');
caso(
  'no explota con una pestaña recién creada, sin filas',
  'cada mes se crea la pestaña del mes siguiente antes de que se anote nadie',
  () => {
    const crudo = {
      panelValores: [['Actividad','Edición','Cupo','Anotados','Quedan','Estado'],
        ['Taller','Taller — 20/11/2026','12','0','12','Abierto']],
      panelFormulas: [['','','','','',''],
        ['','','','=COUNTIF(\'Inscriptos Noviembre 2026\'!K:K;B2)','','']],
      hojas: { 'Inscriptos Noviembre 2026': [] },
      generadoEn: HOY.toISOString()
    };
    const e = G.construirEstado(crudo, HOY);
    return e.ediciones.length === 1 && e.ediciones[0].personas.length === 0 && e.resumen.recaudado === 0
      ? true : 'estado raro: ' + JSON.stringify(e.resumen);
  }
);

console.log('\n--- 5. Pago que dice "ya esta pago" sin número ---');
caso(
  'no lo da por pagado en silencio',
  'un texto sin monto no prueba un pago; darlo por bueno esconde plata que puede faltar',
  () => {
    const f = { nombre:'Ignacio', comprobante:'no tengo / ya esta pago', montoTexto:'no tengo / ya esta pago', medioPago:'transferencia' };
    const p = G.evaluarPago(f, { esCurso: true });
    return p.estadoPago === 'revisar'
      ? true : 'lo marcó como "' + p.estadoPago + '" en vez de "revisar" (nota: ' + p.nota + ')';
  }
);

console.log('\n--- 6. Acompañante real ---');
caso(
  'el acompañante sin monto queda como cubierto, no como deudor',
  'hay muchos; marcarlos deudores llenaría las alertas de ruido y le haría perseguir gente que ya pagó',
  () => {
    const f = { nombre:'Acompañante sin nombre de Fulana', comprobante:'Tikzet - mismo pago que Fulana (2 entradas)', montoTexto:'', medioPago:'Tikzet' };
    const p = G.evaluarPago(f, { esCurso: false });
    return p.estadoPago === 'cubierto' ? true : 'quedó como "' + p.estadoPago + '"';
  }
);

caso(
  'un invitado de Leo con monto 0 queda sin cargo, no como monto que no se entiende',
  '22/10: el invitado del tapeo salía como aviso de pago con «El monto no se entiende: "0"»',
  () => {
    const p = G.evaluarPago({ nombre:'Invitado Prueba (invitado de Leo)', comprobante:'', montoTexto:'0', medioPago:'' }, { esCurso: false });
    return (p.estadoPago === 'cubierto' && /Invitado/.test(p.nota)) || 'quedó como "' + p.estadoPago + '" (' + p.nota + ')';
  }
);
caso(
  'quien usa un pago a favor con monto 0 queda cubierto',
  '24/10: pagó un taller que no se hizo y lo usa para otro; salía «El monto no se entiende»',
  () => {
    const p = G.evaluarPago({ nombre:'Fulana Prueba (taller a favor)', comprobante:'', montoTexto:'0', medioPago:'' }, { esCurso: false });
    return (p.estadoPago === 'cubierto' && /a favor/.test(p.nota)) || 'quedó como "' + p.estadoPago + '" (' + p.nota + ')';
  }
);
caso(
  'un 0 sin decir invitado sigue yendo a revisar',
  'un 0 puede ser alguien que todavía no pagó: darlo por bueno escondería una deuda',
  () => {
    const p = G.evaluarPago({ nombre:'Fulana Prueba', comprobante:'', montoTexto:'0', medioPago:'' }, { esCurso: false });
    return p.estadoPago === 'revisar' || 'quedó como "' + p.estadoPago + '"';
  }
);

console.log('\n--- 7. Una fila no puede contarse dos veces ---');
caso(
  'dos ediciones del Panel con la misma regla no duplican a la misma persona',
  'un copiar-pegar mal hecho en el Panel inflaría los anotados sin que se note',
  () => {
    const crudo = {
      panelValores: [['Actividad','Edición','Cupo','Anotados','Quedan','Estado'],
        ['Taller','Taller — 20/10/2026','12','1','11','Abierto'],
        ['Taller','Taller — 20/10/2026 (copia)','12','1','11','Abierto']],
      panelFormulas: [['','','','','',''],
        ['','','','=COUNTIF(\'Inscriptos Octubre 2026\'!K:K;B2)','',''],
        ['','','','=COUNTIF(\'Inscriptos Octubre 2026\'!K:K;"Taller — 20/10/2026")','','']],
      hojas: { 'Inscriptos Octubre 2026': [H, fila({nombre:'Ana', monto:'2600', edicion:'Taller — 20/10/2026'})] },
      generadoEn: HOY.toISOString()
    };
    const e = G.construirEstado(crudo, HOY);
    // El recaudado total NO debe contar los $2.600 dos veces.
    return e.resumen.recaudado === 2600
      ? true : 'el recaudado dio ' + e.resumen.recaudado + ' en vez de 2600 (contó a Ana dos veces)';
  }
);

console.log('\n--- 8. Curso pagado en cuotas ---');
caso(
  'una cuota de $4.800 es pago parcial y faltan las otras dos ($9.600), no "pagó"',
  'es el caso normal del curso: son 3 meses de $4.800. Darlo por completo perdería $9.600 por persona, ' +
  'y calcularlo contra los $12.200 del pago bonificado decía $7.400',
  () => {
    const p = G.evaluarPago({ nombre:'X', montoTexto:'4800', comprobante:'123456789', medioPago:'transferencia' }, { esCurso: true });
    return p.estadoPago === 'parcial' && p.saldo === 9600 && /1 de 3 cuotas/.test(p.nota)
      ? true : 'estado ' + p.estadoPago + ', saldo ' + p.saldo + ', nota ' + p.nota;
  }
);
caso(
  'una seña que no es una cuota se cuenta contra el pago bonificado',
  'quien seña $3.000 no eligió pagar por mes: le falta hasta $12.200, no hasta $14.400',
  () => {
    const p = G.evaluarPago({ nombre:'X', montoTexto:'3000' }, { esCurso: true });
    return p.estadoPago === 'parcial' && p.saldo === 9200 && /Seña/.test(p.nota)
      ? true : 'estado ' + p.estadoPago + ', saldo ' + p.saldo + ', nota ' + p.nota;
  }
);

console.log('\n--- 9. Edición sin fecha legible ---');
caso(
  'una edición vieja sin fecha en el nombre y cerrada no se muestra como vigente',
  'las del curso de agosto se llaman "Curso de cocina — Martes 19-21h", sin fecha ninguna',
  () => G.estaVigente('Curso de cocina — Martes 19-21h', false, HOY) === false
    ? true : 'la dio por vigente'
);
caso(
  'esa misma edición SÍ se muestra si está marcada Abierto',
  'si Leo la reabre a mano, tiene que aparecer aunque el nombre no diga fecha',
  () => G.estaVigente('Curso de cocina — Martes 19-21h', true, HOY) === true
    ? true : 'no la mostró pese a estar abierta'
);

console.log('\n--- 10. El día de la edición todavía cuenta ---');
caso(
  'el taller de hoy sigue siendo vigente el mismo día',
  'si desapareciera la mañana del taller, perdería la lista de quién viene justo cuando más la necesita',
  () => G.estaVigente('Taller — 15/10/2026', false, HOY) === true
    ? true : 'lo dio por pasado el mismo día'
);

console.log('\n--- 11. Columnas movidas en una pestaña de inscriptos ---');
// Las pestañas de inscriptos se leían por posición. Si se intercambiaban H (monto)
// e I (pago verificado), ninguna fórmula del Panel se enteraba: el cobrado quedaba
// en $0 y toda la gente "Sin pago", sin una sola alerta alta.
const HR = ['nombre','email','celular','actividad','horario','medio de pago','número comprobante',
            'monto abonado','pago verificado','fecha inscripción','Edición'];
const ED11 = 'Taller — 20/10/2026';
function conColumnas(cambiar) {
  const filas = [HR.slice(),
    ['Ana','a@x.com','','Taller','','transferencia','111111111','2600','','01/10/2026',ED11],
    ['Beto','b@x.com','','Taller','','transferencia','222222222','2600','','02/10/2026',ED11],
    ['Caro','c@x.com','','Taller','','transferencia','333333333','2600','','03/10/2026',ED11]];
  cambiar(filas);
  return G.construirEstado({
    panelValores: [['Actividad','Edición','Cupo','Anotados','Quedan','Estado'],
                   ['Taller', ED11, '12', '3', '9', 'Abierto']],
    panelFormulas: [['','','','','',''], ['','','',"=COUNTIF('Inscriptos Octubre 2026'!K:K;B2)",'','']],
    hojas: { 'Inscriptos Octubre 2026': filas }, extras: {}, generadoEn: HOY.toISOString()
  }, HOY);
}
const intercambiar = (i, j) => (filas) => filas.forEach(f => { const x = f[i]; f[i] = f[j]; f[j] = x; });
const resumen11 = (e) => 'cobrado ' + e.resumen.recaudado + ', pendientes ' + e.resumen.pendientes +
  ', alertas ' + e.alertas.map(a => a.nivel + '/' + a.tipo).join(' ');
caso(
  'con las columnas en su lugar lee la plata y no avisa nada',
  'es la planilla de hoy: una alerta ahí sería ruido',
  () => {
    const e = conColumnas(() => {});
    return e.resumen.recaudado === 7800 && e.alertas.length === 0 ? true : resumen11(e);
  }
);
caso(
  'monto y pago verificado intercambiados: la plata se sigue leyendo bien',
  'antes daba cobrado $0 y a todos "Sin pago", sin avisar: le haría perseguir gente que pagó',
  () => {
    const e = conColumnas(intercambiar(7, 8));
    return e.resumen.recaudado === 7800 && e.resumen.pendientes === 0 && e.alertas.length === 0 ? true : resumen11(e);
  }
);
caso(
  'comprobante y monto intercambiados: el número de comprobante no se suma como plata',
  'antes el cobrado subía a cientos de millones',
  () => {
    const e = conColumnas(intercambiar(6, 7));
    return e.resumen.recaudado === 7800 && e.alertas.length === 0 ? true : resumen11(e);
  }
);
caso(
  'si la columna del monto se renombra y no se encuentra, avisa con una alerta alta',
  'la app la sigue leyendo en su lugar de siempre, pero puede ser la equivocada: hay que decirlo',
  () => {
    const e = conColumnas((filas) => { filas[0][7] = 'importe'; });
    const a = e.alertas.filter(x => x.tipo === 'columnas');
    if (e.resumen.recaudado !== 7800) return 'la plata dejó de leerse: ' + resumen11(e);
    if (a.length !== 1 || a[0].nivel !== 'alta') return 'esperaba 1 alerta alta de columnas: ' + resumen11(e);
    if (!/Inscriptos Octubre 2026/.test(a[0].texto) || !/monto/.test(a[0].texto)) return 'no dice qué falta ni dónde: ' + a[0].texto;
    return true;
  }
);

console.log('\n--- 12. El Estado del Panel ---');
// Solo se aceptaba "Abierto". Con "Abierta" (la edición es femenino) todo quedaba
// como cerrado, y una edición sin fecha en el nombre desaparecía de las vigentes.
function conEstado(estado, edicion, encabezados) {
  const ed = edicion || 'Taller — 20/10/2026';
  return G.construirEstado({
    panelValores: [encabezados || ['Actividad','Edición','Cupo','Anotados','Quedan','Estado'],
                   ['Taller', ed, '12', '0', '12', estado]],
    panelFormulas: [['','','','','',''], ['','','',"=COUNTIF('Inscriptos Octubre 2026'!K:K;B2)",'','']],
    hojas: { 'Inscriptos Octubre 2026': [H] }, extras: {}, generadoEn: HOY.toISOString()
  }, HOY);
}
caso(
  '"Abierta" cuenta como abierta',
  'la edición es femenino: escribirlo así es lo más natural',
  () => {
    const e = conEstado('Abierta');
    return e.ediciones[0].abierta === true && e.alertas.length === 0 ? true
      : 'abierta=' + e.ediciones[0].abierta + ', alertas ' + e.alertas.map(a => a.tipo).join(' ');
  }
);
caso(
  'una edición sin fecha marcada "Abierta" sigue vigente',
  'si no, se iba a "ediciones que ya pasaron" con su gente y su plata, sin avisar',
  () => conEstado('Abierta', 'Curso de cocina — Jueves 10-12h').ediciones[0].vigente === true || 'la dio por pasada'
);
caso(
  'un Estado que no se entiende se avisa',
  'la app lo toma como cerrado: hay que saberlo',
  () => {
    const a = conEstado('Lleno').alertas.filter(x => x.tipo === 'estado_raro');
    return a.length === 1 && /Lleno/.test(a[0].texto) && /^Revisar/.test(a[0].texto) && /fila 2 del Panel/i.test(a[0].detalle) ? true
      : 'alertas: ' + JSON.stringify(a);
  }
);
caso(
  'una columna agregada antes de Estado se avisa con una alerta alta',
  'el Estado pasa a la columna G, que la app no lee, y todo queda como cerrado sin decir nada',
  () => {
    const e = conEstado('2600', null, ['Actividad','Edición','Cupo','Anotados','Quedan','Precio']);
    const a = e.alertas.filter(x => x.tipo === 'panel_columnas');
    return a.length === 1 && a[0].nivel === 'alta' && /Estado/.test(a[0].detalle) && /Precio/.test(a[0].detalle) ? true
      : 'alertas: ' + e.alertas.map(x => x.nivel + '/' + x.tipo + ' ' + x.detalle).join(' | ');
  }
);

console.log('\n--- 13. Sobrecupo, fórmula ilegible y Panel lleno ---');
// Estas tres alertas funcionaban, pero ninguna prueba las hacía saltar: se
// podían apagar y todo seguía en verde. Y son la única señal de lo que avisan:
// sin la de sobrecupo, un taller con gente de más se ve como uno lleno; sin la
// de fórmula, una edición con gente se ve vacía y no se sabe por qué.
const ED13 = 'Taller de prueba — 20/10/2026';
function conSobrecupo(estado, formula, panelLleno, hoy) {
  return G.construirEstado({
    panelValores: [['Actividad','Edición','Cupo','Anotados','Quedan','Estado'],
                   ['Taller de prueba', ED13, '1', '2', '-1', estado]],
    panelFormulas: [['','','','','',''], ['','','', formula, '','']],
    hojas: { 'Inscriptos Octubre 2026': [H,
      fila({nombre:'Ana', monto:'2600', edicion:ED13}),
      fila({nombre:'Beto', monto:'2600', edicion:ED13})
    ]},
    extras: {}, panelLleno: panelLleno, generadoEn: (hoy || HOY).toISOString()
  }, hoy || HOY);
}
const FORMULA13 = "=COUNTIF('Inscriptos Octubre 2026'!K:K;\"" + ED13 + "\")";
const deTipo13 = (e, t) => e.alertas.filter(a => a.tipo === t);
const lista13 = (e) => e.alertas.map(a => a.nivel + '/' + a.tipo).join(' ') || '(ninguna)';
caso(
  'una edición abierta con gente de más da UNA alerta alta de sobrecupo',
  'es un lugar que se vendió dos veces: hay que llamar a alguien antes del día',
  () => {
    const e = conSobrecupo('Abierto', FORMULA13);
    const a = deTipo13(e, 'sobrecupo');
    if (a.length !== 1 || a[0].nivel !== 'alta') return 'alertas: ' + lista13(e);
    if (!/1 persona de más/.test(a[0].texto)) return 'no dice cuántos sobran: ' + a[0].texto;
    // El Panel y las filas dicen lo mismo (2): no hay descuadre que avisar.
    return deTipo13(e, 'descuadre').length === 0 || 'avisó un descuadre que no hay: ' + lista13(e);
  }
);
caso(
  'cerrada pero todavía por venir, el sobrecupo es un aviso medio',
  'ya no se anota nadie más, pero la gente de más sigue viniendo el mismo día',
  () => {
    const e = conSobrecupo('Cerrado', FORMULA13);
    const a = deTipo13(e, 'sobrecupo');
    return (a.length === 1 && a[0].nivel === 'media') || 'alertas: ' + lista13(e);
  }
);
caso(
  'si ya empezó, el sobrecupo no avisa',
  'Leo, 24/10: el curso de octubre ya en marcha con uno de más daba un cartel rojo que «no tiene sentido»',
  () => {
    const e = conSobrecupo('Abierto', FORMULA13, false, new Date(2026, 9, 21, 10));
    if (deTipo13(e, 'sobrecupo').length) return 'avisó: ' + lista13(e);
    // El mismo día todavía avisa: la gente de más viene esa noche.
    const ese = conSobrecupo('Abierto', FORMULA13, false, new Date(2026, 9, 20, 10));
    return deTipo13(ese, 'sobrecupo').length === 1 || 'el mismo día no avisó: ' + lista13(ese);
  }
);
caso(
  'si ya empezó, tampoco avisa «queda 1 lugar»',
  '9/11: el curso de octubre, en marcha y Abierto todo el año, daba «queda 1 lugar»',
  () => {
    const casi = (hoy) => G.construirEstado({
      panelValores: [['Actividad','Edición','Cupo','Anotados','Quedan','Estado'], ['Taller de prueba', ED13, '4', '3', '1', 'Abierto']],
      panelFormulas: [['','','','','',''], ['','','', FORMULA13, '','']],
      hojas: { 'Inscriptos Octubre 2026': [H, fila({nombre:'Ana', monto:'2600', edicion:ED13}),
        fila({nombre:'Beto', monto:'2600', edicion:ED13}), fila({nombre:'Caro', monto:'2600', edicion:ED13})] },
      extras: {}, generadoEn: hoy.toISOString()
    }, hoy);
    const antes = casi(HOY), despues = casi(new Date(2026, 9, 21, 10));
    return (deTipo13(antes, 'casi_lleno').length === 1 && deTipo13(despues, 'casi_lleno').length === 0) || lista13(antes) + ' / ' + lista13(despues);
  }
);
caso(
  'una gift card que cubre una parte del curso queda debiendo el resto, no «monto chico»',
  'formulario del curso, 9/11: «Código GC-105 (cubre una parte)» con lo que cubre en el monto, que puede ser menos de $1.000',
  () => {
    const p = G.evaluarPago({ nombre:'Fulana', comprobante:'', montoTexto:'800', medioPago:'Código GC-105 (cubre una parte)' }, { esCurso: true });
    if (p.estadoPago !== 'parcial' || !(p.saldo > 0)) return 'quedó ' + p.estadoPago + ' (' + p.nota + ')';
    const q = G.evaluarPago({ nombre:'Fulana', comprobante:'', montoTexto:'800', medioPago:'transferencia' }, { esCurso: true });
    return q.estadoPago === 'revisar' || 'un monto chico sin gift card quedó ' + q.estadoPago;
  }
);
caso(
  'las filas de prueba del formulario no aparecen entre los que no ocupan cupo',
  'ordenar sheet, 9/11: «Curso de cocina — Marzo 2027 (PRUEBA, anulada)» no es gente',
  () => {
    const r = G.listarFueraDeCupo([
      { clave: 'a', nombre: 'Prueba', hoja: 'Inscriptos Marzo 2027', edicion: 'Curso de cocina — Marzo 2027 (PRUEBA, anulada)' },
      { clave: 'b', nombre: 'Doble', hoja: 'Inscriptos Marzo 2027', edicion: 'Curso de cocina — Marzo 2027 (posible duplicado)' }], {}, HOY);
    return (r.length === 1 && r[0].nombre === 'Doble') || r.map(x => x.nombre).join(',');
  }
);
caso(
  'una fila de prueba o en espera no avisa que no entra; un posible duplicado lo dice así',
  '9/11: aparecieron «PRUEBA Claude 1, 2 y 3 no entra en ninguna edición» al probar el formulario del curso',
  () => {
    const e = G.construirEstado({
      panelValores: [['Actividad','Edición','Cupo','Anotados','Quedan','Estado'], ['Taller de prueba', ED13, '12', '1', '11', 'Abierto']],
      panelFormulas: [['','','','','',''], ['','','', FORMULA13, '','']],
      hojas: { 'Inscriptos Octubre 2026': [H, fila({nombre:'Ana', monto:'2600', edicion:ED13}),
        fila({nombre:'PRUEBA Uno', monto:'1', edicion:'Taller de prueba — 20/10/2026 (PRUEBA, anulada)'}),
        fila({nombre:'Ceci Espera', monto:'2600', edicion:'EN ESPERA: taller del 27/10 solo si queda lugar'}),
        fila({nombre:'Dora Baja', monto:'2600', edicion:'Baja 17/10 (devolución) — era Taller de prueba — 20/10/2026'}),
        fila({nombre:'Eli NoVa', monto:'2600', edicion:'NO ASISTEN (cerrado, decisión de Leo) — Taller de prueba — 20/10/2026'}),
        fila({nombre:'Fede Pasada', monto:'2600', edicion:'PASADA a Marzo f9 (19/12) — Taller de prueba — 20/10/2026'}),
        fila({nombre:'Gise Credito', monto:'2600', edicion:'CRÉDITO PARA FEBRERO (avisó) — Taller de prueba — 20/10/2026'}),
        fila({nombre:'Hugo NoVino', monto:'', edicion:'NO VINO (sin pago) — Taller de prueba — 20/10/2026'}),
        fila({nombre:'Beto Doble', monto:'2600', edicion:'Taller de prueba — 20/10/2026 (posible duplicado)'})] },
      extras: {}, generadoEn: HOY.toISOString()
    }, HOY);
    const h = deTipo13(e, 'huerfana').map(a => a.texto);
    return (h.length === 1 && /Beto Doble: posible inscripción duplicada, no cuenta en el cupo/.test(h[0])) || h.join(' | ') || '(ninguna)';
  }
);
caso(
  'con el número de Anotados escrito a mano, avisa que no puede leer la fórmula',
  'la edición queda con 0 personas aunque tenga gente: sin la alerta, parece vacía',
  () => {
    const e = conSobrecupo('Abierto', '');
    const a = deTipo13(e, 'formula');
    if (a.length !== 1 || a[0].nivel !== 'alta') return 'alertas: ' + lista13(e);
    if (!/escrito a mano/.test(a[0].detalle)) return 'no dice por qué: ' + a[0].detalle;
    if (e.ediciones[0].personas.length !== 0) return 'sin regla le asignó ' + e.ediciones[0].personas.length + ' personas';
    // La alerta de fórmula corta ahí: decir además "el Panel dice 2 y hay 0" es
    // la misma causa contada dos veces.
    return deTipo13(e, 'descuadre').length === 0 || 'avisó dos veces lo mismo: ' + lista13(e);
  }
);
caso(
  'con el Panel en el tope de filas que se leen, avisa',
  'de ahí en más las ediciones nuevas no aparecen en la app y nadie se entera',
  () => {
    const e = conSobrecupo('Abierto', FORMULA13, true);
    const a = deTipo13(e, 'panel_lleno');
    return (a.length === 1 && a[0].nivel === 'alta') || 'alertas: ' + lista13(e);
  }
);
caso(
  'y si no llegó al tope, no dice nada',
  'una alerta que salta sin motivo hace que se dejen de mirar todas',
  () => {
    const e = conSobrecupo('Abierto', FORMULA13);
    return deTipo13(e, 'panel_lleno').length === 0 || 'alertas: ' + lista13(e);
  }
);

console.log('\n--- 14. El revisor de lo que ve Leo ---');
const { revisar, montosALaVista, corridaDeLaNoche } = require('./revisar-app.js');
// El Detalle nombra otra fila antes (22/10: «pagó, Noviembre fila 3»), como en la planilla real.
const rec = (texto) => ({ tipo: 'recordatorio', texto: texto,
  detalle: 'Lo hace: Inscripciones. Ya pagó, Noviembre fila 3. Cuando esté, poné Hecho. En la pestaña "Recordatorios", fila 9.' });
const marcados = (textos) => revisar({ alertas: textos.map(rec) }).map((h) => h.que);

// 25/12: lo que hasta ahora encontraba Leo mirando el celular.
caso('el revisor lista lo que está en rojo, para ver si ya se resolvió', 'tres avisos rojos que vio Leo ya estaban resueltos', () => {
  const al = (nivel, tipo) => revisar({ alertas: [{ nivel, tipo, texto: 'Fulana Prueba: pago en duda', detalle: 'x' }] }).length;
  const r = [al('alta', 'pago'), al('media', 'pago'), al('alta', 'recordatorio')].join();
  return r === '1,0,0' || r;
});
caso('el revisor ve un mail o un historial pegado en un aviso, y no imprime el mail', '24/12: viajaba al teléfono', () => {
  const al = (detalle, texto) => revisar({ alertas: [{ nivel: 'media', tipo: 'x', texto: texto || 'Aviso', detalle }] });
  return (al('Mail: visita@ejemplo.com').length === 1 && al('nota '.repeat(150)).length === 1 && al('nota corta').length === 0 &&
    !/ejemplo/.test(JSON.stringify(al('', 'de visita@ejemplo.com')))) || JSON.stringify(al('Mail: visita@ejemplo.com'));
});
caso('el revisor ve importes en la pantalla, con y sin signo, y no se confunde con fechas', 'los montos van solo en Plata', () => {
  const n = (t) => montosALaVista({ Tareas: '<div>' + t + '</div>' }).length;
  const r = [n('saldo 22.560'), n('pagar $ 500'), n('lun 28/12/2026 a las 18.30'), n('cuota 2 de 3')].join();
  return r === '1,1,0,0' || r;
});
caso('el revisor avisa si las pruebas de la noche fallaron, no corrieron o no terminaron', '24/12: fallaron y no se enteró nadie', () => {
  const D = 86400000, n = (t, dias) => corridaDeLaNoche(t, 100 * D - (dias || 0) * D, 100 * D).length;
  const r = [n('415/415 mutaciones detectadas'), n('405/408 mutaciones detectadas'), n('24/12 03:30 no corrí: hay cambios sin guardar'), n('algo a medias'),
    n(null), n('415/415 mutaciones detectadas', 4), n('no pude aplicarla\n415/415 mutaciones detectadas')].join();
  return r === '0,1,1,1,1,1,1' || r;
});
caso(
  'el revisor marca los seguimientos de chats cargados como Pendiente',
  '22/10: pasaron ocho («¿compró…?», «esperar respuesta», «(IG)», «audios sin escuchar»…) y Leo los veía en la app',
  () => {
    const seguimientos = [
      'Fulana (IG): ¿compró la entrada de pastas? — HOY',
      'Audios sin escuchar: Fulana y Mengano, WhatsApp — HOY',
      'Fulana (WA, anuncio): ¿es la misma que pagó el 18/10? — HOY',
      'Fulana (Empresa Prueba): esperar respuesta a las preguntas de Leo — HOY',
      'Fulana (IG, tapeo): eligió el viernes 13/11 — HOY',
      'Fulana (WA, tapeo): «para noviembre me anoto» — HOY',
      'Mengano (IG): dice que pagó pastas 7/11 — HOY',
      'Mengano (invitado): cargar nombre completo y mail cuando los mande — sin fecha'
    ];
    const m = marcados(seguimientos);
    const faltan = seguimientos.filter((t) => !m.some((x) => x.indexOf(t.slice(0, 30)) !== -1));
    if (faltan.length) return 'no marcó: ' + faltan.join(' | ');
    return revisar({ alertas: [rec(seguimientos[0])] })[0].donde === 'pestaña «Recordatorios» fila 9' ||
      'no dice la fila: ' + revisar({ alertas: [rec(seguimientos[0])] })[0].donde;
  }
);
caso(
  'y deja las deudas, las visitas y las decisiones de Leo',
  'Leo, 15/10: en la app quedan «alguien que pasa por el espacio, alguien que falta pagar»',
  () => {
    const m = marcados([
      'CUOTAS ATRASADAS del curso de agosto: Fulana (WA) debe la 3 — era para el 15/10, ¿se hizo?',
      'Fulana (team building, 10 pers.): elegir fecha entre el 3 y el 11/11, y precio — HOY',
      'Empresa Prueba (Fulana): pidió propuesta de team building para 25 personas — sin fecha',
      'Mengano (IG) viene a pagar el tapeo — MAÑANA'
    ]);
    return m.length === 0 || 'marcó de más: ' + m.join(' | ');
  }
);
caso(
  'el revisor marca un nombre con una nota adentro',
  '22/10: «Fulano (invitado de Leo; faltan nombre completo y mail)» se veía así en la tarjeta',
  () => {
    const ed = (nombre) => ({ ediciones: [{ vigente: true, fecha: '2026-11-13', personas: [{ nombre: nombre, hoja: 'Prueba', fila: 7 }] }] });
    const malo = revisar(ed('Mengano Prueba (invitado de Leo; faltan nombre completo y mail)')).length;
    const bueno = revisar(ed('Acompañante sin nombre de Fulana')).length + revisar(ed('Mengano Prueba (invitado)')).length +
      revisar(ed('Mengano Prueba (padre de Fulana Prueba)')).length + revisar(ed('Fulana Prueba (taller a favor)')).length;
    return (malo === 1 && bueno === 0) || 'malo ' + malo + ', buenos marcados ' + bueno;
  }
);

console.log('\n' + (fallas === 0
  ? 'TODOS LOS CASOS PASAN (' + corridos + ')'
  : fallas + ' DE ' + corridos + ' CASOS FALLAN'));
process.exit(fallas ? 1 : 0);
