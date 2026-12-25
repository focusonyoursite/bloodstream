#!/usr/bin/env python3
"""Self-contained local benchmark runner for bloodstream."""

from __future__ import annotations

import argparse
import http.server
import json
import os
import shlex
import statistics
import subprocess
import sys
import tempfile
import threading
import time
import urllib.request
from pathlib import Path


def parse_range_header(header: str, total: int) -> tuple[int, int] | None:
    if not header or not header.startswith("bytes="):
        return None
    spec = header[6:].split(",", 1)[0].strip()
    if "-" not in spec:
        return None
    start_s, end_s = spec.split("-", 1)
    if start_s == "":
        length = int(end_s)
        if length <= 0:
            return None
        start = max(0, total - length)
        return (start, total - 1)
    start = int(start_s)
    end = int(end_s) if end_s else total - 1
    if start < 0 or start >= total or end < start:
        return None
    return (start, min(end, total - 1))


def make_handler(
    range_bytes: int,
    seg_bytes: int,
    seg_count: int,
    range_delay_s: float,
    seg_delay_s: float,
):
    chunk_unit = (b"bloodstream-bench-data-" * 3000)[:65536]
    seg_payload = (chunk_unit * ((seg_bytes // len(chunk_unit)) + 1))[:seg_bytes]
    playlist_lines = [
        "#EXTM3U",
        "#EXT-X-VERSION:3",
        "#EXT-X-TARGETDURATION:2",
        "#EXT-X-MEDIA-SEQUENCE:0",
    ]
    for i in range(seg_count):
        playlist_lines.append("#EXTINF:2.0,")
        playlist_lines.append(f"/hls/seg_{i:03d}.ts")
    playlist_lines.append("#EXT-X-ENDLIST")
    playlist_data = ("\n".join(playlist_lines) + "\n").encode("utf-8")

    class BenchHandler(http.server.BaseHTTPRequestHandler):
        protocol_version = "HTTP/1.1"

        def log_message(self, format: str, *args) -> None:
            return

        def _send_pattern(self, count: int) -> None:
            unit_len = len(chunk_unit)
            remaining = count
            while remaining > 0:
                take = min(remaining, unit_len)
                self.wfile.write(chunk_unit[:take])
                remaining -= take

        def do_HEAD(self) -> None:
            if self.path == "/file.mp4":
                self.send_response(200)
                self.send_header("Content-Type", "video/mp4")
                self.send_header("Content-Length", str(range_bytes))
                self.send_header("Accept-Ranges", "bytes")
                self.end_headers()
                return
            self.send_response(404)
            self.send_header("Content-Length", "0")
            self.end_headers()

        def do_GET(self) -> None:
            if self.path == "/file.mp4":
                if range_delay_s > 0:
                    time.sleep(range_delay_s)
                rng = parse_range_header(self.headers.get("Range", ""), range_bytes)
                if rng is not None:
                    start, end = rng
                    length = end - start + 1
                    self.send_response(206)
                    self.send_header("Content-Type", "video/mp4")
                    self.send_header("Accept-Ranges", "bytes")
                    self.send_header("Content-Range", f"bytes {start}-{end}/{range_bytes}")
                    self.send_header("Content-Length", str(length))
                    self.end_headers()
                    self._send_pattern(length)
                    return
                self.send_response(200)
                self.send_header("Content-Type", "video/mp4")
                self.send_header("Accept-Ranges", "bytes")
                self.send_header("Content-Length", str(range_bytes))
                self.end_headers()
                self._send_pattern(range_bytes)
                return

            if self.path == "/hls/index.m3u8":
                self.send_response(200)
                self.send_header("Content-Type", "application/vnd.apple.mpegurl")
                self.send_header("Content-Length", str(len(playlist_data)))
                self.end_headers()
                self.wfile.write(playlist_data)
                return

            if self.path.startswith("/hls/seg_") and self.path.endswith(".ts"):
                if seg_delay_s > 0:
                    time.sleep(seg_delay_s)
                self.send_response(200)
                self.send_header("Content-Type", "video/mp2t")
                self.send_header("Content-Length", str(len(seg_payload)))
                self.end_headers()
                self.wfile.write(seg_payload)
                return

            self.send_response(404)
            self.send_header("Content-Length", "0")
            self.end_headers()

    return BenchHandler


def measure_cmd_median_ms(cmd: list[str], runs: int) -> float:
    samples: list[float] = []
    for _ in range(runs):
        t0 = time.perf_counter()
        subprocess.run(
            cmd,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            check=True,
        )
        samples.append((time.perf_counter() - t0) * 1000.0)
    return round(statistics.median(samples), 2)


def measure_single_stream_http(url: str, dest: Path) -> tuple[float, int]:
    t0 = time.perf_counter()
    total = 0
    with urllib.request.urlopen(url) as resp, dest.open("wb") as fh:
        while True:
            buf = resp.read(65536)
            if not buf:
                break
            fh.write(buf)
            total += len(buf)
    elapsed_ms = (time.perf_counter() - t0) * 1000.0
    return (round(elapsed_ms, 1), total)


def measure_sequential_hls(base_url: str, seg_count: int, dest: Path) -> tuple[float, int]:
    t0 = time.perf_counter()
    total = 0
    with urllib.request.urlopen(f"{base_url}/hls/index.m3u8") as resp:
        _ = resp.read()
    with dest.open("wb") as fh:
        for i in range(seg_count):
            with urllib.request.urlopen(f"{base_url}/hls/seg_{i:03d}.ts") as resp:
                data = resp.read()
                fh.write(data)
                total += len(data)
    elapsed_ms = (time.perf_counter() - t0) * 1000.0
    return (round(elapsed_ms, 1), total)


def mib_per_sec(byte_count: int, elapsed_ms: float) -> float:
    if elapsed_ms <= 0:
        return 0.0
    return round((byte_count / (1024.0 * 1024.0)) / (elapsed_ms / 1000.0), 1)


def run_bloodstream_download(binary: str, url: str, dest: Path, extra: list[str]) -> tuple[float, int]:
    cmd = [
        binary,
        "--quiet",
        "--no-progress",
        "--no-color",
        "--http-backend",
        "blood",
        "--allow-private-ips",
        *extra,
        "-o",
        str(dest),
        "--",
        url,
    ]
    t0 = time.perf_counter()
    try:
        subprocess.run(cmd, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE, check=True)
    except subprocess.CalledProcessError as exc:
        err_text = (exc.stderr or b"").decode("utf-8", errors="replace").strip()
        raise RuntimeError(f"bloodstream failed ({exc.returncode}): {err_text}") from exc
    elapsed_ms = (time.perf_counter() - t0) * 1000.0
    size = dest.stat().st_size if dest.exists() else 0
    return (round(elapsed_ms, 1), size)


class BenchHTTPServer(http.server.ThreadingHTTPServer):
    # Python's default TCPServer.request_queue_size is 5, which overflows under
    # 8 concurrent loopback connections and causes +200ms/+1000ms TCP SYN retransmits.
    request_queue_size = 128
    allow_reuse_address = True


def main() -> int:
    default_binary = "./bloodstream" if os.access("./bloodstream", os.X_OK) else "bloodstream"
    parser = argparse.ArgumentParser(description="Run local bloodstream benchmarks.")
    parser.add_argument("--binary", default=default_binary, help="Path to bloodstream binary")
    parser.add_argument("--runs", type=int, default=10, help="Iterations for startup medians")
    parser.add_argument("--size-mib", type=int, default=50, help="Range download size in MiB")
    parser.add_argument("--segments", type=int, default=32, help="Number of HLS segments")
    parser.add_argument("--segment-kib", type=int, default=512, help="Size per HLS segment in KiB")
    parser.add_argument("--range-delay-ms", type=float, default=0.0, help="Delay per Range request in ms")
    parser.add_argument("--segment-delay-ms", type=float, default=0.0, help="Delay per HLS segment in ms")
    parser.add_argument("--baseline-cli", default="", help="Optional command for Python CLI baseline startup")
    parser.add_argument("--json", action="store_true", help="Emit JSON output")
    args = parser.parse_args()

    range_bytes = args.size_mib * 1024 * 1024
    seg_bytes = args.segment_kib * 1024
    total_hls_bytes = seg_bytes * args.segments

    handler = make_handler(
        range_bytes=range_bytes,
        seg_bytes=seg_bytes,
        seg_count=args.segments,
        range_delay_s=args.range_delay_ms / 1000.0,
        seg_delay_s=args.segment_delay_ms / 1000.0,
    )
    server = BenchHTTPServer(("127.0.0.1", 0), handler)
    port = server.server_address[1]
    base_url = f"http://127.0.0.1:{port}"
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()

    results: dict[str, object] = {
        "binary": args.binary,
        "runs": args.runs,
        "size_mib": args.size_mib,
        "segments": args.segments,
        "segment_kib": args.segment_kib,
    }

    try:
        version_ms = measure_cmd_median_ms([args.binary, "--version"], args.runs)
        help_ms = measure_cmd_median_ms([args.binary, "--help"], args.runs)
        startup: dict[str, object] = {
            "bloodstream_version_ms": version_ms,
            "bloodstream_help_ms": help_ms,
        }
        if args.baseline_cli:
            base_cmd = shlex.split(args.baseline_cli)
            base_ver_ms = measure_cmd_median_ms([*base_cmd, "--version"], args.runs)
            base_help_ms = measure_cmd_median_ms([*base_cmd, "--help"], args.runs)
            startup["baseline_label"] = "Python CLI baseline"
            startup["baseline_version_ms"] = base_ver_ms
            startup["baseline_help_ms"] = base_help_ms
        results["startup"] = startup

        with tempfile.TemporaryDirectory(prefix="bloodstream-bench-") as tmp_str:
            tmp = Path(tmp_str)

            bs_range_ms, bs_range_sz = run_bloodstream_download(
                args.binary,
                f"{base_url}/file.mp4",
                tmp / "bs-range.mp4",
                ["--connections", "8"],
            )
            ss_range_ms, ss_range_sz = measure_single_stream_http(
                f"{base_url}/file.mp4",
                tmp / "single-range.mp4",
            )
            results["range_download"] = {
                "bloodstream_ms": bs_range_ms,
                "bloodstream_mib_s": mib_per_sec(bs_range_sz, bs_range_ms),
                "bloodstream_bytes": bs_range_sz,
                "baseline_label": "Single-stream HTTP",
                "baseline_ms": ss_range_ms,
                "baseline_mib_s": mib_per_sec(ss_range_sz, ss_range_ms),
                "baseline_bytes": ss_range_sz,
            }

            bs_hls_ms, bs_hls_sz = run_bloodstream_download(
                args.binary,
                f"{base_url}/hls/index.m3u8",
                tmp / "bs-hls.ts",
                ["-N", "8"],
            )
            seq_hls_ms, seq_hls_sz = measure_sequential_hls(
                base_url,
                args.segments,
                tmp / "seq-hls.ts",
            )
            results["hls_download"] = {
                "expected_bytes": total_hls_bytes,
                "bloodstream_ms": bs_hls_ms,
                "bloodstream_mib_s": mib_per_sec(bs_hls_sz, bs_hls_ms),
                "bloodstream_bytes": bs_hls_sz,
                "baseline_label": "Sequential HLS",
                "baseline_ms": seq_hls_ms,
                "baseline_mib_s": mib_per_sec(seq_hls_sz, seq_hls_ms),
                "baseline_bytes": seq_hls_sz,
            }
    finally:
        server.shutdown()
        server.server_close()
        thread.join(timeout=2.0)

    if args.json:
        print(json.dumps(results, indent=2))
        return 0

    print(f"bloodstream benchmark ({args.binary})")
    print(f"  --version median ({args.runs} runs): {results['startup']['bloodstream_version_ms']} ms")
    print(f"  --help    median ({args.runs} runs): {results['startup']['bloodstream_help_ms']} ms")
    if args.baseline_cli:
        print(f"  Python CLI baseline --version: {results['startup']['baseline_version_ms']} ms")
        print(f"  Python CLI baseline --help:    {results['startup']['baseline_help_ms']} ms")

    rd = results["range_download"]
    print(
        f"  {args.size_mib} MiB Range (8 conn): "
        f"bloodstream {rd['bloodstream_ms']} ms ({rd['bloodstream_mib_s']} MiB/s) | "
        f"Single-stream HTTP {rd['baseline_ms']} ms ({rd['baseline_mib_s']} MiB/s)"
    )

    hd = results["hls_download"]
    hls_mib = round(total_hls_bytes / (1024.0 * 1024.0), 1)
    print(
        f"  {args.segments}-seg HLS ({hls_mib} MiB, -N 8): "
        f"bloodstream {hd['bloodstream_ms']} ms ({hd['bloodstream_mib_s']} MiB/s) | "
        f"Sequential HLS {hd['baseline_ms']} ms ({hd['baseline_mib_s']} MiB/s)"
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
