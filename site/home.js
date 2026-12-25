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

  function t(key, vars) {
    var lang = ui ? ui.getLang() : "en";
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

  function bindCopyButtons(heroScene) {
    document.querySelectorAll("[data-copy-text]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var text = btn.getAttribute("data-copy-text") || "";
        if (heroScene && heroScene.triggerPulse) heroScene.triggerPulse();
        var done = function () {
          btn.classList.add("is-copied");
          btn.textContent = t("hero.copied");
          window.setTimeout(function () {
            btn.classList.remove("is-copied");
            btn.textContent = t("hero.copy");
          }, 1300);
        };
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(text).then(done).catch(done);
        } else {
          done();
        }
      });
    });
  }

  /* =========================================================================
   * Client-Side Splitscreen Media Lab (File API + WebCrypto SHA-256 + WebGL2)
   * ========================================================================= */
  var PRESETS = {
    range16: { sizeMiB: 16, baseMs: 316, fastMs: 32,  baseBoot: 216, chunks: 16, mode: "range" },
    range50: { sizeMiB: 50, baseMs: 989, fastMs: 101, baseBoot: 216, chunks: 16, mode: "range" },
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
    if (!scene) return;

    var presetBtns = document.querySelectorAll("[data-lab-preset]");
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

    var currentPreset = "range50";
    var localFileInfo = null;
    var daemonOnline = false;
    var raceTimer = 0;

    function syncLabels() {
      scene.setState({
        baseLabel: t("lab.baseLabel"),
        fastLabel: t("lab.fastLabel"),
        bootLabel: t("lab.bootLabel")
      });
    }

    function probeLocalDaemon() {
      // Strictly probes 127.0.0.1:7474 only - never probes any public website origin.
      var ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
      var timer = ctrl ? window.setTimeout(function () { ctrl.abort(); }, 1000) : null;
      fetch(LOCAL_DAEMON + "/api/health", { cache: "no-store", signal: ctrl ? ctrl.signal : undefined })
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (data) {
          if (data && data.status === "ok" && data.engine === "blood") {
            daemonOnline = true;
            liveToggle.disabled = false;
            daemonStatus.textContent = t("lab.daemon.online");
          }
        })
        .catch(function () {
          daemonOnline = false;
          liveToggle.disabled = true;
          liveToggle.checked = false;
          daemonStatus.textContent = t("lab.daemon.offline");
        })
        .finally(function () {
          if (timer) window.clearTimeout(timer);
        });
    }

    function animateRace(cfg) {
      if (raceTimer) cancelAnimationFrame(raceTimer);
      var lanes = Number(lanesInput.value) || 8;
      var scale = 8 / Math.max(lanes, 1);
      var fastTargetMs = cfg.customFastMs != null ? cfg.customFastMs : Math.max(18, cfg.fastMs * Math.pow(scale, 0.72));
      var baseTargetMs = cfg.customBaseMs != null ? cfg.customBaseMs : cfg.baseMs;
      var bootMs = cfg.bootMs != null ? cfg.bootMs : 216;
      var totalBaseVisMs = bootMs + baseTargetMs;
      var visualSpanMs = Math.max(2400, Math.min(4400, totalBaseVisMs * 2.2));
      var simScale = totalBaseVisMs / visualSpanMs;

      var chunkN = cfg.chunks || 16;
      var chunks = new Array(chunkN).fill(0);
      var baseHistory = [];
      var fastHistory = [];
      var t0 = performance.now();
      var fastDoneAt = 0;
      var targetRatio = baseTargetMs / Math.max(fastTargetMs, 1);

      runBtn.disabled = true;
      runBtn.textContent = t("lab.running");

      function step(now) {
        var wallElapsed = now - t0;
        var simMs = wallElapsed * simScale;

        var bootActive = simMs < bootMs;
        var baseBodyMs = Math.max(0, simMs - bootMs);
        var baseProg = Math.min(1, baseBodyMs / Math.max(baseTargetMs, 1));
        var fastProg = Math.min(1, simMs / Math.max(fastTargetMs, 1));

        if (fastProg >= 1 && fastDoneAt === 0) {
          fastDoneAt = now;
        }

        // Update parallel chunk completion bars
        for (var i = 0; i < chunkN; i++) {
          if (fastProg >= 1) {
            chunks[i] = 1;
          } else {
            var wave = Math.floor(i / lanes);
            var laneIdx = i % lanes;
            var startFrac = (wave * lanes) / chunkN;
            var endFrac = Math.min(1, ((wave + 1) * lanes) / chunkN);
            var localSpan = Math.max(0.08, endFrac - startFrac);
            var jitter = 0.85 + ((laneIdx * 37) % 10) * 0.03;
            chunks[i] = Math.max(0, Math.min(1, ((fastProg * jitter) - startFrac * 0.85) / localSpan));
          }
        }

        var avgFastRate = (cfg.sizeMiB / Math.max(fastTargetMs / 1000, 0.001));
        var avgBaseRate = (cfg.sizeMiB / Math.max(baseTargetMs / 1000, 0.001));
        var curFastRate = fastProg < 1 ? avgFastRate * (0.78 + Math.sin(wallElapsed * 0.025) * 0.16) : 0;
        var curBaseRate = (!bootActive && baseProg < 1) ? avgBaseRate * (0.86 + Math.cos(wallElapsed * 0.015) * 0.12) : 0;

        if (fastHistory.length === 0 || (wallElapsed % 40 < 20)) {
          baseHistory.push(curBaseRate);
          fastHistory.push(curFastRate);
          if (baseHistory.length > 96) baseHistory.shift();
          if (fastHistory.length > 96) fastHistory.shift();
        }

        scene.setState({
          lanes: lanes,
          baseProgress: baseProg,
          fastProgress: fastProg,
          baseMs: Math.min(totalBaseVisMs, simMs),
          fastMs: Math.min(fastTargetMs, simMs),
          baseBooting: bootActive,
          fastDoneAt: fastDoneAt,
          baseRate: curBaseRate,
          fastRate: curFastRate,
          speedupLabel: fastProg >= 1 ? targetRatio.toFixed(1) + "x" : "",
          chunks: chunks,
          baseHistory: baseHistory,
          fastHistory: fastHistory
        });

        if (baseProg < 1) {
          raceTimer = requestAnimationFrame(step);
        } else {
          runBtn.disabled = false;
          runBtn.textContent = t("lab.run");
        }
      }

      if (webgl && webgl.isReducedMotion) {
        scene.setState({
          lanes: lanes,
          baseProgress: 0.42,
          fastProgress: 1.0,
          baseMs: totalBaseVisMs * 0.42,
          fastMs: fastTargetMs,
          baseBooting: false,
          fastDoneAt: 0,
          baseRate: cfg.sizeMiB / Math.max(baseTargetMs / 1000, 0.001),
          fastRate: cfg.sizeMiB / Math.max(fastTargetMs / 1000, 0.001),
          speedupLabel: targetRatio.toFixed(1) + "x",
          chunks: new Array(chunkN).fill(1),
          baseHistory: [0, 38, 48, 51, 50, 49, 51, 50],
          fastHistory: [0, 310, 485, 512, 497, 460, 0, 0]
        });
        runBtn.disabled = false;
        runBtn.textContent = t("lab.run");
        return;
      }

      raceTimer = requestAnimationFrame(step);
    }

    function runSelected() {
      var p = PRESETS[currentPreset] || PRESETS.range50;
      var sizeMiB = localFileInfo ? Math.max(1, localFileInfo.size / 1048576) : p.sizeMiB;
      var lanes = Number(lanesInput.value) || 8;

      if (daemonOnline && liveToggle.checked) {
        runBtn.disabled = true;
        runBtn.textContent = t("lab.running");
        var reqMiB = Math.max(1, Math.min(16, Math.round(sizeMiB)));
        fetch(LOCAL_DAEMON + "/api/benchmark", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ size_mib: reqMiB, connections: lanes, mode: "range" })
        })
          .then(function (res) {
            if (!res.ok) throw new Error("HTTP " + res.status);
            return res.json();
          })
          .then(function (data) {
            analysisEl.hidden = false;
            analysisEl.textContent = t("lab.liveDone", {
              bytes: (data.verified_bytes / 1048576).toFixed(1),
              base: data.baseline_mib_s.toFixed(1),
              fast: data.parallel_mib_s.toFixed(1),
              ratio: data.speedup.toFixed(1)
            });
            animateRace({
              sizeMiB: data.verified_bytes / 1048576,
              customBaseMs: data.baseline_ms,
              customFastMs: data.parallel_ms,
              bootMs: 0,
              chunks: Math.max(8, lanes)
            });
          })
          .catch(function (err) {
            analysisEl.hidden = false;
            analysisEl.textContent = t("lab.liveErr", { error: err.message });
            animateRace({ sizeMiB: sizeMiB, baseMs: p.baseMs, fastMs: p.fastMs, chunks: p.chunks });
          });
        return;
      }

      var ratioScale = sizeMiB / p.sizeMiB;
      animateRace({
        sizeMiB: sizeMiB,
        baseMs: localFileInfo ? Math.max(40, p.baseMs * ratioScale) : p.baseMs,
        fastMs: localFileInfo ? Math.max(12, p.fastMs * ratioScale) : p.fastMs,
        bootMs: 216,
        chunks: localFileInfo ? localFileInfo.chunks : p.chunks
      });
    }

    function handleDroppedFile(file) {
      if (!file) return;
      inspectLocalFile(file).then(function (info) {
        localFileInfo = info;
        dropTitle.textContent = t("lab.drop.loaded", { name: info.name, size: formatBytes(info.size) });
        dropSub.textContent = t("lab.drop.detail", {
          kind: info.kind,
          hash: info.hash,
          hashMs: info.hashMs,
          meta: info.meta
        });
        runSelected();
      });
    }

    presetBtns.forEach(function (btn) {
      btn.addEventListener("click", function () {
        localFileInfo = null;
        dropTitle.textContent = t("lab.drop.title");
        dropSub.textContent = t("lab.drop.sub");
        currentPreset = btn.getAttribute("data-lab-preset") || "range50";
        presetBtns.forEach(function (b) {
          var active = b === btn;
          b.classList.toggle("is-active", active);
          b.setAttribute("aria-pressed", active ? "true" : "false");
        });
        runSelected();
      });
    });

    lanesInput.addEventListener("input", function () {
      lanesVal.textContent = lanesInput.value;
      scene.setState({ lanes: Number(lanesInput.value) || 8 });
    });

    runBtn.addEventListener("click", runSelected);

    fileInput.addEventListener("change", function () {
      if (fileInput.files && fileInput.files[0]) handleDroppedFile(fileInput.files[0]);
    });

    ["dragenter", "dragover"].forEach(function (evName) {
      dropzone.addEventListener(evName, function (ev) {
        ev.preventDefault();
        dropzone.classList.add("is-dragover");
      });
    });
    ["dragleave", "drop"].forEach(function (evName) {
      dropzone.addEventListener(evName, function (ev) {
        ev.preventDefault();
        dropzone.classList.remove("is-dragover");
      });
    });
    dropzone.addEventListener("drop", function (ev) {
      if (ev.dataTransfer && ev.dataTransfer.files && ev.dataTransfer.files[0]) {
        handleDroppedFile(ev.dataTransfer.files[0]);
      }
    });

    syncLabels();
    probeLocalDaemon();
    animateRace({ sizeMiB: 50, baseMs: 989, fastMs: 101, bootMs: 216, chunks: 16 });
    return { syncLabels: syncLabels, updateDaemonLabel: function () {
      daemonStatus.textContent = daemonOnline ? t("lab.daemon.online") : t("lab.daemon.offline");
    } };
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
    gui: { path: "site/app/index.html", copy: "bloodstream serve --host 127.0.0.1 --port 7474", href: "./app/", label: "surf.gui.open" },
    ext: { path: "ext/manifest.json", copy: "bloodstream serve --port 7474", href: "./docs/#extension", label: "surf.ext.open" },
    api: { path: "http://127.0.0.1:7474/api/*", copy: "curl -s http://127.0.0.1:7474/api/health", href: "./docs/#api", label: "surf.api.open" }
  };

  function initSurfaces() {
    var tabs = document.querySelectorAll("[data-surface]");
    var panes = document.querySelectorAll("[data-pane]");
    var pathEl = document.getElementById("surface-path");
    var copyBtn = document.getElementById("surface-copy");
    var linkEl = document.getElementById("surface-link");
    var current = "cli";

    function select(key) {
      current = SURFACES[key] ? key : "cli";
      var info = SURFACES[current];
      tabs.forEach(function (tab) {
        tab.setAttribute("aria-selected", tab.getAttribute("data-surface") === current ? "true" : "false");
      });
      panes.forEach(function (pane) {
        pane.hidden = pane.getAttribute("data-pane") !== current;
      });
      if (pathEl) pathEl.textContent = info.path;
      if (copyBtn) copyBtn.setAttribute("data-copy-text", info.copy);
      if (linkEl) {
        linkEl.setAttribute("href", info.href);
        linkEl.textContent = t(info.label);
      }
    }

    tabs.forEach(function (tab) {
      tab.addEventListener("click", function () {
        select(tab.getAttribute("data-surface"));
      });
    });
    select("cli");
    return { refresh: function () { select(current); } };
  }

  function init() {
    initInkDefs();
    var heroScene = webgl ? webgl.createHeroScene(document.getElementById("hero-canvas")) : null;
    bindCopyButtons(heroScene);
    var lab = initSplitscreenLab();
    initEstimator();
    var pipe = initPipeline();
    var surf = initSurfaces();

    function applyI18n() {
      if (ui) ui.translateDom(dict);
      if (lab) {
        lab.syncLabels();
        lab.updateDaemonLabel();
      }
      if (pipe) pipe.refresh();
      if (surf) surf.refresh();
    }

    applyI18n();
    if (ui) ui.onChange(applyI18n);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
