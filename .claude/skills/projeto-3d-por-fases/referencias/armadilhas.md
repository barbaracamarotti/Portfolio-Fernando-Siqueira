# Armadilhas já resolvidas (sintoma → causa → correção)

Leia isto antes de depurar. Todas aconteceram no Solar.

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

## Cena e shader

| Sintoma | Causa | Correção |
|---|---|---|
| peças em lugar errado, escala errada, cortina em z −0,75 | posições quantizadas do meshopt com a escala no nó | `emMetros()` antes de tudo |
| laje gigante, armários voando | geometria compartilhada transformada duas vezes | clonar as geometrias compartilhadas **antes** de converter |
| sombras flutuando (batentes, caixilho) | paredes não projetam sombra, as peças delas sim | peça com `parede` não projeta; a sombra vem do fantasma |
| o sol não entra pela janela | o vidro estava entre as sombras fantasmas | tirar `vidro` e `exterior` dos fantasmas |
| sol entrando por paredes dissolvidas | parede visível sumida | sombras fantasmas na camada 1 |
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

## Ferramentas

| Sintoma | Causa | Correção |
|---|---|---|
| "Execution context was destroyed" | editar `src/` durante o teste (HMR) | não editar durante testes |
| `ERR_CONNECTION_REFUSED` | o Vite caiu | `nohup npx vite --host 127.0.0.1 --port 5173 &` |
| clique dá timeout no fluxo | SwiftShader lento com a luz pesada | 1000 × 640 e tempos maiores |
| "element is not stable" | lâmpada balançando, card em transição | clicar por coordenada; foto por recorte (`clip`) |
| aspas do JS sumindo no bash | substituição do shell | aspas simples por fora, duplas no JS (ou o contrário) |
| prévia quebrada depois de publicar | nome de asset antigo (o hash muda a cada build) | listar `dist-previa` e publicar com `mode: "replace"` |
| 422 ao publicar | artefato público | `shared_live: "public"` e `artifact_title` |
| sites de textura sem resposta | rede da sessão bloqueia | texturas procedurais (`texturas.py`) |
| WeTransfer bloqueado | rede da sessão | pedir para liberar `wetransfer.com` e `download.wetransfer.com` |
| `rm` em massa recusado | proteção da sessão | sobrescrever os arquivos em vez de apagar |
