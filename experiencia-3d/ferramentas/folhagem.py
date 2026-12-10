"""Redução de plantas folha a folha (usada pelo converter.py nas peças de FOLHAGEM).

A simplificação comum (por arestas) trava numa planta de milhares de folhas soltas, e a
junção em grade fazia das folhas bolhas. Aqui cada parte solta é uma folha ou um galho:
  - folha que ficaria com 4 triângulos ou menos (as de 4 mm da planta do banho, as do
    bonsai) vira um losango (2 triângulos) nos eixos dela e com a mesma área: a
    simplificação a deixava um palito, e de longe uma folha dessas é uma mancha;
  - as demais (folhas grandes, caules) são simplificadas sozinhas e guardam o contorno;
  - se ainda passar do alvo, saem folhas sorteadas por toda a planta (as partes grandes,
    tronco e caule principal, ficam sempre), e as que ficam crescem em volta do próprio
    centro na proporção, para a copa não ficar rala.

Teste isolado: python -I folhagem.py planta.npz alvo saida.npz (npz com v, f).
"""
import sys
import numpy as np
import trimesh
import fast_simplification


def _losango(p):
    """Losango nos dois eixos principais da folha, com a área dela."""
    t = p.triangles
    a = np.linalg.norm(np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]), axis=1) / 2
    area = a.sum()
    centro = (t.mean(1) * a[:, None]).sum(0) / max(area, 1e-12)
    v = p.vertices - centro
    _, s, eixos = np.linalg.svd(v, full_matrices=False)
    e1, e2 = eixos[0], eixos[1]
    l1 = max(np.abs(v @ e1).max(), 1e-6)
    l2 = max(np.abs(v @ e2).max(), l1 * 0.08)
    k = np.sqrt(area / (2 * l1 * l2))      # o losango de semi-eixos l1, l2 tem área 2·l1·l2
    a1, a2 = e1 * l1 * k, e2 * l2 * k
    q = [centro + a1, centro + a2, centro - a1, centro - a2]
    return np.array([[q[0], q[1], q[2]], [q[0], q[2], q[3]]])


def _agrupa(v, f, alvo):
    """Junção em grade dentro de uma folha só: a simplificação por arestas não mexe na
    borda, e uma folha chapada é quase só borda (parava na metade dos triângulos)."""
    tam = float(np.ptp(v, axis=0).max())
    lo, hi = tam / 400, tam / 2
    melhor = None
    for _ in range(14):
        h = (lo * hi) ** 0.5
        q = np.floor(v / h).astype(np.int64)
        _, inv = np.unique(q, axis=0, return_inverse=True)
        inv = inv.reshape(-1)
        nf = inv[f]
        ok = (nf[:, 0] != nf[:, 1]) & (nf[:, 1] != nf[:, 2]) & (nf[:, 0] != nf[:, 2])
        if ok.sum() > alvo:
            lo = h
        else:
            hi = h
            soma = np.zeros((inv.max() + 1, 3))
            np.add.at(soma, inv, v)
            nv = soma / np.maximum(1, np.bincount(inv))[:, None]
            melhor = nv[nf[ok]]
    return melhor


def folhagem(mesh, want, losango=4, cresce_max=1.4, semente=7):
    partes = mesh.split(only_watertight=False)
    if len(partes) < 2:
        return None
    n = np.array([len(p.faces) for p in partes])
    total = n.sum()
    grande = n > total * 0.03
    fica = np.ones(len(partes), bool)
    sorteio = np.random.default_rng(semente).random(len(partes))
    for _ in range(12):
        # quanto cada parte recebe: a proporção do alvo; abaixo de 5 triângulos, um losango
        r = want / max(1, n[fica].sum())
        for _ in range(4):
            alvo = np.where(n <= 2, n, np.where(n * r <= losango, 2, np.minimum(n, np.round(n * r)))).astype(int)
            fixo = fica & (alvo <= 2)
            r = max(0.0, want - alvo[fixo].sum()) / max(1, n[fica & ~fixo].sum())
        alvo = np.where(n <= 2, n, np.where(n * r <= losango, 2, np.minimum(n, np.round(n * r)))).astype(int)
        soma = alvo[fica].sum()
        tira = fica & ~grande
        if soma <= want * 1.05 or not tira.any():
            break
        guarda = max(0.05, 1.0 - (soma - want) / max(1, alvo[tira].sum()))
        lim = np.quantile(sorteio[tira], guarda)
        fica = grande | (tira & (sorteio <= lim))
    soltas = ~grande
    guardadas = fica[soltas].mean() if soltas.any() else 1.0
    cresce = min(cresce_max, (1.0 / max(guardadas, 1e-3)) ** 0.5)
    tris = []
    for p, a, k, g in zip(partes, alvo, fica, grande):
        if not k:
            continue
        if a == 2 and len(p.faces) > 2:
            t = _losango(p)
        else:
            t = p.triangles
            if a < len(p.faces) * 0.9:
                vs, fs = fast_simplification.simplify(p.vertices.astype(np.float32), p.faces.astype(np.int32),
                                                      1.0 - a / len(p.faces))
                t = vs[fs]
                if len(fs) > a * 1.4:
                    g2 = _agrupa(np.asarray(p.vertices), np.asarray(p.faces), a)
                    if g2 is not None and len(g2):
                        t = g2
        if not len(t):
            continue
        if not g and cresce > 1.01:
            c = t.reshape(-1, 3).mean(0)
            t = c + (t - c) * cresce
        tris.append(t)
    t = np.concatenate(tris)
    m = trimesh.Trimesh(t.reshape(-1, 3), np.arange(len(t) * 3).reshape(-1, 3), process=True, validate=False)
    m.merge_vertices(digits_vertex=5)
    return m


if __name__ == '__main__':
    d = np.load(sys.argv[1])
    m = folhagem(trimesh.Trimesh(d['v'], d['f'], process=False), int(sys.argv[2]))
    np.savez(sys.argv[3], v=m.vertices, f=m.faces)
    print(len(d['f']), '->', len(m.faces))
