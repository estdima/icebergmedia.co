/* Iceberg Media: the water in the deep part of the page (from the end of the dive down to Contact).
   One WebGL 2 canvas sits behind the deep sections (sticky, one screen tall) and draws soft light moving through the
   water. The mouse pushes ripples through it (a real wave simulation), a click or a tap drops a splash, and a finger
   drag on a phone leaves ripples too. The ripples stay in the water: they move with the page, and nothing in front
   (text, ads, buttons) is ever bent.
   site.js loads this file once the page is idle, and only on devices with a real graphics card and motion allowed.
   It draws only while the deep part is on screen and the tab is visible, eases off when the water is calm, and drops
   to a lower resolution by itself if the device can't keep up. */
(() => {
  'use strict';

  const deep = document.querySelector('.deep');
  if (!deep || window.__water) return;
  window.__water = true;

  // The canvas is fixed to the screen, behind the deep part's sections (z-index -1 inside it). It is only drawn while
  // the deep part is on screen, and the water fades out at the deep part's two ends, so it never shows over the dive
  // or Contact. (A sticky canvas would scroll with the page more simply, but Chrome clipped its top part.)
  const canvas = document.createElement('canvas');
  canvas.className = 'water';
  canvas.setAttribute('aria-hidden', 'true');
  const wrap = canvas;
  const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' });
  if (!gl) return;
  const floatOk = !!gl.getExtension('EXT_color_buffer_float');
  deep.insertBefore(wrap, deep.firstChild);

  /* ------------------------------------------------------------------ shaders */

  const VS = `#version 300 es
  in vec2 aPos;
  out vec2 vUv;
  void main() { vUv = aPos * 0.5 + 0.5; gl_Position = vec4(aPos, 0.0, 1.0); }`;

  // The wave simulation: r = height now, g = height one step before. Each step moves the waves on and calms them a
  // little. uShift scrolls the water with the page. The pointer pushes the water down along the line it moved this
  // frame (uSeg, from A to B), and a click drops a splash (uDrop).
  const SIM = `#version 300 es
  precision highp float;
  in vec2 vUv;
  out vec4 o;
  uniform sampler2D uH;
  uniform vec2 uCell;   // one cell, in uv
  uniform vec2 uShift;  // scroll since the last step, in uv
  uniform vec2 uPx;     // the grid's size in CSS pixels
  uniform vec4 uSeg;    // pointer from (x, y) to (z, w), in CSS pixels, y down
  uniform vec2 uSegP;   // its radius and strength
  uniform vec4 uDrop;   // splash at (x, y), radius, strength
  uniform float uDamp;
  float at(vec2 uv) {
    if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) return 0.0;
    return texture(uH, uv).r;
  }
  void main() {
    vec2 uv = vUv + uShift;
    vec2 prev = (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) ? vec2(0.0) : texture(uH, uv).rg;
    float n = at(uv + vec2(uCell.x, 0.0)) + at(uv - vec2(uCell.x, 0.0)) + at(uv + vec2(0.0, uCell.y)) + at(uv - vec2(0.0, uCell.y));
    float h = (n * 0.5 - prev.g) * uDamp;
    vec2 p = vec2(vUv.x, 1.0 - vUv.y) * uPx;
    if (uSegP.y > 0.0) {
      vec2 a = uSeg.xy, b = uSeg.zw, ab = b - a;
      float t = clamp(dot(p - a, ab) / max(dot(ab, ab), 1e-4), 0.0, 1.0);
      float d = length(p - a - ab * t);
      h -= uSegP.y * exp(-(d * d) / (uSegP.x * uSegP.x));
    }
    if (uDrop.w > 0.0) {
      float d = length(p - uDrop.xy);
      h -= uDrop.w * exp(-(d * d) / (uDrop.z * uDrop.z));
    }
    o = vec4(clamp(h, -4.0, 4.0), prev.r, 0.0, 1.0);
  }`;

  // The water's light. Soft caustics (the moving net of light you see on a pool floor) drift with the page; a slow
  // swell and the ripples bend them, ripple crests catch a glint, and troughs darken a little. Light only adds to the
  // page's own navy behind (premultiplied), so the page colours stay the page's. It grows a little stronger towards
  // Contact (nearer the surface) and fades in and out at both ends of the deep part.
  const SHADE = `#version 300 es
  precision highp float;
  in vec2 vUv;
  out vec4 o;
  uniform sampler2D uH;
  uniform vec2 uCell;
  uniform vec2 uRes;    // canvas size in CSS pixels
  uniform float uTime;
  uniform float uTop;   // the canvas's top, in page pixels (scrollY + its top on screen)
  uniform vec3 uDeep;   // the deep part's top and bottom in page pixels, and the width
  uniform float uRip;   // 1 when the simulation runs
  vec2 hash2(vec2 p) {
    p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)));
    return fract(sin(p) * 43758.5453);
  }
  float hash1(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  // Smooth noise, for the slow patches of brighter and darker water.
  float vnoise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash1(i), hash1(i + vec2(1.0, 0.0)), u.x), mix(hash1(i + vec2(0.0, 1.0)), hash1(i + vec2(1.0, 1.0)), u.x), u.y);
  }
  // Thin bright lines where light cells meet, from moving Voronoi cells.
  float cells(vec2 p, float t) {
    vec2 g = floor(p), f = fract(p);
    float d1 = 8.0, d2 = 8.0;
    for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
      vec2 b = vec2(float(i), float(j));
      vec2 r = b + 0.5 + 0.4 * sin(t + 6.2831 * hash2(g + b)) - f;
      float d = dot(r, r);
      if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) { d2 = d; }
    }
    float e = sqrt(d2) - sqrt(d1);
    return 1.0 - smoothstep(0.0, 0.3, e);
  }
  void main() {
    vec2 px = vec2(vUv.x, 1.0 - vUv.y) * uRes;
    float y = uTop + px.y; // page position
    float hl = 0.0, hr = 0.0, hd = 0.0, hu = 0.0, hc = 0.0;
    if (uRip > 0.5) {
      hl = texture(uH, vUv - vec2(uCell.x, 0.0)).r; hr = texture(uH, vUv + vec2(uCell.x, 0.0)).r;
      hd = texture(uH, vUv - vec2(0.0, uCell.y)).r; hu = texture(uH, vUv + vec2(0.0, uCell.y)).r;
      hc = texture(uH, vUv).r;
    }
    vec2 grad = vec2(hr - hl, hu - hd);
    float lap = hl + hr + hd + hu - 4.0 * hc;
    // the slow swell: three long waves crossing
    float t = uTime;
    vec2 q = vec2(px.x, y);
    vec2 sw = 0.18 * vec2(0.8, 0.6) * cos(dot(q, vec2(0.8, 0.6)) / 140.0 + t * 0.55)
            + 0.14 * vec2(-0.5, 0.86) * cos(dot(q, vec2(-0.5, 0.86)) / 95.0 + t * 0.7 + 1.7)
            + 0.10 * vec2(0.97, -0.24) * cos(dot(q, vec2(0.97, -0.24)) / 60.0 - t * 0.9 + 0.4);
    vec2 slope = grad * 3.2 + sw;
    vec3 n = normalize(vec3(-slope, 1.0));
    // caustics, bent by the surface
    vec2 cp = q / 230.0 + n.xy * 0.55;
    float c = cells(cp, t * 0.45) * 0.65 + cells(cp * 1.73 + 4.1, t * 0.6 + 2.0) * 0.35;
    c = c * c;
    // The ripples, lit from the top left: slopes facing the light shine, slopes facing away darken a little, crests
    // focus light, and the steepest catch a glint.
    float side = dot(grad, normalize(vec2(-0.55, 0.83))) * 7.0;
    float focus = clamp(-lap * 4.0, -1.0, 1.0);
    vec3 hv = normalize(normalize(vec3(-0.35, 0.55, 1.0)) + vec3(0.0, 0.0, 1.0));
    float glint = pow(max(dot(n, hv), 0.0), 260.0) * clamp(length(grad) * 30.0, 0.0, 1.0);
    // The light comes in patches that drift slowly, so the net is never the same all over.
    float blot = vnoise(q / 640.0 + vec2(t * 0.021, -t * 0.013)) * 0.6 + vnoise(q / 290.0 - vec2(t * 0.03, t * 0.017)) * 0.4;
    c *= mix(0.25, 1.0, smoothstep(0.3, 0.72, blot));
    // Brightest just below the surface (after the dive) and again rising towards Contact, dimmest in the middle;
    // in and out over the deep part's ends.
    float depth = clamp((y - uDeep.x) / max(uDeep.y - uDeep.x, 1.0), 0.0, 1.0);
    float edge = smoothstep(0.0, 260.0, y - uDeep.x) * (1.0 - smoothstep(-300.0, 0.0, y - uDeep.y));
    float lift = 1.0 - 4.0 * depth * (1.0 - depth);
    float amb = mix(0.035, 0.085, lift);
    // Shafts of light slanting down from the surface, like the photo above them, fading with depth.
    float sx = px.x + (y - uDeep.x) * 0.38;
    float shaft = 0.5 + 0.5 * sin(sx / 64.0 + 2.2 * sin(sx / 251.0 + t * 0.17) + t * 0.11);
    shaft = shaft * shaft * shaft * shaft * (0.55 + 0.45 * sin(sx / 29.0 - t * 0.23));
    shaft *= exp(-max(y - uDeep.x, 0.0) / 1100.0) * smoothstep(0.0, 600.0, y - uDeep.x + 200.0);
    float light = (amb * c + 0.065 * shaft + 0.14 * clamp(side, 0.0, 1.0) + 0.07 * max(focus, 0.0) + 0.45 * glint) * edge;
    float dark = (0.07 * clamp(-side, 0.0, 1.0) + 0.03 * max(-focus, 0.0)) * edge;
    vec3 tint = vec3(0.62, 0.84, 0.96);
    o = vec4(tint * light, dark);
  }`;

  function compile(type, src) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    return sh;
  }
  function program(fs) {
    const p = gl.createProgram();
    gl.attachShader(p, compile(gl.VERTEX_SHADER, VS));
    gl.attachShader(p, compile(gl.FRAGMENT_SHADER, fs));
    gl.bindAttribLocation(p, 0, 'aPos');
    gl.linkProgram(p);
    return p;
  }
  const simP = floatOk ? program(SIM) : null;
  const shadeP = program(SHADE);
  // Link problems are checked only now, after both programs were handed to the driver (it may link them in parallel).
  if (!gl.getProgramParameter(shadeP, gl.LINK_STATUS) || (simP && !gl.getProgramParameter(simP, gl.LINK_STATUS))) {
    wrap.remove();
    return;
  }
  const U = (p, names) => names.reduce((m, n) => { m[n] = gl.getUniformLocation(p, n); return m; }, {});
  const su = simP ? U(simP, ['uH', 'uCell', 'uShift', 'uPx', 'uSeg', 'uSegP', 'uDrop', 'uDamp']) : null;
  const du = U(shadeP, ['uH', 'uCell', 'uRes', 'uTime', 'uTop', 'uDeep', 'uRip']);

  const quad = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, quad);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

  /* ------------------------------------------------------------------ sizes */

  const coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
  const CELL = coarse ? 5 : 4; // one wave cell, in CSS pixels
  const TIERS = [1, 0.8, 0.62, 0.5]; // canvas resolution steps, if the device can't keep up
  let tier = 0;
  let W = 0;
  let H = 0;
  let gw = 0;
  let gh = 0;
  let tex = [];
  let fbo = [];
  let cur = 0;

  function makeTargets() {
    tex.forEach((t) => gl.deleteTexture(t));
    fbo.forEach((f) => gl.deleteFramebuffer(f));
    tex = [];
    fbo = [];
    if (!simP) return;
    for (let i = 0; i < 2; i++) {
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, gw, gh, 0, gl.RGBA, gl.HALF_FLOAT, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      const f = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, f);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      tex.push(t);
      fbo.push(f);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  let deepTop = 0;
  let deepBottom = 0;
  function measure() {
    const r = deep.getBoundingClientRect();
    deepTop = r.top + window.scrollY;
    deepBottom = deepTop + deep.offsetHeight;
    const w = canvas.clientWidth || window.innerWidth;
    const h = canvas.clientHeight || window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const scale = Math.max(0.5, Math.min(1, dpr * 0.5) * TIERS[tier] * (dpr > 1 ? 1 : 1.3));
    const cw = Math.max(1, Math.round(w * scale));
    const ch = Math.max(1, Math.round(h * scale));
    if (cw !== canvas.width || ch !== canvas.height) {
      canvas.width = cw;
      canvas.height = ch;
    }
    const nw = Math.max(8, Math.round(w / CELL));
    const nh = Math.max(8, Math.round(h / CELL));
    if (nw !== gw || nh !== gh || w !== W || h !== H) {
      W = w;
      H = h;
      gw = nw;
      gh = nh;
      makeTargets();
    }
  }

  /* ------------------------------------------------------------------ the pointer */

  let seg = null; // where the pointer moved since the last frame
  let drop = null; // a splash to drop
  let px = null;
  let py = null;
  let lastStir = -1e9; // when the water was last disturbed

  const canvasTop = () => 0; // fixed to the screen
  const inside = (x, y) => {
    const t = canvasTop();
    const sy = window.scrollY;
    return y >= t && y <= t + H && y + sy >= deepTop && y + sy <= deepBottom;
  };
  function moveTo(x, y) {
    const t = canvasTop();
    if (px !== null && inside(x, y)) {
      seg = seg || { x0: px, y0: py - t, x1: x, y1: y - t, d: 0 };
      seg.x1 = x;
      seg.y1 = y - t;
      seg.d += Math.hypot(x - px, y - py);
      lastStir = performance.now();
      wake();
    }
    px = x;
    py = y;
  }
  window.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') return;
    moveTo(e.clientX, e.clientY);
  }, { passive: true });
  document.addEventListener('mouseleave', () => { px = null; });
  // A finger dragging over the page (usually while it scrolls) leaves ripples too.
  window.addEventListener('touchmove', (e) => {
    const tch = e.touches[0];
    if (tch) moveTo(tch.clientX, tch.clientY);
  }, { passive: true });
  window.addEventListener('touchend', () => { px = null; }, { passive: true });
  window.addEventListener('pointerdown', (e) => {
    if (!e.isPrimary || !inside(e.clientX, e.clientY)) return;
    if (e.target.closest && e.target.closest('input, textarea, select')) return;
    drop = { x: e.clientX, y: e.clientY - canvasTop(), big: e.pointerType === 'touch' ? 0.8 : 1 };
    lastStir = performance.now();
    wake();
  }, { passive: true });

  /* ------------------------------------------------------------------ drawing */

  let raf = 0;
  let on = false;
  let lastY = window.scrollY;
  let lastTop = 0;
  let lastT = 0;
  let skip = false;
  const times = [];

  function step(shiftPx) {
    const a = cur;
    const b = 1 - cur;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo[b]);
    gl.viewport(0, 0, gw, gh);
    gl.disable(gl.BLEND);
    gl.useProgram(simP);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, tex[a]);
    gl.uniform1i(su.uH, 0);
    gl.uniform2f(su.uCell, 1 / gw, 1 / gh);
    gl.uniform2f(su.uShift, 0, -shiftPx / H); // page scrolled down: the water moves up (uv y is up)
    gl.uniform2f(su.uPx, W, H);
    if (seg && seg.d > 0) {
      const amp = Math.min(0.45, 0.03 + seg.d * 0.0065); // faster moves push harder
      gl.uniform4f(su.uSeg, seg.x0, seg.y0, seg.x1, seg.y1);
      gl.uniform2f(su.uSegP, coarse ? 10 : 7, amp);
    } else gl.uniform2f(su.uSegP, 1, 0);
    if (drop) gl.uniform4f(su.uDrop, drop.x, drop.y, 13 * drop.big, 2.6 * drop.big);
    else gl.uniform4f(su.uDrop, 0, 0, 1, 0);
    gl.uniform1f(su.uDamp, 0.986);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    cur = b;
    seg = null;
    drop = null;
  }

  function frame(now) {
    raf = 0;
    if (!on || document.hidden) return;
    raf = requestAnimationFrame(frame);
    const calm = now - lastStir > 7000;
    // Calm water only needs half the frames.
    if (calm && (skip = !skip)) return;

    const y = window.scrollY;
    const top = canvasTop();
    const shift = (y - lastY) + (top - lastTop);
    lastY = y;
    lastTop = top;

    const rip = !!simP && !calm;
    if (rip) {
      step(shift);
      step(0);
    } else if (simP && Math.abs(shift) > 0) {
      // calm: nothing to move
    }

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.useProgram(shadeP);
    if (simP) {
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, tex[cur]);
    }
    gl.uniform1i(du.uH, 0);
    gl.uniform2f(du.uCell, 1 / gw, 1 / gh);
    gl.uniform2f(du.uRes, W, H);
    gl.uniform1f(du.uTime, now / 1000);
    gl.uniform1f(du.uTop, y + top);
    gl.uniform3f(du.uDeep, deepTop, deepBottom, W);
    gl.uniform1f(du.uRip, rip ? 1 : 0);
    gl.disable(gl.BLEND);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    // Keep it smooth: if frames take too long, draw the water at a lower resolution.
    if (lastT) {
      times.push(now - lastT);
      if (times.length > 90) times.shift();
      if (times.length === 90 && !calm) {
        const avg = times.reduce((a, b) => a + b, 0) / times.length;
        if (avg > 21 && tier < TIERS.length - 1) {
          tier++;
          times.length = 0;
          measure();
        }
      }
    }
    lastT = now;
  }

  function wake() {
    if (on && !raf && !document.hidden) {
      lastT = 0;
      raf = requestAnimationFrame(frame);
    }
  }

  new IntersectionObserver((en) => {
    on = en[en.length - 1].isIntersecting;
    if (on) {
      lastY = window.scrollY;
      lastTop = canvasTop();
      wake();
    }
  }).observe(deep);
  document.addEventListener('visibilitychange', wake);

  let rraf = 0;
  const remeasure = () => {
    rraf = 0;
    measure();
    wake();
  };
  window.addEventListener('resize', () => { if (!rraf) rraf = requestAnimationFrame(remeasure); });
  if ('ResizeObserver' in window) new ResizeObserver(() => { if (!rraf) rraf = requestAnimationFrame(remeasure); }).observe(deep);
  // A button glide switched the page to or from its flat version: the page jumped rather than scrolled, so the water
  // stays where it is.
  window.addEventListener('iceberg:jump', () => {
    measure();
    lastY = window.scrollY;
    lastTop = canvasTop();
  });
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    on = false;
    wrap.remove();
  });
  measure();
  requestAnimationFrame(() => canvas.classList.add('in'));
})();
