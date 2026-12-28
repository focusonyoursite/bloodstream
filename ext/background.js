/* Bloodstream MV3 background service worker / event script. */
"use strict";

var DEFAULT_SETTINGS = {
  daemonUrl: "http://127.0.0.1:7474",
  autoStart: true,
  bleedCue: true,
  preset: "best",
  connections: 8,
  fragments: 8,
  httpBackend: "auto",
  outputTemplate: "%(title)s [%(id)s].%(ext)s",
  lang: "en",
  theme: "dark"
};

var NATIVE_HOST_NAME = "com.bdle.stream.host";
var PORT_SCAN_START = 7474;
var PORT_SCAN_END = 7489;
var ensureDaemonInFlight = new Map();

var BADGE_ACCENT = "#cc1422";
var BADGE_OK = "#6cc08b";
var BADGE_WARN = "#e0a856";
var BADGE_FG = "#f3f5f8";
var BADGE_DARK_FG = "#07080b";
var BADGE_FLASH_MS = 2400;
var BADGE_STORAGE_PREFIX = "badgeState:";
var FLASH_ALARM_PREFIX = "bs-badge-flash:";
var SW_INSTANCE_ID = Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 8);

var badgeTokenSeq = 0;
var memoryBadgeStore = Object.create(null);
var flashTimers = Object.create(null);
var tabTransitionQueues = Object.create(null);
var contextMenuRegistrationPromise = null;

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
      cfg.autoStart = typeof cfg.autoStart === "boolean" ? cfg.autoStart : DEFAULT_SETTINGS.autoStart;
      cfg.bleedCue = typeof cfg.bleedCue === "boolean" ? cfg.bleedCue : DEFAULT_SETTINGS.bleedCue;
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

function isLoopbackUrl(raw) {
  if (typeof raw !== "string") return false;
  try {
    var parsed = new URL(raw.trim());
    var host = (parsed.hostname || "").toLowerCase();
    return host === "127.0.0.1" || host === "localhost";
  } catch (_) {
    return false;
  }
}

function extractPort(raw, fallback) {
  try {
    var parsed = new URL(raw.trim());
    if (parsed.port) {
      var n = parseInt(parsed.port, 10);
      if (n >= 1024 && n <= 65535) return n;
    }
    return parsed.protocol === "https:" ? 443 : 80;
  } catch (_) {
    return fallback;
  }
}

function saveDaemonUrl(nextUrl) {
  var clean = normalizeDaemonUrl(nextUrl);
  return new Promise(function (resolve) {
    try {
      if (hasBrowserPromiseApi() && browser.storage && browser.storage.local) {
        browser.storage.local.set({ daemonUrl: clean }).then(function () {
          resolve(clean);
        }, function () {
          resolve(clean);
        });
        return;
      }
      chrome.storage.local.set({ daemonUrl: clean }, function () {
        void (chrome.runtime && chrome.runtime.lastError);
        resolve(clean);
      });
    } catch (_) {
      resolve(clean);
    }
  });
}

async function probeHealthUrl(daemonUrl, timeoutMs) {
  try {
    var resp = await fetchWithTimeout(
      daemonUrl + "/api/health",
      { method: "GET", cache: "no-store" },
      timeoutMs
    );
    if (!resp.ok) {
      return { ok: false, status: resp.status, error: "HTTP " + resp.status, daemonUrl: daemonUrl };
    }
    var data = await resp.json();
    if (!data || data.status !== "ok" || data.engine !== "blood") {
      return { ok: false, error: "Unexpected service on " + daemonUrl, daemonUrl: daemonUrl };
    }
    return { ok: true, data: data, daemonUrl: daemonUrl };
  } catch (err) {
    var msg = err && err.name === "AbortError" ? "Timeout" : String(err && err.message ? err.message : err);
    return { ok: false, offline: true, error: msg, daemonUrl: daemonUrl };
  }
}

async function discoverRunningDaemon(preferredUrl) {
  var primary = await probeHealthUrl(preferredUrl, 600);
  if (primary.ok) {
    return primary;
  }
  if (!isLoopbackUrl(preferredUrl)) {
    return primary;
  }
  var candidates = [];
  for (var p = PORT_SCAN_START; p <= PORT_SCAN_END; p += 1) {
    var candidateUrl = "http://127.0.0.1:" + p;
    if (candidateUrl !== preferredUrl) {
      candidates.push(candidateUrl);
    }
  }
  var results = await Promise.all(
    candidates.map(function (url) {
      return probeHealthUrl(url, 450);
    })
  );
  for (var i = 0; i < results.length; i += 1) {
    if (results[i] && results[i].ok) {
      return results[i];
    }
  }
  return primary;
}

function isMissingHostError(msg) {
  var lower = String(msg || "").toLowerCase();
  return (
    lower.indexOf("native messaging host not found") !== -1 ||
    lower.indexOf("no such native application") !== -1 ||
    lower.indexOf("host is forbidden") !== -1 ||
    lower.indexOf("access to the specified native messaging host") !== -1
  );
}

function sendNativeHostMessage(message) {
  return new Promise(function (resolve) {
    var runtimeApi = getApi();
    if (!runtimeApi || !runtimeApi.runtime || typeof runtimeApi.runtime.sendNativeMessage !== "function") {
      resolve({ ok: false, nativeHostMissing: true, error: "nativeMessaging API unavailable" });
      return;
    }
    try {
      if (hasBrowserPromiseApi()) {
        runtimeApi.runtime.sendNativeMessage(NATIVE_HOST_NAME, message).then(
          function (res) {
            resolve(res || { ok: false, error: "Empty native host response" });
          },
          function (err) {
            var errMsg = String(err && err.message ? err.message : err);
            resolve({
              ok: false,
              nativeHostMissing: isMissingHostError(errMsg),
              error: errMsg
            });
          }
        );
        return;
      }
      chrome.runtime.sendNativeMessage(NATIVE_HOST_NAME, message, function (res) {
        if (chrome.runtime && chrome.runtime.lastError) {
          var errMsg = String(chrome.runtime.lastError.message || "Native host error");
          resolve({
            ok: false,
            nativeHostMissing: isMissingHostError(errMsg),
            error: errMsg
          });
          return;
        }
        resolve(res || { ok: false, error: "Empty native host response" });
      });
    } catch (err) {
      var excMsg = String(err && err.message ? err.message : err);
      resolve({
        ok: false,
        nativeHostMissing: isMissingHostError(excMsg),
        error: excMsg
      });
    }
  });
}

async function ensureDaemonInternal(overrideUrl, opts, preloadedCfg, prenormalizedTargetUrl) {
  var cfg = preloadedCfg || await readSettings();
  var targetUrl = prenormalizedTargetUrl || (overrideUrl ? normalizeDaemonUrl(overrideUrl) : cfg.daemonUrl);
  var allowAutoStart = !(opts && opts.allowAutoStart === false);

  var found = await discoverRunningDaemon(targetUrl);
  if (found.ok) {
    var portChanged = found.daemonUrl !== cfg.daemonUrl;
    if (portChanged && !overrideUrl) {
      await saveDaemonUrl(found.daemonUrl);
    } else if (found.daemonUrl !== targetUrl && isLoopbackUrl(targetUrl)) {
      await saveDaemonUrl(found.daemonUrl);
    }
    return {
      ok: true,
      data: found.data,
      daemonUrl: found.daemonUrl,
      portChanged: portChanged,
      autoStarted: false
    };
  }

  if (allowAutoStart && cfg.autoStart && isLoopbackUrl(targetUrl)) {
    var preferredPort = extractPort(targetUrl, PORT_SCAN_START);
    var hostRes = await sendNativeHostMessage({
      action: "ensure_daemon",
      preferred_port: preferredPort
    });
    if (hostRes && hostRes.ok && hostRes.url) {
      var activeUrl = normalizeDaemonUrl(hostRes.url);
      await saveDaemonUrl(activeUrl);
      return {
        ok: true,
        data: {
          status: "ok",
          version: hostRes.version ? String(hostRes.version) : "",
          engine: hostRes.engine ? String(hostRes.engine) : "blood",
          port: hostRes.port
        },
        daemonUrl: activeUrl,
        portChanged: activeUrl !== targetUrl,
        autoStarted: Boolean(hostRes.started)
      };
    }
    return {
      ok: false,
      offline: true,
      nativeHostMissing: Boolean(hostRes && hostRes.nativeHostMissing),
      hostCode: hostRes && hostRes.code ? String(hostRes.code) : "",
      error: (hostRes && hostRes.error) ? String(hostRes.error) : (found.error || "Daemon unreachable"),
      daemonUrl: targetUrl
    };
  }

  return {
    ok: false,
    offline: true,
    nativeHostMissing: false,
    error: found.error || "Daemon unreachable",
    daemonUrl: targetUrl
  };
}

function runEnsureDaemon(overrideUrl, allowAutoStart, cfg, normalizedTargetUrl) {
  var key = normalizedTargetUrl + "|" + String(allowAutoStart);
  var existing = ensureDaemonInFlight.get(key);
  if (existing) {
    return existing;
  }
  var pending = ensureDaemonInternal(
    overrideUrl,
    { allowAutoStart: allowAutoStart },
    cfg,
    normalizedTargetUrl
  ).finally(function () {
    if (ensureDaemonInFlight.get(key) === pending) {
      ensureDaemonInFlight.delete(key);
    }
  });
  ensureDaemonInFlight.set(key, pending);
  return pending;
}

function ensureDaemon(overrideUrl, opts) {
  var allowAutoStart = !(opts && opts.allowAutoStart === false);
  if (overrideUrl) {
    return runEnsureDaemon(overrideUrl, allowAutoStart, null, normalizeDaemonUrl(overrideUrl));
  }
  return readSettings().then(function (cfg) {
    return runEnsureDaemon(overrideUrl, allowAutoStart, cfg, cfg.daemonUrl);
  });
}

async function checkHealth(overrideUrl, allowAutoStart) {
  return ensureDaemon(overrideUrl, { allowAutoStart: allowAutoStart !== false });
}

async function postDownloadOnce(daemonUrl, body) {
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

  var firstAttempt = await postDownloadOnce(daemonUrl, body);
  if (!firstAttempt.offline) {
    return firstAttempt;
  }

  var ensured = await ensureDaemon(daemonUrl, { allowAutoStart: true });
  if (!ensured.ok) {
    return {
      ok: false,
      offline: true,
      nativeHostMissing: Boolean(ensured.nativeHostMissing),
      error: ensured.error || firstAttempt.error,
      daemonUrl: daemonUrl
    };
  }

  var retry = await postDownloadOnce(ensured.daemonUrl, body);
  if (retry.ok) {
    retry.autoStarted = Boolean(ensured.autoStarted);
    retry.portChanged = Boolean(ensured.portChanged);
  }
  return retry;
}

function isValidTabId(tabId) {
  return typeof tabId === "number" && isFinite(tabId) && tabId >= 0;
}

function normalizeCount(count) {
  var n = Math.floor(Number(count));
  if (!isFinite(n) || n <= 0) return 0;
  return n;
}

function nextBadgeToken() {
  badgeTokenSeq += 1;
  return SW_INSTANCE_ID + ":" + badgeTokenSeq;
}

function badgeStorageKey(tabId) {
  return BADGE_STORAGE_PREFIX + String(tabId);
}

function parseTabIdFromStorageKey(key) {
  if (typeof key !== "string" || key.indexOf(BADGE_STORAGE_PREFIX) !== 0) return null;
  var id = parseInt(key.slice(BADGE_STORAGE_PREFIX.length), 10);
  return isValidTabId(id) ? id : null;
}

function buildFlashAlarmName(tabId, token) {
  return FLASH_ALARM_PREFIX + String(tabId) + ":" + token;
}

function parseFlashAlarmName(name) {
  if (typeof name !== "string" || name.indexOf(FLASH_ALARM_PREFIX) !== 0) return null;
  var rest = name.slice(FLASH_ALARM_PREFIX.length);
  var sep = rest.indexOf(":");
  if (sep <= 0) return null;
  var tabId = parseInt(rest.slice(0, sep), 10);
  var token = rest.slice(sep + 1);
  if (!isValidTabId(tabId) || !token) return null;
  return { tabId: tabId, token: token };
}

function countState(count) {
  var n = normalizeCount(count);
  if (n > 0) {
    return { mode: "count", count: n };
  }
  return { mode: "empty", count: 0 };
}

function getSavedCount(state) {
  if (!state || typeof state !== "object") return 0;
  if (state.mode === "count") return normalizeCount(state.count);
  if (state.mode === "sending" || state.mode === "flashing") {
    return normalizeCount(state.savedCount);
  }
  return 0;
}

function normalizeBadgeState(raw) {
  if (!raw || typeof raw !== "object") {
    return { mode: "empty", count: 0 };
  }
  if (raw.mode === "count") {
    return countState(raw.count);
  }
  if (raw.mode === "sending") {
    return {
      mode: "sending",
      savedCount: normalizeCount(raw.savedCount),
      token: typeof raw.token === "string" ? raw.token : "",
      swInstanceId: typeof raw.swInstanceId === "string" ? raw.swInstanceId : ""
    };
  }
  if (raw.mode === "flashing") {
    return {
      mode: "flashing",
      outcome: raw.outcome === "ok" ? "ok" : "error",
      savedCount: normalizeCount(raw.savedCount),
      token: typeof raw.token === "string" ? raw.token : "",
      alarmName: typeof raw.alarmName === "string" ? raw.alarmName : "",
      expiresAt: typeof raw.expiresAt === "number" && isFinite(raw.expiresAt) ? raw.expiresAt : 0
    };
  }
  return { mode: "empty", count: 0 };
}

function getSessionStorage() {
  var runtimeApi = getApi();
  if (runtimeApi && runtimeApi.storage && runtimeApi.storage.session) {
    return runtimeApi.storage.session;
  }
  return null;
}

function sessionGet(key) {
  var session = getSessionStorage();
  if (!session || typeof session.get !== "function") {
    return Promise.resolve(memoryBadgeStore[key] || null);
  }
  return new Promise(function (resolve) {
    var settled = false;
    function finish(res) {
      if (settled) return;
      settled = true;
      if (res && Object.prototype.hasOwnProperty.call(res, key)) {
        memoryBadgeStore[key] = res[key];
        resolve(res[key]);
      } else {
        delete memoryBadgeStore[key];
        resolve(null);
      }
    }
    function fallback() {
      if (settled) return;
      settled = true;
      resolve(memoryBadgeStore[key] || null);
    }
    try {
      if (hasBrowserPromiseApi()) {
        session.get(key).then(finish, fallback);
        return;
      }
      var maybePromise = session.get(key, function (res) {
        if (chrome.runtime && chrome.runtime.lastError) {
          fallback();
          return;
        }
        finish(res);
      });
      if (maybePromise && typeof maybePromise.then === "function") {
        maybePromise.then(finish, fallback);
      }
    } catch (_) {
      fallback();
    }
  });
}

function sessionGetAll() {
  var session = getSessionStorage();
  if (!session || typeof session.get !== "function") {
    return Promise.resolve(Object.assign({}, memoryBadgeStore));
  }
  return new Promise(function (resolve) {
    var settled = false;
    function finish(res) {
      if (settled) return;
      settled = true;
      resolve(res && typeof res === "object" ? res : Object.assign({}, memoryBadgeStore));
    }
    function fallback() {
      if (settled) return;
      settled = true;
      resolve(Object.assign({}, memoryBadgeStore));
    }
    try {
      if (hasBrowserPromiseApi()) {
        session.get(null).then(finish, fallback);
        return;
      }
      var maybePromise = session.get(null, function (res) {
        if (chrome.runtime && chrome.runtime.lastError) {
          fallback();
          return;
        }
        finish(res);
      });
      if (maybePromise && typeof maybePromise.then === "function") {
        maybePromise.then(finish, fallback);
      }
    } catch (_) {
      fallback();
    }
  });
}

function sessionSet(key, value) {
  memoryBadgeStore[key] = value;
  var session = getSessionStorage();
  if (!session || typeof session.set !== "function") {
    return Promise.resolve();
  }
  var payload = {};
  payload[key] = value;
  return new Promise(function (resolve) {
    var settled = false;
    function done() {
      if (settled) return;
      settled = true;
      resolve();
    }
    try {
      if (hasBrowserPromiseApi()) {
        session.set(payload).then(done, done);
        return;
      }
      var maybePromise = session.set(payload, function () {
        void (chrome.runtime && chrome.runtime.lastError);
        done();
      });
      if (maybePromise && typeof maybePromise.then === "function") {
        maybePromise.then(done, done);
      }
    } catch (_) {
      done();
    }
  });
}

function sessionRemove(key) {
  delete memoryBadgeStore[key];
  var session = getSessionStorage();
  if (!session || typeof session.remove !== "function") {
    return Promise.resolve();
  }
  return new Promise(function (resolve) {
    var settled = false;
    function done() {
      if (settled) return;
      settled = true;
      resolve();
    }
    try {
      if (hasBrowserPromiseApi()) {
        session.remove(key).then(done, done);
        return;
      }
      var maybePromise = session.remove(key, function () {
        void (chrome.runtime && chrome.runtime.lastError);
        done();
      });
      if (maybePromise && typeof maybePromise.then === "function") {
        maybePromise.then(done, done);
      }
    } catch (_) {
      done();
    }
  });
}

function readTabBadgeState(tabId) {
  return sessionGet(badgeStorageKey(tabId)).then(normalizeBadgeState);
}

function persistTabBadgeState(tabId, state) {
  var key = badgeStorageKey(tabId);
  if (!state || state.mode === "empty") {
    return sessionRemove(key);
  }
  return sessionSet(key, state);
}

function clearFlashTimer(tabId) {
  var key = String(tabId);
  if (flashTimers[key] != null) {
    clearTimeout(flashTimers[key]);
    delete flashTimers[key];
  }
}

function clearAlarm(alarmName) {
  if (!alarmName) return;
  var alarms = getApi().alarms;
  if (!alarms || typeof alarms.clear !== "function") return;
  try {
    var maybePromise = hasBrowserPromiseApi()
      ? alarms.clear(alarmName)
      : alarms.clear(alarmName, function () {
          void (chrome.runtime && chrome.runtime.lastError);
        });
    if (maybePromise && typeof maybePromise.catch === "function") {
      maybePromise.catch(function () {});
    }
  } catch (_) {}
}

function scheduleFlashExpiry(tabId, token, alarmName, delayMs, expiresAt) {
  clearFlashTimer(tabId);
  var safeDelay = Math.max(0, Math.floor(delayMs));
  var alarms = getApi().alarms;
  if (alarms && typeof alarms.create === "function" && alarmName) {
    try {
      alarms.create(alarmName, { when: expiresAt });
    } catch (_) {}
  }
  var key = String(tabId);
  flashTimers[key] = setTimeout(function () {
    delete flashTimers[key];
    transitionTabBadge(tabId, {
      type: "FLASH_EXPIRED",
      token: token,
      alarmName: alarmName
    });
  }, safeDelay);
}

function swallowActionCall(maybePromise) {
  if (maybePromise && typeof maybePromise.catch === "function") {
    maybePromise.catch(function () {});
  }
}

function renderTabBadge(tabId, state) {
  if (!isValidTabId(tabId)) return;
  var action = getApi().action;
  if (!action) return;

  var text = "";
  var bg = BADGE_ACCENT;
  var fg = BADGE_FG;

  if (state.mode === "count") {
    text = String(Math.min(state.count, 99));
    bg = BADGE_ACCENT;
    fg = BADGE_FG;
  } else if (state.mode === "sending") {
    text = "...";
    bg = BADGE_WARN;
    fg = BADGE_DARK_FG;
  } else if (state.mode === "flashing") {
    if (state.outcome === "ok") {
      text = "OK";
      bg = BADGE_OK;
      fg = BADGE_DARK_FG;
    } else {
      text = "!";
      bg = BADGE_ACCENT;
      fg = BADGE_FG;
    }
  }

  try {
    swallowActionCall(action.setBadgeText({ tabId: tabId, text: text }));
    if (text) {
      swallowActionCall(action.setBadgeBackgroundColor({ tabId: tabId, color: bg }));
      if (typeof action.setBadgeTextColor === "function") {
        swallowActionCall(action.setBadgeTextColor({ tabId: tabId, color: fg }));
      }
    }
  } catch (_) {}
}

function enqueueTabOp(tabId, fn) {
  var key = String(tabId);
  var prev = tabTransitionQueues[key] || Promise.resolve();
  var next = prev.then(fn, fn);
  var tail = next.then(function () {
    if (tabTransitionQueues[key] === tail) {
      delete tabTransitionQueues[key];
    }
  }, function () {
    if (tabTransitionQueues[key] === tail) {
      delete tabTransitionQueues[key];
    }
  });
  tabTransitionQueues[key] = tail;
  return next;
}

function transitionTabBadge(tabId, event) {
  if (!isValidTabId(tabId) || !event || !event.type) {
    return Promise.resolve();
  }
  return enqueueTabOp(tabId, function () {
    return readTabBadgeState(tabId).then(function (cur) {
      if (event.type === "COUNT_UPDATED") {
        var count = normalizeCount(event.count);
        if (cur.mode === "sending") {
          var updatedSending = {
            mode: "sending",
            savedCount: count,
            token: cur.token,
            swInstanceId: cur.swInstanceId
          };
          return persistTabBadgeState(tabId, updatedSending);
        }
        if (cur.mode === "flashing") {
          var updatedFlashing = {
            mode: "flashing",
            outcome: cur.outcome,
            savedCount: count,
            token: cur.token,
            alarmName: cur.alarmName,
            expiresAt: cur.expiresAt
          };
          return persistTabBadgeState(tabId, updatedFlashing);
        }
        var nextCount = countState(count);
        renderTabBadge(tabId, nextCount);
        return persistTabBadgeState(tabId, nextCount);
      }

      if (event.type === "SEND_START") {
        clearFlashTimer(tabId);
        if (cur.mode === "flashing" && cur.alarmName) {
          clearAlarm(cur.alarmName);
        }
        var sendingState = {
          mode: "sending",
          savedCount: getSavedCount(cur),
          token: event.token,
          swInstanceId: SW_INSTANCE_ID
        };
        renderTabBadge(tabId, sendingState);
        return persistTabBadgeState(tabId, sendingState);
      }

      if (event.type === "SEND_COMPLETE") {
        if (cur.mode !== "sending" || cur.token !== event.token) {
          return;
        }
        clearFlashTimer(tabId);
        var flashToken = nextBadgeToken();
        var alarmName = buildFlashAlarmName(tabId, flashToken);
        var expiresAt = Date.now() + BADGE_FLASH_MS;
        var flashingState = {
          mode: "flashing",
          outcome: event.ok ? "ok" : "error",
          savedCount: getSavedCount(cur),
          token: flashToken,
          alarmName: alarmName,
          expiresAt: expiresAt
        };
        renderTabBadge(tabId, flashingState);
        return persistTabBadgeState(tabId, flashingState).then(function () {
          scheduleFlashExpiry(tabId, flashToken, alarmName, BADGE_FLASH_MS, expiresAt);
        });
      }

      if (event.type === "FLASH_EXPIRED") {
        if (cur.mode !== "flashing") return;
        if (event.token && cur.token !== event.token) return;
        if (event.alarmName && cur.alarmName !== event.alarmName) return;
        clearFlashTimer(tabId);
        if (cur.alarmName) {
          clearAlarm(cur.alarmName);
        }
        var restored = countState(cur.savedCount);
        renderTabBadge(tabId, restored);
        return persistTabBadgeState(tabId, restored);
      }

      if (event.type === "RECONCILE") {
        if (cur.mode === "flashing") {
          var remaining = cur.expiresAt - Date.now();
          if (!cur.expiresAt || remaining <= 0) {
            clearFlashTimer(tabId);
            if (cur.alarmName) clearAlarm(cur.alarmName);
            var afterFlash = countState(cur.savedCount);
            renderTabBadge(tabId, afterFlash);
            return persistTabBadgeState(tabId, afterFlash);
          }
          renderTabBadge(tabId, cur);
          scheduleFlashExpiry(tabId, cur.token, cur.alarmName, remaining, cur.expiresAt);
          return;
        }
        if (cur.mode === "sending" && cur.swInstanceId !== SW_INSTANCE_ID) {
          clearFlashTimer(tabId);
          var afterCrash = countState(cur.savedCount);
          renderTabBadge(tabId, afterCrash);
          return persistTabBadgeState(tabId, afterCrash);
        }
        return;
      }

      if (event.type === "TAB_RESET") {
        clearFlashTimer(tabId);
        if (cur.mode === "flashing" && cur.alarmName) {
          clearAlarm(cur.alarmName);
        }
        var emptyState = { mode: "empty", count: 0 };
        renderTabBadge(tabId, emptyState);
        return persistTabBadgeState(tabId, emptyState);
      }

      if (event.type === "TAB_REMOVED") {
        clearFlashTimer(tabId);
        if (cur.mode === "flashing" && cur.alarmName) {
          clearAlarm(cur.alarmName);
        }
        return sessionRemove(badgeStorageKey(tabId));
      }
    });
  });
}

function reconcilePersistedBadges() {
  return sessionGetAll().then(function (all) {
    if (!all || typeof all !== "object") return;
    var keys = Object.keys(all);
    var tasks = [];
    for (var i = 0; i < keys.length; i++) {
      var tabId = parseTabIdFromStorageKey(keys[i]);
      if (tabId === null) continue;
      tasks.push(transitionTabBadge(tabId, { type: "RECONCILE" }));
    }
    return Promise.all(tasks);
  });
}

function getMsg(key, fallback) {
  try {
    var val = getApi().i18n.getMessage(key);
    return val || fallback;
  } catch (_) {
    return fallback;
  }
}

function removeAllContextMenus(menus) {
  return new Promise(function (resolve) {
    try {
      if (hasBrowserPromiseApi()) {
        menus.removeAll().then(resolve, resolve);
        return;
      }
      menus.removeAll(function () {
        void (chrome.runtime && chrome.runtime.lastError);
        resolve();
      });
    } catch (_) {
      resolve();
    }
  });
}

function createContextMenuItem(menus, props) {
  return new Promise(function (resolve) {
    try {
      if (hasBrowserPromiseApi()) {
        var res = menus.create(props);
        if (res && typeof res.then === "function") {
          res.then(resolve, resolve);
          return;
        }
        resolve();
        return;
      }
      menus.create(props, function () {
        void (chrome.runtime && chrome.runtime.lastError);
        resolve();
      });
    } catch (_) {
      resolve();
    }
  });
}

function registerContextMenus() {
  var menus = getApi().contextMenus;
  if (!menus) return Promise.resolve();
  if (contextMenuRegistrationPromise) {
    return contextMenuRegistrationPromise;
  }
  var items = [
    {
      id: "bloodstream-send-page",
      title: getMsg("contextSendPage", "Send to Bloodstream"),
      contexts: ["page"]
    },
    {
      id: "bloodstream-send-link",
      title: getMsg("contextSendLink", "Send link to Bloodstream"),
      contexts: ["link"]
    },
    {
      id: "bloodstream-send-media",
      title: getMsg("contextSendMedia", "Send media to Bloodstream"),
      contexts: ["video", "audio"]
    }
  ];
  contextMenuRegistrationPromise = removeAllContextMenus(menus)
    .then(function () {
      return items.reduce(function (chain, item) {
        return chain.then(function () {
          return createContextMenuItem(menus, item);
        });
      }, Promise.resolve());
    })
    .finally(function () {
      contextMenuRegistrationPromise = null;
    });
  return contextMenuRegistrationPromise;
}

var api = getApi();

api.runtime.onInstalled.addListener(function () {
  registerContextMenus();
  reconcilePersistedBadges();
  ensureDaemon(null, { allowAutoStart: true }).catch(function () {});
});

api.runtime.onStartup.addListener(function () {
  registerContextMenus();
  reconcilePersistedBadges();
  ensureDaemon(null, { allowAutoStart: true }).catch(function () {});
});

if (api.alarms && api.alarms.onAlarm && typeof api.alarms.onAlarm.addListener === "function") {
  api.alarms.onAlarm.addListener(function (alarm) {
    if (!alarm || typeof alarm.name !== "string") return;
    var parsed = parseFlashAlarmName(alarm.name);
    if (!parsed) return;
    transitionTabBadge(parsed.tabId, {
      type: "FLASH_EXPIRED",
      token: parsed.token,
      alarmName: alarm.name
    });
  });
}

if (api.tabs && api.tabs.onRemoved && typeof api.tabs.onRemoved.addListener === "function") {
  api.tabs.onRemoved.addListener(function (tabId) {
    transitionTabBadge(tabId, { type: "TAB_REMOVED" });
  });
}

if (api.tabs && api.tabs.onUpdated && typeof api.tabs.onUpdated.addListener === "function") {
  api.tabs.onUpdated.addListener(function (tabId, changeInfo) {
    if (!changeInfo) return;
    if (changeInfo.status === "loading" || typeof changeInfo.url === "string") {
      transitionTabBadge(tabId, { type: "TAB_RESET" });
    }
  });
}

if (api.contextMenus && api.contextMenus.onClicked) {
  api.contextMenus.onClicked.addListener(function (info, tab) {
    var url = info.srcUrl || info.linkUrl || info.pageUrl || (tab && tab.url) || "";
    if (!isHttpUrl(url)) return;
    var tabId = tab && isValidTabId(tab.id) ? tab.id : null;
    var sendToken = tabId !== null ? nextBadgeToken() : null;
    var startOp = tabId !== null
      ? transitionTabBadge(tabId, { type: "SEND_START", token: sendToken })
      : Promise.resolve();
    startOp.then(function () {
      return sendDownload({ url: url });
    }).then(function (result) {
      if (tabId !== null) {
        return transitionTabBadge(tabId, {
          type: "SEND_COMPLETE",
          token: sendToken,
          ok: Boolean(result && result.ok)
        });
      }
    });
  });
}

api.runtime.onMessage.addListener(function (msg, sender, sendResponse) {
  if (!msg || !msg.type) return false;

  if (msg.type === "CHECK_HEALTH") {
    checkHealth(msg.daemonUrl, msg.allowAutoStart !== false).then(sendResponse);
    return true;
  }

  if (msg.type === "CHECK_NATIVE_HOST") {
    sendNativeHostMessage({ action: "ping" }).then(function (res) {
      sendResponse({
        ok: Boolean(res && res.ok),
        hostVersion: res && res.host_version ? String(res.host_version) : "",
        nativeHostMissing: Boolean(res && res.nativeHostMissing),
        error: res && res.error ? String(res.error) : ""
      });
    });
    return true;
  }

  if (msg.type === "SEND_DOWNLOAD") {
    sendDownload(msg.payload).then(sendResponse);
    return true;
  }

  if (msg.type === "MEDIA_DETECTED") {
    if (sender && sender.tab && isValidTabId(sender.tab.id)) {
      transitionTabBadge(sender.tab.id, {
        type: "COUNT_UPDATED",
        count: Number(msg.count) || 0
      }).then(function () {
        sendResponse({ ok: true });
      });
      return true;
    }
    sendResponse({ ok: true });
    return false;
  }

  if (msg.type === "SET_BADGE") {
    if (isValidTabId(msg.tabId)) {
      transitionTabBadge(msg.tabId, {
        type: "COUNT_UPDATED",
        count: Number(msg.count) || 0
      }).then(function () {
        sendResponse({ ok: true });
      });
      return true;
    }
    sendResponse({ ok: true });
    return false;
  }

  return false;
});

reconcilePersistedBadges();
