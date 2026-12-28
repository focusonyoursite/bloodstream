<p align="center">
  <picture>
    <source media="(prefers-color-scheme: light)" srcset="docs/assets/bloodstream-lockup-light.svg">
    <img alt="Bloodstream Download Engine" src="docs/assets/bloodstream-lockup-dark.svg" width="460">
  </picture>
</p>

<p align="center">
  <strong>9.8× snellere parallelle downloads · 1.5 ms koude start · 100% lokaal, nul cloud · één 9.6 MiB native binary geschreven in Blood (v0.0.22).</strong>
</p>

<p align="center">
  <a href="https://github.com/focusonyoursite/bloodstream/stargazers">
    <picture>
      <source media="(prefers-color-scheme: light)" srcset="https://bdle.stream/api/stars?format=svg&amp;variant=repo&amp;theme=light&amp;lang=nl">
      <img alt="Geef Bloodstream een Star op GitHub" src="https://bdle.stream/api/stars?format=svg&amp;variant=repo&amp;theme=dark&amp;lang=nl" height="34">
    </picture>
  </a>
</p>

<p align="center">
  <sub>Klik rechtsboven op GitHub op <strong>★ Star</strong> om deze showcase te bookmarken.</sub>
</p>

<p align="center">
  <a href="README.md">English</a> | <strong>Nederlands</strong> | <a href="README.zh.md">简体中文</a>
</p>

<p align="center">
  <code><!-- @bdle:version -->v0.1.15<!-- /@bdle:version --></code> ·
  <a href="https://bdle.stream">bdle.stream</a> ·
  <a href="https://bdle.stream/#lab">Snelheidstest</a> ·
  <a href="https://bdle.stream/docs/">Docs</a> ·
  <a href="https://bdle.stream/app/">Web App</a> ·
  <a href="ext/README.md">Extensie</a> ·
  <a href="SECURITY.md">Veiligheid</a> ·
  <a href="NOTICE">Notice</a>
</p>

<p align="center">
  <picture>
    <source media="(prefers-reduced-motion: reduce) and (prefers-color-scheme: dark)" srcset="docs/assets/hero-stream-static-nl-dark.webp">
    <source media="(prefers-reduced-motion: reduce)" srcset="docs/assets/hero-stream-static-nl-light.webp">
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/hero-stream-nl-dark.webp">
    <img alt="Bloodstream overwoekerd extractiediorama met zwevende stap-aanwijzingen, dode Aybo-robothond met subtiele olievlek en slappe pluchen beer met subtiele bloedplas op de vieze betonnen vloer: log webpagina-blok wordt onder een hydraulische pers geperst, door 8 parallelle bloedrode buizen gejaagd en schoon uit de uitwerpbuis als zelfstandige video uitgeworpen" src="docs/assets/hero-stream-nl-light.webp" width="960">
  </picture>
</p>

<p align="center">
  <a href="https://bdle.stream/#hero-cinema">
    <img alt="Kijk hoe Bloodstream werkt (54s). Beschikbaar in EN/NL/ZH" src="docs/assets/presentation-poster-nl.webp" width="960">
  </a>
</p>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/usp-weights-nl-dark.svg">
    <img alt="Bloodstream drie harde benchmarkbewijzen: gewichten van steen, eiken en gietijzer pletten achtereenvolgens dampend vlees met brandmerk (TRAAG, BALLAST, DATALEK) tot 9.8x snellere parallelle Range (497.4 MiB/s), 1.5 ms koude start (144x) en 100% lokale open-protocol werking zonder cloud-proxies, vanuit 1 binary (9.6 MiB) op 4 interface-vlakken" src="docs/assets/usp-weights-nl-light.svg" width="960">
  </picture>
</p>

## Ondersteunde Media

| Categorie | Voorbeelden | Ondersteuning |
|---|---|---|
| **Open protocollen** | HTTP/HTTPS Byte-Range (`MP4`, `WebM`, `MKV`, `MP3`, `Opus`, `FLAC`), HLS `.m3u8` (FIPS-197 AES-128-CBC), DASH `.mpd` (`pkg/xml`), HTML5 `<video>`/`<audio>`/WebVTT, OpenGraph/JSON-LD, RSS-podcasts, PeerTube | Ingebouwd |
| **Gesloten of geauthenticeerde bronnen** | Gesloten video- & social-platforms (bijv. YouTube, Vimeo, Twitch, TikTok, X), intern CMS, signed CDN-API's | Lokale [`--plugin PATH`](https://bdle.stream/docs/#plugins) |
| **DRM-beveiligde streams** | Widevine, FairPlay, PlayReady (elk formaat met `is_drm: true`) | Altijd geweigerd |

Niet-DRM-bronnen buiten open protocollen activeer je lokaal met `--plugin PATH`: een eigen lokaal uitvoerbaar script dat `model.MediaInfo`-JSON naar stdout schrijft (zonder shell, 15 s timeout, externe URL's geweigerd). Zie de [Plugin-handleiding](https://bdle.stream/docs/#plugins).

## Benchmarks

Lokaal gemeten op Linux x86-64 (WSL2), Blood `v0.0.22` + Clang `21.1.8` (mediaan van 10 runs). Reproduceer via `python3 bench/run.py` of live in de browser via `POST http://127.0.0.1:7474/api/benchmark`.

| Metriek | `bloodstream` | Baseline | Versnelling |
|---|---:|---:|---:|
| `--version` cold startup (mediaan van 10) | **1.5 ms** | `Python CLI baseline`: 216.0 ms | **144x** |
| `--help` cold startup (mediaan van 10) | **1.5 ms** | `Python CLI baseline`: 216.7 ms | **144x** |
| 50 MiB lokale Range-download (8 conn) | **101 ms (497.4 MiB/s)** | `Single-stream HTTP`: 989 ms (50.6 MiB/s) | **9.8x** |
| 32-segment HLS, 16 MiB (`-N 8`) | **228 ms (70.2 MiB/s)** | `Sequential HLS`: 1334 ms (12.0 MiB/s) | **5.9x** |
| Native binary-grootte | **9.6 MiB** | Enkele executable | - |
| Codebase | **20,248 Blood LOC (53 bestanden)** | Puur Blood (`138/138` tests geslaagd) | - |

Volledige methodiek en kanttekeningen: [docs/guide/nl/benchmarks.md](docs/guide/nl/benchmarks.md).

## Snelstart

### 1. CLI bouwen

Vereist [Blood](https://github.com/anomalyco/blood) `0.0.22` (`~/.blood/bin/blood`), Clang 16+ en `lld`. Optioneel: `ffmpeg`/`ffprobe` en `curl`.

```sh
export PATH="$HOME/.blood/bin:$PATH"
blood check && blood lint && blood test
blood build bloodstream.main -o ./bloodstream
```

Starten met `./run.sh [args...]` (Linux/WSL) of `start.bat [args...]` (Windows).

```sh
# Open HLS-manifest of HTML5-mediapagina inspecteren
./bloodstream -F "https://stream.example.org/hls/master.m3u8"
./bloodstream -j "https://media.example.org/watch.html"

# Parallelle Range- en fragmentdownload met outputtemplate
./bloodstream --connections 8 -N 8 -o "%(title)s [%(id)s].%(ext)s" "<url>"

# Beste 1080p MP4 + audio muxen via ffmpeg
./bloodstream -f "bv*[height<=1080][ext=mp4]+ba/b" --merge-output-format mp4 "<url>"

# Lokale metadata-plugin (JSON stdout, externe URL's geweigerd)
./bloodstream -j --plugin ./my-resolver.py "https://media.example.org/item"

# MP3-audio extraheren met metadata en hoofdstukken
./bloodstream -x --audio-format mp3 --embed-metadata --embed-chapters "<url>"
```

### 2. Lokale daemon & GUI/PWA

```sh
./bloodstream serve --port 7474 --web-dir site --out-dir ./downloads
```

- WebGL2 Splitscreen Lab: `http://127.0.0.1:7474/` (publieke showcase: [bdle.stream](https://bdle.stream))
- Web App / PWA: `http://127.0.0.1:7474/app/` (werkt ook zelfstandig in offline demomodus)
- Interactieve docs: `http://127.0.0.1:7474/docs/`
- Health & benchmark-API: `GET /api/health` · `POST /api/benchmark`

### 3. Browserextensie (MV3)

Laad `ext/` uitgepakt in Chrome, Edge of Brave (`chrome://extensions` met Developer Mode), of draai `./ext/build-firefox.sh` voor Firefox (`about:debugging`). Voor stille auto-start op vrije poorten `7474–7489`, eenmalig vanuit de repomap:

```sh
./ext/install-native-host.sh <chrome-extension-id>
```

Meer info: [ext/README.md](ext/README.md) · [docs/guide/nl/extension.md](docs/guide/nl/extension.md).

## Architectuur

Pijplijn-diagram en laagdetails: [docs/guide/nl/architecture.md](docs/guide/nl/architecture.md).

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

## Documentatie

Bekijk het overzicht in [docs/README.md](docs/README.md): [Aan de slag](docs/guide/nl/getting-started.md) · [CLI](docs/guide/nl/cli.md) · [Formaten & templates](docs/guide/nl/formats.md) · [Architectuur](docs/guide/nl/architecture.md) · [Server API](docs/guide/nl/server-api.md) · [Extensie](docs/guide/nl/extension.md) · [Benchmarks](docs/guide/nl/benchmarks.md).

## Veiligheid & Licentie

`bloodstream serve` bindt standaard aan `127.0.0.1`, beperkt CORS tot loopback- en browserextensie-origins, beperkt `output_template` tot vlakke bestandsnamen, blokkeert private/loopback-doel-IP's zonder `--allow-private-ips` en weigert path traversal op statische routes. Zie [SECURITY.md](SECURITY.md), [LICENSE](LICENSE) en [NOTICE](NOTICE).

<p><sub><strong>Taalshowcase &amp; juridische melding:</strong> Bloodstream Download Engine (<code>bdle</code>, <a href="https://bdle.stream">bdle.stream</a>) is een onafhankelijke open-source showcase om de programmeertaal <strong>Blood</strong> (<code>v0.0.22</code>) te testen en te benchmarken. Het project is niet gelieerd aan Anomaly of <code>blood-lang.org</code>. Bloodstream ondersteunt uitsluitend open webprotocollen met strikte DRM-weigering en zonder platformspecifieke extractors. De statische website haalt geen externe media op, proxiet niets en slaat niets op. Gebruikers zijn zelf verantwoordelijk voor naleving van auteursrecht en gebruiksvoorwaarden. Zie <a href="NOTICE">NOTICE</a>.</sub></p>

<p><sub><strong>Pre-alpha TLS-waarschuwing:</strong> Blood <code>v0.0.22</code> is vroege pre-alpha. De ingebouwde TLS 1.3- en cryptografiestack is niet geaudit. Voor TLS 1.2-hosts, proxies of strikte certificaatcontroles schakelt Bloodstream automatisch of expliciet via <code>--http-backend curl</code> terug op <code>/usr/bin/curl</code>.</sub></p>

<p align="center">
  <a href="https://github.com/focusonyoursite/bloodstream/stargazers">
    <picture>
      <source media="(prefers-color-scheme: light)" srcset="https://bdle.stream/api/stars?format=svg&amp;variant=repo&amp;theme=light&amp;lang=nl">
      <img alt="Geef Bloodstream een Star op GitHub" src="https://bdle.stream/api/stars?format=svg&amp;variant=repo&amp;theme=dark&amp;lang=nl" height="34">
    </picture>
  </a>
</p>

<p align="center"><img src="docs/assets/ai-hoort-erbij.svg" alt="AI Hoort Erbij" width="22" height="26" align="absmiddle"> &nbsp;© 2026 <strong>AI Hoort Erbij</strong> · MIT-licentie · <a href="https://bdle.stream">bdle.stream</a></p>
