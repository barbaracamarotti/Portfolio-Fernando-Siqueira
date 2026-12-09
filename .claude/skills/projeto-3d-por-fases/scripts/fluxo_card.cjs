// Teste do fluxo completo do card, em navegador sem GPU (SwiftShader).
//
// uso: node fluxo_card.cjs [url=http://127.0.0.1:5173/?debug] [pasta das fotos=.] [projeto=solar]
//   o projeto é o data-projeto do card (solar, apto505...); a API de calibração é window.__<projeto>
//
// Confere:
//  - capa: maquete pronta, painel inerte, roda do mouse rola a página (não aproxima);
//  - girar arrastando e, 5 s depois, a volta em 18 quadros até a pose da capa;
//  - abrir: card no topo da tela, fases ativas;
//  - "Montar tudo" até o render aparecer ("7 de 7");
//  - desligar a 05 esconde o render;
//  - Esc fecha, a maquete volta pronta e o foco volta para "Abrir projeto".
// Leva alguns minutos: o SwiftShader é lento (por isso 1000x640 e tempos longos).
const { chromium } = require('playwright');
const path = require('path');
const URL0 = process.argv[2] || 'http://127.0.0.1:5173/?debug';
const PASTA = process.argv[3] || '.';
const ID = process.argv[4] || 'solar';
const C = `#${ID}`;

(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const logs = [];
  const p = await b.newPage({ viewport: { width: 1000, height: 640 } });
  p.setDefaultTimeout(120000);   // SwiftShader: um quadro pode levar mais de 2 s
  p.on('pageerror', (e) => logs.push('ERRO: ' + e.message));
  await p.goto(URL0);
  // os cards carregam a maquete quando chegam perto da tela
  await p.evaluate((C) => document.querySelector(C).scrollIntoView({ block: 'center' }), C);
  await p.waitForFunction((C) => document.querySelector(`${C} .carregando`).classList.contains('pronto'), C, { timeout: 150000 });
  await p.evaluate((id) => { window.S = window['__' + id]; }, ID);
  await p.waitForTimeout(1500);
  const cam = () => p.evaluate(() => { const S = window.S; return [...S.camera.position.toArray(), ...S.controls.target.toArray()].map((v) => +v.toFixed(3)); });
  const fases = () => p.evaluate((C) => [...document.querySelectorAll(`${C} [data-cat]`)].map((x) => x.getAttribute('aria-pressed')).join(), C);
  const capa = await cam();
  console.log('capa:', JSON.stringify(capa), 'aberto=', await p.evaluate(() => window.S.aberto),
    'inert=', await p.evaluate((C) => document.querySelector(`${C} .etapas`).inert, C), 'fases=', await fases());

  await p.evaluate((C) => document.querySelector(C).scrollIntoView({ block: 'center' }), C);
  await p.waitForTimeout(500);
  const y0 = await p.evaluate(() => scrollY);
  const r = await p.evaluate((C) => { const q = document.querySelector(`${C} .cena`).getBoundingClientRect(); return { x: q.x, y: q.y, w: q.width, h: q.height }; }, C);
  // tempos medidos dentro da página (de fora, o SwiftShader atrasa tudo)
  await p.evaluate(() => {
    window.S.controls.addEventListener('end', () => { window.__soltou = performance.now(); });
    const olha = () => { if (window.S.volta && !window.__voltou) window.__voltou = performance.now(); requestAnimationFrame(olha); };
    olha();
  });
  await p.mouse.move(r.x + r.w / 2, r.y + r.h / 2);
  await p.mouse.down();
  for (let i = 1; i <= 8; i++) { await p.mouse.move(r.x + r.w / 2 + i * 25, r.y + r.h / 2 + i * 4); await p.waitForTimeout(60); }
  await p.mouse.up();
  await p.mouse.wheel(0, -300);
  await p.waitForTimeout(800);
  console.log('girada:', JSON.stringify(await cam()), '| a roda rolou a página:', (await p.evaluate(() => scrollY)) !== y0);

  await p.waitForFunction(() => window.S.volta, null, { timeout: 30000, polling: 20 });
  const atraso = await p.evaluate(() => (window.__voltou - window.__soltou) / 1000);
  console.log('volta começou', atraso.toFixed(1), 's depois de soltar (no navegador real, 5 s; no SwiftShader cada quadro leva ~1,3 s e o timer só dispara entre quadros: 6–7 s)');
  // 18 quadros a 30 qps; no SwiftShader cada quadro demora, então a volta leva mais tempo de relógio
  await p.waitForFunction(() => !window.S.volta, null, { timeout: 120000, polling: 50 });
  await p.waitForTimeout(300);
  const depois = await cam();
  const dif = Math.max(...depois.map((v, i) => Math.abs(v - capa[i])));
  console.log('após a volta:', JSON.stringify(depois), dif < 0.02 ? 'OK na pose da capa' : `FORA da pose (dif ${dif})`);

  await p.click(`${C} .abrir`);
  await p.waitForTimeout(2500);
  console.log('aberto=', await p.evaluate(() => window.S.aberto), 'expanded=', await p.getAttribute(`${C} .abrir`, 'aria-expanded'),
    'inert=', await p.evaluate((C) => document.querySelector(`${C} .etapas`).inert, C),
    'topo do card:', await p.evaluate((C) => Math.round(document.querySelector(C).getBoundingClientRect().top), C), 'px');
  await p.screenshot({ path: path.join(PASTA, `fluxo-${ID}-aberto.png`) });

  await p.click(`${C} .montar`);
  await p.waitForFunction((C) => document.querySelector(`${C} .render-final`).classList.contains('visivel'), C, { timeout: 240000 });
  console.log('montar tudo: render visível; contagem =', await p.textContent(`${C} .contagem`));
  await p.waitForTimeout(1600);
  await p.screenshot({ path: path.join(PASTA, `fluxo-${ID}-render.png`) });

  await p.click(`${C} [data-cat="5"]`);
  await p.waitForTimeout(600);
  console.log('sem a 05: render visível?', await p.evaluate((C) => document.querySelector(`${C} .render-final`).classList.contains('visivel'), C),
    'fases=', await fases(), 'contagem =', await p.textContent(`${C} .contagem`));
  await p.waitForTimeout(3000);
  await p.screenshot({ path: path.join(PASTA, `fluxo-${ID}-sem05.png`) });

  await p.keyboard.press('Escape');
  await p.waitForTimeout(2500);
  console.log('Esc: aberto=', await p.evaluate(() => window.S.aberto), 'fases=', await fases(),
    'foco:', await p.evaluate(() => document.activeElement.className + ' em #' + document.activeElement.closest('.cartao')?.id));
  console.log(logs.join('\n') || 'sem erros na página');
  await b.close();
})();
