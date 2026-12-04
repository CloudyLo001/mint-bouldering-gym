#!/usr/bin/env bash
# usage: encode.sh CUT ASPECT   ->  ../../route-setter-<CUT>s[-vertical].mp4, plus checks
set -e
cd "$(dirname "$0")"
CUT=$1; A=$2
SUF=""; [ "$A" = v ] && SUF="-vertical"
OUT="../../route-setter-${CUT}s${SUF}.mp4"
python sfx.py "$CUT" "$A" "music_${CUT}.wav" "mix_${CUT}_${A}.wav"
ffmpeg -nostdin -v error -y -framerate 60 -i "frames/${CUT}_${A}/f%05d.jpg" -i "mix_${CUT}_${A}.wav" \
  -r 60 -fps_mode cfr -c:v libx264 -preset veryfast -crf 18 -pix_fmt yuv420p \
  -c:a aac -b:a 192k -t "$CUT" -movflags +faststart "$OUT"
echo "== $OUT"
ffprobe -v error -count_frames -select_streams v -show_entries stream=width,height,r_frame_rate,nb_read_frames -of csv=p=0 "$OUT"
ffprobe -v error -show_entries format=duration -of csv=p=0 "$OUT"
echo "black:"; ffmpeg -nostdin -v info -i "$OUT" -vf blackdetect=d=0.05:pix_th=0.06 -an -f null - 2>&1 | grep -c black_start || true
echo "dupes:"; ffmpeg -nostdin -v info -i "$OUT" -vf mpdecimate=hi=64*4:lo=64:frac=0.1,showinfo -an -f null - 2>&1 | grep -c "showinfo.*n:" || true
echo "scene cuts:"; ffmpeg -nostdin -v info -i "$OUT" -vf "select='gt(scene,0.3)',showinfo" -an -f null - 2>&1 | grep -o "pts_time:[0-9.]*" | tr '\n' ' '; echo
