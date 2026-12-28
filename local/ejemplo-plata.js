// Una planilla inventada, con fechas relativas a hoy: la usan las pruebas de «Entró» y
// «Falta que digas entró», y sirve para una captura sin datos de nadie.
module.exports = function (hoy) {
  const d2 = (n) => String(n).padStart(2, '0');
  const dia = (n) => { const f = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() + n); return d2(f.getDate()) + '/' + d2(f.getMonth() + 1) + '/' + f.getFullYear(); };
  const ENC = ['nombre', 'email', 'celular', 'actividad', 'horario', 'medio de pago', 'número comprobante', 'monto abonado', 'pago verificado', 'fecha inscripción', 'Edición'];
  const CURSO = 'Curso de cocina — Marzo 2099 (Jueves 10-12h)', T1 = 'Cena y taller de tapeo — ' + dia(20), T2 = 'Cena y taller de tapeo — ' + dia(27);
  const p = (nombre, act, medio, comp, monto, verif, n, ed) => [nombre, '', '', act, '', medio, comp, monto, verif, n === null ? '' : dia(n), ed];
  return {
    generadoEn: hoy.toISOString(),
    panelValores: [['Actividad', 'Edición', 'Cupo', 'Anotados', 'Quedan', 'Estado'],
      ['Cena y taller de tapeo', T1, '12', '3', '9', 'Abierto'], ['Cena y taller de tapeo', T2, '12', '0', '12', 'Abierto'], ['Curso de cocina', CURSO, '14', '4', '10', 'Abierto']],
    panelFormulas: [[], ['', '', '', "=COUNTIF('Inscriptos Prueba'!K:K;B2)"], ['', '', '', "=COUNTIF('Inscriptos Prueba'!K:K;B3)"], ['', '', '', "=COUNTIF('Inscriptos Prueba'!K:K;B4)"]],
    hojas: { 'Inscriptos Prueba': [ENC,
      p('Ana Ejemplo', 'Taller de tapeo', 'Tikzet', 'Tikzet - Pago aprobado', '2600', '', 0, T1),
      p('Beto Ejemplo', 'Taller de tapeo', 'Transferencia Banco Prueba (cuenta 000111222)', 'ref 1', '2600', '', -1, T1),
      p('Carla Ejemplo', 'Taller de tapeo', 'Gift card GC-902 (transferencia)', 'GC-902', '2600', 'Verificado', -1, T1),
      p('Darío Ejemplo', 'Curso de cocina', 'transferencia', 'ref 2', '4800', 'Sí — visto', -2, CURSO),
      p('Elena Ejemplo', 'Curso de cocina', 'Mercado Pago', 'ref 3', '12200', '', -3, CURSO),
      p('Fabio Ejemplo', 'Curso de cocina', 'transferencia', 'ref 4', '4800', 'sin verificar', -12, CURSO),
      p('Gloria Ejemplo', 'Curso de cocina', 'transferencia', 'ref 5', '4800', 'Sí', -7, CURSO),
      p('Hugo Ejemplo', 'Taller de tapeo', 'Transferencia', 'ref 6', '2600', 'Sí', -40, 'CRÉDITO para otra fecha')] },
    extras: {
      'Gift Cards': [['Código', 'Actividad', 'Comprada por', 'Email comprador', 'Fecha de compra', 'Destinatario', 'Contacto destinatario', 'Estado', 'Usada por', 'Fecha de uso', 'Importe', 'Tarjeta enviada'],
        ['GC-901', 'Cena y taller de tapeo para dos', 'Inés Ejemplo', '', dia(-4) + ' 10:00:00', 'Juana Ejemplo', '', 'Libre', '', '', '5.200', 'x'],
        ['GC-902', 'Taller de tapeo', 'Karen Ejemplo', '', dia(-9), 'Carla Ejemplo', '', 'Usada', 'Carla Ejemplo', dia(-1), '2.600', 'x'],
        ['GC-903', 'Otro monto', 'Luis Ejemplo', '', dia(-30), 'Marta Ejemplo', '', 'Libre', '', '', '2.600', 'x'],
        ['GC-904', 'Otro monto', 'Nora Ejemplo', '', dia(-30), 'Omar Ejemplo', '', 'Libre', '', '', '2.700', 'x'],
        ['GC-905', 'Taller de tapeo', 'Pablo Ejemplo', '', dia(0), 'Rita Ejemplo', '', 'Pendiente', '', '', '2.600', ''],
        ['GC-906', 'Taller de tapeo', 'Prueba Ejemplo', '', dia(0), 'Prueba Ejemplo', '', 'Anulada', '', '', '2.600', ''],
        // La regaló la casa: hay tarjeta por usar, pero nadie la pagó.
        ['GC-907', 'Otro monto', 'Clorofila (regalo por un cambio de fecha)', '', dia(-1), 'Sol Ejemplo', '', 'Libre', '', '', '500', 'x']],
      'Pagos en cuotas': [['Alumno', 'Email', 'Grupo', 'Cuota', 'Monto', 'Fecha de pago', 'Medio', 'Comprobante', 'Estado', 'Observaciones'],
        ['Sara Ejemplo', '', 'Jueves', '1', '4800', dia(-2), 'transferencia', '', 'Pagada', ''],
        ['Sara Ejemplo', '', 'Jueves', '2', '4800', dia(-5), 'Abitab / RedPagos', '', 'Pagada', ''],
        ['Sara Ejemplo', '', 'Jueves', '3', '4800', '', '', '', 'Pendiente', '']],
      'Eventos y empresas': [['Cargado el', 'Empresa / grupo', 'Contacto', 'Email', 'Celular', 'Canal', 'Link al chat', 'Tipo', 'Formato', 'Fecha del evento', 'Horario', 'Personas', 'Precio', 'Total', 'Seña cobrada', 'Saldo', 'Medio de pago', 'Comprobante', 'Estado'],
        ['', 'Grupo Ejemplo', '', '', '', '', '', '', '', dia(30), '', '10', '2500', '25000', '5000', '20000', 'Transferencia', 'sin verificar', 'Confirmado con seña']]
    }
  };
};
