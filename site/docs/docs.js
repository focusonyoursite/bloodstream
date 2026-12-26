/* Interactive widgets & navigation for Bloodstream documentation portal. */
(function () {
  "use strict";

  var I18N = window.BloodstreamDocsI18n;
  var BUI = window.BloodstreamUI;

  function lang() {
    return BUI ? BUI.getLang() : "en";
  }

  function t(key) {
    var l = lang();
    var pack = I18N.ui[l] || I18N.ui.en;
    return pack[key] != null ? pack[key] : (I18N.ui.en[key] || key);
  }

  function escapeText(el, str) {
    el.textContent = str;
  }

  function clearEl(el) {
    while (el.firstChild) el.removeChild(el.firstChild);
  }

  function makeEl(tag, cls, text) {
    var node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text != null) node.textContent = text;
    return node;
  }

  function createMediaQuery(query) {
    try {
      return window.matchMedia ? window.matchMedia(query) : null;
    } catch (_) {
      return null;
    }
  }

  function subscribeMediaQuery(mql, fn) {
    if (!mql) return;
    if (mql.addEventListener) mql.addEventListener("change", fn);
    else if (mql.addListener) mql.addListener(fn);
  }

  /* Inject ink SVG displacement defs */
  var defsHost = document.getElementById("bs-svg-defs");
  if (defsHost && BUI && BUI.svgInkDefs) {
    defsHost.innerHTML = BUI.svgInkDefs();
  }

  /* --------------------------------------------------------------------------
   * 0. Copy-to-Clipboard Feedback FSM (WEB-8)
   *    WeakMap<Element, CopyState>
   *    CopyState: Idle | Copying | Copied{timerId} | Failed{timerId}
   * -------------------------------------------------------------------------- */
  var copyStates = new WeakMap();

  function getCopyState(btn) {
    return copyStates.get(btn) || { kind: "Idle" };
  }

  function clearCopyTimer(btn) {
    var st = copyStates.get(btn);
    if (st && st.timerId) {
      clearTimeout(st.timerId);
    }
  }

  function renderCopyBtn(btn) {
    if (!btn) return;
    var st = getCopyState(btn);
    if (st.kind === "Copied") {
      btn.textContent = t("copied");
      btn.classList.add("is-copied");
      btn.setAttribute("data-copy-state", "copied");
    } else if (st.kind === "Failed") {
      btn.textContent = t("copy_failed");
      btn.classList.remove("is-copied");
      btn.setAttribute("data-copy-state", "failed");
    } else {
      btn.textContent = t("copy");
      btn.classList.remove("is-copied");
      btn.removeAttribute("data-copy-state");
    }
  }

  function setCopyState(btn, nextState) {
    if (!btn) return;
    clearCopyTimer(btn);
    copyStates.set(btn, nextState);
    renderCopyBtn(btn);
  }

  function renderAllCopyButtons() {
    var btns = document.querySelectorAll("[data-copy-target]");
    for (var i = 0; i < btns.length; i++) {
      renderCopyBtn(btns[i]);
    }
  }

  function fallbackExecCopy(text) {
    try {
      var ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      var ok = document.execCommand("copy") === true;
      document.body.removeChild(ta);
      return ok;
    } catch (_) {
      return false;
    }
  }

  function writeClipboard(text) {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      return navigator.clipboard.writeText(text).then(
        function () { return true; },
        function () { return fallbackExecCopy(text); }
      );
    }
    return Promise.resolve(fallbackExecCopy(text));
  }

  function copyText(text, btn) {
    setCopyState(btn, { kind: "Copying" });
    writeClipboard(text).then(function (ok) {
      var timerId = setTimeout(function () {
        setCopyState(btn, { kind: "Idle" });
      }, 1400);
      setCopyState(btn, ok
        ? { kind: "Copied", timerId: timerId }
        : { kind: "Failed", timerId: timerId });
    });
  }

  document.addEventListener("click", function (ev) {
    var btn = ev.target.closest("[data-copy-target]");
    if (!btn) return;
    var target = document.getElementById(btn.getAttribute("data-copy-target"));
    if (!target) return;
    copyText(target.textContent || "", btn);
  });

  /* --------------------------------------------------------------------------
   * 1. Mobile Sidebar Drawer FSM (WEB-9)
   *    DrawerState: "DesktopDocked" | "MobileClosed" | "MobileOpen"
   *    Driven by matchMedia("(max-width: 900px)") with sidebar.inert & focus restoration.
   * -------------------------------------------------------------------------- */
  var sidebar = document.getElementById("docs-sidebar");
  var backdrop = document.getElementById("docs-backdrop");
  var openBtn = document.getElementById("docs-drawer-toggle");
  var closeBtn = document.getElementById("docs-drawer-close");
  var drawerMql = createMediaQuery("(max-width: 900px)");

  function isMobileViewport() {
    return drawerMql ? Boolean(drawerMql.matches) : window.innerWidth <= 900;
  }

  var drawerState = isMobileViewport() ? "MobileClosed" : "DesktopDocked";

  function renderDrawer() {
    if (!sidebar || !backdrop || !openBtn) return;
    if (drawerState === "DesktopDocked") {
      sidebar.classList.remove("is-open");
      sidebar.inert = false;
      backdrop.hidden = true;
      openBtn.setAttribute("aria-expanded", "false");
    } else if (drawerState === "MobileOpen") {
      sidebar.classList.add("is-open");
      sidebar.inert = false;
      backdrop.hidden = false;
      openBtn.setAttribute("aria-expanded", "true");
    } else {
      sidebar.classList.remove("is-open");
      sidebar.inert = true;
      backdrop.hidden = true;
      openBtn.setAttribute("aria-expanded", "false");
    }
  }

  function openMobileDrawer() {
    if (drawerState !== "MobileClosed") return;
    drawerState = "MobileOpen";
    renderDrawer();
    if (closeBtn) closeBtn.focus();
  }

  function closeMobileDrawer(restoreFocus) {
    if (drawerState !== "MobileOpen") return;
    drawerState = "MobileClosed";
    renderDrawer();
    if (restoreFocus && openBtn) openBtn.focus();
  }

  function syncDrawerViewport(isMobile) {
    if (isMobile) {
      if (drawerState === "DesktopDocked") {
        drawerState = "MobileClosed";
      }
    } else {
      drawerState = "DesktopDocked";
    }
    renderDrawer();
  }

  renderDrawer();

  if (openBtn) {
    openBtn.addEventListener("click", function () {
      if (drawerState === "MobileOpen") closeMobileDrawer(true);
      else if (drawerState === "MobileClosed") openMobileDrawer();
    });
  }
  if (closeBtn) {
    closeBtn.addEventListener("click", function () {
      closeMobileDrawer(true);
    });
  }
  if (backdrop) {
    backdrop.addEventListener("click", function () {
      closeMobileDrawer(true);
    });
  }
  document.addEventListener("keydown", function (ev) {
    if (ev.key === "Escape" && drawerState === "MobileOpen") {
      closeMobileDrawer(true);
    }
  });
  if (drawerMql) {
    subscribeMediaQuery(drawerMql, function (ev) {
      syncDrawerViewport(Boolean(ev.matches));
    });
  } else {
    window.addEventListener("resize", function () {
      syncDrawerViewport(window.innerWidth <= 900);
    });
  }

  var tocLinks = Array.prototype.slice.call(document.querySelectorAll(".docs-toc a[data-section]"));
  tocLinks.forEach(function (link) {
    link.addEventListener("click", function () {
      if (drawerState === "MobileOpen") closeMobileDrawer(false);
    });
  });

  /* Scroll-spy for sticky TOC */
  function setActiveToc(id) {
    tocLinks.forEach(function (a) {
      a.classList.toggle("is-active", a.getAttribute("data-section") === id);
    });
  }
  setActiveToc("quick-start");

  if ("IntersectionObserver" in window) {
    var sections = Array.prototype.slice.call(document.querySelectorAll(".docs-section[id]"));
    var spy = new IntersectionObserver(function (entries) {
      var visible = entries.filter(function (e) { return e.isIntersecting; });
      if (!visible.length) return;
      visible.sort(function (a, b) { return a.boundingClientRect.top - b.boundingClientRect.top; });
      setActiveToc(visible[0].target.id);
    }, { rootMargin: "-72px 0px -65% 0px", threshold: 0 });
    sections.forEach(function (s) { spy.observe(s); });
  }

  /* --------------------------------------------------------------------------
   * 2. Live Command Builder FSM (WEB-6) + Filterable CLI Table
   *    BuilderMode:
   *      { kind: "Video", preset: "best"|"1080p"|"720p", subs: bool, meta: bool, chapters: bool }
   *    | { kind: "Audio", codec: "best"|"mp3"|"opus", meta: bool, chapters: bool }
   * -------------------------------------------------------------------------- */
  var cbPresetsBox = document.getElementById("cb-presets");
  var cbBackendBox = document.getElementById("cb-backend");
  var cbUrl = document.getElementById("cb-url");
  var cbConn = document.getElementById("cb-connections");
  var cbConnVal = document.getElementById("cb-connections-val");
  var cbFrag = document.getElementById("cb-fragments");
  var cbFragVal = document.getElementById("cb-fragments-val");
  var cbAudio = document.getElementById("cb-audio");
  var cbSubs = document.getElementById("cb-subs");
  var cbMeta = document.getElementById("cb-meta");
  var cbChapters = document.getElementById("cb-chapters");
  var cbOutput = document.getElementById("cb-output");

  var builderState = {
    mode: {
      kind: "Video",
      preset: "best",
      subs: Boolean(cbSubs && cbSubs.checked),
      meta: cbMeta ? Boolean(cbMeta.checked) : true,
      chapters: Boolean(cbChapters && cbChapters.checked)
    },
    savedVideoSubs: Boolean(cbSubs && cbSubs.checked),
    backend: "auto"
  };

  function shellQuote(s) {
    if (/^[a-zA-Z0-9_./:@%+=-]+$/.test(s)) return s;
    return '"' + s.replace(/\\/g, "\\\\").replace(/"/g, '\\"') + '"';
  }

  function syncSegmentedButtons(box, attr, activeValue) {
    if (!box) return;
    Array.prototype.forEach.call(box.querySelectorAll("button[" + attr + "]"), function (btn) {
      var active = btn.getAttribute(attr) === activeValue;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-pressed", active ? "true" : "false");
    });
  }

  function renderCommandBuilder() {
    if (!cbOutput) return;
    var mode = builderState.mode;
    var activePreset = mode.kind === "Video" ? mode.preset : mode.codec;

    syncSegmentedButtons(cbPresetsBox, "data-preset", activePreset);
    syncSegmentedButtons(cbBackendBox, "data-backend", builderState.backend);

    if (cbAudio) cbAudio.checked = mode.kind === "Audio";
    if (cbSubs) {
      var disableSubs = mode.kind === "Audio";
      cbSubs.disabled = disableSubs;
      cbSubs.checked = mode.kind === "Video" ? mode.subs : false;
      var subsLabel = cbSubs.closest(".docs-switch");
      if (subsLabel) {
        subsLabel.setAttribute("aria-disabled", disableSubs ? "true" : "false");
        subsLabel.style.opacity = disableSubs ? "0.48" : "";
        subsLabel.style.cursor = disableSubs ? "not-allowed" : "";
      }
    }
    if (cbMeta) cbMeta.checked = mode.meta;
    if (cbChapters) cbChapters.checked = mode.chapters;

    var conn = parseInt(cbConn && cbConn.value, 10) || 4;
    var frag = parseInt(cbFrag && cbFrag.value, 10) || 8;
    if (cbConnVal) cbConnVal.textContent = String(conn);
    if (cbFragVal) cbFragVal.textContent = String(frag);

    var parts = [{ cls: "tk-k", text: "bloodstream" }];

    if (mode.kind === "Video") {
      if (mode.preset === "best") {
        parts.push({ cls: "tk-t", text: "-f" }, { cls: "tk-s", text: '"bv*+ba/b"' });
      } else if (mode.preset === "1080p") {
        parts.push({ cls: "tk-t", text: "-f" }, { cls: "tk-s", text: '"bv*[height<=1080][ext=mp4]+ba/b"' });
        parts.push({ cls: "tk-t", text: "--merge-output-format" }, { cls: "tk-f", text: "mp4" });
      } else if (mode.preset === "720p") {
        parts.push({ cls: "tk-t", text: "-f" }, { cls: "tk-s", text: '"bv*[height<=720][ext=mp4]+ba/b"' });
        parts.push({ cls: "tk-t", text: "--merge-output-format" }, { cls: "tk-f", text: "mp4" });
      }
    } else {
      parts.push({ cls: "tk-t", text: "-f" }, { cls: "tk-s", text: '"bestaudio/best"' });
      parts.push({ cls: "tk-t", text: "-x" });
      if (mode.codec === "mp3" || mode.codec === "opus") {
        parts.push({ cls: "tk-t", text: "--audio-format" }, { cls: "tk-f", text: mode.codec });
      }
    }

    parts.push({ cls: "tk-t", text: "--connections" }, { cls: "tk-n", text: String(conn) });
    parts.push({ cls: "tk-t", text: "-N" }, { cls: "tk-n", text: String(frag) });

    if (builderState.backend !== "auto") {
      parts.push({ cls: "tk-t", text: "--http-backend" }, { cls: "tk-f", text: builderState.backend });
    }
    if (mode.kind === "Video" && mode.subs) {
      parts.push({ cls: "tk-t", text: "--write-subs" }, { cls: "tk-t", text: "--embed-subs" });
    }
    if (mode.meta) {
      parts.push({ cls: "tk-t", text: "--embed-metadata" });
    }
    if (mode.chapters) {
      parts.push({ cls: "tk-t", text: "--embed-chapters" });
    }

    var rawUrl = (cbUrl && cbUrl.value || "").trim() || "https://example.com/watch";
    parts.push({ cls: "tk-s", text: shellQuote(rawUrl) });

    clearEl(cbOutput);
    parts.forEach(function (tok, idx) {
      if (idx > 0) cbOutput.appendChild(document.createTextNode(" "));
      cbOutput.appendChild(makeEl("span", tok.cls, tok.text));
    });
  }

  if (cbPresetsBox) {
    cbPresetsBox.addEventListener("click", function (ev) {
      var btn = ev.target.closest("button[data-preset]");
      if (!btn) return;
      var val = btn.getAttribute("data-preset");
      var prev = builderState.mode;
      if (val === "mp3" || val === "opus") {
        if (prev.kind === "Video") builderState.savedVideoSubs = prev.subs;
        builderState.mode = {
          kind: "Audio",
          codec: val,
          meta: prev.meta,
          chapters: prev.chapters
        };
      } else {
        var preset = (val === "1080p" || val === "720p") ? val : "best";
        builderState.mode = {
          kind: "Video",
          preset: preset,
          subs: prev.kind === "Video" ? prev.subs : builderState.savedVideoSubs,
          meta: prev.meta,
          chapters: prev.chapters
        };
      }
      renderCommandBuilder();
    });
  }

  if (cbBackendBox) {
    cbBackendBox.addEventListener("click", function (ev) {
      var btn = ev.target.closest("button[data-backend]");
      if (!btn) return;
      var val = btn.getAttribute("data-backend");
      builderState.backend = (val === "blood" || val === "curl") ? val : "auto";
      renderCommandBuilder();
    });
  }

  if (cbAudio) {
    cbAudio.addEventListener("change", function () {
      var prev = builderState.mode;
      if (cbAudio.checked) {
        if (prev.kind === "Video") builderState.savedVideoSubs = prev.subs;
        builderState.mode = {
          kind: "Audio",
          codec: prev.kind === "Audio" ? prev.codec : "best",
          meta: prev.meta,
          chapters: prev.chapters
        };
      } else {
        builderState.mode = {
          kind: "Video",
          preset: prev.kind === "Video" ? prev.preset : "best",
          subs: builderState.savedVideoSubs,
          meta: prev.meta,
          chapters: prev.chapters
        };
      }
      renderCommandBuilder();
    });
  }

  if (cbSubs) {
    cbSubs.addEventListener("change", function () {
      if (builderState.mode.kind !== "Video") return;
      builderState.mode.subs = Boolean(cbSubs.checked);
      builderState.savedVideoSubs = builderState.mode.subs;
      renderCommandBuilder();
    });
  }

  if (cbMeta) {
    cbMeta.addEventListener("change", function () {
      builderState.mode.meta = Boolean(cbMeta.checked);
      renderCommandBuilder();
    });
  }

  if (cbChapters) {
    cbChapters.addEventListener("change", function () {
      builderState.mode.chapters = Boolean(cbChapters.checked);
      renderCommandBuilder();
    });
  }

  [cbUrl, cbConn, cbFrag].forEach(function (el) {
    if (!el) return;
    el.addEventListener("input", renderCommandBuilder);
    el.addEventListener("change", renderCommandBuilder);
  });

  /* CLI flag table */
  var cliCat = "all";
  var cliSearch = document.getElementById("cli-search");
  var cliBody = document.getElementById("cli-flags-body");
  var cliEmpty = document.getElementById("cli-flags-empty");
  var catLabels = {
    format: "cat_format",
    output: "cat_output",
    network: "cat_network",
    auth: "cat_auth",
    subs: "cat_subs",
    server: "cat_server",
    general: "cat_general"
  };

  function renderCliTable() {
    if (!cliBody) return;
    var q = (cliSearch && cliSearch.value || "").trim().toLowerCase();
    var l = lang();
    var count = 0;
    clearEl(cliBody);
    I18N.flags.forEach(function (row) {
      if (cliCat !== "all" && row.cat !== cliCat) return;
      var desc = row[l] || row.en;
      if (q && row.flag.toLowerCase().indexOf(q) === -1 && desc.toLowerCase().indexOf(q) === -1 && row.cat.toLowerCase().indexOf(q) === -1) {
        return;
      }
      var tr = document.createElement("tr");
      var catText = catLabels[row.cat] ? t(catLabels[row.cat]) : row.cat;
      tr.appendChild(makeEl("td", "", row.flag));
      tr.appendChild(makeEl("td", "", catText));
      tr.appendChild(makeEl("td", "", desc));
      cliBody.appendChild(tr);
      count++;
    });
    if (cliEmpty) cliEmpty.hidden = count > 0;
  }

  var catTabs = document.getElementById("cli-cat-tabs");
  if (catTabs) {
    catTabs.addEventListener("click", function (ev) {
      var btn = ev.target.closest("button[data-cat]");
      if (!btn) return;
      cliCat = btn.getAttribute("data-cat");
      Array.prototype.forEach.call(catTabs.querySelectorAll("button"), function (b) {
        var active = b === btn;
        b.classList.toggle("is-active", active);
        b.setAttribute("aria-selected", active ? "true" : "false");
      });
      renderCliTable();
    });
  }
  if (cliSearch) cliSearch.addEventListener("input", renderCliTable);

  /* --------------------------------------------------------------------------
   * 3. Format Selector DSL Sandbox (WEB-10 + BC-8 parity with pkg/cli/format_select.blood)
   *    FilterPredicate:
   *      { kind: "Truthy",  field, allowMissing }
   *    | { kind: "NumCmp",  field, op, rhs, allowMissing }
   *    | { kind: "StrCmp",  field, op, rhs, allowMissing }
   *    | { kind: "BoolCmp", field, equals, rhs }
   *    EvalResult:
   *      Empty | ParseError{message} | NoMatch{raw} | Single{...} | Merge{...}
   *    RowStatus:
   *      "DrmRefused" | "SelectedPrimary" | "SelectedAudio" | "Matched" | "Skipped"
   * -------------------------------------------------------------------------- */
  var SAMPLE_FORMATS = [
    { format_id: "401", ext: "mp4", width: 3840, height: 2160, fps: 60, vcodec: "av01.0.13M.08", acodec: "none", protocol: "https", tbr: 14200, vbr: 14200, abr: 0, asr: 0, filesize: 440401920, filesize_approx: 0, language: "", format_note: "2160p60", quality: 10, preference: 0, is_drm: false, has_video: true, has_audio: false, url: "" },
    { format_id: "313", ext: "webm", width: 3840, height: 2160, fps: 30, vcodec: "vp9", acodec: "none", protocol: "https", tbr: 12800, vbr: 12800, abr: 0, asr: 0, filesize: 396361728, filesize_approx: 0, language: "", format_note: "2160p", quality: 10, preference: 0, is_drm: false, has_video: true, has_audio: false, url: "" },
    { format_id: "299", ext: "mp4", width: 1920, height: 1080, fps: 60, vcodec: "avc1.64002a", acodec: "none", protocol: "https", tbr: 5800, vbr: 5800, abr: 0, asr: 0, filesize: 179306496, filesize_approx: 0, language: "", format_note: "1080p60", quality: 9, preference: 0, is_drm: false, has_video: true, has_audio: false, url: "" },
    { format_id: "137", ext: "mp4", width: 1920, height: 1080, fps: 30, vcodec: "avc1.640028", acodec: "none", protocol: "https", tbr: 4200, vbr: 4200, abr: 0, asr: 0, filesize: 130023424, filesize_approx: 0, language: "", format_note: "1080p", quality: 9, preference: 0, is_drm: false, has_video: true, has_audio: false, url: "" },
    { format_id: "248", ext: "webm", width: 1920, height: 1080, fps: 30, vcodec: "vp9", acodec: "none", protocol: "dash", tbr: 3600, vbr: 3600, abr: 0, asr: 0, filesize: 111149056, filesize_approx: 0, language: "", format_note: "1080p", quality: 9, preference: 0, is_drm: false, has_video: true, has_audio: false, url: "" },
    { format_id: "270", ext: "mp4", width: 1920, height: 1080, fps: 30, vcodec: "avc1.640028", acodec: "none", protocol: "m3u8_native", tbr: 4600, vbr: 4600, abr: 0, asr: 0, filesize: 142606336, filesize_approx: 0, language: "", format_note: "HLS 1080p", quality: 9, preference: 0, is_drm: false, has_video: true, has_audio: false, url: "" },
    { format_id: "22", ext: "mp4", width: 1280, height: 720, fps: 30, vcodec: "avc1.64001f", acodec: "mp4a.40.2", protocol: "https", tbr: 2200, vbr: 2072, abr: 128, asr: 44100, filesize: 68157440, filesize_approx: 0, language: "en", format_note: "720p muxed", quality: 7, preference: 0, is_drm: false, has_video: true, has_audio: true, url: "" },
    { format_id: "136", ext: "mp4", width: 1280, height: 720, fps: 30, vcodec: "avc1.4d401f", acodec: "none", protocol: "dash", tbr: 1600, vbr: 1600, abr: 0, asr: 0, filesize: 49283072, filesize_approx: 0, language: "", format_note: "720p", quality: 7, preference: 0, is_drm: false, has_video: true, has_audio: false, url: "" },
    { format_id: "18", ext: "mp4", width: 640, height: 360, fps: 30, vcodec: "avc1.42001E", acodec: "mp4a.40.2", protocol: "https", tbr: 720, vbr: 624, abr: 96, asr: 44100, filesize: 22020096, filesize_approx: 0, language: "en", format_note: "360p muxed", quality: 4, preference: 0, is_drm: false, has_video: true, has_audio: true, url: "" },
    { format_id: "251", ext: "webm", width: 0, height: 0, fps: 0, vcodec: "none", acodec: "opus", protocol: "https", tbr: 160, vbr: 0, abr: 160, asr: 48000, filesize: 4928307, filesize_approx: 0, language: "en", format_note: "medium", quality: 5, preference: 0, is_drm: false, has_video: false, has_audio: true, url: "" },
    { format_id: "140", ext: "m4a", width: 0, height: 0, fps: 0, vcodec: "none", acodec: "mp4a.40.2", protocol: "https", tbr: 128, vbr: 0, abr: 128, asr: 44100, filesize: 3984588, filesize_approx: 0, language: "en", format_note: "medium", quality: 5, preference: 0, is_drm: false, has_video: false, has_audio: true, url: "" },
    { format_id: "999", ext: "mp4", width: 3840, height: 2160, fps: 60, vcodec: "hev1.1.6.L150", acodec: "ec-3", protocol: "dash", tbr: 18500, vbr: 18116, abr: 384, asr: 48000, filesize: 571473920, filesize_approx: 0, language: "en", format_note: "DRM 4K60", quality: 12, preference: 0, is_drm: true, has_video: true, has_audio: true, url: "" }
  ];

  function fmtBytes(n) {
    if (!n) return "-";
    var mib = n / 1048576;
    return mib >= 100 ? Math.round(mib) + " MiB" : mib.toFixed(1) + " MiB";
  }

  function fmtHasVideo(f) {
    if (f.has_video) return true;
    var vc = String(f.vcodec || "").trim().toLowerCase();
    return Boolean(vc) && vc !== "none";
  }

  function fmtHasAudio(f) {
    if (f.has_audio) return true;
    var ac = String(f.acodec || "").trim().toLowerCase();
    return Boolean(ac) && ac !== "none";
  }

  function fmtEffectiveSize(f) {
    if (f.filesize > 0) return f.filesize;
    if (f.filesize_approx > 0) return f.filesize_approx;
    return 0;
  }

  function fmtRes(f) {
    if (f.has_video && f.width > 0 && f.height > 0) return f.width + "x" + f.height;
    if (f.has_video && f.height > 0) return f.height + "p";
    if (f.has_audio && !f.has_video) return "audio only";
    return "unknown";
  }

  function parseSizeBytes(raw) {
    var s = String(raw || "").trim().toLowerCase();
    var m = s.match(/^([0-9]+(?:\.[0-9]+)?)\s*(b|k|kb|kib|m|mb|mib|g|gb|gib)?$/);
    if (!m) return null;
    var num = parseFloat(m[1]);
    var u = m[2] || "b";
    var mult = 1;
    if (u === "k" || u === "kib") mult = 1024;
    else if (u === "kb") mult = 1000;
    else if (u === "m" || u === "mib") mult = 1048576;
    else if (u === "mb") mult = 1000000;
    else if (u === "g" || u === "gib") mult = 1073741824;
    else if (u === "gb") mult = 1000000000;
    return num * mult;
  }

  function splitTopLevel(s, sep) {
    var out = [];
    var depth = 0;
    var start = 0;
    for (var i = 0; i < s.length; i++) {
      var c = s[i];
      if (c === "[") depth++;
      else if (c === "]" && depth > 0) depth--;
      else if (c === sep && depth === 0) {
        out.push(s.slice(start, i));
        start = i + 1;
      }
    }
    out.push(s.slice(start));
    return out;
  }

  function stripQuotes(s) {
    if (s.length >= 2 && ((s[0] === "'" && s[s.length - 1] === "'") || (s[0] === '"' && s[s.length - 1] === '"'))) {
      return s.slice(1, -1);
    }
    return s;
  }

  function scanFilterOp(body) {
    var ops = ["!=", "<=", ">=", "*=", "^=", "$=", "=", "<", ">"];
    for (var i = 0; i < body.length; i++) {
      for (var k = 0; k < ops.length; k++) {
        var op = ops[k];
        if (body.slice(i, i + op.length) === op) {
          return { pos: i, len: op.length, op: op };
        }
      }
    }
    return null;
  }

  function classifyField(name) {
    if (
      name === "height" || name === "width" || name === "fps" ||
      name === "tbr" || name === "br" || name === "vbr" || name === "abr" ||
      name === "asr" || name === "quality" || name === "preference"
    ) {
      return { kind: "Num", allowSize: false };
    }
    if (name === "filesize" || name === "size" || name === "filesize_approx") {
      return { kind: "Num", allowSize: true };
    }
    if (name === "is_drm" || name === "has_video" || name === "has_audio") {
      return { kind: "Bool" };
    }
    if (
      name === "ext" || name === "vcodec" || name === "acodec" ||
      name === "protocol" || name === "proto" ||
      name === "language" || name === "lang" ||
      name === "format_note" || name === "note" ||
      name === "format_id" || name === "id" ||
      name === "resolution" || name === "url"
    ) {
      return { kind: "Str" };
    }
    return { kind: "Unknown" };
  }

  function isNumOp(op) {
    return op === "=" || op === "!=" || op === "<" || op === "<=" || op === ">" || op === ">=";
  }

  function isStrOp(op) {
    return op === "=" || op === "!=" || op === "*=" || op === "^=" || op === "$=";
  }

  function parseNumRhs(raw, allowSize, body) {
    if (allowSize) {
      var sz = parseSizeBytes(raw);
      if (sz !== null) return sz;
    }
    var trimmed = String(raw || "").trim();
    if (!trimmed) throw new Error("invalid numeric value '" + raw + "' in format filter [" + body + "]");
    var n = Number(trimmed);
    if (!isFinite(n)) throw new Error("invalid numeric value '" + raw + "' in format filter [" + body + "]");
    return n;
  }

  function parseBoolRhs(raw, body) {
    var l = String(raw || "").trim().toLowerCase();
    if (l === "true" || l === "1" || l === "yes") return true;
    if (l === "false" || l === "0" || l === "no") return false;
    throw new Error("invalid boolean value '" + raw + "' in format filter [" + body + "]");
  }

  function parseFilter(body) {
    var scanned = scanFilterOp(body);
    if (!scanned) {
      var f = body.trim().toLowerCase();
      var allowMissingTruthy = false;
      if (f.endsWith("?") && f.length > 1) {
        allowMissingTruthy = true;
        f = f.slice(0, -1).trim();
      }
      if (!f) throw new Error("missing field name in format filter [" + body + "]");
      return { kind: "Truthy", field: f, allowMissing: allowMissingTruthy };
    }

    var field = body.slice(0, scanned.pos).trim().toLowerCase();
    if (!field) throw new Error("missing field name in format filter [" + body + "]");
    var rhsRaw = body.slice(scanned.pos + scanned.len).trim();
    var allowMissing = false;
    if (rhsRaw.startsWith("?")) {
      allowMissing = true;
      rhsRaw = rhsRaw.slice(1).trim();
    }
    var value = stripQuotes(rhsRaw);
    var fk = classifyField(field);

    if (fk.kind === "Num") {
      if (!isNumOp(scanned.op)) {
        throw new Error("invalid numeric operator in format filter [" + body + "]");
      }
      return {
        kind: "NumCmp",
        field: field,
        op: scanned.op,
        rhs: parseNumRhs(value, fk.allowSize, body),
        allowMissing: allowMissing
      };
    }
    if (fk.kind === "Bool") {
      if (scanned.op !== "=" && scanned.op !== "!=") {
        throw new Error("invalid boolean operator in format filter [" + body + "]");
      }
      return {
        kind: "BoolCmp",
        field: field,
        equals: scanned.op === "=",
        rhs: parseBoolRhs(value, body)
      };
    }
    if (fk.kind === "Str") {
      if (!isStrOp(scanned.op)) {
        throw new Error("invalid string operator in format filter [" + body + "]");
      }
      return {
        kind: "StrCmp",
        field: field,
        op: scanned.op,
        rhs: value.toLowerCase(),
        allowMissing: allowMissing
      };
    }
    if (isStrOp(scanned.op)) {
      return {
        kind: "StrCmp",
        field: field,
        op: scanned.op,
        rhs: value.toLowerCase(),
        allowMissing: allowMissing
      };
    }
    return {
      kind: "NumCmp",
      field: field,
      op: scanned.op,
      rhs: parseNumRhs(value, false, body),
      allowMissing: allowMissing
    };
  }

  function parseSelectorKind(raw) {
    var l = raw.toLowerCase();
    if (!l || l === "b" || l === "best") return { kind: "Best" };
    if (l === "w" || l === "worst") return { kind: "Worst" };
    if (l === "bv" || l === "bestvideo") return { kind: "BestVideo" };
    if (l === "bv*" || l === "bestvideo*") return { kind: "BestVideoAny" };
    if (l === "ba" || l === "bestaudio") return { kind: "BestAudio" };
    if (l === "ba*" || l === "bestaudio*") return { kind: "BestAudioAny" };
    if (l === "wv" || l === "worstvideo") return { kind: "WorstVideo" };
    if (l === "wv*" || l === "worstvideo*") return { kind: "WorstVideoAny" };
    if (l === "wa" || l === "worstaudio") return { kind: "WorstAudio" };
    if (l === "wa*" || l === "worstaudio*") return { kind: "WorstAudioAny" };
    return { kind: "FormatId", id: raw };
  }

  function parseAtom(raw) {
    var s = raw.trim();
    if (!s) throw new Error("empty format selector atom");
    var b = s.indexOf("[");
    var base = b === -1 ? s : s.slice(0, b).trim();
    var spec = parseSelectorKind(base);
    var filters = [];
    var pos = b === -1 ? s.length : b;
    while (pos < s.length) {
      while (pos < s.length && /\s/.test(s[pos])) pos++;
      if (pos >= s.length) break;
      if (s[pos] !== "[") throw new Error("unexpected text in selector: " + s);
      var close = s.indexOf("]", pos + 1);
      if (close === -1) throw new Error("unclosed '[' in selector: " + s);
      var body = s.slice(pos + 1, close).trim();
      if (body) filters.push(parseFilter(body));
      pos = close + 1;
    }
    return { spec: spec, filters: filters };
  }

  function parseExpr(str) {
    var parts = splitTopLevel(str, "+");
    if (parts.length === 1) return { primary: parseAtom(parts[0]), secondary: null };
    if (parts.length === 2) return { primary: parseAtom(parts[0]), secondary: parseAtom(parts[1]) };
    throw new Error("merge supports at most 2 streams: " + str);
  }

  function matchesKind(f, spec) {
    if (f.is_drm) return false;
    var hv = fmtHasVideo(f);
    var ha = fmtHasAudio(f);
    if (spec.kind === "FormatId") return f.format_id === spec.id;
    switch (spec.kind) {
      case "Best":
      case "Worst":
        return true;
      case "BestVideo":
      case "WorstVideo":
        return hv && !ha;
      case "BestVideoAny":
      case "WorstVideoAny":
        return hv;
      case "BestAudio":
      case "WorstAudio":
        return ha && !hv;
      case "BestAudioAny":
      case "WorstAudioAny":
        return ha;
    }
    return false;
  }

  function lookupNumField(f, name) {
    if (name === "height") return f.height > 0 ? f.height : null;
    if (name === "width") return f.width > 0 ? f.width : null;
    if (name === "fps") return f.fps > 0 ? f.fps : null;
    if (name === "tbr" || name === "br") {
      var v = f.tbr > 0 ? f.tbr : (f.vbr + f.abr);
      return v > 0 ? v : null;
    }
    if (name === "vbr") return f.vbr > 0 ? f.vbr : null;
    if (name === "abr") return f.abr > 0 ? f.abr : null;
    if (name === "asr") return f.asr > 0 ? f.asr : null;
    if (name === "filesize" || name === "size") {
      var sz = fmtEffectiveSize(f);
      return sz > 0 ? sz : null;
    }
    if (name === "filesize_approx") return f.filesize_approx > 0 ? f.filesize_approx : null;
    if (name === "quality") return f.quality;
    if (name === "preference") return f.preference;
    return null;
  }

  function lookupBoolField(f, name) {
    if (name === "is_drm") return Boolean(f.is_drm);
    if (name === "has_video") return fmtHasVideo(f);
    if (name === "has_audio") return fmtHasAudio(f);
    return null;
  }

  function lookupStrField(f, name) {
    if (name === "ext") return f.ext || "";
    if (name === "vcodec") return f.vcodec || "";
    if (name === "acodec") return f.acodec || "";
    if (name === "protocol" || name === "proto") return f.protocol || "";
    if (name === "language" || name === "lang") return f.language || "";
    if (name === "format_note" || name === "note") return f.format_note || "";
    if (name === "format_id" || name === "id") return f.format_id || "";
    if (name === "resolution") return fmtRes(f);
    if (name === "url") return f.url || "";
    return null;
  }

  /* Mirrors pkg/cli/format_select.blood field_truthiness:
   * Returns null when unset/missing so [field?] honors allowMissing: true,
   * and boolean when present.
   */
  function fieldTruthiness(f, name) {
    if (name === "height") return f.height > 0 ? true : null;
    if (name === "width") return f.width > 0 ? true : null;
    if (name === "fps") return f.fps > 0 ? true : null;
    if (name === "tbr" || name === "br") {
      var v = f.tbr > 0 ? f.tbr : (f.vbr + f.abr);
      return v > 0 ? true : null;
    }
    if (name === "vbr") return f.vbr > 0 ? true : null;
    if (name === "abr") return f.abr > 0 ? true : null;
    if (name === "asr") return f.asr > 0 ? true : null;
    if (name === "filesize" || name === "size") return fmtEffectiveSize(f) > 0 ? true : null;
    if (name === "filesize_approx") return f.filesize_approx > 0 ? true : null;
    if (name === "quality") return f.quality !== 0 ? true : null;
    if (name === "preference") return f.preference !== 0 ? true : null;
    if (name === "has_video") return fmtHasVideo(f);
    if (name === "has_audio") return fmtHasAudio(f);
    if (name === "is_drm") return Boolean(f.is_drm);
    if (name === "vcodec") {
      if (!f.vcodec) return null;
      return f.vcodec.toLowerCase() !== "none";
    }
    if (name === "acodec") {
      if (!f.acodec) return null;
      return f.acodec.toLowerCase() !== "none";
    }
    if (name === "protocol" || name === "proto") {
      return (!f.protocol || f.protocol === "unknown") ? null : true;
    }
    if (name === "language" || name === "lang") return f.language ? true : null;
    if (name === "format_note" || name === "note") return f.format_note ? true : null;
    if (name === "ext") return f.ext ? true : null;
    if (name === "format_id" || name === "id") return f.format_id ? true : null;
    if (name === "resolution") {
      var res = fmtRes(f);
      return (!res || res === "unknown") ? null : true;
    }
    if (name === "url") return f.url ? true : null;
    return null;
  }

  function evalNumOp(lhs, op, rhs) {
    if (op === "=") return lhs === rhs;
    if (op === "!=") return lhs !== rhs;
    if (op === "<") return lhs < rhs;
    if (op === "<=") return lhs <= rhs;
    if (op === ">") return lhs > rhs;
    if (op === ">=") return lhs >= rhs;
    return false;
  }

  function evalStrOp(lhs, op, rhs) {
    if (op === "=") return lhs === rhs;
    if (op === "!=") return lhs !== rhs;
    if (op === "*=") return lhs.indexOf(rhs) !== -1;
    if (op === "^=") return lhs.indexOf(rhs) === 0;
    if (op === "$=") return lhs.endsWith(rhs);
    return false;
  }

  function matchesFilter(f, pred) {
    if (pred.kind === "Truthy") {
      var val = fieldTruthiness(f, pred.field);
      return val === null ? pred.allowMissing : val;
    }
    if (pred.kind === "NumCmp") {
      var lhsNum = lookupNumField(f, pred.field);
      if (lhsNum === null) return pred.allowMissing;
      return evalNumOp(lhsNum, pred.op, pred.rhs);
    }
    if (pred.kind === "StrCmp") {
      var lhsStr = lookupStrField(f, pred.field);
      if (lhsStr === null) return pred.allowMissing;
      if (!lhsStr && pred.allowMissing) return true;
      return evalStrOp(lhsStr.toLowerCase(), pred.op, pred.rhs);
    }
    if (pred.kind === "BoolCmp") {
      var lhsBool = lookupBoolField(f, pred.field);
      if (lhsBool === null) return false;
      return pred.equals ? (lhsBool === pred.rhs) : (lhsBool !== pred.rhs);
    }
    return false;
  }

  function extRank(ext, audioMode) {
    var e = ext.toLowerCase();
    if (audioMode) return ({ m4a: 7, opus: 6, mp3: 5, flac: 4, ogg: 3, webm: 2, wav: 1 })[e] || 0;
    return ({ mp4: 6, m4a: 6, webm: 5, mkv: 4, mov: 3, m4v: 2, flv: 1, ts: 1 })[e] || 0;
  }

  function vcodecRank(vc) {
    var c = vc.toLowerCase();
    if (!c || c === "none") return 0;
    if (c.indexOf("av01") === 0 || c.indexOf("av1") !== -1) return 5;
    if (c.indexOf("vp9") === 0 || c.indexOf("vp09") === 0) return 4;
    if (c.indexOf("hevc") === 0 || c.indexOf("hvc") === 0 || c.indexOf("hev") === 0 || c.indexOf("h265") !== -1) return 3;
    if (c.indexOf("avc") === 0 || c.indexOf("h264") !== -1) return 2;
    return 1;
  }

  function acodecRank(ac) {
    var c = ac.toLowerCase();
    if (!c || c === "none") return 0;
    if (c.indexOf("opus") !== -1) return 5;
    if (c.indexOf("flac") !== -1) return 4;
    if (c.indexOf("mp4a") === 0 || c.indexOf("aac") !== -1) return 3;
    if (c.indexOf("vorbis") !== -1 || c.indexOf("mp3") !== -1) return 2;
    return 1;
  }

  function protoRank(p) {
    return ({ https: 4, http: 3, direct: 3, m3u8_native: 2, dash: 2 })[p] || 0;
  }

  function cmpNumVal(a, b) { return a > b ? 1 : (a < b ? -1 : 0); }

  function parseSortKeys(raw) {
    var out = [];
    if (!raw) return out;
    raw.split(",").forEach(function (part) {
      var s = part.trim();
      if (!s) return;
      var asc = false;
      if (s[0] === "+") { asc = true; s = s.slice(1).trim(); }
      else if (s[0] === "-") { asc = false; s = s.slice(1).trim(); }
      if (s) out.push({ field: s.toLowerCase(), asc: asc });
    });
    return out;
  }

  function compareSortKey(a, b, k, audioMode) {
    var f = k.field;
    var o = 0;
    if (f === "res" || f === "resolution" || f === "height") o = cmpNumVal(a.height, b.height) || cmpNumVal(a.width, b.width);
    else if (f === "width") o = cmpNumVal(a.width, b.width);
    else if (f === "fps") o = cmpNumVal(a.fps, b.fps);
    else if (f === "ext" || f === "vext" || f === "aext") o = cmpNumVal(extRank(a.ext, audioMode || f === "aext"), extRank(b.ext, audioMode || f === "aext"));
    else if (f === "size" || f === "filesize") o = cmpNumVal(fmtEffectiveSize(a), fmtEffectiveSize(b));
    else if (f === "br" || f === "tbr") o = cmpNumVal(a.tbr > 0 ? a.tbr : a.vbr + a.abr, b.tbr > 0 ? b.tbr : b.vbr + b.abr);
    else if (f === "vbr") o = cmpNumVal(a.vbr, b.vbr);
    else if (f === "abr") o = cmpNumVal(a.abr, b.abr);
    else if (f === "asr") o = cmpNumVal(a.asr, b.asr);
    else if (f === "codec" || f === "vcodec") o = audioMode && f === "codec" ? cmpNumVal(acodecRank(a.acodec), acodecRank(b.acodec)) : cmpNumVal(vcodecRank(a.vcodec), vcodecRank(b.vcodec));
    else if (f === "acodec") o = cmpNumVal(acodecRank(a.acodec), acodecRank(b.acodec));
    else if (f === "proto" || f === "protocol") o = cmpNumVal(protoRank(a.protocol), protoRank(b.protocol));
    else if (f === "quality" || f === "q") o = cmpNumVal(a.quality, b.quality);
    else if (f === "pref" || f === "preference") o = cmpNumVal(a.preference, b.preference);
    else if (f === "lang" || f === "language") o = cmpNumVal(a.language ? 1 : 0, b.language ? 1 : 0);
    return k.asc ? -o : o;
  }

  function compareFormats(a, b, sortKeys, audioMode) {
    for (var i = 0; i < sortKeys.length; i++) {
      var c = compareSortKey(a, b, sortKeys[i], audioMode);
      if (c !== 0) return c;
    }
    var r = cmpNumVal(a.preference, b.preference) || cmpNumVal(a.quality, b.quality);
    if (r !== 0) return r;
    if (audioMode) {
      return cmpNumVal(a.abr, b.abr) || cmpNumVal(a.tbr, b.tbr) || cmpNumVal(a.asr, b.asr) || cmpNumVal(fmtEffectiveSize(a), fmtEffectiveSize(b)) || cmpNumVal(extRank(a.ext, true), extRank(b.ext, true));
    }
    return cmpNumVal(a.height, b.height) || cmpNumVal(a.width, b.width) || cmpNumVal(a.fps, b.fps) || cmpNumVal(a.tbr, b.tbr) || cmpNumVal(fmtEffectiveSize(a), fmtEffectiveSize(b)) || cmpNumVal(extRank(a.ext, false), extRank(b.ext, false));
  }

  function resolveMergeExt(v, a) {
    var ve = v.ext.toLowerCase();
    var ae = a.ext.toLowerCase();
    if (ve === ae) return ve;
    if ((ve === "mp4" || ve === "m4v") && (ae === "m4a" || ae === "mp4" || ae === "aac")) return "mp4";
    if (ve === "webm" && (ae === "webm" || ae === "opus" || ae === "ogg")) return "webm";
    return "mkv";
  }

  function evaluateAtom(atom, sortKeys) {
    var worst = atom.spec.kind.indexOf("Worst") === 0;
    var audioMode = atom.spec.kind.indexOf("Audio") !== -1;
    var matched = [];
    var bestIdx = -1;
    SAMPLE_FORMATS.forEach(function (f, i) {
      if (!matchesKind(f, atom.spec)) return;
      for (var k = 0; k < atom.filters.length; k++) {
        if (!matchesFilter(f, atom.filters[k])) return;
      }
      matched.push(f.format_id);
      if (bestIdx === -1) bestIdx = i;
      else {
        var ord = compareFormats(f, SAMPLE_FORMATS[bestIdx], sortKeys, audioMode);
        if (worst ? ord < 0 : ord > 0) bestIdx = i;
      }
    });
    return { matched: matched, bestIdx: bestIdx };
  }

  function evaluateFormatSelector(raw, sortRaw) {
    if (!raw) return { kind: "Empty" };
    var sortKeys = parseSortKeys(sortRaw);
    try {
      var alts = splitTopLevel(raw, "/");
      for (var i = 0; i < alts.length; i++) {
        var alt = alts[i].trim();
        if (!alt) continue;
        var expr = parseExpr(alt);
        var pEval = evaluateAtom(expr.primary, sortKeys);
        if (pEval.bestIdx === -1) continue;
        var matchedIds = {};
        if (!expr.secondary) {
          pEval.matched.forEach(function (id) { matchedIds[id] = true; });
          var singleFmt = SAMPLE_FORMATS[pEval.bestIdx];
          return {
            kind: "Single",
            primary: singleFmt,
            ext: singleFmt.ext,
            alt: alt,
            sameId: false,
            matchedIds: matchedIds
          };
        }
        var sEval = evaluateAtom(expr.secondary, sortKeys);
        if (sEval.bestIdx === -1) continue;
        pEval.matched.forEach(function (id) { matchedIds[id] = true; });
        sEval.matched.forEach(function (id) { matchedIds[id] = true; });
        var pFmt = SAMPLE_FORMATS[pEval.bestIdx];
        var sFmt = SAMPLE_FORMATS[sEval.bestIdx];
        if (pFmt.format_id === sFmt.format_id) {
          return {
            kind: "Single",
            primary: pFmt,
            ext: pFmt.ext,
            alt: alt,
            sameId: true,
            matchedIds: matchedIds
          };
        }
        return {
          kind: "Merge",
          primary: pFmt,
          audio: sFmt,
          ext: resolveMergeExt(pFmt, sFmt),
          alt: alt,
          matchedIds: matchedIds
        };
      }
      return { kind: "NoMatch", raw: raw };
    } catch (err) {
      return { kind: "ParseError", message: err && err.message ? err.message : String(err) };
    }
  }

  function classifyRowStatus(f, evalResult) {
    if (f.is_drm) return "DrmRefused";
    if (evalResult.kind === "Single" || evalResult.kind === "Merge") {
      if (f.format_id === evalResult.primary.format_id) return "SelectedPrimary";
      if (evalResult.kind === "Merge" && f.format_id === evalResult.audio.format_id) return "SelectedAudio";
      if (evalResult.matchedIds[f.format_id]) return "Matched";
    }
    return "Skipped";
  }

  var fmtExprInput = document.getElementById("fmt-expr");
  var fmtSortInput = document.getElementById("fmt-sort");
  var fmtResult = document.getElementById("fmt-result");
  var fmtBody = document.getElementById("fmt-table-body");

  function renderFormatSandbox() {
    if (!fmtExprInput || !fmtBody || !fmtResult) return;
    var raw = (fmtExprInput.value || "").trim();
    var sortRaw = fmtSortInput ? fmtSortInput.value : "";
    var evalResult = evaluateFormatSelector(raw, sortRaw);

    var statusText = "";
    var isOk = false;
    var evalKindAttr = "empty";

    if (evalResult.kind === "Empty") {
      statusText = t("fmt_res_empty");
      evalKindAttr = "empty";
    } else if (evalResult.kind === "ParseError") {
      statusText = t("fmt_res_err") + " " + evalResult.message;
      evalKindAttr = "parse-error";
    } else if (evalResult.kind === "NoMatch") {
      statusText = t("fmt_res_not_found") + " " + evalResult.raw;
      evalKindAttr = "no-match";
    } else if (evalResult.kind === "Merge") {
      isOk = true;
      evalKindAttr = "merge";
      statusText = t("fmt_res_selected") + " " + evalResult.primary.format_id + " + " + evalResult.audio.format_id +
        " (" + t("fmt_res_merge") + " ." + evalResult.ext + ") | " + t("fmt_res_alt") + ": " + evalResult.alt;
    } else if (evalResult.kind === "Single") {
      isOk = true;
      evalKindAttr = "single";
      if (evalResult.sameId) {
        statusText = t("fmt_res_selected") + " " + evalResult.primary.format_id +
          " (" + t("fmt_res_no_merge") + ", ." + evalResult.ext + ")";
      } else {
        statusText = t("fmt_res_selected") + " " + evalResult.primary.format_id +
          " (" + t("fmt_res_single") + ", ." + evalResult.ext + ") | " + t("fmt_res_alt") + ": " + evalResult.alt;
      }
    }

    fmtResult.setAttribute("data-state", isOk ? "ok" : "error");
    fmtResult.setAttribute("data-eval-kind", evalKindAttr);
    escapeText(fmtResult, statusText);

    clearEl(fmtBody);
    SAMPLE_FORMATS.forEach(function (f) {
      var tr = document.createElement("tr");
      var rowStatus = classifyRowStatus(f, evalResult);
      var stateLabel = t("fmt_state_skip");

      if (rowStatus === "DrmRefused") {
        tr.classList.add("is-drm", "is-dimmed");
        stateLabel = t("fmt_state_drm");
      } else if (rowStatus === "SelectedPrimary") {
        tr.classList.add("is-selected-primary");
        stateLabel = t("fmt_state_primary");
      } else if (rowStatus === "SelectedAudio") {
        tr.classList.add("is-selected-audio");
        stateLabel = t("fmt_state_audio");
      } else if (rowStatus === "Matched") {
        tr.classList.add("is-matched");
        stateLabel = t("fmt_state_match");
      } else {
        tr.classList.add("is-dimmed");
        stateLabel = t("fmt_state_skip");
      }

      var codecStr = (f.vcodec !== "none" ? f.vcodec : "-") + " / " + (f.acodec !== "none" ? f.acodec : "-");
      tr.appendChild(makeEl("td", "", f.format_id));
      tr.appendChild(makeEl("td", "", f.ext));
      tr.appendChild(makeEl("td", "", fmtRes(f)));
      tr.appendChild(makeEl("td", "", f.fps > 0 ? String(f.fps) : "-"));
      tr.appendChild(makeEl("td", "", codecStr));
      tr.appendChild(makeEl("td", "", f.protocol));
      tr.appendChild(makeEl("td", "", f.tbr + "k"));
      tr.appendChild(makeEl("td", "", fmtBytes(f.filesize)));
      tr.appendChild(makeEl("td", "", stateLabel));
      fmtBody.appendChild(tr);
    });
  }

  if (fmtExprInput) fmtExprInput.addEventListener("input", renderFormatSandbox);
  if (fmtSortInput) fmtSortInput.addEventListener("input", renderFormatSandbox);
  var fmtPresets = document.getElementById("fmt-presets");
  if (fmtPresets) {
    fmtPresets.addEventListener("click", function (ev) {
      var btn = ev.target.closest("button[data-expr]");
      if (!btn) return;
      fmtExprInput.value = btn.getAttribute("data-expr") || "";
      if (fmtSortInput) fmtSortInput.value = btn.getAttribute("data-sort") || "";
      renderFormatSandbox();
    });
  }

  /* --------------------------------------------------------------------------
   * 4. Output Template Playground (mirrors pkg/cli/template.blood & sanitize_filename)
   * -------------------------------------------------------------------------- */
  function sanitizeFilename(name) {
    var trimmed = String(name || "").trim();
    if (!trimmed) return "download";
    var out = "";
    for (var i = 0; i < trimmed.length; i++) {
      var ch = trimmed[i];
      var code = ch.charCodeAt(0);
      var bad = code < 32 || ch === "/" || ch === "\\" || ch === ":" || ch === "*" || ch === "?" || ch === '"' || ch === "<" || ch === ">" || ch === "|";
      out += bad ? "_" : ch;
    }
    out = out.trim();
    var end = out.length;
    while (end > 0 && (out[end - 1] === "." || out[end - 1] === " ")) end--;
    return end === 0 ? "download" : out.slice(0, end);
  }

  function formatDuration(secs) {
    if (!secs || secs <= 0) return "00:00";
    var total = Math.floor(secs);
    var h = Math.floor(total / 3600);
    var m = Math.floor((total % 3600) / 60);
    var s = total % 60;
    var mm = m < 10 ? "0" + m : String(m);
    var ss = s < 10 ? "0" + s : String(s);
    if (h > 0) {
      var hh = h < 10 ? "0" + h : String(h);
      return hh + ":" + mm + ":" + ss;
    }
    return mm + ":" + ss;
  }

  function expandTemplate(tmpl, fields, doSanitize) {
    var out = "";
    var i = 0;
    var n = tmpl.length;
    while (i < n) {
      if (tmpl[i] !== "%") { out += tmpl[i++]; continue; }
      if (i + 1 >= n) { out += "%"; break; }
      if (tmpl[i + 1] === "%") { out += "%"; i += 2; continue; }
      if (tmpl[i + 1] !== "(") { out += "%"; i++; continue; }
      var close = tmpl.indexOf(")", i + 2);
      if (close === -1) { out += "%"; i++; continue; }
      var inner = tmpl.slice(i + 2, close);
      var bar = inner.indexOf("|");
      var field = bar === -1 ? inner.trim() : inner.slice(0, bar).trim();
      var fallback = bar === -1 ? "" : inner.slice(bar + 1);
      var pos = close + 1;
      var zeroPad = false;
      var leftAlign = false;
      while (pos < n) {
        var fc = tmpl[pos];
        if (fc === "0") { zeroPad = true; pos++; }
        else if (fc === "-") { leftAlign = true; pos++; }
        else if (fc === "+" || fc === " " || fc === "#") pos++;
        else break;
      }
      var width = 0;
      while (pos < n && tmpl[pos] >= "0" && tmpl[pos] <= "9") {
        width = width * 10 + (tmpl.charCodeAt(pos) - 48);
        pos++;
      }
      if (pos < n && tmpl[pos] === ".") {
        pos++;
        while (pos < n && tmpl[pos] >= "0" && tmpl[pos] <= "9") pos++;
      }
      var conv = "s";
      if (pos < n && "sdiuf".indexOf(tmpl[pos]) !== -1) {
        conv = tmpl[pos++];
      }
      var rawVal = Object.prototype.hasOwnProperty.call(fields, field) ? String(fields[field]) : "";
      if (!rawVal) rawVal = fallback;
      var formatted = rawVal;
      if (width > rawVal.length) {
        var padCount = width - rawVal.length;
        var isNum = conv === "d" || conv === "i" || conv === "u";
        var padChar = zeroPad && !leftAlign && isNum ? "0" : " ";
        var pad = "";
        for (var p = 0; p < padCount; p++) pad += padChar;
        formatted = leftAlign ? rawVal + pad : pad + rawVal;
      }
      out += (doSanitize && formatted) ? sanitizeFilename(formatted) : formatted;
      i = pos;
    }
    return out;
  }

  var tplInput = document.getElementById("tpl-input");
  var tplClean = document.getElementById("tpl-out-clean");
  var tplMeta = document.getElementById("tpl-out-meta");
  var tplIds = ["tpl-f-title", "tpl-f-uploader", "tpl-f-id", "tpl-f-ext", "tpl-f-date", "tpl-f-dur", "tpl-f-idx", "tpl-f-res"];

  function renderTemplatePlayground() {
    if (!tplInput || !tplClean || !tplMeta) return;
    var dur = parseFloat(document.getElementById("tpl-f-dur").value) || 0;
    var idx = parseInt(document.getElementById("tpl-f-idx").value, 10) || 0;
    var res = (document.getElementById("tpl-f-res").value || "").trim();
    var wh = res.match(/^(\d+)x(\d+)$/);
    var fields = {
      title: document.getElementById("tpl-f-title").value || "",
      uploader: document.getElementById("tpl-f-uploader").value || "",
      id: document.getElementById("tpl-f-id").value || "",
      ext: document.getElementById("tpl-f-ext").value || "",
      upload_date: document.getElementById("tpl-f-date").value || "",
      duration: String(Math.max(0, Math.floor(dur))),
      duration_string: formatDuration(dur),
      playlist_index: String(Math.max(0, idx)),
      resolution: res || "unknown",
      width: wh ? wh[1] : "0",
      height: wh ? wh[2] : "0",
      fps: "60",
      format_id: "299",
      vcodec: "avc1.64002a",
      acodec: "mp4a.40.2",
      protocol: "https",
      extractor: "generic",
      extractor_key: "Generic"
    };
    var tmpl = tplInput.value || "";
    var rawExpanded = expandTemplate(tmpl, fields, false);
    var sanitized = expandTemplate(tmpl, fields, true);

    escapeText(tplClean, sanitized);
    clearEl(tplMeta);
    if (rawExpanded === sanitized) {
      tplMeta.textContent = t("tpl_diff_clean");
    } else {
      tplMeta.appendChild(document.createTextNode(t("tpl_diff_changed") + " "));
      tplMeta.appendChild(makeEl("code", "", rawExpanded));
      tplMeta.appendChild(document.createTextNode(" | " + t("tpl_diff_hint")));
    }
  }

  if (tplInput) tplInput.addEventListener("input", renderTemplatePlayground);
  tplIds.forEach(function (id) {
    var el = document.getElementById(id);
    if (el) el.addEventListener("input", renderTemplatePlayground);
  });
  var tplPresets = document.getElementById("tpl-presets");
  if (tplPresets) {
    tplPresets.addEventListener("click", function (ev) {
      var btn = ev.target.closest("button[data-tpl]");
      if (!btn) return;
      tplInput.value = btn.getAttribute("data-tpl");
      renderTemplatePlayground();
    });
  }

  var tokensBody = document.getElementById("tpl-tokens-body");
  function renderTokensTable() {
    if (!tokensBody) return;
    var l = lang();
    clearEl(tokensBody);
    I18N.tokens.forEach(function (item) {
      var tr = document.createElement("tr");
      var tdTok = document.createElement("td");
      tdTok.appendChild(makeEl("code", "", item.token));
      tr.appendChild(tdTok);
      tr.appendChild(makeEl("td", "", item[l] || item.en));
      tokensBody.appendChild(tr);
    });
  }

  /* --------------------------------------------------------------------------
   * 5. Interactive Architecture Pipeline Explorer FSM (WEB-7)
   *    PipelineExplorer: { playback: "Paused"|"Playing"|"Suspended", stage: 0..4, timerId }
   * -------------------------------------------------------------------------- */
  var reduceMotionMql = createMediaQuery("(prefers-reduced-motion: reduce)");
  var pipeExplorerEl = document.getElementById("pipeline-explorer");
  var pipePlayBtn = document.getElementById("pipe-play");
  var pipePrevBtn = document.getElementById("pipe-prev");
  var pipeNextBtn = document.getElementById("pipe-next");
  var pipeResetBtn = document.getElementById("pipe-reset");
  var pipeCounter = document.getElementById("pipe-counter");
  var pipeDetail = document.getElementById("pipe-detail");
  var pipeNodes = Array.prototype.slice.call(document.querySelectorAll(".pipe-node[data-stage]"));
  var pipeEdges = Array.prototype.slice.call(document.querySelectorAll(".pipe-edge[data-edge]"));
  var pipeFlows = Array.prototype.slice.call(document.querySelectorAll(".pipe-flow[data-flow]"));

  var pipeState = {
    playback: "Paused",
    stage: 0,
    timerId: null,
    visible: !("IntersectionObserver" in window && pipeExplorerEl),
    pageVisible: typeof document === "undefined" ? true : !document.hidden,
    reducedMotion: Boolean(reduceMotionMql && reduceMotionMql.matches)
  };

  function clearPipeTimer() {
    if (pipeState.timerId !== null) {
      clearInterval(pipeState.timerId);
      pipeState.timerId = null;
    }
  }

  function startPipeTimer() {
    clearPipeTimer();
    pipeState.timerId = setInterval(function () {
      if (pipeState.playback !== "Playing") {
        clearPipeTimer();
        return;
      }
      pipeState.stage = (pipeState.stage + 1) % I18N.pipeline.length;
      renderPipeline();
    }, 2200);
  }

  function renderPipeline() {
    var total = I18N.pipeline.length;
    var l = lang();
    var entry = I18N.pipeline[pipeState.stage];
    var copy = entry[l] || entry.en;

    if (pipeCounter) pipeCounter.textContent = (pipeState.stage + 1) + " / " + total;
    var titleEl = document.getElementById("pipe-detail-title");
    var bodyEl = document.getElementById("pipe-detail-body");
    var pkgEl = document.getElementById("pipe-detail-pkg");
    var ioEl = document.getElementById("pipe-detail-io");
    if (titleEl) titleEl.textContent = copy.title;
    if (bodyEl) bodyEl.textContent = copy.body;
    if (pkgEl) pkgEl.textContent = entry.pkg;
    if (ioEl) ioEl.textContent = copy.io;

    if (pipeDetail) {
      pipeDetail.setAttribute("aria-live", pipeState.playback === "Playing" ? "off" : "polite");
    }

    pipeNodes.forEach(function (n) {
      var idx = parseInt(n.getAttribute("data-stage"), 10);
      var isActive = idx === pipeState.stage;
      n.classList.toggle("is-active", isActive);
      n.classList.toggle("is-visited", idx < pipeState.stage);
      if (isActive) n.setAttribute("aria-current", "step");
      else n.removeAttribute("aria-current");
    });

    pipeEdges.forEach(function (e) {
      var idx = parseInt(e.getAttribute("data-edge"), 10);
      e.classList.toggle("is-active", idx < pipeState.stage);
    });

    var animateFlow = pipeState.playback === "Playing" && !pipeState.reducedMotion;
    pipeFlows.forEach(function (f) {
      var idx = parseInt(f.getAttribute("data-flow"), 10);
      f.classList.toggle("is-active", animateFlow && pipeState.stage > 0 && idx === pipeState.stage - 1);
    });

    if (pipePlayBtn) {
      var activePlayback = pipeState.playback === "Playing" || pipeState.playback === "Suspended";
      pipePlayBtn.disabled = pipeState.reducedMotion;
      pipePlayBtn.textContent = activePlayback ? t("pipe_pause") : t("pipe_play");
      pipePlayBtn.setAttribute("aria-pressed", activePlayback ? "true" : "false");
    }
  }

  function pausePipeline() {
    clearPipeTimer();
    pipeState.playback = "Paused";
    renderPipeline();
  }

  function reconcilePipelinePlayback() {
    if (pipeState.reducedMotion) {
      if (pipeState.playback !== "Paused") {
        clearPipeTimer();
        pipeState.playback = "Paused";
      }
      renderPipeline();
      return;
    }
    var canPlay = pipeState.visible && pipeState.pageVisible;
    if (pipeState.playback === "Playing" && !canPlay) {
      clearPipeTimer();
      pipeState.playback = "Suspended";
      renderPipeline();
    } else if (pipeState.playback === "Suspended" && canPlay) {
      pipeState.playback = "Playing";
      startPipeTimer();
      renderPipeline();
    }
  }

  if (pipeExplorerEl && "IntersectionObserver" in window) {
    var pipeIo = new IntersectionObserver(function (entries) {
      if (entries.length > 0) {
        pipeState.visible = Boolean(entries[0].isIntersecting);
        reconcilePipelinePlayback();
      }
    }, { threshold: 0.05 });
    pipeIo.observe(pipeExplorerEl);
  }

  document.addEventListener("visibilitychange", function () {
    pipeState.pageVisible = !document.hidden;
    reconcilePipelinePlayback();
  });

  subscribeMediaQuery(reduceMotionMql, function (ev) {
    pipeState.reducedMotion = Boolean(ev.matches);
    reconcilePipelinePlayback();
  });

  if (pipePlayBtn) {
    pipePlayBtn.addEventListener("click", function () {
      if (pipeState.reducedMotion) {
        pausePipeline();
        return;
      }
      if (pipeState.playback === "Playing" || pipeState.playback === "Suspended") {
        pausePipeline();
        return;
      }
      if (pipeState.visible && pipeState.pageVisible) {
        pipeState.playback = "Playing";
        startPipeTimer();
      } else {
        pipeState.playback = "Suspended";
      }
      renderPipeline();
    });
  }
  if (pipePrevBtn) {
    pipePrevBtn.addEventListener("click", function () {
      clearPipeTimer();
      pipeState.playback = "Paused";
      pipeState.stage = (pipeState.stage + I18N.pipeline.length - 1) % I18N.pipeline.length;
      renderPipeline();
    });
  }
  if (pipeNextBtn) {
    pipeNextBtn.addEventListener("click", function () {
      clearPipeTimer();
      pipeState.playback = "Paused";
      pipeState.stage = (pipeState.stage + 1) % I18N.pipeline.length;
      renderPipeline();
    });
  }
  if (pipeResetBtn) {
    pipeResetBtn.addEventListener("click", function () {
      clearPipeTimer();
      pipeState.playback = "Paused";
      pipeState.stage = 0;
      renderPipeline();
    });
  }
  pipeNodes.forEach(function (node) {
    function pick() {
      clearPipeTimer();
      pipeState.playback = "Paused";
      pipeState.stage = parseInt(node.getAttribute("data-stage"), 10) || 0;
      renderPipeline();
    }
    node.addEventListener("click", pick);
    node.addEventListener("keydown", function (ev) {
      if (ev.key === "Enter" || ev.key === " ") {
        ev.preventDefault();
        pick();
      }
    });
  });

  var wsBody = document.getElementById("arch-ws-body");
  function renderWorkspaceTable() {
    if (!wsBody) return;
    var l = lang();
    clearEl(wsBody);
    I18N.workspace.forEach(function (item) {
      var tr = document.createElement("tr");
      var td = document.createElement("td");
      td.appendChild(makeEl("code", "", item.pkg));
      tr.appendChild(td);
      tr.appendChild(makeEl("td", "", item[l] || item.en));
      wsBody.appendChild(tr);
    });
  }

  /* --------------------------------------------------------------------------
   * 6. Live Daemon Health Tester FSM (WEB-3)
   *    DaemonCheckState:
   *      { kind: "Idle" }
   *    | { kind: "Loading", reqId, endpoint, abort, timerId }
   *    | { kind: "Online", endpoint, ms, body }
   *    | { kind: "HttpError", endpoint, status, ms, body }
   *    | { kind: "InvalidUrl" }
   *    | { kind: "NetworkError" }
   * -------------------------------------------------------------------------- */
  var daemonUrl = document.getElementById("daemon-url");
  var daemonPing = document.getElementById("daemon-ping");
  var daemonStatus = document.getElementById("daemon-status");
  var daemonStatusText = document.getElementById("daemon-status-text");
  var daemonJson = document.getElementById("daemon-json");

  function isLoopbackPage() {
    var host = (window.location.hostname || "").toLowerCase();
    return host === "127.0.0.1" || host === "localhost" || host === "[::1]";
  }

  var daemonReqSeq = 0;
  var daemonCheckState = isLoopbackPage() ? { kind: "Idle" } : { kind: "PublicHost" };

  function cancelPendingDaemonCheck() {
    if (daemonCheckState.kind === "Loading") {
      if (daemonCheckState.timerId) clearTimeout(daemonCheckState.timerId);
      if (daemonCheckState.abort) daemonCheckState.abort.abort();
      daemonReqSeq += 1;
    }
  }

  function renderDaemonCheck() {
    if (!daemonStatus || !daemonStatusText || !daemonJson) return;
    var st = daemonCheckState;
    var isPublic = st.kind === "PublicHost";
    if (daemonPing) daemonPing.disabled = isPublic;
    if (daemonUrl) daemonUrl.disabled = isPublic;
    if (isPublic) {
      daemonStatus.setAttribute("data-state", "idle");
      daemonStatus.setAttribute("data-check-kind", "public-host");
      daemonStatusText.textContent = t("api_public_host");
      daemonJson.hidden = true;
      daemonJson.textContent = "";
    } else if (st.kind === "Idle") {
      daemonStatus.setAttribute("data-state", "idle");
      daemonStatus.setAttribute("data-check-kind", "idle");
      daemonStatusText.textContent = t("api_idle");
      daemonJson.hidden = true;
      daemonJson.textContent = "";
    } else if (st.kind === "Loading") {
      daemonStatus.setAttribute("data-state", "loading");
      daemonStatus.setAttribute("data-check-kind", "loading");
      daemonStatusText.textContent = t("api_loading") + " " + st.endpoint + "...";
      daemonJson.hidden = true;
      daemonJson.textContent = "";
    } else if (st.kind === "Online") {
      daemonStatus.setAttribute("data-state", "ok");
      daemonStatus.setAttribute("data-check-kind", "online");
      daemonStatusText.textContent = t("api_online") + " (" + st.ms + " ms): " + st.endpoint;
      daemonJson.textContent = st.body;
      daemonJson.hidden = false;
    } else if (st.kind === "HttpError") {
      daemonStatus.setAttribute("data-state", "offline");
      daemonStatus.setAttribute("data-check-kind", "http-error");
      daemonStatusText.textContent = t("api_http_err") + " " + st.status + " (" + st.ms + " ms)";
      daemonJson.textContent = st.body;
      daemonJson.hidden = false;
    } else if (st.kind === "InvalidUrl") {
      daemonStatus.setAttribute("data-state", "offline");
      daemonStatus.setAttribute("data-check-kind", "invalid-url");
      daemonStatusText.textContent = t("api_invalid_url");
      daemonJson.hidden = true;
      daemonJson.textContent = "";
    } else if (st.kind === "NetworkError") {
      daemonStatus.setAttribute("data-state", "offline");
      daemonStatus.setAttribute("data-check-kind", "network-error");
      daemonStatusText.textContent = t("api_offline");
      daemonJson.hidden = true;
      daemonJson.textContent = "";
    }
  }

  function formatBodyText(body) {
    try {
      return JSON.stringify(JSON.parse(body), null, 2);
    } catch (_) {
      return body;
    }
  }

  function pingDaemon() {
    if (!isLoopbackPage()) return;
    if (!daemonUrl || !daemonStatus || !daemonStatusText || !daemonJson) return;
    cancelPendingDaemonCheck();

    var raw = (daemonUrl.value || "").trim().replace(/\/+$/, "");
    var parsed;
    try {
      parsed = new URL(raw);
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
        throw new Error("scheme");
      }
    } catch (_) {
      daemonCheckState = { kind: "InvalidUrl" };
      renderDaemonCheck();
      return;
    }

    var reqId = ++daemonReqSeq;
    var endpoint = parsed.origin + "/api/health";
    var ctrl = "AbortController" in window ? new AbortController() : null;
    var timerId = ctrl ? setTimeout(function () { ctrl.abort(); }, 3000) : 0;
    var t0 = performance.now();

    daemonCheckState = {
      kind: "Loading",
      reqId: reqId,
      endpoint: endpoint,
      abort: ctrl,
      timerId: timerId
    };
    renderDaemonCheck();

    fetch(endpoint, { method: "GET", mode: "cors", signal: ctrl ? ctrl.signal : undefined })
      .then(function (resp) {
        return resp.text().then(function (body) {
          if (daemonCheckState.kind !== "Loading" || daemonCheckState.reqId !== reqId) return;
          var ms = Math.round(performance.now() - t0);
          var formatted = formatBodyText(body);
          if (!resp.ok) {
            daemonCheckState = {
              kind: "HttpError",
              endpoint: endpoint,
              status: resp.status,
              ms: ms,
              body: formatted
            };
          } else {
            daemonCheckState = {
              kind: "Online",
              endpoint: endpoint,
              ms: ms,
              body: formatted
            };
          }
          renderDaemonCheck();
        });
      })
      .catch(function () {
        if (daemonCheckState.kind !== "Loading" || daemonCheckState.reqId !== reqId) return;
        daemonCheckState = { kind: "NetworkError" };
        renderDaemonCheck();
      })
      .finally(function () {
        if (timerId) clearTimeout(timerId);
      });
  }

  if (daemonPing) daemonPing.addEventListener("click", pingDaemon);

  /* --------------------------------------------------------------------------
   * 8. Animated Benchmark Bars
   * -------------------------------------------------------------------------- */
  var benchBars = Array.prototype.slice.call(document.querySelectorAll(".docs-bar[data-pct]"));
  function fillBars() {
    benchBars.forEach(function (bar) {
      bar.style.width = bar.getAttribute("data-pct") + "%";
    });
  }
  var reduceMotion = Boolean(reduceMotionMql && reduceMotionMql.matches);
  if (reduceMotion || !("IntersectionObserver" in window)) {
    fillBars();
  } else {
    var benchEl = document.getElementById("bench-bars");
    if (benchEl) {
      var io = new IntersectionObserver(function (entries) {
        if (entries.some(function (e) { return e.isIntersecting; })) {
          fillBars();
          io.disconnect();
        }
      }, { threshold: 0.2 });
      io.observe(benchEl);
    }
  }

  /* --------------------------------------------------------------------------
   * Localization sync (guarded so dark/light toggles do not clobber live state)
   * -------------------------------------------------------------------------- */
  function syncLanguage() {
    if (BUI && BUI.translateDom) BUI.translateDom(I18N.ui);
    document.title = t("page_title");
    renderAllCopyButtons();
    renderCommandBuilder();
    renderCliTable();
    renderFormatSandbox();
    renderTemplatePlayground();
    renderTokensTable();
    renderPipeline();
    renderWorkspaceTable();
    renderDaemonCheck();
  }

  if (BUI && BUI.onChange) {
    BUI.onChange(function (_state, detail) {
      if (!detail || detail.langChanged) {
        syncLanguage();
      }
    });
  }
  syncLanguage();
})();
