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

  var ui = window.BloodstreamUI;
  var dict = window.BLOODSTREAM_APP_I18N || { en: {} };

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

  var state = {
    daemonUrl: "",
    daemonOverride: readStorage(STORAGE_DAEMON_KEY, ""),
    daemonConnected: false,
    daemonInfo: null,
    pollTimer: null,
    demoTimers: {},
    deferredPrompt: null,

    url: SAMPLE_URL,
    media: null,
    preset: "auto",
    selectedVideoId: null,
    selectedAudioId: null,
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

    daemonJobs: [],
    localJobs: readJsonStorage(STORAGE_HISTORY_KEY, []),
    recentCommands: readJsonStorage(STORAGE_RECENT_KEY, []),
    inspecting: false,
    downloading: false,
    copyTimer: null,
    lastNoticeKey: "",
    lastNoticeVars: null,
    lastNoticeTone: "",
    lastFeedbackKey: "",
    lastFeedbackVars: null,
    lastFeedbackTone: ""
  };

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

    els.cliOutput = document.getElementById("cli-output");
    els.copyCliBtn = document.getElementById("copy-cli-btn");

    els.pollNote = document.getElementById("poll-note");
    els.clearHistoryBtn = document.getElementById("clear-history-btn");
    els.queueList = document.getElementById("queue-list");
    els.recentList = document.getElementById("recent-list");
    els.footerDaemonUrl = document.getElementById("footer-daemon-url");
  }

  function currentFormatById(id) {
    if (!state.media || !id) return null;
    for (var i = 0; i < state.media.formats.length; i++) {
      if (state.media.formats[i].format_id === id) return state.media.formats[i];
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
    state.preset = preset;
    var formats = state.media ? state.media.formats : [];
    if (preset === "auto") {
      var vAuto = pickBestVideo(formats, 0, null);
      var aAuto = vAuto && vAuto.has_audio ? null : pickBestAudio(formats, null);
      state.selectedVideoId = vAuto ? vAuto.format_id : null;
      state.selectedAudioId = aAuto ? aAuto.format_id : null;
    } else if (preset === "1080p") {
      var v1080 = pickBestVideo(formats, 1080, "mp4") || pickBestVideo(formats, 1080, null);
      var aM4a = v1080 && v1080.has_audio ? null : (pickBestAudio(formats, "m4a") || pickBestAudio(formats, null));
      state.selectedVideoId = v1080 ? v1080.format_id : null;
      state.selectedAudioId = aM4a ? aM4a.format_id : null;
    } else if (preset === "mp3") {
      var aMp3 = pickBestAudio(formats, "m4a") || pickBestAudio(formats, "opus") || pickBestAudio(formats, null);
      state.selectedVideoId = null;
      state.selectedAudioId = aMp3 ? aMp3.format_id : null;
    } else if (preset === "opus") {
      var aOpus = pickBestAudio(formats, "opus") || pickBestAudio(formats, null);
      state.selectedVideoId = null;
      state.selectedAudioId = aOpus ? aOpus.format_id : null;
    }
    syncPresetButtons();
    renderFormats();
    renderCliCommand();
    renderTemplatePreview();
  }

  function getSelectionDescriptor() {
    var v = currentFormatById(state.selectedVideoId);
    var a = currentFormatById(state.selectedAudioId);
    var extractAudio = state.preset === "mp3" || state.preset === "opus" || (!v && !!a);
    var audioFormat = state.preset === "mp3" ? "mp3" : (state.preset === "opus" ? "opus" : "best");
    var formatSpec = "b";

    if (state.preset === "auto") {
      formatSpec = "bv*+ba/b";
    } else if (state.preset === "1080p") {
      formatSpec = "bv*[height<=1080][ext=mp4]+ba[ext=m4a]/bv*[height<=1080]+ba/b";
    } else if (state.preset === "mp3" || state.preset === "opus") {
      formatSpec = a ? a.format_id : "ba/b";
    } else if (v && a) {
      formatSpec = v.format_id + "+" + a.format_id;
    } else if (v) {
      formatSpec = v.format_id;
    } else if (a) {
      formatSpec = a.format_id;
    }

    var outExt = "mp4";
    if (extractAudio) {
      outExt = audioFormat === "best" ? (a ? a.ext : "m4a") : audioFormat;
    } else if (state.preset === "1080p") {
      outExt = "mp4";
    } else if (v && a) {
      outExt = (v.ext === "mp4" && (a.ext === "m4a" || a.ext === "mp4")) ? "mp4" : "mkv";
    } else if (v) {
      outExt = v.ext;
    }

    var mergeFormat = (!extractAudio && v && a) ? outExt : (state.preset === "1080p" ? "mp4" : "");
    var totalBytes = effectiveSize(v) + (a && (!v || a.format_id !== v.format_id) ? effectiveSize(a) : 0);

    return {
      video: v,
      audio: a,
      formatSpec: formatSpec,
      extractAudio: extractAudio,
      audioFormat: audioFormat,
      outExt: outExt,
      mergeFormat: mergeFormat,
      totalBytes: totalBytes
    };
  }

  function buildCliParts(urlOverride) {
    var sel = getSelectionDescriptor();
    var targetUrl = (urlOverride != null ? urlOverride : state.url).trim() || "<url>";
    var parts = [{ kind: "bin", text: "bloodstream" }];

    if (sel.extractAudio) {
      parts.push({ kind: "flag", text: "-x" });
      if (sel.audioFormat && sel.audioFormat !== "best") {
        parts.push({ kind: "flag", text: "--audio-format" });
        parts.push({ kind: "val", text: sel.audioFormat });
      }
      if (state.preset === "custom" && sel.audio) {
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

    parts.push({ kind: "url", text: targetUrl });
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
    els.templatePreview.textContent = expandTemplatePreview(state.template, state.media, sel.outExt);
  }

  function syncPresetButtons() {
    els.presetBtns.forEach(function (btn) {
      var active = btn.getAttribute("data-preset") === state.preset;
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

  function setNotice(key, vars, tone) {
    state.lastNoticeKey = key;
    state.lastNoticeVars = vars || null;
    state.lastNoticeTone = tone || "";
    if (!key) {
      els.inspectNotice.hidden = true;
      els.inspectNotice.textContent = "";
      els.inspectNotice.className = "wb-notice";
      return;
    }
    els.inspectNotice.hidden = false;
    els.inspectNotice.textContent = t(key, vars);
    els.inspectNotice.className = "wb-notice" + (tone ? " is-" + tone : "");
  }

  function setFeedback(key, vars, tone) {
    state.lastFeedbackKey = key || "";
    state.lastFeedbackVars = vars || null;
    state.lastFeedbackTone = tone || "";
    if (!key) {
      els.downloadFeedback.hidden = true;
      els.downloadFeedback.textContent = "";
      els.downloadFeedback.className = "wb-feedback";
      return;
    }
    els.downloadFeedback.hidden = false;
    els.downloadFeedback.textContent = t(key, vars);
    els.downloadFeedback.className = "wb-feedback" + (tone ? " is-" + tone : "");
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
    if (!state.media) {
      els.mediaSummary.hidden = true;
      return;
    }
    els.mediaSummary.hidden = false;
    els.mediaTitle.textContent = state.media.title;

    var parts = [];
    if (state.media.uploader) parts.push(state.media.uploader);
    var dur = formatDuration(state.media.duration, state.media.is_live);
    if (dur) parts.push(dur);
    parts.push(t("mediaFormatsCount", { count: state.media.formats.length }));
    parts.push(state.media.source === "live" ? t("mediaLiveSource") : t("mediaDemoSource"));
    els.mediaSub.textContent = parts.join(" · ");

    els.mediaThumb.textContent = "";
    var thumbCandidate = null;
    if (state.media.thumbnails && state.media.thumbnails.length > 0) {
      for (var i = state.media.thumbnails.length - 1; i >= 0; i--) {
        if (state.media.thumbnails[i] && isSafeThumbnailUrl(state.media.thumbnails[i].url)) {
          thumbCandidate = state.media.thumbnails[i].url;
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
    state.preset = "custom";
    if (fmt.has_video && fmt.has_audio) {
      state.selectedVideoId = fmt.format_id;
      state.selectedAudioId = null;
    } else if (fmt.has_video) {
      state.selectedVideoId = fmt.format_id;
      if (!state.selectedAudioId && state.media) {
        var bestA = pickBestAudio(state.media.formats, fmt.ext === "mp4" ? "m4a" : "opus") || pickBestAudio(state.media.formats, null);
        if (bestA) state.selectedAudioId = bestA.format_id;
      }
    } else if (fmt.has_audio) {
      state.selectedAudioId = fmt.format_id;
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
    var formats = state.media ? state.media.formats : [];
    var frag = document.createDocumentFragment();

    formats.forEach(function (f) {
      var tr = document.createElement("tr");
      var isSelected = (f.format_id === state.selectedVideoId || f.format_id === state.selectedAudioId) && !f.is_drm;
      if (isSelected) tr.classList.add("is-selected");
      if (f.is_drm) {
        tr.classList.add("is-drm");
        tr.setAttribute("aria-disabled", "true");
      } else {
        tr.tabIndex = 0;
        tr.setAttribute("aria-selected", isSelected ? "true" : "false");
        tr.addEventListener("click", function () { selectFormatRow(f); });
        tr.addEventListener("keydown", function (ev) {
          if (ev.key === "Enter" || ev.key === " ") {
            ev.preventDefault();
            selectFormatRow(f);
          }
        });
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

  function saveLocalHistory() {
    writeStorage(STORAGE_HISTORY_KEY, JSON.stringify(state.localJobs.slice(0, MAX_LOCAL_HISTORY)));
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
      preset: state.preset,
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

  function applySnapshot(snap) {
    if (!snap) return;
    if (snap.url) {
      state.url = snap.url;
      els.urlInput.value = snap.url;
      syncUrlClearBtn();
    }
    if (typeof snap.connections === "number") {
      state.connections = Math.min(16, Math.max(1, Math.round(snap.connections)));
      els.connectionsRange.value = String(state.connections);
      els.connectionsVal.textContent = String(state.connections);
    }
    if (typeof snap.fragments === "number") {
      state.fragments = Math.min(16, Math.max(1, Math.round(snap.fragments)));
      els.fragmentsRange.value = String(state.fragments);
      els.fragmentsVal.textContent = String(snap.fragments);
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
      renderCliCommand();
      renderTemplatePreview();
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function copyText(text, btnEl) {
    function markCopied() {
      if (!btnEl) return;
      if (btnEl === els.copyCliBtn) {
        if (state.copyTimer) window.clearTimeout(state.copyTimer);
        btnEl.textContent = t("copiedBtn");
        btnEl.classList.add("is-copied");
        state.copyTimer = window.setTimeout(function () {
          btnEl.textContent = t("copyBtn");
          btnEl.classList.remove("is-copied");
        }, 1800);
      } else {
        var orig = btnEl.textContent;
        btnEl.textContent = t("copiedBtn");
        window.setTimeout(function () {
          btnEl.textContent = orig;
        }, 1400);
      }
    }

    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).then(markCopied).catch(function () {
        fallbackCopy(text, markCopied);
      });
    }
    fallbackCopy(text, markCopied);
    return Promise.resolve();
  }

  function fallbackCopy(text, onSuccess) {
    var ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand("copy");
      if (onSuccess) onSuccess();
    } catch (_) {}
    document.body.removeChild(ta);
  }

  function buildQueueItems() {
    var live = state.daemonJobs.map(function (j) {
      return {
        id: String(j.id),
        source: "daemon",
        title: j.output_path || j.url,
        url: j.url || "",
        status: j.status || "running",
        format: j.format || "",
        output_path: j.output_path || "",
        error: j.error || "",
        started_at: normalizeTimestampMs(j.started_at),
        finished_at: normalizeTimestampMs(j.finished_at),
        lanes: j.status === "done" ? [100, 100, 100, 100, 100, 100, 100, 100] : null,
        cmd: "",
        speedLabel: ""
      };
    });
    var local = state.localJobs.map(function (j) {
      return {
        id: j.id,
        source: "demo",
        title: j.title || j.url,
        url: j.url || "",
        status: j.status || "done",
        format: j.format || "",
        output_path: j.output_path || "",
        error: j.error || "",
        started_at: j.started_at || 0,
        finished_at: j.finished_at || 0,
        lanes: Array.isArray(j.lanes) ? j.lanes : [100, 100, 100, 100, 100, 100, 100, 100],
        cmd: j.cmd || "",
        speedLabel: j.speedLabel || "",
        totalBytes: j.totalBytes || 0
      };
    });
    var combined = live.concat(local);
    combined.sort(function (a, b) {
      return (b.started_at || 0) - (a.started_at || 0);
    });
    return combined;
  }

  function renderQueue() {
    var items = buildQueueItems();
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
      var isRunning = job.status === "running";
      var isIndeterminate = isRunning && job.source === "daemon";
      row.className = "wb-job is-" + job.status + (isIndeterminate ? " is-indeterminate" : "");

      var main = document.createElement("div");
      main.className = "wb-job-main";

      var top = document.createElement("div");
      top.className = "wb-job-top";

      var title = document.createElement("span");
      title.className = "wb-job-title";
      title.textContent = job.title;
      title.title = job.url || job.title;

      var statusEl = document.createElement("span");
      statusEl.className = "wb-job-status is-" + job.status;
      statusEl.textContent = job.status === "running"
        ? t("statusRunning")
        : (job.status === "done" ? t("statusDone") : t("statusFailed"));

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
        var copyBtn = document.createElement("button");
        copyBtn.type = "button";
        copyBtn.className = "bs-btn bs-btn-ghost wb-btn-sm";
        copyBtn.textContent = t("copyBtn");
        copyBtn.addEventListener("click", function () {
          copyText(job.cmd, copyBtn);
        });
        actions.appendChild(copyBtn);
      }

      var rmBtn = document.createElement("button");
      rmBtn.type = "button";
      rmBtn.className = "bs-btn bs-btn-ghost wb-btn-sm";
      rmBtn.textContent = t("removeBtn");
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
        var pct = job.status === "done" ? 100 : (isIndeterminate ? 48 : Math.min(100, Math.max(0, laneValues[i] || 0)));
        sumPct += pct;
        var lane = document.createElement("div");
        lane.className = "wb-lane";
        var fill = document.createElement("div");
        fill.className = "wb-lane-fill";
        if (!isIndeterminate && job.status !== "done") {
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

      var copyBtn = document.createElement("button");
      copyBtn.type = "button";
      copyBtn.className = "bs-btn bs-btn-ghost wb-btn-sm";
      copyBtn.textContent = t("copyBtn");
      copyBtn.addEventListener("click", function () {
        copyText(item.cmd, copyBtn);
      });

      actions.appendChild(loadBtn);
      actions.appendChild(copyBtn);
      row.appendChild(code);
      row.appendChild(actions);
      frag.appendChild(row);
    });
    els.recentList.appendChild(frag);
  }

  function removeJob(job) {
    if (job.source === "daemon" && state.daemonConnected) {
      fetch(apiUrl("/api/jobs/" + encodeURIComponent(job.id)), { method: "DELETE" })
        .then(function (res) {
          if (!res.ok) throw new Error("HTTP " + res.status);
          state.daemonJobs = state.daemonJobs.filter(function (j) { return String(j.id) !== job.id; });
          renderQueue();
        })
        .catch(function (err) {
          setFeedback("deleteFailed", { error: err.message }, "warn");
        });
      return;
    }

    if (state.demoTimers[job.id]) {
      window.clearInterval(state.demoTimers[job.id]);
      delete state.demoTimers[job.id];
    }
    state.localJobs = state.localJobs.filter(function (j) { return j.id !== job.id; });
    saveLocalHistory();
    renderQueue();
  }

  function apiUrl(path) {
    return (state.daemonUrl || DEFAULT_DAEMON_URL).replace(/\/+$/, "") + path;
  }

  function fetchWithTimeout(url, options, timeoutMs) {
    var ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
    var timer = ctrl ? window.setTimeout(function () { ctrl.abort(); }, timeoutMs || 4500) : null;
    var opts = Object.assign({}, options || {});
    if (ctrl) opts.signal = ctrl.signal;
    return fetch(url, opts).finally(function () {
      if (timer) window.clearTimeout(timer);
    });
  }

  function probeHealth(baseUrl) {
    return fetchWithTimeout(baseUrl.replace(/\/+$/, "") + "/api/health", { cache: "no-store" }, 1800)
      .then(function (res) {
        if (!res.ok) throw new Error("HTTP " + res.status);
        return res.json();
      })
      .then(function (data) {
        if (!data || data.status !== "ok") throw new Error("Invalid health payload");
        return { url: baseUrl.replace(/\/+$/, ""), info: data };
      });
  }

  function updateDaemonUI() {
    els.daemonDot.className = "daemon-dot " + (state.daemonConnected ? "is-connected" : "is-demo");
    els.daemonLabel.textContent = state.daemonConnected ? t("statusConnected") : t("statusDemo");
    els.pollNote.textContent = state.daemonConnected ? t("pollLive") : t("pollDemo");
    els.downloadBtn.textContent = state.daemonConnected ? t("downloadBtn") : t("downloadDemoBtn");
    els.footerDaemonUrl.textContent = state.daemonUrl || DEFAULT_DAEMON_URL;
    els.daemonUrlInput.value = state.daemonUrl || DEFAULT_DAEMON_URL;

    if (state.daemonConnected && state.daemonInfo) {
      els.daemonMsg.textContent = t("daemonConnectedNote", {
        version: state.daemonInfo.version || "0.1.0",
        engine: state.daemonInfo.engine || "blood"
      });
      els.daemonMsg.className = "daemon-popover-msg is-ok";
    } else {
      els.daemonMsg.textContent = t("daemonOfflineNote");
      els.daemonMsg.className = "daemon-popover-msg is-warn";
    }
  }

  function stopPolling() {
    if (state.pollTimer) {
      window.clearInterval(state.pollTimer);
      state.pollTimer = null;
    }
  }

  function startPolling() {
    stopPolling();
    if (!state.daemonConnected) return;
    pollJobs();
    state.pollTimer = window.setInterval(pollJobs, POLL_MS);
  }

  function pollJobs() {
    if (!state.daemonConnected) return;
    fetchWithTimeout(apiUrl("/api/jobs"), { cache: "no-store" }, 3000)
      .then(function (res) {
        if (!res.ok) throw new Error("HTTP " + res.status);
        return res.json();
      })
      .then(function (data) {
        state.daemonJobs = Array.isArray(data && data.jobs) ? data.jobs : [];
        renderQueue();
      })
      .catch(function () {
        state.daemonConnected = false;
        stopPolling();
        updateDaemonUI();
        renderQueue();
      });
  }

  function detectDaemon() {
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

    var chain = Promise.reject(new Error("none"));
    candidates.forEach(function (base) {
      chain = chain.catch(function () {
        return probeHealth(base);
      });
    });

    return chain
      .then(function (hit) {
        state.daemonUrl = hit.url;
        state.daemonInfo = hit.info;
        state.daemonConnected = true;
        updateDaemonUI();
        startPolling();
        return true;
      })
      .catch(function () {
        state.daemonUrl = candidates[0] || DEFAULT_DAEMON_URL;
        state.daemonInfo = null;
        state.daemonConnected = false;
        stopPolling();
        updateDaemonUI();
        return false;
      });
  }

  function inspectUrl(rawUrl, options) {
    var silentDemo = options && options.silentDemo;
    var url = String(rawUrl || "").trim();
    if (!isValidMediaUrl(url)) {
      setNotice("noticeInvalidUrl", null, "warn");
      return Promise.resolve();
    }

    state.url = url;
    els.urlInput.value = url;
    syncUrlClearBtn();
    state.inspecting = true;
    els.inspectBtn.disabled = true;
    els.inspectBtn.textContent = t("inspectingBtn");

    function loadDemo(reasonKey, reasonVars, tone) {
      state.media = buildSampleMedia(url);
      renderMediaSummary();
      applyPreset(state.preset === "custom" ? "auto" : state.preset);
      if (!silentDemo) setNotice(reasonKey, reasonVars, tone);
    }

    if (!state.daemonConnected) {
      loadDemo("noticeDemoInspect", null, "warn");
      state.inspecting = false;
      els.inspectBtn.disabled = false;
      els.inspectBtn.textContent = t("inspectBtn");
      return Promise.resolve();
    }

    return fetchWithTimeout(
      apiUrl("/api/inspect"),
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: url })
      },
      15000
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
        state.media = normalizeMediaInfo(data, "live", url);
        renderMediaSummary();
        applyPreset(state.preset === "custom" ? "auto" : state.preset);
        setNotice("noticeLiveInspect", { daemon: state.daemonUrl }, "ok");
      })
      .catch(function (err) {
        loadDemo("noticeLiveFallback", { error: err.message }, "warn");
      })
      .finally(function () {
        state.inspecting = false;
        els.inspectBtn.disabled = false;
        els.inspectBtn.textContent = t("inspectBtn");
      });
  }

  function startDemoDownload(sel, cmdText, targetUrl) {
    var jobId = "demo-" + Date.now().toString(36);
    var totalBytes = sel.totalBytes > 0 ? sel.totalBytes : 52428800;
    var outName = expandTemplatePreview(state.template, state.media, sel.outExt);
    var lanes = [0, 0, 0, 0, 0, 0, 0, 0];
    var rates = [14.5, 11.2, 16.0, 9.8, 13.4, 15.1, 10.6, 12.8];
    var job = {
      id: jobId,
      title: outName,
      url: targetUrl,
      status: "running",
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
    if (state.localJobs.length > MAX_LOCAL_HISTORY) {
      state.localJobs.length = MAX_LOCAL_HISTORY;
    }
    saveLocalHistory();
    renderQueue();
    setFeedback("downloadDemoStarted", null, "ok");

    var activeConns = Math.max(1, Math.min(LANE_COUNT, state.connections));
    var speedFactor = 0.55 + (activeConns / 16) * 0.9;

    state.demoTimers[jobId] = window.setInterval(function () {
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
        window.clearInterval(state.demoTimers[jobId]);
        delete state.demoTimers[jobId];
        job.status = "done";
        job.finished_at = Date.now();
        job.speedLabel = formatBytes(totalBytes) + " · " + ((job.finished_at - job.started_at) / 1000).toFixed(1) + "s";
        saveLocalHistory();
      }
      renderQueue();
    }, 180);
  }

  function startDownload() {
    var targetUrl = els.urlInput.value.trim();
    if (!isValidMediaUrl(targetUrl)) {
      setNotice("noticeInvalidUrl", null, "warn");
      els.urlInput.focus();
      return;
    }

    state.url = targetUrl;
    var sel = getSelectionDescriptor();
    var cmdText = buildCliString(buildCliParts(targetUrl));
    recordRecentCommand(cmdText, snapshotState());

    if (!state.daemonConnected) {
      startDemoDownload(sel, cmdText, targetUrl);
      return;
    }

    state.downloading = true;
    els.downloadBtn.disabled = true;
    els.downloadBtn.textContent = t("downloadingBtn");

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
      apiUrl("/api/download"),
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      },
      10000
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
        setFeedback("downloadQueued", { id: data.job_id || "ok" }, "ok");
        pollJobs();
      })
      .catch(function (err) {
        setFeedback("downloadFailed", { error: err.message }, "warn");
      })
      .finally(function () {
        state.downloading = false;
        els.downloadBtn.disabled = false;
        els.downloadBtn.textContent = state.daemonConnected ? t("downloadBtn") : t("downloadDemoBtn");
      });
  }

  function syncUrlClearBtn() {
    els.urlClearBtn.hidden = !els.urlInput.value.length;
  }

  function togglePopover(forceOpen) {
    var open = typeof forceOpen === "boolean" ? forceOpen : els.daemonPopover.hidden;
    els.daemonPopover.hidden = !open;
    els.daemonBtn.setAttribute("aria-expanded", open ? "true" : "false");
    if (open) {
      els.daemonUrlInput.value = state.daemonUrl || DEFAULT_DAEMON_URL;
      els.daemonUrlInput.focus();
    }
  }

  function applyTranslations() {
    if (ui) ui.translateDom(dict);
    document.title = t("pageTitle");
    var themeBtn = document.querySelector("[data-bs-theme-toggle]");
    if (themeBtn && ui) {
      themeBtn.setAttribute("title", ui.getTheme() === "dark" ? t("themeLightTitle") : t("themeDarkTitle"));
    }
    updateDaemonUI();
    if (state.lastNoticeKey) {
      els.inspectNotice.textContent = t(state.lastNoticeKey, state.lastNoticeVars);
    }
    if (state.lastFeedbackKey) {
      els.downloadFeedback.textContent = t(state.lastFeedbackKey, state.lastFeedbackVars);
    }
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
      togglePopover(false);
    });
    document.addEventListener("click", function (ev) {
      if (!els.daemonPopover.hidden && !els.daemonPopover.contains(ev.target) && !els.daemonBtn.contains(ev.target)) {
        togglePopover(false);
      }
    });
    document.addEventListener("keydown", function (ev) {
      if (ev.key === "Escape" && !els.daemonPopover.hidden) {
        togglePopover(false);
      }
    });

    els.daemonSaveBtn.addEventListener("click", function () {
      var normalized = safeHttpUrl(els.daemonUrlInput.value);
      if (!normalized) {
        els.daemonMsg.textContent = t("daemonInvalidUrl");
        els.daemonMsg.className = "daemon-popover-msg is-warn";
        return;
      }
      els.daemonMsg.textContent = t("daemonTesting");
      els.daemonMsg.className = "daemon-popover-msg";
      state.daemonOverride = normalized;
      writeStorage(STORAGE_DAEMON_KEY, normalized);
      detectDaemon().then(function (ok) {
        if (!ok) {
          els.daemonMsg.textContent = t("daemonTestFailed", { url: normalized });
          els.daemonMsg.className = "daemon-popover-msg is-warn";
        }
      });
    });

    els.daemonResetBtn.addEventListener("click", function () {
      state.daemonOverride = "";
      writeStorage(STORAGE_DAEMON_KEY, "");
      detectDaemon();
    });

    els.urlInput.addEventListener("input", function () {
      state.url = els.urlInput.value;
      syncUrlClearBtn();
      renderCliCommand();
    });

    els.urlClearBtn.addEventListener("click", function () {
      els.urlInput.value = "";
      state.url = "";
      syncUrlClearBtn();
      renderCliCommand();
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
          renderCliCommand();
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

    els.copyCliBtn.addEventListener("click", function () {
      var cmd = buildCliString(buildCliParts());
      copyText(cmd, els.copyCliBtn);
      recordRecentCommand(cmd, snapshotState());
    });

    els.clearHistoryBtn.addEventListener("click", function () {
      Object.keys(state.demoTimers).forEach(function (k) {
        window.clearInterval(state.demoTimers[k]);
      });
      state.demoTimers = {};
      state.localJobs = [];
      state.recentCommands = [];
      saveLocalHistory();
      saveRecentCommands();
      renderQueue();
      renderRecentCommands();
      setFeedback("confirmClearHint", null, "");
    });

    // PWA install prompt
    window.addEventListener("beforeinstallprompt", function (ev) {
      ev.preventDefault();
      state.deferredPrompt = ev;
      els.installBtn.hidden = false;
    });
    window.addEventListener("appinstalled", function () {
      state.deferredPrompt = null;
      els.installBtn.hidden = true;
    });
    els.installBtn.addEventListener("click", function () {
      if (!state.deferredPrompt) return;
      state.deferredPrompt.prompt();
      state.deferredPrompt.userChoice.finally(function () {
        state.deferredPrompt = null;
        els.installBtn.hidden = true;
      });
    });

    if (ui) {
      ui.onChange(function () {
        applyTranslations();
      });
    }
  }

  function registerServiceWorker() {
    if (!("serviceWorker" in navigator)) return;
    var proto = window.location.protocol;
    var host = window.location.hostname;
    var isSecure = proto === "https:" || host === "127.0.0.1" || host === "localhost" || host === "[::1]";
    if (!isSecure) return;
    window.addEventListener("load", function () {
      navigator.serviceWorker.register("./sw.js").catch(function () {});
    });
  }

  function init() {
    cacheElements();
    if (ui && els.svgDefs) {
      els.svgDefs.innerHTML = ui.svgInkDefs();
    }

    var params = new URLSearchParams(window.location.search);
    var prefillUrl = params.get("url");

    els.urlInput.value = prefillUrl && isValidMediaUrl(prefillUrl) ? prefillUrl : SAMPLE_URL;
    state.url = els.urlInput.value;
    syncUrlClearBtn();
    syncBackendButtons();
    syncPresetButtons();

    // Load initial sample media immediately so workbench feels live before health probe resolves.
    state.media = buildSampleMedia(state.url);
    renderMediaSummary();
    applyPreset("auto");
    applyTranslations();
    bindEvents();
    registerServiceWorker();

    detectDaemon().then(function (connected) {
      if (prefillUrl && isValidMediaUrl(prefillUrl)) {
        inspectUrl(prefillUrl);
      } else if (!connected) {
        setNotice("noticeDemoInspect", null, "warn");
      }
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
