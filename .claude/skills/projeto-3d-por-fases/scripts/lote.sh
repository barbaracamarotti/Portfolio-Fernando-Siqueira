#!/usr/bin/env bash
# Laço de luz em lote: fotos de várias variantes de NOITE numa carga de página e a tabela
# por região de cada uma contra a referência (a mesma do luz.sh: rode luz.sh base antes).
#
# uso: lote.sh <variantes.json>       (formato em lote.cjs)
#   PROJ=apto505 REGIOES=exemplos/505-regioes.json lote.sh variantes.json
# Saída: <PASTA>/<nome>.png e <nome>.txt, e uma linha por variante com o resumo geral.
set -euo pipefail
DIR=$(cd "$(dirname "$0")" && pwd)
ARQ=${1:?uso: lote.sh <variantes.json>}
PROJ=${PROJ:-solar}
PAGINA=$([ "$PROJ" = apto505 ] && echo 505 || echo "$PROJ")
URL=${URL:-"http://127.0.0.1:5173/$PAGINA.html?debug"}
PASTA=${PASTA:-./fotos}
REGIOES=${REGIOES:-$DIR/exemplos/solar-regioes.json}
W=${W:-1400}; H=${H:-788}
PY=${PY:-python3}
REF="$PASTA/referencia-$PROJ-${W}x${H}.png"
[ -f "$REF" ] || { echo "falta $REF: rode luz.sh base primeiro"; exit 1; }
mkdir -p "$PASTA"
W=$W H=$H timeout 900 node "$DIR/lote.cjs" "$URL" "$PASTA" "$PROJ" "$ARQ" 2>&1 | grep -v KHR || true
for n in $($PY -c "import json,sys;print(' '.join(v[0] for v in json.load(open(sys.argv[1]))))" "$ARQ"); do
  $PY -I "$DIR/regioes.py" "$PASTA/$n.png" "$REF" "$REGIOES" > "$PASTA/$n.txt"
  echo "$n: $(tail -1 "$PASTA/$n.txt") | tudo: $(grep '^tudo' "$PASTA/$n.txt" | cut -c40-)"
done
