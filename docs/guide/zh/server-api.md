# Server API

[文档](../../README.md) · [English](../en/server-api.md) | [Nederlands](../nl/server-api.md) | **简体中文**

`bloodstream serve` 启动原生 Blood HTTP 服务（`pkg/server`），为 **Bloodstream Download Engine (`bdle`)** GUI/PWA（`site/app/`，在线演示站：[bdle.stream/app/](https://bdle.stream/app/)）和 Manifest V3 浏览器扩展（`ext/`）提供本地接口。接口契约定义见 [design-spec.md](../../design-spec.md#8-local-server-api-contract-bloodstream-serve)。

## 启动服务

```sh
./bloodstream serve --host 127.0.0.1 --port 7474 --web-dir site --out-dir ./downloads
```

默认参数：主机 `127.0.0.1`、端口 `7474`、`--web-dir site`、`--out-dir .`。收到 `SIGINT`/`SIGTERM` 时平滑退出。

CORS 严格限制为回环地址（`http://127.0.0.1:*`、`http://localhost:*`）与浏览器扩展来源（`chrome-extension://`、`moz-extension://`），从不返回 `Access-Control-Allow-Origin: *`。非授权跨域 `POST`、`DELETE` 与 `OPTIONS` 请求返回 `403 origin_forbidden`。

API 安全限制：

- `output_template` 仅允许扁平文件名（包含 `..`、`/`、`\`、绝对路径、盘符或前导 `.`/`:` 时返回 `400 invalid_template`）。
- `/api/inspect` 与 `/api/download` 默认拦截内网、链路本地、云元数据（`169.254.169.254`）与回环目标（`400 private_host_blocked`），需显式传入 `--allow-private-ips`。

## 接口列表

### `GET /api/health`

返回服务存活状态与引擎信息（`200 OK`）：

```json
{"status":"ok","version":"0.1.16","engine":"blood","port":7474}
```

### `POST /api/inspect`

解析 `http://` 或 `https://` 媒体地址的元数据与可用格式。

请求体：

```json
{"url":"https://example.com/video-page.html"}
```

响应（`200 OK`）：序列化的 `model.MediaInfo` JSON（`id`, `title`, `uploader`, `duration`, `formats`, `subtitles`, `thumbnails`, `chapters`, `entries`, `is_playlist`）。非法 URL/JSON 返回 `400`，提取失败返回 `502`。

### `POST /api/download`

向 `--out-dir` 提交异步原生下载任务。

请求体：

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

响应（`202 Accepted`）：

```json
{"job_id":"job-1","status":"running"}
```

### `GET /api/jobs`

列出已跟踪的任务（`200 OK`）：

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

`status` 取值为 `running`、`done` 或 `failed`。

### `GET /api/jobs/{id}`

返回单个任务对象（`200 OK`），不存在则返回 `404`。

### `DELETE /api/jobs/{id}`

从任务存储中移除指定任务（`200 OK`）：

```json
{"deleted":true}
```

ID 不存在时返回 `404`。

### `POST /api/benchmark`

使用临时内部回环监听器（支持 `Range` 的 `GET /api/bench-payload/{size}`）在本地对比单连接 HTTP 与并行 Range 下载吞吐量，并在校验后立即删除 `/tmp` 临时文件。

请求体：

```json
{"size_mib":16,"connections":8,"mode":"range"}
```

响应（`200 OK`）：

```json
{"parallel_mib_s":480.2,"baseline_mib_s":54.1,"speedup":8.9,"verified_bytes":16777216}
```

## 静态路由

从 `--web-dir` 提供服务，并严格拦截路径穿越（拒绝 `..`、`\`、NUL 字节、编码后的 `%2e%2e` / `%2f` 以及前导 `//`）：

- `/` 与 `/app/*` -> `site/app/index.html` 与应用资源
- `/docs/*` -> `site/docs/index.html` 与文档资源
- `/home` -> `site/index.html`
- `/assets/*` -> 共享 CSS、JS、品牌 SVG 与图标

## 使用 `curl` 快速验证

```sh
curl -s http://127.0.0.1:7474/api/health
curl -s -X POST http://127.0.0.1:7474/api/inspect \
  -H "Content-Type: application/json" \
  -d '{"url":"https://example.com/video-page.html"}'
curl -s http://127.0.0.1:7474/api/jobs
```

完整脚本见 `examples/api-client.sh`。

## 安全提示

默认仅绑定 `127.0.0.1`。在未配置反向代理与身份认证的情况下，请勿将 `bloodstream serve` 直接暴露到公网或不可信网络。
