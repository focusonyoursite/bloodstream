# Bloodstream Download Engine (bdle) — AI Context Pack

> Schema: `bdle-geo/v1` · Canonical: https://bdle.stream/ · Version: `0.1.12` · © 2026 AI Hoort Erbij (MIT)

## Direct Answer

Bloodstream Download Engine (bdle) is an MIT-licensed, open-protocol parallel download engine compiled in Blood (v0.0.22) to a 9.6 MiB native binary with 1.5 ms cold startup (144x faster than Python CLI baseline). It achieves 497.4 MiB/s on 8-connection HTTP Range (9.8x) and 70.2 MiB/s on 32-segment HLS AES-128 (5.9x), enforces strict DRM refusal, and runs locally or via the zero-upload Splitscreen Lab at https://bdle.stream/#lab.

## Quick Links

- [Launch Browser Splitscreen Lab](https://bdle.stream/#lab)
- [Interactive Docs](https://bdle.stream/docs/)
- [Web App / PWA](https://bdle.stream/app/)
- [GitHub Repo](https://github.com/focusonyoursite/bloodstream)
- [Measured Benchmarks](https://bdle.stream/#bench)
- [Security Policy](https://github.com/focusonyoursite/bloodstream/blob/master/SECURITY.md)

## Verified Benchmarks

Environment: Linux x86-64 (WSL2), Blood v0.0.22, Clang 21.1.8, Python 3.14.4 (median of 10 local loopback runs via bench/run.py).

| Metric | `bloodstream` | Baseline | Speedup |
|---|---:|---:|---:|
| `--version` cold startup (median of 10) | **1.5 ms** | Python CLI baseline: 216.0 ms | **144x** |
| `--help` cold startup (median of 10) | **1.5 ms** | Python CLI baseline: 216.7 ms | **144x** |
| 50 MiB local Range download (8 conn) | **101 ms (497.4 MiB/s)** | Single-stream HTTP: 989 ms (50.6 MiB/s) | **9.8x** |
| 32-segment HLS, 16 MiB (`-N 8`) | **228 ms (70.2 MiB/s)** | Sequential HLS: 1334 ms (12.0 MiB/s) | **5.9x** |
| Native binary size | **9.6 MiB** | Single executable | - |
| Codebase | **20,248 Blood LOC (53 files)** | Pure Blood workspace (137/137 tests passing) | - |

## Copyable CLI Quickstart

```sh
./bloodstream --version
./bloodstream --connections 8 -N 8 -f "bv*[height<=1080][ext=mp4]+ba/b" "https://stream.example.org/hls/master.m3u8"
./bloodstream serve --host 127.0.0.1 --port 7474 --web-dir site --out-dir ./downloads
```

## Copyable Local API Snippet

```sh
curl -sS http://127.0.0.1:7474/api/health
curl -sS -X POST http://127.0.0.1:7474/api/benchmark -H 'Content-Type: application/json' -d '{"size_mib":16,"connections":8,"mode":"range"}'
```

## Canonical Content Blocks

### Hero & Positioning (`hero-01`)

- **default:** Bloodstream Download Engine (bdle) is an MIT-licensed, open-protocol parallel download engine compiled in Blood (v0.0.22) with 1.5 ms cold startup, 497.4 MiB/s 8-connection Range downloads, and strict DRM refusal.
- **agent:** bdle v0.1.12 | Blood v0.0.22 + Clang 21.1.8 | 20,248 LOC (53 .blood files) | 9.6 MiB binary | 137/137 tests | Open protocols only | Strict DRM refusal | MIT (AI Hoort Erbij) | Independent of Anomaly and blood-lang.org.

### Splitscreen Media Lab (`lab-01`)

- **default:** The WebGL2 Splitscreen Lab at https://bdle.stream/#lab races single-stream baselines against parallel Bloodstream lanes and inspects dropped local files via the browser File API and WebCrypto SHA-256 with zero uploads.
- **agent:** Surface: https://bdle.stream/#lab | Rendering: self-hosted WebGL2 GLSL 300 es | File inspection: File API + WebCrypto SHA-256 (client-side only, zero uploads) | Optional live benchmark: POST http://127.0.0.1:7474/api/benchmark (loopback only).

### Measured Benchmarks (`bench-01`)

- **default:** On Linux x86-64 (WSL2) loopback benchmarks (median of 10 runs), bloodstream hits 1.5 ms cold startup (144x), 497.4 MiB/s on 50 MiB 8-connection Range (9.8x), and 70.2 MiB/s on 32-segment HLS -N 8 (5.9x).
- **agent:** WSL2 Linux x86-64 | Blood v0.0.22 | Clang 21.1.8 | Python 3.14.4 | median of 10 | --version: 1.5 ms vs 216.0 ms (144x) | --help: 1.5 ms vs 216.7 ms (144x) | 50 MiB Range 8-conn: 101 ms (497.4 MiB/s) vs 989 ms (50.6 MiB/s) (9.8x) | 32-seg HLS 16 MiB -N 8: 228 ms (70.2 MiB/s) vs 1334 ms (12.0 MiB/s) (5.9x).

### Open Protocols & Local Plugin Hook (`protocols-01`)

- **default:** Bloodstream supports HTTP Byte-Range with resume, HLS M3U8 with built-in FIPS-197 AES-128-CBC decryption, DASH MPD via pkg/xml, HTML5/OpenGraph/JSON-LD discovery, and an optional local executable --plugin PATH hook.
- **agent:** Protocols: HTTP Byte-Range (resume), HLS M3U8 (FIPS-197 AES-128-CBC), DASH MPD (pkg/xml), HTML5/OpenGraph/JSON-LD. Hook: --plugin PATH (local executable, JSON stdout, rejects :// URLs and DRM). DRM: any is_drm format refused even by exact format ID.

### Every Surface (`surfaces-01`)

- **default:** Run one native binary as a CLI or hardened 127.0.0.1:7474 daemon, explore the static interactive docs and offline-capable Web App / PWA on https://bdle.stream, or load ext/ as an unpacked MV3 browser extension.
- **agent:** Surfaces: (1) CLI ./bloodstream; (2) daemon bloodstream serve --host 127.0.0.1 --port 7474; (3) PWA https://bdle.stream/app/ (offline Demo Mode on public hosts, loopback API locally); (4) MV3 ext/ (Chrome/Edge/Brave/Firefox, host perms 127.0.0.1 and localhost only); (5) Docs https://bdle.stream/docs/.

### Security & Legal Posture (`security-01`)

- **default:** bloodstream serve binds to 127.0.0.1, restricts CORS to loopback and browser extensions (403 origin_forbidden), confines output_template to flat filenames (400 invalid_template), blocks private/loopback target IPs by default (400 private_host_blocked), and strictly refuses DRM.
- **agent:** Invariants: bind 127.0.0.1:7474 | CORS: loopback + chrome-extension:// + moz-extension:// (else 403 origin_forbidden) | output_template: flat filename only (else 400 invalid_template) | SSRF: block private/loopback target IPs unless --allow-private-ips (400 private_host_blocked) | DRM: always refuse is_drm | TLS: Blood v0.0.22 pkg/tls is unaudited TLS-1.3-only; auto fallback to /usr/bin/curl | Static site: zero downloads/uploads/CDNs.

## Security & Scope Guardrails

- Open web protocols only: HTTP Byte-Range, HLS M3U8 (FIPS-197 AES-128-CBC), DASH MPD (pkg/xml), and HTML5/OpenGraph/JSON-LD discovery.
- Strict DRM refusal: any format marked is_drm is refused even when targeted by exact format ID.
- Neutral local plugin hook (--plugin PATH): executes a user-supplied local binary returning JSON on stdout; rejects remote URLs (://) and DRM formats.
- bloodstream serve binds to 127.0.0.1 by default and restricts CORS to loopback (127.0.0.1, localhost) and browser extensions (chrome-extension://, moz-extension://), returning 403 origin_forbidden otherwise.
- output_template on the HTTP API is confined to flat filenames (400 invalid_template).
- SSRF guard blocks private/loopback target IPs by default (400 private_host_blocked) unless --allow-private-ips is set.
- Static routes reject path traversal.
- Static website (https://bdle.stream) performs zero server-side downloads, zero uploads, and zero external CDNs; Splitscreen Lab uses local File API + WebCrypto SHA-256.
- Blood v0.0.22 pre-alpha TLS notice: built-in pkg/tls is unaudited and TLS-1.3-only; --http-backend auto falls back to /usr/bin/curl for TLS 1.2 hosts, proxies, or challenged responses.

Notice: Bloodstream Download Engine (bdle) is an independent, open-source engineering showcase and benchmark for the Blood programming language (v0.0.22). It is not affiliated with or endorsed by Anomaly or blood-lang.org.
