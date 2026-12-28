// Os botões das fases (01 a 07), a contagem e a legenda do celular. Quem manda neles é o vídeo
// da abertura (abertura.js) ou a maquete 3D (experiencia.js), um de cada vez.
const prontas = new WeakMap();   // os dois usam o mesmo cartão: as peças são criadas uma vez só

export function fasesDoCartao(cartao) {
  if (!prontas.has(cartao)) prontas.set(cartao, cria(cartao));
  return prontas.get(cartao);
}

function cria(cartao) {
  const botoes = [...cartao.querySelectorAll('[data-cat]')];
  const contagem = cartao.querySelector('.contagem');
  // legenda da fase (no celular as fases viram números): a última incluída
  let legenda = cartao.querySelector('.fase-atual');
  if (!legenda) {
    legenda = document.createElement('p');
    legenda.className = 'fase-atual';
    legenda.setAttribute('aria-hidden', 'true');
    cartao.querySelector('.etapas-cabeca').append(legenda);
  }
  const nome = (b) => `<span class="num">${b.querySelector('.num').textContent}</span>${b.querySelector('.rotulo').textContent}`;
  const SEM_FASE = 'Fases do projeto';

  // ---- peças que o vídeo anima sem o JavaScript (trilha.js); fora do vídeo ficam escondidas
  // rolo: os textos da contagem ou da legenda empilhados, um por fase, no lugar do original
  const rolo = (original, classe, textos) => {
    const caixa = document.createElement(original.tagName);
    caixa.className = `rolo ${classe}`;
    caixa.setAttribute('aria-hidden', 'true');
    caixa.innerHTML = `<span class="rolo-tira">${textos.map((t) => `<span>${t}</span>`).join('')}</span>`;
    original.after(caixa);
    return caixa.firstElementChild;
  };
  const rolos = [
    rolo(contagem, 'rolo-contagem', [0, 1, 2, 3, 4, 5, 6, 7].map((n) => `${n} de 7`)),
    rolo(legenda, 'rolo-legenda', [SEM_FASE, ...botoes.map(nome)]),
  ];
  // em cada botão: a linha de progresso e uma cópia dele já marcado, que aparece por cima
  const partes = new Map(botoes.map((b) => {
    const acesa = document.createElement('span');
    acesa.className = 'fase-acesa';
    acesa.setAttribute('aria-hidden', 'true');
    acesa.append(...[...b.children].map((f) => f.cloneNode(true)));
    const linha = document.createElement('span');
    linha.className = 'fase-linha';
    linha.setAttribute('aria-hidden', 'true');
    b.append(acesa, linha);
    return [b, { acesa, linha }];
  }));

  return {
    botoes,
    rolos,
    partes: (b) => partes.get(b),
    // ativo: { 1..7: incluída ou não }; ultima: a fase da legenda (0: nenhuma)
    marca(ativo, ultima) {
      botoes.forEach((b) => b.setAttribute('aria-pressed', String(!!ativo[+b.dataset.cat])));
      contagem.textContent = `${Object.values(ativo).filter(Boolean).length} de 7`;
      const b = botoes.find((x) => +x.dataset.cat === ultima);
      legenda.innerHTML = b ? nome(b) : SEM_FASE;
    },
    // linha de progresso de cada fase (enche enquanto ela se monta)
    progresso(prog) {
      for (const b of botoes) {
        const s = (prog[+b.dataset.cat] || 0).toFixed(3);
        if (b._p !== s) { b._p = s; b.style.setProperty('--p', s); }
      }
    },
  };
}
