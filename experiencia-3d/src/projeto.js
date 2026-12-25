// Página de um projeto: a abertura em vídeo (abertura.js), a maquete 3D (experiencia.js), a galeria
// de renders (galeria.js) e o botão de luz que troca o tema (o mesmo da lâmpada da abertura).
// O three.js vem depois, em maquete.js: a página abre e o vídeo da abertura começa sem ele.
import { iniciaAbertura } from './abertura.js';
import { iniciaGaleria } from './galeria.js';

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

// a maquete 3D carrega por trás do vídeo da abertura (abertura.js). Com ?debug (calibração e
// testes) não há vídeo: ela se monta ao vivo, como antes
const DEBUG = new URLSearchParams(location.search).has('debug');
const abertura = DEBUG ? null : iniciaAbertura(cartao, { reduzido });
const espera = (ms) => new Promise((r) => { setTimeout(r, ms); });
const maquete = Promise.race([abertura?.comecou, espera(abertura ? 4000 : 0)])
  .then(() => import('./maquete.js'))
  .then(({ carregaMaquete }) => carregaMaquete(cartao, { emEspera: !!abertura }));
maquete.then(async (exp) => { await exp.preparada; abertura?.pronta(exp); })
  .catch((e) => { console.error(e); cartao.querySelector('.carregando').classList.add('pronto'); });

iniciaGaleria(document.querySelector('.galeria'), {
  verNaMaquete(comodo) {
    cartao.scrollIntoView({ behavior: reduzido ? 'auto' : 'smooth', block: 'start' });
    maquete.then((exp) => exp.comodo(comodo));
  },
});
