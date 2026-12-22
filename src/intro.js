 layer.innerHTML=`
  <div class="sg-panel sg-full" aria-hidden="true"></div>
  <div class="sg-bands" aria-hidden="true"></div>
  <div class="sg-body" aria-hidden="true"><div class="sg-word">${MARK}<span>RACEBOARD</span></div><small>GAIN LAB</small></div>
  <div class="sg-cols" aria-hidden="true"></div>
  <button type="button" class="sg-skip">Skip intro</button>`;
 const body=layer.querySelector('.sg-body'),introCopy=layer.querySelectorAll('.sg-body small'),word=layer.querySelector('.sg-word span'),markEl=layer.querySelector('.sg-word svg'),
 panel=layer.querySelector('.sg-panel'),bands=layer.querySelector('.sg-bands'),curtain=layer.querySelector('.sg-cols'),sk=layer.querySelector('.sg-skip'),N=29;
 for(let i=0;i<N;i++){
  const b=document.createElement('i');b.style.setProperty('--amp',(.12+.88*Math.exp(-(((i-14)/10)**2))*(.55+.45*Math.sin(i*.96)**2)).toFixed(3));bands.append(b);curtain.append(document.createElement('i'));
 }
 const bars=[...bands.children],cols=[...curtain.children];document.body.append(layer);
/*---*/
  const tl=gs.timeline({defaults:{ease},onComplete:()=>cleanup(true)});
  const letters=window.SplitText?window.SplitText.create(word,{type:'chars',mask:'chars',charsClass:'sg-char'}).chars:[word];
  /* the mark leaves the word and lands on the real logo in the header */
  const seat=document.querySelector('.tb-head .mark'),a=seat?.getBoundingClientRect(),m=markEl.getBoundingClientRect(),fly=a?.width?seat.cloneNode(true):null;
  if(fly){fly.classList.add('sg-fly');Object.assign(fly.style,{left:a.left+'px',top:a.top+'px',width:a.width+'px',height:a.height+'px'});layer.append(fly)}
  const s0=fly?m.height*1.5/a.height:1,x0=fly?m.left+m.width/2-a.left-a.width/2:0,y0=fly?m.top+m.height/2-a.top-a.height/2:0;
  // 1. the bars rise from the middle and move like a signal
  tl.fromTo(bars,{scaleY:.03,opacity:0},{scaleY:1,opacity:.8,duration:.95,ease:'expo.out',stagger:{amount:.45,from:'center'}},0)
    .to(bars,{scaleY:i=>.35+.75*Math.abs(Math.sin(i*.62)),duration:.6,ease:'sine.inOut',stagger:{amount:.32,from:'center'}},.85)
    .to(bars,{scaleY:i=>.55+.7*Math.abs(Math.cos(i*.5)),duration:.6,ease:'sine.inOut',stagger:{amount:.32,from:'center'}},1.4)
  // 2. the name climbs out of its line, letter by letter
    .fromTo(markEl,{scale:.3,rotation:-14,opacity:0},{scale:1,rotation:0,opacity:1,duration:.9,ease:'back.out(1.7)'},.35)
    .fromTo(letters,{yPercent:115},{yPercent:0,duration:.85,ease:'expo.out',stagger:.04},.5)
    .fromTo(introCopy,{opacity:0,y:12,letterSpacing:'.5em'},{opacity:1,y:0,letterSpacing:'.19em',duration:.9,ease:'expo.out'},.95)
  // 3. the name leaves, and every bar swells into a column of the page's own colour
    .to(introCopy,{opacity:0,y:-10,duration:.3,ease:'power2.out'},2.1)
    .to(letters,{yPercent:-115,duration:.45,ease:'power3.inOut',stagger:.018},2.1)
    .to(bars,{scaleY:1.7,opacity:1,duration:.7,ease:'power3.in',stagger:{amount:.22,from:'center'}},2.05)
    .fromTo(cols,{scaleY:0},{scaleY:1,duration:.72,ease:'power3.inOut',stagger:{amount:.2,from:'center'}},2.24);
  if(fly)tl.set(fly,{opacity:0,x:x0,y:y0,scale:s0},0).to(fly,{opacity:1,duration:.16,ease:'none'},2.12).set(markEl,{opacity:0},2.28).to(fly,{x:0,y:0,scale:1,duration:1.05,ease:'power3.inOut'},2.42);
  // 4. the columns drop away from the top, header first, while the page's own text is climbing in
  tl.set([panel,bands,body],{opacity:0},3.1).to(sk,{opacity:0,duration:.2},2.85).call(stage,[],2.95)
    .to(cols,{scaleY:0,duration:.9,ease:'power2.inOut',stagger:{amount:.26,from:'center'}},2.85);
