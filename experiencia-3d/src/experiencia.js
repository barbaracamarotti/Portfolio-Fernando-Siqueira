// Experiência 3D de um projeto, dentro do seu card na página inicial.
// Fechado, o card mostra a maquete pronta: só gira, e 5 s depois de largada volta
// sozinha à pose da capa (ease in-out em 18 quadros). Aberto, o card cresce no lugar e
// o visitante liga as fases do projeto, que vão se montando:
// 01 layout, 02 marcenaria, 03 cores, 04 mobiliário, 05 iluminação,
// 06 decoração e 07 resultado (a câmera para no ângulo do render final
// e a imagem do Lumion surge por cima).
// O que é de cada projeto (cores, luz, poses, paredes, ordem da montagem) fica em
// src/projetos/<projeto>.js; aqui está o que é comum a todos.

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

const params = new URLSearchParams(location.search);
const reduzido = matchMedia('(prefers-reduced-motion: reduce)').matches;
const DEBUG = params.has('debug');
const BRANCO = new THREE.Color('#f2efea');
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const cl = (v) => Math.min(1, Math.max(0, v));
const f4 = (v) => Number(v).toFixed(4);

export const ease = {
  outCubic: (t) => 1 - (1 - t) ** 3,
  inOutCubic: (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2),
  outBack: (t) => { const c1 = 1.4, c3 = c1 + 1; return 1 + c3 * (t - 1) ** 3 + c1 * (t - 1) ** 2; },
  outQuint: (t) => 1 - (1 - t) ** 5,
};

let uniLib = false;

// cartao: o <article class="cartao">; P: o projeto (src/projetos); mapas: as texturas
// procedurais já carregadas { nome: { d, n } }; aoCarregar(gltf): chamado com o modelo
// em metros, antes de a cena ser montada (a lâmpada da abertura usa o pendente do Solar)
export function criaExperiencia(cartao, P, { mapas = {}, mapasProntos = Promise.resolve(), aoCarregar } = {}) {
  const corDoPapel = (papel) => {
    const especial = P.corEspecial && P.corEspecial(papel);
    if (especial) return especial;
    if (papel.startsWith('cor:')) return papel.slice(4);
    return P.paleta[papel] || P.paleta.branco || '#f3f1ed';
  };

  // ---------------------------------------------------------------- material com "onda" de cor, dissolver e revelar
  const uOnda = { value: 0 };
  const uLuzCortina = { value: 0 };   // brilho da cortina contra o sol
  // corte de casa de bonecas (como no The Sims): cada trecho reto de parede
  // (P.paredes.segmentos) desce inteiro até um rodapé ou fica de pé, conforme o lado de onde a
  // câmera olha. Por trecho: uSegCaixa (x0, z0, x1, z1) é a parede; uSegFaixa, a faixa dos dois
  // lados dela, onde os móveis altos também baixam; uSegH, as alturas do corte (x: parede,
  // y: móveis, z: peças que somem inteiras). uNSeg = 0 desliga o corte (e o laço no shader).
  const N_SEG = 16;
  const uSegCaixa = { value: Array.from({ length: N_SEG }, () => new THREE.Vector4()) };
  const uSegFaixa = { value: Array.from({ length: N_SEG }, () => new THREE.Vector4()) };
  const uSegH = { value: Array.from({ length: N_SEG }, () => new THREE.Vector3(1e3, 1e3, 1e3)) };
  const uNSeg = { value: 0 };
  // poché: o miolo das paredes cortadas (as faces de trás, vistas por dentro) num tom chapado
  const uPoche = { value: new THREE.Color(P.corte?.poche ?? '#3b322c') };
  // a onda de cor da etapa 03 atravessa a maquete nesta direção (em metros)
  const onda = P.onda || { dir: [0.62, 0, -0.78], desloc: 2.1, escala: 4.2 };
  const ONDA = `clamp((dot(vMundo, vec3(${onda.dir.map(f4).join(', ')})) + ${f4(onda.desloc)}) / ${f4(onda.escala)}, 0.0, 1.0)`;
  // regiões da cortina na frente das janelas (smoothstep em x e em y, nas coordenadas da peça)
  // cor do sol atravessando o voil (o Solar é quase branco; o 505, de fim de tarde, dourado)
  const TOM_CORTINA = (P.cortina?.tom || [1.0, 0.99, 0.97]).map(f4).join(', ');
  const JANELAS = (P.cortina?.janelas || []).map((j) => `smoothstep(${f4(j[0])}, ${f4(j[1])}, vRep.x) * (1.0 - smoothstep(${f4(j[2])}, ${f4(j[3])}, vRep.x))
              * smoothstep(${f4(j[4])}, ${f4(j[5])}, vRep.y) * (1.0 - smoothstep(${f4(j[6])}, ${f4(j[7])}, vRep.y))`).join(' + ') || '0.0';

  function material(papel, suave = false) {
    const ac = P.acabamento[papel] || {};
    const tecido = suave && P.tecidos.has(papel);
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
    if (ac.envMapIntensity != null) { mat.envMap = scene.environment; mat.envMapIntensity = ac.envMapIntensity; }
    // camadas: pintura desenhada por cima de outra no mesmo plano (o bordô sobre o branco da
    // parede, o revestimento sobre a pintura, o piso sobre a laje). A de baixo recua na
    // profundidade e perde o empate, senão as duas brigam em triângulos (z-fighting). No
    // celular a profundidade é mais grossa: o passo entre camadas é o dobro do que bastava
    // no computador. O vidro do espelho vem para a frente (camada -1): no SketchUp ele fica
    // colado, a menos de 0,5 mm, na chapa de trás e na parede, e virava cacos de triângulo.
    const camada = P.camadas?.[papel] ?? (papel === 'espelho' ? -1 : 0);
    if (camada) {
      mat.polygonOffset = true;
      mat.polygonOffsetFactor = camada * 2;
      mat.polygonOffsetUnits = camada * 4;
    }
    if (P.transparente[papel]) {
      mat.transparent = true;
      mat.opacity = P.transparente[papel];
      mat.depthWrite = false;
    }
    if (P.emissivos[papel]) {
      mat.emissive = new THREE.Color(P.emissivos[papel]);
      mat.emissiveIntensity = 0;
    }
    const tx = P.textura[papel] && mapas[P.textura[papel].mapa] ? P.textura[papel] : null;
    const u = {
      uBranco: { value: BRANCO.clone() },
      uCor: { value: mat.color.clone() },
      uOnda,
      uFade: { value: 1 },
      uSegCaixa, uSegFaixa, uSegH, uNSeg, uPoche,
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
        tDet: { value: mapas[tx.mapa].d },
        tNor: { value: mapas[tx.mapa].n },
        uEscala: { value: tx.escala },
        uContraste: { value: new THREE.Vector3(...tx.contraste) },
        uNormal: { value: tx.normal },
        uRugVar: { value: tx.rugosidade || 0 },
        uGiro: { value: tx.giro ? 1 : 0 },
      });
      // desenho em duas cores (as linhas do tapete): onde o detalhe é claro, vira cor2
      if (tx.cor2) u.uCor2 = { value: new THREE.Color(tx.cor2) };
    }
    if (papel === 'cortina') u.uLuzCortina = uLuzCortina;
    mat.userData.u = u;
    mat.userData.papel = papel;
    const defs = (tx ? '#define TRIPLANAR\n' : '') + (tx && tx.cor2 ? '#define MISTURA\n' : '') + (papel === 'cortina' ? '#define CORTINA\n' : '');
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, u);
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vMundo;\nvarying vec3 vRep;\nvarying vec3 vNorR;')
        .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nvNorR = objectNormal;')
        .replace('#include <project_vertex>', `#include <project_vertex>
vMundo = (modelMatrix * vec4(transformed, 1.0)).xyz;
vRep = transformed;`);
      sh.fragmentShader = defs + sh.fragmentShader
        // normal plana segura: de lado (quase de perfil para a câmera) as derivadas ficam
        // paralelas, a normal vira NaN e o bloom espalha o NaN pela tela inteira (tela preta)
        .replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin
          .replace('vec3 normal = normalize( cross( fdx, fdy ) );', 'vec3 nPl = cross( fdx, fdy );\n\tvec3 normal = dot( nPl, nPl ) > 1e-30 ? normalize( nPl ) : vec3( 0.0, 0.0, 1.0 );'))
        // espelhos: o reflexo do cubemap é projetado na caixa do cômodo (parallax correto)
        .replace('#include <envmap_physical_pars_fragment>', THREE.ShaderChunk.envmap_physical_pars_fragment
          .replace('reflectVec = transformDirectionByInverseViewMatrix( reflectVec, viewMatrix );', `reflectVec = transformDirectionByInverseViewMatrix( reflectVec, viewMatrix );
#ifdef ESPELHO
      {
        vec3 rMax = (uCaixaMax - vMundo) / reflectVec;
        vec3 rMin = (uCaixaMin - vMundo) / reflectVec;
        vec3 rLim = max(rMax, rMin);
        float fa = min(min(rLim.x, rLim.y), rLim.z);
        reflectVec = normalize(vMundo + reflectVec * fa - uCuboPos);
      }
#endif`))
        .replace('#include <dithering_fragment>', `#include <dithering_fragment>
  if (any(isnan(gl_FragColor))) gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0);
#ifdef POCHE
  // parede é sólido fechado: face de trás só aparece onde a parede foi cortada
  if (!gl_FrontFacing) gl_FragColor = vec4(uPoche, 1.0);
#endif`)
        .replace('#include <common>', `#include <common>
varying vec3 vMundo; varying vec3 vRep; varying vec3 vNorR;
uniform vec3 uBranco; uniform vec3 uCor; uniform float uOnda; uniform float uFade;
uniform vec4 uSegCaixa[16]; uniform vec4 uSegFaixa[16]; uniform vec3 uSegH[16]; uniform int uNSeg; uniform vec3 uPoche;
uniform int uModo; uniform float uRevela; uniform vec3 uEixo; uniform vec2 uFaixa;
uniform vec3 uEixo2; uniform vec2 uFaixa2; uniform float uPasso;
#ifdef TRIPLANAR
uniform sampler2D tDet; uniform sampler2D tNor; uniform float uEscala; uniform vec3 uContraste;
uniform float uNormal; uniform float uRugVar; uniform float uGiro;
#endif
#ifdef MISTURA
uniform vec3 uCor2;
#endif
#ifdef CORTINA
uniform float uLuzCortina;
#endif
#ifdef ESPELHO
uniform vec3 uCaixaMin; uniform vec3 uCaixaMax; uniform vec3 uCuboPos;
#endif
float bayer4(vec2 p) {
  ivec2 q = ivec2(mod(p, 4.0));
  int i = q.x + q.y * 4;
  float m[16] = float[16](0.,8.,2.,10.,12.,4.,14.,6.,3.,11.,1.,9.,15.,7.,13.,5.);
  return (m[i] + 0.5) / 16.0;
}`)
        .replace('vec4 diffuseColor = vec4( diffuse, opacity );', `
  if (uFade < 0.999 && bayer4(gl_FragCoord.xy) > uFade) discard;
  if (uNSeg > 0) {
    float hCorte = 1e3;
    bool naParede = false;
#ifdef CORTE_PAREDE
    // parede: vale o trecho em cujo miolo ela está (nas quinas, se um dos dois está de pé, ela
    // fica); fora de todo miolo, os 4 cm em volta (batentes, caixilhos, revestimentos)
    float hMiolo = -1e3, hFolga = -1e3;
    for (int i = 0; i < 16; i++) {
      if (i >= uNSeg) break;
      vec4 c = uSegCaixa[i];
      if (vMundo.x > c.x - 0.04 && vMundo.x < c.z + 0.04 && vMundo.z > c.y - 0.04 && vMundo.z < c.w + 0.04) {
        if (vMundo.x > c.x - 0.001 && vMundo.x < c.z + 0.001 && vMundo.z > c.y - 0.001 && vMundo.z < c.w + 0.001) hMiolo = max(hMiolo, uSegH[i].x);
        else hFolga = max(hFolga, uSegH[i].x);
      }
    }
    if (hMiolo > -1e3) { naParede = true; hCorte = hMiolo; }
    else if (hFolga > -1e3) { naParede = true; hCorte = hFolga; }
#endif
    if (!naParede) {
      for (int i = 0; i < 16; i++) {
        if (i >= uNSeg) break;
        vec4 c = uSegFaixa[i];
        if (vMundo.x > c.x && vMundo.x < c.z && vMundo.z > c.y && vMundo.z < c.w) {
#if defined(CORTE_TUDO)
          hCorte = min(hCorte, uSegH[i].z);
#elif defined(CORTE_PAREDE)
          hCorte = min(hCorte, uSegH[i].x);
#else
          hCorte = min(hCorte, uSegH[i].y);
#endif
        }
      }
    }
    if (vMundo.y > hCorte) discard;
  }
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
  float w = ${ONDA};
  float f = uOnda * 1.3 - 0.15;
  float k = 1.0 - smoothstep(f - 0.12, f + 0.02, w);
  vec3 corProjeto = uCor;
  float gDet = 0.5;
#ifdef TRIPLANAR
  // coordenadas da peça montada (a textura acompanha a peça enquanto ela se move)
  #ifdef FLAT_SHADED
    vec3 nB = cross(dFdx(vRep), dFdy(vRep));
    nB = dot(nB, nB) > 1e-30 ? normalize(nB) : vec3(0.0, 1.0, 0.0);
  #else
    vec3 nB = normalize(vNorR);
  #endif
  vec3 bw = pow(abs(nB), vec3(4.0));
  bw /= max(bw.x + bw.y + bw.z, 1e-6);
  vec3 P = vRep / uEscala;
  vec2 uvX = P.zy;
  vec2 uvY = uGiro > 0.5 ? P.zx : P.xz;
  vec2 uvZ = P.xy;
  gDet = texture2D(tDet, uvX).r * bw.x + texture2D(tDet, uvY).r * bw.y + texture2D(tDet, uvZ).r * bw.z;
  corProjeto *= 1.0 + (gDet - 0.5) * uContraste;
#ifdef MISTURA
  corProjeto = mix(corProjeto, uCor2, smoothstep(0.7, 0.86, gDet));
#endif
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
    float fres = clamp(1.0 - abs(dot(normalize(normal), normalize(vViewPosition))), 0.0, 1.0);
    diffuseColor.a = clamp(mix(0.58, 0.96, pow(fres, 1.4)) * (0.9 + 0.4 * (gDet - 0.5)), 0.0, 1.0);
    // brilho do sol atravessando o tecido na frente da janela
    float jan = min(1.0, ${JANELAS});
    totalEmissiveRadiance += diffuseColor.rgb * vec3(${TOM_CORTINA}) * uLuzCortina
                           * (0.05 + 0.95 * jan) * (0.7 + 0.6 * gDet);
  }
#endif`);
    };
    mat.customProgramCacheKey = () => `exp-v5-${P.id}${defs}`;
    return mat;
  }

  // ---------------------------------------------------------------- cena
  const q = (sel) => cartao.querySelector(sel);
  const canvas = q('canvas.cena');
  const palco = canvas.parentElement;
  const renderFinal = q('.render-final');
  const barra = q('.carregando');
  const painel = q('.etapas');
  const botaoAbrir = q('.abrir');
  const textoAbrir = botaoAbrir.querySelector('.abrir-texto');
  const contagem = q('.contagem');
  const dicaGirar = q('.dica-girar');
  let aberto = false;
  // no toque a capa gira deslizando o dedo para os lados (na vertical a página rola)
  if (matchMedia('(pointer: coarse)').matches) dicaGirar.lastChild.textContent = 'deslize para girar';

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, stencil: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  if (!uniLib) { RectAreaLightUniformsLib.init(); uniLib = true; }

  const scene = new THREE.Scene();
  // fundo da maquete = cor da página depois do mapeamento de tons (#ebe6e1 no claro, #1b1918 no escuro)
  const FUNDOS = { claro: new THREE.Color('#f4efea'), escuro: new THREE.Color().setRGB(0.0371, 0.0364, 0.0357) };
  const FUNDO = (document.documentElement.dataset.tema === 'escuro' ? FUNDOS.escuro : FUNDOS.claro).clone();
  let fundoAlvo = document.documentElement.dataset.tema === 'escuro' ? FUNDOS.escuro : FUNDOS.claro;
  document.addEventListener('tema', (e) => { fundoAlvo = FUNDOS[e.detail] || FUNDOS.claro; sujo = 40; });
  scene.background = FUNDO;
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.45;

  const camera = new THREE.PerspectiveCamera(30, 1, 0.05, 80);

  // luz do dia: o sol entra pela janela, atravessa o voil e desenha a mancha de luz
  const { DIA, NOITE, SOL } = P;
  const ceu = new THREE.HemisphereLight(DIA.corCeu, DIA.corChao, DIA.ceu);
  scene.add(ceu);
  const sol = new THREE.DirectionalLight(SOL.corDia, DIA.sol);
  sol.target.position.copy(SOL.alvo);
  sol.position.copy(SOL.alvo).addScaledVector(SOL.dia, 8);
  scene.add(sol, sol.target);
  sol.castShadow = true;
  sol.shadow.mapSize.set(SOL.mapa || 2048, SOL.mapa || 2048);
  Object.assign(sol.shadow.camera, SOL.camera);
  sol.shadow.bias = -0.0003;
  sol.shadow.normalBias = 0.012;
  sol.shadow.radius = 3;
  // a câmera da sombra também enxerga a camada 1: paredes, teto, janela e cortina
  // "fantasmas", que seguram o sol mesmo quando a parede visível se dissolve
  sol.shadow.camera.layers.enable(1);

  // claridade das janelas: luz de área atrás do voil, voltada para dentro
  const luzesJanela = P.janelas.map((j) => {
    const l = new THREE.RectAreaLight(DIA.corJanela, DIA.janela, j.largura, j.altura);
    l.position.set(...j.pos);
    l.lookAt(...j.alvo);
    scene.add(l);
    return l;
  });
  // luz rebatida pela mancha de sol
  const rebate = new THREE.PointLight('#fff0e2', DIA.rebate, P.rebate.distancia, 2);
  rebate.position.set(...P.rebate.pos);
  scene.add(rebate);

  // preenchimento frontal da etapa 05: sem sombra e sem queda com a distância
  const luzFrente = new THREE.DirectionalLight(NOITE.corFrente, 0);
  luzFrente.position.set(...P.frente.pos);
  luzFrente.target.position.set(...P.frente.alvo);
  scene.add(luzFrente, luzFrente.target);
  const luzAmbienteNoite = new THREE.PointLight('#fff0e2', 0, P.geral.distancia, 2);
  luzAmbienteNoite.position.set(...P.geral.pos);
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
  chao.position.y = P.chao ?? -0.151;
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
    sol.shadow.mapSize.set(1024, 1024);
  }
  composer.addPass(ao);
  const bloom = new BloomEffect({ luminanceThreshold: 1.5, luminanceSmoothing: 0.25, intensity: 0.9, mipmapBlur: true, radius: 0.75 });
  const tons = new ToneMappingEffect({ mode: ToneMappingMode.NEUTRAL });
  composer.addPass(new EffectPass(camera, bloom, tons, new SMAAEffect()));

  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.minDistance = 0.4;
  controls.maxDistance = P.distanciaMax ?? 14;
  // navegação livre: girar (botão esquerdo / um dedo), arrastar a câmera para os lados
  // (botão direito, Shift + arrastar / dois dedos), aproximar na direção do cursor
  controls.maxPolarAngle = Math.PI * 0.86;   // dentro do ambiente dá para olhar na horizontal e para cima
  controls.enablePan = true;
  // arrastar com dois dedos (ou botão direito) desliza pelo piso, como num mapa
  controls.screenSpacePanning = false;
  controls.panSpeed = 0.9;
  controls.zoomToCursor = true;
  // limites: o alvo fica no ambiente (com folga) e a câmera não foge da cena nem entra no piso
  const LIM_ALVO = new THREE.Box3(new THREE.Vector3(...P.limites.alvo[0]), new THREE.Vector3(...P.limites.alvo[1]));
  const LIM_CAM = new THREE.Box3(new THREE.Vector3(...P.limites.cam[0]), new THREE.Vector3(...P.limites.cam[1]));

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

  // ---------------------------------------------------------------- peças
  // corte de casa de bonecas: com a câmera de fora (ou acima da altura dos olhos), cada trecho
  // de parede do lado da câmera desce inteiro até um rodapé de CORTE.parede, junto com portas,
  // janelas e ripados (CORTE.baixas); na faixa de CORTE.faixa de cada lado dele, os móveis
  // baixam até CORTE.altura e as peças de CORTE.inteiras somem. Visto de cima, toda a planta.
  const CORTE = {
    altura: 1.05, parede: 0.3, topo: 2.7, faixa: 0.7, olho: 1.75, tempo: 0.5,
    inteiras: ['cortina'], baixas: ['parede', 'batente', 'janela', 'ripado'], ...P.corte,
  };
  // trechos retos de parede: [eixo da normal ('x' ou 'z'), x0, z0, x1, z1] em metros
  const SEGS = (P.paredes.segmentos || []).slice(0, N_SEG).map(([eixo, x0, z0, x1, z1]) => {
    const ex = eixo === 'x';
    const f = CORTE.faixa;
    return {
      eixo, c: ex ? (x0 + x1) / 2 : (z0 + z1) / 2, baixo: false, t: 0,
      caixa: new THREE.Vector4(x0, z0, x1, z1),   // o miolo; a folga de 4 cm é do shader
      faixa: new THREE.Vector4(x0 - (ex ? f : 0), z0 - (ex ? 0 : f), x1 + (ex ? f : 0), z1 + (ex ? 0 : f)),
    };
  });
  SEGS.forEach((s, i) => { uSegCaixa.value[i].copy(s.caixa); uSegFaixa.value[i].copy(s.faixa); });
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
      // paredes: o corte de casa de bonecas mostra o miolo em poché
      if (extras.anim === 'parede' || extras.poche) o.material.defines = { ...o.material.defines, POCHE: '' };
      if (CORTE.inteiras.includes(extras.nome)) o.material.defines = { ...o.material.defines, CORTE_TUDO: '' };
      else if (CORTE.baixas.includes(extras.anim)) o.material.defines = { ...o.material.defines, CORTE_PAREDE: '' };
    });
    const p = {
      nome: extras.nome || obj.name, cat: extras.cat, anim: extras.anim, parede: extras.parede || null,
      pivo, ancora, caixa, mats, atraso: 0, duracao: 0.35, extras,
    };
    pecas.push(p);
    return p;
  }

  // caixas para paredes, folhas de porta e outras peças feitas em código
  function caixaMesh(x0, x1, y0, y1, z0, z1, papel) {
    const g = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0);
    g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    return new THREE.Mesh(g, material(papel));
  }

  // fitas de LED: a fita (que acende) e uma luz de área rente a ela
  const fitas = [];
  function criaFita({ a: pa, b: pb, alvo, up, cor = '#ffb878' }, { atraso = 0.25, duracao = 0.45, nome } = {}) {
    const a = new THREE.Vector3(...pa);
    const b = new THREE.Vector3(...pb);
    const comp = a.distanceTo(b);
    const g = new THREE.BoxGeometry(comp, 0.008, 0.014);
    g.translate(comp / 2, 0, 0);
    const m = new THREE.Mesh(g, material('led'));
    const dir = b.clone().sub(a).normalize();
    m.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), dir);
    m.position.copy(a);
    const grupo = new THREE.Group();
    grupo.add(m);
    const p = registra(grupo, { cat: 5, anim: 'led', nome: nome || 'led_' + fitas.length, sombra: false, ancora: a.clone() });
    p.dir = dir;
    p.atraso = atraso;
    p.duracao = duracao;
    const luz = new THREE.RectAreaLight(cor, 0, comp, 0.05);
    luz.position.copy(a).add(b).multiplyScalar(0.5);
    luz.up.set(...up);
    luz.lookAt(new THREE.Vector3(...alvo));
    scene.add(luz);
    fitas.push({ peca: p, luz });
    return p;
  }

  // ---------------------------------------------------------------- estado
  const DURACAO = P.duracao;
  const estado = {
    ativo: { 1: false, 2: false, 3: false, 4: false, 5: false, 6: false, 7: false },
    prog: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0, 7: 0 },
    noite: 0,
    teto: 0,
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
      case 'desliza': {
        // a gaveta sai na direção da frente (extras.desliza, em metros)
        const d = p.extras.desliza || [0, 0, -0.45];
        const r = 1 - ease.outCubic(t);
        pivo.position.set(ancora.x + d[0] * r, ancora.y + d[1] * r, ancora.z + d[2] * r);
        pivo.scale.setScalar(aparece);
        break;
      }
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

  // ---------------------------------------------------------------- câmera
  // Poses de referência pensadas para 16:9. "fov" é vertical.
  const POSES = P.poses;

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
  const _posPerto = new THREE.Vector3();
  function vaiPara(pose, duracao = 2.2) {
    poseAtual = pose;
    sujo = Math.max(sujo, 3);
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
    sujo = Math.max(sujo, 3);
    if (volta.q >= VOLTA.quadros) volta = null;
  }

  // depois que o visitante pega a câmera, a montagem segue sem arrancar a câmera dele
  let cameraDoVisitante = false;
  controls.addEventListener('start', () => {
    if (voo) { voo.resolve(); voo = null; }
    cancelaVolta();
    if (!aberto) dicaGirar.classList.add('usada');
    else { cameraDoVisitante = true; marcaComodo(null); }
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
    // mais rápido de longe, devagar dentro do ambiente
    const vel = THREE.MathUtils.clamp(camera.position.distanceTo(controls.target) * 0.8, 0.7, 3.5);
    _passo.normalize().multiplyScalar(vel * dt);
    camera.position.add(_passo);
    controls.target.add(_passo);
    sujo = Math.max(sujo, 3);
  }

  // rolar para dentro quando já está colado no alvo: em vez de travar, segue em frente
  canvas.addEventListener('wheel', (e) => {
    if (!aberto || e.deltaY >= 0) return;
    const d = camera.position.distanceTo(controls.target);
    if (d > controls.minDistance * 1.25) return;
    camera.getWorldDirection(_frente);
    _frente.multiplyScalar(Math.min(0.25, Math.abs(e.deltaY) * 0.0015 + 0.04));
    // só avança enquanto o alvo continua no ambiente e a câmera não desce até o piso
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
  // o raio ignora o que o corte apagou (a mesma conta do shader)
  const dentroDa = (c, p, m = 0) => p.x > c.x - m && p.x < c.z + m && p.z > c.y - m && p.z < c.w + m;
  function cortado(p, mat) {
    if (!uNSeg.value) return false;
    const d = mat?.defines || {};
    const parede = d.CORTE_PAREDE !== undefined;
    let h = 1e3, naParede = false;
    if (parede) {
      let hMiolo = -1e3, hFolga = -1e3;
      SEGS.forEach((s, i) => {
        if (!dentroDa(s.caixa, p, 0.04)) return;
        if (dentroDa(s.caixa, p, 0.001)) hMiolo = Math.max(hMiolo, uSegH.value[i].x);
        else hFolga = Math.max(hFolga, uSegH.value[i].x);
      });
      if (hMiolo > -1e3 || hFolga > -1e3) { naParede = true; h = hMiolo > -1e3 ? hMiolo : hFolga; }
    }
    if (!naParede) {
      const k = d.CORTE_TUDO !== undefined ? 'z' : parede ? 'x' : 'y';
      SEGS.forEach((s, i) => { if (dentroDa(s.faixa, p)) h = Math.min(h, uSegH.value[i][k]); });
    }
    return p.y > h;
  }
  // duplo clique (ou duplo toque) num ponto: de fora, a câmera chega mais perto mantendo o
  // ângulo de casa de bonecas; de dentro do ambiente, voa até a peça e gira em volta dela
  function aproxima(x, y) {
    if (!aberto) return;
    const r = canvas.getBoundingClientRect();
    _ndc.set(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1);
    _raio.setFromCamera(_ndc, camera);
    const hit = _raio.intersectObject(raiz, true)
      .find((h) => visivel(h.object) && !(h.object.material || {}).transparent && !cortado(h.point, h.object.material));
    if (!hit) return;
    controls.dispatchEvent({ type: 'start' });
    const alvo = hit.point.clone();
    const de = { pos: camera.position.clone(), alvo: controls.target.clone(), fov: camera.fov };
    const dir = camera.position.clone().sub(controls.target).normalize();
    let pos;
    if (!corteAtivo) {
      const dist = THREE.MathUtils.clamp(camera.position.distanceTo(alvo) * 0.45, 0.6, 2.2);
      pos = alvo.clone().addScaledVector(camera.position.clone().sub(alvo).normalize(), dist);
    } else {
      // o alvo desce para a altura de uma mesa: girar em volta dele mostra o cômodo inteiro
      alvo.y = Math.min(alvo.y, 0.9);
      // duplo toque numa parede de pé: o alvo passa para o cômodo de trás, e ela desce
      if (hit.object.material?.defines?.CORTE_PAREDE !== undefined) {
        _dirH.set(-dir.x, -dir.z).normalize();
        alvo.x += _dirH.x * 0.9;
        alvo.z += _dirH.y * 0.9;
      }
      const dist = THREE.MathUtils.clamp(camera.position.distanceTo(controls.target) * 0.62, 3.2, 9);
      pos = alvo.clone().addScaledVector(dir, dist);
    }
    const para = { pos, alvo, fov: camera.fov };
    if (reduzido) {
      camera.position.copy(pos); controls.target.copy(alvo);
      return;
    }
    voo = { de, para, t: 0, duracao: 1.1, resolve: () => {} };
  }
  let ultimoDuplo = 0;
  canvas.addEventListener('dblclick', (e) => {
    if (performance.now() - ultimoDuplo < 600) return;
    aproxima(e.clientX, e.clientY);
  });
  // duplo toque: o Safari do iPhone não manda dblclick com touch-action: none
  let toque = null;
  canvas.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'touch' || !e.isPrimary) return;
    const agora = performance.now();
    if (toque && agora - toque.t < 320 && Math.hypot(e.clientX - toque.x, e.clientY - toque.y) < 32) {
      toque = null;
      ultimoDuplo = agora;
      aproxima(e.clientX, e.clientY);
      return;
    }
    toque = { t: agora, x: e.clientX, y: e.clientY };
  });

  // ---------------------------------------------------------------- interface
  const botoes = [...cartao.querySelectorAll('[data-cat]')];
  let sequencia = 0;

  // legenda da fase (no celular as fases viram números): a última incluída
  const legenda = document.createElement('p');
  legenda.className = 'fase-atual';
  legenda.setAttribute('aria-hidden', 'true');
  q('.etapas-cabeca').append(legenda);
  let ultimaFase = 0;
  function marca() {
    botoes.forEach((b) => b.setAttribute('aria-pressed', String(estado.ativo[+b.dataset.cat])));
    const n = Object.values(estado.ativo).filter(Boolean).length;
    contagem.textContent = `${n} de 7`;
    if (!estado.ativo[ultimaFase]) ultimaFase = Math.max(0, ...[1, 2, 3, 4, 5, 6, 7].filter((c) => estado.ativo[c]));
    const b = botoes.find((x) => +x.dataset.cat === ultimaFase);
    legenda.innerHTML = b
      ? `<span class="num">${b.querySelector('.num').textContent}</span>${b.querySelector('.rotulo').textContent}`
      : 'Fases do projeto';
  }

  // cômodos: atalhos para as vistas de cada ambiente (de cima, com o corte de casa de bonecas)
  const comodos = document.createElement('div');
  comodos.className = 'comodos';
  comodos.setAttribute('role', 'group');
  comodos.setAttribute('aria-label', 'Ir para');
  for (const c of P.comodos || []) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = c.nome;
    b.setAttribute('aria-pressed', 'false');
    b.addEventListener('click', () => {
      escondeRender();
      if (estado.ativo[7]) { estado.ativo[7] = false; marca(); }
      vaiPara(c.pose, 1.6);
      cameraDoVisitante = true;
      marcaComodo(b);
    });
    comodos.append(b);
  }
  if ((P.comodos || []).length) palco.append(comodos);
  function marcaComodo(atual) {
    for (const b of comodos.children) b.setAttribute('aria-pressed', String(b === atual));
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
    ultimaFase = 7;
    cameraDoVisitante = false;
    marcaComodo(null);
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
    if (ligar) ultimaFase = cat;
    if (!ligar) estado.ativo[7] = false;
    marca();
    if (ligar && mover && !cameraDoVisitante) { marcaComodo(null); return vaiPara(POSES[cat]); }
    return Promise.resolve();
  }

  botoes.forEach((b) => b.addEventListener('click', () => {
    sequencia++;
    alterna(+b.dataset.cat);
  }));

  async function montaTudo(token) {
    for (let c = 1; c <= 6; c++) {
      if (token !== sequencia) return;
      alterna(c, true);
      await espera((DURACAO[c] + 0.9) * 1000 * (reduzido ? 0.1 : 1));
    }
    if (token !== sequencia) return;
    // quem está passeando pelos cômodos fica onde está: o 07 é um toque
    if (cameraDoVisitante) return;
    mostraResultado(token);
  }

  function desligaTudo() {
    escondeRender();
    for (let c = 1; c <= 7; c++) estado.ativo[c] = false;
    marca();
  }

  q('.montar').addEventListener('click', () => { cameraDoVisitante = false; montaTudo(++sequencia); });

  q('.limpar').addEventListener('click', () => {
    sequencia++;
    cameraDoVisitante = false;
    marcaComodo(null);
    desligaTudo();
    vaiPara(POSES[0]);
  });

  // ---------------------------------------------------------------- abrir e fechar o card
  // O card cresce no próprio lugar (sem outra página). Ao abrir, a maquete se desfaz e se
  // monta de novo, fase a fase; qualquer clique numa fase interrompe e deixa combinar.
  // Só um card fica aberto: abrir um fecha o outro.
  document.addEventListener('cartao-aberto', (e) => { if (e.detail !== cartao) fecha({ rolar: false }); });

  async function abre({ demonstracao = true } = {}) {
    if (aberto) return;
    aberto = true;
    cancelaVolta();
    document.dispatchEvent(new CustomEvent('cartao-aberto', { detail: cartao }));
    cartao.dataset.aberto = 'true';
    painel.inert = false;
    botaoAbrir.setAttribute('aria-expanded', 'true');
    textoAbrir.textContent = 'Fechar projeto';
    modoControles();
    document.body.classList.add('abrindo');
    cartao.scrollIntoView({ behavior: reduzido ? 'auto' : 'smooth', block: 'start' });
    setTimeout(() => document.body.classList.remove('abrindo'), 1300);
    cameraDoVisitante = false;
    marcaComodo(null);
    if (!demonstracao) return;
    const token = ++sequencia;
    desligaTudo();
    vaiPara(POSES[0], 1.8);
    await espera(reduzido ? 100 : 1900);
    if (token === sequencia && aberto) montaTudo(token);
  }

  function fecha({ rolar = true } = {}) {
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
    if (!rolar) return;
    if (painel.contains(document.activeElement) || document.activeElement === canvas) botaoAbrir.focus({ preventScroll: true });
    requestAnimationFrame(() => cartao.scrollIntoView({ behavior: reduzido ? 'auto' : 'smooth', block: 'nearest' }));
  }

  botaoAbrir.addEventListener('click', () => (aberto ? fecha() : abre()));
  q('.fechar').addEventListener('click', () => fecha());

  // ---------------------------------------------------------------- tamanho
  function redimensiona() {
    const w = palco.clientWidth;
    const h = palco.clientHeight;
    renderer.setSize(w, h, false);
    composer.setSize(w, h);
    camera.aspect = w / Math.max(1, h);
    camera.fov = fovPara(poseAtual);
    camera.updateProjectionMatrix();
    sujo = Math.max(sujo, 3);
  }
  new ResizeObserver(redimensiona).observe(palco);

  // fora da tela a maquete não é desenhada (o estado continua andando); com o card
  // fechado e nada mudando, também não: dois cards na tela não pesam o dobro
  let naTela = true;
  new IntersectionObserver(([en]) => { naTela = en.isIntersecting; if (naTela) sujo = Math.max(sujo, 3); }).observe(palco);
  let primeiroQuadro = true;
  let sujo = 3;
  let avisaPronta = null;
  const cenaPronta = new Promise((r) => { avisaPronta = r; });

  // contexto passado aos ganchos do projeto (src/projetos)
  const ctx = {
    THREE, scene, camera, renderer, material, registra, criaSombra, caixaMesh, criaFita, profCortina,
    pecas, fitas, estado, ease, cl, get noite() { return estado.noite; },
    // pede novos quadros (uma textura que terminou de carregar, por exemplo)
    redesenha() { sujo = Math.max(sujo, 3); },
  };

  // ---------------------------------------------------------------- espelhos
  // Cada espelho reflete a cena capturada do lugar dele (um cubemap, refeito quando a montagem
  // para de mudar), projetada na caixa do cômodo: o reflexo acompanha o ponto de vista. Antes
  // da primeira captura, reflete o ambiente neutro da cena.
  const espelhos = [];
  const capturas = { assin: '', desde: 0, feita: '' };
  const _r = new THREE.Raycaster();
  function preparaEspelhos() {
    const paredes = pecas.filter((p) => p.anim === 'parede').map((p) => p.pivo);
    if (!paredes.length) return;
    raiz.updateMatrixWorld(true);
    const alto = Math.max(...pecas.filter((p) => p.anim === 'parede').map((p) => p.caixa.max.y));
    const raio = (de, d, ate = 8) => {
      _r.set(de, d);
      _r.far = ate;
      const h = _r.intersectObjects(paredes, true)[0];
      return h ? h.distance : ate;
    };
    const X = new THREE.Vector3(1, 0, 0);
    const Z = new THREE.Vector3(0, 0, 1);
    for (const p of pecas) {
      const vidros = [];
      p.pivo.traverse((o) => { if (o.isMesh && o.material.userData.papel === 'espelho') vidros.push(o); });
      if (!vidros.length) continue;
      const caixa = new THREE.Box3();
      vidros.forEach((o) => caixa.expandByObject(o));
      const centro = caixa.getCenter(new THREE.Vector3());
      const tam = caixa.getSize(new THREE.Vector3());
      // espelho de parede: a normal é o eixo mais fino; o lado da frente é o que não bate logo na parede
      const eixo = (tam.x < tam.z ? X : Z).clone();
      const n = raio(centro, eixo) >= raio(centro, eixo.clone().negate()) ? eixo : eixo.negate();
      const pos = centro.clone().addScaledVector(n, 0.04);
      // caixa do cômodo, pelas paredes em volta: o menor de três raios (perto do piso, na altura
      // do espelho e acima das portas), senão o raio escapa por uma janela ou porta
      const parede = (d) => Math.min(...[0.35, pos.y, alto - 0.2].map((y) => raio(new THREE.Vector3(pos.x, y, pos.z), d, 6)));
      const min = new THREE.Vector3(pos.x - parede(X.clone().negate()), 0, pos.z - parede(Z.clone().negate()));
      const max = new THREE.Vector3(pos.x + parede(X), alto, pos.z + parede(Z));
      const rt = new THREE.WebGLCubeRenderTarget(celular ? 128 : 256, { type: THREE.HalfFloatType });
      const cubo = new THREE.CubeCamera(0.03, 30, rt);
      cubo.position.copy(pos);
      cubo.updateMatrixWorld(true);
      const mats = vidros.map((o) => o.material);
      for (const m of mats) {
        m.defines = { ...m.defines, ESPELHO: '' };
        Object.assign(m.userData.u, { uCaixaMin: { value: min }, uCaixaMax: { value: max }, uCuboPos: { value: pos } });
        m.needsUpdate = true;
      }
      espelhos.push({ peca: p, cubo, rt, mats, pronto: false });
    }
  }
  function capturaEspelhos() {
    // a captura vê o cômodo inteiro: sem corte, paredes e teto no lugar, sem os próprios espelhos
    const nSeg = uNSeg.value;
    uNSeg.value = 0;
    const salvo = pecas.map((p) => [p.pivo.visible, p.mats.map((m) => m.userData.u.uFade.value)]);
    for (const p of pecas) {
      if (p.anim === 'teto') p.pivo.visible = estado.prog[1] >= 1;
      else if (p.parede) p.pivo.visible = !!p.montada;
      for (const m of p.mats) m.userData.u.uFade.value = 1;
    }
    for (const e of espelhos) e.peca.pivo.visible = false;
    const auto = renderer.shadowMap.autoUpdate;
    renderer.shadowMap.autoUpdate = false;   // o mapa de sombra do último quadro serve
    for (const e of espelhos) {
      e.cubo.update(renderer, scene);
      if (!e.pronto) {
        e.pronto = true;
        for (const m of e.mats) { m.envMap = e.rt.texture; m.envMapIntensity = 1; m.needsUpdate = true; }
      }
    }
    renderer.shadowMap.autoUpdate = auto;
    pecas.forEach((p, i) => {
      p.pivo.visible = salvo[i][0];
      p.mats.forEach((m, j) => { m.userData.u.uFade.value = salvo[i][1][j]; });
    });
    uNSeg.value = nSeg;
    sujo = Math.max(sujo, 3);
  }

  // ---------------------------------------------------------------- quadro a quadro
  // luzes da etapa 05 (as do projeto, as fitas de LED, o preenchimento da noite)
  const noturnas = [];
  let noturnasAcesas = true;

  // qualidade adaptável: se os quadros seguidos ficam lentos (mediana acima de 30 ms), baixa um
  // degrau: resolução, depois a oclusão ambiente, depois resolução 1. Nunca volta a subir.
  const qualidade = { degrau: 0, amostras: [], ultimo: 0, espera: 0 };
  function medeQuadro(agora) {
    const dq = agora - qualidade.ultimo;
    qualidade.ultimo = agora;
    if (DEBUG || qualidade.degrau >= 3 || agora < qualidade.espera) return;
    if (dq > 150) { qualidade.amostras.length = 0; return; }   // não eram quadros seguidos
    qualidade.amostras.push(dq);
    if (qualidade.amostras.length < 40) return;
    const ord = qualidade.amostras.sort((a, b) => a - b);
    const mediana = ord[ord.length >> 1];
    qualidade.amostras = [];
    if (mediana < 30) return;
    qualidade.degrau++;
    qualidade.espera = agora + 1500;
    if (qualidade.degrau === 1) renderer.setPixelRatio(Math.max(1, renderer.getPixelRatio() * 0.8));
    if (qualidade.degrau === 2) ao.enabled = false;
    if (qualidade.degrau === 3) renderer.setPixelRatio(1);
    redimensiona();
  }

  const relogio = new THREE.Timer();
  const dirSol = new THREE.Vector3();
  const anterior = { prog: '', fade: '' };
  const _dirH = new THREE.Vector2();
  let corte = 0;            // 0 a 1: o corte entrando (só para a sombra do chão)
  let corteAtivo = false;   // câmera de fora ou acima da altura dos olhos
  let deCima = false;       // vista de cima: a planta inteira baixa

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
      const Pc = p.cat === 0 ? 1 : estado.prog[p.cat];
      aplica(p, p.anim === 'base' ? 1 : cl((Pc - p.atraso) / p.duracao));
      p.montada = p.pivo.visible;
      if (p.sombra) {
        // a sombra fantasma acompanha a montagem, mas não o dissolver da vista de fora
        p.sombra.visible = p.pivo.visible;
        p.sombra.position.copy(p.pivo.position);
        p.sombra.quaternion.copy(p.pivo.quaternion);
        p.sombra.scale.copy(p.pivo.scale);
      }
    }

    // corte: com a câmera de fora (ou acima da altura dos olhos), cada trecho de parede do lado
    // da câmera desce inteiro, ou fica de pé: nunca pela metade. A folga nas duas contas evita
    // que a parede pisque no limite; a descida leva CORTE.tempo, parede por parede.
    const cp = camera.position;
    const tg = controls.target;
    const naAlturaDosOlhos = P.paredes.dentro(cp) && cp.y < CORTE.olho + (corteAtivo ? -0.1 : 0.1);
    corteAtivo = !naAlturaDosOlhos && estado.prog[1] > 0;
    const alvoCorte = corteAtivo ? 1 : 0;
    corte += (alvoCorte - corte) * Math.min(1, dt * (reduzido ? 60 : 3.5));
    if (primeiroQuadro || Math.abs(alvoCorte - corte) < 0.003) corte = alvoCorte;
    _dirH.set(cp.x - tg.x, cp.z - tg.z);
    const horiz = _dirH.length();
    if (horiz > 1e-4) _dirH.divideScalar(horiz); else _dirH.set(0, -1);
    deCima = Math.atan2(cp.y - tg.y, horiz) > (deCima ? 1.13 : 1.22);   // 65° / 70°
    let algum = false;
    SEGS.forEach((sg, i) => {
      const v = sg.eixo === 'x' ? _dirH.x : _dirH.y;
      const d = (sg.c - (sg.eixo === 'x' ? tg.x : tg.z)) * (v < 0 ? -1 : 1);
      // de frente para a câmera (não de lado) e do lado dela, além do alvo
      sg.baixo = corteAtivo && (deCima || (Math.abs(v) > (sg.baixo ? 0.3 : 0.42) && d > (sg.baixo ? 0.1 : 0.25)));
      const alvo = sg.baixo ? 1 : 0;
      if (primeiroQuadro || reduzido) sg.t = alvo;
      else sg.t = alvo > sg.t ? Math.min(1, sg.t + dt / CORTE.tempo) : Math.max(0, sg.t - dt / CORTE.tempo);
      const e = ease.inOutCubic(sg.t);
      const L = THREE.MathUtils.lerp;
      if (sg.t > 0) { algum = true; uSegH.value[i].set(L(CORTE.topo, CORTE.parede, e), L(CORTE.topo, CORTE.altura, e), L(CORTE.topo, -0.2, e)); }
      else uSegH.value[i].set(1e3, 1e3, 1e3);
    });
    uNSeg.value = algum ? SEGS.length : 0;
    // a sombra das paredes inteiras no chão de fora virava uma parede fantasma com o corte: some
    // (dentro, a luz continua a de paredes inteiras, como no The Sims)
    chao.material.opacity = 0.12 * (1 - ease.inOutCubic(corte));
    chao.visible = chao.material.opacity > 0.002;

    const alvoTeto = !corteAtivo && P.paredes.dentro(cp) && estado.prog[1] >= 1 ? 1 : 0;
    estado.teto += (alvoTeto - estado.teto) * Math.min(1, dt * 6);
    if (primeiroQuadro || Math.abs(alvoTeto - estado.teto) < 0.02) estado.teto = alvoTeto;   // sem pontilhado residual
    for (const p of pecas) {
      let f = 1;
      if (p.anim === 'teto') f = estado.teto;
      if (f < 0.02) p.pivo.visible = false;
      for (const m of p.mats) m.userData.u.uFade.value = f;
    }

    // luz do dia o tempo todo, como nos renders do Lumion; a etapa 05 acende as luzes
    // do projeto e esquenta um pouco o sol
    const n = estado.noite;
    const L = THREE.MathUtils.lerp;
    ceu.intensity = L(DIA.ceu, NOITE.ceu, n);
    ceu.color.lerpColors(DIA.corCeu, NOITE.corCeu, n);
    ceu.groundColor.lerpColors(DIA.corChao, NOITE.corChao, n);
    scene.environmentIntensity = L(DIA.ambiente, NOITE.ambiente, n);
    sol.intensity = L(DIA.sol, NOITE.sol, n);
    sol.color.lerpColors(SOL.corDia, NOITE.corSol, n);
    sol.position.copy(SOL.alvo).addScaledVector(dirSol.lerpVectors(SOL.dia, SOL.tarde, n).normalize(), 8);
    for (const l of luzesJanela) {
      l.intensity = L(DIA.janela, NOITE.janela, n);
      l.color.lerpColors(DIA.corJanela, NOITE.corJanela, n);
    }
    rebate.intensity = L(DIA.rebate, NOITE.rebate, n);
    luzFrente.intensity = NOITE.frente * n;
    luzFrente.color.copy(NOITE.corFrente);
    uLuzCortina.value = L(DIA.cortina ?? 0.6, NOITE.cortina ?? 0.2, n);
    luzAmbienteNoite.intensity = NOITE.geral * n;
    luzAmbienteNoite.color.copy(NOITE.corGeral);
    for (const fi of fitas) {
      const on = cl((estado.prog[5] - fi.peca.atraso) / fi.peca.duracao);
      fi.luz.intensity = NOITE.led * n * on;
    }
    for (const p of pecas) {
      for (const m of p.mats) if (m.userData.papel === 'led') m.emissiveIntensity = NOITE.ledBrilho * n;
    }
    if (P.luzes) P.luzes(ctx, n);
    // as luzes da noite saem do shader enquanto é dia: todas juntas, para haver só duas
    // versões de cada shader (as duas compiladas no carregamento)
    const acesas = n > 0.001;
    if (acesas !== noturnasAcesas) { noturnasAcesas = acesas; for (const l of noturnas) l.visible = acesas; }

    // voo da câmera
    if (voo) {
      voo.t = Math.min(1, voo.t + dt / voo.duracao);
      const e = ease.inOutCubic(voo.t);
      camera.position.lerpVectors(voo.de.pos, voo.para.pos, e);
      controls.target.lerpVectors(voo.de.alvo, voo.para.alvo, e);
      camera.fov = THREE.MathUtils.lerp(voo.de.fov, voo.para.fov, e);
      camera.updateProjectionMatrix();
      sujo = Math.max(sujo, 3);
      if (voo.t >= 1) { const r = voo.resolve; voo = null; r(); }
    }
    // plano de corte perto da câmera: o render pode ter a câmera atrás de uma parede, com o
    // "Near Clip Plane" do Lumion. Vale só perto dessa pose; ao sair dela, volta a 5 cm.
    const perto = poseAtual.perto ? THREE.MathUtils.lerp(poseAtual.perto, 0.05,
      THREE.MathUtils.smoothstep(camera.position.distanceTo(_posPerto.fromArray(poseAtual.pos)), 0.25, 1.2)) : 0.05;
    if (Math.abs(camera.near - perto) > 1e-4) { camera.near = perto; camera.updateProjectionMatrix(); sujo = Math.max(sujo, 3); }
    if (FUNDO.r !== fundoAlvo.r || FUNDO.g !== fundoAlvo.g || FUNDO.b !== fundoAlvo.b) {
      FUNDO.lerp(fundoAlvo, reduzido ? 1 : Math.min(1, dt * 5));
      if (Math.abs(FUNDO.r - fundoAlvo.r) + Math.abs(FUNDO.g - fundoAlvo.g) + Math.abs(FUNDO.b - fundoAlvo.b) < 1e-4) FUNDO.copy(fundoAlvo);
      sujo = Math.max(sujo, 3);
    }
    passoVolta(dt);
    anda(dt);
    controls.target.clamp(LIM_ALVO.min, LIM_ALVO.max);
    if (controls.update()) sujo = Math.max(sujo, 3);
    camera.position.clamp(LIM_CAM.min, LIM_CAM.max);
    progressoDosBotoes();
    // algo mudou na montagem ou no dissolver das paredes?
    const sp = Object.values(estado.prog).map((v) => v.toFixed(4)).join();
    const sf = SEGS.map((sg) => sg.t.toFixed(3)).join() + estado.teto.toFixed(3) + corte.toFixed(3);
    if (sp !== anterior.prog || sf !== anterior.fade) { anterior.prog = sp; anterior.fade = sf; sujo = Math.max(sujo, 3); }
    // espelhos: a cena é capturada de novo quando a montagem para de mudar (com o card aberto)
    if (espelhos.length && aberto && naTela) {
      const assin = sp;
      const agora = performance.now();
      if (assin !== capturas.assin) { capturas.assin = assin; capturas.desde = agora; }
      else if (estado.prog[6] >= 1 && assin !== capturas.feita && agora - capturas.desde > 350 && !voo) {
        capturas.feita = assin;
        capturaEspelhos();
      }
    }
    // só desenha quando algo mudou (também com o card aberto): parado, a maquete não gasta nada
    if (naTela && (sujo > 0 || primeiroQuadro)) {
      composer.render(dt);
      medeQuadro(performance.now());
      sujo = Math.max(0, sujo - 1);
      if (primeiroQuadro) { primeiroQuadro = false; avisaPronta(); }
    }
    requestAnimationFrame(quadro);
  }

  // ---------------------------------------------------------------- carregamento
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);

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

  async function montaCena(gltf) {
    const nos = [...gltf.scene.children];
    for (const obj of nos) {
      const ex = obj.userData || {};
      // o material do glTF traz o papel no nome; o shader é criado aqui
      obj.traverse((o) => { if (o.isMesh) o.material = material(o.material.name || 'branco', !!ex.suave); });
      if (P.preparaPeca) P.preparaPeca(obj, ex, ctx);
      registra(obj, { cat: ex.cat ?? 0, anim: ex.anim || 'surge', parede: ex.parede, eixo: ex.eixo, desliza: ex.desliza, nome: obj.name });
    }
    if (P.extras) P.extras(ctx);
    P.organiza(ctx);
    // ripado: revelado ripa a ripa
    for (const p of pecas.filter((x) => x.anim === 'ripado')) {
      const eixoX = p.extras.eixo === 'x';
      const ripa = P.ripa ?? 0.026;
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
    // teto, caixilho da janela e cortina também seguram o sol quando dissolvidos
    if (P.sombras) P.sombras(ctx);
    if (P.depoisDeMontar) P.depoisDeMontar(ctx);
    // a capa já começa com a maquete pronta (fases 01 a 06; o render fica para o card aberto)
    for (let c = 1; c <= 6; c++) { estado.ativo[c] = true; estado.prog[c] = 1; }
    for (const p of pecas) aplica(p, 1);
    preparaEspelhos();
    marca();
    redimensiona();
    vaiPara(POSES.capa, 0);
    modoControles();
    // compila os shaders antes do primeiro quadro (sem travar a lâmpada da abertura), nas duas
    // versões: com as luzes da noite e sem elas
    const doDia = new Set([ceu, sol, rebate, ...luzesJanela]);
    scene.traverse((o) => { if (o.isLight && !doDia.has(o)) noturnas.push(o); });
    try {
      await renderer.compileAsync(scene, camera);
      for (const l of noturnas) l.visible = false;
      await renderer.compileAsync(scene, camera);
      for (const l of noturnas) l.visible = true;
    } catch (e) { /* segue: compila no primeiro quadro */ }
    barra.classList.add('pronto');
    requestAnimationFrame(quadro);
    if (DEBUG) expoe();
    if (params.get('aberto') === P.id || (params.has('aberto') && !params.get('aberto') && P.principal)) abre({ demonstracao: !DEBUG });
  }

  const progresso = (ev) => {
    if (ev.total) barra.firstElementChild.style.width = `${(ev.loaded / ev.total) * 100}%`;
  };

  const embutido = window[P.glbGlobal];
  const modelo = embutido
    // prévia hospedada onde .glb não é servido: o modelo vem embutido em base64 (ver ferramentas/previa.mjs)
    ? loader.parseAsync(Uint8Array.from(atob(embutido), (c) => c.charCodeAt(0)).buffer, '')
    : loader.loadAsync(new URL(P.modelo, document.baseURI).href, progresso);

  const modeloEmMetros = modelo.then((gltf) => {
    emMetros(gltf.scene);
    if (aoCarregar) { try { aoCarregar(gltf); } catch (e) { console.warn(e); } }
    return gltf;
  });
  Promise.all([modeloEmMetros, mapasProntos]).then(([gltf]) => montaCena(gltf)).catch((e) => console.error(e));

  // ---------------------------------------------------------------- ferramentas de calibração (?debug)
  function expoe() {
    const api = {
      THREE, camera, controls, estado, pecas, POSES, scene, SEGS, sol, sombras, luzesJanela, luzJanela: luzesJanela[0], ceu, ao, bloom,
      NOITE, DIA, fitas, luzAmbienteNoite, luzFrente, rebate, tons, ToneMappingMode, ctx,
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
      comodo(i) { vaiPara(P.comodos[i].pose, 0); },
      render(op) { renderFinal.style.transition = 'none'; renderFinal.style.opacity = String(op); },
    };
    window['__' + P.id] = api;
  }

  return { cenaPronta, modelo: modeloEmMetros, abre, fecha, get aberto() { return aberto; } };
}
