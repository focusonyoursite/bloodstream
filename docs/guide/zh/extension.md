# 浏览器扩展（MV3）

[文档](../../README.md) · [English](../en/extension.md) | [Nederlands](../nl/extension.md) | **简体中文**

`ext/` 中的 Manifest V3 扩展用于检测当前标签页中的媒体资源，并一键发送至本地 **Bloodstream Download Engine (`bdle`)** 守护进程（`bloodstream serve`）、复制 CLI 命令或打开 GUI/PWA。网站：[bdle.stream](https://bdle.stream)。

## 功能特性

- 自动扫描页面内的 `<video>`、`<audio>`、`<source>` 与内联 `.m3u8` / `.mpd` 链接。
- 发现媒体后在扩展图标角标显示数量。
- 为页面、链接、视频和音频元素添加 `"Send to Bloodstream"` 右键菜单项。
- 紧凑 `360px` 弹窗：预设格式（`Best`, `1080p`, `MP3`, `Opus`）、连接数（`1`-`16`）与 HTTP 后端（`Auto`, `Blood`, `Curl`）。
- 即使本地服务未启动，仍可使用 `Copy CLI command` 与 `Open Web App`（`<daemon>/app/?url=<encoded>`）。
- 支持 Dark（默认）/ Light 主题及 English、Nederlands、简体中文（`_locales/{en,nl,zh_CN}/messages.json`）。

## 权限说明

在 `ext/manifest.json` 中声明：

- `activeTab`, `contextMenus`, `storage`, `clipboardWrite`, `scripting`
- `host_permissions`: `http://127.0.0.1/*`, `http://localhost/*`

无远程脚本、无内联脚本、无统计上报。

## 解压加载安装

### Chrome / Edge / Brave

1. 若需直接下发任务，先启动服务：`./bloodstream serve --port 7474`
2. 打开 `chrome://extensions`（或 `edge://extensions`, `brave://extensions`）。
3. 启用 **Developer mode**（开发者模式）。
4. 点击 **Load unpacked**（加载已解压的扩展程序），选择 `ext/` 目录。

### Firefox

1. 运行 `./ext/build-firefox.sh`。
2. 打开 `about:debugging#/runtime/this-firefox`。
3. 点击 **Load Temporary Add-on...**（临时载入附加组件）。
4. 选择 `ext/dist-firefox/manifest.json`（使用包含 `background.scripts` 与 `browser_specific_settings.gecko` 的 `manifest.firefox.json`）。

## 配置选项

在扩展选项页（`ext/options.html`）可配置：

- 服务地址（默认：`http://127.0.0.1:7474`）
- 默认格式预设（`Best`, `1080p`, `MP3`, `Opus`）
- 默认 HTTP 连接数与并发分片数
- 默认 HTTP 后端（`auto`, `blood`, `curl`）
- 输出文件名模板
- 语言（`en`, `nl`, `zh`）与主题（`dark`, `light`）

所有设置均保存在本地 `chrome.storage.local` 中。

## 常见问题

- **服务指示灯显示离线：** 确认 `./bloodstream serve` 已在对应地址和端口运行，并访问 `http://127.0.0.1:7474/api/health` 检查。
- **未检测到直链流：** 当前页面 URL 始终置顶，支持原生提取器的页面可直接提交。
