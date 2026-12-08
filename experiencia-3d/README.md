# Experiência 3D: Solar

O visitante monta o dormitório Solar por categoria de entrega:

01 Layout · 02 Marcenaria · 03 Cores e revestimentos · 04 Mobiliário · 05 Iluminação · 06 Decoração · 07 Resultado

Em 07, a câmera para no ângulo exato do render `solar-24` e a imagem do Lumion aparece por cima.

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

Feitos à parte, porque não vieram no arquivo exportado: paredes com o barrado
terracota, folhas das portas e fitas de LED (em `src/main.js`).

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
dissolve na vista de fora. Como nos renders, é dia o tempo todo: a etapa 05 acende
LED, letreiro e pendente (globo leitoso, luz baixa, para não estourar a imagem).
As luzes têm cor quente discreta e há uma leve dessaturação no fim (`saturacao`),
para a madeira e a porta não ficarem alaranjadas demais.
A cortina é um voil translúcido: de frente deixa ver a janela clara, nas dobras fica
mais denso. Vidro e tela da cadeira também são transparentes.

O meshopt grava as posições comprimidas com a escala no nó; ao carregar, a
geometria volta para metros (`emMetros` em `src/main.js`), porque as texturas e as
máscaras do shader trabalham em metros.

## Ajustes rápidos

- Cores do projeto: `PALETA` em `src/main.js`.
- Sol, claridade da janela e brilho da cortina: `SOL`, `luzJanela`, `uLuzCortina` em `src/main.js`.
- Saturação geral da imagem: `saturacao` em `src/main.js` (0 = sem ajuste).
- Ângulos de câmera de cada etapa: `POSES` em `src/main.js`.
- Ordem e ritmo das animações: `organiza()` e `DURACAO` em `src/main.js`.
- `?debug` na URL expõe `window.__solar` para calibrar câmeras.
