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
# --- every other simulation, and the corners of the sliders (proof group 19)
P=[[1,2.1],[2,2.9],[3.5,4.4],[5,4.1],[6,6.3],[8,6.2],[9,8.4]];r=stats.linregress(*zip(*P));h=stats.t.ppf(.975,5)*r.stderr
T['fit']=[r.slope,r.slope-h,r.slope+h,r.rvalue**2,r.pvalue]
T['pvalue']=[2*stats.t.sf(2.1,24),stats.t.sf(-3,1),stats.t.cdf(-3,1),2*stats.t.sf(5,100)]
T['needx']=[need(d,g,a) for d,g,a in [(1.5,.5,.05),(1.5,.99,.005),(.1,.5,.05)]]
T['powerx']=[power(n,d,a) for n,d,a in [(2,1.5,.05),(3,1.5,.005),(5,.8,.01),(3000,.1,.005)]]
T['many']=[1-.95**20,1-(1-.05/20)**20,1-.999**200]
T['dist']=[stats.norm.cdf(1.96)-stats.norm.cdf(-1.96),stats.norm.cdf(1.96),stats.t.sf(2.5,3),stats.chi2.cdf(3.84,1),stats.chi2.sf(100,60),stats.binom.cdf(3,80,.01),stats.binom.pmf(1,1,.99),stats.poisson.sf(9,6),stats.poisson.cdf(1,.2),stats.poisson.sf(39,40)]
T['epix']=[]
for R,d,v in [(8,2,0),(8,21,.5),(2.8,2,.1),(3,5,.6)]:
    s=integrate.solve_ivp(lambda t,y:[-R/d*y[0]*y[1],R/d*y[0]*y[1]-y[1]/d],[0,200],[1-v-1e-3,1e-3],rtol=1e-11,atol=1e-14,dense_output=True);T['epix']+=[s.sol(np.linspace(0,200,200001))[1].max(),1-v-s.y[0][-1]]
T['cyclex']=[]
for a,b,c in [(.2,.2,2),(2,2,.2),(.2,.2,.2),(2,.2,2),(2,2,2)]:
    ev=lambda t,u:u[1]-math.log(a/b)
    ev.direction=1
    s=integrate.solve_ivp(lambda t,u:[a-b*math.exp(u[1]),.5*b*math.exp(u[0])-c],[0,120],[math.log(2.2),math.log(.7)],events=ev,rtol=1e-11,atol=1e-12);T['cyclex'].append(float(np.diff(s.t_events[0])[0]))
def level(t,skip):  # one dose is a two-step chain, solved by matrix exponential; doses add up
    return sum((linalg.expm(A*(t-8*k))@[400,0])[1]/40 for k in range(6) if 8*k<=t and not(skip and k==4))
q=optimize.minimize_scalar(lambda t:level(t,1),bounds=(40,41.5),method='bounded',options={'xatol':1e-7});T['missed']=[q.fun,level(q.x,0)]
T['drift']=[]
for N,p0,w in [(10,.5,.05),(60,.5,.01),(60,.1,-.02)]:  # exact Wright-Fisher chain, not the diffusion formula
    n=2*N;x=np.arange(n+1)/n;M=stats.binom.pmf(np.arange(n+1)[None,:],n,(x*(1+w)/(1+w*x))[:,None]);I=M[1:-1,1:-1];u=np.linalg.solve(np.eye(n-1)-I,M[1:-1,-1]);T['drift'].append(float(np.interp(p0,x[1:-1],u)))
def pend(t,y):
    a,b,u,v=y;d=a-b;Q=np.array([[2,math.cos(d)],[math.cos(d),1]]);f=np.array([-v*v*math.sin(d)-2*9.8*math.sin(a),u*u*math.sin(d)-9.8*math.sin(b)]);w=np.linalg.solve(Q,f);return [u,v,w[0],w[1]]
s=integrate.solve_ivp(pend,[0,3],[math.radians(120),math.radians(100),0,0],method='DOP853',rtol=1e-12,atol=1e-12);T['pendulum']=s.y[:2,-1].tolist()
T['orbit']=[]
for v in [.4,1.15,1.38]:
    ev=lambda t,y:y[1]
    ev.direction=1
    m=(2*math.pi)**2;s=integrate.solve_ivp(lambda t,y:[y[2],y[3],-m*y[0]/math.hypot(y[0],y[1])**3,-m*y[1]/math.hypot(y[0],y[1])**3],[0,40],[1,0,0,2*math.pi*v],events=ev,rtol=1e-11,atol=1e-11,dense_output=True);t=[x for x in s.t_events[0] if x>1e-3][0];r=np.hypot(*s.sol(np.linspace(0,t,200001))[:2]);T['orbit']+=[(r.max()-r.min())/(r.max()+r.min()),t]
def beams(d,l):
    a=(np.arange(7200)+.37)*2*np.pi/7200;y=np.cos(np.pi*d/l*np.sin(a))**2;return int(((y>np.roll(y,1))&(y>=np.roll(y,-1))&(y>.999)).sum())
T['waves']=[beams(3,1),beams(3,.95),beams(.5,1),beams(8,.4)]
T['area']=[integrate.quad(f,0,x,limit=400)[0] for f,x in [(np.log,1.2),(lambda x:math.sin(2*x),1.2),(lambda x:2*math.sin(5*x)+.3*x,50),(lambda x:x**-.5,4),(lambda x:math.exp(-x*x),-3)]]
T['ode']=[]
for f,y,t in [(lambda t,q:[q[1],3*math.cos(t)-q[0]],[.5,.5],40),(lambda t,q:[q[1],-math.sin(q[0])-.2*q[1]],[2,0],10),(lambda t,q:[q[1],3*(1-q[0]**2)*q[1]-q[0]],[18,18],40)]:
    s=integrate.solve_ivp(f,[0,t],y,method='Radau' if y[0]==18 else 'DOP853',rtol=1e-10,atol=1e-12);T['ode']+=s.y[:,-1].tolist()
T['fourier']=[math.sqrt(1-8/math.pi**2*sum(1/(2*k-1)**2 for k in range(1,n+1))) for n in (1,5,50)]+[math.sqrt(1-6/math.pi**2*sum(1/k**2 for k in range(1,6)))]
T['taylor']=[abs(sum((-1)**k*x**(2*k+1)/math.factorial(2*k+1) for k in range(3))-math.sin(x)) for x in (2,10)]
T['onsager']=(1-math.sinh(2/2.1)**-4)**.125
T['lossx']=[stats.norm.cdf(-(m-s*s/2)*math.sqrt(y)/s) for m,s,y in [(-.2,.8,20),(.4,.05,1),(.4,.8,20)]]
T['queuex']=[mm(119,60/.5,1),mm(100,60/7,12),mm(1,4,1)]
T['birthdayx']=1-math.exp(sum(math.log(1-i/1000) for i in range(100)))
T['enzyme']=100*12/(6*2.5+12)
print(json.dumps(T))
