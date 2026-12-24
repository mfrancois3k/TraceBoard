/* Control rail: mini tabs on the right of the chart. A tab opens one small panel that drives the
   original control live. The original controls stay the single source of truth. */
(() => {
'use strict';
const q=(s,r=document)=>r.querySelector(s), all=(s,r=document)=>[...r.querySelectorAll(s)];
const make=(tag,cls='',text='')=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text)e.textContent=text;return e};
const button=(name,fn,cls='')=>{const b=make('button',cls,name);b.type='button';b.addEventListener('click',fn);return b};
const fire=(el,type)=>el.dispatchEvent(new Event(type,{bubbles:true}));
const labelText=e=>e?.getAttribute('aria-label')||e?.labels?.[0]?.textContent?.trim()||e?.textContent?.trim()||'';
const say=(el,t)=>{if(el&&el.textContent!==t)el.textContent=t};
const GLYPH={open:'M4 18v2h16v-2M12 16V4m-5 5 5-5 5 5',copy:'M9 9h11v11H9zM5 15H4V4h11v1',clear:'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13',example:'M4 5h16v14H4zM4 10h16M10 10v9',pause:'M8 5v14M16 5v14',play:'M8 5l11 7-11 7z',step:'M6 5l9 7-9 7zM18 5v14',fresh:'M20 11a8 8 0 1 0-2 6M20 5v6h-6',join:'M4 8h9m-3-3 3 3-3 3M4 16h15m-3-3 3 3-3 3',cancel:'M4 12h6m-3-3 3 3-3 3M20 12h-6m3-3-3 3 3 3',add:'M12 5v14M5 12h14',map:'M12 4v5M12 9H5v5M12 9h7v5M3 14h4v5H3zM17 14h4v5h-4zM10 14h4v5h-4zM12 9v5',edit:'M4 7h10m4 0h2M4 17h2m4 0h10M16 5v4M8 15v4',back:'M10 6l-6 6 6 6M4 12h16'};
const glyphFor=t=>/^(pause|stop)/i.test(t)?'pause':/one more/i.test(t)?'step':/^open/i.test(t)?'open':/copy/i.test(t)?'copy':/clear/i.test(t)?'clear':/example/i.test(t)?'example':/new data|new blanks|start over|start again/i.test(t)?'fresh':/^(new batch|add )/i.test(t)?'add':/on map/i.test(t)?'map':/^edit/i.test(t)?'edit':/^(back|undo)/i.test(t)?'back':/pushing/i.test(t)?'join':/cancel/i.test(t)?'cancel':'play';
const glyph=name=>{const s=make('span','tc-glyph');s.setAttribute('aria-hidden','true');s.innerHTML='<svg viewBox="0 0 24 24" focusable="false"><path d="'+GLYPH[name]+'"/></svg>';return s};
const HUES={Counts:'counts',Noise:'noise','Noise planted':'noise',Dependence:'dep','Planted gain CV':'dep','Planted dependence':'dep','Planted shock':'dep'};
function mount({desk,figure,controls,getSource,isActive,native:nativeHost,readout:readoutHost,choreo=window.TraceChoreo}){
 if(!desk||!figure||!controls||typeof getSource!=='function')throw new Error('Control rail: missing workspace hosts');
 const rail=make('section','tc-rail');rail.hidden=true;rail.setAttribute('aria-label','Chart controls');
 (nativeHost||q('#tb-native',figure)||q('.figurehead',figure)).after(rail);
 const voice=make('p','visually-hidden tc-voice');voice.setAttribute('role','status');rail.after(voice);
 let list=[],id='',panel=null,openKey=null,cell=null,frame=0,seq=0;const keys=new WeakMap();
 const keyOf=e=>{if(!keys.has(e))keys.set(e,String(++seq));return keys.get(e)};
 const visible=e=>!e.hidden&&!e.parentElement?.closest('[hidden]');
 function enumerate(){
  const seen=[],out=[];
  for(const n of all('.source,.slide,.toggle,fieldset,.eightPreset,button',controls)){
   if(!visible(n)||seen.some(p=>p.contains(n)))continue;
   const range=q('input[type=range]',n), sw=n.matches('button[role=switch]')?n:q('button[role=switch]',n), radios=all('input[type=radio]',n);
   const presets=n.matches('.eightPreset')?all('button',n):[], action=n.matches('button')&&!sw?n:null;
   if(!range&&!sw&&!radios.length&&!presets.length&&!action)continue;
   const name=(presets.length?'Presets':q('legend',n)?.textContent.trim()||q('label b',n)?.textContent.trim()||q('b',n)?.textContent.trim()||labelText(range)||labelText(sw)||labelText(n)||'Control').replace(/, strength$/,'');
   seen.push(n);out.push({n,range,sw,radios,presets,action,name,key:keyOf(n),kind:range?'range':radios.length?'radio':presets.length?'presets':sw?'switch':'action'});
  }
  return out;
 }
 const isOn=d=>d.sw?.getAttribute('aria-checked')!=='false';
 const presetName=b=>q('span',b)?.textContent.trim()||labelText(b);
 function valueOf(d){
  if(d.range)return (d.sw&&!isOn(d)?'Off':q('output',d.n)?.textContent.trim()||d.range.value);
  if(d.radios.length)return labelText(d.radios.find(e=>e.checked))||'Choose';
  if(d.presets.length){const b=d.presets.find(e=>e.getAttribute('aria-pressed')==='true');return b?presetName(b):'Custom'}
  if(d.sw)return isOn(d)?'On':'Off';
  return '';
 }
 /* A tab shows only the short value; the full sentence is in the panel and in the tab's accessible name. */
 /* One number, with its sign and its power of ten; of a value that starts with a number it is that one, never a number inside the unit, and a range keeps both ends. */
 const NUMBER='[±−+-]?\\$?[\\d.,]*\\d(?:e[-−+]?\\d+|\\s*×\\s*10[⁻⁰¹²³⁴⁵⁶⁷⁸⁹]+)?[×%°]?',LEADS=new RegExp('^'+NUMBER+'(?:\\s*(?:to|of|in|–)\\s*'+NUMBER+')?'),NUMBERS=new RegExp(NUMBER,'g');
 const brief=(d,tight)=>{const v=valueOf(d);if(/ points?$/.test(v))return tight?v.replace(/ points?$/,' pts'):v;/* percentage points are not percent: the unit is shortened, never dropped */if(!d.range||v==='Off'||(!tight&&/^[±−+-]?\$?\d/.test(v)))return v;const first=v.match(LEADS);if(first)return first[0].replace(/(\.\d*?)0+(?=\s*×\s*10)/,'$1').replace(/\.?\s*×\s*(?=10[⁻⁰¹²³⁴⁵⁶⁷⁸⁹])/,'×');const n=v.match(NUMBERS);if(!n)return v;const who=v.match(/^(?:group (\d)|([AB])) (?:has|is)/);return (who?(who[1]?'G'+who[1]:who[2])+' ':'')+n[n.length-1]};
 const fraction=r=>{const a=+r.min,b=+r.max;return b>a?Math.min(1,Math.max(0,(+r.value-a)/(b-a))):0};
 /* The miniature shows the kind of control and where it stands now. */
 function mini(d){
  const m=make('span','tc-mini tc-'+d.kind);m.setAttribute('aria-hidden','true');
  if(d.range){m.append(make('i','tc-line'),make('i','tc-knob'))}
  else if(d.sw)m.append(make('i','tc-knob'));
  else for(const x of d.radios.length?d.radios:d.presets){m.append(make('i','tc-pip'))}
  return m;
 }
 function paint(d){
  const t=q('[data-tb-control="'+d.key+'"]',rail);if(!t)return;
  if(d.action){const name=labelText(d.n);if(t.dataset.label!==name){t.dataset.label=name;say(q('.tc-name',t),name);q('.tc-glyph',t).replaceWith(glyph(glyphFor(name)))}t.disabled=d.n.disabled;return}
  {const m=q('small',t),v=brief(d);if(m.dataset.v!==v){m.dataset.v=v;delete m.dataset.fit;say(m,v)}}t.setAttribute('aria-label',d.name+': '+valueOf(d));t.classList.toggle('tc-off',!!d.sw&&!isOn(d));
  if(d.range)q('.tc-knob',t).style.transform='translateX('+(fraction(d.range)*100).toFixed(2)+'%)';
  const set=d.radios.length?d.radios.map(r=>r.checked):d.presets.length?d.presets.map(b=>b.getAttribute('aria-pressed')==='true'):null;
  if(set)all('.tc-pip',t).forEach((p,i)=>p.classList.toggle('on',set[i]));
 }
 /* A value that does not fit its final width shows only its number; the miniature beside it has given way first. */
 function fit(){const lean=rail.classList.contains('tc-tight'),at=rail.clientWidth+' '+lean+' '+getComputedStyle(rail).fontSize,m=list.filter(d=>d.range).map(d=>[d,q('[data-tb-control="'+d.key+'"] small',rail)]).filter(([,e])=>e?.clientWidth&&e.dataset.fit!==at);if(rail.dataset.at!==at){rail.dataset.at=at;all('.tc-long',rail).forEach(t=>t.classList.remove('tc-long'))}for(const [,e] of m){e.dataset.fit=at;if(e.dataset.small){delete e.dataset.small;e.style.removeProperty('font-size');e.style.removeProperty('white-space')}say(e,e.dataset.v)}
  const long=m.filter(([,e])=>{const r=document.createRange();r.selectNodeContents(e);return r.getBoundingClientRect().width>e.getBoundingClientRect().width+.05});/* It is never cut: a counted word may go; otherwise it is set a little smaller. A unit never goes: if that is not enough the value takes two lines. */
  for(const [d,e] of long){const r=document.createRange(),over=()=>{r.selectNodeContents(e);return r.getBoundingClientRect().width/e.getBoundingClientRect().width},px=parseFloat(getComputedStyle(e).fontSize),
    size=least=>{e.style.removeProperty('font-size');const k=over();if(k<=1.001)return true;e.dataset.small=1;e.style.setProperty('font-size',Math.max(least,Math.floor(20*px/k)/20)+'px','important');return over()<=1.001};
   if(/[a-z]{4}/.test(e.dataset.v))say(e,brief(d,true));if(size(11))continue;say(e,e.textContent.replace(/\s*×\s*(?=10[⁻⁰¹²³⁴⁵⁶⁷⁸⁹])/,'×'));if(size(11))continue;
   e.dataset.small=1;e.style.setProperty('white-space','normal','important');say(e,e.textContent.replace('×10',' ×10'));size(9)}
  /* Closed up, the value leaves the slider a real length: first it gives up its unit, then it takes the line below, and stays there. */
  let grew=false;if(lean){const slim=m.map(([d,e])=>[d,e,e.parentNode]).filter(([,,t])=>shortTrack(t));for(const [d,e] of slim)if(/[a-z]{4}/.test(e.dataset.v)/* a counted word may go; %, SD and the like never */)say(e,brief(d,true));for(const [,,t] of slim)if(shortTrack(t)&&!t.classList.contains('tc-scrub')){t.classList.add('tc-long');grew=true}}return grew}
 const shortTrack=t=>{const w=q('.tc-mini',t).offsetWidth;return w>0&&w<30};
 function refresh(){
  const source=getSource();if(source!==id){close(false);hush();id=source}
  const active=Boolean((!isActive||isActive())&&!desk.classList.contains('full'));if(!active)close(false);
  list=active?enumerate():[];const on=list.length>0;
  /* Very large text on a small screen: the controls go under the chart. */
  desk.classList.toggle('tc-stack',innerWidth/parseFloat(getComputedStyle(document.documentElement).fontSize)<18);
  /* two rails can share one desk: only the one in charge may clear the layout */
  if(on)desk.railOwner=rail;if(on||!desk.railOwner||desk.railOwner===rail)desk.classList.toggle('tb-precision-active',on);rail.hidden=!on;if(!on){native.style.removeProperty('--tc-pair');need=0;return}
  const signature=id+list.map(d=>d.key).join();
  if(rail.dataset.signature!==signature){
   rail.dataset.signature=signature;rail.replaceChildren();
   const sets=make('div','tc-sets'),acts=make('div','tc-acts');
   for(const d of list){
    const t=button('',()=>d.action?act(d):open(d),d.action?'tc-act':'tc-tab');t.dataset.tbControl=d.key;if(HUES[d.name])t.style.setProperty('--hue','var(--'+HUES[d.name]+')');
    if(d.action){t.append(glyph(glyphFor(labelText(d.n))),make('span','tc-name',labelText(d.n)));acts.append(t)}
    else{t.setAttribute('aria-haspopup','dialog');t.append(make('span','tc-name',d.name),mini(d),make('small'));if(d.range)scrub(t,d.key);sets.append(t)}
   }
   if(sets.children.length)rail.append(sets);if(acts.children.length)rail.append(acts);
  }
  list.forEach(paint);panel?.sync?.();align();
 }
 /* Drag a tab sideways and its value follows; a tap still opens the panel, and an up or down swipe still scrolls. */
 /* A wide range whose small values matter most gets a track that opens up towards the low end. */
 const spot=(r,v)=>((v-r.min)/(r.max-r.min))**(1/(r.dataset.curve||1)),valueAt=(r,u)=>+r.min+(r.max-r.min)*Math.min(1,Math.max(0,u))**(r.dataset.curve||1);
 function scrub(t,key){
  let from=null,moved=false;const d=()=>list.find(e=>e.key===key);
  t.addEventListener('pointerdown',e=>{moved=false;const c=d();if(e.button||!e.isPrimary||!c||c.range.disabled||panel)return;from={id:e.pointerId,x:e.clientX,y:e.clientY,v:spot(c.range,+c.range.value),w:Math.max(rail.classList.contains('tc-tight')?t.clientWidth-16:40,q('.tc-mini',t).clientWidth-10),on:false}});
  t.addEventListener('pointermove',e=>{if(!from||e.pointerId!==from.id)return;const dx=e.clientX-from.x,c=d();if(!c)return;
   if(!from.on){if(Math.abs(dx)<6||Math.abs(dx)<Math.abs(e.clientY-from.y))return;from.on=moved=true;from.x=e.clientX;t.setPointerCapture(from.id);t.classList.add('tc-scrub');if(c.sw&&!isOn(c))c.sw.click();return}
   setRange(c.range,valueAt(c.range,from.v+dx/from.w));refresh()});
  const end=()=>{from=null;t.classList.remove('tc-scrub')};t.addEventListener('pointerup',end);t.addEventListener('pointercancel',end);
  t.addEventListener('click',e=>{if(moved&&e.detail){moved=false;e.stopImmediatePropagation()}},true);
 }
 /* Chart and controls are one matched pair: same top, same bottom. Whichever needs more room sets the height;
    it only grows while a view is open, so nothing jumps during a drag. */
 const native=nativeHost||q('#tb-native',figure),charts=all('.scene .eq,.scene .panel,.labPanel',native);let need=0,needFor='';
 const edge=()=>rail.classList.toggle('tc-end',rail.scrollTop+rail.clientHeight>=rail.scrollHeight-4);rail.addEventListener('scroll',edge,{passive:true});
 function align(){settle();if(fit())settle()}
 function settle(){
  if(rail.hidden)return;if(desk.classList.contains('tc-stack')){rail.style.height=rail.style.marginTop='';native.style.removeProperty('--tc-pair');return}const c=(nativeHost?all('.labPanel',native):charts).find(e=>!e.classList.contains('tc-hold')&&e.getClientRects().length);if(!c)return;
  const lean=traceRoom.short(),key=rail.dataset.signature+innerWidth+(lean?'x'+document.documentElement.clientHeight+(traceRoom.free?'h':''):''),at=rail.scrollTop;if(needFor!==key){needFor=key;need=0}
  rail.classList.remove('tc-tight','tc-roll');rail.style.height='auto';let own=rail.offsetHeight;
  /* A short screen: close the controls up, and if they still do not fit above the dock, let the rail scroll; in the Lab, which has the most of them, the page scrolls instead. */
  if(lean){const room=Math.max(176,traceRoom(c));if(own>room){rail.classList.add('tc-tight');own=rail.offsetHeight;if(own>room&&!nativeHost){rail.classList.add('tc-roll');own=room}}}
  else if(q('.tc-sets>:nth-child(11)',rail)&&own>traceRoom(c)){rail.classList.add('tc-tight');own=rail.offsetHeight}
  need=lean?own:Math.max(need,own);native.style.setProperty('--tc-pair',need+'px');
  rail.style.marginTop=Math.round(c.getBoundingClientRect().top-native.getBoundingClientRect().top)+'px';const split=nativeHost&&getComputedStyle(c).getPropertyValue('--split').trim()==='1',tall=c.matches('.labRuns')&&c.offsetHeight>need*1.35;rail.classList.toggle('tc-stick',!!tall);rail.style.height=(split?parseFloat(getComputedStyle(c,'::before').height):c.offsetHeight)+'px';if(lean){const more=rail.scrollHeight-rail.clientHeight;rail.classList.toggle('tc-roll',more>1);if(at)rail.scrollTop=at;edge()}
 }
 /* asking for the answer may itself redraw it, so that change is not news */
 const news=new MutationObserver(()=>{panel?.live?.();news.takeRecords()});news.observe(native,{subtree:true,childList:true,characterData:true});
 const pair=new ResizeObserver(()=>align());[native,...charts].forEach(e=>pair.observe(e));document.fonts?.ready.then(()=>{all('small[data-fit]',rail).forEach(e=>delete e.dataset.fit);align()});
 function act(d){const t=q('[data-tb-control="'+d.key+'"]',rail);d.n.click();refresh();if(t?.isConnected)t.focus({preventScroll:true})}
 const soon=()=>{if(!frame)frame=requestAnimationFrame(()=>{frame=0;refresh()})};
 new MutationObserver(soon).observe(controls,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['aria-checked','aria-pressed','hidden','disabled']});
 for(const e of ['click','change','input'])controls.addEventListener(e,()=>{soon();tell()});
 /* Speak the big answer once things settle after a change. An open panel makes the page inert, so it has its own voice. */
 let told=0;const shown=()=>all('canvas',native).filter(c=>c.plot&&c.getClientRects().length),words=c=>[...new Set((c.plot.said||[]).map(l=>l[0]).filter(t=>/\d/.test(t)&&!/√/.test(t)))].slice(0,3).join('. '),
  /* the label beside the handle that was moved */
  point=c=>{const p=c.plot?.at;if(p&&c.plot.where)return c.plot.where();const l=p&&(c.plot.said||[]).filter(l=>/\d/.test(l[0])).map(l=>[Math.hypot(l[1]-p[0],l[2]-p[1]),l[0]]).sort((a,b)=>a[0]-b[0])[0];return l&&l[0]<110?l[1]:''};
 const main=()=>{const r=readout();if(r?.value)return r.name+': '+r.value;const b=all('.big',native).find(e=>e.getClientRects().length);return b?(q('small',b.parentElement)?.textContent||'')+': '+b.textContent:''},answer=()=>main()||shown().map(words).filter(Boolean).join('. ');
 const describe=()=>shown().forEach((c,i,l)=>{const t=l.length<2&&answer()||words(c);if(t&&c.getAttribute('aria-description')!==t)c.setAttribute('aria-description',t)});
 function tell(){clearTimeout(told);told=setTimeout(()=>{if(rail.hidden)return;describe();const v=panel?.open?q('.tc-voice',panel):voice,a=main(),c=point(document.activeElement);say(v,[a,c&&!a.includes(c)?c:''].filter(Boolean).join('. ')||answer())},900)}
 /* What was said belongs to the view it was said in. */
 function hush(){clearTimeout(told);voice.textContent='';const t=q('#tip');if(t)t.textContent=''}
 native.addEventListener('keyup',e=>{if(e.target.matches('canvas'))tell()});native.addEventListener('focusin',describe);

 const compact=()=>matchMedia('(max-width: 740px)').matches;
 const tabOf=key=>q('[data-tb-control="'+key+'"]',rail);
 const readout=()=>{
  if(cell)return cell.answer();if(readoutHost)return readoutHost();
  if(id==='shape')return {name:'gain CV',value:q('#cv2')?.textContent};
  if(id==='eight'){const b=all('.eightPreset button',controls).find(x=>x.getAttribute('aria-pressed')==='true');return b&&{name:'gain CV',value:q('b',b)?.textContent}}
  return null;
 };
 function close(refocus=true){
  const d=panel;if(!d)return;
  if(document.body.style.paddingBottom){const max=Math.max(0,document.documentElement.scrollHeight-innerHeight-innerHeight*.62),smooth=scrollY>max&&!matchMedia('(prefers-reduced-motion: reduce)').matches;if(smooth)window.scrollTo({top:max,behavior:'smooth'});setTimeout(()=>{if(!panel)document.body.style.paddingBottom=''},smooth?650:0)}
  const done=()=>{if(cell){cell.done();cell=null;TOUCH.open=null}if(panel===d){panel=null;openKey=null}all('.tc-tab.tc-open',rail).forEach(t=>{t.classList.remove('tc-open')});const t=tabOf(d.key);if(d.open)d.close();d.remove();if(refocus)t?.focus({preventScroll:true})};
  choreo?.part(d,{tab:tabOf(d.key)});choreo?.stop('panel');done();
 }
 function place(d,keep=false){
  if(compact()){d.style.removeProperty('top');d.style.removeProperty('right');return}
  const r=rail.getBoundingClientRect(),h=d.offsetHeight,t=tabOf(d.key)?.getBoundingClientRect()||r;
  d.style.right=Math.max(12,document.documentElement.clientWidth-r.right)+'px';
  d.style.top=Math.max(84,Math.min(keep?parseFloat(d.style.top):t.top,innerHeight-h-16))+'px';
 }
 function revealChart(){
  if(!compact())return;
  const head=q('.tb-head').getBoundingClientRect().bottom, top=native.getBoundingClientRect().top;
  /* A short page has nothing to scroll, so lend it room for as long as the sheet is open. */
  document.body.style.paddingBottom='62dvh';
  if(top>head+16||top<head-60)window.scrollTo({top:Math.max(0,scrollY+top-head-8),behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
 }
 function open(d){
  if(d.range?.disabled||d.sw?.disabled)return;
  if(panel&&panel.open){swap(d);return}
  if(panel){choreo?.stop('panel');panel.remove();panel=null}
  if(cell&&cell!==d)cell.done();cell=d.cell?d:null;
  const p=make('dialog','tc-panel');panel=p;
  const head=make('div','tc-head'),grab=make('i','tc-grab'),tabs=make('div','tc-switcher'),body=make('div','tc-body'),x=button('',()=>close(),'tc-close');
  grab.setAttribute('aria-hidden','true');x.setAttribute('aria-label','Close controls');x.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>';
  const h=make('h2','');h.id='tc-title';p.setAttribute('aria-labelledby',h.id);const live=make('p','tc-live');live.hidden=!readout();
  live.append(make('span','tc-live-name'),make('s','tc-was'),make('strong','tc-now'));
  head.append(h,live,x);
  tabs.setAttribute('role','group');tabs.setAttribute('aria-label','Switch control');
  for(const e of list.filter(e=>!e.action)){const b=button(e.name,()=>swap(e));b.dataset.to=e.key;tabs.append(b)}
  tabs.hidden=tabs.children.length<2;
  const own=make('p','visually-hidden tc-voice');own.setAttribute('role','status');p.append(grab,head,body,tabs,own);document.body.append(p);
  let start=readout()?.value,mine=false;for(const e of ['input','click','change'])body.addEventListener(e,()=>{mine=true},true);
  p.sync=()=>{p.live();p.paintControl?.()};
  /* A running simulation moves the answer by itself; only a change made here leaves the old number behind. */
  p.live=()=>{const r=readout();live.hidden=!r;if(r&&!mine)start=r.value;if(r){say(q('.tc-live-name',p),r.name);say(q('.tc-now',p),r.value);say(q('.tc-was',p),r.value!==start?start:'')}};
  p.addEventListener('cancel',e=>{e.preventDefault();close()});
  p.addEventListener('click',e=>{if(e.target===p){const r=p.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom){const t=typeof TOUCH!=='undefined'&&TOUCH.list.some(t=>t.hit(e.clientX,e.clientY));if(!t)close()}}});
  drag(p,[grab,head]);
  fill(p,d);p.showModal();place(p);revealChart();
  choreo?.panelIn(p,tabOf(d.key),compact());
  (q('input',body)||q('button',body))?.focus({preventScroll:true});
 }
 function swap(d){
  const p=panel;if(!p||p.key===d.key)return;
  const ids=list.map(e=>e.key),dir=ids.indexOf(d.key)>ids.indexOf(p.key)?1:-1;
  fill(p,d);place(p,true);choreo?.panelSwap(q('.tc-body',p),dir);
 }
 /* Pull the sheet down to dismiss. It follows the finger, resists upwards and respects a flick. */
 function drag(p,handles){
  let y0=0,t0=0,dy=0,held=null;
  const end=()=>{if(held==null)return;held=null;const v=dy/Math.max(1,performance.now()-t0);if(dy>90||(v>.45&&dy>18))close();else choreo?.settle(p)??(p.style.transform='')};
  for(const h of handles){
   h.addEventListener('pointerdown',e=>{if(!compact()||held!=null||e.target.closest('button'))return;held=e.pointerId;h.setPointerCapture(held);y0=e.clientY;t0=performance.now();dy=0;choreo?.stop('panel')});
   h.addEventListener('pointermove',e=>{if(e.pointerId!==held)return;dy=e.clientY-y0;p.style.transform='translateY('+(dy>0?dy:dy*.18)+'px)'});
   h.addEventListener('pointerup',end);h.addEventListener('pointercancel',end);
  }
 }
 /* How many times larger the number on screen is than the number the slider holds. */
 const scaleOf=(r,t,at)=>{if(/%$/.test(t)&&+r.max<=2)return 100;const n=+(t.match(/[\d.,]*\d/)?.[0]||'').replace(/,/g,''),v=Math.abs(at),k=Math.round(n/v);return v&&k>=10&&Number.isFinite(k)&&Math.abs(n-k*v)<=.5?k:1};
 const setRange=(r,v,exact)=>{if(exact)setExact(r,v);else{onSteps(r);r.value=String(v)}r.exact=exact;fire(r,'input');r.exact=false},stepOf=r=>r.dataset.step||r.step;
 function fill(p,d){
  p.key=openKey=d.key;p.check=null;all('.tc-tab',rail).forEach(t=>t.classList.toggle('tc-open',t.dataset.tbControl===d.key));
  all('[data-to]',p).forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.to===d.key)));
  if(cell&&cell!==d)cell.done();cell=d.cell?d:null;
  if(HUES[d.name])p.style.setProperty('--hue','var(--'+HUES[d.name]+')');else p.style.removeProperty('--hue');
  say(q('h2',p),d.name);p.classList.toggle('tc-cell',!!d.cell);const body=q('.tc-body',p);body.replaceChildren();
  const jobs=[],undo=[];
  const reset=button('Reset',()=>{undo.forEach(f=>f());refresh()},'tc-reset');
  if(d.sw){
   const l=make('label','tc-row'),c=make('input','tc-check');c.type='checkbox';c.setAttribute('role','switch');const was=isOn(d);
   l.append(make('span','',d.range?'Include in the model':d.name),c);body.append(l);
   c.addEventListener('change',()=>{if(isOn(d)!==c.checked)d.sw.click();refresh()});
   jobs.push(()=>{c.checked=isOn(d)});undo.push(()=>{if(isOn(d)!==was)d.sw.click()});
  }
  if(d.range){
   const r=d.range,was=r.value,lo=+r.min,hi=+r.max;
   const ratio=d.n.classList.contains('source')&&(d.name==='Counts'||d.name==='Noise'),log=!ratio&&/^Areas( so far)?$/.test(d.name);
   const say1=make('output','tc-value'),row=make('div','tc-slide'),s=make('input');
   s.type='range';for(const a of ['min','max'])s.setAttribute(a,r[a]);s.step=stepOf(r);s.value=r.value;const curve='curve' in r.dataset;if(curve){s.min=0;s.max=1;s.step=.001;s.value=spot(r,+r.value)}s.setAttribute('aria-label',d.name);
   const show=v=>ratio?Math.exp(Math.abs(v)):log?Math.round(Math.exp(v)):v;
   const unit=ratio?.1:log?5:d.name==='Dependence'?.01:stepOf(r)!=='any'?+stepOf(r)*(d.name==='Planted gain CV'?5:1):(hi-lo)/60;
   const nudge=dir=>{let v=+r.value;if(ratio){const side=v<0?-1:1,m=Math.exp(Math.abs(v))+dir*side*unit*1;v=m<1?-side*Math.log(2-m):side*Math.log(m)}else if(log)v=Math.log(Math.max(1,Math.round(Math.exp(v))+dir*(Math.exp(v)>=300?50:unit)));else v+=dir*unit;setRange(r,Math.min(hi,Math.max(lo,v)));refresh()};
   const less=button('−',()=>nudge(-1),'tc-nudge'),more=button('+',()=>nudge(1),'tc-nudge');less.setAttribute('aria-label',d.name+', a little less');more.setAttribute('aria-label',d.name+', a little more');
   row.append(less,s,more);body.append(say1,row);
   s.addEventListener('input',()=>{setRange(r,curve?valueAt(r,+s.value):s.value);refresh()});
   if(curve)s.addEventListener('keydown',e=>{const k={ArrowRight:1,ArrowUp:1,ArrowLeft:-1,ArrowDown:-1,PageUp:10,PageDown:-10}[e.key];if(k){e.preventDefault();nudge(k)}});
   const [a,b]=id!=='shape'?['Group 1','Group 8']:['Group A','Group B'];
   if(ratio){const ends=make('div','tc-ends');ends.setAttribute('aria-hidden','true');ends.append(make('span','','‹ '+a),make('span','','equal'),make('span','',b+' ›'));body.append(ends)}
   /* The exact field speaks the unit on screen: 80 for 80%, 400 for 400 mg. */
   const text=()=>q('output',d.n)?.textContent.trim()||'',most=r.show?.(hi)||text(),k=ratio||log?1:scaleOf(r,most,r.show?hi:+r.value),count=log||'count' in r.dataset,unit1=()=>most.match(/^[±−+]?\$?[\d.,]*\d\s*(.*)$/)?.[1]||'',cash=/^−?\$/.test(most)?'$':'';
   const ex=make('label','tc-row tc-exact'),n=make('input'),cap=make('span'),note=make('p','tc-note');n.type='number';n.inputMode=log?'numeric':lo<0?'text':'decimal';n.step='any';
   const round=v=>String(+(+v).toFixed(log?0:clean(+v)?12:3)),read=v=>cash+(+v).toLocaleString('en-US',{maximumFractionDigits:12}).replace('-','−')+(/^[%°×]/.test(unit1())?unit1()[0]:'');n.min=ratio?1:round(show(lo)*k);n.max=round(show(hi)*k);
   note.id='tc-note-'+(++seq);note.setAttribute('role','status');n.setAttribute('aria-describedby',note.id);ex.append(cap,n);body.append(ex,note);
   const commit=()=>{const typed=n.valueAsNumber,v=count&&Number.isFinite(typed)?Math.round(typed):typed;if(!Number.isFinite(v)||v<+n.min||v>+n.max){n.setAttribute('aria-invalid','true');say(note,'Enter '+read(n.min)+' to '+read(n.max)+'.');return false}
    n.removeAttribute('aria-invalid');setRange(r,ratio?(+r.value<0?-1:1)*Math.log(v):log?Math.log(v):+(v/k).toPrecision(15),true);refresh();n.value=round(v);say(note,v!==typed?'Whole numbers only: '+read(typed)+' became '+read(v)+'.':'');return true};
   n.addEventListener('change',commit);p.check=()=>{if(!n.hasAttribute('aria-invalid'))return true;n.focus();n.select();return false};
   jobs.push(()=>{if(!s.matches(':active'))s.value=curve?spot(r,+r.value):r.value;const f=x=>curve?100*spot(r,x):100*(x-lo)/(hi-lo),v=+r.value,zero=ratio?0:lo;s.style.setProperty('--a',f(Math.min(v,zero))+'%');s.style.setProperty('--b',f(Math.max(v,zero))+'%');const t=q('output',d.n)?.textContent.trim()||r.value;say(say1,t);s.setAttribute('aria-valuetext',t);const u=unit1();say(cap,ratio?'Exact ratio (1 to '+read(n.max)+'×)':'Exact value'+(u&&!/^[%°×]/.test(u)?', '+u:'')+' ('+read(n.min)+' to '+read(n.max)+')');if(document.activeElement!==n&&n.value!==round(show(v)*k)){n.value=round(show(v)*k);n.removeAttribute('aria-invalid');say(note,'')}});
   undo.push(()=>{if(d.cell){d.undo();setTimeout(()=>close(),0)}else if(r.value!==was)setRange(r,was,true)});
  }
  if(d.radios.length||d.presets.length){
   const g=make('div','tc-choices'+(d.presets.length?' tc-presets':''));g.setAttribute('role','radiogroup');g.setAttribute('aria-label',d.name);
   const items=d.radios.length?d.radios:d.presets,on=e=>d.radios.length?e.checked:e.getAttribute('aria-pressed')==='true';
   const choose=e=>{if(on(e))return;if(d.radios.length){e.checked=true;fire(e,'change')}else e.click();refresh()};
   const was=items.find(on),name='tc-'+d.key+'-'+(++seq);
   const inputs=items.map(e=>{const l=make('label'),i=make('input');i.type='radio';i.name=name;i.disabled=e.disabled;l.append(i,make('span','',d.radios.length?labelText(e):presetName(e)));g.append(l);i.addEventListener('change',()=>choose(e));return i});
   body.append(g);jobs.push(()=>items.forEach((e,k)=>{inputs[k].checked=on(e)}));undo.push(()=>{if(was)choose(was)});
  }
  const foot=make('div','tc-foot');foot.append(reset,button('Done',()=>{if(p.check?.()!==false)close()},'tc-done'));body.append(foot);
  p.paintControl=()=>jobs.forEach(f=>f());p.sync();
 }
 /* A number in a chart opens in the same panel. Tapping another number while it is open moves the panel to it. */
 document.addEventListener('tb-cell',e=>{if(isActive&&!isActive())return;const d=e.detail;d.cell=true;d.kind='range';d.radios=[];d.presets=[];if(panel?.open&&panel.key===d.key)return;open(d)});
 addEventListener('resize',()=>{soon();if(panel?.open)place(panel)},{passive:true});
 refresh();
 return {refresh,close:()=>{close(false);hush()},openControl(target){refresh();const d=list.find(d=>d.n===target||d.n.contains(target));if(!d)return false;d.action?tabOf(d.key)?.focus():open(d);return true}};
}
/* Left and right walk along any row of tabs or filters; Home and End jump to its ends. */
document.addEventListener('keydown',e=>{
 if(e.defaultPrevented||e.ctrlKey||e.metaKey||e.altKey||!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;
 const row=e.target.closest?.('.shorts,.labSeg,.tc-switcher,#tb-mode,.dock,.pager');if(!row||e.target.tagName!=='BUTTON')return;
 const list=all('button',row).filter(b=>!b.disabled&&b.getClientRects().length),i=list.indexOf(e.target),n=list.length;
 e.preventDefault();list[e.key==='Home'?0:e.key==='End'?n-1:(i+(e.key==='ArrowRight'?1:n-1))%n].focus();
});
window.TracePrecision=Object.freeze({mount});
})();
