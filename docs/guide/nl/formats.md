# Formaten & outputtemplates

[Docs](../../README.md) · [English](../en/formats.md) | **Nederlands** | [简体中文](../zh/formats.md)

Regels zoals geïmplementeerd in `pkg/cli/format_select.blood` en `pkg/cli/template.blood`. Test beide live op [bdle.stream/docs/](https://bdle.stream/docs/) of in [site/docs/index.html](../../../site/docs/index.html).

## Format selector DSL (`-f`)

Zonder `-f` gebruikt Bloodstream `bestaudio/best` wanneer `-x` actief is, en anders `bestvideo+bestaudio/best`.

- **Fallback `/`:** probeert alternatieven van links naar rechts tot er een matcht.
- **Merge `+`:** koppelt twee streams (video + audio) en muxed via `ffmpeg`. Resolven beide naar hetzelfde `format_id`, dan wordt er niet gemerged.
- **DRM-weigering:** formaten met `is_drm` worden altijd geweigerd, ook wanneer een exact `format_id` wordt opgegeven.

### Selector-atomen

| Kort | Lang | Betekenis |
|---|---|---|
| `b` | `best` | Beste niet-DRM formaat |
| `w` | `worst` | Slechtste niet-DRM formaat |
| `bv` | `bestvideo` | Beste video-only stream |
| `bv*` | `bestvideo*` | Beste stream met video (gemuxed of video-only) |
| `ba` | `bestaudio` | Beste audio-only stream |
| `ba*` | `bestaudio*` | Beste stream met audio (gemuxed of audio-only) |
| `wv`, `wv*`, `wa`, `wa*` | `worstvideo`, ... | Tegenhangers voor laagste kwaliteit |
| `<id>` | `<format_id>` | Exacte format-ID match (bijv. `137+140`) |

### Filterexpressies (`[field op value]`)

Operators: `=`, `!=`, `<`, `<=`, `>`, `>=`, `*=` (bevat), `^=` (begint met), `$=` (eindigt op).

- Numeriek: `height`, `width`, `fps`, `tbr`/`br`, `vbr`, `abr`, `asr`, `filesize`/`size` (accepteert suffixen zoals `50M`), `filesize_approx`, `quality`, `preference`.
- Tekst: `ext`, `vcodec`, `acodec`, `protocol`/`proto`, `language`/`lang`, `format_note`/`note`, `format_id`/`id`, `resolution`, `url`.
- Boolean: `is_drm`, `has_video`, `has_audio`.
- Truthy-check: `[language]` eist een niet-lege waarde.
- Optioneel ontbrekend veld: zet `?` vóór de waarde (`[height<=?1080]`) of achter een truthy-veld.

### Sorteren (`-S`)

Kommagescheiden velden met optionele `+` (oplopend) of `-` (aflopend, standaard): `res`/`height`, `width`, `fps`, `ext`/`vext`/`aext`, `size`, `br`/`tbr`, `vbr`, `abr`, `asr`, `codec`/`vcodec`, `acodec`, `proto`, `quality`/`q`, `pref`, `lang`.

### Veelgebruikte recepten

```sh
# Beste MP4 t/m 1080p plus beste audio, fallback naar beste gecombineerd
-f "bv*[height<=1080][ext=mp4]+ba/b"

# Voorkeur voor 60fps streams
-f "bv[fps>=60]+ba/bv+ba/b" -S "fps,res,ext"

# Alleen audio (beste Opus of M4A)
-f "ba[acodec*=opus]/ba[ext=m4a]/ba/b"

# Exacte format-ID's uit -F
-f "137+140"
```

### Containerkeuze bij merge

Zonder `--merge-output-format` of `--remux-video`: gelijke extensies blijven behouden; `mp4`/`m4v` + `m4a`/`mp4`/`aac` wordt `mp4`; `webm` + `webm`/`opus`/`ogg` wordt `webm`; overige combinaties worden `mkv`.

## Outputtemplates (`-o`)

Standaardtemplate: `%(title)s [%(id)s].%(ext)s`.

Syntaxis: `%(field)s`, fallback `%(field|default)s`, letterlijk procentteken `%%` en breedte/opvulnotaties zoals `%(playlist_index)02d` of `%(uploader)-12s`.

Veldwaarden worden gesanitized voor veilige bestandsnamen, terwijl letterlijke `/` scheidingstekens in het template behouden blijven. Met `-P` / `--paths home:DIR` wordt `DIR/` voor relatieve uitvoerpaden geplaatst.

### Ondersteunde velden

- **Media:** `title`, `id`, `ext`, `uploader`, `uploader_id`, `channel`, `channel_id`, `upload_date`, `duration`, `duration_string`, `view_count`, `like_count`, `extractor`, `extractor_key`, `webpage_url`, `playlist_index`
- **Formaat:** `format_id`, `resolution`, `width`, `height`, `fps`, `vcodec`, `acodec`, `language`, `format_note`, `protocol`, `tbr`, `vbr`, `abr`, `asr`
- **Alleen `--print`:** `url` (ongesanitized)

```sh
# Geordend per uploader met voorloopnullen op playlist-index
-o "%(uploader|unknown)s/%(playlist_index)02d - %(title)s [%(id)s].%(ext)s"

# Resolutie en URL printen zonder download
-s --print "%(resolution)s %(url)s" "<url>"
```
