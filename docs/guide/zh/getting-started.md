# 快速入门

[文档](../../README.md) · [English](../en/getting-started.md) | [Nederlands](../nl/getting-started.md) | **简体中文**

使用 Blood `0.0.22` 工具链从源码构建并运行 **Bloodstream Download Engine (`bdle`)**。在线展示站：[bdle.stream](https://bdle.stream)。

## 环境要求

- **必需：** Blood `0.0.22`（`~/.blood/bin/blood`）、Clang 16+、`lld`
- **可选：** `ffmpeg` / `ffprobe`（混流、音频提取、重封装/转码、元数据/章节/字幕）、`/usr/bin/curl`（TLS 1.2 与代理回退）

## 构建与验证

```sh
export PATH="$HOME/.blood/bin:$PATH"
blood check
blood lint
blood test
blood build bloodstream.main -o ./bloodstream
```

编译生成的根二进制大小为 `9.6 MiB`，已通过 `.gitignore` 中的 `/bloodstream` 忽略，同时保持 `apps/bloodstream/` 处于版本控制中。

## 启动脚本

- **Linux / WSL2：** `./run.sh [args...]`（二进制不存在时自动构建）
- **Windows：** `start.bat [args...]`（转发至 WSL2 的 `run.sh`）

```sh
./bloodstream --version
./bloodstream --help
```

`--version` 与 `--help` 在 `apps/bloodstream/main.blood` 中走快速路径，跳过配置和 cookies 加载，冷启动中位数仅 `1.5 ms`。

## 常用示例

```sh
# 仅列出可用格式（开放 HLS 清单或 HTML5 页面）
./bloodstream -F "https://stream.example.org/hls/master.m3u8"
./bloodstream -j "https://media.example.org/watch.html"

# 下载最高 1080p MP4 与最佳音轨并合并为 MP4
./bloodstream -f "bv*[height<=1080][ext=mp4]+ba/b" --merge-output-format mp4 "<url>"

# 并行 Range 与分片下载
./bloodstream --connections 8 -N 8 -o "%(title)s [%(id)s].%(ext)s" "<url>"

# 提取 MP3 音频并嵌入元数据与章节
./bloodstream -x --audio-format mp3 --embed-metadata --embed-chapters "<url>"

# 启动本地 HTTP 服务与 GUI/PWA
./bloodstream serve --port 7474 --web-dir site --out-dir ./downloads
```

## 配置文件

Bloodstream 在解析 CLI 参数之前会加载 `$XDG_CONFIG_HOME/bloodstream/config` 或 `~/.config/bloodstream/config`。支持 `#` 注释与单/双引号。

```text
# ~/.config/bloodstream/config
--connections 8
-N 8
--merge-output-format mp4
-o "%(title)s [%(id)s].%(ext)s"
```

命令行参数会覆盖配置文件中的默认值。示例见 `examples/bloodstream.conf`。

## TLS 与运行说明

Blood `v0.0.22` 内置的 TLS 1.3 仍处于早期 pre-alpha 阶段，尚未经过正式安全审计。面对严格 TLS 1.2 站点、代理或不可信网络时，请使用 `--http-backend curl`。
