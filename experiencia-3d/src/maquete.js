// A maquete 3D de um projeto: carrega o three.js, as texturas e o modelo. Fica num arquivo à
// parte para a página (projeto.js) abrir e o vídeo da abertura começar sem esperar por ele.
import * as THREE from 'three';
import { criaExperiencia } from './experiencia.js';

const PROJETOS = {
  solar: () => import('./projetos/solar.js'),
  apto505: () => import('./projetos/apto505.js'),
  dormitorio: () => import('./projetos/dormitorio.js'),
};

export async function carregaMaquete(cartao, opcoes) {
  const { default: P } = await PROJETOS[cartao.dataset.projeto]();
  // texturas procedurais (ferramentas/texturas.py) deste projeto
  const mapas = {};
  const texLoader = new THREE.TextureLoader();
  const carregaMapa = (arquivo) => texLoader.loadAsync(new URL(`texturas/${arquivo}.webp`, document.baseURI).href)
    .then((t) => {
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.anisotropy = 8;
      t.colorSpace = THREE.NoColorSpace;
      return t;
    });
  const mapasProntos = Promise.all(P.mapas.map(async (nome) => {
    const [d, n] = await Promise.all([carregaMapa(nome + '_d'), carregaMapa(nome + '_n')]);
    mapas[nome] = { d, n };
  })).catch((e) => console.warn('texturas indisponíveis, seguindo sem elas', e));
  return criaExperiencia(cartao, P, { mapas, mapasProntos, ...opcoes });
}
