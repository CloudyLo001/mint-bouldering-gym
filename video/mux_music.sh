#!/usr/bin/env bash
# Lays Mint music take C under the launch video. The track is offset 4.6 s so its 8-s phrase
# drops land on the edit: 3.4 s (swoop into the aisle), 11.4 s (whip to the right wall),
# 19.4 s (accelerate down the aisle); its outro decays under the final crane + settle.
# Linear gain to -14 LUFS (measured on the trimmed segment) + limiter at -1 dBTP keeps dynamics.
set -euo pipefail
cd "$(dirname "$0")/.."
B="/c/Users/Asus/AppData/Local/Microsoft/WinGet/Packages/Gyan.FFmpeg_Microsoft.Winget.Source_8wekyb3d8bbwe/ffmpeg-8.1.2-full_build/bin"
PRE="atrim=start=4.6:duration=30,asetpts=PTS-STARTPTS,afade=t=in:st=0:d=0.25,afade=t=out:st=28.6:d=1.4"
I=$("$B/ffmpeg.exe" -hide_banner -nostats -i video/audio/themeC.mp3 -af "$PRE,ebur128" -f null - 2>&1 \
    | grep -A3 "Integrated loudness" | grep -o "I: *-[0-9.]*" | grep -o "\-[0-9.]*")
G=$(awk -v i="$I" 'BEGIN{printf "%.2f", -14 - i}')
"$B/ffmpeg.exe" -y -loglevel error -i bouldering-gym-launch.mp4 -i video/audio/themeC.mp3 \
  -filter_complex "[1:a]$PRE,volume=${G}dB,alimiter=limit=0.89:level=false,aresample=48000[a]" \
  -map 0:v -map "[a]" -c:v copy -c:a aac -b:a 256k -shortest -movflags +faststart bouldering-gym-launch-music.mp4
# Smaller copy (<30 MB) for phones / messaging.
"$B/ffmpeg.exe" -y -loglevel error -i bouldering-gym-launch-music.mp4 -c:v libx264 -preset slow -crf 24 \
  -c:a copy -movflags +faststart bouldering-gym-launch-music-mobile.mp4
ls -la bouldering-gym-launch-music*.mp4
