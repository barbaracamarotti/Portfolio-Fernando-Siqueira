"""Calcula a câmera de um render (posição, alvo, campo de visão) a partir de
pontos casados entre a imagem e o modelo, com cv2.solvePnP.

Uso:  python -I camera_pnp.py <pontos.json>

pontos.json (exemplo em exemplos/solar-pontos.json):
  {
    "largura": 2000, "altura": 1125,          # tamanho da imagem onde os pixels foram medidos
    "pontos": [ {"nome": "...", "px": [x, y], "m": [X, Y, Z]}, ... ],   # 8 a 12 pontos
    "fov": [30, 90, 0.25],                    # varredura do campo de visão vertical (graus)
    "camera_dentro": [[xmin, ymin, zmin], [xmax, ymax, zmax]]   # opcional: descarta soluções fora
  }
  - px: pixel no render (origem no canto de cima à esquerda);
  - m: o mesmo ponto no modelo, em metros, no sistema da experiência
    (Y para cima, origem no centro do piso). Pegue das caixas das peças no
    ?debug (__solar.pecas[i].caixa) ou da árvore do .dae convertida.
Escolha quinas nítidas e espalhadas pela imagem, em profundidades diferentes
(quina de armário, canto da janela, ponta do ripado, pé da cama).

Saída: erro médio em pixels, fov vertical, posição, alvo e a linha pronta
para POSES. Confira sobrepondo o render a 50% na pose.
"""
import sys
import json
import math
import numpy as np
import cv2

cfg = json.load(open(sys.argv[1]))
W, H = cfg['largura'], cfg['altura']
pts2 = np.array([p['px'] for p in cfg['pontos']], float)
pts3 = np.array([p['m'] for p in cfg['pontos']], float)
nomes = [p.get('nome', str(i)) for i, p in enumerate(cfg['pontos'])]
f0, f1, passo = cfg.get('fov', [30, 90, 0.25])
caixa = cfg.get('camera_dentro')

melhor = None
for fovv in np.arange(f0, f1, passo):
    f = (H / 2) / math.tan(math.radians(fovv / 2))
    K = np.array([[f, 0, W / 2], [0, f, H / 2], [0, 0, 1]])
    ok, r, t = cv2.solvePnP(pts3, pts2, K, None, flags=cv2.SOLVEPNP_ITERATIVE)
    if not ok:
        continue
    ok, r, t = cv2.solvePnP(pts3, pts2, K, None, r, t, True, flags=cv2.SOLVEPNP_ITERATIVE)
    proj, _ = cv2.projectPoints(pts3, r, t, K, None)
    err = np.sqrt(((proj.reshape(-1, 2) - pts2) ** 2).sum(1))
    R, _ = cv2.Rodrigues(r)
    Cpos = (-R.T @ t).ravel()
    if caixa and not (np.all(Cpos >= np.array(caixa[0])) and np.all(Cpos <= np.array(caixa[1]))):
        continue
    if melhor is None or err.mean() < melhor[0]:
        melhor = (err.mean(), fovv, Cpos, R, err)

if melhor is None:
    sys.exit('nenhuma solução: confira os pontos (px x m) e a caixa camera_dentro')
e, fovv, Cpos, R, err = melhor
frente = R.T @ np.array([0, 0, 1.0])          # OpenCV: z para a frente, y para baixo
alvo = Cpos + frente * 2.5
cima = R.T @ np.array([0, -1.0, 0])
print(f'erro médio {e:.1f} px | fov vertical {fovv:.2f}°')
print('posição', Cpos.round(3).tolist(), '| alvo', alvo.round(3).tolist(), '| cima', cima.round(3).tolist())
for n, x in zip(nomes, err):
    print(f'  {n:30s} {x:6.1f} px')
if abs(cima[1]) < 0.97:
    print('aviso: a câmera do render tem rolagem (cima não é Y). OrbitControls assume Y para cima.')
fmt = lambda v: '[' + ', '.join(f'{x:.3f}' for x in v) + ']'
print(f"\nPOSES: 7: {{ pos: {fmt(Cpos)}, alvo: {fmt(alvo)}, fov: {fovv:.2f}, render: true }},")
print(f'(fov para imagem {W}x{H}, aspecto {W / H:.3f}; se não for 16:9, ajuste a regra "cover" de fovPara)')
