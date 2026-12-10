// Gera public/modelos/pendente.glb: só o pendente do Solar, para a lâmpada da abertura.
// A página inicial não carrega mais a maquete; o pendente sozinho tem poucos KB.
// Uso: node ferramentas/pendente.mjs (depois de npm run modelo:solar)
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';

await MeshoptDecoder.ready;
await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const doc = await io.read('public/modelos/solar.glb');
const cena = doc.getRoot().getDefaultScene() || doc.getRoot().listScenes()[0];
for (const no of cena.listChildren()) if (no.getName() !== 'pendente') no.dispose();
await doc.transform(prune());
await io.write('public/modelos/pendente.glb', doc);
console.log('pendente.glb pronto');
