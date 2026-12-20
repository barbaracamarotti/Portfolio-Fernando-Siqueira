"""
Desenho de fundo da abertura: uma cidade em perspectiva aérea, só em linhas (arestas dos
prédios e o traçado das ruas) e com as faces de um lado sombreadas, sumindo na névoa ao
fundo e à esquerda, onde fica o texto. Gerado aqui, sem imagem de terceiros (as referências
do cliente eram de bancos de imagem): quadras, lotes e alturas sorteados com semente fixa.

Uso:  python3 ferramentas/fundo.py src/fundo-cidade.svg

O SVG é preto com transparência e entra na página como máscara (mask-image): a cor vem do
CSS (var(--tinta)), então o desenho acompanha o tema claro e o escuro.
"""
import math
import random
import sys

SAIDA = sys.argv[1] if len(sys.argv) > 1 else 'src/fundo-cidade.svg'
W, H = 1600, 900
rnd = random.Random(14)

# câmera: alta, olhando a cidade de cima e de lado (x à direita, y para cima, z ao fundo)
CAM = (-70.0, 150.0, -120.0)
ALVO = (110.0, 0.0, 210.0)
FOV = math.radians(40)


def sub(a, b): return (a[0] - b[0], a[1] - b[1], a[2] - b[2])
def dot(a, b): return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
def cruz(a, b): return (a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0])
def unit(a):
    n = math.sqrt(dot(a, a))
    return (a[0] / n, a[1] / n, a[2] / n)


F = unit(sub(ALVO, CAM))
R = unit(cruz(F, (0, 1, 0)))
U = cruz(R, F)
FOCO = (H / 2) / math.tan(FOV / 2)


def projeta(p):
    d = sub(p, CAM)
    z = dot(d, F)
    if z < 1:
        return None
    return (W / 2 - FOCO * dot(d, R) / z, H * 0.42 - FOCO * dot(d, U) / z, z)


def suave(a, b, x):
    t = min(1.0, max(0.0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def opacidade(pts):
    """Névoa com a distância e o desenho sumindo à esquerda (o nome e o texto) e no alto."""
    x = sum(p[0] for p in pts) / len(pts)
    y = sum(p[1] for p in pts) / len(pts)
    z = sum(p[2] for p in pts) / len(pts)
    nevoa = math.exp(-max(0.0, z - 170) / 190)
    return nevoa * suave(W * 0.3, W * 0.68, x) * suave(H * 0.04, H * 0.36, y)


# ---------------------------------------------------------------- cidade
QUADRA, RUA = 22.0, 7.0
predios = []
for i in range(-2, 16):
    for j in range(0, 18):
        x0, z0 = i * (QUADRA + RUA), j * (QUADRA + RUA)
        # centro com torres, borda baixa
        dc = math.hypot((x0 - 210) / 160, (z0 - 260) / 200)
        lotes = rnd.choice([1, 2, 2, 3, 4])
        cortes = sorted(rnd.uniform(0.3, 0.7) for _ in range(lotes - 1))
        cortes = [c for k, c in enumerate(cortes) if k == 0 or c - cortes[k - 1] > 0.25]
        bordas = [0.0] + cortes + [1.0]
        for a, b in zip(bordas, bordas[1:]):
            if rnd.random() < 0.12:
                continue                                   # lote vazio (praça, recuo)
            m = 1.2
            lx0, lx1 = x0 + QUADRA * a + m, x0 + QUADRA * b - m
            prof = rnd.uniform(0.55, 1.0)
            lz0, lz1 = z0 + m, z0 + QUADRA * prof - m
            alto = 6 + rnd.expovariate(1 / 10)
            if rnd.random() < 0.22 * max(0.0, 1.2 - dc):
                alto = rnd.uniform(35, 85)                 # torre
            predios.append((lx0, lz0, lx1, lz1, min(alto, 95)))

linhas = {}        # opacidade arredondada -> lista de segmentos
faces = {}         # opacidade -> polígonos sombreados


def poe(dic, op, item):
    if op < 0.06:
        return
    k = round(op * 20) / 20
    dic.setdefault(k, []).append(item)


# ruas: as linhas do traçado no chão
for i in range(-2, 17):
    for borda in (0.0, QUADRA):
        x = i * (QUADRA + RUA) + borda
        a, b = projeta((x, 0, 0)), projeta((x, 0, 18 * (QUADRA + RUA)))
        if a and b:
            poe(linhas, 0.45 * opacidade([a, b]), (a, b))
for j in range(0, 19):
    for borda in (0.0, QUADRA):
        z = j * (QUADRA + RUA) + borda
        a, b = projeta((-2 * (QUADRA + RUA), 0, z)), projeta((16 * (QUADRA + RUA), 0, z))
        if a and b:
            poe(linhas, 0.45 * opacidade([a, b]), (a, b))

# prédios do fundo para a frente: faces de sombra (as viradas para +x e para a câmera,
# do lado oposto à luz) e as doze arestas; pavimentos marcados nas torres
predios.sort(key=lambda p: -math.hypot((p[0] + p[2]) / 2 - CAM[0], (p[1] + p[3]) / 2 - CAM[2]))
for x0, z0, x1, z1, h in predios:
    v = [(x0, 0, z0), (x1, 0, z0), (x1, 0, z1), (x0, 0, z1), (x0, h, z0), (x1, h, z0), (x1, h, z1), (x0, h, z1)]
    p = [projeta(q) for q in v]
    if any(q is None for q in p):
        continue
    op = opacidade(p)
    poe(faces, 0.16 * op, [p[1], p[2], p[6], p[5]])       # lado de x+ (sombra)
    poe(faces, 0.07 * op, [p[0], p[1], p[5], p[4]])       # frente (meia-sombra)
    for a, b in ((0, 1), (1, 2), (2, 3), (3, 0), (4, 5), (5, 6), (6, 7), (7, 4), (0, 4), (1, 5), (2, 6), (3, 7)):
        poe(linhas, op, (p[a], p[b]))
    if h > 30:
        for y in range(8, int(h) - 2, 4):
            a, b, c = projeta((x0, y, z0)), projeta((x1, y, z0)), projeta((x1, y, z1))
            poe(linhas, 0.35 * op, (a, b))
            poe(linhas, 0.35 * op, (b, c))


def n(v):
    return f'{v:.0f}'


out = [f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" preserveAspectRatio="xMaxYMax slice">']
for op, polis in sorted(faces.items()):
    d = ''.join('M' + 'L'.join(f'{n(q[0])} {n(q[1])}' for q in pol) + 'Z' for pol in polis)
    out.append(f'<path fill-opacity="{op:g}" d="{d}"/>')
for op, segs in sorted(linhas.items()):
    d = ''.join(f'M{n(a[0])} {n(a[1])}L{n(b[0])} {n(b[1])}' for a, b in segs)
    out.append(f'<path fill="none" stroke="#000" stroke-width="1" stroke-opacity="{min(1, op):g}" d="{d}"/>')
out.append('</svg>')
open(SAIDA, 'w').write('\n'.join(out) + '\n')
print(SAIDA, sum(len(s) for s in out) // 1024, 'KB,', len(predios), 'prédios')
