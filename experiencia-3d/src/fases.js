// Os botões das fases (01 a 07), a contagem e a legenda do celular. Quem manda neles é o vídeo
// da abertura (abertura.js) ou a maquete 3D (experiencia.js), um de cada vez.
export function fasesDoCartao(cartao) {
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
  return {
    botoes,
    // ativo: { 1..7: incluída ou não }; ultima: a fase da legenda (0: nenhuma)
    marca(ativo, ultima) {
      botoes.forEach((b) => b.setAttribute('aria-pressed', String(!!ativo[+b.dataset.cat])));
      contagem.textContent = `${Object.values(ativo).filter(Boolean).length} de 7`;
      const b = botoes.find((x) => +x.dataset.cat === ultima);
      legenda.innerHTML = b
        ? `<span class="num">${b.querySelector('.num').textContent}</span>${b.querySelector('.rotulo').textContent}`
        : 'Fases do projeto';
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
