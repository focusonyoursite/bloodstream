#!/bin/sh
set -eu

HOST_NAME="com.bdle.stream.host"
GECKO_ID="bdle@bdle.stream"
SCRIPT_DIR="$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)"
HOST_PY="$SCRIPT_DIR/native-host/bdle_host.py"

if [ ! -f "$HOST_PY" ]; then
  echo "ERROR: Native host script not found: $HOST_PY" >&2
  exit 1
fi
chmod +x "$HOST_PY" 2>/dev/null || true

MODE="install"
CHROME_ID=""
for arg in "$@"; do
  case "$arg" in
    --uninstall)
      MODE="uninstall"
      ;;
    --firefox-only)
      MODE="firefox-only"
      ;;
    -h|--help)
      echo "Usage: $0 <chrome-extension-id> | --firefox-only | --uninstall"
      exit 0
      ;;
    *)
      if [ -n "$CHROME_ID" ]; then
        echo "ERROR: Unexpected extra argument: $arg" >&2
        exit 1
      fi
      CHROME_ID="$arg"
      ;;
  esac
done

if [ "$MODE" = "install" ]; then
  if [ -z "$CHROME_ID" ]; then
    echo "Usage: $0 <chrome-extension-id> | --firefox-only | --uninstall" >&2
    exit 1
  fi
  if ! printf '%s' "$CHROME_ID" | grep -Eq '^[a-p]{32}$'; then
    echo "ERROR: Invalid Chromium extension ID '$CHROME_ID' (expected 32 lowercase letters a-p)." >&2
    exit 1
  fi
fi

is_wsl() {
  if [ -n "${WSL_DISTRO_NAME:-}" ]; then
    return 0
  fi
  if [ -r /proc/version ] && grep -qi "microsoft" /proc/version; then
    return 0
  fi
  return 1
}

write_chrome_manifest() {
  target_file="$1"
  host_path="$2"
  ext_id="$3"
  mkdir -p "$(dirname "$target_file")"
  cat > "$target_file" <<EOF
{
  "name": "$HOST_NAME",
  "description": "Bloodstream Download Engine (bdle) local daemon auto-start bridge",
  "path": "$host_path",
  "type": "stdio",
  "allowed_origins": [
    "chrome-extension://$ext_id/"
  ]
}
EOF
}

write_firefox_manifest() {
  target_file="$1"
  host_path="$2"
  mkdir -p "$(dirname "$target_file")"
  cat > "$target_file" <<EOF
{
  "name": "$HOST_NAME",
  "description": "Bloodstream Download Engine (bdle) local daemon auto-start bridge",
  "path": "$host_path",
  "type": "stdio",
  "allowed_extensions": [
    "$GECKO_ID"
  ]
}
EOF
}

json_escape_path() {
  printf '%s' "$1" | sed 's/\\/\\\\/g'
}

if is_wsl && command -v reg.exe >/dev/null 2>&1 && command -v cmd.exe >/dev/null 2>&1 && command -v wslpath >/dev/null 2>&1; then
  WIN_LOCALAPPDATA="$(cmd.exe /c "echo %LOCALAPPDATA%" 2>/dev/null | tr -d '\r\n')"
  if [ -z "$WIN_LOCALAPPDATA" ] || [ "$WIN_LOCALAPPDATA" = "%LOCALAPPDATA%" ]; then
    echo "ERROR: Could not resolve Windows %LOCALAPPDATA%." >&2
    exit 1
  fi
  DISTRO="${WSL_DISTRO_NAME:-Ubuntu}"
  WIN_DIR="$WIN_LOCALAPPDATA\\Bloodstream"
  WSL_WIN_DIR="$(wslpath -u "$WIN_DIR")"
  CMD_WIN="$WIN_DIR\\bdle-native-host.cmd"
  CMD_WSL="$WSL_WIN_DIR/bdle-native-host.cmd"
  CHROME_JSON_WIN="$WIN_DIR\\$HOST_NAME.chrome.json"
  CHROME_JSON_WSL="$WSL_WIN_DIR/$HOST_NAME.chrome.json"
  FF_JSON_WIN="$WIN_DIR\\$HOST_NAME.firefox.json"
  FF_JSON_WSL="$WSL_WIN_DIR/$HOST_NAME.firefox.json"

  if [ "$MODE" = "uninstall" ]; then
    reg.exe delete "HKCU\\Software\\Google\\Chrome\\NativeMessagingHosts\\$HOST_NAME" /f >/dev/null 2>&1 || true
    reg.exe delete "HKCU\\Software\\Microsoft\\Edge\\NativeMessagingHosts\\$HOST_NAME" /f >/dev/null 2>&1 || true
    reg.exe delete "HKCU\\Software\\BraveSoftware\\Brave-Browser\\NativeMessagingHosts\\$HOST_NAME" /f >/dev/null 2>&1 || true
    reg.exe delete "HKCU\\Software\\Mozilla\\NativeMessagingHosts\\$HOST_NAME" /f >/dev/null 2>&1 || true
    rm -f "$CMD_WSL" "$CHROME_JSON_WSL" "$FF_JSON_WSL"
    echo "Uninstalled $HOST_NAME from Windows HKCU registry and $WIN_DIR."
    exit 0
  fi

  mkdir -p "$WSL_WIN_DIR"
  printf '@echo off\r\nwsl.exe -d %s -- python3 "%s"\r\n' "$DISTRO" "$HOST_PY" > "$CMD_WSL"
  ESCAPED_CMD="$(json_escape_path "$CMD_WIN")"

  if [ "$MODE" = "install" ]; then
    write_chrome_manifest "$CHROME_JSON_WSL" "$ESCAPED_CMD" "$CHROME_ID"
    reg.exe add "HKCU\\Software\\Google\\Chrome\\NativeMessagingHosts\\$HOST_NAME" /ve /t REG_SZ /d "$CHROME_JSON_WIN" /f >/dev/null
    reg.exe add "HKCU\\Software\\Microsoft\\Edge\\NativeMessagingHosts\\$HOST_NAME" /ve /t REG_SZ /d "$CHROME_JSON_WIN" /f >/dev/null
    reg.exe add "HKCU\\Software\\BraveSoftware\\Brave-Browser\\NativeMessagingHosts\\$HOST_NAME" /ve /t REG_SZ /d "$CHROME_JSON_WIN" /f >/dev/null
  fi

  write_firefox_manifest "$FF_JSON_WSL" "$ESCAPED_CMD"
  reg.exe add "HKCU\\Software\\Mozilla\\NativeMessagingHosts\\$HOST_NAME" /ve /t REG_SZ /d "$FF_JSON_WIN" /f >/dev/null

  echo "Installed $HOST_NAME for Windows (WSL2 distro: $DISTRO) at $WIN_DIR"
  if [ "$MODE" = "install" ]; then
    echo "Registered Chrome, Edge, Brave (ID: $CHROME_ID) and Firefox ($GECKO_ID)."
  else
    echo "Registered Firefox ($GECKO_ID)."
  fi
  exit 0
fi

OS_NAME="$(uname -s)"
if [ "$OS_NAME" = "Darwin" ]; then
  CHROME_DIRS="
$HOME/Library/Application Support/Google/Chrome/NativeMessagingHosts
$HOME/Library/Application Support/Chromium/NativeMessagingHosts
$HOME/Library/Application Support/BraveSoftware/Brave-Browser/NativeMessagingHosts
$HOME/Library/Application Support/Microsoft Edge/NativeMessagingHosts
"
  FF_DIR="$HOME/Library/Application Support/Mozilla/NativeMessagingHosts"
else
  CHROME_DIRS="
$HOME/.config/google-chrome/NativeMessagingHosts
$HOME/.config/chromium/NativeMessagingHosts
$HOME/.config/BraveSoftware/Brave-Browser/NativeMessagingHosts
$HOME/.config/microsoft-edge/NativeMessagingHosts
"
  FF_DIR="$HOME/.mozilla/native-messaging-hosts"
fi

if [ "$MODE" = "uninstall" ]; then
  printf '%s\n' "$CHROME_DIRS" | while IFS= read -r dir; do
    [ -n "$dir" ] && rm -f "$dir/$HOST_NAME.json"
  done
  rm -f "$FF_DIR/$HOST_NAME.json"
  echo "Uninstalled $HOST_NAME native messaging manifests."
  exit 0
fi

if [ "$MODE" = "install" ]; then
  printf '%s\n' "$CHROME_DIRS" | while IFS= read -r dir; do
    if [ -n "$dir" ]; then
      write_chrome_manifest "$dir/$HOST_NAME.json" "$HOST_PY" "$CHROME_ID"
    fi
  done
fi

write_firefox_manifest "$FF_DIR/$HOST_NAME.json" "$HOST_PY"

echo "Installed $HOST_NAME -> $HOST_PY"
if [ "$MODE" = "install" ]; then
  echo "Registered Chrome/Chromium/Brave/Edge (ID: $CHROME_ID) and Firefox ($GECKO_ID)."
else
  echo "Registered Firefox ($GECKO_ID)."
fi
