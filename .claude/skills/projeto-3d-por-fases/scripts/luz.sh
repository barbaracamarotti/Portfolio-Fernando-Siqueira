#!/usr/bin/env bash
# Laço de calibração da luz/cor contra o render: foto na pose do render + tabela por região.
#
# uso: luz.sh <nome> ["<js de ajuste>"]
#   luz.sh base
#   luz.sh led9   "__solar.NOITE.led = 9"
#   luz.sh janela "__solar.NOITE.janela = 1.5; __solar.NOITE.corJanela.set('#ffd8a8')"
#
# Na primeira vez, fotografa a referência (a mesma página com o render visível).
# Variáveis (com o padrão do Solar):
#   URL       http://127.0.0.1:5173/?debug&aberto   (npx vite --host 127.0.0.1 --port 5173)
#   PASTA     ./fotos
#   REGIOES   exemplos/solar-regioes.json
#   W H       1400 788        ESPERA 14000 (ms; SwiftShader é lento)
#   ELEMENTO  .palco          PY python3 (com numpy e opencv)
#   OCULTAR   #fechar,#dica-girar   (botões por cima do palco, escondidos nas duas fotos)
# Os ajustes valem só para a foto: o que funcionar vai para NOITE (ou SOL, PALETA...) no main.js.
set -euo pipefail
DIR=$(cd "$(dirname "$0")" && pwd)
NOME=${1:?uso: luz.sh <nome> [js de ajuste]}
AJUSTE=${2:-}
URL=${URL:-'http://127.0.0.1:5173/?debug&aberto'}
PASTA=${PASTA:-./fotos}
REGIOES=${REGIOES:-$DIR/exemplos/solar-regioes.json}
W=${W:-1400}; H=${H:-788}; ESPERA=${ESPERA:-14000}
PY=${PY:-python3}
OCULTAR=${OCULTAR:-#fechar,#dica-girar}
LIMPA="document.querySelectorAll('$OCULTAR').forEach((e) => { e.style.visibility = 'hidden'; });"
export ELEMENTO=${ELEMENTO:-.palco}
mkdir -p "$PASTA"
REF="$PASTA/referencia-${W}x${H}.png"
if [ ! -f "$REF" ]; then
  echo "fotografando a referência ($REF)..."
  node "$DIR/foto.cjs" "$URL" "$REF" "$LIMPA __solar.tudo(true); __solar.render(1); __solar.poseN(7);" "$ESPERA" "$W" "$H"
fi
node "$DIR/foto.cjs" "$URL" "$PASTA/$NOME.png" "$LIMPA __solar.tudo(true); __solar.render(0); $AJUSTE; __solar.poseN(7);" "$ESPERA" "$W" "$H"
echo "== $NOME: ${AJUSTE:-(sem ajuste)}"
"$PY" -I "$DIR/regioes.py" "$PASTA/$NOME.png" "$REF" "$REGIOES" | tee "$PASTA/$NOME.txt"
"$PY" -I "$DIR/compara.py" "$REF" "$PASTA/$NOME.png" "$PASTA/$NOME-cmp.jpg" pilha >/dev/null
echo "comparação: $PASTA/$NOME-cmp.jpg"
