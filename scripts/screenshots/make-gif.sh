#!/usr/bin/env bash
# Convert the newest recorded demo video into public/screenshots/demo.gif (needs ffmpeg).
set -euo pipefail
video=$(ls -t test-results/demo-video/*.webm | head -1)
palette=$(mktemp -t palette).png
ffmpeg -loglevel error -y -i "$video" -vf "fps=8,scale=800:-1:flags=lanczos,palettegen=max_colors=96" "$palette"
ffmpeg -loglevel error -y -i "$video" -i "$palette" \
  -lavfi "fps=8,scale=800:-1:flags=lanczos[x];[x][1:v]paletteuse=dither=bayer:bayer_scale=5" \
  public/screenshots/demo.gif
rm -f "$palette"
echo "public/screenshots/demo.gif: $(du -h public/screenshots/demo.gif | cut -f1)"
