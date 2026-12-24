#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
export PATH="$JAVA_HOME/bin:$BUILD_TOOLS:$PATH"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
mkdir "$tmp/classes"
aapt2 compile --dir res -o "$tmp/res.zip"
aapt2 link -o "$tmp/base.apk" -I "$ANDROID_JAR" --manifest AndroidManifest.xml "$tmp/res.zip"
javac --release 8 -encoding UTF-8 -cp "$ANDROID_JAR" -d "$tmp/classes" MainActivity.java
d8 --min-api 26 --lib "$ANDROID_JAR" --output "$tmp" "$tmp/classes/com/soncris3012/sona/MainActivity.class"
(cd "$tmp"; zip -q base.apk classes.dex)
zipalign -f 4 "$tmp/base.apk" "$tmp/aligned.apk"
apksigner sign --ks "$KEYSTORE" --ks-pass file:"$PASSFILE" --ks-key-alias sona --out "$OUTPUT" "$tmp/aligned.apk"
apksigner verify --verbose --print-certs "$OUTPUT"
aapt2 dump badging "$OUTPUT" | grep -E '^(package|sdkVersion|targetSdkVersion|launchable-activity)'
