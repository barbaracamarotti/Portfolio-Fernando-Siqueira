# 9–11. Calibração: câmera, luz e cor contra o render, objetos de perto

A precisão do Solar veio de comparar **sempre** com o render, no mesmo enquadramento e
com números, e não só a olho. Os scripts estão em `../scripts/`.

## Preparação

```bash
cd experiencia-3d
nohup npx vite --host 127.0.0.1 --port 5173 > /tmp/vite.log 2>&1 &   # o servidor às vezes cai: suba de novo
```

- `?debug` expõe `window.__solar`:

  | Comando | O que faz |
  |---|---|
  | `tudo(noite)` | liga as fases 1–6; `tudo(false)` liga sem a 05 |
  | `ate(n)` | liga as fases até a `n` |
  | `pose(pos, alvo, fov)` | põe a câmera numa pose qualquer (ela vira a pose 7) |
  | `poseN(n)` | vai para a pose `n` |
  | `render(op)` | opacidade da imagem por cima, de 0 a 1 |

  Também ficam expostos `NOITE`, `sol`, `luzJanela`, `ceu`, `bloom`, `ao`, `tons`,
  `pecas`, `camera`, `controls` e `scene`.
- `?aberto` abre o card ao carregar. Com `?debug`, abre sem a demonstração.
- **Não edite o `src/` enquanto um teste no navegador estiver rodando.** O Vite recarrega a
  página (HMR) e o Playwright quebra com "Execution context was destroyed".

## 9. Câmera do render (`camera_pnp.py`)

1. Abra o render escolhido numa cópia com tamanho conhecido (ex.: 2000 × 1125) e anote
   **8 a 12 pontos nítidos**, espalhados pela imagem e em profundidades diferentes:
   quinas de armário, cantos de vão de porta ou janela, ponta de fita de LED, centro de
   objeto pequeno.
2. Para cada ponto, ache a coordenada no modelo em metros:
   - pela caixa da peça no `?debug`:
     `__solar.pecas.find(p => p.nome === 'bancada').caixa`;
   - ou pela árvore do `.dae` convertida (`to_world`);
   - ou pelas medidas das paredes em `criaParedes`.
3. Preencha um JSON como `scripts/exemplos/solar-pontos.json` e rode:
   ```bash
   python -I scripts/camera_pnp.py pontos.json
   ```
   O script varre o fov vertical de 30° a 90° em passos de 0,25°. Em cada passo roda o
   `solvePnP` (iterativo, refinado), descarta câmeras fora do ambiente (`camera_dentro`) e
   fica com o menor erro de reprojeção. Ele imprime o erro de cada ponto e a linha pronta
   para `POSES[7]`.
4. Ponto com erro muito maior que os outros está com a coordenada errada. Corrija o ponto
   ou tire-o da lista. No Solar, o erro médio foi 4,6 px numa imagem de 2000 px.
5. **Confira com sobreposição a 50%**, nas quinas:
   ```bash
   node scripts/foto.cjs "$URL" cena.png '__solar.tudo(true); __solar.render(0.5); __solar.poseN(7);' 14000
   ```
   Ou fotografe com `render(0)` e use `compara.py ... mistura`.
6. A pose 7 usa a regra "cover" em `fovPara`, a mesma do `object-fit: cover` da imagem. O
   código assume render 16:9 (`ref = 16/9`). Se o render tiver outro formato, troque `ref`.

## 10. Luz e cor da etapa 05 (`luz.sh` + `regioes.py`)

### Montar as regiões

Escolha de 8 a 12 retângulos **em pixels do render original**, em superfícies grandes e
uniformes que representem cada material e cada luz:
- armário alto e armário do canto, com a frente iluminada;
- ripado perto e longe do LED, e o topo do ripado (o brilho da fita);
- travesseiro, edredom, tampo da mesa, gaveta, porta (terracota).

Grave no formato de `scripts/exemplos/solar-regioes.json`. As regiões são convertidas
para o recorte "cover" de qualquer palco, então servem para qualquer tamanho de foto.

### O laço

```bash
SKILL=$(git rev-parse --show-toplevel)/.claude/skills/projeto-3d-por-fases/scripts
export REGIOES=$PWD/regioes.json PY=$SCRATCH/venv/bin/python   # PY: python com numpy + opencv
mkdir -p "$SCRATCH/calibra" && cd "$SCRATCH/calibra"            # as fotos ficam aqui (fotos/)
$SKILL/luz.sh base
$SKILL/luz.sh led9    "__solar.NOITE.led = 9"
$SKILL/luz.sh janela  "__solar.NOITE.janela = 1.5; __solar.NOITE.corJanela.set('#ffd8a8')"
$SKILL/luz.sh semAO   "__solar.ao.configuration.intensity = 1.2"
```

Cada rodada gera:
- a foto `<nome>.png`;
- a tabela `<nome>.txt`, com o RGB do render e o nosso, a luminância, a saturação e as
  diferenças;
- `<nome>-cmp.jpg`, com o render em cima e a cena embaixo.

Na primeira rodada, o script também fotografa a referência (a página com o render visível)
e a guarda em `fotos/referencia-<projeto>-<largura>x<altura>.png`. Apague esse arquivo para refazer a
referência, por exemplo depois de mudar a pose 7. Os botões por cima do palco (`OCULTAR`)
ficam escondidos nas duas fotos.
**Mude uma coisa por vez** e compare a soma `|dLum| + |dSat|` entre as variantes. Abra o
`-cmp.jpg` para ver onde está a diferença.

Outro projeto: `PROJ=apto505 REGIOES=$SKILL/exemplos/505-regioes.json $SKILL/luz.sh base`
(e `__apto505` no lugar de `__solar`).

### Em lote (`lote.sh`)

Com o SwiftShader, abrir a página leva 1 a 2 minutos, e cada rodada do `luz.sh` abre de
novo. O `lote.sh` abre uma vez e fotografa uma lista de variantes, cada uma partindo da
`NOITE` do projeto:

```bash
cat > variantes.json <<'J'
[["base", {}],
 ["janela2", {"janela": 2.0}],
 ["quente", {"corJanela": "#ffc080", "corSol": "#ffa850"}],
 ["spots", {"js:spots": "A.NOITE.facho = 4.5"}],
 ["expoe10", {"js:expoe": "for (const k of ['ceu','sol','janela','rebate','frente','geral','led','pendente','hall','facho']) A.NOITE[k] *= 1.1"}]]
J
PROJ=apto505 REGIOES=$SKILL/exemplos/505-regioes.json $SKILL/lote.sh variantes.json
```

Não há controle de exposição na cena: para "expor" mais, multiplique todas as luzes pelo
mesmo fator, como em `expoe10`. Ajuste primeiro a exposição geral (luminância de `tudo`),
depois a cor (saturação), depois as regiões. Copie para a `NOITE` do projeto só a variante
que ganhou.

### Como ler a tabela (sintoma → onde mexer)

| Sintoma | Onde mexer |
|---|---|
| tudo escuro ou claro por igual | `NOITE.ceu`, `NOITE.ambiente` (env), `NOITE.janela` |
| tudo pálido, "lavado" | `NOITE.ambiente` alto demais: os reflexos neutros desbotam. Baixe e esquente `corCeu`, `corJanela` |
| saturado demais, "neon" | cores de luz muito alaranjadas, LED forte demais, ou `PALETA` saturada |
| frentes viradas para a janela escuras (armário do canto, gavetas, porta) | `NOITE.frente` (luz direcional sem sombra vinda de trás da câmera do render) |
| ripado sem o "lavado" de luz do render | `NOITE.led` (RectAreaLight) e a posição ou o alvo da fita em `criaLeds` |
| topo do ripado sem brilho | `NOITE.ledBrilho` e o bloom (limiar 1,5) |
| região escura e saturada com azul zerado | é o "pé" do mapeamento Neutral. Suba um pouco a luz nessa região em vez de mexer na cor |
| pendente estourando | `NOITE.pendente` baixo (0,18); globo com emissivo de cerca de 1,25 e bloom com limiar 1,5 |
| uma peça com a cor errada sob qualquer luz | `PALETA` do papel: amostre do render numa área com luz neutra |

### Metas e histórico do Solar

- Final, na imagem toda: **luminância 128 contra 122** e **saturação 83 contra 80**.
  Sobraram de resíduo: armários da cabeceira um pouco claros, o meio do ripado um pouco
  claro e a porta mais saturada (efeito do Neutral).
- Rodada 3: o usuário achou as cores "saturadas". As luzes foram dessaturadas e entrou um
  `HueSaturation`.
- Rodada 4: "o render é mais alaranjado, está pálida". O `HueSaturation` saiu e a `NOITE`
  foi aquecida região por região até bater a tabela.

  Lição: a impressão do usuário muda conforme a última versão que ele viu. **O juiz é o
  render**, então calibre pelos números e mostre o lado a lado.
- Mapeamento de tons: o ACES deixou tudo claro e estourado e o AgX tirou a cor. Ficou o
  **Neutral**.
- A luz de dia (fases 01–04) foi conferida contra o render de dia (solar-26), a olho, nas
  poses 4 e 6: mancha de sol na cama e no piso, voil claro e janela visível.

### Metas e histórico do 505

- Final: **luminância 80 contra 80** e **saturação 97 contra 100** na imagem toda; regiões
  grandes (parede vermelha, parede branca, cortina, teto, sofá, tapete, mesa, armários,
  geladeira) a cerca de ±17.
- O render 5 é de fim de tarde com a luz muito quente: `corSol`, `corJanela`, `corGeral` e o
  tom da cortina (`cortina.tom`) bem alaranjados, e a parede branca pintada levemente creme.
- Antes de calibrar, a pose 7 estava toda preta: um NaN no shader que o bloom espalhava
  (ver `armadilhas.md`). Se a foto da pose 7 sair preta, procure NaN antes de mexer em luz.
- Os spots embutidos do teto precisaram de facho (`SpotLight` para baixo, `NOITE.facho`)
  para as manchas de luz na parede; luz pontual sozinha não faz o cone.

## 11. Objetos de perto e conferência detalhada

Fotografe cada objeto pequeno de perto, com a fase toda ligada, e compare com os renders
que o mostram:

```bash
B="__solar.tudo(true); __solar.render(0);"
node scripts/foto.cjs "$URL" prateleira.png "$B __solar.pose([-0.3,1.45,-0.4],[1.0,1.5,-0.3],50);" 14000
node scripts/foto.cjs "$URL" mesa.png       "$B __solar.pose([-0.6,1.15,0.0],[0.1,0.9,1.2],50);" 14000
node scripts/foto.cjs "$URL" porta.png      "$B __solar.pose([-0.2,1.2,0.6],[-0.8,1.0,1.6],50);" 14000
node scripts/foto.cjs "$URL" pendente.png   "$B __solar.pose([0.55,1.1,0.4],[0.917,1.02,0.735],45);" 14000
node scripts/foto.cjs "$URL" notebook.png   "$B __solar.pose([-0.25,0.95,0.7],[-0.1,0.78,1.25],45);" 14000
node scripts/foto.cjs "$URL" fase4.png      "__solar.ate(4); __solar.render(0); __solar.poseN(4);" 14000
```

O que já apareceu e como foi resolvido:

| Problema | Correção |
|---|---|
| relógio sem mostrador (era imagem no SketchUp) | `criaMostrador` com canvas, posicionado pelo conversor |
| pendente com manchas e formato estranho | esfera duplicada `Color_E03` descartada; globo com rugosidade 0,85 e envMap próprio com intensidade 0,12 |
| notebook "na mesma linha da mesa", teclado serrilhado | papéis por material e `alvos` só no papel (o teclado sem simplificar) |
| livros pretos | miolo (`material_57`) com papel `paginas` creme; uma cor por capa (`LIVROS`) |
| "falta uma porta" ao lado do notebook | frentes do gaveteiro apagadas pela simplificação: gaveteiro sem alvo |
| prateleira branca por dentro aparecendo | faces coincidentes com dois materiais: `faces_de_fora` |
| puxadores ausentes | `PUXADORES`, cilindros posicionados pelo render |
| maçanetas a 5 mm da porta | plano da porta corrigido |
| travesseiros se atravessando, lençol estranho | cama sem simplificar e separada por partes; duplicata `ALMOFADAS1` descartada |
| cortina grossa | voil: dobras com metade da profundidade, opacidade por fresnel |

Pontinhos no teto ou nas paredes que aparecem só na foto são o dissolver lento no
SwiftShader. O encaixe do fade (diferença menor que 0,02) resolve. Confira com uma espera
maior antes de mexer.
