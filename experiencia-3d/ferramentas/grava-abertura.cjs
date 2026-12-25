// Grava a montagem automática de cada projeto, quadro a quadro (src/grava.js), em PNG.
// Uso: node ferramentas/grava-abertura.cjs <url> <pasta> [trabalhadores] [projeto-formato ...]
//   <url>: o site servido (de preferência um build à parte: com o servidor de desenvolvimento,
//   salvar um arquivo recarrega a página no meio da gravação)
// Pode ser interrompido: ao rodar de novo, só faz os quadros que faltam. Depois:
// ferramentas/codifica-abertura.sh <pasta>
const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');

const [, , url, pasta, trabalhadores = '4', ...so] = process.argv;
const PAGINAS = { solar: 'solar.html', 505: '505.html', dormitorio: 'dormitorio.html' };
// deitado: palco do computador e do tablet; em pé: celular e tablet em pé. O enquadramento é o
// da maquete ao vivo (fovPara), e a página corta as sobras com object-fit: cover
const FORMATOS = { deitado: [1440, 1080], empe: [768, 1280] };
const PARTES = 4;

const nome = (n) => String(n).padStart(4, '0') + '.png';
const videos = Object.keys(PAGINAS).flatMap((p) => Object.keys(FORMATOS).map((f) => [p, f]))
  .filter(([p, f]) => !so.length || so.includes(`${p}-${f}`));
const fila = Array.from({ length: PARTES }, (_, parte) => videos.map(([p, f]) => ({ p, f, parte }))).flat();

async function grava({ p, f, parte }) {
  const [width, height] = FORMATOS[f];
  const pastas = Object.fromEntries(['claro', 'escuro'].map((t) => [t, path.join(pasta, `${p}-${f}-${t}`)]));
  Object.values(pastas).forEach((d) => fs.mkdirSync(d, { recursive: true }));
  const navegador = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  try {
    const pagina = await navegador.newPage({ viewport: { width, height } });
    pagina.setDefaultTimeout(0);
    pagina.on('pageerror', (e) => console.log(p, f, parte, 'ERRO', e.message));
    await pagina.addInitScript(() => addEventListener('DOMContentLoaded', () => {
      const s = document.createElement('style');
      s.textContent = '.palco{position:fixed!important;inset:0;z-index:99;width:100vw;height:100vh}';
      document.head.append(s);
    }));
    await pagina.goto(`${url}/${PAGINAS[p]}?debug&grava`);
    await pagina.waitForFunction(() => window.__grava, null, { timeout: 180000 });
    const total = await pagina.evaluate(() => window.__grava.total);
    const [de, ate] = [Math.floor((total * parte) / PARTES), Math.floor((total * (parte + 1)) / PARTES)];
    let primeiro = true;
    for (let n = de; n < ate; n++) {
      if (Object.values(pastas).every((d) => fs.existsSync(path.join(d, nome(n))))) { primeiro = true; continue; }
      const r = await pagina.evaluate(async ([q, sempre]) => {
        const g = window.__grava;
        if (!g.anda(q) && !sempre) return null;
        const o = await g.desenha();
        const b64 = (b) => new Promise((k) => { const l = new FileReader(); l.onload = () => k(l.result.split(',')[1]); l.readAsDataURL(b); });
        return { claro: await b64(o.claro), escuro: await b64(o.escuro) };
      }, [n, primeiro]);
      primeiro = false;
      for (const [t, d] of Object.entries(pastas)) {
        const destino = path.join(d, nome(n));
        if (r) {
          fs.writeFileSync(destino + '.tmp', Buffer.from(r[t], 'base64'));
          fs.renameSync(destino + '.tmp', destino);
        } else fs.linkSync(path.join(d, nome(n - 1)), destino);   // nada mudou: o mesmo quadro
      }
    }
    console.log(new Date().toISOString().slice(11, 19), p, f, `parte ${parte + 1}/${PARTES}`, `quadros ${de}-${ate - 1} de ${total}`);
  } finally { await navegador.close(); }
}

Promise.all(Array.from({ length: +trabalhadores }, async () => {
  for (let t = fila.shift(); t; t = fila.shift()) {
    try { await grava(t); } catch (e) {
      console.log('de novo:', t.p, t.f, t.parte + 1, e.message.split('\n')[0]);
      if (!t.repetiu) fila.push({ ...t, repetiu: true });
    }
  }
})).then(() => console.log('FIM'));
