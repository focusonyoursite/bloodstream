<p align="center">
  <picture>
    <source media="(prefers-color-scheme: light)" srcset="docs/assets/bloodstream-lockup-light.svg">
    <img alt="Bloodstream Download Engine" src="docs/assets/bloodstream-lockup-dark.svg" width="480">
  </picture>
</p>

<p align="center">
  <strong>Open-protocol parallelle download engine (bdle) om de programmeertaal Blood (v0.0.22) te testen en demonstreren.</strong>
</p>

<p align="center">
  <a href="README.md">English</a> | <strong>Nederlands</strong> | <a href="README.zh.md">简体中文</a>
</p>

<p align="center">
  <!-- @bdle:version -->`v0.1.4`<!-- /@bdle:version --> ·
  <a href="https://bdle.stream">bdle.stream</a> ·
  <a href="https://bdle.stream/docs/">Interactieve docs</a> ·
  <a href="https://bdle.stream/app/">Web App</a> ·
  <a href="docs/README.md">Gidsen</a> ·
  <a href="ext/README.md">Extensie</a> ·
  <a href="bench/README.md">Benchmarks</a> ·
  <a href="SECURITY.md">Veiligheid</a> ·
  <a href="NOTICE">Notice</a>
</p>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: light)" srcset="docs/assets/hero-stream-light.svg">
    <img alt="Bloodstream Download Engine (bdle) parallelle byte-range download engine vergeleken met een enkele verbinding" src="docs/assets/hero-stream-dark.svg" width="960">
  </picture>
</p>

> [!IMPORTANT]
> **Taalshowcase & juridische melding:** Bloodstream Download Engine (`bdle`, [bdle.stream](https://bdle.stream)) is een onafhankelijke open-source showcase om de programmeertaal **Blood** (`v0.0.22`) te testen en te benchmarken. Het project is niet gelieerd aan Anomaly of `blood-lang.org`. Bloodstream ondersteunt uitsluitend open webprotocollen (HTTP Byte-Range, HLS M3U8, DASH MPD, HTML5/OpenGraph/JSON-LD) met strikte DRM-weigering en zonder platformspecifieke extractors. De statische website haalt geen externe media op, proxiet niets en slaat niets op. Gebruikers zijn zelf verantwoordelijk voor naleving van auteursrecht en gebruiksvoorwaarden op hun eigen machine. Zie [NOTICE](NOTICE).

> [!WARNING]
> **Blood `v0.0.22` is vroege pre-alpha.** De ingebouwde TLS 1.3- en cryptografiestack is niet geaudit. Voor TLS 1.2-hosts, proxies of strikte certificaatcontroles schakelt Bloodstream automatisch of expliciet via `--http-backend curl` terug op `/usr/bin/curl`.

## Kernpunten

- **Ontworpen als Blood `v0.0.22` showcase:** native compilatie zonder runtime VM, ownership-veiligheid bij compilatie, gestructureerde concurrency (`std.tasks`) en capability-begrensde packages (`workspace.blood`).
- **144x snellere opstart:** `1.5 ms` native binary tegenover `216.0 ms` voor `Python CLI baseline`.
- **9.8x snellere Range-downloads:** `497.4 MiB/s` over 8 parallelle verbindingen tegenover `50.6 MiB/s` voor `Single-stream HTTP`.
- **5.9x snellere parallelle HLS:** `70.2 MiB/s` over 32 segmenten (`-N 8`) tegenover `12.0 MiB/s` voor `Sequential HLS`.
- **Compacte pure Blood workspace:** `20,248` Blood LOC over `53` `.blood`-bestanden, gecompileerd tot een binary van `9.6 MiB` (`137/137` tests geslaagd).
- **100% open protocollen + lokale plugin-hook:** directe HTTP Byte-Range met resume, HLS M3U8 met ingebouwde FIPS-197 AES-128-CBC-decryptie, DASH MPD via `pkg/xml`, Generic HTML5/OpenGraph/JSON-LD-detectie en een optionele lokale uitvoerbare hook (`--plugin PATH`, JSON op stdout; weigert externe URL's en DRM).
- **Strikte DRM-weigering:** formaten met `is_drm` worden altijd geweigerd, ook bij een expliciet format-ID.
- **Geharde lokale daemon (`bloodstream serve`):** loopback-CORS (`403 origin_forbidden`), vlakke `output_template`-beperking (`400 invalid_template`), standaard SSRF-blokkade op private IP's (`400 private_host_blocked`, opt-in `--allow-private-ips`) en `POST /api/benchmark` voor echte loopback-metingen.
- **Self-hosted WebGL2-showcase & ecosysteem:** geen externe CDN's (zelf gehoste `.woff2`-fonts), eigen GLSL 300 es WebGL2 Splitscreen Media Lab met 100% lokale File API + WebCrypto SHA-256 analyse, interactief docs-portaal, installeerbare GUI/PWA en MV3-extensie in English, Nederlands en 简体中文.

## Benchmarks

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: light)" srcset="docs/assets/bench-compare-light.svg">
    <img alt="Benchmarkvergelijking tussen Bloodstream en neutrale baselines" src="docs/assets/bench-compare-dark.svg" width="960">
  </picture>
</p>

Lokaal gemeten op Linux x86-64 (WSL2), Blood `v0.0.22` + Clang `21.1.8`. Reproduceer via `bench/run.py` of live in de browser via `POST http://127.0.0.1:7474/api/benchmark`.

| Metriek | `bloodstream` | Baseline | Versnelling |
|---|---:|---:|---:|
| `--version` cold startup (mediaan van 10) | **1.5 ms** | `Python CLI baseline`: 216.0 ms | **144x** |
| `--help` cold startup (mediaan van 10) | **1.5 ms** | `Python CLI baseline`: 216.7 ms | **144x** |
| 50 MiB lokale Range-download (8 conn) | **101 ms (497.4 MiB/s)** | `Single-stream HTTP`: 989 ms (50.6 MiB/s) | **9.8x** |
| 32-segment HLS, 16 MiB (`-N 8`) | **228 ms (70.2 MiB/s)** | `Sequential HLS`: 1334 ms (12.0 MiB/s) | **5.9x** |
| Native binary-grootte | **9.6 MiB** | Enkele executable | - |
| Codebase | **20,248 Blood LOC (53 bestanden)** | Puur Blood workspace | - |

Volledige methodiek en kanttekeningen: [docs/guide/nl/benchmarks.md](docs/guide/nl/benchmarks.md).

## Snelstart

### 1. CLI bouwen

Vereist [Blood](https://github.com/anomalyco/blood) `0.0.22` (`~/.blood/bin/blood`), Clang 16+ en `lld`. Optioneel: `ffmpeg`/`ffprobe` en `curl`.

```sh
export PATH="$HOME/.blood/bin:$PATH"
blood check
blood lint
blood test
blood build bloodstream.main -o ./bloodstream
```

Direct starten via `./run.sh [args...]` (Linux/WSL) of `start.bat [args...]` (Windows).

```sh
# Open HLS-manifest of HTML5-mediapagina inspecteren
./bloodstream -F "https://stream.example.org/hls/master.m3u8"
./bloodstream -j "https://media.example.org/watch.html"

# Beste 1080p MP4 + audio downloaden en muxen met ffmpeg
./bloodstream -f "bv*[height<=1080][ext=mp4]+ba/b" --merge-output-format mp4 "<url>"

# Parallelle Range- en fragmentdownload met outputtemplate
./bloodstream --connections 8 -N 8 -o "%(title)s [%(id)s].%(ext)s" "<url>"

# Lokale metadata-plugin uitvoeren (externe URL's worden geweigerd)
./bloodstream -j --plugin ./mijn-lokale-plugin "https://media.example.org/item"

# MP3-audio extraheren met metadata en hoofdstukken
./bloodstream -x --audio-format mp3 --embed-metadata --embed-chapters "<url>"

# Forceer curl-backend, proxy of lokale loopback-tests
./bloodstream --http-backend curl --proxy http://127.0.0.1:8080 "<url>"
./bloodstream --allow-private-ips "http://127.0.0.1:8000/sample.mp4"
```

### 2. Lokale server & GUI/PWA

Start de geharde Blood HTTP-server op `127.0.0.1:7474`:

```sh
./bloodstream serve --port 7474 --web-dir site --out-dir ./downloads
```

Open lokaal (of bezoek de statische gehoste showcase op [https://bdle.stream](https://bdle.stream)):
- Projecthomepage & WebGL2 Splitscreen Lab: `http://127.0.0.1:7474/home`
- Web App / PWA: `http://127.0.0.1:7474/app/` (werkt ook zelfstandig in offline demomodus)
- Interactieve docs: `http://127.0.0.1:7474/docs/`
- Health-endpoint: `http://127.0.0.1:7474/api/health`
- Loopback-benchmarkendpoint: `POST http://127.0.0.1:7474/api/benchmark`

### 3. Browserextensie (MV3)

Laad `ext/` als uitgepakte extensie in Chrome, Edge, Brave (`chrome://extensions` met Developer Mode) of Firefox (`about:debugging`). Detecteert `<video>`, `<audio>`, `<source>`, OpenGraph-tags en inline `.m3u8`/`.mpd`-manifests op het actieve tabblad en stuurt taken uitsluitend naar je lokale `http://127.0.0.1:7474`-daemon. Meer info: [docs/guide/nl/extension.md](docs/guide/nl/extension.md).

## Architectuur

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: light)" srcset="docs/assets/architecture-light.svg">
    <img alt="Bloodstream architectuurstroom van CLI, server, PWA en extensie via open-protocol routing, hybride transport, parallelle downloaders en FFmpeg" src="docs/assets/architecture-dark.svg" width="960">
  </picture>
</p>

| Module | Verantwoordelijkheid |
|---|---|
| `pkg/model` | Gedeelde types, `AppError`, `HttpTransport` en `ProgressSink` services, URL/header-helpers |
| `pkg/net` | `BloodLayer` (`pkg/http`), `CurlLayer`, `HybridLayer`, decompressie, Netscape- en `bsqlite`-cookies, SSRF-beveiliging |
| `pkg/download` | Parallelle byte-range HTTP, HLS (M3U8 + FIPS-197 AES-128-CBC), DASH (MPD via `pkg/xml`), ANSI-voortgang |
| `pkg/extract_core` | Open-protocol router (Direct HTTP, HLS, DASH), Generic HTML5/OpenGraph/JSON-LD-extractor, lokale `--plugin PATH`-hook |
| `pkg/postproc` | `ffmpeg`/`ffprobe` merge, audio-extractie, remux/recode, ondertitels (WebVTT naar SRT), metadata, hoofdstukken, thumbnails |
| `pkg/cli` | CLI-parser, configlader, format selector DSL (`-f`, `-S`, strikte DRM-weigering), outputtemplate-engine (`-o`), `-F`/`-j`/`--print` |
| `pkg/server` | Geharde `bloodstream serve` HTTP API, loopback-CORS, vlakke `output_template`, SSRF-guard, `/api/benchmark`, statische host |
| `apps/bloodstream` | Native CLI- en server-entrypoint (`bloodstream.main`) |

Overige mappen: `site/` (WebGL2-homepage & Splitscreen Lab, interactieve docs, GUI/PWA, zelf gehoste `.woff2`-fonts), `ext/` (MV3-extensie), `bench/` (benchmarkrunner), `examples/` (voorbeeldconfig en API-client) en `docs/` (gidsen, [design-spec.md](docs/design-spec.md), [decisions.md](docs/decisions.md)).

## Documentatie

Bekijk het volledige overzicht in [docs/README.md](docs/README.md):

- [Aan de slag](docs/guide/nl/getting-started.md)
- [CLI-referentie](docs/guide/nl/cli.md)
- [Formaten & outputtemplates](docs/guide/nl/formats.md)
- [Architectuur](docs/guide/nl/architecture.md)
- [Server API](docs/guide/nl/server-api.md)
- [Browserextensie](docs/guide/nl/extension.md)
- [Benchmarks](docs/guide/nl/benchmarks.md)

## Veiligheid & Licentie

`bloodstream serve` bindt standaard aan `127.0.0.1`, beperkt CORS tot loopback- en browserextensie-origins, beperkt `output_template` tot vlakke bestandsnamen, blokkeert private/loopback-doel-IP's zonder `--allow-private-ips` en weigert path traversal op statische routes. Zie [SECURITY.md](SECURITY.md), [LICENSE](LICENSE) en [NOTICE](NOTICE).

<p><img src="docs/assets/ai-hoort-erbij.svg" alt="AI Hoort Erbij" width="22" height="26" align="absmiddle"> &nbsp;© 2026 <strong>AI Hoort Erbij</strong> · MIT License · <a href="https://bdle.stream">bdle.stream</a></p>
