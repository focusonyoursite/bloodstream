# Architecture Decision Log

| Date | Decision | Rationale |
|---|---|---|
| 2026-12-25 | Build `bloodstream` in Blood `v0.0.22` | Native binary startup (`1.5 ms`), compile-time ownership safety without GC, structured concurrency (`std.tasks`), and first-party `http`/`brotli`/`bsqlite`/`xml`/`regex` packages. |
| 2026-12-25 | Hybrid `HttpTransport` (`pkg/http` fast path + `/usr/bin/curl` backend) | Pure Blood `pkg/http` handles pooled HTTP/1.1 + HTTP/2 streaming and native decompression; optional/automatic `curl` handles TLS 1.2, proxies, and bot-challenged endpoints. |
| 2026-12-25 | Modular Blood workspace (`pkg/*`, `apps/bloodstream`) | Separates shared contracts, networking, downloaders, extractors, post-processing, CLI, and HTTP server with strict per-package capability grants. |
| 2026-12-25 | Self-contained FIPS-197 AES-128-CBC in `pkg/download/hls.blood` | Blood `v0.0.22` `std.crypto.aes` exposes length constants and `AesGcmKey` without raw block/CBC decryption; verified against NIST FIPS-197 Appendix B and OpenSSL. |
| 2026-12-25 | Anchor `/bloodstream` in `.gitignore` | Ignores the compiled root binary while keeping `apps/bloodstream/` tracked. |
| 2026-12-25 | Post-processor final rename in `apps/bloodstream/pipeline.blood` | Keeps temp stems (`<name>.f<id>.<ext>`) out of final output filenames after `-x`, remux, recode, and merge. |
| 2026-12-25 | Pure Blood `master` branch | Removes vendored Python code and legacy references from `master`. |
| 2026-12-25 | Local `bloodstream serve` HTTP API (`pkg/server`) | Enables the GUI/PWA (`site/app/`) and Manifest V3 browser extension (`ext/`) to drive live native downloads without Electron/Tauri bloat, with offline demo and CLI-copy fallback. |
| 2026-12-25 | Ink Dark + Letterpress Light design spec (`docs/design-spec.md`) | Unifies brand, website, docs portal, GUI/PWA, extension, and GitHub README SVGs under one zero-bloat system with EN/NL/ZH support. |
| 2026-12-25 | Neutral benchmark labels | Compares `bloodstream` against `Python CLI baseline`, `Single-stream HTTP`, and `Sequential HLS` with reproducible scripts in `bench/`. |
| 2026-12-25 | Open-protocol core + local `--plugin PATH` hook | Removed third-party platform extractors, header/TLS spoofing, and segment-skipping integrations; kept open web protocols (HTTP Range, HLS, DASH, HTML5/OG/JSON-LD), strict DRM refusal (even by format ID), and a local-only executable hook rejecting remote URLs and DRM. |
| 2026-12-25 | Hardened local server & `/api/benchmark` | Restricted CORS to loopback/extension origins (`403 origin_forbidden`), confined `output_template` to flat filenames (`400 invalid_template`), added default SSRF private-IP blocking (`--allow-private-ips` opt-in), and added an isolated loopback benchmark endpoint. |
| 2026-12-25 | Self-hosted fonts, distinct palette & `NOTICE` | Self-hosted `.woff2` fonts (zero CDN requests), shifted palette to `#07080b` / `#e12642` / `#ff6b4a` and `#f4f5f7`, and added `NOTICE` with Anomaly MIT and SIL OFL 1.1 notices. |
| 2026-12-25 | Clean orphan git history on `master` | Replaced legacy commit history with a single clean orphan commit representing the pure Blood open-protocol repository. |
| 2026-12-25 | Explicit tagged-enum & discriminated FSMs | Replaced 34 of 54 verified implicit state machines (Waves 1 & 2: all Blood High findings + 100% of Web/Docs/WebGL/PWA/Extension findings) with explicit Blood tagged `enum`s and JS discriminated state machines, eliminating crashes, races, corruptions, and theme-toggle UI clobbering (`TASK.md` tracks the remaining 20 Medium/Low Blood items). |
