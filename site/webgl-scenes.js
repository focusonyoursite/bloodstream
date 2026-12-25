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
   * 1. HERO STREAM SCENE: Domain-warped FBM nebula + 8 helical 3D lanes +
   *    4,096 GPU data-packets converging on a luminous assembly ring.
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
      vec3 bg = vec3(0.027, 0.031, 0.043);
      vec3 crimson = vec3(0.882, 0.149, 0.259);
      vec3 ember = vec3(1.000, 0.420, 0.290);
      vec3 steel = vec3(0.10, 0.12, 0.17);
      float veins = smoothstep(0.32, 0.78, f);
      vec3 col = mix(bg, steel, veins * 0.55);
      col += crimson * pow(clamp(f * 1.15, 0.0, 1.0), 3.0) * (0.48 + core * 0.45);
      col += ember * pow(clamp(r.x * q.y, 0.0, 1.0), 2.2) * (0.28 + ring * 0.35);
      col += crimson * ring * 0.24;
      col += vec3(0.95, 0.78, 0.55) * contour * 0.065;
      col += mix(crimson, vec3(1.0, 0.85, 0.7), 0.45) * shock * 0.65;
      float vig = smoothstep(1.45, 0.22, dist);
      col = mix(bg * 0.92, col, 0.35 + 0.65 * vig);
      fragColor = vec4(col, 1.0);
    } else {
      vec3 bg = vec3(0.957, 0.961, 0.969);
      vec3 carmine = vec3(0.784, 0.098, 0.208);
      vec3 slate = vec3(0.24, 0.28, 0.36);
      vec3 ember = vec3(0.851, 0.306, 0.165);
      vec3 col = bg;
      col = mix(col, vec3(0.90, 0.915, 0.945), smoothstep(0.35, 0.80, f) * 0.65);
      col = mix(col, carmine, pow(clamp(f * 1.05, 0.0, 1.0), 4.2) * (0.14 + core * 0.12));
      col = mix(col, ember, ring * 0.085);
      col = mix(col, slate, contour * 0.095);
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
      vec3 c1 = vec3(0.882, 0.149, 0.259);
      vec3 c2 = vec3(1.000, 0.420, 0.290);
      vec3 c3 = vec3(0.953, 0.788, 0.545);
      vec3 col = v_heat < 0.6 ? mix(c1, c2, v_heat / 0.6) : mix(c2, c3, (v_heat - 0.6) / 0.4);
      fragColor = vec4(col * (0.9 + 0.5 * glow), glow * v_alpha * 0.82);
    } else {
      vec3 c1 = vec3(0.784, 0.098, 0.208);
      vec3 c2 = vec3(0.18, 0.21, 0.28);
      vec3 col = mix(c1, c2, smoothstep(0.25, 0.9, v_heat) * 0.45);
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

      ctx2d.fillStyle = dark ? "#07080b" : "#f4f5f7";
      ctx2d.fillRect(0, 0, w, h);

      var cx = w * 0.5, cy = h * 0.52;
      var grad = ctx2d.createRadialGradient(cx, cy, 0, cx, cy, Math.max(w, h) * 0.52);
      if (dark) {
        grad.addColorStop(0, "rgba(225,38,66,0.28)");
        grad.addColorStop(0.45, "rgba(255,107,74,0.08)");
        grad.addColorStop(1, "rgba(7,8,11,0)");
      } else {
        grad.addColorStop(0, "rgba(200,25,53,0.14)");
        grad.addColorStop(1, "rgba(244,245,247,0)");
      }
      ctx2d.fillStyle = grad;
      ctx2d.fillRect(0, 0, w, h);

      for (var l = 0; l < 8; l++) {
        var a0 = (l / 8) * Math.PI * 2 + t * 0.15;
        ctx2d.beginPath();
        ctx2d.moveTo(cx + Math.cos(a0) * w * 0.55, cy + Math.sin(a0) * h * 0.55);
        ctx2d.quadraticCurveTo(cx + Math.cos(a0 + 0.8) * w * 0.18, cy + Math.sin(a0 + 0.8) * h * 0.18, cx, cy);
        ctx2d.strokeStyle = dark ? "rgba(225,38,66,0.22)" : "rgba(200,25,53,0.14)";
        ctx2d.lineWidth = Math.max(1, sz.dpr);
        ctx2d.stroke();
      }

      if (pulse > 0.001 && pulse < 0.99) {
        ctx2d.beginPath();
        ctx2d.arc(cx, cy, pulse * Math.max(w, h) * 0.55, 0, Math.PI * 2);
        ctx2d.strokeStyle = dark
          ? "rgba(255,107,74," + ((1 - pulse) * 0.45).toFixed(3) + ")"
          : "rgba(200,25,53," + ((1 - pulse) * 0.25).toFixed(3) + ")";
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
          ? "rgba(255,107,74," + (Math.sin(s * Math.PI) * 0.8) + ")"
          : "rgba(200,25,53," + (Math.sin(s * Math.PI) * 0.45) + ")";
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
   * 2. SPLITSCREEN LAB SCENE: Dual scissor-split 3D WebGL2 tunnel viewports
   *    (Baseline single choked lane vs Bloodstream N parallel racing lanes)
   *    paired with a razor-sharp Canvas2D telemetry oscilloscope & chunk matrix.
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

  void main() {
    vec2 uv = (v_uv - 0.5) * vec2(u_res.x / max(u_res.y, 1.0), 1.0);
    float r = length(uv);
    float a = atan(uv.y, uv.x);

    float depth = 1.0 / max(r, 0.045);
    float speed = u_isFast > 0.5 ? (u_progress > 0.0 && u_progress < 1.0 ? 5.2 : 1.1) : (u_bootStall > 0.5 ? 0.05 : 1.4);
    float z = depth * 0.35 - u_time * speed;

    float laneCount = max(u_lanes, 1.0);
    float radial = (a + 3.14159265) / 6.2831853 * laneCount;
    float laneEdge = abs(fract(radial) - 0.5);
    float laneBeam = smoothstep(0.08, 0.0, abs(fract(radial + 0.5) - 0.5)) * smoothstep(0.08, 0.25, r);

    float packetPhase = fract(z * (u_isFast > 0.5 ? 1.8 : 0.7) + floor(radial) * 0.37);
    float packet = smoothstep(0.0, 0.07, packetPhase) * smoothstep(u_isFast > 0.5 ? 0.36 : 0.14, 0.07, packetPhase);
    float rings = smoothstep(0.04, 0.0, abs(fract(z * 1.4) - 0.5)) * 0.35;

    float targetR = 0.21;
    float arcAng = clamp((a + 3.14159265) / 6.2831853, 0.0, 1.0);
    float ringBand = exp(-pow(abs(r - targetR), 2.0) * 1800.0);
    float ringFill = step(arcAng, u_progress);

    vec3 bg = u_dark > 0.5 ? vec3(0.032, 0.036, 0.048) : vec3(0.935, 0.942, 0.956);
    vec3 col = bg;

    if (u_isFast > 0.5) {
      vec3 crimson = u_dark > 0.5 ? vec3(0.882, 0.149, 0.259) : vec3(0.784, 0.098, 0.208);
      vec3 ember = u_dark > 0.5 ? vec3(1.000, 0.420, 0.290) : vec3(0.851, 0.306, 0.165);
      vec3 gold = u_dark > 0.5 ? vec3(0.949, 0.788, 0.545) : vec3(0.478, 0.341, 0.063);
      float intensity = u_dark > 0.5 ? 1.0 : 0.55;
      col += crimson * (laneBeam * 0.38 + rings * 0.25) * intensity;
      col += mix(crimson, ember, 0.65) * packet * smoothstep(0.05, 0.22, laneEdge) * 0.92 * intensity;
      col += crimson * exp(-r * r * 14.0) * (0.28 + u_progress * 0.28) * intensity;
      col += mix(crimson, gold, 0.45) * ringBand * (0.22 + ringFill * 1.1) * intensity;
      col += mix(ember, vec3(1.0), 0.55) * exp(-pow(abs(r - u_doneFlash * 1.1), 2.0) * 90.0) * (1.0 - u_doneFlash) * step(0.01, u_doneFlash) * 0.85 * intensity;
    } else {
      vec3 slate = u_dark > 0.5 ? vec3(0.32, 0.36, 0.45) : vec3(0.28, 0.31, 0.38);
      vec3 amber = u_dark > 0.5 ? vec3(0.878, 0.659, 0.337) : vec3(0.561, 0.357, 0.047);
      float intensity = u_dark > 0.5 ? 1.0 : 0.48;
      float singlePipe = smoothstep(0.14, 0.02, abs(uv.y)) * smoothstep(0.05, 0.2, abs(uv.x));
      float stallPulse = 0.5 + 0.5 * sin(u_time * 12.0);
      col += slate * (rings * 0.22 + singlePipe * 0.14) * intensity;
      col += mix(slate, amber, u_bootStall > 0.5 ? 0.95 : 0.45) * packet * singlePipe * (u_bootStall > 0.5 ? 0.25 : 0.65) * intensity;
      col += amber * ringBand * (0.18 + ringFill * 0.85 + u_bootStall * stallPulse * 0.55) * intensity;
    }

    float vig = smoothstep(1.15, 0.18, r);
    col = mix(bg * (u_dark > 0.5 ? 0.9 : 1.0), col, 0.35 + 0.65 * vig);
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
        dark: gl.getUniformLocation(prog, "u_dark")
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
      return age >= 0 && age < 0.9;
    }

    function drawFallbackBackdrop(sz, dark, tSec, flash) {
      if (!hctx) return;
      var w = sz.w, h = sz.h, dpr = sz.dpr;
      var midX = Math.floor(w * 0.5);
      var panelH = Math.round(92 * dpr);
      var arenaH = Math.max(1, h - panelH);
      var cy = arenaH * 0.52;

      hctx.fillStyle = dark ? "#08090c" : "#eef0f4";
      hctx.fillRect(0, 0, w, h);

      // Left half: single choked baseline pipe + progress ring
      var lcx = midX * 0.5;
      var lrad = Math.min(midX, arenaH) * 0.3;
      var lGrad = hctx.createRadialGradient(lcx, cy, 0, lcx, cy, lrad * 1.8);
      lGrad.addColorStop(0, dark ? "rgba(224,168,86,0.18)" : "rgba(143,91,12,0.12)");
      lGrad.addColorStop(1, "rgba(0,0,0,0)");
      hctx.fillStyle = lGrad;
      hctx.fillRect(0, 0, midX, arenaH);

      hctx.strokeStyle = dark ? "rgba(158,165,179,0.22)" : "rgba(77,84,99,0.2)";
      hctx.lineWidth = Math.max(2, 3 * dpr);
      hctx.beginPath();
      hctx.moveTo(16 * dpr, cy);
      hctx.lineTo(midX - 16 * dpr, cy);
      hctx.stroke();

      hctx.beginPath();
      hctx.arc(lcx, cy, lrad * 0.62, 0, Math.PI * 2);
      hctx.strokeStyle = dark ? "rgba(224,168,86,0.24)" : "rgba(143,91,12,0.22)";
      hctx.lineWidth = Math.max(2, 2.5 * dpr);
      hctx.stroke();

      if (state.baseProgress > 0) {
        hctx.beginPath();
        hctx.arc(lcx, cy, lrad * 0.62, -Math.PI * 0.5, -Math.PI * 0.5 + clamp(state.baseProgress, 0, 1) * Math.PI * 2);
        hctx.strokeStyle = dark ? "#e0a856" : "#8f5b0c";
        hctx.lineWidth = Math.max(2.5, 3.2 * dpr);
        hctx.stroke();
      }

      // Right half: N parallel Bloodstream lanes + progress ring
      var rcx = midX + (w - midX) * 0.5;
      var rrad = Math.min(w - midX, arenaH) * 0.32;
      var rGrad = hctx.createRadialGradient(rcx, cy, 0, rcx, cy, rrad * 1.9);
      rGrad.addColorStop(0, dark ? "rgba(240,72,98,0.26)" : "rgba(196,24,52,0.14)");
      rGrad.addColorStop(1, "rgba(0,0,0,0)");
      hctx.fillStyle = rGrad;
      hctx.fillRect(midX, 0, w - midX, arenaH);

      var laneN = Math.max(1, state.lanes);
      for (var l = 0; l < laneN; l++) {
        var ang = (l / laneN) * Math.PI * 2 + (reducedMotion ? 0.3 : tSec * 0.35);
        hctx.beginPath();
        hctx.moveTo(rcx + Math.cos(ang) * rrad * 0.32, cy + Math.sin(ang) * rrad * 0.32);
        hctx.lineTo(rcx + Math.cos(ang) * rrad * 1.55, cy + Math.sin(ang) * rrad * 1.55);
        hctx.strokeStyle = dark ? "rgba(240,72,98,0.28)" : "rgba(196,24,52,0.18)";
        hctx.lineWidth = Math.max(1, 1.4 * dpr);
        hctx.stroke();
      }

      hctx.beginPath();
      hctx.arc(rcx, cy, rrad * 0.62, 0, Math.PI * 2);
      hctx.strokeStyle = dark ? "rgba(240,72,98,0.26)" : "rgba(196,24,52,0.2)";
      hctx.lineWidth = Math.max(2, 2.5 * dpr);
      hctx.stroke();

      if (state.fastProgress > 0) {
        hctx.beginPath();
        hctx.arc(rcx, cy, rrad * 0.62, -Math.PI * 0.5, -Math.PI * 0.5 + clamp(state.fastProgress, 0, 1) * Math.PI * 2);
        hctx.strokeStyle = dark ? "#f04862" : "#c41834";
        hctx.lineWidth = Math.max(2.5, 3.2 * dpr);
        hctx.stroke();
      }

      if (flash > 0.01 && flash < 0.99) {
        hctx.beginPath();
        hctx.arc(rcx, cy, rrad * (0.62 + flash * 1.1), 0, Math.PI * 2);
        hctx.strokeStyle = dark
          ? "rgba(255,107,74," + ((1 - flash) * 0.6).toFixed(3) + ")"
          : "rgba(196,24,52," + ((1 - flash) * 0.38).toFixed(3) + ")";
        hctx.lineWidth = Math.max(2, 2.4 * dpr);
        hctx.stroke();
      }
    }

    function drawHud(sz, dark, clearFirst) {
      if (!hctx) return;
      var w = sz.w, h = sz.h, dpr = sz.dpr;
      if (clearFirst) {
        hctx.clearRect(0, 0, w, h);
      }

      var midX = Math.floor(w * 0.5);
      hctx.strokeStyle = dark ? "rgba(243,245,248,0.18)" : "rgba(12,14,20,0.16)";
      hctx.lineWidth = Math.max(1, dpr);
      hctx.beginPath();
      hctx.moveTo(midX, 0);
      hctx.lineTo(midX, h);
      hctx.stroke();

      var pad = 16 * dpr;
      var compact = (w / dpr) < 480;
      var fontSm = Math.round((compact ? 11 : 12) * dpr) + "px 'IBM Plex Mono', monospace";
      var fontVal = "400 " + Math.round((compact ? 24 : 28) * dpr) + "px 'Anton', Impact, sans-serif";
      var fontStamp = "400 " + Math.round((compact ? 26 : 32) * dpr) + "px 'Anton', Impact, sans-serif";

      var topGrad = hctx.createLinearGradient(0, 0, 0, 88 * dpr);
      topGrad.addColorStop(0, dark ? "rgba(7,8,11,0.82)" : "rgba(244,245,247,0.9)");
      topGrad.addColorStop(1, dark ? "rgba(7,8,11,0)" : "rgba(244,245,247,0)");
      hctx.fillStyle = topGrad;
      hctx.fillRect(0, 0, w, 88 * dpr);

      // Top Left (Baseline)
      var baseTitle = compact ? "Baseline" : state.baseLabel;
      hctx.textAlign = "left";
      hctx.textBaseline = "alphabetic";
      hctx.font = fontSm;
      hctx.fillStyle = dark ? "#9ea5b3" : "#4d5463";
      hctx.fillText(baseTitle + (state.baseBooting ? " · " + state.bootLabel : ""), pad, pad + 12 * dpr);
      hctx.font = fontVal;
      hctx.fillStyle = dark ? "#f3f5f8" : "#0c0e14";
      hctx.fillText(Math.round(state.baseMs) + " ms", pad, pad + 42 * dpr);

      // Top Right (Bloodstream)
      hctx.textAlign = "right";
      hctx.font = fontSm;
      hctx.fillStyle = dark ? "#ff8a70" : "#c41834";
      hctx.fillText(state.fastLabel + " · " + state.lanes + " lanes", w - pad, pad + 12 * dpr);
      hctx.font = fontVal;
      hctx.fillStyle = dark ? "#f04862" : "#c41834";
      hctx.fillText(state.fastMs.toFixed(state.fastMs < 10 ? 1 : 0) + " ms", w - pad, pad + 42 * dpr);

      var panelH = Math.round(92 * dpr);
      var py = h - panelH;

      if (state.speedupLabel) {
        hctx.save();
        var stampW = (compact ? 88 : 108) * dpr;
        var stampH = (compact ? 38 : 44) * dpr;
        var sx = midX - stampW * 0.5;
        var sy = py - stampH - 12 * dpr;
        hctx.fillStyle = dark ? "#f04862" : "#c41834";
        hctx.fillRect(sx, sy, stampW, stampH);
        hctx.fillStyle = dark ? "#07080b" : "#f4f5f7";
        hctx.font = fontStamp;
        hctx.textAlign = "center";
        hctx.textBaseline = "middle";
        hctx.fillText(state.speedupLabel, midX, sy + stampH * 0.52);
        hctx.restore();
      }
      hctx.fillStyle = dark ? "rgba(7,8,11,0.82)" : "rgba(244,245,247,0.9)";
      hctx.fillRect(0, py, w, panelH);
      hctx.strokeStyle = dark ? "rgba(255,255,255,0.08)" : "rgba(12,14,20,0.08)";
      hctx.beginPath();
      hctx.moveTo(0, py);
      hctx.lineTo(w, py);
      hctx.stroke();

      var chartTop = py + 12 * dpr;
      var chartH = 42 * dpr;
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
        dark ? "rgba(224,168,86,0.82)" : "rgba(143,91,12,0.75)",
        dark ? "rgba(224,168,86,0.12)" : "rgba(143,91,12,0.08)"
      );
      plotSeries(
        state.fastHistory,
        dark ? "#e12642" : "#c81935",
        dark ? "rgba(225,38,66,0.22)" : "rgba(200,25,53,0.12)"
      );

      hctx.textBaseline = "alphabetic";
      hctx.font = fontSm;
      hctx.textAlign = "left";
      hctx.fillStyle = dark ? "#e0a856" : "#8f5b0c";
      hctx.fillText(state.baseRate.toFixed(1) + " MiB/s", pad, py + 14 * dpr);
      hctx.textAlign = "right";
      hctx.fillStyle = dark ? "#ff6b4a" : "#c81935";
      hctx.fillText(state.fastRate.toFixed(1) + " MiB/s", w - pad, py + 14 * dpr);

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
        hctx.fillStyle = dark ? "rgba(255,255,255,0.08)" : "rgba(12,14,20,0.08)";
        hctx.fillRect(cx, cy, cellW, ch);
        if (frac > 0) {
          hctx.fillStyle = frac >= 1
            ? (dark ? "#6cc08b" : "#1d6f42")
            : (dark ? "#e12642" : "#c81935");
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
        var darkBool = getThemeIsDark();
        var dark = darkBool ? 1.0 : 0.0;
        var tSec = (now - startTime) * 0.001;
        var flash = 0;
        if (state.fastDoneAt > 0) {
          var age = (now - state.fastDoneAt) * 0.001;
          if (age >= 0 && age < 0.9) flash = age / 0.9;
        }

        if (backend === "WebGL2" && gl && prog && vao && !gl.isContextLost()) {
          var sz = resizeCanvas(glCanvas, 2);
          var halfW = Math.floor(sz.w * 0.5);
          gl.enable(gl.SCISSOR_TEST);
          gl.useProgram(prog);
          gl.bindVertexArray(vao);

          // Left: baseline single lane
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
          gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

          // Right: Bloodstream N parallel lanes
          var rightW = sz.w - halfW;
          gl.viewport(halfW, 0, rightW, sz.h);
          gl.scissor(halfW, 0, rightW, sz.h);
          gl.uniform2f(uni.res, rightW, sz.h);
          gl.uniform1f(uni.time, reducedMotion ? 1.2 : tSec);
          gl.uniform1f(uni.progress, clamp(state.fastProgress, 0, 1));
          gl.uniform1f(uni.lanes, state.lanes);
          gl.uniform1f(uni.isFast, 1.0);
          gl.uniform1f(uni.bootStall, 0.0);
          gl.uniform1f(uni.doneFlash, flash);
          gl.uniform1f(uni.dark, dark);
          gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

          gl.disable(gl.SCISSOR_TEST);
          gl.bindVertexArray(null);
          drawHud(hsz, darkBool, true);
        } else if (hctx) {
          drawFallbackBackdrop(hsz, darkBool, tSec, flash);
          drawHud(hsz, darkBool, false);
        }
      }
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

      ctx.fillStyle = dark ? "#0b0d12" : "#f0f2f6";
      ctx.fillRect(0, 0, w, h);

      ctx.fillStyle = dark ? "rgba(243,245,248,0.06)" : "rgba(12,14,20,0.06)";
      var step = 28 * dpr;
      for (var gx = step * 0.5; gx < w; gx += step) {
        for (var gy = step * 0.5; gy < h; gy += step) {
          ctx.fillRect(gx, gy, dpr, dpr);
        }
      }

      var padX = Math.max(46 * dpr, w * 0.08);
      var spanW = w - padX * 2;
      var cy = h * 0.46;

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
          var off = laneN > 1 ? ((l / (laneN - 1)) - 0.5) * (28 * dpr) : 0;
          var activeSeg = a.active || b.active;
          ctx.beginPath();
          ctx.moveTo(a.x, a.y + off * 0.25);
          ctx.bezierCurveTo(
            a.x + (b.x - a.x) * 0.35, a.y + off * 1.45,
            a.x + (b.x - a.x) * 0.65, b.y + off * 1.45,
            b.x, b.y + off * 0.25
          );
          ctx.strokeStyle = activeSeg
            ? (dark ? cfg.color + "55" : cfg.color + "66")
            : (dark ? "rgba(255,255,255,0.08)" : "rgba(12,14,20,0.08)");
          ctx.lineWidth = (activeSeg ? 1.5 : 1) * dpr;
          ctx.stroke();

          if (activeSeg) {
            var u = (t * (0.55 + (l % 3) * 0.16) + l * 0.17 + seg * 0.22) % 1;
            var omt = 1 - u;
            var c1x = a.x + (b.x - a.x) * 0.35, c1y = a.y + off * 1.45;
            var c2x = a.x + (b.x - a.x) * 0.65, c2y = b.y + off * 1.45;
            var px = omt * omt * omt * a.x + 3 * omt * omt * u * c1x + 3 * omt * u * u * c2x + u * u * u * b.x;
            var py = omt * omt * omt * (a.y + off * 0.25) + 3 * omt * omt * u * c1y + 3 * omt * u * u * c2y + u * u * u * (b.y + off * 0.25);
            ctx.fillStyle = dark ? "#f3f5f8" : cfg.color;
            ctx.beginPath();
            ctx.arc(px, py, 2.7 * dpr, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }

      for (var k = 0; k < nodes.length; k++) {
        var n = nodes[k];
        var nr = (n.active ? 18 : 13) * dpr;
        if (n.active) {
          var g = ctx.createRadialGradient(n.x, n.y, 0, n.x, n.y, nr * 2.2);
          g.addColorStop(0, dark ? cfg.color + "55" : cfg.color + "33");
          g.addColorStop(1, "rgba(0,0,0,0)");
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(n.x, n.y, nr * 2.2, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = dark ? "#0e1015" : "#ffffff";
        ctx.strokeStyle = n.active ? cfg.color : (dark ? "#373d4c" : "#b8bfcc");
        ctx.lineWidth = (n.active ? 2.2 : 1.2) * dpr;
        ctx.beginPath();
        ctx.arc(n.x, n.y, nr, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = n.active ? (dark ? "#f3f5f8" : "#0c0e14") : (dark ? "#6f7685" : "#808899");
        ctx.beginPath();
        ctx.arc(n.x, n.y, (n.active ? 4.5 : 2.5) * dpr, 0, Math.PI * 2);
        ctx.fill();

        ctx.textAlign = "center";
        ctx.font = "600 " + Math.round(12 * dpr) + "px 'IBM Plex Mono', monospace";
        ctx.fillStyle = n.active ? (dark ? "#f3f5f8" : "#0c0e14") : (dark ? "#6f7685" : "#788092");
        ctx.fillText(PIPE_STAGES[k].label, n.x, n.y + 40 * dpr);

        ctx.font = "400 " + Math.round(11 * dpr) + "px 'IBM Plex Mono', monospace";
        ctx.fillStyle = n.active ? cfg.color : (dark ? "#555c6b" : "#9aa1b0");
        ctx.fillText(n.sub, n.x, n.y + 58 * dpr);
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

  var api = {
    createHeroScene: createHeroScene,
    createSplitscreenScene: createSplitscreenScene,
    createPipelineScene: createPipelineScene,
    onReducedMotionChange: onReducedMotionChange
  };

  Object.defineProperty(api, "isReducedMotion", {
    get: function () { return reducedMotion; },
    enumerable: true
  });

  window.BloodstreamWebGL = api;
})();
