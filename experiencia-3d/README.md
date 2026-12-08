# Página inicial e experiência 3D: Solar

Tudo numa página só:

- **Abertura**: o nome "Fernando Siqueira" e, ao lado, o pendente do Solar (o mesmo
  modelo, globo leitoso e soquete de bronze) pendurado do alto da página. Ele desce com a
  curva e a duração do pendente na etapa 05 (`outBack`, 1,17 s), acende enquanto pousa
  e depois balança de leve; o cursor, ao passar pelo globo, dá um empurrão
  (`src/lampada.js`). Tocar na lâmpada apaga a luz e a página toda passa para o tema
  escuro (cores em `:root[data-tema="escuro"]` no `src/estilo.css`, fundo da maquete em
  `FUNDOS` no `src/main.js`); tocar de novo acende. A escolha fica guardada no navegador. Embaixo, a linha de cota com "Arquitetura e interiores" e o texto
  sobre o trabalho. Os eixos A, B e C com bolhas, a cota e o carimbo dos cards são as
  referências de prancha de arquitetura.
- **Projetos em cards** (por enquanto só o Solar). A capa é a maquete 3D pronta: só gira
  (não desloca nem aproxima) e, 5 s depois de largada, volta à pose original em ease
  in-out de 18 quadros (`VOLTA` em `src/main.js`: 18 quadros a 30 por segundo = 0,6 s).
  "Abrir projeto" faz o card crescer no próprio lugar, sem outra página; a maquete se
  desfaz e se monta de novo, fase a fase. Esc, "Fechar" ou "Fechar projeto" voltam à capa.

As fases ficam numa lista de caixas de seleção, com a dica em letras miúdas: marcada =
a fase entra no projeto; ao passar o mouse aparece "+ incluir" ou "− retirar", e uma
linha terracota enche enquanto a fase se monta:

01 Layout · 02 Marcenaria · 03 Cores e revestimentos · 04 Mobiliário · 05 Iluminação · 06 Decoração · 07 Resultado

Em 07, a câmera para no ângulo exato do render `solar-24` e a imagem do Lumion aparece por cima.

Navegação com o card aberto: arrastar gira; botão direito (ou Shift + arrastar, ou dois
dedos) desloca a câmera para os lados; a roda aproxima na direção do cursor e, colada no
alvo, segue em frente; W A S D ou setas andam pelo quarto (com o cursor sobre a maquete;
Q e E descem e sobem); duplo clique numa peça voa até ela. Os botões das etapas trazem a
câmera de volta ao enquadramento. Na capa, a roda e as setas rolam a página normalmente.

## Rodar

```bash
npm install
npm run dev       # desenvolvimento
npm run build     # gera a pasta dist/ (estática, pode ir para o Netlify)
```

## Atualizar o modelo

O `.dae` exportado do SketchUp **não fica no repositório** (o repositório é público e o arquivo tem 43 MB).
Para gerar o modelo de novo a partir dele:

```bash
pip install numpy trimesh fast-simplification networkx
python ferramentas/converter.py "GABRIELA DORMITÓRIO.dae" modelo/solar-raw.glb
npm run modelo    # comprime (meshopt) para public/modelos/solar.glb
```

O conversor separa as peças por categoria, define o papel de cada material
(laca, madeira, terracota...), descarta o que não aparece (parafusos, dobradiças)
e simplifica os objetos pesados (566 mil → 127 mil triângulos; 43 MB → 0,75 MB).
Os tecidos da cama e o pendente não são simplificados; notebook, relógio e planta
têm limites por material (`alvos`), para não deformar teclado, ponteiros e folhas.
O jogo de cama chega do SketchUp como um componente só e é separado por parte
(cabeceira, lençol, edredom, travesseiros, almofadas); a cópia duplicada das
almofadas da frente que existia no arquivo é descartada.

Objetos de perto: o relógio ganha um mostrador desenhado (números e marcas, que no
SketchUp eram uma imagem); o pendente perde uma segunda esfera sobreposta que
manchava o globo; nos livros, o miolo (páginas) fica creme e cada capa tem sua cor.
O gaveteiro não é simplificado (a simplificação apagava as frentes finas das gavetas)
e as maçanetas do lado de dentro das portas vêm do SketchUp. Onde o SketchUp tem um
material de cada lado da mesma face (a prateleira do letreiro: madeira por fora,
branco por dentro), fica só a face de fora (`faces_de_fora` no conversor).

Feitos à parte, porque não vieram no arquivo exportado: paredes com o barrado
terracota, folhas das portas, fitas de LED e os puxadores redondos de madeira dos
armários de cima, nas posições medidas no render (`PUXADORES` em `src/main.js`).

## Texturas e luz

As texturas são geradas por código, sem imagens de terceiros
(madeira, piso em réguas, tecido, lona, sarja, voil e pintura). Lona e sarja
seguem as tramas que o projeto usa no Lumion (canvas nas almofadas e
travesseiros, cotton twill no edredom); os arquivos do Lumion não são copiados.
As texturas são geradas pelo comando:

```bash
pip install numpy opencv-python-headless
python ferramentas/texturas.py public/texturas
```

Como o modelo não tem coordenadas UV, elas são aplicadas por projeção triplanar
no shader (`TEXTURA` em `src/main.js`: escala, contraste e relevo por material).
Se o escritório tiver as texturas originais do SketchUp (piso Linha Nativa Belém,
tecido Campana), dá para trocá-las mantendo o mesmo formato.

O sol entra pela janela e atravessa o voil; paredes, teto, caixilho e cortina têm
"sombras fantasmas" (camada 1) que seguram a luz mesmo quando a parede visível se
dissolve na vista de fora. Até a etapa 04 é dia claro, como no render solar-26.
A etapa 05 acende LED, letreiro e pendente e leva o quarto ao fim de tarde do render
solar-24: luz quente (~3000 K), sol baixo, a luz principal vindo do lado da janela
(atrás da câmera do render: `luzJanela` e `luzFrente`) e as fitas de LED rentes ao ripado,
inclusive a que fica sob os armários de cima e ilumina o letreiro (`NOITE` em `src/main.js`, calibrado região por região
contra o render, no mesmo enquadramento).
A cortina é um voil translúcido: de frente deixa ver a janela clara, nas dobras fica
mais denso. Vidro e tela da cadeira também são transparentes.

O meshopt grava as posições comprimidas com a escala no nó; ao carregar, a
geometria volta para metros (`emMetros` em `src/main.js`), porque as texturas e as
máscaras do shader trabalham em metros.

## Ajustes rápidos

- Cores do projeto: `PALETA` em `src/main.js`.
- Sol, claridade da janela e brilho da cortina: `SOL`, `luzJanela`, `uLuzCortina` em `src/main.js`.
- Luz da etapa 05 em diante (cor, LED, janela, céu): `NOITE` em `src/main.js`.
- Ângulos de câmera de cada etapa e da capa do card: `POSES` em `src/main.js`.
- Volta da capa (espera, quadros e quadros por segundo): `VOLTA` em `src/main.js`.
- Lâmpada da abertura (tamanho ao lado do nome, balanço, tempo para acender): `TAMANHO`,
  `PERIODO`, `ACENDE` em `src/lampada.js`.
- Texto da abertura e dados do card (medidas, programa): `index.html`.
- Ordem e ritmo das animações: `organiza()` e `DURACAO` em `src/main.js`.
- `?debug` na URL expõe `window.__solar` (e `window.__lampada`) para calibrar câmeras;
  `?aberto` abre o card do Solar ao carregar.
