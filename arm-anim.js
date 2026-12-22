/* Motion for the studio. Everything moves on springs, so it starts fast, settles softly and can be interrupted.
   All of it is skipped when the device asks for reduced motion. */
export const calm=matchMedia('(prefers-reduced-motion:reduce)').matches;
const $=s=>document.querySelector(s);
// a real damped spring as a CSS easing: bounce 0 = no overshoot
function spring(bounce,n=48){const z=1-bounce,w=7/z,wd=w*Math.sqrt(Math.max(1e-6,1-z*z)),o=[];for(let i=0;i<=n;i++){const t=i/n,x=z<1?1-Math.exp(-z*w*t)*(Math.cos(wd*t)+z*w/wd*Math.sin(wd*t)):1-Math.exp(-w*t)*(1+w*t);o.push(i===n?1:+x.toFixed(4));}return `linear(${o.join(',')})`;}
const ok=CSS.supports?.('transition-timing-function','linear(0,1)');
export const SOFT=ok?spring(.12):'cubic-bezier(.2,.8,.2,1)',POP=ok?spring(.34):'cubic-bezier(.3,1.5,.5,1)',OUT='cubic-bezier(.3,0,.8,.15)';
document.documentElement.style.setProperty('--spr',SOFT);document.documentElement.style.setProperty('--pop',POP);
export const run=(e,k,ms,ease=SOFT,o={})=>calm||!e?{finished:Promise.resolve(),cancel(){},onfinish:null}:e.animate(k,{duration:ms,easing:ease,fill:'backwards',...o});
export const rect=e=>{const r=e.getBoundingClientRect();return {left:r.left,top:r.top,width:r.width,height:r.height,rad:getComputedStyle(e).borderTopLeftRadius};};
const css=(r,bg)=>({left:r.left+'px',top:r.top+'px',width:r.width+'px',height:r.height+'px',borderRadius:r.rad,...(bg?{background:bg}:{})});

/* one shape becomes another: a box travels from rectangle a to b while its content changes */
export function morph(a,b,{from='#fff',to='#fff',inside,ms=620,ease=SOFT,z=4,fade='out',shadow}={}){
  if(calm)return Promise.resolve();const m=document.createElement('div');m.className='morph';m.style.zIndex=z;if(shadow)m.style.boxShadow=shadow;Object.assign(m.style,css(b,to));document.body.append(m);
  if(inside){inside.classList.add('mi');const r=fade==='out'?a:b;inside.style.width=r.width+'px';inside.style.height=r.height+'px';m.append(inside);run(inside,fade==='out'?[{opacity:1,filter:'blur(0)'},{opacity:0,filter:'blur(10px)',transform:'scale(1.12)'}]:[{opacity:0,filter:'blur(10px)',transform:'scale(1.12)'},{opacity:1,filter:'blur(0)',transform:'none'}],fade==='out'?260:380,'ease-out',{fill:'both',delay:fade==='out'?0:140});}
  if(from!==to)m.animate([{background:from},{background:to}],{duration:230,easing:'ease-out',fill:'both'});
  return m.animate([css(a),css(b)],{duration:ms,easing:ease,fill:'both'}).finished.catch(()=>{}).then(()=>m.remove());}

/* the black marker that glides between choices and stretches on the way, like a drop */
const last={};
export function glide(key,wrap,e,quiet){
  if(!wrap)return;let i=wrap.querySelector(':scope>.ind');if(!e||!e.offsetWidth){i?.remove();delete last[key];return;}
  let x=0,y=0,n=e;while(n&&n!==wrap){x+=n.offsetLeft;y+=n.offsetTop;n=n.offsetParent;}const r={x,y,w:e.offsetWidth,h:e.offsetHeight},p=last[key];
  if(!i){i=document.createElement('i');i.className='ind';wrap.prepend(i);}
  const K=q=>({left:q.x+'px',top:q.y+'px',width:q.w+'px',height:q.h+'px'});Object.assign(i.style,K(r));last[key]=r;
  if(quiet||calm||!p||p.x===r.x&&p.y===r.y&&p.w===r.w&&p.h===r.h)return;
  const l=Math.min(p.x,r.x),t=Math.min(p.y,r.y),W=Math.max(p.x+p.w,r.x+r.w)-l,H=Math.max(p.y+p.h,r.y+r.h)-t,flat=H<p.h*1.4,one=W<p.w*1.4||flat,s=flat?.8:.88,
    mid=one?{x:l+(flat?0:W*(1-s)/2),y:t+(flat?H*(1-s)/2:0),w:flat?W:W*s,h:flat?H*s:H}:{x:(p.x+r.x)/2+r.w*.08,y:(p.y+r.y)/2+r.h*.08,w:r.w*.84,h:r.h*.84};
  i.getAnimations().forEach(a=>a.cancel());i.animate([{...K(p),easing:'cubic-bezier(.4,0,.7,.6)'},{...K(mid),offset:.24,easing:POP},K(r)],{duration:620});}

/* words change by melting into the next ones */
export function swap(e,text){
  if(e._t===text)return false;const old=e._t;e._t=text;const s=document.createElement('span');s.className='sw0';s.textContent=text;
  if(calm||!old){e.replaceChildren(s);return true;}
  const o=document.createElement('span');o.className='sw0 old';o.setAttribute('aria-hidden','true');o.dataset.t=old;e.replaceChildren(s,o);
  run(o,[{opacity:1,filter:'blur(0)',transform:'none'},{opacity:0,filter:'blur(10px)',transform:'translateY(-45%) scale(.94)'}],240,'ease-out',{fill:'both'}).onfinish=()=>o.remove();
  run(s,[{opacity:0,filter:'blur(10px)',transform:'translateY(50%) scale(.94)'},{opacity:1,filter:'blur(0)',transform:'none'}],560,SOFT,{delay:70});return true;}
// a button keeps its place and changes its size with its words
export function resize(e,change){if(calm)return change();const a=e.offsetWidth,ra=getComputedStyle(e).borderTopLeftRadius,seen=a>0;change();const b=e.offsetWidth;if(!seen||!b||a===b)return;const p=getComputedStyle(e);e.animate([{width:a+'px',paddingInline:0,borderRadius:ra},{width:b+'px',paddingInline:0,borderRadius:p.borderTopLeftRadius}],{duration:620,easing:POP});}
// numbers roll digit by digit
export function digits(e,v){v=String(v);if(e._t===v)return;const old=e._t||'',up=parseFloat(v)>=parseFloat(old);e._t=v;e.replaceChildren(...[...v].map((c,i)=>{const s=document.createElement('span');s.className='dg';s.textContent=c;if(old&&old[old.length-v.length+i]!==c)run(s,[{opacity:0,filter:'blur(6px)',transform:`translateY(${up?70:-70}%) scale(.7)`},{opacity:1,filter:'blur(0)',transform:'none'}],620,POP);return s;}));}

/* short messages grow out of a small black drop at the top */
let isl=0;
export function island(m){const t=$('#toast');clearTimeout(isl);t.getAnimations({subtree:true}).forEach(a=>a.cancel());const open=t.classList.contains('on'),w0=open?t.offsetWidth:44;t.innerHTML='<span></span>';t.firstChild.textContent=m;t.classList.add('on');t.classList.toggle('long',m.length>(innerWidth<600?34:64));const w=t.offsetWidth;if(t.classList.contains('long')){run(t,[{opacity:0,transform:'translate(-50%,-30px) scale(.9)'},{opacity:1,transform:'translate(-50%,0)'}],460,POP);isl=setTimeout(()=>t.classList.remove('on'),3400);return;}
  run(t,open?[{width:w0+'px'},{width:w+'px'}]:[{width:'44px',transform:'translate(-50%,-70px) scale(.5)'},{width:'44px',transform:'translate(-50%,0) scale(1)',offset:.3,easing:POP},{width:w+'px',transform:'translate(-50%,0)'}],open?500:820,open?POP:'ease-out');
  run(t.firstChild,[{opacity:0,filter:'blur(8px)'},{opacity:1,filter:'blur(0)'}],300,'ease-out',{delay:open?60:330});
  isl=setTimeout(()=>{run(t.firstChild,[{opacity:1},{opacity:0,filter:'blur(8px)'}],160,'ease-out',{fill:'both'});run(t,[{width:w+'px',transform:'translate(-50%,0)'},{width:'44px',transform:'translate(-50%,0)',offset:.55},{width:'44px',transform:'translate(-50%,-70px) scale(.5)'}],460,'ease-in-out',{fill:'both'}).finished?.then(()=>{t.classList.remove('on');t.getAnimations({subtree:true}).forEach(a=>a.cancel());}).catch(()=>{});},2300);}

/* tiles lean toward the pointer and their picture floats a little above them */
export function tilt(e){if(calm||!matchMedia('(hover:hover)').matches)return;e.onpointermove=p=>{const r=e.getBoundingClientRect(),x=(p.clientX-r.left)/r.width-.5,y=(p.clientY-r.top)/r.height-.5;e.style.setProperty('--ry',x*9+'deg');e.style.setProperty('--rx',-y*9+'deg');e.style.setProperty('--px',x*-14+'px');e.style.setProperty('--py',y*-12+'px');e.style.setProperty('--mx',(x+.5)*100+'%');e.style.setProperty('--my',(y+.5)*100+'%');};
  e.onpointerleave=()=>['--rx','--ry','--px','--py'].forEach(k=>e.style.removeProperty(k));}
