// Página inicial e experiência 3D do dormitório Solar.
// Fechado, o card mostra a maquete pronta: só gira, e 5 s depois de largada volta
// sozinha à pose da capa (ease in-out em 18 quadros). Aberto, o card cresce no lugar e
// o visitante liga as fases do projeto, que vão se montando:
// 01 layout, 02 marcenaria, 03 cores, 04 mobiliário, 05 iluminação,
// 06 decoração e 07 resultado (a câmera para no ângulo do render final
// e a imagem do Lumion surge por cima).
// A lâmpada da abertura (lampada.js) é o pendente do mesmo modelo.

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import {
  EffectComposer, RenderPass, EffectPass, BloomEffect, ToneMappingEffect, ToneMappingMode, SMAAEffect,
} from 'postprocessing';
import { N8AOPostPass } from 'n8ao';
import { iniciaLampada } from './lampada.js';

// ------------------------------------------------------------------ medidas do quarto (m)
// Origem no centro do piso. X aponta para a parede da cabeceira, Z para a janela é negativo.
const SALA = { xMin: -1.22, xMax: 1.22, zMin: -1.545, zMax: 1.545, alt: 2.52 };

const params = new URLSearchParams(location.search);
const reduzido = matchMedia('(prefers-reduced-motion: reduce)').matches;
const DEBUG = params.has('debug');

// ------------------------------------------------------------------ cores
// Antes da etapa 03 tudo é maquete branca; a etapa 03 leva cada material à cor do projeto.
const BRANCO = new THREE.Color('#f2efea');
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
  vidro: { roughness: 0.05 }, tela: { roughness: 0.45, metalness: 0.35 }, preto: { roughness: 0.5 }, globo: { roughness: 0.85 },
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
const PINTURA = { mapa: 'pintura', escala: 0.9, contraste: [0.05, 0.05, 0.06], normal: 0.4 };
const TEXTURA = {
  madeira: { mapa: 'madeira', escala: 0.62, contraste: [0.6, 0.7, 0.84], normal: 0.8, rugosidade: 0.25 },
  piso: { mapa: 'piso', escala: 1.36, contraste: [0.6, 0.74, 0.92], normal: 1, rugosidade: 0.35 },
  lencol: { mapa: 'tecido', escala: 0.075, contraste: [0.1, 0.1, 0.11], normal: 0.55 },
  manta: { mapa: 'sarja', escala: 0.09, contraste: [0.26, 0.28, 0.32], normal: 0.9 },
  almofada: { mapa: 'lona', escala: 0.1, contraste: [0.3, 0.32, 0.36], normal: 1.1 },
  travesseiro: { mapa: 'lona', escala: 0.085, contraste: [0.22, 0.23, 0.26], normal: 0.9 },
  estofado: { mapa: 'lona', escala: 0.14, contraste: [0.35, 0.36, 0.4], normal: 1.2 },
  cortina: { mapa: 'voil', escala: 0.55, contraste: [0.16, 0.17, 0.19], normal: 0.6 },
  parede: PINTURA, teto: PINTURA, laca: { ...PINTURA, normal: 0.12 }, base: PINTURA,
  terracota: { ...PINTURA, contraste: [0.07, 0.08, 0.09] },
};
const MAPAS = {};          // nome -> { d: textura de detalhe, n: normais }
const NOMES_MAPAS = ['madeira', 'piso', 'tecido', 'lona', 'sarja', 'voil', 'pintura'];

function corDoPapel(papel) {
  if (papel.startsWith('livro:')) {
    const n = parseInt(papel.replace(/\D+/g, ''), 10) || 0;
    return LIVROS[n % LIVROS.length];
  }
  if (papel.startsWith('planta:')) return PLANTA[papel] || '#5c7b45';
  return PALETA[papel] || PALETA.branco;
}

// ------------------------------------------------------------------ material com "onda" de cor, dissolver e revelar
const uOnda = { value: 0 };
const uLuzCortina = { value: 0 };   // brilho da cortina contra o sol

function material(papel, suave = false) {
  const ac = ACABAMENTO[papel] || {};
  const tecido = suave && TECIDOS.has(papel);
  const Classe = tecido ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial;
  const mat = new Classe({
    color: new THREE.Color(corDoPapel(papel)),
    roughness: ac.roughness ?? 0.85,
    metalness: ac.metalness ?? 0,
    side: THREE.DoubleSide,
    // peças retas usam a normal da própria face: imune a faces invertidas no SketchUp
    flatShading: !suave,
  });
  if (tecido) {
    // brilho aveludado de tecido nas bordas
    mat.sheen = 1;
    mat.sheenRoughness = 0.7;
    mat.sheenColor = new THREE.Color(corDoPapel(papel)).lerp(new THREE.Color('#ffffff'), 0.35).multiplyScalar(0.45);
  }
  // vidro leitoso aceso por dentro: o reflexo do ambiente manchava o globo
  // (com scene.environment o three ignora envMapIntensity; por isso o envMap próprio)
  if (papel === 'globo') { mat.envMap = scene.environment; mat.envMapIntensity = 0.12; }
  if (TRANSPARENTE[papel]) {
    mat.transparent = true;
    mat.opacity = TRANSPARENTE[papel];
    mat.depthWrite = false;
  }
  if (EMISSIVOS[papel]) {
    mat.emissive = new THREE.Color(EMISSIVOS[papel]);
    mat.emissiveIntensity = 0;
  }
  const tx = TEXTURA[papel] && MAPAS[TEXTURA[papel].mapa] ? TEXTURA[papel] : null;
  const u = {
    uBranco: { value: BRANCO.clone() },
    uCor: { value: mat.color.clone() },
    uOnda,
    uFade: { value: 1 },
    uModo: { value: 0 },
    uRevela: { value: 1 },
    uEixo: { value: new THREE.Vector3(1, 0, 0) },
    uFaixa: { value: new THREE.Vector2(0, 1) },
    uEixo2: { value: new THREE.Vector3(0, 1, 0) },
    uFaixa2: { value: new THREE.Vector2(0, 1) },
    uPasso: { value: 0.02 },
  };
  if (tx) {
    Object.assign(u, {
      tDet: { value: MAPAS[tx.mapa].d },
      tNor: { value: MAPAS[tx.mapa].n },
      uEscala: { value: tx.escala },
      uContraste: { value: new THREE.Vector3(...tx.contraste) },
      uNormal: { value: tx.normal },
      uRugVar: { value: tx.rugosidade || 0 },
      uGiro: { value: tx.giro ? 1 : 0 },
    });
  }
  if (papel === 'cortina') u.uLuzCortina = uLuzCortina;
  mat.userData.u = u;
  mat.userData.papel = papel;
  const defs = (tx ? '#define TRIPLANAR\n' : '') + (papel === 'cortina' ? '#define CORTINA\n' : '');
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vMundo;\nvarying vec3 vRep;\nvarying vec3 vNorR;')
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nvNorR = objectNormal;')
      .replace('#include <project_vertex>', `#include <project_vertex>
vMundo = (modelMatrix * vec4(transformed, 1.0)).xyz;
vRep = transformed;`);
    sh.fragmentShader = defs + sh.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vMundo; varying vec3 vRep; varying vec3 vNorR;
uniform vec3 uBranco; uniform vec3 uCor; uniform float uOnda; uniform float uFade;
uniform int uModo; uniform float uRevela; uniform vec3 uEixo; uniform vec2 uFaixa;
uniform vec3 uEixo2; uniform vec2 uFaixa2; uniform float uPasso;
#ifdef TRIPLANAR
uniform sampler2D tDet; uniform sampler2D tNor; uniform float uEscala; uniform vec3 uContraste;
uniform float uNormal; uniform float uRugVar; uniform float uGiro;
#endif
#ifdef CORTINA
uniform float uLuzCortina;
#endif
float bayer4(vec2 p) {
  ivec2 q = ivec2(mod(p, 4.0));
  int i = q.x + q.y * 4;
  float m[16] = float[16](0.,8.,2.,10.,12.,4.,14.,6.,3.,11.,1.,9.,15.,7.,13.,5.);
  return (m[i] + 0.5) / 16.0;
}`)
      .replace('vec4 diffuseColor = vec4( diffuse, opacity );', `
  if (uFade < 0.999 && bayer4(gl_FragCoord.xy) > uFade) discard;
  if (uModo == 1) {
    float r = (dot(vMundo, uEixo) - uFaixa.x) / (uFaixa.y - uFaixa.x);
    if (r > uRevela) discard;
  }
  if (uModo == 2) {
    float r = (dot(vMundo, uEixo) - uFaixa.x) / (uFaixa.y - uFaixa.x);
    float n = 1.0 / uPasso;
    float i = floor(clamp(r, 0.0, 0.9999) * n);
    float p = clamp(uRevela * (n + 6.0) - i, 0.0, 6.0) / 6.0;
    float h = (dot(vMundo, uEixo2) - uFaixa2.x) / (uFaixa2.y - uFaixa2.x);
    if (h > p) discard;
  }
  float w = clamp((dot(vMundo, vec3(0.62, 0.0, -0.78)) + 2.1) / 4.2, 0.0, 1.0);
  float f = uOnda * 1.3 - 0.15;
  float k = 1.0 - smoothstep(f - 0.12, f + 0.02, w);
  vec3 corProjeto = uCor;
  float gDet = 0.5;
#ifdef TRIPLANAR
  // coordenadas da peça montada (a textura acompanha a peça enquanto ela se move)
  #ifdef FLAT_SHADED
    vec3 nB = normalize(cross(dFdx(vRep), dFdy(vRep)));
  #else
    vec3 nB = normalize(vNorR);
  #endif
  vec3 bw = pow(abs(nB), vec3(4.0));
  bw /= (bw.x + bw.y + bw.z);
  vec3 P = vRep / uEscala;
  vec2 uvX = P.zy;
  vec2 uvY = uGiro > 0.5 ? P.zx : P.xz;
  vec2 uvZ = P.xy;
  gDet = texture2D(tDet, uvX).r * bw.x + texture2D(tDet, uvY).r * bw.y + texture2D(tDet, uvZ).r * bw.z;
  corProjeto *= 1.0 + (gDet - 0.5) * uContraste;
#endif
  vec4 diffuseColor = vec4( mix(uBranco, corProjeto, k), opacity );`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
#ifdef TRIPLANAR
  roughnessFactor = clamp(roughnessFactor + (0.5 - gDet) * uRugVar, 0.04, 1.0);
#endif`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
#ifdef TRIPLANAR
  {
    // relevo triplanar (mistura "whiteout"): normal no mundo, perturbada, de volta à câmera
    vec3 nW = normalize((vec4(normal, 0.0) * viewMatrix).xyz);
    float s = uNormal * mix(0.35, 1.0, k);
    vec3 tX = texture2D(tNor, uvX).xyz * 2.0 - 1.0;
    vec3 tY = texture2D(tNor, uvY).xyz * 2.0 - 1.0;
    vec3 tZ = texture2D(tNor, uvZ).xyz * 2.0 - 1.0;
    tX.xy *= s; tY.xy *= s; tZ.xy *= s;
    tX = vec3(tX.xy + nW.zy, abs(tX.z) * nW.x);
    vec3 wY;
    if (uGiro > 0.5) { tY = vec3(tY.xy + nW.zx, abs(tY.z) * nW.y); wY = tY.yzx; }
    else { tY = vec3(tY.xy + nW.xz, abs(tY.z) * nW.y); wY = tY.xzy; }
    tZ = vec3(tZ.xy + nW.xy, abs(tZ.z) * nW.z);
    vec3 nP = normalize(tX.zyx * bw.x + wY * bw.y + tZ.xyz * bw.z);
    normal = normalize((viewMatrix * vec4(nP, 0.0)).xyz);
  }
#endif`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
#ifdef CORTINA
  {
    // voil: véu fino. De frente quase transparente, mais denso onde o tecido dobra
    // e fica de lado para quem olha (como um tecido de verdade)
    float fres = 1.0 - abs(dot(normalize(normal), normalize(vViewPosition)));
    diffuseColor.a = clamp(mix(0.58, 0.96, pow(fres, 1.4)) * (0.9 + 0.4 * (gDet - 0.5)), 0.0, 1.0);
    // brilho do sol atravessando o tecido na frente da janela
    float jan = smoothstep(-0.98, -0.72, vRep.x) * (1.0 - smoothstep(0.26, 0.52, vRep.x))
              * smoothstep(0.95, 1.25, vRep.y) * (1.0 - smoothstep(2.0, 2.3, vRep.y));
    totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.99, 0.97) * uLuzCortina
                           * (0.05 + 0.95 * jan) * (0.7 + 0.6 * gDet);
  }
#endif`);
  };
  mat.customProgramCacheKey = () => 'solar-v2' + defs;
  return mat;
}

// ------------------------------------------------------------------ cena
const canvas = document.getElementById('cena');
const palco = canvas.parentElement;
const renderFinal = document.getElementById('render-final');
const barra = document.getElementById('carregando');
const cartao = document.getElementById('solar');
const painel = cartao.querySelector('.etapas');
const botaoAbrir = document.getElementById('abrir');
const textoAbrir = botaoAbrir.querySelector('.abrir-texto');
const contagem = document.getElementById('contagem');
const dicaGirar = document.getElementById('dica-girar');
let aberto = false;
// no toque a capa gira deslizando o dedo para os lados (na vertical a página rola)
if (matchMedia('(pointer: coarse)').matches) dicaGirar.lastChild.textContent = 'deslize para girar';

const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, stencil: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
RectAreaLightUniformsLib.init();

const scene = new THREE.Scene();
// fundo da maquete = cor da página depois do mapeamento de tons (#ebe6e1 no claro, #1b1918 no escuro)
const FUNDOS = { claro: new THREE.Color('#f4efea'), escuro: new THREE.Color().setRGB(0.0371, 0.0364, 0.0357) };
const FUNDO = (document.documentElement.dataset.tema === 'escuro' ? FUNDOS.escuro : FUNDOS.claro).clone();
let fundoAlvo = document.documentElement.dataset.tema === 'escuro' ? FUNDOS.escuro : FUNDOS.claro;
document.addEventListener('tema', (e) => { fundoAlvo = FUNDOS[e.detail] || FUNDOS.claro; });
scene.background = FUNDO;
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.45;

const camera = new THREE.PerspectiveCamera(30, 1, 0.05, 80);

// luz do dia: o sol entra pela janela (parede de Z negativo), atravessa o voil e
// desenha a mancha de luz na cama, no piso e no ripado
const ceu = new THREE.HemisphereLight('#fbf6f0', '#cdbfb1', 0.4);
scene.add(ceu);
const SOL = {
  alvo: new THREE.Vector3(0.15, 0.6, 0),
  dia: new THREE.Vector3(-0.42, 0.62, -0.66).normalize(),     // de onde vem o sol (manhã)
  tarde: new THREE.Vector3(-0.47, 0.55, -0.69).normalize(),   // um pouco mais baixo (etapa 05)
  corDia: new THREE.Color('#fff5ea'), corTarde: new THREE.Color('#fff1e3'),
};
const sol = new THREE.DirectionalLight(SOL.corDia, 5.5);
sol.target.position.copy(SOL.alvo);
sol.position.copy(SOL.alvo).addScaledVector(SOL.dia, 8);
scene.add(sol, sol.target);
sol.castShadow = true;
sol.shadow.mapSize.set(2048, 2048);
Object.assign(sol.shadow.camera, { left: -2.5, right: 2.5, top: 2.5, bottom: -2.5, near: 3, far: 14 });
sol.shadow.bias = -0.0003;
sol.shadow.normalBias = 0.012;
sol.shadow.radius = 3;
// a câmera da sombra também enxerga a camada 1: paredes, teto, janela e cortina
// "fantasmas", que seguram o sol mesmo quando a parede visível se dissolve
sol.shadow.camera.layers.enable(1);

// claridade da janela: luz de área atrás do voil, voltada para dentro do quarto
const luzJanela = new THREE.RectAreaLight('#f6f1ea', 2.2, 1.25, 1.05);
luzJanela.position.set(-0.23, 1.6, -1.44);
luzJanela.lookAt(-0.23, 1.25, 1);
scene.add(luzJanela);
// luz rebatida pela mancha de sol (o tecido e o piso devolvem luz quente para o quarto)
const rebate = new THREE.PointLight('#fff0e2', 0.4, 4, 2);
rebate.position.set(0.3, 1.75, -0.2);
scene.add(rebate);

// luz da etapa 05 em diante, calibrada no render solar-24: fim de tarde, luz quente
// (~3000 K) dos LEDs e do pendente; o sol baixa e quase não marca mais o quarto
const NOITE = {
  ceu: 0.42, corCeu: new THREE.Color('#ffcf9e'), corChao: new THREE.Color('#c09070'),
  ambiente: 0.15,                      // reflexos do ambiente (neutros): pouco, senão empalidece
  sol: 0.5, corSol: new THREE.Color('#ffbf80'),
  // a luz principal vem do lado da janela, atrás da câmera do render, como no Lumion (janela + frente)
  janela: 1.3, corJanela: new THREE.Color('#ffd2a2'),
  rebate: 0.15,
  frente: 1.2, corFrente: new THREE.Color('#ffcf9e'),   // luz difusa vinda de trás da câmera do render
  geral: 0, corGeral: new THREE.Color('#ffd4a6'),
  led: 11,                             // fitas (RectAreaLight), rentes ao ripado
  ledBrilho: 9,                        // a própria fita
  pendente: 0.18,
};
const DIA = {
  corCeu: new THREE.Color('#fbf6f0'), corChao: new THREE.Color('#cdbfb1'),
  corJanela: new THREE.Color('#f6f1ea'), corGeral: new THREE.Color('#fff0e2'),
};

// preenchimento frontal da etapa 05: sem sombra e sem queda com a distância, ilumina as
// frentes viradas para a janela (armários do canto, gavetas, porta) mais que as laterais
const luzFrente = new THREE.DirectionalLight('#ffcf9e', 0);
luzFrente.position.set(-0.6, 1.9, -2.6);
luzFrente.target.position.set(0.2, 1.0, 0.8);
scene.add(luzFrente, luzFrente.target);

// luzes da noite (etapa 05)
const luzPendente = new THREE.PointLight('#ffc994', 0, 3, 2);
luzPendente.position.set(0.91, 0.93, -0.735 + 1.47); // corrigido ao carregar
scene.add(luzPendente);
const luzAmbienteNoite = new THREE.PointLight('#fff0e2', 0, 6, 2);
luzAmbienteNoite.position.set(0, 2.3, 0);
scene.add(luzAmbienteNoite);

// sombras "fantasmas" (camada 1: só a luz do sol as vê)
const sombras = new THREE.Group();
scene.add(sombras);
const MAT_OCULTO = new THREE.MeshBasicMaterial();
// o voil deixa passar parte do sol: na sombra ele vira uma peneira fina
const profCortina = new THREE.MeshDepthMaterial();
profCortina.onBeforeCompile = (sh) => {
  sh.vertexShader = sh.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vP;')
    .replace('#include <project_vertex>', '#include <project_vertex>\nvP = (modelMatrix * vec4(transformed, 1.0)).xyz;');
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vP;')
    .replace('void main() {', `void main() {
  vec3 q = fract(floor(vP * 380.0) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  float h = fract((q.x + q.y) * q.z);
  if (h < 0.68 + 0.12 * sin(vP.x * 64.0)) discard;`);
};

function criaSombra(p, objeto, profundidade) {
  const pivo = new THREE.Group();
  const interno = new THREE.Group();
  interno.position.copy(p.ancora).negate();
  pivo.add(interno);
  interno.add(objeto);
  objeto.traverse((o) => {
    if (!o.isMesh) return;
    // o vidro da janela não segura o sol
    if (['vidro', 'exterior'].includes(o.material.userData?.papel)) { o.visible = false; return; }
    o.layers.set(1);
    o.material = MAT_OCULTO;
    o.castShadow = true;
    o.receiveShadow = false;
    if (profundidade) o.customDepthMaterial = profundidade;
  });
  sombras.add(pivo);
  p.sombra = pivo;
}

// chão infinito só para receber sombra
const chao = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.ShadowMaterial({ color: '#5b4a3e', opacity: 0.12 }));
chao.rotation.x = -Math.PI / 2;
chao.position.y = -0.151;
chao.receiveShadow = true;
scene.add(chao);

// pós-processamento: oclusão ambiente (dá o ar de maquete), brilho das luzes e mapeamento de tons
const composer = new EffectComposer(renderer, { frameBufferType: THREE.HalfFloatType });
composer.addPass(new RenderPass(scene, camera));
const ao = new N8AOPostPass(scene, camera, 1, 1);
Object.assign(ao.configuration, { aoRadius: 0.45, distanceFalloff: 0.4, intensity: 2.0, gammaCorrection: false, color: new THREE.Color('#2a2018') });
ao.setQualityMode('Medium');
const celular = matchMedia('(max-width: 760px)').matches;
if (celular) {
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  ao.configuration.halfRes = true;
}
composer.addPass(ao);
const bloom = new BloomEffect({ luminanceThreshold: 1.5, luminanceSmoothing: 0.25, intensity: 0.9, mipmapBlur: true, radius: 0.75 });
const tons = new ToneMappingEffect({ mode: ToneMappingMode.NEUTRAL });
composer.addPass(new EffectPass(camera, bloom, tons, new SMAAEffect()));

const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.minDistance = 0.4;
controls.maxDistance = 14;
// navegação livre: girar (botão esquerdo / um dedo), arrastar a câmera para os lados
// (botão direito, Shift + arrastar / dois dedos), aproximar na direção do cursor
controls.maxPolarAngle = Math.PI * 0.86;   // dentro do quarto dá para olhar na horizontal e para cima
controls.enablePan = true;
controls.screenSpacePanning = true;
controls.panSpeed = 0.9;
controls.zoomToCursor = true;
// limites: o alvo fica no quarto (com folga) e a câmera não foge da cena nem entra no piso
const LIM_ALVO = new THREE.Box3(new THREE.Vector3(-1.4, 0.05, -1.7), new THREE.Vector3(1.4, 2.5, 1.7));
const LIM_CAM = new THREE.Box3(new THREE.Vector3(-9, 0.12, -9), new THREE.Vector3(9, 10, 9));

// capa do card: só girar em volta da maquete (sem arrastar nem aproximar);
// card aberto: navegação livre. Os limites de inclinação da capa entram depois do voo
// de volta, para o voo não ser cortado no meio.
function modoControles(limitesDaCapa = true) {
  controls.enablePan = aberto;
  controls.enableZoom = aberto;
  canvas.tabIndex = aberto ? 0 : -1;
  if (aberto) { controls.minPolarAngle = 0; controls.maxPolarAngle = Math.PI * 0.86; }
  else if (limitesDaCapa) { controls.minPolarAngle = Math.PI * 0.08; controls.maxPolarAngle = Math.PI * 0.49; }
  else { controls.minPolarAngle = 0; controls.maxPolarAngle = Math.PI; }
}

// ------------------------------------------------------------------ peças
const pecas = [];          // { cat, anim, pivo, ancora, atraso, duracao, mats, parede, ... }
const raiz = new THREE.Group();
scene.add(raiz);

function registra(obj, extras) {
  const caixa = new THREE.Box3().setFromObject(obj);
  const centro = caixa.getCenter(new THREE.Vector3());
  let ancora = new THREE.Vector3(centro.x, caixa.min.y, centro.z);
  if (extras.anim === 'pendura') ancora = new THREE.Vector3(centro.x, caixa.max.y, centro.z);
  if (extras.anim === 'cortina') ancora = new THREE.Vector3(caixa.min.x, centro.y, centro.z);
  if (extras.ancora) ancora = extras.ancora;
  const pivo = new THREE.Group();
  pivo.position.copy(ancora);
  const interno = new THREE.Group();
  interno.position.copy(ancora).negate();
  pivo.add(interno);
  interno.add(obj);
  raiz.add(pivo);
  const mats = [];
  obj.traverse((o) => {
    if (!o.isMesh) return;
    const papel = o.material.userData?.papel || o.material.name || 'branco';
    o.material = o.material.userData?.u ? o.material : material(papel);
    mats.push(o.material);
    // peças presas às paredes não projetam sombra (as paredes também não projetam)
    o.castShadow = extras.sombra !== false && !extras.parede;
    // o voil não recebe a sombra dura do sol: a luz que o atravessa vem do brilho do próprio tecido
    o.receiveShadow = extras.nome !== 'cortina';
  });
  const p = {
    nome: extras.nome || obj.name, cat: extras.cat, anim: extras.anim, parede: extras.parede || null,
    pivo, ancora, caixa, mats, atraso: 0, duracao: 0.35, extras,
  };
  pecas.push(p);
  return p;
}

// paredes, aberturas e barrado terracota: recriadas aqui com as medidas do modelo
function caixaMesh(x0, x1, y0, y1, z0, z1, papel) {
  const g = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0);
  g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  const m = new THREE.Mesh(g, material(papel));
  return m;
}

// placa luminosa atrás da janela: o "céu" estourado que se vê pelo voil, como no render
function ceuLaFora() {
  const g = new THREE.PlaneGeometry(1.5, 1.3);
  g.translate(-0.23, 1.6, -1.75);
  const m = new THREE.Mesh(g, material('exterior'));
  return m;
}

function criaParedes() {
  const BAR = 1.2;           // altura do barrado
  const H = SALA.alt;
  const paredes = {
    // parede da porta de entrada (barrado terracota)
    xmin: [
      ...[[-1.695, 0.555], [1.255, 1.645]].flatMap(([a, b]) => [
        caixaMesh(-1.32, -1.22, 0, BAR, a, b, 'terracota'),
        caixaMesh(-1.32, -1.22, BAR, H, a, b, 'parede')]),
      caixaMesh(-1.32, -1.22, 2.1, H, 0.555, 1.255, 'parede'),
    ],
    // parede da bancada, com a segunda porta
    ymin: [
      caixaMesh(-1.22, -1.12, 0, BAR, 1.545, 1.645, 'terracota'),
      caixaMesh(-1.22, -1.12, BAR, H, 1.545, 1.645, 'parede'),
      caixaMesh(-1.12, -0.52, 2.1, H, 1.545, 1.645, 'parede'),
      caixaMesh(-0.52, 1.22, 0, H, 1.545, 1.645, 'parede'),
    ],
    // parede da janela
    ymax: [
      caixaMesh(-1.22, -0.83, 0, H, -1.695, -1.545, 'parede'),
      caixaMesh(-0.83, 0.37, 0, 1.1, -1.695, -1.545, 'parede'),
      caixaMesh(-0.83, 0.37, 2.1, H, -1.695, -1.545, 'parede'),
      caixaMesh(0.37, 1.22, 0, H, -1.695, -1.545, 'parede'),
      ceuLaFora(),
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
const fitas = [];
function criaLeds() {
  const def = [
    // sob os armários da bancada, ao longo da parede
    { a: [-0.47, 1.295, 1.488], b: [1.18, 1.295, 1.488], alvo: [0.36, 0.6, 1.75], up: [0, 0, 1] },
    // sob os armários, no trecho da parede da cabeceira
    { a: [1.16, 1.295, 1.49], b: [1.16, 1.295, 0.53], alvo: [1.45, 0.6, 1.0], up: [1, 0, 0] },
    // sob a prateleira da cabeceira
    { a: [1.14, 1.385, 0.5], b: [1.14, 1.385, -1.06], alvo: [1.45, 0.75, -0.28], up: [1, 0, 0] },
    // sob os armários de cima da cabeceira: ilumina o letreiro e os livros
    { a: [1.12, 1.607, 0.5], b: [1.12, 1.607, -1.06], alvo: [1.45, 1.45, -0.28], up: [1, 0, 0] },
  ];
  def.forEach((d, i) => {
    const a = new THREE.Vector3(...d.a);
    const b = new THREE.Vector3(...d.b);
    const comp = a.distanceTo(b);
    const g = new THREE.BoxGeometry(comp, 0.008, 0.014);
    g.translate(comp / 2, 0, 0);
    const m = new THREE.Mesh(g, material('led'));
    const dir = b.clone().sub(a).normalize();
    m.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), dir);
    m.position.copy(a);
    const grupo = new THREE.Group();
    grupo.add(m);
    const p = registra(grupo, { cat: 5, anim: 'led', nome: 'led_' + i, sombra: false, ancora: a.clone() });
    p.dir = dir;
    p.atraso = 0.25 + i * 0.12;
    p.duracao = 0.45;
    const luz = new THREE.RectAreaLight('#ffb878', 0, comp, 0.05);
    luz.position.copy(a).add(b).multiplyScalar(0.5);
    luz.up.set(...d.up);
    luz.lookAt(new THREE.Vector3(...d.alvo));
    scene.add(luz);
    fitas.push({ peca: p, luz });
  });
}

// ------------------------------------------------------------------ ordem e tempo das animações
function organiza() {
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
  // ripado: revelado ripa a ripa
  for (const p of pecas.filter((x) => x.anim === 'ripado')) {
    const eixoX = p.extras.eixo === 'x';
    const ripa = 0.026;
    for (const m of p.mats) {
      const u = m.userData.u;
      if (eixoX) {
        u.uEixo.value.set(1, 0, 0);
        u.uFaixa.value.set(p.caixa.min.x, p.caixa.max.x);
        u.uPasso.value = ripa / (p.caixa.max.x - p.caixa.min.x);
      } else {
        u.uEixo.value.set(0, 0, -1);
        u.uFaixa.value.set(-p.caixa.max.z, -p.caixa.min.z);
        u.uPasso.value = ripa / (p.caixa.max.z - p.caixa.min.z);
      }
      u.uEixo2.value.set(0, 1, 0);
      u.uFaixa2.value.set(p.caixa.min.y, p.caixa.max.y);
    }
    p.pivo.traverse((o) => { if (o.isMesh) o.castShadow = false; });
  }
}

// ------------------------------------------------------------------ estado
const DURACAO = { 1: 2.6, 2: 3.4, 3: 2.6, 4: 2.0, 5: 2.6, 6: 2.6, 7: 0.1 };
const estado = {
  ativo: { 1: false, 2: false, 3: false, 4: false, 5: false, 6: false, 7: false },
  prog: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0, 7: 0 },
  noite: 0,
  fadeParede: { xmin: 1, xmax: 1, ymin: 1, ymax: 1 },
  teto: 0,
};

const ease = {
  outCubic: (t) => 1 - (1 - t) ** 3,
  inOutCubic: (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2),
  outBack: (t) => { const c1 = 1.4, c3 = c1 + 1; return 1 + c3 * (t - 1) ** 3 + c1 * (t - 1) ** 2; },
  outQuint: (t) => 1 - (1 - t) ** 5,
};

function aplica(p, t) {
  const { pivo, ancora } = p;
  if (p.anim === 'base') { pivo.visible = true; return; }
  if (t <= 0.0001) { pivo.visible = false; return; }
  pivo.visible = true;
  pivo.position.copy(ancora);
  pivo.rotation.set(0, 0, 0);
  pivo.scale.set(1, 1, 1);
  const aparece = Math.min(1, t * 4);
  switch (p.anim) {
    case 'parede':
    case 'sobe':
      pivo.scale.y = Math.max(0.0001, ease.outCubic(t));
      break;
    case 'piso': {
      const s = Math.max(0.0001, ease.outBack(t));
      pivo.scale.set(s, 1, s);
      break;
    }
    case 'teto':
      break;
    case 'batente':
    case 'janela':
    case 'surge':
      pivo.scale.setScalar(Math.max(0.0001, ease.outBack(t)));
      break;
    case 'desce':
      pivo.position.y = ancora.y + (1 - ease.outCubic(t)) * 0.7;
      pivo.scale.setScalar(aparece);
      break;
    case 'cai':
      pivo.position.y = ancora.y + (1 - ease.outBack(t)) * 0.35;
      pivo.scale.setScalar(aparece);
      break;
    case 'desliza':
      pivo.position.z = ancora.z - (1 - ease.outCubic(t)) * 0.45;
      pivo.scale.setScalar(aparece);
      break;
    case 'ripado':
      for (const m of p.mats) {
        m.userData.u.uModo.value = t < 1 ? 2 : 0;
        m.userData.u.uRevela.value = t;
      }
      break;
    case 'pousa': {
      const e = ease.outBack(Math.min(1, t));
      pivo.position.y = ancora.y + (1 - e) * 0.8;
      pivo.scale.setScalar(aparece);
      break;
    }
    case 'gira': {
      const e = ease.outCubic(t);
      pivo.rotation.y = (1 - e) * -1.8;
      pivo.position.y = ancora.y + (1 - e) * 0.3;
      pivo.scale.setScalar(aparece);
      break;
    }
    case 'pendura':
      pivo.scale.set(1, Math.max(0.0001, ease.outBack(t)), 1);
      break;
    case 'cortina':
      pivo.scale.set(Math.max(0.0001, ease.inOutCubic(t)), 1, 1);
      break;
    case 'led': {
      const s = Math.max(0.0001, ease.inOutCubic(t));
      // a fita cresce ao longo do próprio comprimento
      const d = p.dir;
      pivo.scale.set(1 + (s - 1) * Math.abs(d.x), 1, 1 + (s - 1) * Math.abs(d.z));
      break;
    }
    default:
      pivo.scale.setScalar(aparece);
  }
}

const cl = (v) => Math.min(1, Math.max(0, v));

// ------------------------------------------------------------------ câmera
// Poses de referência pensadas para 16:9. "fov" é vertical.
const POSES = {
  0: { pos: [-0.01, 8.4, 0], alvo: [0, 0, 0], fov: 30 },
  1: { pos: [-0.01, 8.4, 0], alvo: [0, 0, 0], fov: 30 },
  2: { pos: [-3.7, 3.6, -3.4], alvo: [0.35, 0.75, 0.55], fov: 32 },
  3: { pos: [-4.2, 5.4, -2.6], alvo: [0.1, 0.4, 0.2], fov: 32 },
  4: { pos: [-3.3, 2.6, -2.9], alvo: [0.3, 0.5, 0.15], fov: 34 },
  5: { pos: [-0.9, 1.3, -1.38], alvo: [0.5, 1.05, 0.6], fov: 60 },
  6: { pos: [-1.0, 1.25, 1.35], alvo: [0.0, 1.05, -1.2], fov: 55 },
  // câmera do render solar-24, calculada a partir de 8 pontos casados entre a imagem e o modelo (erro médio ~5 px)
  7: { pos: [-0.953, 1.248, -1.423], alvo: [0.53, 1.18, 0.588], fov: 53.25, render: true },
  // capa do card: a maquete pronta vista de fora, do canto da porta com a janela
  capa: { pos: [-4.75, 3.65, -4.2], alvo: [0.15, 0.82, 0.15], fov: 30 },
};

function fovPara(pose) {
  const r = palco.clientWidth / Math.max(1, palco.clientHeight);
  const ref = 16 / 9;
  const t0 = Math.tan(THREE.MathUtils.degToRad(pose.fov / 2));
  let t;
  if (pose.render) {
    // mesma regra do object-fit: cover da imagem
    const altImg = Math.max(1, r / ref);
    t = t0 / altImg;
  } else {
    t = t0 * Math.max(1, ref / r);
  }
  return THREE.MathUtils.radToDeg(Math.atan(t)) * 2;
}

let voo = null;
let poseAtual = POSES[0];
function vaiPara(pose, duracao = 2.2) {
  poseAtual = pose;
  const de = { pos: camera.position.clone(), alvo: controls.target.clone(), fov: camera.fov };
  const para = { pos: new THREE.Vector3(...pose.pos), alvo: new THREE.Vector3(...pose.alvo), fov: fovPara(pose) };
  if (reduzido || duracao === 0) {
    camera.position.copy(para.pos); controls.target.copy(para.alvo); camera.fov = para.fov; camera.updateProjectionMatrix();
    voo = null;
    return Promise.resolve();
  }
  return new Promise((resolve) => { voo = { de, para, t: 0, duracao, resolve }; });
}

// volta da capa: 5 s depois de largar a maquete, ela volta à pose original em
// ease in-out de 18 quadros (contados a 30 quadros por segundo: 0,6 s em qualquer tela)
const VOLTA = { espera: 5000, quadros: 18, qps: 30 };
let timerVolta = 0;
let volta = null;
const _esf = new THREE.Spherical();

function cancelaVolta() {
  clearTimeout(timerVolta);
  volta = null;
}

function iniciaVolta() {
  if (aberto) return;
  // zera a inércia que sobrou do giro (o amortecimento do OrbitControls é por quadro)
  controls.enableDamping = false;
  controls.update();
  controls.enableDamping = true;
  const alvo = new THREE.Vector3(...POSES.capa.alvo);
  const de = new THREE.Spherical().setFromVector3(camera.position.clone().sub(alvo));
  const para = new THREE.Spherical().setFromVector3(new THREE.Vector3(...POSES.capa.pos).sub(alvo));
  // pelo caminho mais curto em volta da maquete
  const d = para.theta - de.theta;
  para.theta = de.theta + Math.atan2(Math.sin(d), Math.cos(d));
  volta = { de, para, alvo, q: reduzido ? VOLTA.quadros : 0 };
}

function passoVolta(dt) {
  if (!volta) return;
  volta.q = Math.min(VOLTA.quadros, volta.q + dt * VOLTA.qps);
  const e = ease.inOutCubic(volta.q / VOLTA.quadros);
  const { de, para } = volta;
  const L = THREE.MathUtils.lerp;
  _esf.set(L(de.radius, para.radius, e), L(de.phi, para.phi, e), L(de.theta, para.theta, e));
  camera.position.setFromSpherical(_esf).add(volta.alvo);
  controls.target.copy(volta.alvo);
  if (volta.q >= VOLTA.quadros) volta = null;
}

controls.addEventListener('start', () => {
  if (voo) { voo.resolve(); voo = null; }
  cancelaVolta();
  if (!aberto) dicaGirar.classList.add('usada');
  escondeRender();
});
controls.addEventListener('end', () => {
  if (aberto) return;
  clearTimeout(timerVolta);
  timerVolta = setTimeout(iniciaVolta, VOLTA.espera);
});

// andar com o teclado: W A S D ou setas; Q e E descem e sobem
const teclas = new Set();
const TECLAS = {
  KeyW: [0, 0, 1], ArrowUp: [0, 0, 1], KeyS: [0, 0, -1], ArrowDown: [0, 0, -1],
  KeyD: [1, 0, 0], ArrowRight: [1, 0, 0], KeyA: [-1, 0, 0], ArrowLeft: [-1, 0, 0],
  KeyE: [0, 1, 0], PageUp: [0, 1, 0], KeyQ: [0, -1, 0], PageDown: [0, -1, 0],
};
// só com o card aberto e o cursor (ou o foco) na maquete: no resto da página as setas rolam
let sobrePalco = false;
palco.addEventListener('pointerenter', () => { sobrePalco = true; });
palco.addEventListener('pointerleave', () => { sobrePalco = false; });
addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && aberto) { fecha(); return; }
  if (!TECLAS[e.code] || e.altKey || e.ctrlKey || e.metaKey) return;
  if (!aberto || !(sobrePalco || document.activeElement === canvas)) return;
  if (e.target.closest && e.target.closest('input, textarea, select, button')) return;
  e.preventDefault();
  if (!teclas.size) controls.dispatchEvent({ type: 'start' });
  teclas.add(e.code);
});
addEventListener('keyup', (e) => teclas.delete(e.code));
addEventListener('blur', () => teclas.clear());
const _frente = new THREE.Vector3();
const _lado = new THREE.Vector3();
const _passo = new THREE.Vector3();
function anda(dt) {
  if (!teclas.size) return;
  camera.getWorldDirection(_frente);
  _frente.y = 0;
  if (_frente.lengthSq() < 1e-6) _frente.set(0, 0, -1);
  _frente.normalize();
  _lado.crossVectors(_frente, camera.up).normalize();
  _passo.set(0, 0, 0);
  for (const k of teclas) {
    const [x, y, z] = TECLAS[k];
    _passo.addScaledVector(_lado, x).addScaledVector(_frente, z);
    _passo.y += y;
  }
  if (_passo.lengthSq() < 1e-6) return;
  // mais rápido de longe, devagar dentro do quarto
  const vel = THREE.MathUtils.clamp(camera.position.distanceTo(controls.target) * 0.8, 0.7, 3.5);
  _passo.normalize().multiplyScalar(vel * dt);
  camera.position.add(_passo);
  controls.target.add(_passo);
}

// rolar para dentro quando já está colado no alvo: em vez de travar, segue em frente
canvas.addEventListener('wheel', (e) => {
  if (!aberto || e.deltaY >= 0) return;
  const d = camera.position.distanceTo(controls.target);
  if (d > controls.minDistance * 1.25) return;
  camera.getWorldDirection(_frente);
  _frente.multiplyScalar(Math.min(0.25, Math.abs(e.deltaY) * 0.0015 + 0.04));
  // só avança enquanto o alvo continua no quarto e a câmera não desce até o piso
  _passo.copy(controls.target).add(_frente);
  if (!LIM_ALVO.containsPoint(_passo) || camera.position.y + _frente.y < 0.35) return;
  camera.position.add(_frente);
  controls.target.copy(_passo);
}, { passive: true });

// duplo clique numa peça: voa até ela e passa a girar em volta dela
const _raio = new THREE.Raycaster();
const _ndc = new THREE.Vector2();
function visivel(o) {
  for (let x = o; x; x = x.parent) if (!x.visible) return false;
  const u = o.material && o.material.userData && o.material.userData.u;
  return !u || u.uFade.value > 0.5;
}
canvas.addEventListener('dblclick', (e) => {
  if (!aberto) return;
  const r = canvas.getBoundingClientRect();
  _ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  _raio.setFromCamera(_ndc, camera);
  const hit = _raio.intersectObject(raiz, true).find((h) => visivel(h.object) && !(h.object.material || {}).transparent);
  if (!hit) return;
  controls.dispatchEvent({ type: 'start' });
  const alvo = hit.point.clone();
  const dist = THREE.MathUtils.clamp(camera.position.distanceTo(alvo) * 0.45, 0.6, 2.2);
  const pos = alvo.clone().addScaledVector(camera.position.clone().sub(alvo).normalize(), dist);
  const de = { pos: camera.position.clone(), alvo: controls.target.clone(), fov: camera.fov };
  const para = { pos, alvo, fov: camera.fov };
  if (reduzido) {
    camera.position.copy(pos); controls.target.copy(alvo);
    return;
  }
  voo = { de, para, t: 0, duracao: 1.1, resolve: () => {} };
});

// ------------------------------------------------------------------ interface
const botoes = [...document.querySelectorAll('[data-cat]')];
let sequencia = 0;

function marca() {
  botoes.forEach((b) => b.setAttribute('aria-pressed', String(estado.ativo[+b.dataset.cat])));
  const n = Object.values(estado.ativo).filter(Boolean).length;
  contagem.textContent = `${n} de 7`;
}

// linha de progresso de cada fase (enche enquanto ela se monta)
function progressoDosBotoes() {
  for (const b of botoes) {
    const c = +b.dataset.cat;
    const v = c === 7 ? (renderFinal.classList.contains('visivel') ? 1 : 0) : estado.prog[c];
    const s = v.toFixed(3);
    if (b._p !== s) { b._p = s; b.style.setProperty('--p', s); }
  }
}

function escondeRender() {
  renderFinal.classList.remove('visivel');
}

async function mostraResultado(token) {
  for (let c = 1; c <= 6; c++) estado.ativo[c] = true;
  estado.ativo[7] = true;
  marca();
  await vaiPara(POSES[7], 2.6);
  // espera tudo terminar de montar antes de revelar a imagem
  await new Promise((resolve) => {
    const checa = () => {
      const pronto = [1, 2, 3, 4, 5, 6].every((c) => estado.prog[c] >= 1);
      if (pronto || token !== sequencia) resolve(); else setTimeout(checa, 120);
    };
    checa();
  });
  if (token === sequencia && estado.ativo[7]) renderFinal.classList.add('visivel');
}

function alterna(cat, ligar = !estado.ativo[cat], mover = true) {
  escondeRender();
  if (cat === 7) {
    if (ligar) return mostraResultado(sequencia);
    estado.ativo[7] = false;
    marca();
    return Promise.resolve();
  }
  estado.ativo[cat] = ligar;
  if (!ligar) estado.ativo[7] = false;
  marca();
  if (ligar && mover) return vaiPara(POSES[cat]);
  return Promise.resolve();
}

botoes.forEach((b) => b.addEventListener('click', () => {
  sequencia++;
  alterna(+b.dataset.cat);
}));

const espera = (ms) => new Promise((r) => setTimeout(r, ms));

async function montaTudo(token) {
  for (let c = 1; c <= 6; c++) {
    if (token !== sequencia) return;
    alterna(c, true);
    await espera((DURACAO[c] + 0.9) * 1000 * (reduzido ? 0.1 : 1));
  }
  if (token !== sequencia) return;
  mostraResultado(token);
}

function desligaTudo() {
  escondeRender();
  for (let c = 1; c <= 7; c++) estado.ativo[c] = false;
  marca();
}

document.getElementById('montar').addEventListener('click', () => montaTudo(++sequencia));

document.getElementById('limpar').addEventListener('click', () => {
  sequencia++;
  desligaTudo();
  vaiPara(POSES[0]);
});

// ------------------------------------------------------------------ abrir e fechar o card
// O card cresce no próprio lugar (sem outra página). Ao abrir, a maquete se desfaz e se
// monta de novo, fase a fase; qualquer clique numa fase interrompe e deixa combinar.
async function abre({ demonstracao = true } = {}) {
  if (aberto) return;
  aberto = true;
  cancelaVolta();
  cartao.dataset.aberto = 'true';
  painel.inert = false;
  botaoAbrir.setAttribute('aria-expanded', 'true');
  textoAbrir.textContent = 'Fechar projeto';
  modoControles();
  document.body.classList.add('abrindo');
  cartao.scrollIntoView({ behavior: reduzido ? 'auto' : 'smooth', block: 'start' });
  setTimeout(() => document.body.classList.remove('abrindo'), 1300);
  if (!demonstracao) return;
  const token = ++sequencia;
  desligaTudo();
  vaiPara(POSES[0], 1.8);
  await espera(reduzido ? 100 : 1900);
  if (token === sequencia && aberto) montaTudo(token);
}

function fecha() {
  if (!aberto) return;
  aberto = false;
  sequencia++;
  teclas.clear();
  cartao.dataset.aberto = 'false';
  painel.inert = true;
  botaoAbrir.setAttribute('aria-expanded', 'false');
  textoAbrir.textContent = 'Abrir projeto';
  escondeRender();
  // a capa é sempre a maquete pronta
  for (let c = 1; c <= 6; c++) estado.ativo[c] = true;
  estado.ativo[7] = false;
  marca();
  modoControles(false);
  vaiPara(POSES.capa, 1.4).then(() => { if (!aberto) modoControles(); });
  if (painel.contains(document.activeElement) || document.activeElement === canvas) botaoAbrir.focus({ preventScroll: true });
  requestAnimationFrame(() => cartao.scrollIntoView({ behavior: reduzido ? 'auto' : 'smooth', block: 'nearest' }));
}

botaoAbrir.addEventListener('click', () => (aberto ? fecha() : abre()));
document.getElementById('fechar').addEventListener('click', fecha);

// ------------------------------------------------------------------ tamanho
function redimensiona() {
  const w = palco.clientWidth;
  const h = palco.clientHeight;
  renderer.setSize(w, h, false);
  composer.setSize(w, h);
  camera.aspect = w / Math.max(1, h);
  camera.fov = fovPara(poseAtual);
  camera.updateProjectionMatrix();
}
new ResizeObserver(redimensiona).observe(palco);

// fora da tela a maquete não é desenhada (o estado continua andando)
let naTela = true;
new IntersectionObserver(([en]) => { naTela = en.isIntersecting; }).observe(palco);
let primeiroQuadro = true;
let avisaPronta = null;
const cenaPronta = new Promise((r) => { avisaPronta = r; });

// ------------------------------------------------------------------ quadro a quadro
const relogio = new THREE.Timer();
const dentro = new THREE.Vector3();
const dirSol = new THREE.Vector3();

function quadro() {
  relogio.update();
  const dt = Math.min(relogio.getDelta(), 0.05);

  // progresso de cada categoria
  for (let c = 1; c <= 6; c++) {
    const alvo = estado.ativo[c] ? 1 : 0;
    const vel = (reduzido ? 20 : 1) / DURACAO[c] * (alvo ? 1 : 1.6);
    const p = estado.prog[c];
    if (p < alvo) estado.prog[c] = Math.min(1, p + vel * dt);
    else if (p > alvo) estado.prog[c] = Math.max(0, p - vel * dt);
  }
  uOnda.value = ease.inOutCubic(estado.prog[3]);
  estado.noite = THREE.MathUtils.smoothstep(estado.prog[5], 0.02, 0.45);

  for (const p of pecas) {
    const P = p.cat === 0 ? 1 : estado.prog[p.cat];
    aplica(p, p.anim === 'base' ? 1 : cl((P - p.atraso) / p.duracao));
    if (p.sombra) {
      // a sombra fantasma acompanha a montagem, mas não o dissolver da vista de fora
      p.sombra.visible = p.pivo.visible;
      p.sombra.position.copy(p.pivo.position);
      p.sombra.quaternion.copy(p.pivo.quaternion);
      p.sombra.scale.copy(p.pivo.scale);
    }
  }

  // paredes entre a câmera e o quarto se dissolvem (vista de casa de bonecas)
  const cp = camera.position;
  const fora = {
    xmin: cp.x < SALA.xMin - 0.05, xmax: cp.x > SALA.xMax + 0.05,
    ymin: cp.z > SALA.zMax + 0.05, ymax: cp.z < SALA.zMin - 0.05,
  };
  for (const k of Object.keys(fora)) {
    const alvo = fora[k] ? 0 : 1;
    estado.fadeParede[k] += (alvo - estado.fadeParede[k]) * Math.min(1, dt * 6);
    if (primeiroQuadro || Math.abs(alvo - estado.fadeParede[k]) < 0.02) estado.fadeParede[k] = alvo;
  }
  dentro.copy(cp);
  const naSala = cp.x > SALA.xMin && cp.x < SALA.xMax && cp.z > SALA.zMin && cp.z < SALA.zMax && cp.y < SALA.alt;
  const alvoTeto = naSala && estado.prog[1] >= 1 ? 1 : 0;
  estado.teto += (alvoTeto - estado.teto) * Math.min(1, dt * 6);
  if (primeiroQuadro || Math.abs(alvoTeto - estado.teto) < 0.02) estado.teto = alvoTeto;   // sem pontilhado residual
  for (const p of pecas) {
    let f = 1;
    if (p.parede) f = estado.fadeParede[p.parede];
    if (p.anim === 'teto') f = estado.teto;
    if (f < 0.02) p.pivo.visible = false;
    for (const m of p.mats) m.userData.u.uFade.value = f;
  }

  // luz do dia o tempo todo, como nos renders do Lumion (dia claro pela cortina);
  // a etapa 05 acende LED, pendente e letreiro e esquenta um pouco o sol
  const n = estado.noite;
  const L = THREE.MathUtils.lerp;
  ceu.intensity = L(0.42, NOITE.ceu, n);
  ceu.color.lerpColors(DIA.corCeu, NOITE.corCeu, n);
  ceu.groundColor.lerpColors(DIA.corChao, NOITE.corChao, n);
  scene.environmentIntensity = L(0.3, NOITE.ambiente, n);
  sol.intensity = L(5.5, NOITE.sol, n);
  sol.color.lerpColors(SOL.corDia, NOITE.corSol, n);
  sol.position.copy(SOL.alvo).addScaledVector(dirSol.lerpVectors(SOL.dia, SOL.tarde, n).normalize(), 8);
  luzJanela.intensity = L(1.8, NOITE.janela, n);
  luzJanela.color.lerpColors(DIA.corJanela, NOITE.corJanela, n);
  rebate.intensity = L(0.4, NOITE.rebate, n);
  luzFrente.intensity = NOITE.frente * n;
  luzFrente.color.copy(NOITE.corFrente);
  uLuzCortina.value = L(0.6, 0.2, n);
  const pend = pecas.find((p) => p.nome === 'pendente');
  const pendOn = pend ? cl((estado.prog[5] - pend.atraso) / pend.duracao) : 0;
  // o pendente é decorativo: globo leitoso aceso, luz baixa (antes estourava a imagem)
  luzPendente.intensity = NOITE.pendente * n * pendOn;
  luzAmbienteNoite.intensity = NOITE.geral * n;
  luzAmbienteNoite.color.copy(NOITE.corGeral);
  for (const f of fitas) {
    const on = cl((estado.prog[5] - f.peca.atraso) / f.peca.duracao);
    f.luz.intensity = NOITE.led * n * on;
  }
  for (const p of pecas) {
    for (const m of p.mats) {
      const papel = m.userData.papel;
      if (papel === 'led') m.emissiveIntensity = NOITE.ledBrilho * n;
      else if (papel === 'globo') m.emissiveIntensity = 1.25 * n * pendOn;
      else if (papel === 'letreiro') m.emissiveIntensity = 1.1 * n;
      else if (papel === 'exterior') m.emissiveIntensity = 1.35;
    }
  }

  // voo da câmera
  if (voo) {
    voo.t = Math.min(1, voo.t + dt / voo.duracao);
    const e = ease.inOutCubic(voo.t);
    camera.position.lerpVectors(voo.de.pos, voo.para.pos, e);
    controls.target.lerpVectors(voo.de.alvo, voo.para.alvo, e);
    camera.fov = THREE.MathUtils.lerp(voo.de.fov, voo.para.fov, e);
    camera.updateProjectionMatrix();
    if (voo.t >= 1) { const r = voo.resolve; voo = null; r(); }
  }
  FUNDO.lerp(fundoAlvo, reduzido ? 1 : Math.min(1, dt * 5));
  passoVolta(dt);
  anda(dt);
  controls.target.clamp(LIM_ALVO.min, LIM_ALVO.max);
  controls.update();
  camera.position.clamp(LIM_CAM.min, LIM_CAM.max);
  progressoDosBotoes();
  if (naTela || primeiroQuadro) {
    composer.render(dt);
    if (primeiroQuadro) { primeiroQuadro = false; avisaPronta(); }
  }
  requestAnimationFrame(quadro);
}

// ------------------------------------------------------------------ carregamento
const loader = new GLTFLoader();
loader.setMeshoptDecoder(MeshoptDecoder);
const urlModelo = new URL('modelos/solar.glb', document.baseURI).href;

// O meshopt guarda as posições comprimidas (inteiros) com a escala no nó. As texturas
// e as máscaras do shader usam metros, então a geometria volta para metros aqui.
function emMetros(raizGltf) {
  raizGltf.updateMatrixWorld(true);
  // a mesma geometria pode servir a mais de uma peça: cada uma ganha a sua cópia
  // (feita antes de qualquer conversão)
  const malhas = [];
  const vistas = new Set();
  raizGltf.traverse((o) => { if (o.isMesh) malhas.push(o); });
  for (const o of malhas) {
    if (vistas.has(o.geometry)) o.geometry = o.geometry.clone();
    vistas.add(o.geometry);
  }
  malhas.forEach((o) => {
    const g = o.geometry;
    for (const nome of ['position', 'normal']) {
      const a = g.getAttribute(nome);
      if (!a) continue;
      const f = new Float32Array(a.count * 3);
      for (let i = 0; i < a.count; i++) {
        f[i * 3] = a.getX(i); f[i * 3 + 1] = a.getY(i); f[i * 3 + 2] = a.getZ(i);
      }
      g.setAttribute(nome, new THREE.BufferAttribute(f, 3));
    }
    g.applyMatrix4(o.matrixWorld);
    g.computeBoundingBox();
    g.computeBoundingSphere();
  });
  raizGltf.traverse((o) => {
    if (o === raizGltf) return;
    o.position.set(0, 0, 0);
    o.quaternion.identity();
    o.scale.set(1, 1, 1);
  });
}

// mostrador do despertador (a textura original se perdeu na exportação do SketchUp):
// desenhado aqui e colocado sobre o fundo do relógio
function criaMostrador({ centro, normal, raio }) {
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

function criaPuxador({ p, n }) {
  const g = new THREE.CylinderGeometry(0.0105, 0.0095, 0.016, 28);
  const m = new THREE.Mesh(g, material('puxador', true));
  const dir = new THREE.Vector3(...n);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
  m.position.set(...p).addScaledVector(dir, 0.008);
  return m;
}

async function montaCena(gltf) {
  const nos = [...gltf.scene.children];
  for (const obj of nos) {
    const ex = obj.userData || {};
    // as dobras do fundo da cortina encostavam no caixilho da janela e o atravessavam
    if (obj.name === 'cortina') {
      // voil: dobras rasas (metade da profundidade do modelo) e afastadas do caixilho
      const fundo = -1.545;
      obj.scale.z = 0.5;
      obj.position.z = fundo + 0.018 - fundo * 0.5;
    }
    // o material do glTF traz o papel no nome; o shader é criado aqui
    obj.traverse((o) => { if (o.isMesh) o.material = material(o.material.name || 'branco', !!ex.suave); });
    if (ex.mostrador) obj.add(criaMostrador(ex.mostrador));
    if (PUXADORES[obj.name]) obj.add(criaPuxador(PUXADORES[obj.name]));
    registra(obj, { cat: ex.cat ?? 0, anim: ex.anim || 'surge', parede: ex.parede, eixo: ex.eixo, nome: obj.name });
  }
  criaParedes();
  criaLeds();
  organiza();
  // teto, caixilho da janela e cortina também seguram o sol quando dissolvidos
  for (const p of pecas) {
    if (p.nome === 'teto' || p.nome === 'janela') criaSombra(p, p.pivo.children[0].children[0].clone());
    if (p.nome === 'cortina') criaSombra(p, p.pivo.children[0].children[0].clone(), profCortina);
  }
  const pend = pecas.find((p) => p.nome === 'pendente');
  if (pend) {
    const c = pend.caixa.getCenter(new THREE.Vector3());
    luzPendente.position.set(c.x, pend.caixa.min.y + 0.065, c.z);   // centro do globo
  }
  // a capa já começa com a maquete pronta (fases 01 a 06; o render fica para o card aberto)
  for (let c = 1; c <= 6; c++) { estado.ativo[c] = true; estado.prog[c] = 1; }
  for (const p of pecas) aplica(p, 1);
  marca();
  redimensiona();
  vaiPara(POSES.capa, 0);
  modoControles();
  // compila os shaders antes do primeiro quadro (sem travar a lâmpada da abertura)
  try { await renderer.compileAsync(scene, camera); } catch (e) { /* segue: compila no primeiro quadro */ }
  barra.classList.add('pronto');
  requestAnimationFrame(quadro);
  if (DEBUG) expoe();
  if (params.has('aberto')) abre({ demonstracao: !DEBUG });
}

const progresso = (ev) => {
  if (ev.total) barra.firstElementChild.style.width = `${(ev.loaded / ev.total) * 100}%`;
};

// texturas primeiro (os materiais são criados com elas), o modelo em paralelo
const texLoader = new THREE.TextureLoader();
const anisotropia = Math.min(8, renderer.capabilities.getMaxAnisotropy());
const carregaMapa = (arquivo) => texLoader.loadAsync(new URL(`texturas/${arquivo}.jpg`, document.baseURI).href)
  .then((t) => {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = anisotropia;
    t.colorSpace = THREE.NoColorSpace;
    return t;
  });
const texturas = Promise.all(NOMES_MAPAS.map(async (nome) => {
  const [d, n] = await Promise.all([carregaMapa(nome + '_d'), carregaMapa(nome + '_n')]);
  MAPAS[nome] = { d, n };
})).catch((e) => console.warn('texturas indisponíveis, seguindo sem elas', e));

const modelo = window.__solarGLB
  // prévia hospedada onde .glb não é servido: o modelo vem embutido em base64 (ver ferramentas/previa.mjs)
  ? loader.parseAsync(Uint8Array.from(atob(window.__solarGLB), (c) => c.charCodeAt(0)).buffer, '')
  : loader.loadAsync(urlModelo, progresso);

// assim que o modelo chega: geometria em metros e o pendente vai para a lâmpada da abertura,
// que desce quando a maquete do card já desenhou o primeiro quadro (ou em 4 s, no máximo)
const modeloEmMetros = modelo.then((gltf) => {
  emMetros(gltf.scene);
  const pend = gltf.scene.getObjectByName('pendente');
  const tela = document.getElementById('lampada');
  if (pend && tela) {
    try {
      const lampada = iniciaLampada({
        canvas: tela, cabeca: document.getElementById('abertura'), nome: document.getElementById('nome'), pendente: pend.clone(true),
      });
      Promise.race([cenaPronta, espera(4000)]).then(() => setTimeout(() => lampada.desce(), 250));
    } catch (e) { console.warn('lâmpada indisponível', e); }
  }
  return gltf;
});
Promise.all([modeloEmMetros, texturas]).then(([gltf]) => montaCena(gltf)).catch((e) => console.error(e));

// ------------------------------------------------------------------ ferramentas de calibração (?debug)
function expoe() {
  window.__solar = {
    THREE, camera, controls, estado, pecas, POSES, scene, sol, sombras, luzJanela, ceu, ao, bloom, NOITE, fitas, luzAmbienteNoite, tons, ToneMappingMode,
    abre, fecha, iniciaVolta, VOLTA, get volta() { return volta; }, get aberto() { return aberto; },
    tudo(noite = true) {
      for (let c = 1; c <= 6; c++) { estado.ativo[c] = true; estado.prog[c] = 1; }
      if (!noite) { estado.ativo[5] = false; estado.prog[5] = 0; }
      marca();
    },
    ate(c) { for (let i = 1; i <= 6; i++) { estado.ativo[i] = i <= c; estado.prog[i] = i <= c ? 1 : 0; } marca(); },
    pose(pos, alvo, fov) {
      const p = { pos, alvo, fov, render: true };
      POSES[7] = p; vaiPara(p, 0);
    },
    poseN(n) { vaiPara(POSES[n], 0); },
    render(op) { renderFinal.style.transition = 'none'; renderFinal.style.opacity = String(op); },
  };
}
