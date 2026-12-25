// Gravação do vídeo da abertura (página com ?debug&grava, usada por ferramentas/grava-abertura.mjs).
// Anda o roteiro quadro a quadro, sem relógio: não importa quanto cada quadro demora a desenhar.
// Diferenças para a maquete ao vivo: sombra do sol com o dobro da resolução, e o reflexo e a luz
// rebatida do cômodo (fotografado de novo a cada poucos quadros) entram aos poucos com as luzes da
// fase 05. Ao vivo eles só mudam depois que tudo para. De dia vale o ambiente neutro: a foto do
// cômodo amarelava a maquete branca.
// O fundo entra depois da cena: um desenho só serve para o tema claro e para o escuro.
import * as THREE from 'three';
import { Pass } from 'postprocessing';
import { roteiro, VOO_RESULTADO } from './roteiro.js';

class FundoDepois extends Pass {
  constructor(largura, altura) {
    super('FundoDepois');
    this.needsSwap = false;
    this.guarda = true;
    const alvo = () => new THREE.WebGLRenderTarget(largura, altura, { type: THREE.HalfFloatType, depthBuffer: false });
    this.cena = alvo();
    this.outra = alvo();
    this.mistura = 1;   // quanto do desenho novo entra; o resto é o desenho anterior
    this.fundo = new THREE.Color();
    this.fullscreenMaterial = new THREE.ShaderMaterial({
      uniforms: { t: { value: null }, tAntes: { value: null }, mistura: { value: 1 }, fundo: { value: this.fundo }, copia: { value: true } },
      vertexShader: 'varying vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 1.0, 1.0); }',
      fragmentShader: `uniform sampler2D t; uniform sampler2D tAntes; uniform float mistura; uniform vec3 fundo; uniform bool copia; varying vec2 vUv;
        void main() { vec4 c = texture2D(t, vUv); gl_FragColor = copia ? mix(texture2D(tAntes, vUv), c, mistura) : vec4(c.rgb + fundo * (1.0 - c.a), 1.0); }`,
      depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.NoBlending,
    });
  }

  setSize(l, a) { this.cena.setSize(l, a); this.outra.setSize(l, a); }

  render(renderer, entrada) {
    const u = this.fullscreenMaterial.uniforms;
    if (this.guarda) {
      [this.cena, this.outra] = [this.outra, this.cena];
      u.t.value = entrada.texture; u.tAntes.value = this.outra.texture; u.mistura.value = this.mistura; u.copia.value = true;
      renderer.setRenderTarget(this.cena);
      renderer.render(this.scene, this.camera);
    }
    u.t.value = this.cena.texture; u.copia.value = false;
    renderer.setRenderTarget(entrada);
    renderer.render(this.scene, this.camera);
  }
}

export function preparaGravacao(c) {
  const { P, scene, renderer, composer, sol, FUNDO, FUNDOS, POSES, estado, fotos, pecas, avanca, fotografa, ambienteNeutro, vaiPara } = c;
  const QPS = 30;
  const { inicio, fim } = roteiro(P.id);
  sol.shadow.mapSize.set(4096, 4096);
  sol.shadow.map?.dispose();
  sol.shadow.map = null;

  const tam = renderer.getDrawingBufferSize(new THREE.Vector2());
  const cena = composer.passes[0];
  const fundo = new FundoDepois(tam.x, tam.y);
  composer.addPass(fundo, 1);
  cena.clearPass.overrideClearColor = new THREE.Color(0, 0, 0);
  cena.clearPass.overrideClearAlpha = 0;

  FUNDO.copy(FUNDOS.claro);
  for (let f = 1; f <= 7; f++) { estado.ativo[f] = false; estado.prog[f] = 0; }
  c.trava();
  vaiPara(POSES[0], 0);

  let i = -1;
  let fotoDe = -1;
  const ACENDE = 0.9;   // segundos para passar do ambiente neutro ao do cômodo, na fase 05
  const fotografaComodos = () => {
    scene.background = FUNDO;
    renderer.shadowMap.needsUpdate = true;
    for (const f of fotos) fotografa(f);
  };
  window.__grava = {
    qps: QPS,
    total: Math.ceil((fim + 0.4) * QPS),
    // anda até o quadro n (começando do zero); diz se ele é diferente do anterior
    anda(n) {
      let mudou = false;
      while (i < n) {
        i++;
        const antes = (i - 1) / QPS;
        const t = i / QPS;
        for (let f = 1; f <= 7; f++) {
          if (inicio[f] > antes && inicio[f] <= t) { estado.ativo[f] = true; vaiPara(POSES[f], ...(f === 7 ? [VOO_RESULTADO] : [])); }
        }
        mudou = avanca(i ? 1 / QPS : 0);
      }
      return mudou;
    },
    // desenha o quadro atual nos temas pedidos; o segundo aproveita a cena já desenhada
    async desenha(temas = ['claro', 'escuro']) {
      // o que está se dissolvendo é desenhado transparente (o alfa vem do uFade)
      for (const p of pecas) {
        for (const m of p.mats) {
          m.userData.transparente ??= m.transparent;
          m.transparent = m.userData.transparente || m.userData.u.uFade.value < 0.999;
        }
      }
      const k = THREE.MathUtils.smoothstep((i / QPS - inicio[5]) / ACENDE, 0, 1);
      const cenaCom = (mistura) => {
        // a intensidade do reflexo é acertada no passo da cena
        avanca(0);
        scene.background = null;
        renderer.shadowMap.needsUpdate = true;
        fundo.mistura = mistura;
        fundo.guarda = cena.enabled = true;
      };
      const outros = composer.passes.slice(2);
      if (k < 1) { ambienteNeutro(); cenaCom(1); }
      if (k > 0 && k < 1) {
        outros.forEach((p) => { p.enabled = false; });
        composer.render(1 / QPS);
        outros.forEach((p) => { p.enabled = true; });
      }
      if (k > 0) {
        // a luz rebatida muda depressa enquanto as luzes acendem; depois, quase nada
        const cada = i / QPS < inicio[5] + 1.4 ? 3 : 10;
        if (k < 1 || fotoDe < 0 || Math.floor(i / cada) !== Math.floor(fotoDe / cada)) { fotografaComodos(); fotoDe = i; }
        cenaCom(k);
      }
      const saida = {};
      for (const tema of temas) {
        fundo.fundo.copy(FUNDOS[tema]);
        composer.render(1 / QPS);
        saida[tema] = await new Promise((r) => { renderer.domElement.toBlob(r, 'image/png'); });
        fundo.guarda = cena.enabled = false;
      }
      return saida;
    },
    estado, c,
  };
}
