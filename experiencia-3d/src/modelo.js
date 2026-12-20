// Carregar um .glb comprimido (meshopt) e devolver a geometria em metros.
// Usado pela experiência 3D (a maquete de cada projeto) e pela lâmpada da página inicial.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

const loader = new GLTFLoader();
loader.setMeshoptDecoder(MeshoptDecoder);

// O meshopt guarda as posições comprimidas (inteiros) com a escala no nó. As texturas
// e as máscaras do shader usam metros, então a geometria volta para metros aqui.
export function emMetros(raizGltf) {
  raizGltf.updateMatrixWorld(true);
  // a mesma geometria pode servir a mais de uma peça: cada uma ganha a sua cópia
  // (feita antes de qualquer conversão)
  const malhas = [];
  const vistas = new Set();
  raizGltf.traverse((o) => { if (o.isMesh) malhas.push(o); });
  for (const o of malhas) {
    if (vistas.has(o.geometry)) o.geometry = o.geometry.clone();
    vistas.add(o.geometry);
  }
  malhas.forEach((o) => {
    const g = o.geometry;
    for (const nome of ['position', 'normal']) {
      const a = g.getAttribute(nome);
      if (!a) continue;
      const f = new Float32Array(a.count * 3);
      for (let i = 0; i < a.count; i++) {
        f[i * 3] = a.getX(i); f[i * 3 + 1] = a.getY(i); f[i * 3 + 2] = a.getZ(i);
      }
      g.setAttribute(nome, new THREE.BufferAttribute(f, 3));
    }
    g.applyMatrix4(o.matrixWorld);
    // o .glb vem sem normais (ferramentas/sem-normais.mjs): elas são recalculadas aqui, já em
    // metros. Nas peças suaves, os vértices das quinas vêm separados, então a quina continua viva
    if (!g.getAttribute('normal')) g.computeVertexNormals();
    g.computeBoundingBox();
    g.computeBoundingSphere();
  });
  raizGltf.traverse((o) => {
    if (o === raizGltf) return;
    o.position.set(0, 0, 0);
    o.quaternion.identity();
    o.scale.set(1, 1, 1);
  });
}

// arquivo: caminho relativo à página (modelos/x.glb); global: nome da variável em que a
// prévia hospedada (ferramentas/previa.mjs) embute o mesmo arquivo em base64, para
// servidores que não entregam .glb
export async function carregaModelo(arquivo, global, aoProgredir) {
  const embutido = global && window[global];
  const gltf = embutido
    ? await loader.parseAsync(Uint8Array.from(atob(embutido), (c) => c.charCodeAt(0)).buffer, '')
    : await loader.loadAsync(new URL(arquivo, document.baseURI).href, aoProgredir);
  emMetros(gltf.scene);
  return gltf;
}
