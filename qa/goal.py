"""Checks the page's goal seeking with SciPy. Reads cases (simulation, settings, control, goal, digit shown, setting found,
met or not, setting before), works out every answer again from its own formulas and finds the roots with brentq."""
import json, math, sys
import numpy as np
from scipy import stats, optimize, integrate, special

def groups(p):
    d, goal, al = p['d'], p['g'], float(p['alpha'])
    def power(n):
        v = 2 * n - 2; c = stats.t.ppf(1 - al / 2, v); m = d * math.sqrt(n / 2)
        return stats.nct.sf(c, v, m) + stats.nct.cdf(-c, v, m)
    lo, hi = 1, 2
    while power(hi) < goal: lo, hi = hi, hi * 2
    while hi - lo > 1:
        m = (lo + hi) // 2
        if power(m) >= goal: hi = m
        else: lo = m
    return hi
def pvalue(p):
    f = stats.norm if p['dist'] == 'z' else stats.t(p['v']); t = p['t']
    return 2 * f.sf(abs(t)) if p['side'] == 'both' else f.sf(t) if p['side'] == 'up' else f.cdf(t)
def distributions(p):
    a, b = sorted(float(p[k]) for k in ('lo', 'hi')); f = p['fam']
    if f in ('binom', 'pois'):
        a, b = math.ceil(a - 1e-9), math.floor(b + 1e-9); D = stats.binom(p['n'], p['pr']) if f == 'binom' else stats.poisson(p['mu2']); return 100 * max(0, D.cdf(b) - D.cdf(a - 1))
    D = {'normal': stats.norm(p['mu'], p['sd']), 't': stats.t(p['df']), 'chi2': stats.chi2(p['df'])}[f]; return 100 * (D.cdf(b) - D.cdf(a))
def epidemic(p):
    r, v = p['r'], p['v']; s0 = .999 - v; g = 1 / p['d']
    s = integrate.solve_ivp(lambda t, y: [-r * g * y[0] * y[1], (r * y[0] - 1) * g * y[1]], (0, 200), [s0, .001], rtol=1e-9, atol=1e-13, max_step=2)
    if s.y[1, -1] == s.y[1].max(): return 100 * s.y[1, -1]
    return 100 * (1 - v - (1 + math.log(r * s0)) / r if r * s0 > 1 else .001)
def predators(p):
    a, b, c = p['a'], p['b'], p['c']; x0, y0 = p['o']; f = lambda t, q: [a - b * math.exp(q[1]), .5 * b * math.exp(q[0]) - c]
    U, V = math.log(2 * c / b), math.log(a / b); z = [math.log(x0), math.log(y0)]; A, B = z[0] - U, z[1] - V
    ev = lambda t, q: A * (q[1] - V) - B * (q[0] - U) if t > 0 else -1e-9
    ev.direction = 0; s = integrate.solve_ivp(f, (0, 400), z, events=ev, rtol=1e-9, atol=1e-11)
    for t, q in zip(s.t_events[0], s.y_events[0]):
        if t > 1e-3 and A * (q[0] - U) + B * (q[1] - V) > 0: return t
    return float('nan')
def dose(p):
    ke = math.log(2) / p['h']; ka = 1.1; e = p['e']; f = lambda t: p['D'] * ka / 40 / (ka - ke) * (np.exp(-ke * t) / (1 - math.exp(-ke * e)) - np.exp(-ka * t) / (1 - math.exp(-ka * e)))
    if str(p['skip']) == '0': return f(np.linspace(0, e, 241)).max()
    def c(t, skip):
        o = 0
        for k in range(int(t // e) + 1):
            if not (skip and k == 4): u = t - k * e; o += np.exp(-ke * u) - np.exp(-ka * u)
        return o * p['D'] * ka / 40 / (ka - ke)
    return min(c(t, True) for t in np.linspace(5 * e, 6 * e, 241))
def throw(p):
    r = math.radians(p['a']); c = p['c']; hit = lambda t, q: q[1] if t > 1e-9 else 1; hit.terminal = True; hit.direction = -1
    s = integrate.solve_ivp(lambda t, q: [q[2], q[3], -c * math.hypot(q[2], q[3]) * q[2], -9.81 - c * math.hypot(q[2], q[3]) * q[3]], (0, 40), [0, 0, p['v'] * math.cos(r), p['v'] * math.sin(r)], events=hit, rtol=1e-10, atol=1e-10); return s.y_events[0][0][0]
def fourier(p):
    x = (np.arange(4000) + .5) / 4000; w = p['w']; n = int(p['n']); u = x % 1
    goal = np.where(u < .5, 1, -1) if w == 'sq' else 2 * ((u + .5) % 1) - 1 if w == 'saw' else np.where(u < .25, 4 * u, np.where(u < .75, 2 - 4 * u, 4 * u - 4)); y = 0
    for i in range(1, n + 1):
        k = i if w == 'saw' else 2 * i - 1; s = 1 if i % 2 else -1; y = y + (4 / math.pi / k if w == 'sq' else 2 / math.pi / k * s if w == 'saw' else 8 / math.pi**2 / k**2 * s) * np.sin(2 * math.pi * k * x)
    return 100 * math.sqrt(((goal - y)**2).sum() / (goal**2).sum())
def taylor(p):
    from decimal import Decimal as D, getcontext; getcontext().prec = 60; f = p['f']; lo, hi = {'sin': (-10, 10), 'cos': (-10, 10), 'exp': (-5, 4), 'ln': (-.95, 2.5)}[f]; x = D(float(min(hi, max(lo, p['x'])))); s = full = D(0); term = D(1)
    if f == 'ln': full = (1 + x).ln()
    for k in range(120 if f != 'ln' else int(p['n']) + 1):
        if f == 'ln': c = x**k * (-1)**(k + 1) / k if k else D(0)
        else: term = term * x / k if k else term; c = term if f == 'exp' else D(0) if k % 2 == (f == 'sin' and 0 or 1) and f == 'cos' or k % 2 == 0 and f == 'sin' else term * (-1)**(k // 2)
        if k <= p['n']: s += c
        if f != 'ln': full += c
    return float(abs(s - full))
def saving(p):
    i = p['r'] / 12; n = 12 * p['y']; return p['s0'] * (1 + i)**n + p['m'] * (n if i < 1e-9 else math.expm1(n * math.log1p(i)) / i)
def queue(p):
    a = p['l'] * p['m'] / 60; c = int(p['c'])
    if a / c >= 1 - 1e-9: return float('nan')
    t = a**c / math.factorial(c) / (1 - a / c); return t / (sum(a**k / math.factorial(k) for k in range(c)) + t) * p['m'] / (c - a)
def birthday(p): return 100 * -math.expm1(sum(math.log1p(-i / p['d']) if i < p['d'] else -math.inf for i in range(1, int(p['n']))))
ANS = dict(groups=groups, pvalue=pvalue, distributions=distributions, epidemic=epidemic, predators=predators, dose=dose, throw=throw, fourier=fourier, taylor=taylor, saving=saving, queue=queue, birthday=birthday,
    belief=lambda p: 100 * (p['a'] + p['k']) / (p['a'] + p['k'] + p['b'] + p['m']), manytests=lambda p: 100 * -math.expm1(p['m'] * math.log1p(-(p['a'] / p['m'] if p['fix'] == 'bon' else p['a']))),
    enzyme=lambda p: p['V'] * p['S'] / (p['K'] * (1 + p['I']) + p['S']), spring=lambda p: p['c'] / 2 / math.sqrt(p['k'] * p['m']), orbit=lambda p: abs(p['v']**2 - 1),
    equation=lambda p: p['a'] * math.sin(p['b'] * p['X']) + p['c'] * p['X'], matrix=lambda p: abs(p['a'] * p['d'] - p['b'] * p['c']), prices=lambda p: 100 * stats.norm.cdf(-(p['mu'] - p['sd']**2 / 2) * math.sqrt(p['y']) / p['sd']))
SLOW = {'predators', 'throw', 'epidemic', 'groups', 'dose', 'taylor'}
bad, n, roots, missed, worst = [], 0, 0, 0, 0
for q in json.load(open(sys.argv[1])):
    n += 1; F = lambda x: ANS[q['id']]({**q['p'], q['k']: x}); g, u, x, now = q['goal'], q['unit'], q['x'], q['now']; y = F(x); tag = f"{q['id']} {q['k']} goal {g:g}: {x!r} gives {y:g}"
    grid = [round(v) for v in np.linspace(q['lo'], q['hi'], int(min(q['hi'] - q['lo'], 400)) + 1)] if q['count'] else list(np.linspace(q['lo'], q['hi'], 16 if q['id'] == 'groups' else 40 if q['id'] in SLOW else 400)); Y = [F(v) for v in grid]
    if q['met']:
        if not abs(y - g) <= .5 * u: bad.append(tag + ' (missed)'); continue
        worst = max(worst, abs(y - g) / u); near = abs(x - now)
        for (a, ya), (b, yb) in zip(zip(grid, Y), list(zip(grid, Y))[1:]):  # is there a root closer to where the control was?
            if q['count']: 
                if abs(ya - g) <= .4 * min(u, abs(g) / 100 or u) and abs(a - now) < near - 1e-9: bad.append(tag + f' (nearer: {a})'); break
            elif math.isfinite(ya) and math.isfinite(yb) and (ya - g) * (yb - g) < 0:
                r = optimize.brentq(lambda v: F(v) - g, a, b, xtol=1e-13)
                if abs(F(r) - g) > .5 * u: continue
                roots += 1
                if abs(r - now) < near - 1e-6 - .02 * (q['hi'] - q['lo']) / 6 and abs(F((r + x) / 2) - g) > .5 * u: bad.append(tag + f' (nearer: {r:g})'); break
    else:
        missed += 1; best = min(abs(v - g) for v in Y if math.isfinite(v))
        if abs(y - g) > best * (1 + 1e-6) + 1e-9 * abs(g): bad.append(tag + f' (closest is off by {best:g})')
        for (ya, yb) in zip(Y, Y[1:]):
            if not q['count'] and q['id'] != 'groups' and math.isfinite(ya) and math.isfinite(yb) and (ya - g) * (yb - g) < 0: bad.append(tag + ' (it was within reach)'); break
print(json.dumps(dict(n=n, roots=roots, unreachable=missed, worst=round(worst, 3), bad=bad)))
