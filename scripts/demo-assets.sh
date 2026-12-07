#!/bin/sh
# Synthetic geometry for QA only. No official designs or band media.
set -eu
dest=${1:?Usage: demo-assets.sh NEW_ASSET_DIR}
mkdir "$dest"
still() {
  ffmpeg -nostdin -v error -f lavfi -i "$2" -frames:v 1 -threads 1 "$dest/$1.png"
}
still tower 'color=c=0x211638:s=854x480,drawgrid=w=56:h=56:t=2:c=0x443067,drawbox=x=363:y=40:w=120:h=370:c=0x614897:t=5'
still kage 'color=c=black@0:s=240x240,format=rgba,drawbox=x=60:y=52:w=120:h=135:c=0x16aacc:t=fill:replace=1'
still fuzzy 'color=c=black@0:s=240x240,format=rgba,drawbox=x=54:y=59:w=132:h=119:c=0xe16e64:t=fill:replace=1'
still lord 'color=c=black@0:s=240x240,format=rgba,drawbox=x=56:y=48:w=128:h=138:c=0xbb47ff:t=fill:replace=1'
still test-eyes 'color=c=black@0:s=240x240,format=rgba,drawbox=x=91:y=91:w=15:h=10:c=white:t=fill:replace=1,drawbox=x=135:y=91:w=15:h=10:c=white:t=fill:replace=1'
still test-mouth 'color=c=black@0:s=240x240,format=rgba,drawbox=x=102:y=116:w=36:h=9:c=black:t=fill:replace=1'
ffmpeg -nostdin -v error -f lavfi -i 'sine=frequency=110:duration=13' -af 'volume=0.6' -c:a pcm_s16le "$dest/background.wav"
