// Experiência 3D de um projeto, na página do projeto (solar.html, 505.html).
// O visitante liga as fases do projeto, que vão se montando:
// 01 layout, 02 marcenaria, 03 cores, 04 mobiliário, 05 iluminação,
// 06 decoração e 07 resultado (a câmera para no ângulo do render final
// e a imagem do Lumion surge por cima). Ao abrir a página, a maquete se monta sozinha.
// O que é de cada projeto (cores, luz, poses, paredes, ordem da montagem) fica em
// src/projetos/<projeto>.js; aqui está o que é comum a todos.

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { LTC } from './ltc.js';
import {
  EffectComposer, RenderPass, EffectPass, BloomEffect, ToneMappingEffect, ToneMappingMode, SMAAEffect,
} from 'postprocessing';
import { N8AOPostPass } from 'n8ao';
import { carregaModelo } from './modelo.js';
import { DURACAO as DURACOES, PAUSA, COMECO, VOO, VOO_RESULTADO, roteiro, noInstante } from './roteiro.js';
import { fasesDoCartao } from './fases.js';

const params = new URLSearchParams(location.search);
const reduzido = matchMedia('(prefers-reduced-motion: reduce)').matches;
const DEBUG = params.has('debug');
// ?debug&grava: a gravação do vídeo da abertura (src/grava.js) anda quadro a quadro
const GRAVA = DEBUG && params.has('grava');
const BRANCO = new THREE.Color('#f2efea');
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const cl = (v) => Math.min(1, Math.max(0, v));
const f4 = (v) => Number(v).toFixed(4);
// só o que as ferramentas de calibração (?debug) usam do three: o namespace inteiro num objeto
// impediria o build de descartar o resto
const FERRAMENTAS_THREE = {
  Vector2: THREE.Vector2, Vector3: THREE.Vector3, Vector4: THREE.Vector4, Color: THREE.Color, MathUtils: THREE.MathUtils,
  Raycaster: THREE.Raycaster, Box3: THREE.Box3, Spherical: THREE.Spherical, Group: THREE.Group, Mesh: THREE.Mesh,
  BoxGeometry: THREE.BoxGeometry, PointLight: THREE.PointLight, RectAreaLight: THREE.RectAreaLight,
  DirectionalLight: THREE.DirectionalLight, ShadowMaterial: THREE.ShadowMaterial,
};

// Tabelas da luz de área (RectAreaLight), no lugar do RectAreaLightUniformsLib.init() do three:
// as mesmas tabelas, mas em meia precisão e base64 (src/ltc.js, 87 KB em vez de 247 KB)
function iniciaLuzDeArea() {
  const meia = new Uint16Array(Uint8Array.from(atob(LTC), (c) => c.charCodeAt(0)).buffer);
  const n = 64 * 64 * 4;
  const textura = (dados, tipo) => {
    const t = new THREE.DataTexture(dados, 64, 64, THREE.RGBAFormat, tipo, THREE.UVMapping,
      THREE.ClampToEdgeWrapping, THREE.ClampToEdgeWrapping, THREE.LinearFilter, THREE.NearestFilter, 1);
    t.needsUpdate = true;
    return t;
  };
  const emFloat = (h) => Float32Array.from(h, (v) => THREE.DataUtils.fromHalfFloat(v));
  const [h1, h2] = [meia.subarray(0, n), meia.subarray(n, 2 * n)];
  THREE.UniformsLib.LTC_HALF_1 = textura(h1, THREE.HalfFloatType);
  THREE.UniformsLib.LTC_HALF_2 = textura(h2, THREE.HalfFloatType);
  THREE.UniformsLib.LTC_FLOAT_1 = textura(emFloat(h1), THREE.FloatType);
  THREE.UniformsLib.LTC_FLOAT_2 = textura(emFloat(h2), THREE.FloatType);
}

export const ease = {
  outCubic: (t) => 1 - (1 - t) ** 3,
  inOutCubic: (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2),
  outBack: (t) => { const c1 = 1.4, c3 = c1 + 1; return 1 + c3 * (t - 1) ** 3 + c1 * (t - 1) ** 2; },
  outQuint: (t) => 1 - (1 - t) ** 5,
};

let uniLib = false;

// cartao: o elemento com as fases e o palco; P: o projeto (src/projetos); mapas: as texturas
// procedurais já carregadas { nome: { d, n } }. Quando o modelo fica pronto, a maquete se
// monta sozinha, fase a fase, até o render. Com emEspera, quem mostra essa montagem é o vídeo da
// abertura (abertura.js): a maquete se prepara escondida, sem mexer nos botões nem desenhar, e
// só entra em cena com assume().
export function criaExperiencia(cartao, P, { mapas = {}, mapasProntos = Promise.resolve(), emEspera = false } = {}) {
  let noComando = !emEspera;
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
  // y: marcenaria de piso a teto). uNSeg = 0 desliga o corte (e o laço no shader). As peças que
  // somem inteiras ou ficam inteiras não passam por aqui (SEM_CORTE): ver modoDeCorte.
  const N_SEG = 16;
  const uSegCaixa = { value: Array.from({ length: N_SEG }, () => new THREE.Vector4()) };
  const uSegFaixa = { value: Array.from({ length: N_SEG }, () => new THREE.Vector4()) };
  const uSegH = { value: Array.from({ length: N_SEG }, () => new THREE.Vector3(1e3, 1e3, 1e3)) };
  const uNSeg = { value: 0 };
  // cômodos (P.ambientes): caixas para a peça que passa por vários (o piso), dividida em uma
  // cópia por cômodo; cada cópia só desenha a parte mais perto do próprio cômodo
  const N_AMB = 8;
  const uAmbMin = { value: Array.from({ length: N_AMB }, () => new THREE.Vector3()) };
  const uAmbMax = { value: Array.from({ length: N_AMB }, () => new THREE.Vector3()) };
  const uNAmb = { value: 0 };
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
      // brilho aveludado de tecido nas bordas (ac.sheen: menos num tecido escuro e fosco)
      mat.sheen = ac.sheen ?? 1;
      mat.sheenRoughness = 0.7;
      mat.sheenColor = new THREE.Color(corDoPapel(papel)).lerp(new THREE.Color('#ffffff'), 0.35).multiplyScalar(0.45);
    }
    // reflexo e luz rebatida: o ambiente neutro até a captura do cômodo (ver "ambientes");
    // envMap próprio porque com scene.environment o three ignora envMapIntensity. O vidro
    // leitoso aceso por dentro pede menos (o reflexo manchava o globo): ac.envMapIntensity
    mat.envMap = scene.environment;
    mat.userData.amb = ac.envMapIntensity ?? 1;
    mat.envMapIntensity = mat.userData.amb * scene.environmentIntensity;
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
      uAmbMin, uAmbMax, uNAmb, uMeuAmb: { value: 0 },
      uModo: { value: 0 },
      uRevela: { value: 1 },
      uEixo: { value: new THREE.Vector3(1, 0, 0) },
      uFaixa: { value: new THREE.Vector2(0, 1) },
      uEixo2: { value: new THREE.Vector3(0, 1, 0) },
      uFaixa2: { value: new THREE.Vector2(0, 1) },
      uPasso: { value: 0.02 },
      // projeção do reflexo na caixa do cômodo (uCaixa = 1 depois da captura)
      uCaixa: { value: 0 }, uCaixaMin: { value: new THREE.Vector3() }, uCaixaMax: { value: new THREE.Vector3() }, uCuboPos: { value: new THREE.Vector3() },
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
        // reflexo do cômodo capturado (e dos espelhos): o cubemap é projetado na caixa do
        // cômodo, e o reflexo acompanha o ponto de vista (parallax correto)
        .replace('#include <envmap_physical_pars_fragment>', THREE.ShaderChunk.envmap_physical_pars_fragment
          .replace('reflectVec = transformDirectionByInverseViewMatrix( reflectVec, viewMatrix );', `reflectVec = transformDirectionByInverseViewMatrix( reflectVec, viewMatrix );
      if (uCaixa > 0.5) {
        vec3 rMax = (uCaixaMax - vMundo) / reflectVec;
        vec3 rMin = (uCaixaMin - vMundo) / reflectVec;
        vec3 rLim = max(rMax, rMin);
        float fa = max(0.0, min(min(rLim.x, rLim.y), rLim.z));
        reflectVec = normalize(vMundo + reflectVec * fa - uCuboPos);
      }`))
        .replace('#include <dithering_fragment>', `#include <dithering_fragment>
  if (any(isnan(gl_FragColor))) gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0);
${GRAVA ? '  gl_FragColor.a *= uFade;   // no vídeo, transparência de verdade em vez do pontilhado' : ''}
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
uniform float uCaixa; uniform vec3 uCaixaMin; uniform vec3 uCaixaMax; uniform vec3 uCuboPos;
#ifdef DIVIDE
uniform vec3 uAmbMin[${N_AMB}]; uniform vec3 uAmbMax[${N_AMB}]; uniform int uNAmb; uniform int uMeuAmb;
#endif
float bayer4(vec2 p) {
  ivec2 q = ivec2(mod(p, 4.0));
  int i = q.x + q.y * 4;
  float m[16] = float[16](0.,8.,2.,10.,12.,4.,14.,6.,3.,11.,1.,9.,15.,7.,13.,5.);
  return (m[i] + 0.5) / 16.0;
}`)
        .replace('vec4 diffuseColor = vec4( diffuse, opacity );', `
${GRAVA ? '' : '  if (uFade < 0.999 && bayer4(gl_FragCoord.xy) > uFade) discard;'}
#ifdef DIVIDE
  {
    // fica só a parte cujo cômodo mais próximo é o desta cópia (no empate, o de menor índice)
    float melhor = 1e9;
    int qual = 0;
    for (int i = 0; i < ${N_AMB}; i++) {
      if (i >= uNAmb) break;
      vec2 d = max(max(uAmbMin[i].xz - vMundo.xz, vMundo.xz - uAmbMax[i].xz), 0.0);
      float dd = dot(d, d);
      if (dd < melhor - 1e-7) { melhor = dd; qual = i; }
    }
    if (qual != uMeuAmb) discard;
  }
#endif
#ifndef SEM_CORTE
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
#if defined(CORTE_PAREDE)
          hCorte = min(hCorte, uSegH[i].x);
#else
          hCorte = min(hCorte, uSegH[i].y);
#endif
        }
      }
    }
    if (vMundo.y > hCorte) discard;
  }
#endif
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
  // detalhe canal a canal: nas madeiras a textura é colorida (o veio escuro puxa para o vermelho)
  vec3 dRGB = texture2D(tDet, uvX).rgb * bw.x + texture2D(tDet, uvY).rgb * bw.y + texture2D(tDet, uvZ).rgb * bw.z;
  gDet = dot(dRGB, vec3(0.3333));
  corProjeto *= max(vec3(0.0), 1.0 + (dRGB - 0.5) * uContraste);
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

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, stencil: false, powerPreference: 'high-performance' });
  // até 1,5× também no computador: numa tela retina, 2× era quase o dobro de pixels para
  // o mesmo desenho, e travava em placas de vídeo integradas
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  // conferir cada shader trava o navegador esperando a compilação: só na calibração
  renderer.debug.checkShaderErrors = DEBUG;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  // o sol não se mexe com a câmera: a sombra só é refeita quando a montagem, o corte ou o
  // sol mudam (antes era refeita a cada desenho da cena, duas a três vezes por quadro)
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  if (!uniLib) { iniciaLuzDeArea(); uniLib = true; }

  const scene = new THREE.Scene();
  // fundo da maquete = cor da página depois do mapeamento de tons (#ebe6e1 no claro, #1b1918 no escuro)
  const FUNDOS = { claro: new THREE.Color('#f4efea'), escuro: new THREE.Color().setRGB(0.0400, 0.0388, 0.0382) };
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
  // transparencyAware desenhava a cena mais duas vezes por quadro (vidros e voil); em meia
  // resolução, com a reconstrução pela profundidade, a sombra de contato fica igual
  Object.assign(ao.configuration, {
    aoRadius: 0.45, distanceFalloff: 0.4, intensity: 2.0, gammaCorrection: false, color: new THREE.Color('#2a2018'),
    transparencyAware: false, halfRes: true,
  });
  ao.setQualityMode('Medium');
  const celular = matchMedia('(max-width: 760px)').matches;
  if (celular) sol.shadow.mapSize.set(1024, 1024);
  composer.addPass(ao);
  const bloom = new BloomEffect({ luminanceThreshold: 1.5, luminanceSmoothing: 0.25, intensity: 0.9, mipmapBlur: true, radius: 0.75 });
  // o "screen" da biblioteca (x + y - min(x * y, 1)) corta cada canal num ponto diferente quando a
  // luz passa do branco: o sol no lençol saía com manchas rosadas. Acima do branco, o brilho não soma
  bloom.blendMode.getShaderCode = () => `vec4 blend(const in vec4 x, const in vec4 y, const in float opacity) {
    return mix(x, vec4(x.rgb + y.rgb * (1.0 - min(x.rgb, 1.0)), max(x.a, y.a)), opacity);
  }`;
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

  canvas.tabIndex = 0;

  // ---------------------------------------------------------------- peças
  // corte de casa de bonecas: com a câmera de fora (ou acima da altura dos olhos), cada trecho
  // de parede do lado da câmera desce inteiro até um rodapé de CORTE.parede, junto com portas,
  // janelas e ripados (CORTE.baixas). Na faixa de CORTE.faixa de cada lado dele, nada é
  // cortado pela metade: o que está preso na parede acima de CORTE.pendurada (quadros,
  // espelhos, armários aéreos, prateleiras) some inteiro junto com ela; móveis, objetos e
  // plantas apoiados no piso ficam inteiros; só a marcenaria de piso a teto baixa até
  // CORTE.altura, em corte. O que está no forro (acima de CORTE.forro) aparece com o teto.
  const CORTE = {
    altura: 1.05, parede: 0.3, topo: 2.7, faixa: 0.7, olho: 1.75, tempo: 0.5, pendurada: 1.0, forro: 1.9,
    inteiras: ['cortina'], ficam: [], baixas: ['parede', 'batente', 'janela', 'ripado'], ...P.corte,
  };
  // parede: desce até o rodapé; baixa: marcenaria cortada em CORTE.altura; inteira: some com a
  // parede mais próxima; fica: nunca é cortada; teto: aparece e some com o teto
  function modoDeCorte(extras, caixa) {
    if (CORTE.baixas.includes(extras.anim)) return 'parede';
    if (extras.anim === 'teto') return 'teto';
    if (CORTE.inteiras.includes(extras.nome)) return 'inteira';
    if (CORTE.ficam.includes(extras.nome) || extras.anim === 'pendura') return 'fica';
    if (caixa.min.y > CORTE.forro) return 'teto';
    if (caixa.min.y > CORTE.pendurada) return 'inteira';
    if (extras.cat >= 4) return 'fica';
    return 'baixa';
  }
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

  const TAM_CUBO = 256;   // o mesmo do ambiente neutro: o shader não precisa recompilar
  const ambientes = (P.ambientes || []).map((a) => ({
    nome: a.nome,
    caixa: new THREE.Box3(new THREE.Vector3(...a.min), new THREE.Vector3(...a.max)),
    u: {
      uCaixa: { value: 0 }, uCaixaMin: { value: new THREE.Vector3(...a.min) },
      uCaixaMax: { value: new THREE.Vector3(...a.max) }, uCuboPos: { value: new THREE.Vector3(...a.pos) },
    },
    mats: [],
  }));
  uNAmb.value = Math.min(N_AMB, ambientes.length);
  ambientes.slice(0, N_AMB).forEach((a, i) => { uAmbMin.value[i].copy(a.caixa.min); uAmbMax.value[i].copy(a.caixa.max); });
  // a peça fica no cômodo que contém o centro dela (ou no mais próximo)
  function ambienteDe(centro) {
    let melhor = null, dist = Infinity;
    for (const a of ambientes) {
      const d = a.caixa.distanceToPoint(centro);
      if (d < dist) { dist = d; melhor = a; }
    }
    return melhor;
  }

  function registra(obj, extras) {
    const caixa = new THREE.Box3().setFromObject(obj);
    const centro = caixa.getCenter(new THREE.Vector3());
    const modo = modoDeCorte(extras, caixa);
    // a peça que some inteira acompanha o trecho de parede mais próximo, se está na faixa dele
    let seg = -1;
    if (modo === 'inteira') {
      let melhor = Infinity;
      SEGS.forEach((sg, i) => {
        const f = sg.faixa;
        if (centro.x < f.x || centro.x > f.z || centro.z < f.y || centro.z > f.w) return;
        const d = Math.abs((sg.eixo === 'x' ? centro.x : centro.z) - sg.c);
        if (d < melhor) { melhor = d; seg = i; }
      });
    }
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
      if (modo === 'parede') o.material.defines = { ...o.material.defines, CORTE_PAREDE: '' };
      else if (modo !== 'baixa') o.material.defines = { ...o.material.defines, SEM_CORTE: '' };
    });
    // o reflexo e a luz rebatida vêm do cômodo da peça (uniforms compartilhados pelo cômodo);
    // a cópia de uma peça dividida, do cômodo dela
    const ambiente = ambienteDe(centro);
    obj.traverse((o) => {
      if (!o.isMesh) return;
      const i = o.userData.ambIdx;
      const a = i !== undefined ? ambientes[i] : ambiente;
      if (i !== undefined) {
        o.material.defines = { ...o.material.defines, DIVIDE: '' };
        o.material.userData.u.uMeuAmb.value = i;
      }
      if (a && !a.mats.includes(o.material)) { Object.assign(o.material.userData.u, a.u); a.mats.push(o.material); }
    });
    const p = {
      nome: extras.nome || obj.name, cat: extras.cat, anim: extras.anim, parede: extras.parede || null, modo, seg,
      ambiente,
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

  // fresta entre portas e gavetas: no modelo o vão de 2 a 5 mm é aberto, e por ele aparecia a
  // parede clara de trás, em risquinhos brancos. Uma chapa escura no meio da espessura das folhas
  // fecha o fundo; ela anda junto com a peça
  function fechaFresta(obj, caixa) {
    const m = caixaMesh(...caixa, 'preto');
    obj.updateWorldMatrix(true, false);
    m.applyMatrix4(obj.matrixWorld.clone().invert());
    obj.add(m);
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
  const DURACAO = DURACOES[P.id];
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
  function vaiPara(pose, duracao = VOO) {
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

  // depois que o visitante pega a câmera, a montagem segue sem arrancar a câmera dele
  let cameraDoVisitante = false;
  controls.addEventListener('start', () => {
    if (voo) { voo.resolve(); voo = null; }
    cameraDoVisitante = true;
    marcaComodo(null);
    escondeRender();
  });

  // andar com o teclado: W A S D ou setas; Q e E descem e sobem
  const teclas = new Set();
  const TECLAS = {
    KeyW: [0, 0, 1], ArrowUp: [0, 0, 1], KeyS: [0, 0, -1], ArrowDown: [0, 0, -1],
    KeyD: [1, 0, 0], ArrowRight: [1, 0, 0], KeyA: [-1, 0, 0], ArrowLeft: [-1, 0, 0],
    KeyE: [0, 1, 0], PageUp: [0, 1, 0], KeyQ: [0, -1, 0], PageDown: [0, -1, 0],
  };
  // só com o cursor (ou o foco) na maquete: no resto da página as setas rolam
  let sobrePalco = false;
  palco.addEventListener('pointerenter', () => { sobrePalco = true; });
  palco.addEventListener('pointerleave', () => { sobrePalco = false; });
  addEventListener('keydown', (e) => {
    if (!noComando || !TECLAS[e.code] || e.altKey || e.ctrlKey || e.metaKey) return;
    if (!(sobrePalco || document.activeElement === canvas)) return;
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
    if (e.deltaY >= 0) return;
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
    if (d.SEM_CORTE !== undefined) return false;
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
      const k = parede ? 'x' : 'y';
      SEGS.forEach((s, i) => { if (dentroDa(s.faixa, p)) h = Math.min(h, uSegH.value[i][k]); });
    }
    return p.y > h;
  }
  // duplo clique (ou duplo toque) num ponto: de fora, a câmera chega mais perto mantendo o
  // ângulo de casa de bonecas; de dentro do ambiente, voa até a peça e gira em volta dela
  function aproxima(x, y) {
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
  const fases = fasesDoCartao(cartao);
  const { botoes } = fases;
  let sequencia = 0;
  let ultimaFase = 0;
  function marca() {
    if (!noComando) return;
    if (!estado.ativo[ultimaFase]) ultimaFase = Math.max(0, ...[1, 2, 3, 4, 5, 6, 7].filter((c) => estado.ativo[c]));
    fases.marca(estado.ativo, ultimaFase);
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

  function progressoDosBotoes() {
    if (noComando) fases.progresso({ ...estado.prog, 7: renderFinal.classList.contains('visivel') ? 1 : 0 });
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
    await vaiPara(POSES[7], VOO_RESULTADO);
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

  async function montaTudo(token, de = 1) {
    for (let c = de; c <= 6; c++) {
      if (token !== sequencia) return;
      alterna(c, true);
      await espera((DURACAO[c] + PAUSA) * 1000 * (reduzido ? 0.1 : 1));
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

  // ---------------------------------------------------------------- início
  // a maquete começa vazia e se monta, fase a fase, até o render (qualquer clique numa fase
  // interrompe e deixa combinar); sem demonstração, fica montada (fases 01 a 06)
  async function inicia({ demonstracao = true } = {}) {
    cameraDoVisitante = false;
    marcaComodo(null);
    const token = ++sequencia;
    if (!demonstracao) {
      for (let c = 1; c <= 6; c++) estado.ativo[c] = true;
      marca();
      return;
    }
    desligaTudo();
    for (let c = 1; c <= 7; c++) estado.prog[c] = 0;
    vaiPara(POSES[0], 0);
    await espera(reduzido ? 100 : COMECO * 1000);
    if (token === sequencia) montaTudo(token);
  }

  // assume o lugar do vídeo da abertura, no instante t dele (em segundos): mesmas peças, mesma
  // câmera, e a montagem segue daí. Sem t: tudo montado, no ângulo do render (o fim do vídeo).
  // Com livre, a câmera fica parada onde está, na mão do visitante. Devolve uma promessa que se
  // cumpre no primeiro quadro desenhado: só então o vídeo pode sair da frente.
  function assume({ t = null, livre = false } = {}) {
    noComando = true;
    const token = ++sequencia;
    cameraDoVisitante = livre;
    const { prog, fase } = t === null ? { prog: { 1: 1, 2: 1, 3: 1, 4: 1, 5: 1, 6: 1 }, fase: 7 } : noInstante(P.id, t);
    const { inicio } = roteiro(P.id);
    for (let c = 1; c <= 6; c++) { estado.prog[c] = prog[c]; estado.ativo[c] = c <= fase; }
    estado.ativo[7] = fase === 7 && !livre;
    ultimaFase = livre ? Math.min(fase, 6) : fase;
    vaiPara(POSES[fase], 0);
    if (t !== null && fase) {
      const duracao = fase === 7 ? VOO_RESULTADO : VOO;
      const andado = (t - inicio[fase]) / duracao;
      if (andado < 1) {
        vaiPara(POSES[fase - 1], 0);
        vaiPara(POSES[fase], duracao);
        voo.t = andado;
        if (livre) {
          const e = ease.inOutCubic(andado);
          camera.position.lerpVectors(voo.de.pos, voo.para.pos, e);
          controls.target.lerpVectors(voo.de.alvo, voo.para.alvo, e);
          camera.fov = THREE.MathUtils.lerp(voo.de.fov, voo.para.fov, e);
          camera.updateProjectionMatrix();
          voo = null;
        }
      }
    }
    marcaComodo(null);
    marca();
    primeiroQuadro = true;   // paredes e teto já na posição, sem transição
    sujo = Math.max(sujo, 3);
    const desenhada = new Promise((r) => { avisaPronta = r; });
    qualidade.amostras = [];
    qualidade.espera = performance.now() + 1500;
    if (!rodando) { rodando = true; relogio.update(); requestAnimationFrame(quadro); }
    if (t !== null) {
      (async () => {
        if (fase < 7) await espera((inicio[fase + 1] - t) * 1000);
        if (token === sequencia) montaTudo(token, fase + 1);
      })();
    }
    return desenhada;
  }
  // volta para trás do vídeo (ele vai tocar de novo)
  function recolhe() {
    sequencia++;
    noComando = false;
    voo = null;
  }

  // vai para um dos cômodos (P.comodos), pelo nome: a galeria de renders usa
  function comodo(nome) {
    const i = (P.comodos || []).findIndex((c) => c.nome === nome);
    if (i >= 0) comodos.children[i].click();
  }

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

  // fora da tela a maquete não é desenhada (o estado continua andando); parada, também não
  let naTela = true;
  new IntersectionObserver(([en]) => { naTela = en.isIntersecting; if (naTela) sujo = Math.max(sujo, 3); }).observe(palco);
  let primeiroQuadro = true;
  let sujo = 3;
  let rodando = false;
  let avisaPronta = () => {};   // chamada no primeiro quadro desenhado depois de assume()

  // contexto passado aos ganchos do projeto (src/projetos). Sem o THREE inteiro: guardar o
  // namespace num objeto impede o build de descartar as partes do three que ninguém usa;
  // cada projeto importa do 'three' o que precisa
  const ctx = {
    scene, camera, renderer, material, registra, criaSombra, caixaMesh, fechaFresta, criaFita, profCortina,
    pecas, fitas, estado, ease, cl, get noite() { return estado.noite; },
    // pede novos quadros (uma textura que terminou de carregar, por exemplo)
    redesenha() { sujo = Math.max(sujo, 3); },
  };

  // ---------------------------------------------------------------- ambientes e espelhos
  // Reflexo e luz rebatida de verdade: depois de montado, cada cômodo (P.ambientes) é
  // fotografado num cubo do meio dele, e as peças daquele cômodo passam a refletir essa foto
  // (piso envernizado, metais, vidros, laca), projetada na caixa do cômodo; a mesma foto dá a
  // luz difusa que volta das paredes (o bordô tinge o ambiente). Cada espelho tem o seu cubo,
  // fotografado do lugar dele. Antes da primeira captura vale o ambiente neutro da cena.
  // As fotos são refeitas quando a montagem para de mudar, uma por quadro (sem engasgar).
  const espelhos = [];
  const fotos = [];          // cubos a fotografar: cômodos e espelhos
  let capturado = false;     // os cômodos já foram fotografados ao menos uma vez
  const capturas = { assin: '', desde: 0, feita: '', fila: [] };
  const _r = new THREE.Raycaster();
  const _tam = new THREE.Vector3();
  function novoCubo(pos) {
    const rt = new THREE.WebGLCubeRenderTarget(TAM_CUBO, { type: THREE.HalfFloatType });
    const cubo = new THREE.CubeCamera(0.03, 30, rt);
    cubo.position.copy(pos);
    cubo.updateMatrixWorld(true);
    return { rt, cubo, pm: null };
  }
  function preparaCapturas() {
    for (const a of ambientes) fotos.push({ tipo: 'ambiente', a, ...novoCubo(a.u.uCuboPos.value) });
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
      const mats = vidros.map((o) => o.material);
      for (const m of mats) {
        Object.assign(m.userData.u, { uCaixa: { value: 0 }, uCaixaMin: { value: min }, uCaixaMax: { value: max }, uCuboPos: { value: pos } });
        m.userData.proprio = true;
      }
      const e = { tipo: 'espelho', peca: p, mats, ...novoCubo(pos) };
      espelhos.push(e);
      fotos.push(e);
    }
  }
  // uma foto: a cena vê o cômodo inteiro (sem corte, paredes e teto no lugar); o espelho não
  // se vê a si mesmo
  function fotografa(f) {
    const nSeg = uNSeg.value;
    uNSeg.value = 0;
    const salvo = pecas.map((p) => [p.pivo.visible, p.mats.map((m) => m.userData.u.uFade.value)]);
    for (const p of pecas) {
      p.pivo.visible = !!p.montada;
      for (const m of p.mats) m.userData.u.uFade.value = 1;
    }
    if (f.peca) f.peca.pivo.visible = false;
    const refaz = renderer.shadowMap.needsUpdate;
    renderer.shadowMap.needsUpdate = false;   // o mapa de sombra do último quadro serve
    // no cômodo, objetos miúdos e móveis dos outros cômodos não mudam a luz rebatida nem o
    // reflexo desfocado: ficam fora da foto (um quarto a menos de triângulos por face);
    // o espelho vê tudo
    const fora = f.tipo === 'espelho' ? [] : pecas.filter((p) => p.pivo.visible
      && (p.caixa.getSize(_tam).length() < 0.8 || (p.cat >= 4 && p.ambiente && p.ambiente !== f.a)));
    for (const p of fora) p.pivo.visible = false;
    f.cubo.update(renderer, scene);
    renderer.shadowMap.needsUpdate = refaz;
    f.pm = pmrem.fromCubemap(f.rt.texture, f.pm);
    pecas.forEach((p, i) => {
      p.pivo.visible = salvo[i][0];
      p.mats.forEach((m, j) => { m.userData.u.uFade.value = salvo[i][1][j]; });
    });
    uNSeg.value = nSeg;
    if (f.tipo === 'espelho') {
      for (const m of f.mats) { m.envMap = f.pm.texture; m.envMapIntensity = 1; m.userData.u.uCaixa.value = 1; }
    } else {
      for (const m of f.a.mats) if (!m.userData.proprio) m.envMap = f.pm.texture;
      f.a.u.uCaixa.value = 1;
      capturado = true;
      escalaAmbiente = -1;   // reaplica a intensidade
    }
    sujo = Math.max(sujo, 3);
  }
  let escalaAmbiente = -1;
  // volta ao ambiente neutro de antes da primeira foto (só a gravação da abertura usa)
  function ambienteNeutro() {
    for (const p of pecas) for (const m of p.mats) m.envMap = scene.environment;
    for (const f of fotos) {
      if (f.tipo === 'espelho') for (const m of f.mats) m.userData.u.uCaixa.value = 0;
      else f.a.u.uCaixa.value = 0;
    }
    capturado = false;
    escalaAmbiente = -1;
  }

  // ---------------------------------------------------------------- quadro a quadro
  // luzes da etapa 05 (as do projeto, as fitas de LED, o preenchimento da noite)
  const noturnas = [];
  let noturnasAcesas = true;

  // qualidade adaptável: se os quadros seguidos ficam lentos (mediana acima de 30 ms), baixa um
  // degrau: resolução, depois a oclusão ambiente, depois resolução 1. Nunca volta a subir.
  const qualidade = { degrau: 0, amostras: [], ultimo: 0, espera: 0 };
  function medeQuadro(agora) {
    if (!noComando) return;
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
  const solAntes = new THREE.Vector3();
  const anterior = { prog: '', fade: '' };
  const _dirH = new THREE.Vector2();
  let corte = 0;            // 0 a 1: o corte entrando (só para a sombra do chão)
  let corteAtivo = false;   // câmera de fora ou acima da altura dos olhos
  let deCima = false;       // vista de cima: a planta inteira baixa

  function quadro() {
    relogio.update();
    avanca(Math.min(relogio.getDelta(), 0.05));
    requestAnimationFrame(quadro);
  }

  // um passo da cena: a montagem, o corte, a luz e a câmera andam dt segundos, e ela é
  // desenhada se algo mudou (sem desenha, quem fotografa os cômodos e desenha é quem chamou)
  function avanca(dt, desenha = !GRAVA) {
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
      if (p.modo === 'teto') f = estado.teto;
      else if (p.seg >= 0) f = 1 - ease.inOutCubic(SEGS[p.seg].t);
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
    // reflexo e luz rebatida: o ambiente neutro (antes da captura) ou o cômodo fotografado
    const esc = capturado ? L(DIA.capturado ?? 1, NOITE.capturado ?? 1, n) : scene.environmentIntensity;
    if (Math.abs(esc - escalaAmbiente) > 1e-4) {
      escalaAmbiente = esc;
      for (const p of pecas) for (const m of p.mats) if (!m.userData.proprio) m.envMapIntensity = m.userData.amb * esc;
    }
    sol.intensity = L(DIA.sol, NOITE.sol, n);
    sol.color.lerpColors(SOL.corDia, NOITE.corSol, n);
    sol.position.copy(SOL.alvo).addScaledVector(dirSol.lerpVectors(SOL.dia, SOL.tarde, n).normalize(), 8);
    if (!sol.position.equals(solAntes)) { solAntes.copy(sol.position); renderer.shadowMap.needsUpdate = true; }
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
    anda(dt);
    controls.target.clamp(LIM_ALVO.min, LIM_ALVO.max);
    if (controls.update()) sujo = Math.max(sujo, 3);
    camera.position.clamp(LIM_CAM.min, LIM_CAM.max);
    progressoDosBotoes();
    // algo mudou na montagem ou no dissolver das paredes?
    const sp = Object.values(estado.prog).map((v) => v.toFixed(4)).join();
    const sf = SEGS.map((sg) => sg.t.toFixed(3)).join() + estado.teto.toFixed(3) + corte.toFixed(3);
    if (sp !== anterior.prog || sf !== anterior.fade) {
      anterior.prog = sp; anterior.fade = sf; sujo = Math.max(sujo, 3);
      renderer.shadowMap.needsUpdate = true;
    }
    // cômodos e espelhos: fotografados de novo quando a montagem para de mudar (a primeira vez,
    // com a montagem completa), uma foto por quadro
    if (fotos.length && naTela && desenha) {
      const assin = sp;
      const agora = performance.now();
      if (assin !== capturas.assin) { capturas.assin = assin; capturas.desde = agora; capturas.fila = []; }
      else if ((estado.prog[6] >= 1 || capturado) && assin !== capturas.feita && agora - capturas.desde > 350 && !voo) {
        capturas.feita = assin;
        // os cômodos primeiro: os espelhos já refletem o cômodo com o reflexo novo
        capturas.fila = [...fotos];
      }
      if (capturas.fila.length && !voo) fotografa(capturas.fila.shift());
    }
    // só desenha quando algo mudou: parada, a maquete não gasta nada
    const mudou = sujo > 0 || primeiroQuadro;
    if (!desenha) { primeiroQuadro = false; sujo = Math.max(0, sujo - 1); return mudou; }
    if (naTela && mudou) {
      composer.render(dt);
      medeQuadro(performance.now());
      sujo = Math.max(0, sujo - 1);
      if (primeiroQuadro) { primeiroQuadro = false; avisaPronta(); }
    }
    return mudou;
  }

  // ---------------------------------------------------------------- carregamento
  async function montaCena(gltf) {
    const nos = [...gltf.scene.children];
    for (const obj of nos) {
      const ex = obj.userData || {};
      // peça que passa por vários cômodos (o piso): uma cópia por cômodo, para cada parte
      // refletir o próprio cômodo
      if (P.divididas?.includes(obj.name) && ambientes.length > 1) {
        const malhas = [];
        obj.traverse((o) => { if (o.isMesh) malhas.push(o); });
        for (const o of malhas) {
          o.userData.ambIdx = 0;
          for (let i = 1; i < Math.min(N_AMB, ambientes.length); i++) {
            const c = o.clone();
            c.userData = { ...o.userData, ambIdx: i };
            // o nó da peça pode ser a própria malha: a cópia vira filha dela, sem repetir a posição
            if (o === obj) { c.position.set(0, 0, 0); c.quaternion.identity(); c.scale.set(1, 1, 1); obj.add(c); }
            else o.parent.add(c);
          }
        }
      }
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
    // tudo montado para preparar os espelhos e compilar os shaders; depois a montagem recomeça
    for (let c = 1; c <= 6; c++) { estado.ativo[c] = true; estado.prog[c] = 1; }
    for (const p of pecas) aplica(p, 1);
    preparaCapturas();
    marca();
    redimensiona();
    vaiPara(POSES[0], 0);
    // compila os shaders antes do primeiro quadro, nas duas versões: com as luzes da noite e sem elas
    const doDia = new Set([ceu, sol, rebate, ...luzesJanela]);
    scene.traverse((o) => { if (o.isLight && !doDia.has(o)) noturnas.push(o); });
    try {
      await compila();
      for (const l of noturnas) l.visible = false;
      await compila();
    } catch (e) { /* segue: compila no primeiro quadro */ }
    for (const l of noturnas) l.visible = true;
    if (!emEspera) barra.classList.add('pronto');
    if (GRAVA) {
      const { preparaGravacao } = await import('./grava.js');
      preparaGravacao({ P, scene, camera, renderer, composer, sol, ao, FUNDO, FUNDOS, POSES, estado, fotos, pecas, avanca, fotografa, ambienteNeutro, vaiPara, trava: () => { cameraDoVisitante = false; } });
      return;
    }
    if (emEspera) { await aquece(); return; }
    rodando = true;
    requestAnimationFrame(quadro);
    if (DEBUG) expoe();
    inicia({ demonstracao: !DEBUG });
  }

  // Compila os programas da cena aos poucos, para a página continuar respondendo. O compileAsync do
  // three prende tudo de uma vez quando o navegador não compila em paralelo, e compila para a tela:
  // aqui a cena só é desenhada em buffers (composer e fotos dos cômodos), que pedem outro programa.
  async function compila() {
    const paralelo = renderer.extensions.has('KHR_parallel_shader_compile');
    const prontos = new Set(renderer.info.programs);
    const termina = async () => {
      for (const prog of renderer.info.programs.filter((x) => !prontos.has(x))) {
        prontos.add(prog);
        while (!prog.isReady()) await espera(16);
        prog.getUniforms();   // a primeira consulta espera a compilação acabar: uma por vez
        await espera(0);
      }
    };
    const vistos = new Set();
    const malhas = [];
    scene.traverse((o) => {
      if (!o.material) return;
      const chave = [o.type, ...[o.material].flat().map((m) => m.uuid), ...Object.keys(o.geometry.attributes)].join();
      if (!vistos.has(chave)) { vistos.add(chave); malhas.push(o); }
    });
    let desde = performance.now();
    for (const o of malhas) {
      renderer.setRenderTarget(composer.inputBuffer);
      renderer.compile(o, camera, scene);
      renderer.setRenderTarget(null);
      if (!paralelo) await termina();
      else if (performance.now() - desde > 12) { await espera(0); desde = performance.now(); }
    }
    await termina();
  }

  // Atrás do vídeo: tudo o que travaria no primeiro uso já acontece aqui (enviar a geometria e as
  // texturas à placa de vídeo, fotografar os cômodos, o primeiro desenho de dia e de noite). Uma
  // coisa por vez, com uma folga entre elas, para o vídeo não engasgar.
  async function aquece() {
    const folga = () => espera(60);
    for (const { d, n } of Object.values(mapas)) for (const t of [d, n]) { renderer.initTexture(t); await espera(0); }
    vaiPara(POSES[7], 0);
    for (let i = 0; i < 4; i++) avanca(0.05, false);
    for (const f of fotos) { await folga(); fotografa(f); }
    avanca(0, false);
    capturas.assin = capturas.feita = anterior.prog;
    const acesas = noturnas.map((l) => l.visible);
    await folga();
    for (const l of noturnas) l.visible = false;
    composer.render(0);
    noturnas.forEach((l, i) => { l.visible = acesas[i]; });
    await folga();
    composer.render(0);
    await folga();
    barra.classList.add('pronto');
  }

  const progresso = (ev) => {
    if (ev.total) barra.firstElementChild.style.width = `${(ev.loaded / ev.total) * 100}%`;
  };
  const modeloEmMetros = carregaModelo(P.modelo, P.glbGlobal, progresso);
  // cumprida quando a maquete pode aparecer sem travar
  const preparada = Promise.all([modeloEmMetros, mapasProntos]).then(([gltf]) => montaCena(gltf));
  preparada.catch((e) => console.error(e));

  // ---------------------------------------------------------------- ferramentas de calibração (?debug)
  function expoe() {
    const api = {
      THREE: FERRAMENTAS_THREE, camera, controls, estado, pecas, POSES, scene, SEGS, sol, sombras, luzesJanela, luzJanela: luzesJanela[0], ceu, ao, bloom,
      NOITE, DIA, fitas, luzAmbienteNoite, luzFrente, rebate, tons, ToneMappingMode, ctx,
      inicia, comodo, ambientes, fotos, espelhos,
      recaptura() { capturas.feita = ''; capturas.desde = 0; sujo = Math.max(sujo, 3); },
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

  return { preparada, assume, recolhe, comodo };
}
