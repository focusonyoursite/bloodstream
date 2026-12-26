/* Shared Dark/Light theme and EN/NL/ZH UiPrefsStore for Bloodstream web surfaces. */
(function () {
  "use strict";

  var THEME_KEY = "bloodstream.theme";
  var LANG_KEY = "bloodstream.lang";
  var VALID_LANGS = ["en", "nl", "zh"];
  var VALID_THEMES = ["dark", "light"];
  var THEME_COLORS = {
    dark: "#07080b",
    light: "#f4f5f7"
  };

  function readStorage(key) {
    try {
      return window.localStorage.getItem(key);
    } catch (_) {
      return null;
    }
  }

  function writeStorage(key, value) {
    try {
      window.localStorage.setItem(key, value);
    } catch (_) {}
  }

  function queryParam(name) {
    try {
      return new URLSearchParams(window.location.search).get(name);
    } catch (_) {
      return null;
    }
  }

  function normalizeTheme(theme) {
    return VALID_THEMES.indexOf(theme) !== -1 ? theme : "dark";
  }

  function normalizeLang(lang) {
    return VALID_LANGS.indexOf(lang) !== -1 ? lang : "en";
  }

  function resolveInitialTheme() {
    var q = queryParam("theme");
    if (VALID_THEMES.indexOf(q) !== -1) return q;
    var s = readStorage(THEME_KEY);
    if (VALID_THEMES.indexOf(s) !== -1) return s;
    return "dark";
  }

  function resolveInitialLang() {
    var q = queryParam("lang");
    if (VALID_LANGS.indexOf(q) !== -1) return q;
    var s = readStorage(LANG_KEY);
    if (VALID_LANGS.indexOf(s) !== -1) return s;
    return "en";
  }

  function syncThemeMeta(theme) {
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute("content", THEME_COLORS[theme] || THEME_COLORS.dark);
    }
  }

  function syncRootAttributes(theme, lang) {
    var root = document.documentElement;
    if (!root) return;
    root.setAttribute("data-theme", theme);
    root.setAttribute("lang", lang === "zh" ? "zh-CN" : lang);
    root.setAttribute("data-lang", lang);
    syncThemeMeta(theme);
  }

  function syncThemeControls(theme) {
    syncThemeMeta(theme);
    var btns = document.querySelectorAll("[data-bs-theme-toggle]");
    for (var i = 0; i < btns.length; i++) {
      var btn = btns[i];
      btn.setAttribute("aria-pressed", theme === "light" ? "true" : "false");
      var sun = btn.querySelector(".bs-ico-sun");
      var moon = btn.querySelector(".bs-ico-moon");
      if (sun) sun.style.display = theme === "dark" ? "block" : "none";
      if (moon) moon.style.display = theme === "light" ? "block" : "none";
    }
  }

  function syncLangControls(lang) {
    var buttons = document.querySelectorAll("[data-bs-lang]");
    for (var i = 0; i < buttons.length; i++) {
      var b = buttons[i];
      var match = b.getAttribute("data-bs-lang") === lang;
      b.setAttribute("aria-pressed", match ? "true" : "false");
      b.classList.toggle("is-active", match);
    }
  }

  /* Explicit UiPrefsStore FSM:
   *   bootPhase: "PrePaint" | "Mounted"
   *   theme: "dark" | "light"
   *   lang: "en" | "nl" | "zh"
   */
  function createUiPrefsStore() {
    var state = {
      bootPhase: "PrePaint",
      theme: resolveInitialTheme(),
      lang: resolveInitialLang()
    };

    var changeListeners = [];
    var themeListeners = [];
    var langListeners = [];

    function snapshot() {
      return {
        bootPhase: state.bootPhase,
        theme: state.theme,
        lang: state.lang
      };
    }

    function addListener(list, fn) {
      if (typeof fn !== "function") {
        return function () {};
      }
      list.push(fn);
      var active = true;
      return function unsubscribe() {
        if (!active) return;
        active = false;
        var idx = list.indexOf(fn);
        if (idx !== -1) list.splice(idx, 1);
      };
    }

    function notify(detail) {
      var snap = snapshot();
      var currentChange = changeListeners.slice();
      for (var i = 0; i < currentChange.length; i++) {
        try {
          currentChange[i](snap, detail);
        } catch (_) {}
      }
      if (detail.themeChanged) {
        var currentTheme = themeListeners.slice();
        for (var j = 0; j < currentTheme.length; j++) {
          try {
            currentTheme[j](snap.theme, snap, detail);
          } catch (_) {}
        }
      }
      if (detail.langChanged) {
        var currentLang = langListeners.slice();
        for (var k = 0; k < currentLang.length; k++) {
          try {
            currentLang[k](snap.lang, snap, detail);
          } catch (_) {}
        }
      }
    }

    function setTheme(theme) {
      var prevTheme = state.theme;
      var nextTheme = normalizeTheme(theme);
      var changed = nextTheme !== prevTheme;
      state.theme = nextTheme;
      syncRootAttributes(state.theme, state.lang);
      if (state.bootPhase === "Mounted") {
        syncThemeControls(state.theme);
      }
      writeStorage(THEME_KEY, state.theme);
      if (!changed) return state.theme;

      var detail = {
        themeChanged: true,
        langChanged: false,
        reason: "theme",
        theme: state.theme,
        lang: state.lang,
        prevTheme: prevTheme,
        prevLang: state.lang
      };
      try {
        window.dispatchEvent(new CustomEvent("bs-theme-change", { detail: state.theme }));
      } catch (_) {}
      notify(detail);
      return state.theme;
    }

    function toggleTheme() {
      return setTheme(state.theme === "dark" ? "light" : "dark");
    }

    function setLang(lang) {
      var prevLang = state.lang;
      var nextLang = normalizeLang(lang);
      var changed = nextLang !== prevLang;
      state.lang = nextLang;
      syncRootAttributes(state.theme, state.lang);
      if (state.bootPhase === "Mounted") {
        syncLangControls(state.lang);
      }
      writeStorage(LANG_KEY, state.lang);
      if (!changed) return state.lang;

      var detail = {
        themeChanged: false,
        langChanged: true,
        reason: "lang",
        theme: state.theme,
        lang: state.lang,
        prevTheme: state.theme,
        prevLang: prevLang
      };
      notify(detail);
      return state.lang;
    }

    function mount() {
      if (state.bootPhase === "Mounted") return;
      state.bootPhase = "Mounted";
      syncRootAttributes(state.theme, state.lang);
      syncThemeControls(state.theme);
      syncLangControls(state.lang);

      var toggles = document.querySelectorAll("[data-bs-theme-toggle]");
      for (var i = 0; i < toggles.length; i++) {
        toggles[i].addEventListener("click", toggleTheme);
      }

      var langBtns = document.querySelectorAll("[data-bs-lang]");
      for (var j = 0; j < langBtns.length; j++) {
        langBtns[j].addEventListener("click", function () {
          setLang(this.getAttribute("data-bs-lang"));
        });
      }

      var header = document.querySelector(".bs-header");
      if (header) {
        var onScroll = function () {
          header.classList.toggle("is-scrolled", window.scrollY > 12);
        };
        onScroll();
        window.addEventListener("scroll", onScroll, { passive: true });
      }
    }

    // Pre-paint boot: sync root attributes AND meta[name="theme-color"] immediately.
    syncRootAttributes(state.theme, state.lang);

    return {
      getState: snapshot,
      getTheme: function () { return state.theme; },
      getLang: function () { return state.lang; },
      setTheme: setTheme,
      toggleTheme: toggleTheme,
      setLang: setLang,
      mount: mount,
      onChange: function (fn, opts) {
        var unsub = addListener(changeListeners, fn);
        if (opts && opts.immediate && typeof fn === "function") {
          try {
            fn(snapshot(), {
              themeChanged: true,
              langChanged: true,
              reason: "init",
              theme: state.theme,
              lang: state.lang,
              prevTheme: state.theme,
              prevLang: state.lang
            });
          } catch (_) {}
        }
        return unsub;
      },
      onThemeChange: function (fn) {
        return addListener(themeListeners, fn);
      },
      onLangChange: function (fn) {
        return addListener(langListeners, fn);
      }
    };
  }

  var store = createUiPrefsStore();

  function isPublicHttpsHost() {
    var proto = window.location.protocol;
    var host = (window.location.hostname || "").toLowerCase();
    if (proto !== "https:") return false;
    return host !== "localhost" && host !== "127.0.0.1" && host !== "::1" && host !== "[::1]";
  }

  function initVercelStats() {
    if (!isPublicHttpsHost() || !document.head) return;
    if (window.__bsVercelStatsInit) return;
    window.__bsVercelStatsInit = true;

    window.va = window.va || function () { (window.vaq = window.vaq || []).push(arguments); };
    window.si = window.si || function () { (window.siq = window.siq || []).push(arguments); };

    var srcs = ["/_vercel/insights/script.js", "/_vercel/speed-insights/script.js"];
    for (var i = 0; i < srcs.length; i++) {
      if (document.querySelector('script[src="' + srcs[i] + '"]')) continue;
      var s = document.createElement("script");
      s.defer = true;
      s.src = srcs[i];
      document.head.appendChild(s);
    }
  }

  initVercelStats();

  window.BloodstreamUI = {
    getState: store.getState,
    getTheme: store.getTheme,
    getLang: store.getLang,
    setTheme: store.setTheme,
    toggleTheme: store.toggleTheme,
    setLang: store.setLang,
    onChange: store.onChange,
    onThemeChange: store.onThemeChange,
    onLangChange: store.onLangChange,
    translateDom: function (dict) {
      var lang = store.getLang();
      var pack = dict[lang] || dict.en || {};
      var fallback = dict.en || {};
      var nodes = document.querySelectorAll("[data-i18n]");
      for (var i = 0; i < nodes.length; i++) {
        var el = nodes[i];
        var k = el.getAttribute("data-i18n");
        var v = pack[k] != null ? pack[k] : fallback[k];
        if (v != null) el.textContent = v;
      }
      var ph = document.querySelectorAll("[data-i18n-placeholder]");
      for (var j = 0; j < ph.length; j++) {
        var p = ph[j];
        var pk = p.getAttribute("data-i18n-placeholder");
        var pv = pack[pk] != null ? pack[pk] : fallback[pk];
        if (pv != null) p.setAttribute("placeholder", pv);
      }
      var ti = document.querySelectorAll("[data-i18n-title]");
      for (var m = 0; m < ti.length; m++) {
        var t = ti[m];
        var tk = t.getAttribute("data-i18n-title");
        var tv = pack[tk] != null ? pack[tk] : fallback[tk];
        if (tv != null) t.setAttribute("title", tv);
      }
      var ar = document.querySelectorAll("[data-i18n-aria]");
      for (var n = 0; n < ar.length; n++) {
        var a = ar[n];
        var ak = a.getAttribute("data-i18n-aria");
        var av = pack[ak] != null ? pack[ak] : fallback[ak];
        if (av != null) a.setAttribute("aria-label", av);
      }
    },
    svgInkDefs: function () {
      return '<svg width="0" height="0" style="position:absolute" aria-hidden="true">' +
        '<filter id="bs-ink" x="-6%" y="-6%" width="112%" height="112%" color-interpolation-filters="sRGB">' +
        '<feTurbulence type="fractalNoise" baseFrequency="0.025 0.032" numOctaves="2" seed="3" result="n"/>' +
        '<feDisplacementMap in="SourceGraphic" in2="n" scale="1.9" xChannelSelector="R" yChannelSelector="G"/>' +
        '</filter>' +
        '<filter id="bs-stamp-ink" x="-12%" y="-25%" width="124%" height="150%" color-interpolation-filters="sRGB">' +
        '<feTurbulence type="fractalNoise" baseFrequency="0.055 0.085" numOctaves="2" seed="7" result="n"/>' +
        '<feDisplacementMap in="SourceGraphic" in2="n" scale="3.2" xChannelSelector="R" yChannelSelector="G"/>' +
        '</filter>' +
        '</svg>';
    }
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", store.mount);
  } else {
    store.mount();
  }
})();
