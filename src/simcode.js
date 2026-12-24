/* Every simulation as a short Python script: same settings, same headline number, worked out again from scratch.
   TraceCode.python(sim) returns the script. The first line it prints starts with the number on the screen. */
(() => {
'use strict';
const num = window.TraceSims.fn.num;
const list = a => '[' + a.map(x => String(+x)).join(', ') + ']', wrap = (a, per, pad = '    ') => { const o = []; for (let i = 0; i < a.length; i += per) o.push(pad + a.slice(i, i + per).join(', ') + ','); return o.join('\n'); };
// A number the page writes with d meaningful digits, as a Python expression that prints it the same way.
const digits = (x, value, d) => { const a = Math.abs(value), more = a >= 1000 ? d - 1 - Math.floor(Math.log10(a)) : 0; return !Number.isFinite(value) || (a && (a < 1e-3 || a >= (d > 4 && more > -2 ? 1e9 : 1e6))) ? `f"{${x}:.${Math.max(2, d - 1)}e}"` : a >= 1000 ? more > 0 ? `f"{${x}:,.${more}f}"` : `whole(${x})` : `show(${x}, ${a ? Math.max(0, d - 1 - Math.floor(Math.log10(a))) : 0})`; };
// A share in percent, with the decimals now on the page, or more of them where the page only says "<0.1%".
const places = seen => (seen.match(/\.(\d+)/) || ['', ''])[1].length, percent = (x, seen) => /^[<>]/.test(seen) ? `f"{100 * ${x}:.6f}"` : `show(100 * ${x}, ${places(seen)})`;

/* ---------- typed equations ---------- */
/* The page has already read the text into a tree of known operations, and only that tree is written out, so nothing typed reaches the script. */
const FN = { asin: 'arcsin', acos: 'arccos', atan: 'arctan', asinh: 'arcsinh', acosh: 'arccosh', atanh: 'arctanh', ln: 'log', atan2: 'arctan2' }, LEVEL = { '+': 1, '-': 1, '*': 2, '/': 2, neg: 3, '^': 4 };
const fixed = q => q.t[0] === 'n' || (q.t[0] === 'v' ? q.t[1] === 'pi' || q.t[1] === 'e' : q.t.slice(1).every(k => typeof k === 'string' || fixed(k)));
function write(q) { // Python text for a tree, with only the brackets it needs
  const t = q.t, k = t[0], put = (r, least) => (LEVEL[r.t[0]] || 9) < least ? `(${write(r)})` : write(r);
  if (fixed(q)) { const v = q({}); if (!Number.isFinite(v) || Math.abs(v) > 1e15) return Number.isNaN(v) ? 'np.nan' : v === Infinity ? 'np.inf' : v === -Infinity ? '(-np.inf)' : v < 0 ? `(${v.toExponential()})` : v.toExponential(); }
  if (k === 'n') return String(t[1]); if (k === 'v') return t[1] === 'pi' || t[1] === 'e' ? 'np.' + t[1] : t[1];
  if (k === 'f') { const f = t[1], a = t.slice(2).map(write); return f === 'max' || f === 'min' ? a.reduce((x, y) => `np.${f}imum(${x}, ${y})`) : f === 'hypot' ? a.reduce((x, y) => `np.hypot(${x}, ${y})`) : f === 'step' ? `np.heaviside(${a[0]}, 1)` : f === 'round' ? `np.floor(${a[0]} + 0.5)` : f === 'erf' ? `erf(${a[0]})` : f === 'factorial' ? `gamma(${a[0]} + 1)` : `np.${FN[f] || f}(${a.join(', ')})`; }
  return k === 'neg' ? '-' + put(t[1], 3) : k === '^' ? `${put(t[1], 5)} ** ${put(t[2], 3)}` : `${put(t[1], LEVEL[k])} ${k} ${put(t[2], LEVEL[k] + 1)}`;
}
const typed = f => write(f.tree), special = t => { const k = ['erf', 'gamma'].filter(q => new RegExp(`\\b${q}\\(`).test(t)); return k.length ? `from scipy.special import ${k.join(', ')}\n` : ''; };

/* ---------- pieces shared by several scripts ---------- */
const SHOW = `def show(x, places):
    """Fixed decimals, rounded as on the page: rounding dust dropped, then halves go up."""
    return str(Decimal(f"{x:.13e}").quantize(Decimal(1).scaleb(-places), ROUND_HALF_UP) + 0)
`, WHOLE = `

def whole(x):
    return f"{int(show(x, 0)):,}"
`, SIG = `

def sig(x, digits):
    """This many meaningful digits, rounded the same way."""
    size = Decimal(f"{x:.13e}").adjusted() if x else 0
    return show(x, max(0, digits - 1 - size)) if -4 < size < 6 else f"{x:.2e}"
`;
const UNIFORMS = `def uniforms(seed):
    """The random numbers Traceboard uses (the sfc32 generator), so this repeats the run on the page."""
    a, b, c, d, mask = seed, 0x9E3779B9, 0x243F6A88, 1, 0xFFFFFFFF
    for i in itertools.count():
        t = (a + b + d) & mask
        a, b, c, d = b ^ (b >> 9), (c + (c << 3)) & mask, (((c << 21) | (c >> 11)) + t) & mask, (d + 1) & mask
        if i >= 16:
            yield (t + 0.5) / 2**32
`, NORMALS = `

def normals(u):
    """Standard normal numbers, two from each pair of uniform ones (Box-Muller)."""
    for p, q in zip(u, u):
        r = math.sqrt(-2 * math.log(p))
        yield r * math.cos(2 * math.pi * q)
        yield r * math.sin(2 * math.pi * q)
`;

/* ---------- one entry for each simulation: s is the running simulation, p its settings ---------- */
const PY = {
  averages: (s, p) => `import itertools
import math
import statistics

people, studies, seed = ${p.n}, ${Math.max(2, s.c)}, ${s.seed}

${UNIFORMS}${p.src === 'two' ? NORMALS : ''}
u = uniforms(seed)
${p.src === 'two' ? 'z = normals(u)\n' : ''}
def person():
    return ${{ flat: 'next(u)', skew: '-math.log(next(u))', two: '(0 if next(u) < 0.5 else 1) + 0.1 * next(z)' }[p.src]}

averages = [sum(person() for _ in range(people)) / people for _ in range(studies)]
theory = ${{ flat: 'math.sqrt(1 / 12)', skew: '1', two: 'math.sqrt(0.26)' }[p.src]} / math.sqrt(people)
print(f"{show(statistics.stdev(averages), 3)} spread of the averages")
print(f"{show(theory, 3)} in theory")
`,
  intervals: (s, p) => `import itertools
import math

import numpy as np
from scipy import stats

people, confidence, studies, seed = ${p.n}, ${p.lev}, ${Math.max(1, s.c)}, ${s.seed}

${UNIFORMS}${NORMALS}
x = np.fromiter(normals(uniforms(seed)), float, studies * people).reshape(studies, people)  # one study a row, the truth is 0
half = stats.t.ppf(0.5 + confidence / 2, people - 1) * x.std(axis=1, ddof=1) / math.sqrt(people)
share = np.mean(abs(x.mean(axis=1)) <= half)
print(${percent('share', s.answer()[0])} + f"% of {studies:,} intervals caught the truth")
print(f"{show(100 * confidence, 0)}% promised, give or take {show(196 * math.sqrt(confidence * (1 - confidence) / studies), 1)} points in a run this long")
`,
  bestline: s => `import numpy as np
from scipy import stats

# The points on the chart, moved ones included
x, y = np.array([
${wrap(s.pts.map(q => list(q)), 2)}
]).T

if np.ptp(x) < 1e-9:
    print("No slope: every point has the same x")
    raise SystemExit
fit = stats.linregress(x, y)
half = stats.t.ppf(0.975, len(x) - 2) * fit.stderr
print(show(fit.slope, 2), "slope")
print(f"95% interval {show(fit.slope - half, 2)} to {show(fit.slope + half, 2)}, R squared {show(fit.rvalue**2, 2)}, p {sig(fit.pvalue, 3)}")
`,
  pvalue: (s, p) => `from scipy import stats

${p.dist === 'z' ? `z = ${p.t}
p = ${{ both: '2 * stats.norm.sf(abs(z))  # both sides', up: 'stats.norm.sf(z)  # above z', down: 'stats.norm.cdf(z)  # below z' }[p.side]}` : `t, df = ${p.t}, ${p.v}
p = ${{ both: '2 * stats.t.sf(abs(t), df)  # both sides', up: 'stats.t.sf(t, df)  # above t', down: 'stats.t.cdf(t, df)  # below t' }[p.side]}`}
print(${s.d.value(s) < 1e-4 ? 'f"{p:.2e}"' : 'show(p, 4)'}, "p value")
`,
  belief: (s, p) => `from scipy import stats

successes, failures = ${p.k}, ${p.m}
prior_successes, prior_failures = ${p.a}, ${p.b}

after = stats.beta(prior_successes + successes, prior_failures + failures)
low, high = after.ppf([0.025, 0.975])
print(show(100 * after.mean(), 1) + "% success rate")
print(f"95% likely between {show(100 * low, 1)}% and {show(100 * high, 1)}%")
`,
  bootstrap(s, p) {
    const r = Array.from(s.res || []).sort((a, b) => a - b), at = u => num(r[Math.min(r.length - 1, Math.floor(u * r.length))], 2), plain = r.length > 0 && s.answer()[0] === `${at(.025)} to ${at(.975)}`;
    return `import numpy as np
from scipy import stats

sample = np.array([
${wrap(s.x.map(String), 4)}
])
measure = np.${p.stat}
resamples = ${Math.max(1000, r.length || 8000)}

def interval(method, seed):
    result = stats.bootstrap((sample,), measure, n_resamples=resamples, confidence_level=0.95,
                             method=method, random_state=np.random.default_rng(seed))
    return result.confidence_interval

# Resampling is random, so a second run moves the ends a little: 20 seeds show how much.
for method in ${plain ? '"percentile", "BCa"' : '"BCa", "percentile"'}:  # the page uses the first
    ends = np.array([interval(method, ${s.seed} + k) for k in range(20)])
    low, high = ends.mean(axis=0)
    error = ends.std(axis=0, ddof=1)
    print(f"{low:.2f} to {high:.2f}, 95% for the ${p.stat} ({method}), one run varies by {error[0]:.3f} and {error[1]:.3f}")
print("${s.answer()[0]} on the page, from one run")
print(f"{show(measure(sample), 2)} is the sample's own ${p.stat}")
`; },
  groups: (s, p) => `import math
from bisect import bisect_left
from scipy import stats

difference, goal, alpha = ${p.d}, ${p.g}, ${p.alpha}

def power(n):
    """Chance that a two-sided t test with n people in each group finds the difference."""
    df, shift = 2 * n - 2, difference * math.sqrt(n / 2)
    cut = stats.t.ppf(1 - alpha / 2, df)
    return stats.nct.sf(cut, df, shift) + stats.nct.cdf(-cut, df, shift)

n = 2 + bisect_left(range(2, 200_000), goal, key=power)
print(f"{n:,} in each group")
print(f"finds it {show(100 * power(n), 1)}% of the time")
`,
  manytests: (s, p) => `tests, cutoff = ${p.m}, ${p.a}
each = ${p.fix === 'bon' ? 'cutoff / tests  # Bonferroni' : 'cutoff  # no correction'}

none = 1.0
for _ in range(tests):  # every test has to stay quiet
    none *= 1 - each
print(${percent('(1 - none)', s.answer()[0])} + "% chance of a false alarm")
print(f"expect {sig(tests * each, 2)} false when nothing is real")
`,
  distributions(s, p) { const [a, b] = s.d.ends(s), F = { normal: `norm(${p.mu}, ${p.sd})`, t: `t(${p.df})`, chi2: `chi2(${p.df})`, binom: `binom(${p.n}, ${p.pr})`, pois: `poisson(${p.mu2})` }[p.fam], n = p.fam === 'binom' || p.fam === 'pois';
    return `from scipy import stats

dist = stats.${F}
low, high = ${[a, b].map(v => Number.isFinite(v) ? v : `float("${v < 0 ? '-' : ''}inf")`).join(', ')}${n ? '  # both included' : ''}
inside = dist.cdf(high) - dist.cdf(low${n ? ' - 1' : ''})
print(${percent('inside', s.answer()[0])} + "% inside")
`; },
  walk: (s, p) => `import itertools
import math
import statistics

step, drift, steps, seed = ${p.step}, ${p.mu}, ${Math.floor(s.n)}, ${s.seed}

${UNIFORMS}${NORMALS}
z = normals(uniforms(seed))
ends = []
for _ in range(1000):
    path = [next(z) for _ in range(200)]  # each walker's 200 steps are drawn at the start
    ends.append(drift * steps + step * sum(path[:steps]))
print(f"{show(statistics.stdev(ends), 1)} spread after {steps} steps")
print(f"{show(step * math.sqrt(steps), 1)} in theory")
`,
  montecarlo: s => `import itertools
import math

darts, seed = ${Math.max(1, s.c)}, ${s.seed}

${UNIFORMS}
u = uniforms(seed)
inside = sum(x * x + y * y <= 1 for x, y in itertools.islice(zip(u, u), darts))
share = inside / darts
print(show(4 * share, 4), "is this estimate of pi")
print(f"give or take {1.96 * 4 * math.sqrt(share * (1 - share) / darts):.2g}, from {darts:,} darts")
`,
  birthday: (s, p) => `def match(people, days):
    """Chance that at least two people share a birthday."""
    different = 1.0
    for taken in range(people):
        different *= max(0, days - taken) / days
    return 1 - different

people, days = ${p.n}, ${p.d}
print(${percent('match(people, days)', s.answer()[0])} + "% chance two share one")
print(next(n for n in range(2, days + 2) if match(n, days) >= 0.5), "people pass one half")
`,
  epidemic: (s, p) => `import numpy as np
from scipy.integrate import solve_ivp

caught, days_infectious, immune = ${p.r}, ${p.d}, ${p.v}
start = 0.001  # share infected on day 0

def rates(t, y):
    can_catch, infected = y
    new = caught / days_infectious * can_catch * infected
    return [-new, new - infected / days_infectious]

run = solve_ivp(rates, (0, 200), [1 - immune - start, start], rtol=1e-10, atol=1e-12, dense_output=True)
day = np.linspace(0, 200, 200_001)
can_catch, infected = run.sol(day)
peak = infected.argmax()
print(f"{show(100 * infected[peak], 1)}% infected at the most, on day {show(day[peak], 0)}")
print(f"{show(100 * (1 - immune - can_catch[-1]), 1)}% infected by day 200")
print(f"{show(100 * run.sol(${+(+s.at).toFixed(3)})[1], 1)}% infected on day ${Math.round(s.at)}, the day marked on the chart")
`,
  predators: (s, p) => `import numpy as np
from scipy.integrate import solve_ivp

growth, hunting, deaths = ${p.a}, ${p.b}, ${p.c}
start = ${list(s.o)}  # prey, predators

def rates(t, logs):
    """d prey/dt = growth prey - hunting prey predators, d predators/dt = hunting/2 prey predators - deaths predators.
    Solved in logarithms, so that a population close to zero cannot turn negative."""
    prey, predators = np.exp(logs)
    return [growth - hunting * predators, 0.5 * hunting * prey - deaths]

def crossing(t, logs):  # predators rising through their balance point
    return logs[1] - np.log(growth / hunting)
crossing.direction = 1

span = ${/none/.test(s.answer()[0]) ? 90 : 500}
balance = [2 * deaths / hunting, growth / hunting]
run = solve_ivp(rates, (0, span), np.log(start), method="DOP853", events=crossing, rtol=1e-10, atol=1e-12)
times = run.t_events[0]
if np.allclose(start, balance, rtol=1e-3):
    print("Steady: it starts at the balance point")
elif len(times) > 1:
    print(f"{show(times[1] - times[0], 1)} time for one cycle")
else:
    print(f"none: no full cycle in {span} units of time")
print(f"balance point: {show(balance[0], 1)} prey, {show(balance[1], 1)} predators")
`,
  dose: (s, p) => `import math
import numpy as np

dose, every, half_life = ${p.D}, ${p.e}, ${p.h}  # mg, hours, hours
volume, absorb = 40, 1.1  # litres, share absorbed per hour
missed = ${p.skip ? '{4}  # the fifth dose is skipped' : 'set()  # number a dose here to skip it, counting from 0'}
clear = math.log(2) / half_life

def one_dose(t):
    """mg/L, t hours after a single dose."""
    return np.where(t < 0, 0, dose * absorb / (volume * (absorb - clear)) * (np.exp(-clear * t) - np.exp(-absorb * t)))

def level(t, doses, missed=()):
    return sum(one_dose(t - k * every) for k in range(doses) if k not in missed)

doses = math.ceil(60 * half_life / every) + 1  # enough for a steady state
between = level((doses - 1) * every + np.linspace(0, every, 241), doses)
first_days = level(np.linspace(0, 120, 481), int(120 // every) + 1, missed)  # the curve on the chart
${/missed/.test(s.answer()[1]) ? 'gap = level(np.linspace(5 * every, 6 * every, 241), 6, missed)\nprint(f"{show(gap.min(), 1)} mg/L at the lowest after the missed dose")\n' : ''}print(f"{show(between.max(), 1)} mg/L at the peak, once steady")
print(f"{show(between.min(), 1)} mg/L at the lowest, once steady")
print(f"{show(first_days.max(), 1)} mg/L is the most in the first 120 hours")
`,
  enzyme: (s, p) => `substrate, top_speed, km, inhibitor = ${p.S}, ${p.V}, ${p.K}, ${p.I}  # inhibitor in multiples of Ki

def speed(substrate, inhibitor=0):
    """Michaelis-Menten with a competitive inhibitor."""
    return top_speed * substrate / (km * (1 + inhibitor) + substrate)

print(show(speed(substrate, inhibitor), 1), "speed")
print(show(speed(substrate), 1), "without the inhibitor")
print(show(km * (1 + inhibitor), 1), "substrate for half the top speed")
`,
  drift: (s, p) => `import itertools
import math

people, start, advantage = ${p.N}, ${p.p0}, ${p.w}
generations, seed = ${s.gen}, ${s.seed}

${UNIFORMS}
u = uniforms(seed)
copies = 2 * people
groups = [start] * 40
for _ in range(generations):
    for k, share in enumerate(groups):
        if 0 < share < 1:
            chance = share * (1 + advantage) / (1 + advantage * share)
            groups[k] = sum(next(u) < chance for _ in range(copies)) / copies

pull = 4 * people * advantage
theory = start if abs(pull) < 1e-9 else math.expm1(-pull * start) / math.expm1(-pull)  # Kimura
print(f"{groups.count(1)} of 40 took over, {groups.count(0)} died out, after {generations} generations")
print(f"{show(100 * theory, 0)}% take over in the end, in theory")
`,
  pendulum(s, p) { let g = Math.abs(s.q[0][1] - s.q[1][1]) * 180 / Math.PI % 360; g = Math.min(g, 360 - g);
    return `import numpy as np
from scipy.integrate import solve_ivp

upper, lower, gravity = ${p.a}, ${p.b}, ${p.g}  # degrees, degrees, m/s^2; arms 1 m, weights 1 kg
seconds = ${+s.t.toFixed(6)}  # how long the page had been running

def one(a, b, u, v, g):
    """Speeds and accelerations of a double pendulum: angles a, b and their speeds u, v."""
    d = a - b
    k = 3 - np.cos(2 * d)
    return [u, v,
            (-3 * g * np.sin(a) - g * np.sin(a - 2 * b) - 2 * np.sin(d) * (v * v + u * u * np.cos(d))) / k,
            2 * np.sin(d) * (2 * u * u + 2 * g * np.cos(a) + v * v * np.cos(d)) / k]

def apart(tolerance):
    """Degrees between the lower arms of two pendulums that start 0.001 degrees apart."""
    start = np.radians([upper, lower, 0, 0, upper, lower + 0.001, 0, 0])
    both = lambda t, y: one(*y[:4], gravity) + one(*y[4:], gravity)
    end = solve_ivp(both, (0, seconds), start, method="DOP853", rtol=tolerance, atol=tolerance).y[:, -1]
    gap = abs(np.degrees(end[1] - end[5])) % 360
    return min(gap, 360 - gap)

gap = apart(1e-12)
print(f"${g < .001 ? '{show(gap, 5)}' : g < 10 ? '{sig(gap, 2)}' : '{whole(gap)}'} degrees apart after {show(seconds, 0)} seconds")
# Chaos magnifies rounding too. Once these two disagree, no computer can give the number, the page included.
print(f"{apart(1e-10):.5g} with a looser tolerance, {gap:.5g} with the tighter one")
`; },
  spring: (s, p) => `import cmath
import math

mass, stiffness, friction = ${p.m}, ${p.k}, ${p.c}  # kg, N/m, N s/m

# Position is a mix of exp(r t) for the two roots of m r^2 + c r + k = 0
r1 = (-friction + cmath.sqrt(friction**2 - 4 * mass * stiffness)) / (2 * mass)
r2 = -friction / mass - r1

def position(t):
    """Let go from 1, at rest."""
    if abs(r1 - r2) < 1e-6:
        return ((1 - r1 * t) * cmath.exp(r1 * t)).real
    return ((r1 * cmath.exp(r2 * t) - r2 * cmath.exp(r1 * t)) / (r1 - r2)).real

print(show(friction / (2 * math.sqrt(mass * stiffness)), 2), "damping ratio")
print(f"{show(abs(r1.imag) / (2 * math.pi), 2)} swings a second")
print(f"{show(position(1), 3)} is the position after 1 second")
`,
  waves: (s, p) => { const ring = /round|is bright/.test(s.answer()[1]); return `import math

wavelength, apart = ${p.l}, ${p.d}

# Bright where one wave travels a whole number of wavelengths further than the other
most = math.floor(apart / wavelength + 1e-9)
ahead = [math.degrees(math.asin(max(-1, min(1, n * wavelength / apart)))) if apart else 0.0 for n in range(-most, most + 1)]
${ring ? `behind = [180 - a for a in ahead if abs(a) < 90 - 1e-4]
print(f"{len(ahead + behind)} bright directions, all the way round" if apart else "Every direction is bright")
print(len(ahead), "of them ahead, ` : `print(len(ahead), "bright direction" + "s" * (len(ahead) > 1))
print("`}at", ", ".join(f"{show(a, 1)}" for a in ahead), "degrees from straight ahead")
`; },
  throw: (s, p) => `import numpy as np
from scipy.integrate import solve_ivp

speed, angle, drag = ${p.v}, np.radians(${p.a}), ${p.c}  # m/s, radians, 1/m
gravity = 9.81

def rates(t, y):
    vx, vy = y[2:]
    v = np.hypot(vx, vy)
    return [vx, vy, -drag * v * vx, -gravity - drag * v * vy]

def ground(t, y):
    return y[1]
ground.terminal, ground.direction = True, -1

def top(t, y):
    return y[3]

run = solve_ivp(rates, (0, 30), [0, 0, speed * np.cos(angle), speed * np.sin(angle)],
                events=(ground, top), rtol=1e-10, atol=1e-10)
print(f"{show(run.y[0, -1], ${places(s.answer()[0])})} metres")
high = run.y_events[1][0][1]
print(f"in the air {show(run.t[-1], 2)} s, peaks at {show(high, 2 if high < 10 else 1)} m")
`,
  orbit: (s, p) => `import math

launch = ${p.v}  # times the speed of a circular orbit, 1 AU from the sun

# Units: AU, and years / 2 pi, so that the sun's pull GM is 1
spin = 1 * launch
energy = launch**2 / 2 - 1
eccentricity = math.sqrt(max(0, 1 + 2 * energy * spin**2))
size = -1 / (2 * energy)  # half the long axis
print(f"{show(eccentricity, 2)} eccentricity")
print(f"one lap takes {show(size**1.5, 2)} years, from {show(size * (1 - eccentricity), 2)} to {show(size * (1 + eccentricity), 2)} AU")
`,
  equation(s, p) { const x = clamp(s.x, -p.z, p.z), y = s.F({ x, a: p.a, b: p.b, c: p.c }), g = s.d.slope(x, s);
    return `import warnings

import numpy as np
from scipy.integrate import quad
${special(typed(s.F))}
warnings.filterwarnings("ignore")  # outside its range a function gives nan, as on the page
a, b, c = np.float64([${p.a}, ${p.b}, ${p.c}])

def f(x):
    x = np.float64(x)
    return ${typed(s.F)}

x = np.float64(${x})  # the point marked on the chart
print(${digits('f(x)', y, s.d.keen(s, y))}, f"at x = {show(x, 2)}")
${g !== g ? 'print("slope undefined: there is a corner or a break here")' : `h = ${s.step || 1}  # the step that suits this curve here
near, nearer = ((f(x + d) - f(x - d)) / ((x + d) - (x - d)) for d in (h, h / 2))
slope = ${g ? '(4 * nearer - near) / 3' : '0.0  # nothing left but rounding'}
print("slope", ${digits('slope', g, 3)})`}
${/here undefined/.test(s.answer()[2]) ? 'print("area from 0 to here undefined: the curve breaks or runs to infinity on the way")' : `area = quad(f, 0, x, epsabs=0, epsrel=1e-10, limit=500)[0]
print("area from 0 to here", ${digits('area', s.d.area(x, s), 3)})`}
`; },
  model(s, p) {
    if (s.d.waits(s)) throw new Error('Still being worked out');
    const q = s.d.verdict(s), slow = s.stiff, T = s.why === 'stiff' && !s.stiff ? +s.end.toPrecision(3) : q.far || 40, all = Math.max(...q.top || [1], 1e-12), at = (k, e) => !q.places[k] ? `show(${e}, 2)` : digits(e, q.at[k], q.places[k]);
    return `import warnings

import numpy as np
from scipy.integrate import solve_ivp${q.exact ? '\nfrom scipy.optimize import fsolve' : ''}
${special(typed(s.F) + typed(s.G))}
warnings.filterwarnings("ignore")  # outside its range a function gives nan, as on the page
a, b, c = np.float64([${p.a}, ${p.b}, ${p.c}])
start = ${list(s.o)}

def rates(t, state):
    x, y = state
    t = np.float64(t)
    return [${typed(s.F)},
            ${typed(s.G)}]
${q.kind === 'gone' ? `
def escaped(t, state):  # ten thousand times where it began, and still growing
    return np.hypot(*state) - ${s.mark.toExponential()}
escaped.terminal = True
` : ''}
run = solve_ivp(rates, (0, ${T}), start, method="${slow ? 'Radau' : 'DOP853'}",${q.kind === 'gone' ? ' events=escaped,' : ''}
                first_step=1e-${slow ? 6 : 3}, rtol=1e-${slow ? 8 : 10}, atol=[${[0, 1].map(k => (1e-10 * Math.max(q.top?.[k] || 0, 1e-6 * all)).toExponential(1)).join(', ')}], dense_output=True)
if run.status != 0:
    print("${q.kind === 'gone' ? `Runs away: past ${s.mark < 1e6 && s.mark >= 1 ? whole(s.mark) : s.mark.toExponential().replace('+', '')}` : slow ? 'Too stiff: no answer' : 'Stops: no value'}", f"after time {show(run.t[-1], ${s.end < 1 ? 2 : 1})}")
    raise SystemExit
${q.kind === 'loop' ? `
half = run.sol(np.linspace(${T / 2}, ${T}, 4001))  # the second half, once it has settled into a pattern
level = (half[0].min() + half[0].max()) / 2

def rising(t, state):  # x rises through the middle of its range
    return state[0] - level
rising.direction = 1

again = solve_ivp(rates, (0, ${T}), start, method=run_method, events=rising, rtol=1e-${slow ? 8 : 10}, atol=run_atol)
when, height = again.t_events[0], again.y_events[0][:, 1]
same = np.flatnonzero(abs(height[:-1] - height[-1:]) < 0.001 * np.ptp(half[1]))  # earlier passes at the same place
if len(same):
    loop = when[-1] - when[same[-1]]
    print(${q.places[2] ? digits('loop', q.d, q.places[2]) : 'show(loop, 2)'}, "time for one loop")
else:
    print("it does not repeat")
` : q.kind !== 'gone' && q.kind !== 'stops' ? `
x, y = ${q.exact ? `fsolve(lambda state: rates(${T}, state), run.y[:, -1], xtol=1e-13)` : 'run.y[:, -1]'}
print(${[0, 1].map(k => q.at ? at(k, 'xy'[k]) : `show(${'xy'[k]}, 2)`).join(' + ", " + ')}, "${q.kind === 'settles' ? 'is where it settles' : `at time ${T}`}")
` : ''}`.replace('method=run_method', `method="${slow ? 'Radau' : 'DOP853'}"`).replace('atol=run_atol', () => `atol=[${[0, 1].map(k => (1e-10 * Math.max(q.top?.[k] || 0, 1e-6 * all)).toExponential(1)).join(', ')}]`); },
  fourier: (s, p) => `import numpy as np

waves = ${p.n}
x = (np.arange(4000) + 0.5) / 4000  # one cycle

goal = ${{ sq: 'np.where(x < 0.5, 1, -1)  # square', saw: '2 * ((x + 0.5) % 1) - 1  # saw', tri: '1 - 4 * abs((x + 0.25) % 1 - 0.5)  # triangle' }[p.w]}
total = np.zeros_like(x)
for i in range(1, waves + 1):
    ${{ sq: 'k = 2 * i - 1\n    size = 4 / (np.pi * k)', saw: 'k = i\n    size = 2 / (np.pi * k) * (-1) ** (i + 1)', tri: 'k = 2 * i - 1\n    size = 8 / (np.pi * k) ** 2 * (-1) ** (i + 1)' }[p.w]}
    total += size * np.sin(2 * np.pi * k * x)

missing = np.sqrt(np.mean((goal - total) ** 2) / np.mean(goal**2))
print(f"{show(100 * missing, 1)}% still missing")
print(f"{show(100 * max(0, total.max() - 1) / 2, 1)}% of the jump is the overshoot at the corners")
`,
  matrix: (s, p) => `import numpy as np

M = np.array([[${p.a}, ${p.b}],
              [${p.c}, ${p.d}]])
det = M[0, 0] * M[1, 1] - M[0, 1] * M[1, 0]
print(${/^−/.test(s.answer()[0]) ? 'show(det, 2), "times the area' : 'show(abs(det), 2), "times the area'}" + (", flipped over" if det < 0 else ""))
print("eigenvalues", *(show(v.real, 2) + (f" {'-' if v.imag < 0 else '+'} {show(abs(v.imag), 2)}i" if v.imag else "") for v in np.linalg.eigvals(M)))
`,
  taylor(s, p) { const [a, b] = { sin: [-10, 10], cos: [-10, 10], exp: [-5, 4], ln: [-.95, 2.5] }[p.f], x = clamp(p.x, a, b), odd = { sin: 'k % 2', cos: 'k % 2 == 0' }[p.f];
    return `from decimal import ROUND_HALF_UP, Decimal, getcontext
from math import factorial

getcontext().prec = 60  # enough digits to see errors far below what ordinary numbers hold
highest, x = ${p.n}, Decimal("${x}")

def weight(k):
    """What multiplies x to the power k."""
    ${odd ? `return Decimal((-1) ** (k // 2)) / factorial(k) if ${odd} else Decimal(0)` : p.f === 'exp' ? 'return 1 / Decimal(factorial(k))' : 'return Decimal((-1) ** (k + 1)) / k if k else Decimal(0)'}

def copy(highest):
    return weight(0) + sum(weight(k) * x**k for k in range(1, highest + 1))

curve = ${{ sin: 'copy(120)  # sin x, to about 60 digits', cos: 'copy(120)  # cos x, to about 60 digits', exp: 'x.exp()', ln: '(1 + x).ln()' }[p.f]}
error = float(abs(copy(highest) - curve))
print(f"{sig(error, 2)} error at x = {show(x, 2)}")
print(f"the copy gives {show(copy(highest), 4)}, the curve {show(curve, 4)}")
${/</.test(s.answer()[0]) || parse(s.answer()[0]) < 1e-11 ? '# An error this small is lost in the rounding of ordinary numbers, so the page cannot show it. This is the true one.\n' : ''}`; },
  lorenz(s, p) { const long = Math.round(clamp(s.t, 20, 100));
    return `import math
import statistics

heating, thickness, width = ${p.r}, ${p.g}, ${p.b}
step, run_length = 0.01, ${long}

def rates(s):
    x, y, z, u, v, w = s  # the state, then a tiny push to it
    return (thickness * (y - x), x * (heating - z) - y, x * y - width * z,
            thickness * (v - u), u * (heating - z) - x * w - v, u * y + x * v - width * w)

def rk4(s, h):
    a = rates(s)
    b = rates([p + h / 2 * q for p, q in zip(s, a)])
    c = rates([p + h / 2 * q for p, q in zip(s, b)])
    d = rates([p + h * q for p, q in zip(s, c)])
    return [p + h / 6 * (i + 2 * j + 2 * k + l) for p, i, j, k, l in zip(s, a, b, c, d)]

def growth(s, length):
    """Average rate at which the push grows, and the state at the end."""
    total = 0
    for _ in range(round(length / step)):
        s = rk4(s, step)
        size = math.hypot(*s[3:])
        total += math.log(size)
        s[3:] = [q / size for q in s[3:]]
    return total / length, s

# The rate is a long-run average along a path that never repeats, so any finite run only estimates it.
_, s = growth([1, 1, 20, 1, 0, 0], 50)  # warm up
runs = []
for _ in range(20):
    rate, s = growth(s, run_length)
    runs.append(rate)
spread = statistics.stdev(runs)
print(f"{statistics.fmean(runs):+.2f} speed of falling apart, give or take {show(spread / math.sqrt(20), 3)}")
print(f"${num(s.t > 2 ? s.sum / s.t : 0, 3, true).replace('−', '-') || '0'} on the page after ${num(s.t, 0)} units of time; single runs of {run_length} vary by {spread:.3f}")
`; },
  logistic: (s, p) => `import math

rate = ${p.r}

x = 0.31
for _ in range(20_000):  # let it settle
    x = rate * x * (1 - x)

orbit, growth, steps = [x], 0, 40_000
for _ in range(steps):
    growth += math.log(max(1e-12, abs(rate * (1 - 2 * x)))) / steps
    x = rate * x * (1 - x)
    orbit.append(x)

if rate <= 3:  # 1 - 1/rate draws everything in, very slowly close to 3
    period, orbit = 1, [1 - 1 / rate]
else:
    period = next((k for k in range(1, 513) if abs(orbit[k] - orbit[0]) < 1e-9), None)
if period:
    print(period, "values in turn:", ", ".join(f"{show(v, 3)}" for v in orbit[:period]))
else:
    print(f"Chaos: small differences grow by {show(math.exp(growth), 2)} each step")
`,
  life(s, p) { const { W, H } = s; let own = s.gen > 5e4; // was the board painted on? run it again from the seed and see
    if (!own) { const g = E.makeRng(s.seed); let c = Uint8Array.from({ length: W * H }, () => g.uniform() < p.f ? 1 : 0); for (let k = 0; k < s.gen; k++) { const n = new Uint8Array(W * H); for (let j = 0; j < H; j++) { const u = (j + H - 1) % H * W, m = j * W, d = (j + 1) % H * W; for (let i = 0; i < W; i++) { const l = (i + W - 1) % W, r = (i + 1) % W, t = c[u + l] + c[u + i] + c[u + r] + c[m + l] + c[m + r] + c[d + l] + c[d + i] + c[d + r]; n[m + i] = t === 3 || (t === 2 && c[m + i]) ? 1 : 0; } } c = n; } own = c.some((v, i) => v !== s.c[i]); }
    const rows = own ? Array.from({ length: H }, (_, j) => '    "' + Array.from(s.c.slice(j * W, j * W + W), v => v ? '#' : '.').join('') + '",').join('\n') : '';
    return `${own ? '' : 'import itertools\n\n'}import numpy as np

${own ? `# The board as it stood at generation ${s.gen}, with the cells painted on it
board = np.array([list(row) for row in [
${rows}
]]) == "#"
generations = 0  # raise this to carry on from here
` : `width, height, alive = ${W}, ${H}, ${p.f}
generations, seed = ${s.gen}, ${s.seed}

${UNIFORMS}
u = uniforms(seed)
board = np.array([next(u) < alive for _ in range(width * height)]).reshape(height, width)
`}
for _ in range(generations):  # the edges wrap round
    near = sum(np.roll(board, (i, j), (0, 1)).astype(int) for i in (-1, 0, 1) for j in (-1, 0, 1) if i or j)
    board = (near == 3) | (board & (near == 2))
print(f"{board.sum():,} cells alive${own ? '' : ' at generation {generations:,}'}")
`; },
  magnet: (s, p) => `import math

import numpy as np

temperature, field, size = ${p.T}, ${p.h}, ${s.N}
rng = np.random.default_rng(${s.seed})

# The page flips spins one at a time and has done ${whole(2 * s.k)} sweeps, too many to repeat here one by one.
# This takes all the black squares at once, then all the white: a different route to the same average.
row, column = np.indices((size, size))
black = (row + column) % 2 == 0
spin = np.where(rng.random((size, size)) < 0.75, 1, -1)

def sweep():
    for half in (black, ~black):
        near = np.roll(spin, 1, 0) + np.roll(spin, -1, 0) + np.roll(spin, 1, 1) + np.roll(spin, -1, 1)
        cost = 2 * spin * (near + field)
        spin[half & (rng.random(spin.shape) < np.exp(-cost / temperature))] *= -1

def average(sweeps):
    total = 0
    for _ in range(sweeps):
        sweep()
        total += abs(spin.mean())
    return total / sweeps

average(1000)  # warm up; the page shows its own warm-up for the first few seconds after a start or a change
runs = [average(600) for _ in range(16)]  # the page averages over its last 600 sweeps or so
spread = np.std(runs, ddof=1)
print(f"{show(100 * np.mean(runs), 0)}% magnetised, give or take {show(100 * spread / 4, 1)}")
print(f"${num(100 * s.m, 1)}% on the page; single runs of that length vary by {100 * spread:.1f}")
if temperature < 2.269185 and field == 0:
    print(f"{show(100 * (1 - math.sinh(2 / temperature) ** -4) ** 0.125, 0)}% for a huge magnet (Onsager)")
`,
  saving: (s, p) => `start, monthly, yearly_growth, years = ${p.s0}, ${p.m}, ${p.r}, ${p.y}

months, growth = 12 * years, yearly_growth / 12
balance = start * (1 + growth) ** months + monthly * (((1 + growth) ** months - 1) / growth if growth else months)
paid_in = start + 12 * years * monthly
print(f"\${whole(balance)} at the end")
print(f"\${whole(paid_in)} paid in, \${whole(balance - paid_in)} from growth")
`,
  prices: (s, p) => `import math
import random
from statistics import NormalDist

growth, swing, years = ${p.mu}, ${p.sd}, ${p.y}

# The log of the final price is normal, so the chance of ending below the start is exact
final = NormalDist((growth - swing**2 / 2) * years, swing * math.sqrt(years))
print(${percent('final.cdf(0)', s.answer()[0])} + "% chance of a loss")
ends = [100 * math.exp(final.inv_cdf(q)) for q in (0.05, 0.95)]
low, high = (show(v, 2) if v < 10 else whole(v) for v in ends)
print(f"90% end between {low} and {high}, from 100")

random.seed(${s.seed})
paths = 100_000
lost = sum(random.gauss(final.mean, final.stdev) < 0 for _ in range(paths)) / paths
print(f"{show(100 * lost, 1)}% of {paths:,} simulated paths lost, give or take {show(196 * math.sqrt(lost * (1 - lost) / paths), 1)}")
`,
  queue: (s, p) => { const w = s.d.w(p.l, s); return `import math

arrivals, minutes, counters = ${p.l}, ${p.m}, ${p.c}  # an hour, for each person, open

load = arrivals * minutes / 60  # counters' worth of work arriving
if load >= counters - 1e-9:
    print(f"Never clears: it needs {math.floor(load + 1e-9) + 1} counters")
else:
    # Erlang C: the chance that every counter is busy
    full = load**counters / math.factorial(counters) / (1 - load / counters)
    wait = full / (sum(load**k / math.factorial(k) for k in range(counters)) + full)
    line = wait * minutes / (counters - load)
    print(${w < 1 ? 'f"{show(60 * line, 0)} seconds in line"' : 'f"{show(line, 1)} minutes in line"'})
    print(f"counters busy {show(100 * load / counters, 0)}%, {show(line * arrivals / 60, 1)} people waiting on average")
`; }
};
const whole = n => Math.round(n).toLocaleString('en-US'), UP = '⁰¹²³⁴⁵⁶⁷⁸⁹';
const parse = t => +t.replace(/−/g, '-').replace(/,/g, '').replace(/ × 10([⁻⁰¹²³⁴⁵⁶⁷⁸⁹]+)/, (_, e) => 'e' + [...e].map(c => c === '⁻' ? '-' : UP.indexOf(c)).join(''));

/* ---------- a simulation fitted to data: the same least squares, by SciPy ---------- */
const abc = D => D.names.filter(k => 'abc'.includes(k)), erfUse = (...F) => special(F.map(typed).join()), FITTED = {
  enzyme: () => ['x, km, top_speed', '    return top_speed * x / (km + x)'],
  dose: D => ['t, half_life, volume, absorb', `    clear = np.log(2) / half_life
    level = np.zeros_like(t)
    for given in ${D.opts.every ? `np.arange(0, t.max() + 1e-9, ${D.opts.every})` : '[0]'}:  # hours at which a dose is taken
        since = np.maximum(t - given, 0)
        level += absorb / (absorb - clear) * (np.exp(-clear * since) - np.exp(-absorb * since))
    return ${D.opts.D} / volume * level  # the dose is ${D.opts.D} mg`],
  epidemic: D => ['day, caught, days, start', `    people = ${D.opts.N}${D.opts.V ? `
    immune = ${+(D.opts.V / 100).toPrecision(12)} * people  # as typed, not fitted` : ''}
    def rates(t, y):
        can_catch, infected = y
        new = caught / days * can_catch * infected / people
        return [-new, new - infected / days]
    run = solve_ivp(rates, (day[0], day[-1]), [people - start${D.opts.V ? ' - immune' : ''}, start], dense_output=True, rtol=1e-10, atol=1e-10 * people)
    return run.sol(day)[1]`, 'from scipy.integrate import solve_ivp\n'],
  equation: D => [['x', ...D.names].join(', '), `    return ${typed(D.F)}${D.names.length && !/\bx\b/.test(typed(D.F)) ? ' + 0 * x' : ''}`, erfUse(D.F)],
  model: D => { const both = D.names.includes('y'); return [['time', ...abc(D), 'x_start', ...(both ? ['y_start'] : [])].join(', '), `    def rates(t, state):
        x${both ? ', y' : ''}${both ? '' : ','} = state
        return [${typed(D.F)}${both ? `,\n                ${typed(D.G)}` : ''}]
    run = solve_ivp(rates, (time[0], time[-1]), [x_start${both ? ', y_start' : ''}], method="DOP853", dense_output=True, rtol=1e-10, atol=1e-11 * abs(y).max())
    return ${D.two ? 'run.sol(time)[:2].ravel()' : 'run.sol(time)[0]'}`, 'from scipy.integrate import solve_ivp\n' + erfUse(D.F, D.G)]; }
};
const digitsAt = (x, shown) => `show(${x}, ${(shown.split('.')[1] || '').replace('%', '').length})`;
/* Far from zero many rhythms, side by side, meet the points: the script goes through them as the page does. */
const tied = (R, r) => `
# Far from zero many values, side by side, fit about as well: the ranges run over all of them
rate, sizes, tooth = ${R.rate}, ${list(R.sizes)}, np.pi / ${Math.abs(r.near.mid)}


def settled(turn):  # the sizes that go best with one rhythm
    q = np.zeros(len(best))
    q[rate] = ${R.period ? `${R.unit} / turn` : R.unit === 1 ? 'turn' : `turn / ${R.unit}`}
    none = curve(x, *q)
    each = np.array([curve(x, *(q + d)) - none for d in np.eye(len(best))[sizes]]).T
    size = np.linalg.norm(each, axis=0)
    q[sizes] = np.linalg.lstsq(each / size, y - none, rcond=None)[0] / size
    return np.sum((y - curve(x, *q)) ** 2), q


squares = np.sum((y - curve(x, *best)) ** 2)
limit = squares * 0.05 ** (-2 / (len(x) - len(best)))  # 95%, for a rhythm and its phase
first = ${R.period ? `${R.unit} / best[rate]` : R.unit === 1 ? 'best[rate]' : `${R.unit} * best[rate]`}
ties = [(squares, best)]
for side in (-1, 1):
    k, miss = 1, 0
    while miss < 4 and first + side * k * tooth > 0:
        middle = first + side * k * tooth
        turn = minimize_scalar(lambda t: settled(middle + t * tooth)[0], bounds=(-0.5, 0.5), method="bounded", options={"xatol": 1e-7}).x
        tie = settled(middle + turn * tooth)
        miss = 0 if tie[0] <= limit else miss + 1
        if not miss:
            ties.append(tie)
        k += 1 + k // 32
reach = np.sqrt(np.outer([limit - t[0] for t in ties], np.diag(cov))) / error
values = np.array([t[1] for t in ties])
${R.either.some(Boolean) ? `signs = ${list(R.either.flatMap((v, i) => v ? [i] : []))}  # known up to their sign\nvalues[:, signs] = np.abs(values[:, signs])\n` : ''}low, high = (values - reach).min(axis=0), (values + reach).max(axis=0)
`;
function fitted(s) {
  const { data: D } = s, { r } = D, T = window.TraceFit, M = T.FITS[s.d.id], P = M.pars(D), low = t => t.length > 2 ? t[0].toLowerCase() + t.slice(1) : t, says = (x, v) => digits(x, v, 4), moved = r.best && !T.atBest(D), miss = T.missOf(M, D), three = (x, v) => digits(x, v, 3), plainRows = `${wrap(D.rows.map(q => list(q.map(v => v ?? NaN)).replace(/NaN/g, 'np.nan')), D.two ? 2 : 3)}`;
  if (!r.best) throw new Error(r.fail || 'There is no fit to these data');
  const table = `${r.phase ? `# Better with a phase: ${r.phase}\n` : ''}# ${D.cols.map(c => c.replace(/[\r\n]+/g, ' ')).join(', ')}\n${D.two ? 'x, *y' : 'x, y'} = np.array([\n${plainRows}\n]).T\n${D.two ? 'y = np.concatenate(y)\nkeep = np.isfinite(y)  # leaves out gaps in either column\n' : ''}`, Y = D.two ? 'y[keep]' : 'y', N = D.two ? 'keep.sum()' : 'len(x)', at = q => D.two ? `curve(x, *${q})[keep]` : `curve(x, *${q})`, lines = [];
  const R = r.ties, turns = i => R?.either[i], says4 = (i, x, v) => { const n = T.places({ ...r, loose: [] }, i); return n === null ? says(x, v) : `f"{${x}:,.${n}f}"`; }, edge = (i, up) => R ? says4(i, `${up ? 'high' : 'low'}[${i}]`, R.range[i][+up]) : says4(i, `best[${i}] ${up ? '+' : '-'} half[${i}]`, r.best[i] + (up ? 1 : -1) * r.half[i]), mark = i => turns(i) ? '"+ or -", ' + says4(i, `abs(best[${i}])`, Math.abs(r.best[i])) : says4(i, `best[${i}]`, r.best[i]);
  const others = P.slice(1).map(([, name], j) => { const i = j + 1; return r.loose[i] ? `print("${low(name)} not pinned down")` : `print("${low(name)}", ${mark(i)}, "from", ${edge(i, false)}, "to", ${edge(i, true)})`; }), error = `print("residual error", ${three('error', r.rse)})`, main = `print("95% interval", ${edge(0, false)}, "to", ${edge(0, true)})`;
  const explained = (q, v, end) => `print(${digitsAt(`100 * max(0, 1 - np.sum((${Y} - ${at(q)}) ** 2) / np.sum((${Y} - np.mean(${Y})) ** 2))`, T.share(v))} + "%", "of the variation explained${end}")`;
  if (moved) lines.push(`settings = ${list(D.q)}  # as set on the page`, ...(T.headed(M, r) ? [explained('settings', T.shareOf(M, D), ', as set')] : []), `print(${says4(0, 'settings[0]', D.q[0])}, "${low(P[0][1])}, as set")`, `print("residual error", ${three(`np.sqrt(np.sum((${Y} - ${M.line ? '(settings[0] * x + settings[1])' : at('settings')}) ** 2) / (${N} - ${P.length}))`, miss)}, "as set")`, '');
  if (M.line) return `import numpy as np\nfrom scipy import stats\n\n${table}\n${lines.join('\n')}\nfit = stats.linregress(x, y)\nbest = [fit.slope, fit.intercept]\nhalf = stats.t.ppf(0.975, len(x) - 2) * ${D.rows.every(q => q[1] === D.rows[0][1]) ? 'np.nan_to_num([fit.stderr, fit.intercept_stderr])  # no spread at all' : 'np.array([fit.stderr, fit.intercept_stderr])'}\nerror = np.sqrt(np.sum((y - y.mean() - fit.slope * (x - x.mean())) ** 2) / (len(x) - 2))\nprint(${says4(0, 'best[0]', r.best[0])}, "slope${moved ? ' at the best fit' : ''}")\n${main}\n${others.join('\n')}\nprint("p", ${r.p < .001 ? 'f"{fit.pvalue:.2g}"' : D.rows.every(q => q[1] === D.rows[0][1]) ? 'show(np.nan_to_num(fit.pvalue, nan=1), 3)' : 'show(fit.pvalue, 3)'})\n${error}\n`;
  const [args, body, more = ''] = FITTED[s.d.id](D), head = `${/\b(log|sqrt|power)\(|\*\*|solve_ivp/.test(body) ? 'import warnings\n\n' : ''}import numpy as np\nfrom scipy import stats\nfrom scipy.optimize import curve_fit${r.ties ? ', minimize_scalar' : ''}\n${more}\n${/\b(log|sqrt|power)\(|\*\*|solve_ivp/.test(body) ? 'warnings.filterwarnings("ignore")  # a trial value may give nan on the way\n' : ''}${table}\ndef curve(${args}):\n${body}\n\n`;
  if (r.fail || r.rival || r.loose[0]) return `${head}${lines.join('\n')}\nbest = ${list(r.best)}  # the closest the page came\nerror = np.sqrt(np.sum((${Y} - ${at('best')}) ** 2) / (${N} - ${P.length}))\nprint("${r.fail ? 'No fit' : 'Not pinned down'}")\nprint("${r.fail || (r.rival ? 'two different curves fit equally well' : 'many values fit equally well')}")\n${error}\n${r.rival ? `other = ${list(r.rival)}\nprint("${low(P[T.apartAt(r)][1])}", ${[['best', r.best], ['other', r.rival]].sort((a, b) => a[1][T.apartAt(r)] - b[1][T.apartAt(r)]).map(([n, q]) => says4(T.apartAt(r), `${n}[${T.apartAt(r)}]`, q[T.apartAt(r)])).join(', "or", ')})\nprint("the other one, residual error", ${three(`np.sqrt(np.sum((${Y} - ${at('other')}) ** 2) / (${N} - ${P.length}))`, T.missOf(M, { ...D, q: r.rival }))})\n` : ''}print("spread of the data", ${three(`np.std(${Y}, ddof=1)`, r.sd)})\n`;
  const far = Math.max(...D.rows.flatMap(q => q.slice(1)).map(v => Math.abs(v ?? 0))) / (r.sd || 1); /* a small change around a large value needs longer steps to be seen */ const Z = r.near?.phase, near = T.missOf(M, { ...D, q: r.best }), start = (r.ties ? [13] : [3, 4, 5, 6, 8, 10, 13]).map(d => r.best.map(v => +v.toPrecision(d))).find(q => T.missOf(M, { ...D, q }) ** 2 < near ** 2 + .01 * r.sd ** 2) || r.best, two = (f, a, b) => D.two ? `lambda x, *q: curve(x, *q)[keep]` : 'curve';
  const names = D.names.join(', '), turned = Z ? `middle = ${r.near.mid}  # far from zero, so the phase is counted from here while fitting\n\n\ndef angle(${names}, x=middle):\n    return ${write(Z.n)}\n\n\ndef home(q):  # back to a phase counted from zero\n    q = np.array(q, dtype=float)\n    turn, q[${Z.i}] = q[${Z.i}], 0\n    none = angle(*q)\n    q[${Z.i}] = middle\n    q[${Z.i}] = (turn - none) / ((angle(*q) - none) / middle)\n    return q\n\n\n` : '';
  return `${head}${turned}start = ${list(start)}  # near the answer; least squares finds the rest\n${Z ? `start[${Z.i}] = angle(*start)\n` : ''}${lines.join('\n')}\n${Z ? 'found' : 'best'}, cov = curve_fit(${Z ? 'lambda x, *q: curve(x, *home(q))' : two()}, x, ${Y}, p0=start, ${/solve_ivp/.test(body) ? 'method="trf", jac="3-point", diff_step=1e-4, x_scale="jac", gtol=None' : far > 1e4 ? `method="trf", jac="3-point", diff_step=${(2.2e-16 * far) ** (1 / 3) < 1e-5 ? '1e-5' : ((2.2e-16 * far) ** (1 / 3)).toExponential(0)}, x_scale="jac", gtol=None` : 'maxfev=5000'}, ftol=1e-12, xtol=1e-12)${Z ? `\nbest = home(found)\nstep = 1e-6 * np.abs(found) + 1e-300\nstep[${Z.i}] = 1e-3\nmove = np.array([(home(found + d) - home(found - d)) / (2 * d.sum()) for d in np.diag(step)]).T\ncov = move @ cov @ move.T` : ''}\nerror = np.sqrt(np.sum((${Y} - ${at('best')}) ** 2) / (${N} - len(best)))\n${r.loose.some(Boolean) && !r.near ? `# What the data say nothing about is left out of the intervals\nslope = np.array([(${at('(best + d)')} - ${at('(best - d)')}) / (2 * d.sum()) for d in np.diag(${T.FITS[s.d.id].step || 1e-5} * np.abs(best) + 1e-300)]).T\nsize = np.linalg.norm(slope, axis=0)\nsize[size * np.abs(best) < ${T.FITS[s.d.id].mute || 1e-9} * np.linalg.norm(${Y})] = np.inf\n_, much, way = np.linalg.svd(slope / size, full_matrices=False)\nkept = much ** 2 > ${T.FITS[s.d.id].dull || 1e-13} * much[0] ** 2\ncov = error ** 2 * (way[kept].T / much[kept] ** 2 @ way[kept]) / np.outer(size, size)\n` : ''}${R ? tied(R, r) : `half = stats.t.ppf(0.975, ${N} - len(best)) * np.sqrt(np.diag(cov))\n`}${T.headed(M, r) ? explained('best', r.r2, moved ? ' at the best fit' : '') + '\n' : ''}print(${mark(0)}, "${low(P[0][1])}${moved ? ' at the best fit' : ''}")\n${main}\n${others.join('\n')}\n${error}\n`;
}

/* The same script for the kept setting: a stand-in with the same data, seed and answer. */
const HELD = new WeakMap(); /* a model's path is worked out once */
function keptSim(sim) { if (HELD.has(sim.kept)) return HELD.get(sim.kept); const k = new window.TraceSims.Sim(sim.d, {}); if (sim.d.pump) HELD.set(sim.kept, k); k.load(sim.kept.state); if (sim.kept.c != null) k.c = sim.kept.c; k.answer = () => sim.kept.ans; return k; }
const isImport = l => /^(import|from) /.test(l);
function python(sim) {
  const { d } = sim, flat = t => String(t).replace(/[^\x20-\x7e°π²×⁻⁰¹²³⁴⁵⁶⁷⁸⁹−·∞]/g, ' '); let body;
  try {
    if (sim.err) throw new Error('The typed equation has a mistake in it'); const make = q => q.data ? fitted(q) : PY[d.id](q, q.p); body = make(sim);
    if (sim.kept) { const two = [body, make(keptSim(sim))], tops = [...new Set(two.flatMap(b => b.split('\n').filter(isImport)))].sort((a, b) => /numpy|scipy/.test(a) - /numpy|scipy/.test(b)), inner = b => b.split('\n').filter(l => !isImport(l)).join('\n').trim().replace(/raise SystemExit/g, 'return').split('\n').map(l => l && '    ' + l).join('\n'); body = `${tops.join('\n')}\n\ndef now():\n${inner(two[0])}\n\ndef kept():\n${inner(two[1])}\n\nnow()\nprint("\\nThe kept setting")\nkept()\n`; }
  } catch (e) { return `# ${flat(d.title)}: no script. ${flat(e.message)}.\nraise SystemExit("${flat(e.message).replace(/["\\]/g, '')}")\n`; }
  const need = /scipy/.test(body) ? 'Needs NumPy and SciPy: pip install numpy scipy' : /numpy/.test(body) ? 'Needs NumPy: pip install numpy' : 'Needs only Python 3, nothing to install', a = sim.answer();
  if (/\b(show|whole|sig)\(/.test(body)) { if (!/^from decimal/m.test(body)) body = body.replace(/^(?=(?:import|from) (numpy|scipy)?)/m, (_, lib) => 'from decimal import Decimal, ROUND_HALF_UP\n' + (lib ? '\n' : '')); if (!/^from decimal/m.test(body)) body = 'from decimal import Decimal, ROUND_HALF_UP\n\n' + body; const L = body.split('\n'); let k = L.findLastIndex(l => /^(import|from) /.test(l)) + 1; L.splice(k, 0, '', ...(SHOW + (/\bwhole\(/.test(body) ? WHOLE : '') + (/\bsig\(/.test(body) ? SIG : '')).trimEnd().split('\n')); body = L.join('\n'); }
  const out = []; let top = ''; for (const l of body.trimEnd().split('\n')) { if (/^[^\s\])]/.test(l)) { if (out.at(-1) === '' && (/^def /.test(l) || /^def /.test(top))) { while (out.at(-1) === '') out.pop(); out.push('', ''); } top = l; } if (l || out.at(-1) || out.at(-2)) out.push(l); }
  return `# ${need}\n# ${flat(d.title)}, from Traceboard\n# On the page: ${flat([a[0], a[1]].filter(Boolean).join(' '))}${sim.kept ? '; kept: ' + flat(sim.kept.ans.slice(0, 2).filter(Boolean).join(' ')) : ''}\n${out.join('\n')}\n`;
}
window.TraceCode = Object.freeze({ python, ids: Object.keys(PY), parse });
})();
