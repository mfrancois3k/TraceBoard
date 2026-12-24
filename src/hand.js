/* Numbers you can change by hand. A Hand holds the values someone typed over a symmetric matrix and hands the
   matrix back with them in place. It never lets the matrix become impossible (a setting with negative variance). */
class Hand {
  constructor(n, at) { this.n = n; this.at = at; this.pins = new Map(); this.k = 1; this.goal = 1; this.turn = 0; this.base = this.live = null; }
  get on() { return this.pins.size > 0 && this.goal === 1; }
  get key() { return this.turn + ':' + this.k.toFixed(4); }
  full(S) { return Array.from({ length: this.n }, (_, i) => Array.from({ length: this.n }, (_, j) => S[this.at(i, j)])); }
  whole(S) { const n = this.n, A = this.full(S), top = Math.max(...A.map((r, i) => r[i])); for (let i = 0; i < n; i++) for (let j = 0; j <= i; j++) { let x = A[i][j]; for (let k = 0; k < j; k++) x -= A[i][k] * A[j][k]; if (i === j) { if (x <= 1e-7 * top) return false; A[i][i] = Math.sqrt(x); } else A[i][j] = x / A[j][j]; } return true; }
  pairs(S) { for (let i = 0; i < this.n; i++) for (let j = 0; j < i; j++) if (S[this.at(i, j)] ** 2 > S[this.at(i, i)] * S[this.at(j, j)] * .9999) return false; return true; }
  fits(S) { for (let i = 0; i < this.n; i++) if (S[this.at(i, i)] < .01) return false; return this.strict ? this.whole(S) : this.pairs(S); }
  apply(base, dt = 0) {
    this.base = base; if (!this.pins.size) return this.live = base;
    this.k = ease(this.k, this.goal, dt, 170); if (!this.goal && this.k < .002) { this.pins.clear(); this.k = this.goal = 1; this.turn++; return this.live = base; }
    this.strict = this.whole(base); const mixIn = t => { const S = Float64Array.from(base); for (const [p, v] of this.pins) S[p] = lerp(base[p], v, t); return S; };
    let S = mixIn(this.k); if (!this.fits(S)) { let l = 0, h = this.k; for (let i = 0; i < 18; i++) { const c = (l + h) / 2; this.fits(mixIn(c)) ? l = c : h = c; } S = mixIn(l); }
    return this.live = S;
  }
  // How far this one number can go while every other number stays where it is.
  limits(i, j) {
    const p = this.at(i, j), S = Float64Array.from(this.live), v0 = S[p], edge = far => { S[p] = far; if (this.fits(S)) return far; let l = v0, h = far; for (let k = 0; k < 24; k++) { S[p] = (l + h) / 2; this.fits(S) ? l = S[p] : h = S[p]; } return l; };
    this.strict = this.whole(this.live); const big = Math.max(...this.full(this.live).map((r, k) => r[k])), lo = edge(i === j ? .02 : -2 * big); S[p] = v0; const hi = edge(i === j ? Math.max(4, 2 * v0) : 2 * big); return [Math.ceil(lo * 100) / 100 + (i === j ? 0 : .01), Math.floor(hi * 100) / 100 - (i === j ? 0 : .01)];
  }
  set(i, j, v) { if (!this.goal) { this.goal = this.k = 1; for (const p of this.pins.keys()) if (p !== this.at(i, j)) this.pins.delete(p); } this.pins.set(this.at(i, j), v); this.turn++; }
  has(i, j) { return this.goal === 1 && this.pins.has(this.at(i, j)); }
  drop(i, j) { this.pins.delete(this.at(i, j)); this.turn++; }
  clear(now = false) { if (!this.pins.size) return; this.turn++; if (now) { this.pins.clear(); this.k = this.goal = 1; } else this.goal = 0; }
}

/* Any grid of numbers becomes touchable: tap one to open it in the control panel, drag it sideways with a mouse,
   or use the arrow keys, + and −. `o` says what a cell is called, what it is worth, how far it goes and what to do. */
const HANDS = {}, MATRIX = {}, TOUCH = { list: [], open: null, answer(o) { return o.answer(); } }, heard = make('div', { className: 'visually-hidden', role: 'status' });
document.body.append(heard);
function touchable(box, cells, n, o) {
  const free = (i, j) => !o.can || o.can(i, j), t = { box, cells, n, o, at: null, reset: null }; TOUCH.list.push(t);
  box.classList.add('touch'); box.tabIndex = 0; box.setAttribute('role', 'group'); box.setAttribute('aria-label', o.label + '. Arrow keys pick a number, plus and minus change it, Enter opens it.');
  cells.forEach((c, k) => { if (!free(Math.floor(k / n), k % n)) c.classList.add('fixed'); });
  const pickCell = (i, j) => { cells.forEach(c => c.classList.remove('sel')); t.at = [i, j]; cells[i * n + j].classList.add('sel'); for (const u of TOUCH.list) if (u !== t && u.at) { u.at = null; u.cells.forEach(c => c.classList.remove('sel')); } };
  const put = (i, j, v) => { const [lo, hi] = o.limits(i, j); o.set(i, j, clamp(v, lo, hi)); t.mark(); };
  t.mark = () => { let any = false; cells.forEach((c, k) => { const i = Math.floor(k / n), j = k % n, on = free(i, j) && o.has(i, j); any = any || on; c.classList.toggle('hand', on); }); if (t.reset) t.reset.classList.toggle('on', any); };
  t.show = (i, j) => {
    if (!free(i, j)) return false; pickCell(i, j); const [lo, hi] = o.limits(i, j), hold = make('div'), v0 = clamp(o.get(i, j), lo, hi), d = o.digits ?? 2, s = slider(hold, { name: o.name(i, j), min: lo, max: hi, step: 10 ** -d, value: v0, show: x => num(x, d), act: x => { o.set(i, j, x); t.mark(); } });
    const here = t.at; TOUCH.open = t; document.dispatchEvent(new CustomEvent('tb-cell', { detail: { n: s.box, range: $('input', s.box), name: o.name(i, j), key: 'cell' + TOUCH.list.indexOf(t) + '-' + i + '-' + j, answer: () => ({ name: 'gain CV', value: o.answer() }), undo: () => { o.drop(i, j); t.mark(); }, done: () => { if (t.at !== here) return; cells.forEach(c => c.classList.remove('sel')); t.at = null; } } })); return true;
  };
  t.hit = (x, y) => { if (!box.getClientRects().length) return false; const k = cells.findIndex(c => { const r = c.getBoundingClientRect(); return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom; }); return k >= 0 && t.show(Math.floor(k / n), k % n); };
  let drag = null, moved = 0; const cellOf = e => { const k = cells.indexOf(e.target.closest('i')); return k < 0 ? null : [Math.floor(k / n), k % n]; };
  box.addEventListener('pointerdown', e => { moved = 0; const c = cellOf(e); if (e.pointerType !== 'mouse' || e.button || !c || !free(...c)) return; const [lo, hi] = o.limits(...c); drag = { id: e.pointerId, c, x: e.clientX, v: o.get(...c), step: (hi - lo) / 260, on: false }; });
  box.addEventListener('pointermove', e => { if (!drag || e.pointerId !== drag.id) return; const dx = e.clientX - drag.x; if (!drag.on) { if (Math.abs(dx) < 4) return; drag.on = true; box.setPointerCapture(e.pointerId); pickCell(...drag.c); } moved = 1; put(...drag.c, drag.v + dx * drag.step); });
  const stop = () => { if (drag?.on) { t.at = null; cells.forEach(c => c.classList.remove('sel')); } drag = null; }; box.addEventListener('pointerup', stop); box.addEventListener('pointercancel', stop);
  box.addEventListener('click', e => { if (moved) { moved = 0; return; } const c = cellOf(e); if (c) t.show(...c); });
  box.addEventListener('keydown', e => {
    let [i, j] = t.at || [0, 0]; const go = { ArrowRight: [0, 1], ArrowLeft: [0, -1], ArrowDown: [1, 0], ArrowUp: [-1, 0] }[e.key], by = { '+': 1, '=': 1, '-': -1, '_': -1 }[e.key];
    if (!t.at) { const k = cells.findIndex((_, q) => free(Math.floor(q / n), q % n)); i = Math.floor(k / n); j = k % n; if (go || by) pickCell(i, j); }
    if (go) { let a = i, b = j; do { a += go[0]; b += go[1]; } while (a >= 0 && b >= 0 && a < n && b < n && !free(a, b)); if (a >= 0 && b >= 0 && a < n && b < n) pickCell(a, b); }
    else if (by) put(i, j, o.get(i, j) + by * (o.digits === 1 ? .1 : .05)); else if (e.key === 'Enter' || e.key === ' ') t.show(i, j); else if (e.key === 'Backspace' || e.key === 'Delete') { o.drop(i, j); t.mark(); } else return;
    e.preventDefault(); requestAnimationFrame(() => requestAnimationFrame(() => { const [a, b] = t.at || [i, j]; say(heard, `${o.name(a, b)}: ${num(o.get(a, b), o.digits ?? 2)}. Gain CV ${o.answer()}.`); }));
  });
  box.addEventListener('blur', () => { if (TOUCH.open !== t) { t.at = null; cells.forEach(c => c.classList.remove('sel')); } });
  const holder = o.reset || box.closest('.panel, .eq'); t.reset = make('button', { type: 'button', className: 'handReset', 'aria-label': 'Undo my changes' }); t.reset.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 11a8 8 0 1 0-2 6M20 5v6h-6"/></svg><span>Undo my changes</span>'; t.reset.addEventListener('click', () => { o.clear(); TOUCH.list.forEach(u => u.mark()); box.focus({ preventScroll: true }); }); if (!o.quiet) holder.append(t.reset); else t.reset = o.shared();
  return t;
}
/* The answer under a matrix that had none. */
function answerLine(host, text) { const r = host.appendChild(make('div', { className: 'read handRead' })); r.append(make('small', { textContent: text }), make('span', { className: 'big' })); return $('.big', r); }
/* Tap the nearest drawn point. */
function tapPoint(plot, act) { let x0 = 0, y0 = 0; plot.c.classList.add('tap'); plot.c.addEventListener('pointerdown', e => { x0 = e.clientX; y0 = e.clientY; }); plot.c.addEventListener('click', e => { if (Math.hypot(e.clientX - x0, e.clientY - y0) > 10) return; const b = plot.c.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top; let best = -1, d = 38; plot.points.forEach((p, k) => { const q = Math.hypot(p[0] - x, p[1] - y); if (q < d) { d = q; best = k; } }); if (best >= 0) act(best); }); }
const sideways = plot => plot.c.classList.add('sideways');

