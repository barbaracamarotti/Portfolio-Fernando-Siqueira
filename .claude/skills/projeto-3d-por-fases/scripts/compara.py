"""Junta a referência (render) e a cena numa imagem só, para comparar a olho.

Uso:
  python -I compara.py <referencia.png> <cena.png> <saida.jpg> [pilha|lado|mistura] [largura=1100]

  pilha    referência em cima, cena embaixo (padrão)
  lado     lado a lado
  mistura  as duas a 50% (confere alinhamento de câmera: quinas devem coincidir)

A referência ideal é uma foto da própria página na pose do render com a imagem
do Lumion visível (__solar.render(1)); a cena, a mesma foto com render(0).
Assim as duas têm o mesmo recorte, pixel a pixel. Se a referência for o JPG do
render, ele é recortado em "cover" para o formato da cena.
"""
import sys
import cv2
import numpy as np

ref_p, cena_p, saida = sys.argv[1:4]
modo = sys.argv[4] if len(sys.argv) > 4 else 'pilha'
larg = int(sys.argv[5]) if len(sys.argv) > 5 else 1100
cena = cv2.imread(cena_p)
ref = cv2.imread(ref_p)
H, W = cena.shape[:2]
if ref.shape[:2] != (H, W):
    # recorte "cover" (o mesmo do object-fit: cover da página)
    s = max(W / ref.shape[1], H / ref.shape[0])
    r2 = cv2.resize(ref, (round(ref.shape[1] * s), round(ref.shape[0] * s)), interpolation=cv2.INTER_AREA)
    y0 = (r2.shape[0] - H) // 2
    x0 = (r2.shape[1] - W) // 2
    ref = r2[y0:y0 + H, x0:x0 + W]
if modo == 'mistura':
    out = cv2.addWeighted(ref, 0.5, cena, 0.5, 0)
elif modo == 'lado':
    out = np.hstack([ref, cena])
else:
    out = np.vstack([ref, cena])
k = larg / (out.shape[1] if modo != 'lado' else out.shape[1] / 2)
out = cv2.resize(out, None, fx=k, fy=k, interpolation=cv2.INTER_AREA)
cv2.imwrite(saida, out, [cv2.IMWRITE_JPEG_QUALITY, 88])
print(saida, out.shape[1], 'x', out.shape[0])
