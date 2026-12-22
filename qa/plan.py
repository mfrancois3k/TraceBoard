# Independent answers for the study planner with loss and a varying effect, worked out with SciPy: python3 qa/plan.py > qa/plan.json
import json, math, numpy as np
from fractions import Fraction
from scipy import stats
BASE=dict(kind='between',d=.4,tau=0,icc=.05,m=30,v=0,goal=.8,gone=0,miss=0)
SETS=[{},dict(gone=.15),dict(gone=.15,miss=.1),dict(miss=.3,m=4,icc=.1),dict(v=.6,gone=.2,miss=.2),dict(v=1,m=12,gone=.1,miss=.25,icc=.02,goal=.9),dict(d=1.2,m=20,gone=.5,miss=.1),dict(d=.3,m=3,miss=.5,icc=.3,gone=.05),
 dict(kind='within',d=.3,m=10,gone=.1,miss=.2),dict(kind='within',d=.35,m=13,tau=.15,icc=.1),dict(kind='within',d=.35,m=20,tau=.3,icc=.1,gone=.15,miss=.15),dict(kind='within',d=.5,m=4,miss=.4,v=.5),
 dict(kind='dep',m=20,gone=.2,miss=.2),dict(kind='dep',icc=.1,m=5,miss=.3,goal=.9),dict(kind='dep',icc=.2,m=2,miss=.3)]
def sizes(q):
    low=2 if q['kind']=='within' else 1
    if q['v']<.01 or q['kind']=='dep': return [q['m']]
    k=1/q['v']**2; return [max(low,math.floor(x+.5)) for x in stats.gamma.ppf((np.arange(60)+.5)/60,k,scale=q['m']/k)]
def power(q,L,K):
    k=q['kind'];s=2 if k=='between' else 1;r=q['icc'];n=K//s;n-=math.ceil(Fraction(str(q['gone']))*n);W=H=M=Q=0
    for m in L:
        w=1;t=np.zeros(3)
        for u in ([m-m//2,m//2] if k=='within' else [m]):
            j=np.arange(1,u+1);f=stats.binom.pmf(j,u,1-q['miss']);z=f.sum();w*=z;t+=np.array([(f/j).sum(),(f*j).sum(),(f*j*j).sum()])/z
        W+=w;H+=w*t[0];M+=w*t[1];Q+=w*t[2]
    H/=W;M/=W;Q/=W;n*=W/len(L);A=s*n
    if A<{'between':3.5,'within':2.5,'dep':1.5}[k]: return 0,A
    if k=='dep': v=A*(M-1);return stats.f.sf(stats.f.ppf(.95,A-1,v)/(1+(M-(Q/M-M)/(A-1))*r/(1-r)),A-1,v),A
    v=A-s;nc=q['d']/math.sqrt((r+(1-r)*H)*2/n if s==2 else (q['tau']**2+(1-r)*H)/A);c=stats.t.ppf(.975,v);return stats.nct.sf(c,v,nc)+stats.nct.cdf(-c,v,nc),A
if __name__=='__main__':
    out=[]
    for x in SETS:
        q={**BASE,**x};L=sizes(q);s=K=2 if q['kind']=='between' else 1
        while power(q,L,K)[0]<q['goal']: K+=s
        p,A=power(q,L,K);out.append([q,K,round(float(A),6),round(float(p),6)])
    print('[\n'+',\n'.join(json.dumps(o) for o in out)+'\n]')
