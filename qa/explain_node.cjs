// The parts of the Assistant that need no browser: node qa/explain_node.cjs prints example summaries and how well the number check does.
// The answers below were written by hand, the way Claude might put them: right ones, where nothing should be marked, and wrong ones, where the named number should be.
const fs=require('fs'),engine=require('./formula_node.cjs'),src=fs.readFileSync(__dirname+'/../src/explain.js','utf8').split('/* ---------- the panel ---------- */')[0]+'})();';
const window={TraceFormula:{parse:engine.parse,value:engine.value,engine}};new Function('window',src)(window);const A=window.TraceAsk;
// what the page hands over (TraceFormula.seen), made by hand
const seen=(text,{limit,item=null,out}={})=>{const R=engine.parse(text),a=out||R.lines.at(-1)?.name||R.names.at(-1),P=engine.plan(R,a),loose=P.all.length>0,w=loose?new engine.Work(P).finish():null,r=w&&w.stats?new engine.Rank(w).finish().shares:null;return{key:'k',P,recipe:engine.write(P.R),out:a,limit:limit??0,item,same:item?.answer===a,unit:item?.answer===a?item.unit:'',now:loose?null:engine.value(R,a),w,rank:r}};
const half={name:'Half-life',answer:'half_life',unit:'h',inputs:{CL:{label:'Clearance',unit:'L/h'},V:{label:'Volume',unit:'L'}},usual:'One compartment, first-order removal'};
const HL=()=>seen('CL = 5 ± 30%\nV = 40 ± 30%\nhalf_life = ln(2) * V / CL',{limit:8.3,item:half});
const PR=()=>seen('p = 20% ± 4 points\nhit = 500 ± 15%\nmiss = 50 ± 10%\nEV = p * hit + (1 - p) * miss',{limit:160});
const NO=()=>seen('a = 10 ± 1\nb = 5 ± 0.5\ny = a * b',{limit:55});
const EL=()=>seen('m = 48 ± 5\nc = 12 ± 1\nE = 12 * m * 0.8 - 5 * c',{limit:470});
const RIGHT=[
 [EL,'With the inputs at their middle:\n[[ E = 12*48*0.8 - 60 = 400.8 ]]\n[[ P(E > 470) = 7.6% ]]\n[[ P(E <= 470) = 0.92 ]]'],
 [HL,'The median half-life is 5.54 h, and 95% of the runs lie between 2.5 and 12.5 h. The mean, 6.05 h, sits above it because the long right tail pulls it up.'],
 [HL,'Line 1 says the clearance is about 5 L/h, give or take 30%. Line 2 does the same for the volume, 40 L. Line 3 divides the two and multiplies by ln(2), which is about 0.693.'],
 [HL,'Both inputs are lognormal. A quotient of two lognormals is lognormal again.\n[[ s_CL = sqrt(ln(1 + 0.3^2)) = 0.294 ]]\n[[ s = sqrt(2) * sqrt(ln(1 + 0.3^2)) = 0.415 ]]\n[[ mean = median * exp(s^2 / 2) ]]\nThe factor exp(s^2 / 2) is always above 1, so the mean is above the median.'],
 [HL,'There are 2 uncertain inputs and each has a share of 50%. Halving one spread leaves the other in place.'],
 [HL,'1. Clearance is how fast the body cleans the blood.\n2. Volume is how large the space is.\n3. The logarithm of 2 turns a rate into the time to halve.'],
 [HL,'The chance of more than 8.3 h is 17%, so 83% of the runs stay below it. The range is 10 h wide.'],
 [HL,'With first-order removal the amount falls as a power:\n[[ A = A0 * exp(-k * t) ]]\n[[ A0 / 2 = A0 * exp(-k * t_half) ]]\n[[ ln(2) = k * t_half ]]\n[[ t_half = ln(2) / k = ln(2) * V / CL ]]\nThe last step puts k = CL / V in.'],
 [HL,'The middle value follows from the middle inputs:\n[[ half_life = ln(2) * 40 / 5 = 5.55 ]]\nThe simulation gives 5.54, the same up to the randomness of 100,000 runs.'],
 [HL,'What is right: you see that both inputs matter equally. What is missing: why the upper end, 12.5 h, is further from the middle than the lower end, 2.5 h. What happens to a quotient when the lower number gets small?'],
 [HL,'About 5.5 hours is typical, roughly 6 on average, and one run in 40 is above 12.5 h, because 2.5% lie in the upper tail.'],
 [HL,'The SD is 2.6 h, so the coefficient of variation is about 0.43, larger than the 30% of either input.'],
 [NO,'The middle answer is 50 and the SD about 7.1. For a product of independent inputs the relative variances add:\n[[ Var = a^2 * s_b^2 + b^2 * s_a^2 + s_a^2 * s_b^2 ]]\n[[ Var = 10^2 * 0.5^2 + 5^2 * 1^2 + 1^2 * 0.5^2 = 50.25 ]]\n[[ SD = sqrt(50.25) = 7.09 ]]'],
 [NO,'Both inputs have a spread of 10%: 1 out of 10 and 0.5 out of 5. That is why each drives half of the spread.'],
 [PR,'The chance p is 20%, give or take 4 points, which is 0.2 with an SD of 0.04 as a share. When it happens the cost is 500, otherwise 50.'],
 [PR,'The beta distribution keeps p between 0 and 1. A normal curve would allow a negative chance.\n[[ EV = 0.2 * 500 + (1 - 0.2) * 50 = 140 ]]'],
 [PR,'The derivative with respect to p is the difference of the two costs:\n[[ dEV_dp = hit - miss = 500 - 50 = 450 ]]\nOne point more of p therefore adds about 4.5.'],
 [HL,'CL is lognormal with a median of 5 L/h, and V has a median of 40 L. Their quotient has a median of 5.54 h and a mean of 6.05 h, with an SD of 2.6 h.'],
 [NO,'Input a has mean 10 and SD 1. Input b has mean 5 and SD 0.5. The product has mean 50 and SD 7.1.'],
 [HL,'The mean is above the median by 0.51 h, a factor of about 1.09. The median is about 5.5 h, the mean about 6 h.'],
 [HL,'17% of the runs are above 8.3 h, and 83% of the runs are below it. The probability of less than 8.3 h is 83%.'],
 [NO,'Its first-order SD follows from the slopes:\n[[ SD1 = sqrt((5 * 1)^2 + (10 * 0.5)^2) = 7.07 ]]\nSo the first-order SD is 7.07, a little below the simulated SD, 7.1.'],
 [NO,'An SD of 1 on a mean of 10 is a relative spread of 10%. The SD is about 7, so roughly 68% of the runs lie within 7 of 50.'],
];
const WRONG=[
 [EL,'[[ P(E > 470) = 2% ]]\n[[ P(470 > E) = 60% ]]\n[[ E = 12*48*0.8 - 70 = 390.8 ]]',['2%','60%','70']],
 [HL,'The mean would be 5.6 h.',['5.6']],[NO,'The SD would drop to 5.',['5']],
 [HL,'The SD is 5 h.',['5']],[HL,'The mean is 5.54 h.',['5.54']],[HL,'The median is 6.05 h.',['6.05']],[HL,'The 95% range is 2.6 to 12.5 h.',['2.6']],[HL,'95% of the results lie between 2.5 and 40 h.',['40']],[HL,'The chance of more than 8.3 h is 50%.',['50%']],[HL,'30% of the runs are above 8.3 h.',['30%']],[NO,'The mean is 10.',['10']],[HL,'[[ SD = 5 ]]',['5']],[HL,'The chance of less than 8.3 h is 17%.',['17%']],
 [HL,'The median half-life is 6.2 h.',['6.2']],[HL,'95% of the runs lie between 3.5 and 12.5 h.',['3.5']],[HL,'The chance of more than 8.3 h is 27%.',['27%']],
 [HL,'Clearance drives 70% of the spread and volume 50%.',['70%']],[HL,'The mean is 7 h, well above the median.',['7']],[HL,'The clearance is 5 L/h ± 20%.',['20%']],[HL,'The SD is 3.1 h.',['3.1']],
 [HL,'If the volume were 60 L, the half-life would be 8.32 h.',['60','8.32']],[HL,'The arithmetic is simple:\n[[ half_life = ln(2) * 40 / 5 = 6.55 ]]',['6.55']],[HL,'[[ s = sqrt(ln(1 + 0.3^2)) = 0.312 ]]',['0.312']],
 [NO,'[[ Var = 10^2 * 0.5^2 + 5^2 * 1^2 = 60 ]]',['60']],[NO,'The SD is 5, the sum of the two spreads times ten.',['5']],[PR,'The chance p lies between 5% and 35%.',['5%','35%']],[PR,'The expected cost is $185.',['185']],[HL,'The answer is −5.54 h.',['−5.54']],[NO,'The answer is 500, because 10 times 5 is 50.',['500']],
];
const marks=(f,t)=>{const L=A.ledger(f,[A.facts(f)]),out=[],P=A.pieces(t);for(const p of P)if(p.kind==='math'){const c=A.sums(p.text,L,[f.recipe]);if(c.wrong)out.push(c.wrong[0]);out.push(...c.left)}for(const p of P)if(p.kind!=='math')for(const s of p.items||[p.text])out.push(...A.odd(s,L).map(q=>s.slice(q.at,q.end).trim()));return out};
const count=t=>A.numbers(t).length;let falseMarks=0,total=0,caught=0,want=0;const notes=[];
for(const [f,t] of RIGHT){const m=marks(f(),t);falseMarks+=m.length;total+=count(t);if(m.length)notes.push('false mark: '+m.join(', ')+' in: '+t.slice(0,90).replace(/\n/g,' '))}
for(const [f,t,w] of WRONG){const m=marks(f(),t);want+=w.length;const hit=w.filter(x=>m.includes(x));caught+=hit.length;if(hit.length<w.length)notes.push('missed: '+w.filter(x=>!m.includes(x)).join(', ')+' in: '+t.slice(0,90)+' | marked '+m.join(', '))}
// what sentences say about a number, for seven recipes
const J=JSON.parse(fs.readFileSync(__dirname+'/sentences.json','utf8')),told={ok:[],bad:[]},made={};for(const k of ['ok','bad'])for(const [r,t] of J[k]){const f=made[r]||=seen(J.recipes[r],{limit:J.limits[r],...(r==='half'?{item:half}:{})}),L=A.ledger(f,[A.facts(f)]),m=A.odd(t,L).map(q=>t.slice(q.at,q.end));if((k==='ok')===!!m.length)told[k].push((m.join(' / ')||'missed')+' in: '+t)}
module.exports={told:{...told,of:[J.ok.length,J.bad.length]},A,seen,HL,NO,PR,half,engine,score:{falseMarks,total,caught,want,notes}};
if(require.main===module){console.log(`right answers: ${falseMarks} false marks among ${total} numbers in ${RIGHT.length} answers; wrong answers: ${caught} of ${want} wrong numbers marked`);notes.forEach(n=>console.log('  '+n));console.log('sentences:',told.ok.length,'of',J.ok.length,'right ones marked,',told.bad.length,'of',J.bad.length,'wrong ones missed',told.ok,told.bad);
 for(const [n,f] of Object.entries({mean:seen('X = 12 ± 4\ny = mean(X, 25)',{limit:12}),sum:seen('X = 12 ± 4\ny = 2 * sum(X, 30)',{limit:700}),both:seen('X = 12 ± 4\nn = 25\np = 3 ± 1%\ny = p * mean(X, n)',{limit:36}),one:seen('x = 100 ± 10\ntotal = x * 3',{limit:310}),none:seen('a = 2\ny = a * 3'),half:HL(),negative:seen('a = -5 ± 2\nb = 1 ± 1\ny = a - b',{limit:-5}),percent:seen('a = 40% ± 5 points\nb = 30% ± 5 points\nd = 100 * (a - b)',{limit:12,item:{name:'Risk difference',answer:'d',unit:'%',approx:true,usual:'At least 10 yes and 10 no per group'}}),negligible:seen('a = 10 ± 2\nb = 5 ± 0.01\nc = 3 ± 0.01\ny = a * b * c',{limit:180}),unstable:seen('a = 1 ± 1\nb = 0 ± 1\ny = a / b',{limit:2}),impossible:seen('a = 1 ± 1\ny = ln(a)',{limit:.5}),zero:seen('a = 2\ny = a / 0'),dollar:seen('dC = 2000 ± 20%\ndE = 0.1 ± 20%\nICER = dC / dE',{limit:25000,item:{name:'Cost per extra unit of health, ICER',answer:'ICER',unit:'$/QALY',usual:'Costs more and works better',inputs:{dC:{label:'Extra cost'},dE:{label:'Extra health'}}}})}))console.log('\n'+n+'\n'+A.summary(f).join('\n'));console.log('\n'+A.facts(HL()))}
