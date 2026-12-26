# 格式选择与输出模板

[文档](../../README.md) · [English](../en/formats.md) | [Nederlands](../nl/formats.md) | **简体中文**

规则对应 `pkg/cli/format_select.blood` 与 `pkg/cli/template.blood`。可在 [bdle.stream/docs/](https://bdle.stream/docs/) 或 [site/docs/index.html](../../../site/docs/index.html) 中交互式实时测试。

## 格式选择 DSL（`-f`）

未指定 `-f` 时：启用 `-x` 则默认 `bestaudio/best`，否则默认 `bestvideo+bestaudio/best`。

- **回退 `/`：** 从左到右依次匹配，直到命中可用格式。
- **合并 `+`：** 选择两路流（视频 + 音频）并调用 `ffmpeg` 合并。若两侧解析为同一 `format_id`，则跳过合并。
- **严格拒绝 DRM：** 标记为 `is_drm` 的格式一律拒绝，即使通过精确 `format_id` 指定也不例外。

### 选择器原子

| 简写 | 全称 | 含义 |
|---|---|---|
| `b` | `best` | 最佳非 DRM 格式 |
| `w` | `worst` | 最低非 DRM 格式 |
| `bv` | `bestvideo` | 最佳纯视频流 |
| `bv*` | `bestvideo*` | 最佳包含视频的流（混流或纯视频） |
| `ba` | `bestaudio` | 最佳纯音频流 |
| `ba*` | `bestaudio*` | 最佳包含音频的流（混流或纯音频） |
| `wv`, `wv*`, `wa`, `wa*` | `worstvideo`, ... | 对应的最低质量选择 |
| `<id>` | `<format_id>` | 按格式 ID 精确匹配（如 `137+140`） |

### 过滤表达式（`[field op value]`）

运算符：`=`, `!=`, `<`, `<=`, `>`, `>=`, `*=`（包含）, `^=`（前缀）, `$=`（后缀）。

- 数值字段：`height`, `width`, `fps`, `tbr`/`br`, `vbr`, `abr`, `asr`, `filesize`/`size`（支持 `50M` 等单位）, `filesize_approx`, `quality`, `preference`。
- 字符串字段：`ext`, `vcodec`, `acodec`, `protocol`/`proto`, `language`/`lang`, `format_note`/`note`, `format_id`/`id`, `resolution`, `url`。
- 布尔字段：`is_drm`, `has_video`, `has_audio`。
- 非空判断：`[language]` 要求字段非空。
- 缺失字段放行：值前加 `?`（如 `[height<=?1080]`）或在非空字段后加 `?`。

### 排序（`-S`）

逗号分隔，可选 `+`（升序）或 `-`（降序，默认）：`res`/`height`, `width`, `fps`, `ext`/`vext`/`aext`, `size`, `br`/`tbr`, `vbr`, `abr`, `asr`, `codec`/`vcodec`, `acodec`, `proto`, `quality`/`q`, `pref`, `lang`。

### 常用示例

```sh
# 最高 1080p MP4 加最佳音频，失败则回退到最佳单流
-f "bv*[height<=1080][ext=mp4]+ba/b"

# 优先 60fps 流
-f "bv[fps>=60]+ba/bv+ba/b" -S "fps,res,ext"

# 纯音频（优先 Opus 或 M4A）
-f "ba[acodec*=opus]/ba[ext=m4a]/ba/b"

# 使用 -F 输出的精确格式 ID
-f "137+140"
```

### 合并容器推断

未设置 `--merge-output-format` 与 `--remux-video` 时：两路扩展名一致则沿用；`mp4`/`m4v` + `m4a`/`mp4`/`aac` 输出 `mp4`；`webm` + `webm`/`opus`/`ogg` 输出 `webm`；其余组合输出 `mkv`。

## 输出模板（`-o`）

默认模板：`%(title)s [%(id)s].%(ext)s`。

语法：`%(field)s`、默认值 `%(field|default)s`、字面百分号 `%%`，以及宽度与补零格式（如 `%(playlist_index)02d`、`%(uploader)-12s`）。

展开后的字段值会自动进行文件名安全清洗，而模板中自带的 `/` 目录分隔符会保留。指定 `-P` / `--paths home:DIR` 时，相对路径前会拼接 `DIR/`。

### 支持的字段

- **媒体信息：** `title`, `id`, `ext`, `uploader`, `uploader_id`, `channel`, `channel_id`, `upload_date`, `duration`, `duration_string`, `view_count`, `like_count`, `extractor`, `extractor_key`, `webpage_url`, `playlist_index`
- **格式信息：** `format_id`, `resolution`, `width`, `height`, `fps`, `vcodec`, `acodec`, `language`, `format_note`, `protocol`, `tbr`, `vbr`, `abr`, `asr`
- **仅 `--print`：** `url`（原样输出，不做清洗）

```sh
# 按上传者分目录并补零编号
-o "%(uploader|unknown)s/%(playlist_index)02d - %(title)s [%(id)s].%(ext)s"

# 仅输出分辨率与直链
-s --print "%(resolution)s %(url)s" "<url>"
```
