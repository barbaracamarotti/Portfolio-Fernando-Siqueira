// Teste da página de um projeto (solar.html, 505.html), em navegador sem GPU (SwiftShader).
//
// uso: node fluxo_pagina.cjs [url=http://127.0.0.1:5173/505.html] [pasta das fotos=.]
//
// Confere:
//  - o vídeo da abertura chega ao render e a maquete 3D assume (contagem "7 de 7");
//  - o aviso "não é a versão final" some com o render e volta sem ele;
//  - desligar a 05 esconde o render; um cômodo leva a câmera até ele;
//  - galeria: o visor abre na foto clicada, a seta avança, Esc fecha e o foco volta à foto;
//  - "Ver na maquete" sobe até a maquete;
//  - sem erros na página.
// Leva alguns minutos: o SwiftShader é lento (por isso 1200x760 e tempos longos).
const { chromium } = require('playwright');
const path = require('path');
const URL0 = process.argv[2] || 'http://127.0.0.1:5173/505.html';
const PASTA = process.argv[3] || '.';
const NOME = path.basename(new URL(URL0).pathname, '.html') || 'pagina';

(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const logs = [];
  const p = await b.newPage({ viewport: { width: 1200, height: 760 } });
  p.setDefaultTimeout(150000);   // SwiftShader: um quadro pode levar mais de 2 s
  p.on('pageerror', (e) => logs.push('ERRO: ' + e.message));
  p.on('console', (m) => { if (m.type() === 'error') logs.push('console: ' + m.text()); });
  await p.goto(URL0);
  await p.waitForFunction(() => document.querySelector('.carregando')?.classList.contains('pronto'), null, { timeout: 200000 });
  console.log('maquete carregada; contagem =', await p.textContent('.contagem'));

  // o vídeo da abertura termina no render, e a maquete 3D assume por baixo dele (o vídeo em
  // detalhe é testado em abertura.cjs)
  await p.waitForFunction(() => document.querySelector('.render-final').classList.contains('visivel')
    && document.querySelector('.maquete-pronta') && !document.querySelector('.video-abertura'), null, { timeout: 400000, polling: 500 });
  console.log('montou sozinha até o render; contagem =', await p.textContent('.contagem'));
  await p.waitForTimeout(1500);
  await p.screenshot({ path: path.join(PASTA, `pagina-${NOME}-render.png`) });
  const aviso = () => p.evaluate(() => { const a = document.querySelector('.aviso'); return a ? getComputedStyle(a).opacity : 'sem aviso'; });
  console.log('aviso com o render (opacidade, esperado 0):', await aviso());

  await p.click('[data-cat="5"]');
  await p.waitForTimeout(800);
  console.log('sem a 05: render visível?', await p.evaluate(() => document.querySelector('.render-final').classList.contains('visivel')),
    '| contagem =', await p.textContent('.contagem'));
  await p.waitForTimeout(700);
  console.log('aviso sem o render (opacidade, esperado 1):', await aviso());

  const comodos = await p.$$('.comodos button');
  if (comodos.length > 2) {
    await comodos[2].click();
    await p.waitForTimeout(5000);
    console.log('cômodo:', await comodos[2].textContent(), '| aria-pressed =', await comodos[2].getAttribute('aria-pressed'));
    await p.screenshot({ path: path.join(PASTA, `pagina-${NOME}-comodo.png`) });
  }

  // galeria e visor
  await p.evaluate(() => document.querySelector('#renders').scrollIntoView());
  await p.waitForTimeout(800);
  await p.screenshot({ path: path.join(PASTA, `pagina-${NOME}-galeria.png`) });
  await p.click('a.foto >> nth=1');
  await p.waitForTimeout(1200);
  const aberto = await p.evaluate(() => document.querySelector('.visor').open);
  const c1 = await p.textContent('.visor-conta');
  await p.keyboard.press('ArrowRight');
  await p.waitForTimeout(800);
  const c2 = await p.textContent('.visor-conta');
  await p.screenshot({ path: path.join(PASTA, `pagina-${NOME}-visor.png`) });
  await p.keyboard.press('Escape');
  await p.waitForTimeout(600);
  console.log('visor: aberto =', aberto, '|', c1, '->', c2, '| depois do Esc aberto =', await p.evaluate(() => document.querySelector('.visor').open),
    '| foco:', await p.evaluate(() => document.activeElement.className));

  await p.click('.ver-maquete >> nth=0');
  await p.waitForTimeout(2500);
  console.log('ver na maquete: topo da maquete', await p.evaluate(() => Math.round(document.querySelector('#maquete').getBoundingClientRect().top)), 'px');
  console.log(logs.join('\n') || 'sem erros na página');
  await b.close();
})();
