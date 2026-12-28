# 12. Navegação, página inicial, páginas dos projetos e tema

Até a segunda rodada do 505, tudo ficava numa página só, com os projetos em cards que
abriam no lugar. O usuário achou "muito pesado" e sentiu falta dos renders. Hoje:
- `index.html`: a abertura com o nome e o pendente do Solar (só ele, `pendente.glb`, 32 KB,
  gerado por `ferramentas/pendente.mjs`), o texto e um link grande por projeto;
- uma página por projeto (`solar.html`, `505.html`, entradas no `vite.config.js`): a
  maquete sempre aberta e, embaixo, a galeria de renders.

## Identidade

- Minimalista editorial, com referências de prancha de arquitetura:
  - eixos A, B e C com bolhas (`.eixos`);
  - linha de cota com "Arquitetura e interiores" (`.cota`);
  - carimbo (`.carimbo`) no pé de cada link da página inicial e no alto da maquete, com
    número, nome, programa, medidas e "Renders ↓".
- Tinta `#1e1c1d`, papel `#ebe6e1`, destaque terracota `#b0643c`. Georgia (serifada) com sem
  serifa, como no site original.
- Texto sobre o trabalho: duas ou três linhas. **Não invente fatos.** Baseie o texto no que
  os projetos mostram e peça ao usuário para confirmar.

## Abertura com o pendente (`src/lampada.js`)

- É o mesmo pendente do `.glb` do projeto (`gltf.scene.getObjectByName('pendente').clone(true)`),
  num **renderizador separado**, com canvas transparente atrás do texto.
- O globo fica na altura das maiúsculas de "Siqueira". `setViewOffset` recorta a câmera para
  o canvas e `TAMANHO = 0.62` é a proporção em relação ao corpo do nome.
- Desce com a mesma curva da fase 05 (`outBack`, `DESCIDA = 0,45 × 2,6 s`) e acende em
  `ACENDE = 0,8 s`. Desce 350 ms depois de o pendente carregar (a página inicial não
  tem outra maquete disputando a GPU).
- O brilho é um shader próprio, com núcleo curto, halo longo e ruído de meio tom
  (`materialBrilho`). Sem o ruído, o degradê fazia anéis no papel.
- O globo leitoso é mais claro no meio e denso nas bordas. A cúpula preta do teto foi
  escondida e o fio sai do soquete.
- Pêndulo amortecido com `PERIODO = 3,2 s`, limitado a ±0,08 rad. O cursor que atravessa o
  globo dá um empurrão.
- Depois de clonar, rode `pendente.updateMatrixWorld(true)`. Sem isso, a matriz velha
  deixava a lâmpada fora do lugar.
- **Interruptor**: um botão redondo sobre o globo (`.interruptor`, clicável só depois de
  `.pronto`). O toque:
  - apaga ou acende a lâmpada;
  - grava `document.documentElement.dataset.tema` e `localStorage.tema`;
  - atualiza a `meta theme-color`;
  - dispara `CustomEvent('tema')`.

  Um script inline no `<head>` aplica o tema antes de desenhar, para não piscar. O
  `main.js` ouve o evento e leva o fundo da maquete até `FUNDOS[tema]` com `lerp`.
- Tema escuro: variáveis em `:root[data-tema="escuro"]` no CSS, e a luz da lâmpada apagada
  escurece a cena dela (`nivel`).

- **Dica da luz** (pedido do cliente: ninguém adivinha que a lâmpada é um interruptor):
  `p.dica-luz` com "Apague a luz · modo noturno", em letras miúdas, aparece quando a
  lâmpada termina de descer, no alto da página (abaixo dos círculos dos eixos), presa ao
  fio por uma linha de chamada. `poeDica` põe à direita do fio se couber numa linha, senão
  à esquerda (`.esquerda`, celular), em duas linhas se nem assim. Ao lado do globo e embaixo
  dele o cliente não gostou: o espaço vazio é o de cima. O texto troca para "Acenda a luz ·
  modo claro" no tema escuro. Nas páginas dos projetos, o botão do tema tem o rótulo "Modo
  noturno" / "Modo claro" ao lado do globo pequeno.
- **Fundo da abertura**: `src/fundo-cidade.svg`, desenho de cidade só em linhas e
  sombreados, gerado por `ferramentas/fundo.py` (perspectiva, névoa, semente fixa). Entra
  como máscara (`mask-image`) de `.abertura::before` na cor da tinta, com opacidade 0,24
  (0,2 no escuro): acompanha o tema sem duas versões. Imagens de referência mandadas pelo
  cliente (bancos de imagem, Pinterest) servem só de referência; o desenho é original.
- **Contato**: botão "Pedir orçamento — WhatsApp" (`.convite`, `wa.me` com mensagem pronta)
  logo abaixo do texto de apresentação e de novo na seção `.contato`, no fim das quatro
  páginas; nas páginas dos projetos, também a guia "Vamos falar da sua casa?" na barra do
  alto (escondida no celular). Sem ícone nem emoji (o cliente não gostou da seta ↗):
  moldura fina, serifa itálica, fio que se alonga e preenchimento da esquerda no hover.

## Página inicial: links dos projetos

`a.projeto-card` com `.capa` (dois renders: o segundo, `.capa-2`, aparece no hover, com um
leve zoom) e o carimbo com "Ver projeto →". O primeiro ocupa 7/12 à esquerda, o segundo
desce 3,5rem e vai para a direita, como numa prancha.

## Página do projeto (`src/projeto.js`)

Estrutura (gerada igual para os dois projetos; para um novo, copie `505.html`):
- `header.topo`: nome (link para a capa), "01 Solar / 02 Apartamento 505" com
  `aria-current` e o globo `.luz` do tema;
- `article.cartao#maquete[data-projeto]`: `header.carimbo` e `.cartao-corpo` com
  `nav.etapas` (fases) e `.palco` (`canvas.cena`, `img.render-final`, `p.aviso` com "Maquete
  de estudo, não é a versão final. Confira os renders abaixo ↓", `.carregando`). O aviso
  some com `.render-final.visivel ~ .aviso` (fase 07); no celular fica sob os cômodos;
- `div.galeria#renders`: um `section.grupo` por ambiente (título, contagem e o botão
  "Ver na maquete", com `data-comodo` igual ao nome do cômodo em `comodos`), cada foto um
  `a.foto` para o WebP grande (`NN-g.webp`, 1920 px) com `NN-p.webp` (800 px), `NN-m.webp`
  (1280 px) e `NN-g.webp` em `srcset` e `loading="lazy"`; a planta (`.planta`) aparece
  inteira (as imagens saem de `ferramentas/renders.py`);
- `nav.proximo` para o outro projeto e `dialog.visor`.

`projeto.js` começa a abertura em vídeo, depois carrega `maquete.js` (`import()` dinâmico: o
three.js, o arquivo do projeto e as texturas dele) e liga a galeria (`src/galeria.js`): o visor mostra a miniatura na hora e
troca pela grande, conta "05 / 15", anda com as setas, o teclado e o deslizar, fecha no
Esc ou clicando fora, e carrega as vizinhas antes. "Ver na maquete" sobe até a maquete e
leva a câmera ao cômodo.

Os renders da galeria são do escritório (podem ir para o repositório), regravados sem
metadados (PIL, JPEG progressivo); a planta é recortada no desenho.

### Abertura em vídeo (`src/abertura.js`)

Pedido do usuário: a animação inicial travava, então ela virou um vídeo em alta qualidade, e o 3D
carrega enquanto ele toca. Três estados: `video` → `resultado` (o render por cima do último
quadro) → `entregue` (a maquete no comando). O que faz a troca não aparecer:
- **os mesmos tempos** no vídeo, nas fases e na maquete (`src/roteiro.js`), e `assume({ t })`, que
  põe peças, câmera e paredes do 3D no instante exato do vídeo;
- o vídeo só sai depois do **primeiro quadro** do 3D desenhado (a promessa de `assume`);
- no fim, a troca acontece **por baixo do render**, que já cobre tudo; ele entra com o aumento que
  o `object-fit: cover` deu ao vídeo e volta ao tamanho dele devagar;
- `aquece()` faz atrás do vídeo o que travaria no primeiro uso, uma coisa por vez, com folga.

**As fases ao lado do vídeo não dependem do JavaScript** (`src/trilha.js`). Preparar o 3D prende a
página por instantes; o vídeo seguia e a lista parava. Agora a montagem inteira vira animações só de
opacidade e `transform`, entregues de uma vez ao compositor, o mesmo que mostra o vídeo: uma cópia
do botão já marcado aparece por cima, a linha enche com `scaleX`, e a contagem e a legenda são rolos
de texto. Cada animação dura o vídeo inteiro, **sem `delay`** (o Safari só acelera a que já começou).
O JavaScript marca os botões de verdade por baixo e acerta o passo quando está livre. Nada de
animar largura, cor ou texto durante o vídeo: isso volta a depender da página.

O modo de pouca energia do iPhone e do iPad **recusa o autoplay**, mesmo sem som: `play()` rejeita,
e a página abre no render com "Ver a montagem". O 3D só baixa depois que o vídeo começa.

Gravação (`src/grava.js` e `ferramentas/grava-abertura.cjs`): quadro a quadro, sem relógio. O
SwiftShader usa um núcleo só, então são quatro navegadores em paralelo. O fundo entra depois da
cena, e um desenho serve para os dois temas. Grave de um build à parte: com o servidor de
desenvolvimento, salvar um arquivo recarrega a página no meio.

Com `?debug` não há vídeo: a maquete começa montada (`&grava`: modo de gravação).

### Fases

O pedido do usuário: deixar claro que dá para escolher o que entra. Ficou assim:
- uma lista de **caixas de seleção** (`.marca`), cada uma com número, rótulo e
  "+ incluir" / "− retirar" ao passar o mouse;
- uma linha terracota que enche enquanto a fase se monta (`src/fases.js`);
- a contagem "n de 7";
- a dica em letras miúdas: *"Observe o progresso do projeto e faça novas combinações de fases
  clicando nos botões."*;
- os botões "Montar tudo" e "Recomeçar";
- no celular, a maquete ocupa a tela e as fases viram uma **barra fina por cima,
  embaixo** (93 px): sete números (preenchido = incluída, linha de progresso embaixo), o
  nome da última fase incluída (`.fase-atual`, criada no `fases.js`) e "Montar
  tudo" / "Recomeçar". Pedido do usuário: "a tela fica metade coberta pelos checklists".
  Antes eram duas colunas abaixo da maquete, com 17,5rem: metade da tela.

## Navegação livre

Pedidos do usuário: "parece que está preso num eixo fixo, só consigo rodar em volta" e,
depois, "difícil de chegar até o cômodo ou visão desejada".

**Cômodos**: botões no alto da maquete (`comodos` no projeto: nome e pose), criados pelo
`experiencia.js`. São vistas de cima e de fora, com o corte de casa de bonecas; "Planta"
é a vista de cima. No celular, a fileira rola na horizontal.
Depois que o visitante pega a câmera ou escolhe um cômodo (`cameraDoVisitante`), as
fases seguem se montando sem tirar a câmera dele, e o "Montar tudo" não termina voando
para o render. "07", "Montar tudo" e "Recomeçar" devolvem os enquadramentos.

| Gesto | O que faz |
|---|---|
| arrastar | gira |
| botão direito, Shift + arrastar ou dois dedos | desliza pelo piso, como num mapa (`screenSpacePanning = false`) |
| roda | aproxima na direção do cursor (`zoomToCursor`) |
| roda com a câmera colada no alvo | segue em frente: empurra o alvo para dentro, só se ele continuar no quarto e a câmera acima de 0,35 m |
| W A S D ou setas | andam; velocidade proporcional à distância, de 0,7 a 3,5 m/s |
| Q, E | descem e sobem |
| duplo clique ou duplo toque | raio que ignora peças invisíveis, dissolvidas, transparentes e cortadas. De fora: o alvo vai para o ponto (no máximo a 0,9 m de altura) e a câmera chega a 62% da distância (3,2 a 9 m), no mesmo ângulo. De dentro: voa até a peça. Duplo toque feito à mão (dois toques em 320 ms e 32 px): o Safari não manda `dblclick` com `touch-action: none` |

- Limites: o alvo fica numa caixa um pouco maior que o quarto (`LIM_ALVO`) e a câmera em
  `LIM_CAM`, acima de 0,12 m (não entra no piso). Inclinação até 0,86π.
- Os botões das fases trazem a câmera de volta ao enquadramento de cada fase.

## Acessibilidade e movimento

- `prefers-reduced-motion`:
  - voos de câmera instantâneos;
  - fases montando cerca de 20× mais rápido;
  - lâmpada já pousada e acesa, sem balanço.
- Botões com `aria-pressed` e `aria-label` em português; o visor é um `dialog` (o foco volta
  para a foto ao fechar).
