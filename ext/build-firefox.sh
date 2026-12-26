#!/bin/sh
set -eu

EXT_DIR="$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)"
OUT_DIR="$EXT_DIR/dist-firefox"

rm -rf "$OUT_DIR"
mkdir -p "$OUT_DIR"

cp -R "$EXT_DIR/_locales" "$EXT_DIR/icons" "$OUT_DIR/"
cp \
  "$EXT_DIR/background.js" \
  "$EXT_DIR/content.js" \
  "$EXT_DIR/i18n.js" \
  "$EXT_DIR/options.html" \
  "$EXT_DIR/options.js" \
  "$EXT_DIR/popup.css" \
  "$EXT_DIR/popup.html" \
  "$EXT_DIR/popup.js" \
  "$OUT_DIR/"
cp "$EXT_DIR/manifest.firefox.json" "$OUT_DIR/manifest.json"

echo "Built Firefox MV3 package: $OUT_DIR/manifest.json"
