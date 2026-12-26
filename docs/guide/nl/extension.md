# Browserextensie (MV3)

[Docs](../../README.md) · [English](../en/extension.md) | **Nederlands** | [简体中文](../zh/extension.md)

De Manifest V3-extensie in `ext/` detecteert media op het actieve tabblad en stuurt taken naar de lokale **Bloodstream Download Engine (`bdle`)**-daemon (`bloodstream serve`), kopieert het CLI-commando of opent de GUI/PWA. Site: [bdle.stream](https://bdle.stream).

## Functies

- Detecteert `<video>`, `<audio>`, `<source>` en inline `.m3u8`- / `.mpd`-links op de huidige pagina.
- Toont het aantal gedetecteerde streams op de toolbar-badge.
- Voegt `"Send to Bloodstream"` toe aan het contextmenu voor pagina's, links, video en audio.
- Compacte `360px` popup met format-presets (`Best`, `1080p`, `MP3`, `Opus`), verbindingen (`1`-`16`) en HTTP-backend (`Auto`, `Blood`, `Curl`).
- Altijd beschikbaar zonder daemon: `Copy CLI command` en `Open Web App` (`<daemon>/app/?url=<encoded>`).
- Dark (standaard) en Light thema plus English, Nederlands en 简体中文 (`_locales/{en,nl,zh_CN}/messages.json`).

## Permissies

Gedeclareerd in `ext/manifest.json`:

- `activeTab`, `contextMenus`, `storage`, `clipboardWrite`, `scripting`
- `host_permissions`: `http://127.0.0.1/*`, `http://localhost/*`

Geen externe scripts, geen inline scripts en geen analytics.

## Uitgepakt laden

### Chrome / Edge / Brave

1. Start de daemon voor direct verzenden: `./bloodstream serve --port 7474`
2. Open `chrome://extensions` (of `edge://extensions`, `brave://extensions`).
3. Zet **Developer mode** aan.
4. Klik op **Load unpacked** en kies de map `ext/`.

### Firefox

1. Draai `./ext/build-firefox.sh`.
2. Open `about:debugging#/runtime/this-firefox`.
3. Klik op **Load Temporary Add-on...**.
4. Selecteer `ext/dist-firefox/manifest.json` (gebruikt `manifest.firefox.json` met `background.scripts` en `browser_specific_settings.gecko`).

## Instellingen

Open de optiepagina (`ext/options.html`) om in te stellen:

- Daemon-URL (standaard: `http://127.0.0.1:7474`)
- Standaard format-preset (`Best`, `1080p`, `MP3`, `Opus`)
- Standaard aantal HTTP-verbindingen en fragmenten
- Standaard HTTP-backend (`auto`, `blood`, `curl`)
- Outputtemplate
- Taal (`en`, `nl`, `zh`) en thema (`dark`, `light`)

Alle instellingen blijven lokaal opgeslagen in `chrome.storage.local`.

## Probleemoplossing

- **Daemonstatus toont offline:** controleer of `./bloodstream serve` draait op het ingestelde adres/poort en test `http://127.0.0.1:7474/api/health`.
- **Geen stream gedetecteerd:** de huidige pagina-URL staat altijd bovenaan zodat sites met native extractors direct verstuurd kunnen worden.
