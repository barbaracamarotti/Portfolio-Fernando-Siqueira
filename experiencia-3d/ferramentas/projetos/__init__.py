"""Projetos do conversor: um módulo por projeto (ver converter.py)."""


def pecas():
    """Devolve (lista, add). add(sk, id, cat, anim, ...) registra uma peça:

    sk         nome do nó do SketchUp (ou lista de nós, que viram uma peça só)
    target     limite de triângulos da peça (simplificação)
    alvos      limite por papel de material (o resto da peça usa target)
    skip       trechos de caminho descartados (dobradiças, parafusos)
    mat_filter função(material) -> bool: só os materiais aceitos
    caminho    função(caminho) -> bool: só os subnós aceitos
    tri        função(centros_cm, normais, material) -> máscara: só os triângulos
               aceitos (para dividir uma peça, como as paredes, por posição)
    partes     função(material, componente) -> (peça, papel) ou None
    extra      metadados gravados no nó (parede, eixo...)
    agrupa     False: nunca junta vértices em grade nesta peça (painéis finos, como o
               corpo de um rack, sumiriam; vale só com AGRUPA_VERTICES no projeto)
    papel_caminho  função(caminho, material) -> papel ou None: papel pelo subnó, antes do
               role() (a cama do 505 tem o mesmo material em travesseiros de cores diferentes)
    folhas     com agrupa='folhas': papéis que passam pela folhagem (por padrão, os de
               alvos, ou todos se não houver alvos); vaso, terra e caule ficam com a
               simplificação normal
    """
    lista = []

    def add(sk_name, pid, cat, anim, target=None, skip=(), mat_filter=None, extra=None,
            partes=None, alvos=None, caminho=None, tri=None, agrupa=True, papel_caminho=None,
            folhas=None):
        lista.append(dict(sk=sk_name, id=pid, cat=cat, anim=anim, target=target,
                          skip=skip, mat_filter=mat_filter, extra=extra or {}, partes=partes,
                          alvos=alvos or {}, caminho=caminho, tri=tri, agrupa=agrupa,
                          papel_caminho=papel_caminho, folhas=folhas))
    return lista, add
