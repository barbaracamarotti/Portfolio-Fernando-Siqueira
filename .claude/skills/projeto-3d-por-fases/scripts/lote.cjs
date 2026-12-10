// Várias variantes de luz numa carga de página só (o SwiftShader leva 1 a 2 min para abrir
// a página; cada variante leva segundos). Usado por lote.sh.
//
// uso: node lote.cjs <url> <pasta> <projeto> <variantes.json>
// variantes.json: [["nome", {"chave": valor, "corX": "#hex", "js:qualquer": "código"}, espera_ms?], ...]
//   cada variante parte da NOITE do projeto (a base é restaurada antes de aplicar a próxima);
//   chaves "js:..." rodam o código com A = window.__<projeto> (para luzes fora da NOITE).
// Foto: pose 7, todas as fases, render escondido, botões ocultos; mesmo tamanho do luz.sh.
const { chromium } = require('playwright');
const fs = require('fs');
(async () => {
  const [url, pasta, id, arq] = process.argv.slice(2);
  const variantes = JSON.parse(fs.readFileSync(arq, 'utf8'));
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: +(process.env.W || 1400), height: +(process.env.H || 788) }, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => console.log('ERRO: ' + e.message));
  await page.goto(url, { waitUntil: 'load' });
  await page.waitForFunction((i) => document.querySelector(`.cartao[data-projeto="${i}"] .carregando`)?.classList.contains('pronto'), id, { timeout: 150000 });
  await page.waitForTimeout(800);
  await page.evaluate((i) => {
    const A = window['__' + i];
    document.querySelectorAll('.comodos').forEach((e) => { e.style.visibility = 'hidden'; });
    A.tudo(true); A.render(0); A.poseN(7);
    window.BASE = {};
    for (const [k, v] of Object.entries(A.NOITE)) window.BASE[k] = v?.isColor ? v.clone() : v;
  }, id);
  await page.waitForTimeout(9000);
  for (const [nome, mud, espera = 6000] of variantes) {
    await page.evaluate(([i, mud]) => {
      const A = window['__' + i];
      for (const [k, v] of Object.entries(window.BASE)) { if (v?.isColor) A.NOITE[k].copy(v); else A.NOITE[k] = v; }
      for (const [k, v] of Object.entries(mud)) {
        if (k.startsWith('js:')) { eval(v); continue; }
        if (A.NOITE[k]?.isColor) A.NOITE[k].set(v); else A.NOITE[k] = v;
      }
      A.camera.position.x += 1e-5;
      if (A.recaptura) A.recaptura();   // os cômodos são fotografados de novo com a luz nova
    }, [id, mud]);
    await page.waitForTimeout(espera);
    const caixa = await page.evaluate((i) => {
      const el = document.querySelector('.palco'); el.scrollIntoView({ block: 'nearest' });
      const r = el.getBoundingClientRect();
      return { x: Math.max(0, r.x), y: Math.max(0, r.y), width: Math.min(r.width, innerWidth), height: Math.min(r.height, innerHeight) };
    }, id);
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${pasta}/${nome}.png`, clip: caixa });
  }
  await browser.close();
})();
