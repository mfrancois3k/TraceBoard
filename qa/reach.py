"""Settings the page found for an answer, put back in with SciPy: [[plan or two-group world, answer shown], ...] on standard input, the misses on standard output."""
import json, math, sys
from plan import BASE, sizes, power
bad = []
def areas(q):
    L = sizes(q); s = 2 if q['kind'] == 'between' else 1; ok = lambda j: power(q, L, j * s)[0] >= q['goal']; hi = 1
    while not ok(hi): hi *= 2
    lo = hi // 2
    while hi - lo > 1:
        m = (lo + hi) // 2
        if ok(m): hi = m
        else: lo = m
    return hi * s
def two(w):  # ten records an area, one shared shock added to every cell of S; gain CV of a round-the-circle average
    r = math.exp(w['counts']); n = [10 / (1 + r), 10 * r / (1 + r)]; v = [math.exp(-w['noise']), math.exp(w['noise'])]; k = .9 * (w['dep'] * (math.sqrt(v[0]) + math.sqrt(v[1])) / 2) ** 2; a, d = v[0] / n[0] + k, v[1] / n[1] + k
    return math.sqrt(((a - d) ** 2 / 4 + k * k) / 2) / ((a + d) / 2)
C = json.load(sys.stdin)
for q, shown in C:
    x = areas({**BASE, **{k: v for k, v in q.items() if v is not None}}) if 'kind' in q else round(two(q), 3)
    if abs(x - shown) > (0 if 'kind' in q else 5e-4): bad.append([q, shown, x])
print(json.dumps({'n': len(C), 'bad': bad}))
