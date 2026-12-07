#!/usr/bin/env bash
# Joins the two halves of the README demo into demo/lineage-mode.gif:
#   out/session.mp4        the mocked terminal session, rendered from session.json
#   out/lineage-mode.mp4   the app tour, recorded from scenario.yaml
# Both are 960x540 at 30 fps; README.md says how each is made.
# Needs ffmpeg and gifsicle.
set -euo pipefail
cd "$(dirname "$0")"

term=out/session.mp4
tour=out/lineage-mode.mp4
for clip in "$term" "$tour"; do
  [ -f "$clip" ] || { echo "missing demo/$clip: make it first (demo/README.md)" >&2; exit 1; }
done

fade=0.4
length=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$term")
offset=$(awk -v d="$length" -v f="$fade" 'BEGIN { printf "%.3f", d - f }')

# The tour plays at 1.15x and its last frame is held for a second before the loop.
ffmpeg -loglevel error -y -i "$term" -i "$tour" -filter_complex "
  [0:v]fps=30,format=yuv420p[a];
  [1:v]setpts=PTS/1.15,fps=30,format=yuv420p,tpad=stop_mode=clone:stop_duration=1[b];
  [a][b]xfade=transition=fade:duration=$fade:offset=$offset,fps=10,split[x][y];
  [x]palettegen=max_colors=128:stats_mode=diff[p];
  [y][p]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle" out/joined.gif
gifsicle -O3 --lossy=30 out/joined.gif -o lineage-mode.gif

seconds=$(ffprobe -v error -show_entries format=duration -of csv=p=0 lineage-mode.gif)
echo "demo/lineage-mode.gif: $(($(wc -c < lineage-mode.gif) / 1024)) KiB, ${seconds%.*} s"
