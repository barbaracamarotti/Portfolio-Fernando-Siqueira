// Celular (iPhone 13) e tema claro/escuro.
//
// uso: node celular_tema.cjs [url=http://127.0.0.1:5173/] [pasta das fotos=.] [projeto do card aberto no celular=solar]
//
// No celular: capa do card, card aberto cabendo na tela sem o painel rolar.
// No celular e no computador: tocar na lâmpada liga o tema escuro, e ele continua
// depois de recarregar. A lâmpada balança: toque por coordenada (o Playwright
// recusa elemento "instável").
const { chromium, devices } = require('playwright');
const path = require('path');
const URL0 = process.argv[2] || 'http://127.0.0.1:5173/';
const PASTA = process.argv[3] || '.';
const C = `#${process.argv[4] || 'solar'}`;
// os cards já iniciados carregados (cada card carrega a maquete quando chega perto da tela)
const pronto = (p) => p.waitForFunction(() => [...document.querySelectorAll('.cartao[data-iniciado] .carregando')].every((e) => e.classList.contains('pronto')), null, { timeout: 200000 });

(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  for (const [nome, opcoes] of [['cel', devices['iPhone 13']], ['desk', { viewport: { width: 1440, height: 900 } }]]) {
    const ctx = await b.newContext(opcoes);
    const p = await ctx.newPage();
    p.setDefaultTimeout(120000);   // SwiftShader: um quadro pode levar mais de 2 s
    const logs = [];
    p.on('pageerror', (e) => logs.push('ERRO: ' + e.message));
    await p.goto(URL0);
    await pronto(p);
    await p.waitForFunction(() => document.querySelector('.interruptor.pronto'), null, { timeout: 60000 });
    await p.waitForTimeout(1500);
    await p.screenshot({ path: path.join(PASTA, `${nome}-claro.png`) });

    const r = await p.evaluate(() => { const q = document.querySelector('.interruptor').getBoundingClientRect(); return { x: q.x + q.width / 2, y: q.y + q.height / 2 }; });
    if (nome === 'cel') await p.touchscreen.tap(r.x, r.y); else await p.mouse.click(r.x, r.y);
    await p.waitForTimeout(3000);
    console.log(nome, 'tema:', await p.evaluate(() => document.documentElement.dataset.tema), '|', await p.getAttribute('.interruptor', 'aria-label'));
    await p.screenshot({ path: path.join(PASTA, `${nome}-escuro.png`) });

    if (nome === 'cel') {
      await p.evaluate((C) => document.querySelector(C).scrollIntoView({ block: 'center' }), C);
      await p.waitForFunction((C) => document.querySelector(`${C} .carregando`).classList.contains('pronto'), C, { timeout: 200000 });
      await p.waitForTimeout(5000);
      await p.screenshot({ path: path.join(PASTA, 'cel-capa.png') });
      await p.tap(`${C} .abrir`);
      await p.waitForTimeout(9000);
      console.log('cel card aberto: topo', await p.evaluate((C) => Math.round(document.querySelector(C).getBoundingClientRect().top), C),
        'base', await p.evaluate((C) => Math.round(document.querySelector(C).getBoundingClientRect().bottom), C),
        'janela', await p.evaluate(() => innerHeight),
        'painel rola (px):', await p.evaluate((C) => { const e = document.querySelector(`${C} .etapas-dentro`) || document.querySelector(`${C} .etapas`); return e.scrollHeight - e.clientHeight; }, C),
        'barra das fases (px):', await p.evaluate((C) => Math.round(document.querySelector(`${C} .etapas`).getBoundingClientRect().height), C),
        'palco (px):', await p.evaluate((C) => Math.round(document.querySelector(`${C} .palco`).getBoundingClientRect().height), C));
      await p.screenshot({ path: path.join(PASTA, 'cel-aberto.png') });
    }

    await p.reload();
    await pronto(p);
    console.log(nome, 'depois de recarregar:', await p.evaluate(() => document.documentElement.dataset.tema));
    console.log(logs.join('\n') || `${nome}: sem erros na página`);
    await ctx.close();
  }
  await b.close();
})();
