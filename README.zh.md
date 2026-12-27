<p align="center">
  <picture>
    <source media="(prefers-color-scheme: light)" srcset="docs/assets/bloodstream-lockup-light.svg">
    <img alt="Bloodstream Download Engine" src="docs/assets/bloodstream-lockup-dark.svg" width="460">
  </picture>
</p>

<p align="center">
  <strong>用于测试与展示 Blood 编程语言 (v0.0.22) 的开放协议并行下载引擎 (Bloodstream Download Engine / bdle)。</strong>
</p>

<p align="center">
  <a href="https://github.com/focusonyoursite/bloodstream/stargazers">
    <picture>
      <source media="(prefers-color-scheme: light)" srcset="https://bdle.stream/api/stars?format=svg&amp;variant=repo&amp;theme=light&amp;lang=zh">
      <img alt="在 GitHub 为 Bloodstream 点亮 Star" src="https://bdle.stream/api/stars?format=svg&amp;variant=repo&amp;theme=dark&amp;lang=zh" height="34">
    </picture>
  </a>
</p>

<p align="center">
  <sub>点击 GitHub 右上角 <strong>★ Star</strong> 即可收藏本项目。</sub>
</p>

<p align="center">
  <a href="README.md">English</a> | <a href="README.nl.md">Nederlands</a> | <strong>简体中文</strong>
</p>

<p align="center">
  <code><!-- @bdle:version -->v0.1.9<!-- /@bdle:version --></code> ·
  <a href="https://bdle.stream">bdle.stream</a> ·
  <a href="https://bdle.stream/#lab">分屏实验室</a> ·
  <a href="https://bdle.stream/docs/">文档</a> ·
  <a href="https://bdle.stream/app/">Web 应用</a> ·
  <a href="ext/README.md">浏览器扩展</a> ·
  <a href="SECURITY.md">安全策略</a> ·
  <a href="NOTICE">声明</a>
</p>

<p align="center">
  <picture>
    <source media="(prefers-reduced-motion: reduce) and (prefers-color-scheme: dark)" srcset="docs/assets/hero-stream-static-dark.webp">
    <source media="(prefers-reduced-motion: reduce)" srcset="docs/assets/hero-stream-static-light.webp">
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/hero-stream-dark.webp">
    <img alt="Bloodstream 暗黑法医提取微缩场景：沉重网页在液压机下被压扁提取，经 8 路并行猩红管道高速传输，最终输出纯净独立视频卡片" src="docs/assets/hero-stream-light.webp" width="960">
  </picture>
</p>

<p align="center">
  <picture>
    <source media="(prefers-reduced-motion: reduce) and (prefers-color-scheme: dark)" srcset="docs/assets/usp-problem-solution-static-dark.webp">
    <source media="(prefers-reduced-motion: reduce)" srcset="docs/assets/usp-problem-solution-static-light.webp">
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/usp-problem-solution-dark.webp">
    <img alt="Bloodstream 问题与方案核心优势：启动快 144 倍（1.5 ms vs 216.0 ms）、并行 Range 快 9.8 倍（497.4 MiB/s）、零云端仅开放协议并严格拒绝 DRM、单一二进制驱动 CLI / 守护进程 / PWA / MV3 扩展" src="docs/assets/usp-problem-solution-light.webp" width="960">
  </picture>
</p>

## 支持的媒体类型

| 类别 | 示例 | 支持状态 |
|---|---|---|
| **开放协议** | HTTP/HTTPS Byte-Range（`MP4`、`WebM`、`MKV`、`MP3`、`Opus`、`FLAC`）、HLS `.m3u8`（FIPS-197 AES-128-CBC）、DASH `.mpd`（`pkg/xml`）、HTML5 `<video>`/`<audio>`/WebVTT、OpenGraph/JSON-LD、RSS 播客、PeerTube | 内置 |
| **闭源或鉴权来源** | 闭源视频与社交平台（如 YouTube、Vimeo、Twitch、TikTok、X）、内部 CMS、签名 CDN API | 本地 [`--plugin PATH`](https://bdle.stream/docs/#plugins) |
| **DRM 保护流** | Widevine、FairPlay、PlayReady（任何标记 `is_drm: true` 的格式） | 一律拒绝 |

开放协议之外的非 DRM 来源可通过 `--plugin PATH` 在本地接入：由用户提供向 stdout 输出 `model.MediaInfo` JSON 的本地可执行程序（无 shell、15 秒超时、拒绝远程 URL）。详见[本地插件指南](https://bdle.stream/docs/#plugins)。

## 基准测试

本地测试环境：Linux x86-64（WSL2），Blood `v0.0.22` + Clang `21.1.8`（10 次中位数）。通过 `python3 bench/run.py` 或浏览器请求 `POST http://127.0.0.1:7474/api/benchmark` 复现。

| 指标 | `bloodstream` | 基线 | 加速比 |
|---|---:|---:|---:|
| `--version` 冷启动（10 次中位数） | **1.5 ms** | `Python CLI baseline`: 216.0 ms | **144x** |
| `--help` 冷启动（10 次中位数） | **1.5 ms** | `Python CLI baseline`: 216.7 ms | **144x** |
| 50 MiB 本地 Range 下载（8 连接） | **101 ms (497.4 MiB/s)** | `Single-stream HTTP`: 989 ms (50.6 MiB/s) | **9.8x** |
| 32 分片 HLS，16 MiB（`-N 8`） | **228 ms (70.2 MiB/s)** | `Sequential HLS`: 1334 ms (12.0 MiB/s) | **5.9x** |
| 原生二进制体积 | **9.6 MiB** | 单一可执行文件 | - |
| 代码规模 | **20,248 Blood LOC (53 files)** | 纯 Blood（`138/138` 测试通过） | - |

完整方法与说明见 [docs/guide/zh/benchmarks.md](docs/guide/zh/benchmarks.md)。

## 快速开始

### 1. 构建 CLI

需要 [Blood](https://github.com/anomalyco/blood) `0.0.22`（`~/.blood/bin/blood`）、Clang 16+ 与 `lld`。可选依赖：`ffmpeg`/`ffprobe`、`curl`。

```sh
export PATH="$HOME/.blood/bin:$PATH"
blood check && blood lint && blood test
blood build bloodstream.main -o ./bloodstream
```

通过 `./run.sh [args...]`（Linux/WSL）或 `start.bat [args...]`（Windows）启动。

```sh
# 检查开放 HLS 清单或 HTML5 媒体页面
./bloodstream -F "https://stream.example.org/hls/master.m3u8"
./bloodstream -j "https://media.example.org/watch.html"

# 并行 Range 与分片下载
./bloodstream --connections 8 -N 8 -o "%(title)s [%(id)s].%(ext)s" "<url>"

# 下载最高 1080p MP4 与音轨并用 ffmpeg 合并
./bloodstream -f "bv*[height<=1080][ext=mp4]+ba/b" --merge-output-format mp4 "<url>"

# 调用本地可执行插件（JSON stdout，拒绝远程 URL）
./bloodstream -j --plugin ./my-resolver.py "https://media.example.org/item"

# 提取 MP3 音频并写入元数据与章节
./bloodstream -x --audio-format mp3 --embed-metadata --embed-chapters "<url>"
```

### 2. 本地服务与 GUI/PWA

```sh
./bloodstream serve --port 7474 --web-dir site --out-dir ./downloads
```

- WebGL2 分屏实验室：`http://127.0.0.1:7474/`（公开在线展示：[bdle.stream](https://bdle.stream)）
- Web 应用 / PWA：`http://127.0.0.1:7474/app/`（支持离线演示模式）
- 交互文档门户：`http://127.0.0.1:7474/docs/`
- 健康检查与回环基准：`GET /api/health` · `POST /api/benchmark`

### 3. 浏览器扩展（MV3）

在 Chrome、Edge 或 Brave 中解压加载 `ext/`，或运行 `./ext/build-firefox.sh` 加载至 Firefox。如需在空闲端口 `7474–7489` 自动启动守护进程，在仓库根目录执行一次：

```sh
./ext/install-native-host.sh <chrome-extension-id>
```

详见 [ext/README.md](ext/README.md) · [docs/guide/zh/extension.md](docs/guide/zh/extension.md)。

## 架构总览

架构流程图与分层说明见 [docs/guide/zh/architecture.md](docs/guide/zh/architecture.md)。

| 模块 | 职责 |
|---|---|
| `pkg/model` | 共享数据结构、`AppError`、`HttpTransport` 与 `ProgressSink` 服务、URL/Header 工具 |
| `pkg/net` | `BloodLayer`（`pkg/http`）、`CurlLayer`、`HybridLayer`、内容解压、Netscape 与 `bsqlite` cookies、SSRF 防护 |
| `pkg/download` | 并行 byte-range HTTP、HLS（M3U8 + FIPS-197 AES-128-CBC）、DASH（MPD/`pkg/xml`）、ANSI 进度条 |
| `pkg/extract_core` | 开放协议路由（直链 HTTP、HLS、DASH）、Generic HTML5/OpenGraph/JSON-LD 解析、本地 `--plugin PATH` 钩子 |
| `pkg/postproc` | `ffmpeg`/`ffprobe` 合并、音频提取、重封装/转码、字幕（WebVTT 转 SRT）、元数据、章节、封面 |
| `pkg/cli` | CLI 参数解析、配置加载、格式选择 DSL（`-f`、`-S`，严格拒绝 DRM）、输出模板（`-o`）、`-F`/`-j`/`--print` |
| `pkg/server` | 加固的 `bloodstream serve` HTTP API、回环 CORS、扁平 `output_template`、SSRF 防护、`/api/benchmark`、静态服务 |
| `apps/bloodstream` | 原生 CLI 与服务入口（`bloodstream.main`） |

## 文档导航

完整索引见 [docs/README.md](docs/README.md)：[快速入门](docs/guide/zh/getting-started.md) · [CLI](docs/guide/zh/cli.md) · [格式与模板](docs/guide/zh/formats.md) · [架构](docs/guide/zh/architecture.md) · [Server API](docs/guide/zh/server-api.md) · [扩展](docs/guide/zh/extension.md) · [基准](docs/guide/zh/benchmarks.md)。

## 安全与许可

`bloodstream serve` 默认仅监听 `127.0.0.1`，将 CORS 限制为回环与浏览器扩展来源，将 `output_template` 限制为扁平文件名，默认阻止内网/回环目标（可通过 `--allow-private-ips` 开启），并拒绝静态路径穿越请求。详见 [SECURITY.md](SECURITY.md)、[LICENSE](LICENSE) 与 [NOTICE](NOTICE)。

<p><sub><strong>语言展示与合规声明：</strong> Bloodstream Download Engine（<code>bdle</code>，<a href="https://bdle.stream">bdle.stream</a>）是一个独立的开源工程展示项目，旨在测试和评估 <strong>Blood</strong> 编程语言（<code>v0.0.22</code>）的实际性能。本项目与 Anomaly 或 <code>blood-lang.org</code> 无关。核心引擎仅实现开放 Web 协议，严格拒绝 DRM 流且不包含任何第三方平台解析器。静态网站不会抓取、中继或存储外部媒体。用户需自行遵守版权法与服务条款。详见 <a href="NOTICE">NOTICE</a>。</sub></p>

<p><sub><strong>Pre-alpha TLS 警告：</strong> Blood <code>v0.0.22</code> 仍处于早期 pre-alpha 阶段。其内置 TLS 1.3 与加密实现尚未经过安全审计。遇到 TLS 1.2 站点、代理或严格证书校验时，Bloodstream 会自动或通过 <code>--http-backend curl</code> 回退到 <code>/usr/bin/curl</code>。</sub></p>

<p align="center">
  <a href="https://github.com/focusonyoursite/bloodstream/stargazers">
    <picture>
      <source media="(prefers-color-scheme: light)" srcset="https://bdle.stream/api/stars?format=svg&amp;variant=repo&amp;theme=light&amp;lang=zh">
      <img alt="在 GitHub 为 Bloodstream 点亮 Star" src="https://bdle.stream/api/stars?format=svg&amp;variant=repo&amp;theme=dark&amp;lang=zh" height="34">
    </picture>
  </a>
</p>

<p align="center"><img src="docs/assets/ai-hoort-erbij.svg" alt="AI Hoort Erbij" width="22" height="26" align="absmiddle"> &nbsp;© 2026 <strong>AI Hoort Erbij</strong> · MIT 协议 · <a href="https://bdle.stream">bdle.stream</a></p>
