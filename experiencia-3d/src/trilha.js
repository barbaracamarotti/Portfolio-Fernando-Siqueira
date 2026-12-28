// As fases no ritmo do vídeo da abertura, mesmo com a página ocupada. Carregar e preparar a maquete
// 3D prende o JavaScript por instantes (no iPad, por segundos), e uma lista desenhada quadro a
// quadro parava enquanto o vídeo seguia. Aqui a montagem inteira vira animações só de opacidade e de
// transform, entregues de uma vez ao navegador: quem as toca é o compositor, o mesmo que mostra o
// vídeo, sem passar pelo JavaScript.
//
// Cada animação dura o vídeo inteiro e não tem atraso (delay): o Safari só entrega ao compositor a
// animação que já começou.
import { roteiro } from './roteiro.js';

const ACENDE = 0.25;     // segundos para a fase aparecer marcada
const FOLGA = 0.12;      // diferença tolerada entre o vídeo e as fases, em segundos

export function criaTrilha(id, fases) {
  const { duracao, inicio, fim } = roteiro(id);
  const total = fim + 1;                         // sobra: o último estado fica até o render entrar
  const em = (t) => Math.min(1, Math.max(0, t / total));
  let animacoes = [];

  // rolo de textos (a contagem e a legenda): uma linha por fase, trocada de uma vez
  const rola = (el) => {
    const linhas = el.children.length;
    const y = (k) => `translateY(${(-100 * k) / linhas}%)`;
    const quadros = [{ offset: 0, transform: y(0) }];
    for (let c = 1; c <= 7; c++) {
      quadros.push({ offset: em(inicio[c]), transform: y(c - 1) }, { offset: em(inicio[c] + 0.01), transform: y(c) });
    }
    quadros.push({ offset: 1, transform: y(7) });
    return [el, quadros];
  };

  function comeca(t) {
    para();
    const pistas = fases.rolos.map(rola);
    fases.botoes.forEach((b) => {
      const c = +b.dataset.cat;
      const { acesa, linha } = fases.partes(b);
      pistas.push([acesa, [
        { offset: 0, opacity: 0 }, { offset: em(inicio[c]), opacity: 0 },
        { offset: em(inicio[c] + ACENDE), opacity: 1 }, { offset: 1, opacity: 1 },
      ]]);
      // a linha da 07 enche quando o render aparece, fora do vídeo
      if (c < 7) {
        pistas.push([linha, [
          { offset: 0, transform: 'scaleX(0)' }, { offset: em(inicio[c]), transform: 'scaleX(0)' },
          { offset: em(inicio[c] + duracao[c]), transform: 'scaleX(1)' }, { offset: 1, transform: 'scaleX(1)' },
        ]]);
      }
    });
    animacoes = pistas.map(([el, quadros]) => el.animate(quadros, { duration: total * 1000, fill: 'both' }));
    for (const a of animacoes) a.currentTime = t * 1000;
  }

  // acerta o passo com o vídeo: só mexe se saíram do ritmo, porque cada acerto refaz as animações
  function acompanha(t, tocando) {
    if (!animacoes.length) comeca(t);
    const [guia] = animacoes;
    if (Math.abs((guia.currentTime ?? 0) / 1000 - t) > FOLGA) for (const a of animacoes) a.currentTime = t * 1000;
    if (tocando !== (guia.playState !== 'paused')) for (const a of animacoes) { if (tocando) a.play(); else a.pause(); }
  }

  // devolve as fases ao JavaScript (que já as marcou no mesmo ponto)
  function para() {
    for (const a of animacoes) a.cancel();
    animacoes = [];
  }

  return { acompanha, para };
}
