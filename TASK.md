# TASK: Bloodstream Open-Protocol Blood Showcase & Compliance Hardening

## Goal
Ship Bloodstream as a clean, open-protocol pure-Blood (`v0.0.22`) showcase & performance benchmark with zero third-party site extractors, zero external font/CDN requests, hardened local HTTP server, GLSL WebGL2 Splitscreen Media Lab, and a clean single-commit orphan history on `master`.

## Completed
- [x] Open-protocol Blood core: Direct HTTP Byte-Range, HLS M3U8 (FIPS-197 AES-128-CBC), DASH MPD, Generic HTML5/OpenGraph/JSON-LD, local-only `--plugin PATH` hook, strict DRM refusal even by explicit format ID
- [x] Hardened local daemon (`pkg/server`): loopback-only CORS (`403 origin_forbidden`), flat `output_template` (`400 invalid_template`), default SSRF private-IP blocking (`--allow-private-ips` opt-in), and `POST /api/benchmark` + `/api/bench-payload/{size}`
- [x] Self-hosted `.woff2` fonts (`site/assets/fonts/`), distinct `#07080b` / `#e12642` / `#ff6b4a` palette, and root `NOTICE`
- [x] WebGL2 scenes (`site/webgl-scenes.js`) and 100% client-side Splitscreen Media Lab (`File API` + WebCrypto SHA-256 + optional loopback daemon benchmark)
- [x] Docs, EN/NL/ZH guides, `README*.md`, `SECURITY.md`, SVGs, and `og-card.png` synced to `9.6 MiB` binary / `14,403` Blood LOC / `53` `.blood` files
- [x] Blood `check`, `lint`, `test` (`91/91` passed), atomic rebuild, live E2E security & benchmark verification, Playwright desktop + mobile audit, and clean orphan push to `origin/master`
