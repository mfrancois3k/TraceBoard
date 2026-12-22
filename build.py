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
"""+rd('polish.css')+s[j:]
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
# hosted challenge script is injected by the old host, not part of the app
s=re.sub(r"<script>\(function\(\)\{function c\(\)\{var b=a\.contentDocument.*?</script>","",s,flags=re.S)
# --- recompute the script hashes for the security policy
h=["'sha256-"+base64.b64encode(hashlib.sha256(m.encode()).digest()).decode()+"'" for m in re.findall(r'<script(?:\s[^>]*)?>(.*?)</script>',s,flags=re.S)]
s=re.sub(r"script-src [^;]*;","script-src "+' '.join(h)+";",s,count=1)
out=pathlib.Path(sys.argv[1]) if len(sys.argv)>1 else R/'dist/index.html'
out.write_text(s);print('built',out,len(s),'bytes',len(h),'script hashes')
