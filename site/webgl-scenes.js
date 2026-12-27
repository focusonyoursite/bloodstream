/* Bloodstream WebGL2 (GLSL 300 es) visual engine with Canvas2D fallbacks.
 * Explicit SceneLifecycle FSM:
 *   Backend:   "WebGL2" | "ContextLost" | "Canvas2D" | "Unavailable"
 *   LoopState: "Suspended" | "IdleVisible" | "Running" | "SingleShot" | "Destroyed"
 * Zero external dependencies, DPR capped at 2, pauses offscreen/hidden, honors reduced motion.
 */
(function () {
  "use strict";

  var reducedMotionMql = null;
  var reducedMotion = false;
  var reducedMotionListeners = [];

  try {
    if (window.matchMedia) {
      reducedMotionMql = window.matchMedia("(prefers-reduced-motion: reduce)");
      reducedMotion = Boolean(reducedMotionMql.matches);
      var onMotionChange = function (ev) {
        reducedMotion = Boolean(ev.matches);
        var list = reducedMotionListeners.slice();
        for (var i = 0; i < list.length; i++) {
          try {
            list[i](reducedMotion);
          } catch (_) {}
        }
      };
      if (reducedMotionMql.addEventListener) {
        reducedMotionMql.addEventListener("change", onMotionChange);
      } else if (reducedMotionMql.addListener) {
        reducedMotionMql.addListener(onMotionChange);
      }
    }
  } catch (_) {
    reducedMotion = false;
  }

  function onReducedMotionChange(fn) {
    if (typeof fn !== "function") return function () {};
    reducedMotionListeners.push(fn);
    var active = true;
    return function () {
      if (!active) return;
      active = false;
      var idx = reducedMotionListeners.indexOf(fn);
      if (idx !== -1) reducedMotionListeners.splice(idx, 1);
    };
  }

  function getThemeIsDark() {
    return document.documentElement.getAttribute("data-theme") !== "light";
  }

  function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
  }

  function subscribeThemeChange(fn) {
    var ui = window.BloodstreamUI;
    if (ui && typeof ui.onThemeChange === "function") {
      return ui.onThemeChange(function () {
        fn();
      });
    }
    var handler = function () { fn(); };
    window.addEventListener("bs-theme-change", handler);
    return function () {
      window.removeEventListener("bs-theme-change", handler);
    };
  }

  function createShader(gl, type, source) {
    var shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      gl.deleteShader(shader);
      return null;
    }
    return shader;
  }

  function createProgram(gl, vsSrc, fsSrc) {
    var vs = createShader(gl, gl.VERTEX_SHADER, vsSrc);
    var fs = createShader(gl, gl.FRAGMENT_SHADER, fsSrc);
    if (!vs || !fs) {
      if (vs) gl.deleteShader(vs);
      if (fs) gl.deleteShader(fs);
      return null;
    }
    var prog = gl.createProgram();
    if (!prog) {
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      return null;
    }
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      gl.deleteProgram(prog);
      return null;
    }
    return prog;
  }

  function initWebGL2(canvas) {
    try {
      var gl = canvas.getContext("webgl2", {
        alpha: false,
        antialias: true,
        powerPreference: "high-performance",
        preserveDrawingBuffer: true
      });
      return gl || null;
    } catch (_) {
      return null;
    }
  }

  function observeVisibility(el, cb) {
    if (typeof IntersectionObserver === "undefined") {
      cb(true);
      return function () {};
    }
    var io = new IntersectionObserver(function (entries) {
      if (entries.length > 0) {
        cb(Boolean(entries[0].isIntersecting));
      }
    }, { threshold: 0.01 });
    io.observe(el);
    return function () { io.disconnect(); };
  }

  function resizeCanvas(canvas, maxDpr) {
    var rect = canvas.getBoundingClientRect();
    var dpr = Math.min(window.devicePixelRatio || 1, maxDpr || 2);
    var w = Math.max(1, Math.round(rect.width * dpr));
    var h = Math.max(1, Math.round(rect.height * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      return { w: w, h: h, cw: rect.width, ch: rect.height, dpr: dpr, changed: true };
    }
    return { w: w, h: h, cw: rect.width, ch: rect.height, dpr: dpr, changed: false };
  }

  /* =========================================================================
   * Shared SceneLifecycle FSM
   *   Backend:   "WebGL2" | "ContextLost" | "Canvas2D" | "Unavailable"
   *   LoopState: "Suspended" | "IdleVisible" | "Running" | "SingleShot" | "Destroyed"
   * ========================================================================= */
  function createSceneLifecycle(opts) {
    var backend = opts.initialBackend || "Unavailable";
    var loopState = "Suspended";
    var rafId = 0;
    var visible = false;
    var pageVisible = typeof document === "undefined" ? true : !document.hidden;
    var needsInitialPaint = true;
    var dirtyWhileSuspended = false;
    var lastTickMs = 0;
    var inTick = false;

    function canDraw() {
      if (opts.canDrawBackend) return Boolean(opts.canDrawBackend(backend));
      return backend === "WebGL2" || backend === "Canvas2D";
    }

    function cancelPendingRaf() {
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
    }

    function scheduleTick(nextLoopState) {
      loopState = nextLoopState;
      if (rafId === 0) {
        rafId = requestAnimationFrame(tick);
      }
    }

    function tick(now) {
      // Clear RAF handle unconditionally before drawing so offscreen suspend/resume never freezes.
      rafId = 0;
      if (loopState === "Destroyed") return;
      if (!visible || !pageVisible || !canDraw()) {
        lastTickMs = 0;
        loopState = "Suspended";
        return;
      }

      var dt = lastTickMs > 0 ? clamp(now - lastTickMs, 0, 100) : 0;
      lastTickMs = now;

      inTick = true;
      try {
        opts.onRender(now, dt, backend);
      } finally {
        inTick = false;
      }

      if (loopState === "Destroyed") {
        cancelPendingRaf();
        return;
      }
      if (!visible || !pageVisible || !canDraw()) {
        cancelPendingRaf();
        lastTickMs = 0;
        loopState = "Suspended";
        return;
      }

      var wantMore = !reducedMotion && Boolean(opts.wantsContinuous && opts.wantsContinuous(now));
      if (wantMore) {
        scheduleTick("Running");
      } else {
        cancelPendingRaf();
        lastTickMs = 0;
        loopState = "IdleVisible";
      }
    }

    function reconcile(reason) {
      if (loopState === "Destroyed") return;
      if (inTick) return;
      if (!visible || !pageVisible || !canDraw()) {
        cancelPendingRaf();
        lastTickMs = 0;
        loopState = "Suspended";
        return;
      }

      var shouldRun = !reducedMotion && Boolean(opts.wantsContinuous && opts.wantsContinuous(performance.now()));
      if (shouldRun) {
        dirtyWhileSuspended = false;
        needsInitialPaint = false;
        scheduleTick("Running");
        return;
      }

      if (needsInitialPaint || dirtyWhileSuspended || reason === "singleShot" || reason === "reducedMotion") {
        dirtyWhileSuspended = false;
        needsInitialPaint = false;
        scheduleTick("SingleShot");
        return;
      }

      cancelPendingRaf();
      lastTickMs = 0;
      loopState = "IdleVisible";
    }

    function requestSingleShot() {
      if (loopState === "Destroyed") return;
      if (inTick) return;
      if (!visible || !pageVisible || !canDraw()) {
        dirtyWhileSuspended = true;
        return;
      }
      if (rafId !== 0) {
        // Already scheduled for next animation frame (Running or SingleShot).
        return;
      }
      dirtyWhileSuspended = false;
      needsInitialPaint = false;
      scheduleTick("SingleShot");
    }

    function setBackend(nextBackend) {
      if (loopState === "Destroyed") return;
      backend = nextBackend;
      if (canDraw()) {
        dirtyWhileSuspended = true;
      }
      reconcile("backend");
    }

    function onVisibilityChange() {
      if (loopState === "Destroyed") return;
      pageVisible = !document.hidden;
      if (pageVisible && loopState === "Suspended") {
        lastTickMs = 0;
      }
      reconcile("pageVisibility");
    }

    function onResize() {
      requestSingleShot();
    }

    var stopIO = observeVisibility(opts.canvas, function (isVisible) {
      if (loopState === "Destroyed") return;
      visible = Boolean(isVisible);
      if (visible && loopState === "Suspended") {
        lastTickMs = 0;
      }
      reconcile("intersection");
    });

    var stopTheme = subscribeThemeChange(function () {
      requestSingleShot();
    });

    var stopMotion = onReducedMotionChange(function () {
      if (loopState === "Destroyed") return;
      dirtyWhileSuspended = true;
      reconcile("reducedMotion");
    });

    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("resize", onResize, { passive: true });

    return {
      getBackend: function () { return backend; },
      getLoopState: function () { return loopState; },
      isVisible: function () { return visible && pageVisible; },
      isDestroyed: function () { return loopState === "Destroyed"; },
      setBackend: setBackend,
      reconcile: reconcile,
      requestSingleShot: requestSingleShot,
      destroy: function () {
        if (loopState === "Destroyed") return;
        loopState = "Destroyed";
        cancelPendingRaf();
        stopIO();
        stopTheme();
        stopMotion();
        document.removeEventListener("visibilitychange", onVisibilityChange);
        window.removeEventListener("resize", onResize);
      }
    };
  }

  /* =========================================================================
   * Shared lazy horror asset loader (zero-failure + procedural fallback)
   * Assets live in ./assets/horror/*.webp; missing/zero-byte files never throw.
   * ========================================================================= */
  var HORROR_ASSET_PATHS = {
    meatSlow: "./assets/horror/meat-1-slow.webp",
    blockFast: "./assets/horror/block-1-fast.webp",
    bloodPool: "./assets/horror/blood-pool-1.webp",
    splatter: "./assets/horror/blood-splatter-screen.webp"
  };

  var horrorAssetCache = {};
  var horrorAssetListeners = [];

  function notifyHorrorAssetListeners() {
    var list = horrorAssetListeners.slice();
    for (var i = 0; i < list.length; i++) {
      try { list[i](); } catch (_) {}
    }
  }

  function onHorrorAssetLoaded(fn) {
    if (typeof fn !== "function") return function () {};
    horrorAssetListeners.push(fn);
    var active = true;
    return function () {
      if (!active) return;
      active = false;
      var idx = horrorAssetListeners.indexOf(fn);
      if (idx !== -1) horrorAssetListeners.splice(idx, 1);
    };
  }

  function getHorrorImage(key) {
    var path = HORROR_ASSET_PATHS[key];
    if (!path || typeof Image === "undefined") return null;
    var entry = horrorAssetCache[key];
    if (!entry) {
      var img = new Image();
      img.decoding = "async";
      entry = { img: img, ready: false, failed: false };
      horrorAssetCache[key] = entry;
      img.addEventListener("load", function () {
        if (img.naturalWidth > 0 && img.naturalHeight > 0) {
          entry.ready = true;
          notifyHorrorAssetListeners();
        } else {
          entry.failed = true;
        }
      });
      img.addEventListener("error", function () {
        entry.failed = true;
      });
      img.src = path;
    }
    return entry.ready && entry.img.naturalWidth > 0 ? entry.img : null;
  }

  function preloadHorrorAssets() {
    getHorrorImage("meatSlow");
    getHorrorImage("blockFast");
    getHorrorImage("bloodPool");
    getHorrorImage("splatter");
  }

  function roundRectPath(ctx, x, y, w, h, r) {
    var rr = Math.min(r, w * 0.5, h * 0.5);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.lineTo(x + w - rr, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
    ctx.lineTo(x + w, y + h - rr);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
    ctx.lineTo(x + rr, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
    ctx.lineTo(x, y + rr);
    ctx.quadraticCurveTo(x, y, x + rr, y);
    ctx.closePath();
  }

  function drawImageContain(ctx, img, cx, cy, maxW, maxH) {
    var iw = img.naturalWidth || img.width || 1;
    var ih = img.naturalHeight || img.height || 1;
    var scale = Math.min(maxW / iw, maxH / ih);
    var dw = iw * scale;
    var dh = ih * scale;
    ctx.drawImage(img, cx - dw * 0.5, cy - dh * 0.5, dw, dh);
    return { w: dw, h: dh };
  }

  function drawProceduralBloodPool(ctx, cx, cy, w, h, dark, alpha) {
    ctx.save();
    ctx.globalAlpha = alpha;
    var rx = w * 0.46;
    var ry = h * 0.42;
    ctx.beginPath();
    var lobes = 14;
    for (var i = 0; i <= lobes; i++) {
      var a = (i / lobes) * Math.PI * 2;
      var wobble = 0.80 + 0.16 * Math.sin(a * 3.0 + 0.6) + 0.08 * Math.cos(a * 5.0 - 0.9);
      var px = cx + Math.cos(a) * rx * wobble;
      var py = cy + Math.sin(a) * ry * wobble;
      if (i === 0) ctx.moveTo(px, py);
      else {
        var pa = ((i - 0.5) / lobes) * Math.PI * 2;
        var cw = 0.86 + 0.14 * Math.sin(pa * 3.0 + 0.6);
        ctx.quadraticCurveTo(cx + Math.cos(pa) * rx * cw * 1.08, cy + Math.sin(pa) * ry * cw * 1.08, px, py);
      }
    }
    ctx.closePath();
    var g = ctx.createRadialGradient(cx - rx * 0.12, cy - ry * 0.15, rx * 0.08, cx, cy, rx * 1.05);
    g.addColorStop(0, dark ? "#1a0205" : "#2f0409");
    g.addColorStop(0.55, dark ? "#4a060e" : "#5c0812");
    g.addColorStop(0.88, dark ? "#6e0d18" : "#8a1120");
    g.addColorStop(1, "rgba(26,2,5,0.2)");
    ctx.fillStyle = g;
    ctx.fill();

    // Wet tungsten rim specular glints
    ctx.strokeStyle = dark ? "rgba(240,72,98,0.42)" : "rgba(255,138,112,0.38)";
    ctx.lineWidth = Math.max(1, h * 0.045);
    ctx.beginPath();
    ctx.ellipse(cx - rx * 0.18, cy - ry * 0.24, rx * 0.34, ry * 0.16, -0.18, 0.2, 2.3);
    ctx.stroke();

    // Satellite droplets
    var drops = [
      [-0.56, 0.24, 0.06], [0.54, 0.32, 0.055], [0.46, -0.34, 0.04],
      [-0.44, -0.38, 0.036], [0.16, 0.56, 0.045]
    ];
    ctx.fillStyle = dark ? "#4d0710" : "#6e0d18";
    for (var d = 0; d < drops.length; d++) {
      ctx.beginPath();
      ctx.ellipse(cx + drops[d][0] * rx * 1.75, cy + drops[d][1] * ry * 1.75, rx * drops[d][2], ry * drops[d][2] * 1.25, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawProceduralVenousSplatter(ctx, cx, cy, size, dark, alpha) {
    ctx.save();
    ctx.globalAlpha = alpha;
    var seed = [
      [0.05, 0.02, 0.18, 0.11, 0.3],
      [-0.18, -0.12, 0.11, 0.06, -0.4],
      [0.24, -0.16, 0.09, 0.05, 0.8],
      [-0.28, 0.19, 0.075, 0.045, 0.2],
      [0.34, 0.22, 0.065, 0.03, -0.5],
      [0.12, -0.31, 0.045, 0.025, 1.1],
      [-0.12, 0.34, 0.042, 0.024, -0.9],
      [0.42, -0.04, 0.038, 0.022, 0.4],
      [-0.40, -0.05, 0.032, 0.018, -0.2],
      [0.22, 0.39, 0.030, 0.019, 0.7]
    ];
    for (var i = 0; i < seed.length; i++) {
      var s = seed[i];
      ctx.save();
      ctx.translate(cx + s[0] * size, cy + s[1] * size);
      ctx.rotate(s[4]);
      ctx.fillStyle = i < 3
        ? (dark ? "#3d050c" : "#610813")
        : (dark ? "#690c18" : "#8f1323");
      ctx.beginPath();
      ctx.ellipse(0, 0, s[2] * size, s[3] * size, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  function drawProceduralMeatSlow(ctx, cx, cy, w, h, dark) {
    ctx.save();
    ctx.translate(cx, cy);
    // Dark wood cutting board base
    ctx.fillStyle = dark ? "rgba(0,0,0,0.45)" : "rgba(12,14,20,0.28)";
    ctx.beginPath();
    ctx.ellipse(0, h * 0.26, w * 0.44, h * 0.16, -0.06, 0, Math.PI * 2);
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(-w * 0.46, h * 0.05);
    ctx.lineTo(w * 0.08, -h * 0.26);
    ctx.lineTo(w * 0.46, h * 0.02);
    ctx.lineTo(-w * 0.06, h * 0.34);
    ctx.closePath();
    var boardGrad = ctx.createLinearGradient(-w * 0.3, -h * 0.2, w * 0.3, h * 0.3);
    boardGrad.addColorStop(0, "#4f321c");
    boardGrad.addColorStop(1, "#2a180d");
    ctx.fillStyle = boardGrad;
    ctx.fill();
    ctx.strokeStyle = "#180d07";
    ctx.lineWidth = Math.max(1, h * 0.025);
    ctx.stroke();

    // Seared raw meat slab
    ctx.beginPath();
    ctx.ellipse(0, -h * 0.04, w * 0.30, h * 0.20, -0.18, 0, Math.PI * 2);
    var meatGrad = ctx.createRadialGradient(-w * 0.08, -h * 0.10, w * 0.04, 0, -h * 0.02, w * 0.32);
    meatGrad.addColorStop(0, "#9c262a");
    meatGrad.addColorStop(0.55, "#6b1116");
    meatGrad.addColorStop(1, "#38070a");
    ctx.fillStyle = meatGrad;
    ctx.fill();
    ctx.strokeStyle = "#c99b7c";
    ctx.lineWidth = Math.max(1.2, h * 0.032);
    ctx.stroke();

    // Pale marbling vein + seared iron mark
    ctx.strokeStyle = "rgba(224,186,162,0.55)";
    ctx.lineWidth = Math.max(1, h * 0.022);
    ctx.beginPath();
    ctx.moveTo(-w * 0.18, -h * 0.08);
    ctx.quadraticCurveTo(0, h * 0.05, w * 0.18, -h * 0.09);
    ctx.stroke();

    ctx.fillStyle = "#1b0506";
    ctx.font = "700 " + Math.max(8, Math.round(h * 0.21)) + "px 'Anton', Impact, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("SLOW", 0, -h * 0.04);
    ctx.restore();
  }

  function drawProceduralStoneBlock(ctx, cx, cy, w, h, dark, labelText) {
    ctx.save();
    ctx.translate(cx, cy);
    // Ground drop shadow
    ctx.fillStyle = dark ? "rgba(0,0,0,0.58)" : "rgba(12,14,20,0.34)";
    ctx.beginPath();
    ctx.ellipse(0, h * 0.42, w * 0.46, h * 0.14, 0, 0, Math.PI * 2);
    ctx.fill();

    // Side extruded depth
    ctx.fillStyle = "#1d2024";
    ctx.beginPath();
    ctx.moveTo(-w * 0.46, -h * 0.30);
    ctx.lineTo(-w * 0.34, -h * 0.44);
    ctx.lineTo(w * 0.46, -h * 0.24);
    ctx.lineTo(w * 0.46, h * 0.26);
    ctx.lineTo(-w * 0.34, h * 0.42);
    ctx.lineTo(-w * 0.46, h * 0.26);
    ctx.closePath();
    ctx.fill();

    // Top basalt plane
    ctx.fillStyle = "#484d54";
    ctx.beginPath();
    ctx.moveTo(-w * 0.46, -h * 0.30);
    ctx.lineTo(-w * 0.34, -h * 0.44);
    ctx.lineTo(w * 0.46, -h * 0.24);
    ctx.lineTo(w * 0.32, -h * 0.08);
    ctx.closePath();
    ctx.fill();

    // Front chiseled face
    var faceGrad = ctx.createLinearGradient(-w * 0.35, -h * 0.18, w * 0.45, h * 0.32);
    faceGrad.addColorStop(0, "#383c42");
    faceGrad.addColorStop(1, "#202328");
    ctx.fillStyle = faceGrad;
    ctx.beginPath();
    ctx.moveTo(-w * 0.34, -h * 0.09);
    ctx.lineTo(w * 0.46, -h * 0.24);
    ctx.lineTo(w * 0.46, h * 0.26);
    ctx.lineTo(-w * 0.34, h * 0.42);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.12)";
    ctx.lineWidth = Math.max(1, h * 0.02);
    ctx.stroke();

    if (labelText) {
      ctx.fillStyle = "#f04862";
      ctx.font = "400 " + Math.max(10, Math.round(h * 0.30)) + "px 'Anton', Impact, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(labelText, w * 0.05, h * 0.08);
    }
    ctx.restore();
  }

  function drawSurgicalTileGrid(ctx, x, y, w, h, dpr, dark, isFast) {
    // Deep slate-teal damp surgical tiles (dark) or sterile porcelain-teal tiles (light)
    var bgGrad = ctx.createLinearGradient(x, y, x, y + h);
    if (dark) {
      if (isFast) {
        bgGrad.addColorStop(0, "#0b1418");
        bgGrad.addColorStop(0.5, "#0d171c");
        bgGrad.addColorStop(1, "#070b0e");
      } else {
        bgGrad.addColorStop(0, "#101b20");
        bgGrad.addColorStop(0.55, "#0d161b");
        bgGrad.addColorStop(1, "#080d11");
      }
    } else {
      bgGrad.addColorStop(0, isFast ? "#e8ecef" : "#e3e8eb");
      bgGrad.addColorStop(1, isFast ? "#d4dde2" : "#ced7dc");
    }
    ctx.fillStyle = bgGrad;
    ctx.fillRect(x, y, w, h);

    var tileW = Math.max(26 * dpr, w * 0.14);
    var tileH = tileW * 0.56;
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();

    // Subtle tile tone variance & dampness streaks
    var cols = Math.ceil(w / tileW) + 1;
    var rows = Math.ceil(h / tileH) + 1;
    for (var r = 0; r < rows; r++) {
      var stagger = (r % 2) * tileW * 0.5;
      for (var c = -1; c < cols; c++) {
        var tx = x + c * tileW + stagger;
        var ty = y + r * tileH;
        var n = Math.sin((r + 1) * 19.3 + (c + 3) * 47.1) * 0.5 + 0.5;
        if (n > 0.56) {
          ctx.fillStyle = dark
            ? "rgba(255,255,255," + ((n - 0.56) * 0.032).toFixed(3) + ")"
            : "rgba(18,38,48," + ((n - 0.56) * 0.055).toFixed(3) + ")";
          ctx.fillRect(tx, ty, tileW, tileH);
        }
      }
    }

    // Grout lines
    ctx.strokeStyle = dark ? "rgba(4,7,10,0.62)" : "rgba(72,92,104,0.18)";
    ctx.lineWidth = Math.max(1, 1.15 * dpr);
    for (var ry = 0; ry <= rows; ry++) {
      var gy = y + ry * tileH;
      ctx.beginPath();
      ctx.moveTo(x, gy);
      ctx.lineTo(x + w, gy);
      ctx.stroke();
    }
    for (var r2 = 0; r2 < rows; r2++) {
      var st = (r2 % 2) * tileW * 0.5;
      var gyTop = y + r2 * tileH;
      for (var c2 = -1; c2 <= cols; c2++) {
        var gx = x + c2 * tileW + st;
        ctx.beginPath();
        ctx.moveTo(gx, gyTop);
        ctx.lineTo(gx, gyTop + tileH);
        ctx.stroke();
      }
    }

    // Soft vertical seepage & tungsten overhead cone
    var cone = ctx.createRadialGradient(x + w * 0.5, y + h * 0.04, 0, x + w * 0.5, y + h * 0.25, Math.max(w, h) * 0.78);
    if (dark) {
      cone.addColorStop(0, isFast ? "rgba(240,72,98,0.11)" : "rgba(244,205,140,0.10)");
      cone.addColorStop(0.55, isFast ? "rgba(92,8,18,0.08)" : "rgba(140,95,42,0.05)");
      cone.addColorStop(1, "rgba(0,0,0,0.46)");
    } else {
      cone.addColorStop(0, isFast ? "rgba(225,38,66,0.07)" : "rgba(218,166,92,0.10)");
      cone.addColorStop(1, "rgba(38,52,60,0.09)");
    }
    ctx.fillStyle = cone;
    ctx.fillRect(x, y, w, h);
    ctx.restore();
  }

  /* =========================================================================
   * 1. HERO STREAM SCENE: Deep obsidian-teal venous nebula + tungsten glints +
   *    8 helical 3D lanes + 4,096 GPU data-packets converging on assembly ring.
   * ========================================================================= */
  var HERO_QUAD_VS = `#version 300 es
  layout(location = 0) in vec2 a_pos;
  out vec2 v_uv;
  void main() {
    v_uv = a_pos * 0.5 + 0.5;
    gl_Position = vec4(a_pos, 0.0, 1.0);
  }`;

  var HERO_NEBULA_FS = `#version 300 es
  precision highp float;
  in vec2 v_uv;
  out vec4 fragColor;
  uniform vec2 u_res;
  uniform float u_time;
  uniform vec2 u_mouse;
  uniform float u_scroll;
  uniform float u_pulse;
  uniform float u_dark;

  float hash(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    float a = hash(i);
    float b = hash(i + vec2(1.0, 0.0));
    float c = hash(i + vec2(0.0, 1.0));
    float d = hash(i + vec2(1.0, 1.0));
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
    for (int i = 0; i < 4; i++) {
      v += a * noise(p);
      p = rot * p * 2.03 + vec2(1.7, 9.2);
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec2 p = (gl_FragCoord.xy - 0.5 * u_res) / max(min(u_res.x, u_res.y), 1.0);
    vec2 m = (u_mouse - 0.5) * vec2(u_res.x / max(u_res.y, 1.0), 1.0);
    float md = length(p - m);
    vec2 warpMouse = normalize(p - m + 1e-4) * exp(-md * 2.8) * 0.14;

    float t = u_time * 0.14;
    vec2 uv = p * 1.65 + warpMouse + vec2(0.0, u_scroll * 0.45);
    vec2 q = vec2(fbm(uv + vec2(t * 0.7, -t * 0.3)), fbm(uv + vec2(5.2, 1.3) - t * 0.45));
    vec2 r = vec2(fbm(uv + 2.4 * q + vec2(1.7, 9.2) + t * 0.25), fbm(uv + 2.2 * q + vec2(8.3, 2.8) - t * 0.2));
    float f = fbm(uv + 2.1 * r);

    float dist = length(p * vec2(0.88, 1.15));
    float ring = exp(-pow(abs(dist - 0.52), 2.0) * 32.0);
    float core = exp(-dist * dist * 2.2);

    float shockR = u_pulse * 1.8;
    float shock = u_pulse > 0.001 && u_pulse < 0.99 ? exp(-pow(abs(dist - shockR), 2.0) * 140.0) * (1.0 - u_pulse) : 0.0;

    float contour = smoothstep(0.46, 0.50, fract(f * 7.5)) * smoothstep(0.55, 0.50, fract(f * 7.5));

    if (u_dark > 0.5) {
      vec3 bg = vec3(0.020, 0.029, 0.036);
      vec3 slateTeal = vec3(0.055, 0.106, 0.125);
      vec3 oxblood = vec3(0.361, 0.031, 0.071);
      vec3 crimson = vec3(0.882, 0.149, 0.259);
      vec3 tungsten = vec3(0.953, 0.800, 0.561);
      vec3 ember = vec3(1.000, 0.420, 0.290);
      float veins = smoothstep(0.30, 0.78, f);
      vec3 col = mix(bg, slateTeal, veins * 0.62);
      col = mix(col, oxblood, smoothstep(0.42, 0.85, f) * (0.48 + core * 0.35));
      col += crimson * pow(clamp(f * 1.12, 0.0, 1.0), 3.3) * (0.46 + core * 0.44);
      col += ember * pow(clamp(r.x * q.y, 0.0, 1.0), 2.5) * (0.24 + ring * 0.30);
      col += crimson * ring * 0.22;
      // Subtle surgical tungsten overhead glint
      float lamp = exp(-length((p - vec2(0.0, 0.48)) * vec2(0.9, 1.65)) * 2.4);
      col += tungsten * lamp * 0.085;
      col += tungsten * contour * 0.068;
      col += mix(crimson, tungsten, 0.38) * shock * 0.65;
      float vig = smoothstep(1.38, 0.18, dist);
      col = mix(vec3(0.012, 0.016, 0.021), col, 0.30 + 0.70 * vig);
      fragColor = vec4(col, 1.0);
    } else {
      vec3 bg = vec3(0.941, 0.953, 0.961);
      vec3 carmine = vec3(0.745, 0.090, 0.188);
      vec3 oxblood = vec3(0.361, 0.031, 0.071);
      vec3 slateTeal = vec3(0.20, 0.27, 0.31);
      vec3 tungsten = vec3(0.745, 0.560, 0.290);
      vec3 col = bg;
      col = mix(col, vec3(0.86, 0.895, 0.918), smoothstep(0.34, 0.82, f) * 0.68);
      col = mix(col, mix(oxblood, carmine, 0.65), pow(clamp(f * 1.05, 0.0, 1.0), 4.0) * (0.15 + core * 0.12));
      col = mix(col, tungsten, ring * 0.08);
      col = mix(col, slateTeal, contour * 0.10);
      col = mix(col, carmine, shock * 0.28);
      fragColor = vec4(col, 1.0);
    }
  }`;

  var HERO_PART_VS = `#version 300 es
  layout(location = 0) in vec4 a_seed;
  uniform vec2 u_res;
  uniform float u_time;
  uniform vec2 u_mouse;
  uniform float u_scroll;
  uniform float u_pulse;
  uniform float u_dpr;
  out float v_heat;
  out float v_alpha;

  void main() {
    float lane = a_seed.x;
    float baseAngle = (lane / 8.0) * 6.2831853;
    float s = fract(a_seed.y + u_time * (0.11 + a_seed.w * 0.14));

    float z = mix(-2.6, 1.35, s);
    float funnel = mix(2.35, 0.34, smoothstep(0.0, 0.82, s)) + 0.18 * sin(s * 3.14159);
    float twist = baseAngle + s * 2.15 + u_time * 0.18 + u_scroll * 0.8;
    float jitter = (a_seed.z - 0.5) * 0.24 * (1.0 - s * 0.55);

    vec3 pos = vec3(
      cos(twist) * (funnel + jitter),
      sin(twist) * (funnel * 0.62 + jitter * 0.7),
      z
    );

    vec2 mOff = (u_mouse - 0.5) * vec2(0.55, -0.35);
    pos.x += mOff.x * (0.4 + s * 0.8);
    pos.y += mOff.y * (0.4 + s * 0.8);

    pos.xy *= (1.0 + u_pulse * exp(-pow((s - u_pulse) * 6.0, 2.0)) * 0.26);

    float depth = 2.6 - pos.z;
    float persp = 1.65 / max(depth, 0.25);
    float aspect = u_res.x / max(u_res.y, 1.0);
    vec2 ndc = vec2(pos.x * persp / max(aspect, 0.65), pos.y * persp);

    gl_Position = vec4(ndc, 0.0, 1.0);
    float size = (1.6 + a_seed.w * 2.4 + smoothstep(0.45, 0.95, s) * 2.6) * persp * u_dpr;
    gl_PointSize = clamp(size, 1.2, 11.0);
    v_heat = clamp(s * 1.12 + a_seed.w * 0.25, 0.0, 1.0);
    v_alpha = smoothstep(0.0, 0.14, s) * smoothstep(1.0, 0.86, s);
  }`;

  var HERO_PART_FS = `#version 300 es
  precision highp float;
  in float v_heat;
  in float v_alpha;
  out vec4 fragColor;
  uniform float u_dark;

  void main() {
    vec2 uv = gl_PointCoord - 0.5;
    float d = length(uv);
    if (d > 0.5) discard;
    float glow = pow(1.0 - d * 2.0, 2.0);
    if (u_dark > 0.5) {
      vec3 c1 = vec3(0.450, 0.047, 0.094);
      vec3 c2 = vec3(0.941, 0.282, 0.384);
      vec3 c3 = vec3(0.965, 0.820, 0.588);
      vec3 col = v_heat < 0.55 ? mix(c1, c2, v_heat / 0.55) : mix(c2, c3, (v_heat - 0.55) / 0.45);
      fragColor = vec4(col * (0.95 + 0.48 * glow), glow * v_alpha * 0.84);
    } else {
      vec3 c1 = vec3(0.478, 0.055, 0.122);
      vec3 c2 = vec3(0.768, 0.094, 0.204);
      vec3 c3 = vec3(0.18, 0.25, 0.29);
      vec3 col = v_heat < 0.65 ? mix(c1, c2, v_heat / 0.65) : mix(c2, c3, (v_heat - 0.65) / 0.35 * 0.5);
      fragColor = vec4(col, glow * v_alpha * 0.52);
    }
  }`;

  function createHeroScene(canvas) {
    if (!canvas) return { triggerPulse: function () {}, destroy: function () {} };

    var gl = initWebGL2(canvas);
    var webglBound = Boolean(gl);
    var nebulaProg = null;
    var partProg = null;
    var quadVao = null;
    var quadBuf = null;
    var partVao = null;
    var partBuf = null;
    var uN = null;
    var uP = null;

    var PARTICLE_COUNT = 4096;
    var seedData = new Float32Array(PARTICLE_COUNT * 4);
    for (var sIdx = 0; sIdx < PARTICLE_COUNT; sIdx++) {
      seedData[sIdx * 4 + 0] = sIdx % 8;
      seedData[sIdx * 4 + 1] = Math.random();
      seedData[sIdx * 4 + 2] = Math.random();
      seedData[sIdx * 4 + 3] = Math.random();
    }

    var fallbackCanvas = null;
    var target2dCanvas = null;
    var ctx2d = null;
    var pts2d = null;

    var mouseX = 0.5;
    var mouseY = 0.5;
    var smoothMX = 0.5;
    var smoothMY = 0.5;
    var pulseStart = -10;
    var startTime = performance.now();

    function clearGlHandles() {
      nebulaProg = null;
      partProg = null;
      quadVao = null;
      quadBuf = null;
      partVao = null;
      partBuf = null;
      uN = null;
      uP = null;
    }

    function deleteGlResources() {
      if (!gl || gl.isContextLost()) {
        clearGlHandles();
        return;
      }
      if (quadBuf) gl.deleteBuffer(quadBuf);
      if (partBuf) gl.deleteBuffer(partBuf);
      if (quadVao) gl.deleteVertexArray(quadVao);
      if (partVao) gl.deleteVertexArray(partVao);
      if (nebulaProg) gl.deleteProgram(nebulaProg);
      if (partProg) gl.deleteProgram(partProg);
      clearGlHandles();
    }

    function initGlResources() {
      if (!gl || gl.isContextLost()) return false;
      deleteGlResources();
      nebulaProg = createProgram(gl, HERO_QUAD_VS, HERO_NEBULA_FS);
      partProg = createProgram(gl, HERO_PART_VS, HERO_PART_FS);
      if (!nebulaProg || !partProg) {
        deleteGlResources();
        return false;
      }

      quadVao = gl.createVertexArray();
      gl.bindVertexArray(quadVao);
      quadBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

      partVao = gl.createVertexArray();
      gl.bindVertexArray(partVao);
      partBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, partBuf);
      gl.bufferData(gl.ARRAY_BUFFER, seedData, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0);
      gl.bindVertexArray(null);

      uN = {
        res: gl.getUniformLocation(nebulaProg, "u_res"),
        time: gl.getUniformLocation(nebulaProg, "u_time"),
        mouse: gl.getUniformLocation(nebulaProg, "u_mouse"),
        scroll: gl.getUniformLocation(nebulaProg, "u_scroll"),
        pulse: gl.getUniformLocation(nebulaProg, "u_pulse"),
        dark: gl.getUniformLocation(nebulaProg, "u_dark")
      };
      uP = {
        res: gl.getUniformLocation(partProg, "u_res"),
        time: gl.getUniformLocation(partProg, "u_time"),
        mouse: gl.getUniformLocation(partProg, "u_mouse"),
        scroll: gl.getUniformLocation(partProg, "u_scroll"),
        pulse: gl.getUniformLocation(partProg, "u_pulse"),
        dpr: gl.getUniformLocation(partProg, "u_dpr"),
        dark: gl.getUniformLocation(partProg, "u_dark")
      };
      return true;
    }

    function ensure2dParticles() {
      if (pts2d) return;
      pts2d = [];
      for (var i = 0; i < 240; i++) {
        pts2d.push({
          lane: i % 8,
          phase: Math.random(),
          spd: 0.09 + Math.random() * 0.14,
          jit: (Math.random() - 0.5) * 38
        });
      }
    }

    function activateCanvas2D() {
      if (ctx2d && target2dCanvas) return true;
      if (!webglBound) {
        try {
          ctx2d = canvas.getContext("2d");
          if (ctx2d) {
            target2dCanvas = canvas;
            ensure2dParticles();
            return true;
          }
        } catch (_) {}
        return false;
      }
      // Never call getContext("2d") on a canvas already bound to "webgl2".
      // Mount a fresh sibling canvas for Canvas2D fallback instead.
      if (!fallbackCanvas && canvas.parentNode) {
        fallbackCanvas = document.createElement("canvas");
        fallbackCanvas.className = canvas.className;
        fallbackCanvas.setAttribute("aria-hidden", "true");
        canvas.style.visibility = "hidden";
        canvas.parentNode.insertBefore(fallbackCanvas, canvas.nextSibling);
      }
      if (fallbackCanvas) {
        try {
          ctx2d = fallbackCanvas.getContext("2d");
          if (ctx2d) {
            target2dCanvas = fallbackCanvas;
            ensure2dParticles();
            return true;
          }
        } catch (_) {}
      }
      return false;
    }

    function detachFallbackCanvas() {
      if (fallbackCanvas && fallbackCanvas.parentNode) {
        fallbackCanvas.parentNode.removeChild(fallbackCanvas);
      }
      fallbackCanvas = null;
      ctx2d = null;
      target2dCanvas = null;
      canvas.style.visibility = "";
    }

    var initialBackend = "Unavailable";
    if (gl && initGlResources()) {
      initialBackend = "WebGL2";
    } else if (activateCanvas2D()) {
      initialBackend = "Canvas2D";
    }

    function drawHeroWebGL2(now) {
      if (!gl || !nebulaProg || !partProg || gl.isContextLost()) return;
      var sz = resizeCanvas(canvas, 2);
      gl.viewport(0, 0, sz.w, sz.h);

      var tSec = (now - startTime) * 0.001;
      var nowSec = now * 0.001;
      var pulseAge = nowSec - pulseStart;
      var pulse = (pulseAge >= 0 && pulseAge < 1.15) ? (pulseAge / 1.15) : 0;

      smoothMX += (mouseX - smoothMX) * 0.08;
      smoothMY += (mouseY - smoothMY) * 0.08;
      var scrollNorm = clamp((window.scrollY || 0) / Math.max(window.innerHeight, 1), 0, 1.5);
      var dark = getThemeIsDark() ? 1.0 : 0.0;

      gl.disable(gl.BLEND);
      gl.useProgram(nebulaProg);
      gl.bindVertexArray(quadVao);
      gl.uniform2f(uN.res, sz.w, sz.h);
      gl.uniform1f(uN.time, reducedMotion ? 2.4 : tSec);
      gl.uniform2f(uN.mouse, smoothMX, smoothMY);
      gl.uniform1f(uN.scroll, scrollNorm);
      gl.uniform1f(uN.pulse, pulse);
      gl.uniform1f(uN.dark, dark);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

      gl.enable(gl.BLEND);
      if (dark > 0.5) {
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
      } else {
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      }
      gl.useProgram(partProg);
      gl.bindVertexArray(partVao);
      gl.uniform2f(uP.res, sz.w, sz.h);
      gl.uniform1f(uP.time, reducedMotion ? 2.4 : tSec);
      gl.uniform2f(uP.mouse, smoothMX, smoothMY);
      gl.uniform1f(uP.scroll, scrollNorm);
      gl.uniform1f(uP.pulse, pulse);
      gl.uniform1f(uP.dpr, sz.dpr);
      gl.uniform1f(uP.dark, dark);
      gl.drawArrays(gl.POINTS, 0, PARTICLE_COUNT);
      gl.bindVertexArray(null);
    }

    function drawHeroCanvas2D(now) {
      if (!ctx2d || !target2dCanvas) return;
      var sz = resizeCanvas(target2dCanvas, 2);
      var w = sz.w, h = sz.h;
      var dark = getThemeIsDark();
      var t = reducedMotion ? 2.4 : (now - startTime) * 0.001;
      var pulseAge = now * 0.001 - pulseStart;
      var pulse = (!reducedMotion && pulseAge >= 0 && pulseAge < 1.15) ? (pulseAge / 1.15) : 0;

      ctx2d.fillStyle = dark ? "#050709" : "#f0f3f5";
      ctx2d.fillRect(0, 0, w, h);

      var cx = w * 0.5, cy = h * 0.52;
      var grad = ctx2d.createRadialGradient(cx, cy, 0, cx, cy, Math.max(w, h) * 0.56);
      if (dark) {
        grad.addColorStop(0, "rgba(180,22,46,0.32)");
        grad.addColorStop(0.38, "rgba(92,8,18,0.22)");
        grad.addColorStop(0.68, "rgba(14,27,32,0.16)");
        grad.addColorStop(1, "rgba(5,7,9,0)");
      } else {
        grad.addColorStop(0, "rgba(180,22,46,0.14)");
        grad.addColorStop(0.55, "rgba(52,70,79,0.06)");
        grad.addColorStop(1, "rgba(240,243,245,0)");
      }
      ctx2d.fillStyle = grad;
      ctx2d.fillRect(0, 0, w, h);

      // Subtle surgical tungsten overhead glint in dark mode
      if (dark) {
        var lampGrad = ctx2d.createRadialGradient(cx, h * 0.08, 0, cx, h * 0.08, Math.max(w, h) * 0.42);
        lampGrad.addColorStop(0, "rgba(243,204,143,0.11)");
        lampGrad.addColorStop(1, "rgba(0,0,0,0)");
        ctx2d.fillStyle = lampGrad;
        ctx2d.fillRect(0, 0, w, h);
      }

      for (var l = 0; l < 8; l++) {
        var a0 = (l / 8) * Math.PI * 2 + t * 0.15;
        ctx2d.beginPath();
        ctx2d.moveTo(cx + Math.cos(a0) * w * 0.55, cy + Math.sin(a0) * h * 0.55);
        ctx2d.quadraticCurveTo(cx + Math.cos(a0 + 0.8) * w * 0.18, cy + Math.sin(a0 + 0.8) * h * 0.18, cx, cy);
        ctx2d.strokeStyle = dark ? "rgba(240,72,98,0.22)" : "rgba(140,18,36,0.15)";
        ctx2d.lineWidth = Math.max(1, sz.dpr);
        ctx2d.stroke();
      }

      if (pulse > 0.001 && pulse < 0.99) {
        ctx2d.beginPath();
        ctx2d.arc(cx, cy, pulse * Math.max(w, h) * 0.55, 0, Math.PI * 2);
        ctx2d.strokeStyle = dark
          ? "rgba(243,204,143," + ((1 - pulse) * 0.42).toFixed(3) + ")"
          : "rgba(196,24,52," + ((1 - pulse) * 0.25).toFixed(3) + ")";
        ctx2d.lineWidth = Math.max(1.5, 2 * sz.dpr);
        ctx2d.stroke();
      }

      for (var p = 0; p < pts2d.length; p++) {
        var pt = pts2d[p];
        var s = (pt.phase + t * pt.spd) % 1;
        var ang = (pt.lane / 8) * Math.PI * 2 + s * 2.1 + t * 0.15;
        var rad = (1 - s) * Math.min(w, h) * 0.58 + pt.jit;
        var px = cx + Math.cos(ang) * rad * 1.15;
        var py = cy + Math.sin(ang) * rad * 0.72;
        ctx2d.fillStyle = dark
          ? (s > 0.65 ? "rgba(243,204,143," + (Math.sin(s * Math.PI) * 0.82) + ")" : "rgba(240,72,98," + (Math.sin(s * Math.PI) * 0.78) + ")")
          : "rgba(165,20,42," + (Math.sin(s * Math.PI) * 0.46) + ")";
        ctx2d.beginPath();
        ctx2d.arc(px, py, (1.5 + s * 2.2) * sz.dpr, 0, Math.PI * 2);
        ctx2d.fill();
      }
    }

    var observeTarget = target2dCanvas || canvas;
    var lifecycle = createSceneLifecycle({
      canvas: observeTarget,
      initialBackend: initialBackend,
      wantsContinuous: function () { return true; },
      onRender: function (now, _dt, backend) {
        if (backend === "WebGL2") {
          drawHeroWebGL2(now);
        } else if (backend === "Canvas2D") {
          drawHeroCanvas2D(now);
        }
      }
    });

    function onMove(ev) {
      if (lifecycle.isDestroyed()) return;
      var activeCanvas = target2dCanvas || canvas;
      var rect = activeCanvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      mouseX = clamp((ev.clientX - rect.left) / rect.width, 0, 1);
      mouseY = clamp(1 - (ev.clientY - rect.top) / rect.height, 0, 1);
    }

    function onContextLost(ev) {
      ev.preventDefault();
      clearGlHandles();
      lifecycle.setBackend("ContextLost");
    }

    function onContextRestored() {
      if (lifecycle.isDestroyed()) return;
      if (initGlResources()) {
        detachFallbackCanvas();
        lifecycle.setBackend("WebGL2");
      } else if (activateCanvas2D()) {
        lifecycle.setBackend("Canvas2D");
      } else {
        lifecycle.setBackend("Unavailable");
      }
    }

    window.addEventListener("pointermove", onMove, { passive: true });
    if (webglBound) {
      canvas.addEventListener("webglcontextlost", onContextLost, false);
      canvas.addEventListener("webglcontextrestored", onContextRestored, false);
    }

    return {
      triggerPulse: function () {
        if (lifecycle.isDestroyed()) return;
        pulseStart = performance.now() * 0.001;
        if (lifecycle.isVisible()) {
          lifecycle.requestSingleShot();
        }
      },
      getLifecycleState: function () {
        return {
          backend: lifecycle.getBackend(),
          loopState: lifecycle.getLoopState(),
          visible: lifecycle.isVisible()
        };
      },
      destroy: function () {
        lifecycle.destroy();
        window.removeEventListener("pointermove", onMove);
        if (webglBound) {
          canvas.removeEventListener("webglcontextlost", onContextLost, false);
          canvas.removeEventListener("webglcontextrestored", onContextRestored, false);
        }
        deleteGlResources();
        detachFallbackCanvas();
      }
    };
  }

  /* =========================================================================
   * 2. SPLITSCREEN LAB SCENE: Forensic-Horror Surgical Diorama
   *    Left:  grimy tiled chamber + sluggish rust/amber conduit + steaming raw
   *           branded meat icon (./assets/horror/meat-1-slow.webp + fallback).
   *    Right: pressurized N-lane arterial glass manifold tubes glowing wet
   *           venous oxblood (#1a0205 -> #5c0812 -> #f04862 meniscus glints)
   *           + carved stone victory proof badge & dark venous pool stamp.
   *    Single-clock SceneLifecycle coordinates simulation & rendering.
   * ========================================================================= */
  var TUNNEL_VS = `#version 300 es
  layout(location = 0) in vec2 a_pos;
  out vec2 v_uv;
  void main() {
    v_uv = a_pos * 0.5 + 0.5;
    gl_Position = vec4(a_pos, 0.0, 1.0);
  }`;

  var TUNNEL_FS = `#version 300 es
  precision highp float;
  in vec2 v_uv;
  out vec4 fragColor;
  uniform vec2 u_res;
  uniform float u_time;
  uniform float u_progress;
  uniform float u_lanes;
  uniform float u_isFast;
  uniform float u_bootStall;
  uniform float u_doneFlash;
  uniform float u_dark;
  uniform float u_arenaBottom;
  uniform float u_arenaTop;
  uniform float u_reduced;
  uniform float u_shake;
  uniform vec2 u_pointer;
  uniform float u_rateNorm;

  const float FLOOR_Y = -0.82;
  const float HALF_SPAN_X = 2.95;

  float hash11(float p) {
    p = fract(p * 0.1031);
    p *= p + 33.33;
    p *= p + p;
    return fract(p);
  }

  // Computes sculptural 3D waveform height (world Y above FLOOR_Y) for one lane ribbon.
  float sampleWaveH(
    float px,
    float laneIdx,
    float laneN,
    float tAnim,
    float prog,
    float isFast,
    float bootStall,
    float rateNorm
  ) {
    float edgeFade = smoothstep(0.0, 0.08, px) * smoothstep(1.0, 0.92, px);
    if (isFast > 0.5) {
      float seed = hash11(laneIdx * 3.17 + 1.91);
      float seed2 = hash11(laneIdx * 7.53 + 4.21);
      float depthNorm = laneN > 1.0 ? laneIdx / (laneN - 1.0) : 0.5;
      float stagger = (seed - 0.5) * 0.13 * sin(clamp(prog, 0.0, 1.0) * 3.14159265);
      float lead = clamp(prog + stagger, 0.0, 1.0);
      float activeMask = prog > 0.005 ? smoothstep(lead + 0.045, lead - 0.025, px) : 0.0;
      float speed = (prog > 0.005 && prog < 0.995) ? (4.4 + rateNorm * 2.2) : 1.55;

      // Multi-octave harmonic arterial waveform
      float w1 = sin(px * (10.5 + seed * 5.0) - tAnim * (speed + seed * 1.4) + laneIdx * 1.85);
      float w2 = sin(px * (22.0 + seed2 * 8.0) - tAnim * (speed * 1.65) + laneIdx * 2.71);
      float w3 = sin(px * 38.0 - tAnim * (speed * 2.25) + seed * 6.2831);
      float rawHarm = 0.54 + 0.24 * w1 + 0.14 * w2 + 0.08 * w3;
      rawHarm = max(0.06, rawHarm);

      // Dramatic central crest envelope tapering toward far headers
      float env = pow(max(0.0, sin(px * 3.14159265)), 0.52);
      float depthShape = 0.80 + 0.36 * (1.0 - abs(depthNorm - 0.45) * 1.6);

      // Traveling high-pressure packet surge + sharp leading wavefront spike
      float surgeCenter = fract(tAnim * (0.28 + seed * 0.16) + seed2);
      float surge = exp(-pow((px - surgeCenter) * 7.5, 2.0)) * 0.52;
      float frontSpike = exp(-pow((px - lead) * 20.0, 2.0)) * step(0.01, prog) * step(prog, 0.992) * 0.62;

      float livingAmp = 0.34 + 0.54 * rateNorm + (prog > 0.005 && prog < 0.995 ? 0.32 : 0.14);
      float activeH = (rawHarm * env * depthShape * livingAmp + surge * env * (0.42 + 0.35 * rateNorm) + frontSpike);

      // Baseline carrier curve ahead of wavefront / when idle
      float idleCarrier = (0.14 + 0.09 * (0.5 + 0.5 * w1)) * edgeFade * depthShape;
      return mix(idleCarrier, max(0.08, activeH * edgeFade), prog > 0.005 ? max(0.32, activeMask) : 1.0);
    }

    // Left pane: single choked amber conduit or faint background reference plane
    if (laneIdx > 0.5) {
      float refW = 0.08 + 0.045 * sin(px * 9.0 - tAnim * 0.6 + laneIdx * 2.1);
      return max(0.02, refW * edgeFade);
    }
    if (bootStall > 0.5) {
      float pulse = 0.5 + 0.5 * sin(tAnim * 9.5);
      float blip = exp(-pow((px - fract(tAnim * 0.35)) * 18.0, 2.0)) * 0.14;
      return (0.045 + 0.025 * pulse + blip) * edgeFade;
    }
    float lead = clamp(prog, 0.0, 1.0);
    float mask = prog > 0.005 ? smoothstep(lead + 0.04, lead - 0.02, px) : 0.0;
    float chop = 0.5 + 0.30 * sin(px * 13.0 - tAnim * 1.15) + 0.20 * sin(px * 27.0 + tAnim * 0.5);
    float crawlFront = exp(-pow((px - lead) * 18.0, 2.0)) * step(0.01, prog) * step(prog, 0.992) * 0.20;
    float idleLow = (0.08 + 0.035 * chop) * edgeFade;
    float actLow = (0.16 + 0.22 * max(0.0, chop) + crawlFront) * edgeFade * (0.72 + 0.35 * rateNorm);
    return mix(idleLow, max(0.05, actLow), prog > 0.005 ? max(0.28, mask) : 1.0);
  }

  // Evaluates one translucent glowing volumetric waveform plane at intersection point hp.
  vec4 shadeWavePlane(
    vec3 hp,
    float laneIdx,
    float laneN,
    float depthNorm,
    float tAnim,
    float prog,
    float isFast,
    float bootStall,
    float rateNorm,
    float dark,
    float isRefl
  ) {
    float px = (hp.x + HALF_SPAN_X) / (HALF_SPAN_X * 2.0);
    if (px < 0.0 || px > 1.0) return vec4(0.0);

    float h = sampleWaveH(px, laneIdx, laneN, tAnim, prog, isFast, bootStall, rateNorm);
    float yRel = hp.y - FLOOR_Y;
    if (yRel < 0.0 || yRel > h + 0.085) return vec4(0.0);

    float edgeFade = smoothstep(0.0, 0.06, px) * smoothstep(1.0, 0.94, px);
    float ridgeDist = abs(yRel - h);

    if (isFast > 0.5) {
      float seed = hash11(laneIdx * 3.17 + 1.91);
      float stagger = (seed - 0.5) * 0.13 * sin(clamp(prog, 0.0, 1.0) * 3.14159265);
      float lead = clamp(prog + stagger, 0.0, 1.0);
      float filled = prog > 0.005 ? smoothstep(lead + 0.04, lead - 0.02, px) : 0.72;
      float yn = clamp(yRel / max(h, 0.001), 0.0, 1.0);

      // Subtle vertical frequency-bar curtain texture
      float bars = 0.84 + 0.16 * smoothstep(0.2, 0.8, abs(sin(px * 96.0 + laneIdx * 1.4)));
      float scanH = 0.90 + 0.10 * sin(yRel * 72.0 - tAnim * 3.2);

      // Volumetric body gradient
      vec3 bodyLow = dark > 0.5 ? vec3(0.14, 0.012, 0.030) : vec3(0.68, 0.12, 0.22);
      vec3 bodyHigh = dark > 0.5 ? vec3(0.86, 0.11, 0.24) : vec3(0.84, 0.10, 0.24);
      vec3 ridgeCol = dark > 0.5 ? vec3(1.00, 0.44, 0.54) : vec3(0.76, 0.06, 0.20);
      vec3 sparkCol = dark > 0.5 ? vec3(1.00, 0.88, 0.82) : vec3(1.00, 0.52, 0.58);

      float bodyMask = smoothstep(h + 0.008, h - 0.016, yRel);
      float bodyAlpha = bodyMask * (0.06 + 0.34 * pow(yn, 1.55)) * bars * scanH * mix(0.45, 1.0, filled);
      // Glowing crest filament + soft halo around peak ridge
      float ridgeCore = exp(-ridgeDist * ridgeDist * 1900.0);
      float ridgeHalo = exp(-ridgeDist * 18.0) * (isRefl > 0.5 ? 0.32 : 0.48);

      // Racing luminous spark pulse along active crest
      float sparkPos = fract(tAnim * (0.36 + seed * 0.18) + laneIdx * 0.27);
      float spark = exp(-pow((px - sparkPos) * 14.0, 2.0)) * ridgeCore * (prog > 0.005 && prog < 0.995 ? 1.25 : 0.48);

      // Front highlight near wavefront edge
      float frontTip = exp(-pow((px - lead) * 26.0, 2.0)) * step(0.01, prog) * step(prog, 0.992);

      // Depth tint so stacked lanes remain unmistakably separated in 3D space
      float depthGain = mix(0.48, 1.05, depthNorm);
      float alpha = clamp((bodyAlpha + (ridgeCore * 0.96 + ridgeHalo * 0.28) * mix(0.55, 1.0, filled)) * edgeFade * depthGain, 0.0, 0.96);

      vec3 col = mix(bodyLow, bodyHigh, pow(yn, 1.15));
      col = mix(col, ridgeCol, clamp(ridgeCore * 0.92 + ridgeHalo * 0.38, 0.0, 1.0));
      col += sparkCol * (spark * 0.95 + frontTip * ridgeCore * 0.85);
      // Subtle atmospheric tint receding into background
      vec3 fogTint = dark > 0.5 ? vec3(0.045, 0.014, 0.024) : vec3(0.92, 0.93, 0.96);
      col = mix(fogTint, col, mix(0.42, 1.0, depthNorm));
      return vec4(col, alpha * (isRefl > 0.5 ? 0.55 : 1.0));
    }

    // Left pane: single choked amber wave + subtle reference horizon planes
    if (laneIdx > 0.5) {
      float refCore = exp(-ridgeDist * ridgeDist * 2400.0);
      vec3 refCol = dark > 0.5 ? vec3(0.32, 0.22, 0.14) : vec3(0.58, 0.52, 0.44);
      return vec4(refCol, refCore * (dark > 0.5 ? 0.24 : 0.18) * edgeFade);
    }

    float ynL = clamp(yRel / max(h, 0.001), 0.0, 1.0);
    float bodyMaskL = smoothstep(h + 0.008, h - 0.014, yRel);
    float ridgeCoreL = exp(-ridgeDist * ridgeDist * 1800.0);
    float ridgeHaloL = exp(-ridgeDist * 16.0) * 0.38;
    float filledL = prog > 0.005 ? smoothstep(prog + 0.04, prog - 0.02, px) : 0.72;
    float stallPulse = bootStall > 0.5 ? (0.65 + 0.35 * sin(tAnim * 9.5)) : 1.0;

    vec3 ambLow = dark > 0.5 ? vec3(0.18, 0.08, 0.015) : vec3(0.68, 0.42, 0.10);
    vec3 ambHigh = dark > 0.5 ? vec3(0.88, 0.56, 0.18) : vec3(0.76, 0.44, 0.06);
    vec3 ambRidge = dark > 0.5 ? vec3(1.00, 0.78, 0.42) : vec3(0.56, 0.32, 0.04);

    vec3 colL = mix(ambLow, ambHigh, pow(ynL, 1.1));
    colL = mix(colL, ambRidge, clamp(ridgeCoreL * 0.9 + ridgeHaloL * 0.35, 0.0, 1.0));
    float aL = clamp((bodyMaskL * 0.30 * pow(ynL, 1.35) + ridgeCoreL * 0.92 + ridgeHaloL * 0.22) * edgeFade * stallPulse * mix(0.45, 1.0, filledL), 0.0, 0.94);
    return vec4(colL, aL * (isRefl > 0.5 ? 0.5 : 1.0));
  }

  void main() {
    float aspect = u_res.x / max(u_res.y, 1.0);
    float tAnim = u_reduced > 0.5 ? 1.85 : u_time;
    float arenaSpan = max(u_arenaTop - u_arenaBottom, 0.15);
    float arenaMidY = (u_arenaBottom + u_arenaTop) * 0.5;

    // Centered camera coordinates anchored inside the arena band above oscilloscope strip
    vec2 p = vec2(
      (v_uv.x - 0.5) * 2.0 * aspect,
      ((v_uv.y - arenaMidY) / (arenaSpan * 0.5)) * 1.12
    );

    // Subtle smoothed mouse orbit parallax + victory slam recoil
    vec3 ro = vec3(
      u_pointer.x * 0.52,
      1.26 + u_pointer.y * 0.20 + u_shake * 0.09,
      3.85
    );
    vec3 ta = vec3(0.0, -0.10, -1.25);
    vec3 cw = normalize(ta - ro);
    vec3 cu = normalize(cross(cw, vec3(0.0, 1.0, 0.0)));
    vec3 cv = cross(cu, cw);
    vec3 rd = normalize(p.x * cu + p.y * cv + 1.95 * cw);

    // 1. Deep obsidian studio void (dark) or crisp architectural porcelain (light)
    float hor = clamp(1.0 - abs(rd.y + 0.04) * 3.8, 0.0, 1.0);
    vec3 col;
    if (u_dark > 0.5) {
      vec3 skyTop = vec3(0.016, 0.022, 0.036);
      vec3 skyBot = vec3(0.028, 0.036, 0.055);
      col = mix(skyBot, skyTop, clamp(rd.y * 1.6 + 0.4, 0.0, 1.0));
      vec3 horTint = u_isFast > 0.5 ? vec3(0.32, 0.04, 0.09) : vec3(0.22, 0.12, 0.03);
      col += horTint * pow(hor, 2.2) * (0.36 + 0.18 * u_rateNorm);
    } else {
      vec3 skyTopL = vec3(0.925, 0.941, 0.965);
      vec3 skyBotL = vec3(0.865, 0.892, 0.925);
      col = mix(skyBotL, skyTopL, clamp(rd.y * 1.6 + 0.4, 0.0, 1.0));
      vec3 horTintL = u_isFast > 0.5 ? vec3(0.92, 0.72, 0.76) : vec3(0.92, 0.85, 0.72);
      col += (horTintL - skyBotL) * pow(hor, 2.5) * 0.45;
    }

    // 2. Reflective 3D Floor Plane (y = FLOOR_Y) with fwidth-antialiased grid & planar reflections
    float floorDist = 1000.0;
    if (rd.y < -0.001) {
      float tF = (FLOOR_Y - ro.y) / rd.y;
      if (tF > 0.0 && tF < 28.0) {
        floorDist = tF;
        vec3 fp = ro + rd * tF;
        float fog = exp(-tF * 0.145);

        vec2 gMajor = abs(fract(fp.xz - 0.5) - 0.5) / max(fwidth(fp.xz), vec2(0.0005));
        float lineMajor = 1.0 - min(min(gMajor.x, gMajor.y), 1.0);
        vec2 gMinor = abs(fract(fp.xz * 4.0 - 0.5) - 0.5) / max(fwidth(fp.xz * 4.0), vec2(0.0005));
        float lineMinor = 1.0 - min(min(gMinor.x, gMinor.y), 1.0);

        vec3 fBase = u_dark > 0.5 ? vec3(0.020, 0.026, 0.038) : vec3(0.875, 0.898, 0.930);
        vec3 gColMaj = u_dark > 0.5
          ? (u_isFast > 0.5 ? vec3(0.42, 0.09, 0.15) : vec3(0.32, 0.21, 0.09))
          : (u_isFast > 0.5 ? vec3(0.76, 0.48, 0.53) : vec3(0.70, 0.61, 0.48));
        vec3 gColMin = u_dark > 0.5 ? vec3(0.10, 0.13, 0.19) : vec3(0.79, 0.82, 0.87);

        vec3 fCol = mix(fBase, gColMin, lineMinor * (u_dark > 0.5 ? 0.34 : 0.45) * fog);
        fCol = mix(fCol, gColMaj, lineMajor * (u_dark > 0.5 ? 0.58 : 0.52) * fog);

        // Expanding 3D floor shockwave ring when Bloodstream finishes
        if (u_isFast > 0.5 && u_doneFlash > 0.01 && u_doneFlash < 0.99) {
          float fr = length(fp.xz - vec2(0.0, -0.8));
          float ringR = u_doneFlash * 6.2;
          float ring = exp(-pow(abs(fr - ringR), 2.0) * 14.0) * (1.0 - u_doneFlash);
          fCol += vec3(0.96, 0.28, 0.39) * ring * (u_dark > 0.5 ? 0.95 : 0.55) * fog;
        }

        // Fast planar floor reflection pass (up to 6 nearest lanes on right, primary on left)
        vec3 rrd = vec3(rd.x, -rd.y, rd.z);
        vec3 reflCol = vec3(0.0);
        float reflAlpha = 0.0;
        if (u_isFast > 0.5) {
          float laneN = clamp(u_lanes, 2.0, 16.0);
          int reflSteps = 6;
          for (int ri = 0; ri < 6; ri++) {
            float fracR = float(ri) / float(reflSteps - 1);
            float lIdx = floor(fracR * (laneN - 1.0) + 0.5);
            float zPlane = mix(-3.65, 0.98, fracR);
            float tR = (zPlane - fp.z) / max(abs(rrd.z), 0.0001) * sign(rrd.z);
            if (rrd.z < -0.001 && tR > 0.0 && tR < 14.0) {
              vec3 rhp = fp + rrd * tR;
              vec4 rs = shadeWavePlane(rhp, lIdx, laneN, fracR, tAnim, clamp(u_progress, 0.0, 1.0), 1.0, 0.0, u_rateNorm, u_dark, 1.0);
              float w = rs.a * (1.0 - reflAlpha * 0.65);
              reflCol += rs.rgb * w;
              reflAlpha = clamp(reflAlpha + rs.a * 0.52, 0.0, 0.85);
            }
          }
        } else if (rrd.z < -0.001) {
          float tRL = (-0.25 - fp.z) / rrd.z;
          if (tRL > 0.0 && tRL < 12.0) {
            vec3 rhpL = fp + rrd * tRL;
            vec4 rsL = shadeWavePlane(rhpL, 0.0, 1.0, 1.0, tAnim, clamp(u_progress, 0.0, 1.0), 0.0, u_bootStall, u_rateNorm, u_dark, 1.0);
            reflCol = rsL.rgb * rsL.a;
            reflAlpha = rsL.a * 0.72;
          }
        }

        float fresnel = pow(clamp(1.0 + rd.y, 0.0, 1.0), 3.0);
        float reflAmt = (u_dark > 0.5 ? 0.42 : 0.22) * (0.35 + 0.65 * fresnel) * fog;
        fCol += reflCol * reflAmt;

        col = mix(col, fCol, fog);
      }
    }

    // 3. Analytical 3D Multi-Plane Volumetric Waveform Ribbons (back-to-front)
    if (rd.z < -0.001) {
      float prog = clamp(u_progress, 0.0, 1.0);
      if (u_isFast > 0.5) {
        float laneN = clamp(u_lanes, 2.0, 16.0);
        for (int i = 0; i < 16; i++) {
          float fi = float(i);
          if (fi >= laneN) break;
          float depthNorm = laneN > 1.0 ? fi / (laneN - 1.0) : 0.5;
          float zPlane = mix(-3.65, 0.98, depthNorm);
          float tP = (zPlane - ro.z) / rd.z;
          if (tP > 0.0 && tP < floorDist) {
            vec3 hp = ro + rd * tP;
            vec4 w = shadeWavePlane(hp, fi, laneN, depthNorm, tAnim, prog, 1.0, 0.0, u_rateNorm, u_dark, 0.0);
            col = mix(col, w.rgb, w.a);
          }
        }
      } else {
        // 2 faint horizon depth planes + 1 foreground choked amber conduit
        for (int j = 0; j < 3; j++) {
          float fj = float(j);
          float zL = fj < 0.5 ? -3.10 : (fj < 1.5 ? -1.65 : -0.25);
          float lIdx = fj < 0.5 ? 2.0 : (fj < 1.5 ? 1.0 : 0.0);
          float tL = (zL - ro.z) / rd.z;
          if (tL > 0.0 && tL < floorDist) {
            vec3 hpL = ro + rd * tL;
            vec4 wL = shadeWavePlane(hpL, lIdx, 1.0, fj / 2.0, tAnim, prog, 0.0, u_bootStall, u_rateNorm, u_dark, 0.0);
            col = mix(col, wL.rgb, wL.a);
          }
        }
      }
    }

    // Gentle vignette focused tightly near outer edges so 3D waves stay vivid
    vec2 vigUv = v_uv * (1.0 - v_uv);
    float vig = clamp(pow(vigUv.x * vigUv.y * 16.0, 0.19), 0.0, 1.0);
    if (u_dark > 0.5) {
      col *= 0.62 + 0.38 * vig;
    } else {
      col = mix(vec3(0.84, 0.87, 0.91), col, 0.78 + 0.22 * vig);
    }

    fragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
  }`;

  function createSplitscreenScene(glCanvas, hudCanvas) {
    if (!glCanvas || !hudCanvas) {
      return {
        setState: function () {},
        setRaceTick: function () {},
        destroy: function () {}
      };
    }

    preloadHorrorAssets();

    var gl = initWebGL2(glCanvas);
    var webglBound = Boolean(gl);
    var hctx = hudCanvas.getContext("2d");
    var prog = null;
    var vao = null;
    var buf = null;
    var uni = null;

    function clearGlHandles() {
      prog = null;
      vao = null;
      buf = null;
      uni = null;
    }

    function deleteGlResources() {
      if (!gl || gl.isContextLost()) {
        clearGlHandles();
        return;
      }
      if (buf) gl.deleteBuffer(buf);
      if (vao) gl.deleteVertexArray(vao);
      if (prog) gl.deleteProgram(prog);
      clearGlHandles();
    }

    function initGlResources() {
      if (!gl || gl.isContextLost()) return false;
      deleteGlResources();
      prog = createProgram(gl, TUNNEL_VS, TUNNEL_FS);
      if (!prog) return false;
      vao = gl.createVertexArray();
      gl.bindVertexArray(vao);
      buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      gl.bindVertexArray(null);
      uni = {
        res: gl.getUniformLocation(prog, "u_res"),
        time: gl.getUniformLocation(prog, "u_time"),
        progress: gl.getUniformLocation(prog, "u_progress"),
        lanes: gl.getUniformLocation(prog, "u_lanes"),
        isFast: gl.getUniformLocation(prog, "u_isFast"),
        bootStall: gl.getUniformLocation(prog, "u_bootStall"),
        doneFlash: gl.getUniformLocation(prog, "u_doneFlash"),
        dark: gl.getUniformLocation(prog, "u_dark"),
        arenaBottom: gl.getUniformLocation(prog, "u_arenaBottom"),
        arenaTop: gl.getUniformLocation(prog, "u_arenaTop"),
        reduced: gl.getUniformLocation(prog, "u_reduced"),
        shake: gl.getUniformLocation(prog, "u_shake"),
        pointer: gl.getUniformLocation(prog, "u_pointer"),
        rateNorm: gl.getUniformLocation(prog, "u_rateNorm")
      };
      return true;
    }

    var initialBackend = "Unavailable";
    if (gl && initGlResources()) {
      initialBackend = "WebGL2";
      glCanvas.style.visibility = "";
    } else if (hctx) {
      // Never call glCanvas.getContext("2d") if WebGL2 bound it; render 2D fallback cleanly on hudCanvas.
      initialBackend = "Canvas2D";
      glCanvas.style.visibility = "hidden";
    }

    var state = {
      phase: "Idle",
      lanes: 8,
      baseProgress: 0,
      fastProgress: 0,
      baseMs: 0,
      fastMs: 0,
      baseBooting: false,
      fastDoneAt: 0,
      baseRate: 0,
      fastRate: 0,
      speedupLabel: "",
      chunks: [],
      baseHistory: [],
      fastHistory: [],
      baseLabel: "Baseline",
      fastLabel: "Bloodstream",
      bootLabel: "cold start"
    };

    var tickCallback = null;
    var startTime = performance.now();
    var pointerTarget = { x: 0, y: 0 };
    var pointerCur = { x: 0, y: 0 };

    function onPointerMove(ev) {
      var rect = hudCanvas.getBoundingClientRect();
      if (!rect || rect.width <= 0 || rect.height <= 0) return;
      pointerTarget.x = clamp(((ev.clientX - rect.left) / rect.width) * 2 - 1, -1, 1);
      pointerTarget.y = clamp(1 - ((ev.clientY - rect.top) / rect.height) * 2, -1, 1);
    }

    function onPointerLeave() {
      pointerTarget.x = 0;
      pointerTarget.y = 0;
    }

    hudCanvas.addEventListener("pointermove", onPointerMove, { passive: true });
    hudCanvas.addEventListener("pointerleave", onPointerLeave, { passive: true });

    function hasActiveFlash(now) {
      if (state.fastDoneAt <= 0) return false;
      var age = (now - state.fastDoneAt) * 0.001;
      return age >= 0 && age < 0.95;
    }

    function computeLayout(w, h, dpr) {
      var panelH = Math.min(Math.round(h * 0.27), Math.round(86 * dpr));
      var topZoneH = Math.min(Math.round(h * 0.21), Math.round(74 * dpr));
      var arenaTopPx = topZoneH;
      var arenaBotPx = Math.max(arenaTopPx + 48 * dpr, h - panelH);
      return {
        midX: Math.floor(w * 0.5),
        panelH: panelH,
        py: h - panelH,
        topZoneH: topZoneH,
        arenaTopPx: arenaTopPx,
        arenaBotPx: arenaBotPx,
        arenaH: Math.max(1, arenaBotPx - arenaTopPx),
        uArenaBottom: clamp((h - arenaBotPx) / Math.max(h, 1), 0.08, 0.42),
        uArenaTop: clamp((h - arenaTopPx) / Math.max(h, 1), 0.62, 0.96)
      };
    }

    function computeVictoryMotion(now) {
      if (reducedMotion || state.fastDoneAt <= 0) {
        return { flash: 0, shake: 0, slamAge: 99 };
      }
      var age = (now - state.fastDoneAt) * 0.001;
      if (age < 0) return { flash: 0, shake: 0, slamAge: 99 };
      var flash = age < 0.9 ? age / 0.9 : 0;
      var shake = age < 0.48 ? Math.exp(-age * 8.2) * Math.sin(age * 26.0) : 0;
      return { flash: flash, shake: shake, slamAge: age };
    }

    function drawFallbackBackdrop(sz, layout, dark, tSec, motion) {
      if (!hctx) return;
      var w = sz.w, h = sz.h, dpr = sz.dpr;
      var midX = layout.midX;
      var rightW = w - midX;
      var arenaTop = layout.arenaTopPx;
      var arenaBot = layout.arenaBotPx;
      var arenaH = layout.arenaH;
      var horizonY = arenaTop + arenaH * 0.44;
      var floorBotY = arenaBot;

      // Clean studio background per pane
      for (var pane = 0; pane < 2; pane++) {
        var px0 = pane === 0 ? 0 : midX;
        var pw = pane === 0 ? midX : rightW;
        var isFast = pane === 1;
        var bg = hctx.createLinearGradient(0, 0, 0, h);
        if (dark) {
          bg.addColorStop(0, "#05070d");
          bg.addColorStop(0.55, isFast ? "#14060b" : "#120c06");
          bg.addColorStop(1, "#06090f");
        } else {
          bg.addColorStop(0, "#eef1f6");
          bg.addColorStop(0.55, isFast ? "#f3e6e9" : "#f1ece3");
          bg.addColorStop(1, "#e2e7ef");
        }
        hctx.fillStyle = bg;
        hctx.fillRect(px0, 0, pw, h);

        // Perspective vanishing floor grid
        hctx.save();
        hctx.beginPath();
        hctx.rect(px0, horizonY, pw, floorBotY - horizonY);
        hctx.clip();
        hctx.strokeStyle = dark
          ? (isFast ? "rgba(240,72,98,0.16)" : "rgba(224,168,86,0.14)")
          : (isFast ? "rgba(184,20,46,0.14)" : "rgba(124,78,10,0.12)");
        hctx.lineWidth = Math.max(1, 0.9 * dpr);
        var cx = px0 + pw * 0.5 + pointerCur.x * 16 * dpr;
        for (var gx = -5; gx <= 5; gx++) {
          hctx.beginPath();
          hctx.moveTo(cx + gx * (pw * 0.08), horizonY);
          hctx.lineTo(cx + gx * (pw * 0.24), floorBotY);
          hctx.stroke();
        }
        for (var gy = 1; gy <= 6; gy++) {
          var fy = horizonY + Math.pow(gy / 6, 1.85) * (floorBotY - horizonY);
          hctx.beginPath();
          hctx.moveTo(px0, fy);
          hctx.lineTo(px0 + pw, fy);
          hctx.stroke();
        }
        hctx.restore();

        // Layered 3D-projected waveform ribbons with soft floor reflection
        var laneN = isFast ? clamp(Math.round(state.lanes) || 8, 2, 16) : 1;
        var prog = clamp(isFast ? state.fastProgress : state.baseProgress, 0, 1);
        for (var li = 0; li < laneN; li++) {
          var dNorm = laneN > 1 ? li / (laneN - 1) : 1;
          var baseY = horizonY + 12 * dpr + dNorm * (floorBotY - horizonY - 24 * dpr);
          var spanW = pw * (0.64 + 0.28 * dNorm);
          var sx0 = px0 + (pw - spanW) * 0.5;
          var amp = isFast
            ? (arenaH * (0.18 + 0.22 * dNorm) * (0.65 + 0.35 * (prog > 0 ? 1 : 0.6)))
            : (state.baseBooting ? arenaH * 0.04 : arenaH * 0.14);

          hctx.beginPath();
          var steps = 40;
          for (var si = 0; si <= steps; si++) {
            var u = si / steps;
            var env = Math.pow(Math.sin(u * Math.PI), 0.6);
            var wave = isFast
              ? (0.55 + 0.28 * Math.sin(u * 11 - tSec * 4.2 + li * 1.4) + 0.17 * Math.sin(u * 23 - tSec * 6.5 + li))
              : (0.45 + 0.35 * Math.sin(u * 12 - tSec * 1.2));
            var y = baseY - env * wave * amp * (prog > 0 ? (u <= prog + 0.04 ? 1 : 0.28) : 0.72);
            var x = sx0 + u * spanW;
            if (si === 0) hctx.moveTo(x, y); else hctx.lineTo(x, y);
          }
          hctx.strokeStyle = isFast
            ? (dark ? "rgba(255,104,126," + (0.35 + 0.55 * dNorm).toFixed(2) + ")" : "rgba(184,20,46," + (0.30 + 0.50 * dNorm).toFixed(2) + ")")
            : (dark ? "rgba(235,176,88,0.88)" : "rgba(124,78,10,0.82)");
          hctx.lineWidth = Math.max(1.2, (1.1 + dNorm * 0.9) * dpr);
          hctx.stroke();

          // Filled translucent curtain + mirrored soft floor glow
          hctx.lineTo(sx0 + spanW, baseY);
          hctx.lineTo(sx0, baseY);
          hctx.closePath();
          var fillG = hctx.createLinearGradient(0, baseY - amp, 0, baseY);
          if (isFast) {
            fillG.addColorStop(0, "rgba(240,72,98," + (0.10 + 0.22 * dNorm).toFixed(2) + ")");
            fillG.addColorStop(1, "rgba(24,2,7,0.02)");
          } else {
            fillG.addColorStop(0, "rgba(224,168,86,0.28)");
            fillG.addColorStop(1, "rgba(224,168,86,0.02)");
          }
          hctx.fillStyle = fillG;
          hctx.fill();
        }
      }
      if (motion.flash > 0.01 && motion.flash < 0.99) {
        hctx.beginPath();
        hctx.ellipse(midX + rightW * 0.5, floorBotY - arenaH * 0.16, rightW * 0.45 * motion.flash, arenaH * 0.12 * motion.flash, 0, 0, Math.PI * 2);
        hctx.strokeStyle = "rgba(240,72,98," + ((1 - motion.flash) * 0.55).toFixed(3) + ")";
        hctx.lineWidth = Math.max(1.5, 2.2 * dpr);
        hctx.stroke();
      }
    }

    function drawHud(sz, layout, dark, tSec, motion, clearFirst) {
      if (!hctx) return;
      var w = sz.w, h = sz.h, dpr = sz.dpr;
      if (clearFirst) {
        hctx.clearRect(0, 0, w, h);
      }

      var midX = layout.midX;
      var rightW = w - midX;
      var pad = (w / dpr < 480 ? 12 : 16) * dpr;
      var compact = (w / dpr) < 480;
      var fontSm = "600 " + Math.round((compact ? 10 : 11.5) * dpr) + "px 'IBM Plex Mono', monospace";
      var fontMicro = "600 " + Math.round((compact ? 9 : 10) * dpr) + "px 'IBM Plex Mono', monospace";
      var fontVal = "700 " + Math.round((compact ? 22 : 28) * dpr) + "px 'Outfit', 'Anton', sans-serif";
      var fontReticle = "700 " + Math.round((compact ? 26 : 36) * dpr) + "px 'Outfit', 'Anton', sans-serif";

      var arenaTop = layout.arenaTopPx;
      var arenaH = layout.arenaH;
      var py = layout.py;
      var shakeY = motion.shake * 3.0 * dpr;

      // Dynamic architectural speedup glass reticle (zero pasted rock, exact live ratio!)
      if (state.speedupLabel) {
        var slamProgress = motion.slamAge < 0.24 ? clamp(motion.slamAge / 0.24, 0, 1) : 1;
        var slamEase = slamProgress < 1 ? (1 - Math.pow(1 - slamProgress, 3)) : 1;
        var scalePop = motion.slamAge < 0.36 ? (1.16 - 0.16 * slamEase) : 1;

        var rx = midX + rightW * 0.50;
        var ry = arenaTop + arenaH * 0.42 + shakeY;
        var rw = clamp((compact ? 112 : 148) * dpr, 98 * dpr, 172 * dpr);
        var rh = (compact ? 58 : 74) * dpr;

        hctx.save();
        hctx.translate(rx, ry);
        hctx.scale(scalePop, scalePop);
        roundRectPath(hctx, -rw * 0.5, -rh * 0.5, rw, rh, 6 * dpr);
        hctx.fillStyle = dark ? "rgba(7,9,15,0.74)" : "rgba(250,251,253,0.88)";
        hctx.fill();
        hctx.strokeStyle = dark ? "rgba(240,72,98,0.42)" : "rgba(184,20,46,0.34)";
        hctx.lineWidth = Math.max(1, 1.2 * dpr);
        hctx.stroke();

        // Precision corner brackets
        var bl = 9 * dpr;
        hctx.strokeStyle = dark ? "#f04862" : "#b8142e";
        hctx.lineWidth = Math.max(1.5, 2 * dpr);
        hctx.beginPath();
        hctx.moveTo(-rw * 0.5, -rh * 0.5 + bl); hctx.lineTo(-rw * 0.5, -rh * 0.5); hctx.lineTo(-rw * 0.5 + bl, -rh * 0.5);
        hctx.moveTo(rw * 0.5 - bl, -rh * 0.5); hctx.lineTo(rw * 0.5, -rh * 0.5); hctx.lineTo(rw * 0.5, -rh * 0.5 + bl);
        hctx.moveTo(-rw * 0.5, rh * 0.5 - bl); hctx.lineTo(-rw * 0.5, rh * 0.5); hctx.lineTo(-rw * 0.5 + bl, rh * 0.5);
        hctx.moveTo(rw * 0.5 - bl, rh * 0.5); hctx.lineTo(rw * 0.5, rh * 0.5); hctx.lineTo(rw * 0.5, rh * 0.5 - bl);
        hctx.stroke();

        hctx.textAlign = "center";
        hctx.textBaseline = "middle";
        hctx.fillStyle = dark ? "#f3f5f8" : "#0c1015";
        hctx.font = fontReticle;
        hctx.fillText(state.speedupLabel, 0, -5 * dpr);
        hctx.fillStyle = dark ? "#ff7a92" : "#b8142e";
        hctx.font = fontMicro;
        hctx.fillText("SPEEDUP · " + state.lanes + "×", 0, rh * 0.28);
        hctx.restore();
      }

      // Razor-thin center divider rail
      hctx.fillStyle = dark ? "rgba(255,255,255,0.08)" : "rgba(12,16,21,0.12)";
      hctx.fillRect(midX - 0.5 * dpr, 0, Math.max(1, dpr), py);

      // Top header gradient scrim for crisp legibility
      var topGrad = hctx.createLinearGradient(0, 0, 0, layout.topZoneH + 14 * dpr);
      topGrad.addColorStop(0, dark ? "rgba(5,7,12,0.88)" : "rgba(240,243,248,0.92)");
      topGrad.addColorStop(0.75, dark ? "rgba(5,7,12,0.48)" : "rgba(240,243,248,0.58)");
      topGrad.addColorStop(1, dark ? "rgba(5,7,12,0)" : "rgba(240,243,248,0)");
      hctx.fillStyle = topGrad;
      hctx.fillRect(0, 0, w, layout.topZoneH + 14 * dpr);

      // Top Left (single-stream status dot + readout)
      var dotR = 3.2 * dpr;
      hctx.fillStyle = dark ? "#e5aa54" : "#8b570c";
      hctx.beginPath();
      hctx.arc(pad + dotR, pad + 6.5 * dpr, dotR, 0, Math.PI * 2);
      hctx.fill();

      var baseTitle = compact ? "Legacy" : state.baseLabel;
      hctx.textAlign = "left";
      hctx.textBaseline = "alphabetic";
      hctx.font = fontSm;
      hctx.fillStyle = dark ? "#e5aa54" : "#7c4e0a";
      hctx.fillText(baseTitle + (state.baseBooting ? " · " + state.bootLabel : ""), pad + dotR * 3.2, pad + 10.5 * dpr);
      hctx.font = fontVal;
      hctx.fillStyle = dark ? "#f3f5f8" : "#0c1015";
      hctx.fillText(Math.round(state.baseMs) + " ms", pad, pad + (compact ? 36 : 41) * dpr);
      if (!compact) {
        hctx.font = fontMicro;
        hctx.fillStyle = dark ? "rgba(229,170,84,0.68)" : "rgba(124,78,10,0.72)";
        hctx.fillText("SINGLE-STREAM · 1×", pad, pad + 55 * dpr);
      }

      // Top Right (Bloodstream status dot + readout)
      var rightLabel = state.fastLabel + " · " + state.lanes + (compact ? "×" : " lanes");
      hctx.font = fontSm;
      var rlW = hctx.measureText(rightLabel).width;
      hctx.fillStyle = dark ? "#f04862" : "#b8142e";
      hctx.beginPath();
      hctx.arc(w - pad - rlW - dotR * 3.2, pad + 6.5 * dpr, dotR, 0, Math.PI * 2);
      hctx.fill();

      hctx.textAlign = "right";
      hctx.fillStyle = dark ? "#ff8a9b" : "#b8142e";
      hctx.fillText(rightLabel, w - pad, pad + 10.5 * dpr);
      hctx.font = fontVal;
      hctx.fillStyle = dark ? "#f04862" : "#b8142e";
      hctx.fillText(state.fastMs.toFixed(state.fastMs < 10 ? 1 : 0) + " ms", w - pad, pad + (compact ? 36 : 41) * dpr);
      if (!compact) {
        hctx.font = fontMicro;
        hctx.fillStyle = dark ? "rgba(240,72,98,0.76)" : "rgba(184,20,46,0.76)";
        hctx.fillText("PARALLEL WAVEFORM · " + state.lanes + "×", w - pad, pad + 55 * dpr);
      }

      // Bottom sleek oscilloscope strip
      var panelH = layout.panelH;
      hctx.fillStyle = dark ? "rgba(5,7,11,0.90)" : "rgba(242,245,249,0.94)";
      hctx.fillRect(0, py, w, panelH);
      hctx.strokeStyle = dark ? "rgba(240,72,98,0.22)" : "rgba(12,16,21,0.12)";
      hctx.lineWidth = Math.max(1, dpr);
      hctx.beginPath();
      hctx.moveTo(0, py);
      hctx.lineTo(w, py);
      hctx.stroke();

      var chartTop = py + 23 * dpr;
      var chartH = Math.max(18 * dpr, panelH - 44 * dpr);

      // Subtle horizontal oscilloscope gridlines
      hctx.strokeStyle = dark ? "rgba(255,255,255,0.05)" : "rgba(12,16,21,0.06)";
      hctx.lineWidth = Math.max(0.75, 0.75 * dpr);
      for (var glIdx = 0; glIdx < 3; glIdx++) {
        var gyLine = chartTop + (chartH / 2) * glIdx;
        hctx.beginPath();
        hctx.moveTo(pad, gyLine);
        hctx.lineTo(w - pad, gyLine);
        hctx.stroke();
      }

      var maxRate = Math.max(state.fastRate, state.baseRate, 100);
      for (var bi = 0; bi < state.fastHistory.length; bi++) {
        if (state.fastHistory[bi] > maxRate) maxRate = state.fastHistory[bi];
      }
      for (var bj = 0; bj < state.baseHistory.length; bj++) {
        if (state.baseHistory[bj] > maxRate) maxRate = state.baseHistory[bj];
      }

      function plotSeries(arr, strokeCol, fillCol, dotCol) {
        if (arr.length < 2) return;
        var lastX = pad;
        var lastY = chartTop + chartH;
        hctx.beginPath();
        for (var i = 0; i < arr.length; i++) {
          var x = (i / Math.max(arr.length - 1, 1)) * (w - pad * 2) + pad;
          var y = chartTop + chartH - clamp(arr[i] / maxRate, 0, 1) * chartH;
          if (i === 0) hctx.moveTo(x, y); else hctx.lineTo(x, y);
          lastX = x;
          lastY = y;
        }
        hctx.strokeStyle = strokeCol;
        hctx.lineWidth = Math.max(1.5, 1.8 * dpr);
        hctx.stroke();
        hctx.lineTo(w - pad, chartTop + chartH);
        hctx.lineTo(pad, chartTop + chartH);
        hctx.closePath();
        hctx.fillStyle = fillCol;
        hctx.fill();

        // Active trace tip dot
        hctx.fillStyle = dotCol;
        hctx.beginPath();
        hctx.arc(lastX, lastY, 2.8 * dpr, 0, Math.PI * 2);
        hctx.fill();
      }

      plotSeries(
        state.baseHistory,
        dark ? "rgba(229,170,84,0.88)" : "rgba(124,78,10,0.80)",
        dark ? "rgba(229,170,84,0.12)" : "rgba(124,78,10,0.08)",
        dark ? "#f5c470" : "#7c4e0a"
      );
      plotSeries(
        state.fastHistory,
        dark ? "#f04862" : "#b8142e",
        dark ? "rgba(240,72,98,0.22)" : "rgba(184,20,46,0.14)",
        dark ? "#ff8a9b" : "#b8142e"
      );

      hctx.textBaseline = "alphabetic";
      hctx.font = fontSm;
      hctx.textAlign = "left";
      hctx.fillStyle = dark ? "#e5aa54" : "#7c4e0a";
      hctx.fillText(state.baseRate.toFixed(1) + " MiB/s", pad, py + 15 * dpr);
      hctx.textAlign = "right";
      hctx.fillStyle = dark ? "#ff8a9b" : "#b8142e";
      hctx.fillText(state.fastRate.toFixed(1) + " MiB/s", w - pad, py + 15 * dpr);

      // Sleek 4px rounded micro-capsule segment progress rail
      var chunks = state.chunks;
      var n = chunks.length > 0 ? chunks.length : 16;
      var gap = 3 * dpr;
      var barW = w - pad * 2;
      var cellW = Math.max(3 * dpr, (barW - gap * (n - 1)) / n);
      var cy = h - 12 * dpr;
      var ch = 4 * dpr;
      for (var c = 0; c < n; c++) {
        var frac = chunks.length > 0 ? clamp(chunks[c], 0, 1) : 0;
        var cx = pad + c * (cellW + gap);
        roundRectPath(hctx, cx, cy, cellW, ch, ch * 0.5);
        hctx.fillStyle = dark ? "rgba(255,255,255,0.09)" : "rgba(12,16,21,0.11)";
        hctx.fill();
        if (frac > 0) {
          roundRectPath(hctx, cx, cy, Math.max(ch, cellW * frac), ch, ch * 0.5);
          if (frac >= 1) {
            hctx.fillStyle = dark ? "#58c788" : "#1d6f42";
          } else {
            var cg = hctx.createLinearGradient(cx, cy, cx + cellW * frac, cy);
            cg.addColorStop(0, "#7c0d1f");
            cg.addColorStop(1, dark ? "#f04862" : "#b8142e");
            hctx.fillStyle = cg;
          }
          hctx.fill();
        }
      }
    }

    var lifecycle = createSceneLifecycle({
      canvas: hudCanvas,
      initialBackend: initialBackend,
      canDrawBackend: function (backend) {
        return backend === "WebGL2" || ((backend === "Canvas2D" || backend === "ContextLost") && Boolean(hctx));
      },
      wantsContinuous: function (now) {
        return !reducedMotion || Boolean(tickCallback) || hasActiveFlash(now);
      },
      onRender: function (now, dt, backend) {
        if (tickCallback && !reducedMotion) {
          tickCallback(now, dt);
        }

        // Smooth pointer orbit damping
        pointerCur.x += (pointerTarget.x - pointerCur.x) * 0.10;
        pointerCur.y += (pointerTarget.y - pointerCur.y) * 0.10;

        var hsz = resizeCanvas(hudCanvas, 2);
        var layout = computeLayout(hsz.w, hsz.h, hsz.dpr);
        var darkBool = getThemeIsDark();
        var dark = darkBool ? 1.0 : 0.0;
        var tSec = (now - startTime) * 0.001;
        var motion = computeVictoryMotion(now);
        var fastNorm = clamp((state.fastRate || 0) / 500.0, 0.0, 1.0);
        var baseNorm = clamp((state.baseRate || 0) / 140.0, 0.0, 1.0);

        if (backend === "WebGL2" && gl && prog && vao && !gl.isContextLost()) {
          var sz = resizeCanvas(glCanvas, 2);
          var glLayout = computeLayout(sz.w, sz.h, sz.dpr);
          var halfW = Math.floor(sz.w * 0.5);
          gl.enable(gl.SCISSOR_TEST);
          gl.useProgram(prog);
          gl.bindVertexArray(vao);

          // Left: 3D perspective studio + choked single amber waveform
          gl.viewport(0, 0, halfW, sz.h);
          gl.scissor(0, 0, halfW, sz.h);
          gl.uniform2f(uni.res, halfW, sz.h);
          gl.uniform1f(uni.time, reducedMotion ? 1.85 : tSec);
          gl.uniform1f(uni.progress, clamp(state.baseProgress, 0, 1));
          gl.uniform1f(uni.lanes, 1.0);
          gl.uniform1f(uni.isFast, 0.0);
          gl.uniform1f(uni.bootStall, state.baseBooting ? 1.0 : 0.0);
          gl.uniform1f(uni.doneFlash, 0.0);
          gl.uniform1f(uni.dark, dark);
          gl.uniform1f(uni.arenaBottom, glLayout.uArenaBottom);
          gl.uniform1f(uni.arenaTop, glLayout.uArenaTop);
          gl.uniform1f(uni.reduced, reducedMotion ? 1.0 : 0.0);
          gl.uniform1f(uni.shake, motion.shake * 0.3);
          gl.uniform2f(uni.pointer, reducedMotion ? 0 : pointerCur.x, reducedMotion ? 0 : pointerCur.y);
          gl.uniform1f(uni.rateNorm, state.phase === "Idle" ? 0.25 : baseNorm);
          gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

          // Right: 3D volumetric N-lane crimson arterial waveform wall + reflections
          var rightW = sz.w - halfW;
          gl.viewport(halfW, 0, rightW, sz.h);
          gl.scissor(halfW, 0, rightW, sz.h);
          gl.uniform2f(uni.res, rightW, sz.h);
          gl.uniform1f(uni.time, reducedMotion ? 1.85 : tSec);
          gl.uniform1f(uni.progress, clamp(state.fastProgress, 0, 1));
          gl.uniform1f(uni.lanes, state.lanes);
          gl.uniform1f(uni.isFast, 1.0);
          gl.uniform1f(uni.bootStall, 0.0);
          gl.uniform1f(uni.doneFlash, motion.flash);
          gl.uniform1f(uni.dark, dark);
          gl.uniform1f(uni.arenaBottom, glLayout.uArenaBottom);
          gl.uniform1f(uni.arenaTop, glLayout.uArenaTop);
          gl.uniform1f(uni.reduced, reducedMotion ? 1.0 : 0.0);
          gl.uniform1f(uni.shake, motion.shake);
          gl.uniform2f(uni.pointer, reducedMotion ? 0 : pointerCur.x, reducedMotion ? 0 : pointerCur.y);
          gl.uniform1f(uni.rateNorm, state.phase === "Idle" ? 0.45 : Math.max(0.32, fastNorm));
          gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

          gl.disable(gl.SCISSOR_TEST);
          gl.bindVertexArray(null);
          drawHud(hsz, layout, darkBool, tSec, motion, true);
        } else if (hctx) {
          drawFallbackBackdrop(hsz, layout, darkBool, tSec, motion);
          drawHud(hsz, layout, darkBool, tSec, motion, false);
        }
      }
    });

    var stopAssetListen = onHorrorAssetLoaded(function () {
      if (!lifecycle.isDestroyed()) lifecycle.requestSingleShot();
    });

    function onContextLost(ev) {
      ev.preventDefault();
      clearGlHandles();
      glCanvas.style.visibility = "hidden";
      lifecycle.setBackend("ContextLost");
    }

    function onContextRestored() {
      if (lifecycle.isDestroyed()) return;
      if (initGlResources()) {
        glCanvas.style.visibility = "";
        lifecycle.setBackend("WebGL2");
      } else {
        glCanvas.style.visibility = "hidden";
        lifecycle.setBackend(hctx ? "Canvas2D" : "Unavailable");
      }
    }

    if (webglBound) {
      glCanvas.addEventListener("webglcontextlost", onContextLost, false);
      glCanvas.addEventListener("webglcontextrestored", onContextRestored, false);
    }

    return {
      setState: function (next) {
        if (lifecycle.isDestroyed() || !next) return;
        Object.assign(state, next);
        lifecycle.requestSingleShot();
      },
      setRaceTick: function (fn) {
        if (lifecycle.isDestroyed()) return;
        tickCallback = typeof fn === "function" ? fn : null;
        lifecycle.reconcile("raceTick");
      },
      getLifecycleState: function () {
        return {
          backend: lifecycle.getBackend(),
          loopState: lifecycle.getLoopState(),
          visible: lifecycle.isVisible()
        };
      },
      destroy: function () {
        tickCallback = null;
        stopAssetListen();
        hudCanvas.removeEventListener("pointermove", onPointerMove);
        hudCanvas.removeEventListener("pointerleave", onPointerLeave);
        lifecycle.destroy();
        if (webglBound) {
          glCanvas.removeEventListener("webglcontextlost", onContextLost, false);
          glCanvas.removeEventListener("webglcontextrestored", onContextRestored, false);
        }
        deleteGlResources();
        glCanvas.style.visibility = "";
      }
    };
  }

  /* =========================================================================
   * 3. PIPELINE FLOW SCENE: 5-stage conduit reacting to the selected
   *    open-protocol route.
   * ========================================================================= */
  var PIPE_STAGES = [
    { id: "router", label: "Router" },
    { id: "transport", label: "Transport" },
    { id: "chunker", label: "Chunker" },
    { id: "decode", label: "Decode" },
    { id: "mux", label: "FFmpeg" }
  ];

  function createPipelineScene(canvas) {
    if (!canvas) return { setMode: function () {}, destroy: function () {} };
    var ctx = canvas.getContext("2d");
    var mode = "range";
    var startTime = performance.now();

    var CONFIG = {
      range:  { lanes: 8, active: [0, 1, 2, 4], labels: ["DirectMedia", "Blood HTTP/2", "Range 8-conn", "Skip", "Mux / Save"], color: "#e12642" },
      hls:    { lanes: 8, active: [0, 1, 2, 3, 4], labels: ["HlsManifest", "Blood HTTP/2", "Segs -N 8", "AES-128-CBC", "Zero-copy"], color: "#ff6b4a" },
      dash:   { lanes: 6, active: [0, 1, 2, 3, 4], labels: ["DashManifest", "Blood HTTP/2", "Init + m4s", "pkg/xml MPD", "FFmpeg mux"], color: "#e5c687" },
      html:   { lanes: 3, active: [0, 1, 2, 4], labels: ["GenericHtml", "Blood HTTP/2", "OG / JSON-LD", "Direct", "Save / Mux"], color: "#e12642" },
      plugin: { lanes: 4, active: [0, 1, 2, 4], labels: ["LocalPlugin", "JSON stdout", "Filter DRM", "Direct", "FFmpeg mux"], color: "#6cc08b" },
      tls:    { lanes: 4, active: [0, 1, 2, 4], labels: ["Fallback", "curl TLS 1.2", "Range / Part", "Direct", "FFmpeg mux"], color: "#e0a856" }
    };

    function draw(now) {
      if (!ctx) return;
      var sz = resizeCanvas(canvas, 2);
      var w = sz.w, h = sz.h, dpr = sz.dpr;
      var dark = getThemeIsDark();
      var cfg = CONFIG[mode] || CONFIG.range;
      var t = reducedMotion ? 1.5 : (now - startTime) * 0.001;

      drawSurgicalTileGrid(ctx, 0, 0, w, h, dpr, dark, true);

      var padX = Math.max(46 * dpr, w * 0.08);
      var spanW = w - padX * 2;
      var cy = h * 0.45;

      var nodes = [];
      for (var i = 0; i < PIPE_STAGES.length; i++) {
        nodes.push({
          x: padX + (spanW / (PIPE_STAGES.length - 1)) * i,
          y: cy,
          active: cfg.active.indexOf(i) !== -1,
          sub: cfg.labels[i]
        });
      }

      for (var seg = 0; seg < nodes.length - 1; seg++) {
        var a = nodes[seg];
        var b = nodes[seg + 1];
        var laneN = (seg === 1 || seg === 2) ? cfg.lanes : 2;
        for (var l = 0; l < laneN; l++) {
          var off = laneN > 1 ? ((l / (laneN - 1)) - 0.5) * (30 * dpr) : 0;
          var activeSeg = a.active || b.active;
          var c1x = a.x + (b.x - a.x) * 0.35;
          var c1y = a.y + off * 1.48;
          var c2x = a.x + (b.x - a.x) * 0.65;
          var c2y = b.y + off * 1.48;

          // Dark venous outer tube casing
          ctx.beginPath();
          ctx.moveTo(a.x, a.y + off * 0.25);
          ctx.bezierCurveTo(c1x, c1y, c2x, c2y, b.x, b.y + off * 0.25);
          ctx.strokeStyle = activeSeg
            ? (dark ? "rgba(92,8,18,0.68)" : "rgba(120,18,34,0.22)")
            : (dark ? "rgba(255,255,255,0.06)" : "rgba(12,16,21,0.08)");
          ctx.lineWidth = (activeSeg ? 3.2 : 1.4) * dpr;
          ctx.stroke();

          // Inner pressurized lumen line
          ctx.beginPath();
          ctx.moveTo(a.x, a.y + off * 0.25);
          ctx.bezierCurveTo(c1x, c1y, c2x, c2y, b.x, b.y + off * 0.25);
          ctx.strokeStyle = activeSeg
            ? (dark ? cfg.color + "77" : cfg.color + "88")
            : (dark ? "rgba(255,255,255,0.08)" : "rgba(12,16,21,0.08)");
          ctx.lineWidth = (activeSeg ? 1.3 : 0.9) * dpr;
          ctx.stroke();

          if (activeSeg) {
            var u = (t * (0.55 + (l % 3) * 0.16) + l * 0.17 + seg * 0.22) % 1;
            var uTail = Math.max(0, u - 0.08);
            var omt = 1 - u;
            var px = omt * omt * omt * a.x + 3 * omt * omt * u * c1x + 3 * omt * u * u * c2x + u * u * u * b.x;
            var py = omt * omt * omt * (a.y + off * 0.25) + 3 * omt * omt * u * c1y + 3 * omt * u * u * c2y + u * u * u * (b.y + off * 0.25);
            var omtt = 1 - uTail;
            var tx = omtt * omtt * omtt * a.x + 3 * omtt * omtt * uTail * c1x + 3 * omtt * uTail * uTail * c2x + uTail * uTail * uTail * b.x;
            var ty = omtt * omtt * omtt * (a.y + off * 0.25) + 3 * omtt * omtt * uTail * c1y + 3 * omtt * uTail * uTail * c2y + uTail * uTail * uTail * (b.y + off * 0.25);

            // Faint arterial comet tail behind each pulse bead
            var tailGrad = ctx.createLinearGradient(tx, ty, px, py);
            tailGrad.addColorStop(0, "rgba(240,72,98,0)");
            tailGrad.addColorStop(1, dark ? "rgba(240,72,98,0.85)" : cfg.color);
            ctx.strokeStyle = tailGrad;
            ctx.lineWidth = 2.6 * dpr;
            ctx.beginPath();
            ctx.moveTo(tx, ty);
            ctx.lineTo(px, py);
            ctx.stroke();

            // Specular arterial pulse bead
            ctx.fillStyle = dark ? "#f04862" : cfg.color;
            ctx.beginPath();
            ctx.arc(px, py, 3.6 * dpr, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = dark ? "#fff1e0" : "#ffffff";
            ctx.beginPath();
            ctx.arc(px - 0.5 * dpr, py - 0.5 * dpr, 1.6 * dpr, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }

      for (var k = 0; k < nodes.length; k++) {
        var n = nodes[k];
        var nr = (n.active ? 20 : 14) * dpr;
        if (n.active) {
          var g = ctx.createRadialGradient(n.x, n.y, 0, n.x, n.y, nr * 2.35);
          g.addColorStop(0, dark ? "rgba(240,72,98,0.34)" : cfg.color + "33");
          g.addColorStop(0.55, dark ? "rgba(92,8,18,0.20)" : "rgba(0,0,0,0)");
          g.addColorStop(1, "rgba(0,0,0,0)");
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(n.x, n.y, nr * 2.35, 0, Math.PI * 2);
          ctx.fill();
        }
        // Dark machined specimen casing
        var discGrad = ctx.createLinearGradient(n.x - nr, n.y - nr, n.x + nr, n.y + nr);
        if (dark) {
          discGrad.addColorStop(0, "#1d262d");
          discGrad.addColorStop(1, "#0a0e12");
        } else {
          discGrad.addColorStop(0, "#ffffff");
          discGrad.addColorStop(1, "#dce2e6");
        }
        ctx.fillStyle = discGrad;
        ctx.strokeStyle = n.active ? cfg.color : (dark ? "#313b44" : "#adb6c0");
        ctx.lineWidth = (n.active ? 2.2 : 1.2) * dpr;
        ctx.beginPath();
        ctx.arc(n.x, n.y, nr, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Inner bevel ring
        ctx.strokeStyle = dark ? "rgba(255,255,255,0.08)" : "rgba(12,16,21,0.08)";
        ctx.lineWidth = Math.max(1, dpr);
        ctx.beginPath();
        ctx.arc(n.x, n.y, nr * 0.72, 0, Math.PI * 2);
        ctx.stroke();

        // Specimen crimson/amber lens core
        var lensR = (n.active ? 5.2 : 2.6) * dpr;
        ctx.fillStyle = n.active ? cfg.color : (dark ? "#5a6370" : "#808899");
        ctx.beginPath();
        ctx.arc(n.x, n.y, lensR, 0, Math.PI * 2);
        ctx.fill();
        if (n.active) {
          ctx.fillStyle = dark ? "rgba(255,236,210,0.75)" : "rgba(255,255,255,0.78)";
          ctx.beginPath();
          ctx.arc(n.x - lensR * 0.28, n.y - lensR * 0.28, lensR * 0.36, 0, Math.PI * 2);
          ctx.fill();
        }

        ctx.textAlign = "center";
        ctx.font = "600 " + Math.round(12 * dpr) + "px 'IBM Plex Mono', monospace";
        ctx.fillStyle = n.active ? (dark ? "#f3f5f8" : "#0c1015") : (dark ? "#6f7886" : "#788092");
        ctx.fillText(PIPE_STAGES[k].label, n.x, n.y + 42 * dpr);

        ctx.font = "400 " + Math.round(11 * dpr) + "px 'IBM Plex Mono', monospace";
        ctx.fillStyle = n.active ? cfg.color : (dark ? "#555e6c" : "#8f98a6");
        ctx.fillText(n.sub, n.x, n.y + 60 * dpr);
      }
    }

    var lifecycle = createSceneLifecycle({
      canvas: canvas,
      initialBackend: ctx ? "Canvas2D" : "Unavailable",
      wantsContinuous: function () { return true; },
      onRender: function (now) {
        draw(now);
      }
    });

    return {
      setMode: function (nextMode) {
        if (lifecycle.isDestroyed()) return;
        mode = nextMode || "range";
        lifecycle.requestSingleShot();
      },
      getLifecycleState: function () {
        return {
          backend: lifecycle.getBackend(),
          loopState: lifecycle.getLoopState(),
          visible: lifecycle.isVisible()
        };
      },
      destroy: function () {
        lifecycle.destroy();
      }
    };
  }

  /* =========================================================================
   * 4. FORENSIC PROOF CARD (1200x630 PNG export):
   *    renderHorrorProofCard(canvas, {
   *      ratio, workloadLabel, lanes, fastRate, baseRate,
   *      fastMs, baseMs, themeIsDark, lang, badgeText
   *    })
   * ========================================================================= */
  var CARD_COPY = {
    en: {
      eyebrow: "FORENSIC BENCHMARK PROOF · LOCAL LOOPBACK",
      faster: "FASTER",
      fastLabel: "Bloodstream",
      legacyLabel: "Legacy · Single-stream",
      lanes: "lanes",
      metricSpeedup: "SPEEDUP",
      metricFast: "BLOODSTREAM",
      metricLegacy: "LEGACY",
      footerMeta: "Open Protocols · Zero Cloud · MIT"
    },
    nl: {
      eyebrow: "FORENSISCH BENCHMARKBEWIJS · LOKALE LOOPBACK",
      faster: "SNELLER",
      fastLabel: "Bloodstream",
      legacyLabel: "Legacy · Enkele stroom",
      lanes: "banen",
      metricSpeedup: "VERSNELLING",
      metricFast: "BLOODSTREAM",
      metricLegacy: "LEGACY",
      footerMeta: "Open Protocollen · Zero Cloud · MIT"
    },
    zh: {
      eyebrow: "法医级基准测试证明 · 本地回环",
      faster: "提速倍数",
      fastLabel: "Bloodstream",
      legacyLabel: "传统基线 · 单通道",
      lanes: "通道",
      metricSpeedup: "加速比",
      metricFast: "BLOODSTREAM",
      metricLegacy: "传统基线",
      footerMeta: "开放协议 · 零云端 · MIT"
    }
  };

  function renderHorrorProofCard(canvas, opts) {
    if (!canvas) return null;
    preloadHorrorAssets();

    var o = opts || {};
    var W = 1200;
    var H = 630;
    canvas.width = W;
    canvas.height = H;
    var ctx = canvas.getContext("2d");
    if (!ctx) return null;

    var ratio = Number(o.ratio);
    if (!isFinite(ratio) || ratio <= 0) ratio = 9.8;
    var lanes = clamp(Math.round(Number(o.lanes) || 8), 2, 16);
    var workloadLabel = String(o.workloadLabel || "50 MiB Range");
    var fastRate = Number(o.fastRate);
    if (!isFinite(fastRate) || fastRate <= 0) fastRate = 497.4;
    var baseRate = Number(o.baseRate);
    if (!isFinite(baseRate) || baseRate <= 0) baseRate = 50.6;
    var fastMs = Number(o.fastMs);
    if (!isFinite(fastMs) || fastMs < 0) fastMs = 101;
    var baseMs = Number(o.baseMs);
    if (!isFinite(baseMs) || baseMs < 0) baseMs = 989;
    var dark = o.themeIsDark == null ? getThemeIsDark() : Boolean(o.themeIsDark);
    var langKey = String(o.lang || "en").toLowerCase().slice(0, 2);
    var copy = CARD_COPY[langKey] || CARD_COPY.en;
    var ratioText = ratio.toFixed(1) + "×";
    var rawBadge = o.badgeText ? String(o.badgeText).trim() : "";
    var tagText = rawBadge && !/^\d+(\.\d+)?[x×]$/i.test(rawBadge) ? rawBadge : "";

    // 1. Studio 3D waveform backdrop (obsidian dark / porcelain light)
    var bgGrad = ctx.createLinearGradient(0, 0, 0, H);
    if (dark) {
      bgGrad.addColorStop(0, "#05070e");
      bgGrad.addColorStop(0.54, "#0d060b");
      bgGrad.addColorStop(1, "#04060b");
    } else {
      bgGrad.addColorStop(0, "#f2f4f8");
      bgGrad.addColorStop(0.54, "#f4eaed");
      bgGrad.addColorStop(1, "#e2e7ef");
    }
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    // Subtle atmospheric horizon glow behind waveforms
    var glowR = ctx.createRadialGradient(W * 0.72, H * 0.56, 24, W * 0.72, H * 0.56, 460);
    glowR.addColorStop(0, dark ? "rgba(240,72,98,0.22)" : "rgba(184,20,46,0.12)");
    glowR.addColorStop(1, "rgba(240,72,98,0)");
    ctx.fillStyle = glowR;
    ctx.fillRect(0, 0, W, H);

    var glowL = ctx.createRadialGradient(W * 0.28, H * 0.58, 24, W * 0.28, H * 0.58, 360);
    glowL.addColorStop(0, dark ? "rgba(229,170,84,0.12)" : "rgba(124,78,10,0.08)");
    glowL.addColorStop(1, "rgba(229,170,84,0)");
    ctx.fillStyle = glowL;
    ctx.fillRect(0, 0, W, H);

    // Receding 3D perspective floor grid
    var horY = 308;
    var flBotY = 510;
    ctx.save();
    roundRectPath(ctx, 28, 28, W - 56, H - 56, 12);
    ctx.clip();
    ctx.strokeStyle = dark ? "rgba(240,72,98,0.14)" : "rgba(18,28,36,0.10)";
    ctx.lineWidth = 1;
    for (var pg = -9; pg <= 9; pg++) {
      ctx.beginPath();
      ctx.moveTo(W * 0.5 + pg * 42, horY);
      ctx.lineTo(W * 0.5 + pg * 118, flBotY);
      ctx.stroke();
    }
    for (var row = 1; row <= 6; row++) {
      var ry = horY + Math.pow(row / 6, 1.85) * (flBotY - horY);
      ctx.beginPath();
      ctx.moveTo(28, ry);
      ctx.lineTo(W - 28, ry);
      ctx.stroke();
    }

    // 3D stacked waveform art: left sluggish amber vs right N-lane crimson peaks
    function drawCardWave(x0, wSpan, baseY, amp, isFastCard, layerCount) {
      for (var l = 0; l < layerCount; l++) {
        var dn = layerCount > 1 ? l / (layerCount - 1) : 1;
        var ly = baseY + (dn - 0.5) * 32;
        var lw = wSpan * (0.86 + 0.14 * dn);
        var lx0 = x0 + (wSpan - lw) * 0.5;
        ctx.beginPath();
        for (var s = 0; s <= 48; s++) {
          var u = s / 48;
          var env = Math.pow(Math.sin(u * Math.PI), 0.55);
          var wv = isFastCard
            ? (0.52 + 0.28 * Math.sin(u * 12 + l * 1.6) + 0.20 * Math.sin(u * 25 + l * 2.4))
            : (0.42 + 0.34 * Math.sin(u * 10 + 0.8) + 0.22 * Math.sin(u * 21));
          var y = ly - env * wv * amp * (isFastCard ? (0.58 + 0.42 * dn) : 0.42);
          var x = lx0 + u * lw;
          if (s === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = isFastCard
          ? (dark ? "rgba(255,108,132," + (0.28 + 0.62 * dn).toFixed(2) + ")" : "rgba(184,20,46," + (0.25 + 0.55 * dn).toFixed(2) + ")")
          : (dark ? "rgba(229,170,84,0.82)" : "rgba(124,78,10,0.75)");
        ctx.lineWidth = isFastCard ? (1.2 + dn * 1.3) : 2.2;
        ctx.stroke();

        ctx.lineTo(lx0 + lw, ly);
        ctx.lineTo(lx0, ly);
        ctx.closePath();
        var wg = ctx.createLinearGradient(0, ly - amp, 0, ly);
        if (isFastCard) {
          wg.addColorStop(0, "rgba(240,72,98," + (0.08 + 0.16 * dn).toFixed(2) + ")");
          wg.addColorStop(1, "rgba(240,72,98,0.01)");
        } else {
          wg.addColorStop(0, "rgba(229,170,84,0.22)");
          wg.addColorStop(1, "rgba(229,170,84,0.01)");
        }
        ctx.fillStyle = wg;
        ctx.fill();
      }
    }

    drawCardWave(66, 470, 382, 118, false, 1);
    drawCardWave(606, 526, 382, 144, true, Math.min(lanes, 10));
    ctx.restore();

    // Inner precision frame + top crimson accent bar
    roundRectPath(ctx, 28, 28, W - 56, H - 56, 12);
    ctx.strokeStyle = dark ? "rgba(240,72,98,0.28)" : "rgba(18,28,36,0.16)";
    ctx.lineWidth = 2;
    ctx.stroke();

    var accentGrad = ctx.createLinearGradient(28, 28, W - 28, 28);
    accentGrad.addColorStop(0, "#5c0812");
    accentGrad.addColorStop(0.35, "#e12642");
    accentGrad.addColorStop(0.75, "#f04862");
    accentGrad.addColorStop(1, "#ff8a70");
    ctx.fillStyle = accentGrad;
    ctx.fillRect(28, 28, W - 56, 6);

    // 2. Header typography
    var ink = dark ? "#f3f5f8" : "#0c1015";
    var muted = dark ? "#98a4b0" : "#4b5563";
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    ctx.fillStyle = muted;
    ctx.font = "600 15px 'IBM Plex Mono', monospace";
    var eyebrowText = copy.eyebrow;
    ctx.fillText(eyebrowText, 68, 86);
    if (tagText) {
      var eyeW = ctx.measureText(eyebrowText).width;
      ctx.font = "700 12px 'IBM Plex Mono', monospace";
      var tagPadX = 9;
      var tagW = ctx.measureText(tagText).width + tagPadX * 2;
      var tagX = Math.min(820 - tagW, 68 + eyeW + 14);
      if (tagX > 68 + eyeW + 6) {
        roundRectPath(ctx, tagX, 70, tagW, 22, 4);
        ctx.fillStyle = dark ? "rgba(240,72,98,0.16)" : "rgba(184,20,46,0.10)";
        ctx.fill();
        ctx.strokeStyle = dark ? "rgba(240,72,98,0.48)" : "rgba(184,20,46,0.38)";
        ctx.lineWidth = 1.25;
        ctx.stroke();
        ctx.fillStyle = dark ? "#ff8a9b" : "#b8142e";
        ctx.textBaseline = "middle";
        ctx.fillText(tagText, tagX + tagPadX, 81.5);
        ctx.textBaseline = "alphabetic";
      }
    }

    ctx.fillStyle = ink;
    ctx.font = "700 54px 'Outfit', 'Anton', Impact, sans-serif";
    ctx.fillText("BLOODSTREAM", 68, 148);

    ctx.fillStyle = dark ? "#f04862" : "#b8142e";
    ctx.font = "600 20px 'IBM Plex Mono', monospace";
    ctx.fillText("DOWNLOAD ENGINE · " + workloadLabel + " · " + lanes + " " + copy.lanes, 68, 184);

    // 3. Right-side dynamic speedup glass reticle (zero mismatched rock sprite!)
    var retX = 996;
    var retY = 148;
    var retW = langKey === "en" ? 236 : 268;
    var retH = 128;
    roundRectPath(ctx, retX - retW * 0.5, retY - retH * 0.5, retW, retH, 8);
    ctx.fillStyle = dark ? "rgba(7,9,15,0.78)" : "rgba(252,253,255,0.88)";
    ctx.fill();
    ctx.strokeStyle = dark ? "rgba(240,72,98,0.45)" : "rgba(184,20,46,0.38)";
    ctx.lineWidth = 1.6;
    ctx.stroke();

    var cb = 14;
    ctx.strokeStyle = dark ? "#f04862" : "#b8142e";
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(retX - retW * 0.5, retY - retH * 0.5 + cb); ctx.lineTo(retX - retW * 0.5, retY - retH * 0.5); ctx.lineTo(retX - retW * 0.5 + cb, retY - retH * 0.5);
    ctx.moveTo(retX + retW * 0.5 - cb, retY - retH * 0.5); ctx.lineTo(retX + retW * 0.5, retY - retH * 0.5); ctx.lineTo(retX + retW * 0.5, retY - retH * 0.5 + cb);
    ctx.moveTo(retX - retW * 0.5, retY + retH * 0.5 - cb); ctx.lineTo(retX - retW * 0.5, retY + retH * 0.5); ctx.lineTo(retX - retW * 0.5 + cb, retY + retH * 0.5);
    ctx.moveTo(retX + retW * 0.5 - cb, retY + retH * 0.5); ctx.lineTo(retX + retW * 0.5, retY + retH * 0.5); ctx.lineTo(retX + retW * 0.5, retY + retH * 0.5 - cb);
    ctx.stroke();

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = ink;
    ctx.font = "700 62px 'Outfit', 'Anton', sans-serif";
    ctx.fillText(ratioText, retX, retY - 12);
    ctx.fillStyle = dark ? "#ff8a9b" : "#b8142e";
    ctx.font = "600 16px 'IBM Plex Mono', monospace";
    ctx.fillText(copy.faster + " · " + lanes + "×", retX, retY + 34);
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";

    // 4. Compact comparison labels directly under the 3D waveform peaks
    ctx.fillStyle = dark ? "#e5aa54" : "#7c4e0a";
    ctx.font = "600 18px 'IBM Plex Mono', monospace";
    ctx.fillText(copy.legacyLabel + " · " + baseRate.toFixed(1) + " MiB/s", 68, 434);
    ctx.textAlign = "right";
    ctx.fillStyle = dark ? "#ff8a9b" : "#b8142e";
    ctx.fillText(copy.fastLabel + " (" + lanes + "×) · " + fastRate.toFixed(1) + " MiB/s", W - 68, 434);
    ctx.textAlign = "left";

    // 5. Sleek horizontal comparison bars
    var barX = 68;
    var barW = W - 136;
    var maxRate = Math.max(fastRate, baseRate, 1);

    roundRectPath(ctx, barX, 448, barW, 10, 5);
    ctx.fillStyle = dark ? "rgba(255,255,255,0.08)" : "rgba(12,16,21,0.10)";
    ctx.fill();
    var fastBarW = Math.max(24, barW * clamp(fastRate / maxRate, 0, 1));
    roundRectPath(ctx, barX, 448, fastBarW, 10, 5);
    var fastGrad = ctx.createLinearGradient(barX, 448, barX + fastBarW, 448);
    fastGrad.addColorStop(0, "#7c0d1f");
    fastGrad.addColorStop(0.6, "#f04862");
    fastGrad.addColorStop(1, "#ff99a8");
    ctx.fillStyle = fastGrad;
    ctx.fill();

    var baseBarW = Math.max(18, barW * clamp(baseRate / maxRate, 0, 1));
    roundRectPath(ctx, barX, 466, baseBarW, 8, 4);
    ctx.fillStyle = dark ? "#e5aa54" : "#8b570c";
    ctx.fill();

    // 6. Compact metric strip + footer stamp
    var stripY = 496;
    ctx.fillStyle = dark ? "rgba(255,255,255,0.08)" : "rgba(12,16,21,0.12)";
    ctx.fillRect(barX, stripY, barW, 1.5);

    var statsCols = [
      { k: copy.metricSpeedup, v: ratioText, accent: true },
      { k: copy.metricFast, v: fastMs.toFixed(fastMs < 10 ? 1 : 0) + " ms", accent: false },
      { k: copy.metricLegacy, v: Math.round(baseMs) + " ms", accent: false }
    ];
    for (var sc = 0; sc < statsCols.length; sc++) {
      var sx = barX + sc * 255;
      ctx.fillStyle = muted;
      ctx.font = "600 13px 'IBM Plex Mono', monospace";
      ctx.fillText(statsCols[sc].k, sx, stripY + 30);
      ctx.fillStyle = statsCols[sc].accent ? (dark ? "#f04862" : "#b8142e") : ink;
      ctx.font = "700 30px 'Outfit', 'Anton', sans-serif";
      ctx.fillText(statsCols[sc].v, sx, stripY + 64);
    }

    ctx.fillStyle = ink;
    ctx.font = "700 20px 'IBM Plex Mono', monospace";
    ctx.textAlign = "right";
    ctx.fillText("bdle.stream", barX + barW, stripY + 46);
    ctx.fillStyle = muted;
    ctx.font = "500 14px 'IBM Plex Mono', monospace";
    ctx.fillText(copy.footerMeta, barX + barW, stripY + 70);
    ctx.textAlign = "left";

    return canvas;
  }

  var api = {
    createHeroScene: createHeroScene,
    createSplitscreenScene: createSplitscreenScene,
    createPipelineScene: createPipelineScene,
    renderHorrorProofCard: renderHorrorProofCard,
    onReducedMotionChange: onReducedMotionChange
  };

  Object.defineProperty(api, "isReducedMotion", {
    get: function () { return reducedMotion; },
    enumerable: true
  });

  window.BloodstreamWebGL = api;
})();
