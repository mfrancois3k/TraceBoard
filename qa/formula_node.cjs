// The Formula engine without a browser: node -e "const f=require('./qa/formula_node.cjs'); f.parse(text); f.value(text, answer)"
const fs=require('fs'),W=__dirname+'/../src/',S=fs.readFileSync(W+'sims.js','utf8'),L=fs.readFileSync(W+'lab.js','utf8'),O=fs.readFileSync(W+'original.html','utf8');
const cut=(s,a,b)=>{const i=s.indexOf(a),j=s.indexOf(b,i);if(i<0||j<0)throw Error('not found: '+a);return s.slice(i,j)};
const rng=cut(O,'  function makeRng(seed) {','\n  }\n')+'\n  }\n';
module.exports=new Function('performance',`'use strict';const window={},TAU=2*Math.PI,clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),lerp=(a,b,t)=>a+(b-a)*t;${rng};const E={makeRng};
${cut(S,'const lgam = ','const needed = ')}
${cut(S,'const Z95 = ','/* How many points a curve needs')}
window.TraceSims={equation,FN,fn:{lgam,ibeta,igam,ncdf}};${cut(L,'const Rates = {','const Study = {')};window.TraceLab={Rates};
${fs.readFileSync(W+'formula.js','utf8').split('/* ---------- the page ---------- */')[0].replace(/\}\)\(\);\s*$/,'')}
${fs.readFileSync(W+'formula.js','utf8').includes('/* ---------- the page ---------- */')?'})();':'})();'}
return window.TraceFormula.engine`)(performance);
