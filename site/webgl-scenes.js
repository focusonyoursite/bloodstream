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

  float hash(vec2 p) {
    p = fract(p * vec2(127.1, 311.7));
    p += dot(p, p + 34.23);
    return fract(p.x * p.y);
  }

  float vnoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  void main() {
    float aspect = u_res.x / max(u_res.y, 1.0);
    vec2 uv = v_uv;
    uv.y += u_shake * 0.0085;

    // 1. Grimy glazed slate-teal surgical tile chamber
    float tileCols = clamp(round(aspect * 5.2), 4.0, 9.0);
    float tileRows = 7.2;
    vec2 tp = vec2(uv.x * tileCols, uv.y * tileRows);
    float rowIdx = floor(tp.y);
    tp.x += mod(rowIdx, 2.0) * 0.5;
    vec2 tileId = floor(tp);
    vec2 tf = fract(tp);

    float tileRand = hash(tileId + vec2(u_isFast * 17.0, 3.0));
    float groutX = smoothstep(0.042, 0.0, min(tf.x, 1.0 - tf.x));
    float groutY = smoothstep(0.055, 0.0, min(tf.y, 1.0 - tf.y));
    float grout = max(groutX, groutY);

    float grime = vnoise(uv * vec2(8.0, 6.0) + vec2(u_isFast * 5.3, 1.7));
    float dripNoise = vnoise(vec2(uv.x * 18.0 + u_isFast * 4.0, uv.y * 2.2));
    float seepage = smoothstep(0.42, 0.92, uv.y) * smoothstep(0.46, 0.85, dripNoise) * 0.55;

    // Warm tungsten overhead lamp with subtle flicker on legacy chamber
    float tAnim = u_reduced > 0.5 ? 1.2 : u_time;
    float flick = u_isFast < 0.5
      ? (0.93 + 0.07 * sin(tAnim * 4.3 + sin(tAnim * 11.7) * 0.8)) * (u_reduced > 0.5 ? 1.0 : (0.96 + 0.04 * sin(tAnim * 23.0)))
      : (0.98 + 0.02 * sin(tAnim * 3.1));
    float lampDist = length(vec2((uv.x - 0.5) * aspect * 0.95, (uv.y - 0.92) * 1.15));
    float lamp = exp(-lampDist * lampDist * 2.35) * flick;

    vec3 col;
    if (u_dark > 0.5) {
      vec3 baseTile = u_isFast > 0.5 ? vec3(0.044, 0.074, 0.088) : vec3(0.062, 0.102, 0.120);
      vec3 groutCol = vec3(0.015, 0.023, 0.029);
      vec3 tileTint = baseTile * (0.86 + tileRand * 0.28) * (0.84 + grime * 0.30);
      col = mix(tileTint, groutCol, grout * 0.82);
      col = mix(col, vec3(0.036, 0.046, 0.042), seepage * 0.65);
      // Warm tungsten reflection + oxidized wall sheen
      col += (u_isFast > 0.5 ? vec3(0.85, 0.35, 0.38) : vec3(0.95, 0.77, 0.48)) * lamp * (0.14 + (1.0 - grout) * 0.06);
      // Subtle oxidized rust patches on legacy chamber
      if (u_isFast < 0.5) {
        float rust = smoothstep(0.62, 0.88, vnoise(uv * vec2(10.0, 9.0) + 4.1)) * (1.0 - uv.y * 0.5);
        col = mix(col, vec3(0.22, 0.11, 0.05), rust * 0.24);
      }
    } else {
      vec3 baseTile = u_isFast > 0.5 ? vec3(0.898, 0.918, 0.929) : vec3(0.878, 0.902, 0.914);
      vec3 groutCol = vec3(0.680, 0.729, 0.757);
      vec3 tileTint = baseTile * (0.95 + tileRand * 0.07) * (0.94 + grime * 0.08);
      col = mix(tileTint, groutCol, grout * 0.62);
      col = mix(col, vec3(0.75, 0.78, 0.76), seepage * 0.22);
      col += (u_isFast > 0.5 ? vec3(0.92, 0.42, 0.48) : vec3(0.96, 0.82, 0.58)) * lamp * 0.08;
    }

    // Active arena bounds synced with HUD header & bottom oscilloscope panel
    float arenaSpan = max(u_arenaTop - u_arenaBottom, 0.1);
    float ty = (uv.y - u_arenaBottom) / arenaSpan;
    float inArena = step(0.0, ty) * step(ty, 1.0);

    if (u_isFast > 0.5) {
      // 2B. BLOODSTREAM // PRESSURIZED N-LANE ARTERIAL GLASS MANIFOLD
      float laneN = clamp(u_lanes, 2.0, 16.0);
      float padY = 0.065;
      float innerY = (ty - padY) / max(1.0 - padY * 2.0, 0.1);
      float inManifoldY = step(0.0, innerY) * step(innerY, 1.0) * inArena;

      float pipeX0 = 0.055;
      float pipeX1 = 0.945;
      float px = (uv.x - pipeX0) / (pipeX1 - pipeX0);
      float inSpanX = step(0.0, px) * step(px, 1.0);

      // Left & right machined steel manifold headers
      float headerMask = (step(0.025, uv.x) * step(uv.x, pipeX0) + step(pipeX1, uv.x) * step(uv.x, 0.975)) * inManifoldY;
      float hEdge = min(abs(fract((uv.x < 0.5 ? uv.x - 0.025 : uv.x - pipeX1) / 0.03)), 1.0);
      vec3 steelBase = u_dark > 0.5 ? vec3(0.11, 0.14, 0.17) : vec3(0.32, 0.37, 0.41);
      vec3 steelCol = steelBase * (0.72 + 0.52 * sin(hEdge * 3.14159));
      float boltY = abs(fract(innerY * min(laneN, 8.0)) - 0.5);
      float bolt = smoothstep(0.14, 0.04, length(vec2((hEdge - 0.5) * 1.4, boltY * 2.0)));
      steelCol += (u_dark > 0.5 ? vec3(0.35, 0.40, 0.44) : vec3(0.65, 0.70, 0.74)) * bolt * 0.45;
      col = mix(col, steelCol, headerMask);

      // Individual pressurized arterial glass tubes
      if (inManifoldY > 0.5 && inSpanX > 0.5) {
        float slot = innerY * laneN;
        float laneIdx = floor(slot);
        float f = fract(slot);
        // Clamp visual gap cleanly across 2..16 lanes
        float tubeHalf = clamp(mix(0.30, 0.39, (laneN - 2.0) / 14.0), 0.28, 0.40);
        float distY = abs(f - 0.5) / tubeHalf;
        float tubeMask = smoothstep(1.04, 0.94, distY);
        float ny = clamp((f - 0.5) / tubeHalf, -1.0, 1.0); // -1 bottom, +1 top

        // Ambient venous glow cast onto tiled wall behind tube
        float wallHalo = exp(-pow(abs(distY), 2.0) * 1.35) * smoothstep(0.0, 0.25, u_progress);
        col += vec3(0.36, 0.03, 0.07) * wallHalo * (u_dark > 0.5 ? 0.32 : 0.10);

        if (tubeMask > 0.01) {
          float seed = fract(sin(laneIdx * 12.9898 + 7.13) * 43758.5453);
          float stagger = (seed - 0.5) * 0.12 * sin(clamp(u_progress, 0.0, 1.0) * 3.14159265);
          float leadEdge = clamp(u_progress + stagger, 0.0, 1.0);

          // Hollow borosilicate glass cavity
          float cylShade = sqrt(max(1.0 - ny * ny, 0.0));
          vec3 cavity = u_dark > 0.5
            ? mix(vec3(0.025, 0.036, 0.045), vec3(0.068, 0.095, 0.112), cylShade * 0.65)
            : mix(vec3(0.69, 0.74, 0.78), vec3(0.84, 0.87, 0.90), cylShade * 0.85);

          // Pressurized arterial fluid inside tube
          float fillMask = step(0.002, u_progress) * smoothstep(leadEdge + 0.018, leadEdge - 0.015, px);
          float speedFreq = u_progress > 0.0 && u_progress < 1.0 ? 5.6 : 1.5;
          float wave = 0.5 + 0.5 * sin(px * (16.0 + seed * 9.0) - tAnim * (speedFreq + seed * 2.2) + laneIdx * 1.7);
          float pulse = pow(max(0.0, sin(px * 6.8 - tAnim * (speedFreq * 1.35 + seed * 1.4) + laneIdx * 2.3)), 4.0);
          float meniscus = exp(-pow(abs(px - leadEdge) * 26.0, 2.0)) * step(0.01, u_progress) * step(u_progress, 0.992);

          vec3 oxDeep = vec3(0.102, 0.008, 0.020);   // #1a0205
          vec3 oxBody = vec3(0.361, 0.031, 0.071);   // #5c0812
          vec3 oxRich = vec3(0.765, 0.082, 0.176);   // pressurized arterial body
          vec3 oxGlint = vec3(0.941, 0.282, 0.384);  // #f04862
          vec3 oxWarm = vec3(1.000, 0.560, 0.460);

          vec3 bloodCol = mix(oxDeep, oxBody, 0.30 + cylShade * 0.70);
          bloodCol = mix(bloodCol, oxRich, (0.28 + wave * 0.48) * smoothstep(-0.65, 0.45, ny));
          bloodCol += oxGlint * (pulse * 0.65 + meniscus * 1.15) * (0.45 + 0.55 * cylShade);
          bloodCol += oxWarm * meniscus * smoothstep(0.0, 0.7, ny) * 0.55;

          // Subtle micro-bubbles racing downstream while active
          float bubbleGrid = vnoise(vec2(px * 44.0 - tAnim * speedFreq * 3.4, ny * 6.0 + laneIdx * 5.0));
          float bubbles = smoothstep(0.84, 0.95, bubbleGrid) * (u_progress > 0.0 && u_progress < 1.0 ? 0.42 : 0.14);
          bloodCol += vec3(1.0, 0.72, 0.68) * bubbles;

          vec3 tubeCol = mix(cavity, bloodCol, fillMask);

          // Thick borosilicate glass specular highlights & rim darkening
          float topSpec = exp(-pow((ny - 0.58) * 6.5, 2.0));
          float rimDark = smoothstep(0.72, 1.02, abs(ny));
          float botRefl = exp(-pow((ny + 0.66) * 7.2, 2.0));
          tubeCol = mix(tubeCol, vec3(0.015, 0.020, 0.025), rimDark * (u_dark > 0.5 ? 0.58 : 0.26));
          tubeCol += vec3(1.00, 0.92, 0.84) * topSpec * (fillMask > 0.5 ? 0.34 : 0.18);
          tubeCol += vec3(0.62, 0.80, 0.86) * botRefl * (u_dark > 0.5 ? 0.12 : 0.16);

          // Clamp end ferrules
          float ferrule = smoothstep(0.032, 0.0, min(px, 1.0 - px));
          tubeCol = mix(tubeCol, steelBase * 1.15, ferrule * 0.85);

          col = mix(col, tubeCol, tubeMask);
        }
      }

      // Subtle dark venous splatter bloom when Bloodstream finishes
      if (u_doneFlash > 0.01 && u_doneFlash < 0.99) {
        vec2 fc = (uv - vec2(0.52, (u_arenaBottom + u_arenaTop) * 0.5)) * vec2(aspect, 1.0);
        float fr = length(fc);
        float shock = exp(-pow(abs(fr - u_doneFlash * 0.85), 2.0) * 140.0) * (1.0 - u_doneFlash);
        float poolBloom = exp(-fr * fr * 11.0) * (1.0 - u_doneFlash * 0.65);
        col = mix(col, vec3(0.24, 0.02, 0.05), poolBloom * 0.34);
        col += vec3(0.941, 0.282, 0.384) * shock * (u_dark > 0.5 ? 0.72 : 0.42);
      }
    } else {
      // 2A. LEGACY // BLOAT — Single heavy oxidized rust/amber conduit
      float pipeY0 = 0.50;
      float pipeHalf = 0.105;
      float ny = (ty - pipeY0) / pipeHalf;
      float pipeX0 = 0.05;
      float pipeX1 = 0.95;
      float px = (uv.x - pipeX0) / (pipeX1 - pipeX0);
      float inSpanX = step(0.0, px) * step(px, 1.0) * inArena;

      // Cast wall shadow directly beneath heavy pipe (smoothly faded to avoid arena seam)
      float arenaFadeY = smoothstep(0.0, 0.18, ty) * smoothstep(1.0, 0.82, ty);
      float spanFadeX = smoothstep(0.0, 0.08, px) * smoothstep(1.0, 0.92, px);
      float pipeShadow = exp(-pow((ty - (pipeY0 - pipeHalf * 1.25)) * 10.0, 2.0)) * spanFadeX * arenaFadeY;
      col *= 1.0 - pipeShadow * (u_dark > 0.5 ? 0.52 : 0.22);

      // Sluggish amber warning aura during cold-start stall
      float stallPulse = 0.5 + 0.5 * sin(tAnim * 9.0);
      if (u_bootStall > 0.5) {
        float warnAura = exp(-pow((ty - pipeY0) * 4.5, 2.0)) * spanFadeX * arenaFadeY;
        col += vec3(0.76, 0.42, 0.10) * warnAura * (0.14 + 0.16 * stallPulse) * (u_dark > 0.5 ? 1.0 : 0.5);
      }

      if (abs(ny) <= 1.18 && inSpanX > 0.5) {
        // Flange collars at 0.16, 0.50, 0.84
        float flange = smoothstep(0.022, 0.014, abs(px - 0.16)) +
                       smoothstep(0.022, 0.014, abs(px - 0.50)) +
                       smoothstep(0.022, 0.014, abs(px - 0.84));
        flange = clamp(flange, 0.0, 1.0);
        float maxNy = mix(1.0, 1.18, flange);
        float pipeMask = smoothstep(maxNy + 0.05, maxNy - 0.04, abs(ny));

        if (pipeMask > 0.01) {
          float nny = clamp(ny / maxNy, -1.0, 1.0);
          float cyl = sqrt(max(1.0 - nny * nny, 0.0));
          float rustTex = vnoise(vec2(px * 19.0, nny * 5.0 + 3.2));
          vec3 iron = u_dark > 0.5
            ? mix(vec3(0.11, 0.11, 0.10), vec3(0.28, 0.16, 0.08), smoothstep(0.35, 0.78, rustTex))
            : mix(vec3(0.39, 0.37, 0.34), vec3(0.54, 0.33, 0.16), smoothstep(0.38, 0.80, rustTex));
          iron *= 0.42 + 0.78 * cyl;

          // Recessed sludge sight-glass window along center of conduit
          float sightMask = step(abs(ny), 0.56) * step(0.04, px) * step(px, 0.96) * (1.0 - flange * 0.85);
          if (sightMask > 0.01) {
            float fill = step(0.002, u_progress) * smoothstep(u_progress + 0.015, u_progress - 0.02, px);
            float dragWave = 0.5 + 0.5 * sin(px * 11.0 - tAnim * (u_bootStall > 0.5 ? 0.25 : 1.35));
            vec3 emptySludge = u_dark > 0.5 ? vec3(0.04, 0.04, 0.04) : vec3(0.27, 0.25, 0.22);
            vec3 amberSludge = mix(vec3(0.29, 0.14, 0.04), vec3(0.878, 0.659, 0.337), 0.42 + dragWave * 0.48);
            vec3 sightCol = mix(emptySludge, amberSludge, fill);
            // Stall flicker highlight
            sightCol += vec3(0.95, 0.65, 0.25) * u_bootStall * stallPulse * 0.25 * (1.0 - fill * 0.4);
            // Thick murky glass reflection
            sightCol += vec3(0.95, 0.88, 0.72) * exp(-pow((ny - 0.34) * 9.0, 2.0)) * 0.22;
            iron = mix(iron, sightCol, sightMask);
          }

          // Top tungsten highlight on corroded pipe rim
          iron += vec3(0.96, 0.82, 0.62) * exp(-pow((nny - 0.56) * 5.8, 2.0)) * (flange > 0.5 ? 0.24 : 0.16);
          col = mix(col, iron, pipeMask);
        }
      }
    }

    // Deep damp chamber edge AO vignette
    vec2 vigUv = uv * (1.0 - uv);
    float vig = clamp(pow(vigUv.x * vigUv.y * 16.0, 0.24), 0.0, 1.0);
    if (u_dark > 0.5) {
      col = mix(vec3(0.014, 0.020, 0.025), col, 0.42 + 0.58 * vig);
    } else {
      col = mix(vec3(0.76, 0.80, 0.83), col, 0.72 + 0.28 * vig);
    }

    fragColor = vec4(col, 1.0);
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
        shake: gl.getUniformLocation(prog, "u_shake")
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

    function hasActiveFlash(now) {
      if (state.fastDoneAt <= 0) return false;
      var age = (now - state.fastDoneAt) * 0.001;
      return age >= 0 && age < 0.95;
    }

    function computeLayout(w, h, dpr) {
      var panelH = Math.min(Math.round(h * 0.30), Math.round(92 * dpr));
      var topZoneH = Math.min(Math.round(h * 0.22), Math.round(78 * dpr));
      var arenaTopPx = topZoneH;
      var arenaBotPx = Math.max(arenaTopPx + 40 * dpr, h - panelH);
      return {
        midX: Math.floor(w * 0.5),
        panelH: panelH,
        py: h - panelH,
        topZoneH: topZoneH,
        arenaTopPx: arenaTopPx,
        arenaBotPx: arenaBotPx,
        arenaH: Math.max(1, arenaBotPx - arenaTopPx),
        uArenaBottom: clamp((h - arenaBotPx) / Math.max(h, 1), 0.05, 0.45),
        uArenaTop: clamp((h - arenaTopPx) / Math.max(h, 1), 0.55, 0.96)
      };
    }

    function computeVictoryMotion(now) {
      if (reducedMotion || state.fastDoneAt <= 0) {
        return { flash: 0, shake: 0, slamAge: 99 };
      }
      var age = (now - state.fastDoneAt) * 0.001;
      if (age < 0) return { flash: 0, shake: 0, slamAge: 99 };
      var flash = age < 0.9 ? age / 0.9 : 0;
      var shake = age < 0.52 ? Math.exp(-age * 7.8) * Math.sin(age * 28.0) : 0;
      return { flash: flash, shake: shake, slamAge: age };
    }

    function drawFallbackBackdrop(sz, layout, dark, tSec, motion) {
      if (!hctx) return;
      var w = sz.w, h = sz.h, dpr = sz.dpr;
      var midX = layout.midX;
      var rightW = w - midX;
      var arenaTop = layout.arenaTopPx;
      var arenaH = layout.arenaH;

      // 1. Grimy surgical tile chambers on both halves
      drawSurgicalTileGrid(hctx, 0, 0, midX, h, dpr, dark, false);
      drawSurgicalTileGrid(hctx, midX, 0, rightW, h, dpr, dark, true);

      // 2. Left pane: sluggish single oxidized amber/rust conduit
      var pipeX0 = midX * 0.05;
      var pipeW = midX * 0.90;
      var pipeH = Math.max(14 * dpr, arenaH * 0.21);
      var pipeY = arenaTop + arenaH * 0.50 - pipeH * 0.5 + motion.shake * 2.5 * dpr;

      hctx.fillStyle = dark ? "rgba(0,0,0,0.48)" : "rgba(12,14,20,0.18)";
      hctx.fillRect(pipeX0, pipeY + pipeH * 0.92, pipeW, pipeH * 0.36);

      var ironGrad = hctx.createLinearGradient(0, pipeY, 0, pipeY + pipeH);
      ironGrad.addColorStop(0, dark ? "#3b2819" : "#6b5540");
      ironGrad.addColorStop(0.28, dark ? "#5c3d24" : "#8e6f4e");
      ironGrad.addColorStop(0.55, dark ? "#231a14" : "#4b4139");
      ironGrad.addColorStop(1, dark ? "#140f0c" : "#302a24");
      roundRectPath(hctx, pipeX0, pipeY, pipeW, pipeH, 5 * dpr);
      hctx.fillStyle = ironGrad;
      hctx.fill();

      // Collar flanges
      var flangeXs = [0.16, 0.50, 0.84];
      for (var fi = 0; fi < flangeXs.length; fi++) {
        var fx = pipeX0 + pipeW * flangeXs[fi] - 4 * dpr;
        hctx.fillStyle = dark ? "#2c221b" : "#51473f";
        hctx.fillRect(fx, pipeY - 4 * dpr, 8 * dpr, pipeH + 8 * dpr);
      }

      // Sight-glass & amber sludge
      var sH = pipeH * 0.52;
      var sY = pipeY + (pipeH - sH) * 0.5;
      var sX = pipeX0 + pipeW * 0.04;
      var sW = pipeW * 0.92;
      hctx.fillStyle = dark ? "#0d0c0a" : "#38342f";
      hctx.fillRect(sX, sY, sW, sH);
      var bFillW = sW * clamp(state.baseProgress, 0, 1);
      if (bFillW > 0) {
        var sGrad = hctx.createLinearGradient(sX, sY, sX + bFillW, sY);
        sGrad.addColorStop(0, "#4f2709");
        sGrad.addColorStop(0.75, "#b36b1e");
        sGrad.addColorStop(1, dark ? "#e0a856" : "#d08e35");
        hctx.fillStyle = sGrad;
        hctx.fillRect(sX, sY, bFillW, sH);
      }
      if (state.baseBooting) {
        var stallAlpha = reducedMotion ? 0.25 : 0.14 + 0.18 * (0.5 + 0.5 * Math.sin(tSec * 9.0));
        hctx.fillStyle = "rgba(224,168,86," + stallAlpha.toFixed(3) + ")";
        hctx.fillRect(sX, sY, sW, sH);
      }
      // Top glass sheen
      hctx.fillStyle = "rgba(255,232,190,0.18)";
      hctx.fillRect(sX, sY + sH * 0.1, sW, Math.max(1.5, sH * 0.16));

      // 3. Right pane: pressurized N-lane arterial glass manifold tubes
      var laneN = clamp(Math.round(state.lanes) || 8, 2, 16);
      var padY = arenaH * 0.065;
      var manifoldTop = arenaTop + padY + motion.shake * 3.0 * dpr;
      var manifoldH = arenaH - padY * 2;
      var tubeX0 = midX + rightW * 0.055;
      var tubeW = rightW * 0.89;
      var slotH = manifoldH / laneN;
      var tubeH = Math.max(3 * dpr, slotH * clamp(0.60 + (laneN - 2) * 0.013, 0.58, 0.78));

      // Steel headers
      hctx.fillStyle = dark ? "#1c242b" : "#55616a";
      hctx.fillRect(midX + rightW * 0.025, manifoldTop, rightW * 0.032, manifoldH);
      hctx.fillRect(tubeX0 + tubeW, manifoldTop, rightW * 0.032, manifoldH);

      for (var l = 0; l < laneN; l++) {
        var cy = manifoldTop + (l + 0.5) * slotH;
        var ty = cy - tubeH * 0.5;
        var seed = (Math.sin(l * 12.9898 + 7.13) * 43758.5453) % 1;
        if (seed < 0) seed += 1;
        var stagger = (seed - 0.5) * 0.12 * Math.sin(clamp(state.fastProgress, 0, 1) * Math.PI);
        var lead = clamp(state.fastProgress + stagger, 0, 1);

        // Cavity
        roundRectPath(hctx, tubeX0, ty, tubeW, tubeH, tubeH * 0.42);
        hctx.fillStyle = dark ? "#0b1217" : "#c0cbd2";
        hctx.fill();

        // Arterial oxblood fill
        if (state.fastProgress > 0.002 && lead > 0.005) {
          var fw = Math.max(tubeH * 0.5, tubeW * lead);
          hctx.save();
          roundRectPath(hctx, tubeX0, ty, fw, tubeH, tubeH * 0.42);
          hctx.clip();
          var bGrad = hctx.createLinearGradient(0, ty, 0, ty + tubeH);
          bGrad.addColorStop(0, "#1a0205");
          bGrad.addColorStop(0.45, "#5c0812");
          bGrad.addColorStop(0.85, "#a81126");
          bGrad.addColorStop(1, "#2a0308");
          hctx.fillStyle = bGrad;
          hctx.fillRect(tubeX0, ty, fw, tubeH);

          // Traveling arterial pulse glints
          var pulsePhase = reducedMotion ? 0.52 : ((tSec * (1.25 + seed * 0.5) + l * 0.23) % 1);
          var px = tubeX0 + fw * pulsePhase;
          var pGrad = hctx.createRadialGradient(px, cy, 0, px, cy, Math.max(12 * dpr, tubeW * 0.16));
          pGrad.addColorStop(0, "rgba(240,72,98,0.85)");
          pGrad.addColorStop(1, "rgba(240,72,98,0)");
          hctx.fillStyle = pGrad;
          hctx.fillRect(tubeX0, ty, fw, tubeH);

          // Bright meniscus tip while racing
          if (state.fastProgress < 0.992) {
            hctx.fillStyle = "#ff8a70";
            hctx.fillRect(tubeX0 + fw - Math.max(2, 4 * dpr), ty, Math.max(2, 4 * dpr), tubeH);
          }
          hctx.restore();
        }

        // Top borosilicate specular highlight
        hctx.fillStyle = dark ? "rgba(255,235,214,0.22)" : "rgba(255,255,255,0.52)";
        hctx.fillRect(tubeX0 + 2 * dpr, ty + tubeH * 0.16, tubeW - 4 * dpr, Math.max(1, tubeH * 0.18));
      }

      if (motion.flash > 0.01 && motion.flash < 0.99) {
        var rcx = midX + rightW * 0.5;
        var rcy = arenaTop + arenaH * 0.5;
        var shockR = Math.min(rightW, arenaH) * (0.24 + motion.flash * 0.72);
        hctx.beginPath();
        hctx.arc(rcx, rcy, shockR, 0, Math.PI * 2);
        hctx.strokeStyle = dark
          ? "rgba(240,72,98," + ((1 - motion.flash) * 0.65).toFixed(3) + ")"
          : "rgba(196,24,52," + ((1 - motion.flash) * 0.42).toFixed(3) + ")";
        hctx.lineWidth = Math.max(2, 2.8 * dpr);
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
      var fontVal = "400 " + Math.round((compact ? 22 : 28) * dpr) + "px 'Anton', Impact, sans-serif";
      var fontStamp = "400 " + Math.round((compact ? 20 : 25) * dpr) + "px 'Anton', Impact, sans-serif";

      var arenaTop = layout.arenaTopPx;
      var arenaH = layout.arenaH;
      var py = layout.py;
      var shakeY = motion.shake * 3.5 * dpr;

      // Subtle venous corner splatter inside right chamber (scales in with perfusion progress)
      var splatterAlpha = (dark ? 0.14 : 0.08) * (0.45 + 0.55 * clamp(state.fastProgress, 0, 1));
      var splatImg = getHorrorImage("splatter");
      hctx.save();
      hctx.beginPath();
      hctx.rect(midX, 0, rightW, py);
      hctx.clip();
      if (splatImg) {
        hctx.globalAlpha = splatterAlpha;
        drawImageContain(hctx, splatImg, midX + rightW * 0.72, arenaTop + arenaH * 0.44, rightW * 0.95, arenaH * 1.15);
      } else {
        drawProceduralVenousSplatter(hctx, midX + rightW * 0.68, arenaTop + arenaH * 0.48, Math.min(rightW, arenaH) * 0.92, dark, splatterAlpha * 1.45);
      }
      hctx.restore();

      // Left chamber: steaming raw branded meat/bloat icon dragging along the sluggish conduit
      var meatImg = getHorrorImage("meatSlow");
      var leftPipeX0 = midX * 0.05;
      var leftPipeW = midX * 0.90;
      var meatW = clamp(midX * (compact ? 0.34 : 0.25), 54 * dpr, 118 * dpr);
      var meatH = meatW * 0.62;
      var meatMinX = leftPipeX0 + meatW * 0.44;
      var meatMaxX = leftPipeX0 + leftPipeW - meatW * 0.44;
      var meatX = meatMinX + (meatMaxX - meatMinX) * clamp(state.baseProgress, 0, 1);
      var meatBob = reducedMotion ? 0 : Math.sin(tSec * (state.baseBooting ? 2.2 : 4.2)) * 1.6 * dpr;
      var meatY = arenaTop + arenaH * 0.49 + meatBob + shakeY * 0.35;

      // Viscous trailing smear behind the meat icon on the conduit
      if (state.baseProgress > 0.02) {
        var trailGrad = hctx.createLinearGradient(leftPipeX0, meatY, meatX, meatY);
        trailGrad.addColorStop(0, "rgba(62,18,12,0)");
        trailGrad.addColorStop(1, dark ? "rgba(110,20,16,0.48)" : "rgba(110,20,16,0.28)");
        hctx.fillStyle = trailGrad;
        hctx.fillRect(leftPipeX0, meatY + meatH * 0.14, Math.max(0, meatX - leftPipeX0), meatH * 0.18);
      }

      // Procedural rising vapor wisps above the hot seared meat slab
      hctx.save();
      for (var wisp = 0; wisp < 4; wisp++) {
        var wp = reducedMotion ? (0.28 + wisp * 0.18) : ((tSec * 0.42 + wisp * 0.25) % 1);
        var wx = meatX + (wisp - 1.5) * meatW * 0.11 + Math.sin(wp * Math.PI * 2.2 + wisp * 1.6) * 6 * dpr;
        var wy = meatY - meatH * 0.32 - wp * arenaH * 0.24;
        var wr = (4 + wp * 9) * dpr;
        var wa = Math.sin(wp * Math.PI) * (dark ? 0.26 : 0.18);
        if (wa > 0.01) {
          var wg = hctx.createRadialGradient(wx, wy, 0, wx, wy, wr);
          wg.addColorStop(0, dark ? "rgba(232,226,214," + wa.toFixed(3) + ")" : "rgba(120,115,108," + wa.toFixed(3) + ")");
          wg.addColorStop(1, "rgba(232,226,214,0)");
          hctx.fillStyle = wg;
          hctx.beginPath();
          hctx.arc(wx, wy, wr, 0, Math.PI * 2);
          hctx.fill();
        }
      }
      hctx.restore();

      // Meat sprite (or crisp procedural raw steak fallback)
      hctx.save();
      if (dark) {
        hctx.shadowColor = "rgba(0,0,0,0.68)";
        hctx.shadowBlur = 14 * dpr;
        hctx.shadowOffsetY = 5 * dpr;
      } else {
        hctx.shadowColor = "rgba(12,14,20,0.28)";
        hctx.shadowBlur = 10 * dpr;
        hctx.shadowOffsetY = 3 * dpr;
      }
      if (meatImg) {
        drawImageContain(hctx, meatImg, meatX, meatY, meatW, meatH);
      } else {
        drawProceduralMeatSlow(hctx, meatX, meatY, meatW, meatH, dark);
      }
      hctx.restore();

      // Right chamber: Carved stone victory proof badge stamping onto dark venous pool
      if (state.speedupLabel) {
        var slamProgress = motion.slamAge < 0.26 ? clamp(motion.slamAge / 0.26, 0, 1) : 1;
        var slamEase = slamProgress < 1 ? (1 - Math.pow(1 - slamProgress, 3)) : 1;
        var bounce = (motion.slamAge >= 0.26 && motion.slamAge < 0.48)
          ? Math.sin((motion.slamAge - 0.26) / 0.22 * Math.PI) * 0.06
          : 0;
        var stampScale = (1.36 - 0.36 * slamEase) + bounce;
        var dropOffset = (1 - slamEase) * -46 * dpr;

        var badgeCx = midX + rightW * 0.50;
        var badgeW = clamp(rightW * (compact ? 0.52 : 0.40), 92 * dpr, 196 * dpr);
        var badgeH = badgeW * 0.553;
        var badgeCy = arenaTop + arenaH * 0.47 + shakeY;

        // Wet dark venous blood pool underneath contact base
        var poolImg = getHorrorImage("bloodPool");
        var poolAlpha = clamp((slamEase - 0.15) * 1.18, 0.25, dark ? 0.90 : 0.78);
        var poolW = badgeW * 1.28;
        var poolH = poolW * 0.431;
        if (poolImg) {
          hctx.save();
          hctx.globalAlpha = poolAlpha;
          drawImageContain(hctx, poolImg, badgeCx, badgeCy + badgeH * 0.30, poolW, poolH);
          hctx.restore();
        } else {
          drawProceduralBloodPool(hctx, badgeCx, badgeCy + badgeH * 0.30, poolW, poolH, dark, poolAlpha);
        }

        // Carved stone block (`9.8x FASTER` engraved basalt)
        var blockImg = getHorrorImage("blockFast");
        hctx.save();
        hctx.translate(badgeCx, badgeCy + dropOffset);
        hctx.scale(stampScale, stampScale);
        hctx.shadowColor = dark ? "rgba(0,0,0,0.72)" : "rgba(12,14,20,0.34)";
        hctx.shadowBlur = 18 * dpr;
        hctx.shadowOffsetY = 8 * dpr;
        if (blockImg) {
          drawImageContain(hctx, blockImg, 0, 0, badgeW, badgeH);
        } else {
          drawProceduralStoneBlock(hctx, 0, 0, badgeW, badgeH, dark, state.speedupLabel);
        }
        hctx.restore();

        // Crisp dynamic live speedup plate anchored below the block (never occludes stone engraving!)
        var pillW = clamp((compact ? 68 : 84) * dpr, 58 * dpr, 108 * dpr);
        var pillH = (compact ? 25 : 30) * dpr;
        var pillY = Math.min(py - pillH - 6 * dpr, badgeCy + badgeH * 0.46 + dropOffset * 0.25);
        hctx.save();
        roundRectPath(hctx, badgeCx - pillW * 0.5, pillY, pillW, pillH, 4 * dpr);
        hctx.fillStyle = dark ? "#e12642" : "#c41834";
        hctx.fill();
        hctx.strokeStyle = dark ? "#070b0f" : "#ffffff";
        hctx.lineWidth = Math.max(1.2, 1.5 * dpr);
        hctx.stroke();
        hctx.fillStyle = dark ? "#07090d" : "#f6f7f9";
        hctx.font = fontStamp;
        hctx.textAlign = "center";
        hctx.textBaseline = "middle";
        hctx.fillText(state.speedupLabel, badgeCx, pillY + pillH * 0.54);
        hctx.restore();
      }

      // Machined steel center divider rail
      hctx.fillStyle = dark ? "rgba(5,7,10,0.9)" : "rgba(255,255,255,0.55)";
      hctx.fillRect(midX - Math.max(1, dpr), 0, Math.max(2, 2 * dpr), py);
      hctx.strokeStyle = dark ? "rgba(240,72,98,0.28)" : "rgba(12,14,20,0.18)";
      hctx.lineWidth = Math.max(1, dpr);
      hctx.beginPath();
      hctx.moveTo(midX, 0);
      hctx.lineTo(midX, h);
      hctx.stroke();

      // Top header gradient scrim for crisp dark & light legibility
      var topGrad = hctx.createLinearGradient(0, 0, 0, layout.topZoneH + 14 * dpr);
      topGrad.addColorStop(0, dark ? "rgba(5,8,11,0.90)" : "rgba(242,245,247,0.94)");
      topGrad.addColorStop(0.75, dark ? "rgba(5,8,11,0.55)" : "rgba(242,245,247,0.65)");
      topGrad.addColorStop(1, dark ? "rgba(5,8,11,0)" : "rgba(242,245,247,0)");
      hctx.fillStyle = topGrad;
      hctx.fillRect(0, 0, w, layout.topZoneH + 14 * dpr);

      // Top Left (LEGACY // BLOAT)
      var baseTitle = compact ? "Legacy" : state.baseLabel;
      hctx.textAlign = "left";
      hctx.textBaseline = "alphabetic";
      hctx.font = fontSm;
      hctx.fillStyle = dark ? "#d9a75f" : "#7c4e0a";
      hctx.fillText(baseTitle + (state.baseBooting ? " · " + state.bootLabel : ""), pad, pad + 11 * dpr);
      hctx.font = fontVal;
      hctx.fillStyle = dark ? "#f3f5f8" : "#0c1015";
      hctx.fillText(Math.round(state.baseMs) + " ms", pad, pad + (compact ? 36 : 41) * dpr);
      if (!compact) {
        hctx.font = fontMicro;
        hctx.fillStyle = dark ? "rgba(217,167,95,0.68)" : "rgba(124,78,10,0.72)";
        hctx.fillText("LEGACY // 1× CONDUIT", pad, pad + 55 * dpr);
      }

      // Top Right (BLOODSTREAM // Nx PERFUSION)
      hctx.textAlign = "right";
      hctx.font = fontSm;
      hctx.fillStyle = dark ? "#ff8a70" : "#b8142e";
      hctx.fillText(state.fastLabel + " · " + state.lanes + (compact ? "x" : " lanes"), w - pad, pad + 11 * dpr);
      hctx.font = fontVal;
      hctx.fillStyle = dark ? "#f04862" : "#b8142e";
      hctx.fillText(state.fastMs.toFixed(state.fastMs < 10 ? 1 : 0) + " ms", w - pad, pad + (compact ? 36 : 41) * dpr);
      if (!compact) {
        hctx.font = fontMicro;
        hctx.fillStyle = dark ? "rgba(240,72,98,0.78)" : "rgba(184,20,46,0.76)";
        hctx.fillText("PERFUSION // " + state.lanes + "× MANIFOLD", w - pad, pad + 55 * dpr);
      }

      // Bottom telemetry oscilloscope & chunk matrix panel
      var panelH = layout.panelH;
      hctx.fillStyle = dark ? "rgba(6,9,13,0.90)" : "rgba(240,243,246,0.94)";
      hctx.fillRect(0, py, w, panelH);
      hctx.strokeStyle = dark ? "rgba(240,72,98,0.22)" : "rgba(12,16,21,0.12)";
      hctx.lineWidth = Math.max(1, dpr);
      hctx.beginPath();
      hctx.moveTo(0, py);
      hctx.lineTo(w, py);
      hctx.stroke();

      var chartTop = py + 24 * dpr;
      var chartH = Math.max(18 * dpr, panelH - 54 * dpr);
      var maxRate = Math.max(state.fastRate, state.baseRate, 100);
      for (var bi = 0; bi < state.fastHistory.length; bi++) {
        if (state.fastHistory[bi] > maxRate) maxRate = state.fastHistory[bi];
      }
      for (var bj = 0; bj < state.baseHistory.length; bj++) {
        if (state.baseHistory[bj] > maxRate) maxRate = state.baseHistory[bj];
      }

      function plotSeries(arr, strokeCol, fillCol) {
        if (arr.length < 2) return;
        hctx.beginPath();
        for (var i = 0; i < arr.length; i++) {
          var x = (i / Math.max(arr.length - 1, 1)) * (w - pad * 2) + pad;
          var y = chartTop + chartH - clamp(arr[i] / maxRate, 0, 1) * chartH;
          if (i === 0) hctx.moveTo(x, y); else hctx.lineTo(x, y);
        }
        hctx.strokeStyle = strokeCol;
        hctx.lineWidth = Math.max(1.5, 1.8 * dpr);
        hctx.stroke();
        hctx.lineTo(w - pad, chartTop + chartH);
        hctx.lineTo(pad, chartTop + chartH);
        hctx.closePath();
        hctx.fillStyle = fillCol;
        hctx.fill();
      }

      plotSeries(
        state.baseHistory,
        dark ? "rgba(224,168,86,0.85)" : "rgba(124,78,10,0.78)",
        dark ? "rgba(224,168,86,0.13)" : "rgba(124,78,10,0.09)"
      );
      plotSeries(
        state.fastHistory,
        dark ? "#f04862" : "#b8142e",
        dark ? "rgba(92,8,18,0.44)" : "rgba(184,20,46,0.15)"
      );

      hctx.textBaseline = "alphabetic";
      hctx.font = fontSm;
      hctx.textAlign = "left";
      hctx.fillStyle = dark ? "#e0a856" : "#7c4e0a";
      hctx.fillText(state.baseRate.toFixed(1) + " MiB/s", pad, py + 15 * dpr);
      hctx.textAlign = "right";
      hctx.fillStyle = dark ? "#ff8a70" : "#b8142e";
      hctx.fillText(state.fastRate.toFixed(1) + " MiB/s", w - pad, py + 15 * dpr);

      var chunks = state.chunks;
      var n = chunks.length > 0 ? chunks.length : 16;
      var gap = 4 * dpr;
      var barW = w - pad * 2;
      var cellW = Math.max(4 * dpr, (barW - gap * (n - 1)) / n);
      var cy = h - 22 * dpr;
      var ch = 12 * dpr;
      for (var c = 0; c < n; c++) {
        var frac = chunks.length > 0 ? clamp(chunks[c], 0, 1) : 0;
        var cx = pad + c * (cellW + gap);
        hctx.fillStyle = dark ? "rgba(255,255,255,0.07)" : "rgba(12,16,21,0.09)";
        hctx.fillRect(cx, cy, cellW, ch);
        if (frac > 0) {
          if (frac >= 1) {
            hctx.fillStyle = dark ? "#6cc08b" : "#1d6f42";
          } else {
            var cg = hctx.createLinearGradient(cx, cy, cx + cellW * frac, cy);
            cg.addColorStop(0, "#5c0812");
            cg.addColorStop(1, dark ? "#f04862" : "#b8142e");
            hctx.fillStyle = cg;
          }
          hctx.fillRect(cx, cy, cellW * frac, ch);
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
        return Boolean(tickCallback) || hasActiveFlash(now);
      },
      onRender: function (now, dt, backend) {
        if (tickCallback && !reducedMotion) {
          tickCallback(now, dt);
        }

        var hsz = resizeCanvas(hudCanvas, 2);
        var layout = computeLayout(hsz.w, hsz.h, hsz.dpr);
        var darkBool = getThemeIsDark();
        var dark = darkBool ? 1.0 : 0.0;
        var tSec = (now - startTime) * 0.001;
        var motion = computeVictoryMotion(now);

        if (backend === "WebGL2" && gl && prog && vao && !gl.isContextLost()) {
          var sz = resizeCanvas(glCanvas, 2);
          var glLayout = computeLayout(sz.w, sz.h, sz.dpr);
          var halfW = Math.floor(sz.w * 0.5);
          gl.enable(gl.SCISSOR_TEST);
          gl.useProgram(prog);
          gl.bindVertexArray(vao);

          // Left: grimy tiled chamber + legacy sluggish rust conduit
          gl.viewport(0, 0, halfW, sz.h);
          gl.scissor(0, 0, halfW, sz.h);
          gl.uniform2f(uni.res, halfW, sz.h);
          gl.uniform1f(uni.time, reducedMotion ? 1.2 : tSec);
          gl.uniform1f(uni.progress, clamp(state.baseProgress, 0, 1));
          gl.uniform1f(uni.lanes, 1.0);
          gl.uniform1f(uni.isFast, 0.0);
          gl.uniform1f(uni.bootStall, state.baseBooting ? 1.0 : 0.0);
          gl.uniform1f(uni.doneFlash, 0.0);
          gl.uniform1f(uni.dark, dark);
          gl.uniform1f(uni.arenaBottom, glLayout.uArenaBottom);
          gl.uniform1f(uni.arenaTop, glLayout.uArenaTop);
          gl.uniform1f(uni.reduced, reducedMotion ? 1.0 : 0.0);
          gl.uniform1f(uni.shake, motion.shake * 0.35);
          gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

          // Right: pressurized N-lane arterial glass manifold
          var rightW = sz.w - halfW;
          gl.viewport(halfW, 0, rightW, sz.h);
          gl.scissor(halfW, 0, rightW, sz.h);
          gl.uniform2f(uni.res, rightW, sz.h);
          gl.uniform1f(uni.time, reducedMotion ? 1.2 : tSec);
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

    // 1. Surgical tiled backdrop
    drawSurgicalTileGrid(ctx, 0, 0, W, H, 1.5, dark, true);

    // Subtle damp outer vignette frame
    var outerVig = ctx.createRadialGradient(W * 0.5, H * 0.45, W * 0.15, W * 0.5, H * 0.5, W * 0.72);
    if (dark) {
      outerVig.addColorStop(0, "rgba(0,0,0,0)");
      outerVig.addColorStop(1, "rgba(2,4,6,0.68)");
    } else {
      outerVig.addColorStop(0, "rgba(255,255,255,0.08)");
      outerVig.addColorStop(1, "rgba(38,52,62,0.16)");
    }
    ctx.fillStyle = outerVig;
    ctx.fillRect(0, 0, W, H);

    // Subtle inner framed forensic slab
    roundRectPath(ctx, 28, 28, W - 56, H - 56, 12);
    ctx.fillStyle = dark ? "rgba(8,12,16,0.66)" : "rgba(248,250,251,0.72)";
    ctx.fill();
    ctx.strokeStyle = dark ? "rgba(240,72,98,0.24)" : "rgba(18,28,36,0.16)";
    ctx.lineWidth = 2;
    ctx.stroke();

    // 2. Official top crimson accent bar
    var accentGrad = ctx.createLinearGradient(28, 28, W - 28, 28);
    accentGrad.addColorStop(0, "#5c0812");
    accentGrad.addColorStop(0.35, "#e12642");
    accentGrad.addColorStop(0.75, "#f04862");
    accentGrad.addColorStop(1, "#ff8a70");
    ctx.fillStyle = accentGrad;
    ctx.fillRect(28, 28, W - 56, 7);

    // 3. Restrained venous splatter (clipped cleanly to card frame)
    ctx.save();
    roundRectPath(ctx, 28, 28, W - 56, H - 56, 12);
    ctx.clip();
    var splatImg = getHorrorImage("splatter");
    if (splatImg) {
      ctx.globalAlpha = dark ? 0.15 : 0.065;
      drawImageContain(ctx, splatImg, W - 210, 128, 560, 360);
    } else {
      drawProceduralVenousSplatter(ctx, W - 215, 130, 380, dark, dark ? 0.22 : 0.10);
    }
    ctx.restore();

    // 4. Header typography
    var ink = dark ? "#f3f5f8" : "#0c1015";
    var muted = dark ? "#98a4b0" : "#4b5563";
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    ctx.fillStyle = muted;
    ctx.font = "600 15px 'IBM Plex Mono', monospace";
    var eyebrowText = copy.eyebrow;
    ctx.fillText(eyebrowText, 68, 84);
    if (tagText) {
      var eyeW = ctx.measureText(eyebrowText).width;
      var tagFont = "700 12px 'IBM Plex Mono', monospace";
      ctx.font = tagFont;
      var tagPadX = 9;
      var tagW = ctx.measureText(tagText).width + tagPadX * 2;
      var tagX = Math.min(820 - tagW, 68 + eyeW + 14);
      if (tagX > 68 + eyeW + 6) {
        roundRectPath(ctx, tagX, 68, tagW, 22, 4);
        ctx.fillStyle = dark ? "rgba(240,72,98,0.16)" : "rgba(184,20,46,0.10)";
        ctx.fill();
        ctx.strokeStyle = dark ? "rgba(240,72,98,0.48)" : "rgba(184,20,46,0.38)";
        ctx.lineWidth = 1.25;
        ctx.stroke();
        ctx.fillStyle = dark ? "#ff8a70" : "#b8142e";
        ctx.textBaseline = "middle";
        ctx.fillText(tagText, tagX + tagPadX, 79.5);
        ctx.textBaseline = "alphabetic";
      }
    }

    ctx.fillStyle = ink;
    ctx.font = "700 54px 'Outfit', 'Anton', Impact, sans-serif";
    ctx.fillText("BLOODSTREAM", 68, 146);

    ctx.fillStyle = dark ? "#f04862" : "#b8142e";
    ctx.font = "600 20px 'IBM Plex Mono', monospace";
    ctx.fillText("DOWNLOAD ENGINE · " + workloadLabel + " · " + lanes + " " + copy.lanes, 68, 182);

    // 5. Right-side blood pool + carved stone weight proof stamp
    var poolImg = getHorrorImage("bloodPool");
    if (poolImg) {
      ctx.save();
      ctx.globalAlpha = dark ? 0.88 : 0.72;
      drawImageContain(ctx, poolImg, 976, 198, 326, 140);
      ctx.restore();
    } else {
      drawProceduralBloodPool(ctx, 976, 198, 316, 134, dark, dark ? 0.86 : 0.72);
    }

    var blockImg = getHorrorImage("blockFast");
    ctx.save();
    ctx.translate(976, 138);
    ctx.rotate(-0.025);
    ctx.shadowColor = dark ? "rgba(0,0,0,0.72)" : "rgba(12,16,21,0.32)";
    ctx.shadowBlur = 22;
    ctx.shadowOffsetY = 10;
    if (blockImg) {
      drawImageContain(ctx, blockImg, 0, 0, 248, 136);
    } else {
      drawProceduralStoneBlock(ctx, 0, 0, 244, 132, dark, ratioText);
    }
    ctx.restore();

    // Crisp live speedup ratio stamp pill anchored cleanly under stone (provenance tag lives in header)
    var pillLabel = ratioText + (langKey === "en" ? "" : "  " + copy.faster);
    var pillW = langKey === "en" ? 168 : 228;
    roundRectPath(ctx, 976 - pillW * 0.5, 202, pillW, 46, 7);
    ctx.fillStyle = dark ? "#e12642" : "#b8142e";
    ctx.fill();
    ctx.strokeStyle = dark ? "#070b0f" : "#ffffff";
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.fillStyle = dark ? "#070b0f" : "#f7f8fa";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = "400 28px 'Anton', Impact, sans-serif";
    ctx.fillText(pillLabel, 976, 227);
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";

    // 6. Horizontal Bloodstream vs Legacy bar race
    var barX = 68;
    var barW = W - 136;
    var maxRate = Math.max(fastRate, baseRate, 1);

    // Bloodstream pressurized oxblood bar
    var fastY = 328;
    ctx.fillStyle = ink;
    ctx.font = "600 22px 'IBM Plex Mono', monospace";
    ctx.fillText(copy.fastLabel + " (" + lanes + "×)", barX, fastY - 14);
    ctx.textAlign = "right";
    ctx.fillStyle = dark ? "#ff8a70" : "#b8142e";
    ctx.fillText(fastRate.toFixed(1) + " MiB/s  ·  " + fastMs.toFixed(fastMs < 10 ? 1 : 0) + " ms", barX + barW, fastY - 14);
    ctx.textAlign = "left";

    roundRectPath(ctx, barX, fastY, barW, 42, 8);
    ctx.fillStyle = dark ? "#10181f" : "#dce3e8";
    ctx.fill();
    ctx.strokeStyle = dark ? "rgba(255,255,255,0.08)" : "rgba(12,16,21,0.12)";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    var fastBarW = Math.max(48, barW * clamp(fastRate / maxRate, 0, 1));
    roundRectPath(ctx, barX, fastY, fastBarW, 42, 8);
    var fastGrad = ctx.createLinearGradient(barX, fastY, barX + fastBarW, fastY);
    fastGrad.addColorStop(0, "#1a0205");
    fastGrad.addColorStop(0.22, "#5c0812");
    fastGrad.addColorStop(0.72, "#e12642");
    fastGrad.addColorStop(1, "#ff8a70");
    ctx.fillStyle = fastGrad;
    ctx.fill();
    // Borosilicate glass top specular sheen
    ctx.fillStyle = "rgba(255,240,224,0.28)";
    ctx.fillRect(barX + 8, fastY + 6, Math.max(0, fastBarW - 16), 7);

    // Legacy sluggish amber/rust bar + raw branded meat specimen icon
    var baseY = 418;
    ctx.fillStyle = dark ? "#d9a75f" : "#7c4e0a";
    ctx.font = "600 20px 'IBM Plex Mono', monospace";
    ctx.fillText(copy.legacyLabel, barX, baseY - 14);
    ctx.textAlign = "right";
    ctx.fillText(baseRate.toFixed(1) + " MiB/s  ·  " + Math.round(baseMs) + " ms", barX + barW, baseY - 14);
    ctx.textAlign = "left";

    roundRectPath(ctx, barX, baseY, barW, 30, 7);
    ctx.fillStyle = dark ? "#10181f" : "#dce3e8";
    ctx.fill();

    var baseBarW = Math.max(32, barW * clamp(baseRate / maxRate, 0, 1));
    roundRectPath(ctx, barX, baseY, baseBarW, 30, 7);
    var baseGrad = ctx.createLinearGradient(barX, baseY, barX + baseBarW, baseY);
    baseGrad.addColorStop(0, "#3b2109");
    baseGrad.addColorStop(1, dark ? "#c98532" : "#915b12");
    ctx.fillStyle = baseGrad;
    ctx.fill();

    // Miniature meat specimen mounted beside/at the head of the sluggish Legacy bar
    var meatImg = getHorrorImage("meatSlow");
    var meatCx = Math.min(barX + barW - 44, barX + baseBarW + 46);
    var meatCy = baseY + 14;
    if (meatImg) {
      drawImageContain(ctx, meatImg, meatCx, meatCy, 84, 52);
    } else {
      drawProceduralMeatSlow(ctx, meatCx, meatCy, 76, 46, dark);
    }

    // 7. Compact metric strip
    var stripY = 478;
    ctx.fillStyle = dark ? "rgba(255,255,255,0.08)" : "rgba(12,16,21,0.12)";
    ctx.fillRect(barX, stripY, barW, 1.5);

    var statsCols = [
      { k: copy.metricSpeedup, v: ratioText, accent: true },
      { k: copy.metricFast, v: fastMs.toFixed(fastMs < 10 ? 1 : 0) + " ms", accent: false },
      { k: copy.metricLegacy, v: Math.round(baseMs) + " ms", accent: false }
    ];
    for (var sc = 0; sc < statsCols.length; sc++) {
      var sx = barX + sc * 260;
      ctx.fillStyle = muted;
      ctx.font = "600 13px 'IBM Plex Mono', monospace";
      ctx.fillText(statsCols[sc].k, sx, stripY + 30);
      ctx.fillStyle = statsCols[sc].accent ? (dark ? "#f04862" : "#b8142e") : ink;
      ctx.font = "400 28px 'Anton', Impact, sans-serif";
      ctx.fillText(statsCols[sc].v, sx, stripY + 60);
    }

    // 8. Footer stamp: bdle.stream
    ctx.fillStyle = dark ? "#f3f5f8" : "#0c1015";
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
