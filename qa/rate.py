# Independent answers for yes/no plans and high ICCs, worked out with SciPy: python3 qa/rate.py > qa/rate.json
import json, math
from plan import BASE, sizes, power as mean_power, stats, np
from fractions import Fraction
SETS=[dict(kind='rate',p1=.3,p2=.2),dict(kind='rate',p1=.2,p2=.1),dict(kind='rate',p1=.1,p2=.05,icc=.01,m=100),dict(kind='rate',p1=.5,p2=.35,m=20,gone=.1,miss=.2),dict(kind='rate',p1=.3,p2=.1,v=1.4,m=12,icc=.02,gone=.1,miss=.2),dict(kind='rate',p1=.95,p2=.8,icc=.3,m=8,goal=.9),
 dict(icc=.744,m=12),dict(icc=.95,m=5),dict(kind='within',icc=.9,d=.1),dict(kind='dep',icc=.8,m=3),dict(v=1.8,m=40)]
def power(q,L,K):
    if q['kind']!='rate': return mean_power(q,L,K)[0]
    n=K//2;n-=math.ceil(Fraction(str(q['gone']))*n);W=H=0
    for m in L:
        j=np.arange(1,m+1);f=stats.binom.pmf(j,m,1-q['miss']);W+=f.sum();H+=(f/j).sum()
    h=H/W;n*=W/len(L);a,b=(p*(1-p) for p in (q['p1'],q['p2']))
    if 2*n<3.5: return 0
    s1,s2=(x*(q['icc']+(1-q['icc'])*h)/n for x in (a,b));v=(s1+s2)**2/((s1**2+s2**2)/(n-1));nc=abs(q['p1']-q['p2'])/math.sqrt(s1+s2);c=stats.t.ppf(.975,v);return stats.nct.sf(c,v,nc)+stats.nct.cdf(-c,v,nc)
out=[]
for x in SETS:
    q={**BASE,**x};L=sizes(q);s=K=2 if q['kind'] in ('between','rate') else 1
    while power(q,L,K)<q['goal']: K+=s
    out.append([q,K,round(float(power(q,L,K)),7)])
print('[\n'+',\n'.join(json.dumps(o) for o in out)+'\n]')
