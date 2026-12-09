// Foto da experiência com Playwright + SwiftShader (WebGL sem GPU).
//
// uso: node foto.cjs <url> <saida.png> [js antes da foto] [espera ms] [largura] [altura]
//   ELEMENTO='#solar .palco' node foto.cjs ...   -> fotografa só esse elemento (palco do card)
//   CARTAO=apto505 node foto.cjs ...             -> espera esse card carregar (padrão: solar)
//
// Exemplos (servidor em http://127.0.0.1:5173, ?debug expõe window.__<id> de cada projeto,
// ?aberto abre o projeto principal e ?aberto=<id> abre o card desse projeto):
//   node foto.cjs 'http://127.0.0.1:5173/?debug&aberto' cena.png \
//     '__solar.tudo(true); __solar.render(0); __solar.poseN(7);' 14000 1400 788
//   node foto.cjs 'http://127.0.0.1:5173/?debug&aberto' perto.png \
//     '__solar.tudo(true); __solar.render(0); __solar.pose([0.55,1.1,0.4],[0.917,1.02,0.735],45);'
//
// SwiftShader é lento: espere 10–15 s depois de mudar fase ou luz (o amortecimento e as
// transições contam quadros). Rode de uma pasta onde require('playwright') funcione
// (na sessão em nuvem, qualquer pasta; localmente, experiencia-3d/ com playwright instalado).
const { chromium } = require('playwright');

(async () => {
  const [url, saida, js = '', espera = '2500', w = '1400', h = '788'] = process.argv.slice(2);
  if (!url || !saida) { console.error('uso: node foto.cjs <url> <saida.png> [js] [espera ms] [largura] [altura]'); process.exit(1); }
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: +w, height: +h }, deviceScaleFactor: 1 });
  const logs = [];
  page.on('console', (m) => logs.push(m.type() + ': ' + m.text()));
  page.on('pageerror', (e) => logs.push('ERRO: ' + e.message));
  await page.goto(url, { waitUntil: 'load' });
  const cartao = process.env.CARTAO || 'solar';
  await page.waitForFunction((id) => document.querySelector(`.cartao[data-projeto="${id}"] .carregando`)?.classList.contains('pronto'), cartao, { timeout: 150000 })
    .catch(() => logs.push(`aviso: o card ${cartao} não terminou de carregar`));
  if (js) { await page.waitForTimeout(800); await page.evaluate(js); }
  await page.waitForTimeout(+espera);
  if (process.env.ELEMENTO) {
    // recorte pela caixa do elemento (o screenshot de elemento espera ele ficar "estável",
    // o que com SwiftShader pode não acontecer a tempo)
    const caixa = await page.evaluate((sel) => {
      const el = document.querySelector(sel);
      el.scrollIntoView({ block: 'nearest' });
      const r = el.getBoundingClientRect();
      return { x: Math.max(0, r.x), y: Math.max(0, r.y), width: Math.min(r.width, innerWidth), height: Math.min(r.height, innerHeight) };
    }, process.env.ELEMENTO);
    await page.waitForTimeout(500);
    await page.screenshot({ path: saida, clip: caixa });
  } else await page.screenshot({ path: saida });
  const util = logs.filter((l) => !l.includes('GPU stall') && !l.includes('[vite]'));
  if (util.length) console.log(util.slice(0, 15).join('\n'));
  await browser.close();
})();
