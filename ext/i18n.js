/* Shared localization, settings, and CLI helpers for Bloodstream extension pages. */
(function () {
  "use strict";

  var MIN_POPUP_SCALE = 0.85;
  var MAX_POPUP_SCALE = 1.45;
  var SCALE_CACHE_KEY = "bs.popupScale";

  var DEFAULT_CONFIG = {
    daemonUrl: "http://127.0.0.1:7474",
    autoStart: true,
    bleedCue: true,
    popupScale: 1,
    preset: "best",
    connections: 8,
    fragments: 8,
    httpBackend: "auto",
    outputTemplate: "%(title)s [%(id)s].%(ext)s",
    lang: "en",
    theme: "dark"
  };

  var VALID_LANGS = ["en", "nl", "zh"];
  var VALID_THEMES = ["dark", "light"];
  var VALID_PRESETS = ["best", "1080p", "mp3", "opus"];
  var VALID_BACKENDS = ["auto", "blood", "curl"];

  var DICT = {
    en: {
      brandName: "BLOODSTREAM",
      statusChecking: "Checking daemon",
      statusStarting: "Starting local daemon...",
      autoStartedOk: "Daemon started on port {port}",
      setupAutoStartHint: "Enable 1-click auto-start:",
      copySetupBtn: "Copy auto-start setup",
      setupCmdCopied: "Copied — run once in WSL2/Linux terminal from the bloodstream folder.",
      autoStartLabel: "Auto-start daemon",
      autoStartHint: "Automatically discover a free port (7474–7489) and start bloodstream serve via Native Messaging.",
      autoStartOn: "Enabled",
      autoStartOff: "Disabled",
      nativeHostLabel: "Auto-start bridge",
      nativeHostActive: "Installed (v{version})",
      nativeHostMissing: "Not registered yet — run this command once from the bloodstream folder in WSL2/Linux/macOS.",
      extIdLabel: "Extension ID",
      statusOnline: "Daemon online",
      statusOffline: "Daemon offline",
      settingsTitle: "Settings",
      themeToLight: "Switch to light theme",
      themeToDark: "Switch to dark theme",
      targetLabel: "Target",
      rescanTitle: "Rescan current tab",
      currentPage: "Current page",
      detectedSuffix: "detected",
      scanningNote: "Scanning current tab...",
      noStreamsNote: "No direct streams found; sending page URL.",
      restrictedNote: "Restricted tab. Paste an http(s) URL below.",
      manualUrlPlaceholder: "https://example.com/watch",
      kindPage: "PAGE",
      kindHls: "HLS",
      kindDash: "DASH",
      kindVideo: "VID",
      kindAudio: "AUD",
      kindStream: "FILE",
      presetLabel: "Preset",
      presetBest: "Best",
      preset1080: "1080p",
      presetMp3: "MP3",
      presetOpus: "Opus",
      connectionsLabel: "Connections",
      backendLabel: "HTTP backend",
      backendAuto: "Auto",
      backendBlood: "Blood",
      backendCurl: "Curl",
      sendBtn: "Send to daemon",
      sendingBtn: "Sending...",
      copyCliBtn: "Copy CLI command",
      copiedBtn: "Copied",
      openWebBtn: "Open Web App",
      sentOk: "Queued job {id}",
      sentOkGeneric: "Queued in Bloodstream daemon",
      invalidUrl: "Enter a valid http:// or https:// URL.",
      sendErrorOffline: "Daemon unreachable. Copy the CLI command or start bloodstream serve.",
      sendErrorPrefix: "Request failed: ",
      copyError: "Clipboard copy failed.",
      optionsTitle: "Extension Settings",
      optionsBackNote: "Preferences persist locally in browser storage.",
      daemonUrlLabel: "Daemon URL",
      daemonUrlHint: "Local HTTP endpoint started by bloodstream serve.",
      testConnBtn: "Test connection",
      testingConnBtn: "Testing...",
      connOk: "Connected (v{version}, engine: {engine}, port {port})",
      connFail: "Unreachable: {error}",
      defaultPresetLabel: "Default preset",
      defaultConnLabel: "Default connections",
      defaultConnHint: "Parallel HTTP range connections (1 to 16).",
      defaultFragLabel: "Default fragments",
      defaultFragHint: "Concurrent HLS/DASH fragment downloads (1 to 16).",
      defaultBackendLabel: "HTTP backend",
      defaultBackendHint: "Auto uses Blood HTTP with curl fallback.",
      outputTemplateLabel: "Output template",
      outputTemplateHint: "Passed as output_template to POST /api/download.",
      langLabel: "Language",
      themeLabel: "Theme",
      themeDark: "Dark",
      themeLight: "Light",
      popupScaleLabel: "Popup scale",
      popupScaleHint: "Scale popup width and content proportionally (85%–145%). You can also drag the bottom corners.",
      bleedCueLabel: "Page bleed cue",
      bleedCueHint: "Subtle animated crimson drips beneath up to 3 visible detected media elements on the active tab.",
      bleedCueOn: "Enabled",
      bleedCueOff: "Disabled",
      bleedToggleTitle: "Toggle page bleed cue",
      resizeHandleTitle: "Drag to resize · Double-click to reset",
      saveBtn: "Save settings",
      savingBtn: "Saving...",
      resetBtn: "Reset defaults",
      resettingBtn: "Resetting...",
      savedOk: "Settings saved.",
      resetOk: "Defaults restored.",
      invalidDaemonUrl: "Daemon URL must start with http:// or https://."
    },
    nl: {
      brandName: "BLOODSTREAM",
      statusChecking: "Daemon controleren",
      statusStarting: "Lokale daemon starten...",
      autoStartedOk: "Daemon gestart op poort {port}",
      setupAutoStartHint: "Activeer 1-klik auto-start:",
      copySetupBtn: "Kopieer auto-start setup",
      setupCmdCopied: "Gekopieerd — plak eenmalig in WSL2/Linux-terminal vanuit de bloodstream-map.",
      autoStartLabel: "Daemon automatisch starten",
      autoStartHint: "Zoekt automatisch een vrije poort (7474–7489) en start bloodstream serve via Native Messaging.",
      autoStartOn: "Aan",
      autoStartOff: "Uit",
      nativeHostLabel: "Auto-start koppeling",
      nativeHostActive: "Geïnstalleerd (v{version})",
      nativeHostMissing: "Nog niet geregistreerd — draai dit commando eenmalig vanuit de bloodstream-map in WSL2/Linux/macOS.",
      extIdLabel: "Extensie-ID",
      statusOnline: "Daemon online",
      statusOffline: "Daemon offline",
      settingsTitle: "Instellingen",
      themeToLight: "Wissel naar licht thema",
      themeToDark: "Wissel naar donker thema",
      targetLabel: "Doel",
      rescanTitle: "Huidig tabblad opnieuw scannen",
      currentPage: "Huidige pagina",
      detectedSuffix: "gevonden",
      scanningNote: "Huidig tabblad scannen...",
      noStreamsNote: "Geen directe streams gevonden; pagina-URL wordt gebruikt.",
      restrictedNote: "Afgeschermd tabblad. Plak hieronder een http(s)-URL.",
      manualUrlPlaceholder: "https://example.com/watch",
      kindPage: "PAG",
      kindHls: "HLS",
      kindDash: "DASH",
      kindVideo: "VID",
      kindAudio: "AUD",
      kindStream: "FILE",
      presetLabel: "Preset",
      presetBest: "Best",
      preset1080: "1080p",
      presetMp3: "MP3",
      presetOpus: "Opus",
      connectionsLabel: "Verbindingen",
      backendLabel: "HTTP-backend",
      backendAuto: "Auto",
      backendBlood: "Blood",
      backendCurl: "Curl",
      sendBtn: "Stuur naar daemon",
      sendingBtn: "Versturen...",
      copyCliBtn: "Kopieer CLI-commando",
      copiedBtn: "Gekopieerd",
      openWebBtn: "Open Web App",
      sentOk: "Taak {id} in wachtrij",
      sentOkGeneric: "Toegevoegd aan Bloodstream daemon",
      invalidUrl: "Voer een geldige http:// of https:// URL in.",
      sendErrorOffline: "Daemon niet bereikbaar. Kopieer het CLI-commando of start bloodstream serve.",
      sendErrorPrefix: "Aanvraag mislukt: ",
      copyError: "Kopiëren naar klembord mislukt.",
      optionsTitle: "Extensie-instellingen",
      optionsBackNote: "Voorkeuren worden lokaal in de browser opgeslagen.",
      daemonUrlLabel: "Daemon-URL",
      daemonUrlHint: "Lokaal HTTP-adres gestart met bloodstream serve.",
      testConnBtn: "Test verbinding",
      testingConnBtn: "Testen...",
      connOk: "Verbonden (v{version}, engine: {engine}, poort {port})",
      connFail: "Niet bereikbaar: {error}",
      defaultPresetLabel: "Standaard preset",
      defaultConnLabel: "Standaard verbindingen",
      defaultConnHint: "Parallelle HTTP range-verbindingen (1 tot 16).",
      defaultFragLabel: "Standaard fragmenten",
      defaultFragHint: "Gelijktijdige HLS/DASH-fragmenten (1 tot 16).",
      defaultBackendLabel: "HTTP-backend",
      defaultBackendHint: "Auto gebruikt Blood HTTP met curl fallback.",
      outputTemplateLabel: "Uitvoersjabloon",
      outputTemplateHint: "Meegegeven als output_template naar POST /api/download.",
      langLabel: "Taal",
      themeLabel: "Thema",
      themeDark: "Donker",
      themeLight: "Licht",
      popupScaleLabel: "Popup-schaal",
      popupScaleHint: "Schaal popupbreedte en inhoud proportioneel (85%–145%). Je kunt ook aan de onderhoeken slepen.",
      bleedCueLabel: "Pagina-bloedeffect",
      bleedCueHint: "Subtiele rode druppels onder maximaal 3 zichtbare gedetecteerde media-elementen op het actieve tabblad.",
      bleedCueOn: "Aan",
      bleedCueOff: "Uit",
      bleedToggleTitle: "Schakel pagina-bloedeffect aan/uit",
      resizeHandleTitle: "Sleep om te schalen · Dubbelklik voor 100%",
      saveBtn: "Opslaan",
      savingBtn: "Opslaan...",
      resetBtn: "Standaardwaarden",
      resettingBtn: "Herstellen...",
      savedOk: "Instellingen opgeslagen.",
      resetOk: "Standaardwaarden hersteld.",
      invalidDaemonUrl: "Daemon-URL moet beginnen met http:// of https://."
    },
    zh: {
      brandName: "BLOODSTREAM",
      statusChecking: "正在检测守护进程",
      statusStarting: "正在启动本地守护进程...",
      autoStartedOk: "守护进程已在端口 {port} 启动",
      setupAutoStartHint: "启用一键自动启动：",
      copySetupBtn: "复制自动启动安装命令",
      setupCmdCopied: "已复制 — 请在 bloodstream 根目录的 WSL2/Linux 终端中运行一次。",
      autoStartLabel: "自动启动守护进程",
      autoStartHint: "自动探测空闲端口 (7474–7489) 并通过 Native Messaging 启动 bloodstream serve。",
      autoStartOn: "开启",
      autoStartOff: "关闭",
      nativeHostLabel: "自动启动桥接",
      nativeHostActive: "已安装 (v{version})",
      nativeHostMissing: "尚未注册 — 请在 bloodstream 根目录的 WSL2/Linux/macOS 终端中运行一次下方命令。",
      extIdLabel: "扩展 ID",
      statusOnline: "守护进程在线",
      statusOffline: "守护进程离线",
      settingsTitle: "设置",
      themeToLight: "切换到浅色主题",
      themeToDark: "切换到深色主题",
      targetLabel: "目标",
      rescanTitle: "重新扫描当前标签页",
      currentPage: "当前页面",
      detectedSuffix: "已检测",
      scanningNote: "正在扫描当前标签页...",
      noStreamsNote: "未检测到直连流，将发送当前页面链接。",
      restrictedNote: "受限页面，请在下方粘贴 http(s) 链接。",
      manualUrlPlaceholder: "https://example.com/watch",
      kindPage: "PAGE",
      kindHls: "HLS",
      kindDash: "DASH",
      kindVideo: "VID",
      kindAudio: "AUD",
      kindStream: "FILE",
      presetLabel: "预设",
      presetBest: "最佳",
      preset1080: "1080p",
      presetMp3: "MP3",
      presetOpus: "Opus",
      connectionsLabel: "连接数",
      backendLabel: "HTTP 后端",
      backendAuto: "Auto",
      backendBlood: "Blood",
      backendCurl: "Curl",
      sendBtn: "发送到守护进程",
      sendingBtn: "发送中...",
      copyCliBtn: "复制 CLI 命令",
      copiedBtn: "已复制",
      openWebBtn: "打开 Web 应用",
      sentOk: "已入队任务 {id}",
      sentOkGeneric: "已发送至 Bloodstream 守护进程",
      invalidUrl: "请输入有效的 http:// 或 https:// 链接。",
      sendErrorOffline: "无法连接守护进程，请复制 CLI 命令或启动 bloodstream serve。",
      sendErrorPrefix: "请求失败: ",
      copyError: "复制剪贴板失败。",
      optionsTitle: "扩展设置",
      optionsBackNote: "设置仅保存在本地浏览器存储中。",
      daemonUrlLabel: "守护进程地址",
      daemonUrlHint: "由 bloodstream serve 启动的本地 HTTP 地址。",
      testConnBtn: "测试连接",
      testingConnBtn: "测试中...",
      connOk: "已连接 (v{version}, 引擎: {engine}, 端口 {port})",
      connFail: "无法连接: {error}",
      defaultPresetLabel: "默认预设",
      defaultConnLabel: "默认连接数",
      defaultConnHint: "并行 HTTP Range 连接数 (1 到 16)。",
      defaultFragLabel: "默认分片并发",
      defaultFragHint: "并行 HLS/DASH 分片下载数 (1 到 16)。",
      defaultBackendLabel: "HTTP 后端",
      defaultBackendHint: "Auto 默认使用 Blood HTTP，必要时回退到 curl。",
      outputTemplateLabel: "输出模板",
      outputTemplateHint: "作为 output_template 提交到 POST /api/download。",
      langLabel: "语言",
      themeLabel: "主题",
      themeDark: "深色",
      themeLight: "浅色",
      popupScaleLabel: "弹窗缩放",
      popupScaleHint: "按比例缩放弹窗宽度与内容（85%–145%），也可拖动底部边角调整。",
      bleedCueLabel: "页面渗红提示",
      bleedCueHint: "在当前标签页最多 3 个可见的已检测媒体元素底部显示轻量红色渗滴提示。",
      bleedCueOn: "开启",
      bleedCueOff: "关闭",
      bleedToggleTitle: "切换页面渗红提示",
      resizeHandleTitle: "拖动缩放 · 双击重置 100%",
      saveBtn: "保存设置",
      savingBtn: "保存中...",
      resetBtn: "恢复默认",
      resettingBtn: "恢复中...",
      savedOk: "设置已保存。",
      resetOk: "已恢复默认设置。",
      invalidDaemonUrl: "守护进程地址必须以 http:// 或 https:// 开头。"
    }
  };

  function clampInt(val, min, max, fallback) {
    var n = parseInt(val, 10);
    if (isNaN(n)) return fallback;
    if (n < min) return min;
    if (n > max) return max;
    return n;
  }

  function normalizeDaemonUrl(raw) {
    if (typeof raw !== "string") return "";
    var trimmed = raw.trim();
    if (!trimmed) return "";
    try {
      var u = new URL(trimmed);
      if (u.protocol !== "http:" && u.protocol !== "https:") return "";
      return trimmed.replace(/\/+$/, "");
    } catch (_) {
      return "";
    }
  }

  function isHttpUrl(raw) {
    if (typeof raw !== "string") return false;
    var trimmed = raw.trim();
    if (!trimmed) return false;
    try {
      var u = new URL(trimmed);
      return u.protocol === "http:" || u.protocol === "https:";
    } catch (_) {
      return false;
    }
  }

  function clampScale(val) {
    var n = parseFloat(val);
    if (!isFinite(n)) return 1;
    if (n < MIN_POPUP_SCALE) n = MIN_POPUP_SCALE;
    if (n > MAX_POPUP_SCALE) n = MAX_POPUP_SCALE;
    return Math.round(n * 100) / 100;
  }

  function applyPopupScale(scale) {
    var s = clampScale(scale);
    document.documentElement.style.setProperty("--popup-scale", String(s));
    try {
      window.localStorage.setItem(SCALE_CACHE_KEY, String(s));
    } catch (_) {}
    return s;
  }

  function normalizeConfig(raw) {
    var cfg = Object.assign({}, DEFAULT_CONFIG, raw || {});
    var cleanUrl = normalizeDaemonUrl(cfg.daemonUrl);
    cfg.daemonUrl = cleanUrl || DEFAULT_CONFIG.daemonUrl;
    cfg.autoStart = typeof cfg.autoStart === "boolean" ? cfg.autoStart : DEFAULT_CONFIG.autoStart;
    cfg.bleedCue = typeof cfg.bleedCue === "boolean" ? cfg.bleedCue : DEFAULT_CONFIG.bleedCue;
    cfg.popupScale = clampScale(cfg.popupScale);
    if (VALID_PRESETS.indexOf(cfg.preset) === -1) cfg.preset = DEFAULT_CONFIG.preset;
    if (VALID_BACKENDS.indexOf(cfg.httpBackend) === -1) cfg.httpBackend = DEFAULT_CONFIG.httpBackend;
    if (VALID_LANGS.indexOf(cfg.lang) === -1) cfg.lang = DEFAULT_CONFIG.lang;
    if (VALID_THEMES.indexOf(cfg.theme) === -1) cfg.theme = DEFAULT_CONFIG.theme;
    cfg.connections = clampInt(cfg.connections, 1, 16, DEFAULT_CONFIG.connections);
    cfg.fragments = clampInt(cfg.fragments, 1, 16, DEFAULT_CONFIG.fragments);
    cfg.outputTemplate = typeof cfg.outputTemplate === "string"
      ? cfg.outputTemplate.trim()
      : DEFAULT_CONFIG.outputTemplate;
    return cfg;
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

  function shellQuote(value) {
    return "'" + String(value).replace(/'/g, "'\\''") + "'";
  }

  function buildCliCommand(url, opts) {
    var parts = ["./bloodstream"];
    var preset = presetToPayload(opts.preset);
    if (preset.extract_audio) {
      parts.push("-x", "--audio-format", preset.audio_format);
    } else if (preset.format) {
      parts.push("-f", shellQuote(preset.format));
    }
    var conns = clampInt(opts.connections, 1, 16, DEFAULT_CONFIG.connections);
    var frags = clampInt(opts.fragments, 1, 16, DEFAULT_CONFIG.fragments);
    parts.push("--connections", String(conns));
    parts.push("-N", String(frags));
    if (opts.httpBackend && opts.httpBackend !== "auto") {
      parts.push("--http-backend", opts.httpBackend);
    }
    if (opts.outputTemplate && opts.outputTemplate !== DEFAULT_CONFIG.outputTemplate) {
      parts.push("-o", shellQuote(opts.outputTemplate));
    }
    parts.push(shellQuote(url));
    return parts.join(" ");
  }

  function buildNativeSetupCommand(extensionId) {
    var id = typeof extensionId === "string" ? extensionId.trim() : "";
    var isFirefox = id.indexOf("@") !== -1;
    var arg = isFirefox ? "--firefox-only" : (id || "<extension-id>");
    return "./ext/install-native-host.sh " + arg;
  }

  function translate(lang, key, vars) {
    var pack = DICT[lang] || DICT.en;
    var text = pack[key] != null ? pack[key] : (DICT.en[key] != null ? DICT.en[key] : key);
    if (vars) {
      var names = Object.keys(vars);
      for (var i = 0; i < names.length; i++) {
        text = text.replace("{" + names[i] + "}", String(vars[names[i]]));
      }
    }
    return text;
  }

  function applyTranslations(lang) {
    var safeLang = VALID_LANGS.indexOf(lang) !== -1 ? lang : "en";
    document.documentElement.setAttribute("lang", safeLang === "zh" ? "zh-CN" : safeLang);
    document.documentElement.setAttribute("data-lang", safeLang);

    var nodes = document.querySelectorAll("[data-i18n]");
    for (var i = 0; i < nodes.length; i++) {
      var key = nodes[i].getAttribute("data-i18n");
      nodes[i].textContent = translate(safeLang, key);
    }

    var titles = document.querySelectorAll("[data-i18n-title]");
    for (var j = 0; j < titles.length; j++) {
      var tKey = titles[j].getAttribute("data-i18n-title");
      titles[j].setAttribute("title", translate(safeLang, tKey));
    }

    var arias = document.querySelectorAll("[data-i18n-aria]");
    for (var k = 0; k < arias.length; k++) {
      var aKey = arias[k].getAttribute("data-i18n-aria");
      arias[k].setAttribute("aria-label", translate(safeLang, aKey));
    }

    var placeholders = document.querySelectorAll("[data-i18n-placeholder]");
    for (var m = 0; m < placeholders.length; m++) {
      var pKey = placeholders[m].getAttribute("data-i18n-placeholder");
      placeholders[m].setAttribute("placeholder", translate(safeLang, pKey));
    }
  }

  function applyTheme(theme, lang) {
    var t = VALID_THEMES.indexOf(theme) !== -1 ? theme : "dark";
    document.documentElement.setAttribute("data-theme", t);
    var toggle = document.getElementById("theme-toggle");
    if (toggle) {
      toggle.setAttribute("aria-pressed", t === "light" ? "true" : "false");
      toggle.setAttribute(
        "title",
        translate(lang || "en", t === "dark" ? "themeToLight" : "themeToDark")
      );
      toggle.setAttribute(
        "aria-label",
        translate(lang || "en", t === "dark" ? "themeToLight" : "themeToDark")
      );
    }
  }

  function hasBrowserPromiseApi() {
    return typeof browser !== "undefined" && Boolean(browser) && Boolean(browser.runtime);
  }

  var saveQueue = Promise.resolve();

  function loadConfig() {
    return new Promise(function (resolve) {
      try {
        if (hasBrowserPromiseApi() && browser.storage && browser.storage.local) {
          browser.storage.local.get(DEFAULT_CONFIG).then(function (res) {
            resolve(normalizeConfig(res));
          }, function () {
            resolve(normalizeConfig(DEFAULT_CONFIG));
          });
          return;
        }
        chrome.storage.local.get(DEFAULT_CONFIG, function (res) {
          if (chrome.runtime && chrome.runtime.lastError) {
            resolve(normalizeConfig(DEFAULT_CONFIG));
            return;
          }
          resolve(normalizeConfig(res));
        });
      } catch (_) {
        resolve(normalizeConfig(DEFAULT_CONFIG));
      }
    });
  }

  function writeConfigToStorage(next) {
    return new Promise(function (resolve) {
      try {
        if (hasBrowserPromiseApi() && browser.storage && browser.storage.local) {
          browser.storage.local.set(next).then(function () {
            resolve(next);
          }, function () {
            resolve(next);
          });
          return;
        }
        chrome.storage.local.set(next, function () {
          void (chrome.runtime && chrome.runtime.lastError);
          resolve(next);
        });
      } catch (_) {
        resolve(next);
      }
    });
  }

  function saveConfig(partial) {
    var patch = partial && typeof partial === "object" ? Object.assign({}, partial) : {};
    var task = saveQueue.then(function () {
      return loadConfig().then(function (current) {
        var next = normalizeConfig(Object.assign({}, current, patch));
        return writeConfigToStorage(next);
      });
    });
    saveQueue = task.then(function () {}, function () {});
    return task;
  }

  function sendRuntimeMessage(message) {
    return new Promise(function (resolve) {
      try {
        if (hasBrowserPromiseApi()) {
          browser.runtime.sendMessage(message).then(function (response) {
            resolve(response || { ok: false, error: "No response" });
          }, function (err) {
            resolve({ ok: false, error: String(err && err.message ? err.message : err) });
          });
          return;
        }
        chrome.runtime.sendMessage(message, function (response) {
          if (chrome.runtime.lastError) {
            resolve({ ok: false, error: chrome.runtime.lastError.message });
            return;
          }
          resolve(response || { ok: false, error: "No response" });
        });
      } catch (err) {
        resolve({ ok: false, error: String(err && err.message ? err.message : err) });
      }
    });
  }

  window.BloodstreamI18n = {
    DEFAULT_CONFIG: DEFAULT_CONFIG,
    VALID_LANGS: VALID_LANGS,
    VALID_THEMES: VALID_THEMES,
    VALID_PRESETS: VALID_PRESETS,
    VALID_BACKENDS: VALID_BACKENDS,
    t: translate,
    applyTranslations: applyTranslations,
    applyTheme: applyTheme,
    clampInt: clampInt,
    clampScale: clampScale,
    applyPopupScale: applyPopupScale,
    normalizeDaemonUrl: normalizeDaemonUrl,
    isHttpUrl: isHttpUrl,
    normalizeConfig: normalizeConfig,
    presetToPayload: presetToPayload,
    buildCliCommand: buildCliCommand,
    buildNativeSetupCommand: buildNativeSetupCommand,
    loadConfig: loadConfig,
    saveConfig: saveConfig,
    sendRuntimeMessage: sendRuntimeMessage
  };
})();
