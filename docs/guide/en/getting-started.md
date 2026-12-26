# Getting Started

[Docs](../../README.md) · **English** | [Nederlands](../nl/getting-started.md) | [简体中文](../zh/getting-started.md)

Build and run **Bloodstream Download Engine (`bdle`)** from source using the Blood `0.0.22` toolchain. Live showcase: [bdle.stream](https://bdle.stream).

## Prerequisites

- **Required:** Blood `0.0.22` (`~/.blood/bin/blood`), Clang 16+, `lld`
- **Optional:** `ffmpeg` / `ffprobe` (muxing, audio extraction, remux/recode, metadata/chapters/subtitles), `/usr/bin/curl` (TLS 1.2 and proxy fallback)

## Build & Verify

```sh
export PATH="$HOME/.blood/bin:$PATH"
blood check
blood lint
blood test
blood build bloodstream.main -o ./bloodstream
```

The root binary compiles to `9.6 MiB` and is ignored by git via `/bloodstream` in `.gitignore` while `apps/bloodstream/` remains tracked.

## Run Launchers

- **Linux / WSL2:** `./run.sh [args...]` (builds `./bloodstream` automatically if missing)
- **Windows:** `start.bat [args...]` (delegates to WSL2 `run.sh`)

```sh
./bloodstream --version
./bloodstream --help
```

`--version` and `--help` take a fast path inside `apps/bloodstream/main.blood` before config or cookie loading, completing in `1.5 ms` median cold startup.

## First Commands

```sh
# List formats without downloading (open HLS manifest or HTML5 page)
./bloodstream -F "https://stream.example.org/hls/master.m3u8"
./bloodstream -j "https://media.example.org/watch.html"

# Download best 1080p MP4 plus best audio and merge into MP4
./bloodstream -f "bv*[height<=1080][ext=mp4]+ba/b" --merge-output-format mp4 "<url>"

# Parallel Range and fragment download
./bloodstream --connections 8 -N 8 -o "%(title)s [%(id)s].%(ext)s" "<url>"

# Extract MP3 audio with metadata and chapters
./bloodstream -x --audio-format mp3 --embed-metadata --embed-chapters "<url>"

# Start local HTTP server and GUI/PWA
./bloodstream serve --port 7474 --web-dir site --out-dir ./downloads
```

## Persistent Config File

Bloodstream loads default flags from `$XDG_CONFIG_HOME/bloodstream/config` or `~/.config/bloodstream/config` before parsing CLI arguments. Lines starting with `#` are ignored; single and double quotes are supported.

```text
# ~/.config/bloodstream/config
--connections 8
-N 8
--merge-output-format mp4
-o "%(title)s [%(id)s].%(ext)s"
```

CLI flags override config values. See `examples/bloodstream.conf` for a starter file.

## TLS & Runtime Notice

Blood `v0.0.22` ships an early pre-alpha TLS 1.3 implementation that has not been formally audited. Pass `--http-backend curl` when targeting strict TLS 1.2 hosts, proxies, or untrusted networks.
