(() => {
'use strict';
/* Touch the answer: drag or type the big number and the page finds the setting that gives it. One control moves at a time; the others stay as they are. */
const { amount, exactly, inWords, tidy } = window.TraceSims.fn, el = (tag, cls, t) => { const e = document.createElement(tag); if (cls) e.className = cls; if (t != null) e.textContent = t; return e; }, clamp = (x, a, b) => Math.min(b, Math.max(a, x));
/* The control that most naturally answers for the number, in every simulation whose answer is exact. */
const FIRST = { pvalue: 't', belief: 'k', groups: 'd', manytests: 'a', distributions: 'hi', birthday: 'n', epidemic: 'r', predators: 'a', dose: 'D', enzyme: 'S', spring: 'c', throw: 'v', orbit: 'v', equation: 'a', fourier: 'n', matrix: 'a', taylor: 'n', saving: 'm', prices: 'mu', queue: 'l', formula: 'first' };
const SIG = { equation: 4, taylor: 2, formula: 3 }, PLACES = { pvalue: 4, distributions: 2 };
const num3 = x => x.toFixed(3).replace('-', '−'), whole = window.TraceSims.fn.whole, same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const plain = x => { const t = String(+x.toPrecision(14)); return t.includes('e') ? x.toFixed(16).replace(/\.?0+$/, '') : t; };

/* ---------- what the number belongs to ---------- */
/* One small description for every page: the controls that can be moved (ways), where one stands (at), the answer for any setting of it (value) and how to move it. */
const SIMS = new WeakMap(), as = s => !s.d ? s : SIMS.get(s) || SIMS.set(s, simModel(s)).get(s);
function simModel(s) {
  const put = (w, x) => w.text ? plain(x) : x;
  return { id: s.d.id, first: FIRST[s.d.id], title: s.d.title, coarse: s.d.id === 'groups' ? 30 : 120, /* in a formula of one's own the range of a control is only a choice: name it, not the formula, as what ends */ ends: w => s.d.id === 'formula' && !w.text && [w.lo, w.hi].includes(s.p[w.k]) ? `${w.name} ends at ${s.d.params.find(q => q[0] === w.k)[6](s.p[w.k])}` : '', answer: () => s.answer(), dead: () => !!s.data || !!s.err,
    ways: () => [...s.d.params.filter(q => q[0] !== 'z' && (!q[7] || q[7](s))).map(([k, name, lo, hi, step, , show]) => ({ k, name, lo, hi, step, count: show === whole })), ...(s.d.pair ? s.d.fields.map(([k, name]) => { const [l, r, n] = s.d.span(s); return { k, name, lo: l, hi: r, step: n ? 1 : .01, count: n, text: true }; }) : [])],
    at: w => w.text ? (w.k === 'lo' ? s.a : s.b) : s.p[w.k], value: (w, x) => exactly(s, w.k, put(w, x)), words: (w, x) => inWords(s, w.k, put(w, x)), context: k => JSON.stringify(Object.entries(s.p).filter(q => q[0] !== k)) + s.seed + (s.x ?? '') + (s.o ?? ''),
    move(w, x, held) { s.got = { ...s.got, [w.k]: x }; s.set(w.k, put(w, x)); if (held && w.k in s.v) s.v[w.k] = s.p[w.k]; } };
}
const ways = s => as(s).ways(), way = (s, k) => { const m = as(s), w = m.ways(); return w.find(q => q.k === k) || w.find(q => q.k === m.first) || w[0]; }, at = (s, w) => as(s).at(w), value = (s, w, x) => as(s).value(w, x);
/* The same sum is never done twice for one table, and a slow one stops at the end of its frame and goes on in the next. */
const LATE = {}, sum = (m, w, T, end = Infinity) => { let fresh = 0; return x => { if (T.memo.has(x)) return T.memo.get(x); if (fresh && performance.now() > end) throw LATE; fresh++; const y = m.value(w, x); T.memo.set(x, y); return y; }; };
/* The answer over the whole range of one control, worked out a little in each frame. */
function reach(s, was, w, budget = 10) {
  const m = as(s), sign = w.k + m.context(w.k); if (was?.sign !== sign) { let xs = m.points?.(w); if (!xs) { const n = Math.round((w.hi - w.lo) / (w.count ? 1 : w.step)), c = w.every ? n : Math.min(n, m.coarse || 120); xs = Array.from({ length: c + 1 }, (_, i) => { const u = (i / c) ** (w.curve || 1); return +(w.lo + (w.count ? Math.round(n * u) : (w.hi - w.lo) * u)).toPrecision(12); }); } xs = [...new Set(xs)].sort((a, b) => a - b); was = { sign, xs, ys: [], memo: new Map() }; }
  const end = performance.now() + budget; while (!was.done) { const x = was.xs[was.ys.length], y = m.value(w, x); was.memo.set(x, y); was.ys.push(y); if (was.ys.length === was.xs.length) { was.done = true; edges(m, w, was); } if (performance.now() > end) break; } return was;
}
/* Where the answer stops existing, step right up to the edge, so a long wait or a tiny chance is still within reach. */
function edges(s, w, T) {
  const f = T.ys.filter(Number.isFinite), o = []; T.lo = Math.min(...f); T.hi = Math.max(...f); T.mid = f.sort((a, b) => a - b)[f.length >> 1];
  T.xs.forEach((x, i) => { o.push([x, T.ys[i]]); if (i + 1 < T.xs.length && Number.isFinite(T.ys[i]) !== Number.isFinite(T.ys[i + 1]) && !w.count && !s.slow) { let [a, b] = Number.isFinite(T.ys[i]) ? [x, T.xs[i + 1]] : [T.xs[i + 1], x], y = NaN; for (let k = 0; k < 45; k++) { const m = (a + b) / 2, v = s.value(w, m); if (Number.isFinite(v)) { a = m; y = v; o.push([a, y]); } else b = m; } } }); T.pts = o.sort((a, b) => a[0] - b[0]);
}
/* The setting nearest the present one that gives the goal; failing that, the one that comes closest. */
function seek(s, w, T, goal, unit, now, end, smooth) {
  const ev = sum(as(s), w, T, end), P = T.pts, best = [], tol = .02 * unit, seen = (x, y) => { if (Number.isFinite(y)) best.push([x, Math.abs(y - goal), y]); return y; }, f = x => seen(x, ev(x)), spans = []; for (const [x, y] of P) seen(x, y);
  /* a number that jitters from one setting to the next is followed to the nearest place where it passes the goal, so a drag never leaps */
  if (smooth) { let c = null; for (let i = 0; i + 1 < P.length; i++) { const [a, ya] = P[i], [b, yb] = P[i + 1]; if ((ya - goal) * (yb - goal) <= 0) { const q = Math.abs(ya - goal) <= Math.abs(yb - goal) ? a : b; if (c == null || Math.abs(q - now) < Math.abs(c - now)) c = q; } } if (c != null) return { x: c, met: true }; }
  const cross = (a, ya, b, yb) => { for (let i = 0; i < 80 && Math.abs(b - a) > (w.count ? 1 : 1e-13 * (Math.abs(a) + Math.abs(b)) + 1e-300); i++) { let m = i % 3 < 2 && ya !== yb ? a + (goal - ya) * (b - a) / (yb - ya) : (a + b) / 2; if (w.count) { m = Math.round(m); if (m <= Math.min(a, b) || m >= Math.max(a, b)) m = Math.floor((a + b) / 2); } const y = f(m); if (!Number.isFinite(y) || Math.abs(y - goal) <= tol) return; (y > goal) === (ya > goal) ? (a = m, ya = y) : (b = m, yb = y); } };
  /* a turning point between two samples may reach the goal although neither sample does */
  const turn = (a, b) => { const g = .381966; let l = a + g * (b - a), r = b - g * (b - a), yl = f(l), yr = f(r); for (let i = 0; i < 34; i++) { if (Math.abs(yl - goal) < Math.abs(yr - goal)) { b = r; r = l; yr = yl; yl = f(l = a + g * (b - a)); } else { a = l; l = r; yl = yr; yr = f(r = b - g * (b - a)); } } return [(a + b) / 2, f((a + b) / 2)]; };
  for (let i = 0; i + 1 < P.length; i++) { const [a, ya] = P[i], [b, yb] = P[i + 1]; if (!Number.isFinite(ya) || !Number.isFinite(yb)) continue; const far = now >= a && now <= b ? 0 : Math.min(Math.abs(a - now), Math.abs(b - now)); if ((ya - goal) * (yb - goal) <= 0) spans.push([far, () => cross(a, ya, b, yb)]);
    else if (i && !w.count) { const [c, yc] = P[i - 1]; if (Number.isFinite(yc) && (yc - goal) * (ya - goal) > 0 && Math.abs(ya - goal) <= Math.min(Math.abs(yc - goal), Math.abs(yb - goal)) && Math.abs(ya - goal) < 2 * Math.max(Math.abs(yc - ya), Math.abs(yb - ya))) spans.push([far, () => { const [m, y] = turn(c, b); if ((y - goal) * (ya - goal) < 0) { cross(c, yc, m, y); cross(m, y, b, yb); } }]); } }
  const near = () => best.filter(q => q[1] <= .45 * unit).sort((a, b) => Math.abs(a[0] - now) - Math.abs(b[0] - now))[0]; let hit = null; for (const [far, go] of spans.sort((a, b) => a[0] - b[0])) { hit = near(); if (hit && Math.abs(hit[0] - now) <= far) break; go(); } hit = near();
  if (!hit && !w.count) { const i = P.reduce((b, q, j) => Math.abs(q[1] - goal) < Math.abs((P[b]?.[1] ?? Infinity) - goal) ? j : b, -1); if (i > 0 && i + 1 < P.length && Number.isFinite(P[i - 1][1]) && Number.isFinite(P[i + 1][1])) turn(P[i - 1][0], P[i + 1][0]); hit = near(); }
  if (!hit) { /* of two answers as close as each other, always the higher */ let m = best[0]; const e = 1e-12 * Math.abs(goal); for (const q of best) if (q[1] < m[1] - e || Math.abs(q[1] - m[1]) <= e && (q[2] > m[2] + e || Math.abs(q[2] - m[2]) <= e && Math.abs(q[0] - now) < Math.abs(m[0] - now))) m = q; return { x: m[0], met: false }; }
  if (w.count) { let x = hit[0]; while (x !== now) { const n = x + Math.sign(now - x); if (!(Math.abs(ev(n) - goal) <= .45 * unit)) break; x = n; } return { x, met: true }; }
  /* the fewest digits that still give the answer asked for */
  const x = hit[0]; for (let d = 0; d < 15; d++) { const u = 10 ** ((x ? Math.floor(Math.log10(Math.abs(x))) : 0) - d); for (const r of [Math.round, Math.floor, Math.ceil]) { const c = +(r(x / u) * u).toPrecision(14); if (c >= w.lo && c <= w.hi && Math.abs(ev(c) - goal) <= .45 * unit) return { x: c, met: true }; } } return { x, met: true };
}
/* The setting read off the table alone, between its points: enough while a finger moves, and a start for the slow sum. */
function about(w, T, goal, now) {
  let best = null; const c = w.curve || 1, P = T.pts, far = q => Math.abs(q - now); for (let i = 0; i + 1 < P.length; i++) { const [a, ya] = P[i], [b, yb] = P[i + 1]; if (!((ya - goal) * (yb - goal) <= 0)) continue; const u = ya === yb ? .5 : Math.log(goal / ya) / Math.log(yb / ya), f = x => ((x - w.lo) / (w.hi - w.lo)) ** (1 / c), x = w.lo + (w.hi - w.lo) * (f(a) + clamp(u, 0, 1) * (f(b) - f(a))) ** c, q = w.count ? Math.round(x) : +x.toPrecision(3); if (q >= w.lo && q <= w.hi && (best == null || far(q) < far(best))) best = q; }
  if (best != null) return { x: best, y: goal, met: true }; const e = P.filter(q => Number.isFinite(q[1])).reduce((x, q) => Math.abs(q[1] - goal) < Math.abs(x[1] - goal) ? q : x); return { x: e[0], y: e[1], met: false };
}
/* A slow sum has a quick one close to it. The quick one says where to look, asked again for a little more or less until the true answer is there; then a few settings on either side. */
function hone(m, w, T, goal, unit, r, end) {
  const ev = sum(m, w, { memo: T.full ||= new Map() }, end), tried = new Set(); let ask = goal, x = r.x, best = null; const look = q => { tried.add(q); const y = ev(q); if (Number.isFinite(y) && (!best || Math.abs(y - goal) < Math.abs(best.y - goal))) best = { x: q, y }; return y; }, hit = () => best && Math.abs(best.y - goal) <= .45 * unit;
  for (let i = 0; i < 8 && !tried.has(x); i++) { const y = look(x); if (hit() || !Number.isFinite(y)) break; ask *= goal / y; x = about(w, T, ask, x).x; }
  if (best && !hit()) { const d = w.count ? 1 : Math.max(Math.abs(best.x) * 4e-3, 1e-9), c = best.x; for (let i = 1; i <= 8 && !hit(); i++) for (const s of [-1, 1]) { const q = +(c + s * i * d).toPrecision(4); if (q >= w.lo && q <= w.hi && !tried.has(q)) look(q); if (hit()) break; } }
  return best ? { ...best, met: hit() } : r;
}
/* The last digit the page shows for this answer. */
const digit = (s, a, y) => { const M = as(s), m = amount(a), sig = SIG[M.id]; return M.unit ? M.unit() : sig ? 10 ** (Math.max(-300, Math.floor(Math.log10(Math.abs(y) || 1))) - sig + 1) : a[1].endsWith('in line') ? (Math.abs(y) < 1 ? 1 / 60 : .1) : 10 ** -(m ? m.d : PLACES[M.id] ?? 1); };
const finer = (u, goal) => goal ? Math.min(u, Math.abs(goal) / 100) : u;
/* "40", "10%", "$1,200", "0,05", "−3", "1e-4" */
const typed = t => { t = t.trim().replace(/−/g, '-').replace(/[$%°<>\s]/g, ''); if (/^-?(0?,\d+|\d+,(\d{1,2}|\d{4,}))$/.test(t)) t = t.replace(',', '.'); t = t.replace(/,(?=\d{3})/g, ''); return /^-?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(t) ? +t : NaN; };

/* ---------- the number itself ---------- */
let hinted = null; const hint = () => { if (!hinted) { hinted = document.body.appendChild(el('span', 'visually-hidden', 'Type a number or use the arrow keys')); hinted.id = 'tb-touch-hint'; } return hinted; };
/* One quiet nudge, the first time a number that can be moved is on the page; never again once it has been seen or used. */
const NUDGED = 'traceboard-v4:number-nudge', still = matchMedia('(prefers-reduced-motion: reduce)'); let told = false, since = 0, seenOn = null; try { told = !!localStorage.getItem(NUDGED); } catch {}
const used = () => { if (told) return; told = true; try { localStorage.setItem(NUDGED, '1'); } catch {} };
function wave(hold, free) { if (told || still.matches) return; const now = performance.now(), r = hold.getBoundingClientRect(); if (!free || down || document.hidden || window.TraceChoreo?.active?.().length || !r.width || r.top < 0 || r.bottom > innerHeight || seenOn !== hold) { seenOn = free && r.width ? hold : null; since = now; return; } if (now - since < 1400) return; used(); hold.classList.add('nudge'); hold.addEventListener('animationend', () => hold.classList.remove('nudge'), { once: true }); }
function touch({ sim, model = as(sim), big, note, over, rail, fields = [], live = () => {}, wrote = () => {} }) {
  const m = model, hold = el('span', 'labTouch'), next = big.nextElementSibling; big.replaceWith(hold); hold.append(big); if (next?.matches('.tc-reel')) hold.append(next);
  const name = big.matches('.labBig') ? null : hold.appendChild(el('small', 'visually-hidden')); let quiet = 0, k = m.first, g = null, grab = null, warm = false, field = null, can = false, known = false, rolled = -1e9, shown = null, ended = null, before = null, recent = [], tail = null; const tables = new Map(), ready = () => can && !m.dead(), W = () => way(m, k), sign = () => m.context(null), text = (y, x) => { if (m.text) return m.text(y); /* as it reads once the number has come to rest */ const a = m.words(W(), x); return a[0] + (a[1] === 'seconds in line' ? ' seconds' : ''); };
  const mark = () => { const w = g && W(), n = w?.name; for (const t of rail().querySelectorAll('.tc-tab')) { const on = !!n && !w.text && t.querySelector('.tc-name')?.textContent === n; if (t.classList.contains('tc-goal') !== on) t.classList.toggle('tc-goal', on); } for (const [q, i] of fields) i.parentElement.classList.toggle('tc-goal', !!g && w.text === true && q === w.k); };
  const say2 = t => { if (note.textContent === t) return; /* where it takes the place of another line, it takes its height too, so nothing below moves */ if (over && t && note.hidden) { note.style.minHeight = over.offsetHeight + 'px'; over.style.display = 'none'; } note.textContent = t; note.hidden = !t; if (over && !t) over.style.display = ''; wrote(); }, stop = () => { if (!g) return; g = grab = tail = null; say2(''); mark(); };
  /* The control changed last gives the answer, as long as it has a say in it; then the one before; then the most natural one. */
  const idle = w => { const y = [0, .31, .57, 1].map(u => value(m.slow?.() ? m.quick : m, w, w.count ? Math.round(w.lo + u * (w.hi - w.lo)) : w.lo + u * (w.hi - w.lo))).filter(Number.isFinite); return y.length > 1 && Math.max(...y) - Math.min(...y) <= 1e-9 * Math.max(...y.map(Math.abs)); };
  const order = () => { const w = m.ways(); return [...new Set([...recent, m.first, ...w.map(q => q.k)])].filter(q => w.some(e => e.k === q)); };
  const start = () => { used(); hold.classList.remove('nudge'); if (!g) { k = order().find(q => !idle(way(m, q))) ?? m.first; const w = W(); g = { from: at(m, w), mine: sign() }; mark(); } return g; };
  const watch = () => { const now = Object.fromEntries(m.ways().map(w => [w.k, at(m, w)])); if (before && !same(before, now) && !(g && sign() === g.mine)) { quiet = performance.now(); const c = Object.keys(now).filter(q => q in before && before[q] !== now[q]); recent = c.length > 2 ? [] : [...c, ...recent.filter(q => !c.includes(q))].slice(0, 4); } before = now; };
  /* Move the control and leave everything else alone. While a finger is on the number the chart keeps up with it. */
  const move = (w, x) => { if (ROUNDED.size > 4000) ROUNDED.clear(); if (!w.count) ROUNDED.add(x); m.move(w, x, !!grab); g.mine = sign(); }, table = (M, w, budget) => { const T = reach(M, tables.get(M), w, budget); tables.set(M, T); return T; };
  const limit = (T, y, goal, x) => say2(edge(goal > T.hi ? 'Highest' : goal < T.lo ? 'Lowest' : 'Nearest', y, x)), edge = (which, y, x) => { const by = which !== 'Nearest' && m.ends?.(W()); return `${by || which + ' possible'}: ${text(y, x)}`; };
  const other = () => { if (!g.typed || g.chosen) return null; g.tried ||= [k]; return order().slice(0, recent.length + 1).find(q => !g.tried.includes(q) && !idle(way(m, q))); };
  const solve = () => {
    const slow = m.slow?.(), M = slow ? m.quick : m, w = W(), T = table(M, w, 10); if (!T.done) return; const raw = g.goal, unit = digit(m, m.answer(), raw), end = grab ? Infinity : performance.now() + 14; let r; if (!Number.isFinite(T.lo)) { g.due = false; return; }
    try { r = slow ? about(w, T, raw, at(m, w)) : seek(M, w, T, raw, finer(unit, raw), at(m, w), end, !!grab && w.every); if (slow && !grab && !(!r.met && Math.abs(r.y - raw) > .1 * raw && other())) r = hone(m, w, T, raw, finer(unit, raw), r, end); } catch (e) { if (e === LATE) return; throw e; }
    const y = r.y ?? T.memo.get(r.x) ?? value(M, w, r.x), off = !r.met && Math.abs(y - raw) > .5 * unit;
    /* a typed answer this control cannot reach: another one may */
    if (off && g.typed && !g.chosen) { const more = other(); if (more) { g.tried.push(more); k = more; g.from = at(m, W()); mark(); live(); return; } if (k !== g.tried[0]) { k = g.tried[0]; g.from = at(m, W()); g.chosen = true; mark(); live(); return; } }
    if (Number.isFinite(r.x) && r.x !== at(m, w)) { if (!grab) rolled = performance.now(); move(w, r.x); } g.due = false; if (off && g.typed || grab?.over) limit(T, y, grab?.over ? g.wish : raw, at(m, w)); else say2(''); if (grab && M !== m) m.show(text(raw, at(m, w)));
  };
  const aim = goal => { start(); tail = null; g.goal = goal; g.typed = true; g.due = true; g.tried = null; live(); };
  /* One step up or down: the next digit shown, or the next whole setting that moves the answer that way. */
  const step = n => {
    start(); tail = null; const w = W(), x0 = at(m, w), y = value(m, w, x0); if (!Number.isFinite(y)) return; const u = m.stride?.() ?? digit(m, m.answer(), y);
    if (w.count && !m.slow?.()) { let x = x0, was = y; const most = 60; for (let i = 0; i < Math.abs(n); i++) { let c = null; for (let d = 1; d <= most && c == null; d++) for (const q of [x - d, x + d]) if (q >= w.lo && q <= w.hi) { const v = value(m, w, q); if (n > 0 ? v > was + .5 * finer(u, was) : v < was - .5 * finer(u, was)) { c = q; was = v; break; } } if (c == null) break; x = c; } g.typed = g.due = false; if (x !== x0) { move(w, x); say2(''); } else say2(edge(n > 0 ? 'Highest' : 'Lowest', y, x0)); return; }
    const base = g.due ? g.goal : Math.round(y / u) * u; g.goal = +(base + n * u).toPrecision(12); g.typed = true; g.chosen = true; g.due = true;
  };
  const edit = first => {
    if (field || !ready()) return; const fresh = !g; start(); const a = m.answer(), was = first ?? (amount(a)?.e ? String(+value(m, W(), at(m, W())).toPrecision(3)) : a[0]), i = field = el('input', 'labType'), T = tables.get(m); i.type = 'text'; i.inputMode = T?.done && T.lo < 0 ? 'text' : 'decimal'; i.autocomplete = 'off'; i.spellcheck = false; i.value = was; i.setAttribute('aria-label', a[1] || m.title); const size = () => { i.style.width = Math.max(2, i.value.length + .6) + 'ch'; }; size(); hold.append(i); hold.classList.add('typing'); i.focus({ preventScroll: true }); if (first == null) i.select();
    let gone = false; const end = (keep, back) => { if (gone) return true; const v = typed(i.value), late = a[1] === 'seconds in line'; const changed = first != null || i.value !== was; if (keep && changed) { if (!Number.isFinite(v)) { i.setAttribute('aria-invalid', 'true'); return false; } aim(late ? v / 60 : v); } if (!(keep && changed) && fresh) stop(); gone = true; field = null; hold.classList.remove('typing'); i.remove(); if (back) hold.focus({ preventScroll: true }); return true; };
    i.addEventListener('input', () => { size(); i.removeAttribute('aria-invalid'); }); i.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); end(true, true); } else if (e.key === 'Escape') { e.preventDefault(); end(false, true); } }); i.addEventListener('blur', () => { if (!end(true)) end(false); });
  };
  /* The lowest and highest answers within reach, for a screen reader, once they are worked out. */
  const ends = a => { const T = tables.get(m.slow?.() ? m.quick : m); if (!ready() || !T?.done || !Number.isFinite(T.lo)) return; const late = a[1] === 'seconds in line' ? 60 : 1, now = amount(a)?.v; [['aria-valuemin', Math.min(T.lo, now ?? T.lo)], ['aria-valuemax', Math.max(T.hi, now ?? T.hi)]].forEach(([n, v]) => { const t = String(+(v * late).toPrecision(6)); if (hold.getAttribute(n) !== t) hold.setAttribute(n, t); }); };
  const heat = () => { warm = true; live(); }; hold.addEventListener('pointerenter', heat); hold.addEventListener('focus', heat);
  /* Held from the press on: near its edge the pointer leaves the number before a drag has begun. */
  hold.addEventListener('pointerdown', e => { if (field || known && !ready() || e.button || !e.isPrimary) return; tail = null; grab = { id: e.pointerId, x: e.clientX, y: e.clientY, now: e.clientX }; hold.setPointerCapture(e.pointerId); heat(); });
  hold.addEventListener('pointermove', e => { if (!grab || e.pointerId !== grab.id || !ready()) return; const dx = e.clientX - grab.x; if (!grab.on) { if (Math.abs(dx) < 6 || Math.abs(dx) < Math.abs(e.clientY - grab.y)) return; start(); m.pause?.(); g.typed = g.due = false; g.chosen = true; grab.on = true; grab.x = e.clientX; hold.classList.add('held'); } grab.now = e.clientX; grab.due = true; live(); });
  /* Let go before the answers were worked out: the drag is finished as soon as they are. */
  const settle = () => { const slow = grab.on && m.slow?.() && g; grab = null; if (slow && g.goal != null) { g.typed = g.due = true; live(); } }, finish = () => { grab = tail; pull(); if (grab.due) grab = null; else { tail = null; settle(); } };
  let moved = false; const off = e => { if (!grab || e.pointerId !== grab.id) return; moved = !!grab.on; if (grab.on && grab.due) pull(); if (grab.on && grab.due && g) { tail = grab; grab = null; live(); } else settle(); setTimeout(() => { if (!grab) hold.classList.remove('held'); }, 90); }; hold.addEventListener('pointerup', off); hold.addEventListener('pointercancel', off);
  hold.addEventListener('click', e => { if (moved) { moved = false; return; } if (e.target !== field) { m.pause?.(); edit(); } });
  hold.addEventListener('keydown', e => { if (e.target !== hold || !ready() || e.ctrlKey || e.metaKey || e.altKey) return; const n = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1, PageUp: 10, PageDown: -10 }[e.key]; if (n) { m.pause?.(); step(e.shiftKey && Math.abs(n) === 1 ? 10 * n : n); live(); } else if (e.key === 'Enter' || e.key === ' ' || e.key === 'F2') { m.pause?.(); edit(); } else if (/^[\d.\-−]$/.test(e.key)) { m.pause?.(); edit(e.key); } else if (e.key === 'Escape' && g) stop(); else return; e.preventDefault(); e.stopPropagation(); });
  /* From the pixels moved to the answer wanted: the whole reach of the control is one hand's width, in even ratios when the range is wide. A control with few settings goes through its answers in order. */
  const pull = () => {
    const M = m.slow?.() ? m.quick : m, w = W(), T = table(M, w, 10); if (!T.done || !Number.isFinite(T.lo)) return; grab.due = false; const u = (grab.now - grab.x) / 340, y0 = grab.y0 ??= T.memo.get(at(m, w)) ?? value(M, w, at(m, w));
    if (w.count && !w.every && T.xs.length === w.hi - w.lo + 1 && T.xs.length <= 130) { const now = at(m, w), L = grab.list ||= T.pts.filter(q => Number.isFinite(q[1])).sort((a, b) => a[1] - b[1] || Math.abs(a[0] - now) - Math.abs(b[0] - now)).filter((q, i, l) => !i || q[1] - l[i - 1][1] > 1e-9 * Math.abs(q[1])), i0 = grab.i0 ??= L.reduce((b, q, i) => Math.abs(q[1] - y0) < Math.abs(L[b][1] - y0) ? i : b, 0), i = i0 + Math.round(u * Math.max(12, L.length)), q = L[clamp(i, 0, L.length - 1)]; grab.over = i < 0 || i >= L.length; g.goal = q[1]; if (q[0] !== now && !(i === i0)) move(w, q[0]); else if (i === i0 && grab.x0 != null) move(w, grab.x0); grab.x0 ??= now; if (grab.over) say2(edge(i < 0 ? 'Lowest' : 'Highest', q[1], q[0])); else say2(''); return; }
    const many = T.lo >= 0 && y0 > 0 && T.mid < T.hi / 8, lo = many ? Math.max(T.lo, T.hi * 1e-4) : T.lo; let y = many ? y0 * (T.hi / lo) ** u : y0 + u * (T.hi - T.lo); grab.over = y < T.lo || y > T.hi; g.wish = y; y = clamp(y, T.lo, T.hi); const p = digit(m, m.answer(), y), c = Math.max(p, 10 ** (Math.floor(Math.log10(Math.abs(y) || 1)) - 2)); if (!grab.over) y = clamp(+(Math.round(y / c) * c).toPrecision(12), T.lo, T.hi); g.goal = y; solve();
  };
  /* Tap another control and that one gives the answer instead; the first goes back to where it was. */
  const swap = to => { const w = W(), y = g.goal ?? value(m, w, at(m, w)); if (at(m, w) !== g.from) move(w, g.from); k = to; g.from = at(m, W()); g.goal = y; g.typed = g.chosen = true; g.due = true; g.mine = sign(); mark(); live(); };
  const api = { hold, /* an answer typed or stepped to: the number is rolling there, and the chart goes with it */ rolls: () => performance.now() - rolled < 1500, get k() { return g ? W().k : null; }, stop, busy: () => !!field || !!g?.due || !!grab?.due || !!tail, holding: () => !!m.slow?.() && (!!grab?.on || !!tail || !!g?.due), shown: () => hold.getClientRects().length > 0,
    /* A tap on a control while the number is held: true when it was taken here. */
    take(name, text) { if (!g) return false; const w = m.ways().find(q => q.name === name && !!q.text === !!text); if (!w || w.k === W().k) { stop(); return false; } swap(w.k); return true; }, on: () => !!g, inside: n => hold.contains(n),
    frame() { watch(); if (g && !field && sign() !== g.mine) stop(); if (!ready()) return; if (g) mark(); if (grab?.on && grab.due) pull(); else if (tail) finish(); else if (g?.due) solve(); else if (performance.now() - quiet > (warm ? 0 : m.slow?.() ? 600 : 1200)) { const M = m.slow?.() ? m.quick : m, w = g ? W() : way(m, order()[0]), T = tables.get(M); if (warm || !T?.done || T.sign !== w.k + M.context(w.k)) { if (table(M, w, warm || m.slow?.() ? 10 : 2).done) warm = false; } } { const T = tables.get(m.slow?.() ? m.quick : m); if (T?.done && shown && ended !== T.sign) { ended = T.sign; ends(shown); } } wave(hold, ready() && !g && !field && !grab); },
    seen(a) { shown = a; ends(a); can = m.can ? m.can(a) : !!amount(a) || /^<|^>/.test(a[0]); known = true; const on = ready(); if (hold.classList.contains('live') !== on) hold.classList.toggle('live', on); if (name) { const t = hold.parentElement.querySelector(':scope>small')?.textContent || ''; if (name.textContent !== t) name.textContent = t; } if (on) { if (hold.getAttribute('aria-valuetext') === a[0] && hold.tabIndex === 0) return; hold.tabIndex = 0; hold.setAttribute('role', 'slider'); hold.setAttribute('aria-label', a[1] || m.title); hold.setAttribute('aria-valuetext', a[0]); const y = amount(a)?.v; hold.setAttribute('aria-valuenow', Number.isFinite(y) ? y : 0); hold.setAttribute('aria-describedby', hint().id); } else { for (const n of ['tabindex', 'role', 'aria-label', 'aria-valuetext', 'aria-valuenow', 'aria-valuemin', 'aria-valuemax', 'aria-describedby']) hold.removeAttribute(n); stop(); } } };
  return api;
}
/* While the number is being set, a tap on another control lets that one give the answer; a tap anywhere else ends it. */
function host(at, cur) {
  at.addEventListener('click', e => { const c = cur(), t = e.target.closest?.('.tc-tab, .simField'); if (!c?.on() || !t) return; if (c.take((t.querySelector('.tc-name') || t.querySelector('span')).textContent, t.matches('.simField'))) { e.preventDefault(); e.stopPropagation(); } }, true);
  at.addEventListener('pointerdown', e => { const c = cur(); if (!c?.on()) return; if (e.target.closest?.('.simField')) e.preventDefault(); else if (!c.inside(e.target) && !e.target.closest?.('.tc-tab')) c.stop(); }, true);
}
/* ---------- the planted world: gain CV of two groups, of eight, and of the matrix so far ---------- */
const SPAN = [[-Math.log(9), Math.log(9)], [-Math.log(3), Math.log(3)], [0, .6]], shownRail = () => [...document.querySelectorAll('.tc-rail')].find(e => e.getClientRects().length) || document.body;
const world = (id, title, value, dead, answer) => ({ id, title, first: 'dep', answer, dead, text: y => y.toFixed(3), ways: () => KEY.flatMap((k, j) => W.on[j] ? [{ k, name: SRC[j], lo: SPAN[j][0], hi: SPAN[j][1], step: .001 }] : []), at: w => W[w.k], context: k => KEY.map(q => q === k ? '' : W[q]) + '|' + W.on,
  value(w, x) { const was = W[w.k]; W[w.k] = x; try { return value(); } finally { W[w.k] = was; } }, move(w, x) { W[w.k] = x; W.last = KEY.indexOf(w.k); W.turn++; sets.forEach(s => s.forEach(f => f())); } });
/* A number that stands under a label: the label gives way while there is something to say. */
const after = (id, act) => { const s = scenes.find(q => q.at.id === id), draw = s.frame; s.frame = (dt, now) => { draw(dt, now); act(); }; };
const GAINS = []; function gain(id, big, model) { const small = big.parentElement.querySelector('small'), note = el('small', 'simGoal'); note.hidden = true; note.setAttribute('role', 'status'); small.after(note); model.answer = () => [big.textContent, small.textContent]; const t = touch({ model, big, note, over: small, rail: shownRail }); GAINS.push(t); after(id, () => { if (!t.shown()) return; t.frame(); t.seen(model.answer()); }); }
gain('shape', document.getElementById('cv2'), world('shape', 'Gain CV', () => MATRIX.shape.exact(), () => HANDS.E.pins.size + HANDS.M.pins.size > 0));
gain('eight', document.querySelector('#big8 .read .big'), world('eight', 'Gain CV', () => window.TraceLab.eightCv(), () => HANDS.eight.pins.size > 0));
let draws = 0; document.addEventListener('tb-newdata', () => { draws++; });
for (const at of ['#oneArea', '#soFar']) { const B = MATRIX.build.exact; gain('build', document.querySelector(at + ' .handRead .big'), { id: 'build', title: 'Gain CV', first: 'k', text: y => y.toFixed(3), dead: () => B.edited(), ways: () => [{ k: 'k', name: 'Areas so far', lo: 4, hi: B.most, step: 1, count: true, every: true }], at: () => B.at(), value: (w, x) => B.value(x), context: k => draws + (k ? '' : ':' + B.at()), move: (w, x) => B.move(x), pause: () => B.move(B.at()) }); }
host(document, () => GAINS.find(t => t.on() && t.shown()));

/* ---------- undo ---------- */
/* Every page tells its settings; one that has settled is remembered. Ctrl or Cmd with Z goes back, with Shift forward. */
const PAST = new Map(); let here = null, down = false; for (const e of ['pointerdown', 'pointerup', 'pointercancel']) document.addEventListener(e, () => { down = e === 'pointerdown'; }, true);
function past(id, get, put) {
  const now = performance.now(); let h = PAST.get(id); if (!h) { PAST.set(id, h = { list: [], i: -1, next: 0, was: '', since: 0 }); if (PAST.size > 60) PAST.delete(PAST.keys().next().value); } h.put = put; h.get = get; h.seen = now; here = h; if (now < h.next) return; h.next = now + 120; offer(h);
  const s = JSON.stringify(get()); if (s !== h.was) { h.was = s; h.since = now; if (h.list.length) return; } if (down || h.list.length && now - h.since < 350) return; mind(h, s);
}
/* The way back without a keyboard: one icon in the title row, there only while something can be undone. It stands where the row has room, so the tools beside it stay where they are: first in a row that ends at the right, last in one that starts at the left. Narrow rows keep that room free, so it never takes the place of another tool. */
const undo = el('button', 'tc-icon undoLast'); undo.type = 'button'; undo.title = 'Undo'; undo.setAttribute('aria-label', 'Undo'); undo.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5 4 9l4 4M4 9h10a5 5 0 0 1 0 10h-4"/></svg><span>Undo</span>'; let fades = 0;
const away = () => { if (!undo.isConnected) return; const row = undo.parentElement, mine = document.activeElement === undo; undo.remove(); if (mine) [...row.querySelectorAll('button')].find(b => b.getClientRects().length)?.focus({ preventScroll: true }); };
const offer = h => { clearTimeout(fades); if (h.i < 1) return away(); fades = setTimeout(away, 600); const row = [...document.querySelectorAll('.figurehead .figActions')].find(e => e.getClientRects().length); if (row && (undo.parentElement !== row || wide !== innerWidth + innerHeight / 1e5)) stand(row); }; let wide = 0;
const stand = row => { undo.remove(); wide = innerWidth + innerHeight / 1e5; const beside = [...row.querySelectorAll('button')], left = () => beside.map(b => b.getClientRects().length ? b.getBoundingClientRect().left : null), was = left(); undo.classList.remove('first'); row.append(undo); if (left().some((x, i) => x !== null && was[i] !== null && Math.abs(x - was[i]) > 1)) undo.classList.add('first'); };
const mind = (h, s) => { if (h.moved) { h.moved = false; h.list[h.i] = s; } else if (s !== h.list[h.i]) { h.list.splice(h.i + 1); h.list.push(s); if (h.list.length > 100) h.list.shift(); h.i = h.list.length - 1; } };
const turn = back => { const h = here; if (!h || performance.now() - h.seen > 400 || down) return false; if (!h.moved) mind(h, JSON.stringify(h.get())); const i = h.i + (back ? -1 : 1); if (i < 0 || i >= h.list.length) return true; h.i = i; h.put(JSON.parse(h.list[i])); h.moved = true; h.was = ''; h.next = 0; say(heard, back ? 'Undone' : 'Redone'); return true; };
undo.addEventListener('click', () => turn(true));
document.addEventListener('keydown', e => {
  const key = e.key.toLowerCase(), back = key === 'z' && !e.shiftKey; if (!(e.ctrlKey || e.metaKey) || e.altKey || !(key === 'z' || key === 'y' && e.ctrlKey) || e.defaultPrevented) return; if (e.target.closest?.('dialog,textarea,[contenteditable],input:not([type=range]):not([type=radio]):not([type=checkbox])')) return;
  if (turn(back)) e.preventDefault();
});
const pairs = () => { const s = window.TraceLab.State; past('world', () => s.get(), q => s.set(q)); }; after('shape', pairs); after('eight', pairs); after('build', () => { const B = MATRIX.build.exact; if (!B.busy()) past('build' + draws, () => ({ k: B.at() }), q => B.move(q.k)); });
window.TraceGoal = Object.freeze({ past, undo: () => turn(true), world, can: id => Object.hasOwn(FIRST, id), FIRST, ways, way, reach, seek, digit, finer, typed, value, at, touch, host, as });
})();
