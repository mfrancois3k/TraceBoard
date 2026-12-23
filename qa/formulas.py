# Independent answers for the formula library, worked out from textbook definitions and not from src/formulas.js: python3 qa/formulas.py > qa/formulas.json
import json, math
from math import log, exp, pi
from fractions import Fraction as Q
from statistics import NormalDist
R=1.380649e-23*6.02214076e23; F=1.602176634e-19*6.02214076e23 # exact SI definitions
sigma=2*pi**5*1.380649e-23**4/(15*6.62607015e-34**3*299792458**2)
def decay(k,t,n=200000): # the logistic equation, solved in small steps
    y,h=10.,t/n
    for _ in range(n):
        f=lambda y:k*y*(1-y/1000); a=f(y);b=f(y+h*a/2);c=f(y+h*b/2);d=f(y+h*c);y+=h*(a+2*b+2*c+d)/6
    return y
people=1_000_000; ill=people//100; well=people-ill; tp=ill*Q(9,10); fn=ill-tp; tn=well*Q(95,100); fp=well-tn
a=NormalDist().inv_cdf(.975); b=.8416 # the entry shows 1.96 and 0.8416
level=lambda C,h:100/(1+(20/C)**h)
doses=sum(exp(-5/40*12*i) for i in range(200)) # what is left of every earlier dose
out={
'standard-error':math.sqrt(100/25),'margin':1.96*10*25**-.5,'effect-size':.5,'n-per-group':2*(1.96+b)**2/.25,
'design-effect':1+29*.05,'effective-sample':600/2.45,'se-proportion':math.sqrt(.21)/10,'se-difference':math.hypot(math.sqrt(.21)/10,math.sqrt(.16)/10),'pooled-sd':math.sqrt((19*100+29*144)/48),
'positive-predictive-value':float(tp/(tp+fp)),'negative-predictive-value':float(tn/(tn+fn)),'likelihood-ratio':float((tp/ill)/(fp/well)),'risk-ratio':.5,'odds-ratio':float(Q(1,9)/Q(1,4)),'number-needed-to-treat':10,'herd-immunity':2/3,'doubling-time':math.log2(math.e)**-1/.1,'steady-prevalence':.05,
'half-life':40/5*log(2),'starting-level':12.5,'auc':.8*12.5/(5/40),'steady-level':.8*500/5/12,'accumulation':doses,'cockcroft-gault':80*72/72,'dose-response':level(10,1.5),'cheng-prusoff':100/3,
'henderson-hasselbalch':4.76+log(2)/log(10),'beer-lambert':.5/5000*1e6,'dilution':.5,'arrhenius':exp(13*log(10)-80000/(R*298.15)),'nernst':1e3*R*310.15/F*(log(5)-log(140)),'gibbs':-50+298.15*.1,'ideal-gas':R*298.15/24.8e-3/1e3,
'michaelis-menten':100/(1+15/10),'competitive-inhibition':100/(1+45/10),'exponential-growth':100*math.e**3,'logistic-growth':decay(.5,10),'q10':2,'kleiber':70*math.sqrt(70*math.sqrt(70)),'hardy-weinberg':1-.7**2-.3**2,'qpcr':4,'species-area':10*math.sqrt(10),
'density':2.5,'pendulum-g':(2*pi/2.006)**2,'electric-power':24,'reynolds':1000*.05/.001,'stokes-settling':math.sqrt(1)*(2650-1000)*9.80665*(25e-6)**2*2/9/.001*1e3,'resolution':1.22*500e-9/.1*1e6,'radioactive-dating':5730,'heat-radiated':.95*sigma*300**4,
'compound-growth':float(1000*Q(105,100)**10),'present-value':float(1000/Q(105,100)**10),'icer':20000,'expected-cost':.2*500+.8*50}
print(json.dumps(out,indent=0))
