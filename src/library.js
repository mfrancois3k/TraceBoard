/* One library for everything: subjects first, then live pictures you can open. */
const catName=k=>window.TraceSims.CATS.find(c=>c[0]===k)[1], TOOLCARDS=[['plan','How many areas do I need?'],['sensitivity','What matters most?'],['data','Is my data dependent?']];
const libraryCards=new Map(), liveThumbs=new Set();let thumbTurn=0;
/* Pictures are built one per frame, so a screen full of them never holds up the screen change that shows them. */
const thumbQueue=new Set();let thumbBusy=false;
function thumbNext(){const t=performance.now();for(const c of thumbQueue){thumbQueue.delete(c);if(!c.isConnected||!c.checkVisibility()){thumbSeen.unobserve(c);thumbSeen.observe(c);continue}try{c.pic=c.sim?window.TraceSims.thumb(q('.simPic',c),c.sim):window.TraceLab.thumb(q('.simPic',c),c.dataset.tool);liveThumbs.add(c)}catch(err){console.error(err)}if(performance.now()-t>4)break}thumbBusy=thumbQueue.size>0;if(thumbBusy)requestAnimationFrame(thumbNext)}
const thumbSeen=new IntersectionObserver(es=>{es.forEach(e=>{const c=e.target;if(!e.isIntersecting){c.shown=undefined;c.once=0;liveThumbs.delete(c);thumbQueue.delete(c)}else if(c.pic)liveThumbs.add(c);else thumbQueue.add(c)});if(thumbQueue.size&&!thumbBusy){thumbBusy=true;requestAnimationFrame(thumbNext)}},{rootMargin:'120px'});
/* One small picture moves on each frame, so a page of simulations costs the same as one.
   Each moves for a few seconds when it comes into view, then only under the pointer or the keyboard. */
(function turn(){requestAnimationFrame(turn);if(document.hidden||!liveThumbs.size)return;const now=performance.now(),list=[...liveThumbs].filter(c=>c.isConnected&&c.pic&&(!c.once||c.pic.sim.dirty||now-c.shown<4500||c.matches(':hover,:focus-visible')));if(!list.length)return;const c=list[thumbTurn++%list.length],dt=Math.max(0,Math.min(60,now-(c.at||now-16)));c.at=now;if(!matchMedia('(prefers-reduced-motion: reduce)').matches||c.pic.sim.dirty||!c.once){c.once=1;c.shown??=now;try{c.pic.frame(dt)}catch(err){liveThumbs.delete(c);console.error(err)}}})();
function simCard(d){let c=libraryCards.get(d.id);if(c)return c;c=button('',()=>{choreo?.carry(q('canvas',c));openSim(d.id)},'galleryRow simCard');c.dataset.sim=d.id;c.sim=d;c.append(node('span','simPic'),node('strong','',d.title));thumbSeen.observe(c);libraryCards.set(d.id,c);return c}
function toolCard([k,t]){let b=libraryCards.get('tool-'+k);if(b)return b;b=button('',()=>{route('lab');lab2.show(k)},'galleryRow simCard');b.dataset.tool=k;b.append(node('span','simPic'),node('strong','',t));thumbSeen.observe(b);libraryCards.set('tool-'+k,b);return b}
function figCard(f){const b=button('',()=>{choreo?.carry(q('img',b));open(f.id,f.key)},'galleryRow simCard');b.dataset.fig=f.key;const p=node('span','simPic'),pic=node('picture'),d=node('source'),im=new Image();d.srcset='assets/t-'+f.key+'-dark.webp';d.media='(prefers-color-scheme: dark)';im.src='assets/t-'+f.key+'-light.webp';im.alt='';im.loading='lazy';im.decoding='async';pic.append(d,im);p.append(pic);b.append(p,node('strong','',f.title));return b}
function gainCard(n){const f=shapes[0],b=figCard(f),c=b.cloneNode(true);delete c.dataset.fig;c.dataset.set='gain';q('strong',c).textContent=n+' gain CV charts';c.addEventListener('click',()=>{q('.filters [data-type=gain]',library).click();q('.filters [data-type=gain]',library).focus({preventScroll:true});scrollTo({top:0,behavior:'instant'})});return c}
/* The other half of the Library: formulas, in chapters. A card shows the formula itself. */
const FORMULAS=window.TraceFormulas,isChapter=k=>FORMULAS.CHAPTERS.some(c=>c[0]===k),chapterOf=e=>FORMULAS.CHAPTERS.find(c=>c[0]===e.ch)[1];
const flat=t=>t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/µ/g,'μ'),formulaText=e=>flat([e.name,e.also,FORMULAS.note(e),e.unit,e.answer,...Object.entries(e.inputs).flatMap(([k,i])=>[k,i.label,i.unit])].join(' '));
const inkOf=e=>{const r=document.createRange();r.selectNodeContents(e);return r.getBoundingClientRect()};
function openFormula(id){const card=q('.simPic',libraryCards.get('formula-'+id)),from=card&&inkOf(card);if(window.TraceFormula.open(id)&&from?.width&&!matchMedia('(prefers-reduced-motion: reduce)').matches)carryFormula(from)}
/* The formula that was pressed travels from its card to its line on the page. */
function carryFormula(from,tries=20){
 const line=all('.formulaText').find(e=>e.getClientRects().length),first=line&&inkOf(line);if(!first?.width){if(tries)requestAnimationFrame(()=>carryFormula(from,tries-1));return}
 /* the line is still settling in, so its place is read anew in every frame */
 const g=node('div','formulaFlight'),k=from.width/first.width,how=getComputedStyle(line),t0=performance.now();g.setAttribute('aria-hidden','true');g.append(...[...line.childNodes].map(e=>e.cloneNode(true)));Object.assign(g.style,{color:how.color,fontSize:how.fontSize,fontFamily:how.fontFamily});document.body.append(g);line.classList.add('landing');
 (function fly(){const u=Math.min(1,(performance.now()-t0)/570),e=1-(1-u)**3,to=inkOf(line);if(u===1||!to.width){g.remove();line.classList.remove('landing');return}g.style.transform=`translate(${from.left+(to.left-from.left)*e}px,${from.top+(to.top-from.top)*e}px) scale(${k+(1-k)*e})`;requestAnimationFrame(fly)})();
}
function formulaCard(e){let c=libraryCards.get('formula-'+e.id);if(c)return c;c=button('',()=>openFormula(e.id),'galleryRow simCard formulaCard');c.dataset.formula=e.id;const p=node('span','simPic');p.setAttribute('aria-hidden','true');c.append(p,node('strong','',e.name));fitMath.observe(c);libraryCards.set('formula-'+e.id,c);return c}
/* A long formula is set smaller or on more lines, never cut. */
const fitMath=new ResizeObserver(es=>FORMULAS.ready.then(()=>{const todo=[];for(const {target:c,contentRect:r} of es){if(!r.width||c.wide===r.width)continue;c.wide=r.width;const host=c.querySelector('.simPic');todo.push({host,text:FORMULAS.face(FORMULAS.LIST.find(e=>e.id===c.dataset.formula)),W:host.clientWidth-20,H:host.clientHeight-16,max:1.5*parseFloat(getComputedStyle(document.documentElement).fontSize)})}FORMULAS.fit(todo)}));
function formulaItems(ch){return FORMULAS.LIST.filter(e=>e.ch===ch).map(e=>({text:formulaText(e),card:()=>formulaCard(e)}))}
let galSide='sims';
function libraryItems(cat){return cat==='gain'?shapes.map(f=>({text:f.title+' '+f.type+' '+names[f.id],card:()=>figCard(f)})):[...SIMS.filter(d=>d.cat===cat).map(d=>({text:d.title,card:()=>simCard(d)})),...(cat==='plan'?TOOLCARDS.map(t=>({text:t[1],card:()=>toolCard(t)})):[])]}
/* The first screenful of the Library is drawn while nothing else is happening, one card at a time, so it arrives with its pictures. */
function drawAhead(){
 const todo=window.TraceSims.CATS.slice(0,4).flatMap(([k])=>libraryItems(k)).slice(0,16),wait=f=>window.requestIdleCallback?requestIdleCallback(f,{timeout:700}):setTimeout(()=>f({didTimeout:true}),300),bench=node('div','simGrid drawAhead');bench.setAttribute('aria-hidden','true');bench.inert=true;
 const next=t=>{if(!todo.length||screen==='charts'){bench.remove();return}if(!t.didTimeout&&t.timeRemaining()<8||document.hidden||document.querySelector('.tc-ghost,.tc-flight'))return void setTimeout(()=>wait(next),120);const c=todo.shift().card();if(!c.pic&&!c.isConnected&&(c.sim||c.dataset.tool)){document.body.append(bench);bench.append(c);try{c.pic=c.sim?window.TraceSims.thumb(q('.simPic',c),c.sim):window.TraceLab.thumb(q('.simPic',c),c.dataset.tool);c.pic.frame(16)}catch(err){console.error(err)}c.remove();bench.remove()}wait(next)};
 setTimeout(()=>wait(next),2600);
}
drawAhead();
const SIDES={sims:['Simulations',()=>window.TraceSims.CATS,libraryItems],formulas:['Formulas',()=>FORMULAS.CHAPTERS,formulaItems]};
function showFormulas(){galSide='formulas';galType='All';galQuery='';route('charts')}
/* From a formula back to the Library: the same chapter, search and place, with its card in view. */
let formulaAt=null,formulaPlace=null;
function leaveFormulas(){formulaPlace=galSide==='formulas'?{type:galType,find:galQuery,y:scrollY}:null}
function backToFormulas(){
 const place=formulaPlace;galSide='formulas';galType=place?.type||'All';galQuery=place?.find||'';route('charts');
 const c=formulaAt&&q('[data-formula="'+formulaAt+'"]',library);if(!c){if(place)scrollTo({top:place.y,behavior:'instant'});choreo?.arrive(library);return}
 c.focus({preventScroll:true});if(place)scrollTo({top:place.y,behavior:'instant'});const r=c.getBoundingClientRect(),d=q('.dock')?.getBoundingClientRect(),low=d&&d.top>innerHeight/2?d.top:innerHeight;if(r.top<70||r.bottom>low)c.scrollIntoView({block:'center',behavior:'instant'});choreo?.arrive(library);storeRoute('replace');
}
function renderGallery(){
 galSide=isChapter(galType)?'formulas':galType==='All'?galSide:'sims';
 library.innerHTML='<h1 tabindex="-1">Library</h1><div class="labTabs shorts galSides" role="group" aria-label="Library"></div><label for="gal-query" class="visually-hidden">Find a simulation or a formula</label><input id="gal-query" type="search" placeholder="Find a simulation or a formula"><div class="filters shorts"></div><div id="gal-list"></div>';
 const input=q('#gal-query');input.value=galQuery;input.oninput=()=>{galQuery=input.value;drawGallery()};
 for(const [k,[t]] of Object.entries(SIDES)){const b=button(t,()=>{if(galSide!==k)changeList(()=>{galSide=k;galType='All';chips();drawGallery()})});b.dataset.side=k;q('.galSides',library).append(b)}
 chips();drawGallery();
}
function changeList(fn){choreo?.stop('gallery');const go=()=>{fn();choreo?.list('gallery-rows',all('.galleryRow',library).slice(0,14))};choreo?choreo.resize(q('#gal-list'),go):go()}
function chips(){
 const [,cats,items]=SIDES[galSide],row=q('.filters',library);row.replaceChildren();row.scrollLeft=0;
 for(const [k,t] of [['All','All'],...cats()]){const n=k==='All'?cats().reduce((a,c)=>a+items(c[0]).length,0):items(k).length;const b=button('',()=>{if(galType!==k)changeList(()=>{galType=k;drawGallery()})},'chartType');b.dataset.type=k;b.append(node('strong','',t),node('small','',String(n)));row.append(b)}
}
function drawGallery(){
 choreo?.stop('reveal'); /* cards are reused: one still waiting to scroll into view would stay invisible in the new list */
 all('[data-type]',library).forEach(b=>mark(b,b.dataset.type===galType));all('[data-side]',library).forEach(b=>mark(b,b.dataset.side===galSide));
 const list=q('#gal-list'),find=flat(galQuery).split(/\s+/).filter(Boolean),other=galSide==='sims'?'formulas':'sims';list.replaceChildren();
 /* A search looks on both sides: this one first, then the other. */
 for(const side of find.length&&galType==='All'?[galSide,other]:[galSide]){const [,cats,itemsOf]=SIDES[side];
  for(const [k,t] of cats()){if(galType!=='All'&&galType!==k)continue;const name=flat(t);let items=itemsOf(k).filter(i=>{const x=flat(i.text)+' '+name;return find.every(w=>x.includes(w))});if(!items.length)continue;if(k==='gain'&&galType==='All'&&!find.length)items=[{card:()=>gainCard(shapes.length)}];const s=node('section','simGroup'),g=node('div','simGrid');s.append(node('h2','',t));g.append(...items.map(i=>i.card()));s.append(g);list.append(s)}}
 if(!list.children.length)list.append(node('p','quiet','Nothing matches.'),button('Show all',()=>{galType='All';galQuery='';q('#gal-query').value='';drawGallery();q('#gal-query').focus()}));
}
