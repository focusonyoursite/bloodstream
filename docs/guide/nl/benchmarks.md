# Benchmarks & methodiek

[Docs](../../README.md) · [English](../en/benchmarks.md) | **Nederlands** | [简体中文](../zh/benchmarks.md)

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: light)" srcset="../../assets/bench-compare-light.svg">
    <img alt="Bloodstream benchmarkvergelijking" src="../../assets/bench-compare-dark.svg" width="960">
  </picture>
</p>

## Testomgeving

- **Platform:** Linux x86-64 (WSL2)
- **Compiler:** Blood `v0.0.22` + Clang `21.1.8`
- **Workload:** lokale loopback HTTP-server om externe netwerkvariatie uit te sluiten (Bloodstream Download Engine / `bdle`, [bdle.stream](https://bdle.stream))

## Geverifieerde resultaten

| Metriek | `bloodstream` | Neutrale baseline | Versnelling |
|---|---:|---:|---:|
| `--version` cold startup (mediaan van 10) | **1.5 ms** | `Python CLI baseline`: 216.0 ms | **144x** |
| `--help` cold startup (mediaan van 10) | **1.5 ms** | `Python CLI baseline`: 216.7 ms | **144x** |
| 50 MiB lokale Range-download (8 conn) | **101 ms (497.4 MiB/s)** | `Single-stream HTTP`: 989 ms (50.6 MiB/s) | **9.8x** |
| 32-segment HLS, 16 MiB (`-N 8`) | **228 ms (70.2 MiB/s)** | `Sequential HLS`: 1334 ms (12.0 MiB/s) | **5.9x** |
| Binary-grootte | **9.6 MiB** | Enkele native binary | - |
| Codebase | **20,248 Blood LOC (53 bestanden)** | Puur Blood workspace | - |

## Definitie van baselines

- **`Python CLI baseline`:** koude interpreter-opstart voor `--version` en `--help` (mediaan van 10 metingen).
- **`Single-stream HTTP`:** sequentiële overdracht met één verbinding van hetzelfde 50 MiB loopback-bestand.
- **`Sequential HLS`:** ophalen segment-voor-segment van dezelfde 32-segment (16 MiB totaal) lokale M3U8-playlist.

## Waarom dit snel is

- **Geen interpreter-warmup:** `--version` en `--help` keren direct terug vanuit native machinecode vóór config- of cookielading.
- **Begrensd parallellisme:** `std.tasks` verdeelt byte-range chunks (`.part-N`) en HLS/DASH-segmenten over gepoolde HTTP-verbindingen in `pkg/http`.
- **In-process decompressie & AES-128:** `gzip`/`deflate`/`br`/`zstd`-decodering en FIPS-197 AES-128-CBC draaien native zonder subprocesses per segment.

## Lokaal reproduceren

```sh
python3 bench/run.py
```

Wanneer `bloodstream serve` lokaal draait, kan het Splitscreen Lab in de browser ook live een loopback-benchmark starten via `POST http://127.0.0.1:7474/api/benchmark`.

Zie `bench/README.md` voor vlaggen en serverdetails. Downloads over het internet worden begrensd door externe serverlimieten, TLS-handshakes en ISP-bandbreedte; parallelle Range en fragmenten leveren het meeste voordeel bij hoge latency of per-verbinding throttling.
