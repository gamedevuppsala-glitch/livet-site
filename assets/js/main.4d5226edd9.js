// Livet website: progressive enhancement. Every page works without this file.
// The pages enforce Trusted Types, so every DOM write here uses textContent or attributes, never HTML strings.
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const root = document.documentElement;
const reduced = matchMedia('(prefers-reduced-motion: reduce)');

// Theme toggle
const isDark = () => root.getAttribute('data-theme') === 'dark';
function syncThemeLabel() {
  for (const b of $$('[data-theme-toggle]')) b.setAttribute('aria-label', isDark() ? 'Switch to light theme' : 'Switch to dark theme');
}
for (const b of $$('[data-theme-toggle]')) {
  b.addEventListener('click', () => {
    const next = isDark() ? 'light' : 'dark';
    root.setAttribute('data-theme', next);
    try { localStorage.setItem('livet-theme', next); } catch { /* private mode */ }
    syncThemeLabel();
  });
}
syncThemeLabel();

// Header border once the page scrolls
const top = $('[data-top]');
const onScroll = () => top && top.toggleAttribute('data-scrolled', scrollY > 8);
addEventListener('scroll', onScroll, { passive: true });
onScroll();

// Mobile menu
const menuBtn = $('[data-menu]');
const menu = $('#menu');
function setMenu(open) {
  if (!menuBtn || !menu) return;
  menuBtn.setAttribute('aria-expanded', String(open));
  menuBtn.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
  menu.hidden = !open;
  root.style.overflow = open ? 'hidden' : '';
  if (open) $('a', menu)?.focus();
}
menuBtn?.addEventListener('click', () => setMenu(menuBtn.getAttribute('aria-expanded') !== 'true'));
menu?.addEventListener('click', e => { if (e.target.closest('a')) setMenu(false); });
addEventListener('keydown', e => { if (e.key === 'Escape' && menuBtn?.getAttribute('aria-expanded') === 'true') { setMenu(false); menuBtn.focus(); } });
matchMedia('(min-width: 1001px)').addEventListener('change', e => { if (e.matches) setMenu(false); });

// Store buttons: the visitor's platform goes first
const ua = navigator.userAgent;
if (/android/i.test(ua)) {
  for (const s of $$('[data-stores]')) { const a = $('[data-store="android"]', s); if (a) s.prepend(a); }
}

// Snackbar (C22)
function snack(scope, text, undo) {
  const bar = $('[data-snack]', scope);
  if (!bar) return;
  $('[data-snack-text]', bar).textContent = text;
  bar.hidden = false;
  clearTimeout(bar._t);
  bar._undo = undo;
  bar._t = setTimeout(() => { bar.hidden = true; }, 4000);
}
for (const b of $$('[data-undo]')) {
  b.addEventListener('click', () => { const bar = b.closest('[data-snack]'); bar._undo?.(); bar.hidden = true; });
}

// Ritual rows (C13)
for (const list of $$('[data-rituals]')) {
  const phone = list.closest('.phone-ui');

  // Check + swipe
  for (const row of $$('[data-swipe]', list)) {
    const btn = $('.rr-check', row);
    const name = $('.ap-rt b', row).textContent;
    const set = (done, how = 'logged') => {
      row.toggleAttribute('data-done', done);
      btn.setAttribute('aria-pressed', String(done));
      if (done) snack(phone, `${name} ${how}`, () => set(false));
    };
    btn.addEventListener('click', () => set(btn.getAttribute('aria-pressed') !== 'true'));
    let x0 = null, y0 = 0, dx = 0, horiz = false;
    row.addEventListener('pointerdown', e => { if (e.target.closest('button')) return; x0 = e.clientX; y0 = e.clientY; dx = 0; horiz = false; });
    row.addEventListener('pointermove', e => {
      if (x0 === null) return;
      const mx = e.clientX - x0, my = e.clientY - y0;
      if (!horiz && Math.abs(mx) > 8 && Math.abs(mx) > 1.2 * Math.abs(my)) { horiz = true; row.setPointerCapture(e.pointerId); row.setAttribute('data-dragging', ''); }
      if (!horiz) return;
      dx = Math.abs(mx) > 140 ? Math.sign(mx) * (140 + (Math.abs(mx) - 140) * 0.3) : mx;
      row.style.transform = `translateX(${dx}px)`;
    });
    const end = () => {
      if (x0 === null) return;
      x0 = null; row.removeAttribute('data-dragging'); row.style.transform = '';
      if (!horiz) return;
      if (dx > 100) set(true);
      else if (dx < -100) { row.toggleAttribute('data-done', false); btn.setAttribute('aria-pressed', 'false'); snack(phone, `${name} skipped`, () => {}); }
    };
    row.addEventListener('pointerup', end);
    row.addEventListener('pointercancel', end);
  }

  // Count
  for (const row of $$('[data-count]', list)) {
    const target = +row.dataset.target;
    let n = +row.dataset.count;
    const label = $('[data-count-label]', row), bar = $('[data-count-bar]', row);
    const draw = () => {
      label.textContent = `${n} of ${target} glasses`;
      bar.style.width = `${(n / target) * 100}%`;
      row.toggleAttribute('data-done', n >= target);
    };
    for (const b of $$('[data-step]', row)) {
      b.addEventListener('click', () => {
        const before = n;
        n = Math.max(0, Math.min(target, n + +b.dataset.step));
        draw();
        if (n >= target && before < target) snack(phone, 'Water done for today', () => { n = before; draw(); });
      });
    }
    draw();
  }

  // Timer
  for (const row of $$('[data-timer]', list)) {
    const total = +row.dataset.total;
    let s = +row.dataset.timer, iv = null;
    const btn = $('.rr-timer', row), label = $('[data-timer-label]', row), ring = $('[data-timer-ring]', row);
    const mmss = v => `${String(Math.floor(v / 60)).padStart(2, '0')}:${String(v % 60).padStart(2, '0')}`;
    const draw = () => { label.textContent = mmss(s); ring.setAttribute('stroke-dasharray', `${((s / total) * 100).toFixed(1)} 100`); };
    const stop = () => { clearInterval(iv); iv = null; btn.setAttribute('aria-pressed', 'false'); btn.setAttribute('aria-label', 'Start the meditation timer'); };
    btn.addEventListener('click', () => {
      if (iv) return stop();
      btn.setAttribute('aria-pressed', 'true');
      btn.setAttribute('aria-label', 'Pause the meditation timer');
      // The demo runs ten times faster than real time.
      iv = setInterval(() => {
        s = Math.min(total, s + 10); draw();
        if (s >= total) { stop(); row.setAttribute('data-done', ''); snack(phone, 'Meditate done', () => { s = 372; row.removeAttribute('data-done'); draw(); }); }
      }, 1000);
    });
    draw();
  }
}

// Connected button groups: one pressed button per group
function single(group, onChange) {
  for (const b of $$('button', group)) {
    b.addEventListener('click', () => {
      for (const o of $$('button', group)) o.setAttribute('aria-pressed', String(o === b));
      onChange?.(b);
    });
  }
}
for (const g of $$('.rr-seg, [data-period]')) single(g);

// Privacy by aspect, with a plain-words summary
for (const pv of $$('[data-privacy]')) {
  const out = $('[data-privacy-plain]', pv);
  const names = { fr: [], an: [], me: [] };
  const say = () => {
    names.fr = []; names.an = []; names.me = [];
    for (const row of $$('.pv-row', pv)) {
      const n = $('.pv-name span:last-child', row).textContent.split(' & ')[0].split(',')[0];
      const on = $('button[aria-pressed="true"]', row);
      if (on) names[on.dataset.level].push(n);
    }
    const list = a => a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`;
    const parts = [];
    if (names.fr.length) parts.push(`Friends see ${list(names.fr)}.`);
    if (names.an.length) parts.push(`Your Anchors see ${list(names.an)}.`);
    if (names.me.length) parts.push(`${list(names.me)} ${names.me.length === 1 ? 'stays' : 'stay'} with you.`);
    out.textContent = parts.join(' ');
  };
  for (const g of $$('.bg3', pv)) single(g, say);
  say();
}

// Mood slider (C15): shape, colour, face and label follow the level
const MOODS = [['Depleted', 'misc', 'pebble'], ['Heavy', 'work', 'pebble'], ['Low', 'learn', 'cookie4'], ['Uneasy', 'mind', 'pentagon'], ['Okay', 'misc', 'circle'], ['Settled', 'rest', 'cookie9'], ['Steady', 'health', 'sunny'], ['Light', 'money', 'cookie12'], ['Bright', 'people', 'flower'], ['Radiant', 'play', 'burst']];
for (const m of $$('[data-mood]')) {
  const range = $('[data-mood-range]', m), face = $('[data-mood-face]', m);
  const draw = () => {
    const v = +range.value, [label, a, sh] = MOODS[v - 1];
    $('[data-mood-label]', m).textContent = label;
    $('[data-mood-n]', m).textContent = String(v);
    face.className = `mm-face tile tile-m a-${a} sh-${sh}`;
    for (const ic of $$('[data-mood-ic]', face)) ic.hidden = +ic.dataset.moodIc !== v;
    range.style.setProperty('--p', `${((v - 1) / 9) * 100}%`);
    range.setAttribute('aria-valuetext', `${v} of 10, ${label}`);
  };
  range.addEventListener('input', draw);
  draw();
}

// Warmth: double-tap the post, or press the sun
for (const post of $$('[data-warmth]')) {
  const btn = $('[data-warmth-btn]', post), n = $('[data-warmth-n]', post), burst = $('[data-burst]', post), art = $('[data-warmth-target]', post);
  const set = on => {
    btn.setAttribute('aria-pressed', String(on));
    n.textContent = String(12 + (on ? 1 : 0));
    if (on && !reduced.matches) { burst.removeAttribute('data-on'); void burst.getBoundingClientRect(); burst.setAttribute('data-on', ''); }
  };
  btn.addEventListener('click', () => set(btn.getAttribute('aria-pressed') !== 'true'));
  let last = 0;
  art.addEventListener('pointerup', () => { const t = performance.now(); if (t - last < 350) { set(true); last = 0; } else last = t; });
  burst.addEventListener('animationend', () => burst.removeAttribute('data-on'));
}

// Small toggles
for (const b of $$('[data-nudge]')) b.addEventListener('click', () => { const on = b.getAttribute('aria-pressed') !== 'true'; b.setAttribute('aria-pressed', String(on)); $('span', b).textContent = on ? 'Nudged' : 'Nudge'; });
for (const b of $$('[data-accept]')) b.addEventListener('click', () => { const on = b.getAttribute('aria-pressed') !== 'true'; b.setAttribute('aria-pressed', String(on)); $('span', b).textContent = on ? 'Accepted' : 'Accept'; });

// Score rings draw once when they come into view
const rings = $$('.score-fill');
if (rings.length && 'IntersectionObserver' in window && !reduced.matches) {
  for (const r of rings) r.setAttribute('stroke-dasharray', '0 100');
  const io = new IntersectionObserver(entries => {
    for (const e of entries) if (e.isIntersecting) { e.target.setAttribute('stroke-dasharray', `${e.target.dataset.score} 100`); io.unobserve(e.target); }
  }, { threshold: 0.4 });
  rings.forEach(r => io.observe(r));
}

// Copy buttons: data-copy holds the id of the field to copy
for (const b of $$('[data-copy]')) {
  b.addEventListener('click', async () => {
    const field = document.getElementById(b.dataset.copy);
    if (!(field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement)) return;
    const status = b.closest('section')?.querySelector('[data-copy-status]');
    try { await navigator.clipboard.writeText(field.value); if (status) status.textContent = 'Copied.'; }
    catch { field.select(); if (status) status.textContent = 'Selected. Press Ctrl+C or Cmd+C to copy.'; }
  });
}

// Challenge card maker: the preview and the embed code follow the form
const maker = $('[data-card-maker]');
if (maker instanceof HTMLFormElement) {
  const xml = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const field = n => maker.elements.namedItem(n);
  const img = $('[data-card-img]'), md = $('[data-card-md]'), code = $('[data-card-html]'), open = $('[data-card-open]');
  const tz = field('tz');
  if (tz instanceof HTMLInputElement && !tz.value) { try { tz.value = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch { /* old browser: UTC */ } }
  let timer = 0;
  const update = () => {
    const q = new URLSearchParams();
    for (const k of ['t', 'start', 'days', 'a', 'theme', 'tz']) {
      const el = field(k);
      const v = el && 'value' in el ? String(el.value).trim() : '';
      if (v && !(k === 'a' && v === 'health') && !(k === 'theme' && v === 'light')) q.set(k, v);
    }
    if (!q.get('t') || !q.get('start') || !maker.checkValidity()) return;
    const src = `${maker.dataset.origin}/card.svg?${q.toString().replace(/\+/g, '%20')}`;
    const alt = `${q.get('t')}, tracked with Livet`;
    if (img instanceof HTMLImageElement) { img.src = src; img.alt = alt; }
    if (open instanceof HTMLAnchorElement) open.href = src;
    if (md instanceof HTMLTextAreaElement) md.value = `[![${alt.replace(/[[\]]/g, '')}](${src})](${maker.dataset.href})`;
    if (code instanceof HTMLTextAreaElement) code.value = `<a href="${xml(maker.dataset.href)}"><img src="${xml(src)}" alt="${xml(alt)}" width="540" height="156"></a>`;
  };
  maker.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(update, 300); });
  update();
}

// Forms: validate, send JSON, show the result inline
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const params = new URLSearchParams(location.search);
for (const form of $$('[data-form]')) {
  const ts = $('[data-ts]', form);
  if (ts) ts.value = String(Date.now());
  const topic = form.elements.namedItem('topic');
  const want = params.get('topic');
  if (want && topic instanceof HTMLSelectElement && Array.from(topic.options).some(o => o.value === want)) topic.value = want;
  const status = $('[data-status]', form);
  const fieldErr = (name, msg) => {
    const el = form.elements.namedItem(name);
    if (!(el instanceof Element)) return;
    el.setAttribute('aria-invalid', msg ? 'true' : 'false');
    const err = document.getElementById(`${el.id}-err`);
    if (err) err.textContent = msg || '';
  };
  const check = () => {
    const errs = {};
    for (const el of Array.from(form.elements)) {
      if (!(el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement) || !el.name || el.type === 'hidden' || el.name === 'website') continue;
      const v = el.type === 'checkbox' ? el.checked : el.value.trim();
      if (el.required && !v) errs[el.name] = el.type === 'checkbox' ? 'Please tick the box so we can store your message.' : 'Please fill this in.';
      else if (el.type === 'email' && v && !EMAIL.test(v)) errs[el.name] = 'Please enter an email address like name@example.com.';
    }
    return errs;
  };
  form.addEventListener('submit', async e => {
    e.preventDefault();
    for (const el of $$('[aria-invalid]', form)) fieldErr(el.name, '');
    const errs = check();
    if (Object.keys(errs).length) {
      for (const [k, v] of Object.entries(errs)) fieldErr(k, v);
      form.elements.namedItem(Object.keys(errs)[0])?.focus();
      status.dataset.state = 'error'; status.textContent = 'Please check the highlighted fields.';
      return;
    }
    const data = Object.fromEntries(new FormData(form));
    data.consent = form.elements.namedItem('consent').checked;
    form.setAttribute('data-busy', ''); status.dataset.state = ''; status.textContent = 'Sending…';
    try {
      const res = await fetch(form.action, { method: 'POST', mode: 'cors', credentials: 'omit', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(data) });
      const body = await res.json().catch(() => ({}));
      if (res.ok) {
        form.reset(); if (ts) ts.value = String(Date.now()); if (want && topic instanceof HTMLSelectElement && Array.from(topic.options).some(o => o.value === want)) topic.value = want;
        status.dataset.state = 'ok'; status.textContent = 'Thank you. Your message is with us and we will reply by email.';
      } else if (res.status === 429) {
        status.dataset.state = 'error'; status.textContent = 'You have sent a few messages already. Please try again in a few minutes.';
      } else {
        if (body && body.errors) for (const [k, v] of Object.entries(body.errors)) fieldErr(k, String(v));
        status.dataset.state = 'error'; status.textContent = (body && body.error) || 'We could not send your message. Please try again.';
      }
    } catch {
      status.dataset.state = 'error'; status.textContent = 'We could not reach our server. Check your connection and try again.';
    } finally {
      form.removeAttribute('data-busy');
    }
  });
}
