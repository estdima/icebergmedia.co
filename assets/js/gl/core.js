/* Iceberg Media: small WebGL 2 helpers shared by the 3D scenes (reel.js, device.js, coin.js).
   No library: every scene is a few meshes with its own shaders, so this file is all they need. */

/* ------------------------------------------------------------------ matrices (column by column, as WebGL wants them) */

export const mul = (a, b) => {
  const o = new Float32Array(16);
  for (let c = 0; c < 4; c++) {
    for (let r = 0; r < 4; r++) {
      o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
    }
  }
  return o;
};

// A camera with vertical field of view fov (radians), whose picture is moved by (dx, dy) pixels on a w x h screen:
// what was in the middle of the picture then sits dx to the right and dy further down.
export function project(fov, w, h, near, far, dx = 0, dy = 0) {
  const top = near * Math.tan(fov / 2);
  const right = (top * w) / h;
  const sx = near / right;
  const sy = near / top;
  return new Float32Array([
    sx, 0, 0, 0,
    0, sy, 0, 0,
    (-2 * dx) / w, (2 * dy) / h, -(far + near) / (far - near), -1,
    0, 0, (-2 * far * near) / (far - near), 0,
  ]);
}

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const norm = (a) => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};

export function look(eye, at, up = [0, 1, 0]) {
  const z = norm(sub(eye, at));
  const x = norm(cross(up, z));
  const y = cross(z, x);
  return new Float32Array([
    x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, eye), -dot(y, eye), -dot(z, eye), 1,
  ]);
}

// Turned by rx, then ry, then rz (about x, y, z), scaled by s and moved to p; written into out from index o.
export function place(out, o, p, rx, ry, rz, s = 1) {
  const cx = Math.cos(rx);
  const sx = Math.sin(rx);
  const cy = Math.cos(ry);
  const sy = Math.sin(ry);
  const cz = Math.cos(rz);
  const sz = Math.sin(rz);
  out[o] = cy * cz * s;
  out[o + 1] = (cx * sz + sx * sy * cz) * s;
  out[o + 2] = (sx * sz - cx * sy * cz) * s;
  out[o + 3] = 0;
  out[o + 4] = -cy * sz * s;
  out[o + 5] = (cx * cz - sx * sy * sz) * s;
  out[o + 6] = (sx * cz + cx * sy * sz) * s;
  out[o + 7] = 0;
  out[o + 8] = sy * s;
  out[o + 9] = -sx * cy * s;
  out[o + 10] = cx * cy * s;
  out[o + 11] = 0;
  out[o + 12] = p[0];
  out[o + 13] = p[1];
  out[o + 14] = p[2];
  out[o + 15] = 1;
  return out;
}

/* ------------------------------------------------------------------ programs, meshes, textures */

export const open = (canvas) => canvas.getContext('webgl2', {
  alpha: true, premultipliedAlpha: true, antialias: true, powerPreference: 'high-performance',
});

// Starts compiling a program; attrs are its attributes' names, in the order of their locations.
export function program(gl, vs, fs, attrs) {
  const p = gl.createProgram();
  const add = (type, src) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, '#version 300 es\nprecision highp float;\nprecision highp int;\nprecision highp sampler2D;\n' + src);
    gl.compileShader(s);
    gl.attachShader(p, s);
    return s;
  };
  const shaders = [add(gl.VERTEX_SHADER, vs), add(gl.FRAGMENT_SHADER, fs)];
  attrs.forEach((name, i) => gl.bindAttribLocation(p, i, name));
  gl.linkProgram(p);
  return { p, shaders, set: null };
}

// Waits until the programs are ready (compiled in the background where the browser can), then finds their uniforms.
export async function ready(gl, programs) {
  const ext = gl.getExtension('KHR_parallel_shader_compile');
  if (ext) {
    while (programs.some(({ p }) => !gl.isContextLost() && !gl.getProgramParameter(p, ext.COMPLETION_STATUS_KHR))) {
      await new Promise((r) => setTimeout(r, 12));
    }
  }
  programs.forEach((prog) => {
    const { p, shaders } = prog;
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      throw new Error('shader: ' + (gl.getProgramInfoLog(p) || '') + shaders.map((s) => gl.getShaderInfoLog(s) || '').join(' '));
    }
    const set = {};
    let unit = 0;
    const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) {
      const u = gl.getActiveUniform(p, i);
      const at = gl.getUniformLocation(p, u.name);
      const name = u.name.replace(/\[0\]$/, '');
      if (u.type === gl.FLOAT) set[name] = (v) => gl.uniform1f(at, v);
      else if (u.type === gl.FLOAT_VEC2) set[name] = (v) => gl.uniform2fv(at, v);
      else if (u.type === gl.FLOAT_VEC3) set[name] = (v) => gl.uniform3fv(at, v);
      else if (u.type === gl.FLOAT_VEC4) set[name] = (v) => gl.uniform4fv(at, v);
      else if (u.type === gl.FLOAT_MAT3) set[name] = (v) => gl.uniformMatrix3fv(at, false, v);
      else if (u.type === gl.FLOAT_MAT4) set[name] = (v) => gl.uniformMatrix4fv(at, false, v);
      else if (u.type === gl.SAMPLER_2D) {
        const first = unit;
        const units = Array.from({ length: u.size }, (_, k) => first + k);
        unit += u.size;
        set[name] = (v) => {
          units.forEach((k, j) => {
            gl.activeTexture(gl.TEXTURE0 + k);
            gl.bindTexture(gl.TEXTURE_2D, u.size > 1 ? v[j] : v);
          });
          gl.uniform1iv(at, units);
        };
      }
    }
    prog.set = set;
    shaders.forEach((s) => gl.deleteShader(s));
  });
}

export function use(gl, prog, values) {
  gl.useProgram(prog.p);
  Object.keys(values).forEach((k) => { if (prog.set[k]) prog.set[k](values[k]); });
}

// attrs: [location, numbers per vertex, data, per instance?]. Returns the mesh and its buffers (to update them later).
export function mesh(gl, attrs, index) {
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  const buffers = attrs.map(([loc, size, data, each]) => {
    const b = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, data, each === undefined ? gl.STATIC_DRAW : gl.DYNAMIC_DRAW);
    const rows = size === 16 ? 4 : 1; // a matrix takes four locations
    for (let i = 0; i < rows; i++) {
      gl.enableVertexAttribArray(loc + i);
      gl.vertexAttribPointer(loc + i, size / rows, gl.FLOAT, false, rows > 1 ? 64 : 0, i * 16);
      if (each) gl.vertexAttribDivisor(loc + i, 1);
    }
    return b;
  });
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(index), gl.STATIC_DRAW);
  gl.bindVertexArray(null);
  return { vao, n: index.length, buffers };
}

export function update(gl, buffer, data) {
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferSubData(gl.ARRAY_BUFFER, 0, data);
}

// src: a picture or a canvas, or { data, w, h } with four bytes per pixel.
export function texture(gl, src, { repeat = 0, premultiply = false, aniso = 8 } = {}) {
  const t = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, !src.data);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, premultiply);
  if (src.data) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, src.w, src.h, 0, gl.RGBA, gl.UNSIGNED_BYTE, src.data);
  else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, repeat > 1 ? gl.REPEAT : gl.CLAMP_TO_EDGE);
  const ext = aniso > 1 && gl.getExtension('EXT_texture_filter_anisotropic');
  if (ext) gl.texParameterf(gl.TEXTURE_2D, ext.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(aniso, gl.getParameter(ext.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
  return t;
}

export const picture = (url) => new Promise((ok, no) => {
  const im = new Image();
  im.decoding = 'async';
  im.onload = () => ok(im);
  im.onerror = () => no(new Error('not loaded: ' + url));
  im.src = url;
});

// Calls lost() when the browser takes the graphics memory back (a phone does, after a while in the background).
export function onLost(canvas, lost) {
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    lost();
  }, { once: true });
}

/* ------------------------------------------------------------------ shared by the shaders */

// Smooth noise that tiles, N x N, four different channels (for texture()).
export function noise(N, seed) {
  const data = new Uint8Array(N * N * 4);
  let sd = seed;
  const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  for (let ch = 0; ch < 4; ch++) {
    const sum = new Float32Array(N * N);
    let amp = 1;
    for (const f of ch < 2 ? [8, 16, 32] : [4, 8, 16]) {
      const g = Array.from({ length: f * f }, rnd);
      const at = (i, j) => g[((j + f) % f) * f + ((i + f) % f)];
      for (let y = 0; y < N; y++) {
        for (let x = 0; x < N; x++) {
          const u = (x / N) * f;
          const v = (y / N) * f;
          const i = Math.floor(u);
          const j = Math.floor(v);
          let a = u - i;
          let b = v - j;
          a = a * a * (3 - 2 * a);
          b = b * b * (3 - 2 * b);
          sum[y * N + x] += amp * ((at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b);
        }
      }
      amp *= 0.5;
    }
    let lo = Infinity;
    let hi = -Infinity;
    for (const v of sum) {
      lo = Math.min(lo, v);
      hi = Math.max(hi, v);
    }
    for (let i = 0; i < N * N; i++) data[i * 4 + ch] = (255 * (sum[i] - lo)) / (hi - lo);
  }
  return { data, w: N, h: N };
}


// Light through moving water, from a tile with two patterns (caustic.webp): bright only where both are.
export const WATERLIGHT = `
  uniform sampler2D uCau; uniform float uT;
  float waterlight(vec2 p, float blur) {
    float a = texture(uCau, p * 0.34 + vec2(uT * 0.013, uT * 0.008), blur).r;
    float b = texture(uCau, p * 0.30 + vec2(-uT * 0.010, uT * 0.009) + 0.37, blur).g;
    return min(a, b) * 1.3 + a * b * 0.9;
  }`;

// What silver mirrors down here (s: how blurred, in radians), and how frosted silver looks in the same light. A scene
// declares SOFT first: from where to where the big soft light comes in (lower is wider and brighter).
export const SILVER = `
  float card(float az, float el, float cx, float cy, float hx, float hy, float s) {
    return smoothstep(hx + s, hx - s, abs(az - cx)) * smoothstep(hy + s, hy - s, abs(el - cy)) * (hx / (hx + s * 0.6)) * (hy / (hy + s * 0.6));
  }
  vec3 mirror(vec3 d, float s) {
    float el = asin(clamp(d.y, -1.0, 1.0)), az = atan(d.x, d.z);
    vec3 c = mix(vec3(0.004, 0.014, 0.022), vec3(0.055, 0.140, 0.180), smoothstep(-0.7 - s, 0.9 + s, d.y));
    float q = d.y * 1.05 - d.x * 0.75, g = smoothstep(SOFT.x - s, SOFT.y + s, q);                 // a big soft light, up on the left
    c += vec3(0.62, 0.75, 0.80) * g * g * (1.0 - 0.62 * smoothstep(0.50, 1.10, q)) * 1.18;
    c += vec3(0.88, 0.98, 1.00) * 2.10 * card(az, el, -0.30, 0.74, 0.62, 0.17, s);                // the surface above
    c += vec3(0.80, 0.95, 1.00) * 1.70 * card(az, el, -1.18, 0.05, 0.13, 0.95, s);                // a tall light on the left
    c += vec3(0.42, 0.72, 0.82) * 1.05 * card(az, el, 1.05, 0.00, 0.10, 0.90, s);                 // and a dimmer one on the right
    c += vec3(5.0) * card(az, el, -0.62, 0.40, 0.050, 0.050, s);                                  // the sun: glints
    return c;
  }
  vec3 frosted(vec3 n) {
    float a = max(dot(n, normalize(vec3(-0.46, 0.66, 0.60))), 0.0);
    float b = max(dot(n, normalize(vec3(0.80, 0.05, 0.55))), 0.0);
    float u = max(dot(n, normalize(vec3(0.1, -0.8, 0.5))), 0.0);
    return vec3(0.90, 0.985, 1.0) * pow(a, 1.70) * 1.42 + vec3(0.20, 0.40, 0.47) * b * b * 0.50 + vec3(0.05, 0.14, 0.18) * u * 0.6 + vec3(0.030, 0.062, 0.078);
  }
  float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
  // To the screen: a soft shoulder for the brightest parts, then sRGB, with a hair of noise against banding.
  vec3 show(vec3 c) {
    c *= vec3(0.965, 0.990, 1.0);
    c = c / (1.0 + max(c - 0.80, 0.0) * 0.9);
    return pow(max(c, 0.0), vec3(1.0 / 2.2)) + (hash(gl_FragCoord.xy + 3.0) - 0.5) / 255.0;
  }`;
