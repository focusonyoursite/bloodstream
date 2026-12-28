# CLI-referentie

[Docs](../../README.md) · [English](../en/cli.md) | **Nederlands** | [简体中文](../zh/cli.md)

Volledig overzicht van de vlaggen uit `pkg/cli/args.blood`.

## Gebruik

```sh
bloodstream [OPTIONS] URL [URL...]
bloodstream serve [--host 127.0.0.1] [--port 7474] [--web-dir site] [--out-dir DIR]
```

Gebruik `--` om optieparsing te stoppen wanneer een URL met `-` begint. Korte booleaanse vlaggen mogen gecombineerd worden (`-qs`) en `--flag=value` werkt voor lange opties met waarde.

## Server

| Vlag | Standaard | Beschrijving |
|---|---|---|
| `serve` | uit | Start lokale HTTP API en statische web app server |
| `--host ADDR` | `127.0.0.1` | Bind-adres voor serve-modus |
| `--port PORT` | `7474` | Poort (`1`-`65535`) voor serve-modus |
| `--web-dir DIR` | `site` | Map voor `/`, `/app/*`, `/docs/*`, `/assets/*` |
| `--out-dir DIR` | `.` | Standaard uitvoermap voor API-taken |

## Algemeen

| Vlag | Beschrijving |
|---|---|
| `-h`, `--help` | Toon helptekst en sluit af |
| `--version` | Print versie (<!-- @bdle:version -->`0.1.17`<!-- /@bdle:version -->) en sluit af |
| `-q`, `--quiet` | Onderdruk informatieve uitvoer |
| `-v`, `--verbose` | Zet uitgebreide routing- en debuglogging op stderr aan |
| `--no-progress` | Schakel ANSI-voortgangsbalk uit |
| `--no-color` | Schakel ANSI-kleuren uit |

## Formatselectie & conversie

| Vlag | Beschrijving |
|---|---|
| `-f`, `--format SPEC` | Format selector DSL-expressie (zie [formats.md](formats.md)) |
| `-S`, `--format-sort KEYS` | Kommagescheiden sorteervelden (`res,fps,ext,size,br,vbr,abr,codec,proto,+field`) |
| `-F`, `--list-formats` | Print uitgelijnde formattabel |
| `-x`, `--extract-audio` | Extraheer audiospoor |
| `--audio-format FMT` | Doel-audioformaat (`best`, `mp3`, `m4a`, `opus`, `flac`, `wav`) |
| `--audio-quality QUAL` | Kwaliteit (`0` beste tot `10` laagste, of bitrate) |
| `--merge-output-format FMT` | Container voor gemergede video+audio (`mp4`, `mkv`, `webm`) |
| `--remux-video FMT` | Remux container zonder hercoderen |
| `--recode-video FMT` | Hercomprimeer video naar doelcontainer |

## Uitvoer & bestandssysteem

| Vlag | Standaard | Beschrijving |
|---|---|---|
| `-o`, `--output TEMPLATE` | `%(title)s [%(id)s].%(ext)s` | Outputtemplate voor bestandsnaam |
| `-P`, `--paths [TYPE:]PATH` | huidige map | Basismap of getypeerd pad (`home:DIR`, `temp:DIR`) |
| `--force-overwrites` | uit | Overschrijf bestaande bestanden |
| `--no-overwrites` | uit | Sla download over als doelbestand al bestaat |

## Simulatie & printen

| Vlag | Beschrijving |
|---|---|
| `-s`, `--simulate` | Download of schrijf geen mediabestanden |
| `--skip-download` | Sla het downloaden van de mediastream over |
| `-j`, `--dump-json` | Print `model.MediaInfo` JSON |
| `-J`, `--dump-single-json` | Print één JSON-object voor media of playlist |
| `-g`, `--get-url` | Print directe media-URL('s) |
| `-e`, `--get-title` | Print mediatitel |
| `--get-id` | Print media-ID |
| `--get-filename` | Print opgeloste uitvoerbestandsnaam |
| `--print TEMPLATE` | Print een veldnaam of uitgewerkt template |

## Netwerk & performance

| Vlag | Standaard | Beschrijving |
|---|---|---|
| `-N`, `--concurrent-fragments N` | `8` | Parallelle HLS/DASH-fragmentworkers |
| `--connections N`, `--http-connections N` | `4` | Parallelle HTTP Range-verbindingen (actief vanaf `2 MiB`) |
| `--http-chunk-size SIZE` | `0` (`512 KiB` min) | Minimale Range-chunkgrootte (bijv. `10M`, `512K`) |
| `-r`, `--limit-rate RATE` | onbeperkt | Snelheidslimiet (bijv. `2M`, `500K`) |
| `-c`, `--continue` | aan | Hervat gedeeltelijke `.part`- en fragmentbestanden |
| `--no-continue` | uit | Herstart download zonder hervatten |
| `-R`, `--retries N` | `5` | Aantal retries of `infinite` / `inf` |
| `--http-backend NAME` | `auto` | Transportbackend: `auto`, `blood`, `curl` |
| `--plugin PATH` | geen | Lokaal uitvoerbaar pluginbestand (JSON op stdout; weigert externe URL's en DRM) |
| `--allow-private-ips` | uit | Sta loopback- en RFC 1918-doelen toe voor lokale tests (standaard geblokkeerd) |

## Auth, headers & proxy

| Vlag | Beschrijving |
|---|---|
| `--cookies FILE` | Laad Netscape `cookies.txt` (behoudt `#HttpOnly_`) |
| `--cookies-from-browser B` | Laad SQLite-cookies uit `firefox`, `librewolf`, `zen`, `chrome`, `chromium`, `brave`, `edge` |
| `--proxy URL` | HTTP/SOCKS proxy-URL (via `curl`) |
| `--user-agent UA` | Aangepaste `User-Agent`-header |
| `--referer URL` | Aangepaste `Referer`-header |
| `--add-header NAME:VALUE` | Voeg HTTP-requestheader toe of vervang deze |

## Playlists

| Vlag | Beschrijving |
|---|---|
| `--no-playlist` | Download alleen de enkele video bij een playlist-URL |
| `--yes-playlist` | Download de volledige playlist |
| `--playlist-items SPEC` | 1-gebaseerde selectie (bijv. `1,3-5,7`, ook omgekeerd zoals `5-2`) |

## Ondertitels & metadata

| Vlag | Beschrijving |
|---|---|
| `--write-subs` | Schrijf ondertitelbestanden naar schijf |
| `--write-auto-subs` | Schrijf automatisch gegenereerde ondertitels |
| `--sub-langs LANGS` | Kommagescheiden tags, globs (`*`, `?`), `prefix.*` of `all` |
| `--sub-format FMT` | Voorkeursformaat voor ondertitels (standaard: `vtt`) |
| `--embed-subs` | Embed ondertitels in container (`mp4`, `mkv`, `webm`) |
| `--embed-thumbnail` | Embed thumbnail als cover art (`mp4`, `m4a`, `m4v`, `mp3`, `mkv`, `flac`) |
| `--embed-metadata` | Embed metadatatags |
| `--embed-chapters` | Embed hoofdstukken |
| `--write-thumbnail` | Sla beste thumbnail op naar schijf |
| `--write-info-json` | Schrijf `<stem>.info.json` metadata-sidecar |
