# Valores do Solar (ponto de partida para o próximo projeto)

Retrato de dezembro de 2026. **A fonte é o código** (`experiencia-3d/src/main.js`,
`src/lampada.js`, `ferramentas/converter.py`). Use isto para começar perto e depois calibre
contra o render do novo projeto.

## Ambiente e conversão

- Quarto: x −1,22 a 1,22; z −1,545 a 1,545; pé-direito 2,52 m (`SALA`).
- Centro no SketchUp: `CX = 456`, `CY = 299,5` cm.
- 566 mil → 127 mil triângulos; 43 MB `.dae` → 3,5 MB `.glb` cru → **0,75 MB** com meshopt.
- Render do resultado: `solar-24` (2576 × 1449), tarde com LEDs acesos. Render de dia:
  `solar-26`.

## Cores (`PALETA`, sRGB)

| Papel | Cor | Papel | Cor |
|---|---|---|---|
| maquete (`BRANCO`) | `#f2efea` | parede | `#ede9e3` |
| laca | `#ece8e2` | madeira (ripado, mel) | `#bb9162` |
| piso | `#9c7253` | terracota | `#ad5f38` |
| lençol | `#f1eee9` | manta (edredom) | `#cbbca7` |
| almofada | `#c3b39e` | travesseiro | `#dbd1c4` |
| estofado | `#b4aa9e` | pé da cama | `#5e4634` |
| cortina | `#f3eee6` | globo | `#fbf7ef` |
| bronze | `#b97c5e` | puxador | `#a8703f` |
| páginas | `#ebe5d8` | cortiça | `#bf9467` |

Emissivos:
- globo `#ffe6c4` (×1,25);
- letreiro `#fff1df` (×1,1);
- LED `#ffb468` (×`ledBrilho`);
- exterior `#fff8ee` (×1,35).

Acabamentos (rugosidade / metal):
- madeira 0,62; piso 0,42; laca 0,5; tecidos 0,95–1 (com `sheen`);
- globo 0,85 (envMap próprio com 0,12);
- cromo 0,28 / 1; bronze 0,32 / 1;
- vidro 0,05 com opacidade 0,12;
- tela da cadeira 0,45 / 0,35 com opacidade 0,42.

## Texturas (`TEXTURA`)

| Papel | Mapa | Escala (m) | Contraste RGB | Normal |
|---|---|---|---|---|
| madeira | madeira | 0,62 | 0,6 / 0,7 / 0,84 | 0,8 (rugosidade ±0,25) |
| piso | piso | 1,36 | 0,6 / 0,74 / 0,92 | 1,0 (±0,35) |
| lençol | tecido | 0,075 | 0,1 | 0,55 |
| manta | sarja | 0,09 | 0,26–0,32 | 0,9 |
| almofada | lona | 0,1 | 0,3–0,36 | 1,1 |
| travesseiro | lona | 0,085 | 0,22–0,26 | 0,9 |
| estofado | lona | 0,14 | 0,35–0,4 | 1,2 |
| cortina | voil | 0,55 | 0,16–0,19 | 0,6 |
| parede, teto, base | pintura | 0,9 | 0,05 | 0,4 (laca 0,12) |

## Luz do dia

| Luz | Valores |
|---|---|
| sol | 5,5, `#fff5ea`, direção (−0,42, 0,62, −0,66), alvo (0,15, 0,6, 0), sombra 2048, radius 3 |
| céu (Hemisphere) | 0,42, `#fbf6f0` / `#cdbfb1` |
| `environmentIntensity` | 0,3 |
| `luzJanela` | RectArea 1,25 × 1,05 em (−0,23, 1,6, −1,44), intensidade 1,8, `#f6f1ea` |
| rebate | Point 0,4, `#fff0e2`, em (0,3, 1,75, −0,2) |
| `uLuzCortina` | 0,6 |

## Etapa 05 (`NOITE`)

| Parâmetro | Valor |
|---|---|
| ceu | 0,42, `#ffcf9e` / `#c09070` |
| ambiente | 0,15 |
| sol | 0,5, `#ffbf80`, direção de tarde (−0,47, 0,55, −0,69) |
| janela | 1,3, `#ffd2a2` |
| rebate | 0,15 |
| frente | 1,2, `#ffcf9e` (luz direcional de (−0,6, 1,9, −2,6) para (0,2, 1,0, 0,8)) |
| led / ledBrilho | 11 / 9 (RectArea `#ffb878`, 4 fitas) |
| pendente | 0,18 (Point `#ffc994`, distância 3, no centro do globo) |

Resultado na pose 7: luminância 128 contra 122 do render, saturação 83 contra 80.

## Pós-processamento

- N8AO: raio 0,45, queda 0,4, intensidade 2,0, cor `#2a2018`, qualidade Medium (no
  celular, `halfRes`).
- Bloom: limiar 1,5, suavização 0,25, intensidade 0,9, raio 0,75, mipmapBlur.
- Mapeamento de tons Neutral, depois SMAA.
- Fundo: claro `#f4efea` (vira cerca de `#ebe6e1`); escuro RGB linear
  0,0371 / 0,0364 / 0,0357 (vira cerca de `#1b1918`).

## Câmera (`POSES`, fov vertical para 16:9)

| Pose | Posição | Alvo | Fov |
|---|---|---|---|
| 0, 1 (planta) | (−0,01, 8,4, 0) | (0, 0, 0) | 30 |
| 2 | (−3,7, 3,6, −3,4) | (0,35, 0,75, 0,55) | 32 |
| 3 | (−4,2, 5,4, −2,6) | (0,1, 0,4, 0,2) | 32 |
| 4 | (−3,3, 2,6, −2,9) | (0,3, 0,5, 0,15) | 34 |
| 5 | (−0,9, 1,3, −1,38) | (0,5, 1,05, 0,6) | 60 |
| 6 | (−1,0, 1,25, 1,35) | (0,0, 1,05, −1,2) | 55 |
| **7 (render)** | **(−0,953, 1,248, −1,423)** | **(0,53, 1,18, 0,588)** | **53,25** |
| capa | (−4,75, 3,65, −4,2) | (0,15, 0,82, 0,15) | 30 |

## Ritmo

- `DURACAO`, em segundos por fase:

  | Fase | 1 | 2 | 3 | 4 | 5 | 6 | 7 |
  |---|---|---|---|---|---|---|---|
  | Duração | 2,6 | 3,4 | 2,6 | 2,0 | 2,6 | 2,6 | 0,1 |

- Desmontar é 1,6× mais rápido. "Montar tudo" espera `DURACAO + 0,9 s` entre fases.
- Voo de câmera de 2,2 s (2,6 s até o render). Fechar o card leva 1,4 s.
- `VOLTA`: espera de 5000 ms, 18 quadros a 30 qps.
- Lâmpada:

  | Constante | Valor |
  |---|---|
  | `DESCIDA` | 1,17 s |
  | `ACENDE` | 0,8 s |
  | `TAMANHO` | 0,62 |
  | `PERIODO` | 3,2 s |
  | pêndulo | ±0,08 rad, ω limitado a ±0,14 |

## Navegação

- `minDistance` 0,4, `maxDistance` 14, amortecimento 0,08.
- Inclinação: 0,86π com o card aberto; de 0,08π a 0,49π na capa.
- `LIM_ALVO` (−1,4, 0,05, −1,7) a (1,4, 2,5, 1,7); `LIM_CAM` (−9, 0,12, −9) a (9, 10, 9).
