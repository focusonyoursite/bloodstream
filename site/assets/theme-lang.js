/* Shared Dark/Light theme and EN/NL/ZH state manager for Bloodstream web surfaces. */
(function () {
  var THEME_KEY = "bloodstream.theme";
  var LANG_KEY = "bloodstream.lang";
  var VALID_LANGS = ["en", "nl", "zh"];
  var VALID_THEMES = ["dark", "light"];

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

  function initialTheme() {
    var q = queryParam("theme");
    if (VALID_THEMES.indexOf(q) !== -1) return q;
    var s = readStorage(THEME_KEY);
    if (VALID_THEMES.indexOf(s) !== -1) return s;
    return "dark";
  }

  function initialLang() {
    var q = queryParam("lang");
    if (VALID_LANGS.indexOf(q) !== -1) return q;
    var s = readStorage(LANG_KEY);
    if (VALID_LANGS.indexOf(s) !== -1) return s;
    return "en";
  }

  function applyTheme(theme) {
    var t = VALID_THEMES.indexOf(theme) !== -1 ? theme : "dark";
    document.documentElement.setAttribute("data-theme", t);
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute("content", t === "dark" ? "#07080b" : "#f4f5f7");
    }
    var btns = document.querySelectorAll("[data-bs-theme-toggle]");
    for (var i = 0; i < btns.length; i++) {
      var btn = btns[i];
      btn.setAttribute("aria-pressed", t === "light" ? "true" : "false");
      btn.setAttribute("title", t === "dark" ? "Light theme" : "Dark theme");
      var sun = btn.querySelector(".bs-ico-sun");
      var moon = btn.querySelector(".bs-ico-moon");
      if (sun) sun.style.display = t === "dark" ? "block" : "none";
      if (moon) moon.style.display = t === "light" ? "block" : "none";
    }
    return t;
  }

  function applyLang(lang) {
    var l = VALID_LANGS.indexOf(lang) !== -1 ? lang : "en";
    document.documentElement.setAttribute("lang", l === "zh" ? "zh-CN" : l);
    document.documentElement.setAttribute("data-lang", l);
    var buttons = document.querySelectorAll("[data-bs-lang]");
    for (var i = 0; i < buttons.length; i++) {
      var b = buttons[i];
      var match = b.getAttribute("data-bs-lang") === l;
      b.setAttribute("aria-pressed", match ? "true" : "false");
      if (match) b.classList.add("is-active");
      else b.classList.remove("is-active");
    }
    return l;
  }

  var state = {
    theme: initialTheme(),
    lang: initialLang()
  };

  // Apply before first paint
  document.documentElement.setAttribute("data-theme", state.theme);
  document.documentElement.setAttribute("lang", state.lang === "zh" ? "zh-CN" : state.lang);
  document.documentElement.setAttribute("data-lang", state.lang);

  var listeners = [];

  function emit() {
    for (var i = 0; i < listeners.length; i++) {
      try {
        listeners[i](state.lang, state.theme);
      } catch (_) {}
    }
  }

  function setTheme(theme) {
    state.theme = applyTheme(theme);
    writeStorage(THEME_KEY, state.theme);
    try {
      window.dispatchEvent(new CustomEvent("bs-theme-change", { detail: state.theme }));
    } catch (_) {}
    emit();
  }

  function toggleTheme() {
    setTheme(state.theme === "dark" ? "light" : "dark");
  }

  function setLang(lang) {
    state.lang = applyLang(lang);
    writeStorage(LANG_KEY, state.lang);
    emit();
  }

  function bindControls() {
    applyTheme(state.theme);
    applyLang(state.lang);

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
        if (window.scrollY > 12) header.classList.add("is-scrolled");
        else header.classList.remove("is-scrolled");
      };
      onScroll();
      window.addEventListener("scroll", onScroll, { passive: true });
    }
  }

  window.BloodstreamUI = {
    getTheme: function () { return state.theme; },
    getLang: function () { return state.lang; },
    setTheme: setTheme,
    toggleTheme: toggleTheme,
    setLang: setLang,
    onChange: function (fn) {
      listeners.push(fn);
    },
    translateDom: function (dict) {
      var pack = dict[state.lang] || dict.en || {};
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
    document.addEventListener("DOMContentLoaded", bindControls);
  } else {
    bindControls();
  }
})();
