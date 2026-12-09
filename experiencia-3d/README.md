# Página inicial e experiência 3D por projeto

Tudo numa página só:

- **Abertura**: o nome "Fernando Siqueira" e, ao lado, o pendente do Solar (o mesmo
  modelo, globo leitoso e soquete de bronze) pendurado do alto da página. Ele desce com a
  curva e a duração do pendente na etapa 05 (`outBack`, 1,17 s), acende enquanto pousa
  e depois balança de leve; o cursor, ao passar pelo globo, dá um empurrão
  (`src/lampada.js`). Tocar na lâmpada apaga a luz e a página toda passa para o tema
  escuro (cores em `:root[data-tema="escuro"]` no `src/estilo.css`, fundo da maquete em
  `FUNDOS` no `src/experiencia.js`); tocar de novo acende. A escolha fica guardada no
  navegador. Embaixo, a linha de cota com "Arquitetura e interiores" e o texto sobre o
  trabalho. Os eixos A, B e C com bolhas, a cota e o carimbo dos cards são as
  referências de prancha de arquitetura.
- **Projetos em cards**: Solar (dormitório e home office) e Apartamento 505. A capa é a
  maquete 3D pronta: só gira (não desloca nem aproxima) e, 5 s depois de largada, volta à
  pose original em ease in-out de 18 quadros (`VOLTA` em `src/experiencia.js`: 18 quadros
  a 30 por segundo = 0,6 s). "Abrir projeto" faz o card crescer no próprio lugar, sem
  outra página; a maquete se desfaz e se monta de novo, fase a fase. Esc, "Fechar" ou
  "Fechar projeto" voltam à capa.

As fases ficam numa lista de caixas de seleção, com a dica em letras miúdas: marcada =
a fase entra no projeto; ao passar o mouse aparece "+ incluir" ou "− retirar", e uma
linha terracota enche enquanto a fase se monta. No celular, a maquete ocupa a tela e as
fases viram uma barra fina por cima, embaixo: sete números (preenchido = incluída), o
nome da última fase incluída e "Montar tudo" / "Recomeçar".

01 Layout · 02 Marcenaria · 03 Cores e revestimentos · 04 Mobiliário · 05 Iluminação · 06 Decoração · 07 Resultado

Em 07, a câmera para no ângulo exato do render final e a imagem do Lumion aparece por
cima: `solar-24` no Solar, `505-05` (sala e cozinha vistas do hall) no 505.

Navegação com o card aberto:

- **Cômodos**: botões no alto da maquete (`comodos` em cada projeto) levam a vistas de
  cima de cada ambiente; "Planta" é a planta baixa, vista de cima com o corte.
- **Corte de casa de bonecas** (como as "paredes baixas" do The Sims): cada trecho de
  parede (`paredes.segmentos` no projeto: eixo e caixa em planta) sobe ou desce
  **inteiro**, nunca pela metade. Desce o trecho que fica entre a câmera e o alvo: girando
  45° para a direita, baixam as paredes da esquerda e da frente, e as do fundo ficam de pé.
  De cima, desce tudo. A troca é animada (meio segundo) e tem histerese, para não piscar
  num ângulo de fronteira. A parede baixa fica num rodapé de 30 cm, com o miolo em poché
  (tom escuro chapado). Junto a uma parede baixa, armários altos e luminárias somem acima
  de 1,05 m, para não fatiar sofá e cama; cortina, roupas e cabideiro somem inteiros. Com
  a câmera dentro de um cômodo, na altura dos olhos (até 1,75 m), não há corte: paredes
  e teto ficam inteiros. A sombra no chão de fora some durante o corte. Ajustes em `CORTE`
  no `src/experiencia.js` ou `corte` no projeto (`parede`, `altura`, `faixa`, `olho`,
  `tempo`, `baixas`, `inteiras`, `poche`).
- Arrastar gira; dois dedos (ou botão direito, ou Shift + arrastar) deslizam pelo piso,
  como num mapa; a roda aproxima na direção do cursor e, colada no alvo, segue em frente;
  W A S D ou setas andam (com o cursor sobre a maquete; Q e E descem e sobem).
- Duplo clique ou duplo toque: de fora, a câmera chega mais perto daquele ponto mantendo
  a vista de cima (num rodapé de parede, o alvo passa para o lado de dentro, para a parede
  continuar baixa); de dentro do ambiente, voa até a peça e gira em volta dela.
- Depois que o visitante pega a câmera (ou escolhe um cômodo), as fases continuam se
  montando sem tirar a câmera dele; "07 Resultado", "Montar tudo" e "Recomeçar" voltam
  aos enquadramentos.

Na capa, a roda e as setas rolam a página normalmente.

## Onde fica cada coisa

| Arquivo | O que tem |
|---|---|
| `index.html` | abertura, texto e um `<article class="cartao" data-projeto="...">` por projeto |
| `src/main.js` | carrega as texturas uma vez e cria uma experiência por card, quando o card chega perto da tela |
| `src/experiencia.js` | o que é comum a todos: cena, materiais e shader, animações, fases, luz, câmera, navegação |
| `src/projetos/solar.js`, `src/projetos/apto505.js` | os dados de cada projeto: paleta, acabamentos, texturas, luz (`NOITE`, `DIA`, `SOL`), poses, paredes, ordem da montagem e ganchos próprios |
| `ferramentas/converter.py` | `.dae` do SketchUp → `.glb` com uma peça por nó e um papel por material |
| `ferramentas/projetos/solar.py`, `ferramentas/projetos/apto505.py` | as peças de cada projeto (nó, fase, animação, papéis, limites de triângulos) |
| `ferramentas/texturas.py` | texturas procedurais |
| `ferramentas/previa.mjs` | prévia num arquivo só, para o servidor de artefatos |

Para um projeto novo: um `src/projetos/<id>.js`, um `ferramentas/projetos/<id>.py`, um
card no `index.html` com `data-projeto="<id>"`, a entrada em `PROJETOS` no `src/main.js`
e o comando `modelo:<id>` no `package.json`. O processo completo, etapa por etapa, está
na skill `.claude/skills/projeto-3d-por-fases/`.

## Rodar

```bash
npm install
npm run dev       # desenvolvimento
npm run build     # gera a pasta dist/ (estática, pode ir para o Netlify)
```

## Atualizar os modelos

Os `.dae` exportados do SketchUp **não ficam no repositório** (o repositório é público
e os arquivos são do cliente). Eles ficam em `modelo/`, que o git ignora. Para gerar um
modelo de novo:

```bash
pip install numpy trimesh fast-simplification networkx
python ferramentas/converter.py solar "GABRIELA DORMITÓRIO.dae" modelo/solar-raw.glb
python ferramentas/converter.py apto505 APARTAMENTO_505.dae modelo/505-raw.glb
npm run modelo:solar   # comprime (meshopt) para public/modelos/solar.glb
npm run modelo:505     # idem, public/modelos/505.glb
```

Nunca use `gltf-transform optimize`: ele junta materiais iguais e os nomes de papel se
perdem.

O conversor separa as peças por fase, define o papel de cada material (laca, madeira,
bordô, piso...), descarta o que não aparece (parafusos, dobradiças) e simplifica os
objetos pesados. No Solar, 566 mil → 127 mil triângulos (43 MB → 0,75 MB); no 505,
7,2 milhões → 249 mil (1,94 MB), com mais detalhe no que se vê de perto: privada,
chuveiro, cuba, acessórios do banho, espelhos, roupas, criado-mudo, gaveteiro.

Opções por peça (`ferramentas/projetos/__init__.py`): `target` (limite da peça),
`alvos` (limite por papel), `mat_filter`, `caminho` (subnós), `tri` (triângulos por
posição, usado para dividir as paredes), `partes`, `agrupa` (junta vértices em grade; no
505 só a palha do pendente e as plantas, `AGRUPA_PECAS`). `SO=vaso,roupas` converte só
essas peças, para testar limites sem esperar o resto. Regras que já custaram tempo:

- O SketchUp deixa costuras de décimos de milímetro entre as partes de um objeto. Antes
  de simplificar, o conversor solda os vértices a 1 mm; sem isso a simplificação trava (a
  privada parava em 26 mil triângulos) e a junção em grade terminava o serviço amassando
  a forma: privada "derretida", espelho em cacos, roupas em lascas.
- Faces escondidas atrás de outra do mesmo lado, a menos de 6 mm, saem
  (`tira_cobertas`): a tinta bordô debaixo do zellige, o fundo atrás do vidro do
  espelho. No celular elas brigavam com a da frente e apareciam em listras. No mesmo
  plano, o espelho ganha de tudo e a tinta (`PINTURAS`) perde para tudo; vidro e voil
  (`TRANSPARENTES`) nunca escondem nada.
- O vidro dos espelhos não é simplificado: é uma chapa de 1 cm e, simplificada, a frente
  e o fundo se cruzavam. No espelho do banho, o disco liso é o vidro e o anel é a
  moldura preta (estavam trocados).
- Metais e peças curvas vistos de perto (puxadores, chuveiro, acessórios do banho,
  torneiras, molduras) têm sombreamento suave (`SUAVES`): com faces planas, cada faceta
  refletia para um lado e o metal parecia papel amassado. Os puxadores concha das
  gavetas do quarto tinham ainda bordô do outro lado da mesma face; fica só a de fora
  (`faces_de_fora`), e as corrediças, por dentro, saem.

- Tecidos, gaveteiros, portas e painéis finos não podem ser simplificados: a
  simplificação apaga frentes finas e abre buracos. Nas portas do 505 só a fechadura
  (16 mil triângulos) tem limite (`alvos={'inox': 700}`); com limite na peça toda, a folha
  bordô perdia triângulos e o branco de baixo aparecia.
- O rack do 505 é duas peças: o corpo sem simplificação e o ripado da frente, que pode
  ser simplificado.
- Objetos comprados (plantas, frutas, esculturas) têm cor fixa com o papel
  `cor:#rrggbb`.
- A fruteira do 505 era um cesto de arame com 191 mil triângulos, que a simplificação
  transformava numa mancha. O cesto sai do arquivo (`mapa={'Material__7': None}`) e é
  refeito em código com as medidas do original (`criaFruteira`, cerca de 400
  triângulos); as frutas têm limite próprio por papel.

Solar, objetos de perto: o relógio ganha um mostrador desenhado (números e marcas, que
no SketchUp eram uma imagem); o pendente perde uma segunda esfera sobreposta que
manchava o globo; nos livros, o miolo fica creme e cada capa tem sua cor. Onde o
SketchUp tem um material de cada lado da mesma face (a prateleira do letreiro), fica só
a face de fora (`faces_de_fora` no conversor). Feitos à parte, porque não vieram no
arquivo: paredes com o barrado terracota, folhas das portas, fitas de LED e os
puxadores redondos dos armários de cima (`PUXADORES` em `src/projetos/solar.js`).

505: as paredes vêm do arquivo, divididas por posição (quatro faces externas e as
internas); os trechos do corte (`paredes.segmentos`) foram medidos nos planos das faces
das paredes. No Solar, as paredes do fundo e da bancada param 6 mm antes da lâmina do
barrado: as pontas no mesmo plano, com o corte, viravam uma escadinha. Os quadros recebem a
arte recortada e retificada dos próprios renders (`OBRAS` em `src/projetos/apto505.js`,
imagens `public/renders/505-quadro*.jpg`).

## Texturas e luz

As texturas são geradas por código, sem imagens de terceiros (madeira, piso em réguas,
espinha de peixe, zellige, granilite, canelado, tecido, lona, sarja, voil, tapete e
pintura). Os arquivos do Lumion servem só de referência de trama e de cor; nada deles é
copiado.

```bash
pip install numpy opencv-python-headless
python ferramentas/texturas.py public/texturas
```

Como os modelos não têm coordenadas UV, as texturas são aplicadas por projeção
triplanar no shader (`TEXTURA` em cada projeto: escala, contraste e relevo por papel).

Até a etapa 04 é dia claro: o sol entra pelas janelas e atravessa o voil; paredes, teto,
caixilho e cortina têm "sombras fantasmas" (camada 1) que seguram a luz mesmo quando a
parede visível está baixa no corte. A etapa 05 leva cada projeto à luz do seu render final
(`NOITE` em cada projeto), calibrada região por região contra o render, no mesmo
enquadramento:

- Solar: fim de tarde do render 24, LED rente ao ripado, letreiro e pendente.
- 505: render 5 com luminância 80 contra 80 e saturação 97 contra 100; fita de LED,
  pendente de palha, pendente do hall, quatro spots embutidos (`SPOTS`, com facho para
  baixo) e luminária; a cortina tem o tom quente do render (`cortina.tom`).

A cortina é um voil translúcido: de frente deixa ver a janela clara, nas dobras fica
mais denso. Vidro e tela são transparentes.

Espelhos (papel `espelho`): cada um reflete a cena capturada do lugar dele, num cubemap
refeito quando a montagem para de mudar (com o card aberto e a etapa 06 inteira). A
captura vê o cômodo sem corte, com paredes e teto. O reflexo é projetado na caixa do
cômodo, achada por raios até as paredes, para acompanhar o ponto de vista. Antes da
primeira captura, o espelho reflete o ambiente neutro da cena.

Ajustes do motor que valem para todo projeto:

- `camadas` (por papel): o SketchUp tem pinturas e revestimentos como faces no mesmo
  plano da parede branca, e o piso no plano do topo da laje. A camada de baixo recua
  (`polygonOffset`, com passo dobrado, porque a profundidade do celular é mais grossa)
  para não piscar. O vidro do espelho vem para a frente (camada −1 por padrão).
- `perto` (por pose): plano de corte da câmera. A câmera do render 5 do 505 fica atrás
  da parede do quarto, como no Lumion; `perto: 0.85` corta a parede e o que está perto.
- O shader protege as normais calculadas em ângulo rasante e a cortina contra NaN: um
  pixel NaN o bloom espalha pelo quadro todo, que fica preto.

Desempenho (pensado para o celular):

- A maquete só é desenhada quando algo muda, também com o card aberto. Parada, não gasta
  nada.
- As luzes da etapa 05 (spots, pendentes, LED, preenchimento) ficam fora do shader
  enquanto é dia. Ligam e desligam todas juntas, para cada shader ter só duas versões, e
  as duas são compiladas no carregamento.
- No celular: resolução até 1,5×, oclusão ambiente em meia resolução, sombra do sol em
  1024 px e espelhos capturados em 128 px.
- Qualidade adaptável: se os quadros seguidos ficam lentos (mediana acima de 30 ms), a
  qualidade baixa um degrau, sem voltar: primeiro a resolução, depois a oclusão
  ambiente, depois resolução 1. Com `?debug` a qualidade não muda.
- Cada card só carrega a maquete quando chega perto da tela (o primeiro, logo de início).

O meshopt grava as posições comprimidas com a escala no nó; ao carregar, a geometria
volta para metros (`emMetros` em `src/experiencia.js`), porque as texturas e as máscaras
do shader trabalham em metros.

## Ajustes rápidos

Em `src/projetos/<projeto>.js`:

- Cores e acabamentos: `PALETA`, `ACABAMENTO`.
- Texturas por papel: `TEXTURA`.
- Luz do dia: `DIA`, `SOL`, `janelas`, `cortina`.
- Luz da etapa 05 em diante (cor, LED, janela, céu, pendentes, spots): `NOITE`.
- Câmeras de cada etapa e da capa do card: `poses` (com `perto` opcional).
- Atalhos de vista: `comodos` (nome e pose).
- Corte de casa de bonecas: `corte` (opcional; padrão em `CORTE` no `src/experiencia.js`).
- Ordem e ritmo das animações: `organiza()` / `ORDEM` e `duracao`.

Em `src/experiencia.js`: volta da capa (`VOLTA`) e fundo dos temas (`FUNDOS`). Em
`src/lampada.js`: tamanho, balanço e tempo para acender da lâmpada da abertura
(`TAMANHO`, `PERIODO`, `ACENDE`). Texto da abertura e dados dos cards: `index.html`.

`?debug` na URL expõe `window.__solar`, `window.__apto505` (e `window.__lampada`) para
calibrar câmeras e luz (`poseN(n)`, `comodo(i)`, `tudo()`, `ate(c)`, `render(op)`);
`?aberto=<id>` abre o card daquele projeto ao carregar.
