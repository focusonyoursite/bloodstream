# Formats & Output Templates

[Docs](../../README.md) · **English** | [Nederlands](../nl/formats.md) | [简体中文](../zh/formats.md)

Rules implemented in `pkg/cli/format_select.blood` and `pkg/cli/template.blood`. Try both interactively at [bdle.stream/docs/](https://bdle.stream/docs/) or in [site/docs/index.html](../../../site/docs/index.html).

## Format Selector DSL (`-f`)

When `-f` is omitted, Bloodstream uses `bestaudio/best` if `-x` is set, otherwise `bestvideo+bestaudio/best`.

- **Fallback `/`:** tries alternatives left to right until one matches.
- **Merge `+`:** pairs two streams (video + audio) and merges via `ffmpeg`. If both resolve to the same `format_id`, no merge runs.
- **DRM refusal:** formats marked `is_drm` are strictly refused, even when targeted by explicit `format_id`.

### Selector Atoms

| Short | Long | Meaning |
|---|---|---|
| `b` | `best` | Best non-DRM format |
| `w` | `worst` | Worst non-DRM format |
| `bv` | `bestvideo` | Best video-only stream |
| `bv*` | `bestvideo*` | Best stream containing video (muxed or video-only) |
| `ba` | `bestaudio` | Best audio-only stream |
| `ba*` | `bestaudio*` | Best stream containing audio (muxed or audio-only) |
| `wv`, `wv*`, `wa`, `wa*` | `worstvideo`, ... | Worst counterparts |
| `<id>` | `<format_id>` | Exact format ID match (e.g. `137+140`) |

### Filter Expressions (`[field op value]`)

Operators: `=`, `!=`, `<`, `<=`, `>`, `>=`, `*=` (contains), `^=` (starts with), `$=` (ends with).

- Numeric fields: `height`, `width`, `fps`, `tbr`/`br`, `vbr`, `abr`, `asr`, `filesize`/`size` (accepts suffixes like `50M`), `filesize_approx`, `quality`, `preference`.
- String fields: `ext`, `vcodec`, `acodec`, `protocol`/`proto`, `language`/`lang`, `format_note`/`note`, `format_id`/`id`, `resolution`, `url`.
- Boolean fields: `is_drm`, `has_video`, `has_audio`.
- Truthy check: `[language]` requires a non-empty value.
- Optional missing-field pass: prefix RHS with `?` (e.g. `[height<=?1080]`) or suffix truthy field with `?`.

### Sorting (`-S`)

Comma-separated fields with optional `+` (ascending) or `-` (descending, default): `res`/`height`, `width`, `fps`, `ext`/`vext`/`aext`, `size`, `br`/`tbr`, `vbr`, `abr`, `asr`, `codec`/`vcodec`, `acodec`, `proto`, `quality`/`q`, `pref`, `lang`.

### Common Recipes

```sh
# Best MP4 up to 1080p plus best audio, fallback to best combined
-f "bv*[height<=1080][ext=mp4]+ba/b"

# Prefer 60fps streams, then smallest matching extension
-f "bv[fps>=60]+ba/bv+ba/b" -S "fps,res,ext"

# Audio only (best Opus or M4A)
-f "ba[acodec*=opus]/ba[ext=m4a]/ba/b"

# Exact format IDs from -F
-f "137+140"
```

### Merge Container Resolution

When `--merge-output-format` and `--remux-video` are unset: matching extensions keep that extension; `mp4`/`m4v` + `m4a`/`mp4`/`aac` merges to `mp4`; `webm` + `webm`/`opus`/`ogg` merges to `webm`; everything else merges to `mkv`.

## Output Templates (`-o`)

Default template: `%(title)s [%(id)s].%(ext)s`.

Syntax: `%(field)s`, fallback `%(field|default)s`, literal percent `%%`, and width/padding specifiers like `%(playlist_index)02d` or `%(uploader)-12s`.

Expanded field values are sanitized for safe filenames while literal `/` separators in the template are preserved. If `-P` / `--paths home:DIR` is set and the expanded path is relative, `DIR/` is prepended.

### Supported Template Fields

- **Media:** `title`, `id`, `ext`, `uploader`, `uploader_id`, `channel`, `channel_id`, `upload_date`, `duration`, `duration_string`, `view_count`, `like_count`, `extractor`, `extractor_key`, `webpage_url`, `playlist_index`
- **Format:** `format_id`, `resolution`, `width`, `height`, `fps`, `vcodec`, `acodec`, `language`, `format_note`, `protocol`, `tbr`, `vbr`, `abr`, `asr`
- **`--print` only:** `url` (printed unsanitized)

```sh
# Organized by uploader with zero-padded playlist index
-o "%(uploader|unknown)s/%(playlist_index)02d - %(title)s [%(id)s].%(ext)s"

# Print direct resolution and URL without downloading
-s --print "%(resolution)s %(url)s" "<url>"
```
