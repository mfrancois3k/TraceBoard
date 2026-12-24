# Independent answers for yes/no plans (whole studies simulated in NumPy, analysed with SciPy's t) and high ICCs (SciPy): python3 qa/rate.py > qa/rate.json
import json, math
from plan import BASE, near, sizes, power as mean_power, stats, np
from fractions import Fraction
# yes/no: the settings and the number of areas to simulate
YES=[(dict(p1=.3,p2=.2),58),(dict(p1=.3,p2=.9,icc=.4,m=20),10),(dict(p1=.05,p2=.6,icc=.1,m=20),4),(dict(p1=.05,p2=.6,icc=.1,m=20),6),(dict(p1=.5,p2=.35,m=20,gone=.1,miss=.2),58),(dict(p1=.3,p2=.1,v=1.4,m=12,icc=.02,gone=.1,miss=.2),56),(dict(p1=.95,p2=.8,icc=.3,m=8,goal=.9),74),(dict(p1=.99,p2=.6,icc=.7,m=2),16),(dict(p1=.02,p2=.005,icc=.05,m=50),200),(dict(p1=.02,p2=.01,icc=.01,m=50),360),(dict(p1=.5,p2=.1,icc=.1,**{'from':[200,200]+[5]*22}),16)]
# yes/no with both arms inside each area, which share the area's place in the two beta distributions
BOTH=[(dict(p1=.3,p2=.2),21),(dict(p1=.05,p2=.6,icc=.1,m=9),4),(dict(p1=.4,p2=.25,icc=.4,m=15,v=.7,gone=.1,miss=.3),37),(dict(p1=.02,p2=.01,icc=.01,m=20),224),(dict(p1=.8,p2=.6,icc=.2,alpha=.01,**{'from':[[30,5],[8,8],[3,12],[3,12]]}),19),(dict(p1=.95,p2=.7,m=6),16),(dict(p1=.03,p2=.05,icc=.2,m=12),500)]
SETS=[dict(icc=.744,m=12),dict(icc=.95,m=5),dict(kind='within',icc=.9,d=.1),dict(kind='dep',icc=.8,m=3),dict(v=1.8,m=40)]
r=np.random.default_rng(2026)
def studies(q,K,N=200000):
    n=K//2;n-=math.ceil(Fraction(str(q['gone']))*n);L=np.array(q.get('from') or sizes(q));hit=done=0
    while done<N:
        b=min(10000,N-done);c=[];t=[];u=[]
        for p in (q['p1'],q['p2']):
            m=r.binomial(L[r.integers(len(L),size=(b,n))],1-q['miss']);h=(1-q['icc'])/q['icc'];y=r.binomial(m,r.beta(p*h,(1-p)*h,(b,n)));x=y/np.maximum(m,1);c.append((m>0).sum(1));t.append(x.sum(1));u.append((x*x).sum(1))
        f=c[0]+c[1]-2;ok=(c[0]>0)&(c[1]>0)&(f>0);c=[np.maximum(x,1) for x in c];w=np.maximum(0,sum(u[i]-t[i]**2/c[i] for i in (0,1)));hit+=(ok&((t[0]/c[0]-t[1]/c[1])**2>stats.t.ppf(.975,np.maximum(f,1))**2*w/np.maximum(f,1)*(1/c[0]+1/c[1])+1e-12)).sum();done+=b
    return hit/N
G=(np.arange(200001)+.5)/200001
def inside(q,K,N=100000):
    n=K-math.ceil(Fraction(str(q['gone']))*K);L=np.array(q.get('from') or [[m-m//2,m//2] for m in sizes({**q,'kind':'within'})]);h=(1-q['icc'])/q['icc'];Z=[stats.beta.ppf(G,p*h,(1-p)*h) for p in (q['p1'],q['p2'])];hit=done=0
    while done<N:
        b=min(5000,N-done);u=r.integers(len(G),size=(b,n));m=r.binomial(L[r.integers(len(L),size=(b,n))],1-q['miss']);ok=(m>0).all(2);x=[r.binomial(m[...,j],Z[j][u])/np.maximum(m[...,j],1) for j in (0,1)];d=np.where(ok,x[0]-x[1],0);c=ok.sum(1);t=d.sum(1);w=np.maximum(c,2);v=np.maximum(0,(d*d).sum(1)-t*t/w)/(w-1)/w
        hit+=((c>1)&((t/w)**2>stats.t.isf(q.get('alpha',.05)/2,w-1)**2*v+1e-12)).sum();done+=b
    return hit/N
out=[]
for x,K in YES:
    q={**BASE,'kind':'rate',**x};out.append([q,K,round(float(studies(q,K)),4)])
for x,K in BOTH:
    q={**BASE,'kind':'both',**x};out.append([q,K,round(float(inside(q,K)),4)])
for x in SETS:
    q={**BASE,**x};L=sizes(q);s=K=2 if q['kind']=='between' else 1
    while mean_power(q,L,K)[0]<q['goal']: K+=s
    out.append([q,K,round(float(mean_power(q,L,K)[0]),7),near(q,L,K)])
print('[\n'+',\n'.join(json.dumps(o) for o in out)+'\n]')
