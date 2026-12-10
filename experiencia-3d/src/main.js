// Página inicial: abertura com o nome e a lâmpada, texto e os projetos em cards com um
// render de capa. A maquete 3D fica na página de cada projeto (projeto.js): aqui só
// carrega o pendente da lâmpada (modelos/pendente.glb, poucos KB).
import { iniciaLampada } from './lampada.js';
import { carregaModelo } from './modelo.js';

const tela = document.getElementById('lampada');
carregaModelo('modelos/pendente.glb', '__pendenteGLB').then((gltf) => {
  const pendente = gltf.scene.getObjectByName('pendente');
  if (!pendente || !tela) return;
  const lampada = iniciaLampada({
    canvas: tela, cabeca: document.getElementById('abertura'), nome: document.getElementById('nome'), pendente,
  });
  setTimeout(() => lampada.desce(), 350);
}).catch((e) => console.warn('lâmpada indisponível', e));
