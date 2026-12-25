# TASK: Bloodstream Explicit State Machine Refactor

## Goal & Scope
Replace all 54 verified implicit state machines in Bloodstream with explicit Blood tagged `enum`s and JavaScript discriminated FSMs.

**Constraints (keep invariant):**
- Preserve CLI flags and HTTP JSON API wire compatibility (`GET /api/health`, `POST /api/inspect`, `POST /api/download`, `GET /api/jobs`, `GET /api/jobs/{id}`, `DELETE /api/jobs/{id}`, `POST /api/benchmark`).
- Zero new runtime dependencies, zero third-party CDNs (self-hosted `.woff2` fonts), strict DRM refusal, open web protocols only + local `--plugin PATH`.
- Keep EN (default), NL, and ZH parity across `site/`, `site/app/`, `site/docs/`, and `ext/`.
- Never commit `__pycache__/`, `*.pyc`, binaries, or media files.

## Current Baseline (2026-12-25)
- **Toolchain:** Blood `v0.0.22` (`~/.blood/bin/blood`)
- **Codebase:** `53` `.blood` files, `18,373` Blood LOC
- **Binary:** `./bloodstream` (`9.6 MiB`, gitignored)
- **Tests:** `122/122` passed, `0` lint errors / `0` lint warnings
- **Branch:** `master` (clean, synced with `origin/master`)

## Completed (`34 / 54`)

### Wave 1: Blood Core & IO (`15` items, 4 commits)
- [x] `639c95f1a` (`pkg/net/`): `BIO-5` (`CurlTransferMode`, `Accept-Encoding: identity`), `BIO-6` (`HeaderBlockParser` / `ParsedCurlHeaders`), `BIO-7` (`TransportPlan`, blocks `.Blood` + proxy)
- [x] `b7ede4e0f` (`pkg/download/`): `BC-3` (`RetryPolicy { Finite | Infinite }`), `BIO-1` & `BIO-2` (`DashScopeLevel` / `DashSubElement` / `SegmentAddressing` / `SegmentTimelineRepeat`), `BIO-3` (`HlsEncryption` / `PendingByteRange` / `PendingSegment` / `PlaylistPhase`), `BIO-8` (`HttpTransferPlan` / `SingleStreamState` / `ChunkState` / `TransferOutcome`)
- [x] `5666b2d77` (`pkg/postproc/`): `BIO-4` (`MediaTransform` / `SidecarPolicy` / `MetadataPolicy` + `defer` cleanup), `BIO-16` (`AudioQuality` / `AudioTarget`, `"best"` -> VBR `"0"`), `BIO-17` (`SubtitleSelection` / `SubtitleFormatPolicy` / `SubtitlePayload`)
- [x] `adcae90ca` (`apps/bloodstream/`, `pkg/cli/`, `pkg/server/`): `BC-1` (`JobPhase` + atomic `claim_next`), `BC-2` (`CliCommand` / `MediaAction`, `serve` before config merge, `--skip-download` sidecars), `BC-8` (`FilterPredicate`, `[height?]`), `BC-10` (`CancelToken`, `BenchmarkMode`, `parse_download_backend`)

### Wave 2: Website, WebGL, Docs, PWA & MV3 Extension (`19` items, 4 commits — 100% of JS/Web/Ext done)
- [x] `e344d8106` (`site/`, `site/assets/`, `site/docs/`): `WEB-1`..`WEB-10` (`UiPrefsStore` `{ themeChanged, langChanged }`, `SceneLifecycle` fixing Canvas2D Hero freeze & WebGL2->2D fallback, Lab 3-FSM, Docs `DaemonCheckState` / `BuilderMode` / `PipelineExplorer` / `DrawerState` (`inert`) / `EvalResult` + `[height?]` parity, `CopyState` `WeakMap`)
- [x] `cf071d712` (`site/app/`): `AE-1`, `AE-2`, `AE-3`, `AE-6`, `AE-7`, `AE-9` (`DaemonConnection` / `DaemonPopover`, `InspectState` / `FormatSelection`, `DownloadSubmitState` / `DaemonJob` / `DemoJob` with reload normalization, keyed `CopyState`, atomic `CORE_SHELL` SW `v4`, `InstallPromptState`)
- [x] `942279382` + `c718f9cc9` (`ext/`): `AE-4`, `AE-5`, `AE-8` (`TabBadgeState` + `alarms` permission + SW-wake reconcile, Popup FSMs, Options FSM + serialized `BS.saveConfig()` promise queue)

## Remaining Backlog (`20 / 54` — Blood Medium & Low)

> **Coordination note:** Wave 3 touches shared `pkg/model/types.blood` (`BC-5`, `BC-6`, `BC-7`, `BC-11`, `BIO-13`). Land the `pkg/model` contract commit first (or update all dependent callers together) before fanning out parallel `pkg/*` workers.

### Wave 3: Blood Medium (`13` items)
- [ ] `BC-4` (`apps/bloodstream/pipeline.blood`): outer `MediaTransform` / `PipelineArtifact` + `defer` temp cleanup on `?` error paths (`video_tmp`/`audio_tmp`/`dl_path`) & container precedence alignment with `select_formats_for_opts`.
- [ ] `BC-5` (`pkg/model/types.blood`, `pkg/cli/format_select.blood`, `apps/bloodstream/pipeline.blood`, `pkg/cli/output.blood`): `DownloadPlan { Single | Merge }` -> `ResolvedDownload` (eliminate `needs_merge` vs `audio: Option<Format>` invariant & empty `output_path` sentinel).
- [ ] `BC-6` (`pkg/model/types.blood`, `pkg/cli/format_select.blood`, `pkg/cli/output.blood`): `StreamKind`, `FormatAccess { Playable | DrmProtected }`, `FileSize { Unknown | Approx | Exact }`.
- [ ] `BC-7` (`pkg/model/types.blood`, `apps/bloodstream/pipeline.blood`, `pkg/server/api.blood`): `ExtractedMedia { Single | Playlist }` + `MediaDuration { Live | Vod | Unknown }` + deduplicate `ensure_fallback_format`.
- [ ] `BC-9` (`pkg/cli/args.blood`): `ConfigLexState` (fail on unterminated quote or trailing `\` at EOL).
- [ ] `BC-11` (`pkg/model/types.blood`, `pkg/model/transport.blood`, `pkg/net/blood_transport.blood`): `ByteRange`, `TransferStart { Fresh | ResumeFrom }`, `ResolvedBackend { Blood | Curl }`.
- [ ] `BIO-9` (`pkg/net/blood_transport.blood`): shared `RedirectStep` + `FileWriteMode { Truncate | ResumeAt }` verifying `206` `Content-Range` start & surfacing `200 OK` downgrade.
- [ ] `BIO-10` (`pkg/download/hls.blood`): `HlsPlaylistParse { Undetermined | Master | Media }` in `parse_hls_formats`.
- [ ] `BIO-11` (`pkg/download/hls.blood`, `pkg/download/dash.blood`): atomic `FragmentState { Pending | WritingTemp | Committed }`, `InitTracker`, `Map` caches instead of parallel `Vec`s.
- [ ] `BIO-12` (`pkg/download/http_dl.blood`): `HeadProbeResult` -> `ContentProbe` (avoid `GET Range: bytes=0-0` after explicit `Accept-Ranges: none`).
- [ ] `BIO-13` (`pkg/model/types.blood`, `pkg/download/progress.blood`): `ProgressState` + `TerminalProgressMode { Silent | Plain | AnsiColor }`.
- [ ] `BIO-14` (`pkg/net/cookies.blood`): `BrowserCookieSource`, `OpenedCookieDb` (PID/nonce unique temp DB path), `CookieExpiry { Session | Expired | AtUnix }`, `CookieDomainScope`.
- [ ] `BIO-15` (`pkg/extract_core/html_scan.blood`): `JsonScanState` with delimiter stack in `extract_balanced_json`.

### Wave 4: Blood Low (`7` items)
- [ ] `BC-12` (`pkg/model/types.blood`, `pkg/cli/args.blood`): `OverwritePolicy`, `PlaylistPolicy`, `LogVerbosity`, `ProgressUi`, `SubtitlePolicy` (remove or wire dead `force_overwrites` / `yes_playlist`).
- [ ] `BC-13` (`pkg/cli/template.blood`): `TemplateTarget { Filename | Print }`, `IntPad`, `TemplateConv`.
- [ ] `BC-14` (`pkg/model/error.blood`): tagged `enum AppError` (scope `status: u16` to `.HttpStatus`).
- [ ] `BIO-18` (`pkg/extract_core/html_scan.blood`, `pkg/extract_core/generic.blood`): `MediaElement { Video | Audio | Source | Track }`.
- [ ] `BIO-19` (`pkg/postproc/ffmpeg.blood`): `ContainerFormat` enum.
- [ ] `BIO-20` (`pkg/extract_core/html_scan.blood`): `EntityToken` enum.
- [ ] `BIO-21` (`pkg/extract_core/generic.blood`, `pkg/download/dash.blood`): shared `IsoDurPhase` parser.

## Separate Performance Follow-Up
- [ ] Investigate why `bench/run.py` 8-conn Range against Python `ThreadingHTTPServer` takes ~219 ms (4 MiB) / ~1042 ms (8 MiB) while native Blood loopback `POST /api/benchmark` hits 272-381 MiB/s.

## Resume Quick-Ref
```sh
export PATH="$HOME/.blood/bin:$PATH"
blood check && blood lint && blood test
blood build bloodstream.main -o ./bloodstream.new && mv -f ./bloodstream.new ./bloodstream
# Use temporary port 17474 for E2E / Playwright checks (never overwrite a running ./bloodstream)
./bloodstream serve --host 127.0.0.1 --port 17474 --web-dir site --out-dir /tmp/bs_e2e
```
