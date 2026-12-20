// Gera src/ltc.js: as tabelas LTC da luz de área (RectAreaLight: fitas de LED, janela) em
// meia precisão e base64. O RectAreaLightTexturesLib do three traz as mesmas tabelas escritas
// como números em texto (247 KB no build); assim ficam 87 KB, e os celulares já usavam
// meia precisão. Rodar de novo só se o three mudar as tabelas: node ferramentas/ltc.mjs
import { readFileSync, writeFileSync } from 'fs';
import { DataUtils } from 'three';

const fonte = readFileSync('node_modules/three/examples/jsm/lights/RectAreaLightTexturesLib.js', 'utf8');
const tabela = (nome) => fonte.match(new RegExp(`const ${nome} = \\[([^\\]]*)\\]`))[1].split(',').map(Number);
const valores = [...tabela('LTC_MAT_1'), ...tabela('LTC_MAT_2')];
if (valores.length !== 2 * 64 * 64 * 4) throw new Error('tabelas LTC com tamanho inesperado');
const meia = Uint16Array.from(valores, (v) => DataUtils.toHalfFloat(v));
const b64 = Buffer.from(meia.buffer).toString('base64');
writeFileSync('src/ltc.js', `// Gerado por ferramentas/ltc.mjs: tabelas LTC da luz de área (64 x 64 x RGBA, duas),
// em meia precisão e base64. Fonte: three/examples/jsm/lights/RectAreaLightTexturesLib.js
// (Heitz, Dupuy, Hill e Neubelt, "Real-Time Polygonal-Light Shading with Linearly Transformed Cosines").
export const LTC = '${b64}';
`);
console.log('src/ltc.js', b64.length, 'caracteres');
