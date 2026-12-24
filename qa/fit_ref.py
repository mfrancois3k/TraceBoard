"""Reference fits for test group 28: known truths with noise, classic published sets, odd scales, and data no curve can follow.
Prints one JSON list; every q and half comes from scipy.optimize.curve_fit (linregress for timestamps)."""
import numpy as np, json, warnings
from scipy.optimize import curve_fit, OptimizeWarning
from scipy.integrate import solve_ivp
from scipy import stats
warnings.simplefilter('ignore')
R=np.random.default_rng(7); out=[]
def add(name,id,f,p0,x,y,eq=None,opts=None,expect='fit',now=None,two=False,**k):
    x=np.asarray(x,float); y=np.asarray(y,float); d=dict(name=name,id=id,eq=eq,opts=opts or {},expect=expect,now=now,two=two)
    if two: d['rows']=[[a,b,c] for a,(b,c) in zip(x,y.T)]; Y=y.ravel()
    else: d['rows']=[[a,b] for a,b in zip(x,y)]; Y=y
    if expect=='fit' or expect=='loose':
        try:
            q,C=curve_fit(f,x,Y,p0=p0,maxfev=20000,xtol=1e-12,ftol=1e-12,**k); r=Y-f(x,*q); v=len(Y)-len(q)
            d.update(q=list(q),half=[float(a) if np.isfinite(a) else None for a in stats.t.ppf(.975,v)*np.sqrt(np.diag(C))],rse=float(np.sqrt(r@r/v)))
        except Exception as e: d['ref']=repr(e)
    out.append(d)
line=lambda x,b,a:a+b*x
x=np.linspace(0,9,20); add('line','bestline',line,[1,1],x,2+.7*x+R.normal(0,.5,20))
x=np.arange(1990,2021); add('line years','bestline',lambda x,b,a:a+b*x,[.03,-50],x,.031*(x-1990)+14+R.normal(0,.1,31))
x=1.7e9+np.arange(0,50)*3600.; out.append(dict(name='line timestamps',id='bestline',eq=None,opts={},expect='fit',now=None,two=False,rows=[[a,b] for a,b in zip(x,1e-9*(x-1.7e9)*1e3+R.normal(0,.01,50))]));l=stats.linregress([r[0]-1.7e9 for r in out[-1]['rows']],[r[1] for r in out[-1]['rows']]);out[-1].update(q=[l.slope,l.intercept-l.slope*1.7e9],half=[stats.t.ppf(.975,48)*l.stderr,None],rse=None)
mm=lambda x,K,V:V*x/(K+x)
# Puromycin (Bates & Watts), the classic nls example
x=[.02,.02,.06,.06,.11,.11,.22,.22,.56,.56,1.1,1.1]; add('puromycin','enzyme',mm,[.05,200],x,[76,47,97,107,123,139,159,152,191,201,207,200])
x=np.tile([.5,1,2,5,10,20,40],2); add('mm noisy','enzyme',mm,[5,100],x,mm(x,6,100)+R.normal(0,8,14))
x=np.array([1,2,5,10,20,50,100])*1e-9; add('mm nM','enzyme',mm,[2e-8,3e-6],x,mm(x,2e-8,3e-6)*(1+R.normal(0,.03,7)))
x=np.linspace(.1,1,8); add('mm linear only','enzyme',mm,[50,100],x,2*x+R.normal(0,.05,8),expect='loose')
x=np.linspace(1,40,14); add('mm noise','enzyme',mm,[1,1],x,[7.1,3.2,8.8,2.1,6.0,7.7,1.9,5.2,3.3,8.1,2.4,4.6,6.9,1.2],expect='any')
x=np.linspace(1,40,14); add('mm falling','enzyme',mm,[1,1],x,100-2*x+R.normal(0,1,14),expect='fail')
def oral(D,e=0):
    def f(t,h,V,k):
        ke=np.log(2)/h; c=np.zeros_like(t)
        for j in range(int(t.max()//e)+1 if e else 1):
            u=t-j*e if e else t; c+=np.where(u>=0,k/(k-ke)*(np.exp(-ke*np.maximum(u,0))-np.exp(-k*np.maximum(u,0))),0)
        return D/V*c
    return f
t=np.array([.25,.5,1,1.5,2,4,6,8,12,16,24]); f=oral(400); add('dose','dose',f,[5,35,1.5],t,f(t,6,40,1.1)*(1+R.normal(0,.05,11)),opts=dict(D=400,every=0))
# Theophylline, subject 1 (R's Theoph), dose 4.02 mg/kg x 79.6 kg
t=np.array([0,.25,.57,1.12,2.02,3.82,5.1,7.03,9.05,12.12,24.37]); add('theoph','dose',oral(320),[14,30,1.8],t,[.74,2.84,6.57,10.5,9.66,8.58,8.36,7.47,6.89,5.94,3.28],opts=dict(D=320,every=0))
t=np.sort(R.uniform(.2,48,40)); f=oral(250,8); add('dose repeated','dose',f,[5,35,1.5],t,f(t,5,30,.9)+R.normal(0,.3,40),opts=dict(D=250,every=8))
t=np.array([1,2,4,6,8,12,24.]); add('dose no absorption','dose',oral(100),[6,20,3],t,5*np.exp(-np.log(2)/5*t)*(1+R.normal(0,.02,7)),opts=dict(D=100,every=0),expect='any')
def sir(N):
    def f(t,r,d,i):
        r,d,i=abs(r),abs(d),abs(i); s=solve_ivp(lambda t,y:[-r/d*y[0]*y[1],r/d*y[0]*y[1]-y[1]/d],(t[0],t[-1]),[1-i/N,i/N],t_eval=t,rtol=1e-10,atol=1e-13); return N*s.y[1]
    return f
# British boarding school influenza, 1978, 763 boys
add('flu','epidemic',sir(763),[3.5,2.2,3],np.arange(0,14),[3,8,26,76,225,298,258,233,189,128,68,29,14,4],opts=dict(N=763),epsfcn=1e-9)
t=np.arange(0,100,4.); add('sir share','epidemic',sir(1),[2.5,8,.001],t,sir(1)(t,2.8,7,.001)+R.normal(0,.008,25),opts=dict(N=1),epsfcn=1e-9)
t=np.arange(0,8.); add('early epidemic','epidemic',sir(1e6),[2,5,10],t,np.round(10*np.exp(.3*t)*(1+R.normal(0,.05,8))),opts=dict(N=1e6),expect='any',epsfcn=1e-9)
x=np.linspace(0,10,30); add('exp decay','equation',lambda x,a,b,c:a*np.exp(-b*x)+c,[5,.5,1],x,5*np.exp(-.6*x)+1+R.normal(0,.15,30),eq='a exp(-b x) + c')
x=np.linspace(0,1000,25); add('exp slow','equation',lambda x,a,b,c:a*np.exp(-b*x)+c,[4e4,.004,1e3],x,4e4*np.exp(-.004*x)+1000+R.normal(0,400,25),eq='a exp(-b x) + c')
x=np.linspace(-5,5,40); f=lambda x,a,b,c:a*np.sin(b*x)+c*x; add('sine','equation',f,[2,3.7,.3],x,f(x,2,3.7,.3)+R.normal(0,.3,40),eq='a sin(b x) + c x')
x=np.linspace(0,60,200); add('sine fast','equation',f,[2,3.7,.3],x,f(x,2,3.7,.03)+R.normal(0,.3,200),eq='a sin(b x) + c x')
f=lambda x,a,b,c:a/(1+np.exp(-b*(x-c))); x=np.linspace(0,30,24); add('logistic','equation',f,[90,.4,14],x,f(x,90,.45,14)+R.normal(0,2,24),eq='a / (1 + exp(-b (x - c)))')
f=lambda x,a,b,c:a*x**b/(c**b+x**b); x=np.logspace(-9,-5,12); add('hill molar','equation',f,[100,1.2,3e-7],x,f(x,100,1.3,3e-7)+R.normal(0,2,12),eq='a x^b / (c^b + x^b)')
f=lambda x,a,b:a*x**b; x=np.linspace(1,50,15); add('power','equation',f,[2,.7],x,f(x,2.2,.71)*(1+R.normal(0,.03,15)),eq='a x^b')
f=lambda x,a,b,c:a*np.exp(-(x-b)**2/(2*c**2)); x=np.linspace(400,500,50); add('gauss peak','equation',f,[8,452,6],x,f(x,8,452,6)+R.normal(0,.3,50),eq='a exp(-(x-b)^2/(2c^2))')
f=lambda x,a,b,c:a*b*x+c; x=np.linspace(0,5,12); add('a b x','equation',f,[1,1,1],x,3*x+1+R.normal(0,.2,12),eq='a b x + c',expect='loose')
x=np.linspace(0,5,12); f=lambda x,a,b,c:a*x*x+b*x+c; add('parabola','equation',f,[1,1,1],x,f(x,-1.2,3,4)+R.normal(0,.2,12),eq='a x^2 + b x + c')
f=lambda x,a:0*x+a; add('mean','equation',f,[1],x,7+R.normal(0,.2,12),eq='a')
f=lambda x,a,b:a*np.sqrt(x-b); x=np.linspace(10,20,12); add('ends in range','equation',f,[2,5],x,f(x,2,7)+R.normal(0,.05,12),eq='a sqrt(x - b)')
# waves read at even steps, where many fast ones pass through the same points: the slow one is the answer. SciPy starts from the truth.
sc=lambda x,a,b,c:a*np.sin(b*x)+c; sp=lambda x,a,b,c:a*np.sin(b*x+c); h=np.arange(25.); pi=np.pi
for n,eq,f,q,x,sd in [('wave hourly','a*sin(b*x)+c',sc,(3,.2618,10),h,.3),('wave phase','a*sin(b*x+c)',sp,(3,.2618,1),h,.3),('wave .9','a*sin(b*x)+c',sc,(3,.9,1),h,.3),('wave cos','a*cos(b*x)+c',lambda x,a,b,c:a*np.cos(b*x)+c,(3,.5,1),h,.3),
  ('wave 1.4','a*sin(b*x+c)',sp,(3,1.4,1),h,.3),('wave half steps','a*sin(b*x)+c',sc,(3,1,1),h/2,.3),('wave on the page','a sin(b x) + c x',lambda x,a,b,c:a*np.sin(b*x)+c*x,(2,1.5,.3),np.arange(12.),.2),('wave weekly','a*sin(b*x+c)',sp,(3,2*pi/7,1),np.arange(40.),.3),
  ('wave weekly gaps','a*sin(2*pi*x/b)+c',lambda x,a,b,c:a*np.sin(2*pi*x/b)+c,(3,7,20),np.sort(R.choice(90,50,replace=False)),.6),('wave turns','a*sin(2*pi*b*x)+c',lambda x,a,b,c:a*np.sin(2*pi*b*x)+c,(3,1/24,10),np.arange(72.),.6),('wave near the limit','a*sin(b*x)+c',sc,(3,2.9,1),h,.3),
  ('wave uneven','a*sin(b*x)+c',sc,(3,.7,1),np.sort(R.uniform(0,24,30)),.4),('wave uneven fast','a*sin(b*x)+c',sc,(3,9.3,1),np.sort(R.uniform(0,24,60)),.3),('wave fast','a*sin(b*x+c)',sp,(3,60,2),np.linspace(0,10,500),.4),('wave very fast','a*sin(b*x)+c',sc,(3,250.37,1),np.linspace(0,10,2000),.4),
  ('wave damped','a*exp(-b*x)*sin(c*x)',lambda x,a,b,c:a*np.exp(-b*x)*np.sin(c*x),(4,.1,.8),np.arange(30.),.1),('wave squared','a*sin(b*x)^2+c',lambda x,a,b,c:a*np.sin(b*x)**2+c,(3,.4,1),np.arange(30.),.2)]: add(n,'equation',f,q,x,f(x,*q)+R.normal(0,sd,len(x)),eq=eq)
def mdl(F,n,two=False):
    def f(t,*q):
        s=solve_ivp(lambda t,y:F(t,y,q),(t[0],t[-1]),q[n:] if len(q)>n+1 else [q[n],0],t_eval=t,rtol=1e-10,atol=1e-12,method='LSODA')
        if s.y.shape[1]!=len(t): return np.full(len(t)*(2 if two else 1),1e6)
        return s.y.ravel() if two else s.y[0]
    return f
F=lambda t,y,q:[q[0]*y[0]*(1-y[0]/q[1]),0]; f=mdl(F,2); t=np.linspace(0,12,20); add('ode logistic','model',f,[.8,50,2],t,f(t,.8,50,2)+R.normal(0,1,20),eq=['a x (1 - x/b)','0'],epsfcn=1e-9)
F=lambda t,y,q:[y[1],-q[0]*y[1]-q[1]*y[0]]; f=mdl(F,2); t=np.linspace(0,15,50); add('ode spring','model',f,[.3,2,1,0],t,f(t,.3,2.2,1.5,.1)+R.normal(0,.05,50),eq=['y','-a y - b x'],epsfcn=1e-9)
F=lambda t,y,q:[q[0]*y[0]-q[1]*y[0]*y[1],-q[2]*y[1]+.02*y[0]*y[1]]; f=mdl(F,3,True)
# Hudson Bay lynx and hare, 1900 to 1920
t=np.arange(0,21.); hare=[30,47.2,70.2,77.4,36.3,20.6,18.1,21.4,22,25.4,27.1,40.3,57,76.6,52.3,19.5,11.2,7.6,14.6,16.2,24.7]; lynx=[4,6.1,9.8,35.2,59.4,41.7,19,13,8.3,9.1,7.4,8,12.3,19.5,45.7,51.1,29.7,15.8,9.7,10.1,8.6]
F=lambda t,y,q:[q[0]*y[0]-q[1]*y[0]*y[1],-q[2]*y[1]+.024*y[0]*y[1]]; f=mdl(F,3,True); add('lynx','model',f,[.5,.026,.9,30,5],t,[hare,lynx],eq=['a x - b x y','0.024 x y - c y'],two=True,epsfcn=1e-9)
print(json.dumps(out))
