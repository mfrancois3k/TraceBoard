/* Formula: a short recipe of named lines, worked out 100,000 times. This file holds the engine (reading, drawing, summing up, ranking, scripts) and then its page. */
(() => {
'use strict';
const { equation } = window.TraceSims, own = (o, k) => Object.hasOwn(o, k), clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const RUNS = 100000, BLOCKS = 10, SIZE = RUNS / BLOCKS, MOST = 1000, RANKED = 20000;

/* ---------- reading a recipe ---------- */
/* One line each: name = 5 (fixed), 10 ± 1 (normal, SD), 5 ± 30% (lognormal: typical value and CV), 2 to 8 (uniform), 30% ± 5 points or beta(3, 7) (a proportion: beta with that mean and SD; 30% ± 5% is read the same way), or a formula of earlier names.
   sum(X, n) and mean(X, n): n new draws of X, a name or any expression. An uncertain input may end with ", moves with a 0.8": the correlation of the two bell curves behind the inputs (for lognormal inputs, of their logs). "b moves with a 0.8" on its own line says the same. An input may move with several: ", moves with a 0.7, moves with b -0.8". It is then independent of all other inputs above it, once those it moves with are known; that gives every pair that is not written its correlation (see bind). */
const NUM = String.raw`([-+]?(?:\d[\d,]*\.?\d*|\.\d+)(?:e[-+]?\d+)?)\s*(%?)`, FIXED = new RegExp(`^${NUM}$`, 'i'), SPREAD = new RegExp(`^${NUM}\\s*±\\s*${NUM}(\\s*points?)?$`, 'i'), RANGE = new RegExp(`^${NUM}\\s*to\\s*${NUM}$`, 'i'), BETA = new RegExp(`^beta\\s*\\(\\s*${NUM}\\s*,\\s*${NUM}\\s*\\)$`, 'i'), WITH = /[,\s]\s*moves with\s+(\S+)\s+([-+]?(?:\d+\.?\d*|\.\d+))\s*$/iu, NAME = /^[\p{L}_][\p{L}\p{N}_]*$/u, TIE = /^([\p{L}_][\p{L}\p{N}_]*)\s+moves with\b\s*([\p{L}_][\p{L}\p{N}_]*)?[\s,=]*(.*)$/iu;
const TAKEN = new Set('sum mean pi beta to with sin cos tan asin acos atan sinh cosh tanh asinh acosh atanh exp ln log log10 log2 sqrt cbrt abs floor ceil round factorial sign step erf max min mod atan2 hypot pow'.split(' '));
const amount = (t, p) => { if (/,/.test(t) && !/^[-+]?[1-9]\d{0,2}(,\d{3})+(\.\d*)?(e|$)/i.test(t)) throw new Error(/^[-+]?\d+,\d+$/.test(t) ? `Use a point for decimals: ${t.replace(',', '.')}` : `${t}: a comma is for thousands only, like 1,200`); return +t.replace(/,/g, '') / (p ? 100 : 1); };
/* 1.250,5 and 1.250.000, as much of Europe writes them, anywhere in a line: never read as a product or as two numbers. */
const DOTS = /(?<![\p{L}\p{N}_.,])\d{1,3}(?:(?:\.\d{3})+,\d+|(?:\.\d{3}){2,})(?![\d.,])/u, TWICE = /(?<![\p{L}\p{N}_])\d*\.\d*\.[\d.]*/u;
function input(rhs, row) {
  let m; const bad = t => { throw new Error(t); };
  if ((m = DOTS.exec(rhs)) && !/\(/.test(rhs.slice(0, m.index))) bad(`Use a point for decimals and none for thousands: ${m[0].replace(/\./g, '').replace(',', '.')}`); if ((m = TWICE.exec(rhs))) bad(`${m[0]} has more than one decimal point`);
  if ((m = FIXED.exec(rhs))) return { ...row, dist: 'fixed', a: amount(m[1], m[2]), b: 0, share: !!m[2] };
  if ((m = SPREAD.exec(rhs))) { const a = amount(m[1], m[2]), b = amount(m[3], m[4] || m[5]), t = `${row.name}: `; if (b < 0) bad(t + 'a spread cannot be negative'); if (m[5] && !m[2]) bad(t + 'points go with a percentage, like 30% ± 5 points'); if (m[2] && !m[4] && !m[5]) bad(t + 'write the spread in points, like 30% ± 5 points');
    if (m[2]) { if (!(a > 0 && a < 1)) bad(t + 'a proportion lies between 0% and 100%'); if (b * b >= a * (1 - a)) bad(t + 'this spread is too wide for a proportion'); return { ...row, dist: b ? 'beta' : 'fixed', a, b, share: true }; }
    if (m[4]) { if (!a) bad(t + '0 ± a percentage has no spread; give an SD'); return { ...row, dist: b ? 'log' : 'fixed', kind2: 'log', a, b }; } return { ...row, dist: b ? 'normal' : 'fixed', a, b }; }
  if ((m = RANGE.exec(rhs))) { if (m[4] && !m[2]) bad(`${row.name}: write % on both, like ${m[1]}% to ${m[3]}%`); const x = amount(m[1], m[2]), y = amount(m[3], m[4] || m[2]); if (!(y > x)) bad(`${row.name}: the second number must be larger`); return { ...row, dist: 'uniform', a: (x + y) / 2, b: (y - x) / 2, share: !!m[4] }; }
  if ((m = BETA.exec(rhs))) { const x = amount(m[1]), y = amount(m[3]); if (!(x > 0 && y > 0)) bad(`${row.name}: both numbers in beta must be above 0`); return { ...row, dist: 'beta', a: x / (x + y), b: Math.sqrt(x * y / (x + y + 1)) / (x + y), share: true }; }
  return null;
}
const names = t => t[0] === 'v' ? [t[1]] : t[0] === 'agg' ? [t[2], ...names(t[3].t)] : t.slice(1).filter(q => q && typeof q !== 'string' && q.t).flatMap(q => names(q.t));
function parse(text) {
  const raw = String(text).replace(/\+\s*\/\s*-|\+-/g, '±').split(/\n|;/), rows = [], pairs = [], by = new Map(), left = raw.map(l => /^\s*([^=]*?)\s*=/.exec(l)?.[1] || ''), fail = (i, m) => { throw Object.assign(new Error(m), { line: i }); };
  /* What a line rests on, and whether the number of parts of its sums is certain. */
  const settle = q => { const t = q.tree.tree.t; q.uses = [...new Set(names(t))].filter(u => by.has(u)); for (const [k, x, many] of agg(t)) if (trail(many.t, by).some(y => by.get(y).loose)) throw new Error(`How many must be certain in ${k}(${by.get(x).says || x}, …)`); if (q.uses.some(u => by.get(u).loose)) q.loose = true; };
  raw.forEach((l, i) => {
    l = l.replace(/#.*$/, '').trim(); if (!l) return; const tie = TIE.exec(l.replace(/[−–](?=\s*[\d.])/g, '-')); if (tie) return void pairs.push([i, tie]); const at = l.indexOf('='); if (at < 0) fail(i, 'Write name = something'); const name = l.slice(0, at).trim(); let rhs = l.slice(at + 1).trim().replace(/[−–](?=\s*[\d.])/g, '-');
    if (/^[\p{L}_][\p{L}\p{N}_]*[\s-]+[\p{L}\p{N}_ -]*$/u.test(name)) fail(i, `Use _ in names: ${name.replace(/[\s-]+/g, '_')}`); if (!NAME.test(name)) fail(i, name ? `"${name}" can't be a name` : 'The name is missing before ='); if (TAKEN.has(name)) fail(i, `"${name}" already means something here; pick another name`); if (by.has(name)) fail(i, `${name} is defined twice`); if (!rhs) fail(i, `${name} has no value yet`);
    const row = { name, at: i }; let q; try {
      const T = []; for (let m; (m = WITH.exec(rhs)); rhs = rhs.slice(0, m.index).trim()) T.unshift(m); if (/[\s,]moves with\b/i.test(rhs)) throw new Error('Say how closely, from -1 to 1, like: moves with a 0.5'); q = input(rhs, row);
      for (const m of T) { const r = +m[2], to = by.get(m[1]); if (!q || q.dist === 'fixed') throw new Error(`Only an uncertain input can move with another`); if (!to || to.tree || to.dist === 'fixed') throw new Error(`${name} can only move with an uncertain input above it`); if (Math.abs(r) > 1) throw new Error('How closely two inputs move together goes from -1 to 1'); if (q.ties?.some(t => t.to === m[1])) throw new Error(`${name} already moves with ${m[1]}`); (q.ties ||= []).push({ to: m[1], r, at: i }); }
      if (!q) { if (/\blog\s*\(/.test(rhs)) { rhs = rhs.replace(/\blog(?=\s*\()/g, 'ln'); rows.log = true; } const unit = /^[-+]?[\d.,]+\s*(?!(?:to|e)\b)([\p{L}µ°][\p{L}\d\/²³·^]*)\s*(?:$|±|to\b)|(?:±|\bto\b)\s*[\d.,]+\s*(?!points?\b)([\p{L}µ°][\p{L}\d\/²³·^]*)\s*$/u.exec(rhs); if (unit && /±|\bto\b/.test(rhs)) throw new Error(`Leave the unit out: ${unit[1] || unit[2]}`); if (/±/.test(rhs) || /^\S+\s+to\s+\S+$/.test(rhs)) throw new Error('Give each uncertain number its own line, like a = 10 ± 1'); q = { ...row, tree: equation(rhs, [...by.keys()].filter(k => !by.get(k).part), /^$/, what => { const h = { name: `part ${by.size}`, part: true, says: what.s, at: i, tree: { tree: what }, text: what.s }; settle(h); rows.push(h); by.set(h.name, h); return h.name; }), text: rhs }; settle(q); }
    } catch (e) { const w = e.word; if (w === name) fail(i, `${name} uses itself`); if (w && left.includes(w)) { const j = left.indexOf(w), other = raw[j].slice(raw[j].indexOf('=') + 1); fail(i, new RegExp(`(?<![\\p{L}\\p{N}_])${name}(?![\\p{L}\\p{N}_])`, 'u').test(other) ? `${name} and ${w} depend on each other` : `${w} must be on a line above ${name}`); } if (w) fail(i, `${w} is not defined yet: add a line ${w} = …`); fail(i, e.message); }
    if (!q.tree && q.dist !== 'fixed') q.loose = true; rows.push(q); by.set(name, q);
  });
  if (!rows.length) fail(0, 'Write a line such as a = 10 ± 1');
  /* "a moves with b 0.5" on a line of its own, wherever it stands: the lower of the two inputs carries it. */
  for (const [i, [, x, y, n]] of pairs) { for (const k of [x, y]) if (k && !by.has(k)) fail(i, `${k} is not defined yet: add a line ${k} = …`); if (!y || !/^[-+]?(\d+\.?\d*|\.\d+)$/.test(n)) fail(i, `Say with what and how closely, from -1 to 1, like ${x} moves with ${y || 'b'} 0.5`); if (x === y) fail(i, `${x} cannot move with itself`); for (const k of [x, y]) if (by.get(k).tree || by.get(k).dist === 'fixed') fail(i, `Only uncertain inputs can move together, and ${k} is ${by.get(k).tree ? 'worked out from others' : 'fixed'}`); if (Math.abs(n) > 1) fail(i, 'How closely two inputs move together goes from -1 to 1');
    const [up, low] = rows.indexOf(by.get(x)) < rows.indexOf(by.get(y)) ? [x, y] : [y, x], q = by.get(low); if (q.ties?.some(t => t.to === up)) fail(i, `${low} already moves with ${up}`); (q.ties ||= []).push({ to: up, r: +n, at: i }); }
  bind(rows, by, fail);
  return { rows, by, log: rows.log, names: rows.filter(r => !r.part).map(r => r.name), inputs: rows.filter(r => !r.tree), lines: rows.filter(r => r.tree && !r.part) };
}
/* What the ties mean, as the makings of each bell curve: z = w1 z(first) + w2 z(second) + ... + own * a fresh draw. One tie keeps its own number as the weight. With several the weights are those of a regression on the inputs it moves with, so every written pair has exactly its correlation, and the pairs not written follow: an input tied to one other has the product along the chain, two that nothing joins have none.
   Each input is a row over independent draws; the inputs it moves with are taken one by one, which also says how far the next number can still go. */
function bind(rows, by, fail = (i, m) => { throw new Error(m); }) {
  const L = new Map(), dot = (a, b) => { let t = 0; for (const [k, v] of a) if (b.has(k)) t += v * b.get(k); return t; }, plus = (a, f, b) => { const o = new Map(a); for (const [k, v] of b) o.set(k, (o.get(k) || 0) + f * v); return o; };
  for (const q of rows) { if (q.tree || q.dist === 'fixed') continue; const T = q.ties; if (!T?.length) { L.set(q.name, new Map([[q.name, 1]])); continue; }
    const base = []; let left = 1, me = new Map(); for (const t of T) {
      /* the part of this partner that the earlier ones do not cover, taken out twice against rounding */
      const l = L.get(t.to); let u = l, c = base.map(() => 0); for (let pass = 0; pass < 2; pass++) base.forEach((b, i) => { const f = dot(u, b.u); c[i] += f; u = plus(u, -f, b.u); }); const own = Math.sqrt(Math.max(0, dot(u, u))), known = base.reduce((a, b, i) => a + c[i] * b.x, 0), free = own > 1e-9 ? own * Math.sqrt(left) : 0;
      if (Math.abs(t.r - known) > free + 1e-9) { const lo = Math.max(-1, known - free), hi = Math.min(1, known + free), n = (x, up) => { const v = (up ? Math.ceil(x * 100 - 1e-7) : Math.floor(x * 100 + 1e-7)) / 100; return String(v || 0).replace('-', '−'); }, before = base.map(b => b.to), a = n(lo, true), b = n(hi, false); fail(t.at, `${q.name} cannot move with ${t.to} ${String(t.r).replace('-', '−')}: with its tie to ${both(before)}, ${hi - lo < .02 || a === b ? `only ${String(+known.toPrecision(6)).replace('-', '−')} is possible` : `${a} to ${b} is possible`}`); }
      if (own <= 1e-9) { base.push({ to: t.to, u: new Map(), c, own: 0, x: 0 }); continue; } const x = clamp((t.r - known) / own, -Math.sqrt(left), Math.sqrt(left)), e = new Map([...u].map(([k, v]) => [k, v / own])); base.push({ to: t.to, u: e, c, own, x }); left = Math.max(0, left - x * x); me = plus(me, x, e); }
    if (T.length === 1) { q.w = [T[0].r]; q.own = Math.sqrt(1 - T[0].r * T[0].r); } else { const w = base.map(() => 0); for (let i = base.length - 1; i >= 0; i--) if (base[i].own) { let v = base[i].x; for (let j = i + 1; j < base.length; j++) v -= base[j].c[i] * w[j]; w[i] = v / base[i].own; } q.w = w; if (left < 1e-15) left = 0; q.own = Math.sqrt(left); }
    if (q.own) me = plus(me, 1, new Map([[q.name, q.own]])); L.set(q.name, me); }
  return L;
}
const agg = t => !Array.isArray(t) ? [] : t[0] === 'agg' ? [[t[1], t[2], t[3]]] : t.slice(1).filter(q => q?.t).flatMap(q => agg(q.t));
/* Every name something rests on, itself included for a name. */
const trail = (t, by, seen = new Set()) => { for (const n of names(t)) if (by.has(n) && !seen.has(n)) { seen.add(n); const r = by.get(n); for (const t of r.ties || []) trail(['v', t.to], by, seen); if (r.tree) trail(r.tree.tree.t, by, seen); } return [...seen]; };

/* A sum or mean whose parts rest on two or more uncertain inputs draws all of them anew. One that was meant to be shared, such as a calibration factor, belongs in front: for r*X, X/r, r + X or exp(r)*X the line that does it is given, for an input that is a part by itself. */
function anew(R, rows = R.rows) {
  const out = new Map(), txt = q => q.s.replace(/·/g, '*'), flat = (q, up, low) => { const t = q.t, hit = t[0] === up || t[0] === low; return hit ? [...flat(t[1], up, low), ...(t[0] === up ? flat(t[2], up, low) : [[t[2], true]])] : [[q, false]]; }, wrap = (q, min) => ({ '+': 1, '-': 1, '*': 2, '/': 2, neg: 1 }[q.t[0]] || 9) < min ? `(${txt(q)})` : txt(q);
  for (const row of rows) if (row.tree) for (const [kind, x, many] of agg(row.tree.tree.t)) {
    const X = R.by.get(x), L = plan(R, x).all.map(q => q.name), n = txt(many), key = `${kind}(${X.says ? X.says.replace(/·/g, '*') : x}, ${n})`; if (L.length < 2 || out.has(key)) continue; let one = null; const q = X.tree?.tree;
    const only = f => { const l = [...new Set(names(f.t))].filter(o => trail(['v', o], R.by).some(e => L.includes(e))); return l.length === 1 && L.includes(l[0]) && !agg(f.t).length ? l[0] : ''; }, alone = ([f]) => { const k = only(f); return !!k && !R.by.get(k).ties && !R.inputs.some(o => o.ties?.some(t => t.to === k)) && names(q.t).filter(o => o === k).length === 1 && !trail(q.t, R.by).some(o => R.by.get(o).tree && trail(R.by.get(o).tree.tree.t, R.by).includes(k)); };
    /* of two that could be the shared one, the less uncertain: that is what a calibration is */
    const wide = ([f], min) => { const k = only(f), { dist, a, b } = R.by.get(k), sd = dist === 'uniform' ? b / Math.sqrt(3) : dist === 'log' ? b * Math.abs(a) : b; if (f.t[0] === 'v') return min > 1 ? sd / Math.abs(a) : sd; try { const [y0, y1] = along(plan(parse(`${write(R)}\nq_ = ${txt(f)}`), 'q_'), k, [a, a + sd]), d = Math.abs(y1 - y0) / (min > 1 ? Math.abs(y0) : 1); return Number.isFinite(d) ? d : Infinity; } catch { return Infinity; } };
    if (q) for (const [up, low, min] of [['*', '/', 2], ['+', '-', 1]]) {
      const F = flat(q, up, low), pick = F.length < 2 ? null : F.filter(alone).sort((a, b) => wide(a, min) - wide(b, min))[0]; if (!pick) continue; const rest = F.filter(o => o !== pick), k = wrap(pick[0], 3), a = rest.findIndex(o => !o[1]), many1 = kind === 'mean' ? k : `${/^[\w.]+$/.test(n) ? n : `(${n})`}*${k}`;
      const text = rest.length === 1 && !a ? txt(rest[0][0]) : (a < 0 && min > 1 ? ['1', ...rest] : a < 0 ? rest : [rest[a], ...rest.filter((_, j) => j !== a)]).map((o, j) => o === '1' ? o : (j ? (o[1] && !(a < 0 && min < 2)) ? low : up : '') + (rest.length === 1 && min < 2 ? txt(o[0]) : wrap(o[0], min + (j ? 1 : 0)))).join(''), S = `${kind}(${text}, ${n})`;
      one = { name: only(pick[0]), text: min > 1 ? pick[1] ? `${S}/${k}` : `${k}*${S}` : a < 0 ? `${many1} - ${S}` : `${S} ${pick[1] ? '-' : '+'} ${many1}` }; break; }
    out.set(key, { key, names: L, times: `${n} times`, one }); }
  return [...out.values()];
}
const both = L => L.length < 3 ? L.join(' and ') : L.slice(0, -1).join(', ') + ' and ' + L.at(-1);
const says1 = q => q.one ? `${q.one.name} is drawn anew ${q.times}; for one shared ${q.one.name} write ${q.one.text}` : `${both(q.names)} are drawn anew ${q.times}`;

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
  const need = (name, seen = new Set()) => { if (seen.has(name)) return seen; const r = R.by.get(name); for (const t of r.ties || []) need(t.to, seen); if (r.tree) { const walk = t => { if (t[0] === 'v') { if (R.by.has(t[1])) need(t[1], seen); } else if (t[0] === 'agg') walk(t[3].t); else t.slice(1).forEach(q => q?.t && walk(q.t)); }; walk(r.tree.tree.t); } seen.add(name); return seen; };
  const make = name => { const s = need(name), rows = R.rows.filter(r => s.has(r.name)), parts = new Map(); let cost = 1; for (const r of rows) if (r.tree) for (const [, x] of agg(r.tree.tree.t)) if (!parts.has(x)) parts.set(x, make(x)); return { name, R0: R.by, rows, loose: rows.filter(r => !r.tree && r.dist !== 'fixed'), parts }; };
  const P = make(answer), all = new Set(), gather = p => { p.loose.forEach(r => all.add(r.name)); p.parts.forEach(gather); }; gather(P); P.all = R.inputs.filter(r => all.has(r.name)); P.answer = answer; P.R = R; P.nested = P.parts.size > 0; return P;
}
/* Works the rows out for n runs. zs(row) gives each uncertain input its bell curve; part(k) gives the k-th part of a sum its own. A generator, so that long sums can pause. */
function* solve(P, n, zs, tag, watch, over = null, env = Object.create(null)) {
  for (const r of P.rows) { env[r.name] = over && own(over, r.name) ? over[r.name] : r.tree ? yield* branch(r.tree.tree.t, r.name) : r.dist === 'fixed' ? r.a : place(r, zs(r, tag), n); if (n > 2000 && (r.tree || r.dist !== 'fixed')) yield n; } return env[P.name];
  function* branch(t, row) {
    const k = t[0]; if (k === 'n') return t[1]; if (k === 'v') return own(env, t[1]) ? env[t[1]] : t[1] === 'pi' ? Math.PI : Math.E; if (k === 'neg') return two('*', yield* branch(t[1].t, row), -1, n);
    if (k === 'agg') { const many = yield* branch(t[3].t, row), Q = P.parts.get(t[2]); if (!(many >= 1 && many <= MOST && Number.isInteger(many))) throw new Error(`${t[1]}(${t[2]}, …) needs a whole number from 1 to ${MOST.toLocaleString('en-US')}`.replace(t[2], P.R0?.get(t[2])?.says || t[2])); let s = 0; if (zs.still) s = two('*', yield* solve(Q, n, zs, tag, null), many, n); else if (!Q.loose.length && !Q.parts.size) s = two('*', yield* solve(Q, n, zs, tag, null), many, n); else for (let i = 0; i < many; i++) { s = two('+', s, yield* solve(Q, n, zs, `${tag}/${row}.${t[2]}.${i}`, watch), n); yield n; } return t[1] === 'mean' ? two('/', s, many, n) : s; }
    if (k === 'f') { const f = FN[t[1]], a = []; for (const q of t.slice(2)) a.push(yield* branch(q.t, row)); if (a.every(q => typeof q === 'number')) return f(...a); const o = new Float64Array(n); if (a.length === 1) { const x = a[0]; for (let i = 0; i < n; i++) o[i] = f(x[i]); } else for (let i = 0; i < n; i++) o[i] = f(...a.map(q => typeof q === 'number' ? q : q[i])); return o; }
    const a = yield* branch(t[1].t, row), b = yield* branch(t[2].t, row); if (k === '/' && watch && typeof b !== 'number') watch(row + JSON.stringify(t[2].s), b); return two(k, a, b, n);
  }
}
const FN = window.TraceSims.FN, all = g => { let r = g.next(); while (!r.done) r = g.next(); return r.value; };
/* With the inputs' own bell curves independent, each tie mixes in its partner's. */
const joint = (P, draw) => { const get = (r, tag, seen) => { const k = r.name + '|' + tag; if (seen.has(k)) return seen.get(k); let z = draw(r, tag); if (r.ties) { const O = r.ties.map(t => get(P.R.by.get(t.to), tag, seen)), s = r.own, m = new Float64Array(z.length); if (O.length === 1) { const o = O[0], c = r.w[0]; for (let i = 0; i < z.length; i++) m[i] = c * o[i] + s * z[i]; } else { for (let i = 0; i < z.length; i++) m[i] = s * z[i]; O.forEach((o, k) => { const c = r.w[k]; for (let i = 0; i < z.length; i++) m[i] += c * o[i]; }); } z = m; } seen.set(k, z); return z; }; let seen = new Map(), last; return (r, tag) => { if (tag !== last) { last = tag; if (seen.size > 40) seen = new Map(); } return get(r, tag, seen); }; };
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
      const ok = y.filter(Number.isFinite); this.n += size; this.bad += size - ok.length; yield size; ok.sort(); yield size; let m = 0, v = 0, r = 0; for (const x of ok) m += x; m /= ok.length; /* what adding many large numbers rounded away */ for (const x of ok) r += x - m; m += r / ok.length; for (const x of ok) v += (x - m) ** 2;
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
    return this.sum = { n: this.n, ok: N, bad: this.bad / this.n, lo: q[0], median: q[1], hi: q[2], mean, sd, w: wide / 3.92 || sd, unstable: loose, se: { lo: se[0], median: se[1], hi: se[2], mean: seM, sd: seS } };
  }
  /* The share of runs above x, and how far it can be off. */
  above(x) { const N = this.sorted.length, p = 1 - under(this.sorted, x) / N; return { p, n: N, se: Math.sqrt(Math.max(p * (1 - p), 1 / N) / N) }; }
}
/* How many decimals a number gets, everywhere a result is written. Three significant digits; more when the result is known better than that, down to two digits of its spread w; never smaller than the 95% error of the runs themselves. Without any spread (w = 0) as many of six digits as are not zero. */
const figs = x => x ? +x.toExponential().replace(/^-?(\d)\.?(\d*)e.*$/, (_, a, b) => 1 + b.length) : 1, order = x => Math.floor(Math.log10(Math.abs(x)) + 1e-12);
const places = (x, se = 0, w) => { const a = Math.abs(x); if (!a || !Number.isFinite(a)) return 0; const e = order(a); let d = 2 - e; if (w > 1e-12 * a) d = Math.max(d, Math.min(1 - order(w), 13 - e)); else if (w != null) d = Math.max(d, figs(+a.toPrecision(6)) - 1 - e); if (se > 0) d = Math.min(d, Math.max(-e, Math.floor(-Math.log10(2 * se) + 1e-9))); return d; };
const UP = '⁰¹²³⁴⁵⁶⁷⁸⁹', /* a number the runs cannot tell from zero is written as zero */ show = (x, se = 0, w, plain) => { if (x === 0 || Math.abs(x) < 2 * se) return '0'; if (!Number.isFinite(x)) return x > 0 ? '∞' : x < 0 ? '−∞' : 'undefined'; let d = places(x, se, w), a = Math.abs(x), y = +(Math.round(a * 10 ** d) / 10 ** d).toPrecision(15); if (y && order(y) > order(a)) d = Math.min(d, places(y, se, w)); const sign = x < 0 ? '−' : ''; if (a < 1e-3 || a >= (plain === false ? 1e5 : plain || d >= 0 ? 1e9 : 1e6)) { const e = order(y || a), m = y / 10 ** e; return `${sign}${m.toFixed(clamp(d + e, 0, 14))} × 10${[...String(e)].map(c => c === '-' ? '⁻' : UP[c]).join('')}`; } return sign + (d > 0 ? y.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }) : (Math.round(y * 10 ** d) / 10 ** d).toLocaleString('en-US')); };
/* Numbers from a million on that stand together are written in one form, which the middle one decides: in full where it has more than four digits, otherwise with a power of ten. Below a hundred thousand it does not matter (undefined). */
const inFull = S => { const m = Math.abs(S?.median); return !(m >= 1e5 && m < 1e9) ? undefined : m < 1e6 || order(m) + 1 + places(m, S.se.median, S.w) > 4; };
/* One number of a result, such as tell(stats, 'median'), or a value without spread. */
const tell = (S, k) => typeof S === 'number' ? show(S, 0, 0, Math.abs(S) >= 1e6 ? figs(+S.toPrecision(6)) > 4 : undefined) : k === 'sd' ? show(S.sd, S.se.sd, undefined, inFull(S)) : show(S[k], S.se[k], S.w, inFull(S));
/* A number someone set keeps every digit it was set with. */
const asSet = (v, S) => { const x = +(+v).toPrecision(12), a = Math.abs(x), sign = x < 0 ? '−' : '', full = inFull(S); if (!a || a >= 1e-3 && a < (full === false ? 1e5 : full || figs(a) > 4 ? 1e9 : 1e6) || !Number.isFinite(a)) return sign + a.toLocaleString('en-US', { maximumFractionDigits: 15 }); const [m, e] = a.toExponential(Math.max(2, figs(a) - 1)).split('e'); return `${sign}${m} × 10${[...e.replace('+', '')].map(c => c === '-' ? '⁻' : UP[c]).join('')}`; };
/* Where the limit stands at first: a round number a little above the middle, and never on it. */
const beside = S => { const up = S.hi - S.median, gap = up || S.lo - S.median; if (!gap) return S.median; const x = S.median + .4 * gap, d = Math.max(x ? 1 - order(x) : 0, -order(gap / 2)); return +(Math.round(x * 10 ** d) / 10 ** d).toPrecision(12); };
const chance = ({ p, n, se }) => { const few = 100 * 3 / n; if (!p) { /* a bound, so one digit, rounded up */ const u = 10 ** order(few); return `under ${+(Math.ceil(few / u - 1e-9) * u).toPrecision(1)}%`; } if (p === 1) return `over ${(100 - few).toFixed(3).replace(/0+$/, '')}%`; const x = 100 * p, d = clamp(Math.min(places(x, 100 * se), places(Math.min(x, 100 - x), 100 * se)), 0, 3); return x.toFixed(d) + '%'; };

/* ---------- which input drives the spread ---------- */
/* Shapley effects on the rank of the answer: an input's share is what its spread adds, averaged over every order in which the inputs could be fixed. The shares add up to 100% also when inputs move together or act through each other, and ranks keep a few extreme runs from deciding.
   Each order is walked from no input redrawn to all of them. A redrawn input follows from those kept by their correlation: x' = w + C (x - w), with w a second full draw. */
class Rank {
  constructor(work, { seed = 1, runs = RANKED, size = 500 } = {}) { Object.assign(this, { work, P: work.P, seed, runs, size, n: 0, done: false }); this.sum = new Map(work.P.all.map(r => [r.name, 0])); this.go = this.steps(); }
  *steps() {
    const { P, seed, size } = this, L = P.all, d = L.length, s = this.work.sorted, N = s.length; if (d < 2 || !N || s[0] === s[N - 1]) { this.done = true; return; }
    const all = P.R.inputs.some(r => r.ties?.length > 1) && bind(P.R.rows, P.R.by), C = L.map((a, i) => L.map((b, j) => i === j ? 1 : all ? pair(all, a.name, b.name) : tied(P.R, a, b))), linked = C.map(r => r.map((c, j) => c ? j : -1).filter(j => j >= 0)), idx = new Map(L.map((r, i) => [r.name, i])), score = y => { const o = new Float64Array(size); for (let i = 0; i < size; i++) { const x = typeof y === 'number' ? y : y[i]; o[i] = Number.isFinite(x) ? under(s, x) / N : NaN; } return o; };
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
/* Correlation of two inputs: from the makings of both, or along the chain where every input has one tie at most. */
const pair = (L, a, b) => { let t = 0; const B = L.get(b); for (const [k, v] of L.get(a)) if (B.has(k)) t += v * B.get(k); return Math.abs(t) < 1e-14 ? 0 : t; };
function tied(R, a, b) { const up = r => { const o = [[r.name, 1]]; while (r.ties) { const [t] = r.ties; o.push([t.to, o.at(-1)[1] * t.r]); r = R.by.get(t.to); } return o; }, A = up(a), B = new Map(up(b)); const m = A.find(([k]) => B.has(k)); return m ? m[1] * B.get(m[0]) : 0; }
function solveSmall(A, b) { const n = b.length, M = A.map((r, i) => [...r, b[i]]); for (let i = 0; i < n; i++) { let p = i; for (let j = i + 1; j < n; j++) if (Math.abs(M[j][i]) > Math.abs(M[p][i])) p = j; [M[i], M[p]] = [M[p], M[i]]; if (Math.abs(M[i][i]) < 1e-13) { M[i][i] = 1; M[i][n] = 0; for (let k = i + 1; k < n; k++) M[i][k] = 0; continue; } for (let j = 0; j < n; j++) if (j !== i) { const f = M[j][i] / M[i][i]; for (let k = i; k <= n; k++) M[j][k] -= f * M[i][k]; } } return M.map((r, i) => r[n] / r[i]); }

/* ---------- the recipe as text again, and as scripts ---------- */
const SHAPE = { fixed: 'fixed', normal: 'normal, SD', log: 'lognormal, typical value and CV', uniform: 'uniform', beta: 'beta, mean and SD' };
const plainNum = x => String(+x.toPrecision(14)), side = q => { const p = q.share ? 100 : 1, u = q.share ? '%' : '', a = plainNum(q.a * p) + u; return (q.dist === 'fixed' ? a : q.dist === 'normal' ? `${a} ± ${plainNum(q.b)}` : q.dist === 'log' ? `${a} ± ${plainNum(100 * q.b)}%` : q.dist === 'beta' ? `${a} ± ${plainNum(100 * q.b)} points` : `${plainNum((q.a - q.b) * p)}${u} to ${plainNum((q.a + q.b) * p)}${u}`) + (q.ties || []).map(t => `, moves with ${t.to} ${t.r}`).join(''); };
const write = R => R.rows.filter(q => !q.part).map(q => `${q.name} = ${q.tree ? q.text : side(q)}`).join('\n');
const PYF = { asin: 'arcsin', acos: 'arccos', atan: 'arctan', asinh: 'arcsinh', acosh: 'arccosh', atanh: 'arctanh', ln: 'log', atan2: 'arctan2', round: x => `np.floor(${x} + 0.5)`, factorial: x => `special.gamma(${x} + 1)`, erf: x => `special.erf(${x})`, step: x => `(${x} >= 0) * 1.0`, mod: 'mod', max: (...a) => a.reduce((x, y) => `np.maximum(${x}, ${y})`), min: (...a) => a.reduce((x, y) => `np.minimum(${x}, ${y})`), hypot: 'hypot' };
const RF = { ln: 'log', ceil: 'ceiling', cbrt: x => `(sign(${x}) * abs(${x})^(1/3))`, round: x => `floor(${x} + 0.5)`, factorial: x => `gamma(${x} + 1)`, erf: x => `(2 * pnorm(${x} * sqrt(2)) - 1)`, step: x => `(${x} >= 0)`, mod: (a, b) => `((${a}) %% (${b}))`, max: 'pmax', min: 'pmin', hypot: (a, b) => `sqrt((${a})^2 + (${b})^2)` };
const WORDS = { py: new Set('and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield None True False np rng runs stats special range sum print ok median low high z q'.split(' ')), r: new Set('if else repeat while function for next break in TRUE FALSE NULL Inf NaN NA runs q ok set.seed replicate Reduce'.split(' ')) };
/* The same recipe for NumPy or R, with the language's own generator. Inputs are drawn once and shared by every line; each part of a sum calls a function that draws its own. */
/* The digits of the longest number in an answer; a script prints as many, and 9 at least. */
const longest = a => Math.max(9, ...[...a.slice(0, 3).join(' ').replace(/,(?=\d{3})/g, '').replace(/ × 10[⁻⁰¹²³⁴⁵⁶⁷⁸⁹]+/g, '').matchAll(/\d+(?:\.\d+)?/g)].map(m => m[0].replace('.', '').replace(/^0+/, '').length));
function script(P, lang, digits = 9) {
  const py = lang === 'py', R = P.R, safe = n => { let t = n.replace(' ', '_'); if (!py && /^_/.test(t)) t = 'x' + t; while (WORDS[lang].has(t) || (t !== n && R.by.has(t))) t += '_'; return t; }, set = py ? ' = ' : ' <- ', LEVEL = { '+': 1, '-': 1, '*': 2, '/': 2, neg: 3, '^': 4 }, num = x => { const t = String(x); return !py ? t : t; };
  const put = (q, l) => { const t = q.t, s = out(t), p = LEVEL[t[0]] || 9; return p < l ? `(${s})` : s; }, out = t => { const k = t[0]; if (k === 'n') return num(t[1]); if (k === 'v') return R.by.has(t[1]) ? safe(t[1]) : t[1] === 'pi' ? py ? 'np.pi' : 'pi' : py ? 'np.e' : 'exp(1)'; if (k === 'neg') return '-' + put(t[1], 4); if (k === '^') return `${put(t[1], 5)}${py ? ' ** ' : '^'}${put(t[2], 4)}`;
    if (k === 'agg') { const n = out(t[3].t), f = `new_${safe(t[2])}()`; return py ? t[1] === 'sum' ? `total(new_${safe(t[2])}, ${n})` : `total(new_${safe(t[2])}, ${n}) / ${put(t[3], 3)}` : t[1] === 'sum' ? `total(new_${safe(t[2])}, ${n})` : `total(new_${safe(t[2])}, ${n}) / ${put(t[3], 3)}`; }
    if (k === 'f') { const M = py ? PYF : RF, f = M[t[1]] ?? t[1], a = t.slice(2).map(q => typeof f === 'function' ? put(q, 5) : out(q.t)); return typeof f === 'function' ? f(...a) : `${py ? 'np.' : ''}${f}(${a.join(', ')})`; } return `${put(t[1], LEVEL[k])} ${k} ${put(t[2], LEVEL[k] + 1)}`; };
  const g = plainNum, sd = b => plainNum(Math.sqrt(Math.log1p(b * b))), lines = Q => { const tieds = new Set(Q.rows.filter(r => r.ties).flatMap(r => [r.name, ...r.ties.map(t => t.to)])); return Q.rows.flatMap(r => { const n = safe(r.name), { a, b } = r, c = `  # ${side(r).replace(/, moves.*/, '')} (${SHAPE[r.dist]})`; if (r.tree) return [n + set + out(r.tree.tree.t)]; if (r.dist === 'fixed') return [n + set + g(a)]; const k = a * (1 - a) / (b * b) - 1, A = g(a * k), B = g((1 - a) * k), s = `sqrt(log(1 + ${g(b)}^2))`, S = `np.sqrt(np.log(1 + ${g(b)}**2))`;
      if (tieds.has(r.name)) { const z = `z_${n}`, d = py ? 'rng.standard_normal(runs)' : 'rnorm(runs)'; const T = r.ties, first = !T ? z + set + d : T.length === 1 ? `${z}${set}${T[0].r} * z_${safe(T[0].to)} + ${py ? 'np.' : ''}sqrt(1 - ${py ? `(${T[0].r})**` : `(${T[0].r})^`}2) * ${d}  # moves with ${T[0].to}` : `${z}${set}${T.map((t, i) => `${r.w[i]} * z_${safe(t.to)}`).join(' + ')} + ${r.own} * ${d}  # moves with ${T.map(t => `${t.to} ${t.r}`).join(' and ')}`, u = py ? `stats.norm.cdf(${z})` : `pnorm(${z})`; return [first, n + set + ({ normal: `${g(a)} + ${g(b)} * ${z}`, log: `${g(a)} * ${py ? 'np.' : ''}exp(${py ? S : s} * ${z})`, uniform: `${g(a - b)} + ${g(2 * b)} * ${u}`, beta: py ? `stats.beta.ppf(${u}, ${A}, ${B})` : `qbeta(${u}, ${A}, ${B})` })[r.dist] + c]; }
      return [n + set + (py ? { normal: `rng.normal(${g(a)}, ${g(b)}, runs)`, log: `${g(a)} * np.exp(${S} * rng.standard_normal(runs))`, uniform: `rng.uniform(${g(a - b)}, ${g(a + b)}, runs)`, beta: `rng.beta(${A}, ${B}, runs)` } : { normal: `rnorm(runs, ${g(a)}, ${g(b)})`, log: `${g(a)} * exp(${s} * rnorm(runs))`, uniform: `runif(runs, ${g(a - b)}, ${g(a + b)})`, beta: `rbeta(runs, ${A}, ${B})` })[r.dist] + c]; }); };
  const parts = new Map(), gather = Q => Q.parts.forEach((q, k) => { gather(q); parts.set(k, q); }); gather(P); const a = safe(P.answer), body = lines(P), text = [...parts.values()].flatMap(lines).concat(body).join('\n');
  if (!P.all.length) return py ? `import numpy as np\n${/special\./.test(text) ? 'from scipy import special\n' : ''}\n${body.join('\n')}\nprint("${P.answer}", ${a})\n` : `${body.join('\n')}\ncat("${P.answer}", ${a}, "\\n")\n`;
  const rule = implied(P), note = rule ? `# ${rule}\n` : ''; const lib = ['stats', 'special'].filter(m => new RegExp(`\\b${m}\\.`).test(text));
  if (py) return `import numpy as np\n${lib.length ? `from scipy import ${lib.join(', ')}\n` : ''}\nrng = np.random.default_rng(1)\nruns = ${RUNS.toLocaleString('en-US').replace(/,/g, '_')}\nnp.seterr(all="ignore")\n${note}${parts.size ? `\ndef total(new, n):  # n fresh draws, added up\n    return sum(new() for _ in range(int(n)))\n${[...parts].map(([k, q]) => `\ndef new_${safe(k)}():\n${lines(q).map(l => '    ' + l).join('\n')}\n    return ${safe(k)}\n`).join('')}` : ''}\n${body.join('\n')}\n\nok = np.isfinite(${a})\nlow, median, high = np.percentile(${a}[ok], [2.5, 50, 97.5])\nprint("median", f"{median:.${digits}g}", " 95% range", f"{low:.${digits}g}", "to", f"{high:.${digits}g}")\nprint("mean", f"{${a}[ok].mean():.${digits}g}", " SD", f"{${a}[ok].std(ddof=1):.${digits}g}", " impossible", round(100 * (1 - ok.mean()), 3), "%")\n`;
  return `options(digits = ${digits})\nset.seed(1)\nruns <- ${RUNS}\n${note}${parts.size ? `\ntotal <- function(new, n) { s <- 0; for (i in seq_len(n)) s <- s + new(); s }  # n fresh draws, added up\n${[...parts].map(([k, q]) => `new_${safe(k)} <- function() {\n${lines(q).map(l => '  ' + l).join('\n')}\n  ${safe(k)}\n}\n`).join('')}` : ''}\n${body.join('\n')}\n\nok <- is.finite(${a})\nq <- quantile(${a}[ok], c(.025, .5, .975), names = FALSE)\ncat("median", q[2], " 95% range", q[1], "to", q[3], "\\n")\ncat("mean", mean(${a}[ok]), " SD", sd(${a}[ok]), " impossible", 100 * mean(!ok), "%\\n")\n`;
}
const engine = Object.freeze({ SHAPE, parse, value, plan, along, Work, Rank, write, side, anew, script, show, tell, asSet, chance, places, RUNS, SIZE });
window.TraceFormula = { parse, value, engine };
/* ---------- the page ---------- */
const { TraceSims } = window, { curve, tidy, whole, steps } = TraceSims.fn, el = (tag, cls, t) => { const e = document.createElement(tag); if (cls) e.className = cls; if (t != null) e.textContent = t; return e; };
const FIRST_ONE = { name: 'Half-life', lines: 'CL = 5 ± 30%\nV = 40 ± 30%\nhalf_life = ln(2) * V / CL', answer: 'half_life', unit: 'h', inputs: { CL: { label: 'Clearance', unit: 'L/h', min: 1, max: 20 }, V: { label: 'Volume', unit: 'L', min: 5, max: 120 } } };
const LIST = () => window.TraceFormulas?.LIST || [], itemOf = id => LIST().find(q => q.id === id) || (id ? null : FIRST_ONE);
const nice = (x, up) => { const p = 10 ** Math.floor(Math.log10(x)), q = x / p; return (up ? [1, 2, 3, 5, 10].find(n => n >= q - 1e-9) : [10, 5, 3, 2, 1].find(n => n <= q + 1e-9)) * p; }, tick = r => 10 ** Math.floor(Math.log10(r / 100) + 1e-9), three = x => +x.toPrecision(3), pct = v => asSet(100 * v) + '%', STORE = 'trace-formula';
/* The library's entry behind a formula; one that was rewritten has none. */
const cited = q => q === FIRST_ONE ? itemOf('half-life') : q || null;
const forms = t => { try { return parse(t).lines.map(r => r.name + '=' + r.text.replace(/\s/g, '')).join(';'); } catch { return ''; } };
/* The first tie of an input goes by the input's own name, as in every run saved before there could be more. */
const tieKey = (q, i) => i ? q.name + '.' + q.ties[i].to : q.name;
/* Labels that would touch the one before them are left out. */
const apart = (p, T) => { let end = -Infinity; p.text('', 0, 0); return T.filter(([v, t]) => { const h = p.g.measureText(t).width / 2, x = p.x(v); if (x - h < end + 8) return false; end = x + h; return true; }); };
/* The controls a recipe brings: every input, its spread, how closely two of them move, and which line is the answer. */
function controls(R, item) {
  const params = [], picks = [], whole2 = new Set(R.rows.filter(r => r.tree).flatMap(r => agg(r.tree.tree.t).flatMap(a => names(a[2].t)))), told = new Set();
  for (const q of R.inputs) {
    const I = item?.inputs?.[q.name] || {}, unit = I.unit ? ' ' + I.unit : ''; let name = I.label && I.label.length <= 22 ? I.label : q.name; /* a long label would make every tab of the rail tall */ if (told.has(name)) name = q.name; told.add(name); if (I.constant) continue;
    if (I.options) { picks.push(['v.' + q.name, name, I.options, q.a]); continue; }
    const add = (k, n, lo, hi, v, show, st, of = q.name) => { lo = Math.min(lo, v); hi = Math.max(hi, v); params.push([k + '.' + of, n, +lo.toPrecision(12), +hi.toPrecision(12), st || tick(hi - lo), v, show]); }, say = v => asSet(v) + unit;
    if (q.dist === 'beta' || (q.dist === 'fixed' && q.share)) { add('v', name, .01, .99, q.a, pct, .01); if (q.dist === 'beta') add('s', name + (/\S{10,}$/.test(name) ? ' ±' : '\u00a0±'), 0, .3, q.b, v => `±${asSet(100 * v)} points`, .005); }
    else if (q.dist === 'uniform') { const lo = q.a - q.b, hi = q.a + q.b, f = q.share ? pct : say, a = I.min ?? (lo < 0 ? 3 * lo : 0), b = I.max ?? nice(2 * Math.max(Math.abs(lo), Math.abs(hi)), true); add('v', name + ' from', a, b, lo, f); add('s', name + ' to', a, b, hi, f); }
    else { const a = Math.abs(q.a), n = whole2.has(q.name), max = I.max ?? (a ? nice(2.5 * a, true) : 10), min = I.min ?? (q.a < 0 || !a ? -max : n ? 1 : q.dist === 'log' ? nice(a / 10) : 0); if (n) { params.push(['v.' + q.name, name, 1, Math.min(MOST, Math.max(max, q.a)), 1, q.a, whole]); continue; } add('v', name, min, max, q.a, say);
      if (q.dist === 'log') add('s', name + (/\S{10,}$/.test(name) ? ' ±' : '\u00a0±'), 0, 1, q.b, v => '±' + pct(v), .01); else if (q.dist === 'normal') add('s', name + (/\S{10,}$/.test(name) ? ' ±' : '\u00a0±'), 0, nice(3 * q.b, true), q.b, v => '±' + asSet(v) + unit); }
    (q.ties || []).forEach((t, i) => add('c', `${q.name} with ${t.to}`, -1, 1, t.r, v => tidy(v, 2), .05, tieKey(q, i)));
  }
  if (R.lines.length > 1 && !item?.lines) picks.push(['out', 'Answer', R.lines.map(r => [r.name, r.name]), R.lines.at(-1).name]); return { params, picks };
}
/* The recipe with its inputs where the controls stand. */
function set(R, p, check = true) {
  const rows = R.rows.map(q => { if (q.tree) return q; const v = p['v.' + q.name] ?? q.a, s = p['s.' + q.name] ?? q.b, o = { ...q, a: v, b: s }; if (q.dist === 'uniform') { const lo = p['v.' + q.name] ?? q.a - q.b, hi = p['s.' + q.name] ?? q.a + q.b; o.a = (lo + hi) / 2; o.b = Math.abs(hi - lo) / 2; } if (q.dist === 'beta') { o.a = clamp(v, 1e-4, 1 - 1e-4); o.b = Math.min(s, .98 * Math.sqrt(o.a * (1 - o.a))); } if (!o.b) o.dist = 'fixed'; if (q.ties) o.ties = q.ties.map((t, i) => ({ ...t, r: p['c.' + tieKey(q, i)] ?? t.r })); return o; }), by = new Map(rows.map(r => [r.name, r]));
  for (const r of rows) if (r.ties) { r.ties = r.dist === 'fixed' ? [] : r.ties.filter(t => by.get(t.to).dist !== 'fixed'); if (!r.ties.length) r.ties = null; } if (check) bind(rows, by); return { ...R, rows, by, inputs: rows.filter(r => !r.tree) };
}
const sizeOf = P => { const n = Q => 1 + [...Q.parts.values()].reduce((a, q) => a + 60 * n(q), 0); return P.nested ? clamp(Math.round(2e5 / n(P)), 400, 2000) : 2000; };
/* A state for a recipe as it is written: no control has been moved yet. */
function start(text, out, id = '') {
  const R = parse(text), item = itemOf(id), a = out && R.by.get(out)?.tree ? out : R.lines.at(-1)?.name || R.names.at(-1), C = controls(R, item), p = { r: text, id, out: a, lim: 0 }; for (const [k, , , , , v] of C.params) p[k] = v; for (const [k, , , v] of C.picks) if (k !== 'out') p[k] = v; p.lim = limit(set(R, p), a); return p;
}
const limit = (R, a) => { const P = plan(R, a), w = new Work(P, { size: 1000, blocks: 1 }); if (P.nested) w.size = sizeOf(P); w.finish(); const s = w.stats; return s ? beside(s) : 0; };
const keyOf = p => Object.keys(p).filter(k => k !== 'lim').sort().map(k => k + p[k]).join('|'), exact = () => tidy(1 / 3).length > 8;
let visit = 0;
/* A fit as a recipe: each letter with its error, what moves together, the equation, and x as an exact number to set.
   A fit's 95% range uses t, a drawn input the bell curve, so each ± is the standard error times t/1.96: then the range here is the fit's own. Digits are added until the curve, over the data and a quarter beyond, has its value within .02 and its spread within 1% of what the full covariance gives. */
const FROM = {
  bestline: { x: 'x', names: ['b', 'a'], y: 'a + b*x', f: (q, x) => q[1] + q[0] * x },
  enzyme: { x: 'S', names: ['Km', 'Vmax'], y: 'Vmax * S / (Km + S)', f: (q, x) => q[1] * x / (q[0] + x) },
  dose: { x: 'hours', names: ['half_life', 'V', 'ka'], more: D => [`dose = ${+D.opts.D}`], y: 'dose / V * ka / (ka - ln(2) / half_life) * (exp(-ln(2) / half_life * hours) - exp(-ka * hours))', f: (q, x, D) => { const k = Math.LN2 / q[0]; return D.opts.D / q[1] * q[2] / (q[2] - k) * (Math.exp(-k * x) - Math.exp(-q[2] * x)); }, not: D => D.opts.every },
  equation: { x: 'x', names: D => D.names, y: D => D.F.tree.s.replace(/[·×]/g, '*').replace(/−/g, '-'), f: (q, x, D) => { const o = { x, a: 0, b: 0, c: 0 }; D.names.forEach((k, i) => { o[k] = q[i]; }); return D.F(o); } }
};
function fromFit(sim) {
  const D = sim.data, r = D?.r, M = FROM[sim.d.id], ok = r?.best && !r.fail && !r.rival && !r.ties && !r.loose?.some(Boolean) && r.half?.every((h, i) => h > 1e-12 * Math.abs(r.best[i]) && Number.isFinite(h)); if (!M || !ok || M.not?.(D)) return null;
  const names = typeof M.names === 'function' ? M.names(D) : M.names, y = typeof M.y === 'function' ? M.y(D) : M.y, n = names.length, q = r.best, se = q.map((_, i) => Math.sqrt(r.cov[i][i])), wide = r.half[0] / se[0] / 1.959963985, xs = D.rows.map(o => o[0]), lo = Math.min(...xs), hi = Math.max(...xs), C = q.map((_, i) => q.map((_, j) => i === j ? 1 : clamp(r.cov[i][j] / se[i] / se[j], -1, 1)));
  const X = Array.from({ length: 41 }, (_, i) => lo + (hi - lo) * 1.25 * i / 40), at = X.map(x => M.f(q, x, D)), G = X.map(x => q.map((v, i) => { const h = se[i] * 1e-3, u = q.slice(), w = q.slice(); u[i] += h; w[i] -= h; return (M.f(u, x, D) - M.f(w, x, D)) / (2 * h); })), sd = (g, S, R) => { let t = 0; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) t += g[i] * g[j] * S[i] * S[j] * R(i, j); return Math.sqrt(Math.max(0, t)); }, want = G.map(g => sd(g, se, (i, j) => C[i][j]));
  const few = wide >= 1.01 ? `# Best fit to ${xs.length} points, each ± is ${tidy(wide, 2)} standard errors because the points are few` : `# Best fit to ${xs.length} points`, mid = +((lo + hi) / 2).toPrecision(hi - lo < .01 * Math.abs(hi) ? 7 : 3);
  for (let k = 0; k < 14; k++) for (const least of [.02, 0]) {
    const S = se.map(v => +(v * wide).toPrecision(Math.min(15, 3 + k))), Q = q.map((v, i) => +v.toFixed(clamp(2 + k - Math.floor(Math.log10(S[i])), 0, 100))), T = [];
    const rows = names.map((name, i) => { const t = names.slice(0, i).map((to, j) => [to, +C[i][j].toFixed(Math.min(15, 2 + k)), j]).filter(o => Math.abs(o[1]) >= least && o[1]); T.push(t); return `${name} = ${Q[i]} ± ${S[i]}${t.map(o => `, moves with ${o[0]} ${o[1]}`).join('')}`; }), text = [few, `${M.x} = ${mid}`, ...rows, ...(M.more?.(D) || []), `y = ${y}`].join('\n');
    try { const R = parse(text), B = bind(R.rows, R.by), have = (i, j) => i === j ? 1 : pair(B, names[i], names[j]); if (!G.every((g, i) => { const w = want[i]; return !(w > 0) || Math.abs(sd(g, S, have) / wide / w - 1) < .01 && Math.abs(M.f(Q, X[i], D) - at[i]) < .02 * w; })) continue; const v = value(text, 'y'); if (Math.abs(v - M.f(Q, mid, D)) > 1e-6 * Math.max(Math.abs(v), want[20])) return null; return text; } catch {}
  }
  return null;
}
const page = {
  cat: 'math', id: 'formula', ask: true, title: 'Formula', all: 'All formulas', params: [], picks: [], fields: [], turn: 0,
  own(mini) { const d = Object.create(page); d.own = page.own; d.mini = mini; d.params = []; d.picks = []; d.open = this.item; return d; },
  read(s) {
    const d = s.d, p = s.p; if (!p.r) { let q = null; if (!d.mini) try { q = JSON.parse(localStorage.getItem(STORE)); parse(q.r); } catch { q = null; } Object.assign(p, q || start((d.open || FIRST_ONE).lines, (d.open || FIRST_ONE).answer, d.open?.id)); }
    if (s.made !== p.r + p.id) { let R; try { R = parse(p.r); } catch { Object.assign(p, start(FIRST_ONE.lines, FIRST_ONE.answer)); R = parse(p.r); } const item = itemOf(p.id), C = controls(R, item); s.made = p.r + p.id; s.R = R; s.item = item; for (const k of Object.keys(p)) if (/^[vsc]\./.test(k) && ![...C.params, ...C.picks].some(q => q[0] === k)) delete p[k]; for (const q of [...C.params.map(q => [q[0], q[5]]), ...C.picks.map(q => [q[0], q[3]])]) p[q[0]] ??= q[1]; d.params = C.params; d.picks = C.picks; d.title = item?.name || 'Formula'; d.turn++; s.v = {}; /* another recipe has its own axis from the first picture on; within one the axis glides */ const kind = p.id + '|' + forms(p.r); if (s.kind !== kind) { s.kind = kind; s.soft = {}; s.eased = {}; s.bared = 0; } s.res = s.job = s.rank = s.ranking = null; s.tilt = 1; s.slack = 0; s.main = s; }
    if (!s.R.by.has(p.out)) p.out = s.R.names.at(-1);
  },
  change(s, k) { if (k.startsWith('v.')) s.at = k.slice(2); },
  plan: s => { const k = keyOf(s.p); if (s.pk !== k) { s.P = plan(set(s.R, s.p), s.p.out); s.pk = k; } return s.P; },
  /* The same, or nothing where the ties of this setting cannot go together. */
  able(s) { try { return page.plan(s); } catch { return null; } },
  /* The first runs of a setting, at once; enough while something is being dragged. */
  quick(s) { const P = page.plan(s), k = s.pk; if (s.qk !== k) { s.qk = k; s.q = new Work(P, { size: sizeOf(P), blocks: 1 }).finish(); } return s.q; },
  /* A little work in every frame: first a few runs of the newest setting, and all of them once it rests. */
  work(s, dt) {
    const P = page.plan(s), k = s.pk, now = performance.now(); s.why = ''; if (s.now !== k) { s.now = k; s.since = now; }
    if (s.mini || !s.res) { s.res = { k, w: page.quick(s) }; if (s.mini) return; }
    if (!s.job || (s.job.k !== k && (s.job.full || s.job.w.done))) s.job = s.res.k === k && !s.job ? { k, w: s.res.w } : { k, w: new Work(P, { size: sizeOf(P), blocks: 1 }) };
    const j = s.job; if (!j.w.done) { const some = j.w.advance(5); if (j.w.done || (some && j.full && now - s.since > 700)) s.res = { k: j.k, w: j.w }; }
    else if (j.k === k && !j.full) { if (s.res.w !== j.w) s.res = { k, w: j.w }; if (now - s.since > 170) s.job = { k, full: true, w: new Work(P) }; }
    if (j.full && j.w.done && j.k === k && s.ranking?.k !== k) { s.ranking = { k, r: new Rank(j.w) }; s.ready = k; const a = j.w.stats, q = page.quick(s).stats; if (a && q) { s.tilt = a.median * q.median > 0 ? a.median / q.median : 1; s.slack = a.w ? a.se.median / a.w : 0; } try { localStorage.setItem(STORE, JSON.stringify(s.p)); } catch {} }
    const r = s.ranking; if (r?.k === k && !r.r.done && r.r.advance(5)) s.rank = r.r.shares; if (!(s.job.full && s.job.w.done && s.job.k === k && s.ranking?.r.done)) s.moving = true;
  },
  draw(p, s, dt) {
    s.why = ''; try { if (s === s.main) page.work(s, dt); else if (!s.res) s.res = { k: '', w: page.quick(s) }; } catch (e) { s.why = e.message; p.axes(0, 1, 0, 1, [16, 14, 28, 14]); return; }
    const P = page.plan(s), S = s.res.w.stats; if (!P.all.length) return page.line(p, s, dt, P); if (!S) { p.axes(0, 1, 0, 1, [16, 14, 28, 14]); return; }
    const sorted = s.res.w.sorted, N = sorted.length, wide = S.hi - S.lo || Math.abs(S.median) || 1, far = /* a result somewhere else altogether gets its axis at once */ Math.abs((s.soft?.lo ?? S.lo) - S.lo) > 30 * wide && (s.soft = {}), lo = s.glide('lo', Math.max(sorted[0], S.median - 2.1 * (S.median - S.lo || .1 * wide)), dt), hi = s.glide('hi', Math.min(sorted[N - 1], S.median + 2.1 * (S.hi - S.median || .1 * wide)), dt), bins = s.mini ? 26 : N < 5000 ? 36 : p.w < 420 ? 48 : 72, w = (hi - lo) / bins || 1, h = []; let was = under(sorted, lo - 1e-12 * wide); for (let i = 1; i <= bins; i++) { const c = under(sorted, lo + i * w); h.push([lo + (i - .5) * w, (c - was) / N / w]); was = c; }
    const drivers = !s.mini && P.all.length > 1 && !(s.ranking?.r.done && !(s.rank?.length > 1)), top = s.glide('top', 1.18 * Math.max(...h.map(q => q[1])), dt); p.axes(lo - .5 * w, hi + .5 * w, 0, top, s.mini ? [10, 8, 9, 8] : [26, 14, drivers ? 78 : 28, 14]); const [l, t, r, b] = p.box, g = p.g; s.rec.push(['Runs', h]); s.lines.push(['Runs', h.flatMap(([x, y]) => [[x - w / 2, y], [x + w / 2, y]]), 'dep']);
    if (s.mini) p.line([[l, b], [r, b]], color.line2, 1); else p.xTicks(apart(p, steps(lo, hi, p.w < 420 ? 4 : 7).filter(([v]) => p.x(v) > l + 8 && p.x(v) < r - 8)));
    const cut = s.p.lim; for (const [x, y] of h) { const a = p.x(x - w / 2) + .5, c = Math.max(a + 1, p.x(x + w / 2) - .5), m = clamp(p.x(cut), a, c), in95 = x >= S.lo && x <= S.hi ? .82 : .34; g.fillStyle = fade(color.dep, in95); g.fillRect(a, p.y(y), (s.mini ? c : m) - a, b - p.y(y)); if (!s.mini && c > m) { g.fillStyle = fade(color.noise, in95); g.fillRect(m, p.y(y), c - m, b - p.y(y)); } }
    if (s.mini) return; const X = clamp(p.x(cut), l, r), up = s.res.w.above(cut); p.line([[p.x(S.median), b], [p.x(S.median), p.y(top / 1.18)]], fade(color.ink, .5), 1.5, [4, 4]); p.line([[X, t - 8], [X, b]], color.ink, 2); p.dot(X, t + 10, 8, color.ink, 3);
    page.names(p, X, t, `${chance(up)} above`, asSet(cut, S));
    if (drivers) page.bar(p, s, l, r, P, dt);
  },
  /* The share above the limit and the limit itself: on one line, on both sides of the handle or side by side; where that has no room, on two. Then one stands above the handle and the other beside it, the one that fits there. */
  names(p, X, t, share, cut) {
    const W = p.w - 2, wide = (q, size = 13) => { p.text('', 0, 0, { weight: 650, size }); return p.g.measureText(q).width; }, a = wide(share), b = wide(cut), put = (q, x, at, y = t - 14, size = 13) => p.text(q, x, y, { at, ink: q === share ? color.noise : color.ink, weight: 650, size, halo: true }), right = X + 8, left = X - 8;
    if (right + a <= W) { if (left - b >= 2) return put(share, right, 'left'), put(cut, left, 'right'); if (right + a + 14 + b <= W) return put(share, right, 'left'), put(cut, right + a + 14, 'left'); }
    else if (left - a >= 2) { if (right + b <= W) return put(share, left, 'right'), put(cut, right, 'left'); if (left - a - 14 - b >= 2) return put(share, left, 'right'), put(cut, left - a - 14, 'right'); }
    const swap = wide(cut, 10) > W / 2 - 19, [high, side] = swap ? [cut, share] : [share, cut], h = swap ? b : a, on = X < p.w / 2, room = (on ? W - X : X - 2) - 17, size = clamp(Math.floor(130 * room / wide(side)) / 10, 10, 13);
    put(high, clamp(on ? right : left - h, 2, Math.max(2, W - h)), 'left', t - 14, Math.min(13, 13 * (W - 2) / h)); put(side, X + (on ? 17 : -17), on ? 'left' : 'right', t + 4, size);
  },
  /* What drives the spread: one bar, cut into the share of every input. */
  bar(p, s, l, r, P, dt) {
    const g = p.g, y = p.h - 30, h = 26, L = (s.rank || []).filter(q => P.all.some(e => e.name === q[0])), Q = s.eased ||= {}; let x = l; p.text('What drives the spread', l, y - 10, { size: 12, ink: color.ink2 }); /* its place is there from the start; the shares fade in once they are known */ s.bared = !L.length ? 0 : calm ? 1 : Math.min(1, (s.bared || 0) + dt / 260); if (s.bared < 1) { g.fillStyle = fade(color.dep, .14 * (1 - s.bared)); g.fillRect(l, y, r - l - 2, h); if (!L.length) return; s.moving = true; } g.save(); g.globalAlpha = s.bared; let sum = 0; for (const [k, v] of L) { const a = Q[k] ?? v; Q[k] = Math.abs(a - v) < .001 || calm ? v : v + (a - v) * Math.exp(-dt / 140); if (Q[k] !== v) s.moving = true; sum += Q[k]; }
    L.forEach(([k, v], i) => { const w = (r - l) * Q[k] / sum, hue = i % 2 ? .34 : .52; g.fillStyle = fade(color.dep, hue); g.fillRect(x, y, Math.max(0, w - 2), h); const I = s.item?.inputs?.[k]?.label, n = Math.round(100 * v) + '%'; /* its name, or its symbol with the small letters below the line, or only the share */ const [base, low] = window.TraceFormulas?.parts(k) || [k, ''], look = { size: 12.5, weight: 600, ink: color.ink }, small = { ...look, size: 10.5 }, wide = (t, o) => { p.text('', 0, 0, o); return g.measureText(t).width; }, Y = y + h / 2 + .5; if (I && wide(`${I} ${n}`, look) + 12 < w) p.text(`${I} ${n}`, x + 7, Y, look); else { const a = wide(base, look), b = low ? wide(low, small) + 1 : 0; if (a + b + wide(' ' + n, look) + 12 < w) { p.text(base, x + 7, Y, look); if (low) p.text(low, x + 8 + a, Y + 4, small); p.text(n, x + 7 + a + b + wide(' ', look), Y, look); } else if (wide(n, look) + 12 < w) p.text(n, x + 7, Y, look); } x += w; }); g.restore();
  },
  /* Nothing uncertain: the answer as one input moves. */
  moved(s, P) { const own = new Set([...trail(['v', s.p.out], P.R.by)]), L = s.d.params.filter(q => q[0].startsWith('v.') && own.has(q[0].slice(2))); return L.find(q => q[0] === 'v.' + s.at) || L[0]; },
  line(p, s, dt, P) {
    const q = page.moved(s, P); if (!q) { p.axes(0, 1, 0, 1, [16, 14, 28, 14]); return; } const [k, name, a, b, step] = q, n = step === 1 && q[6] === whole ? Math.min(400, b - a) : 400, xs = Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n), key = keyOf({ ...s.p, [k]: 0 }) + k; if (n < 400) xs.forEach((x, i) => { xs[i] = Math.round(x); }); if (s.ck !== key) { s.ck = key; s.curve = along(P, k.slice(2), xs).map((y, i) => [xs[i], y]); }
    const ok = s.curve.map(c => c[1]).filter(Number.isFinite).sort((x, y) => x - y), at = u => ok[Math.floor(u * (ok.length - 1))] ?? 0, m = .08 * (at(.97) - at(.03)) || .1 * Math.abs(at(.5)) || 1, y0 = s.glide('lo', at(.03) - m, dt), y1 = s.glide('hi', at(.97) + m, dt), T = steps(y0, y1, 4); p.text('', 0, 0); const left = s.mini ? 8 : 16 + Math.max(...T.map(t => p.g.measureText(t[1]).width)); p.axes(a, b, y0, y1, s.mini ? [10, 8, 9, 8] : [16, 14, 46, left]); if (!s.mini) { p.yTicks(T); p.xTicks(apart(p, steps(a, b, p.w < 420 ? 4 : 7)), name); } curve(p, s, s.p.out, s.curve, color.dep); const x = s.p[k], y = page.now(s, P); if (Number.isFinite(y)) p.dot(p.x(x), clamp(p.y(y), p.box[1], p.box[3]), s.mini ? 4.5 : 8, color.dep, 3);
  },
  /* The last digit the page shows for an answer near y, and one step of the arrow keys. */
  unit: (s, y) => { const S = page.plan(s).all.length ? s.res?.w.stats : null; return S ? 10 ** -places(y || S.w, S.se.median, S.w) : 10 ** (order(y || 1) - 5); }, stride: (s, y) => page.plan(s).all.length ? page.unit(s, y) : 10 ** (order(y || 1) - 2),
  visit: () => visit,
  now: (s, P) => all(solve(P, 1, middle, '')),
  drag(s, p, x) { const P = page.able(s); if (!P) return; const X = clamp(p.ix(clamp(x, p.box[0], p.box[2])), p.x0, p.x1); if (P.all.length) { s.p.lim = +(+X.toFixed(clamp(places(X, 0, s.res?.w.stats?.w), 0, 100))).toPrecision(Math.max(3, order(X) + 1 + places(X, 0, s.res?.w.stats?.w))); s.dirty = true; } else { const q = page.moved(s, P); if (q) s.set(q[0], clamp(+(Math.round(X / q[4]) * q[4]).toPrecision(12), q[2], q[3])); } },
  grips: (s, p) => { const P = page.able(s); if (!P) return []; const q = page.moved(s, P); return P.all.length ? [[clamp(p.x(s.p.lim), p.box[0], p.box[2]), p.box[1] + 10]] : q ? [[p.x(s.p[q[0]]), p.y(page.now(s, P))]] : []; },
  where: s => { const P = page.able(s); return P?.all.length && s.res?.w.sorted.length ? `${chance(s.res.w.above(s.p.lim))}${s.res.w.stats.bad ? ' of the possible draws' : ''} above ${asSet(s.p.lim, s.res.w.stats)}` : ''; },
  ans(s) {
    const no = t => ['–', '', t]; let P; try { P = page.plan(s); const raw = exact(), own1 = s.item?.answer === s.p.out, unit = own1 ? s.item.unit : '', named = own1 ? '' : s.p.out; /* the title names a library formula's answer */
      if (!P.all.length) { const v = page.now(s, P); return Number.isFinite(v) ? [raw ? String(v) : tell(v), unit || named, '', '', [v, 0, v, 0, v, 0]] : no('Impossible at these values'); }
      const own = s === s.main, res = !raw && s.res && (own || s.res.k === s.pk) ? s.res.w : null, S = (res || page.quick(s)).stats; if (!S) return no('Impossible at these values'); if (raw) return [String(S.median * (s.tilt || 1)), '', '']; if (!res) return [show(S.median * (s.tilt || 1), (s.slack || 0) * S.w, S.w, inFull({ ...S, se: { median: (s.slack || 0) * S.w } })), unit ? unit + ', median' : ('median ' + named).trim(), ''];
      const bad = S.bad ? ` · ${chance({ p: S.bad, n: S.n, se: Math.sqrt(S.bad * (1 - S.bad) / S.n) })} of draws impossible` : '', range = `${tell(S, 'lo')} to ${tell(S, 'hi')}`, rest = S.unstable ? 'mean unstable' : `mean ${tell(S, 'mean')} · SD ${tell(S, 'sd')}`; return [tell(S, 'median'), unit ? unit + ', median' : ('median ' + named).trim(), `95% range ${range}${bad} · ${rest}`, `95% ${range}${bad} · ${rest}`, [S.median, S.se.median, S.lo, S.se.lo, S.hi, S.se.hi]];
    } catch (e) { return no(e.message); }
  },
  /* A table of the first 10,000 runs, every line a column; without uncertain inputs, the curve. */
  file(s) {
    const P = page.able(s); if (!P) return [['answer'], []]; if (!P.all.length) { const q = page.moved(s, P); return [[q ? q[0].slice(2) : 'answer', s.p.out], s.curve && q ? s.curve : [[page.now(s, P), page.now(s, P)]]]; }
    const order = new Map(P.R.inputs.map((r, i) => [r.name, i])), n = P.nested ? 1000 : SIZE, env = {}, zs = joint(P, (r, tag) => tag === '' ? layer(1, order.get(r.name), 0).subarray(0, n) : fresh(n, stream(1, 0, tag, r.name))); all(solve(P, n, zs, '', null, null, env)); const cols = P.rows.map(r => r.name); return [['run', ...cols], Array.from({ length: n }, (_, i) => [i + 1, ...cols.map(c => typeof env[c] === 'number' ? env[c] : env[c][i])])];
  },
  /* Scripts start with what the page shows, and a kept setting runs after the present one. */
  texts(s) {
    let P; try { P = page.plan(s); } catch (e) { return { Python: `# ${e.message}\n`, R: `# ${e.message}\n`, Methods: e.message + '\n' }; } const a = s.answer(), K = s.kept, says = q => q.slice(0, 2).filter(Boolean).join(' '); let old = null; if (K) { old = new TraceSims.Sim(page, {}, true); old.load(K.state); old = page.plan(old); }
    const make = l => { const one = script(P, l, longest(a)), two = old ? script(old, l, longest(K.ans)) : '', need = l === 'r' ? 'Needs only R' : /scipy/.test(one + two) ? 'Needs NumPy and SciPy: pip install numpy scipy' : 'Needs NumPy: pip install numpy'; return `# ${need}\n# ${s.d.title}, from Traceboard\n# On the page: ${says(a)}${K ? '; kept: ' + says(K.ans) : ''}\n${one}${two && `\n${l === 'py' ? 'print("\\nThe kept setting")' : 'cat("\\nThe kept setting\\n")'}\n${two}`}`; };
    return { Python: make('py'), R: make('r'), Methods: methods(s, P) };
  },
  /* The chart in words: the answer, its range and the chance above the limit. */
  says(s) { const a = s.answer(); return [s.d.title, `${a[0]} ${a[1]}`.trim(), a[2], page.where(s)].filter(Boolean).join('. ') + '. '; },
  row(host, sim, done) { host = host.appendChild(el('div', 'formulaBox')); const b = host.appendChild(el('button', 'formulaRow')), limits = window.TraceFormulas?.noteLine?.(host); b.type = 'button'; b.title = 'Edit formula'; const f = b.appendChild(el('span', 'formulaText')); b.insertAdjacentHTML('beforeend', '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16zM13 7l4 4"/></svg>'); b.addEventListener('click', () => edit(sim, done)); let was = '', heard, told = '', next = 0;
    /* Once all runs are in, or the recipe has a mistake, the rail reads the new answer out and the chart carries it. */
    const speak = () => { const now = performance.now(); if (now < next) return; next = now + 300; const c = sim.plot.c, t = page.says(sim); if (t !== told && (sim.ready === keyOf(sim.p) || sim.why)) { told = t; c.named = t; c.setAttribute('aria-label', t + 'Arrow keys move it.'); } const k = sim.why || sim.ready; if (k && k !== heard) { if (heard) host.closest('.simScreen')?.querySelector('.labCtrl')?.dispatchEvent(new Event('change')); heard = k; } };
    return () => { speak(); const k = sim.p.r + sim.p.id + sim.p.out + '|' + b.clientWidth; if (k === was || !b.clientWidth || window.TraceFormulas && !window.TraceFormulas.ready.done) return; was = k; limits?.(cited(sim.item)); const q = sim.R.by.get(sim.p.out), t = sim.item?.answer === q.name && window.TraceFormulas?.face?.(sim.item) || `${q.name} = ${q.tree ? q.text : side(q)}`; f.textContent = t; /* a wide formula is set smaller, then on more lines; one that still does not fit is written out */ window.TraceFormulas?.fit([{ host: f, text: t, W: f.clientWidth, H: Infinity, max: 17 }]); b.setAttribute('aria-label', 'Edit formula: ' + t); }; }
};
/* The pairs nobody wrote that still move together, and by what rule. */
function implied(P) { const T = P.all, B = bind(P.R.rows, P.R.by), out = []; T.forEach((a, i) => T.slice(0, i).forEach(b => { if (a.ties?.some(t => t.to === b.name) || b.ties?.some(t => t.to === a.name)) return; const c = pair(B, a.name, b.name); if (Math.abs(c) >= .005) out.push(`${b.name} and ${a.name} ${tidy(c, 2)}`); })); return out.length ? `Pairs not listed follow from these: once the inputs it moves with are known, an input is independent of the others above it. That gives ${both(out)}. All other inputs are independent.` : ''; }
/* The lines of a recipe that are only words. Once a control has changed an uncertain input they say so, for they were written about the numbers before. */
const words = s => { const L = s.p.r.split('\n').map(l => l.trim()).filter(l => /^#\s*\S/.test(l)).map(l => l.replace(/^#+\s*/, '').replace(/[\u0000-\u001f\u2028\u2029]/g, ' ')); if (!L.length || !s.R) return L; const own = R => write({ ...R, rows: R.rows.filter(r => !r.tree && r.dist !== 'fixed') }), by = ', then changed by hand'; return own(set(s.R, s.p, false)) === own(s.R) ? L : L.map(l => l.endsWith(by) ? l : l + by); };
function methods(s, P) {
  const from = cited(s.item), limit = from && window.TraceFormulas?.note?.(from), L = P.R.inputs.filter(r => P.rows.includes(r)), S = s.res?.w.stats, ties = L.filter(r => r.ties), how = r => r.dist === 'normal' ? `${side({ ...r, ties: null })} (normal, SD)` : r.dist === 'log' ? `${side({ ...r, ties: null })} (lognormal: typical value and coefficient of variation)` : r.dist === 'uniform' ? `${side({ ...r, ties: null })} (uniform)` : r.dist === 'beta' ? `${side({ ...r, ties: null })} (beta with this mean and SD, in percentage points)` : `${side(r)} (fixed)`;
  return `${s.d.title}\n\n${P.R.rows.filter(r => r.tree && !r.part && P.rows.includes(r)).map(r => `${r.name} = ${r.text}`).join('\n')}\n\n${words(s).map(l => l + '.' + (/^Best fit to (\d+) points/.exec(l)?.[1] < 20 ? ' With so few points the range is approximate.' : '') + '\n').join('')}${words(s).length ? '\n' : ''}Inputs\n${L.map(r => `${r.name} = ${how(r)}`).join('\n')}\n${P.all.length < 2 ? '' : ties.length ? ties.flatMap(r => r.ties.map(t => `${r.name} moves with ${t.to}: correlation ${t.r} of the two normal curves behind them (Gaussian copula).`)).join('\n') + (implied(P) ? `\n${implied(P)}\n` : ' Other inputs independent.\n') : 'Inputs independent.\n'}${!P.all.length ? '' : `\nEach input was drawn once per run and shared by every line. ${P.nested ? 'Every part of a sum or mean drew its own inputs, independently of the other lines. ' + anew(P.R, P.rows).map(q => `In ${q.key} that holds for ${both(q.names)}${q.one ? `; with one shared ${q.one.name} it would be ${q.one.text}` : ''}. `).join('') : ''}${RUNS.toLocaleString('en-US')} runs, seed 1, in ${BLOCKS} Latin hypercube blocks of ${SIZE.toLocaleString('en-US')}. The answer is the median, with the 2.5th and 97.5th percentiles.${S?.bad ? ` ${chance({ p: S.bad, n: S.n, se: 1e-4 })} of draws were impossible and are left out of the summary.` : ''}${P.all.length > 1 ? ' What drives the spread: Shapley effects on the rank of the answer.' : ''}\n`}${from?.source ? `\n${limit ? `Limits: ${limit}\n` : ''}Formula: ${from.source.name}, ${from.source.url}\n` : ''}`;
}
/* Another recipe on the same page. With the same formulas it stays the formula it was, with its title and units. */
function swap(sim, text, out = '') { const like = forms(text) === forms(sim.p.r), same = sim.item && like, R = parse(text); sim.made = ''; sim.load({ p: start(text, out || (same || R.by.get(sim.p.out)?.tree && like ? sim.p.out : ''), same ? sim.p.id : 'own'), seed: 1, ...(sim.kept ? { kept: sim.kept } : {}) }); sim.wake(); }
/* What is known about the present setting: the recipe as the controls stand, and what was worked out from it. */
/* The version kept beside this one, in words: read once for each time something is kept. */
const keptOf = new WeakMap(), keptIn = s => { const K = s.kept; if (!K) return null; if (!keptOf.has(K)) { let o = null; try { const old = new TraceSims.Sim(page, {}, true); old.load(K.state); o = { recipe: write(page.plan(old).R), out: old.p.out, says: [K.ans.slice(0, 2).filter(Boolean).join(' '), K.ans[2]].filter(Boolean).join(' · ').replace(/\u00a0/g, ' ') }; } catch {} keptOf.set(K, o); } return keptOf.get(K); };
function seen(s) { const P = page.plan(s), k = s.pk, loose = P.all.length > 0, own = s.item?.answer === s.p.out, r = s.ranking; return { key: k + '|' + s.p.lim, P, recipe: write(P.R), out: s.p.out, limit: s.p.lim, item: s.item, same: !!own, unit: own ? s.item.unit : '', now: loose ? null : page.now(s, P), w: loose ? s.res?.k === k ? s.res.w : page.quick(s) : null, rank: r?.k === k && r.r.done ? r.r.shares : null, kept: keptIn(s) }; }
/* The recipe itself, one line each. */
function edit(sim, done) {
  const d = document.body.appendChild(el('dialog', 'sheet modal labDialog formulaDialog')), back = document.activeElement, h = el('h2', '', 'Formula'), top = el('div', 'labTop'), shut = el('button', 'minor', 'Close'), blank = el('button', 'minor', 'New'), t = el('textarea'), err = el('p', 'labErr'), keys = el('div', 'formulaKeys'), go = el('button', 'primary', 'Simulate'); h.id = 'formula-cap'; d.setAttribute('aria-labelledby', h.id); shut.type = go.type = blank.type = 'button'; const ways = el('div', 'formulaTop'); ways.append(blank, shut); top.append(h, ways); err.setAttribute('role', 'status'); t.value = [...words(sim).map(l => '# ' + l), write(set(sim.R, sim.p, false))].join('\n'); t.spellcheck = false; t.autocapitalize = 'off'; t.setAttribute('autocorrect', 'off'); t.setAttribute('aria-label', 'Formula, one line each'); t.rows = Math.max(5, t.value.split('\n').length + 1);
  const put = x => { t.setRangeText(x, t.selectionStart, t.selectionEnd, 'end'); t.focus(); t.dispatchEvent(new Event('input')); }; for (const [n, x] of [['±', ' ± '], ['%', '%'], ['to', ' to '], ['^', '^'], ['ln', 'ln('], ['sqrt', 'sqrt('], ['sum', 'sum('], ['mean', 'mean('], ['moves with', '']]) { const b = keys.appendChild(el('button', '', n)); b.type = 'button'; b.addEventListener('click', () => x ? put(x) : together()); }
  /* A whole line that works, with two inputs of this recipe where it has them, its number selected. */
  const together = () => {
    const free = [], used = new Set(), had = new Set(), join = (a, b) => { had.add(a + '|' + b); had.add(b + '|' + a); }; for (const l of t.value.split('\n')) { const m = /^\s*([\p{L}_][\p{L}\p{N}_]*)\s*=(.*)$/u.exec(l), w = TIE.exec(l.trim()); if (w) { join(w[1], w[2]); continue; } if (!m) continue; used.add(m[1]); for (const q of m[2].matchAll(/moves with\s+([\p{L}_][\p{L}\p{N}_]*)/giu)) join(m[1], q[1]); let q = null; try { q = input(m[2].replace(/#.*$/, '').replace(/[,\s]\s*moves with.*$/i, '').replace(/\+\s*\/\s*-|\+-/g, '±').trim(), { name: m[1] }); } catch {} if (q && q.dist !== 'fixed') free.push(m[1]); }
    /* the lowest input that has no tie yet with the one above it, or else with any */
    const add = []; for (const n of ['a', 'b', 'c', 'd', 'f', 'g']) if (free.length < 2 && !used.has(n)) { free.push(n); add.push(`${n} = 10 ± 1`); } const loose = n => ![...had].some(k => k.startsWith(n + '|')), all = free.flatMap((low, i) => free.slice(0, i).reverse().map((up, d) => [low, up, d, i])).filter(([a, b]) => !had.has(a + '|' + b)), [low, up] = all.sort((a, b) => a[2] - b[2] || loose(b[0]) - loose(a[0]) || b[3] - a[3])[0] || [free.at(-1), free[0]], line = [...add, `${low} moves with ${up} 0.5`].join('\n'), end = t.value.indexOf('\n', t.selectionEnd), at = end < 0 ? t.value.length : end, before = t.value.slice(0, at), text = (before && !before.endsWith('\n') ? '\n' : '') + line;
    t.setRangeText(text, at, at, 'end'); t.focus(); t.setSelectionRange(at + text.length - 3, at + text.length); t.dispatchEvent(new Event('input'));
  };
  /* an empty box; Close still leaves the page as it was */ blank.addEventListener('click', () => { t.value = ''; t.placeholder = 'a = 10 ± 1\nb = 5 ± 10%\ny = a * b'; t.focus(); look(); });
  let bad = null; const look = () => { bad = null; if (!t.value.trim()) { bad = { message: 'Write a line such as a = 10 ± 1' }; err.className = 'labFound'; err.textContent = ''; t.removeAttribute('aria-invalid'); return; } try { const R = parse(t.value), a = R.lines.at(-1)?.name || R.names.at(-1); limit(R, a); const n = R.inputs.filter(r => r.dist !== 'fixed'), m = n.filter(r => r.ties); err.className = 'labFound'; err.textContent = [R.log && 'log is read as ln; for base 10 write log10', n.length < 2 ? '' : m.length ? m.map(r => `${r.name} moves with ${both(r.ties.map(t => t.to))}`).join(' · ') : 'Inputs independent', ...anew(R).map(says1)].filter(Boolean).join(' · '); t.removeAttribute('aria-invalid'); } catch (e) { bad = e; err.className = 'labErr'; err.textContent = (e.line != null && t.value.trim().includes('\n') ? `Line ${e.line + 1}: ` : '') + e.message; t.setAttribute('aria-invalid', 'true'); } }; let wait = 0; t.addEventListener('input', () => { clearTimeout(wait); wait = setTimeout(look, 250); }); look();
  const use = () => { clearTimeout(wait); look(); if (bad) { const L = t.value.split('\n'), i = clamp(bad.line ?? L.length - 1, 0, L.length - 1), a = L.slice(0, i).reduce((n, q) => n + q.length + 1, 0); t.focus(); t.setSelectionRange(a, a + L[i].length); return; } swap(sim, t.value.trim()); done(); d.close(); };
  go.addEventListener('click', use); t.addEventListener('keydown', e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); use(); } }); shut.addEventListener('click', () => d.close()); d.addEventListener('close', () => { clearTimeout(wait); d.remove(); if (back?.isConnected) back.focus({ preventScroll: true }); }); const foot = el('div', 'labPair'); foot.append(go); d.append(top, t, keys, err, foot); d.showModal(); if (!matchMedia('(pointer: coarse)').matches) { t.focus(); t.setSelectionRange(t.value.length, t.value.length); }
}
const spot = TraceSims.LIB.findIndex(q => q.id === 'equation'); TraceSims.LIB.splice(spot, 0, page);
let go = null; Object.assign(window.TraceFormula, {
  seen, put: swap,
  /* The app gives the way to show a page with a state. */
  host(f) { go = f; }, state(id) { const q = LIST().find(e => e.id === id); return q ? { p: start(q.lines, q.answer, q.id), seed: 1 } : null; }, open(id) { const q = this.state(id); if (!q || !go) return false; go(q); /* undo stays within the formula that was opened */ visit++; return true; },
  /* From a fit to its recipe; nothing where the fit has no clear answer. */
  fromFit, use(sim) { const t = fromFit(sim); if (!t || !go) return false; go({ p: start(t, 'y', 'own'), seed: 1 }); visit++; return true; },
  thumb: (host, item) => TraceSims.thumb(host, Object.assign(Object.create(page), { title: item.name, item }))
});
})();
