"""
Converte o modelo exportado do SketchUp (.dae) de um projeto em um .glb leve,
separado por fase de entrega, para a experiência 3D.

Uso:
  python converter.py <projeto> <entrada.dae> <saida.glb>

  <projeto> é um módulo de ferramentas/projetos/ (solar, apto505...). Ele define:
    CX, CY      centro do ambiente (cm, coordenadas do SketchUp); Z0 = cota do piso (cm)
    role(m, peca)   papel de cada material do SketchUp na peça (None descarta)
    PIECES      a lista de peças (feita com projetos.Pecas().add)
    SUAVES      peças com sombreamento suave
  e, se precisar: SKIP (trechos de caminho descartados em todas as peças),
  faces_de_fora(peca), pos_peca(peca, prims) e GERADOR.

O que o script faz:
  - lê a hierarquia do Collada e leva tudo para coordenadas de mundo
    (metros, Y para cima, origem no centro do piso);
  - agrupa as peças por fase e define o papel do material (laca, madeira,
    piso...) que a experiência usa para colorir;
  - solda vértices, tira faces duplicadas e simplifica o que é pesado;
  - grava um .glb com um nó por peça e os metadados em "extras".
"""
import sys, os, json, struct, collections, importlib
import xml.etree.ElementTree as ET
import numpy as np
import trimesh
import fast_simplification

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
P = importlib.import_module('projetos.' + sys.argv[1])
ENTRADA, SAIDA = sys.argv[2], sys.argv[3]

C = '{http://www.collada.org/2005/11/COLLADASchema}'
CM = 2.54                      # polegada -> cm
Z0 = getattr(P, 'Z0', 0.0)


def to_world(p_cm):
    """SketchUp (cm, Z para cima) -> glTF (m, Y para cima)."""
    x, y, z = p_cm[:, 0], p_cm[:, 1], p_cm[:, 2]
    return np.c_[(x - P.CX) / 100.0, (z - Z0) / 100.0, -(y - P.CY) / 100.0]


# ---------------------------------------------------------------- leitura
root = ET.parse(ENTRADA).getroot()
GEOMS = {g.get('id'): g for g in root.find(C + 'library_geometries')}
MATS = {m.get('id'): m.get('name') for m in root.find(C + 'library_materials')}
LNODES = {n.get('id'): n for n in root.find(C + 'library_nodes')}
EFFECTS = {e.get('id'): e for e in root.find(C + 'library_effects')}
MATCOLOR = {}
for m in root.find(C + 'library_materials'):
    e = EFFECTS[m.find(C + 'instance_effect').get('url')[1:]]
    c = e.find('.//' + C + 'diffuse/' + C + 'color')
    MATCOLOR[m.get('name')] = [float(v) for v in c.text.split()[:3]] if c is not None else None
P.MATCOLOR = MATCOLOR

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
    # o nó mais raso com esse nome (subnós de componentes podem repetir nomes)
    nivel = [parent]
    while nivel:
        prox = []
        for n in nivel:
            for ch in n.findall(C + 'node'):
                if ch.get('name') == name:
                    return ch
                prox.append(ch)
        nivel = prox
    raise KeyError(name)


def world_matrix_of(name):
    """Matriz acumulada até (sem incluir) o nó mais raso com esse nome."""
    nivel = [(top, TOPM)]
    while nivel:
        prox = []
        for n, M in nivel:
            for ch in n.findall(C + 'node'):
                if ch.get('name') == name:
                    return M
                prox.append((ch, M @ mat4(ch)))
        nivel = prox


def tris_of(name, skip=()):
    n = child(top, name)
    out = []
    collect(n, world_matrix_of(name), out, [name])
    return [o for o in out if not any(s in '/'.join(o[0]) for s in skip)]


def cor_das_arestas():
    """Cor média de cada material com textura. As texturas não vêm no .dae, mas o
    SketchUp grava o verso de cada face num material "edge_colorRRRGGGBBBAAA" com a
    cor média da textura: material e verso aparecem com o mesmo número de triângulos
    na mesma geometria."""
    # os símbolos do triângulo são ligados aos materiais na instância
    por_mat = collections.defaultdict(collections.Counter)
    for ig in root.iter(C + 'instance_geometry'):
        binds = {im.get('symbol'): MATS[im.get('target')[1:]] for im in ig.iter(C + 'instance_material')}
        mesh = GEOMS[ig.get('url')[1:]].find(C + 'mesh')
        cont = [(binds.get(t.get('material'), ''), int(t.get('count'))) for t in mesh.findall(C + 'triangles')]
        for m, n in cont:
            if m.startswith('edge_color'):
                continue
            for m2, n2 in cont:
                if n2 == n and m2.startswith('edge_color'):
                    por_mat[m][m2] += n
    # o próprio material do verso guarda a cor (difusa) no .dae
    cores = {}
    for m, cnt in por_mat.items():
        c = MATCOLOR.get(cnt.most_common(1)[0][0])
        if c:
            cores[m] = tuple(c)
    return cores


if getattr(P, 'USA_COR_DAS_ARESTAS', False):
    P.COR_ARESTA = cor_das_arestas()


# ---------------------------------------------------------------- malhas
AGRUPA = getattr(P, 'AGRUPA_VERTICES', False)


def agrupa_vertices(mesh, want):
    """Peças feitas de milhares de partes soltas (fios de palha, folhas, ripas de
    persiana) travam a simplificação por arestas: cada parte para em poucos
    triângulos. Aqui os vértices se juntam numa grade (cada célula vira um
    vértice), com a célula ajustada para chegar perto do alvo; depois a
    simplificação normal termina o serviço."""
    v = np.asarray(mesh.vertices)
    f = np.asarray(mesh.faces)
    tam = float(np.ptp(v, axis=0).max())

    def com(h):
        q = np.floor(v / h).astype(np.int64)
        _, inv = np.unique(q, axis=0, return_inverse=True)
        inv = inv.reshape(-1)
        nf = inv[f]
        ok = (nf[:, 0] != nf[:, 1]) & (nf[:, 1] != nf[:, 2]) & (nf[:, 0] != nf[:, 2])
        nf = nf[ok]
        nf = np.unique(np.sort(nf, axis=1), axis=0, return_index=True)[1]
        return inv, f[ok][np.sort(nf)]
    lo, hi = tam / 4000, tam / 8
    for _ in range(18):
        h = (lo * hi) ** 0.5
        inv, ff = com(h)
        if len(ff) > want * 1.6:
            lo = h
        else:
            hi = h
    inv, ff = com(hi)
    soma = np.zeros((inv.max() + 1, 3))
    np.add.at(soma, inv, v)
    cont = np.bincount(inv, minlength=len(soma))[:, None]
    nv = soma / np.maximum(1, cont)
    m = trimesh.Trimesh(nv, inv[ff], process=True, validate=False)
    m.remove_unreferenced_vertices()
    if len(m.faces) > want * 1.1:
        vs, fs = fast_simplification.simplify(m.vertices.astype(np.float32), m.faces.astype(np.int32),
                                              1.0 - want / len(m.faces))
        m = trimesh.Trimesh(vs, fs, process=True, validate=False)
    return m


def build_mesh(tris, target_total, total_in, suave, agrupa=True):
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
            if AGRUPA and agrupa and len(mesh.faces) > want * 1.25:
                mesh = agrupa_vertices(mesh, want)
    if suave:
        # tecidos, cadeira, planta: orienta as faces de forma coerente e suaviza.
        # (as demais peças usam sombreamento plano na experiência)
        trimesh.repair.fix_winding(mesh)
        mesh = trimesh.graph.smooth_shade(mesh, angle=np.radians(50))
    return mesh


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


SKIP = getattr(P, 'SKIP', ('parafuso',))
usa_faces_de_fora = getattr(P, 'faces_de_fora', lambda pid: False)
pos_peca = getattr(P, 'pos_peca', None)
_tris_cache = {}


def triangulos(pc):
    """Triângulos da peça: um ou mais nós, filtrados por caminho e por posição."""
    nomes = pc['sk'] if isinstance(pc['sk'], (list, tuple)) else [pc['sk']]
    tris = []
    for nm in nomes:
        chave = (nm, tuple(SKIP) + tuple(pc['skip']))
        if chave not in _tris_cache:
            _tris_cache[chave] = tris_of(nm, skip=chave[1])
        tris += _tris_cache[chave]
    if pc.get('caminho'):
        tris = [o for o in tris if pc['caminho']('/'.join(o[0]))]
    if pc.get('tri'):
        filtrados = []
        for path, m, t in tris:
            n = np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0])
            n /= np.maximum(1e-9, np.linalg.norm(n, axis=1))[:, None]
            sel = pc['tri'](t.mean(1), n, m)
            if sel.any():
                filtrados.append((path, m, t[sel]))
        tris = filtrados
    return tris


out_nodes = []
stats = []
for pc in P.PIECES:
    tris = triangulos(pc)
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
            r = pc['papel_caminho']('/'.join(path), m) if pc.get('papel_caminho') else None
            if r is None:
                r = P.role(m, pc['id'])
            if r is None:
                continue
            by_role[r].append(to_world(t.reshape(-1, 3)).reshape(-1, 3, 3))
        if usa_faces_de_fora(pc['id']):
            by_role = faces_de_fora(by_role, pc['id'])
    total = sum(t.shape[0] for v in by_role.values() for t in v)
    prims = []
    for r, lst in by_role.items():
        arr = np.concatenate(lst)  # (n,3,3) m
        if r in pc['alvos']:
            mesh = build_mesh(arr, pc['alvos'][r], len(arr), pc['id'] in P.SUAVES, pc.get('agrupa', True))
        else:
            mesh = build_mesh(arr, pc['target'], total, pc['id'] in P.SUAVES, pc.get('agrupa', True))
        if len(mesh.faces):
            prims.append((r, mesh))
    if pos_peca:
        pos_peca(pc, prims)
    nt = sum(len(m.faces) for _, m in prims)
    stats.append((pc['id'], total, nt))
    extras = dict(cat=pc['cat'], anim=pc['anim'], suave=pc['id'] in P.SUAVES, **pc['extra'])
    out_nodes.append((pc['id'], extras, prims))

# ---------------------------------------------------------------- GLB
buf = bytearray()
gl = dict(asset=dict(version='2.0', generator=getattr(P, 'GERADOR', 'converter.py')),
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
with open(SAIDA, 'wb') as f:
    f.write(struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(buf)))
    f.write(struct.pack('<II', len(js), 0x4E4F534A)); f.write(js)
    f.write(struct.pack('<II', len(buf), 0x004E4942)); f.write(buf)

tin = sum(s[1] for s in stats); tout = sum(s[2] for s in stats)
for s in sorted(stats, key=lambda s: -s[2])[:int(os.environ.get('LISTA', 15))]:
    print(f'{s[0]:28s} {s[1]:8d} -> {s[2]:7d}')
print(f'TOTAL {tin} -> {tout} triângulos | {len(mat_index)} materiais')
if os.environ.get('MATERIAIS'):
    print(sorted(mat_index))
