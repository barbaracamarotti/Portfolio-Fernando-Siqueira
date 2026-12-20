// Página de um projeto: a maquete 3D que se monta fase a fase (experiencia.js), a galeria
// de renders (galeria.js) e o botão de luz que troca o tema (o mesmo da lâmpada da abertura).
import * as THREE from 'three';
import { criaExperiencia } from './experiencia.js';
import { iniciaGaleria } from './galeria.js';

const PROJETOS = {
  solar: () => import('./projetos/solar.js'),
  apto505: () => import('./projetos/apto505.js'),
  dormitorio: () => import('./projetos/dormitorio.js'),
};
const reduzido = matchMedia('(prefers-reduced-motion: reduce)').matches;
const cartao = document.querySelector('.cartao[data-projeto]');

// luz: apaga (tema escuro) e acende (tema claro); a escolha fica guardada no navegador
const luz = document.querySelector('.luz');
function rotulaLuz() {
  const ligada = document.documentElement.dataset.tema !== 'escuro';
  luz.setAttribute('aria-pressed', String(ligada));
  luz.setAttribute('aria-label', ligada ? 'Apagar a luz (tema escuro)' : 'Acender a luz (tema claro)');
  // o rótulo ao lado do globo diz o que o toque faz
  const rotulo = luz.querySelector('.luz-rotulo');
  if (rotulo) rotulo.textContent = ligada ? 'Modo noturno' : 'Modo claro';
}
rotulaLuz();
luz.addEventListener('click', () => {
  const tema = document.documentElement.dataset.tema === 'escuro' ? 'claro' : 'escuro';
  document.documentElement.dataset.tema = tema;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', tema === 'claro' ? '#ebe6e1' : '#1b1918');
  try { localStorage.setItem('tema', tema); } catch (e) { /* sem armazenamento */ }
  document.dispatchEvent(new CustomEvent('tema', { detail: tema }));
  rotulaLuz();
});

PROJETOS[cartao.dataset.projeto]().then(({ default: P }) => {
  // texturas procedurais (ferramentas/texturas.py) deste projeto
  const MAPAS = {};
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
    MAPAS[nome] = { d, n };
  })).catch((e) => console.warn('texturas indisponíveis, seguindo sem elas', e));

  const exp = criaExperiencia(cartao, P, { mapas: MAPAS, mapasProntos });

  iniciaGaleria(document.querySelector('.galeria'), {
    verNaMaquete(comodo) {
      cartao.scrollIntoView({ behavior: reduzido ? 'auto' : 'smooth', block: 'start' });
      exp.comodo(comodo);
    },
  });
});
