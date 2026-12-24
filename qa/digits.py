# True medians, 95% ranges, means and SDs of recipes whose answer has a known distribution, from SciPy and not from src/: python3 qa/digits.py > qa/digits.json
import json, math
from scipy import stats
from scipy.stats import norm
out=[]
def add(text,d,shift=0,scale=1):
    q=[shift+scale*float(d.ppf(p)) for p in (.025,.5,.975)]; q.sort()
    m=shift+scale*float(d.mean()); out.append(dict(text=text,lo=q[0],median=q[1],hi=q[2],mean=m,sd=abs(scale)*float(d.std())))
def n(x): return repr(float(f'{x:.12g}')).replace('e-0','e-')
def logn(m,cv): return stats.lognorm(math.sqrt(math.log1p(cv*cv)),scale=m)
# normal: from a millionth of the value to the value itself, from 1e-9 to 1e12, both signs
for a,b in [(293.15,.05),(1250.5,3),(1253.5,3),(299.7,.04),(310,2),(100,20),(6.02214e-9,3e-14),(5e-9,1e-9),(7.77e-4,2e-7),(.0125,.0001),(.99973,.0002),(9.80665,.00002),(1,1),(54321.6,.8),(999.96,.03),(1e6,1),(1234567.8,2.5),(3.2e9,4e6),(7.1e12,7.1e6),(4e12,9e11),(-40.25,.06),(-1250.5,3),(-3.3e-7,2e-11),(-8.2e8,3e5),(0,1)]:
    add(f'T = {n(a)} ± {n(b)}\ny = T',norm(a,b))
# lognormal and products of lognormals
for m,cv in [(5,.3),(7e-13,.12),(1013.25,.0004),(2.5e7,.001),(88.8,1)]: add(f'k = {n(m)} ± {n(100*cv)}%\ny = k',logn(m,cv))
for a,p,b,q in [(5,.02,40,.03),(1e-5,.0001,3e4,.0002)]: add(f'a = {n(a)} ± {n(100*p)}%\nb = {n(b)} ± {n(100*q)}%\ny = a * b',stats.lognorm(math.sqrt(math.log1p(p*p)+math.log1p(q*q)),scale=a*b))
# uniform, beta, a difference, means and sums of fresh draws
for a,b in [(1000,1001),(-.5,.5),(2e-8,2.0004e-8)]: add(f'u = {n(a)} to {n(b)}\ny = u',stats.uniform(a,b-a))
for m,s in [(.3,.04),(.9985,.0002)]: k=m*(1-m)/s**2-1; add(f'p = {n(100*m)}% ± {n(100*s)} points\ny = p',stats.beta(m*k,(1-m)*k))
add('a = 1000.2 ± 0.03\nb = 1000 ± 0.04\ny = a - b',norm(.2,.05)); add('X = 100 ± 20\ny = mean(X, 25)',norm(100,4)); add('X = 100 ± 0.1\ny = sum(X, 16)',norm(1600,.4))
# a line fitted to years, read off at 2010: intercept and slope move together
sa,sb,r=.0016226167,3.2533869,-.9999876
add(f'x = 2010\na = 0.0244285547 ± {sa}\nb = -34.4106808 ± {sb}, moves with a {r}\ny = a*x + b',norm(.0244285547*2010-34.4106808,math.sqrt((2010*sa)**2+sb**2+2*2010*r*sa*sb)))
# exact
for t,v in [('T = 293.15\ny = T',293.15),('L = 1250.5\ny = L',1250.5),('a = 40\nb = 5\ny = ln(2) * a / b',8*math.log(2)),('a = 3e13\ny = a / 7',3e13/7),('a = -0.00021\ny = a',-.00021),('a = 200\ny = a / 4',50)]: out.append(dict(text=t,exact=v))
print(json.dumps(out,indent=0,ensure_ascii=False))
