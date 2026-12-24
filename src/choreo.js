/* Choreography. One tempo table, one owner per surface, and every timeline reverts to the plain page. */
(()=>{
'use strict';
const gs=window.gsap;if(gs){if(window.ScrollTrigger)gs.registerPlugin(window.ScrollTrigger);if(window.SplitText)gs.registerPlugin(window.SplitText)}
const q=(s,r=document)=>r?.querySelector(s), all=(s,r=document)=>r?[...r.querySelectorAll(s)]:[];
const reduce=matchMedia('(prefers-reduced-motion: reduce)');
const shown=el=>!!el?.isConnected&&!el.closest('[hidden]')&&el.getClientRects().length>0;
let way=1;/* +1 going deeper into the app, -1 coming back: text enters and leaves along that line */
const DEPTH={home:0,charts:1,workspace:2,lab:3};
const T={press:.16,panel:.48,panelOut:.26,swap:.42,ink:.55,type:1.05,rise:.8,cell:.62,draw:1.35,theme:.9};
const OUT='expo.out', MOVE='power3.inOut', DRAW='power2.inOut';
const live=new Map();
const allowed=()=>!!gs&&!reduce.matches&&document.visibilityState!=='hidden';
function stop(...keys){for(const k of keys.length?keys:[...live.keys()]){const c=live.get(k);if(c){live.delete(k);c.revert()}}}
/* Reduced motion still gets a short, still fade: nothing travels, but screens do not blink. */
function soft(el){if(reduce.matches&&shown(el))el.animate([{opacity:.25},{opacity:1}],{duration:170,easing:'ease-out'})}
function run(key,build){
 stop(key);if(!allowed())return false;
 const ctx=gs.context(()=>{});live.set(key,ctx);
 ctx.add(()=>{const tl=gs.timeline({onComplete:()=>{if(live.get(key)===ctx)stop(key)}});return build(tl)/* what it returns tidies up */});
 return true;
}
/* Text below the fold waits, climbs in when the reader reaches it, and steps back out when they scroll away again. */
let gapNow=0,gapRun=null;/* room held open for a fading picture does not count as below the fold */
const below=e=>e.getBoundingClientRect().top-gapNow>innerHeight*.94, near=els=>[].concat(els).filter(shown).filter(e=>!below(e));
function reveal(els){
 stop('reveal');const S=window.ScrollTrigger;if(!allowed()||!S)return;const v=[].concat(els).filter(shown).filter(below);if(!v.length)return;
 const ctx=gs.context(()=>{});live.set('reveal',ctx);
 ctx.add(()=>{
  const heads=v.filter(e=>/^H[1-3]$/.test(e.tagName)),rest=v.filter(e=>!heads.includes(e));
  heads.forEach(h=>type(gs.timeline({scrollTrigger:{trigger:h.parentNode,start:'clamp(top 92%)',toggleActions:'play none none reverse'}}),h));
  if(rest.length){gs.set(rest,{opacity:0,y:30});S.batch(rest,{start:'clamp(top 95%)',interval:.06,
   /* After a jump the batch holds every row that was passed: those are simply there, and the delay counts from the first one in view. */
   onEnter:b=>ctx.add(()=>{const past=b.filter(e=>e.getBoundingClientRect().bottom<0),seen=b.filter(e=>!past.includes(e));if(past.length)gs.set(past,{opacity:1,y:0,overwrite:true});if(seen.length)gs.to(seen,{opacity:1,y:0,duration:.85,stagger:{each:Math.min(.08,.4/seen.length)},ease:OUT,overwrite:true})}),
   onLeaveBack:b=>ctx.add(()=>gs.to(b,{opacity:0,y:30,duration:.35,stagger:.04,ease:'power2.out',overwrite:true}))})}
 });
}
/* Pattern: masked split text. Words climb out of their own line. */
function type(tl,el,at=0,{dir=1,d=T.type,s:gap=.075}={}){
 if(!shown(el))return;
 if(!window.SplitText){tl.fromTo(el,{yPercent:40,opacity:0},{yPercent:0,opacity:1,duration:T.type,ease:OUT},at);return}
 const s=window.SplitText.create(el,{type:'words',mask:'words',wordsClass:'tc-word'});
 tl.fromTo(s.words,{yPercent:115*dir},{yPercent:0,duration:d,stagger:gap,ease:OUT},at);
}
const rise=(tl,els,at,o={})=>{const v=[].concat(els).filter(shown);if(v.length)tl.fromTo(v,{opacity:0,y:o.y??22,x:o.x??0},{opacity:1,y:0,x:0,duration:o.d??T.rise,stagger:o.s??.07,ease:OUT},at)};
/* Pattern: staggered cells. The equation assembles in reading order, then the answer counts up. */
function equation(tl,eq,at){
 let t=at;
 for(const part of eq.children){
  if(part.matches('.mat')){
   tl.fromTo(all('.cells i',part),{opacity:0,scale:.72,y:14},{opacity:1,scale:1,y:0,duration:T.cell,stagger:.055,ease:'back.out(1.5)'},t);
   rise(tl,all('small',part),t+.18,{y:8,d:.6});t+=.3;
  }else if(part.matches('.op')){tl.fromTo(part,{opacity:0,scale:.6},{opacity:1,scale:1,duration:.45,ease:'back.out(2)'},t-.08);t+=.06}
  else{rise(tl,q('small',part),t,{y:8,d:.6});const r=q('.tc-reel',part);if(r){tl.fromTo(r,{opacity:0},{opacity:1,duration:.35},t);tl.call(()=>reels.get(q('.big',part))?.replay(),[],t)}}
 }
}
/* Pattern: drawn path. A chart is uncovered along the axis its data is read on. */
const WIPE={Curve:['inset(0% 100% 0% 0%)','inset(0% 0% 0% 0%)'],Intervals:['inset(0% 100% 0% 0%)','inset(0% 0% 0% 0%)'],Bars:['inset(100% 0% 0% 0%)','inset(0% 0% 0% 0%)'],Scatter:['circle(0% at 50% 50%)','circle(75% at 50% 50%)'],Arrows:['circle(0% at 50% 62%)','circle(90% at 50% 62%)'],Matrix:['inset(0% 0% 100% 0%)','inset(0% 0% 0% 0%)']};
function figure(tl,el,kind,at,quick=false){
 if(!shown(el))return;
 tl.fromTo(el,{opacity:0},{opacity:1,duration:.5,ease:'power1.out'},Math.max(0,at-.15));
 rise(tl,all('.read',el).filter(()=>!el.matches('.eq')),at+.95,{y:10});
 if(el.matches('.eq')){equation(tl,el,at);return}
 rise(tl,all('h3',el),at,{y:12,d:.7});
 const cells=all('.cells',el).filter(shown);
 cells.forEach((c,k)=>{const n=Math.round(Math.sqrt(c.children.length));tl.fromTo([...c.children],{opacity:0,scale:.6},{opacity:1,scale:1,duration:.55,ease:'power3.out',stagger:{amount:quick?.4:.75,grid:[n,n],from:0}},at+(quick?.02:.12)+k*.12)});
 const [a,b]=WIPE[kind]||WIPE.Curve;
 all('canvas',el).filter(shown).forEach((c,k)=>tl.fromTo(c,{clipPath:a},{clipPath:b,duration:quick?.95:T.draw,ease:quick?OUT:DRAW},at+(quick?0:.15)+k*.12));
 rise(tl,all('.row,table,fieldset,.toggle',el),at+(quick?.25:.7),{y:10,d:.6,s:.06});
}
let lastView=null,crossed=true;
function workspace({kind='route',order=[],view,key,kindOf,figureEl,desk,nodes=false}){
 const dir=lastView&&order.indexOf(view)<order.indexOf(lastView)?-1:1;lastView=view;soft(desk);
 /* Next and Previous keep the frame still: only the title, the chart and its controls change. */
 const step=kind!=='switch'&&!crossed,route=kind!=='switch'&&!step;crossed=false;
 return run('workspace',tl=>{
  if(route)rise(tl,[...all('.desk-label .kicker',desk),q('.desk-label h1',desk),q('#tb-batch-open',desk)],0,{y:16});
  const flown=land(figureEl);
  rise(tl,q('#tb-view-name',desk),route?.1:0,{y:0,x:-18*dir,d:.7});
  type(tl,q('#tb-title',desk),route?.16:.04,{dir});
  if(route){rise(tl,all('.figActions > *',desk),.3,{y:12,d:.65,s:.06});const rail=q('.tc-rail',desk);if(shown(rail))tl.fromTo(rail,{opacity:0},{opacity:1,duration:.5,ease:'power1.out'},.28);rise(tl,all('.tc-tab,.tc-act',desk),.34,{y:0,x:36,d:.85,s:.075})}
  if(step)rise(tl,all('.tc-tab,.tc-act',desk),0,{y:0,x:18*dir,d:.5,s:.03});
  if(!nodes){if(flown)tl.fromTo(figureEl,{opacity:0},{opacity:1,duration:.12,ease:'power1.out'},.33);else figure(tl,figureEl,kindOf,route?.42:.05,!route)}
  if(route){rise(tl,[...all('#tb-shortcuts > button',desk),...all('#tb-group-tabs > button',desk),...near(all('.stepper > button',desk))],.3,{y:14*way,d:.6,s:.045})}
  if(nodes){rise(tl,near(all('#tb-lab .nodeOrigin, #tb-lab .mapBottom',desk)),.2)}
 })&&reveal(all('.stepper > button,#tb-inspector .figurehead > *,#tb-inspector .strip > *,#tb-lab .mapBottom',desk));
}
/* Pattern: bars grow from their baseline. */
function bars(host){const r=all('.histbar',host).filter(shown);if(r.length)run('bars',tl=>r.forEach((b,i)=>{const y=+b.getAttribute('y'),h=+b.getAttribute('height');tl.fromTo(b,{attr:{y:y+h,height:0}},{attr:{y,height:h},duration:.95,ease:OUT},.1+i*.05)}))}
/* Pattern: animated list. */
function list(key,els){run(key,tl=>rise(tl,near(els).filter(e=>e.getBoundingClientRect().bottom>0).slice(0,12),0,{y:20,d:.6,s:.05}))}
function preview(el,dir=1){run('preview-card',tl=>{type(tl,q('h2',el),0);rise(tl,all('p,button',el),.12,{y:14,s:.05});const f=q('.gallery-image-frame',el);if(f)tl.fromTo(f,{clipPath:'inset(0% 0% 100% 0% round 10px)'},{clipPath:'inset(0% 0% 0% 0% round 10px)',duration:1,ease:DRAW},.15)})}
function slide(copy,img,dir,old){
 const ok=run('home',tl=>{if(old)tl.fromTo(old,{xPercent:0,opacity:1},{xPercent:-12*dir,opacity:0,duration:.6,ease:'power2.out'},0).call(()=>old.remove(),[],.62);type(tl,q('.tc-view',copy),0,{dir});rise(tl,q('button',copy),.1,{y:0,x:24*dir,d:.7});rise(tl,all('.tc-tile span',img),.35,{y:10*dir,d:.6,s:.06});
  tl.fromTo(img,{clipPath:dir>0?'inset(0% 0% 0% 100% round 10px)':'inset(0% 100% 0% 0% round 10px)',xPercent:9*dir},{clipPath:'inset(0% 0% 0% 0% round 10px)',xPercent:0,duration:.95,ease:OUT},0)});if(!ok)old?.remove();else setTimeout(()=>old?.remove(),1200);
}
let greeted=false;
function home(host,header,nav){
 soft(host);
 const land=host,deck=q('.tc-deck',host);
 const shelf=[...all('.homeShelf h2,.homeShelf .figurehead button,.tc-ask,.homeSide > .sheet',land)];
 run('home',tl=>{
  if(!greeted)rise(tl,[q('.brand strong',header),q('.brand small',header),q('.stylePick',header),q('.tb-search',header)],0,{y:-14,d:.8,s:.06});
  /* The title and its two buttons come with the first picture. Behind the opening curtain they wait until it lets them be seen. */const late=q('.spectral-gate',document)?.22:0;type(tl,q('.heroCopy h1',land),late,{dir:way,d:.8,s:.05});type(tl,q('.heroCopy .tc-view',land),late+.16,{dir:way});rise(tl,all('.heroCopy button',land),late,{y:12*way,d:.45,s:0});
  all('.heroArt .tc-tile',land).forEach((t,i)=>{tl.fromTo(t,{opacity:0},{opacity:1,duration:.42,ease:'power1.out'},i*.04);tl.fromTo(q('img',t),{scale:1.08},{scale:1,duration:1.2,ease:OUT},i*.04)});
  rise(tl,q('.heroArt .pager',land),.2,{y:12});
  const near1=near(shelf);near1.filter(e=>e.tagName==='H2').forEach(h=>type(tl,h,.7,{dir:way}));rise(tl,near1.filter(e=>e.tagName!=='H2'),.78,{y:34*way,d:.95,s:.1});
  if(!greeted)rise(tl,all('button',nav),.7,{y:16,d:.7,s:.07});
 });greeted=true;reveal(shelf);
 if(deck)scrollDeck(deck);
}
function gallery(lib){
 soft(lib);
 run('gallery',tl=>{rise(tl,q('.kicker',lib),0,{y:12});type(tl,q('h1',lib),.06,{dir:way});rise(tl,[...all(':scope > p,:scope > label,:scope > input',lib)],.28,{y:14});rise(tl,all('.chartType',lib),.12,{y:0,d:.45,s:.02});const cards=near(all('.galleryRow',lib));if(cards.length)tl.fromTo(cards,{opacity:0,y:14*way},{opacity:1,y:0,duration:.45,ease:OUT},0);});
 reveal(all('.galleryRow',lib));
}
/* Pattern: stacking cards with a scroll-drawn signal. Seven views pile up while one trace draws through them. */
const TRACE='M0 87 C33 86 47 88 67 82 S108 71 143 69 S187 104 221 91 S262 27 307 41 S353 110 391 101 S445 58 491 69 S523 99 563 81 S617 46 653 61 S684 72 700 66';
function deck({items,onOpen}){
 const s=document.createElement('section');s.className='tc-deck';s.setAttribute('aria-labelledby','tc-deck-title');
 s.innerHTML='<header class="tc-deck-head"><div><h2 id="tc-deck-title">Seven views of one experiment</h2><p class="tc-count" aria-hidden="true"><b>1</b> / '+items.length+'</p></div><div class="tc-signal" aria-hidden="true">'+['tc-trace','tc-trace-on'].map(c=>'<svg class="'+c+'" viewBox="0 0 700 140" preserveAspectRatio="none" focusable="false"><path d="'+TRACE+'"/></svg>').join('')+'</div></header><ol></ol>';
 const ol=q('ol',s);
 items.forEach((it,i)=>{
  const li=document.createElement('li');li.className='tc-card';li.style.setProperty('--i',i);
  const inner=document.createElement('article');inner.className='tc-card-in';
  inner.innerHTML='<div class="tc-card-copy"><small></small><h3></h3></div><div class="tc-card-art"></div>';
  q('small',inner).textContent=(i+1)+' of '+items.length;q('h3',inner).textContent=it.name;q('.tc-card-art',inner).append(it.tiles);inner.addEventListener('click',e=>{if(!e.target.closest('button'))onOpen(it.id)});
  const b=document.createElement('button');b.type='button';b.className='primary';b.textContent='Open '+it.name;b.addEventListener('click',()=>onOpen(it.id));q('.tc-card-copy',inner).append(b);
  li.append(inner);ol.append(li);
 });
 return s;
}
function scrollDeck(s){
 stop('deck');const S=window.ScrollTrigger;if(!allowed()||!S)return;
 const ctx=gs.context(()=>{});live.set('deck',ctx);
 s.style.setProperty('--dh',q('.tc-deck-head',s).offsetHeight+'px');
 ctx.add(()=>{
  type(gs.timeline({scrollTrigger:{trigger:s,start:'top 88%',toggleActions:'play none none reverse'}}),q('.tc-deck-head h2',s));
  const roll=n=>window.TraceMicro?window.TraceMicro.count(q('.tc-count b',s),n):q('.tc-count b',s).textContent=n;
  const cards=all('.tc-card',s),on=q('.tc-trace-on',s),headBottom=()=>Math.round(q('.tb-head').offsetHeight+q('.tc-deck-head',s).offsetHeight);
  gs.fromTo(on,{clipPath:'inset(-10% 100% -10% 0%)'},{clipPath:'inset(-10% 0% -10% 0%)',ease:'none',scrollTrigger:{trigger:q('ol',s),start:()=>'top '+(headBottom()+40),endTrigger:cards.at(-1),end:()=>'top '+(headBottom()+60),scrub:.7,invalidateOnRefresh:true}});
  /* One card is prepared per frame while the stack is still out of sight, so Home never pauses for it. */
  const ready=(c,i)=>{
   const inner=q('.tc-card-in',c),art=q('.tc-tiles',c);
   if(i)gs.fromTo(art,{yPercent:9},{yPercent:0,ease:'none',scrollTrigger:{trigger:c,start:'top bottom',end:()=>'top '+headBottom(),scrub:.5}});
   /* the card's words and charts arrive in turn, and leave in reverse on the way back up */
   const tl=gs.timeline({scrollTrigger:{trigger:c,start:'top 80%',toggleActions:'play none none reverse'}}).timeScale(1.1);
   tl.fromTo(q('small',c),{opacity:0,y:14},{opacity:1,y:0,duration:.6,ease:OUT},0);type(tl,q('h3',c),.06);tl.fromTo(q('.primary',c),{opacity:0,y:20},{opacity:1,y:0,duration:.75,ease:OUT},.26);
   tl.fromTo(all('.tc-tile',c),{opacity:0,y:36},{opacity:1,y:0,duration:.9,stagger:.09,ease:OUT},.18).fromTo(all('.tc-tile span',c),{opacity:0,x:-10},{opacity:1,x:0,duration:.55,stagger:.09,ease:OUT},.5);
   const next=cards[i+1];if(!next)return;
   gs.to(inner,{scale:1-.022*Math.min(4,cards.length-1-i),ease:'none',scrollTrigger:{trigger:next,start:'top 92%',end:()=>'top '+(headBottom()+20),scrub:.5,invalidateOnRefresh:true}});
   S.create({trigger:next,start:'top 55%',onEnter:()=>roll(i+2),onLeaveBack:()=>roll(i+1)});
  };
  const near=()=>s.getBoundingClientRect().top<innerHeight*1.5;let at=0;
  const step=()=>{if(live.get('deck')!==ctx||at>=cards.length)return;ctx.add(()=>{do{ready(cards[at],at);at++}while(at<cards.length&&near())});if(at<cards.length)requestAnimationFrame(step);else S.sort()};if(near())step();else{addEventListener('scroll',function on(){if(live.get('deck')!==ctx||at>=cards.length)return removeEventListener('scroll',on);if(near()){removeEventListener('scroll',on);step()}},{passive:true});requestAnimationFrame(step)}
 });
 document.fonts?.ready.then(()=>{if(live.get('deck')===ctx)S.refresh()});
}
/* Pattern: direction-aware tab ink. One pill travels between tabs instead of two buttons blinking. */
const inkAt=new WeakMap();
function ink(host){
 if(!host||!shown(host))return;
 const on=q(':scope > .on, :scope > [aria-current=page]',host);let pill=q(':scope > .tc-ink',host);
 if(!pill){pill=document.createElement('i');pill.className='tc-ink';pill.setAttribute('aria-hidden','true');host.prepend(pill);host.classList.add('tc-inked')}
 if(on&&host.scrollWidth>host.clientWidth+2)host.scrollTo({left:on.offsetLeft-12,behavior:allowed()?'smooth':'instant'});
 pill.hidden=!on;if(!on){inkAt.delete(host);return}
 const to={x:on.offsetLeft,y:on.offsetTop,w:on.offsetWidth,h:on.offsetHeight},was=inkAt.get(host);
 if(was&&was.x===to.x&&was.y===to.y&&was.w===to.w&&was.h===to.h&&pill.style.width)return;
 let from=was;if(was&&gs&&gs.isTweening(pill)){from={x:+gs.getProperty(pill,'x'),y:+gs.getProperty(pill,'y'),w:was.w*gs.getProperty(pill,'scaleX'),h:was.h*gs.getProperty(pill,'scaleY')}}
 inkAt.set(host,to);pill.style.width=to.w+'px';pill.style.height=to.h+'px';
 if(!gs){pill.style.transform='translate('+to.x+'px,'+to.y+'px)';return}
 gs.killTweensOf(pill);
 if(!from||!allowed()){gs.set(pill,{x:to.x,y:to.y,scaleX:1,scaleY:1});return}
 gs.fromTo(pill,{x:from.x,y:from.y,scaleX:from.w/to.w,scaleY:from.h/to.h},{x:to.x,y:to.y,scaleX:1,scaleY:1,duration:T.ink,ease:'expo.out',overwrite:true});
}
/* Pattern: shared element. The thumbnail that was pressed becomes the chart. */
let flight=null;
function carry(img){flight=null;if(!allowed()||!shown(img))return;const b=img.getBoundingClientRect();if(b.bottom<0||b.top>innerHeight)return;flight={src:img.toDataURL?img.toDataURL():img.currentSrc||img.src,b,at:performance.now()}}
function land(target,live){
 const f=flight;flight=null;if(!f||performance.now()-f.at>400||!allowed()||!shown(target))return false;
 /* It keeps its own proportions and covers the chart until that is all there, then goes: one of the two can always be seen. */
 const drawn=all('canvas',target).filter(e=>shown(e)&&e.offsetWidth>60).sort((a,b)=>b.offsetWidth*b.offsetHeight-a.offsetWidth*a.offsetHeight)[0]||target,o=drawn.getBoundingClientRect(),k=Math.min(o.width/f.b.width,o.height/f.b.height),b={left:o.left+(o.width-k*f.b.width)/2,top:o.top+(o.height-k*f.b.height)/2,width:k*f.b.width},h=k*f.b.height,g=document.createElement('img');g.src=f.src;g.alt='';g.className='tc-flight';g.setAttribute('aria-hidden','true');
 Object.assign(g.style,{left:b.left+'px',top:b.top+'px',width:b.width+'px',height:h+'px'});document.body.append(g);
 const s=f.b.width/b.width,from={x:f.b.left-b.left,y:f.b.top-b.top,scale:s},to={x:0,y:0,scale:1,duration:.57,ease:MOVE},c=run('flight',tl=>{tl.fromTo(g,from,to,0);
  /* A simulation draws its own sample, another curve than the picture. It takes over in mid-flight, where the picture is fastest, at the picture's place and size: there is one curve at any time. */
  if(live){const t=target.getBoundingClientRect(),y=target.style,at=gs.getProperty(g);let on=false;Object.assign(y,{visibility:'hidden',position:'relative',zIndex:5,transformOrigin:(b.left-t.left)+'px '+(b.top-t.top)+'px'});
   tl.eventCallback('onUpdate',()=>{if(!on&&tl.time()<.285)return;if(!on){on=true;y.visibility='';g.style.visibility='hidden'}y.transform=`translate(${at('x')}px,${at('y')}px) scale(${at('scale')})`});
   return()=>{for(const k of ['visibility','position','zIndex','transformOrigin','transform'])y[k]='';g.remove()}}
  tl.fromTo(g,{opacity:1},{opacity:0,duration:.14,ease:'power1.inOut',immediateRender:false},.45).call(()=>g.remove(),[],.6)});
 if(!c)g.remove();else setTimeout(()=>g.remove(),1500);return c;
}
/* Pattern: exit before entrance. A still of the old screen lifts away while the new one arrives. */
function leave(el,here,next){
 crossed=greeted=true;
 way=(DEPTH[next]??1)<(DEPTH[here]??1)?-1:1;
 if(!allowed()||!shown(el))return;
 document.querySelector('.tc-ghost')?.remove();
 const b=el.getBoundingClientRect(),g=el.cloneNode(true),box=document.createElement('div');
 const from=all('canvas',el),to=all('canvas',g);from.forEach((c,i)=>{if(!c.width||!c.getClientRects().length)return;to[i].width=c.width;to[i].height=c.height;to[i].getContext('2d').drawImage(c,0,0)});
 all('[name]',g).forEach(n=>n.removeAttribute('name'));all('.tc-ink',g).forEach(n=>n.remove());
 const top=Math.max(b.top,q('.tb-head').offsetHeight);
 box.className='tc-ghost';box.inert=true;box.setAttribute('aria-hidden','true');Object.assign(box.style,{left:b.left+'px',top:top+'px',width:b.width+'px',height:Math.max(0,innerHeight-top)+'px'});
 g.style.marginTop=(b.top-top)+'px';box.append(g);document.body.append(box);
 /* the old words go first, one after another, then the sheet they stood on */
 const words=all('h1,h2,h3,.tc-view,.kicker,.figActions > *,#tb-shortcuts > button,.tc-tab,.tc-tile,.primary,.chartType,.galleryRow',g).filter(e=>{const r=e.getBoundingClientRect();return r.width&&r.bottom>top&&r.top<innerHeight}).slice(0,26);
 gs.to(words,{opacity:0,y:-24*way,duration:.28,stagger:{amount:.13,from:way>0?'start':'end'},ease:'power2.out'});
 gs.to(box,{opacity:0,duration:.24,delay:.14,ease:'power2.out',onComplete:()=>box.remove()});setTimeout(()=>box.remove(),700);
}
/* A list that changes length eases to its new height, so the page below it glides instead of jumping. */
function resize(host,change,after){
 const a=host.hidden?0:host.offsetHeight;change();const b=host.hidden?0:host.offsetHeight;
 if(a===b||!run('resize',tl=>tl.fromTo(host,{height:a,overflow:'clip'},{height:b,duration:.55,ease:'power3.out'},0).call(()=>after?.(),[],.55)))after?.();
}
/* The pinned card shrinks back towards its node. */
function dismissCard(el){
 if(!allowed()||!shown(el))return;const b=el.getBoundingClientRect(),c=getComputedStyle(el),g=el.cloneNode(true);
 [g,...all('[id]',g)].forEach(n=>n.removeAttribute('id'));all('[name]',g).forEach(n=>n.removeAttribute('name'));g.inert=true;g.setAttribute('aria-hidden','true');g.className='nodePreview tc-card-ghost';
 Object.assign(g.style,{position:'fixed',left:b.left+'px',top:b.top+'px',width:b.width+'px',height:b.height+'px',right:'auto',bottom:'auto',margin:0,boxSizing:'border-box',overflow:'hidden',background:c.backgroundColor,color:c.color,border:c.border,borderRadius:c.borderRadius,padding:c.padding,boxShadow:c.boxShadow,zIndex:5,pointerEvents:'none',animation:'none',transformOrigin:'0 0'});
 document.body.append(g);gs.to(g,{opacity:0,scale:.93,y:-8,duration:.22,ease:'power2.out',onComplete:()=>g.remove()});setTimeout(()=>g.remove(),600);
}
/* The home picture follows the finger, then either turns the page or springs back. */
function swipe(el,go){
 let id=null,x0=0,y0=0,dx=0,on=false,ended=0;const img=q('.tc-stage',el);el.style.touchAction='pan-y';
 el.addEventListener('click',e=>{if(performance.now()-ended<350){e.preventDefault();e.stopPropagation()}},true);
 el.addEventListener('pointerdown',e=>{if(e.pointerType==='mouse'||e.target.closest('.pager'))return;id=e.pointerId;x0=e.clientX;y0=e.clientY;dx=0;on=false});
 el.addEventListener('pointermove',e=>{if(e.pointerId!==id)return;dx=e.clientX-x0;if(!on){if(Math.abs(dx)<8||Math.abs(dx)<Math.abs(e.clientY-y0))return;on=true;try{el.setPointerCapture(id)}catch{}stop('home')}if(gs&&!reduce.matches)gs.set(img,{x:dx*.7,opacity:1-Math.min(.45,Math.abs(dx)/500)})});
 const up=e=>{if(e.pointerId!==id)return;id=null;if(!on)return;on=false;ended=performance.now();const turn=e.type==='pointerup'&&Math.abs(dx)>46;
  if(turn){gs?.set(img,{clearProps:'transform,opacity'});go(dx<0?1:-1)}else if(gs)gs.to(img,{x:0,opacity:1,duration:.4,ease:'power3.out',clearProps:'transform,opacity'})};
 el.addEventListener('pointerup',up);el.addEventListener('pointercancel',up);
}
/* Node links run down the gutter and meet each cluster at its edge, never across a label. */
let linkWatch=null;
function links(graph){
 const draw=()=>{const g=graph.getBoundingClientRect();if(!g.width)return;for(const p of all('.settingsLink',graph)){
  const v=(p.dataset.nodes||'').split(' ').map(id=>q('[data-cohort="'+id+'"] .cluster-orbit',graph)).filter(Boolean).map(o=>{const n=o.closest('.cohort');let x=o.offsetLeft,y=o.offsetTop;x+=n.offsetLeft-(/matrix/.test(getComputedStyle(n).transform)?n.offsetWidth/2:0);y+=n.offsetTop-(/matrix/.test(getComputedStyle(n).transform)?n.offsetHeight/2:0);return{x:100*x/graph.clientWidth,y:100*(y+o.offsetHeight/2)/graph.clientHeight}});
  if(v.length<2)continue;const r=Math.max(.8,Math.min(...v.map(a=>a.x))-1.8),ys=v.map(a=>a.y);
  p.setAttribute('d','M '+r+' '+Math.min(...ys)+' V '+Math.max(...ys)+' '+v.map(a=>'M '+r+' '+a.y+' H '+a.x).join(' '))}};
 linkWatch?.disconnect();linkWatch=new ResizeObserver(draw);linkWatch.observe(graph);draw();
}
/* The dock steps aside while reading down and returns on the way up. */
let lastY=0;
/* Back at a place: the rows in view are there at once, those below still wait for the reader, and the jump is not reading down. */
function arrive(host){lastY=scrollY;q('.dock')?.classList.remove('tc-away');if(host){stop('gallery','gallery-rows','reveal');reveal(all('.galleryRow',host))}}
addEventListener('scroll',()=>{const d=q('.dock'),y=scrollY;if(!d||Math.abs(y-lastY)<8)return;d.classList.toggle('tc-away',y>lastY&&y>120&&y<document.documentElement.scrollHeight-innerHeight-60);lastY=y},{passive:true});
const inks=()=>['#tb-mode','.dock','#tb-inspector-tabs','#tb-shortcuts'].forEach(s=>ink(q(s)));
addEventListener('resize',()=>requestAnimationFrame(inks),{passive:true});
/* Pattern: number reel. The true value stays in the page as text; the wheels only follow it. */
const reels=new Map();
const dragging=()=>!!document.querySelector('.tc-panel input[type=range]:active,canvas.grab:active');
function reel(source){
 if(!source||reels.has(source)||!gs)return;
 const view=document.createElement('span');view.className='tc-reel';view.setAttribute('aria-hidden','true');source.classList.add('tc-reel-source');source.after(view);
 let shape='';
 const paint=(text=source.textContent)=>{
  view.classList.toggle('tc-snap',dragging());
  const s=text.replace(/\d/g,'0');
  if(s!==shape){shape=s;view.replaceChildren(...[...text].map(ch=>{const c=document.createElement('span');if(/\d/.test(ch)){c.className='tc-wheel';const w=document.createElement('span');w.textContent='0123456789'.split('').join('\n');c.append(w)}else c.textContent=ch;return c}))}
  [...text].forEach((ch,i)=>{if(/\d/.test(ch))view.children[i].firstChild.style.transform='translateY(-'+ch*10+'%)'});
 };
 paint();new MutationObserver(()=>paint()).observe(source,{childList:true,characterData:true,subtree:true});
 reels.set(source,{replay(){view.classList.add('tc-snap');paint(source.textContent.replace(/\d/g,'0'));void view.offsetWidth;view.classList.remove('tc-snap');view.classList.add('tc-slow');requestAnimationFrame(()=>paint());setTimeout(()=>view.classList.remove('tc-slow'),1500)}});
}
/* Pattern: morphing panel. It opens out of the tab that was pressed and folds back into it. */
const hole=(p,t)=>{const a=p.getBoundingClientRect(),b=t?.getBoundingClientRect();if(!b||!a.width)return 'inset(0% 0% 60% 40% round 16px)';const c=v=>Math.max(0,v).toFixed(1)+'px';return 'inset('+[c(b.top-a.top),c(a.right-b.right),c(a.bottom-b.bottom),c(b.left-a.left)].join(' ')+' round 12px)'};
const parts=p=>[q('.tc-head',p),...all('.tc-body > *',p),q('.tc-switcher',p)].filter(shown);
function panelIn(p,tab,sheet){
 soft(p);
 run('panel',tl=>{
  if(sheet)tl.fromTo(p,{yPercent:104},{yPercent:0,duration:T.panel+.1,ease:'expo.out'},0);
  else tl.fromTo(p,{clipPath:hole(p,tab)},{clipPath:'inset(0px 0px 0px 0px round 16px)',duration:T.panel,ease:'expo.out'},0);
  tl.fromTo(parts(p),{opacity:0,y:14},{opacity:1,y:0,duration:.42,stagger:.035,ease:OUT},.1);
 });
}
/* Pattern: leaving. A dialog closes and hands the focus back at once; a still of it goes on without it: back into its tab, down past the edge it stands on, or a small step away.
   Every dialog does this by itself when it closes. A panel that is no dialog calls TraceChoreo.part(panel) just before it goes. */
const parted=new WeakSet();
function part(d,{tab}={}){
 if(!allowed()||!shown(d)||parted.has(d))return;parted.add(d);requestAnimationFrame(()=>parted.delete(d));
 const b=d.getBoundingClientRect(),c=getComputedStyle(d),box=document.createElement('div'),veil=document.createElement('i'),g=document.createElement('div'),put=(e,o)=>{for(const k in o)e.style.setProperty(k,o[k],'important')};
 box.className='tc-part';box.inert=true;box.setAttribute('aria-hidden','true');
 g.className=d.className;g.style.cssText=d.style.cssText;g.append(...[...d.childNodes].map(n=>n.cloneNode(true)));
 put(g,{position:'absolute',inset:'auto',left:b.left+'px',top:b.top+'px',width:b.width+'px',height:b.height+'px','min-width':0,'max-width':'none','max-height':'none',margin:0,'box-sizing':'border-box',overflow:'hidden',translate:'none',animation:'none',transition:'none',display:c.display,color:c.color,background:c.backgroundColor,border:c.border,'border-radius':c.borderRadius,padding:c.padding,'box-shadow':c.boxShadow});Object.assign(g.style,{transform:'none',clipPath:'none',opacity:1});
 if(d.localName==='dialog')veil.style.background=getComputedStyle(d,'::backdrop').backgroundColor;
 const from=all('*',d),to=all('*',g),moved=[];
 from.forEach((e,i)=>{const t=to[i];t.removeAttribute('id');t.removeAttribute('name');t.removeAttribute('for');if(e.scrollTop||e.scrollLeft)moved.push([t,e]);if('value' in e&&/^(INPUT|SELECT|TEXTAREA)$/.test(e.tagName)&&e.type!=='file')t.value=e.value;
  if(e.tagName==='CANVAS'&&e.width&&e.height){t.width=e.width;t.height=e.height;t.getContext('2d').drawImage(e,0,0)}});
 box.append(veil,g);document.body.append(box);g.scrollTop=d.scrollTop;for(const [t,e] of moved){t.scrollTop=e.scrollTop;t.scrollLeft=e.scrollLeft}
 const low=b.bottom>innerHeight-24&&b.width>innerWidth-40,ms=low||tab?T.panelOut*1000:180,o={duration:ms,easing:'cubic-bezier(.3,.6,.2,1)',fill:'forwards'};
 const a=g.animate(low?[{transform:'none'},{transform:'translateY('+(innerHeight-b.top+20)+'px)'}]:tab?[{clipPath:'inset(0px 0px 0px 0px round 16px)',opacity:1},{clipPath:hole(d,tab),opacity:.35}]:[{transform:'none',opacity:1},{transform:'translateY(8px) scale(.985)',opacity:0}],o);
 veil.animate([{opacity:1},{opacity:0}],o);a.onfinish=a.oncancel=()=>box.remove();setTimeout(()=>box.remove(),ms+400);
}
{const P=HTMLDialogElement.prototype,shut=P.close,show=P.showModal,heard=new WeakSet();
 P.close=function(...v){if(this.open)try{part(this)}catch(e){console.warn(e)}return shut.apply(this,v)};
 P.showModal=function(){all('.tc-part').forEach(e=>e.remove());/* the next one takes its place */if(!heard.has(this)){heard.add(this);this.addEventListener('cancel',e=>{if(e.target===this&&!e.defaultPrevented){e.preventDefault();this.close()}})}return show.call(this)};
}
function panelSwap(body,dir){run('panel',tl=>tl.fromTo([...body.children],{opacity:0,x:34*dir},{opacity:1,x:0,duration:T.swap,stagger:.03,ease:OUT},0))}
function settle(p){if(!allowed()){p.style.transform='';return true}gs.to(p,{y:0,duration:.5,ease:'back.out(1.3)',clearProps:'transform'});return true}
/* Pattern: mask transition. A new style spreads from the swatch that was pressed. */
function theme(apply,from){
 if(!allowed()||!document.startViewTransition||!from){apply();return}
 const r=from.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2,far=Math.hypot(Math.max(x,innerWidth-x),Math.max(y,innerHeight-y));
 const root=document.documentElement;root.classList.add('tc-theming');
 const vt=document.startViewTransition(apply);
 vt.ready.then(()=>root.animate({clipPath:['circle(0px at '+x+'px '+y+'px)','circle('+far+'px at '+x+'px '+y+'px)']},{duration:T.theme*1000,easing:'cubic-bezier(.3,.5,.2,1)',pseudoElement:'::view-transition-new(root)'})).catch(()=>{});
 vt.finished.finally(()=>root.classList.remove('tc-theming'));
}
reduce.addEventListener('change',()=>{if(reduce.matches)stop()});
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')stop(...[...live.keys()].filter(k=>k!=='deck'&&k!=='reveal'))});
/* The Lab: the title climbs, the panel opens from the side you came from, the answer and the controls follow. */
/* The figure's own width moves, so the chart redraws at every step instead of being stretched. */
function grow(el,a){
 if(!el)return;const b=el.getBoundingClientRect();if(Math.abs(a.width-b.width)<2)return;
 if(!run('grow',tl=>tl.fromTo(el,{width:a.width,x:a.left-b.left,zIndex:3,position:'relative'},{width:b.width,x:0,duration:.5,ease:MOVE,clearProps:'width,transform,zIndex,position'},0)))soft(el);
}
/* The old panel stays as a still and fades while the new one is drawn across it, so the box is never empty. */
function hold(host,panel){
 const was=gapRun;gapRun=null;gapNow=0;was?.cancel();
 all('[data-hold]',host).forEach(e=>e.remove());const p=panel||all('.labPanel',host).find(shown);if(!p||!allowed())return;
 if(getComputedStyle(host).position==='static')host.style.position='relative';const h=host.getBoundingClientRect(),b=p.getBoundingClientRect(),g=p.cloneNode(true),from=all('canvas',p);
 const live=all('*',p);all('*',g).forEach((e,i)=>{if(live[i]&&!live[i].checkVisibility())e.style?.setProperty('display','none','important')});
 /* What is below slides up while the old picture fades, instead of cutting it off. */
 requestAnimationFrame(()=>{if(!root.isConnected)return;const now=all('.panel,.eq,.labPanel',host).find(e=>shown(e)&&!e.closest('[data-hold]'));if(!now)return;
  /* The old picture is nearly gone before the new one can be read, so two sets of labels never share the page. */
  now.animate([{opacity:0},{opacity:0,offset:.32,easing:'ease-out'},{opacity:1}],{duration:500});
  const top=host.getBoundingClientRect().top,gap=b.bottom-h.top-(now.getBoundingClientRect().bottom-top);let seat=host;if(host.matches('.figure')){seat=now;while(seat.parentElement!==host)seat=seat.parentElement}
  if(gap>2){gapNow=gap;const run=gapRun=seat.animate([{marginBottom:gap+'px'},{marginBottom:gap+'px',offset:.35},{marginBottom:getComputedStyle(seat).marginBottom}],{duration:700,easing:'cubic-bezier(.65,0,.2,1)'});const done=()=>{if(gapRun!==run)return;gapRun=null;gapNow=0;window.ScrollTrigger?.refresh()};run.finished.then(done,done)}});
 all('canvas',g).forEach((c,i)=>{const o=from[i];c.width=o.width;c.height=o.height;if(o.width&&o.height)c.getContext('2d').drawImage(o,0,0)});const scene=p.closest('.scene,#tb-lab'),root=scene&&scene!==host&&host.contains(scene)?scene.cloneNode(false):g;/* its ids stay when it needs its scene's own rules; the live one always comes first in the page */
 if(root===g){all('[id]',g).forEach(e=>e.removeAttribute('id'));g.removeAttribute('id')}else{root.hidden=false;root.style.display='contents';root.append(g)}root.dataset.hold='';all('[name]',g).forEach(e=>e.removeAttribute('name'));
 g.className+=' tc-hold';g.setAttribute('aria-hidden','true');g.inert=true;Object.assign(g.style,{left:b.left-h.left-host.clientLeft+'px',top:b.top-h.top-host.clientTop+'px',width:b.width+'px',height:b.height+'px'});host.append(root);
 g.animate([{opacity:1,easing:'ease-out'},{opacity:.14,offset:.5},{opacity:0}],{duration:380,fill:'forwards'}).finished.then(()=>root.remove(),()=>root.remove());
}
function lab(host,dir,first){
 const p=all('.labPanel:not(.tc-hold)',host).find(shown);if(!p)return;const chart=q('.labPlot',p)||p,flew=first&&land(chart,true);
 run('lab',tl=>{const w=first?way:dir;type(tl,q('h1',host),0,{dir:w});if(first){rise(tl,all('.figActions>*',host),.24,{y:12,d:.65});rise(tl,all('.labTabs>button',host),.16,{y:14,d:.6,s:.06})}
  const at=first?.08:0;if(!flew)tl.fromTo(p,{clipPath:w>0?'inset(0% 0% 0% 100% round 14px)':'inset(0% 100% 0% 0% round 14px)'},{clipPath:'inset(0% 0% 0% 0% round 14px)',duration:first?.95:.72,ease:first?OUT:MOVE},at);
  rise(tl,[...p.children].slice(0,8).filter(e=>!e.matches('canvas,.labPlot,.labThree')&&!q('canvas,.cells',e)),at+.12,{y:0,x:26*w,d:.7,s:.06});rise(tl,all('.tc-tab,.tc-act',host),at+.18,{y:0,x:30,d:.7,s:.06})});
}
window.TraceChoreo=Object.freeze({T,lab,hold,grow,stop,workspace,home,gallery,arrive,list,preview,slide,leave,resize,dismissCard,swipe,links,bars,deck,scrollDeck,ink,inks,reel,panelIn,part,panelSwap,settle,theme,carry,active:()=>[...live.keys()]});
})();
