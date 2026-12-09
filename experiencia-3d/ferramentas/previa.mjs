// Gera dist-previa/: o mesmo build, com os modelos embutidos em .js
// (para hospedagens que não servem arquivos .glb). Uso: node ferramentas/previa.mjs
import { readFileSync, writeFileSync, mkdirSync, cpSync, rmSync, existsSync } from 'node:fs';

// arquivo do modelo -> variável global que a experiência procura (glbGlobal em src/projetos)
const MODELOS = { solar: '__solarGLB', 505: '__apto505GLB' };

rmSync('dist-previa', { recursive: true, force: true });
cpSync('dist', 'dist-previa', { recursive: true });
mkdirSync('dist-previa/modelos', { recursive: true });
let tags = '';
for (const [arq, global] of Object.entries(MODELOS)) {
  if (!existsSync(`dist/modelos/${arq}.glb`)) continue;
  const b64 = readFileSync(`dist/modelos/${arq}.glb`).toString('base64');
  writeFileSync(`dist-previa/modelos/${arq}-glb.js`, `window.${global}=${JSON.stringify(b64)};\n`);
  rmSync(`dist-previa/modelos/${arq}.glb`);
  tags += `<script src="./modelos/${arq}-glb.js"></script>\n    `;
}
const html = readFileSync('dist-previa/index.html', 'utf8')
  .replace('<script type="module"', `${tags}<script type="module"`);
writeFileSync('dist-previa/index.html', html);
console.log('dist-previa pronto');
