// Roteiro da montagem automática, em segundos: quando cada fase começa e quanto dura. Vale para
// o vídeo da abertura (ferramentas/grava-abertura.mjs), para as fases que acompanham o vídeo
// (abertura.js) e para a maquete 3D (experiencia.js), que assume do ponto em que o vídeo está.
export const DURACAO = {
  solar: { 1: 2.6, 2: 3.4, 3: 2.6, 4: 2.0, 5: 2.6, 6: 2.6, 7: 0.1 },
  apto505: { 1: 2.8, 2: 3.6, 3: 2.8, 4: 2.6, 5: 2.6, 6: 3.0, 7: 0.1 },
  dormitorio: { 1: 2.6, 2: 3.2, 3: 2.6, 4: 2.4, 5: 2.6, 6: 3.0, 7: 0.1 },
};
export const PAUSA = 0.9;        // entre o fim de uma fase e o começo da outra
export const COMECO = 0.7;       // a planta vazia, antes da fase 01
export const VOO = 2.2;          // a câmera indo para a vista da fase
export const VOO_RESULTADO = 2.6;

// { inicio: { 1..7 }, fim }: o fim é a câmera parada no ângulo do render, tudo montado
export function roteiro(id) {
  const d = DURACAO[id];
  const inicio = {};
  let t = COMECO;
  for (let c = 1; c <= 6; c++) { inicio[c] = t; t += d[c] + PAUSA; }
  inicio[7] = t;
  return { duracao: d, inicio, fim: t + VOO_RESULTADO };
}

// progresso (0 a 1) das fases 1 a 6 e a fase atual no instante t
export function noInstante(id, t) {
  const { duracao, inicio } = roteiro(id);
  const prog = {};
  let fase = 0;
  for (let c = 1; c <= 6; c++) {
    prog[c] = Math.min(1, Math.max(0, (t - inicio[c]) / duracao[c]));
    if (t >= inicio[c]) fase = c;
  }
  if (t >= inicio[7]) fase = 7;
  return { prog, fase };
}
