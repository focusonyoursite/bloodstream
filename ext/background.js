/* Bloodstream MV3 background service worker / event script. */
"use strict";

var DEFAULT_SETTINGS = {
  daemonUrl: "http://127.0.0.1:7474",
  preset: "best",
  connections: 8,
  fragments: 8,
  httpBackend: "auto",
  outputTemplate: "%(title)s [%(id)s].%(ext)s",
  lang: "en",
  theme: "dark"
};

var BADGE_ACCENT = "#dc1f3a";
var BADGE_OK = "#6cc08b";
var BADGE_FG = "#f4f2ed";
var BADGE_DARK_FG = "#090909";

function hasBrowserPromiseApi() {
  return typeof browser !== "undefined" && Boolean(browser) && Boolean(browser.runtime);
}

function getApi() {
  if (hasBrowserPromiseApi()) {
    return browser;
  }
  return chrome;
}

function clampInt(val, min, max, fallback) {
  var n = parseInt(val, 10);
  if (isNaN(n)) return fallback;
  if (n < min) return min;
  if (n > max) return max;
  return n;
}

function normalizeDaemonUrl(raw) {
  if (typeof raw !== "string") return DEFAULT_SETTINGS.daemonUrl;
  var trimmed = raw.trim();
  if (!trimmed) return DEFAULT_SETTINGS.daemonUrl;
  try {
    var parsed = new URL(trimmed);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return DEFAULT_SETTINGS.daemonUrl;
    }
    return trimmed.replace(/\/+$/, "");
  } catch (_) {
    return DEFAULT_SETTINGS.daemonUrl;
  }
}

function isHttpUrl(raw) {
  if (typeof raw !== "string") return false;
  try {
    var parsed = new URL(raw.trim());
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch (_) {
    return false;
  }
}

function readSettings() {
  return new Promise(function (resolve) {
    function finalize(res) {
      var cfg = Object.assign({}, DEFAULT_SETTINGS, res || {});
      cfg.daemonUrl = normalizeDaemonUrl(cfg.daemonUrl);
      cfg.connections = clampInt(cfg.connections, 1, 16, DEFAULT_SETTINGS.connections);
      cfg.fragments = clampInt(cfg.fragments, 1, 16, DEFAULT_SETTINGS.fragments);
      resolve(cfg);
    }
    try {
      if (hasBrowserPromiseApi() && browser.storage && browser.storage.local) {
        browser.storage.local.get(DEFAULT_SETTINGS).then(finalize, function () {
          finalize(null);
        });
        return;
      }
      chrome.storage.local.get(DEFAULT_SETTINGS, finalize);
    } catch (_) {
      finalize(null);
    }
  });
}

function presetToPayload(preset) {
  switch (preset) {
    case "1080p":
      return {
        format: "bv*[height<=1080][ext=mp4]+ba/b[height<=1080]/bv*+ba/b",
        extract_audio: false,
        audio_format: "mp3"
      };
    case "mp3":
      return {
        format: "ba/b",
        extract_audio: true,
        audio_format: "mp3"
      };
    case "opus":
      return {
        format: "ba/b",
        extract_audio: true,
        audio_format: "opus"
      };
    case "best":
    default:
      return {
        format: "",
        extract_audio: false,
        audio_format: "mp3"
      };
  }
}

function fetchWithTimeout(url, options, timeoutMs) {
  var controller = new AbortController();
  var timer = setTimeout(function () {
    controller.abort();
  }, timeoutMs);
  var reqOpts = Object.assign({}, options || {}, { signal: controller.signal });
  return fetch(url, reqOpts).finally(function () {
    clearTimeout(timer);
  });
}

async function checkHealth(overrideUrl) {
  var cfg = await readSettings();
  var daemonUrl = overrideUrl ? normalizeDaemonUrl(overrideUrl) : cfg.daemonUrl;
  try {
    var resp = await fetchWithTimeout(
      daemonUrl + "/api/health",
      { method: "GET", cache: "no-store" },
      2500
    );
    if (!resp.ok) {
      return { ok: false, status: resp.status, error: "HTTP " + resp.status, daemonUrl: daemonUrl };
    }
    var data = await resp.json();
    return { ok: true, data: data, daemonUrl: daemonUrl };
  } catch (err) {
    var msg = err && err.name === "AbortError" ? "Timeout" : String(err && err.message ? err.message : err);
    return { ok: false, offline: true, error: msg, daemonUrl: daemonUrl };
  }
}

async function sendDownload(payload) {
  var cfg = await readSettings();
  var daemonUrl = payload && payload.daemonUrl
    ? normalizeDaemonUrl(payload.daemonUrl)
    : cfg.daemonUrl;
  var targetUrl = payload && typeof payload.url === "string" ? payload.url.trim() : "";

  if (!isHttpUrl(targetUrl)) {
    return { ok: false, error: "Invalid http(s) URL" };
  }

  var presetFields = payload && payload.format !== undefined
    ? {
        format: String(payload.format || ""),
        extract_audio: Boolean(payload.extract_audio),
        audio_format: String(payload.audio_format || "mp3")
      }
    : presetToPayload(payload && payload.preset ? payload.preset : cfg.preset);

  var body = {
    url: targetUrl,
    format: presetFields.format,
    extract_audio: presetFields.extract_audio,
    audio_format: presetFields.audio_format,
    connections: clampInt(payload && payload.connections, 1, 16, cfg.connections),
    concurrent_fragments: clampInt(payload && payload.concurrent_fragments, 1, 16, cfg.fragments),
    http_backend: (payload && payload.http_backend) || cfg.httpBackend || "auto",
    output_template: typeof (payload && payload.output_template) === "string"
      ? payload.output_template
      : (cfg.outputTemplate || "")
  };

  try {
    var resp = await fetchWithTimeout(
      daemonUrl + "/api/download",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body)
      },
      6000
    );
    var data = null;
    try {
      data = await resp.json();
    } catch (_) {}

    if (!resp.ok) {
      var serverErr = data && (data.error || data.message)
        ? String(data.error || data.message)
        : "HTTP " + resp.status;
      return { ok: false, status: resp.status, error: serverErr, daemonUrl: daemonUrl };
    }
    return { ok: true, data: data || {}, daemonUrl: daemonUrl };
  } catch (err) {
    var msg = err && err.name === "AbortError" ? "Timeout" : String(err && err.message ? err.message : err);
    return { ok: false, offline: true, error: msg, daemonUrl: daemonUrl };
  }
}

function setCountBadge(tabId, count) {
  if (typeof tabId !== "number" || tabId < 0) return;
  var action = getApi().action;
  if (!action) return;
  var text = count > 0 ? String(Math.min(count, 99)) : "";
  try {
    action.setBadgeText({ tabId: tabId, text: text });
    if (text) {
      action.setBadgeBackgroundColor({ tabId: tabId, color: BADGE_ACCENT });
      if (typeof action.setBadgeTextColor === "function") {
        action.setBadgeTextColor({ tabId: tabId, color: BADGE_FG });
      }
    }
  } catch (_) {}
}

function flashBadge(tabId, ok) {
  if (typeof tabId !== "number" || tabId < 0) return;
  var action = getApi().action;
  if (!action) return;
  try {
    action.setBadgeText({ tabId: tabId, text: ok ? "OK" : "!" });
    action.setBadgeBackgroundColor({ tabId: tabId, color: ok ? BADGE_OK : BADGE_ACCENT });
    if (typeof action.setBadgeTextColor === "function") {
      action.setBadgeTextColor({ tabId: tabId, color: ok ? BADGE_DARK_FG : BADGE_FG });
    }
    setTimeout(function () {
      try {
        action.setBadgeText({ tabId: tabId, text: "" });
      } catch (_) {}
    }, 2400);
  } catch (_) {}
}

function getMsg(key, fallback) {
  try {
    var val = getApi().i18n.getMessage(key);
    return val || fallback;
  } catch (_) {
    return fallback;
  }
}

function registerContextMenus() {
  var menus = getApi().contextMenus;
  if (!menus) return;
  function createItems() {
    menus.create({
      id: "bloodstream-send-page",
      title: getMsg("contextSendPage", "Send to Bloodstream"),
      contexts: ["page"]
    });
    menus.create({
      id: "bloodstream-send-link",
      title: getMsg("contextSendLink", "Send link to Bloodstream"),
      contexts: ["link"]
    });
    menus.create({
      id: "bloodstream-send-media",
      title: getMsg("contextSendMedia", "Send media to Bloodstream"),
      contexts: ["video", "audio"]
    });
  }
  try {
    if (hasBrowserPromiseApi()) {
      menus.removeAll().then(createItems, createItems);
      return;
    }
    menus.removeAll(createItems);
  } catch (_) {}
}

var api = getApi();

api.runtime.onInstalled.addListener(function () {
  registerContextMenus();
});

api.runtime.onStartup.addListener(function () {
  registerContextMenus();
});

if (api.contextMenus && api.contextMenus.onClicked) {
  api.contextMenus.onClicked.addListener(function (info, tab) {
    var url = info.srcUrl || info.linkUrl || info.pageUrl || (tab && tab.url) || "";
    if (!isHttpUrl(url)) return;
    sendDownload({ url: url }).then(function (result) {
      if (tab && typeof tab.id === "number") {
        flashBadge(tab.id, result.ok);
      }
    });
  });
}

api.runtime.onMessage.addListener(function (msg, sender, sendResponse) {
  if (!msg || !msg.type) return false;

  if (msg.type === "CHECK_HEALTH") {
    checkHealth(msg.daemonUrl).then(sendResponse);
    return true;
  }

  if (msg.type === "SEND_DOWNLOAD") {
    sendDownload(msg.payload).then(sendResponse);
    return true;
  }

  if (msg.type === "MEDIA_DETECTED") {
    if (sender && sender.tab && typeof sender.tab.id === "number") {
      setCountBadge(sender.tab.id, Number(msg.count) || 0);
    }
    sendResponse({ ok: true });
    return false;
  }

  if (msg.type === "SET_BADGE") {
    if (typeof msg.tabId === "number") {
      setCountBadge(msg.tabId, Number(msg.count) || 0);
    }
    sendResponse({ ok: true });
    return false;
  }

  return false;
});
