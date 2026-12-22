/* Iceberg Media: the ads reel (WebGL 2, no library): a loop of see-through 35mm film standing in the water, with the
   sample ads as its frames. The film has the real thing's proportions: picture, perforations, edge print.
   site.js turns it (drag, arrows, keys) and says where it sits; this file draws it. */
import { look, mesh, mul, noise, onLost, open, program, project, ready, texture, use } from './core.js';

// 35mm film, in units of the picture's height (24 mm = 1): half its width, the perforations' pitch, the gap between ads.
export const FILM = { half: 0.729, pitch: 0.198, gap: 0.055 };

const VS = `
  in vec2 aPos;                     // x: -1 to 1 round the loop, y: across the film
  out vec2 vF; out vec3 vN, vP;
  uniform mat4 uVP; uniform float uR, uT;
  void main() {
    float a = aPos.x * 3.14159265, y = aPos.y;
    // film is never quite flat: it cups across its width, and here it sways a little in the water
    float w1 = a * 5.0 + 0.7 + uT * 0.35, w2 = a * 11.0 + y * 1.3 - uT * 0.5;
    float r = uR + 0.030 * (1.0 - (y * y) / 0.53) + 0.018 * sin(w1) + 0.010 * sin(w2);
    float dy = -0.060 * y / 0.53, da = (0.090 * cos(w1) + 0.110 * cos(w2)) / uR;
    vF = vec2(a * uR, y);
    vN = vec3(sin(a), 0.0, cos(a)) - dy * vec3(0.0, 1.0, 0.0) - da * vec3(cos(a), 0.0, -sin(a));
    vP = vec3(r * sin(a), y, r * cos(a) - uR);
    gl_Position = uVP * vec4(vP, 1.0);
  }`;

const FS = (n) => `
  in vec2 vF; in vec3 vN, vP; out vec4 o;
  uniform float uPos, uSet, uT, uFar, uFog0, uFog1;
  uniform float uRun;               // how far the film ran while this picture was taken (0: it stands still)
  uniform vec3 uEye;
  uniform vec2 uAd[${n}];           // each ad: where it starts along the film, and how wide it is
  uniform sampler2D uTex[${n}];
  uniform sampler2D uEdge, uNoise;
  const float HALF = ${FILM.half}, PITCH = ${FILM.pitch};
  float box(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
  // What the film's gloss mirrors: the bright surface above, long windows of light, dark water below.
  vec3 around(vec3 d) {
    vec3 c = mix(vec3(0.004, 0.012, 0.020), vec3(0.020, 0.070, 0.100), smoothstep(-0.5, 0.35, d.y));
    c += vec3(0.30, 0.62, 0.72) * smoothstep(0.30, 0.95, d.y) * 1.4;
    float az = atan(d.x, d.z);
    float win = smoothstep(0.09, 0.0, abs(az + 0.58) - 0.07) + 0.5 * smoothstep(0.03, 0.0, abs(az + 0.36) - 0.012)
      + 0.7 * smoothstep(0.05, 0.0, abs(az - 0.80) - 0.03) + 0.25 * smoothstep(0.35, 0.0, abs(az - 0.20));
    return c + vec3(0.62, 0.88, 0.97) * win * smoothstep(-0.65, 0.35, d.y) * 0.95;
  }
  vec3 ad(int i, vec2 uv, vec2 dx, vec2 dy) {
    ${Array.from({ length: n }, (_, i) => `if (i == ${i}) return textureGrad(uTex[${i}], uv, dx, dy).rgb;`).join('\n    ')}
    return vec3(0.0);
  }
  void main() {
    float s0 = vF.x + uPos, y = vF.y;                                             // the place on the film
    vec2 ds = vec2(dFdx(vF.x), dFdy(vF.x)), dv = vec2(dFdx(y), dFdy(y));
    float px = max(length(vec2(ds.x, dv.x)), length(vec2(ds.y, dv.y))) * 0.75;    // the size of a pixel there
    float soft = px + uFar * 0.012;
    float ev = clamp((abs(y) - 0.6485) / 0.0805, 0.0, 1.0), on = step(0.652, abs(y)), row = y > 0.0 ? 0.5 + 0.5 * ev : 0.5 - 0.5 * ev;

    // The film at one moment or, while it runs, at five moments one after the other, each smeared as far as the next
    // (and a quarter of that across, which keeps it cheap).
    int shots = uRun == 0.0 ? 1 : 5;
    float smear = abs(uRun) / 5.0, along = (ds.x < 0.0 ? -1.0 : 1.0) * max(abs(ds.x), smear);
    float across = (dv.y < 0.0 ? -1.0 : 1.0) * max(abs(dv.y), smear * 0.25);
    vec2 ex = vec2(along / uSet, dv.x * 6.2), ey = vec2(ds.y / uSet, across * 6.2);
    float hole = 0.0, lip = 0.0, inAd = 0.0, print = 0.0;
    vec3 pic = vec3(0.0);
    for (int k = 0; k < shots; k++) {
      float s = s0 + (float(k) + 0.5 - 0.5 * float(shots)) * uRun / 5.0;

      // the perforations; their punched edges catch the light from above
      vec2 hp = vec2((fract(s / PITCH) - 0.5) * PITCH, abs(y) - 0.5875);
      float ph = box(hp, vec2(0.0412, 0.0582), 0.020), h = smoothstep(-soft, soft, ph);
      hole += h;
      lip += smoothstep(0.009 + px, 0.0, abs(ph - 0.003)) * h * (0.35 + 0.65 * smoothstep(0.02, -0.055, hp.y * sign(y)));

      // the ads
      float ls = mod(s, uSet);
      for (int i = 0; i < ${n}; i++) {
        float x = ls - uAd[i].x, w = uAd[i].y;
        if (x > -0.01 && x < w + 0.01) {
          float a = 1.0 - smoothstep(-soft, soft, box(vec2(x - w * 0.5, y), vec2(w * 0.5, 0.5), 0.014));
          inAd += a;
          pic += a * ad(i, vec2(x / w, y + 0.5), vec2(along / w, dv.x), vec2(ds.y / w, across));
        }
      }

      print += textureGrad(uEdge, vec2(s / uSet, row), ex, ey).r * on;             // the edge print, exposed in amber
    }
    float halo = textureGrad(uEdge, vec2(s0 / uSet, row), ex * 12.0, ey * 12.0).r * on; // and its glow in the emulsion
    pic /= max(inAd, 1e-3);
    float shot = 1.0 / float(shots);
    hole *= shot; lip *= shot; inAd *= shot; print *= shot;
    pic = pow(pic, vec3(2.2));

    // the film's gloss, a little wavy
    vec3 n = normalize(vN) * (uFar > 0.5 ? -1.0 : 1.0), v = normalize(uEye - vP);
    vec2 wob = texture(uNoise, vec2(s0 * 0.11, y * 0.16)).rg - 0.5;
    n = normalize(n + vec3(wob.x * 0.10, wob.y * 0.16, 0.0));
    vec3 gloss = around(reflect(-v, n)) * (0.045 + 0.955 * pow(1.0 - clamp(dot(n, v), 0.0, 1.0), 5.0)) * 3.4;

    // light through the water, moving softly over everything
    float ca = texture(uNoise, vec2(vP.x * 0.10 + uT * 0.012, vP.y * 0.10 - uT * 0.008)).b
      * texture(uNoise, vec2(vP.x * 0.17 - uT * 0.010, vP.y * 0.17 + uT * 0.011)).a;
    ca = smoothstep(0.10, 0.55, ca);

    vec3 col = vec3(0.004, 0.012, 0.019) * (0.6 + 1.2 * ca) + gloss;              // the clear, dark film
    col += (vec3(1.0, 0.47, 0.10) * print + vec3(1.0, 0.30, 0.05) * halo * 0.22) * 0.95 * (0.7 + 0.5 * ca);
    col += vec3(0.30, 0.52, 0.60) * (lip * 0.42 + smoothstep(HALF - 0.010, HALF, abs(y)) * 0.35) * (0.4 + 0.8 * ca);
    float al = max(0.74, print * 0.95);
    col = mix(col, pic * (0.93 + 0.16 * ca) + gloss * 0.55, inAd);
    al = mix(al, 1.0, inAd);

    float fog = smoothstep(uFog0, uFog1, length(uEye - vP));
    col = mix(col, vec3(0.010, 0.050, 0.075), fog * 0.6) * mix(1.0, 0.36, uFar);
    al *= mix(1.0, 0.55, uFar) * (1.0 - fog) * hole;
    col = col / (1.0 + max(col - 0.85, 0.0));                                     // a soft shoulder, then sRGB
    o = vec4(pow(max(col, 0.0), vec3(1.0 / 2.2)) * al, al);
  }`;

// The edge print of one round of the ads: the name, the frame numbers and half numbers, bar codes.
function edgePrint(frames, set, font, W) {
  const H = 256;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d');
  g.fillStyle = '#000';
  g.fillRect(0, 0, W, H);
  g.fillStyle = '#fff';
  const X = (s) => (s / set) * W;
  const row = H / 2;
  // The canvas squeezes the film's length into its width; the letters are squeezed along with it.
  const tall = row * 0.6;
  const squeeze = (W / set) / (row / 0.0805);
  const text = (t, s, r) => {
    g.save();
    g.translate(X(s), r * row + row * 0.7);
    g.scale(squeeze, 1);
    g.font = '600 ' + tall + 'px ' + font;
    g.fillText(t, 0, 0);
    g.restore();
  };
  frames.forEach((f, i) => {
    text('ICEBERG MEDIA', f.x + 0.02, 0);
    text(String(i + 1), f.x + 0.03, 1);
    g.beginPath();
    g.moveTo(X(f.x + 0.115), row * 1.3);
    g.lineTo(X(f.x + 0.142), row * 1.5);
    g.lineTo(X(f.x + 0.115), row * 1.7);
    g.closePath();
    g.fill();
    text(i + 1 + 'A', f.x + f.w * 0.5 + 0.02, 1);
    let x = f.x + f.w * 0.5 + 0.15;
    let sd = 17 + i * 31;
    for (let k = 0; k < 13; k++) {
      sd = (sd * 16807) % 2147483647;
      const w = sd % 2 ? 0.0044 : 0.0092;
      g.fillRect(X(x), row * 1.3, X(w), row * 0.4);
      x += w + ((sd >> 3) % 2 ? 0.0044 : 0.0092);
    }
  });
  return c;
}

// ads: [{ img, ratio }] (at most 12), font: a loaded font family for the edge print; turn: awaited before each piece of
// work that could hold up a frame (site.js).
export async function createReel(canvas, { ads, font, lost, turn }) {
  await turn();
  const gl = open(canvas);
  if (!gl) throw new Error('no WebGL 2');
  let gone = false;
  onLost(canvas, () => {
    gone = true;
    if (lost) lost();
  });
  const frames = [];
  let at = FILM.gap / 2;
  ads.forEach((a) => {
    frames.push({ x: at, w: a.ratio });
    at += a.ratio + FILM.gap;
  });
  const set = at - FILM.gap / 2; // one round of the ads

  const prog = program(gl, VS, FS(ads.length), ['aPos']);
  await turn();
  const nx = 300;
  const ny = 10;
  const pos = [];
  const ix = [];
  for (let i = 0; i <= nx; i++) for (let j = 0; j <= ny; j++) pos.push((i / nx) * 2 - 1, (j / ny) * 2 * FILM.half - FILM.half);
  for (let i = 0; i < nx; i++) {
    for (let j = 0; j < ny; j++) {
      const a = i * (ny + 1) + j;
      const b = a + ny + 1;
      ix.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const band = mesh(gl, [[0, 2, new Float32Array(pos)]], ix);
  await turn();
  const uNoise = texture(gl, noise(128, 7), { repeat: 2, aniso: 1 });
  await turn();
  const uEdge = texture(gl, edgePrint(frames, set, font, Math.min(4096, gl.getParameter(gl.MAX_TEXTURE_SIZE))), { repeat: 1 });
  const uTex = [];
  for (const a of ads) {
    await turn();
    uTex.push(texture(gl, a.img));
  }
  await ready(gl, [prog]);
  gl.enable(gl.CULL_FACE);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.clearColor(0, 0, 0, 0);

  const u = { uSet: set, uAd: new Float32Array(frames.flatMap((f) => [f.x, f.w])), uTex, uEdge, uNoise };
  let V = null;
  return {
    set,
    frames,
    /* w, h: the canvas in CSS pixels. unit: an ad's height in pixels at the front; cy: where the front ad's middle sits;
       d: the camera's distance (in ad heights); tilt, roll: how it looks down and leans; reach: 1 puts the loop's two
       turning points right at the sides of the canvas. */
    size(w, h, dpr, view) {
      V = Object.assign({ w, h, d: 3.2, tilt: 0.2, roll: 0.05, reach: 1.04, minR: 1.7 }, view);
      const X = (w / 2 / V.unit) * V.reach;
      const R = Math.max(V.minR, (X * X + X * Math.sqrt(X * X + V.d * V.d)) / V.d);
      V.R = (Math.ceil((2 * Math.PI * R) / set) * set) / (2 * Math.PI); // a whole number of rounds, so its back has no seam
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      gl.viewport(0, 0, canvas.width, canvas.height);
      const eye = [0, Math.sin(V.tilt) * V.d, Math.cos(V.tilt) * V.d];
      u.uEye = eye;
      u.uVP = V.vp = mul(
        project(2 * Math.atan(h / 2 / (V.unit * V.d)), w, h, 0.05, 60, 0, V.cy - h / 2),
        look(eye, [0, 0, 0], [Math.sin(V.roll), Math.cos(V.roll), 0]),
      );
      u.uR = V.R;
      u.uFog0 = V.d + V.R * 0.42;
      u.uFog1 = V.d + V.R * 1.5;
    },
    // one frame, unseen, so that everything it takes is there before the film comes up
    warm() {
      this.draw(0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.flush();
    },
    // out of sight: let go of the canvas's memory (size() brings it back)
    rest() { canvas.width = canvas.height = 1; },
    // How far along the film from the front the point under x is, in ad heights (null: beside the film).
    under(x, y) {
      let best = null;
      for (let a = -1.5; a <= 1.5; a += 0.01) {
        const p = [V.R * Math.sin(a), 0, V.R * Math.cos(a) - V.R];
        const m = V.vp;
        const w = m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15];
        const px = (0.5 + (0.5 * (m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12])) / w) * V.w;
        const py = (0.5 - (0.5 * (m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13])) / w) * V.h;
        const k = (V.unit * V.d) / w; // an ad's height in pixels there
        if (Math.abs(py - y) > 0.55 * k) continue;
        const d = Math.abs(px - x);
        if (!best || d < best.d) best = { d, s: a * V.R };
      }
      return best && best.d < 0.05 * V.w ? best.s : null;
    },
    // pos: the place on the film that faces us, in ad heights; time in seconds; run: how far the film ran while this
    // picture was taken (its blur)
    draw(pos, time, run = 0) {
      if (gone || !V) return;
      gl.clear(gl.COLOR_BUFFER_BIT);
      u.uPos = ((pos % set) + set) % set;
      u.uRun = Math.abs(run) < 0.004 ? 0 : Math.max(-0.12, Math.min(0.12, run));
      u.uT = time % 4000;
      use(gl, prog, u);
      gl.bindVertexArray(band.vao);
      gl.cullFace(gl.FRONT); // the far side of the loop first, seen from inside
      prog.set.uFar(1);
      gl.drawElements(gl.TRIANGLES, band.n, gl.UNSIGNED_INT, 0);
      gl.cullFace(gl.BACK);
      prog.set.uFar(0);
      gl.drawElements(gl.TRIANGLES, band.n, gl.UNSIGNED_INT, 0);
    },
  };
}
