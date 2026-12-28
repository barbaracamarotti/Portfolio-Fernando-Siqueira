// Teste da abertura em vídeo da página de um projeto (src/abertura.js), sem GPU (SwiftShader).
//
// uso: node abertura.cjs <url> <cenário> [pasta das fotos=.] [cel]
//
// Um cenário por vez (rode vários em paralelo, cada um leva cerca de um minuto e meio):
//   inteiro    o vídeo toca, vira o render, o 3D assume por baixo; tirar uma fase, "Recomeçar" e
//              "Montar tudo" (toca o vídeo de novo)
//   meio       com o 3D pronto, arrastar (ou tocar, com cel) passa para o 3D no mesmo ponto
//   cedo       clique numa fase antes de o 3D estar pronto: fica esperando e é atendido
//   recusa     o navegador não deixa o vídeo tocar sozinho (modo de pouca energia): abre no render,
//              com "Ver a montagem"
//   semvideo   o arquivo do vídeo não existe: abre no render e o 3D funciona
//   reduzido   a pessoa pediu menos movimento: abre no render
//   tema       troca de tema no meio do vídeo
//   trava      prende a página por 8 s no meio do vídeo (como faz o 3D carregando num aparelho lento)
//              e filma a tela: as fases têm de se marcar na hora certa mesmo assim
// O build tem de estar servido (npx vite preview): no servidor de desenvolvimento também funciona.
const { chromium, devices } = require('playwright');
const path = require('path');
const [, , URL0, CENARIO = 'inteiro', PASTA = '.', CEL] = process.argv;
const NOME = `${path.basename(new URL(URL0).pathname, '.html')}-${CENARIO}${CEL ? '-cel' : ''}`;

(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await b.newContext({
    ...(CEL ? { ...devices['iPhone 13'], deviceScaleFactor: 1 } : { viewport: { width: 1200, height: 750 } }),
    reducedMotion: CENARIO === 'reduzido' ? 'reduce' : 'no-preference',
  });
  const p = await ctx.newPage();
  p.setDefaultTimeout(150000);
  let erros = 0;
  const t0 = Date.now();
  const diz = (...a) => console.log(NOME, `${((Date.now() - t0) / 1000).toFixed(1)}s`, ...a);
  p.on('pageerror', (e) => { erros++; diz('ERRO', e.message); });
  p.on('console', (m) => { if (m.type() === 'error' && CENARIO !== 'semvideo') { erros++; diz('console', m.text().slice(0, 300)); } });
  // aqui só interessa a trava de propósito: a maquete não carrega
  if (CENARIO === 'trava') await p.route('**/maquete-*.js', () => { /* sem resposta */ });
  if (CENARIO === 'semvideo') await p.route('**/abertura/**', (r) => r.fulfill({ status: 404, body: '' }));
  if (CENARIO === 'recusa') {
    await p.addInitScript(() => {
      const toca = HTMLMediaElement.prototype.play;
      let tocou = false;
      addEventListener('pointerdown', () => { tocou = true; }, true);
      HTMLMediaElement.prototype.play = function play() {
        return tocou ? toca.call(this) : Promise.reject(new DOMException('não', 'NotAllowedError'));
      };
    });
  }
  const estado = () => p.evaluate(() => {
    const q = (s) => document.querySelector(s);
    const v = q('.video-abertura');
    return [
      v ? `vídeo ${v.currentTime.toFixed(1)} s${v.paused ? ' (parado)' : ''} ${v.currentSrc.split('/').pop()}` : 'sem vídeo',
      q('.contagem').textContent, `legenda "${q('.fase-atual').textContent}"`,
      q('.render-final').classList.contains('visivel') ? 'com render' : 'sem render',
      q('.maquete-pronta') ? '3D pronto' : '3D carregando',
      q('.pular').hidden ? '' : '[Pular]', q('.assistir').hidden ? '' : '[Ver a montagem]',
    ].filter(Boolean).join(' | ');
  });
  const foto = (n) => p.screenshot({ path: path.join(PASTA, `abertura-${NOME}-${n}.png`) });
  const pronta = () => p.waitForFunction(() => document.querySelector('.maquete-pronta'), null, { polling: 200 });
  const entregue = () => p.waitForFunction(() => document.querySelector('.maquete-pronta') && !document.querySelector('.video-abertura'), null, { polling: 200 });

  // o SwiftShader não apronta o 3D em 25 s: segura o vídeo até lá e então vai ao instante pedido
  const seguraVideo = async (depois) => {
    await p.waitForSelector('.video-abertura');
    await p.evaluate((em) => {
      const segura = () => {
        const v = document.querySelector('.video-abertura');
        if (!v) return;
        if (!document.querySelector('.maquete-pronta')) { v.playbackRate = 0.07; setTimeout(segura, 100); return; }
        v.playbackRate = 1;
        if (em) v.currentTime = em;
      };
      segura();
    }, depois);
  };

  await p.goto(URL0, { waitUntil: 'commit' });
  await p.waitForSelector('.fase-atual', { state: 'attached' });
  if (CENARIO === 'inteiro') {
    await p.waitForTimeout(3000);
    diz('no vídeo:', await estado()); await foto('1-video');
    await p.waitForFunction(() => document.querySelector('.render-final.visivel'), null, { polling: 50 });
    diz('fim do vídeo:', await estado()); await foto('2-troca');
    await entregue();
    await p.waitForTimeout(800);
    diz('3D no comando:', await estado());
    await p.click('[data-cat="6"]');
    await p.waitForTimeout(2500);
    diz('sem a 06 (esperado 5 de 7):', await estado()); await foto('3-3d');
    await p.click('.limpar');
    await p.waitForTimeout(2500);
    diz('recomeçar (esperado 0 de 7):', await estado());
    await p.click('.montar');
    await p.waitForTimeout(2000);
    diz('montar tudo (esperado o vídeo):', await estado());
  } else if (CENARIO === 'meio') {
    await seguraVideo(11.2);
    await pronta();
    await p.waitForTimeout(500);
    diz('3D pronto:', await estado()); await foto('1-video');
    const [x, y] = await p.$eval('.palco', (e) => { const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
    if (CEL) await p.touchscreen.tap(x, y);
    else { await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move(x + 5, y, { steps: 2 }); await p.mouse.up(); }
    await p.waitForTimeout(1500);
    diz('assumiu:', await estado()); await foto('2-3d');
    await p.waitForTimeout(5000);
    diz('segue a montagem:', await estado()); await foto('3-segue');
  } else if (CENARIO === 'cedo') {
    await seguraVideo();
    await p.waitForTimeout(1500);
    await p.click('[data-cat="4"]');
    diz('clicou na 04 cedo:', await estado());
    await entregue();
    await p.waitForTimeout(2500);
    diz('atendido:', await estado()); await foto('atendido');
  } else if (CENARIO === 'recusa') {
    await p.waitForTimeout(1500);
    diz('abriu no render:', await estado()); await foto('1-render');
    await p.click('.assistir');
    await p.waitForTimeout(2000);
    diz('ver a montagem:', await estado());
    await p.click('.pular');
    await entregue();
    diz('pulou, 3D no comando:', await estado());
  } else if (CENARIO === 'semvideo' || CENARIO === 'reduzido') {
    await p.waitForTimeout(1500);
    diz('abriu no render:', await estado()); await foto('1-render');
    await entregue();
    await p.click('[data-cat="6"]');
    await p.waitForTimeout(2500);
    diz('sem a 06 (esperado 5 de 7):', await estado()); await foto('2-3d');
  } else if (CENARIO === 'trava') {
    // filma pelo compositor, que não depende da página estar livre
    await p.waitForFunction(() => document.querySelector('.video-abertura')?.currentTime > 0.05, null, { polling: 30 });
    const pontos = await p.$$eval('.fase', (bs) => bs.map((e) => {
      const m = e.querySelector('.marca').getBoundingClientRect();
      const r = m.width ? m : e.getBoundingClientRect();
      return [r.x + 3, r.y + 3];
    }));
    const cdp = await ctx.newCDPSession(p);
    const quadros = [];
    cdp.on('Page.screencastFrame', (f) => {
      quadros.push({ t: f.metadata.timestamp, d: f.data });
      cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {});
    });
    await cdp.send('Page.startScreencast', { format: 'png', everyNthFrame: 2 });
    const zero = await p.evaluate(() => {
      const v = document.querySelector('.video-abertura');
      setTimeout(() => { const f = performance.now() + 8000; while (performance.now() < f); }, (3 - v.currentTime) * 1000);
      return Date.now() / 1000 - v.currentTime;
    });
    await p.waitForTimeout(13500);
    await cdp.send('Page.stopScreencast');
    const mesa = await ctx.newPage();
    const marcou = {};
    for (const f of quadros) {
      const tons = await mesa.evaluate(async ([d, pts]) => {
        const i = new Image(); i.src = `data:image/png;base64,${d}`; await i.decode();
        const g = Object.assign(document.createElement('canvas'), { width: i.width, height: i.height }).getContext('2d');
        g.drawImage(i, 0, 0);
        return pts.map(([x, y]) => g.getImageData(x, y, 1, 1).data[0]);
      }, [f.d, pontos]);
      tons.forEach((v, k) => { if (v < 120 && !marcou[k + 1]) marcou[k + 1] = f.t - zero; });
    }
    const { roteiro } = await import(path.resolve(__dirname, '../../../../experiencia-3d/src/roteiro.js'));
    const { inicio } = roteiro(await p.getAttribute('.cartao', 'data-projeto'));
    for (const c of [2, 3]) {   // as que começam com a página presa
      const atraso = (marcou[c] ?? Infinity) - inicio[c];
      diz(`fase 0${c}: marcou em ${marcou[c]?.toFixed(2)} s (roteiro ${inicio[c].toFixed(1)} s)`, atraso < 0.8 ? 'no ritmo' : 'ATRASADA');
      if (!(atraso < 0.8)) erros++;
    }
  } else if (CENARIO === 'tema') {
    await seguraVideo();
    await p.waitForTimeout(3000);
    await p.click('.luz');
    await p.waitForTimeout(1500);
    diz('trocou o tema:', await estado()); await foto('1-video');
    await p.click('.pular');
    await entregue();
    await p.click('[data-cat="6"]');
    await p.waitForTimeout(2500);
    diz('3D no escuro:', await estado()); await foto('2-3d');
  }
  diz(erros ? `${erros} erro(s)` : 'sem erros na página');
  await b.close();
  process.exit(erros ? 1 : 0);
})().catch((e) => { console.log(NOME, 'FALHOU', e.message.split('\n')[0]); process.exit(1); });
