"""
Projeto Solar (dormitório e home office): peças, papéis de material e ajustes
para o conversor.

Uso:  python converter.py solar modelo/solar.dae modelo/solar-raw.glb

  - origem no centro do piso do quarto;
  - as paredes do SketchUp ficam de fora (são recriadas na experiência, com as
    aberturas e o barrado), assim como detalhes invisíveis (dobradiças, parafusos);
  - o relógio ganha o centro, a normal e o raio do mostrador (desenhado na experiência).
"""
import numpy as np
from projetos import pecas

GERADOR = 'converter.py (Solar)'
CX, CY = 456.0, 299.5          # centro do quarto (cm, coordenadas SketchUp)
MATCOLOR = {}                  # preenchido pelo conversor


# ---------------------------------------------------------------- papéis de material
def role(sk_mat, piece):
    m = sk_mat
    if m.startswith('edge_color'):
        return None
    if m == 'Cinza':
        return 'laca'
    if m.startswith('laca_branca'):
        return 'madeira'
    if m.startswith('Linha-Nativa'):
        return 'piso'
    if piece.startswith('porta') and m in ('M00_Soft_Cloud', 'material'):
        return 'terracota'
    if piece.endswith('macaneta'):
        return 'cromo'
    if 'Metal_Aluminum' in m or 'Corrogated' in m or 'Metal_Seamed' in m:
        return 'metal'
    if m.startswith('TOMADAS') or m == 'PVC_-_MM':
        return 'branco'
    if m.startswith('Vidro'):
        return 'vidro'
    if m.startswith('CadeiraOpenBaixaBranco'):
        return {'CadeiraOpenBaixaBranco-Tela': 'tela', 'CadeiraOpenBaixaBranco-Cromo': 'cromo',
                'CadeiraOpenBaixaBranco-Preto': 'cromo', 'CadeiraOpenBaixaBranco-CouroBraços': 'cromo'}[m]
    if piece == 'pendente':
        if m == 'Color_E03':
            # segunda esfera exatamente sobre o vidro: as duas brigavam (manchas no globo)
            return None
        if m == 'HL_-_Vidro_Branco':
            return 'globo'
        if m == 'HL_-_Metal_Bronze':
            return 'bronze'
        return 'preto'
    if piece == 'letreiro':
        return 'letreiro'
    if piece == 'relogio':
        if 'cromados' in m or 'mechan' in m:
            return 'cromo'
        if m.startswith('ponteiro_segundos'):
            return 'vermelho'
        if 'ponteiro' in m:
            return 'preto'
        if m.startswith('vidro'):
            return 'vidro'
        if m.startswith('fundo'):
            return 'mostrador'          # recebe o mostrador desenhado na experiência
        return 'esmalte'                # corpo do despertador
    if piece == 'cortina':
        return 'cortina'
    if piece == 'cabideiro':
        return 'cromo'
    if piece == 'livros':
        # material_57 é o miolo (corte das páginas, em cima, embaixo e virado para o
        # quarto); cada livro tem a própria capa
        if m == 'material_57':
            return 'paginas'
        return 'livro:' + m
    if piece == 'planta':
        if m == 'Oruy_-_Couro_Caramelo' or 'Leather' in m:
            return 'couro'
        return 'planta:' + m
    if piece == 'notebook':
        papeis = {'__Color_009_2': 'aluminio', '_96_96_96': 'tecla', '__Charcoal_': 'tecla',
                  '__Color_008_1': 'monitor', 'black1': 'tecla', 'Color_001': 'papel',
                  'Color_M03': 'cortica', '_150_150_150': 'tecla'}   # Color_M03: mousepad de cortiça (render)
        if m in papeis:
            return papeis[m]
        col = MATCOLOR.get(m)
        if col is not None and max(col) < 0.25:
            return 'preto'
        if m == 'Color_001':
            return 'branco'
        return 'cinza'
    return 'branco'


# ---------------------------------------------------------------- peças
# (nome do nó SketchUp, id da peça, categoria, animação, simplificação alvo)
PIECES, add = pecas()


def cama_partes(m, c):
    """O jogo de cama vem como um único componente: separa por material e por
    parte conexa (c, em metros). Devolve (peça, papel) ou None para descartar."""
    (x0, y0, _), _ = c.bounds
    if m == 'ALMOFADAS1':
        # cópia exata das duas almofadas da frente (que também existem em cinza_3):
        # as duas cópias brigavam pela mesma superfície
        return None
    if m.endswith('cinza_1'):
        return 'cama', 'estofado'       # cabeceira estofada e laterais da base
    if m.endswith('cinza_2'):
        return 'cama', 'pe'
    if m.endswith('cinza_5'):
        return 'cama', 'manta'          # edredom
    if m.endswith('cinza_4'):
        return 'almofadas', 'travesseiro'
    if m.endswith('cinza_3'):
        if x0 > 0.5 and y0 > 0.45:
            return 'almofadas', 'almofada'
        return 'cama', 'lencol'         # colchão com lençol e a faixa dobrada sobre o edredom
    return None


# 01 layout ---------------------------------------------------------------
add('group_34', 'laje', 0, 'base')
for g in ('group_122', 'group_123', 'group_124'):
    add(g, 'piso_' + g, 1, 'piso')
for i in (14, 15, 16, 17, 18, 19, 20, 21, 22):
    add(f'SketchUp_Instance_{i}', f'piso_{i}', 1, 'piso')
add('group_121', 'teto', 1, 'teto')
# portas: só batentes e maçanetas (dobradiças e parafusos são invisíveis a esta escala)
for g in ('group_2', 'group_3', 'group_6'):
    add(g, 'porta1_batente_' + g, 1, 'batente', extra={'parede': 'xmin'})
for g in ('group_23', 'group_24', 'group_27'):
    add(g, 'porta2_batente_' + g, 1, 'batente', extra={'parede': 'ymin'})
# maçanetas do lado de dentro (as de fora não aparecem)
add('SketchUp_Instance_2', 'porta1_macaneta', 1, 'batente', target=900, extra={'parede': 'xmin'})
add('SketchUp_Instance_8', 'porta2_macaneta', 1, 'batente', target=900, extra={'parede': 'ymin'})
add('SketchUp_Instance_80', 'janela', 1, 'janela', extra={'parede': 'ymax'})
add('group_33', 'interruptor', 1, 'batente', target=120, extra={'parede': 'xmin'})

# 02 marcenaria -----------------------------------------------------------
add('group_44', 'bancada', 2, 'sobe')
# sem simplificar: a simplificação apagava as frentes finas das gavetas
add('group_45', 'gaveteiro', 2, 'desliza')
for g in ('group_38', 'group_39', 'group_40', 'group_41', 'group_42'):
    add(g, 'bancada_' + g, 2, 'sobe')
add('group_119', 'ripado_bancada', 2, 'ripado', extra={'eixo': 'x'})
add('group_120', 'ripado_cabeceira', 2, 'ripado', extra={'eixo': 'z'})
for i in range(71, 107):
    add(f'group_{i}', f'marcenaria_{i}', 2, 'desce')
add('SketchUp_Instance_13', 'cabideiro', 2, 'desce')

# 04 mobiliário ------------------------------------------------------------
# tecidos sem simplificação: a malha original é que dá o caimento (e evita que uma
# camada atravesse a outra)
add('SketchUp_Instance_23', 'cama', 4, 'pousa', partes=cama_partes)
add('SketchUp_Instance_33', 'cadeira', 4, 'gira', target=7000)

# 05 iluminação ------------------------------------------------------------
add('SketchUp_Instance_9', 'pendente', 5, 'pendura')

# 06 decoração -------------------------------------------------------------
add('SketchUp_Instance_23', 'almofadas', 6, 'cai', partes=cama_partes)
add('SketchUp_Instance_200', 'cortina', 6, 'cortina', target=12000, extra={'parede': 'ymax'})
add('SketchUp_Instance_202', 'livros', 6, 'surge')
add('SketchUp_Instance_12', 'letreiro', 6, 'surge')
add('SketchUp_Instance_178', 'relogio', 6, 'surge', target=14000)
add('SketchUp_Instance_195', 'planta', 6, 'surge', target=5000, alvos={'planta:Material_23': 4500})
# a folha de papel ao lado é plana e tinha metade dos triângulos: ela é que simplifica
add('SketchUp_Instance_81', 'notebook', 6, 'surge', alvos={'papel': 400})


# peças com superfícies curvas: sombreamento suave
SUAVES = {'cama', 'almofadas', 'cortina', 'cadeira', 'planta', 'relogio', 'pendente',
          'porta1_macaneta', 'porta2_macaneta'}


def faces_de_fora(pid):
    # módulos de marcenaria com um material de cada lado da mesma face
    return pid.startswith(('marcenaria', 'bancada'))


def mostrador(prims):
    """Centro, normal (para fora, do lado do vidro) e raio do fundo do relógio."""
    f = prims['mostrador']
    tri = f.triangles
    cr = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])
    area = np.linalg.norm(cr, axis=1)
    centro = (tri.mean(1) * area[:, None]).sum(0) / area.sum()
    # as faces podem vir com orientação misturada: alinha todas antes de somar
    ref = cr[np.argmax(area)]
    cr = cr * np.sign(cr @ ref)[:, None]
    normal = cr.sum(0)
    normal /= np.linalg.norm(normal)
    # o vidro fica na frente do mostrador
    vidro = prims['vidro'].vertices.mean(0)
    if (vidro - centro) @ normal < 0:
        normal = -normal
    d = f.vertices - centro
    d -= np.outer(d @ normal, normal)
    raio = float(np.percentile(np.linalg.norm(d, axis=1), 98))
    return dict(centro=centro.round(5).tolist(), normal=normal.round(5).tolist(), raio=round(raio, 5))


def pos_peca(pc, prims):
    if pc['id'] == 'relogio':
        pc['extra']['mostrador'] = mostrador(dict(prims))
