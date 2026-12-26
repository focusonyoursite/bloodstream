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
  var MAX_BLEED_TARGETS = 3;
  var BLEED_HOST_ATTR = "data-bdle-bleed-host";
  var MANIFEST_RE = /https?:\/\/[^\s"'<>\\()]+?\.(?:m3u8|mpd)(?:\?[^\s"'<>\\()]*)?/gi;
  var MEDIA_EXT_RE = /\.(m3u8|mpd|mp4|webm|mkv|mov|m4v|mp3|m4a|opus|ogg|flac|wav)$/i;
  var AUDIO_EXT_RE = /\.(mp3|m4a|opus|ogg|flac|wav)$/i;

  var bleedCueEnabled = true;
  var bleedTargets = [];
  var bleedHostEl = null;
  var bleedShadowRoot = null;
  var bleedMarkPool = [];
  var bleedRafId = null;
  var bleedListenersBound = false;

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
    var bleedCandidates = { video: [], audio: [], link: [] };
    var seenBleedEls = new Set();

    function addBleedCandidate(bucket, el) {
      if (!el || el.nodeType !== 1 || seenBleedEls.has(el)) return;
      seenBleedEls.add(el);
      bucket.push(el);
    }

    function add(rawUrl, fallbackKind, mimeType, labelHint) {
      if (items.length >= MAX_ITEMS) return false;
      var abs = toAbsoluteHttpUrl(rawUrl);
      if (!abs || seen[abs]) return false;
      seen[abs] = true;
      var kind = classifyUrl(abs, fallbackKind, mimeType);
      items.push({
        url: abs,
        kind: kind,
        label: labelHint ? String(labelHint).slice(0, 64) : labelForUrl(abs, kind)
      });
      return true;
    }

    try {
      var videos = document.querySelectorAll("video");
      for (var i = 0; i < videos.length; i++) {
        var v = videos[i];
        var vLabel = v.getAttribute("title") || v.getAttribute("aria-label") || "";
        var vFound = false;
        if (toAbsoluteHttpUrl(v.currentSrc)) {
          add(v.currentSrc, "video", "", vLabel);
          vFound = true;
        }
        if (toAbsoluteHttpUrl(v.getAttribute("src"))) {
          add(v.getAttribute("src"), "video", "", vLabel);
          vFound = true;
        }
        var vSources = v.querySelectorAll("source");
        for (var j = 0; j < vSources.length; j++) {
          var vSrc = vSources[j].getAttribute("src");
          if (toAbsoluteHttpUrl(vSrc)) {
            add(vSrc, "video", vSources[j].getAttribute("type") || "", "");
            vFound = true;
          }
        }
        if (vFound) addBleedCandidate(bleedCandidates.video, v);
      }
    } catch (_) {}

    try {
      var audios = document.querySelectorAll("audio");
      for (var a = 0; a < audios.length; a++) {
        var au = audios[a];
        var aLabel = au.getAttribute("title") || au.getAttribute("aria-label") || "";
        var aFound = false;
        if (toAbsoluteHttpUrl(au.currentSrc)) {
          add(au.currentSrc, "audio", "", aLabel);
          aFound = true;
        }
        if (toAbsoluteHttpUrl(au.getAttribute("src"))) {
          add(au.getAttribute("src"), "audio", "", aLabel);
          aFound = true;
        }
        var aSources = au.querySelectorAll("source");
        for (var s = 0; s < aSources.length; s++) {
          var aSrc = aSources[s].getAttribute("src");
          if (toAbsoluteHttpUrl(aSrc)) {
            add(aSrc, "audio", aSources[s].getAttribute("type") || "", "");
            aFound = true;
          }
        }
        if (aFound) addBleedCandidate(bleedCandidates.audio, au);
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
          addBleedCandidate(bleedCandidates.link, anchors[n]);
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

    bleedTargets = pickVisibleBleedTargets(bleedCandidates);
    syncBleedOverlay();

    return {
      pageUrl: window.location.href,
      pageTitle: document.title || "",
      items: items
    };
  }

  function isElementVisibleForBleed(el, minW, minH) {
    if (!el || !el.isConnected) return false;
    try {
      var rect = el.getBoundingClientRect();
      if (rect.width < minW || rect.height < minH) return false;
      var style = window.getComputedStyle(el);
      if (!style) return false;
      if (style.display === "none" || style.visibility === "hidden") return false;
      if (parseFloat(style.opacity || "1") <= 0.01) return false;
      return true;
    } catch (_) {
      return false;
    }
  }

  function pickVisibleBleedTargets(buckets) {
    var picked = [];
    var groups = [
      { list: buckets.video, minW: 120, minH: 64 },
      { list: buckets.audio, minW: 80, minH: 20 },
      { list: buckets.link, minW: 24, minH: 14 }
    ];
    for (var g = 0; g < groups.length && picked.length < MAX_BLEED_TARGETS; g++) {
      var list = groups[g].list;
      for (var i = 0; i < list.length && picked.length < MAX_BLEED_TARGETS; i++) {
        if (isElementVisibleForBleed(list[i], groups[g].minW, groups[g].minH)) {
          picked.push(list[i]);
        }
      }
    }
    return picked;
  }

  var BLEED_CSS = [
    ":host{position:fixed;inset:0;pointer-events:none;z-index:2147483646;overflow:hidden;contain:layout style paint;}",
    ".bdle-root{position:fixed;inset:0;pointer-events:none;}",
    ".bdle-mark{position:fixed;top:0;left:0;height:2px;pointer-events:none;will-change:transform;border-radius:1px;background:linear-gradient(90deg,rgba(240,72,98,0.12),#f04862 28%,#ff617a 65%,rgba(240,72,98,0.12));}",
    ".bdle-drip{position:absolute;top:1px;width:3px;border-radius:0 0 999px 999px;background:linear-gradient(180deg,#f04862 0%,#c41834 100%);transform-origin:top center;will-change:transform,opacity;animation:bdle-drip 4.4s cubic-bezier(0.35,0,0.2,1) infinite;}",
    ".bdle-drip.d1{left:18%;width:2.5px;height:14px;animation-duration:3.6s;animation-delay:0s;}",
    ".bdle-drip.d2{left:52%;width:3.5px;height:22px;animation-duration:4.4s;animation-delay:1.1s;}",
    ".bdle-drip.d3{left:81%;width:2.5px;height:17px;animation-duration:5.1s;animation-delay:2.2s;}",
    ".bdle-root.is-paused .bdle-drip{animation-play-state:paused;}",
    "@keyframes bdle-drip{0%{transform:scaleY(0.18);opacity:0.2;}22%{transform:scaleY(0.75);opacity:0.92;}56%{transform:scaleY(1.08);opacity:0.9;}84%{transform:scaleY(1.22);opacity:0;}100%{transform:scaleY(0.18);opacity:0;}}",
    "@media (prefers-reduced-motion:reduce){.bdle-drip{animation:none;transform:scaleY(0.45);opacity:0.8;}}"
  ].join("");

  function scheduleBleedPosition() {
    if (!bleedHostEl || bleedRafId !== null) return;
    bleedRafId = window.requestAnimationFrame(function () {
      bleedRafId = null;
      positionBleedMarks();
    });
  }

  function handleVisibilityChange() {
    if (!bleedShadowRoot) return;
    var root = bleedShadowRoot.firstElementChild;
    if (root) {
      root.classList.toggle("is-paused", Boolean(document.hidden));
    }
  }

  function bindBleedListeners() {
    if (bleedListenersBound) return;
    bleedListenersBound = true;
    try {
      window.addEventListener("scroll", scheduleBleedPosition, { passive: true, capture: true });
      window.addEventListener("resize", scheduleBleedPosition, { passive: true });
      document.addEventListener("visibilitychange", handleVisibilityChange);
    } catch (_) {}
  }

  function unbindBleedListeners() {
    if (!bleedListenersBound) return;
    bleedListenersBound = false;
    if (bleedRafId !== null) {
      window.cancelAnimationFrame(bleedRafId);
      bleedRafId = null;
    }
    try {
      window.removeEventListener("scroll", scheduleBleedPosition, true);
      window.removeEventListener("resize", scheduleBleedPosition);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    } catch (_) {}
  }

  function teardownBleedOverlay() {
    unbindBleedListeners();
    bleedMarkPool = [];
    bleedShadowRoot = null;
    if (bleedHostEl && bleedHostEl.parentNode) {
      bleedHostEl.parentNode.removeChild(bleedHostEl);
    }
    bleedHostEl = null;
  }

  function ensureBleedOverlay() {
    if (bleedHostEl && bleedHostEl.isConnected && bleedShadowRoot) {
      return true;
    }
    var mountParent = document.documentElement || document.body;
    if (!mountParent || typeof mountParent.attachShadow !== "function") {
      return false;
    }
    var host = document.createElement("div");
    host.setAttribute(BLEED_HOST_ATTR, "1");
    host.style.cssText = "position:fixed;inset:0;pointer-events:none;z-index:2147483646;overflow:hidden;contain:layout style paint;";
    var shadow = host.attachShadow({ mode: "closed" });
    var style = document.createElement("style");
    style.textContent = BLEED_CSS;
    var root = document.createElement("div");
    root.className = document.hidden ? "bdle-root is-paused" : "bdle-root";
    shadow.appendChild(style);
    shadow.appendChild(root);

    bleedMarkPool = [];
    for (var i = 0; i < MAX_BLEED_TARGETS; i++) {
      var mark = document.createElement("div");
      mark.className = "bdle-mark";
      mark.style.display = "none";
      for (var d = 1; d <= 3; d++) {
        var drip = document.createElement("span");
        drip.className = "bdle-drip d" + d;
        mark.appendChild(drip);
      }
      root.appendChild(mark);
      bleedMarkPool.push(mark);
    }

    mountParent.appendChild(host);
    bleedHostEl = host;
    bleedShadowRoot = shadow;
    bindBleedListeners();
    return true;
  }

  function positionBleedMarks() {
    if (!bleedHostEl || !bleedMarkPool.length) return;
    var vw = window.innerWidth || document.documentElement.clientWidth || 0;
    var vh = window.innerHeight || document.documentElement.clientHeight || 0;

    for (var i = 0; i < bleedMarkPool.length; i++) {
      var mark = bleedMarkPool[i];
      var el = bleedTargets[i];
      if (!el || !el.isConnected) {
        mark.style.display = "none";
        continue;
      }
      var rect;
      try {
        rect = el.getBoundingClientRect();
      } catch (_) {
        mark.style.display = "none";
        continue;
      }
      var offscreen = rect.width < 12 || rect.height < 12 || rect.bottom < -4 || rect.top > vh + 4 || rect.right < 0 || rect.left > vw;
      if (offscreen) {
        mark.style.display = "none";
        continue;
      }
      var x = Math.round(rect.left);
      var y = Math.round(rect.bottom - 1);
      var w = Math.max(24, Math.round(rect.width));
      mark.style.display = "block";
      mark.style.width = w + "px";
      mark.style.transform = "translate3d(" + x + "px," + y + "px,0)";
    }
  }

  function syncBleedOverlay() {
    if (!bleedCueEnabled || !bleedTargets.length) {
      teardownBleedOverlay();
      return;
    }
    if (!ensureBleedOverlay()) return;
    positionBleedMarks();
  }

  function loadBleedPreference() {
    try {
      var storageApi = (typeof browser !== "undefined" && browser && browser.storage)
        ? browser.storage
        : (typeof chrome !== "undefined" && chrome && chrome.storage ? chrome.storage : null);
      if (!storageApi || !storageApi.local) return;
      if (typeof browser !== "undefined" && browser && browser.storage && browser.storage.local) {
        browser.storage.local.get({ bleedCue: true }).then(function (res) {
          bleedCueEnabled = !(res && res.bleedCue === false);
          syncBleedOverlay();
        }, function () {});
      } else {
        chrome.storage.local.get({ bleedCue: true }, function (res) {
          if (chrome.runtime && chrome.runtime.lastError) return;
          bleedCueEnabled = !(res && res.bleedCue === false);
          syncBleedOverlay();
        });
      }
      if (storageApi.onChanged && typeof storageApi.onChanged.addListener === "function") {
        storageApi.onChanged.addListener(function (changes, areaName) {
          if (areaName !== "local" || !changes || !changes.bleedCue) return;
          bleedCueEnabled = changes.bleedCue.newValue !== false;
          syncBleedOverlay();
        });
      }
    } catch (_) {}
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
    if (node.hasAttribute && node.hasAttribute(BLEED_HOST_ATTR)) return false;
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
      if (msg && msg.type === "SET_BLEED_CUE") {
        bleedCueEnabled = msg.enabled !== false;
        syncBleedOverlay();
        sendResponse({ ok: true, enabled: bleedCueEnabled });
        return false;
      }
      return false;
    });
  } catch (_) {}

  loadBleedPreference();
  setupObservers();
  notifyBadge(true);
  scheduleRescan(INITIAL_RESCAN_MS, false);
})();
