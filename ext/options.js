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

  function qs(id) {
    return document.getElementById(id);
  }

  function cloneConfig(c) {
    return Object.assign({}, BS.DEFAULT_CONFIG, c || {});
  }

  function draftFromConfig(c) {
    return {
      daemonUrl: c.daemonUrl,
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
      setDisabledById("test-conn-btn", true);
      setDisabledById("save-btn", true);
      setDisabledById("reset-btn", true);
      setDisabledById("theme-toggle", true);
      setDisabledList("[data-preset-btn]", true);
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
    if (urlInput && urlInput.value !== draft.daemonUrl) urlInput.value = draft.daemonUrl;
    if (connInput && connInput.value !== draft.connections) connInput.value = draft.connections;
    if (fragInput && fragInput.value !== draft.fragments) fragInput.value = draft.fragments;
    if (tplInput && tplInput.value !== draft.outputTemplate) tplInput.value = draft.outputTemplate;

    updateSegmented("data-preset-btn", draft.preset);
    updateSegmented("data-backend-btn", draft.httpBackend);
    updateSegmented("data-lang-btn", lang);
    updateSegmented("data-opt-lang", lang);
    updateSegmented("data-opt-theme", theme);

    setDisabledById("opt-daemon-url", formDisabled);
    setDisabledById("opt-connections", formDisabled);
    setDisabledById("opt-fragments", formDisabled);
    setDisabledById("opt-template", formDisabled);
    setDisabledById("test-conn-btn", formDisabled);
    setDisabledById("save-btn", formDisabled);
    setDisabledById("reset-btn", formDisabled);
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
        optionsState.connTest = {
          phase: "ok",
          reqSeq: seq,
          url: cleanUrl,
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
    });
  }

  function syncDraftFromInputs() {
    if (optionsState.phase !== "ready") return;
    var urlInput = qs("opt-daemon-url");
    var connInput = qs("opt-connections");
    var fragInput = qs("opt-fragments");
    var tplInput = qs("opt-template");
    if (urlInput) optionsState.draft.daemonUrl = urlInput.value;
    if (connInput) optionsState.draft.connections = connInput.value;
    if (fragInput) optionsState.draft.fragments = fragInput.value;
    if (tplInput) optionsState.draft.outputTemplate = tplInput.value;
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
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
