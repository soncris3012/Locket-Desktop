#!/bin/bash
set -eu
cd "$(dirname "$0")"
export SWIFT_MODULECACHE_PATH="${TMPDIR:-/tmp}/sona-cache"
a=stage/Sona.app
mkdir -p "$a/Contents/MacOS" "$a/Contents/Resources" Icon.iconset
cp Info.plist "$a/Contents/"
cp Looks/*.png "$a/Contents/Resources/"
source flags.sh
cp "$webp/COPYING" "$a/Contents/Resources/WebP-LICENSE.txt"
swiftc "${flags[@]}" -module-cache-path "$SWIFT_MODULECACHE_PATH" Store.swift History.swift Publish.swift Locket.swift Playback.swift RollcallStreak.swift Studio.swift Gallery.swift Sona.swift -o "$a/Contents/MacOS/Sona"
swift -module-cache-path "$SWIFT_MODULECACHE_PATH" Icon.swift
for s in 16 32 128 256 512; do
sips -z $s $s Icon.png --out Icon.iconset/icon_${s}x${s}.png >/dev/null
sips -z $((s*2)) $((s*2)) Icon.png --out Icon.iconset/icon_${s}x${s}@2x.png >/dev/null
done
perl icon.pl > "$a/Contents/Resources/Icon.icns"
codesign -f -s - "$a"
codesign --verify --strict --deep "$a"
ln -sfn /Applications stage/Applications
hdiutil makehybrid -ov -hfs -hfs-volume-name Sona -o base.dmg stage
hdiutil convert -ov base.dmg -format UDZO -o Sona.dmg
hdiutil verify Sona.dmg
