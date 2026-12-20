# Renders do Lumion para a web, em WebP e sem metadados (o WebP do Pillow não grava EXIF).
#
# Galeria: três larguras de cada render, para o navegador escolher pela tela
#   python3 ferramentas/renders.py galeria public/renders/505 01=/caminho/1.jpg 15=/caminho/15.jpg:planta
#   -> 01-p.webp (800 px), 01-m.webp (1280 px), 01-g.webp (1920 px, também a do visor ampliado)
#   ":planta" recorta a planta humanizada no desenho (ela vem num fundo branco largo), com 6%
#   de margem; ":recorte=x0,y0,x1,y1" recorta numa caixa exata, em pixels do original
#   (a planta do Dormitório: 19=/caminho/19.jpg:recorte=1082,114,4906,3289).
#
# Render do resultado (o que aparece por cima da maquete na fase 07), em 2576 px:
#   python3 ferramentas/renders.py final public/renders/505-05.webp /caminho/5.jpg
#
# Qualidade: WebP 85 dá o mesmo erro (PSNR contra o original) que o JPEG 80 de antes com
# 45 a 60% do tamanho; nas miniaturas de 800 px, WebP 80 empata com o JPEG 76.
# Use sempre o original em alta (6000 px), não um JPEG já reduzido.
import os
import sys

import numpy as np
from PIL import Image, ImageOps

LARGURAS = {'p': (800, 80), 'm': (1280, 85), 'g': (1920, 85)}
FINAL = (2576, 85)


def recorta_planta(im):
    a = np.asarray(im.convert('L').resize((im.width // 8, im.height // 8)))
    ys, xs = np.where(a < 235)
    x0, x1, y0, y1 = xs.min() * 8, xs.max() * 8, ys.min() * 8, ys.max() * 8
    m = int(0.06 * max(x1 - x0, y1 - y0))
    return im.crop((max(0, x0 - m), max(0, y0 - m), min(im.width, x1 + m), min(im.height, y1 + m)))


def abre(arq):
    arq, _, recorte = arq.partition(':')
    im = ImageOps.exif_transpose(Image.open(arq)).convert('RGB')
    if recorte == 'planta':
        return recorta_planta(im)
    if recorte.startswith('recorte='):
        return im.crop(tuple(int(v) for v in recorte[len('recorte='):].split(',')))
    return im


def salva(im, caminho, larg, q):
    if im.width > larg:
        im = im.resize((larg, round(im.height * larg / im.width)), Image.LANCZOS)
    im.save(caminho, 'WEBP', quality=q, method=6)
    return f'{im.width}x{im.height} {os.path.getsize(caminho) // 1024} KB'


modo, saida, *resto = sys.argv[1:]
if modo == 'galeria':
    os.makedirs(saida, exist_ok=True)
    for par in resto:
        nome, arq = par.split('=', 1)
        im = abre(arq)
        print(nome, *(f'{k}: ' + salva(im, f'{saida}/{nome}-{k}.webp', l, q) for k, (l, q) in LARGURAS.items()))
elif modo == 'final':
    print(saida, salva(abre(resto[0]), saida, *FINAL))
else:
    sys.exit('modo: galeria ou final')
