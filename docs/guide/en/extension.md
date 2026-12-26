# Browser Extension (MV3)

[Docs](../../README.md) · **English** | [Nederlands](../nl/extension.md) | [简体中文](../zh/extension.md)

The Manifest V3 extension in `ext/` detects media on the active tab and sends download jobs to the local **Bloodstream Download Engine (`bdle`)** daemon (`bloodstream serve`), copies the CLI command, or opens the GUI/PWA. Site: [bdle.stream](https://bdle.stream).

## Features

- Detects `<video>`, `<audio>`, `<source>`, and inline `.m3u8` / `.mpd` links on the current page.
- Updates toolbar badge count when media streams are found.
- Adds a `"Send to Bloodstream"` context menu entry for pages, links, videos, and audio elements.
- Compact `360px` popup with format presets (`Best`, `1080p`, `MP3`, `Opus`), connection count (`1`-`16`), and HTTP backend (`Auto`, `Blood`, `Curl`).
- Always provides `Copy CLI command` and `Open Web App` (`<daemon>/app/?url=<encoded>`) even when the local daemon is offline.
- Dark (default) and Light themes plus English, Nederlands, and 简体中文 localization (`_locales/{en,nl,zh_CN}/messages.json`).

## Permissions

Declared in `ext/manifest.json`:

- `activeTab`, `contextMenus`, `storage`, `clipboardWrite`, `scripting`
- `host_permissions`: `http://127.0.0.1/*`, `http://localhost/*`

No remote scripts, no inline scripts, and no analytics.

## Load Unpacked

### Chrome / Edge / Brave

1. Start the daemon if you want direct sending: `./bloodstream serve --port 7474`
2. Open `chrome://extensions` (or `edge://extensions`, `brave://extensions`).
3. Enable **Developer mode**.
4. Click **Load unpacked** and select the `ext/` directory.

### Firefox

1. Run `./ext/build-firefox.sh`.
2. Open `about:debugging#/runtime/this-firefox`.
3. Click **Load Temporary Add-on...**.
4. Select `ext/dist-firefox/manifest.json` (uses `manifest.firefox.json` with `background.scripts` and `browser_specific_settings.gecko`).

## Configuration

Open the extension **Options** page (`ext/options.html`) to set:

- Daemon URL (default: `http://127.0.0.1:7474`)
- Default format preset (`Best`, `1080p`, `MP3`, `Opus`)
- Default HTTP connections and concurrent fragments
- Default HTTP backend (`auto`, `blood`, `curl`)
- Output filename template
- Language (`en`, `nl`, `zh`) and theme (`dark`, `light`)

All settings are stored locally in `chrome.storage.local`.

## Troubleshooting

- **Daemon dot shows offline:** verify `./bloodstream serve` is running and listening on the configured host/port, and open `http://127.0.0.1:7474/api/health`.
- **No stream detected on a page:** the current page URL is always listed first so sites handled by native extractors still send cleanly.
