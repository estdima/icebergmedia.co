/* Iceberg Media: the silver guarantee coin (WebGL 2, no library).
   Its two faces are relief maps struck by tools/coin-relief.py (assets/img/coin-*.webp: for each face the slope across,
   the slope up, and where the silver is frosted). The light is worked out here, as on a proof coin: the field is a
   mirror with fine rays struck into it, the raised parts are frosted, and light from moving water runs over both.
   Where the coin sits on the page and how big it is there is up to site.js; this file turns, tilts and lights it. */
import { SILVER, WATERLIGHT, look, mesh, mul, onLost, open, place, program, project, ready, texture, use } from './core.js';

const FIELD = 0.066; // the field's height above the middle of the coin (the coin's radius is 1)
const INNER = 0.892; // where the field ends and the rim begins
const FOV = (24 * Math.PI) / 180;
export const SPARE = 1.18; // the canvas is this much bigger than the coin, so a tilted coin isn't cut off

const VS = `
  in vec3 aPos, aNormal; in float aPart;
  out vec3 vL, vN, vP; flat out float vPart;
  uniform mat4 uVP, uM;
  void main() {
    vL = aPos; vPart = aPart;
    vec4 w = uM * vec4(aPos, 1.0);
    vP = w.xyz; vN = mat3(uM) * aNormal;
    gl_Position = uVP * w;
  }`;

const FS = `
  in vec3 vL, vN, vP; flat in float vPart; out vec4 o; // vPart: 0 front, 1 back, 2 rim, 3 milled edge
  uniform sampler2D uMap; uniform mat4 uM; uniform vec3 uEye;
  vec2 SOFT = vec2(-0.04, 0.86);
  ${WATERLIGHT} ${SILVER}
  vec2 cell(vec2 p, float i) { return vec2(p.x, (5.0 - i + p.y) / 6.0); }
  void main() {
    mat3 turn = mat3(uM);
    vec3 v = normalize(uEye - vP), n = normalize(vN), col;
    float light = waterlight(vP.xy * 1.15, 0.0);
    if (vPart < 1.5) {
      bool back = vPart > 0.5;
      vec3 side = back ? vec3(-1.0, 1.0, -1.0) : vec3(1.0);
      vec2 p = vL.xy * side.xy, q = p / 1.8 + 0.5;
      float t = back ? 3.0 : 0.0, r = length(p);
      vec3 m = vec3(texture(uMap, cell(q, t)).r, texture(uMap, cell(q, t + 1.0)).r, texture(uMap, cell(q, t + 2.0)).r);
      float around = texture(uMap, cell(q, t + 2.0), 3.6).r; // how near the relief is: a little shade at its foot
      vec2 slope = (m.xy * 255.0 - 127.5) / 127.5;
      float wide = min(0.7 * length(fwidth(slope)), 0.5); // how much the reflection changes across a pixel: it is blurred by as much, so fine edges don't sparkle
      float frost = m.z, plain = 1.0 - smoothstep(0.02, 0.25, max(frost, length(slope) * 1.6));
      vec2 dome = p * 0.105; // struck coins are never quite flat
      vec2 grain = (vec2(hash(floor(gl_FragCoord.xy)), hash(floor(gl_FragCoord.yx) + 7.0)) - 0.5) * 0.10 * frost;
      vec3 wn = normalize(turn * (side * normalize(vec3(slope + dome + grain, sqrt(max(1.0 - dot(slope, slope), 0.02))))));
      vec3 mir;
      // The rays struck into the field draw its reflection out across them, so the light fans round their centre: the
      // middle of the coin on the front, the peak's foot on the back (only above its water line).
      vec2 pr = p - (back ? vec2(0.0, -0.20) : vec2(0.0));
      vec2 across = vec2(-pr.y, pr.x) / max(length(pr), 1e-3);
      float ray = plain * smoothstep(0.636, 0.628, r) * (back ? smoothstep(-0.215, -0.195, p.y) : 1.0);
      if (ray > 0.01) {
        mir = vec3(0.0);
        for (int i = 0; i < 7; i++) {
          vec3 l = normalize(vec3(slope + dome + across * (float(i) / 6.0 - 0.5) * 0.60, 1.0));
          mir += mirror(reflect(-v, normalize(turn * (side * l))), 0.09);
        }
        mir /= 7.0;
        mir *= mix(0.74, 1.8, smoothstep(0.09, 0.42, mir.g)) * (1.0 - 0.30 * smoothstep(0.35, 0.8, mir.g)); // struck silver: the fans of light stand out from a dark mirror
        float a = atan(pr.y, pr.x) * 120.0;
        mir *= 1.0 + 0.30 * sin(a) * (1.0 - smoothstep(0.8, 2.4, fwidth(a))) * smoothstep(0.05, 0.3, length(pr));
        mir = mix(mirror(reflect(-v, wn), 0.03 + wide), mir, ray);
      } else mir = mirror(reflect(-v, wn), 0.03 + max(wide, 0.30 * frost));
      // turned so far that the field flashes, the frosted parts look darker than it
      float flash = smoothstep(0.16, 0.50, mirror(reflect(-v, normalize(turn * vec3(0.0, 0.0, side.z))), 0.25).g);
      vec3 fro = frosted(wn) * (0.70 + 0.66 * light) * (1.0 - 0.42 * flash) + mirror(reflect(-v, wn), 0.42) * 0.16;
      col = mix(mir * (0.80 + 0.35 * light), fro, frost);
      col *= 1.0 - 0.50 * clamp(around - frost, 0.0, 1.0);
      col *= 1.0 - 0.45 * smoothstep(0.866, ${INNER}, r); // the rim's shade
    } else if (vPart < 2.5) {
      SOFT = vec2(-0.34, 0.50); // the polished rim catches more of the light
      float wide = min(0.8 * length(fwidth(n)), 0.5);
      col = mirror(reflect(-v, n), 0.035 + wide) * (0.82 + 0.35 * light) + frosted(n) * 0.07;
    } else {
      SOFT = vec2(-0.30, 0.52);
      float a = atan(vL.y, vL.x) * 168.0, w = 1.0 - smoothstep(0.7, 2.6, fwidth(a)), s = sin(a);
      vec3 along = normalize(turn * vec3(-vL.y, vL.x, 0.0));
      vec3 c1 = mirror(reflect(-v, normalize(n + along * 0.75)), 0.16), c2 = mirror(reflect(-v, normalize(n - along * 0.75)), 0.16), c3 = mirror(reflect(-v, n), 0.10);
      col = mix((c1 + c2 + c3) / 3.0, s > 0.0 ? mix(c3, c1, s) : mix(c3, c2, -s), w);
      col *= (0.62 + 0.38 * mix(0.6, cos(a) * 0.5 + 0.5, w)) * (0.85 + 0.3 * light);
    }
    o = vec4(show(col), 1.0);
  }`;

function shape() {
  const pos = [];
  const nor = [];
  const part = [];
  const ix = [];
  const put = (p, n, k) => {
    pos.push(...p);
    nor.push(...n);
    part.push(k);
    return part.length - 1;
  };
  const S = 256;
  const at = (i) => [Math.cos((i / S) * Math.PI * 2), Math.sin((i / S) * Math.PI * 2)];
  const tri = (up, a, b, c) => (up ? ix.push(a, b, c) : ix.push(a, c, b));

  // the rim's outline: up from the field, over a rounded top, down to the milled edge
  const top = 0.092;
  const rim = [[INNER, FIELD, -0.55, 0.835], [INNER + 0.010, FIELD + 0.009, -0.80, 0.60]];
  const arc = (cx, cz, r, a0, a1, n) => {
    for (let i = 0; i <= n; i++) {
      const a = a0 + ((a1 - a0) * i) / n;
      rim.push([cx + r * Math.cos(a), cz + r * Math.sin(a), Math.cos(a), Math.sin(a)]);
    }
  };
  arc(0.921, top - 0.014, 0.014, Math.PI * 0.80, Math.PI / 2, 8);
  arc(0.966, top - 0.030, 0.030, Math.PI / 2, 0.08, 14);

  [1, -1].forEach((z) => {
    const kind = z > 0 ? 0 : 1;
    const mid = put([0, 0, z * FIELD], [0, 0, z], kind);
    for (let i = 0; i <= S; i++) {
      const [c, s] = at(i);
      put([INNER * c, INNER * s, z * FIELD], [0, 0, z], kind);
      if (i) tri(z > 0, mid, mid + i, mid + i + 1);
    }
    const m = rim.length;
    const first = part.length;
    for (let i = 0; i <= S; i++) {
      const [c, s] = at(i);
      rim.forEach(([r, h, nr, nz]) => put([r * c, r * s, z * h], [nr * c, nr * s, z * nz], 2));
      if (!i) continue;
      for (let j = 0; j < m - 1; j++) {
        const q = first + (i - 1) * m + j;
        tri(z > 0, q, q + 1, q + m);
        tri(z > 0, q + 1, q + m + 1, q + m);
      }
    }
  });
  const e = top - 0.026;
  const first = part.length;
  for (let i = 0; i <= S; i++) {
    const [c, s] = at(i);
    put([0.996 * c, 0.996 * s, -e], [c, s, 0], 3);
    put([0.996 * c, 0.996 * s, e], [c, s, 0], 3);
    if (!i) continue;
    const q = first + (i - 1) * 2;
    ix.push(q, q + 2, q + 1, q + 1, q + 2, q + 3);
  }
  return { pos: new Float32Array(pos), nor: new Float32Array(nor), part: new Float32Array(part), ix };
}

// map: the coin's relief; caustic: the water's light; lost: called if the graphics memory is taken back; turn: awaited
// before each piece of work that could hold up a frame (site.js).
export async function createCoin(canvas, { map, caustic, lost, turn }) {
  await turn();
  const gl = open(canvas);
  if (!gl) throw new Error('no WebGL 2');
  let gone = false;
  onLost(canvas, () => {
    gone = true;
    if (lost) lost();
  });
  const prog = program(gl, VS, FS, ['aPos', 'aNormal', 'aPart']);
  await turn();
  const s = shape();
  const body = mesh(gl, [[0, 3, s.pos], [1, 3, s.nor], [2, 1, s.part]], s.ix);
  await turn();
  const uMap = texture(gl, map);
  await turn();
  const uCau = texture(gl, caustic, { repeat: 2, aniso: 1 });
  await ready(gl, [prog]);
  const uEye = [0, 0, SPARE / Math.tan(FOV / 2)];
  const uVP = mul(project(FOV, 1, 1, 0.5, 20), look(uEye, [0, 0, 0]));
  const uM = new Float32Array(16);
  gl.enable(gl.DEPTH_TEST);
  gl.enable(gl.CULL_FACE);
  gl.clearColor(0, 0, 0, 0);

  return {
    // the canvas's size in device pixels (it is square)
    size(px) {
      canvas.width = canvas.height = px;
      gl.viewport(0, 0, px, px);
    },
    // one frame, unseen, so that everything it takes is there before the coin comes up
    warm() {
      this.draw(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.flush();
    },
    // out of sight: let go of the canvas's memory (size() brings it back)
    rest() { canvas.width = canvas.height = 1; },
    // spin: radians about the coin's upright axis (0 = front, PI = back); tx, ty: its tilt; time in seconds
    draw(spin, tx, ty, time) {
      if (gone) return;
      place(uM, 0, [0, 0, 0], tx, ty + spin, 0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      use(gl, prog, { uVP, uM, uEye, uMap, uCau, uT: time % 4000 });
      gl.bindVertexArray(body.vao);
      gl.drawElements(gl.TRIANGLES, body.n, gl.UNSIGNED_INT, 0);
    },
  };
}
