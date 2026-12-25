/* Bloodstream extension popup controller. */
(function () {
  "use strict";

  var BS = window.BloodstreamI18n;
  var state = {
    cfg: Object.assign({}, BS.DEFAULT_CONFIG),
    activeTabId: null,
    pageUrl: "",
    pageTitle: "",
    items: [],
    selectedUrl: "",
    daemonOnline: null,
    busy: false
  };

  function hasBrowserPromiseApi() {
    return typeof browser !== "undefined" && Boolean(browser) && Boolean(browser.tabs);
  }

  function getApi() {
    if (hasBrowserPromiseApi()) return browser;
    return chrome;
  }

  function qs(id) {
    return document.getElementById(id);
  }

  function setStatus(text, kind) {
    var el = qs("status-line");
    if (!el) return;
    el.textContent = text || "";
    el.className = "bs-status-line" + (kind ? " is-" + kind : "");
  }

  function setDaemonDot(status) {
    var dot = qs("daemon-dot");
    if (!dot) return;
    dot.classList.remove("is-checking", "is-online", "is-offline");
    var key = "statusChecking";
    if (status === true) {
      dot.classList.add("is-online");
      key = "statusOnline";
    } else if (status === false) {
      dot.classList.add("is-offline");
      key = "statusOffline";
    } else {
      dot.classList.add("is-checking");
    }
    var msg = BS.t(state.cfg.lang, key);
    dot.setAttribute("title", msg + " (" + state.cfg.daemonUrl + ")");
    dot.setAttribute("aria-label", msg);
  }

  function updateSegmented(attr, activeValue) {
    var buttons = document.querySelectorAll("[" + attr + "]");
    for (var i = 0; i < buttons.length; i++) {
      var match = buttons[i].getAttribute(attr) === activeValue;
      buttons[i].setAttribute("aria-pressed", match ? "true" : "false");
    }
  }

  function kindLabel(kind) {
    switch (kind) {
      case "hls": return BS.t(state.cfg.lang, "kindHls");
      case "dash": return BS.t(state.cfg.lang, "kindDash");
      case "video": return BS.t(state.cfg.lang, "kindVideo");
      case "audio": return BS.t(state.cfg.lang, "kindAudio");
      case "page": return BS.t(state.cfg.lang, "kindPage");
      default: return BS.t(state.cfg.lang, "kindStream");
    }
  }

  function compactUrl(raw) {
    try {
      var u = new URL(raw);
      var path = u.pathname + u.search;
      if (path.length > 42) path = path.slice(0, 42) + "...";
      return u.hostname + (path === "/" ? "" : path);
    } catch (_) {
      return raw.slice(0, 48);
    }
  }

  function currentTargetUrl() {
    var manual = qs("manual-url");
    if (state.pageUrl === "" && manual) {
      return manual.value.trim();
    }
    return state.selectedUrl || state.pageUrl || (manual ? manual.value.trim() : "");
  }

  function renderMediaList() {
    var list = qs("media-list");
    var manualWrap = qs("manual-wrap");
    var note = qs("media-note");
    var countEl = qs("stream-count");
    if (!list) return;

    while (list.firstChild) {
      list.removeChild(list.firstChild);
    }

    var detectedCount = state.items.length;
    if (countEl) {
      countEl.textContent = detectedCount + " " + BS.t(state.cfg.lang, "detectedSuffix");
    }

    var entries = [];
    if (BS.isHttpUrl(state.pageUrl)) {
      entries.push({
        url: state.pageUrl,
        kind: "page",
        label: state.pageTitle || BS.t(state.cfg.lang, "currentPage")
      });
    }

    for (var i = 0; i < state.items.length; i++) {
      var item = state.items[i];
      if (!item || !BS.isHttpUrl(item.url)) continue;
      if (item.url === state.pageUrl) continue;
      entries.push(item);
    }

    if (entries.length === 0) {
      list.hidden = true;
      if (manualWrap) manualWrap.hidden = false;
      if (note) note.textContent = BS.t(state.cfg.lang, "restrictedNote");
      return;
    }

    list.hidden = false;
    if (manualWrap) manualWrap.hidden = true;

    if (!state.selectedUrl || !entries.some(function (e) { return e.url === state.selectedUrl; })) {
      state.selectedUrl = entries[0].url;
    }

    for (var j = 0; j < entries.length; j++) {
      var entry = entries[j];
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "bs-media-item";
      btn.setAttribute("role", "radio");
      btn.setAttribute("aria-checked", entry.url === state.selectedUrl ? "true" : "false");
      btn.dataset.url = entry.url;

      var kindSpan = document.createElement("span");
      kindSpan.className = "bs-kind bs-kind-" + entry.kind;
      kindSpan.textContent = kindLabel(entry.kind);

      var bodySpan = document.createElement("span");
      bodySpan.className = "bs-media-body";

      var titleSpan = document.createElement("span");
      titleSpan.className = "bs-media-title";
      titleSpan.textContent = entry.label || BS.t(state.cfg.lang, "currentPage");

      var urlSpan = document.createElement("span");
      urlSpan.className = "bs-media-url";
      urlSpan.textContent = compactUrl(entry.url);

      bodySpan.appendChild(titleSpan);
      bodySpan.appendChild(urlSpan);
      btn.appendChild(kindSpan);
      btn.appendChild(bodySpan);

      btn.addEventListener("click", function () {
        state.selectedUrl = this.dataset.url;
        var all = list.querySelectorAll(".bs-media-item");
        for (var k = 0; k < all.length; k++) {
          all[k].setAttribute("aria-checked", all[k].dataset.url === state.selectedUrl ? "true" : "false");
        }
        setStatus("", "");
      });

      list.appendChild(btn);
    }

    if (note) {
      note.textContent = detectedCount === 0 ? BS.t(state.cfg.lang, "noStreamsNote") : "";
    }
  }

  function applyUiLanguageAndTheme() {
    BS.applyTranslations(state.cfg.lang);
    BS.applyTheme(state.cfg.theme, state.cfg.lang);
    updateSegmented("data-lang-btn", state.cfg.lang);
    updateSegmented("data-preset-btn", state.cfg.preset);
    updateSegmented("data-backend-btn", state.cfg.httpBackend);
    setDaemonDot(state.daemonOnline);
    renderMediaList();
    var sendBtn = qs("send-btn");
    if (sendBtn && !state.busy) {
      sendBtn.textContent = BS.t(state.cfg.lang, "sendBtn");
    }
  }

  function sendTabMessage(tabId, message) {
    return new Promise(function (resolve) {
      try {
        if (hasBrowserPromiseApi()) {
          browser.tabs.sendMessage(tabId, message).then(function (response) {
            resolve(response || null);
          }, function () {
            resolve(null);
          });
          return;
        }
        chrome.tabs.sendMessage(tabId, message, function (response) {
          if (chrome.runtime.lastError) {
            resolve(null);
            return;
          }
          resolve(response || null);
        });
      } catch (_) {
        resolve(null);
      }
    });
  }

  function injectContentScript(tabId) {
    return new Promise(function (resolve) {
      try {
        if (hasBrowserPromiseApi() && browser.scripting && browser.scripting.executeScript) {
          browser.scripting.executeScript({ target: { tabId: tabId }, files: ["content.js"] }).then(
            function () { resolve(true); },
            function () { resolve(false); }
          );
          return;
        }
        if (!chrome.scripting || !chrome.scripting.executeScript) {
          resolve(false);
          return;
        }
        chrome.scripting.executeScript(
          { target: { tabId: tabId }, files: ["content.js"] },
          function () {
            if (chrome.runtime.lastError) {
              resolve(false);
              return;
            }
            resolve(true);
          }
        );
      } catch (_) {
        resolve(false);
      }
    });
  }

  function queryActiveTab() {
    return new Promise(function (resolve) {
      try {
        if (hasBrowserPromiseApi()) {
          browser.tabs.query({ active: true, currentWindow: true }).then(function (tabs) {
            resolve(tabs && tabs[0] ? tabs[0] : null);
          }, function () {
            resolve(null);
          });
          return;
        }
        chrome.tabs.query({ active: true, currentWindow: true }, function (tabs) {
          resolve(tabs && tabs[0] ? tabs[0] : null);
        });
      } catch (_) {
        resolve(null);
      }
    });
  }

  function scanActiveTab() {
    queryActiveTab().then(function (tab) {
      if (!tab) {
        state.pageUrl = "";
        renderMediaList();
        return;
      }
      state.activeTabId = tab.id;
      state.pageTitle = tab.title || "";
      state.pageUrl = BS.isHttpUrl(tab.url || "") ? tab.url : "";
      if (!state.pageUrl) {
        state.items = [];
        renderMediaList();
        return;
      }

      sendTabMessage(tab.id, { type: "GET_MEDIA" }).then(function (resp) {
        if (resp && Array.isArray(resp.items)) {
          state.items = resp.items;
          if (resp.pageTitle) state.pageTitle = resp.pageTitle;
          renderMediaList();
          BS.sendRuntimeMessage({ type: "SET_BADGE", tabId: tab.id, count: state.items.length });
          return;
        }
        injectContentScript(tab.id).then(function (ok) {
          if (!ok) {
            state.items = [];
            renderMediaList();
            return;
          }
          sendTabMessage(tab.id, { type: "GET_MEDIA" }).then(function (retryResp) {
            state.items = retryResp && Array.isArray(retryResp.items) ? retryResp.items : [];
            renderMediaList();
            BS.sendRuntimeMessage({ type: "SET_BADGE", tabId: tab.id, count: state.items.length });
          });
        });
      });
    });
  }

  function checkDaemonHealth() {
    setDaemonDot(null);
    BS.sendRuntimeMessage({ type: "CHECK_HEALTH", daemonUrl: state.cfg.daemonUrl }).then(function (res) {
      state.daemonOnline = Boolean(res && res.ok);
      setDaemonDot(state.daemonOnline);
    });
  }

  function currentOptions() {
    var connInput = qs("connections-input");
    var connections = BS.clampInt(connInput ? connInput.value : state.cfg.connections, 1, 16, state.cfg.connections);
    return {
      preset: state.cfg.preset,
      connections: connections,
      fragments: state.cfg.fragments,
      httpBackend: state.cfg.httpBackend,
      outputTemplate: state.cfg.outputTemplate
    };
  }

  function onSendClick() {
    var url = currentTargetUrl();
    if (!BS.isHttpUrl(url)) {
      setStatus(BS.t(state.cfg.lang, "invalidUrl"), "error");
      return;
    }

    var opts = currentOptions();
    var presetPayload = BS.presetToPayload(opts.preset);
    var sendBtn = qs("send-btn");
    state.busy = true;
    if (sendBtn) {
      sendBtn.disabled = true;
      sendBtn.textContent = BS.t(state.cfg.lang, "sendingBtn");
    }
    setStatus("", "");

    BS.sendRuntimeMessage({
      type: "SEND_DOWNLOAD",
      payload: {
        daemonUrl: state.cfg.daemonUrl,
        url: url,
        format: presetPayload.format,
        extract_audio: presetPayload.extract_audio,
        audio_format: presetPayload.audio_format,
        connections: opts.connections,
        concurrent_fragments: opts.fragments,
        http_backend: opts.httpBackend,
        output_template: opts.outputTemplate
      }
    }).then(function (res) {
      state.busy = false;
      if (sendBtn) {
        sendBtn.disabled = false;
        sendBtn.textContent = BS.t(state.cfg.lang, "sendBtn");
      }

      if (res && res.ok) {
        state.daemonOnline = true;
        setDaemonDot(true);
        var jobId = res.data && res.data.job_id ? String(res.data.job_id) : "";
        if (jobId) {
          setStatus(BS.t(state.cfg.lang, "sentOk", { id: jobId }), "ok");
        } else {
          setStatus(BS.t(state.cfg.lang, "sentOkGeneric"), "ok");
        }
        return;
      }

      if (res && res.offline) {
        state.daemonOnline = false;
        setDaemonDot(false);
        setStatus(BS.t(state.cfg.lang, "sendErrorOffline"), "error");
        return;
      }

      var errText = res && res.error ? res.error : "Unknown error";
      setStatus(BS.t(state.cfg.lang, "sendErrorPrefix") + errText, "error");
    });
  }

  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text);
    }
    return new Promise(function (resolve, reject) {
      try {
        var area = document.createElement("textarea");
        area.value = text;
        area.setAttribute("readonly", "readonly");
        area.style.position = "fixed";
        area.style.opacity = "0";
        document.body.appendChild(area);
        area.select();
        var ok = document.execCommand("copy");
        document.body.removeChild(area);
        if (ok) resolve();
        else reject(new Error("execCommand failed"));
      } catch (err) {
        reject(err);
      }
    });
  }

  function onCopyCliClick() {
    var url = currentTargetUrl();
    if (!BS.isHttpUrl(url)) {
      setStatus(BS.t(state.cfg.lang, "invalidUrl"), "error");
      return;
    }
    var cmd = BS.buildCliCommand(url, currentOptions());
    var btn = qs("copy-cli-btn");
    copyText(cmd).then(function () {
      if (btn) {
        btn.textContent = BS.t(state.cfg.lang, "copiedBtn");
        setTimeout(function () {
          btn.textContent = BS.t(state.cfg.lang, "copyCliBtn");
        }, 1600);
      }
      setStatus(cmd, "ok");
    }).catch(function () {
      setStatus(BS.t(state.cfg.lang, "copyError"), "error");
    });
  }

  function onOpenWebClick() {
    var url = currentTargetUrl();
    var target = state.cfg.daemonUrl + "/app/";
    if (BS.isHttpUrl(url)) {
      target += "?url=" + encodeURIComponent(url);
    }
    var api = getApi();
    if (api.tabs && api.tabs.create) {
      api.tabs.create({ url: target });
    } else {
      window.open(target, "_blank", "noopener,noreferrer");
    }
  }

  function bindEvents() {
    var langBtns = document.querySelectorAll("[data-lang-btn]");
    for (var i = 0; i < langBtns.length; i++) {
      langBtns[i].addEventListener("click", function () {
        var lang = this.getAttribute("data-lang-btn");
        state.cfg.lang = lang;
        applyUiLanguageAndTheme();
        BS.saveConfig({ lang: lang });
      });
    }

    var themeToggle = qs("theme-toggle");
    if (themeToggle) {
      themeToggle.addEventListener("click", function () {
        var next = state.cfg.theme === "dark" ? "light" : "dark";
        state.cfg.theme = next;
        BS.applyTheme(next, state.cfg.lang);
        BS.saveConfig({ theme: next });
      });
    }

    var openOpts = qs("open-options");
    if (openOpts) {
      openOpts.addEventListener("click", function () {
        var api = getApi();
        if (api.runtime && api.runtime.openOptionsPage) {
          api.runtime.openOptionsPage();
        }
      });
    }

    var rescanBtn = qs("rescan-btn");
    if (rescanBtn) {
      rescanBtn.addEventListener("click", function () {
        scanActiveTab();
        checkDaemonHealth();
      });
    }

    var presetBtns = document.querySelectorAll("[data-preset-btn]");
    for (var j = 0; j < presetBtns.length; j++) {
      presetBtns[j].addEventListener("click", function () {
        var preset = this.getAttribute("data-preset-btn");
        state.cfg.preset = preset;
        updateSegmented("data-preset-btn", preset);
        BS.saveConfig({ preset: preset });
      });
    }

    var backendBtns = document.querySelectorAll("[data-backend-btn]");
    for (var k = 0; k < backendBtns.length; k++) {
      backendBtns[k].addEventListener("click", function () {
        var backend = this.getAttribute("data-backend-btn");
        state.cfg.httpBackend = backend;
        updateSegmented("data-backend-btn", backend);
        BS.saveConfig({ httpBackend: backend });
      });
    }

    var connInput = qs("connections-input");
    function setConnections(val) {
      var clamped = BS.clampInt(val, 1, 16, 8);
      state.cfg.connections = clamped;
      if (connInput) connInput.value = String(clamped);
      BS.saveConfig({ connections: clamped });
    }

    if (connInput) {
      connInput.addEventListener("change", function () {
        setConnections(connInput.value);
      });
    }
    var decBtn = qs("conn-dec");
    if (decBtn) {
      decBtn.addEventListener("click", function () {
        setConnections((parseInt(connInput.value, 10) || state.cfg.connections) - 1);
      });
    }
    var incBtn = qs("conn-inc");
    if (incBtn) {
      incBtn.addEventListener("click", function () {
        setConnections((parseInt(connInput.value, 10) || state.cfg.connections) + 1);
      });
    }

    var sendBtn = qs("send-btn");
    if (sendBtn) sendBtn.addEventListener("click", onSendClick);

    var copyBtn = qs("copy-cli-btn");
    if (copyBtn) copyBtn.addEventListener("click", onCopyCliClick);

    var webBtn = qs("open-web-btn");
    if (webBtn) webBtn.addEventListener("click", onOpenWebClick);
  }

  function init() {
    BS.loadConfig().then(function (cfg) {
      state.cfg = cfg;
      var connInput = qs("connections-input");
      if (connInput) connInput.value = String(cfg.connections);
      applyUiLanguageAndTheme();
      bindEvents();
      checkDaemonHealth();
      scanActiveTab();
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
