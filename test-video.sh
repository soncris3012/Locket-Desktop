#!/bin/bash
set -eu
cd "$(dirname "$0")"
temp=$(mktemp -d)
trap 'rm -rf "$temp"' EXIT
ffmpeg -loglevel error -f lavfi -i testsrc2=size=320x240:rate=24 -t 2 -c:v libx264 -pix_fmt yuv420p "$temp/test.mp4"
swiftc -module-cache-path "${TMPDIR:-/tmp}/sona-cache" Playback.swift PlaybackTest.swift -o "$temp/test"
"$temp/test" "$temp/test.mp4"
