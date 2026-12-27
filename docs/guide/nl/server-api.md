# Server API

[Docs](../../README.md) · [English](../en/server-api.md) | **Nederlands** | [简体中文](../zh/server-api.md)

`bloodstream serve` start een native Blood HTTP-server (`pkg/server`) voor de **Bloodstream Download Engine (`bdle`)** GUI/PWA (`site/app/`, in demomodus gehost op [bdle.stream/app/](https://bdle.stream/app/)) en de Manifest V3 browserextensie (`ext/`). Contract vastgelegd in [design-spec.md](../../design-spec.md#8-local-server-api-contract-bloodstream-serve).

## Server starten

```sh
./bloodstream serve --host 127.0.0.1 --port 7474 --web-dir site --out-dir ./downloads
```

Standaardwaarden: host `127.0.0.1`, poort `7474`, `--web-dir site`, `--out-dir .`. Graceful shutdown reageert op `SIGINT`/`SIGTERM`.

CORS is strikt beperkt tot loopback (`http://127.0.0.1:*`, `http://localhost:*`) en browserextensie-origins (`chrome-extension://`, `moz-extension://`); `Access-Control-Allow-Origin: *` wordt nooit verstuurd. Onbetrouwde cross-origin `POST`-, `DELETE`- en `OPTIONS`-requests krijgen `403 origin_forbidden`.

API-beveiligingsregels:

- `output_template` staat alleen vlakke bestandsnamen toe (`400 invalid_template` bij `..`, `/`, `\`, absolute paden, schijfletters of leidende `.`/`:`).
- Private, link-local, metadata- (`169.254.169.254`) en loopback-doelen op `/api/inspect` en `/api/download` worden standaard geblokkeerd (`400 private_host_blocked`), tenzij `--allow-private-ips` is meegegeven.

## Endpoints

### `GET /api/health`

Geeft daemonstatus en enginemetadata terug (`200 OK`):

```json
{"status":"ok","version":"0.1.12","engine":"blood","port":7474}
```

### `POST /api/inspect`

Extraheert metadata en formaten voor een `http://`- of `https://`-URL.

Request:

```json
{"url":"https://example.com/video-page.html"}
```

Response (`200 OK`): geserialiseerde `model.MediaInfo` JSON (`id`, `title`, `uploader`, `duration`, `formats`, `subtitles`, `thumbnails`, `chapters`, `entries`, `is_playlist`). Geeft `400` bij ongeldige URL/JSON of `502` bij een extractiefout.

### `POST /api/download`

Zet een asynchrone native downloadtaak klaar in `--out-dir`.

Request:

```json
{
  "url": "https://example.com/video-page.html",
  "format": "bv*[height<=1080][ext=mp4]+ba/b",
  "extract_audio": false,
  "audio_format": "mp3",
  "connections": 8,
  "concurrent_fragments": 8,
  "http_backend": "auto",
  "output_template": "%(title)s [%(id)s].%(ext)s"
}
```

Response (`202 Accepted`):

```json
{"job_id":"job-1","status":"running"}
```

### `GET /api/jobs`

Geeft alle gevolgde taken terug (`200 OK`):

```json
{
  "jobs": [
    {
      "id": "job-1",
      "url": "https://example.com/video-page.html",
      "status": "done",
      "format": "bv*[height<=1080][ext=mp4]+ba/b",
      "output_path": "./downloads/Sample [abc].mp4",
      "error": "",
      "started_at": 1735090000,
      "finished_at": 1735090004
    }
  ]
}
```

`status` is `running`, `done` of `failed`.

### `GET /api/jobs/{id}`

Geeft één taakobject terug (`200 OK`) of `404`.

### `DELETE /api/jobs/{id}`

Verwijdert een taak uit de store (`200 OK`):

```json
{"deleted":true}
```

Geeft `404` als het ID niet bestaat.

### `POST /api/benchmark`

Draait een lokale loopback-doorvoertest via een tijdelijke interne listener (`GET /api/bench-payload/{size}` met `Range`-ondersteuning) en vergelijkt single-stream HTTP met parallelle Range-verbindingen. Tijdelijke bestanden in `/tmp` worden direct na verificatie opgeruimd.

Request:

```json
{"size_mib":16,"connections":8,"mode":"range"}
```

Response (`200 OK`):

```json
{"parallel_mib_s":480.2,"baseline_mib_s":54.1,"speedup":8.9,"verified_bytes":16777216}
```

## Statische routes

Geserveerd uit `--web-dir` met strikte path-traversal-blokkade (`..`, `\`, NUL-bytes, gecodeerde `%2e%2e` / `%2f` en dubbele `//` worden geweigerd):

- `/` en `/app/*` -> `site/app/index.html` en app-assets
- `/docs/*` -> `site/docs/index.html` en docs-assets
- `/home` -> `site/index.html`
- `/assets/*` -> gedeelde CSS, JS, brand-SVG's en iconen

## Snelle test met `curl`

```sh
curl -s http://127.0.0.1:7474/api/health
curl -s -X POST http://127.0.0.1:7474/api/inspect \
  -H "Content-Type: application/json" \
  -d '{"url":"https://example.com/video-page.html"}'
curl -s http://127.0.0.1:7474/api/jobs
```

Zie `examples/api-client.sh` voor een kant-en-klaar script.

## Veiligheid

Bind lokaal aan `127.0.0.1`. Stel `bloodstream serve` niet direct open naar onbetrouwbare netwerken of het publieke internet zonder reverse proxy en authenticatie.
