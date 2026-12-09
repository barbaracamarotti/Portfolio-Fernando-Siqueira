"""Varre um arquivo de cena do Lumion (.ls12 e similares) atrás de referências:
nomes de materiais e texturas, imagens PNG/JPEG embutidas e mapas DDS.

Uso:  python -I lumion_varre.py <arquivo.ls12> <pasta de saída nova e vazia>

O que foi aprendido no Solar (Lumion 12.5):
  - materiais da biblioteca do Lumion (piso, tecidos) vêm só por NOME: as
    texturas ficam na instalação do Lumion, não no arquivo;
  - havia mapas DDS BC4 (um canal) de relevo de tecido (canvas e cotton twill),
    que serviram de referência para as texturas procedurais "lona" e "sarja";
  - miniaturas PNG/JPEG de materiais importados.
Use o resultado só para OLHAR (trama, escala, cor). Nada extraído daqui vai
para o repositório: são arquivos do cliente e de terceiros.
"""
import sys
import os
import re
import struct
import collections
import numpy as np

try:
    import cv2
except ImportError:
    cv2 = None

arq, saida = sys.argv[1], sys.argv[2]
os.makedirs(saida, exist_ok=True)
d = open(arq, 'rb').read()
print(f'{arq}: {len(d) / 1e6:.1f} MB')

ASSINATURAS = {b'\x89PNG': 'png', b'\xff\xd8\xff': 'jpg', b'DDS ': 'dds', b'PK\x03\x04': 'zip',
               b'\x78\x9c': 'zlib', b'\x78\xda': 'zlib9', b'\x1f\x8b': 'gzip', b'(\xb5/\xfd': 'zstd'}
for s, n in ASSINATURAS.items():
    print(f'  assinatura {n:6s} {len(re.findall(re.escape(s), d))}')

# ------------------------------------------------------------ nomes (UTF-16 e ASCII)
s16 = [x.decode('utf-16le') for x in re.findall(rb'(?:[\x20-\x7e]\x00){4,}', d)]
s8 = [x.decode() for x in re.findall(rb'[\x20-\x7e]{5,}', d)]
cont = collections.Counter(s16 + s8)
padrao = re.compile(r'(wood|madeira|floor|piso|fabric|cloth|tecido|linen|canvas|twill|cortina|curtain|carpet|'
                    r'parquet|oak|laca|leather|couro|glass|vidro|metal|\.jpe?g|\.png|\.dds|\.tga|\.tif)', re.I)
print('\nNOMES DE MATERIAIS E TEXTURAS (contagem, nome):')
for n, k in cont.most_common():
    if padrao.search(n) and len(n) < 120 and not n.startswith(('Get', 'Set', 'On', 'Draw')):
        print(f'  {k:4d} {n}')

# ------------------------------------------------------------ PNG e JPEG embutidos
n_img = 0
for m in re.finditer(rb'\x89PNG\r\n\x1a\n', d):
    e = d.find(b'IEND', m.start())
    if e > 0:
        open(os.path.join(saida, f'{m.start():09d}.png'), 'wb').write(d[m.start():e + 8])
        n_img += 1
if cv2 is not None:
    for m in re.finditer(rb'\xff\xd8\xff[\xe0-\xef\xdb\xc0\xc4]', d):
        e = m.start()
        for _ in range(5):          # o primeiro marcador de fim pode ser de uma miniatura interna
            e = d.find(b'\xff\xd9', e + 2)
            if e < 0:
                break
            b = d[m.start():e + 2]
            im = cv2.imdecode(np.frombuffer(b, np.uint8), cv2.IMREAD_UNCHANGED)
            if im is not None and im.shape[0] > 32:
                open(os.path.join(saida, f'{m.start():09d}_{im.shape[1]}x{im.shape[0]}.jpg'), 'wb').write(b)
                n_img += 1
                break
print(f'\nimagens PNG/JPEG gravadas: {n_img}')


# ------------------------------------------------------------ DDS
def bc4(buf, w, h):
    """Decodifica BC4 (ATI1, um canal) para uint8 h x w."""
    n = (w // 4) * (h // 4)
    b = np.frombuffer(buf[:n * 8], np.uint8).reshape(-1, 8)
    r0 = b[:, 0].astype(np.float32)
    r1 = b[:, 1].astype(np.float32)
    pal = np.zeros((n, 8), np.float32)
    pal[:, 0], pal[:, 1] = r0, r1
    grande = r0 > r1
    for i in range(2, 8):
        pal[:, i] = np.where(grande, ((8 - i) * r0 + (i - 1) * r1) / 7, 0)
    for i in range(2, 6):
        pal[:, i] = np.where(grande, pal[:, i], ((6 - i) * r0 + (i - 1) * r1) / 5)
    pal[:, 6] = np.where(grande, pal[:, 6], 0)
    pal[:, 7] = np.where(grande, pal[:, 7], 255)
    bits = np.zeros(n, np.uint64)
    for k in range(6):
        bits |= b[:, 2 + k].astype(np.uint64) << np.uint64(8 * k)
    idx = np.stack([(bits >> np.uint64(3 * t)) & np.uint64(7) for t in range(16)], 1).astype(np.int64)
    px = np.take_along_axis(pal, idx, 1).reshape(h // 4, w // 4, 4, 4).transpose(0, 2, 1, 3).reshape(h, w)
    return px.astype(np.uint8)


print('\nDDS (posição, largura x altura, formato, texto antes):')
for m in re.finditer(rb'DDS \x7c\x00\x00\x00', d):
    o = m.start()
    h, w = struct.unpack('<II', d[o + 12:o + 20])
    fourcc = d[o + 84:o + 88]
    ctx = [c.decode('utf-16le') for c in re.findall(rb'(?:[\x20-\x7e]\x00){6,}', d[max(0, o - 600):o])][-2:]
    print(f'  {o:10d} {w}x{h} {fourcc} {ctx}')
    if cv2 is not None and fourcc in (b'ATI1', b'BC4U') and w % 4 == 0 and h % 4 == 0:
        cv2.imwrite(os.path.join(saida, f'dds_{o}.png'), bc4(d[o + 128:], w, h))
print(f'\nsaída em {saida} (não versionar)')
