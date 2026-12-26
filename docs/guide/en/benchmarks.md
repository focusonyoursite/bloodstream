# Benchmarks & Methodology

[Docs](../../README.md) · **English** | [Nederlands](../nl/benchmarks.md) | [简体中文](../zh/benchmarks.md)

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: light)" srcset="../../assets/bench-compare-light.svg">
    <img alt="Bloodstream benchmark comparison" src="../../assets/bench-compare-dark.svg" width="960">
  </picture>
</p>

## Environment

- **Platform:** Linux x86-64 (WSL2)
- **Compiler:** Blood `v0.0.22` + Clang `21.1.8`
- **Workload:** local loopback HTTP server to eliminate external ISP variance (Bloodstream Download Engine / `bdle`, [bdle.stream](https://bdle.stream))

## Verified Results

| Metric | `bloodstream` | Neutral Baseline | Speedup |
|---|---:|---:|---:|
| `--version` cold startup (median of 10) | **1.5 ms** | `Python CLI baseline`: 216.0 ms | **144x** |
| `--help` cold startup (median of 10) | **1.5 ms** | `Python CLI baseline`: 216.7 ms | **144x** |
| 50 MiB local Range download (8 conn) | **101 ms (497.4 MiB/s)** | `Single-stream HTTP`: 989 ms (50.6 MiB/s) | **9.8x** |
| 32-segment HLS, 16 MiB (`-N 8`) | **228 ms (70.2 MiB/s)** | `Sequential HLS`: 1334 ms (12.0 MiB/s) | **5.9x** |
| Binary size | **9.6 MiB** | Single native binary | - |
| Codebase | **20,248 Blood LOC (53 files)** | Pure Blood workspace | - |

## Baseline Definitions

- **`Python CLI baseline`:** cold interpreter startup invoking `--version` and `--help` (median of 10 runs).
- **`Single-stream HTTP`:** sequential single-connection transfer of the same 50 MiB loopback file.
- **`Sequential HLS`:** one-by-one fetch of the same 32-segment (16 MiB total) local M3U8 playlist.

## Why It Is Fast

- **Zero interpreter warmup:** `--version` and `--help` return directly from compiled native code before reading config or cookies.
- **Bounded parallelism:** `std.tasks` dispatches concurrent byte-range chunks (`.part-N`) and HLS/DASH segments over pooled HTTP connections in `pkg/http`.
- **In-process decompression & AES-128:** `gzip`/`deflate`/`br`/`zstd` decoding and FIPS-197 AES-128-CBC run natively without spawning per-segment subprocesses.

## Reproducing Locally

```sh
python3 bench/run.py
```

When `bloodstream serve` is running locally, the browser Splitscreen Lab can also trigger a live loopback benchmark via `POST http://127.0.0.1:7474/api/benchmark`.

See `bench/README.md` for flags and loopback server details. Real-world internet downloads are bounded by remote server rate limits, TLS handshakes, and ISP bandwidth; parallel Range and fragment gains are largest on high-latency or per-connection-throttled origins.
