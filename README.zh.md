<p align="center">
  <picture>
    <source media="(prefers-color-scheme: light)" srcset="docs/assets/bloodstream-lockup-light.svg">
    <img alt="Bloodstream Download Engine" src="docs/assets/bloodstream-lockup-dark.svg" width="480">
  </picture>
</p>

<p align="center">
  <strong>用于测试与展示 Blood 编程语言 (v0.0.22) 的开放协议并行下载引擎 (Bloodstream Download Engine / bdle)。</strong>
</p>

<p align="center">
  <a href="README.md">English</a> | <a href="README.nl.md">Nederlands</a> | <strong>简体中文</strong>
</p>

<p align="center">
  <!-- @bdle:version -->`v0.1.1`<!-- /@bdle:version --> ·
  <a href="https://bdle.stream">bdle.stream</a> ·
  <a href="https://bdle.stream/docs/">交互文档</a> ·
  <a href="https://bdle.stream/app/">Web 应用</a> ·
  <a href="docs/README.md">文档索引</a> ·
  <a href="ext/README.md">浏览器扩展</a> ·
  <a href="bench/README.md">基准测试</a> ·
  <a href="SECURITY.md">安全策略</a> ·
  <a href="NOTICE">声明</a>
</p>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: light)" srcset="docs/assets/hero-stream-light.svg">
    <img alt="Bloodstream Download Engine (bdle) 并行 byte-range 下载引擎与单通道对比" src="docs/assets/hero-stream-dark.svg" width="960">
  </picture>
</p>

> [!IMPORTANT]
> **语言展示与合规声明：** Bloodstream Download Engine (`bdle`, [bdle.stream](https://bdle.stream)) 是一个独立的开源工程展示项目，旨在测试和评估 **Blood** 编程语言（`v0.0.22`）的实际性能。本项目与 Anomaly 或 `blood-lang.org` 无关。核心引擎仅实现开放 Web 协议（HTTP Byte-Range、HLS M3U8、DASH MPD、HTML5/OpenGraph/JSON-LD），严格拒绝 DRM 流且不包含任何第三方平台解析器。静态网站不会抓取、中继或存储外部媒体。用户需自行确保在本地使用符合所在地区的版权法与服务条款。详见 [NOTICE](NOTICE)。

> [!WARNING]
> **Blood `v0.0.22` 仍处于早期 pre-alpha 阶段。** 其内置 TLS 1.3 与加密实现尚未经过安全审计。遇到 TLS 1.2 站点、代理或严格证书校验时，Bloodstream 会自动或通过 `--http-backend curl` 回退到 `/usr/bin/curl`。

## 核心特性

- **Blood `v0.0.22` 语言展示：** 无运行时 VM 的原生编译、编译期所有权安全、结构化并发（`std.tasks`）与按包授权能力（`workspace.blood`）。
- **启动快 144x：** 原生二进制冷启动 `1.5 ms`，对比 `Python CLI baseline` 的 `216.0 ms`。
- **Range 下载快 9.8x：** 8 路并行连接达到 `497.4 MiB/s`，对比 `Single-stream HTTP` 的 `50.6 MiB/s`。
- **HLS 并行快 5.9x：** 32 分片（`-N 8`）达到 `70.2 MiB/s`，对比 `Sequential HLS` 的 `12.0 MiB/s`。
- **精简纯 Blood 工作区：** `20,248` 行 Blood 代码，共 `53` 个 `.blood` 文件，编译产物 `9.6 MiB`（`137/137` 单元测试通过）。
- **100% 开放协议 + 本地插件钩子：** 支持断点续传的并行 byte-range HTTP、内置 FIPS-197 AES-128-CBC 解密的 HLS M3U8、基于 `pkg/xml` 的 DASH MPD、Generic HTML5/OpenGraph/JSON-LD 发现，以及可选本地可执行文件钩子（`--plugin PATH`，stdout 输出 JSON，拒绝远程 URL 与 DRM）。
- **严格拒绝 DRM：** 任何标记为 `is_drm` 的格式一律拒绝，即使通过精确格式 ID 指定也不例外。
- **加固的本地服务（`bloodstream serve`）：** 仅允许回环与扩展 CORS（非授权来源返回 `403 origin_forbidden`）、扁平 `output_template` 约束（`400 invalid_template`）、默认内网 IP SSRF 防护（`400 private_host_blocked`，可通过 `--allow-private-ips` 开启）及 `POST /api/benchmark` 本地回环基准测试。
- **全自托管 WebGL2 展示与生态：** 零外部 CDN（自托管 `.woff2` 字体）、基于 GLSL 300 es WebGL2 的分屏媒体实验室（通过 File API 与 WebCrypto SHA-256 纯本地分析文件）、交互文档门户、可安装 GUI/PWA 及 MV3 浏览器扩展，支持 English、Nederlands 与 简体中文。

## 基准测试

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: light)" srcset="docs/assets/bench-compare-light.svg">
    <img alt="Bloodstream 与中性基线的性能对比" src="docs/assets/bench-compare-dark.svg" width="960">
  </picture>
</p>

本地测试环境：Linux x86-64（WSL2），Blood `v0.0.22` + Clang `21.1.8`。通过 `bench/run.py` 或浏览器直接请求 `POST http://127.0.0.1:7474/api/benchmark` 复现。

| 指标 | `bloodstream` | 基线 | 加速比 |
|---|---:|---:|---:|
| `--version` 冷启动（10 次中位数） | **1.5 ms** | `Python CLI baseline`: 216.0 ms | **144x** |
| `--help` 冷启动（10 次中位数） | **1.5 ms** | `Python CLI baseline`: 216.7 ms | **144x** |
| 50 MiB 本地 Range 下载（8 连接） | **101 ms (497.4 MiB/s)** | `Single-stream HTTP`: 989 ms (50.6 MiB/s) | **9.8x** |
| 32 分片 HLS，16 MiB（`-N 8`） | **228 ms (70.2 MiB/s)** | `Sequential HLS`: 1334 ms (12.0 MiB/s) | **5.9x** |
| 原生二进制体积 | **9.6 MiB** | 单一可执行文件 | - |
| 代码规模 | **20,248 Blood LOC (53 files)** | 纯 Blood 工作区 | - |

完整方法与说明见 [docs/guide/zh/benchmarks.md](docs/guide/zh/benchmarks.md)。

## 快速开始

### 1. 构建 CLI

需要 [Blood](https://github.com/anomalyco/blood) `0.0.22`（`~/.blood/bin/blood`）、Clang 16+ 与 `lld`。可选依赖：`ffmpeg`/`ffprobe`、`curl`。

```sh
export PATH="$HOME/.blood/bin:$PATH"
blood check
blood lint
blood test
blood build bloodstream.main -o ./bloodstream
```

也可直接通过 `./run.sh [args...]`（Linux/WSL）或 `start.bat [args...]`（Windows）启动。

```sh
# 检查开放 HLS 清单或 HTML5 媒体页面
./bloodstream -F "https://stream.example.org/hls/master.m3u8"
./bloodstream -j "https://media.example.org/watch.html"

# 下载最高 1080p MP4 与音轨并用 ffmpeg 合并
./bloodstream -f "bv*[height<=1080][ext=mp4]+ba/b" --merge-output-format mp4 "<url>"

# 并行 Range 与分片下载，并指定输出模板
./bloodstream --connections 8 -N 8 -o "%(title)s [%(id)s].%(ext)s" "<url>"

# 调用本地可执行插件（拒绝远程 URL）
./bloodstream -j --plugin ./my-local-plugin "https://media.example.org/item"

# 提取 MP3 音频并写入元数据与章节
./bloodstream -x --audio-format mp3 --embed-metadata --embed-chapters "<url>"

# 指定 curl 后端、代理或允许本地回环测试
./bloodstream --http-backend curl --proxy http://127.0.0.1:8080 "<url>"
./bloodstream --allow-private-ips "http://127.0.0.1:8000/sample.mp4"
```

### 2. 本地服务与 GUI/PWA

启动加固的内置 Blood HTTP 服务（默认绑定 `127.0.0.1:7474`）：

```sh
./bloodstream serve --port 7474 --web-dir site --out-dir ./downloads
```

访问地址（亦可直接访问静态在线展示站 [https://bdle.stream](https://bdle.stream)）：
- 项目主页与 WebGL2 分屏实验室：`http://127.0.0.1:7474/home`
- Web 应用 / PWA：`http://127.0.0.1:7474/app/`（未启动服务时支持离线演示模式）
- 交互文档门户：`http://127.0.0.1:7474/docs/`
- 健康检查：`http://127.0.0.1:7474/api/health`
- 回环基准端点：`POST http://127.0.0.1:7474/api/benchmark`

### 3. 浏览器扩展（MV3）

在 Chrome、Edge、Brave（打开 `chrome://extensions` 开发者模式）或 Firefox（`about:debugging`）中以解压模式加载 `ext/`。扩展仅在当前标签页检测 `<video>`、`<audio>`、`<source>`、OpenGraph 标签与内联 `.m3u8`/`.mpd` 清单，并仅发送至本地 `http://127.0.0.1:7474` 守护进程。详见 [docs/guide/zh/extension.md](docs/guide/zh/extension.md)。

## 架构总览

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: light)" srcset="docs/assets/architecture-light.svg">
    <img alt="Bloodstream 架构流程：从 CLI、服务、PWA 与扩展经过开放协议路由、混合传输、并行下载器到 FFmpeg 流水线" src="docs/assets/architecture-dark.svg" width="960">
  </picture>
</p>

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

其余目录：`site/`（WebGL2 主页与分屏实验室、交互文档、GUI/PWA、自托管 `.woff2` 字体）、`ext/`（MV3 扩展）、`bench/`（基准脚本）、`examples/`（配置与 API 示例）、`docs/`（文档指南、[design-spec.md](docs/design-spec.md)、[decisions.md](docs/decisions.md)）。

## 文档导航

完整索引见 [docs/README.md](docs/README.md)：

- [快速入门](docs/guide/zh/getting-started.md)
- [CLI 参考](docs/guide/zh/cli.md)
- [格式与输出模板](docs/guide/zh/formats.md)
- [架构说明](docs/guide/zh/architecture.md)
- [Server API](docs/guide/zh/server-api.md)
- [浏览器扩展](docs/guide/zh/extension.md)
- [基准测试](docs/guide/zh/benchmarks.md)

## 安全与许可

`bloodstream serve` 默认仅监听 `127.0.0.1`，将 CORS 限制为回环与浏览器扩展来源，将 `output_template` 限制为扁平文件名，默认阻止内网/回环目标（可通过 `--allow-private-ips` 开启），并拒绝静态路径穿越请求。详见 [SECURITY.md](SECURITY.md)、[LICENSE](LICENSE) 与 [NOTICE](NOTICE)。

<p><img src="docs/assets/ai-hoort-erbij.svg" alt="AI Hoort Erbij" width="22" height="26" align="absmiddle"> &nbsp;© 2026 <strong>AI Hoort Erbij</strong> · MIT License · <a href="https://bdle.stream">bdle.stream</a></p>
