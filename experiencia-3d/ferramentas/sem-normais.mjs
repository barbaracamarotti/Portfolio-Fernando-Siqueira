// Tira as normais do .glb antes da compressão: node ferramentas/sem-normais.mjs <entrada> <saída>
// As peças retas usam sombreamento plano (a normal sai da própria face, no shader) e as
// suaves já vêm com os vértices separados nas quinas (converter.py, smooth_shade): o
// navegador recalcula as normais ao carregar (computeVertexNormals, em src/modelo.js) e
// a imagem fica igual. No 505, o .glb caiu de 2,35 MB para 1,81 MB.
// (A simplificação automática com limite de erro foi testada e descartada: apagava o
// disco aceso dos spots do teto.)
import { NodeIO } from '@gltf-transform/core';
import { prune } from '@gltf-transform/functions';

const [entrada, saida] = process.argv.slice(2);
const io = new NodeIO();
const doc = await io.read(entrada);
let tiradas = 0;
for (const malha of doc.getRoot().listMeshes()) {
  for (const p of malha.listPrimitives()) {
    if (!p.getAttribute('NORMAL')) continue;
    p.setAttribute('NORMAL', null);
    tiradas++;
  }
}
await doc.transform(prune());
await io.write(saida, doc);
console.log(`${saida}: ${tiradas} primitivas sem normais`);
