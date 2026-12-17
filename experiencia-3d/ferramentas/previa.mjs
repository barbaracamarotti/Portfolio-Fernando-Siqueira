// Gera dist-previa/: o mesmo build, com os modelos embutidos em .js
// (para hospedagens que não servem arquivos .glb). Uso: node ferramentas/previa.mjs
import { readFileSync, writeFileSync, mkdirSync, cpSync, rmSync, existsSync } from 'node:fs';

// modelo -> variável global que a página procura (glbGlobal em src/projetos; pendente em main.js)
// e a página que usa cada um
const MODELOS = {
  pendente: { global: '__pendenteGLB', pagina: 'index.html' },
  solar: { global: '__solarGLB', pagina: 'solar.html' },
  505: { global: '__apto505GLB', pagina: '505.html' },
  dormitorio: { global: '__dormitorioGLB', pagina: 'dormitorio.html' },
};

rmSync('dist-previa', { recursive: true, force: true });
cpSync('dist', 'dist-previa', { recursive: true });
mkdirSync('dist-previa/modelos', { recursive: true });
for (const [arq, { global, pagina }] of Object.entries(MODELOS)) {
  if (!existsSync(`dist/modelos/${arq}.glb`)) continue;
  const b64 = readFileSync(`dist/modelos/${arq}.glb`).toString('base64');
  writeFileSync(`dist-previa/modelos/${arq}-glb.js`, `window.${global}=${JSON.stringify(b64)};\n`);
  rmSync(`dist-previa/modelos/${arq}.glb`);
  const caminho = `dist-previa/${pagina}`;
  const html = readFileSync(caminho, 'utf8')
    .replace('<script type="module"', `<script src="./modelos/${arq}-glb.js"></script>\n    <script type="module"`);
  writeFileSync(caminho, html);
}
console.log('dist-previa pronto');
