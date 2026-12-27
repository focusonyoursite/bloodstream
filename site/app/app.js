/* Bloodstream GUI & PWA workbench logic. */
(function () {
  "use strict";

  var DEFAULT_DAEMON_URL = "http://127.0.0.1:7474";
  var DEFAULT_TEMPLATE = "%(title)s [%(id)s].%(ext)s";
  var SAMPLE_URL = "https://stream.example.org/watch?v=bs98xHls01";
  var STORAGE_DAEMON_KEY = "bloodstream.daemonUrl";
  var STORAGE_HISTORY_KEY = "bloodstream.history";
  var STORAGE_RECENT_KEY = "bloodstream.recentCommands";
  var POLL_MS = 2000;
  var LANE_COUNT = 8;
  var MAX_LOCAL_HISTORY = 24;
  var MAX_RECENT_CMDS = 12;
  var COPY_KEY_CLI = "cli";
  var COPY_CLI_MS = 1800;
  var COPY_ROW_MS = 1400;

  var ui = window.BloodstreamUI;
  var dict = window.BLOODSTREAM_APP_I18N || { en: {} };

  var probeSeqCounter = 0;
  var inspectSeqCounter = 0;
  var downloadSubmitSeqCounter = 0;
  var demoJobCounter = 0;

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

  function createAbortController() {
    return typeof AbortController !== "undefined" ? new AbortController() : null;
  }

  function readStorage(key, fallback) {
    try {
      var raw = window.localStorage.getItem(key);
      return raw != null ? raw : fallback;
    } catch (_) {
      return fallback;
    }
  }

  function writeStorage(key, value) {
    try {
      window.localStorage.setItem(key, value);
    } catch (_) {}
  }

  function readJsonStorage(key, fallback) {
    try {
      var raw = readStorage(key, null);
      if (!raw) return fallback;
      var parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : fallback;
    } catch (_) {
      return fallback;
    }
  }

  function safeHttpUrl(value) {
    var trimmed = String(value || "").trim();
    if (!trimmed) return null;
    try {
      var parsed = new URL(trimmed);
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
      var h = parsed.hostname.toLowerCase();
      if (h !== "127.0.0.1" && h !== "localhost" && h !== "[::1]") return null;
      return parsed.origin + parsed.pathname.replace(/\/+$/, "");
    } catch (_) {
      return null;
    }
  }

  function isValidMediaUrl(value) {
    var trimmed = String(value || "").trim();
    if (!trimmed) return false;
    try {
      var parsed = new URL(trimmed);
      return parsed.protocol === "http:" || parsed.protocol === "https:";
    } catch (_) {
      return false;
    }
  }

  function isSafeThumbnailUrl(value) {
    return isValidMediaUrl(value);
  }

  function formatBytes(bytes) {
    var n = Number(bytes) || 0;
    if (n <= 0) return t("sizeUnknown");
    var units = ["B", "KiB", "MiB", "GiB"];
    var idx = 0;
    while (n >= 1024 && idx < units.length - 1) {
      n /= 1024;
      idx += 1;
    }
    return (idx === 0 ? Math.round(n) : n.toFixed(n >= 100 ? 0 : 1)) + " " + units[idx];
  }

  function formatDuration(secs, isLive) {
    if (isLive) return t("mediaDurationLive");
    var total = Math.max(0, Math.floor(Number(secs) || 0));
    if (total === 0) return "";
    var h = Math.floor(total / 3600);
    var m = Math.floor((total % 3600) / 60);
    var s = total % 60;
    function pad(v) { return v < 10 ? "0" + v : String(v); }
    return h > 0 ? (h + ":" + pad(m) + ":" + pad(s)) : (m + ":" + pad(s));
  }

  function normalizeTimestampMs(ts) {
    var n = Number(ts) || 0;
    if (n <= 0) return 0;
    return n > 1e12 ? n : n * 1000;
  }

  function normalizeProtocol(proto) {
    var p = String(proto || "https").toLowerCase();
    if (p === "hls" || p === "m3u8" || p === "m3u8_native") return "m3u8_native";
    if (p === "dash" || p === "mpd") return "dash";
    if (p === "http") return "http";
    if (p === "https") return "https";
    if (p === "direct") return "direct";
    return p;
  }

  function normalizeFormat(raw) {
    var vcodec = String(raw.vcodec || "none");
    var acodec = String(raw.acodec || "none");
    var hasVideo = typeof raw.has_video === "boolean" ? raw.has_video : (vcodec !== "none" && vcodec !== "");
    var hasAudio = typeof raw.has_audio === "boolean" ? raw.has_audio : (acodec !== "none" && acodec !== "");
    return {
      format_id: String(raw.format_id || ""),
      url: String(raw.url || ""),
      ext: String(raw.ext || "mp4").toLowerCase(),
      protocol: normalizeProtocol(raw.protocol),
      vcodec: vcodec,
      acodec: acodec,
      width: Number(raw.width) || 0,
      height: Number(raw.height) || 0,
      fps: Number(raw.fps) || 0,
      tbr: Number(raw.tbr) || 0,
      abr: Number(raw.abr) || 0,
      filesize: Number(raw.filesize) || 0,
      filesize_approx: Number(raw.filesize_approx) || 0,
      format_note: String(raw.format_note || ""),
      has_video: hasVideo,
      has_audio: hasAudio,
      is_drm: Boolean(raw.is_drm)
    };
  }

  function normalizeMediaInfo(raw, sourceMode, fallbackUrl) {
    var formats = Array.isArray(raw.formats) ? raw.formats.map(normalizeFormat) : [];
    return {
      id: String(raw.id || "media"),
      title: String(raw.title || fallbackUrl || "Untitled stream"),
      uploader: String(raw.uploader || raw.channel || ""),
      extractor_key: String(raw.extractor_key || raw.extractor || "Generic"),
      webpage_url: String(raw.webpage_url || fallbackUrl || ""),
      duration: Number(raw.duration) || 0,
      upload_date: String(raw.upload_date || ""),
      is_live: Boolean(raw.is_live),
      ext: String(raw.ext || "mp4"),
      thumbnails: Array.isArray(raw.thumbnails) ? raw.thumbnails : [],
      formats: formats,
      source: sourceMode
    };
  }

  function buildSampleMedia(targetUrl) {
    var cleanUrl = isValidMediaUrl(targetUrl) ? targetUrl.trim() : SAMPLE_URL;
    var seed = "bs98xHls01";
    var title = "Parallel Range & HLS Benchmark Capture (4K60)";
    var uploader = "Bloodstream Lab";
    var extractor = "DemoSample";

    try {
      var parsed = new URL(cleanUrl);
      var vParam = parsed.searchParams.get("v") || parsed.searchParams.get("id");
      if (vParam) {
        seed = vParam.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 14) || seed;
      } else {
        var seg = parsed.pathname.split("/").filter(Boolean).pop() || "";
        if (seg) {
          seed = seg.replace(/\.[^.]+$/, "").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 14) || seed;
        }
      }
      if (cleanUrl !== SAMPLE_URL) {
        title = "Sample stream from " + parsed.hostname + " (" + seed + ")";
        uploader = parsed.hostname;
        if (/\.m3u8(\?|$)/i.test(cleanUrl)) extractor = "HLS";
        else if (/\.mpd(\?|$)/i.test(cleanUrl)) extractor = "DASH";
      }
    } catch (_) {}

    return normalizeMediaInfo({
      id: seed,
      title: title,
      uploader: uploader,
      extractor_key: extractor,
      webpage_url: cleanUrl,
      duration: 542,
      upload_date: "20261224",
      is_live: false,
      ext: "mp4",
      thumbnails: [],
      formats: [
        { format_id: "313", ext: "webm", protocol: "dash", vcodec: "vp9", acodec: "none", width: 3840, height: 2160, fps: 60, filesize: 512000000, has_video: true, has_audio: false },
        { format_id: "299", ext: "mp4", protocol: "https", vcodec: "avc1.64002a", acodec: "none", width: 1920, height: 1080, fps: 60, filesize: 196000000, has_video: true, has_audio: false },
        { format_id: "137", ext: "mp4", protocol: "https", vcodec: "avc1.640028", acodec: "none", width: 1920, height: 1080, fps: 30, filesize: 141557760, has_video: true, has_audio: false },
        { format_id: "248", ext: "webm", protocol: "dash", vcodec: "vp9", acodec: "none", width: 1920, height: 1080, fps: 30, filesize: 118489088, has_video: true, has_audio: false },
        { format_id: "232", ext: "mp4", protocol: "m3u8_native", vcodec: "avc1.4d401f", acodec: "none", width: 1280, height: 720, fps: 30, filesize_approx: 68157440, has_video: true, has_audio: false },
        { format_id: "18", ext: "mp4", protocol: "https", vcodec: "avc1.42001e", acodec: "mp4a.40.2", width: 640, height: 360, fps: 30, filesize: 33554432, has_video: true, has_audio: true },
        { format_id: "140", ext: "m4a", protocol: "https", vcodec: "none", acodec: "mp4a.40.2", abr: 129, filesize: 14050918, has_video: false, has_audio: true },
        { format_id: "251", ext: "webm", protocol: "dash", vcodec: "none", acodec: "opus", abr: 160, filesize: 11744051, has_video: false, has_audio: true },
        { format_id: "250", ext: "webm", protocol: "dash", vcodec: "none", acodec: "opus", abr: 70, filesize: 5242880, has_video: false, has_audio: true }
      ]
    }, "demo", cleanUrl);
  }

  function effectiveSize(f) {
    return f ? (f.filesize > 0 ? f.filesize : f.filesize_approx) : 0;
  }

  function shellQuote(value) {
    var s = String(value == null ? "" : value);
    if (/^[a-zA-Z0-9._/:=-]+$/.test(s)) return s;
    return "'" + s.replace(/'/g, "'\\''") + "'";
  }

  function sanitizeFilename(name) {
    return String(name || "")
      .replace(/[<>:"/\\|?*\x00-\x1f]/g, "_")
      .replace(/\s+/g, " ")
      .trim();
  }

  function expandTemplatePreview(template, media, targetExt) {
    var safeTpl = String(template || DEFAULT_TEMPLATE).trim() || DEFAULT_TEMPLATE;
    var map = {
      title: media ? media.title : "video",
      id: media ? media.id : "id",
      ext: targetExt || (media ? media.ext : "mp4"),
      uploader: media ? (media.uploader || "unknown") : "unknown",
      upload_date: media ? (media.upload_date || "00000000") : "00000000",
      extractor: media ? media.extractor_key : "generic",
      duration_string: media ? (formatDuration(media.duration, media.is_live) || "0:00") : "0:00",
      playlist_index: "01"
    };
    var out = safeTpl.replace(/%\(([^)|]+)(?:\|([^)]*))?\)([^a-zA-Z%]*[sd])/g, function (_, key, defVal) {
      var k = String(key).trim();
      var val = map[k];
      if (val == null || val === "") val = defVal != null ? defVal : "";
      return String(val);
    });
    return sanitizeFilename(out) || ("output." + (targetExt || "mp4"));
  }

  function nextDemoJobId() {
    demoJobCounter += 1;
    return "demo-" + Date.now().toString(36) + "-" + demoJobCounter.toString(36);
  }

  function normalizeStoredDemoJobs(rawList) {
    var out = [];
    var changed = false;
    for (var i = 0; i < rawList.length && out.length < MAX_LOCAL_HISTORY; i++) {
      var raw = rawList[i];
      if (!raw || typeof raw !== "object") {
        changed = true;
        continue;
      }
      var status;
      if (raw.status === "done") {
        status = "done";
      } else {
        // Any persisted "running" demo job lost its timer on reload; normalize to "interrupted".
        if (raw.status !== "interrupted") changed = true;
        status = "interrupted";
      }
      var lanes = [];
      for (var l = 0; l < LANE_COUNT; l++) {
        var val = Array.isArray(raw.lanes) ? Number(raw.lanes[l]) : NaN;
        lanes.push(isFinite(val) ? Math.min(100, Math.max(0, val)) : (status === "done" ? 100 : 0));
      }
      out.push({
        id: raw.id ? String(raw.id) : ("demo-stored-" + i),
        source: "demo",
        title: String(raw.title || raw.url || "Demo transfer"),
        url: String(raw.url || ""),
        status: status,
        timerId: null,
        format: String(raw.format || ""),
        output_path: String(raw.output_path || ""),
        error: String(raw.error || ""),
        started_at: Number(raw.started_at) || 0,
        finished_at: Number(raw.finished_at) || 0,
        lanes: lanes,
        cmd: String(raw.cmd || ""),
        totalBytes: Number(raw.totalBytes) || 0,
        speedLabel: String(raw.speedLabel || "")
      });
    }
    return { jobs: out, changed: changed };
  }

  function serializeDemoJob(job) {
    return {
      id: job.id,
      title: job.title,
      url: job.url,
      status: job.status,
      format: job.format,
      output_path: job.output_path,
      error: job.error,
      started_at: job.started_at,
      finished_at: job.finished_at,
      lanes: job.lanes.slice(0, LANE_COUNT),
      cmd: job.cmd,
      totalBytes: job.totalBytes,
      speedLabel: job.speedLabel
    };
  }

  function normalizeDaemonJob(raw) {
    var rawStatus = String(raw && raw.status ? raw.status : "running");
    var status = (rawStatus === "done" || rawStatus === "failed") ? rawStatus : "running";
    return {
      id: String(raw && raw.id != null ? raw.id : ""),
      source: "daemon",
      title: String((raw && (raw.output_path || raw.url)) || ""),
      url: String((raw && raw.url) || ""),
      status: status,
      format: String((raw && raw.format) || ""),
      output_path: String((raw && raw.output_path) || ""),
      error: String((raw && raw.error) || ""),
      started_at: normalizeTimestampMs(raw && raw.started_at),
      finished_at: normalizeTimestampMs(raw && raw.finished_at),
      lanes: status === "done" ? [100, 100, 100, 100, 100, 100, 100, 100] : null,
      cmd: "",
      speedLabel: ""
    };
  }

  var initialLocalLoad = normalizeStoredDemoJobs(readJsonStorage(STORAGE_HISTORY_KEY, []));

  var state = {
    daemonOverride: readStorage(STORAGE_DAEMON_KEY, ""),

    // AE-1: DaemonConnection =
    //   { status: "checking", targetUrl, probeSeq, abort }
    // | { status: "connected", url, info, jobs, pollPhase, pollSeq, pollTimer, pollAbort }
    // | { status: "demo", lastUrl, reason }
    daemon: {
      status: "checking",
      targetUrl: DEFAULT_DAEMON_URL,
      probeSeq: 0,
      abort: null
    },

    // AE-1: DaemonPopover =
    //   { open: false }
    // | { open: true, draftUrl, dirty, validationKey }
    popover: { open: false },

    // AE-2: InspectState =
    //   { status: "idle" }
    // | { status: "inspecting", requestId, url, abort, prevMedia, prevInspectedUrl }
    // | { status: "ready", url, inspectedUrl, media, stale }
    inspect: { status: "idle" },

    // AE-2: FormatSelection =
    //   { kind: "auto", videoId, audioId }
    // | { kind: "1080p", videoId, audioId }
    // | { kind: "audio_extract", codec, audioId }
    // | { kind: "custom_muxed", formatId }
    // | { kind: "custom_pair", videoId, audioId }
    // | { kind: "custom_audio_only", audioId }
    // | { kind: "custom_empty" }
    selection: { kind: "auto", videoId: null, audioId: null },

    // AE-3: DownloadSubmitState =
    //   { status: "idle" }
    // | { status: "submitting", seq, abort }
    downloadSubmit: { status: "idle" },

    // AE-6: Map<string, { status: "idle" } | { status: "copied", timerId }>
    copyFeedback: new Map(),

    // AE-7: SwRegistrationState =
    //   { status: "unsupported" }
    // | { status: "waiting_load" }
    // | { status: "registering" }
    // | { status: "registered", registration }
    // | { status: "failed", error }
    sw: { status: "unsupported" },

    // AE-9: InstallPromptState =
    //   { status: "unavailable" }
    // | { status: "ready", event }
    // | { status: "prompting" }
    // | { status: "installed" }
    installPrompt: { status: "unavailable" },

    url: SAMPLE_URL,
    connections: 8,
    fragments: 8,
    backend: "auto",
    template: DEFAULT_TEMPLATE,
    opts: {
      subs: false,
      metadata: true,
      chapters: true,
      thumbnail: false
    },

    localJobs: initialLocalLoad.jobs,
    recentCommands: readJsonStorage(STORAGE_RECENT_KEY, []),

    // Banner state: null | { key, vars, tone }
    notice: null,
    feedback: null,
    liveJobId: null
  };

  if (initialLocalLoad.changed) {
    writeStorage(STORAGE_HISTORY_KEY, JSON.stringify(state.localJobs.map(serializeDemoJob)));
  }

  var els = {};

  function cacheElements() {
    els.svgDefs = document.getElementById("bs-svg-defs");
    els.daemonBtn = document.getElementById("daemon-status-btn");
    els.daemonDot = document.getElementById("daemon-dot");
    els.daemonLabel = document.getElementById("daemon-label");
    els.daemonPopover = document.getElementById("daemon-popover");
    els.daemonCloseBtn = document.getElementById("daemon-close-btn");
    els.daemonUrlInput = document.getElementById("daemon-url-input");
    els.daemonSaveBtn = document.getElementById("daemon-save-btn");
    els.daemonResetBtn = document.getElementById("daemon-reset-btn");
    els.daemonMsg = document.getElementById("daemon-popover-msg");
    els.installBtn = document.getElementById("pwa-install-btn");

    els.inspectForm = document.getElementById("inspect-form");
    els.urlInput = document.getElementById("url-input");
    els.urlClearBtn = document.getElementById("url-clear-btn");
    els.pasteBtn = document.getElementById("paste-btn");
    els.inspectBtn = document.getElementById("inspect-btn");
    els.sampleUrlBtn = document.getElementById("sample-url-btn");
    els.inspectNotice = document.getElementById("inspect-notice");
    els.mediaSummary = document.getElementById("media-summary");
    els.mediaThumb = document.getElementById("media-thumb");
    els.mediaTitle = document.getElementById("media-title");
    els.mediaSub = document.getElementById("media-sub");

    els.presetBtns = Array.prototype.slice.call(document.querySelectorAll("[data-preset]"));
    els.formatTbody = document.getElementById("format-tbody");
    els.selectionSummary = document.getElementById("selection-summary");

    els.connectionsRange = document.getElementById("connections-range");
    els.connectionsVal = document.getElementById("connections-val");
    els.fragmentsRange = document.getElementById("fragments-range");
    els.fragmentsVal = document.getElementById("fragments-val");
    els.backendBtns = Array.prototype.slice.call(document.querySelectorAll("[data-backend]"));
    els.templateInput = document.getElementById("template-input");
    els.templatePreview = document.getElementById("template-preview-val");

    els.optSubs = document.getElementById("opt-subs");
    els.optMetadata = document.getElementById("opt-metadata");
    els.optChapters = document.getElementById("opt-chapters");
    els.optThumbnail = document.getElementById("opt-thumbnail");
    els.downloadBtn = document.getElementById("download-btn");
    els.downloadFeedback = document.getElementById("download-feedback");
    els.liveCard = document.getElementById("live-transfer-card");
    els.liveTitle = document.getElementById("live-transfer-title");
    els.liveStatus = document.getElementById("live-transfer-status");
    els.liveCloseBtn = document.getElementById("live-transfer-close");
    els.liveLanes = document.getElementById("live-transfer-lanes");
    els.liveMeta = document.getElementById("live-transfer-meta");
    els.jumpQueueBtn = document.getElementById("jump-queue-btn");

    els.cliOutput = document.getElementById("cli-output");
    els.copyCliBtn = document.getElementById("copy-cli-btn");

    els.queueSection = document.getElementById("queue-section");
    els.pollNote = document.getElementById("poll-note");
    els.clearHistoryBtn = document.getElementById("clear-history-btn");
    els.queueList = document.getElementById("queue-list");
    els.recentList = document.getElementById("recent-list");
    els.footerDaemonUrl = document.getElementById("footer-daemon-url");
  }

  /* ---- Inspect & FormatSelection helpers (AE-2) ---- */

  function getDisplayedMedia() {
    if (state.inspect.status === "ready") return state.inspect.media;
    if (state.inspect.status === "inspecting") return state.inspect.prevMedia;
    return null;
  }

  function getFreshMediaForUrl(targetUrl) {
    if (state.inspect.status !== "ready" || state.inspect.stale) return null;
    var normalizedTarget = String(targetUrl != null ? targetUrl : state.url).trim();
    if (!normalizedTarget || state.inspect.inspectedUrl !== normalizedTarget) return null;
    return state.inspect.media;
  }

  function findFormatById(media, id) {
    if (!media || !id) return null;
    for (var i = 0; i < media.formats.length; i++) {
      if (media.formats[i].format_id === id) return media.formats[i];
    }
    return null;
  }

  function getPresetName(selection) {
    if (!selection) return "auto";
    if (selection.kind === "auto") return "auto";
    if (selection.kind === "1080p") return "1080p";
    if (selection.kind === "audio_extract") return selection.codec;
    return "custom";
  }

  function getSelectedVideoId(selection) {
    if (!selection) return null;
    if (selection.kind === "auto" || selection.kind === "1080p" || selection.kind === "custom_pair") {
      return selection.videoId;
    }
    if (selection.kind === "custom_muxed") return selection.formatId;
    return null;
  }

  function getSelectedAudioId(selection) {
    if (!selection) return null;
    if (selection.kind === "auto" || selection.kind === "1080p" ||
        selection.kind === "audio_extract" || selection.kind === "custom_pair" ||
        selection.kind === "custom_audio_only") {
      return selection.audioId;
    }
    return null;
  }

  function pickBestVideo(formats, maxHeight, preferExt) {
    var candidates = formats.filter(function (f) {
      if (f.is_drm || !f.has_video) return false;
      if (maxHeight > 0 && f.height > maxHeight) return false;
      return true;
    });
    if (candidates.length === 0) return null;
    candidates.sort(function (a, b) {
      var aExt = preferExt && a.ext === preferExt ? 1 : 0;
      var bExt = preferExt && b.ext === preferExt ? 1 : 0;
      if (aExt !== bExt) return bExt - aExt;
      if (a.height !== b.height) return b.height - a.height;
      if (a.fps !== b.fps) return b.fps - a.fps;
      return effectiveSize(b) - effectiveSize(a);
    });
    return candidates[0];
  }

  function pickBestAudio(formats, preferCodecOrExt) {
    var candidates = formats.filter(function (f) {
      return !f.is_drm && f.has_audio && !f.has_video;
    });
    if (candidates.length === 0) {
      candidates = formats.filter(function (f) {
        return !f.is_drm && f.has_audio;
      });
    }
    if (candidates.length === 0) return null;
    candidates.sort(function (a, b) {
      var aMatch = preferCodecOrExt && (a.acodec.toLowerCase().indexOf(preferCodecOrExt) !== -1 || a.ext === preferCodecOrExt) ? 1 : 0;
      var bMatch = preferCodecOrExt && (b.acodec.toLowerCase().indexOf(preferCodecOrExt) !== -1 || b.ext === preferCodecOrExt) ? 1 : 0;
      if (aMatch !== bMatch) return bMatch - aMatch;
      if (a.abr !== b.abr) return b.abr - a.abr;
      return effectiveSize(b) - effectiveSize(a);
    });
    return candidates[0];
  }

  function applyPreset(preset) {
    var media = getFreshMediaForUrl(state.url) || getDisplayedMedia();
    var formats = media ? media.formats : [];

    if (preset === "auto") {
      var vAuto = pickBestVideo(formats, 0, null);
      var aAuto = vAuto && vAuto.has_audio ? null : pickBestAudio(formats, null);
      state.selection = {
        kind: "auto",
        videoId: vAuto ? vAuto.format_id : null,
        audioId: aAuto ? aAuto.format_id : null
      };
    } else if (preset === "1080p") {
      var v1080 = pickBestVideo(formats, 1080, "mp4") || pickBestVideo(formats, 1080, null);
      var aM4a = v1080 && v1080.has_audio ? null : (pickBestAudio(formats, "m4a") || pickBestAudio(formats, null));
      state.selection = {
        kind: "1080p",
        videoId: v1080 ? v1080.format_id : null,
        audioId: aM4a ? aM4a.format_id : null
      };
    } else if (preset === "mp3") {
      var aMp3 = pickBestAudio(formats, "m4a") || pickBestAudio(formats, "opus") || pickBestAudio(formats, null);
      state.selection = {
        kind: "audio_extract",
        codec: "mp3",
        audioId: aMp3 ? aMp3.format_id : null
      };
    } else if (preset === "opus") {
      var aOpus = pickBestAudio(formats, "opus") || pickBestAudio(formats, null);
      state.selection = {
        kind: "audio_extract",
        codec: "opus",
        audioId: aOpus ? aOpus.format_id : null
      };
    } else if (preset === "custom") {
      if (getPresetName(state.selection) !== "custom") {
        var curV = findFormatById(media, getSelectedVideoId(state.selection));
        var curA = findFormatById(media, getSelectedAudioId(state.selection));
        if (curV && curV.has_audio && !curA) {
          state.selection = { kind: "custom_muxed", formatId: curV.format_id };
        } else if (curV) {
          state.selection = { kind: "custom_pair", videoId: curV.format_id, audioId: curA ? curA.format_id : null };
        } else if (curA) {
          state.selection = { kind: "custom_audio_only", audioId: curA.format_id };
        } else {
          state.selection = { kind: "custom_empty" };
        }
      }
    }

    syncPresetButtons();
    renderFormats();
    renderCliCommand();
    renderTemplatePreview();
  }

  function getSelectionDescriptor(targetUrlOverride) {
    var targetUrl = String(targetUrlOverride != null ? targetUrlOverride : state.url).trim();
    var freshMedia = getFreshMediaForUrl(targetUrl);
    var sel = state.selection;
    var v = freshMedia ? findFormatById(freshMedia, getSelectedVideoId(sel)) : null;
    var a = freshMedia ? findFormatById(freshMedia, getSelectedAudioId(sel)) : null;

    var extractAudio = sel.kind === "audio_extract" || sel.kind === "custom_audio_only" || (!v && !!a);
    var audioFormat = sel.kind === "audio_extract" ? sel.codec : "best";
    var formatSpec = "bv*+ba/b";

    if (sel.kind === "auto") {
      formatSpec = "bv*+ba/b";
    } else if (sel.kind === "1080p") {
      formatSpec = "bv*[height<=1080][ext=mp4]+ba[ext=m4a]/bv*[height<=1080]+ba/b";
    } else if (sel.kind === "audio_extract") {
      formatSpec = (freshMedia && a) ? a.format_id : "ba/b";
    } else if (sel.kind === "custom_muxed") {
      formatSpec = (freshMedia && v) ? v.format_id : "bv*+ba/b";
    } else if (sel.kind === "custom_pair") {
      if (freshMedia && v && a) formatSpec = v.format_id + "+" + a.format_id;
      else if (freshMedia && v) formatSpec = v.format_id;
      else if (freshMedia && a) formatSpec = a.format_id;
      else formatSpec = "bv*+ba/b";
    } else if (sel.kind === "custom_audio_only") {
      formatSpec = (freshMedia && a) ? a.format_id : "ba/b";
    } else {
      formatSpec = "b";
    }

    var outExt = "mp4";
    if (extractAudio) {
      outExt = audioFormat === "best" ? (a ? a.ext : "m4a") : audioFormat;
    } else if (sel.kind === "1080p") {
      outExt = "mp4";
    } else if (v && a) {
      outExt = (v.ext === "mp4" && (a.ext === "m4a" || a.ext === "mp4")) ? "mp4" : "mkv";
    } else if (v) {
      outExt = v.ext;
    }

    var mergeFormat = (!extractAudio && v && a) ? outExt : (sel.kind === "1080p" ? "mp4" : "");
    var totalBytes = effectiveSize(v) + (a && (!v || a.format_id !== v.format_id) ? effectiveSize(a) : 0);

    return {
      video: v,
      audio: a,
      freshMedia: freshMedia,
      formatSpec: formatSpec,
      extractAudio: extractAudio,
      audioFormat: audioFormat,
      outExt: outExt,
      mergeFormat: mergeFormat,
      totalBytes: totalBytes
    };
  }

  function buildCliParts(urlOverride) {
    var targetUrl = String(urlOverride != null ? urlOverride : state.url).trim();
    var sel = getSelectionDescriptor(targetUrl);
    var displayUrl = targetUrl || "<url>";
    var parts = [{ kind: "bin", text: "./bloodstream" }];

    if (sel.extractAudio) {
      parts.push({ kind: "flag", text: "-x" });
      if (sel.audioFormat && sel.audioFormat !== "best") {
        parts.push({ kind: "flag", text: "--audio-format" });
        parts.push({ kind: "val", text: sel.audioFormat });
      }
      if (getPresetName(state.selection) === "custom" && sel.audio) {
        parts.push({ kind: "flag", text: "-f" });
        parts.push({ kind: "val", text: sel.formatSpec });
      }
    } else {
      parts.push({ kind: "flag", text: "-f" });
      parts.push({ kind: "str", text: sel.formatSpec });
      if (sel.mergeFormat) {
        parts.push({ kind: "flag", text: "--merge-output-format" });
        parts.push({ kind: "val", text: sel.mergeFormat });
      }
    }

    if (state.connections !== 4) {
      parts.push({ kind: "flag", text: "--connections" });
      parts.push({ kind: "num", text: String(state.connections) });
    }
    if (state.fragments !== 8) {
      parts.push({ kind: "flag", text: "-N" });
      parts.push({ kind: "num", text: String(state.fragments) });
    }
    if (state.backend !== "auto") {
      parts.push({ kind: "flag", text: "--http-backend" });
      parts.push({ kind: "val", text: state.backend });
    }

    var tpl = state.template.trim() || DEFAULT_TEMPLATE;
    parts.push({ kind: "flag", text: "-o" });
    parts.push({ kind: "str", text: tpl });

    if (state.opts.subs) {
      parts.push({ kind: "flag", text: "--write-subs" });
      parts.push({ kind: "flag", text: "--embed-subs" });
    }
    if (state.opts.metadata) {
      parts.push({ kind: "flag", text: "--embed-metadata" });
    }
    if (state.opts.chapters) {
      parts.push({ kind: "flag", text: "--embed-chapters" });
    }
    if (state.opts.thumbnail) {
      parts.push({ kind: "flag", text: "--embed-thumbnail" });
    }

    parts.push({ kind: "url", text: displayUrl });
    return parts;
  }

  function buildCliString(parts) {
    return parts.map(function (p) {
      if (p.kind === "bin" || p.kind === "flag" || p.kind === "num") return p.text;
      return shellQuote(p.text);
    }).join(" ");
  }

  function renderCliCommand() {
    var parts = buildCliParts();
    var frag = document.createDocumentFragment();
    parts.forEach(function (p, idx) {
      if (idx > 0) frag.appendChild(document.createTextNode(" "));
      var span = document.createElement("span");
      var display = (p.kind === "bin" || p.kind === "flag" || p.kind === "num") ? p.text : shellQuote(p.text);
      span.textContent = display;
      if (p.kind === "bin") span.className = "tk-f";
      else if (p.kind === "flag") span.className = "tk-k";
      else if (p.kind === "num") span.className = "tk-n";
      else if (p.kind === "str" || p.kind === "url") span.className = "tk-s";
      else span.className = "tk-t";
      frag.appendChild(span);
    });
    els.cliOutput.textContent = "";
    els.cliOutput.appendChild(frag);
  }

  function renderTemplatePreview() {
    var sel = getSelectionDescriptor();
    els.templatePreview.textContent = expandTemplatePreview(state.template, sel.freshMedia, sel.outExt);
  }

  function syncPresetButtons() {
    var activePreset = getPresetName(state.selection);
    els.presetBtns.forEach(function (btn) {
      var active = btn.getAttribute("data-preset") === activePreset;
      btn.setAttribute("aria-pressed", active ? "true" : "false");
      btn.classList.toggle("is-active", active);
    });
  }

  function syncBackendButtons() {
    els.backendBtns.forEach(function (btn) {
      var active = btn.getAttribute("data-backend") === state.backend;
      btn.setAttribute("aria-pressed", active ? "true" : "false");
      btn.classList.toggle("is-active", active);
    });
  }

  function renderNotice() {
    if (!state.notice || !state.notice.key) {
      els.inspectNotice.hidden = true;
      els.inspectNotice.textContent = "";
      els.inspectNotice.className = "wb-notice";
      return;
    }
    els.inspectNotice.hidden = false;
    els.inspectNotice.textContent = t(state.notice.key, state.notice.vars);
    els.inspectNotice.className = "wb-notice" + (state.notice.tone ? " is-" + state.notice.tone : "");
  }

  function setNotice(key, vars, tone) {
    state.notice = key ? { key: key, vars: vars || null, tone: tone || "" } : null;
    renderNotice();
  }

  function renderFeedback() {
    if (!state.feedback || !state.feedback.key) {
      els.downloadFeedback.hidden = true;
      els.downloadFeedback.textContent = "";
      els.downloadFeedback.className = "wb-feedback";
      return;
    }
    els.downloadFeedback.hidden = false;
    els.downloadFeedback.textContent = t(state.feedback.key, state.feedback.vars);
    els.downloadFeedback.className = "wb-feedback" + (state.feedback.tone ? " is-" + state.feedback.tone : "");
  }

  function setFeedback(key, vars, tone) {
    state.feedback = key ? { key: key, vars: vars || null, tone: tone || "" } : null;
    renderFeedback();
  }

  function renderInspectControls() {
    var busy = state.inspect.status === "inspecting";
    els.inspectBtn.disabled = busy;
    els.inspectBtn.textContent = busy ? t("inspectingBtn") : t("inspectBtn");
  }

  function renderDownloadControls() {
    var submitting = state.downloadSubmit.status === "submitting";
    els.downloadBtn.disabled = submitting;
    if (submitting) {
      els.downloadBtn.textContent = t("downloadingBtn");
    } else if (state.daemon.status === "connected") {
      els.downloadBtn.textContent = t("downloadBtn");
    } else {
      els.downloadBtn.textContent = t("downloadDemoBtn");
    }
  }

  function createFallbackThumbSvg() {
    var svgNS = "http://www.w3.org/2000/svg";
    var svg = document.createElementNS(svgNS, "svg");
    svg.setAttribute("viewBox", "0 0 96 54");
    svg.setAttribute("width", "96");
    svg.setAttribute("height", "54");
    for (var i = 0; i < 8; i++) {
      var rect = document.createElementNS(svgNS, "rect");
      rect.setAttribute("x", String(8 + (i % 2) * 8));
      rect.setAttribute("y", String(7 + i * 5.2));
      rect.setAttribute("width", String(30 + ((i * 17) % 44)));
      rect.setAttribute("height", "2.6");
      rect.setAttribute("fill", "currentColor");
      rect.setAttribute("opacity", String(0.32 + (i % 3) * 0.2));
      svg.appendChild(rect);
    }
    return svg;
  }

  function renderMediaSummary() {
    var media = getDisplayedMedia();
    if (!media) {
      els.mediaSummary.hidden = true;
      return;
    }
    els.mediaSummary.hidden = false;
    els.mediaTitle.textContent = media.title;

    var parts = [];
    if (media.uploader) parts.push(media.uploader);
    var dur = formatDuration(media.duration, media.is_live);
    if (dur) parts.push(dur);
    parts.push(t("mediaFormatsCount", { count: media.formats.length }));
    parts.push(media.source === "live" ? t("mediaLiveSource") : t("mediaDemoSource"));
    els.mediaSub.textContent = parts.join(" · ");

    els.mediaThumb.textContent = "";
    var thumbCandidate = null;
    if (media.thumbnails && media.thumbnails.length > 0) {
      for (var i = media.thumbnails.length - 1; i >= 0; i--) {
        if (media.thumbnails[i] && isSafeThumbnailUrl(media.thumbnails[i].url)) {
          thumbCandidate = media.thumbnails[i].url;
          break;
        }
      }
    }
    if (thumbCandidate) {
      var img = document.createElement("img");
      img.src = thumbCandidate;
      img.alt = "";
      img.loading = "lazy";
      img.referrerPolicy = "no-referrer";
      img.addEventListener("error", function () {
        // Ignore stale error events from detached thumbnail elements.
        if (!img.isConnected || img.parentNode !== els.mediaThumb) return;
        els.mediaThumb.textContent = "";
        els.mediaThumb.appendChild(createFallbackThumbSvg());
      });
      els.mediaThumb.appendChild(img);
    } else {
      els.mediaThumb.appendChild(createFallbackThumbSvg());
    }
  }

  function selectFormatRow(fmt) {
    if (fmt.is_drm) return;
    var freshMedia = getFreshMediaForUrl(state.url);
    if (!freshMedia) return;

    var curSel = state.selection;
    var curVideoId = getSelectedVideoId(curSel);
    var curAudioId = getSelectedAudioId(curSel);

    if (fmt.has_video && fmt.has_audio) {
      if (curSel.kind === "custom_muxed" && curSel.formatId === fmt.format_id) {
        state.selection = { kind: "custom_empty" };
      } else {
        state.selection = { kind: "custom_muxed", formatId: fmt.format_id };
      }
    } else if (fmt.has_video) {
      // Allow deselecting video in custom mode (falling back to audio-only or empty).
      if (curVideoId === fmt.format_id) {
        if (curAudioId) {
          state.selection = { kind: "custom_audio_only", audioId: curAudioId };
        } else {
          state.selection = { kind: "custom_empty" };
        }
      } else {
        var nextAudioId = curAudioId;
        var keepVideoOnly = curSel.kind === "custom_pair" && curSel.audioId == null;
        if (!nextAudioId && !keepVideoOnly) {
          var bestA = pickBestAudio(freshMedia.formats, fmt.ext === "mp4" ? "m4a" : "opus") || pickBestAudio(freshMedia.formats, null);
          nextAudioId = bestA ? bestA.format_id : null;
        }
        state.selection = { kind: "custom_pair", videoId: fmt.format_id, audioId: nextAudioId };
      }
    } else if (fmt.has_audio) {
      if (curAudioId === fmt.format_id) {
        if (curVideoId) {
          state.selection = { kind: "custom_pair", videoId: curVideoId, audioId: null };
        } else {
          state.selection = { kind: "custom_empty" };
        }
      } else {
        var curVideoFmt = findFormatById(freshMedia, curVideoId);
        if (curVideoFmt && !curVideoFmt.has_audio) {
          state.selection = { kind: "custom_pair", videoId: curVideoFmt.format_id, audioId: fmt.format_id };
        } else {
          state.selection = { kind: "custom_audio_only", audioId: fmt.format_id };
        }
      }
    }

    syncPresetButtons();
    renderFormats();
    renderCliCommand();
    renderTemplatePreview();
  }

  function formatResolution(f) {
    if (f.has_video && f.width > 0 && f.height > 0) return f.width + "x" + f.height;
    if (f.has_video && f.height > 0) return f.height + "p";
    if (f.has_audio && !f.has_video) return t("resAudioOnly");
    return t("resUnknown");
  }

  function formatCodecs(f) {
    if (f.is_drm) return t("drmLocked");
    var list = [];
    if (f.vcodec && f.vcodec !== "none") list.push(f.vcodec);
    if (f.acodec && f.acodec !== "none") list.push(f.acodec);
    return list.length > 0 ? list.join(" / ") : "n/a";
  }

  function renderFormats() {
    els.formatTbody.textContent = "";
    var media = getDisplayedMedia();
    var freshMedia = getFreshMediaForUrl(state.url);
    var selectedVideoId = freshMedia ? getSelectedVideoId(state.selection) : null;
    var selectedAudioId = freshMedia ? getSelectedAudioId(state.selection) : null;
    var formats = media ? media.formats : [];
    var frag = document.createDocumentFragment();

    formats.forEach(function (f) {
      var tr = document.createElement("tr");
      var isSelected = Boolean(freshMedia) && (f.format_id === selectedVideoId || f.format_id === selectedAudioId) && !f.is_drm;
      if (isSelected) tr.classList.add("is-selected");
      if (f.is_drm) {
        tr.classList.add("is-drm");
        tr.setAttribute("aria-disabled", "true");
      } else if (freshMedia) {
        tr.tabIndex = 0;
        tr.setAttribute("aria-selected", isSelected ? "true" : "false");
        tr.addEventListener("click", function () { selectFormatRow(f); });
        tr.addEventListener("keydown", function (ev) {
          if (ev.key === "Enter" || ev.key === " ") {
            ev.preventDefault();
            selectFormatRow(f);
          }
        });
      } else {
        tr.setAttribute("aria-disabled", "true");
      }

      var cells = [
        { cls: "wb-id-cell", text: f.format_id },
        { cls: "", text: f.ext },
        { cls: "", text: formatResolution(f) },
        { cls: "", text: f.fps > 0 ? String(Math.round(f.fps)) : "" },
        { cls: "", text: formatBytes(effectiveSize(f)) },
        { cls: "", text: f.protocol },
        { cls: f.is_drm ? "wb-drm-text" : "wb-codecs-cell", text: formatCodecs(f) }
      ];

      cells.forEach(function (c) {
        var td = document.createElement("td");
        if (c.cls) td.className = c.cls;
        td.textContent = c.text;
        tr.appendChild(td);
      });

      frag.appendChild(tr);
    });

    els.formatTbody.appendChild(frag);
    renderSelectionSummary();
  }

  function renderSelectionSummary() {
    var sel = getSelectionDescriptor();
    var line = t("selectedNone");
    if (sel.extractAudio && sel.audio) {
      line = t("selectedAudioOnly", {
        audio: sel.audio.format_id + " (" + sel.audio.ext + ")",
        ext: sel.outExt
      });
    } else if (sel.video && sel.audio) {
      line = t("selectedPair", {
        video: sel.video.format_id + " (" + formatResolution(sel.video) + " " + sel.video.ext + ")",
        audio: sel.audio.format_id + " (" + sel.audio.ext + ")",
        ext: sel.outExt
      });
    } else if (sel.video) {
      line = t("selectedSingle", {
        video: sel.video.format_id + " (" + formatResolution(sel.video) + " " + sel.video.ext + ")",
        ext: sel.outExt
      });
    }

    var out = t("selectedPrefix") + " " + line;
    if (sel.totalBytes > 0) {
      out += " · " + t("selectedApproxSize", { size: formatBytes(sel.totalBytes) });
    }
    els.selectionSummary.textContent = out;
  }

  /* ---- Local history & snapshots ---- */

  function saveLocalHistory() {
    writeStorage(STORAGE_HISTORY_KEY, JSON.stringify(state.localJobs.slice(0, MAX_LOCAL_HISTORY).map(serializeDemoJob)));
  }

  function saveRecentCommands() {
    writeStorage(STORAGE_RECENT_KEY, JSON.stringify(state.recentCommands.slice(0, MAX_RECENT_CMDS)));
  }

  function recordRecentCommand(cmdText, snapshot) {
    if (!cmdText) return;
    state.recentCommands = state.recentCommands.filter(function (item) {
      return item.cmd !== cmdText;
    });
    state.recentCommands.unshift({
      cmd: cmdText,
      url: snapshot.url,
      preset: snapshot.preset,
      connections: snapshot.connections,
      fragments: snapshot.fragments,
      backend: snapshot.backend,
      template: snapshot.template,
      opts: snapshot.opts,
      ts: Date.now()
    });
    if (state.recentCommands.length > MAX_RECENT_CMDS) {
      state.recentCommands.length = MAX_RECENT_CMDS;
    }
    saveRecentCommands();
    renderRecentCommands();
  }

  function snapshotState() {
    return {
      url: state.url.trim(),
      preset: getPresetName(state.selection),
      connections: state.connections,
      fragments: state.fragments,
      backend: state.backend,
      template: state.template.trim() || DEFAULT_TEMPLATE,
      opts: {
        subs: state.opts.subs,
        metadata: state.opts.metadata,
        chapters: state.opts.chapters,
        thumbnail: state.opts.thumbnail
      }
    };
  }

  function cancelActiveInspect() {
    if (state.inspect.status !== "inspecting") return;
    if (state.inspect.abort) state.inspect.abort.abort();
    if (state.inspect.prevMedia && state.inspect.prevInspectedUrl != null) {
      var curUrl = state.url.trim();
      state.inspect = {
        status: "ready",
        url: curUrl,
        inspectedUrl: state.inspect.prevInspectedUrl,
        media: state.inspect.prevMedia,
        stale: curUrl !== state.inspect.prevInspectedUrl
      };
    } else {
      state.inspect = { status: "idle" };
    }
    renderInspectControls();
  }

  function handleUrlEdited(nextUrl) {
    var trimmed = String(nextUrl || "").trim();
    if (state.inspect.status === "inspecting") {
      cancelActiveInspect();
    } else if (state.inspect.status === "ready") {
      state.inspect.url = trimmed;
      state.inspect.stale = trimmed !== state.inspect.inspectedUrl;
    }
  }

  function applySnapshot(snap) {
    if (!snap) return;
    if (snap.url) {
      state.url = snap.url;
      els.urlInput.value = snap.url;
      syncUrlClearBtn();
      handleUrlEdited(snap.url);
    }
    if (typeof snap.connections === "number") {
      state.connections = Math.min(16, Math.max(1, Math.round(snap.connections)));
      els.connectionsRange.value = String(state.connections);
      els.connectionsVal.textContent = String(state.connections);
    }
    if (typeof snap.fragments === "number") {
      state.fragments = Math.min(16, Math.max(1, Math.round(snap.fragments)));
      els.fragmentsRange.value = String(state.fragments);
      els.fragmentsVal.textContent = String(state.fragments);
    }
    if (snap.backend === "auto" || snap.backend === "blood" || snap.backend === "curl") {
      state.backend = snap.backend;
      syncBackendButtons();
    }
    if (snap.template) {
      state.template = snap.template;
      els.templateInput.value = snap.template;
    }
    if (snap.opts) {
      state.opts.subs = Boolean(snap.opts.subs);
      state.opts.metadata = Boolean(snap.opts.metadata);
      state.opts.chapters = Boolean(snap.opts.chapters);
      state.opts.thumbnail = Boolean(snap.opts.thumbnail);
      els.optSubs.checked = state.opts.subs;
      els.optMetadata.checked = state.opts.metadata;
      els.optChapters.checked = state.opts.chapters;
      els.optThumbnail.checked = state.opts.thumbnail;
    }
    if (snap.preset) {
      applyPreset(snap.preset);
    } else {
      renderFormats();
      renderCliCommand();
      renderTemplatePreview();
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  /* ---- Keyed Copy Feedback FSM (AE-6) ---- */

  function applyCopyButtonState(btnEl, key) {
    if (!btnEl) return;
    var entry = state.copyFeedback.get(key);
    var isCopied = Boolean(entry && entry.status === "copied");
    btnEl.textContent = isCopied ? t("copiedBtn") : t("copyBtn");
    btnEl.classList.toggle("is-copied", isCopied);
  }

  function renderCliCopyButton() {
    applyCopyButtonState(els.copyCliBtn, COPY_KEY_CLI);
  }

  function syncCopyButtonByKey(key) {
    if (key === COPY_KEY_CLI) {
      if (els.copyCliBtn && els.copyCliBtn.isConnected) {
        applyCopyButtonState(els.copyCliBtn, key);
      }
      return;
    }
    var containers = [els.queueList, els.recentList];
    for (var c = 0; c < containers.length; c++) {
      var root = containers[c];
      if (!root) continue;
      var btns = root.querySelectorAll("[data-copy-key]");
      for (var i = 0; i < btns.length; i++) {
        if (btns[i].getAttribute("data-copy-key") === key) {
          applyCopyButtonState(btns[i], key);
        }
      }
    }
  }

  function clearCopyFeedbackKey(key) {
    var prev = state.copyFeedback.get(key);
    if (prev && prev.status === "copied" && prev.timerId != null) {
      window.clearTimeout(prev.timerId);
    }
    state.copyFeedback.delete(key);
  }

  function clearCopyFeedbackByPrefix(prefix) {
    state.copyFeedback.forEach(function (entry, key) {
      if (key.indexOf(prefix) === 0) {
        if (entry.status === "copied" && entry.timerId != null) {
          window.clearTimeout(entry.timerId);
        }
        state.copyFeedback.delete(key);
      }
    });
  }

  function markCopySuccess(key, durationMs) {
    var prev = state.copyFeedback.get(key);
    if (prev && prev.status === "copied" && prev.timerId != null) {
      window.clearTimeout(prev.timerId);
    }
    var timerId = window.setTimeout(function () {
      var cur = state.copyFeedback.get(key);
      if (cur && cur.status === "copied" && cur.timerId === timerId) {
        state.copyFeedback.set(key, { status: "idle" });
        syncCopyButtonByKey(key);
      }
    }, durationMs || COPY_ROW_MS);
    state.copyFeedback.set(key, { status: "copied", timerId: timerId });
    syncCopyButtonByKey(key);
  }

  function fallbackCopy(text) {
    var ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    var ok = false;
    try {
      ok = document.execCommand("copy") === true;
    } catch (_) {
      ok = false;
    }
    document.body.removeChild(ta);
    return ok;
  }

  function copyText(text, key, durationMs) {
    function onSuccess() {
      markCopySuccess(key, durationMs);
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).then(onSuccess).catch(function () {
        if (fallbackCopy(text)) onSuccess();
      });
    }
    if (fallbackCopy(text)) onSuccess();
    return Promise.resolve();
  }

  /* ---- Queue & Recent Commands rendering (AE-3, AE-6) ---- */

  function stopDemoJobTimer(job) {
    if (!job || job.source !== "demo") return;
    if (job.timerId != null) {
      window.clearInterval(job.timerId);
      job.timerId = null;
    }
  }

  function buildQueueItems() {
    var live = state.daemon.status === "connected" ? state.daemon.jobs.slice() : [];
    var combined = live.concat(state.localJobs);
    combined.sort(function (a, b) {
      return (b.started_at || 0) - (a.started_at || 0);
    });
    return combined;
  }

  function jobVisualStatus(job) {
    if (job.source === "daemon" && job.status === "deleting") {
      return job.prevStatus || "running";
    }
    if (job.source === "demo" && job.status === "interrupted") {
      return "failed";
    }
    return job.status;
  }

  function renderLiveTransferCard(items) {
    if (!els.liveCard) return;
    var targetId = state.liveJobId;
    if (!targetId) {
      els.liveCard.hidden = true;
      return;
    }

    var job = null;
    if (targetId === "__latest_daemon__") {
      for (var d = 0; d < items.length; d++) {
        if (items[d].source === "daemon") {
          job = items[d];
          state.liveJobId = job.id;
          break;
        }
      }
      if (!job) {
        if (state.daemon.status !== "connected") state.liveJobId = null;
        els.liveCard.hidden = true;
        return;
      }
    } else {
      for (var i = 0; i < items.length; i++) {
        if (items[i].id === targetId) {
          job = items[i];
          break;
        }
      }
      if (!job) {
        state.liveJobId = null;
        els.liveCard.hidden = true;
        return;
      }
    }

    var visualStatus = jobVisualStatus(job);
    var isDeleting = job.source === "daemon" && job.status === "deleting";
    var isRunning = visualStatus === "running" && !isDeleting;
    var isIndeterminate = isRunning && job.source === "daemon";

    els.liveCard.hidden = false;
    els.liveCard.className = "wb-live-card is-" + visualStatus + (isIndeterminate ? " is-indeterminate" : "");
    els.liveTitle.textContent = job.title;
    els.liveTitle.title = job.title;
    els.liveStatus.className = "wb-job-status is-" + visualStatus;
    els.liveStatus.textContent = visualStatus === "running"
      ? t("statusRunning")
      : (visualStatus === "done" ? t("statusDone") : t("statusFailed"));

    els.liveLanes.setAttribute("aria-label", t("lanesLabel"));
    if (els.liveLanes.children.length !== LANE_COUNT) {
      els.liveLanes.textContent = "";
      for (var c = 0; c < LANE_COUNT; c++) {
        var laneNode = document.createElement("div");
        laneNode.className = "wb-lane";
        var fillNode = document.createElement("div");
        fillNode.className = "wb-lane-fill";
        laneNode.appendChild(fillNode);
        els.liveLanes.appendChild(laneNode);
      }
    }

    var laneValues = job.lanes || [0, 0, 0, 0, 0, 0, 0, 0];
    var sumPct = 0;
    for (var l = 0; l < LANE_COUNT; l++) {
      var pct = visualStatus === "done" ? 100 : (isIndeterminate ? 48 : Math.min(100, Math.max(0, laneValues[l] || 0)));
      sumPct += pct;
      var fillEl = els.liveLanes.children[l].firstChild;
      if (isIndeterminate || visualStatus === "done") {
        fillEl.style.width = "";
      } else {
        fillEl.style.width = pct.toFixed(1) + "%";
      }
    }

    if (isIndeterminate) {
      var elapsedSec = job.started_at > 0 ? Math.max(0, Math.round((Date.now() - job.started_at) / 1000)) : 0;
      els.liveMeta.textContent = t("lanesLabel") + " · " + elapsedSec + "s";
    } else {
      var avgPct = Math.round(sumPct / LANE_COUNT);
      els.liveMeta.textContent = t("lanesLabel") + " · " + avgPct + "%" + (job.speedLabel ? (" · " + job.speedLabel) : "");
    }
  }

  function renderQueue() {
    var items = buildQueueItems();
    renderLiveTransferCard(items);
    els.queueList.textContent = "";

    if (items.length === 0) {
      var empty = document.createElement("p");
      empty.className = "wb-queue-empty";
      empty.textContent = t("queueEmpty");
      els.queueList.appendChild(empty);
      return;
    }

    var frag = document.createDocumentFragment();
    items.forEach(function (job) {
      var row = document.createElement("article");
      var visualStatus = jobVisualStatus(job);
      var isDeleting = job.source === "daemon" && job.status === "deleting";
      var isInterrupted = job.source === "demo" && job.status === "interrupted";
      var isRunning = visualStatus === "running" && !isDeleting;
      var isIndeterminate = isRunning && job.source === "daemon";

      row.className = "wb-job is-" + visualStatus +
        (isIndeterminate ? " is-indeterminate" : "") +
        (isDeleting ? " is-deleting" : "") +
        (isInterrupted ? " is-interrupted" : "");
      row.setAttribute("data-job-status", job.status);
      if (isDeleting) row.setAttribute("aria-busy", "true");

      var main = document.createElement("div");
      main.className = "wb-job-main";

      var top = document.createElement("div");
      top.className = "wb-job-top";

      var title = document.createElement("span");
      title.className = "wb-job-title";
      title.textContent = job.title;
      title.title = job.url || job.title;

      var statusEl = document.createElement("span");
      statusEl.className = "wb-job-status is-" + visualStatus;
      statusEl.textContent = visualStatus === "running"
        ? t("statusRunning")
        : (visualStatus === "done" ? t("statusDone") : t("statusFailed"));

      top.appendChild(title);
      top.appendChild(statusEl);

      var meta = document.createElement("div");
      meta.className = "wb-job-meta";
      var metaParts = [job.source === "daemon" ? t("tagDaemon") : t("tagDemo")];
      if (job.format) metaParts.push(job.format);
      if (job.output_path && job.output_path !== job.title) metaParts.push(job.output_path);
      else if (job.url && job.url !== job.title) metaParts.push(job.url);
      meta.textContent = metaParts.join(" · ");

      main.appendChild(top);
      main.appendChild(meta);

      var actions = document.createElement("div");
      actions.className = "wb-job-actions";

      if (job.cmd) {
        var copyKey = "job:" + job.id;
        var copyBtn = document.createElement("button");
        copyBtn.type = "button";
        copyBtn.className = "bs-btn bs-btn-ghost wb-btn-sm";
        copyBtn.setAttribute("data-copy-key", copyKey);
        applyCopyButtonState(copyBtn, copyKey);
        copyBtn.addEventListener("click", function () {
          copyText(job.cmd, copyKey, COPY_ROW_MS);
        });
        actions.appendChild(copyBtn);
      }

      var rmBtn = document.createElement("button");
      rmBtn.type = "button";
      rmBtn.className = "bs-btn bs-btn-ghost wb-btn-sm";
      rmBtn.textContent = t("removeBtn");
      rmBtn.disabled = isDeleting;
      rmBtn.addEventListener("click", function () {
        removeJob(job);
      });
      actions.appendChild(rmBtn);

      var lanesEl = document.createElement("div");
      lanesEl.className = "wb-lanes";
      lanesEl.setAttribute("aria-label", t("lanesLabel"));
      var laneValues = job.lanes || [0, 0, 0, 0, 0, 0, 0, 0];
      var sumPct = 0;
      for (var i = 0; i < LANE_COUNT; i++) {
        var pct = visualStatus === "done" ? 100 : (isIndeterminate ? 48 : Math.min(100, Math.max(0, laneValues[i] || 0)));
        sumPct += pct;
        var lane = document.createElement("div");
        lane.className = "wb-lane";
        var fill = document.createElement("div");
        fill.className = "wb-lane-fill";
        if (!isIndeterminate && visualStatus !== "done") {
          fill.style.width = pct.toFixed(1) + "%";
        }
        lane.appendChild(fill);
        lanesEl.appendChild(lane);
      }

      row.appendChild(main);
      row.appendChild(actions);
      row.appendChild(lanesEl);

      var progMeta = document.createElement("div");
      progMeta.className = "wb-job-progress-meta";
      var leftInfo = document.createElement("span");
      if (isIndeterminate) {
        var elapsedSec = job.started_at > 0 ? Math.max(0, Math.round((Date.now() - job.started_at) / 1000)) : 0;
        leftInfo.textContent = t("lanesLabel") + " · " + elapsedSec + "s";
      } else {
        var avgPct = Math.round(sumPct / LANE_COUNT);
        leftInfo.textContent = t("lanesLabel") + " · " + avgPct + "%";
      }
      var rightInfo = document.createElement("span");
      if (job.speedLabel) {
        rightInfo.textContent = job.speedLabel;
      } else if (job.finished_at > 0 && job.started_at > 0 && job.finished_at >= job.started_at) {
        rightInfo.textContent = ((job.finished_at - job.started_at) / 1000).toFixed(1) + "s";
      }
      progMeta.appendChild(leftInfo);
      progMeta.appendChild(rightInfo);
      row.appendChild(progMeta);

      if (job.error) {
        var err = document.createElement("div");
        err.className = "wb-job-error";
        err.textContent = job.error;
        row.appendChild(err);
      }

      frag.appendChild(row);
    });

    els.queueList.appendChild(frag);
  }

  function renderRecentCommands() {
    els.recentList.textContent = "";
    if (state.recentCommands.length === 0) {
      var empty = document.createElement("p");
      empty.className = "wb-queue-empty";
      empty.textContent = t("noRecentCommands");
      els.recentList.appendChild(empty);
      return;
    }

    var frag = document.createDocumentFragment();
    state.recentCommands.forEach(function (item) {
      var row = document.createElement("div");
      row.className = "wb-recent-row";

      var code = document.createElement("code");
      code.className = "wb-recent-cmd";
      code.textContent = item.cmd;
      code.title = item.cmd;

      var actions = document.createElement("div");
      actions.className = "wb-recent-actions";

      var loadBtn = document.createElement("button");
      loadBtn.type = "button";
      loadBtn.className = "bs-btn bs-btn-ghost wb-btn-sm";
      loadBtn.textContent = t("loadCmdBtn");
      loadBtn.addEventListener("click", function () {
        applySnapshot(item);
      });

      var copyKey = "recent:" + item.cmd;
      var copyBtn = document.createElement("button");
      copyBtn.type = "button";
      copyBtn.className = "bs-btn bs-btn-ghost wb-btn-sm";
      copyBtn.setAttribute("data-copy-key", copyKey);
      applyCopyButtonState(copyBtn, copyKey);
      copyBtn.addEventListener("click", function () {
        copyText(item.cmd, copyKey, COPY_ROW_MS);
      });

      actions.appendChild(loadBtn);
      actions.appendChild(copyBtn);
      row.appendChild(code);
      row.appendChild(actions);
      frag.appendChild(row);
    });
    els.recentList.appendChild(frag);
  }

  function findDaemonJobById(conn, id) {
    if (!conn || conn.status !== "connected") return null;
    for (var i = 0; i < conn.jobs.length; i++) {
      if (conn.jobs[i].id === id) return conn.jobs[i];
    }
    return null;
  }

  function removeJob(job) {
    if (job.source === "daemon") {
      if (state.daemon.status !== "connected") return;
      var conn = state.daemon;
      var liveJob = findDaemonJobById(conn, job.id);
      if (!liveJob || liveJob.status === "deleting") return;

      liveJob.prevStatus = liveJob.status;
      liveJob.status = "deleting";
      renderQueue();

      fetchWithTimeout(
        conn.url + "/api/jobs/" + encodeURIComponent(liveJob.id),
        { method: "DELETE" },
        6000
      )
        .then(function (res) {
          if (!res.ok) throw new Error("HTTP " + res.status);
          if (state.daemon !== conn || conn.status !== "connected") return;
          conn.jobs = conn.jobs.filter(function (j) { return j.id !== liveJob.id; });
          // Abort any older in-flight poll that started before DELETE completed so it cannot resurrect this job.
          if (conn.pollPhase === "polling") {
            conn.pollSeq += 1;
            if (conn.pollAbort) conn.pollAbort.abort();
            conn.pollAbort = null;
            conn.pollPhase = "idle";
            scheduleNextPoll(conn);
          }
          renderQueue();
        })
        .catch(function (err) {
          if (state.daemon !== conn || conn.status !== "connected") return;
          var cur = findDaemonJobById(conn, liveJob.id);
          if (cur && cur.status === "deleting") {
            cur.status = cur.prevStatus || "failed";
            delete cur.prevStatus;
          }
          renderQueue();
          setFeedback("deleteFailed", { error: err.message }, "warn");
        });
      return;
    }

    for (var i = 0; i < state.localJobs.length; i++) {
      if (state.localJobs[i].id === job.id) {
        stopDemoJobTimer(state.localJobs[i]);
        break;
      }
    }
    clearCopyFeedbackKey("job:" + job.id);
    state.localJobs = state.localJobs.filter(function (j) { return j.id !== job.id; });
    saveLocalHistory();
    renderQueue();
  }

  /* ---- Network & DaemonConnection / DaemonPopover FSM (AE-1) ---- */

  function fetchWithTimeout(url, options, timeoutMs, externalSignal) {
    var ctrl = createAbortController();
    var timedOut = false;
    var onExternalAbort = null;

    if (ctrl && externalSignal) {
      if (externalSignal.aborted) {
        ctrl.abort();
      } else {
        onExternalAbort = function () { ctrl.abort(); };
        externalSignal.addEventListener("abort", onExternalAbort, { once: true });
      }
    }

    var timer = ctrl ? window.setTimeout(function () {
      timedOut = true;
      ctrl.abort();
    }, timeoutMs || 4500) : null;

    var opts = Object.assign({}, options || {});
    if (ctrl) opts.signal = ctrl.signal;

    return fetch(url, opts)
      .catch(function (err) {
        if (timedOut) {
          var timeoutErr = new Error("Request timed out");
          timeoutErr.isTimeout = true;
          throw timeoutErr;
        }
        throw err;
      })
      .finally(function () {
        if (timer != null) window.clearTimeout(timer);
        if (externalSignal && onExternalAbort) {
          externalSignal.removeEventListener("abort", onExternalAbort);
        }
      });
  }

  function isLoopbackPage() {
    var host = (window.location.hostname || "").toLowerCase();
    return host === "127.0.0.1" || host === "localhost" || host === "[::1]";
  }

  function getDaemonCandidates() {
    var candidates = [];
    if (state.daemonOverride) {
      var custom = safeHttpUrl(state.daemonOverride);
      if (custom) candidates.push(custom);
    } else {
      var host = (window.location.hostname || "").toLowerCase();
      if ((window.location.protocol === "http:" || window.location.protocol === "https:") &&
          (host === "127.0.0.1" || host === "localhost" || host === "[::1]")) {
        candidates.push(window.location.origin);
      }
      if (candidates.indexOf(DEFAULT_DAEMON_URL) === -1) {
        candidates.push(DEFAULT_DAEMON_URL);
      }
    }
    return candidates;
  }

  function getCurrentDaemonDisplayUrl() {
    if (state.daemon.status === "connected") return state.daemon.url;
    if (state.daemon.status === "checking") return state.daemon.targetUrl || DEFAULT_DAEMON_URL;
    return state.daemon.lastUrl || DEFAULT_DAEMON_URL;
  }

  function probeHealth(baseUrl, signal) {
    var normalized = baseUrl.replace(/\/+$/, "");
    return fetchWithTimeout(normalized + "/api/health", { cache: "no-store" }, 1800, signal)
      .then(function (res) {
        if (!res.ok) throw new Error("HTTP " + res.status);
        return res.json();
      })
      .then(function (data) {
        if (!data || data.status !== "ok") throw new Error("Invalid health payload");
        return { url: normalized, info: data };
      });
  }

  function renderDaemonPopoverMessage() {
    if (state.popover.open && state.popover.validationKey) {
      els.daemonMsg.textContent = t(state.popover.validationKey);
      els.daemonMsg.className = "daemon-popover-msg is-warn";
      return;
    }
    if (state.daemon.status === "checking") {
      els.daemonMsg.textContent = t("daemonTesting");
      els.daemonMsg.className = "daemon-popover-msg";
      return;
    }
    if (state.daemon.status === "connected") {
      els.daemonMsg.textContent = t("daemonConnectedNote", {
        version: (state.daemon.info && state.daemon.info.version) || window.BDLE_VERSION || "0.1.13", // @bdle:version
        engine: (state.daemon.info && state.daemon.info.engine) || "blood"
      });
      els.daemonMsg.className = "daemon-popover-msg is-ok";
      return;
    }
    if (state.daemon.reason === "public_host") {
      els.daemonMsg.textContent = t("daemonPublicHostNote");
      els.daemonMsg.className = "daemon-popover-msg";
      return;
    }
    if (state.daemon.reason === "idle") {
      els.daemonMsg.textContent = t("daemonIdleNote");
      els.daemonMsg.className = "daemon-popover-msg";
      return;
    }
    if (state.daemon.reason === "test_failed") {
      els.daemonMsg.textContent = t("daemonTestFailed", { url: state.daemon.lastUrl || DEFAULT_DAEMON_URL });
      els.daemonMsg.className = "daemon-popover-msg is-warn";
      return;
    }
    els.daemonMsg.textContent = t("daemonOfflineNote");
    els.daemonMsg.className = "daemon-popover-msg is-warn";
  }

  function renderDaemonUI() {
    var status = state.daemon.status;
    var dotClass = status === "connected"
      ? "is-connected"
      : (status === "checking" ? "is-checking" : "is-demo");
    var labelKey = status === "connected"
      ? "statusConnected"
      : (status === "checking" ? "statusChecking" : "statusDemo");

    els.daemonDot.className = "daemon-dot " + dotClass;
    els.daemonLabel.textContent = t(labelKey);
    els.pollNote.textContent = status === "connected" ? t("pollLive") : t("pollDemo");

    var displayUrl = getCurrentDaemonDisplayUrl();
    els.footerDaemonUrl.textContent = displayUrl;

    // Never overwrite daemon URL input while popover is open (preserves unsaved user typing).
    if (!state.popover.open) {
      els.daemonUrlInput.value = displayUrl;
    }

    var isPublicHost = state.daemon.reason === "public_host" || !isLoopbackPage();
    els.daemonUrlInput.disabled = isPublicHost;
    els.daemonSaveBtn.disabled = isPublicHost;
    els.daemonResetBtn.disabled = isPublicHost;

    renderDaemonPopoverMessage();
    renderDownloadControls();
  }

  function teardownDaemonActivity(conn) {
    if (!conn) return;
    if (conn.status === "checking") {
      if (conn.abort) conn.abort.abort();
      conn.abort = null;
      return;
    }
    if (conn.status === "connected") {
      if (conn.pollTimer != null) {
        window.clearTimeout(conn.pollTimer);
        conn.pollTimer = null;
      }
      if (conn.pollAbort) {
        conn.pollAbort.abort();
        conn.pollAbort = null;
      }
      conn.pollPhase = "idle";
    }
  }

  function reconcileDaemonJobs(existingJobs, rawJobs) {
    var deletingMap = Object.create(null);
    for (var i = 0; i < existingJobs.length; i++) {
      if (existingJobs[i].status === "deleting") {
        deletingMap[existingJobs[i].id] = existingJobs[i];
      }
    }
    var nextJobs = [];
    for (var j = 0; j < rawJobs.length; j++) {
      var normalized = normalizeDaemonJob(rawJobs[j]);
      if (!normalized.id) continue;
      if (deletingMap[normalized.id]) {
        normalized.prevStatus = normalized.status;
        normalized.status = "deleting";
      }
      nextJobs.push(normalized);
    }
    return nextJobs;
  }

  function scheduleNextPoll(conn) {
    if (state.daemon !== conn || conn.status !== "connected") return;
    if (conn.pollTimer != null) {
      window.clearTimeout(conn.pollTimer);
      conn.pollTimer = null;
    }
    conn.pollTimer = window.setTimeout(function () {
      conn.pollTimer = null;
      pollDaemonJobs(false);
    }, POLL_MS);
  }

  function pollDaemonJobs(forceImmediate) {
    var conn = state.daemon;
    if (conn.status !== "connected") return;

    if (conn.pollTimer != null) {
      window.clearTimeout(conn.pollTimer);
      conn.pollTimer = null;
    }

    if (conn.pollPhase === "polling") {
      if (!forceImmediate) return;
      if (conn.pollAbort) conn.pollAbort.abort();
      conn.pollAbort = null;
      conn.pollPhase = "idle";
    }

    var pollSeq = ++conn.pollSeq;
    var pollAbort = createAbortController();
    conn.pollPhase = "polling";
    conn.pollAbort = pollAbort;

    fetchWithTimeout(
      conn.url + "/api/jobs",
      { cache: "no-store" },
      3000,
      pollAbort ? pollAbort.signal : null
    )
      .then(function (res) {
        if (!res.ok) throw new Error("HTTP " + res.status);
        return res.json();
      })
      .then(function (data) {
        if (state.daemon !== conn || conn.status !== "connected" || conn.pollSeq !== pollSeq) return;
        conn.pollPhase = "idle";
        conn.pollAbort = null;
        var rawJobs = Array.isArray(data && data.jobs) ? data.jobs : [];
        conn.jobs = reconcileDaemonJobs(conn.jobs, rawJobs);
        renderQueue();
        scheduleNextPoll(conn);
      })
      .catch(function () {
        if (state.daemon !== conn || conn.status !== "connected" || conn.pollSeq !== pollSeq) return;
        if (pollAbort && pollAbort.signal.aborted) return;
        var lastUrl = conn.url;
        teardownDaemonActivity(conn);
        // Transition to demo clears daemon info and daemon jobs atomically (zero ghost jobs).
        state.daemon = { status: "demo", lastUrl: lastUrl, reason: "poll_error" };
        renderDaemonUI();
        renderQueue();
      });
  }

  function detectDaemon(options) {
    if (!isLoopbackPage()) {
      teardownDaemonActivity(state.daemon);
      state.daemon = {
        status: "demo",
        lastUrl: DEFAULT_DAEMON_URL,
        reason: "public_host"
      };
      renderDaemonUI();
      renderQueue();
      return Promise.resolve(false);
    }
    var fromUserTest = Boolean(options && options.fromUserTest);
    var candidates = getDaemonCandidates();
    var primaryUrl = candidates[0] || DEFAULT_DAEMON_URL;

    teardownDaemonActivity(state.daemon);
    if (state.downloadSubmit.status === "submitting") {
      if (state.downloadSubmit.abort) state.downloadSubmit.abort.abort();
      state.downloadSubmit = { status: "idle" };
    }

    var probeSeq = ++probeSeqCounter;
    var probeAbort = createAbortController();
    state.daemon = {
      status: "checking",
      targetUrl: primaryUrl,
      probeSeq: probeSeq,
      abort: probeAbort
    };
    if (state.popover.open) {
      state.popover.validationKey = null;
    }

    renderDaemonUI();
    renderQueue();

    function tryNext(index) {
      if (state.daemon.status !== "checking" || state.daemon.probeSeq !== probeSeq) {
        return Promise.resolve(false);
      }
      if (probeAbort && probeAbort.signal.aborted) {
        return Promise.resolve(false);
      }
      if (index >= candidates.length) {
        state.daemon = {
          status: "demo",
          lastUrl: primaryUrl,
          reason: fromUserTest ? "test_failed" : "unreachable"
        };
        renderDaemonUI();
        renderQueue();
        return Promise.resolve(false);
      }

      var baseUrl = candidates[index];
      state.daemon.targetUrl = baseUrl;
      return probeHealth(baseUrl, probeAbort ? probeAbort.signal : null)
        .then(function (hit) {
          if (state.daemon.status !== "checking" || state.daemon.probeSeq !== probeSeq) {
            return false;
          }
          state.daemon = {
            status: "connected",
            url: hit.url,
            info: hit.info,
            jobs: [],
            pollPhase: "idle",
            pollSeq: 0,
            pollTimer: null,
            pollAbort: null
          };
          if (state.popover.open && !state.popover.dirty) {
            state.popover.draftUrl = hit.url;
          }
          renderDaemonUI();
          renderQueue();
          pollDaemonJobs(false);
          return true;
        })
        .catch(function () {
          if (probeAbort && probeAbort.signal.aborted) return false;
          return tryNext(index + 1);
        });
    }

    return tryNext(0);
  }

  /* ---- Inspect & Download FSMs (AE-2, AE-3) ---- */

  function inspectUrl(rawUrl, options) {
    var silentDemo = Boolean(options && options.silentDemo);
    var url = String(rawUrl || "").trim();
    if (!isValidMediaUrl(url)) {
      cancelActiveInspect();
      setNotice("noticeInvalidUrl", null, "warn");
      return Promise.resolve();
    }

    var prevMedia = null;
    var prevInspectedUrl = null;
    if (state.inspect.status === "ready") {
      prevMedia = state.inspect.media;
      prevInspectedUrl = state.inspect.inspectedUrl;
    } else if (state.inspect.status === "inspecting") {
      prevMedia = state.inspect.prevMedia;
      prevInspectedUrl = state.inspect.prevInspectedUrl;
      if (state.inspect.abort) state.inspect.abort.abort();
    }

    state.url = url;
    els.urlInput.value = url;
    syncUrlClearBtn();

    var reqId = ++inspectSeqCounter;
    var abort = createAbortController();
    state.inspect = {
      status: "inspecting",
      requestId: reqId,
      url: url,
      abort: abort,
      prevMedia: prevMedia,
      prevInspectedUrl: prevInspectedUrl
    };
    renderInspectControls();
    renderFormats();
    renderCliCommand();
    renderTemplatePreview();

    function commitMedia(mediaObj, noticeKey, noticeVars, noticeTone) {
      var currentUrl = state.url.trim();
      state.inspect = {
        status: "ready",
        url: currentUrl,
        inspectedUrl: url,
        media: mediaObj,
        stale: currentUrl !== url
      };
      renderInspectControls();
      renderMediaSummary();
      var nextPreset = getPresetName(state.selection) === "custom" ? "auto" : getPresetName(state.selection);
      applyPreset(nextPreset);
      if (noticeKey && (!silentDemo || noticeTone === "ok")) {
        setNotice(noticeKey, noticeVars, noticeTone);
      }
    }

    if (state.daemon.status !== "connected") {
      commitMedia(buildSampleMedia(url), "noticeDemoInspect", null, "warn");
      return Promise.resolve();
    }

    var daemonUrlSnapshot = state.daemon.url;
    return fetchWithTimeout(
      daemonUrlSnapshot + "/api/inspect",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: url })
      },
      15000,
      abort ? abort.signal : null
    )
      .then(function (res) {
        if (!res.ok) {
          return res.json().catch(function () { return null; }).then(function (body) {
            throw new Error((body && body.error) ? String(body.error) : ("HTTP " + res.status));
          });
        }
        return res.json();
      })
      .then(function (data) {
        if (state.inspect.status !== "inspecting" || state.inspect.requestId !== reqId) return;
        commitMedia(normalizeMediaInfo(data, "live", url), "noticeLiveInspect", { daemon: daemonUrlSnapshot }, "ok");
      })
      .catch(function (err) {
        if (state.inspect.status !== "inspecting" || state.inspect.requestId !== reqId) return;
        if (abort && abort.signal.aborted) return;
        commitMedia(buildSampleMedia(url), "noticeLiveFallback", { error: err.message }, "warn");
      });
  }

  function startDemoDownload(sel, cmdText, targetUrl) {
    var jobId = nextDemoJobId();
    var totalBytes = sel.totalBytes > 0 ? sel.totalBytes : 52428800;
    var outName = expandTemplatePreview(state.template, sel.freshMedia, sel.outExt);
    var lanes = [0, 0, 0, 0, 0, 0, 0, 0];
    var rates = [14.5, 11.2, 16.0, 9.8, 13.4, 15.1, 10.6, 12.8];
    var job = {
      id: jobId,
      source: "demo",
      title: outName,
      url: targetUrl,
      status: "running",
      timerId: null,
      format: sel.formatSpec,
      output_path: outName,
      error: "",
      started_at: Date.now(),
      finished_at: 0,
      lanes: lanes,
      cmd: cmdText,
      totalBytes: totalBytes,
      speedLabel: ""
    };

    state.localJobs.unshift(job);
    while (state.localJobs.length > MAX_LOCAL_HISTORY) {
      var evicted = state.localJobs.pop();
      stopDemoJobTimer(evicted);
      clearCopyFeedbackKey("job:" + evicted.id);
    }
    saveLocalHistory();
    state.liveJobId = job.id;
    renderQueue();
    setFeedback("downloadDemoStarted", null, "ok");

    var activeConns = Math.max(1, Math.min(LANE_COUNT, state.connections));
    var speedFactor = 0.55 + (activeConns / 16) * 0.9;

    job.timerId = window.setInterval(function () {
      if (job.status !== "running" || state.localJobs.indexOf(job) === -1) {
        stopDemoJobTimer(job);
        return;
      }
      var doneCount = 0;
      var pctSum = 0;
      for (var i = 0; i < LANE_COUNT; i++) {
        var jitter = 0.72 + Math.random() * 0.56;
        job.lanes[i] = Math.min(100, job.lanes[i] + rates[i] * speedFactor * jitter);
        pctSum += job.lanes[i];
        if (job.lanes[i] >= 100) doneCount += 1;
      }

      var elapsedSec = Math.max(0.2, (Date.now() - job.started_at) / 1000);
      var bytesDone = (pctSum / (LANE_COUNT * 100)) * totalBytes;
      var mibPerSec = (bytesDone / (1024 * 1024)) / elapsedSec;
      job.speedLabel = mibPerSec.toFixed(1) + " MiB/s";

      if (doneCount === LANE_COUNT) {
        stopDemoJobTimer(job);
        job.status = "done";
        job.finished_at = Date.now();
        job.speedLabel = formatBytes(totalBytes) + " · " + ((job.finished_at - job.started_at) / 1000).toFixed(1) + "s";
        saveLocalHistory();
      }
      renderQueue();
    }, 180);
  }

  function startDownload() {
    if (state.downloadSubmit.status === "submitting") return;

    var targetUrl = els.urlInput.value.trim();
    if (!isValidMediaUrl(targetUrl)) {
      setNotice("noticeInvalidUrl", null, "warn");
      els.urlInput.focus();
      return;
    }

    state.url = targetUrl;
    if (state.inspect.status === "ready") {
      state.inspect.url = targetUrl;
      state.inspect.stale = targetUrl !== state.inspect.inspectedUrl;
    }

    var sel = getSelectionDescriptor(targetUrl);
    var cmdText = buildCliString(buildCliParts(targetUrl));
    recordRecentCommand(cmdText, snapshotState());

    if (state.daemon.status !== "connected") {
      startDemoDownload(sel, cmdText, targetUrl);
      return;
    }

    var conn = state.daemon;
    var submitSeq = ++downloadSubmitSeqCounter;
    var submitAbort = createAbortController();
    state.downloadSubmit = { status: "submitting", seq: submitSeq, abort: submitAbort };
    renderDownloadControls();

    var payload = {
      url: targetUrl,
      format: sel.formatSpec,
      extract_audio: sel.extractAudio,
      audio_format: sel.audioFormat,
      connections: state.connections,
      concurrent_fragments: state.fragments,
      http_backend: state.backend,
      output_template: state.template.trim() || DEFAULT_TEMPLATE
    };

    fetchWithTimeout(
      conn.url + "/api/download",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      },
      10000,
      submitAbort ? submitAbort.signal : null
    )
      .then(function (res) {
        if (!res.ok) {
          return res.json().catch(function () { return null; }).then(function (body) {
            throw new Error((body && body.error) ? String(body.error) : ("HTTP " + res.status));
          });
        }
        return res.json();
      })
      .then(function (data) {
        if (state.downloadSubmit.status !== "submitting" || state.downloadSubmit.seq !== submitSeq) return;
        state.downloadSubmit = { status: "idle" };
        renderDownloadControls();
        state.liveJobId = (data && data.job_id) ? String(data.job_id) : "__latest_daemon__";
        setFeedback("downloadQueued", { id: data.job_id || "ok" }, "ok");
        pollDaemonJobs(true);
      })
      .catch(function (err) {
        if (state.downloadSubmit.status !== "submitting" || state.downloadSubmit.seq !== submitSeq) return;
        state.downloadSubmit = { status: "idle" };
        renderDownloadControls();
        if (submitAbort && submitAbort.signal.aborted) return;
        setFeedback("downloadFailed", { error: err.message }, "warn");
      });
  }

  /* ---- UI Helpers, Popover, Install Prompt & i18n ---- */

  function syncUrlClearBtn() {
    els.urlClearBtn.hidden = !els.urlInput.value.length;
  }

  function openDaemonPopover() {
    var currentUrl = getCurrentDaemonDisplayUrl();
    state.popover = { open: true, draftUrl: currentUrl, dirty: false, validationKey: null };
    els.daemonPopover.hidden = false;
    els.daemonBtn.setAttribute("aria-expanded", "true");
    els.daemonUrlInput.value = state.popover.draftUrl;
    renderDaemonPopoverMessage();
    els.daemonUrlInput.focus();
  }

  function closeDaemonPopover(restoreFocus) {
    if (!state.popover.open) return;
    state.popover = { open: false };
    els.daemonPopover.hidden = true;
    els.daemonBtn.setAttribute("aria-expanded", "false");
    els.daemonUrlInput.value = getCurrentDaemonDisplayUrl();
    if (restoreFocus) {
      els.daemonBtn.focus();
    }
  }

  function togglePopover(forceOpen) {
    var wantOpen = typeof forceOpen === "boolean" ? forceOpen : !state.popover.open;
    if (wantOpen) openDaemonPopover();
    else closeDaemonPopover(false);
  }

  function renderInstallButton() {
    var status = state.installPrompt.status;
    if (status === "ready") {
      els.installBtn.hidden = false;
      els.installBtn.disabled = false;
    } else if (status === "prompting") {
      els.installBtn.hidden = false;
      els.installBtn.disabled = true;
    } else {
      els.installBtn.hidden = true;
      els.installBtn.disabled = status === "installed";
    }
  }

  function syncThemeButtonTitle() {
    var themeBtn = document.querySelector("[data-bs-theme-toggle]");
    if (themeBtn && ui) {
      themeBtn.setAttribute("title", ui.getTheme() === "dark" ? t("themeLightTitle") : t("themeDarkTitle"));
    }
  }

  function applyTranslations() {
    if (ui) ui.translateDom(dict);
    document.title = t("pageTitle");
    syncThemeButtonTitle();
    renderDaemonUI();
    renderInspectControls();
    renderDownloadControls();
    renderCliCopyButton();
    renderInstallButton();
    renderNotice();
    renderFeedback();
    renderMediaSummary();
    renderFormats();
    renderQueue();
    renderRecentCommands();
    renderTemplatePreview();
  }

  function bindEvents() {
    els.daemonBtn.addEventListener("click", function (ev) {
      ev.stopPropagation();
      togglePopover();
    });
    els.daemonCloseBtn.addEventListener("click", function () {
      closeDaemonPopover(true);
    });
    document.addEventListener("click", function (ev) {
      if (state.popover.open && !els.daemonPopover.contains(ev.target) && !els.daemonBtn.contains(ev.target)) {
        closeDaemonPopover(false);
      }
    });
    document.addEventListener("keydown", function (ev) {
      if (ev.key === "Escape" && state.popover.open) {
        closeDaemonPopover(true);
      }
    });

    els.daemonUrlInput.addEventListener("input", function () {
      if (!state.popover.open) return;
      state.popover.draftUrl = els.daemonUrlInput.value;
      state.popover.dirty = true;
      if (state.popover.validationKey) {
        state.popover.validationKey = null;
        renderDaemonPopoverMessage();
      }
    });

    els.daemonSaveBtn.addEventListener("click", function () {
      if (!isLoopbackPage()) return;
      var rawVal = state.popover.open ? state.popover.draftUrl : els.daemonUrlInput.value;
      var normalized = safeHttpUrl(rawVal);
      if (!normalized) {
        if (state.popover.open) {
          state.popover.validationKey = "daemonInvalidUrl";
        }
        renderDaemonPopoverMessage();
        return;
      }
      state.daemonOverride = normalized;
      writeStorage(STORAGE_DAEMON_KEY, normalized);
      if (state.popover.open) {
        state.popover.draftUrl = normalized;
        state.popover.dirty = false;
        state.popover.validationKey = null;
        els.daemonUrlInput.value = normalized;
      }
      detectDaemon({ fromUserTest: true });
    });

    els.daemonResetBtn.addEventListener("click", function () {
      if (!isLoopbackPage()) return;
      state.daemonOverride = "";
      writeStorage(STORAGE_DAEMON_KEY, "");
      var nextCandidates = getDaemonCandidates();
      var autoUrl = nextCandidates[0] || DEFAULT_DAEMON_URL;
      if (state.popover.open) {
        state.popover.draftUrl = autoUrl;
        state.popover.dirty = false;
        state.popover.validationKey = null;
        els.daemonUrlInput.value = autoUrl;
      }
      detectDaemon({ fromUserTest: true });
    });

    els.urlInput.addEventListener("input", function () {
      state.url = els.urlInput.value;
      syncUrlClearBtn();
      handleUrlEdited(state.url);
      renderFormats();
      renderCliCommand();
      renderTemplatePreview();
    });

    els.urlClearBtn.addEventListener("click", function () {
      els.urlInput.value = "";
      state.url = "";
      syncUrlClearBtn();
      handleUrlEdited("");
      renderFormats();
      renderCliCommand();
      renderTemplatePreview();
      els.urlInput.focus();
    });

    els.pasteBtn.addEventListener("click", function () {
      if (!navigator.clipboard || !navigator.clipboard.readText) {
        setNotice("noticeClipboardDenied", null, "warn");
        els.urlInput.focus();
        return;
      }
      navigator.clipboard.readText().then(function (txt) {
        var cleaned = String(txt || "").trim();
        if (cleaned) {
          els.urlInput.value = cleaned;
          state.url = cleaned;
          syncUrlClearBtn();
          handleUrlEdited(cleaned);
          renderFormats();
          renderCliCommand();
          renderTemplatePreview();
          if (isValidMediaUrl(cleaned)) inspectUrl(cleaned);
        }
      }).catch(function () {
        setNotice("noticeClipboardDenied", null, "warn");
        els.urlInput.focus();
      });
    });

    els.sampleUrlBtn.addEventListener("click", function () {
      els.urlInput.value = SAMPLE_URL;
      state.url = SAMPLE_URL;
      syncUrlClearBtn();
      inspectUrl(SAMPLE_URL);
    });

    els.inspectForm.addEventListener("submit", function (ev) {
      ev.preventDefault();
      inspectUrl(els.urlInput.value);
    });

    els.presetBtns.forEach(function (btn) {
      btn.addEventListener("click", function () {
        applyPreset(btn.getAttribute("data-preset"));
      });
    });

    els.connectionsRange.addEventListener("input", function () {
      state.connections = Number(els.connectionsRange.value) || 8;
      els.connectionsVal.textContent = String(state.connections);
      renderCliCommand();
    });

    els.fragmentsRange.addEventListener("input", function () {
      state.fragments = Number(els.fragmentsRange.value) || 8;
      els.fragmentsVal.textContent = String(state.fragments);
      renderCliCommand();
    });

    els.backendBtns.forEach(function (btn) {
      btn.addEventListener("click", function () {
        state.backend = btn.getAttribute("data-backend") || "auto";
        syncBackendButtons();
        renderCliCommand();
      });
    });

    els.templateInput.addEventListener("input", function () {
      state.template = els.templateInput.value;
      renderTemplatePreview();
      renderCliCommand();
    });

    var optPairs = [
      [els.optSubs, "subs"],
      [els.optMetadata, "metadata"],
      [els.optChapters, "chapters"],
      [els.optThumbnail, "thumbnail"]
    ];
    optPairs.forEach(function (pair) {
      pair[0].addEventListener("change", function () {
        state.opts[pair[1]] = Boolean(pair[0].checked);
        renderCliCommand();
      });
    });

    els.downloadBtn.addEventListener("click", startDownload);

    if (els.liveCloseBtn) {
      els.liveCloseBtn.addEventListener("click", function () {
        state.liveJobId = null;
        if (els.liveCard) els.liveCard.hidden = true;
      });
    }

    if (els.jumpQueueBtn) {
      els.jumpQueueBtn.addEventListener("click", function () {
        if (!els.queueSection) return;
        var reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        els.queueSection.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
        var firstJob = els.queueList ? els.queueList.querySelector(".wb-job") : null;
        if (firstJob) {
          firstJob.classList.add("is-highlighted");
          window.setTimeout(function () {
            firstJob.classList.remove("is-highlighted");
          }, 1200);
        }
      });
    }

    els.copyCliBtn.addEventListener("click", function () {
      var cmd = buildCliString(buildCliParts());
      copyText(cmd, COPY_KEY_CLI, COPY_CLI_MS);
      recordRecentCommand(cmd, snapshotState());
    });

    els.clearHistoryBtn.addEventListener("click", function () {
      state.localJobs.forEach(stopDemoJobTimer);
      clearCopyFeedbackByPrefix("job:");
      clearCopyFeedbackByPrefix("recent:");
      state.localJobs = [];
      state.recentCommands = [];
      saveLocalHistory();
      saveRecentCommands();
      renderQueue();
      renderRecentCommands();
      setFeedback("confirmClearHint", null, "");
    });

    // AE-9: Explicit InstallPromptState lifecycle.
    window.addEventListener("beforeinstallprompt", function (ev) {
      ev.preventDefault();
      if (state.installPrompt.status === "installed") return;
      state.installPrompt = { status: "ready", event: ev };
      renderInstallButton();
    });

    window.addEventListener("appinstalled", function () {
      state.installPrompt = { status: "installed" };
      renderInstallButton();
    });

    els.installBtn.addEventListener("click", function () {
      if (state.installPrompt.status !== "ready") return;
      var promptEvent = state.installPrompt.event;
      state.installPrompt = { status: "prompting" };
      renderInstallButton();

      var settled = false;
      function finishPrompt(outcome) {
        if (settled) return;
        settled = true;
        if (state.installPrompt.status === "prompting") {
          state.installPrompt = outcome === "accepted"
            ? { status: "installed" }
            : { status: "unavailable" };
          renderInstallButton();
        }
      }

      try {
        var promptResult = promptEvent.prompt();
        var choicePromise = promptEvent.userChoice;
        Promise.resolve(promptResult)
          .then(function () { return choicePromise; })
          .then(function (choice) {
            finishPrompt(choice && choice.outcome ? choice.outcome : "dismissed");
          })
          .catch(function () {
            finishPrompt("dismissed");
          });
      } catch (_) {
        finishPrompt("dismissed");
      } finally {
        if (!settled && (!promptEvent || !promptEvent.userChoice || typeof promptEvent.userChoice.then !== "function")) {
          finishPrompt("dismissed");
        }
      }
    });

    // Respect discriminated BloodstreamUI.onChange(state, detail) so theme toggles never clobber workbench UI.
    if (ui) {
      var lastLang = ui.getLang();
      ui.onChange(function (_uiState, detail, maybeDetail) {
        var info = (detail && typeof detail === "object" && "langChanged" in detail)
          ? detail
          : (maybeDetail && typeof maybeDetail === "object" && "langChanged" in maybeDetail ? maybeDetail : null);
        var langChanged;
        if (info) {
          langChanged = Boolean(info.langChanged);
        } else if (typeof detail === "undefined") {
          langChanged = true;
        } else {
          langChanged = ui.getLang() !== lastLang;
        }
        lastLang = ui.getLang();
        if (langChanged) {
          applyTranslations();
        } else {
          syncThemeButtonTitle();
        }
      });
    }
  }

  /* ---- AE-7: Explicit Service Worker Registration FSM ---- */

  function registerServiceWorker() {
    if (!("serviceWorker" in navigator)) {
      state.sw = { status: "unsupported" };
      return;
    }
    var proto = window.location.protocol;
    var host = window.location.hostname;
    var isSecure = proto === "https:" || host === "127.0.0.1" || host === "localhost" || host === "[::1]";
    if (!isSecure) {
      state.sw = { status: "unsupported" };
      return;
    }

    function doRegister() {
      if (state.sw.status === "registering" || state.sw.status === "registered") return;
      state.sw = { status: "registering" };
      navigator.serviceWorker.register("./sw.js")
        .then(function (reg) {
          state.sw = { status: "registered", registration: reg };
        })
        .catch(function (err) {
          state.sw = { status: "failed", error: err ? String(err.message || err) : "Registration failed" };
        });
    }

    if (document.readyState === "complete") {
      doRegister();
    } else {
      state.sw = { status: "waiting_load" };
      window.addEventListener("load", doRegister, { once: true });
    }
  }

  function init() {
    cacheElements();
    if (ui && els.svgDefs) {
      els.svgDefs.innerHTML = ui.svgInkDefs();
    }

    var params = new URLSearchParams(window.location.search);
    var prefillUrl = params.get("url");
    var hasValidPrefill = Boolean(prefillUrl && isValidMediaUrl(prefillUrl));
    var initialUrl = hasValidPrefill ? prefillUrl.trim() : SAMPLE_URL;

    els.urlInput.value = initialUrl;
    state.url = initialUrl;
    syncUrlClearBtn();
    syncBackendButtons();

    // Load initial sample media immediately so workbench feels live before health probe resolves.
    state.inspect = {
      status: "ready",
      url: initialUrl,
      inspectedUrl: initialUrl,
      media: buildSampleMedia(initialUrl),
      stale: false
    };
    applyPreset("auto");

    // Never probe localhost automatically on load; stay in Demo Mode until user initiates connection on loopback.
    var bootCandidates = getDaemonCandidates();
    state.daemon = isLoopbackPage()
      ? {
          status: "demo",
          lastUrl: bootCandidates[0] || DEFAULT_DAEMON_URL,
          reason: "idle"
        }
      : {
          status: "demo",
          lastUrl: DEFAULT_DAEMON_URL,
          reason: "public_host"
        };

    applyTranslations();
    bindEvents();
    registerServiceWorker();

    if (hasValidPrefill) {
      inspectUrl(initialUrl);
    } else if (!state.notice) {
      setNotice("noticeDemoInspect", null, "warn");
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
