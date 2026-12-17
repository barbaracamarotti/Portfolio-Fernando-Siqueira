// Quanto custa um quadro da maquete: chamadas de desenho, triângulos e programas de shader,
// e cada passada (cena, sombra, oclusão, fotos dos cômodos) de um quadro parado na pose 7.
//
// uso: node desempenho.cjs [url=http://127.0.0.1:5173/505.html?debug] [espera ms=70000]
//
// A espera deixa terminar as fotos dos cômodos (no SwiftShader, cada uma leva segundos).
// O tempo do SwiftShader serve só para comparar variantes; as chamadas e os triângulos
// valem para qualquer placa de vídeo. Referência do 505 (dez/2026), em dois quadros:
// cerca de 350 chamadas e 290 mil triângulos (eram 1.416 e 1,55 milhão, com a sombra
// refeita a cada desenho e a oclusão desenhando a cena de novo); acima disso, procure a
// passada que se repete.
const { chromium } = require('playwright');
(async () => {
  const url = process.argv[2] || 'http://127.0.0.1:5173/505.html?debug';
  const espera = +(process.argv[3] || 70000);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 1100, height: 700 }, deviceScaleFactor: 1 });
  p.setDefaultTimeout(300000);
  p.on('pageerror', (e) => console.log('ERRO: ' + e.message));
  await p.goto(url, { waitUntil: 'load' });
  await p.waitForFunction(() => document.querySelector('.carregando')?.classList.contains('pronto'));
  await p.evaluate(() => { const A = Object.keys(window).filter((k) => k.startsWith('__')).map((k) => window[k]).find((a) => a && a.tudo); A.tudo(); A.poseN(7); A.render(0); });
  await p.waitForTimeout(espera);
  const r = await p.evaluate(async () => {
    const A = Object.keys(window).filter((k) => k.startsWith('__')).map((k) => window[k]).find((a) => a && a.tudo);
    const R = A.ctx.renderer; const passadas = {};
    const soma = (k, c, t) => { const q = passadas[k] || (passadas[k] = [0, 0, 0]); q[0]++; q[1] += c; q[2] += t; };
    const orig = R.render.bind(R); const sm = R.shadowMap; const smOrig = sm.render.bind(sm);
    R.info.autoReset = false; R.info.reset();
    R.render = (sc, cam) => {
      const c0 = R.info.render.calls, t0 = R.info.render.triangles; orig(sc, cam);
      const rt = R.getRenderTarget();
      soma(`${sc.type} ${cam.type} ${rt ? rt.width + 'x' + rt.height : 'tela'}`, R.info.render.calls - c0, R.info.render.triangles - t0);
    };
    sm.render = (l, sc, cam) => { const c0 = R.info.render.calls, t0 = R.info.render.triangles; smOrig(l, sc, cam); soma('mapa de sombra', R.info.render.calls - c0, R.info.render.triangles - t0); };
    A.ctx.redesenha();
    await new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(res)));
    R.render = orig; sm.render = smOrig;
    const total = { chamadas: R.info.render.calls, triangulos: R.info.render.triangles, programas: R.info.programs.length };
    R.info.autoReset = true;
    // tempo entre quadros redesenhando sempre (mediana de 12)
    const ts = [];
    await new Promise((res) => { let n = 0; const f = (t) => { ts.push(t); A.ctx.redesenha(); if (++n < 14) requestAnimationFrame(f); else res(); }; requestAnimationFrame(f); });
    const d = ts.slice(2).map((t, i) => t - ts[i + 1]).sort((a, b) => a - b);
    return { total, ms: Math.round(d[d.length >> 1]), passadas: Object.entries(passadas).filter(([, v]) => v[2] > 100) };
  });
  console.log('dois quadros:', JSON.stringify(r.total), '| quadro no SwiftShader:', r.ms, 'ms');
  for (const [k, [n, c, t]] of r.passadas) console.log(`  ${n}x ${k}: ${c} chamadas, ${t} triângulos`);
  await b.close();
})();
