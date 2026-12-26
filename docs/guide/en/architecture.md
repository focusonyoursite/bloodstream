# Architecture

[Docs](../../README.md) · **English** | [Nederlands](../nl/architecture.md) | [简体中文](../zh/architecture.md)

Bloodstream is a modular Blood `v0.0.22` workspace with capability-scoped packages and zero runtime garbage collector.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: light)" srcset="../../assets/architecture-light.svg">
    <img alt="Bloodstream architecture flow" src="../../assets/architecture-dark.svg" width="960">
  </picture>
</p>

## Workspace Members

| Package | Role | Key Exports & Modules |
|---|---|---|
| `pkg/model` | Core contracts | `MediaInfo`, `Format`, `DownloadOptions`, `AppError`, `HttpTransport`, `ProgressSink`, URL/header utilities |
| `pkg/net` | Hybrid HTTP layer | `BloodLayer`, `CurlLayer`, `HybridLayer`, `NetConfig`, `CookieJar`, SSRF guard, `gzip`/`deflate`/`br`/`zstd` decompression |
| `pkg/download` | Download engine | `download_format`, `download_http` (`plan_ranges`), `download_hls` (AES-128-CBC), `download_dash`, `ProgressSink.Terminal` |
| `pkg/extract_core` | Open-protocol router & plugin | `route_url`, Direct HTTP/HLS/DASH routing, Generic HTML5/OpenGraph/JSON-LD extractor, local `--plugin PATH` hook |
| `pkg/postproc` | Post-processing | `run_postprocessors`, `ffmpeg`/`ffprobe` mux/extract/remux/recode, subtitles (WebVTT to SRT), metadata/chapters/thumbnails |
| `pkg/cli` | CLI surface | `parse_args`, `load_config_args`, `select_formats` (strict DRM refusal), `expand_template`, `format_table`, `format_json` |
| `pkg/server` | Hardened local daemon | `ServerConfig`, `serve`, loopback CORS, flat `output_template`, SSRF guard, `/api/benchmark`, static file server, `JobStore` |
| `apps/bloodstream` | Executable | `main` fast path, `extract_url`, `process_url`, `build_net_config`, `run_all` |

## Capability Grants

`workspace.blood` explicitly scopes ambient capabilities:

- `http` / `schedule`: `.Clock`
- `http` / `tls`: `.Fs`
- `http` / `tls.io`: `.Fs`, `.Net`

Effects are passed via Blood `provide { ... }` layers (`net.HybridLayer`, `download.ProgressSink.TerminalWith`), making unit tests run cleanly against `std.sys.MemFs`, stubbed HTTP transports, and `std.tasks.Tasks.Deterministic`.

## Request & Extraction Flow

1. **CLI / Config (`pkg/cli`):** `--version` and `--help` bypass config and cookie loading (`1.5 ms` cold startup). Otherwise config tokens prepend CLI args into `model.DownloadOptions`.
2. **Open-Protocol Router (`pkg/extract_core/router.blood`):** routes direct media URLs, HLS M3U8, DASH MPD, and Generic HTML5/OpenGraph/JSON-LD pages. When `--plugin PATH` is set, validates a local executable path (rejecting remote URLs) and parses `MediaInfo` JSON from stdout while refusing DRM entries.
3. **Hybrid Transport (`pkg/net/hybrid_transport.blood`):** sends requests through Blood `pkg/http` (HTTP/1.1 + HTTP/2 connection pooling, `gzip`/`deflate`/`br`/`zstd` decoding, Netscape and `bsqlite` cookie matching) with an SSRF guard that blocks private/loopback hosts unless `--allow-private-ips` is set. Automatically falls back to `/usr/bin/curl` when:
   - `--http-backend curl` or `--proxy` is set
   - `BloodTransport` reports TLS handshake/TLS 1.2 failure (`TlsFallbackNeeded`)
4. **Parallel Downloaders (`pkg/download`):**
   - **HTTP Range (`http_dl.blood`):** probes via `HEAD` (or `Range: bytes=0-0` GET). When Range is supported and total size >= `2 MiB` with `--connections > 1`, splits into `.part-N` chunks (minimum `512 KiB` or `--http-chunk-size`) executed concurrently via `std.tasks`, retries failed chunks, concatenates, and removes temp files.
   - **HLS (`hls.blood`):** zero-regex M3U8 master/media parser supporting `#EXT-X-MAP`, `#EXT-X-BYTERANGE`, `#EXT-X-MEDIA-SEQUENCE`, and `#EXT-X-KEY:METHOD=AES-128`. Uses a self-contained FIPS-197 AES-128-CBC block cipher + PKCS#7 unpadding verified against NIST FIPS-197 Appendix B.
   - **DASH (`dash.blood`):** MPD parser built on `pkg/xml` handling `SegmentTemplate`, `SegmentTimeline`, `SegmentList`, and `SegmentBase` with parallel segment fetches (`-N`).
5. **Post-Processing (`pkg/postproc`):** merges separate streams, extracts audio, remuxes/recodes, downloads/converts/embeds subtitles, embeds metadata/chapters/thumbnails, writes `.info.json`, and renames final outputs cleanly without leaving temp `.f<id>` stems.

## Ecosystem Surfaces

- `site/`: static homepage (`index.html`), interactive docs portal (`site/docs/`), and installable GUI/PWA (`site/app/`) hosted at [https://bdle.stream](https://bdle.stream), sharing frozen design tokens (`site/assets/tokens.css`, `site/assets/theme-lang.js`).
- `ext/`: Manifest V3 browser extension communicating with `bloodstream serve` and falling back to CLI copy or Web App launch.
- `bench/` and `examples/`: benchmark runner and sample config/API client.
