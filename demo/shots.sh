#!/usr/bin/env bash
# Takes the two README stills from the running demo app (README.md, step 1):
#   shot-number.png   a lineage card, opened by ?focus=<element id>
#   shot-column.png   a column outlined by ?fcol=<table.column>
# Both states are reached by URL alone, so a headless Chrome is enough.
# Needs Chrome (set CHROME to another binary) and ffmpeg.
set -euo pipefail
cd "$(dirname "$0")"

chrome=${CHROME:-/Applications/Google Chrome.app/Contents/MacOS/Google Chrome}
base=http://localhost:3947
profile=$(mktemp -d)
trap 'rm -rf "$profile"' EXIT

shot() { # file, window size, url
  "$chrome" --headless --hide-scrollbars --user-data-dir="$profile" \
    --force-device-scale-factor=2 --virtual-time-budget=6000 \
    --window-size="$2" --screenshot="$1" "$3" >/dev/null 2>&1
  [ -s "$1" ] || { echo "no screenshot for $3: is the app running on $base?" >&2; exit 1; }
}

mkdir -p out
shot out/number.png 960,420 "$base/overview?lineage=1&focus=kpi-discount-rate"
# keep the card and the tile it belongs to
ffmpeg -loglevel error -y -i out/number.png -vf crop=928:580:406:124 shot-number.png
shot shot-column.png 560,350 "$base/trends?lineage=1&focus=table-weekly-sales&fcol=v_store_sales_weekly.net_sales"
ls -l shot-number.png shot-column.png
