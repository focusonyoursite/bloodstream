# Bloodstream Documentation

Structured documentation for the native Bloodstream CLI, local HTTP server, GUI/PWA, and Manifest V3 browser extension.

For an interactive format selector sandbox, template playground, live CLI builder, and daemon tester, open [site/docs/index.html](../site/docs/index.html) (or `http://127.0.0.1:7474/docs/` while running `bloodstream serve`).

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
- [Interactive Docs Portal](../site/docs/index.html): live browser-based reference and sandboxes.
- [Benchmark Suite](../bench/README.md): reproducible measurement scripts and neutral baseline definitions.
- [Examples](../examples/README.md): sample config file, URL list, and `curl` API script.
- [Security Policy](../SECURITY.md): built-in API/SSRF/DRM protections, Blood `v0.0.22` TLS notice, and vulnerability reporting.
- [Third-Party Notices](../NOTICE): attribution and license notices for Blood and bundled font files.

## Brand & Diagram Assets

Vector assets under [assets/](assets/) ship in paired dark and light themes for GitHub `<picture>` embeds:

- `assets/bloodstream-dark.svg` / `assets/bloodstream-light.svg`: wordmark
- `assets/hero-stream-dark.svg` / `assets/hero-stream-light.svg`: animated parallel stream explainer
- `assets/bench-compare-dark.svg` / `assets/bench-compare-light.svg`: animated benchmark bars
- `assets/architecture-dark.svg` / `assets/architecture-light.svg`: animated architecture flow
- `assets/mark.svg` / `assets/mark-light.svg` / `assets/mark-mono.svg` / `assets/favicon.svg` / `assets/og-card.png`: standalone emblems, favicon, and social card
