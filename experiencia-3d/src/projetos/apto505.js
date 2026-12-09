// Projeto Apartamento 505 (estar, jantar, cozinha, dormitório e banho): cores, luz,
// poses e montagem. Medidas em metros, origem no centro do piso do apartamento.
// X vai do banho e do dormitório (negativo) para a parede da cozinha e do sofá;
// Z negativo é a fachada das janelas da sala; Z positivo, a porta de entrada.
// Do SketchUp (cm): X = (x - 366) / 100, Y = (z - 10) / 100, Z = -(y - 242,5) / 100.
import * as THREE from 'three';

// planta (piso acabado): banho e dormitório a oeste, cozinha ao sul, estar e jantar ao norte
const APTO = { xMin: -3.5, xMax: 3.5, zSala: -1.725, zQuarto: -2.275, zMax: 2.275, xQuarto: -0.93, alt: 2.39 };

// Antes da etapa 03 tudo é maquete branca; a etapa 03 leva cada material à cor do projeto.
// Cores tiradas dos renders (bordô, verde-oliva, madeira escura, voil de linho).
const PALETA = {
  base: '#e4ded6', laca: '#efeae3', branco: '#f3f1ed',
  parede: '#efe6db', teto: '#f2ece4', bordo_parede: '#741812', bordo: '#7a1914', verde: '#57552f',
  piso: '#8f5a34', pastilha: '#ece8e1', zellige: '#2f5b3d', granito: '#efe9e1', terrazzo: '#e8e2d9',
  madeira: '#9a5b2e', porta: '#efebe5', esquadria: '#f2f1ee', vidro: '#d6dfe2', canelado: '#efe3d2',
  espelho: '#c9ced0', dourado: '#c8955a', cobre: '#b8734e', inox: '#c9c9c7', cromo: '#d2d2cf',
  preto: '#262423', eletro: '#1e1e20', eletro_cinza: '#3b3b3d', louca: '#f4f2ee',
  sofa: '#6c6b3b', veludo: '#a51f18', cortina: '#ede2d2', tapete: '#a7231c', couro: '#5b3b29',
  lencol: '#55603a', travesseiro: '#ede8df', colchao: '#f0ece5',
  palha: '#c99a5e', lampada: '#fff4e2', spot: '#fff6ea', quadro: '#33492c', led: '#fff1dc',
};
const ACABAMENTO = {
  cromo: { metalness: 1, roughness: 0.25 }, inox: { metalness: 0.9, roughness: 0.32 },
  dourado: { metalness: 1, roughness: 0.3 }, cobre: { metalness: 1, roughness: 0.32 },
  espelho: { metalness: 1, roughness: 0.04 }, vidro: { roughness: 0.05 }, canelado: { roughness: 0.15 },
  preto: { roughness: 0.45 }, eletro: { roughness: 0.3, metalness: 0.3 }, eletro_cinza: { roughness: 0.4, metalness: 0.5 },
  laca: { roughness: 0.5 }, bordo: { roughness: 0.45 }, madeira: { roughness: 0.55 }, piso: { roughness: 0.42 },
  zellige: { roughness: 0.18 }, granito: { roughness: 0.3 }, terrazzo: { roughness: 0.45 }, louca: { roughness: 0.2 },
  pastilha: { roughness: 0.4 }, porta: { roughness: 0.5 }, esquadria: { roughness: 0.4 },
  sofa: { roughness: 1 }, veludo: { roughness: 0.9 }, cortina: { roughness: 0.95 }, tapete: { roughness: 1 },
  lencol: { roughness: 1 }, travesseiro: { roughness: 1 }, colchao: { roughness: 1 }, couro: { roughness: 0.6 },
  palha: { roughness: 0.9 }, lampada: { roughness: 0.8, envMapIntensity: 0.12 }, spot: { roughness: 0.8 },
};
const EMISSIVOS = { led: '#ffb468', lampada: '#ffe2bd', spot: '#ffe6c8', cortina: '#000000', canelado: '#000000' };
const TRANSPARENTE = { vidro: 0.14, canelado: 0.62, cortina: 1 };
const TECIDOS = new Set(['sofa', 'veludo', 'lencol', 'travesseiro', 'colchao', 'cortina']);

const PINTURA = { mapa: 'pintura', escala: 0.9, contraste: [0.05, 0.05, 0.06], normal: 0.4 };
const GRANILITE = { mapa: 'granilite', escala: 0.45, contraste: [0.32, 0.34, 0.36], normal: 0.3, rugosidade: 0.15 };
const TEXTURA = {
  parede: PINTURA, teto: PINTURA, base: PINTURA, bordo_parede: PINTURA, verde: PINTURA,
  laca: { ...PINTURA, normal: 0.12 }, bordo: { ...PINTURA, normal: 0.12 }, porta: { ...PINTURA, normal: 0.12 },
  // espinha de peixe: régua de 9 cm (ladrilho de 5√2 réguas); giro: as fileiras correm ao longo de X
  piso: { mapa: 'espinha', escala: 0.64, contraste: [0.55, 0.68, 0.85], normal: 1, rugosidade: 0.3, giro: true },
  madeira: { mapa: 'madeira', escala: 0.62, contraste: [0.55, 0.65, 0.8], normal: 0.8, rugosidade: 0.25 },
  zellige: { mapa: 'zellige', escala: 0.6, contraste: [0.3, 0.26, 0.3], normal: 1.4, rugosidade: 0.2 },
  pastilha: { ...GRANILITE, escala: 0.6 }, granito: GRANILITE, terrazzo: { ...GRANILITE, escala: 0.3 },
  canelado: { mapa: 'canelado', escala: 0.48, contraste: [0.25, 0.25, 0.25], normal: 1.2 },
  sofa: { mapa: 'lona', escala: 0.12, contraste: [0.3, 0.32, 0.36], normal: 1.1 },
  veludo: { mapa: 'tecido', escala: 0.09, contraste: [0.12, 0.12, 0.14], normal: 0.5 },
  lencol: { mapa: 'sarja', escala: 0.1, contraste: [0.26, 0.28, 0.32], normal: 0.9 },
  travesseiro: { mapa: 'tecido', escala: 0.075, contraste: [0.1, 0.1, 0.11], normal: 0.55 },
  colchao: { mapa: 'tecido', escala: 0.075, contraste: [0.1, 0.1, 0.11], normal: 0.55 },
  cortina: { mapa: 'voil', escala: 0.55, contraste: [0.16, 0.17, 0.19], normal: 0.6 },
  tapete: { mapa: 'tapete', escala: 1.5, contraste: [0.1, 0.1, 0.1], normal: 0.6, cor2: '#efe2d4' },
  palha: { mapa: 'lona', escala: 0.05, contraste: [0.6, 0.65, 0.7], normal: 1.4 },
};

// luz da etapa 05 em diante (render 05): fim de tarde, sol baixo e alaranjado pela cortina,
// LED sob os armários da cozinha, spots e o pendente de palha
const NOITE = {
  ceu: 0.4, corCeu: new THREE.Color('#ffcf9e'), corChao: new THREE.Color('#c08a68'),
  ambiente: 0.14,
  sol: 2.2, corSol: new THREE.Color('#ffb066'),
  janela: 1.6, corJanela: new THREE.Color('#ffc890'),
  rebate: 0.3,
  frente: 0.9, corFrente: new THREE.Color('#ffcf9e'),
  geral: 0.6, corGeral: new THREE.Color('#ffcf9a'),
  led: 9, ledBrilho: 8,
  pendente: 0.6, spots: 1.2, luminaria: 0.35,
  cortina: 0.35,
};
const DIA = {
  ceu: 0.45, corCeu: new THREE.Color('#fbf6f0'), corChao: new THREE.Color('#cdbfb1'),
  ambiente: 0.32, sol: 5.0, janela: 1.6, rebate: 0.45, cortina: 0.6,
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

// fitas de LED sob os armários de cima da cozinha (feitas no Lumion; recriadas aqui)
const LEDS = [
  { a: [0.96, 1.585, 1.70], b: [2.88, 1.585, 1.70], alvo: [1.9, 0.9, 2.1], up: [0, 0, 1] },
  { a: [2.93, 1.585, 1.64], b: [2.93, 1.585, 0.82], alvo: [3.4, 0.9, 1.2], up: [1, 0, 0] },
];

// luzes pontuais da etapa 05 (posições do modelo)
const PONTOS = [
  { nome: 'pendente', pos: [0.03, 1.45, -0.865], cor: '#ffc994', dist: 4, chave: 'pendente' },
  { nome: 'luminaria_piso', pos: [3.6, 1.32, -0.55], cor: '#ffc28a', dist: 3, chave: 'luminaria' },
  { nome: 'pendente_hall', pos: [-1.21, 1.88, 0.92], cor: '#ffc994', dist: 3, chave: 'pendente' },
];
const luzes = [];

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
    banco: [0.36, 0.22], ripado: [0.42, 0.4], rack: [0.5, 0.22], prateleira_sala: [0.76, 0.18], aparador: [0.58, 0.2],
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
    plantas_rack: [0.44, 0.35], cacto: [0.52, 0.3], frutas: [0.6, 0.3], potes: [0.62, 0.28], utensilios: [0.64, 0.28],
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
    // câmera do render 05 (calculada por solvePnP)
    // render 5 por solvePnP (erro médio 4,9 px em 6000 px). A câmera do Lumion fica dentro do
    // quarto, atrás da parede e da porta: "perto" corta o que está a menos de 0,6 m.
    7: { pos: [-1.415, 1.193, 0.591], alvo: [1.084, 1.143, 0.580], fov: 44.25, render: true, perto: 0.6 },
    // capa do card: o apartamento pronto visto de fora, do lado das janelas da sala
    capa: { pos: [-6.6, 7.0, -7.0], alvo: [0.2, 0.55, 0.2], fov: 30 },
  },
  paredes: {
    // paredes externas entre a câmera e o apartamento se dissolvem
    fora: (cp) => ({
      sul: cp.z > APTO.zMax + 0.2, norte: cp.z < APTO.zSala - 0.22, quarto: cp.z < APTO.zQuarto - 0.2,
      oeste: cp.x < APTO.xMin - 0.2, leste: cp.x > APTO.xMax + 0.2,
    }),
    dentro: (cp) => cp.x > APTO.xMin && cp.x < APTO.xMax && cp.z < APTO.zMax
      && cp.z > (cp.x < APTO.xQuarto ? APTO.zQuarto : APTO.zSala) && cp.y < APTO.alt,
  },

  extras(ctx) {
    LEDS.forEach((d, i) => ctx.criaFita(d, { atraso: 0.22 + i * 0.1, duracao: 0.4 }));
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
    for (const l of luzes) l.luz.intensity = NOITE[l.chave] * n * liga(l.nome);
    const spots = liga('spots');
    for (const p of pecas) {
      for (const m of p.mats) {
        const papel = m.userData.papel;
        if (papel === 'spot') m.emissiveIntensity = NOITE.spots * n * spots;
        else if (papel === 'lampada') m.emissiveIntensity = 1.2 * n * liga(p.nome);
      }
    }
  },
};
