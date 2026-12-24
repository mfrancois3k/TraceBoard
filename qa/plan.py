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
# Areas that differ in precision: the sum above gives every area the average precision, so the reference is whole studies, simulated apart from the page.
def uneven(q): return q['kind']!='dep' and (q['v']>0 or q['miss']>0)
def trials(q,L,K,N=400000):
    r=np.random.default_rng(K);s=2 if q['kind']=='between' else 1;n=K//s;n-=math.ceil(Fraction(str(q['gone']))*n);L=np.array(L);i=q['icc'];hit=done=0
    while done<N:
        b=min(20000,N-done);m=L[r.integers(len(L),size=(b,s,n))]
        if s==2: k=r.binomial(m,1-q['miss']);ok=k>0;sd=np.sqrt(i+(1-i)/np.maximum(k,1))
        else: j=r.binomial(m-m//2,1-q['miss']);k=r.binomial(m//2,1-q['miss']);ok=(j>0)&(k>0);sd=np.sqrt(q['tau']**2+(1-i)*(1/np.maximum(j,1)+1/np.maximum(k,1)))
        y=r.normal(size=m.shape)*sd;y[:,0]+=q['d'];y=np.where(ok,y,0);c=ok.sum(2);a=y.sum(2)/np.maximum(c,1);w=np.where(ok,(y-a[:,:,None])**2,0).sum((1,2));f=c.sum(1)-s;good=(c>0).all(1)&(f>0);f=np.maximum(f,1);D=a[:,0]-(a[:,1] if s==2 else 0)
        hit+=(good&(D*D>stats.t.ppf(.975,f)**2*w/f*(1/np.maximum(c,1)).sum(1))).sum();done+=b
    return hit/N
def near(q,L,K):
    s=2 if q['kind']=='between' else 1;return [[k,round(float(trials(q,L,k)),4)] for k in range(K-2*s,K+3*s,s) if k>=2*s] if uneven(q) else None
# The upper 80% limit of the ICC in a table of area, arm, score with equal areas, and the areas a whole-area plan then needs.
def limit(path):
    import csv;d={}
    for a,g,y in list(csv.reader(open(path)))[1:]: d.setdefault((g,a),[]).append(float(y))
    m=len(next(iter(d.values())));K=len(d);arm={g:np.mean([y for (h,_),v in d.items() if h==g for y in v]) for g,_ in d}
    B=sum(m*(np.mean(v)-arm[g])**2 for (g,_),v in d.items())/(K-2);W=sum(((np.array(v)-np.mean(v))**2).sum() for v in d.values())/(K*m-K);x=B/W/stats.f.ppf(.2,K-2,K*m-K)-1
    top=math.ceil(1000*x/(x+m)-1e-6)/1000;q={**BASE,'icc':top,'m':m};n=4
    while power(q,[m],n)[0]<q['goal']: n+=2
    return top,n
if __name__=='__main__' and len(__import__('sys').argv)>1: print(*limit(__import__('sys').argv[1]))
elif __name__=='__main__':
    out=[]
    for x in SETS:
        q={**BASE,**x};L=sizes(q);s=K=2 if q['kind']=='between' else 1
        while power(q,L,K)[0]<q['goal']: K+=s
        p,A=power(q,L,K);out.append([q,K,round(float(A),6),round(float(p),6),near(q,L,K)])
    print('[\n'+',\n'.join(json.dumps(o) for o in out)+'\n]')
