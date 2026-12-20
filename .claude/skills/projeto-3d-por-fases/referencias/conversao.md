# 2–4. Inspeção do .dae, mapa de peças e conversão

## Ambiente Python

```bash
python3 -m venv "$SCRATCH/venv"     # SCRATCH = pasta temporária da sessão
"$SCRATCH/venv/bin/pip" install numpy trimesh fast-simplification networkx scipy opencv-python-headless
```

- `networkx` é obrigatório para o `smooth_shade` do trimesh.
- `opencv` é usado pela câmera (`solvePnP`), pelas texturas e pelas comparações.
- Rode tudo que lê arquivos baixados com `python -I`.
- Nomes com acento (ex.: `GABRIELA DORMITÓRIO.dae`) podem vir com outra normalização
  Unicode. Use glob (`model-in/*.dae`) em vez de digitar o nome.

## 2. Inspeção

```bash
python -I scripts/inspeciona_dae.py modelo.dae     # resumo geral
python -I scripts/arvore_dae.py modelo.dae 2       # árvore com caixas em cm, até 2 níveis
```

**`inspeciona_dae.py`** mostra:
- imagens (texturas) e materiais;
- total de triângulos já expandido (instâncias contadas);
- o atributo `layer` dos nós, que quase nunca vem;
- os filhos do topo, ordenados por peso;
- as câmeras.

**`arvore_dae.py`** mostra, para cada nó:
- os triângulos;
- a caixa mínima e máxima em cm;
- os materiais principais;
- os componentes dentro dele.

Com a árvore, ache:
- o **centro do ambiente** (x, y em cm no SketchUp), que vira a origem;
- o **pé-direito**;
- **as paredes do SketchUp**: no Solar elas foram descartadas e recriadas em código, porque
  precisam se dissolver e ter aberturas limpas;
- **cada móvel**: nó, caixa, materiais e peso;
- **o que é pesado**: plantas, roupa de cama, cadeira, relógio, objetos do 3D Warehouse.
  No Solar, o arquivo tinha 566 mil triângulos.

Para olhar a fundo uma peça (materiais, faces, filhos), carregue o conversor sem a parte
de gravação e chame `tris_of('<nó>')`. Para ver só os papéis de material, faça
`exec(src.split('# ---- papéis de material')[0])`.

## 3. Mapa de peças

Para cada peça visível no render, preencha:

| peça (id) | nó no .dae | fase | animação | observação |
|---|---|---|---|---|
| laje | group_34 | 0 (base, sempre visível) | base | |
| piso_* | group_122–124, Instance_14–22 | 1 | piso | réguas entram em onda ao longo de x |
| teto | group_121 | 1 | teto | só aparece com a câmera dentro |
| batentes | group_2/3/6, 23/24/27 | 1 | batente | `extra={'parede': 'xmin'}` faz dissolver com a parede |
| janela | Instance_80 | 1 | janela | `parede: 'ymax'` |
| bancada | group_44 | 2 | sobe | |
| gaveteiro | group_45 | 2 | desliza | **sem simplificar** |
| ripado_* | group_119/120 | 2 | ripado | `extra={'eixo': 'x'}` ou `'z'`: a revelação ripa a ripa segue o eixo |
| marcenaria_* | group_71..106 | 2 | desce | módulos entram em ordem ao longo do L |
| cama | Instance_23 | 4 | pousa | separada por `partes` |
| cadeira | Instance_33 | 4 | gira | target 7000 |
| pendente | Instance_9 | 5 | pendura | sem simplificar |
| almofadas | Instance_23 (partes) | 6 | cai | |
| cortina | Instance_200 | 6 | cortina | target 12000, `parede: 'ymax'` |
| livros, letreiro, relógio, planta, notebook | ... | 6 | surge | `alvos` por material |

Regras práticas:
- Tudo o que fica preso a uma parede (batente, janela, cortina, interruptor) leva
  `extra={'parede': '<lado>'}`, para sumir junto com a parede e não projetar sombra solta.
- Peças que entram em momentos diferentes precisam ser nós diferentes. Quando vêm juntas
  num componente só (a cama do Solar: cabeceira, lençol, edredom, travesseiros e almofadas
  num nó), separe por material **e** por parte conexa, com uma função `partes`.
- Peças orgânicas vão em `SUAVES`, que dá sombreamento suave. O resto usa `flatShading`, que
  é imune às faces invertidas do SketchUp.

## 4. Conversor (`experiencia-3d/ferramentas/converter.py`)

```bash
python -I ferramentas/converter.py <projeto> modelo/<projeto>.dae modelo/<projeto>-raw.glb
node ferramentas/sem-normais.mjs modelo/<projeto>-raw.glb modelo/<projeto>-leve.glb
npx gltf-transform meshopt modelo/<projeto>-leve.glb public/modelos/<projeto>.glb
# (npm run modelo:solar, npm run modelo:505, npm run modelo:dormitorio)
```

O conversor é genérico; o que é de cada projeto fica em `ferramentas/projetos/<projeto>.py`
(`CX`, `CY`, `Z0`, `role()`, `PIECES`, `SUAVES` e ganchos opcionais: `faces_de_fora`,
`pos_peca`, `AGRUPA_VERTICES`, `SKIP`). O `__init__.py` documenta todas as opções de `add()`.

### Partes genéricas (servem para qualquer projeto)

- **`to_world`**: SketchUp em cm com Z para cima vira glTF em metros com Y para cima:
  `X=(x-CX)/100`, `Y=z/100`, `Z=-(y-CY)/100`. `CX` e `CY` são o centro do ambiente em cm,
  e o .dae está em polegadas (`CM = 2.54`).
- **Leitura dos nós:**
  - `geo` lê os triângulos de cada geometria;
  - `collect` desce por `node` e `instance_node` acumulando a matriz e guardando o caminho;
  - `tris_of(nome, skip)` devolve `(caminho, material, triângulos)` de um nó.
  - Use `skip=('parafuso',)` e similares para descartar detalhes invisíveis.
- **`build_mesh`**: aplica `merge_vertices(4 casas)`, tira faces degeneradas, aplica
  `unique_faces()` (o SketchUp exporta frente e verso sobrepostos, e as normais se anulam) e
  simplifica proporcionalmente com `fast_simplification` se passar do alvo. Nas peças
  suaves, roda `fix_winding` e depois `smooth_shade(50°)`.
- **`faces_de_fora`**: quando há duas faces coincidentes com materiais diferentes (madeira
  por fora, branco por dentro), fica só a que aponta para fora do centro da caixa. Aplicado
  à marcenaria.
- **`partes`**: separa por parte conexa (`mesh.split`) e decide `(peça, papel)` pela
  posição ou pelo material. `None` descarta a parte, por exemplo uma cópia duplicada.
- **`alvos`**: limite de triângulos por papel de material, para simplificar a planta sem
  deformar as folhas ou o notebook sem estragar o teclado. Com `alvos` e sem `target`, só
  os papéis listados são simplificados: é o jeito certo para peças com uma parte pesada e
  o resto fino (porta com fechadura de 16 mil triângulos: `alvos={'inox': 700}`).
- **`caminho`**: só os subnós cujo caminho passa no teste. Serve para dividir um nó em duas
  peças com regras diferentes (o rack do 505: corpo sem simplificar, ripado simplificado).
- **`tri`**: máscara por triângulo (centro em cm, normal, material). As paredes do 505 vêm
  do arquivo e são divididas por posição em faces externas e internas.
- **Solda a 1 mm antes de simplificar** (no conversor, automática): o SketchUp deixa
  costuras de décimos de milímetro entre as partes de um objeto, e a simplificação trava
  nelas. No 505 a privada parava em 26 mil triângulos (pedidos 2500); soldada, chega ao
  limite mantendo a forma.
- **`AGRUPA_VERTICES`** (no projeto) e **`agrupa`** (na peça): quando a simplificação
  ainda trava (palha, folhas: milhares de partes soltas), os vértices se juntam numa
  grade. Isso amassa a forma (privada derretida, espelho em cacos, puxadores amassados):
  use só em palha e plantas. No 505, `AGRUPA_PECAS` diz quais peças; nas demais,
  `agrupa=False`.
- **`FOLHAGEM`** (no projeto, `agrupa='folhas'` na peça): plantas simplificadas folha a
  folha (`ferramentas/folhagem.py`). Cada parte solta é uma folha ou um galho: a que
  ficaria com 4 triângulos ou menos vira um losango com a área dela; as maiores são
  simplificadas sozinhas (e, se a simplificação por arestas travar na borda, juntadas em
  grade dentro da própria folha); se passar do alvo, saem folhas sorteadas e as que ficam
  crescem até 1,4× em volta do centro. Use `alvos` no papel da folha (o alvo vale inteiro).
  Só as folhas passam pela folhagem (`folhas={FOLHA}` na peça; por padrão, os papéis de
  `alvos`, ou todos se não houver alvos): vaso, terra e caule seguem a simplificação
  normal, e podem ter alvo próprio (o vaso de palha da palmeira do 505 virava lascas).
  Espinhos de cacto e outras estrelinhas de poucos milímetros saem (papel `None`):
  reduzidos, viram confete solto em volta da planta. Confira cada planta numa vista
  rápida antes e depois (o "bonsai" do quarto do 505 era um cacto cujo corpo ficou com 168
  triângulos e virou folhas pontudas).
  Para testar sem converter tudo: `SO=planta_banho DUMP_FOLHAS=pasta` grava as folhas cruas
  em `.npz`, e `python -I ferramentas/folhagem.py planta.npz alvo saida.npz` reduz só elas.
- **Materiais auxiliares do SketchUp**: cor pura com alfa baixo (`__auto_`, vermelho a 20%
  no forno do 505) não aparecem no Lumion; descarte com papel `None` em `GERAL`. Vidros de
  objetos comprados com alfa baixo viram `vidro`.
- **`tira_cobertas`** (no conversor, automática): em cada peça, sai a face escondida atrás
  de outra do mesmo lado a menos de 6 mm (tinta debaixo do zellige, fundo atrás do vidro
  do espelho). No celular elas brigavam com a da frente e viravam listras e cacos. No
  mesmo plano, o espelho ganha de tudo e a tinta (`PINTURAS`) perde para tudo;
  transparentes (`TRANSPARENTES`) nunca escondem nada.
- **`SO=peca1,peca2`** (variável de ambiente): converte só essas peças, para testar limites
  em segundos. `LISTA=300` imprime a contagem de todas as peças.
- **`pos_peca(pc, prims)`** (no projeto): mexe nas malhas prontas de uma peça. No Solar,
  acha o mostrador do relógio; no 505, separa o disco da porta da lavadora (desenhado só pela
  textura, no mesmo plano da frente) num papel próprio, `vidro_escuro`.
- **`mapa={material: None}`** descarta um material (a costura da sacola do cabideiro, 30 mil
  triângulos).
- **Extras do nó** (`cat`, `anim`, `parede`, `eixo`, `suave`, `mostrador`) vão para o
  `extras` do glTF e chegam no `userData` do three.
- **GLB escrito à mão** (JSON + BIN): um material por papel, com `name` = papel, sem UV. As
  cores e texturas são aplicadas na web.

### Partes do projeto (trocar a cada projeto)

- `CX`, `CY`: o centro do ambiente.
- **`role(material_sketchup, peça)`**: dá a cada material o seu papel. Exemplos do Solar:
  - `Cinza` → `laca`; `laca_branca*` → `madeira`; `Linha-Nativa*` → `piso`;
  - batentes `M00_Soft_Cloud` → `terracota`; metais → `metal`, `cromo`;
  - livros: `material_57` → `paginas`, o resto → `livro:<material>` (uma cor por capa);
  - planta: `planta:<material>`;
  - notebook: tabela por material (`aluminio`, `tecla`, `monitor`, `papel`, `cortica`);
  - relógio: `cromo`, `vermelho` (ponteiro dos segundos), `preto`, `vidro`, `mostrador`,
    `esmalte`;
  - pendente: `globo`, `bronze`, `preto`, e `Color_E03` → `None`, porque era uma esfera
    duplicada.
  - `None` descarta o material: arestas (`edge_color`), duplicatas.
- **`PIECES`**: as chamadas `add(nó, id, fase, animação, target, skip, mat_filter, extra,
  partes, alvos, caminho, tri, agrupa)`. No 505, `peca()` envolve o `add` e aceita
  `branco`, `bordo`, `metal`, `padrao` e `mapa` (material → papel) por peça.
- Objetos comprados (plantas, frutas, esculturas) costumam ter textura e nenhuma cor: dê
  uma cor tirada do render com o papel `cor:#rrggbb`.
- `SUAVES` e as regras especiais, como `cama_partes` e o `mostrador` do relógio.

### Quanto simplificar

| Peça | Alvo | Por quê |
|---|---|---|
| marcenaria, bancada, piso | sem alvo | geometria simples, já leve |
| gaveteiro | **sem simplificar** | a simplificação apagou as frentes finas das gavetas ("está faltando uma porta") |
| cama, lençol, edredom, almofadas | **sem simplificar** | com simplificação, o lençol atravessava o edredom e os travesseiros se cruzavam |
| pendente | sem simplificar | globo e soquete ficavam com formato estranho de perto |
| cadeira | 7000 | |
| cortina | 12000 | |
| relógio | 14000 | |
| planta | 5000, folhas 4500 | |
| notebook | `alvos={'papel': 400}` | o resto sem simplificar, para o teclado ficar inteiro |
| maçanetas | 900 | |
| 505: portas | `alvos={'inox': 700}` | com limite na peça toda, a folha bordô perdia triângulos |
| 505: rack | corpo sem limite e `agrupa=False`; ripado 5000 | os painéis finos do corpo sumiam |
| 505: pendente de palha | 9000 | 1,5 milhão de triângulos no original |
| 505: cabideiro | `alvos` na sacola, no jeans e no trilho; costura descartada | a sacola virava um triângulo |
| 505: privada | 10000, sem junção em grade | "muito simplificada": 2500 e grade a deixavam derretida |
| 505: espelhos | vidro sem simplificar (`alvos={'espelho': 4000}`) | o vidro em chapa de 1 cm virava cacos |
| 505: acessórios do banho | `alvos` nos suportes dourados, porta-papel, toalha | porta-papel virava um bloco |
| 505: gavetas do quarto | `alvos={'dourado': 12000, 'bordo': 6000}` | os puxadores concha amassavam |
| 505: roupas | 10000 | 4400 com grade virava lascas |
| Dorm.: colcha | 18000, mais as abas nas frestas | os painéis soltos deixavam o lençol aparecer (`saias()`) |
| Dorm.: carrinhos | três peças por posição, 5000 a 7000 cada, sem grade | a grade quebrava rodas e carroceria |
| Dorm.: escavadeira | 7000 pedidos (sai com 13 mil), sombreamento plano | milhares de partes pequenas travam a simplificação; o plano corta os vértices pela metade |
| Dorm.: porta-bolas | `alvos={'pinus': 4000}` | a madeira com 240 triângulos virava estrela |

**Iterar só algumas peças.** `SO=cama,bolas python -I ferramentas/converter.py ...`
converte só essas (30 a 40 s em vez de 6 min no Dormitório) e
`node ferramentas/troca-pecas.mjs modelo/<p>-raw.glb parcial.glb modelo/<p>-raw.glb` as põe
no `.glb` completo (`TIRA=a,b` tira peças que deixaram de existir). No fim da rodada,
converta tudo de novo, para o arquivo refletir o projeto exatamente.

Meta: no Solar, cerca de 130 mil triângulos e menos de 1 MB depois do meshopt (0,59 MB).
No 505, com o que se vê de perto mais detalhado, 302 mil e 1,81 MB. Confira a tabela que o conversor imprime no fim (as 15 maiores peças e o total).

### Compressão

- `gltf-transform meshopt` quantiza as posições e põe a escala no nó. Na web, o `emMetros()`
  devolve a geometria para metros em Float32, porque o shader e as texturas trabalham em
  metros.
- **Não use `gltf-transform optimize`**: ele deduplica materiais iguais (todos brancos) e os
  nomes de papel se perdem.
- **As normais não vão no arquivo** (`ferramentas/sem-normais.mjs`): as peças retas usam
  sombreamento plano e as suaves já têm os vértices das quinas separados (`smooth_shade`),
  então `computeVertexNormals` no navegador dá a mesma imagem. 23 a 25% a menos.
- **Não simplifique o `.glb` inteiro** com `gltf-transform simplify`, nem com limite de erro
  pequeno: 0,0005 do raio já apagava metade do disco aceso dos spots do teto do 505. Se um
  objeto pesar demais, use `alvos` no conversor, peça por peça.

### Conferência depois de converter

- Abra com `?debug&aberto=<projeto>`, chame `__<projeto>.tudo(true)` e fotografe de
  vários ângulos (`scripts/foto.cjs`). Para objetos de perto, ponha a câmera **dentro** do
  ambiente do objeto (`pose(pos, alvo, fov)`): câmera calculada só pela caixa do objeto cai
  dentro das paredes.
- Procure:
  - peças faltando (frentes finas);
  - faces brancas onde deveria ser madeira (faces duplicadas: `faces_de_fora`);
  - esferas e cascas duplicadas;
  - tecidos se atravessando;
  - objetos pretos, quando um papel caiu na regra errada;
  - detalhes que eram só textura no SketchUp (porta de lavadora, mostrador, arte de quadro):
    resolver no `pos_peca`, em código ou com recorte do render;
  - triângulos brancos sobre pintura colorida: simplificação na peça (ver `alvos`) ou
    faces no mesmo plano (ver `camadas` em `cena-e-animacao.md`).
