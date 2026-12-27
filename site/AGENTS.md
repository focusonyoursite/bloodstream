# AGENTS.md — bdle.stream Static Showcase

Generated deterministically from `site/data/content-blocks.json` via `node site/scripts/sync-geo.mjs`.

## Verified Facts

- Project: **Bloodstream Download Engine (bdle)** v`0.1.12` — © 2026 AI Hoort Erbij, MIT License
- Toolchain: Blood `v0.0.22`, Clang `21.1.8` (20,248 Blood LOC, 53 `.blood` files, 9.6 MiB native binary, 137/137 tests passing)
- Independence: Bloodstream Download Engine (bdle) is an independent, open-source engineering showcase and benchmark for the Blood programming language (v0.0.22). It is not affiliated with or endorsed by Anomaly or blood-lang.org.
- Static privacy: Zero server-side downloads, zero uploads, zero external CDNs. Splitscreen Lab analyzes local files via File API + WebCrypto SHA-256.

## Machine-Readable Endpoints

- `/llms.txt` — concise summary (`text/plain; charset=utf-8`)
- `/llms-full.txt` — full technical reference (`text/plain; charset=utf-8`)
- `/ai-context.md` — structured AI context pack (`text/markdown; charset=utf-8`, `noindex, nofollow`)
- `/ai-faq.json` — structured JSON FAQ (`application/json; charset=utf-8`, `noindex, nofollow`)
- `/AGENTS.md` — this file (`text/markdown; charset=utf-8`, `noindex, nofollow`)
- `/for-agents/` or `/api/agent` — content-negotiated gateway (`?profile=chat|coding|faq`, `?format=markdown|json`)
- Content negotiation on `/` and `/docs/`: send `Accept: text/markdown` (or `Accept: application/json` on `/`).

## Measured Benchmarks

| Metric | `bloodstream` | Baseline | Speedup |
|---|---:|---:|---:|
| `--version` cold startup (median of 10) | **1.5 ms** | Python CLI baseline: 216.0 ms | **144x** |
| `--help` cold startup (median of 10) | **1.5 ms** | Python CLI baseline: 216.7 ms | **144x** |
| 50 MiB local Range download (8 conn) | **101 ms (497.4 MiB/s)** | Single-stream HTTP: 989 ms (50.6 MiB/s) | **9.8x** |
| 32-segment HLS, 16 MiB (`-N 8`) | **228 ms (70.2 MiB/s)** | Sequential HLS: 1334 ms (12.0 MiB/s) | **5.9x** |
| Native binary size | **9.6 MiB** | Single executable | - |
| Codebase | **20,248 Blood LOC (53 files)** | Pure Blood workspace (137/137 tests passing) | - |

## Editing Rules

- Edit `site/data/content-blocks.json`, never hand-edit generated GEO files (`llms.txt`, `llms-full.txt`, `ai-context.md`, `ai-faq.json`, `site/AGENTS.md`).
- Regenerate with `node site/scripts/sync-geo.mjs` and verify with `node site/scripts/sync-geo.mjs --check`.
- Keep `site/` zero-dependency (no npm packages) and keep `site/api/*.js` in CommonJS (Vercel Root Directory is `site/` with no `"type": "module"` `package.json`).
- Never claim unsupported platform extractors or DRM circumvention, and never add external CDN dependencies.
