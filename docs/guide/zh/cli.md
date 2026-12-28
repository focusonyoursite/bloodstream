# CLI 参考

[文档](../../README.md) · [English](../en/cli.md) | [Nederlands](../nl/cli.md) | **简体中文**

以下参数均来自 `pkg/cli/args.blood`。

## 用法

```sh
bloodstream [OPTIONS] URL [URL...]
bloodstream serve [--host 127.0.0.1] [--port 7474] [--web-dir site] [--out-dir DIR]
```

当 URL 以 `-` 开头时，使用 `--` 终止选项解析。短布尔选项可合并（如 `-qs`），带值长选项支持 `--flag=value`。

## 服务模式

| 参数 | 默认值 | 说明 |
|---|---|---|
| `serve` | 关闭 | 启动本地 HTTP API 与静态 Web 应用服务 |
| `--host ADDR` | `127.0.0.1` | serve 模式监听地址 |
| `--port PORT` | `7474` | serve 模式端口（`1`-`65535`） |
| `--web-dir DIR` | `site` | `/`, `/app/*`, `/docs/*`, `/assets/*` 静态根目录 |
| `--out-dir DIR` | `.` | API 下载任务的默认输出目录 |

## 通用选项

| 参数 | 说明 |
|---|---|
| `-h`, `--help` | 显示帮助并退出 |
| `--version` | 输出版本（<!-- @bdle:version -->`0.1.19`<!-- /@bdle:version -->）并退出 |
| `-q`, `--quiet` | 静默模式，抑制普通提示 |
| `-v`, `--verbose` | 在 stderr 输出详细路由与调试日志 |
| `--no-progress` | 关闭 ANSI 回车进度条 |
| `--no-color` | 关闭 ANSI 颜色 |

## 格式选择与转换

| 参数 | 说明 |
|---|---|
| `-f`, `--format SPEC` | 格式选择 DSL 表达式（详见 [formats.md](formats.md)） |
| `-S`, `--format-sort KEYS` | 逗号分隔的排序字段（`res,fps,ext,size,br,vbr,abr,codec,proto,+field`） |
| `-F`, `--list-formats` | 打印对齐的格式列表 |
| `-x`, `--extract-audio` | 提取音轨 |
| `--audio-format FMT` | 目标音频格式（`best`, `mp3`, `m4a`, `opus`, `flac`, `wav`） |
| `--audio-quality QUAL` | 音频质量（`0` 最高至 `10` 最低，或指定码率） |
| `--merge-output-format FMT` | 音视频合并容器（`mp4`, `mkv`, `webm`） |
| `--remux-video FMT` | 无重编码重封装至目标容器 |
| `--recode-video FMT` | 重新编码为目标格式 |

## 输出与文件

| 参数 | 默认值 | 说明 |
|---|---|---|
| `-o`, `--output TEMPLATE` | `%(title)s [%(id)s].%(ext)s` | 输出文件名模板 |
| `-P`, `--paths [TYPE:]PATH` | 当前目录 | 基础目录或类型化路径（`home:DIR`, `temp:DIR`） |
| `--force-overwrites` | 关闭 | 覆盖已存在文件 |
| `--no-overwrites` | 关闭 | 目标已存在时跳过下载 |

## 模拟与信息输出

| 参数 | 说明 |
|---|---|
| `-s`, `--simulate` | 仅模拟，不下载或写入媒体文件 |
| `--skip-download` | 跳过媒体流下载 |
| `-j`, `--dump-json` | 输出 `model.MediaInfo` JSON |
| `-J`, `--dump-single-json` | 为媒体或播放列表输出单个 JSON 对象 |
| `-g`, `--get-url` | 输出解析后的直链 URL |
| `-e`, `--get-title` | 输出标题 |
| `--get-id` | 输出媒体 ID |
| `--get-filename` | 输出解析后的目标文件名 |
| `--print TEMPLATE` | 输出字段值或展开后的模板 |

## 网络与性能

| 参数 | 默认值 | 说明 |
|---|---|---|
| `-N`, `--concurrent-fragments N` | `8` | HLS/DASH 并发分片数 |
| `--connections N`, `--http-connections N` | `4` | 并行 HTTP Range 连接数（文件 >= `2 MiB` 时启用） |
| `--http-chunk-size SIZE` | `0`（最小 `512 KiB`） | Range 最小分块大小（如 `10M`, `512K`） |
| `-r`, `--limit-rate RATE` | 不限 | 限速（如 `2M`, `500K`） |
| `-c`, `--continue` | 开启 | 续传 `.part` 与分片文件 |
| `--no-continue` | 关闭 | 不续传，重新下载 |
| `-R`, `--retries N` | `5` | 重试次数或 `infinite` / `inf` |
| `--http-backend NAME` | `auto` | 传输后端：`auto`, `blood`, `curl` |
| `--plugin PATH` | 无 | 本地可执行插件路径（stdout 输出 JSON；拒绝远程 URL 与 DRM） |
| `--allow-private-ips` | 关闭 | 允许本地测试访问回环与 RFC 1918 地址（默认拦截） |

## 认证、Header 与代理

| 参数 | 说明 |
|---|---|
| `--cookies FILE` | 读取 Netscape `cookies.txt`（保留 `#HttpOnly_`） |
| `--cookies-from-browser B` | 从 `firefox`, `librewolf`, `zen`, `chrome`, `chromium`, `brave`, `edge` SQLite 读取 cookies |
| `--proxy URL` | HTTP/SOCKS 代理地址（通过 `curl` 执行） |
| `--user-agent UA` | 自定义 `User-Agent` |
| `--referer URL` | 自定义 `Referer` |
| `--add-header NAME:VALUE` | 添加或替换 HTTP 请求头 |

## 播放列表

| 参数 | 说明 |
|---|---|
| `--no-playlist` | 遇到播放列表链接时仅下载单个视频 |
| `--yes-playlist` | 下载整个播放列表 |
| `--playlist-items SPEC` | 从 1 开始的选择表达式（如 `1,3-5,7`，支持反向范围 `5-2`） |

## 字幕与元数据

| 参数 | 说明 |
|---|---|
| `--write-subs` | 保存字幕文件到磁盘 |
| `--write-auto-subs` | 保存自动生成的字幕 |
| `--sub-langs LANGS` | 逗号分隔的语言标签、通配符（`*`, `?`）、`prefix.*` 或 `all` |
| `--sub-format FMT` | 首选字幕格式（默认：`vtt`） |
| `--embed-subs` | 将字幕嵌入容器（`mp4`, `mkv`, `webm`） |
| `--embed-thumbnail` | 将封面嵌入输出文件（`mp4`, `m4a`, `m4v`, `mp3`, `mkv`, `flac`） |
| `--embed-metadata` | 嵌入元数据标签 |
| `--embed-chapters` | 嵌入章节信息 |
| `--write-thumbnail` | 保存最佳缩略图 |
| `--write-info-json` | 输出 `<stem>.info.json` |
