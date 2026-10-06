#!/usr/bin/env bash
# D-105 step 3 / D-106: PNG frames + SRT (+ optional narration file) -> H.264 MP4 1080×1920 with ffmpeg (build tool only).
# No upload, no TTS call, no download: narration, if any, is an audio file a person made elsewhere and passes in.
# Usage: scripts/video/assemble.sh <scenes-dir> <out.mp4> [--audio <file>] [--burn-subs]
#   <scenes-dir>  holds frames/frames.txt (render-frames.ts) and subtitles.srt
#   <out.mp4>     a bare file name lands in dist/video/ (git-ignored); a path is used as given
#   --audio f     mux f as the audio track (padded with silence or cut to the video length)
#   --burn-subs   burn subtitles.srt into the picture (libass, font Noto Sans CJK KR); without it the SRT stays a side file
#   FFMPEG=/path/to/ffmpeg overrides the binary. Exit 1: missing input, 2: bad option.
set -euo pipefail
usage() { echo "usage: scripts/video/assemble.sh <scenes-dir> <out.mp4> [--audio <file>] [--burn-subs]" >&2; exit 2; }
[ $# -ge 2 ] || usage
dir="$1"; out="$2"; shift 2
burn=0; audio=""
while [ $# -gt 0 ]; do
  case "$1" in
    --burn-subs|--burn) burn=1 ;;
    --audio) [ $# -ge 2 ] || usage; audio="$(cd "$(dirname "$2")" && pwd)/$(basename "$2")"; shift ;;
    *) echo "unknown option $1" >&2; usage ;;
  esac
  shift
done
ff="${FFMPEG:-ffmpeg}"
command -v "$ff" >/dev/null || { echo "ffmpeg not found (set FFMPEG=/path/to/ffmpeg)" >&2; exit 1; }
[ -f "$dir/frames/frames.txt" ] || { echo "no frames/frames.txt in $dir (run render-frames first)" >&2; exit 1; }
[ -z "$audio" ] || [ -f "$audio" ] || { echo "audio file not found: $audio" >&2; exit 1; }
root="$(cd "$(dirname "$0")/../.." && pwd)"
case "$out" in
  */* | *\\* | [A-Za-z]:*) out="$(mkdir -p "$(dirname "$out")" && cd "$(dirname "$out")" && pwd)/$(basename "$out")" ;;
  *) mkdir -p "$root/dist/video"; out="$root/dist/video/$out" ;;
esac
cd "$dir"
# total = sum of the frame durations (the last frame is listed twice for the concat demuxer; -t trims the extra)
total=$(awk '/^duration/{s+=$2} END{printf "%.3f", s}' frames/frames.txt)
vf="fps=30,scale=1080:1920:flags=lanczos,format=yuv420p"
if [ "$burn" = 1 ]; then
  [ -f subtitles.srt ] || { echo "no subtitles.srt in $dir" >&2; exit 1; }
  # the subtitle path is relative to the working directory (no drive colon on Windows)
  vf="$vf,subtitles=subtitles.srt:force_style='FontName=Noto Sans CJK KR,FontSize=7,MarginV=26,MarginL=12,MarginR=12,BorderStyle=3,Outline=1,BackColour=&H99000000&'"
fi
if [ -n "$audio" ]; then
  "$ff" -y -loglevel error -f concat -safe 0 -i frames/frames.txt -i "$audio" -t "$total" -vf "$vf" -af apad -c:v libx264 -preset medium -crf 20 -pix_fmt yuv420p -c:a aac -b:a 160k -movflags +faststart "$out"
else
  "$ff" -y -loglevel error -f concat -safe 0 -i frames/frames.txt -t "$total" -vf "$vf" -c:v libx264 -preset medium -crf 20 -pix_fmt yuv420p -an -movflags +faststart "$out"
fi
echo "$out"
