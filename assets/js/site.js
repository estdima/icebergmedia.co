/* Iceberg Media, icebergmedia.co
   The dive (pinned hero scene), button scrolls that glide over the page, the header, the reel of ads, the laptop scene, the
   guarantee coin, FAQ and the contact form. The 3D scenes are drawn by the modules in gl/, loaded when they are needed.
   Every part also works without this file: the page is then one still hero and plain sections. */
(() => {
  'use strict';

  /* Google Apps Script web app that saves each enquiry to the leads sheet and sends the Thanks email.
     Its /exec URL (see README.md). If this is ever left empty, the form opens a pre-filled email instead. */
  const FORM_ENDPOINT = 'https://script.google.com/macros/s/AKfycbx7N1-xY9TWDVgGRzZ_6G2Z09bMYGWSb-3dHD-hfCo8MRjAAvRhhQ32cl1W55fKdbLXzQ/exec';
  const CONTACT_EMAIL = 'dimitrius@icebergmedia.co';

  const root = document.documentElement;
  const HERE = (document.currentScript && document.currentScript.src) || location.href; // the 3D scenes are in gl/, beside this file
  const $ = (id) => document.getElementById(id);
  const clamp = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
  const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2); // accelerate, then decelerate
  const reduce = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const smooth = (a, b, x) => {
    const t = clamp((x - a) / (b - a));
    return t * t * (3 - 2 * t);
  };
  // A value that is drawn after its aim as if by a damped spring: it sets off softly, arrives softly and doesn't swing
  // back, at any frame rate. w: how stiff (it trails a steady move by 2/w seconds); most: its top speed, per second.
  const follower = (w, most = Infinity) => ({
    at: 0,
    v: 0,
    w,
    set(to) {
      this.at = to;
      this.v = 0;
    },
    step(to, dt) {
      const from = this.at;
      const b = this.v + this.w * (from - to);
      const k = Math.exp(-this.w * dt);
      this.at = to + (from - to + b * dt) * k;
      this.v = (this.v - this.w * b * dt) * k;
      const way = this.at - from;
      if (Math.abs(way) > most * dt) {
        this.at = from + Math.sign(way) * most * dt;
        this.v = Math.sign(way) * most;
      }
    },
  });
  const coarse = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches); // fingers: the scroll is smooth by itself
  // An element's place on the page. Unlike getBoundingClientRect it ignores transforms, so moves don't shift it.
  const docTop = (el) => {
    let y = 0;
    for (let n = el; n; n = n.offsetParent) y += n.offsetTop;
    return y;
  };
  // An unseen strip in `stage` as tall as the small viewport (svh: a phone's screen with its toolbars out).
  const smallScreen = (stage) => {
    const n = document.createElement('div');
    n.setAttribute('aria-hidden', 'true');
    n.style.cssText = 'position:absolute;left:0;top:0;width:1px;height:100vh;height:100svh;visibility:hidden;pointer-events:none';
    stage.appendChild(n);
    return n;
  };
  const tryRun = (fn) => {
    try { fn(); return true; } catch (err) { if (window.console) console.error(err); return false; }
  };

  root.classList.add('ready');
  if (!reduce) root.classList.add('anim');

  /* ------------------------------------------------------------------ the dive */

  const D = {};
  let G = null; // geometry for the current screen size
  let p = 0; // 0 = hero, 1 = the dive's last frame

  // When each part of the dive moves, as fractions of the dive. render() and diveCss() both read these.
  const K = {
    sink: 0.82, // the camera sinks (accelerating, then slowing) until here, then holds
    blurMid: 0.24, // the brief blur peaks when the waterline is 24% down the screen...
    blurHalf: 0.2, // ...and is gone 20% of the screen either side
    cta: [0.06, 0.18], // the hero's buttons fade out
    line: [0.8, 0.95], // "Below every great ad is the work you don't see." rises in
    lineRise: 60, // from 60px lower
    hint: 0.05, // the Scroll hint fades
  };

  // Browsers with scroll timelines (Chrome, Edge, Samsung Internet, Safari 26 and later) play the dive in CSS, tied to
  // the scroll by the browser itself. That stays smooth where scripts are held to 30 frames a second: an iPhone in Low
  // Power Mode, or the page shown inside another site, like a preview. Other browsers get the same frames from render().
  const SDA = !reduce && !!(window.CSS && CSS.supports && CSS.supports('animation-timeline: scroll()') && CSS.supports('animation-range', '0px 1px'));

  // Scroll progress through the dive. Positions are measured in layout(), so a frame only reads scrollY.
  function measureP() {
    return G && G.total > 0 ? clamp((window.scrollY - G.top) / G.total) : 0;
  }

  // site.css places the photo, the headline and the buttons; this only reads where they are and works out the dive.
  function layout() {
    if (flat) return; // a glide's flat page: keep the pinned page's geometry
    const HL = D.stage.clientHeight; // painted height (large viewport on phones)
    const H = Math.min(HL, D.probe.offsetHeight || HL); // composed height (small viewport: always visible)
    const headH = D.header ? D.header.offsetHeight : 72;
    const cs = getComputedStyle(D.scene);
    const S = parseFloat(cs.height); // the photo's side and top
    const T = parseFloat(cs.top);
    const oy = 0.497 * S; // the waterline in it

    // No zoom, no sideways move: the camera only sinks, until the waterline is hidden under the header
    // (or further, so the photo's dark bottom reaches the bottom of the screen).
    const target = Math.min(0.06 * H, headH - 16);
    const tyEnd = Math.min(target - (T + oy), HL - (T + S));

    G = {
      H, HL, S, T, oy, tyEnd,
      upright: window.matchMedia('(max-aspect-ratio: 20/21)').matches, // two buttons along the bottom edge (the same limit as in site.css)
      top: D.sec.getBoundingClientRect().top + window.scrollY,
      total: D.sec.offsetHeight - D.stage.offsetHeight,
    };
    G.dark = cross(K.blurMid); // the blur at its fullest: here the headline and the cut-out iceberg are taken away, unseen
    if (SDA) diveCss();

    // The flat page (button glides): the stage shows the photo from top to bottom with the camera at rest, a screen plus
    // the camera's whole sink tall, with "Below every great ad..." where it ends up at the end of the dive.
    dive.pinned = root.classList.contains('anim') && G.total > 0 && tyEnd < 0;
    dive.top = G.top;
    dive.total = G.total;
    dive.travel = Math.max(0, Math.round(-tyEnd));
    D.sec.style.setProperty('--dive-flat', (HL + dive.travel).toFixed(1) + 'px');
  }

  // The dive as a pinned section (see pins, under button scrolls). A point of the pinned dive maps to the same view of the
  // photo on the flat page; at the very top the two are the same, so a glide from the hero needs no cross-fade.
  const easeInv = (u) => (u < 0.5 ? Math.cbrt(u / 4) : 1 - Math.cbrt(2 * (1 - u)) / 2);
  const dive = {
    sec: null, pinned: false, top: 0, total: 0, travel: 0, over: 0, land: 0,
    flatAt: (d) => -camAt(d / G.total),
    pinAt: (e) => easeInv(clamp(e / dive.travel)) * K.sink * G.total,
    seamless: (d) => d / G.total < 0.03,
    sync() {
      if (SDA) return;
      p = measureP();
      render();
    },
  };

  // The camera's offset and the waterline's height (fraction of the screen) at a point q of the dive.
  const camAt = (q) => ease(clamp(q / K.sink)) * G.tyEnd;
  const waterAt = (q) => (G.T + G.oy + camAt(q)) / G.H;
  const blurAt = (q) => {
    const t = Math.max(0, 1 - Math.abs(waterAt(q) - K.blurMid) / K.blurHalf); // brief blur mid-dive only
    return t * t * (3 - 2 * t);
  };
  // The point of the dive where the waterline passes v (it only rises).
  function cross(v) {
    if (waterAt(0) <= v) return 0;
    if (waterAt(K.sink) > v) return K.sink;
    let lo = 0;
    let hi = K.sink;
    for (let i = 0; i < 40; i++) {
      const m = (lo + hi) / 2;
      if (waterAt(m) > v) lo = m;
      else hi = m;
    }
    return (lo + hi) / 2;
  }

  function render() {
    if (!G || SDA || flat) return;
    const y = camAt(p).toFixed(1);
    const cam = 'translate3d(0,' + y + 'px,0)';
    D.scene.style.transform = cam;
    D.front.style.transform = cam;
    // The box of sky moves up with the photo; the headline in it stays where it is, and sets behind the horizon.
    D.sky.style.transform = cam;
    D.title.style.transform = 'translate3d(0,' + -y + 'px,0)';
    D.sky.style.visibility = p < G.dark ? '' : 'hidden';
    D.tip.style.visibility = p < G.dark ? '' : 'hidden';
    D.blur.style.opacity = reduce ? '0' : blurAt(p).toFixed(3);

    const cta = 1 - clamp((p - K.cta[0]) / (K.cta[1] - K.cta[0]));
    D.cta.style.opacity = G.upright ? '' : cta.toFixed(3);
    D.cta.style.transform = G.upright ? 'translate3d(0,' + (101 * (1 - cta)).toFixed(1) + '%,0)' : '';
    D.cta.style.visibility = cta <= 0 ? 'hidden' : '';

    // "Below every great ad is the work you don't see." rises in at the end.
    const line = clamp((p - K.line[0]) / (K.line[1] - K.line[0]));
    D.lineP.style.opacity = line.toFixed(3);
    D.lineP.style.transform = 'translate3d(0,' + (K.lineRise * (1 - line)).toFixed(1) + 'px,0)';

    D.hint.style.opacity = (1 - clamp(p / K.hint)).toFixed(3);
  }

  // The same dive as CSS keyframes on the page's scroll timeline, over the scroll range of the dive.
  // Rewritten only when the screen size changes the geometry.
  function diveCss() {
    const pc = (q) => +(100 * clamp(q)).toFixed(4) + '%';
    const px = (v) => +v.toFixed(2) + 'px';
    const move = (y) => 'transform:translate3d(0,' + y + ',0)';

    // The camera: ease() is x³ and then its mirror image, which two cubic-bezier halves draw exactly. The headline's own
    // moves are the camera's, the other way round.
    const cam = (name, k) => '@keyframes ' + name + '{0%{' + move('0px') + ';animation-timing-function:cubic-bezier(.3333,0,.6667,0)}'
      + pc(K.sink / 2) + '{' + move(px((k * G.tyEnd) / 2)) + ';animation-timing-function:cubic-bezier(.3333,1,.6667,1)}'
      + pc(K.sink) + ',100%{' + move(px(k * G.tyEnd)) + '}}';
    let css = cam('dive-cam', 1) + cam('dive-stay', -1);

    // The blur, between where the waterline enters its range and where it leaves it.
    const q0 = cross(K.blurMid + K.blurHalf);
    const q2 = cross(K.blurMid - K.blurHalf);
    const qs = [0];
    for (let i = 0; i <= 12; i++) qs.push(q0 + ((G.dark - q0) * i) / 12);
    for (let i = 1; i <= 12; i++) qs.push(G.dark + ((q2 - G.dark) * i) / 12);
    qs.push(1);
    css += '@keyframes dive-blur{' + qs.map((q) => pc(q) + '{opacity:' + +blurAt(q).toFixed(4) + '}').join('') + '}';

    // The headline and the cut-out iceberg are there until the blur is at its fullest.
    css += '@keyframes dive-gone{0%,' + pc(G.dark - 0.0005) + '{visibility:visible}' + pc(G.dark) + ',100%{visibility:hidden}}';
    css += '@keyframes dive-cta{0%,' + pc(K.cta[0]) + '{visibility:visible;' + (G.upright ? move('0%') : 'opacity:1') + '}'
      + pc(K.cta[1]) + ',100%{visibility:hidden;' + (G.upright ? move('101%') : 'opacity:0') + '}}';
    css += '@keyframes dive-line{0%,' + pc(K.line[0]) + '{opacity:0;' + move(K.lineRise + 'px') + '}'
      + pc(K.line[1]) + ',100%{opacity:1;' + move('0px') + '}}';
    css += '@keyframes dive-hint{0%{opacity:1}' + pc(K.hint) + ',100%{opacity:0}}';

    const run = (...names) => '{animation:' + names.map((n) => n + ' linear both').join(',') + ';animation-timeline:scroll(root);animation-range:'
      + px(G.top) + ' ' + px(G.top + G.total) + '}';
    css += '.anim #dive-scene,.anim #dive-front' + run('dive-cam') + '.anim #dive-sky' + run('dive-cam', 'dive-gone')
      + '.anim #dive-sky h1' + run('dive-stay') + '.anim .dive-tip' + run('dive-gone') + '.anim #dive-blur' + run('dive-blur')
      + '.anim #hero-cta' + run('dive-cta') + '.anim #dive-line p' + run('dive-line') + '.anim #scroll-hint' + run('dive-hint');

    if (!D.css) {
      D.css = document.createElement('style');
      D.css.id = 'dive-css';
      document.head.appendChild(D.css);
    }
    if (D.css.textContent !== css) D.css.textContent = css;
  }

  // Draw the dive for the current scroll position (only when it changed).
  function syncDive() {
    if (!G || SDA || flat) return;
    const np = measureP();
    if (np !== p) {
      p = np;
      render();
    }
  }

  function initDive() {
    D.sec = $('dive');
    D.stage = $('dive-stage');
    D.scene = $('dive-scene');
    D.front = $('dive-front');
    D.sky = $('dive-sky');
    D.title = $('hero-title');
    D.tip = D.front.querySelector('.dive-tip');
    D.blur = $('dive-blur');
    D.cta = $('hero-cta');
    D.lineP = $('dive-line').querySelector('p');
    D.hint = $('scroll-hint');
    D.header = document.querySelector('.site-header');
    dive.sec = D.sec;
    pins.push(dive);
    D.probe = smallScreen(D.stage);

    layout();
    p = measureP();
    render();

    let raf = 0;
    const frame = () => {
      raf = 0;
      syncDive();
    };
    window.addEventListener('scroll', () => { if (!raf) raf = requestAnimationFrame(frame); }, { passive: true });

    let rraf = 0;
    const relayout = () => {
      rraf = 0;
      layout();
      p = measureP();
      render();
    };
    window.addEventListener('resize', () => { if (!rraf) rraf = requestAnimationFrame(relayout); });
    window.addEventListener('load', relayout);
  }

  /* ------------------------------------------------------------------ reveals */

  let io = null;

  function initReveals() {
    const items = document.querySelectorAll('.reveal');
    if (!root.classList.contains('anim') || !('IntersectionObserver' in window)) {
      items.forEach((el) => el.classList.add('in'));
      return;
    }
    io = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        if (en.isIntersecting) {
          en.target.classList.add('in');
          io.unobserve(en.target);
        }
      });
    }, { rootMargin: '0px 0px -10% 0px' });
    items.forEach((el) => io.observe(el));
  }

  // A button scroll skips the fade-ins: every section it passes, and the screen it lands on, is simply there.
  function revealBetween(from, to) {
    const lo = Math.min(from, to);
    const hi = Math.max(from, to) + window.innerHeight;
    const shown = [];
    document.querySelectorAll('.reveal:not(.in)').forEach((el) => {
      const r = el.getBoundingClientRect();
      const top = r.top + window.scrollY;
      const bottom = r.bottom + window.scrollY;
      if (bottom > lo && top < hi) {
        if (io) io.unobserve(el);
        el.classList.add('now', 'in');
        shown.push(el);
      }
    });
    if (shown.length) {
      void shown[0].offsetHeight;
      shown.forEach((el) => el.classList.remove('now'));
    }
  }

  /* ------------------------------------------------------------------ button scrolls */

  // A button scroll glides to its section, accelerating, then decelerating. When the way passes through the dive,
  // the dive plays on the way, like a quick scroll: the whole dive takes DIVE_MS, then the glide carries on.
  const DIVE_MS = 1300;

  let tok = 0;
  let gliding = false;

  // The header underline (set up in initNav). While a button glides somewhere, that link stays underlined,
  // and it stays on where the glide landed until the page is scrolled by hand.
  const spy = { held: false, id: null, endY: null, update() {} };
  const holdNav = (id) => {
    spy.held = true;
    spy.id = id;
    spy.endY = null;
    spy.update();
  };
  const landNav = () => {
    spy.endY = window.scrollY;
    spy.update();
  };
  const releaseNav = () => {
    spy.held = false;
    spy.endY = null;
    spy.update();
  };

  const stopGlide = () => {
    if (gliding) {
      tok++;
      gliding = false;
      if (flat) setFlat(false);
      releaseNav();
    }
  };
  window.addEventListener('wheel', stopGlide, { passive: true });
  window.addEventListener('touchstart', stopGlide, { passive: true });
  window.addEventListener('keydown', stopGlide);

  const maxScroll = () => Math.max(0, document.documentElement.scrollHeight - window.innerHeight);

  // Sections that stay pinned while they play: the dive, the steps and the guarantee coin. Each keeps
  // { sec, pinned, top, total, travel, over, land, flatAt, pinAt, seamless, sync } up to date: its page position, how far
  // it scrolls while pinned, how much of the section before it lies over (the guarantee starts on the laptop's screen),
  // and where a button glide lands in it (0 to 1).
  const pins = [];
  let flat = false;

  // A button glide doesn't play them. For the glide the page switches to its flat version (html.flat), where they are
  // finished and still, so the glide is one smooth move over the finished page. The coin's section is one still screen
  // (travel 0); the dive is its photo from top to bottom, travel pixels taller than a screen, which a scroll simply
  // passes over (flatAt maps a point of the pinned dive to the same view of the photo, pinAt maps back). When the glide
  // lands, the page switches back at the same spot. toFlat and fromFlat map a scroll position between the two pages.
  const pinned = () => pins.filter((s) => s.pinned).sort((a, b) => a.top - b.top);
  function toFlat(y) {
    let cut = 0;
    for (const s of pinned()) {
      if (y < s.top) break;
      cut -= s.over;
      if (y < s.top + s.total) return s.top - cut + (s.travel ? s.flatAt(y - s.top) : 0);
      cut += s.total - s.travel;
    }
    return y - cut;
  }
  function fromFlat(f) {
    let cut = 0;
    for (const s of pinned()) {
      const top = s.top - cut + s.over;
      if (f < top) break;
      if (s.travel && f < top + s.travel) return s.top + s.pinAt(f - top);
      if (!s.travel && s.land < 1 && f < top + 2) return s.top + s.land * s.total; // landed on its still screen
      cut += s.total - s.travel - s.over;
    }
    return f + cut;
  }
  // Whether a glide from a to b passes through (or starts inside) a pinned screen, and whether switching to the flat
  // page at y changes what's on the screen (then it cross-fades).
  const crossesPin = (a, b) => pinned().some((s) => Math.min(Math.max(a, b), s.top + s.total) - Math.max(Math.min(a, b), s.top) > 1);
  const changesView = (y) => pinned().some((s) => y > s.top + 1 && y < s.top + s.total - 1 && !(s.seamless && s.seamless(y - s.top)));

  function setFlat(on, at) {
    if (on === flat) return;
    const to = at !== undefined ? at : on ? toFlat(window.scrollY) : fromFlat(window.scrollY);
    flat = on;
    root.classList.toggle('flat', on);
    window.scrollTo(0, to);
    pins.forEach((s) => s.sync && s.sync());
    window.dispatchEvent(new Event('iceberg:jump')); // the water: the page jumped, it didn't scroll
  }

  // Runs fn, cross-fading the screen into its result where the browser can (a glide that starts in the middle of a
  // pinned section, which then shows its landing state).
  function swap(fn, fade) {
    if (fade && !reduce && document.startViewTransition) {
      try {
        return document.startViewTransition(fn).finished.catch(() => {});
      } catch (err) { /* run it plainly */ }
    }
    fn();
    return Promise.resolve();
  }

  // The scroll position after a given number of milliseconds, and how long the whole glide takes.
  function planGlide(from, to) {
    const dist = to - from;
    const plain = () => {
      const dur = Math.min(2000, Math.max(800, Math.abs(dist) * 0.38));
      return { dur, at: (ms) => from + dist * ease(clamp(ms / dur)) };
    };
    if (flat || !G || G.total <= 0) return plain();
    const a = G.top;
    const b = G.top + G.total;
    const lo = Math.min(from, to);
    const hi = Math.max(from, to);
    if (Math.min(hi, b) - Math.max(lo, a) < 0.03 * G.total) return plain();

    // Split the way at the dive's edges, in the order it is travelled: the part inside the dive plays at the dive's
    // pace, the rest glides at the normal pace (0.6 to 1.2 s).
    const cuts = [a, b].filter((x) => x > lo + 1 && x < hi - 1);
    const pts = [from].concat(dist > 0 ? cuts : cuts.reverse(), [to]);
    const parts = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const len = Math.abs(pts[i + 1] - pts[i]);
      const mid = (pts[i] + pts[i + 1]) / 2;
      const inside = mid >= a && mid <= b;
      const T = inside ? Math.max(300, (DIVE_MS * len) / G.total) : Math.min(1200, Math.max(600, len * 0.4));
      parts.push({ d: pts[i + 1] - pts[i], T, t0: 0 });
    }
    // Each part starts while the one before is still slowing down, so the glide never comes to a halt halfway.
    let t = 0;
    parts.forEach((pt, i) => {
      pt.t0 = t;
      if (parts[i + 1]) t += pt.T - 0.3 * Math.min(pt.T, parts[i + 1].T);
    });
    const last = parts[parts.length - 1];
    return {
      dur: last.t0 + last.T,
      at: (ms) => parts.reduce((y, pt) => y + pt.d * ease(clamp((ms - pt.t0) / pt.T)), from),
    };
  }

  function glide(from, to, my, done) {
    if (Math.abs(to - from) < 1) {
      gliding = false;
      if (done) done();
      return;
    }
    const plan = planGlide(from, to);
    const t0 = performance.now();
    gliding = true;
    const step = (now) => {
      if (my !== tok) return;
      const ms = Math.min(plan.dur, now - t0);
      window.scrollTo(0, plan.at(ms));
      syncDive(); // the dive's frame for exactly this position, painted together with it
      if (ms < plan.dur) requestAnimationFrame(step);
      else {
        gliding = false;
        if (done) done();
      }
    };
    requestAnimationFrame(step);
  }

  // Fetch and decode the Contact photo (and, where it shows, the iceberg cut out of it) before a glide reaches it.
  function warmContact() {
    document.querySelectorAll('.contact img').forEach((im) => {
      if (im.dataset.warm || !im.offsetWidth) return;
      im.dataset.warm = '1';
      im.loading = 'eager';
      if (im.decode) im.decode().catch(() => {});
    });
  }

  // How far below the top of the window a section lands: just under the fixed header. Contact starts with empty sky, so
  // there it is the first words that land under the header, closer to it where the screen is low, for the button to fit.
  function landing(el) {
    const header = document.querySelector('.site-header');
    const under = header ? header.offsetHeight : 0;
    if (el.id !== 'book') return under;
    const button = el.querySelector('[type="submit"]');
    const first = Math.min(...[$('contact-title'), $('contact-in')].map((x) => x.getBoundingClientRect().top));
    const room = button ? window.innerHeight - under - (button.getBoundingClientRect().bottom - first) : 32;
    return under + Math.max(0, Math.min(16, room - 16)) - (first - el.getBoundingClientRect().top);
  }

  function goTo(id) {
    if (id === 'book') warmContact();
    const el = id === 'top' ? null : $(id);
    if (id !== 'top' && !el) return;
    const my = ++tok;
    // Sections land just below the fixed header. A pinned section lands on its landing state (the guarantee: the coin in
    // its place and the whole promise there).
    const scene = el ? pins.find((s) => s.pinned && s.sec === el) : null;
    const endAt = () => {
      if (!el) return 0;
      if (scene) return flat ? toFlat(scene.top) : scene.top + scene.land * scene.total;
      return Math.max(0, Math.min(maxScroll(), el.getBoundingClientRect().top + window.scrollY - landing(el)));
    };
    const done = () => {
      // back to the pinned page at the same spot (a pinned section: exactly at its landing state, whatever the rounding)
      if (flat) setFlat(false, scene ? scene.top + scene.land * scene.total : undefined);
      landNav();
      if (el) el.focus({ preventScroll: true });
    };

    holdNav(id);
    if (reduce || !G) {
      const end = endAt();
      revealBetween(window.scrollY, end);
      window.scrollTo(0, end);
      done();
      return;
    }
    gliding = true;
    const go = () => {
      if (my !== tok) return;
      const start = window.scrollY;
      const end = endAt();
      revealBetween(start, end);
      glide(start, end, my, done);
    };
    const y = window.scrollY;
    if (!flat && crossesPin(y, endAt())) swap(() => setFlat(true), changesView(y)).then(go);
    else go();
  }

  function initScrollLinks() {
    // Load the Contact photo once the page is idle, so it is ready before anyone scrolls to it.
    window.addEventListener('load', () => {
      const later = window.requestIdleCallback || ((fn) => setTimeout(fn, 1500));
      later(warmContact);
    });
    document.addEventListener('click', (e) => {
      const a = e.target.closest ? e.target.closest('a[data-scroll]') : null;
      if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const id = a.getAttribute('data-scroll') || (a.getAttribute('href') || '').replace(/^#/, '');
      if (!id) return;
      e.preventDefault();
      goTo(id);
    });
  }

  /* ------------------------------------------------------------------ header: underline the section on screen */

  // The section on screen is the last one whose top has passed a line 30% down the screen below the header (at most
  // 240px down, so on tall screens a short section still counts once it reaches the top).
  // Section positions are measured up front and again whenever the page changes size, so a scroll only compares numbers.
  function initNav() {
    const nav = $('site-nav');
    if (!nav) return;
    const links = new Map();
    nav.querySelectorAll('a[href*="#"]').forEach((a) => links.set(a.getAttribute('href').split('#')[1], a));
    const ids = ['dive'].concat(Array.from(links.keys())).filter((id) => $(id));
    if (ids.length < 2) return;
    const header = document.querySelector('.site-header');
    let tops = [];
    let headH = 0;
    let current;

    const measure = () => {
      headH = header ? header.offsetHeight : 0;
      tops = ids.map((id) => ({ id, top: docTop($(id)) + (id === 'guarantee' ? coin.lead : 0) })).sort((a, b) => a.top - b.top);
    };
    const mark = (id) => {
      if (id === current) return;
      current = id;
      links.forEach((a, key) => {
        if (key === id) a.setAttribute('aria-current', 'location');
        else a.removeAttribute('aria-current');
      });
    };
    const update = () => {
      const y = window.scrollY;
      if (spy.held && spy.endY !== null && Math.abs(y - spy.endY) > 4) {
        spy.held = false; // scrolled by hand since the glide landed
        spy.endY = null;
      }
      if (spy.held) return mark(links.has(spy.id) ? spy.id : null);
      const line = y + headH + Math.min(0.3 * (window.innerHeight - headH), 240);
      let id = null;
      tops.forEach((s) => { if (s.top <= line) id = s.id; });
      if (y > 0 && y >= maxScroll() - 2) id = tops[tops.length - 1].id; // the very bottom shows the last section
      mark(id === 'dive' ? null : id); // nothing is underlined during the dive
    };
    spy.update = update;

    let raf = 0;
    const frame = () => {
      raf = 0;
      update();
    };
    window.addEventListener('scroll', () => { if (!raf) raf = requestAnimationFrame(frame); }, { passive: true });

    const remeasure = () => {
      measure();
      update();
    };
    let rraf = 0;
    window.addEventListener('resize', () => { if (!rraf) rraf = requestAnimationFrame(() => { rraf = 0; remeasure(); }); });
    window.addEventListener('load', remeasure);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(remeasure);
    onHeight(remeasure); // e.g. a FAQ answer has opened
    remeasure();
  }

  /* ------------------------------------------------------------------ header: slides away while scrolling down */

  // The bar slides up out of view while the page is scrolled down by hand, and back in as soon as it is scrolled up.
  // It stays in view at the very top, while a button glides, and after a glide lands (with its link underlined)
  // until the page is scrolled by hand. At the very top it is clear, over the sky (.top); when it comes back further
  // down it is a solid bar.
  function initBarHide() {
    const header = document.querySelector('.site-header');
    if (!header) return;
    // Book a call, always there: while the bar (with its Book a call) is away, the floating button rises in at the
    // bottom instead, from the end of the hero (which has its own) until Contact comes into view.
    // The guarantee has one of its own too: the floating one waits while that is on the screen.
    const pill = $('book-float');
    const contact = $('book');
    const own = document.querySelector('.g-act .btn');
    let ownTop = Infinity;
    let headH = 0;
    let max = 0;
    let lastY = window.scrollY;
    let heroEnd = 0;
    let contactTop = Infinity;
    const measure = () => {
      if (flat) return;
      headH = header.offsetHeight;
      max = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
      heroEnd = G ? G.top + K.cta[1] * G.total : 0.6 * window.innerHeight;
      contactTop = contact ? docTop(contact) : Infinity;
      ownTop = own && !coin.on ? docTop(own) : Infinity;
    };
    const ownInView = (y) => {
      const [from, to] = coin.on ? coin.button : [ownTop - window.innerHeight + 90, ownTop];
      return y > from && y < to;
    };
    let away = false;
    let pillOn = false;
    let clear = header.classList.contains('top');
    const canBeClear = clear;
    const theme = document.querySelector('meta[name="theme-color"]');
    const setClear = (on) => {
      if (on === clear || !canBeClear) return;
      clear = on;
      header.classList.toggle('top', on);
      if (theme) theme.content = on ? '#94B6D2' : '#061725'; // the phone's own bars follow: sky, then deep water
    };
    const set = (hide) => {
      if (hide !== away) {
        away = hide;
        header.classList.toggle('away', hide);
        if (hide) setTimeout(() => { if (away) setClear(false); }, 460); // once it is out of sight
      }
      if (window.scrollY < 8) setClear(true);
      else if (!away && (gliding || spy.held || window.scrollY < lastY - 0.5 || window.scrollY > headH * 2)) setClear(false);
      const y = window.scrollY;
      const on = hide && y > heroEnd && y + 0.85 * window.innerHeight < contactTop && !ownInView(y);
      if (pill && on !== pillOn) {
        pillOn = on;
        pill.classList.toggle('on', on);
      }
    };
    let travel = 0; // how far the page has moved in its current direction
    const frame = () => {
      const y = Math.min(Math.max(window.scrollY, 0), max); // ignores the rubber-band bounce at either end
      const dy = y - lastY;
      if (gliding || spy.held || y < headH) {
        travel = 0;
        set(false);
      } else if (dy) {
        if ((dy > 0) !== (travel > 0)) travel = 0;
        travel += dy;
        if (travel > 12) set(true);
        else if (travel < -8) set(false);
        else set(away); // the floating button also hides once Contact comes into view
      }
      lastY = y;
    };
    let raf = 0;
    window.addEventListener('scroll', () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; frame(); }); }, { passive: true });
    header.addEventListener('focusin', () => set(false)); // tabbing to a link brings it back
    if (window.scrollY > 8) setClear(false); // the page was opened further down
    let rraf = 0;
    window.addEventListener('resize', () => { if (!rraf) rraf = requestAnimationFrame(() => { rraf = 0; measure(); }); });
    window.addEventListener('load', measure);
    onHeight(measure);
    measure();
  }

  /* ------------------------------------------------------------------ the 3D scenes (WebGL 2): what they share */

  // Whether this device gets them: WebGL 2 on a real graphics card, motion allowed, and no data saver. Without a graphics
  // card (some old PCs, and the robots that test page speed) WebGL is drawn by the processor, very slowly, so those keep
  // the page without them: plain light, a flat strip of film, the steps as three rows, a flat picture of the coin.
  // Add ?gl to the address to force them on for tests.
  const forced = /[?&]gl(=|&|$)/.test(location.search);
  let gpuOk = null;
  function gpu() {
    if (gpuOk !== null) return gpuOk;
    gpuOk = false;
    try {
      if (reduce) return false;
      if (forced) return (gpuOk = true);
      const net = navigator.connection;
      if (net && net.saveData) return false;
      const ctx = document.createElement('canvas').getContext('webgl2');
      if (!ctx) return false;
      const dbg = ctx.getExtension('WEBGL_debug_renderer_info');
      const name = dbg ? String(ctx.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : '';
      const lose = ctx.getExtension('WEBGL_lose_context');
      if (lose) lose.loseContext();
      gpuOk = !/swiftshader|llvmpipe|softpipe|software|basic render/i.test(name);
    } catch (e) {
      gpuOk = false;
    }
    return gpuOk;
  }

  // Runs fn once the page has loaded and the browser is idle (or after `ms` at the latest).
  function whenIdle(fn, ms) {
    const go = () => (window.requestIdleCallback ? requestIdleCallback(fn, { timeout: ms }) : setTimeout(fn, 600));
    if (document.readyState === 'complete') go();
    else window.addEventListener('load', go);
  }

  // Tells fn(true) when el comes within `margin` of the screen, and fn(false) when it leaves. (root: document makes the
  // margin count in a frame on another site too, such as a preview of this page.)
  function watchNear(el, margin, fn) {
    const told = (en) => fn(en[en.length - 1].isIntersecting);
    let eye;
    try {
      eye = new IntersectionObserver(told, { root: document, rootMargin: margin });
    } catch (err) { // older browsers only take an element there
      eye = new IntersectionObserver(told, { rootMargin: margin });
    }
    eye.observe(el);
    return eye;
  }

  const scene = (name) => import(new URL('gl/' + name + '.js', HERE).href);
  const pictures = new Map();
  function picture(path) { // a picture from assets/, loaded once
    if (!pictures.has(path)) {
      pictures.set(path, new Promise((ok, no) => {
        const im = new Image();
        im.decoding = 'async';
        im.onload = () => (im.decode ? im.decode().catch(() => {}) : Promise.resolve()).then(() => ok(im));
        im.onerror = () => no(new Error('not loaded: ' + path));
        im.src = new URL('../' + path, HERE).href;
      }));
    }
    return pictures.get(path);
  }

  // How long the browser takes from one frame to the next while nothing is drawn: 8 to 17 ms, or 33 where it saves power (a
  // phone or a laptop low on battery). Only frames that come later than `late` are slow because of the drawing. cut: the
  // share of the full resolution that the scenes have found they can draw at here; the next one starts with it.
  const pace = { late: 24, cut: 1 };
  function takePace() {
    const gaps = [];
    let last = 0;
    const tick = (now) => {
      if (last) gaps.push(now - last);
      last = now;
      if (gaps.length < 24) requestAnimationFrame(tick);
      else {
        const gap = gaps.sort((a, b) => a - b)[6];
        if (gap > 28 && gap < 40) pace.late = 1.45 * gap;
      }
    };
    requestAnimationFrame(tick);
  }

  // Some work for the scenes is done only once but takes longer than a frame: making a scene, handing its pictures to the
  // graphics card, and above all its first frame (that is when the card's own programs are made, on an iPhone too). In the
  // middle of a swipe the picture would stall. So everything is done ahead of time, one piece after another, while the
  // page stands still: `await turn()` before each piece. Only a scene that is about to come up (soon) doesn't wait.
  let movedAt = -1e9; // when the page last moved
  let held = false; // a finger is on the screen
  window.addEventListener('scroll', () => { movedAt = performance.now(); }, { passive: true });
  window.addEventListener('touchstart', () => { held = true; }, { passive: true });
  ['touchend', 'touchcancel'].forEach((t) => window.addEventListener(t, (e) => { held = e.touches.length > 0; }, { passive: true }));
  const waiting = [];
  let calling = false;
  function call() {
    const still = !held && performance.now() - movedAt > 160;
    const first = Math.max(waiting.findIndex((w) => w.soon()), still ? 0 : -1);
    if (first < 0) {
      setTimeout(call, 40);
      return;
    }
    const { soon, ok } = waiting.splice(first, 1)[0];
    const go = () => {
      ok();
      calling = waiting.length > 0;
      if (calling) setTimeout(call, 0);
    };
    if (window.requestIdleCallback && !soon()) requestIdleCallback(go, { timeout: 200 });
    else setTimeout(go, 0);
  }
  const turns = (soon) => () => new Promise((ok) => {
    waiting.push({ soon, ok });
    if (calling) return;
    calling = true;
    setTimeout(call, 0);
  });

  /* One scene's life. It is made ready while the page is still at rest, with its canvas and its first frame, and draws only
     while its section is on (or close to) the screen and the tab is visible. Far away it gives its graphics memory back,
     so a phone never holds much more than it needs.
     - el: the section; load(turn): makes the scene, a promise of an object with warm(), which draws everything it has once,
       unseen, and rest(), which lets go of its memory
     - size(scene, dpr): called before the first frame, after a change of size, and when the section comes back
     - frame(scene, now, dt, odd): one frame (odd: true on every second one, for what may move at half the rate, and
       whenever it has to be drawn)
     - settle(): ends its moves at once, where the scroll says; called when the section leaves the screen or comes back,
       perhaps in one jump (End, the scrollbar), because the next scene may stand on this one
     If frames keep coming late, it draws fewer pixels, in three steps; if that doesn't help, something else is slow, and
     it draws them all again. */
  function stageScene({ el, load, size, frame, settle, area, most = 3.2e6, sharp = (dpr) => Math.min(dpr, 2) }) {
    let sc = null;
    let asked = false;
    let near = false;
    let soon = false;
    let far = true;
    let sized = false;
    let raf = 0;
    let last = 0;
    let odd = false;
    let slow = 0; // frames that came late, less those that didn't
    let gap = 0; // the time from frame to frame, on average
    let cut = 0; // the share of the full resolution
    let before = 0; // the gap at full resolution
    let done = forced;
    const turn = turns(() => soon);
    const draw = (now) => { if (sc && sized) frame(sc, now, 0, true); };
    const grow = () => {
      sized = true;
      if (!cut) cut = pace.cut;
      const [w, h] = area();
      size(sc, Math.min(sharp(window.devicePixelRatio || 1), Math.sqrt(most / Math.max(1, w * h))) * cut);
    };
    // The canvas at its size and one unseen frame, ahead of time.
    const prepare = async () => {
      await turn();
      if (!sc || sized || far) return;
      grow();
      await turn();
      if (!sc || !sized) return;
      sc.warm();
      if (near) draw(performance.now());
    };
    const loop = (now) => {
      raf = 0;
      if (!near || document.hidden) return;
      raf = requestAnimationFrame(loop);
      odd = !odd;
      const dt = Math.min(0.05, last ? (now - last) / 1000 : 0.016);
      const fresh = !!sc && !sized; // a change of size empties the canvas: it is drawn in this very frame
      if (fresh) grow();
      if (last) {
        gap += (Math.min(200, now - last) - gap) * (gap ? 0.06 : 1);
        slow = Math.max(0, slow + (now - last > pace.late ? 1 : -1));
      }
      last = now;
      frame(sc, now, dt, odd || fresh);
      if (slow > 18 && sc && !done) {
        if (cut === 1) before = gap;
        if (cut > 0.5) pace.cut = cut *= 0.78;
        else {
          done = true;
          if (before && gap > 0.85 * before) pace.cut = cut = 1;
        }
        slow = 0;
        sized = false;
      }
    };
    const wake = () => {
      if (near && !raf && !document.hidden) {
        last = 0;
        raf = requestAnimationFrame(loop);
      }
    };
    const fetchIt = () => {
      if (asked || !gpu()) return;
      asked = true;
      load(turn).then((made) => {
        sc = made;
        sized = false;
        wake();
        prepare();
      }).catch((err) => { if (window.console) console.error(err); });
    };
    if ('IntersectionObserver' in window) {
      watchNear(el, '20% 0px 20% 0px', (is) => {
        if (is !== near && settle && !flat) settle();
        near = is;
        if (near) wake();
      });
      watchNear(el, '80% 0px 80% 0px', (is) => { soon = is; });
      watchNear(el, '250% 0px 250% 0px', (is) => {
        far = !is;
        if (is) {
          fetchIt();
          if (sc) prepare();
        } else if (sc && sized) {
          turn().then(() => {
            if (!far || !sc || !sized) return;
            sized = false;
            sc.rest();
          });
        }
      });
    }
    whenIdle(() => {
      far = false; // made ready now, wherever it is: let go of again once it has been near and is far away
      fetchIt();
    }, 4000);
    document.addEventListener('visibilitychange', wake);
    return {
      wake,
      away: () => !near,
      resize() {
        sized = false;
        wake();
        if (sc && !near) prepare();
      },
      drop() { sc = null; },
      reload() {
        if (!sc) return;
        sc = null;
        asked = false;
        fetchIt();
      },
      draw,
    };
  }

  // Runs fn when the page's height has changed and come to rest (an answer of the FAQ changes it twice: as it sets off and
  // as it arrives, 480 ms later).
  function onHeight(fn) {
    if (!('ResizeObserver' in window)) return;
    let timer = 0;
    new ResizeObserver(() => {
      clearTimeout(timer);
      timer = setTimeout(fn, 560);
    }).observe(document.body);
  }

  // Runs fn (once a frame at most) whenever the page's layout may have changed.
  function onLayout(fn) {
    let raf = 0;
    const queue = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; fn(); }); };
    window.addEventListener('resize', queue);
    window.addEventListener('load', queue);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(queue);
    onHeight(queue);
  }

  // The mouse, from -1 to 1 across and down the screen; null while there is none (touch screens).
  const mouse = { x: null, y: null };
  window.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse' && e.pointerType !== 'pen') return;
    mouse.x = e.clientX;
    mouse.y = e.clientY;
  }, { passive: true });
  document.addEventListener('mouseleave', () => { mouse.x = mouse.y = null; });

  // The water (gl/water.js): loaded once the page is idle, or as soon as the deep part comes near the screen.
  function initWater() {
    const deep = document.querySelector('.deep');
    if (!deep || !root.classList.contains('anim')) return;
    let asked = false;
    let soon = false;
    const load = () => {
      if (asked || !gpu()) return;
      asked = true;
      scene('water').then((m) => m.createWater(deep, { pace, turn: turns(() => soon) })).catch((err) => { if (window.console) console.error(err); });
    };
    whenIdle(load, 3000);
    if ('IntersectionObserver' in window) {
      const eye = watchNear(deep, '60% 0px 60% 0px', (is) => {
        if (!is) return;
        eye.disconnect();
        soon = true;
        load();
      });
    }
  }

  /* ------------------------------------------------------------------ the ads reel */

  // With motion on and a graphics card, the row of sample ads becomes a loop of see-through 35mm film standing in the
  // water, with the ads as its frames (gl/reel.js). Drag or swipe it, scroll it sideways on a trackpad, use the arrows
  // (buttons, or the keys once it has focus), or click an ad at the side to bring it to the front. The ads' own <figure>s
  // stay on the page, unseen, for screen readers. Places on the film are measured in ad heights.
  function initReel() {
    const sec = $('ads');
    const row = $('ads-row');
    const foot = $('ads-foot');
    if (!sec || !row || !foot || !root.classList.contains('anim') || !gpu()) return;
    const imgs = Array.from(row.querySelectorAll('.ad img')).slice(0, 12);
    if (imgs.length < 2) return;

    const el = (tag, cls, more) => Object.assign(document.createElement(tag), { className: cls }, more);
    const view = el('div', 'reel-view', { tabIndex: 0 });
    view.setAttribute('role', 'group');
    view.setAttribute('aria-roledescription', 'carousel');
    view.setAttribute('aria-label', 'Sample ads: use the left and right arrow keys to turn the reel');
    const canvas = el('canvas', 'reel-canvas');
    canvas.setAttribute('aria-hidden', 'true');
    view.append(canvas);
    const arrow = (d) => '<svg width="30" height="22" viewBox="0 0 30 22" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true" focusable="false"><path d="' + d + '"/></svg>';
    const nav = el('div', 'reel-nav');
    const prev = el('button', 'btn btn-ice reel-btn', { type: 'button', innerHTML: arrow('M30 11H2M12 1 2 11l10 10') });
    prev.setAttribute('aria-label', 'Previous ad');
    const next = el('button', 'btn btn-ice reel-btn', { type: 'button', innerHTML: arrow('M0 11h28M18 1l10 10-10 10') });
    next.setAttribute('aria-label', 'Next ad');
    const count = el('span', 'reel-count');
    count.setAttribute('aria-live', 'polite');
    nav.append(prev, next, count);
    row.after(view);
    foot.prepend(nav);
    sec.classList.add('has-reel');

    const GAP = 0.055; // between two ads (as in reel.js)
    const mid = []; // each ad's middle on the film
    let set = GAP / 2;
    imgs.forEach((im) => {
      const w = im.width / im.height;
      mid.push(set + w / 2);
      set += w + GAP;
    });
    set -= GAP / 2; // one round of the ads

    const SWIFT = 8.4; // how the film follows its target: this for the arrows and a fling,
    const SOFT = 3.7; // this for the first sweep in
    const film = follower(SWIFT); // film.at: the place on the film that faces us
    film.set(mid[0]);
    let target = film.at;
    let drawnAt = target; // where it was drawn last, for its blur
    let drag = null;
    let wheelHold = false;
    let unit = 400; // an ad's height at the front, in pixels
    const wrap = (d) => d - set * Math.round(d / set);
    const nearest = (at) => mid.reduce((best, m, i) => {
      const d = wrap(m - at);
      return Math.abs(d) < Math.abs(best.d) ? { i, d } : best;
    }, { i: 0, d: Infinity });
    const snap = (at) => at + nearest(at).d;

    let shown = -1;
    function label() {
      const { i } = nearest(target);
      if (i === shown) return;
      shown = i;
      count.textContent = i + 1 + '/' + mid.length;
    }
    function step(n) {
      const { i, d } = nearest(target);
      const to = (i + n + mid.length) % mid.length;
      const way = (((mid[to] - mid[i]) * n) % set + set) % set || set;
      target += d + n * way;
      film.w = SWIFT;
      label();
      life.wake();
    }

    let sc = null; // the film, once made
    const life = stageScene({
      el: view,
      area: () => [view.clientWidth, view.clientHeight],
      async load(turn) {
        const [mod, ...ads] = await Promise.all([
          scene('reel'),
          ...imgs.map((im) => picture(im.getAttribute('src').replace(/^.*assets\//, '')).then((img) => ({ img, ratio: im.width / im.height }))),
          document.fonts.load("600 40px 'Special Gothic'"),
        ]);
        ads.pop(); // the font
        sc = await mod.createReel(canvas, { ads, font: "'Special Gothic'", lost: plain, turn });
        requestAnimationFrame(enter);
        return sc;
      },
      size(reel, dpr) {
        const w = view.clientWidth;
        const h = view.clientHeight;
        const phone = window.matchMedia('(max-aspect-ratio: 20/21)').matches; // the same limit as in site.css
        unit = phone ? h / 1.72 : 0.47 * h; // (--reel-h in site.css)
        reel.size(w, h, dpr, { unit, cy: (phone ? 0.51 : 0.6) * h });
      },
      frame(reel, now, dt, odd) {
        let moving = !!drag || wheelHold;
        if (!moving && target !== film.at) {
          moving = true;
          film.step(target, dt);
          if (Math.abs(target - film.at) < 0.0002 && Math.abs(film.v) < 0.002) {
            film.set(target);
            film.w = SWIFT;
          }
        }
        // While it runs, a picture shows the bit of its way that a camera would catch: 1/90 of a second.
        const speed = dt ? (film.at - drawnAt) / dt : 0;
        drawnAt = film.at;
        if (reel && (moving || odd)) reel.draw(film.at, now / 1000, speed / 90);
      },
    });
    const under = (e) => {
      const r = view.getBoundingClientRect();
      return sc ? sc.under(e.clientX - r.left, e.clientY - r.top) : null;
    };

    // The browser took the graphics memory back, or the film could not be made: the flat strip instead.
    function plain() {
      life.drop();
      sc = null;
      view.remove();
      nav.remove();
      sec.classList.remove('has-reel');
    }

    // The first time it comes into view, the film runs in from the side (not during a button glide).
    function enter() {
      const go = () => {
        view.classList.add('in');
        if (gliding || flat) return;
        film.set(target - 1.9);
        film.w = SOFT;
        drawnAt = film.at;
        life.wake();
      };
      if (!('IntersectionObserver' in window)) return go();
      const seen = new IntersectionObserver((en) => {
        if (!en[en.length - 1].isIntersecting) return;
        seen.disconnect();
        go();
      }, { threshold: 0.12 });
      seen.observe(view);
      return undefined;
    }

    // Drag and swipe. A mostly sideways move turns the reel; up and down is left to the page (touch-action: pan-y).
    view.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      drag = null;
      const start = { id: e.pointerId, x0: e.clientX, y0: e.clientY, p0: film.at, vx: 0, lx: e.clientX, lt: performance.now() };
      const move = (ev) => {
        if (ev.pointerId !== start.id) return;
        const dx = ev.clientX - start.x0;
        if (!drag) {
          if (Math.abs(dx) < 6 || Math.abs(dx) < Math.abs(ev.clientY - start.y0)) return;
          drag = start;
          start.x0 = ev.clientX;
          start.p0 = film.at;
          view.classList.add('drag');
          try { view.setPointerCapture(start.id); } catch (err) { /* fine */ }
        }
        const now = performance.now();
        start.vx = 0.7 * start.vx + 0.3 * (((ev.clientX - start.lx) / Math.max(1, now - start.lt)) * 1000);
        start.lx = ev.clientX;
        start.lt = now;
        target = start.p0 - (ev.clientX - start.x0) / unit;
        film.set(target);
        label();
        life.wake();
      };
      const up = (ev) => {
        if (ev.pointerId !== start.id) return;
        ['pointermove', 'pointerup', 'pointercancel', 'lostpointercapture'].forEach((t, k) => view.removeEventListener(t, k ? up : move));
        view.classList.remove('drag');
        if (drag) {
          drag = null;
          const v = performance.now() - start.lt > 80 ? 0 : -start.vx / unit; // a fling carries on by up to two ads
          target = snap(film.at + Math.max(-1.7, Math.min(1.7, v * 0.2)));
          film.v = v;
        } else if (ev.type === 'pointerup') {
          const at = under(ev); // a click on an ad at the side brings it to the front
          if (at !== null && Math.abs(at) > 0.25) target = snap(film.at + at);
        }
        film.w = SWIFT;
        label();
        life.wake();
      };
      view.addEventListener('pointermove', move);
      ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((t) => view.addEventListener(t, up));
    });
    view.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'mouse' && !drag) view.classList.toggle('near', under(e) !== null);
    });

    // Sideways scrolling on a trackpad (or Shift and the wheel) turns the reel; up and down scrolls the page.
    let wheelT = 0;
    view.addEventListener('wheel', (e) => {
      const dx = e.deltaX || (e.shiftKey ? e.deltaY : 0);
      if (!dx || Math.abs(dx) < Math.abs(e.shiftKey ? 0 : e.deltaY)) return;
      e.preventDefault();
      target = film.at + (dx * (e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? view.clientWidth : 1)) / unit;
      film.set(target);
      wheelHold = true;
      clearTimeout(wheelT);
      wheelT = setTimeout(() => {
        wheelHold = false;
        target = snap(film.at);
        label();
      }, 160);
      label();
      life.wake();
    }, { passive: false });

    prev.addEventListener('click', () => step(-1));
    next.addEventListener('click', () => step(1));
    view.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      e.preventDefault();
      step(e.key === 'ArrowLeft' ? -1 : 1);
    });
    label();
    let [w0, h0] = [0, 0];
    onLayout(() => {
      if (view.clientWidth === w0 && view.clientHeight === h0) return;
      [w0, h0] = [view.clientWidth, view.clientHeight];
      life.resize();
    });
  }

  /* ------------------------------------------------------------------ how it works: the laptop in the deep */

  // With motion on, a graphics card and a big enough screen, the steps section is pinned for about four screens (.h-pin in
  // site.css). It starts as a plain screen with the heading: the screen of a laptop (a phone, on screens held upright),
  // seen from so close that it fills the view. Scrolling pulls the view back out of it into the deep, where the laptop
  // floats with a blank screen, and the steps slide past in front of it one after another. With the second step, fish hooks
  // come down around it; with the third, most of their lines are cut and they sink, while the winners grow brighter. Then
  // the winners are pulled up, the guarantee's coin appears on the screen, and the view goes back into it: the coin comes
  // to the middle of the page, where the next section plays on with it (see the guarantee coin). gl/device.js draws the
  // laptop, the phone and the hooks.
  // The view goes with the scroll, a touch behind it, so wheel steps don't jump. The steps don't: the scroll only says
  // which one is in front, and each slides in by itself, at its own pace (site.css), so its words never race past or stop
  // halfway, and the browser can move them without this script. The device turns and the hooks come after them on springs.
  // A button glide lands on the first step (land); on its flat page the section is one still screen of that.
  // look: where the coin on the screen is, from the middle of the page (x, y), how big (s) and how clear (a).
  const how = {
    on: false, pinned: false, top: 0, total: 0, travel: 0, over: 0, land: 0.3, sec: null, sync: null, seamless: null, catchUp: null, look: { x: 0, y: 0, s: 1, a: 1 },
  };
  const HOW_RUN = 4; // how long it plays, in screens of scroll
  const COIN_LEAD = 0.9; // the last part of it, over which the guarantee's section is already there, holding the coin

  function initHow() {
    const sec = $('how');
    const stage = $('h-stage');
    const canvas = $('h-device');
    const head = $('how-title');
    const list = $('h-steps');
    if (!sec || !stage || !canvas || !head || !list || !root.classList.contains('anim') || !gpu()) return;
    const steps = Array.from(list.children);
    const nums = Array.from($('h-nums').children);
    how.on = true;
    how.sec = sec;
    pins.push(how);
    const probe = smallScreen(stage);
    // Each line of the titles gets a streak of itself, which shows while it slides (.run in site.css).
    const streaks = Array.from(list.querySelectorAll('.l1, .l2'), (line) => {
      const run = document.createElement('canvas');
      run.className = 'run';
      const is = document.createElement('span');
      is.className = 'is';
      is.append(...line.childNodes);
      line.append(is, run);
      return run;
    });
    // The streak: the line's own words, blurred along their way, as far as the canvas reaches past them on both sides.
    function paint(run) {
      const line = run.parentNode;
      const style = getComputedStyle(line);
      const k = Math.min(1.5, window.devicePixelRatio || 1); // finer than this is not seen
      const spare = document.createElement('canvas');
      spare.width = run.width = Math.ceil(run.offsetWidth * k);
      spare.height = run.height = Math.ceil(run.offsetHeight * k);
      if (!run.width || !run.height) return;
      let c = run.getContext('2d');
      let d = spare.getContext('2d');
      c.scale(k, k);
      c.font = style.fontWeight + ' ' + style.fontSize + ' ' + style.fontFamily;
      if ('letterSpacing' in c) c.letterSpacing = style.letterSpacing;
      c.fillStyle = style.color;
      const { fontBoundingBoxAscent: rise, fontBoundingBoxDescent: fall } = c.measureText(line.textContent);
      c.fillText(line.textContent, 0, (line.offsetHeight + rise - fall) / 2 - run.offsetTop);
      c.setTransform(1, 0, 0, 1, 0, 0);
      // Averaged with itself, moved by 1, 2, 4… 32 steps: 64 pictures of it side by side.
      for (let i = 0; i < 6; i++) {
        d.globalAlpha = 0.5;
        d.globalCompositeOperation = 'copy';
        d.drawImage(c.canvas, 0, 0);
        d.globalCompositeOperation = 'lighter';
        d.drawImage(c.canvas, (-2 * run.offsetLeft * k * 2 ** i) / 64, 0);
        [c, d] = [d, c];
      }
      c.globalAlpha = 1; // and laid over itself: bright things stay bright in a real one
      c.globalCompositeOperation = 'source-over';
      c.drawImage(c.canvas, 0, 0);
      spare.width = spare.height = 0;
    }

    // The timeline, in screens of scroll while pinned.
    const RUN = HOW_RUN;
    const OUT = [0, 0.8]; // the view pulls back out of the screen
    const IN = [3.2, RUN]; // and goes back into it
    const HEAD = [0.42, 0.62]; // the heading goes out as the first step comes in
    const NEXT = [0.6, 1.46, 2.32, 3.12]; // from here on the next step is in front (after the last, none)
    const REEL = [2.98, 3.4]; // the last hooks are pulled up
    const COIN = [3.27, 3.5]; // the coin appears on the screen
    const middle = (i) => (NEXT[i] + NEXT[i + 1]) / 2; // the middle of step i's stretch
    how.land = middle(0) / RUN;

    // The device's screen at rest: its width and centre (sw, cx, cy), the zoom at which it covers the whole stage, its
    // round corners too (z1), and the stage's size (W, L; H is the small viewport's height).
    let M = null;
    let kind = null;
    function measure() {
      if (flat) return; // a glide's flat page: keep the pinned page's measurements
      const W = stage.clientWidth || window.innerWidth;
      const H = probe.offsetHeight || window.innerHeight;
      const phone = window.matchMedia('(max-aspect-ratio: 4/5)').matches; // the same limit as in site.css
      const ratio = phone ? 2.17 : 0.639; // the screen's height / width (SCREEN in device.js)
      const sw = phone ? Math.min(0.65 * W, (0.75 * H) / ratio) : Math.min(0.445 * W, 0.72 * H);
      const pin = H >= 480 && sw >= (phone ? 170 : 300);
      if (pin !== how.pinned) {
        how.pinned = pin;
        root.classList.toggle('h-pin', pin);
        if (!pin) {
          head.style.cssText = '';
          M = null;
        }
      }
      if (!pin) return;
      sec.style.setProperty('--h-run', Math.round(RUN * H) + 'px');
      const L = stage.offsetHeight || H;
      const sh = sw * ratio;
      const cy = Math.round(H * (phone ? 0.47 : 0.36));
      const pad = parseFloat(getComputedStyle(head).paddingLeft) || 18;
      // The steps' titles are as wide as `wide`. In front of the laptop, a step (0.405 of that high, and its text) starts
      // near the top of the blank screen and ends on it, so its words are never read over the keyboard.
      const sy = phone ? cy - 0.37 * sh : cy - 0.5 * sh + 0.017 * H;
      const wide = phone ? W - 2 * pad : Math.min(0.5 * W, (cy + 0.5 * sh - sy - 8) / 0.54);
      const ns = phone ? Math.min(0.3 * H, 0.92 * sw) : 1.02 * H; // the numbers' font size (they stand 0.715 of it high)
      M = { W, H, L, phone, sw, cx: W / 2, cy, z1: (phone ? 1.08 : 1.05) * Math.max(W / sw, (2 * L - H) / sh) };
      M.lz = Math.log(M.z1);
      const set = (k, v) => stage.style.setProperty(k, Math.round(v) + 'px');
      set('--sm', wide);
      set('--gap', Math.max(0.92 * W, 0.62 * W + 0.5 * wide)); // from one step to the next
      const foot = cy + 0.435 * sh; // and there, the line that the icon and the number stand on
      set('--sy', sy);
      set('--ns', ns);
      set('--nx', phone ? (W - sw) / 2 + 0.085 * sw : 0.03 * W);
      set('--ny', phone ? foot - 0.715 * ns : 0.13 * H);
      set('--slot', foot - sy);
      const small = (phone ? 0.84 : 0.925) * sw; // the small print of a step stays inside the screen
      set('--sw', small);
      set('--in', (wide - small) / 2);
      how.top = docTop(sec);
      how.total = Math.max(1, sec.offsetHeight - stage.offsetHeight);
    }

    const target = () => {
      if (flat || !how.pinned) return how.land;
      return clamp((window.scrollY - how.top) / how.total);
    };
    // Which step is in front: -1 (the first still off to the right) to 3 (the last gone off to the left). A step only goes
    // back a little further up than it came, so it doesn't flicker when the page stops right there.
    let front = -1;
    function bring(u, still) {
      let k = front;
      while (k < 3 && u > NEXT[k + 1] + 0.015) k++;
      while (k > -1 && u < NEXT[k] - 0.015) k--;
      if (k === front) return;
      const [low, high] = [Math.min(k, front), Math.max(k, front)];
      front = k;
      [steps, nums].forEach((row) => row.forEach((el, i) => {
        if (still || (i > low && i < high)) el.classList.add('still'); // at once, not sliding; so does one that is jumped over
        el.dataset.at = i < k ? 'past' : i > k ? 'next' : 'here';
      }));
      if (!still && high - low < 2) return;
      void stage.offsetWidth;
      [steps, nums].forEach((row) => row.forEach((el) => el.classList.remove('still')));
    }
    [steps, nums].forEach((row) => row.forEach((el) => { el.dataset.at = 'next'; }));
    // How close the view is: z1 (inside the screen) to 1 (the laptop at rest). Out of the screen it starts at speed and
    // settles. Back in, it eases in and out with the coin; where the guarantee doesn't meet it there (it isn't pinned),
    // it gathers speed and ends inside the screen, on plain page, so that no pause shows.
    function zoomAt(u) {
      if (u > IN[0] && coin.over) return Math.exp(M.lz * smooth(IN[0], IN[1], u));
      const t = u <= IN[0] ? 1 - clamp((u - OUT[0]) / (OUT[1] - OUT[0])) : clamp((u - IN[0]) / (IN[1] - IN[0]));
      return Math.exp(M.lz * t * t * t);
    }

    // The heading, for a progress q (0 to 1): it sits on the screen it starts on, and goes with it.
    let drawn = -1;
    let gone = false;
    function render(q) {
      if (!M || q === drawn) return;
      drawn = q;
      const u = q * RUN;
      if (gone && u > HEAD[1]) return;
      gone = u > HEAD[1];
      const z = zoomAt(u);
      const t = (z - 1) / (M.z1 - 1); // 1 inside the screen, 0 at rest
      head.style.opacity = (1 - smooth(HEAD[0], HEAD[1], u)).toFixed(3);
      head.style.transform = 'translate3d(0,' + ((M.cy - M.H / 2) * (1 - t)).toFixed(2) + 'px,0) scale(' + (z / M.z1).toFixed(4) + ')';
    }

    // The device's side: where the view is, how far it is turned, and the hooks.
    let aimX = 0; // the laptop turns a little towards the mouse
    let aimY = 0;
    const facing = follower(4.6); // the step that the device is turned for
    const fishing = follower(3.4); // the hooks: 0 none, 1 all of them down, 2 only the winners left
    function show(sc, q, now) {
      const u = q * RUN;
      const z = zoomAt(u);
      const t = (z - 1) / (M.z1 - 1);
      const away = 1 - Math.log(z) / M.lz; // 0 inside the screen, 1 at rest
      const lean = Math.max(-1, Math.min(1, (u - 1.86) / 1.26)); // it also turns a little all the way through, with the scroll
      const s = now / 1000;
      const calm = away * away;
      const cx = M.cx + Math.sin(s * 0.37) * 0.006 * M.W * calm;
      const cy = M.cy + (M.H / 2 - M.cy) * t + Math.sin(s * 0.62) * 0.008 * M.H * calm;
      sc.draw({
        z: Math.min(z, M.z1),
        cx,
        cy,
        glass: smooth(0.05, 0.75, away),
        yaw: ((M.phone ? 0.2 : 0.105) * (1 - facing.at) - (M.phone ? 0.06 : 0.03) * lean + 0.02 * Math.sin(s * 0.29) + aimX) * calm,
        pitch: (0.012 * Math.sin(s * 0.41) + aimY) * calm,
        hook: fishing.at,
        up: clamp((u - REEL[0]) / (REEL[1] - REEL[0])),
        time: s,
      });
      how.look = { x: cx - M.W / 2, y: cy - M.H / 2, s: z / M.z1, a: smooth(COIN[0], COIN[1], u) };
      if (coin.over) coin.follow();
    }

    // The coin's place while the laptop itself isn't drawn (not loaded yet, or lost).
    function follow(at) {
      const u = at * RUN;
      const z = zoomAt(u);
      const t = (z - 1) / (M.z1 - 1);
      how.look = { x: M.cx - M.W / 2, y: (M.cy - M.H / 2) * (1 - t), s: z / M.z1, a: smooth(COIN[0], COIN[1], u) };
      coin.follow();
    }

    const view = follower(coarse ? 22 : 14); // how far the scene has played, 0 to 1: the scroll, a touch behind
    let begun = false;
    let shownAt = -1; // the state it was drawn in last
    const life = stageScene({
      el: sec,
      area: () => [stage.clientWidth, stage.clientHeight],
      load: async (turn) => {
        if (!M) measure();
        kind = M && M.phone ? 'phone' : 'laptop';
        const big = (window.innerWidth * Math.min(2, window.devicePixelRatio || 1)) > 1700;
        const [mod, caustic, image] = await Promise.all([
          scene('device'), picture('img/caustic.webp'), kind === 'laptop' ? picture('img/laptop-' + (big ? 2400 : 1600) + '.webp') : null, document.fonts.ready,
        ]);
        await turn();
        streaks.forEach(paint);
        return mod.createDevice(canvas, { kind, image, caustic, lost: () => life.drop(), turn });
      },
      size(sc, dpr) {
        if (M) sc.size(M.W, M.L, dpr, M.sw);
      },
      frame(sc, now, dt, odd) {
        if (!M) return;
        const t = target();
        if (!begun || gliding) view.set(t);
        else view.step(t, dt);
        begun = true;
        // At either end of the pin the page goes on without the scene: there it is exactly where the scroll is.
        const room = 0.5 * Math.min(t, 1 - t);
        view.at = Math.max(t - room, Math.min(t + room, view.at));
        if (Math.abs(t - view.at) < 0.00005) view.at = t;
        bring(t * RUN);
        render(view.at);
        const f = Math.max(0, Math.min(2, front));
        facing.step(f, dt);
        fishing.step(f, dt);
        const k = 1 - Math.exp(-dt / 0.35);
        aimX += ((mouse.x === null ? 0 : (mouse.x / M.W - 0.5) * 0.10) - aimX) * k;
        aimY += ((mouse.y === null ? 0 : (mouse.y / M.H - 0.5) * 0.05) - aimY) * k;
        const state = view.at + facing.at + fishing.at + aimX + aimY;
        const still = Math.abs(state - shownAt) < 0.0004; // it only floats: half the frames will do
        if (still && !odd) return;
        shownAt = state;
        if (sc && M.phone === (kind === 'phone')) show(sc, view.at, now);
        else if (coin.over) follow(view.at);
      },
      settle,
    });
    function settle() {
      if (!M) return;
      begun = true;
      view.set(target());
      bring(view.at * RUN, true);
      facing.set(Math.max(0, Math.min(2, front)));
      fishing.set(facing.at);
      render(view.at);
      if (coin.over) follow(view.at);
    }
    how.catchUp = () => { if (life.away()) settle(); };
    how.sync = () => {
      drawn = -1;
      gone = false;
      settle();
      life.draw(performance.now());
      life.wake();
    };
    how.seamless = (dy) => Math.abs(dy / how.total - how.land) < 0.002;

    // Tabbing to a step's link brings that step to the front.
    list.addEventListener('focusin', (e) => {
      if (!how.pinned || flat || gliding) return;
      const i = steps.findIndex((li) => li.contains(e.target));
      if (i < 0) return;
      const y = how.top + (middle(i) / RUN) * how.total;
      if (Math.abs(window.scrollY - y) > 2) window.scrollTo(0, y);
      stage.scrollLeft = 0; // browsers without overflow: clip scroll the stage itself to the link
    });

    let size = '';
    const relayout = () => {
      measure();
      drawn = -1;
      gone = false;
      if (M) {
        if (!begun) settle();
        else render(view.at);
      }
      const now = M ? [M.W, M.L, M.sw].join() : '';
      if (now !== size) life.resize();
      size = now;
      if (M && kind && M.phone !== (kind === 'phone')) life.reload(); // a tablet was turned: the other device
    };
    onLayout(relayout);
    relayout();
  }

  /* ------------------------------------------------------------------ the guarantee coin */

  // With motion on, the guarantee section is pinned for about a screen (.g-pin in site.css). Over that scroll the coin
  // starts in the middle of the screen, a little bigger, and turns over once while it moves to its place on the left, then
  // the promise slides up beside it by itself, one part after another (.shown in site.css). The coin tilts towards the mouse
  // (on touch screens it sways a little by itself). It goes with the scroll, a touch behind it and never faster than the
  // eye can follow. Where the screen is too short to hold the whole section (small phones), it isn't pinned: the coin
  // stays in its place and turns over while the section scrolls in.
  // When the steps before it are pinned too, the section lies over their end (over; --g-lead in site.css): it is already
  // there while the view goes back into the laptop, with the coin on the laptop's screen (how.look), and its own play
  // (top, total) starts where theirs ends.
  // gl/coin.js draws the coin. Until it has loaded, or without WebGL, the same moves play with two pictures of it.
  // coin.button: from where to where in the page's scroll its Book a call button is on the screen.
  const coin = {
    on: false, pinned: false, top: 0, stageTop: 0, total: 0, travel: 0, over: 0, lead: 0, land: 1, sec: null, sync: null, follow: null, button: [Infinity, 0],
  };

  function initCoin() {
    const sec = $('guarantee');
    const stage = $('g-stage');
    const holder = $('g-coin');
    const flip = $('g-flip');
    const canvas = $('g-canvas');
    if (!sec || !stage || !holder || !flip || !canvas || !root.classList.contains('anim')) return;
    const box = sec.querySelector('.guarantee');
    const seal = sec.querySelector('.g-seal');
    const button = sec.querySelector('.g-act .btn');
    coin.on = true;
    coin.sec = sec;
    pins.push(coin);
    root.classList.add('g-on');
    const probe = smallScreen(stage);
    const SPARE = 1.18; // the canvas is this much bigger than the coin (as in coin.js)

    let M = { H: window.innerHeight, dx: 0, dy: 0, ax: 0, ay: 0, big: 1, size: 216 };
    let placed = ''; // the holder's last place
    const offsetIn = (el, anc) => {
      let x = 0;
      let y = 0;
      for (let n = el; n && n !== anc; n = n.offsetParent) {
        x += n.offsetLeft;
        y += n.offsetTop;
      }
      return { x, y };
    };
    function measure() {
      if (flat) return; // a glide's flat page: keep the pinned page's measurements
      const H = probe.offsetHeight || window.innerHeight;
      const cs = getComputedStyle(box);
      const pin = box.offsetHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom) <= H - 24; // it fits the screen
      if (pin !== coin.pinned) {
        coin.pinned = pin;
        root.classList.toggle('g-pin', pin);
        if (!pin) {
          holder.style.cssText = '';
          placed = '';
        }
      }
      const meets = pin && how.pinned;
      coin.lead = meets ? Math.round(COIN_LEAD * H) : 0;
      sec.style.setProperty('--g-lead', coin.lead + 'px');
      coin.over = meets ? stage.offsetHeight : 0;
      coin.top = docTop(sec) + coin.lead;
      coin.stageTop = docTop(stage);
      coin.total = Math.max(1, sec.offsetHeight - stage.offsetHeight - coin.lead);
      const size = seal.offsetWidth || 216;
      const at = offsetIn(seal, stage);
      const btn = offsetIn(button, stage).y;
      coin.button = pin ? [coin.top + 0.56 * coin.total, coin.top + coin.total + btn] : [coin.top + btn - H + 90, coin.top + btn];
      const W = stage.clientWidth;
      M = {
        H,
        size,
        dx: W / 2 - (at.x + size / 2),
        dy: H / 2 - (at.y + size / 2),
        ax: at.x + size / 2, // the coin's centre in its place, in the stage
        ay: at.y + size / 2,
        big: Math.max(1, Math.min(1.2, (0.86 * Math.min(W, H)) / size)), // a little bigger in the middle, hardly noticeable
      };
    }

    // Scroll progress: through the pinned screen, or (not pinned) from the section's top entering the screen until it
    // is 30% down from the top.
    const target = () => {
      if (flat) return 1; // a glide's flat page shows the coin in its place
      const y = window.scrollY;
      if (coin.pinned) return clamp((y - coin.top) / coin.total);
      return clamp((y + M.H - coin.top) / (0.7 * M.H));
    };
    const sine = (t) => 0.5 - 0.5 * Math.cos(Math.PI * t);

    let spin = 0;
    let shown = false;
    function place(q) {
      if (!coin.pinned) {
        spin = 2 * Math.PI * sine(q);
        return;
      }
      const k = 1 - ease(clamp((q - 0.04) / 0.58)); // 1 = big in the middle, 0 = in its place
      const on = coin.over ? how.look : { x: 0, y: 0, s: 1, a: 1 }; // on the laptop's screen first
      const at = 'translate3d(' + (M.dx * k + on.x).toFixed(2) + 'px,' + (M.dy * k + on.y).toFixed(2) + 'px,0) scale(' + ((1 + (M.big - 1) * k) * on.s).toFixed(4) + ')';
      if (at + on.a !== placed) {
        placed = at + on.a;
        holder.style.transform = at;
        holder.style.opacity = on.a >= 1 ? '' : on.a.toFixed(3);
        holder.style.visibility = on.a > 0 ? '' : 'hidden';
      }
      if (shown ? q < 0.34 : q > 0.4) {
        shown = !shown;
        stage.classList.toggle('shown', shown);
      }
      spin = 2 * Math.PI * sine(clamp((q - 0.04) / 0.62));
    }

    const tiltX = follower(8); // the coin's tilt
    const tiltY = follower(8);
    let drawn = [0, 0, 0]; // how it was turned when it was drawn last
    const play = follower(coarse ? 16 : 11, 1.2); // how far it has played, 0 to 1
    let begun = false;
    const life = stageScene({
      el: sec,
      area: () => [holder.offsetWidth * SPARE * M.big, holder.offsetWidth * SPARE * M.big],
      sharp: (dpr) => Math.min(2 * dpr, 3), // finer than the screen: its small letters and beads stay smooth as it turns
      load: async (turn) => {
        const px = holder.offsetWidth * M.big * Math.min(2, window.devicePixelRatio || 1);
        const [mod, map, caustic] = await Promise.all([
          scene('coin'), picture('img/coin-' + (px > 640 ? 1024 : px > 400 ? 768 : 512) + '.webp'), picture('img/caustic.webp'),
        ]);
        return mod.createCoin(canvas, {
          map,
          caustic,
          turn,
          lost() {
            life.drop();
            holder.classList.remove('g-3d');
          },
        });
      },
      size(sc, dpr) {
        sc.size(Math.min(1500, Math.round(holder.offsetWidth * SPARE * (coin.pinned ? M.big : 1) * dpr)));
      },
      frame(sc, now, dt, odd) {
        const t = target();
        if (!begun || gliding) play.set(t);
        else play.step(t, dt);
        begun = true;
        const q = play.at;
        place(q);

        let ax = 0.09 * Math.sin(now / 2300 + 1); // no mouse: a slow sway
        let ay = 0.05 + 0.16 * Math.sin(now / 1700);
        if (mouse.x !== null) {
          // Where the coin is on screen, from the measurements (no layout reads in a frame): the stage scrolls in, stays
          // put while pinned, then scrolls on; the coin is k of the way back from its place to the middle.
          const y = window.scrollY;
          const stageTop = coin.pinned ? Math.max(coin.top - coin.lead - y, Math.min(0, coin.top + coin.total - y)) : coin.stageTop - y;
          const k = coin.pinned ? 1 - ease(clamp((q - 0.04) / 0.58)) : 0;
          const reach = 0.55 * Math.max(window.innerWidth, window.innerHeight);
          ay = 0.5 * Math.tanh((1.6 * (mouse.x - (M.ax + M.dx * k))) / reach);
          ax = 0.36 * Math.tanh((1.6 * (mouse.y - (stageTop + M.ay + M.dy * k))) / reach);
        }
        tiltX.step(ax, dt);
        tiltY.step(ay, dt);

        if (sc) {
          if (coin.over && how.look.a <= 0) return; // not on the laptop's screen yet
          const turned = [spin, tiltX.at, tiltY.at];
          if (!odd && turned.every((v, i) => Math.abs(v - drawn[i]) < 0.002)) return; // it only sways: half the frames will do
          drawn = turned;
          sc.draw(spin, tiltX.at, tiltY.at, now / 1000);
          if (!holder.classList.contains('g-3d')) holder.classList.add('g-3d');
        } else flip.style.transform = 'rotateX(' + (-tiltX.at).toFixed(4) + 'rad) rotateY(' + (spin + tiltY.at).toFixed(4) + 'rad)';
      },
      settle,
    });
    function settle() {
      if (coin.over) how.catchUp(); // a jump may have passed the laptop by, whose screen the coin stands on
      begun = true;
      play.set(target());
      place(play.at);
    }
    // The laptop's screen, with the coin on it, has moved.
    coin.follow = () => { if (begun && !flat) place(play.at); };
    // After the page switches to or from a glide's flat version: the state for the new spot, at once.
    coin.sync = () => {
      settle();
      life.draw(performance.now());
      life.wake();
    };

    let size = 0;
    const relayout = () => {
      measure();
      const now = holder.offsetWidth * M.big;
      if (now !== size) life.resize();
      size = now;
      place(begun ? play.at : target());
    };
    onLayout(relayout);
    relayout();

    // Tabbing to its button brings the finished promise to the front.
    sec.addEventListener('focusin', (e) => {
      if (!coin.pinned || flat || gliding || e.target === sec) return;
      const y = coin.top + coin.total;
      if (Math.abs(window.scrollY - y) > 2 && window.scrollY < y) window.scrollTo(0, y);
    });
  }

  /* ------------------------------------------------------------------ FAQ */

  // One answer is open at a time. While they move, the page is already as tall as it gets with both the old and the new
  // answer open, and everything below them slides from where it was to where it goes. So nothing is laid out along the
  // way: only finished layers move, which stays smooth on a busy phone too.
  function initFaq() {
    const rows = Array.from(document.querySelectorAll('.faq-q'), (btn) => {
      const answer = $(btn.getAttribute('aria-controls'));
      const box = answer.firstElementChild;
      return { btn, answer, box, text: box.firstElementChild, item: btn.closest('.faq-item'), open: btn.getAttribute('aria-expanded') === 'true', from: 0, to: 0 };
    });
    if (!rows.length) return;
    const list = rows[0].item.parentNode;
    let moves = []; // the animations that are running

    // the page's shape once everything has come to rest
    const settle = () => {
      rows.forEach((r) => {
        r.from = r.to = r.open ? 1 : 0;
        r.answer.classList.toggle('open', r.open);
      });
      moves.forEach((m) => m.cancel());
      moves = [];
      list.classList.remove('moving');
      requestAnimationFrame(() => requestAnimationFrame(() => { if (!moves.length) root.style.overflowAnchor = ''; }));
    };

    const move = () => {
      const timing = moves.length ? moves[0].effect.getComputedTiming().progress : 1;
      const done = timing === null ? 1 : timing;
      const stop = moves;
      rows.forEach((r) => {
        r.from += (r.to - r.from) * done; // how much of the answer shows right now, 0 to 1
        r.to = r.open ? 1 : 0;
        r.answer.classList.toggle('open', r.from > 0 || r.to > 0);
      });
      moves = [];
      const slide = (el, a, b, more) => {
        const frames = [a, b].map((y, i) => ({ transform: 'translate3d(0,' + (-y).toFixed(2) + 'px,0)', ...(more && more.show ? { opacity: more.show[i] } : null) }));
        moves.push(el.animate(frames, { duration: 480, easing: 'cubic-bezier(0.65, 0, 0.35, 1)', fill: 'both', ...(more && more.of) }));
      };
      const heights = rows.map((r) => (r.from > 0 || r.to > 0 ? r.answer.getBoundingClientRect().height : 0));
      let was = 0; // how far up from its place in this taller page everything further down starts, and where it ends
      let goes = 0;
      rows.forEach((r, i) => {
        if (was || goes) slide(r.item, was, goes);
        const [a, b] = [heights[i] * (1 - r.from), heights[i] * (1 - r.to)];
        if (a || b) { // the answer itself stands still: its box slides over it like a shutter
          slide(r.box, a, b);
          slide(r.text, -a, -b, { show: [r.from, r.to] });
        }
        was += a;
        goes += b;
      });
      [document.querySelector('.contact'), document.querySelector('.site-footer')].forEach((el) => {
        if (el && docTop(el) - Math.max(was, goes) < window.scrollY + window.innerHeight) slide(el, was, goes);
      });
      const deep = document.querySelector('.deep');
      if (deep) slide(deep, was, goes, { of: { pseudoElement: '::after' } });
      stop.forEach((m) => m.cancel());
      if (!moves.length) return settle();
      list.classList.add('moving');
      root.style.overflowAnchor = 'none';
      const mine = moves;
      moves[0].finished.then(() => { if (moves === mine) settle(); }, () => {});
    };

    rows.forEach((r) => {
      r.from = r.to = r.open ? 1 : 0;
      const label = () => {
        r.btn.setAttribute('aria-expanded', r.open ? 'true' : 'false');
        if (r.open) r.answer.removeAttribute('aria-hidden');
        else r.answer.setAttribute('aria-hidden', 'true');
      };
      r.label = label;
      label();
      r.btn.addEventListener('click', () => {
        const open = !r.open;
        rows.forEach((o) => {
          o.open = o === r && open;
          o.label();
        });
        if (reduce || !r.box.animate) settle();
        else move();
      });
    });
    settle();
  }

  /* ------------------------------------------------------------------ contact form */

  function initForm() {
    const form = $('contact-form');
    if (!form) return;
    const status = $('form-status');
    const btn = form.querySelector('button[type="submit"]');
    const t0 = performance.now();
    const fields = {
      name: form.elements.namedItem('name'),
      company: form.elements.namedItem('company'),
      email: form.elements.namedItem('email'),
      notes: form.elements.namedItem('notes'),
      hp: form.elements.namedItem('website_hp'),
    };
    const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

    const say = (text, isError, link) => {
      status.textContent = '';
      status.classList.toggle('error', !!isError);
      status.append(text);
      if (link) {
        const a = document.createElement('a');
        a.href = link.href;
        a.textContent = link.text;
        status.append(a, '.');
      }
    };

    Object.values(fields).forEach((f) => {
      if (!f) return;
      f.addEventListener('input', () => {
        if (!f.hasAttribute('aria-invalid')) return;
        f.removeAttribute('aria-invalid');
        if (!form.querySelector('[aria-invalid]')) say('', false); // all put right
      });
    });

    const mailtoFor = (d) => {
      const body = [
        'Name: ' + d.name,
        'Company URL: ' + d.company,
        'Email: ' + d.email,
        '',
        d.notes,
      ].join('\n');
      return 'mailto:' + CONTACT_EMAIL + '?subject=' + encodeURIComponent('Call request: ' + d.name) + '&body=' + encodeURIComponent(body);
    };

    const sourceInfo = () => {
      const q = new URLSearchParams(window.location.search);
      return ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term']
        .filter((k) => q.get(k))
        .map((k) => k.replace('utm_', '') + '=' + q.get(k).slice(0, 100))
        .join(' · ');
    };

    async function post(body) {
      let res;
      try {
        res = await fetch(FORM_ENDPOINT, { method: 'POST', body });
      } catch (err) {
        // The browser may block only the answer, not the request. Send once more without reading the answer;
        // the backend ignores a repeat from the same email within a few minutes.
        await fetch(FORM_ENDPOINT, { method: 'POST', mode: 'no-cors', body });
        return { ok: true };
      }
      if (!res.ok) return { ok: false };
      try {
        return await res.json();
      } catch (err) {
        return { ok: true };
      }
    }

    const showThanks = (first, email) => {
      const box = document.createElement('div');
      box.className = 'thanks';
      box.tabIndex = -1;
      const h = document.createElement('h3');
      h.textContent = first ? 'Thanks, ' + first + '.' : 'Thanks.';
      const p1 = document.createElement('p');
      p1.textContent = 'We’ve got your details and will reply the same day.';
      const p2 = document.createElement('p');
      p2.className = 'thanks-note';
      p2.textContent = 'We’ve also sent a confirmation to ' + email + '. Not there? Check your spam folder.';
      box.append(h, p1, p2);
      form.replaceWith(box);
      box.focus({ preventScroll: true });
    };

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const d = {
        name: fields.name.value.trim(),
        company: fields.company.value.trim(),
        email: fields.email.value.trim(),
        notes: fields.notes.value.trim(),
      };

      const bad = [];
      if (!d.name) bad.push(fields.name);
      if (!EMAIL_RE.test(d.email)) bad.push(fields.email);
      Object.values(fields).forEach((f) => f && f.removeAttribute('aria-invalid'));
      if (bad.length) {
        bad.forEach((f) => f.setAttribute('aria-invalid', 'true'));
        say(!d.name && bad.length > 1 ? 'Please add your name and a valid email.' : !d.name ? 'Please add your name.' : 'Please add a valid email so we can reply.', true);
        bad[0].focus();
        return;
      }

      // A filled hidden field means a bot: act as if it worked and send nothing.
      if (fields.hp && fields.hp.value) {
        showThanks(d.name.split(/\s+/)[0], d.email);
        return;
      }

      if (!FORM_ENDPOINT) {
        window.location.href = mailtoFor(d);
        say('Your email app should open with your details. If it does not, email us at ', false, { href: 'mailto:' + CONTACT_EMAIL, text: CONTACT_EMAIL });
        return;
      }

      const body = new URLSearchParams();
      body.set('name', d.name);
      body.set('company', d.company);
      body.set('email', d.email);
      body.set('notes', d.notes);
      body.set('website_hp', fields.hp ? fields.hp.value : '');
      body.set('elapsed', String(Math.round(performance.now() - t0)));
      body.set('source', sourceInfo());
      body.set('referrer', (document.referrer || '').slice(0, 300));
      body.set('page', window.location.href.slice(0, 300));

      btn.disabled = true;
      const label = btn.textContent;
      btn.textContent = 'Sending…';
      say('', false);
      try {
        const out = await post(body);
        if (!out || out.ok === false) throw new Error((out && out.error) || 'not saved');
        showThanks(d.name.split(/\s+/)[0], d.email);
      } catch (err) {
        btn.disabled = false;
        btn.textContent = label;
        say('Sorry, that didn’t go through. Please try again, or email us at ', true, { href: mailtoFor(d), text: CONTACT_EMAIL });
      }
    });
  }

  /* ------------------------------------------------------------------ a reload, and links from other pages */

  // The page grows while it is set up (the pinned sections), so the browser's own jumps, back to the visitor's place after
  // a reload or to a section of the address, happen too early and end up elsewhere. These two do it instead.

  // Goes to the height that where() gives, once the page and its fonts have loaded, and again if the page's height still
  // changes in the next 2 seconds. Not if the visitor has scrolled in the meantime.
  function landAt(where) {
    let moved = false;
    const mark = () => { moved = true; };
    ['wheel', 'touchstart', 'keydown'].forEach((t) => window.addEventListener(t, mark, { once: true, passive: true }));
    const land = () => {
      if (!moved && !flat && !gliding) window.scrollTo(0, Math.max(0, Math.min(maxScroll(), Math.round(where()))));
    };
    const start = () => {
      const fonts = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
      fonts.then(() => requestAnimationFrame(() => {
        land();
        if (!('ResizeObserver' in window)) return;
        let raf = 0;
        const ro = new ResizeObserver(() => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; land(); }); });
        ro.observe(document.body);
        setTimeout(() => ro.disconnect(), 2000);
      }));
    };
    if (document.readyState === 'complete') start();
    else window.addEventListener('load', start);
    return land;
  }

  // After a reload, or coming back from another page, the visitor is where they were. Their place is kept with the page
  // in the browser's history, as a section and how far into it, so it also holds when the window has another size.
  const PLACES = ['dive', 'ads', 'how', 'guarantee', 'faq', 'book'].map($).filter(Boolean);
  let place = null; // the place to go back to
  function initPlace() {
    const h = window.history;
    const was = h.state && h.state.place;
    if (Array.isArray(was) && PLACES.some((el) => el.id === was[0]) && was[1] >= 0) place = { el: $(was[0]), part: was[1] };
    const keep = () => {
      if (flat || gliding) return;
      const y = window.scrollY;
      let at = null;
      PLACES.forEach((el) => {
        const top = docTop(el);
        if (top <= y + 1) at = [el.id, Math.max(0, y - top) / el.offsetHeight];
      });
      try { h.replaceState({ ...h.state, place: at }, ''); } catch (err) { /* a frame that may not */ }
    };
    let timer = 0;
    window.addEventListener('scroll', () => {
      clearTimeout(timer);
      timer = setTimeout(keep, 200);
    }, { passive: true });
    window.addEventListener('pagehide', keep); // (too late in Chrome, hence the timer)
  }
  function goBack() {
    if (place) landAt(() => docTop(place.el) + place.part * place.el.offsetHeight)();
  }

  // A link from another page to a section (the privacy page's and the 404 page's links, e.g. /#faq) lands where a
  // button glide would: just below the header, or for a pinned section on its landing state (the first step, the coin
  // in its place).
  function initHashLanding() {
    if (place) return;
    let id = '';
    try { id = decodeURIComponent(window.location.hash.slice(1)); } catch (err) { return; }
    const el = id ? document.getElementById(id) : null;
    if (!el) return;
    landAt(() => {
      const scene = pins.find((s) => s.pinned && s.sec === el);
      return scene ? scene.top + scene.land * scene.total : el.getBoundingClientRect().top + window.scrollY - landing(el);
    });
  }

  /* ------------------------------------------------------------------ start */

  if (!tryRun(initDive)) {
    root.classList.remove('anim');
    G = null;
  }
  if (!tryRun(initReveals)) document.querySelectorAll('.reveal').forEach((el) => el.classList.add('in'));
  tryRun(initScrollLinks);
  tryRun(initNav);
  tryRun(initBarHide);
  tryRun(initWater);
  tryRun(initPlace);
  window.addEventListener('load', takePace);
  // The rest is below the first screen: it starts right after the first paint, so the page shows sooner. After a reload
  // further down it starts at once, so that the first thing painted is the visitor's place.
  const rest = () => {
    tryRun(initReel);
    tryRun(initHow);
    tryRun(initCoin);
    tryRun(initFaq);
    tryRun(initForm);
    tryRun(goBack);
    tryRun(initHashLanding);
  };
  if (place && !(place.el.id === 'dive' && place.part === 0)) rest();
  else if (document.visibilityState === 'visible') requestAnimationFrame(() => setTimeout(rest, 0));
  else setTimeout(rest, 0);
})();
