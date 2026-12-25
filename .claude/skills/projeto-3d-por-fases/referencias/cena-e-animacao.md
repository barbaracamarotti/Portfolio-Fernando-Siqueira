# 5–6. Cena web: peças em código, montagem e animações

Pilha: Vite 8, three r0.187, postprocessing 6.39, n8ao 2.1. O código está em
`experiencia-3d/src/main.js`. Com `?debug`, a página expõe `window.__solar`.

## Carregar o modelo

- `GLTFLoader` + `MeshoptDecoder`. Na prévia, o `.glb` vem embutido em base64
  (`window.__solarGLB`) e é lido com `loader.parse`.
- **`emMetros(raiz)`** é a primeira coisa do `montaCena`:
  - clona as geometrias compartilhadas **antes** de converter (senão a mesma geometria é
    transformada duas vezes: laje gigante, armários voando);
  - converte posição e normal para Float32;
  - aplica a `matrixWorld` e zera as transformações.
- Texturas (`TextureLoader.loadAsync`, `RepeatWrapping`, `NoColorSpace`, anisotropia) e
  modelo carregam em paralelo:
  `Promise.all([modelo, texturas]).then(([gltf]) => montaCena(gltf))`.
- Antes do primeiro quadro, `renderer.compileAsync(scene, camera)`: evita o travão na
  primeira vez que cada material aparece.

## `registra(obj, extras)`: o pivô de cada peça

```
pivo (na âncora)  →  interno (−âncora)  →  obj
```

- A âncora padrão é o centro da base da caixa. Com `pendura`, é o topo; com `cortina`, a
  lateral (x mínimo); `extras.ancora` força outra.
- Peça com `parede` não projeta sombra (a sombra fica com o "fantasma"; ver
  `texturas-e-luz.md`).
- A cortina não recebe a sombra dura do sol.
- Cada material é criado por `material(papel, suave)`.

## Animações (`aplica(p, t)`, t de 0 a 1 dentro da fase)

| anim | Movimento | Uso no Solar |
|---|---|---|
| `base` | sempre visível | laje |
| `parede`, `sobe` | escala Y com `outCubic` | paredes, bancada |
| `piso` | escala XZ com `outBack` | réguas do piso, em onda ao longo de x |
| `teto` | nada (só o dissolver) | teto |
| `batente`, `janela`, `surge` | escala uniforme com `outBack` | batentes, janela, objetos |
| `desce` | vem de 0,7 m acima | módulos de marcenaria |
| `cai` | vem de 0,35 m acima com `outBack` | almofadas |
| `desliza` | vem de 0,45 m em −z | gaveteiro |
| `pousa` | vem de 0,8 m acima com `outBack` | cama |
| `gira` | gira −1,8 rad e desce 0,3 m | cadeira |
| `pendura` | escala Y a partir do topo com `outBack` | pendente (cerca de 1,17 s) |
| `cortina` | escala X com `inOutCubic` a partir da lateral | voil abrindo |
| `led` | cresce ao longo da própria direção | fitas |
| `ripado` | shader `uModo 2`: ripa a ripa, cada uma subindo | painéis ripados |

Ritmo:
- `DURACAO` (`src/roteiro.js`), em segundos por fase (Solar: `{1: 2.6, 2: 3.4, 3: 2.6, 4: 2.0, 5: 2.6, 6: 2.6, 7: 0.1}`).
- `organiza()` define `atraso` e `duracao` de cada peça, como frações da fase:
  - piso em onda de 0 a 0,12;
  - paredes de 0,1 a 0,34;
  - batentes, janela e porta em 0,5;
  - maçanetas em 0,66;
  - marcenaria de 0,3 a 0,8, em ordem ao longo do L;
  - decoração: almofadas 0, cortina 0,1, livros 0,3, letreiro 0,42, relógio 0,5,
    planta 0,56, notebook 0,62.
- Ao desligar uma fase, ela volta 1,6× mais rápido do que montou.

## Onda de cor (fase 03) e dissolver (shader)

Tudo passa por `onBeforeCompile` no `material()`. O cache é dado por
`customProgramCacheKey = 'solar-v2' + defines`. Uniforms principais:

- `uOnda` (global): de 0 a 1 com o progresso da fase 03. Uma frente diagonal no plano
  (`dot(mundo, (0.62, 0, -0.78))`) troca `uBranco` (#f2efea, maquete) por `uCor` (cor do
  projeto). O relevo das texturas cresce junto: 35% na maquete, 100% na cor.
- `uFade`: dissolve com dither Bayer 4×4 (`discard`). Serve para o teto, que só aparece
  com a câmera dentro, e para as peças que surgem. Encaixe no valor final quando a
  diferença for menor que 0,02, senão sobram pontinhos.
- `uModo 1` corta ao longo de um eixo. `uModo 2` é o ripado: `uEixo`/`uFaixa` dão a ordem das
  ripas (largura `uPasso` = 0,026 m / comprimento) e `uEixo2`/`uFaixa2` dão a altura.
- `TRIPLANAR` e `CORTINA` são `#define`s: ver `texturas-e-luz.md`.
- **Corte de casa de bonecas** (pedidos: "visão tipo The Sims, quando é virado, a parede
  que fica na frente some"; depois, "ou ela some completamente, ou ela não some"). Cada
  trecho de parede é um segmento do projeto, `paredes.segmentos`: `[eixo, x0, z0, x1, z1]`,
  a caixa do miolo da parede em planta (até 16; medidos nos planos das faces das paredes
  do `.glb`). O motor passa três listas de uniforms: `uSegCaixa` (o miolo), `uSegFaixa`
  (o miolo alargado `corte.faixa` = 0,7 m para os dois lados, onde ficam armários e
  objetos presos na parede) e `uSegH` (altura de corte da parede, dos móveis e das peças
  que somem inteiras); `uNSeg` = 0 desliga tudo.
  - **Decisão por segmento, na CPU**, a cada quadro: com `v` a direção horizontal do alvo
    para a câmera, o segmento baixa se fica do lado da câmera, a mais de 0,25 m do alvo
    (`d`), e se a câmera olha de frente para ele (`|v|` > 0,42 no eixo dele). Histerese:
    para voltar a subir, `d` < 0,1 ou `|v|` < 0,3. De cima (inclinação acima de 70°, volta
    abaixo de 65°), todos baixam: a planta baixa. Cada segmento anima sozinho em 0,5 s
    (`corte.tempo`, `inOutCubic`).
  - Liga quando a câmera sai do ambiente (`paredes.dentro`) ou sobe acima de `corte.olho`
    (1,75 m, com 0,1 m de histerese). Dentro, na altura dos olhos, nada é cortado e o
    teto aparece. Por isso o banho visto de perto não se desfaz mais.
  - **Por que não planos de corte**: dois planos paralelos às paredes, pelo alvo,
    cortavam as paredes no meio do comprimento ao aproximar ("as paredes se desfazem").
    Com segmentos, uma parede sobe ou desce inteira.
  - Paredes (`CORTE_PAREDE`): um fragmento dentro do miolo (±1 mm) de algum segmento usa
    a maior altura entre esses segmentos; fora do miolo e a menos de 4 cm (o revestimento,
    o rodapé), a maior entre os miolos próximos; senão, a altura da parede na faixa. Com a
    regra "maior altura" só na folga de 4 cm, a ponta de uma parede baixa ficava dentro da
    folga da parede de pé, no mesmo plano dela: virava uma escadinha (Solar). Por isso o
    miolo manda, e as paredes do Solar param 6 mm antes da lâmina do barrado.
  - Demais peças: a menor altura entre as faixas que as contêm (1,05 m; `CORTE_TUDO` vai
    até −0,2 m, some inteira).
- `POCHE` (`#define` nas peças `anim: 'parede'`): a face de trás da parede, vista por
  dentro do corte, sai em tom chapado (`corte.poche`, #3b322c). Só funciona se as paredes
  forem sólidos fechados com a orientação certa (as do 505 são; as do Solar são caixas).
  Barrado ou revestimento por cima: lâmina fina saindo 2 mm da parede, nunca uma caixa
  colada com face no mesmo plano (o miolo fica xadrez).
- `CORTE_PAREDE` (peças com `anim` em `corte.baixas`: parede, batente, janela, ripado):
  descem até `corte.parede` (0,3 m). Paredes cortadas a meia
  altura ficavam feias ("paredes cortadas no meio"); com só um rodapé, a planta fica
  legível como nas "paredes baixas" do The Sims. Os móveis continuam em 1,05 m: mais
  baixo, o corte fatiaria sofá, cama e bancada. O raio do duplo clique (`cortado(p, mat)`)
  repete a regra do shader na CPU. Duplo clique no rodapé de uma parede baixa: o alvo
  passa 0,9 m para o lado de dentro, senão a própria parede voltaria a subir.
- `CORTE_TUDO` (peças em `corte.inteiras`: cortina; no 505 também roupas e cabideiro):
  somem inteiras no lado cortado. Cortada a 1,05 m, a cortina virava uma fileira de
  dentes, e as roupas viravam cabides soltos no ar.
- A sombra no chão de fora (`chao`, `ShadowMaterial`) some durante o corte: as paredes
  continuam inteiras no mapa de sombra (a luz de dentro não muda), e a sombra delas no
  chão virava uma "parede fantasma" clara atrás da maquete.
- `ESPELHO`: reflexo projetado na caixa do cômodo (ver "Espelhos" abaixo).

Materiais:
- `flatShading` em tudo que é reto, porque usa a normal da face e não sofre com faces
  invertidas do SketchUp.
- Normais suaves em `SUAVES`.
- `DoubleSide` em todos.
- Tecidos (`TECIDOS`) usam `MeshPhysicalMaterial` com `sheen` (veludo nas bordas).
- Transparentes (`TRANSPARENTE`): vidro 0,12, tela da cadeira 0,42 e cortina, que tem
  opacidade calculada no shader. Todos com `depthWrite: false`.

## Espelhos

O espelho com `metalness 1` e o ambiente neutro da cena (`RoomEnvironment`) não reflete
nada do projeto e, com cor de cobre, some na parede ("não estão refletindo e estão se
fundindo na parede"). Agora (`preparaEspelhos` e `capturaEspelhos` no
`experiencia.js`), para cada peça com material `espelho`:
- a normal é o eixo mais fino do vidro; o lado da frente é o que não bate logo numa
  parede (raio);
- um `CubeCamera` fica 4 cm à frente do vidro (256 px, ou 128 no celular, `HalfFloat`);
- a caixa do cômodo sai de raios até as paredes em três alturas (perto do piso, na altura
  do espelho, acima das portas): o menor, senão o raio escapa por janela ou porta;
- a captura acontece com o card aberto, a etapa 06 inteira e a montagem parada há
  0,35 s, e de novo sempre que a montagem muda. Durante a captura: sem corte, paredes e
  teto visíveis, espelhos escondidos, `shadowMap.autoUpdate = false`;
- o three converte o cubemap em PMREM sozinho (`needsPMREMUpdate`, que o `CubeCamera`
  marca). O `envMap` só troca para o cubemap depois da primeira captura, senão o espelho
  fica preto;
- no shader, `reflectVec` ganha a projeção na caixa (`uCaixaMin`, `uCaixaMax`,
  `uCuboPos`), substituindo o chunk `envmap_physical_pars_fragment`;
- cor do espelho clara e neutra (#e6e3de), `roughness` 0,035.

Objetos dentro do cômodo, perto do espelho, saem deformados no reflexo (a projeção supõe
tudo nas paredes). Para portfólio, basta.

## Peças feitas em código (não vieram no .dae)

- **Paredes (`criaParedes`)**: caixas com as medidas do modelo, por lado (`xmin`, `xmax`,
  `ymin`, `ymax`):
  - aberturas de porta e janela por recorte (várias caixas);
  - barrado terracota de 1,2 m;
  - placa luminosa do "céu lá fora" atrás da janela (`ceuLaFora`, papel `exterior`);
  - cada parede registrada com `anim: 'parede'` e uma sombra fantasma (`criaSombra`).
- **Folhas das portas**: caixas finas (`caixaMesh`) com papel `terracota`, entre os batentes.
- **Fitas de LED (`criaLeds`)**:
  - uma caixa fina emissiva com uma `RectAreaLight` do mesmo comprimento, voltada para o
    ripado ou a parede;
  - uma fita para cada trecho sob armário ou prateleira;
  - entram na fase 05.
- **Puxadores (`PUXADORES`)**:
  - cilindros de madeira nas portas dos armários;
  - para posicionar: lance um raio da câmera do render (pose 7, aspecto do render) pelo
    pixel do puxador no render e pegue o ponto na face da porta;
  - afaste 8 mm na direção da normal.
- **Mostrador do relógio (`criaMostrador`)**:
  - canvas 512 com marcas e números, que vira `CanvasTexture`;
  - círculo no centro e na normal calculados pelo conversor (`extras.mostrador`). A normal
    aponta para o centro do vidro, não dos ponteiros.

## Poses de câmera

Há uma pose por fase, que a câmera visita ao ligar a fase (`vaiPara`, cerca de 2,2 s):

- 0 e 1: planta vista de cima;
- 2 a 4: vistas de fora, em 3/4;
- 5 e 6: dentro do quarto;
- 7: o render (`render: true`);
- `capa`: maquete pronta para a capa do card.

`fovPara(pose)` adapta a pose ao formato do palco:
- poses normais: "contain", tudo o que cabia em 16:9 continua visível;
- pose do render: "cover", a mesma regra do `object-fit: cover` da imagem por cima, para
  casar pixel a pixel.

## Fluxo das fases

- `alterna(cat)`: liga ou desliga a fase, esconde o render e voa para a pose da fase.
- `mostraResultado()` (fase 07):
  - liga 1 a 6 e voa para a pose 7;
  - **espera todas as fases chegarem a 1**;
  - mostra o render (`#render-final.visivel`).
- Desligar qualquer fase desliga a 07.
- "Montar tudo": fase a fase, esperando `DURACAO + 0,9 s` entre elas, depois a 07.
  "Recomeçar": desliga tudo e volta à pose 0.
- `sequencia` (token) cancela sequências antigas quando o visitante clica no meio.
- Progresso por quadro: compare com `<` e `>` explícitos. A versão com `alvo > p ? ... :
  desce` fazia o progresso tremer em 1 e o render nunca aparecia.

## Vários projetos: como está separado

Desde o 505, o motor é um só e cada projeto é um arquivo de dados.

1. `src/experiencia.js` exporta `criaExperiencia(cartao, P, { mapas, mapasProntos,
   aoCarregar })`. Cada card tem o seu renderizador, que só desenha quando o palco está na
   tela (`IntersectionObserver`) e quando algo mudou (`sujo`).
2. `src/projetos/<id>.js` exporta o projeto `P`: `id`, `modelo`, `glbGlobal`, `paleta`,
   `acabamento`, `emissivos`, `transparente`, `tecidos`, `textura`, `mapas`, `onda`,
   `cortina`, `NOITE`, `DIA`, `SOL`, `janelas`, `rebate`, `frente`, `geral`, `chao`,
   `limites`, `distanciaMax`, `poses`, `camadas`, `organiza()` e ganchos
   opcionais:
   - `paredes`: `{ segmentos, dentro(posCamera) }`, os trechos de parede do corte e
     quando a câmera está dentro (sem corte, com teto);
   - `extras(ctx)`: o que é feito em código (paredes do Solar, LEDs, spots do 505);
   - `luzes(ctx, n)`: liga as luzes próprias do projeto na fase 05;
   - `preparaPeca(obj, extras, ctx)`: chamado para cada peça depois dos materiais (no 505,
     a arte dos quadros e a cor da lavadora);
   - `depoisDeMontar(ctx)`.
3. `ferramentas/projetos/<id>.py`: `CX`, `CY`, `role()`, `PIECES`, `SUAVES` e as funções
   especiais. O `converter.py` importa o projeto pelo nome (primeiro argumento).
4. Um `<article class="cartao" id="<id>" data-projeto="<id>">` por projeto no `index.html`
   e a entrada em `PROJETOS` no `src/main.js`.
5. O `previa.mjs` embute um `.glb` por projeto (`MODELOS`: `window.__solarGLB`,
   `window.__apto505GLB`).

### Ajustes do motor por projeto

- **`camadas`** `{ papel: n }`: `polygonOffset` para a camada de baixo recuar. O SketchUp
  desenha pintura bordô, verde e zellige como faces no mesmo plano do branco da parede, e o
  piso no plano do topo da laje; sem isso, piscam. No 505: `{ base: 3, parede: 2, laca: 2,
  porta: 2, bordo_parede: 1 }`.
- **`perto`** na pose: plano de corte (near) da câmera naquela pose. Volta a 0,05 conforme
  a câmera se afasta da pose (0,25 a 1,2 m). O Lumion usa plano de corte para pôr a câmera
  atrás de uma parede; no 505, `perto: 0.85` na pose 7.
- **`cortina.tom`**: cor do brilho do voil contra a janela (o 505 é bem mais quente que o
  Solar: `[1.0, 0.8, 0.52]`).
- **`ctx.redesenha()`**: pede novos quadros quando algo chega depois (uma textura carregada
  num gancho).
- Shader protegido contra NaN (normal de `dFdx`/`dFdy` degenerada, `pow` de negativo): sem
  isso, o bloom espalha um pixel NaN e o quadro fica preto. Ver `armadilhas.md`.
