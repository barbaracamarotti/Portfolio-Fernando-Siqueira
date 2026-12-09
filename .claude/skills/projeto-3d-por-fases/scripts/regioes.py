"""Tabela de cor por região: cena 3D contra o render, no mesmo enquadramento.

Uso:  python -I regioes.py <cena.png> <referencia.png> <regioes.json>

- cena.png: foto da página/palco na pose do render, com a imagem escondida (__solar.render(0));
- referencia.png: a mesma foto com a imagem visível (__solar.render(1)), ou o JPG do
  render (é recortado em "cover" para o tamanho da cena);
- regioes.json: {"render": [largura, altura], "regioes": {"nome": [x0, y0, x1, y1], ...}}
  em pixels do render original. O script converte para o recorte "cover" da foto,
  então as mesmas regiões servem para qualquer tamanho de palco.

Colunas: RGB médio (render | nosso), luminância Rec.709 (0–255), saturação
(máx − mín dos canais) e as diferenças nosso − render. "tudo" é a imagem inteira.
Meta do Solar: tudo dentro de ±10 em luminância e saturação; regiões grandes
(parede, ripado, roupa de cama) dentro de ±15.
"""
import sys
import json
import cv2
import numpy as np

cena = cv2.imread(sys.argv[1])
ref = cv2.imread(sys.argv[2])
cfg = json.load(open(sys.argv[3]))
RW, RH = cfg['render']
H, W = cena.shape[:2]
s = max(W / RW, H / RH)
ox, oy = (RW * s - W) / 2, (RH * s - H) / 2
if ref.shape[:2] != (H, W):
    r2 = cv2.resize(ref, (round(ref.shape[1] * s * RW / ref.shape[1]), round(ref.shape[0] * s * RH / ref.shape[0])),
                    interpolation=cv2.INTER_AREA)
    ref = r2[round(oy):round(oy) + H, round(ox):round(ox) + W]


def caixa(x0, y0, x1, y1):
    return (max(0, round(x0 * s - ox)), max(0, round(y0 * s - oy)),
            min(W, round(x1 * s - ox)), min(H, round(y1 * s - oy)))


def mede(img, b):
    x0, y0, x1, y1 = b
    c = img[y0:y1, x0:x1].reshape(-1, 3).mean(0)[::-1]        # BGR -> RGB
    lum = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]
    return c, lum, c.max() - c.min()


regs = dict(cfg['regioes'])
print(f"{'região':16s} {'render RGB':>15s} {'nosso RGB':>15s}   lumR lumN  dLum   satR satN  dSat")
erro = 0
for nome, b in list(regs.items()) + [('tudo', None)]:
    bb = (0, 0, W, H) if b is None else caixa(*b)
    if bb[2] - bb[0] < 2 or bb[3] - bb[1] < 2:
        print(f'{nome:16s} fora do enquadramento')
        continue
    cr, lr, sr = mede(ref, bb)
    cn, ln, sn = mede(cena, bb)
    erro += abs(ln - lr) + abs(sn - sr)
    print(f'{nome:16s} {str(cr.astype(int)):>15s} {str(cn.astype(int)):>15s}   {lr:4.0f} {ln:4.0f} {ln - lr:+5.0f}   {sr:4.0f} {sn:4.0f} {sn - sr:+5.0f}')
print(f'soma |dLum| + |dSat| = {erro:.0f}  (menor é melhor; compare entre variantes)')
