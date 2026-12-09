// Página inicial: um card por projeto, cada um com a sua maquete 3D (experiencia.js).
// A lâmpada da abertura (lampada.js) é o pendente do Solar.

import * as THREE from 'three';
import { criaExperiencia } from './experiencia.js';
import { iniciaLampada } from './lampada.js';
import solar from './projetos/solar.js';
import apto505 from './projetos/apto505.js';

const PROJETOS = { solar, apto505 };
const espera = (ms) => new Promise((r) => setTimeout(r, ms));

// texturas procedurais (ferramentas/texturas.py): carregadas uma vez para todos os cards
const MAPAS = {};
const nomes = [...new Set(Object.values(PROJETOS).flatMap((p) => p.mapas))];
const texLoader = new THREE.TextureLoader();
const carregaMapa = (arquivo) => texLoader.loadAsync(new URL(`texturas/${arquivo}.jpg`, document.baseURI).href)
  .then((t) => {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 8;
    t.colorSpace = THREE.NoColorSpace;
    return t;
  });
const mapasProntos = Promise.all(nomes.map(async (nome) => {
  const [d, n] = await Promise.all([carregaMapa(nome + '_d'), carregaMapa(nome + '_n')]);
  MAPAS[nome] = { d, n };
})).catch((e) => console.warn('texturas indisponíveis, seguindo sem elas', e));

// assim que o modelo do Solar chega, o pendente vai para a lâmpada da abertura, que desce
// quando a maquete do card já desenhou o primeiro quadro (ou em 4 s, no máximo)
let cenaSolar = null;
function lampadaDoSolar(gltf) {
  const pend = gltf.scene.getObjectByName('pendente');
  const tela = document.getElementById('lampada');
  if (!pend || !tela) return;
  try {
    const lampada = iniciaLampada({
      canvas: tela, cabeca: document.getElementById('abertura'), nome: document.getElementById('nome'), pendente: pend.clone(true),
    });
    Promise.race([cenaSolar, espera(4000)]).then(() => setTimeout(() => lampada.desce(), 250));
  } catch (e) { console.warn('lâmpada indisponível', e); }
}

// cada card só carrega a maquete quando chega perto da tela (o primeiro, já na abertura):
// no celular, menos memória de vídeo e menos download de uma vez
const pedido = new URLSearchParams(location.search).get('aberto');
const inicia = (cartao) => {
  const P = PROJETOS[cartao.dataset.projeto];
  if (!P || cartao.dataset.iniciado) return;
  cartao.dataset.iniciado = 'true';
  const exp = criaExperiencia(cartao, P, {
    mapas: MAPAS, mapasProntos, aoCarregar: P.id === 'solar' ? lampadaDoSolar : null,
  });
  if (P.id === 'solar') cenaSolar = exp.cenaPronta;
};
const perto = new IntersectionObserver((entradas) => {
  for (const e of entradas) if (e.isIntersecting) { perto.unobserve(e.target); inicia(e.target); }
}, { rootMargin: '600px 0px' });
document.querySelectorAll('.cartao[data-projeto]').forEach((cartao, i) => {
  if (i === 0 || cartao.dataset.projeto === pedido) inicia(cartao);
  else perto.observe(cartao);
});
