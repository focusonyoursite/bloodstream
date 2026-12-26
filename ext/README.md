# Bloodstream Browser Extension (Manifest V3)

Zero-bloat browser extension for the **Bloodstream Download Engine (`bdle`)** on Chrome, Edge, Brave, and Firefox (MV3). Detects `<video>`, `<audio>`, `<source>`, Open Graph media tags, direct media links, and inline `.m3u8`/`.mpd` manifests on the active tab, marks up to 3 visible detected elements with a lightweight toggleable crimson bleed cue (enabled by default), then dispatches them to your local Bloodstream daemon (`http://127.0.0.1:7474` by default). Website: [bdle.stream](https://bdle.stream) · Docs: [bdle.stream/docs/#clients](https://bdle.stream/docs/#clients).

If the daemon is offline, the popup keeps **Copy CLI command** and **Open Web App** immediately available.

## Auto-Start & Free-Port Discovery (1-Time Setup)

The extension automatically scans ports `7474`–`7489` in parallel when the remembered port is unreachable, and updates its saved daemon URL automatically. `bloodstream serve` also falls back to the next free consecutive port (`7474`–`7489`) when the preferred port is occupied.

To let the extension silently auto-start `bloodstream serve` via MV3 `nativeMessaging` (`com.bdle.stream.host`), register the zero-dependency Python 3 host once:

- **WSL2 / Linux / macOS (from repo root):** `./ext/install-native-host.sh <chrome-extension-id>` (or `--firefox-only` for Firefox). On WSL2, this automatically registers Chrome, Edge, Brave, and Firefox in Windows `HKCU` and `%LOCALAPPDATA%\Bloodstream`.
- **Windows PowerShell (from repo root):** `.\ext\install-native-host.bat <chrome-extension-id>`
- **Uninstall:** `./ext/install-native-host.sh --uninstall`

The popup and **Options** page include a one-click **Copy auto-start setup** button pre-filled with your extension ID whenever the bridge is not yet registered.

## Start the Local Daemon Manually

```sh
./bloodstream serve --port 7474
```

## Install Unpacked

### Chrome / Edge / Brave

1. Open `chrome://extensions` (`edge://extensions` or `brave://extensions`).
2. Enable **Developer mode**.
3. Click **Load unpacked**.
4. Select this `ext/` directory.
5. Pin **Bloodstream** to the toolbar for one-click access.

### Firefox (MV3)

1. Run `./ext/build-firefox.sh` to assemble the Firefox MV3 package.
2. Open `about:debugging#/runtime/this-firefox`.
3. Click **Load Temporary Add-on...**.
4. Select `ext/dist-firefox/manifest.json`.

Note: Temporary add-ons in Firefox remain loaded until the browser restarts.

## Permissions

- `activeTab` and `scripting`: read detected media on the active tab when opening the popup.
- `contextMenus`: add right-click **Send to Bloodstream** actions for pages, links, videos, and audio.
- `nativeMessaging`: invoke the local `com.bdle.stream.host` stdio bridge (`ping` and `ensure_daemon` only) to auto-start `bloodstream serve` on a free loopback port.
- `storage`: persist daemon URL, auto-start toggle, preset, connections, fragments, HTTP backend, output template, language, and theme in local browser storage.
- `clipboardWrite`: copy the generated `bloodstream` CLI command.
- `alarms`: restore detected stream count badges reliably after status flashes across MV3 service worker suspension.
- Host access is restricted to `http://127.0.0.1/*` and `http://localhost/*`.

## Files

| File | Purpose |
|---|---|
| `manifest.json` | Chrome / Edge / Brave MV3 manifest (`background.service_worker`) |
| `manifest.firefox.json` | Firefox MV3 manifest (`background.scripts` + `gecko` settings) |
| `build-firefox.sh` | Copies extension files + `manifest.firefox.json` into `ext/dist-firefox/` |
| `native-host/bdle_host.py` | Zero-dependency Python 3 MV3 Native Messaging host (free-port discovery + detached auto-start) |
| `install-native-host.sh` / `.bat` | One-time user-scope installer for Windows 11/WSL2, Linux, and macOS |
| `background.js` | Context menus, daemon health/download API bridge, tab badge count |
| `content.js` | Lightweight DOM and inline manifest detector (`GET_MEDIA`) |
| `popup.html` / `popup.css` / `popup.js` | `360px` Bloodstream popup UI |
| `options.html` / `options.js` | Extension preferences page |
| `i18n.js` | Shared EN / NL / ZH UI strings, config helpers, and CLI command builder |
| `_locales/{en,nl,zh_CN}/messages.json` | Localized manifest name, description, and context menu labels |
