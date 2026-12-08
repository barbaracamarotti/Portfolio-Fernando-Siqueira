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
e simplifica os objetos pesados (566 mil → 43 mil triângulos; 43 MB → 0,4 MB).

Feitos à parte, porque não vieram no arquivo exportado: paredes com o barrado
terracota, folhas das portas e fitas de LED (em `src/main.js`).

## Ajustes rápidos

- Cores do projeto: `PALETA` em `src/main.js`.
- Ângulos de câmera de cada etapa: `POSES` em `src/main.js`.
- Ordem e ritmo das animações: `organiza()` e `DURACAO` em `src/main.js`.
- `?debug` na URL expõe `window.__solar` para calibrar câmeras.
