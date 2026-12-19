/* Iceberg Media: the 3D silver guarantee coin, drawn with three.js.
   Built into ../assets/js/coin.js (see package.json). site.js loads it once the page is idle, hands it the canvas in
   the coin's holder, and calls draw() with the coin's spin and tilt on every frame that changes them. Where the coin
   sits and how big it is on the page is up to site.js (a CSS transform on the holder); this file only turns, tilts
   and lights the coin. Its two faces are drawn here on a 2D canvas (the seal's design on the front, the Iceberg logo
   on the back) and turned into relief: raised parts are frosted, the field between them is polished like a mirror. */
import {
  BackSide, CanvasTexture, CircleGeometry, Color, CylinderGeometry, DataTexture, DoubleSide, Group, LatheGeometry,
  LinearFilter, LinearMipmapLinearFilter, Mesh, MeshBasicMaterial, MeshStandardMaterial, NeutralToneMapping,
  NoColorSpace, PMREMGenerator, PerspectiveCamera, PlaneGeometry, RGBAFormat, RepeatWrapping, Scene, ShaderMaterial,
  SphereGeometry, Vector2, WebGLRenderer,
} from 'three';

const R_FIELD = 0.86; // the flat field inside the raised rim (the coin's radius is 1)
const Z_FIELD = 0.052; // the field's height above the middle of the coin
const SILVER = new Color(0.93, 0.945, 0.965); // a cool silver, a touch towards the brand's blue

/* ------------------------------------------------------------------ the faces */

// The seal's design, in the units of its SVG (the white disc's inner ring, r = 89, is the edge of the field).
function drawFront(g, R) {
  const s = R / 89;
  g.translate(R, R);
  g.lineWidth = 2.4 * s;
  ring(g, 56 * s);
  g.lineWidth = 1.3 * s;
  ring(g, 84.5 * s);
  arcText(g, 'RESULTS GUARANTEE \u2022 RESULTS GUARANTEE \u2022 ', 71 * s, 12.5 * s, 440 * s);
  g.textAlign = 'center';
  g.textBaseline = 'alphabetic';
  g.font = '600 ' + 54 * s + 'px Outfit, sans-serif';
  g.fillText('3', 0, 13 * s);
  spaced(g, 'MONTHS', 0, 34 * s, 11 * s, 2.4 * s);
}

// The Iceberg logo (the two shapes of icon.svg), with the name around it. The part under the water is lower and less
// frosted than the peak, so the two read apart in silver as they do in colour.
function drawBack(g, R) {
  const s = R / 89;
  g.translate(R, R);
  g.lineWidth = 1.3 * s;
  ring(g, 84.5 * s);
  g.lineWidth = 2.4 * s;
  ring(g, 56 * s);
  arcText(g, 'ICEBERG MEDIA \u2022 ICEBERG MEDIA \u2022 ', 71 * s, 12.5 * s, 440 * s);
  const k = (0.86 * 56 * s) / 47; // the logo fills most of the inner ring
  const shape = (pts, shade) => {
    g.fillStyle = shade;
    g.beginPath();
    for (let i = 0; i < pts.length; i += 2) {
      const x = (pts[i] - 60) * k;
      const y = (pts[i + 1] - 51.5) * k;
      if (i) g.lineTo(x, y);
      else g.moveTo(x, y);
    }
    g.closePath();
    g.fill();
  };
  shape([36, 66, 50, 42, 56, 48, 62, 10, 74, 38, 84, 66], '#ffffff');
  shape([40, 72, 80, 72, 73, 87, 60, 93, 47, 87], '#8a8a8a');
}

function ring(g, r) {
  g.beginPath();
  g.arc(0, 0, r, 0, Math.PI * 2);
  g.stroke();
}

// Letters around a circle, upright on the outside, starting at nine o'clock and running clockwise over the top (like
// the SVG's textPath). The spacing is stretched so the text fills `length` of the circle, as textLength does.
function arcText(g, text, r, size, length) {
  g.font = '600 ' + size + 'px Outfit, sans-serif';
  g.textAlign = 'left';
  g.textBaseline = 'alphabetic';
  const chars = Array.from(text);
  const widths = chars.map((c) => g.measureText(c).width);
  const gap = (length - widths.reduce((a, b) => a + b, 0)) / chars.length;
  let at = 0;
  chars.forEach((c, i) => {
    const mid = Math.PI + (at + widths[i] / 2) / r;
    g.save();
    g.rotate(mid + Math.PI / 2);
    g.translate(0, -r);
    g.fillText(c, -widths[i] / 2, 0);
    g.restore();
    at += widths[i] + gap;
  });
}

function spaced(g, text, x, y, size, track) {
  g.font = '600 ' + size + 'px Outfit, sans-serif';
  g.textAlign = 'left';
  const chars = Array.from(text);
  const widths = chars.map((c) => g.measureText(c).width);
  const total = widths.reduce((a, b) => a + b, 0) + track * (chars.length - 1);
  let at = x - total / 2;
  chars.forEach((c, i) => {
    g.fillText(c, at, y);
    at += widths[i] + track;
  });
}

// A box blur of radius r, run twice (close to a Gaussian), on an N x N height map.
function soften(h, N, r) {
  const tmp = new Float32Array(h.length);
  const pass = (src, dst, dx, dy) => {
    const w = 2 * r + 1;
    for (let line = 0; line < N; line++) {
      let sum = 0;
      const at = (i) => {
        const j = Math.min(N - 1, Math.max(0, i));
        return dx ? src[line * N + j] : src[j * N + line];
      };
      for (let i = -r; i <= r; i++) sum += at(i);
      for (let i = 0; i < N; i++) {
        if (dx) dst[line * N + i] = sum / w;
        else dst[i * N + line] = sum / w;
        sum += at(i + r + 1) - at(i - r);
      }
    }
  };
  for (let k = 0; k < 2; k++) {
    pass(h, tmp, 1, 0);
    pass(tmp, h, 0, 1);
  }
  return h;
}

// Draws one face and turns it into a normal map (the relief) and a roughness map (frosted relief, polished field).
// Texture rows run bottom to top, so the canvas (top to bottom) is read upside down.
function faceMaps(draw, N, anisotropy) {
  const c = document.createElement('canvas');
  c.width = c.height = N;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.fillStyle = '#000';
  g.fillRect(0, 0, N, N);
  g.fillStyle = '#fff';
  g.strokeStyle = '#fff';
  draw(g, N / 2);
  const px = g.getImageData(0, 0, N, N).data;
  const sharp = new Float32Array(N * N);
  for (let i = 0; i < N * N; i++) sharp[i] = px[i * 4] / 255;
  const bevel = soften(Float32Array.from(sharp), N, Math.max(1, Math.round(N / 520)));
  const frost = soften(sharp, N, 1);

  const nrm = new Uint8Array(N * N * 4);
  const rgh = new Uint8Array(N * N * 4);
  const lift = N / 46; // how steep the bevels look
  for (let y = 0; y < N; y++) {
    const row = (N - 1 - y) * N; // texture row
    const up = Math.max(0, y - 1) * N;
    const down = Math.min(N - 1, y + 1) * N;
    for (let x = 0; x < N; x++) {
      const l = bevel[y * N + Math.max(0, x - 1)];
      const r = bevel[y * N + Math.min(N - 1, x + 1)];
      const dhdu = (r - l) * lift;
      const dhdv = (bevel[up + x] - bevel[down + x]) * lift; // v grows upwards, canvas y downwards
      const len = Math.hypot(dhdu, dhdv, 1);
      const o = (row + x) * 4;
      nrm[o] = Math.round((-dhdu / len) * 127.5 + 127.5);
      nrm[o + 1] = Math.round((-dhdv / len) * 127.5 + 127.5);
      nrm[o + 2] = Math.round((1 / len) * 127.5 + 127.5);
      nrm[o + 3] = 255;
      const f = frost[y * N + x];
      rgh[o] = rgh[o + 1] = rgh[o + 2] = Math.round((0.1 + 0.42 * f) * 255); // three reads roughness from green
      rgh[o + 3] = 255;
    }
  }
  const tex = (data) => {
    const t = new DataTexture(data, N, N, RGBAFormat);
    t.colorSpace = NoColorSpace;
    t.generateMipmaps = true;
    t.minFilter = LinearMipmapLinearFilter;
    t.magFilter = LinearFilter;
    t.anisotropy = anisotropy;
    t.needsUpdate = true;
    return t;
  };
  return { normal: tex(nrm), rough: tex(rgh) };
}

// The milled edge: fine grooves across it, as a normal map that repeats around the coin.
function reedMap() {
  const W = 64;
  const data = new Uint8Array(W * 4 * 4);
  for (let x = 0; x < W; x++) {
    const nx = Math.sin((x / W) * Math.PI * 2) * 0.6;
    const len = Math.hypot(nx, 1);
    for (let y = 0; y < 4; y++) {
      const o = (y * W + x) * 4;
      data[o] = Math.round((nx / len) * 127.5 + 127.5);
      data[o + 1] = 128;
      data[o + 2] = Math.round((1 / len) * 127.5 + 127.5);
      data[o + 3] = 255;
    }
  }
  const t = new DataTexture(data, W, 4, RGBAFormat);
  t.colorSpace = NoColorSpace;
  t.wrapS = t.wrapT = RepeatWrapping;
  t.repeat.set(160, 1);
  t.magFilter = LinearFilter;
  t.minFilter = LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}

/* ------------------------------------------------------------------ the light */

// A dark studio, navy like the page, with soft boxes: the polished field mirrors them as the coin turns and tilts.
function studio(renderer) {
  const env = new Scene();
  env.add(new Mesh(
    new SphereGeometry(30, 48, 24),
    new ShaderMaterial({
      side: BackSide,
      depthWrite: false,
      vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'varying vec3 vDir; void main(){ float y = vDir.y; vec3 c = mix(vec3(0.020, 0.040, 0.060), vec3(0.16, 0.22, 0.29), smoothstep(-0.6, 0.9, y)); gl_FragColor = vec4(c, 1.0); }',
    }),
  ));
  const box = (w, h, x, y, z, level, tint) => {
    const m = new Mesh(new PlaneGeometry(w, h), new MeshBasicMaterial({ color: new Color(tint).multiplyScalar(level), side: DoubleSide }));
    m.position.set(x, y, z);
    m.lookAt(0, 0, 0);
    env.add(m);
  };
  // Straight behind the viewer it stays dark, so the polished field shows deep navy face on, and the frosted letters
  // (which catch light from a wide angle) stand out bright. The big box above lights the letters and slides a sheen
  // over the field as soon as the coin tilts.
  box(22, 8, 0, 4.6, 10.5, 2.6, '#f4f9fd'); // big soft box above, in front
  box(7, 2.2, 0, -6.5, 9, 0.7, '#9fb8cc'); // a dim bounce from below
  box(2.6, 13, -11, 1, 1, 3.4, '#d9e8f5'); // tall strips at the sides: they run along the rim as it turns
  box(2.6, 13, 11, -1, 0, 2.8, '#e6f0f8');
  box(2.6, 2.6, -6.5, 6.5, 6, 10, '#ffffff'); // a small bright box up front on the left: a glint when the coin tilts
  const pmrem = new PMREMGenerator(renderer);
  const rt = pmrem.fromScene(env, 0.035);
  pmrem.dispose();
  return rt.texture;
}

/* ------------------------------------------------------------------ the coin */

export async function createCoin(canvas, opts = {}) {
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance', premultipliedAlpha: true });
  renderer.setPixelRatio(1); // site.js sizes the canvas in device pixels
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = NeutralToneMapping;
  renderer.toneMappingExposure = 1.05;

  if (document.fonts && document.fonts.load) {
    try { await document.fonts.load('600 40px Outfit'); } catch (e) { /* draws with the fallback font */ }
  }

  // The setup is split into short pieces with a pause between them, so it never holds up scrolling for long.
  const pause = () => new Promise((r) => setTimeout(r, 0));
  const scene = new Scene();
  scene.environment = studio(renderer);
  await pause();
  const camera = new PerspectiveCamera(24, 1, 0.1, 40);
  camera.position.set(0, 0, 1.3 / Math.tan((12 * Math.PI) / 180)); // the canvas shows the coin with 15% to spare all round

  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const N = opts.size || 1024;
  const front = faceMaps(drawFront, N, aniso);
  await pause();
  const back = faceMaps(drawBack, N, aniso);
  await pause();
  const metal = (extra) => new MeshStandardMaterial(Object.assign({ color: SILVER, metalness: 1, roughness: 1, envMapIntensity: 1 }, extra));

  const tilt = new Group();
  const spin = new Group();
  tilt.add(spin);
  scene.add(tilt);

  const faceGeo = new CircleGeometry(R_FIELD, 160);
  const f = new Mesh(faceGeo, metal({ normalMap: front.normal, roughnessMap: front.rough, normalScale: new Vector2(1, 1) }));
  f.position.z = Z_FIELD;
  const b = new Mesh(faceGeo, metal({ normalMap: back.normal, roughnessMap: back.rough, normalScale: new Vector2(1, 1) }));
  b.rotation.y = Math.PI;
  b.position.z = -Z_FIELD;

  // The rim, from the front field over the raised rim and round the edge to the back field, turned on a lathe.
  const half = [
    [R_FIELD, Z_FIELD], [0.866, 0.068], [0.877, 0.077], [0.948, 0.078], [0.972, 0.074], [0.989, 0.064], [0.998, 0.05],
  ];
  const profile = half.map(([r, z]) => new Vector2(r, -z)).concat(half.slice().reverse().map(([r, z]) => new Vector2(r, z)));
  const rimGeo = new LatheGeometry(profile, 220);
  rimGeo.rotateX(Math.PI / 2);
  const rim = new Mesh(rimGeo, metal({ roughness: 0.2 }));
  const edge = new Mesh(new CylinderGeometry(0.9995, 0.9995, 0.1, 220, 1, true), metal({ roughness: 0.32, normalMap: reedMap() }));
  edge.rotation.x = Math.PI / 2;
  spin.add(f, b, rim, edge);

  // Compile the shaders before the first frame (in the background where the browser can), not during it.
  if (renderer.compileAsync) await renderer.compileAsync(scene, camera);

  let lost = false;
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    lost = true;
    if (opts.onLost) opts.onLost();
  });

  return {
    // The canvas's size in device pixels.
    size(w, h) {
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    },
    // spin: radians about the coin's upright axis (0 = front, PI = back). tx, ty: tilt towards the viewer's pointer.
    draw(spinY, tx, ty) {
      if (lost) return;
      spin.rotation.y = spinY;
      tilt.rotation.set(tx, ty, 0);
      renderer.render(scene, camera);
    },
    dispose() {
      renderer.dispose();
    },
  };
}
