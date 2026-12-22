/* Iceberg Media: the water of the deep part of the page, from the end of the dive down to Contact (WebGL 2, no library).
   Daylight falls through it from the surface far above: broad swells of light broken into shafts, which drift slowly,
   fan out from where the sun stands and dim with depth. In the steps and the guarantee they gather into one beam, as
   through a gap in the ice, behind the laptop and behind the coin. The mouse leaves soft ripples in the water (a real
   wave simulation), a click or a tap drops a splash, and a finger drag on a phone leaves ripples too. The water is calm:
   they fade where they are made, within a second or so. Nothing in front (text, ads, buttons) is ever bent.
   One canvas, fixed to the screen behind the deep sections. Three passes: the waves; the light, worked out in a small
   picture (it is soft anyway); and both together on the screen. It draws only while the deep part is on screen, at half
   the frames while the water is calm, and drops its resolution by itself if the device can't keep up. */
import { noise, onLost, program, ready, texture, use } from './core.js';

const VS = 'in vec2 aPos; out vec2 vUv; void main() { vUv = aPos * 0.5 + 0.5; gl_Position = vec4(aPos, 0.0, 1.0); }';

// The waves: r = height, g = how fast it rises or falls. Thick, slow water: small ripples even out first, the rest dies
// down within a second or so, and near the edges of the screen it is stilled, so nothing ever bounces back. uShift scrolls
// the water with the page. The pointer presses a soft furrow along the line it moved this frame (uSeg, from A to B), and a
// click drops a splash (uDrop).
const SIM = `
  in vec2 vUv; out vec4 o;
  uniform sampler2D uH;
  uniform vec2 uCell, uShift;       // one cell and the scroll since the last step, in uv
  uniform vec3 uPx;                 // the grid's size, and how wide its still edge is, in CSS pixels
  uniform vec4 uK;                  // this step: how hard the neighbours pull, how much they even out, what is left, seconds
  uniform vec4 uSeg, uDrop;         // pointer from (x, y) to (z, w); splash at (x, y), radius, strength: CSS pixels, y down
  uniform vec2 uSegP;               // the pointer's radius and strength
  vec2 at(vec2 uv) {
    return uv == clamp(uv, 0.0, 1.0) ? texture(uH, uv).rg : vec2(0.0);
  }
  void main() {
    vec2 uv = vUv + uShift, w = at(uv);
    vec2 pull = at(uv + vec2(uCell.x, 0.0)) + at(uv - vec2(uCell.x, 0.0)) + at(uv + vec2(0.0, uCell.y)) + at(uv - vec2(0.0, uCell.y)) - 4.0 * w;
    vec2 p = vec2(vUv.x, 1.0 - vUv.y) * uPx.xy, rim = min(p, uPx.xy - p);
    float still = 1.0 - smoothstep(0.0, uPx.z, min(rim.x, rim.y));
    w.g = (w.g + pull.r * uK.x + pull.g * uK.y) * uK.z * (1.0 - 0.25 * still * still);
    w.r += w.g * uK.w;
    w.r *= 1.0 - 0.12 * still * still;
    if (uSegP.y > 0.0) {
      vec2 ab = uSeg.zw - uSeg.xy, a = (p - uSeg.xy) / uSegP.x;
      float l = max(length(ab), 1e-3), d = (a.x * ab.y - a.y * ab.x) / l;
      // one frame's piece fits onto the next without a seam (tanh of a large number is not a number on some cards)
      vec2 e = tanh(clamp(1.2 * (dot(a, ab) / l - vec2(0.0, l / uSegP.x)), -8.0, 8.0));
      w.r -= uSegP.y * exp(-d * d) * 0.5 * (e.x - e.y);
    }
    if (uDrop.w > 0.0) {
      float d = length(p - uDrop.xy) / uDrop.z;
      w.r -= uDrop.w * exp(-d * d);
    }
    o = vec4(clamp(w, -60.0, 60.0), 0.0, 1.0);
  }`;

// The light. Each pixel looks into the water in 18 steps; from each it follows the sun's rays up to the surface, where
// noise says how much light comes in there. Along the way the light dims with depth. Stored as square roots, so the
// dark tones keep their steps apart in 8 bits.
const LIGHT = `
  in vec2 vUv; out vec4 o;
  uniform sampler2D uN; uniform vec2 uRes; uniform float uT;
  uniform vec4 uSun;   // where the rays meet, in screens (x, y); how bright; how deep the top of the screen is
  uniform vec4 uHole;  // the gap in the ice: x on screen, size, how much of it (0 = open water); the light all round
  void main() {
    vec2 q = vec2(vUv.x, 1.0 - vUv.y);
    float asp = uRes.x / uRes.y;
    vec3 v = vec3((q.x - 0.5) * asp, 0.5 - q.y, 1.0);
    vec2 k = vec2((uSun.x - 0.5) * asp, 1.0) / (0.5 - uSun.y);
    float D = uSun.w + 0.5;
    float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))); // an even dither hides the steps
    float sum = 0.0, all = 0.0;
    for (int i = 0; i < 18; i++) {
      float s = 0.7 * pow(8.5, (float(i) + j) / 18.0);
      vec3 P = v * s;
      float up = max(D - P.y, 0.0);
      vec2 S = P.xz + up * k; // where this light came through the surface
      float a = texture(uN, S * 0.03025 + uT * vec2(0.004, 0.003)).b;
      float b = texture(uN, S * vec2(0.110, 0.033) + uT * vec2(-0.007, 0.005)).r;
      float c = texture(uN, S * vec2(0.363, 0.0605) + uT * vec2(0.012, -0.010) + b * 0.03).g;
      float e = smoothstep(0.30, 0.85, a) * (0.35 + 0.65 * smoothstep(0.25, 0.80, b)) * (0.55 + 0.75 * smoothstep(0.35, 0.85, c));
      vec2 h = (S - vec2((uHole.x - 0.5) * asp * 2.2, 2.2) - D * k) / uHole.y;
      e = mix(e, (0.16 + 1.05 * smoothstep(0.25, 0.80, b)) * (0.30 + 1.05 * smoothstep(0.28, 0.80, c)) * exp(-dot(h, h)), uHole.z);
      float w = s * exp(-s * 0.35);
      sum += e * w * exp(-up * 0.5);
      all += w;
    }
    float g = exp(-pow((q.x - uSun.x) * asp * 0.55, 2.0));
    float T = sum / all * 2.1 * uSun.z + exp(-max(D - v.y * 1.6, 0.0) * 1.15) * 0.42 * uHole.w * mix(0.35, 1.0, g);
    vec3 col = vec3(0.040, 0.165, 0.225) * T + vec3(0.13, 0.31, 0.35) * T * T + vec3(0.16, 0.26, 0.25) * T * T * T;
    o = vec4(sqrt(1.0 - exp(-col * 1.25)) + (fract(j * 7.31) - 0.5) / 255.0, 1.0);
  }`;

// Both on the screen: light only adds to the page's own colour (premultiplied), and the ripples' far slopes darken it a
// little. The light is held down where it would get in the way of the words in front.
const SHOW = `
  in vec2 vUv; out vec4 o;
  uniform sampler2D uH, uL;
  uniform vec2 uCell, uSoft, uRes, uDeep; // a wave cell, a pixel of the light, the screen; the deep part's top and bottom on the page
  uniform float uTop, uIn, uRip;          // the screen's top on the page; how far the light takes to come in; waves or calm
  vec3 light(vec2 uv) {
    vec2 d = uSoft * 0.8, e = d * 0.33;
    vec3 c = texture(uL, uv + vec2(d.x, e.y)).rgb + texture(uL, uv + vec2(-d.x, -e.y)).rgb
      + texture(uL, uv + vec2(-e.x, d.y)).rgb + texture(uL, uv + vec2(e.x, -d.y)).rgb;
    return c * c * 0.0625;
  }
  void main() {
    vec2 px = vec2(vUv.x, 1.0 - vUv.y) * uRes;
    float y = uTop + px.y - uDeep.x;
    float hl = 0.0, hr = 0.0, hd = 0.0, hu = 0.0, hc = 0.0;
    if (uRip > 0.5) {
      hl = texture(uH, vUv - vec2(uCell.x, 0.0)).r; hr = texture(uH, vUv + vec2(uCell.x, 0.0)).r;
      hd = texture(uH, vUv - vec2(0.0, uCell.y)).r; hu = texture(uH, vUv + vec2(0.0, uCell.y)).r;
      hc = texture(uH, vUv).r;
    }
    vec2 grad = vec2(hr - hl, hu - hd);
    float lap = hl + hr + hd + hu - 4.0 * hc;
    vec3 c = light(vUv + clamp(grad * 0.16, -0.06, 0.06)); // the ripples bend the light
    float lit = dot(c, vec3(0.2, 0.6, 0.2));
    // slopes that face the light shine, crests gather it, the steepest catch a glint; slopes that face away are darker
    float side = dot(grad, normalize(vec2(-0.55, 0.83))) * 7.0, gather = clamp(-lap * 4.0, -1.0, 1.0);
    vec3 n = normalize(vec3(-grad * 3.2, 1.0)), m = normalize(normalize(vec3(-0.35, 0.55, 1.0)) + vec3(0.0, 0.0, 1.0));
    float glint = pow(max(dot(n, m), 0.0), 260.0) * clamp(length(grad) * 30.0, 0.0, 1.0);
    c += vec3(0.46, 0.80, 0.92) * ((0.065 + 0.55 * lit) * clamp(side, 0.0, 1.0) + (0.035 + 0.30 * lit) * max(gather, 0.0) + (0.14 + 0.5 * lit) * glint);
    c *= 1.0 - 0.35 * clamp(-side, 0.0, 1.0);
    float top = max(c.r, max(c.g, c.b));
    c *= top > 0.28 ? (0.28 + 0.15 * (1.0 - exp((0.28 - top) / 0.15))) / top : 1.0;
    float dark = 0.10 * clamp(-side, 0.0, 1.0) + 0.05 * max(-gather, 0.0);
    float edge = smoothstep(0.0, uIn, y) * (1.0 - smoothstep(-340.0, 0.0, uTop + px.y - uDeep.y));
    float grain = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
    o = vec4(max(c * edge + grain / 255.0 * step(0.001, edge), 0.0), dark * edge);
  }`;

// pace.late: how many milliseconds after the last one a frame counts as late; turn: awaited before each piece of work that
// could hold up a frame (both from site.js).
export async function createWater(deep, { pace, turn }) {
  await turn();
  // The canvas is fixed to the screen, behind the deep part's sections (z-index -1 inside it). The water fades out at
  // the deep part's two ends, so it never shows over the dive or Contact.
  const canvas = document.createElement('canvas');
  canvas.className = 'water';
  canvas.setAttribute('aria-hidden', 'true');
  const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' });
  if (!gl) return;
  const waves = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float')); // either will do
  const simP = waves ? program(gl, VS, SIM, ['aPos']) : null;
  const lightP = program(gl, VS, LIGHT, ['aPos']);
  const showP = program(gl, VS, SHOW, ['aPos']);
  await turn();
  const uN = texture(gl, noise(128, 11), { repeat: 2, aniso: 1 });
  await ready(gl, [simP, lightP, showP].filter(Boolean));
  await turn();
  let gone = false;
  onLost(canvas, () => {
    gone = true;
    canvas.remove();
    deep.classList.remove('lit');
  });
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.disable(gl.BLEND);
  deep.insertBefore(canvas, deep.firstChild);

  /* ------------------------------------------------------------------ sizes */

  const coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
  const CELL = coarse ? 5 : 4; // one wave cell, in CSS pixels
  const TIERS = [1, 0.8, 0.62, 0.5]; // resolution steps, if the device can't keep up
  let tier = 0;
  let W = 0;
  let H = 0;
  let sim = null; // the waves' two pictures
  let glow = null; // the light's
  let cur = 0;

  function target(old, w, h, half) {
    if (old) {
      if (old.w === w && old.h === h) return old;
      gl.deleteTexture(old.tex);
      gl.deleteFramebuffer(old.fbo);
    }
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    if (half) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    return { tex, fbo, w, h };
  }

  /* ------------------------------------------------------------------ the light's plan down the page */

  // Where the sun stands and how the light falls at certain scroll positions; in between, one turns into the next.
  // y: the scroll position; lx, ly: where the rays meet, in screens; gain: how bright; deep: how far below the surface;
  // hx, hr, hk: the gap in the ice (x on screen, size, how much of it); amb: the light all round.
  let plan = [];
  let deepTop = 0;
  let deepBottom = 0;
  function measure() {
    const sy = window.scrollY;
    const box = (id) => {
      const el = document.getElementById(id);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { top: r.top + sy, run: Math.max(0, r.height - window.innerHeight) };
    };
    const d = deep.getBoundingClientRect();
    deepTop = d.top + sy;
    deepBottom = d.bottom + sy;
    W = canvas.clientWidth || window.innerWidth;
    H = canvas.clientHeight || window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const scale = Math.max(0.4, Math.min(1, dpr > 1 ? dpr * 0.5 : 0.65) * TIERS[tier]);
    const cw = Math.max(1, Math.round(W * scale));
    const ch = Math.max(1, Math.round(H * scale));
    if (cw !== canvas.width || ch !== canvas.height) {
      canvas.width = cw;
      canvas.height = ch;
    }
    if (waves) {
      const gw = Math.max(8, Math.round(W / CELL));
      const gh = Math.max(8, Math.round(H / CELL));
      sim = [target(sim && sim[0], gw, gh, true), target(sim && sim[1], gw, gh, true)];
    }
    const lw = Math.max(16, Math.round(Math.min(480, Math.max(150, W / 3)) * TIERS[tier]));
    glow = target(glow, lw, Math.max(16, Math.round((lw * H) / W)), false);

    const open = { lx: 0.3, ly: -1.2, gain: 0.72, deep: 1, hx: 0.4, hr: 1, hk: 0, amb: 1 };
    const beam = { lx: 0.42, ly: -0.55, gain: 2.4, deep: 1.9, hx: 0.45, hr: 1, hk: 1, amb: 0.35 };
    const at = (y, base, more) => plan.push(Object.assign({ y }, base, more));
    const how = box('how');
    const coin = box('guarantee');
    const seal = document.querySelector('.g-seal');
    const faq = box('faq');
    plan = [];
    at(deepTop - H, open, { gain: 1, deep: 0.55 });
    at(deepTop + 0.2 * H, open);
    if (how) {
      at(how.top - 0.8 * H, open, { gain: 0.62, deep: 1.45, amb: 0.8 });
      if (how.run > H) {
        at(how.top, beam, { gain: 1.1, hx: 0.5, lx: 0.5, amb: 0.5 });
        at(how.top + how.run * 0.2, beam);
        at(how.top + how.run * 0.8, beam, { hx: 0.53, lx: 0.58, deep: 2.05 });
        at(how.top + how.run, beam, { gain: 1.1, hx: 0.5, lx: 0.52, amb: 0.5 });
      } else {
        at(how.top, beam, { gain: 1.2, hx: 0.6, lx: 0.55 });
        at(how.top + how.run, beam, { gain: 1.2, hx: 0.4, lx: 0.35, deep: 2.1 });
      }
    }
    if (coin && seal) {
      const r = seal.getBoundingClientRect();
      const x = (r.left + r.width / 2) / W;
      const g = { ly: -0.6, hr: 0.8, gain: 2.1, deep: 1.7, amb: 0.45 };
      at(coin.top, beam, Object.assign({}, g, { hx: 0.5, lx: 0.6 }));
      at(coin.top + coin.run, beam, Object.assign({}, g, { hx: x, lx: x + 0.12 }));
    }
    if (faq) {
      // small print over water that is already getting lighter: less light, above all where it fills an upright screen
      const k = W < H ? 0.45 : 0.7;
      at(faq.top - 0.12 * H, open, { lx: 0.6, ly: -1, gain: 0.5 * k, deep: 1.2, amb: 1.1 * k });
      at(deepBottom - 0.6 * H, open, { lx: 0.6, ly: -1, gain: 0.45 * k, deep: 0.8, amb: 1.2 * k });
    }
    plan = plan.filter((p, i) => !i || p.y > plan[i - 1].y + 1);
  }
  function lightAt(y) {
    let i = 0;
    while (i < plan.length - 1 && plan[i + 1].y <= y) i++;
    const a = plan[i];
    const b = plan[Math.min(plan.length - 1, i + 1)];
    let t = b === a ? 0 : Math.max(0, Math.min(1, (y - a.y) / (b.y - a.y)));
    t = t * t * (3 - 2 * t);
    const o = {};
    Object.keys(a).forEach((k) => { o[k] = a[k] + (b[k] - a[k]) * t; });
    return o;
  }

  /* ------------------------------------------------------------------ the pointer */

  let px = null; // the pointer
  let py = null;
  let tip = null; // what presses into the water: it follows the pointer a touch behind, so jerky moves make smooth waves
  let drop = null; // a splash: it swells up over a tenth of a second
  let lastStir = -1e9; // when the water was last disturbed
  const inside = (y) => {
    const at = y + window.scrollY;
    return at >= deepTop && at <= deepBottom;
  };
  function moveTo(x, y) {
    if (px === null) tip = { x, y };
    else if (inside(y)) {
      lastStir = performance.now();
      wake();
    }
    px = x;
    py = y;
  }
  window.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'touch') moveTo(e.clientX, e.clientY);
  }, { passive: true });
  document.addEventListener('mouseleave', () => { px = null; });
  // A finger dragging over the page (usually while it scrolls) leaves ripples too.
  window.addEventListener('touchmove', (e) => {
    const t = e.touches[0];
    if (t) moveTo(t.clientX, t.clientY);
  }, { passive: true });
  window.addEventListener('touchend', () => { px = null; }, { passive: true });
  window.addEventListener('pointerdown', (e) => {
    if (!e.isPrimary || !inside(e.clientY)) return;
    if (e.target.closest && e.target.closest('input, textarea, select')) return;
    drop = { x: e.clientX, y: e.clientY, big: e.pointerType === 'touch' ? 0.8 : 1, left: 1 };
    lastStir = performance.now();
    wake();
  }, { passive: true });

  /* ------------------------------------------------------------------ drawing */

  let raf = 0;
  let on = false;
  let lastY = window.scrollY;
  let lastT = 0;
  let odd = false;
  let fresh = false; // the light has been drawn at this size
  let slow = 0; // frames that took too long, less those that didn't

  function pass(prog, to, values) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, to ? to.fbo : null);
    gl.viewport(0, 0, to ? to.w : canvas.width, to ? to.h : canvas.height);
    use(gl, prog, values);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
  const SPEED = 210; // of the waves, CSS pixels a second
  const EVEN = 140; // how quickly small ripples even out
  const LAST = 0.48; // seconds until a wave has lost about two thirds of its height
  // The same water at any frame rate: dt seconds go by in steps of a 120th or so.
  function ripple(dt, shift) {
    let seg = null;
    if (px !== null && tip) {
      const k = 1 - Math.exp(-dt / 0.05);
      const to = { x: tip.x + (px - tip.x) * k, y: tip.y + (py - tip.y) * k };
      const d = Math.hypot(to.x - tip.x, to.y - tip.y);
      const v = d / dt;
      if (d > 0.05 && inside(to.y)) seg = { at: [tip.x, tip.y, to.x, to.y], hard: (0.6 * v) / (v + 400) }; // faster moves press harder, up to a point
      tip = to;
    }
    const hit = drop ? Math.min(drop.left, dt / 0.1) : 0;
    const n = Math.max(1, Math.ceil(dt * 120 - 0.2));
    const t = dt / n;
    for (let i = 0; i < n; i++) {
      const a = sim[cur];
      const b = sim[1 - cur];
      pass(simP, b, {
        uH: a.tex,
        uCell: [1 / a.w, 1 / a.h],
        uShift: [0, i ? 0 : -shift / H], // page scrolled down: the water moves up (uv y is up)
        uPx: [W, H, Math.min(90, 0.12 * W)],
        uK: [((SPEED / CELL) ** 2) * t, (EVEN / CELL ** 2) * t, Math.exp(-t / LAST), t],
        uSeg: seg && !i ? seg.at : [0, 0, 0, 0],
        uSegP: seg && !i ? [14, seg.hard] : [1, 0],
        uDrop: drop && !i ? [drop.x, drop.y, 22 * drop.big, 4.2 * drop.big * hit] : [0, 0, 1, 0],
      });
      cur = 1 - cur;
    }
    if (drop) {
      drop.y -= shift;
      drop.left -= hit;
      if (drop.left < 0.001) drop = null;
    }
  }

  function frame(now) {
    raf = 0;
    if (!on || gone || document.hidden) return;
    raf = requestAnimationFrame(frame);
    const y = window.scrollY;
    const moved = y !== lastY;
    const calm = now - lastStir > 3500;
    odd = !odd;
    if (calm && !moved && odd && fresh) return; // calm water only needs half the frames
    const shift = y - lastY;
    lastY = y;
    const rip = waves && !calm;
    if (rip) ripple(Math.max(0.004, Math.min(0.05, lastT ? (now - lastT) / 1000 : 0.016)), shift);
    if (odd || (calm && !moved) || !fresh) { // the light drifts slowly: every other frame will do
      const l = lightAt(y);
      pass(lightP, glow, { uN, uRes: [W, H], uT: (now / 1000) % 4000, uSun: [l.lx, l.ly, l.gain, l.deep], uHole: [l.hx, l.hr, l.hk, l.amb] });
      fresh = true;
    }
    const grid = waves ? sim[cur] : glow;
    pass(showP, null, {
      uH: grid.tex,
      uL: glow.tex,
      uCell: [1 / grid.w, 1 / grid.h],
      uSoft: [1 / glow.w, 1 / glow.h],
      uRes: [W, H],
      uDeep: [deepTop, deepBottom],
      uTop: y,
      uIn: Math.max(0.3 * H, 0.8 * (deepTop - y)),
      uRip: rip ? 1 : 0,
    });

    // Keep it smooth: if many frames take too long, draw the water at a lower resolution.
    if (lastT && !calm) {
      slow = Math.max(0, slow + (now - lastT > pace.late ? 1 : -1));
      if (slow > 24 && tier < TIERS.length - 1) {
        tier++;
        slow = 0;
        fresh = false;
        measure();
      }
    }
    lastT = now;
  }
  function wake() {
    if (on && !raf && !gone && !document.hidden) {
      lastT = 0;
      raf = requestAnimationFrame(frame);
    }
  }

  let queued = 0;
  const remeasure = () => {
    if (queued) return;
    queued = requestAnimationFrame(() => {
      queued = 0;
      fresh = false;
      measure();
      wake();
    });
  };
  window.addEventListener('resize', remeasure);
  let settled = 0; // the deep part's height changes in every frame while an answer of the FAQ opens: once it has come to rest
  if ('ResizeObserver' in window) {
    new ResizeObserver(() => {
      clearTimeout(settled);
      settled = setTimeout(remeasure, 140);
    }).observe(deep);
  }
  document.addEventListener('visibilitychange', wake);
  // A button glide switched the page to or from its still version: it jumped rather than scrolled, so the water stays.
  window.addEventListener('iceberg:jump', () => {
    measure();
    lastY = window.scrollY;
  });
  measure();
  // One unseen frame, so that everything the water takes is there before the first ripple.
  if (waves) ripple(1 / 60, 0);
  const l0 = lightAt(window.scrollY);
  pass(lightP, glow, { uN, uRes: [W, H], uT: 0, uSun: [l0.lx, l0.ly, l0.gain, l0.deep], uHole: [l0.hx, l0.hr, l0.hk, l0.amb] });
  pass(showP, null, { uH: glow.tex, uL: glow.tex, uCell: [1, 1], uSoft: [1 / glow.w, 1 / glow.h], uRes: [W, H], uDeep: [1e6, 2e6], uTop: 0, uIn: 1, uRip: 0 });
  gl.flush();
  new IntersectionObserver((en) => {
    on = en[en.length - 1].isIntersecting;
    if (on) {
      lastY = window.scrollY;
      wake();
    }
  }).observe(deep);
  requestAnimationFrame(() => {
    canvas.classList.add('in');
    deep.classList.add('lit'); // the plain light the page has without this one fades out (site.css)
  });
}
