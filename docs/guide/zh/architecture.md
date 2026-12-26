# 架构说明

[文档](../../README.md) · [English](../en/architecture.md) | [Nederlands](../nl/architecture.md) | **简体中文**

Bloodstream 是基于 Blood `v0.0.22` 的模块化工作区，按 package 显式授予能力权限，无运行时垃圾回收器。

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: light)" srcset="../../assets/architecture-light.svg">
    <img alt="Bloodstream 架构流程" src="../../assets/architecture-dark.svg" width="960">
  </picture>
</p>

## 工作区模块

| Package | 职责 | 关键导出与模块 |
|---|---|---|
| `pkg/model` | 核心契约 | `MediaInfo`, `Format`, `DownloadOptions`, `AppError`, `HttpTransport`, `ProgressSink`, URL/Header 工具 |
| `pkg/net` | 混合 HTTP 层 | `BloodLayer`, `CurlLayer`, `HybridLayer`, `NetConfig`, `CookieJar`, SSRF 防护、`gzip`/`deflate`/`br`/`zstd` 解压 |
| `pkg/download` | 下载引擎 | `download_format`, `download_http`（`plan_ranges`）, `download_hls`（AES-128-CBC）, `download_dash`, `ProgressSink.Terminal` |
| `pkg/extract_core` | 开放协议路由与本地插件 | `route_url`, 直链 HTTP/HLS/DASH 路由、Generic HTML5/OpenGraph/JSON-LD 解析、本地 `--plugin PATH` 钩子 |
| `pkg/postproc` | 后处理流水线 | `run_postprocessors`, `ffmpeg`/`ffprobe` 合并/提取/重封装/转码、字幕（WebVTT 转 SRT）、元数据/章节/封面 |
| `pkg/cli` | CLI 层 | `parse_args`, `load_config_args`, `select_formats`（严格拒绝 DRM）, `expand_template`, `format_table`, `format_json` |
| `pkg/server` | 加固的本地 HTTP 服务 | `ServerConfig`, `serve`, 回环 CORS、扁平 `output_template`、SSRF 防护、`/api/benchmark`、静态文件服务、`JobStore` |
| `apps/bloodstream` | 可执行入口 | `main` 快速路径、`extract_url`, `process_url`, `build_net_config`, `run_all` |

## 能力授权（Grants）

`workspace.blood` 显式限定底层能力：

- `http` / `schedule`: `.Clock`
- `http` / `tls`: `.Fs`
- `http` / `tls.io`: `.Fs`, `.Net`

副作用通过 Blood 的 `provide { ... }` 层注入（`net.HybridLayer`, `download.ProgressSink.TerminalWith`），因此单元测试可直接运行在 `std.sys.MemFs`、模拟 HTTP 传输与 `std.tasks.Tasks.Deterministic` 上。

## 请求与下载流程

1. **CLI / 配置（`pkg/cli`）：** `--version` 与 `--help` 绕过配置与 cookies 加载（冷启动 `1.5 ms`）。其余情况下将配置文件参数与 CLI 参数合并为 `model.DownloadOptions`。
2. **开放协议路由（`pkg/extract_core/router.blood`）：** 直接分派直链媒体、HLS M3U8、DASH MPD 与 Generic HTML5/OpenGraph/JSON-LD 页面。指定 `--plugin PATH` 时，校验本地可执行路径（拒绝远程 URL），从 stdout 解析 `MediaInfo` JSON 并拒绝 DRM 条目。
3. **混合传输（`pkg/net/hybrid_transport.blood`）：** 默认走 Blood `pkg/http`（HTTP/1.1 + HTTP/2 连接池、`gzip`/`deflate`/`br`/`zstd` 解压、Netscape 与 `bsqlite` cookies），并内置 SSRF 防护，除非传入 `--allow-private-ips` 否则拦截内网/回环目标。在以下场景自动回退到 `/usr/bin/curl`：
   - 指定了 `--http-backend curl` 或 `--proxy`
   - `BloodTransport` 遇到 TLS 握手或 TLS 1.2 错误（`TlsFallbackNeeded`）
4. **并行下载器（`pkg/download`）：**
   - **HTTP Range（`http_dl.blood`）：** 通过 `HEAD`（或 `Range: bytes=0-0` GET）探测大小与断点支持。满足支持 Range、体积 >= `2 MiB` 且 `--connections > 1` 时，按最小 `512 KiB`（或 `--http-chunk-size`）拆分为 `.part-N` 并通过 `std.tasks` 并发下载、重试、拼接并清理临时文件。
   - **HLS（`hls.blood`）：** 零正则 M3U8 主/媒体播放列表解析器，支持 `#EXT-X-MAP`、`#EXT-X-BYTERANGE`、`#EXT-X-MEDIA-SEQUENCE` 与 `#EXT-X-KEY:METHOD=AES-128`。内置通过 NIST FIPS-197 Appendix B 校验的 AES-128-CBC 解密与 PKCS#7 去填充。
   - **DASH（`dash.blood`）：** 基于 `pkg/xml` 的 MPD 解析器，支持 `SegmentTemplate`、`SegmentTimeline`、`SegmentList`、`SegmentBase` 与 `-N` 并发分片下载。
5. **后处理（`pkg/postproc`）：** 完成混流、音频提取、重封装/转码、字幕下载转换与嵌入、元数据/章节/封面写入及 `.info.json` 导出，并在最终阶段重命名消除临时 `.f<id>` 后缀。

## 生态组件

- `site/`：静态主页（`index.html`）、交互文档门户（`site/docs/`）与可安装 GUI/PWA（`site/app/`），托管于 [https://bdle.stream](https://bdle.stream)，共享冻结设计令牌（`site/assets/tokens.css`, `site/assets/theme-lang.js`）。
- `ext/`：Manifest V3 浏览器扩展，直连 `bloodstream serve`，离线时支持复制 CLI 命令或打开 Web 应用。
- `bench/` 与 `examples/`：基准脚本与配置/API 示例。
