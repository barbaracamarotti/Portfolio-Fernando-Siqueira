// Abertura da página do projeto: um vídeo com a montagem da maquete, gravado quadro a quadro em
// alta qualidade (ferramentas/grava-abertura.cjs), enquanto o 3D carrega e se prepara atrás dele.
//
//   vídeo     → as fases acompanham o vídeo. Um toque na maquete ou numa fase passa para o 3D no
//               mesmo ponto, se ele já está pronto; o clique numa fase espera, se ainda não está.
//   resultado → o vídeo termina no ângulo do render, que aparece por cima, e o 3D entra por baixo.
//   entregue  → a maquete 3D está no comando. "Montar tudo" com a maquete vazia toca o vídeo.
//
// Se o navegador não deixa o vídeo tocar sozinho (o iPhone e o iPad em modo de pouca energia não
// deixam) ou se a pessoa pediu menos movimento, a página abre no resultado, com um botão para ver
// a montagem.
import { roteiro, noInstante } from './roteiro.js';
import { fasesDoCartao } from './fases.js';
import { criaTrilha } from './trilha.js';

// [mais larga que alta, mais alta que larga]: proporção de cada vídeo (largura / altura)
const FORMATO = { deitado: 1440 / 1080, empe: 768 / 1280 };
const REFERENCIA = 16 / 9;   // a do render final
const TIPOS = [['av1', 'video/mp4; codecs="av01.0.08M.10"'], ['h264', 'video/mp4; codecs="avc1.640028"']];

export function iniciaAbertura(cartao, { reduzido = false } = {}) {
  const id = cartao.dataset.projeto;
  const palco = cartao.querySelector('.palco');
  const canvas = palco.querySelector('.cena');
  const render = palco.querySelector('.render-final');
  const fases = fasesDoCartao(cartao);
  const { fim } = roteiro(id);
  const trilha = criaTrilha(id, fases);   // o que se vê das fases durante o vídeo
  const tema = () => (document.documentElement.dataset.tema === 'escuro' ? 'escuro' : 'claro');
  const formato = palco.clientWidth >= palco.clientHeight ? 'deitado' : 'empe';

  let estado = 'resultado';
  let maquete = null;      // a experiência 3D, depois de pronta
  let pendente = null;     // o botão clicado antes de o 3D estar pronto
  let video = null;
  let viu = false;         // o vídeo já foi até o fim
  let temVideo = true;     // o navegador consegue tocar algum dos formatos
  let aoVivo = false;      // "Montar tudo" sem vídeo: a maquete se monta ao vivo

  const botao = (classe, texto) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = classe;
    b.textContent = texto;
    b.hidden = true;
    palco.append(b);
    return b;
  };
  const pular = botao('pular', 'Pular animação');
  const assistir = botao('assistir', 'Ver a montagem');

  function novoVideo(em = 0) {
    const v = document.createElement('video');
    v.className = 'video-abertura';
    v.muted = true;
    v.playsInline = true;
    v.disablePictureInPicture = true;
    v.preload = 'auto';
    v.setAttribute('muted', '');
    v.setAttribute('playsinline', '');
    v.setAttribute('aria-hidden', 'true');
    for (const [nome, tipo] of TIPOS) {
      const s = document.createElement('source');
      s.src = new URL(`abertura/${id}-${formato}-${tema()}-${nome}.mp4`, document.baseURI).href;
      s.type = tipo;
      v.append(s);
    }
    // sem nenhum formato que sirva (ou sem o arquivo): direto ao resultado
    v.lastElementChild.addEventListener('error', () => { if (v === video) semVideo(); else v.remove(); });
    if (em) v.addEventListener('loadedmetadata', () => { v.currentTime = em; }, { once: true });
    v.addEventListener('ended', () => { if (v === video && estado === 'video') resultado(); });
    return v;
  }

  // ---------------------------------------------------------------- as fases acompanham o vídeo
  // o que se vê é a trilha, que não para quando o 3D prende a página; por baixo, os botões são
  // marcados aqui, para o leitor de tela e para quem assumir depois
  function acompanha() {
    if (estado !== 'video') return;
    const t = video.currentTime;
    trilha.acompanha(t, !video.paused && video.readyState > 2);
    pinta(t);
    if (t >= fim) resultado(); else requestAnimationFrame(acompanha);
  }
  let pintada = -1;
  function pinta(t) {
    const { prog, fase } = noInstante(id, t);
    if (fase !== pintada) {
      pintada = fase;
      fases.marca(Object.fromEntries([1, 2, 3, 4, 5, 6, 7].map((c) => [c, c <= fase])), fase);
    }
    fases.progresso({ ...prog, 7: render.classList.contains('visivel') ? 1 : 0 });
  }

  // ---------------------------------------------------------------- estados
  // toca do começo (na abertura, em "Ver a montagem" e em "Montar tudo" com a maquete vazia)
  async function toca() {
    const antigo = video;
    video = novoVideo();
    const v = video;
    v.style.opacity = '0';
    canvas.after(v);
    try {
      await v.play();
    } catch (e) {
      if (v !== video) return false;
      v.remove();
      video = antigo;
      return false;
    }
    if (v !== video) return false;
    if (estado === 'entregue') maquete.recolhe();
    estado = 'video';
    cartao.classList.add('em-video');
    v.style.opacity = '';
    antigo?.remove();
    render.classList.remove('visivel');
    render.style.transform = '';
    assistir.hidden = true;
    pular.hidden = false;
    pintada = -1;
    acompanha();
    return true;
  }

  function semVideo() {
    temVideo = false;
    video?.remove();
    video = null;
    if (estado !== 'entregue') resultado();
  }

  // o render por cima do último quadro. O vídeo é cortado pela proporção do palco, então o render
  // entra com o mesmo aumento e volta ao tamanho dele devagar
  function resultado() {
    estado = 'resultado';
    cartao.classList.remove('em-video');
    video?.pause();
    pular.hidden = true;
    if (video && video.currentTime >= fim - 0.5 && !reduzido) {
      const r = palco.clientWidth / Math.max(1, palco.clientHeight);
      const aumento = Math.max(1, Math.min(r, REFERENCIA) / FORMATO[formato]);
      if (aumento > 1.005) {
        render.style.transition = 'none';
        render.style.transform = `scale(${aumento.toFixed(4)})`;
        render.getBoundingClientRect();
        render.style.transition = '';
        requestAnimationFrame(() => { render.style.transform = 'scale(1)'; });
      }
    }
    render.classList.add('visivel');
    if (video && video.currentTime >= fim - 0.5) viu = true;
    if (!video) mostraAssistir();
    pinta(fim);
    trilha.para();
    entregaNoFim();
  }

  // quem não viu a montagem pode ver: o botão fica sobre o render
  function mostraAssistir() { assistir.hidden = viu || !temVideo || !render.classList.contains('visivel'); }

  let fimDaTroca = 0;
  function entregaNoFim() {
    clearTimeout(fimDaTroca);
    // espera o render cobrir tudo: a maquete assume por baixo, sem ninguém ver
    fimDaTroca = setTimeout(async () => {
      if (estado !== 'resultado' || !maquete) return;
      estado = 'entregue';
      const v = video;
      video = null;
      await maquete.assume();
      v?.remove();
      mostraAssistir();
      clicaPendente();
    }, video ? 1500 : 0);
  }

  // no meio do vídeo: a maquete 3D assume no mesmo ponto
  async function entregaNoMeio(livre) {
    const v = video;
    const t = v.currentTime;
    v.pause();
    estado = 'entregue';
    video = null;
    cartao.classList.remove('em-video');
    pular.hidden = true;
    const desenhada = maquete.assume({ t, livre });
    trilha.para();
    v.style.pointerEvents = 'none';
    await desenhada;
    v.addEventListener('transitionend', () => v.remove());
    v.style.opacity = '0';
    setTimeout(() => v.remove(), 600);
  }

  function clicaPendente() {
    if (!pendente) return;
    const { b, antes } = pendente;
    pendente = null;
    cartao.classList.remove('aguardando');
    // a fase que a pessoa quis incluir pode já ter entrado com o vídeo: não a retira
    if (b.getAttribute('aria-pressed') === antes) b.click();
  }

  // ---------------------------------------------------------------- cliques
  // antes de a maquete assumir, os botões passam por aqui
  cartao.addEventListener('click', (e) => {
    const b = e.target.closest('.fase, .montar, .limpar, .comodos button');
    if (!b) return;
    if (estado === 'entregue') {
      // com a maquete vazia, "Montar tudo" é o próprio vídeo: não depende do aparelho
      if (b.matches('.montar') && !aoVivo && !reduzido && !cartao.querySelector('.fase[aria-pressed="true"]')) {
        e.stopImmediatePropagation();
        toca().then((foi) => { if (!foi) { aoVivo = true; b.click(); aoVivo = false; } });
      }
      return;
    }
    e.stopImmediatePropagation();
    if (b.matches('.montar')) { if (estado === 'resultado') toca(); return; }
    if (b.dataset.cat === '7' && estado === 'video') { resultado(); return; }
    if (maquete && estado === 'video') { entregaNoMeio(false); b.click(); return; }
    pendente = { b, antes: b.getAttribute('aria-pressed') };
    cartao.classList.add('aguardando');
  }, true);

  pular.addEventListener('click', resultado);
  assistir.addEventListener('click', toca);

  // na maquete: com o mouse, o arrasto que começa no vídeo já gira o 3D; no toque, só um toque
  // parado passa para o 3D (arrastar o dedo rola a página)
  palco.addEventListener('pointerdown', (e) => {
    if (e.target !== video || estado !== 'video' || !maquete || e.pointerType === 'touch') return;
    entregaNoMeio(true);
    canvas.dispatchEvent(new PointerEvent('pointerdown', e));
  });
  palco.addEventListener('click', (e) => {
    if (e.target === video && estado === 'video' && maquete) entregaNoMeio(true);
  });

  // o vídeo tem o fundo do tema: trocou o tema, troca o vídeo no mesmo ponto
  document.addEventListener('tema', () => {
    if (!video) return;
    const antigo = video;
    const novo = novoVideo(antigo.currentTime);
    novo.style.opacity = '0';
    antigo.before(novo);
    novo.addEventListener('loadeddata', async () => {
      if (video !== antigo) { novo.remove(); return; }
      if (estado === 'video') { novo.currentTime = antigo.currentTime; await novo.play().catch(() => {}); }
      if (video !== antigo) { novo.remove(); return; }
      video = novo;
      novo.style.opacity = '';
      setTimeout(() => antigo.remove(), 300);
    }, { once: true });
  });

  // ---------------------------------------------------------------- começo
  // devolve quando o vídeo já está tocando (ou não vai tocar): só então o 3D começa a baixar,
  // para não disputar a internet com ele
  const comecou = (async () => {
    if (!reduzido && await toca()) return;
    resultado();
  })();

  return {
    comecou,
    // a maquete está pronta, escondida
    pronta(m) {
      maquete = m;
      cartao.classList.add('maquete-pronta');
      if (estado === 'resultado') entregaNoFim();
      else if (pendente) { entregaNoMeio(false); clicaPendente(); }
    },
  };
}
