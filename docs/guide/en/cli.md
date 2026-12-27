# CLI Reference

[Docs](../../README.md) · **English** | [Nederlands](../nl/cli.md) | [简体中文](../zh/cli.md)

Complete flag reference derived from `pkg/cli/args.blood`.

## Usage

```sh
bloodstream [OPTIONS] URL [URL...]
bloodstream serve [--host 127.0.0.1] [--port 7474] [--web-dir site] [--out-dir DIR]
```

Use `--` to stop option parsing when a URL begins with `-`. Short boolean flags may be bundled (`-qs`), and `--flag=value` is accepted for value-taking long options.

## Server

| Flag | Default | Description |
|---|---|---|
| `serve` | off | Start local HTTP API and static web app server |
| `--host ADDR` | `127.0.0.1` | Bind address for serve mode |
| `--port PORT` | `7474` | Port (`1`-`65535`) for serve mode |
| `--web-dir DIR` | `site` | Directory served for `/`, `/app/*`, `/docs/*`, `/assets/*` |
| `--out-dir DIR` | `.` | Default download output directory for API jobs |

## General

| Flag | Description |
|---|---|
| `-h`, `--help` | Show help message and exit |
| `--version` | Print version (<!-- @bdle:version -->`0.1.12`<!-- /@bdle:version -->) and exit |
| `-q`, `--quiet` | Suppress informational output |
| `-v`, `--verbose` | Enable verbose routing/debug logging on stderr |
| `--no-progress` | Disable carriage-returned ANSI progress bar |
| `--no-color` | Disable ANSI colors |

## Format Selection & Conversion

| Flag | Description |
|---|---|
| `-f`, `--format SPEC` | Format selector DSL expression (see [formats.md](formats.md)) |
| `-S`, `--format-sort KEYS` | Comma-separated sort keys (`res,fps,ext,size,br,vbr,abr,codec,proto,+field`) |
| `-F`, `--list-formats` | Print aligned format table |
| `-x`, `--extract-audio` | Extract audio track |
| `--audio-format FMT` | Target audio format (`best`, `mp3`, `m4a`, `opus`, `flac`, `wav`) |
| `--audio-quality QUAL` | Quality (`0` best to `10` worst, or bitrate) |
| `--merge-output-format FMT` | Container for merged video+audio (`mp4`, `mkv`, `webm`) |
| `--remux-video FMT` | Remux container without re-encoding |
| `--recode-video FMT` | Re-encode video into target container |

## Output & Filesystem

| Flag | Default | Description |
|---|---|---|
| `-o`, `--output TEMPLATE` | `%(title)s [%(id)s].%(ext)s` | Output filename template |
| `-P`, `--paths [TYPE:]PATH` | current dir | Base dir or typed path (`home:DIR`, `temp:DIR`) |
| `--force-overwrites` | off | Overwrite existing output files |
| `--no-overwrites` | off | Skip download when target file already exists |

## Simulation & Printing

| Flag | Description |
|---|---|
| `-s`, `--simulate` | Do not download or write media files |
| `--skip-download` | Skip downloading the media stream |
| `-j`, `--dump-json` | Print `model.MediaInfo` JSON |
| `-J`, `--dump-single-json` | Print a single JSON object for media or playlist |
| `-g`, `--get-url` | Print resolved media URL(s) |
| `-e`, `--get-title` | Print media title |
| `--get-id` | Print media ID |
| `--get-filename` | Print resolved output path |
| `--print TEMPLATE` | Print a field name or expanded template |

## Network & Performance

| Flag | Default | Description |
|---|---|---|
| `-N`, `--concurrent-fragments N` | `8` | Parallel HLS/DASH fragment workers |
| `--connections N`, `--http-connections N` | `4` | Parallel HTTP Range connections (active when size >= `2 MiB`) |
| `--http-chunk-size SIZE` | `0` (`512 KiB` min) | Minimum Range chunk size (e.g. `10M`, `512K`) |
| `-r`, `--limit-rate RATE` | unlimited | Speed cap (e.g. `2M`, `500K`) |
| `-c`, `--continue` | on | Resume partial `.part` and fragment files |
| `--no-continue` | off | Restart download without resuming |
| `-R`, `--retries N` | `5` | Retry count or `infinite` / `inf` |
| `--http-backend NAME` | `auto` | Transport backend: `auto`, `blood`, `curl` |
| `--plugin PATH` | none | Local executable plugin path (JSON stdout; rejects remote URLs and DRM) |
| `--allow-private-ips` | off | Allow loopback and RFC 1918 targets for local testing (blocked by default) |

## Auth, Headers & Proxy

| Flag | Description |
|---|---|
| `--cookies FILE` | Load Netscape `cookies.txt` (preserves `#HttpOnly_` entries) |
| `--cookies-from-browser B` | Load SQLite cookies from `firefox`, `librewolf`, `zen`, `chrome`, `chromium`, `brave`, `edge` |
| `--proxy URL` | HTTP/SOCKS proxy URL (routes via `curl`) |
| `--user-agent UA` | Custom `User-Agent` header |
| `--referer URL` | Custom `Referer` header |
| `--add-header NAME:VALUE` | Add or replace an HTTP request header |

## Playlists

| Flag | Description |
|---|---|
| `--no-playlist` | Download only the single media item when a playlist URL is given |
| `--yes-playlist` | Download the full playlist |
| `--playlist-items SPEC` | 1-based item selection (e.g. `1,3-5,7`, reverse ranges like `5-2`) |

## Subtitles & Metadata

| Flag | Description |
|---|---|
| `--write-subs` | Write subtitle files to disk |
| `--write-auto-subs` | Write auto-generated subtitles |
| `--sub-langs LANGS` | Comma-separated tags, globs (`*`, `?`), `prefix.*`, or `all` |
| `--sub-format FMT` | Preferred subtitle format (default: `vtt`) |
| `--embed-subs` | Embed subtitles into container (`mp4`, `mkv`, `webm`) |
| `--embed-thumbnail` | Embed thumbnail cover art (`mp4`, `m4a`, `m4v`, `mp3`, `mkv`, `flac`) |
| `--embed-metadata` | Embed metadata tags |
| `--embed-chapters` | Embed chapters |
| `--write-thumbnail` | Write best thumbnail image to disk |
| `--write-info-json` | Write `<stem>.info.json` metadata sidecar |
