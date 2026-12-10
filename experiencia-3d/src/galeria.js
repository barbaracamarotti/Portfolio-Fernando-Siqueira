// Galeria de renders da página do projeto: as miniaturas abrem ampliadas num visor
// (anterior e próximo, setas do teclado, deslizar o dedo, Esc fecha). "Ver na maquete"
// sobe até a maquete 3D e leva a câmera ao cômodo daquele grupo.
export function iniciaGaleria(galeria, { verNaMaquete } = {}) {
  const visor = document.querySelector('.visor');
  const img = visor.querySelector('.visor-img');
  const conta = visor.querySelector('.visor-conta');
  const fotos = [...galeria.querySelectorAll('a.foto')];
  const dois = (n) => String(n).padStart(2, '0');
  let atual = 0;

  function mostra(i) {
    atual = (i + fotos.length) % fotos.length;
    const a = fotos[atual];
    const mini = a.querySelector('img');
    // a miniatura já carregada aparece na hora; a grande entra por cima quando chega
    img.src = mini.currentSrc || mini.src;
    img.alt = mini.alt;
    const grande = new Image();
    grande.onload = () => { if (fotos[atual] === a) img.src = a.href; };
    grande.src = a.href;
    conta.textContent = `${dois(atual + 1)} / ${dois(fotos.length)}`;
    // a próxima e a anterior já vão carregando
    for (const k of [atual + 1, atual - 1]) new Image().src = fotos[(k + fotos.length) % fotos.length].href;
  }

  fotos.forEach((a, i) => a.addEventListener('click', (e) => {
    if (!visor.showModal || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    mostra(i);
    visor.showModal();
  }));
  visor.querySelector('.visor-fechar').addEventListener('click', () => visor.close());
  visor.querySelector('.visor-ant').addEventListener('click', () => mostra(atual - 1));
  visor.querySelector('.visor-prox').addEventListener('click', () => mostra(atual + 1));
  visor.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft') { e.preventDefault(); mostra(atual - 1); }
    if (e.key === 'ArrowRight') { e.preventDefault(); mostra(atual + 1); }
  });
  // clique fora da imagem fecha
  visor.addEventListener('click', (e) => { if (e.target === visor) visor.close(); });
  // deslizar o dedo para os lados troca de render
  let toque = null;
  visor.addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') toque = { x: e.clientX, y: e.clientY }; });
  visor.addEventListener('pointerup', (e) => {
    if (!toque || e.pointerType !== 'touch') return;
    const dx = e.clientX - toque.x;
    const dy = e.clientY - toque.y;
    toque = null;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) mostra(atual + (dx < 0 ? 1 : -1));
  });

  if (verNaMaquete) {
    galeria.querySelectorAll('.ver-maquete').forEach((b) => b.addEventListener('click', () => verNaMaquete(b.dataset.comodo)));
  }
}
