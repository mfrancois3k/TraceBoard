const HOMEICONS={plan:'<path d="M4 20V4M4 20h16M6 17c6 0 5-11 13-11"/>',sensitivity:'<path d="M4 7h10M4 12h16M4 17h6"/>',data:'<path d="M12 16V4m-5 5 5-5 5 5M4 16v4h16v-4"/>',runs:'<path d="M5 20v-7M12 20V4M19 20v-11"/>',formula:'<path d="M12.5 5.2C9.6 3.4 8.4 5 8 7.5L6.3 17c-.4 2.4-1.6 3.6-3.6 2.4M4.5 10.5h7M14 13l6 7M20 13l-6 7"/>'};
/* Each chart is its own button and opens that exact chart. */
const tileNames={matrix:'Equation',cloud:'Shadow',sweep:'Curve',push:'Distance',big8:'Number chart',map8:'Arrows',ladder:'Sources',oneArea:'One area',soFar:'M so far',trace:'Gain curve',lift:'Noise on and off',answers:'Noise effect',bend:'Studies',harm:'Missed intervals',plane:'Two dials',stream:'Study by study',fixes:'One fix',oneStudy:'This study',judges:'Dependence',rates:'How often'};
const tileFocus={matrix:0,cloud:55,sweep:45,push:78,big8:0,map8:55,ladder:35,oneArea:0,soFar:0,trace:32,lift:66,answers:45,bend:16,harm:80,plane:45,stream:30,fixes:45,oneStudy:0,judges:18,rates:30};
function chartTile(f,label=tileNames[f.key]){
 const b=button('',()=>{choreo?.carry(q('img',b));open(f.id,f.key)},'tc-tile'),pic=node('picture'),dark=node('source'),im=new Image();
 dark.srcset='assets/t-'+f.key+'-dark.webp';dark.media='(prefers-color-scheme: dark)';im.alt='';im.decoding='async';im.draggable=false;im.src='assets/t-'+f.key+'-light.webp';pic.append(dark,im);
 b.dataset.chart=f.key;im.style.objectPosition=(f.type==='Matrix'?0:50)+'% '+tileFocus[f.key]+'%';b.setAttribute('aria-label','Open '+f.title+', '+names[f.id]);b.append(pic,node('span','',label));return b;
}
function chartTiles(id){const fs=shapes.filter(f=>f.id===id),g=node('div','tc-tiles');g.dataset.n=fs.length;g.append(...fs.map(f=>chartTile(f)));return g}
/* A file from Home goes to the tool that can read it: groups to the Lab, x and y to a curve. */
function uploaded(kind,text,ready){
 if(kind==='groups'){route('lab');lab2.show('data');ready?lab2.tools.data.load(text,'Your data'):lab2.tools.data.ask(text);return}
 openSim('equation');sims.fit(text);
}
function renderHome(){
 const picks=[...recent,...order.filter(k=>!recent.includes(k))],title=node('h1'),head=()=>homeIndex<recent.length?'Recent workbench':recent.length?'Workbench':'Start here';homeIndex%=picks.length;
 land.innerHTML='<div class="homeGrid"><section class="homeMain"></section></div>';
 const column=q('.homeMain',land);
 const hero=node('section','hero sheet'),copy=node('div','heroCopy'),art=node('div','heroArt'),stage=node('div','tc-stage'),name=node('p','tc-view'),go=button('',()=>open(picks[homeIndex]),'heroOpen'),up=button('',()=>window.TraceLab.upload(uploaded),'primary heroUpload');up.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true">'+HOMEICONS.data+'</svg>';up.append(node('span','','Upload data'));
 copy.append(title,name,up,go);stage.onclick=e=>{if(!e.target.closest('button'))open(picks[homeIndex])};art.append(stage);
 const show=()=>{const id=picks[homeIndex];name.textContent=names[id];if(title.textContent!==head())title.textContent=head();go.textContent='Open '+names[id];stage.replaceChildren(chartTiles(id))};show();
 if(picks.length>1){
  const at=node('small'),pager=node('div','pager'),turn=d=>{choreo?.stop('home');q('.tc-old',art)?.remove();const old=stage.cloneNode(true);old.classList.add('tc-old');old.inert=true;old.setAttribute('aria-hidden','true');art.prepend(old);homeIndex=(homeIndex+picks.length+d)%picks.length;show();at.textContent=(homeIndex+1)+' / '+picks.length;if(choreo)choreo.slide(copy,stage,d,old);else old.remove()};
  at.textContent=(homeIndex+1)+' / '+picks.length;pager.append(button('‹ Previous',()=>turn(-1)),at,button('Next ›',()=>turn(1)));art.append(pager);choreo?.swipe(hero,turn);
 }
 hero.append(copy,art);column.append(hero);
 const tools=node('section','homeTools');tools.setAttribute('aria-label','Lab tools');
 {const b=button('',showFormulas,'homeTool');b.dataset.tool='formula';b.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true">'+HOMEICONS.formula+'</svg>';b.append(node('span','','Simulate a formula'));tools.append(b)}
 for(const [k,ask] of [...TOOLCARDS,['runs','Compare saved runs']]){const b=button('',()=>{route('lab');lab2.show(k)},'homeTool');b.dataset.tool=k;b.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true">'+HOMEICONS[k]+'</svg>';b.append(node('span','',ask));tools.append(b)}
 column.append(tools);
 column.append(homePart('subjects'),homePart('shelf'));
 /* The stack below waits until the screen has changed, or until the reader heads for it. */
 if(!choreo)return;const deck=homePart('deck'),seat=()=>{if(!deckDue)return;deckDue=false;removeEventListener('scroll',seat);if(hero.isConnected&&!land.hidden&&!deck.isConnected){land.append(deck);const move=()=>{if(deck.isConnected&&!land.hidden)choreo.scrollDeck(deck)};scrollY?move():requestAnimationFrame(()=>setTimeout(move))}};
 q('.tc-count b',deck).textContent='1';removeEventListener('scroll',deckSeat);deckSeat=seat;deckDue=true;
 if(restoringNav||!homeSeen){homeSeen=true;deckDue=false;land.append(deck);return}
 addEventListener('scroll',seat,{passive:true});setTimeout(()=>(window.requestIdleCallback||setTimeout)(seat,{timeout:400}),620);
}
let deckSeat=null,deckDue=false,homeSeen=location.hash.length>1;
/* What stays the same on Home is made once, in idle moments, and kept with its pictures. */
const homeKept={},homePart=k=>homeKept[k]||=homeMake[k](),homeMake={
subjects(){
 const subjects=node('section','homeShelf homeSubjects'),sc=node('div','figurehead'),row=node('div','simGrid');sc.append(node('h2','','Simulations'),button('Whole library',()=>{galType='All';galSide='sims';route('charts')}));
 for(const [c] of window.TraceSims.CATS.slice(0,-1)){const d=SIMS.find(x=>x.id===({chaos:'lorenz',life:'predators',phys:'pendulum',plan:'groups',math:'model',prob:'walk',money:'prices',stats:'averages'})[c]),b=button('',()=>{galType=c;route('charts')},'simCard homeSubject');b.dataset.type=c;b.sim=d;b.append(node('span','simPic'),node('strong','',catName(c)),node('small','',String(libraryItems(c).length)));thumbSeen.observe(b);row.append(b)}
 subjects.append(sc,row);return subjects},
shelf(){
 const shelf=node('section','homeShelf'),sh=node('div','figurehead'),cards=node('div','cards');sh.append(node('h2','','Gain CV, by question'),button('All charts',()=>{galType='gain';route('charts')}));
 [['trace','Why does the estimate move?'],['plane','Why do intervals miss?'],['bend','What changes the report?']].forEach(([k,ask])=>{const t=chartTile(shapes.find(f=>f.key===k),ask);t.classList.add('tc-ask');cards.append(t)});
 shelf.append(sh,cards);return shelf},
deck(){return choreo.deck({items:order.map(k=>({id:k,name:names[k],tiles:chartTiles(k)})),onOpen:k=>open(k)})}};
{const later=window.requestIdleCallback||(f=>setTimeout(f,60)),todo=['subjects','shelf','deck'],next=()=>{const k=todo.shift();if(!k)return;if(k!=='deck'||choreo)homePart(k);later(next)};setTimeout(()=>later(next),1200)}
