/* Iceberg Media, icebergmedia.co
   The dive (pinned hero scene), button scrolls that glide through it, reveals, FAQ, sample ad videos and the contact form.
   Every part also works without this file: the page is then one still hero and plain sections. */
(() => {
  'use strict';

  /* Google Apps Script web app that saves each enquiry to the leads sheet and sends the Thanks email.
     Its /exec URL (see README.md). If this is ever left empty, the form opens a pre-filled email instead. */
  const FORM_ENDPOINT = 'https://script.google.com/macros/s/AKfycbx7N1-xY9TWDVgGRzZ_6G2Z09bMYGWSb-3dHD-hfCo8MRjAAvRhhQ32cl1W55fKdbLXzQ/exec';
  const CONTACT_EMAIL = 'dimitrius@icebergmedia.co';

  const root = document.documentElement;
  const HERE = (document.currentScript && document.currentScript.src) || location.href; // coin.js and water.js sit beside this file
  const $ = (id) => document.getElementById(id);
  const clamp = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
  const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2); // accelerate, then decelerate
  const reduce = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const tryRun = (fn) => {
    try { fn(); return true; } catch (err) { if (window.console) console.error(err); return false; }
  };

  root.classList.add('ready');
  if (!reduce) root.classList.add('anim');

  /* ------------------------------------------------------------------ the dive */

  const IMG = { ox: 0.655, wl: 0.497, peak: 0.247 }; // iceberg centre x, waterline y, peak y (fractions of the square photo)
  const D = {};
  let G = null; // geometry for the current screen size
  let p = 0; // 0 = hero, 1 = the dive's last frame

  // When each part of the dive moves, as fractions of the dive. render() and diveCss() both read these.
  const K = {
    sink: 0.82, // the camera sinks (accelerating, then slowing) until here, then holds
    blurMid: 0.36, // the brief blur peaks when the waterline is 36% down the screen...
    blurHalf: 0.2, // ...and is gone 20% of the screen either side
    textFade: [0.22, 0.32], // the hero text fades out
    textRise: 0.35, // by here the hero text has risen by its own height
    line: [0.8, 0.95], // "Below every great ad is the work you don't see." rises in
    lineRise: 40, // from 40px lower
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

  function layout() {
    if (flat) return; // a glide's flat page: keep the pinned page's geometry
    const W = D.stage.clientWidth;
    const HL = D.stage.clientHeight; // painted height (large viewport on phones)
    const H = Math.min(HL, D.probe.offsetHeight || HL); // composed height (small viewport: always visible)
    const headH = D.header ? D.header.offsetHeight : 72;
    const narrow = W < 760;
    const k = IMG.wl - IMG.peak;

    // Waterline 76% down, photo at least 12px wider than the screen on both sides (so the blur never shows an edge).
    let wlY = 0.76 * H;
    let S = Math.max(W + 24, wlY / IMG.wl);

    // Keep the peak below the header, and on phones (iceberg centred under the text) below the hero buttons.
    let minPeak = headH + 0.05 * H;
    if (narrow) minPeak = Math.max(minPeak, D.heroText.offsetTop + D.heroText.offsetHeight + 24);
    if (wlY - k * S < minPeak) {
      let need = minPeak + k * (W + 24);
      if (need / IMG.wl > W + 24) need = minPeak / (1 - k / IMG.wl);
      wlY = Math.min(0.9 * H, need);
      S = Math.max(W + 24, wlY / IMG.wl);
    }

    const T = wlY - IMG.wl * S;
    const ox = IMG.ox * S;
    const oy = IMG.wl * S;
    const cx = narrow ? 0.5 * W : 0.655 * W;
    const L = Math.min(-12, Math.max(W + 12 - S, cx - ox));

    // No zoom, no sideways move: the camera only sinks, until the waterline is hidden under the header
    // (or further, so the photo's navy bottom reaches the bottom of the screen).
    const target = Math.min(0.06 * H, headH - 16);
    const tyEnd = Math.min(target - (T + oy), HL - (T + S));

    G = {
      W, H, HL, S, T, L, oy, tyEnd,
      top: D.sec.getBoundingClientRect().top + window.scrollY,
      total: D.sec.offsetHeight - D.stage.offsetHeight,
    };

    D.scene.style.left = L.toFixed(1) + 'px';
    D.scene.style.top = T.toFixed(1) + 'px';
    D.scene.style.width = S.toFixed(1) + 'px';
    D.scene.style.height = S.toFixed(1) + 'px';
    D.line.style.top = (0.74 * H).toFixed(1) + 'px';
    if (SDA) diveCss();

    // The flat page (button glides): the stage shows the photo from top to bottom with the camera at rest, a screen plus
    // the camera's whole sink tall, with "Below every great ad..." where it ends up at the end of the dive.
    dive.pinned = root.classList.contains('anim') && G.total > 0 && tyEnd < 0;
    dive.top = G.top;
    dive.total = G.total;
    dive.travel = Math.max(0, Math.round(-tyEnd));
    D.sec.style.setProperty('--dive-flat', (HL + dive.travel).toFixed(1) + 'px');
    D.sec.style.setProperty('--dive-flat-line', (0.74 * H + dive.travel).toFixed(1) + 'px');
  }

  // The dive as a pinned section (see pins, under button scrolls). A point of the pinned dive maps to the same view of the
  // photo on the flat page; at the very top the two are the same, so a glide from the hero needs no cross-fade.
  const easeInv = (u) => (u < 0.5 ? Math.cbrt(u / 4) : 1 - Math.cbrt(2 * (1 - u)) / 2);
  const dive = {
    sec: null, pinned: false, top: 0, total: 0, travel: 0, land: 0,
    flatAt: (d) => -camAt(d / G.total),
    pinAt: (e) => easeInv(clamp(e / dive.travel)) * K.sink * G.total,
    seamless: (d) => d / G.total < K.textFade[0] && blurAt(d / G.total) < 0.02,
    sync() {
      if (SDA) return;
      p = measureP();
      render();
    },
  };

  // The camera's offset and the waterline's height (fraction of the screen) at a point q of the dive.
  const camAt = (q) => ease(clamp(q / K.sink)) * G.tyEnd;
  const waterAt = (q) => (G.T + G.oy + camAt(q)) / G.H;
  const blurAt = (q) => Math.max(0, 1 - Math.abs(waterAt(q) - K.blurMid) / K.blurHalf); // brief blur mid-dive only

  function render() {
    if (!G || SDA || flat) return;
    D.scene.style.transform = 'translate3d(0,' + camAt(p).toFixed(1) + 'px,0)';
    if (D.blur) D.blur.style.opacity = reduce ? '0' : blurAt(p).toFixed(3);

    // Hero text sits in the sky and scrolls up with the photo (parallax), fading as it goes.
    const text = 1 - clamp((p - K.textFade[0]) / (K.textFade[1] - K.textFade[0]));
    D.hero.style.opacity = text.toFixed(3);
    D.hero.style.transform = 'translate3d(0,' + (-100 * clamp(p / K.textRise)).toFixed(2) + '%,0)';
    D.hero.style.pointerEvents = text < 0.2 ? 'none' : '';
    D.hero.style.visibility = text <= 0 ? 'hidden' : '';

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

    // The camera: ease() is x³ and then its mirror image, which two cubic-bezier halves draw exactly.
    let css = '@keyframes dive-cam{0%{' + move('0px') + ';animation-timing-function:cubic-bezier(.3333,0,.6667,0)}'
      + pc(K.sink / 2) + '{' + move(px(G.tyEnd / 2)) + ';animation-timing-function:cubic-bezier(.3333,1,.6667,1)}'
      + pc(K.sink) + ',100%{' + move(px(G.tyEnd)) + '}}';

    // The blur: where the waterline passes 56%, 36% and 16% of the screen (it only rises), with points in between.
    const cross = (v) => {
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
    };
    const q0 = cross(K.blurMid + K.blurHalf);
    const q1 = cross(K.blurMid);
    const q2 = cross(K.blurMid - K.blurHalf);
    const qs = [0];
    for (let i = 0; i <= 12; i++) qs.push(q0 + ((q1 - q0) * i) / 12);
    for (let i = 1; i <= 12; i++) qs.push(q1 + ((q2 - q1) * i) / 12);
    qs.push(1);
    css += '@keyframes dive-blur{' + qs.map((q) => pc(q) + '{opacity:' + +blurAt(q).toFixed(4) + '}').join('') + '}';

    css += '@keyframes dive-text{0%{opacity:1;visibility:visible;' + move('0px') + '}'
      + pc(K.textFade[0]) + '{opacity:1}'
      + pc(K.textFade[1]) + '{opacity:0;visibility:hidden}'
      + pc(K.textRise) + ',100%{opacity:0;visibility:hidden;' + move('-100%') + '}}';
    css += '@keyframes dive-line{0%,' + pc(K.line[0]) + '{opacity:0;' + move(K.lineRise + 'px') + '}'
      + pc(K.line[1]) + ',100%{opacity:1;' + move('0px') + '}}';
    css += '@keyframes dive-hint{0%{opacity:1}' + pc(K.hint) + ',100%{opacity:0}}';

    const run = (name) => '{animation:' + name + ' linear both;animation-timeline:scroll(root);animation-range:'
      + px(G.top) + ' ' + px(G.top + G.total) + '}';
    css += '.anim #dive-scene' + run('dive-cam') + '.anim #dive-blur' + run('dive-blur') + '.anim #hero' + run('dive-text')
      + '.anim #dive-line p' + run('dive-line') + '.anim #scroll-hint' + run('dive-hint');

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
    D.img = $('dive-img');
    D.blur = $('dive-blur');
    D.hero = $('hero');
    D.heroText = $('hero-text');
    D.line = $('dive-line');
    D.lineP = D.line.querySelector('p');
    D.hint = $('scroll-hint');
    D.header = document.querySelector('.site-header');
    dive.sec = D.sec;
    pins.push(dive);

    D.probe = document.createElement('div');
    D.probe.setAttribute('aria-hidden', 'true');
    D.probe.style.cssText = 'position:absolute;left:0;top:0;width:1px;height:100vh;height:100svh;visibility:hidden;pointer-events:none';
    D.stage.appendChild(D.probe);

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
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(relayout);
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

  // Sections that stay pinned while they play: the dive and the guarantee coin. Each keeps
  // { sec, pinned, top, total, travel, land, flatAt, pinAt, seamless, sync } up to date: its page position, how far it
  // scrolls while pinned, and where a button glide lands in it (0 to 1).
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
      if (y < s.top + s.total) return s.top - cut + (s.travel ? s.flatAt(y - s.top) : 0);
      cut += s.total - s.travel;
    }
    return y - cut;
  }
  function fromFlat(f) {
    let cut = 0;
    for (const s of pinned()) {
      const top = s.top - cut;
      if (f < top) break;
      if (s.travel && f < top + s.travel) return s.top + s.pinAt(f - top);
      if (!s.travel && s.land < 1 && f < top + 2) return s.top + s.land * s.total; // landed on its still screen
      cut += s.total - s.travel;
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

  // Fetch and decode the Contact photo before a glide reaches it.
  function warmContact() {
    const im = document.querySelector('#contact-photo img');
    if (!im || im.dataset.warm) return;
    im.dataset.warm = '1';
    im.loading = 'eager';
    if (im.decode) im.decode().catch(() => {});
  }

  function goTo(id) {
    if (id === 'book') warmContact();
    const el = id === 'top' ? null : $(id);
    if (id !== 'top' && !el) return;
    const my = ++tok;
    // Sections land just below the fixed header; Contact starts with its own sky band, so it lands at the top. A pinned
    // section lands on its landing state (the guarantee: the coin in its place and the whole promise there).
    const header = document.querySelector('.site-header');
    const offset = el && id !== 'book' && header ? header.offsetHeight : 0;
    const scene = el ? pins.find((s) => s.pinned && s.sec === el) : null;
    const endAt = () => {
      if (!el) return 0;
      if (scene) return flat ? toFlat(scene.top) : scene.top + scene.land * scene.total;
      return Math.max(0, Math.min(maxScroll(), el.getBoundingClientRect().top + window.scrollY - offset));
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

    const docTop = (el) => {
      let y = 0;
      for (let n = el; n; n = n.offsetParent) y += n.offsetTop; // ignores transforms, so fade-ins don't shift it
      return y;
    };
    const measure = () => {
      headH = header ? header.offsetHeight : 0;
      tops = ids.map((id) => ({ id, top: docTop($(id)) })).sort((a, b) => a.top - b.top);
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
    if ('ResizeObserver' in window) new ResizeObserver(remeasure).observe(document.body); // e.g. a FAQ answer opening
    remeasure();
  }

  /* ------------------------------------------------------------------ header: slides away while scrolling down */

  // The bar slides up out of view while the page is scrolled down by hand, and back in as soon as it is scrolled up.
  // It stays in view at the very top, while a button glides, and after a glide lands (with its link underlined)
  // until the page is scrolled by hand.
  function initBarHide() {
    const header = document.querySelector('.site-header');
    if (!header) return;
    // Book a call, always there: while the bar (with its Book a call) is away, the floating button rises in at the
    // bottom instead, from the end of the hero (which has its own) until Contact comes into view.
    const pill = $('book-float');
    const contact = $('book');
    let headH = 0;
    let max = 0;
    let heroEnd = 0;
    let contactTop = Infinity;
    const docTop = (el) => {
      let y = 0;
      for (let n = el; n; n = n.offsetParent) y += n.offsetTop;
      return y;
    };
    const measure = () => {
      if (flat) return;
      headH = header.offsetHeight;
      max = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
      heroEnd = G ? G.top + K.textFade[1] * G.total : 0.6 * window.innerHeight;
      contactTop = contact ? docTop(contact) : Infinity;
    };
    let away = false;
    let pillOn = false;
    const set = (hide) => {
      if (hide !== away) {
        away = hide;
        header.classList.toggle('away', hide);
      }
      const y = window.scrollY;
      const on = hide && y > heroEnd && y + 0.85 * window.innerHeight < contactTop;
      if (pill && on !== pillOn) {
        pillOn = on;
        pill.classList.toggle('on', on);
      }
    };
    let lastY = window.scrollY;
    let travel = 0; // how far the page has moved in its current direction
    const frame = () => {
      const y = Math.min(Math.max(window.scrollY, 0), max); // ignores the rubber-band bounce at either end
      const dy = y - lastY;
      lastY = y;
      if (gliding || spy.held || y < headH) {
        travel = 0;
        set(false);
        return;
      }
      if (!dy) return;
      if ((dy > 0) !== (travel > 0)) travel = 0;
      travel += dy;
      if (travel > 12) set(true);
      else if (travel < -8) set(false);
      else set(away); // the floating button also hides once Contact comes into view
    };
    let raf = 0;
    window.addEventListener('scroll', () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; frame(); }); }, { passive: true });
    header.addEventListener('focusin', () => set(false)); // tabbing to a link brings it back
    let rraf = 0;
    window.addEventListener('resize', () => { if (!rraf) rraf = requestAnimationFrame(() => { rraf = 0; measure(); }); });
    window.addEventListener('load', measure);
    if ('ResizeObserver' in window) new ResizeObserver(measure).observe(document.body);
    measure();
  }

  /* ------------------------------------------------------------------ WebGL: the water and the coin */

  // Whether this device gets the WebGL parts: WebGL 2 on a real graphics card, motion allowed, and no data saver.
  // Without a graphics card (some old PCs, and the robots that test page speed) WebGL is drawn by the processor, very
  // slowly, so those keep the plain page: navy water, the flat seal. Add ?gl to the address to force WebGL on for tests.
  let gpuOk = null;
  function gpu() {
    if (gpuOk !== null) return gpuOk;
    gpuOk = false;
    try {
      if (/[?&]gl(=|&|$)/.test(location.search)) return (gpuOk = true);
      if (reduce) return false;
      const net = navigator.connection;
      if (net && net.saveData) return false;
      const c = document.createElement('canvas');
      const ctx = c.getContext('webgl2');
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

  // The water (assets/js/water.js): loaded once the page is idle, or as soon as the deep part comes near the screen.
  function initWater() {
    const deep = document.querySelector('.deep');
    if (!deep || !root.classList.contains('anim')) return;
    let asked = false;
    const load = () => {
      if (asked || !gpu()) return;
      asked = true;
      const sc = document.createElement('script');
      sc.src = new URL('water.js', HERE).href;
      sc.async = true;
      document.head.appendChild(sc);
    };
    whenIdle(load, 3000);
    if ('IntersectionObserver' in window) {
      const io2 = new IntersectionObserver((en) => {
        if (en[en.length - 1].isIntersecting) {
          io2.disconnect();
          load();
        }
      }, { rootMargin: '60% 0px 60% 0px' });
      io2.observe(deep);
    }
  }

  /* ------------------------------------------------------------------ the guarantee coin */

  // With motion on, the guarantee section is pinned for about a screen (.g-pin in site.css). Over that scroll the coin
  // starts big in the middle of the screen and turns over once while it moves to its place on the left, then the
  // promise slides up beside it, one part after another. The coin tilts towards the mouse (on touch screens it sways a
  // little by itself). A coin that has just been scrolled to keeps moving for a moment (85 ms smoothing), so wheel
  // steps don't make it jump. Where the screen is too short to hold the whole section (small phones), it isn't pinned:
  // the coin stays in its place and turns over while the section scrolls in.
  // The 3D coin is assets/js/coin.js (three.js, ~140 KB), loaded once the page is idle. Until then, or without WebGL,
  // the same moves play with the flat seal, which shows the logo on its back as it turns.
  const coin = { on: false, pinned: false, top: 0, stageTop: 0, total: 0, travel: 0, land: 1, sec: null, sync: null };

  function initCoin() {
    const sec = $('guarantee');
    const stage = $('g-stage');
    const holder = $('g-coin');
    const flip = $('g-flip');
    const canvas = $('g-canvas');
    if (!sec || !stage || !holder || !flip || !root.classList.contains('anim')) return;
    const box = sec.querySelector('.guarantee');
    const seal = sec.querySelector('.g-seal');
    const parts = Array.from(sec.querySelectorAll('.g-in'));
    coin.on = true;
    coin.sec = sec;
    pins.push(coin);
    root.classList.add('g-on');

    const probe = document.createElement('div'); // the small viewport's height (svh), as in the dive
    probe.setAttribute('aria-hidden', 'true');
    probe.style.cssText = 'position:absolute;left:0;top:0;width:1px;height:100vh;height:100svh;visibility:hidden;pointer-events:none';
    stage.appendChild(probe);

    let M = { H: window.innerHeight, dx: 0, dy: 0, ax: 0, ay: 0, big: 1, size: 216 };
    let gl = null; // the 3D coin, once loaded
    let px = 0; // its canvas size in device pixels

    const docTop = (el) => {
      let y = 0;
      for (let n = el; n; n = n.offsetParent) y += n.offsetTop;
      return y;
    };
    const offsetIn = (el, anc) => {
      let x = 0;
      let y = 0;
      for (let n = el; n && n !== anc; n = n.offsetParent) {
        x += n.offsetLeft;
        y += n.offsetTop;
      }
      return { x, y };
    };

    function sizeCanvas() {
      if (!gl) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const want = Math.min(1600, Math.round(holder.offsetWidth * 1.3 * (coin.pinned ? M.big : 1) * dpr));
      if (want > 0 && want !== px) {
        px = want;
        gl.size(px, px);
      }
    }

    function measure() {
      if (flat) return; // a glide's flat page: keep the pinned page's measurements
      const H = probe.offsetHeight || window.innerHeight;
      const pin = box.offsetHeight <= H - 24;
      if (pin !== coin.pinned) {
        coin.pinned = pin;
        root.classList.toggle('g-pin', pin);
        if (!pin) {
          parts.forEach((el) => { el.style.opacity = ''; el.style.transform = ''; });
          holder.style.transform = '';
        }
      }
      coin.top = docTop(sec);
      coin.stageTop = docTop(stage);
      coin.total = Math.max(1, sec.offsetHeight - stage.offsetHeight);
      const size = seal.offsetWidth || 216;
      const at = offsetIn(seal, stage);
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
      sizeCanvas();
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
    function place(q) {
      if (coin.pinned) {
        const m = ease(clamp((q - 0.04) / 0.58)); // 0 = big in the middle, 1 = in its place
        const k = 1 - m;
        holder.style.transform = 'translate3d(' + (M.dx * k).toFixed(1) + 'px,' + (M.dy * k).toFixed(1) + 'px,0) scale(' + (1 + (M.big - 1) * k).toFixed(4) + ')';
        parts.forEach((el, i) => {
          const t = ease(clamp((q - 0.36 - 0.07 * i) / 0.3));
          el.style.opacity = t.toFixed(3);
          el.style.transform = t >= 1 ? '' : 'translate3d(0,' + (64 * (1 - t)).toFixed(1) + 'px,0)';
        });
        spin = 2 * Math.PI * sine(clamp((q - 0.04) / 0.62));
      } else {
        spin = 2 * Math.PI * sine(q);
      }
    }

    // Tilt towards the mouse: a spring follows the aim, so the coin eases after the pointer.
    let mx = null;
    let my = null;
    window.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse' && e.pointerType !== 'pen') return;
      mx = e.clientX;
      my = e.clientY;
      wake();
    }, { passive: true });
    document.addEventListener('mouseleave', () => { mx = null; my = null; });

    let tx = 0;
    let ty = 0;
    let vx = 0;
    let vy = 0;
    let q = -1;
    let last = 0;
    let raf = 0;
    let near = false;

    function frame(now) {
      raf = 0;
      const dt = Math.min(0.05, last ? (now - last) / 1000 : 0.016);
      last = now;
      const t = target();
      if (q < 0 || gliding) q = t;
      else q += (t - q) * (1 - Math.exp(-dt / 0.085));
      if (Math.abs(t - q) < 0.0004) q = t;
      place(q);

      let ax;
      let ay;
      if (mx !== null) {
        // Where the coin is on screen, from the measurements (no layout reads in a frame): the stage scrolls in, stays
        // put while pinned, then scrolls on; the coin is k of the way back from its place to the middle.
        const y = window.scrollY;
        const stageTop = coin.pinned ? Math.max(coin.top - y, Math.min(0, coin.top + coin.total - y)) : coin.stageTop - y;
        const k = coin.pinned ? 1 - ease(clamp((q - 0.04) / 0.58)) : 0;
        const reach = 0.55 * Math.max(window.innerWidth, window.innerHeight);
        ay = 0.5 * Math.tanh((1.6 * (mx - (M.ax + M.dx * k))) / reach);
        ax = 0.36 * Math.tanh((1.6 * (my - (stageTop + M.ay + M.dy * k))) / reach);
      } else {
        ay = 0.17 * Math.sin(now / 1700); // no mouse: a slow sway
        ax = 0.07 * Math.sin(now / 2300 + 1);
      }
      const w = 8; // spring stiffness (critically damped)
      vx += (w * w * (ax - tx) - 2 * w * vx) * dt;
      vy += (w * w * (ay - ty) - 2 * w * vy) * dt;
      tx += vx * dt;
      ty += vy * dt;

      if (gl) gl.draw(spin, tx, ty);
      else flip.style.transform = 'rotateX(' + (-tx).toFixed(4) + 'rad) rotateY(' + (spin + ty).toFixed(4) + 'rad)';
      if (near && !document.hidden) raf = requestAnimationFrame(frame);
    }
    function wake() {
      if (near && !raf) {
        last = 0;
        raf = requestAnimationFrame(frame);
      }
    }
    // After the page switches to or from a glide's flat version: the state for the new spot, at once.
    coin.sync = () => {
      q = target();
      place(q);
      if (gl) gl.draw(spin, tx, ty);
      wake();
    };

    // Runs only while the section is on (or close to) the screen.
    if ('IntersectionObserver' in window) {
      new IntersectionObserver((en) => {
        near = en[en.length - 1].isIntersecting;
        if (near) {
          load3d();
          wake();
        }
      }, { rootMargin: '25% 0px 25% 0px' }).observe(sec);
    } else {
      near = true;
      wake();
    }
    document.addEventListener('visibilitychange', wake);
    window.addEventListener('scroll', wake, { passive: true });

    // The 3D coin. WebGL 2 is checked first, so a phone without it keeps the flat seal without loading anything.
    let asked = false;
    function load3d() {
      if (asked || !canvas) return;
      asked = true;
      if (!gpu()) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      import(new URL('coin.js', HERE).href)
        .then((mod) => mod.createCoin(canvas, {
          size: holder.offsetWidth * M.big * dpr > 420 ? 1024 : 768, // the faces' detail: less for a small coin
          onLost() {
            gl = null;
            holder.classList.remove('g-3d');
          },
        }))
        .then((c) => {
          gl = c;
          px = 0;
          sizeCanvas();
          gl.draw(spin, tx, ty);
          holder.classList.add('g-3d');
          wake();
        })
        .catch((err) => { if (window.console) console.error(err); });
    }
    whenIdle(load3d, 4000);

    let rraf = 0;
    const remeasure = () => {
      rraf = 0;
      measure();
      wake();
    };
    window.addEventListener('resize', () => { if (!rraf) rraf = requestAnimationFrame(remeasure); });
    window.addEventListener('load', remeasure);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(remeasure);
    if ('ResizeObserver' in window) new ResizeObserver(() => { if (!rraf) rraf = requestAnimationFrame(remeasure); }).observe(document.body);
    measure();
    place(target());
  }

  /* ------------------------------------------------------------------ how it works: the laptop in the deep */

  // With motion on and a big enough screen, the steps section is pinned for about four screens (.h-pin in site.css). It
  // starts as a plain screen with the heading in the middle: the screen of a laptop (a phone, on phones held upright),
  // seen from so close that it fills the view. Scrolling pulls the view back out of it into the deep, where the laptop
  // floats with a blank screen, and the steps slide past in front of that screen one after another. Then the view goes
  // back into the screen, which fills the view again as plain page, and the guarantee follows. The laptop is drawn on a
  // canvas (nothing to load), and only while the section is on screen. A scrolled-to state is eased in over 85 ms, so
  // wheel steps don't jump. A button glide lands on the first step (land); on its flat page the section is one still
  // screen of that.
  const how = { on: false, pinned: false, top: 0, total: 0, travel: 0, land: 0.3, sec: null, sync: null, seamless: null };

  function initHow() {
    const sec = $('how');
    const stage = $('h-stage');
    const canvas = $('h-device');
    const head = $('h-head');
    const list = $('h-steps');
    if (!sec || !stage || !canvas || !head || !list || !root.classList.contains('anim')) return;
    const g = canvas.getContext('2d');
    if (!g) return;
    const steps = Array.from(list.children);
    const tops = steps.map((li) => li.querySelector('.step-top'));
    const shade = stage.querySelector('.h-shade');
    const prog = stage.querySelector('.h-progress');
    const cur = $('h-cur');
    const fill = $('h-fill');
    how.on = true;
    how.sec = sec;
    pins.push(how);

    const probe = document.createElement('div'); // the small viewport's height (svh), as in the dive
    probe.setAttribute('aria-hidden', 'true');
    probe.style.cssText = 'position:absolute;left:0;top:0;width:1px;height:100vh;height:100svh;visibility:hidden;pointer-events:none';
    stage.appendChild(probe);

    // The timeline, in screens of scroll while pinned.
    const RUN = 3.95;
    const OUT = [0, 0.8]; // the view pulls back out of the screen
    const IN = [3.2, 3.95]; // and goes back into it
    const HEAD = [0.42, 0.72]; // the heading fades as the first step comes in
    const SLIDES = [[0.45, 1.05], [1.3, 1.9], [2.15, 2.75], [3.0, 3.5]]; // each step slides on by one place
    const holdMid = (i) => (SLIDES[i][1] + SLIDES[i + 1][0]) / 2; // the middle of step i's still stretch
    const LAND = holdMid(0);
    how.land = LAND / RUN;

    const docTop = (el) => {
      let y = 0;
      for (let n = el; n; n = n.offsetParent) y += n.offsetTop;
      return y;
    };

    // The laptop's screen at rest: its size and centre (sw, sh, cx, cy), the zoom at which it covers the whole stage (z1),
    // and the stage's size (W, L; H is the small viewport's height).
    let M = null;
    function measure() {
      if (flat) return; // a glide's flat page: keep the pinned page's measurements
      const W = stage.clientWidth || window.innerWidth;
      const H = probe.offsetHeight || window.innerHeight;
      const phone = W < 700 && H > W;
      let sw;
      let sh;
      if (phone) {
        sh = Math.min(0.7 * H, 2.12 * 0.74 * W);
        sw = sh / 2.12;
      } else {
        sw = Math.min(W * (W >= 1100 ? 0.5 : 0.7), (0.86 * W) / 1.24, ((0.66 * H) / 1.3) * 1.6);
        sh = sw / 1.6;
      }
      const pin = H >= 520 && sw >= (phone ? 220 : 440);
      if (pin !== how.pinned) {
        how.pinned = pin;
        root.classList.toggle('h-pin', pin);
        if (!pin) {
          head.style.cssText = '';
          steps.forEach((li, i) => { li.style.transform = ''; li.style.opacity = ''; tops[i].style.transform = ''; });
          if (shade) shade.style.opacity = '';
          if (prog) prog.style.opacity = '';
        }
      }
      if (!pin) {
        M = null;
        return;
      }
      sw = Math.round(sw);
      sh = Math.round(sh);
      sec.style.setProperty('--h-run', Math.round(RUN * H) + 'px');
      const L = stage.offsetHeight || H;
      const cx = W / 2;
      const cy = Math.round(H * (phone ? 0.47 : 0.44));
      const z1 = (phone ? 1.12 : 1.05) * Math.max(W / sw, (2 * L - H) / sh);
      const below = phone ? sh / 2 + 0.08 * sw : sh / 2 + 0.17 * sw; // from the screen's centre to the device's foot
      M = { W, H, L, phone, sw, sh, cx, cy, z1, lz: Math.log(z1), gap: phone ? 0.95 * W : 0.8 * W };
      stage.style.setProperty('--sx', Math.round(cx - sw / 2) + 'px');
      stage.style.setProperty('--sy', Math.round(cy - sh / 2) + 'px');
      stage.style.setProperty('--sw', sw + 'px');
      stage.style.setProperty('--sh', sh + 'px');
      stage.style.setProperty('--k', (phone ? Math.min(0.82, Math.max(0.62, sw / 330)) : Math.min(1.15, Math.max(0.7, sw / 760))).toFixed(3));
      stage.style.setProperty('--py', Math.round(Math.min(H - 44, cy + below + (phone ? 26 : 0.05 * H))) + 'px');
      stage.style.setProperty('--gy', cy + 'px');
      stage.style.setProperty('--gr', Math.round(1.05 * Math.max(sw, sh)) + 'px');
      how.top = docTop(sec);
      how.total = Math.max(1, sec.offsetHeight - stage.offsetHeight);
      // The canvas: the stage's size, at up to 2 device pixels per pixel and about 4.5 million pixels in all.
      let dpr = Math.min(window.devicePixelRatio || 1, 2);
      dpr = Math.min(dpr, Math.sqrt(4.5e6 / Math.max(1, W * L)));
      const cw = Math.round(W * dpr);
      const ch = Math.round(L * dpr);
      if (canvas.width !== cw || canvas.height !== ch) {
        canvas.width = cw;
        canvas.height = ch;
      }
      M.dpr = cw / W;
    }

    const target = () => {
      if (flat || !how.pinned) return how.land;
      return clamp((window.scrollY - how.top) / how.total);
    };
    // Which step is in front: -1 (the first still off to the right) to 3 (the last gone off to the left).
    function focusAt(u) {
      let f = -1;
      SLIDES.forEach((sl, k) => {
        if (u >= sl[1]) f = k;
        else if (u > sl[0]) f = k - 1 + ease((u - sl[0]) / (sl[1] - sl[0]));
      });
      return f;
    }
    // How close the view is: z1 (inside the screen) to 1 (the laptop at rest), eased evenly in and out.
    // Out of the screen it starts at speed and settles; back in, it gathers speed and ends inside the screen, where the
    // view is plain page, so neither end shows a pause.
    function zoomAt(u) {
      if (u <= IN[0]) {
        const t = 1 - clamp((u - OUT[0]) / (OUT[1] - OUT[0]));
        return Math.exp(M.lz * t * t * t);
      }
      const t = clamp((u - IN[0]) / (IN[1] - IN[0]));
      return Math.exp(M.lz * t * t * t);
    }
    const smooth = (a, b, x) => {
      const t = clamp((x - a) / (b - a));
      return t * t * (3 - 2 * t);
    };

    // Drawing. The shapes are in the device's own units (the rest size, the screen's centre at 0,0); the canvas maps them
    // to the stage at the current zoom, so the edges stay sharp however close the view is.
    function rp(x, y, w, h, r) { // adds a rounded rectangle to the path
      g.moveTo(x + r, y);
      g.arcTo(x + w, y, x + w, y + h, r);
      g.arcTo(x + w, y + h, x, y + h, r);
      g.arcTo(x, y + h, x, y, r);
      g.arcTo(x, y, x + w, y, r);
      g.closePath();
    }
    function rr(x, y, w, h, r) {
      g.beginPath();
      rp(x, y, w, h, r);
    }
    // A rounded frame: the outer rectangle less the inner one (the screen stays see-through).
    function ring(o, i, fill) {
      g.beginPath();
      rp(o[0], o[1], o[2], o[3], o[4]);
      rp(i[0], i[1], i[2], i[3], i[4]);
      g.fillStyle = fill;
      g.fill('evenodd');
    }
    function glassOn(x, y, w, h, r, a) {
      // The blank screen: dark glass, with a soft sheen from the top left. a = 0 is clear (the page shows through).
      if (a <= 0.002) return;
      rr(x, y, w, h, r);
      g.fillStyle = 'rgba(3, 11, 18, ' + (0.74 * a).toFixed(3) + ')';
      g.fill();
      const sheen = g.createLinearGradient(x, y, x + w * 0.55, y + h);
      sheen.addColorStop(0, 'rgba(214, 236, 250, ' + (0.075 * a).toFixed(3) + ')');
      sheen.addColorStop(0.42, 'rgba(214, 236, 250, ' + (0.02 * a).toFixed(3) + ')');
      sheen.addColorStop(0.43, 'rgba(214, 236, 250, 0)');
      g.fillStyle = sheen;
      g.fill();
      g.lineWidth = 1 / g.getTransform().a;
      g.strokeStyle = 'rgba(0, 0, 0, ' + (0.5 * a).toFixed(3) + ')';
      g.stroke();
    }
    function silver(y0, y1, top, bottom) {
      const gr = g.createLinearGradient(0, y0, 0, y1);
      gr.addColorStop(0, top);
      gr.addColorStop(1, bottom);
      return gr;
    }
    function laptop(sw, sh, a) {
      const bz = 0.028 * sw; // bezel at the sides and top
      const chin = 0.05 * sw; // and below the screen
      const rim = 0.0055 * sw; // the lid's metal edge
      const lw = sw + 2 * (bz + rim);
      const lt = -sh / 2 - bz - rim;
      const lb = sh / 2 + chin + rim;
      // the deck: its top seen from a little above (a flat trapezoid), then its front edge
      const dTop = lb - 0.004 * sw;
      const dDepth = 0.074 * sw;
      const backW = lw * 0.985;
      const frontW = lw * 1.13;
      const dFront = dTop + dDepth;
      const edge = 0.016 * sw;
      g.beginPath();
      g.moveTo(-backW / 2, dTop);
      g.lineTo(backW / 2, dTop);
      g.lineTo(frontW / 2, dFront);
      g.lineTo(-frontW / 2, dFront);
      g.closePath();
      g.fillStyle = silver(dTop, dFront, '#7F8F9C', '#B4C2CD');
      g.fill();
      // the keyboard's well and the trackpad, barely darker
      const at = (t) => [backW + (frontW - backW) * t, dTop + dDepth * t];
      const [w1, y1] = at(0.14);
      const [w2, y2] = at(0.56);
      g.beginPath();
      g.moveTo(-w1 * 0.4, y1);
      g.lineTo(w1 * 0.4, y1);
      g.lineTo(w2 * 0.4, y2);
      g.lineTo(-w2 * 0.4, y2);
      g.closePath();
      g.fillStyle = 'rgba(12, 26, 38, 0.2)';
      g.fill();
      const [w3, y3] = at(0.66);
      const [w4, y4] = at(0.93);
      g.beginPath();
      g.moveTo(-w3 * 0.15, y3);
      g.lineTo(w3 * 0.15, y3);
      g.lineTo(w4 * 0.15, y4);
      g.lineTo(-w4 * 0.15, y4);
      g.closePath();
      g.fillStyle = 'rgba(12, 26, 38, 0.1)';
      g.fill();
      rr(-frontW / 2, dFront - edge * 0.25, frontW, edge * 1.25, edge * 0.6);
      g.fillStyle = silver(dFront, dFront + edge, '#AAB7C1', '#5D6B77');
      g.fill();
      g.fillStyle = 'rgba(244, 248, 251, 0.55)'; // the deck's front corner catches the light
      g.fillRect(-frontW / 2 + edge, dFront - edge * 0.25, frontW - 2 * edge, Math.max(0.6, 0.0016 * sw));
      // the hinge, in shadow under the lid
      g.fillStyle = '#1D2730';
      g.fillRect(-lw * 0.42, lb - 0.006 * sw, lw * 0.84, 0.011 * sw);
      // the lid: a thin metal edge around black glass, around the screen
      const lr = 0.03 * sw;
      const glassBox = [-lw / 2 + rim, lt + rim, lw - 2 * rim, lb - lt - 2 * rim, lr - rim];
      const screenBox = [-sw / 2, -sh / 2, sw, sh, 0.006 * sw];
      ring([-lw / 2, lt, lw, lb - lt, lr], glassBox, silver(lt, lb, '#B9C7D2', '#77889A'));
      ring(glassBox, screenBox, '#07090C');
      // the camera
      g.beginPath();
      g.arc(0, lt + rim + bz * 0.5, Math.max(0.8, 0.0042 * sw), 0, Math.PI * 2);
      g.fillStyle = '#1A222B';
      g.fill();
      glassOn(-sw / 2, -sh / 2, sw, sh, 0.006 * sw, a);
      // light from above along the lid's top edge
      g.fillStyle = 'rgba(214, 236, 250, 0.6)';
      g.fillRect(-lw / 2 + lr, lt, lw - 2 * lr, Math.max(0.6, 0.0015 * sw));
    }
    function phone(sw, sh, a) {
      const m = 0.045 * sw; // black border around the screen
      const fr = 0.016 * sw; // the metal frame
      const bw = sw + 2 * (m + fr);
      const bh = sh + 2 * (m + fr);
      const r = 0.17 * sw;
      // the buttons on the sides
      g.fillStyle = '#7D8C98';
      rr(bw / 2 - fr * 0.4, -bh * 0.2, fr * 1.1, bh * 0.12, fr * 0.5);
      g.fill();
      rr(-bw / 2 - fr * 0.7, -bh * 0.26, fr * 1.1, bh * 0.07, fr * 0.5);
      g.fill();
      rr(-bw / 2 - fr * 0.7, -bh * 0.17, fr * 1.1, bh * 0.07, fr * 0.5);
      g.fill();
      const front = [-bw / 2 + fr, -bh / 2 + fr, bw - 2 * fr, bh - 2 * fr, r - fr];
      ring([-bw / 2, -bh / 2, bw, bh, r], front, silver(-bh / 2, bh / 2, '#B9C7D2', '#728394'));
      ring(front, [-sw / 2, -sh / 2, sw, sh, 0.12 * sw], '#07090C');
      glassOn(-sw / 2, -sh / 2, sw, sh, 0.12 * sw, a);
      // the camera, a small dot at the top of the screen
      g.beginPath();
      g.arc(0, -sh / 2 + 0.07 * sw, Math.max(1, 0.028 * sw), 0, Math.PI * 2);
      g.fillStyle = '#020304';
      g.fill();
      g.fillStyle = 'rgba(214, 236, 250, 0.55)';
      g.fillRect(-bw / 2 + r, -bh / 2, bw - 2 * r, Math.max(0.6, 0.004 * sw));
    }

    let drawn = -1; // the zoom and glass last drawn, so a frame that changes neither draws nothing
    let drawnA = -1;
    function draw(z, a) {
      if (z === drawn && a === drawnA) return;
      drawn = z;
      drawnA = a;
      const k = M.dpr;
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, canvas.width, canvas.height);
      if (z > M.z1 * 0.999) return; // inside the screen: nothing of the laptop is in view
      const t = (z - 1) / (M.z1 - 1); // 0 at rest, 1 inside the screen
      const x = M.cx + (M.W / 2 - M.cx) * t;
      const y = M.cy + (M.H / 2 - M.cy) * t;
      g.setTransform(k * z, 0, 0, k * z, k * x, k * y);
      if (M.phone) phone(M.sw, M.sh, a);
      else laptop(M.sw, M.sh, a);
    }

    // One state of the scene, for a progress q (0 to 1).
    function render(q) {
      if (!M) return;
      const u = q * RUN;
      const z = zoomAt(u);
      const away = 1 - Math.log(z) / M.lz; // 0 inside the screen, 1 at rest
      const a = smooth(0.05, 0.75, away); // the glass and the deep's shade come in as the view leaves the screen
      draw(z, a);
      if (shade) shade.style.opacity = a.toFixed(3);
      // the heading sits on the screen it starts on, and goes with it
      const t = (z - 1) / (M.z1 - 1);
      const hx = (M.cx - M.W / 2) * (1 - t);
      const hy = (M.cy - M.H / 2) * (1 - t);
      const ho = 1 - smooth(HEAD[0], HEAD[1], u);
      head.style.opacity = ho.toFixed(3);
      head.style.visibility = ho > 0.002 ? '' : 'hidden';
      head.style.transform = 'translate3d(' + hx.toFixed(1) + 'px,' + hy.toFixed(1) + 'px,0) scale(' + (z / M.z1).toFixed(4) + ')';
      // the steps slide past in front; each number moves a little ahead of its step, as if nearer
      const f = focusAt(u);
      steps.forEach((li, i) => {
        const d = i - f;
        const o = 1 - smooth(0.42, 0.95, Math.abs(d));
        li.style.opacity = o.toFixed(3);
        li.style.visibility = o > 0.002 ? '' : 'hidden';
        li.style.transform = 'translate3d(' + (d * M.gap).toFixed(1) + 'px,0,0)';
        tops[i].style.transform = 'translate3d(' + (d * 0.22 * M.gap).toFixed(1) + 'px,0,0)';
      });
      if (prog) {
        const on = smooth(-1, -0.45, f) * (1 - smooth(2.45, 3, f));
        prog.style.opacity = on.toFixed(3);
        if (cur) cur.textContent = '0' + (Math.min(2, Math.max(0, Math.round(f))) + 1);
        if (fill) fill.style.transform = 'scaleX(' + clamp(f / 2).toFixed(4) + ')';
      }
    }

    let q = -1;
    let last = 0;
    let raf = 0;
    let near = false;
    function frame(now) {
      raf = 0;
      if (!M) return;
      const dt = Math.min(0.05, last ? (now - last) / 1000 : 0.016);
      last = now;
      const t = target();
      if (q < 0 || gliding) q = t;
      else q += (t - q) * (1 - Math.exp(-dt / 0.085));
      if (Math.abs(t - q) < 0.00005) q = t;
      render(q);
      if (near && !document.hidden && q !== t) raf = requestAnimationFrame(frame); // until it has caught up
    }
    function wake() {
      if (near && M && !raf) {
        last = 0;
        raf = requestAnimationFrame(frame);
      }
    }
    how.sync = () => {
      q = target();
      if (M) render(q);
      wake();
    };
    how.seamless = (dy) => Math.abs(dy / how.total - how.land) < 0.002;

    // Tabbing to a step's link brings that step to the front.
    list.addEventListener('focusin', (e) => {
      if (!how.pinned || flat || gliding) return;
      const i = steps.findIndex((li) => li.contains(e.target));
      if (i < 0) return;
      const y = how.top + (holdMid(i) / RUN) * how.total;
      if (Math.abs(window.scrollY - y) > 2) window.scrollTo(0, y);
    });

    if ('IntersectionObserver' in window) {
      new IntersectionObserver((en) => {
        near = en[en.length - 1].isIntersecting;
        stage.classList.toggle('h-near', near);
        if (near) wake();
      }, { rootMargin: '10% 0px 10% 0px' }).observe(sec);
    } else {
      near = true;
      stage.classList.add('h-near');
    }
    document.addEventListener('visibilitychange', wake);
    window.addEventListener('scroll', wake, { passive: true });

    let rraf = 0;
    const remeasure = () => {
      rraf = 0;
      measure();
      drawn = -1;
      if (M) render(q < 0 ? target() : q);
      wake();
    };
    window.addEventListener('resize', () => { if (!rraf) rraf = requestAnimationFrame(remeasure); });
    window.addEventListener('load', remeasure);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(remeasure);
    if ('ResizeObserver' in window) new ResizeObserver(() => { if (!rraf) rraf = requestAnimationFrame(remeasure); }).observe(document.body);
    measure();
    if (M) render(target());
  }

  /* ------------------------------------------------------------------ the ads reel */

  // With motion on, the row of sample ads becomes a reel: the ads stand on a ring of see-through film, seen from a
  // little above, and only the front of the ring is in view. Drag or swipe it, scroll it sideways on a trackpad, use the
  // arrows (buttons, or the keys once it has focus), or click an ad at the side to bring it to the front. The ads are
  // HTML (CSS 3D); the film is drawn on a canvas behind them with the same perspective. With only a few ads, the ring
  // shows them more than once (the copies are hidden from screen readers). It only redraws while it moves.
  function initReel() {
    const row = document.querySelector('.ads-row');
    if (!row || !root.classList.contains('anim')) return;
    if (!(window.CSS && CSS.supports && CSS.supports('transform-style', 'preserve-3d'))) return;
    const ads = Array.from(row.children).filter((el) => el.classList.contains('ad'));
    if (ads.length < 2) return;

    const el = (tag, cls) => {
      const n = document.createElement(tag);
      if (cls) n.className = cls;
      return n;
    };
    const reel = el('div', 'reel');
    reel.setAttribute('role', 'region');
    reel.setAttribute('aria-roledescription', 'carousel');
    reel.setAttribute('aria-label', 'Sample ads');
    const view = el('div', 'reel-view');
    view.tabIndex = 0;
    view.setAttribute('aria-label', 'Sample ads: use the left and right arrow keys to turn the reel');
    const film = el('canvas', 'reel-film');
    film.setAttribute('aria-hidden', 'true');
    const ring = el('div', 'reel-ring');
    view.append(film, ring);
    const chevron = (d) => '<svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="' + d + '"/></svg>';
    const nav = el('div', 'reel-nav');
    const prev = el('button', 'reel-btn');
    prev.type = 'button';
    prev.setAttribute('aria-label', 'Previous ad');
    prev.innerHTML = chevron('M12.5 4.5 7 10l5.5 5.5');
    const next = el('button', 'reel-btn');
    next.type = 'button';
    next.setAttribute('aria-label', 'Next ad');
    next.innerHTML = chevron('M7.5 4.5 13 10l-5.5 5.5');
    const count = el('span', 'reel-count');
    count.setAttribute('aria-live', 'polite');
    nav.append(prev, count, next);
    reel.append(view, nav);

    // The cards: the ads, then copies until the ring is long enough that an ad never shows twice at the same spot.
    const RATIO = (fig) => (fig.classList.contains('ad-feed') ? 0.8 : 0.5625); // width / height
    const GAP = 0.07; // between two ads, as a share of their height
    const setLen = ads.reduce((a, fig) => a + RATIO(fig) + GAP, 0); // one round of the ads, in ad heights
    const copies = Math.max(2, Math.ceil(5.6 / setLen)); // the widest view shows about 4.6 ad heights of ring
    const cards = [];
    for (let c = 0; c < copies; c++) {
      ads.forEach((fig, i) => {
        const card = c ? fig.cloneNode(true) : fig;
        if (c) {
          card.setAttribute('aria-hidden', 'true');
          card.removeAttribute('id');
          card.querySelectorAll('img').forEach((im) => { im.alt = ''; });
        }
        card.classList.remove('reveal', 'in', 'now');
        const shade = el('div', 'reel-shade');
        card.appendChild(shade);
        ring.appendChild(card);
        cards.push({ el: card, shade, i, r: RATIO(fig), s: 0, w: 0, h: 0, a: 9, hidden: false });
      });
    }
    row.replaceWith(reel);

    // Geometry for the screen size (all of it scales with the ads' height).
    let L = 0; // the ring's length along the front edge of the ads, in px
    let R = 0; // its radius
    let A0 = 0.5; // ads fade out between these angles (radians) either side of the front
    let A1 = 1;
    const V = {}; // the view: perspective, camera tilt, where the ring sits
    function layout() {
      const W = window.innerWidth;
      const H = window.innerHeight;
      const phone = W <= 760;
      let h = W >= 1100 ? 430 : phone ? 340 : 390;
      h = Math.round(Math.max(250, Math.min(h, 0.52 * H, phone ? 1.05 * W : 1e9)));
      R = h * (phone ? 1.62 : W >= 1100 ? 1.6 : 1.5);
      A0 = phone ? 0.42 : 0.5;
      A1 = phone ? 0.95 : 1.02;
      V.P = Math.round(h * (phone ? 3.1 : 2.6));
      V.tilt = (phone ? -12 : -14) * (Math.PI / 180);
      V.ct = Math.cos(V.tilt);
      V.st = Math.sin(V.tilt);
      V.h = h;
      V.film = 0.62 * h; // the film's width
      V.filmR = R + 0.2 * V.film; // its middle line: the ads stand a little in from it, so most of it is in front
      V.W = W;
      V.H = Math.round(h * 1.36); // the view's height
      V.po = Math.round(V.H * 0.42); // the perspective's eye height in the view
      // Put the front ad's foot at 80% of the view: the ring's centre is R·sin(tilt) above it, before perspective.
      const foot = V.H * 0.8;
      V.top = V.po + (foot - V.po) * (V.P + R * (1 - V.ct)) / V.P + R * V.st;
      view.style.setProperty('--reel-h', V.H + 'px');
      view.style.setProperty('--reel-p', V.P + 'px');
      view.style.setProperty('--reel-po', V.po + 'px');
      ring.style.top = V.top.toFixed(1) + 'px';
      ring.style.transform = 'translateZ(' + (-R).toFixed(1) + 'px) rotateX(' + V.tilt.toFixed(5) + 'rad)';
      let s = 0;
      cards.forEach((c) => {
        c.h = h;
        c.w = Math.round(c.r * h);
        c.s = s + c.w / 2;
        s += c.w + GAP * h;
        c.el.style.width = c.w + 'px';
        c.el.style.height = c.h + 'px';
        c.el.style.left = -c.w / 2 + 'px';
        c.el.style.top = -c.h + 'px';
      });
      L = s;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      film.width = Math.round(W * dpr);
      film.height = Math.round(V.H * dpr);
      V.dpr = dpr;
    }

    // Where a point of the ring's floor (angle a from the front, distance r from the centre) lands in the view: the same
    // sums the browser does for the ads (ring: rotateX(tilt), then back by R; then the view's perspective).
    function proj(a, r) {
      const x = r * Math.sin(a);
      const z = r * Math.cos(a);
      const y = -z * V.st; // rotateX: y' = y cos - z sin (y = 0 on the floor)
      const Z = z * V.ct - R;
      const k = V.P / (V.P - Z);
      return [V.W / 2 + x * k, V.po + (V.top + y - V.po) * k];
    }

    let pos = 0; // how far the reel has turned, in px along the front edge of the ads
    let target = 0;
    let vel = 0;
    const wrap = (d) => d - L * Math.round(d / L);
    const smooth = (a, b, x) => {
      const t = clamp((x - a) / (b - a));
      return t * t * (3 - 2 * t);
    };

    function drawFilm() {
      const g = film.getContext('2d');
      const k = V.dpr;
      g.setTransform(k, 0, 0, k, 0, 0);
      g.clearRect(0, 0, V.W, V.H);
      const half = V.film / 2;
      const rIn = V.filmR - half;
      const rOut = V.filmR + half;
      const band = 0.19 * V.film; // the sprocket-hole bands along both edges
      const amax = A1 + 0.12;
      const fade = (a) => 1 - smooth(A0 + 0.05, amax, Math.abs(a));
      const N = 72;
      // The film itself, in slices so it can fade towards the sides.
      for (let i = 0; i < N; i++) {
        const a0 = -amax + (2 * amax * i) / N;
        const a1 = a0 + (2 * amax) / N + 0.002;
        const f = fade((a0 + a1) / 2);
        if (f <= 0.003) continue;
        const p1 = proj(a0, rIn);
        const p2 = proj(a1, rIn);
        const p3 = proj(a1, rOut);
        const p4 = proj(a0, rOut);
        g.beginPath();
        g.moveTo(p1[0], p1[1]);
        g.lineTo(p2[0], p2[1]);
        g.lineTo(p3[0], p3[1]);
        g.lineTo(p4[0], p4[1]);
        g.closePath();
        g.fillStyle = 'rgba(176, 212, 238, ' + (0.13 * f).toFixed(4) + ')';
        g.fill();
        // the denser edge bands
        for (const [ra, rb] of [[rIn, rIn + band], [rOut - band, rOut]]) {
          const q1 = proj(a0, ra);
          const q2 = proj(a1, ra);
          const q3 = proj(a1, rb);
          const q4 = proj(a0, rb);
          g.beginPath();
          g.moveTo(q1[0], q1[1]);
          g.lineTo(q2[0], q2[1]);
          g.lineTo(q3[0], q3[1]);
          g.lineTo(q4[0], q4[1]);
          g.closePath();
          g.fillStyle = 'rgba(176, 212, 238, ' + (0.11 * f).toFixed(4) + ')';
          g.fill();
        }
      }
      // The edges, as fine bright lines.
      for (const r of [rIn, rOut]) {
        for (let i = 0; i < N; i++) {
          const a0 = -amax + (2 * amax * i) / N;
          const a1 = a0 + (2 * amax) / N;
          const f = fade((a0 + a1) / 2);
          if (f <= 0.003) continue;
          const p1 = proj(a0, r);
          const p2 = proj(a1, r);
          g.beginPath();
          g.moveTo(p1[0], p1[1]);
          g.lineTo(p2[0], p2[1]);
          g.strokeStyle = 'rgba(214, 236, 250, ' + (0.5 * f).toFixed(4) + ')';
          g.lineWidth = 1.2;
          g.stroke();
        }
      }
      // The sprocket holes and the frame lines move with the ads (the film runs as the reel turns).
      const pitch = 0.055 * V.h; // along the middle line
      const holeW = 0.5 * pitch;
      const holeD = 0.5 * band;
      const first = Math.ceil((-amax * V.filmR + pos) / pitch);
      const last = Math.floor((amax * V.filmR + pos) / pitch);
      g.lineWidth = 1;
      for (let j = first; j <= last; j++) {
        const a = (j * pitch - pos) / V.filmR;
        const f = fade(a);
        if (f <= 0.003) continue;
        const da = holeW / 2 / V.filmR;
        for (const rc of [rIn + band / 2, rOut - band / 2]) {
          const p1 = proj(a - da, rc - holeD / 2);
          const p2 = proj(a + da, rc - holeD / 2);
          const p3 = proj(a + da, rc + holeD / 2);
          const p4 = proj(a - da, rc + holeD / 2);
          g.beginPath();
          g.moveTo(p1[0], p1[1]);
          g.lineTo(p2[0], p2[1]);
          g.lineTo(p3[0], p3[1]);
          g.lineTo(p4[0], p4[1]);
          g.closePath();
          g.fillStyle = 'rgba(3, 13, 22, ' + (0.55 * f).toFixed(4) + ')';
          g.fill();
          g.strokeStyle = 'rgba(214, 236, 250, ' + (0.42 * f).toFixed(4) + ')';
          g.stroke();
        }
        if (j % 4 === 0) { // a frame line across the picture area every fourth hole
          const p1 = proj(a, rIn + band);
          const p2 = proj(a, rOut - band);
          g.beginPath();
          g.moveTo(p1[0], p1[1]);
          g.lineTo(p2[0], p2[1]);
          g.strokeStyle = 'rgba(214, 236, 250, ' + (0.16 * f).toFixed(4) + ')';
          g.stroke();
        }
      }
    }

    function draw() {
      cards.forEach((c) => {
        const a = wrap(c.s - pos) / R;
        c.a = a;
        const fa = Math.abs(a);
        const op = 1 - smooth(A0, A1, fa);
        if (op <= 0.002) {
          if (!c.hidden) {
            c.hidden = true;
            c.el.style.visibility = 'hidden';
          }
          return;
        }
        if (c.hidden) {
          c.hidden = false;
          c.el.style.visibility = '';
        }
        c.el.style.transform = 'rotateY(' + a.toFixed(5) + 'rad) translateZ(' + R.toFixed(1) + 'px)';
        c.el.style.opacity = op.toFixed(3);
        c.shade.style.opacity = (0.62 * smooth(0.04, A1, fa)).toFixed(3);
      });
      drawFilm();
    }

    // The ad nearest the front, and where the reel turns to for the next or previous one.
    const nearest = (p) => {
      let best = null;
      cards.forEach((c) => {
        const d = wrap(c.s - p);
        if (!best || Math.abs(d) < Math.abs(best.d)) best = { c, d };
      });
      return best;
    };
    const snap = (p) => p + nearest(p).d;
    function step(n) {
      const here = nearest(target).c;
      const k = cards.indexOf(here);
      const to = cards[(k + n + cards.length * 4) % cards.length];
      target = target + wrap(to.s - target);
      kick();
    }
    let shown = -1;
    function label() {
      const i = nearest(target).c.i;
      if (i === shown) return;
      shown = i;
      count.textContent = i + 1 + ' / ' + ads.length;
    }

    // Motion: a spring towards the target (stiffer for the arrows, softer for the first sweep in).
    let raf = 0;
    let last = 0;
    let stiff = 70;
    let drag = null;
    let wheelHold = false;
    function frame(now) {
      raf = 0;
      const dt = Math.min(0.05, last ? (now - last) / 1000 : 0.016);
      last = now;
      if (!drag && !wheelHold) {
        const k = stiff;
        vel += (k * (target - pos) - 2 * Math.sqrt(k) * vel) * dt;
        pos += vel * dt;
        if (Math.abs(target - pos) < 0.05 && Math.abs(vel) < 0.5) {
          pos = target;
          vel = 0;
          stiff = 70;
        }
      }
      draw();
      label();
      if (drag || wheelHold || pos !== target) raf = requestAnimationFrame(frame);
    }
    function kick() {
      if (!raf) {
        last = 0;
        raf = requestAnimationFrame(frame);
      }
    }

    // Drag and swipe. A mostly sideways move turns the reel; up and down is left to the page (touch-action: pan-y).
    view.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      drag = { id: e.pointerId, x0: e.clientX, y0: e.clientY, p0: pos, on: false, vx: 0, lx: e.clientX, lt: performance.now(), card: e.target.closest ? e.target.closest('.ad') : null };
    });
    view.addEventListener('pointermove', (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      const dx = e.clientX - drag.x0;
      if (!drag.on) {
        if (Math.abs(dx) < 6 || Math.abs(dx) < Math.abs(e.clientY - drag.y0)) return;
        drag.on = true;
        drag.x0 = e.clientX;
        drag.p0 = pos;
        view.classList.add('drag');
        try { view.setPointerCapture(e.pointerId); } catch (err) { /* fine */ }
        vel = 0;
      }
      const now = performance.now();
      const dtm = Math.max(1, now - drag.lt);
      drag.vx = 0.7 * drag.vx + 0.3 * (((e.clientX - drag.lx) / dtm) * 1000);
      drag.lx = e.clientX;
      drag.lt = now;
      pos = drag.p0 - (e.clientX - drag.x0);
      target = pos;
      kick();
    });
    const release = (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      const d = drag;
      drag = null;
      view.classList.remove('drag');
      if (d.on) {
        // A fling carries on by up to two ads.
        const v = performance.now() - d.lt > 80 ? 0 : -d.vx;
        const reach = Math.max(-2.2, Math.min(2.2, (v * 0.2) / (0.75 * V.h))) * 0.75 * V.h;
        target = snap(pos + reach);
        vel = v;
      } else if (e.type === 'pointerup' && d.card) {
        // A click on an ad at the side brings it to the front.
        const c = cards.find((x) => x.el === d.card);
        if (c && Math.abs(c.a) > 0.05) target = pos + wrap(c.s - pos);
      }
      kick();
    };
    view.addEventListener('pointerup', release);
    view.addEventListener('pointercancel', release);
    view.addEventListener('lostpointercapture', release);

    // Sideways scrolling on a trackpad (or Shift and the wheel) turns the reel; up and down scrolls the page.
    let wheelT = 0;
    view.addEventListener('wheel', (e) => {
      const dx = e.deltaX || (e.shiftKey ? e.deltaY : 0);
      if (!dx || Math.abs(dx) < Math.abs(e.shiftKey ? 0 : e.deltaY)) return;
      e.preventDefault();
      const unit = e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? V.W : 1;
      pos += dx * unit;
      target = pos;
      vel = 0;
      wheelHold = true;
      clearTimeout(wheelT);
      wheelT = setTimeout(() => {
        wheelHold = false;
        target = snap(pos);
        kick();
      }, 160);
      kick();
    }, { passive: false });

    prev.addEventListener('click', () => step(-1));
    next.addEventListener('click', () => step(1));
    view.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault();
        step(e.key === 'ArrowLeft' ? -1 : 1);
      }
    });

    layout();
    target = pos = snap(0);
    draw();
    label();

    // The first time it comes into view, the reel sweeps in from the right (not during a button glide).
    if ('IntersectionObserver' in window) {
      const seen = new IntersectionObserver((en) => {
        if (!en[en.length - 1].isIntersecting) return;
        seen.disconnect();
        view.classList.add('in');
        if (gliding || reduce) return;
        pos = target - 2.4 * 0.7 * V.h;
        stiff = 16;
        vel = 0;
        draw();
        kick();
      }, { threshold: 0.2 });
      seen.observe(view);
    } else view.classList.add('in');

    let rraf = 0;
    window.addEventListener('resize', () => {
      if (rraf) return;
      rraf = requestAnimationFrame(() => {
        rraf = 0;
        const i = nearest(target).c;
        layout();
        target = pos = i.s;
        vel = 0;
        draw();
      });
    });
  }

  /* ------------------------------------------------------------------ FAQ */

  function initFaq() {
    const qs = Array.from(document.querySelectorAll('.faq-q'));
    const set = (btn, open) => {
      btn.setAttribute('aria-expanded', open ? 'true' : 'false');
      const a = $(btn.getAttribute('aria-controls'));
      if (!a) return;
      a.classList.toggle('open', open);
      if (open) a.removeAttribute('aria-hidden');
      else a.setAttribute('aria-hidden', 'true');
    };
    qs.forEach((btn) => {
      set(btn, btn.getAttribute('aria-expanded') === 'true');
      btn.addEventListener('click', () => {
        const wasOpen = btn.getAttribute('aria-expanded') === 'true';
        qs.forEach((b) => set(b, false));
        if (!wasOpen) set(btn, true);
      });
    });
  }

  /* ------------------------------------------------------------------ sample ad videos
     Each ad is a <figure class="ad" data-video="assets/ads/name.mp4" data-poster="assets/ads/name.jpg">.
     Videos load when they come near the screen, play muted while visible and pause when not.
     Tap a video (or its speaker button) to hear it; only one ad plays sound at a time. */

  function initAds() {
    const figs = Array.from(document.querySelectorAll('.ad[data-video]')).filter((f) => f.getAttribute('data-video'));
    if (!figs.length) return;
    const all = [];

    const setSound = (item, on) => {
      item.video.muted = !on;
      item.fig.classList.toggle('has-sound', on);
      item.btn.setAttribute('aria-pressed', on ? 'true' : 'false');
      item.btn.setAttribute('aria-label', on ? 'Turn sound off' : 'Turn sound on');
    };
    const toggle = (item) => {
      const on = item.video.muted;
      all.forEach((other) => { if (other !== item) setSound(other, false); });
      setSound(item, on);
      if (on && item.video.paused) item.video.play().catch(() => {});
    };
    const load = (item) => {
      if (item.loaded) return;
      item.loaded = true;
      item.video.src = item.src;
      item.video.load();
    };

    figs.forEach((fig) => {
      const media = fig.querySelector('.ad-media');
      const btn = fig.querySelector('.ad-sound');
      const label = fig.getAttribute('data-label') || 'Sample video ad';
      const v = document.createElement('video');
      v.muted = true;
      v.defaultMuted = true;
      v.loop = true;
      v.playsInline = true;
      v.setAttribute('muted', '');
      v.setAttribute('playsinline', '');
      v.preload = 'none';
      v.setAttribute('aria-label', label);
      const poster = fig.getAttribute('data-poster');
      if (poster) {
        v.poster = poster;
        const ph = media.querySelector('.ad-ph');
        if (ph) ph.remove(); // the cover frame shows straight away
      }
      if (reduce) v.controls = true; // no autoplay with reduced motion: the viewer starts it
      media.insertBefore(v, media.firstChild);

      // Phones get the smaller copy of a video when there is one.
      const small = window.innerWidth <= 760 && fig.getAttribute('data-video-small');
      const item = { fig, video: v, btn, src: small || fig.getAttribute('data-video'), loaded: false, visible: false };
      all.push(item);
      fig.classList.add('has-video');

      v.addEventListener('loadeddata', () => {
        const ph = media.querySelector('.ad-ph');
        if (ph) ph.remove();
      });
      if (!reduce && btn) {
        btn.hidden = false;
        btn.setAttribute('aria-pressed', 'false');
        btn.addEventListener('click', () => toggle(item));
        v.addEventListener('click', () => toggle(item));
      }
    });

    if (!('IntersectionObserver' in window)) {
      all.forEach((item) => {
        load(item);
        if (!reduce) item.video.play().catch(() => {});
      });
      return;
    }
    const near = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        if (!en.isIntersecting) return;
        const item = all.find((it) => it.fig === en.target);
        if (item) load(item);
        near.unobserve(en.target);
      });
    }, { rootMargin: '600px 0px' });
    const seen = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        const item = all.find((it) => it.fig === en.target);
        if (!item) return;
        item.visible = en.isIntersecting && en.intersectionRatio >= 0.35;
        if (reduce) {
          if (!item.visible) item.video.pause();
          return;
        }
        if (item.visible) {
          load(item);
          item.video.play().catch(() => {});
        } else {
          item.video.pause();
        }
      });
    }, { threshold: [0, 0.35, 0.6] });
    all.forEach((item) => {
      near.observe(item.fig);
      seen.observe(item.fig);
    });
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
      if (f) f.addEventListener('input', () => f.removeAttribute('aria-invalid'));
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
      p1.textContent = "We've got your details and will reply the same day.";
      const p2 = document.createElement('p');
      p2.className = 'thanks-note';
      p2.textContent = "We've also sent a confirmation to " + email + '. Not there? Check your spam folder.';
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
        say("Sorry, that didn't go through. Please try again, or email us at ", true, { href: mailtoFor(d), text: CONTACT_EMAIL });
      }
    });
  }

  /* ------------------------------------------------------------------ links from other pages */

  // A link from another page to a section (the privacy page's and the 404 page's links, e.g. /#faq) lands where a
  // button glide would: just below the header, or for a pinned section on its landing state (the first step, the coin
  // in its place). The browser's own jump happens before the sections below the first screen are set up, so it would
  // land too high.
  function initHashLanding() {
    let id = '';
    try { id = decodeURIComponent(window.location.hash.slice(1)); } catch (err) { return; }
    const el = id ? document.getElementById(id) : null;
    if (!el) return;
    let moved = false; // the visitor scrolled first: leave the page where it is
    const mark = () => { moved = true; };
    ['wheel', 'touchstart', 'keydown'].forEach((t) => window.addEventListener(t, mark, { once: true, passive: true }));
    const land = () => {
      if (moved || flat || gliding) return;
      const scene = pins.find((s) => s.pinned && s.sec === el);
      const header = document.querySelector('.site-header');
      const offset = id !== 'book' && header ? header.offsetHeight : 0;
      const y = scene ? scene.top + scene.land * scene.total : el.getBoundingClientRect().top + window.scrollY - offset;
      window.scrollTo(0, Math.max(0, Math.min(maxScroll(), Math.round(y))));
    };
    // Once the page and its fonts have loaded, and again if the page's height still changes in the next 2 seconds.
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
  // The rest is below the first screen: it starts right after the first paint, so the page shows sooner.
  const rest = () => {
    tryRun(initHow);
    tryRun(initCoin);
    tryRun(initFaq);
    tryRun(initReel);
    tryRun(initAds);
    tryRun(initForm);
    tryRun(initHashLanding);
  };
  if (document.visibilityState === 'visible') requestAnimationFrame(() => setTimeout(rest, 0));
  else setTimeout(rest, 0);
})();
