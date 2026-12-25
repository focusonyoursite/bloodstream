/* Bloodstream extension options page controller. */
(function () {
  "use strict";

  var BS = window.BloodstreamI18n;
  var cfg = Object.assign({}, BS.DEFAULT_CONFIG);

  function qs(id) {
    return document.getElementById(id);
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

  function setStatus(id, text, kind) {
    var el = qs(id);
    if (!el) return;
    el.textContent = text || "";
    el.className = "bs-status-line" + (kind ? " is-" + kind : "");
  }

  function syncForm() {
    var urlInput = qs("opt-daemon-url");
    var connInput = qs("opt-connections");
    var fragInput = qs("opt-fragments");
    var tplInput = qs("opt-template");
    if (urlInput) urlInput.value = cfg.daemonUrl;
    if (connInput) connInput.value = String(cfg.connections);
    if (fragInput) fragInput.value = String(cfg.fragments);
    if (tplInput) tplInput.value = cfg.outputTemplate;

    updateSegmented("data-preset-btn", cfg.preset);
    updateSegmented("data-backend-btn", cfg.httpBackend);
    updateSegmented("data-lang-btn", cfg.lang);
    updateSegmented("data-opt-lang", cfg.lang);
    updateSegmented("data-opt-theme", cfg.theme);
    BS.applyTranslations(cfg.lang);
    BS.applyTheme(cfg.theme, cfg.lang);
  }

  function applyLang(lang) {
    cfg.lang = lang;
    BS.applyTranslations(lang);
    BS.applyTheme(cfg.theme, lang);
    updateSegmented("data-lang-btn", lang);
    updateSegmented("data-opt-lang", lang);
    BS.saveConfig({ lang: lang });
  }

  function applyTheme(theme) {
    cfg.theme = theme;
    BS.applyTheme(theme, cfg.lang);
    updateSegmented("data-opt-theme", theme);
    BS.saveConfig({ theme: theme });
  }

  function onTestConnection() {
    var urlInput = qs("opt-daemon-url");
    var cleanUrl = BS.normalizeDaemonUrl(urlInput ? urlInput.value : "");
    if (!cleanUrl) {
      setStatus("conn-status", BS.t(cfg.lang, "invalidDaemonUrl"), "error");
      return;
    }
    setStatus("conn-status", BS.t(cfg.lang, "statusChecking"), "");
    BS.sendRuntimeMessage({ type: "CHECK_HEALTH", daemonUrl: cleanUrl }).then(function (res) {
      if (res && res.ok) {
        var d = res.data || {};
        setStatus(
          "conn-status",
          BS.t(cfg.lang, "connOk", {
            version: d.version || "?",
            engine: d.engine || "blood",
            port: d.port || ""
          }),
          "ok"
        );
      } else {
        setStatus(
          "conn-status",
          BS.t(cfg.lang, "connFail", { error: (res && res.error) || "offline" }),
          "error"
        );
      }
    });
  }

  function onSave(event) {
    event.preventDefault();
    var urlInput = qs("opt-daemon-url");
    var cleanUrl = BS.normalizeDaemonUrl(urlInput ? urlInput.value : "");
    if (!cleanUrl) {
      setStatus("save-status", BS.t(cfg.lang, "invalidDaemonUrl"), "error");
      return;
    }

    var connInput = qs("opt-connections");
    var fragInput = qs("opt-fragments");
    var tplInput = qs("opt-template");

    var next = {
      daemonUrl: cleanUrl,
      preset: cfg.preset,
      connections: BS.clampInt(connInput ? connInput.value : 8, 1, 16, 8),
      fragments: BS.clampInt(fragInput ? fragInput.value : 8, 1, 16, 8),
      httpBackend: cfg.httpBackend,
      outputTemplate: tplInput ? tplInput.value.trim() : "",
      lang: cfg.lang,
      theme: cfg.theme
    };

    BS.saveConfig(next).then(function (saved) {
      cfg = saved;
      syncForm();
      setStatus("save-status", BS.t(cfg.lang, "savedOk"), "ok");
    });
  }

  function onReset() {
    var defaults = Object.assign({}, BS.DEFAULT_CONFIG);
    BS.saveConfig(defaults).then(function (saved) {
      cfg = saved;
      syncForm();
      setStatus("conn-status", "", "");
      setStatus("save-status", BS.t(cfg.lang, "resetOk"), "ok");
    });
  }

  function bindEvents() {
    var form = qs("options-form");
    if (form) form.addEventListener("submit", onSave);

    var resetBtn = qs("reset-btn");
    if (resetBtn) resetBtn.addEventListener("click", onReset);

    var testBtn = qs("test-conn-btn");
    if (testBtn) testBtn.addEventListener("click", onTestConnection);

    var presetBtns = document.querySelectorAll("[data-preset-btn]");
    for (var i = 0; i < presetBtns.length; i++) {
      presetBtns[i].addEventListener("click", function () {
        cfg.preset = this.getAttribute("data-preset-btn");
        updateSegmented("data-preset-btn", cfg.preset);
      });
    }

    var backendBtns = document.querySelectorAll("[data-backend-btn]");
    for (var j = 0; j < backendBtns.length; j++) {
      backendBtns[j].addEventListener("click", function () {
        cfg.httpBackend = this.getAttribute("data-backend-btn");
        updateSegmented("data-backend-btn", cfg.httpBackend);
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
        applyTheme(cfg.theme === "dark" ? "light" : "dark");
      });
    }
  }

  function init() {
    BS.loadConfig().then(function (loaded) {
      cfg = loaded;
      syncForm();
      bindEvents();
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
