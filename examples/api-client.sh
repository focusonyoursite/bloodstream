#!/bin/sh
set -eu

BASE_URL="${1:-http://127.0.0.1:7474}"
TARGET_URL="${2:-https://example.com/sample.mp4}"

pretty_json() {
    if command -v python3 >/dev/null 2>&1; then
        python3 -m json.tool
    else
        cat
    fi
}

echo "GET ${BASE_URL}/api/health"
curl -fsS "${BASE_URL}/api/health" | pretty_json

echo ""
echo "POST ${BASE_URL}/api/inspect"
PAYLOAD="$(TARGET_URL="$TARGET_URL" python3 -c 'import json, os; print(json.dumps({"url": os.environ["TARGET_URL"]}))' 2>/dev/null || printf '{"url":"%s"}' "$TARGET_URL")"
curl -sS -X POST \
    -H "Content-Type: application/json" \
    -d "$PAYLOAD" \
    "${BASE_URL}/api/inspect" | pretty_json

echo ""
echo "GET ${BASE_URL}/api/jobs"
curl -fsS "${BASE_URL}/api/jobs" | pretty_json
