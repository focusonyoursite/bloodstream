/* Bloodstream extension options page controller. */
(function () {
  "use strict";

  var BS = window.BloodstreamI18n;
  var connTestSeqCounter = 0;

  // Explicit OptionsState:
  // { phase: "loading" }
  // | {
  //     phase: "ready",
  //     persisted: Config,
  //     draft: DraftConfig,
  //     dirty: boolean,
  //     persistAction: "idle" | "saving" | "resetting",
  //     saveStatus: null | { key: string, kind: "ok" | "error" },
  //     connTest: {
  //       phase: "idle" | "testing" | "ok" | "error",
  //       reqSeq: number,
  //       url: string,
  //       info: null | { version: string, engine: string, port: string },
  //       error: string,
  //       errorKey: string | null
  //     }
  //   }
  var optionsState = { phase: "loading" };
  var nativeHostState = { status: "checking", version: "", error: "" };

  function getRuntimeId() {
    try {
      if (typeof browser !== "undefined" && browser && browser.runtime && browser.runtime.id) {
        return String(browser.runtime.id);
      }
      if (typeof chrome !== "undefined" && chrome && chrome.runtime && chrome.runtime.id) {
        return String(chrome.runtime.id);
      }
    } catch (_) {}
    return "";
  }

  function renderNativeHostStatus(lang) {
    var extId = getRuntimeId();
    var idEl = qs("opt-ext-id");
    if (idEl) idEl.textContent = extId || "-";
    var cmdEl = qs("opt-setup-cmd");
    if (cmdEl) cmdEl.value = BS.buildNativeSetupCommand(extId);

    if (nativeHostState.status === "checking") {
      setStatusEl("native-host-status", BS.t(lang, "statusChecking"), "");
    } else if (nativeHostState.status === "ok") {
      setStatusEl(
        "native-host-status",
        BS.t(lang, "nativeHostActive", { version: nativeHostState.version || "?" }),
        "ok"
      );
    } else {
      setStatusEl("native-host-status", BS.t(lang, "nativeHostMissing"), "");
    }
  }

  function checkNativeHost() {
    nativeHostState = { status: "checking", version: "", error: "" };
    if (optionsState.phase === "ready") renderNativeHostStatus(optionsState.draft.lang);
    BS.sendRuntimeMessage({ type: "CHECK_NATIVE_HOST" }).then(function (res) {
      if (res && res.ok) {
        nativeHostState = { status: "ok", version: res.hostVersion || "", error: "" };
      } else {
        nativeHostState = { status: "missing", version: "", error: (res && res.error) || "" };
      }
      if (optionsState.phase === "ready") renderNativeHostStatus(optionsState.draft.lang);
    });
  }

  function copySetupText(text) {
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
        else reject(new Error("copy failed"));
      } catch (err) {
        reject(err);
      }
    });
  }

  function qs(id) {
    return document.getElementById(id);
  }

  function cloneConfig(c) {
    return Object.assign({}, BS.DEFAULT_CONFIG, c || {});
  }

  function draftFromConfig(c) {
    return {
      daemonUrl: c.daemonUrl,
      autoStart: c.autoStart !== false,
      bleedCue: c.bleedCue !== false,
      popupScale: BS.clampScale(c.popupScale),
      preset: c.preset,
      connections: String(c.connections),
      fragments: String(c.fragments),
      httpBackend: c.httpBackend,
      outputTemplate: c.outputTemplate,
      lang: c.lang,
      theme: c.theme
    };
  }

  function makeIdleConnTest(reqSeq) {
    return {
      phase: "idle",
      reqSeq: reqSeq,
      url: "",
      info: null,
      error: "",
      errorKey: null
    };
  }

  function computeDirty(persisted, draft) {
    if (draft.daemonUrl.trim() !== persisted.daemonUrl) return true;
    if (Boolean(draft.autoStart) !== Boolean(persisted.autoStart)) return true;
    if (Boolean(draft.bleedCue) !== Boolean(persisted.bleedCue)) return true;
    if (BS.clampScale(draft.popupScale) !== BS.clampScale(persisted.popupScale)) return true;
    if (draft.preset !== persisted.preset) return true;
    if (String(draft.connections).trim() !== String(persisted.connections)) return true;
    if (String(draft.fragments).trim() !== String(persisted.fragments)) return true;
    if (draft.httpBackend !== persisted.httpBackend) return true;
    if (draft.outputTemplate.trim() !== persisted.outputTemplate) return true;
    return false;
  }

  function updateSegmented(attr, activeValue) {
    var buttons = document.querySelectorAll("[" + attr + "]");
    for (var i = 0; i < buttons.length; i++) {
      buttons[i].setAttribute(
        "aria-pressed",
        buttons[i].getAttribute(attr) === activeValue ? "true" : "false"
      );
    }
  }

  function setDisabledList(selector, disabled) {
    var nodes = document.querySelectorAll(selector);
    for (var i = 0; i < nodes.length; i++) {
      nodes[i].disabled = Boolean(disabled);
    }
  }

  function setDisabledById(id, disabled) {
    var el = qs(id);
    if (el) el.disabled = Boolean(disabled);
  }

  function setStatusEl(id, text, kind) {
    var el = qs(id);
    if (!el) return;
    el.textContent = text || "";
    el.className = "bs-status-line" + (kind ? " is-" + kind : "");
  }

  function renderConnStatus(lang, connTest) {
    if (!connTest || connTest.phase === "idle") {
      setStatusEl("conn-status", "", "");
      return;
    }
    if (connTest.phase === "testing") {
      setStatusEl("conn-status", BS.t(lang, "statusChecking"), "");
      return;
    }
    if (connTest.phase === "ok") {
      var info = connTest.info || {};
      setStatusEl(
        "conn-status",
        BS.t(lang, "connOk", {
          version: info.version || "?",
          engine: info.engine || "blood",
          port: info.port !== undefined && info.port !== null ? String(info.port) : ""
        }),
        "ok"
      );
      return;
    }
    if (connTest.errorKey) {
      setStatusEl("conn-status", BS.t(lang, connTest.errorKey), "error");
      return;
    }
    setStatusEl(
      "conn-status",
      BS.t(lang, "connFail", { error: connTest.error || "offline" }),
      "error"
    );
  }

  function renderSaveStatus(lang, saveStatus) {
    if (!saveStatus || !saveStatus.key) {
      setStatusEl("save-status", "", "");
      return;
    }
    setStatusEl("save-status", BS.t(lang, saveStatus.key), saveStatus.kind || "");
  }

  function render() {
    if (optionsState.phase === "loading") {
      setDisabledById("opt-daemon-url", true);
      setDisabledById("opt-connections", true);
      setDisabledById("opt-fragments", true);
      setDisabledById("opt-template", true);
      setDisabledById("opt-popup-scale", true);
      setDisabledById("test-conn-btn", true);
      setDisabledById("save-btn", true);
      setDisabledById("reset-btn", true);
      setDisabledById("theme-toggle", true);
      setDisabledList("[data-preset-btn]", true);
      setDisabledList("[data-bleed-btn]", true);
      setDisabledList("[data-backend-btn]", true);
      setDisabledList("[data-lang-btn]", true);
      setDisabledList("[data-opt-lang]", true);
      setDisabledList("[data-opt-theme]", true);
      setStatusEl("conn-status", "", "");
      setStatusEl("save-status", "", "");
      return;
    }

    var draft = optionsState.draft;
    var lang = draft.lang;
    var theme = draft.theme;
    var isPersisting = optionsState.persistAction !== "idle";
    var isTesting = optionsState.connTest.phase === "testing";
    var formDisabled = isPersisting || isTesting;

    BS.applyTranslations(lang);
    BS.applyTheme(theme, lang);

    var urlInput = qs("opt-daemon-url");
    var connInput = qs("opt-connections");
    var fragInput = qs("opt-fragments");
    var tplInput = qs("opt-template");
    var scaleInput = qs("opt-popup-scale");
    var scaleVal = qs("opt-popup-scale-val");
    var scalePct = String(Math.round(BS.clampScale(draft.popupScale) * 100));
    if (urlInput && urlInput.value !== draft.daemonUrl) urlInput.value = draft.daemonUrl;
    if (connInput && connInput.value !== draft.connections) connInput.value = draft.connections;
    if (fragInput && fragInput.value !== draft.fragments) fragInput.value = draft.fragments;
    if (tplInput && tplInput.value !== draft.outputTemplate) tplInput.value = draft.outputTemplate;
    if (scaleInput && scaleInput.value !== scalePct) scaleInput.value = scalePct;
    if (scaleVal) scaleVal.textContent = scalePct + "%";

    updateSegmented("data-autostart-btn", draft.autoStart ? "on" : "off");
    updateSegmented("data-bleed-btn", draft.bleedCue ? "on" : "off");
    updateSegmented("data-preset-btn", draft.preset);
    updateSegmented("data-backend-btn", draft.httpBackend);
    updateSegmented("data-lang-btn", lang);
    updateSegmented("data-opt-lang", lang);
    updateSegmented("data-opt-theme", theme);

    setDisabledById("opt-daemon-url", formDisabled);
    setDisabledById("opt-connections", formDisabled);
    setDisabledById("opt-fragments", formDisabled);
    setDisabledById("opt-template", formDisabled);
    setDisabledById("opt-popup-scale", formDisabled);
    setDisabledById("test-conn-btn", formDisabled);
    setDisabledById("save-btn", formDisabled);
    setDisabledById("reset-btn", formDisabled);
    setDisabledList("[data-autostart-btn]", formDisabled);
    setDisabledList("[data-bleed-btn]", formDisabled);
    setDisabledList("[data-preset-btn]", formDisabled);
    setDisabledList("[data-backend-btn]", formDisabled);
    setDisabledList("[data-opt-lang]", formDisabled);
    setDisabledList("[data-opt-theme]", formDisabled);
    setDisabledById("theme-toggle", isPersisting);
    setDisabledList("[data-lang-btn]", isPersisting);

    var testBtn = qs("test-conn-btn");
    if (testBtn) {
      testBtn.textContent = BS.t(lang, isTesting ? "testingConnBtn" : "testConnBtn");
    }
    var saveBtn = qs("save-btn");
    if (saveBtn) {
      saveBtn.textContent = BS.t(
        lang,
        optionsState.persistAction === "saving" ? "savingBtn" : "saveBtn"
      );
    }
    var resetBtn = qs("reset-btn");
    if (resetBtn) {
      resetBtn.textContent = BS.t(
        lang,
        optionsState.persistAction === "resetting" ? "resettingBtn" : "resetBtn"
      );
    }

    renderConnStatus(lang, optionsState.connTest);
    renderSaveStatus(lang, optionsState.saveStatus);
    renderNativeHostStatus(lang);
  }

  function invalidateConnTestIfUrlChanged() {
    if (optionsState.phase !== "ready") return;
    if (optionsState.connTest.phase === "idle") return;
    var currentClean = BS.normalizeDaemonUrl(optionsState.draft.daemonUrl);
    if (currentClean !== optionsState.connTest.url) {
      connTestSeqCounter += 1;
      optionsState.connTest = makeIdleConnTest(connTestSeqCounter);
    }
  }

  function updateDraftField(field, value) {
    if (optionsState.phase !== "ready") return;
    if (optionsState.persistAction !== "idle" || optionsState.connTest.phase === "testing") return;
    optionsState.draft[field] = value;
    optionsState.dirty = computeDirty(optionsState.persisted, optionsState.draft);
    optionsState.saveStatus = null;
    if (field === "daemonUrl") {
      invalidateConnTestIfUrlChanged();
    }
    render();
  }

  function applyLang(lang) {
    if (optionsState.phase !== "ready") return;
    if (optionsState.persistAction !== "idle") return;
    if (BS.VALID_LANGS.indexOf(lang) === -1) return;
    optionsState.draft.lang = lang;
    optionsState.persisted.lang = lang;
    render();
    BS.saveConfig({ lang: lang });
  }

  function applyTheme(theme) {
    if (optionsState.phase !== "ready") return;
    if (optionsState.persistAction !== "idle") return;
    if (BS.VALID_THEMES.indexOf(theme) === -1) return;
    optionsState.draft.theme = theme;
    optionsState.persisted.theme = theme;
    render();
    BS.saveConfig({ theme: theme });
  }

  function onTestConnection() {
    if (optionsState.phase !== "ready") return;
    if (optionsState.persistAction !== "idle") return;
    if (optionsState.connTest.phase === "testing") return;

    var urlInput = qs("opt-daemon-url");
    if (urlInput) {
      optionsState.draft.daemonUrl = urlInput.value;
      optionsState.dirty = computeDirty(optionsState.persisted, optionsState.draft);
    }

    var cleanUrl = BS.normalizeDaemonUrl(optionsState.draft.daemonUrl);
    var seq = ++connTestSeqCounter;
    if (!cleanUrl) {
      optionsState.connTest = {
        phase: "error",
        reqSeq: seq,
        url: "",
        info: null,
        error: "",
        errorKey: "invalidDaemonUrl"
      };
      render();
      return;
    }

    optionsState.connTest = {
      phase: "testing",
      reqSeq: seq,
      url: cleanUrl,
      info: null,
      error: "",
      errorKey: null
    };
    render();

    BS.sendRuntimeMessage({ type: "CHECK_HEALTH", daemonUrl: cleanUrl }).then(function (res) {
      if (optionsState.phase !== "ready") return;
      if (optionsState.connTest.phase !== "testing") return;
      if (optionsState.connTest.reqSeq !== seq) return;
      if (BS.normalizeDaemonUrl(optionsState.draft.daemonUrl) !== cleanUrl) return;

      if (res && res.ok) {
        var d = res.data || {};
        var activeUrl = res.daemonUrl ? BS.normalizeDaemonUrl(res.daemonUrl) : cleanUrl;
        if (activeUrl && activeUrl !== cleanUrl) {
          optionsState.draft.daemonUrl = activeUrl;
          optionsState.persisted.daemonUrl = activeUrl;
          optionsState.dirty = computeDirty(optionsState.persisted, optionsState.draft);
        }
        optionsState.connTest = {
          phase: "ok",
          reqSeq: seq,
          url: activeUrl || cleanUrl,
          info: {
            version: d.version ? String(d.version) : "?",
            engine: d.engine ? String(d.engine) : "blood",
            port: d.port !== undefined && d.port !== null ? String(d.port) : ""
          },
          error: "",
          errorKey: null
        };
      } else {
        optionsState.connTest = {
          phase: "error",
          reqSeq: seq,
          url: cleanUrl,
          info: null,
          error: (res && res.error) ? String(res.error) : "offline",
          errorKey: null
        };
      }
      render();
      checkNativeHost();
    });
  }

  function syncDraftFromInputs() {
    if (optionsState.phase !== "ready") return;
    var urlInput = qs("opt-daemon-url");
    var connInput = qs("opt-connections");
    var fragInput = qs("opt-fragments");
    var tplInput = qs("opt-template");
    var scaleInput = qs("opt-popup-scale");
    if (urlInput) optionsState.draft.daemonUrl = urlInput.value;
    if (connInput) optionsState.draft.connections = connInput.value;
    if (fragInput) optionsState.draft.fragments = fragInput.value;
    if (tplInput) optionsState.draft.outputTemplate = tplInput.value;
    if (scaleInput) optionsState.draft.popupScale = BS.clampScale(Number(scaleInput.value) / 100);
    optionsState.dirty = computeDirty(optionsState.persisted, optionsState.draft);
  }

  function onSave(event) {
    event.preventDefault();
    if (optionsState.phase !== "ready") return;
    if (optionsState.persistAction !== "idle") return;
    if (optionsState.connTest.phase === "testing") return;

    syncDraftFromInputs();
    var cleanUrl = BS.normalizeDaemonUrl(optionsState.draft.daemonUrl);
    if (!cleanUrl) {
      optionsState.saveStatus = { key: "invalidDaemonUrl", kind: "error" };
      render();
      return;
    }

    var next = {
      daemonUrl: cleanUrl,
      autoStart: Boolean(optionsState.draft.autoStart),
      bleedCue: Boolean(optionsState.draft.bleedCue),
      popupScale: BS.clampScale(optionsState.draft.popupScale),
      preset: optionsState.draft.preset,
      connections: BS.clampInt(optionsState.draft.connections, 1, 16, BS.DEFAULT_CONFIG.connections),
      fragments: BS.clampInt(optionsState.draft.fragments, 1, 16, BS.DEFAULT_CONFIG.fragments),
      httpBackend: optionsState.draft.httpBackend,
      outputTemplate: optionsState.draft.outputTemplate.trim(),
      lang: optionsState.draft.lang,
      theme: optionsState.draft.theme
    };

    optionsState.persistAction = "saving";
    optionsState.saveStatus = null;
    render();

    BS.saveConfig(next).then(function (saved) {
      if (optionsState.phase !== "ready") return;
      var nextConnTest = optionsState.connTest;
      if (nextConnTest.phase !== "idle" && nextConnTest.url !== saved.daemonUrl) {
        connTestSeqCounter += 1;
        nextConnTest = makeIdleConnTest(connTestSeqCounter);
      }
      optionsState.persisted = cloneConfig(saved);
      optionsState.draft = draftFromConfig(saved);
      optionsState.dirty = false;
      optionsState.persistAction = "idle";
      optionsState.saveStatus = { key: "savedOk", kind: "ok" };
      optionsState.connTest = nextConnTest;
      render();
      checkNativeHost();
    });
  }

  function onReset() {
    if (optionsState.phase !== "ready") return;
    if (optionsState.persistAction !== "idle") return;
    if (optionsState.connTest.phase === "testing") return;

    connTestSeqCounter += 1;
    optionsState.persistAction = "resetting";
    optionsState.saveStatus = null;
    optionsState.connTest = makeIdleConnTest(connTestSeqCounter);
    render();

    var defaults = cloneConfig(BS.DEFAULT_CONFIG);
    BS.saveConfig(defaults).then(function (saved) {
      if (optionsState.phase !== "ready") return;
      connTestSeqCounter += 1;
      optionsState.persisted = cloneConfig(saved);
      optionsState.draft = draftFromConfig(saved);
      optionsState.dirty = false;
      optionsState.persistAction = "idle";
      optionsState.saveStatus = { key: "resetOk", kind: "ok" };
      optionsState.connTest = makeIdleConnTest(connTestSeqCounter);
      render();
      checkNativeHost();
    });
  }

  function bindEvents() {
    var form = qs("options-form");
    if (form) form.addEventListener("submit", onSave);

    var resetBtn = qs("reset-btn");
    if (resetBtn) resetBtn.addEventListener("click", onReset);

    var testBtn = qs("test-conn-btn");
    if (testBtn) testBtn.addEventListener("click", onTestConnection);

    var urlInput = qs("opt-daemon-url");
    if (urlInput) {
      urlInput.addEventListener("input", function () {
        updateDraftField("daemonUrl", urlInput.value);
      });
    }

    var connInput = qs("opt-connections");
    if (connInput) {
      connInput.addEventListener("input", function () {
        updateDraftField("connections", connInput.value);
      });
    }

    var fragInput = qs("opt-fragments");
    if (fragInput) {
      fragInput.addEventListener("input", function () {
        updateDraftField("fragments", fragInput.value);
      });
    }

    var tplInput = qs("opt-template");
    if (tplInput) {
      tplInput.addEventListener("input", function () {
        updateDraftField("outputTemplate", tplInput.value);
      });
    }

    var scaleInput = qs("opt-popup-scale");
    if (scaleInput) {
      scaleInput.addEventListener("input", function () {
        updateDraftField("popupScale", BS.clampScale(Number(scaleInput.value) / 100));
      });
    }

    var autoBtns = document.querySelectorAll("[data-autostart-btn]");
    for (var a = 0; a < autoBtns.length; a++) {
      autoBtns[a].addEventListener("click", function () {
        updateDraftField("autoStart", this.getAttribute("data-autostart-btn") === "on");
      });
    }

    var bleedBtns = document.querySelectorAll("[data-bleed-btn]");
    for (var b = 0; b < bleedBtns.length; b++) {
      bleedBtns[b].addEventListener("click", function () {
        updateDraftField("bleedCue", this.getAttribute("data-bleed-btn") === "on");
      });
    }

    var copySetupBtn = qs("opt-copy-setup-btn");
    if (copySetupBtn) {
      copySetupBtn.addEventListener("click", function () {
        if (optionsState.phase !== "ready") return;
        var cmd = BS.buildNativeSetupCommand(getRuntimeId());
        copySetupText(cmd).then(function () {
          setStatusEl("native-host-status", BS.t(optionsState.draft.lang, "setupCmdCopied"), "ok");
        }).catch(function () {
          setStatusEl("native-host-status", BS.t(optionsState.draft.lang, "copyError"), "error");
        });
      });
    }

    var presetBtns = document.querySelectorAll("[data-preset-btn]");
    for (var i = 0; i < presetBtns.length; i++) {
      presetBtns[i].addEventListener("click", function () {
        updateDraftField("preset", this.getAttribute("data-preset-btn"));
      });
    }

    var backendBtns = document.querySelectorAll("[data-backend-btn]");
    for (var j = 0; j < backendBtns.length; j++) {
      backendBtns[j].addEventListener("click", function () {
        updateDraftField("httpBackend", this.getAttribute("data-backend-btn"));
      });
    }

    var headerLangBtns = document.querySelectorAll("[data-lang-btn]");
    for (var k = 0; k < headerLangBtns.length; k++) {
      headerLangBtns[k].addEventListener("click", function () {
        applyLang(this.getAttribute("data-lang-btn"));
      });
    }

    var rowLangBtns = document.querySelectorAll("[data-opt-lang]");
    for (var m = 0; m < rowLangBtns.length; m++) {
      rowLangBtns[m].addEventListener("click", function () {
        applyLang(this.getAttribute("data-opt-lang"));
      });
    }

    var themeBtns = document.querySelectorAll("[data-opt-theme]");
    for (var n = 0; n < themeBtns.length; n++) {
      themeBtns[n].addEventListener("click", function () {
        applyTheme(this.getAttribute("data-opt-theme"));
      });
    }

    var themeToggle = qs("theme-toggle");
    if (themeToggle) {
      themeToggle.addEventListener("click", function () {
        if (optionsState.phase !== "ready") return;
        applyTheme(optionsState.draft.theme === "dark" ? "light" : "dark");
      });
    }
  }

  function init() {
    optionsState = { phase: "loading" };
    bindEvents();
    render();

    BS.loadConfig().then(function (loaded) {
      var persisted = cloneConfig(loaded);
      optionsState = {
        phase: "ready",
        persisted: persisted,
        draft: draftFromConfig(persisted),
        dirty: false,
        persistAction: "idle",
        saveStatus: null,
        connTest: makeIdleConnTest(connTestSeqCounter)
      };
      render();
      checkNativeHost();
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
