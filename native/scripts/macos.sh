#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
[[ "$(uname -s)" == Darwin ]] || { echo "Chạy trên macOS với Xcode Command Line Tools"; exit 1; }
cargo test --locked
cargo build --release --locked --bin sona-native
mkdir -p dist
stage="$(mktemp -d)"
trap 'rm -rf "$stage"' EXIT
app="$stage/Sona Native.app"
mkdir -p "$app/Contents/MacOS"
cp "${CARGO_TARGET_DIR:-target}/release/sona-native" "$app/Contents/MacOS/Sona"
cat > "$app/Contents/Info.plist" <<'PLIST'
<?xml version="1.0" encoding="UTF-8"?>
<plist version="1.0"><dict>
<key>CFBundleExecutable</key><string>Sona</string>
<key>CFBundleName</key><string>Sona Native</string>
<key>CFBundleIdentifier</key><string>com.soncris3012.sona.native.preview</string>
<key>CFBundlePackageType</key><string>APPL</string>
<key>CFBundleShortVersionString</key><string>0.1.0</string>
<key>CFBundleVersion</key><string>1</string>
<key>NSHighResolutionCapable</key><true/>
<key>NSCameraUsageDescription</key><string>Sona dùng camera khi bạn bật chế độ chụp ảnh.</string>
<key>NSMicrophoneUsageDescription</key><string>Thu tiếng khi bạn chọn Micro để quay video.</string>
</dict></plist>
PLIST
plutil -lint "$app/Contents/Info.plist"
codesign --force --sign - "$app"
codesign --verify --strict "$app"
ln -s /Applications "$stage/Applications"
hdiutil create -volname "Sona Native" -srcfolder "$stage" -format UDZO "dist/Sona-Native-$(uname -m)-$(date +%Y%m%d%H%M%S).dmg"
