#!/usr/bin/env python3
"""Bloodstream (bdle) Native Messaging Host.

Zero-dependency Python 3 stdio bridge allowing Chromium and Firefox MV3 extensions
to discover a running local Bloodstream daemon or auto-start `bloodstream serve`
on a free loopback port (7474-7489 fallback span).

Accepted actions only:
  - {"action": "ping"}
  - {"action": "ensure_daemon", "preferred_port": 7474}
"""

from __future__ import annotations

import json
import os
import shutil
import socket
import struct
import subprocess
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path
from typing import Any

HOST_VERSION = "0.1.17"  # @bdle:version
MAX_MESSAGE_BYTES = 65536
PORT_SCAN_START = 7474
PORT_SCAN_END = 7489
PORT_EXT_END = 7520


def clamp_port(value: Any, default: int = PORT_SCAN_START) -> int:
    try:
        port = int(value)
    except (TypeError, ValueError):
        return default
    if 1024 <= port <= 65535:
        return port
    return default


def candidate_ports(preferred_port: int, extend: bool = False) -> list[int]:
    ports: list[int] = []
    for p in [preferred_port] + list(range(PORT_SCAN_START, PORT_SCAN_END + 1)):
        if 1024 <= p <= 65535 and p not in ports:
            ports.append(p)
    if extend:
        for p in range(PORT_SCAN_END + 1, PORT_EXT_END + 1):
            if p not in ports:
                ports.append(p)
    return ports


def probe_health(port: int, timeout: float = 0.25) -> dict[str, Any] | None:
    url = f"http://127.0.0.1:{port}/api/health"
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
    req = urllib.request.Request(url, method="GET", headers={"Cache-Control": "no-store"})
    try:
        with opener.open(req, timeout=timeout) as resp:
            if resp.status != 200:
                return None
            raw = resp.read(8192).decode("utf-8", errors="replace")
            data = json.loads(raw)
            if isinstance(data, dict) and data.get("status") == "ok" and data.get("engine") == "blood":
                return data
    except (urllib.error.URLError, TimeoutError, OSError, json.JSONDecodeError, ValueError):
        return None
    return None


def find_running_daemon(preferred_port: int) -> tuple[int, dict[str, Any]] | None:
    for port in candidate_ports(preferred_port, extend=False):
        data = probe_health(port, timeout=0.25)
        if data is not None:
            actual_port = clamp_port(data.get("port"), port)
            return actual_port, data
    return None


def can_bind_loopback(port: int) -> int | None:
    sock = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    try:
        sock.bind(("127.0.0.1", port))
        return int(sock.getsockname()[1])
    except OSError:
        return None
    finally:
        sock.close()


def find_free_port(preferred_port: int) -> int:
    for port in candidate_ports(preferred_port, extend=True):
        bound = can_bind_loopback(port)
        if bound is not None:
            return bound
    ephemeral = can_bind_loopback(0)
    if ephemeral is None:
        raise RuntimeError("No free loopback port available")
    return ephemeral


def resolve_repo_and_binary() -> tuple[Path, str | None]:
    repo_root = Path(__file__).resolve().parents[2]
    local_bin = repo_root / "bloodstream"
    if local_bin.is_file() and os.access(local_bin, os.X_OK):
        return repo_root, str(local_bin)
    path_bin = shutil.which("bloodstream")
    if path_bin:
        return repo_root, path_bin
    return repo_root, None


def resolve_log_file() -> Path:
    cache_dir = Path.home() / ".cache" / "bloodstream"
    cache_dir.mkdir(parents=True, exist_ok=True)
    return cache_dir / "daemon.log"


def spawn_daemon(binary: str, port: int, repo_root: Path) -> subprocess.Popen[bytes]:
    site_dir = repo_root / "site"
    web_dir = str(site_dir) if site_dir.is_dir() else "."
    downloads_dir = Path.home() / "Downloads"
    out_dir = str(downloads_dir) if downloads_dir.is_dir() else str(Path.home())

    cmd = [
        binary,
        "serve",
        "--host",
        "127.0.0.1",
        "--port",
        str(port),
        "--web-dir",
        web_dir,
        "--out-dir",
        out_dir,
    ]
    log_path = resolve_log_file()
    with open(log_path, "ab") as log_file:
        proc = subprocess.Popen(
            cmd,
            stdin=subprocess.DEVNULL,
            stdout=subprocess.DEVNULL,
            stderr=log_file,
            start_new_session=True,
            close_fds=True,
            cwd=str(repo_root) if repo_root.is_dir() else None,
        )
    return proc


def handle_ensure_daemon(msg: dict[str, Any]) -> dict[str, Any]:
    preferred_port = clamp_port(msg.get("preferred_port"), PORT_SCAN_START)

    running = find_running_daemon(preferred_port)
    if running is not None:
        port, data = running
        return {
            "ok": True,
            "url": f"http://127.0.0.1:{port}",
            "port": port,
            "started": False,
            "version": str(data.get("version") or HOST_VERSION),
            "engine": "blood",
        }

    repo_root, binary = resolve_repo_and_binary()
    if not binary:
        return {
            "ok": False,
            "code": "binary_missing",
            "error": "bloodstream executable not found next to ext/ or on PATH",
        }

    try:
        chosen_port = find_free_port(preferred_port)
        proc = spawn_daemon(binary, chosen_port, repo_root)
    except Exception as exc:  # noqa: BLE001
        return {
            "ok": False,
            "code": "spawn_failed",
            "error": str(exc),
        }

    poll_ports = [p for p in (chosen_port, chosen_port + 1, chosen_port + 2) if 1024 <= p <= 65535]
    deadline = time.monotonic() + 3.0
    while time.monotonic() < deadline:
        for port in poll_ports:
            data = probe_health(port, timeout=0.2)
            if data is not None:
                actual_port = clamp_port(data.get("port"), port)
                return {
                    "ok": True,
                    "url": f"http://127.0.0.1:{actual_port}",
                    "port": actual_port,
                    "started": True,
                    "version": str(data.get("version") or HOST_VERSION),
                    "engine": "blood",
                    "pid": proc.pid,
                }
        if proc.poll() is not None:
            return {
                "ok": False,
                "code": "daemon_exited",
                "error": f"bloodstream serve exited early with code {proc.returncode}",
            }
        time.sleep(0.05)

    return {
        "ok": False,
        "code": "startup_timeout",
        "error": f"Timed out waiting for bloodstream serve on port {chosen_port}",
        "pid": proc.pid,
    }


def dispatch(msg: Any) -> dict[str, Any]:
    if not isinstance(msg, dict):
        return {"ok": False, "code": "invalid_request", "error": "Expected JSON object"}
    action = msg.get("action")
    if action == "ping":
        return {"ok": True, "host_version": HOST_VERSION}
    if action == "ensure_daemon":
        return handle_ensure_daemon(msg)
    return {"ok": False, "code": "unknown_action", "error": "Unsupported action"}


def read_native_message() -> dict[str, Any] | None:
    raw_len = sys.stdin.buffer.read(4)
    if len(raw_len) == 0:
        return None
    if len(raw_len) != 4:
        raise ValueError("Truncated native message length header")
    (length,) = struct.unpack("<I", raw_len)
    if length == 0 or length > MAX_MESSAGE_BYTES:
        raise ValueError(f"Invalid native message size: {length}")
    payload = sys.stdin.buffer.read(length)
    if len(payload) != length:
        raise ValueError("Truncated native message body")
    parsed = json.loads(payload.decode("utf-8"))
    if not isinstance(parsed, dict):
        raise ValueError("Native message JSON must be an object")
    return parsed


def write_native_message(obj: dict[str, Any]) -> None:
    encoded = json.dumps(obj, separators=(",", ":")).encode("utf-8")
    sys.stdout.buffer.write(struct.pack("<I", len(encoded)))
    sys.stdout.buffer.write(encoded)
    sys.stdout.buffer.flush()


def main() -> int:
    if len(sys.argv) > 1 and sys.argv[1] == "--self-test":
        repo_root, binary = resolve_repo_and_binary()
        report = {
            "ok": True,
            "host_version": HOST_VERSION,
            "repo_root": str(repo_root),
            "binary": binary,
            "running": find_running_daemon(PORT_SCAN_START),
        }
        sys.stdout.write(json.dumps(report) + "\n")
        return 0

    try:
        while True:
            msg = read_native_message()
            if msg is None:
                return 0
            write_native_message(dispatch(msg))
    except Exception as exc:  # noqa: BLE001
        try:
            write_native_message({"ok": False, "code": "host_error", "error": str(exc)})
        except Exception:  # noqa: BLE001
            pass
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
