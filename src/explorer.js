//#part chart
/* ---------- Nodes and Batch explorer: one chart, one rail, like every other page ---------- */
const mapPanel=node('div','panel labPanel mapPanel'),batchPanel=node('div','panel labPanel batchPanel');mapPanel.id='tb-map';batchPanel.id='tb-batch';
const exploring=focus=>{if(usingBatch)mode==='nodes'?renderMap(focus):renderBatchChart()};
const short=v=>v==null?'none':v.toFixed(v<.01?4:3),metricName=()=>analysis.metric==='Gain CV'?'gain CV':'squared gain CV',shockName=v=>v?'shock '+v:'no shock';
const settingsText=g=>shockName(g.shock)+' · '+g.areas.toLocaleString('en-US')+' areas';
const runsText=g=>{const n=validCount(g),of=g.values.length;return (n===of?'':n.toLocaleString('en-US')+' of ')+of.toLocaleString('en-US')+' runs'};
const roundUp=v=>{const p=10**Math.floor(Math.log10(v));return p*[1,1.5,2,2.5,3,4,5,6,8,10].find(k=>k*p>=v-1e-12)};
const svgAt=(host,type,props,text)=>{const e=document.createElementNS('http://www.w3.org/2000/svg',type);for(const k in props)e.setAttribute(k,props[k]);if(text!=null)e.textContent=text;host.append(e);return e};
/* Bars of one group. The scale covers the group and the untouched baseline, so a shift is a real shift. */
function hist(g,{w=760,h=331,bins=36,marker=null}={}){
 const a=statCard(g).a,top=Math.max(statCard(g).high||0,statCard(lookup('A03')).high||0)||1,D=roundUp(top*1.08),l=34,r=w-12,t=10,b=h-40,count=Array(bins).fill(0);
 for(const v of a)count[Math.max(0,Math.min(bins-1,Math.floor(v/D*bins)))]++;
 const Y=roundUp(Math.max(4,...count)),box=node('div','hist'),svg=svgAt(box,'svg',{viewBox:'0 0 '+w+' '+h,width:w,height:h,role:'img','aria-label':'How many runs gave each '+metricName()+', group '+g.id});
 for(const y of [0,.5,1]){const v=Y*y;if(v%1)continue;svgAt(svg,'line',{x1:l,x2:r,y1:b-(b-t)*y,y2:b-(b-t)*y,class:'gridline'});svgAt(svg,'text',{x:l-7,y:b-(b-t)*y+4,'text-anchor':'end'},v)}
 const bw=(r-l)/bins;count.forEach((v,j)=>{if(v)svgAt(svg,'rect',{x:l+bw*j+Math.min(1.5,bw*.1),y:b-(b-t)*v/Y,width:bw-Math.min(3,bw*.2),height:(b-t)*v/Y,rx:Math.min(3,bw*.2),class:'histbar'})});
 const steps=w<300?2:4;for(let i=0;i<=steps;i++)svgAt(svg,'text',{x:l+(r-l)*i/steps,y:b+17,'text-anchor':i===steps?'end':'middle'},+(D*i/steps).toPrecision(3));
 svgAt(svg,'text',{x:(l+r)/2,y:h-5,'text-anchor':'middle'},metricName());
 const mark=svgAt(svg,'g',{class:'run-mark'}),line=svgAt(mark,'line',{y1:t,y2:b,class:'run-marker'}),knob=svgAt(mark,'circle',{r:8,cy:t+8});
 box.mark=m=>{const on=m?.value!=null;mark.style.display=on?'':'none';if(on){const x=l+Math.min(1,m.value/D)*(r-l);line.setAttribute('x1',x);line.setAttribute('x2',x);knob.setAttribute('cx',x)}};box.mark(marker);
 box.at=x=>{const k=svg.getBoundingClientRect();return Math.max(0,((x-k.left)*w/k.width-l)/(r-l)*D)};return box;
}
/* A tiny picture of the same runs, for a node on the map. Every node shares one scale. */
function glyphOf(values){
 const bins=28,D=index.histogram(groups[0],analysis.metric).domain,c=Array(bins).fill(0);for(const v of values)c[Math.max(0,Math.min(bins-1,Math.floor(v/D*bins)))]++;
 const m=Math.max(1,...c),v=node('span','cluster-orbit'),s=svgAt(v,'svg',{viewBox:'0 0 140 30',preserveAspectRatio:'none'});v.setAttribute('aria-hidden','true');
 c.forEach((n,j)=>{if(n)svgAt(s,'rect',{x:j*5+.5,y:30-28*n/m,width:4.4,height:28*n/m})});return v;
}
let xk={},xcustom=new Map();
/* The controls are made once and only shown, hidden or updated, so an open panel stays open. */
function explorerControls(){
 const redraw=()=>exploring(),options=(name,list,act)=>{const f=pick(labside,name,list,null,act);f.set=v=>all('input',f).forEach((r,i)=>{r.checked=list[i][0]===v});return f};
 if(!xk.metric){
  const settings=(shock,n)=>{const g=groups.find(g=>!g.parent&&g.shock===shock&&g.areas===n);if(g){openedGroup=g.id;chartRun=null;redraw();storeRoute('replace')}},cur=()=>{const g=lookup(openedGroup)||lookup('A03');return g};
  xk.shock=options('True shock',shocks.map(v=>[v,v?String(v):'none']),v=>settings(v,cur().areas));
  xk.areas=options('Areas',areas.map(v=>[v,v.toLocaleString('en-US')]),v=>settings(cur().shock,v));
  xk.view=options('Show',[['canvas','map'],['list','list']],v=>{mapMode=v;clusterFocus=v==='list'?null:clusterFocus;redraw();if(v!=='list')driftEnter()});
  xk.group=options('Group by',[['Settings','areas'],['Shock first','true shock']],v=>{analysis.group=v;redraw()});
  xk.sort=options('Sort by',[['Cohort','name'],['Median','highest median']],v=>{analysis.sort=v;redraw()});
  xk.metric=options('Metric',[['Gain CV','gain CV'],['Squared gain CV','squared']],v=>{analysis.metric=v;analysis.threshold=0;redraw()});
  const shift=slider(labside,{name:'Shift from A03',min:0,max:1,step:.01,value:analysis.threshold,show:v=>v?v.toFixed(2)+' or more':'any',act:v=>{if(v!==analysis.threshold){analysis.threshold=v;redraw()}}});xk.shift=shift.box;xk.shift.set=v=>{if(shift.value!==v)shift.set(v)};
  const action=(k,text,act)=>{xk[k]=labside.appendChild(button(text,act))};
  action('back','Back to groups',()=>{clusterFocus=null;activeBand=null;previewRun=null;runPage=0;renderMap(true)});
  action('clear','Clear run',()=>{chartRun=null;redraw();storeRoute('replace')});
  action('onMap','Show on map',()=>{const id=(lookup(openedGroup)||lookup('A03')).id;activeNode=id;pinned=true;clusterFocus=null;activeBand=null;previewRun=null;runPage=0;enterExplorer('nodes')});
  action('base','Start over',()=>{openedGroup='A03';chartRun=null;redraw();storeRoute()});
  action('batch','New batch',()=>planBatch(mode==='nodes'?activeNode:openedGroup));
  action('add','Add control',()=>customDialog());
  action('edit','Edit controls',()=>customList());
  action('undo','Undo removal',()=>{customs.push(undoControl);if(undoControl.bind==='minimum')analysis.minimum=undoControl.val;undoControl=null;save('sliders',customs);redraw()});
 }
 const inNodes=mode==='nodes',band=inNodes&&mapMode!=='list'&&!!clusterFocus,g=lookup(openedGroup)||lookup('A03'),show=(k,on)=>{if(xk[k].hidden===on)xk[k].hidden=!on};
 show('shock',!inNodes);show('areas',!inNodes);show('view',inNodes);show('group',inNodes&&mapMode!=='list'&&!band);show('sort',inNodes&&mapMode==='list');show('shift',inNodes&&!band);show('back',band);show('clear',!inNodes&&!!chartRun);show('onMap',!inNodes);show('base',!inNodes&&g.id!=='A03');show('add',inNodes);show('edit',inNodes&&customs.length>0);show('undo',inNodes&&!!undoControl);
 xk.batch.disabled=!!running;xk.shock.set(g.shock);xk.areas.set(g.areas);xk.view.set(mapMode);xk.group.set(analysis.group);xk.sort.set(analysis.sort);xk.metric.set(analysis.metric);xk.shift.set(analysis.threshold);
 const live=new Set();
 for(const c of customs){
  const key=[c.id,c.name,c.bind,c.min,c.max,c.step].join('|'),val=c.bind==='minimum'?analysis.minimum:c.val;live.add(key);
  if(!xcustom.has(key)){const s=slider(labside,{name:c.name,min:c.min,max:c.max,step:c.step,value:val,show:v=>Math.round(v).toLocaleString('en-US')+(c.bind==='minimum'?' runs':' pairs'),act:v=>{const item=customs.find(x=>x.id===c.id);if(!item||item.val===v&&(c.bind!=='minimum'||analysis.minimum===v))return;item.val=v;save('sliders',customs);if(c.bind==='minimum'){analysis.minimum=v;redraw()}}}).count(true);xk.back.before(s.box);xcustom.set(key,s)}
  const s=xcustom.get(key);s.box.hidden=!inNodes;if(s.value!==val)s.set(val);
 }
 for(const [k,s] of xcustom)if(!live.has(k)){s.box.remove();xcustom.delete(k)}
}
const explorerAnswer=()=>{if(mode==='nodes'){const g=lookup(pinned?activeNode:'')||null;return g?{name:g.id+' median '+metricName(),value:short(statCard(g).mid)}:{name:'groups shown',value:String(visibleGroups.size)}}const g=lookup(openedGroup)||lookup('A03');return {name:'median '+metricName(),value:short(statCard(g).mid)}};
let batchWidth=0;
const batchHeight=(w,seat)=>{const h=Math.round(w<420?w*1.02:Math.max(240,Math.min(innerHeight-575,w*.45,420)));return traceRoom.short()?Math.max(traceRoom.free?96:120,Math.min(w<420?h:Math.max(h,400),Math.floor(traceRoom(seat)-10))):h};
function renderBatchChart(){
 const g=lookup(openedGroup)||lookup('A03');mapPanel.remove();if(!batchPanel.isConnected)lab.replaceChildren(batchPanel);
 const answer=node('div','labAnswer'),big=node('span','labBig'),unit=node('span','labUnit'),seat=node('div','histSeat');arrivalTag=null;
 batchPanel.replaceChildren(answer,node('p','labSub',g.id+' · '+settingsText(g)+' · '+runsText(g)),seat);answer.append(big,unit);big.textContent=short(statCard(g).mid);unit.textContent='median '+metricName();explorerControls();
 /* measured from its place at the top, before the panel centres it */seat.style.marginBlock='0';batchWidth=seat.clientWidth;const w=Math.max(160,Math.round(batchWidth)),tall=batchHeight(w,seat);seat.style.marginBlock='';const box=hist(g,{w,h:tall,bins:w<420?22:40}),svg=q('svg',box);seat.append(box);
 const slots=index.bands(g).flat(),place=()=>chartRun?.group===g.id?slots.indexOf(chartRun.position):-1;
 const paint=()=>{const m=chartRun?.group===g.id?index.run(g,chartRun.position,analysis.metric):null;box.mark(m);big.textContent=short(m?m.value:statCard(g).mid);unit.textContent=m?metricName()+', seed '+m.seed:'median '+metricName();svg.setAttribute('aria-valuenow',String(place()+1));svg.setAttribute('aria-valuetext',m?'Seed '+m.seed+', '+metricName()+' '+short(m.value):'No run chosen, median '+short(statCard(g).mid));xk.clear.hidden=!m};
 if(slots.length){
  const value=i=>index.run(g,i,analysis.metric).value,take=k=>{chartRun={group:g.id,position:slots[Math.max(0,Math.min(slots.length-1,k))]};paint()},near=x=>{const v=box.at(x);let k=0;slots.forEach((s,i)=>{if(Math.abs(value(s)-v)<Math.abs(value(slots[k])-v))k=i});take(k)};
  for(const [k,v] of Object.entries({role:'slider',tabindex:0,'aria-valuemin':1,'aria-valuemax':slots.length}))svg.setAttribute(k,v);svg.setAttribute('aria-label','Runs of '+g.id+' in order of '+metricName());
  let held=false;svg.addEventListener('pointerdown',e=>{if(e.button)return;held=true;svg.setPointerCapture(e.pointerId);near(e.clientX)});svg.addEventListener('pointermove',e=>{if(held)near(e.clientX)});
  for(const e of ['pointerup','pointercancel'])svg.addEventListener(e,()=>{if(held){held=false;storeRoute('replace')}});
  svg.addEventListener('keydown',e=>{const d={ArrowRight:1,ArrowUp:1,ArrowLeft:-1,ArrowDown:-1,PageUp:10,PageDown:-10,Home:-1e9,End:1e9}[e.key];if(!d)return;e.preventDefault();take((place()<0?slots.length>>1:place())+d);storeRoute('replace')});
 }
 paint();
}
//#part place
let mapNarrow=false;
/* Where each group sits: one column a setting, one row the other. Saved batches get rows of their own below. */
function mapPlan(){
 const byShock=mapNarrow||analysis.group==='Shock first',cols=byShock?shocks:areas,rows=byShock?areas:shocks,at=new Map(),used=cols.map(()=>0);let R=rows.length;
 for(const g of groups){const c=cols.indexOf(byShock?g.shock:g.areas);let r=rows.indexOf(byShock?g.areas:g.shock);if(g.parent){r=rows.length+used[c]++;R=Math.max(R,r+1)}at.set(g.id,[c,r])}
 const head=mapNarrow&&!traceRoom.short()?36:32,roomy=mapNarrow?96:rows.length>4?80:94,cell=traceRoom.short()?Math.max(mapNarrow?58:44,Math.min(roomy,Math.floor((traceRoom(graph)-head-20)/R))):roomy,bare=mapNarrow&&cell<68,H=head+R*cell+(bare?2:6),left=mapNarrow?0:traceRoom.side()?80:92,slim=!mapNarrow&&traceRoom.side()&&(graph.clientWidth-left)/cols.length<80;
 return {byShock,cols,rows,R,at,head,cell,bare,slim,H,left,across:mapNarrow&&analysis.group!=='Shock first'};
}
//#part preview
function renderPreview(){
 if(!previewEl)return;const id=pinned?activeNode:peek;const g=lookup(id||'');previewEl.hidden=!g;if(!g){q('.preview-leader',previewEl.parentNode)?.remove();return;}
 const focus=previewEl.contains(document.activeElement),filtered=!visibleGroups.has(g.id),priorRunScroll=q('.run-rows',previewEl)?.scrollTop||0;previewEl.replaceChildren();
 const header=node('div','figurehead');header.append(node('strong','',g.id+' · '+short(statCard(g).mid)),button('Close',()=>closePreview(true),'minor'));
 const runRow=pinned&&previewMode==='runs'&&previewRun!=null?index.run(g,previewRun,analysis.metric):null;
 previewEl.append(header,node('p','nodeFacts',settingsText(g)+' · '+runsText(g)),hist(g,{w:270,h:132,bins:24,marker:runRow}));
 if(g.parent)previewEl.append(node('p','nodeFacts','Median change from '+g.parent+' '+(g.result.m<0?'−':'+')+Math.abs(g.result.m).toFixed(4)+' · '+g.result.n.toLocaleString('en-US')+' pairs'));
 const openChart=button('Open in chart',()=>{rememberEntry();arrivalTag=g.id;openedGroup=g.id;chartRun=runRow?{group:g.id,position:runRow.index}:null;mode='chart';motion?.reset('drift-lanes');renderDesk();storeRoute();title.focus({preventScroll:true});settleWorkspace('switch')},'primary');
 if(filtered)previewEl.append(button('Show this group',clearAnalysis,'minor'));
 else if(pinned){
  const actions=node('div','previewActions');actions.append(openChart,button('New batch from '+g.id,()=>planBatch(g.id),'minor'));
  if(mapMode==='canvas'&&clusterFocus!==g.id)actions.append(button('Explore gain bands',()=>{clusterFocus=g.id;activeBand=null;previewRun=null;runPage=0;pinned=false;peek=null;renderMap();q('[data-band="1"]',graph)?.focus({preventScroll:true})},'minor'));
  if(g.parent)actions.append(button('Export result',()=>shareBranch(g),'minor'));
  const modes=node('div','mapModes');modes.setAttribute('role','group');modes.setAttribute('aria-label','Detail');
  const changeMode=value=>{previewMode=value;renderPreview();q('[data-detail='+value+']',previewEl)?.focus({preventScroll:true})};
  for(const [value,label] of [['cohort','Summary'],['runs','Single runs']]){const b=button(label,()=>changeMode(value),'minor');b.dataset.detail=value;mark(b,previewMode===value);modes.append(b)}
  previewEl.append(actions,modes);
  if(previewMode==='runs'){
   const subset=activeBand!=null&&clusterFocus===g.id?index.bands(g)[activeBand]:null,available=subset?subset.length:g.values.length;
   if(subset)previewEl.append(node('p','nodeFacts',bandNames[activeBand]+' · '+available+' runs'));
   const limit=20,pages=Math.max(1,Math.ceil(available/limit));runPage=Math.max(0,Math.min(runPage,pages-1));
   const rows=node('div','run-rows');rows.setAttribute('role','group');rows.setAttribute('aria-label','Single runs');
   for(let j=runPage*limit;j<Math.min(available,(runPage+1)*limit);j++){
    const n=subset?subset[j]:j,r=index.run(g,n,analysis.metric),item=button('Seed '+r.seed+' · '+(r.value?.toFixed(4)??'no result'),()=>{previewRun=n;renderPreview();q('[data-run-position="'+n+'"]',previewEl)?.focus({preventScroll:true})},'minor');
    item.dataset.runPosition=n;mark(item,previewRun===n);rows.append(item);
   }
   const page=node('div','pager'),turn=delta=>{runPage+=delta;renderPreview();q('[data-run-page="'+delta+'"]',previewEl)?.focus({preventScroll:true})};
   const prev=button('‹ Earlier',()=>turn(-1),'minor'),next=button('Later ›',()=>turn(1),'minor');prev.dataset.runPage=-1;next.dataset.runPage=1;prev.disabled=runPage===0;next.disabled=runPage===pages-1;
   page.append(prev,node('small','',(runPage+1)+' / '+pages),next);previewEl.append(rows,page);rows.scrollTop=priorRunScroll;
  }
 }
 previewEl.classList.toggle('pinned-preview',pinned);previewEl.classList.toggle('list-preview',mapMode==='list');placePreview(g);
 if(focus){if(filtered||!pinned)q('button.minor',previewEl)?.focus();else openChart.focus()}
}
//#part map
function renderMap(focus=false){
 batchPanel.remove();if(!mapPanel.isConnected)lab.replaceChildren(mapPanel);
 const listMode=mapMode==='list',map=node('div','mapLayout');graph=node('div',listMode?'nodeList':'nodeGraph');graph.setAttribute('role','group');graph.setAttribute('aria-label','Groups of runs');
 mapPanel.replaceChildren(map);map.append(graph);mapNarrow=graph.clientWidth<(traceRoom.side()?300:420);const wide=graph.clientWidth,plan=mapPlan();graph.classList.toggle('narrow',mapNarrow);graph.style.height=plan.H+'px';graph.classList.toggle('bare',plan.bare||plan.slim);graph.style.setProperty('--glyph',Math.max(16,Math.min(36,plan.cell-(mapNarrow?plan.bare?30:44:24)))+'px');graph.style.setProperty('--node-w',Math.min(104,(graph.clientWidth-plan.left)/plan.cols.length-24)+'px');
 const svg=svgAt(graph,'svg',{viewBox:'0 0 100 100',preserveAspectRatio:'none','aria-hidden':'true'});
 const valid=index.select(groups,analysis);visibleGroups=new Set(valid.map(g=>g.id));
 const focusedCluster=!listMode&&clusterFocus&&visibleGroups.has(clusterFocus)?lookup(clusterFocus):null;
 const x=c=>plan.left+(wide-plan.left)*(c+.5)/plan.cols.length,y=r=>plan.head+(r+.5)*plan.cell+(plan.bare?6:0),pct2=(v,of)=>100*v/of;
 if(focusedCluster){
  graph.classList.add('bandsGraph');graph.append(node('b','mapHead bandHead',focusedCluster.id+' · '+settingsText(focusedCluster)));
  index.bands(focusedCluster).forEach((slots,i)=>{
   const b=button('',()=>{activeNode=focusedCluster.id;pinned=true;activeBand=i;previewMode='runs';previewRun=null;runPage=0;renderMap();q('[data-band="'+i+'"]',graph)?.focus({preventScroll:true})},'cohort band'),v=slots.map(n=>index.run(focusedCluster,n,analysis.metric).value);
   b.dataset.band=i;b.setAttribute('aria-label',bandNames[i]+', '+slots.length+' runs, '+short(v[0])+' to '+short(v.at(-1)));b.style.setProperty('--x',[18,50,82][i]+'%');b.style.setProperty('--y','50%');
   b.append(glyphOf(v),node('strong','',bandNames[i]),node('small','',v.length?short(v[0])+' to '+short(v.at(-1)):'no runs'));if(activeBand===i)b.classList.add('picked');graph.append(b);
  });
 }else if(!listMode){
  const label=(text,X,Y,cls)=>{const b=node('b','mapHead '+(cls||''),text);b.style.left=X+'px';b.style.top=Y+'px';graph.append(b)},areaName=v=>v.toLocaleString('en-US');
  if(plan.byShock&&mapNarrow)label('True shock',4,0,'mapAxis');
  if(plan.slim&&!plan.byShock)label('areas',4,6,'mapRow');
  plan.cols.forEach((v,c)=>label(plan.byShock?(mapNarrow?(v||'none'):shockName(v)):areaName(v)+(plan.slim?'':' areas'),x(c),mapNarrow?17:6,'mapCol'));
  plan.rows.forEach((v,r)=>label(plan.byShock?areaName(v)+' areas':shockName(v),4,mapNarrow?plan.head+r*plan.cell:y(r)-16,'mapRow'));
  if(plan.R>plan.rows.length)label('saved',4,mapNarrow?plan.head+plan.rows.length*plan.cell:y(plan.rows.length)-16,'mapRow');
  /* one faint line joins the groups that share a setting */
  const sets=new Map();for(const g of valid){if(g.parent)continue;const k=plan.at.get(g.id)[plan.across?1:0];if(!sets.has(k))sets.set(k,[]);sets.get(k).push(g)}
  for(const set of sets.values())if(set.length>1){if(plan.across){const X=set.map(g=>x(plan.at.get(g.id)[0])),Y=y(plan.at.get(set[0].id)[1])-8;svgAt(svg,'path',{d:'M '+pct2(Math.min(...X),wide)+' '+pct2(Y,plan.H)+' H '+pct2(Math.max(...X),wide),class:'settingsLink','vector-effect':'non-scaling-stroke'})}else svgAt(svg,'path',{d:'M 0 0',class:'settingsLink','vector-effect':'non-scaling-stroke','data-nodes':set.map(g=>g.id).join(' ')})}
 }else{const head=node('div','listHead');for(const t of ['Group','Settings','Median'])head.append(node('b','',t));graph.append(head)}
 for(const g of focusedCluster?[]:valid){
  const [c,r]=plan.at.get(g.id),mid=short(statCard(g).mid);
  if(g.parent&&visibleGroups.has(g.parent)&&!listMode){const [u,v]=plan.at.get(g.parent);svgAt(svg,'line',{x1:pct2(x(u),wide),y1:pct2(y(v),plan.H),x2:pct2(x(c),wide),y2:pct2(y(r),plan.H),'vector-effect':'non-scaling-stroke'})}
  const b=button('',()=>reveal(g.id,true),'cohort');b.dataset.cohort=g.id;b.style.setProperty('--x',pct2(x(c),wide)+'%');b.style.setProperty('--y',pct2(y(r),plan.H)+'%');b.setAttribute('aria-label',g.id+', '+settingsText(g)+', median '+metricName()+' '+mid+', '+runsText(g));
  b.append(glyphOf(statCard(g).a),node('strong','',g.id));if(listMode)b.append(node('span','nodeFacts',settingsText(g)));b.append(node('small','',mid));
  if(activeNode===g.id&&pinned)b.classList.add('picked');b.setAttribute('aria-pressed',String(pinned&&activeNode===g.id));b.setAttribute('aria-controls','tb-node-preview');
  b.addEventListener('pointerenter',e=>{clearTimeout(b._hide);if(e.pointerType==='mouse')reveal(g.id,false)});
  b.addEventListener('pointerleave',()=>{if(!pinned){clearTimeout(b._hide);b._hide=setTimeout(()=>{if(!pinned&&peek===g.id&&!b.matches(':hover')&&!previewEl.matches(':hover')&&!previewEl.contains(document.activeElement)){peek=null;renderPreview()}},280)}});
  b.addEventListener('focus',()=>{if(b.matches(':focus-visible'))reveal(g.id,false)});
  b.addEventListener('blur',()=>{setTimeout(()=>{if(!pinned&&peek===g.id&&!b.matches(':hover')&&!previewEl?.contains(document.activeElement)){peek=null;renderPreview()}},90)});
  graph.append(b);
 }
 if(running&&!focusedCluster&&!listMode){const queued=node('div','pending-cluster','Batch running');queued.setAttribute('role','status');graph.append(queued)}
 if(!valid.length){const empty=node('div','noNodes');empty.append(node('p','','No group is that far from A03.'),button('Show all groups',clearAnalysis));graph.append(empty)}
 previewEl=node('aside','nodePreview sheet');previewEl.id='tb-node-preview';previewEl.setAttribute('aria-label','Chosen group');
 previewEl.addEventListener('pointerleave',()=>{if(!pinned&&!graph?.matches(':hover')&&!previewEl.contains(document.activeElement)){peek=null;renderPreview()}});
 map.classList.toggle('list-layout',listMode);map.append(previewEl);
 graph.scrollTop=mapPositions[mapMode]||0;const viewMode=mapMode;graph.addEventListener('scroll',()=>{mapPositions[viewMode]=graph.scrollTop},{passive:true});
 requestAnimationFrame(()=>{if(graph?.isConnected)choreo?.links(graph)});
 renderPreview();explorerControls();
 if(focus)q('[data-cohort="'+activeNode+'"]',graph)?.focus({preventScroll:true});
}
/* A turned phone or a resized window gets a map and bars of the right shape. */
document.addEventListener('tb-room',()=>{if(usingBatch&&screen==='workspace'&&mode!=='nodes'&&q('.histSeat',batchPanel))renderBatchChart()});
new ResizeObserver(()=>{if(!usingBatch||screen!=='workspace')return;if(mode==='nodes'){if(graph?.isConnected&&graph.clientWidth&&Math.abs(graph.clientWidth-(mapPanel.wide||0))>1){const first=!mapPanel.wide;mapPanel.wide=graph.clientWidth;if(!first)requestAnimationFrame(()=>renderMap())}}else{const w=q('.histSeat',batchPanel)?.clientWidth;if(w&&Math.abs(w-batchWidth)>1)requestAnimationFrame(()=>renderBatchChart())}}).observe(lab);
/* Plan and run a new batch: matched pairs against a group you choose. */
function planBatch(id){
 if(running)return;const from=lookup(id)||lookup('A03'),own=customs.find(c=>c.bind==='repeats');
 draft={base:from.id,shock:from.shock,areas:from.areas,n:own?own.val:Math.min(from.values.length,CAP),seed:from.seed,limit:draft?.limit||5};
 const d=dialog('New batch'),form=node('form'),line=node('p','batchLine'),go=node('button','primary','Run batch');go.type='submit';line.setAttribute('role','status');
 const sizes=[...new Set([100,500,1000,10000,100000,1e6,1e9,1e12,draft.n])].sort((a,b)=>a-b),bytes=n=>n>=1e9?(n/1e9).toLocaleString('en-US')+' TB':n>=1e6?n/1e6+' GB':n/1e3+' MB';
 const paint=()=>{const g=lookup(draft.base),same=draft.shock===g.shock,much=draft.n>CAP;line.textContent=much?'About '+bytes(draft.n)+'. This page runs up to '+CAP.toLocaleString('en-US')+'.':same?'Choose a different shock from '+g.id+'.':g.id+' '+shockName(g.shock)+' → '+shockName(draft.shock)+' · '+g.areas.toLocaleString('en-US')+' areas';go.disabled=much||same};
 const time=makeField('input','Time limit, seconds',null,draft.limit,(v,f)=>{if(Number.isInteger(+v)&&+v>=1&&+v<=30)draft.limit=+v;else f.reportValidity()},{type:'number',min:1,max:30,required:true});
 form.append(makeField('select','Compare with',groups.map(g=>[g.id,g.id+' · '+settingsText(g)]),draft.base,v=>{const g=lookup(v);draft.base=v;draft.areas=g.areas;draft.seed=g.seed;paint()}),makeField('select','True shock',shocks.map(v=>[v,v||'none']),draft.shock,v=>{draft.shock=+v;paint()}),makeField('select','Matched pairs',sizes.map(v=>[v,v.toLocaleString('en-US')]),draft.n,v=>{draft.n=+v;paint()}),time,line,go);
 form.onsubmit=e=>{e.preventDefault();if(go.disabled)return;const data={...draft};d.close();runPairs(data)};d.append(form);paint();presentDialog(d);
}
function customList(){
 const d=dialog('Edit controls');
 for(const c of customs){const row=node('div','customRow');row.append(node('b','',c.name),button('Edit',()=>{d.close();customDialog(c)},'minor'),button('Remove',()=>{undoControl=c;customs=customs.filter(x=>x.id!==c.id);if(c.bind==='minimum')analysis.minimum=1;save('sliders',customs);d.close();exploring()},'minor'));for(const b of all('button',row))b.setAttribute('aria-label',b.textContent+' '+c.name);d.append(row)}
 presentDialog(d);
}
