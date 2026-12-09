"""
Gera as texturas procedurais da experiência 3D (madeira, piso vinílico, tecido,
voil da cortina e pintura das paredes). Todas se repetem sem emenda.

Uso:
  python texturas.py <pasta de saída> [nomes...]   (normalmente public/texturas)
  Sem nomes, gera todas. Do Solar: madeira, piso, tecido, lona, sarja, voil, pintura.
  Do 505: espinha (piso em espinha de peixe), zellige, canelado (vidro), granilite
  (granito, terrazzo e pastilha) e tapete (linhas de contorno).

Para cada material saem dois arquivos:
  <nome>_d.jpg  detalhe em tons de cinza, média 0.5; no shader vira
                cor = cor do projeto * (1 + (d - 0.5) * contraste)
  <nome>_n.jpg  mapa de normais (relevo do veio, das juntas, da trama)

Se o escritório tiver as texturas originais do SketchUp (piso Linha Nativa
Belém, tecido Campana), elas podem substituir estas sem mudar o shader:
basta convertê-las para o mesmo formato (detalhe + normal).
"""
import sys
import os
import numpy as np
import cv2

OUT = sys.argv[1] if len(sys.argv) > 1 else 'public/texturas'
os.makedirs(OUT, exist_ok=True)


# ------------------------------------------------------------------ ruído periódico
def campo(n, fu, fv, seed, m=None):
    """Ruído gaussiano periódico (filtrado por FFT). fu, fv: frequência de corte
    em ciclos por ladrilho nos eixos x (colunas) e y (linhas)."""
    m = m or n
    rng = np.random.default_rng(seed)
    w = rng.standard_normal((m, n))
    F = np.fft.fft2(w)
    fy = np.fft.fftfreq(m)[:, None] * m
    fx = np.fft.fftfreq(n)[None, :] * n
    F *= np.exp(-((fx / fu) ** 2 + (fy / fv) ** 2))
    f = np.real(np.fft.ifft2(F))
    return (f - f.mean()) / (f.std() + 1e-9)


def normaliza(g, alvo=0.5, desvio=0.16):
    g = (g - g.mean()) / (g.std() + 1e-9)
    return np.clip(alvo + g * desvio, 0, 1)


def grava_detalhe(nome, g):
    g = g - g.mean() + 0.5
    cv2.imwrite(os.path.join(OUT, nome + '_d.jpg'), np.clip(g * 255 + 0.5, 0, 255).astype(np.uint8),
                [cv2.IMWRITE_JPEG_QUALITY, 88])


def grava_normal(nome, h, forca):
    """h: altura periódica (em pixels de amplitude * forca)."""
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * 0.5 * forca
    dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * 0.5 * forca
    # u cresce para a direita; v cresce para cima (a imagem é virada ao carregar)
    nx, ny, nz = -dx, dy, np.ones_like(h)
    L = np.sqrt(nx * nx + ny * ny + nz * nz)
    rgb = np.dstack([nx / L, ny / L, nz / L]) * 0.5 + 0.5
    bgr = (rgb[..., ::-1] * 255 + 0.5).clip(0, 255).astype(np.uint8)
    cv2.imwrite(os.path.join(OUT, nome + '_n.jpg'), bgr, [cv2.IMWRITE_JPEG_QUALITY, 90])


def coords(n, m=None):
    m = m or n
    y, x = np.mgrid[0:m, 0:n].astype(np.float64)
    return x / n, y / m


# ------------------------------------------------------------------ madeira (veio vertical)
def madeira(n, seed, aneis=30):
    """Carvalho/freijó claro: anéis ondulados, fibras finas e poros. Veio ao longo de y."""
    x, y = coords(n)
    # veio quase reto (corte radial, como no ripado do projeto), com leve ondulação
    torcao = campo(n, 4, 1.2, seed) * 0.008 + campo(n, 14, 2.5, seed + 1) * 0.0025
    fase = (x + torcao) * aneis
    anel = 0.5 + 0.5 * np.sin(2 * np.pi * fase)
    linha = anel ** 6                              # linhas escuras finas do lenho tardio
    faixa = 0.5 + 0.5 * np.sin(2 * np.pi * fase * 0.5 + 1.3)
    fibra = campo(n, 260, 6, seed + 2)             # fibras longas
    poro = np.clip(campo(n, 420, 40, seed + 3) - 1.6, 0, None)
    mancha = campo(n, 3, 2, seed + 4)
    g = -0.55 * linha - 0.1 * faixa - 0.2 * fibra - 0.35 * poro + 0.22 * mancha
    h = -0.9 * linha - 0.25 * fibra - 1.2 * poro
    return g, h


def gera_madeira():
    n = 1024
    g, h = madeira(n, 11)
    grava_detalhe('madeira', normaliza(g, desvio=0.17))
    grava_normal('madeira', h, 2.2)


# ------------------------------------------------------------------ piso vinílico em réguas (ao longo de x)
def gera_piso():
    n = 1024
    filas = 8                                      # réguas por ladrilho
    alt = n // filas
    gw, hw = madeira(n, 21, aneis=22)
    gw, hw = gw.T, hw.T                            # veio ao longo de x
    gw2, hw2 = madeira(n, 33, aneis=17)
    gw2, hw2 = gw2.T, hw2.T
    rng = np.random.default_rng(5)
    g = np.zeros((n, n))
    h = np.zeros((n, n))
    x = np.arange(n)
    for r in range(filas):
        # o ladrilho tem o comprimento de uma régua: cada fila é uma régua só, que
        # atravessa a borda do ladrilho e termina numa junta de topo em posição sorteada
        y0, y1 = r * alt, (r + 1) * alt
        junta = int(rng.uniform(0.05, 0.95) * n)
        fonte_g, fonte_h = (gw, hw) if r % 2 == 0 else (gw2, hw2)
        u = (x - junta) % n
        cols = ((u * 0.8).astype(int) + int(rng.uniform(0, n))) % n
        linhas = (np.arange(y0, y1) + int(rng.uniform(0, n))) % n
        g[y0:y1] = fonte_g[np.ix_(linhas, cols)] + rng.normal(0, 0.5)
        h[y0:y1] = fonte_h[np.ix_(linhas, cols)]
        for d in (-1, 0):
            g[y0:y1, (junta + d) % n] -= 1.6
            h[y0:y1, (junta + d) % n] -= 2.0
            g[(y0 + d) % n, :] -= 1.8
            h[(y0 + d) % n, :] -= 2.4
    g = g + campo(n, 2, 2, 9) * 0.25
    grava_detalhe('piso', normaliza(g, desvio=0.15))
    grava_normal('piso', h, 2.4)


# ------------------------------------------------------------------ tecido de linho/algodão (tela)
def gera_tecido():
    n = 512
    fios = 96                                      # fios por ladrilho em cada direção (~1 mm)
    x, y = coords(n)
    fx, fy = (x * fios) % 1, (y * fios) % 1
    i, j = np.floor(x * fios), np.floor(y * fios)
    cima = ((i + j) % 2) == 0                      # urdume por cima nesta célula?
    urd = np.sin(np.pi * fx) * (0.65 + 0.35 * np.sin(np.pi * fy))
    tra = np.sin(np.pi * fy) * (0.65 + 0.35 * np.sin(np.pi * fx))
    trama = np.where(cima, urd, tra)
    # irregularidade dos fios (o "slub" do linho), alongada ao longo de cada fio
    slub_u = campo(n, 110, 3, 41)
    slub_t = campo(n, 3, 110, 42)
    slub = np.where(cima, slub_u, slub_t)
    nuvem = campo(n, 3, 3, 43)
    g = 0.9 * trama + 0.45 * slub + 0.12 * nuvem
    h = trama + 0.3 * slub
    grava_detalhe('tecido', normaliza(g, desvio=0.15))
    grava_normal('tecido', h, 1.4)


# ------------------------------------------------------------------ lona (canvas): trama de cesto, fios gordos
def gera_lona():
    """Como o canvas usado no Lumion nas almofadas e travesseiros: células ovais
    de fio, cada fileira deslocada meia célula."""
    n = 512
    filas, colunas = 40, 28                        # células mais largas que altas
    x, y = coords(n)
    fy = (y * filas) % 1
    fila = np.floor(y * filas)
    fx = (x * colunas + 0.5 * (fila % 2)) % 1
    bolha = np.clip(1 - ((fx - 0.5) / 0.5) ** 2, 0, 1) ** 0.6 * np.clip(1 - ((fy - 0.5) / 0.5) ** 2, 0, 1) ** 0.8
    fibra = campo(n, 20, 260, 71)                  # fibras ao longo do fio (horizontal)
    tom = campo(n, 6, 40, 72)                      # fileiras um pouco diferentes entre si
    nuvem = campo(n, 3, 3, 73)
    g = 0.9 * bolha + 0.25 * fibra + 0.25 * tom + 0.1 * nuvem
    h = bolha + 0.15 * fibra
    grava_detalhe('lona', normaliza(g, desvio=0.15))
    grava_normal('lona', h, 1.3)


# ------------------------------------------------------------------ sarja (cotton twill): nervuras diagonais
def gera_sarja():
    """Como o cotton twill do Lumion: nervuras a 45° cortadas pelos fios do urdume."""
    n = 512
    nerv, fios = 40, 120
    x, y = coords(n)
    diag = (nerv * (x + y)) % 1
    nervura = np.sin(np.pi * diag) ** 1.3
    corte = np.sin(np.pi * ((fios * x) % 1)) ** 0.6
    fibra = campo(n, 200, 200, 81)
    nuvem = campo(n, 3, 3, 82)
    g = 0.8 * nervura * (0.6 + 0.4 * corte) + 0.25 * fibra + 0.1 * nuvem
    h = nervura * (0.7 + 0.3 * corte) + 0.1 * fibra
    grava_detalhe('sarja', normaliza(g, desvio=0.14))
    grava_normal('sarja', h, 1.0)


# ------------------------------------------------------------------ voil de linho (cortina): listras verticais
def gera_voil():
    n = 1024
    x, y = coords(n)
    fios = 150
    fx, fy = (x * fios) % 1, (y * fios * 0.8) % 1
    urd = np.sin(np.pi * fx) ** 2
    tra = np.sin(np.pi * fy) ** 2 * 0.35
    listra = campo(n, 160, 1.5, 51)                # fios mais grossos, ao longo da altura
    listra2 = campo(n, 40, 2, 52)
    g = 0.35 * urd + 0.2 * tra + 0.7 * listra + 0.45 * listra2
    h = urd + tra + 0.4 * listra
    grava_detalhe('voil', normaliza(g, desvio=0.15))
    grava_normal('voil', h, 0.9)


# ------------------------------------------------------------------ pintura (rolo) para paredes, teto e laca
def gera_pintura():
    n = 512
    casca = campo(n, 70, 70, 61) + 0.5 * campo(n, 160, 160, 62)
    nuvem = campo(n, 4, 4, 63)
    grava_detalhe('pintura', normaliza(0.3 * casca + nuvem, desvio=0.1))
    grava_normal('pintura', casca, 0.35)



# ------------------------------------------------------------------ piso de madeira em espinha de peixe
def gera_espinha():
    """Réguas de largura 1 e comprimento 5, a 45°: o ladrilho tem 5√2 larguras de
    lado e as fileiras em zigue-zague correm ao longo de v (no shader, use giro
    para virar a fileira). Rede da espinha: T1 = (1, 1), T2 = (5, -5)."""
    n = 1024
    L = 5
    lado = L * np.sqrt(2)
    v, u = np.mgrid[0:n, 0:n].astype(np.float64) / n * lado
    x = (u + v) / np.sqrt(2)
    y = (v - u) / np.sqrt(2)
    ident = np.full((n, n), -1)
    ao_longo = np.zeros((n, n))
    atraves = np.zeros((n, n))
    for b in range(-8, 9):
        xp, yp = x - L * b, y + L * b
        # régua deitada: [0, L) x [0, 1)
        a = np.floor(yp)
        xx = xp - a
        ok = (ident < 0) & (xx >= 0) & (xx < L)
        ident[ok] = (np.mod(a, L) * 2)[ok]
        ao_longo[ok] = xx[ok]
        atraves[ok] = (yp - a)[ok]
        # régua em pé: [L, L+1) x [1-L, 1)
        a = np.floor(xp - L)
        yy = yp - a
        ok = (ident < 0) & (yy >= 1 - L) & (yy < 1)
        ident[ok] = (np.mod(a, L) * 2 + 1)[ok]
        ao_longo[ok] = (yy - (1 - L))[ok]
        atraves[ok] = (xp - a - L)[ok]
    gw, hw = madeira(1024, 91, aneis=26)
    rng = np.random.default_rng(17)
    tom = rng.normal(0, 0.55, 2 * L)
    desloc = rng.integers(0, 1024, (2 * L, 2))
    ident = np.clip(ident, 0, 2 * L - 1)
    # veio ao longo da régua: o mapa da madeira tem o veio ao longo das linhas
    lin = ((ao_longo / L) * 1024 * 0.9 + desloc[ident, 0]).astype(int) % 1024
    col = (atraves * 1024 * 0.18 + desloc[ident, 1]).astype(int) % 1024
    g = gw[lin, col] + tom[ident]
    h = hw[lin, col] * 0.6
    junta = np.minimum.reduce([ao_longo, L - ao_longo, atraves * 4, (1 - atraves) * 4])
    sulco = np.exp(-(junta / 0.035) ** 2)
    g = g - 2.2 * sulco + campo(n, 2, 2, 19) * 0.2
    h = h - 2.6 * sulco
    grava_detalhe('espinha', normaliza(g, desvio=0.16))
    grava_normal('espinha', h, 2.2)


# ------------------------------------------------------------------ zellige (azulejo artesanal vertical)
def gera_zellige():
    """Peças em pé (1 x 4), juntas alinhadas, superfície ondulada e tom de cada peça
    um pouco diferente: 8 colunas e 2 fileiras por ladrilho."""
    n = 1024
    col, fil = 8, 2
    x, y = coords(n)
    cx, cy = x * col, y * fil
    i, j = np.floor(cx), np.floor(cy)
    fx, fy = cx - i, cy - j
    rng = np.random.default_rng(23)
    tom = rng.normal(0, 1, (fil, col))
    pid = (j.astype(int) % fil, i.astype(int) % col)
    ond = campo(n, 18, 6, 24) + 0.5 * campo(n, 40, 14, 25)
    borda = np.minimum.reduce([fx * 4, (1 - fx) * 4, fy, 1 - fy])   # em larguras de peça
    junta = np.exp(-(borda / 0.035) ** 2)
    canto = np.clip(1 - borda / 0.12, 0, 1) ** 2                    # bordas arredondadas
    g = 0.55 * tom[pid] + 0.35 * ond - 1.6 * junta
    h = 0.8 * ond - 1.8 * junta - 0.8 * canto
    grava_detalhe('zellige', normaliza(g, desvio=0.16))
    grava_normal('zellige', h, 2.0)


# ------------------------------------------------------------------ vidro canelado (caneluras verticais)
def gera_canelado():
    n = 1024
    filetes = 32
    x, y = coords(n)
    f = (x * filetes) % 1
    perfil = np.sqrt(np.clip(1 - (2 * f - 1) ** 2, 0, 1))          # meia cana
    g = 0.8 * perfil - 0.9 * np.exp(-((np.minimum(f, 1 - f)) / 0.03) ** 2) + 0.05 * campo(n, 3, 3, 31)
    grava_detalhe('canelado', normaliza(g, desvio=0.15))
    grava_normal('canelado', perfil * 6, 2.0)


# ------------------------------------------------------------------ granilite: granito, terrazzo e pastilha
def gera_granilite():
    """Fundo claro com grãos de vários tamanhos (escuros), como o granito da bancada,
    a cuba de terrazzo e o piso do banho."""
    n = 1024
    rng = np.random.default_rng(37)
    g = np.zeros((n, n), np.float32)
    for raio, qtd, valor in ((1.2, 9000, -1.0), (2.2, 2500, -0.9), (3.5, 700, -0.8), (5.5, 160, -0.7)):
        img = np.zeros((n + 40, n + 40), np.float32)
        pts = rng.uniform(0, n, (qtd, 2))
        for px, py in pts:
            r = raio * rng.uniform(0.6, 1.4)
            cv2.ellipse(img, (int(px) + 20, int(py) + 20), (max(1, int(r)), max(1, int(r * rng.uniform(0.5, 1)))),
                        rng.uniform(0, 180), 0, 360, float(valor * rng.uniform(0.6, 1.2)), -1, cv2.LINE_AA)
        # dobra as bordas para repetir sem emenda
        img[20:40] += img[n + 20:n + 40]; img[n:n + 20] += img[0:20]
        img[:, 20:40] += img[:, n + 20:n + 40]; img[:, n:n + 20] += img[:, 0:20]
        g += img[20:n + 20, 20:n + 20]
    g = g + 0.08 * campo(n, 6, 6, 38)
    grava_detalhe('granilite', normaliza(g, desvio=0.14))
    grava_normal('granilite', g * 0.3, 0.6)


# ------------------------------------------------------------------ tapete: linhas de contorno (desenho do tapete da sala)
def gera_tapete():
    n = 1024
    f = campo(n, 2.2, 2.2, 47) + 0.35 * campo(n, 4, 4, 48)
    # linhas de nível: poucas e grossas, como as do tapete do render (cerca de 1,5 cm)
    k = 2.4
    d = np.abs(((f * k) % 1) - 0.5)                               # 0.5 = sobre a linha
    gy, gx = np.gradient(f * k)
    larg = np.hypot(gx, gy) * 4.5 + 1e-6
    linha = np.clip(1 - (0.5 - d) / larg, 0, 1)
    pelo = campo(n, 220, 220, 49)
    g = 0.5 + 0.48 * linha + 0.03 * pelo
    g = np.clip(g, 0, 1)
    cv2.imwrite(os.path.join(OUT, 'tapete_d.jpg'), (g * 255 + 0.5).astype(np.uint8), [cv2.IMWRITE_JPEG_QUALITY, 88])
    grava_normal('tapete', pelo * 0.3 + linha * 0.8, 1.0)


GERADORES = {
    'madeira': gera_madeira, 'piso': gera_piso, 'tecido': gera_tecido, 'lona': gera_lona,
    'sarja': gera_sarja, 'voil': gera_voil, 'pintura': gera_pintura,
    'espinha': gera_espinha, 'zellige': gera_zellige, 'canelado': gera_canelado,
    'granilite': gera_granilite, 'tapete': gera_tapete,
}
for nome in (sys.argv[2:] or GERADORES):
    GERADORES[nome]()
for f in sorted(os.listdir(OUT)):
    print(f'{f:16s} {os.path.getsize(os.path.join(OUT, f)) / 1024:7.1f} KB')
