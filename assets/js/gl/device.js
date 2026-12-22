/* Iceberg Media: the laptop (on phones, a phone) that the steps slide past, and the hooks around it (WebGL 2, no library).
   The laptop is one picture, rendered with Blender (tools/laptop.py) from exactly where the camera rests, and laid back
   onto the laptop's own planes here: the lid, the deck, the front edge. So it looks like a photograph and still moves in
   real perspective. Its screen is a sheet of its own, which can be clear. The phone and the hooks are modelled here.
   site.js says how near the view is, where the screen sits, and how far the hooks have come. */
import { SILVER, WATERLIGHT, look, mesh, mul, onLost, open, place, program, project, ready, texture, update, use } from './core.js';

// The laptop as modelled (1 = 10 cm; lean: how far the lid leans back) and the camera its picture was taken with: D away,
// the picture FW x FH at the screen's plane, the screen's middle CY of the way down it.
const LAP = { SW: 3.02, SH: 1.93, SCY: 1.15, BW: 3.126, BD: 2.212, BT: 0.113, LH: 2.212, lean: (23 * Math.PI) / 180, D: 10, FW: 4.4, FH: 4.0, CY: 0.315 };
// The phone: its screen, its body and the camera's distance (1 = the screen's width).
const TEL = { SW: 1, SH: 2.17, W: 1.096, H: 2.266, T: 0.128, R: 0.182, D: 5.2 };
export const SCREEN = { laptop: LAP.SH / LAP.SW, phone: TEL.SH / TEL.SW }; // height / width

const f = (n) => n.toFixed(5);

const SCENE_VS = `
  in vec3 aPos, aNormal; out vec3 vL, vN, vP;
  uniform mat4 uVP, uM;
  void main() { vL = aPos; vN = mat3(uM) * aNormal; vec4 w = uM * vec4(aPos, 1.0); vP = w.xyz; gl_Position = uVP * w; }`;

const BOX = 'float box(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }';

// The glass of a blank screen: near black, with a breath of the light above in its upper left. u: -1 to 1 over it.
const GLASS = `
  vec3 glass(vec2 u) {
    float s = smoothstep(1.7, -0.6, length(u - vec2(-0.75, 1.15)));
    return vec3(0.012, 0.030, 0.045) + vec3(0.10, 0.20, 0.25) * s * s * 0.55;
  }`;

const LAP_FS = `
  in vec3 vL, vN, vP; out vec4 o;
  uniform sampler2D uTex; uniform float uPart, uGlass, uFade; // uPart: 0 lid, 1 deck, 2 front edge, 3 the screen
  ${WATERLIGHT} ${BOX} ${GLASS}
  void main() {
    vec2 half_ = vec2(${f(LAP.SW / 2)}, ${f(LAP.SH / 2)});
    float px = fwidth(vL.x) * 0.8, d = box(vL.xy, half_, 0.028);
    if (uPart > 2.5) {
      float a = (1.0 - smoothstep(-px, px, d)) * uGlass * 0.97 * uFade;
      if (a < 0.004) discard;
      o = vec4(glass(vL.xy / half_) * a, a);
      return;
    }
    float k = ${f(LAP.D)} / (${f(LAP.D)} - vL.z);                                                 // where this point sits in the picture
    vec4 t = texture(uTex, vec2(0.5 + vL.x * k / ${f(LAP.FW)}, ${f(1 - LAP.CY)} + vL.y * k / ${f(LAP.FH)})); // premultiplied
    if (uPart < 0.5) t *= smoothstep(-px, px, d);                                                  // the screen's opening
    else if (uPart < 1.5) t.rgb *= 0.95 + 0.22 * waterlight(vec2(vL.x, vL.z * 1.2) * 1.5, 1.2) * smoothstep(0.02, 0.45, dot(t.rgb, vec3(0.3, 0.5, 0.2)));
    t *= uFade;
    if (t.a < 0.004) discard;
    o = t;
  }`;

const TEL_FS = `
  in vec3 vL, vN, vP; out vec4 o;
  uniform float uPart, uGlass, uFade, uIsle; uniform vec3 uEye; // uPart: 0 the metal, 1 the front
  const vec2 SOFT = vec2(-0.30, 0.52); ${WATERLIGHT} ${SILVER} ${BOX} ${GLASS}
  void main() {
    vec3 v = normalize(uEye - vP), n = normalize(vN), r = reflect(-v, n);
    if (uPart < 0.5) {
      float light = waterlight(vP.xy * 1.6, 0.0);
      vec3 c = mirror(r, 0.10 + min(0.7 * length(fwidth(n)), 0.4)) * (0.74 + 0.46 * light) + frosted(n) * 0.16;
      o = vec4(show(c), 1.0) * uFade;
      return;
    }
    vec2 half_ = vec2(${f(TEL.SW / 2)}, ${f(TEL.SH / 2)});
    float px = fwidth(vL.x) * 0.8;
    float d = box(vL.xy, half_, 0.135), isle = box(vL.xy - vec2(0.0, half_.y - 0.082), vec2(0.150, 0.043), 0.043);
    if (d < -2.0 * px && isle > 2.0 * px) { // nearly all of it is plain screen: quickly done
      float a = uGlass * 0.97 * uFade;
      if (a < 0.004) discard;
      o = vec4(glass(vL.xy / half_) * a, a);
      return;
    }
    float inside = 1.0 - smoothstep(-px, px, d), hole = (1.0 - smoothstep(-px, px, isle)) * uIsle;
    vec3 black = show(mirror(r, 0.05) * 0.018);
    float a = mix(1.0, uGlass * 0.97, inside * (1.0 - hole));
    vec3 c = mix(black, glass(vL.xy / half_), inside);
    c = mix(c, vec3(0.002, 0.004, 0.006), hole);
    a *= uFade;
    if (a < 0.004) discard;
    o = vec4(c * a, a);
  }`;

const HOOK_VS = `
  in vec3 aPos, aNormal; in vec2 aLook; in mat4 aM; out vec3 vN, vP; out vec2 vLook;
  uniform mat4 uVP;
  void main() { vLook = aLook; vN = mat3(aM) * aNormal; vec4 w = aM * vec4(aPos, 1.0); vP = w.xyz; gl_Position = uVP * w; }`;

const HOOK_FS = `
  in vec3 vN, vP; in vec2 vLook; out vec4 o; // vLook: how solid, how bright (under 1: how much of it the water lets through)
  uniform vec3 uEye; const vec2 SOFT = vec2(-0.36, 0.44); ${WATERLIGHT} ${SILVER}
  void main() {
    vec3 n = normalize(vN), v = normalize(uEye - vP), r = reflect(-v, n);
    float s = min(0.55 * length(fwidth(n)), 0.6); // how much the light changes across a pixel: a far hook's lights are at least as wide, so they don't sparkle
    float light = waterlight(vP.xy * 0.47, 0.0);
    vec3 c = mirror(r, 0.08 + s) * (0.80 + 0.45 * light) + frosted(n) * (0.22 + 0.16 * light);
    c = mix(vec3(0.006, 0.034, 0.062), c, min(vLook.y, 1.0)) * max(vLook.y, 1.0);                  // the further away, the more water in between
    o = vec4(show(c) * vLook.x, vLook.x);
  }`;

const LINE_VS = `
  in vec3 aPos; in vec2 aK; out vec2 vK; uniform mat4 uVP;
  void main() { vK = aK; gl_Position = uVP * vec4(aPos, 1.0); }`;
const LINE_FS = `
  in vec2 vK; out vec4 o; // vK: how bright, and -1 to 1 across the line
  void main() { float a = min(vK.x * (1.0 - abs(vK.y)) * 1.6, vK.x); o = vec4(vec3(0.62, 0.84, 0.92) * a, a); }`;

/* ------------------------------------------------------------------ shapes */

// A flat sheet with corners a, b, c, d (counter-clockwise), in 3D.
const sheet = (a, b, c, d) => ({ pos: new Float32Array([...a, ...b, ...c, ...d]), nor: new Float32Array(12), ix: [0, 1, 2, 0, 2, 3] });

function laptopParts() {
  const s = Math.sin(LAP.lean);
  const c = Math.cos(LAP.lean);
  // From the model (x right, y back, z up, the hinge at 0) to the screen's own axes (y up the screen, z towards us).
  const T = (x, y, z) => {
    const dy = y + 0.004 - LAP.SCY * s;
    const dz = z - 0.012 - LAP.SCY * c;
    return [x, dy * s + dz * c, -dy * c + dz * s];
  };
  const e = LAP.BW / 2 + 0.02; // a little wider than the laptop: the picture's own edge is the edge
  const low = -LAP.SCY + 0.004;
  const high = LAP.LH - LAP.SCY + 0.02;
  const under = -LAP.BT - 0.05;
  const [sw, sh] = [LAP.SW / 2, LAP.SH / 2];
  return [
    sheet([-e, low, 0], [e, low, 0], [e, high, 0], [-e, high, 0]),
    sheet(T(-e, -LAP.BD, 0), T(e, -LAP.BD, 0), T(e, 0.03, 0), T(-e, 0.03, 0)),
    sheet(T(-e, -LAP.BD, under), T(e, -LAP.BD, under), T(e, -LAP.BD, 0), T(-e, -LAP.BD, 0)),
    sheet([-sw, -sh, 0.001], [sw, -sh, 0.001], [sw, sh, 0.001], [-sw, sh, 0.001]),
  ];
}

// The outline of a phone: a rectangle with corners that curve in gently (superellipses). Points [x, y, nx, ny].
function outline(w, h, r, n = 14) {
  const out = [];
  [[1, 1], [-1, 1], [-1, -1], [1, -1]].forEach(([sx, sy], q) => {
    for (let i = 0; i <= n; i++) {
      const t = ((q % 2 ? n - i : i) / n) * (Math.PI / 2);
      const p = 2 / 2.5;
      const cx = Math.pow(Math.cos(t), p);
      const cy = Math.pow(Math.sin(t), p);
      const nx = Math.pow(cx, 1.5);
      const ny = Math.pow(cy, 1.5);
      const l = Math.hypot(nx, ny);
      out.push([sx * (w / 2 - r + r * cx), sy * (h / 2 - r + r * cy), (sx * nx) / l, (sy * ny) / l]);
    }
  });
  return out;
}

function phoneParts() {
  const pos = [];
  const nor = [];
  const ix = [];
  // The metal band: the outline drawn along the body's rounded edge, from the front glass round to the back.
  const band = (line, half, r, ox = 0, oy = 0) => {
    const prof = [];
    for (let i = 0; i <= 6; i++) prof.push([r * (1 - Math.sin((i / 6) * (Math.PI / 2))), half - r * (1 - Math.cos((i / 6) * (Math.PI / 2))), Math.sin((i / 6) * (Math.PI / 2))]);
    const all = prof.concat(prof.slice().reverse().map(([a, z, k]) => [a, -z, k]));
    const m = all.length;
    const first = pos.length / 3;
    line.forEach(([x, y, nx, ny], i) => {
      all.forEach(([inset, z, k], j) => {
        pos.push(ox + x - nx * inset, oy + y - ny * inset, z);
        const up = Math.sqrt(Math.max(0, 1 - k * k)) * (j < m / 2 ? 1 : -1);
        nor.push(nx * k, ny * k, up);
      });
      const a = first + i * m;
      const b = first + ((i + 1) % line.length) * m;
      for (let j = 0; j < m - 1; j++) ix.push(a + j, a + j + 1, b + j, b + j, a + j + 1, b + j + 1);
    });
    return first;
  };
  const r = 0.024;
  band(outline(TEL.W, TEL.H, TEL.R), TEL.T / 2, r);
  // the buttons: slim, on the two sides
  [[1, 0.30, 0.30], [-1, 0.52, 0.11], [-1, 0.30, 0.19], [-1, 0.06, 0.19]].forEach(([side, y, len]) => {
    const first = band(outline(0.022, len, 0.009, 4), 0.030, 0.006, side * (TEL.W / 2 + 0.004), y);
    const n = 5 * 4;
    const mid = pos.length / 3; // its flat front
    pos.push(side * (TEL.W / 2 + 0.004), y, 0.030);
    nor.push(0, 0, 1);
    for (let i = 0; i < n; i++) ix.push(mid, first + i * 14, first + ((i + 1) % n) * 14);
  });
  const metal = { pos: new Float32Array(pos), nor: new Float32Array(nor), ix };
  // the front glass
  const fp = [0, 0, TEL.T / 2];
  const line = outline(TEL.W - 2 * r, TEL.H - 2 * r, TEL.R - r);
  line.forEach(([x, y]) => fp.push(x, y, TEL.T / 2));
  const fx = [];
  line.forEach((_, i) => fx.push(0, i + 1, ((i + 1) % line.length) + 1));
  const fn = new Float32Array(fp.length);
  for (let i = 2; i < fn.length; i += 3) fn[i] = 1;
  return [metal, { pos: new Float32Array(fp), nor: fn, ix: fx }];
}

// A fish hook, hanging from its eye at 0,0: the eye, the shank, the bend, the point and its barb.
function hookShape() {
  const w = 0.030;
  const bend = 0.27;
  const eye = [];
  const body = [];
  for (let i = 0; i <= 20; i++) {
    const a = -Math.PI / 2 + (i / 20) * Math.PI * 1.92;
    eye.push([0.062 * Math.cos(a), -0.02 + 0.062 * Math.sin(a), w * 0.72]);
  }
  for (let i = 0; i <= 10; i++) body.push([0, -0.08 - (i / 10) * 0.90, w]);
  for (let i = 1; i <= 26; i++) {
    const a = Math.PI + (i / 26) * Math.PI * 1.04;
    body.push([bend + bend * Math.cos(a), -0.98 + bend * 1.06 * Math.sin(a), w * (1 + 0.12 * Math.sin((i / 26) * Math.PI))]);
  }
  const e = body[body.length - 1];
  for (let i = 1; i <= 12; i++) {
    const u = i / 12;
    body.push([e[0] - 0.055 * u * u, e[1] + 0.30 * u, w * (u < 0.35 ? 1 : Math.max(0.02, 1 - (u - 0.35) / 0.65))]);
  }
  const t = body[body.length - 6];
  const barb = [[t[0] + 0.004, t[1] + 0.02, w * 0.55], [t[0] - 0.030, t[1] - 0.045, w * 0.34], [t[0] - 0.060, t[1] - 0.105, w * 0.03]];
  const pos = [];
  const nor = [];
  const ix = [];
  const M = 12;
  [[eye, 1], [body, 0.85], [barb, 1]].forEach(([line, flat]) => {
    const first = pos.length / 3;
    line.forEach((p, i) => {
      const a = line[Math.max(0, i - 1)];
      const b = line[Math.min(line.length - 1, i + 1)];
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const nx = -(b[1] - a[1]) / l;
      const ny = (b[0] - a[0]) / l;
      for (let k = 0; k < M; k++) {
        const c = Math.cos((k / M) * Math.PI * 2);
        const s = Math.sin((k / M) * Math.PI * 2);
        pos.push(p[0] + nx * c * p[2], p[1] + ny * c * p[2], s * p[2] * flat);
        const m = Math.hypot(c, s / flat);
        nor.push((nx * c) / m, (ny * c) / m, s / flat / m);
      }
      if (!i) return;
      for (let k = 0; k < M; k++) {
        const q = first + (i - 1) * M + k;
        const q2 = first + (i - 1) * M + ((k + 1) % M);
        ix.push(q, q2, q + M, q2, q2 + M, q + M);
      }
    });
  });
  return { pos: new Float32Array(pos), nor: new Float32Array(nor), ix };
}

/* Where the hooks hang: x, y: their eye on the screen (0 to 1); z: how near (units of the scene, + is in front of the
   screen); s: size; ry: how far turned (0: open to the right, 3.1: to the left); at: when each comes down (0 to 0.45);
   dir: which way it swings and falls; win: a winner, which stays when the others are cut. The steps' text stays free:
   beside the laptop they hang on both sides of it, on phones above the title and down the two edges, most of them in
   front of the phone, where they stand out against its black glass. */
const HOOKS = {
  laptop: [
    { x: 0.070, y: 0.34, z: 1.5, s: 1.05, ry: 0.5, at: 0.10, dir: 1 }, { x: 0.185, y: 0.70, z: -2.2, s: 0.95, ry: -0.6, at: 0.22, dir: -1 },
    { x: 0.150, y: 0.16, z: -4.5, s: 1, ry: 0.9, at: 0.05, dir: 1 }, { x: 0.022, y: 0.74, z: -3.2, s: 1, ry: 2.5, at: 0.32, dir: 1 },
    { x: 0.838, y: 0.40, z: 1.3, s: 1.0, ry: -0.35, at: 0.16, dir: -1, win: 1 }, { x: 0.925, y: 0.64, z: -1.2, s: 1.0, ry: 0.6, at: 0.02, dir: 1 },
    { x: 0.968, y: 0.22, z: 0.7, s: 1.05, ry: 2.8, at: 0.28, dir: -1 }, { x: 0.888, y: 0.13, z: -5.5, s: 1, ry: -0.7, at: 0.12, dir: 1 },
    { x: 0.800, y: 0.80, z: -5, s: 1, ry: 0.5, at: 0.42, dir: -1 }, { x: 0.990, y: 0.80, z: -3.4, s: 1, ry: 0.4, at: 0.20, dir: 1, win: 1 },
    { x: 0.105, y: 0.52, z: -6.5, s: 1, ry: 0.8, at: 0.40, dir: -1 }, { x: 0.245, y: 0.085, z: -6, s: 1, ry: -0.4, at: 0.18, dir: 1 },
    { x: 0.765, y: 0.07, z: -6.5, s: 1, ry: 0.35, at: 0.30, dir: -1 }, { x: 0.044, y: 0.10, z: -1.6, s: 0.9, ry: -0.9, at: 0.08, dir: -1, win: 1 },
  ],
  phone: [
    { x: 0.185, y: -0.004, z: 0.60, s: 0.42, ry: 0.35, at: 0.05, dir: 1, win: 1 }, { x: 0.500, y: -0.035, z: 0.35, s: 0.36, ry: -0.5, at: 0.22, dir: -1 },
    { x: 0.800, y: -0.010, z: 0.85, s: 0.44, ry: 2.75, at: 0.12, dir: 1 }, { x: 0.968, y: 0.470, z: 0.70, s: 0.56, ry: 2.8, at: 0.02, dir: -1, win: 1 },
    { x: 0.028, y: 0.448, z: 0.50, s: 0.48, ry: 0.5, at: 0.16, dir: 1 }, { x: 0.450, y: 0.795, z: -0.80, s: 0.42, ry: -0.45, at: 0.30, dir: -1, win: 1 },
    { x: 0.900, y: 0.780, z: -1.0, s: 0.42, ry: 0.5, at: 0.38, dir: 1 }, { x: 0.140, y: 0.800, z: -1.5, s: 0.46, ry: 2.6, at: 0.26, dir: 1 },
    { x: 0.045, y: 0.075, z: -1.2, s: 0.42, ry: 0.8, at: 0.42, dir: -1 },
  ],
};

/* ------------------------------------------------------------------ the scene */

// kind: 'laptop' or 'phone'; image: the laptop's picture (laptop only); caustic: the water's light; turn: awaited before
// each piece of work that could hold up a frame (site.js).
export async function createDevice(canvas, { kind, image, caustic, lost, turn }) {
  await turn();
  const gl = open(canvas);
  if (!gl) throw new Error('no WebGL 2');
  let gone = false;
  onLost(canvas, () => {
    gone = true;
    if (lost) lost();
  });
  const lap = kind === 'laptop';
  const DIST = lap ? LAP.D : TEL.D;
  const attrs = ['aPos', 'aNormal'];
  const bodyP = program(gl, SCENE_VS, lap ? LAP_FS : TEL_FS, attrs);
  const hookP = program(gl, HOOK_VS, HOOK_FS, ['aPos', 'aNormal', 'aLook', 'aM']);
  const lineP = program(gl, LINE_VS, LINE_FS, ['aPos', 'aK']);
  await turn();
  const parts = (lap ? laptopParts() : phoneParts()).map((s) => mesh(gl, [[0, 3, s.pos], [1, 3, s.nor]], s.ix));

  const plan = HOOKS[kind].slice().sort((a, b) => (b.win || 0) - (a.win || 0)); // the winners first: the others fade out in front of them
  const H = plan.length;
  const place16 = new Float32Array(H * 16);
  const looks = new Float32Array(H * 2);
  const h = hookShape();
  const hooks = mesh(gl, [[0, 3, h.pos], [1, 3, h.nor], [2, 2, looks, true], [3, 16, place16, true]], h.ix);
  const lp = new Float32Array(H * 12);
  const lk = new Float32Array(H * 8);
  const li = [];
  for (let i = 0; i < H; i++) li.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 1, i * 4 + 3, i * 4 + 2);
  const lines = mesh(gl, [[0, 3, lp, false], [1, 2, lk, false]], li);

  await turn();
  const uCau = texture(gl, caustic, { repeat: 2, aniso: 4 });
  if (lap) await turn();
  const uTex = lap ? texture(gl, image, { premultiply: true }) : null;
  await ready(gl, [bodyP, hookP, lineP]);
  gl.enable(gl.DEPTH_TEST);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.clearColor(0, 0, 0, 0);

  const cl = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
  const uM = new Float32Array(16);
  let V = null;

  // Each hook's place: it comes down on its line (hook 0 to 1); later the losers' lines are cut and they sink, while the
  // winners come nearer and brighten (1 to 2); at the end those are pulled up, out of the picture (up 0 to 1).
  function hang({ z, cx, cy, hook, time, up }) {
    const eye = DIST / z;
    plan.forEach((p, i) => {
      const k = (eye - p.z) / DIST / V.px; // the size of a pixel at this depth
      const x = (p.x * V.w - cx) * k;
      const y0 = (cy - p.y * V.h) * k;
      const top = (cy + 40) * k;
      const long = 2.1 * p.s;
      const down = 1 - Math.pow(1 - cl((hook - p.at) / 0.55), 3);
      const y = y0 + Math.max(1 - down, up * up * up) * (top - y0 + long * 1.2);
      const cut = p.win ? 0 : cl((hook - 1.12 - p.at * 0.75) / 0.42);
      const win = p.win ? cl((hook - 1.35) / 0.5) : 0;
      const sway = Math.sin(time * 0.7 + i * 1.9) * 0.035 + Math.sin(time * 0.43 + i) * 0.02;
      const far = (eye - p.z) / DIST;
      const haze = Math.min(1, Math.max(0.16, 1 - (far - 0.85) / 0.9));
      const hx = x + Math.sin(sway) * long + cut * cut * p.dir * 0.5 * p.s;
      const hy = y - cut * cut * (V.h * 0.72) * k;
      const solid = (1 - cl((cut - 0.35) / 0.65)) * cl(down * 3);
      place(place16, i * 16, [hx, hy, p.z], cut * 0.9 * p.dir, p.ry + 0.32 * Math.sin(time * 0.21 + i * 2.3) + cut * 1.6, sway + cut * 2.2 * p.dir, solid > 0.004 ? p.s * (1 + 0.16 * win) : 0); // 0: a gone hook must not hide one behind it
      looks[i * 2] = solid;
      looks[i * 2 + 1] = haze * (1 + 0.3 * win) * (1 - 0.55 * (p.win ? 0 : cl((hook - 1) / 0.3)));
      // its line: about a pixel wide at any depth; a cut line springs back up
      const wide = (lap ? 1.15 : 1.4) * k;
      const end = top + 0.4;
      const from = cut > 0 ? y + (end - y) * Math.min(1, cut * 2.2) + 0.02 : hy + 0.02 * p.s;
      const xb = cut > 0 ? x : hx;
      const on = haze * (lap ? 0.55 : 0.7) * (1 + 0.4 * win) * (1 - cl((cut - 0.3) / 0.5));
      lp.set([xb - wide, from, p.z, xb + wide, from, p.z, x - wide, end, p.z, x + wide, end, p.z], i * 12);
      lk.set([on, -1, on, 1, on, -1, on, 1], i * 8);
    });
    update(gl, hooks.buffers[2], looks);
    update(gl, hooks.buffers[3], place16);
    update(gl, lines.buffers[0], lp);
    update(gl, lines.buffers[1], lk);
  }

  return {
    // w, h: the canvas in CSS pixels; sw: how wide the device's screen is at rest
    size(w, ht, dpr, sw) {
      V = { w, h: ht, px: sw / (lap ? LAP.SW : TEL.SW) };
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(ht * dpr);
      gl.viewport(0, 0, canvas.width, canvas.height);
    },
    // one frame with everything in it, unseen, so that nothing has to be got ready when the hooks come down
    warm() {
      if (gone || !V) return;
      this.draw({ z: 1, cx: V.w / 2, cy: V.h / 2, glass: 1, hook: 1 });
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.flush();
    },
    // out of sight: let go of the canvas's memory (size() brings it back)
    rest() { canvas.width = canvas.height = 1; },
    /* z: how near the view is (1 at rest); cx, cy: where the screen's middle is, in CSS pixels; glass: the screen, clear (0)
       to blank (1); yaw, pitch: how far the device is turned; hook: 0 none, 1 all hanging, 2 only the winners left;
       up: these pulled up (1: gone); time in seconds */
    draw({ z, cx, cy, glass, yaw = 0, pitch = 0, hook = 0, up = 0, time = 0 }) {
      if (gone || !V) return;
      const eye = [0, 0, (lap ? 0 : TEL.T / 2) + DIST / z];
      const uVP = mul(project(2 * Math.atan(V.h / 2 / (V.px * DIST)), V.w, V.h, 0.05, 80, cx - V.w / 2, cy - V.h / 2), look(eye, [0, 0, 0]));
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      place(uM, 0, [0, 0, 0], pitch, yaw, 0);
      // How much of the page the phone's screen still leaves free: at 1 it fills it, and its camera hole has faded away.
      const free = Math.max(V.w, V.h / SCREEN.phone) / (V.px * TEL.SW * z);
      const uIsle = cl((free - 1.03) / 0.09);
      use(gl, bodyP, { uVP, uM, uEye: eye, uT: time % 4000, uGlass: glass, uFade: 1, uIsle, uCau, uTex });
      parts.forEach((m, i) => {
        bodyP.set.uPart(i);
        gl.depthMask(i < parts.length - 1 || glass > 0.5); // a clear screen hides nothing behind it
        gl.bindVertexArray(m.vao);
        gl.drawElements(gl.TRIANGLES, m.n, gl.UNSIGNED_INT, 0);
      });
      gl.depthMask(true);
      if (hook <= 0.001 || up >= 1) return;
      hang({ z, cx, cy, hook, time, up });
      gl.depthMask(false);
      use(gl, lineP, { uVP });
      gl.bindVertexArray(lines.vao);
      gl.drawElements(gl.TRIANGLES, lines.n, gl.UNSIGNED_INT, 0);
      gl.depthMask(true);
      use(gl, hookP, { uVP, uEye: eye, uCau, uT: time % 4000 });
      gl.enable(gl.CULL_FACE); // only their near sides, so a fading hook doesn't show its inside
      gl.bindVertexArray(hooks.vao);
      gl.drawElementsInstanced(gl.TRIANGLES, hooks.n, gl.UNSIGNED_INT, 0, H);
      gl.disable(gl.CULL_FACE);
    },
  };
}
