/* Bloodstream Homepage Interactions: WebGL2 Hero, Client-Side Splitscreen Media Lab,
 * Estimator, Open-Protocol Pipeline Router, Surface Switcher.
 * Zero server uploads; daemon probe strictly targets 127.0.0.1:7474.
 */
(function () {
  "use strict";

  var ui = window.BloodstreamUI;
  var webgl = window.BloodstreamWebGL;
  var dict = window.BLOODSTREAM_HOME_I18N || { en: {} };
  var LOCAL_DAEMON = "http://127.0.0.1:7474";

  function isLoopbackPage() {
    var h = (window.location.hostname || "").toLowerCase();
    return h === "127.0.0.1" || h === "localhost" || h === "[::1]";
  }

  var ACTIVE_DAEMON = (isLoopbackPage() && window.location.port === "7474")
    ? window.location.origin
    : LOCAL_DAEMON;

  var COPY_FAILED_LABELS = {
    en: "Failed",
    nl: "Mislukt",
    zh: "失败"
  };

  function currentLang() {
    return ui ? ui.getLang() : "en";
  }

  function t(key, vars) {
    var lang = currentLang();
    var pack = dict[lang] || dict.en || {};
    var fallback = dict.en || {};
    var text = pack[key] != null ? pack[key] : (fallback[key] != null ? fallback[key] : key);
    if (vars) {
      Object.keys(vars).forEach(function (k) {
        text = text.replace(new RegExp("\\{" + k + "\\}", "g"), String(vars[k]));
      });
    }
    return text;
  }

  function copyFailedText() {
    var lang = currentLang();
    return COPY_FAILED_LABELS[lang] || COPY_FAILED_LABELS.en;
  }

  function formatBytes(bytes) {
    var n = Number(bytes) || 0;
    if (n < 1024) return n + " B";
    var units = ["KiB", "MiB", "GiB"];
    var idx = -1;
    do { n /= 1024; idx += 1; } while (n >= 1024 && idx < units.length - 1);
    return n.toFixed(n >= 100 ? 0 : 1) + " " + units[idx];
  }

  function formatDuration(ms) {
    if (ms < 1000) return Math.max(1, Math.round(ms)) + " ms";
    return (ms / 1000).toFixed(ms < 10000 ? 2 : 1) + " s";
  }

  function initInkDefs() {
    var host = document.getElementById("bs-svg-defs");
    if (host && ui) host.innerHTML = ui.svgInkDefs();
  }

  /* =========================================================================
   * Copy-to-Clipboard Feedback FSM (WEB-8)
   *   WeakMap<Element, CopyState>
   *   CopyState:
   *     { kind: "Idle" }
   *   | { kind: "Copying" }
   *   | { kind: "Copied", timerId: number }
   *   | { kind: "Failed", timerId: number }
   * ========================================================================= */
  var copyStates = new WeakMap();
  var copyButtons = [];

  function getCopyState(btn) {
    return copyStates.get(btn) || { kind: "Idle" };
  }

  function clearCopyTimer(btn) {
    var st = copyStates.get(btn);
    if (st && st.timerId) {
      window.clearTimeout(st.timerId);
    }
  }

  function renderCopyButton(btn) {
    if (!btn) return;
    var st = getCopyState(btn);
    if (st.kind === "Copied") {
      btn.classList.add("is-copied");
      btn.setAttribute("data-copy-state", "copied");
      btn.textContent = t("hero.copied");
    } else if (st.kind === "Failed") {
      btn.classList.remove("is-copied");
      btn.setAttribute("data-copy-state", "failed");
      btn.textContent = copyFailedText();
    } else {
      btn.classList.remove("is-copied");
      btn.removeAttribute("data-copy-state");
      btn.textContent = t("hero.copy");
    }
  }

  function setCopyState(btn, nextState) {
    if (!btn) return;
    clearCopyTimer(btn);
    copyStates.set(btn, nextState);
    renderCopyButton(btn);
  }

  function resetCopyButton(btn) {
    setCopyState(btn, { kind: "Idle" });
  }

  function renderAllCopyButtons() {
    for (var i = 0; i < copyButtons.length; i++) {
      renderCopyButton(copyButtons[i]);
    }
  }

  function fallbackExecCopy(text) {
    try {
      var ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      var ok = document.execCommand("copy") === true;
      document.body.removeChild(ta);
      return ok;
    } catch (_) {
      return false;
    }
  }

  function writeClipboard(text) {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      return navigator.clipboard.writeText(text).then(
        function () { return true; },
        function () { return fallbackExecCopy(text); }
      );
    }
    return Promise.resolve(fallbackExecCopy(text));
  }

  function bindCopyButtons(heroScene) {
    copyButtons = Array.prototype.slice.call(document.querySelectorAll("[data-copy-text]"));
    copyButtons.forEach(function (btn) {
      copyStates.set(btn, { kind: "Idle" });
      btn.addEventListener("click", function () {
        var text = btn.getAttribute("data-copy-text") || "";
        if (heroScene && heroScene.triggerPulse) heroScene.triggerPulse();
        setCopyState(btn, { kind: "Copying" });
        writeClipboard(text).then(function (ok) {
          var timerId = window.setTimeout(function () {
            setCopyState(btn, { kind: "Idle" });
          }, 1300);
          setCopyState(btn, ok
            ? { kind: "Copied", timerId: timerId }
            : { kind: "Failed", timerId: timerId });
        });
      });
    });
  }

  /* =========================================================================
   * Client-Side Splitscreen Media Lab (WEB-1 + WEB-5)
   *   3 orthogonal FSMs + single render():
   *     DaemonState:   Probing{reqId,abort,timerId} | Online{liveEnabled} | Offline
   *     WorkloadState: Preset{presetId} | InspectingFile{seq,fileName,fileSize,prevPresetId}
   *                  | LocalFile{info,fallbackPresetId}
   *     RaceState:     Idle | FetchingLive{reqId,abort,timerId}
   *                  | Animating{phase,cfg,...} | StaticReduced{cfg}
   *   RacePhase: "Idle" | "BootStall" | "BothRacing" | "FastFinished" | "Complete"
   * ========================================================================= */
  var PRESETS = {
    range16: { sizeMiB: 16, baseMs: 316,  fastMs: 32,  baseBoot: 216, chunks: 16, mode: "range" },
    range50: { sizeMiB: 50, baseMs: 989,  fastMs: 101, baseBoot: 216, chunks: 16, mode: "range" },
    hls32:   { sizeMiB: 16, baseMs: 1334, fastMs: 228, baseBoot: 216, chunks: 32, mode: "hls" },
    dash4k:  { sizeMiB: 64, baseMs: 2140, fastMs: 295, baseBoot: 216, chunks: 24, mode: "dash" }
  };

  function inspectLocalFile(file) {
    var headSlice = file.slice(0, Math.min(file.size, 65536));
    var hashSlice = file.slice(0, Math.min(file.size, 16 * 1024 * 1024));
    var nameLow = (file.name || "").toLowerCase();

    var readHead = headSlice.arrayBuffer();
    var tHash0 = performance.now();
    var readHash = hashSlice.arrayBuffer().then(function (buf) {
      if (window.crypto && window.crypto.subtle && window.crypto.subtle.digest) {
        return window.crypto.subtle.digest("SHA-256", buf).then(function (dig) {
          var bytes = new Uint8Array(dig);
          var hex = "";
          for (var i = 0; i < 6; i++) {
            hex += bytes[i].toString(16).padStart(2, "0");
          }
          return { hash: hex + "...", ms: Math.max(1, Math.round(performance.now() - tHash0)) };
        });
      }
      return { hash: "n/a", ms: 0 };
    });

    return Promise.all([readHead, readHash]).then(function (pair) {
      var headBuf = pair[0];
      var hashInfo = pair[1];
      var bytes = new Uint8Array(headBuf);
      var ascii = "";
      for (var i = 0; i < Math.min(bytes.length, 65536); i++) {
        var c = bytes[i];
        ascii += (c >= 32 && c < 127) ? String.fromCharCode(c) : " ";
      }

      var kind = "Binary stream";
      var meta = "Range chunkable";
      var detectedMode = "range";
      var chunkCount = Math.max(8, Math.min(32, Math.ceil(file.size / (512 * 1024)) || 16));

      if (nameLow.endsWith(".m3u8") || ascii.indexOf("#EXTM3U") !== -1) {
        kind = "HLS M3U8";
        var segs = (ascii.match(/#EXTINF/g) || []).length;
        var hasAes = ascii.indexOf("AES-128") !== -1;
        meta = segs + " segments" + (hasAes ? " + AES-128" : "");
        chunkCount = Math.max(8, Math.min(32, segs || 16));
        detectedMode = "hls";
      } else if (nameLow.endsWith(".mpd") || ascii.indexOf("<MPD") !== -1) {
        kind = "DASH MPD";
        var reps = (ascii.match(/<Representation/g) || []).length;
        meta = reps + " representations";
        chunkCount = Math.max(8, Math.min(24, reps * 4 || 16));
        detectedMode = "dash";
      } else if (bytes.length >= 12 && ascii.slice(4, 8) === "ftyp") {
        kind = "MP4 / ISO BMFF";
        var brand = ascii.slice(8, 12).trim();
        var hasMoov = ascii.indexOf("moov") !== -1;
        meta = "brand=" + (brand || "isom") + (hasMoov ? ", faststart moov" : ", fragmented/tail moov");
      } else if (bytes.length >= 4 && bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3) {
        kind = "WebM / Matroska";
        meta = "EBML header valid";
      } else if (bytes.length >= 3 && ascii.slice(0, 3) === "ID3") {
        kind = "MP3 Audio";
        meta = "ID3 tag header";
      }

      return {
        name: file.name,
        size: file.size,
        kind: kind,
        meta: meta,
        mode: detectedMode,
        chunks: chunkCount,
        hash: hashInfo.hash,
        hashMs: hashInfo.ms
      };
    });
  }

  function initSplitscreenLab() {
    var glCanvas = document.getElementById("split-gl-canvas");
    var hudCanvas = document.getElementById("split-hud-canvas");
    var scene = webgl ? webgl.createSplitscreenScene(glCanvas, hudCanvas) : null;
    if (!scene) return null;

    var presetBtns = Array.prototype.slice.call(document.querySelectorAll("[data-lab-preset]"));
    var lanesInput = document.getElementById("lab-lanes");
    var lanesVal = document.getElementById("lab-lanes-val");
    var runBtn = document.getElementById("lab-run");
    var dropzone = document.getElementById("lab-dropzone");
    var fileInput = document.getElementById("lab-file-input");
    var dropTitle = document.getElementById("lab-drop-title");
    var dropSub = document.getElementById("lab-drop-sub");
    var liveToggle = document.getElementById("lab-live-toggle");
    var daemonStatus = document.getElementById("lab-daemon-status");
    var analysisEl = document.getElementById("lab-analysis");
    var shareBar = document.getElementById("lab-share-bar");
    var shareSummary = document.getElementById("lab-share-summary");
    var cardBtn = document.getElementById("lab-card-btn");
    var linkBtn = document.getElementById("lab-link-btn");
    var shareResultBtn = document.getElementById("lab-share-btn");

    var probeSeq = 0;
    var inspectSeq = 0;
    var benchSeq = 0;
    var initialQuery = (function () {
      try {
        var sp = new URLSearchParams(window.location.search);
        var qPreset = sp.get("preset");
        var qLanes = Number(sp.get("lanes"));
        return {
          preset: qPreset && PRESETS[qPreset] ? qPreset : "range50",
          lanes: Number.isFinite(qLanes) && qLanes >= 2 ? Math.max(2, Math.min(16, Math.round(qLanes))) : null
        };
      } catch (_) {
        return { preset: "range50", lanes: null };
      }
    })();

    var initialLanes = initialQuery.lanes != null
      ? initialQuery.lanes
      : Math.max(2, Math.min(16, Number(lanesInput && lanesInput.value) || 8));
    if (lanesInput) lanesInput.value = String(initialLanes);

    var latestBench = {
      ratio: 9.8,
      workload: "50 MiB Range",
      lanes: initialLanes,
      fastRate: 497.4,
      baseRate: 50.6,
      fastMs: 101,
      baseMs: 989,
      live: false
    };

    var labState = {
      lanes: initialLanes,
      dragDepth: 0,
      daemon: isLoopbackPage() ? { kind: "Idle" } : { kind: "PublicHost" },
      workload: { kind: "Preset", presetId: initialQuery.preset },
      race: { kind: "Idle" },
      analysis: { kind: "None" }
    };

    function currentWorkloadLabel() {
      if (labState.workload.kind === "LocalFile") {
        return labState.workload.info.kind + " (" + formatBytes(labState.workload.info.size) + ")";
      }
      var id = activePresetId();
      var key = "lab.preset." + id;
      return t(key);
    }

    function buildChallengeUrl() {
      var origin = (window.location.protocol === "https:" && !isLoopbackPage())
        ? window.location.origin
        : "https://bdle.stream";
      return origin + "/?preset=" + encodeURIComponent(activePresetId()) + "&lanes=" + encodeURIComponent(String(labState.lanes)) + "#lab";
    }

    function updateShareBar(ready) {
      if (shareSummary) {
        shareSummary.textContent = t("lab.share.summary", {
          ratio: latestBench.ratio.toFixed(1),
          workload: latestBench.workload,
          lanes: latestBench.lanes
        });
      }
      if (shareBar && ready != null) {
        shareBar.classList.toggle("is-ready", Boolean(ready));
      }
    }

    function activePresetId() {
      if (labState.workload.kind === "Preset") return labState.workload.presetId;
      if (labState.workload.kind === "InspectingFile") return labState.workload.prevPresetId;
      return labState.workload.fallbackPresetId;
    }

    function syncSceneLabels() {
      scene.setState({
        baseLabel: t("lab.baseLabel"),
        fastLabel: t("lab.fastLabel"),
        bootLabel: t("lab.bootLabel")
      });
    }

    function render() {
      // 1. Workload presets
      presetBtns.forEach(function (btn) {
        var active = labState.workload.kind === "Preset" &&
          btn.getAttribute("data-lab-preset") === labState.workload.presetId;
        btn.classList.toggle("is-active", active);
        btn.setAttribute("aria-pressed", active ? "true" : "false");
      });

      // 2. Lanes slider display
      if (lanesVal) lanesVal.textContent = String(labState.lanes);

      // 3. Run button state
      var raceRunning = labState.race.kind === "FetchingLive" ||
        (labState.race.kind === "Animating" && labState.race.phase !== "Complete");
      if (runBtn) {
        runBtn.disabled = raceRunning || labState.workload.kind === "InspectingFile";
        runBtn.textContent = raceRunning ? t("lab.running") : t("lab.run");
      }

      // 4. Dropzone drag state & workload description
      if (dropzone) {
        dropzone.classList.toggle("is-dragover", labState.dragDepth > 0);
      }
      if (dropTitle && dropSub) {
        if (labState.workload.kind === "LocalFile") {
          var info = labState.workload.info;
          dropTitle.textContent = t("lab.drop.loaded", { name: info.name, size: formatBytes(info.size) });
          dropSub.textContent = t("lab.drop.detail", {
            kind: info.kind,
            hash: info.hash,
            hashMs: info.hashMs,
            meta: info.meta
          });
        } else if (labState.workload.kind === "InspectingFile") {
          dropTitle.textContent = t("lab.drop.loaded", {
            name: labState.workload.fileName,
            size: formatBytes(labState.workload.fileSize)
          });
          dropSub.textContent = t("lab.drop.sub");
        } else {
          dropTitle.textContent = t("lab.drop.title");
          dropSub.textContent = t("lab.drop.sub");
        }
      }

      // 5. Daemon toggle & status
      if (liveToggle && daemonStatus) {
        if (labState.daemon.kind === "PublicHost") {
          liveToggle.hidden = true;
          liveToggle.disabled = true;
          liveToggle.checked = false;
          daemonStatus.textContent = t("lab.daemon.public");
        } else if (labState.daemon.kind === "Idle") {
          liveToggle.hidden = false;
          liveToggle.disabled = false;
          liveToggle.checked = false;
          daemonStatus.textContent = t("lab.daemon.idle");
        } else if (labState.daemon.kind === "Probing") {
          liveToggle.hidden = false;
          liveToggle.disabled = true;
          liveToggle.checked = true;
          daemonStatus.textContent = t("lab.daemon.probing");
        } else if (labState.daemon.kind === "Online") {
          liveToggle.hidden = false;
          liveToggle.disabled = false;
          liveToggle.checked = Boolean(labState.daemon.liveEnabled);
          daemonStatus.textContent = t("lab.daemon.online");
        } else {
          liveToggle.hidden = false;
          liveToggle.disabled = false;
          liveToggle.checked = false;
          daemonStatus.textContent = t("lab.daemon.offline");
        }
      }

      // 6. Analysis banner (always hidden on browser-model runs)
      if (analysisEl) {
        if (labState.analysis.kind === "LiveDone") {
          analysisEl.hidden = false;
          analysisEl.textContent = t("lab.liveDone", {
            bytes: labState.analysis.bytes,
            base: labState.analysis.base,
            fast: labState.analysis.fast,
            ratio: labState.analysis.ratio
          });
        } else if (labState.analysis.kind === "LiveErr") {
          analysisEl.hidden = false;
          analysisEl.textContent = t("lab.liveErr", { error: labState.analysis.error });
        } else {
          analysisEl.hidden = true;
          analysisEl.textContent = "";
        }
      }
    }

    function cancelDaemonProbe() {
      if (labState.daemon.kind === "Probing") {
        if (labState.daemon.timerId) window.clearTimeout(labState.daemon.timerId);
        if (labState.daemon.abort) labState.daemon.abort.abort();
      }
    }

    function probeLocalDaemon(enableOnSuccess) {
      // Strictly user-initiated on loopback only - never probes from public hosts.
      if (!isLoopbackPage()) return;
      cancelDaemonProbe();
      var reqId = ++probeSeq;
      var ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
      var timerId = ctrl ? window.setTimeout(function () { ctrl.abort(); }, 1000) : 0;
      labState.daemon = { kind: "Probing", reqId: reqId, abort: ctrl, timerId: timerId };
      render();

      fetch(ACTIVE_DAEMON + "/api/health", { cache: "no-store", signal: ctrl ? ctrl.signal : undefined })
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (data) {
          if (labState.daemon.kind !== "Probing" || labState.daemon.reqId !== reqId) return;
          if (data && data.status === "ok" && data.engine === "blood") {
            labState.daemon = { kind: "Online", liveEnabled: Boolean(enableOnSuccess) };
          } else {
            labState.daemon = { kind: "Offline" };
          }
          render();
        })
        .catch(function () {
          if (labState.daemon.kind !== "Probing" || labState.daemon.reqId !== reqId) return;
          labState.daemon = { kind: "Offline" };
          render();
        })
        .finally(function () {
          if (timerId) window.clearTimeout(timerId);
        });
    }

    function cancelActiveRace() {
      if (labState.race.kind === "FetchingLive") {
        if (labState.race.timerId) window.clearTimeout(labState.race.timerId);
        if (labState.race.abort) labState.race.abort.abort();
        benchSeq += 1;
      }
      scene.setRaceTick(null);
      labState.race = { kind: "Idle" };
    }

    function computeRaceParams(cfg, lanesCount) {
      var scale = 8 / Math.max(lanesCount, 1);
      var fastTargetMs = cfg.customFastMs != null
        ? Math.max(1, cfg.customFastMs)
        : Math.max(18, cfg.fastMs * Math.pow(scale, 0.72));
      var baseTargetMs = cfg.customBaseMs != null
        ? Math.max(1, cfg.customBaseMs)
        : Math.max(1, cfg.baseMs);
      var bootMs = cfg.bootMs != null ? cfg.bootMs : 216;
      var totalBaseVisMs = bootMs + baseTargetMs;
      var totalRaceVisMs = Math.max(totalBaseVisMs, fastTargetMs);
      var visualSpanMs = Math.max(2400, Math.min(4400, totalRaceVisMs * 2.2));
      return {
        fastTargetMs: fastTargetMs,
        baseTargetMs: baseTargetMs,
        bootMs: bootMs,
        totalBaseVisMs: totalBaseVisMs,
        totalRaceVisMs: totalRaceVisMs,
        simScale: totalRaceVisMs / visualSpanMs,
        targetRatio: baseTargetMs / Math.max(fastTargetMs, 1),
        chunkN: cfg.chunks || 16
      };
    }

    function applyStaticReducedRace(cfg, isUserRun) {
      var curLanes = labState.lanes;
      var params = computeRaceParams(cfg, curLanes);
      var avgBaseRate = cfg.sizeMiB / Math.max(params.baseTargetMs / 1000, 0.001);
      var avgFastRate = cfg.sizeMiB / Math.max(params.fastTargetMs / 1000, 0.001);
      latestBench = {
        ratio: params.targetRatio,
        workload: currentWorkloadLabel(),
        lanes: curLanes,
        fastRate: avgFastRate,
        baseRate: avgBaseRate,
        fastMs: params.fastTargetMs,
        baseMs: params.baseTargetMs,
        live: labState.analysis.kind === "LiveDone"
      };
      updateShareBar(Boolean(isUserRun));

      labState.race = { kind: "StaticReduced", cfg: cfg };
      scene.setRaceTick(null);
      scene.setState({
        phase: "FastFinished",
        lanes: curLanes,
        baseProgress: 0.42,
        fastProgress: 1.0,
        baseMs: params.totalBaseVisMs * 0.42,
        fastMs: params.fastTargetMs,
        baseBooting: false,
        fastDoneAt: 0,
        baseRate: avgBaseRate,
        // Fast stream is already completed (fastProgress === 1.0), so current throughput is 0.
        fastRate: 0,
        speedupLabel: params.targetRatio.toFixed(1) + "x",
        chunks: new Array(params.chunkN).fill(1),
        baseHistory: [
          0,
          avgBaseRate * 0.74,
          avgBaseRate * 0.94,
          avgBaseRate,
          avgBaseRate * 0.98,
          avgBaseRate * 0.96,
          avgBaseRate,
          avgBaseRate * 0.98
        ],
        fastHistory: [
          0,
          avgFastRate * 0.62,
          avgFastRate * 0.96,
          avgFastRate * 1.03,
          avgFastRate,
          avgFastRate * 0.92,
          0,
          0
        ]
      });
      render();
    }

    function startRace(cfg, isUserRun) {
      cancelActiveRace();

      if (webgl && webgl.isReducedMotion) {
        applyStaticReducedRace(cfg, isUserRun);
        return;
      }

      var params = computeRaceParams(cfg, labState.lanes);
      var startBaseRate = cfg.sizeMiB / Math.max(params.baseTargetMs / 1000, 0.001);
      var startFastRate = cfg.sizeMiB / Math.max(params.fastTargetMs / 1000, 0.001);
      latestBench = {
        ratio: params.targetRatio,
        workload: currentWorkloadLabel(),
        lanes: labState.lanes,
        fastRate: startFastRate,
        baseRate: startBaseRate,
        fastMs: params.fastTargetMs,
        baseMs: params.baseTargetMs,
        live: labState.analysis.kind === "LiveDone"
      };
      updateShareBar(false);
      var anim = {
        kind: "Animating",
        phase: params.bootMs > 0 ? "BootStall" : "BothRacing",
        cfg: cfg,
        simWallElapsedMs: 0,
        fastDoneAtMs: 0,
        chunks: new Array(params.chunkN).fill(0),
        baseHistory: [],
        fastHistory: [],
        lastSampleElapsedMs: -40
      };
      labState.race = anim;

      scene.setState({
        phase: anim.phase,
        lanes: labState.lanes,
        baseProgress: 0,
        fastProgress: 0,
        baseMs: 0,
        fastMs: 0,
        baseBooting: params.bootMs > 0,
        fastDoneAt: 0,
        baseRate: 0,
        fastRate: 0,
        speedupLabel: "",
        chunks: anim.chunks.slice(),
        baseHistory: [],
        fastHistory: []
      });

      scene.setRaceTick(function (now, dt) {
        if (labState.race !== anim) return;
        var curLanes = labState.lanes;
        anim.simWallElapsedMs += dt;
        var simMs = anim.simWallElapsedMs * params.simScale;

        var bootActive = simMs < params.bootMs;
        var baseBodyMs = Math.max(0, simMs - params.bootMs);
        var baseProg = Math.min(1, baseBodyMs / Math.max(params.baseTargetMs, 1));
        var fastProg = Math.min(1, simMs / Math.max(params.fastTargetMs, 1));

        if (fastProg >= 1 && anim.fastDoneAtMs === 0) {
          anim.fastDoneAtMs = now;
        }

        if (baseProg >= 1 && fastProg >= 1) {
          anim.phase = "Complete";
        } else if (fastProg >= 1) {
          anim.phase = "FastFinished";
        } else if (bootActive) {
          anim.phase = "BootStall";
        } else {
          anim.phase = "BothRacing";
        }

        for (var i = 0; i < params.chunkN; i++) {
          if (fastProg >= 1) {
            anim.chunks[i] = 1;
          } else {
            var wave = Math.floor(i / curLanes);
            var laneIdx = i % curLanes;
            var startFrac = (wave * curLanes) / params.chunkN;
            var endFrac = Math.min(1, ((wave + 1) * curLanes) / params.chunkN);
            var localSpan = Math.max(0.08, endFrac - startFrac);
            var jitter = 0.85 + ((laneIdx * 37) % 10) * 0.03;
            anim.chunks[i] = Math.max(0, Math.min(1, ((fastProg * jitter) - startFrac * 0.85) / localSpan));
          }
        }

        var avgFastRate = cfg.sizeMiB / Math.max(params.fastTargetMs / 1000, 0.001);
        var avgBaseRate = cfg.sizeMiB / Math.max(params.baseTargetMs / 1000, 0.001);
        var curFastRate = fastProg < 1 ? avgFastRate * (0.78 + Math.sin(anim.simWallElapsedMs * 0.025) * 0.16) : 0;
        var curBaseRate = (!bootActive && baseProg < 1) ? avgBaseRate * (0.86 + Math.cos(anim.simWallElapsedMs * 0.015) * 0.12) : 0;

        if (anim.fastHistory.length === 0 || (anim.simWallElapsedMs - anim.lastSampleElapsedMs >= 36) || anim.phase === "Complete") {
          anim.lastSampleElapsedMs = anim.simWallElapsedMs;
          anim.baseHistory.push(curBaseRate);
          anim.fastHistory.push(curFastRate);
          if (anim.baseHistory.length > 96) anim.baseHistory.shift();
          if (anim.fastHistory.length > 96) anim.fastHistory.shift();
        }

        scene.setState({
          phase: anim.phase,
          lanes: curLanes,
          baseProgress: baseProg,
          fastProgress: fastProg,
          baseMs: Math.min(params.totalBaseVisMs, simMs),
          fastMs: Math.min(params.fastTargetMs, simMs),
          baseBooting: bootActive,
          fastDoneAt: anim.fastDoneAtMs,
          baseRate: curBaseRate,
          fastRate: curFastRate,
          speedupLabel: fastProg >= 1 ? params.targetRatio.toFixed(1) + "x" : "",
          chunks: anim.chunks,
          baseHistory: anim.baseHistory,
          fastHistory: anim.fastHistory
        });

        if (anim.phase === "Complete") {
          scene.setRaceTick(null);
          updateShareBar(Boolean(isUserRun));
          render();
        }
      });

      render();
    }

    function buildBrowserRaceConfig() {
      var p = PRESETS[activePresetId()] || PRESETS.range50;
      if (labState.workload.kind === "LocalFile") {
        var info = labState.workload.info;
        var sizeMiB = Math.max(1, info.size / 1048576);
        var ratioScale = sizeMiB / p.sizeMiB;
        return {
          sizeMiB: sizeMiB,
          baseMs: Math.max(40, p.baseMs * ratioScale),
          fastMs: Math.max(12, p.fastMs * ratioScale),
          bootMs: 216,
          chunks: info.chunks
        };
      }
      return {
        sizeMiB: p.sizeMiB,
        baseMs: p.baseMs,
        fastMs: p.fastMs,
        bootMs: p.baseBoot,
        chunks: p.chunks
      };
    }

    function runSelected(isUserRun) {
      if (labState.workload.kind === "InspectingFile") return;
      cancelActiveRace();

      var browserCfg = buildBrowserRaceConfig();
      if (labState.daemon.kind === "Online" && labState.daemon.liveEnabled) {
        var reqId = ++benchSeq;
        var ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
        var timerId = ctrl ? window.setTimeout(function () { ctrl.abort(); }, 15000) : 0;
        labState.analysis = { kind: "None" };
        labState.race = { kind: "FetchingLive", reqId: reqId, abort: ctrl, timerId: timerId };
        render();

        var reqMiB = Math.max(1, Math.min(16, Math.round(browserCfg.sizeMiB)));
        var reqLanes = labState.lanes;
        fetch(ACTIVE_DAEMON + "/api/benchmark", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ size_mib: reqMiB, connections: reqLanes, mode: "range" }),
          signal: ctrl ? ctrl.signal : undefined
        })
          .then(function (res) {
            if (!res.ok) throw new Error("HTTP " + res.status);
            return res.json();
          })
          .then(function (data) {
            if (labState.race.kind !== "FetchingLive" || labState.race.reqId !== reqId) return;
            labState.analysis = {
              kind: "LiveDone",
              bytes: (data.verified_bytes / 1048576).toFixed(1),
              base: data.baseline_mib_s.toFixed(1),
              fast: data.parallel_mib_s.toFixed(1),
              ratio: data.speedup.toFixed(1)
            };
            startRace({
              sizeMiB: data.verified_bytes / 1048576,
              customBaseMs: data.baseline_ms,
              customFastMs: data.parallel_ms,
              bootMs: 0,
              chunks: Math.max(8, reqLanes)
            }, true);
          })
          .catch(function (err) {
            if (labState.race.kind !== "FetchingLive" || labState.race.reqId !== reqId) return;
            labState.daemon = { kind: "Offline" };
            labState.analysis = {
              kind: "LiveErr",
              error: err && err.message ? err.message : "network error"
            };
            startRace(browserCfg, isUserRun);
          })
          .finally(function () {
            if (timerId) window.clearTimeout(timerId);
          });
        return;
      }

      // Clear any stale live loopback banner on browser-model runs.
      labState.analysis = { kind: "None" };
      startRace(browserCfg, isUserRun);
    }

    function handleDroppedFile(file) {
      if (!file) return;
      var seq = ++inspectSeq;
      var prevPresetId = activePresetId();
      cancelActiveRace();
      labState.analysis = { kind: "None" };
      labState.workload = {
        kind: "InspectingFile",
        seq: seq,
        fileName: file.name || "file",
        fileSize: file.size || 0,
        prevPresetId: prevPresetId
      };
      render();

      inspectLocalFile(file).then(function (info) {
        if (labState.workload.kind !== "InspectingFile" || labState.workload.seq !== seq) return;
        labState.workload = { kind: "LocalFile", info: info, fallbackPresetId: prevPresetId };
        render();
        runSelected(true);
      }).catch(function () {
        if (labState.workload.kind !== "InspectingFile" || labState.workload.seq !== seq) return;
        labState.workload = { kind: "Preset", presetId: prevPresetId };
        render();
        runSelected(true);
      });
    }

    presetBtns.forEach(function (btn) {
      btn.addEventListener("click", function () {
        var nextPreset = btn.getAttribute("data-lab-preset") || "range50";
        if (!PRESETS[nextPreset]) nextPreset = "range50";
        // Invalidate any in-flight file inspection so slow SHA-256 cannot clobber this selection.
        inspectSeq += 1;
        if (fileInput) fileInput.value = "";
        labState.workload = { kind: "Preset", presetId: nextPreset };
        render();
        runSelected(true);
      });
    });

    if (lanesInput) {
      lanesInput.addEventListener("input", function () {
        labState.lanes = Math.max(2, Math.min(16, Number(lanesInput.value) || 8));
        if (lanesVal) lanesVal.textContent = String(labState.lanes);
        if (labState.race.kind === "StaticReduced") {
          applyStaticReducedRace(labState.race.cfg);
        } else {
          scene.setState({ lanes: labState.lanes });
        }
      });
    }

    if (liveToggle) {
      liveToggle.addEventListener("change", function () {
        if (!isLoopbackPage()) return;
        if (labState.daemon.kind === "Online") {
          labState.daemon = { kind: "Online", liveEnabled: Boolean(liveToggle.checked) };
          render();
        } else if (liveToggle.checked) {
          probeLocalDaemon(true);
        } else {
          cancelDaemonProbe();
          labState.daemon = { kind: "Idle" };
          render();
        }
      });
    }

    if (runBtn) runBtn.addEventListener("click", function () { runSelected(true); });

    if (cardBtn) {
      cardBtn.addEventListener("click", function () {
        var themeIsDark = (document.documentElement.getAttribute("data-theme") || "dark") !== "light";
        var lang = currentLang();
        var badgeText = latestBench.live ? "LIVE LOOPBACK" : "BLOOD v0.0.22";
        if (webgl && typeof webgl.renderHorrorProofCard === "function") {
          var canvas = document.createElement("canvas");
          canvas.width = 1200;
          canvas.height = 630;
          Promise.resolve(webgl.renderHorrorProofCard(canvas, {
            ratio: latestBench.ratio,
            workloadLabel: latestBench.workload,
            lanes: latestBench.lanes,
            fastRate: latestBench.fastRate,
            baseRate: latestBench.baseRate,
            fastMs: latestBench.fastMs,
            baseMs: latestBench.baseMs,
            themeIsDark: themeIsDark,
            lang: lang,
            badgeText: badgeText
          })).then(function () {
            return new Promise(function (resolve, reject) {
              canvas.toBlob(function (blob) {
                if (!blob) {
                  reject(new Error("blob failed"));
                  return;
                }
                var url = URL.createObjectURL(blob);
                var a = document.createElement("a");
                a.href = url;
                a.download = "bdle-benchmark-" + latestBench.ratio.toFixed(1) + "x.png";
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
                window.setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
                if (window.BloodstreamCommunity && window.BloodstreamCommunity.trackEvent) {
                  window.BloodstreamCommunity.trackEvent("bdle_card_export", {
                    ratio: latestBench.ratio.toFixed(1),
                    lanes: latestBench.lanes,
                    style: "horror"
                  });
                }
                if (window.BloodstreamCommunity && window.BloodstreamCommunity.showToast) {
                  var readyMsg = lang === "nl"
                    ? "Bewijskaart gedownload"
                    : (lang === "zh" ? "性能图卡已下载" : "Proof card downloaded");
                  window.BloodstreamCommunity.showToast(readyMsg);
                }
                resolve(true);
              }, "image/png");
            });
          }).catch(function () {
            if (window.BloodstreamCommunity && window.BloodstreamCommunity.downloadBenchCard) {
              window.BloodstreamCommunity.downloadBenchCard(latestBench);
            }
          });
          return;
        }
        if (window.BloodstreamCommunity && window.BloodstreamCommunity.downloadBenchCard) {
          window.BloodstreamCommunity.downloadBenchCard(latestBench);
        }
      });
    }

    if (linkBtn) {
      linkBtn.addEventListener("click", function () {
        var url = buildChallengeUrl();
        writeClipboard(url).then(function (ok) {
          linkBtn.textContent = ok ? t("lab.share.linkCopied") : copyFailedText();
          if (ok && window.BloodstreamCommunity && window.BloodstreamCommunity.trackEvent) {
            window.BloodstreamCommunity.trackEvent("bdle_challenge_link", {
              preset: activePresetId(),
              lanes: labState.lanes
            });
          }
          window.setTimeout(function () {
            linkBtn.textContent = t("lab.share.link");
          }, 1400);
        });
      });
    }

    if (shareResultBtn) {
      shareResultBtn.addEventListener("click", function (ev) {
        ev.stopPropagation();
        if (window.BloodstreamCommunity && window.BloodstreamCommunity.openShare) {
          window.BloodstreamCommunity.openShare(shareResultBtn, {
            title: "Bloodstream Download Engine: " + latestBench.ratio.toFixed(1) + "x",
            text: t("lab.share.text", {
              ratio: latestBench.ratio.toFixed(1),
              workload: latestBench.workload,
              lanes: latestBench.lanes
            }),
            url: buildChallengeUrl()
          });
        }
      });
    }

    if (fileInput) {
      fileInput.addEventListener("change", function () {
        if (fileInput.files && fileInput.files[0]) {
          handleDroppedFile(fileInput.files[0]);
        }
      });
    }

    if (dropzone) {
      dropzone.addEventListener("dragenter", function (ev) {
        ev.preventDefault();
        labState.dragDepth += 1;
        render();
      });
      dropzone.addEventListener("dragover", function (ev) {
        ev.preventDefault();
      });
      dropzone.addEventListener("dragleave", function (ev) {
        ev.preventDefault();
        labState.dragDepth = Math.max(0, labState.dragDepth - 1);
        render();
      });
      dropzone.addEventListener("drop", function (ev) {
        ev.preventDefault();
        labState.dragDepth = 0;
        render();
        if (ev.dataTransfer && ev.dataTransfer.files && ev.dataTransfer.files[0]) {
          handleDroppedFile(ev.dataTransfer.files[0]);
        }
      });
    }

    if (webgl && typeof webgl.onReducedMotionChange === "function") {
      webgl.onReducedMotionChange(function (isReduced) {
        if (isReduced && labState.race.kind === "Animating") {
          applyStaticReducedRace(labState.race.cfg);
        }
      });
    }

    syncSceneLabels();
    render();
    startRace(buildBrowserRaceConfig(), false);

    return {
      syncLabels: function () {
        syncSceneLabels();
        latestBench.workload = currentWorkloadLabel();
        updateShareBar(null);
        render();
      },
      engageOverdrive: function () {
        labState.lanes = 16;
        if (lanesInput) lanesInput.value = "16";
        var labSection = document.getElementById("lab");
        if (labSection && typeof labSection.scrollIntoView === "function") {
          labSection.scrollIntoView({ behavior: "smooth", block: "start" });
        }
        render();
        runSelected(true);
      }
    };
  }

  /* =========================================================================
   * Transfer Estimator
   * ========================================================================= */
  function initEstimator() {
    var slider = document.getElementById("est-slider");
    var sizeVal = document.getElementById("est-size-val");
    if (!slider || !sizeVal) return;

    function update() {
      var frac = Number(slider.value) / 1000;
      var mib = Math.round(10 * Math.pow(204.8, frac));
      sizeVal.textContent = mib >= 1024 ? (mib / 1024).toFixed(2) + " GiB" : mib + " MiB";

      var rf = (mib / 497.4) * 1000;
      var rb = (mib / 50.6) * 1000;
      var hf = (mib / 70.2) * 1000;
      var hb = (mib / 12.0) * 1000;
      var maxMs = Math.max(rf, rb, hf, hb, 1);

      document.getElementById("est-time-range-fast").textContent = formatDuration(rf);
      document.getElementById("est-time-range-base").textContent = formatDuration(rb);
      document.getElementById("est-time-hls-fast").textContent = formatDuration(hf);
      document.getElementById("est-time-hls-base").textContent = formatDuration(hb);
      document.getElementById("est-fill-range-fast").style.width = ((rf / maxMs) * 100).toFixed(1) + "%";
      document.getElementById("est-fill-range-base").style.width = ((rb / maxMs) * 100).toFixed(1) + "%";
      document.getElementById("est-fill-hls-fast").style.width = ((hf / maxMs) * 100).toFixed(1) + "%";
      document.getElementById("est-fill-hls-base").style.width = ((hb / maxMs) * 100).toFixed(1) + "%";
    }

    slider.addEventListener("input", update);
    update();
  }

  /* =========================================================================
   * Open-Protocol Pipeline Router
   * ========================================================================= */
  var ROUTES = {
    range:  { url: "https://cdn.example.org/media/demo-1080p.mp4", lines: ["range"], reason: "pipe.reason.range" },
    hls:    { url: "https://stream.example.org/hls/master.m3u8", lines: ["hls"], reason: "pipe.reason.hls" },
    dash:   { url: "https://stream.example.org/dash/manifest.mpd", lines: ["dash"], reason: "pipe.reason.dash" },
    html:   { url: "https://docs.example.org/posts/release-talk", lines: ["html"], reason: "pipe.reason.html" },
    plugin: { url: "bloodstream --plugin ./local-handler https://media.example.org/item", lines: ["plugin"], reason: "pipe.reason.plugin" },
    tls:    { url: "https://tls12.example.org/archive/clip.mp4", lines: ["tls"], reason: "pipe.reason.tls" }
  };

  function initPipeline() {
    var canvas = document.getElementById("pipeline-canvas");
    var scene = webgl ? webgl.createPipelineScene(canvas) : null;
    var tabs = document.querySelectorAll("[data-route]");
    var urlEl = document.getElementById("route-url");
    var reasonEl = document.getElementById("route-reason");
    var codeLines = document.querySelectorAll("#route-code .bs-code-line");
    var current = "range";

    function select(key) {
      current = ROUTES[key] ? key : "range";
      var info = ROUTES[current];
      tabs.forEach(function (tab) {
        tab.setAttribute("aria-selected", tab.getAttribute("data-route") === current ? "true" : "false");
      });
      if (urlEl) urlEl.textContent = info.url;
      if (reasonEl) reasonEl.textContent = t(info.reason);
      codeLines.forEach(function (line) {
        var hit = info.lines.indexOf(line.getAttribute("data-line")) !== -1;
        line.classList.toggle("is-hit", hit);
        line.classList.toggle("is-dim", !hit);
      });
      if (scene) scene.setMode(current);
    }

    tabs.forEach(function (tab) {
      tab.addEventListener("click", function () {
        select(tab.getAttribute("data-route"));
      });
    });
    select("range");
    return { refresh: function () { select(current); } };
  }

  /* =========================================================================
   * Surface Switcher
   * ========================================================================= */
  var SURFACES = {
    cli: { path: "bloodstream", copy: "bloodstream -N 8 https://stream.example.org/hls/master.m3u8", href: "./docs/", label: "surf.cli.open" },
    gui: { path: "bdle.stream/app/", copy: "bloodstream serve --host 127.0.0.1 --port 7474", href: "./app/", label: "surf.gui.open" },
    ext: { path: "ext/manifest.json", copy: "bloodstream serve --port 7474", href: "./docs/#clients", label: "surf.ext.open" },
    api: { path: "http://127.0.0.1:7474/api/*", copy: "curl -s http://127.0.0.1:7474/api/health", href: "./docs/#server-api", label: "surf.api.open" }
  };

  function initSurfaces() {
    var tabs = document.querySelectorAll("[data-surface]");
    var panes = document.querySelectorAll("[data-pane]");
    var pathEl = document.getElementById("surface-path");
    var copyBtn = document.getElementById("surface-copy");
    var linkEl = document.getElementById("surface-link");
    var current = "cli";

    function select(key, userTriggered) {
      var next = SURFACES[key] ? key : "cli";
      var changed = next !== current;
      current = next;
      var info = SURFACES[current];
      tabs.forEach(function (tab) {
        tab.setAttribute("aria-selected", tab.getAttribute("data-surface") === current ? "true" : "false");
      });
      panes.forEach(function (pane) {
        pane.hidden = pane.getAttribute("data-pane") !== current;
      });
      if (pathEl) pathEl.textContent = info.path;
      if (copyBtn) {
        copyBtn.setAttribute("data-copy-text", info.copy);
        if (userTriggered && changed) {
          resetCopyButton(copyBtn);
        }
      }
      if (linkEl) {
        linkEl.setAttribute("href", info.href);
        linkEl.textContent = t(info.label);
      }
    }

    tabs.forEach(function (tab) {
      tab.addEventListener("click", function () {
        select(tab.getAttribute("data-surface"), true);
      });
    });
    select("cli", false);
    return { refresh: function () { select(current, false); } };
  }

  /* =========================================================================
   * Hero Demo Video Deck (unobstructed frame, bottom deck controls, EN/NL/ZH)
   * ========================================================================= */
  var CINEMA_DEFAULT_DUR = { en: "0:57", nl: "0:54", zh: "1:00" };

  function formatClock(sec) {
    var s = Math.max(0, Math.round(Number(sec) || 0));
    var m = Math.floor(s / 60);
    var r = s % 60;
    return m + ":" + (r < 10 ? "0" : "") + r;
  }

  function initHeroCinema(uspRotator) {
    var stage = document.getElementById("hero-cinema");
    var video = document.getElementById("hero-cinema-video");
    var source = document.getElementById("hero-cinema-source");
    var playBtn = document.getElementById("hero-cinema-play");
    var playLabel = document.getElementById("hero-cinema-play-label");
    var toggleBtn = document.getElementById("hero-cinema-toggle");
    var durEl = document.getElementById("hero-cinema-duration");
    var muteBtn = document.getElementById("hero-cinema-mute");
    var curtain = document.getElementById("hero-curtain");
    var watchBtn = document.getElementById("hero-watch-btn");
    var backBtn = document.getElementById("hero-cinema-back");
    var dioramaWatchLinks = document.querySelectorAll("[data-watch-demo]");
    if (!stage || !video) return null;

    var activeLang = "";
    var playSeq = 0;
    var loadSeq = 0;
    var pendingMetaHandler = null;
    var pendingResume = false;
    var pendingTargetTime = 0;
    var returnTimer = 0;
    var returnAnimHandler = null;
    // State union:
    //   { status: "idle" }
    // | { status: "playing", playReqId: number }
    // | { status: "paused" }
    // | { status: "returning" }
    // | { status: "error", reason: string }
    var cinemaState = { status: "idle" };

    function isReducedMotion() {
      return Boolean(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    }

    function localeVideoUrl(lang) {
      return "./assets/media/bloodstream-presentation-" + lang + ".mp4";
    }

    function localePosterUrl(lang) {
      return "./assets/media/poster-" + lang + ".webp";
    }

    function curtainAttrFor(status) {
      switch (status) {
        case "idle":
          return "visible";
        case "returning":
          return "returning";
        case "playing":
        case "paused":
        case "error":
          return "hidden";
        default:
          throw new Error("Unknown cinema state: " + String(status));
      }
    }

    function transitionCinema(state, event) {
      switch (state.status) {
        case "idle":
          if (event.type === "PLAY") {
            return { status: "playing", playReqId: event.playReqId };
          }
          return state;
        case "playing":
          if (event.type === "PLAY") {
            if (event.playReqId != null && event.playReqId !== state.playReqId) {
              return { status: "playing", playReqId: event.playReqId };
            }
            return state;
          }
          if (event.type === "PAUSE") {
            return { status: "paused" };
          }
          if (event.type === "RESET") {
            return event.reducedMotion ? { status: "idle" } : { status: "returning" };
          }
          if (event.type === "ERROR") {
            if (event.playReqId != null && event.playReqId !== state.playReqId) {
              return state;
            }
            return { status: "error", reason: event.reason || "playback_error" };
          }
          return state;
        case "paused":
          if (event.type === "PLAY") {
            return { status: "playing", playReqId: event.playReqId };
          }
          if (event.type === "RESET") {
            return event.reducedMotion ? { status: "idle" } : { status: "returning" };
          }
          if (event.type === "ERROR") {
            if (event.playReqId != null) return state;
            return { status: "error", reason: event.reason || "playback_error" };
          }
          return state;
        case "returning":
          if (event.type === "PLAY") {
            return { status: "playing", playReqId: event.playReqId };
          }
          if (event.type === "SETTLE") {
            return { status: "idle" };
          }
          if (event.type === "RESET" && event.reducedMotion) {
            return { status: "idle" };
          }
          return state;
        case "error":
          if (event.type === "PLAY") {
            return { status: "playing", playReqId: event.playReqId };
          }
          if (event.type === "RESET") {
            return event.reducedMotion ? { status: "idle" } : { status: "returning" };
          }
          return state;
        default:
          throw new Error("Unknown cinema state: " + String(state.status));
      }
    }

    function clearReturnHooks() {
      if (returnTimer) {
        window.clearTimeout(returnTimer);
        returnTimer = 0;
      }
      if (curtain && returnAnimHandler) {
        curtain.removeEventListener("animationend", returnAnimHandler);
        returnAnimHandler = null;
      }
    }

    function clearPendingLoad() {
      loadSeq += 1;
      if (pendingMetaHandler) {
        video.removeEventListener("loadedmetadata", pendingMetaHandler);
        pendingMetaHandler = null;
      }
      pendingResume = false;
      pendingTargetTime = 0;
    }

    function setUspSuspended(flag) {
      if (uspRotator && typeof uspRotator.setSuspended === "function") {
        uspRotator.setSuspended(flag);
      }
    }

    function syncTime() {
      if (!durEl) return;
      if (cinemaState.status === "error") {
        durEl.textContent = t("cinema.error");
        return;
      }
      var dur = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 0;
      var cur = Number.isFinite(video.currentTime) ? video.currentTime : 0;
      var durStr = dur > 0 ? formatClock(dur) : (CINEMA_DEFAULT_DUR[activeLang || "en"] || "0:57");
      durEl.textContent = (cinemaState.status === "playing" && cur > 0)
        ? (formatClock(cur) + " / " + durStr)
        : durStr;
    }

    function renderCinema() {
      var curtainAttr = curtainAttrFor(cinemaState.status);
      var isPlaying = cinemaState.status === "playing";
      stage.setAttribute("data-cinema-state", cinemaState.status);
      stage.setAttribute("data-curtain", curtainAttr);
      stage.setAttribute("data-playing", isPlaying ? "true" : "false");

      if (curtain) {
        if (curtainAttr === "hidden") {
          curtain.setAttribute("inert", "");
          curtain.setAttribute("aria-hidden", "true");
        } else {
          curtain.removeAttribute("inert");
          curtain.removeAttribute("aria-hidden");
        }
      }

      if (playLabel) {
        switch (cinemaState.status) {
          case "playing":
            playLabel.textContent = t("cinema.pause");
            break;
          case "error":
            playLabel.textContent = t("cinema.retry");
            break;
          case "idle":
          case "paused":
          case "returning":
            playLabel.textContent = t("cinema.play");
            break;
          default:
            throw new Error("Unknown cinema state: " + String(cinemaState.status));
        }
      }

      syncTime();
    }

    function reloadCurrentLocaleSrc() {
      var norm = activeLang || "en";
      var videoUrl = localeVideoUrl(norm);
      clearPendingLoad();
      video.setAttribute("poster", localePosterUrl(norm));
      if (source) source.setAttribute("src", videoUrl);
      video.setAttribute("src", videoUrl);
      video.load();
    }

    function resetVideoToPoster() {
      var norm = activeLang || "en";
      if (document.fullscreenElement === video && typeof document.exitFullscreen === "function") {
        document.exitFullscreen().catch(function () {});
      }
      video.setAttribute("poster", localePosterUrl(norm));
      video.load();
    }

    function startVideoPlay(playReqId) {
      var p = video.play();
      if (p && typeof p.catch === "function") {
        p.catch(function (err) {
          if (err && err.name === "AbortError") return;
          if (cinemaState.status !== "playing" || cinemaState.playReqId !== playReqId) return;
          dispatch({
            type: "ERROR",
            reason: (err && err.name) || "play_rejected",
            playReqId: playReqId
          });
        });
      }
    }

    function applyTransition(prev, next, event, meta) {
      var opts = meta || {};
      var changed = next !== prev;

      if (prev.status === "returning" && next.status !== "returning") {
        clearReturnHooks();
      }

      if (changed) {
        if (next.status === "playing") {
          clearReturnHooks();
          setUspSuspended(true);
          if (opts.reloadIfBroken && (video.error || !video.getAttribute("src"))) {
            reloadCurrentLocaleSrc();
          }
          if (opts.restartIfEnded && video.ended) {
            video.currentTime = 0;
          }
          if (opts.invokePlay !== false) {
            startVideoPlay(next.playReqId);
          }
        } else if (next.status === "paused") {
          pendingResume = false;
          if (opts.invokePause !== false) {
            video.pause();
          }
        } else if (next.status === "returning") {
          clearPendingLoad();
          clearReturnHooks();
          if (opts.invokePause !== false) {
            video.pause();
          }
          if (opts.resetVideo) {
            resetVideoToPoster();
          }
          if (curtain) {
            returnAnimHandler = function (ev) {
              if (ev && ev.target !== curtain) return;
              dispatch({ type: "SETTLE" });
            };
            curtain.addEventListener("animationend", returnAnimHandler);
            returnTimer = window.setTimeout(function () {
              dispatch({ type: "SETTLE" });
            }, 720);
          } else {
            cinemaState = transitionCinema(next, { type: "SETTLE" });
            setUspSuspended(false);
          }
        } else if (next.status === "idle") {
          clearPendingLoad();
          clearReturnHooks();
          if (event.type === "RESET") {
            if (opts.invokePause !== false) {
              video.pause();
            }
            if (opts.resetVideo) {
              resetVideoToPoster();
            }
          }
          setUspSuspended(false);
        } else if (next.status === "error") {
          clearPendingLoad();
          clearReturnHooks();
          setUspSuspended(true);
        }
      }

      renderCinema();
    }

    function dispatch(event, meta) {
      var prev = cinemaState;
      var next = transitionCinema(prev, event);
      cinemaState = next;
      applyTransition(prev, next, event, meta);
    }

    function requestPlay(restartIfEnded) {
      dispatch(
        { type: "PLAY", playReqId: ++playSeq },
        {
          reloadIfBroken: cinemaState.status === "error",
          restartIfEnded: Boolean(restartIfEnded)
        }
      );
    }

    function handlePlayOrToggle() {
      if (cinemaState.status === "playing") {
        dispatch({ type: "PAUSE" });
      } else {
        requestPlay(true);
      }
    }

    function applyLocale(lang) {
      var norm = (lang === "nl" || lang === "zh") ? lang : "en";
      if (norm === activeLang) return;
      var shouldResume = cinemaState.status === "playing" || pendingResume;
      var prevTime = pendingMetaHandler
        ? pendingTargetTime
        : (activeLang ? (video.currentTime || 0) : 0);
      clearPendingLoad();
      activeLang = norm;

      var videoUrl = localeVideoUrl(norm);
      video.setAttribute("poster", localePosterUrl(norm));
      if (source) source.setAttribute("src", videoUrl);
      video.setAttribute("src", videoUrl);
      if (durEl && cinemaState.status !== "error") {
        durEl.textContent = CINEMA_DEFAULT_DUR[norm] || "0:57";
      }

      var mySeq = loadSeq;
      if (prevTime > 0 || shouldResume) {
        pendingResume = shouldResume;
        pendingTargetTime = prevTime;
        var onMeta = function () {
          if (mySeq !== loadSeq) return;
          var targetTime = pendingTargetTime;
          var resume = pendingResume;
          clearPendingLoad();
          if (targetTime > 0 && Number.isFinite(video.duration)) {
            video.currentTime = Math.min(targetTime, Math.max(0, video.duration - 0.25));
          }
          if (resume && cinemaState.status === "playing") {
            dispatch({ type: "PLAY", playReqId: ++playSeq });
          } else {
            renderCinema();
          }
        };
        pendingMetaHandler = onMeta;
        video.addEventListener("loadedmetadata", onMeta);
      }
      video.load();
      renderCinema();
    }

    if (playBtn) playBtn.addEventListener("click", handlePlayOrToggle);
    if (toggleBtn) toggleBtn.addEventListener("click", handlePlayOrToggle);
    if (watchBtn) {
      watchBtn.addEventListener("click", function () {
        requestPlay(true);
      });
    }
    Array.prototype.forEach.call(dioramaWatchLinks, function (link) {
      link.addEventListener("click", function (ev) {
        ev.preventDefault();
        if (typeof stage.scrollIntoView === "function") {
          stage.scrollIntoView({ behavior: isReducedMotion() ? "auto" : "smooth", block: "center" });
        }
        requestPlay(true);
      });
    });
    video.addEventListener("click", function () {
      if (curtainAttrFor(cinemaState.status) === "hidden") {
        handlePlayOrToggle();
      }
    });
    video.addEventListener("play", function () {
      if (cinemaState.status === "playing") {
        renderCinema();
      } else if (cinemaState.status === "idle" || cinemaState.status === "returning" || cinemaState.status === "paused" || cinemaState.status === "error") {
        dispatch({ type: "PLAY", playReqId: ++playSeq }, { invokePlay: false });
      }
    });
    video.addEventListener("pause", function () {
      if (pendingMetaHandler && pendingResume) return;
      if (video.ended || (Number.isFinite(video.duration) && video.duration > 0 && video.currentTime >= video.duration - 0.05)) {
        dispatch({ type: "RESET", reducedMotion: isReducedMotion() }, { resetVideo: true, invokePause: false });
        return;
      }
      dispatch({ type: "PAUSE" }, { invokePause: false });
    });
    video.addEventListener("ended", function () {
      dispatch({ type: "RESET", reducedMotion: isReducedMotion() }, { resetVideo: true, invokePause: false });
    });
    video.addEventListener("error", function () {
      var reason = (video.error && video.error.message)
        || (video.error ? "media_error_" + video.error.code : "media_error");
      dispatch({ type: "ERROR", reason: reason });
    });
    if (backBtn) {
      backBtn.addEventListener("click", function () {
        dispatch({ type: "RESET", reducedMotion: isReducedMotion() }, { resetVideo: false });
      });
    }
    document.addEventListener("keydown", function (ev) {
      if (ev.key === "Escape" && curtainAttrFor(cinemaState.status) === "hidden") {
        dispatch({ type: "RESET", reducedMotion: isReducedMotion() }, { resetVideo: false });
      }
    });
    video.addEventListener("loadedmetadata", syncTime);
    video.addEventListener("timeupdate", syncTime);

    if (muteBtn) {
      muteBtn.addEventListener("click", function () {
        video.muted = !video.muted;
        muteBtn.setAttribute("aria-pressed", video.muted ? "true" : "false");
      });
    }

    applyLocale(currentLang());
    renderCinema();
    return {
      syncLocale: function () {
        applyLocale(currentLang());
        renderCinema();
      }
    };
  }

  /* =========================================================================
   * Localized Diorama Showcase (lang x theme x reduced-motion)
   * ========================================================================= */
  function initDioramaShowcase() {
    var img = document.getElementById("diorama-img");
    var badge = document.getElementById("diorama-meta-badge");
    if (!img) return null;

    var rmQuery = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;

    function refresh() {
      var lang = currentLang();
      var normLang = (lang === "nl" || lang === "zh") ? lang : "en";
      var theme = (document.documentElement.getAttribute("data-theme") || "dark") === "light" ? "light" : "dark";
      var isReduced = Boolean(rmQuery && rmQuery.matches);
      var prefix = isReduced ? "hero-stream-static-" : "hero-stream-";
      var targetSrc = "./assets/media/" + prefix + normLang + "-" + theme + ".webp";
      if (img.getAttribute("src") !== targetSrc) {
        img.setAttribute("src", targetSrc);
      }
      if (badge) {
        var langLabel = normLang === "zh" ? "中文" : normLang.toUpperCase();
        var themeLabel = theme.toUpperCase();
        var motionLabel = isReduced ? "STATIC" : "ANIMATED";
        badge.textContent = "960×540 · " + langLabel + " · " + themeLabel + " · " + motionLabel;
      }
    }

    refresh();
    if (ui && typeof ui.onThemeChange === "function") {
      ui.onThemeChange(refresh);
    }
    if (rmQuery) {
      if (typeof rmQuery.addEventListener === "function") {
        rmQuery.addEventListener("change", refresh);
      } else if (typeof rmQuery.addListener === "function") {
        rmQuery.addListener(refresh);
      }
    }
    return { refresh: refresh };
  }

  /* =========================================================================
   * Scroll-linked arterial rail, heavy proof slam, dividers & relic parallax
   * ========================================================================= */
  function initScrollChoreography() {
    var rmQuery = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;
    var root = document.documentElement;
    var proofTrio = document.getElementById("proof-trio");
    var dividers = Array.prototype.slice.call(document.querySelectorAll(".bs-artery-divider"));
    var parallaxNodes = Array.prototype.slice.call(document.querySelectorAll("[data-parallax]"));
    var ayboLedge = document.querySelector(".bs-relic-aybo");
    var heroScrollCue = document.getElementById("hero-scroll-cue");

    var ticking = false;
    function updateScroll() {
      ticking = false;
      var maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      var p = Math.max(0, Math.min(1, window.scrollY / maxScroll));
      root.style.setProperty("--bs-scroll-p", p.toFixed(4));
      if (heroScrollCue) {
        heroScrollCue.classList.toggle("is-scrolled", window.scrollY > 140);
      }

      if (!(rmQuery && rmQuery.matches)) {
        var vh = window.innerHeight || 800;
        for (var i = 0; i < parallaxNodes.length; i++) {
          var node = parallaxNodes[i];
          var rect = node.getBoundingClientRect();
          var center = (rect.top + rect.height * 0.5) / vh;
          var offset = Math.max(-18, Math.min(18, (0.5 - center) * 28));
          node.style.setProperty("--bs-parallax-y", offset.toFixed(1) + "px");
        }
      }
    }

    function scheduleScroll() {
      if (!ticking) {
        ticking = true;
        window.requestAnimationFrame(updateScroll);
      }
    }

    updateScroll();
    window.addEventListener("scroll", scheduleScroll, { passive: true });
    window.addEventListener("resize", scheduleScroll, { passive: true });

    if (typeof IntersectionObserver !== "undefined") {
      if (proofTrio) {
        if (rmQuery && rmQuery.matches) {
          proofTrio.classList.add("is-dropped");
        } else {
          var proofObs = new IntersectionObserver(function (entries) {
            for (var i = 0; i < entries.length; i++) {
              if (entries[i].isIntersecting) {
                proofTrio.classList.add("is-dropped");
                proofObs.disconnect();
                break;
              }
            }
          }, { threshold: 0.22 });
          proofObs.observe(proofTrio);
        }
      }

      if (dividers.length > 0) {
        var divObs = new IntersectionObserver(function (entries) {
          for (var i = 0; i < entries.length; i++) {
            entries[i].target.classList.toggle("is-live", entries[i].isIntersecting);
          }
        }, { threshold: 0.05 });
        dividers.forEach(function (d) { divObs.observe(d); });
      }

      if (ayboLedge) {
        var ayboObs = new IntersectionObserver(function (entries) {
          for (var i = 0; i < entries.length; i++) {
            ayboLedge.classList.toggle("is-seen", entries[i].isIntersecting);
          }
        }, { threshold: 0.1 });
        ayboObs.observe(ayboLedge);
      }
    } else if (proofTrio) {
      proofTrio.classList.add("is-dropped");
    }
  }

  function initHeroUspRotator(heroScene) {
    var stage = document.getElementById("hero-usp");
    if (!stage) return null;

    var kickerEl = document.getElementById("hero-usp-kicker");
    var headlineEl = document.getElementById("hero-usp-headline");
    var proofEl = document.getElementById("hero-usp-proof");
    var tablist = stage.querySelector('[role="tablist"]');
    var rails = Array.prototype.slice.call(stage.querySelectorAll(".bs-usp-rail"));
    if (!kickerEl || !headlineEl || !proofEl || rails.length === 0) return null;

    var COUNT = rails.length;
    var INTERVAL_MS = 4200;
    var DECODE_MS = 160;
    var GLYPHS = "0123456789ABCDEF/#×";
    var rmQuery = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;

    var idx = 0;
    var timerId = 0;
    var startedAt = 0;
    var remainingMs = INTERVAL_MS;
    var decodeRaf = 0;
    var uspStatus = "";
    var pauseFlags = {
      hovered: false,
      focused: false,
      suspended: false,
      docHidden: Boolean(document.hidden)
    };

    stage.style.setProperty("--bs-usp-ms", INTERVAL_MS + "ms");

    function isReduced() {
      return !!(rmQuery && rmQuery.matches);
    }

    function deriveUspStatus() {
      if (isReduced()) return "reduced";
      if (pauseFlags.hovered || pauseFlags.focused || pauseFlags.suspended || pauseFlags.docHidden) {
        return "paused";
      }
      return "running";
    }

    function clearTimer() {
      if (timerId) {
        window.clearTimeout(timerId);
        timerId = 0;
      }
    }

    function cancelDecode() {
      if (decodeRaf) {
        window.cancelAnimationFrame(decodeRaf);
        decodeRaf = 0;
      }
    }

    function settleKicker() {
      cancelDecode();
      kickerEl.textContent = t("hero.usp." + idx + ".kicker");
    }

    function decodeKicker(targetText) {
      cancelDecode();
      if (deriveUspStatus() !== "running") {
        kickerEl.textContent = targetText;
        return;
      }
      var chars = Array.from(targetText);
      var t0 = window.performance ? window.performance.now() : Date.now();
      function frame(now) {
        var elapsed = Math.max(0, now - t0);
        var p = Math.min(1, elapsed / DECODE_MS);
        var settled = Math.floor(p * chars.length);
        var step = Math.floor(elapsed / 20);
        var out = "";
        for (var i = 0; i < chars.length; i++) {
          var ch = chars[i];
          if (i < settled || ch === " " || ch === "/" || ch === "·") {
            out += ch;
          } else {
            out += GLYPHS[(i * 7 + step) % GLYPHS.length];
          }
        }
        kickerEl.textContent = out;
        if (p < 1) {
          decodeRaf = window.requestAnimationFrame(frame);
        } else {
          kickerEl.textContent = targetText;
          decodeRaf = 0;
        }
      }
      decodeRaf = window.requestAnimationFrame(frame);
    }

    function updateText(animateDecode) {
      var kText = t("hero.usp." + idx + ".kicker");
      if (animateDecode) {
        decodeKicker(kText);
      } else {
        cancelDecode();
        kickerEl.textContent = kText;
      }
      headlineEl.textContent = t("hero.usp." + idx + ".headline");
      proofEl.textContent = t("hero.usp." + idx + ".proof");
    }

    function updateRails(restartAnim) {
      for (var i = 0; i < rails.length; i++) {
        var active = i === idx;
        rails[i].setAttribute("aria-selected", active ? "true" : "false");
        rails[i].setAttribute("tabindex", active ? "0" : "-1");
        if (active && restartAnim) {
          rails[i].classList.remove("is-active");
          void rails[i].offsetWidth;
          rails[i].classList.add("is-active");
        } else {
          rails[i].classList.toggle("is-active", active);
        }
      }
    }

    function triggerFx() {
      if (deriveUspStatus() !== "running") return;
      stage.classList.remove("is-scanning", "is-stamping");
      void stage.offsetWidth;
      stage.classList.add("is-scanning", "is-stamping");
    }

    function scheduleNext(ms) {
      clearTimer();
      if (deriveUspStatus() !== "running") return;
      remainingMs = Math.max(0, ms);
      startedAt = window.performance ? window.performance.now() : Date.now();
      timerId = window.setTimeout(function () {
        timerId = 0;
        goTo((idx + 1) % COUNT, false);
      }, remainingMs);
    }

    function syncUspState() {
      var prevStatus = uspStatus;
      var status = deriveUspStatus();
      var fromReduced = prevStatus === "reduced" && status !== "reduced";
      uspStatus = status;
      stage.setAttribute("data-usp-state", status);

      switch (status) {
        case "reduced":
          stage.classList.remove("is-paused", "is-scanning", "is-stamping");
          clearTimer();
          settleKicker();
          updateText(false);
          updateRails(false);
          break;
        case "paused":
          stage.classList.add("is-paused");
          if (fromReduced) {
            remainingMs = INTERVAL_MS;
            updateRails(true);
          }
          if (timerId) {
            var now = window.performance ? window.performance.now() : Date.now();
            remainingMs = Math.max(120, remainingMs - (now - startedAt));
          }
          clearTimer();
          settleKicker();
          break;
        case "running":
          stage.classList.remove("is-paused");
          if (fromReduced) {
            remainingMs = INTERVAL_MS;
            updateRails(true);
          }
          if (!timerId) {
            scheduleNext(remainingMs);
          }
          break;
        default:
          throw new Error("Unknown USP status: " + String(status));
      }
    }

    function goTo(nextIdx, fromUser) {
      idx = ((nextIdx % COUNT) + COUNT) % COUNT;
      stage.setAttribute("data-active", String(idx));
      remainingMs = INTERVAL_MS;
      var status = deriveUspStatus();
      uspStatus = status;
      stage.setAttribute("data-usp-state", status);

      switch (status) {
        case "reduced":
          stage.classList.remove("is-paused", "is-scanning", "is-stamping");
          clearTimer();
          settleKicker();
          updateText(false);
          updateRails(false);
          break;
        case "paused":
          stage.classList.add("is-paused");
          clearTimer();
          settleKicker();
          updateText(false);
          updateRails(true);
          break;
        case "running":
          stage.classList.remove("is-paused");
          updateText(true);
          updateRails(true);
          triggerFx();
          scheduleNext(INTERVAL_MS);
          break;
        default:
          throw new Error("Unknown USP status: " + String(status));
      }

      if (fromUser && heroScene && heroScene.triggerPulse) {
        heroScene.triggerPulse();
      }
    }

    rails.forEach(function (rail) {
      rail.addEventListener("click", function () {
        var target = parseInt(rail.getAttribute("data-usp-idx"), 10);
        if (!isNaN(target)) goTo(target, true);
      });
    });

    if (tablist) {
      tablist.addEventListener("keydown", function (ev) {
        if (ev.key !== "ArrowRight" && ev.key !== "ArrowLeft") return;
        ev.preventDefault();
        var delta = ev.key === "ArrowRight" ? 1 : -1;
        var next = (idx + delta + COUNT) % COUNT;
        goTo(next, true);
        if (rails[next]) rails[next].focus();
      });
    }

    stage.addEventListener("mouseenter", function () {
      pauseFlags.hovered = true;
      syncUspState();
    });
    stage.addEventListener("mouseleave", function () {
      pauseFlags.hovered = false;
      syncUspState();
    });
    stage.addEventListener("focusin", function () {
      pauseFlags.focused = true;
      syncUspState();
    });
    stage.addEventListener("focusout", function (ev) {
      if (!ev.relatedTarget || !stage.contains(ev.relatedTarget)) {
        pauseFlags.focused = false;
        syncUspState();
      }
    });
    document.addEventListener("visibilitychange", function () {
      pauseFlags.docHidden = Boolean(document.hidden);
      syncUspState();
    });

    if (rmQuery) {
      var onRmChange = function () {
        syncUspState();
      };
      if (typeof rmQuery.addEventListener === "function") {
        rmQuery.addEventListener("change", onRmChange);
      } else if (typeof rmQuery.addListener === "function") {
        rmQuery.addListener(onRmChange);
      }
    }

    updateText(false);
    updateRails(false);
    syncUspState();

    return {
      refresh: function () {
        updateText(false);
      },
      setSuspended: function (flag) {
        pauseFlags.suspended = Boolean(flag);
        syncUspState();
      }
    };
  }

  function init() {
    initInkDefs();
    var heroScene = webgl ? webgl.createHeroScene(document.getElementById("hero-canvas")) : null;
    bindCopyButtons(heroScene);
    var usp = initHeroUspRotator(heroScene);
    var cinema = initHeroCinema(usp);
    var diorama = initDioramaShowcase();
    var lab = initSplitscreenLab();
    initEstimator();
    var pipe = initPipeline();
    var surf = initSurfaces();
    initScrollChoreography();

    window.addEventListener("bs-like-pulse", function () {
      if (heroScene && heroScene.triggerPulse) heroScene.triggerPulse();
    });
    window.addEventListener("bs-overdrive", function () {
      if (heroScene && heroScene.triggerPulse) heroScene.triggerPulse();
      if (lab && lab.engageOverdrive) lab.engageOverdrive();
    });

    function applyI18n() {
      if (ui) ui.translateDom(dict);
      document.title = t("page.title");
      var altNodes = document.querySelectorAll("[data-i18n-alt]");
      for (var i = 0; i < altNodes.length; i++) {
        altNodes[i].setAttribute("alt", t(altNodes[i].getAttribute("data-i18n-alt")));
      }
      renderAllCopyButtons();
      if (usp) usp.refresh();
      if (cinema) cinema.syncLocale();
      if (diorama) diorama.refresh();
      if (lab) lab.syncLabels();
      if (pipe) pipe.refresh();
      if (surf) surf.refresh();
    }

    applyI18n();
    if (ui) {
      if (typeof ui.onLangChange === "function") {
        ui.onLangChange(function () {
          applyI18n();
        });
      } else if (typeof ui.onChange === "function") {
        ui.onChange(function (_state, detail) {
          if (!detail || detail.langChanged) applyI18n();
        });
      }
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
