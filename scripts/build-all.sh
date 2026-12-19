#!/usr/bin/env bash
# Builds every Needle package from Linux (or macOS):
#   dist/Needle-Setup-<v>-x64.exe        Windows installer
#   dist/Needle-Portable-<v>-x64.exe     Windows portable (no install)
#   dist/Needle-<v>-mac-AppleSilicon.zip macOS (M1/M2/M3/M4)
#   dist/Needle-<v>-mac-Intel.zip        macOS (Intel)
# Needs: node, zip. Optional: RCODESIGN=/path/to/rcodesign (ad-hoc signs the Mac apps when not on a Mac).
set -euo pipefail
cd "$(dirname "$0")/.."
V=$(node -p "require('./package.json').version")
rm -rf dist

# ---- Windows
npx electron-builder --win dir portable --x64
NSIS=$(ls -d ~/.cache/electron-builder/nsis/nsis-3* | head -1)
MAKENSIS="$NSIS/linux/makensis"; [ "$(uname)" = Darwin ] && MAKENSIS="$NSIS/mac/makensis"
[ -f build/icon.ico ] || cp dist/.icon-ico/icon.ico build/icon.ico
(cd build && NSISDIR="$NSIS" "$MAKENSIS" -V2 -DVERSION="$V" installer.nsi)

# ---- macOS
npx electron-builder --mac dir --x64 --arm64
if [ "$(uname)" = Darwin ]; then
  for d in mac mac-arm64; do codesign --force --deep --sign - "dist/$d/Needle.app"; done
elif [ -n "${RCODESIGN:-}" ]; then
  for d in mac mac-arm64; do "$RCODESIGN" sign "dist/$d/Needle.app"; done
else
  echo "warning: Mac apps are not signed; set RCODESIGN to ad-hoc sign them" >&2
fi
(cd dist/mac && zip -qry "../Needle-$V-mac-Intel.zip" Needle.app)
(cd dist/mac-arm64 && zip -qry "../Needle-$V-mac-AppleSilicon.zip" Needle.app)
ls -la dist/*.exe dist/*.zip
