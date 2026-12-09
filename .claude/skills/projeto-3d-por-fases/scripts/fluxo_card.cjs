// Teste do fluxo completo do card, em navegador sem GPU (SwiftShader).
//
// uso: node fluxo_card.cjs [url=http://127.0.0.1:5173/?debug] [pasta das fotos=.]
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

(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const logs = [];
  const p = await b.newPage({ viewport: { width: 1000, height: 640 } });
  p.on('pageerror', (e) => logs.push('ERRO: ' + e.message));
  await p.goto(URL0);
  await p.waitForFunction(() => document.getElementById('carregando').classList.contains('pronto'), null, { timeout: 150000 });
  await p.waitForTimeout(1500);
  const cam = () => p.evaluate(() => { const S = window.__solar; return [...S.camera.position.toArray(), ...S.controls.target.toArray()].map((v) => +v.toFixed(3)); });
  const fases = () => p.evaluate(() => [...document.querySelectorAll('[data-cat]')].map((x) => x.getAttribute('aria-pressed')).join());
  const capa = await cam();
  console.log('capa:', JSON.stringify(capa), 'aberto=', await p.evaluate(() => window.__solar.aberto),
    'inert=', await p.evaluate(() => document.querySelector('.etapas').inert), 'fases=', await fases());

  await p.evaluate(() => document.querySelector('.cartao').scrollIntoView({ block: 'center' }));
  await p.waitForTimeout(500);
  const y0 = await p.evaluate(() => scrollY);
  const r = await p.evaluate(() => { const q = document.getElementById('cena').getBoundingClientRect(); return { x: q.x, y: q.y, w: q.width, h: q.height }; });
  // tempos medidos dentro da página (de fora, o SwiftShader atrasa tudo)
  await p.evaluate(() => {
    window.__solar.controls.addEventListener('end', () => { window.__soltou = performance.now(); });
    const olha = () => { if (window.__solar.volta && !window.__voltou) window.__voltou = performance.now(); requestAnimationFrame(olha); };
    olha();
  });
  await p.mouse.move(r.x + r.w / 2, r.y + r.h / 2);
  await p.mouse.down();
  for (let i = 1; i <= 8; i++) { await p.mouse.move(r.x + r.w / 2 + i * 25, r.y + r.h / 2 + i * 4); await p.waitForTimeout(60); }
  await p.mouse.up();
  await p.mouse.wheel(0, -300);
  await p.waitForTimeout(800);
  console.log('girada:', JSON.stringify(await cam()), '| a roda rolou a página:', (await p.evaluate(() => scrollY)) !== y0);

  await p.waitForFunction(() => window.__solar.volta, null, { timeout: 30000, polling: 20 });
  const atraso = await p.evaluate(() => (window.__voltou - window.__soltou) / 1000);
  console.log('volta começou', atraso.toFixed(1), 's depois de soltar (no navegador real, 5 s; no SwiftShader cada quadro leva ~1,3 s e o timer só dispara entre quadros: 6–7 s)');
  // 18 quadros a 30 qps; no SwiftShader cada quadro demora, então a volta leva mais tempo de relógio
  await p.waitForFunction(() => !window.__solar.volta, null, { timeout: 120000, polling: 50 });
  await p.waitForTimeout(300);
  const depois = await cam();
  const dif = Math.max(...depois.map((v, i) => Math.abs(v - capa[i])));
  console.log('após a volta:', JSON.stringify(depois), dif < 0.02 ? 'OK na pose da capa' : `FORA da pose (dif ${dif})`);

  await p.click('#abrir');
  await p.waitForTimeout(2500);
  console.log('aberto=', await p.evaluate(() => window.__solar.aberto), 'expanded=', await p.getAttribute('#abrir', 'aria-expanded'),
    'inert=', await p.evaluate(() => document.querySelector('.etapas').inert),
    'topo do card:', await p.evaluate(() => Math.round(document.querySelector('.cartao').getBoundingClientRect().top)), 'px');
  await p.screenshot({ path: path.join(PASTA, 'fluxo-aberto.png') });

  await p.click('#montar');
  await p.waitForFunction(() => document.getElementById('render-final').classList.contains('visivel'), null, { timeout: 240000 });
  console.log('montar tudo: render visível; contagem =', await p.textContent('#contagem'));
  await p.waitForTimeout(1600);
  await p.screenshot({ path: path.join(PASTA, 'fluxo-render.png') });

  await p.click('[data-cat="5"]');
  await p.waitForTimeout(600);
  console.log('sem a 05: render visível?', await p.evaluate(() => document.getElementById('render-final').classList.contains('visivel')),
    'fases=', await fases(), 'contagem =', await p.textContent('#contagem'));
  await p.waitForTimeout(3000);
  await p.screenshot({ path: path.join(PASTA, 'fluxo-sem05.png') });

  await p.keyboard.press('Escape');
  await p.waitForTimeout(2500);
  console.log('Esc: aberto=', await p.evaluate(() => window.__solar.aberto), 'fases=', await fases(),
    'foco:', await p.evaluate(() => document.activeElement.id));
  console.log(logs.join('\n') || 'sem erros na página');
  await b.close();
})();
