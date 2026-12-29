#!/usr/bin/env bash
# Regenerates the web images from the masters in assets/source. Needs ffmpeg and cwebp.
set -euo pipefail
cd "$(dirname "$0")/.."
S=assets/source
f() { ffmpeg -y -hide_banner -loglevel error "$@"; }

f -i $S/wordmark-dark.png -vf 'crop=1500:560:274:104,chromakey=0x111111:0.05:0.02,scale=256:-1:flags=lanczos' -frames:v 1 public/brand/wordmark.png
cwebp -quiet -q 85 public/brand/wordmark.png -o public/brand/wordmark.webp
rm public/brand/wordmark.png
# Fan head only, so that it stays readable at small sizes.
f -i $S/fan-vintage.png -vf 'crop=800:800:227:0,scale=96:96:flags=lanczos' -frames:v 1 public/brand/fan.png
cwebp -quiet -q 85 public/brand/fan.png -o public/brand/fan.webp
rm public/brand/fan.png
icon() { f -f lavfi -i "color=c=black:s=${1}x${1}:r=1" -i $S/fan-vintage.png \
  -filter_complex "[1:v]crop=800:800:227:0,scale=${2}:${2}:flags=lanczos[fan];[0:v][fan]overlay=${3}:${3},format=rgb24" \
  -frames:v 1 "$4"; }
icon 192 172 10 public/icons/icon-192.png
icon 512 460 26 public/icons/icon-512.png
icon 512 360 76 public/icons/maskable-512.png
icon 180 154 13 src/app/apple-icon.png
icon 48 48 0 src/app/icon.png
f -f lavfi -i 'color=c=black:s=1200x630:r=1' -i $S/wordmark-dark.png -i $S/fan-vintage.png \
  -filter_complex '[1:v]crop=1500:560:274:104,chromakey=0x111111:0.05:0.02,scale=600:-1[logo];[2:v]crop=800:800:227:0,scale=420:420[fan];[0:v]drawbox=x=718:y=90:w=1:h=450:color=0x333333:t=fill[base];[base][logo]overlay=70:210[a];[a][fan]overlay=755:105,format=yuv420p' \
  -frames:v 1 -q:v 4 public/brand/share.jpg
