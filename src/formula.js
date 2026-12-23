/* Formula: a short recipe of named lines, worked out 100,000 times. This file holds the engine (reading, drawing, summing up, ranking, scripts) and then its page. */
(() => {
'use strict';
const { equation, fn: F } = window.TraceSims, own = (o, k) => Object.hasOwn(o, k), clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const RUNS = 100000, BLOCKS = 10, SIZE = RUNS / BLOCKS, MOST = 1000, RANKED = 20000;

/* ---------- reading a recipe ---------- */
/* One line each: name = 5 (fixed), 10 ± 1 (normal, SD), 5 ± 30% (lognormal: typical value and CV), 2 to 8 (uniform), 30% ± 5% or beta(3, 7) (a proportion), or a formula of earlier names.
   An uncertain input may end with ", moves with a 0.8": the correlation of the two bell curves behind the inputs (for lognormal inputs, of their logs). */
const NUM = String.raw`([-+]?(?:\d[\d,]*\.?\d*|\.\d+)(?:e[-+]?\d+)?)\s*(%?)`, FIXED = new RegExp(`^${NUM}$`, 'i'), SPREAD = new RegExp(`^${NUM}\\s*±\\s*${NUM}$`, 'i'), RANGE = new RegExp(`^${NUM}\\s*to\\s*${NUM}$`, 'i'), BETA = new RegExp(`^beta\\s*\\(\\s*${NUM}\\s*,\\s*${NUM}\\s*\\)$`, 'i'), WITH = /[,\s]\s*moves with\s+(\S+)\s+([-+]?(?:\d+\.?\d*|\.\d+))\s*$/iu, NAME = /^[\p{L}_][\p{L}\p{N}_]*$/u;
const TAKEN = new Set('sum mean pi beta to with sin cos tan asin acos atan sinh cosh tanh asinh acosh atanh exp ln log log10 log2 sqrt cbrt abs floor ceil round factorial sign step erf max min mod atan2 hypot pow'.split(' '));
const amount = (t, p) => +t.replace(/,/g, '') / (p ? 100 : 1);
function input(rhs, row) {
  let m; const bad = t => { throw new Error(t); };
  if ((m = FIXED.exec(rhs))) return { ...row, dist: 'fixed', a: amount(m[1], m[2]), b: 0, share: !!m[2] };
  if ((m = SPREAD.exec(rhs))) { const a = amount(m[1], m[2]), b = Math.abs(amount(m[3], m[4])), t = `${row.name}: `; if (m[2] && !m[4]) bad(t + `write the spread as a percentage too, like 30% ± 5%`);
    if (m[2]) { if (!(a > 0 && a < 1)) bad(t + 'a proportion lies between 0% and 100%'); if (b * b >= a * (1 - a)) bad(t + 'this spread is too wide for a proportion'); return { ...row, dist: b ? 'beta' : 'fixed', a, b, share: true }; }
    if (m[4]) { if (!a) bad(t + '0 ± a percentage has no spread; give an SD'); return { ...row, dist: b ? 'log' : 'fixed', kind2: 'log', a, b }; } return { ...row, dist: b ? 'normal' : 'fixed', a, b }; }
  if ((m = RANGE.exec(rhs))) { const x = amount(m[1], m[2]), y = amount(m[3], m[4] || m[2]); if (!(y > x)) bad(`${row.name}: the second number must be larger`); return { ...row, dist: 'uniform', a: (x + y) / 2, b: (y - x) / 2, share: !!m[4] }; }
  if ((m = BETA.exec(rhs))) { const x = amount(m[1]), y = amount(m[3]); if (!(x > 0 && y > 0)) bad(`${row.name}: both numbers in beta must be above 0`); return { ...row, dist: 'beta', a: x / (x + y), b: Math.sqrt(x * y / (x + y + 1)) / (x + y), share: true }; }
  return null;
}
const names = t => t[0] === 'v' ? [t[1]] : t[0] === 'agg' ? [t[2], ...names(t[3].t)] : t.slice(1).filter(q => q && typeof q !== 'string' && q.t).flatMap(q => names(q.t));
function parse(text) {
  const raw = String(text).replace(/\+\s*\/\s*-|\+-/g, '±').split(/\n|;/), rows = [], by = new Map(), left = raw.map(l => /^\s*([^=]*?)\s*=/.exec(l)?.[1] || ''), fail = (i, m) => { throw Object.assign(new Error(m), { line: i }); };
  raw.forEach((l, i) => {
    l = l.replace(/#.*$/, '').trim(); if (!l) return; const at = l.indexOf('='); if (at < 0) fail(i, 'Write name = something'); const name = l.slice(0, at).trim(); let rhs = l.slice(at + 1).trim().replace(/[−–](?=\s*[\d.])/g, '-');
    if (/^[\p{L}_][\p{L}\p{N}_]*[\s-]+[\p{L}\p{N}_ -]*$/u.test(name)) fail(i, `Use _ in names: ${name.replace(/[\s-]+/g, '_')}`); if (!NAME.test(name)) fail(i, name ? `"${name}" can't be a name` : 'The name is missing before ='); if (TAKEN.has(name)) fail(i, `"${name}" already means something here; pick another name`); if (by.has(name)) fail(i, `${name} is defined twice`); if (!rhs) fail(i, `${name} has no value yet`);
    const row = { name, at: i }; let q; try {
      const m = WITH.exec(rhs); if (m) rhs = rhs.slice(0, m.index).trim(); q = input(rhs, row);
      if (m) { const r = +m[2], to = by.get(m[1]); if (!q || q.dist === 'fixed') throw new Error(`Only an uncertain input can move with another`); if (!to || to.tree || to.dist === 'fixed') throw new Error(`${name} can only move with an uncertain input above it`); if (Math.abs(r) > 1) throw new Error('How closely two inputs move together goes from -1 to 1'); q.tie = { to: m[1], r }; }
      if (!q) { if (/±/.test(rhs) || /^\S+\s+to\s+\S+$/.test(rhs)) throw new Error('Give each uncertain number its own line, like a = 10 ± 1'); q = { ...row, tree: equation(rhs, [...by.keys()], /^$/, true), text: rhs }; q.uses = [...new Set(names(q.tree.tree.t))]; const n = agg(q.tree.tree.t); for (const [k, x, many] of n) { const u = trail(many.t, by); if (u.some(y => by.get(y).dist !== 'fixed' && !by.get(y).tree) || u.some(y => by.get(y).loose)) throw new Error(`How many must be certain in ${k}(${x}, …)`); } }
    } catch (e) { const w = e.word; if (w === name) fail(i, `${name} uses itself`); if (w && left.includes(w)) { const j = left.indexOf(w), other = raw[j].slice(raw[j].indexOf('=') + 1); fail(i, new RegExp(`(?<![\\p{L}\\p{N}_])${name}(?![\\p{L}\\p{N}_])`, 'u').test(other) ? `${name} and ${w} depend on each other` : `${w} must be on a line above ${name}`); } if (w) fail(i, `${w} is not defined yet: add a line ${w} = …`); fail(i, e.message); }
    if (q.uses?.some(u => by.get(u).loose) || (!q.tree && q.dist !== 'fixed')) q.loose = true; rows.push(q); by.set(name, q);
  });
  if (!rows.length) fail(0, 'Write a line such as a = 10 ± 1'); return { rows, by, names: rows.map(r => r.name), inputs: rows.filter(r => !r.tree), lines: rows.filter(r => r.tree) };
}
const agg = t => !Array.isArray(t) ? [] : t[0] === 'agg' ? [[t[1], t[2], t[3]]] : t.slice(1).filter(q => q?.t).flatMap(q => agg(q.t));
/* Every name something rests on, itself included for a name. */
const trail = (t, by, seen = new Set()) => { for (const n of names(t)) if (!seen.has(n)) { seen.add(n); const r = by.get(n); if (r.tie) trail(['v', r.tie.to], by, seen); if (r.tree) trail(r.tree.tree.t, by, seen); } return [...seen]; };

/* ---------- normal curve, both ways ---------- */
const cdf = x => { const z = Math.abs(x); if (z > 37) return x > 0 ? 1 : 0; const e = Math.exp(-z * z / 2); let c; if (z < 7.07106781186547) { const a = ((((((3.52624965998911e-2 * z + .700383064443688) * z + 6.37396220353165) * z + 33.912866078383) * z + 112.079291497871) * z + 221.213596169931) * z + 220.206867912376), b = (((((((8.83883476483184e-2 * z + 1.75566716318264) * z + 16.064177579207) * z + 86.7807322029461) * z + 296.564248779674) * z + 637.333633378831) * z + 793.826512519948) * z + 440.413735824752); c = e * a / b; } else c = e / (z + 1 / (z + 2 / (z + 3 / (z + 4 / (z + .65))))) / 2.506628274631; return x > 0 ? 1 - c : c; };
const probit = p => { const a = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716, 2.506628277459239], b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572], c = [-.007784894002430293, -.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783], d = [.007784695709041462, .3224671290700398, 2.445134137142996, 3.754408661907416]; let x; const tail = q => (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1); if (p < .02425) x = tail(Math.sqrt(-2 * Math.log(p))); else if (p > .97575) x = -tail(Math.sqrt(-2 * Math.log(1 - p))); else { const q = p - .5, r = q * q; x = (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1); } return x; };
/* Small fast generator with a seed of its own for every purpose, so any part of the work can be done in any order. */
const stream = (...k) => { let h = 2166136261; for (const x of k.join('|')) h = Math.imul(h ^ x.charCodeAt(0), 16777619); return E.makeRng((h ^ h >>> 15) >>> 0); };
const fresh = (n, g) => { const z = new Float64Array(n); for (let i = 0; i < n; i += 2) { const r = Math.sqrt(-2 * Math.log(g.uniform())), a = 2 * Math.PI * g.uniform(); z[i] = r * Math.cos(a); if (i + 1 < n) z[i + 1] = r * Math.sin(a); } return z; };
/* One block of 10,000 runs of one input: exactly one run in each 10,000th of its bell curve, in random order (a Latin hypercube). Blocks are independent, so how much they differ says how exact an answer is. */
const layers = new Map(), layer = (seed, i, b) => { const k = seed + '|' + i + '|' + b; let z = layers.get(k); if (!z) { const g = stream('layer', seed, i, b); z = new Float64Array(SIZE); for (let j = 0; j < SIZE; j++) z[j] = probit((j + g.uniform()) / SIZE); for (let j = SIZE - 1; j > 0; j--) { const m = g.below(j + 1), t = z[j]; z[j] = z[m]; z[m] = t; } if (layers.size > 400) layers.clear(); layers.set(k, z); } return z; };

/* ---------- working out many runs at once ---------- */
const OPS = { '+': (a, b) => a + b, '-': (a, b) => a - b, '*': (a, b) => a * b, '/': (a, b) => a / b, '^': (a, b) => a ** b };
const two = (k, a, b, n) => { const A = typeof a === 'number', B = typeof b === 'number'; if (A && B) return OPS[k](a, b); const o = new Float64Array(n);
  if (k === '*') { if (A) for (let i = 0; i < n; i++) o[i] = a * b[i]; else if (B) for (let i = 0; i < n; i++) o[i] = a[i] * b; else for (let i = 0; i < n; i++) o[i] = a[i] * b[i]; }
  else if (k === '/') { if (A) for (let i = 0; i < n; i++) o[i] = a / b[i]; else if (B) for (let i = 0; i < n; i++) o[i] = a[i] / b; else for (let i = 0; i < n; i++) o[i] = a[i] / b[i]; }
  else if (k === '+') { if (A) for (let i = 0; i < n; i++) o[i] = a + b[i]; else if (B) for (let i = 0; i < n; i++) o[i] = a[i] + b; else for (let i = 0; i < n; i++) o[i] = a[i] + b[i]; }
  else { const f = OPS[k]; for (let i = 0; i < n; i++) o[i] = f(A ? a : a[i], B ? b : b[i]); } return o; };
/* z: the bell curve behind an input. Its value there. */
function place(q, z, n) {
  if (q.dist === 'fixed' || !z) return q.a; const { a, b } = q, o = new Float64Array(n);
  if (q.dist === 'normal') for (let i = 0; i < n; i++) o[i] = a + b * z[i];
  else if (q.dist === 'log') { const s = Math.sqrt(Math.log1p(b * b)); for (let i = 0; i < n; i++) o[i] = a * Math.exp(s * z[i]); }
  else if (q.dist === 'uniform') for (let i = 0; i < n; i++) o[i] = a - b + 2 * b * cdf(z[i]);
  else { const f = window.TraceLab.Rates.beta(a, b * b / (a * (1 - a))); for (let i = 0; i < n; i++) o[i] = f(cdf(z[i])); }
  return o;
}
/* The rows an answer rests on, in order, and the uncertain inputs among them. Inputs behind a sum or mean are drawn afresh for each of its parts; the same inputs elsewhere keep the one draw that all other lines share. */
function plan(R, answer) {
  const need = (name, seen = new Set()) => { if (seen.has(name)) return seen; const r = R.by.get(name); if (r.tie) need(r.tie.to, seen); if (r.tree) { const walk = t => { if (t[0] === 'v') { if (R.by.has(t[1])) need(t[1], seen); } else if (t[0] === 'agg') walk(t[3].t); else t.slice(1).forEach(q => q?.t && walk(q.t)); }; walk(r.tree.tree.t); } seen.add(name); return seen; };
  const make = name => { const s = need(name), rows = R.rows.filter(r => s.has(r.name)), parts = new Map(); let cost = 1; for (const r of rows) if (r.tree) for (const [, x] of agg(r.tree.tree.t)) if (!parts.has(x)) parts.set(x, make(x)); return { name, rows, loose: rows.filter(r => !r.tree && r.dist !== 'fixed'), parts }; };
  const P = make(answer), all = new Set(), gather = p => { p.loose.forEach(r => all.add(r.name)); p.parts.forEach(gather); }; gather(P); P.all = R.inputs.filter(r => all.has(r.name)); P.answer = answer; P.R = R; P.nested = P.parts.size > 0; return P;
}
/* Works the rows out for n runs. zs(row) gives each uncertain input its bell curve; part(k) gives the k-th part of a sum its own. A generator, so that long sums can pause. */
function* solve(P, n, zs, tag, watch, over = null) {
  const env = Object.create(null); for (const r of P.rows) { env[r.name] = over && own(over, r.name) ? over[r.name] : r.tree ? yield* branch(r.tree.tree.t, r.name) : r.dist === 'fixed' ? r.a : place(r, zs(r, tag), n); if (n > 2000 && (r.tree || r.dist !== 'fixed')) yield n; } return env[P.name];
  function* branch(t, row) {
    const k = t[0]; if (k === 'n') return t[1]; if (k === 'v') return own(env, t[1]) || t[1] in env ? env[t[1]] : t[1] === 'pi' ? Math.PI : Math.E; if (k === 'neg') return two('*', yield* branch(t[1].t, row), -1, n);
    if (k === 'agg') { const many = yield* branch(t[3].t, row), Q = P.parts.get(t[2]); if (!(many >= 1 && many <= MOST && Number.isInteger(many))) throw new Error(`${t[1]}(${t[2]}, …) needs a whole number from 1 to ${MOST.toLocaleString('en-US')}`); let s = 0; if (zs.still) s = two('*', yield* solve(Q, n, zs, tag, null), many, n); else if (!Q.loose.length && !Q.parts.size) s = two('*', yield* solve(Q, n, zs, tag, null), many, n); else for (let i = 0; i < many; i++) { s = two('+', s, yield* solve(Q, n, zs, `${tag}/${row}.${t[2]}.${i}`, watch), n); yield n; } return t[1] === 'mean' ? two('/', s, many, n) : s; }
    if (k === 'f') { const f = FN[t[1]], a = []; for (const q of t.slice(2)) a.push(yield* branch(q.t, row)); if (a.every(q => typeof q === 'number')) return f(...a); const o = new Float64Array(n); if (a.length === 1) { const x = a[0]; for (let i = 0; i < n; i++) o[i] = f(x[i]); } else for (let i = 0; i < n; i++) o[i] = f(...a.map(q => typeof q === 'number' ? q : q[i])); return o; }
    const a = yield* branch(t[1].t, row), b = yield* branch(t[2].t, row); if (k === '/' && watch && typeof b !== 'number') watch(row + JSON.stringify(t[2].s), b); return two(k, a, b, n);
  }
}
const FN = window.TraceSims.FN, all = g => { let r = g.next(); while (!r.done) r = g.next(); return r.value; };
/* With the inputs' own bell curves independent, each tie mixes in its partner's. */
const joint = (P, draw) => { const get = (r, tag, seen) => { const k = r.name + '|' + tag; if (seen.has(k)) return seen.get(k); let z = draw(r, tag); if (r.tie) { const to = P.R.by.get(r.tie.to), o = get(to, tag, seen), c = r.tie.r, s = Math.sqrt(1 - c * c), m = new Float64Array(z.length); for (let i = 0; i < z.length; i++) m[i] = c * o[i] + s * z[i]; z = m; } seen.set(k, z); return z; }; let seen = new Map(), last; return (r, tag) => { if (tag !== last) { last = tag; if (seen.size > 40) seen = new Map(); } return get(r, tag, seen); }; };
/* Every input at its middle: typical value, mean or midpoint. */
const middle = Object.assign(() => null, { still: true });
function value(text, answer) { const R = typeof text === 'string' ? parse(text) : text, a = answer || R.names.at(-1); if (!R.by.has(a)) throw new Error(`There is no line called ${a}`); return all(solve(plan(R, a), 1, middle, '')); }
/* The answer along one input, the others at their middle. */
const along = (P, name, xs) => { const y = all(solve(P, xs.length, middle, '', null, { [name]: Float64Array.from(xs) })); return typeof y === 'number' ? xs.map(() => y) : Array.from(y); };

/* ---------- summing up ---------- */
const at = (s, p) => { const h = (s.length - 1) * p, i = Math.floor(h); return s[i] + (h - i) * ((s[i + 1] ?? s[i]) - s[i]); }, merge = (a, b) => { const o = new Float64Array(a.length + b.length); let i = 0, j = 0, k = 0; while (i < a.length && j < b.length) o[k++] = a[i] <= b[j] ? a[i++] : b[j++]; while (i < a.length) o[k++] = a[i++]; while (j < b.length) o[k++] = b[j++]; return o; };
const under = (s, x) => { let a = 0, b = s.length; while (a < b) { const m = (a + b) >> 1; s[m] <= x ? a = m + 1 : b = m; } return a; };
const spreadOf = l => { const m = l.reduce((a, b) => a + b, 0) / l.length; return Math.sqrt(l.reduce((a, b) => a + (b - m) ** 2, 0) / (l.length - 1) / l.length); };
/* Runs a plan block by block. After the first block there is an answer; each further one makes it more exact. */
class Work {
  constructor(P, { seed = 1, size = SIZE, blocks = BLOCKS } = {}) { Object.assign(this, { P, seed, size, blocks, n: 0, bad: 0, sorted: new Float64Array(0), each: [], poles: new Map(), done: false }); this.go = this.steps(); }
  *steps() {
    const { P, size, seed } = this, order = new Map(P.R.inputs.map((r, i) => [r.name, i]));
    if (!P.all.length) { this.fixed = all(solve(P, 1, middle, '')); this.done = true; return; }
    for (let b = 0; b < this.blocks; b++) {
      const zs = joint(P, (r, tag) => tag === '' ? size === SIZE ? layer(seed, order.get(r.name), b) : layer(seed, order.get(r.name), b).subarray(0, size) : fresh(size, stream(seed, b, tag, r.name)));
      let y = yield* solve(P, size, zs, '', (k, d) => this.pole(k, d)); if (typeof y === 'number') y = new Float64Array(size).fill(y);
      const ok = y.filter(Number.isFinite); this.n += size; this.bad += size - ok.length; yield size; ok.sort(); yield size; let m = 0, v = 0; for (const x of ok) m += x; m /= ok.length; for (const x of ok) v += (x - m) ** 2;
      if (ok.length) this.each.push({ n: ok.length, m, v: v / ok.length, q: [.025, .5, .975].map(p => at(ok, p)), s: ok }); yield size; this.sorted = merge(this.sorted, ok); this.sum = null; yield size;
    }
    this.done = true;
  }
  /* Below a fraction bar, a value that passes through zero between runs leaves the result without a mean. */
  pole(k, d) { const s = this.poles.get(k) || { lo: Infinity, hi: -Infinity, near: Infinity, m: 0, v: 0, n: 0 }; for (let i = 0; i < d.length; i++) { const x = d[i]; if (x < s.lo) s.lo = x; if (x > s.hi) s.hi = x; if (Math.abs(x) < s.near) s.near = Math.abs(x); s.m += x; s.v += x * x; } s.n += d.length; this.poles.set(k, s); }
  /* Works for about ms milliseconds; true when there is something new to show. */
  advance(ms) { const end = performance.now() + ms, was = this.each.length, d = this.done; while (!this.done) { if (this.go.next().done) break; if (performance.now() > end) break; } return this.each.length > was || this.done !== d; }
  finish() { while (!this.done) this.go.next(); return this; }
  get stats() {
    if (this.sum) return this.sum; const { each, sorted: s } = this; if (!each.length) return null; const N = s.length, q = [.025, .5, .975].map(p => at(s, p)), mean = each.reduce((a, b) => a + b.n * b.m, 0) / N, sd = Math.sqrt(each.reduce((a, b) => a + b.n * (b.v + (b.m - mean) ** 2), 0) / (N - 1));
    /* how far each number can be off: from the blocks, or before there are enough of them from the runs themselves */
    const many = each.length >= 5, rough = p => { const h = Math.sqrt(p * (1 - p) / N), w = Math.max(2 / N, h); return h * (at(s, Math.min(1, p + w)) - at(s, Math.max(0, p - w))) / (2 * w); }, se = many ? [0, 1, 2].map(i => spreadOf(each.map(b => b.q[i]))) : [.025, .5, .975].map(rough), seM = many ? spreadOf(each.map(b => b.m)) : sd / Math.sqrt(N), seS = many ? spreadOf(each.map(b => Math.sqrt(b.v))) : sd / Math.sqrt(2 * N), wide = q[2] - q[0];
    const pole = [...this.poles.values()].some(d => { const m = d.m / d.n, w = Math.sqrt(Math.max(0, d.v / d.n - m * m)); return d.lo < 0 && d.hi > 0 && d.near < .02 * w; }), loose = pole || !Number.isFinite(mean) || (many && (seM > .02 * wide || seS > .15 * sd)) ;
    return this.sum = { n: this.n, ok: N, bad: this.bad / this.n, lo: q[0], median: q[1], hi: q[2], mean, sd, unstable: loose, se: { lo: se[0], median: se[1], hi: se[2], mean: seM, sd: seS } };
  }
  /* The share of runs above x, and how far it can be off. */
  above(x) { const N = this.sorted.length, p = 1 - under(this.sorted, x) / N; return { p, n: N, se: Math.sqrt(Math.max(p * (1 - p), 1 / N) / N) }; }
}
/* At most three significant digits, and none smaller than about four times what the runs can be off by. */
const places = (x, se = 0) => { const a = Math.abs(x); if (!a || !Number.isFinite(a)) return 0; let d = 2 - Math.floor(Math.log10(a) + 1e-12); if (se > 0) d = Math.min(d, Math.max(-Math.floor(Math.log10(a) + 1e-12), Math.floor(-Math.log10(4 * se) + 1e-9))); return d; };
const UP = '⁰¹²³⁴⁵⁶⁷⁸⁹', show = (x, se = 0) => { if (x === 0) return '0'; if (!Number.isFinite(x)) return x > 0 ? '∞' : x < 0 ? '−∞' : 'undefined'; let d = places(x, se), a = Math.abs(x), y = Math.round(a * 10 ** d) / 10 ** d; if (y && Math.floor(Math.log10(y) + 1e-12) > Math.floor(Math.log10(a) + 1e-12)) d = Math.min(d, places(y, se)); const sign = x < 0 ? '−' : ''; if (a >= 1e6 || a < 1e-3) { const e = Math.floor(Math.log10(y || a) + 1e-12), m = y / 10 ** e; return `${sign}${m.toFixed(clamp(d + e, 0, 2))} × 10${[...String(e)].map(c => c === '-' ? '⁻' : UP[c]).join('')}`; } return sign + (d > 0 ? y.toFixed(d) : (Math.round(y * 10 ** d) / 10 ** d).toLocaleString('en-US')); };
const chance = ({ p, n, se }) => { const few = 100 * 3 / n; if (!p) return `under ${show(few)}%`; if (p === 1) return `over ${(100 - few).toFixed(3).replace(/0+$/, '')}%`; const x = 100 * p, d = clamp(Math.min(places(x, 100 * se), places(Math.min(x, 100 - x), 100 * se)), 0, 3); return x.toFixed(d) + '%'; };

/* ---------- which input drives the spread ---------- */
/* Shapley effects on the rank of the answer: an input's share is what its spread adds, averaged over every order in which the inputs could be fixed. The shares add up to 100% also when inputs move together or act through each other, and ranks keep a few extreme runs from deciding.
   Each order is walked from no input redrawn to all of them. A redrawn input follows from those kept by their correlation: x' = w + C (x - w), with w a second full draw. */
class Rank {
  constructor(work, { seed = 1, runs = RANKED, size = 500 } = {}) { Object.assign(this, { work, P: work.P, seed, runs, size, n: 0, done: false }); this.sum = new Map(work.P.all.map(r => [r.name, 0])); this.go = this.steps(); }
  *steps() {
    const { P, seed, size } = this, L = P.all, d = L.length, s = this.work.sorted, N = s.length; if (d < 2 || !N || s[0] === s[N - 1]) { this.done = true; return; }
    const C = L.map((a, i) => L.map((b, j) => i === j ? 1 : tied(P.R, a, b))), linked = C.map(r => r.map((c, j) => c ? j : -1).filter(j => j >= 0)), idx = new Map(L.map((r, i) => [r.name, i])), score = y => { const o = new Float64Array(size); for (let i = 0; i < size; i++) { const x = typeof y === 'number' ? y : y[i]; o[i] = Number.isFinite(x) ? under(s, x) / N : NaN; } return o; };
    const g = stream('order', seed); let order = null, blocks = Math.ceil(this.runs / size); blocks += blocks % 2;
    for (let b = 0; b < blocks; b++) {
      if (b % 2) order = order.slice().reverse(); else { order = L.map((_, i) => i); for (let j = d - 1; j > 0; j--) { const m = g.below(j + 1); [order[j], order[m]] = [order[m], order[j]]; } }
      const X = joint(P, (r, tag) => fresh(size, stream('x', seed, b, tag, r.name))), Wd = joint(P, (r, tag) => fresh(size, stream('w', seed, b, tag, r.name))), free = new Set(), zs = (r, tag) => { const i = idx.get(r.name); if (!free.has(i)) return X(r, tag); const w = Wd(r, tag), keep = linked[i].filter(j => j !== i && !free.has(j)); if (!keep.length) return w; const c = solveSmall(keep.map(j => keep.map(k => C[j][k])), keep.map(j => C[i][j])), o = w.slice(); keep.forEach((j, q) => { const x = X(L[j], tag), v = Wd(L[j], tag); for (let k = 0; k < size; k++) o[k] += c[q] * (x[k] - v[k]); }); return o; };
      const base = score(yield* solve(P, size, zs, '', null)); let was = base; yield size; const add = [];
      for (const i of order) { free.add(i); const now = score(yield* solve(P, size, zs, '', null)); let t = 0; for (let k = 0; k < size; k++) { const v = (base[k] - (was[k] + now[k]) / 2) * (was[k] - now[k]); if (v === v) t += v; } add.push([i, t]); was = now; yield size; }
      for (const [i, t] of add) this.sum.set(L[i].name, this.sum.get(L[i].name) + t); this.n += size;
    }
    this.done = true;
  }
  advance(ms) { const end = performance.now() + ms; while (!this.done) { if (this.go.next().done || performance.now() > end) break; } return this.done; }
  finish() { while (!this.done) this.go.next(); return this; }
  get shares() { const L = [...this.sum].map(([k, v]) => [k, Math.max(0, v)]), t = L.reduce((a, q) => a + q[1], 0); return L.length === 1 ? [[L[0][0], 1]] : t ? L.map(([k, v]) => [k, v / t]).sort((a, b) => b[1] - a[1]) : []; }
}
/* Correlation of two inputs along the chain of ties that joins them. */
function tied(R, a, b) { const up = r => { const o = [[r.name, 1]]; while (r.tie) { o.push([r.tie.to, o.at(-1)[1] * r.tie.r]); r = R.by.get(r.tie.to); } return o; }, A = up(a), B = new Map(up(b)); const m = A.find(([k]) => B.has(k)); return m ? m[1] * B.get(m[0]) : 0; }
function solveSmall(A, b) { const n = b.length, M = A.map((r, i) => [...r, b[i]]); for (let i = 0; i < n; i++) { let p = i; for (let j = i + 1; j < n; j++) if (Math.abs(M[j][i]) > Math.abs(M[p][i])) p = j; [M[i], M[p]] = [M[p], M[i]]; if (Math.abs(M[i][i]) < 1e-9) { M[i][i] = 1; M[i][n] = 0; for (let k = i + 1; k < n; k++) M[i][k] = 0; continue; } for (let j = 0; j < n; j++) if (j !== i) { const f = M[j][i] / M[i][i]; for (let k = i; k <= n; k++) M[j][k] -= f * M[i][k]; } } return M.map((r, i) => r[n] / r[i]); }

/* ---------- the recipe as text again, and as scripts ---------- */
const plainNum = x => String(+x.toPrecision(10)), side = q => { const p = q.share ? 100 : 1, u = q.share ? '%' : '', a = plainNum(q.a * p) + u; return (q.dist === 'fixed' ? a : q.dist === 'normal' ? `${a} ± ${plainNum(q.b)}` : q.dist === 'log' ? `${a} ± ${plainNum(100 * q.b)}%` : q.dist === 'beta' ? `${a} ± ${plainNum(100 * q.b)}%` : `${plainNum((q.a - q.b) * p)}${u} to ${plainNum((q.a + q.b) * p)}${u}`) + (q.tie ? `, moves with ${q.tie.to} ${q.tie.r}` : ''); };
const write = R => R.rows.map(q => `${q.name} = ${q.tree ? q.text : side(q)}`).join('\n');
const PYF = { asin: 'arcsin', acos: 'arccos', atan: 'arctan', asinh: 'arcsinh', acosh: 'arccosh', atanh: 'arctanh', ln: 'log', atan2: 'arctan2', round: x => `np.floor(${x} + 0.5)`, factorial: x => `special.gamma(${x} + 1)`, erf: x => `special.erf(${x})`, step: x => `(${x} >= 0) * 1.0`, mod: 'mod', max: (...a) => a.reduce((x, y) => `np.maximum(${x}, ${y})`), min: (...a) => a.reduce((x, y) => `np.minimum(${x}, ${y})`), hypot: 'hypot' };
const RF = { ln: 'log', ceil: 'ceiling', cbrt: x => `(sign(${x}) * abs(${x})^(1/3))`, round: x => `floor(${x} + 0.5)`, factorial: x => `gamma(${x} + 1)`, erf: x => `(2 * pnorm(${x} * sqrt(2)) - 1)`, step: x => `(${x} >= 0)`, mod: (a, b) => `((${a}) %% (${b}))`, max: 'pmax', min: 'pmin', hypot: (a, b) => `sqrt((${a})^2 + (${b})^2)` };
const WORDS = { py: new Set('and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield None True False np rng runs stats special range sum print ok median low high z q'.split(' ')), r: new Set('if else repeat while function for next break in TRUE FALSE NULL Inf NaN NA runs q ok set.seed replicate Reduce'.split(' ')) };
/* The same recipe for NumPy or R, with the language's own generator. Inputs are drawn once and shared by every line; each part of a sum calls a function that draws its own. */
function script(P, lang) {
  const py = lang === 'py', R = P.R, safe = n => { let t = n; if (!py && /^_/.test(t)) t = 'x' + t; while (WORDS[lang].has(t) || (t !== n && R.by.has(t))) t += '_'; return t; }, set = py ? ' = ' : ' <- ', LEVEL = { '+': 1, '-': 1, '*': 2, '/': 2, neg: 3, '^': 4 }, num = x => { const t = String(x); return !py ? t : t; };
  const put = (q, l) => { const t = q.t, s = out(t), p = LEVEL[t[0]] || 9; return p < l ? `(${s})` : s; }, out = t => { const k = t[0]; if (k === 'n') return num(t[1]); if (k === 'v') return R.by.has(t[1]) ? safe(t[1]) : t[1] === 'pi' ? py ? 'np.pi' : 'pi' : py ? 'np.e' : 'exp(1)'; if (k === 'neg') return '-' + put(t[1], 4); if (k === '^') return `${put(t[1], 5)}${py ? ' ** ' : '^'}${put(t[2], 4)}`;
    if (k === 'agg') { const n = out(t[3].t), f = `new_${safe(t[2])}()`; return py ? t[1] === 'sum' ? `total(new_${safe(t[2])}, ${n})` : `total(new_${safe(t[2])}, ${n}) / ${put(t[3], 3)}` : t[1] === 'sum' ? `total(new_${safe(t[2])}, ${n})` : `total(new_${safe(t[2])}, ${n}) / ${put(t[3], 3)}`; }
    if (k === 'f') { const M = py ? PYF : RF, f = M[t[1]] ?? t[1], a = t.slice(2).map(q => typeof f === 'function' ? put(q, 5) : out(q.t)); return typeof f === 'function' ? f(...a) : `${py ? 'np.' : ''}${f}(${a.join(', ')})`; } return `${put(t[1], LEVEL[k])} ${k} ${put(t[2], LEVEL[k] + 1)}`; };
  const g = plainNum, sd = b => plainNum(Math.sqrt(Math.log1p(b * b))), lines = Q => { const tieds = new Set(Q.rows.filter(r => r.tie).flatMap(r => [r.name, r.tie.to])); return Q.rows.flatMap(r => { const n = safe(r.name), { a, b } = r, c = '  # ' + side(r).replace(/, moves.*/, ''); if (r.tree) return [n + set + out(r.tree.tree.t)]; if (r.dist === 'fixed') return [n + set + g(a)]; const k = a * (1 - a) / (b * b) - 1, A = g(a * k), B = g((1 - a) * k), s = `sqrt(log(1 + ${g(b)}^2))`, S = `np.sqrt(np.log(1 + ${g(b)}**2))`;
      if (tieds.has(r.name)) { const z = `z_${n}`, d = py ? 'rng.standard_normal(runs)' : 'rnorm(runs)'; const first = r.tie ? `${z}${set}${r.tie.r} * z_${safe(r.tie.to)} + ${py ? 'np.' : ''}sqrt(1 - ${r.tie.r}${py ? '**' : '^'}2) * ${d}  # moves with ${r.tie.to}` : z + set + d, u = py ? `stats.norm.cdf(${z})` : `pnorm(${z})`; return [first, n + set + ({ normal: `${g(a)} + ${g(b)} * ${z}`, log: `${g(a)} * ${py ? 'np.' : ''}exp(${py ? S : s} * ${z})`, uniform: `${g(a - b)} + ${g(2 * b)} * ${u}`, beta: py ? `stats.beta.ppf(${u}, ${A}, ${B})` : `qbeta(${u}, ${A}, ${B})` })[r.dist] + c]; }
      return [n + set + (py ? { normal: `rng.normal(${g(a)}, ${g(b)}, runs)`, log: `${g(a)} * np.exp(${S} * rng.standard_normal(runs))`, uniform: `rng.uniform(${g(a - b)}, ${g(a + b)}, runs)`, beta: `rng.beta(${A}, ${B}, runs)` } : { normal: `rnorm(runs, ${g(a)}, ${g(b)})`, log: `${g(a)} * exp(${s} * rnorm(runs))`, uniform: `runif(runs, ${g(a - b)}, ${g(a + b)})`, beta: `rbeta(runs, ${A}, ${B})` })[r.dist] + c]; }); };
  const parts = new Map(), gather = Q => Q.parts.forEach((q, k) => { gather(q); parts.set(k, q); }); gather(P); const a = safe(P.answer), body = lines(P), text = [...parts.values()].flatMap(lines).concat(body).join('\n');
  if (!P.all.length) return py ? `import numpy as np\n${/special\./.test(text) ? 'from scipy import special\n' : ''}\n${body.join('\n')}\nprint("${P.answer}", ${a})\n` : `${body.join('\n')}\ncat("${P.answer}", ${a}, "\\n")\n`;
  const lib = ['stats', 'special'].filter(m => new RegExp(`\\b${m}\\.`).test(text));
  if (py) return `import numpy as np\n${lib.length ? `from scipy import ${lib.join(', ')}\n` : ''}\nrng = np.random.default_rng(1)\nruns = ${RUNS.toLocaleString('en-US').replace(/,/g, '_')}\nnp.seterr(all="ignore")\n${parts.size ? `\ndef total(new, n):  # n fresh draws, added up\n    return sum(new() for _ in range(int(n)))\n${[...parts].map(([k, q]) => `\ndef new_${safe(k)}():\n${lines(q).map(l => '    ' + l).join('\n')}\n    return ${safe(k)}\n`).join('')}` : ''}\n${body.join('\n')}\n\nok = np.isfinite(${a})\nlow, median, high = np.percentile(${a}[ok], [2.5, 50, 97.5])\nprint("median", round(median, 6), " 95% range", round(low, 6), "to", round(high, 6))\nprint("mean", round(${a}[ok].mean(), 6), " SD", round(${a}[ok].std(ddof=1), 6), " impossible", round(100 * (1 - ok.mean()), 3), "%")\n`;
  return `set.seed(1)\nruns <- ${RUNS}\n${parts.size ? `\ntotal <- function(new, n) { s <- 0; for (i in seq_len(n)) s <- s + new(); s }  # n fresh draws, added up\n${[...parts].map(([k, q]) => `new_${safe(k)} <- function() {\n${lines(q).map(l => '  ' + l).join('\n')}\n  ${safe(k)}\n}\n`).join('')}` : ''}\n${body.join('\n')}\n\nok <- is.finite(${a})\nq <- quantile(${a}[ok], c(.025, .5, .975), names = FALSE)\ncat("median", q[2], " 95% range", q[1], "to", q[3], "\\n")\ncat("mean", mean(${a}[ok]), " SD", sd(${a}[ok]), " impossible", 100 * mean(!ok), "%\\n")\n`;
}
const engine = Object.freeze({ parse, value, plan, along, Work, Rank, write, side, script, show, chance, places, RUNS, SIZE });
window.TraceFormula = { parse, value, engine };
})();
