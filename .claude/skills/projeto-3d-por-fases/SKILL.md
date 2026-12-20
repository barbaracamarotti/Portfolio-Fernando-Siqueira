---
name: projeto-3d-por-fases
description: Processo completo, passo a passo, para levar um projeto de interiores do SketchUp e do Lumion para o portfólio do Fernando Siqueira como maquete 3D que se monta por fases (01 Layout, 02 Marcenaria, 03 Cores e revestimentos, 04 Mobiliário, 05 Iluminação, 06 Decoração, 07 Resultado) e termina no ângulo exato do render do Lumion, como foi feito no projeto Solar. Use ao adicionar um projeto novo ao site (505, Arena 10 ou outro), ao converter um .dae do SketchUp para a web, ao criar texturas procedurais, ao acertar a luz do dia ou da noite, ao calibrar câmera, cor, saturação e luz contra um render, ao revisar objetos de perto, ao mexer na página inicial, nas páginas dos projetos, na galeria de renders ou nas fases, e ao testar ou publicar a prévia.
---

# Projeto 3D por fases: o processo do Solar

O visitante abre a página do projeto e liga ou desliga as fases da entrega. A maquete branca
se monta, ganha cor, móveis, luz e decoração. Em **07 Resultado**, a câmera para no ângulo
exato de um render do Lumion e a imagem aparece por cima. O fotorrealismo vem do render.
O 3D é o "desenho vivo" do processo, mas foi calibrado para chegar o mais perto possível
do render, para a troca ser suave.

O código fica em `experiencia-3d/`. Há um README com o estado atual e os ajustes rápidos.
Este guia é o **processo**: a ordem das etapas, as decisões tomadas, os números que
funcionaram e os erros que já custaram tempo.

## Regras que valem sempre

- **O repositório é público.** Não entram no git o `.dae`, o `.skp`, o arquivo do Lumion
  (`.ls12`) nem as texturas de terceiros (Poliigon, imagens embutidas no Lumion, texturas do
  SketchUp). Arquivos de entrada ficam em `experiencia-3d/modelo/` (ignorada pelo git) ou
  no scratchpad. Os renders do próprio escritório podem entrar em `public/renders/`.
- **Tudo em português**: interface, comentários, README e mensagens de commit.
- **Na peça, nada de texto descritivo**, a não ser que o usuário peça. Só os nomes das
  fases e a dica em letras miúdas.
- Commit e push só no ramo de desenvolvimento da sessão. Pull request só se pedirem.
- **Compare sempre com o render final.** Toda mudança de cor, luz ou material é conferida
  no enquadramento do render (pose 7), lado a lado e por números.
- Nada de dados pessoais do usuário em arquivos ou serviços externos.

## As etapas

| # | Etapa | Ferramenta | Guia |
|---|---|---|---|
| 1 | Briefing: o que pedir ao arquiteto | mensagem pronta | `referencias/briefing.md` |
| 2 | Inspecionar o `.dae` (nós, materiais, triângulos) | `scripts/inspeciona_dae.py`, `scripts/arvore_dae.py` | `referencias/conversao.md` |
| 3 | Mapa de peças: categoria, animação e papel de material | tabela | `referencias/conversao.md` |
| 4 | Converter para `.glb` e comprimir | `ferramentas/converter.py`, `npm run modelo` | `referencias/conversao.md` |
| 5 | Modelar em código o que não veio no arquivo | `criaParedes`, `criaLeds`, `PUXADORES` | `referencias/cena-e-animacao.md` |
| 6 | Montagem por fases: animações e ritmo | `aplica`, `organiza`, `DURACAO` | `referencias/cena-e-animacao.md` |
| 7 | Texturas procedurais e triplanar | `ferramentas/texturas.py`, `TEXTURA` | `referencias/texturas-e-luz.md` |
| 8 | Luz do dia: sol pela cortina | `SOL`, sombras fantasmas, voil | `referencias/texturas-e-luz.md` |
| 9 | Câmera exata do render | `scripts/camera_pnp.py` | `referencias/calibracao.md` |
| 10 | Luz da etapa 05 calibrada contra o render | `scripts/luz.sh`, `scripts/regioes.py` | `referencias/calibracao.md` |
| 11 | Objetos de perto e conferência detalhada | `scripts/foto.cjs` | `referencias/calibracao.md` |
| 12 | Navegação, página inicial, páginas dos projetos, galeria e tema | `experiencia.js`, `main.js`, `projeto.js`, `galeria.js`, `lampada.js` | `referencias/pagina-inicial.md` |
| 13 | Testes, build, prévia e commit | `scripts/fluxo_pagina.cjs`, `ferramentas/previa.mjs` | `referencias/testes-e-publicacao.md` |

Os valores exatos do Solar, que servem de ponto de partida para o próximo projeto, estão em
`referencias/solar-valores.md`. Os problemas já resolvidos, com sintoma, causa e correção,
estão em `referencias/armadilhas.md`. Leia esse arquivo antes de depurar qualquer coisa.

## Resumo de cada etapa

**1. Briefing.** Pedir ao arquiteto:
- o modelo do SketchUp exportado em Collada (`.dae`) com "Exportar texturas", **zipado**;
- todos os renders finais do Lumion na resolução máxima;
- as versões do SketchUp e do Lumion;
- se possível, o arquivo do Lumion.

O `.skp` de versões novas (SketchUp 2026) não abre nos conversores. Por isso o `.dae` é a
entrada principal. No Solar, o `.skp` tinha 352 MB e o `.dae` zipado caiu de 43 MB para 9 MB.
Escolha com o usuário qual render será o "resultado". No Solar foi o `solar-24`, que mostra
a bancada, o ripado, a cama, a cortina e o pendente.

**2–3. Inspeção e mapa de peças.**
- **Tags (camadas) não chegam no `.dae`.** As categorias saem dos nomes dos nós
  (`group_44`, `SketchUp_Instance_23`) e da posição de cada um.
- Monte a tabela peça → nó → categoria (1–6) → animação → papéis de material.
- As cores do SketchUp são provisórias, porque os materiais finais estão no Lumion. As cores
  da web saem do render, por amostragem.
- Anote o que **não existe** no arquivo e terá de ser feito em código. No Solar foram as
  paredes com o barrado, as folhas das portas, as fitas de LED e os puxadores. O ripado veio
  do arquivo: a entrada ripa a ripa é efeito do shader.

**4. Conversão.** O `converter.py` faz o seguinte:
- passa de polegadas com Z para cima para metros com Y para cima, com a origem no centro do
  piso do ambiente;
- separa uma peça por nó e dá a cada material um papel (`laca`, `madeira`, `piso`,
  `terracota`, `cromo`, `lencol`...);
- solda os vértices e tira as faces duplicadas (o SketchUp exporta frente e verso);
- simplifica só o que é pesado e não tem detalhe fino;
- grava no `.glb` os metadados de cada peça (`cat`, `anim`, `parede`, `eixo`, `suave`).

Depois vem `npm run modelo`, que usa `gltf-transform meshopt`. **Nunca use `optimize`**: ele
junta materiais iguais e os nomes de papel se perdem. No Solar, 566 mil triângulos e 43 MB
viraram 127 mil triângulos e 0,75 MB.

Não simplifique tecidos de cama, pendente nem gaveteiro: a simplificação apaga frentes
finas e faz o lençol atravessar o edredom. Use limites por material (`alvos`) em objetos com
detalhe, como teclado, ponteiros e folhas.

**5. O que falta, em código.**
- Paredes recriadas como caixas, com aberturas medidas e barrado (ou vindas do arquivo,
  divididas por posição). Para o corte, cada trecho de parede vira um segmento em planta
  (`paredes.segmentos`).
- Folhas de porta e fitas de LED (com `RectAreaLight`).
- Puxadores posicionados por raio a partir de pixels do render.

**6. Montagem.**
- Cada peça fica num pivô com âncora (base, topo ou lateral) e recebe uma animação: `sobe`,
  `piso`, `desce`, `cai`, `desliza`, `pousa`, `gira`, `pendura`, `cortina`, `led`, `ripado`,
  `surge`, `batente`.
- O atraso de cada peça dentro da fase sai de `organiza()`, e a duração da fase de `DURACAO`.
- A fase 03 é uma **onda de cor**: o branco da maquete vira a cor do projeto. Até a 02,
  tudo é maquete branca.

**7. Texturas.**
- O modelo não tem UV. As texturas vêm por **projeção triplanar** em metros, no shader
  `onBeforeCompile` do `material()`.
- As texturas são **procedurais**: o `texturas.py` gera ruído periódico por FFT para
  madeira, piso em réguas, tecido, lona, sarja, voil e pintura, cada uma com um mapa de
  detalhe e um de normal.
- Os sites de textura costumam estar bloqueados e as texturas de terceiros não podem ir
  para o repositório público.
- O arquivo do Lumion serve só de referência de trama e de cor. Use
  `scripts/lumion_varre.py` para ver o que tem dentro, mas não copie nada dele.

**8. Luz do dia** (fases 01–04):
- `DirectionalLight` como sol entrando pela janela, com sombras PCF;
- **sombras fantasmas** (camada 1) de paredes, teto, janela e cortina, que seguram o sol
  mesmo com a parede visível baixa no corte;
- o voil deixa passar cerca de 70% do sol (dither no `customDepthMaterial`);
- `RectAreaLight` na janela, luz rebatida, céu (Hemisphere) e `RoomEnvironment`.

**9. Câmera do render.**
- Case de 8 a 12 pontos nítidos entre o render (pixel) e o modelo (metros): quinas de
  armário, cantos de janela, ponta do ripado.
- Rode o `solvePnP` varrendo o campo de visão vertical (`scripts/camera_pnp.py`). No Solar o
  erro médio ficou em torno de 5 px.
- O resultado vira a pose 7. Confira com o render a 50% de opacidade por cima.

**10. Luz da etapa 05 contra o render.** Este é o laço que deu precisão:
1. tirar uma foto da cena na pose 7, com o render escondido (`__solar.render(0)`), no mesmo
   tamanho e recorte do render;
2. comparar região a região, em RGB, luminância e saturação, com `scripts/regioes.py`;
3. mudar um parâmetro de `NOITE` por vez com `scripts/luz.sh` e repetir até a luminância e a
   saturação gerais e das regiões principais baterem.

No Solar, o geral fechou em luminância 128 contra 122 e saturação 83 contra 80. A
calibração seguiu o render, e não só a impressão de uma rodada: o usuário primeiro achou
"saturado demais" e depois "pálido, o render é mais alaranjado". Mapeamento de tons
**Neutral**: o ACES estoura e o AgX lava a cor.

**11. Objetos de perto.**
- Fotografe cada objeto pequeno de perto: relógio, pendente, notebook, livros, planta,
  gavetas e maçanetas.
- O que vem do 3D Warehouse costuma ter esfera duplicada, face invertida, imagem no lugar de
  geometria (o mostrador do relógio) ou miolo de livro com a cor da capa. Corrija no
  conversor (papéis, `alvos`, `faces_de_fora`) ou em código (`criaMostrador`).

**12. Páginas.**
- A página inicial (`index.html`) tem o nome, o pendente do Solar aceso (só ele: 32 KB,
  `pendente.glb`) e um link grande por projeto, com dois renders que se trocam no hover.
  Tocar no pendente apaga a luz e liga o tema escuro.
- Cada projeto tem a sua página (`solar.html`, `505.html`): a maquete sempre aberta, que
  se monta sozinha até o render, e embaixo a **galeria de renders** por ambiente, com
  visor em tela cheia (setas, deslizar, Esc) e "Ver na maquete", que sobe e leva a câmera
  ao cômodo. Uma maquete por página: o usuário achou "muito pesado" tudo numa página só.
- As fases são caixas de seleção com "+ incluir" e "− retirar" e uma linha de progresso,
  mais a dica em letras miúdas.
- A navegação é livre: girar, deslizar pelo piso, roda na direção do cursor, W A S D e
  duplo clique ou duplo toque. Botões de cômodo (`comodos`) levam a vistas de cima de cada
  ambiente.
- Com a câmera fora do ambiente (ou acima da altura dos olhos) vale o **corte de casa
  de bonecas**: cada trecho de parede entre a câmera e o alvo baixa **inteiro** até um
  rodapé de 30 cm, com o miolo em poché; os do fundo ficam de pé. Nunca pela metade: o
  usuário pediu "ou ela some completamente, ou ela não some". Cada peça tem um modo de
  corte (`modoDeCorte`): móvel de pé (a TV) fica inteiro, o que pende da parede some com
  ela. Espelhos refletem a cena capturada do lugar deles, e cada cômodo é fotografado em
  cubo depois de montado: piso, metais e laca refletem o próprio cômodo.
- No celular, as fases são uma barra fina por cima da maquete. A maquete só é desenhada
  quando algo muda, as luzes da noite saem do shader de dia e a qualidade baixa sozinha
  se os quadros ficam lentos.

**13. Testes e publicação.**
- Playwright com SwiftShader, que é lento: esperas longas e viewport menor.
- Testes da página do projeto (montagem, fases, cômodo, galeria e visor), do celular
  (iPhone 13) e do tema.
- `npx vite build`, depois `node ferramentas/previa.mjs`, que embute o `.glb` em base64
  porque o servidor de artefatos não serve `.glb`.
- Publicação com `publish_files` em modo `replace`, listando os arquivos reais de
  `dist-previa`.
- Commit e push.

## Scripts (`scripts/`)

Os scripts Python precisam de numpy e opencv (`pip install numpy opencv-python-headless`).
Rode com `python -I`. Os scripts Node precisam de Playwright, que já vem instalado na
sessão em nuvem.

| Script | Para quê |
|---|---|
| `inspeciona_dae.py <dae>` | resumo do `.dae`: imagens, materiais, triângulos, maiores nós, câmeras |
| `arvore_dae.py <dae> [prof]` | árvore de nós com caixa em cm, triângulos e materiais |
| `lumion_varre.py <ls12> <pasta>` | nomes de materiais, imagens e DDS dentro do arquivo do Lumion (só para olhar) |
| `camera_pnp.py <pontos.json>` | câmera do render por `solvePnP` (exemplos: `exemplos/solar-pontos.json`, `exemplos/505-pontos.json`) |
| `foto.cjs <url> <saida> [js] [espera] [w] [h]` | foto da experiência em qualquer estado (`ELEMENTO='.palco'` recorta o palco) |
| `compara.py <ref> <cena> <saida> [pilha\|lado\|mistura]` | render e cena juntos para comparar a olho |
| `regioes.py <cena> <ref> <regioes.json>` | tabela de RGB, luminância e saturação por região (exemplos: `exemplos/solar-regioes.json`, `exemplos/505-regioes.json`) |
| `luz.sh <nome> "<js>"` | uma rodada do laço de luz: foto, tabela e comparação (`PROJ=apto505` para outro projeto) |
| `lote.sh <variantes.json>` (+ `lote.cjs`) | várias variantes de luz numa carga de página só, com a tabela de cada uma |
| `fluxo_pagina.cjs [url] [pasta]` | teste da página do projeto: monta sozinha até o render, tirar a 05, cômodo, galeria, visor, Esc, "Ver na maquete" |
| `celular_tema.cjs [url] [pasta] [página]` | iPhone 13 (maquete e barra das fases cabendo, galeria) e o tema escuro pela lâmpada e pelo globo |
| `desempenho.cjs [url] [espera]` | custo de um quadro parado: chamadas de desenho, triângulos, programas de shader e cada passada (cena, sombra, oclusão, fotos dos cômodos) |

O conversor (`experiencia-3d/ferramentas/converter.py`), as texturas
(`ferramentas/texturas.py`) e a prévia (`ferramentas/previa.mjs`) ficam no projeto.

## Como foi no Solar (linha do tempo)

Serve para prever as rodadas de ajuste do próximo projeto.

1. **Plano.** Foram apresentadas as opções (embed, `<model-viewer>`, Three.js, 360,
   splatting) e três caminhos: A (renders em camadas), B (3D completo) e C (híbrido). Foi
   escolhido o **C**, com o Solar como piloto.
2. **Arquivos.** O `.skp` era grande demais. O `.dae` zipado e os 8 renders bastaram.
3. **Primeira versão.** Peças separadas por fase e maquete branca. Paredes, folhas de
   porta e LEDs feitos em código, ripado entrando ripa a ripa, câmera do render casada por
   `solvePnP` e fluxo "Montar tudo" até o render.
4. **"Render muito baixo, sem textura"** (rodada de realismo). Entraram as texturas
   procedurais em tudo (madeiras também), o sol pela cortina, a cama sem simplificação,
   separada por partes, e o fim dos travesseiros se atravessando.
5. **Arquivo do Lumion.** Serviu só de referência: as tramas de lona e sarja e o nome dos
   materiais. Ajustes da rodada:
   - a lâmpada "estourando": menos emissivo e bloom com limiar 1,5;
   - a cortina "grossa demais, é um véu": voil com transparência no shader;
   - comparação constante com o render.
6. **Objetos de perto:**
   - notebook "na mesma linha da mesa";
   - relógio sem mostrador;
   - pendente com formato estranho, por causa de uma esfera duplicada;
   - cores saturadas.
7. **"Falta uma porta"** (as frentes do gaveteiro, apagadas pela simplificação). "Mais
   alaranjada, está pálida": a etapa 05 foi calibrada região por região contra o render
   24. Navegação "presa num eixo": virou navegação livre.
8. **Página inicial:** nome, pendente, texto, eixos de prancha, card com capa girável e
   fases redesenhadas. Depois, abertura mais curta e lâmpada que apaga e liga o tema escuro.
9. **505, depois de publicado** ("muito pesado", espelhos "fundidos na parede", fruteira
   ilegível, fases cobrindo metade do celular, navegação difícil, "visão tipo The Sims"):
   corte de casa de bonecas com poché, botões de cômodo, duplo toque, barra de fases no
   celular, espelhos com cubemap, fruteira refeita em código, desenho sob demanda e
   qualidade adaptável.

## Projeto novo: lista de conferência

- [ ] Arquivos recebidos: `.dae` zipado, renders, versões. Render do resultado escolhido.
- [ ] `.dae` inspecionado e tabela de peças feita, incluindo o que falta modelar.
- [ ] Conversor adaptado (centro do ambiente, `PIECES`, `role()`, `SUAVES`, alvos) e
      `.glb` abaixo de cerca de 1 MB.
- [ ] Paredes, aberturas, barrado, portas e LEDs em código, com as medidas do modelo.
- [ ] Animações e ritmo de cada fase, com a pose de câmera de cada fase.
- [ ] Paleta amostrada do render, texturas atribuídas por papel.
- [ ] Luz do dia com sombras fantasmas. Cortina, se houver, como voil.
- [ ] Pose 7 por `solvePnP`, conferida com sobreposição a 50%.
- [ ] Etapa 05 calibrada com `regioes.py` (geral e regiões principais a ±10 de luminância
      e saturação).
- [ ] Objetos de perto revisados um por um.
- [ ] Renders na galeria em WebP (`ferramentas/renders.py`, a partir dos originais:
      `public/renders/<id>/NN-p.webp`, `-m.webp`, `-g.webp` e o render do resultado em
      2576 px), página do projeto com o aviso "não é a versão final", celular e tema testados.
- [ ] Desempenho medido com `scripts/desempenho.cjs`: nenhuma passada repetida (sombra, oclusão) e texturas em WebP.
- [ ] README atualizado, build, prévia publicada, commit e push.

**Código por projeto.** O motor comum fica em `src/experiencia.js` (cena, materiais e
shader, animações, fases, luz, câmera, navegação), e cada projeto é um arquivo de dados:
`src/projetos/<id>.js` (paleta, acabamentos, texturas, `NOITE`/`DIA`/`SOL`, poses,
paredes, ordem da montagem e ganchos como `extras`, `luzes`, `preparaPeca`) e
`ferramentas/projetos/<id>.py` (as peças para o conversor). Para um projeto novo: os dois
arquivos, a página `<id>.html` (copie `505.html`: `data-projeto="<id>"`, carimbo e grupos
da galeria), um link no `index.html` e na navegação das outras páginas, a entrada em
`PROJETOS` no `src/projeto.js`, a página em `vite.config.js` e em `ferramentas/previa.mjs`
e o comando `modelo:<id>` no `package.json`. Copie o arquivo do projeto mais
parecido (`apto505` para apartamento inteiro com paredes vindas do arquivo, `solar` para um
ambiente só com paredes feitas em código). Os detalhes estão em
`referencias/cena-e-animacao.md`.

## Como foi no 505 (o segundo projeto)

1. **Arquivos** por TransferNow: um zip com `.dae`, `.skp`, o arquivo do Lumion e 15 renders, todos de um projeto
   só. Resultado: o render 5 (sala e cozinha vistas do hall).
2. **Conversão.** 7,4 milhões de triângulos, a maior parte em objetos comprados (palha,
   plantas). Junção de vértices em grade (`AGRUPA_VERTICES`) e limites por peça: 146 mil
   triângulos, 1,15 MB. Depois, "objetos muito simplificados, tipo essa privada": a
   junção em grade amassava tudo que a simplificação não alcançava. Com solda a 1 mm antes
   de simplificar, a junção ficou só para palha e plantas, e o que se vê de perto ganhou
   limite maior: 249 mil triângulos, 1,94 MB. Paredes vieram do arquivo e foram
   divididas por posição (`tri`).
3. **Câmera** por `solvePnP` (erro médio 4,9 px em 6000 px). A câmera do Lumion fica atrás
   da parede do quarto: plano de corte `perto` na pose 7.
4. **Quadro preto** na pose 7: NaN no shader espalhado pelo bloom. Ver `armadilhas.md`.
5. **Cores de perto:** plantas, frutas e esculturas com cor fixa (`cor:#...`), almofadas e
   utensílios remapeados, espelho quente, arte dos quadros recortada do próprio render.
6. **Geometria:** rack dividido em corpo e ripado; portas só com a fechadura simplificada.
   Pinturas no mesmo plano da parede: `camadas`. Tinta debaixo do zellige e fundo atrás
   do vidro do espelho saem no conversor (`tira_cobertas`): no celular viravam listras e
   cacos.
7. **Luz** calibrada em lote (várias variantes de `NOITE` numa carga de página) até
   luminância 80 contra 80 e saturação 97 contra 100. Não há controle de exposição: para
   "expor", todas as luzes sobem juntas na mesma proporção. Spots embutidos com facho
   (`SpotLight` para baixo) e cor própria por luz pontual (`corHall`, `corFacho`).
8. **Corte:** primeiro dois planos de corte que entravam conforme o ângulo (as paredes se
   desfaziam pela metade ao chegar perto do banho). Depois, segmentos de parede que sobem
   ou descem inteiros, pela posição do alvo e com histerese; dentro do cômodo, na altura
   dos olhos, nada é cortado.
9. **Segunda rodada** ("pesado", "faltam os renders", taco "de Lego, parece borracha",
   "iluminação 100% diferente", TV cortada, fogão com outra cor, plantas e objetos
   pequenos malfeitos): uma página por projeto com galeria de renders; taco e madeira
   procedurais coloridos (veio, anel e tom por régua); reflexo e luz rebatida fotografados
   em cubo por cômodo (o céu falso caiu de 1,69 para 0,6); LED sob as prateleiras, como no
   render 9; corte por peça; o friso vermelho do forno era um material auxiliar do
   SketchUp (vermelho puro a 20%), descartado; plantas simplificadas folha a folha
   (`ferramentas/folhagem.py`) e mais detalhe nos objetos pequenos.

## Como foi no Dormitório (o terceiro projeto)

1. **Arquivos** por WeTransfer: um zip com `.dae`, `.skp`, o arquivo do Lumion e 4 renders
   (16 a 18 e a planta, 19). Quarto de solteiro com estudo, tema de futebol. O nome
   público é neutro ("Dormitório"): os arquivos levam o nome da cliente, que não vai para
   o site. Resultado: o render 17 (o quarto visto da porta).
2. **Conversão.** 2,1 milhões de triângulos; spots, brinquedos e gabinete com junção em
   grade: 90 mil, 0,85 MB. Paredes do arquivo divididas por posição (`faixa_parede`), com a
   pastilha na mesma peça da tinta. Tapete de bola desenhado em código. Texturas novas:
   réguas de 121 cm, pastilha, fronhas de hexágonos e de listras (512 px).
3. **Câmera** por `solvePnP` (erro médio 13,8 px em 6000 px, com 12 pontos; três
   aproximados foram tirados). A câmera do Lumion fica no corredor, atrás da porta:
   `perto: 0.72` e `paredes.dentro` aceitando a câmera ali.
4. **Primeira foto contra o render**: teto sumido, janela fosca (persiana fechada e vidro
   opaco no modelo), spots apagados, L preto (o quadro atrás da câmera cortado), tudo
   marrom. Cada um está em `armadilhas.md`.
5. **Luz** em lote (`lote.sh`, `exemplos/dormitorio-regioes.json`), com diagnóstico
   zerando uma luz por vez: os spots lavavam o fundo do nicho (facho fechado para 34°), a
   luz alaranjada deixava o grafite marrom (luzes quase brancas, calor só no piso e no
   teto). Geral: luminância 55 contra 53, saturação 22 contra 24.

## Peso: o que foi feito para os três projetos ficarem leves

Pedido do usuário: "todos os projetos estão muito pesados... compactar sem tirar tanta
resolução". Medido com o build de produção (`vite preview`) e a galeria rolada:

| Página | Antes | Depois |
|---|---|---|
| início | 1,99 MB | 1,05 MB |
| Solar | 3,98 MB | 2,9 MB |
| 505 | 6,94 MB | 5,1 MB |
| Dormitório | 4,10 MB | 3,0 MB |

- **Renders em WebP** (`ferramentas/renders.py`, dos originais de 6000 px): WebP 85 empata
  em PSNR com o JPEG 80 de antes, com 45 a 60% do tamanho. Galeria em três larguras (800,
  1280 e 1920 px) para o `srcset` escolher; o render do resultado em 2576 px.
- **`.glb` sem normais** (`ferramentas/sem-normais.mjs`, no `npm run modelo:*`): o navegador
  recalcula (`computeVertexNormals` em `src/modelo.js`). Imagem igual, 23 a 25% menor.
- **Texturas**: relevo em WebP 75 e detalhe em 80, mesma resolução (−27%).
- **Código**: sem o `THREE` inteiro guardado em objetos (o build não descartava nada do
  three: 823 → 660 KB) e as tabelas da luz de área em meia precisão (`src/ltc.js`,
  87 KB em vez de 247 KB).
- **Descartado**: `gltf-transform simplify` com limite de erro (apagava o disco aceso dos
  spots) e menos bits nas posições (quase nada de ganho).
- Conferência: foto antes e depois nas poses 7, 4 e geral dos três projetos (uma cópia da
  versão anterior com `git worktree`, num segundo Vite); sem a faixa do aviso, a luminância
  da pose 7 mudou menos de 1 ponto.

