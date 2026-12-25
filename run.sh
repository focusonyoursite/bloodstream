#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BIN="$SCRIPT_DIR/bloodstream"

if [ ! -x "$BIN" ]; then
  export PATH="$HOME/.blood/bin:$PATH"
  if ! command -v blood >/dev/null 2>&1; then
    echo "bloodstream: Blood toolchain not found in PATH or ~/.blood/bin" >&2
    exit 1
  fi
  (cd "$SCRIPT_DIR" && blood build bloodstream.main -o "$BIN")
fi

exec "$BIN" "$@"
