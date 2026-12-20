"""
Projeto Dormitório (quarto de solteiro com estudo, tema de futebol, 5,1 m²): peças,
papéis de material e ajustes para o conversor.

Uso:  python converter.py dormitorio modelo/dormitorio.dae modelo/dormitorio-raw.glb

  - origem no centro do piso do quarto (o piso acabado está em z = 16 cm);
  - as paredes vêm do próprio .dae (com as aberturas da janela e da porta) e são
    divididas por posição; a pastilha da parede da janela entra na mesma peça, para a
    tinta de baixo sair (tira_cobertas);
  - as gavetas e o cabideiro de dentro do guarda-roupa (fechado) ficam de fora, assim
    como três enfeites esquecidos dentro da laje;
  - o modelo tem 2,2 milhões de triângulos, quase todos em objetos comprados prontos
    (spots, teclado, gabinete, brinquedos, bonecos): tudo isso é simplificado, com mais
    detalhe no que aparece no render 17 (cama, cadeira, luminária, bonecos).
"""
import numpy as np
from projetos import pecas

GERADOR = 'converter.py (Dormitório)'
CX, CY, Z0 = 132.5, 100.0, 16.0   # centro do quarto (cm, SketchUp) e cota do piso
MATCOLOR = {}                      # preenchido pelo conversor
SKIP = ('parafuso', 'obradiça')
# junção de vértices em grade só nas peças de mil partes soltas, vistas de longe (os spots no
# forro, o gabinete debaixo da mesa): a simplificação normal parava em 15 mil triângulos nos
# spots. Os brinquedos da prateleira saíram daqui: a grade os desmanchava em lascas brancas
AGRUPA_VERTICES = True
AGRUPA_PECAS = {'spots', 'gabinete'}

# ---------------------------------------------------------------- papéis de material
# materiais do projeto: as cores vêm dos renders (experiência), não do SketchUp
GERAL = {
    'TECA_FREIJO_20X121': 'piso',
    'Color_M04': 'parede',
    'XADREZ__P18002_': 'pastilha',
    'CINZA__': 'grafite',
    'M00_Soft_Cloud': 'laca', 'material_10': 'laca',
    'Color_A17': 'grafite',
    'Translucent_Glass_Blue': 'vidro', '__Translucent_Glass_Gray_1': 'vidro', 'Translucent_Glass_Gray': 'vidro',
    '__Iluminação_quente': 'spot',
    'TECIDO_COLCHA_CAMA': 'colcha', 'TECIDO_LENÇOL': 'lencol', 'TECIDO_TRAVESSEIRO': 'listrado',
    'fut': 'hexagono', 'MADEIRA_CAMA': 'laca',
}
METAIS = ('metal', 'cromad', 'alumin', 'inox', 'chrome', 'steel', 'aço', 'silver')

# padrões de cada peça (papel do material genérico "material", papel padrão, mapa próprio)
PADRAO = {}


def cor(m):
    """Cor do SketchUp para objetos comprados prontos (decoração, eletrônicos)."""
    c = MATCOLOR.get(m)
    if not c:
        return 'cor:#d9d5cf'
    q = [min(255, int(round(v * 255 / 17)) * 17) for v in c[:3]]
    return 'cor:#%02x%02x%02x' % tuple(q)


def base(m):
    """Nome do material sem o sufixo numérico das cópias (TECA_FREIJO_20X121_F7, fut_123)."""
    for k in GERAL:
        if m == k or (m.startswith(k + '_') and m[len(k) + 1:].lstrip('F').isdigit()):
            return k
    return m


def role(m, pid):
    if m.startswith('edge_color'):
        return None
    cfg = PADRAO.get(pid, {})
    if m in cfg.get('mapa', {}):
        return cfg['mapa'][m]
    if 'chave' in cfg:
        r = cfg['chave'](m)
        if r is not False:
            return r
    if m == 'material':
        return cfg.get('branco', 'laca')
    b = base(m)
    if b in GERAL:
        return GERAL[b]
    if 'padrao' in cfg:
        return cfg['padrao']
    if any(k in m.lower() for k in METAIS):
        return cfg.get('metal', 'cromo')
    return cor(m)


PIECES, add = pecas()


def peca(sk, pid, cat, anim, target=None, **kw):
    cfg = {k: kw.pop(k) for k in ('branco', 'metal', 'padrao', 'mapa', 'chave') if k in kw}
    if cfg:
        PADRAO[pid] = cfg
    kw.setdefault('agrupa', pid in AGRUPA_PECAS)
    add(sk, pid, cat, anim, target=target, **kw)


# ---------------------------------------------------------------- paredes
# divididas por posição (cm): o miolo de cada parede e as faces de dentro
def faixa_parede(nome):
    def f(c, n, m):
        x, y = c[:, 0], c[:, 1]
        lab = np.full(len(c), '', dtype=object)
        lab[(x > 5.5) & (x < 259.5) & (y > 199.5)] = 'porta'
        lab[(x > 5.5) & (x < 259.5) & (y < 0.5)] = 'armario'
        lab[(lab == '') & (x <= 5.5)] = 'janela'
        lab[(lab == '') & (x >= 259.5)] = 'mesa'
        # o fundo das paredes (virado para baixo, no piso) não aparece
        return (lab == nome) & (n[:, 2] > -0.9)
    return f


# parede da janela: a pastilha (group_170) vem por cima da tinta, no mesmo plano
for nome in ('armario', 'porta', 'janela', 'mesa'):
    peca(['group_1', 'group_170'] if nome == 'janela' else 'group_1', 'parede_' + nome, 1, 'parede',
         branco='parede', tri=faixa_parede(nome), extra={'parede': nome})

# 01 layout ---------------------------------------------------------------
peca('group_0', 'laje', 0, 'base', branco='base')
peca(['group_2', 'group_17'], 'piso', 1, 'piso')
# teto: a laje de cima sem os spots (que são da etapa 05)
peca('group_185', 'teto', 1, 'teto', branco='teto', caminho=lambda c: 'group_186' not in c)
peca('group_121', 'porta', 1, 'batente', mapa={'Color_A08': 'porta'}, padrao='preto',
     alvos={'preto': 900}, extra={'parede': 'porta'})
# janela de correr: os vidros das duas folhas vêm com o material "black" (o mesmo dos
# caixilhos) e fechavam a vista do céu. São as únicas faces grandes de frente para o quarto


def vidro_janela(c, n, m, t):
    area = np.linalg.norm(np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]), axis=1) / 2
    return (np.abs(n[:, 0]) > 0.9) & (area > 1000)


# a persiana de enrolar vem fechada, do lado de fora dos vidros; no render 17 ela está aberta
# (vê-se o céu): as lâminas saem, ficam a caixa e as guias
def persiana(c):
    return (c[:, 0] < -5) & (c[:, 2] > 130) & (c[:, 2] < 211) & (c[:, 1] > 41) & (c[:, 1] < 159)


peca('SketchUp_Instance_131', 'janela', 1, 'janela', 1600, padrao='esquadria',
     mapa={'black': 'esquadria', 'Color_M00': 'esquadria', 'Color_M09': 'preto', 'Color_A04': 'esquadria'},
     tri=lambda c, n, m, t: ~vidro_janela(c, n, m, t) & ~persiana(c), extra={'parede': 'janela'})
peca('SketchUp_Instance_131', 'janela_vidro', 1, 'janela', padrao='vidro', mapa={'black': 'vidro'},
     tri=vidro_janela, extra={'parede': 'janela'})
peca('SketchUp_Instance_507', 'interruptor', 1, 'batente', 200, padrao='esquadria', extra={'parede': 'porta'})

# 02 marcenaria -----------------------------------------------------------
# guarda-roupa e armário alto sobre o nicho da cama: caixa branca, portas grafite. As
# gavetas internas (com corrediças) e o cabideiro ficam atrás das portas fechadas
DENTRO = ('group_86', 'group_109', 'group_110', 'group_111', 'group_112', 'group_113', 'group_114',
          'group_115', 'SketchUp_Instance_0')
PORTAS = ('group_81', 'group_82', 'group_105', 'group_106')
PRATELEIRAS = ('group_107', 'group_108', 'group_116')


def ultimo(c):
    return c.split('/')[1] if '/' in c else c


peca('group_80', 'armario', 2, 'sobe',
     caminho=lambda c: ultimo(c) not in DENTRO + PORTAS + PRATELEIRAS)
peca('group_80', 'armario_portas', 2, 'desliza', caminho=lambda c: ultimo(c) in PORTAS)
peca('group_80', 'prateleiras', 2, 'desce', mapa={'CINZA__': 'grafite'},
     caminho=lambda c: ultimo(c) in PRATELEIRAS)
# ripado: as ripas da cabeceira (ao longo de x) e as da parede da janela (ao longo de y)
peca('group_20', 'ripado_cabeceira', 2, 'ripado', mapa={'CINZA__': 'ripado'},
     tri=lambda c, n, m: c[:, 0] > 9.5, extra={'eixo': 'x'})
peca('group_20', 'ripado_janela', 2, 'ripado', mapa={'CINZA__': 'ripado'},
     tri=lambda c, n, m: c[:, 0] <= 9.5, extra={'eixo': 'z'})
# criado-mudo: caixa branca e gavetas grafite (as corrediças, por dentro, saem)
peca('group_142', 'criado', 2, 'sobe', branco='laca', mapa={'__Metal_Aluminum_Anodized_1': None})

# 04 mobiliário e equipamentos -------------------------------------------
# cama: tecidos com limite por papel (a malha original é que dá o caimento da colcha)
# (a colcha fica com uns 9 mil dos 17 mil triângulos do SketchUp: ver saias(), no fim)
CAMA = {'colcha': 18000, 'lencol': 6000, 'hexagono': 7000, 'listrado': 3500}


def chave_cama(m):
    if m.startswith('fut'):
        return 'hexagono'           # travesseiro de trás: hexágonos de bola (os fut_N são os gomos)
    if m.startswith('TECIDO_COLCHA_CAMA'):
        return 'colcha'
    return False


peca('SketchUp_Instance_44', 'cama', 4, 'pousa', branco='hexagono', chave=chave_cama, alvos=CAMA)
# mesa: tampo grafite e estrutura de metal preto (o SketchUp tem as duas faces de cada tubo)
peca('group_135', 'mesa', 4, 'sobe', 3200, mapa={'M09_Shadow_Night': 'preto', 'black': 'preto'},
     alvos={'grafite': 200})


def chave_cadeira(m):
    if m.startswith('COURO'):
        return 'couro'
    if m.startswith(('AÇO', 'METAL_CROMADO')):
        return 'cromo'
    return 'preto'


peca('SketchUp_Instance_50', 'cadeira', 4, 'gira', 9000, chave=chave_cadeira)
peca('SketchUp_Instance_82', 'monitor', 4, 'surge', 1500, mapa={'teladesligada_dsafasfasf01asd5f01as0f1s5dw': 'tela'})
peca('SketchUp_Instance_91', 'gabinete', 4, 'surge', 4000)

# 05 iluminação ------------------------------------------------------------
# seis spots de embutir (43 mil triângulos cada): o refletor inteiro aceso (o disco claro do
# render 17) e o aro branco
peca('group_185', 'spots', 5, 'surge', caminho=lambda c: 'group_186' in c,
     mapa={'Refletor_interno': 'spot', 'Capa_protetora': 'esquadria'}, branco='esquadria',
     alvos={'spot': 2400, 'esquadria': 1800})
peca('SketchUp_Instance_55', 'luminaria', 5, 'surge', 6000,
     # a lâmpada (material) e o bocal claro (Paint__4_), dentro da cúpula, acendem juntos
     mapa={'Paint': 'preto', 'Paint__3_': 'preto', 'material': 'lampada', 'Paint__4_': 'lampada',
           'Paint__1_': 'cromo'})

# 06 decoração -------------------------------------------------------------
# tapete redondo de bola: o desenho dos gomos é feito na experiência (sem textura no .dae)
peca('SketchUp_Instance_134', 'tapete', 6, 'piso', padrao='tapete')
peca('SketchUp_Instance_133', 'jogador', 6, 'surge', 9000, padrao='preto')
# camisa da seleção emoldurada (parede da porta)
peca('group_173', 'camisa', 6, 'surge', 4000, mapa={'Tex-Camisa-Brasil-2002-Dcav': 'cor:#f2c41c',
     'Tex-Gola-Manga-Verde': 'cor:#1f7a3a', 'Color_M09': 'preto'})
# suportes curvos de madeira clara (pinus) com as duas bolas. A de baixo é a clássica, de
# gomos pretos; a de cima vem com uma imagem no SketchUp (1 078 triângulos): a esfera (papel
# "bola_faixas") é trocada na experiência por uma lisa, branca com faixas pretas e amarelas
# desenhadas em código, como no render 18
BOLA_BRANCA, BOLA_PRETA = 'cor:#ecebe7', 'cor:#1c1c1c'
peca('group_193', 'bolas', 6, 'surge', 5000,
     mapa={'__Color_000_5': BOLA_BRANCA, 'Color_007': BOLA_PRETA, 'Soccer_ball_sizing_chart': 'bola_faixas',
           'material_26': 'pinus', 'material_26_0': 'pinus', 'material_54': 'pinus'},
     # os suportes têm só mil triângulos no SketchUp: sem simplificar (com 240 viravam estrelas)
     alvos={BOLA_BRANCA: 3000, BOLA_PRETA: 1200, 'pinus': 4000})
# livros: cada lombada com a cor do render
LOMBADAS = {
    'Laterais': 'cor:#efe8da', 'Harry_Potter_3': 'cor:#a8432e', 'Harry_Potter_4': 'cor:#d39a2c',
    'Harry_Potter_5': 'cor:#2f5f8a', 'Harry_Potter_6': 'cor:#3f6b3a', 'Harry_Potter_7': 'cor:#c8b08a',
    'c652cc1a8a170a5e8fc56f5c000cbea3': 'cor:#c23a2a', '_54f1f73fc57422ebdcba377de15c969a': 'cor:#e8d9b5',
    'def270909a0c16e7c9df657f4e4d50e1': 'cor:#2d6aa0', '_469774176bfb08803e64b599f51379f8': 'cor:#d8b23a',
    '_0e7951505bc1e72d9dcaf3665b732d99': 'cor:#ece6da',
}
peca(['group_184', 'group_178'], 'livros', 6, 'surge', 1600, padrao='cor:#efe8da', mapa=LOMBADAS)
# globo: a esfera (papel "globo") é trocada na experiência por uma esfera lisa com o mapa-múndi
# desenhado em código (render 16: oceano azul-claro, países amarelos, laranja e vermelhos). Ela
# era "cromo": manchas escuras sobre o pé creme, como uma bola de futebol
# (a esfera do mapa é a malha com imagem, SketchUV_Texture1, de 14 cm; o resto é o pé e o eixo)
peca('SketchUp_Instance_503', 'globo', 6, 'surge', 1800, mapa={'_0111_SlateGray': 'cor:#c9c8c4',
     'SketchUV_Texture1': 'globo'})
# escavadeira amarela (cores do SketchUp: corpo amarelo, braço cinza-escuro, pneus pretos)
peca('SketchUp_Instance_292', 'escavadeira', 6, 'surge', 7000, mapa={'Tire_Black1': 'cor:#1c1c1c'})
# três carrinhos lado a lado (x em cm): no render 16, da esquerda para a direita, o fórmula 1
# escuro de laterais vermelhas, o carro laranja de rodas pretas e o pequeno vermelho e branco
PRETO_CARRO = 'cor:#1c1c1d'
peca('SketchUp_Instance_395', 'carro_f1', 6, 'surge', 5000, padrao=PRETO_CARRO,
     # f1_t_* são os pneus (banda e lateral); a carroceria é __DarkBlue_ e as peças f1_f_*
     mapa={'f1_t_t': PRETO_CARRO, 'f1_t_bs2': PRETO_CARRO, '__DarkBlue_': 'cor:#a81d18', 'f1_f_tt': 'cor:#a81d18',
           'f1_f_sb': 'cor:#a81d18', 'f1_f_fus': 'cor:#a81d18', 'f1_f_fsw': 'cor:#a81d18', 'f1_f_bw': 'cor:#a81d18',
           'MAT': 'cor:#4a4a4c', 'material': 'cor:#2a2a2e', 'CROMADO': 'cromo', 'Metal_Aluminum_Anodized': 'cromo'},
     tri=lambda c, n, m: c[:, 0] > 107.5)
# (pneus com banda de rodagem: de muito perto ficam amassados; com 3 vezes mais triângulos
# melhorava pouco e o arquivo crescia 30 KB)
peca('SketchUp_Instance_395', 'carro_laranja', 6, 'surge', 7000, padrao=PRETO_CARRO,
     mapa={'_0024_OrangeRed': 'cor:#e2581c', 'material': 'cor:#e2581c', '_0102_RoyalBlue': 'cor:#2c55c4',
           '__0128_White_1': 'cor:#ecebe7', '_0132_LightGray': 'cor:#a7a7a7', 'CROMADO': 'cromo',
           'Metal_Aluminum_Anodized': 'cromo', '__Metal_Aluminum_Anodized_2': 'cromo', '__0020_Red_1': 'cor:#c0201c'},
     tri=lambda c, n, m: (c[:, 0] > 89.5) & (c[:, 0] <= 107.5))
peca('SketchUp_Instance_395', 'carrinho', 6, 'surge', 5000,
     mapa={'material_63': 'cor:#c4161a', 'material_62': 'cor:#ecebe7', 'material_64': 'cor:#b6b6b6',
           '__Charcoal_': PRETO_CARRO, 'CROMADO': 'cromo'},
     tri=lambda c, n, m: c[:, 0] <= 89.5)
# bonecos da Liga da Justiça (texturas no SketchUp): cor de cada um pelo render 17
LIGA = [
    ('BatmanBVS', 'cor:#2a2a2e'), ('SMBVSHead', 'pele'), ('SMBVSArmsHands', 'pele'), ('SMBVS', 'cor:#25418f'),
    ('WWCine1HeadHair', 'cor:#1c1410'), ('WWCine1Head', 'pele'), ('WWCine1ArmsHands', 'pele'),
    ('WWCine1Lariat', 'cor:#d0a040'), ('WWCine1Sword', 'cor:#d0a040'), ('WWCine1TorsoSkirt', 'cor:#28367a'),
    ('WWCine1', 'cor:#9c2620'), ('FLJLHeadFace', 'pele'), ('FLJLArmsHandsFingers', 'pele'), ('FLJL', 'cor:#b01e18'),
    ('CYJLHeadCyberEyeGlow', 'cor:#ff3020'), ('CYJLLegsKnee', 'cor:#3a3a3e'), ('CYJLLegsHip', 'cor:#3a3a3e'),
    ('CYJLLegsAnkle', 'cor:#3a3a3e'), ('CYJLArmsElbow', 'cor:#3a3a3e'), ('CYJL', 'cor:#a4a6ac'),
    ('Head', 'pele'), ('Hair', 'cor:#4a3020'), ('AQJL', 'cor:#d0a040'), ('Armor', 'cor:#b0782c'),
]


def chave_liga(m):
    for k, r in LIGA:
        if k in m:
            return 'cor:#c98f6a' if r == 'pele' else r
    return 'cor:#3c4a3a'


peca('SketchUp_Instance_288', 'liga', 6, 'surge', 22000, chave=chave_liga)
# homens-aranha: vermelhos com as laterais e as pernas azuis (render 16). As texturas de teia
# (movie_2) cobrem luvas e botas, vermelhas no render; "mat" são ombros, não os olhos
peca('SketchUp_Instance_286', 'aranhas', 6, 'surge', 17000,
     chave=lambda m: ('cor:#1d3f8f' if 'mat_1' in m else 'cor:#a51d19' if 'movie_2' in m else 'cor:#b3201c'))
peca('SketchUp_Instance_291', 'relogio', 6, 'surge', 3000,
     mapa={'body1': 'preto', 'steel1': 'cromo', 'dong_ho': 'cor:#f2efe8'})
# na mesa: teclado (174 mil triângulos), mouse, mousepad, caderno e porta-lápis
peca('SketchUp_Instance_58', 'teclado', 6, 'surge', 5000,
     mapa={'Tecla1sadfasdfdasfdasfasdfas': 'cor:#aa1a1a'})
peca(['SketchUp_Instance_56', 'SketchUp_Instance_57'], 'mouse', 6, 'surge', 900, padrao='cor:#1a1a1a')
peca('SketchUp_Instance_289', 'caderno', 6, 'surge', 300, padrao='cor:#efe8da', mapa={'YNK_-_Couro_Preto_01': 'preto'})
peca('SketchUp_Instance_137', 'porta_lapis', 6, 'surge', 5000)

# peças com superfícies curvas: sombreamento suave (a escavadeira, de arestas vivas, fica plana:
# sem as costuras do sombreamento suave, os vértices caem de 24 mil para uns 7 mil)
SUAVES = {'cama', 'cadeira', 'luminaria', 'bolas', 'globo', 'liga', 'aranhas', 'relogio',
          'carro_f1', 'carro_laranja', 'carrinho', 'porta_lapis', 'mouse', 'spots', 'tapete', 'camisa'}


def faces_de_fora(pid):
    """Caixas de marcenaria com um material de cada lado da mesma face."""
    return pid in {'criado', 'armario'}


def saias(m, fundo=0.02):
    """Uma aba de 2 cm para dentro em cada aresta de borda. A colcha do SketchUp é feita de
    14 painéis separados por frestas de 2 a 5 mm, e a simplificação de cada painel abre outras:
    por elas aparecia o lençol branco (linhas pontilhadas brancas na colcha grafite). Com a aba
    da cor da colcha, a fresta vira um vinco escuro, como uma costura. As abas de arestas
    vizinhas se encontram (a direção é a média nos vértices), sem frestas nas quinas."""
    import trimesh
    s = m.copy()
    s.merge_vertices()                 # as costuras do sombreamento suave não são borda
    e = s.edges_sorted
    u, inv, cnt = np.unique(e, axis=0, return_inverse=True, return_counts=True)
    borda = cnt[inv.reshape(-1)] == 1
    face = np.repeat(np.arange(len(s.faces)), 3)[borda]
    n = s.face_normals[face]
    # a normal aponta para fora da cama (o centro fica embaixo, no meio da colcha)
    lo, hi = s.bounds
    centro = np.array([(lo[0] + hi[0]) / 2, lo[1], (lo[2] + hi[2]) / 2])
    n[((s.triangles_center[face] - centro) * n).sum(1) < 0] *= -1
    bv, ij = np.unique(s.edges[borda].reshape(-1), return_inverse=True)
    ij = ij.reshape(-1, 2)
    nv = np.zeros((len(bv), 3))
    np.add.at(nv, ij[:, 0], n)
    np.add.at(nv, ij[:, 1], n)
    nv /= np.maximum(1e-9, np.linalg.norm(nv, axis=1))[:, None]
    topo = s.vertices[bv]
    k = len(bv)
    v = np.concatenate([topo, topo - nv * fundo])
    f = np.concatenate([np.stack([ij[:, 0], ij[:, 1], ij[:, 1] + k], 1),
                        np.stack([ij[:, 0], ij[:, 1] + k, ij[:, 0] + k], 1)])
    base = len(m.vertices)
    return trimesh.Trimesh(np.concatenate([m.vertices, v]), np.concatenate([m.faces, f + base]), process=False), len(ij)


def pos_peca(pc, prims):
    if pc['id'] != 'cama':
        return
    for i, (r, m) in enumerate(prims):
        if r == 'colcha':
            prims[i] = (r, saias(m)[0])
            print(f'  cama: colcha com abas nas frestas ({len(prims[i][1].faces) - len(m.faces)} triângulos)')
