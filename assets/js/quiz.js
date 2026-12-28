/* Iceberg Media, icebergmedia.co/quiz/
   Asks one question per screen, says whether we're a great fit, and lets great fits book a call.
   The answers go to the same Google Apps Script as the contact form, which keeps them in the sheet's "Quiz" tab. */
(() => {
  'use strict';

  /* ------------------------------------------------------------------ what to change here */

  const ENDPOINT = 'https://script.google.com/macros/s/AKfycbx7N1-xY9TWDVgGRzZ_6G2Z09bMYGWSb-3dHD-hfCo8MRjAAvRhhQ32cl1W55fKdbLXzQ/exec';
  const CALENDLY = 'https://calendly.com/dimitrius-icebergmedia/30min';

  // Who is a great fit (Dima, 22 December 2026): sells products online, already spends money on ads, and either spends
  // ENOUGH euros a month today or is open to growing the budget. Spending is compared by the low end (min) of the range.
  const ENOUGH = 2500;
  const spends = (a) => { const o = optionOf('now', a); return o ? o.min : 0; };
  const isFit = (a) => ['own', 'market'].includes(a.sells) && spends(a) > 0 && (spends(a) >= ENOUGH || a.next !== 'no');

  const QUESTIONS = [
    {
      id: 'sells', title: 'What do you sell?',
      options: [
        { id: 'own', text: 'Products, in our own online store' },
        { id: 'market', text: 'Products, mostly on marketplaces like Amazon' },
        { id: 'other', text: 'Services, or something else' },
        { id: 'none', text: 'Nothing yet' },
      ],
    },
    {
      id: 'problem', title: 'What’s wrong with your ads?', hint: 'Pick all that apply.', many: true,
      options: [
        { id: 'cost', text: 'They cost too much for the sales they bring' },
        { id: 'tired', text: 'They work at first, then stop' },
        { id: 'few', text: 'We don’t make enough new ones' },
        { id: 'clicks', text: 'People click but don’t buy' },
        { id: 'time', text: 'Nobody has time to run them' },
        { id: 'noads', text: 'We don’t run any yet' },
      ],
    },
    {
      id: 'who', title: 'Who runs your ads today?',
      options: [
        { id: 'me', text: 'I do' },
        { id: 'team', text: 'Someone on our team' },
        { id: 'freelancer', text: 'A freelancer' },
        { id: 'agency', text: 'An agency' },
        { id: 'nobody', text: 'Nobody' },
      ],
    },
    {
      id: 'now', title: 'What do you spend on ads a month?', hint: 'On Facebook and Instagram. A rough number is fine.',
      options: [
        { id: '0', min: 0, text: '€0' },
        { id: '1', min: 1, text: 'Under €500' },
        { id: '500', min: 500, text: '€500 to €999' },
        { id: '1000', min: 1000, text: '€1,000 to €2,499' },
        { id: '2500', min: 2500, text: '€2,500 to €4,999' },
        { id: '5000', min: 5000, text: '€5,000 to €9,999' },
        { id: '10000', min: 10000, text: '€10,000 or more' },
      ],
    },
    {
      id: 'next', title: 'Would you spend more if they worked?', hint: 'Ad budget a month, over the next 3 months.',
      // an amount is only shown to people who spend less than it now (over)
      options: [
        { id: 'no', text: 'No, not for now' },
        { id: '1000', over: 1000, text: 'Yes, around €1,000' },
        { id: '2500', over: 2500, text: 'Yes, around €2,500' },
        { id: '5000', over: 5000, text: 'Yes, around €5,000' },
        { id: '10000', over: 10000, text: 'Yes, around €10,000' },
        { id: '20000', over: 20000, text: 'Yes, €20,000 or more' },
      ],
    },
    {
      id: 'sales', title: 'How much do you sell a month?', hint: 'All your online sales together, roughly.',
      options: [
        { id: '0', text: 'Under €5,000' },
        { id: '5000', text: '€5,000 to €19,999' },
        { id: '20000', text: '€20,000 to €49,999' },
        { id: '50000', text: '€50,000 to €199,999' },
        { id: '200000', text: '€200,000 or more' },
      ],
    },
  ];

  const WORDS = {
    detailsTitle: 'Where can we reach you?',
    send: 'See if we’re a fit',
    fitTitle: 'We’re a great fit.',
    fitText: (first) => first + ', pick a time for a 30-minute call. You’ll speak directly with the founder.',
    fitButton: 'Book my call',
    noTitle: 'Not a fit right now.',
    noText: (first) => 'Thanks for your answers, ' + first + '. From what you’ve told us, we’re not the right agency for you at the moment. You can close this page.',
  };

  /* ------------------------------------------------------------------ helpers */

  const stage = document.getElementById('stage');
  const nav = document.getElementById('q-nav');
  const count = document.getElementById('q-count');
  const root = document.documentElement;
  const intro = stage.firstElementChild;
  const themeColor = document.querySelector('meta[name="theme-color"]');
  const opened = performance.now();
  const TOTAL = QUESTIONS.length + 1; // the last one asks for the name, the website and the email
  const EMAIL_RE = /^[^\s@<>()",;:]+@[^\s@<>()",;:]+\.[a-z]{2,}$/i; // the same rule as the script that saves the answers

  const optionOf = (id, a) => QUESTIONS.find((q) => q.id === id).options.find((o) => o.id === a[id]);

  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text) n.textContent = text;
    return n;
  };

  /* ------------------------------------------------------------------ screens
     Where the visitor is ({ step, answers, person, result }) is kept in the browser's own history, so the phone's back
     button goes one question back and a reload changes nothing. No cookies and no storage. */

  let state = { step: 0, answers: {} };
  let busy = false;

  const remember = (how) => {
    try { history[how](state, ''); } catch (err) { /* the quiz works without it */ }
  };
  const go = (next) => {
    state = { ...state, ...next };
    remember('pushState');
    show();
  };

  function show(first) {
    busy = false;
    const { step, result } = state;
    const asking = !result && step > 0;
    const surface = result ? result === 'fit' : step === 0;
    root.classList.toggle('under', !surface);
    root.style.setProperty('--down', surface ? 0 : result ? 112 : 72 + step * 5);
    themeColor.content = surface ? '#94B6D2' : '#061725';
    nav.hidden = !asking;
    count.textContent = asking ? step + ' of ' + TOTAL : '';

    const screen = result ? resultScreen() : step === 0 ? intro : step > QUESTIONS.length ? detailsScreen() : questionScreen(QUESTIONS[step - 1]);
    if (!(first && screen === intro)) screen.classList.add('come');
    stage.replaceChildren(screen);
    if (first) return;
    window.scrollTo(0, 0);
    const h = screen.querySelector('h1');
    h.tabIndex = -1;
    h.focus({ preventScroll: true });
  }

  const askScreen = (title, hint) => {
    const s = el('section', 'q-ask');
    const words = el('div');
    words.append(el('h1', '', title));
    if (hint) words.append(el('p', 'q-hint', hint));
    const side = el('div');
    s.append(words, side);
    return { s, side };
  };

  function questionScreen(q) {
    const { s, side } = askScreen(q.title, q.hint);
    const picked = new Set([].concat(state.answers[q.id] || []));
    const list = el('ul', 'q-list' + (q.many ? ' q-many' : ''));
    const next = el('button', 'btn btn-ice btn-block', 'Continue');
    next.type = 'button';
    const keep = (value) => ({ ...state.answers, [q.id]: value });

    q.options.filter((o) => !o.over || o.over > spends(state.answers)).forEach((o) => {
      const li = el('li');
      const b = el('button', 'q-opt', o.text);
      b.type = 'button';
      b.setAttribute('aria-pressed', String(picked.has(o.id)));
      b.addEventListener('click', () => {
        if (busy) return;
        if (q.many) {
          if (!picked.delete(o.id)) picked.add(o.id);
          b.setAttribute('aria-pressed', String(picked.has(o.id)));
          next.disabled = !picked.size;
          state = { ...state, answers: keep([...picked]) };
          remember('replaceState');
          return;
        }
        busy = true;
        list.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
        const answers = keep(o.id);
        if (q.id === 'now' && state.answers.now !== o.id) delete answers.next; // its amounts depend on this answer
        state = { ...state, answers };
        remember('replaceState'); // so that going back shows what was picked
        const at = state.step;
        setTimeout(() => { if (state.step === at && busy) go({ step: at + 1 }); }, 280);
      });
      li.append(b);
      list.append(li);
    });
    side.append(list);
    if (q.many) {
      next.disabled = !picked.size;
      next.addEventListener('click', () => go({ step: state.step + 1 }));
      side.append(next);
    }
    return s;
  }

  function detailsScreen() {
    const { s, side } = askScreen(WORDS.detailsTitle);
    const needsSite = state.answers.sells !== 'none';
    const form = el('form');
    form.noValidate = true;
    const field = (name, label, attrs) => {
      const l = el('label', 'field');
      const input = el('input');
      Object.assign(input, { type: 'text', name, placeholder: ' ', value: (state.person && state.person[name]) || '' }, attrs);
      input.addEventListener('input', () => {
        input.removeAttribute('aria-invalid');
        if (!form.querySelector('[aria-invalid]')) status.textContent = '';
      });
      l.append(input, el('span', '', label));
      form.append(l);
      return input;
    };
    const status = el('p', 'form-status error');
    status.setAttribute('role', 'status');
    const name = field('name', 'Your name', { autocomplete: 'name', maxLength: 100 });
    const site = field('site', needsSite ? 'Your website' : 'Your website, if you have one', { autocomplete: 'url', inputMode: 'url', maxLength: 300 });
    const email = field('email', 'Your email', { type: 'email', autocomplete: 'email', maxLength: 200 });
    site.autocapitalize = 'none';
    // a field people never see: only robots fill it in
    const trap = el('div', 'hp');
    trap.setAttribute('aria-hidden', 'true');
    const hp = Object.assign(el('input'), { type: 'text', name: 'website_hp', tabIndex: -1, autocomplete: 'off' });
    trap.append(hp);
    const send = el('button', 'btn btn-ice btn-block', WORDS.send);
    const consent = el('p', 'consent', 'By sending this, you agree to our ');
    const policy = Object.assign(el('a', '', 'privacy policy'), { href: '../privacy.html', target: '_blank', rel: 'noopener' });
    consent.append(policy, '.');
    form.append(trap, send, status, consent);

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      if (busy) return;
      const person = { name: name.value.trim(), site: site.value.trim(), email: email.value.trim() };
      const wrong = [
        [name, !person.name, 'Please add your name.'],
        [site, person.site ? !/^\S+\.\S{2,}$/.test(person.site) : needsSite, 'Please add your website, like yourstore.com.'],
        [email, !EMAIL_RE.test(person.email), 'Please add a valid email.'],
      ].filter((w) => w[1]);
      [name, site, email].forEach((f) => f.removeAttribute('aria-invalid'));
      wrong.forEach((w) => w[0].setAttribute('aria-invalid', 'true'));
      status.textContent = wrong.length ? wrong[0][2] : '';
      if (wrong.length) {
        wrong[0][0].focus();
        return;
      }
      busy = true;
      const result = isFit(state.answers) ? 'fit' : 'no';
      save(person, result, hp.value);
      state = { ...state, person };
      remember('replaceState');
      go({ result });
    });
    side.append(form);
    return s;
  }

  function resultScreen() {
    const { person, result } = state;
    const first = person.name.split(/\s+/)[0];
    const fit = result === 'fit';
    const s = el('section', fit ? 'q-fit' : 'q-no');
    const words = el('div');
    words.append(el('h1', 'huge', fit ? WORDS.fitTitle : WORDS.noTitle), el('p', 'q-lead', fit ? WORDS.fitText(first) : WORDS.noText(first)));
    s.append(words);
    if (fit) {
      const a = el('a', 'btn btn-ice', WORDS.fitButton);
      // Calendly fills in the name and the email, so nobody types them twice
      a.href = CALENDLY + '?name=' + encodeURIComponent(person.name) + '&email=' + encodeURIComponent(person.email);
      s.append(a);
    }
    return s;
  }

  /* ------------------------------------------------------------------ saving the answers
     The result shows at once, and the answers are sent meanwhile; keepalive lets them arrive even if the visitor goes
     straight on to Calendly. */

  async function save(person, result, hp) {
    const a = state.answers;
    const q = new URLSearchParams(window.location.search);
    const texts = (id) => [].concat(a[id] || []).map((v) => QUESTIONS.find((x) => x.id === id).options.find((o) => o.id === v).text).join('; ');
    // The name is sent as "person", not "name": a script that doesn't know the quiz yet then refuses it, instead of
    // treating it as a contact form and sending the Thanks email.
    const body = new URLSearchParams({
      form: 'quiz', result, person: person.name, email: person.email, site: person.site, website_hp: hp,
      elapsed: String(Math.round(performance.now() - opened)),
      source: ['from', 'utm_source', 'utm_medium', 'utm_campaign', 'utm_content'].filter((k) => q.get(k)).map((k) => k.replace('utm_', '') + '=' + q.get(k).slice(0, 100)).join(' · '),
      referrer: document.referrer.slice(0, 300),
    });
    QUESTIONS.forEach((x) => body.set('q_' + x.id, texts(x.id)));
    if (!ENDPOINT) return;
    try {
      const res = await fetch(ENDPOINT, { method: 'POST', body, keepalive: true });
      const out = await res.json();
      if (!out.ok) console.error('The answers were not saved:', out.error);
    } catch (err) {
      // The browser may block only the reply, not the request. Once more without reading it: the script ignores repeats.
      fetch(ENDPOINT, { method: 'POST', body, mode: 'no-cors', keepalive: true }).catch(() => {});
    }
  }

  /* ------------------------------------------------------------------ start */

  document.getElementById('q-start').addEventListener('click', () => go({ step: 1 }));
  document.getElementById('q-back').addEventListener('click', () => history.back());
  window.addEventListener('popstate', (e) => {
    // going back keeps what was already answered and typed
    const s = e.state || { step: 0 };
    state = { ...s, answers: { ...state.answers, ...s.answers }, person: state.person || s.person };
    if (!s.result) delete state.result;
    show();
  });
  if (history.state && history.state.answers) state = history.state;
  else remember('replaceState');
  show(true);
})();
