/* Lightweight media and manifest detector injected into web tabs. */
(function () {
  "use strict";

  if (window.__bloodstreamDetectorInstalled) {
    if (typeof window.__bloodstreamRescan === "function") {
      window.__bloodstreamRescan();
    }
    return;
  }
  window.__bloodstreamDetectorInstalled = true;

  var MAX_ITEMS = 40;
  var MAX_SCRIPT_CHARS = 65536;
  var MANIFEST_RE = /https?:\/\/[^\s"'<>\\()]+?\.(?:m3u8|mpd)(?:\?[^\s"'<>\\()]*)?/gi;
  var MEDIA_EXT_RE = /\.(m3u8|mpd|mp4|webm|mkv|mov|m4v|mp3|m4a|opus|ogg|flac|wav)$/i;
  var AUDIO_EXT_RE = /\.(mp3|m4a|opus|ogg|flac|wav)$/i;

  function toAbsoluteHttpUrl(raw) {
    if (!raw || typeof raw !== "string") return "";
    var trimmed = raw.trim();
    if (!trimmed) return "";
    try {
      var resolved = new URL(trimmed, document.baseURI || window.location.href);
      if (resolved.protocol !== "http:" && resolved.protocol !== "https:") {
        return "";
      }
      resolved.hash = "";
      return resolved.href;
    } catch (_) {
      return "";
    }
  }

  function classifyUrl(url, fallbackKind, mimeType) {
    var pathname = "";
    try {
      pathname = new URL(url).pathname.toLowerCase();
    } catch (_) {
      pathname = url.toLowerCase();
    }
    var mime = (mimeType || "").toLowerCase();

    if (pathname.endsWith(".m3u8") || mime.indexOf("mpegurl") !== -1) {
      return "hls";
    }
    if (pathname.endsWith(".mpd") || mime.indexOf("dash+xml") !== -1) {
      return "dash";
    }
    if (fallbackKind === "audio" || AUDIO_EXT_RE.test(pathname) || mime.indexOf("audio/") === 0) {
      return "audio";
    }
    if (fallbackKind === "video" || mime.indexOf("video/") === 0) {
      return "video";
    }
    return "stream";
  }

  function labelForUrl(url, kind) {
    try {
      var parsed = new URL(url);
      var segments = parsed.pathname.split("/").filter(Boolean);
      var leaf = segments.length ? decodeURIComponent(segments[segments.length - 1]) : parsed.hostname;
      if (leaf.length > 54) {
        leaf = leaf.slice(0, 32) + "..." + leaf.slice(-18);
      }
      return leaf || (parsed.hostname + " (" + kind + ")");
    } catch (_) {
      return url.slice(0, 54);
    }
  }

  function collectMedia() {
    var items = [];
    var seen = Object.create(null);

    function add(rawUrl, fallbackKind, mimeType, labelHint) {
      if (items.length >= MAX_ITEMS) return;
      var abs = toAbsoluteHttpUrl(rawUrl);
      if (!abs || seen[abs]) return;
      seen[abs] = true;
      var kind = classifyUrl(abs, fallbackKind, mimeType);
      items.push({
        url: abs,
        kind: kind,
        label: labelHint ? String(labelHint).slice(0, 64) : labelForUrl(abs, kind)
      });
    }

    try {
      var videos = document.querySelectorAll("video");
      for (var i = 0; i < videos.length; i++) {
        var v = videos[i];
        var vLabel = v.getAttribute("title") || v.getAttribute("aria-label") || "";
        add(v.currentSrc, "video", "", vLabel);
        add(v.getAttribute("src"), "video", "", vLabel);
        var vSources = v.querySelectorAll("source");
        for (var j = 0; j < vSources.length; j++) {
          add(
            vSources[j].getAttribute("src"),
            "video",
            vSources[j].getAttribute("type") || "",
            ""
          );
        }
      }
    } catch (_) {}

    try {
      var audios = document.querySelectorAll("audio");
      for (var a = 0; a < audios.length; a++) {
        var au = audios[a];
        var aLabel = au.getAttribute("title") || au.getAttribute("aria-label") || "";
        add(au.currentSrc, "audio", "", aLabel);
        add(au.getAttribute("src"), "audio", "", aLabel);
        var aSources = au.querySelectorAll("source");
        for (var s = 0; s < aSources.length; s++) {
          add(
            aSources[s].getAttribute("src"),
            "audio",
            aSources[s].getAttribute("type") || "",
            ""
          );
        }
      }
    } catch (_) {}

    try {
      var standaloneSources = document.querySelectorAll("source[src]");
      for (var k = 0; k < standaloneSources.length; k++) {
        add(
          standaloneSources[k].getAttribute("src"),
          "stream",
          standaloneSources[k].getAttribute("type") || "",
          ""
        );
      }
    } catch (_) {}

    try {
      var metas = document.querySelectorAll(
        'meta[property="og:video"], meta[property="og:video:url"], meta[property="og:video:secure_url"], meta[property="og:audio"], meta[property="og:audio:url"]'
      );
      for (var m = 0; m < metas.length; m++) {
        var prop = (metas[m].getAttribute("property") || "").toLowerCase();
        var fallback = prop.indexOf("audio") !== -1 ? "audio" : "video";
        add(metas[m].getAttribute("content"), fallback, "", "");
      }
    } catch (_) {}

    try {
      var anchors = document.querySelectorAll("a[href]");
      for (var n = 0; n < anchors.length && items.length < MAX_ITEMS; n++) {
        var href = anchors[n].getAttribute("href");
        var absHref = toAbsoluteHttpUrl(href);
        if (!absHref) continue;
        var pathOnly = "";
        try {
          pathOnly = new URL(absHref).pathname;
        } catch (_) {
          continue;
        }
        if (MEDIA_EXT_RE.test(pathOnly)) {
          add(absHref, "stream", "", (anchors[n].textContent || "").trim());
        }
      }
    } catch (_) {}

    try {
      var scripts = document.querySelectorAll("script:not([src])");
      for (var sc = 0; sc < scripts.length && items.length < MAX_ITEMS; sc++) {
        var text = scripts[sc].textContent;
        if (!text || text.length > MAX_SCRIPT_CHARS) continue;
        if (text.indexOf(".m3u8") === -1 && text.indexOf(".mpd") === -1) continue;
        var normalized = text.replace(/\\\//g, "/");
        MANIFEST_RE.lastIndex = 0;
        var match;
        while ((match = MANIFEST_RE.exec(normalized)) !== null && items.length < MAX_ITEMS) {
          add(match[0], "stream", "", "");
        }
      }
    } catch (_) {}

    return {
      pageUrl: window.location.href,
      pageTitle: document.title || "",
      items: items
    };
  }

  var INITIAL_RESCAN_MS = 1500;
  var MUTATION_RESCAN_MS = 350;
  var ROUTE_RESCAN_MS = 250;
  var MEDIA_TAG_RE = /^(VIDEO|AUDIO|SOURCE|A|META|SCRIPT)$/i;
  var MEDIA_SELECTOR = "video,audio,source,a[href],meta[property^='og:'],script:not([src])";

  // Explicit rescan timer FSM: { phase: "idle" | "scheduled", timerId, forcePending, lastUrl, lastCount }
  var detectorState = {
    phase: "idle",
    timerId: null,
    forcePending: false,
    lastUrl: "",
    lastCount: null
  };

  function clearRescanTimer() {
    if (detectorState.timerId !== null) {
      clearTimeout(detectorState.timerId);
      detectorState.timerId = null;
    }
    detectorState.phase = "idle";
    detectorState.forcePending = false;
  }

  function sendDetectedCount(count) {
    try {
      var runtime = (typeof browser !== "undefined" && browser && browser.runtime)
        ? browser.runtime
        : chrome.runtime;
      var maybePromise = runtime.sendMessage({
        type: "MEDIA_DETECTED",
        count: count
      });
      if (maybePromise && typeof maybePromise.catch === "function") {
        maybePromise.catch(function () {});
      }
    } catch (_) {}
  }

  function notifyBadge(force) {
    try {
      var result = collectMedia();
      var urlChanged = result.pageUrl !== detectorState.lastUrl;
      var countChanged = result.items.length !== detectorState.lastCount;
      if (!force && !urlChanged && !countChanged) {
        return;
      }
      detectorState.lastUrl = result.pageUrl;
      detectorState.lastCount = result.items.length;
      sendDetectedCount(result.items.length);
    } catch (_) {}
  }

  function scheduleRescan(delayMs, force) {
    var shouldForce = Boolean(force) || detectorState.forcePending;
    clearRescanTimer();
    detectorState.phase = "scheduled";
    detectorState.forcePending = shouldForce;
    detectorState.timerId = setTimeout(function () {
      var runForced = detectorState.forcePending;
      detectorState.timerId = null;
      detectorState.phase = "idle";
      detectorState.forcePending = false;
      notifyBadge(runForced);
    }, Math.max(0, delayMs));
  }

  function nodeHasMediaRelevance(node) {
    if (!node || node.nodeType !== 1) return false;
    if (MEDIA_TAG_RE.test(node.tagName)) return true;
    try {
      return typeof node.querySelector === "function" && Boolean(node.querySelector(MEDIA_SELECTOR));
    } catch (_) {
      return false;
    }
  }

  function hasRelevantMutation(mutations) {
    if (window.location.href !== detectorState.lastUrl) {
      return { relevant: true, routeChanged: true };
    }
    for (var i = 0; i < mutations.length; i++) {
      var rec = mutations[i];
      if (rec.type === "attributes") {
        if (rec.target && rec.target.nodeType === 1 && MEDIA_TAG_RE.test(rec.target.tagName)) {
          return { relevant: true, routeChanged: false };
        }
        continue;
      }
      if (rec.type === "childList") {
        for (var j = 0; j < rec.addedNodes.length; j++) {
          if (nodeHasMediaRelevance(rec.addedNodes[j])) {
            return { relevant: true, routeChanged: false };
          }
        }
        for (var k = 0; k < rec.removedNodes.length; k++) {
          if (nodeHasMediaRelevance(rec.removedNodes[k])) {
            return { relevant: true, routeChanged: false };
          }
        }
      }
    }
    return { relevant: false, routeChanged: false };
  }

  function setupObservers() {
    if (typeof MutationObserver === "function") {
      try {
        var root = document.documentElement || document.body;
        if (root) {
          var observer = new MutationObserver(function (mutations) {
            var check = hasRelevantMutation(mutations);
            if (!check.relevant) return;
            scheduleRescan(
              check.routeChanged ? ROUTE_RESCAN_MS : MUTATION_RESCAN_MS,
              check.routeChanged
            );
          });
          observer.observe(root, {
            childList: true,
            subtree: true,
            attributes: true,
            attributeFilter: ["src", "href", "content"]
          });
        }
      } catch (_) {}
    }

    try {
      window.addEventListener("popstate", function () {
        scheduleRescan(ROUTE_RESCAN_MS, true);
      });
      window.addEventListener("hashchange", function () {
        scheduleRescan(ROUTE_RESCAN_MS, true);
      });
      window.addEventListener("pageshow", function (event) {
        if (event && event.persisted) {
          scheduleRescan(ROUTE_RESCAN_MS, true);
        }
      });
      window.addEventListener("pagehide", function () {
        clearRescanTimer();
      });
    } catch (_) {}
  }

  window.__bloodstreamRescan = function () {
    scheduleRescan(0, true);
  };

  try {
    var api = (typeof browser !== "undefined" && browser && browser.runtime)
      ? browser
      : chrome;
    api.runtime.onMessage.addListener(function (msg, _sender, sendResponse) {
      if (msg && msg.type === "GET_MEDIA") {
        var payload = collectMedia();
        detectorState.lastUrl = payload.pageUrl;
        detectorState.lastCount = payload.items.length;
        sendResponse(payload);
        return false;
      }
      return false;
    });
  } catch (_) {}

  setupObservers();
  notifyBadge(true);
  scheduleRescan(INITIAL_RESCAN_MS, false);
})();
