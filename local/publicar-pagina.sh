#!/bin/bash
# Publica web/index.html, web/manifest.webmanifest y los web/icono-*.png (lo que
# hace falta para instalarla en el celular) en la rama gh-pages, que es lo que
# sirve GitHub Pages (la URL que Leo tiene en el teléfono). Lo corre desplegar.sh al final, después
# de que el servidor nuevo respondió bien. También se puede correr solo:
#
#   local/publicar-pagina.sh             verifica y publica
#   local/publicar-pagina.sh --revisar   solo controla que se pueda publicar; no sube nada
#
# Las dos formas corren ./verificar.sh primero y no siguen si no pasa. La
# primera versión (23/9/2026) no lo hacía: en una copia de prueba, con un error
# de sintaxis en Index.html, decía "página publicada" mientras verificar.sh
# salía con 1. Corrido a mano era justo el agujero que tenía que tapar.
#
# Hasta el 23/9/2026 esto se hacía a mano y sin receta: desplegar.sh terminaba
# en "LISTO" con la página vieja en el teléfono, y la única receta escrita
# mandaba a publicar en Netlify, que gasta créditos. En Netlify NO se publica.
#
# gh-pages tiene historia propia y pocos archivos sueltos, así que no sirve subtree:
# se arma en una carpeta temporal a partir de lo que ya está publicado, se le
# suma un commit y se sube. Nunca se pisa la historia (sin --force).
set -e
set -o pipefail
cd "$(dirname "$0")/.."
REMOTO=origin

# Lo que se publica: la página (que en gh-pages se llama igual) más el manifest
# y los íconos de la app instalada. Los íconos se toman de lo que haya en web/.
shopt -s nullglob
ARCHIVOS=(index.html manifest.webmanifest)
for f in web/icono-*.png; do ARCHIVOS+=("$(basename "$f")"); done
shopt -u nullglob
for f in "${ARCHIVOS[@]}"; do
  if [ ! -f "web/$f" ]; then
    echo "★ Falta web/$f. Para los íconos: python3 local/generar-iconos.py. No publico nada."
    exit 1
  fi
done

# true si gh-pages (FETCH_HEAD) tiene TODOS esos archivos y son iguales a los de web/.
gh_pages_igual() {
  local f
  for f in "${ARCHIVOS[@]}"; do
    git show "FETCH_HEAD:$f" 2>/dev/null | cmp -s - "web/$f" || return 1
  done
}

# Se publica solo lo que está commiteado en main. Si no, la página del teléfono
# sale de un cambio que no está en ningún commit y nadie sabe de dónde vino.
node local/generar-web.js > /dev/null
if ! git diff --quiet HEAD -- apps-script/Index.html web/; then
  echo "★ apps-script/Index.html o algo de web/ tienen cambios sin commitear."
  echo "  Hacé el commit (web/index.html ya quedó regenerado) y volvé a correr esto. No publico nada."
  exit 1
fi
# git diff no ve un archivo nuevo que nunca se commiteó (un ícono recién generado).
for f in "${ARCHIVOS[@]}"; do
  if ! git cat-file -e "HEAD:web/$f" 2>/dev/null; then
    echo "★ web/$f no está commiteado."
    echo "  Hacé el commit y volvé a correr esto. No publico nada."
    exit 1
  fi
done

# desplegar.sh ya verificó y lo avisa con VERIFICADO_EN=<commit>. Vale solo para
# ese mismo commit: una variable que quedó exportada de otra vez no alcanza para
# saltearse la verificación.
if [ "${VERIFICADO_EN:-}" != "$(git rev-parse HEAD)" ]; then
  SALIDA=$(mktemp)
  if ! ./verificar.sh > "$SALIDA" 2>&1; then
    echo "★ La verificación NO pasa. No publico nada."
    tail -20 "$SALIDA"
    rm -f "$SALIDA"
    exit 1
  fi
  rm -f "$SALIDA"
fi
[ "$1" = "--revisar" ] && { echo "  la página se puede publicar"; exit 0; }

git fetch -q "$REMOTO" gh-pages
if gh_pages_igual; then
  echo "  gh-pages ya tiene esta página (y su manifest e íconos): no hay nada que publicar"
  exit 0
fi

TMP=$(mktemp -d)
trap 'git worktree remove --force "$TMP/gh-pages" 2>/dev/null; rm -rf "$TMP"' EXIT
git worktree add -q --detach "$TMP/gh-pages" FETCH_HEAD
for f in "${ARCHIVOS[@]}"; do cp "web/$f" "$TMP/gh-pages/$f"; done
git -C "$TMP/gh-pages" add "${ARCHIVOS[@]}"
git -C "$TMP/gh-pages" commit -q -m "$(git log -1 --format=%s)" \
  -m "Página generada desde el commit $(git rev-parse --short HEAD) de main."
# Con tope: el 25/12 GitHub recibió la página, no contestó y esto quedó colgado una
# hora y media. Si se corta no se da por perdido: abajo se compara con lo publicado.
CON_TOPE=(-c http.lowSpeedLimit=100 -c http.lowSpeedTime=40)
git "${CON_TOPE[@]}" -C "$TMP/gh-pages" push -q "$REMOTO" HEAD:gh-pages || echo "  la subida se cortó: miro si llegó igual"

# Comprobación: lo que quedó publicado es lo que hay acá.
git "${CON_TOPE[@]}" fetch -q "$REMOTO" gh-pages
if ! gh_pages_igual; then
  echo "★ Subí la página pero gh-pages no quedó igual a web/ (index.html, manifest o íconos). Revisalo antes de seguir."
  exit 1
fi
echo "  página publicada en gh-pages (commit $(git rev-parse --short HEAD) de main)."
echo "  GitHub tarda uno o dos minutos en servirla; en el teléfono, cerrá la app y abrila de nuevo."
