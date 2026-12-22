/* Each chart is its own button and opens that exact chart. */
const tileNames={matrix:'Equation',cloud:'Shadow',sweep:'Curve',push:'Distance',big8:'Number chart',map8:'Arrows',ladder:'Sources',oneArea:'One area',soFar:'M so far',trace:'Gain curve',lift:'Noise on and off',answers:'Noise effect',bend:'Studies',harm:'Missed intervals',plane:'Two dials',stream:'Study by study',fixes:'One fix',oneStudy:'This study',judges:'Dependence',rates:'How often'};
const tileFocus={matrix:0,cloud:55,sweep:45,push:78,big8:0,map8:55,ladder:35,oneArea:0,soFar:0,trace:32,lift:66,answers:45,bend:16,harm:80,plane:45,stream:30,fixes:45,oneStudy:0,judges:18,rates:30};
function chartTile(f,label=tileNames[f.key]){
 const b=button('',()=>{choreo?.carry(q('img',b));open(f.id,f.key)},'tc-tile'),pic=node('picture'),dark=node('source'),im=new Image();
 dark.srcset='assets/t-'+f.key+'-dark.webp';dark.media='(prefers-color-scheme: dark)';im.alt='';im.decoding='async';im.draggable=false;im.src='assets/t-'+f.key+'-light.webp';pic.append(dark,im);
 b.dataset.chart=f.key;im.style.objectPosition=(f.type==='Matrix'?0:50)+'% '+tileFocus[f.key]+'%';b.setAttribute('aria-label','Open '+f.title+', '+names[f.id]);b.append(pic,node('span','',label));return b;
}
function chartTiles(id){const fs=shapes.filter(f=>f.id===id),g=node('div','tc-tiles');g.dataset.n=fs.length;g.append(...fs.map(f=>chartTile(f)));return g}
function renderHome(){
 const picks=[...recent,...order.filter(k=>!recent.includes(k))],title=node('h1'),head=()=>homeIndex<recent.length?'Recent workbench':recent.length?'Workbench':'Start here';homeIndex%=picks.length;
 land.innerHTML='<div class="homeGrid"><aside class="homeSide"></aside><section class="homeMain"></section></div>';
 const side=q('.homeSide',land),column=q('.homeMain',land),quick=node('details','sheet quick');
 quick.innerHTML='<summary>Quick access</summary>';quick.append(button('All charts',()=>route('charts')),button('Workspace',()=>route('workspace')),button('Batch explorer',()=>q('#tb-batch-open').click()));side.append(quick);
 const batch=node('div','sheet pad');batch.append(node('h2','','Example batch'),button('Open batch explorer',()=>q('#tb-batch-open').click()));side.append(batch);
 const hero=node('section','hero sheet'),copy=node('div','heroCopy'),art=node('div','heroArt'),stage=node('div','tc-stage'),name=node('p','tc-view'),go=button('',()=>open(picks[homeIndex]),'primary');
 copy.append(title,name,go);stage.onclick=e=>{if(!e.target.closest('button'))open(picks[homeIndex])};art.append(stage);
 const show=()=>{const id=picks[homeIndex];name.textContent=names[id];if(title.textContent!==head())title.textContent=head();go.textContent='Open '+names[id];stage.replaceChildren(chartTiles(id))};show();
 if(picks.length>1){
  const at=node('small'),pager=node('div','pager'),turn=d=>{choreo?.stop('home');homeIndex=(homeIndex+picks.length+d)%picks.length;show();at.textContent=(homeIndex+1)+' / '+picks.length;choreo?.slide(copy,stage,d)};
  at.textContent=(homeIndex+1)+' / '+picks.length;pager.append(button('‹ Previous',()=>turn(-1)),at,button('Next ›',()=>turn(1)));art.append(pager);choreo?.swipe(art,turn);
 }
 hero.append(copy,art);column.append(hero);
 const shelf=node('section','homeShelf'),sh=node('div','figurehead'),cards=node('div','cards');sh.append(node('h2','','Explore by question'),button('All charts',()=>route('charts')));
 [['trace','Why does the estimate move?'],['plane','Why do intervals miss?'],['bend','What changes the report?']].forEach(([k,ask])=>{const t=chartTile(shapes.find(f=>f.key===k),ask);t.classList.add('tc-ask');cards.append(t)});
 shelf.append(sh,cards);column.append(shelf);
 if(choreo)land.append(choreo.deck({items:order.map(k=>({id:k,name:names[k],tiles:chartTiles(k)})),onOpen:k=>open(k)}));
}
