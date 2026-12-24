/* Micro-motion, with Anime.js: a springy press, icons that redraw, values that land. It answers a touch and never delays one. */
(()=>{
'use strict';
const A=window.anime,still=matchMedia('(prefers-reduced-motion: reduce)');if(!A)return;
const ok=()=>!still.matches,q=(s,r=document)=>r?.querySelector(s);
document.documentElement.classList.add('tc-anime');
const live=new WeakMap();
function press(el,from,to,opts){if(!ok()||!el)return;live.get(el)?.pause();const v={s:from??(parseFloat(el.style.getPropertyValue('--press'))||1)};live.set(el,A.animate(v,{s:to,...opts,onUpdate:()=>el.style.setProperty('--press',v.s.toFixed(4)),onComplete:()=>{if(to===1)el.style.removeProperty('--press')}}))}
const back=()=>({ease:A.spring({stiffness:380,damping:14,mass:.8})});
let held=null;
addEventListener('pointerdown',e=>{const b=e.target.closest?.('button:not(:disabled),a.brand,summary');if(!b||e.button)return;held=b;press(b,null,b.offsetWidth>240?.98:.94,{duration:110,ease:'outQuad'})},{passive:true,capture:true});
const up=()=>{if(held){press(held,null,1,back());held=null}};
addEventListener('pointerup',up,{passive:true,capture:true});addEventListener('pointercancel',up,{passive:true,capture:true});addEventListener('blur',up);
/* the icon that was pressed is drawn again, stroke by stroke */
const clean=ps=>ps.forEach(p=>{for(const a of['pathLength','stroke-dasharray','stroke-dashoffset'])p.removeAttribute(a);p.style.removeProperty('stroke-dasharray');p.style.removeProperty('stroke-dashoffset');p.style.removeProperty('stroke-linecap')});
addEventListener('click',e=>{const svg=q('svg',e.target.closest?.('.dock button,.askDot,#tb-mode button,.tc-act'));if(!svg||!ok()||svg.dataset.busy)return;const ps=[...svg.querySelectorAll('path,line,polyline,circle,rect')].filter(p=>getComputedStyle(p).stroke!=='none');if(!ps.length)return;
 svg.dataset.busy=1;const end=()=>{delete svg.dataset.busy;clean(ps)};A.animate(A.createDrawable(ps),{draw:['0 0','0 1'],duration:520,delay:A.stagger(70),ease:'inOutQuad',onComplete:end});setTimeout(end,1400)},{capture:true});
/* a value that was set lands with a small bounce on its tab */
addEventListener('change',e=>{if(e.target.closest?.('.tc-panel'))requestAnimationFrame(()=>document.querySelectorAll('.tc-tab[aria-expanded=true] small').forEach(s=>press(s,1.16,1,back())))});
/* a counter rolls in the direction it is going */
function count(el,text){const was=+el.textContent;if(String(was)===String(text))return;el.textContent=text;if(ok())A.animate(el,{translateY:[text>was?'70%':'-70%','0%'],opacity:[0,1],duration:380,ease:'outExpo',onComplete:()=>{el.style.transform='';el.style.opacity=''}})}
window.TraceMicro=Object.freeze({press,count});
})();
