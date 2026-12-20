// Lâmpada da abertura: o mesmo pendente do Solar (globo leitoso e soquete de bronze),
// pendurado do alto da página, ao lado do nome. Desce com a curva e a duração do
// pendente na etapa 05 (outBack, 1,17 s), acende do mesmo jeito enquanto pousa, e
// depois fica balançando bem de leve; o cursor, ao passar pelo globo, dá um empurrão.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const reduzido = matchMedia('(prefers-reduced-motion: reduce)').matches;
const outBack = (t) => { const c1 = 1.4, c3 = c1 + 1; return 1 + c3 * (t - 1) ** 3 + c1 * (t - 1) ** 2; };
const passo = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

const DESCIDA = 0.45 * 2.6;   // s: a mesma do pendente na etapa 05 (duração relativa × DURACAO[5])
const ACENDE = 0.8;           // s: o globo termina de acender logo depois de pousar
const TAMANHO = 0.62;         // diâmetro do globo em relação ao corpo do nome (≈ altura das maiúsculas)
const PERIODO = 3.2;          // s: balanço do pêndulo

// os mesmos acabamentos do pendente no Solar (main.js: PALETA, ACABAMENTO, EMISSIVOS)
function materialDoPendente(nome) {
  if (nome === 'globo') {
    const m = new THREE.MeshStandardMaterial({ color: '#fbf7ef', roughness: 0.85, emissive: '#ffe6c4', emissiveIntensity: 0 });
    m.envMapIntensity = 0.12;
    // vidro leitoso aceso por dentro: mais claro no meio, mais denso nas bordas
    m.onBeforeCompile = (sh) => {
      sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
  totalEmissiveRadiance *= mix(0.55, 1.22, pow(abs(dot(normalize(normal), normalize(vViewPosition))), 0.8));`);
    };
    return m;
  }
  if (nome === 'bronze') return new THREE.MeshStandardMaterial({ color: '#b97c5e', metalness: 1, roughness: 0.32 });
  return new THREE.MeshStandardMaterial({ color: '#2a2928', roughness: 0.5 });
}

// brilho em volta do globo (no Solar é o bloom): núcleo curto e um halo longo e fraco,
// calculado no shader e com ruído de meio tom, para o degradê não formar anéis no papel
function materialBrilho() {
  return new THREE.ShaderMaterial({
    uniforms: { uLuz: { value: 0 }, uCor: { value: new THREE.Color(1, 0.84, 0.64) } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec2 vUv; uniform float uLuz; uniform vec3 uCor;
void main() {
  float r = length(vUv - 0.5) * 2.0;
  float a = min(1.0, 0.9 * exp(-r * r * 30.0) + 0.42 * exp(-r * 4.6)) * pow(max(0.0, 1.0 - r * r), 2.0) * uLuz;
  a += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;
  gl_FragColor = vec4(uCor, clamp(a, 0.0, 1.0));
}`,
    transparent: true, depthWrite: false, toneMapped: false,
  });
}

export function iniciaLampada({ canvas, cabeca, nome, pendente }) {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.setClearColor(0x000000, 0);

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.5;
  const ceu = new THREE.HemisphereLight('#fbf6f0', '#cdbfb1', 0.7);
  scene.add(ceu);
  const chave = new THREE.DirectionalLight('#fff3e6', 1.3);
  chave.position.set(-1.2, 1.6, 2.4);
  scene.add(chave);

  // peças já em metros (main.js), recentradas no globo; o clone traz as matrizes antigas
  pendente.updateMatrixWorld(true);
  let globo = null;
  let soquete = null;
  pendente.traverse((o) => {
    if (!o.isMesh) return;
    const papel = o.material.name;
    o.material = materialDoPendente(papel);
    if (papel === 'globo') globo = o;
    else if (papel === 'bronze') soquete = o;
    // a canopla preta do modelo (presa no armário) sai: aqui o fio sobe até o alto da página
    else o.visible = false;
  });
  const caixaGlobo = new THREE.Box3().setFromObject(globo || pendente);
  const centro = caixaGlobo.getCenter(new THREE.Vector3());
  const raio = (caixaGlobo.max.y - caixaGlobo.min.y) / 2;
  const caixa = new THREE.Box3().setFromObject(soquete || pendente);
  pendente.position.sub(centro);
  const topo = caixa.max.y - centro.y - 0.002;    // topo do soquete acima do centro do globo

  const corpo = new THREE.Group();
  corpo.add(pendente);
  // fio: sobe do pendente até acima da página
  const fio = new THREE.Mesh(new THREE.CylinderGeometry(0.0028, 0.0028, 1, 10).translate(0, 0.5, 0), materialDoPendente('preto'));
  const balanco = new THREE.Group();           // pivô do pêndulo, no ponto de onde o fio pende
  balanco.add(corpo, fio);
  scene.add(balanco);

  // luz do globo no soquete e no fio
  const luz = new THREE.PointLight('#ffc994', 0, 0.6, 2);
  corpo.add(luz);
  const brilho = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), materialBrilho());
  brilho.renderOrder = -1;
  corpo.add(brilho);

  const camera = new THREE.PerspectiveCamera(14, 1, 0.05, 60);
  const lay = { k: 1, gx: 0, gy: 0, ancora: 1, queda: 1, w: 1, h: 1 };

  // posição e tamanho do globo vêm do nome: ao lado da linha mais longa, na altura de "Siqueira"
  function enquadra() {
    const rc = cabeca.getBoundingClientRect();
    const linhas = [...nome.children].map((l) => l.getBoundingClientRect());
    const fonte = parseFloat(getComputedStyle(nome).fontSize);
    const D = fonte * TAMANHO;
    const direita = Math.max(...linhas.map((r) => r.right)) - rc.left;
    const ref = linhas[linhas.length - 1];
    const gx = Math.min(direita + D * 1.05, rc.width - D * 0.75);
    const gy = ref.top - rc.top + ref.height * 0.52;
    const R = D * 3.6;
    const x0 = Math.max(0, gx - R);
    const x1 = Math.min(rc.width, gx + R);
    const w = Math.max(2, x1 - x0);
    const h = Math.max(2, Math.min(rc.height, gy + R));
    Object.assign(canvas.style, { left: `${x0}px`, top: '0px', width: `${w}px`, height: `${h}px` });
    renderer.setSize(w, h, false);

    const k = D / (2 * raio);                 // px por metro no plano do globo
    const cx = gx - x0;                       // globo dentro do canvas
    const fullW = 2 * Math.max(cx, w - cx);
    const fullH = 2 * Math.max(gy, h - gy);
    const fov = THREE.MathUtils.degToRad(camera.fov);
    const dist = fullH / (2 * k * Math.tan(fov / 2));
    camera.aspect = fullW / fullH;
    // globo no eixo óptico (sem distorção de perspectiva), quadro deslocado até o canvas
    camera.setViewOffset(fullW, fullH, fullW / 2 - cx, fullH / 2 - gy, w, h);
    camera.position.set(0, 0, dist);
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();
    Object.assign(lay, { k, gx, gy, w, h, x0, D });
    Object.assign(botao.style, { left: `${gx - D * 0.65}px`, top: `${gy - D * 0.65}px`, width: `${D * 1.3}px`, height: `${D * 1.3}px` });
    poeDica(gx, gy, D, rc.width);
    // o fio pende de um ponto acima da página
    lay.ancora = gy / k + 0.25;
    lay.queda = gy / k + raio * 2.5;          // começa logo acima da borda
    balanco.position.y = lay.ancora;
    brilho.scale.setScalar(2 * R / k * 0.98);
    brilho.position.set(0, 0, -raio * 1.3);
    desenha(true);
  }

  // ------------------------------------------------------------ movimento
  let inicio = null;           // relógio da descida (s)
  let theta = 0;               // ângulo do pêndulo
  let omega = 0;
  let tempo = 0;
  let visivel = true;
  let ultimo = performance.now();
  const w0 = (2 * Math.PI) / PERIODO;

  // aviso ao lado do globo, com uma linha de chamada até ele (como uma nota de prancha): quem
  // não sabe que a lâmpada é um interruptor fica sabendo que apagá-la liga o modo noturno.
  // À direita do globo (à esquerda está o nome; embaixo, a cota); em duas linhas se a tela é
  // estreita; embaixo só se nem assim couber
  const dica = document.getElementById('dica-luz');
  function poeDica(gx, gy, D, largura) {
    if (!dica) return;
    const chamada = Math.max(12, D * 0.3);
    const x = gx + D * 0.58 + chamada;
    dica.classList.remove('duas-linhas', 'embaixo');
    if (x + dica.offsetWidth > largura - 8) dica.classList.add('duas-linhas');
    if (x + dica.offsetWidth > largura - 8) {
      dica.classList.add('embaixo');
      const xb = Math.max(8, Math.min(gx - 10, largura - dica.offsetWidth - 8));
      Object.assign(dica.style, { left: `${xb}px`, top: `${gy + D * 0.62 + chamada}px` });
      dica.style.setProperty('--x', `${gx - xb}px`);
    } else {
      Object.assign(dica.style, { left: `${x}px`, top: `${gy - dica.offsetHeight / 2}px` });
    }
    dica.style.setProperty('--chamada', `${chamada}px`);
  }

  // interruptor: tocar no globo apaga a luz e a página passa para o tema escuro
  let ligada = document.documentElement.dataset.tema !== 'escuro';
  let nivel = ligada ? 1 : 0;
  const botao = document.createElement('button');
  botao.type = 'button';
  botao.className = 'interruptor';
  const rotula = () => {
    botao.setAttribute('aria-pressed', String(ligada));
    botao.setAttribute('aria-label', ligada ? 'Apagar a luz (tema escuro)' : 'Acender a luz (tema claro)');
    if (dica) {
      dica.querySelector('.dica-acao').textContent = ligada ? 'Apague a luz' : 'Acenda a luz';
      dica.querySelector('.dica-modo').textContent = ligada ? 'modo noturno' : 'modo claro';
    }
  };
  rotula();
  cabeca.appendChild(botao);
  botao.addEventListener('click', () => {
    ligada = !ligada;
    rotula();
    const tema = ligada ? 'claro' : 'escuro';
    document.documentElement.dataset.tema = tema;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', ligada ? '#ebe6e1' : '#1b1918');
    try { localStorage.setItem('tema', tema); } catch (e) { /* sem armazenamento */ }
    document.dispatchEvent(new CustomEvent('tema', { detail: tema }));
    if (!reduzido) omega = THREE.MathUtils.clamp(omega + 0.09, -0.14, 0.14);   // o toque balança a lâmpada
  });

  function estado(t) {
    // t: segundos desde o começo da descida
    const d = Math.min(1, t / DESCIDA);
    const e = outBack(d);
    const aceso = passo(0.3 * DESCIDA, DESCIDA + ACENDE, t);
    return { y: (1 - e) * lay.queda, aceso };
  }

  function desenha(forcado = false) {
    const t = reduzido ? 99 : (inicio === null ? -1 : tempo - inicio);
    const s = t < 0 ? { y: lay.queda, aceso: 0 } : estado(t);
    s.aceso *= nivel;
    // apagada, no tema escuro, a sala escurece e o globo fica fosco
    ceu.intensity = 0.7 * (0.35 + 0.65 * nivel);
    chave.intensity = 1.3 * (0.35 + 0.65 * nivel);
    scene.environmentIntensity = 0.5 * (0.4 + 0.6 * nivel);
    botao.style.transform = `translateX(${(Math.sin(theta) * lay.ancora * lay.k).toFixed(1)}px)`;
    botao.classList.toggle('pronto', t > DESCIDA);
    dica?.classList.toggle('visivel', t > DESCIDA + 0.5);
    corpo.position.y = -lay.ancora + s.y;
    const pontaFio = corpo.position.y + topo;
    fio.position.y = pontaFio;
    fio.scale.y = Math.max(0.0001, -pontaFio);
    balanco.rotation.z = theta;
    const g = globo && globo.material;
    if (g) g.emissiveIntensity = 1.25 * s.aceso;
    luz.intensity = 0.3 * s.aceso;
    brilho.material.uniforms.uLuz.value = 0.62 * s.aceso;
    cabeca.style.setProperty('--luz', s.aceso.toFixed(3));
    if (visivel || forcado) renderer.render(scene, camera);
  }

  function quadro(agora) {
    const dt = Math.min(0.05, (agora - ultimo) / 1000);
    ultimo = agora;
    tempo += dt;
    nivel += ((ligada ? 1 : 0) - nivel) * (reduzido ? 1 : Math.min(1, dt * 5));
    if (!reduzido) {
      // pêndulo amortecido, com um sopro de ar quase imperceptível
      const ar = 0.0018 * Math.sin(0.9 * w0 * tempo) + 0.0022 * Math.sin(0.37 * w0 * tempo + 1.3);
      const pousado = inicio !== null && tempo - inicio > DESCIDA * 0.8 ? 1 : 0;
      omega += (-w0 * w0 * theta - 2 * 0.07 * w0 * omega + ar * w0 * w0 * pousado) * dt;
      theta = THREE.MathUtils.clamp(theta + omega * dt, -0.08, 0.08);
    }
    desenha();
    requestAnimationFrame(quadro);
  }

  // empurrão: o cursor atravessando o globo
  if (!reduzido) {
    addEventListener('pointermove', (e) => {
      if (inicio === null || tempo - inicio < DESCIDA || e.pointerType === 'touch') return;
      const r = canvas.getBoundingClientRect();
      const L = lay.ancora;
      const gx = r.left + (lay.gx - lay.x0) + Math.sin(theta) * L * lay.k;
      const gy = r.top + lay.gy;
      if (Math.hypot(e.clientX - gx, e.clientY - gy) > lay.D * 0.75) return;
      const v = (THREE.MathUtils.clamp(e.movementX, -30, 30) * 60) / lay.k;   // m/s do cursor
      omega = THREE.MathUtils.clamp(omega + (0.05 * v) / L, -0.14, 0.14);
    }, { passive: true });
  }

  new ResizeObserver(enquadra).observe(cabeca);
  if (document.fonts) document.fonts.ready.then(enquadra);
  new IntersectionObserver(([en]) => { visivel = en.isIntersecting; }).observe(cabeca);
  enquadra();
  requestAnimationFrame((t) => { ultimo = t; quadro(t); });

  if (new URLSearchParams(location.search).has('debug')) window.__lampada = { THREE: { Vector3: THREE.Vector3, Color: THREE.Color, MathUtils: THREE.MathUtils }, scene, camera, corpo, fio, balanco, lay, globo, pendente, renderer, raio, topo, centro };
  return {
    // começa a descer (chamado quando a maquete do card já está pronta, para não engasgar)
    desce() { if (inicio === null) inicio = tempo; },
  };
}
