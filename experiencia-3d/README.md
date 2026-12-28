# Página inicial e páginas dos projetos

Três páginas (Vite em modo de várias páginas, `vite.config.js`):

- **`index.html`, a abertura**: o nome "Fernando Siqueira" e, ao lado, o pendente do Solar
  (`public/modelos/pendente.glb`, 23 KB, gerado por `ferramentas/pendente.mjs`) pendurado do
  alto da página. Ele desce com a curva e a duração do pendente na etapa 05 (`outBack`,
  1,17 s), acende enquanto pousa e depois balança de leve; o cursor, ao passar pelo globo,
  dá um empurrão (`src/lampada.js`). Tocar na lâmpada apaga a luz e a página toda passa
  para o tema escuro (cores em `:root[data-tema="escuro"]` no `src/estilo.css`); tocar de
  novo acende. A escolha fica guardada no navegador e vale nas páginas dos projetos.
  Quando a lâmpada termina de descer, uma legenda em letras miúdas no alto da página,
  presa ao fio por uma linha de chamada, avisa "Apague a luz · modo noturno" (ou "Acenda a
  luz · modo claro"): à direita do fio no computador, à esquerda no celular (`poeDica` no
  `src/lampada.js`). Ao fundo da abertura, um desenho de cidade só em linhas e sombreados
  muito leves, que some na névoa à esquerda e no alto (`src/fundo-cidade.svg`, usado como
  máscara na cor da tinta, então acompanha o tema). O desenho é original, gerado por
  `ferramentas/fundo.py` (quadras, torres e névoa em perspectiva, com semente fixa).
  Embaixo, a linha de cota com "Arquitetura e interiores", o texto sobre o trabalho
  ("Da concepção à materialização." em destaque), logo abaixo o botão "Pedir orçamento —
  WhatsApp" (`.convite`: moldura fina, serifa itálica, sem ícone; ao passar o mouse, a
  tinta preenche da esquerda e o fio se alonga), que abre o WhatsApp do escritório, e um
  link grande por projeto, com dois renders (o segundo aparece ao passar o mouse) e o
  carimbo de prancha, em zigue-zague: o primeiro à esquerda, o segundo à direita, o
  terceiro à esquerda (no celular, todos em coluna). No fim, a seção de contato: "Vamos
  falar da sua casa?" e o mesmo botão. A página inicial não carrega
  maquete nenhuma: fica leve.
- **`solar.html`, `505.html` e `dormitorio.html`, uma página por projeto** (o terceiro projeto
  se chama **Arena 10**; o id interno, os arquivos e a URL continuam `dormitorio`) (`src/projeto.js`):
  no alto, o nome do escritório, os projetos, a guia "Vamos falar da sua casa?" e o botão
  "Modo noturno" com um globo pequeno, que troca o tema (no celular ficam só os projetos e
  o globo). Depois, a maquete:
  um **vídeo** mostra a montagem até o render final enquanto o 3D carrega por trás dele (ver
  "Abertura em vídeo"). Embaixo, a **galeria de renders** por ambiente: cada miniatura abre
  ampliada num visor (setas, teclado, deslizar o dedo, Esc ou clique fora fecha) e "Ver na
  maquete" sobe até a maquete e leva a câmera ao cômodo daquele grupo (`src/galeria.js`).
  Os renders são do escritório, regravados em WebP sem metadados
  (`ferramentas/renders.py`, a partir dos originais de 6000 px):
  `public/renders/<projeto>/NN-p.webp` (800 px), `NN-m.webp` (1280 px) e `NN-g.webp`
  (1920 px, também a do visor); o navegador escolhe pela largura da tela (`srcset`). O
  render do resultado, por cima da maquete, tem 2576 px (`public/renders/<projeto>-NN.webp`).
  No canto da maquete, um aviso: "Maquete de estudo, não é a versão final. Confira os renders
  abaixo ↓" (leva à galeria). Ele some quando o render do Lumion aparece por cima, na fase
  07; no celular fica no alto, sob os atalhos dos cômodos. No fim da página, a mesma seção
  de contato da página inicial.

As fases ficam numa lista de caixas de seleção, com a dica em letras miúdas: marcada =
a fase entra no projeto; ao passar o mouse aparece "+ incluir" ou "− retirar", e uma
linha terracota enche enquanto a fase se monta. No celular, a maquete ocupa a tela e as
fases viram uma barra fina por cima, embaixo: sete números (preenchido = incluída), o
nome da última fase incluída e "Montar tudo" / "Recomeçar".

01 Layout · 02 Marcenaria · 03 Cores e revestimentos · 04 Mobiliário · 05 Iluminação · 06 Decoração · 07 Resultado

Em 07, a câmera para no ângulo exato do render final e a imagem do Lumion aparece por
cima: `solar-24` no Solar, `505-05` (sala e cozinha vistas do hall) no 505 e
`dormitorio-17` (o quarto visto da porta, com o nicho de LED) no Dormitório.

### Abertura em vídeo

A montagem automática era desenhada ao vivo e travava em aparelho lento, justo enquanto o 3D
carregava. Agora ela é um vídeo de 25 s, gravado quadro a quadro em alta qualidade
(`public/abertura/`), e o three.js, as texturas e o modelo só começam a baixar depois que ele
está tocando. O que travaria no primeiro uso (enviar a geometria à placa de vídeo, compilar os
shaders, fotografar os cômodos) acontece atrás do vídeo (`aquece()` em `src/experiencia.js`).

- As fases acompanham o vídeo mesmo enquanto o 3D ocupa a página: são animações do próprio navegador
  (`src/trilha.js`), não um desenho quadro a quadro. No fim, o render aparece por cima e a maquete 3D assume por baixo.
- Com o 3D pronto, clicar numa fase ou num cômodo, ou tocar na maquete, passa para o 3D **no
  mesmo ponto** da montagem. Se ele ainda não está pronto, o clique espera.
- "Pular animação" vai direto ao resultado. "Montar tudo" depois de "Recomeçar" toca o vídeo.
- Se o vídeo não pode tocar sozinho (iPhone e iPad em **modo de pouca energia**) ou a pessoa
  pediu menos movimento, a página abre no render, com o botão "Ver a montagem".
- Com `?debug` não há vídeo: a maquete ao vivo, para calibrar e testar.

São quatro vídeos por projeto (deitado 1440×1080 e em pé 768×1280, tema claro e escuro), em AV1 e
H.264. Cada visita baixa só um deles, de 2 a 7 MB. **Mudou a maquete, a luz, as poses ou os tempos (`src/roteiro.js`)? Grave de novo:**

```bash
npx vite build --outDir /tmp/grava && npx vite preview --outDir /tmp/grava --port 5190 &
node ferramentas/grava-abertura.cjs http://127.0.0.1:5190 /tmp/quadros 4   # precisa do Playwright
ferramentas/codifica-abertura.sh /tmp/quadros
```

Sem placa de vídeo leva cerca de uma hora e meia para os três (pode interromper e continuar). Para
gravar só um: `... 4 solar-deitado solar-empe`.

Navegação na maquete:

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

A roda do mouse só aproxima com o cursor sobre a maquete; fora dela, rola a página.

## Onde fica cada coisa

| Arquivo | O que tem |
|---|---|
| `index.html` | abertura, texto, um link por projeto e contato |
| `src/fundo-cidade.svg`, `ferramentas/fundo.py` | o desenho de cidade em linhas ao fundo da abertura e o programa que o gera |
| `solar.html`, `505.html`, `dormitorio.html` | a página de cada projeto: maquete (`article.cartao[data-projeto]`), galeria e visor |
| `src/main.js` | a página inicial: só a lâmpada da abertura |
| `src/projeto.js` | a página do projeto: começa a abertura, carrega a maquete por trás, a galeria e o botão de tema |
| `src/abertura.js` | o vídeo da abertura e a passagem para a maquete 3D |
| `src/roteiro.js` | os tempos da montagem automática (vídeo, fases e maquete usam os mesmos) |
| `src/fases.js` | os botões das fases, a contagem e a legenda do celular |
| `src/trilha.js` | as fases no ritmo do vídeo, mesmo com a página ocupada carregando o 3D |
| `src/maquete.js` | carrega o three.js, o arquivo do projeto e as texturas |
| `src/grava.js`, `ferramentas/grava-abertura.cjs`, `codifica-abertura.sh` | gravação do vídeo da abertura |
| `src/galeria.js` | galeria de renders e visor |
| `src/experiencia.js` | o que é comum a todos: cena, materiais e shader, animações, fases, luz, câmera, navegação |
| `src/projetos/solar.js`, `apto505.js`, `dormitorio.js` | os dados de cada projeto: paleta, acabamentos, texturas, luz (`NOITE`, `DIA`, `SOL`), poses, paredes, ordem da montagem e ganchos próprios |
| `src/projetos/globo.js` | mapa-múndi e bola de faixas desenhados em código, e a troca da malha por uma esfera lisa |
| `ferramentas/converter.py` | `.dae` do SketchUp → `.glb` com uma peça por nó e um papel por material |
| `ferramentas/troca-pecas.mjs` | troca no `.glb` completo só as peças reconvertidas com `SO=` |
| `ferramentas/projetos/solar.py`, `apto505.py`, `dormitorio.py` | as peças de cada projeto (nó, fase, animação, papéis, limites de triângulos) |
| `ferramentas/texturas.py` | texturas procedurais |
| `ferramentas/previa.mjs` | prévia num arquivo só, para o servidor de artefatos |

Para um projeto novo: um `src/projetos/<id>.js`, um `ferramentas/projetos/<id>.py`, uma
página (copie `505.html`, com `data-projeto="<id>"` e os renders), a entrada em
`vite.config.js`, em `PROJETOS` no `src/maquete.js`, em `DURACAO` no `src/roteiro.js` e na
`ferramentas/previa.mjs`, os vídeos da abertura, o link
no `index.html` e na barra do alto das outras páginas, e o comando `modelo:<id>` no
`package.json`. O processo completo, etapa por etapa, está
na skill `.claude/skills/projeto-3d-por-fases/`.

## Rodar

```bash
npm install
npm run dev       # desenvolvimento
npm run build     # gera a pasta dist/ (estática, pode ir para o Netlify)
```

### Publicar no Netlify

O `netlify.toml` na raiz do repositório já diz tudo ao Netlify: pasta base `experiencia-3d`,
comando `npm run build`, pasta publicada `dist`, Node 22 e cache dos arquivos. No Netlify:
"Add new site" → "Import an existing project" → GitHub → este repositório, e escolher o
ramo que vai ao ar. O site do escritório (`portfolio-fernando-siqueira`) usa o `main`, mas o push
não disparou a publicação: foi publicado pelo conector do Netlify, com uma cópia limpa do ramo. Sem ligar ao GitHub, dá
para arrastar a pasta `dist/` (ou um zip dela) em app.netlify.com/drop.

## Atualizar os modelos

Os `.dae` exportados do SketchUp **não ficam no repositório** (o repositório é público
e os arquivos são do cliente). Eles ficam em `modelo/`, que o git ignora. Para gerar um
modelo de novo:

```bash
pip install numpy trimesh fast-simplification networkx
python ferramentas/converter.py solar "GABRIELA DORMITÓRIO.dae" modelo/solar-raw.glb
python ferramentas/converter.py apto505 APARTAMENTO_505.dae modelo/505-raw.glb
python ferramentas/converter.py dormitorio QUARTO.dae modelo/dormitorio-raw.glb
npm run modelo:solar        # tira as normais e comprime (meshopt): public/modelos/solar.glb
npm run modelo:505          # idem, public/modelos/505.glb
npm run modelo:dormitorio   # idem, public/modelos/dormitorio.glb
```

O `npm run modelo:*` passa antes por `ferramentas/sem-normais.mjs`: as normais saem do
arquivo e o navegador as recalcula ao carregar (`computeVertexNormals`, em `src/modelo.js`).
As peças retas usam sombreamento plano e as suaves já vêm com os vértices das quinas
separados, então a imagem fica igual, e o `.glb` 23 a 25% menor (505: 2,35 → 1,81 MB;
Dormitório: 0,85 → 0,64 MB, hoje 0,78 MB com os brinquedos e a colcha refeitos; Solar:
0,76 → 0,59 MB). A simplificação automática com limite
de erro (`gltf-transform simplify`) foi testada e descartada: apagava o disco aceso dos
spots do teto do 505.

Nunca use `gltf-transform optimize`: ele junta materiais iguais e os nomes de papel se
perdem.

O conversor separa as peças por fase, define o papel de cada material (laca, madeira,
bordô, piso...), descarta o que não aparece (parafusos, dobradiças) e simplifica os
objetos pesados. No Solar, 566 mil → 127 mil triângulos (43 MB → 0,59 MB); no 505,
7,2 milhões → 302 mil (1,81 MB), com mais detalhe no que se vê de perto: privada,
chuveiro, cuba, acessórios do banho, espelhos, roupas, criado-mudo, gaveteiro; no
Dormitório, 2,1 milhões → 118 mil (0,78 MB): os spots e o gabinete do computador, de mil
partes soltas, juntam vértices em grade. Os brinquedos não: a grade quebrava os carrinhos
em pedaços com manchas brancas.

Opções por peça (`ferramentas/projetos/__init__.py`): `target` (limite da peça),
`alvos` (limite por papel), `mat_filter`, `caminho` (subnós), `tri` (triângulos por
posição, usado para dividir as paredes; com um quarto parâmetro recebe também os
triângulos, para medir a área), `partes`, `agrupa` (`True` junta vértices em
grade, no 505 só na palha do pendente, `AGRUPA_PECAS`; `'folhas'` simplifica folha a
folha, nas plantas, `FOLHAGEM`) e `folhas` (os papéis que passam pela folhagem; por
padrão, os de `alvos`). `SO=vaso,roupas` converte só essas peças, para testar limites sem
esperar o resto (30 s em vez de 6 min no Dormitório); `ferramentas/troca-pecas.mjs` põe
essas peças no `.glb` completo (`TIRA=a,b` tira também peças que deixaram de existir,
como uma dividida em outras). O gancho `pos_peca(pc, prims)` do projeto mexe na malha
pronta de uma peça (a colcha do Dormitório). Regras que já custaram tempo:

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
- **Plantas** (`ferramentas/folhagem.py`): a planta é separada em partes conectadas (cada
  folha, cada folíolo). Parte que ficaria com até 4 triângulos vira um losango de mesma
  área nos eixos dela; as maiores são simplificadas uma a uma (e, se a simplificação
  travar na borda da folha, juntadas em grade só dentro da folha). Se ainda passar do
  limite, folhas pequenas saem ao acaso e as que ficam crescem um pouco. Vaso, terra e
  caule seguem a simplificação normal. A simplificação comum de antes encolhia as folhas
  até virarem fiapos ou bolhas. O "bonsai" do quarto do 505 é um cacto: os espinhos (48
  mil triângulos) saem, porque reduzidos viravam confete.
- O material auxiliar `__auto_` do SketchUp (vermelho puro, 20% de opacidade) sai em todo
  o 505 (`GERAL`): uma face dele, no mesmo plano do forno, deixava a moldura vermelha.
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
imagens `public/renders/505-quadro*.webp`).

Dormitório: as paredes também vêm do arquivo, divididas por posição; a pastilha da parede
da janela entra na mesma peça da tinta. A janela do 3D Warehouse trazia a persiana de
enrolar fechada, do lado de fora dos vidros (no render ela está aberta), e os vidros com
o mesmo material "black" dos caixilhos: as lâminas saem por posição e os vidros, as
únicas faces grandes de frente para o quarto, viram `vidro` (`persiana` e `vidro_janela`
em `ferramentas/projetos/dormitorio.py`). Atrás deles fica um plano de céu que vai do
claro ao azul-marinho com a etapa 05. O refletor inteiro dos spots acende (o disco claro
do render), com o aro branco. O tapete redondo de bola é desenhado em código
(`desenhaTapete`, com UV plano), porque no SketchUp o desenho era uma imagem.

Dormitório, objetos de perto (conferidos contra os renders 16 a 18):

- A colcha é feita de 14 painéis soltos, com frestas de 2 a 5 mm; o lençol claro aparecia
  por elas em pontilhado branco. Cada borda de painel ganha uma aba de 2 cm virada para
  dentro da cama (`saias()` em `ferramentas/projetos/dormitorio.py`), com a direção média
  nos vértices, para as abas se encontrarem nos cantos.
- Os carrinhos eram uma peça só: viraram três (`carro_f1`, `carro_laranja`, `carrinho`,
  separados por posição), cada um com as cores do render (pneus pretos, F1 vermelha,
  carro laranja com faixas azuis, carrinho vermelho e branco). A escavadeira tem
  sombreamento plano: com milhares de peças pequenas, a simplificação para em 13 mil
  triângulos, e o plano corta os vértices pela metade.
- Os bonecos do Homem-Aranha tinham manchas brancas e pretas: os materiais "mat" e
  "movie" viram vermelho, e o azul fica só no `mat_1`.
- O globo, no SketchUp, é uma imagem colada numa esfera facetada (no 3D parecia uma bola
  de futebol), e a bola de cima, uma esfera de gomos. As duas viram esferas lisas com o
  desenho feito em código (`src/projetos/globo.js`): mapa-múndi com contornos
  aproximados, países de fronteira ondulada nas cores do render e oceano azul-claro; bola
  branca com duas faixas pretas e fios amarelos. Os porta-bolas de madeira têm limite
  próprio (`alvos`), porque simplificados viravam estrelas.
- A luz da luminária da cabeceira é mais baixa e menos laranja: no tampo branco do
  criado-mudo, a de antes estourava e o Neutral a deixava rosada. Pelo mesmo motivo, os
  dois spots em cima da porta, a 23 cm dela, têm facho de 29° (os outros, 34°),
  inclinado 8° para dentro do quarto: o alto da folha branca virava uma mancha rosada, que
  o render 18 não tem. Com isso a pose 7 ficou até mais perto do render (piso e colcha).

## Texturas e luz

As texturas são geradas por código, sem imagens de terceiros (madeira, piso em réguas,
réguas longas de 121 cm, espinha de peixe, zellige, granilite, canelado, pastilha,
tecido, lona, sarja, voil, tapete, fronhas de hexágonos e de listras, e pintura). Os arquivos do Lumion servem só de referência de trama e de cor; nada deles é
copiado.

A pintura das paredes é tinta acrílica fosca: relevo de rolo fino, com ladrilho de 45 cm
(grão de 3 a 6 mm), pouco contraste e relevo 0,1 (`PINTURA` em cada projeto). Com ladrilho
de 90 cm e relevo 0,4, o grão de 1 cm parecia massa texturizada. As portas são laca lisa.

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
- 505: render 5 com luminância 83 contra 79 e saturação 98 contra 94; fitas de LED embaixo
  das prateleiras da cozinha, pendente de palha, pendente do hall, quatro spots embutidos
  (`SPOTS`, com facho para baixo) e luminária; a cortina tem o tom quente do render
  (`cortina.tom`).
- Dormitório: render 17 com luminância 58 contra 57 e saturação 21 contra 24; seis spots
  com facho de 34°, três fitas de LED frias no nicho, luminária da cabeceira e céu
  azul-marinho na janela. As luzes são quase brancas: com o mapeamento Neutral, luz
  alaranjada tira o azul dos tons escuros e o grafite, o ripado e a colcha ficavam
  marrons. A colcha tem pouco brilho de veludo (`sheen` em `ACABAMENTO`).

**Luz de cada cômodo** (`ambientes` em cada projeto: nome e caixa de cada cômodo). Quando
a montagem para de mudar, cada cômodo é fotografado por uma câmera cúbica no meio dele
(256 px, uma por quadro). A foto serve de reflexo, projetado na caixa do cômodo (o piso
encerado reflete o móvel certo, no lugar certo), e de luz rebatida difusa: as cores do
cômodo tingem o que está nele, como no Lumion. A intensidade é `capturado` em `DIA` e
`NOITE`. Antes da primeira foto vale o ambiente neutro da cena. Peças que atravessam
cômodos (o piso de madeira do 505, `divididas`) são copiadas uma vez por cômodo e cada
cópia só desenha o trecho mais perto do seu cômodo (`DIVIDE` no shader); assim o piso da
cozinha não reflete a sala.

O taco é espinha de peixe com réguas de 64 cm, contraste forte e verniz (rugosidade
0,22): o veio e as juntas aparecem, e o piso reflete a luz como madeira encerada. As
madeiras coloridas usam a textura em RGB, com o contraste dobrado.

A cortina é um voil translúcido: de frente deixa ver a janela clara, nas dobras fica
mais denso. Vidro e tela são transparentes.

Espelhos (papel `espelho`): cada um reflete a cena capturada do lugar dele, num cubemap
refeito quando a montagem para de mudar (com a etapa 06 inteira). A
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
  A do render 17 do Dormitório fica no corredor, atrás da porta (`perto: 0.72`, que corta
  também o quadro da camisa pendurado na porta); `paredes.dentro` aceita a câmera ali,
  para o teto e as paredes ficarem de pé.
- O shader protege as normais calculadas em ângulo rasante e a cortina contra NaN: um
  pixel NaN o bloom espalha pelo quadro todo, que fica preto.

Desempenho (medido no 505, em dois quadros parados da pose 7: de 1.416 chamadas de
desenho e 1,55 milhão de triângulos para 344 chamadas e 286 mil; download de 8,3 MB para
6,5 MB; `scripts/desempenho.cjs` da skill mede de novo):

- A maquete só é desenhada quando algo muda. Parada, não gasta nada.
- A sombra do sol só é refeita quando a montagem, o corte das paredes ou o sol mudam
  (`shadowMap.autoUpdate = false`). Antes era refeita a cada desenho da cena, duas a três
  vezes por quadro, mesmo só girando a câmera.
- Oclusão ambiente (N8AO) em meia resolução e sem `transparencyAware`, que desenhava a
  cena mais duas vezes por quadro por causa dos vidros e do voil.
- Resolução até 1,5× também no computador (numa tela retina, 2× era quase o dobro de
  pixels). No celular, sombra do sol em 1024 px.
- Os shaders só são conferidos com `?debug` (`checkShaderErrors`): a conferência fazia o
  navegador esperar cada compilação.
- As luzes da etapa 05 (spots, pendentes, LED, preenchimento) ficam fora do shader
  enquanto é dia. Ligam e desligam todas juntas, para cada shader ter só duas versões, e
  as duas são compiladas no carregamento.
- As fotos dos cômodos e dos espelhos (256 px, o tamanho do ambiente neutro, para o
  shader não recompilar) só são tiradas quando a montagem muda, uma por quadro e nunca
  durante um voo da câmera. Na foto de um cômodo ficam de fora os objetos com menos de
  80 cm e os móveis dos outros cômodos (um quarto a menos de triângulos); o espelho vê
  tudo.
- Texturas em WebP (1,5 MB no 505; eram 3,9 MB em JPEG). Os mapas de relevo (`_n`) em
  qualidade 75 e os de detalhe e cor (`_d`) em 80 (`Q_RELEVO` e `Q_DETALHE` em
  `ferramentas/texturas.py`), na mesma resolução: o relevo já perdia detalhe na
  subamostragem de cor do WebP, então de 86 para 75 o erro quase não muda e o arquivo cai 35%.
- Código: o contexto dos projetos e as ferramentas de `?debug` não guardam mais o `THREE`
  inteiro (isso impedia o build de descartar as partes do three que ninguém usa: 823 → 660 KB),
  e as tabelas da luz de área (RectAreaLight) vêm de `src/ltc.js`, em meia precisão e base64
  (87 KB em vez de 247 KB; gerado por `ferramentas/ltc.mjs`). O pacote da maquete caiu de
  673 para 513 KB.
- Download por página, sem a compressão do servidor (medido no build, com a galeria rolada
  numa tela de 1440 px): início 1,99 → 1,05 MB (1,1 MB com o desenho do fundo, 67 KB em
  SVG, 22 KB com gzip); Solar 3,98 → 2,9 MB; 505 6,94 → 5,1 MB; Dormitório 4,10 → 3,0 MB
  (3,1 MB com os brinquedos e a colcha refeitos).
- Qualidade adaptável: se os quadros seguidos ficam lentos (mediana acima de 30 ms), a
  qualidade baixa um degrau, sem voltar: primeiro a resolução, depois a oclusão
  ambiente, depois resolução 1. Com `?debug` a qualidade não muda.
- Cada página carrega só a sua maquete; a página inicial, só o pendente. Os renders da
  galeria carregam quando chegam perto da tela, e o grande só quando a foto é aberta.

O meshopt grava as posições comprimidas com a escala no nó; ao carregar, a geometria
volta para metros (`emMetros` em `src/modelo.js`), porque as texturas e as máscaras
do shader trabalham em metros.

## Ajustes rápidos

Em `src/projetos/<projeto>.js`:

- Cores e acabamentos: `PALETA`, `ACABAMENTO`.
- Texturas por papel: `TEXTURA`.
- Luz do dia: `DIA`, `SOL`, `janelas`, `cortina`.
- Luz da etapa 05 em diante (cor, LED, janela, céu, pendentes, spots): `NOITE`.
- Câmeras de cada etapa: `poses` (com `perto` opcional).
- Cômodos (luz rebatida e reflexo): `ambientes`; peças cortadas por cômodo: `divididas`.
- Atalhos de vista: `comodos` (nome e pose).
- Corte de casa de bonecas: `corte` (opcional; padrão em `CORTE` no `src/experiencia.js`).
- Ordem das animações: `organiza()` / `ORDEM`; tempo de cada fase: `src/roteiro.js` (grave o vídeo da abertura de novo).

Em `src/experiencia.js`: volta da capa (`VOLTA`) e fundo dos temas (`FUNDOS`). Em
`src/lampada.js`: tamanho, balanço e tempo para acender da lâmpada da abertura
(`TAMANHO`, `PERIODO`, `ACENDE`). Texto da abertura e links dos projetos: `index.html`;
carimbo, fases e galeria de cada projeto: `solar.html`, `505.html` e `dormitorio.html`.
O link do WhatsApp (`https://wa.me/55...`, com a mensagem "Quero fazer um orçamento.") está
no botão de orçamento (`.convite`) das quatro páginas e na guia do alto das páginas dos
projetos; o desenho do fundo sai de
`python ferramentas/fundo.py` (densidade, névoa e ponto de vista no início do arquivo).

`?debug` na URL (por exemplo `505.html?debug`) começa com a maquete montada, não baixa a
qualidade e expõe `window.__solar`, `window.__apto505`, `window.__dormitorio` (e `window.__lampada` na página
inicial) para calibrar câmeras e luz (`poseN(n)`, `comodo(i)`, `tudo()`, `ate(c)`,
`render(op)`). Depois de mudar a luz por ali, `recaptura()` fotografa os cômodos de novo.
