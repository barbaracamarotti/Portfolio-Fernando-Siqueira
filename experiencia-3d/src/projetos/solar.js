// Projeto Solar (dormitório e home office): cores, luz, poses e montagem.
// Medidas em metros, origem no centro do piso. X aponta para a parede da cabeceira,
// Z para a janela é negativo.
import * as THREE from 'three';

const SALA = { xMin: -1.22, xMax: 1.22, zMin: -1.545, zMax: 1.545, alt: 2.52 };

// Antes da etapa 03 tudo é maquete branca; a etapa 03 leva cada material à cor do projeto.
const PALETA = {
  base: '#e4ded6', laca: '#ece8e2', madeira: '#bb9162', piso: '#9c7253', terracota: '#ad5f38',
  parede: '#ede9e3', teto: '#f2efea', metal: '#bdbab4', cromo: '#d2d2cf', branco: '#f3f1ed',
  vidro: '#d6dfe2', tela: '#a5a39e', cortina: '#f3eee6', preto: '#2a2928', cinza: '#8e8c88',
  globo: '#fbf7ef', ambar: '#a85a22', letreiro: '#f8f4eb', couro: '#9a5d33', led: '#fff1dc',
  // roupa de cama (render: travesseiros areia, faixa e lençol brancos, edredom bege)
  lencol: '#f1eee9', manta: '#cbbca7', almofada: '#c3b39e', travesseiro: '#dbd1c4',
  estofado: '#b4aa9e', pe: '#5e4634',
  exterior: '#ffffff',
  // objetos pequenos
  bronze: '#b97c5e', esmalte: '#efece6', vermelho: '#b3261e', mostrador: '#f7f5f0',
  aluminio: '#3c3d40', tecla: '#1f1f21', monitor: '#15181c', papel: '#f6f4ef', paginas: '#ebe5d8',
  puxador: '#a8703f', cortica: '#bf9467',
};
const LIVROS = ['#ebe6dc', '#b2342c', '#d8b24a', '#2f5d62', '#f1eee8', '#7c2421', '#e7e2d8', '#3a3a3a', '#c9c2b4', '#5d7b6f'];
const PLANTA = {
  'planta:Ficus_Lyrata_02_soil': '#4e3c2e', 'planta:Material_23': '#5c7b45', 'planta:material_93': '#7d5747',
  'planta:oro': '#b08a3c', 'planta:_02f-taocibai': '#33302d', 'planta:__Color_B03_1': '#a79e8d',
};
const ACABAMENTO = {
  cromo: { metalness: 1, roughness: 0.28 }, metal: { metalness: 0.9, roughness: 0.35 },
  vidro: { roughness: 0.05 }, tela: { roughness: 0.45, metalness: 0.35 }, preto: { roughness: 0.5 },
  globo: { roughness: 0.85, envMapIntensity: 0.12 },
  ambar: { roughness: 0.25, metalness: 0.4 }, laca: { roughness: 0.5 }, letreiro: { roughness: 0.5 },
  bronze: { metalness: 1, roughness: 0.32 }, esmalte: { roughness: 0.28, metalness: 0.1 },
  aluminio: { metalness: 0.6, roughness: 0.38 }, tecla: { roughness: 0.6 }, monitor: { roughness: 0.12 },
  mostrador: { roughness: 0.6 }, papel: { roughness: 0.9 },
  madeira: { roughness: 0.62 }, piso: { roughness: 0.42 }, terracota: { roughness: 0.8 }, puxador: { roughness: 0.5 }, cortica: { roughness: 0.95 },
  lencol: { roughness: 0.95 }, manta: { roughness: 1 }, almofada: { roughness: 1 },
  travesseiro: { roughness: 1 }, estofado: { roughness: 1 }, cortina: { roughness: 0.95 },
};
const EMISSIVOS = {
  globo: '#ffe6c4', letreiro: '#fff1df', led: '#ffb468', cortina: '#000000', exterior: '#fff8ee',
};
// materiais que deixam ver através: vidro, tela da cadeira e o voil (este calcula a opacidade no shader)
const TRANSPARENTE = { vidro: 0.12, tela: 0.42, cortina: 1 };
const TECIDOS = new Set(['lencol', 'manta', 'almofada', 'travesseiro', 'estofado', 'cortina']);

// Texturas procedurais (ferramentas/texturas.py), aplicadas por projeção triplanar:
// o modelo não tem coordenadas UV. escala = metros por ladrilho; contraste por canal
// (o veio escuro da madeira fica mais quente); normal = força do relevo.
// tinta acrílica fosca: relevo de rolo fino (ladrilho de 45 cm, grão de 3 a 6 mm) e baixo; com
// ladrilho de 90 cm e normal 0,4, o grão de 1 cm parecia massa texturizada
const PINTURA = { mapa: 'pintura', escala: 0.45, contraste: [0.04, 0.04, 0.05], normal: 0.1 };
const TEXTURA = {
  madeira: { mapa: 'madeira', escala: 0.62, contraste: [1.8, 1.8, 1.8], normal: 0.6, rugosidade: 0.25 },
  piso: { mapa: 'piso', escala: 1.36, contraste: [0.6, 0.74, 0.92], normal: 1, rugosidade: 0.35 },
  lencol: { mapa: 'tecido', escala: 0.075, contraste: [0.1, 0.1, 0.11], normal: 0.55 },
  manta: { mapa: 'sarja', escala: 0.09, contraste: [0.26, 0.28, 0.32], normal: 0.9 },
  almofada: { mapa: 'lona', escala: 0.1, contraste: [0.3, 0.32, 0.36], normal: 1.1 },
  travesseiro: { mapa: 'lona', escala: 0.085, contraste: [0.22, 0.23, 0.26], normal: 0.9 },
  estofado: { mapa: 'lona', escala: 0.14, contraste: [0.35, 0.36, 0.4], normal: 1.2 },
  cortina: { mapa: 'voil', escala: 0.55, contraste: [0.16, 0.17, 0.19], normal: 0.6 },
  parede: PINTURA, teto: PINTURA, laca: { ...PINTURA, normal: 0.05 }, base: PINTURA,
  terracota: { ...PINTURA, contraste: [0.07, 0.08, 0.09] },
};

// luz da etapa 05 em diante, calibrada no render solar-24: fim de tarde, luz quente
// (~3000 K) dos LEDs e do pendente; o sol baixa e quase não marca mais o quarto
const NOITE = {
  // com o quarto fotografado em cubo (capturado), a luz rebatida já vem quente das paredes e
  // da madeira: o céu fica neutro e fraco (geral do render 24: luminância −1)
  ceu: 0.3, corCeu: new THREE.Color('#f4e6d8'), corChao: new THREE.Color('#d8c8b8'),
  ambiente: 0.15,                      // reflexos do ambiente neutro, antes da primeira foto
  capturado: 0.35,
  sol: 0.5, corSol: new THREE.Color('#ffbf80'),
  // a luz principal vem do lado da janela, atrás da câmera do render, como no Lumion (janela + frente)
  janela: 1.3, corJanela: new THREE.Color('#ffd2a2'),
  rebate: 0.15,
  frente: 1.2, corFrente: new THREE.Color('#ffcf9e'),   // luz difusa vinda de trás da câmera do render
  geral: 0, corGeral: new THREE.Color('#ffd4a6'),
  led: 11,                             // fitas (RectAreaLight), rentes ao ripado
  ledBrilho: 9,                        // a própria fita
  pendente: 0.18,
  cortina: 0.2,
};
// luz do dia (fases 01 a 04): dia claro pela cortina
const DIA = {
  ceu: 0.42, corCeu: new THREE.Color('#fbf6f0'), corChao: new THREE.Color('#cdbfb1'),
  ambiente: 0.3, capturado: 0.5, sol: 5.5, janela: 1.8, rebate: 0.4, cortina: 0.6,
  corJanela: new THREE.Color('#f6f1ea'), corGeral: new THREE.Color('#fff0e2'),
};
// o sol entra pela janela (parede de Z negativo), atravessa o voil e desenha a mancha
// de luz na cama, no piso e no ripado
const SOL = {
  alvo: new THREE.Vector3(0.15, 0.6, 0),
  dia: new THREE.Vector3(-0.42, 0.62, -0.66).normalize(),     // de onde vem o sol (manhã)
  tarde: new THREE.Vector3(-0.47, 0.55, -0.69).normalize(),   // um pouco mais baixo (etapa 05)
  corDia: new THREE.Color('#fff5ea'), corTarde: new THREE.Color('#fff1e3'),
  camera: { left: -2.5, right: 2.5, top: 2.5, bottom: -2.5, near: 3, far: 14 },
};

// ---------------------------------------------------------------- feito em código
// placa luminosa atrás da janela: o "céu" estourado que se vê pelo voil, como no render
function ceuLaFora({ material }) {
  const g = new THREE.PlaneGeometry(1.5, 1.3);
  g.translate(-0.23, 1.6, -1.75);
  return new THREE.Mesh(g, material('exterior'));
}

// paredes, aberturas e barrado terracota: recriadas com as medidas do modelo
function criaParedes(ctx) {
  const { caixaMesh, registra, criaSombra } = ctx;
  const BAR = 1.2;           // altura do barrado
  const H = SALA.alt;
  const paredes = {
    // parede da porta de entrada (barrado terracota)
    xmin: [
      // o barrado é uma lâmina de 4 mm do lado de dentro (2 mm para fora da parede): no corte,
      // a parede vista de fora é branca, e o miolo não tem faces no mesmo plano
      ...[[-1.695, 0.555], [1.255, 1.645]].flatMap(([a, b]) => [
        caixaMesh(-1.32, -1.22, 0, H, a, b, 'parede'),
        caixaMesh(-1.222, -1.218, 0, BAR, a, b, 'terracota')]),
      caixaMesh(-1.32, -1.22, 2.1, H, 0.555, 1.255, 'parede'),
    ],
    // parede da bancada, com a segunda porta. As paredes da bancada e da janela param 6 mm antes
    // das outras duas (e do barrado): a ponta encostada, no mesmo plano, piscava no corte
    ymin: [
      caixaMesh(-1.214, -1.12, 0, H, 1.545, 1.645, 'parede'),
      caixaMesh(-1.214, -1.12, 0, BAR, 1.543, 1.547, 'terracota'),
      caixaMesh(-1.12, -0.52, 2.1, H, 1.545, 1.645, 'parede'),
      caixaMesh(-0.52, 1.214, 0, H, 1.545, 1.645, 'parede'),
    ],
    // parede da janela: o peitoril é uma caixa só, de ponta a ponta. Com as laterais descendo
    // até o piso, as tampas das caixas ficavam dentro da parede, no mesmo plano, e o corte
    // baixo mostrava uma faixa branca riscada no meio do poché
    ymax: [
      caixaMesh(-1.214, 1.214, 0, 1.1, -1.695, -1.545, 'parede'),
      caixaMesh(-1.214, -0.83, 1.1, H, -1.695, -1.545, 'parede'),
      caixaMesh(-0.83, 0.37, 2.1, H, -1.695, -1.545, 'parede'),
      caixaMesh(0.37, 1.214, 1.1, H, -1.695, -1.545, 'parede'),
      ceuLaFora(ctx),
    ],
    // parede da cabeceira
    xmax: [caixaMesh(1.22, 1.37, 0, H, -1.695, 1.645, 'parede')],
  };
  const ordem = { xmax: 0.1, ymin: 0.18, xmin: 0.26, ymax: 0.34 };
  for (const [nome, partes] of Object.entries(paredes)) {
    const g = new THREE.Group();
    partes.forEach((m) => g.add(m));
    const p = registra(g, { cat: 1, anim: 'parede', parede: nome, nome: 'parede_' + nome, sombra: false, ancora: new THREE.Vector3(0, 0, 0) });
    criaSombra(p, g.clone());
    p.atraso = ordem[nome];
    p.duracao = 0.4;
  }
  // folhas das portas (não vieram no arquivo exportado)
  const porta1 = registra(caixaMesh(-1.268, -1.232, 0.002, 2.06, 0.595, 1.215, 'terracota'),
    { cat: 1, anim: 'batente', parede: 'xmin', nome: 'porta1_folha', sombra: false });
  porta1.atraso = 0.55;
  const porta2 = registra(caixaMesh(-1.09, -0.55, 0.002, 2.06, 1.607, 1.641, 'terracota'),   // entre as maçanetas
    { cat: 1, anim: 'batente', parede: 'ymin', nome: 'porta2_folha', sombra: false });
  porta2.atraso = 0.58;
}

// fitas de LED (também feitas no Lumion; recriadas aqui)
const LEDS = [
  // sob os armários da bancada, ao longo da parede
  { a: [-0.47, 1.295, 1.488], b: [1.18, 1.295, 1.488], alvo: [0.36, 0.6, 1.75], up: [0, 0, 1] },
  // sob os armários, no trecho da parede da cabeceira
  { a: [1.16, 1.295, 1.49], b: [1.16, 1.295, 0.53], alvo: [1.45, 0.6, 1.0], up: [1, 0, 0] },
  // sob a prateleira da cabeceira
  { a: [1.14, 1.385, 0.5], b: [1.14, 1.385, -1.06], alvo: [1.45, 0.75, -0.28], up: [1, 0, 0] },
  // sob os armários de cima da cabeceira: ilumina o letreiro e os livros
  { a: [1.12, 1.607, 0.5], b: [1.12, 1.607, -1.06], alvo: [1.45, 1.45, -0.28], up: [1, 0, 0] },
];

// mostrador do despertador (a textura original se perdeu na exportação do SketchUp):
// desenhado aqui e colocado sobre o fundo do relógio
function criaMostrador({ centro, normal, raio }, { material }) {
  const tam = 512;
  const cv = document.createElement('canvas');
  cv.width = cv.height = tam;
  const g = cv.getContext('2d');
  const c = tam / 2;
  g.fillStyle = '#f7f5f0';
  g.fillRect(0, 0, tam, tam);
  g.strokeStyle = '#2b2a28';
  g.fillStyle = '#2b2a28';
  for (let i = 0; i < 60; i++) {
    const a = (i / 60) * Math.PI * 2;
    const hora = i % 5 === 0;
    const r0 = c * (hora ? 0.8 : 0.86);
    const r1 = c * 0.92;
    g.lineWidth = hora ? 7 : 3;
    g.beginPath();
    g.moveTo(c + Math.sin(a) * r0, c - Math.cos(a) * r0);
    g.lineTo(c + Math.sin(a) * r1, c - Math.cos(a) * r1);
    g.stroke();
  }
  g.font = `500 ${Math.round(tam * 0.11)}px "Helvetica Neue", Arial, sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  for (let h = 1; h <= 12; h++) {
    const a = (h / 12) * Math.PI * 2;
    g.fillText(String(h), c + Math.sin(a) * c * 0.64, c - Math.cos(a) * c * 0.64 + tam * 0.004);
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const mat = material('mostrador');
  mat.map = tex;
  mat.side = THREE.FrontSide;
  const disco = new THREE.Mesh(new THREE.CircleGeometry(raio * 0.97, 64), mat);
  const n = new THREE.Vector3(...normal);
  disco.position.set(...centro).addScaledVector(n, 0.0008);
  disco.lookAt(disco.position.clone().add(n));
  return disco;
}

// atrás das frentes do gaveteiro e da porta da bancada (x0, x1, y0, y1, z0, z1), um pouco maior
// que elas e a 1,5 mm da face: mais fundo, a borda de cima de cada gaveta pegava luz e riscava de
// claro. Ver fechaFresta() na experiência
const FRESTAS = {
  gaveteiro: [0.228, 0.603, 0.021, 0.684, 0.9378, 0.939],
  bancada_group_40: [0.6013, 0.6025, 0.022, 0.684, 0.5255, 0.9378],
};
// puxadores redondos de madeira (estão no render, não no SketchUp): na quina de baixo
// de cada porta, nas posições medidas no render solar-24. p: centro na face da porta
const PUXADORES = {
  // armários da cabeceira (portas viradas para o quarto, -x; base em y = 1,65), em pares
  marcenaria_100: { p: [0.62, 1.682, -0.735], n: [-1, 0, 0] },
  marcenaria_99: { p: [0.62, 1.682, -0.645], n: [-1, 0, 0] },
  marcenaria_98: { p: [0.62, 1.682, 0.065], n: [-1, 0, 0] },
  marcenaria_101: { p: [0.62, 1.682, 0.155], n: [-1, 0, 0] },
  // armários da bancada (base em y = 1,33)
  marcenaria_76: { p: [0.62, 1.362, 0.915], n: [-1, 0, 0] },
  marcenaria_85: { p: [0.28, 1.362, 0.945], n: [0, 0, -1] },
  marcenaria_78: { p: [-0.095, 1.362, 0.945], n: [0, 0, -1] },
  marcenaria_77: { p: [-0.16, 1.362, 0.945], n: [0, 0, -1] },
};

function criaPuxador({ p, n }, { material }) {
  const g = new THREE.CylinderGeometry(0.0105, 0.0095, 0.016, 28);
  const m = new THREE.Mesh(g, material('puxador', true));
  const dir = new THREE.Vector3(...n);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
  m.position.set(...p).addScaledVector(dir, 0.008);
  return m;
}

let luzPendente = null;

export default {
  id: 'solar',
  modelo: 'modelos/solar.glb',
  glbGlobal: '__solarGLB',
  sala: SALA,
  paleta: PALETA,
  corEspecial(papel) {
    if (papel.startsWith('livro:')) {
      const n = parseInt(papel.replace(/\D+/g, ''), 10) || 0;
      return LIVROS[n % LIVROS.length];
    }
    if (papel.startsWith('planta:')) return PLANTA[papel] || '#5c7b45';
    return null;
  },
  acabamento: ACABAMENTO,
  emissivos: EMISSIVOS,
  transparente: TRANSPARENTE,
  tecidos: TECIDOS,
  textura: TEXTURA,
  mapas: ['madeira', 'piso', 'tecido', 'lona', 'sarja', 'voil', 'pintura'],
  onda: { dir: [0.62, 0, -0.78], desloc: 2.1, escala: 4.2 },
  cortina: { janelas: [[-0.98, -0.72, 0.26, 0.52, 0.95, 1.25, 2.0, 2.3]] },
  NOITE, DIA, SOL,
  janelas: [{ largura: 1.25, altura: 1.05, pos: [-0.23, 1.6, -1.44], alvo: [-0.23, 1.25, 1] }],
  // o quarto fotografado em cubo para o reflexo e a luz rebatida
  ambientes: [{ nome: 'quarto', min: [SALA.xMin, 0, SALA.zMin], max: [SALA.xMax, SALA.alt, SALA.zMax], pos: [0, 1.3, 0.2] }],
  rebate: { pos: [0.3, 1.75, -0.2], distancia: 4 },
  frente: { pos: [-0.6, 1.9, -2.6], alvo: [0.2, 1.0, 0.8] },
  geral: { pos: [0, 2.3, 0], distancia: 6 },
  limites: { alvo: [[-1.4, 0.05, -1.7], [1.4, 2.5, 1.7]], cam: [[-9, 0.12, -9], [9, 10, 9]] },
  poses: {
    0: { pos: [-0.01, 8.4, 0], alvo: [0, 0, 0], fov: 30 },
    1: { pos: [-0.01, 8.4, 0], alvo: [0, 0, 0], fov: 30 },
    2: { pos: [-3.7, 3.6, -3.4], alvo: [0.35, 0.75, 0.55], fov: 32 },
    3: { pos: [-4.2, 5.4, -2.6], alvo: [0.1, 0.4, 0.2], fov: 32 },
    4: { pos: [-3.3, 2.6, -2.9], alvo: [0.3, 0.5, 0.15], fov: 34 },
    5: { pos: [-0.9, 1.3, -1.38], alvo: [0.5, 1.05, 0.6], fov: 60 },
    6: { pos: [-1.0, 1.25, 1.35], alvo: [0.0, 1.05, -1.2], fov: 55 },
    // câmera do render solar-24, calculada a partir de 8 pontos casados entre a imagem e o modelo (erro médio ~5 px)
    7: { pos: [-0.953, 1.248, -1.423], alvo: [0.53, 1.18, 0.588], fov: 53.25, render: true },
  },
  // atalhos de vista (um ambiente só): de cima e de fora, com o corte de casa de bonecas
  comodos: [
    { nome: 'Geral', pose: { pos: [-4.75, 3.65, -4.2], alvo: [0.15, 0.82, 0.15], fov: 30 } },
    { nome: 'Planta', pose: { pos: [-0.01, 8.4, 0], alvo: [0, 0, 0], fov: 30 } },
    { nome: 'Cama', pose: { pos: [-4.3, 3.9, -0.35], alvo: [0.35, 0.5, -0.35], fov: 34 } },
    { nome: 'Bancada', pose: { pos: [0.25, 3.9, -4.3], alvo: [0.25, 0.7, 0.9], fov: 34 } },
  ],
  // trechos de parede do corte de casa de bonecas ([eixo da normal, x0, z0, x1, z1]); o teto
  // só aparece com a câmera dentro, na altura dos olhos
  paredes: {
    segmentos: [
      ['x', -1.32, -1.695, -1.218, 1.645],   // porta de entrada (barrado)
      ['z', -1.22, 1.543, 1.22, 1.645],      // bancada, com a segunda porta
      ['z', -1.22, -1.76, 1.22, -1.545],     // janela (com o céu lá fora)
      ['x', 1.22, -1.695, 1.37, 1.645],      // cabeceira (o ripado fica na folga de 4 cm)
    ],
    dentro: (cp) => cp.x > SALA.xMin && cp.x < SALA.xMax && cp.z > SALA.zMin && cp.z < SALA.zMax && cp.y < SALA.alt,
  },

  preparaPeca(obj, ex, ctx) {
    // o topo da laje e o fundo das paredes ficam no mesmo plano: com a parede cortada, o miolo
    // escuro e a laje brigavam em riscos. A laje recua, como a camada "base" dos outros projetos
    // (aqui ela usa o mesmo material "branco" da janela, que não pode recuar)
    if (obj.name === 'laje') {
      obj.traverse((o) => { if (o.isMesh) Object.assign(o.material, { polygonOffset: true, polygonOffsetFactor: 6, polygonOffsetUnits: 12 }); });
    }
    // as dobras do fundo da cortina encostavam no caixilho da janela e o atravessavam
    if (obj.name === 'cortina') {
      // voil: dobras rasas (metade da profundidade do modelo) e afastadas do caixilho
      const fundo = -1.545;
      obj.scale.z = 0.5;
      obj.position.z = fundo + 0.018 - fundo * 0.5;
    }
    if (ex.mostrador) obj.add(criaMostrador(ex.mostrador, ctx));
    if (PUXADORES[obj.name]) obj.add(criaPuxador(PUXADORES[obj.name], ctx));
    if (FRESTAS[obj.name]) ctx.fechaFresta(obj, FRESTAS[obj.name]);
  },

  extras(ctx) {
    criaParedes(ctx);
    LEDS.forEach((d, i) => ctx.criaFita(d, { atraso: 0.25 + i * 0.12, duracao: 0.45 }));
    luzPendente = new THREE.PointLight('#ffc994', 0, 3, 2);
    ctx.scene.add(luzPendente);
  },

  // ordem e tempo das animações dentro de cada fase
  organiza({ pecas }) {
    const por = (cat) => pecas.filter((p) => p.cat === cat);
    const c = (p) => p.caixa.getCenter(new THREE.Vector3());
    // 01
    const pisos = por(1).filter((p) => p.anim === 'piso').sort((a, b) => c(a).x - c(b).x);
    pisos.forEach((p, i) => { p.atraso = (i / Math.max(1, pisos.length - 1)) * 0.12; p.duracao = 0.3; });
    por(1).filter((p) => p.nome.includes('batente') || p.nome === 'janela' || p.nome === 'interruptor')
      .forEach((p, i) => { p.atraso = 0.5 + i * 0.02; p.duracao = 0.3; });
    por(1).filter((p) => p.nome.includes('macaneta')).forEach((p) => { p.atraso = 0.66; p.duracao = 0.25; });
    // 02: bancada, ripado e então os módulos de cima, em ordem ao longo do L
    por(2).forEach((p) => {
      if (p.nome.startsWith('bancada')) { p.atraso = 0; p.duracao = 0.25; }
      if (p.nome === 'gaveteiro') { p.atraso = 0.2; p.duracao = 0.25; }
      if (p.nome === 'ripado_bancada') { p.atraso = 0.08; p.duracao = 0.4; }
      if (p.nome === 'ripado_cabeceira') { p.atraso = 0.3; p.duracao = 0.4; }
      if (p.nome === 'cabideiro') { p.atraso = 0.82; p.duracao = 0.18; }
    });
    const modulos = por(2).filter((p) => p.nome.startsWith('marcenaria'))
      .sort((a, b) => (c(a).x + (-c(a).z)) - (c(b).x + (-c(b).z)));
    modulos.forEach((p, i) => { p.atraso = 0.3 + (i / Math.max(1, modulos.length - 1)) * 0.5; p.duracao = 0.2; });
    // 04
    por(4).forEach((p) => {
      if (p.nome === 'cama') { p.atraso = 0; p.duracao = 0.55; }
      if (p.nome === 'cadeira') { p.atraso = 0.4; p.duracao = 0.55; }
    });
    // 05
    por(5).forEach((p) => { if (p.nome === 'pendente') { p.atraso = 0.05; p.duracao = 0.45; } });
    // 06
    const ordem6 = { almofadas: 0, cortina: 0.1, livros: 0.3, letreiro: 0.42, relogio: 0.5, planta: 0.56, notebook: 0.62 };
    por(6).forEach((p) => { p.atraso = ordem6[p.nome] ?? 0.5; p.duracao = p.nome === 'cortina' ? 0.55 : 0.35; });
  },

  // teto, caixilho da janela e cortina também seguram o sol quando dissolvidos
  sombras({ pecas, criaSombra, profCortina }) {
    for (const p of pecas) {
      if (p.nome === 'teto' || p.nome === 'janela') criaSombra(p, p.pivo.children[0].children[0].clone());
      if (p.nome === 'cortina') criaSombra(p, p.pivo.children[0].children[0].clone(), profCortina);
    }
    const pend = pecas.find((p) => p.nome === 'pendente');
    if (pend) {
      const c = pend.caixa.getCenter(new THREE.Vector3());
      luzPendente.position.set(c.x, pend.caixa.min.y + 0.065, c.z);   // centro do globo
    }
  },

  // luzes do Solar na etapa 05: pendente, letreiro e a "janela" estourada lá fora
  luzes({ pecas, estado, cl }, n) {
    const pend = pecas.find((p) => p.nome === 'pendente');
    const pendOn = pend ? cl((estado.prog[5] - pend.atraso) / pend.duracao) : 0;
    // o pendente é decorativo: globo leitoso aceso, luz baixa (antes estourava a imagem)
    luzPendente.intensity = NOITE.pendente * n * pendOn;
    for (const p of pecas) {
      for (const m of p.mats) {
        const papel = m.userData.papel;
        if (papel === 'globo') m.emissiveIntensity = 1.25 * n * pendOn;
        else if (papel === 'letreiro') m.emissiveIntensity = 1.1 * n;
        else if (papel === 'exterior') m.emissiveIntensity = 1.35;
      }
    }
  },
};
