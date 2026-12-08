"""
Converte o modelo exportado do SketchUp (.dae) do projeto Solar em um .glb
leve, separado por categoria de entrega, para a experiência 3D.

Uso:
  python converter.py <entrada.dae> <saida.glb>

O que o script faz:
  - lê a hierarquia do Collada e leva tudo para coordenadas de mundo
    (metros, Y para cima, origem no centro do piso do quarto);
  - descarta as paredes do SketchUp (elas são recriadas na experiência, com
    as aberturas e o barrado) e detalhes invisíveis (dobradiças, parafusos);
  - agrupa as peças por categoria e define o papel do material (laca, madeira,
    terracota...) que a experiência usa para colorir;
  - simplifica os objetos de decoração muito pesados;
  - grava um .glb com um nó por peça e os metadados em "extras".
"""
import sys, json, struct, re, collections
import xml.etree.ElementTree as ET
import numpy as np
import trimesh
import fast_simplification

C = '{http://www.collada.org/2005/11/COLLADASchema}'
CM = 2.54                      # polegada -> cm
CX, CY = 456.0, 299.5          # centro do quarto (cm, coordenadas SketchUp)


def to_world(p_cm):
    """SketchUp (cm, Z para cima) -> glTF (m, Y para cima)."""
    x, y, z = p_cm[:, 0], p_cm[:, 1], p_cm[:, 2]
    return np.c_[(x - CX) / 100.0, z / 100.0, -(y - CY) / 100.0]


# ---------------------------------------------------------------- leitura
root = ET.parse(sys.argv[1]).getroot()
GEOMS = {g.get('id'): g for g in root.find(C + 'library_geometries')}
MATS = {m.get('id'): m.get('name') for m in root.find(C + 'library_materials')}
LNODES = {n.get('id'): n for n in root.find(C + 'library_nodes')}
EFFECTS = {e.get('id'): e for e in root.find(C + 'library_effects')}
MATCOLOR = {}
for m in root.find(C + 'library_materials'):
    e = EFFECTS[m.find(C + 'instance_effect').get('url')[1:]]
    c = e.find('.//' + C + 'diffuse/' + C + 'color')
    MATCOLOR[m.get('name')] = [float(v) for v in c.text.split()[:3]] if c is not None else None

_geo_cache = {}


def geo(gid):
    if gid in _geo_cache:
        return _geo_cache[gid]
    mesh = GEOMS[gid].find(C + 'mesh')
    src = {s.get('id'): s for s in mesh.findall(C + 'source')}
    vin = mesh.find(C + 'vertices').find(C + 'input').get('source')[1:]
    verts = np.array(src[vin].find(C + 'float_array').text.split(), float).reshape(-1, 3)
    prims = []
    for t in mesh.findall(C + 'triangles'):
        ins = t.findall(C + 'input')
        stride = max(int(i.get('offset')) for i in ins) + 1
        voff = [int(i.get('offset')) for i in ins if i.get('semantic') == 'VERTEX'][0]
        idx = np.array(t.find(C + 'p').text.split(), int).reshape(-1, stride)[:, voff].reshape(-1, 3)
        prims.append((t.get('material'), idx))
    _geo_cache[gid] = (verts, prims)
    return _geo_cache[gid]


def mat4(n):
    m = n.find(C + 'matrix')
    return np.array(m.text.split(), float).reshape(4, 4) if m is not None else np.eye(4)


def collect(node, M, out, path):
    """Junta triângulos (em cm, mundo SketchUp) por material, guardando o caminho."""
    M = M @ mat4(node)
    for ig in node.findall(C + 'instance_geometry'):
        verts, prims = geo(ig.get('url')[1:])
        binds = {im.get('symbol'): MATS[im.get('target')[1:]] for im in ig.iter(C + 'instance_material')}
        p = (np.c_[verts, np.ones(len(verts))] @ M.T)[:, :3] * CM
        for sym, idx in prims:
            out.append((path, binds.get(sym, 'material'), p[idx]))
    for inn in node.findall(C + 'instance_node'):
        ln = LNODES[inn.get('url')[1:]]
        collect(ln, M, out, path + [ln.get('name') or ''])
    for ch in node.findall(C + 'node'):
        collect(ch, M, out, path + [ch.get('name') or ''])


top = root.find('.//' + C + 'visual_scene').find(C + 'node')
TOPM = mat4(top)


def child(parent, name):
    for ch in parent.iter(C + 'node'):
        if ch.get('name') == name:
            return ch
    raise KeyError(name)


def world_matrix_of(name):
    """Matriz acumulada até (sem incluir) o nó com esse nome."""
    def rec(node, M):
        for ch in node.findall(C + 'node'):
            if ch.get('name') == name:
                return M
            r = rec(ch, M @ mat4(ch))
            if r is not None:
                return r
    return rec(top, TOPM)


def tris_of(name, skip=()):
    n = child(top, name)
    out = []
    collect(n, world_matrix_of(name), out, [name])
    return [o for o in out if not any(s in '/'.join(o[0]) for s in skip)]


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
PIECES = []


def add(sk_name, pid, cat, anim, target=None, skip=(), mat_filter=None, extra=None, partes=None, alvos=None):
    """alvos: limite de triângulos por papel (o resto da peça usa target)."""
    PIECES.append(dict(sk=sk_name, id=pid, cat=cat, anim=anim, target=target,
                       skip=skip, mat_filter=mat_filter, extra=extra or {}, partes=partes,
                       alvos=alvos or {}))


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

# ---------------------------------------------------------------- malhas
def build_mesh(tris, target_total, total_in, suave):
    """Une triângulos de um papel de material, solda vértices e simplifica."""
    v = tris.reshape(-1, 3)
    f = np.arange(len(v)).reshape(-1, 3)
    mesh = trimesh.Trimesh(v, f, process=True, validate=False)
    mesh.merge_vertices(digits_vertex=4)
    mesh.update_faces(mesh.nondegenerate_faces())
    # o SketchUp exporta tecidos e superfícies finas com frente e verso sobrepostos:
    # fica só uma face de cada par (senão as normais se anulam)
    mesh.update_faces(mesh.unique_faces())
    mesh.remove_unreferenced_vertices()
    if target_total and total_in > target_total and len(mesh.faces) > 60:
        share = len(mesh.faces) / total_in
        want = max(30, int(target_total * share))
        red = 1.0 - want / len(mesh.faces)
        if red > 0.05:
            vs, fs = fast_simplification.simplify(mesh.vertices.astype(np.float32),
                                                  mesh.faces.astype(np.int32), red)
            mesh = trimesh.Trimesh(vs, fs, process=True, validate=False)
    if suave:
        # tecidos, cadeira, planta: orienta as faces de forma coerente e suaviza.
        # (as demais peças usam sombreamento plano na experiência)
        trimesh.repair.fix_winding(mesh)
        mesh = trimesh.graph.smooth_shade(mesh, angle=np.radians(50))
    return mesh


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


def faces_de_fora(by_role, nome):
    """Peças-caixa do SketchUp com um material de cada lado da mesma face (a
    prateleira do letreiro: madeira por fora, branco por dentro). As duas faces
    ficavam sobrepostas e o branco aparecia; fica só a de fora, a que a normal
    aponta para longe do centro da caixa."""
    papeis = list(by_role)
    if len(papeis) < 2:
        return by_role
    arrs = {r: np.concatenate(by_role[r]) for r in papeis}
    pts = np.concatenate([a.reshape(-1, 3) for a in arrs.values()])
    centro = (pts.min(0) + pts.max(0)) / 2
    chaves = collections.defaultdict(list)
    for r, arr in arrs.items():
        for i, t in enumerate(arr):
            chaves[tuple(sorted(map(tuple, np.round(t, 4))))].append((r, i, t))
    remover = {r: set() for r in papeis}

    def fora(t):
        return np.cross(t[1] - t[0], t[2] - t[0]) @ (t.mean(0) - centro)
    for lst in chaves.values():
        if len({r for r, _, _ in lst}) < 2:
            continue
        melhor = max(lst, key=lambda x: fora(x[2]))
        for r, i, _ in lst:
            if (r, i) != melhor[:2]:
                remover[r].add(i)
    n = sum(len(v) for v in remover.values())
    if n:
        print(f'  {nome}: {n} faces sobrepostas descartadas', {r: len(v) for r, v in remover.items() if v})
    novo = {}
    for r, arr in arrs.items():
        keep = [i for i in range(len(arr)) if i not in remover[r]]
        if keep:
            novo[r] = [arr[keep]]
    return novo


out_nodes = []
stats = []
for pc in PIECES:
    tris = tris_of(pc['sk'], skip=('parafuso',))
    by_role = collections.defaultdict(list)   # papel -> [(n,3,3) em metros]
    if pc['partes']:
        by_mat = collections.defaultdict(list)
        for path, m, t in tris:
            if not m.startswith('edge_color'):
                by_mat[m].append(t)
        for m, lst in by_mat.items():
            a = to_world(np.concatenate(lst).reshape(-1, 3))
            mm = trimesh.Trimesh(a, np.arange(len(a)).reshape(-1, 3), process=True, validate=False)
            mm.merge_vertices(digits_vertex=4)
            mm.update_faces(mm.unique_faces())
            for c in mm.split(only_watertight=False):
                dest = pc['partes'](m, c)
                if dest and dest[0] == pc['id']:
                    by_role[dest[1]].append(c.triangles)
    else:
        for path, m, t in tris:
            if pc['mat_filter'] and not pc['mat_filter'](m):
                continue
            r = role(m, pc['id'])
            if r is None:
                continue
            by_role[r].append(to_world(t.reshape(-1, 3)).reshape(-1, 3, 3))
        if pc['id'].startswith(('marcenaria', 'bancada')):
            by_role = faces_de_fora(by_role, pc['id'])
    total = sum(t.shape[0] for v in by_role.values() for t in v)
    prims = []
    for r, lst in by_role.items():
        arr = np.concatenate(lst)  # (n,3,3) m
        if r in pc['alvos']:
            mesh = build_mesh(arr, pc['alvos'][r], len(arr), pc['id'] in SUAVES)
        else:
            mesh = build_mesh(arr, pc['target'], total, pc['id'] in SUAVES)
        if len(mesh.faces):
            prims.append((r, mesh))
    if pc['id'] == 'relogio':
        pc['extra']['mostrador'] = mostrador(dict(prims))
    nt = sum(len(m.faces) for _, m in prims)
    stats.append((pc['id'], total, nt))
    extras = dict(cat=pc['cat'], anim=pc['anim'], suave=pc['id'] in SUAVES, **pc['extra'])
    out_nodes.append((pc['id'], extras, prims))

# ---------------------------------------------------------------- GLB
buf = bytearray()
gl = dict(asset=dict(version='2.0', generator='converter.py (Solar)'),
          scene=0, scenes=[dict(nodes=[])], nodes=[], meshes=[], materials=[],
          accessors=[], bufferViews=[], buffers=[])
mat_index = {}


def material(role_name):
    if role_name not in mat_index:
        mat_index[role_name] = len(gl['materials'])
        gl['materials'].append(dict(name=role_name, doubleSided=True,
                                    pbrMetallicRoughness=dict(baseColorFactor=[1, 1, 1, 1],
                                                              metallicFactor=0, roughnessFactor=0.9)))
    return mat_index[role_name]


def add_view(data, target):
    while len(buf) % 4:
        buf.append(0)
    off = len(buf)
    buf.extend(data)
    gl['bufferViews'].append(dict(buffer=0, byteOffset=off, byteLength=len(data), target=target))
    return len(gl['bufferViews']) - 1


def add_acc(arr, ctype, typ, target, minmax=False):
    view = add_view(arr.tobytes(), target)
    acc = dict(bufferView=view, componentType=ctype, count=int(arr.shape[0]), type=typ)
    if minmax:
        acc['min'] = arr.min(0).tolist()
        acc['max'] = arr.max(0).tolist()
    gl['accessors'].append(acc)
    return len(gl['accessors']) - 1


for pid, extras, prims in out_nodes:
    if not prims:
        continue
    gprims = []
    for r, mesh in prims:
        pos = np.asarray(mesh.vertices, np.float32)
        nrm = np.asarray(mesh.vertex_normals, np.float32)
        idx = np.asarray(mesh.faces, np.uint32).reshape(-1)
        gprims.append(dict(attributes=dict(POSITION=add_acc(pos, 5126, 'VEC3', 34962, True),
                                           NORMAL=add_acc(nrm, 5126, 'VEC3', 34962)),
                           indices=add_acc(idx, 5125, 'SCALAR', 34963),
                           material=material(r)))
    gl['meshes'].append(dict(name=pid, primitives=gprims))
    gl['nodes'].append(dict(name=pid, mesh=len(gl['meshes']) - 1, extras=extras))
    gl['scenes'][0]['nodes'].append(len(gl['nodes']) - 1)

while len(buf) % 4:
    buf.append(0)
gl['buffers'].append(dict(byteLength=len(buf)))
js = json.dumps(gl, separators=(',', ':')).encode()
while len(js) % 4:
    js += b' '
with open(sys.argv[2], 'wb') as f:
    f.write(struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(buf)))
    f.write(struct.pack('<II', len(js), 0x4E4F534A)); f.write(js)
    f.write(struct.pack('<II', len(buf), 0x004E4942)); f.write(buf)

tin = sum(s[1] for s in stats); tout = sum(s[2] for s in stats)
for s in sorted(stats, key=lambda s: -s[2])[:15]:
    print(f'{s[0]:28s} {s[1]:8d} -> {s[2]:7d}')
print(f'TOTAL {tin} -> {tout} triângulos | materiais: {sorted(mat_index)}')
