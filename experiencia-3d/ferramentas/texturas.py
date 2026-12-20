"""
Gera as texturas procedurais da experiência 3D (madeira, piso vinílico, tecido,
voil da cortina e pintura das paredes). Todas se repetem sem emenda.

Uso:
  python texturas.py <pasta de saída> [nomes...]   (normalmente public/texturas)
  Sem nomes, gera todas. Do Solar: madeira, piso, tecido, lona, sarja, voil, pintura.
  Do 505: espinha (piso em espinha de peixe), zellige, canelado (vidro), granilite
  (granito, terrazzo e pastilha) e tapete (linhas de contorno). Do dormitório: regua
  (réguas de madeira), mosaico (pastilha quadrada), hexagono e listrado (fronhas).

Para cada material saem dois arquivos:
  <nome>_d.webp detalhe, média 0.5; no shader vira
                cor = cor do projeto * (1 + (d - 0.5) * contraste), canal a canal.
                Em tons de cinza na maioria; colorido nas madeiras (madeira, espinha):
                o veio escuro é também mais avermelhado, como na madeira de verdade
                (gravado como d = 0.5 + (fator - 1) / 2: contraste 2 dá o fator inteiro)
  <nome>_n.webp mapa de normais (relevo do veio, das juntas, da trama)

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


# Qualidade do WebP. Os mapas de relevo (_n) já perdem detalhe na subamostragem de cor do
# WebP: de 86 para 75, o erro quase não muda (-0,4 dB) e o arquivo cai 35%. Os de detalhe e
# cor (_d) ficam em 80 (-1,5 dB, 17% menores). A resolução é a mesma.
Q_RELEVO = 75
Q_DETALHE = 80


def grava(arquivo, img, qualidade):
    """WebP: menos da metade do JPEG com a mesma cara (4,4 MB -> 1,9 MB nas 24 imagens)."""
    cv2.imwrite(os.path.join(OUT, arquivo + '.webp'), img, [cv2.IMWRITE_WEBP_QUALITY, qualidade])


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
    grava(nome + '_d', np.clip(g * 255 + 0.5, 0, 255).astype(np.uint8), Q_DETALHE)


def grava_normal(nome, h, forca):
    """h: altura periódica (em pixels de amplitude * forca)."""
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * 0.5 * forca
    dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * 0.5 * forca
    # u cresce para a direita; v cresce para cima (a imagem é virada ao carregar)
    nx, ny, nz = -dx, dy, np.ones_like(h)
    L = np.sqrt(nx * nx + ny * ny + nz * nz)
    rgb = np.dstack([nx / L, ny / L, nz / L]) * 0.5 + 0.5
    bgr = (rgb[..., ::-1] * 255 + 0.5).clip(0, 255).astype(np.uint8)
    grava(nome + '_n', bgr, Q_RELEVO)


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



# ------------------------------------------------------------------ madeira em cor (taco e marcenaria)
# fator de cor de cada componente, relativo à cor média (R, G, B): o lenho tardio e os poros
# escurecem mais o azul e o verde, então o veio escuro puxa para o vermelho
TARDIO = np.array([0.66, 0.55, 0.47])
PORO = np.array([0.55, 0.47, 0.42])
CLARO = np.array([1.10, 1.13, 1.16])


def grava_cor(nome, F, alvo_medio=1.0):
    """F: fator de cor (n, n, 3), média 1 em cada canal. Grava d = 0.5 + (F - 1) / 2."""
    F = F / F.reshape(-1, 3).mean(0) * alvo_medio
    d = np.clip(0.5 + (F - 1) * 0.5, 0, 1)
    bgr = (d[..., ::-1] * 255 + 0.5).astype(np.uint8)
    grava(nome + '_d', bgr, Q_DETALHE)


def amostra(campo2, lin, col):
    """campo2[lin, col] com coordenadas reais (bilinear e periódico)."""
    m, n = campo2.shape
    l0 = np.floor(lin).astype(int); c0 = np.floor(col).astype(int)
    fl = lin - l0; fc = col - c0
    l0 %= m; c0 %= n; l1 = (l0 + 1) % m; c1 = (c0 + 1) % n
    return (campo2[l0, c0] * (1 - fl) * (1 - fc) + campo2[l1, c0] * fl * (1 - fc)
            + campo2[l0, c1] * (1 - fl) * fc + campo2[l1, c1] * fl * fc)


class Veio:
    """Campos de ruído para o veio: linhas = ao longo da fibra."""
    def __init__(self, seed, n=1024):
        self.n = n
        self.fibra = campo(n, 380, 5, seed)            # fibras longas e finas
        self.fibra2 = campo(n, 120, 3, seed + 1)
        self.poro = campo(n, 520, 26, seed + 2)        # traços curtos: os poros
        self.torcao = campo(n, 6, 2, seed + 3)          # ondulação suave dos anéis
        self.mancha = campo(n, 4, 3, seed + 4)


def tabua(V, al, at, larg, rng, anel=0.055):
    """Uma tábua em coordenadas locais (al: ao longo, at: através, na unidade da largura).
    Devolve fator de cor (..., 3) e altura. Corte tangencial (catedral) ou radial (reto)."""
    sem = rng.integers(0, 1 << 30)
    r = np.random.default_rng(sem)
    o1, o2 = r.uniform(0, V.n, 2)
    # coordenadas no campo de ruído: 1 unidade de largura = 150 px
    lin = al * 150 * 0.55 + o1
    col = at * 150 + o2
    tor = amostra(V.torcao, lin * 0.35, col * 0.5)
    tor2 = amostra(V.mancha, lin * 0.6, col * 0.9)
    if r.random() < 0.55:
        # tangencial: anéis como arcos (catedral). A medula fica a uma distância d0 do
        # plano da tábua e se inclina devagar ao longo dela: arcos longos, de 1 a 3 por régua
        c = r.uniform(0.15, 0.85) * larg
        d0 = r.uniform(0.3, 1.2)
        incl = r.uniform(0.012, 0.03) * r.choice([-1, 1])
        prof = d0 + incl * (al - r.uniform(0, 5)) + 0.05 * tor
        raio = np.sqrt((at - c) ** 2 + np.maximum(prof, 0.02) ** 2 * 2.0)
    else:
        # radial: linhas quase retas ao longo da tábua
        raio = at * r.uniform(0.9, 1.3) + 0.035 * tor + 0.02 * np.sin(al * r.uniform(0.3, 0.9))
    # anéis de largura irregular (anos bons e ruins)
    fase = raio / (anel * r.uniform(0.8, 1.25)) + 0.55 * tor2
    fr = fase - np.floor(fase)
    # lenho tardio: faixa escura no fim de cada anel, com transição abrupta para o claro
    tardio = np.clip((fr - 0.62) / 0.3, 0, 1) ** 1.6 * (1 - np.clip((fr - 0.95) / 0.05, 0, 1))
    fib = amostra(V.fibra, lin, col) * 0.6 + amostra(V.fibra2, lin, col) * 0.4
    por = np.clip(amostra(V.poro, lin, col) - 1.7, 0, None)
    man = amostra(V.mancha, lin * 0.2, col * 0.2)
    # tom da tábua: claridade e calor sorteados (a diferença entre réguas é o que mais aparece)
    clar = r.normal(1.0, 0.11)
    calor = r.normal(0, 0.045)
    tom = np.array([clar * (1 + calor), clar, clar * (1 - calor * 1.4)])
    k = tardio[..., None] * r.uniform(0.45, 0.75)
    F = (1 - k) + k * TARDIO
    F = F * (1 + 0.1 * fib[..., None] * np.array([1.0, 1.12, 1.25]))
    F = F * (1 - np.clip(por, 0, 1)[..., None] * (1 - PORO))
    F = F * (1 + 0.06 * man[..., None] * np.array([0.8, 1.0, 1.2]))
    F = F * tom
    h = -0.8 * tardio - 0.18 * fib - 1.4 * np.clip(por, 0, 1)
    return F, h


# ------------------------------------------------------------------ piso de madeira em espinha de peixe
def gera_espinha():
    """Réguas de largura 1 e comprimento 5, a 45°: o ladrilho tem 5√2 larguras de
    lado e as fileiras em zigue-zague correm ao longo de v (no shader, use giro
    para virar a fileira). Rede da espinha: T1 = (1, 1), T2 = (5, -5).
    Cada régua tem o seu veio (catedral ou reto), o seu tom e um bisotê fino nas bordas."""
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
    ident = np.clip(ident, 0, 2 * L - 1)
    V = Veio(91)
    rng = np.random.default_rng(17)
    F = np.ones((n, n, 3))
    h = np.zeros((n, n))
    for i in range(2 * L):
        m = ident == i
        Fi, hi = tabua(V, ao_longo[m], atraves[m], 1.0, rng, anel=0.06)
        F[m] = Fi
        h[m] = hi
    # bisotê: junta fina e escura, com a borda levemente arredondada
    junta = np.minimum.reduce([ao_longo, L - ao_longo, atraves, 1 - atraves])
    sulco = np.exp(-(junta / 0.012) ** 2)
    borda = np.clip(1 - junta / 0.05, 0, 1) ** 2
    F = F * (1 - 0.55 * sulco[..., None] * np.array([1.0, 1.08, 1.15]))
    h = h * 0.5 - 2.4 * sulco - 0.6 * borda
    grava_cor('espinha', F)
    grava_normal('espinha', h, 2.0)


# ------------------------------------------------------------------ lâmina de madeira (marcenaria, mesa, ripado)
def gera_madeira():
    """Lâmina contínua, veio ao longo de y: quatro faixas de corte radial lado a lado
    (como numa lâmina de nogueira ou freijó), repetindo sem emenda."""
    n = 1024
    faixas = 4
    x, y = coords(n)
    V = Veio(11)
    rng = np.random.default_rng(3)
    F = np.ones((n, n, 3))
    h = np.zeros((n, n))
    larg = 1.0
    for i in range(faixas):
        m = (x >= i / faixas) & (x < (i + 1) / faixas)
        at = (x[m] * faixas - i) * larg
        # ao longo: periódico no ladrilho (o arco da catedral se repete a cada ladrilho)
        al = y[m] * 6.0
        Fi, hi = tabua_periodica(V, al, at, larg, rng, i)
        F[m] = Fi
        h[m] = hi
    # emenda entre lâminas quase invisível
    xs = (x * faixas) % 1
    emenda = np.exp(-(np.minimum(xs, 1 - xs) / 0.004) ** 2)
    F = F * (1 - 0.12 * emenda[..., None])
    grava_cor('madeira', F)
    grava_normal('madeira', h, 1.8)


def tabua_periodica(V, al, at, larg, rng, i):
    """Como tabua(), periódica ao longo (al de 0 a 6 = um ladrilho)."""
    r = np.random.default_rng(rng.integers(0, 1 << 30))
    o1, o2 = r.uniform(0, V.n, 2)
    lin = al / 6.0 * V.n + o1 * 0          # periódico: uma volta do campo por ladrilho
    col = at * 150 + o2
    tor = amostra(V.torcao, lin, col * 0.5)
    tor2 = amostra(V.mancha, lin, col * 0.9)
    # veio quase reto e ondulado (lâmina de corte radial): num ladrilho que se repete, a
    # catedral fecharia em ovais, que parecem nós
    raio = at * r.uniform(0.95, 1.2) + 0.045 * tor + 0.012 * np.sin(2 * np.pi * (al / 6.0 * r.integers(1, 3) + r.random()))
    fase = raio / 0.06 + 0.5 * tor2
    fr = fase - np.floor(fase)
    tardio = np.clip((fr - 0.62) / 0.3, 0, 1) ** 1.6 * (1 - np.clip((fr - 0.95) / 0.05, 0, 1))
    fib = amostra(V.fibra, lin, col) * 0.6 + amostra(V.fibra2, lin, col) * 0.4
    por = np.clip(amostra(V.poro, lin, col) - 1.7, 0, None)
    clar = r.normal(1.0, 0.05)
    tom = np.array([clar, clar, clar])
    k = tardio[..., None] * 0.55
    F = (1 - k) + k * TARDIO
    F = F * (1 + 0.1 * fib[..., None] * np.array([1.0, 1.12, 1.25]))
    F = F * (1 - np.clip(por, 0, 1)[..., None] * (1 - PORO))
    F = F * tom
    h = -0.8 * tardio - 0.18 * fib - 1.4 * np.clip(por, 0, 1)
    return F, h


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
    grava('tapete_d', (g * 255 + 0.5).astype(np.uint8), Q_DETALHE)
    grava_normal('tapete', pelo * 0.3 + linha * 0.8, 1.0)


# ------------------------------------------------------------------ réguas de madeira (dormitório)
def gera_regua():
    """Piso de réguas de 20 x 121 cm (teca/freijó): o ladrilho tem o comprimento de uma régua
    e seis réguas lado a lado (veio ao longo de y). Cada coluna é uma régua só, com a junta
    de topo numa altura sorteada; o veio é contínuo na borda do ladrilho e quebra na junta."""
    n = 1024
    col = 6
    x, y = coords(n)
    V = Veio(53)
    rng = np.random.default_rng(54)
    F = np.ones((n, n, 3))
    h = np.zeros((n, n))
    juntas = (np.arange(col) * 0.37 + rng.uniform(0, 1)) % 1 + rng.uniform(-0.06, 0.06, col)
    for i in range(col):
        m = (x >= i / col) & (x < (i + 1) / col)
        at = x[m] * col - i
        al = ((y[m] - juntas[i]) % 1) * 6.0      # 0 a 6: da junta até a próxima
        Fi, hi = tabua_periodica(V, al, at, 1.0, rng, i)
        # tom próprio de cada régua (claridade e calor)
        clar = rng.normal(1.0, 0.07)
        calor = rng.normal(0, 0.035)
        Fi = Fi * np.array([clar * (1 + calor), clar, clar * (1 - calor * 1.4)])
        F[m] = Fi
        h[m] = hi
    # juntas: laterais entre réguas e de topo (bisotê leve)
    xs = (x * col) % 1
    lado = np.exp(-(np.minimum(xs, 1 - xs) / 0.012) ** 2)
    topo = np.zeros((n, n))
    for i in range(col):
        m = (x >= i / col) & (x < (i + 1) / col)
        d = np.abs(((y - juntas[i]) + 0.5) % 1 - 0.5)
        topo[m] = np.exp(-(d[m] / 0.0022) ** 2)
    junta = np.maximum(lado, topo)
    F = F * (1 - 0.45 * junta[..., None])
    h = h - 2.2 * junta
    grava_cor('regua', F)
    grava_normal('regua', h, 2.0)


# ------------------------------------------------------------------ pastilha (mosaico quadrado)
def gera_mosaico():
    """Pastilhas quadradas pequenas com rejunte, 16 x 16 por ladrilho (parede da janela)."""
    n = 1024
    k = 16
    x, y = coords(n)
    cx, cy = x * k, y * k
    fx, fy = cx % 1, cy % 1
    rng = np.random.default_rng(61)
    tom = rng.normal(0, 1, (k, k))
    pid = (np.floor(cy).astype(int) % k, np.floor(cx).astype(int) % k)
    borda = np.minimum.reduce([fx, 1 - fx, fy, 1 - fy])
    rejunte = np.clip(1 - (borda - 0.035) / 0.03, 0, 1)
    canto = np.clip(1 - borda / 0.16, 0, 1) ** 2
    g = 0.25 * tom[pid] - 1.4 * rejunte + 0.05 * campo(n, 30, 30, 62)
    hgt = -1.2 * rejunte - 0.5 * canto + 0.1 * campo(n, 60, 60, 63)
    grava_detalhe('mosaico', normaliza(g, desvio=0.17))
    grava_normal('mosaico', hgt, 2.0)


# ------------------------------------------------------------------ fronha de hexágonos (bola)
def gera_hexagono():
    """Contorno de hexágonos de ponta para cima (fronha de bola de futebol): linhas escuras
    finas sobre o claro. 5 hexágonos por 6 fileiras no ladrilho (achatados 4% para fechar).
    512 px bastam: é só a fronha, vista a mais de meio metro."""
    n = 512
    x, y = coords(n)
    cols, filas = 5, 6
    px, py = x * cols, y * filas
    d1 = np.full(x.shape, 9.0)
    d2 = np.full(x.shape, 9.0)
    for dr in (-1, 0, 1):
        for dc in (-1, 0, 1):
            r = np.floor(py) + dr
            c = np.floor(px - 0.5 * (r % 2)) + dc
            # distância real em lados de hexágono: largura √3, passo entre fileiras 1,5
            d = np.hypot((px - (c + 0.5 + 0.5 * (r % 2))) * np.sqrt(3), (py - (r + 0.5)) * 1.5)
            d2 = np.minimum(d2, np.maximum(d1, d))
            d1 = np.minimum(d1, d)
    linha = np.exp(-((d2 - d1) / 0.07) ** 2)
    pelo = campo(n, 160, 160, 71)
    g = 0.55 - 0.9 * linha + 0.04 * pelo
    grava('hexagono_d', (np.clip(g, 0, 1) * 255 + 0.5).astype(np.uint8), Q_DETALHE)
    grava_normal('hexagono', -0.6 * linha + 0.25 * pelo, 1.0)


# ------------------------------------------------------------------ fronha listrada
def gera_listrado():
    """Listras escuras finas sobre o claro (6 por ladrilho), com a trama do tecido (512 px)."""
    n = 512
    x, y = coords(n)
    k = 6
    f = (x * k) % 1
    listra = np.exp(-(np.minimum(f, 1 - f) / 0.035) ** 4)
    trama = 0.5 * campo(n, 200, 30, 81) + 0.5 * campo(n, 30, 200, 82)
    g = 0.55 - 0.9 * listra + 0.035 * trama
    grava('listrado_d', (np.clip(g, 0, 1) * 255 + 0.5).astype(np.uint8), Q_DETALHE)
    grava_normal('listrado', 0.3 * trama - 0.3 * listra, 1.0)


GERADORES = {
    'madeira': gera_madeira, 'piso': gera_piso, 'tecido': gera_tecido, 'lona': gera_lona,
    'sarja': gera_sarja, 'voil': gera_voil, 'pintura': gera_pintura,
    'espinha': gera_espinha, 'zellige': gera_zellige, 'canelado': gera_canelado,
    'granilite': gera_granilite, 'tapete': gera_tapete,
    'regua': gera_regua, 'mosaico': gera_mosaico, 'hexagono': gera_hexagono, 'listrado': gera_listrado,
}
for nome in (sys.argv[2:] or GERADORES):
    GERADORES[nome]()
for f in sorted(os.listdir(OUT)):
    print(f'{f:16s} {os.path.getsize(os.path.join(OUT, f)) / 1024:7.1f} KB')
