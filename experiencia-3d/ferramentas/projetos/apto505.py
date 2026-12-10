"""
Projeto Apartamento 505 (estar, jantar, cozinha, dormitório e banho, 32 m²):
peças, papéis de material e ajustes para o conversor.

Uso:  python converter.py apto505 modelo/505.dae modelo/505-raw.glb

  - origem no centro do piso do apartamento (o piso acabado está em z = 10 cm);
  - as paredes vêm do próprio .dae (com as pinturas bordô, branca e verde e as
    aberturas) e são divididas por posição; o corte de casa de bonecas é da
    experiência (segmentos em src/projetos/apto505.js);
  - dobradiças (22 mil triângulos cada), parafusos e a lixeira embutida ficam de fora;
  - o modelo tem 8,4 milhões de triângulos: quase tudo que é comprado pronto
    (louças, plantas, eletros, objetos) é simplificado, com mais detalhe no que se vê
    de perto (banho, roupas, espelhos, objetos finos).
"""
import numpy as np
from projetos import pecas

GERADOR = 'converter.py (505)'
CX, CY, Z0 = 366.0, 242.5, 10.0   # centro do apartamento (cm, SketchUp) e cota do piso
MATCOLOR = {}                      # preenchido pelo conversor
COR_ARESTA = {}                    # idem: cor média das texturas (que não vêm no .dae)
USA_COR_DAS_ARESTAS = True
SKIP = ('parafuso', 'obradiça', 'ccLab_', 'Lixeira_de_Embutir')
AGRUPA_VERTICES = True             # junta vértices em grade nas peças de mil partes soltas
# só nestas (palha do pendente e folhas): nas demais a junção em grade amassava a forma
# (privada, espelhos, puxadores) e o que se vê de perto fica com a simplificação normal
AGRUPA_PECAS = {'pendente'}
# plantas: simplificadas folha a folha (converter.py, folhagem), sem a junção em grade
FOLHAGEM = {'palmeira', 'planta_banho', 'bonsai_quarto', 'bonsai_cozinha', 'plantas_rack', 'cacto'}

# ---------------------------------------------------------------- papéis de material
# materiais do projeto (pintura, marcenaria, revestimentos): cores vêm dos renders
GERAL = {
    # auxiliar do SketchUp (vermelho puro a 20%): o Lumion não mostra; aqui brigava com o bordô do forno
    '__auto_': None,
    # vidros de objetos comprados prontos (lâmpada, mostrador, potes)
    'glass_bulb': 'vidro', '__auto_16': 'vidro', 'AD_Glass': 'vidro',
    'VERDE_LÉSBICO_': 'verde',
    'ESPINHA_DE_PEIXE_LEROY_': 'piso',
    'PASTILHA_PISO': 'pastilha', 'subway_tile1_2.0': 'pastilha',
    'zellige_verde_': 'zellige',
    'GRANITO_PITAYA': 'granito',
    'Glass_Basic_01': 'canelado', '__Translucent_Glass_Gray_1': 'canelado',
    'D06_Sunflower_Bright': 'dourado', 'Gold1': 'dourado', 'Metal_Brass1': 'dourado',
    'METAL_DOURADO': 'dourado', '__0046_Gold_2': 'dourado',
    'madeira_escura_': 'madeira', 'madeira_escura__3': 'madeira', 'Wood_Veneer_15_1K': 'madeira',
    'Wood_Veneer_15_1K_0': 'madeira', 'Móveis_Madeira': 'madeira', 'Móveis_Madeira_2': 'madeira',
    '__Wood_Veneer_02_2': 'madeira', 'imbuia_mel_nova_vertical': 'madeira', 'Formica_Laminate_Dark': 'madeira',
    'porta_madeira': 'porta',
    'Generic2': 'sofa', 'Generic2_5648': 'sofa', 'Generic_2': 'sofa',
    'tecido_linho_natural_cru': 'sofa', 'tecido_linho_natural_cru_5649': 'sofa',
    'WhatsApp_Image_2023-02-01_at_08.18.2': 'veludo', 'WhatsApp_Image_2023-02-01_at_08.18.2_2': 'veludo',
    'WhatsApp_Image_2023-02-01_at_08.18.3': 'veludo', 'material_20': 'veludo',
    'material_12': 'veludo',
    'Material_8': 'cortina', 'Material_8_1': 'cortina',
    'Texture_1.jpeg2': 'tapete',
    'couro_marrom': 'couro',
    'Adamas_-_louça_branca': 'louca', 'Adamas_-_plástico_branco': 'louca',
    'Salar': 'terrazzo', 'Salar_4': 'terrazzo', 'Concrete_05': 'terrazzo',
    'KK_MÁRMORE_BRANCO': 'terrazzo',
    '__Mirror_01_1': 'espelho', '__Mirror_02_1': 'espelho', 'MAT2': 'espelho',
    'Vidro_comum': 'vidro', 'Vidro_Incolor_-_MM': 'vidro', 'Glass': 'vidro',
    'Translucent_Glass_Dark_Green': 'vidro', '__Translucent_Glass_Gray_4': 'vidro',
    'Glass_Realtime1': 'vidro', 'PVC_-_MM': 'esquadria', 'material129': 'esquadria',
    '_0050_LemonChiffon': 'spot', '_237_237_237': 'esquadria',
    'Emissivo': 'lampada',
}
METAIS = ('metal', 'cromad', 'alumin', 'inox', 'chrome', 'steel', 'aço', 'silver', 'lexxa', 'ferro')

# padrões de cada peça: paredes, marcenaria e o metal de cada ambiente
#   pintura: papel do branco e do bordô; metal: cromo (cozinha), dourado (banho), cobre
PADRAO = {}


def cor(m):
    """Cor do SketchUp para objetos comprados prontos (decoração, eletros)."""
    c = MATCOLOR.get(m) or COR_ARESTA.get(m)
    if not c:
        return 'cor:#d9d5cf'
    q = [min(255, int(round(v * 255 / 17)) * 17) for v in c[:3]]
    return 'cor:#%02x%02x%02x' % tuple(q)


def role(m, pid):
    if m.startswith('edge_color') or m == 'material_1':
        return None
    cfg = PADRAO.get(pid, {})
    if m in cfg.get('mapa', {}):
        return cfg['mapa'][m]
    if m == 'PRAIA_BRANCA_SUVINIL_':
        return cfg.get('branco', 'laca')
    if m == 'BORDÔ_MARCENARIA_':
        return cfg.get('bordo', 'bordo')
    if m in GERAL:
        return GERAL[m]
    if 'padrao' in cfg:
        return cfg['padrao']
    if any(k in m.lower() for k in METAIS):
        return cfg.get('metal', 'cromo')
    return cor(m)


PIECES, add = pecas()

# plantas e esculturas vêm do 3D Warehouse com textura e sem cor: cores tiradas dos renders
FOLHA, FOLHA_CLARA, CAULE = 'cor:#556b2f', 'cor:#668833', 'cor:#667733'
TERRA, CARAMELO = 'cor:#3b2b1e', 'cor:#bb6633'


def peca(sk, pid, cat, anim, target=None, **kw):
    cfg = {k: kw.pop(k) for k in ('branco', 'bordo', 'metal', 'padrao', 'mapa') if k in kw}
    if cfg:
        PADRAO[pid] = cfg
    kw.setdefault('agrupa', 'folhas' if pid in FOLHAGEM else pid in AGRUPA_PECAS)
    add(sk, pid, cat, anim, target=target, **kw)


# ---------------------------------------------------------------- paredes
# divididas por posição (cm): as quatro faces externas e as internas
def faixa_parede(nome):
    def f(c, n, m):
        x, y = c[:, 0], c[:, 1]
        lab = np.full(len(c), 'int', dtype=object)
        interno = np.ones(len(c), bool)
        regras = [
            ('sul', y <= 15.5),
            ('quarto', (y >= 469.5) | ((y >= 431.5) & (x <= 273.5))),
            ('norte', (y >= 414.5) & (x >= 273.5)),
            ('oeste', x <= 16.5),
            ('leste', x >= 715.5),
        ]
        for k, sel in regras:
            sel = sel & interno
            lab[sel] = k
            interno &= ~sel
        # internas: banho, quarto e cozinha
        lab[interno & (x <= 218.5) & (y <= 180.5)] = 'int_banho'
        lab[interno & (x > 218.5) & (x < 501) & (y <= 180.5)] = 'int_hall'
        lab[interno & (x >= 256.5) & (x <= 273.5) & (y > 180.5)] = 'int_quarto'
        lab[interno & (x < 256.5) & (y > 164.5) & (y <= 180.5)] = 'int_banho'
        lab[interno & (x >= 501)] = 'int_cozinha'
        # o fundo das paredes (virado para baixo, no piso) não aparece
        ok = n[:, 2] > -0.9
        return (lab == nome) & ok
    return f


PAREDES = ['sul', 'quarto', 'norte', 'oeste', 'leste', 'int_banho', 'int_hall', 'int_quarto', 'int_cozinha']
for nome in PAREDES:
    externa = not nome.startswith('int')
    extra = {'parede': nome} if externa else {}
    # os revestimentos de zellige do box são da parede onde estão
    peca(['group_325', 'group_234', 'group_400'], 'parede_' + nome, 1, 'parede',
         branco='parede', bordo='bordo_parede', mapa={'material': 'verde'},
         tri=faixa_parede(nome), extra=extra)

# 01 layout ---------------------------------------------------------------
LAJE = ('Lisanne_Metal', '__0128_White_1')
peca('group_159', 'laje', 0, 'base', padrao='base', mat_filter=lambda m: m in LAJE)
peca('group_159', 'piso_madeira', 1, 'piso', mat_filter=lambda m: m == 'ESPINHA_DE_PEIXE_LEROY_')
peca('group_159', 'piso_banho', 1, 'piso', mat_filter=lambda m: m in ('PASTILHA_PISO', 'subway_tile1_2.0'))
peca('group_159', 'piso_box', 1, 'piso', mat_filter=lambda m: m == 'zellige_verde_')
peca('group_401', 'teto', 1, 'teto', branco='teto', bordo='bordo_parede')
peca('group_350', 'soleira', 1, 'piso', padrao='granito')
# portas: folha, batente e fechadura. Só a fechadura (16 mil triângulos) é simplificada:
# com um limite para a peça toda, a folha bordô perdia triângulos e o branco aparecia
peca('SketchUp_Instance_336', 'porta_entrada', 1, 'batente', alvos={'inox': 700}, metal='inox',
     mapa={'material': 'porta', 'material_14': 'inox', 'material_26': 'porta', 'material_15': 'inox'},
     extra={'parede': 'sul'})
peca('SketchUp_Instance_281', 'porta_quarto', 1, 'batente', alvos={'inox': 700}, metal='inox',
     mapa={'material': 'porta', 'material_14': 'inox', 'material_26': 'porta', 'material_15': 'inox'})
peca('group_326', 'porta_banho', 1, 'batente', alvos={'inox': 700}, metal='inox',
     mapa={'material': 'porta', 'material_14': 'inox', 'material_26': 'porta', 'material_15': 'inox'})
peca('SketchUp_Instance_482', 'janela_sala', 1, 'janela', 1400, padrao='esquadria', mapa={'Vidro_comum': 'vidro'},
     extra={'parede': 'norte'})
peca('SketchUp_Instance_275', 'janela_sala2', 1, 'janela', 1400, padrao='esquadria', extra={'parede': 'norte'})
peca('SketchUp_Instance_711', 'janela_quarto', 1, 'janela', 1400, padrao='esquadria', mapa={'Vidro_comum': 'vidro'},
     extra={'parede': 'quarto'})
peca(['Interruptor_simples', 'SketchUp_Instance_295', 'group_405'], 'interruptores', 1, 'batente', 400,
     padrao='esquadria', bordo='esquadria')

# 02 marcenaria -----------------------------------------------------------
# cozinha: armários de baixo (sem forno, lava e seca, bancada e cuba, que são da fase 04)
COZ_EQUIP = ('SketchUp_Instance_141', 'SketchUp_Instance_143', 'SketchUp_Instance_166', 'group_253')
peca('group_236', 'cozinha_baixo', 2, 'sobe', 4500, branco='laca', metal='dourado',
     caminho=lambda c: not any(k in c for k in COZ_EQUIP))
peca('group_253', 'bancada_cozinha', 2, 'sobe', 2000, metal='inox',
     caminho=lambda c: 'group_256' in c)
# armários de cima: carcaça e uma peça por porta de vidro canelado (descem uma a uma)
PORTAS_ALTAS = ['group_196', 'group_203', 'group_208', 'group_213', 'group_217', 'group_222', 'group_226', 'group_231']
peca('group_163', 'cozinha_alto', 2, 'desce', 3000, branco='laca', skip=tuple(PORTAS_ALTAS))
for g in PORTAS_ALTAS:
    peca(g, 'cozinha_porta_' + g, 2, 'desce', 1600, branco='laca')
peca(['group_158', 'group_41'], 'prateleira_cozinha', 2, 'desce', 1500, padrao='preto',
     mapa={'madeira_escura_': 'madeira'})
peca(['group_339', 'group_0', 'group_8'], 'prateleira_cozinha2', 2, 'desce', 800, padrao='preto',
     mapa={'madeira_escura_': 'madeira'})
# dormitório: armário aberto e gavetas
peca('group_83', 'closet', 2, 'sobe', 3000, branco='laca', caminho=lambda c: 'group_129' in c,
     mapa={'mat0': 'laca'})
# gavetas: os puxadores concha dourados são vistos de perto. Cada face do puxador tem metal de
# um lado e bordô do outro (as duas brigavam: "papel amassado"): fica só a de fora
# (faces_de_fora). As corrediças telescópicas, por dentro, saem
peca('group_83', 'closet_gavetas', 2, 'desliza', 8000, metal='dourado', caminho=lambda c: 'group_84' in c,
     skip=('Corredi',), mapa={'Color_M03': 'bordo'}, alvos={'dourado': 12000, 'bordo': 6000})
# banho: gabinete de madeira
peca('group_24', 'gabinete_banho', 2, 'sobe', 1500, caminho=lambda c: 'group_30' in c)
# estar e jantar: banco, painel ripado em arco, rack e prateleira
peca('group_68', 'banco', 2, 'sobe', 1500, caminho=lambda c: 'group_69' in c)
peca('group_290', 'ripado', 2, 'ripado', extra={'eixo': 'z'})
# rack: o corpo (painéis de 1 a 2 cm) não passa pela simplificação, que achata painel fino
# primeiro; só a frente ripada é simplificada
peca('group_351', 'rack', 2, 'sobe', caminho=lambda c: 'group_390' in c and 'group_398' not in c)
peca('group_351', 'rack_ripado', 2, 'sobe', 5000, caminho=lambda c: 'group_398' in c, agrupa=False)
peca('group_1', 'prateleira_sala', 2, 'desce', 1500, padrao='preto', mapa={'madeira_escura_': 'madeira'},
     caminho=lambda c: 'SketchUp_Instance_0' not in c)
peca('group_309', 'aparador', 2, 'sobe', 2500)

# 04 mobiliário e equipamentos -------------------------------------------
peca('SketchUp_Instance_745', 'sofa', 4, 'pousa', 12000, mapa={'MaterialASDFASDFASDFASDF300': 'sofa', 'Generic_2': 'madeira'})
peca('SketchUp_Instance_472', 'mesa', 4, 'pousa', 3000)
peca('group_65', 'cadeira1', 4, 'gira', 5000, padrao='veludo', metal='dourado',
     mapa={'_0131_Silver': 'dourado', '_0057_DarkKhaki': 'dourado', '__0057_DarkKhaki_1': 'dourado',
           '_0021_DarkRed': 'veludo'})
peca('group_348', 'cadeira2', 4, 'gira', 5000, padrao='veludo', metal='dourado',
     mapa={'_0131_Silver': 'dourado', '_0057_DarkKhaki': 'dourado', '__0057_DarkKhaki_1': 'dourado',
           '_0021_DarkRed': 'veludo'})
peca('group_68', 'banco_estofado', 4, 'cai', 6000, padrao='veludo',
     caminho=lambda c: 'group_69' not in c)
# cama: o SketchUp usa o mesmo tecido em travesseiros de cores diferentes e couro na manta;
# os papéis vêm de cada parte, como no render 12: travesseiros verdes atrás e brancos na
# frente, lençol e edredom brancos, manta verde nos pés
CAMA = {'MENTON_0': 'lencol', 'MENTON_5': 'lencol', 'MENTON_7': 'travesseiro', 'MENTON_8': 'travesseiro',
        'MENTON_3': 'colchao', 'MENTON_6': 'travesseiro', 'MENTON_9': 'lencol'}


def papel_cama(caminho, m):
    if m.startswith('edge_color'):
        return None
    return CAMA.get(caminho.split('/')[-1])


peca('SketchUp_Instance_236', 'cama', 4, 'pousa', 18000, papel_caminho=papel_cama,
     mapa={'_Buddemeyer_Jogo_de_cama_Menton_Tecido_Bege_e_Branco_4': 'colchao',
           '_Buddemeyer_Jogo_de_cama_Menton_Tecido_Bege_e_Branco_5': 'colchao'})
peca('SketchUp_Instance_307', 'criado', 4, 'pousa', 10000, metal='preto', mapa={'Ferro1': 'preto'})
peca('SketchUp_Instance_320', 'geladeira', 4, 'sobe', 3500, padrao='eletro',
     mapa={'LOGO_E_ITENS_BRANCOS': 'eletro', 'ITENS_CINZA': 'eletro_cinza'})
peca('group_236', 'forno', 4, 'surge', 2500, padrao='eletro', caminho=lambda c: 'SketchUp_Instance_143' in c,
     mapa={'metal_forno': 'eletro_cinza', 'botao': 'inox', 'metal': 'inox', 'metal_7': 'inox'})
peca('group_236', 'lavadora', 4, 'surge', padrao='eletro', caminho=lambda c: 'SketchUp_Instance_166' in c)
peca('group_253', 'cooktop', 4, 'surge', 3500, padrao='eletro', caminho=lambda c: 'SketchUp_Instance_84' in c)
peca('group_253', 'cuba_cozinha', 4, 'surge', 8000, metal='inox',
     caminho=lambda c: 'group_254' in c or 'SketchUp_Instance_133' in c,
     mapa={'PVC_-_Branco': 'louca', '__auto_3': 'inox', '__auto_6': 'inox', '__auto_4': 'inox', '__auto_2': 'inox'})
peca('group_9', 'vaso', 4, 'pousa', 10000, metal='dourado')
# cuba de apoio: 79 mil triângulos na louça e 110 mil na torneira; com um limite só, a louça
# ficava amassada. Limite por papel e sem junção em grade
peca('group_24', 'cuba_banho', 4, 'pousa', metal='dourado', caminho=lambda c: 'group_25' in c,
     alvos={'terrazzo': 8000, 'dourado': 4500}, agrupa=False)
peca('SketchUp_Instance_355', 'chuveiro', 4, 'surge', 18000, metal='dourado',
     mapa={'PLASTICO_LEXXA': 'dourado', 'MANGUEIRA_LEXXA': 'dourado', 'CHUVEIRINHO_LEXXA': 'dourado'})
peca('SketchUp_Instance_469', 'box', 4, 'sobe', metal='dourado')
peca('group_351', 'tv', 4, 'surge', 700, padrao='preto', caminho=lambda c: 'SketchUp_Instance_227' in c)
peca('SketchUp_Instance_712', 'tv_quarto', 4, 'surge', 2500, padrao='preto')

# 05 iluminação ------------------------------------------------------------
peca('group_347', 'spots', 5, 'surge')
peca('SketchUp_Instance_718', 'pendente', 5, 'pendura', 9000, padrao='palha',
     mapa={'Undefined3': 'preto', 'Undefined7': 'preto', '__0128_White_1': 'lampada'})
peca('SketchUp_Instance_249', 'pendente_hall', 5, 'pendura', 8000, padrao='preto',
     mapa={'glass_bulb': 'lampada', 'light1': 'lampada'})
peca('SketchUp_Instance_486', 'luminaria_piso', 5, 'sobe', 5500, metal='cobre', mapa={'Al_-_Branco': 'cobre',
     'material_46': 'cobre', 'Color_E01': 'cobre'})
peca('SketchUp_Instance_276', 'arandela_banho', 5, 'surge', metal='preto',
     mapa={'Bella_-_Vidro_Opalino1': 'lampada'})
peca('SketchUp_Instance_306', 'arandela_quarto', 5, 'surge', metal='preto',
     mapa={'Bella_-_Vidro_Opalino1': 'lampada'})

# 06 decoração -------------------------------------------------------------
peca('group_46', 'cortina', 6, 'cortina', 7600, extra={'parede': 'norte'})
peca('SketchUp_Instance_744', 'tapete', 6, 'piso', 3000)
peca('group_322', 'quadro_sala1', 6, 'surge', padrao='quadro', mapa={'Color_M09': 'preto', 'Color_M00': 'preto'})
peca('group_336', 'quadro_sala2', 6, 'surge', padrao='quadro', mapa={'Color_M09': 'preto', 'Color_M00': 'preto'})
peca('SketchUp_Instance_481', 'quadro_quarto', 6, 'surge', padrao='quadro', mapa={'Color_M09': 'preto', 'Color_M00': 'preto'})
peca('group_332', 'espelho_sala', 6, 'surge', metal='cobre', mapa={'Color_M07': 'cobre', '__Color_M07_2': 'cobre'})
peca('SketchUp_Instance_234', 'espelho_quarto', 6, 'surge')
# espelhos: o vidro não é simplificado (é uma chapa de 1 cm; simplificada, a frente e o
# fundo se cruzavam e o fundo cinza aparecia em cacos de triângulo)
peca('Espelho_Ipanema', 'espelho_hall', 6, 'surge', 6000, metal='inox', mapa={'__auto_1': 'espelho'},
     alvos={'espelho': 4000}, agrupa=False)
# banho: o disco liso (material_1) é o vidro; o anel (material_2) é a moldura preta fina
peca('group_330', 'espelho_banho', 6, 'surge', 7000, padrao='preto', agrupa=False, alvos={'espelho': 2000},
     mapa={'_323898_decora_material_1': 'espelho', '_323898_decora_material_2': 'preto',
           '_323898_decora_material_4': 'couro'})
peca('SketchUp_Instance_717', 'palmeira', 6, 'surge', 6000, padrao=FOLHA, folhas={FOLHA},
     alvos={FOLHA: 9000, 'palha': 1500, 'madeira': 1200},
     mapa={'Ravenala_17072019_STVOL': CAULE, 'Ravenala_17072019_STVOL_1': CAULE, 'material': CAULE,
           'ROTTAN_POT_17072019': 'palha', 'SOIL_1': TERRA, 'wood_0901': 'madeira', 'wood_0901_1_1': 'madeira'})
peca('group_340', 'planta_banho', 6, 'surge', 5000, padrao=FOLHA, alvos={FOLHA: 12000},
     mapa={'Oruy_-_Couro_Nude': 'cor:#bb8866', 'material': 'louca', 'material_95': 'louca',
           'material_96': 'louca', 'vaso': 'louca'})
# o "bonsai" do quarto é um cacto: o corpo leva o alvo (com 168 triângulos virava folhas
# pontudas) e os espinhos (48 mil triângulos de estrelinhas) saem, porque reduzidos viravam confete
peca('SketchUp_Instance_278', 'bonsai_quarto', 6, 'surge', 3000, padrao=CAULE, alvos={CAULE: 4000},
     mapa={'Vegetation_Bark_Cedar': None, 'gres_rustico': 'cor:#885533', 'land-soil-pebbles': TERRA})
peca('SketchUp_Instance_488', 'bonsai_cozinha', 6, 'surge', 3500, padrao=CAULE, alvos={FOLHA: 9000},
     mapa={'material_132': FOLHA, 'material_133': FOLHA, 'material_134': 'louca', 'material_134_5647': TERRA})
peca('group_351', 'plantas_rack', 6, 'surge', 2500, caminho=lambda c: 'SketchUp_Instance_228' in c, alvos={FOLHA_CLARA: 10000},
     padrao=FOLHA_CLARA, mapa={'Material_1': TERRA})
peca('group_351', 'alexa_sala', 6, 'surge', 1500, caminho=lambda c: 'SketchUp_Instance_226' in c)
peca('group_50', 'cacto', 6, 'surge', 5000, padrao=FOLHA,
     mapa={'_0014_DarkSalmon': 'louca', '_0131_Silver': 'louca', 'Material__14': TERRA, 'ToalheiroFit8': 'louca'})
# fruteira: o cesto de arame do arquivo (191 mil triângulos) sai e é refeito em código
# (apto505.js, criaFruteira); as frutas ficam com detalhe próprio, para serem reconhecidas
BANANA, LARANJA, MACA = 'cor:#ddaa33', 'cor:#dd7722', 'cor:#992211'
peca('group_291', 'frutas', 6, 'surge', agrupa=False,
     mapa={'Material__7': None, 'banana1': BANANA, 'material90': LARANJA,
           'MAÇA_DO_SKETCHFAB_-_HP_Material__35': MACA},
     alvos={BANANA: 2600, LARANJA: 2000, MACA: 1500})
peca(['group_7', 'group_329'], 'potes', 6, 'surge', 7000, metal='dourado', branco='louca')
peca(['SketchUp_Instance_239', 'SketchUp_Instance_232', 'SketchUp_Instance_351'], 'utensilios', 6, 'surge', 9000,
     mapa={'Color_B01': 'madeira', '__auto_21': 'preto'})
peca(['SketchUp_Instance_485', 'SketchUp_Instance_470'], 'esculturas', 6, 'surge', 6000, padrao=CARAMELO,
     mapa={'Color_M08': 'preto', 'Stacy_Hair': 'preto'})
peca('group_1', 'escultura_prateleira', 6, 'surge', 3000, caminho=lambda c: 'SketchUp_Instance_0' in c,
     padrao=CARAMELO, mapa={'Stacy_Hair': 'preto', 'madeira_escura_': 'madeira'})
peca('SketchUp_Instance_235', 'roupas', 6, 'surge', 10000)
# cabideiro: a costura da sacola (30 mil triângulos) sai; lona, jeans e trilho com limite próprio
# (com um limite só e a junção em grade, a sacola virava um triângulo branco)
SACOLA, JEANS = 'cor:#e0d3bd', 'cor:#3e4a5c'
peca('group_299', 'cabideiro', 6, 'surge', agrupa=False,
     mapa={'ModelUp_Tote-bag_Stitches': None, 'ModelUp_Tote-bag_Two-Sided-Canvas': SACOLA,
           'jeans_wardrobe_2_1': JEANS, '_2': JEANS, 'CO': 'cobre', 'ferro_preto': 'preto'},
     alvos={SACOLA: 4000, JEANS: 3000, 'cobre': 1500})
peca('group_305', 'cesto_banho', 6, 'surge', 10000)
peca(['SketchUp_Instance_459', 'SketchUp_Instance_460', 'SketchUp_Instance_265', 'SketchUp_Instance_233',
      'SketchUp_Instance_273', 'SketchUp_Instance_274', 'SketchUp_Instance_264', 'SketchUp_Instance_468',
      'group_235', 'group_304', 'group_321', 'SketchUp_Instance_318', 'SketchUp_Instance_334', 'group_161',
      'group_162', 'SketchUp_Instance_296', 'SketchUp_Instance_353', 'SketchUp_Instance_467'],
     'acessorios_banho', 6, 'surge', 12000, metal='dourado',
     mapa={'Material_7': 'cor:#7e1a12'},   # a toalha de rosto é bordô no render 1
     # suportes dourados, porta-papel e toalha são vistos de perto: limite por papel
     alvos={'dourado': 14000, 'cor:#d9d5cf': 5000, 'cor:#7e1a12': 6000, 'terrazzo': 4000,
            'cor:#dddddd': 3000})
peca('SketchUp_Instance_308', 'despertador', 6, 'surge', 5000)
peca(['SketchUp_Instance_479', '_3DGeom_7', 'SketchUp_Instance_480'], 'objetos_quarto', 6, 'surge', 8000)

SUAVES = {'sofa', 'cama', 'cadeira1', 'cadeira2', 'banco_estofado', 'cortina', 'palmeira', 'planta_banho',
          'bonsai_quarto', 'bonsai_cozinha', 'plantas_rack', 'cacto', 'frutas', 'roupas', 'vaso',
          'cuba_banho', 'esculturas', 'escultura_prateleira', 'pendente', 'tapete', 'cesto_banho',
          # metais e peças curvas vistas de perto: com sombreamento plano, cada faceta refletia
          # para um lado e o puxador concha parecia papel amassado (as quinas de mais de 50°
          # continuam vivas)
          'closet_gavetas', 'chuveiro', 'acessorios_banho', 'cuba_cozinha', 'despertador',
          'criado', 'arandela_banho', 'arandela_quarto', 'pendente_hall', 'luminaria_piso',
          'espelho_hall', 'espelho_banho', 'espelho_quarto', 'espelho_sala', 'potes', 'utensilios',
          'objetos_quarto', 'cooktop', 'alexa_sala'}


# a porta redonda da lavadora é, no SketchUp, um disco no mesmo plano da frente, desenhado
# pela textura (que não vem para a web): o disco vira vidro escuro
PORTA_LAVADORA = dict(frente=2.935, centro=(0.471, 1.365), raio=0.26)   # m: x da frente, (y, z), raio


def faces_de_fora(pid):
    """Peças com um material de cada lado da mesma face: fica só a face de fora."""
    return pid in {'closet_gavetas'}


def pos_peca(pc, prims):
    if pc['id'] != 'lavadora':
        return
    import trimesh
    for i, (r, m) in enumerate(prims):
        if r != 'eletro':
            continue
        t = m.triangles
        cy, cz = PORTA_LAVADORA['centro']
        dist = np.hypot(t[:, :, 1] - cy, t[:, :, 2] - cz)
        disco = (np.abs(m.face_normals[:, 0]) > 0.9) & (t[:, :, 0].max(1) < PORTA_LAVADORA['frente']) \
            & (dist.max(1) < PORTA_LAVADORA['raio'])
        if not disco.any():
            return
        corpo = trimesh.Trimesh(m.vertices, m.faces[~disco], process=False)
        porta = trimesh.Trimesh(m.vertices, m.faces[disco], process=False)
        corpo.remove_unreferenced_vertices()
        porta.remove_unreferenced_vertices()
        prims[i] = (r, corpo)
        prims.append(('vidro_escuro', porta))
        print('lavadora: porta com', int(disco.sum()), 'triângulos')
        return
