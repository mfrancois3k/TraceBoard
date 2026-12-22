/* One library for everything: subjects first, then live pictures you can open. */
const catName=k=>window.TraceSims.CATS.find(c=>c[0]===k)[1], TOOLCARDS=[['plan','How many areas do I need?'],['sensitivity','What matters most?'],['data','Is my data dependent?']];
const libraryCards=new Map(), liveThumbs=new Set();let thumbTurn=0;
/* Pictures are built one per frame, so a screen full of them never holds up the screen change that shows them. */
const thumbQueue=new Set();let thumbBusy=false;
function thumbNext(){const t=performance.now();for(const c of thumbQueue){thumbQueue.delete(c);if(!c.isConnected||!c.checkVisibility()){thumbSeen.unobserve(c);thumbSeen.observe(c);continue}c.pic=window.TraceSims.thumb(q('.simPic',c),c.sim);liveThumbs.add(c);if(performance.now()-t>4)break}thumbBusy=thumbQueue.size>0;if(thumbBusy)requestAnimationFrame(thumbNext)}
const thumbSeen=new IntersectionObserver(es=>{es.forEach(e=>{const c=e.target;if(!e.isIntersecting){liveThumbs.delete(c);thumbQueue.delete(c)}else if(c.pic)liveThumbs.add(c);else thumbQueue.add(c)});if(thumbQueue.size&&!thumbBusy){thumbBusy=true;requestAnimationFrame(thumbNext)}},{rootMargin:'120px'});
/* One small picture moves on each frame, so a page of simulations costs the same as one. */
(function turn(){requestAnimationFrame(turn);if(document.hidden||!liveThumbs.size)return;const list=[...liveThumbs].filter(c=>c.isConnected&&c.pic);if(!list.length)return;const c=list[thumbTurn++%list.length],now=performance.now(),dt=Math.min(60,now-(c.at||now-16));c.at=now;if(!matchMedia('(prefers-reduced-motion: reduce)').matches||c.pic.sim.dirty||!c.once){c.once=1;c.pic.frame(dt)}})();
function simCard(d){let c=libraryCards.get(d.id);if(c)return c;c=button('',()=>{choreo?.carry(q('canvas',c));openSim(d.id)},'galleryRow simCard');c.dataset.sim=d.id;c.sim=d;c.append(node('span','simPic'),node('strong','',d.title));thumbSeen.observe(c);libraryCards.set(d.id,c);return c}
function toolCard([k,t]){const b=button('',()=>{route('lab');lab2.show(k)},'galleryRow simCard');b.dataset.tool=k;const p=node('span','simPic simIcon');p.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true">'+HOMEICONS[k]+'</svg>';b.append(p,node('strong','',t));return b}
function figCard(f){const b=button('',()=>{choreo?.carry(q('img',b));open(f.id,f.key)},'galleryRow simCard');b.dataset.fig=f.key;const p=node('span','simPic'),pic=node('picture'),d=node('source'),im=new Image();d.srcset='assets/t-'+f.key+'-dark.webp';d.media='(prefers-color-scheme: dark)';im.src='assets/t-'+f.key+'-light.webp';im.alt='';im.loading='lazy';im.decoding='async';pic.append(d,im);p.append(pic);b.append(p,node('strong','',f.title));return b}
function libraryItems(cat){return cat==='gain'?shapes.map(f=>({text:f.title+' '+f.type+' '+names[f.id],card:()=>figCard(f)})):[...SIMS.filter(d=>d.cat===cat).map(d=>({text:d.title,card:()=>simCard(d)})),...(cat==='plan'?TOOLCARDS.map(t=>({text:t[1],card:()=>toolCard(t)})):[])]}
function renderGallery(){
 library.innerHTML='<h1 tabindex="-1">Library</h1><label for="gal-query" class="visually-hidden">Find a simulation</label><input id="gal-query" type="search" placeholder="Find a simulation"><div class="filters shorts"></div><div id="gal-list"></div>';
 const input=q('#gal-query');input.value=galQuery;input.oninput=()=>{galQuery=input.value;drawGallery()};
 for(const [k,t] of [['All','All'],...window.TraceSims.CATS]){const n=k==='All'?window.TraceSims.CATS.reduce((a,c)=>a+libraryItems(c[0]).length,0):libraryItems(k).length;const b=button('',()=>{if(galType===k)return;choreo?.stop('gallery');const redrawList=()=>{galType=k;drawGallery();choreo?.list('gallery-rows',all('.galleryRow',library).slice(0,14))};choreo?choreo.resize(q('#gal-list'),redrawList):redrawList()},'chartType');b.dataset.type=k;b.append(node('strong','',t),node('small','',String(n)));q('.filters').append(b)}
 drawGallery();
}
function drawGallery(){
 all('[data-type]',library).forEach(b=>mark(b,b.dataset.type===galType));const list=q('#gal-list'),find=galQuery.trim().toLowerCase();list.replaceChildren();
 for(const [k,t] of window.TraceSims.CATS){if(galType!=='All'&&galType!==k)continue;const items=libraryItems(k).filter(i=>(i.text+' '+t).toLowerCase().includes(find));if(!items.length)continue;const s=node('section','simGroup'),g=node('div','simGrid');s.append(node('h2','',t));g.append(...items.map(i=>i.card()));s.append(g);list.append(s)}
 if(!list.children.length)list.append(node('p','quiet','Nothing matches.'),button('Show all charts',()=>{galType='All';galQuery='';q('#gal-query').value='';drawGallery();q('#gal-query').focus()}));
}
