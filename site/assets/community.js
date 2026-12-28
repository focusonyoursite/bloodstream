/* Shared community controls, cached GitHub Stars, Share popover,
 * Overdrive easter egg, and client-side 1200x630 Benchmark Proof Card PNG.
 * Zero external dependencies; keeps CSP connect-src 'self' strict.
 */
(function () {
  "use strict";

  var BDLE_VERSION = "0.1.15"; // @bdle:version
  window.BDLE_VERSION = BDLE_VERSION;
  var REPO_URL = "https://github.com/focusonyoursite/bloodstream";
  var CANONICAL_HOME = "https://bdle.stream/";
  var STARS_CACHE_KEY = "bloodstream.stars.v1";
  var STARS_TTL_MS = 300000;
  var LIKE_KEY = "bloodstream.liked.v1";
  var MARKDOWN_BADGE = "[![Bloodstream Download Engine](https://bdle.stream/assets/brand/bloodstream-lockup-dark.svg)](https://bdle.stream)";

  var COPY = {
    en: {
      star: "Star",
      starFull: "Star on GitHub",
      like: "Like",
      liked: "Liked",
      share: "Share",
      shareTitle: "Share",
      copyLink: "Copy link",
      linkCopied: "Link copied",
      copyBadge: "Copy Markdown badge",
      badgeCopied: "Badge copied",
      copyFailed: "Copy failed",
      nativeShare: "System share",
      close: "Close",
      overdrive: "OVERDRIVE: 16 LANES ENGAGED",
      cardReady: "Proof card downloaded",
      cardFail: "Could not export card",
      cardFaster: "FASTER",
      cardLanes: "{n} parallel lanes",
      cardBaseline: "Single-stream baseline",
      cardFooter: "1.5 ms cold start · Blood v0.0.22 · bdle.stream"
    },
    nl: {
      star: "Star",
      starFull: "Star op GitHub",
      like: "Leuk",
      liked: "Geliked",
      share: "Deel",
      shareTitle: "Delen",
      copyLink: "Kopieer link",
      linkCopied: "Link gekopieerd",
      copyBadge: "Kopieer Markdown-badge",
      badgeCopied: "Badge gekopieerd",
      copyFailed: "Kopiëren mislukt",
      nativeShare: "Systeemdeelmenu",
      close: "Sluiten",
      overdrive: "OVERDRIVE: 16 BANEN ACTIEF",
      cardReady: "Bewijskaart gedownload",
      cardFail: "Kaart exporteren mislukt",
      cardFaster: "SNELLER",
      cardLanes: "{n} parallelle banen",
      cardBaseline: "Single-stream baseline",
      cardFooter: "1.5 ms koude start · Blood v0.0.22 · bdle.stream"
    },
    zh: {
      star: "Star",
      starFull: "GitHub Star",
      like: "点赞",
      liked: "已赞",
      share: "分享",
      shareTitle: "分享",
      copyLink: "复制链接",
      linkCopied: "已复制链接",
      copyBadge: "复制 Markdown 徽章",
      badgeCopied: "已复制徽章",
      copyFailed: "复制失败",
      nativeShare: "系统分享",
      close: "关闭",
      overdrive: "OVERDRIVE: 16 通道全开",
      cardReady: "性能图卡已下载",
      cardFail: "导出图卡失败",
      cardFaster: "更快",
      cardLanes: "{n} 条并行通道",
      cardBaseline: "单流基线",
      cardFooter: "1.5 ms 冷启动 · Blood v0.0.22 · bdle.stream"
    }
  };

  function getLang() {
    var ui = window.BloodstreamUI;
    var lang = ui && typeof ui.getLang === "function" ? ui.getLang() : "en";
    return COPY[lang] ? lang : "en";
  }

  function t(key, vars) {
    var pack = COPY[getLang()] || COPY.en;
    var val = pack[key] != null ? pack[key] : (COPY.en[key] != null ? COPY.en[key] : key);
    if (vars) {
      Object.keys(vars).forEach(function (k) {
        val = val.replace(new RegExp("\\{" + k + "\\}", "g"), String(vars[k]));
      });
    }
    return val;
  }

  function isPublicHttpsHost() {
    var proto = window.location.protocol;
    var host = (window.location.hostname || "").toLowerCase();
    if (proto !== "https:") return false;
    return host !== "localhost" && host !== "127.0.0.1" && host !== "::1" && host !== "[::1]";
  }

  function trackEvent(name, data) {
    try {
      if (typeof window.va === "function") {
        window.va("event", { name: name, data: data || {} });
      }
    } catch (_) {}
  }

  function readLocal(key) {
    try { return window.localStorage.getItem(key); } catch (_) { return null; }
  }

  function writeLocal(key, val) {
    try { window.localStorage.setItem(key, val); } catch (_) {}
  }

  function readSession(key) {
    try { return window.sessionStorage.getItem(key); } catch (_) { return null; }
  }

  function writeSession(key, val) {
    try { window.sessionStorage.setItem(key, val); } catch (_) {}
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

  function showToast(msg) {
    var el = document.getElementById("bs-toast");
    if (!el) {
      el = document.createElement("div");
      el.id = "bs-toast";
      el.className = "bs-toast";
      el.setAttribute("role", "status");
      el.setAttribute("aria-live", "polite");
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.classList.add("is-open");
    if (el._timer) window.clearTimeout(el._timer);
    el._timer = window.setTimeout(function () {
      el.classList.remove("is-open");
    }, 2600);
  }

  function assetBase() {
    var p = window.location.pathname || "/";
    if (p.indexOf("/docs") === 0 || p.indexOf("/app") === 0) {
      return "../assets/";
    }
    return "./assets/";
  }

  /* =========================================================================
   * Cached GitHub Stars (same-origin /api/stars, public HTTPS only)
   * ========================================================================= */
  function formatCompact(n) {
    if (n >= 10000) return (n / 1000).toFixed(0) + "k";
    if (n >= 1000) return (n / 1000).toFixed(1).replace(/\.0$/, "") + "k";
    return String(n);
  }

  function applyStarCount(stars) {
    var badges = document.querySelectorAll("[data-bs-star-count]");
    for (var i = 0; i < badges.length; i++) {
      var b = badges[i];
      if (typeof stars === "number" && stars > 0) {
        b.textContent = formatCompact(stars);
        b.hidden = false;
      } else {
        b.hidden = true;
      }
    }
  }

  function loadStars() {
    if (!isPublicHttpsHost()) return;
    try {
      var cachedRaw = readSession(STARS_CACHE_KEY);
      if (cachedRaw) {
        var cached = JSON.parse(cachedRaw);
        if (cached && typeof cached.ts === "number" && (Date.now() - cached.ts) < STARS_TTL_MS) {
          applyStarCount(cached.stars);
          return;
        }
      }
    } catch (_) {}

    fetch("/api/stars/", { cache: "default" })
      .then(function (res) { return res.ok ? res.json() : null; })
      .then(function (data) {
        if (!data || !data.ok) return;
        var stars = typeof data.stars === "number" ? data.stars : null;
        writeSession(STARS_CACHE_KEY, JSON.stringify({ ts: Date.now(), stars: stars }));
        applyStarCount(stars);
      })
      .catch(function () {});
  }

  function syncStarLabels() {
    var btns = document.querySelectorAll("[data-bs-star-btn]");
    for (var i = 0; i < btns.length; i++) {
      var label = btns[i].querySelector("[data-bs-star-label]");
      if (!label) continue;
      label.textContent = btns[i].getAttribute("data-bs-star-variant") === "short" ? t("star") : t("starFull");
    }
  }

  function bindStarButtons() {
    var btns = document.querySelectorAll("[data-bs-star-btn]");
    for (var i = 0; i < btns.length; i++) {
      btns[i].addEventListener("click", function () {
        trackEvent("bdle_star_click", { page: window.location.pathname });
      });
    }
  }

  /* =========================================================================
   * Honest local Like / Pulse button + WebGL2 shockwave event
   * ========================================================================= */
  var liked = readLocal(LIKE_KEY) === "1";

  function syncLikeButtons() {
    var btns = document.querySelectorAll("[data-bs-like-btn]");
    for (var i = 0; i < btns.length; i++) {
      var btn = btns[i];
      btn.setAttribute("aria-pressed", liked ? "true" : "false");
      btn.classList.toggle("is-liked", liked);
      var label = btn.querySelector("[data-bs-like-label]");
      if (label) label.textContent = liked ? t("liked") : t("like");
    }
  }

  function bindLikeButtons() {
    var btns = document.querySelectorAll("[data-bs-like-btn]");
    for (var i = 0; i < btns.length; i++) {
      btns[i].addEventListener("click", function () {
        liked = !liked;
        writeLocal(LIKE_KEY, liked ? "1" : "0");
        syncLikeButtons();
        if (liked) {
          trackEvent("bdle_like", { page: window.location.pathname });
          try {
            window.dispatchEvent(new CustomEvent("bs-like-pulse"));
          } catch (_) {}
          var all = document.querySelectorAll("[data-bs-like-btn]");
          for (var j = 0; j < all.length; j++) {
            all[j].classList.remove("is-pulsing");
            void all[j].offsetWidth;
            all[j].classList.add("is-pulsing");
          }
        }
      });
    }
  }

  /* =========================================================================
   * Multi-platform Share Popover (and mobile native navigator.share)
   * ========================================================================= */
  var activePopover = null;
  var activeAnchor = null;

  function defaultSharePayload() {
    var metaDesc = document.querySelector('meta[name="description"]');
    var canonical = document.querySelector('link[rel="canonical"]');
    var url = canonical && canonical.getAttribute("href") ? canonical.getAttribute("href") : window.location.href;
    if (!/^https?:/i.test(url)) url = CANONICAL_HOME;
    return {
      title: document.title || "Bloodstream Download Engine (bdle)",
      text: (metaDesc && metaDesc.getAttribute("content")) || "Open-protocol parallel download engine compiled in Blood (bdle.stream).",
      url: url
    };
  }

  function closeSharePopover() {
    if (activePopover && activePopover.parentNode) {
      activePopover.parentNode.removeChild(activePopover);
    }
    if (activeAnchor) {
      activeAnchor.setAttribute("aria-expanded", "false");
    }
    activePopover = null;
    activeAnchor = null;
  }

  function buildShareLinks(payload) {
    var encUrl = encodeURIComponent(payload.url);
    var encTitle = encodeURIComponent(payload.title);
    var encText = encodeURIComponent(payload.text);
    var encBsky = encodeURIComponent(payload.text + " " + payload.url);
    return [
      { id: "x", label: "X / Twitter", href: "https://x.com/intent/tweet?text=" + encText + "&url=" + encUrl },
      { id: "hn", label: "Hacker News", href: "https://news.ycombinator.com/submitlink?u=" + encUrl + "&t=" + encTitle },
      { id: "reddit", label: "Reddit", href: "https://www.reddit.com/submit?url=" + encUrl + "&title=" + encTitle },
      { id: "linkedin", label: "LinkedIn", href: "https://www.linkedin.com/sharing/share-offsite/?url=" + encUrl },
      { id: "bluesky", label: "Bluesky", href: "https://bsky.app/intent/compose?text=" + encBsky }
    ];
  }

  function positionPopover(pop, anchor) {
    var rect = anchor.getBoundingClientRect();
    var popW = pop.offsetWidth || 268;
    var margin = 12;
    var left = rect.left + (rect.width / 2) - (popW / 2);
    if (left < margin) left = margin;
    if (left + popW > window.innerWidth - margin) {
      left = Math.max(margin, window.innerWidth - popW - margin);
    }
    var popH = pop.offsetHeight || 168;
    var spaceBelow = window.innerHeight - rect.bottom - margin;
    var top = rect.bottom + 8;
    if (spaceBelow < popH && (rect.top - popH - 8) > margin) {
      top = rect.top - popH - 8;
    }
    pop.style.left = Math.round(left) + "px";
    pop.style.top = Math.round(top) + "px";
  }

  function openSharePopover(anchor, customPayload) {
    if (activeAnchor === anchor && activePopover) {
      closeSharePopover();
      return;
    }
    closeSharePopover();

    var payload = customPayload || defaultSharePayload();
    var pop = document.createElement("div");
    pop.className = "bs-share-popover";
    pop.setAttribute("role", "dialog");
    pop.setAttribute("aria-label", t("shareTitle"));

    var head = document.createElement("div");
    head.className = "bs-share-head";
    var heading = document.createElement("span");
    heading.textContent = t("shareTitle");
    var closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "bs-share-close";
    closeBtn.setAttribute("aria-label", t("close"));
    closeBtn.textContent = "×";
    closeBtn.addEventListener("click", closeSharePopover);
    head.appendChild(heading);
    head.appendChild(closeBtn);
    pop.appendChild(head);

    var list = document.createElement("div");
    list.className = "bs-share-list";

    var copyBtn = document.createElement("button");
    copyBtn.type = "button";
    copyBtn.className = "bs-share-item";
    copyBtn.textContent = t("copyLink");
    copyBtn.addEventListener("click", function () {
      writeClipboard(payload.url).then(function (ok) {
        copyBtn.textContent = ok ? t("linkCopied") : t("copyFailed");
        if (ok) trackEvent("bdle_share", { target: "copy_link" });
        window.setTimeout(function () {
          if (copyBtn.isConnected) copyBtn.textContent = t("copyLink");
        }, 1400);
      });
    });
    list.appendChild(copyBtn);

    if (navigator.share) {
      var sysBtn = document.createElement("button");
      sysBtn.type = "button";
      sysBtn.className = "bs-share-item";
      sysBtn.textContent = t("nativeShare");
      sysBtn.addEventListener("click", function () {
        trackEvent("bdle_share", { target: "native" });
        navigator.share({ title: payload.title, text: payload.text, url: payload.url })
          .then(closeSharePopover)
          .catch(function () {});
      });
      list.appendChild(sysBtn);
    }

    var grid = document.createElement("div");
    grid.className = "bs-share-grid";
    var links = buildShareLinks(payload);
    for (var i = 0; i < links.length; i++) {
      (function (item) {
        var a = document.createElement("a");
        a.className = "bs-share-item";
        a.href = item.href;
        a.target = "_blank";
        a.rel = "noopener noreferrer";
        a.textContent = item.label;
        a.addEventListener("click", function () {
          trackEvent("bdle_share", { target: item.id });
          closeSharePopover();
        });
        grid.appendChild(a);
      })(links[i]);
    }
    list.appendChild(grid);

    var badgeBtn = document.createElement("button");
    badgeBtn.type = "button";
    badgeBtn.className = "bs-share-item bs-share-item-sep";
    badgeBtn.textContent = t("copyBadge");
    badgeBtn.addEventListener("click", function () {
      writeClipboard(MARKDOWN_BADGE).then(function (ok) {
        badgeBtn.textContent = ok ? t("badgeCopied") : t("copyFailed");
        if (ok) trackEvent("bdle_share", { target: "markdown_badge" });
        window.setTimeout(function () {
          if (badgeBtn.isConnected) badgeBtn.textContent = t("copyBadge");
        }, 1400);
      });
    });
    list.appendChild(badgeBtn);

    pop.appendChild(list);
    document.body.appendChild(pop);
    positionPopover(pop, anchor);
    anchor.setAttribute("aria-expanded", "true");
    activePopover = pop;
    activeAnchor = anchor;
  }

  function handleShareTrigger(anchor, customPayload) {
    var isCoarse = false;
    try {
      isCoarse = Boolean(window.matchMedia && window.matchMedia("(pointer: coarse)").matches);
    } catch (_) {}
    var payload = customPayload || defaultSharePayload();
    if (isCoarse && navigator.share) {
      trackEvent("bdle_share", { target: "native_mobile" });
      navigator.share({ title: payload.title, text: payload.text, url: payload.url })
        .catch(function (err) {
          if (err && err.name === "AbortError") return;
          openSharePopover(anchor, payload);
        });
      return;
    }
    openSharePopover(anchor, payload);
  }

  function syncShareLabels() {
    var btns = document.querySelectorAll("[data-bs-share-btn]");
    for (var i = 0; i < btns.length; i++) {
      var label = btns[i].querySelector("[data-bs-share-label]");
      if (label) label.textContent = t("share");
    }
  }

  function bindShareButtons() {
    var btns = document.querySelectorAll("[data-bs-share-btn]");
    for (var i = 0; i < btns.length; i++) {
      (function (btn) {
        btn.setAttribute("aria-haspopup", "dialog");
        btn.setAttribute("aria-expanded", "false");
        btn.addEventListener("click", function (ev) {
          ev.stopPropagation();
          handleShareTrigger(btn, null);
        });
      })(btns[i]);
    }

    document.addEventListener("click", function (ev) {
      if (!activePopover) return;
      if (activePopover.contains(ev.target)) return;
      if (activeAnchor && activeAnchor.contains(ev.target)) return;
      closeSharePopover();
    });

    document.addEventListener("keydown", function (ev) {
      if (ev.key === "Escape" && activePopover) {
        var back = activeAnchor;
        closeSharePopover();
        if (back && typeof back.focus === "function") back.focus();
      }
    });

    window.addEventListener("resize", function () {
      if (activePopover && activeAnchor) positionPopover(activePopover, activeAnchor);
    });
    window.addEventListener("scroll", function () {
      if (activePopover && activeAnchor) positionPopover(activePopover, activeAnchor);
    }, { passive: true });
  }

  /* =========================================================================
   * Developer Console Welcome & 16-Lane Overdrive Easter Egg
   * ========================================================================= */
  function triggerOverdrive() {
    trackEvent("bdle_overdrive", { page: window.location.pathname });
    showToast(t("overdrive"));
    try {
      window.dispatchEvent(new CustomEvent("bs-overdrive"));
    } catch (_) {}
  }

  function syncVersionElements() {
    var nodes = document.querySelectorAll("[data-bdle-version]");
    for (var i = 0; i < nodes.length; i += 1) {
      var prefix = nodes[i].getAttribute("data-bdle-version-prefix");
      nodes[i].textContent = prefix ? prefix + BDLE_VERSION : BDLE_VERSION;
    }
  }

  function initDevConsole() {
    syncVersionElements();
    window.blood = {
      version: BDLE_VERSION,
      site: "https://bdle.stream",
      repo: REPO_URL,
      overdrive: function () {
        triggerOverdrive();
        return "OVERDRIVE: 16 lanes engaged on Splitscreen Lab.";
      }
    };

    try {
      console.log(
        "%c bdle %c Bloodstream Download Engine v" + BDLE_VERSION + " (Blood v0.0.22)",
        "background:#F04862;color:#07080B;font-weight:700;padding:2px 6px;border-radius:3px;",
        "color:#F3F5F8;font-weight:600;"
      );
      console.log(
        "Source: " + REPO_URL + "\n" +
        "LLM index: https://bdle.stream/llms.txt\n" +
        "Easter egg: press Shift+B or run blood.overdrive()"
      );
    } catch (_) {}

    document.addEventListener("keydown", function (ev) {
      if (!ev.shiftKey || ev.ctrlKey || ev.metaKey || ev.altKey) return;
      if (ev.key !== "B") return;
      var target = ev.target;
      if (target) {
        var tag = (target.tagName || "").toUpperCase();
        if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target.isContentEditable) {
          return;
        }
      }
      if (!document.getElementById("lab")) return;
      triggerOverdrive();
    });
  }

  /* =========================================================================
   * Client-Side 1200x630 Benchmark Proof Card PNG Generator
   * ========================================================================= */
  function loadImage(src) {
    return new Promise(function (resolve) {
      var img = new Image();
      img.onload = function () { resolve(img); };
      img.onerror = function () { resolve(null); };
      img.src = src;
    });
  }

  function roundRectPath(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  function downloadBenchCard(stats) {
    var s = stats || {};
    var ratio = Number(s.ratio) || 9.8;
    var ratioStr = ratio.toFixed(1) + "x";
    var workload = String(s.workload || "50 MiB Range");
    var lanes = Number(s.lanes) || 8;
    var fastRate = Number(s.fastRate) || 497.4;
    var baseRate = Number(s.baseRate) || 50.6;
    var fastMs = Number(s.fastMs) || 101;
    var baseMs = Number(s.baseMs) || 989;
    var isLive = Boolean(s.live);

    var base = assetBase();
    return Promise.all([
      loadImage(base + "brand/mark.svg"),
      loadImage(base + "brand/ai-hoort-erbij.svg")
    ]).then(function (imgs) {
      var bsMark = imgs[0];
      var aheMark = imgs[1];
      var W = 1200;
      var H = 630;
      var canvas = document.createElement("canvas");
      canvas.width = W;
      canvas.height = H;
      var ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("2d context unavailable");

      // Background
      ctx.fillStyle = "#07080B";
      ctx.fillRect(0, 0, W, H);

      // Subtle architectural grid
      ctx.strokeStyle = "rgba(255,255,255,0.035)";
      ctx.lineWidth = 1;
      for (var gx = 60; gx < W; gx += 60) {
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, H);
        ctx.stroke();
      }
      for (var gy = 60; gy < H; gy += 60) {
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(W, gy);
        ctx.stroke();
      }

      // Inner card border
      roundRectPath(ctx, 32, 32, W - 64, H - 64, 14);
      ctx.fillStyle = "#0E1015";
      ctx.fill();
      ctx.strokeStyle = "#222630";
      ctx.lineWidth = 2;
      ctx.stroke();

      // Top accent bar
      ctx.fillStyle = "#F04862";
      ctx.fillRect(32, 32, W - 64, 5);

      // Eyebrow
      ctx.fillStyle = "#9EA5B3";
      ctx.font = "600 18px 'IBM Plex Mono', monospace";
      ctx.fillText(
        "BLOODSTREAM DOWNLOAD ENGINE · BDLE.STREAM" + (isLive ? " · LIVE LOOPBACK" : ""),
        72,
        88
      );

      // Brand row
      if (bsMark) {
        ctx.drawImage(bsMark, 72, 118, 72, 72);
      }
      ctx.fillStyle = "#F3F5F8";
      ctx.font = "700 44px 'IBM Plex Mono', sans-serif";
      ctx.fillText("BLOODSTREAM", bsMark ? 164 : 72, 152);
      ctx.fillStyle = "#F04862";
      ctx.font = "700 22px 'IBM Plex Mono', sans-serif";
      ctx.fillText("DOWNLOAD ENGINE", bsMark ? 164 : 72, 184);

      // Big speedup stamp on right
      roundRectPath(ctx, 810, 108, 318, 128, 10);
      ctx.fillStyle = "#F04862";
      ctx.fill();
      ctx.fillStyle = "#07080B";
      ctx.textAlign = "center";
      ctx.font = "700 66px 'IBM Plex Mono', sans-serif";
      ctx.fillText(ratioStr, 969, 180);
      ctx.font = "700 20px 'IBM Plex Mono', sans-serif";
      ctx.fillText(t("cardFaster"), 969, 214);
      ctx.textAlign = "left";

      // Workload caption
      ctx.fillStyle = "#F3F5F8";
      ctx.font = "600 26px 'IBM Plex Mono', monospace";
      ctx.fillText(workload + " · " + t("cardLanes", { n: lanes }), 72, 272);

      // Comparison bars
      var maxRate = Math.max(fastRate, baseRate, 1);
      var barX = 72;
      var barW = 1056;

      // Fast bar
      ctx.fillStyle = "#F3F5F8";
      ctx.font = "600 22px 'IBM Plex Mono', monospace";
      ctx.fillText("Bloodstream (" + lanes + "-lane)", barX, 328);
      ctx.textAlign = "right";
      ctx.fillText(fastRate.toFixed(1) + " MiB/s  (" + Math.round(fastMs) + " ms)", barX + barW, 328);
      ctx.textAlign = "left";

      roundRectPath(ctx, barX, 344, barW, 34, 6);
      ctx.fillStyle = "#151820";
      ctx.fill();
      var grad = ctx.createLinearGradient(barX, 0, barX + barW, 0);
      grad.addColorStop(0, "#F04862");
      grad.addColorStop(1, "#FF6B4A");
      roundRectPath(ctx, barX, 344, Math.max(36, barW * (fastRate / maxRate)), 34, 6);
      ctx.fillStyle = grad;
      ctx.fill();

      // Baseline bar
      ctx.fillStyle = "#9EA5B3";
      ctx.font = "500 22px 'IBM Plex Mono', monospace";
      ctx.fillText(t("cardBaseline"), barX, 434);
      ctx.textAlign = "right";
      ctx.fillText(baseRate.toFixed(1) + " MiB/s  (" + Math.round(baseMs) + " ms)", barX + barW, 434);
      ctx.textAlign = "left";

      roundRectPath(ctx, barX, 450, barW, 28, 6);
      ctx.fillStyle = "#151820";
      ctx.fill();
      roundRectPath(ctx, barX, 450, Math.max(24, barW * (baseRate / maxRate)), 28, 6);
      ctx.fillStyle = "#373D4C";
      ctx.fill();

      // Footer rule
      ctx.fillStyle = "#222630";
      ctx.fillRect(72, 516, barW, 2);

      // Footer meta
      ctx.fillStyle = "#868FA0";
      ctx.font = "500 17px 'IBM Plex Mono', monospace";
      ctx.fillText(t("cardFooter"), 72, 558);

      // Maker badge (computed from measured text width so it never overlaps)
      ctx.fillStyle = "#F3F5F8";
      ctx.font = "600 17px 'IBM Plex Mono', monospace";
      ctx.textAlign = "right";
      var copyrightText = "© 2026 AI Hoort Erbij";
      var cw = ctx.measureText(copyrightText).width;
      ctx.fillText(copyrightText, W - 72, 558);
      if (aheMark) {
        ctx.drawImage(aheMark, W - 72 - cw - 38, 535, 26, 31);
      }
      ctx.textAlign = "left";

      return new Promise(function (resolve, reject) {
        canvas.toBlob(function (blob) {
          if (!blob) {
            reject(new Error("blob failed"));
            return;
          }
          var url = URL.createObjectURL(blob);
          var a = document.createElement("a");
          a.href = url;
          a.download = "bdle-benchmark-" + ratio.toFixed(1) + "x.png";
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          window.setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
          trackEvent("bdle_card_export", { ratio: ratio.toFixed(1), lanes: lanes });
          showToast(t("cardReady"));
          resolve(true);
        }, "image/png");
      });
    }).catch(function () {
      showToast(t("cardFail"));
      return false;
    });
  }

  function syncAllLabels() {
    syncStarLabels();
    syncLikeButtons();
    syncShareLabels();
  }

  function init() {
    bindStarButtons();
    bindLikeButtons();
    bindShareButtons();
    syncAllLabels();
    loadStars();
    initDevConsole();

    var ui = window.BloodstreamUI;
    if (ui && typeof ui.onLangChange === "function") {
      ui.onLangChange(syncAllLabels);
    }
  }

  window.BloodstreamCommunity = {
    openShare: function (anchor, payload) {
      if (!anchor) return;
      handleShareTrigger(anchor, payload || null);
    },
    downloadBenchCard: downloadBenchCard,
    copyText: writeClipboard,
    showToast: showToast,
    trackEvent: trackEvent,
    overdrive: triggerOverdrive
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
