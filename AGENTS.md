# AGENTS.md — Bloodstream Download Engine (`bdle`)

Instructions for coding agents working in `focusonyoursite/bloodstream`.

## Project Identity

- **Name:** Bloodstream Download Engine (`bdle`), version <!-- @bdle:version -->`0.1.2`<!-- /@bdle:version -->
- **Canonical Site:** `https://bdle.stream` (static showcase deployed from `site/`)
- **Toolchain:** Blood `v0.0.22` (early pre-alpha), Clang `21.1.8` (`16+` supported), `lld`
- **Scale:** `20,248` Blood LOC across `53` `.blood` files, compiling to a `9.6 MiB` native binary (`137/137` tests passing)
- **License:** MIT (`LICENSE`), © 2026 AI Hoort Erbij
- **Independence:** Independent open-source showcase for the Blood programming language; not affiliated with or endorsed by Anomaly or `blood-lang.org`.

## Repository Map

| Path | Responsibility |
|---|---|
| `apps/bloodstream` | Native CLI and server entrypoint (`bloodstream.main`) |
| `pkg/model` | Shared types, `AppError`, `HttpTransport` and `ProgressSink` services, URL/header helpers |
| `pkg/net` | `BloodLayer` (`pkg/http`), `CurlLayer`, `HybridLayer`, decompression, Netscape & `bsqlite` cookies, SSRF guard |
| `pkg/download` | Parallel byte-range HTTP, HLS (M3U8 + FIPS-197 AES-128-CBC), DASH (MPD via `pkg/xml`), ANSI progress |
| `pkg/extract_core` | Open-protocol router (Direct HTTP, HLS, DASH), Generic HTML5/OpenGraph/JSON-LD extractor, local `--plugin PATH` hook |
| `pkg/postproc` | `ffmpeg`/`ffprobe` merge, audio extraction, remux/recode, subtitles (WebVTT to SRT), metadata, chapters, thumbnails |
| `pkg/cli` | CLI flag parser, config loader, format selector DSL (`-f`, `-S`, strict DRM refusal), template engine (`-o`), `-F`/`-j`/`--print` |
| `pkg/server` | Hardened `bloodstream serve` HTTP API, loopback CORS, flat `output_template`, SSRF guard, `/api/benchmark`, static host |
| `site/` | Zero-dependency static website (`https://bdle.stream`): WebGL2 Splitscreen Lab, interactive docs, PWA, self-hosted `.woff2` fonts, Vercel serverless functions (`site/api/*.js`) |
| `ext/` | Manifest V3 browser extension (Chrome, Edge, Brave, Firefox; loopback host access only) |
| `bench/` | Reproducible benchmark harness (`python3 bench/run.py`) |
| `examples/` | Sample config, URLs, and API client script |
| `docs/` | Localized guides, `docs/design-spec.md`, `docs/decisions.md`, and README SVG assets |

## Build, Lint, Test & Verify

```sh
export PATH="$HOME/.blood/bin:$PATH"
blood check && blood lint && blood test && blood build bloodstream.main -o ./bloodstream
```

Additional checks:
- Local launchers: `./run.sh [args...]` (Linux/WSL) and `start.bat [args...]` (Windows via WSL).
- Benchmarks: `python3 bench/run.py` (reproduces Linux x86-64 loopback timings).
- Version sync & parity check (single source of truth: `VERSIEBEHEER.md`, registry: `scripts/version-targets.json`):
  ```sh
  node scripts/sync-version.mjs --check
  ```
- GEO / AI-context freshness (required after editing `site/data/content-blocks.json`):
  ```sh
  node site/scripts/sync-geo.mjs --check
  ```

## Security & Protocol Invariants (Do Not Weaken)

1. **Open protocols only:** HTTP Byte-Range, HLS M3U8 (FIPS-197 AES-128-CBC), DASH MPD (`pkg/xml`), HTML5/OpenGraph/JSON-LD discovery. Do not add third-party platform extractors.
2. **Strict DRM refusal:** Any format marked `is_drm` must always be refused, even when targeted by exact format ID.
3. **Local plugin hook:** `--plugin PATH` executes a user-supplied local binary emitting JSON on stdout; it must reject remote URLs (`://`) and DRM formats.
4. **Loopback daemon defaults (`bloodstream serve`):**
   - Bind to `127.0.0.1:7474` by default.
   - Restrict CORS to loopback (`127.0.0.1`, `localhost`) and browser extensions (`chrome-extension://`, `moz-extension://`); return `403 origin_forbidden` otherwise.
   - Confine `output_template` to flat filenames (`400 invalid_template`).
   - Block private/loopback target IPs by default (`400 private_host_blocked`) unless `--allow-private-ips` is explicitly passed.
   - Reject path traversal on static routes.
5. **Pre-alpha TLS caveat:** Blood `v0.0.22` built-in `pkg/tls` is unaudited and TLS-1.3-only. Preserve automatic fallback to `/usr/bin/curl` in `--http-backend auto` mode (and explicit `--http-backend curl`).
6. **Static site privacy:** `site/` must perform zero server-side media downloads/uploads and load zero third-party CDNs (fonts and scripts stay self-hosted). Splitscreen Lab inspects dropped files strictly in-browser via File API + WebCrypto SHA-256.

## GEO & Vercel Rules (`site/`)

- `site/data/content-blocks.json` is the single source of truth for `site/llms.txt`, `site/llms-full.txt`, `site/ai-context.md`, `site/ai-faq.json`, and `site/AGENTS.md`. Regenerate with `node site/scripts/sync-geo.mjs` and verify with `node site/scripts/sync-geo.mjs --check`.
- Zero npm dependencies in `site/`.
- `site/api/*.js` (`stars.js`, `agent.js`) **must use CommonJS** (`"use strict"; require(...); module.exports = ...`), because Vercel's Root Directory is `site/` with no `"type": "module"` `package.json`.
- Preserve existing redirects and strict CSP headers in `site/vercel.json`. Never add User-Agent cloaking 301/302 redirects.

## Public Repository Hygiene

- Ground every benchmark and capability claim in `README.md` or measured output; never fabricate claims or use truncated URLs.
- Keep secrets, personal drafts, scratch files, and machine-specific absolute paths out of all public files and commits.
- Write code, comments, PRs, and Conventional Commits (`feat:`, `fix:`, `docs:`, `chore:`) in English.
