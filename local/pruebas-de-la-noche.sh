#!/bin/bash
# Pruebas largas (mutaciones, ~15 min) una vez por noche, en vez de después de
# cada publicación (20/12, mejoras de Leo: «rápidas en cada publicación»).
# Cada publicación sigue pasando por verificar.sh. Si esto encuentra algo,
# queda en local/ultima-corrida-larga.txt y lo dice revisar-app.js, que corre la
# rutina «Check inscripciones» de día. A los hechos NO llega desde acá: macOS no deja
# que launchd entre a Documentos (24/12: falló y no se enteró nadie). Se intenta igual
# para cuando se corre a mano.
export PATH="/Users/leonardolemes/.nvm/versions/node/v24.17.0/bin:/usr/bin:/bin:$PATH"
cd "$(dirname "$0")/.."
SALIDA=local/ultima-corrida-larga.txt
HECHOS=/Users/leonardolemes/Documents/Secretaria/herramientas/hechos.py
if [ -n "$(git status --porcelain --untracked-files=no)" ]; then
  echo "$(date '+%d/%m %H:%M') no corrí: hay cambios sin guardar" > "$SALIDA"
  exit 0
fi
node local/probar-las-pruebas.js > "$SALIDA" 2>&1
RES=$?
# Las mutaciones restauran cada archivo; si algo quedó cambiado, se vuelve atrás.
git checkout -- apps-script avisos web 2>/dev/null
RESUMEN=$(grep -E "mutaciones detectadas" "$SALIDA" | tail -1)
# También avisa si hay mutaciones que ya no calzan (el código cambió y esa parte
# quedó sin probar), aunque el programa termine bien.
if [ $RES -ne 0 ] || grep -q "NO LA DETECTA\|no pude aplicarla" "$SALIDA"; then
  python3 "$HECHOS" agregar "App" "Pruebas de la noche con problemas: $RESUMEN (detalle en local/ultima-corrida-larga.txt)" >/dev/null
fi
exit 0
