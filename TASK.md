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
- **Codebase:** `53` `.blood` files, `19,760` Blood LOC
- **Binary:** `./bloodstream` (`9.6 MiB`, `10,082,360` bytes, gitignored)
- **Tests:** `130/130` passed, `0` lint errors / `0` lint warnings
- **Branch:** `master` (5 local commits ahead of `origin/master`, clean)

## Completed (`47 / 54`)

### Wave 1: Blood Core & IO (`15` items, 4 commits)
- [x] `639c95f1a` (`pkg/net/`): `BIO-5` (`CurlTransferMode`, `Accept-Encoding: identity`), `BIO-6` (`HeaderBlockParser` / `ParsedCurlHeaders`), `BIO-7` (`TransportPlan`, blocks `.Blood` + proxy)
- [x] `b7ede4e0f` (`pkg/download/`): `BC-3` (`RetryPolicy { Finite | Infinite }`), `BIO-1` & `BIO-2` (`DashScopeLevel` / `DashSubElement` / `SegmentAddressing` / `SegmentTimelineRepeat`), `BIO-3` (`HlsEncryption` / `PendingByteRange` / `PendingSegment` / `PlaylistPhase`), `BIO-8` (`HttpTransferPlan` / `SingleStreamState` / `ChunkState` / `TransferOutcome`)
- [x] `5666b2d77` (`pkg/postproc/`): `BIO-4` (`MediaTransform` / `SidecarPolicy` / `MetadataPolicy` + `defer` cleanup), `BIO-16` (`AudioQuality` / `AudioTarget`, `"best"` -> VBR `"0"`), `BIO-17` (`SubtitleSelection` / `SubtitleFormatPolicy` / `SubtitlePayload`)
- [x] `adcae90ca` (`apps/bloodstream/`, `pkg/cli/`, `pkg/server/`): `BC-1` (`JobPhase` + atomic `claim_next`), `BC-2` (`CliCommand` / `MediaAction`, `serve` before config merge, `--skip-download` sidecars), `BC-8` (`FilterPredicate`, `[height?]`), `BC-10` (`CancelToken`, `BenchmarkMode`, `parse_download_backend`)

### Wave 2: Website, WebGL, Docs, PWA & MV3 Extension (`19` items, 4 commits — 100% of JS/Web/Ext done)
- [x] `e344d8106` (`site/`, `site/assets/`, `site/docs/`): `WEB-1`..`WEB-10` (`UiPrefsStore` `{ themeChanged, langChanged }`, `SceneLifecycle` fixing Canvas2D Hero freeze & WebGL2->2D fallback, Lab 3-FSM, Docs `DaemonCheckState` / `BuilderMode` / `PipelineExplorer` / `DrawerState` (`inert`) / `EvalResult` + `[height?]` parity, `CopyState` `WeakMap`)
- [x] `cf071d712` (`site/app/`): `AE-1`, `AE-2`, `AE-3`, `AE-6`, `AE-7`, `AE-9` (`DaemonConnection` / `DaemonPopover`, `InspectState` / `FormatSelection`, `DownloadSubmitState` / `DaemonJob` / `DemoJob` with reload normalization, keyed `CopyState`, atomic `CORE_SHELL` SW `v4`, `InstallPromptState`)
- [x] `942279382` + `c718f9cc9` (`ext/`): `AE-4`, `AE-5`, `AE-8` (`TabBadgeState` + `alarms` permission + SW-wake reconcile, Popup FSMs, Options FSM + serialized `BS.saveConfig()` promise queue)

### Wave 3: Blood Medium (`13` items, 4 commits)
- [x] `065f0d5c6` (`pkg/model/`, callers): `BC-5` (`DownloadPlan` / `ResolvedDownload`), `BC-6` (`StreamKind` / `FormatAccess` / `FileSize`), `BC-7` (`MediaDuration` / `ExtractedMedia` / shared `MediaInfo.with_fallback_format`), `BC-11` (`ByteRange` / `TransferStart` / `TransferWrite` / `ResolvedBackend`), `BIO-13` (`ProgressUnits` / `ProgressState` / `TerminalProgressMode`)
- [x] `2a57195c9` (`pkg/net/`, `apps/bloodstream/pipeline.blood`): `BIO-9` (shared `RedirectStep`, `FileWriteMode`, `parse_content_range_start`, `resolve_file_write_mode`), `BIO-14` (`CookieExpiry`, `CookieDomainScope`, `BrowserCookieSource`, `OpenedCookieDb` with unique PID/nonce temp DB path + `errdefer` cleanup)
- [x] `2813363e0` (`pkg/download/`, `pkg/extract_core/`): `BIO-10` (`HlsPlaylistParse` / `HlsPlaylistKind` / `classify_hls_playlist`), `BIO-11` (`FragmentState` atomic `.tmp` + rename, `Map` caches, `InitTracker`), `BIO-12` (`HeadProbeResult` / `ContentProbe`), `BIO-15` (`JsonDelimiter` / `JsonScanState`)
- [x] `824207c59` (`pkg/cli/`, `pkg/postproc/`, `apps/bloodstream/`): `BC-9` (`ConfigLexState`, strict EOF quote/escape errors), `BC-4` (`PipelineArtifact` / `SingleDownloadTarget` + `defer`/`errdefer` cleanup + `postproc.planned_output_ext`)

## Remaining Backlog (`7 / 54` — Blood Low)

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
