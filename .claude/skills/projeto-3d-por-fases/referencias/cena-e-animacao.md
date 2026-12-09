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
- `DURACAO = {1: 2.6, 2: 3.4, 3: 2.6, 4: 2.0, 5: 2.6, 6: 2.6, 7: 0.1}`, em segundos por fase.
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
- `uFade`: dissolve com dither Bayer 4×4 (`discard`). Serve para as paredes entre a câmera
  e o quarto, a vista de "casa de bonecas", e para o teto, que só aparece com a câmera
  dentro. Encaixe no valor final quando a diferença for menor que 0,02, senão sobram
  pontinhos.
- `uModo 1` corta ao longo de um eixo. `uModo 2` é o ripado: `uEixo`/`uFaixa` dão a ordem das
  ripas (largura `uPasso` = 0,026 m / comprimento) e `uEixo2`/`uFaixa2` dão a altura.
- `TRIPLANAR` e `CORTINA` são `#define`s: ver `texturas-e-luz.md`.

Materiais:
- `flatShading` em tudo que é reto, porque usa a normal da face e não sofre com faces
  invertidas do SketchUp.
- Normais suaves em `SUAVES`.
- `DoubleSide` em todos.
- Tecidos (`TECIDOS`) usam `MeshPhysicalMaterial` com `sheen` (veludo nas bordas).
- Transparentes (`TRANSPARENTE`): vidro 0,12, tela da cadeira 0,42 e cortina, que tem
  opacidade calculada no shader. Todos com `depthWrite: false`.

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

## Segundo projeto: como separar

Hoje há um card e um projeto. Para o próximo:

1. Mova para `src/projetos/<nome>.js` os dados do projeto:
   - `SALA`, `PALETA`, `LIVROS`, `PLANTA`, `ACABAMENTO`, `EMISSIVOS`, `TEXTURA`;
   - `SOL`, `NOITE`, `POSES`, `DURACAO`;
   - as regras de `organiza()`;
   - paredes, LEDs e `PUXADORES`;
   - caminho do `.glb` e do render.
2. Em `ferramentas/projetos/<nome>.py`, coloque `CX`, `CY`, `role()`, `PIECES`, `SUAVES` e as
   funções especiais. O `converter.py` importa o projeto pelo nome.
3. Um `<article class="cartao">` por projeto. Use um renderizador WebGL só, que desenha
   apenas o card visível ou aberto (`IntersectionObserver`), e troque a cena quando o
   visitante abrir outro card.
4. O `previa.mjs` embute um `.glb` por projeto (`window.__glb['<nome>']`).
