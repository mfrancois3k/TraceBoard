/* The Lab: four tools a researcher reaches for. Plan a study, see what matters most, analyse your own data, keep and compare runs.
   Everything here runs on the same engine as the charts; nothing leaves the page. */
(() => {
'use strict';
const el = (tag, cls = '', text = '') => { const n = document.createElement(tag); if (cls) n.className = cls; if (text) n.textContent = text; return n; };
const btn = (text, act, cls = '') => { const b = el('button', cls, text); b.type = 'button'; b.addEventListener('click', act); return b; };
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('traceboard-v4:' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('traceboard-v4:' + k, JSON.stringify(v)); } catch {} } };
const whole = n => Math.round(n).toLocaleString('en-US'), logit = p => Math.log(p / (1 - p)), expit = x => 1 / (1 + Math.exp(-x));
const wilson = (hit, n, z = 1.96) => { const p = hit / n, d = 1 + z * z / n, c = (p + z * z / 2 / n) / d, h = z * Math.sqrt(p * (1 - p) / n + z * z / 4 / n / n) / d; return [c - h, c + h]; };

/* ---------- maths that works for any number of groups ---------- */
const Any = {
  // gain CV over every possible setting, not a sample of them: sd(w′Sw) / mean(w′Sw) for w uniform on the unit sphere.
  cv(S) { const n = S.length; let t = 0, q = 0; for (let i = 0; i < n; i++) { t += S[i][i]; for (let j = 0; j < n; j++) q += S[i][j] ** 2; } return Math.sqrt(Math.max(0, 2 * n / (n + 2) * (q - t * t / n))) / t; },
  // records → sums per area and group
  pack(rows) {
    const areas = [...new Set(rows.map(r => r[0]))], groups = [...new Set(rows.map(r => r[1]))], K = areas.length, G = groups.length, ai = new Map(areas.map((a, i) => [a, i])), gi = new Map(groups.map((g, i) => [g, i]));
    const n = new Float64Array(K * G), y = new Float64Array(K * G), yy = new Float64Array(K * G); for (const [a, g, v] of rows) { const q = ai.get(a) * G + gi.get(g); n[q]++; y[q] += v; yy[q] += v * v; } return { K, G, n, y, yy, areas, groups, records: rows.length };
  },
  estimate({ K, G, n, y, yy }, w) {
    const N = new Float64Array(G), m = new Float64Array(G), s2 = new Float64Array(G); for (let c = 0; c < K; c++) { const u = w ? w[c] : 1; if (u) for (let g = 0; g < G; g++) { const q = c * G + g; N[g] += u * n[q]; m[g] += u * y[q]; s2[g] += u * yy[q]; } }
    for (let g = 0; g < G; g++) { m[g] /= N[g]; s2[g] = s2[g] / N[g] - m[g] ** 2; } const M = Array.from({ length: G }, () => new Float64Array(G)), z = new Float64Array(G);
    for (let c = 0; c < K; c++) { const u = w ? w[c] : 1; if (!u) continue; for (let g = 0; g < G; g++) z[g] = (y[c * G + g] - m[g] * n[c * G + g]) / N[g]; for (let i = 0; i < G; i++) for (let j = 0; j < G; j++) M[i][j] += u * z[i] * z[j]; }
    for (let i = 0; i < G; i++) for (let j = 0; j < G; j++) M[i][j] *= K / (K - 1) / Math.sqrt(s2[i] / N[i] * s2[j] / N[j]); return { n: N, s2, M, m };
  },
  // Same records in the same places, same noise, but every record independent.
  blank(rng, d, s2) { const { K, G, n } = d, y = new Float64Array(K * G), yy = new Float64Array(K * G); for (let q = 0; q < K * G; q++) if (n[q]) { const v = s2[q % G]; y[q] = Math.sqrt(v * n[q]) * rng.normal(); yy[q] = y[q] ** 2 / n[q] + v * rng.chi2(n[q] - 1); } return { K, G, n, y, yy }; },
  // Intraclass correlation (group averages removed), its F interval and the design effect. Degrees of freedom follow the design: areas that hold every group, or one group each.
  parts({ K, G, n }) { const up = Array.from({ length: K + G }, (_, i) => i), root = i => { while (up[i] !== i) i = up[i]; return i; }; for (let c = 0; c < K; c++) for (let g = 0; g < G; g++) if (n[c * G + g]) up[root(c)] = root(K + g); const m = new Map(); for (let c = 0; c < K; c++) { let a = 0; for (let g = 0; g < G; g++) a += n[c * G + g]; const k = root(c), o = m.get(k) || [0, 0]; o[0] += a; o[1] += a * a; m.set(k, o); } return [...m.values()]; },
  icc(d, e, more = false) { const { K, G, n, y, yy } = d, P = d.parts ||= this.parts(d); let N = 0, sq = 0, between = 0, all = 0; for (let c = 0; c < K; c++) { let a = 0, s = 0; for (let g = 0; g < G; g++) { const q = c * G + g; a += n[q]; s += y[q] - e.m[g] * n[q]; all += yy[q] - 2 * e.m[g] * y[q] + e.m[g] ** 2 * n[q]; } N += a; sq += a * a; if (a) between += s * s / a; } const v1 = K - P.length, v2 = N - K - G + P.length, msb = between / v1, msw = (all - between) / v2, n0 = P.reduce((s, [a, b]) => s + a - b / a, 0) / v1, icc = (msb - msw) / (msb + (n0 - 1) * msw); if (!more) return { icc }; const F = msb / msw, q = window.TraceSims.fn, f = u => { const x = F / q.fq(u, v1, v2); return clamp((x - 1) / (x + n0 - 1), 0, 1); }; return { icc, lo: f(.975), hi: f(.025), F, v1, v2, nested: P.length === G && G > 1, size: N / K, uneven: Math.sqrt(Math.max(0, K * sq / N / N - 1)), deff: Math.max(1, 1 + (sq / N - 1) * Math.max(0, icc)), N }; },
  build({ n, s2, M }, c, h, d) { return M.map((r, i) => Array.from(r, (x, j) => (d ? x : i === j ? 1 : 0) * Math.sqrt((h ? s2[i] * s2[j] : 1) / (c ? n[i] * n[j] : 1)))); },
  versions(e) { return Array.from({ length: 8 }, (_, q) => this.cv(this.build(e, q >> 2 & 1, q >> 1 & 1, q & 1))); }
};

/* ---------- reading a table someone pasted ---------- */
const AREA = /site|clinic|school|hospital|cluster|area|cent(re|er)|block|batch|region|plot|\blab|ward|village|farm|field|litter|family|class|practice/, WEAK = /subject|participant|patient|person|animal|\bid\b|_id|record|^#|row/, GROUP = /group|\barm|treat|condition|dose|level|variety|random|alloc|intervention/, VALUE = /outcome|score|value|response|result|endpoint|yield|measure|final|post|follow/, EARLY = /baseline|\bpre|before|\bage\b|week|date|time|visit/;
function parse(text, map = null) {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/).filter(l => l.trim()); if (lines.length < 3) throw Error('Paste at least a few rows.');
  const cutBy = ch0 => l => { const out = []; let cell = '', q = false; for (const ch of l) { if (ch === '"') q = !q; else if (ch === ch0 && !q) { out.push(cell.trim()); cell = ''; } else cell += ch; } out.push(cell.trim()); return out; }, sep = ['\t', ';', ','].map(s => [s, cutBy(s)(lines[0]).length]).sort((a, b) => b[1] - a[1])[0];
  if (sep[1] < 3) throw Error('It needs three columns: area, group, value.'); const val = s => { s = String(s ?? '').replace(/−/g, '-'); if (sep[0] !== ',' && /^-?\d+,\d+$/.test(s)) s = s.replace(',', '.'); return s === '' ? NaN : +s; }, ok = x => Number.isFinite(val(x)), rows = lines.map(cutBy(sep[0])), first = rows[0], body = rows.slice(1), w = first.length, low = first.map(s => s.toLowerCase());
  const isHead = body.some(r => r.slice(1).some(ok)) && (first.slice(1).every(c => !ok(c)) || AREA.test(low[0]) || (!ok(first[0]) && body.every(r => ok(r[0])))), data = isHead ? body : rows, head = isHead ? first.map((h, i) => h || 'Column ' + (i + 1)) : first.map((_, i) => 'Column ' + (i + 1)), H = isHead ? low : first.map(() => '');
  const stat = head.map((_, c) => { const v = data.map(r => r[c] ?? '').filter(x => x !== '' && !/^(na|nan|null|n\/a|\.|-)$/i.test(x)); return { n: v.length, kinds: new Set(v).size, num: v.length ? v.filter(ok).length / v.length : 0 }; });
  const area = c => (AREA.test(H[c]) ? 10 : WEAK.test(H[c]) ? 2 : 0) + (stat[c].kinds >= 5 ? 2 : -6) + (stat[c].kinds < stat[c].n ? 3 : -7) - c * .2, group = c => (GROUP.test(H[c]) ? 10 : 0) + (stat[c].kinds >= 2 && stat[c].kinds <= 12 ? 4 : -8) - (WEAK.test(H[c]) ? 6 : 0) - Math.abs(c - 1) * .1, value = c => stat[c].num < .8 ? -99 : (VALUE.test(H[c]) || /^[xy]$/.test(H[c]) ? 10 : 0) - (EARLY.test(H[c]) ? 6 : 0) - (WEAK.test(H[c]) || AREA.test(H[c]) || GROUP.test(H[c]) ? 9 : 0) + Math.min(3, stat[c].kinds / 5) + c * .1;
  if (!map) { const named = H.some(h => GROUP.test(h)) && H.some(h => VALUE.test(h)), numbers = stat.slice(1).every(q => q.num >= .8); if (numbers && !named && (stat[0].kinds === stat[0].n || (w > 3 && !H.some(h => GROUP.test(h) || VALUE.test(h))))) map = { a: 0, g: -1, v: -1 }; else { let best = -1e9; for (let a = 0; a < w; a++) for (let g = 0; g < w; g++) if (g !== a) for (let v = 0; v < w; v++) if (v !== a && v !== g) { const q = area(a) + group(g) + value(v); if (q > best) { best = q; map = { a, g, v }; } } } }
  const out = []; let skipped = 0; if (map.g < 0) data.forEach(r => head.forEach((h, c) => { if (c === map.a) return; ok(r[c]) && r[map.a] ? out.push([r[map.a], h, val(r[c])]) : skipped++; })); else for (const r of data) ok(r[map.v]) && r[map.a] && r[map.g] ? out.push([r[map.a], r[map.g], val(r[map.v])]) : skipped++;
  const fail = m => { const x = Error(m); x.head = head; x.map = map; throw x; }; if (!out.length) fail(`“${head[map.v] ?? 'Value'}” holds no numbers.`); const d = Any.pack(out); Object.assign(d, { skipped, head, map, raw: out }); if (d.G < 2) fail('It needs at least two groups.'); if (d.G > 12) fail(`“${head[map.g] ?? 'Group'}” has ${d.G} different groups. It can take up to 12.`); if (d.K < 5) fail('It needs at least 5 areas. This has ' + d.K + '.');
  for (let i = 0; i < d.G; i++) { let n = 0; for (let c = 0; c < d.K; c++) n += d.n[c * d.G + i]; if (n < 3) fail('Group “' + d.groups[i] + '” has too few records.'); } if (Any.estimate(d).s2.some(x => !(x > 1e-12))) fail('One group has the same value every time, so its noise is zero.');
  let N = 0; for (const n of d.n) N += n; d.parts = Any.parts(d); if (N - d.K - d.G + d.parts.length < 2 || d.parts.length >= d.K) fail(`Nearly every “${head[map.a]}” has one record, so there is nothing to compare inside an area. Pick another column for Area.`); return d;
}
function example() { const rng = E.makeRng(2024), out = ['clinic,treatment,score'], names = ['Control', 'Low', 'Medium', 'High'], sd = [1, 1.1, 1.3, 1.5], size = [9, 7, 6, 4]; for (let c = 1; c <= 24; c++) { const shift = .42 * rng.normal(); names.forEach((g, i) => { for (let k = 0; k < size[i] + rng.below(3) - 1; k++) out.push(['C' + String(c).padStart(2, '0'), g, (10 + .3 * i + shift + sd[i] * rng.normal()).toFixed(2)].join()); }); } return out.join('\n'); }

/* ---------- a dialog, and copying that also works where the clipboard is locked ---------- */
function sheet(title) { const d = el('dialog', 'sheet modal labDialog'), h = el('h2', '', title), back = document.activeElement; h.id = 'lab-cap'; d.setAttribute('aria-labelledby', h.id); const top = el('div', 'labTop'); top.append(h, btn('Close', () => d.close(), 'minor')); d.append(top); d.addEventListener('close', () => { d.remove(); if (back?.isConnected) back.focus({ preventScroll: true }); }); d.addEventListener('click', e => { if (e.target === d) { const r = d.getBoundingClientRect(); if (e.clientY < r.top || e.clientY > r.bottom || e.clientX < r.left || e.clientX > r.right) d.close(); } }); document.body.append(d); return d; }
async function copy(area, b) { let ok = false; try { await navigator.clipboard.writeText(area.value); ok = true; } catch { area.focus(); area.select(); try { ok = document.execCommand('copy'); } catch {} } const was = b.dataset.was || (b.dataset.was = b.textContent); b.textContent = ok ? 'Copied' : 'Selected. Press copy.'; clearTimeout(b.t); b.t = setTimeout(() => { b.textContent = was; }, 1800); }
let toastTimer; function toast(text) { let t = document.querySelector('.labToast'); if (!t) { t = el('div', 'labToast'); t.setAttribute('role', 'status'); document.body.append(t); } t.textContent = text; void t.offsetWidth; t.classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('on'), 2200); }

/* ---------- exporting: the matrix as code that gives the same number ---------- */
const fix = x => +x.toPrecision(8), b64 = () => { const u = new Uint8Array(E.U.buffer, E.U.byteOffset, E.U.byteLength); let s = ''; for (const b of u) s += String.fromCharCode(b); return btoa(s); };
function code(kind, { name, rows, cv }) {
  const n = rows.length, sampled = n === 8, r = rows.map(q => Array.from(q, fix));
  if (kind === 'CSV') return r.map(q => q.join(',')).join('\n');
  if (kind === 'LaTeX') return `% ${name}. Gain CV = ${cv.toFixed(3)}\n${name.replace(/[^A-Za-z].*$/, '') || 'S'} = \\begin{bmatrix}\n${rows.map(q => '  ' + Array.from(q, x => x.toFixed(2)).join(' & ')).join(' \\\\\n')}\n\\end{bmatrix}`;
  if (kind === 'Python') return `import numpy as np${sampled ? ', base64' : ''}\n\n# ${name}\nS = np.array([\n${r.map(q => '    [' + q.join(', ') + ']').join(',\n')},\n])\n\n` + (sampled ? `# The 100 fixed settings Traceboard uses for 8 groups\nU = np.frombuffer(base64.b64decode(\n    "${b64()}"\n), dtype="<f8").reshape(100, 8)\n\nv = np.einsum("ri,ij,rj->r", U, S, U)   # w'Sw at each setting\ngain_cv = v.std(ddof=1) / v.mean()` : `# Exact over every setting on the unit sphere\nn, t = len(S), np.trace(S)\ngain_cv = np.sqrt(2 * n / (n + 2) * ((S * S).sum() - t**2 / n)) / t`) + `\nprint(round(gain_cv, 3))   # ${cv.toFixed(3)}\n`;
  return `# ${name}\nS <- matrix(c(\n${r.map(q => '  ' + q.join(', ')).join(',\n')}\n), nrow = ${n}, byrow = TRUE)\n\n` + (sampled ? `# The 100 fixed settings Traceboard uses for 8 groups. Needs the base64enc package.\nraw <- base64enc::base64decode(\n  "${b64()}"\n)\nU <- matrix(readBin(raw, "double", 800, endian = "little"), ncol = 8, byrow = TRUE)\n\nv <- rowSums((U %*% S) * U)   # w'Sw at each setting\ngain_cv <- sd(v) / mean(v)` : `# Exact over every setting on the unit sphere\nn <- nrow(S); t <- sum(diag(S))\ngain_cv <- sqrt(2 * n / (n + 2) * (sum(S^2) - t^2 / n)) / t`) + `\nround(gain_cv, 3)   # ${cv.toFixed(3)}\n`;
}
function picture(matrix, canvas, title) {
  if (canvas) matrix = null;
  const c = document.createElement('canvas'), g = c.getContext('2d'), font = '"Segoe UI", Inter, system-ui, sans-serif', pad = 48;
  if (matrix) { const n = matrix.rows.length, z = Math.max(54, 480 / n); c.width = 2 * (pad * 2 + z * n); c.height = 2 * (pad * 2 + 92 + z * n); g.scale(2, 2); g.fillStyle = color.surface; g.fillRect(0, 0, c.width, c.height); matrix.rows.forEach((r, i) => Array.from(r).forEach((x, j) => { const t = toneSize(x); g.fillStyle = css(t); g.fillRect(pad + j * z + 1, 84 + i * z + 1, z - 2, z - 2); g.fillStyle = over(t); g.font = `500 ${n > 6 ? 16 : 20}px ${font}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(num(x, 2), pad + (j + .5) * z, 84 + (i + .5) * z); })); g.textAlign = 'left'; g.fillStyle = color.ink; g.font = `600 22px ${font}`; g.fillText(title, pad, 48); g.font = `600 30px ${font}`; g.fillText(num(matrix.cv, 3), pad, 84 + z * n + 44); g.font = `400 16px ${font}`; g.fillStyle = color.ink2; g.fillText('gain CV', pad + 92, 84 + z * n + 46); }
  else { const k = canvas.width / canvas.clientWidth; c.width = canvas.width + pad * k; c.height = canvas.height + 90 * k; g.fillStyle = color.surface; g.fillRect(0, 0, c.width, c.height); g.scale(k, k); g.fillStyle = color.ink; g.font = `600 18px ${font}`; g.fillText(title, pad / 2, 38); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(canvas, pad / 2 * k, 62 * k); }
  return c.toDataURL('image/png');
}
/* Your records, the estimate and the same seeded blanks, so the script prints the numbers on the screen. */
function recordsCode(d, res, blanks, seed) { const ai = new Map(d.areas.map((a, i) => [a, i])), gi = new Map(d.groups.map((g, i) => [g, i])); return `import math
# area number, group number, value. Groups: ${d.groups.map((g, i) => i + ' ' + g.replace(/[\r\n]/g, ' ')).join(', ')}
rows = """${d.raw.map(([a, g, v]) => [ai.get(a), gi.get(g), v].join()).join(' ')}"""
rows = [r.split(",") for r in rows.split()]
K, G, B, SEED = ${d.K}, ${d.G}, ${blanks}, ${seed}
n = [0.0] * (K * G); y = n[:]; yy = n[:]
for a, g, v in rows:
    q = int(a) * G + int(g); v = float(v); n[q] += 1; y[q] += v; yy[q] += v * v

def rng(seed):  # the generator Traceboard uses
    s = [seed, 0x9e3779b9, 0x243f6a88, 1]; M = 0xffffffff; spare = []
    def u():
        a, b, c, k = s; t = (a + b + k) & M; s[:] = [b ^ (b >> 9), (c + (c << 3)) & M, (((c << 21) | (c >> 11)) + t) & M, (k + 1) & M]; return (t + .5) / 4294967296
    def z():
        if spare: return spare.pop()
        r = math.sqrt(-2 * math.log(u())); t = 2 * math.pi * u(); spare.append(r * math.sin(t)); return r * math.cos(t)
    def chi2(df):
        if df <= 0: return 0
        if df <= 4: return sum(z() ** 2 for _ in range(int(df)))
        k = df / 2 - 1 / 3; q = 1 / math.sqrt(9 * k)
        while True:
            x = z(); v = (1 + q * x) ** 3
            if v > 0 and math.log(u()) < x * x / 2 + k - k * v + k * math.log(v): return 2 * k * v
    for _ in range(16): u()
    return z, chi2

def estimate(y, yy):
    N = [sum(n[g::G]) for g in range(G)]; m = [sum(y[g::G]) / N[g] for g in range(G)]; s2 = [sum(yy[g::G]) / N[g] - m[g] ** 2 for g in range(G)]
    M = [[sum((y[c*G+i] - m[i]*n[c*G+i]) * (y[c*G+j] - m[j]*n[c*G+j]) for c in range(K)) / N[i] / N[j] * K / (K-1) for j in range(G)] for i in range(G)]
    return N, m, s2, M  # M here is S: the covariance of the group averages

def cv(S):
    t = sum(S[i][i] for i in range(G)); q = sum(x * x for r in S for x in r); return math.sqrt(max(0, 2 * G / (G + 2) * (q - t * t / G))) / t

# areas joined by shared groups set the degrees of freedom
up = list(range(K + G))
def root(i):
    while up[i] != i: i = up[i]
    return i
for c in range(K):
    for g in range(G):
        if n[c*G+g]: up[root(c)] = root(K + g)
size = [sum(n[c*G:c*G+G]) for c in range(K)]; part = {}
for c in range(K): part.setdefault(root(c), []).append(size[c])
v1 = K - len(part); v2 = sum(size) - K - G + len(part); n0 = sum(sum(p) - sum(x * x for x in p) / sum(p) for p in part.values()) / v1

def icc(y, yy, m):
    dev = [sum(y[c*G+g] - m[g] * n[c*G+g] for g in range(G)) for c in range(K)]; between = sum(d * d / s for d, s in zip(dev, size))
    total = sum(yy[c*G+g] - 2 * m[g] * y[c*G+g] + m[g] ** 2 * n[c*G+g] for c in range(K) for g in range(G)); a = between / v1; w = (total - between) / v2
    return (a - w) / (a + (n0 - 1) * w)

N, m, s2, S = estimate(y, yy); r = icc(y, yy, m); z, chi2 = rng(SEED); above = 0; extra = 0
for _ in range(B):  # blanks: your records in the same places with no dependence
    by = [0.0] * (K * G); byy = by[:]
    for q in range(K * G):
        if n[q]: v = s2[q % G]; by[q] = math.sqrt(v * n[q]) * z(); byy[q] = by[q] ** 2 / n[q] + v * chi2(n[q] - 1)
    _, bm, _, bS = estimate(by, byy); above += icc(by, byy, bm) >= r - 1e-12; extra += cv(bS) ** 2 / B
extra -= cv([[s2[i] / N[i] if i == j else 0 for j in range(G)] for i in range(G)]) ** 2
print("ICC", round(r, 3)); print("p", round((1 + above) / (B + 1), 3)); print("gain CV, blanks removed", round(math.sqrt(max(0, cv(S) ** 2 - extra)), 3))
`; }
function recordsR(d) { const ai = new Map(d.areas.map((a, i) => [a, i + 1])), gi = new Map(d.groups.map((g, i) => [g, i + 1])); return `# area number, group number, value. Groups: ${d.groups.map((g, i) => i + 1 + ' ' + g.replace(/[\r\n]/g, ' ')).join(', ')}
d <- read.csv(header = FALSE, col.names = c("area", "group", "value"), text = "
${d.raw.map(([a, g, v]) => [ai.get(a), gi.get(g), v].join()).join('\n')}")
r <- d$value - ave(d$value, d$group)               # take out the group averages
size <- tapply(r, d$area, length); between <- sum(tapply(r, d$area, sum)^2 / size)
v1 <- ${d.K - d.parts.length}; v2 <- ${d.records - d.K - d.G + d.parts.length}; n0 <- ${+(d.parts.reduce((s, [a, b]) => s + a - b / a, 0) / (d.K - d.parts.length)).toPrecision(12)}
F <- (between / v1) / ((sum(r^2) - between) / v2)
icc <- function(x) (x - 1) / (x + n0 - 1)
cat("ICC", round(icc(F), 3), "\\n95% interval", round(pmin(1, pmax(0, icc(F / qf(c(.975, .025), v1, v2)))), 2), "\\np from the F test", signif(pf(F, v1, v2, lower.tail = FALSE), 2), "\\n")
`; }
function exportSheet({ title, matrix, canvas, csv, texts = {} }) {
  const d = sheet('Export'), tabs = el('div', 'labSeg'), out = el('div', 'labOut'), kinds = [...(matrix || canvas ? ['Picture'] : []), ...new Set([...Object.keys(texts), ...(matrix ? ['Python', 'R', 'LaTeX', 'CSV'] : csv ? ['CSV'] : [])])]; tabs.setAttribute('role', 'group'); tabs.setAttribute('aria-label', 'Format');
  const pickKind = k => { [...tabs.children].forEach(b => b.setAttribute('aria-pressed', String(b.textContent === k))); out.replaceChildren(); if (k === 'Picture') { const im = new Image(); im.src = picture(matrix, canvas, title); im.alt = title; const a = el('a', 'primary labSave', 'Save picture'); a.href = im.src; a.download = 'traceboard.png'; out.append(im, a, el('p', 'quiet', 'Or press and hold the picture to save it.')); } else { const t = el('textarea'); t.readOnly = true; t.spellcheck = false; t.value = texts[k] ?? (matrix ? code(k, matrix) : csv); t.setAttribute('aria-label', k + ' code'); const b = btn('Copy ' + k, () => copy(t, b), 'primary'); out.append(t, b); } window.TraceChoreo?.list('lab-export', [...out.children]); };
  kinds.forEach(k => tabs.append(btn(k, () => pickKind(k)))); d.append(tabs, out); d.showModal(); pickKind(kinds[0]);
}

/* ---------- 1. plan: how many areas do I need? ---------- */
/* The curve and the answer are exact for these designs. The dots are whole studies simulated record by record, so the two check each other. */
const Study = {
  // Record counts per area: gamma spread with the chosen unevenness, held as 60 equally likely sizes.
  sizes(m, v, even) { const f = x => even ? Math.max(2, 2 * Math.round(x / 2)) : Math.max(1, Math.round(x)); if (v < .01) return [f(m)]; const { igam } = window.TraceSims.fn, k = 1 / v / v; return Array.from({ length: 60 }, (_, i) => { let a = 0, b = m * (2 + 12 * v); const u = (i + .5) / 60; for (let j = 0; j < 40; j++) { const c = (a + b) / 2; igam(k, c * k / m) < u ? a = c : b = c; } return f((a + b) / 2); }); },
  make(P) { const F = window.TraceSims.fn, L = this.sizes(P.m, P.kind === 'dep' ? 0 : P.v, P.kind === 'within'), h = L.reduce((s, x) => s + 1 / x, 0) / L.length, mean = L.reduce((s, x) => s + x, 0) / L.length, r = P.icc, [step, low] = { between: [2, 4], within: [1, 3], dep: [1, 2] }[P.kind];
    const power = K => P.kind === 'between' ? F.ncpow(P.d * Math.sqrt(K / 4 / (r + (1 - r) * h)), K - 2, .05) : P.kind === 'within' ? F.ncpow(P.d * Math.sqrt(K / 4 / (1 - r) / h), K - 1, .05) : (v => 1 - F.fcdf(F.fq(.95, K - 1, v) / (1 + mean * r / (1 - r)), K - 1, v))(K * (mean - 1));
    let hi = low; while (power(hi) < P.goal && hi < 2e5) hi *= 2; let lo = Math.max(low, hi / 2); while (hi - lo > step) { const c = lo + step * Math.floor((hi - lo) / 2 / step); power(c) >= P.goal ? hi = c : lo = c; } const need = power(lo) >= P.goal ? lo : hi; return { L, h, mean, power, need, step, low, capped: need >= 2e5 }; },
  // One whole study, record by record. True when its test finds what is there.
  one(rng, P, S, K, crit) { const a = Math.sqrt(P.icc), b = Math.sqrt(1 - P.icc), size = () => S.L.length > 1 ? S.L[rng.below(S.L.length)] : S.L[0]; let s = [0, 0], q = [0, 0], w = 0, n = 0;
    if (P.kind === 'within') { for (let i = 0; i < K; i++) { const m = size() / 2; let t = 0; for (let j = 0; j < m; j++) t += P.d + b * rng.normal() - b * rng.normal(); t /= m; s[0] += t; q[0] += t * t; } const v = (q[0] - s[0] ** 2 / K) / (K - 1); return Math.abs(s[0] / K) / Math.sqrt(v / K) > crit; }
    for (let i = 0; i < K; i++) { const g = P.kind === 'between' && i % 2 ? 1 : 0, m = size(), u = a * rng.normal() + g * P.d; let t = 0, tt = 0; for (let j = 0; j < m; j++) { const x = u + b * rng.normal(); t += x; tt += x * x; } w += tt - t * t / m; n += m; t /= m; s[g] += t; q[g] += t * t; }
    if (P.kind === 'dep') { const m = n / K; return m * (q[0] - s[0] ** 2 / K) / (K - 1) / (w / (n - K)) > crit; } const k = K / 2, v = (q[0] - s[0] ** 2 / k + q[1] - s[1] ** 2 / k) / (K - 2); return Math.abs(s[1] - s[0]) / k / Math.sqrt(2 * v / k) > crit; },
  crit(P, S, K) { const F = window.TraceSims.fn; return P.kind === 'dep' ? F.fq(.95, K - 1, K * (S.mean - 1)) : F.tq(.975, P.kind === 'between' ? K - 2 : K - 1); }
};
const TESTS = { between: 't test on area averages, 5% two-sided', within: 'paired t test, 5% two-sided', dep: 'F test, 5% one-sided' };
function planTool(page, ctrl) {
  const P = { kind: 'between', d: .4, icc: .05, m: 30, v: 0, goal: .8 }, panel = page.appendChild(el('div', 'panel labPanel')), top = panel.appendChild(el('div', 'labAnswer')), big = top.appendChild(el('span', 'labBig')); top.appendChild(el('span', 'labUnit', 'areas')); const sub = panel.appendChild(el('p', 'labSub')), box = panel.appendChild(el('div', 'labPlot')), plot = new Plot(box, { height: w => w < 420 ? 360 : clamp(w * .62, 250, clamp(innerHeight - 510, 250, 420)), label: 'Chance of finding the effect, by number of areas', grab: true }), foot = panel.appendChild(el('p', 'labFoot'));
  let S, seed = 41, rng, dots, total = 0, going = true, seen = '', X = null, curve, stale = true, rows = {}; window.TraceChoreo?.reel(big);
  const sl = (k, name, min, max, step, show) => { slider(ctrl, { name, min, max, step, value: P[k], show, act: x => { P[k] = x; stale = true; } }); rows[k] = ctrl.lastElementChild; };
  rows.kind = pick(ctrl, 'Compare', [['between', 'whole areas'], ['within', 'inside each area'], ['dep', 'find the dependence']], P.kind, v => { P.kind = v; stale = true; hide(); });
  sl('d', 'Effect', .05, 1.5, .01, v => num(v, 2) + ' SD'); sl('icc', 'ICC', 0, .6, .001, v => num(v, 3)); sl('m', 'Records per area', 2, 200, 1, whole); sl('v', 'Uneven sizes', 0, 1, .05, v => v ? num(v, 2) + ' CV' : 'equal'); sl('goal', 'Chance to find it', .5, .99, .01, v => pct(v));
  const play = button(ctrl, 'Pause', () => { going = !going; play.textContent = going ? 'Pause' : 'Run'; ctrl.dispatchEvent(new CustomEvent('tb-controls', { bubbles: true })); });
  const hide = () => { rows.d.hidden = rows.v.hidden = P.kind === 'dep'; ctrl.dispatchEvent(new CustomEvent('tb-controls', { bubbles: true })); };
  function redo() { stale = false; if (P.kind === 'dep' && P.icc < .001) { S = null; return; } S = Study.make(P); rng = E.makeRng(seed); total = 0; const at = [.35, .5, .7, 1, 1.4, 2, 2.8].map(f => Math.max(S.low, S.step * Math.round(S.need * f / S.step))); dots = [...new Set(at)].filter(k => k <= 4000).map(k => ({ k, n: 0, hit: 0, crit: Study.crit(P, S, k) })); }
  const pull = (x, y) => { const v = Math.round(clamp(plot.iy(y), .5, .99) * 100) / 100, r = rows.goal.querySelector('input'); if (+r.value !== v) { r.value = v; r.dispatchEvent(new Event('input', { bubbles: true })); } }; dragOn(plot, pull); sideways(plot);
  const records = () => whole(S.need * S.mean), line = () => `${P.kind === 'between' ? `${whole(S.need / 2)} in each arm · ` : P.kind === 'within' ? 'Both arms in every area · ' : ''}${records()} records · ${TESTS[P.kind]}`;
  function methods() { const w = P.kind === 'between' ? `We plan ${whole(S.need)} areas, ${whole(S.need / 2)} in each of two arms, with areas assigned as a whole` : P.kind === 'within' ? `We plan ${whole(S.need)} areas, each containing both arms in equal numbers` : `We plan ${whole(S.need)} areas`, best = dots.find(q => q.k === S.need); return `${w} and ${P.v && P.kind !== 'dep' ? `an average of ${num(S.mean, 1)} records per area (coefficient of variation of area size ${num(P.v, 2)})` : `${whole(S.mean)} records per area`}, ${records()} records in all. ${P.kind === 'dep' ? `This gives ${pct(S.power(S.need), 1)} power to detect an intraclass correlation of ${num(P.icc, 3)} with a one-way analysis of variance F test at the one-sided 5% level.` : `This gives ${pct(S.power(S.need), 1)} power to detect a difference of ${num(P.d, 2)} standard deviations with a ${P.kind === 'between' ? 't test on area averages' : 'paired t test on the within-area differences'} at the two-sided 5% level, assuming an intraclass correlation of ${num(P.icc, 3)}.`} We assume normally distributed records with the same variance throughout${P.kind === 'within' ? ' and the same effect in every area' : ''}, and no loss of areas.${best?.n > 100 ? ` In ${whole(best.n)} studies simulated record by record with this design, ${pct(best.hit / best.n, 1)} found it (Monte Carlo standard error ${pct(Math.sqrt(best.hit / best.n * (1 - best.hit / best.n) / best.n), 1)}).` : ''}`; }
  const py = () => `from scipy import stats\nimport math\n\nd, icc, goal = ${P.d}, ${P.icc}, ${P.goal}\nsizes = [${S.L.join(', ')}]  # records per area, equally likely\nh = sum(1 / m for m in sizes) / len(sizes)\n\ndef power(K):\n${P.kind === 'dep' ? `    m = sizes[0]; v = K * (m - 1)\n    return stats.f.sf(stats.f.ppf(.95, K - 1, v) / (1 + m * icc / (1 - icc)), K - 1, v)` : `    v = K - ${P.kind === 'between' ? 2 : 1}; nc = d * math.sqrt(K / 4 / ${P.kind === 'between' ? '(icc + (1 - icc) * h)' : '((1 - icc) * h)'}); c = stats.t.ppf(.975, v)\n    return stats.nct.sf(c, v, nc) + stats.nct.cdf(-c, v, nc)`}\n\nK = ${S.low}\nwhile power(K) < goal:\n    K += ${S.step}\nprint(K, "areas, power", round(power(K), 4))\n`;
  const rr = () => `d <- ${P.d}; icc <- ${P.icc}; goal <- ${P.goal}\nsizes <- c(${S.L.join(', ')})  # records per area, equally likely\nh <- mean(1 / sizes)\npower <- function(K) {\n${P.kind === 'dep' ? `  m <- sizes[1]; v <- K * (m - 1)\n  pf(qf(.95, K - 1, v) / (1 + m * icc / (1 - icc)), K - 1, v, lower.tail = FALSE)` : `  v <- K - ${P.kind === 'between' ? 2 : 1}; nc <- d * sqrt(K / 4 / ${P.kind === 'between' ? '(icc + (1 - icc) * h)' : '((1 - icc) * h)'}); cr <- qt(.975, v)\n  pt(cr, v, nc, lower.tail = FALSE) + pt(-cr, v, nc)`}\n}\nK <- ${S.low}\nwhile (power(K) < goal) K <- K + ${S.step}\ncat(K, "areas, power", round(power(K), 4), "\\n")\n`;
  hide();
  return {
    title: 'How many areas do I need?', plot, get P() { return P; }, get S() { if (stale) redo(); return S; }, dots: () => dots, readout: () => ({ name: 'areas', value: big.textContent }), texts: () => S ? { Methods: methods(), Python: py(), R: rr() } : {}, methods,
    load(q) { Object.assign(P, q); for (const k of ['d', 'icc', 'm', 'v', 'goal']) { const r = rows[k].querySelector('input'); r.value = P[k]; r.dispatchEvent(new Event('input', { bubbles: true })); P[k] = q[k] ?? P[k]; } rows.kind.querySelectorAll('input').forEach((r, i) => { r.checked = ['between', 'within', 'dep'][i] === P.kind; }); stale = true; hide(); },
    run: () => ({ kind: 'Plan', title: P.kind === 'dep' ? `Find ICC ${num(P.icc, 3)}` : `Effect ${num(P.d, 2)}, ICC ${num(P.icc, 3)}`, value: S ? whole(S.need) + ' areas' : 'none', detail: `${pct(P.goal)} chance · ${whole(P.m)} per area${P.v && P.kind !== 'dep' ? ` · uneven ${num(P.v, 2)}` : ''} · ${TESTS[P.kind]}`, view: 'lab-plan', sim: { ...P } }),
    frame(dt) {
      const fresh = stale; if (stale) redo(); const p = plot; if (!S) { say(big, 'None'); say(sub, 'With ICC 0 there is nothing to find'); say(foot, ''); p.clear(); return; }
      let ran = false; if (going) { const live = dots.filter(q => q.n < 4000); if (live.length) { ran = true; const end = performance.now() + 6; do { const q = live.reduce((a, b) => b.n * (b.k === S.need ? .5 : 1) < a.n * (a.k === S.need ? .5 : 1) ? b : a); if (Study.one(rng, P, S, q.k, q.crit)) q.hit++; q.n++; total++; } while (performance.now() < end); } }
      const goalX = Math.log(Math.max(60, S.need * 5)), k2 = [...Object.values(P), redraw].join(); X = X == null || calm ? goalX : ease(X, goalX, dt, 160); if (k2 === seen && !p.fresh && !ran && X === goalX && !fresh) return; seen = k2;
      say(big, S.capped ? '200,000+' : whole(S.need)); say(sub, line()); const best = dots.find(q => q.k === S.need); say(foot, total ? `${whole(total)} studies simulated${best?.n > 200 ? ` · at ${whole(S.need)} areas ${pct(best.hit / best.n, 1)} found it` : ''}` : '');
      const x0 = Math.log(S.low), pts = []; for (let i = 0; i <= 60; i++) { const x = x0 + (X - x0) * i / 60; pts.push([x, S.power(Math.max(S.low, Math.exp(x)))]); } curve = curve && !calm ? pts.map(([x, y], i) => [x, ease(curve[i][1], y, dt, 110)]) : pts;
      p.clear(); p.axes(x0, X, 0, 1.04, [12, 14, 44, 42]); p.yTicks([0, .25, .5, .75, 1].map(v => [v, pct(v)])); const tick = [4, 10, 30, 100, 300, 1000, 3000, 1e4, 3e4, 1e5, 3e5].filter(v => Math.log(v) <= X && Math.log(v) >= x0); p.xTicks(tick.map(v => [Math.log(v), whole(v)]), 'areas in the study');
      const q = curve.map(([x, y]) => [p.x(x), p.y(y)]), [L, , R, B] = p.box, y = p.y(P.goal), x = p.x(Math.log(S.need)); p.area([[L, B], ...q, [R, B]], fade(color.dep, .1)); p.line(q, color.dep, 3); p.line([[L, y], [R, y]], color.ink, 1.25, [5, 4]); p.text(pct(P.goal) + ' goal', L + 6, y - 11, { ink: color.ink, weight: 600, halo: true });
      p.clip(() => { for (const d of dots) if (d.n > 20) { const [a, b] = wilson(d.hit, d.n), u = p.x(Math.log(d.k)); p.line([[u, p.y(a)], [u, p.y(b)]], color.ink2, 1.5); p.dot(u, p.y(d.hit / d.n), 4.5, color.ink, 2); } }); p.line([[x, y], [x, B]], color.dep, 2); p.dot(x, y, 8, color.dep, 3); p.dot(R - 7, y, 7, color.surface, 0, color.ink);
    }
  };
}

/* ---------- 2. sensitivity: what matters most? ---------- */
const eightWorld = (o = W) => { const line = Array.from({ length: 8 }, (_, g) => g / 7), p = line.map(x => Math.exp(o.counts * x)), sum = p.reduce((a, b) => a + b), s2 = line.map(x => Math.exp(2 * o.noise * x)), tau = o.dep * s2.reduce((a, x) => a + Math.sqrt(x), 0) / 8; return E.truthFrom(p.map(x => 40 * x / sum), s2, tau); };
const eightCv = (o = W) => { const w = eightWorld(o); return E.gainCV(E.build(w.n, w.s2, w.M, ...W.on)); };
function sensTool(page, ctrl) {
  const panel = page.appendChild(el('div', 'panel labPanel')), top = panel.appendChild(el('div', 'labAnswer')), big = top.appendChild(el('span', 'labBig')); top.appendChild(el('span', 'labUnit', 'gain CV over 100 settings')); const sub = panel.appendChild(el('p', 'labSub')), three = panel.appendChild(el('div', 'labThree'));
  sources(ctrl, ['group 1', 'group 8']); const RANGE = [[-Math.log(9), Math.log(9)], [-Math.log(3), Math.log(3)], [0, .6]], plots = SRC.map((name, j) => { const h = three.appendChild(el('div', 'labMini ' + KEY[j])), cap = h.appendChild(el('p', 'labCap')); cap.append(el('b', '', name), el('span')); const pl = new Plot(h.appendChild(el('div')), { height: w => clamp(w * .8, 132, 230), label: `Gain CV as ${name.toLowerCase()} change`, grab: false }); dragOn(pl, x => { W[KEY[j]] = clamp(pl.ix(x), ...RANGE[j]); if (j < 2 && Math.abs(W[KEY[j]]) < .05) W[KEY[j]] = 0; W.on[j] = 1; W.last = j; W.turn++; sets.forEach(s => s.forEach(f => f())); }); sideways(pl); return { pl, note: cap.lastChild, name, h }; });
  let seen = '', data, cur = 0, hi = .5; window.TraceChoreo?.reel(big);
  return {
    title: 'What matters most?', readout: () => ({ name: 'gain CV', value: num(eightCv(), 3) }), run: () => ({ kind: 'Gain CV', title: 'Eight groups', value: num(eightCv(), 3), cv: eightCv(), view: 'eight', state: State.get() }),
    frame(dt) {
      const key = [W.counts, W.noise, W.dep, ...W.on].join(); if (key !== seen) { seen = key; const now = eightCv(); data = { now, curves: KEY.map((k, j) => Array.from({ length: 33 }, (_, i) => { const v = lerp(...RANGE[j], i / 32); return [v, eightCv({ ...W, [k]: v })]; })), push: KEY.map(k => eightCv({ ...W, [k]: k === 'dep' ? W[k] * 1.1 : W[k] + (W[k] < 0 ? -1 : 1) * Math.log(1.1) }) - now) }; const best = data.push.reduce((b, v, j) => Math.abs(v) > Math.abs(data.push[b]) ? j : b, 0); say(sub, Math.abs(data.push[best]) < 5e-4 ? 'Nothing moves it here' : `${SRC[best]} ${best === 2 ? 'moves' : best ? 'moves' : 'move'} it most from here`); plots.forEach((p, j) => { say(p.note, Math.abs(data.push[j]) < 5e-4 ? 'no change' : num(data.push[j], 3, true) + ' for 10% more'); p.h.classList.toggle('lead', j === best && Math.abs(data.push[best]) >= 5e-4); }); say(big, num(now, 3)); }
      cur = ease(cur, data.now, dt, 130); hi = ease(hi, Math.max(.3, 1.12 * Math.max(...data.curves.flat().map(q => q[1]))), dt, 220);
      plots.forEach(({ pl: p }, j) => { p.clear(); p.axes(...RANGE[j], 0, hi, [10, 8, 24, 30]); const st = hi > .9 ? .5 : hi > .45 ? .2 : .1; p.yTicks(Array.from({ length: Math.floor(hi / st) + 1 }, (_, i) => [i * st, num(i * st, 1)])); p.xTicks(j === 2 ? [[0, '0'], [.3, '0.3'], [.6, '0.6']] : j ? [[-Math.log(3), '3×'], [0, 'equal'], [Math.log(3), '3×']] : [[-Math.log(9), '9×'], [0, 'equal'], [Math.log(9), '9×']]); const pts = data.curves[j].map(([x, y]) => [p.x(x), p.y(y)]), hue = color[KEY[j]], [L, , R, B] = p.box; p.line([[L, p.y(cur)], [R, p.y(cur)]], color.ink3, 1.25, [5, 4]); p.area([[pts[0][0], B], ...pts, [pts.at(-1)[0], B]], fade(hue, .1)); p.line(pts, hue, 3); const x = p.x(W.on[j] ? W[KEY[j]] : 0); p.line([[x, p.y(cur)], [x, B]], fade(hue, .6), 1.5); p.dot(x, p.y(cur), 8, hue, 3); });
    }
  };
}

/* ---------- 3. your data ---------- */
function dataTool(page, ctrl, go) {
  const panel = page.appendChild(el('div', 'panel labPanel')), top = panel.appendChild(el('div', 'labAnswer')), big = top.appendChild(el('span', 'labBig')), unit = top.appendChild(el('span', 'labUnit')), sub = panel.appendChild(el('p', 'labSub')), cols = panel.appendChild(el('div', 'labData')), left = cols.appendChild(el('div', 'labGrid')), right = cols.appendChild(el('div', 'labPlot')), plot = new Plot(right, { height: w => clamp(w * .55, 190, 280), label: 'Your study against blanks: the same records with no dependence' }), table = panel.appendChild(el('table', 'labTable')), foot = panel.appendChild(el('p', 'labFoot'));
  let d, e, c, ct, cb, blanks = 199, hand, touch, res, seed = 7, text = '', label = '';
  button(ctrl, 'Open data', () => open()); button(ctrl, 'Plan from this', () => go('lab-plan', result.plan())); button(ctrl, 'Use the example', () => { load(example(), 'Made-up example'); toast('Example loaded'); }); pick(ctrl, 'Blanks', [[199, '199'], [999, '999']], 199, v => { blanks = v; again(); }); button(ctrl, 'New blanks', () => { seed++; again(); });
  const P = (i, j) => i * d.G + j - 0, sym = (i, j) => Math.min(i, j) * d.G + Math.max(i, j), square = C => C[1] ** 2 - C[0] ** 2;
  function load(t, name, map) { const next = parse(t, map); text = t; label = name; d = next; e = Any.estimate(d); left.replaceChildren(); if (touch) TOUCH.list.splice(TOUCH.list.indexOf(touch), 1); const g = new Grid(left, d.G, { size: d.G > 6 ? 34 : 44, font: d.G > 6 ? 11.5 : 14, bare: d.G > 5 }); g.cells[0].parentElement.style.gridTemplateColumns = `repeat(${d.G}, minmax(0, ${d.G > 6 ? 38 : 52}px))`; g.cells[0].parentElement.style.setProperty('--n', d.G); hand = new Hand(d.G, sym); hand.base = hand.live = flat(e.M);
    touch = touchable(g.cells[0].parentElement, g.cells, d.G, { label: 'M from your data', name: (i, j) => i === j ? d.groups[i] : `${d.groups[i]} with ${d.groups[j]}`, get: (i, j) => hand.live[sym(i, j)], limits: (i, j) => hand.limits(i, j), set: (i, j, v) => { hand.set(i, j, v); judge(); }, has: (i, j) => hand.has(i, j), drop: (i, j) => { hand.drop(i, j); judge(); }, clear: () => { hand.clear(true); judge(); }, answer: () => { judge(); return num(res.full, 3); }, reset: left }); dataTool.grid = g; left.append(el('small', 'labNames', d.groups.join(' · '))); again(); }
  const flat = M => { const S = new Float64Array(d.G * d.G); M.forEach((r, i) => r.forEach((v, j) => { S[i * d.G + j] = v; })); return S; };
  function again() { const rng = E.makeRng(1000 + seed); ct = Array.from({ length: blanks }, () => { const b = Any.blank(rng, d, e.s2), f = Any.estimate(b), t = Any.versions(f); b.parts = d.parts; t.icc = Any.icc(b, f).icc; return t; }); cb = []; let guard = 0; while (cb.length < 200 && guard++ < 1200) { const w = new Float64Array(d.K); for (let i = 0; i < d.K; i++) w[rng.below(d.K)]++; const b = Any.estimate(d, w); if (b.s2.every(x => x > 1e-12) && Number.isFinite(b.M[0][0])) cb.push(Any.versions(b)); } judge(); }
  function judge() {
    const S = hand.apply(flat(e.M)), M = Array.from({ length: d.G }, (_, i) => Array.from({ length: d.G }, (_, j) => S[sym(i, j)])); c = Any.versions({ ...e, M }); const u = Any.icc(d, e, true), raw = u.icc, null0 = ct.map(t => t.icc), above = null0.filter(x => x >= raw - 1e-12).length, p = (1 + above) / (ct.length + 1), extra = c.map((_, q) => ct.reduce((s, t) => s + t[q] ** 2, 0) / ct.length - c[q & 6] ** 2), fixed = c.map((x, q) => Math.sqrt(Math.max(0, x * x - extra[q]))), se = Math.max(E.spread(cb.map(t => t[7] ** 2)), E.spread(ct.map(t => t[7] ** 2))), mid = c[7] ** 2 - extra[7], root = x => Math.sqrt(Math.max(0, x));
    res = { u, edited: hand.on, M, raw, null0, above, p, fixed, c, full: fixed[7], lo: root(mid - 1.96 * se), hi: root(mid + 1.96 * se) }; dirty = true;
    const hit = p <= .05; say(big, res.edited ? 'Edited' : hit ? 'Dependent' : 'Not detected'); big.classList.toggle('found', hit && !res.edited); say(unit, res.edited ? `gain CV ${num(res.full, 3)}` : `p ${p < .001 ? '< 0.001' : '= ' + num(p, 3)}`); say(sub, res.edited ? 'You changed M by hand, so there is no p value' : `ICC ${num(u.icc, 3)}, 95% interval ${num(u.lo, 2)} to ${num(u.hi, 2)}${hit ? '' : ' · that is not proof of independence'}`);
    const rows = [['Counts', 4], ['Noise', 2], ['Dependence', 1]].map(([n, b]) => [n, res.fixed[b] - res.fixed[0], res.fixed[7] - res.fixed[7 - b]]); table.innerHTML = '<thead><tr><th scope="col">Source</th><th scope="col">alone</th><th scope="col">on top of the others</th></tr></thead>'; const tb = table.appendChild(el('tbody')); rows.forEach(([n, a, b], j) => { const r = tb.appendChild(el('tr')), h = r.appendChild(el('th')); h.scope = 'row'; h.append(el('span', 'key ' + KEY[j]), n); r.append(el('td', '', num(a, 3, true)), el('td', '', num(b, 3, true))); }); const r = tb.appendChild(el('tr', 'sum')), h = r.appendChild(el('th', '', 'Gain CV, blanks removed')); h.scope = 'row'; const td = r.appendChild(el('td', '', `${num(res.fixed[7], 3)}  (${num(res.lo, 2)} to ${num(res.hi, 2)})`)); td.colSpan = 2; [['ICC', `${num(u.icc, 3)}  (${num(u.lo, 2)} to ${num(u.hi, 2)})`], ['Design effect', num(u.deff, 2)], [u.nested ? 'Records it is worth' : 'Worth, for one overall average', `${whole(u.N / u.deff)} of ${whole(u.N)}`]].forEach(([a, b]) => { const q = tb.appendChild(el('tr')), t = q.appendChild(el('th', '', a)); t.scope = 'row'; const v = q.appendChild(el('td', '', b)); v.colSpan = 2; });
    say(foot, `${label} · ${blanks} blanks · one-sided test at 5% · ${whole(d.records)} records · ${d.K} areas · ${d.G} groups${d.skipped ? ` · ${d.skipped} rows skipped` : ''}`);
  }
  let dirty = true, last = '';
  function open() { const s = sheet('Your data'), t = el('textarea'), err = el('p', 'labErr'), file = el('input'); s.append(el('p', 'quiet', 'One row per record: area, group, value. Or one row per area with a column for each group. It stays on this device.')); t.placeholder = 'area,group,value\n1,A,10.2\n1,B,9.7\n2,A,11.0'; t.spellcheck = false; t.setAttribute('aria-label', 'Your data'); if (label === 'Your data') t.value = text; err.setAttribute('role', 'alert'); file.type = 'file'; file.accept = '.csv,.tsv,.txt,text/csv,text/plain'; file.setAttribute('aria-label', 'Choose a file'); file.addEventListener('change', async () => { if (file.files[0]) t.value = await file.files[0].text(); }); let map = null; const cols = el('div', 'labCols'), sel = ['Area', 'Group', 'Value'].map((n, i) => { const w = el('label', '', n), q = el('select'); w.append(q); cols.append(w); q.addEventListener('change', () => { map = { ...map, ['agv'[i]]: +q.value }; if (i === 1 && map.g >= 0 && map.v < 0) map.v = [...Array(9).keys()].find(c => c !== map.a && c !== map.g); if (i === 1 && map.g < 0) map.v = -1; look(); }); return q; }), found = el('p', 'labFound');
    const look = () => { let o; try { o = parse(t.value, map); err.textContent = ''; t.removeAttribute('aria-invalid'); say(found, `${o.K} areas · ${o.G} groups (${o.groups.slice(0, 4).join(', ')}${o.G > 4 ? '…' : ''}) · ${whole(o.records)} records${o.skipped ? ` · ${o.skipped} skipped` : ''}`); } catch (x) { o = x; say(found, ''); if (t.value.trim()) { err.textContent = x.message; } } cols.hidden = !o.head; if (!o.head) return; map = o.map; sel.forEach((q, i) => { q.replaceChildren(...(i === 1 ? [[-1, 'each column']] : i === 2 && map.g < 0 ? [[-1, 'every number']] : []).concat(o.head.map((h, c) => [c, h])).map(([v, n]) => { const p = el('option', '', n); p.value = v; return p; })); q.value = map['agv'[i]]; q.disabled = i === 2 && map.g < 0; }); };
    t.addEventListener('input', () => { map = null; look(); }); file.addEventListener('change', () => setTimeout(() => { map = null; look(); }, 60)); const row = el('div', 'labRow'); row.append(file, btn('Analyse', () => { try { load(t.value, 'Your data', map); s.close(); toast('Analysed on this device'); } catch (x) { err.textContent = x.message; t.setAttribute('aria-invalid', 'true'); } }, 'primary')); s.append(t, cols, found, err, row); if (t.value) { map = d.map; look(); } else cols.hidden = true; s.showModal(); t.focus(); }
  load(example(), 'Made-up example');
  const result = {
    title: 'Is my data dependent?', load, state: () => ({ text: text.length < 3e5 ? text : null, label, blanks, seed, map: d.map }), open: q => { if (!q.text) return; blanks = q.blanks; seed = q.seed; load(q.text, q.label, q.map); }, texts: () => ({ Python: recordsCode(d, res, blanks, 1000 + seed), R: recordsR(d) }), plan: () => ({ kind: res.u.nested ? 'between' : 'within', icc: clamp(Math.round(res.u.icc * 1000) / 1000, 0, .6), m: clamp(Math.round(res.u.size), 2, 200), v: clamp(Math.round(res.u.uneven * 20) / 20, 0, 1) }), result: () => ({ ...res, e, d }), readout: () => ({ name: 'gain CV', value: num(res.full, 3) }), matrix: () => ({ name: 'M from ' + label.toLowerCase(), rows: res.M, cv: Any.cv(res.M) }), plot, run: () => ({ kind: 'Data', title: label, value: res.edited ? 'edited' : `p ${res.p < .001 ? '< 0.001' : '= ' + num(res.p, 3)}`, detail: `${res.edited ? 'M changed by hand' : `ICC ${num(res.u.icc, 3)}`} · gain CV ${num(res.fixed[7], 3)} · ${d.K} areas · ${d.G} groups`, ...(text.length < 3e5 && !res.edited ? { view: 'lab-data', sim: { text, label, blanks, seed, map: d.map } } : {}) }),
    frame() {
      const key = [plot.fresh, redraw, dirty, hand.key].join(); if (key === last && !dirty) return; last = key; dirty = false; dataTool.grid.set((i, j) => res.M[i][j], (x, i, j) => toneError(x - (i === j ? 1 : 0), .8));
      const p = plot, all0 = res.null0, max = Math.max(res.raw, ...all0) * 1.12, min = Math.min(0, ...all0), bins = 28, count = new Array(bins).fill(0); for (const v of all0) count[clamp(Math.floor((v - min) / (max - min) * bins), 0, bins - 1)]++; p.clear(); p.axes(min, max, 0, Math.max(...count) * 1.3, [18, 10, 40, 10]); const [L, , R, B] = p.box, w = (R - L) / bins; count.forEach((n, i) => { if (!n) return; const past = min + (i + .5) / bins * (max - min) >= res.raw; p.g.fillStyle = past ? color.ink : fade(color.ink, .28); p.g.fillRect(L + i * w + 1, p.y(n), w - 2, B - p.y(n)); }); p.line([[L, B], [R, B]], color.line2, 1); const x = p.x(res.raw); p.line([[x, 24], [x, B]], color.dep, 3); p.text('your data', clamp(x, L + 34, R - 34), 12, { at: 'center', ink: color.ink, weight: 600, halo: true }); p.text(`ICC · ${res.above} of ${ct.length} blanks reach it`, (L + R) / 2, B + 22, { at: 'center' });
    }
  }; return result;
}

/* ---------- 4. runs: keep and compare ---------- */
const State = {
  get() { return { W: { counts: W.counts, noise: W.noise, dep: W.dep, on: [...W.on] }, pins: Object.fromEntries(Object.entries(HANDS).map(([k, h]) => [k, h.on ? [...h.pins] : []])) }; },
  set(s) { setWorld({ ...s.W, on: [...s.W.on] }); for (const [k, h] of Object.entries(HANDS)) { h.clear(true); for (const [p, v] of s.pins?.[k] || []) h.pins.set(p, v); h.turn++; } TOUCH.list.forEach(t => t.mark()); }
};
let runs = store.get('runs', []); const keep = r => { const same = runs.filter(q => q.title.replace(/ \(\d+\)$/, '') === r.title).length; if (same) r.title += ` (${same + 1})`; runs.unshift({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 5), at: Date.now(), ...r }); runs = runs.slice(0, 40); store.set('runs', runs); toast('Saved to Runs'); };
function runsTool(page, ctrl, go) {
  const panel = page.appendChild(el('div', 'panel labPanel labRuns')), list = panel.appendChild(el('div', 'labList')); let was = null;
  button(ctrl, 'Copy as CSV', () => { const s = sheet('Runs as CSV'), t = el('textarea'), q = x => '"' + String(x ?? '').replace(/"/g, '""') + '"'; t.readOnly = true; t.value = 'saved,kind,name,result,detail,counts,noise,dependence,settings\n' + runs.map(r => [new Date(r.at).toISOString(), r.kind, r.title, r.value, r.detail, ...(r.state?.W ? [Math.exp(r.state.W.counts).toFixed(3), Math.exp(r.state.W.noise).toFixed(3), r.state.W.dep.toFixed(3)] : ['', '', '']), r.sim ? JSON.stringify({ ...r.sim, text: undefined }) : ''].map(q).join()).join('\n'); const b = btn('Copy CSV', () => copy(t, b), 'primary'); s.append(t, b); s.showModal(); }); button(ctrl, 'Clear all runs', () => { was = runs; runs = []; store.set('runs', runs); draw(); });
  function draw() {
    list.replaceChildren(); if (!runs.length) { const box = el('div', 'labEmpty'); box.append(el('p', '', was?.length ? 'All runs cleared.' : 'No runs saved yet.'), was?.length ? btn('Bring them back', () => { runs = was; was = null; store.set('runs', runs); draw(); }, 'primary') : btn('Save the current model', () => { keep({ kind: 'Gain CV', title: 'Eight groups', value: num(eightCv(), 3), cv: eightCv(), view: 'eight', state: State.get() }); draw(); }, 'primary')); list.append(box); return; }
    const cvs = runs.filter(r => r.cv != null), top = Math.max(...cvs.map(r => r.cv), .01), base = cvs.at(-1);
    runs.forEach(r => { const row = el('article', 'labRun'), head = el('div', 'labRunHead'), name = el('input', 'labName'); name.value = r.title; name.setAttribute('aria-label', 'Name of this run'); name.addEventListener('change', () => { r.title = name.value.trim() || r.title; name.value = r.title; store.set('runs', runs); }); head.append(name, el('b', '', r.value)); row.append(head); if (r.cv != null) { const bar = el('div', 'labBar'), f = el('i'); f.style.width = 100 * r.cv / top + '%'; bar.append(f); row.append(bar); }
      const w = r.state?.W, bits = r.detail || (w ? [['Counts', Math.exp(Math.abs(w.counts)).toFixed(1) + '×', 0], ['Noise', Math.exp(Math.abs(w.noise)).toFixed(1) + '×', 1], ['Dependence', w.dep.toFixed(2), 2]].map(([n, v, j]) => n + ' ' + (w.on[j] ? v : 'off')).join(' · ') + (Object.values(r.state.pins || {}).some(p => p.length) ? ' · hand-edited' : '') : ''), low = el('div', 'labRunFoot'); low.append(el('small', '', bits + (r.cv != null && base && base !== r ? ` · ${num(r.cv - base.cv, 3, true)} against ${base.title}` : ''))); if (r.view && (r.state || r.sim)) low.append(btn('Open', () => { if (r.state) State.set(r.state); go(r.view, r.sim); })); const x = btn('', () => { row.classList.add('gone'); setTimeout(() => { runs = runs.filter(k => k !== r); store.set('runs', runs); draw(); }, calm ? 0 : 260); }, 'labX'); x.setAttribute('aria-label', 'Delete ' + r.title); x.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>'; low.append(x); row.append(low); list.append(row); });
  }
  return { title: 'Saved runs', enter: draw, frame() {}, rows: () => list.querySelectorAll('.labRun') };
}

/* ---------- the screen ---------- */
const TABS = [['plan', 'Plan', planTool], ['sensitivity', 'Sensitivity', sensTool], ['data', 'Your data', dataTool], ['runs', 'Runs', runsTool]];
function mount(host, { choreo, open }) {
  host.classList.add('deskScreen', 'labScreen'); const grid = host.appendChild(el('div', 'workgrid')), fig = grid.appendChild(el('article', 'sheet figure')), head = fig.appendChild(el('div', 'figurehead')), h = head.appendChild(el('h1')), acts = head.appendChild(el('div', 'figActions')), tabs = fig.appendChild(el('div', 'shorts labTabs')), native = fig.appendChild(el('div', 'labNative scene')), ctrl = grid.appendChild(el('div', 'labCtrl')); h.tabIndex = -1; tabs.setAttribute('role', 'group'); tabs.setAttribute('aria-label', 'Lab tools');
  const save = btn('Save run', () => { keep(tools[tab].run()); }), exp = btn('Export', () => { const t = tools[tab]; exportSheet({ title: t.title, matrix: t.matrix?.(), canvas: t.plot?.c, texts: t.texts?.() }); }); acts.append(save, exp);
  const tools = {}, pages = {}, sides = {}; let tab = TABS.some(t => t[0] === store.get('lab')) ? store.get('lab') : 'plan', on = false, last = 0;
  for (const [k, name] of TABS) { const b = btn(name, () => show(k)); b.dataset.tab = k; tabs.append(b); pages[k] = native.appendChild(el('div', 'labPage')); sides[k] = ctrl.appendChild(el('div')); }
  const build = k => tools[k] ||= TABS.find(t => t[0] === k)[2](pages[k], sides[k], (v, sim) => open(v, sim));
  let rail = null; rail = window.TracePrecision.mount({ choreo, desk: host, figure: fig, controls: ctrl, native, readout: () => tools[tab]?.readout?.() || null, getSource: () => 'lab-' + tab, isActive: () => on });
  ctrl.addEventListener('tb-controls', () => rail?.refresh());
  function show(k, first = false) {
    const names = TABS.map(t => t[0]), dir = names.indexOf(k) < names.indexOf(tab) ? -1 : 1; if (!first && k === tab) return; rail.close(); choreo?.stop('lab'); tab = k; store.set('lab', k); for (const t of names) { pages[t].hidden = sides[t].hidden = t !== k; } build(k); [...tabs.children].forEach(b => b.setAttribute('aria-pressed', String(b.dataset.tab === k))); h.textContent = tools[k].title; save.hidden = !tools[k].run; exp.hidden = !tools[k].plot && !tools[k].matrix; tools[k].enter?.(); rail.refresh(); choreo?.lab(host, dir, first); choreo?.inks?.();
  }
  function tick(now) { if (!on) return; const dt = Math.min(60, now - last); last = now; tools[tab].frame(dt); requestAnimationFrame(tick); }
  return { enter() { if (on) return; on = true; show(tab, true); last = performance.now(); requestAnimationFrame(tick); }, leave() { on = false; rail.close(); }, show: k => show(k), load(k, q) { show(k); const t = tools[k]; k === 'data' ? t.open(q) : t.load(q); rail.refresh(); }, tools, get tab() { return tab; } };
}
window.TraceLab = Object.freeze({ mount, Study, Any, parse, example, code, exportSheet, keep, State, eightCv, runs: () => runs });
})();
