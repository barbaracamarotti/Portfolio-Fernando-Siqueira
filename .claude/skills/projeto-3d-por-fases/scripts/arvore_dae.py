"""Árvore de nós de um .dae do SketchUp, com caixa (cm), triângulos e materiais.

Uso:  python -I arvore_dae.py <modelo.dae> [profundidade=1]

Para cada nó: [triângulos] nome componente | min/max em cm (coordenadas do
SketchUp, Z para cima), os materiais que mais pesam e os componentes dentro.
Serve para montar a tabela peça -> nó -> fase e achar o centro do ambiente
(CX, CY do conversor) e o pé-direito.
"""
import sys
import collections
import xml.etree.ElementTree as ET
import numpy as np

C = '{http://www.collada.org/2005/11/COLLADASchema}'
r = ET.parse(sys.argv[1]).getroot()
ln = r.find(C + 'library_nodes')
nodes = {n.get('id'): n for n in ln} if ln is not None else {}
geoms = {g.get('id'): g for g in r.find(C + 'library_geometries')}
mats = {m.get('id'): m.get('name') for m in r.find(C + 'library_materials')}
cache = {}


def ginfo(gid):
    if gid in cache:
        return cache[gid]
    mesh = geoms[gid].find(C + 'mesh')
    src = {s.get('id'): s for s in mesh.findall(C + 'source')}
    vin = mesh.find(C + 'vertices').find(C + 'input').get('source')[1:]
    arr = np.array(src[vin].find(C + 'float_array').text.split(), float).reshape(-1, 3)
    tris = sum(int(t.get('count')) for t in mesh.findall(C + 'triangles'))
    cache[gid] = (arr, tris)
    return cache[gid]


def mat(n):
    m = n.find(C + 'matrix')
    return np.array(m.text.split(), float).reshape(4, 4) if m is not None else np.eye(4)


def walk(node, M, acc):
    M = M @ mat(node)
    for ig in node.findall(C + 'instance_geometry'):
        arr, t = ginfo(ig.get('url')[1:])
        p = (np.c_[arr, np.ones(len(arr))] @ M.T)[:, :3]
        acc['pts'] += [p.min(0), p.max(0)]
        acc['tris'] += t
        for im in ig.iter(C + 'instance_material'):
            acc['mats'][mats.get(im.get('target')[1:])] += t
    for inn in node.findall(C + 'instance_node'):
        n2 = nodes[inn.get('url')[1:]]
        acc['nomes'][n2.get('name')] += 1
        walk(n2, M, acc)
    for ch in node.findall(C + 'node'):
        nome = ch.get('name')
        if nome and not nome.startswith(('group_', 'SketchUp_Instance')):
            acc['nomes'][nome] += 1
        walk(ch, M, acc)


def info(node, M):
    acc = {'pts': [], 'tris': 0, 'mats': collections.Counter(), 'nomes': collections.Counter()}
    walk(node, M, acc)
    if acc['pts']:
        P = np.array(acc['pts']) * 2.54      # polegada -> cm
        return acc, P.min(0), P.max(0)
    return acc, np.zeros(3), np.zeros(3)


top = r.find('.//' + C + 'visual_scene').find(C + 'node')
prof = int(sys.argv[2]) if len(sys.argv) > 2 else 1


def mostra(node, M, d):
    acc, lo, hi = info(node, M)
    inn = node.find(C + 'instance_node')
    ref = nodes[inn.get('url')[1:]].get('name') if inn is not None else ''
    print('  ' * d + f"[{acc['tris']}] {node.get('name')} {ref} | min {lo.round(0)} max {hi.round(0)}")
    print('  ' * d + '   materiais:', [f'{k}:{v}' for k, v in acc['mats'].most_common(6)])
    if acc['nomes']:
        print('  ' * d + '   componentes:', [k for k, _ in acc['nomes'].most_common(12)])
    if d < prof:
        M2 = M @ mat(node)
        for ch in node.findall(C + 'node'):
            mostra(ch, M2, d + 1)


for ch in top.findall(C + 'node'):
    mostra(ch, mat(top), 0)
