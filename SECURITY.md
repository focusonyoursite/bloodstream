# Security Policy

## Supported Versions

Bloodstream Download Engine (`bdle`, [https://bdle.stream](https://bdle.stream)) targets Blood `0.0.22`. Security fixes land on the `master` branch.

## Built-In Protections

- **Open protocols & strict DRM refusal:** Only open web protocols (HTTP Byte-Range, HLS M3U8, DASH MPD, HTML5/OpenGraph/JSON-LD) are supported. Formats marked `is_drm` are always refused, even when targeted by explicit format ID.
- **Local-only plugin hook (`--plugin PATH`):** Rejects remote URLs (`http://`, `https://`, etc.) and any DRM-marked output returned by a user-supplied local executable.
- **Loopback-only CORS (`bloodstream serve`):** Never emits `Access-Control-Allow-Origin: *`. Cross-origin mutating requests (`POST`, `DELETE`, `OPTIONS`) from untrusted origins are rejected with `403 origin_forbidden`.
- **Flat `output_template` confinement:** API jobs reject `..`, `/`, `\`, absolute paths, drive letters, and leading `.`/`:` with `400 invalid_template`.
- **SSRF protection:** Private, link-local, metadata (`169.254.169.254`), and loopback targets are blocked by default (`400 private_host_blocked` on the HTTP API). Local testing requires the explicit `--allow-private-ips` flag.
- **Static path traversal checks:** Static file serving rejects `..`, backslashes, NUL bytes, encoded traversal segments, and symlink escapes outside `--web-dir`.

## TLS & Runtime Notice

Blood `0.0.22` includes an early pre-alpha TLS 1.3 and cryptography implementation that has not undergone a formal security audit.

- For untrusted networks or hosts requiring TLS 1.2 or strict certificate handling, pass `--http-backend curl` to route requests through the system `curl` binary.
- `bloodstream serve` binds to `127.0.0.1` by default and should not be exposed directly to the public internet without a reverse proxy and authentication.

## Reporting a Vulnerability

Do not open public issues for security vulnerabilities. Report reproducible issues privately to the repository maintainers with:

- Affected command, endpoint, or package (`pkg/*`, `apps/bloodstream`, `site/`, `ext/`)
- Minimal reproduction steps or sample input
- Impact assessment and Blood toolchain version (`blood --version`)
