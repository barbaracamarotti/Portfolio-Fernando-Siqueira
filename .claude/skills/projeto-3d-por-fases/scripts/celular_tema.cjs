// Celular (iPhone 13) e tema claro/escuro.
//
// uso: node celular_tema.cjs [url da página inicial=http://127.0.0.1:5173/] [pasta das fotos=.] [página do projeto=505.html]
//
// Página inicial: tocar na lâmpada liga o tema escuro, e ele continua depois de recarregar
// e na página do projeto. A lâmpada balança: toque por coordenada (o Playwright recusa
// elemento "instável").
// Página do projeto no celular: a maquete e a barra das fases cabem na tela sem o painel
// rolar; o botão do globo (.luz) volta ao tema claro.
const { chromium, devices } = require('playwright');
const path = require('path');
const URL0 = process.argv[2] || 'http://127.0.0.1:5173/';
const PASTA = process.argv[3] || '.';
const PROJETO = new URL(process.argv[4] || '505.html', URL0).href;

(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  for (const [nome, opcoes] of [['cel', devices['iPhone 13']], ['desk', { viewport: { width: 1440, height: 900 } }]]) {
    const ctx = await b.newContext(opcoes);
    const p = await ctx.newPage();
    p.setDefaultTimeout(150000);   // SwiftShader: um quadro pode levar mais de 2 s
    const logs = [];
    p.on('pageerror', (e) => logs.push('ERRO: ' + e.message));
    await p.goto(URL0);
    await p.waitForFunction(() => document.querySelector('.interruptor.pronto'), null, { timeout: 90000 });
    await p.waitForTimeout(1500);
    await p.screenshot({ path: path.join(PASTA, `${nome}-claro.png`) });

    const r = await p.evaluate(() => { const q = document.querySelector('.interruptor').getBoundingClientRect(); return { x: q.x + q.width / 2, y: q.y + q.height / 2 }; });
    if (nome === 'cel') await p.touchscreen.tap(r.x, r.y); else await p.mouse.click(r.x, r.y);
    await p.waitForTimeout(3000);
    console.log(nome, 'tema:', await p.evaluate(() => document.documentElement.dataset.tema), '|', await p.getAttribute('.interruptor', 'aria-label'));
    await p.screenshot({ path: path.join(PASTA, `${nome}-escuro.png`) });
    await p.reload();
    await p.waitForTimeout(1500);
    console.log(nome, 'depois de recarregar:', await p.evaluate(() => document.documentElement.dataset.tema));

    await p.goto(PROJETO);
    await p.waitForFunction(() => document.querySelector('.carregando')?.classList.contains('pronto'), null, { timeout: 200000 });
    console.log(nome, 'na página do projeto:', await p.evaluate(() => document.documentElement.dataset.tema));
    await p.waitForTimeout(6000);
    await p.screenshot({ path: path.join(PASTA, `${nome}-projeto.png`) });
    if (nome === 'cel') {
      console.log('cel maquete: topo', await p.evaluate(() => Math.round(document.querySelector('#maquete').getBoundingClientRect().top)),
        'base', await p.evaluate(() => Math.round(document.querySelector('#maquete').getBoundingClientRect().bottom)),
        'janela', await p.evaluate(() => innerHeight),
        'painel rola (px):', await p.evaluate(() => { const e = document.querySelector('.etapas-dentro') || document.querySelector('.etapas'); return e.scrollHeight - e.clientHeight; }),
        'barra das fases (px):', await p.evaluate(() => Math.round(document.querySelector('.etapas').getBoundingClientRect().height)),
        'palco (px):', await p.evaluate(() => Math.round(document.querySelector('.palco').getBoundingClientRect().height)));
      await p.evaluate(() => document.querySelector('#renders').scrollIntoView());
      await p.waitForTimeout(1200);
      await p.screenshot({ path: path.join(PASTA, 'cel-galeria.png') });
    }
    await p.click('.luz');
    await p.waitForTimeout(1500);
    console.log(nome, 'globo: tema', await p.evaluate(() => document.documentElement.dataset.tema || 'claro'), '|', await p.getAttribute('.luz', 'aria-label'));
    console.log(logs.join('\n') || `${nome}: sem erros na página`);
    await ctx.close();
  }
  await b.close();
})();
