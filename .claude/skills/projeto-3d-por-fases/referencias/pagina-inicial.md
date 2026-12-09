# 12. Navegação, página inicial, card e tema

Tudo fica numa página só (`index.html`): a abertura com o nome e o pendente, o texto, e os
projetos em cards que abrem no próprio lugar.

## Identidade

- Minimalista editorial, com referências de prancha de arquitetura:
  - eixos A, B e C com bolhas (`.eixos`);
  - linha de cota com "Arquitetura e interiores" (`.cota`);
  - carimbo no pé de cada card (`.carimbo`), com nome, programa, medidas e o botão "Abrir
    projeto".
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
  `ACENDE = 0,8 s`. Desce só depois do primeiro quadro da maquete do card (ou em até 4 s),
  para não disputar a GPU.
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

## Card do projeto

Estrutura: `article.cartao[data-aberto]` contém:
- `nav.etapas[inert]` com `#contagem`, `.dica` e os botões `.fase[data-cat]`;
- `.palco` com `canvas#cena`, `img#render-final`, `#carregando`, `#dica-girar` e `#fechar`;
- `footer.carimbo` com `#abrir`.

### Capa (card fechado)

- A capa é a maquete **pronta** (fases 1 a 6, sem o render), na pose `capa`, vista de fora em
  3/4, com fov 30.
- **Só gira** (`modoControles`): sem deslocar e sem zoom. A inclinação fica entre 0,08π e
  0,49π. A roda e as setas rolam a página.
- **Volta**: 5 s depois de soltar (`controls 'end'`), volta à pose em ease in-out de
  **18 quadros contados a 30 qps** (`VOLTA = { espera: 5000, quadros: 18, qps: 30 }`, ou
  seja, 0,6 s em qualquer tela). Vai pelo caminho mais curto em volta da maquete
  (interpolação esférica).
  - Antes de começar, zere a inércia: `enableDamping = false; update(); enableDamping =
    true`. Sem isso, a volta terminava fora da pose.
- Fora da tela, não desenha (`IntersectionObserver`). No primeiro quadro, o fade das
  paredes é aplicado direto; sem isso a capa ficava pela metade.
- `compileAsync` antes do primeiro quadro.

### Card aberto

- "Abrir projeto" faz o card crescer **no lugar**:
  - transição de `grid-template-columns` e `height` (de 7/12 da largura para 100%, altura
    `max(30rem, 100svh − 7,6rem)`), com o painel das fases com 22rem;
  - `scrollIntoView` para o topo do card;
  - a classe `.abrindo` no `body` (`padding-bottom: 100svh` nos projetos, por 1,3 s) dá folga
    embaixo enquanto o card ainda é baixo, para a rolagem chegar.
- Ao abrir, uma demonstração: a maquete se desfaz e se monta fase a fase ("Montar tudo"). Um
  clique numa fase interrompe e deixa combinar.
- Fechar (Esc, "×" ou "Fechar projeto"):
  - volta à capa, com a maquete pronta;
  - o foco vai para `#abrir`;
  - o teclado só anda na maquete com o card aberto e o cursor ou o foco sobre ela.

### Fases

O pedido do usuário: deixar claro que dá para escolher o que entra. Ficou assim:
- uma lista de **caixas de seleção** (`.marca`), cada uma com número, rótulo e
  "+ incluir" / "− retirar" ao passar o mouse;
- uma linha terracota que enche enquanto a fase se monta (`progressoDosBotoes`);
- a contagem "n de 7";
- a dica em letras miúdas: *"Observe o progresso do projeto e faça novas combinações de fases
  clicando nos botões."*;
- os botões "Montar tudo" e "Recomeçar";
- no celular, a maquete ocupa a tela e as fases viram uma **barra fina por cima,
  embaixo** (93 px): sete números (preenchido = incluída, linha de progresso embaixo), o
  nome da última fase incluída (`.fase-atual`, criada no `experiencia.js`) e "Montar
  tudo" / "Recomeçar". Pedido do usuário: "a tela fica metade coberta pelos checklists".
  Antes eram duas colunas abaixo da maquete, com 17,5rem: metade da tela.

## Navegação livre (card aberto)

Pedidos do usuário: "parece que está preso num eixo fixo, só consigo rodar em volta" e,
depois, "difícil de chegar até o cômodo ou visão desejada".

**Cômodos**: botões no alto da maquete (`comodos` no projeto: nome e pose), criados pelo
`experiencia.js`. São vistas de cima e de fora, com o corte de casa de bonecas; "Planta"
é a vista de cima. No celular, a fileira rola na horizontal e o "Fechar" vira só o ×.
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
  - volta da capa direta;
  - lâmpada já pousada e acesa, sem balanço.
- Botões com `aria-pressed`, `aria-expanded` e `aria-label` em português. O painel fica
  `inert` com o card fechado.
