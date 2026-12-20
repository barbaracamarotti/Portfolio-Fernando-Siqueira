// Troca no .glb completo as peças de um .glb parcial (convertido com SO=peca1,peca2): para
// ajustar algumas peças sem esperar a conversão inteira (6 min no Dormitório, 30 s só a cama).
//   SO=cama python -I ferramentas/converter.py dormitorio <dae> /tmp/parcial.glb
//   node ferramentas/troca-pecas.mjs modelo/dormitorio-raw.glb /tmp/parcial.glb modelo/dormitorio-raw.glb
// As peças com o mesmo nome saem do completo; as do parcial entram no fim da cena. TIRA=a,b
// tira também essas (uma peça que foi dividida em outras).
import { NodeIO } from '@gltf-transform/core';
import { mergeDocuments, prune, unpartition } from '@gltf-transform/functions';

const [arqBase, arqParcial, saida] = process.argv.slice(2);
if (!saida) {
  console.error('uso: node ferramentas/troca-pecas.mjs <completo.glb> <parcial.glb> <saida.glb>');
  process.exit(1);
}
const io = new NodeIO();
const base = await io.read(arqBase);
const parcial = await io.read(arqParcial);
const nomes = new Set(parcial.getRoot().listScenes()[0].listChildren().map((n) => n.getName()));
const tira = new Set((process.env.TIRA || '').split(',').filter(Boolean));
const cena = base.getRoot().listScenes()[0];
const trocadas = new Set();
let tiradas = 0;
for (const n of cena.listChildren()) {
  const nome = n.getName();
  if (nomes.has(nome)) { trocadas.add(nome); n.dispose(); } else if (tira.has(nome)) { tiradas++; n.dispose(); }
}
const mapa = mergeDocuments(base, parcial);
for (const s of parcial.getRoot().listScenes()) {
  const nova = mapa.get(s);
  for (const n of nova.listChildren()) { nova.removeChild(n); cena.addChild(n); }
  nova.dispose();
}
await base.transform(prune(), unpartition());
await io.write(saida, base);
const novas = [...nomes].filter((n) => !trocadas.has(n));
console.log(`${trocadas.size} peças trocadas, ${novas.length} novas, ${tiradas} tiradas` +
  (novas.length ? ` (novas: ${novas.join(', ')})` : ''));
