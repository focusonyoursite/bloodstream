# Bloodstream Download Engine (`bdle`) Documentation

Structured documentation for the native Bloodstream Download Engine (`bdle`) CLI, local HTTP server, GUI/PWA, and Manifest V3 browser extension. Live showcase: [bdle.stream](https://bdle.stream).

For an interactive format selector sandbox, template playground, live CLI builder, and daemon tester, open [bdle.stream/docs/](https://bdle.stream/docs/), [site/docs/index.html](../site/docs/index.html), or `http://127.0.0.1:7474/docs/` while running `bloodstream serve`.

## Guides

| Guide | English | Nederlands | 简体中文 |
|---|---|---|---|
| Getting Started | [getting-started.md](guide/en/getting-started.md) | [getting-started.md](guide/nl/getting-started.md) | [getting-started.md](guide/zh/getting-started.md) |
| CLI Reference | [cli.md](guide/en/cli.md) | [cli.md](guide/nl/cli.md) | [cli.md](guide/zh/cli.md) |
| Formats & Templates | [formats.md](guide/en/formats.md) | [formats.md](guide/nl/formats.md) | [formats.md](guide/zh/formats.md) |
| Architecture | [architecture.md](guide/en/architecture.md) | [architecture.md](guide/nl/architecture.md) | [architecture.md](guide/zh/architecture.md) |
| Server API | [server-api.md](guide/en/server-api.md) | [server-api.md](guide/nl/server-api.md) | [server-api.md](guide/zh/server-api.md) |
| Browser Extension | [extension.md](guide/en/extension.md) | [extension.md](guide/nl/extension.md) | [extension.md](guide/zh/extension.md) |
| Benchmarks | [benchmarks.md](guide/en/benchmarks.md) | [benchmarks.md](guide/nl/benchmarks.md) | [benchmarks.md](guide/zh/benchmarks.md) |

## Project References

- [Design Specification](design-spec.md): visual tokens, typography, ink filters, theme/language keys, asset map, and API contract.
- [Architecture Decision Log](decisions.md): key engineering decisions and rationale.
- [Live Site (bdle.stream)](https://bdle.stream): WebGL2 Splitscreen Lab and showcase homepage.
- [Interactive Docs Portal](https://bdle.stream/docs/): live browser-based reference and sandboxes (local copy: [site/docs/index.html](../site/docs/index.html)).
- [Web App / PWA](https://bdle.stream/app/): static workbench with offline Demo Mode and CLI export.
- [Benchmark Suite](../bench/README.md): reproducible measurement scripts and neutral baseline definitions.
- [Examples](../examples/README.md): sample config file, URL list, and `curl` API script.
- [Security Policy](../SECURITY.md): built-in API/SSRF/DRM protections, Blood `v0.0.22` TLS notice, and vulnerability reporting.
- [Third-Party Notices](../NOTICE): attribution and license notices for Blood and bundled font files.

## Brand & Diagram Assets

Vector assets under [assets/](assets/) ship in paired dark and light themes for GitHub `<picture>` embeds:

- `assets/bloodstream-lockup-dark.svg` / `assets/bloodstream-lockup-light.svg`: primary pure-vector lockup (`Outfit 700` + flush crimson `Barlow 700` `DOWNLOAD ENGINE`; hero, `.bs-brand`, footer, README, extension, OG-card)
- `assets/bloodstream-dark.svg` / `assets/bloodstream-light.svg`: compact lockup without subtitle (`Outfit 700`)
- `assets/hero-stream-{en,nl,zh}-{dark,light}.webp` (`assets/hero-stream-static-{en,nl,zh}-{dark,light}.webp` for `prefers-reduced-motion: reduce`): localized animated extraction diorama hero (`13.1s`, `960x540`, overgrown tiled chamber, dead Aybo robot dog with subtle oil seep, limp plush bear with subtle red blood pool, forceps & grimy concrete floor foreground, floating step callouts, chute-pipe ejection)
- `assets/presentation-poster-{en,nl,zh}.webp`: localized clickable `960x540` video posters linking to `https://bdle.stream/#hero-cinema` (EN `56s`, NL `54s`, ZH `59s`; `Available in EN/NL/ZH`)
- `assets/usp-weights-{en,nl,zh}-{dark,light}.svg`: localized pure-code animated SVG benchmark proofs (`960x415`, 3 heavy weights crushing branded `SLOW`/`BLOAT`/`LEAKS` slabs + `1 BINARY · 4 SURFACES` strip, built-in `prefers-reduced-motion: reduce`)
- `assets/architecture-dark.svg` / `assets/architecture-light.svg`: isometric 5-bay modular lab conduit bench architecture flow (used in `docs/guide/*/architecture.md`)
- `assets/mark.svg` / `assets/mark-light.svg` / `assets/mark-mono.svg` / `assets/favicon.svg` / `assets/og-card.png`: standalone emblems, favicon, and social card
