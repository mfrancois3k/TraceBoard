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
  // Intraclass correlation (one-way, group means removed) and the design effect it brings: what most papers report.
  icc(d, e) { const { K, G, n, y, yy } = d; let N = 0, sq = 0, between = 0, all = 0; for (let c = 0; c < K; c++) { let a = 0, s = 0; for (let g = 0; g < G; g++) { const q = c * G + g; a += n[q]; s += y[q] - e.m[g] * n[q]; all += yy[q] - 2 * e.m[g] * y[q] + e.m[g] ** 2 * n[q]; } N += a; sq += a * a; if (a) between += s * s / a; } const msb = between / (K - 1), msw = (all - between) / Math.max(1, N - K - G + 1), n0 = (N - sq / N) / (K - 1), r = (msb - msw) / (msb + (n0 - 1) * msw); return { icc: r, size: N / K, deff: Math.max(1, 1 + (sq / N - 1) * Math.max(0, r)), N }; },
  build({ n, s2, M }, c, h, d) { return M.map((r, i) => Array.from(r, (x, j) => (d ? x : i === j ? 1 : 0) * Math.sqrt((h ? s2[i] * s2[j] : 1) / (c ? n[i] * n[j] : 1)))); },
  versions(e) { return Array.from({ length: 8 }, (_, q) => this.cv(this.build(e, q >> 2 & 1, q >> 1 & 1, q & 1))); }
};

/* ---------- reading a table someone pasted ---------- */
function parse(text) {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/).filter(l => l.trim()); if (lines.length < 3) throw Error('Paste at least a few rows.');
  const sep = ['\t', ';', ','].map(s => [s, lines[0].split(s).length]).sort((a, b) => b[1] - a[1])[0], cut = l => { const out = []; let cell = '', q = false; for (const ch of l) { if (ch === '"') q = !q; else if (ch === sep[0] && !q) { out.push(cell.trim()); cell = ''; } else cell += ch; } out.push(cell.trim()); return out; };
  if (sep[1] < 3) throw Error('It needs three columns: area, group, value.'); const val = s => s === '' || s == null ? NaN : +String(s).replace(/−/g, '-'), rows = lines.map(cut), isHead = rows[0].slice(1).every(c => !Number.isFinite(val(c))) && rows[1].some(c => Number.isFinite(val(c))), head = isHead ? rows.shift().map(s => s.toLowerCase()) : null;
  const find = re => head ? head.findIndex(h => re.test(h)) : -1; let a = find(/^(area|cluster|site|block|clinic|school|batch|subject|participant|id|region|plot|lab)/), g = find(/^(group|arm|treat|condition|dose|level|variety)/), v = find(/^(value|y|outcome|score|response|result|measure|x)$|^(value|outcome|score|response|yield)/), out = [], skipped = 0;
  const wide = rows[0].length > 3 && (g < 0 || v < 0) && rows.every(r => r.slice(1).filter(c => c !== '').every(c => Number.isFinite(val(c))));
  if (wide) { const names = isHead ? cut(lines[0]).slice(1) : rows[0].slice(1).map((_, i) => 'Group ' + (i + 1)); rows.forEach(r => r.slice(1).forEach((c, i) => Number.isFinite(val(c)) ? out.push([r[0], names[i], val(c)]) : skipped++)); }
  else { if (a < 0 || g < 0 || v < 0) { a = 0; g = 1; v = 2; } for (const r of rows) Number.isFinite(val(r[v])) && r[a] && r[g] ? out.push([r[a], r[g], val(r[v])]) : skipped++; }
  const d = Any.pack(out); d.skipped = skipped; if (d.G < 2) throw Error('It needs at least two groups.'); if (d.G > 12) throw Error('It can take up to 12 groups. This has ' + d.G + '.'); if (d.K < 5) throw Error('It needs at least 5 areas. This has ' + d.K + '.');
  for (let i = 0; i < d.G; i++) { let n = 0; for (let c = 0; c < d.K; c++) n += d.n[c * d.G + i]; if (n < 3) throw Error('Group “' + d.groups[i] + '” has too few records.'); } if (Any.estimate(d).s2.some(x => !(x > 1e-12))) throw Error('One group has the same value every time, so its noise is zero.'); return d;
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
function exportSheet({ title, matrix, canvas }) {
  const d = sheet('Export'), tabs = el('div', 'labSeg'), out = el('div', 'labOut'), kinds = [...(matrix || canvas ? ['Picture'] : []), ...(matrix ? ['Python', 'R', 'LaTeX', 'CSV'] : [])]; tabs.setAttribute('role', 'group'); tabs.setAttribute('aria-label', 'Format');
  const pickKind = k => { [...tabs.children].forEach(b => b.setAttribute('aria-pressed', String(b.textContent === k))); out.replaceChildren(); if (k === 'Picture') { const im = new Image(); im.src = picture(matrix, canvas, title); im.alt = title; const a = el('a', 'primary labSave', 'Save picture'); a.href = im.src; a.download = 'traceboard.png'; out.append(im, a, el('p', 'quiet', 'Or press and hold the picture to save it.')); } else { const t = el('textarea'); t.readOnly = true; t.spellcheck = false; t.value = code(k, matrix); t.setAttribute('aria-label', k + ' code'); const b = btn('Copy ' + k, () => copy(t, b), 'primary'); out.append(t, b); } window.TraceChoreo?.list('lab-export', [...out.children]); };
  kinds.forEach(k => tabs.append(btn(k, () => pickKind(k)))); d.append(tabs, out); d.showModal(); pickKind(kinds[0]);
}

/* ---------- 1. plan: how many areas do I need? ---------- */
const KGRID = [8, 10, 13, 16, 20, 25, 32, 40, 50, 63, 80, 100, 126, 160, 200, 250, 320, 400, 500, 630, 800, 1000], MID = Math.log(60);
function planTool(page, ctrl) {
  const P = { dep: .2, goal: .8, rule: 0, m: 40 }, rng = E.makeRng(41), panel = page.appendChild(el('div', 'panel labPanel')), top = panel.appendChild(el('div', 'labAnswer')), big = top.appendChild(el('span', 'labBig')), unit = top.appendChild(el('span', 'labUnit')), sub = panel.appendChild(el('p', 'labSub')), box = panel.appendChild(el('div', 'labPlot'));
  const plot = new Plot(box, { height: w => clamp(w * .62, 250, 400), label: 'Share of simulated studies that find the effect, by number of areas', grab: true }), foot = panel.appendChild(el('p', 'labFoot'));
  let tally, job = null, going = true, total, curve = [0, 2], cov = [[1, 0], [0, 1]], shownFit = [0, 0], turn = 0, state = '';
  const RULES = ['beats the blanks', 'squared ± 1.96 SE', 'gain CV ± 1.96 SE'];
  const depS = slider(ctrl, { name: 'True dependence', min: .08, max: .5, step: .01, value: P.dep, cls: 'dep', show: x => `ICC ${num(x * x / (1 + x * x), 3)}, shock ${num(x, 2)}`, act: x => { P.dep = x; reset(); } }), goalS = slider(ctrl, { name: 'Chance to find it', min: .5, max: .95, step: .05, value: P.goal, show: x => pct(x), act: x => { P.goal = x; } });
  slider(ctrl, { name: 'Records per area', min: 16, max: 200, step: 4, value: P.m, show: whole, act: x => { P.m = x; reset(); } }); pick(ctrl, 'Rule', RULES.map((r, i) => [i, r]), 0, v => { P.rule = v; reset(); });
  const play = button(ctrl, 'Pause', () => { if (doneNow()) reset(); else going = !going; paintPlay(); }); const paintPlay = () => say(play, doneNow() ? 'Start again' : going ? 'Pause' : 'Run');
  function reset() { tally = KGRID.map(() => [0, 0]); total = 0; job = null; turn = 0; going = true; paintPlay(); }
  function fit() {   // logistic in log(areas), with a weak prior so that the first few studies cannot throw it around
    let [a, b] = curve; for (let it = 0; it < 12; it++) { let ga = -a / 16, gb = -(b - 2) / 4, haa = 1 / 16, hab = 0, hbb = 1 / 4; KGRID.forEach((K, i) => { const [h, n] = tally[i]; if (!n) return; const x = Math.log(K) - MID, p = expit(a + b * x), w = n * p * (1 - p), r = h - n * p; ga += r; gb += r * x; haa += w; hab += w * x; hbb += w * x * x; }); const D = haa * hbb - hab * hab, da = (hbb * ga - hab * gb) / D, db = (haa * gb - hab * ga) / D; a += clamp(da, -2, 2); b = Math.max(.15, b + clamp(db, -1, 1)); cov = [[hbb / D, -hab / D], [-hab / D, haa / D]]; if (Math.abs(da) + Math.abs(db) < 1e-6) break; } curve = [a, b];
  }
  const need = () => { const [a, b] = curve, x = (logit(P.goal) - a) / b, v = (cov[0][0] + 2 * x * cov[0][1] + x * x * cov[1][1]) / b / b, s = Math.sqrt(Math.max(v, 0)); return [x - 1.96 * s, x, x + 1.96 * s].map(z => Math.exp(z + MID)); };
  const doneNow = () => { if (!tally || total < 400) return false; const [l, , h] = need(); return total >= 2400 || h / l < 1.22 || l > 1100 || h < 8; };
  function nextK() { const at = total < 12 ? [12, 5, 16, 9][total % 4] : (() => { const k = Math.log(clamp(need()[1], 8, 1000)); let i = 0; KGRID.forEach((q, j) => { if (Math.abs(Math.log(q) - k) < Math.abs(Math.log(KGRID[i]) - k)) i = j; }); return i + [0, -2, 2, -1, 3, -4, 1][turn++ % 7]; })(); return clamp(at, 0, KGRID.length - 1); }
  function* one(i) {
    const w = E.world(0, 0, P.dep); w.m = P.m; const g = E.study(rng, w, KGRID[i], 199, P.rule ? 100 : 0), square = c => c[1] ** 2 - c[0] ** 2; let r, seen = 0, above = 0;
    for (;;) { r = g.next(); if (!P.rule) { const raw = square(r.value.c); for (; seen < r.value.ct.length; seen++) if (square(r.value.ct[seen]) >= raw) above++; if (above > 4) return 0; } if (r.done) break; yield; }
    if (!P.rule) return +((1 + above) / 200 <= .025); const j = E.judge(r.value, 2); return +((P.rule === 1 ? j.squared : j.rooted) === 1);
  }
  dragOn(plot, (x, y) => { P.goal = clamp(Math.round(plot.iy(y) * 20) / 20, .5, .95); goalS.set(P.goal); ctrl.dispatchEvent(new Event('input')); });
  reset(); window.TraceChoreo?.reel(big);
  return {
    title: 'How many areas do I need?', plot, sim: () => ({ total, tally, curve, need: need(), P }), readout: () => ({ name: 'areas', value: big.textContent }),
    run: () => ({ kind: 'Plan', title: `Dependence ${num(P.dep, 2)}, ${pct(P.goal)} chance`, value: big.textContent + ' areas', detail: `${whole(P.m)} records per area · ${RULES[P.rule]} · ${whole(total)} studies simulated` }),
    frame(dt) {
      if (going && !doneNow()) { const end = performance.now() + 10; do { if (!job) { const i = nextK(); job = { i, g: one(i) }; } const r = job.g.next(); if (r.done) { tally[job.i][0] += r.value; tally[job.i][1]++; total++; job = null; if (total < 60 || total % 5 === 0) fit(); if (doneNow()) { paintPlay(); break; } } } while (performance.now() < end); }
      const [lo, k, hi] = need(), few = total < 40, nice = v => v < 100 ? Math.round(v) : v < 300 ? Math.round(v / 5) * 5 : Math.round(v / 10) * 10, out = few ? '…' : k > 1000 ? '1,000+' : k < 8 ? 'under 8' : whole(nice(k)); say(big, out); say(unit, 'areas'); say(sub, few ? 'Running your study again and again' : k > 1000 || k < 8 ? `to find dependence ${num(P.dep, 2)} in ${pct(P.goal)} of studies` : `${whole(nice(lo))} to ${whole(nice(Math.min(hi, 9990)))} is likely · ${whole(nice(k) * P.m)} records in all`); say(foot, `${whole(total)} studies simulated`);
      shownFit = shownFit.map((v, i) => ease(v, curve[i], dt, 260)); const [a, b] = shownFit, p = plot; p.clear(); p.axes(Math.log(7), Math.log(1150), 0, 1.04, [12, 10, 44, 42]); p.yTicks([0, .25, .5, .75, 1].map(v => [v, pct(v)])); p.xTicks([10, 30, 100, 300, 1000].map(v => [Math.log(v), whole(v)]), 'areas in the study');
      const up = [], low = [], mid = []; for (let i = 0; i <= 60; i++) { const X = p.x0 + (p.x1 - p.x0) * i / 60, x = X - MID, s = 1.96 * Math.sqrt(Math.max(0, cov[0][0] + 2 * x * cov[0][1] + x * x * cov[1][1])), eta = a + b * x; mid.push([p.x(X), p.y(expit(eta))]); up.push([p.x(X), p.y(expit(eta + s))]); low.unshift([p.x(X), p.y(expit(eta - s))]); }
      if (!few) { p.area([...up, ...low], fade(color.dep, .16)); p.line(mid, color.dep, 3); }
      KGRID.forEach((K, i) => { const [h, n] = tally[i]; if (!n) return; const [l, u] = wilson(h, n), x = p.x(Math.log(K)), al = clamp(n / 40, .25, 1); p.line([[x, p.y(l)], [x, p.y(u)]], fade(color.ink, .3 * al), 1.5); p.dot(x, p.y(h / n), clamp(1.6 + Math.sqrt(n) * .32, 2, 6.5), fade(color.ink, .35 + .5 * al)); });
      const gy = p.y(P.goal), kx = p.x(Math.log(clamp(k, 7, 1150))), [L, , R, B] = p.box; p.line([[L, gy], [R, gy]], color.ink2, 1.5, [6, 4]); p.text(`${pct(P.goal)} goal`, L + 6, gy - 11, { ink: color.ink, weight: 600, halo: true }); p.dot(R - 8, gy, 7, color.surface, 0, color.ink);
      if (!few && k > 8 && k < 1000) { p.line([[kx, gy], [kx, B]], color.dep, 2); p.dot(kx, gy, 7, color.dep, 3); }
      const s = doneNow() + '' + out; if (s !== state) { state = s; ctrl.dispatchEvent(new Event('input')); }
    }
  };
}

/* ---------- 2. sensitivity: what matters most? ---------- */
const eightWorld = (o = W) => { const line = Array.from({ length: 8 }, (_, g) => g / 7), p = line.map(x => Math.exp(o.counts * x)), sum = p.reduce((a, b) => a + b), s2 = line.map(x => Math.exp(2 * o.noise * x)), tau = o.dep * s2.reduce((a, x) => a + Math.sqrt(x), 0) / 8; return E.truthFrom(p.map(x => 40 * x / sum), s2, tau); };
const eightCv = (o = W) => { const w = eightWorld(o); return E.gainCV(E.build(w.n, w.s2, w.M, ...W.on)); };
function sensTool(page, ctrl) {
  const panel = page.appendChild(el('div', 'panel labPanel')), top = panel.appendChild(el('div', 'labAnswer')), big = top.appendChild(el('span', 'labBig')); top.appendChild(el('span', 'labUnit', 'gain CV')); const sub = panel.appendChild(el('p', 'labSub')), three = panel.appendChild(el('div', 'labThree'));
  sources(ctrl, ['group 1', 'group 8']); const RANGE = [[-Math.log(9), Math.log(9)], [-Math.log(3), Math.log(3)], [0, .6]], plots = SRC.map((name, j) => { const h = three.appendChild(el('div', 'labMini ' + KEY[j])), cap = h.appendChild(el('p', 'labCap')); cap.append(el('b', '', name), el('span')); const pl = new Plot(h.appendChild(el('div')), { height: w => clamp(w * .8, 132, 230), label: `Gain CV as ${name.toLowerCase()} change`, grab: false }); dragOn(pl, x => { W[KEY[j]] = clamp(pl.ix(x), ...RANGE[j]); if (j < 2 && Math.abs(W[KEY[j]]) < .05) W[KEY[j]] = 0; W.on[j] = 1; W.last = j; W.turn++; sets.forEach(s => s.forEach(f => f())); }); sideways(pl); return { pl, note: cap.lastChild, name, h }; });
  let seen = '', data, cur = 0, hi = .5; window.TraceChoreo?.reel(big);
  return {
    title: 'What matters most?', readout: () => ({ name: 'gain CV', value: num(eightCv(), 3) }), run: () => ({ kind: 'Gain CV', title: 'Eight groups', value: num(eightCv(), 3), cv: eightCv(), view: 'eight', state: State.get() }),
    frame(dt) {
      const key = [W.counts, W.noise, W.dep, ...W.on].join(); if (key !== seen) { seen = key; const now = eightCv(); data = { now, curves: KEY.map((k, j) => Array.from({ length: 33 }, (_, i) => { const v = lerp(...RANGE[j], i / 32); return [v, eightCv({ ...W, [k]: v })]; })), push: KEY.map(k => eightCv({ ...W, [k]: W[k] * 1.1 }) - now) }; const best = data.push.reduce((b, v, j) => Math.abs(v) > Math.abs(data.push[b]) ? j : b, 0); say(sub, Math.abs(data.push[best]) < 5e-4 ? 'Nothing moves it here' : `${SRC[best]} ${best === 2 ? 'moves' : best ? 'moves' : 'move'} it most from here`); plots.forEach((p, j) => { say(p.note, Math.abs(data.push[j]) < 5e-4 ? 'no change' : num(data.push[j], 3, true) + ' for 10% more'); p.h.classList.toggle('lead', j === best && Math.abs(data.push[best]) >= 5e-4); }); say(big, num(now, 3)); }
      cur = ease(cur, data.now, dt, 130); hi = ease(hi, Math.max(.3, 1.12 * Math.max(...data.curves.flat().map(q => q[1]))), dt, 220);
      plots.forEach(({ pl: p }, j) => { p.clear(); p.axes(...RANGE[j], 0, hi, [10, 8, 24, 30]); const st = hi > .9 ? .5 : hi > .45 ? .2 : .1; p.yTicks(Array.from({ length: Math.floor(hi / st) + 1 }, (_, i) => [i * st, num(i * st, 1)])); p.xTicks(j === 2 ? [[0, '0'], [.3, '0.3'], [.6, '0.6']] : j ? [[-Math.log(3), '3×'], [0, 'equal'], [Math.log(3), '3×']] : [[-Math.log(9), '9×'], [0, 'equal'], [Math.log(9), '9×']]); const pts = data.curves[j].map(([x, y]) => [p.x(x), p.y(y)]), hue = color[KEY[j]], [L, , R, B] = p.box; p.line([[L, p.y(cur)], [R, p.y(cur)]], color.ink3, 1.25, [5, 4]); p.area([[pts[0][0], B], ...pts, [pts.at(-1)[0], B]], fade(hue, .1)); p.line(pts, hue, 3); const x = p.x(W.on[j] ? W[KEY[j]] : 0); p.line([[x, p.y(cur)], [x, B]], fade(hue, .6), 1.5); p.dot(x, p.y(cur), 8, hue, 3); });
    }
  };
}

/* ---------- 3. your data ---------- */
function dataTool(page, ctrl) {
  const panel = page.appendChild(el('div', 'panel labPanel')), top = panel.appendChild(el('div', 'labAnswer')), big = top.appendChild(el('span', 'labBig')), unit = top.appendChild(el('span', 'labUnit')), sub = panel.appendChild(el('p', 'labSub')), cols = panel.appendChild(el('div', 'labData')), left = cols.appendChild(el('div', 'labGrid')), right = cols.appendChild(el('div', 'labPlot')), plot = new Plot(right, { height: w => clamp(w * .55, 190, 280), label: 'Your study against blanks: the same records with no dependence' }), table = panel.appendChild(el('table', 'labTable')), foot = panel.appendChild(el('p', 'labFoot'));
  let d, e, c, ct, cb, blanks = 199, hand, touch, res, seed = 7, text = '', label = '';
  button(ctrl, 'Open data', () => open()); button(ctrl, 'Use the example', () => { load(example(), 'Made-up example'); toast('Example loaded'); }); pick(ctrl, 'Blanks', [[199, '199'], [999, '999']], 199, v => { blanks = v; again(); }); button(ctrl, 'New blanks', () => { seed++; again(); });
  const P = (i, j) => i * d.G + j - 0, sym = (i, j) => Math.min(i, j) * d.G + Math.max(i, j), square = C => C[1] ** 2 - C[0] ** 2;
  function load(t, name) { const next = parse(t); text = t; label = name; d = next; e = Any.estimate(d); left.replaceChildren(); if (touch) TOUCH.list.splice(TOUCH.list.indexOf(touch), 1); const g = new Grid(left, d.G, { size: d.G > 6 ? 34 : 44, font: d.G > 6 ? 11.5 : 14, bare: d.G > 5 }); g.cells[0].parentElement.style.gridTemplateColumns = `repeat(${d.G}, minmax(0, ${d.G > 6 ? 38 : 52}px))`; g.cells[0].parentElement.style.setProperty('--n', d.G); hand = new Hand(d.G, sym); hand.base = hand.live = flat(e.M);
    touch = touchable(g.cells[0].parentElement, g.cells, d.G, { label: 'M from your data', name: (i, j) => i === j ? d.groups[i] : `${d.groups[i]} with ${d.groups[j]}`, get: (i, j) => hand.live[sym(i, j)], limits: (i, j) => hand.limits(i, j), set: (i, j, v) => { hand.set(i, j, v); judge(); }, has: (i, j) => hand.has(i, j), drop: (i, j) => { hand.drop(i, j); judge(); }, clear: () => { hand.clear(true); judge(); }, answer: () => { judge(); return num(res.full, 3); }, reset: left }); dataTool.grid = g; left.append(el('small', 'labNames', d.groups.join(' · '))); again(); }
  const flat = M => { const S = new Float64Array(d.G * d.G); M.forEach((r, i) => r.forEach((v, j) => { S[i * d.G + j] = v; })); return S; };
  function again() { const rng = E.makeRng(1000 + seed); ct = Array.from({ length: blanks }, () => Any.versions(Any.estimate(Any.blank(rng, d, e.s2)))); cb = []; let guard = 0; while (cb.length < 200 && guard++ < 1200) { const w = new Float64Array(d.K); for (let i = 0; i < d.K; i++) w[rng.below(d.K)]++; const b = Any.estimate(d, w); if (b.s2.every(x => x > 1e-12) && Number.isFinite(b.M[0][0])) cb.push(Any.versions(b)); } judge(); }
  function judge() {
    const S = hand.apply(flat(e.M)), M = Array.from({ length: d.G }, (_, i) => Array.from({ length: d.G }, (_, j) => S[sym(i, j)])); c = Any.versions({ ...e, M }); const raw = square(c), null0 = ct.map(square), above = null0.filter(x => x >= raw).length, p = (1 + above) / (ct.length + 1), extra = c.map((_, q) => ct.reduce((s, t) => s + t[q] ** 2, 0) / ct.length - c[q & 6] ** 2), fixed = c.map((x, q) => Math.sqrt(Math.max(0, x * x - extra[q]))), se = Math.max(E.spread(cb.map(t => t[7] ** 2)), E.spread(ct.map(t => t[7] ** 2))), mid = c[7] ** 2 - extra[7], root = x => Math.sqrt(Math.max(0, x));
    res = { M, raw, null0, above, p, fixed, c, full: c[7], lo: root(mid - 1.96 * se), hi: root(mid + 1.96 * se) }; dirty = true;
    say(big, p <= .025 ? 'Dependent' : 'No sign'); big.classList.toggle('found', p <= .025); say(unit, `p ${p < .001 ? '< 0.001' : '= ' + num(p, 3)}`); say(sub, p <= .025 ? 'Records in the same area move together more than chance allows' : 'Records in the same area look independent');
    const rows = [['Counts', 4], ['Noise', 2], ['Dependence', 1]].map(([n, b]) => [n, res.fixed[b] - res.fixed[0], res.fixed[7] - res.fixed[7 - b]]); table.innerHTML = '<thead><tr><th scope="col">Source</th><th scope="col">alone</th><th scope="col">on top of the others</th></tr></thead>'; const tb = table.appendChild(el('tbody')); rows.forEach(([n, a, b], j) => { const r = tb.appendChild(el('tr')), h = r.appendChild(el('th')); h.scope = 'row'; h.append(el('span', 'key ' + KEY[j]), n); r.append(el('td', '', num(a, 3, true)), el('td', '', num(b, 3, true))); }); const r = tb.appendChild(el('tr', 'sum')), h = r.appendChild(el('th', '', 'Gain CV')); h.scope = 'row'; const td = r.appendChild(el('td', '', `${num(res.fixed[7], 3)}  (${num(res.lo, 2)} to ${num(res.hi, 2)})`)); td.colSpan = 2; const u = Any.icc(d, e); [['ICC', num(u.icc, 3)], ['Design effect', num(u.deff, 2)], ['Records it is worth', `${whole(u.N / u.deff)} of ${whole(u.N)}`]].forEach(([a, b]) => { const q = tb.appendChild(el('tr')), t = q.appendChild(el('th', '', a)); t.scope = 'row'; const v = q.appendChild(el('td', '', b)); v.colSpan = 2; });
    say(foot, `${label} · ${whole(d.records)} records · ${d.K} areas · ${d.G} groups${d.skipped ? ` · ${d.skipped} rows skipped` : ''}`);
  }
  let dirty = true, last = '';
  function open() { const s = sheet('Your data'), t = el('textarea'), err = el('p', 'labErr'), file = el('input'); s.append(el('p', 'quiet', 'One row per record: area, group, value. Or one row per area with a column for each group. It stays on this device.')); t.placeholder = 'area,group,value\n1,A,10.2\n1,B,9.7\n2,A,11.0'; t.spellcheck = false; t.setAttribute('aria-label', 'Your data'); if (label === 'Your data') t.value = text; err.setAttribute('role', 'alert'); file.type = 'file'; file.accept = '.csv,.tsv,.txt,text/csv,text/plain'; file.setAttribute('aria-label', 'Choose a file'); file.addEventListener('change', async () => { if (file.files[0]) t.value = await file.files[0].text(); }); const row = el('div', 'labRow'); row.append(file, btn('Analyse', () => { try { load(t.value, 'Your data'); s.close(); toast('Analysed on this device'); } catch (x) { err.textContent = x.message; t.setAttribute('aria-invalid', 'true'); } }, 'primary')); s.append(t, err, row); s.showModal(); t.focus(); }
  load(example(), 'Made-up example');
  return {
    title: 'Is my data dependent?', load, result: () => ({ ...res, e, d }), readout: () => ({ name: 'gain CV', value: num(res.full, 3) }), matrix: () => ({ name: 'M from ' + label.toLowerCase(), rows: res.M, cv: Any.cv(res.M) }), run: () => ({ kind: 'Data', title: label, value: `p ${res.p < .001 ? '< 0.001' : '= ' + num(res.p, 3)}`, detail: `gain CV ${num(res.fixed[7], 3)} · ${d.K} areas · ${d.G} groups` }),
    frame() {
      const key = [plot.fresh, redraw, dirty, hand.key].join(); if (key === last && !dirty) return; last = key; dirty = false; dataTool.grid.set((i, j) => res.M[i][j], (x, i, j) => toneError(x - (i === j ? 1 : 0), .8));
      const p = plot, all0 = res.null0, max = Math.max(res.raw, ...all0) * 1.12, min = Math.min(0, ...all0), bins = 28, count = new Array(bins).fill(0); for (const v of all0) count[clamp(Math.floor((v - min) / (max - min) * bins), 0, bins - 1)]++; p.clear(); p.axes(min, max, 0, Math.max(...count) * 1.3, [18, 10, 40, 10]); const [L, , R, B] = p.box, w = (R - L) / bins; count.forEach((n, i) => { if (!n) return; const past = min + (i + .5) / bins * (max - min) >= res.raw; p.g.fillStyle = past ? color.ink : fade(color.ink, .28); p.g.fillRect(L + i * w + 1, p.y(n), w - 2, B - p.y(n)); }); p.line([[L, B], [R, B]], color.line2, 1); const x = p.x(res.raw); p.line([[x, 24], [x, B]], color.dep, 3); p.text('your data', clamp(x, L + 34, R - 34), 12, { at: 'center', ink: color.ink, weight: 600, halo: true }); p.text(`${res.above} of ${ct.length} blanks reach it`, (L + R) / 2, B + 22, { at: 'center' });
    }
  };
}

/* ---------- 4. runs: keep and compare ---------- */
const State = {
  get() { return { W: { counts: W.counts, noise: W.noise, dep: W.dep, on: [...W.on] }, pins: Object.fromEntries(Object.entries(HANDS).map(([k, h]) => [k, h.on ? [...h.pins] : []])) }; },
  set(s) { setWorld({ ...s.W, on: [...s.W.on] }); for (const [k, h] of Object.entries(HANDS)) { h.clear(true); for (const [p, v] of s.pins?.[k] || []) h.pins.set(p, v); h.turn++; } TOUCH.list.forEach(t => t.mark()); }
};
let runs = store.get('runs', []); const keep = r => { runs.unshift({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 5), at: Date.now(), ...r }); runs = runs.slice(0, 40); store.set('runs', runs); toast('Saved to Runs'); };
function runsTool(page, ctrl, go) {
  const panel = page.appendChild(el('div', 'panel labPanel labRuns')), list = panel.appendChild(el('div', 'labList')); let was = null;
  button(ctrl, 'Copy as CSV', () => { const s = sheet('Runs as CSV'), t = el('textarea'), q = x => '"' + String(x ?? '').replace(/"/g, '""') + '"'; t.readOnly = true; t.value = 'saved,kind,name,result,detail,counts,noise,dependence\n' + runs.map(r => [new Date(r.at).toISOString(), r.kind, r.title, r.value, r.detail, ...(r.state ? [Math.exp(r.state.W.counts).toFixed(3), Math.exp(r.state.W.noise).toFixed(3), r.state.W.dep.toFixed(3)] : ['', '', ''])].map(q).join()).join('\n'); const b = btn('Copy CSV', () => copy(t, b), 'primary'); s.append(t, b); s.showModal(); }); button(ctrl, 'Clear all runs', () => { was = runs; runs = []; store.set('runs', runs); draw(); });
  function draw() {
    list.replaceChildren(); if (!runs.length) { const box = el('div', 'labEmpty'); box.append(el('p', '', was?.length ? 'All runs cleared.' : 'No runs saved yet.'), was?.length ? btn('Bring them back', () => { runs = was; was = null; store.set('runs', runs); draw(); }, 'primary') : btn('Save the current model', () => { keep({ kind: 'Gain CV', title: 'Eight groups', value: num(eightCv(), 3), cv: eightCv(), view: 'eight', state: State.get() }); draw(); }, 'primary')); list.append(box); return; }
    const cvs = runs.filter(r => r.cv != null), top = Math.max(...cvs.map(r => r.cv), .01), base = cvs.at(-1);
    runs.forEach(r => { const row = el('article', 'labRun'), head = el('div', 'labRunHead'), name = el('input', 'labName'); name.value = r.title; name.setAttribute('aria-label', 'Name of this run'); name.addEventListener('change', () => { r.title = name.value.trim() || r.title; name.value = r.title; store.set('runs', runs); }); head.append(name, el('b', '', r.value)); row.append(head); if (r.cv != null) { const bar = el('div', 'labBar'), f = el('i'); f.style.width = 100 * r.cv / top + '%'; bar.append(f); row.append(bar); }
      const w = r.state?.W, bits = r.detail || (w ? [['Counts', Math.exp(Math.abs(w.counts)).toFixed(1) + '×', 0], ['Noise', Math.exp(Math.abs(w.noise)).toFixed(1) + '×', 1], ['Dependence', w.dep.toFixed(2), 2]].map(([n, v, j]) => n + ' ' + (w.on[j] ? v : 'off')).join(' · ') + (Object.values(r.state.pins || {}).some(p => p.length) ? ' · hand-edited' : '') : ''), low = el('div', 'labRunFoot'); low.append(el('small', '', bits + (r.cv != null && base && base !== r ? ` · ${num(r.cv - base.cv, 3, true)} against ${base.title}` : ''))); if (r.state) low.append(btn('Open', () => { State.set(r.state); go(r.view); })); const x = btn('', () => { row.classList.add('gone'); setTimeout(() => { runs = runs.filter(k => k !== r); store.set('runs', runs); draw(); }, calm ? 0 : 260); }, 'labX'); x.setAttribute('aria-label', 'Delete ' + r.title); x.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>'; low.append(x); row.append(low); list.append(row); });
  }
  return { title: 'Saved runs', enter: draw, frame() {}, rows: () => list.querySelectorAll('.labRun') };
}

/* ---------- the screen ---------- */
const TABS = [['plan', 'Plan', planTool], ['sensitivity', 'Sensitivity', sensTool], ['data', 'Your data', dataTool], ['runs', 'Runs', runsTool]];
function mount(host, { choreo, open }) {
  host.classList.add('deskScreen', 'labScreen'); const grid = host.appendChild(el('div', 'workgrid')), fig = grid.appendChild(el('article', 'sheet figure')), head = fig.appendChild(el('div', 'figurehead')), h = head.appendChild(el('h1')), acts = head.appendChild(el('div', 'figActions')), tabs = fig.appendChild(el('div', 'shorts labTabs')), native = fig.appendChild(el('div', 'labNative scene')), ctrl = grid.appendChild(el('div', 'labCtrl')); h.tabIndex = -1; tabs.setAttribute('role', 'group'); tabs.setAttribute('aria-label', 'Lab tools');
  const save = btn('Save run', () => { keep(tools[tab].run()); }), exp = btn('Export', () => { const t = tools[tab]; exportSheet({ title: t.title, matrix: t.matrix?.(), canvas: t.plot?.c }); }); acts.append(save, exp);
  const tools = {}, pages = {}, sides = {}; let tab = TABS.some(t => t[0] === store.get('lab')) ? store.get('lab') : 'plan', on = false, last = 0;
  for (const [k, name] of TABS) { const b = btn(name, () => show(k)); b.dataset.tab = k; tabs.append(b); pages[k] = native.appendChild(el('div', 'labPage')); sides[k] = ctrl.appendChild(el('div')); }
  const build = k => tools[k] ||= TABS.find(t => t[0] === k)[2](pages[k], sides[k], v => open(v));
  const rail = window.TracePrecision.mount({ choreo, desk: host, figure: fig, controls: ctrl, native, readout: () => tools[tab]?.readout?.() || null, getSource: () => 'lab-' + tab, isActive: () => on });
  function show(k, first = false) {
    const names = TABS.map(t => t[0]), dir = names.indexOf(k) < names.indexOf(tab) ? -1 : 1; if (!first && k === tab) return; rail.close(); tab = k; store.set('lab', k); for (const t of names) { pages[t].hidden = sides[t].hidden = t !== k; } build(k); [...tabs.children].forEach(b => b.setAttribute('aria-pressed', String(b.dataset.tab === k))); h.textContent = tools[k].title; save.hidden = !tools[k].run; exp.hidden = !tools[k].plot && !tools[k].matrix; tools[k].enter?.(); rail.refresh(); choreo?.lab(host, dir, first); choreo?.inks?.();
  }
  function tick(now) { if (!on) return; const dt = Math.min(60, now - last); last = now; tools[tab].frame(dt); requestAnimationFrame(tick); }
  return { enter() { on = true; show(tab, true); last = performance.now(); requestAnimationFrame(tick); }, leave() { on = false; rail.close(); }, show: k => show(k), tools, get tab() { return tab; } };
}
window.TraceLab = Object.freeze({ mount, Any, parse, example, code, exportSheet, keep, State, eightCv, runs: () => runs });
})();
