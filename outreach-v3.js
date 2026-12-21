/* Second alternative Outreach landing page (preview).
   Outreach is shown as a device: a brand-mark shaped body with one Approve key. Geometry, metal, particles and the
   halo are drawn by one small WebGL2 renderer (no library) that only works while one of its scenes is on screen. */
(function(){
"use strict";
var D=document,R=D.documentElement,$=function(i){return D.getElementById(i)},all=function(s,r){return [].slice.call((r||D).querySelectorAll(s))};
var calm=matchMedia("(prefers-reduced-motion: reduce)").matches,touch=matchMedia("(hover: none)").matches;
function cl(x,a,b){a=a||0;b=b==null?1:b;return x<a?a:x>b?b:x}
function lerp(a,b,t){return a+(b-a)*t}
function seg(p,a,b){return cl((p-a)/(b-a))}
function ease(t){return t*t*(3-2*t)}
function out(t){return 1-Math.pow(1-t,3)}
var W=innerWidth,H=innerHeight,small=W<=900;

var ref=(new URLSearchParams(location.search).get("ref")||"").replace(/[^\w-]/g,"").slice(0,40);
if(ref)all("[data-go]").forEach(function(a){a.href+="&ref="+ref.toLowerCase()});

/* ---------- page parts ---------- */
(function(){var h="",r={7:1,19:1,34:1,46:1,58:1,71:1,83:1,99:1,112:1};for(var i=0;i<120;i++)h+=r[i]?'<i class="r"></i>':"<i></i>";$("g120").innerHTML=h})();

/* highlights: native sideways scroll, with an autoplay that can be paused */
var track=$("track"),slides=all("figure",track),dots=$("dots"),play=$("play"),cur=0,held=calm,seen=false,sT=0,LEN=5200;
dots.innerHTML=slides.map(function(s,i){return '<button type="button" aria-label="Highlight '+(i+1)+'"><i></i></button>'}).join("");
var dotB=all("button",dots);
function mark(){dotB.forEach(function(b,i){b.setAttribute("aria-current",i===cur);b.firstChild.style.setProperty("--p",i===cur&&held?1:0)})}
function goS(i){cur=(i+slides.length)%slides.length;sT=0;var s=slides[cur];track.scrollTo({left:s.offsetLeft-(track.clientWidth-s.offsetWidth)/2,behavior:calm?"auto":"smooth"});mark()}
dotB.forEach(function(b,i){b.onclick=function(){goS(i)}});
function setHeld(h){held=h;play.classList.toggle("off",h);play.setAttribute("aria-label",h?"Play":"Pause");mark();if(!h)tick0()}
play.onclick=function(){setHeld(!held)};
var stl;track.addEventListener("scroll",function(){clearTimeout(stl);stl=setTimeout(function(){var c=track.scrollLeft+track.clientWidth/2,b=0,m=1e9;slides.forEach(function(s,i){var d=Math.abs(s.offsetLeft+s.offsetWidth/2-c);if(d<m){m=d;b=i}});if(b!==cur){cur=b;sT=0;mark()}},120)},{passive:true});
var tk=0,tl=0;function tick0(){if(!tk&&seen&&!held){tl=0;tk=requestAnimationFrame(tick)}}
function tick(n){tk=0;if(!seen||held||D.hidden)return;if(tl)sT+=n-tl;tl=n;dotB[cur].firstChild.style.setProperty("--p",Math.min(1,sT/LEN));if(sT>LEN)goS(cur+1);tk=requestAnimationFrame(tick)}
new IntersectionObserver(function(e){seen=e[0].isIntersecting;tick0()},{threshold:.45}).observe(track);D.addEventListener("visibilitychange",tick0);
setHeld(held);

/* example emails, typed in */
var MAIL=[["To the Subvocal team","A 30-second film for Subvocal","Congrats on the launch. Talking to a computer without making a sound is hard to picture from text alone. I make short films that show a product working. Worth a quick look?"],
["To the Lumeno team","A launch page for Lumeno","Congrats on the launch. Your page says what Lumeno does, but not why it beats typing a task. I design launch pages that show it in one screen. Want to see an idea?"],
["To the Tidewell team","A sharper look for Tidewell","Congrats on the round. The product is ready for big fleets, but the logo still looks like day one. I make identities for startups at this stage. Open to a quick idea?"],
["To the Orvia team","Extra hands for Orvia","Saw you're hiring two engineers. While you look, I can ship the next features with your team. I build web apps for small teams. Worth a chat?"]];
var mail=$("mail"),mTo=mail.children[0],mH=mail.children[1],mT=mail.children[2],ok=$("ok"),segB=all("#seg button"),segI=D.querySelector("#seg i"),ty=0,mI=0,typed=false;
function setSeg(){var b=segB[mI];segI.style.width=b.offsetWidth+"px";segI.style.transform="translateX("+b.offsetLeft+"px)"}
function write(i,now){mI=i;segB.forEach(function(b,k){b.setAttribute("aria-pressed",k===i)});setSeg();var m=MAIL[i];mTo.textContent=m[0];mH.textContent=m[1];ok.classList.remove("done");ok.firstChild.textContent="Approve";cancelAnimationFrame(ty);
  if(now||calm){mT.textContent=m[2];return}
  mT.innerHTML='<span></span><span style="opacity:0"></span>';var a=mT.firstChild,b=mT.lastChild,t0=0;(function step(n){if(n&&!t0)t0=n;var k=Math.min(m[2].length,Math.floor(((n||0)-t0)/11));a.textContent=m[2].slice(0,k);b.textContent=m[2].slice(k);if(k<m[2].length)ty=requestAnimationFrame(step)})(0)}
segB.forEach(function(b,i){b.onclick=function(){write(i)}});ok.onclick=function(){ok.classList.add("done");ok.firstChild.textContent="Approved"};
new IntersectionObserver(function(e,o){if(e[0].isIntersecting){o.disconnect();write(0)}},{threshold:.5}).observe(mail);

/* cards */
var cards=$("cards");all(".arr button").forEach(function(b){b.onclick=function(){cards.scrollBy({left:b.dataset.d*(cards.firstElementChild.offsetWidth+18),behavior:calm?"auto":"smooth"})}});

/* plans: same names, prices and limits as the current page */
var PL=[{n:"Free",f:"To try it out",m:"$0",y:"$0",u:" forever",bm:"\u00a0",by:"\u00a0",c:"#d6d8de",l:["100 companies per search","100 new leads a month","100 AI emails a month","20 emails a day from your Gmail","-No deep research"]},
{n:"Pro",f:"For steady outreach",m:"$9",y:"$4.50",u:" / month",bm:"Billed monthly",by:"Billed $54 a year",c:"#0a84ff",l:["100 companies per search","1,000 new leads a month","1,000 AI emails a month","100 emails a day from your Gmail","60 deep researches a month"]},
{n:"Max",f:"For agencies and big lists",m:"$19",y:"$9.50",u:" / month",bm:"Billed monthly",by:"Billed $114 a year",c:"#a78bfa",l:["250 companies per search","3,000 new leads a month","3,000 AI emails a month","250 emails a day from your Gmail","300 deep researches a month"]}];
var plan=1,swB=all(".sw button"),yr=$("yr"),spin=0,pressT=-9;
function setPlan(i,first){plan=i;var p=PL[i],y=yr.checked;swB.forEach(function(b,k){b.setAttribute("aria-pressed",k===i)});$("pN").textContent=p.n;$("pF").textContent=p.f;$("pU").textContent=p.u;$("pB").textContent=y?p.by:p.bm;$("yrW").classList.toggle("off",!i);
  var e=$("pP"),v=y?p.y:p.m;if(e.textContent!==v){e.textContent=v;if(!calm&&!first&&e.animate)e.animate([{transform:"translateY(.35em)",opacity:0},{transform:"none",opacity:1}],{duration:380,easing:"cubic-bezier(.22,1,.36,1)"})}
  $("pL").innerHTML=p.l.map(function(s){return s[0]==="-"?'<li class="no">'+s.slice(1)+"</li>":"<li>"+s+"</li>"}).join("");$("pL").style.setProperty("--pc",p.c);if(!first){kick()}}
swB.forEach(function(b,i){b.onclick=function(){if(i!==plan){spin+=Math.PI*2;setPlan(i)}}});yr.onchange=function(){setPlan(plan)};setPlan(1,true);

/* ---------- renderer ---------- */
var gl=null,G=null,dpr=1,cW,cH,DIST=8,FOV=26*Math.PI/180;
var VS="#version 300 es\nlayout(location=0)in vec3 p;layout(location=1)in vec3 n;uniform mat4 M,P,X;uniform float U;out vec3 vL,vN,vW,vn;void main(){vL=p;vn=n;vec4 w=M*vec4(p.xy,p.z+U,1.);vW=w.xyz;vN=mat3(M)*n;gl_Position=P*X*w;}";
var FS="#version 300 es\nprecision highp float;in vec3 vL,vN,vW,vn;out vec4 o;uniform vec3 C,C2,E;uniform float K,A,Y,Q;uniform sampler2D S;"+
"float box(vec3 r,vec3 d,float w,float h,float s){d=normalize(d);vec3 x=normalize(cross(vec3(0,1,.001),d)),y=cross(d,x);float k=dot(r,d);if(k<=0.)return 0.;vec2 q=abs(vec2(dot(r,x),dot(r,y))/k);return smoothstep(w+s,w-s,q.x)*smoothstep(h+s,h-s,q.y);}"+
"float env(vec3 r,float s){return mix(.012,.085,smoothstep(-.6,1.,r.y))+box(r,vec3(-.25,1.,.55),1.1,.34,.1+s)*1.55+box(r,vec3(-1.,.1,.45),.2,1.3,.06+s)*1.5+box(r,vec3(1.,.3,.25),.13,1.5,.05+s)*1.9+box(r,vec3(.35,.25,1.),1.1,.8,.75)*.2;}"+
"float sg(vec2 p,vec2 a,vec2 b){vec2 q=p-a,d=b-a;return length(q-d*clamp(dot(q,d)/dot(d,d),0.,1.));}"+
"void main(){vec3 N=normalize(vN),V=normalize(E-vW);if(dot(N,V)<0.)N=-N;vec3 r=reflect(-V,N);float nv=max(dot(N,V),0.),f=pow(1.-nv,5.);float d=max(dot(N,normalize(vec3(-.35,.8,.6))),0.);float a=1.;vec3 c;"+
"if(K<.5){float g=fract(sin(floor(vL.y*210.)*12.99)*43758.5)*.05*step(.8,abs(vn.z));c=C*(env(r,.12)*1.25+.17*d+.03+g*.25)+f*.35*env(r,.05);}"+
"else if(K<1.5){vec3 b=C;float u=min(sg(vL.xy,vec2(-.36,.02),vec2(-.1,-.26)),sg(vL.xy,vec2(-.1,-.26),vec2(.42,.3)))-.062;float w=fwidth(u);float m=(vn.z>.7?1.:0.)*smoothstep(w,-w,u);b=mix(b*mix(1.,.72,(vn.z>.7?1.:0.)*smoothstep(.03,0.,u)),C2,m);c=b*(.17+.86*d+.10*(N.y*.5+.5))*mix(1.,1.45,m)+(.020+.95*f)*env(r,.16)*(1.6-.9*m);c+=b*box(r,vec3(-.25,1.,.55),1.1,.34,.3)*.22;}"+
"else if(K<2.5){if(abs(vn.z)>.7){vec2 g=vL.xy*vec2(15.,17.3);g.x+=.5*mod(floor(g.y),2.);vec2 q=fract(g)-.5;float l=length(q),w=fwidth(l);float h=smoothstep(.33+w,.33-w,l);float lip=smoothstep(.45,.34,l)*(1.-h)*max(0.,-q.y*2.4);float id=fract(sin(dot(floor(g),vec2(12.98,78.23)))*43758.5);c=C*(env(r,.2)*.9+.15*d+.03)*(1.-h)+lip*.35*C;c+=h*(id>.9?C2*1.25:vec3(.004));}else c=C*(env(r,.12)*1.2+.12*d);}"+
"else if(K<3.5){vec4 t=vec4(0.);if(vn.z>.7)t=texture(S,vec2((vL.x+1.3)/2.6,.5-vL.y/2.2));c=C*(.34+.45*d)+C*box(r,vec3(-.25,1.,.55),1.1,.34,.3)*.8+(.06+.94*f)*env(r,.02)*1.3+C*pow(1.-nv,2.)*1.1;c=mix(c,vec3(1.),t.a);a=mix(.86,1.,max(f,t.a));}"+
"else c=vec3(.006)+.03*env(r,.3);"+
"if(Q>.5){float k=(Y-vW.y);a*=.34*exp(-k*1.7)*step(vW.y,99.);float z=(vW.y-Y);a=.30*exp(-z*1.9)*smoothstep(-.02,.0,z);}"+
"c=c/(1.+.18*max(c.r,max(c.g,c.b)));o=vec4(pow(c,vec3(.4545)),1.)*a*A;}";
/* title dust */
var PV="#version 300 es\nlayout(location=0)in vec2 p;layout(location=1)in vec4 q;uniform vec4 V;uniform float T,B,L,Z;out float a;void main(){float k=clamp(T*1.25-q.x*.55,0.,1.);k=1.-pow(1.-k,3.);vec2 c=vec2((q.y-.5)*V.z*.8,-V.w*(.25+q.z*.8))+vec2(sin(T*5.+q.w*40.),cos(T*4.+q.x*50.))*18.;vec2 x=mix(c,p,k);float an=q.w*6.283;x+=vec2(cos(an),sin(an))*(40.+q.x*330.)*B*(1.+q.z);x+=vec2((q.y-.5)*90.,-(30.+q.z*170.))*L*step(.35,q.w);x.y+=V.y;x.x+=V.x;gl_Position=vec4(x.x/V.z*2.-1.,1.-x.y/V.w*2.,0.,1.);gl_PointSize=Z*(.7+q.z*.9);a=(.35+.65*q.y)*min(1.,T*4.)*(1.-L);}";
var PF="#version 300 es\nprecision mediump float;in float a;uniform float A;out vec4 o;void main(){vec2 c=gl_PointCoord-.5;float m=smoothstep(.5,.3,length(c));o=vec4(vec3(.93,.95,1.),1.)*m*a*A;}";
/* halo: light standing around a brand-mark shaped shadow */
var HV="#version 300 es\nlayout(location=0)in vec2 p;uniform vec4 V;uniform vec2 I;out vec2 q;void main(){q=p*2.05;vec2 x=V.xy+p*2.05*V.z;gl_Position=vec4(x.x/I.x*2.-1.,1.-x.y/I.y*2.,0.,1.);q.y=-q.y;}";
var HF="#version 300 es\nprecision highp float;in vec2 q;uniform float T,A,W;out vec4 o;float h(float n){return fract(sin(n)*43758.5453);}float n1(float x){float i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(h(i),h(i+1.),f);}"+
"float sd(vec2 p){vec2 b=vec2(-p.x-1.3,abs(p.y)-1.1);float r=length(max(b+.1,0.))+min(max(b.x+.1,b.y+.1),0.)-.1;if(p.x>.2)return length(p-vec2(.2,0.))-1.1;return r;}"+
"void main(){vec2 p=q;p.x+=.0;float d=sd(p);vec2 c=p-vec2(-.05,0.);float a=atan(c.y,c.x);float L=.5+.5*sin(a*2.+T*.35)*sin(a*3.-T*.22+1.);float s=n1(a*46.+T*.5)*.55+n1(a*121.-T*.8)*.3+n1(a*19.+T*.3)*.5;float len=mix(.035,.30,L*L)*s*s*W+.004;float o1=d>0.?exp(-d/len):0.;float fade=1.-smoothstep(.35,.8,d);"+
"float core=exp(-abs(d)*95.)*1.5+exp(-abs(d)*26.)*.55;float inn=d<0.?exp(d*30.)*.5:0.;float r1=smoothstep(.007,.0,abs(d+.075))*.42*(.4+.6*L),r2=smoothstep(.005,.0,abs(d+.115))*.2;"+
"vec3 k=vec3(.03,.36,1.)*(o1*1.05*fade+inn+exp(-abs(d)*11.)*.38)+vec3(.55,.8,1.)*o1*o1*.7+vec3(.9,.96,1.)*core+vec3(.45,.7,1.)*(r1+r2);k*=A;float m=clamp(max(k.r,max(k.g,k.b)),0.,1.);o=vec4(min(k,vec3(1.)),m);}";

function mul(a,b){var o=new Float32Array(16),i,j;for(i=0;i<4;i++)for(j=0;j<4;j++)o[i*4+j]=a[j]*b[i*4]+a[4+j]*b[i*4+1]+a[8+j]*b[i*4+2]+a[12+j]*b[i*4+3];return o}
function tr(x,y,z){return new Float32Array([1,0,0,0,0,1,0,0,0,0,1,0,x,y,z,1])}
function sc(x,y,z){return new Float32Array([x,0,0,0,0,y,0,0,0,0,z,0,0,0,0,1])}
function rx(a){var c=Math.cos(a),s=Math.sin(a);return new Float32Array([1,0,0,0,0,c,s,0,0,-s,c,0,0,0,0,1])}
function ry(a){var c=Math.cos(a),s=Math.sin(a);return new Float32Array([c,0,-s,0,0,1,0,0,s,0,c,0,0,0,0,1])}
function rz(a){var c=Math.cos(a),s=Math.sin(a);return new Float32Array([c,s,0,0,-s,c,0,0,0,0,1,0,0,0,0,1])}

/* the brand mark's outline, moved inwards by i; always the same number of points */
function mk(i){var P=[],h=1.1-i,l=-1.3+i,c=Math.max(.17-i,.03),k,a;function arc(x,y,r,a0,a1,n){for(k=0;k<n;k++){a=lerp(a0,a1,k/(n-1));P.push([x+Math.cos(a)*r,y+Math.sin(a)*r,Math.cos(a),Math.sin(a)])}}function ln(x0,y0,x1,y1,nx,ny,n){for(k=1;k<n;k++)P.push([lerp(x0,x1,k/n),lerp(y0,y1,k/n),nx,ny])}
  var q=Math.PI/2;arc(l+c,-h+c,c,-2*q,-q,9);ln(l+c,-h,.2,-h,0,-1,12);arc(.2,0,h,-q,q,57);ln(.2,h,l+c,h,0,1,12);arc(l+c,h-c,c,q,2*q,9);ln(l,h-c,l,-h+c,-1,0,16);return P}
function mesh(rings,loop){var V=[],I=[],n=0,k,i;rings.forEach(function(r){var P=mk(r.i);n=P.length;P.forEach(function(p){if(r.t!=null){var ex=p[0]+.05,ey=p[1],l=Math.hypot(ex,ey)||1,g=r.s/l,q=Math.hypot(g,1);V.push(-.05+ex*r.t,ey*r.t,r.z,ex/l*g/q,ey/l*g/q,r.g/q)}else V.push(p[0],p[1],r.z,p[2]*r.n,p[3]*r.n,r.nz)})});
  var m=rings.length;for(k=0;k<(loop?m:m-1);k++)for(i=0;i<n;i++){var j=(i+1)%n,a=k*n+i,b=k*n+j,c=(k+1)%m*n+i,d=(k+1)%m*n+j;I.push(a,b,c,b,d,c)}
  var o={n:I.length,a:gl.createVertexArray()};gl.bindVertexArray(o.a);gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(V),gl.STATIC_DRAW);gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,3,gl.FLOAT,false,24,0);gl.enableVertexAttribArray(1);gl.vertexAttribPointer(1,3,gl.FLOAT,false,24,12);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(I),gl.STATIC_DRAW);gl.bindVertexArray(null);return o}
function slab(i,z0,z1,b,dome){var r=[],k,a,n=dome?9:1,B=7;for(k=0;k<n;k++)r.push({t:k/n,i:i+b,z:z0,s:0,g:-1});
  for(k=0;k<=B;k++){a=k/B*Math.PI/2;r.push({i:i+b*(1-Math.sin(a)),z:z0+b*(1-Math.cos(a)),n:Math.sin(a),nz:-Math.cos(a)})}
  for(k=B;k>=0;k--){a=k/B*Math.PI/2;r.push({i:i+b*(1-Math.sin(a)),z:z1-b*(1-Math.cos(a)),n:Math.sin(a),nz:Math.cos(a)})}
  for(k=n-1;k>=0;k--){var t=k/n;r.push({t:t,i:i+b,z:z1+dome*(1-t*t)*(1-t*t),s:dome*4*t*(1-t*t),g:1})}return mesh(r)}
function ring(o,i,z0,z1,b){var r=[],k,a,B=7;function q(ci,cz,a0){for(k=0;k<=B;k++){a=a0+k/B*Math.PI/2;r.push({i:ci-Math.cos(a)*b,z:cz+Math.sin(a)*b,n:Math.cos(a),nz:Math.sin(a)})}}
  q(o+b,z0+b,-Math.PI/2);q(o+b,z1-b,0);q(i-b,z1-b,Math.PI/2);q(i-b,z0+b,Math.PI);return mesh(r,true)}

function prog(v,f){var p=gl.createProgram();[[gl.VERTEX_SHADER,v],[gl.FRAGMENT_SHADER,f]].forEach(function(x){var h=gl.createShader(x[0]);gl.shaderSource(h,x[1]);gl.compileShader(h);if(!gl.getShaderParameter(h,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(h));gl.attachShader(p,h)});gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(p));
  var u={},n=gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS),i;for(i=0;i<n;i++){var a=gl.getActiveUniform(p,i);u[a.name]=gl.getUniformLocation(p,a.name)}return{p:p,u:u}}

function initGL(){var c=$("gl");gl=c.getContext("webgl2",{antialias:true,alpha:true,premultipliedAlpha:true,powerPreference:"high-performance"});if(!gl)throw new Error("no webgl2");
  G={s:prog(VS,FS),d:prog(PV,PF),h:prog(HV,HF),
    base:slab(0,-.52,-.17,.08,0),mesh:slab(.03,-.155,-.05,.03,0),glass:slab(0,-.035,.065,.03,0),shell:ring(0,.205,.08,.31,.055),floor:slab(.12,.085,.12,.01,0),key:slab(.235,.13,.42,.085,.07)};
  /* the writer's plate carries a few lines of an email */
  var t=D.createElement("canvas"),x=t.getContext("2d");t.width=1024;t.height=866;x.fillStyle="#fff";x.font="600 62px "+getComputedStyle(D.body).fontFamily;x.fillText("Congrats on the launch.",110,170);x.font="400 42px "+getComputedStyle(D.body).fontFamily;["Talking to a computer without","making a sound is hard to picture","from text alone. I make short films","that show a product working.","","Worth a quick look?"].forEach(function(s,i){x.fillText(s,112,262+i*70)});
  G.t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,G.t);gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,t);gl.generateMipmap(gl.TEXTURE_2D);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  var e=gl.getExtension("EXT_texture_filter_anisotropic");if(e)gl.texParameterf(gl.TEXTURE_2D,e.TEXTURE_MAX_ANISOTROPY_EXT,8);
  G.q=gl.createVertexArray();gl.bindVertexArray(G.q);gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW);gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);gl.bindVertexArray(null);
  gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);gl.clearColor(0,0,0,0);sizeGL();dust();
  c.addEventListener("webglcontextlost",function(e){e.preventDefault();G=null;R.classList.add("no-gl");$("title").classList.remove("wait")})}
function sizeGL(){dpr=Math.min(devicePixelRatio||1,small?1.75:2);var c=$("gl");cW=c.clientWidth;cH=c.clientHeight;c.width=Math.round(cW*dpr);c.height=Math.round(cH*dpr);gl.viewport(0,0,c.width,c.height);
  var f=1/Math.tan(FOV/2),n=1,z=40;G.P=mul(new Float32Array([f*cH/cW,0,0,0,0,f,0,0,0,0,(z+n)/(n-z),-1,0,0,2*z*n/(n-z),0]),tr(0,0,-DIST));G.ppu=cH/(2*DIST*Math.tan(FOV/2))}
/* sample the title's own letters */
function dust(){var h=$("title"),r=h.getBoundingClientRect(),cs=getComputedStyle(h),fs=parseFloat(cs.fontSize),k=small?.8:.5,c=D.createElement("canvas"),x=c.getContext("2d",{willReadFrequently:true});c.width=r.width*k;c.height=r.height*k;x.scale(k,k);x.font="600 "+fs+"px "+cs.fontFamily;if("letterSpacing" in x)x.letterSpacing=cs.letterSpacing;x.textAlign="center";x.textBaseline="alphabetic";
  var m=x.measureText("Outreach"),as=m.fontBoundingBoxAscent||fs*.95,de=m.fontBoundingBoxDescent||fs*.25;x.fillText("Outreach",r.width/2,fs/2+(as-de)/2);
  var a=x.getImageData(0,0,c.width,c.height).data,L=[],i,N=small?7000:17000,F=[];for(i=3;i<a.length;i+=4)if(a[i]>128)L.push((i-3)/4);if(!L.length)return;
  for(i=0;i<N;i++){var q=L[Math.random()*L.length|0];F.push((q%c.width+Math.random())/k-r.width/2,(Math.floor(q/c.width)+Math.random())/k,Math.random(),Math.random(),Math.random(),Math.random())}
  if(!G.da){G.da=gl.createVertexArray();G.db=gl.createBuffer()}gl.bindVertexArray(G.da);gl.bindBuffer(gl.ARRAY_BUFFER,G.db);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(F),gl.STATIC_DRAW);gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,2,gl.FLOAT,false,24,0);gl.enableVertexAttribArray(1);gl.vertexAttribPointer(1,4,gl.FLOAT,false,24,8);gl.bindVertexArray(null);G.dn=N}

/* body, key, check, inner plate */
var TH={ink:[[.13,.135,.15],[.003,.215,1.],[1,1,1]],blue:[[.012,.21,.86],[1,1.02,1.06],[.004,.2,.95]],white:[[.86,.88,.92],[1,1.02,1.06],[.004,.2,.95]],max:[[.23,.11,.62],[.30,.13,.85],[1,1,1]],pro:[[.012,.21,.86],[.003,.215,1.],[1,1,1]]};
function mix3(a,b,t){return a.map(function(v,i){return v.map(function(w,k){return lerp(w,b[i][k],t)})})}
var ID=tr(0,0,0),LAY=[1.5,.36,-.36,-1.12];
function part(o,K,c,c2,z){var u=G.s.u;gl.uniform1f(u.K,K);gl.uniform3fv(u.C,c);gl.uniform3fv(u.C2,c2);gl.uniform1f(u.U,z);gl.bindVertexArray(o.a);gl.drawElements(gl.TRIANGLES,o.n,gl.UNSIGNED_SHORT,0)}
function mat(e){var s=e.u/G.ppu;return mul(tr((e.x-cW/2)/G.ppu,(cH/2-e.y)/G.ppu,0),mul(mul(rz(e.rz||0),mul(rx(e.rx||0),ry(e.ry||0))),sc(s,s,s)))}
function device(e){var u=G.s.u,M=e.M||mat(e),x=e.ex||0,t=e.th,B=[.02,.30,1];gl.useProgram(G.s.p);gl.enable(gl.DEPTH_TEST);gl.uniformMatrix4fv(u.P,false,G.P);gl.uniform3f(u.E,0,0,DIST);gl.uniformMatrix4fv(u.M,false,M);gl.bindTexture(gl.TEXTURE_2D,G.t);
  function go(){if(e.only){e.only(G,part,t,B);return}part(G.base,0,t[0],t[0],LAY[3]*x);part(G.mesh,2,[.16,.165,.18],B,LAY[2]*x);part(G.floor,4,t[0],t[0],LAY[0]*x*.8);part(G.shell,0,t[0],t[0],LAY[0]*x*.8);part(G.key,1,t[1],t[2],LAY[0]*x-.12*(e.press||0));part(G.glass,3,B,B,LAY[1]*x)}
  if(e.floor!=null){var F=(cH/2-e.floor)/G.ppu;gl.uniformMatrix4fv(u.X,false,mul(tr(0,2*F,0),sc(1,-1,1)));gl.uniform1f(u.Q,1);gl.uniform1f(u.Y,F);gl.uniform1f(u.A,e.fa==null?1:e.fa);go();gl.clear(gl.DEPTH_BUFFER_BIT)}
  gl.uniformMatrix4fv(u.X,false,ID);gl.uniform1f(u.Q,0);gl.uniform1f(u.A,1);go();gl.disable(gl.DEPTH_TEST)}
function clip(y0,y1){if(y0==null){gl.disable(gl.SCISSOR_TEST);return}y0=cl(y0,0,cH);y1=cl(y1,0,cH);gl.enable(gl.SCISSOR_TEST);gl.scissor(0,Math.round((cH-y1)*dpr),Math.ceil(cW*dpr),Math.max(0,Math.round((y1-y0)*dpr)))}
function toPx(M,p){var v=mul(G.P,M),x=v[0]*p[0]+v[4]*p[1]+v[8]*p[2]+v[12],y=v[1]*p[0]+v[5]*p[1]+v[9]*p[2]+v[13],w=v[3]*p[0]+v[7]*p[1]+v[11]*p[2]+v[15];return[(x/w*.5+.5)*cW,(.5-y/w*.5)*cH]}

/* ---------- the scroll story ---------- */
var hero=$("hero"),title=$("title"),heroC=$("heroC"),pressB=$("press"),ch1=$("ch1"),ch2=$("inside"),ch3=$("ch3"),look=$("look"),halo=$("halo"),pobj=$("pobj"),labels=all("#labels li"),ch2H=ch2.querySelector("h2");
var sm={},t0=0,mx=0,my=0,burst=-9,busy=false,raf=0,pc=null,ps=0;
if(!calm)title.classList.add("wait");
pressB.onclick=function(){burst=performance.now();kick()};
addEventListener("pointermove",function(e){if(e.pointerType==="mouse"){mx=e.clientX/W-.5;my=e.clientY/H-.5;kick()}},{passive:true});
function kick(){if(!raf)raf=requestAnimationFrame(frame)}
function soft(k,v,f){if(sm[k]==null||calm){sm[k]=v;return v}var d=v-sm[k];if(Math.abs(d)<.0005)sm[k]=v;else{sm[k]+=d*f;busy=true}return sm[k]}
function mixP(a,b,t){var o={},k;for(k in a)o[k]=k==="th"?mix3(a.th,b.th,t):lerp(a[k],b[k],t);return o}
function poses(){var u=Math.min(H*.235,W*.29);
  return small?[{x:.5,y:.53,u:u*.95,rx:.30,ry:-.55,rz:0,ex:0,th:TH.ink},{x:.5,y:.38,u:u*1.02,rx:.42,ry:-.78,rz:-.06,ex:0,th:TH.blue},{x:.29,y:.56,u:Math.min(W*.17,H*.1),rx:-1.0,ry:0,rz:0,ex:1.3,th:TH.ink},{x:.5,y:.38,u:u,rx:.26,ry:.62+Math.PI*2,rz:.05,ex:0,th:TH.white}]
  :[{x:.5,y:.585,u:u*.82,rx:.30,ry:-.55,rz:0,ex:0,th:TH.ink},{x:.67,y:.50,u:u*1.22,rx:.42,ry:-.8,rz:-.08,ex:0,th:TH.blue},{x:.52,y:.53,u:Math.min(H*.165,W*.12),rx:-1.02,ry:0,rz:0,ex:1,th:TH.ink},{x:.31,y:.50,u:u*1.2,rx:.26,ry:.62+Math.PI*2,rz:.06,ex:0,th:TH.white}]}
function frame(now){raf=0;busy=false;var t=now/1000,did=false,C=G&&function(){if(!did){gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);did=true;R.classList.add("gl-on")}};
  var hr=hero.getBoundingClientRect(),r1=ch1.getBoundingClientRect(),r2=ch2.getBoundingClientRect(),r3=ch3.getBoundingClientRect();
  if(r3.bottom>-H*.2&&G){C();
    if(!t0)t0=now;var it=calm?9:(now-t0)/1000,intro=calm?1:out(cl(it/1.7));if(it<2.6)busy=true;
    var f=touch?1:.14,a=soft("a",ease(seg(H-r1.top,H*.12,H*.95)),f),b=soft("b",ease(seg(H-r2.top,H*.15,H*1.05)),f),c=soft("c",ease(seg(H-r3.top,H*.02,H*.9)),f),P=poses();
    var p=mixP(mixP(mixP(P[0],P[1],a),P[2],b),P[3],c);
    var x2=soft("x",ease(seg(-r2.top,-H*.1,H*.75)),f);p.ex*=x2;
    var bt=(now-burst)/1000,pr=bt<1.6?Math.exp(-Math.pow((bt-.09)*9,2)):0;if(bt<1.6)busy=true;
    var auto=seg(-r1.top+H*.0,-H*.25,H*.25);p.press=Math.max(pr,Math.sin(auto*Math.PI)*(1-b));
    var idle=calm?0:1;soft("mx",touch?0:mx,.07);soft("my",touch?0:my,.07);
    p.ry+=(sm.mx*.5+Math.sin(t*.55)*.07*idle)*(1-b*.7*(1-c))-(1-intro)*Math.PI*2.1;p.rx+=sm.my*.25*(1-b*(1-c))+Math.sin(t*.7)*.025*idle;
    p.x*=W;p.y*=H;p.u*=lerp(.72,1,intro);p.y+=Math.min(0,r3.bottom-H);
    p.floor=p.y+p.u*lerp(1.22,2.35,b*(1-c)*x2);p.fa=intro*(1-.5*b*(1-c));
    /* title dust, drawn first so the device stands in front of it */
    if(hr.bottom>0&&G.dn){var T=calm?9:it/1.9,di=soft("d",seg(-hr.top,0,H*.55),f),bz=bt<1.5?Math.sin(Math.min(1,bt/.16)*Math.PI/2)*Math.exp(-bt*3.4):0,done=T>1.12;if(bz<.004)bz=0;
      title.classList.toggle("wait",!calm&&(!done||bz>.05));title.style.opacity=done&&bz<=.05?1-di*1.3:"";
      var tb=title.getBoundingClientRect(),al=done?Math.max(cl(1-(T-1.12)*2.4)*.9,bz>0?1:0,di>0&&di<1?.9:0):1;
      if(al>0){gl.useProgram(G.d.p);var u=G.d.u;gl.uniform4f(u.V,W/2,tb.top,cW,cH);gl.uniform1f(u.T,Math.min(T,4));gl.uniform1f(u.B,bz);gl.uniform1f(u.L,di);gl.uniform1f(u.Z,(small?1.9:2.1)*dpr);gl.uniform1f(u.A,al);gl.bindVertexArray(G.da);gl.drawArrays(gl.POINTS,0,G.dn)}}
    clip(0,r3.bottom);device(p);clip();if(!calm)busy=true;
    /* parts list follows the layers */
    var M=mat(p),on=b*(1-seg(c,0,.25))*seg(x2,.55,1),side=small?1.34:1.42,last=-1e4;labels.forEach(function(li,i){var q=toPx(M,[side,0,LAY[i]+(i?-.05:.2)]);q[1]=last=Math.max(q[1]-(small?26:14),last+(small?66:70));li.style.transform="translate("+q[0].toFixed(1)+"px,"+q[1].toFixed(1)+"px)";li.style.opacity=on*seg(x2,.5+i*.1,.7+i*.1)});
    if(small)[ch1,ch3].forEach(function(s){var e=s.firstElementChild;e.style.opacity=seg(e.getBoundingClientRect().top,H*.44,H*.6)});ch2H.style.opacity=small?(1-seg(c,0,.2))*(1-seg(ch2H.getBoundingClientRect().top,H*.16,H*.3)):1-seg(c,0,.35);
    heroC.style.opacity=1-seg(-hr.top,0,H*.35)}
  var qr=halo.getBoundingClientRect();
  if(qr.top<H&&qr.bottom>0&&G){C();gl.useProgram(G.h.p);u=G.h.u;var hs=Math.min(qr.width/3.1,qr.height/2.75);gl.uniform4f(u.V,qr.left+qr.width/2-hs*0,qr.top+qr.height/2,hs,0);gl.uniform2f(u.I,cW,cH);gl.uniform1f(u.T,calm?3:t);var ha=cl((H-qr.top)/(H*.6));gl.uniform1f(u.A,ha);gl.uniform1f(u.W,.4+ha*.6);gl.bindVertexArray(G.q);gl.drawArrays(gl.TRIANGLE_STRIP,0,4);if(!calm)busy=true}
  var br=pobj.getBoundingClientRect();
  if(br.top<H&&br.bottom>0&&G){C();var want=[TH.white,TH.pro,TH.max][plan];if(!pc)pc=want;var df=0;pc=pc.map(function(v,i){return v.map(function(w,k){df+=Math.abs(want[i][k]-w);return w+(want[i][k]-w)*.12})});ps+=(spin-ps)*.075;if(df>.01||Math.abs(spin-ps)>.002)busy=true;
    var pu=Math.min(br.width/3.35,br.height/3.1);clip(br.top,br.bottom);device({x:br.left+br.width/2,y:br.top+br.height*(small?.52:.47),u:pu*(small?1.08:1),rx:.3,ry:-.55+ps+(calm?0:Math.sin(t*.6)*.12),rz:0,th:pc,floor:small?null:br.top+br.height*.47+pu*1.25});clip();if(!calm)busy=true}
  if(G&&!did&&G.was)gl.clear(gl.COLOR_BUFFER_BIT);if(G)G.was=did;
  if(busy&&!D.hidden)kick()}

function size(){W=innerWidth;H=hero.offsetHeight;small=W<=900;$("poster").style.width=poses()[0].u*4+"px";setSeg();if(G){sizeGL();dust()}kick()}
var lw=W;addEventListener("resize",function(){if(touch&&innerWidth===lw)return;lw=innerWidth;size()});
addEventListener("scroll",kick,{passive:true});D.addEventListener("visibilitychange",kick);
write(0,true);size();
function start(){try{initGL()}catch(e){G=null;R.classList.add("no-gl");title.classList.remove("wait");console.warn(e)}setSeg();kick()}
Promise.race([D.fonts?D.fonts.load("600 80px 'Inter V'"):0,new Promise(function(r){setTimeout(r,1200)})]).then(start,start);
if(/^(localhost|127)/.test(location.hostname))window.__v3={dev:function(o){gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);device(o)},TH:TH,size:function(){return[cW,cH]},stop:function(){kick=function(){}}};
})();
