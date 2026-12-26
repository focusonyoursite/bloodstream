# Benchmarks

Reproducible local benchmarks for **Bloodstream Download Engine (`bdle`, [https://bdle.stream](https://bdle.stream))**. All tests run against a local loopback server (`127.0.0.1`) so results are unaffected by external network variance.

## Methodology

| Case | Measurement | Comparison Label |
|---|---|---|
| Cold `--version` startup | Median wall-clock time across 10 invocations | `Python CLI baseline` (optional `--baseline-cli`) |
| Cold `--help` startup | Median wall-clock time across 10 invocations | `Python CLI baseline` (optional `--baseline-cli`) |
| 50 MiB Range download | Wall-clock time and MiB/s with `--connections 8` | `Single-stream HTTP` |
| 32-segment HLS (16 MiB) | Wall-clock time and MiB/s with `-N 8` | `Sequential HLS` |

## Usage

Build the release binary first:

```sh
export PATH="$HOME/.blood/bin:$PATH"
blood build bloodstream.main -o /tmp/bloodstream
```

Run the benchmark suite:

```sh
python3 bench/run.py --binary /tmp/bloodstream
```

Optional flags:

- `--runs 10`: number of startup iterations for median calculation.
- `--size-mib 50`: payload size for the local HTTP Range download test.
- `--segments 32`: number of HLS segments (512 KiB each by default).
- `--segment-kib 512`: size of each synthetic HLS segment in KiB.
- `--range-delay-ms 0`: optional per-request delay in ms on the Range endpoint.
- `--segment-delay-ms 0`: optional per-segment delay in ms on the HLS endpoint.
- `--baseline-cli CMD`: optional command prefix for the `Python CLI baseline` startup comparison.
- `--json`: emit structured JSON output.

## Notes

- Output files are created inside a temporary directory and removed on exit.
- Keep CPU frequency and background load steady when comparing runs.
- Loopback measurements isolate client overhead, Range concurrency, and segment scheduling from ISP bandwidth.
