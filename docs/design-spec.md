# Bloodstream Download Engine (`bdle`) Design Specification

Visual identity, typography, motion, themes, localization, asset paths, and local API contract for **Bloodstream Download Engine (`bdle`, [https://bdle.stream](https://bdle.stream))** across website, docs portal, GUI/PWA, browser extension, and repository visuals.

## 1. Visual Direction

Editorial ink-press aesthetic with high-contrast obsidian ground, crimson-ember accent, pure single-line geometric `B -> S -> B-start` emblem (`polish-tangent`), vector `Outfit 700` + `Barlow 700` `BLOODSTREAM DOWNLOAD ENGINE` lockup, monospace technical body, and wide asymmetric 2-column bands. Direct, concise copy with zero decorative clutter. Independent visual identity (not affiliated with Anomaly / `blood-lang.org`, zero organic motifs, zero gradients/glow/3D/filters on brand marks).

## 2. Color Tokens

### Dark Theme (Default: `data-theme="dark"`)

| Token | Value | Purpose |
|---|---|---|
| `--bg` | `#07080b` | Page canvas |
| `--bg-elevated` | `#0e1015` | Raised panels, windows, code stages |
| `--bg-subtle` | `#151820` | Active rows, inputs, hover tint |
| `--border` | `#222630` | Hairline rules and table dividers |
| `--border-strong` | `#373d4c` | Active borders and focus rings |
| `--fg` | `#f3f5f8` | Primary ink text |
| `--fg-muted` | `#9ea5b3` | Secondary prose and labels (WCAG AA on `#07080b`) |
| `--fg-dim` | `#868fa0` | Comments and tertiary markers (WCAG AA >= 5.4:1) |
| `--accent` | `#f04862` | Bloodstream crimson primary accent (WCAG AA >= 4.9:1) |
| `--accent-2` | `#ff6b4a` | Ember secondary accent |
| `--accent-hover` | `#ff617a` | Hover and active crimson |
| `--accent-soft` | `rgba(240, 72, 98, 0.14)` | Selected row / highlight wash |
| `--accent-ink` | `#07080b` | Text on solid crimson stamp fill |
| `--lit` | `#e5c687` | Warm gold string/number literals |
| `--ok` | `#6cc08b` | Connected / completed status |
| `--warn` | `#e0a856` | Degraded / caution status |

### Light Theme (`data-theme="light"`)

| Token | Value | Purpose |
|---|---|---|
| `--bg` | `#f4f5f7` | Cool archival light surface |
| `--bg-elevated` | `#ffffff` | Raised cards, windows, inputs |
| `--bg-subtle` | `#e9ecf1` | Secondary bands and hover tint |
| `--border` | `#d0d5df` | Hairline rules |
| `--border-strong` | `#949dad` | Active borders and focus rings |
| `--fg` | `#0c0e14` | Primary deep ink text |
| `--fg-muted` | `#4d5463` | Secondary prose (WCAG AA >= 4.5:1) |
| `--fg-dim` | `#565e6f` | Comments and tertiary markers (WCAG AA >= 5.5:1) |
| `--accent` | `#c41834` | Deep crimson accent (WCAG AA >= 5.0:1 on light surfaces) |
| `--accent-2` | `#b33c1e` | Warm ember secondary accent (WCAG AA >= 4.9:1) |
| `--accent-hover` | `#a6112a` | Hover and active crimson |
| `--accent-soft` | `rgba(196, 24, 52, 0.10)` | Highlight wash |
| `--accent-ink` | `#f4f5f7` | Text on solid crimson stamp fill |
| `--lit` | `#7a5710` | Warm bronze string/number literals |
| `--ok` | `#1d6f42` | Connected / completed status |
| `--warn` | `#8f5b0c` | Degraded / caution status |

## 3. Typography (2-Font System + CJK Fallback)

- **Two-Tier Brand Lockup & Emblem (`polish-tangent`):** Pure vector single-`<path>` monoline `B -> S -> B-start` mark (`viewBox="18 18 92 92"` standalone, `128x128` icon grid, `-83.5 deg` perpendicular top-right shoulder portal at `74.34%` width, `11.11%` stroke, `0.865` stepped circular bowls, zero overhang, zero organic motifs) paired with vectorized **Outfit `700`** `BLOODSTREAM` (`#F3F5F8` dark / `#0C0E14` light, `6.00 u` tracking, clamped `79.92` cap height) and pure vector **Barlow `700`** `DOWNLOAD ENGINE` (`scale=0.560`, `wordMult=1.95`, `rowGap=22 u`, flush `dx=0` to `BLOODSTREAM`, crimson `#F04862` dark / `#C41834` light, zero `<text>` elements, tight lockup `viewBox="80 232 1184 292"`).
  - **Primary lockup (`bloodstream-lockup-{dark,light}.svg`):** emblem + `BLOODSTREAM` + flush crimson `DOWNLOAD ENGINE`. Used across homepage hero, `.bs-brand` navbars (`34px` desktop / `22px` mobile), footer (`34px`), README headers, MV3 extension popup/options (`26px` / `30px`), and `og-card.png`.
  - **Compact lockup (`bloodstream-{dark,light}.svg`):** emblem + `Outfit 700` `BLOODSTREAM` without subtitle, retained for constrained single-line embeds.
- `--font-display`: `'Outfit', system-ui, -apple-system, 'Segoe UI', 'Noto Sans SC', 'PingFang SC', 'Microsoft YaHei', sans-serif` (weight `500` for display headings and benchmark numerals, `700` for hero lockup; tight tracking `-0.015em` to `-0.02em`, line-height `1.02-1.08`, uppercase).
- `--font-mono`: `'IBM Plex Mono', ui-monospace, 'SF Mono', Menlo, Consolas, 'Noto Sans SC', 'PingFang SC', 'Microsoft YaHei', monospace` (UI, prose, code, tables; `font-variant-numeric: tabular-nums`).
- **3-size body scale** below hero:
  - `--text-h2`: `clamp(1.35rem, 2.2vw, 1.75rem)`
  - `--text-body`: `0.9375rem` (15px, body prose max `65ch`)
  - `--text-sm`: `0.8125rem` (13px minimum above the fold)
- Self-hosted `.woff2` fonts under `site/assets/fonts/` (`outfit-{500,700}.woff2` + `ibm-plex-mono-{400,500,600,700}.woff2`) with zero external font or CDN requests. SIL OFL 1.1 attribution recorded in `NOTICE`.

## 4. Signature Ink & Motion Language

- **SVG Filters (`#bs-ink` and `#bs-stamp-ink`):** Subtle `feTurbulence` + `feDisplacementMap` applied to the wordmark and crimson stamp marks (`<mark class="bs-stamp">`).
- **Paper/Ink Grain Overlay (`.bs-ink-grain`):** Low-opacity SVG fractal noise overlay, `pointer-events: none`.
- **Asymmetric Band Grid (`.bs-band`):** `260px minmax(0, 1fr)` desktop rail + wide interactive stage; collapses to 1 column at `<= 820px`.
- **Syntax Token Classes:** `.tk-k` (crimson), `.tk-t` (muted stone), `.tk-f` (foreground ink), `.tk-s` / `.tk-n` (gold/bronze literal), `.tk-p` / `.tk-c` (dim punctuation/comment).
- **Motion:** Brisk `160ms-240ms` `cubic-bezier(0.22, 1, 0.36, 1)` transitions on explicit properties (`transform`, `opacity`, `background-color`, `border-color`, `color`, `width`). Never `transition: all`. Always honor `@media (prefers-reduced-motion: reduce)`.

## 5. Copy & Hygiene Rules

- Direct, benefit-led, concise technical copy.
- No eyebrow/kicker labels above headings.
- No decorative chips, pills, or tags above headings or inside cards.
- No fake `"LIVE"` / `"SCROLL"` telemetry or decorative `01`/`02` heading prefixes.
- No nested card-in-card borders; separate sections with whitespace and `1px` rules.
- Neutral benchmark labels only: `Python CLI baseline`, `Single-stream HTTP`, `Sequential HLS`.
- Canonical brand identity: **Bloodstream Download Engine (`bdle`)**, canonical domain `https://bdle.stream`. Always treat `download engine` as one unified concept (EN/NL: `download engine`, ZH: `下载引擎`) rather than `media engine` or `stream engine`.

## 6. Localization (3 Languages)

- `en`: English (default)
- `nl`: Nederlands
- `zh`: 简体中文
- Persisted via `localStorage` key `bloodstream.lang` and `?lang=en|nl|zh` query override.
- Theme persisted via `localStorage` key `bloodstream.theme` (`dark` default for brand fidelity, toggleable immediately to `light`).

## 7. Canonical Asset & File Map

| Path | Purpose |
|---|---|
| `site/assets/tokens.css` | Theme tokens, typography, `.bs-band`, `.bs-header`, `.bs-btn`, `.bs-segmented`, `.bs-table`, `.tk-*` |
| `site/assets/theme-lang.js` | Zero-flash theme & EN/NL/ZH state manager |
| `site/assets/community.js` | Cached GitHub Stars, Like/Pulse, Share popover, Overdrive easter egg, and client-side Proof Card PNG |
| `site/assets/fonts/*.woff2` | Self-hosted `Outfit` and `IBM Plex Mono` fonts (zero CDN calls) |
| `site/webgl-scenes.js` | Homepage WebGL2 hero stream nebula (4,096 particles), dual scissor-split 3D tunnel Splitscreen Lab, and pipeline flow canvas (with Canvas2D fallback) |
| `site/assets/brand/bloodstream-lockup-dark.svg` | Primary flat vector lockup (`Outfit 700` `BLOODSTREAM` + flush crimson `Barlow 700` `DOWNLOAD ENGINE`, dark bg; hero, `.bs-brand`, footer, README, ext, OG-card) |
| `site/assets/brand/bloodstream-lockup-light.svg` | Primary flat vector lockup (`Outfit 700` `BLOODSTREAM` + flush crimson `Barlow 700` `DOWNLOAD ENGINE`, light bg; hero, `.bs-brand`, footer, README, ext) |
| `site/assets/brand/bloodstream-dark.svg` | Compact flat vector lockup without subtitle (`#F04862` mark + `#F3F5F8` `Outfit 700` `BLOODSTREAM`, dark bg) |
| `site/assets/brand/bloodstream-light.svg` | Compact flat vector lockup without subtitle (`#C41834` mark + `#0C0E14` `Outfit 700` `BLOODSTREAM`, light bg) |
| `site/assets/brand/mark.svg` | Standalone single-line `B -> S -> B-start` emblem (`#F04862`, `viewBox="18 18 92 92"`) |
| `site/assets/brand/mark-light.svg` | Standalone emblem (`#C41834`, light bg) |
| `site/assets/brand/mark-mono.svg` | Standalone monochrome emblem (`currentColor`) |
| `site/assets/brand/ai-hoort-erbij.svg` | Maker copyright logo (`AI Hoort Erbij`, referenced via `<img>` to isolate its scoped `:root` variables) |
| `site/favicon.ico` | Multi-size favicon (`16x16`, `32x32`, `48x48`) |
| `site/assets/icons/favicon.svg` | Vector squircle favicon (`#07080B` + `#F04862`) |
| `site/assets/icons/icon-{16,32,48,128,180,192,512}.png` | Rasterized app/PWA/extension icon set |
| `site/assets/icons/icon-maskable-512.png` | Maskable PWA icon (`RGB`, inside `80%` safe zone) |
| `site/assets/icons/og-card.png` | Social card (`1200x630`, `RGB`, `polish-tangent` lockup + `IBM Plex Mono`) |
| `ext/icons/bloodstream-{dark,light}.svg` | Extension popup/options vector lockup mirrors |
| `docs/assets/{bloodstream,bloodstream-lockup,architecture}-{dark,light}.svg` | GitHub `<picture>` dark/light SVG lockups and architecture guide diagram |
| `docs/assets/hero-stream-{en,nl,zh}-{dark,light}.webp`, `docs/assets/hero-stream-static-{en,nl,zh}-{dark,light}.webp` | README localized animated extraction diorama (`13.1s`, `960x540`, overgrown tiled chamber, dead Aybo robot dog with subtle oil seep, limp plush bear with subtle red blood pool, forceps & grimy concrete floor foreground, floating step callouts, chute-pipe ejection) and static `prefers-reduced-motion` fallbacks |
| `docs/assets/presentation-poster-{en,nl,zh}.webp` | README localized clickable `960x540` video posters (`<= 150 KiB`) linking to `https://bdle.stream/#hero-cinema` (EN `56s`, NL `54s`, ZH `59s`; `Available in EN/NL/ZH`) |
| `docs/assets/usp-weights-{en,nl,zh}-{dark,light}.svg` | README localized pure-code animated SVG benchmark proofs (`960x415`, 3 heavy weights crushing branded `SLOW`/`BLOAT`/`LEAKS` slabs + `1 BINARY · 4 SURFACES` strip, built-in `prefers-reduced-motion: reduce`) |
| `docs/assets/{mark,mark-light,mark-mono,favicon,ai-hoort-erbij}.svg`, `docs/assets/og-card.png` | Repo visual copies |

## 8. Local Server API Contract (`bloodstream serve`)

Default bind: `http://127.0.0.1:7474`. CORS is strictly limited to loopback (`127.0.0.1`, `localhost`) and browser-extension origins (`403 origin_forbidden` otherwise; never `*`). `output_template` rejects traversal/path separators (`400 invalid_template`). Private/loopback target URLs are blocked unless `--allow-private-ips` is set (`400 private_host_blocked`).

| Method & Path | Request Body | Response JSON |
|---|---|---|
| `GET /api/health` | none | `{"status":"ok","version":"0.1.15","engine":"blood","port":7474}` |
| `POST /api/inspect` | `{"url":"https://..."}` | `model.MediaInfo` JSON |
| `POST /api/download` | `{"url":"...","format":"","extract_audio":false,"audio_format":"mp3","connections":8,"concurrent_fragments":8,"http_backend":"auto","output_template":""}` | `{"job_id":"job-1","status":"running"}` |
| `GET /api/jobs` | none | `{"jobs":[{"id":"...","url":"...","status":"running\|done\|failed","format":"","output_path":"","error":"","started_at":0,"finished_at":0}]}` |
| `GET /api/jobs/{id}` | none | Single job object or `404` |
| `DELETE /api/jobs/{id}` | none | `{"deleted":true}` or `404` |
| `POST /api/benchmark` | `{"size_mib":16,"connections":8,"mode":"range"}` | `{"parallel_mib_s":...,"baseline_mib_s":...,"speedup":...,"verified_bytes":16777216}` |
| `GET /api/bench-payload/{size}` | none | Ephemeral loopback payload supporting `HEAD` and `Range: bytes=...` (`206`) |
| `GET /`, `GET /app/*`, `GET /docs/*`, `GET /assets/*`, `GET /webgl-scenes.js` | none | Static files from `--web-dir` (default `site`) with strict path-traversal rejection |
