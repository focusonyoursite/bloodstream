/* Bloodstream extension popup controller. */
(function () {
  "use strict";

  var BS = window.BloodstreamI18n;
  var COPY_FEEDBACK_MS = 1600;

  var cfg = Object.assign({}, BS.DEFAULT_CONFIG);

  // Explicit state machines:
  // TabScanState: { status: "scanning", scanSeq }
  //             | { status: "restricted" }
  //             | { status: "ready", tabId, pageUrl, pageTitle, items, selectedUrl }
  var tabScanState = { status: "scanning", scanSeq: 0 };

  // DaemonHealthState: { status: "checking", reqSeq }
  //                  | { status: "online" }
  //                  | { status: "offline", error }
  var daemonHealthState = { status: "checking", reqSeq: 0 };

  // SendState: { status: "idle" }
  //          | { status: "sending" }
  //          | { status: "ok", jobId }
  //          | { status: "error", key, vars }
  var sendState = { status: "idle" };

  // CopyFeedbackState: { status: "idle" }
  //                  | { status: "copied", timerId }
  var copyFeedbackState = { status: "idle" };

  // Tracks whether #status-line reflects sendState or copy CLI feedback
  var statusSource = "send";
  var copyStatus = null;

  var scanSeqCounter = 0;
  var healthSeqCounter = 0;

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

  function updateSegmented(attr, activeValue) {
    var buttons = document.querySelectorAll("[" + attr + "]");
    for (var i = 0; i < buttons.length; i++) {
      var match = buttons[i].getAttribute(attr) === activeValue;
      buttons[i].setAttribute("aria-pressed", match ? "true" : "false");
    }
  }

  function kindLabel(kind) {
    switch (kind) {
      case "hls": return BS.t(cfg.lang, "kindHls");
      case "dash": return BS.t(cfg.lang, "kindDash");
      case "video": return BS.t(cfg.lang, "kindVideo");
      case "audio": return BS.t(cfg.lang, "kindAudio");
      case "page": return BS.t(cfg.lang, "kindPage");
      default: return BS.t(cfg.lang, "kindStream");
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

  function buildMediaEntries(pageUrl, pageTitle, items) {
    var entries = [];
    if (BS.isHttpUrl(pageUrl)) {
      entries.push({
        url: pageUrl,
        kind: "page",
        label: pageTitle || BS.t(cfg.lang, "currentPage")
      });
    }
    var list = Array.isArray(items) ? items : [];
    for (var i = 0; i < list.length; i++) {
      var item = list[i];
      if (!item || !BS.isHttpUrl(item.url)) continue;
      if (item.url === pageUrl) continue;
      entries.push(item);
    }
    return entries;
  }

  function currentTargetUrl() {
    if (tabScanState.status === "ready") {
      return tabScanState.selectedUrl || tabScanState.pageUrl;
    }
    if (tabScanState.status === "restricted") {
      var manual = qs("manual-url");
      return manual ? manual.value.trim() : "";
    }
    return "";
  }

  function renderDaemonDot() {
    var dot = qs("daemon-dot");
    if (!dot) return;
    dot.classList.remove("is-checking", "is-online", "is-offline");
    var key = "statusChecking";
    if (daemonHealthState.status === "online") {
      dot.classList.add("is-online");
      key = "statusOnline";
    } else if (daemonHealthState.status === "offline") {
      dot.classList.add("is-offline");
      key = "statusOffline";
    } else {
      dot.classList.add("is-checking");
    }
    var msg = BS.t(cfg.lang, key);
    var detail = daemonHealthState.status === "offline" && daemonHealthState.error
      ? " (" + cfg.daemonUrl + ": " + daemonHealthState.error + ")"
      : " (" + cfg.daemonUrl + ")";
    dot.setAttribute("title", msg + detail);
    dot.setAttribute("aria-label", msg);
  }

  function renderMediaList() {
    var list = qs("media-list");
    var manualWrap = qs("manual-wrap");
    var note = qs("media-note");
    var countEl = qs("stream-count");
    if (!list) return;

    var focusedUrl = null;
    if (document.activeElement && list.contains(document.activeElement)) {
      focusedUrl = document.activeElement.dataset ? document.activeElement.dataset.url || null : null;
    }

    while (list.firstChild) {
      list.removeChild(list.firstChild);
    }

    if (tabScanState.status === "scanning") {
      list.hidden = true;
      if (manualWrap) manualWrap.hidden = true;
      if (countEl) {
        countEl.textContent = "0 " + BS.t(cfg.lang, "detectedSuffix");
      }
      if (note) {
        note.textContent = BS.t(cfg.lang, "scanningNote");
      }
      return;
    }

    if (tabScanState.status === "restricted") {
      list.hidden = true;
      if (manualWrap) manualWrap.hidden = false;
      if (countEl) {
        countEl.textContent = "0 " + BS.t(cfg.lang, "detectedSuffix");
      }
      if (note) {
        note.textContent = BS.t(cfg.lang, "restrictedNote");
      }
      return;
    }

    var detectedCount = tabScanState.items.length;
    if (countEl) {
      countEl.textContent = detectedCount + " " + BS.t(cfg.lang, "detectedSuffix");
    }

    var entries = buildMediaEntries(
      tabScanState.pageUrl,
      tabScanState.pageTitle,
      tabScanState.items
    );

    if (entries.length === 0) {
      list.hidden = true;
      if (manualWrap) manualWrap.hidden = false;
      if (note) note.textContent = BS.t(cfg.lang, "restrictedNote");
      return;
    }

    list.hidden = false;
    if (manualWrap) manualWrap.hidden = true;

    if (!tabScanState.selectedUrl || !entries.some(function (e) { return e.url === tabScanState.selectedUrl; })) {
      tabScanState.selectedUrl = entries[0].url;
    }

    var focusTarget = null;
    for (var j = 0; j < entries.length; j++) {
      var entry = entries[j];
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "bs-media-item";
      btn.setAttribute("role", "radio");
      btn.setAttribute("aria-checked", entry.url === tabScanState.selectedUrl ? "true" : "false");
      btn.dataset.url = entry.url;

      var kindSpan = document.createElement("span");
      kindSpan.className = "bs-kind bs-kind-" + entry.kind;
      kindSpan.textContent = kindLabel(entry.kind);

      var bodySpan = document.createElement("span");
      bodySpan.className = "bs-media-body";

      var titleSpan = document.createElement("span");
      titleSpan.className = "bs-media-title";
      titleSpan.textContent = entry.label || BS.t(cfg.lang, "currentPage");

      var urlSpan = document.createElement("span");
      urlSpan.className = "bs-media-url";
      urlSpan.textContent = compactUrl(entry.url);

      bodySpan.appendChild(titleSpan);
      bodySpan.appendChild(urlSpan);
      btn.appendChild(kindSpan);
      btn.appendChild(bodySpan);

      btn.addEventListener("click", function () {
        if (tabScanState.status !== "ready") return;
        tabScanState.selectedUrl = this.dataset.url;
        if (sendState.status !== "sending") {
          sendState = { status: "idle" };
          copyStatus = null;
          statusSource = "send";
        }
        render();
      });

      list.appendChild(btn);
      if (focusedUrl && entry.url === focusedUrl) {
        focusTarget = btn;
      }
    }

    if (focusTarget && typeof focusTarget.focus === "function") {
      focusTarget.focus();
    }

    if (note) {
      note.textContent = detectedCount === 0 ? BS.t(cfg.lang, "noStreamsNote") : "";
    }
  }

  function renderSendButton() {
    var sendBtn = qs("send-btn");
    if (!sendBtn) return;
    var isSending = sendState.status === "sending";
    sendBtn.disabled = isSending || tabScanState.status === "scanning";
    sendBtn.textContent = BS.t(cfg.lang, isSending ? "sendingBtn" : "sendBtn");
  }

  function renderCopyButton() {
    var copyBtn = qs("copy-cli-btn");
    if (!copyBtn) return;
    copyBtn.textContent = BS.t(
      cfg.lang,
      copyFeedbackState.status === "copied" ? "copiedBtn" : "copyCliBtn"
    );
  }

  function renderStatusLine() {
    var el = qs("status-line");
    if (!el) return;
    var text = "";
    var kind = "";

    if (statusSource === "copy" && copyStatus) {
      if (copyStatus.kind === "ok") {
        text = copyStatus.text || "";
        kind = "ok";
      } else if (copyStatus.kind === "error" && copyStatus.key) {
        text = BS.t(cfg.lang, copyStatus.key);
        kind = "error";
      }
    } else if (sendState.status === "ok") {
      text = sendState.jobId
        ? BS.t(cfg.lang, "sentOk", { id: sendState.jobId })
        : BS.t(cfg.lang, "sentOkGeneric");
      kind = "ok";
    } else if (sendState.status === "error") {
      if (sendState.key === "sendErrorPrefix") {
        var suffix = sendState.vars && sendState.vars.error ? String(sendState.vars.error) : "Unknown error";
        text = BS.t(cfg.lang, "sendErrorPrefix") + suffix;
      } else {
        text = BS.t(cfg.lang, sendState.key, sendState.vars || undefined);
      }
      kind = "error";
    }

    el.textContent = text;
    el.className = "bs-status-line" + (kind ? " is-" + kind : "");
  }

  function getRuntimeId() {
    try {
      var runtimeApi = getApi();
      return runtimeApi && runtimeApi.runtime && runtimeApi.runtime.id
        ? String(runtimeApi.runtime.id)
        : "";
    } catch (_) {
      return "";
    }
  }

  function renderAutoStartBox() {
    var box = qs("autostart-box");
    if (!box) return;
    var show = daemonHealthState.status === "offline" && Boolean(daemonHealthState.nativeHostMissing);
    box.hidden = !show;
  }

  function renderBleedToggle() {
    var btn = qs("bleed-toggle");
    if (!btn) return;
    btn.setAttribute("aria-pressed", cfg.bleedCue !== false ? "true" : "false");
  }

  function render() {
    BS.applyPopupScale(cfg.popupScale);
    BS.applyTranslations(cfg.lang);
    BS.applyTheme(cfg.theme, cfg.lang);
    updateSegmented("data-lang-btn", cfg.lang);
    updateSegmented("data-preset-btn", cfg.preset);
    updateSegmented("data-backend-btn", cfg.httpBackend);
    renderBleedToggle();
    renderDaemonDot();
    renderMediaList();
    renderSendButton();
    renderCopyButton();
    renderStatusLine();
    renderAutoStartBox();
  }

  function clearCopyFeedback() {
    if (copyFeedbackState.status === "copied" && copyFeedbackState.timerId !== null) {
      clearTimeout(copyFeedbackState.timerId);
    }
    copyFeedbackState = { status: "idle" };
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
    var prevTabId = tabScanState.status === "ready" ? tabScanState.tabId : null;
    var prevPageUrl = tabScanState.status === "ready" ? tabScanState.pageUrl : "";
    var prevSelectedUrl = tabScanState.status === "ready" ? tabScanState.selectedUrl : "";

    var seq = ++scanSeqCounter;
    tabScanState = { status: "scanning", scanSeq: seq };
    render();

    function isCurrentScan() {
      return tabScanState.status === "scanning" && tabScanState.scanSeq === seq;
    }

    function finishReady(tabId, pageUrl, pageTitle, rawItems) {
      if (!isCurrentScan()) return;
      var items = Array.isArray(rawItems) ? rawItems : [];
      var entries = buildMediaEntries(pageUrl, pageTitle, items);
      var selectedUrl = "";
      if (
        prevTabId === tabId &&
        prevPageUrl === pageUrl &&
        prevSelectedUrl &&
        entries.some(function (e) { return e.url === prevSelectedUrl; })
      ) {
        selectedUrl = prevSelectedUrl;
      } else if (entries.length > 0) {
        selectedUrl = entries[0].url;
      }
      tabScanState = {
        status: "ready",
        tabId: tabId,
        pageUrl: pageUrl,
        pageTitle: pageTitle || "",
        items: items,
        selectedUrl: selectedUrl
      };
      render();
      BS.sendRuntimeMessage({ type: "SET_BADGE", tabId: tabId, count: items.length });
    }

    queryActiveTab().then(function (tab) {
      if (!isCurrentScan()) return;
      if (!tab || !BS.isHttpUrl(tab.url || "")) {
        tabScanState = { status: "restricted" };
        render();
        return;
      }

      var tabId = tab.id;
      var pageUrl = tab.url;
      var fallbackTitle = tab.title || "";

      sendTabMessage(tabId, { type: "GET_MEDIA" }).then(function (resp) {
        if (!isCurrentScan()) return;
        if (resp && Array.isArray(resp.items)) {
          finishReady(
            tabId,
            pageUrl,
            resp.pageTitle || fallbackTitle,
            resp.items
          );
          return;
        }
        injectContentScript(tabId).then(function (ok) {
          if (!isCurrentScan()) return;
          if (!ok) {
            finishReady(tabId, pageUrl, fallbackTitle, []);
            return;
          }
          sendTabMessage(tabId, { type: "GET_MEDIA" }).then(function (retryResp) {
            if (!isCurrentScan()) return;
            var retryItems = retryResp && Array.isArray(retryResp.items) ? retryResp.items : [];
            var retryTitle = (retryResp && retryResp.pageTitle) ? retryResp.pageTitle : fallbackTitle;
            finishReady(tabId, pageUrl, retryTitle, retryItems);
          });
        });
      });
    });
  }

  function checkDaemonHealth() {
    var seq = ++healthSeqCounter;
    daemonHealthState = { status: "checking", reqSeq: seq, nativeHostMissing: false };
    render();
    BS.sendRuntimeMessage({ type: "CHECK_HEALTH", daemonUrl: cfg.daemonUrl, allowAutoStart: true }).then(function (res) {
      if (daemonHealthState.status !== "checking" || daemonHealthState.reqSeq !== seq) {
        return;
      }
      if (res && res.ok) {
        if (res.daemonUrl) {
          cfg.daemonUrl = res.daemonUrl;
        }
        daemonHealthState = { status: "online", nativeHostMissing: false };
        if (res.autoStarted && sendState.status === "idle") {
          var activePort = res.data && res.data.port ? String(res.data.port) : "";
          copyStatus = { kind: "ok", text: BS.t(cfg.lang, "autoStartedOk", { port: activePort }) };
          statusSource = "copy";
        }
      } else {
        daemonHealthState = {
          status: "offline",
          nativeHostMissing: Boolean(res && res.nativeHostMissing),
          error: res && res.error ? String(res.error) : ""
        };
      }
      render();
    });
  }

  function currentOptions() {
    var connInput = qs("connections-input");
    var connections = BS.clampInt(connInput ? connInput.value : cfg.connections, 1, 16, cfg.connections);
    return {
      preset: cfg.preset,
      connections: connections,
      fragments: cfg.fragments,
      httpBackend: cfg.httpBackend,
      outputTemplate: cfg.outputTemplate
    };
  }

  function onSendClick() {
    if (sendState.status === "sending") return;
    if (tabScanState.status === "scanning") return;

    var url = currentTargetUrl();
    if (!BS.isHttpUrl(url)) {
      sendState = { status: "error", key: "invalidUrl", vars: null };
      copyStatus = null;
      statusSource = "send";
      render();
      return;
    }

    var opts = currentOptions();
    var presetPayload = BS.presetToPayload(opts.preset);
    sendState = { status: "sending" };
    copyStatus = null;
    statusSource = "send";
    render();

    BS.sendRuntimeMessage({
      type: "SEND_DOWNLOAD",
      payload: {
        daemonUrl: cfg.daemonUrl,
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
      if (res && res.ok) {
        healthSeqCounter += 1;
        if (res.daemonUrl) {
          cfg.daemonUrl = res.daemonUrl;
        }
        daemonHealthState = { status: "online", nativeHostMissing: false };
        var jobId = res.data && res.data.job_id ? String(res.data.job_id) : "";
        sendState = { status: "ok", jobId: jobId };
        statusSource = "send";
        copyStatus = null;
        render();
        return;
      }

      if (res && res.offline) {
        healthSeqCounter += 1;
        daemonHealthState = {
          status: "offline",
          nativeHostMissing: Boolean(res.nativeHostMissing),
          error: res.error ? String(res.error) : ""
        };
        sendState = { status: "error", key: "sendErrorOffline", vars: null };
        statusSource = "send";
        copyStatus = null;
        render();
        return;
      }

      if (res && typeof res.status === "number") {
        healthSeqCounter += 1;
        daemonHealthState = { status: "online" };
      }

      var errText = res && res.error ? String(res.error) : "Unknown error";
      sendState = { status: "error", key: "sendErrorPrefix", vars: { error: errText } };
      statusSource = "send";
      copyStatus = null;
      render();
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
      if (sendState.status !== "sending") {
        sendState = { status: "error", key: "invalidUrl", vars: null };
        copyStatus = null;
        statusSource = "send";
      } else {
        copyStatus = { kind: "error", key: "invalidUrl" };
        statusSource = "copy";
      }
      render();
      return;
    }

    var cmd = BS.buildCliCommand(url, currentOptions());
    copyText(cmd).then(function () {
      clearCopyFeedback();
      var timerId = setTimeout(function () {
        if (copyFeedbackState.status === "copied" && copyFeedbackState.timerId === timerId) {
          copyFeedbackState = { status: "idle" };
          render();
        }
      }, COPY_FEEDBACK_MS);
      copyFeedbackState = { status: "copied", timerId: timerId };
      copyStatus = { kind: "ok", text: cmd };
      statusSource = "copy";
      render();
    }).catch(function () {
      clearCopyFeedback();
      if (sendState.status !== "sending") {
        sendState = { status: "error", key: "copyError", vars: null };
        copyStatus = null;
        statusSource = "send";
      } else {
        copyStatus = { kind: "error", key: "copyError" };
        statusSource = "copy";
      }
      render();
    });
  }

  function onCopySetupClick() {
    var setupCmd = BS.buildNativeSetupCommand(getRuntimeId());
    copyText(setupCmd).then(function () {
      copyStatus = { kind: "ok", text: BS.t(cfg.lang, "setupCmdCopied") };
      statusSource = "copy";
      render();
    }).catch(function () {
      copyStatus = { kind: "error", key: "copyError" };
      statusSource = "copy";
      render();
    });
  }

  function onOpenWebClick() {
    var url = currentTargetUrl();
    var target = cfg.daemonUrl + "/app/";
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
        cfg.lang = lang;
        render();
        BS.saveConfig({ lang: lang });
      });
    }

    var themeToggle = qs("theme-toggle");
    if (themeToggle) {
      themeToggle.addEventListener("click", function () {
        var next = cfg.theme === "dark" ? "light" : "dark";
        cfg.theme = next;
        render();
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

    var bleedToggle = qs("bleed-toggle");
    if (bleedToggle) {
      bleedToggle.addEventListener("click", function () {
        var next = !(cfg.bleedCue !== false);
        cfg.bleedCue = next;
        renderBleedToggle();
        BS.saveConfig({ bleedCue: next });
      });
    }

    var manualInput = qs("manual-url");
    if (manualInput) {
      manualInput.addEventListener("input", function () {
        if (sendState.status === "error" && sendState.key === "invalidUrl") {
          sendState = { status: "idle" };
          statusSource = "send";
          copyStatus = null;
          render();
        }
      });
    }

    var presetBtns = document.querySelectorAll("[data-preset-btn]");
    for (var j = 0; j < presetBtns.length; j++) {
      presetBtns[j].addEventListener("click", function () {
        var preset = this.getAttribute("data-preset-btn");
        cfg.preset = preset;
        render();
        BS.saveConfig({ preset: preset });
      });
    }

    var backendBtns = document.querySelectorAll("[data-backend-btn]");
    for (var k = 0; k < backendBtns.length; k++) {
      backendBtns[k].addEventListener("click", function () {
        var backend = this.getAttribute("data-backend-btn");
        cfg.httpBackend = backend;
        render();
        BS.saveConfig({ httpBackend: backend });
      });
    }

    var connInput = qs("connections-input");
    function setConnections(val) {
      var clamped = BS.clampInt(val, 1, 16, 8);
      cfg.connections = clamped;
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
        var curVal = connInput ? parseInt(connInput.value, 10) : cfg.connections;
        setConnections((isNaN(curVal) ? cfg.connections : curVal) - 1);
      });
    }
    var incBtn = qs("conn-inc");
    if (incBtn) {
      incBtn.addEventListener("click", function () {
        var curVal = connInput ? parseInt(connInput.value, 10) : cfg.connections;
        setConnections((isNaN(curVal) ? cfg.connections : curVal) + 1);
      });
    }

    var sendBtn = qs("send-btn");
    if (sendBtn) sendBtn.addEventListener("click", onSendClick);

    var copyBtn = qs("copy-cli-btn");
    if (copyBtn) copyBtn.addEventListener("click", onCopyCliClick);

    var webBtn = qs("open-web-btn");
    if (webBtn) webBtn.addEventListener("click", onOpenWebClick);

    var setupBtn = qs("copy-setup-btn");
    if (setupBtn) setupBtn.addEventListener("click", onCopySetupClick);
  }

  function setPopupScale(nextScale, persist) {
    cfg.popupScale = BS.applyPopupScale(nextScale);
    if (persist) {
      BS.saveConfig({ popupScale: cfg.popupScale });
    }
  }

  function bindResizeHandles() {
    var handles = document.querySelectorAll("[data-resize-corner]");
    for (var i = 0; i < handles.length; i++) {
      (function (handle) {
        var dragging = false;
        var startScreenX = 0;
        var startScreenY = 0;
        var startScale = 1;
        var corner = handle.getAttribute("data-resize-corner") || "br";

        handle.addEventListener("pointerdown", function (ev) {
          if (ev.button !== 0 && ev.pointerType === "mouse") return;
          ev.preventDefault();
          dragging = true;
          startScreenX = ev.screenX;
          startScreenY = ev.screenY;
          startScale = cfg.popupScale || 1;
          try { handle.setPointerCapture(ev.pointerId); } catch (_) {}
        });

        handle.addEventListener("pointermove", function (ev) {
          if (!dragging) return;
          var dx = corner === "bl" ? (startScreenX - ev.screenX) : (ev.screenX - startScreenX);
          var dy = ev.screenY - startScreenY;
          var delta = Math.abs(dx) >= Math.abs(dy) ? (dx / 360) : (dy / 420);
          setPopupScale(startScale + delta, false);
        });

        function finishDrag(ev) {
          if (!dragging) return;
          dragging = false;
          try { handle.releasePointerCapture(ev.pointerId); } catch (_) {}
          BS.saveConfig({ popupScale: cfg.popupScale });
        }

        handle.addEventListener("pointerup", finishDrag);
        handle.addEventListener("pointercancel", finishDrag);

        handle.addEventListener("dblclick", function (ev) {
          ev.preventDefault();
          setPopupScale(1, true);
        });

        handle.addEventListener("keydown", function (ev) {
          if (ev.key === "ArrowRight" || ev.key === "ArrowDown" || ev.key === "+") {
            ev.preventDefault();
            setPopupScale((cfg.popupScale || 1) + 0.05, true);
          } else if (ev.key === "ArrowLeft" || ev.key === "ArrowUp" || ev.key === "-") {
            ev.preventDefault();
            setPopupScale((cfg.popupScale || 1) - 0.05, true);
          } else if (ev.key === "Home" || ev.key === "0") {
            ev.preventDefault();
            setPopupScale(1, true);
          }
        });
      })(handles[i]);
    }

    document.addEventListener("keydown", function (ev) {
      if (!ev.ctrlKey && !ev.metaKey) return;
      var target = ev.target;
      if (target) {
        var tag = (target.tagName || "").toUpperCase();
        if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target.isContentEditable) {
          return;
        }
      }
      if (ev.key === "+" || ev.key === "=") {
        ev.preventDefault();
        setPopupScale((cfg.popupScale || 1) + 0.05, true);
      } else if (ev.key === "-") {
        ev.preventDefault();
        setPopupScale((cfg.popupScale || 1) - 0.05, true);
      } else if (ev.key === "0") {
        ev.preventDefault();
        setPopupScale(1, true);
      }
    });
  }

  function init() {
    try {
      var cachedScale = window.localStorage.getItem("bs.popupScale");
      if (cachedScale) {
        cfg.popupScale = BS.applyPopupScale(cachedScale);
      }
    } catch (_) {}
    render();
    BS.loadConfig().then(function (loaded) {
      cfg = loaded;
      var connInput = qs("connections-input");
      if (connInput) connInput.value = String(cfg.connections);
      render();
      bindEvents();
      bindResizeHandles();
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
