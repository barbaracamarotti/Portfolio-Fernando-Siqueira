# 7–8. Texturas procedurais e luz

## Por que procedurais

- Os sites de textura (Poly Haven, ambientCG) costumam estar bloqueados na rede da sessão.
- Texturas de terceiros (Poliigon, as embutidas no Lumion, as do SketchUp) **não podem ir
  para o repositório público**.
- O modelo não tem UV.

A solução: texturas geradas por código, periódicas (repetem sem emenda) e aplicadas por
**projeção triplanar** em metros.

## `ferramentas/texturas.py`

```bash
python ferramentas/texturas.py public/texturas
```

Funções de base:
- `campo(n, fu, fv, seed)`: ruído gaussiano periódico filtrado por FFT, com corte
  `fu` × `fv` em ciclos por ladrilho. Com `fu` ≠ `fv` sai um veio ou fibra direcional.
- `normaliza`, `grava_detalhe(nome, g)`: tons de cinza com **média 0,5**, gravados em
  `<nome>_d.webp`.
- `grava_normal(nome, h, forca)`: mapa de normais a partir de uma altura, gravado em
  `<nome>_n.webp` (`nx = -dx`, `ny = +dy`, porque a imagem é virada ao carregar).

Geradores do Solar:

| Mapa | Como é feito | Usado em |
|---|---|---|
| `madeira` (1024) | veio reto: 30 anéis com torção leve (0,008 + 0,0025) | ripado, bancada, armários (`madeira`) |
| `piso` | 8 réguas por ladrilho, emenda aleatória em cada fileira, veio ao longo de x | piso vinílico |
| `tecido` (512) | tela simples, 96 fios | lençol |
| `lona` | trama de cesto 40×28 células com fibras `campo(n, 20, 260)` | almofadas, travesseiros, cabeceira estofada |
| `sarja` | 40 nervuras diagonais, 120 fios | edredom |
| `voil` | estrias verticais | cortina |
| `pintura` (512) | pontilhado de rolo | paredes, teto, laca, terracota |

Madeiras coloridas (segunda rodada do 505: o taco "parece Lego, borracha, plástico"):
- `espinha` (taco em espinha de peixe) e `madeira` (lâmina) são **coloridos**: cada régua
  tem o seu tom (σ 0,11, puxando para o quente), anéis irregulares e catedrais no corte
  tangencial ou veio reto no radial (`tabua`, classe `Veio`), poros e lenho tardio mais
  escuro e avermelhado, e um chanfro fino entre as réguas.
- O mapa guarda o fator de cor `F` como `0,5 + (F − 1)/2`, por canal; no shader,
  `contraste` 2 reproduz o fator inteiro (`contraste: [2, 2, 2]` no piso, 1,8 na madeira).
- O piso pede brilho de verniz (`roughness` 0,22) e reflexo do cômodo (ver abaixo): o
  render tem reflexo nítido no taco.

**Referência de trama do Lumion.** Rode `scripts/lumion_varre.py arquivo.ls12 saida/` para
ver os nomes dos materiais e as imagens embutidas.
- No Solar havia mapas DDS BC4 de relevo (canvas e cotton twill), e por isso existem
  `lona` e `sarja`.
- O piso e os tecidos da biblioteca do Lumion vinham só por nome.
- Use isso **para olhar**. Os arquivos extraídos não vão para o repositório.

## Aplicação no shader (`TEXTURA` em `main.js`)

```js
madeira: { mapa: 'madeira', escala: 0.62, contraste: [0.6, 0.7, 0.84], normal: 0.8, rugosidade: 0.25 },
```

Parâmetros de cada papel:
- `escala`: metros por ladrilho.
- `contraste`: por canal RGB. O veio escuro fica mais quente quando o azul tem mais
  contraste.
- `normal`: força do relevo.
- `rugosidade`: quanto o detalhe varia a rugosidade.
- `giro`: troca o eixo da face de cima. Use quando o veio do piso precisar seguir outra
  direção.

No fragment, a mistura triplanar usa pesos `|n|⁴`:
- a cor sai como `uCor * (1 + (det - 0.5) * contraste)`;
- o relevo é uma mistura "whiteout" no espaço do mundo, que depois volta para o espaço da
  câmera.

Nas peças com `flatShading`, a normal da base vem de `dFdx`/`dFdy` da posição de repouso
(`vRep`). A textura acompanha a peça enquanto ela se move, porque usa a posição de repouso
e não a de mundo.

**Se o escritório mandar as texturas reais** (ex.: piso Linha Nativa Belém, tecido Campana):
converta-as para o mesmo formato (detalhe com média 0,5 + normal) e troque os arquivos. O
shader continua igual. Isso só vale se o repositório puder ter os arquivos: confirme a
licença com o usuário.

## Luz do dia (fases 01 a 04, como no render de dia)

- **Sol**: `DirectionalLight` 5,5 vindo de `SOL.dia` (−0,42, 0,62, −0,66), entrando pela
  janela da parede −z. Configuração:
  - cor `#fff5ea`;
  - sombra PCF 2048 com `radius` 3;
  - `bias` −0,0003 e `normalBias` 0,012;
  - câmera de sombra de ±2,5 m.
- **Sombras fantasmas**:
  - cópias das paredes, do teto, da janela e da cortina na **camada 1**, com material
    oculto e `castShadow`;
  - `sol.shadow.camera.layers.enable(1)`: só a sombra as vê;
  - assim, quando a parede visível se dissolve na vista de fora, o sol continua entrando só
    pela janela;
  - o vidro e o `exterior` ficam de fora (senão o vidro segura o sol);
  - o fantasma acompanha a montagem da peça (posição e escala do pivô), mas não o dissolver.
- **Cortina (voil)**:
  - na sombra, o `customDepthMaterial` (`profCortina`) descarta cerca de 70% dos pixels
    com um hash em `fract` (não use `sin`, que é impreciso), e o sol passa filtrado;
  - na imagem, a opacidade vem do fresnel: quase transparente de frente e densa nas dobras;
  - um brilho emissivo (`uLuzCortina`), mascarado para a área da janela, faz o tecido
    acender contra a luz;
  - dobras com metade da profundidade original (`scale.z = 0.5`), afastadas 18 mm do
    caixilho.
- **Claridade da janela**: `RectAreaLight` de 1,25 × 1,05 m logo atrás do voil, voltada para
  dentro.
- **Rebate**: `PointLight` quente perto do teto (y = 1,75). Mais baixo, fazia uma mancha.
- **Céu**: `HemisphereLight` 0,4, com `RoomEnvironment` (PMREM) e
  `environmentIntensity` 0,3.
- **Céu lá fora**: placa emissiva `exterior` atrás da janela, com intensidade 1,35. Mais alto,
  apareciam "chamas" laranjas no voil.
- **Chão infinito**: `ShadowMaterial` em y = −0,151, para a sombra da maquete vista de fora.

## Luz da etapa 05 (noite / fim de tarde, calibrada no render)

`estado.noite` vai de 0 a 1 com o progresso da fase 05 (`smoothstep 0,02 → 0,45`). Cada
luz faz `lerp` entre o valor de dia e o de `NOITE`:

```js
const NOITE = {
  ceu: 0.42, corCeu: '#ffcf9e', corChao: '#c09070',
  ambiente: 0.15,                 // reflexos neutros: pouco, senão empalidece
  sol: 0.5, corSol: '#ffbf80',    // o sol baixa e quase some
  janela: 1.3, corJanela: '#ffd2a2',
  rebate: 0.15,
  frente: 1.2, corFrente: '#ffcf9e',   // DirectionalLight sem sombra vindo de trás da câmera do render
  geral: 0,
  led: 11, ledBrilho: 9,          // RectAreaLight das fitas e emissivo da própria fita
  pendente: 0.18,                 // o pendente é decorativo: acende o globo e quase não ilumina
};
```

Emissivos:
- globo: 1,25 × noite × pendente aceso;
- letreiro: 1,1;
- LED: `ledBrilho`;
- exterior: 1,35.

A ideia do Lumion no render 24: a luz principal vem do lado da janela, atrás da câmera
(`luzJanela` + `luzFrente`). Os LEDs ficam rentes ao ripado e sob os armários, e o pendente
quase não ilumina.

## Reflexo e luz rebatida de verdade (cômodos fotografados em cubo)

Com só o `RoomEnvironment` (estúdio cinza) e um céu falso forte, a cena ficava lavada e
laranja por igual ("a iluminação é 100% diferente"). Agora:
- `P.ambientes`: caixa (`min`, `max`) e ponto de foto (`pos`) de cada cômodo. Cada peça
  fica no cômodo que contém o centro dela; a que passa por vários (o piso,
  `P.divididas`) vira uma cópia por cômodo, e cada cópia só desenha onde o seu cômodo é o
  mais próximo (`DIVIDE` no shader).
- Depois da montagem completa (e de qualquer mudança, quando ela para), cada cômodo é
  fotografado num `CubeCamera` de 256 px (o mesmo tamanho do ambiente neutro: o shader não
  recompila), sem o corte e com paredes e teto no lugar, e passa pelo `PMREMGenerator`.
  Uma foto por quadro, os cômodos antes dos espelhos.
- O reflexo usa projeção na caixa do cômodo (`uCaixa`); a mesma foto dá a luz difusa que
  volta das paredes (o bordô tinge o cômodo).
- A intensidade é `NOITE.capturado` / `DIA.capturado` (antes da primeira foto, vale
  `ambiente`). No 505: `capturado` 0,6, `ceu` de 1,69 para 0,6, `geral` 0,25, `rebate` 0,2.
- Depois de mudar luz pelo console: `__<id>.recaptura()`.

## Pós-processamento

- **N8AO**:
  - aoRadius 0,45, distanceFalloff 0,4, intensidade 2,0, cor `#2a2018`;
  - qualidade Medium;
  - no celular, `halfRes` e pixel ratio 1,5.
- **Bloom**: limiar **1,5**, intensidade 0,9 e mipmapBlur. Com limiar baixo, a laje e a parede
  clara ganhavam halo e a lâmpada "estourava".
- **Mapeamento de tons Neutral**:
  - ACES clareia e estoura;
  - AgX lava a cor;
  - o Neutral tira o mínimo dos canais, então em escuros saturados o azul some. Conte com
    isso ao ler a tabela de regiões.
- **SMAA**, com `frameBufferType: HalfFloatType`.
- **Fundo do canvas = cor da página depois do mapeamento de tons.** Calcule ou meça por
  pixel até bater. Claro: `#f4efea` na cena dá cerca de `#ebe6e1` na tela. Escuro:
  RGB linear 0,0371 / 0,0364 / 0,0357, que dá cerca de `#1b1918`.
