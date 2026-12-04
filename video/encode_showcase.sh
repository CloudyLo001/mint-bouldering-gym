#!/usr/bin/env bash
# 20 s showcase: frames_showcase/s_0001..0600.png + a calm Mint music take.
# Usage: encode_showcase.sh <track.mp3> <offset_s> <out_basename>
#   calmA offset 2.5 (lo-fi Rhodes/guitar; its ending lands at 20 s)    -> main version
#   calmB offset 0.9 (soft ambient; its natural fade lands at the end)  -> alternate
set -euo pipefail
cd "$(dirname "$0")/.."
TRACK=${1:-video/audio/calmA.mp3}; OFF=${2:-2.5}; OUT=${3:-bouldering-gym-showcase}
B="/c/Users/Asus/AppData/Local/Microsoft/WinGet/Packages/Gyan.FFmpeg_Microsoft.Winget.Source_8wekyb3d8bbwe/ffmpeg-8.1.2-full_build/bin"
PRE="atrim=start=${OFF}:duration=20,asetpts=PTS-STARTPTS,afade=t=in:st=0:d=0.4,afade=t=out:st=18.5:d=1.5"
I=$("$B/ffmpeg.exe" -hide_banner -nostats -i "$TRACK" -af "$PRE,ebur128" -f null - 2>&1 \
    | grep -A3 "Integrated loudness" | grep -o "I: *-[0-9.]*" | grep -o "\-[0-9.]*")
G=$(awk -v i="$I" 'BEGIN{printf "%.2f", -15 - i}')
"$B/ffmpeg.exe" -y -loglevel error -framerate 30 -start_number 1 -i video/frames_showcase/s_%04d.png -i "$TRACK" \
  -filter_complex "[0:v]fade=t=in:st=0:d=0.3,fade=t=out:st=19.5:d=0.5,format=yuv420p[v];[1:a]$PRE,volume=${G}dB,alimiter=limit=0.89:level=false,aresample=48000[a]" \
  -map "[v]" -map "[a]" -c:v libx264 -preset slow -crf 16 -profile:v high -c:a aac -b:a 256k \
  -shortest -movflags +faststart "$OUT.mp4"
"$B/ffmpeg.exe" -y -loglevel error -i "$OUT.mp4" -c:v libx264 -preset slow -crf 24 -c:a copy \
  -movflags +faststart "$OUT-mobile.mp4"
ls -la "$OUT"*.mp4
