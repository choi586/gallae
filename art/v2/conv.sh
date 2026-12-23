#!/bin/sh
# raw/*.png → src/assets/art/*.jpg (너비 1600) 와 t/*.jpg (너비 320)
# 가장자리 종이 테두리를 4%씩 잘라 낸다.
cd "$(dirname "$0")"
out=../../src/assets/art
mkdir -p "$out/t"
for f in raw/*.png; do n=$(basename "$f" .png)
  [ "$n" = "_key" ] && continue
  [ "$out/$n.jpg" -nt "$f" ] && continue
  ffmpeg -y -loglevel error -i "$f" -vf "crop=iw*0.92:ih*0.92,scale=1600:-2" -q:v 4 "$out/$n.jpg"
  ffmpeg -y -loglevel error -i "$f" -vf "crop=iw*0.92:ih*0.92,scale=320:-2" -q:v 5 "$out/t/$n.jpg"
done
ls "$out"/*.jpg | wc -l; du -sh "$out"
