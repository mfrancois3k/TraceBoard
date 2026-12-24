#!/usr/bin/env python3
"""Builds dist/index.html from the untouched original plus the modules in src/. Every patch must match exactly once."""
import re,hashlib,base64,pathlib,sys
R=pathlib.Path(__file__).parent;s=(R/'src/original.html').read_text()
rd=lambda p:(R/'src'/p).read_text()
def sub(a,b,n=1):
    global s
    if s.count(a)!=n:sys.exit(f'patch matched {s.count(a)}x, wanted {n}: {a[:90]!r}')
    s=s.replace(a,b)
# --- styles: remove the old rail's rules, add ours
i=s.index("/* The rail changes presentation, not the native model");j=s.index('</style>',i)
s=s[:i]+""".tb-precision-active:not(.full) .workgrid{grid-template-columns:minmax(0,1fr)}
.tb-precision-active:not(.full) #tb-inspector,.tb-precision-active #tb-controls-jump{display:none!important}
.tb-precision-active .figure{display:grid;align-items:start;align-content:start}
.tb-precision-active .figure>*{grid-column:1/3}
"""+rd('polish.css')+rd('short.css')+rd('explain.css')+s[j:]
# --- control rail module
i=s.index("(() => {\n'use strict';\nconst q=(s,r=document)=>r.querySelector(s), all=(s,r)=>");j=s.index('</script>',i);s=s[:i]+rd('rail.js')+s[j:]
# --- plugins + choreography ahead of the app shell
k=s.index("<script>\n(()=>{\n'use strict';\nconst motion=window.TraceMotion;")
s=s[:k]+''.join('<script>\n'+rd(f)+'\n</script>\n' for f in('vendor/ScrollTrigger.min.js','vendor/SplitText.min.js','vendor/anime.bundle.js','micro.js','choreo.js'))+s[k:]
sub("const motion=window.TraceMotion;\n","const motion=window.TraceMotion, choreo=window.TraceChoreo;\n")
# --- tempo of the shared helpers: they were 180-270ms fades from 70-90% opacity
sub("{autoAlpha:alpha,y:compact?Math.min(y,4):y,scale},{autoAlpha:1,y:0,scale:1,duration,","{autoAlpha:alpha*.35,y:y*2,scale},{autoAlpha:1,y:0,scale:1,duration:duration*1.7,")
sub("{opacity:b.alpha,y:b.y,x:b.x},{opacity:1,y:0,x:0,duration:b.duration,","{opacity:b.alpha*.3,y:b.y*2.4,x:b.x},{opacity:1,y:0,x:0,duration:b.duration*1.8,")
sub("{opacity:.52,y:compact?7:12}","{opacity:0,y:compact?14:20}")
sub("opacity:panel?.73:step?.48:.43","opacity:0")
sub("{opacity:.62,y:compact?6:10}","{opacity:0,y:compact?12:18}")
sub("defaults:{ease:'power3.inOut',overwrite:'auto'}","defaults:{ease:'power3.out',overwrite:'auto'}")
sub("T[j] = ease(T[j], W.on[j], dt, 170)","T[j] = ease(T[j], W.on[j], dt, 300)")
# --- intro: start the page's entrance as the curtain opens, and still play it after a skip
sub("ctx?.revert();layer.remove();finishIntro=null;","ctx?.revert();layer.remove();finishIntro=null;\n  if(!natural&&!prepared&&stageRoute&&document.visibilityState!=='hidden'){prepared=true;queueMicrotask(stageRoute)}")
# --- app shell
sub("function applyStyle(key){","function applyStyle(key,from){if(from&&choreo){choreo.theme(()=>applyStyle(key),from);return}")
sub("()=>{applyStyle(key);host.open=false;q('summary',host).focus();motion?.reveal('theme-feedback',[q('summary',host)],{y:0,alpha:.90,duration:.18})}","()=>{applyStyle(key,b);host.open=false;q('summary',host).focus()}")
sub("if(screen!=='home')route('home');else window.scrollTo(0,0);","if(screen!=='home')route('home');else window.scrollTo({top:0,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});")
sub("closeViews();}\n screen=s;","closeViews();if(!motion?.isIntroActive())choreo?.leave({home:land,workspace:desk,charts:library}[screen],screen,s);}\n choreo?.stop();screen=s;")
sub("if(s==='charts')renderGallery();\n","if(s==='charts')renderGallery();choreo?.inks();\n")
i=s.index("  motion?.macro('gallery-entry'");j=s.index('\n',i);s=s[:i]+"  choreo?.gallery(library);"+s[j:]
i=s.index(" motion?.macro('workspace-entry',{");j=s.index("\n}",i)
s=s[:i]+" if(visitingNodes||usingBatch)settleControls('inspector-tabs');\n choreo?.workspace({kind,order,view:current,desk,nodes:usingBatch,figureEl:usingBatch?null:native[selection[current]],kindOf:shapes.find(f=>f.key===selection[current])?.type});\n if(usingBatch&&!visitingNodes)choreo?.bars(lab);"+s[j:]
sub("function renderDesk(){\n","function renderDesk(){\n if(!usingBatch&&recent[0]!==current){recent=[current,...recent.filter(k=>k!==current)].slice(0,4);save('recent',recent)}\n choreo?.stop('workspace','bars','flight');\n")
sub(" updateControls();\n}\nfunction shelfCard"," updateControls();choreo?.inks();\n}\nfunction shelfCard")
sub("const b=button('',openFn,'shelfCard');const im=","const b=button('',()=>{choreo?.carry(q('img',b));openFn()},'shelfCard');const im=")
sub("button('Open in Workbench',()=>open(f.id,f.key),'primary')","button('Open in Workbench',()=>{choreo?.carry(q('img',panel));open(f.id,f.key)},'primary')")
sub("if(galType===type)return;galType=type;drawGallery()","if(galType===type)return;choreo?.stop('gallery');galType=type;drawGallery();choreo?.list('gallery-rows',all('.galleryRow',library))")
i=s.index("motion?.sequence('gallery-preview',");j=s.index("},'galleryRow');b.dataset.fig",i);s=s[:i]+"choreo?.stop('gallery','gallery-rows');choreo?.preview(q('#gal-preview'))"+s[j:]
sub("motion?.reveal('gallery-image',[im],{duration:.18,alpha:.78,y:0});","")
i=s.index(" motion?.sequence('brand-handoff',");j=s.index("\n}",i);s=s[:i]+" choreo?.home(land,header,nav);"+s[j:]
sub("function settleFeature(){\n const content=all('.heroCopy .kicker, .heroCopy h1, .heroCopy p',land);\n motion?.macro('home-copy',{heading:content,surface:q('.heroArt img',land),detail:all('.heroArt .pager small',land)});\n}\n","")
sub("precision=window.TracePrecision?.mount({","choreo?.reel(document.getElementById('cv2'));\nprecision=window.TracePrecision?.mount({choreo,")
# a #view link used to land 194px down the page, hiding the title
sub("route(screen,false);storeRoute('replace');performance.mark?.('traceboard:ready');","route(screen,false);storeRoute('replace');performance.mark?.('traceboard:ready');\nif(anchor)addEventListener('load',()=>requestAnimationFrame(()=>window.scrollTo({top:0,behavior:'instant'})),{once:true});")
sub('<meta charset="utf-8">','<meta charset="utf-8">\n<meta name="color-scheme" content="light dark">')
# title, chart, controls: the page heading goes, its one button joins the figure's own actions, and the prose waits behind Notes
sub('</div><button id="tb-batch-open">Batch explorer</button></div>','</div></div>')
sub('title="Expand figure">⛶</button>','title="Expand figure">⛶</button><button id="tb-batch-open">Batch explorer</button>')
sub('<button id="tb-prev">‹ Previous view</button>','<button id="tb-prev">‹ Previous view</button><button id="tb-notes" aria-expanded="false">Notes</button>')
sub("precision=window.TracePrecision?.mount({","q('#tb-notes').onclick=e=>{const on=desk.classList.toggle('tc-notes');e.currentTarget.setAttribute('aria-expanded',on);if(on){const v=all('.scene:not([hidden]) :is(h2,.try,.must)',desk);choreo?.list('notes',v);v.find(x=>x.matches('.must'))?.scrollIntoView({block:'center',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})}};\nprecision=window.TracePrecision?.mount({")
sub('<footer>Formulas:','<footer class="tc-source">Formulas:')
sub('<p class="quiet">Find a figure, preview','<p class="quiet gallery-lede">Find a figure, preview')
sub("if (t < .5) { p.dot(l + 6, p.h - 8, 3","if (t < .5 && p.w > 420) { p.dot(l + 6, p.h - 8, 3")
# charts re-read their colours when the style changes, not only when the system switches to dark
sub("addEventListener('change', () => { readTheme(); redraw++; });","addEventListener('change', () => { readTheme(); redraw++; }); document.addEventListener('tb-theme', () => { readTheme(); redraw++; });")
sub("mark(b,b.dataset.style===style));save('style',style)}","mark(b,b.dataset.style===style));document.dispatchEvent(new Event('tb-theme'));save('style',style)}")
# node map links
sub("map.get(k).push(nodePosition(g));}","map.get(k).push({...nodePosition(g),id:g.id});}")
sub("p.classList.add('settingsLink');","p.classList.add('settingsLink');p.dataset.nodes=arr.map(v=>v.id).join(' ');")
sub(" lab.append(map,mapTools,"," requestAnimationFrame(()=>{if(graph?.isConnected)choreo?.links(graph)});\n lab.append(map,mapTools,")
sub(" const id=pinned?activeNode:peek;pinned=false;peek=null;renderPreview();"," const id=pinned?activeNode:peek;if(pinned)choreo?.dismissCard(previewEl);pinned=false;peek=null;renderPreview();")
# lists that change length
s=s.replace("choreo?.stop('gallery');galType=type;drawGallery();choreo?.list('gallery-rows',all('.galleryRow',library))","choreo?.stop('gallery');const redrawList=()=>{galType=type;drawGallery();choreo?.list('gallery-rows',all('.galleryRow',library))};choreo?choreo.resize(q('#gal-list'),redrawList):redrawList()")
assert "redrawList" in s
sub("node('p','quiet',figs.length+' original figures')","node('p','quiet',figs.length?figs.length+(figs.length===1?' chart':' charts'):'No charts match.')")
sub(" figs.forEach(f=>{const b=button('',()=>{if(galPick"," if(!figs.length)list.append(button('Show all charts',()=>{galType='All';galQuery='';q('#gal-query').value='';drawGallery();q('#gal-query').focus()}));\n figs.forEach(f=>{const b=button('',()=>{if(galPick")
s=s.replace("Replay Spectral Gate","Replay intro")
# plain words: "planted" is the true value the simulation starts from; "twins" are blank copies of the study with no real link in them
for a,b in [("Planted dependence","True dependence"),("Planted gain CV","True gain CV"),("Planted shock","True shock"),("planted shock","true shock"),("Noise planted","True noise"),("`planted ${","`true ${"),("planted: nothing","no true effect"),("√(planted²","√(true²"),("along the planted effect","along the true effect"),("<th>planted</th>","<th>true</th>"),("Squared, nothing planted","Squared, no true effect"),("With nothing planted, a study","With no true effect, a study"),("A planted effect","A true effect"),("is the planted effect","is the true effect"),("Nothing is planted here.","There is no true effect here."),("Then plant dependence","Then add true dependence"),("Only noise is planted, but","Only the noise is real, but"),("with nothing planted","with no true effect"),("Then plant a weak shock","Then add a weak shock"),("Subtract the twins","Subtract blanks"),("subtract the twins","subtract the blanks"),("twins subtracted","blanks subtracted"),("this sample's twins","this sample's blanks"),("Twins, centre","Blanks, centre"),("'twins, centre","'blanks, centre"),("average twin","average blank"),("`twin ${nt} of","`blank ${nt} of"),("${nt} twins","${nt} blanks"),("the twins’ average","the blanks’ average"),("distance from the twins","distance from the blanks"),("twins not yet subtracted","blanks not yet subtracted"),("Twins carry no","Blanks carry no"),("squared, twins","squared, blanks"),("<b>Must be true</b>","<b>The maths</b>")]:
    if a not in s:print('  not found:',a)
    s=s.replace(a,b)
# last axis label ends at the axis instead of running off the card
sub("make('text',{x:l+(r-l)*i/3-8,y:b+18}","make('text',{x:i===3?r:l+(r-l)*i/3-(i?0:8),y:b+18,'text-anchor':i===3?'end':i?'middle':'start'}")
# figure tabs sit above the chart they switch
sub('<div id="tb-native"></div><div id="tb-lab" hidden></div><div id="tb-node-dock" class="parameterDock" hidden></div><div id="tb-shortcuts" class="shorts"></div>','<div id="tb-shortcuts" class="shorts"></div><div id="tb-native"></div><div id="tb-lab" hidden></div><div id="tb-node-dock" class="parameterDock" hidden></div>')
sub("()=>{allViews.hidden=!allViews.hidden}","()=>{allViews.hidden=!allViews.hidden;if(!allViews.hidden)choreo?.list('more',[...allViews.children])}")
# a link straight to a chart opens the chart; the intro belongs to the front door
sub("if(!motion?.play({settleRoute:settleCurrentRoute}))settleCurrentRoute();","if(anchor||!motion?.play({settleRoute:settleCurrentRoute}))settleCurrentRoute();")
# charts that ran out of the top of a wide panel: fit the height as well as the width
sub("n.y * .66)))","n.y * .66, n.y * 1.12 * map.w / (1.8 * (map.h - 24)))))")
sub("[.2, .29, .38, .5, .65, .85].find(z => z > need) || 1.1","[.2, .29, .38, .5, .65, .85, 1.1, 1.5].find(z => z > need) || 2")
sub("Math.max(Math.abs(k.x), k.y / 1.15)","Math.max(Math.abs(k.x), k.y / 1.15, k.y * push.w / (1.68 * (push.h - 26)))")
sub("[.42, .56, .76].find(z => z > far * 1.07) || .76","[.42, .56, .76, 1.05, 1.4].find(z => z > far * 1.07) || 1.4")
sub("make('canvas', { width: 8, height: 8, style: 'width:92px","make('canvas', { width: 8, height: 8, role: 'img', 'aria-label': `M from one ${name}`, style: 'width:92px")
# home, rebuilt from separate chart tiles
i=s.index("function renderHome(){");j=s.index("\nfunction renderGallery(){",i);s=s[:i]+rd('home.js')+s[j+1:]
sub(".slice(0,3);save('recent',recent)",".slice(0,4);save('recent',recent)")
s=s.replace("'squared, blanks', 'twins',","'squared, blanks', 'blanks',").replace("verdict(222, 'twins',","verdict(222, 'blanks',")
# intro: same opening bars, no line, and the bars themselves become the curtain
i=s.index(" layer.innerHTML=`\n  <div class=\"sg-panel sg-left\"");j=s.index(" let ctx=null,timer=null,done=false,prepared=false;",i);A,B=rd('intro.js').split('/*---*/\n');s=s[:i]+A+s[j:]
sub("gs.killTweensOf([...bars,...panels,...introCopy,body,signal,title,slit,layer,head,trace]);","gs.killTweensOf([...bars,...cols,...introCopy,body,panel,sk]);")
i=s.index("  const tl=gs.timeline({defaults:{ease},onComplete:()=>cleanup(true)});");j=s.index("\n },layer);",i);s=s[:i]+B.rstrip()+s[j:]
# --- a view can report "off screen" and "on screen" in one batch: the newest report is the true one
sub("new IntersectionObserver(([e]) => { s.seen = e.isIntersecting; }","new IntersectionObserver(es => { s.seen = es.at(-1).isIntersecting; }")
# --- numbers and charts you can touch
sub("/* A canvas with a coordinate system. */",rd('hand.js')+"/* A canvas with a coordinate system. */")
sub("function setWorld(o) {","function setWorld(o) { document.dispatchEvent(new Event('tb-world')); ")
# shape: E and M hold the edits, S is solved back into M so the equation always stays true
sub("  const line = (id, n) => { const r = $(id).appendChild(make('div', { className: 'f row' }));","""  const HE = new Hand(2, (i, j) => i === j ? i : 2), HM = new Hand(2, (i, j) => i === j ? i : 2); let held = null;
  function twoNow(dt) { const q = two(...T), E1 = HE.apply(Float64Array.of(q.e[0], q.e[1], 0), dt), M1 = HM.apply(Float64Array.of(q.M[0], q.M[3], q.M[1]), dt), e = [E1[0], E1[1]], M = [M1[0], M1[2], M1[2], M1[1]], c = Math.sqrt(e[0] * e[1]) * M1[2], s = [e[0] * M[0], c, c, e[1] * M[3]], k = (s[0] + s[3]) / 2, u = s.map(x => x / k); return held = { e, M, s, k, u, x: (u[0] - u[3]) / 2 / Math.SQRT2, y: u[1] / Math.SQRT2 }; }
  twoNow(0); const cvNow = () => { const q = twoNow(0); return num(Math.hypot(q.x, q.y), 3); }, wipe = now => { HE.clear(now); HM.clear(now); TOUCH.list.forEach(t => t.mark()); }, AB = ['A', 'B'], pairName = (i, j) => i === j ? 'group ' + AB[i] : 'A with B', eqBox = $('.eq', at);
  document.addEventListener('tb-world', () => wipe(false)); let sharedReset = null;
  { const box = g => g.cells[0].parentElement, all2 = { answer: cvNow, clear: () => wipe(false), reset: eqBox }, e1 = { ...all2, can: (i, j) => i === j, name: i => 'Noise ÷ √count, group ' + AB[i], get: i => Math.sqrt(held.e[i]), limits: () => [.1, 2.5], set: (i, j, v) => HE.set(i, i, v * v), has: i => HE.has(i, i), drop: i => HE.drop(i, i) };
    const tE = touchable(box(gE), gE.cells, 2, { ...e1, label: 'E to the one half' }); sharedReset = tE.reset; const rest = { quiet: true, shared: () => sharedReset };
    touchable(box(gM), gM.cells, 2, { ...all2, ...rest, label: 'M', name: (i, j) => 'M, ' + pairName(i, j), get: (i, j) => held.M[2 * i + j], limits: (i, j) => HM.limits(i, j), set: (i, j, v) => HM.set(i, j, v), has: (i, j) => HM.has(i, j), drop: (i, j) => HM.drop(i, j) });
    touchable(box(gF), gF.cells, 2, { ...e1, ...rest, label: 'E to the one half, again' });
    const f = (i, j) => Math.sqrt(held.e[i] * held.e[j]); touchable(box(gS), gS.cells, 2, { ...all2, ...rest, label: 'S', name: (i, j) => 'S, ' + pairName(i, j), get: (i, j) => held.s[2 * i + j], limits: (i, j) => HM.limits(i, j).map(x => x * f(i, j)), set: (i, j, v) => HM.set(i, j, v / f(i, j)), has: (i, j) => HM.has(i, j), drop: (i, j) => HM.drop(i, j) }); }
  const line = (id, n) => { const r = $(id).appendChild(make('div', { className: 'f row' }));""")
sub("label: 'Arrow from round to the current matrix; its length is gain CV' });","label: 'Arrow from round to the current matrix; its length is gain CV. Drag its tip.', grab: true });")
sub("dragOn(sweep, x => { hold();","dragOn(push, (x, y) => { let a = push.ix(x), b = push.iy(y); const r = Math.hypot(a, b), k = r > .69 ? .69 / r : 1; a *= k; b *= k; const q = twoNow(0), S = [1 + Math.SQRT2 * a, Math.SQRT2 * b, 1 - Math.SQRT2 * a].map(v => v * q.k); HM.set(0, 0, S[0] / q.e[0]); HM.set(1, 1, S[2] / q.e[1]); HM.set(0, 1, S[1] / Math.sqrt(q.e[0] * q.e[1])); TOUCH.list.forEach(t => t.mark()); }); dragOn(sweep, x => { hold();")
sub("const q = two(...T), [a, b, , d] = q.s, cv = Math.hypot(q.x, q.y);","const q = twoNow(dt), [a, b, , d] = q.u, cv = Math.hypot(q.x, q.y);")
sub("`v = w′Sw = ${num(v)}`","`v = w′Sw = ${num(v * q.k)}`");sub("`average v = ${num(m)}`","`average v = ${num(m * q.k)}`");sub("`spread of v = ${num(swept * m, 3)}`","`spread of v = ${num(swept * m * q.k, 3)}`")
sub("const stops = [[0, 0, 0], [T[0], 0, 0], [T[0], T[1], 0], [T[0], T[1], T[2]]].map(t => two(...t)), far = Math.max(...stops.map(","const stops = [[0, 0, 0], [T[0], 0, 0], [T[0], T[1], 0], [T[0], T[1], T[2]]].map(t => two(...t)), far = Math.max(...[...stops, q].map(")
sub("p.arrow(p.x(0), p.y(0), p.x(q.x), p.y(q.y), color.ink, 2); });","if (HE.on || HM.on) p.line([to[3], [p.x(q.x), p.y(q.y)]], color.ink3, 1.5, [4, 4]); p.arrow(p.x(0), p.y(0), p.x(q.x), p.y(q.y), color.ink, 2); p.dot(p.x(q.x), p.y(q.y), 6, color.surface, 0, color.ink); });")
# eight: edited cells sit on top of the model
sub("  const map = new Plot($('#map8'),","""  const H8 = new Hand(8, (i, j) => E.at[i][j]), wipe8 = now => { H8.clear(now); TOUCH.list.forEach(t => t.mark()); }, small8 = read.children[0];
  touchable(grid.cells[0].parentElement, grid.cells, 8, { label: 'S, 8 by 8', name: (i, j) => i === j ? 'Group ' + (i + 1) : `Group ${i + 1} with ${j + 1}`, get: (i, j) => H8.live[E.at[i][j]], limits: (i, j) => H8.limits(i, j), set: (i, j, v) => H8.set(i, j, v), has: (i, j) => H8.has(i, j), drop: (i, j) => H8.drop(i, j), clear: () => wipe8(false), reset: read, answer: () => num(place(H8.apply(H8.base)).len, 3) }); document.addEventListener('tb-world', () => wipe8(false));
  const map = new Plot($('#map8'),""")
sub("t.addEventListener('click', () => { W.on = [q >> 2 & 1, q >> 1 & 1, q & 1];","t.addEventListener('click', () => { document.dispatchEvent(new Event('tb-world')); W.on = [q >> 2 & 1, q >> 1 & 1, q & 1];")
sub("hoverable(map); hoverable(ladder);\n  let power","hoverable(map); hoverable(ladder); tapPoint(map, k => tiles.find(t => t.q === [1, 2, 3, 4, 5, 6, 7, 0][k])?.t.click()); tapPoint(ladder, q => tiles.find(t => t.q === q)?.t.click());\n  let power")
sub("const S = part(w, ...T), now = place(S), size = q =>","const S0 = part(w, ...T), size = q =>")
sub("k = size(S), cell = Float64Array.from(S, x => x / k);","k = size(S0), cell = H8.apply(Float64Array.from(S0, x => x / k), dt), S = cell, now = place(S); say(small8, H8.on ? 'gain CV with your numbers' : 'gain CV of these switches');")
sub("const key = [W.turn, focus, power, top, zoom,","const key = [W.turn, H8.key, focus, power, top, zoom,")
# building M: this area's eight numbers, and M itself
sub("  scene('build', dt => {\n","""  const HM = new Hand(8, (i, j) => ix[i][j]), mine = new Map(); let areaOf = 0, zs = [], live = { M: null, now: 0 }; const halt = () => { going = false; stopAt = 0; paint(); }, redo = () => { last = ''; }, wipeM = now => { HM.clear(now); mine.clear(); redo(); TOUCH.list.forEach(t => t.mark()); };
  const cvArea = answerLine($('#oneArea'), 'gain CV with this area in'), cvFar = answerLine($('#soFar'), 'gain CV of M so far');
  const settle = () => { const f = first(clamp(Math.round(k), 4, KMAX)); return num(E.gainCV(HM.apply(mixArea(f.M, clamp(Math.round(k), 4, KMAX)))), 3); };
  function mixArea(M, K) { if (!mine.size) return M; const y = zs.map((v, g) => mine.get(g) ?? v), out = Float64Array.from(M); for (let p = 0; p < P; p++) out[p] += (y[I[p]] * y[J[p]] - zs[I[p]] * zs[J[p]]) / (K - 1); return out; }
  const grp = (r, c) => r ? r - 1 : c - 1; touchable(tableBox, cells, 9, { label: 'One area: eight numbers and their products', digits: 1, can: (r, c) => r + c > 0, name: (r, c) => `Group ${grp(r, c) + 1} in this area`, get: (r, c) => mine.get(grp(r, c)) ?? zs[grp(r, c)], limits: (r, c) => { const z = Math.max(4, Math.ceil(Math.abs(zs[grp(r, c)]))); return [-z, z]; }, set: (r, c, v) => { halt(); mine.set(grp(r, c), v); redo(); }, has: (r, c) => (!r || !c) && mine.has(grp(r, c)), drop: (r, c) => { mine.delete(grp(r, c)); redo(); }, reset: cvArea.parentElement, clear: () => wipeM(false), answer: settle });
  touchable(grid.cells[0].parentElement, grid.cells, 8, { label: 'M so far, 8 by 8', name: (i, j) => i === j ? 'Group ' + (i + 1) : `Group ${i + 1} with ${j + 1}`, get: (i, j) => HM.live[ix[i][j]], limits: (i, j) => HM.limits(i, j), set: (i, j, v) => { halt(); HM.set(i, j, v); redo(); }, has: (i, j) => HM.has(i, j), drop: (i, j) => { HM.drop(i, j); redo(); }, reset: cvFar.parentElement, clear: () => wipeM(false), answer: settle });
  dragOn(chart, x => { halt(); k = clamp(Math.exp(chart.ix(x)), 4, KMAX); slide.set(Math.log(k)); }); sideways(chart);

  scene('build', dt => {
""")
sub("key = [K, tau, redraw, chart.fresh, last === ''].join(); if (key === last) return; last = key;\n    const { M, m, e, n } = first(K), y = m.map(","key = [K, tau, redraw, chart.fresh, HM.key, last === ''].join(); if (key === last) return; last = key;\n    if (areaOf !== K + ':' + tau) { areaOf = K + ':' + tau; if (mine.size) { mine.clear(); TOUCH.list.forEach(t => t.mark()); } }\n    const { M: M0, m, e, n } = first(K); zs = m.map(")
sub("data.nck[(K - 1) * G + g]) / (n[g] * e[g]));\n    say($('#areaName')","data.nck[(K - 1) * G + g]) / (n[g] * e[g])); const y = zs.map((v, g) => mine.get(g) ?? v), M = HM.apply(mixArea(M0, K), dt);\n    say($('#areaName')")
sub("const p = chart, now = E.gainCV(M); p.clear();","const p = chart, now = E.gainCV(M); say(cvArea, num(now, 3)); say(cvFar, num(now, 3)); p.clear();")
sub("data = E.draw(rng, w, KMAX); data.rho","data = E.draw(rng, w, KMAX); document.dispatchEvent(new Event('tb-newdata')); data.rho")
sub("  dragOn(chart, x => { halt();","  document.addEventListener('tb-newdata', () => wipeM(true)); dragOn(chart, x => { halt();")
# raised floor: drag the true effect
sub("slider(box, { name: 'True noise', min: 1, max: 3, step: .05, value: 2.2, cls: 'noise', show: x => `noisiest group ${x.toFixed(1)}×`, act: x => { ratio = x; reset(); } });","const noiseSlide = slider(box, { name: 'True noise', min: 1, max: 3, step: .05, value: 2.2, cls: 'noise', show: x => `noisiest group ${x.toFixed(1)}×`, act: x => { ratio = x; reset(); } });\n  const pull = plot => { dragOn(plot, x => { const goal = clamp(plot.ix(x), 0, 1), of = r => { const w = E.world(0, -Math.log(r), 0), S = new Float64Array(E.P); w.sd.forEach((v, g) => { S[E.at[g][g]] = v * v; }); return E.gainCV(S); }; let l = 1, h = 3; for (let i = 0; i < 18; i++) { const c = (l + h) / 2; of(c) < goal ? l = c : h = c; } const next = Math.round(l * 20) / 20; if (next !== ratio) { ratio = next; reset(); noiseSlide.set(next); } }); sideways(plot); };")
sub("label: 'The noise effect in each sample, plain and with the blanks subtracted' });","label: 'The noise effect in each sample, plain and with the blanks subtracted' }); pull(map); pull(dots);")
# centre and width: the stream can be pulled sideways, the shrink chart picks a number of areas
sub("dragOn(plane, (x, y) => { who = 'free'; $('input[type=radio]', who2.lastChild).checked = true; fixB = fixW = false; swB.set(false); swW.set(false); free = [clamp(plane.ix(x), -4, 4), clamp(plane.iy(y), .05, 2.3)];","const letGo = () => { who = 'free'; $('input[type=radio]', who2.lastChild).checked = true; fixB = fixW = false; swB.set(false); swW.set(false); }; dragOn(stream, x => { const w1 = w; letGo(); free = [clamp(stream.ix(x), -4, 4), w1]; if (Math.abs(free[0]) < .1) free[0] = 0; b = free[0]; }); sideways(stream);\n  shrink.c.classList.add('tap'); shrink.c.addEventListener('click', e => { const v = shrink.ix(e.clientX - shrink.c.getBoundingClientRect().left); let i = 0; KS.forEach((q, k) => { if (Math.abs(Math.log(q) - v) < Math.abs(Math.log(KS[i]) - v)) i = k; }); many.querySelectorAll('input')[i].click(); });\n  dragOn(plane, (x, y) => { letGo(); free = [clamp(plane.ix(x), -4, 4), clamp(plane.iy(y), .05, 2.3)];")
# full run: edit the study's M, or pull the study line, and every rule judges again
sub("  scene('run', dt => {\n","""  const HR = new Hand(8, (i, j) => ix[i][j]); let raw0 = null; const cvRun = answerLine($('#oneStudy'), 'gain CV of this study'), wipeR = now => { HR.clear(now); TOUCH.list.forEach(t => t.mark()); };
  $('#oneStudy').insertBefore(cvRun.parentElement, small);
  const halt = () => { if (going) { going = false; say(play, 'Run'); } if (job) { let r; do r = job.next(); while (!r.done); job = null; now = r.value; done = finish(now); raw0 = null; } if (!raw0) raw0 = { now, done }; };
  const edit = dt => { if (!raw0) return; if (going) { raw0 = null; wipeR(true); return; } const e = raw0.now.e, M = HR.apply(e.M, dt); if (raw0.key === HR.key) return; raw0.key = HR.key; const c = E.versions(e.n, e.s2, M); now = { ...raw0.now, e: { ...e, M }, c }; if (raw0.done) { const r = E.judge(now, 2); done = { ...raw0.done, ...r, floor: r.raw - r.est2 }; } };
  touchable(grid.cells[0].parentElement, grid.cells, 8, { label: 'M from this study, 8 by 8', name: (i, j) => i === j ? 'Group ' + (i + 1) : `Group ${i + 1} with ${j + 1}`, get: (i, j) => now.e.M[ix[i][j]], limits: (i, j) => { halt(); HR.apply(raw0.now.e.M); return HR.limits(i, j); }, set: (i, j, v) => { halt(); HR.set(i, j, v); }, has: (i, j) => HR.has(i, j), drop: (i, j) => HR.drop(i, j), reset: cvRun.parentElement, clear: () => wipeR(false), answer: () => { edit(0); return num(E.gainCV(now.e.M), 3); } });
  dragOn(judge, x => { halt(); const M = raw0.now.e.M, goal = Math.max(0, judge.ix(x)), at2 = t => Float64Array.from(M, (v, p) => E.I[p] === E.J[p] ? v : v * t), of = t => { const c = E.versions(raw0.now.e.n, raw0.now.e.s2, at2(t)); return first(c); }; let l = 0, h = 3; for (let i = 0; i < 16; i++) { const c = (l + h) / 2; of(c) < goal ? l = c : h = c; } const S = at2(l); for (let i = 0; i < 8; i++) for (let j = 0; j < i; j++) HR.set(i, j, S[ix[i][j]]); TOUCH.list.forEach(t => t.mark()); }); sideways(judge);

  scene('run', dt => {
    edit(dt);
""")
sub("say($('#oneOf'), `${KS[ki].toLocaleString('en-US')} areas`);","say($('#oneOf'), `${KS[ki].toLocaleString('en-US')} areas`); say(cvRun, num(E.gainCV(M), 3));")
# --- the Lab
sub("<script>\n(()=>{\n'use strict';\nconst motion=window.TraceMotion","<script>\n"+rd('lab.js')+"</script>\n<script>\n(()=>{\n'use strict';\nconst motion=window.TraceMotion")
sub("i < 40; i++) { const x = rng.uniform() * t;","i < m; i++) { const x = rng.uniform() * t;");sub("function draw(rng, { p, sd, tau }, K) {","function draw(rng, { p, sd, tau, m = 40 }, K) {")
sub("const H8 = new Hand(","const H8 = HANDS.eight = new Hand(");sub("const HE = new Hand(2, (i, j) => i === j ? i : 2), HM = new Hand(","const HE = HANDS.E = new Hand(2, (i, j) => i === j ? i : 2), HM = HANDS.M = new Hand(")
sub("  document.addEventListener('tb-world', () => wipe(false));","  MATRIX.shape = () => { const q = twoNow(0); return { name: 'S from the matrix equation', rows: [[q.s[0], q.s[1]], [q.s[2], q.s[3]]], cv: Math.hypot(q.x, q.y) }; }; MATRIX.shape.exact = () => { const q = two(...W.on); return Math.hypot(q.x, q.y); };\n  document.addEventListener('tb-world', () => wipe(false));")
sub("document.addEventListener('tb-world', () => wipe8(false));","document.addEventListener('tb-world', () => wipe8(false)); MATRIX.eight = () => ({ name: 'S for eight groups', rows: H8.full(H8.live), cv: place(H8.live).len });")
sub("  document.addEventListener('tb-newdata', () => wipeM(true));","  MATRIX.build = () => ({ name: 'M so far', rows: HM.full(HM.live), cv: E.gainCV(HM.live) }); MATRIX.build.exact = { most: KMAX, value: x => reported(x), at: () => clamp(Math.round(k), 4, KMAX), busy: () => going, edited: () => HM.pins.size + mine.size > 0, move: x => { halt(); k = x; slide.set(Math.log(x)); } }; document.addEventListener('tb-newdata', () => wipeM(true));")
sub("  dragOn(judge, x => { halt();","  MATRIX.run = () => ({ name: 'M from this study', rows: Array.from({ length: 8 }, (_, i) => Array.from({ length: 8 }, (_, j) => now.e.M[ix[i][j]])), cv: E.gainCV(now.e.M) });\n  dragOn(judge, x => { halt();")
sub("const glyphs={","const glyphs={lab:'<path d=\"M9 3h6M10 3v6l-5.5 9A2 2 0 0 0 6.2 21h11.6a2 2 0 0 0 1.7-3L14 9V3M7.5 15h9\"/>',")
sub("library=node('section','libraryScreen');main.prepend(land,desk,library);","library=node('section','libraryScreen'), labHost=node('section');labHost.hidden=true;main.prepend(land,desk,library,labHost);")
sub("[['home','Home'],['workspace','Workspace'],['charts','Charts']]","[['home','Home'],['workspace','Workspace'],['charts','Charts'],['lab','Lab']]")
sub("screen==='charts'?'#charts':location.pathname","screen==='charts'?'#charts':screen==='lab'?'#lab':location.pathname")
sub("charts:library}[screen],screen,s)","charts:library,lab:labHost}[screen],screen,s)")
sub("library.hidden=s!=='charts';","library.hidden=s!=='charts';labHost.hidden=s!=='lab';")
sub("if(s==='charts')renderGallery();choreo?.inks();","if(s==='charts')renderGallery();if(s==='lab')lab2.enter();else lab2?.leave();choreo?.inks();")
sub("else if(k==='charts')route('charts');\n","else if(k==='charts')route('charts');else if(k==='lab')route('lab');\n")
sub("!['home','workspace','charts'].includes(saved.screen)","!['home','workspace','charts','lab'].includes(saved.screen)")
sub("screen==='charts'?q('.libraryScreen h1')","screen==='lab'?q('h1',labHost):screen==='charts'?q('.libraryScreen h1')")
sub("let restoringNav=false, precision=null,","let restoringNav=false, precision=null, lab2=null,")
sub("if(anchor==='#charts')screen='charts';","lab2=window.TraceLab.mount(labHost,{choreo,open:k=>open(k)});\nif(anchor==='#charts')screen='charts';if(anchor==='#lab')screen='lab';")
sub('<button id="tb-batch-open">Batch explorer</button>','<button id="tb-save">Save run</button><button id="tb-export">Export</button><button id="tb-batch-open">Batch explorer</button>')
sub("precision=window.TracePrecision?.mount({choreo,desk,","q('#tb-save').onclick=()=>{const m=MATRIX[current]();window.TraceLab.keep({kind:'Gain CV',title:names[current],value:m.cv.toFixed(3),cv:m.cv,view:current,state:window.TraceLab.State.get()})};\nq('#tb-export').onclick=()=>{const key=selection[current],m=MATRIX[current]?.(),isM=['matrix','big8','soFar','oneStudy'].includes(key),c=isM?null:q('canvas',native[key]);window.TraceLab.exportSheet({title:shapes.find(f=>f.key===key).title,matrix:m,canvas:c})};\nprecision=window.TracePrecision?.mount({choreo,desk,")
sub("function settleWorkspace(kind='route'){","function settleWorkspace(kind='route'){q('#tb-save').hidden=usingBatch||mode!=='chart'||!['shape','eight'].includes(current);q('#tb-export').hidden=usingBatch||mode!=='chart';")
# --- first reviewer's defects
sub("const wide = Math.max(.74, a * 1.9);","const wide = Math.max(.74, a * 1.9, (f + 3.2 / Math.sqrt(K) * .3 + .1) * p.w / (p.h - 26));")
sub("over = c => light(c) > 140 ? '#191919' : '#ffffff'","glow1 = c => c.reduce((s, v, i) => { v /= 255; return s + [.2126, .7152, .0722][i] * (v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); }, 0), over = c => { const l = glow1(c); return (l + .05) / .0593 > 1.05 / (l + .05) ? '#191919' : '#ffffff'; }")
sub("g.textAlign = at; g.textBaseline = base;","""g.textAlign = at; g.textBaseline = base;
    const wide = g.measureText(t).width, room = this.w - 4; if (wide > room && t.includes(' ')) { const w = t.split(' '); let cut = 1, best = 1e9; for (let i = 1; i < w.length; i++) { const m = Math.max(g.measureText(w.slice(0, i).join(' ')).width, g.measureText(w.slice(i).join(' ')).width); if (m < best) { best = m; cut = i; } } this.text(w.slice(0, cut).join(' '), x, y, { at, base, ink, size, weight, halo }); this.text(w.slice(cut).join(' '), x, y + size * 1.25, { at, base, ink, size, weight, halo }); return; }
    const from = at === 'right' ? x - wide : at === 'center' ? x - wide / 2 : x; if (from >= -60 && from + wide <= this.w + room) x += from < 2 ? 2 - from : from + wide > this.w - 2 ? this.w - 2 - from - wide : 0;""")
sub("route('workspace',true,false);\n","{const from=document.activeElement;route('workspace',true,false);if(!target&&!restoringNav&&(from===document.body||land.contains(from)||library.contains(from)||labHost.contains(from)))title.focus({preventScroll:true})}\n")
sub("b.append(node('span','typeIcon',icons[f.type]),","{const im=new Image(),pic=node('picture','rowPic'),d=node('source');d.srcset='assets/t-'+f.key+'-dark.webp';d.media='(prefers-color-scheme: dark)';im.src='assets/t-'+f.key+'-light.webp';im.alt='';im.loading='lazy';im.decoding='async';pic.append(d,im);b.append(pic)}b.append(")
sub("p.axes(-.2, wide - .2, -.058, wide * (p.h - 26) / p.w - .058, [6, 0, 20, 0]);","const under = Math.max(.058, 36 * wide / p.w); p.axes(-.2, wide - .2, -under, wide * (p.h - 26) / p.w - under, [6, 0, 20, 0]);")
sub("const f=figs.find(g=>g.key===galPick);panel","const f=figs.find(g=>g.key===galPick)||(innerWidth>900?figs[0]:undefined);panel")
sub('<button id="tb-save">Save run</button><button id="tb-export">Export</button><button id="tb-batch-open">Batch explorer</button>',''.join('<button id="%s" class="tc-icon" aria-label="%s" title="%s"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="%s"/></svg><span>%s</span></button>'%(i,t,t,d,t) for i,t,d in[('tb-save','Save run','M6 4h12v16l-6-4-6 4z'),('tb-export','Export','M12 15V4m-4 4 4-4 4 4M5 13v7h14v-7'),('tb-batch-open','Batch explorer','m12 3 9 5-9 5-9-5zM3 13l9 5 9-5')]))
# --- 8 groups: exact answers. The 120 axes of the E8 lattice average any fourth-power expression exactly, so sd / mean over them is the exact gain CV.
import re as _re
_u=_re.search(r"  const U = new Float64Array\(Uint8Array\.from\(atob\('[^']+'\).*\n",s).group(0)
sub(_u,"""  const U = new Float64Array(R * G);
  { const axes = [], rng = makeRng(8), Q = [];
    for (let i = 0; i < G; i++) for (let j = i + 1; j < G; j++) for (const k of [1, -1]) { const v = new Array(G).fill(0); v[i] = 1; v[j] = k; axes.push(v); }
    for (let b = 0; b < 128; b++) { const v = [.5]; let odd = 0; for (let i = 1; i < G; i++) { const k = b >> (i - 1) & 1; odd ^= k; v.push(k ? -.5 : .5); } if (!odd) axes.push(v); }
    for (let i = 0; i < G; i++) { const v = Array.from({ length: G }, () => rng.normal()); for (const q of Q) { const d = q.reduce((s, x, k) => s + x * v[k], 0); q.forEach((x, k) => { v[k] -= d * x; }); } const l = Math.hypot(...v); Q.push(v.map(x => x / l)); }
    axes.forEach((v, r) => { for (let i = 0; i < G; i++) U[r * G + i] = Q[i].reduce((s, x, k) => s + x * v[k], 0) / Math.SQRT2; }); }
""")
sub("const G = 8, R = 100, P","const G = 8, R = 120, P")
sub("  // The same 100 settings the checks used: 100 unit vectors of 8 weights.","  // 120 settings of the 8 weights: the axes of the E8 lattice, turned once at random. They stand in for every possible setting exactly.")
sub("return Math.sqrt(ss / (R - 1)) / mean;","return Math.sqrt(ss / R) / mean;")
sub("(out[r] / m - 1) / Math.sqrt(R - 1);","(out[r] / m - 1) / Math.sqrt(R);")
sub("const d = 2 * (v[r] - m) / ((R - 1) * m * m)","const d = 2 * (v[r] - m) / (R * m * m)")
sub("8 groups, 100 settings</span>","8 groups</span>")
sub("compares this page with both.","compares the original page with both; this page now covers every setting exactly, so its answers differ slightly.")
sub("${done.above + 1} from the top of 200: found in the first 5 or last 5","rank ${done.above + 1} of 200 · found in first or last 5")
# --- nothing of the old page shows before the new one is ready
sub("<style>\n:root {\n  color-scheme: light;","""<style>
html:not(.tb-on) body{animation:tb-wait 0s 5s forwards;visibility:hidden}
@keyframes tb-wait{to{visibility:visible}}
</style>
<style>
:root {
  color-scheme: light;""")
sub("route(screen,false);storeRoute('replace');performance.mark?.('traceboard:ready');","route(screen,false);storeRoute('replace');document.documentElement.classList.add('tb-on');performance.mark?.('traceboard:ready');")
# --- Expand grows the figure from its old edges to its new ones
sub("function setExpand(v){expanded=v;","const chartBox=()=>all('.scene:not([hidden]) :is(.panel,.eq)',nbody).find(e=>e.checkVisibility());\nfunction setExpand(v){const wasBox=expanded!==v&&chartBox()?.getBoundingClientRect();expanded=v;")
sub("'Restore figure':'Expand figure';precision?.refresh();}","'Restore figure':'Expand figure';precision?.refresh();if(wasBox)choreo?.grow(chartBox(),wasBox);}")
# --- labels never print on top of each other: a lighter label gives way to one already there, or to a bold one from the last frame
sub("    const from = at === 'right' ? x - wide :","    const mine = () => { const l = at === 'right' ? x - wide : at === 'center' ? x - wide / 2 : x, t0 = base === 'top' ? y : base === 'bottom' ? y - size : y - size / 2; return [l, t0 + size * .1, l + wide, t0 + size * .9, weight >= 600]; }, hits = (a, b) => a[0] < b[2] + 5 && b[0] < a[2] + 5 && a[1] < b[3] && b[1] < a[3]; let from = at === 'right' ? x - wide :")
sub("from + wide > this.w - 2 ? this.w - 2 - from - wide : 0;","from + wide > this.w - 2 ? this.w - 2 - from - wide : 0; { const m = mine(), now = this.tags ||= []; if (!m[4] && (now.some(q => hits(m, q)) || this.bold?.some(q => hits(m, q)))) return; if (m[4] && now.some(q => !q[4] && hits(m, q))) this.fresh = true; now.push(m); }")
sub("clear() { this.fresh = false;","clear() { this.fresh = false; this.bold = (this.tags || []).filter(q => q[4]); this.tags = [];")
# --- an address typed or followed lands at the top, and Back where you were: never at the browser's own anchor
sub("if(!saved?.tbNav||saved.hash!==location.hash){routeFromHash();return}","if(!saved?.tbNav||saved.hash!==location.hash){routeFromHash();landAt=0;return}landAt=saved.journey?.scrollY>160?saved.journey.scrollY:0;")
sub("window.addEventListener('hashchange',()=>{if(history.state?.tbNav","let landAt=null;\nwindow.addEventListener('hashchange',()=>{if(landAt!=null){const y=landAt,go=()=>{window.scrollTo({top:y,behavior:'instant'});choreo?.arrive()};landAt=null;go();requestAnimationFrame(go)}if(history.state?.tbNav")
# --- files are saved the same way everywhere
sub(" const url=URL.createObjectURL(new Blob([text],{type})), a=node('a');a.href=url;a.download=label;a.click();setTimeout(()=>URL.revokeObjectURL(url),1500);"," window.TraceLab.saveFile(label,new Blob([text],{type})).catch(()=>{});")
# --- a chart that changes size keeps its last drawing, scaled, until it is drawn again
sub("Object.assign(this, { w, h, d, fresh: true }); this.c.width = Math.round(w * d); this.c.height = Math.round(h * d); this.c.style.height = h + 'px';","if (!this.fresh && this.c.width && this.c.height) { const s = this.snap ||= document.createElement('canvas'); s.width = this.c.width; s.height = this.c.height; s.getContext('2d').drawImage(this.c, 0, 0); } Object.assign(this, { w, h, d, fresh: true }); this.c.width = Math.round(w * d); this.c.height = Math.round(h * d); this.c.style.height = h + 'px'; if (this.snap) this.g.drawImage(this.snap, 0, 0, this.c.width, this.c.height);")
# --- the old gain chart fades under the new one
sub("rememberEntry();current=k;if(key)selection[k]=key;usingBatch=false;","if(screen==='workspace'&&!usingBatch&&mode==='chart')choreo?.hold(nbody,chartBox());rememberEntry();current=k;if(key)selection[k]=key;usingBatch=false;")
sub("rememberEntry();selection[current]=g.key;usingBatch=false;mode='chart';","if(!usingBatch&&mode==='chart')choreo?.hold(nbody,chartBox());rememberEntry();selection[current]=g.key;usingBatch=false;mode='chart';")
# --- a dialog belongs to the page it was opened on: leaving that page closes it
sub("window.addEventListener('popstate',e=>{\n motion?.dismiss();","const shutDialogs=()=>all('dialog[open]').forEach(d=>d.close());window.addEventListener('hashchange',shutDialogs);\nwindow.addEventListener('popstate',e=>{\n shutDialogs();motion?.dismiss();")
# --- Chart, Nodes and Batch explorer hand over with the same fade as every other change of chart
sub("function enterExplorer(nextMode){","const holdDesk=()=>{if(screen==='workspace')choreo?.hold(nbody.parentElement,usingBatch?q(mode==='nodes'?'#tb-map':'#tb-batch',lab):chartBox())};\nfunction enterExplorer(nextMode){\n holdDesk();")
sub("function backToSource(){","function backToSource(){\n holdDesk();")
sub("rememberEntry();mode='chart';motion?.reset('drift-lanes');","holdDesk();rememberEntry();mode='chart';motion?.reset('drift-lanes');")
# --- while the page is still loading, charts take a provisional size; the observer gives them the real one before the first paint
sub("requestAnimationFrame(() => this.fit())).observe(host); this.fit();","requestAnimationFrame(() => this.fit())).observe(host); if (document.readyState === 'loading') Object.assign(this, { w: 320, h: typeof height === 'function' ? height(320) : height, d: 1, fresh: true }); else this.fit();")
# --- the simulation library
sub("window.TraceLab = Object.freeze(","window.TraceLab = Object.freeze(")
i=s.index("window.TraceLab = Object.freeze(");j=s.index("</script>",i)+len("</script>");s=s[:j]+"\n<script>\n"+rd('sims.js')+"</script>\n<script>\n"+rd('fit.js')+"</script>\n<script>\n"+rd('goal.js')+"</script>\n<script>\n"+rd('simcode.js')+"</script>"+"".join("\n<script>\n"+rd(f)+"</script>" for f in ('formulas.js','formula.js','explain.js') if (R/'src'/f).exists())+s[j:]
sub("labHost.hidden=true;main.prepend(land,desk,library,labHost);","const simHost=node('section');labHost.hidden=simHost.hidden=true;main.prepend(land,desk,library,labHost,simHost);")
sub("['charts','Charts'],['lab','Lab']]","['charts','Library'],['lab','Lab']]")
sub("screen==='charts'?'#charts':screen==='lab'?'#lab'","screen==='charts'?'#charts':screen==='sim'?'#sim-'+simId:screen==='lab'?'#lab'")
sub("charts:library,lab:labHost}[screen]","charts:library,lab:labHost,sim:simHost}[screen]")
sub("labHost.hidden=s!=='lab';","labHost.hidden=s!=='lab';simHost.hidden=s!=='sim';")
sub("if(s==='lab')lab2.enter();else lab2?.leave();","if(s==='lab')lab2.enter();else lab2?.leave();if(s==='sim')sims.enter(simId);else sims?.leave();")
sub("choreo?.stop();screen=s;land.hidden","if(screen!==s)window.TraceAsk?.close();choreo?.stop();screen=s;land.hidden")
sub("else if(k==='lab')route('lab');\n","else if(k==='lab')route('lab');else if(isSim(k)){simId=k.slice(4);route('sim')}else if(k.startsWith('formula-')&&!window.TraceFormula.open(k.slice(8)))route('charts');\n")
sub("'charts','lab'].includes(saved.screen)","'charts','lab','sim'].includes(saved.screen)")
sub("  current=saved.current;\n","  current=saved.current;if(isSim((saved.hash||'').slice(1)))simId=saved.hash.slice(5);\n")
sub("screen==='lab'?q('h1',labHost):","screen==='lab'?q('h1',labHost):screen==='sim'?q('h1',simHost):")
sub("precision=null, lab2=null,","precision=null, lab2=null, sims=null, simId='averages',")
sub("lab2=window.TraceLab.mount(labHost,{choreo,open:k=>open(k)});","""lab2=window.TraceLab.mount(labHost,{choreo,open:(k,state)=>{if(k.startsWith('lab-')){lab2.load(k.slice(4),state);return}if(!isSim(k))return open(k);openSim(k.slice(4));if(state)sims.restore(simId,state)}});
sims=window.TraceSims.mount(simHost,{choreo,back:k=>k==='formula'?backToFormulas():route('charts'),onOpen:k=>{simId=k;storeRoute()}});window.TraceAsk?.host({dock:nav,sim:()=>screen==='sim'?sims.ask():null,grid:()=>seenOf('.workgrid',document)||null,scene:askScene,here:askHere});if(isSim(anchor.slice(1))){simId=anchor.slice(5);screen='sim'}window.TraceFormula.host(state=>{formulaAt=state.p.id;if(screen==='charts')leaveFormulas();else if(screen!=='sim'||simId!=='formula')formulaPlace=null;openSim('formula');sims.restore('formula',state)});{const f=anchor.startsWith('#formula-')&&window.TraceFormula.state(anchor.slice(9));if(f){simId='formula';screen='sim';sims.restore('formula',f)}}""")
sub("function routeFromHash(){","""const SIMS=window.TraceSims.LIB,isSim=k=>k.startsWith('sim-')&&SIMS.some(d=>d.id===k.slice(4));
function openSim(k){simId=k;route('sim');q('h1',simHost).focus({preventScroll:true})}
function routeFromHash(){""")
i=s.index("function renderGallery(){");j=s.index("function focusGalleryPreview(){");k=s.index("function drawGallery(){");e=s.index("const query=q('#tb-query'),results=q('#tb-results');")
s=s[:i]+rd('library.js')+rd('askpage.js')+s[e:]
sub(" rows.sort((a,b)=>Number("," FORMULAS.LIST.filter(e=>formulaText(e).includes(flat(k))).forEach(e=>rows.push([e.name+' · '+chapterOf(e),()=>openFormula(e.id)]));\n SIMS.filter(d=>(d.title+' '+catName(d.cat)).toLowerCase().includes(k)).forEach(d=>rows.push([d.title+' · '+catName(d.cat),()=>openSim(d.id)]));\n rows.sort((a,b)=>Number(")
# --- keyboard, names and contrast
sub('<h2 id="tb-title" tabindex="-1">','<h2 id="tb-title" aria-level="1" tabindex="-1">')
sub("(l + .05) / .0593 > 1.05 / (l + .05) ? '#191919' : '#ffffff'","(l + .05) / .05 > 1.05 / (l + .05) ? '#000000' : '#ffffff'")
sub("min-height:40px;padding:8px 12px;border-radius:9px;border:1px solid var(--tb-line)","min-height:44px;padding:8px 12px;border-radius:9px;border:1px solid var(--tb-line)")
# --- a typed value is used as typed: the slider lets go of its steps for it, and the text shows every digit of it
sub("const pct = (x, d = 0) => (100 * x).toFixed(d) + '%';",r"""const pct = (x, d = 0) => num(100 * x, d) + '%';
/* A value someone chose has few digits; one that a drag or a logarithm made has many. */
const clean = v => { const t = String(+v.toPrecision(12)); return t.replace(/e.*|[-.]/g, '').replace(/^0+/, '').length <= 9; };
const ROUNDED = new Set();
/* The text for a value, with the digits its format rounded away put back. */
function precise(t, v) {
  /* one that was solved for shows as many digits as its control does, or three when that would say too little; the exact field has them all */
  if (ROUNDED.has(v)) { const s = +(/\d[\d,]*(?:\.\d+)?/.exec(t)?.[0].replace(/,/g, '') ?? NaN), x = Math.abs(v); if (/×/.test(t) || [1, 100, 60].some(k => Math.abs(s - k * x) <= 5e-3 * k * x)) return t; v = +v.toPrecision(3); }
  if (/×\s?10[⁻⁰¹²³⁴⁵⁶⁷⁸⁹]/.test(t)) return t; /* a power of ten has all its digits already */
  const f = [Math.abs(v)]; if (/%/.test(t)) f.unshift(100 * f[0]); if (/ a second$/.test(t)) f.push(60 * f[0]); if (/×/.test(t)) f.push(Math.exp(f[0]));
  for (const m of [...t.matchAll(/(?<![\d.,])\d[\d,]*(?:\.\d+)?/g)].reverse()) { const shown = +m[0].replace(/,/g, ''), d = (m[0].split('.')[1] || '').length, x = f.find(q => Math.abs(q - shown) <= .5000001 * 10 ** -d); if (x == null) continue; const y = +x.toPrecision(12); if (Math.abs(y - shown) < 1e-11 * (1 + y) || !clean(x)) return t; const before = t.slice(0, m.index), sign = v < 0 && !shown && !/[−±]/.test(before) ? '−' : ''; return before.replace(/\$?$/, c => sign + c) + y.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: 12 }) + t.slice(m.index + m[0].length); }
  return t;
}
/* Put a value on a slider, off its steps if need be. The next drag or arrow key goes back to them. */
function setExact(r, v) { const st = r.dataset.step ||= r.step || '1', k = (v - r.min) / st; r.step = st === 'any' || Math.abs(k - Math.round(k)) > 1e-9 ? 'any' : st; r.value = String(v); }
const onSteps = r => { if (r.dataset.step) r.step = r.dataset.step; };""")
sub("function arrowKeys(range) {","function arrowKeys(range) { for (const e of ['pointerdown', 'keydown']) range.addEventListener(e, () => onSteps(range));")
sub("const t = show(v); say(out, t); range.setAttribute('aria-valuetext', t); };","const t = precise(show(v), v); say(out, t); range.setAttribute('aria-valuetext', t); }; range.show = show;")
sub("paint(); return { box, set(v) { range.value = v; paint(); }","paint(); return { box, count(on) { if (on) range.dataset.count = 1; return this; }, set(v) { setExact(range, v); paint(); }")
sub("areas = x => { const k = Math.exp(x); return","areas = x => { const k = Math.exp(x); if (clean(k)) return Math.round(k); return")
sub("x => x < .005 ? 'none' : `area shock","x => x < .005 && !(x && clean(x)) ? 'none' : `area shock")
sub("W[KEY[j]] = j > 1 ? x : Math.abs(x) < .045","W[KEY[j]] = j > 1 || r.exact ? x : Math.abs(x) < .045")
sub("say(out, words[j](x)); r.setAttribute('aria-valuetext', words[j](x));","const t = precise(words[j](x), x); say(out, t); r.setAttribute('aria-valuetext', t);")
sub("return r < 1.02 ? 0 : r.toFixed(1) + '×'; };","return r < 1.02 && !(r > 1 && clean(r)) ? 0 : r.toFixed(1) + '×'; };")
sub("show: x => x < .012 ? 'nothing' : num(x, 3)","show: x => x < .0005 ? 'nothing' : num(x, 3)")
sub("{ a = x < .012 ? 0 : Math.min(x, .3);","{ a = x < (fromSlider ? .0005 : .012) ? 0 : Math.min(x, .3);")
sub("for(const el of [r,number]){el.min=c.min;el.max=c.max;el.step=c.step;el.value=shown}","for(const el of [r,number]){el.min=c.min;el.max=c.max;el.step=el===r||c.step>=1?c.step:'any';if(el===r)setExact(r,shown);else el.value=shown}")
sub("if(!Number.isFinite(val)||val<c.min||val>c.max||!el.validity.valid){el.value=shown;return}r.value=number.value=val;","el.setCustomValidity?.('');if(!Number.isFinite(val)||val<c.min||val>c.max||!el.validity.valid){if(el===number){el.setCustomValidity(`Enter ${c.step>=1?'a whole number from ':''}${c.min} to ${c.max}.`);el.reportValidity()}else el.value=shown;return}setExact(r,val);number.value=val;")
# a chart remembers the words and the handles it drew, so it can be described and moved without a pointer
sub("this.height = height; this.points = [];","this.height = height; this.points = []; this.said = []; this.spots = []; this.c.plot = this;")
sub("this.points.length = 0; }","this.points.length = this.said.length = this.spots.length = 0; }")
sub("dot(x, y, r, fill, ring = 0, stroke) { const g = this.g;","dot(x, y, r, fill, ring = 0, stroke) { const g = this.g; if (r >= 6) this.spots.push([x, y]);")
sub("    if (halo) { g.strokeStyle = color.surface; g.lineWidth = 4;","    if (weight >= 600 || /[a-z]{2}/i.test(t)) this.said.push([t, x, y]);\n    if (halo) { g.strokeStyle = color.surface; g.lineWidth = 4;")
i=s.index("function hoverable(plot) {");s=s[:i]+r"""const cross = document.body.appendChild(make('div', { className: 'tc-cross', hidden: true }));
/* Keys for a chart: arrows move its handle (Shift moves further), Enter takes the next handle. Moving wins over reading. */
function keysOn(plot, hint, way) {
  const c = plot.c, first = !c.keys; if (!first && !way.drag) return; c.keys = way; c.named ||= c.getAttribute('aria-label').replace(/([.?!])?$/, (m, end) => (end || '.') + ' '); c.setAttribute('aria-label', c.named + hint); if (!first) return;
  let at = null, held = false, last = -1e9; c.tabIndex = 0; c.setAttribute('role', 'application'); c.setAttribute('aria-roledescription', 'chart');
  const show = () => { const b = c.getBoundingClientRect(); plot.at = at; cross.hidden = false; cross.style.translate = `${b.left + at[0]}px ${b.top + at[1]}px`; }, stop = () => { if (held) { held = false; c.keys.end?.(); } };
  c.addEventListener('focus', () => { at = plot.at = null; }); c.addEventListener('pointerdown', () => { cross.hidden = true; }); c.addEventListener('blur', () => { stop(); cross.hidden = true; tip.style.opacity = 0; }); c.addEventListener('keyup', stop); addEventListener('scroll', () => { cross.hidden = true; }, { passive: true });
  c.addEventListener('keydown', e => { let d = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] }[e.key]; const next = e.key === 'Enter' || e.key === ' ', { start, move, axis } = c.keys; if (e.ctrlKey || e.metaKey || e.altKey || !d && !next) return; e.preventDefault(); if (d && axis === 'x' && d[1]) d = [-d[1], 0]; if (d && axis === 'y' && d[0]) d = [0, -d[0]]; if (next || !held && (!at || performance.now() - last > 700)) at = start(at, next, d); if (!at || next) { if (at) { show(); if (c.keys.press) { c.keys.press(...at); held = true; } } return; } at = move(at, d, e.shiftKey ? 30 : 6, !held); held = true; last = performance.now(); show(); });
}
"""+s[i:]
sub("  plot.c.addEventListener('pointerleave', () => tip.style.opacity = 0);","""  plot.c.addEventListener('pointerleave', () => tip.style.opacity = 0);
  let k = -1; keysOn(plot, 'Arrow keys read each point.', { start: at => at || [0, 0], move(at, d) { const l = [...plot.points].sort((a, b) => a[0] - b[0] || a[1] - b[1]); if (!l.length) return at; k = (k + (d[0] + d[1] > 0 ? 1 : k < 0 ? 0 : -1) + l.length) % l.length; const [x, y, t] = l[k], b = plot.c.getBoundingClientRect(); say(tip, t); tip.style.opacity = 1; const w = tip.offsetWidth; tip.style.left = clamp(b.left + x - w / 2, 6, innerWidth - w - 6) + 'px'; tip.style.top = b.top + y - tip.offsetHeight - 14 + 'px'; return [x, y]; } });""")
sub("function dragOn(plot, act) {","""function dragOn(plot, act) {
  const d = window.TraceSims?.LIB.find(q => q.title === plot.c.getAttribute('aria-label')), n = String(d?.drag || act), axis = !/\\by\\b/.test(n.slice(n.indexOf(')'))) ? 'x' : !/\\bx\\b/.test(n.slice(n.indexOf(')'))) ? 'y' : '';
  keysOn(plot, d?.press ? 'Arrow keys move over it, Enter paints.' : 'Arrow keys move it.', { drag: true, axis, press: d?.press && act,
    start(at, next) { const l = plot.grips?.() || plot.spots; if (!l.length) return at || [plot.w / 2, plot.h / 2]; const from = at || l[0], k = l.reduce((m, p, i) => Math.hypot(p[0] - from[0], p[1] - from[1]) < Math.hypot(l[m][0] - from[0], l[m][1] - from[1]) ? i : m, 0); if (!next && at && Math.hypot(l[k][0] - at[0], l[k][1] - at[1]) < 12) return at; return l[next && at ? (k + 1) % l.length : k].slice(); },
    move(at, d, step, first) { if (first && !d?.press) act(...at); const p = [clamp(at[0] + d[0] * step, 0, plot.w), clamp(at[1] + d[1] * step, 0, plot.h)]; if (!d?.press) act(...p); return p; }, end() { plot.c.dispatchEvent(new Event('pointerup')); } });""")
# a tap between two small cells takes the nearest one
sub("const k = cells.indexOf(e.target.closest('i')); return k < 0 ? null","let k = cells.indexOf(e.target.closest('i')); if (k < 0) { let d = 24; cells.forEach((c, q) => { if (!free(Math.floor(q / n), q % n)) return; const r = c.getBoundingClientRect(), g = Math.hypot(Math.max(r.left - e.clientX, 0, e.clientX - r.right), Math.max(r.top - e.clientY, 0, e.clientY - r.bottom)); if (g < d) { d = g; k = q; } }); } return k < 0 ? null")
# on a wide screen a chart ends above the dock; in the workspace it also leaves room for the row below it
sub("h = typeof this.height === 'function' ? this.height(w) : this.height, d = Math.min(3","h = this.above(typeof this.height === 'function' ? this.height(w) : this.height), d = Math.min(3")
sub("  clear() { this.fresh = false;","""  above(h) { const lab = this.host.closest('.labPanel');
    /* behind the Assistant's half sheet (explain.js) a chart gets what is left above it */ if (traceRoom.free && this.host.offsetParent && (lab || this.host.closest('#tb-native')) && !lab?.querySelector('.labThree')) return Math.min(h, Math.max(90, Math.floor(traceRoom(this.host) - 4)));
    if (traceRoom.short()) { const at = this.host, side = traceRoom.side(), wide = innerWidth > 740; if (side && lab?.querySelector('.labThree')) return Math.min(h, 122); if (h < 200 || !at.offsetParent || !lab && !at.closest('#tb-native') || lab?.querySelector('.labTable,.labThree')) return h; let foot = 0; if (!side) for (let e = at.nextElementSibling; e; e = e.nextElementSibling) if (e.offsetHeight) foot += e.offsetHeight + 6; const box = lab || at.closest('.panel') || at, r = Math.floor(traceRoom(at) - foot - 6 - parseFloat(getComputedStyle(box).paddingBottom)); return r < 40 ? h : Math.min(wide && lab ? Math.max(h, 440) : h, Math.max(side ? 120 : at.dataset.least || (innerHeight < 600 ? 120 : 150), r)); }
    if (innerWidth < 741 || h < 250 || !lab && !this.host.closest('#tb-native') || lab?.querySelector('.labTable') || !this.host.offsetParent) return h; let top = 0; for (let e = this.host; e; e = e.offsetParent) top += e.offsetTop; for (let e = this.host.nextElementSibling; e; e = e.nextElementSibling) if (e.offsetHeight) top += e.offsetHeight + 8; return Math.min(h, Math.max(240, Math.floor(innerHeight - (lab ? 98 : 164) - top))); }
  clear() { this.fresh = false;""")
# what a moved handle says, where the chart prints no label beside it
sub("dragOn(main, x => drag(x, main));","main.where = miss.where = () => a ? `True gain CV ${num(a, 3)}` : 'True gain CV nothing'; dragOn(main, x => drag(x, main));")
sub("const letGo = () => {","plane.where = stream.where = () => `Covers ${pct(cover(b, w), 1)} at centre error ${num(b, 2)}, width ${num(w, 2)}`; const letGo = () => {")
# narrow charts: a short name for the last path, and no ring names inside the cloud of samples
sub("tag('carried', 4, 9, -1, 'left', 'centre and interval'); tag(","tag('carried', 4, 9, p.w < 420 ? 14 : -1, 'left', p.w < 420 ? 'both' : 'centre and interval'); tag(")
sub("ringNames(p, .1, 1, 1.13);","{ const near = 2.6 * .22 / Math.sqrt(K) + 14 / p.kx, all = p.text; p.text = (t, x, y, o) => { const X = p.ix(x), Y = p.iy(y); if (Math.abs(Y - f) > near || Math.min(Math.abs(X), Math.abs(X - a)) > near) all.call(p, t, x, y, o); }; ringNames(p, .1, 1, 1.13); delete p.text; }")
# a number of one or more drops a decimal when its cell is too narrow for it
sub("x = value(i, j), bg = tone(x, i, j), t = num(x, digits);","x = value(i, j), bg = tone(x, i, j), t = num(x, bare && Math.abs(x) >= .995 && innerWidth <= 340 ? digits - 1 : digits);")
# Back lands at the top unless the reader had really scrolled away
sub("window.scrollTo({top:Number.isFinite(state.scrollY)?state.scrollY:0,behavior:'instant'});","window.scrollTo({top:state.scrollY>160?state.scrollY:0,behavior:'instant'});")
# --- Nodes and Batch explorer: rebuilt on the same chart-and-rail layout as every other page (src/explorer.js)
xp={k.split('\n',1)[0]:k.split('\n',1)[1] for k in rd('explorer.js').split('//#part ')[1:]}
def swap(a,b,new):
    global s
    assert s.count(a)==1,(s.count(a),a);i=s.index(a);j=s.index(b,i);s=s[:i]+new+s[j:]
swap("function hist(g,compact=false,marker=null){","function nodePosition(g){",xp['chart'])
swap("function nodePosition(g){","let suppressPeek=false;",xp['place'])
swap("const clusterSprites=new Map();","const bandNames=","")
sub("const bandNames=['Lower gain','Middle gain','Higher gain'];","const bandNames=['Lower third','Middle third','Upper third'];")
swap("function clusterSprite(key,nodes=22){","function renderPreview(){","")
swap("function renderPreview(){","let mapMode='canvas';",xp['preview'])
swap("function renderMap(focus=false){","const announce=node(",xp['map'])
swap("function reviewRun(){","async function runPairs(data){","")
sub("running=job;renderMap();status('Matched run started.');","running=job;exploring();status('Batch started.');")
sub("activeNode=id;previewRun=null;runPage=0;clusterFocus=null;activeBand=null;pinned=true;runStatus(","activeNode=id;if(usingBatch&&mode!=='nodes'){openedGroup=id;chartRun=null}previewRun=null;runPage=0;clusterFocus=null;activeBand=null;pinned=true;runStatus(")
sub("finally{running=null;if(usingBatch&&mode==='nodes')renderMap();}","finally{running=null;if(screen==='workspace')exploring();}")
sub("node('p','quiet','Units: runs. Bindings use supported inputs or filters only. Adding a control never runs the model.'),err,apply","err,apply")
sub("[['minimum','Minimum valid runs (analysis filter)'],['repeats','Repeats (model input)']]","[['minimum','Fewest valid runs shown'],['repeats','Matched pairs in a new batch']]")
sub("else if(draft)draft.n=val;","")
sub("save('sliders',customs);d.close();renderMap();status(name+' saved.');","save('sliders',customs);d.close();exploring();status(name+' saved.');")
sub(" ctrl.hidden=collapsed||(inNodes&&!originalControlsInNodes);labside.hidden=collapsed||!inNodes||originalControlsInNodes;"," ctrl.hidden=collapsed||usingBatch;labside.hidden=!usingBatch;")
sub("inspectorTabs.hidden=collapsed||!inNodes;all('button',inspectorTabs).forEach(b=>mark(b,(b.dataset.inspectorTab==='original')===originalControlsInNodes));precision?.refresh();","inspectorTabs.hidden=true;precision?.refresh();exrail?.refresh();")
sub("let restoringNav=false, precision=null,","let restoringNav=false, precision=null, exrail=null,")
sub("precision=window.TracePrecision?.mount({choreo,desk,","exrail=window.TracePrecision?.mount({choreo,desk,figure:sheet,controls:labside,native:lab,readout:explorerAnswer,getSource:()=>'explorer-'+mode,isActive:()=>screen==='workspace'&&usingBatch});\nprecision=window.TracePrecision?.mount({choreo,desk,")
sub("if(screen!==s){precision?.close();","if(screen!==s){precision?.close();exrail?.close();")
sub("nbody.hidden=usingBatch;lab.hidden=!usingBatch;q('#tb-node-dock').hidden=!usingBatch||mode!=='nodes';","nbody.hidden=usingBatch;lab.hidden=!usingBatch;")
sub("  if(mode!=='nodes'||!rememberSource){const back=button(rememberSource?'Return to '+names[rememberSource.id]:'Return to original chart',backToSource);shorts.prepend(back);}\n","  shorts.prepend(button(rememberSource?'‹ '+names[rememberSource.id]:'‹ Result',backToSource));\n")
sub("  requestAnimationFrame(()=>{if(screen==='workspace'&&usingBatch&&mode==='nodes')q('.mapLayout',lab)?.scrollIntoView({block:'nearest',behavior:'instant'});});\n","")
sub("q('#tb-nodes').onclick=()=>{if(usingBatch&&mode==='nodes'){q('.mapLayout',lab)?.scrollIntoView({block:'nearest',behavior:'instant'});return;}","q('#tb-nodes').onclick=()=>{if(usingBatch&&mode==='nodes')return;")
# --- short screens: how much height is left between an element's top and the dock (src/short.css)
sub("class Plot {","""const traceRoom = at => { let y = 0; for (let e = at; e; e = e.offsetParent) y += e.offsetTop; const f = traceRoom.free; if (f) return f.room - 8 - (y - f.top); const d = document.querySelector('.dock'), h = document.documentElement.clientHeight; return h - (traceRoom.side() || !d ? 0 : d.offsetHeight + 12) - 8 - y; };
{ const short = matchMedia('(max-width:740px) and (max-height:840px),(max-height:820px)'), side = matchMedia('(max-height:480px) and (orientation:landscape)'); traceRoom.short = () => short.matches || !!traceRoom.free; traceRoom.side = () => side.matches; }
class Plot {""")
sub("say(boot.n, `","caption(boot.n, `");sub("say(twin.n, `","caption(twin.n, `")
sub("const traceRoom = at =>","""const caption = (e, t) => { if (e.dataset.t === t) return; e.dataset.t = t; const [a, b] = t.split(':'), s = document.createElement('span'); s.textContent = ':' + b; e.replaceChildren(a, s); };
const traceRoom = at =>""")
# --- the font for formulas is part of the page; the policy allows fonts from the page itself only. The dock's Library button leads from a formula back to its card
sub("url(TRACEBOARD-MATH)","url(data:font/woff2;base64,"+base64.b64encode((R/'src/fonts/traceboard-math.woff2').read_bytes()).decode()+")")
sub("img-src 'self' data:;","img-src 'self' data:; font-src data:;")
sub("()=>{if(screen!==k)route(k)}","()=>{if(k==='charts'&&screen==='sim'&&simId==='formula')backToFormulas();else if(screen!==k)route(k)}")
# --- Inter is part of the page. Text waits for it, on the page (font-display) and in the charts, which are laid out again once it is there
sub("url(INTER)","url(data:font/woff2;base64,"+base64.b64encode((R/'src/fonts/inter.woff2').read_bytes()).decode()+")")
sub("</head>","""<script>
window.TraceFont={done:!document.fonts,plots:[]};if(!TraceFont.done)TraceFont.ready=Promise.race([document.fonts.load('400 16px Inter'),new Promise(r=>setTimeout(r,3000))]).catch(()=>{}).then(()=>{TraceFont.done=true;const p=TraceFont.plots;TraceFont.plots=[];p.forEach(e=>{e.w=0;e.fit()});document.dispatchEvent(new Event('tb-font'))});
</script>
</head>""")
sub("this.height = height; this.points = [];","this.height = height; if (!TraceFont.done) TraceFont.plots.push(this); this.points = [];")
sub("document.addEventListener('tb-theme', () => { readTheme(); redraw++; });","document.addEventListener('tb-theme', () => { readTheme(); redraw++; }); document.addEventListener('tb-font', () => { redraw++; });")
sub('g.font = `${weight} ${size}px "Segoe UI Variable Text", "Segoe UI", system-ui, sans-serif`; g.textAlign = at; g.textBaseline = base;','g.font = `${weight} ${size}px Inter, system-ui, sans-serif`; g.textAlign = at; g.textBaseline = base; if (!TraceFont.done) return;')
sub('--ui: "Segoe UI Variable Text", "Segoe UI", system-ui, -apple-system, sans-serif','--ui: Inter, system-ui, -apple-system, sans-serif')
sub("""'"Segoe UI", Inter, system-ui, sans-serif'""","'Inter, system-ui, sans-serif'",2)
# --- the signs of the chart types and of Expand are drawn like the dock's icons, so they look the same for everyone
sub("const icons={Matrix:'▦',Curve:'⌁',Scatter:'⠿',Intervals:'≡',Bars:'▥',Arrows:'↗'};","const icons={Matrix:'<rect x=\"4\" y=\"4\" width=\"16\" height=\"16\" rx=\"2\"/><path d=\"M4 9.4h16M4 14.6h16M9.4 4v16M14.6 4v16\"/>',Curve:'<path d=\"M3 18c5 0 5-12 9-12s4 12 9 12\"/>',Scatter:'<path stroke-width=\"3.6\" d=\"M7 6h.01M16 5h.01M11.500 11h.01M19 12h.01M5 15h.01M14 19h.01\"/>',Intervals:'<path d=\"M4 6h11M8 12h12M5 18h9\"/>',Bars:'<path stroke-width=\"3\" d=\"M5 19v-6M12 19V5M19 19v-9\"/>',Arrows:'<path d=\"M6 18 18 6M9 6h9v9\"/>'},signOf=d=>{const n=document.createElement('span');n.className='tb-sign';n.setAttribute('aria-hidden','true');n.innerHTML='<svg viewBox=\"0 0 24 24\" focusable=\"false\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\">'+d+'</svg>';return n};")
sub("const b=button((icons[g.type]||'')+' '+g.title,e=>","const b=button(g.title,e=>")
sub("b.dataset.figure=g.key;","b.prepend(signOf(icons[g.type]));b.dataset.figure=g.key;")
sub('title="Expand figure">⛶</button>','title="Expand figure"></button>');sub("q('#tb-chart').prepend(icon('chart'));","q('#tb-chart').prepend(icon('chart'));q('#tb-expand').append(signOf('<path d=\"M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5\"/>'));")
# --- the older equations are set in the built-in maths font too; their letters have its italic
sub("url(TRACEBOARD-ITALIC)","url(data:font/woff2;base64,"+base64.b64encode((R/'src/fonts/traceboard-math-italic.woff2').read_bytes()).decode()+")")
sub('--math: Cambria, "STIX Two Text"','--math: "Traceboard Math", Cambria, "STIX Two Text"');sub('math, .f { font-family: "Cambria Math"','math, .f { font-family: "Traceboard Math", "Cambria Math"')
# --- and typed formulas and data in a built-in mono
sub("url(TRACEBOARD-MONO)","url(data:font/woff2;base64,"+base64.b64encode((R/'src/fonts/mono.woff2').read_bytes()).decode()+")")
assert s.count("ui-monospace")==4;s=s.replace("ui-monospace",'"Traceboard Mono",ui-monospace')
# hosted challenge script is injected by the old host, not part of the app
s=re.sub(r"<script>\(function\(\)\{function c\(\)\{var b=a\.contentDocument.*?</script>","",s,flags=re.S)
# --- recompute the script hashes for the security policy
h=["'sha256-"+base64.b64encode(hashlib.sha256(m.encode()).digest()).decode()+"'" for m in re.findall(r'<script(?:\s[^>]*)?>(.*?)</script>',s,flags=re.S)]
s=re.sub(r"script-src [^;]*;","script-src "+' '.join(h)+";",s,count=1)
out=pathlib.Path(sys.argv[1]) if len(sys.argv)>1 else R/'dist/index.html'
out.write_text(s);print('built',out,len(s),'bytes',len(h),'script hashes')
