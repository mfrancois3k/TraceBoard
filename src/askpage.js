/* What the Assistant is told about a page: its title, its answer, its controls and its method, as they stand on the page. What came from a file stays here: the values, the names of columns and groups, and the scripts that hold them. */
const ASKFIRST=[['Half-life',()=>window.TraceFormula.open('half-life')],['How many areas do I need?',()=>{route('lab');lab2.show('plan')}],['An outbreak',()=>openSim('epidemic')]];
const seenOf=(s,host)=>[...host.querySelectorAll(s)].find(e=>e.getClientRects().length);
/* A piece of the page as text, with its formulas on one line. */
function spell(n){
 if(n.nodeType===3)return n.textContent.replace(/\s+/g,' ');if(n.nodeType!==1||n.hidden||n.matches('button,input,select,canvas,svg,.strip,.cells,.tc-rail,.tc-reel'))return '';
 const k=[...n.children],t=n.tagName.toLowerCase(),all=()=>[...n.childNodes].map(spell).join(''),wrap=x=>/^[\w.]+$/.test(x)?x:`(${x})`,kid=i=>spell(k[i]).trim();
 if(t==='mfrac')return `${wrap(kid(0))}/${wrap(kid(1))}`;if(t==='msqrt')return `sqrt(${all().trim()})`;if(t==='msup')return `${kid(0)}^${wrap(kid(1))}`;if(t==='msub')return `${kid(0)}_${kid(1)}`;if(t==='msubsup')return `${kid(0)}_${kid(1)}^${wrap(kid(2))}`;if(t==='sup')return '^'+wrap(all().trim());if(t==='sub')return '_'+all().trim();
 /* a list of values, or a small table: a row for each name */ if(t==='dl')return k.map((e,i)=>`${e.tagName==='DT'?k[i-1]?.tagName==='DT'?' | ':'\n':k[i-1]?.tagName==='DD'?' | ':': '}${spell(e).trim()||'–'}`).join('')+'\n';
 return /^(p|h2|h3|div|li|small|b)$/.test(t)?all()+(t==='b'||t==='small'?' ':'\n'):n.parentElement?.matches('.stack,.n')?all()+'\n':all();
}
const tidyText=t=>t.replace(/\u00a0/g,' ').replace(/\)(?=sqrt\()/g,')*').replace(/[ \t]+/g,' ').replace(/ *\n\s*/g,'\n').trim();
function askControls(){const r=seenOf('.tc-rail',document);return r?all('.tc-tab',r).filter(t=>t.getClientRects().length).map(t=>{const l=t.getAttribute('aria-label')||'',i=l.indexOf(': ');return[l.slice(0,i),l.slice(i+2)]}).filter(q=>q[0]):[]}
/* What can be opened: title, what it is, how. */
let askAll=null;const askList=()=>askAll||=[...TOOLCARDS.map(([k,t])=>[t,'Tool in the Lab',()=>{route('lab');lab2.show(k)}]),...SIMS.filter(d=>d.id!=='formula').map(d=>[d.title,'Simulation, '+catName(d.cat),()=>openSim(d.id)]),...shapes.map(f=>[f.title,'Gain CV chart, '+names[f.id],()=>open(f.id,f.key)]),...FORMULAS.LIST.map(e=>[e.name,`Formula, ${chapterOf(e)}: ${e.answer.replace(/_/g,' ')} from ${Object.entries(e.inputs).map(([k,i])=>i.label||k).join(', ')}`,()=>openFormula(e.id)])];
function askScene(){
 if(screen==='home'||screen==='charts')return{kind:'home',key:'home',list:askList(),first:ASKFIRST};
 const s={kind:'page',title:'',value:'',unit:'',sub:'',about:'',own:false,typed:[],notes:'',code:'',controls:askControls(),mark:''};
 if(screen==='sim'){
  const S=sims.sim,d=S.d;s.title=d.title;s.about=catName(d.cat);s.typed=d.fields.map(q=>[q[1],String(S.p[q[0]])]);s.own=!!S.data;
  if(S.err)s.why=S.err;else{const a=S.answer();[s.value,s.unit]=a;s.sub=a[2]||'';if(S.kept)s.sub+=`${s.sub&&' · '}kept beside it: ${S.kept.ans[0]} ${S.kept.ans[1]}`}
  if(!S.data)try{s.code=window.TraceCode.python(S)}catch{}else s.notes='The curve was fitted to the data by least squares.';
 }else if(screen==='lab'){
  const k=lab2.tab,t=lab2.tools[k],sub=()=>tidyText(seenOf('.labSub:not(.simGoal,.simKept)',labHost)?.textContent||''),big=()=>tidyText(seenOf('.labBig',labHost)?.getAttribute('aria-label')||seenOf('.labBig',labHost)?.textContent||'');s.title=t.title;s.about='Lab';
  if(k==='plan'){const P=t.P;s.value=t.S?t.run().value.replace(/ areas$/,''):'none';s.unit=t.S?'areas':'';s.sub=sub();s.own=!!(P.from||P.spread||P.tie);if(t.S)s.notes=t.methods().split(/(?<=\.)\s+(?=[A-Z])/).filter(q=>!/\b(?:our|the) data\b/.test(q)).join(' ')}
  else if(k==='sensitivity'){s.value=t.readout().value;s.unit='gain CV';s.code=t.texts().Python}
  else if(k==='data'){
   const r=t.result(),n=(x,d=3)=>String(+x.toFixed(d)),u=r.u;s.own=t.state().label!=='Made-up example';s.value=big();s.unit=tidyText(seenOf('.labUnit',labHost)?.textContent||'');s.sub=sub();s.mark=[r.raw,r.d.records,r.full].join();
   s.notes=[s.own?'':'The page shows a made-up example.',`${r.d.records} records in ${r.d.K} areas and ${r.d.G} groups.`,`Gain CV with the part that chance alone would give removed: ${n(r.fixed[7])} (95% interval ${n(r.lo,2)} to ${n(r.hi,2)}).`,`Design effect ${n(u.deff,2)}; the records are worth ${Math.round(u.N/u.deff)} independent ones.`,...r.effects.map((x,i)=>`Group ${i+2} minus group 1: ${+x.diff.toPrecision(3)}, 95% interval ${+x.lo.toPrecision(3)} to ${+x.hi.toPrecision(3)}, ${x.paired?'paired t test within areas':'Welch t test on area averages'}.`),`How it is tested: ${r.null0.length} blanks, in each of which every record falls on a random side of its group average; one-sided test at 5%, and areas may differ in noise.`].filter(Boolean).join('\n');
  }else{const R=window.TraceLab.runs();s.value=String(R.length||'none');s.unit='kept';s.notes=R.slice(0,12).map((r,i)=>`Run ${i+1}: ${r.kind}, ${r.value}`).join('\n');s.mark=R.map(r=>r.id).join()}
 }else{
  s.title=title.textContent;s.about='Gain CV, '+(usingBatch?'full run':names[current]);
  if(usingBatch){const a=explorerAnswer();s.value=a.value;s.unit=a.name;s.sub=tidyText(seenOf('.labSub',lab)?.textContent||'');s.mark=mode;s.notes='Each run is a made-up study of one setting, worked out beforehand. Gain CV says how far from round the matrix of a study is; the page shows how it is spread over the runs.'}
  else{const b=seenOf('.big',nbody);if(b){s.value=tidyText(b.textContent);s.unit=tidyText(q('small',b.parentElement)?.textContent||'')}const c=scenes[current];s.notes=tidyText(['h2','.must'].flatMap(k=>all(k,c)).map(spell).join('\n'));s.mark=selection[current]}
 }
 s.key=JSON.stringify([s.title,s.mark,s.own,s.typed,s.controls]);return s;
}
/* The page someone was on last, to go back to from Home. */
function askHere(){
 if(screen==='sim'){const k=simId;return[tidyText(q('h1',simHost).textContent),()=>openSim(k)]}
 if(screen==='lab'){const k=lab2.tab;return[lab2.tools[k].title,()=>{route('lab');lab2.show(k)}]}
 return screen==='workspace'?[title.textContent,()=>route('workspace')]:null;
}
