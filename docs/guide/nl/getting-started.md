# Aan de slag

[Docs](../../README.md) · [English](../en/getting-started.md) | **Nederlands** | [简体中文](../zh/getting-started.md)

Bouw en draai **Bloodstream Download Engine (`bdle`)** vanaf broncode met de Blood `0.0.22`-toolchain. Live showcase: [bdle.stream](https://bdle.stream).

## Vereisten

- **Vereist:** Blood `0.0.22` (`~/.blood/bin/blood`), Clang 16+, `lld`
- **Optioneel:** `ffmpeg` / `ffprobe` (muxen, audio-extractie, remux/recode, metadata/hoofdstukken/ondertitels), `/usr/bin/curl` (TLS 1.2 en proxy-fallback)

## Bouwen & verifiëren

```sh
export PATH="$HOME/.blood/bin:$PATH"
blood check
blood lint
blood test
blood build bloodstream.main -o ./bloodstream
```

De compiled binary is `9.6 MiB` groot en wordt via `/bloodstream` in `.gitignore` genegeerd terwijl `apps/bloodstream/` gevolgd blijft.

## Startscripts

- **Linux / WSL2:** `./run.sh [args...]` (bouwt `./bloodstream` automatisch als de binary ontbreekt)
- **Windows:** `start.bat [args...]` (start `run.sh` in WSL2)

```sh
./bloodstream --version
./bloodstream --help
```

`--version` en `--help` volgen een fast path in `apps/bloodstream/main.blood` nog vóór het laden van config of cookies, met `1.5 ms` mediane cold startup.

## Eerste commando's

```sh
# Formaten tonen zonder te downloaden (open HLS-manifest of HTML5-pagina)
./bloodstream -F "https://stream.example.org/hls/master.m3u8"
./bloodstream -j "https://media.example.org/watch.html"

# Beste 1080p MP4 plus beste audio downloaden en muxen naar MP4
./bloodstream -f "bv*[height<=1080][ext=mp4]+ba/b" --merge-output-format mp4 "<url>"

# Parallelle Range- en fragmentdownload
./bloodstream --connections 8 -N 8 -o "%(title)s [%(id)s].%(ext)s" "<url>"

# MP3-audio extraheren met metadata en hoofdstukken
./bloodstream -x --audio-format mp3 --embed-metadata --embed-chapters "<url>"

# Lokale HTTP-server en GUI/PWA starten
./bloodstream serve --port 7474 --web-dir site --out-dir ./downloads
```

## Configuratiebestand

Bloodstream laadt standaardvlaggen uit `$XDG_CONFIG_HOME/bloodstream/config` of `~/.config/bloodstream/config` vóór het parsen van CLI-argumenten. Regels die met `#` beginnen worden genegeerd; enkele en dubbele aanhalingstekens worden ondersteund.

```text
# ~/.config/bloodstream/config
--connections 8
-N 8
--merge-output-format mp4
-o "%(title)s [%(id)s].%(ext)s"
```

CLI-vlaggen overschrijven configwaarden. Bekijk `examples/bloodstream.conf` voor een startbestand.

## TLS- & runtime-melding

Blood `v0.0.22` bevat een vroege pre-alpha TLS 1.3-implementatie zonder formele security audit. Gebruik `--http-backend curl` bij strikte TLS 1.2-hosts, proxies of onbetrouwbare netwerken.
