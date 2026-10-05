#!/usr/bin/env bash
# D-105 step 3: frames + subtitles (+ optional narration file) -> MP4 with ffmpeg. No upload, no TTS call:
# narration, if any, is a file a person made elsewhere (free TTS output) and passes in.
# Usage: scripts/video/assemble.sh <dir with frames/ and subtitles.srt> [--burn] [--audio narration.mp3]
#   FFMPEG=/path/to/ffmpeg to override; output <dir>/video.mp4 (dist/ is not committed).
set -euo pipefail
dir="${1:?usage: assemble.sh <dir> [--burn] [--audio file]}"; shift
burn=0; audio=""
while [ $# -gt 0 ]; do
  case "$1" in
    --burn) burn=1 ;;
    --audio) audio="$2"; shift ;;
    *) echo "unknown option $1" >&2; exit 2 ;;
  esac
  shift
done
ff="${FFMPEG:-ffmpeg}"
cd "$dir"
[ -f frames/frames.txt ] || { echo "no frames/frames.txt in $dir (run render-frames first)" >&2; exit 1; }
# total = sum of the frame durations (the last frame is listed twice for the concat demuxer; -t trims the extra)
total=$(awk '/^duration/{s+=$2} END{printf "%.3f", s}' frames/frames.txt)
vf="fps=30,format=yuv420p"
# libass needs a Korean-capable font; the subtitle file is read relative to the working directory (no drive colon)
[ "$burn" = 1 ] && vf="$vf,subtitles=subtitles.srt:force_style='FontName=Malgun Gothic,FontSize=7,MarginV=26,MarginL=12,MarginR=12,BorderStyle=3,Outline=1,BackColour=&H99000000&'"
if [ -n "$audio" ]; then
  "$ff" -y -loglevel error -f concat -safe 0 -i frames/frames.txt -i "$audio" -t "$total" -vf "$vf" -c:v libx264 -preset medium -crf 20 -c:a aac -shortest -movflags +faststart video.mp4
else
  "$ff" -y -loglevel error -f concat -safe 0 -i frames/frames.txt -t "$total" -vf "$vf" -c:v libx264 -preset medium -crf 20 -an -movflags +faststart video.mp4
fi
echo "$dir/video.mp4"
