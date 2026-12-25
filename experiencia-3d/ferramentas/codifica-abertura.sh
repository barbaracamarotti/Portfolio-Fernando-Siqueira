#!/usr/bin/env bash
# Transforma os quadros gravados (ferramentas/grava-abertura.cjs) nos vídeos da abertura:
#   public/abertura/<projeto>-<deitado|empe>-<claro|escuro>-<av1|h264>.mp4
# Uso: ferramentas/codifica-abertura.sh <pasta dos quadros> [vídeo ...]
# AV1 (10 bits: menos faixas nos degradês das paredes) para quem aceita; H.264 para o resto
# (iPhone e iPad mais antigos). O fundo do vídeo tem de bater com a cor da página: por isso a
# curva sRGB vai anotada no arquivo (com a do bt709, o Safari clareia o fundo).
set -euo pipefail
quadros=$1; shift
saida="$(dirname "$0")/../public/abertura"
mkdir -p "$saida"
cor=(-color_primaries bt709 -color_trc iec61966-2-1 -colorspace bt709 -color_range tv)
yuv='scale=out_color_matrix=bt709:out_range=tv:flags=accurate_rnd+full_chroma_int'
[ $# -gt 0 ] || set -- $(ls "$quadros")
for v in "$@"; do
  nome=${v/#505-/apto505-}
  entrada=(-framerate 30 -i "$quadros/$v/%04d.png")
  ffmpeg -v error -y "${entrada[@]}" -vf "$yuv,format=yuv420p" "${cor[@]}" -c:v libx264 -preset slower \
    -crf "${CRF_H264:-21}" -profile:v high -level 4.0 -g 90 -movflags +faststart "$saida/$nome-h264.mp4"
  SVT_LOG=1 ffmpeg -v error -y "${entrada[@]}" -vf "$yuv,format=yuv420p10le" "${cor[@]}" -c:v libsvtav1 -preset 4 \
    -crf "${CRF_AV1:-32}" -g 90 -svtav1-params tune=0 -movflags +faststart "$saida/$nome-av1.mp4"
  ls -l "$saida/$nome"-*.mp4 | awk '{print $5, $9}'
done
