// Gera dist-previa/: o mesmo build, com o modelo embutido em um .js
// (para hospedagens que não servem arquivos .glb). Uso: node ferramentas/previa.mjs
import { readFileSync, writeFileSync, mkdirSync, cpSync, rmSync } from 'node:fs';

rmSync('dist-previa', { recursive: true, force: true });
cpSync('dist', 'dist-previa', { recursive: true });
const b64 = readFileSync('dist/modelos/solar.glb').toString('base64');
mkdirSync('dist-previa/modelos', { recursive: true });
writeFileSync('dist-previa/modelos/solar-glb.js', `window.__solarGLB=${JSON.stringify(b64)};\n`);
rmSync('dist-previa/modelos/solar.glb');
const html = readFileSync('dist-previa/index.html', 'utf8')
  .replace('<script type="module"', '<script src="./modelos/solar-glb.js"></script>\n    <script type="module"');
writeFileSync('dist-previa/index.html', html);
console.log('dist-previa pronto');
