// Projeto Dormitório (quarto de solteiro com estudo, tema de futebol): cores, luz, poses e
// montagem. Medidas em metros, origem no centro do piso do quarto.
// X vai da parede da janela (negativo) para a parede da mesa; Z positivo é a parede do
// guarda-roupa e da cabeceira; Z negativo, a parede da porta.
// Do SketchUp (cm): X = (x - 132,5) / 100, Y = (z - 16) / 100, Z = -(y - 100) / 100.
import * as THREE from 'three';
import { desenhaMapaMundi, desenhaBolaDeFaixas, trocaPorEsfera } from './globo.js';

// planta (piso acabado): 2,55 x 2,00 m, pé-direito 2,51 m
const SALA = { xMin: -1.275, xMax: 1.275, zMin: -1.0, zMax: 1.0, alt: 2.51 };
const RENDER = { pos: [-0.023, 1.35, -1.592] };
const _cam = new THREE.Vector3();

// vãos entre as portas do guarda-roupa (x0, x1, y0, y1, z0, z1): ver fechaFresta() na experiência
const FRESTAS = [
  [-0.18, -0.17, 1.694, 2.49, 0.57, 0.576],
  [0.27, 0.279, 1.694, 2.49, 0.57, 0.576],
  [0.77, 0.78, 0.042, 2.49, 0.57, 0.576],
];

// Antes da etapa 03 tudo é maquete branca; a etapa 03 leva cada material à cor do projeto.
// Cores tiradas dos renders (grafite, ripado, pintura cinza quente, réguas claras de teca).
const PALETA = {
  base: '#e4ded6', laca: '#ecebe7', branco: '#f3f1ed',
  parede: '#9c958e', teto: '#eadfd2', piso: '#b8875a', pastilha: '#efeeeb',
  grafite: '#3f3f42', ripado: '#434447', porta: '#efebe5', esquadria: '#f2f1ee',
  vidro: '#9fb0c4', preto: '#1f1e1d', cromo: '#d2d2cf', tela: '#0c0d10', couro: '#1a1918',
  colcha: '#242527', lencol: '#f1efea', hexagono: '#f3f1ec', listrado: '#f3f1ec',
  tapete: '#ffffff', madeira: '#c49a68',
  // suportes das bolas em pinus claro (render 18); o globo e a bola de cima levam um desenho
  pinus: '#dcc39c', globo: '#ffffff', bola_faixas: '#e4e2dc',
  // o céu lá fora só brilha (emissivo): a cor de base preta não pega a luz do quarto
  spot: '#fff6ea', lampada: '#fff1d6', led: '#eef3ff', exterior: '#000000',
};
const ACABAMENTO = {
  cromo: { metalness: 1, roughness: 0.25 }, vidro: { roughness: 0.05 },
  preto: { roughness: 0.5 }, tela: { roughness: 0.12, metalness: 0.3 }, couro: { roughness: 0.55 },
  laca: { roughness: 0.5 }, grafite: { roughness: 0.6 }, ripado: { roughness: 0.75 },
  // réguas de teca com verniz acetinado: refletem o quarto, sem espelhar
  piso: { roughness: 0.32 }, pastilha: { roughness: 0.25 }, porta: { roughness: 0.5 }, esquadria: { roughness: 0.4 },
  // a colcha grafite do render 17 é fosca: o brilho de veludo a clareava vista de lado
  colcha: { roughness: 1, sheen: 0.25 }, lencol: { roughness: 1 }, hexagono: { roughness: 1 }, listrado: { roughness: 1 },
  tapete: { roughness: 1 }, madeira: { roughness: 0.6 }, pinus: { roughness: 0.6 },
  globo: { roughness: 0.3 }, bola_faixas: { roughness: 0.65 },
  lampada: { roughness: 0.8, envMapIntensity: 0.12 }, spot: { roughness: 0.8 },
};
// a fita de LED do nicho é branca fria (renders 16 e 17); o resto da luz é quente
const EMISSIVOS = { led: '#dfe9ff', lampada: '#ffd9a8', spot: '#ffe6c8', exterior: '#ffffff' };
const TRANSPARENTE = { vidro: 0.12 };
const TECIDOS = new Set(['colcha', 'lencol', 'hexagono', 'listrado', 'tapete']);

// tinta acrílica fosca: relevo de rolo fino (ladrilho de 45 cm, grão de 3 a 6 mm) e baixo; com
// ladrilho de 90 cm e normal 0,4, o grão de 1 cm parecia massa texturizada. A porta é laca lisa
const PINTURA = { mapa: 'pintura', escala: 0.45, contraste: [0.04, 0.04, 0.05], normal: 0.1 };
const TEXTURA = {
  parede: PINTURA, teto: PINTURA, base: PINTURA,
  laca: { ...PINTURA, normal: 0.05 },
  grafite: { ...PINTURA, normal: 0.1 }, ripado: { ...PINTURA, normal: 0.15 },
  // réguas de 20 x 121 cm ao longo de Z (o ladrilho tem o comprimento de uma régua)
  piso: { mapa: 'regua', escala: 1.21, contraste: [2, 2, 2], normal: 0.6, rugosidade: 0.3 },
  pastilha: { mapa: 'mosaico', escala: 0.4, contraste: [0.3, 0.3, 0.3], normal: 0.8, rugosidade: 0.2 },
  madeira: { mapa: 'madeira', escala: 0.5, contraste: [1.8, 1.8, 1.8], normal: 0.5, rugosidade: 0.25 },
  pinus: { mapa: 'madeira', escala: 0.4, contraste: [1.2, 1.2, 1.2], normal: 0.3, rugosidade: 0.2 },
  colcha: { mapa: 'tecido', escala: 0.12, contraste: [0.35, 0.35, 0.38], normal: 1.0 },
  lencol: { mapa: 'tecido', escala: 0.075, contraste: [0.1, 0.1, 0.11], normal: 0.55 },
  // fronhas: hexágonos de bola (10 cm) e listras finas a cada 4 cm
  hexagono: { mapa: 'hexagono', escala: 0.5, contraste: [1.9, 1.9, 1.9], normal: 0.5 },
  listrado: { mapa: 'listrado', escala: 0.24, contraste: [1.9, 1.9, 1.9], normal: 0.5 },
  couro: { mapa: 'lona', escala: 0.1, contraste: [0.25, 0.25, 0.25], normal: 0.8 },
};

// luz da etapa 05 em diante (render 17): noite, céu azul-marinho na janela, spots quentes,
// fitas de LED frias no nicho e a luminária da cabeceira acesa. Calibrada contra o render 17
// com regioes.py (exemplos/dormitorio-regioes.json): geral 58 contra 57 de luminância. Luzes
// quase brancas: com o mapeamento Neutral, luz alaranjada deixava marrons o grafite e o ripado
// (o "pé" da curva tira o azul dos tons escuros), e o render é cinza-quente, não marrom
const NOITE = {
  ceu: 0.4, corCeu: new THREE.Color('#d8d4d0'), corChao: new THREE.Color('#d8b490'),
  ambiente: 0.08,
  capturado: 0.3,
  sol: 0, corSol: new THREE.Color('#ffb066'),
  janela: 0.25, corJanela: new THREE.Color('#5a6c9a'),
  rebate: 0.1,
  frente: 0.45, corFrente: new THREE.Color('#fff0e4'),
  geral: 0.6, corGeral: new THREE.Color('#fff0e4'),
  led: 1.2, ledBrilho: 5,
  spots: 1.4, facho: 8.0, corFacho: new THREE.Color('#ffe8d0'),
  luminaria: 0.22, corLuminaria: new THREE.Color('#ffdcb0'),
  exterior: 0.35,
  cortina: 0.2,
};
const DIA = {
  ceu: 0.45, corCeu: new THREE.Color('#fbf6f0'), corChao: new THREE.Color('#cdbfb1'),
  ambiente: 0.32, capturado: 0.6, sol: 5.0, janela: 1.8, rebate: 0.45, cortina: 0.6,
  corJanela: new THREE.Color('#f6f1ea'), corGeral: new THREE.Color('#fff0e2'),
};
// o sol entra pela janela (parede de X negativo) e risca a cama, o tapete e o guarda-roupa
const SOL = {
  alvo: new THREE.Vector3(0.0, 0.5, 0.0),
  dia: new THREE.Vector3(-0.72, 0.6, 0.35).normalize(),
  tarde: new THREE.Vector3(-0.85, 0.36, 0.4).normalize(),
  corDia: new THREE.Color('#fff5ea'),
  camera: { left: -2.6, right: 2.6, top: 2.6, bottom: -2.6, near: 3, far: 14 },
  mapa: 2048,
};

// fitas de LED do nicho da cama (feitas no Lumion; recriadas aqui): sob a prateleira de cima,
// sob o armário alto e a prateleira do meio, e sob a prateleira comprida, rentes à parede.
// Lavam de branco frio a parede do fundo e os bonecos (renders 16 e 17)
const LEDS = [
  { a: [-1.27, 1.985, 0.975], b: [-0.63, 1.985, 0.975], alvo: [-0.95, 1.5, 1.05], up: [0, 0, 1] },
  { a: [-1.27, 1.665, 0.975], b: [0.27, 1.665, 0.975], alvo: [-0.5, 1.1, 1.05], up: [0, 0, 1] },
  { a: [-1.27, 1.455, 0.975], b: [0.27, 1.455, 0.975], alvo: [-0.5, 0.9, 1.05], up: [0, 0, 1] },
];
const COR_LED = '#d6e2ff';

// spots de embutir (centros dos seis do forro): fachos para baixo, sem sombra
const SPOTS = [[0.68, 2.5, 0.325], [-0.03, 2.5, 0.325], [-0.73, 2.5, 0.325],
  [0.68, 2.5, -0.765], [-0.03, 2.5, -0.765], [-0.73, 2.5, -0.765]];
const fachos = [];
// luminária da cabeceira: a lâmpada dentro da cúpula, voltada para o criado-mudo
const LUMINARIA = { pos: [-0.12, 0.89, 0.86], alvo: [-0.02, 0.5, 0.74] };
let luzLuminaria = null;

// céu lá fora, atrás do vidro: claro de dia, azul-marinho à noite (render 17)
const CEU_DIA = new THREE.Color('#fbf7f0');
const CEU_NOITE = new THREE.Color('#141c3a');
function ceuLaFora(material) {
  const g = new THREE.PlaneGeometry(1.6, 1.3);
  g.rotateY(Math.PI / 2);
  g.translate(-1.62, 1.6, 0);
  return new THREE.Mesh(g, material('exterior'));
}

// tapete redondo de bola (o desenho é textura no SketchUp): gomos hexagonais de ponta para
// cima, um preto a cada dois, contorno escuro fino e a dobra cinza de alguns gomos (render 19)
function desenhaTapete() {
  const N = 1024;
  const cv = document.createElement('canvas');
  cv.width = cv.height = N;
  const g = cv.getContext('2d');
  g.fillStyle = '#efe9df';
  g.fillRect(0, 0, N, N);
  const W = N * 0.285;                  // largura de um gomo (de lado a lado)
  const s = W / Math.sqrt(3);           // lado
  const ox = N * 0.425, oy = N * 0.59;  // centro do gomo preto do meio
  const hex = (cx, cy, r) => {
    g.beginPath();
    for (let k = 0; k < 6; k++) {
      const a = Math.PI / 6 + (k * Math.PI) / 3;
      g.lineTo(cx + r * Math.cos(a), cy + r * Math.sin(a));
    }
    g.closePath();
  };
  for (let r = -4; r <= 4; r++) {
    for (let c = -4; c <= 4; c++) {
      const cx = ox + (c + (r & 1) * 0.5) * W;
      const cy = oy + r * 1.5 * s;
      const preto = (r & 1) === 0 && ((c + (r / 2)) % 2 + 2) % 2 === 0;
      hex(cx, cy, s * 0.985);
      g.fillStyle = preto ? '#161514' : '#efe9df';
      g.fill();
      if (preto) {
        // dobra cinza na borda de cima do gomo preto
        g.save();
        hex(cx, cy, s * 0.985);
        g.clip();
        g.fillStyle = '#8d817a';
        g.beginPath();
        g.moveTo(cx - W / 2, cy - s * 0.5);
        g.lineTo(cx, cy - s);
        g.lineTo(cx + W * 0.15, cy - s * 0.92);
        g.lineTo(cx - W * 0.42, cy - s * 0.42);
        g.closePath();
        g.fill();
        g.restore();
      }
      hex(cx, cy, s * 0.985);
      g.lineWidth = N * 0.012;
      g.strokeStyle = '#141312';
      g.stroke();
    }
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function poeTapete(obj) {
  obj.traverse((o) => {
    if (!o.isMesh) return;
    const g = o.geometry;
    g.computeBoundingBox();
    const b = g.boundingBox;
    const pos = g.getAttribute('position');
    const uv = new Float32Array(pos.count * 2);
    for (let i = 0; i < pos.count; i++) {
      // visto de cima com o guarda-roupa no alto (como a planta, render 19): u = -X, v = Z
      uv[i * 2] = (b.max.x - pos.getX(i)) / (b.max.x - b.min.x);
      uv[i * 2 + 1] = (pos.getZ(i) - b.min.z) / (b.max.z - b.min.z);
    }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    o.material.map = desenhaTapete();
    o.material.needsUpdate = true;
  });
}

// ordem dentro de cada fase (atraso, duração), pelo nome da peça
const ORDEM = {
  1: {
    piso: [0, 0.3], parede_mesa: [0.12, 0.4], parede_armario: [0.18, 0.4], parede_janela: [0.24, 0.4],
    parede_porta: [0.3, 0.4], porta: [0.6, 0.3], janela: [0.64, 0.3], janela_vidro: [0.7, 0.25], interruptor: [0.72, 0.25],
  },
  2: {
    armario: [0, 0.3], ripado_cabeceira: [0.18, 0.4], ripado_janela: [0.32, 0.4], armario_portas: [0.36, 0.3],
    prateleiras: [0.6, 0.25], criado: [0.7, 0.25],
  },
  4: { cama: [0, 0.5], mesa: [0.2, 0.4], cadeira: [0.4, 0.45], monitor: [0.6, 0.3], gabinete: [0.64, 0.3] },
  5: { spots: [0.04, 0.35], luminaria: [0.3, 0.35] },
  6: {
    tapete: [0, 0.3], jogador: [0.12, 0.35], camisa: [0.2, 0.3], bolas: [0.28, 0.3], livros: [0.36, 0.3],
    globo: [0.42, 0.25], escavadeira: [0.46, 0.25], carro_f1: [0.49, 0.22], carro_laranja: [0.51, 0.22],
    carrinho: [0.53, 0.22], liga: [0.56, 0.3], aranhas: [0.6, 0.3],
    relogio: [0.66, 0.25], teclado: [0.7, 0.25], mouse: [0.72, 0.22], caderno: [0.74, 0.2], porta_lapis: [0.76, 0.22],
  },
};

export default {
  id: 'dormitorio',
  modelo: 'modelos/dormitorio.glb',
  glbGlobal: '__dormitorioGLB',
  paleta: PALETA,
  acabamento: ACABAMENTO,
  emissivos: EMISSIVOS,
  transparente: TRANSPARENTE,
  tecidos: TECIDOS,
  textura: TEXTURA,
  mapas: ['regua', 'mosaico', 'madeira', 'tecido', 'lona', 'pintura', 'hexagono', 'listrado'],
  // a onda de cor atravessa o quarto da janela para a porta
  onda: { dir: [0.7, 0, -0.7], desloc: 1.8, escala: 3.6 },
  NOITE, DIA, SOL,
  janelas: [{ largura: 1.2, altura: 1.0, pos: [-1.26, 1.59, 0], alvo: [1, 1.3, 0] }],
  rebate: { pos: [0.0, 1.6, 0.0], distancia: 4 },
  frente: { pos: [0.5, 1.9, -2.6], alvo: [-0.3, 1.0, 0.8] },
  geral: { pos: [0.1, 2.3, -0.2], distancia: 5 },
  chao: -0.161,
  limites: { alvo: [[-1.3, 0.05, -1.05], [1.3, 2.5, 1.05]], cam: [[-8, 0.12, -8], [8, 9, 8]] },
  distanciaMax: 10,
  poses: {
    // planta vista de cima, com o guarda-roupa no alto da tela (como o render 19)
    0: { pos: [0, 5.6, -0.01], alvo: [0, 0, 0], fov: 30 },
    1: { pos: [0, 5.6, -0.01], alvo: [0, 0, 0], fov: 30 },
    2: { pos: [0.3, 3.2, -3.4], alvo: [-0.1, 1.0, 0.6], fov: 36 },
    3: { pos: [2.9, 3.4, -2.6], alvo: [-0.3, 0.6, 0.3], fov: 34 },
    4: { pos: [-2.7, 3.0, -2.8], alvo: [0.3, 0.6, 0.2], fov: 34 },
    5: { pos: [0.5, 1.5, -0.85], alvo: [-0.45, 1.3, 1.0], fov: 60 },
    6: { pos: [-0.65, 1.4, 0.1], alvo: [1.3, 1.2, -0.35], fov: 58 },
    // câmera do render 17, por solvePnP (erro médio 13,8 px em 6000 px). A câmera do Lumion fica
    // no corredor, 0,59 m atrás da parede da porta: "perto" corta a parede e o quadro da camisa
    // pendurado nela (a moldura cortada aparecia como um L preto), como o Near Clip Plane
    7: { pos: RENDER.pos, alvo: [-0.032, 1.327, 0.908], fov: 65.0, render: true, perto: 0.72 },
  },
  // atalhos: vistas do quarto (o render 17 é a "Geral" da galeria)
  comodos: [
    { nome: 'Geral', pose: { pos: [2.6, 3.6, -3.4], alvo: [-0.2, 0.7, 0.3], fov: 34 } },
    { nome: 'Planta', pose: { pos: [0, 5.6, -0.01], alvo: [0, 0, 0], fov: 30 } },
    { nome: 'Cama e nicho', pose: { pos: [0.9, 1.6, -0.85], alvo: [-0.7, 1.2, 0.85], fov: 55 } },
    { nome: 'Estudo', pose: { pos: [-0.9, 1.5, 0.35], alvo: [1.1, 1.0, -0.4], fov: 55 } },
  ],
  corte: {},
  ambientes: [{ nome: 'quarto', min: [SALA.xMin, 0, SALA.zMin], max: [SALA.xMax, SALA.alt, SALA.zMax], pos: [0.1, 1.3, -0.2] }],
  // o piso fica sobre a laje, o tapete sobre o piso, o fundo do guarda-roupa e dos ripados
  // encostado na parede: a camada de baixo recua (ver material() na experiência)
  camadas: { base: 3, parede: 2, piso: 1 },
  paredes: {
    // trechos retos de parede para o corte de casa de bonecas: [eixo da normal, x0, z0, x1, z1]
    segmentos: [
      ['x', -1.425, -1.15, -1.275, 1.15],    // janela
      ['x', 1.275, -1.15, 1.375, 1.15],      // mesa
      ['z', -1.425, 1.0, 1.375, 1.15],       // guarda-roupa e cabeceira
      ['z', -1.425, -1.15, 1.375, -1.0],     // porta
    ],
    // dentro do quarto, ou junto da câmera do render (atrás da porta, com o teto e as paredes de pé)
    dentro: (cp) => (cp.x > SALA.xMin && cp.x < SALA.xMax && cp.z > SALA.zMin && cp.z < SALA.zMax && cp.y < SALA.alt)
      || _cam.set(...RENDER.pos).distanceTo(cp) < 0.35,
  },

  preparaPeca(obj, ex, { material, fechaFresta }) {
    if (obj.name === 'armario_portas') FRESTAS.forEach((f) => fechaFresta(obj, f));
    if (obj.name === 'tapete') poeTapete(obj);
    // globo com a África e a Europa de frente para o render 16, eixo inclinado; bola de faixas
    if (obj.name === 'globo') trocaPorEsfera(obj, 'globo', desenhaMapaMundi(), { giro: Math.PI / 2 - 0.31, inclina: -0.35 });
    if (obj.name === 'bolas') trocaPorEsfera(obj, 'bola_faixas', desenhaBolaDeFaixas(), { giro: 0.6, inclina: 0.5 });
    if (obj.name === 'parede_janela') obj.add(ceuLaFora(material));
  },

  extras(ctx) {
    LEDS.forEach((d, i) => ctx.criaFita({ ...d, cor: COR_LED }, { atraso: 0.18 + i * 0.1, duracao: 0.4 }));
    for (const [x, y, z] of SPOTS) {
      // facho de 34°: mais aberto, ele lavava o fundo do nicho, que no render 17 fica na penumbra.
      // Os dois em cima da porta (x de -0,03 a 0,78) ficam a 23 cm dela e estouravam o alto da
      // folha branca numa mancha rosada (no render 18 o alto da porta é até mais escuro): facho
      // de 29° nesses, inclinado 8° para dentro do quarto (o piso da pose 7 não perde luz). O
      // terceiro da fila fica aberto: ilumina o ripado e o pé da cama
      const emCimaDaPorta = z < 0 && x > -0.4;
      const f = new THREE.SpotLight(NOITE.corFacho, 0, 5, emCimaDaPorta ? 0.5 : 0.6, 0.5, 2);
      f.position.set(x, y, z);
      f.target.position.set(x, 0, emCimaDaPorta ? z + 0.35 : z);
      ctx.scene.add(f, f.target);
      fachos.push(f);
    }
    luzLuminaria = new THREE.SpotLight(NOITE.corLuminaria, 0, 3, 1.05, 0.6, 2);
    luzLuminaria.position.set(...LUMINARIA.pos);
    luzLuminaria.target.position.set(...LUMINARIA.alvo);
    ctx.scene.add(luzLuminaria, luzLuminaria.target);
  },

  organiza({ pecas }) {
    for (const p of pecas) {
      const o = ORDEM[p.cat]?.[p.nome];
      if (o) { [p.atraso, p.duracao] = o; continue; }
      if (p.anim === 'led') continue;
      p.atraso = p.cat === 6 ? 0.5 : 0.3;
      p.duracao = 0.3;
    }
  },

  sombras({ pecas, criaSombra }) {
    for (const p of pecas) {
      if (p.nome === 'teto' || p.nome === 'janela' || p.nome.startsWith('parede_')) {
        criaSombra(p, p.pivo.children[0].children[0].clone());
      }
    }
  },

  luzes({ pecas, estado, cl }, n) {
    const liga = (nome) => {
      const p = pecas.find((x) => x.nome === nome);
      return p ? cl((estado.prog[5] - p.atraso) / p.duracao) : 0;
    };
    const spots = liga('spots');
    for (const f of fachos) { f.intensity = NOITE.facho * n * spots; f.color.copy(NOITE.corFacho); }
    const lum = liga('luminaria');
    luzLuminaria.intensity = NOITE.luminaria * n * lum;
    luzLuminaria.color.copy(NOITE.corLuminaria);
    for (const p of pecas) {
      for (const m of p.mats) {
        const papel = m.userData.papel;
        if (papel === 'spot') m.emissiveIntensity = NOITE.spots * n * spots;
        else if (papel === 'lampada') m.emissiveIntensity = 3.2 * n * lum;
        else if (papel === 'exterior') {
          m.emissive.lerpColors(CEU_DIA, CEU_NOITE, n);
          m.emissiveIntensity = 1.3 + (NOITE.exterior - 1.3) * n;
        }
      }
    }
  },
};
