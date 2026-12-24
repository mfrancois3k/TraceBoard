/* The Lab: four tools a researcher reaches for. Plan a study, see what matters most, analyse your own data, keep and compare runs.
   Everything here runs on the same engine as the charts; nothing leaves the page. */
(() => {
'use strict';
const el = (tag, cls = '', text = '') => { const n = document.createElement(tag); if (cls) n.className = cls; if (text) n.textContent = text; return n; };
const btn = (text, act, cls = '') => { const b = el('button', cls, text); b.type = 'button'; b.addEventListener('click', act); return b; };
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('traceboard-v4:' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('traceboard-v4:' + k, JSON.stringify(v)); } catch {} } };
const whole = n => (Math.round(n) + 0).toLocaleString('en-US').replace('-', '−'), logit = p => Math.log(p / (1 - p)), expit = x => 1 / (1 + Math.exp(-x));
const wilson = (hit, n, z = 1.96) => { const p = hit / n, d = 1 + z * z / n, c = (p + z * z / 2 / n) / d, h = z * Math.sqrt(p * (1 - p) / n + z * z / 4 / n / n) / d; return [c - h, c + h]; };

/* ---------- maths that works for any number of groups ---------- */
const Any = {
  // gain CV over every possible setting, not a sample of them: sd(w′Sw) / mean(w′Sw) for w uniform on the unit sphere.
  cv(S) { const n = S.length; let t = 0, q = 0; for (let i = 0; i < n; i++) { t += S[i][i]; for (let j = 0; j < n; j++) q += S[i][j] ** 2; } return Math.sqrt(Math.max(0, 2 * n / (n + 2) * (q - t * t / n))) / t; },
  // records → sums per area and group, about each group's own average (mid): squares of raw values would lose the digits of a small spread around a large average, and a constant added to every record must change nothing.
  pack(rows) {
    const areas = [...new Set(rows.map(r => r[0]))], groups = [...new Set(rows.map(r => r[1]))], K = areas.length, G = groups.length, ai = new Map(areas.map((a, i) => [a, i])), gi = new Map(groups.map((g, i) => [g, i]));
    const n = new Float64Array(K * G), y = new Float64Array(K * G), yy = new Float64Array(K * G), mid = new Float64Array(G), N = new Float64Array(G), rest = new Float64Array(G); for (const r of rows) N[gi.get(r[1])]++; for (const [, g, v] of rows) { const j = gi.get(g); mid[j] += v / N[j]; } for (const [, g, v] of rows) { const j = gi.get(g); rest[j] += (v - mid[j]) / N[j]; } for (let j = 0; j < G; j++) mid[j] += rest[j]; for (const [a, g, x] of rows) { const j = gi.get(g), q = ai.get(a) * G + j, v = x - mid[j]; n[q]++; y[q] += v; yy[q] += v * v; } return { K, G, n, y, yy, mid, areas, groups, records: rows.length, raw: rows };
  },
  estimate({ K, G, n, y, yy }, w) {
    const N = new Float64Array(G), m = new Float64Array(G), s2 = new Float64Array(G); for (let c = 0; c < K; c++) { const u = w ? w[c] : 1; if (u) for (let g = 0; g < G; g++) { const q = c * G + g; N[g] += u * n[q]; m[g] += u * y[q]; s2[g] += u * yy[q]; } }
    for (let g = 0; g < G; g++) { m[g] /= N[g]; s2[g] = s2[g] / N[g] - m[g] ** 2; } const M = Array.from({ length: G }, () => new Float64Array(G)), z = new Float64Array(G);
    for (let c = 0; c < K; c++) { const u = w ? w[c] : 1; if (!u) continue; for (let g = 0; g < G; g++) z[g] = (y[c * G + g] - m[g] * n[c * G + g]) / N[g]; for (let i = 0; i < G; i++) for (let j = 0; j < G; j++) M[i][j] += u * z[i] * z[j]; }
    for (let i = 0; i < G; i++) for (let j = 0; j < G; j++) M[i][j] *= K / (K - 1) / Math.sqrt(s2[i] / N[i] * s2[j] / N[j]); return { n: N, s2, M, m };
  },
  // A blank: your own records, dealt again at random inside each group. It keeps every area size and every odd value, and breaks only the tie to the area, so the test is exact for any distribution.
  deck(d, e) { const at = new Map(d.areas.map((a, i) => [a, i])), g = new Map(d.groups.map((x, i) => [x, i])), v = Array.from({ length: d.G }, () => []), cell = v.map(() => []), yy = new Float64Array(d.K * d.G); for (const [a, b, x] of d.raw) { const j = g.get(b), z = x - d.mid[j] - e.m[j]; v[j].push(z); cell[j].push(at.get(a) * d.G + j); yy[at.get(a) * d.G + j] += z * z; } return { v: v.map(q => Float64Array.from(q)), cell: cell.map(q => Uint32Array.from(q)), yy }; },
  deal(rng, d, deck) { const y = new Float64Array(d.K * d.G); deck.v.forEach((v, g) => { const at = deck.cell[g]; for (let i = v.length - 1; i > 0; i--) { const j = rng.below(i + 1), x = v[i]; v[i] = v[j]; v[j] = x; } for (let i = 0; i < v.length; i++) y[at[i]] += v[i]; }); return { K: d.K, G: d.G, n: d.n, y, yy: deck.yy, parts: d.parts }; },
  // The other blank, for the test: every record stays in its area and keeps its distance from the group average, and only the side it falls on is dealt again. Each area keeps its own noise, so the test needs no equal noise.
  flip(rng, d, deck) { const y = new Float64Array(d.K * d.G); deck.v.forEach((v, g) => { const at = deck.cell[g]; for (let i = 0; i < v.length; i++) y[at[i]] += rng.uniform() < .5 ? -v[i] : v[i]; }); return { K: d.K, G: d.G, n: d.n, y, yy: deck.yy, parts: d.parts, share: d.share }; },
  // How much of its own noise each area adds to the squares between areas (1 - n/N when every area holds one group).
  shares(d, e) { const { K, G, n } = d, Z = Array.from({ length: G }, (_, g) => { const r = new Float64Array(2 * G); r[g] = e.n[g]; r[G + g] = 1; return r; }), a = new Float64Array(K); for (let c = 0; c < K; c++) { for (let g = 0; g < G; g++) a[c] += n[c * G + g]; for (let g = 0; g < G; g++) for (let h = 0; h < G; h++) Z[g][h] -= n[c * G + g] * n[c * G + h] / a[c]; }
    const used = []; for (let i = 0; i < G; i++) { const v = Z[i][i]; if (v < 1e-9 * e.n[i]) continue; used.push(i); for (let k = 0; k < 2 * G; k++) Z[i][k] /= v; for (let j = 0; j < G; j++) if (j !== i) { const w = Z[j][i]; if (w) for (let k = 0; k < 2 * G; k++) Z[j][k] -= w * Z[i][k]; } }
    return Float64Array.from(a, (m, c) => { let h = 1; for (let g = 0; g < G; g++) h -= n[c * G + g] / e.n[g]; for (const i of used) for (const j of used) h += Z[i][G + j] * ((i === j ? n[c * G + i] : 0) - n[c * G + i] * n[c * G + j] / m); return h; }); },
  // Squares between areas, and the noise of each area (an area with one record borrows the pooled noise).
  squares(d, e) { const { K, G, n, y, yy } = d, h = d.share ||= this.shares(d, e), size = new Float64Array(K), noise = new Float64Array(K); let sum = 0, df = 0, own = 0; for (let c = 0; c < K; c++) { let a = 0, t = 0, q = 0; for (let g = 0; g < G; g++) { const o = c * G + g, m = e.m[g]; a += n[o]; t += y[o] - m * n[o]; q += yy[o] - 2 * m * y[o] + m * m * n[o]; } size[c] = a; if (a < 2) continue; q = Math.max(0, q - t * t / a); sum += q; df += a - 1; noise[c] = q / (a - 1); } for (let c = 0; c < K; c++) { if (size[c] < 2) noise[c] = sum / df; own += h[c] * noise[c]; } return { between: this.left(d, e, () => 0) - this.left(d, e, a => 1 / a), own, sum, df, size, noise, h }; },
  // The first over what the second would give: 1 on average when areas share nothing, whatever their noise.
  ratio(d, e) { const { between, own } = this.squares(d, e); return between / own; },
  // The difference between groups i and j with its 95% interval and p value, each area counting once: a paired t test over the areas that hold both, or Welch's t test on area averages when none does. Only the reason when a single area holds both, or too few areas are left.
  effect(d, i, j) { const { K, G, n, y, yy, mid } = d, apart = mid[j] - mid[i], q = window.TraceSims.fn, a = [], b = [], both = []; for (let c = 0; c < K; c++) { const u = c * G + i, v = c * G + j; if (n[u]) a.push(y[u] / n[u]); if (n[v]) b.push(y[v] / n[v]); if (n[u] && n[v]) both.push(y[v] / n[v] - y[u] / n[u]); }
    const sum = x => { const m = x.reduce((s, v) => s + v, 0) / x.length; return [m, x.reduce((s, v) => s + (v - m) ** 2, 0) / (x.length - 1) / x.length, x.length - 1]; }; let diff, se, df; if (both.length > 1) { const [m, v, f] = sum(both); diff = m + apart; se = Math.sqrt(v); df = f; } else if (both.length) return { why: 'only 1 area holds both groups' }; else if (a.length < 2 || b.length < 2) return { why: `${d.groups[a.length < 2 ? i : j]} is in only 1 area` }; else { const [m, v, f] = sum(a), [k, w, g] = sum(b); diff = k - m + apart; se = Math.sqrt(v + w); df = (v + w) ** 2 / (v * v / f + w * w / g); }
    let N = 0, q2 = 0; for (let c = 0; c < K; c++) for (const g of [i, j]) { N += n[c * G + g]; q2 += yy[c * G + g]; } /* what rounding alone would leave */ if (!(se > 1e-12 * Math.sqrt(q2 / N) + 2 ** -53 * Math.max(Math.abs(mid[i]), Math.abs(mid[j])))) return { why: 'areas do not vary, so there is no margin of error' }; const t = diff / se, wide = q.tq(.975, df) * se; return { diff, lo: diff - wide, hi: diff + wide, p: q.ibeta(df / 2, .5, df / (df + t * t)), t, df, se, paired: both.length > 1, areas: both.length > 1 ? both.length : a.length + b.length }; },
  // How much the difference between groups i and j itself varies between the areas that hold both: the variance of the paired differences less what the noise inside areas adds to it. A few areas say little about it, so it comes with its upper 80% limit (Satterthwaite's degrees of freedom), which is what a plan uses.
  spread(d, i, j, noise) { const { K, G, n, y, yy } = d, A = []; let all = 0, free = 0; for (let c = 0; c < K; c++) { const u = c * G + i, v = c * G + j; if (!n[u] || !n[v]) continue; const q = Math.max(0, yy[u] - y[u] ** 2 / n[u] + yy[v] - y[v] ** 2 / n[v]), f = n[u] + n[v] - 2; all += q; free += f; A.push({ gap: y[v] / n[v] - y[u] / n[u], h: 1 / n[u] + 1 / n[v], s: f && q / f }); }
    const k = A.length, v = A.map(a => a.h * (!free ? noise : a.s || all / free)), mid = A.reduce((s, a) => s + a.gap, 0) / k, own = A.reduce((s, a) => s + (a.gap - mid) ** 2, 0) / (k - 1), low = v.reduce((s, x) => s + x, 0) / k, { igam } = window.TraceSims.fn;
    const bar = f => { let a = 0, b = f; for (let q = 0; q < 50; q++) { const c = (a + b) / 2; igam(f / 2, c / 2) < .2 ? a = c : b = c; } return (a + b) / 2 / f; }, over = t => { let e = 0, q = 0; for (const x of v) { e += x + t; q += (x + t) ** 2; } return own - e / k * bar(e * e * (k - 1) ** 2 / (k * k * (q * (1 - 2 / k) + e * e / k / k))); };
    let a = 0, b = own || 1; if (over(0) <= 0) b = 0; else { while (over(b) > 0) b *= 2; for (let q = 0; q < 50; q++) { const c = (a + b) / 2; over(c) > 0 ? a = c : b = c; } } return { k, est: Math.sqrt(Math.max(0, own - low)), top: Math.sqrt(b) }; },
  // Do areas differ in noise? Brown and Forsythe's test on distances from each area's median.
  uneven(d, e) { const at = new Map(d.areas.map((a, i) => [a, i])), g = new Map(d.groups.map((x, i) => [x, i])), v = d.areas.map(() => []); for (const [a, b, x] of d.raw) v[at.get(a)].push(x - d.mid[g.get(b)] - e.m[g.get(b)]); let N = 0, K = 0, all = 0, own = 0, mid = 0; for (const x of v) { if (x.length < 3) continue; x.sort((a, b) => a - b); const h = x.length >> 1, m = x.length % 2 ? x[h] : (x[h - 1] + x[h]) / 2; let s = 0, q = 0; for (const y of x) { const z = Math.abs(y - m); s += z; q += z * z; } N += x.length; K++; all += s; mid += s * s / x.length; own += q - s * s / x.length; } return K < 2 || !(own > 0) ? 1 : 1 - window.TraceSims.fn.fcdf((mid - all * all / N) / (K - 1) / (own / (N - K)), K - 1, N - K); },
  // Areas that hang together through the groups they share: one part when every area holds every group, one per group when each holds one.
  parts({ K, G, n }) { const up = Array.from({ length: K + G }, (_, i) => i), root = i => { while (up[i] !== i) i = up[i]; return i; }; for (let c = 0; c < K; c++) for (let g = 0; g < G; g++) if (n[c * G + g]) up[root(c)] = root(K + g); const m = new Map(); for (let c = 0; c < K; c++) { let a = 0; for (let g = 0; g < G; g++) a += n[c * G + g]; const k = root(c), o = m.get(k) || [0, 0]; o[0] += a; o[1] += a * a; m.set(k, o); } return Object.assign([...m.values()], { at: Array.from({ length: K }, (_, c) => [...m.keys()].indexOf(root(c))) }); },
  // Squares left over once the group averages are fitted, when an area of n records is weighted by phi(n): 0 ignores areas, 1/n removes them.
  left({ K, G, n, y, yy }, e, phi) { const A = Array.from({ length: G }, (_, g) => { const r = new Float64Array(G); r[g] = e.n[g]; return r; }), b = new Float64Array(G), z = new Float64Array(G); let q = 0; for (let c = 0; c < K; c++) { let a = 0, t = 0; const o = c * G; for (let g = 0; g < G; g++) { const k = n[o + g], m = e.m[g]; a += k; t += z[g] = y[o + g] - m * k; q += yy[o + g] - 2 * m * y[o + g] + m * m * k; } if (!a) continue; const f = phi(a); q -= f * t * t; for (let g = 0; g < G; g++) { const k = n[o + g]; if (!k) continue; b[g] += z[g] - f * k * t; for (let h = 0; h < G; h++) A[g][h] -= f * k * n[o + h]; } }
    for (let i = 0; i < G; i++) { const p = A[i][i]; if (p < 1e-9 * e.n[i]) continue; for (let j = i + 1; j < G; j++) { const r = A[j][i] / p; for (let k = i; k < G; k++) A[j][k] -= r * A[i][k]; b[j] -= r * b[i]; } q -= b[i] ** 2 / p; } return q; },
  // Intraclass correlation (group averages removed). Every area keeps its own noise: the squares between areas, less what each area's noise adds to them, give the spread of the areas. The interval compares those squares with what a given spread would make of them, on an F scale with Satterthwaite's degrees of freedom.
  icc(d, e, more = false) { const { K, G, n } = d, P = d.parts ||= this.parts(d), { between, own, sum, df, size, noise, h } = this.squares(d, e); let N = 0, sq = 0, held = 0, all = 0; for (let c = 0; c < K; c++) { const a = size[c]; N += a; sq += a * a; all += a * noise[c]; for (let g = 0; g < G; g++) held += n[c * G + g] ** 2 / e.n[g]; }
    all /= N; const reach = N - held, v1 = K - P.length, v2 = N - K - G + P.length, spread = (between - own) / reach, icc = spread / (spread + all); if (!more) return { icc };
    const q = window.TraceSims.fn, past = (r, u) => { const t = all * r / (1 - r), E = own + reach * t, w = new Float64Array(P.length); let tr = 0, f2 = 0, lone = 0; for (let c = 0; c < K; c++) { const x = size[c] * t + noise[c], f = 1 - h[c]; tr += x * x * (1 - 2 * f); w[P.at[c]] += x * f; const own = (h[c] + reach * r / (1 - r) * size[c] / N) * noise[c]; if (size[c] > 1) f2 += own * own / (size[c] - 1); else lone += own; } for (const x of w) tr += x * x; f2 += lone * lone / df; return between / E > q.fq(u, E * E / tr, E * E / f2); }, edge = u => { if (!past(0, u)) return 0; let a = 0, b = 1 - 1e-9; for (let i = 0; i < 40; i++) { const r = (a + b) / 2; past(r, u) ? a = r : b = r; } return (a + b) / 2; };
    return { icc, lo: edge(.975), hi: edge(.025), top: edge(.2), F: between / v1 / ((this.left(d, e, a => 1 / a)) / v2), v1, v2, noise: all, spread, nested: P.length === G && G > 1, size: N / K, uneven: Math.sqrt(Math.max(0, K * sq / N / N - 1)), deff: Math.max(1, 1 + (sq / N - 1) * Math.max(0, icc)), N }; },
  build({ n, s2, M }, c, h, d) { return M.map((r, i) => Array.from(r, (x, j) => (d ? x : i === j ? 1 : 0) * Math.sqrt((h ? s2[i] * s2[j] : 1) / (c ? n[i] * n[j] : 1)))); },
  versions(e) { return Array.from({ length: 8 }, (_, q) => this.cv(this.build(e, q >> 2 & 1, q >> 1 & 1, q & 1))); }
};

/* ---------- reading a table someone pasted ---------- */
const AREA = /site|clinic|school|hospital|cluster|area|cent(re|er)|block|batch|region|plot|\blab|ward|village|farm|field|litter|family|class|practice/, WEAK = /subject|participant|patient|person|animal|\bid\b|_id|record|^#|row/, GROUP = /group|\barm|treat|condition|dose|level|variety|random|alloc|intervention/, VALUE = /outcome|score|value|response|result|endpoint|yield|measure|final|post|follow/, EARLY = /baseline|\bpre|before|\bage\b|week|date|time|visit/;
/* 1,000 is a thousand in a quoted CSV cell, and in a tabbed table when every such number reads that way. */
const THOUSANDS = /^-?[1-9]\d{0,2}(,\d{3})+$/;
function parse(text, map = null) {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/).filter(l => l.trim()); if (lines.length < 3) throw Error('Paste at least a few rows.');
  const cutBy = ch0 => l => { const out = []; let cell = '', q = false; for (const ch of l) { if (ch === '"') q = !q; else if (ch === ch0 && !q) { out.push(cell.trim()); cell = ''; } else cell += ch; } out.push(cell.trim()); return out; }, sep = ['\t', ';', ','].map(s => [s, cutBy(s)(lines[0]).length]).sort((a, b) => b[1] - a[1])[0];
  if (sep[1] < 3) throw Error('It needs three columns: area, group, value.'); const comma = lines.slice(1).flatMap(cutBy(sep[0])).map(x => x.replace(/\s*%$/, '')).filter(x => /^-?\d[\d,]*$/.test(x) && x.includes(',')), big = sep[0] !== ';' && comma.every(x => THOUSANDS.test(x)), val = s => { s = String(s ?? '').replace(/−/g, '-').replace(/(\d)\s*%$/, '$1'); if (/^-?\d{1,3}(,\d{3})+\.\d+$/.test(s) || (big && THOUSANDS.test(s))) s = s.replace(/,/g, ''); else if (sep[0] !== ',' && /^-?\d+(\.\d{3})*,\d+$/.test(s)) s = s.replace(/\./g, '').replace(',', '.'); return s === '' ? NaN : +s; }, ok = x => Number.isFinite(val(x)), rows = lines.map(cutBy(sep[0])), first = rows[0], body = rows.slice(1), w = first.length, low = first.map(s => s.toLowerCase());
  const isHead = body.some(r => r.slice(1).some(ok)) && (first.slice(1).every(c => !ok(c)) || (first.slice(1).every(c => /%$/.test(c)) && !body[0].slice(1).some(c => /%$/.test(c))) || AREA.test(low[0]) || (!ok(first[0]) && body.every(r => ok(r[0])))), data = isHead ? body : rows, head = isHead ? first.map((h, i) => h || 'Column ' + (i + 1)) : first.map((_, i) => 'Column ' + (i + 1)), H = isHead ? low : first.map(() => '');
  const stat = head.map((_, c) => { const v = data.map(r => r[c] ?? '').filter(x => x !== '' && !/^(na|nan|null|n\/a|\.|-)$/i.test(x)); return { n: v.length, kinds: new Set(v).size, num: v.length ? v.filter(ok).length / v.length : 0 }; });
  const area = c => (AREA.test(H[c]) ? 10 : WEAK.test(H[c]) ? 2 : 0) + (stat[c].kinds >= 5 ? 2 : -6) + (stat[c].kinds < stat[c].n ? 3 : -7) - c * .2, group = c => (GROUP.test(H[c]) ? 10 : 0) + (stat[c].kinds >= 2 && stat[c].kinds <= 12 ? 4 : -8) - (WEAK.test(H[c]) ? 6 : 0) - Math.abs(c - 1) * .1, value = c => stat[c].num < .8 ? -99 : (VALUE.test(H[c]) || /^[xy]$/.test(H[c]) ? 10 : 0) - (EARLY.test(H[c]) ? 6 : 0) - (WEAK.test(H[c]) || AREA.test(H[c]) || GROUP.test(H[c]) ? 9 : 0) + Math.min(3, stat[c].kinds / 5) + c * .1;
  if (!map) { const named = H.some(h => GROUP.test(h)) && H.some(h => VALUE.test(h)), numbers = stat.slice(1).every(q => q.num >= .8); if (numbers && !named && (stat[0].kinds === stat[0].n || (w > 3 && !H.some(h => GROUP.test(h) || VALUE.test(h))))) map = { a: 0, g: -1, v: -1 }; else { let best = -1e9; for (let a = 0; a < w; a++) for (let g = 0; g < w; g++) if (g !== a) for (let v = 0; v < w; v++) if (v !== a && v !== g) { const q = area(a) + group(g) + value(v); if (q > best) { best = q; map = { a, g, v }; } } } }
  const out = []; let skipped = 0; if (map.g < 0) data.forEach(r => head.forEach((h, c) => { if (c === map.a) return; ok(r[c]) && r[map.a] ? out.push([r[map.a], h, val(r[c])]) : skipped++; })); else for (const r of data) ok(r[map.v]) && r[map.a] && r[map.g] ? out.push([r[map.a], r[map.g], val(r[map.v])]) : skipped++;
  const fail = m => { const x = Error(m); x.head = head; x.map = map; throw x; }; if (!out.length) fail(`“${head[map.v] ?? 'Value'}” holds no numbers.`); const d = Any.pack(out); Object.assign(d, { skipped, head, map, raw: out }); if (d.G < 2) fail('It needs at least two groups.'); if (d.G > 12) fail(`“${head[map.g] ?? 'Group'}” has ${d.G} different groups. It can take up to 12.`); if (d.K < 5) fail('It needs at least 5 areas. This has ' + d.K + '.');
  for (let i = 0; i < d.G; i++) { let n = 0; for (let c = 0; c < d.K; c++) n += d.n[c * d.G + i]; if (n < 3) fail('Group “' + d.groups[i] + '” has too few records.'); } const top = d.groups.map(() => 0), same = d.groups.map(() => true), one = new Map(), at = new Map(d.groups.map((g, i) => [g, i])); for (const [, g, v] of out) { const i = at.get(g); top[i] = Math.max(top[i], Math.abs(v)); if (!one.has(i)) one.set(i, v); else if (one.get(i) !== v) same[i] = false; } if (same.some(Boolean)) fail('One group has the same value every time, so its noise is zero.');
  /* a number holds about 16 digits; a spread in the last of them is rounding, not noise */
  Any.estimate(d).s2.forEach((x, i) => { if (!(Math.sqrt(x) > 10 * 2 ** -52 * top[i])) fail(`Group “${d.groups[i]}” varies only past the 15th digit, which is lost here. Take the same number off every value first.`); });
  let N = 0; for (const n of d.n) N += n; d.parts = Any.parts(d); if (N - d.K - d.G + d.parts.length < 2 || d.parts.length >= d.K) fail(`Nearly every “${head[map.a]}” has one record, so there is nothing to compare inside an area. Pick another column for Area.`); return d;
}
function example() { const rng = E.makeRng(2024), out = ['clinic,treatment,score'], names = ['Control', 'Low', 'Medium', 'High'], sd = [1, 1.1, 1.3, 1.5], size = [9, 7, 6, 4]; for (let c = 1; c <= 24; c++) { const shift = .42 * rng.normal(); names.forEach((g, i) => { for (let k = 0; k < size[i] + rng.below(3) - 1; k++) out.push(['C' + String(c).padStart(2, '0'), g, (10 + .3 * i + shift + sd[i] * rng.normal()).toFixed(2)].join()); }); } return out.join('\n'); }

/* ---------- saving a file: through the host when the page is shown inside one, else an ordinary download ---------- */
const host_ = (async () => { try { return await window.claude?.use?.('downloads') || null; } catch { return null; } })();
async function saveFile(filename, data) {
  const via = await Promise.race([host_, new Promise(r => setTimeout(r, 1200, null))]);
  if (via) { await via.save({ filename, data }); return true; }
  const a = el('a'); a.href = URL.createObjectURL(data); a.download = filename; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); return true;
}
const fileName = (t, ext) => (String(t || 'traceboard').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 48) || 'traceboard') + '.' + ext, EXT = { Python: ['py', 'text/x-python'], R: ['r', 'text/plain'], LaTeX: ['tex', 'text/plain'], CSV: ['csv', 'text/csv'], Methods: ['txt', 'text/plain'] };
function saveButton(name, get, cls = '') { const b = btn(name, async () => { try { await saveFile(...await get()); } catch { b.textContent = 'Not saved'; setTimeout(() => { b.textContent = name; }, 1600); } }, cls); return b; }
const textFile = (title, k, text) => { const [ext, type] = EXT[k] || ['txt', 'text/plain']; return [fileName(title, ext), new Blob([text], { type })]; };

/* ---------- a dialog, and copying that also works where the clipboard is locked ---------- */
function sheet(title) { const d = el('dialog', 'sheet modal labDialog'), h = el('h2', '', title), back = document.activeElement; h.id = 'lab-cap'; d.setAttribute('aria-labelledby', h.id); const top = el('div', 'labTop'); top.append(h, btn('Close', () => d.close(), 'minor')); d.append(top); d.addEventListener('close', () => { d.remove(); if (back?.isConnected) back.focus({ preventScroll: true }); }); d.addEventListener('click', e => { if (e.target === d) { const r = d.getBoundingClientRect(); if (e.clientY < r.top || e.clientY > r.bottom || e.clientX < r.left || e.clientX > r.right) d.close(); } }); document.body.append(d); return d; }
async function copy(area, b) { let ok = false; try { await navigator.clipboard.writeText(area.value); ok = true; } catch { area.focus(); area.select(); try { ok = document.execCommand('copy'); } catch {} } const was = b.dataset.was || (b.dataset.was = b.textContent); b.textContent = ok ? 'Copied' : 'Selected. Press copy.'; clearTimeout(b.t); b.t = setTimeout(() => { b.textContent = was; }, 1800); }
/* One file, whatever it holds. It opens where it can be used; with two uses it asks, with none it says why. */
function upload(go) {
  const pick = el('input'); pick.type = 'file'; pick.accept = '.csv,.tsv,.txt,text/csv,text/plain'; pick.hidden = true; document.body.append(pick); pick.addEventListener('cancel', () => pick.remove());
  pick.addEventListener('change', async () => {
    const f = pick.files[0]; pick.remove(); if (!f) return; const tell = (why, uses = []) => { const s = sheet('Upload data'), row = el('div', 'labRow labUses'), note = el('p', uses.length ? 'labFound' : 'labErr', why); if (!uses.length) note.setAttribute('role', 'alert'); uses.forEach(([n, act]) => row.append(btn(n, () => { s.close(); act(); }, 'primary'))); if (!uses.length) row.append(btn('Choose another file', () => { s.close(); upload(go); }, 'primary')); s.append(el('p', 'labFile', f.name), note, row); s.showModal(); row.firstChild.focus(); };
    if (f.size > 2e7) return tell('That file is over 20 MB.'); let text = ''; try { text = await f.text(); } catch { return tell('That file could not be read.'); }
    if (/^PK|^\xD0\xCF|\0/.test(text.slice(0, 400)) || /\.(xlsx?|numbers|ods|pdf)$/i.test(f.name)) return tell('This is not a plain table. In your spreadsheet, save it as CSV, then upload that.');
    let ready = false, head = null, table = null, why = ''; try { ready = !!parse(text); } catch (x) { head = x.head; why = x.message; } try { table = window.TraceFit.table(text); } catch (x) { why ||= x.message; }
    const uses = [...(ready || head ? [['Compare groups', () => go('groups', text, ready)]] : []), ...(table ? [['Fit a curve', () => go('curve', text)]] : [])];
    if (uses.length === 1) uses[0][1](); else if (uses.length) tell(`${table.rows.length.toLocaleString('en-US')} rows · ${table.head.slice(0, 5).join(', ')}${table.head.length > 5 ? ` and ${table.head.length - 5} more` : ''}`, uses); else tell(text.trim() ? 'It needs a heading row and at least two columns of numbers, or an area, a group and a value in each row.' : 'That file is empty.');
  }); pick.click();
}
let toastTimer; function toast(text) { let t = document.querySelector('.labToast'); if (!t) { t = el('div', 'labToast'); t.setAttribute('role', 'status'); document.body.append(t); } t.textContent = text; void t.offsetWidth; t.classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('on'), 2200); }

/* ---------- exporting: the matrix as code that gives the same number ---------- */
const fix = x => +x.toPrecision(8);
function code(kind, { name, rows, cv }) {
  const n = rows.length, r = rows.map(q => Array.from(q, fix));
  if (kind === 'CSV') return r.map(q => q.join(',')).join('\n');
  if (kind === 'LaTeX') return `% ${name}. Gain CV = ${cv.toFixed(3)}\n${name.replace(/[^A-Za-z].*$/, '') || 'S'} = \\begin{bmatrix}\n${rows.map(q => '  ' + Array.from(q, x => x.toFixed(2)).join(' & ')).join(' \\\\\n')}\n\\end{bmatrix}`;
  if (kind === 'Python') return `import numpy as np\n\n# ${name}\nS = np.array([\n${r.map(q => '    [' + q.join(', ') + ']').join(',\n')},\n])\n\n` + `# Exact over every setting on the unit sphere\nn, t = len(S), np.trace(S)\ngain_cv = np.sqrt(2 * n / (n + 2) * ((S * S).sum() - t**2 / n)) / t` + `\nprint(round(gain_cv, 3))   # ${cv.toFixed(3)}\n`;
  return `# ${name}\nS <- matrix(c(\n${r.map(q => '  ' + q.join(', ')).join(',\n')}\n), nrow = ${n}, byrow = TRUE)\n\n` + `# Exact over every setting on the unit sphere\nn <- nrow(S); t <- sum(diag(S))\ngain_cv <- sqrt(2 * n / (n + 2) * (sum(S^2) - t^2 / n)) / t` + `\nround(gain_cv, 3)   # ${cv.toFixed(3)}\n`;
}
function picture(matrix, canvas, title) {
  if (canvas) matrix = null;
  const c = document.createElement('canvas'), g = c.getContext('2d'), font = '"Segoe UI", Inter, system-ui, sans-serif', pad = 48;
  if (matrix) { const n = matrix.rows.length, z = Math.max(54, 480 / n); c.width = 2 * (pad * 2 + z * n); c.height = 2 * (pad * 2 + 92 + z * n); g.scale(2, 2); g.fillStyle = color.surface; g.fillRect(0, 0, c.width, c.height); matrix.rows.forEach((r, i) => Array.from(r).forEach((x, j) => { const t = toneSize(x); g.fillStyle = css(t); g.fillRect(pad + j * z + 1, 84 + i * z + 1, z - 2, z - 2); g.fillStyle = over(t); g.font = `500 ${n > 6 ? 16 : 20}px ${font}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(num(x, 2), pad + (j + .5) * z, 84 + (i + .5) * z); })); g.textAlign = 'left'; g.fillStyle = color.ink; g.font = `600 22px ${font}`; g.fillText(title, pad, 48); g.font = `600 30px ${font}`; g.fillText(num(matrix.cv, 3), pad, 84 + z * n + 44); g.font = `400 16px ${font}`; g.fillStyle = color.ink2; g.fillText('gain CV', pad + 92, 84 + z * n + 46); }
  else { const k = canvas.ratio || canvas.width / canvas.clientWidth; c.width = canvas.width + pad * k; c.height = canvas.height + 90 * k; g.fillStyle = color.surface; g.fillRect(0, 0, c.width, c.height); g.scale(k, k); g.fillStyle = color.ink; g.font = `600 18px ${font}`; g.fillText(title, pad / 2, 38); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(canvas, pad / 2 * k, 62 * k); }
  return c.toDataURL('image/png');
}
/* Your records, the estimate and the same seeded blanks, so the script prints the numbers on the screen. */
function recordsCode(d, blanks, seed) { const ai = new Map(d.areas.map((a, i) => [a, i])), gi = new Map(d.groups.map((g, i) => [g, i])); return `import math
import numpy as np
from scipy import stats
# area number, group number, value. Groups: ${d.groups.map((g, i) => i + ' ' + g.replace(/[\r\n]/g, ' ')).join(', ')}
rows = """${d.raw.map(([a, g, v]) => [ai.get(a), gi.get(g), v].join()).join(' ')}"""
rows = [(int(a), int(g), float(v)) for a, g, v in (r.split(",") for r in rows.split())]
K, G, B, SEED = ${d.K}, ${d.G}, ${blanks}, ${seed}
N = [sum(1 for r in rows if r[1] == g) for g in range(G)]; mean = [math.fsum(r[2] for r in rows if r[1] == g) / N[g] for g in range(G)]
value = [[r[2] - mean[g] for r in rows if r[1] == g] for g in range(G)]; place = [[r[0] for r in rows if r[1] == g] for g in range(G)]
n = [[0] * G for _ in range(K)]
for a, g, _ in rows: n[a][g] += 1
size = [sum(r) for r in n]; total = sum(v * v for x in value for v in x)

def uniform(seed):  # the generator Traceboard uses
    a, b, c, k = seed, 0x9e3779b9, 0x243f6a88, 1; M = 0xffffffff
    for i in range(10 ** 12):
        t = (a + b + k) & M; a, b, c, k = b ^ (b >> 9), (c + (c << 3)) & M, (((c << 21) | (c >> 11)) + t) & M, (k + 1) & M
        if i >= 16: yield (t + .5) / 4294967296

def sums():
    y = [[0.0] * G for _ in range(K)]
    for g in range(G):
        for a, v in zip(place[g], value[g]): y[a][g] += v
    return y

def left(y, phi):  # squares left once group averages are fitted, areas weighted by phi(size)
    A = [[N[i] * (i == j) for j in range(G)] for i in range(G)]; b = [0.0] * G; q = total
    for r, s, m in zip(n, y, size):
        f, t = phi(m), sum(s); q -= f * t * t
        for i in range(G):
            if r[i]:
                b[i] += s[i] - f * r[i] * t
                for j in range(G): A[i][j] -= f * r[i] * r[j]
    for i in range(G):
        if A[i][i] < 1e-9 * N[i]: continue
        for j in range(i + 1, G):
            w = A[j][i] / A[i][i]; b[j] -= w * b[i]
            for k in range(i, G): A[j][k] -= w * A[i][k]
        q -= b[i] ** 2 / A[i][i]
    return q

def cv(S):
    t = sum(S[i][i] for i in range(G)); q = sum(x * x for r in S for x in r); return math.sqrt(max(0, 2 * G / (G + 2) * (q - t * t / G))) / t

def gain(y):  # gain CV of the covariance of the group averages
    return cv([[sum(s[i] * s[j] for s in y) / N[i] / N[j] * K / (K - 1) for j in range(G)] for i in range(G)])

def squares(y):  # squares between areas, what the areas' own noise adds to them, and the noise of each area
    m = [sum(s[g] for s in y) / N[g] for g in range(G)]; noise = []; both = 0
    for r, s, q, k in zip(n, y, square, size):
        t = sum(s) - sum(a * b for a, b in zip(m, r)); q = max(0, sum(q[g] - 2 * m[g] * s[g] + m[g] ** 2 * r[g] for g in range(G)) - t * t / k)
        both += q; noise.append(q / (k - 1) if k > 1 else None)
    noise = [both / (len(rows) - K) if v is None else v for v in noise]
    return left(y, lambda m: 0) - left(y, lambda m: 1 / m), sum(h * v for h, v in zip(share, noise)), noise

def ratio(y): between, own, _ = squares(y); return between / own

square = [[0.0] * G for _ in range(K)]; Z = np.diag(np.array(N, float)); D = []
for g in range(G):
    for a, v in zip(place[g], value[g]): square[a][g] += v * v
for r, k in zip(n, size): D.append(np.diag(r) - np.outer(r, r) / k); Z -= np.outer(r, r) / k
Z = np.linalg.pinv(Z, rcond=1e-9, hermitian=True) if abs(Z).max() > 1e-9 * max(N) else Z * 0
share = [1 - sum(x / y for x, y in zip(r, N)) + float((Z * q).sum()) for r, q in zip(n, D)]
part = ${JSON.stringify(d.parts.at).replace(/,/g, ', ')}  # areas that share a group
y = sums(); between, own, noise = squares(y); usual = sum(k * v for k, v in zip(size, noise)) / len(rows)
reach = len(rows) - sum(n[c][g] ** 2 / N[g] for c in range(K) for g in range(G)); between_sd2 = (between - own) / reach
def past(r, u):  # squares between areas against what this ICC would make of them, on an F scale
    t = usual * r / (1 - r); E = own + reach * t; x = [k * t + v for k, v in zip(size, noise)]; w = [0] * (max(part) + 1)
    for q, h, a in zip(x, share, part): w[a] += q * (1 - h)
    each = [(h + reach * r / (1 - r) * k / len(rows)) * v for h, k, v in zip(share, size, noise)]; lone = sum(e for e, k in zip(each, size) if k < 2)
    below = sum(e * e / (k - 1) for e, k in zip(each, size) if k > 1) + lone ** 2 / (len(rows) - K)
    return between / E > stats.f.ppf(u, E * E / (sum(q * q * (2 * h - 1) for q, h in zip(x, share)) + sum(q * q for q in w)), E * E / below)
def edge(u):
    a, b = 0, 1 - 1e-9
    if not past(0, u): return 0
    for _ in range(40):
        r = (a + b) / 2
        if past(r, u): a = r
        else: b = r
    return (a + b) / 2

real = ratio(y); start = [list(x) for x in value]; u = uniform(SEED + 1); above = 0
for _ in range(B):  # blanks for the test: every record keeps its area and its distance from the group average, on a random side
    value = [[-v if next(u) < .5 else v for v in x] for x in start]; above += ratio(sums()) >= real * (1 - 1e-9)
value = start; real = gain(y); u = uniform(SEED); extra = 0
for _ in range(B):  # blanks for the gain CV: your records dealt again at random inside each group
    for x in value:
        for i in range(len(x) - 1, 0, -1):
            j = int(next(u) * (i + 1)); x[i], x[j] = x[j], x[i]
    extra += gain(sums()) ** 2 / B
extra -= cv([[sum(v * v for v in value[i]) / N[i] ** 2 if i == j else 0 for j in range(G)] for i in range(G)]) ** 2
print("ICC", f"{between_sd2 / (between_sd2 + usual):.3f}"); print("95% interval", f"{edge(.975):.2f} to {edge(.025):.2f}", "(if noise is normal)")
print("p", f"{(1 + above) / (B + 1):.3f}", "(areas may differ in noise)"); print("gain CV, blanks removed", f"{math.sqrt(max(0, real ** 2 - extra)):.3f}")${d.G > 4 ? '' : `

# difference from the first group, each area counting once
names = ${JSON.stringify(d.groups)}
average = [{a: math.fsum(r[2] - mean[0] for r in rows if r[:2] == (a, g)) / n[a][g] for a in range(K) if n[a][g]} for g in range(G)]
for g in range(1, G):
    a, b = average[0], average[g]; both = sorted(set(a) & set(b))
    if len(both) > 1: t = stats.ttest_rel([b[c] for c in both], [a[c] for c in both]); se = math.sqrt(np.var([b[c] - a[c] for c in both], ddof=1) / len(both))
    elif both or min(len(a), len(b)) < 2: print(names[g], "-", names[0], "not given:", "only 1 area holds both groups" if both else "a group is in only 1 area"); continue
    else: t = stats.ttest_ind(list(b.values()), list(a.values()), equal_var=False); se = math.sqrt(sum(np.var(list(x.values()), ddof=1) / len(x) for x in (a, b)))
    ci = t.confidence_interval(); middle = (ci.low + ci.high) / 2
    k = max(0, 1 - math.floor(math.log10(se)))  # decimals: two digits of the standard error
    print(names[g], "-", names[0], *(f"{x:.{k}f}" if k < 7 else f"{round(float(x), k):g}" for x in (middle, ci.low, ci.high)), "p", float(f"{t.pvalue:.3g}"), "from", len(both) or len(a) + len(b), "areas")`}
`; }
function recordsR(d, blanks) { const ai = new Map(d.areas.map((a, i) => [a, i + 1])), gi = new Map(d.groups.map((g, i) => [g, i + 1])); return `# area number, group number, value. Groups: ${d.groups.map((g, i) => i + 1 + ' ' + g.replace(/[\r\n]/g, ' ')).join(', ')}
d <- read.csv(header = FALSE, col.names = c("area", "group", "value"), text = "
${d.raw.map(([a, g, v]) => [ai.get(a), gi.get(g), v].join()).join('\n')}")
n <- unclass(table(d$area, d$group)); size <- rowSums(n); N <- colSums(n); G <- ncol(n)
r <- d$value - ave(d$value, d$group)               # take out the group averages
left <- function(r, phi) {                         # squares left once group averages are fitted, areas weighted by phi(size)
  s <- matrix(0, nrow(n), G); t <- rowsum(r, (d$group - 1) * nrow(n) + d$area); s[as.integer(rownames(t))] <- t
  t <- rowSums(s); f <- phi(size); b <- colSums(s) - colSums(f * n * t); x <- qr.coef(qr(diag(N) - crossprod(n, f * n)), b); x[is.na(x)] <- 0
  sum(r^2) - sum(f * t^2) - sum(b * x)
}
D <- diag(N, G) - crossprod(n / sqrt(size)); e <- eigen(D, symmetric = TRUE); ok <- e$values > 1e-9 * max(N)
W <- e$vectors[, ok, drop = FALSE] %*% (t(e$vectors[, ok, drop = FALSE]) / e$values[ok])
share <- sapply(seq_len(nrow(n)), function(i) 1 - sum(n[i, ] / N) + sum(W * (diag(n[i, ], G) - outer(n[i, ], n[i, ]) / size[i])))
area <- as.integer(factor(d$area))
squares <- function(r) {                           # squares between areas, and the noise of each area
  r <- r - ave(r, d$group); q <- pmax(0, rowsum(r^2, area)[, 1] - rowsum(r, area)[, 1]^2 / size)
  list(between = left(r, function(m) 0 * m) - left(r, function(m) 1 / m), noise = ifelse(size > 1, q / pmax(1, size - 1), sum(q) / sum(size - 1)))
}
ratio <- function(r) { s <- squares(r); s$between / sum(share * s$noise) }   # over what each area's own noise would give
part <- c(${d.parts.at.map(x => x + 1).join(', ')})   # areas that share a group
s <- squares(r); own <- sum(share * s$noise); usual <- sum(size * s$noise) / sum(size); reach <- nrow(d) - sum(t(n^2) / N); spread <- (s$between - own) / reach
past <- function(p, u) {                           # squares between areas against what this ICC would make of them, on an F scale
  t <- usual * p / (1 - p); E <- own + reach * t; x <- size * t + s$noise; each <- (share + reach * p / (1 - p) * size / sum(size)) * s$noise; one <- size < 2
  below <- sum((each^2 / (size - 1))[!one]) + sum(each[one])^2 / sum(size - 1)
  s$between / E - qf(u, E^2 / (sum(x^2 * (2 * share - 1)) + sum(tapply(x * (1 - share), part, sum)^2)), E^2 / below)
}
edge <- function(u) if (past(0, u) <= 0) 0 else uniroot(function(p) past(p, u), c(0, 1 - 1e-9), tol = 1e-9)$root
set.seed(1); real <- ratio(r)                      # blanks: every record keeps its area and its distance from the group average, on a random side
above <- sum(replicate(${blanks}, ratio(r * sample(c(-1, 1), length(r), TRUE)) >= real * (1 - 1e-9)))
cat("ICC", sprintf("%.3f", spread / (spread + usual)), "\\n95% interval", sprintf("%.2f to %.2f", edge(.975), edge(.025)), "(if noise is normal)",
    "\\np", sprintf("%.3f", (1 + above) / ${blanks + 1}), "(areas may differ in noise; R deals its own blanks, so the last digits can differ)\\n")${d.G > 4 ? '' : `

# difference from the first group, each area counting once
names <- c(${d.groups.map(g => JSON.stringify(g)).join(', ')}); average <- tapply(d$value - mean(d$value[d$group == 1]), list(d$area, d$group), mean)
for (g in 2:G) {
  a <- average[, 1]; b <- average[, g]; both <- !is.na(a) & !is.na(b)
  if (sum(both) == 1 || min(sum(!is.na(a)), sum(!is.na(b))) < 2) { cat(names[g], "-", names[1], "not given:", if (any(both)) "only 1 area holds both groups" else "a group is in only 1 area", "\\n"); next }
  t <- if (any(both)) t.test(b[both], a[both], paired = TRUE) else t.test(b[!is.na(b)], a[!is.na(a)])
  k <- max(0, 1 - floor(log10(t$stderr))); x <- c(mean(t$conf.int), t$conf.int)  # k decimals: two digits of the standard error
  cat(names[g], "-", names[1], if (k < 7) formatC(x, k, format = "f") else round(x, k), "p", signif(t$p.value, 3), "from", if (any(both)) sum(both) else sum(!is.na(a)) + sum(!is.na(b)), "areas\\n")
}`}
`; }
/* k decimals of a number too small to write out: 3.16 × 10⁻⁷ */
const wee = (x, k) => { if (!x) return '0'; const at = Math.floor(Math.log10(Math.abs(x))), [m, e] = Math.abs(x).toExponential(clamp(k + at, 0, 12)).split('e'); return (x < 0 ? '−' : '') + m + ' × 10' + [...e.replace('+', '')].map(c => c === '-' ? '⁻' : '⁰¹²³⁴⁵⁶⁷⁸⁹'[c]).join(''); };
/* How a difference is written: two digits of its standard error. */
const byError = se => { const k = 1 - Math.floor(Math.log10(se)); return v => k > 6 ? wee(v, k) : num(v, Math.max(0, k)); };
/* A matrix changed by hand is no longer an estimate, so its scripts hold that matrix and leave the records out. */
function editedCode(d, e, { M, extra, full }) { const rows = M.map(r => Array.from(r, fix)), list = v => Array.from(v, x => +x.toPrecision(12)).join(', '), head = `# M edited by hand, so this is no longer an estimate from the records. Groups: ${d.groups.map(g => g.replace(/[\r\n]/g, ' ')).join(', ')}`; return {
  Python: `import numpy as np\n\n${head}\nM = np.array([\n${rows.map(r => '    [' + r.join(', ') + ']').join(',\n')},\n])\nn = np.array([${list(e.n)}])  # records\ns2 = np.array([${list(e.s2)}])  # noise\nblanks = ${+extra.toPrecision(12)}  # squared gain CV that independent records show\n\nS = M * np.sqrt(np.outer(s2 / n, s2 / n)); G, t = len(S), np.trace(S)\nprint(f"gain CV, blanks removed {np.sqrt(max(0, 2 * G / (G + 2) * ((S * S).sum() - t**2 / G) / t**2 - blanks)):.3f}")   # ${num(full, 3)}\n`,
  R: `${head}\nM <- matrix(c(\n${rows.map(r => '  ' + r.join(', ')).join(',\n')}\n), nrow = ${d.G}, byrow = TRUE)\nn <- c(${list(e.n)})  # records\ns2 <- c(${list(e.s2)})  # noise\nblanks <- ${+extra.toPrecision(12)}  # squared gain CV that independent records show\n\nS <- M * sqrt(outer(s2 / n, s2 / n)); G <- nrow(S); t <- sum(diag(S))\ncat("gain CV, blanks removed", sprintf("%.3f", sqrt(max(0, 2 * G / (G + 2) * (sum(S^2) - t^2 / G) / t^2 - blanks))), "\\n")   # ${num(full, 3)}\n` }; }
function exportSheet({ title, matrix, canvas, csv, texts = {} }) {
  const d = sheet('Export'), tabs = el('div', 'labSeg'), out = el('div', 'labOut'), kinds = [...(matrix || canvas ? ['Picture'] : []), ...new Set([...Object.keys(texts), ...(matrix ? ['Python', 'R', 'LaTeX', 'CSV'] : csv ? ['CSV'] : [])])]; tabs.setAttribute('role', 'group'); tabs.setAttribute('aria-label', 'Format');
  const pickKind = k => { [...tabs.children].forEach(b => b.setAttribute('aria-pressed', String(b.textContent === k))); out.replaceChildren(); if (k === 'Picture') { const im = new Image(); im.src = picture(matrix, canvas, title); im.alt = title; const a = saveButton('Save picture', async () => { const raw = atob(im.src.split(',')[1]); return [fileName(title, 'png'), new Blob([Uint8Array.from(raw, c => c.charCodeAt(0))], { type: 'image/png' })]; }, 'primary labSave'); out.append(im, a, el('p', 'quiet', 'Or press and hold the picture to save it.')); } else { const t = el('textarea'); t.readOnly = true; t.spellcheck = false; t.value = texts[k] ?? (matrix ? code(k, matrix) : csv); t.setAttribute('aria-label', k + ' code'); const b = btn('Copy ' + k, () => copy(t, b), 'primary'), row = el('div', 'labPair'); row.append(b, saveButton('Save file', () => textFile(title, k, t.value))); out.append(t, row); } window.TraceChoreo?.list('lab-export', [...out.children]); };
  kinds.forEach(k => tabs.append(btn(k, () => pickKind(k)))); d.append(tabs, out); d.showModal(); pickKind(kinds[0]);
}

/* ---------- 1. plan: how many areas do I need? ---------- */
/* The curve and the answer are exact when areas are equal, and use the average area when sizes or losses differ. Yes/no plans are worked out from the exact counts. The dots are whole studies simulated record by record, so the two check each other. */
/* Yes/no outcomes. The rate seen in an area has an exact distribution (beta-binomial, over the area sizes and the records lost), and a study draws one per area. Its power is the share of 20,011 evenly spread draws of a whole study (a lattice) in which the t test finds the difference, so it is the same every time and in every language. Beyond 300 areas it is a normal curve that allows for skewed rates. */
const Rates = {
  n: 20011, step: 1234, turn: 12347, most: 300, bins: 8192,
  // The chance of each number of records left in an area.
  left(L, miss) { const F = window.TraceSims.fn, W = new Map(), add = (k, p) => W.set(k, (W.get(k) || 0) + p / L.length), n = new Map(); for (const m of L) n.set(m, (n.get(m) || 0) + 1); for (const [m, c] of n) if (!miss) add(m, c); else for (let k = 0; k <= m; k++) { const p = Math.exp(F.lgam(m + 1) - F.lgam(k + 1) - F.lgam(m - k + 1) + k * Math.log(1 - miss) + (m - k) * Math.log(miss)); if (p > 1e-12) add(k, p * c); } return W; },
  // The distribution of an area's rate, in narrow bins that keep their own average.
  spread(W, p, icc) { const { lgam } = window.TraceSims.fn, B = this.bins, r = Math.max(icc, 1e-7), a = p * (1 - r) / r, b = (1 - p) * (1 - r) / r, top = Math.max(...W.keys()), w = new Float64Array(B + 1), z = new Float64Array(B + 1), f = Array.from({ length: top + 1 }, (_, x) => lgam(x + 1)), u = f.map((_, x) => lgam(x + a)), v = f.map((_, x) => lgam(x + b)); for (const [k, q] of W) { if (!k) continue; const c = f[k] - lgam(k + a + b) + lgam(a + b) - u[0] - v[0]; for (let x = 0; x <= k; x++) { const t = q * Math.exp(c - f[x] - f[k - x] + u[x] + v[k - x]), i = Math.floor(x / k * B); w[i] += t; z[i] += t * x / k; } } return { w, z }; },
  table({ w, z }) { const R = this.n, T = new Float64Array(R); let i = 0, c = w[0]; for (let t = 0; t < R; t++) { while (i <= this.bins && c < (t + .4) / R) c += w[++i]; T[t] = i > this.bins ? -1 : z[i] / w[i]; } return T; },
  moments({ w, z }) { let n = 0, m = 0, a = 0, b = 0, c = 0; w.forEach((q, i) => { n += q; m += z[i]; }); m /= n; w.forEach((q, i) => { if (!q) return; const e = z[i] / q - m; a += q * e * e; b += q * e ** 3; c += q * e ** 4; }); return [m, a / n, b / n, c / n, n]; },
  plan(L, miss, P) { const alpha = P.alpha ?? .05, W = this.left(L, miss), arms = [P.p1, P.p2].map(p => this.spread(W, p, P.icc)), M = arms.map(q => this.moments(q)).sort((x, y) => y[0] - x[0]); let T;
    const close = n => { n *= M[0][4]; const F = window.TraceSims.fn, [x, y] = M, sd = Math.sqrt((x[1] + y[1]) / n), far = (x[0] - y[0]) / sd, lean = (x[2] - y[2]) / n / n / sd ** 3, wide = (x[3] - x[1] ** 2 + y[3] - y[1] ** 2) / n ** 3 / sd ** 4; return n <= 1.01 ? 0 : F.ncdf((far * (1 + 3 / 8 * wide) - lean / 2 - F.tq(1 - alpha / 2, 2 * n - 2)) / Math.sqrt(Math.max(.05, 1 - far * lean + far * far / 4 * wide))); };
    // A baseline explains the share r2 of the variance of area rates in each arm. The arms share one slope, so where their rates spread differently (one rare, one not) it takes away a little less. Beyond 300 areas: the regression of Study.balance, and the skewness that is left.
    const r2 = P.r2 || 0, both = r2 * (Math.sqrt(M[0][1]) + Math.sqrt(M[1][1])) ** 2 / 2 / (M[0][1] + M[1][1]), helped = n => { n *= M[0][4]; const F = window.TraceSims.fn, [x, y] = M, u = 1 - both, sd = Math.sqrt((x[1] + y[1]) / n), far = (x[0] - y[0]) / sd / Math.sqrt(u), lean = (x[2] - y[2]) / n / n / sd ** 3 * u ** 1.5, wide = (x[3] - x[1] ** 2 + y[3] - y[1] ** 2) / n ** 3 / sd ** 4 * u * u, v = 2 * n - 3; if (v < .99) return 0; const c = F.tq(1 - alpha / 2, v), up = F.ncdf((far * (1 + 3 / 8 * wide) - lean / 2 - c) / Math.sqrt(Math.max(.05, 1 - far * lean + far * far / 4 * wide))) - F.ncdf(far - c); return clamp(Study.balance(2 * n).reduce((s, q) => s + F.ncpow(far * Math.sqrt(q), v, alpha), 0) / 6 + (up > 0 ? up * clamp((2 * n - 8) / 8, 0, 1) : up), 0, 1); };
    if (r2) { const sds = arms.map(q => Math.sqrt(this.moments(q)[1])), share = Math.sqrt(r2); return { close: helped, power: n => 2 * n > this.most ? helped(n) : this.based(n, T ||= arms.map(q => this.table(q)), alpha, [P.p1, P.p2], sds, share), helped: true, share, sds }; }
    return { close, power: n => 2 * n > this.most ? close(n) : this.lattice(n, T ||= arms.map(q => this.table(q)), alpha) }; },
  // Both arms inside each area: an area that is high in one arm is as high in the other. Areas are laid out on the same lattice (their rate, size, losses and counts), and their differences, in order, make the table that studies draw from.
  spot: (R, i) => { let a = 1; for (let k = 0; k <= i; k++) a = a * 8087 % R; const b = (i + 1) * Rates.turn % R; return t => ((t * a + b) % R + .5) / R; },
  // Rates at the points u of a beta distribution, read off its curve on a scale that suits both narrow and extreme shapes.
  beta(p, icc) { if (icc < 1e-6) return () => p; const { ibeta, lgam } = window.TraceSims.fn, h = (1 - icc) / icc, a = p * h, b = (1 - p) * h, mid = Math.log(p / (1 - p)), wide = Math.sqrt(icc / p / (1 - p)), t = [], F = [], f = [], top = lgam(a + b) - lgam(a) - lgam(b), soft = x => x > 0 ? Math.log1p(Math.exp(-x)) : Math.log1p(Math.exp(x)) - x; for (let j = -400; j <= 400; j++) { const x = mid + wide * Math.sinh(j / 66), y = 1 / (1 + Math.exp(-x)); t.push(x); f.push(Math.exp(top - a * soft(x) - b * soft(-x))); F.push(x < 0 ? ibeta(a, b, y) : 1 - ibeta(b, a, 1 / (1 + Math.exp(x)))); } return u => { let i = 0, j = t.length - 1; if (u <= F[0]) return 1 / (1 + Math.exp(-t[0])); if (u >= F[j]) return 1 / (1 + Math.exp(-t[j])); while (j - i > 1) { const k = (i + j) >> 1; F[k] < u ? i = k : j = k; } const w = F[j] - F[i], s = (u - F[i]) / w, line = lerp(t[i], t[j], s), bent = s * s * (3 - 2 * s) * (t[j] - t[i]) + t[i] + w * s * (1 - s) * ((1 - s) / f[i] - s / f[j]); return 1 / (1 + Math.exp(-(bent > t[i] && bent < t[j] ? bent : line))); }; },
  // The number of successes in m tries at the point u of its distribution.
  tries(m, p, u) { if (p > .5) return m - this.tries(m, 1 - p, 1 - u); if (p <= 0) return 0; if (m * -Math.log(1 - p) > 700) return clamp(Math.round(m * p + Math.sqrt(m * p * (1 - p)) * window.TraceSims.fn.tq(u, 1e9)), 0, m); let k = 0, q = Math.exp(m * Math.log(1 - p)), c = q; const o = p / (1 - p); while (c < u && k < m) { q *= (m - k) / ++k * o; c += q; } return k; },
  // The same when the chance itself varies as a beta distribution around p, by which two tries correlate by r.
  loose(m, p, r, u) { if (r < 1e-9) return this.tries(m, p, u); if (p > .5) return m - this.loose(m, 1 - p, r, 1 - u); if (p < 1e-12) return 0; const { lgam } = window.TraceSims.fn, h = (1 - r) / r, a = p * h, b = (1 - p) * h; let l = lgam(m + b) - lgam(m + h) + lgam(h) - lgam(b), q = Math.exp(l), c = q, k = 0; const log = l < -650; while (c < u && k < m) { const o = (m - k) / (k + 1) * (k + a) / (m - k - 1 + b); k++; if (log) { l += Math.log(o); q = Math.exp(l); } else q *= o; c += q; } return k; },
  // A difference that varies between areas by a chosen SD: what the two beta distributions do not give already comes from arm 2, whose rate then varies around its area's value.
  slack(B, want) { let m = 0, q = 0, w = 0; const R = this.n, at = this.spot(R, 0); for (let t = 0; t < R; t++) { const u = at(t), x = B[0](u), y = B[1](u); m += (x - y) / R; q += (x - y) ** 2 / R; w += y * (1 - y) / R; } const own = Math.max(0, q - m * m), r = Math.max(0, want * want - own) / w; return { r: Math.min(.98, r), sd: Math.sqrt(own + Math.min(.98, r) * w), held: r > .98 }; },
  pairs(L, miss, P) { const alpha = P.alpha ?? .05, F = window.TraceSims.fn, R = this.n, at = [0, 1, 2, 3, 4, 5].map(i => this.spot(R, i)), B = [P.p1, P.p2].map(p => this.beta(p, P.icc)), wide0 = P.gap ? this.slack(B, P.gap) : { r: 0 }, D = []; for (let t = 0; t < R; t++) { const u = at[0](t), size = L[Math.floor(at[1](t) * L.length)], x = [0, 1].map(j => { const m = miss ? this.tries(size[j], 1 - miss, at[2 + j](t)) : size[j]; return m ? this.loose(m, B[j](u), j && wide0.r, at[4 + j](t)) / m : NaN; }), d = x[0] - x[1]; if (d === d) D.push(d); }
    D.sort((x, y) => x - y); const T = new Float64Array(R).fill(NaN); T.set(D); const m = D.reduce((x, y) => x + y, 0) / D.length, [v, k3, k4] = [2, 3, 4].map(k => D.reduce((x, y) => x + (y - m) ** k, 0) / D.length), close = n => { n *= D.length / R; if (n <= 1.01) return 0; const sd = Math.sqrt(v / n), far = Math.abs(m) / sd, lean = Math.sign(m) * k3 / n / n / sd ** 3, wide = (k4 - v * v) / n ** 3 / sd ** 4; return F.ncdf((far * (1 + 3 / 8 * wide) - lean / 2 - F.tq(1 - alpha / 2, n - 1)) / Math.sqrt(Math.max(.05, 1 - far * lean + far * far / 4 * wide))); };
    return { close, slack: wide0, power: n => n > this.most ? close(n) : this.single(n, T, alpha) }; },
  single(n, T, alpha) { const F = window.TraceSims.fn, R = this.n, N = new Uint16Array(R), S = new Float64Array(R), Q = new Float64Array(R), bar = []; let a = 1, hit = 0; for (let i = 0; i < n; i++) { a = a * this.step % R; for (let k = 0, j = i * this.turn % R; k < R; k++) { const x = T[j]; if (x === x) { S[k] += x; Q[k] += x * x; N[k]++; } j += a; if (j >= R) j -= R; } } for (let k = 0; k < R; k++) { const c = N[k]; if (c > 1 && (S[k] / c) ** 2 > (bar[c] ??= F.tq(1 - alpha / 2, c - 1) ** 2) * Math.max(0, Q[k] - S[k] ** 2 / c) / (c - 1) / c + 1e-12) hit++; } return hit / R; },
  // The normal distribution at R evenly spread points: Newton's steps, each from the point before.
  normal(R) { const F = window.TraceSims.fn, G = new Float64Array(R); let x = 0; for (let t = R >> 1; t < R; t++) { for (let i = 0; i < 20; i++) { const d = ((t + .5) / R - F.ncdf(x)) * Math.sqrt(2 * Math.PI) * Math.exp(x * x / 2); x += d; if (Math.abs(d) < 1e-12) break; } G[t] = x; G[R - 1 - t] = -x; } return G; },
  // The same lattice with a baseline for every area, which follows its rate as far as `share` says and is chance beyond that; the test is the regression on arm and baseline.
  based(n, T, alpha, p, sds, share) { const F = window.TraceSims.fn, R = this.n, own = Math.sqrt(1 - share * share), G = this.bell ||= this.normal(R), sums = () => [0, 1].map(() => new Float64Array(R)), [S, Q, B, C, D, N] = Array.from({ length: 6 }, sums), bar = []; let a = 1, hit = 0;
    for (let i = 0; i < 2 * n; i++) { const g = i % 2, t = T[g], s = S[g], q = Q[g], b = B[g], c = C[g], d = D[g], m = N[g], w = share / sds[g], o = p[g]; a = a * this.step % R; const e = a; let j = 2 * i * this.turn % R, l = (2 * i + 1) * this.turn % R; a = a * this.step % R; for (let k = 0; k < R; k++) { const x = t[j]; if (x >= 0) { const y = x - o, z = w * y + own * G[l]; s[k] += y; q[k] += y * y; b[k] += z; c[k] += z * z; d[k] += y * z; m[k]++; } j += e; if (j >= R) j -= R; l += a; if (l >= R) l -= R; } }
    for (let k = 0; k < R; k++) { const u = N[0][k], v = N[1][k], f = u + v - 3; if (!u || !v || f < 1) continue; const over = (A, X, Y) => A[0][k] - X[0][k] * Y[0][k] / u + A[1][k] - X[1][k] * Y[1][k] / v, Z = over(C, B, B); if (!(Z > 0)) continue; const slope = over(D, S, B) / Z, gap = B[0][k] / u - B[1][k] / v, rest = Math.max(0, over(Q, S, S) - slope * slope * Z); if ((p[0] - p[1] + S[0][k] / u - S[1][k] / v - slope * gap) ** 2 > (bar[f] ??= F.tq(1 - alpha / 2, f) ** 2) * rest / f * (1 / u + 1 / v + gap * gap / Z) + 1e-12) hit++; } return hit / R; },
  lattice(n, T, alpha) { const F = window.TraceSims.fn, R = this.n, S = [0, 1].map(() => new Float64Array(R)), Q = [0, 1].map(() => new Float64Array(R)), N = [0, 1].map(() => new Uint16Array(R)), bar = []; let a = 1, hit = 0; for (let i = 0; i < 2 * n; i++) { a = a * this.step % R; const g = i % 2, t = T[g], s = S[g], q = Q[g], m = N[g]; for (let k = 0, j = i * this.turn % R; k < R; k++) { const x = t[j]; if (x >= 0) { s[k] += x; q[k] += x * x; m[k]++; } j += a; if (j >= R) j -= R; } }
    for (let k = 0; k < R; k++) { const u = N[0][k], v = N[1][k], f = u + v - 2; if (!u || !v || f < 1) continue; const w = Math.max(0, Q[0][k] - S[0][k] ** 2 / u + Q[1][k] - S[1][k] ** 2 / v); if ((S[0][k] / u - S[1][k] / v) ** 2 > (bar[f] ??= F.tq(1 - alpha / 2, f) ** 2) * w / f * (1 / u + 1 / v) + 1e-12) hit++; } return hit / R; }
};
const inside = kind => kind === 'within' || kind === 'both', yesNo = kind => kind === 'rate' || kind === 'both';
const adjusts = k => k !== 'dep' && k !== 'both';
const Study = {
  // Record counts per area: gamma spread with the chosen unevenness, held as 60 equally likely sizes.
  sizes(m, v, low = 1) { const f = x => Math.max(low, Math.round(x)); if (v < .01) return [f(m)]; const { igam } = window.TraceSims.fn, k = 1 / v / v; return Array.from({ length: 60 }, (_, i) => { let a = 0, b = m * (2 + 12 * v); const u = (i + .5) / 60; for (let j = 0; j < 40; j++) { const c = (a + b) / 2; igam(k, c * k / m) < u ? a = c : b = c; } return f((a + b) / 2); }); },
  // Sizes taken from data: a number per area, or a pair where the area holds both arms.
  own: (from, kind) => from.map(x => inside(kind) ? x.length ? x : [Math.ceil(Math.max(2, x) / 2), Math.floor(Math.max(2, x) / 2)] : x.length ? x[0] + x[1] : x),
  arms: (m, kind) => inside(kind) ? [Math.ceil(m / 2), Math.floor(m / 2)] : [m],
  // Of m records, each lost with chance q: the chance that any is left and, given that, the averages of k, k squared, 1/k and 1/k squared.
  left(m, q) { if (!q) return [1, m, m * m, 1 / m, 1 / m / m]; const top = Math.round(m * (1 - q)), odds = (1 - q) / q, s = [0, 0, 0, 0, 0], add = (k, p) => { s[0] += p; s[1] += p * k; s[2] += p * k * k; s[3] += p / k; s[4] += p / k / k; }; let zero = 0; for (let k = top, p = 1; k >= 0 && p > 1e-18; p *= k / (m - k + 1) / odds, k--) k ? add(k, p) : zero = p; for (let k = top + 1, p = (m - top) / (top + 1) * odds; k <= m && p > 1e-18; p *= (m - k) / (k + 1) * odds, k++) add(k, p); return [s[0] / (s[0] + zero), s[1] / s[0], s[2] / s[0], s[3] / s[0], s[4] / s[0]]; },
  make(P) {
    const F = window.TraceSims.fn, { kind, d, icc: r, goal, gone = 0, miss = 0, alpha = .05 } = P, tau = kind === 'within' ? P.tau || 0 : 0, r2 = adjusts(kind) && P.r2 || 0, from = P.from && kind !== 'dep', L = from ? this.own(P.from, kind) : this.sizes(P.m, kind === 'dep' ? 0 : P.v, inside(kind) ? 2 : 1).map(m => inside(kind) ? this.arms(m, kind) : m), whole = L.map(x => x.length ? x[0] + x[1] : x), mean = whole.reduce((s, x) => s + x, 0) / L.length, met = new Map(), [step, base] = { between: [2, 4], rate: [2, 4], within: [1, 3], both: [1, 3], dep: [1, 2] }[kind], side = step;
    let c = 0, mu = 0, sq = 0, h = 0, hh = 0; for (const m of L) { const key = String(m); if (!met.has(key)) met.set(key, [m].flat().map(u => this.left(u, miss))); const q = met.get(key), w = q.reduce((s, x) => s * x[0], 1); c += w; hh += w * (q.reduce((s, x) => s + x[3], 0) ** 2 + q.reduce((s, x) => s + x[4] - x[3] ** 2, 0)); for (const x of q) { mu += w * x[1]; sq += w * x[2]; h += w * x[3]; } } mu /= c; sq /= c; h /= c; const wide = kind === 'between' || kind === 'within' ? hh / c - h * h : 0; const empty = 1 - c / L.length;
    // Loss: the chosen share of areas goes from each arm, rounded up; then areas left with no records, at their expected number, which need not be whole.
    const stay = n => Math.floor(n * (1 - gone) + 1e-9), kept = K => side * stay(K / side) * (1 - empty);
    const V = kind === 'within' ? tau * tau + (1 - r) * h : r + (1 - r) * h, yes = kind === 'rate' ? Rates.plan(whole, miss, P) : kind === 'both' && Rates.pairs(L, miss, P), keep = k => 1 - this.explained(r2, k * (mu - 2)), // Areas that differ in precision give the t statistic heavier tails. The same correction as for skewed rates, held back in small studies: a gain counts in full from eight areas on.
      lift = k => { if (!(wide > 1e-12)) return 0; const two = kind === 'within', noise = (two ? keep(k) : 1) * (1 - r), W = (two ? tau * tau : r) + noise * h, tail = 3 * noise * noise * wide / W / W / (k + 6), far = d * Math.sqrt(k / (two ? 1 : 4 * (1 - r2)) / W), bar = F.tq(1 - alpha / 2, k - (two ? 1 : r2 ? 3 : 2)); const up = F.ncdf((far * (1 + 3 / 8 * tail) - bar) / Math.sqrt(1 + far * far / 4 * tail)) - F.ncdf(far - bar); return up > 0 ? up * clamp((k - 4) / 4, 0, 1) : up; },
      chance = k => k < base - .5 ? 0 : clamp(plain(k) + lift(k), 0, 1), plain = k => r2 ? kind === 'between' ? this.balance(k).reduce((s, x) => s + F.ncpow(d * Math.sqrt(k / 4 / V / (1 - r2) * x), k - 3, alpha), 0) / 6 : F.ncpow(d * Math.sqrt(k / (tau * tau + keep(k) * (1 - r) * h)), k - 1, alpha) : kind === 'between' ? F.ncpow(d * Math.sqrt(k / 4 / V), k - 2, alpha) : kind === 'within' ? F.ncpow(d * Math.sqrt(k / V), k - 1, alpha) : (v => 1 - F.fcdf(F.fq(1 - alpha, k - 1, v) / (1 + (mu - (sq / mu - mu) / (k - 1)) * r / (1 - r)), k - 1, v))(k * (mu - 1));
    const known = new Map(), power = K => { if (!known.has(K)) known.set(K, kept(K) < base - .5 ? 0 : yes ? yes[P.rough ? 'close' : 'power'](stay(K / side)) : chance(kept(K))); return known.get(K); }; let low = base; while (kept(low) < base - .5) low += step;
    let hi = low; while (power(hi) < goal && hi < 2e5) hi *= 2; let lo = Math.max(low, hi / 2); while (hi - lo > step) { const c = lo + step * Math.floor((hi - lo) / 2 / step); power(c) >= goal ? hi = c : lo = c; } const need = power(lo) >= goal ? lo : hi;
    // The sizes at which whole studies are simulated. A yes/no curve is exact there and follows the approximation in between.
    const at = [...new Set([.35, .5, .7, 1, 1.4, 2, 2.8].map(f => Math.max(low, step * Math.round(need * f / step))))]; let bend; const near = K => yes.close(K / side * (1 - gone)), follow = K => { bend ??= [...new Set([low, ...at])].map(k => [Math.log(k), power(k) - near(k)]); const x = Math.log(K), i = bend.findIndex(q => q[0] >= x), [a, b] = i < 0 ? [bend.at(-1), bend.at(-1)] : [bend[Math.max(0, i - 1)], bend[i]]; return clamp(near(K) + (b[0] > a[0] ? lerp(a[1], b[1], (x - a[0]) / (b[0] - a[0])) : b[1]), 0, 1); };
    // Between two sizes that can be recruited the curve runs straight, so it passes through every one of them.
    const curve = yes ? follow : gone || empty > 1e-4 || r2 ? K => { const a = low + step * Math.floor((K - low) / step + 1e-9), t = (K - a) / step, y = power(a); return t > 1e-9 ? lerp(y, power(a + step), t) : y; } : chance;
    return { L, at, from, slack: yes?.slack, base: yes?.helped && yes, exact: !!yes && need <= Rates.most, span: [Math.min(...whole), Math.max(...whole)], cv: Math.sqrt(whole.reduce((s, x) => s + (x - mean) ** 2, 0) / L.length) / mean, h, mean, mu, empty, gone, miss, tau, r2, idle: K => r2 > 0 && kind === 'within' && keep(kept(K)) === 1, wide: wide > 1e-12 ? wide : 0, loss: gone > 0 || miss > 0, stay: K => side * stay(K / side), kept, power, curve, need, step, low, capped: need >= 2e5 };
  },
  // A baseline that explains the share r2 of the variance. Whole areas: the arms differ in baseline by chance, which costs some of the information; six equally likely cases. Both arms in an area: the slope comes from the f degrees of freedom among records of the same area and arm, and with fewer than 10 a plan does not count on it.
  balance: k => [1, 3, 5, 7, 9, 11].map(i => 1 / (1 + window.TraceSims.fn.tq(.5 + i / 24, k - 2) ** 2 / (k - 2))),
  explained: (r2, f) => f >= 10 ? Math.max(0, 1 - (1 - r2) * (1 + 1 / (f - 2))) : 0,
  // One whole study with a baseline for every record, adjusted by the regression that the plan names.
  adjusted(rng, P, S, K, crit) {
    const two = P.kind === 'within', yes = P.kind === 'rate', a = Math.sqrt(P.icc), b = Math.sqrt(1 - P.icc), known = Math.sqrt(S.r2), rest = Math.sqrt(1 - S.r2), N = S.stay(K), A = []; let zz = 0, zy = 0;
    const read = (size, z0, y0) => { let m = 0, z = 0, y = 0, q = 0, c = 0; for (let j = 0; j < size; j++) if (!S.miss || rng.uniform() >= S.miss) { const u = z0 + b * rng.normal(), v = y0 + known * u + rest * b * rng.normal(); m++; z += u; y += v; q += u * u; c += u * v; } if (!m) return null; zz += q - z * z / m; zy += c - z * y / m; return [z / m, y / m]; };
    for (let i = 0; i < N; i++) { const size = S.L.length > 1 ? S.L[rng.below(S.L.length)] : S.L[0], z = a * rng.normal(), y = rest * a * rng.normal(); if (yes) { const p = i % 2 ? P.p2 : P.p1, q = this.rate(rng, p, P.icc); let m = 0, t = 0; for (let j = 0; j < size; j++) if (!S.miss || rng.uniform() >= S.miss) { m++; t += rng.uniform() < q; } if (m) { const w = S.base.share; A.push([i % 2, w * (t / m - p) / S.base.sds[i % 2] + Math.sqrt(1 - w * w) * rng.normal(), t / m]); } continue; } if (!two) { const x = read(size, z, y + i % 2 * P.d); if (x) A.push([i % 2, ...x]); continue; } const s = [zz, zy], x = read(size[0], z, y + P.d + (S.tau && S.tau * rng.normal())), w = x && read(size[1], z, y); if (w) A.push([0, x[0] - w[0], x[1] - w[1]]); else [zz, zy] = s; }
    const n = [0, 0], mz = [0, 0], my = [0, 0]; for (const [g, z, y] of A) { n[g]++; mz[g] += z; my[g] += y; } for (const g of [0, 1]) if (n[g]) { mz[g] /= n[g]; my[g] /= n[g]; } let Z = 0, C = 0, Y = 0; for (const [g, z, y] of A) { Z += (z - mz[g]) ** 2; C += (z - mz[g]) * (y - my[g]); Y += (y - my[g]) ** 2; }
    if (two) { const v = n[0] - 1, k = S.idle(K) || !(zz > 0) ? 0 : zy / zz; return v > 0 && Math.abs(my[0] - k * mz[0]) / Math.sqrt(Math.max(0, Y - 2 * k * C + k * k * Z) / v / n[0]) > crit(v); }
    const v = n[0] + n[1] - 3, k = C / Z; return n[0] > 0 && n[1] > 0 && v > 0 && Math.abs(my[1] - my[0] - k * (mz[1] - mz[0])) / Math.sqrt(Math.max(0, Y - k * C) / v * (1 / n[0] + 1 / n[1] + (mz[1] - mz[0]) ** 2 / Z)) > crit(v); },
  // The rate of one area: beta around p, spread so that two of its records correlate by r. Worked in logs, since the shapes can be tiny.
  rate(rng, p, r) { if (r < 1e-9) return p; const g = a => { let k = 0; if (a < 1) { k = Math.log(rng.uniform()) / a; a++; } const d = a - 1 / 3, c = 1 / Math.sqrt(9 * d); for (;;) { const x = rng.normal(), v = (1 + c * x) ** 3; if (v > 0 && Math.log(rng.uniform()) < x * x / 2 + d - d * v + d * Math.log(v)) return k + Math.log(d * v); } }, s = (1 - r) / r; return 1 / (1 + Math.exp(g((1 - p) * s) - g(p * s))); },
  // One whole study, record by record, losing records at random. True when its test finds what is there.
  one(rng, P, S, K, crit) { if (S.r2) return this.adjusted(rng, P, S, K, crit);
    const yes = yesNo(P.kind), pull = P.kind === 'both' && (S.pull ||= [P.p1, P.p2].map(p => Rates.beta(p, P.icc))), a = Math.sqrt(P.icc), b = Math.sqrt(1 - P.icc), N = S.stay(K), n = [0, 0], s = [0, 0], q = [0, 0]; let w = 0, all = 0, sum = 0, ssb = 0, t, tt, m; const read = (size, mid) => { t = tt = m = 0; for (let j = 0; j < size; j++) if (!S.miss || rng.uniform() >= S.miss) { const x = yes ? +(rng.uniform() < mid) : mid + b * rng.normal(); t += x; tt += x * x; m++; } return m; };
    for (let i = 0; i < N; i++) { const size = S.L.length > 1 ? S.L[rng.below(S.L.length)] : S.L[0]; let g = 0, x;
      if (inside(P.kind)) { const [u, v] = size, w = pull && rng.uniform(), one = read(u, pull ? pull[0](w) : P.d + (S.tau && S.tau * rng.normal())) && t / m, two = m && read(v, pull ? S.slack.r ? this.rate(rng, pull[1](w), S.slack.r) : pull[1](w) : 0); if (!two) continue; x = one - t / m; }
      else { g = P.kind === 'dep' ? 0 : i % 2; if (!read(size, yes ? this.rate(rng, g ? P.p2 : P.p1, P.icc) : a * rng.normal() + g * P.d)) continue; x = t / m; w += tt - t * t / m; all += m; sum += t; ssb += t * t / m; }
      n[g]++; s[g] += x; q[g] += x * x; }
    if (P.kind === 'dep') return n[0] > 1 && all > n[0] && (ssb - sum * sum / all) / (n[0] - 1) / (w / (all - n[0])) > crit(n[0] - 1, all - n[0]);
    if (inside(P.kind)) return n[0] > 1 && Math.abs(s[0] / n[0]) / Math.sqrt(Math.max(0, q[0] - s[0] ** 2 / n[0]) / (n[0] - 1) / n[0]) > crit(n[0] - 1);
    const v = n[0] + n[1] - 2; return n[0] > 0 && n[1] > 0 && v > 0 && Math.abs(s[1] / n[1] - s[0] / n[0]) / Math.sqrt(Math.max(0, q[0] - s[0] ** 2 / n[0] + q[1] - s[1] ** 2 / n[1]) / v * (1 / n[0] + 1 / n[1])) > crit(v); },
  // The bar a study must clear, by its own degrees of freedom.
  crit({ kind, alpha = .05 }) { const F = window.TraceSims.fn, known = new Map(); return (v, u = 0) => { const k = v + ' ' + u; if (!known.has(k)) known.set(k, kind === 'dep' ? F.fq(1 - alpha, v, u) : F.tq(1 - alpha / 2, v)); return known.get(k); }; }
};
const TESTS = { between: 't test on area averages', rate: 't test on area rates', within: 'paired t test', both: 'paired t test on area rates', dep: 'F test' }, KINDS = { between: 'whole areas', rate: 'yes or no', within: 'within areas', both: 'within, yes or no', dep: 'find the dependence' };
/* A tool's big number that can be set. What it has to say stands in for the line below it. */
function asked(page, ctrl, big, sub, model) { const note = el('p', 'simGoal'); note.hidden = true; note.setAttribute('role', 'status'); sub.after(note); return window.TraceGoal.touch({ model, big, note, over: sub, rail: () => page.closest('.labScreen'), wrote: () => note.classList.toggle('labSub', !note.hidden) }); }
/* A line that gets shorter while a control moves keeps its place, so the chart below stays put; never more than one spare row. */
/* `last` is the part that a short phone leaves to the methods text. */
function steady(e, text, key, last = '') { if (e.textContent === text && e.held?.key === key) return; say(e, text); if (last && text.endsWith(last)) e.replaceChildren(text.slice(0, -last.length), el('span', 'labTest', last)); if (!e.getClientRects().length) return; e.style.minHeight = ''; const now = e.offsetHeight, row = parseFloat(getComputedStyle(e).lineHeight) || 20, h = e.held?.key === key ? e.held : e.held = { key, most: 0 }; h.most = Math.max(h.most, now); const keep = Math.min(h.most, Math.ceil(now + row)); if (keep > now) e.style.minHeight = keep + 'px'; }
function planTool(page, ctrl) {
  const P = { kind: 'between', d: .4, p1: .3, p2: .2, tau: 0, gap: 0, icc: .05, r2: 0, m: 30, v: 0, goal: .8, alpha: .05, gone: 0, miss: 0 }, START = { ...P }, NUMS = ['d', 'p1', 'p2', 'tau', 'gap', 'icc', 'r2', 'm', 'v', 'goal', 'alpha', 'gone', 'miss'], panel = page.appendChild(el('div', 'panel labPanel')), top = panel.appendChild(el('div', 'labAnswer')), big = top.appendChild(el('span', 'labBig')), unit = top.appendChild(el('span', 'labUnit', 'areas')), sub = panel.appendChild(el('p', 'labSub')), box = panel.appendChild(el('div', 'labPlot')), plot = new Plot(box, { height: w => w < 420 ? (w < 240 ? 314 : 350) - (P.kind === 'both' && P.spread ? 24 : w < 240 && P.tie && (P.kind === 'between' || P.kind === 'rate') ? 14 : 0) : clamp(w * .62, 250, clamp(innerHeight - 510, 250, 420)), label: 'Chance of finding the effect, by number of areas', grab: true }), foot = panel.appendChild(el('p', 'labFoot'));
  let S, seed = 41, rng, dots, total = 0, going = !matchMedia('(prefers-reduced-motion: reduce)').matches, seen = '', X = null, needX, goalY, curve, stale = true, rows = {}, limits = {}; window.TraceChoreo?.reel(big);
  let own = null, filling = false, moved = 0, cost = 0; const retell = k => { const r = rows[k].querySelector('input'), t = precise(r.show(+r.value), +r.value); rows[k].querySelector('output').textContent = t; r.setAttribute('aria-valuetext', t); };
  const sl = (k, name, min, max, step, show) => { slider(ctrl, { name, min, max, step, value: P[k], show, act: x => { P[k] = x; stale = true; moved = performance.now(); if (filling) return; delete limits[k]; if (P.guess && (k === 'd' || k === 'p2')) delete P.guess; if (k === 'tau' || k === 'gap') delete P.spread; if (k === 'icc') delete P.tie; if (P.from && k === 'm') { own ||= P.from; const f = x / (own.flat().reduce((s, q) => s + q, 0) / own.length), to = q => q && Math.max(1, Math.round(q * f)); P.from = own.map(q => q.length ? q.map(to) : to(q)); P.scaled = true; retell('m'); } if (P.from && k === 'v') { own = null; delete P.from; delete P.scaled; retell('m'); retell('v'); } } }).count(k === 'm'); rows[k] = ctrl.lastElementChild; }, share = v => v ? pct(v) : 'none', rate = v => precise(+(v * 100).toFixed(1) + '%', v), points = v => precise(num(100 * v, 1), v * 100) + ' points', level = () => rate(P.alpha), tested = () => `${based() && !S?.idle(S.need) ? pair() ? `t test on area ${P.kind === 'rate' ? 'rates' : 'averages'} adjusted for baseline` : 'paired t test adjusted for baseline' : TESTS[P.kind]}, ${level()} ${P.kind === 'dep' ? 'one' : 'two'}-sided`, told = (v, d) => precise(num(v, d), v), part = v => precise(pct(v), v), pair = () => P.kind === 'between' || P.kind === 'rate', based = () => adjusts(P.kind) && P.r2 > 0, tied = () => pair() && P.tie;
  rows.kind = pick(ctrl, 'Compare', Object.entries(KINDS), P.kind, v => { P.kind = v; if (P.tie) { P.icc = pair() ? P.tie.top : P.tie.est; setExact(rows.icc.querySelector('input'), P.icc); retell('icc'); } stale = true; hide(); });
  sl('d', 'Effect', .05, 1.5, .01, v => num(v, 2) + ' SD'); for (const [k, n] of [['p1', 'Arm 1 rate'], ['p2', 'Arm 2 rate']]) sl(k, n, .005, .995, .005, rate); sl('tau', 'Effect spread', 0, 2, .01, v => v ? num(v, 2) + ' SD' : 'none'); sl('gap', 'Effect spread', 0, .4, .005, v => v ? precise(num(100 * v, 1), v * 100).replace(/\.0$/, '') + ' pts' : 'none'); sl('icc', 'ICC', 0, .99, .001, v => num(v, 3)); sl('r2', 'Baseline', 0, .9, .01, share); sl('m', 'Area size', 2, 500, 1, v => whole(P.from ? P.from.flat().reduce((s, x) => s + x, 0) / P.from.length : v) + ' records'); sl('v', 'Uneven sizes', 0, 2, .01, v => P.from ? 'from data' : v ? num(v, 2) + ' CV' : 'equal'); sl('goal', 'Power', .5, .99, .01, v => pct(v)); sl('alpha', 'Significance', .001, .2, .001, rate); for (const k of ['icc', 'm', 'alpha']) rows[k].querySelector('input').dataset.curve = 3; sl('gone', 'Areas lost', 0, .5, .01, share); sl('miss', 'Records lost', 0, .5, .01, share);
  const play = button(ctrl, going ? 'Pause' : 'Run', () => { going = !going; play.textContent = going ? 'Pause' : 'Run'; ctrl.dispatchEvent(new CustomEvent('tb-controls', { bubbles: true })); });
  const hide = () => { rows.d.hidden = P.kind === 'dep' || yesNo(P.kind); rows.v.hidden = P.kind === 'dep'; rows.p1.hidden = rows.p2.hidden = !yesNo(P.kind); rows.tau.hidden = P.kind !== 'within'; rows.gap.hidden = P.kind !== 'both'; rows.r2.hidden = !adjusts(P.kind); ctrl.dispatchEvent(new CustomEvent('tb-controls', { bubbles: true })); };
  function redo() { stale = false; if (P.kind === 'dep' ? P.icc < .001 : yesNo(P.kind) && Math.abs(P.p1 - P.p2) < 1e-9) { S = null; return; } const t0 = performance.now(); S = Study.make(P); S.curve(S.need); cost = performance.now() - t0; rng = E.makeRng(seed); total = 0; dots = S.at.filter(k => k <= 4000 && k * S.mean <= 8e5).map(k => ({ k, n: 0, hit: 0, crit: Study.crit(P) })); }
  const pull = (x, y) => { const v = Math.round(clamp(plot.iy(y), .5, .99) * 100) / 100, r = rows.goal.querySelector('input'); if (+r.value !== v) { r.value = v; r.dispatchEvent(new Event('input', { bubbles: true })); } }; dragOn(plot, pull); sideways(plot);
  const records = () => whole(S.need * S.mean), after = () => `${whole(S.kept(S.need))} areas and ${whole(S.kept(S.need) * S.mu)} records`, line = () => `${Object.values(limits).map(t => t + ' · ').join('')}${P.guess && P.kind !== 'dep' ? `${yesNo(P.kind) ? 'Arm 2 rate' : 'Effect'} is an example · ` : ''}${!P.spread ? '' : !!P.spread.gap === (P.kind === 'both') && inside(P.kind) ? `Spread is the upper 80% limit from ${P.spread.k} areas (estimate ${P.spread.gap ? points(P.spread.est) : num(P.spread.est, 2)}) · ` : ''}${tied() ? `ICC is the upper 80% limit from ${P.tie.k} areas (estimate ${num(P.tie.est, 3)}) · ` : ''}${S.slack?.held ? `Spread held at ${points(S.slack.sd)}, the most these rates allow · ` : ''}${S.idle(S.need) ? 'Too few records for the baseline to help · ' : ''}${pair() ? `${whole(S.need / 2)} in each arm · ` : inside(P.kind) && !P.spread ? 'Both arms in every area · ' : ''}${records()} records · ${S.loss ? `${after()} left after loss · ` : ''}${tested()}`;
  const lossText = () => { if (!S.loss) return 'We assume no loss of areas or records.'; const a = `${part(P.gone)} of areas ${pair() ? 'in each arm ' : ''}(rounded up) to be lost`, b = `each ${P.gone ? 'remaining ' : ''}record to be lost independently with probability ${part(P.miss)}`; return `We allow for ${P.gone && P.miss ? `${a} and for ${b}` : P.gone ? a : b}. ${S.empty >= .0005 ? `An area left with no records${inside(P.kind) ? ' in one of its arms' : ''} (${pct(S.empty, 1)} of areas) also counts as lost. ` : ''}This leaves ${after()} to analyse, and the power is for those. We assume that loss is unrelated to the outcome${P.kind === 'dep' ? '' : ' and to the arm'}.`; };
  function methods() {
    const k = P.kind, n = whole(S.need), best = dots.find(q => q.k === S.need), power = pct(S.power(S.need), 1), odd = !S.from && S.L.some(m => m[0] !== m[1]);
    const plan = `We ${S.loss ? 'will recruit' : 'plan'} ${n} areas${pair() ? `, ${whole(S.need / 2)} in each of two arms. Each area is assigned to one arm as a whole.` : inside(k) ? `. Each area contains both arms${S.from ? P.from.some(x => x.length) ? ', split as in our data' : '' : `, with equal numbers of records in each${odd ? ' (one apart where the count is odd)' : ''}`}.` : '.'}`;
    const sizes = S.from ? `The areas average ${num(S.mean, 1)} records, ${records()} in all. Their sizes are drawn from the ${whole(S.L.length)} areas in our data, which ${P.scaled ? 'after scaling to this average ' : ''}hold ${S.span[0] === S.span[1] ? whole(S.span[0]) + ' records each' : `${whole(S.span[0])} to ${whole(S.span[1])} records`}.` : P.v && k !== 'dep' ? `The areas average ${num(S.mean, 1)} records, ${records()} in all. Their sizes are assumed to follow a gamma distribution, with a coefficient of variation of ${num(S.cv, 2)}.` : `Each area has ${whole(S.mean)} records, ${records()} in all.`;
    const find = k === 'dep' ? `an intraclass correlation of ${told(P.icc, 3)} with a one-way analysis of variance F test at the one-sided ${level()} level.` : k === 'rate' ? `a difference between rates of ${rate(P.p1)} and ${rate(P.p2)} with a t test on area rates${based() ? ', adjusted for baseline,' : ''} at the two-sided ${level()} level, assuming an intraclass correlation of ${told(P.icc, 3)} in both arms.` : k === 'both' ? `a difference between rates of ${rate(P.p1)} and ${rate(P.p2)} with a paired t test on the differences in rate within areas at the two-sided ${level()} level, assuming an intraclass correlation of ${told(P.icc, 3)} in each arm.` : `a difference of ${told(P.d, 2)} standard deviations with a ${k === 'between' ? 't test on area averages' : 'paired t test on the differences within areas'}${based() && !S.idle(S.need) ? ', adjusted for baseline,' : ''} at the two-sided ${level()} level, assuming an intraclass correlation of ${told(P.icc, 3)}.`;
    const guess = !P.guess || k === 'dep' ? '' : yesNo(k) ? ` The rate of ${rate(P.p2)} in arm 2 is an example and does not come from our data.` : ` The difference of ${told(P.d, 2)} standard deviations is an example and does not come from our data.`;
    const model = yesNo(k) ? `We assume that the rate varies between areas as a beta distribution${k === 'both' ? `, and that an area with a high rate in one arm has an equally high rate in the other${S.slack.r ? `, apart from a difference that varies between areas with a standard deviation of ${points(S.slack.sd)}` : ''}` : ''}. The power is worked out from the resulting distribution of ${k === 'both' ? 'the difference within an area' : 'area rates'}${S.exact ? '' : ', with a normal approximation that allows for its skewness'}.` : `We assume normally distributed records with the same variance throughout${k !== 'within' ? '' : S.tau ? `, and an effect that varies normally between areas with a standard deviation of ${told(S.tau, 2)}` : ', and the same effect in every area'}.`;
    const spread = P.spread && inside(k) && !!P.spread.gap === (k === 'both') ? ` The spread of the effect comes from the ${P.spread.k} areas in our data that hold both arms: it is the upper 80% confidence limit, and the estimate itself is ${P.spread.gap ? points(P.spread.est) : num(P.spread.est, 2)}.` : '';
    const icc = tied() ? ` The intraclass correlation comes from the ${P.tie.k} areas in our data: it is the upper 80% confidence limit, and the estimate itself is ${num(P.tie.est, 3)}.` : '';
    const baseline = !based() ? '' : pair() ? ` We expect a baseline to explain ${part(P.r2)} of the variance of area ${k === 'rate' ? 'rates in each arm. The rates' : 'averages. The averages'} are adjusted for it by regression on arm and baseline, which takes one degree of freedom, and the power allows for arms that differ in baseline by chance.` : ` We expect a baseline to explain ${part(P.r2)} of the variance of records within areas${S.tau ? ', and none of the variation of the effect' : ''}. ${S.idle(S.need) ? 'There are too few records to estimate its slope well, so the plan does not adjust for it.' : 'Records are adjusted for it with a slope estimated among records of the same area and arm.'}`;
    return `${plan} ${sizes} This gives ${power} power to detect ${find}${icc}${guess} ${model}${spread}${baseline} ${lossText()}${S.wide ? ' Areas differ in precision, which the power allows for by an approximation that is usually within one or two percentage points.' : ''}${best?.n > 100 ? ` In ${whole(best.n)} studies simulated record by record with this design, ${pct(best.hit / best.n, 1)} found it (Monte Carlo standard error ${pct(Math.sqrt(best.hit / best.n * (1 - best.hit / best.n) / best.n), 1)}).` : ''}`; }
  /* The same sum as on the page, in the two languages. Without loss the scripts stay as short as the design allows. */
  // The sizes as a short list: runs of the same size are written once.
  const list = (lang, arm) => { const L = S.L.map(x => arm == null ? x.length ? `(${x.join(', ')})` : x : x[arm]), runs = []; for (const x of L) runs.at(-1)?.[0] === x ? runs.at(-1)[1]++ : runs.push([x, 1]); const plain = runs.length > L.length / 2; return lang === 'py' ? plain ? `[${L.join(', ')}]` : runs.map(([x, n]) => `[${x}]${n > 1 ? ` * ${n}` : ''}`).join(' + ') : plain ? `c(${L.join(', ')})` : `rep(c(${runs.map(r => r[0]).join(', ')}), c(${runs.map(r => r[1]).join(', ')}))`; };
  const source = () => tied() ? `  # icc: upper 80% limit from the data, estimate ${P.tie.est}` : '';
  const pyHead = () => `import math
import numpy as np
from scipy import stats

p1, p2 = ${P.p1}, ${P.p2}  # rates in the two arms${P.guess ? '; p2 is an example, not from the data' : ''}
icc, goal, alpha = ${P.icc}, ${P.goal}, ${P.alpha}${source()}
sizes = ${list('py')}  # records recruited per area, equally likely
areas_lost, records_lost = ${P.gone}, ${P.miss}  # loss is unrelated to the outcome and to the arm

BINS = 8192
left = np.zeros(max(sizes) + 1)  # chance of each number of records left in an area
for m in set(sizes): left[:m + 1] += stats.binom.pmf(np.arange(m + 1), m, 1 - records_lost) * sizes.count(m) / len(sizes)

def spread(p):  # distribution of an area's rate (beta-binomial), in narrow bins that keep their average
    r = max(icc, 1e-7); w = np.zeros(BINS + 1); z = np.zeros(BINS + 1)
    for k in range(1, len(left)):
        if left[k] > 1e-13:
            x = np.arange(k + 1); q = left[k] * stats.betabinom.pmf(x, k, p * (1 - r) / r, (1 - p) * (1 - r) / r); i = (x / k * BINS).astype(int)
            np.add.at(w, i, q); np.add.at(z, i, q * x / k)
    return w, z / np.where(w > 0, w, 1)
`, pyTail = () => `
low = ${S.exact ? S.low : `${Rates.most + S.step}  # ${Rates.most} areas or fewer fall short of the goal`}${S.exact ? `  # the smallest${S.step > 1 ? ' even' : ''} number of areas that reaches the goal` : ''}
high = low
while power(high) < goal: high *= 2
low = max(low, high // 2)
while high - low > ${S.step}:
    mid = low + ${S.step > 1 ? '2 * ((high - low) // 4)' : '(high - low) // 2'}
    if power(mid) >= goal: high = mid
    else: low = mid
K = low if power(low) >= goal else high
print(K, "areas${S.loss ? ' to recruit' : ''}, power", round(power(K), 4))
`;
  const pyYes = () => `${pyHead()}
R = 20011  # evenly spread draws of a whole study: a lattice, so the answer is the same every time
def table(p):
    w, z = spread(p); i = np.searchsorted(np.cumsum(w), (np.arange(R) + .4) / R); return np.append(z, np.nan)[i]
tables = table(p1), table(p2)

${!S.r2 ? `def power(K):  # share of the draws in which a t test on area rates finds the difference
    n = math.floor(K / 2 * (1 - areas_lost) + 1e-9); N, S, Q = np.zeros((3, 2, R)); a = 1
    for i in range(2 * n):
        a = a * 1234 % R; x = tables[i % 2][(np.arange(R) * a + i * 12347) % R]; ok = ~np.isnan(x); x = np.where(ok, x, 0)
        N[i % 2] += ok; S[i % 2] += x; Q[i % 2] += x * x
    ok = (N.min(0) > 0) & (N.sum(0) > 2); N, S, Q = N[:, ok], S[:, ok], Q[:, ok]; v = N.sum(0) - 2
    noise = np.maximum(0, (Q - S * S / N).sum(0)) / v * (1 / N).sum(0)
    return float(((S[0] / N[0] - S[1] / N[1]) ** 2 > stats.t.isf(alpha / 2, v) ** 2 * noise + 1e-12).sum() / R)
` : `explained = ${S.r2}  # share of the variance of area rates that a baseline explains in each arm
sds = [math.sqrt(np.average((z - np.average(z, weights=w)) ** 2, weights=w)) for w, z in (spread(p1), spread(p2))]
bell = stats.norm.ppf((np.arange(R) + .5) / R)

def power(K):  # share of the draws in which a regression of the area rates on arm and baseline finds the difference
    n = math.floor(K / 2 * (1 - areas_lost) + 1e-9); N, S, Q, B, C, D = np.zeros((6, 2, R)); a = 1; t = np.arange(R)
    for i in range(2 * n):
        g = i % 2; a = a * 1234 % R; x = tables[g][(t * a + 2 * i * 12347) % R] - (p1, p2)[g]; a = a * 1234 % R; ok = ~np.isnan(x); x = np.where(ok, x, 0)
        z = ok * (math.sqrt(explained) / sds[g] * x + math.sqrt(1 - explained) * bell[(t * a + (2 * i + 1) * 12347) % R])
        N[g] += ok; S[g] += x; Q[g] += x * x; B[g] += z; C[g] += z * z; D[g] += x * z
    ok = (N.min(0) > 0) & (N.sum(0) > 3); N, S, Q, B, C, D = (q[:, ok] for q in (N, S, Q, B, C, D)); v = N.sum(0) - 3
    inner = (C - B * B / N).sum(0); slope = (D - S * B / N).sum(0) / inner; gap = B[0] / N[0] - B[1] / N[1]
    noise = np.maximum(0, (Q - S * S / N).sum(0) - slope ** 2 * inner) / v * ((1 / N).sum(0) + gap ** 2 / inner)
    return float(((p1 - p2 + S[0] / N[0] - S[1] / N[1] - slope * gap) ** 2 > stats.t.isf(alpha / 2, v) ** 2 * noise + 1e-12).sum() / R)
`}${pyTail()}`;
  const pyMany = () => `${pyHead()}
def moments(p):
    w, z = spread(p); w = w / w.sum(); m = (w * z).sum(); return [m] + [(w * (z - m) ** j).sum() for j in (2, 3, 4)]
a, b = sorted((moments(p1), moments(p2)), reverse=True)

def power(K):  # normal curve for the t statistic, allowing for skewed area rates
    n = math.floor(K / 2 * (1 - areas_lost) + 1e-9) * (1 - left[0]); sd = math.sqrt((a[1] + b[1]) / n); far = (a[0] - b[0]) / sd
    lean = (a[2] - b[2]) / n ** 2 / sd ** 3; wide = (a[3] - a[1] ** 2 + b[3] - b[1] ** 2) / n ** 3 / sd ** 4
${S.r2 ? `    if n < 1.995: return 0
    explained = ${S.r2} * (math.sqrt(a[1]) + math.sqrt(b[1])) ** 2 / 2 / (a[1] + b[1])  # what a baseline explains of area rates in each arm, with one slope for both
    far /= math.sqrt(1 - explained); lean *= (1 - explained) ** 1.5; wide *= (1 - explained) ** 2
    v = 2 * n - 3; c = stats.t.isf(alpha / 2, v); total = 0
    for i in range(1, 12, 2):  # arms differ in baseline by chance: six equally likely cases
        nc = far / math.sqrt(1 + stats.t.ppf(.5 + i / 24, 2 * n - 2) ** 2 / (2 * n - 2))
        total += (stats.nct.sf(c, v, nc) + stats.nct.cdf(-c, v, nc)) / 6
    skewed = (far * (1 + 3 / 8 * wide) - lean / 2 - c) / math.sqrt(max(.05, 1 - far * lean + far ** 2 / 4 * wide))
    more = stats.norm.cdf(skewed) - stats.norm.cdf(far - c)
    return min(1, max(0, total + (more * min(1, max(0, (2 * n - 8) / 8)) if more > 0 else more)))` : `    return stats.norm.cdf((far * (1 + 3 / 8 * wide) - lean / 2 - stats.t.isf(alpha / 2, 2 * n - 2)) / math.sqrt(max(.05, 1 - far * lean + far ** 2 / 4 * wide)))`}
${pyTail()}`;
  const rHead = () => `p1 <- ${P.p1}; p2 <- ${P.p2}  # rates in the two arms${P.guess ? '; p2 is an example, not from the data' : ''}
icc <- ${P.icc}; goal <- ${P.goal}; alpha <- ${P.alpha}${source()}
sizes <- ${list('r')}  # records recruited per area, equally likely
areas_lost <- ${P.gone}; records_lost <- ${P.miss}  # loss is unrelated to the outcome and to the arm

BINS <- 8192
left <- rowMeans(sapply(sizes, function(m) dbinom(0:max(sizes), m, 1 - records_lost)))  # chance of each number of records left in an area
spread <- function(p) {  # distribution of an area's rate (beta-binomial), in narrow bins that keep their average
  r <- max(icc, 1e-7); a <- p * (1 - r) / r; b <- (1 - p) * (1 - r) / r; w <- z <- numeric(BINS + 1)
  for (k in which(left[-1] > 1e-13)) {
    x <- 0:k; q <- left[k + 1] * exp(lchoose(k, x) + lbeta(x + a, k - x + b) - lbeta(a, b)); i <- floor(x / k * BINS) + 1
    t <- rowsum(cbind(q, q * x / k), i); i <- as.integer(rownames(t)); w[i] <- w[i] + t[, 1]; z[i] <- z[i] + t[, 2]
  }
  list(w = w, z = z / ifelse(w > 0, w, 1))
}
`, rTail = () => `
low <- ${S.exact ? S.low : `${Rates.most + S.step}  # ${Rates.most} areas or fewer fall short of the goal`}${S.exact ? `  # the smallest${S.step > 1 ? ' even' : ''} number of areas that reaches the goal` : ''}
high <- low
while (power(high) < goal) high <- high * 2
low <- max(low, high %/% 2)
while (high - low > ${S.step}) { mid <- low + ${S.step > 1 ? '2 * ((high - low) %/% 4)' : '(high - low) %/% 2'}; if (power(mid) >= goal) high <- mid else low <- mid }
K <- if (power(low) >= goal) low else high
cat(K, "areas${S.loss ? ' to recruit' : ''}, power", round(power(K), 4), "\\n")
`;
  const rYes = () => `${rHead()}
R <- 20011  # evenly spread draws of a whole study: a lattice, so the answer is the same every time
table_of <- function(p) { s <- spread(p); c(s$z, NA)[findInterval((0:(R - 1) + .4) / R, cumsum(s$w), left.open = TRUE) + 1] }
tables <- list(table_of(p1), table_of(p2))

${!S.r2 ? `power <- function(K) {  # share of the draws in which a t test on area rates finds the difference
  n <- floor(K / 2 * (1 - areas_lost) + 1e-9); N <- S <- Q <- matrix(0, R, 2); a <- 1
  for (i in 0:(2 * n - 1)) {
    a <- (a * 1234) %% R; g <- i %% 2 + 1; x <- tables[[g]][(0:(R - 1) * a + i * 12347) %% R + 1]; ok <- !is.na(x); x[!ok] <- 0
    N[, g] <- N[, g] + ok; S[, g] <- S[, g] + x; Q[, g] <- Q[, g] + x^2
  }
  ok <- N[, 1] > 0 & N[, 2] > 0 & rowSums(N) > 2; N <- N[ok, , drop = FALSE]; S <- S[ok, , drop = FALSE]; Q <- Q[ok, , drop = FALSE]; v <- rowSums(N) - 2
  noise <- pmax(0, rowSums(Q - S^2 / N)) / v * rowSums(1 / N)
  sum((S[, 1] / N[, 1] - S[, 2] / N[, 2])^2 > qt(1 - alpha / 2, v)^2 * noise + 1e-12) / R
}
` : `explained <- ${S.r2}  # share of the variance of area rates that a baseline explains in each arm
sds <- sapply(c(p1, p2), function(p) { s <- spread(p); w <- s$w / sum(s$w); sqrt(sum(w * (s$z - sum(w * s$z))^2)) })
bell <- qnorm((0:(R - 1) + .5) / R)

power <- function(K) {  # share of the draws in which a regression of the area rates on arm and baseline finds the difference
  n <- floor(K / 2 * (1 - areas_lost) + 1e-9); N <- S <- Q <- B <- C <- D <- matrix(0, R, 2); a <- 1; t <- 0:(R - 1)
  for (i in 0:(2 * n - 1)) {
    g <- i %% 2 + 1; a <- (a * 1234) %% R; x <- tables[[g]][(t * a + 2 * i * 12347) %% R + 1] - c(p1, p2)[g]; a <- (a * 1234) %% R; ok <- !is.na(x); x[!ok] <- 0
    z <- ok * (sqrt(explained) / sds[g] * x + sqrt(1 - explained) * bell[(t * a + (2 * i + 1) * 12347) %% R + 1])
    N[, g] <- N[, g] + ok; S[, g] <- S[, g] + x; Q[, g] <- Q[, g] + x^2; B[, g] <- B[, g] + z; C[, g] <- C[, g] + z^2; D[, g] <- D[, g] + x * z
  }
  ok <- N[, 1] > 0 & N[, 2] > 0 & rowSums(N) > 3; cut <- function(q) q[ok, , drop = FALSE]; N <- cut(N); S <- cut(S); Q <- cut(Q); B <- cut(B); C <- cut(C); D <- cut(D); v <- rowSums(N) - 3
  inner <- rowSums(C - B^2 / N); slope <- rowSums(D - S * B / N) / inner; gap <- B[, 1] / N[, 1] - B[, 2] / N[, 2]
  noise <- pmax(0, rowSums(Q - S^2 / N) - slope^2 * inner) / v * (rowSums(1 / N) + gap^2 / inner)
  sum((p1 - p2 + S[, 1] / N[, 1] - S[, 2] / N[, 2] - slope * gap)^2 > qt(1 - alpha / 2, v)^2 * noise + 1e-12) / R
}
`}${rTail()}`;
  const rMany = () => `${rHead()}
moments <- function(p) { s <- spread(p); w <- s$w / sum(s$w); m <- sum(w * s$z); c(m, sapply(2:4, function(j) sum(w * (s$z - m)^j))) }
a <- moments(max(p1, p2)); b <- moments(min(p1, p2))

power <- function(K) {  # normal curve for the t statistic, allowing for skewed area rates
  n <- floor(K / 2 * (1 - areas_lost) + 1e-9) * (1 - left[1]); sd <- sqrt((a[2] + b[2]) / n); far <- (a[1] - b[1]) / sd
  lean <- (a[3] - b[3]) / n^2 / sd^3; wide <- (a[4] - a[2]^2 + b[4] - b[2]^2) / n^3 / sd^4
${S.r2 ? `  if (n < 1.995) return(0)
  explained <- ${S.r2} * (sqrt(a[2]) + sqrt(b[2]))^2 / 2 / (a[2] + b[2])  # what a baseline explains of area rates in each arm, with one slope for both
  far <- far / sqrt(1 - explained); lean <- lean * (1 - explained)^1.5; wide <- wide * (1 - explained)^2
  v <- 2 * n - 3; cr <- qt(1 - alpha / 2, v)
  nc <- far / sqrt(1 + qt(.5 + seq(1, 11, 2) / 24, 2 * n - 2)^2 / (2 * n - 2))  # arms differ in baseline by chance: six equally likely cases
  more <- pnorm((far * (1 + 3 / 8 * wide) - lean / 2 - cr) / sqrt(max(.05, 1 - far * lean + far^2 / 4 * wide))) - pnorm(far - cr)
  min(1, max(0, mean(pt(cr, v, nc, lower.tail = FALSE) + pt(-cr, v, nc)) + if (more > 0) more * min(1, max(0, (2 * n - 8) / 8)) else more))` : `  pnorm((far * (1 + 3 / 8 * wide) - lean / 2 - qt(1 - alpha / 2, 2 * n - 2)) / sqrt(max(.05, 1 - far * lean + far^2 / 4 * wide)))`}
}
${rTail()}`;
  const pyBoth = () => `import math
import numpy as np
from scipy import ${P.gap ? 'special, ' : ''}stats

p1, p2 = ${P.p1}, ${P.p2}  # rates in the two arms${P.guess ? '; p2 is an example, not from the data' : ''}
icc, goal, alpha = ${P.icc}, ${P.goal}, ${P.alpha}${source()}
sizes = ${list('py')}  # records recruited per area in each arm, equally likely
${P.gap ? `varies = ${P.gap}  # SD between areas of the true difference in rates${P.spread?.gap ? `: upper 80% limit from the data, estimate ${P.spread.est}` : ''}
` : ''}areas_lost, records_lost = ${P.gone}, ${P.miss}  # loss is unrelated to the outcome and to the arm

R = 20011  # evenly spread draws (a lattice), so the answer is the same every time
def spot(i): return ((np.arange(R) * pow(8087, i + 1, R) + (i + 1) * 12347) % R + .5) / R
${P.gap ? `
def counts(m, p, r, u):  # tries that succeed in m, at the point u, when the chance varies as a beta distribution around p
    up = p > .5; p = np.where(up, 1 - p, p).clip(1e-12); u = np.where(up, 1 - u, u); h = (1 - r) / r; a = p * h; b = (1 - p) * h
    l = special.gammaln(m + b) - special.gammaln(m + h) + special.gammaln(h) - special.gammaln(b); c = np.exp(l); k = np.zeros(R)
    for i in range(int(m.max())):
        on = (c < u) & (i < m)
        if not on.any(): break
        l[on] += np.log((m[on] - i) / (i + 1) * (i + a[on]) / (m[on] - i - 1 + b[on])); c[on] += np.exp(l[on]); k += on
    return np.where(up, m - k, k)

` : ''}size = np.array(sizes)[(spot(1) * len(sizes)).astype(int)]; rate = []
for j, p in enumerate((p1, p2)):  # an area that is high in one arm is as high in the other
    r = max(icc, 1e-6); q = stats.beta.ppf(spot(0), p * (1 - r) / r, (1 - p) * (1 - r) / r)${P.gap ? '\n    if j == 0: first = q' : ''}
    m = stats.binom.ppf(spot(2 + j), size[:, j], 1 - records_lost) if records_lost else size[:, j]
${P.gap ? `    if j == 1:  # the part of the spread that the two beta distributions do not give already
        extra = min(.98, max(0, varies ** 2 - (first - q).var()) / (q * (1 - q)).mean())
        if extra > 1e-9:
            rate.append(np.where(m > 0, counts(m, q, extra, spot(5)) / np.maximum(m, 1), np.nan)); break
` : ''}    rate.append(np.where(m > 0, stats.binom.ppf(spot(4 + j), m, q) / np.maximum(m, 1), np.nan))
D = np.sort(rate[0] - rate[1])  # difference within an area; areas with an empty arm last

def power(K):
    n = math.floor(K * (1 - areas_lost) + 1e-9)
${S.exact ? `    N, S, Q = np.zeros((3, R)); a = 1  # share of the draws in which a paired t test finds the difference
    for i in range(n):
        a = a * 1234 % R; x = D[(np.arange(R) * a + i * 12347) % R]; ok = ~np.isnan(x); x = np.where(ok, x, 0); N += ok; S += x; Q += x * x
    ok = N > 1; N, S, Q = N[ok], S[ok], Q[ok]
    return float(((S / N) ** 2 > stats.t.isf(alpha / 2, N - 1) ** 2 * np.maximum(0, Q - S * S / N) / (N - 1) / N + 1e-12).sum() / R)` : `    d = D[~np.isnan(D)]; n *= len(d) / R; m = d.mean(); v, k3, k4 = (((d - m) ** j).mean() for j in (2, 3, 4))  # normal curve for the t statistic, allowing for skewness
    sd = math.sqrt(v / n); far = abs(m) / sd; lean = math.copysign(1, m) * k3 / n ** 2 / sd ** 3; wide = (k4 - v * v) / n ** 3 / sd ** 4
    return stats.norm.cdf((far * (1 + 3 / 8 * wide) - lean / 2 - stats.t.isf(alpha / 2, n - 1)) / math.sqrt(max(.05, 1 - far * lean + far ** 2 / 4 * wide)))`}
${pyTail()}`;
  const rBoth = () => `p1 <- ${P.p1}; p2 <- ${P.p2}  # rates in the two arms${P.guess ? '; p2 is an example, not from the data' : ''}
icc <- ${P.icc}; goal <- ${P.goal}; alpha <- ${P.alpha}
size <- cbind(${list('r', 0)}, ${list('r', 1)})  # records recruited per area in each arm, equally likely
${P.gap ? `varies <- ${P.gap}  # SD between areas of the true difference in rates${P.spread?.gap ? `: upper 80% limit from the data, estimate ${P.spread.est}` : ''}
` : ''}areas_lost <- ${P.gone}; records_lost <- ${P.miss}  # loss is unrelated to the outcome and to the arm

R <- 20011  # evenly spread draws (a lattice), so the answer is the same every time
spot <- function(i) { a <- 1; for (k in 0:i) a <- (a * 8087) %% R; ((0:(R - 1) * a + (i + 1) * 12347) %% R + .5) / R }
size <- size[floor(spot(1) * nrow(size)) + 1, ]
${P.gap ? `counts <- function(m, p, r, u) {  # tries that succeed in m, at the point u, when the chance varies as a beta distribution around p
  up <- p > .5; p <- pmax(ifelse(up, 1 - p, p), 1e-12); u <- ifelse(up, 1 - u, u); h <- (1 - r) / r; a <- p * h; b <- (1 - p) * h
  l <- lgamma(m + b) - lgamma(m + h) + lgamma(h) - lgamma(b); c <- exp(l); k <- numeric(R)
  for (i in 0:(max(m) - 1)) {
    on <- which(c < u & i < m); if (!length(on)) break
    l[on] <- l[on] + log((m[on] - i) / (i + 1) * (i + a[on]) / (m[on] - i - 1 + b[on])); c[on] <- c[on] + exp(l[on]); k[on] <- k[on] + 1
  }
  ifelse(up, m - k, k)
}
` : ''}rate <- function(j, p) {  # an area that is high in one arm is as high in the other
  r <- max(icc, 1e-6); q <- qbeta(spot(0), p * (1 - r) / r, (1 - p) * (1 - r) / r)
  m <- if (records_lost > 0) qbinom(spot(2 + j), size[, j + 1], 1 - records_lost) else size[, j + 1]
${P.gap ? `  if (j == 0) first <<- q else {  # the part of the spread that the two beta distributions do not give already
    extra <- min(.98, max(0, varies^2 - mean((first - q - mean(first - q))^2)) / mean(q * (1 - q)))
    if (extra > 1e-9) return(ifelse(m > 0, counts(m, q, extra, spot(5)) / pmax(m, 1), NA))
  }
` : ''}  ifelse(m > 0, qbinom(spot(4 + j), m, q) / pmax(m, 1), NA)
}
one <- rate(0, p1); two <- rate(1, p2); D <- sort(one - two, na.last = TRUE)  # difference within an area; areas with an empty arm last

power <- function(K) {
  n <- floor(K * (1 - areas_lost) + 1e-9)
${S.exact ? `  N <- S <- Q <- numeric(R); a <- 1  # share of the draws in which a paired t test finds the difference
  for (i in 0:(n - 1)) { a <- (a * 1234) %% R; x <- D[(0:(R - 1) * a + i * 12347) %% R + 1]; ok <- !is.na(x); x[!ok] <- 0; N <- N + ok; S <- S + x; Q <- Q + x^2 }
  ok <- N > 1; N <- N[ok]; S <- S[ok]; Q <- Q[ok]
  sum((S / N)^2 > qt(1 - alpha / 2, N - 1)^2 * pmax(0, Q - S^2 / N) / (N - 1) / N + 1e-12) / R` : `  d <- D[!is.na(D)]; n <- n * length(d) / R; m <- mean(d); v <- mean((d - m)^2)  # normal curve for the t statistic, allowing for skewness
  sd <- sqrt(v / n); far <- abs(m) / sd; lean <- sign(m) * mean((d - m)^3) / n^2 / sd^3; wide <- (mean((d - m)^4) - v^2) / n^3 / sd^4
  pnorm((far * (1 + 3 / 8 * wide) - lean / 2 - qt(1 - alpha / 2, n - 1)) / sqrt(max(.05, 1 - far * lean + far^2 / 4 * wide)))`}
}
${rTail()}`;
  const py = () => { if (P.kind === 'both') return pyBoth(); if (P.kind === 'rate') return S.exact ? pyYes() : pyMany(); const k = P.kind, two = k === 'within', side = S.step, head = `from scipy import stats\nimport math\n\n${k === 'dep' ? '' : `d = ${P.d}; `}${two ? `varies = ${S.tau}  # SD of the effect between areas${P.spread ? `: upper 80% limit from the data, estimate ${num(P.spread.est, 2)}` : ''}\n` : ''}icc, goal, alpha = ${P.icc}, ${P.goal}, ${P.alpha}${source()}\n${S.r2 ? `explained = ${S.r2}  # share of the variance ${two ? 'within areas' : 'of area averages'} that a baseline explains\n` : ''}sizes = ${list('py')}  # records recruited per area${two ? ' in each arm' : ''}, equally likely\n`;
    const loss = !S.loss ? (k === 'dep' ? 'm = sizes[0]\n' : `h = sum(${two ? '1 / a + 1 / b for a, b' : '1 / m for m'} in sizes) / len(sizes)\n${S.wide ? `wide = sum(${two ? '(1 / a + 1 / b) ** 2 for a, b' : '1 / m ** 2 for m'} in sizes) / len(sizes) - h ** 2  # how much areas differ in precision\n` : ''}${S.r2 && two ? 'mean = sum(a + b for a, b in sizes) / len(sizes)\n' : ''}`) : `areas_lost, records_lost = ${P.gone}, ${P.miss}  # loss is unrelated to the outcome and to the arm\n\nstay = h = mean = square = ${S.wide ? 'wide = ' : ''}0  # over areas with records left\nfor m in sizes:\n    arms = []\n    for u in ${two ? 'm' : '(m,)'}:\n        p = [stats.binom.pmf(j, u, 1 - records_lost) for j in range(1, u + 1)]\n        arms.append([sum(p)] + [sum(q * f(j) for j, q in enumerate(p, 1)) / sum(p) for f in (lambda j: 1 / j, lambda j: j, lambda j: j * j${S.wide ? ', lambda j: 1 / j ** 2' : ''})])\n    w = math.prod(a[0] for a in arms); stay += w\n    h += w * sum(a[1] for a in arms); mean += w * sum(a[2] for a in arms); square += w * sum(a[3] for a in arms)\n${S.wide ? '    wide += w * (sum(a[1] for a in arms) ** 2 + sum(a[4] - a[1] ** 2 for a in arms))\n' : ''}h, mean, square, empty = h / stay, mean / stay, square / stay, 1 - stay / len(sizes)\n${S.wide ? 'wide = wide / stay - h ** 2  # how much areas differ in precision\n' : ''}\ndef kept(K):  # areas left to analyse${side > 1 ? ', in equal arms' : ''}\n    n = math.floor(K / ${side} * (1 - areas_lost) + 1e-9)\n    return ${side} * n * (1 - empty)\n`;
    const more = (noise, other, far) => S.wide ? ` + heavier(K, ${far}, c, ${noise}, ${other})` : '', cap = t => S.wide ? `min(1, max(0, ${t}))` : t, tails = S.wide ? `\ndef heavier(K, far, c, noise, other):  # areas that differ in precision give the t statistic heavier tails\n    tail = 3 * noise ** 2 * wide / (other + noise * h) ** 2 / (K + 6)\n    more = stats.norm.cdf((far * (1 + 3 / 8 * tail) - c) / math.sqrt(1 + far ** 2 / 4 * tail)) - stats.norm.cdf(far - c)\n    return more * min(1, max(0, (K - 4) / 4)) if more > 0 else more  # a gain counts in full from 8 areas on\n` : '';
    return `${head}${loss}${tails}\ndef power(K):\n${S.loss ? `    K = kept(K)\n    if K < ${{ between: 3.5, within: 2.5, dep: 1.5 }[k]}: return 0\n` : ''}${k === 'dep' ? `    ${S.loss ? 'm = mean - (square / mean - mean) / (K - 1); v = K * (mean - 1)' : 'v = K * (m - 1)'}\n    return stats.f.sf(stats.f.isf(alpha, K - 1, v) / (1 + m * icc / (1 - icc)), K - 1, v)` : S.r2 ? two ? `    f = K * (mean - 2)  # degrees of freedom for the slope of the baseline\n    left = min(1, (1 - explained) * (1 + 1 / (f - 2))) if f >= 10 else 1  # noise within areas that remains\n    v = K - 1; nc = d * math.sqrt(K / (varies ** 2 + left * (1 - icc) * h)); c = stats.t.isf(alpha / 2, v)\n    return ${cap('stats.nct.sf(c, v, nc) + stats.nct.cdf(-c, v, nc)' + more('left * (1 - icc)', 'varies ** 2', 'nc'))}` : `    v = K - 3; c = stats.t.isf(alpha / 2, v); total = 0\n    for i in range(1, 12, 2):  # arms differ in baseline by chance: six equally likely cases\n        kept_information = 1 / (1 + stats.t.ppf(.5 + i / 24, K - 2) ** 2 / (K - 2))\n        nc = d * math.sqrt(K / 4 / (icc + (1 - icc) * h) / (1 - explained) * kept_information)\n        total += (stats.nct.sf(c, v, nc) + stats.nct.cdf(-c, v, nc)) / 6\n    return ${cap('total' + more('1 - icc', 'icc', 'd * math.sqrt(K / 4 / (icc + (1 - icc) * h) / (1 - explained))'))}` : `    v = K - ${side}; nc = d * math.sqrt(${two ? 'K / (varies ** 2 + (1 - icc) * h)' : 'K / 4 / (icc + (1 - icc) * h)'}); c = stats.t.isf(alpha / 2, v)\n    return ${cap('stats.nct.sf(c, v, nc) + stats.nct.cdf(-c, v, nc)' + more('1 - icc', two ? 'varies ** 2' : 'icc', 'nc'))}`}\n\nK = ${S.low}\nwhile power(K) < goal:\n    K += ${S.step}\nprint(K, "areas${S.loss ? ' to recruit' : ''}, power", round(power(K), 4))\n`; };
  const rr = () => { if (P.kind === 'both') return rBoth(); if (P.kind === 'rate') return S.exact ? rYes() : rMany(); const k = P.kind, two = k === 'within', side = S.step, head = `${k === 'dep' ? '' : `d <- ${P.d}; `}${two ? `varies <- ${S.tau}  # SD of the effect between areas${P.spread ? `: upper 80% limit from the data, estimate ${num(P.spread.est, 2)}` : ''}\n` : ''}icc <- ${P.icc}; goal <- ${P.goal}; alpha <- ${P.alpha}${source()}\n${S.r2 ? `explained <- ${S.r2}  # share of the variance ${two ? 'within areas' : 'of area averages'} that a baseline explains\n` : ''}${two ? `one <- ${list('r', 0)}; two <- ${list('r', 1)}  # records recruited per area in each arm, equally likely` : `sizes <- ${list('r')}  # records recruited per area, equally likely`}\n`;
    const loss = !S.loss ? (k === 'dep' ? 'm <- sizes[1]\n' : `h <- mean(${two ? '1 / one + 1 / two' : '1 / sizes'})\n${S.wide ? `wide <- mean(${two ? '(1 / one + 1 / two)^2' : '1 / sizes^2'}) - h^2  # how much areas differ in precision\n` : ''}${S.r2 && two ? 'mean_left <- mean(one + two)\n' : ''}`) : `areas_lost <- ${P.gone}; records_lost <- ${P.miss}  # loss is unrelated to the outcome and to the arm\n\narm <- function(u) { j <- 1:u; p <- dbinom(j, u, 1 - records_lost); c(sum(p), sum(p / j) / sum(p), sum(p * j) / sum(p), sum(p * j^2) / sum(p)${S.wide ? ', sum(p / j^2) / sum(p)' : ''}) }\neach <- ${two ? 'mapply(function(u, v) { a <- cbind(arm(u), arm(v));' : 'sapply(sizes, function(m) { a <- cbind(arm(m));'} w <- prod(a[1, ]); c(w, w * rowSums(a[2:4, , drop = FALSE])${S.wide ? ', w * (sum(a[2, ])^2 + sum(a[5, ] - a[2, ]^2))' : ''}) }${two ? ', one, two' : ''})\nstay <- sum(each[1, ]); h <- sum(each[2, ]) / stay; mean_left <- sum(each[3, ]) / stay; square <- sum(each[4, ]) / stay;${S.wide ? ' wide <- sum(each[5, ]) / stay - h^2;' : ''} empty <- 1 - stay / length(${two ? 'one' : 'sizes'})\nkept <- function(K) { n <- floor(K / ${side} * (1 - areas_lost) + 1e-9); ${side} * n * (1 - empty) }  # areas left to analyse${side > 1 ? ', in equal arms' : ''}\n`;
    const more = (noise, other, far) => S.wide ? ` + heavier(K, ${far}, cr, ${noise}, ${other})` : '', cap = t => S.wide ? `min(1, max(0, ${t}))` : t, tails = S.wide ? `heavier <- function(K, far, cr, noise, other) {  # areas that differ in precision give the t statistic heavier tails\n  tail <- 3 * noise^2 * wide / (other + noise * h)^2 / (K + 6)\n  more <- pnorm((far * (1 + 3 / 8 * tail) - cr) / sqrt(1 + far^2 / 4 * tail)) - pnorm(far - cr)\n  if (more > 0) more * min(1, max(0, (K - 4) / 4)) else more  # a gain counts in full from 8 areas on\n}\n` : '';
    return `${head}${loss}${tails}power <- function(K) {\n${S.loss ? `  K <- kept(K); if (K < ${{ between: 3.5, within: 2.5, dep: 1.5 }[k]}) return(0)\n` : ''}${k === 'dep' ? `  ${S.loss ? 'm <- mean_left - (square / mean_left - mean_left) / (K - 1); v <- K * (mean_left - 1)' : 'v <- K * (m - 1)'}\n  pf(qf(1 - alpha, K - 1, v) / (1 + m * icc / (1 - icc)), K - 1, v, lower.tail = FALSE)` : S.r2 ? two ? `  f <- K * (mean_left - 2)  # degrees of freedom for the slope of the baseline\n  left <- if (f >= 10) min(1, (1 - explained) * (1 + 1 / (f - 2))) else 1  # noise within areas that remains\n  v <- K - 1; nc <- d * sqrt(K / (varies^2 + left * (1 - icc) * h)); cr <- qt(1 - alpha / 2, v)\n  ${cap('pt(cr, v, nc, lower.tail = FALSE) + pt(-cr, v, nc)' + more('left * (1 - icc)', 'varies^2', 'nc'))}` : `  v <- K - 3; cr <- qt(1 - alpha / 2, v)\n  kept_information <- 1 / (1 + qt(.5 + seq(1, 11, 2) / 24, K - 2)^2 / (K - 2))  # arms differ in baseline by chance: six equally likely cases\n  nc <- d * sqrt(K / 4 / (icc + (1 - icc) * h) / (1 - explained) * kept_information)\n  ${cap('mean(pt(cr, v, nc, lower.tail = FALSE) + pt(-cr, v, nc))' + more('1 - icc', 'icc', 'd * sqrt(K / 4 / (icc + (1 - icc) * h) / (1 - explained))'))}` : `  v <- K - ${side}; nc <- d * sqrt(${two ? 'K / (varies^2 + (1 - icc) * h)' : 'K / 4 / (icc + (1 - icc) * h)'}); cr <- qt(1 - alpha / 2, v)\n  ${cap('pt(cr, v, nc, lower.tail = FALSE) + pt(-cr, v, nc)' + more('1 - icc', two ? 'varies^2' : 'icc', 'nc'))}`}\n}\nK <- ${S.low}\nwhile (power(K) < goal) K <- K + ${S.step}\ncat(K, "areas${S.loss ? ' to recruit' : ''}, power", round(power(K), 4), "\\n")\n`; };
  hide();
  /* The number of areas can be asked for: the control changed last finds it. Yes or no plans take long to work out, so a drag follows their approximation. */
  const need = (w, x, rough) => { const q = { ...P, [w.k]: x, rough }; if (q.kind === 'dep' ? q.icc < .001 : yesNo(q.kind) && Math.abs(q.p1 - q.p2) < 1e-9) return NaN; const s = Study.make(q); return s.capped ? NaN : s.need; };
  const base = { id: 'plan', title: 'Areas', coarse: 60, context: k => JSON.stringify({ ...P, [k]: 0 }), ways: () => NUMS.filter(k => !rows[k].hidden && !(P.from && P.kind !== 'dep' && (k === 'm' || k === 'v'))).map(k => { const r = rows[k].querySelector('input'); return { k, name: rows[k].querySelector('b').textContent.trim(), lo: +r.min, hi: +r.max, step: +(r.dataset.step || r.step), curve: +r.dataset.curve || 1, count: k === 'm' }; }), at: w => P[w.k] };
  const model = { ...base, get first() { return P.kind === 'dep' ? 'icc' : yesNo(P.kind) ? 'p2' : 'd'; }, value: (w, x) => need(w, x), quick: { ...base, get coarse() { return P.kind === 'both' ? 18 : 36; }, slow: true, value: (w, x) => need(w, x, true) }, slow: () => yesNo(P.kind), unit: () => 1, stride: () => S?.step || 1, answer: () => [big.textContent, unit.textContent], dead: () => !S, text: y => whole(y) + ' areas', show: t => say(big, t.split(' ')[0]), move(w, x) { const r = rows[w.k].querySelector('input'); setExact(r, x); r.dispatchEvent(new Event('input', { bubbles: true })); P[w.k] = x; } };
  const goal = asked(page, ctrl, big, sub, model);
  return {
    goal, title: 'How many areas do I need?', plot, get P() { return P; }, get S() { if (stale) redo(); return S; }, dots: () => dots, readout: () => ({ name: 'areas', value: big.textContent }), texts: () => (stale && redo(), S) ? { Methods: methods(), Python: py(), R: rr() } : {}, methods,
    // A saved plan carries its goal. Whatever it lacks, because the control is newer or was at none, takes its starting value; a plan from data keeps the other controls as they are.
    load(q) { q = Object.fromEntries(Object.entries(q).filter(([, v]) => v != null && !Number.isNaN(v))); Object.assign(P, 'goal' in q ? START : {}, { from: undefined, scaled: undefined, guess: undefined, spread: undefined, tie: undefined }, q); own = null; filling = true; const want = { ...P }, held = {}; for (const k of NUMS) { const r = rows[k].querySelector('input'); setExact(r, clamp(want[k], +r.min, +r.max)); r.dispatchEvent(new Event('input', { bubbles: true })); const a = +r.min, b = +r.max; if (want[k] < a || want[k] > b) { P[k] = clamp(want[k], a, b); held[k] = `${rows[k].querySelector('b')?.textContent.trim() || k} ${k === 'm' ? whole(want[k]) : num(want[k], /^(icc|p.|gap)$/.test(k) ? 3 : 2)} taken as ${k === 'm' ? whole(P[k]) : num(P[k], /^(icc|p.|gap)$/.test(k) ? 3 : 2)}`; if (P.from && (k === 'm' || k === 'v')) delete held[k]; } else P[k] = want[k]; } filling = false; limits = held; rows.kind.querySelectorAll('input').forEach((r, i) => { r.checked = Object.keys(KINDS)[i] === P.kind; }); stale = true; hide(); },
    run: () => ({ kind: 'Plan', title: P.kind === 'dep' ? `Find ICC ${told(P.icc, 3)}` : yesNo(P.kind) ? `${rate(P.p1)} against ${rate(P.p2)}, ICC ${told(P.icc, 3)}` : `Effect ${told(P.d, 2)}, ICC ${told(P.icc, 3)}`, value: S ? (S.capped ? '200,000+' : whole(S.need)) + ' areas' : 'none', detail: [`${part(P.goal)} chance`, P.from && P.kind !== 'dep' ? `${num(S.mean, 1)} per area, sizes ${P.scaled ? 'scaled ' : ''}from your data` : `${whole(P.m)} per area`, P.v && !P.from && P.kind !== 'dep' && `uneven ${told(P.v, 2)}`, P.tau && P.kind === 'within' && `effect varies ${told(P.tau, 2)}${P.spread ? ', from your data' : ''}`, P.gap && P.kind === 'both' && `effect varies ${points(P.gap)}${P.spread ? ', from your data' : ''}`, tied() && 'ICC from your data', based() && `baseline explains ${part(P.r2)}`, P.gone && `${part(P.gone)} areas lost`, P.miss && `${part(P.miss)} records lost`, tested()].filter(Boolean).join(' · '), view: 'lab-plan', sim: Object.fromEntries(Object.entries(P).filter(([k, v]) => v !== undefined && (k !== 'r2' || v))) }),
    frame(dt) {
      goal.frame(); window.TraceGoal.past('plan', () => P, q => this.load(q)); const fresh = stale; if (stale && (cost < 25 || performance.now() - moved > 140)) redo(); const p = plot; if (stale && S === undefined) return; if (!S) { say(big, 'None'); say(sub, P.kind === 'dep' ? 'With ICC 0 there is nothing to find' : 'With equal rates there is nothing to find'); say(foot, ''); p.clear(); goal.seen(['']); return; } if (!goal.holding()) say(big, S.capped ? '200,000+' : whole(S.need)); goal.seen(model.answer());
      let ran = false; if (going && !stale) { const live = dots.filter(q => q.n < 4000); if (live.length) { ran = true; const end = performance.now() + 6; do { const q = live.reduce((a, b) => b.n * (b.k === S.need ? .5 : 1) < a.n * (a.k === S.need ? .5 : 1) ? b : a); if (Study.one(rng, P, S, q.k, q.crit)) q.hit++; q.n++; total++; } while (performance.now() < end); } }
      const goalX = Math.log(Math.max(60, S.need * 5)), k2 = [...Object.values(P), redraw].join(), pace = goal.rolls() ? 240 : 110; X = X == null || calm ? goalX : ease(X, goalX, dt, goal.rolls() ? 240 : 160); needX = needX == null ? Math.log(S.need) : ease(needX, Math.log(S.need), dt, pace); goalY = goalY == null ? P.goal : ease(goalY, P.goal, dt, pace); if (k2 === seen && !p.fresh && !ran && X === goalX && needX === Math.log(S.need) && goalY === P.goal && !fresh) return; seen = k2;
      say(unit, S.loss ? 'areas to recruit' : 'areas'); steady(sub, line(), [P.kind, sub.parentElement.clientWidth, !!P.tie, !!P.spread, S.loss].join(), ' · ' + tested()); const best = dots.find(q => q.k === S.need); say(foot, total ? `${whole(total)} studies simulated${best?.n > 200 ? ` · at ${whole(S.need)} areas ${pct(best.hit / best.n, 1)} found it` : ''}${S.loss ? ' · loss unrelated to the outcome' : ''}` : '');
      const x0 = Math.log(S.low), pts = []; for (let i = 0; i <= 60; i++) { const x = x0 + (X - x0) * i / 60; pts.push([x, S.curve(Math.max(S.low, Math.exp(x)))]); } curve = curve && !calm ? pts.map(([x, y], i) => [x, ease(curve[i][1], y, dt, pace)]) : pts;
      p.clear(); p.axes(x0, X, 0, 1.04, [12, 14, 44, 42]); powerAxes(p, S.loss ? 'areas recruited' : 'areas in the study');
      const q = curve.map(([x, y]) => [p.x(x), p.y(y)]), [L, , R, B] = p.box, y = p.y(goalY), x = p.x(needX); p.area([[L, B], ...q, [R, B]], fade(color.dep, .1)); p.line(q, color.dep, 3); p.line([[L, y], [R, y]], color.ink, 1.25, [5, 4]); const near = x < L + 78, far = near && R - x > 92; p.text(pct(P.goal) + (near && !far ? '' : ' goal'), far ? R - 4 : L + 6, far ? y + 17 : y - 11, { at: far ? 'right' : 'left', ink: color.ink, weight: 600, halo: true });
      p.clip(() => { for (const d of dots) if (d.n > 20) { const [a, b] = wilson(d.hit, d.n), u = p.x(Math.log(d.k)); p.line([[u, p.y(a)], [u, p.y(b)]], color.ink2, 1.5); p.dot(u, p.y(d.hit / d.n), 4.5, color.ink, 2); } }); p.line([[x, y], [x, B]], color.dep, 2); p.dot(x, y, 8, color.dep, 3); p.dot(R - 7, y, 7, color.surface, 0, color.ink);
    }
  };
}
const powerAxes = (p, name) => { p.yTicks([0, .25, .5, .75, 1].map(v => [v, pct(v)])); p.xTicks([4, 10, 30, 100, 300, 1000, 3000, 1e4, 3e4, 1e5, 3e5].filter(v => Math.log(v) <= p.x1 && Math.log(v) >= p.x0).map(v => [Math.log(v), whole(v)]), name); };

/* ---------- 2. sensitivity: what matters most? ---------- */
/* Gain CV of eight groups now and along the three curves, as scripts that print the numbers on the screen. */
const sensPy = o => `import numpy as np

counts, noise, dependence = np.log(${fix(Math.exp(o.counts))}), np.log(${fix(Math.exp(o.noise))}), ${fix(o.dep)}  # group 8 to group 1, and size
on = ${o.on.map(x => x ? 'True' : 'False').join(', ')}  # counts, noise, dependence

def gain_cv(counts, noise, dependence):
    line = np.arange(8) / 7; p = np.exp(counts * line); n = 40 * p / p.sum(); s2 = np.exp(2 * noise * line)
    tau = dependence * np.sqrt(s2).mean(); se = np.sqrt(s2 / n)
    M = np.eye(8) + 39 / 40 * tau ** 2 / np.outer(se, se)
    scale = np.sqrt((s2 if on[1] else np.ones(8)) / (n if on[0] else np.ones(8)))
    S = np.outer(scale, scale) * (M if on[2] else np.eye(8)); t = np.trace(S)
    return np.sqrt(max(0, 2 * ((S * S).sum() / t ** 2 - 1 / 8) / (1 + 2 / 8)))

print("gain CV", f"{gain_cv(counts, noise, dependence):.3f}")
print("source,value,gain_cv")
for x in np.linspace(-np.log(9), np.log(9), 33): print(f"Counts,{np.exp(x):.4g},{gain_cv(x, noise, dependence):.4f}")
for x in np.linspace(-np.log(3), np.log(3), 33): print(f"Noise,{np.exp(x):.4g},{gain_cv(counts, x, dependence):.4f}")
for x in np.linspace(0, .6, 33): print(f"Dependence,{x:.4g},{gain_cv(counts, noise, x):.4f}")
`, sensR = o => `counts <- log(${fix(Math.exp(o.counts))}); noise <- log(${fix(Math.exp(o.noise))}); dependence <- ${fix(o.dep)}  # group 8 to group 1, and size
on <- c(${o.on.map(x => x ? 'TRUE' : 'FALSE').join(', ')})  # counts, noise, dependence

gain_cv <- function(counts, noise, dependence) {
  line <- (0:7) / 7; p <- exp(counts * line); n <- 40 * p / sum(p); s2 <- exp(2 * noise * line)
  tau <- dependence * mean(sqrt(s2)); se <- sqrt(s2 / n)
  M <- diag(8) + 39 / 40 * tau^2 / outer(se, se)
  scale <- sqrt((if (on[2]) s2 else rep(1, 8)) / (if (on[1]) n else rep(1, 8)))
  S <- outer(scale, scale) * (if (on[3]) M else diag(8))
  sqrt(max(0, 2 * (sum(S * S) / sum(diag(S))^2 - 1 / 8) / (1 + 2 / 8)))
}

cat("gain CV", sprintf("%.3f", gain_cv(counts, noise, dependence)), "\\n")
cat("source,value,gain_cv\\n")
for (x in seq(-log(9), log(9), length.out = 33)) cat(sprintf("Counts,%.4g,%.4f\\n", exp(x), gain_cv(x, noise, dependence)))
for (x in seq(-log(3), log(3), length.out = 33)) cat(sprintf("Noise,%.4g,%.4f\\n", exp(x), gain_cv(counts, x, dependence)))
for (x in seq(0, .6, length.out = 33)) cat(sprintf("Dependence,%.4g,%.4f\\n", x, gain_cv(counts, noise, x)))
`;
const eightWorld = (o = W) => { const line = Array.from({ length: 8 }, (_, g) => g / 7), p = line.map(x => Math.exp(o.counts * x)), sum = p.reduce((a, b) => a + b), s2 = line.map(x => Math.exp(2 * o.noise * x)), tau = o.dep * s2.reduce((a, x) => a + Math.sqrt(x), 0) / 8; return E.truthFrom(p.map(x => 40 * x / sum), s2, tau); };
const eightCv = (o = W) => { const w = eightWorld(o); return E.gainCV(E.build(w.n, w.s2, w.M, ...W.on)); };
function sensTool(page, ctrl) {
  const panel = page.appendChild(el('div', 'panel labPanel')), top = panel.appendChild(el('div', 'labAnswer')), big = top.appendChild(el('span', 'labBig')); top.appendChild(el('span', 'labUnit', 'gain CV')); const sub = panel.appendChild(el('p', 'labSub')), three = panel.appendChild(el('div', 'labThree'));
  sources(ctrl, ['group 1', 'group 8']); const RANGE = [[-Math.log(9), Math.log(9)], [-Math.log(3), Math.log(3)], [0, .6]], plots = SRC.map((name, j) => { const h = three.appendChild(el('div', 'labMini ' + KEY[j])), cap = h.appendChild(el('p', 'labCap')); cap.append(el('b', '', name), el('span')); const pl = new Plot(h.appendChild(el('div')), { height: w => clamp(w * .8, 132, 230), label: `Gain CV as ${name.toLowerCase()} change`, grab: false }); dragOn(pl, x => { W[KEY[j]] = clamp(pl.ix(x), ...RANGE[j]); if (j < 2 && Math.abs(W[KEY[j]]) < .05) W[KEY[j]] = 0; W.on[j] = 1; W.last = j; W.turn++; sets.forEach(s => s.forEach(f => f())); }); sideways(pl); return { pl, note: cap.lastChild, name, h }; });
  let seen = '', data, cur = 0, hi = .5, seenAt, lines; window.TraceChoreo?.reel(big); const model = window.TraceGoal.world('sens', 'Gain CV', () => eightCv(), () => false, () => [big.textContent, 'gain CV']), goal = asked(page, ctrl, big, sub, model);
  return { goal,
    title: 'What matters most?', texts: () => { const o = { counts: W.counts, noise: W.noise, dep: W.dep, on: [...W.on] }; return { Python: sensPy(o), R: sensR(o) }; },
    csv: () => 'source,value,gain_cv\n' + SRC.flatMap((name, j) => data.curves[j].map(([x, y]) => [name, +(j < 2 ? Math.exp(x) : x).toPrecision(4), y.toFixed(4)].join())).join('\n'),
    // The three charts side by side, each under its own name.
    picture() { const k = plots[0].pl.c.width / plots[0].pl.c.clientWidth, gap = 20 * k, w = Math.max(...plots.map(p => p.pl.c.width)), h = Math.max(...plots.map(p => p.pl.c.height)), c = document.createElement('canvas'), g = c.getContext('2d'); c.width = 3 * w + 2 * gap; c.height = h + 78 * k; c.ratio = k; g.textBaseline = 'alphabetic'; const put = (t, x, y, font, ink) => { g.font = font; g.fillStyle = ink; g.fillText(t, x, y); }, face = '"Segoe UI", Inter, system-ui, sans-serif'; put(num(data.now, 3), 0, 24 * k, `600 ${26 * k}px ${face}`, color.ink); put('gain CV', 84 * k, 24 * k, `400 ${15 * k}px ${face}`, color.ink2); plots.forEach((p, j) => { const x = j * (w + gap); put(p.name, x, 54 * k, `600 ${15 * k}px ${face}`, color.ink); put(p.note.textContent, x, 72 * k, `400 ${13 * k}px ${face}`, color.ink2); g.drawImage(p.pl.c, x, 78 * k); }); return c; },
    readout: () => ({ name: 'gain CV', value: num(eightCv(), 3) }), run: () => ({ kind: 'Gain CV', title: 'Eight groups', value: num(eightCv(), 3), cv: eightCv(), view: 'eight', state: State.get() }),
    frame(dt) {
      goal.frame(); goal.seen(model.answer()); window.TraceGoal.past('world', () => State.get(), q => State.set(q)); const key = [W.counts, W.noise, W.dep, ...W.on].join(); if (key !== seen) { seen = key; const now = eightCv(); data = { now, curves: KEY.map((k, j) => Array.from({ length: 33 }, (_, i) => { const v = lerp(...RANGE[j], i / 32); return [v, eightCv({ ...W, [k]: v })]; })), push: KEY.map(k => eightCv({ ...W, [k]: k === 'dep' ? W[k] * 1.1 : W[k] + (W[k] < 0 ? -1 : 1) * Math.log(1.1) }) - now) }; const best = data.push.reduce((b, v, j) => Math.abs(v) > Math.abs(data.push[b]) ? j : b, 0); say(sub, Math.abs(data.push[best]) < 5e-4 ? 'Nothing moves it here' : `${SRC[best]} ${best === 2 ? 'moves' : best ? 'moves' : 'move'} it most from here`); plots.forEach((p, j) => { say(p.note, Math.abs(data.push[j]) < 5e-4 ? 'no change' : num(data.push[j], 3, true) + ' for 10% more'); p.h.classList.toggle('lead', j === best && Math.abs(data.push[best]) >= 5e-4); }); say(big, num(now, 3)); }
      const pace = goal.rolls() ? 240 : 0, near = (a, b) => pace && a != null ? ease(a, b, dt, pace) : b; seenAt = KEY.map((k, j) => near(seenAt?.[j], W.on[j] ? W[k] : 0)); lines = data.curves.map((c, j) => c.map(([x, y], i) => [x, near(lines?.[j][i][1], y)]));
      cur = ease(cur, data.now, dt, pace || 130); hi = ease(hi, Math.max(.3, 1.12 * Math.max(...data.curves.flat().map(q => q[1]))), dt, 220);
      plots.forEach(({ pl: p }, j) => { p.clear(); p.axes(...RANGE[j], 0, hi, [10, 8, 24, 30]); const st = hi > .9 ? .5 : hi > .45 ? .2 : .1; p.yTicks(Array.from({ length: Math.floor(hi / st) + 1 }, (_, i) => [i * st, num(i * st, 1)])); p.xTicks(j === 2 ? [[0, '0'], [.3, '0.3'], [.6, '0.6']] : j ? [[-Math.log(3), '3×'], [0, 'equal'], [Math.log(3), '3×']] : [[-Math.log(9), '9×'], [0, 'equal'], [Math.log(9), '9×']]); const pts = lines[j].map(([x, y]) => [p.x(x), p.y(y)]), hue = color[KEY[j]], [L, , R, B] = p.box; p.line([[L, p.y(cur)], [R, p.y(cur)]], color.ink3, 1.25, [5, 4]); p.area([[pts[0][0], B], ...pts, [pts.at(-1)[0], B]], fade(hue, .1)); p.line(pts, hue, 3); const x = p.x(seenAt[j]); p.line([[x, p.y(cur)], [x, B]], fade(hue, .6), 1.5); p.dot(x, p.y(cur), 8, hue, 3); });
    }
  };
}

/* ---------- 3. your data ---------- */
function dataTool(page, ctrl, go) {
  const panel = page.appendChild(el('div', 'panel labPanel')), top = panel.appendChild(el('div', 'labAnswer')), big = top.appendChild(el('span', 'labBig')), unit = top.appendChild(el('span', 'labUnit')), sub = panel.appendChild(el('p', 'labSub')), cols = panel.appendChild(el('div', 'labData')), left = cols.appendChild(el('div', 'labGrid')), right = cols.appendChild(el('div', 'labPlot')), plot = new Plot(right, { height: w => clamp(w * .55, 190, 280), label: 'Your study against blanks: the same records with no dependence' }), table = panel.appendChild(el('table', 'labTable')), more = panel.appendChild(btn('Gain CV', () => { store.set('gain', table2.hidden); shut(!table2.hidden); }, 'labMore')), table2 = panel.appendChild(el('table', 'labTable')), foot = panel.appendChild(el('p', 'labFoot'));
  let d, e, c, ct, cb, nulls, hand, touch, res, text = '', label = ''; let blanks = 999; const seed = 1007, shut = v => { table2.hidden = v; more.setAttribute('aria-expanded', String(!v)); }; table2.id = 'lab-gain'; more.setAttribute('aria-controls', table2.id); shut(!store.get('gain', false));
  button(ctrl, 'Open data', () => open()); button(ctrl, 'Plan from this', () => d.G > 2 ? pair() : go('lab-plan', result.plan())); button(ctrl, 'Use the example', () => { load(example(), 'Made-up example'); toast('Example loaded'); });
  const P = (i, j) => i * d.G + j - 0, sym = (i, j) => Math.min(i, j) * d.G + Math.max(i, j), square = C => C[1] ** 2 - C[0] ** 2;
  function load(t, name, map) { const next = parse(t, map); text = t; label = name; d = next; blanks = d.records > 2e4 ? 199 : 999; e = Any.estimate(d); left.replaceChildren(); if (touch) TOUCH.list.splice(TOUCH.list.indexOf(touch), 1); const g = new Grid(left, d.G, { size: d.G > 6 ? 34 : 44, font: d.G > 6 ? 11.5 : 14, bare: d.G > 5 }); g.cells[0].parentElement.style.gridTemplateColumns = `repeat(${d.G}, minmax(0, ${d.G > 6 ? 38 : 52}px))`; g.cells[0].parentElement.style.setProperty('--n', d.G); hand = new Hand(d.G, sym); hand.base = hand.live = flat(e.M);
    touch = touchable(g.cells[0].parentElement, g.cells, d.G, { label: 'M from your data', name: (i, j) => i === j ? d.groups[i] : `${d.groups[i]} with ${d.groups[j]}`, get: (i, j) => hand.live[sym(i, j)], limits: (i, j) => hand.limits(i, j), set: (i, j, v) => { hand.set(i, j, v); judge(); }, has: (i, j) => hand.has(i, j), drop: (i, j) => { hand.drop(i, j); judge(); }, clear: () => { hand.clear(true); judge(); }, answer: () => { judge(); return num(res.full, 3); }, reset: left }); dataTool.grid = g; left.append(el('small', 'labNames', d.groups.join(' · '))); again(); }
  const flat = M => { const S = new Float64Array(d.G * d.G); M.forEach((r, i) => r.forEach((v, j) => { S[i * d.G + j] = v; })); return S; };
  function again() { const rng = E.makeRng(seed), deck = Any.deck(d, e), own = Any.deck(d, e), coin = E.makeRng(seed + 1); d.wild = Any.uneven(d, e); d.ratio = Any.ratio(d, e); nulls = Array.from({ length: blanks }, () => { const b = Any.flip(coin, d, own); return Any.ratio(b, Any.estimate(b)); }); ct = Array.from({ length: blanks }, () => { return Any.versions(Any.estimate(Any.deal(rng, d, deck))); }); cb = []; let guard = 0; while (cb.length < 200 && guard++ < 1200) { const w = new Float64Array(d.K); for (let i = 0; i < d.K; i++) w[rng.below(d.K)]++; const b = Any.estimate(d, w); if (b.s2.every((x, i) => x > 1e-9 * e.s2[i]) && Number.isFinite(b.M[0][0])) cb.push(Any.versions(b)); } judge(); }
  function judge() {
    const S = hand.apply(flat(e.M)), M = Array.from({ length: d.G }, (_, i) => Array.from({ length: d.G }, (_, j) => S[sym(i, j)])); c = Any.versions({ ...e, M }); const u = Any.icc(d, e, true), raw = d.ratio, null0 = nulls, above = null0.filter(x => x >= raw * (1 - 1e-9)).length, p = (1 + above) / (null0.length + 1), wild = d.wild <= .01, extra = c.map((_, q) => ct.reduce((s, t) => s + t[q] ** 2, 0) / ct.length - c[q & 6] ** 2), fixed = c.map((x, q) => Math.sqrt(Math.max(0, x * x - extra[q]))), se = Math.max(E.spread(cb.map(t => t[7] ** 2)), E.spread(ct.map(t => t[7] ** 2))), mid = c[7] ** 2 - extra[7], root = x => Math.sqrt(Math.max(0, x));
    const gaps = d.G > 4 ? [{ name: 'Differences', why: 'shown for up to 4 groups' }] : d.groups.slice(1).map((g, j) => ({ name: `${g} − ${d.groups[0]}`, ...Any.effect(d, 0, j + 1) })), effects = gaps.filter(x => !x.why); res = { u, wild, effects, edited: hand.on, M, raw, null0, above, p, fixed, c, full: fixed[7], extra: extra[7], lo: root(mid - 1.96 * se), hi: root(mid + 1.96 * se) }; dirty = true;
    const hit = p <= .05; say(big, res.edited ? 'Edited' : hit ? 'Dependent' : 'Not detected'); big.classList.toggle('found', hit && !res.edited); say(unit, res.edited ? `gain CV ${num(res.full, 3)}` : `p ${p < .001 ? '< 0.001' : '= ' + num(p, 3)}`); say(sub, res.edited ? 'You changed M by hand, so there is no p value' : `ICC ${num(u.icc, 3)}, 95% interval ${num(u.lo, 2)} to ${num(u.hi, 2)} if noise is normal${wild ? ' · noise differs between areas, which is allowed for' : ''}${hit ? '' : ' · that is not proof of independence'}`);
    const rows = [['Counts', 4], ['Noise', 2], ['Dependence', 1]].map(([n, b]) => [n, res.fixed[b] - res.fixed[0], res.fixed[7] - res.fixed[7 - b]]); table2.innerHTML = '<thead><tr><th scope="col">Source</th><th scope="col">alone</th><th scope="col">on top of the others</th></tr></thead>'; const tb = table2.appendChild(el('tbody')); rows.forEach(([n, a, b], j) => { const r = tb.appendChild(el('tr')), h = r.appendChild(el('th')); h.scope = 'row'; h.append(el('span', 'key ' + KEY[j]), n); r.append(el('td', '', num(a, 3, true)), el('td', '', num(b, 3, true))); }); const r = tb.appendChild(el('tr', 'sum')), h = r.appendChild(el('th', '', 'Gain CV, blanks removed')); h.scope = 'row'; const td = r.appendChild(el('td', '', `${num(res.fixed[7], 3)}  (${num(res.lo, 2)} to ${num(res.hi, 2)})`)); td.colSpan = 2; const lead = el('tbody'); table.replaceChildren(lead); say(more, 'Gain CV ' + num(res.fixed[7], 3)); [...gaps.map(x => { if (x.why) return [x.name, x.why]; const f = byError(x.se); return [`${x.name} (${x.areas === d.K ? '' : `${x.areas} of `}${d.K} areas)`, `${f(x.diff)}  (${f(x.lo)} to ${f(x.hi)}), p\u00a0${x.p < .001 ? '<\u00a00.001' : '=\u00a0' + num(x.p, 3)}`]; }), ['ICC', `${num(u.icc, 3)}  (${num(u.lo, 2)} to ${num(u.hi, 2)})`], ['Design effect', num(u.deff, 2)], [u.nested ? 'Records it is worth' : 'Worth, for one overall average', `${whole(u.N / u.deff)} of ${whole(u.N)}`]].forEach(([a, b]) => { const q = lead.appendChild(el('tr')), t = q.appendChild(el('th', '', a)); t.scope = 'row'; q.append(el('td', '', b)); });
    say(foot, `${label} · ${blanks} blanks, each record on a random side of its group average · one-sided test at 5%, areas may differ in noise${effects.length ? ` · difference${effects.length > 1 ? 's' : ''}: ${[...new Set(effects.map(x => x.paired ? 'paired t test within areas' : 'Welch t test on area averages'))].join(' or ')}, each area counts once, 95% interval${effects.length > 1 ? `, not adjusted for ${effects.length} comparisons` : ''}` : ''} · ${whole(d.records)} records · ${d.K} areas · ${d.G} groups${d.skipped ? ` · ${d.skipped} rows skipped` : ''}`);
  }
  let dirty = true, last = '';
  function open(given) { given = typeof given === 'string' ? given : ''; const s = sheet('Your data'), t = el('textarea'), err = el('p', 'labErr'), file = el('input'); s.append(el('p', 'quiet', 'One row per record: area, group, value. Or one row per area with a column for each group. It stays on this device.')); t.placeholder = 'area,group,value\n1,A,10.2\n1,B,9.7\n2,A,11.0'; t.spellcheck = false; t.setAttribute('aria-label', 'Your data'); if (given) t.value = given; else if (label === 'Your data') t.value = text; err.setAttribute('role', 'alert'); file.type = 'file'; file.accept = '.csv,.tsv,.txt,text/csv,text/plain'; file.setAttribute('aria-label', 'Choose a file'); file.addEventListener('change', async () => { if (file.files[0]) t.value = await file.files[0].text(); }); let map = null; const cols = el('div', 'labCols'), sel = ['Area', 'Group', 'Value'].map((n, i) => { const w = el('label', '', n), q = el('select'); w.append(q); cols.append(w); q.addEventListener('change', () => { map = { ...map, ['agv'[i]]: +q.value }; if (i === 1 && map.g >= 0 && map.v < 0) map.v = [...Array(9).keys()].find(c => c !== map.a && c !== map.g); if (i === 1 && map.g < 0) map.v = -1; look(); }); return q; }), found = el('p', 'labFound');
    const look = () => { let o; try { o = parse(t.value, map); err.textContent = ''; t.removeAttribute('aria-invalid'); say(found, `${o.K} areas · ${o.G} groups (${o.groups.slice(0, 4).join(', ')}${o.G > 4 ? '…' : ''}) · ${whole(o.records)} records${o.skipped ? ` · ${o.skipped} skipped` : ''}`); } catch (x) { o = x; say(found, ''); if (t.value.trim()) { err.textContent = x.message; } } cols.hidden = !o.head; if (!o.head) return; map = o.map; sel.forEach((q, i) => { q.replaceChildren(...(i === 1 ? [[-1, 'each column']] : i === 2 && map.g < 0 ? [[-1, 'every number']] : []).concat(o.head.map((h, c) => [c, h])).map(([v, n]) => { const p = el('option', '', n); p.value = v; return p; })); q.value = map['agv'[i]]; q.disabled = i === 2 && map.g < 0; }); };
    t.addEventListener('input', () => { map = null; look(); }); file.addEventListener('change', () => setTimeout(() => { map = null; look(); }, 60)); const row = el('div', 'labRow'); row.append(file, btn('Analyse', () => { try { load(t.value, 'Your data', map); s.close(); toast('Analysed on this device'); } catch (x) { err.textContent = x.message; t.setAttribute('aria-invalid', 'true'); } }, 'primary')); s.append(t, cols, found, err, row); if (t.value) { map = given ? null : d.map; look(); } else cols.hidden = true; s.showModal(); t.focus(); }
  /* A plan compares two groups, so it takes the records of those two, not of all of them. */
  function pair() { const s = sheet('Plan for which two groups?'), cols = el('div', 'labCols labTwo'), sel = [0, 1].map(k => { const w = el('label', '', k ? 'With' : 'Compare'), q = el('select'); d.groups.forEach((g, i) => { const o = el('option', '', g); o.value = i; q.append(o); }); q.value = k; q.addEventListener('change', () => { if (sel[0].value === sel[1].value) sel[1 - k].value = d.groups.findIndex((_, i) => i !== +q.value); }); w.append(q); cols.append(w); return q; }), row = el('div', 'labRow'); row.append(btn('Plan', () => { const p = result.plan(+sel[0].value, +sel[1].value); s.close(); go('lab-plan', p); }, 'primary')); s.append(cols, row); s.showModal(); sel[0].focus(); }
  load(example(), 'Made-up example');
  const result = {
    title: 'Is my data dependent?', load, ask: open, state: () => ({ text: text.length < 3e5 ? text : null, label, map: d.map }), open: q => { if (!q.text) return; load(q.text, q.label, q.map); }, edited: () => res.edited, texts: () => res.edited ? editedCode(d, e, res) : { Python: recordsCode(d, blanks, seed), R: recordsR(d, blanks) }, plan(i = 0, j = 1) { const yes = d.raw.every(r => r[2] === 0 || r[2] === 1); const at = c => [d.n[c * d.G + i], d.n[c * d.G + j]], all = Array.from({ length: d.K }, (_, c) => at(c)), both = all.filter(q => q[0] && q[1]), split = res.u.nested || both.length < 2, from = (split ? all.map(q => q[0] + q[1]).filter(Boolean) : both).sort((x, y) => y[0] + y[1] - x[0] - x[1] || y - x || y[0] - x[0]), sizes = from.map(q => q.length ? q[0] + q[1] : q), m = sizes.reduce((a, b) => a + b, 0) / sizes.length, gap = !split && Any.spread(d, i, j, res.u.noise), sd = Math.sqrt(res.u.noise / (1 - Math.max(0, res.u.icc))); return { from, guess: true, ...(gap ? yes ? { gap: Math.ceil(gap.top * 200 - 1e-6) / 200, spread: { gap: true, k: gap.k, est: Math.round(gap.est * 1000) / 1000 } } : { tau: Math.ceil(gap.top / sd * 100 - 1e-6) / 100, spread: { k: gap.k, est: Math.round(gap.est / sd * 1000) / 1000 } } : {}), kind: split ? yes ? 'rate' : 'between' : yes ? 'both' : 'within', ...(yes ? { ...(m => ({ p1: Math.round(m * 1000) / 1000, p2: Math.round((m + (m < .15 ? .1 : -.1)) * 1000) / 1000 }))(d.mid[i] + e.m[i]) } : {}), ...(tie => ({ tie, icc: split ? tie.top : tie.est }))({ k: d.K, est: Math.round(res.u.icc * 1000) / 1000, top: Math.min(.99, Math.ceil(res.u.top * 1000 - 1e-6) / 1000) }), m: Math.round(m), v: Math.round(Math.sqrt(sizes.reduce((a, b) => a + (b - m) ** 2, 0) / sizes.length) / m * 100) / 100 }; }, result: () => ({ ...res, e, d }), readout: () => ({ name: 'gain CV', value: num(res.full, 3) }), matrix: () => ({ name: 'M from ' + label.toLowerCase() + (res.edited ? ', edited by hand' : ''), rows: res.M, cv: res.edited ? res.full : Any.cv(res.M) }), plot, run: () => ({ kind: 'Data', title: label, value: res.edited ? 'edited' : `p ${res.p < .001 ? '< 0.001' : '= ' + num(res.p, 3)}`, detail: `${res.edited ? 'M changed by hand' : `ICC ${num(res.u.icc, 3)}`} · gain CV ${num(res.fixed[7], 3)} · ${d.K} areas · ${d.G} groups`, ...(text.length < 3e5 && !res.edited ? { view: 'lab-data', sim: { text, label, map: d.map } } : {}) }),
    frame() {
      const key = [plot.fresh, redraw, dirty, hand.key].join(); if (key === last && !dirty) return; last = key; dirty = false; dataTool.grid.set((i, j) => res.M[i][j], (x, i, j) => toneError(x - (i === j ? 1 : 0), .8));
      const p = plot, all0 = res.null0, max = Math.max(res.raw, ...all0) * 1.12, min = Math.min(0, ...all0), bins = 28, count = new Array(bins).fill(0); for (const v of all0) count[clamp(Math.floor((v - min) / (max - min) * bins), 0, bins - 1)]++; p.clear(); p.axes(min, max, 0, Math.max(...count) * 1.3, [18, 10, 40, 10]); const [L, , R, B] = p.box, w = (R - L) / bins; count.forEach((n, i) => { if (!n) return; const past = min + (i + .5) / bins * (max - min) >= res.raw; p.g.fillStyle = past ? color.ink : fade(color.ink, .28); p.g.fillRect(L + i * w + 1, p.y(n), w - 2, B - p.y(n)); }); p.line([[L, B], [R, B]], color.line2, 1); const x = p.x(res.raw); p.line([[x, 24], [x, B]], color.dep, 3); p.text('your data', clamp(x, L + 34, R - 34), 12, { at: 'center', ink: color.ink, weight: 600, halo: true }); p.text(`${res.above} of ${all0.length} blanks reach it`, (L + R) / 2, B + 22, { at: 'center' });
    }
  }; return result;
}

/* ---------- 4. runs: keep and compare ---------- */
const State = {
  get() { return { W: { counts: W.counts, noise: W.noise, dep: W.dep, on: [...W.on] }, pins: Object.fromEntries(Object.entries(HANDS).map(([k, h]) => [k, h.on ? [...h.pins] : []])) }; },
  set(s) { setWorld({ ...s.W, on: [...s.W.on] }); for (const [k, h] of Object.entries(HANDS)) { h.clear(true); for (const [p, v] of s.pins?.[k] || []) h.pins.set(p, v); h.turn++; } TOUCH.list.forEach(t => t.mark()); }
};
let runs = store.get('runs', []);
/* What a run says about itself, piece by piece, so that names can be made of the pieces that differ. */
const facts = r => { const w = r.state?.W; return r.detail || (w ? [['Counts', precise(Math.exp(Math.abs(w.counts)).toFixed(1) + '×', w.counts) + (w.counts < 0 ? ' in group 1' : ''), 0], ['Noise', precise(Math.exp(Math.abs(w.noise)).toFixed(1) + '×', w.noise) + (w.noise < 0 ? ' in group 1' : ''), 1], ['Dependence', precise(w.dep.toFixed(2), w.dep), 2]].map(([n, v, j]) => n + ' ' + (w.on[j] ? v : 'off')).join(' · ') + (Object.values(r.state.pins || {}).some(p => p.length) ? ' · hand-edited' : '') : ''); };
const short = Object.fromEntries(Object.entries(TESTS).map(([k, t]) => [t, KINDS[k]])), pieces = r => facts(r).split(' · ').filter(Boolean).map(t => short[t] || t), first = t => t.charAt(0).toUpperCase() + t.slice(1), small = t => /^[A-Z]{2}/.test(t) ? t : t.charAt(0).toLowerCase() + t.slice(1);
const apart = lists => { const held = t => lists.filter(m => m.includes(t)).length; return lists.map(l => l.filter(t => held(t) < lists.length).sort((a, b) => held(a) - held(b)).slice(0, 3)); }, named = r => (r.base ??= r.title.replace(/ \(\d+\)$/, ''));
/* Runs that would share a name lead with what sets them apart: "50 per area, effect 0.40, ICC 0.050". A name you typed is left alone. */
function rename() { const sets = new Map(), used = new Map(); for (const r of runs) if (!r.own) { const k = r.kind + '|' + named(r); sets.set(k, [...sets.get(k) || [], r]); } for (const set of sets.values()) { const d = apart(set.map(pieces)); set.forEach((r, i) => { const w = named(r); r.title = d[i].length ? first([...d[i], small(w)].join(', ')) : w; }); } for (const r of [...runs].reverse()) if (!r.own) { const n = (used.get(r.title) || 0) + 1; used.set(r.title, n); if (n > 1) r.title += ` (${n})`; } store.set('runs', runs); }
const keep = r => { runs.unshift({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 5), at: Date.now(), ...r }); runs = runs.slice(0, 40); rename(); toast('Saved to Runs'); };
const HUES = ['dep', 'counts', 'noise'], alike = r => r.kind === 'Plan' && r.sim && r.value !== 'none' ? 'plan' : r.cv != null ? 'cv' : null;
function runsTool(page, ctrl, go) {
  const panel = page.appendChild(el('div', 'panel labPanel labRuns')), note = panel.appendChild(el('p', 'labSub labNote')), plans = panel.appendChild(el('section', 'labCompare')), box = plans.appendChild(el('div', 'labPlot')), plot = new Plot(box, { height: w => clamp(w * .6, 270, clamp(innerHeight - 480, 270, 380)), label: 'Power curves of the plans you ticked' }), key = plans.appendChild(el('ol', 'labKey')), sums = panel.appendChild(el('section', 'labCompare')), side = sums.appendChild(el('div', 'labSide')), list = panel.appendChild(el('div', 'labList')), ticks = new Set(); let was = null, lines = [], X = null, low = null, seen = '';
  note.setAttribute('role', 'status'); plans.setAttribute('aria-label', 'Plans compared'); sums.setAttribute('aria-label', 'Gain CV compared'); plans.hidden = sums.hidden = true;
  const tools = [button(ctrl, 'Copy as CSV', () => { const s = sheet('Runs as CSV'), t = el('textarea'), q = x => '"' + String(x ?? '').replace(/"/g, '""') + '"'; t.readOnly = true; t.value = 'saved,kind,name,result,detail,counts,noise,dependence,settings\n' + runs.map(r => [new Date(r.at).toISOString(), r.kind, r.title, r.value, r.detail, ...(r.state?.W ? [Math.exp(r.state.W.counts).toFixed(3), Math.exp(r.state.W.noise).toFixed(3), r.state.W.dep.toFixed(3)] : ['', '', '']), r.sim ? JSON.stringify({ ...r.sim, text: undefined }) : ''].map(q).join()).join('\n'); const b = btn('Copy CSV', () => copy(t, b), 'primary'), row = el('div', 'labPair'); row.append(b, saveButton('Save file', () => textFile('traceboard runs', 'CSV', t.value))); s.append(t, row); s.showModal(); }), button(ctrl, 'Clear all runs', () => { was = runs; runs = []; store.set('runs', runs); draw(); })];
  const ticked = k => runs.filter(r => ticks.has(r.id) && alike(r) === k).reverse();
  /* Plans share a chart and gain CVs a row. The two have no common scale, so each kind is compared with its own; three of a kind at most. */
  function compare(show = false) {
    const p = ticked('plan'), c = ticked('cv'), can = k => runs.filter(r => alike(r) === k).length > 1; plans.hidden = p.length < 2; sums.hidden = c.length < 2;
    note.hidden = !can('plan') && !can('cv'); say(note, p.length === 3 || c.length === 3 ? 'Three at a time is the most' : p.length > 1 || c.length > 1 ? 'Tick up to three' : p.length && c.length ? 'A plan and a gain CV have no shared scale. Tick two of one kind' : p.length || c.length ? 'Tick one more of the same kind' : 'Tick two or three to compare');
    list.querySelectorAll('.labTick input').forEach(b => { const k = b.dataset.kind; b.disabled = !b.checked && (k === 'plan' ? p : c).length >= 3; });
    const names = rs => { const d = apart(rs.map(r => [...named(r).split(', '), ...pieces(r)])); return rs.map((r, i) => r.own || !d[i].length ? r.title : first(d[i].map(small).join(', '))); };
    if (!plans.hidden) { const n = names(p); lines = p.map((r, i) => { const old = lines.find(q => q.id === r.id), P = { ...r.sim }; return { id: r.id, P, S: old?.S || Study.make(P), y: old?.y, name: n[i], hue: HUES[i] }; }); key.replaceChildren(...lines.map((l, i) => { const li = el('li'), dot = el('span', 'labDot ' + l.hue, i + 1); dot.setAttribute('aria-hidden', 'true'); li.append(dot, el('span', '', l.name), el('b', '', `${l.S.capped ? '200,000+' : whole(l.S.need)} areas`), el('small', '', `${pct(l.S.power(l.S.need), 1)} power, goal ${pct(l.P.goal)}`)); return li; })); plot.c.setAttribute('aria-label', 'Power curves. ' + lines.map(l => `${l.name}: ${whole(l.S.need)} areas for ${pct(l.P.goal)}`).join('. ')); seen = ''; } else lines = [];
    if (!sums.hidden) { const n = names(c), top = Math.max(...c.map(r => r.cv), .01); side.style.setProperty('--n', c.length); side.replaceChildren(...c.map((r, i) => { const d = el('div'), bar = el('div', 'labBar'), f = el('i'); f.style.width = 100 * r.cv / top + '%'; bar.append(f); d.append(el('b', '', num(r.cv, 3)), bar, el('span', '', n[i]), el('small', '', i ? num(r.cv - c[0].cv, 3, true) + ' against the first' : 'gain CV')); return d; })); }
    const opened = { plan: plans, cv: sums }[show]; if (opened && !opened.hidden) requestAnimationFrame(() => { const r = opened.getBoundingClientRect(); if (r.top < 70 || r.bottom > innerHeight - 70) window.scrollTo({ top: scrollY + r.top - 130, behavior: calm ? 'instant' : 'smooth' }); });
  }
  function draw() {
    for (const id of ticks) if (!runs.some(r => r.id === id)) ticks.delete(id); list.replaceChildren(); compare(); for (const b of tools) b.hidden = !runs.length; if (!runs.length) { const box = el('div', 'labEmpty'); box.append(el('p', '', was?.length ? 'All runs cleared.' : 'No runs saved yet.'), was?.length ? btn('Bring them back', () => { runs = was; was = null; store.set('runs', runs); draw(); }, 'primary') : btn('Save the current model', () => { keep({ kind: 'Gain CV', title: 'Eight groups', value: num(eightCv(), 3), cv: eightCv(), view: 'eight', state: State.get() }); draw(); }, 'primary')); list.append(box); return; }
    const cvs = runs.filter(r => r.cv != null), top = Math.max(...cvs.map(r => r.cv), .01), base = cvs.at(-1);
    runs.forEach(r => { const row = el('article', 'labRun'), head = el('div', 'labRunHead'), name = el('textarea', 'labName'), k = alike(r); name.rows = 1; name.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); name.blur(); } }); name.value = r.title; name.setAttribute('aria-label', 'Name of this run'); name.addEventListener('change', () => { const t = name.value.replace(/\s+/g, ' ').trim(); r.own = !!t && (t !== r.title || !!r.own); if (t) r.title = t; rename(); draw(); }); if (k) { const w = el('label', 'labTick'), t = el('input'); t.type = 'checkbox'; t.checked = ticks.has(r.id); t.dataset.kind = k; t.setAttribute('aria-label', 'Compare ' + r.title); t.addEventListener('change', () => { t.checked ? ticks.add(r.id) : ticks.delete(r.id); compare(t.checked && k); }); w.append(t); head.append(w); } head.append(name, el('b', '', r.value)); row.append(head); if (r.cv != null) { const bar = el('div', 'labBar'), f = el('i'); f.style.width = 100 * r.cv / top + '%'; bar.append(f); row.append(bar); }
      const low = el('div', 'labRunFoot'); low.append(el('small', '', facts(r) + (r.cv != null && base && base !== r ? ` · ${num(r.cv - base.cv, 3, true)} against ${base.title}` : ''))); if (r.view && (r.state || r.sim)) low.append(btn('Open', () => { if (r.state) State.set(r.state); go(r.view, r.sim); })); const x = btn('', () => { row.classList.add('gone'); setTimeout(() => { runs = runs.filter(k => k !== r); rename(); draw(); }, calm ? 0 : 260); }, 'labX'); x.setAttribute('aria-label', 'Delete ' + r.title); x.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>'; low.append(x); row.append(low); list.append(row); if (!CSS.supports('field-sizing', 'content')) name.style.height = name.scrollHeight + 'px'; }); compare();
  }
  /* One dashed line for each goal, one curve for each plan, and a numbered mark where the curve reaches its goal. */
  function chart(dt) {
    const p = plot, far = Math.log(Math.max(60, ...lines.map(l => l.S.need * 4))), near = Math.log(Math.min(...lines.map(l => l.S.low))); X = X == null || calm ? far : ease(X, far, dt, 260); low = low == null || calm ? near : ease(low, near, dt, 260); let moving = X !== far || low !== near;
    lines.forEach(l => { l.y = Array.from({ length: 81 }, (_, i) => { const K = Math.exp(low + (X - low) * i / 80), goal = K < l.S.low * (1 - 1e-9) ? 0 : l.S.curve(K), y = calm ? goal : ease(l.y?.[i] ?? 0, goal, dt, 260); if (y !== goal) moving = true; return y; }); }); const now = [lines.map(l => l.id), redraw].join(); if (now === seen && !moving && !p.fresh) return; seen = now;
    p.clear(); p.axes(low, X, 0, 1.04, [12, 14, 44, 42]); powerAxes(p, lines.some(l => l.S.loss) ? 'areas recruited' : 'areas in the study'); const [L, , R, B] = p.box, at = [];
    for (const g of [...new Set(lines.map(l => l.P.goal))]) { p.line([[L, p.y(g)], [R, p.y(g)]], color.ink, 1.25, [5, 4]); p.text(pct(g) + ' goal', L + 6, p.y(g) - 11, { ink: color.ink, weight: 600, halo: true }); }
    lines.forEach((l, i) => p.line(l.y.map((y, j) => [L + (R - L) * j / 80, p.y(y)]).filter((_, j) => low + (X - low) * j / 80 >= Math.log(l.S.low) - 1e-9), color[l.hue], 3, [[], [9, 5], [3, 4]][i]));
    lines.forEach((l, i) => { const x = p.x(Math.log(l.S.need)), y0 = p.y(l.P.goal); let y = y0; while (at.some(([a, b]) => Math.abs(a - x) < 24 && Math.abs(b - y) < 24)) y += 25; at.push([x, y]); p.line([[x, y0], [x, B]], fade(color[l.hue], .7), 1.5); p.dot(x, y, 11, color[l.hue], 2); p.text(i + 1, x, y + .5, { at: 'center', ink: over(rgb(color[l.hue])), weight: 700 }); });
  }
  return { title: 'Saved runs', enter() { rename(); draw(); }, frame(dt) { if (!plans.hidden) chart(dt); }, rows: () => list.querySelectorAll('.labRun') };
}

/* ---------- the screen ---------- */
const TABS = [['plan', 'Plan', planTool], ['sensitivity', 'Sensitivity', sensTool], ['data', 'Your data', dataTool], ['runs', 'Runs', runsTool]];
function mount(host, { choreo, open }) {
  host.classList.add('deskScreen', 'labScreen'); const grid = host.appendChild(el('div', 'workgrid')), fig = grid.appendChild(el('article', 'sheet figure')), head = fig.appendChild(el('div', 'figurehead')), h = head.appendChild(el('h1')), acts = head.appendChild(el('div', 'figActions')), tabs = fig.appendChild(el('div', 'shorts labTabs')), native = fig.appendChild(el('div', 'labNative scene')), ctrl = grid.appendChild(el('div', 'labCtrl')); h.tabIndex = -1; tabs.setAttribute('role', 'group'); tabs.setAttribute('aria-label', 'Lab tools');
  const save = btn('Save run', () => { keep(tools[tab].run()); }), exp = btn('Export', () => { const t = tools[tab]; const hand = t.edited?.(), m = t.matrix?.(); exportSheet({ title: hand ? m.name : t.title, matrix: m, canvas: hand ? null : t.picture?.() || t.plot?.c, csv: t.csv?.(), texts: t.texts?.() }); }); acts.append(save, exp); for (const [b, path] of [[save, 'M6 4h12v16l-6-4-6 4z'], [exp, 'M12 15V4m-4 4 4-4 4 4M5 13v7h14v-7']]) { const t = b.textContent; b.classList.add('tc-icon'); b.title = t; b.setAttribute('aria-label', t); b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg><span>${t}</span>`; }
  const tools = {}, pages = {}, sides = {}; let tab = TABS.some(t => t[0] === store.get('lab')) ? store.get('lab') : 'plan', on = false, last = 0;
  for (const [k, name] of TABS) { const b = btn(name, () => show(k)); b.dataset.tab = k; tabs.append(b); pages[k] = native.appendChild(el('div', 'labPage')); sides[k] = ctrl.appendChild(el('div')); }
  const build = k => tools[k] ||= TABS.find(t => t[0] === k)[2](pages[k], sides[k], (v, sim) => open(v, sim));
  let rail = null; rail = window.TracePrecision.mount({ choreo, desk: host, figure: fig, controls: ctrl, native, readout: () => tools[tab]?.readout?.() || null, getSource: () => 'lab-' + tab, isActive: () => on });
  ctrl.addEventListener('tb-controls', () => rail?.refresh()); window.TraceGoal.host(host, () => tools[tab]?.goal);
  function show(k, first = false) {
    const names = TABS.map(t => t[0]), dir = names.indexOf(k) < names.indexOf(tab) ? -1 : 1; if (!first && k === tab) return; if (!first) choreo?.hold(host); rail.close(); choreo?.stop('lab'); tab = k; store.set('lab', k); for (const t of names) { pages[t].hidden = sides[t].hidden = t !== k; } build(k); [...tabs.children].forEach(b => b.setAttribute('aria-pressed', String(b.dataset.tab === k))); h.textContent = tools[k].title; save.hidden = !tools[k].run; exp.hidden = !tools[k].plot && !tools[k].matrix && !tools[k].picture; tools[k].enter?.(); rail.refresh(); choreo?.lab(host, dir, first); choreo?.inks?.();
  }
  function tick(now) { if (!on) return; requestAnimationFrame(tick); const dt = clamp(now - last, 0, 60); last = now; try { tools[tab].frame(dt); } catch (e) { console.error(e); } }
  return { enter() { if (on) return; on = true; show(tab, true); last = performance.now(); requestAnimationFrame(tick); }, leave() { on = false; rail.close(); }, show: k => show(k), load(k, q) { show(k); const t = tools[k]; k === 'data' ? t.open(q) : t.load(q); rail.refresh(); }, tools, get tab() { return tab; } };
}
/* A small still chart of each tool for its card, drawn from the tool's own sums. */
const CARDS = {
  plan(p) { const P = { kind: 'between', d: .4, tau: 0, icc: .05, m: 30, v: 0, goal: .8, gone: 0, miss: 0 }, S = Study.make(P), a = Math.log(4), b = Math.log(90); p.clear(); p.axes(a, b, 0, 1.04, [12, 12, 14, 12]); const q = Array.from({ length: 50 }, (_, i) => { const x = lerp(a, b, i / 49); return [p.x(x), p.y(S.curve(Math.exp(x)))]; }), [L, , R, B] = p.box, x = p.x(Math.log(S.need)), y = p.y(P.goal); p.line([[L, B], [R, B]], color.line2, 1); p.area([[L, B], ...q, [R, B]], fade(color.dep, .1)); p.line(q, color.dep, 3); p.line([[L, y], [R, y]], color.ink, 1.25, [5, 4]); p.line([[x, y], [x, B]], color.dep, 2); p.dot(x, y, 6, color.dep, 3); },
  sensitivity(p) { const w = { counts: Math.log(3), noise: Math.log(1.6), dep: .3, on: [1, 1, 1] }, ends = [Math.log(9), Math.log(3), .6], y = KEY.map((k, j) => Array.from({ length: 25 }, (_, i) => eightCv({ ...w, [k]: ends[j] * i / 24 }))); p.clear(); p.axes(0, 1, 0, Math.max(...y.flat()) * 1.1, [12, 12, 14, 12]); const [L, , R, B] = p.box; p.line([[L, B], [R, B]], color.line2, 1); y.forEach((r, j) => { p.line(r.map((v, i) => [p.x(i / 24), p.y(v)]), color[KEY[j]], 3); p.dot(p.x(w[KEY[j]] / ends[j]), p.y(eightCv(w)), 5, color[KEY[j]], 2); }); },
  data(p) { const { x, nulls } = CARDS.sample ||= (() => { const d = parse(example()), e = Any.estimate(d), k = Any.deck(d, e), rng = E.makeRng(1008); return { x: Any.ratio(d, e), nulls: Array.from({ length: 199 }, () => { const b = Any.flip(rng, d, k); return Any.ratio(b, Any.estimate(b)); }) }; })(), top = x * 1.12, n = new Array(26).fill(0); for (const v of nulls) n[clamp(Math.floor(v / top * 26), 0, 25)]++; p.clear(); p.axes(0, top, 0, Math.max(...n) * 1.15, [12, 12, 14, 12]); const [L, , R, B] = p.box, w = (R - L) / 26; n.forEach((c, i) => { if (c) { p.g.fillStyle = fade(color.ink, .28); p.g.fillRect(L + i * w + 1, p.y(c), w - 2, B - p.y(c)); } }); p.line([[L, B], [R, B]], color.line2, 1); p.line([[p.x(x), 16], [p.x(x), B]], color.dep, 3); }
};
function thumb(host, kind) { const p = new Plot(host, { height: () => Math.max(90, host.clientHeight || 130), label: '' }), sim = { dirty: true }; p.c.setAttribute('aria-hidden', 'true'); p.c.removeAttribute('role'); let skin = ''; const frame = () => { const now = color.ink + color.surface + color.dep; if (!p.fresh && now === skin) return; skin = now; sim.dirty = false; CARDS[kind](p); }; frame(); return { sim, frame }; }
window.TraceLab = Object.freeze({ byError, thumb, upload, saveFile, mount, Study, Rates, Any, parse, example, code, exportSheet, keep, State, eightCv, runs: () => runs });
})();
