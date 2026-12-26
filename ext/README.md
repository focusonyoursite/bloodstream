# Bloodstream Browser Extension (Manifest V3)

Zero-bloat browser extension for the **Bloodstream Download Engine (`bdle`)** on Chrome, Edge, Brave, and Firefox (MV3). Detects `<video>`, `<audio>`, `<source>`, Open Graph media tags, direct media links, and inline `.m3u8`/`.mpd` manifests on the active tab, then dispatches them to your local Bloodstream daemon (`http://127.0.0.1:7474` by default). Website: [bdle.stream](https://bdle.stream) · Docs: [bdle.stream/docs/#clients](https://bdle.stream/docs/#clients).

If the daemon is offline, the popup keeps **Copy CLI command** and **Open Web App** immediately available.

## Start the Local Daemon

```sh
bloodstream serve --port 7474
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
- `storage`: persist daemon URL, preset, connections, fragments, HTTP backend, output template, language, and theme in local browser storage.
- `clipboardWrite`: copy the generated `bloodstream` CLI command.
- `alarms`: restore detected stream count badges reliably after status flashes across MV3 service worker suspension.
- Host access is restricted to `http://127.0.0.1/*` and `http://localhost/*`.

## Files

| File | Purpose |
|---|---|
| `manifest.json` | Chrome / Edge / Brave MV3 manifest (`background.service_worker`) |
| `manifest.firefox.json` | Firefox MV3 manifest (`background.scripts` + `gecko` settings) |
| `build-firefox.sh` | Copies extension files + `manifest.firefox.json` into `ext/dist-firefox/` |
| `background.js` | Context menus, daemon health/download API bridge, tab badge count |
| `content.js` | Lightweight DOM and inline manifest detector (`GET_MEDIA`) |
| `popup.html` / `popup.css` / `popup.js` | `360px` Bloodstream popup UI |
| `options.html` / `options.js` | Extension preferences page |
| `i18n.js` | Shared EN / NL / ZH UI strings, config helpers, and CLI command builder |
| `_locales/{en,nl,zh_CN}/messages.json` | Localized manifest name, description, and context menu labels |
