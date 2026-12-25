/* Interactive widgets & navigation for Bloodstream documentation portal. */
(function () {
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

  /* Inject ink SVG displacement defs */
  var defsHost = document.getElementById("bs-svg-defs");
  if (defsHost && BUI && BUI.svgInkDefs) {
    defsHost.innerHTML = BUI.svgInkDefs();
  }

  /* Copy buttons */
  function copyText(text, btn) {
    function mark(ok) {
      btn.textContent = ok ? t("copied") : t("copy_failed");
      if (ok) btn.classList.add("is-copied");
      setTimeout(function () {
        btn.textContent = t("copy");
        btn.classList.remove("is-copied");
      }, 1400);
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { mark(true); }, function () { fallbackCopy(); });
    } else {
      fallbackCopy();
    }
    function fallbackCopy() {
      try {
        var ta = document.createElement("textarea");
        ta.value = text;
        ta.setAttribute("readonly", "");
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        var ok = document.execCommand("copy");
        document.body.removeChild(ta);
        mark(ok);
      } catch (_) {
        mark(false);
      }
    }
  }

  document.addEventListener("click", function (ev) {
    var btn = ev.target.closest("[data-copy-target]");
    if (!btn) return;
    var target = document.getElementById(btn.getAttribute("data-copy-target"));
    if (!target) return;
    copyText(target.textContent || "", btn);
  });

  /* Mobile sidebar drawer */
  var sidebar = document.getElementById("docs-sidebar");
  var backdrop = document.getElementById("docs-backdrop");
  var openBtn = document.getElementById("docs-drawer-toggle");
  var closeBtn = document.getElementById("docs-drawer-close");

  function setDrawer(open) {
    if (!sidebar || !backdrop || !openBtn) return;
    sidebar.classList.toggle("is-open", open);
    backdrop.hidden = !open;
    openBtn.setAttribute("aria-expanded", open ? "true" : "false");
    if (open && closeBtn) closeBtn.focus();
  }

  if (openBtn) openBtn.addEventListener("click", function () { setDrawer(!sidebar.classList.contains("is-open")); });
  if (closeBtn) closeBtn.addEventListener("click", function () { setDrawer(false); openBtn.focus(); });
  if (backdrop) backdrop.addEventListener("click", function () { setDrawer(false); });
  document.addEventListener("keydown", function (ev) {
    if (ev.key === "Escape" && sidebar && sidebar.classList.contains("is-open")) {
      setDrawer(false);
      if (openBtn) openBtn.focus();
    }
  });
  window.addEventListener("resize", function () {
    if (window.innerWidth > 900 && sidebar && sidebar.classList.contains("is-open")) {
      setDrawer(false);
    }
  });

  var tocLinks = Array.prototype.slice.call(document.querySelectorAll(".docs-toc a[data-section]"));
  tocLinks.forEach(function (link) {
    link.addEventListener("click", function () {
      if (window.innerWidth <= 900) setDrawer(false);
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
   * 2. Live Command Builder + Filterable CLI Table
   * -------------------------------------------------------------------------- */
  var cbState = {
    preset: "best",
    backend: "auto"
  };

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

  function shellQuote(s) {
    if (/^[a-zA-Z0-9_./:@%+=-]+$/.test(s)) return s;
    return '"' + s.replace(/\\/g, "\\\\").replace(/"/g, '\\"') + '"';
  }

  function renderCommandBuilder() {
    if (!cbOutput) return;
    var conn = parseInt(cbConn.value, 10) || 4;
    var frag = parseInt(cbFrag.value, 10) || 8;
    cbConnVal.textContent = String(conn);
    cbFragVal.textContent = String(frag);

    var parts = [{ cls: "tk-k", text: "bloodstream" }];
    var isAudioPreset = cbState.preset === "mp3" || cbState.preset === "opus";

    if (cbState.preset === "best") {
      if (!cbAudio.checked) {
        parts.push({ cls: "tk-t", text: "-f" }, { cls: "tk-s", text: '"bv*+ba/b"' });
      }
    } else if (cbState.preset === "1080p") {
      parts.push({ cls: "tk-t", text: "-f" }, { cls: "tk-s", text: '"bv*[height<=1080][ext=mp4]+ba/b"' });
      parts.push({ cls: "tk-t", text: "--merge-output-format" }, { cls: "tk-f", text: "mp4" });
    } else if (cbState.preset === "720p") {
      parts.push({ cls: "tk-t", text: "-f" }, { cls: "tk-s", text: '"bv*[height<=720][ext=mp4]+ba/b"' });
      parts.push({ cls: "tk-t", text: "--merge-output-format" }, { cls: "tk-f", text: "mp4" });
    } else if (cbState.preset === "mp3") {
      parts.push({ cls: "tk-t", text: "-f" }, { cls: "tk-s", text: '"bestaudio/best"' });
      parts.push({ cls: "tk-t", text: "-x" }, { cls: "tk-t", text: "--audio-format" }, { cls: "tk-f", text: "mp3" });
    } else if (cbState.preset === "opus") {
      parts.push({ cls: "tk-t", text: "-f" }, { cls: "tk-s", text: '"bestaudio/best"' });
      parts.push({ cls: "tk-t", text: "-x" }, { cls: "tk-t", text: "--audio-format" }, { cls: "tk-f", text: "opus" });
    }

    if (cbAudio.checked && !isAudioPreset) {
      parts.push({ cls: "tk-t", text: "-x" });
    }
    parts.push({ cls: "tk-t", text: "--connections" }, { cls: "tk-n", text: String(conn) });
    parts.push({ cls: "tk-t", text: "-N" }, { cls: "tk-n", text: String(frag) });
    if (cbState.backend !== "auto") {
      parts.push({ cls: "tk-t", text: "--http-backend" }, { cls: "tk-f", text: cbState.backend });
    }
    if (cbSubs.checked) {
      parts.push({ cls: "tk-t", text: "--write-subs" }, { cls: "tk-t", text: "--embed-subs" });
    }
    if (cbMeta.checked) {
      parts.push({ cls: "tk-t", text: "--embed-metadata" });
    }
    if (cbChapters.checked) {
      parts.push({ cls: "tk-t", text: "--embed-chapters" });
    }

    var rawUrl = (cbUrl.value || "").trim() || "https://example.com/watch";
    parts.push({ cls: "tk-s", text: shellQuote(rawUrl) });

    clearEl(cbOutput);
    parts.forEach(function (tok, idx) {
      if (idx > 0) cbOutput.appendChild(document.createTextNode(" "));
      cbOutput.appendChild(makeEl("span", tok.cls, tok.text));
    });
  }

  function bindSeg(containerId, attr, onSelect) {
    var box = document.getElementById(containerId);
    if (!box) return;
    box.addEventListener("click", function (ev) {
      var btn = ev.target.closest("button[" + attr + "]");
      if (!btn) return;
      Array.prototype.forEach.call(box.querySelectorAll("button"), function (b) {
        var active = b === btn;
        b.classList.toggle("is-active", active);
        b.setAttribute("aria-pressed", active ? "true" : "false");
      });
      onSelect(btn.getAttribute(attr));
    });
  }

  bindSeg("cb-presets", "data-preset", function (val) {
    cbState.preset = val;
    if (val === "mp3" || val === "opus") cbAudio.checked = true;
    else if (cbAudio.checked) cbAudio.checked = false;
    renderCommandBuilder();
  });
  bindSeg("cb-backend", "data-backend", function (val) {
    cbState.backend = val;
    renderCommandBuilder();
  });
  if (cbAudio) {
    cbAudio.addEventListener("change", function () {
      if (!cbAudio.checked && (cbState.preset === "mp3" || cbState.preset === "opus")) {
        cbState.preset = "best";
        var box = document.getElementById("cb-presets");
        if (box) {
          Array.prototype.forEach.call(box.querySelectorAll("button"), function (b) {
            var active = b.getAttribute("data-preset") === "best";
            b.classList.toggle("is-active", active);
            b.setAttribute("aria-pressed", active ? "true" : "false");
          });
        }
      }
      renderCommandBuilder();
    });
  }
  [cbUrl, cbConn, cbFrag, cbSubs, cbMeta, cbChapters].forEach(function (el) {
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
   * 3. Format Selector DSL Sandbox (faithful JS port of pkg/cli/format_select.blood)
   * -------------------------------------------------------------------------- */
  var SAMPLE_FORMATS = [
    { format_id: "401", ext: "mp4", width: 3840, height: 2160, fps: 60, vcodec: "av01.0.13M.08", acodec: "none", protocol: "https", tbr: 14200, vbr: 14200, abr: 0, asr: 0, filesize: 440401920, language: "", format_note: "2160p60", quality: 10, preference: 0, is_drm: false, has_video: true, has_audio: false },
    { format_id: "313", ext: "webm", width: 3840, height: 2160, fps: 30, vcodec: "vp9", acodec: "none", protocol: "https", tbr: 12800, vbr: 12800, abr: 0, asr: 0, filesize: 396361728, language: "", format_note: "2160p", quality: 10, preference: 0, is_drm: false, has_video: true, has_audio: false },
    { format_id: "299", ext: "mp4", width: 1920, height: 1080, fps: 60, vcodec: "avc1.64002a", acodec: "none", protocol: "https", tbr: 5800, vbr: 5800, abr: 0, asr: 0, filesize: 179306496, language: "", format_note: "1080p60", quality: 9, preference: 0, is_drm: false, has_video: true, has_audio: false },
    { format_id: "137", ext: "mp4", width: 1920, height: 1080, fps: 30, vcodec: "avc1.640028", acodec: "none", protocol: "https", tbr: 4200, vbr: 4200, abr: 0, asr: 0, filesize: 130023424, language: "", format_note: "1080p", quality: 9, preference: 0, is_drm: false, has_video: true, has_audio: false },
    { format_id: "248", ext: "webm", width: 1920, height: 1080, fps: 30, vcodec: "vp9", acodec: "none", protocol: "dash", tbr: 3600, vbr: 3600, abr: 0, asr: 0, filesize: 111149056, language: "", format_note: "1080p", quality: 9, preference: 0, is_drm: false, has_video: true, has_audio: false },
    { format_id: "270", ext: "mp4", width: 1920, height: 1080, fps: 30, vcodec: "avc1.640028", acodec: "none", protocol: "m3u8_native", tbr: 4600, vbr: 4600, abr: 0, asr: 0, filesize: 142606336, language: "", format_note: "HLS 1080p", quality: 9, preference: 0, is_drm: false, has_video: true, has_audio: false },
    { format_id: "22", ext: "mp4", width: 1280, height: 720, fps: 30, vcodec: "avc1.64001f", acodec: "mp4a.40.2", protocol: "https", tbr: 2200, vbr: 2072, abr: 128, asr: 44100, filesize: 68157440, language: "en", format_note: "720p muxed", quality: 7, preference: 0, is_drm: false, has_video: true, has_audio: true },
    { format_id: "136", ext: "mp4", width: 1280, height: 720, fps: 30, vcodec: "avc1.4d401f", acodec: "none", protocol: "dash", tbr: 1600, vbr: 1600, abr: 0, asr: 0, filesize: 49283072, language: "", format_note: "720p", quality: 7, preference: 0, is_drm: false, has_video: true, has_audio: false },
    { format_id: "18", ext: "mp4", width: 640, height: 360, fps: 30, vcodec: "avc1.42001E", acodec: "mp4a.40.2", protocol: "https", tbr: 720, vbr: 624, abr: 96, asr: 44100, filesize: 22020096, language: "en", format_note: "360p muxed", quality: 4, preference: 0, is_drm: false, has_video: true, has_audio: true },
    { format_id: "251", ext: "webm", width: 0, height: 0, fps: 0, vcodec: "none", acodec: "opus", protocol: "https", tbr: 160, vbr: 0, abr: 160, asr: 48000, filesize: 4928307, language: "en", format_note: "medium", quality: 5, preference: 0, is_drm: false, has_video: false, has_audio: true },
    { format_id: "140", ext: "m4a", width: 0, height: 0, fps: 0, vcodec: "none", acodec: "mp4a.40.2", protocol: "https", tbr: 128, vbr: 0, abr: 128, asr: 44100, filesize: 3984588, language: "en", format_note: "medium", quality: 5, preference: 0, is_drm: false, has_video: false, has_audio: true },
    { format_id: "999", ext: "mp4", width: 3840, height: 2160, fps: 60, vcodec: "hev1.1.6.L150", acodec: "ec-3", protocol: "dash", tbr: 18500, vbr: 18116, abr: 384, asr: 48000, filesize: 571473920, language: "en", format_note: "DRM 4K60", quality: 12, preference: 0, is_drm: true, has_video: true, has_audio: true }
  ];

  function fmtBytes(n) {
    if (!n) return "-";
    var mib = n / 1048576;
    return mib >= 100 ? Math.round(mib) + " MiB" : mib.toFixed(1) + " MiB";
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

  function parseFilter(body) {
    var ops = ["!=", "<=", ">=", "*=", "^=", "$=", "=", "<", ">"];
    var found = null;
    for (var i = 0; i < body.length; i++) {
      for (var k = 0; k < ops.length; k++) {
        var op = ops[k];
        if (body.slice(i, i + op.length) === op) {
          found = { pos: i, op: op };
          break;
        }
      }
      if (found) break;
    }
    if (!found) {
      var f = body.trim().toLowerCase();
      var opt = false;
      if (f.endsWith("?") && f.length > 1) {
        opt = true;
        f = f.slice(0, -1).trim();
      }
      return { field: f, op: "=", value: "", optional: opt, truthy: true };
    }
    var field = body.slice(0, found.pos).trim().toLowerCase();
    if (!field) throw new Error("missing field name in [" + body + "]");
    var rhs = body.slice(found.pos + found.op.length).trim();
    var optional = false;
    if (rhs.startsWith("?")) {
      optional = true;
      rhs = rhs.slice(1).trim();
    }
    return { field: field, op: found.op, value: stripQuotes(rhs), optional: optional, truthy: false };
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
    var hv = f.has_video || (f.vcodec && f.vcodec.toLowerCase() !== "none");
    var ha = f.has_audio || (f.acodec && f.acodec.toLowerCase() !== "none");
    if (f.is_drm) return false;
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

  function cmpNum(lhs, present, op, rhsRaw, opt, allowSize) {
    if (!present) return opt;
    var rhs = allowSize ? parseSizeBytes(rhsRaw) : null;
    if (rhs === null) {
      rhs = Number(rhsRaw);
      if (!isFinite(rhs)) return false;
    }
    if (op === "=") return lhs === rhs;
    if (op === "!=") return lhs !== rhs;
    if (op === "<") return lhs < rhs;
    if (op === "<=") return lhs <= rhs;
    if (op === ">") return lhs > rhs;
    if (op === ">=") return lhs >= rhs;
    return false;
  }

  function cmpBool(lhs, op, rhsRaw) {
    var l = String(rhsRaw).trim().toLowerCase();
    var rhs;
    if (l === "true" || l === "1" || l === "yes") rhs = true;
    else if (l === "false" || l === "0" || l === "no") rhs = false;
    else return false;
    return op === "=" ? lhs === rhs : (op === "!=" ? lhs !== rhs : false);
  }

  function cmpStr(lhsRaw, op, rhsRaw, opt) {
    if (!lhsRaw && opt) return true;
    var lhs = String(lhsRaw || "").toLowerCase();
    var rhs = String(rhsRaw || "").toLowerCase();
    if (op === "=") return lhs === rhs;
    if (op === "!=") return lhs !== rhs;
    if (op === "*=") return lhs.indexOf(rhs) !== -1;
    if (op === "^=") return lhs.indexOf(rhs) === 0;
    if (op === "$=") return lhs.endsWith(rhs);
    return false;
  }

  function matchesFilter(f, flt) {
    var n = flt.field;
    if (flt.truthy) {
      if (n === "height") return f.height > 0;
      if (n === "width") return f.width > 0;
      if (n === "fps") return f.fps > 0;
      if (n === "tbr" || n === "br") return f.tbr > 0 || f.vbr > 0 || f.abr > 0;
      if (n === "vbr") return f.vbr > 0;
      if (n === "abr") return f.abr > 0;
      if (n === "asr") return f.asr > 0;
      if (n === "filesize" || n === "size") return f.filesize > 0;
      if (n === "has_video") return f.has_video;
      if (n === "has_audio") return f.has_audio;
      if (n === "is_drm") return f.is_drm;
      if (n === "vcodec") return f.vcodec && f.vcodec !== "none";
      if (n === "acodec") return f.acodec && f.acodec !== "none";
      if (n === "language" || n === "lang") return !!f.language;
      if (n === "format_note" || n === "note") return !!f.format_note;
      if (n === "ext") return !!f.ext;
      return false;
    }
    if (n === "height") return cmpNum(f.height, f.height > 0, flt.op, flt.value, flt.optional, false);
    if (n === "width") return cmpNum(f.width, f.width > 0, flt.op, flt.value, flt.optional, false);
    if (n === "fps") return cmpNum(f.fps, f.fps > 0, flt.op, flt.value, flt.optional, false);
    if (n === "tbr" || n === "br") {
      var br = f.tbr > 0 ? f.tbr : (f.vbr + f.abr);
      return cmpNum(br, br > 0, flt.op, flt.value, flt.optional, false);
    }
    if (n === "vbr") return cmpNum(f.vbr, f.vbr > 0, flt.op, flt.value, flt.optional, false);
    if (n === "abr") return cmpNum(f.abr, f.abr > 0, flt.op, flt.value, flt.optional, false);
    if (n === "asr") return cmpNum(f.asr, f.asr > 0, flt.op, flt.value, flt.optional, false);
    if (n === "filesize" || n === "size") return cmpNum(f.filesize, f.filesize > 0, flt.op, flt.value, flt.optional, true);
    if (n === "quality") return cmpNum(f.quality, true, flt.op, flt.value, flt.optional, false);
    if (n === "preference") return cmpNum(f.preference, true, flt.op, flt.value, flt.optional, false);
    if (n === "is_drm") return cmpBool(f.is_drm, flt.op, flt.value);
    if (n === "has_video") return cmpBool(f.has_video, flt.op, flt.value);
    if (n === "has_audio") return cmpBool(f.has_audio, flt.op, flt.value);
    if (n === "ext") return cmpStr(f.ext, flt.op, flt.value, flt.optional);
    if (n === "vcodec") return cmpStr(f.vcodec, flt.op, flt.value, flt.optional);
    if (n === "acodec") return cmpStr(f.acodec, flt.op, flt.value, flt.optional);
    if (n === "protocol" || n === "proto") return cmpStr(f.protocol, flt.op, flt.value, flt.optional);
    if (n === "language" || n === "lang") return cmpStr(f.language, flt.op, flt.value, flt.optional);
    if (n === "format_note" || n === "note") return cmpStr(f.format_note, flt.op, flt.value, flt.optional);
    if (n === "format_id" || n === "id") return cmpStr(f.format_id, flt.op, flt.value, flt.optional);
    if (n === "resolution") return cmpStr(fmtRes(f), flt.op, flt.value, flt.optional);
    return flt.optional;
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
    else if (f === "size" || f === "filesize") o = cmpNumVal(a.filesize, b.filesize);
    else if (f === "br" || f === "tbr") o = cmpNumVal(a.tbr, b.tbr);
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
      return cmpNumVal(a.abr, b.abr) || cmpNumVal(a.tbr, b.tbr) || cmpNumVal(a.asr, b.asr) || cmpNumVal(a.filesize, b.filesize) || cmpNumVal(extRank(a.ext, true), extRank(b.ext, true));
    }
    return cmpNumVal(a.height, b.height) || cmpNumVal(a.width, b.width) || cmpNumVal(a.fps, b.fps) || cmpNumVal(a.tbr, b.tbr) || cmpNumVal(a.filesize, b.filesize) || cmpNumVal(extRank(a.ext, false), extRank(b.ext, false));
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

  var fmtExprInput = document.getElementById("fmt-expr");
  var fmtSortInput = document.getElementById("fmt-sort");
  var fmtResult = document.getElementById("fmt-result");
  var fmtBody = document.getElementById("fmt-table-body");

  function renderFormatSandbox() {
    if (!fmtExprInput || !fmtBody || !fmtResult) return;
    var raw = (fmtExprInput.value || "").trim();
    var sortKeys = parseSortKeys(fmtSortInput ? fmtSortInput.value : "");
    var matchedSet = {};
    var primaryId = null;
    var audioId = null;
    var statusText = "";
    var isErr = false;

    if (!raw) {
      statusText = t("fmt_res_empty");
      isErr = true;
    } else {
      try {
        var alts = splitTopLevel(raw, "/");
        var picked = null;
        var chosenAlt = "";
        for (var i = 0; i < alts.length; i++) {
          var alt = alts[i].trim();
          if (!alt) continue;
          var expr = parseExpr(alt);
          var pEval = evaluateAtom(expr.primary, sortKeys);
          if (pEval.bestIdx === -1) continue;
          if (!expr.secondary) {
            pEval.matched.forEach(function (id) { matchedSet[id] = true; });
            picked = { primary: SAMPLE_FORMATS[pEval.bestIdx], audio: null, ext: SAMPLE_FORMATS[pEval.bestIdx].ext };
            chosenAlt = alt;
            break;
          }
          var sEval = evaluateAtom(expr.secondary, sortKeys);
          if (sEval.bestIdx === -1) continue;
          pEval.matched.forEach(function (id) { matchedSet[id] = true; });
          sEval.matched.forEach(function (id) { matchedSet[id] = true; });
          var pFmt = SAMPLE_FORMATS[pEval.bestIdx];
          var sFmt = SAMPLE_FORMATS[sEval.bestIdx];
          if (pFmt.format_id === sFmt.format_id) {
            picked = { primary: pFmt, audio: null, sameId: true, ext: pFmt.ext };
          } else {
            picked = { primary: pFmt, audio: sFmt, ext: resolveMergeExt(pFmt, sFmt) };
          }
          chosenAlt = alt;
          break;
        }
        if (!picked) {
          statusText = t("fmt_res_not_found") + " " + raw;
          isErr = true;
        } else {
          primaryId = picked.primary.format_id;
          audioId = picked.audio ? picked.audio.format_id : null;
          if (picked.audio) {
            statusText = t("fmt_res_selected") + " " + primaryId + " + " + audioId + " (" + t("fmt_res_merge") + " ." + picked.ext + ") | " + t("fmt_res_alt") + ": " + chosenAlt;
          } else if (picked.sameId) {
            statusText = t("fmt_res_selected") + " " + primaryId + " (" + t("fmt_res_no_merge") + ", ." + picked.ext + ")";
          } else {
            statusText = t("fmt_res_selected") + " " + primaryId + " (" + t("fmt_res_single") + ", ." + picked.ext + ") | " + t("fmt_res_alt") + ": " + chosenAlt;
          }
          if (picked.primary.is_drm || (picked.audio && picked.audio.is_drm)) {
            statusText += " | " + t("fmt_res_drm_warn");
          }
        }
      } catch (err) {
        statusText = t("fmt_res_err") + " " + err.message;
        isErr = true;
      }
    }

    fmtResult.setAttribute("data-state", isErr ? "error" : "ok");
    escapeText(fmtResult, statusText);

    clearEl(fmtBody);
    SAMPLE_FORMATS.forEach(function (f) {
      var tr = document.createElement("tr");
      var isP = f.format_id === primaryId;
      var isA = f.format_id === audioId;
      var isM = !!matchedSet[f.format_id];
      var state = t("fmt_state_skip");

      if (f.is_drm) tr.classList.add("is-drm");
      if (isP) {
        tr.classList.add("is-selected-primary");
        state = f.is_drm ? t("fmt_state_drm_sel") : t("fmt_state_primary");
      } else if (isA) {
        tr.classList.add("is-selected-audio");
        state = t("fmt_state_audio");
      } else if (isM) {
        tr.classList.add("is-matched");
        state = t("fmt_state_match");
      } else {
        tr.classList.add("is-dimmed");
        state = f.is_drm ? t("fmt_state_drm") : t("fmt_state_skip");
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
      tr.appendChild(makeEl("td", "", state));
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
      fmtExprInput.value = btn.getAttribute("data-expr");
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
   * 5. Interactive Architecture Pipeline Explorer
   * -------------------------------------------------------------------------- */
  var pipeStage = 0;
  var pipeTimer = null;
  var pipePlayBtn = document.getElementById("pipe-play");
  var pipePrevBtn = document.getElementById("pipe-prev");
  var pipeNextBtn = document.getElementById("pipe-next");
  var pipeResetBtn = document.getElementById("pipe-reset");
  var pipeCounter = document.getElementById("pipe-counter");
  var pipeNodes = Array.prototype.slice.call(document.querySelectorAll(".pipe-node[data-stage]"));
  var pipeEdges = Array.prototype.slice.call(document.querySelectorAll(".pipe-edge[data-edge]"));
  var pipeFlows = Array.prototype.slice.call(document.querySelectorAll(".pipe-flow[data-flow]"));

  function renderPipeline() {
    var total = I18N.pipeline.length;
    var l = lang();
    var entry = I18N.pipeline[pipeStage];
    var copy = entry[l] || entry.en;

    if (pipeCounter) pipeCounter.textContent = (pipeStage + 1) + " / " + total;
    document.getElementById("pipe-detail-title").textContent = copy.title;
    document.getElementById("pipe-detail-body").textContent = copy.body;
    document.getElementById("pipe-detail-pkg").textContent = entry.pkg;
    document.getElementById("pipe-detail-io").textContent = copy.io;

    pipeNodes.forEach(function (n) {
      var idx = parseInt(n.getAttribute("data-stage"), 10);
      n.classList.toggle("is-active", idx === pipeStage);
      n.classList.toggle("is-visited", idx < pipeStage);
    });
    pipeEdges.forEach(function (e) {
      var idx = parseInt(e.getAttribute("data-edge"), 10);
      e.classList.toggle("is-active", idx < pipeStage);
    });
    pipeFlows.forEach(function (f) {
      var idx = parseInt(f.getAttribute("data-flow"), 10);
      f.classList.toggle("is-active", idx === pipeStage - 1 || (pipeStage === 0 && idx === 0));
    });
    if (pipePlayBtn) pipePlayBtn.textContent = pipeTimer ? t("pipe_pause") : t("pipe_play");
  }

  function stopPipe() {
    if (pipeTimer) {
      clearInterval(pipeTimer);
      pipeTimer = null;
    }
    if (pipePlayBtn) pipePlayBtn.textContent = t("pipe_play");
  }

  if (pipePlayBtn) {
    pipePlayBtn.addEventListener("click", function () {
      if (pipeTimer) {
        stopPipe();
        return;
      }
      pipeTimer = setInterval(function () {
        pipeStage = (pipeStage + 1) % I18N.pipeline.length;
        renderPipeline();
      }, 2200);
      pipePlayBtn.textContent = t("pipe_pause");
    });
  }
  if (pipePrevBtn) {
    pipePrevBtn.addEventListener("click", function () {
      stopPipe();
      pipeStage = (pipeStage + I18N.pipeline.length - 1) % I18N.pipeline.length;
      renderPipeline();
    });
  }
  if (pipeNextBtn) {
    pipeNextBtn.addEventListener("click", function () {
      stopPipe();
      pipeStage = (pipeStage + 1) % I18N.pipeline.length;
      renderPipeline();
    });
  }
  if (pipeResetBtn) {
    pipeResetBtn.addEventListener("click", function () {
      stopPipe();
      pipeStage = 0;
      renderPipeline();
    });
  }
  pipeNodes.forEach(function (node) {
    function pick() {
      stopPipe();
      pipeStage = parseInt(node.getAttribute("data-stage"), 10);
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
   * 6. Live Daemon Health Tester
   * -------------------------------------------------------------------------- */
  var daemonUrl = document.getElementById("daemon-url");
  var daemonPing = document.getElementById("daemon-ping");
  var daemonStatus = document.getElementById("daemon-status");
  var daemonStatusText = document.getElementById("daemon-status-text");
  var daemonJson = document.getElementById("daemon-json");

  function pingDaemon() {
    if (!daemonUrl || !daemonStatus || !daemonStatusText || !daemonJson) return;
    var raw = (daemonUrl.value || "").trim().replace(/\/+$/, "");
    var parsed;
    try {
      parsed = new URL(raw);
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
        throw new Error("scheme");
      }
    } catch (_) {
      daemonStatus.setAttribute("data-state", "offline");
      daemonStatusText.textContent = t("api_invalid_url");
      daemonJson.hidden = true;
      return;
    }

    var endpoint = parsed.origin + "/api/health";
    daemonStatus.setAttribute("data-state", "loading");
    daemonStatusText.textContent = t("api_loading") + " " + endpoint + "...";
    daemonJson.hidden = true;

    var ctrl = "AbortController" in window ? new AbortController() : null;
    var timer = ctrl ? setTimeout(function () { ctrl.abort(); }, 3000) : null;
    var t0 = performance.now();

    fetch(endpoint, { method: "GET", mode: "cors", signal: ctrl ? ctrl.signal : undefined })
      .then(function (resp) {
        if (timer) clearTimeout(timer);
        var ms = Math.round(performance.now() - t0);
        return resp.text().then(function (body) {
          if (!resp.ok) {
            daemonStatus.setAttribute("data-state", "offline");
            daemonStatusText.textContent = t("api_http_err") + " " + resp.status + " (" + ms + " ms)";
          } else {
            daemonStatus.setAttribute("data-state", "ok");
            daemonStatusText.textContent = t("api_online") + " (" + ms + " ms): " + endpoint;
          }
          try {
            daemonJson.textContent = JSON.stringify(JSON.parse(body), null, 2);
          } catch (_) {
            daemonJson.textContent = body;
          }
          daemonJson.hidden = false;
        });
      })
      .catch(function () {
        if (timer) clearTimeout(timer);
        daemonStatus.setAttribute("data-state", "offline");
        daemonStatusText.textContent = t("api_offline");
        daemonJson.hidden = true;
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
  var reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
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
   * Localization sync
   * -------------------------------------------------------------------------- */
  function syncLanguage() {
    if (BUI && BUI.translateDom) BUI.translateDom(I18N.ui);
    document.title = t("page_title");
    renderCommandBuilder();
    renderCliTable();
    renderFormatSandbox();
    renderTemplatePlayground();
    renderTokensTable();
    renderPipeline();
    renderWorkspaceTable();
  }

  if (BUI && BUI.onChange) {
    BUI.onChange(function () {
      syncLanguage();
    });
  }
  syncLanguage();
})();
