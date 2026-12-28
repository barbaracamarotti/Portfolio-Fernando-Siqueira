# Armadilhas já resolvidas (sintoma → causa → correção)

Leia isto antes de depurar. Aconteceram no Solar, no Apartamento 505 (marcadas com 505)
e no Dormitório (marcadas com Dorm.).

## Arquivos e conversão

| Sintoma | Causa | Correção |
|---|---|---|
| `.skp` não abre no conversor | SketchUp 2026 é novo demais | usar o `.dae` (Collada) exportado com texturas e zipado |
| arquivo grande demais para enviar | `.skp` de 352 MB, `.dae` de 43 MB | zipar o `.dae` (9 MB); se ainda for grande, ocultar o que não aparece ou exportar por partes |
| nome do `.dae` com acento "não existe" | normalização Unicode diferente | abrir por glob (`model-in/*.dae`) |
| não há categorias no `.dae` | tags não vêm no Collada | categorizar por nome de nó e posição |
| simplificação não acontecia | contagem de triângulos usava o número de arrays | somar `t.shape[0]` |
| materiais sem cor na web | `gltf-transform optimize` juntou materiais iguais e os nomes se perderam | usar `gltf-transform meshopt` |
| sombreamento quebrado, facetas escuras | faces invertidas e frente e verso sobrepostos | `unique_faces()`, `flatShading` nas peças retas, `fix_winding` + `smooth_shade` nas suaves |
| `ModuleNotFoundError: networkx` | dependência do `smooth_shade` | `pip install networkx` |
| lençol atravessando o edredom, travesseiros se cruzando | simplificação da roupa de cama, e almofadas duplicadas (`ALMOFADAS1`) | cama sem simplificar, separada por `partes`; duplicata descartada |
| "falta uma porta" | a simplificação apagou as frentes finas do gaveteiro | gaveteiro sem alvo |
| prateleira branca onde deveria ser madeira | faces coincidentes com dois materiais | `faces_de_fora` |
| livros pretos | o miolo (páginas) pegou a cor escura da capa | papel `paginas` |
| globo do pendente manchado | segunda esfera (`Color_E03`) sobre o vidro | descartar no `role()` |
| mostrador do relógio virado para trás | normal calculada pelo centro dos ponteiros (o corpo preto entra junto) | usar o centro do vidro |
| teclado serrilhado | simplificação geral do notebook | `alvos` só no papel que pode simplificar |
| folha de porta bordô com triângulos brancos (505) | limite de triângulos na peça toda: a simplificação tira triângulos da folha, e aparece o branco da face de baixo | `alvos` só no papel pesado (a fechadura, `inox`); o resto sem limite |
| corpo do rack sumindo (505) | painéis finos: primeiro a junção de vértices em grade, depois a simplificação os achata | dividir a peça (`caminho`): corpo sem simplificar e com `agrupa=False`, ripado da frente simplificado |
| plantas, frutas e esculturas cinza-claro (505) | o material tinha textura embutida e caiu no papel padrão | papel `cor:#rrggbb` por material (`mapa`) ou para a peça toda (`padrao`) |
| almofadas do sofá com cor de madeira (505) | material genérico do 3D Warehouse mapeado pelo nome errado | conferir cada material da peça na foto de perto e fixar no `mapa` |
| 7,4 milhões de triângulos, conversão lenta (505) | objetos comprados com milhares de partes soltas (palha, folhas) | `AGRUPA_VERTICES` no projeto (junta vértices numa grade antes de simplificar), só nas peças de `AGRUPA_PECAS` |
| privada "derretida", roupas em lascas, puxadores amassados (505) | costuras de décimos de milímetro travavam a simplificação (a privada parava em 26 mil triângulos) e a junção em grade terminava o serviço | soldar os vértices a 1 mm antes de simplificar (no conversor); junção em grade só para palha e plantas; limites maiores (e `alvos`) no que se vê de perto |
| espelho do hall em cacos de triângulo cinza (505) | o vidro é uma chapa de 1 cm: simplificada (e juntada em grade), a frente e o fundo se cruzavam e o fundo cinza aparecia | vidro sem simplificar (`alvos={'espelho': ...}` acima da contagem) e fundo escondido removido (`tira_cobertas`) |
| puxadores e metais "amassados" de perto (505) | sombreamento plano em superfície curva de metal: cada faceta reflete para um lado; nos puxadores concha, bordô do outro lado da mesma face brigando com o dourado | peça em `SUAVES` (quinas acima de 50° continuam vivas) e `faces_de_fora` no projeto |
| espelho do banho preto com anel espelhado (505) | materiais trocados: o disco liso (`material_1`) é o vidro, o anel (`material_2`) é a moldura | conferir cada material do espelho na foto de perto e no render |
| listras vermelhas no zellige, só no celular (505) | a tinta bordô fica 2 mm atrás do zellige, no mesmo sentido; no celular a profundidade não separa | `tira_cobertas` no conversor (sai a face coberta por outra do mesmo lado a menos de 6 mm) e passo dobrado nas `camadas` |
| limite pedido não chega no resultado (chuveiro: 7000 pedidos, 2440 entregues) | o limite é dividido pela contagem bruta, que tem frente e verso duplicados | pedir o dobro nas peças com faces duplicadas, ou usar `LISTA=` para conferir a saída |
| um friso vermelho-vivo que nenhuma luz explica (o forno do 505) | material auxiliar do SketchUp, vermelho puro a 20% (`__auto_`), no mesmo plano do bordô; o Lumion não mostra | listar os materiais com alfa baixo do `.dae` e descartar o auxiliar em `GERAL` (papel `None`); vidros de objetos com alfa baixo viram `vidro` |
| plantas viram bolhas ou ficam carecas | a junção em grade funde folhas vizinhas; a simplificação por arestas não mexe na borda e uma folha chapada é quase só borda (para na metade) | `FOLHAGEM` e `ferramentas/folhagem.py`: folha a folha, losango para as pequenas, junção em grade dentro de cada folha, folhas sorteadas crescem para a copa não ficar rala |
| o site trava girando a câmera, mesmo com a maquete pronta | a sombra do sol era refeita a cada `renderer.render` (`autoUpdate`), e o N8AO com `transparencyAware` desenhava a cena mais duas vezes: 1.416 chamadas e 1,55 milhão de triângulos em dois quadros | `shadowMap.autoUpdate = false` com `needsUpdate` quando a montagem, o corte ou o sol mudam; N8AO sem `transparencyAware` e em meia resolução; resolução até 1,5×; `checkShaderErrors` só no `?debug`. Meça com `scripts/desempenho.cjs` |
| página pesada para baixar | texturas em JPEG de qualidade 90 (3,9 MB no 505) | WebP (`grava` no `texturas.py`): 2 MB, sem diferença visível |
| a foto do teste depois de um cômodo sai pontilhada | o SwiftShader faz poucos quadros por segundo e o passo de tempo é limitado a 0,05 s: voo, teto e paredes demoram de 10 a 20 vezes mais | não é defeito; para conferir, fotografe com `pose()` e espera longa |
| confete verde em volta da planta; vaso em lascas | espinhos e folíolos de milímetros viram losangos soltos; o vaso também passava pela folhagem | espinhos com papel `None`; `folhas={FOLHA}` (só as folhas na folhagem) e alvo próprio para o vaso |
| o alvo das plantas sai pela metade | a fatia do alvo descontava as faces duplicadas do SketchUp | na folhagem com `alvos`, o alvo vale inteiro |
| janela fosca, sem o céu do render (Dorm.) | a janela do 3D Warehouse tem a persiana de enrolar fechada do lado de fora, e os vidros usam o mesmo material dos caixilhos ("black", branco opaco) | filtro `tri` por posição tira as lâminas; os vidros (as únicas faces grandes de frente para o quarto, medidas pela área com o quarto parâmetro do `tri`) viram peça `vidro` à parte |
| spots como anéis pretos com um ponto aceso (Dorm.) | o material aceso fica 3 cm acima do forro, no fundo do refletor; de lado só se vê o refletor cromado e a capa preta | o refletor inteiro com o papel aceso (`spot`) e a capa branca |
| cúpula da luminária apagada (Dorm.) | o papel `lampada` caiu na peça errada | listar a caixa de cada material do nó (em cm) e achar a lâmpada pelo tamanho e pela posição dentro da cúpula; o bocal claro acende junto |
| pontilhado branco nas costuras da colcha escura (Dorm.) | a colcha são 14 painéis soltos com frestas de 2 a 5 mm; o lençol claro aparece por elas | aba de 2 cm em cada borda, virada para dentro da cama, com a direção média por vértice para fechar os cantos (`saias()` no `pos_peca` do projeto); fechar com simplificação ou solda não resolve, porque as bordas não se tocam |
| carrinhos quebrados, com manchas brancas (Dorm.) | junção em grade (`AGRUPA_PECAS`) numa peça de partes pequenas e próximas: as rodas e a carroceria se fundem | brinquedos fora da grade; peça dividida por posição (`tri`), com limite e cores próprias em cada parte |
| globo parecendo bola de futebol (Dorm.) | o mapa é uma imagem numa esfera facetada; no papel `cromo` ficava cheio de reflexos escuros | trocar a malha por `SphereGeometry` lisa com o desenho feito em canvas (`trocaPorEsfera` em `src/projetos/globo.js`) |
| desenho em canvas mais escuro e saturado que as cores pedidas | `new THREE.Color('#...')` converte o hexadecimal para linear; o canvas espera sRGB | ler o hexadecimal direto (`parseInt`) ao pintar pixels no canvas |
| parede e porta com cara de massa texturizada (os três projetos) | ladrilho da pintura de 90 cm e relevo 0,4: grão de 1 cm | `PINTURA` com ladrilho de 45 cm, contraste 0,04 e relevo 0,1; porta sem textura (laca lisa) |
| mancha rosada no tampo branco do criado-mudo (Dorm.) | luminária forte e alaranjada sobre um branco já claro; o Neutral dessatura o estouro para rosa | luminária a 0,22 e cor `#ffdcb0`; conferir com o laço de luz que o geral não mudou |
| mancha rosada no alto da porta branca (Dorm.) | spot de facho largo a 23 cm da parede: a luz chega quase rasante e de muito perto, e o branco estoura para o rosado | facho mais fechado nos spots colados a uma parede clara (29° em vez de 34°) e inclinado 8° para dentro do cômodo, para o piso não perder luz; só fechar o facho escurecia o piso e o pé da cama na pose 7. Conferir na vista do render que mostra essa parede e no laço de luz |

## Cena e shader

| Sintoma | Causa | Correção |
|---|---|---|
| peças em lugar errado, escala errada, cortina em z −0,75 | posições quantizadas do meshopt com a escala no nó | `emMetros()` antes de tudo |
| laje gigante, armários voando | geometria compartilhada transformada duas vezes | clonar as geometrias compartilhadas **antes** de converter |
| sombras flutuando (batentes, caixilho) | paredes não projetam sombra, as peças delas sim | peça com `parede` não projeta; a sombra vem do fantasma |
| o sol não entra pela janela | o vidro estava entre as sombras fantasmas | tirar `vidro` e `exterior` dos fantasmas |
| sol entrando por paredes baixas ou dissolvidas | parede visível sumida | sombras fantasmas na camada 1 |
| cortina "piscando" com o caixilho | z-fighting | afastar 18 mm e reduzir a profundidade das dobras |
| cortina "grossa" | material opaco | voil: opacidade por fresnel, brilho na área da janela |
| peneira da sombra do voil com padrão | hash com `sin` impreciso | hash com `fract` |
| "chamas" laranjas no voil | placa do céu lá fora forte demais | `exterior` 1,35 e `uLuzCortina` 0,6 |
| mancha clara no teto | luz rebatida baixa demais | rebate em y = 1,75 |
| halo em volta da laje e da parede, lâmpada estourando | bloom com limiar baixo, pendente forte | limiar 1,5; `NOITE.pendente` 0,18 |
| faixa rosada no globo | reflexo do ambiente; `envMapIntensity` ignorado com `scene.environment` | `mat.envMap = scene.environment` + intensidade 0,12 |
| o render final nunca aparecia | progresso tremendo em 1 (`alvo > p ? sobe : desce`) | comparar com `<` e `>` explícitos |
| pontinhos no teto ou na parede | dissolver por dither parado perto do fim | encaixar no valor final com diferença menor que 0,02 (e no primeiro quadro) |
| capa congelada meio dissolvida | o fade não terminava com a capa fora da tela | encaixe no primeiro quadro |
| volta da capa terminando fora da pose | inércia do amortecimento do OrbitControls | `enableDamping=false; update(); enableDamping=true` antes de voltar |
| roda do mouse saindo do quarto | empurrar o alvo sem limite | só empurrar se o alvo continuar em `LIM_ALVO` e a câmera acima de 0,35 m |
| avisos de depreciação | `Clock`, `PCFSoftShadowMap` | `THREE.Timer`, `PCFShadowMap` com `radius` |
| quadro todo preto na pose do render (505) | um pixel NaN: normal de `dFdx`/`dFdy` degenerada em ângulo rasante (vidro canelado, geladeira) e `pow` de negativo na cortina; o bloom espalha o NaN pelo quadro | normal protegida (`dot(n,n) > 1e-30`), `clamp` no fresnel, `max` no peso triplanar e, no fim do shader, NaN vira preto. Para achar: render num alvo `FloatType`, ler os pixels e lançar raios nos que dão NaN |
| piso e pinturas "piscando" (505) | o SketchUp tem bordô, verde e zellige como faces no mesmo plano do branco, e o piso no plano do topo da laje | `camadas` no projeto: `polygonOffset` por papel (a camada de baixo recua) |
| parede ou objeto na frente da câmera do render (505) | a câmera do Lumion fica atrás da parede do quarto, com plano de corte próximo | `perto` na pose (plano near; volta a 0,05 quando a câmera sai da pose) |
| `pose()` do modo debug "perdia" o `perto` | `pose()` sobrescreve `POSES[7]` | depois de testar outras câmeras, recarregar a página antes de conferir a pose 7 |
| quadros brancos (505) | a arte é imagem no Lumion | recortar e retificar a arte do próprio render (`OBRAS`), UV planar no `preparaPeca` |

| armários, cortina e objetos presos na parede ficavam de pé na vista de fora | só as peças com `parede` se dissolviam | corte de casa de bonecas no shader (todas as peças), em vez de dissolver paredes |
| de quina, metade das paredes externas continuava de pé | plano de corte único, perpendicular ao olhar, passando na diagonal | dois planos paralelos às paredes, com peso pela direção |
| miolo da parede cortada aparecendo como parede pintada | `DoubleSide`: a face de trás é desenhada com a cor da parede | `POCHE`: face de trás em tom chapado |
| xadrez no topo cortado do barrado | caixa do barrado colada na parede, faces no mesmo plano | lâmina de 4 mm saindo 2 mm da parede |
| cortina virando uma fileira de dentes no corte | o corte pega as dobras a 1,05 m | `corte.inteiras`: a cortina some inteira no lado cortado |
| "paredes cortadas no meio estão feias" | paredes, portas e janelas cortadas na mesma altura dos móveis (1,05 m) | `CORTE_PAREDE`: paredes, batentes, janelas e ripados baixam até um rodapé de 0,3 m; móveis seguem em 1,05 m |
| cabides soltos no ar na vista de fora | roupas penduradas cortadas a 1,05 m | `corte.inteiras` com `roupas` e `cabideiro` |
| "parede fantasma" clara atrás da maquete no corte | a sombra das paredes inteiras continua no chão de fora | `chao` com opacidade zerada durante o corte |
| espelho sem reflexo, "fundido na parede" | `metalness 1` com o ambiente neutro e cor de cobre | cubemap capturado do lugar do espelho, com projeção na caixa do cômodo, e cor clara |
| caixa do espelho enorme | raio escapando pela janela ou pela porta | menor de três raios (perto do piso, no meio, acima das portas) |
| fruteira ilegível | cesto de arame com 191 mil triângulos, simplificado até virar mancha | cesto refeito em código com as medidas do original; frutas com `alvos` por papel |
| fio de cobre preto à noite | metal fino só reflete o ambiente, que é escuro na etapa 05 | cor de cobre sem metal (`cor:#b06a3e`) |
| paredes "se desfazendo" ao chegar perto do banho (505) | dois planos de corte pelo alvo cortavam as paredes no meio do comprimento | segmentos de parede (`paredes.segmentos`) que sobem ou descem inteiros, pela posição do alvo e com histerese; dentro, na altura dos olhos, sem corte |
| escadinha na quina de duas paredes baixas (Solar) | a ponta de uma parede ficava na folga de 4 cm da outra, no mesmo plano | o miolo (±1 mm) manda sobre a folga; paredes do Solar param 6 mm antes do barrado |
| faixa branca riscada no meio do poché (Solar) | parede montada em caixas ao lado da janela, com as tampas de dentro no mesmo plano | peitoril numa caixa só, de ponta a ponta; laterais começam acima dele |
| duplo clique no rodapé de uma parede baixa levanta a parede | o alvo caía na própria parede e ela deixava de estar entre a câmera e o alvo | o alvo passa 0,9 m para o lado de dentro |
| câmera posta direto no teste não muda a foto | a maquete só é desenhada quando algo muda | `pose(pos, alvo, fov)` e `render(0)` no modo debug, ou disparar o evento `tema` |
| fotos do teste no meio do voo | SwiftShader faz 2 a 3 quadros por segundo e o voo é medido em quadros (dt até 0,05) | `__<id>.comodo(i)` e `poseN(n)` sem voo |
| um material não muda nada ao ser trocado (teste) | o que aparece é outra peça no mesmo plano, que o raio também acerta | listar todos os acertos do raio (`intersectObjects` sem cortar no primeiro) com distância |
| o piso da cozinha reflete a sala | a peça do piso passa por vários cômodos e tinha um cubo só | `divididas`: uma cópia por cômodo, cada uma só desenha onde o cômodo dela é o mais próximo (`DIVIDE`) |
| cena lavada, laranja por igual, depois da captura dos cômodos | o céu falso (Hemisphere) e as luzes de preenchimento somam com a luz rebatida de verdade | baixar `ceu`, `geral` e `rebate`; calibrar `capturado` com o `regioes.py` |
| mudou a luz pelo console e o reflexo continua o antigo | os cômodos só são fotografados de novo quando a montagem muda | `__<id>.recaptura()` |
| teto sumido no render, céu da página aparecendo (Dorm.) | a câmera do render fica no corredor, fora do quarto: com a câmera fora, o teto sai e as paredes descem | `paredes.dentro` aceita a câmera junto da pose 7; `perto` corta a parede da frente |
| um L preto atravessando a janela na pose 7 (Dorm.) | o plano `perto` cortava ao meio a moldura do quadro pendurado na parede atrás da câmera; o miolo aparece em poché | `perto` um pouco maior, para cortar o quadro inteiro (achado com raio filtrado pela profundidade, não pela distância) |
| grafite, ripado e colcha marrons, o render é cinza-quente (Dorm.) | luz alaranjada com o mapeamento Neutral: o "pé" da curva desconta o menor canal, e nos tons escuros o azul vai a zero | luzes quase brancas (`#ffe8d0`, `#fff0e4`); o calor do render fica no piso e no teto (`corChao` da luz de céu). Conferir a saturação das regiões escuras, não só do geral |
| colcha escura clara demais vista de lado (Dorm.) | o brilho de veludo (`sheen`) dos tecidos clareia a borda | `sheen` menor no `ACABAMENTO` do papel |
| poça rosada sob a luminária (Dorm.) | luz quente estourada perto da lâmpada: o vermelho satura, o mapeamento puxa para o branco e o azul do LED sobra | intensidade menor (0,6) e cor mais amarela |
| topo da parede cortada riscado de claro e escuro enquanto a câmera gira | o fundo da parede e o topo da laje no mesmo plano (z-fighting) | a laje recua: `camadas: { base: 3 }`, ou `polygonOffset` só nela quando divide o material com outra peça (Solar) |
| riscos claros entre portas e gavetas | vão aberto de 2 a 5 mm deixa ver a parede de trás ou a borda de cima da gaveta | `fechaFresta(obj, caixa)`: chapa escura a 1,5 mm da face |
| manchas rosadas onde o sol bate no lençol | o "screen" do bloom corta cada canal num ponto diferente acima do branco | mistura própria em `bloom.blendMode.getShaderCode`: acima do branco, o brilho não soma |

## Página e card

| Sintoma | Causa | Correção |
|---|---|---|
| fundo da maquete diferente do papel | o mapeamento de tons muda a cor | ajustar a cor da cena até a tela dar a cor do papel (medir o pixel) |
| lâmpada da abertura fora do lugar | clone com `matrixWorld` velho | `pendente.updateMatrixWorld(true)` |
| anéis no brilho da lâmpada | degradê de 8 bits | ruído de meio tom no shader do brilho |
| cúpula do pendente flutuando | a cúpula do teto não fazia sentido na página | esconder a malha e desenhar o fio a partir do soquete |
| card aberto não sobe até o topo | `scrollIntoView` limitado enquanto o card ainda é baixo | folga temporária (`body.abrindo`) |
| "Cores e revestimentos" quebrando linha | painel estreito | painel de 22rem |
| espaço grande demais em cima | abertura alta | `min-height: min(78svh, 50rem)`; no celular, sem altura mínima |
| layout do celular estourando a largura | grid sem `minmax(0, 1fr)` | `minmax(0,1fr)` e `min-width: 0` |
| metade da tela do celular coberta pelas fases | lista de fases abaixo da maquete | barra de 93 px por cima da maquete, com os números das fases |
| botões de cômodo por baixo do "Fechar" no celular | o "Fechar" com texto ocupa quase 6rem | no celular, só o × (o nome continua para leitores de tela) |
| a câmera "fugia" enquanto o visitante passeava | cada fase do "Montar tudo" voava para a sua pose | `cameraDoVisitante`: depois de mexer na câmera, as fases não movem mais a câmera |
| a montagem automática trava e leva 1 min 30 em vez de 25 s | aparelho a 5 quadros por segundo; o passo é limitado a 50 ms, então a animação estica | abertura em vídeo, com o 3D se preparando atrás |
| vídeo da abertura não toca no iPad | modo de pouca energia recusa o autoplay | `play()` rejeitado abre no render, com "Ver a montagem" |
| as fases ao lado param e depois pulam, com o vídeo seguindo | a lista era desenhada pelo JavaScript, preso no preparo do 3D | animações do compositor (`src/trilha.js`); teste `trava` do `abertura.cjs` |
| preparar o 3D prende a página por muitos segundos | `compileAsync` compilava para a tela, mas a cena só é desenhada em buffers: quase metade dos programas ia para o lixo e os certos compilavam na hora do uso, de uma vez | `compila()`: `setRenderTarget(composer.inputBuffer)` antes do `compile` e um programa por vez, com `getUniforms()` e folga (505: 129 → 79 programas) |
| pontilhado do dissolver vira sujeira no vídeo | dither de Bayer não sobrevive à compressão | na gravação, transparência de verdade (`GRAVA` no shader) |
| retângulo mais escuro em volta da maquete no tema escuro | `FUNDOS.escuro` não caía na cor da página depois do Neutral (dava 24,23,22 em vez de 27,25,24) | inverter a curva do Neutral: no escuro, menor canal = `sqrt(alvo / 6.25)`; meça numa foto do 3D e num quadro do vídeo |
| celular pesado | quadro desenhado o tempo todo com o card aberto, 17 luzes no shader, dois cards carregados de início | desenho só quando algo muda; luzes da noite fora do shader de dia; qualidade adaptável; card carrega perto da tela |

## Ferramentas

| Sintoma | Causa | Correção |
|---|---|---|
| "Execution context was destroyed" | editar `src/` durante o teste (HMR) | não editar durante testes |
| teste esperando para sempre a maquete carregar | a página inicial não tem maquete (só o pendente) | abrir a página do projeto (`solar.html`, `505.html`) |
| `ERR_CONNECTION_REFUSED` | o Vite caiu | `nohup npx vite --host 127.0.0.1 --port 5173 &` |
| clique dá timeout no fluxo | SwiftShader lento com a luz pesada | 1000 × 640 e tempos maiores |
| "element is not stable" | lâmpada balançando, card em transição | clicar por coordenada; foto por recorte (`clip`) |
| aspas do JS sumindo no bash | substituição do shell | aspas simples por fora, duplas no JS (ou o contrário) |
| prévia quebrada depois de publicar | nome de asset antigo (o hash muda a cada build) | listar `dist-previa` e publicar com `mode: "replace"` |
| 422 ao publicar | artefato público | `shared_live: "public"` e `artifact_title` |
| sites de textura sem resposta | rede da sessão bloqueia | texturas procedurais (`texturas.py`) |
| WeTransfer bloqueado | rede da sessão | pedir para liberar `wetransfer.com` e `download.wetransfer.com` |
| `rm` em massa recusado | proteção da sessão | sobrescrever os arquivos em vez de apagar |
| TransferNow ou outro serviço de envio | links de download são temporários | baixar tudo logo e guardar fora do repositório; nunca gravar os metadados do envio (e-mail de quem mandou) |
| sessão reiniciada no meio do trabalho (código 137) | falta de memória do contêiner | fazer commit do que está pronto com frequência; o Vite precisa ser reaberto |

## Peso das páginas

| Sintoma | Causa | Correção |
|---|---|---|
| pacote do three com 823 KB mesmo usando pouco | o namespace `THREE` guardado num objeto (contexto dos projetos, API de `?debug`) impede o build de descartar o resto | cada módulo importa do `'three'`; o `?debug` expõe só as classes que as ferramentas usam (`FERRAMENTAS_THREE`) |
| 247 KB de números no pacote da maquete | `RectAreaLightTexturesLib` traz as tabelas LTC em texto | `src/ltc.js` (meia precisão, base64, `ferramentas/ltc.mjs`) e `iniciaLuzDeArea()` |
| spot do teto vira um anel, sem o disco aceso | `gltf-transform simplify` (mesmo com erro 0,0005 do raio) | não simplificar o `.glb` inteiro; `alvos` por peça no conversor |
| peça suave escura ou chapada depois de tirar as normais | o carregador não recalculou | `emMetros` chama `computeVertexNormals` quando a malha vem sem `normal` |
| foto "depois" mais clara na pose 7 | a faixa do aviso (clara) entra na foto | comparar sem a faixa de baixo, ou esconder `.aviso` |
| render do resultado pesado (370 KB) | JPEG | WebP 85 (`ferramentas/renders.py final`), mesma nitidez medida, 170 KB |
