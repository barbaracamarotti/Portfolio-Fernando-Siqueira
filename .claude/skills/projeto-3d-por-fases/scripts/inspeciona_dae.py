"""Resumo de um .dae exportado do SketchUp.

Uso:  python -I inspeciona_dae.py <modelo.dae>

Mostra imagens (texturas), materiais, total de triângulos já expandido (as
instâncias contam), tags (atributo layer: quase nunca vem do SketchUp), os
filhos do topo da cena ordenados por peso e as câmeras.
"""
import sys
import collections
import xml.etree.ElementTree as ET

ns = {'c': 'http://www.collada.org/2005/11/COLLADASchema'}
r = ET.parse(sys.argv[1]).getroot()

imgs = r.findall('.//c:library_images/c:image', ns)
print('imagens', len(imgs))
for i in imgs[:80]:
    f = i.find('c:init_from', ns)
    print('  ', i.get('id'), i.get('name'), f.text if f is not None else None)

mats = r.findall('.//c:library_materials/c:material', ns)
print('materiais', len(mats))
print('  ', [m.get('name') for m in mats][:200])

geoms = r.findall('.//c:library_geometries/c:geometry', ns)
gtri = {}
for g in geoms:
    gtri[g.get('id')] = sum(int(t.get('count')) for t in g.iter('{%s}triangles' % ns['c']))
print('geometrias', len(geoms))

nodes = {n.get('id'): n for n in r.findall('.//c:library_nodes/c:node', ns)}


def custo(node):
    s = 0
    for ig in node.findall('c:instance_geometry', ns):
        s += gtri[ig.get('url')[1:]]
    for inn in node.findall('c:instance_node', ns):
        s += custo(nodes[inn.get('url')[1:]])
    for ch in node.findall('c:node', ns):
        s += custo(ch)
    return s


top = r.find('.//c:visual_scene', ns).find('c:node', ns)
print('triângulos (expandido)', custo(top))

tags = collections.Counter(n.get('layer') for n in r.iter('{%s}node' % ns['c']) if n.get('layer'))
print('tags (layer)', tags.most_common(50) or 'nenhuma: categorias saem dos nomes e posições')

print('FILHOS DO TOPO (triângulos, nome, componente, tag):')
linhas = []
for ch in top.findall('c:node', ns):
    inn = ch.find('c:instance_node', ns)
    ref = nodes[inn.get('url')[1:]].get('name') if inn is not None else ''
    linhas.append((custo(ch), ch.get('name'), ref, ch.get('layer')))
for c, n, ref, l in sorted(linhas, reverse=True):
    print(f'{c:>9} {n!s:40} {ref!s:40} {l}')
print('triângulos soltos no topo', sum(gtri[ig.get('url')[1:]] for ig in top.findall('c:instance_geometry', ns)))
print('câmeras', [c.get('name') for c in r.findall('.//c:library_cameras/c:camera', ns)])
