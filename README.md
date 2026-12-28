<p align="center">
  <picture>
    <source media="(prefers-color-scheme: light)" srcset="docs/assets/bloodstream-lockup-light.svg">
    <img alt="Bloodstream Download Engine" src="docs/assets/bloodstream-lockup-dark.svg" width="460">
  </picture>
</p>

<p align="center">
  <strong>9.8× faster parallel downloads · 1.5 ms cold start · 100% local, zero cloud · single 9.6 MiB native binary written in Blood (v0.0.22).</strong>
</p>

<p align="center">
  <a href="https://github.com/focusonyoursite/bloodstream/stargazers">
    <picture>
      <source media="(prefers-color-scheme: light)" srcset="https://bdle.stream/api/stars?format=svg&amp;variant=repo&amp;theme=light&amp;lang=en">
      <img alt="Star Bloodstream on GitHub" src="https://bdle.stream/api/stars?format=svg&amp;variant=repo&amp;theme=dark&amp;lang=en" height="34">
    </picture>
  </a>
</p>

<p align="center">
  <sub>Click <strong>★ Star</strong> at the top-right on GitHub to support the showcase.</sub>
</p>

<p align="center">
  <strong>English</strong> | <a href="README.nl.md">Nederlands</a> | <a href="README.zh.md">简体中文</a>
</p>

<p align="center">
  <code><!-- @bdle:version -->v0.1.15<!-- /@bdle:version --></code> ·
  <a href="https://bdle.stream">bdle.stream</a> ·
  <a href="https://bdle.stream/#lab">Speed Test</a> ·
  <a href="https://bdle.stream/docs/">Docs</a> ·
  <a href="https://bdle.stream/app/">Web App</a> ·
  <a href="ext/README.md">Extension</a> ·
  <a href="SECURITY.md">Security</a> ·
  <a href="NOTICE">Notice</a>
</p>

<p align="center">
  <picture>
    <source media="(prefers-reduced-motion: reduce) and (prefers-color-scheme: dark)" srcset="docs/assets/hero-stream-static-en-dark.webp">
    <source media="(prefers-reduced-motion: reduce)" srcset="docs/assets/hero-stream-static-en-light.webp">
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/hero-stream-en-dark.webp">
    <img alt="Bloodstream overgrown extraction diorama with floating step callouts, dead Aybo robot dog with subtle oil seep, and limp plush bear with subtle red blood pool on the grimy concrete floor: bloated webpage block crushed under a hydraulic press, pumped through 8 parallel arterial crimson tubes, and ejected cleanly out of the chute pipe as a standalone video card" src="docs/assets/hero-stream-en-light.webp" width="960">
  </picture>
</p>

<p align="center">
  <a href="https://bdle.stream/#hero-cinema">
    <img alt="See how Bloodstream works (56s). Available in EN/NL/ZH" src="docs/assets/presentation-poster-en.webp" width="960">
  </a>
</p>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/usp-weights-en-dark.svg">
    <img alt="Bloodstream three heavy benchmark proofs: stone, oak, and cast-iron weights sequentially crushing steaming branded meat slabs (SLOW, BLOAT, LEAKS) into 9.8x faster parallel Range (497.4 MiB/s), 1.5 ms cold startup (144x), and 100% local open-protocol operation with zero cloud proxies, powered by 1 binary (9.6 MiB) across 4 surfaces" src="docs/assets/usp-weights-en-light.svg" width="960">
  </picture>
</p>

## Supported Media

| Category | Examples | Support |
|---|---|---|
| **Open protocols** | HTTP/HTTPS Byte-Range (`MP4`, `WebM`, `MKV`, `MP3`, `Opus`, `FLAC`), HLS `.m3u8` (FIPS-197 AES-128-CBC), DASH `.mpd` (`pkg/xml`), HTML5 `<video>`/`<audio>`/WebVTT, OpenGraph/JSON-LD, RSS podcasts, PeerTube | Built-in |
| **Closed or authenticated sources** | Closed video & social platforms (e.g. YouTube, Vimeo, Twitch, TikTok, X), internal CMS, signed CDN APIs | Local [`--plugin PATH`](https://bdle.stream/docs/#plugins) |
| **DRM-protected streams** | Widevine, FairPlay, PlayReady (any format with `is_drm: true`) | Always refused |

Non-DRM sources outside open protocols can be connected locally with `--plugin PATH`: a user-supplied executable returning `model.MediaInfo` JSON on stdout (no shell, 15 s timeout, remote URLs rejected). See the [Local Plugin Guide](https://bdle.stream/docs/#plugins).

## Benchmarks

Measured locally on Linux x86-64 (WSL2), Blood `v0.0.22` + Clang `21.1.8` (median of 10 runs). Reproduce via `python3 bench/run.py` or live in your browser via `POST http://127.0.0.1:7474/api/benchmark`.

| Metric | `bloodstream` | Baseline | Speedup |
|---|---:|---:|---:|
| `--version` cold startup (median of 10) | **1.5 ms** | `Python CLI baseline`: 216.0 ms | **144x** |
| `--help` cold startup (median of 10) | **1.5 ms** | `Python CLI baseline`: 216.7 ms | **144x** |
| 50 MiB local Range download (8 conn) | **101 ms (497.4 MiB/s)** | `Single-stream HTTP`: 989 ms (50.6 MiB/s) | **9.8x** |
| 32-segment HLS, 16 MiB (`-N 8`) | **228 ms (70.2 MiB/s)** | `Sequential HLS`: 1334 ms (12.0 MiB/s) | **5.9x** |
| Native binary size | **9.6 MiB** | Single executable | - |
| Codebase | **20,248 Blood LOC (53 files)** | Pure Blood (`138/138` tests passing) | - |

Full methodology and caveats: [docs/guide/en/benchmarks.md](docs/guide/en/benchmarks.md).

## Quick Start

### 1. Build CLI

Requires [Blood](https://github.com/anomalyco/blood) `0.0.22` (`~/.blood/bin/blood`), Clang 16+, and `lld`. Optional: `ffmpeg`/`ffprobe` and `curl`.

```sh
export PATH="$HOME/.blood/bin:$PATH"
blood check && blood lint && blood test
blood build bloodstream.main -o ./bloodstream
```

Launch with `./run.sh [args...]` (Linux/WSL) or `start.bat [args...]` (Windows).

```sh
# Inspect an open HLS manifest or HTML5 media page
./bloodstream -F "https://stream.example.org/hls/master.m3u8"
./bloodstream -j "https://media.example.org/watch.html"

# Parallel Range and fragment download with output template
./bloodstream --connections 8 -N 8 -o "%(title)s [%(id)s].%(ext)s" "<url>"

# Best 1080p MP4 + audio merged via ffmpeg
./bloodstream -f "bv*[height<=1080][ext=mp4]+ba/b" --merge-output-format mp4 "<url>"

# Local executable metadata plugin (JSON stdout, remote URLs rejected)
./bloodstream -j --plugin ./my-resolver.py "https://media.example.org/item"

# Extract MP3 audio with metadata and chapters
./bloodstream -x --audio-format mp3 --embed-metadata --embed-chapters "<url>"
```

### 2. Local Daemon & GUI/PWA

```sh
./bloodstream serve --port 7474 --web-dir site --out-dir ./downloads
```

- WebGL2 Splitscreen Lab: `http://127.0.0.1:7474/` (public static showcase: [bdle.stream](https://bdle.stream))
- Web App / PWA: `http://127.0.0.1:7474/app/` (also runs standalone in offline Demo Mode)
- Interactive Docs: `http://127.0.0.1:7474/docs/`
- Health & Benchmark API: `GET /api/health` · `POST /api/benchmark`

### 3. Browser Extension (MV3)

Load `ext/` unpacked in Chrome, Edge, or Brave (`chrome://extensions` with Developer Mode), or run `./ext/build-firefox.sh` for Firefox (`about:debugging`). For silent daemon auto-start across free ports `7474–7489`, run once from the repository root:

```sh
./ext/install-native-host.sh <chrome-extension-id>
```

Full details: [ext/README.md](ext/README.md) · [docs/guide/en/extension.md](docs/guide/en/extension.md).

## Architecture

Pipeline diagram and layer details: [docs/guide/en/architecture.md](docs/guide/en/architecture.md).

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

## Documentation

Browse the structured index at [docs/README.md](docs/README.md): [Getting Started](docs/guide/en/getting-started.md) · [CLI](docs/guide/en/cli.md) · [Formats & Templates](docs/guide/en/formats.md) · [Architecture](docs/guide/en/architecture.md) · [Server API](docs/guide/en/server-api.md) · [Extension](docs/guide/en/extension.md) · [Benchmarks](docs/guide/en/benchmarks.md).

## Security & License

`bloodstream serve` binds to `127.0.0.1` by default, restricts CORS to loopback and browser-extension origins, confines `output_template` to flat filenames, blocks private/loopback target IPs unless `--allow-private-ips` is set, and rejects path traversal on static routes. See [SECURITY.md](SECURITY.md), [LICENSE](LICENSE), and [NOTICE](NOTICE).

<p><sub><strong>Language Showcase &amp; Legal Notice:</strong> Bloodstream Download Engine (<code>bdle</code>, <a href="https://bdle.stream">bdle.stream</a>) is an independent open-source engineering showcase built to test and benchmark the <strong>Blood</strong> programming language (<code>v0.0.22</code>). It is not affiliated with or endorsed by Anomaly or <code>blood-lang.org</code>. Bloodstream implements open web protocols only with strict DRM refusal and zero third-party platform extractors. The static website never fetches, proxies, or stores external media. Users are solely responsible for local compliance with copyright law and terms of service. See <a href="NOTICE">NOTICE</a>.</sub></p>

<p><sub><strong>Pre-alpha TLS Warning:</strong> Blood <code>v0.0.22</code> is early pre-alpha. Its built-in TLS 1.3 and crypto stack is unaudited. For TLS 1.2 hosts, proxies, or strict certificate handling, Bloodstream falls back to <code>/usr/bin/curl</code> automatically or explicitly via <code>--http-backend curl</code>.</sub></p>

<p align="center">
  <a href="https://github.com/focusonyoursite/bloodstream/stargazers">
    <picture>
      <source media="(prefers-color-scheme: light)" srcset="https://bdle.stream/api/stars?format=svg&amp;variant=repo&amp;theme=light&amp;lang=en">
      <img alt="Star Bloodstream on GitHub" src="https://bdle.stream/api/stars?format=svg&amp;variant=repo&amp;theme=dark&amp;lang=en" height="34">
    </picture>
  </a>
</p>

<p align="center"><img src="docs/assets/ai-hoort-erbij.svg" alt="AI Hoort Erbij" width="22" height="26" align="absmiddle"> &nbsp;© 2026 <strong>AI Hoort Erbij</strong> · MIT License · <a href="https://bdle.stream">bdle.stream</a></p>
