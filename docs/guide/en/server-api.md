# Server API

[Docs](../../README.md) · **English** | [Nederlands](../nl/server-api.md) | [简体中文](../zh/server-api.md)

`bloodstream serve` starts a native Blood HTTP server (`pkg/server`) powering the **Bloodstream Download Engine (`bdle`)** GUI/PWA (`site/app/`, hosted in Demo Mode at [bdle.stream/app/](https://bdle.stream/app/)) and the Manifest V3 browser extension (`ext/`). Contract defined in [design-spec.md](../../design-spec.md#8-local-server-api-contract-bloodstream-serve).

## Starting the Server

```sh
./bloodstream serve --host 127.0.0.1 --port 7474 --web-dir site --out-dir ./downloads
```

Defaults: host `127.0.0.1`, port `7474`, `--web-dir site`, `--out-dir .`. Graceful shutdown listens for `SIGINT`/`SIGTERM`.

CORS is strictly limited to loopback (`http://127.0.0.1:*`, `http://localhost:*`) and browser-extension origins (`chrome-extension://`, `moz-extension://`); `Access-Control-Allow-Origin: *` is never emitted. Untrusted cross-origin `POST`, `DELETE`, and `OPTIONS` requests are rejected with `403 origin_forbidden`.

API hardening rules:

- `output_template` is confined to flat filenames (`400 invalid_template` on `..`, `/`, `\`, absolute paths, drive letters, or leading `.`/`:`).
- Private, link-local, metadata (`169.254.169.254`), and loopback targets on `/api/inspect` and `/api/download` are blocked by default (`400 private_host_blocked`) unless `--allow-private-ips` is passed.

## Endpoints

### `GET /api/health`

Returns daemon liveness and engine metadata (`200 OK`):

```json
{"status":"ok","version":"0.1.13","engine":"blood","port":7474}
```

### `POST /api/inspect`

Extracts metadata and format list for an `http://` or `https://` URL.

Request:

```json
{"url":"https://example.com/video-page.html"}
```

Response (`200 OK`): serialized `model.MediaInfo` JSON (`id`, `title`, `uploader`, `duration`, `formats`, `subtitles`, `thumbnails`, `chapters`, `entries`, `is_playlist`). Returns `400` on invalid URL/JSON or `502` on extraction failure.

### `POST /api/download`

Queues an asynchronous native download job into `--out-dir`.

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

Lists tracked jobs (`200 OK`):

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

`status` is one of `running`, `done`, or `failed`.

### `GET /api/jobs/{id}`

Returns a single job object (`200 OK`) or `404`.

### `DELETE /api/jobs/{id}`

Removes a job entry from the store (`200 OK`):

```json
{"deleted":true}
```

Returns `404` if the ID does not exist.

### `POST /api/benchmark`

Runs a local loopback throughput test using an ephemeral internal listener (`GET /api/bench-payload/{size}` with `Range` support) comparing single-stream HTTP against parallel Range connections (`bloodstream`'s native engine). Payload files are written to `/tmp` and deleted immediately after verification.

Request:

```json
{"size_mib":16,"connections":8,"mode":"range"}
```

Response (`200 OK`):

```json
{"parallel_mib_s":480.2,"baseline_mib_s":54.1,"speedup":8.9,"verified_bytes":16777216}
```

## Static Routes

Served from `--web-dir` with strict path-traversal rejection (`..`, `\`, NUL bytes, encoded `%2e%2e` / `%2f`, and leading `//` are rejected):

- `/` and `/app/*` -> `site/app/index.html` and app assets
- `/docs/*` -> `site/docs/index.html` and docs assets
- `/home` -> `site/index.html`
- `/assets/*` -> shared CSS, JS, brand SVGs, and icons

## Quick Verification with `curl`

```sh
curl -s http://127.0.0.1:7474/api/health
curl -s -X POST http://127.0.0.1:7474/api/inspect \
  -H "Content-Type: application/json" \
  -d '{"url":"https://example.com/video-page.html"}'
curl -s http://127.0.0.1:7474/api/jobs
```

See `examples/api-client.sh` for a ready-to-run script.

## Security Note

Bind to `127.0.0.1` for local use. Do not expose `bloodstream serve` directly to untrusted networks or the public internet without a reverse proxy and authentication.
