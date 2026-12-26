<p align="center">
  <picture>
    <source media="(prefers-color-scheme: light)" srcset="docs/assets/bloodstream-lockup-light.svg">
    <img alt="Bloodstream Download Engine" src="docs/assets/bloodstream-lockup-dark.svg" width="480">
  </picture>
</p>

<p align="center">
  <strong>Open-protocol parallel download engine (bdle) showcasing the Blood programming language (v0.0.22).</strong>
</p>

<p align="center">
  <strong>English</strong> | <a href="README.nl.md">Nederlands</a> | <a href="README.zh.md">简体中文</a>
</p>

<p align="center">
  <!-- @bdle:version -->`v0.1.4`<!-- /@bdle:version --> ·
  <a href="https://bdle.stream">bdle.stream</a> ·
  <a href="https://bdle.stream/docs/">Interactive Docs</a> ·
  <a href="https://bdle.stream/app/">Web App</a> ·
  <a href="docs/README.md">Guides</a> ·
  <a href="ext/README.md">Extension</a> ·
  <a href="bench/README.md">Benchmarks</a> ·
  <a href="SECURITY.md">Security</a> ·
  <a href="NOTICE">Notice</a>
</p>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: light)" srcset="docs/assets/hero-stream-light.svg">
    <img alt="Bloodstream Download Engine (bdle) parallel byte-range download engine compared to a single lane" src="docs/assets/hero-stream-dark.svg" width="960">
  </picture>
</p>

> [!IMPORTANT]
> **Language Showcase & Legal Notice:** Bloodstream Download Engine (`bdle`, [bdle.stream](https://bdle.stream)) is an independent, open-source engineering showcase built to test and benchmark the **Blood** programming language (`v0.0.22`). It is not affiliated with or endorsed by Anomaly or `blood-lang.org`. Bloodstream implements open web protocols only (HTTP Byte-Range, HLS M3U8, DASH MPD, HTML5/OpenGraph/JSON-LD) with strict DRM refusal and no third-party platform extractors. The static website never fetches, proxies, or stores external media. Users are solely responsible for local compliance with copyright law and terms of service. See [NOTICE](NOTICE).

> [!WARNING]
> **Blood `v0.0.22` is early pre-alpha.** Its built-in TLS 1.3 and crypto stack is unaudited. For TLS 1.2 hosts, proxies, or strict certificate handling, Bloodstream falls back to `/usr/bin/curl` automatically or explicitly via `--http-backend curl`.

## Highlights

- **Built to showcase Blood `v0.0.22`:** native compilation without a runtime VM, compile-time ownership safety, structured concurrency (`std.tasks`), and capability-scoped packages (`workspace.blood`).
- **144x faster startup:** `1.5 ms` native binary vs `216.0 ms` for the `Python CLI baseline`.
- **9.8x faster Range downloads:** `497.4 MiB/s` over 8 parallel connections vs `50.6 MiB/s` for `Single-stream HTTP`.
- **5.9x faster parallel HLS:** `70.2 MiB/s` across 32 segments (`-N 8`) vs `12.0 MiB/s` for `Sequential HLS`.
- **Compact pure Blood workspace:** `20,248` Blood LOC across `53` `.blood` files, compiling to a `9.6 MiB` native binary (`137/137` tests passing).
- **100% open protocols + local plugin hook:** Direct HTTP Byte-Range with resume, HLS M3U8 with self-contained FIPS-197 AES-128-CBC decryption, DASH MPD via `pkg/xml`, Generic HTML5/OpenGraph/JSON-LD discovery, and an optional local executable hook (`--plugin PATH`, JSON stdout; rejects remote URLs and DRM).
- **Strict DRM refusal:** formats marked `is_drm` are always refused, even when targeted by explicit format ID.
- **Hardened local daemon (`bloodstream serve`):** loopback-only CORS (`403 origin_forbidden`), flat `output_template` confinement (`400 invalid_template`), default private-IP SSRF guard (`400 private_host_blocked`, opt-in `--allow-private-ips`), and `POST /api/benchmark` for real loopback transfer measurements.
- **Self-hosted WebGL2 showcase & ecosystem:** zero third-party CDNs (self-hosted `.woff2` fonts), custom GLSL 300 es WebGL2 Splitscreen Media Lab analyzing local files purely in-browser via File API + WebCrypto SHA-256, interactive docs portal, installable GUI/PWA, and MV3 browser extension in English, Nederlands, and 简体中文.

## Benchmarks

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: light)" srcset="docs/assets/bench-compare-light.svg">
    <img alt="Benchmark comparison between Bloodstream and neutral baselines" src="docs/assets/bench-compare-dark.svg" width="960">
  </picture>
</p>

Measured locally on Linux x86-64 (WSL2), Blood `v0.0.22` + Clang `21.1.8`. Reproduce via `bench/run.py` or live in your browser against `POST http://127.0.0.1:7474/api/benchmark`.

| Metric | `bloodstream` | Baseline | Speedup |
|---|---:|---:|---:|
| `--version` cold startup (median of 10) | **1.5 ms** | `Python CLI baseline`: 216.0 ms | **144x** |
| `--help` cold startup (median of 10) | **1.5 ms** | `Python CLI baseline`: 216.7 ms | **144x** |
| 50 MiB local Range download (8 conn) | **101 ms (497.4 MiB/s)** | `Single-stream HTTP`: 989 ms (50.6 MiB/s) | **9.8x** |
| 32-segment HLS, 16 MiB (`-N 8`) | **228 ms (70.2 MiB/s)** | `Sequential HLS`: 1334 ms (12.0 MiB/s) | **5.9x** |
| Native binary size | **9.6 MiB** | Single executable | - |
| Codebase | **20,248 Blood LOC (53 files)** | Pure Blood workspace | - |

Full methodology and caveats: [docs/guide/en/benchmarks.md](docs/guide/en/benchmarks.md).

## Quick Start

### 1. Build CLI

Requires [Blood](https://github.com/anomalyco/blood) `0.0.22` (`~/.blood/bin/blood`), Clang 16+, and `lld`. Optional: `ffmpeg`/`ffprobe` and `curl`.

```sh
export PATH="$HOME/.blood/bin:$PATH"
blood check
blood lint
blood test
blood build bloodstream.main -o ./bloodstream
```

Run directly with `./run.sh [args...]` (Linux/WSL) or `start.bat [args...]` (Windows).

```sh
# Inspect an open HLS manifest or HTML5 media page
./bloodstream -F "https://stream.example.org/hls/master.m3u8"
./bloodstream -j "https://media.example.org/watch.html"

# Download best 1080p MP4 + audio and merge with ffmpeg
./bloodstream -f "bv*[height<=1080][ext=mp4]+ba/b" --merge-output-format mp4 "<url>"

# Parallel Range and fragment download with output template
./bloodstream --connections 8 -N 8 -o "%(title)s [%(id)s].%(ext)s" "<url>"

# Run a local metadata plugin executable (remote URLs rejected)
./bloodstream -j --plugin ./my-local-plugin "https://media.example.org/item"

# Extract MP3 audio with metadata and chapters
./bloodstream -x --audio-format mp3 --embed-metadata --embed-chapters "<url>"

# Force curl backend, proxy, or allow local loopback testing
./bloodstream --http-backend curl --proxy http://127.0.0.1:8080 "<url>"
./bloodstream --allow-private-ips "http://127.0.0.1:8000/sample.mp4"
```

### 2. Local Server & GUI/PWA

Start the hardened Blood HTTP server bound to `127.0.0.1:7474`:

```sh
./bloodstream serve --port 7474 --web-dir site --out-dir ./downloads
```

Open locally (or visit the static hosted showcase at [https://bdle.stream](https://bdle.stream)):
- Project Homepage & WebGL2 Splitscreen Lab: `http://127.0.0.1:7474/home`
- Web App / PWA: `http://127.0.0.1:7474/app/` (also runs standalone in offline Demo Mode)
- Interactive Docs: `http://127.0.0.1:7474/docs/`
- Health endpoint: `http://127.0.0.1:7474/api/health`
- Loopback benchmark endpoint: `POST http://127.0.0.1:7474/api/benchmark`

### 3. Browser Extension (MV3)

Load `ext/` as an unpacked extension in Chrome, Edge, Brave (`chrome://extensions` with Developer Mode), or Firefox (`about:debugging`). Detects `<video>`, `<audio>`, `<source>`, OpenGraph tags, and inline `.m3u8`/`.mpd` manifests on the active tab, sending jobs only to your local `http://127.0.0.1:7474` daemon. Details: [docs/guide/en/extension.md](docs/guide/en/extension.md).

## Architecture

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: light)" srcset="docs/assets/architecture-light.svg">
    <img alt="Bloodstream architecture flow from CLI, server, PWA, and extension through open-protocol routing, hybrid transport, parallel downloaders, and FFmpeg" src="docs/assets/architecture-dark.svg" width="960">
  </picture>
</p>

| Member | Purpose |
|---|---|
| `pkg/model` | Shared types, `AppError`, `HttpTransport` and `ProgressSink` services, URL/header helpers |
| `pkg/net` | `BloodLayer` (`pkg/http`), `CurlLayer`, `HybridLayer`, decompression, Netscape and `bsqlite` cookies, SSRF guard |
| `pkg/download` | Parallel byte-range HTTP, HLS (M3U8 + FIPS-197 AES-128-CBC), DASH (MPD via `pkg/xml`), ANSI progress |
| `pkg/extract_core` | Open-protocol router (Direct HTTP, HLS, DASH), Generic HTML5/OpenGraph/JSON-LD extractor, local `--plugin PATH` hook |
| `pkg/postproc` | `ffmpeg`/`ffprobe` merge, audio extraction, remux/recode, subtitles (WebVTT to SRT), metadata, chapters, thumbnails |
| `pkg/cli` | CLI flag parser, config loader, format selector DSL (`-f`, `-S`, strict DRM refusal), template engine (`-o`), `-F`/`-j`/`--print` |
| `pkg/server` | Hardened `bloodstream serve` HTTP API, loopback CORS, flat `output_template`, SSRF guard, `/api/benchmark`, static host |
| `apps/bloodstream` | Native CLI and server entrypoint (`bloodstream.main`) |

Other workspace directories: `site/` (WebGL2 homepage & Splitscreen Lab, interactive docs, GUI/PWA, self-hosted `.woff2` fonts), `ext/` (MV3 extension), `bench/` (benchmark runner), `examples/` (sample config and API client), and `docs/` (guides, [design-spec.md](docs/design-spec.md), [decisions.md](docs/decisions.md)).

## Documentation

Browse the full structured index at [docs/README.md](docs/README.md):

- [Getting Started](docs/guide/en/getting-started.md)
- [CLI Reference](docs/guide/en/cli.md)
- [Formats & Output Templates](docs/guide/en/formats.md)
- [Architecture](docs/guide/en/architecture.md)
- [Server API](docs/guide/en/server-api.md)
- [Browser Extension](docs/guide/en/extension.md)
- [Benchmarks](docs/guide/en/benchmarks.md)

## Security & License

`bloodstream serve` binds to `127.0.0.1` by default, restricts CORS to loopback and browser-extension origins, confines `output_template` to flat filenames, blocks private/loopback target IPs unless `--allow-private-ips` is set, and rejects path traversal on static routes. See [SECURITY.md](SECURITY.md), [LICENSE](LICENSE), and [NOTICE](NOTICE).

<p><img src="docs/assets/ai-hoort-erbij.svg" alt="AI Hoort Erbij" width="22" height="26" align="absmiddle"> &nbsp;© 2026 <strong>AI Hoort Erbij</strong> · MIT License · <a href="https://bdle.stream">bdle.stream</a></p>
