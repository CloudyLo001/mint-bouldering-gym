#!/usr/bin/env bash
# Encodes frames/f_0001..0900.png into the 30 s launch video (H.264, 1080p30, no audio).
set -euo pipefail
cd "$(dirname "$0")"
FF="/c/Users/Asus/AppData/Local/Microsoft/WinGet/Packages/Gyan.FFmpeg_Microsoft.Winget.Source_8wekyb3d8bbwe/ffmpeg-8.1.2-full_build/bin/ffmpeg.exe"
"$FF" -y -loglevel error -framerate 30 -start_number 1 -i frames/f_%04d.png \
  -vf "fade=t=in:st=0:d=0.4,fade=t=out:st=29.4:d=0.6,format=yuv420p" \
  -c:v libx264 -preset slow -crf 15 -profile:v high -movflags +faststart -an \
  ../bouldering-gym-launch.mp4
ls -la ../bouldering-gym-launch.mp4
