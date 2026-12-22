# Independent answers for the simulation library, worked out with SciPy instead of the page's own code.
import json, math, sys, numpy as np
from scipy import stats, special, integrate, optimize, linalg
def power(n,d,a): v=2*n-2; nc=d*math.sqrt(n/2); c=stats.t.ppf(1-a/2,v); return stats.nct.sf(c,v,nc)+stats.nct.cdf(-c,v,nc)
def need(d,g,a):
    n=2
    while power(n,d,a)<g: n+=1
    return n
T={}
T['needed']=[need(d,g,a) for d,g,a in [(.5,.8,.05),(.2,.9,.05),(.8,.8,.05),(1.5,.9,.01),(.3,.95,.005)]]
T['tcdf']=[stats.t.cdf(t,v) for t,v in [(2.1,24),(-3,1),(.5,3),(4,100)]]
T['tq']=[stats.t.ppf(p,v) for p,v in [(.975,11),(.95,2),(.995,60)]]
T['ibeta']=[special.betainc(a,b,x) for a,b,x in [(11,6,.5),(.5,.5,.1),(40,3,.95)]]
T['igam']=[special.gammainc(a,x) for a,x in [(4,8),(.5,.2),(30,25)]]
T['belief']=[*stats.beta.ppf([.025,.975],11,6)]
T['binom']=stats.binom.cdf(9,20,.35)-stats.binom.cdf(4,20,.35)
s=integrate.solve_ivp(lambda t,y:[-.4*y[0]*y[1],.4*y[0]*y[1]-y[1]/7],[0,200],[.899,.001],rtol=1e-11,atol=1e-13,dense_output=True);t=np.linspace(0,200,20001);I=s.sol(t)[1]
T['epidemic']=[I.max(),float(t[I.argmax()]),1-.1-s.y[0][-1]]
f=lambda t,y:[y[0]-.9*y[0]*y[1],.45*y[0]*y[1]-.8*y[1]]
ev=lambda t,y:y[1]-1/.9
ev.direction=1
s=integrate.solve_ivp(f,[0,40],[2.2,.7],events=ev,rtol=1e-11,atol=1e-12);T['cycle']=float(np.diff(s.t_events[0])[0])
s=integrate.solve_ivp(lambda t,y:[y[1],(1-y[0]**2)*y[1]-y[0]],[0,200],[.5,.5],events=(lambda t,y:y[0]),rtol=1e-11,atol=1e-12);z=s.t_events[0];T['vdp']=float((z[-1]-z[-5])/2)
ke=math.log(2)/6;ka=1.1;y0=[0,0];y=np.array([0.,0.]);A=np.array([[-ka,0],[ka,-ke]]);pk=[]
for k in range(60):
    y=y+[400,0];pk=[(linalg.expm(A*u)@y)[1]/40 for u in np.linspace(0,8,161)];y=linalg.expm(A*8)@y
T['dose']=[max(pk),min(pk)]
g=lambda t,q:[q[2],q[3],-.006*math.hypot(q[2],q[3])*q[2],-9.81-.006*math.hypot(q[2],q[3])*q[3]]
e=lambda t,q:q[1]
e.terminal=True;e.direction=-1
v=28/math.sqrt(2);s=integrate.solve_ivp(g,[0,20],[0,0,v,v],events=e,rtol=1e-11,atol=1e-11,max_step=.01);T['throw']=[float(s.y[0][-1]),float(s.t[-1]),float(s.y[1].max())]
T['spring']=float(linalg.expm(np.array([[0,1],[-30,-1.6]])*1.3)[0,0])
m,k,c=1,5,12.;T['springover']=float(linalg.expm(np.array([[0,1],[-k/m,-c/m]])*1.3)[0,0])
T['eig']=sorted(np.linalg.eigvals([[1.2,.6],[.3,1.0]]).real.tolist(),reverse=True)
b=5000.
for i in range(300): b=b*(1+.06/12)+400
T['saving']=b
T['loss']=stats.norm.cdf(-(.07-.02)*math.sqrt(5)/.2)
# M/M/2 by solving the balance equations
def mm(l,mu,c,n=4000):
    p=np.zeros(n);p[0]=1
    for i in range(1,n): p[i]=p[i-1]*l/(mu*min(i,c)); p/=p.sum() if p.sum()>1e200 else 1
    p/=p.sum();return sum((i-c)*p[i] for i in range(c,n))/l*60
T['queue']=[mm(26,15,2),mm(50,10,6)]
T['birthday']=1-math.exp(sum(math.log(1-i/365) for i in range(23)))
print(json.dumps(T))
