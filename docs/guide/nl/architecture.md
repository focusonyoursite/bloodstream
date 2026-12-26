# Architectuur

[Docs](../../README.md) · [English](../en/architecture.md) | **Nederlands** | [简体中文](../zh/architecture.md)

Bloodstream is een modulaire Blood `v0.0.22`-workspace met capability-begrensde packages en zonder runtime garbage collector.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: light)" srcset="../../assets/architecture-light.svg">
    <img alt="Bloodstream architectuurstroom" src="../../assets/architecture-dark.svg" width="960">
  </picture>
</p>

## Workspace-modules

| Package | Rol | Belangrijkste exports & modules |
|---|---|---|
| `pkg/model` | Kerncontracten | `MediaInfo`, `Format`, `DownloadOptions`, `AppError`, `HttpTransport`, `ProgressSink`, URL/header-helpers |
| `pkg/net` | Hybride HTTP-laag | `BloodLayer`, `CurlLayer`, `HybridLayer`, `NetConfig`, `CookieJar`, SSRF-guard, `gzip`/`deflate`/`br`/`zstd`-decompressie |
| `pkg/download` | Download engine | `download_format`, `download_http` (`plan_ranges`), `download_hls` (AES-128-CBC), `download_dash`, `ProgressSink.Terminal` |
| `pkg/extract_core` | Open-protocol router & plugin | `route_url`, Direct HTTP/HLS/DASH-routing, Generic HTML5/OpenGraph/JSON-LD-extractor, lokale `--plugin PATH`-hook |
| `pkg/postproc` | Post-processing | `run_postprocessors`, `ffmpeg`/`ffprobe` mux/extract/remux/recode, ondertitels (WebVTT naar SRT), metadata/hoofdstukken/thumbnails |
| `pkg/cli` | CLI-interface | `parse_args`, `load_config_args`, `select_formats` (strikte DRM-weigering), `expand_template`, `format_table`, `format_json` |
| `pkg/server` | Geharde lokale daemon | `ServerConfig`, `serve`, loopback-CORS, vlakke `output_template`, SSRF-guard, `/api/benchmark`, statische fileserver, `JobStore` |
| `apps/bloodstream` | Executable | `main` fast path, `extract_url`, `process_url`, `build_net_config`, `run_all` |

## Capability-grants

`workspace.blood` begrenst ambient capabilities expliciet:

- `http` / `schedule`: `.Clock`
- `http` / `tls`: `.Fs`
- `http` / `tls.io`: `.Fs`, `.Net`

Effects worden via Blood `provide { ... }`-lagen geleverd (`net.HybridLayer`, `download.ProgressSink.TerminalWith`). Daardoor draaien unit tests direct op `std.sys.MemFs`, gestubde HTTP-transports en `std.tasks.Tasks.Deterministic`.

## Request- & extractieflow

1. **CLI / config (`pkg/cli`):** `--version` en `--help` slaan config en cookies over (`1.5 ms` cold startup). Anders worden configtokens vóór de CLI-argumenten samengevoegd tot `model.DownloadOptions`.
2. **Open-protocol router (`pkg/extract_core/router.blood`):** routeert directe media-URL's, HLS M3U8, DASH MPD en Generic HTML5/OpenGraph/JSON-LD-pagina's. Met `--plugin PATH` wordt een lokaal uitvoerbaar bestand gevalideerd (externe URL's geweigerd) en `MediaInfo` JSON uit stdout gelezen terwijl DRM-entries worden geweigerd.
3. **Hybride transport (`pkg/net/hybrid_transport.blood`):** stuurt requests via Blood `pkg/http` (HTTP/1.1 + HTTP/2 connection pooling, `gzip`/`deflate`/`br`/`zstd`, Netscape- en `bsqlite`-cookies) met een SSRF-guard die private/loopback-hosts blokkeert zonder `--allow-private-ips`. Valt automatisch terug op `/usr/bin/curl` bij:
   - `--http-backend curl` of `--proxy`
   - TLS handshake/TLS 1.2-fout (`TlsFallbackNeeded`)
4. **Parallelle downloaders (`pkg/download`):**
   - **HTTP Range (`http_dl.blood`):** proeft via `HEAD` (of `Range: bytes=0-0` GET). Bij Range-ondersteuning, grootte >= `2 MiB` en `--connections > 1` splitsen workers chunks (`.part-N`, min `512 KiB` of `--http-chunk-size`) via `std.tasks`, herproberen falende chunks, voegen samen en ruimen op.
   - **HLS (`hls.blood`):** zero-regex M3U8 master/media-parser voor `#EXT-X-MAP`, `#EXT-X-BYTERANGE`, `#EXT-X-MEDIA-SEQUENCE` en `#EXT-X-KEY:METHOD=AES-128`. Bevat een zelfstandige FIPS-197 AES-128-CBC block cipher + PKCS#7 unpadding (geverifieerd tegen NIST FIPS-197 Appendix B).
   - **DASH (`dash.blood`):** MPD-parser op `pkg/xml` met `SegmentTemplate`, `SegmentTimeline`, `SegmentList` en `SegmentBase` via parallelle fetches (`-N`).
5. **Post-processing (`pkg/postproc`):** muxed losse streams, extraheert audio, remuxed/recodeert, downloadt/converteert/embedt ondertitels, embedt metadata/hoofdstukken/thumbnails, schrijft `.info.json` en hernoemt de uitvoer zonder tijdelijke `.f<id>`-stems.

## Ecosysteem

- `site/`: statische homepage (`index.html`), interactief docs-portaal (`site/docs/`) en installeerbare GUI/PWA (`site/app/`) gehost op [https://bdle.stream](https://bdle.stream), met gedeelde tokens (`site/assets/tokens.css`, `site/assets/theme-lang.js`).
- `ext/`: Manifest V3 browserextensie gekoppeld aan `bloodstream serve`, met CLI-copy en Web App-fallback.
- `bench/` en `examples/`: benchmarkrunner, voorbeeldconfig en API-script.
