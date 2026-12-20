// Projeto Apartamento 505 (estar, jantar, cozinha, dormitório e banho): cores, luz,
// poses e montagem. Medidas em metros, origem no centro do piso do apartamento.
// X vai do banho e do dormitório (negativo) para a parede da cozinha e do sofá;
// Z negativo é a fachada das janelas da sala; Z positivo, a porta de entrada.
// Do SketchUp (cm): X = (x - 366) / 100, Y = (z - 10) / 100, Z = -(y - 242,5) / 100.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// planta (piso acabado): banho e dormitório a oeste, cozinha ao sul, estar e jantar ao norte
const APTO = { xMin: -3.5, xMax: 3.5, zSala: -1.725, zQuarto: -2.275, zMax: 2.275, xQuarto: -0.93, alt: 2.39 };

// Antes da etapa 03 tudo é maquete branca; a etapa 03 leva cada material à cor do projeto.
// Cores tiradas dos renders (bordô, verde-oliva, madeira escura, voil de linho).
const PALETA = {
  base: '#e4ded6', laca: '#efeae3', branco: '#f3f1ed',
  parede: '#fbf4ec', teto: '#f2ece4', bordo_parede: '#6a120b', bordo: '#6e0f08', verde: '#57552f',
  piso: '#6b3a1f', pastilha: '#ece8e1', zellige: '#2f5b3d', granito: '#efe9e1', terrazzo: '#e8e2d9',
  madeira: '#9a5b2e', porta: '#efebe5', esquadria: '#f2f1ee', vidro: '#d6dfe2', canelado: '#efe3d2',
  espelho: '#e6e3de', dourado: '#c8955a', cobre: '#b8734e', inox: '#c9c9c7', cromo: '#d2d2cf',
  preto: '#262423', vidro_escuro: '#141416', eletro: '#1e1e20', eletro_cinza: '#3b3b3d', louca: '#f4f2ee',
  sofa: '#473e1d', veludo: '#a51f18', cortina: '#e3d3bf', tapete: '#701610', couro: '#5b3b29',
  lencol: '#55603a', travesseiro: '#ede8df', colchao: '#f0ece5',
  palha: '#c99a5e', lampada: '#fff4e2', spot: '#fff6ea', quadro: '#ffffff', led: '#fff1dc',
};
const ACABAMENTO = {
  cromo: { metalness: 1, roughness: 0.25 }, inox: { metalness: 0.9, roughness: 0.32 },
  dourado: { metalness: 1, roughness: 0.3 }, cobre: { metalness: 1, roughness: 0.32 },
  // espelho: reflete a cena capturada do lugar do espelho (experiencia.js, espelhos)
  espelho: { metalness: 1, roughness: 0.035, envMapIntensity: 1 }, vidro: { roughness: 0.05 }, canelado: { roughness: 0.15 },
  preto: { roughness: 0.45 }, vidro_escuro: { roughness: 0.08, metalness: 0.4 }, eletro: { roughness: 0.3, metalness: 0.3, envMapIntensity: 0.45 }, eletro_cinza: { roughness: 0.4, metalness: 0.5 },
  laca: { roughness: 0.5 }, bordo: { roughness: 0.45 }, madeira: { roughness: 0.55 },
  // taco envernizado: brilho de verniz, reflete o cômodo (render 5)
  piso: { roughness: 0.22 },
  zellige: { roughness: 0.18 }, granito: { roughness: 0.3 }, terrazzo: { roughness: 0.45 }, louca: { roughness: 0.2 },
  pastilha: { roughness: 0.4 }, porta: { roughness: 0.5 }, esquadria: { roughness: 0.4 },
  sofa: { roughness: 1 }, veludo: { roughness: 0.9 }, cortina: { roughness: 0.95 }, tapete: { roughness: 1 },
  lencol: { roughness: 1 }, travesseiro: { roughness: 1 }, colchao: { roughness: 1 }, couro: { roughness: 0.6 },
  palha: { roughness: 0.9 }, lampada: { roughness: 0.8, envMapIntensity: 0.12 }, spot: { roughness: 0.8 },
};
const EMISSIVOS = { led: '#ffb468', lampada: '#ffe2bd', spot: '#ffe6c8', cortina: '#000000', canelado: '#000000' };
const TRANSPARENTE = { vidro: 0.14, canelado: 0.62, cortina: 1 };
const TECIDOS = new Set(['sofa', 'veludo', 'lencol', 'travesseiro', 'colchao', 'cortina']);

// tinta acrílica fosca: relevo de rolo fino (ladrilho de 45 cm, grão de 3 a 6 mm) e baixo; com
// ladrilho de 90 cm e normal 0,4, o grão de 1 cm parecia massa texturizada
const PINTURA = { mapa: 'pintura', escala: 0.45, contraste: [0.04, 0.04, 0.05], normal: 0.1 };
const GRANILITE = { mapa: 'granilite', escala: 0.45, contraste: [0.32, 0.34, 0.36], normal: 0.3, rugosidade: 0.15 };
const TEXTURA = {
  parede: PINTURA, teto: PINTURA, base: PINTURA, bordo_parede: PINTURA, verde: PINTURA,
  laca: { ...PINTURA, normal: 0.05 }, bordo: { ...PINTURA, normal: 0.12 }, porta: { ...PINTURA, normal: 0.03 },
  // espinha de peixe: régua de 9 cm (ladrilho de 5√2 réguas); giro: as fileiras correm ao longo de X
  // as madeiras são coloridas (veio, anel e tom de cada régua): contraste 2 reproduz a textura inteira
  piso: { mapa: 'espinha', escala: 0.64, contraste: [2, 2, 2], normal: 0.7, rugosidade: 0.35, giro: true },
  madeira: { mapa: 'madeira', escala: 0.62, contraste: [1.8, 1.8, 1.8], normal: 0.6, rugosidade: 0.25 },
  zellige: { mapa: 'zellige', escala: 0.6, contraste: [0.3, 0.26, 0.3], normal: 1.4, rugosidade: 0.2 },
  pastilha: { ...GRANILITE, escala: 0.6 }, granito: GRANILITE, terrazzo: { ...GRANILITE, escala: 0.3 },
  canelado: { mapa: 'canelado', escala: 0.48, contraste: [0.25, 0.25, 0.25], normal: 1.2 },
  sofa: { mapa: 'lona', escala: 0.12, contraste: [0.3, 0.32, 0.36], normal: 1.1 },
  veludo: { mapa: 'tecido', escala: 0.09, contraste: [0.12, 0.12, 0.14], normal: 0.5 },
  lencol: { mapa: 'sarja', escala: 0.1, contraste: [0.26, 0.28, 0.32], normal: 0.9 },
  travesseiro: { mapa: 'tecido', escala: 0.075, contraste: [0.1, 0.1, 0.11], normal: 0.55 },
  colchao: { mapa: 'tecido', escala: 0.075, contraste: [0.1, 0.1, 0.11], normal: 0.55 },
  cortina: { mapa: 'voil', escala: 0.55, contraste: [0.16, 0.17, 0.19], normal: 0.6 },
  tapete: { mapa: 'tapete', escala: 2.0, contraste: [0.1, 0.1, 0.1], normal: 0.6, cor2: '#efe2d4' },
  palha: { mapa: 'lona', escala: 0.05, contraste: [0.6, 0.65, 0.7], normal: 1.4 },
};

// luz da etapa 05 em diante (render 05): fim de tarde, sol baixo e alaranjado pela cortina,
// LED sob os armários da cozinha, spots e o pendente de palha
const NOITE = {
  // calibrado contra o render 5 com regioes.py. A luz rebatida de verdade vem dos cômodos
  // fotografados em cubo (capturado); o céu é só o preenchimento que falta
  ceu: 0.6, corCeu: new THREE.Color('#a07858'), corChao: new THREE.Color('#ffa060'),
  // pouco reflexo do ambiente neutro: senão o bordô e o oliva desbotam
  ambiente: 0.065,
  capturado: 0.6,
  sol: 2.86, corSol: new THREE.Color('#ffb066'),
  janela: 2.08, corJanela: new THREE.Color('#ffc890'),
  rebate: 0.2,
  frente: 0.26, corFrente: new THREE.Color('#ffb878'),
  geral: 0.25, corGeral: new THREE.Color('#ffb070'),
  led: 10, ledBrilho: 8,
  // o pendente do hall fica perto da câmera do render: é ele que acende o pilar e a parede branca
  pendente: 3.9, hall: 7.5, corHall: new THREE.Color('#ffe6cc'), spots: 1.2, luminaria: 0.455, facho: 3.5, corFacho: new THREE.Color('#ffd2a0'),
  cortina: 0.22,
};
const DIA = {
  ceu: 0.45, corCeu: new THREE.Color('#fbf6f0'), corChao: new THREE.Color('#cdbfb1'),
  ambiente: 0.32, capturado: 0.6, sol: 5.0, janela: 1.6, rebate: 0.45, cortina: 0.6,
  corJanela: new THREE.Color('#f6f1ea'), corGeral: new THREE.Color('#fff0e2'),
};
// o sol entra pelas janelas da sala (fachada de Z negativo) e risca a cortina, a mesa e o piso
const SOL = {
  alvo: new THREE.Vector3(1.0, 0.6, -0.2),
  dia: new THREE.Vector3(-0.3, 0.62, -0.72).normalize(),
  tarde: new THREE.Vector3(-0.42, 0.4, -0.81).normalize(),
  corDia: new THREE.Color('#fff5ea'),
  camera: { left: -5, right: 5, top: 5, bottom: -5, near: 2, far: 18 },
  mapa: 2048,
};

// fitas de LED sob as prateleiras de madeira da cozinha, rentes à parede: lavam o verde de
// dourado, de cima para baixo (renders 5 e 9). Feitas no Lumion; recriadas aqui
const LEDS = [
  { a: [0.95, 1.355, 2.2], b: [2.79, 1.355, 2.2], alvo: [1.87, 0.6, 2.32], up: [0, 0, 1] },
  { a: [3.42, 1.355, 0.80], b: [3.42, 1.355, 1.94], alvo: [3.54, 0.6, 1.37], up: [1, 0, 0] },
];

// luzes pontuais da etapa 05 (posições do modelo)
const PONTOS = [
  { nome: 'pendente', pos: [0.03, 1.45, -0.865], cor: '#ffc994', dist: 4, chave: 'pendente' },
  { nome: 'luminaria_piso', pos: [3.6, 1.32, -0.55], cor: '#ffc28a', dist: 3, chave: 'luminaria' },
  { nome: 'pendente_hall', pos: [-1.21, 1.84, 0.92], cor: '#ffc994', dist: 6, chave: 'hall' },
];
const luzes = [];
const LAVADORA = '#4a3a32';

// fachos dos spots de embutir (cones para baixo, sem sombra): cozinha, sala, quarto e banho
const SPOTS = [[2.12, 2.35, 1.222], [2.48, 2.35, -0.55], [-2.295, 2.35, -0.825], [-2.565, 2.27, 1.12]];
const fachos = [];

// obras dos quadros: recortes retificados dos renders do escritório (sala: render 5, pela
// câmera do solvePnP; quarto: render 12). Vão como imagem na face da obra, sem UV no modelo.
const OBRAS = { quadro_sala1: '505-quadro1.webp', quadro_sala2: '505-quadro2.webp', quadro_quarto: '505-quadro3.webp' };
const carregaObra = (arquivo, ctx) => {
  const t = new THREE.TextureLoader().load(new URL(`renders/${arquivo}`, document.baseURI).href, () => ctx.redesenha());
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
};

function poeObra(obj, arquivo, ctx) {
  obj.traverse((o) => {
    if (!o.isMesh || o.material.userData.papel !== 'quadro') return;
    const g = o.geometry;
    g.computeBoundingBox();
    const b = g.boundingBox;
    // quadros nas paredes leste (x > 0, visto olhando para +X: a direita é +Z) e oeste
    const leste = b.min.x + b.max.x > 0;
    const pos = g.getAttribute('position');
    const uv = new Float32Array(pos.count * 2);
    for (let i = 0; i < pos.count; i++) {
      const u = (pos.getZ(i) - b.min.z) / (b.max.z - b.min.z);
      uv[i * 2] = leste ? u : 1 - u;
      uv[i * 2 + 1] = (pos.getY(i) - b.min.y) / (b.max.y - b.min.y);
    }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    o.material.map = carregaObra(arquivo, ctx);
    o.material.needsUpdate = true;
  });
}

// fruteira da mesa de jantar: cesto quadrado de arame de cobre, aberto em cima (o do arquivo
// tinha 191 mil triângulos e virava uma mancha). Medidas do cesto original: base de 18 cm,
// boca de 34 cm, 10 cm de altura, sobre o tampo (0,80 m).
const FRUTEIRA = { centro: [0.017, 0.805, -0.795], base: 0.09, boca: 0.17, altura: 0.104, fio: 0.0022 };
function criaFruteira({ registra, material }) {
  const { centro: [cx, y0, cz], base, boca, altura, fio } = FRUTEIRA;
  const y1 = y0 + altura;
  const partes = [];
  const _a = new THREE.Vector3();
  const _b = new THREE.Vector3();
  const liga = (a, b, r = fio) => {
    _a.set(...a); _b.set(...b);
    const g = new THREE.CylinderGeometry(r, r, _a.distanceTo(_b), 5, 1, true);
    g.translate(0, _a.distanceTo(_b) / 2, 0);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), _b.clone().sub(_a).normalize()));
    g.translate(..._a.toArray());
    partes.push(g);
  };
  // um lado: ponto da aresta a uma fração u (-1 a 1), na altura h (0 a 1)
  const lado = (k, u, h) => {
    const m = base + (boca - base) * h;
    const p = [[m, u * m], [-u * m, m], [-m, -u * m], [u * m, -m]][k];
    return [cx + p[0], y0 + altura * h, cz + p[1]];
  };
  for (let k = 0; k < 4; k++) {
    // fios inclinados (cinco por lado, contando a quina)
    for (const u of [-1, -0.6, -0.2, 0.2, 0.6]) liga(lado(k, u, 0), lado(k, u, 1));
    // anéis: base, meio e a boca (mais grossa)
    for (const [h, r] of [[0, fio], [0.5, fio], [1, fio * 1.7]]) liga(lado(k, -1, h), lado(k, 1, h), r);
  }
  // grelha do fundo
  for (const u of [-0.5, 0, 0.5]) {
    liga([cx + u * base, y0 + 0.001, cz - base], [cx + u * base, y0 + 0.001, cz + base]);
    liga([cx - base, y0 + 0.001, cz + u * base], [cx + base, y0 + 0.001, cz + u * base]);
  }
  // fio fino: cor de cobre sem o metal (à noite o metal só reflete o ambiente escuro e o fio some)
  const malha = new THREE.Mesh(mergeGeometries(partes), material('cor:#b06a3e'));
  const grupo = new THREE.Group();
  grupo.add(malha);
  registra(grupo, { cat: 6, anim: 'surge', nome: 'fruteira' });
}

// ordem dentro de cada fase (atraso, duração), pelo nome da peça
const ORDEM = {
  1: {
    piso_madeira: [0, 0.3], piso_banho: [0.05, 0.25], piso_box: [0.08, 0.22], soleira: [0.1, 0.2],
    parede_leste: [0.12, 0.4], parede_norte: [0.18, 0.4], parede_sul: [0.24, 0.4], parede_oeste: [0.3, 0.4],
    parede_quarto: [0.34, 0.4], parede_int_cozinha: [0.38, 0.35], parede_int_quarto: [0.42, 0.35],
    parede_int_banho: [0.46, 0.35], parede_int_hall: [0.48, 0.35],
    porta_entrada: [0.62, 0.3], porta_quarto: [0.66, 0.3], porta_banho: [0.7, 0.3],
    janela_sala: [0.6, 0.3], janela_sala2: [0.64, 0.3], janela_quarto: [0.68, 0.3], interruptores: [0.74, 0.25],
  },
  2: {
    cozinha_baixo: [0, 0.25], bancada_cozinha: [0.18, 0.2], cozinha_alto: [0.28, 0.22],
    prateleira_cozinha: [0.66, 0.18], prateleira_cozinha2: [0.7, 0.18],
    closet: [0.08, 0.25], closet_gavetas: [0.3, 0.25], gabinete_banho: [0.14, 0.22],
    banco: [0.36, 0.22], ripado: [0.42, 0.4], rack: [0.5, 0.22], rack_ripado: [0.56, 0.22], prateleira_sala: [0.76, 0.18], aparador: [0.58, 0.2],
  },
  4: {
    sofa: [0, 0.5], mesa: [0.12, 0.4], cadeira1: [0.28, 0.45], cadeira2: [0.34, 0.45], banco_estofado: [0.42, 0.35],
    cama: [0.06, 0.5], criado: [0.3, 0.35], geladeira: [0.16, 0.4], forno: [0.44, 0.3], lavadora: [0.48, 0.3],
    cooktop: [0.52, 0.28], cuba_cozinha: [0.56, 0.28], vaso: [0.22, 0.35], cuba_banho: [0.32, 0.3],
    chuveiro: [0.5, 0.3], box: [0.58, 0.32], tv: [0.62, 0.3], tv_quarto: [0.66, 0.3],
  },
  5: { spots: [0.04, 0.35], pendente: [0.1, 0.45], pendente_hall: [0.2, 0.4], luminaria_piso: [0.3, 0.4],
    arandela_banho: [0.38, 0.3], arandela_quarto: [0.42, 0.3] },
  6: {
    cortina: [0, 0.55], tapete: [0.06, 0.3], quadro_sala1: [0.2, 0.3], quadro_sala2: [0.24, 0.3], quadro_quarto: [0.28, 0.3],
    espelho_sala: [0.26, 0.3], espelho_quarto: [0.3, 0.3], espelho_hall: [0.32, 0.3], espelho_banho: [0.34, 0.3],
    palmeira: [0.4, 0.4], planta_banho: [0.46, 0.3], bonsai_quarto: [0.48, 0.3], bonsai_cozinha: [0.5, 0.3],
    plantas_rack: [0.44, 0.35], cacto: [0.52, 0.3], fruteira: [0.56, 0.28], frutas: [0.62, 0.3], potes: [0.62, 0.28], utensilios: [0.64, 0.28],
    esculturas: [0.56, 0.3], escultura_prateleira: [0.58, 0.3], roupas: [0.5, 0.4], cabideiro: [0.66, 0.28],
    cesto_banho: [0.68, 0.28], acessorios_banho: [0.7, 0.28], despertador: [0.72, 0.25], objetos_quarto: [0.74, 0.25],
    alexa_sala: [0.76, 0.22],
  },
};

export default {
  id: 'apto505',
  modelo: 'modelos/505.glb',
  glbGlobal: '__apto505GLB',
  paleta: PALETA,
  acabamento: ACABAMENTO,
  emissivos: EMISSIVOS,
  transparente: TRANSPARENTE,
  tecidos: TECIDOS,
  textura: TEXTURA,
  mapas: ['madeira', 'tecido', 'lona', 'sarja', 'voil', 'pintura', 'espinha', 'zellige', 'canelado', 'granilite', 'tapete'],
  // a onda de cor atravessa o apartamento da cozinha para o dormitório
  onda: { dir: [-0.8, 0, -0.6], desloc: 4.4, escala: 8.8 },
  // as duas janelas da sala atrás do voil (coordenadas da cortina)
  cortina: {
    tom: [1.0, 0.8, 0.52],
    janelas: [
      [-0.62, -0.42, 0.83, 1.03, 1.0, 1.3, 1.95, 2.2],
      [2.03, 2.23, 2.98, 3.18, 1.0, 1.3, 1.95, 2.2],
    ],
  },
  NOITE, DIA, SOL,
  janelas: [
    { largura: 1.4, altura: 1.0, pos: [0.205, 1.6, -1.6], alvo: [0.205, 1.25, 1] },
    { largura: 0.95, altura: 1.0, pos: [2.605, 1.6, -1.6], alvo: [2.605, 1.25, 1] },
    { largura: 1.1, altura: 1.0, pos: [-2.295, 1.6, -2.15], alvo: [-2.295, 1.25, 0] },
  ],
  rebate: { pos: [1.5, 1.7, -0.6], distancia: 6 },
  frente: { pos: [-3.0, 1.9, 0.9], alvo: [2.0, 1.0, -0.5] },
  geral: { pos: [1.0, 2.2, -0.2], distancia: 8 },
  chao: -0.151,
  limites: { alvo: [[-3.7, 0.05, -2.5], [3.7, 2.4, 2.5]], cam: [[-13, 0.12, -13], [13, 15, 13]] },
  distanciaMax: 19,
  duracao: { 1: 2.8, 2: 3.6, 3: 2.8, 4: 2.6, 5: 2.6, 6: 3.0, 7: 0.1 },
  poses: {
    0: { pos: [0, 10.8, 0.01], alvo: [0, 0, 0], fov: 30 },
    1: { pos: [0, 10.8, 0.01], alvo: [0, 0, 0], fov: 30 },
    2: { pos: [1.2, 5.2, -6.6], alvo: [0.9, 0.8, 0.9], fov: 32 },
    3: { pos: [-5.8, 7.6, -5.8], alvo: [0.2, 0.3, 0.2], fov: 32 },
    4: { pos: [5.6, 4.4, -5.2], alvo: [0.4, 0.5, 0.1], fov: 34 },
    5: { pos: [3.2, 1.4, -1.4], alvo: [0.0, 1.2, 1.2], fov: 60 },
    6: { pos: [-0.6, 1.4, -1.45], alvo: [3.0, 1.1, -0.7], fov: 55 },
    // câmera do render 5, por solvePnP (erro médio 4,9 px em 6000 px). A câmera do Lumion fica dentro do
    // quarto, atrás da parede e da porta: "perto" corta o que está a menos de 0,85 m (o cacto do hall
    // também não aparece no render).
    7: { pos: [-1.415, 1.193, 0.591], alvo: [1.084, 1.143, 0.580], fov: 44.25, render: true, perto: 0.85 },
  },
  // atalhos para os ambientes: vistas de cima, de fora, com o corte de casa de bonecas
  comodos: [
    { nome: 'Geral', pose: { pos: [-6.2, 7.0, -6.2], alvo: [0.6, 0.55, 1.0], fov: 30 } },
    { nome: 'Planta', pose: { pos: [0, 10.8, 0.01], alvo: [0, 0, 0], fov: 30 } },
    { nome: 'Estar e jantar', pose: { pos: [1.4, 4.9, -4.4], alvo: [1.4, 0.5, -0.45], fov: 34 } },
    { nome: 'Cozinha', pose: { pos: [1.6, 4.7, -2.1], alvo: [1.6, 0.7, 1.5], fov: 34 } },
    { nome: 'Dormitório', pose: { pos: [2.8, 5.2, -0.9], alvo: [-2.2, 0.55, -0.8], fov: 34 } },
    { nome: 'Banho', pose: { pos: [0.6, 4.6, -1.5], alvo: [-2.45, 0.7, 1.45], fov: 34 } },
  ],
  // no corte, as roupas penduradas somem inteiras (cortadas, viravam cabides soltos no ar)
  corte: { inteiras: ['cortina', 'roupas', 'cabideiro'] },
  // cômodos fotografados em cubo para o reflexo e a luz rebatida: caixa (min, max) e o ponto
  // de onde se fotografa, no meio do cômodo
  // o piso de madeira passa pelo estar, pelo hall, pela cozinha e pelo quarto: uma cópia por cômodo
  divididas: ['piso_madeira'],
  ambientes: [
    { nome: 'estar', min: [-0.93, 0, -1.725], max: [3.505, 2.39, 0.625], pos: [1.3, 1.3, -0.5] },
    { nome: 'cozinha', min: [-1.485, 0, 0.775], max: [3.505, 2.39, 2.265], pos: [1.6, 1.3, 1.5] },
    { nome: 'quarto', min: [-3.49, 0, -2.275], max: [-1.095, 2.39, 0.625], pos: [-2.3, 1.3, -0.8] },
    { nome: 'banho', min: [-3.49, 0, 0.775], max: [-1.635, 2.39, 2.265], pos: [-2.55, 1.3, 1.5] },
  ],
  // o SketchUp tem o bordô, o verde e o zellige como faces no mesmo plano do branco da parede,
  // e o piso no plano do topo da laje: a camada de baixo recua (ver material() na experiência)
  camadas: { base: 3, parede: 2, laca: 2, porta: 2, bordo_parede: 1 },
  paredes: {
    // trechos retos de parede para o corte de casa de bonecas: [eixo da normal, x0, z0, x1, z1],
    // medidos nas faces das paredes do modelo; cada um desce inteiro ou fica de pé
    segmentos: [
      ['x', -3.66, -2.44, -3.49, 2.42],      // oeste (quarto e banho)
      ['x', -3.49, 1.465, -3.215, 2.265],    // duto no canto do banho
      ['x', -1.095, -2.44, -0.93, 0.775],    // quarto | estar (com o dente da fachada)
      ['x', -1.635, 0.775, -1.485, 2.275],   // banho | hall
      ['x', 3.505, -1.89, 3.67, 2.42],       // leste (estar e cozinha)
      ['z', -3.66, -2.44, -0.93, -2.275],    // fachada do quarto
      ['z', -1.095, -1.89, 3.67, -1.725],    // fachada do estar
      ['z', -3.49, 0.625, -0.93, 0.775],     // quarto | banho e hall
      ['z', 1.355, 0.625, 3.505, 0.775],     // estar | cozinha
      ['z', -3.66, 2.265, 3.67, 2.425],      // sul (banho, entrada e cozinha)
      ['z', 2.805, 1.965, 3.505, 2.275],     // nicho da cozinha
      ['z', 0.705, 2.125, 2.805, 2.275],     // sanca da cozinha
    ],
    dentro: (cp) => cp.x > APTO.xMin && cp.x < APTO.xMax && cp.z < APTO.zMax
      && cp.z > (cp.x < APTO.xQuarto ? APTO.zQuarto : APTO.zSala) && cp.y < APTO.alt,
  },

  preparaPeca(obj, ex, ctx) {
    if (OBRAS[obj.name]) poeObra(obj, OBRAS[obj.name], ctx);
    // a lavadora do render é grafite com fundo bronze, mais clara que o preto dos outros eletros
    if (obj.name === 'lavadora') {
      obj.traverse((o) => {
        if (o.isMesh && o.material.userData.papel === 'eletro') o.material.userData.u.uCor.value.set(LAVADORA);
      });
    }
  },

  extras(ctx) {
    criaFruteira(ctx);
    LEDS.forEach((d, i) => ctx.criaFita(d, { atraso: 0.22 + i * 0.1, duracao: 0.4 }));
    for (const [x, y, z] of SPOTS) {
      const f = new THREE.SpotLight(NOITE.corFacho, 0, 6, 0.75, 0.85, 2);
      f.position.set(x, y, z);
      f.target.position.set(x, 0, z);
      ctx.scene.add(f, f.target);
      fachos.push(f);
    }
    for (const l of PONTOS) {
      const luz = new THREE.PointLight(l.cor, 0, l.dist, 2);
      luz.position.set(...l.pos);
      ctx.scene.add(luz);
      luzes.push({ ...l, luz });
    }
  },

  organiza({ pecas }) {
    for (const p of pecas) {
      const o = ORDEM[p.cat]?.[p.nome];
      if (o) { [p.atraso, p.duracao] = o; continue; }
      // portas de vidro canelado: descem uma a uma ao longo do L
      if (p.nome.startsWith('cozinha_porta')) continue;
      p.atraso = p.cat === 6 ? 0.5 : 0.3;
      p.duracao = 0.3;
    }
    const portas = pecas.filter((p) => p.nome.startsWith('cozinha_porta'))
      .sort((a, b) => a.caixa.getCenter(new THREE.Vector3()).x - b.caixa.getCenter(new THREE.Vector3()).x);
    portas.forEach((p, i) => { p.atraso = 0.38 + (i / Math.max(1, portas.length - 1)) * 0.3; p.duracao = 0.2; });
  },

  sombras({ pecas, criaSombra, profCortina }) {
    for (const p of pecas) {
      if (p.nome === 'teto' || p.nome.startsWith('janela')) criaSombra(p, p.pivo.children[0].children[0].clone());
      if (p.nome === 'cortina') criaSombra(p, p.pivo.children[0].children[0].clone(), profCortina);
      // as paredes externas seguram o sol quando dissolvidas
      if (p.nome === 'parede_norte' || p.nome === 'parede_quarto' || p.nome === 'parede_oeste') {
        criaSombra(p, p.pivo.children[0].children[0].clone());
      }
    }
  },

  luzes({ pecas, estado, cl }, n) {
    const liga = (nome) => {
      const p = pecas.find((x) => x.nome === nome);
      return p ? cl((estado.prog[5] - p.atraso) / p.duracao) : 0;
    };
    for (const l of luzes) {
      l.luz.intensity = NOITE[l.chave] * n * liga(l.nome);
      const cor = NOITE['cor' + l.chave[0].toUpperCase() + l.chave.slice(1)];
      if (cor) l.luz.color.copy(cor);
    }
    const spots = liga('spots');
    for (const f of fachos) { f.intensity = NOITE.facho * n * spots; f.color.copy(NOITE.corFacho); }
    for (const p of pecas) {
      for (const m of p.mats) {
        const papel = m.userData.papel;
        if (papel === 'spot') m.emissiveIntensity = NOITE.spots * n * spots;
        else if (papel === 'lampada') m.emissiveIntensity = 1.2 * n * liga(p.nome);
      }
    }
  },
};
