/* Outreach landing page, version 4 (preview).
   One scroll loop drives everything. The envelope is real geometry drawn with a small WebGL2 renderer
   (no library): it only draws while a scene that uses it is on screen. */
(function(){
"use strict";
var D=document,R=D.documentElement,$=function(i){return D.getElementById(i)};
var calm=matchMedia("(prefers-reduced-motion: reduce)").matches,touch=matchMedia("(hover: none)").matches;
var PATH=$("helloP").getAttribute("d"),BLUE="#0a84ff";
function cl(x,a,b){return x<(a=a||0)?a:x>(b=b==null?1:b)?b:x}
function lerp(a,b,t){return a+(b-a)*t}
function seg(p,a,b){return cl((p-a)/(b-a))}
function ease(t){return t*t*(3-2*t)}
function out(t){return 1-Math.pow(1-t,3)}
var W=innerWidth,H=innerHeight,small=W<=900;

/* menu */
var top=$("top"),menu=$("menu"),burger=$("burger");
function setMenu(o){menu.classList.toggle("open",o);top.classList.toggle("open",o);menu.inert=!o;burger.setAttribute("aria-expanded",o);D.body.style.overflow=o?"hidden":""}
burger.onclick=function(){setMenu(!menu.classList.contains("open"))};
menu.addEventListener("click",function(e){if(e.target.closest("a"))setMenu(false)});
addEventListener("keydown",function(e){if(e.key==="Escape"&&menu.classList.contains("open")){setMenu(false);burger.focus()}});

/* the website boxes at the top and the bottom hand what you typed to the live demo, then the page moves there */
var demo=$("mgForm"),dIn=$("mgSite"),askH=D.querySelector(".x-ask"),going=0;
function runDemo(v){if(demo.hidden){var ag=$("mgAgain");if(ag.hidden){toDemo();return}ag.click()}
  dIn.value=v;dIn.dispatchEvent(new Event("input"));toDemo();
  /* start only when the page has come to rest: the demo holds the scroll position while its panel opens */
  var id=++going,t0=performance.now();(function wait(){if(id!==going)return;var off=Math.abs(askH.getBoundingClientRect().top-36);
    if(off>3&&performance.now()-t0<3500)return setTimeout(wait,60);if(off>3)scrollTo({top:scrollY+askH.getBoundingClientRect().top-36,behavior:"instant"});
    dIn.value=v;if(demo.requestSubmit)demo.requestSubmit();else demo.dispatchEvent(new Event("submit",{cancelable:true}))})()}
function toDemo(){var r=askH.getBoundingClientRect(),far=Math.abs(r.top)>H*5;scrollTo({top:scrollY+r.top-36,behavior:calm||far?"instant":"smooth"})}
[].forEach.call(D.querySelectorAll(".x-site"),function(f){var i=f.querySelector("input"),er=f.querySelector(".x-err");
  i.addEventListener("input",function(){er.textContent=""});
  f.addEventListener("submit",function(e){e.preventDefault();var v=i.value.trim();
    if(!/^(https?:\/\/)?(www\.)?([a-z0-9-]+\.)+[a-z]{2,}([\/?#]\S*)?$/i.test(v)){er.textContent=v?"Use an address like yourstudio.com.":"Paste your website first.";i.focus();return}
    if(touch)i.blur();runDemo(v)})});

/* hand-drawn hello in the hero */
var hh=$("heroHello").firstElementChild;hh.setAttribute("d",PATH);
var hL=hh.getTotalLength(),hIn=calm?1:0,hT0=0;hh.style.strokeDasharray=hL+" "+hL;hh.style.strokeDashoffset=calm?0:hL;

/* route: where each of the five letters ends, as a share of the whole line */
var rt=$("route"),r0=rt.querySelector(".x-r0"),r1=rt.querySelector(".x-r1"),dot=rt.querySelector("circle");
r0.setAttribute("d",PATH);r1.setAttribute("d",PATH);
var rL=r1.getTotalLength();r1.style.strokeDasharray=rL+" "+rL;
var cuts=[4,8,13,18,99].map(function(n){var c=PATH.split("C");if(n>=c.length)return 1;var p=D.createElementNS("http://www.w3.org/2000/svg","path");p.setAttribute("d",c.slice(0,n+3).join("C"));return p.getTotalLength()/rL});
var stepLi=[].slice.call($("stepsL").children),slowLi=[].slice.call($("slowL").children),stepC=[].slice.call($("stepCards").children),step=-1;

/* the free plan, one mark per email */
(function(){var h="",i;for(i=0;i<100;i++)h+='<i style="--i:'+i+'"></i>';
  $("marks").innerHTML=h;
  new IntersectionObserver(function(e,o){if(e[0].isIntersecting){$("marks").classList.add("seen");o.disconnect()}},{threshold:.35}).observe($("marks"))})();

/* fan of cards */
var cards=[].slice.call($("hand").children),act=2,spread=0;
function fan(){var n=cards.length;cards.forEach(function(c,i){var d=((i-act)%n+n)%n;if(d>n/2)d-=n;var a=Math.abs(d),s=spread;
  c.style.zIndex=10-a;c.style.transform="rotate("+(d*(small?7:9.5)*s).toFixed(2)+"deg) translateX("+(d*(small?20:34)*s).toFixed(1)+"px) scale("+(1-a*.045)+")";
  c.setAttribute("aria-pressed",d===0)})}
cards.forEach(function(c,i){c.onclick=function(){act=i;fan()}});

/* black to white: brand marks fill in, row by row, until they close into a solid wall */
function rnd(i){var x=Math.sin(i*127.1+3.7)*43758.5453;return x-Math.floor(x)}
var flips=[].slice.call(D.querySelectorAll(".x-flip")).map(function(c){return{c:c,x:c.getContext("2d"),w:0,h:0,last:-1,k:c.classList.contains("x-dark")?"#000":"#fff"}});
function sizeFlip(){var d=Math.min(devicePixelRatio||1,2);flips.forEach(function(f){f.w=f.c.clientWidth;f.h=f.c.clientHeight;f.c.width=f.w*d;f.c.height=f.h*d;f.x.setTransform(d,0,0,d,0,0);f.last=-1})}
function drawFlip(f,p){var fx=f.x,fW=f.w,fH=f.h;p=Math.round(p*200)/200;if(p===f.last)return;f.last=p;fx.clearRect(0,0,fW,fH);
  var c=fW/Math.round(fW/(small?33:58)),rows=Math.ceil(fH/c),cols=Math.round(fW/c),y,x;
  for(y=0;y<rows;y++)for(x=0;x<cols;x++){var k=y*cols+x,q=(y+1)/rows,t=cl((p*2.05-(1-q)*.95-rnd(k)*.75)*3);if(q<.35&&rnd(k+900)>q*2.4)t=0;if(y===rows-1)t=Math.max(t,cl(p*4));if(t<=0)continue;
    var close=ease(cl((q-.4)/.18))*seg(p,.25,.62),s=c*lerp(.82*out(t),1.02,close*t),h=s*lerp(.86,1,close),r=h/2*(1-close),X=x*c+(c-s)/2,Y=y*c+(c-h)/2;if(close>.96&&t>.9){fx.fillStyle=f.k;fx.fillRect(Math.floor(x*c),Math.floor(y*c),Math.ceil(c)+1,Math.ceil(c)+1);continue}
    fx.fillStyle=close<.3&&rnd(k+77)>.93?BLUE:f.k;fx.beginPath();if(fx.roundRect)fx.roundRect(X,Y,s,h,[0,r,r,0]);else fx.rect(X,Y,s,h);fx.fill()}}

/* ---------- WebGL envelope ---------- */
var gl=null,G=null,dpr=1,cW,cH;
var VS="#version 300 es\nlayout(location=0)in vec3 p;layout(location=1)in vec3 n;uniform mat4 M,L,P;out vec3 vL,vN,vW;void main(){vec4 e=L*vec4(p,1.);vec4 w=M*e;vL=e.xyz;vW=w.xyz;vN=mat3(M)*(mat3(L)*n);gl_Position=P*w;}";
var FS="#version 300 es\nprecision highp float;in vec3 vL,vN,vW;out vec4 o;uniform vec3 C,E;uniform float K,F,O,A,T;uniform vec4 Z;uniform sampler2D S;"+
"float box(vec3 r,vec3 d,float w,float h,float s){d=normalize(d);vec3 x=normalize(cross(vec3(0,1,.001),d)),y=cross(d,x);float k=dot(r,d);if(k<=0.)return 0.;vec2 q=abs(vec2(dot(r,x),dot(r,y))/k);return smoothstep(w+s,w-s,q.x)*smoothstep(h+s,h-s,q.y);}"+
"void main(){vec3 N=normalize(vN),V=normalize(E-vW);if(dot(N,V)<0.)N=-N;"+
/* the lens: inside it the envelope becomes a wireframe and you see the letter */
"if(Z.z>1.&&K<2.5&&K!=1.){vec2 q=gl_FragCoord.xy-Z.xy;float a=atan(q.y,q.x),r=Z.z*(1.+.13*sin(a*3.+T)+.07*sin(a*5.-T*1.4)),d=length(q);if(d<r){if(K==2.){vec2 g=vL.xy*9.;vec2 f=abs(fract(g-.5)-.5)/fwidth(g);float l=1.-min(min(f.x,f.y),1.);float rim=smoothstep(r-Z.w*3.5,r-Z.w*1.5,d);l=max(l*.8,rim);if(l<.12)discard;o=vec4(vec3(.04,.52,1.)*l,l)*A;return;}}}"+
"vec3 Rf=reflect(-V,N);float up=N.y*.5+.5;float key=max(dot(N,normalize(vec3(-.35,.75,.65))),0.),side=max(dot(N,normalize(vec3(.9,-.1,.35))),0.);"+
"float fr=pow(1.-max(dot(N,V),0.),4.);float s1=box(Rf,vec3(-.15,.85,.6),.95,.32,.16),s2=box(Rf,vec3(-.95,.15,.35),.16,1.1,.08),s3=box(Rf,vec3(.95,.25,.1),.22,1.2,.1);"+
"vec3 b=C;float ao=1.;"+
"if(K==1.){if(N.z>-2.&&O<9.){vec2 u=vec2((vL.x+1.36)/2.72,1.-(vL.y-O+.89)/1.78);vec3 t=texture(S,u).rgb;b=t;}float d=vL.y-(abs(vL.x)*.7-.05);ao=mix(.5,1.,smoothstep(-.1,.42,d));if(Z.z>1.||O<0.)ao=1.;}"+
"if(K==2.&&O<.5){float d=(abs(vL.x)*.898-(vL.y+.32)*.0-0.)*0.+(-.32+abs(vL.x)*.898-vL.y);ao=mix(1.,mix(.42,1.,smoothstep(-.02,.30,d)),F);}"+
"vec3 col=b*(.12+.2*up+.98*key+.18*side)*ao;"+
"if(K==1.)col=b*(.62+.12*up+.52*key)*ao;else{vec3 sp=vec3(.045)+.75*fr;col+=(s1*vec3(1.,1.,1.)*1.5+s2*vec3(.75,.88,1.)*2.6+s3*vec3(.6,.8,1.)*2.2)*sp*(K==3.?.5:1.)*mix(.5,1.,ao);col+=s1*b*.22*ao+box(Rf,vec3(.1,.55,1.),.8,.3,.45)*vec3(.3,.55,1.)*.07*ao;}"+
"col=col/(1.+max(max(col.r,col.g),col.b)*.12);o=vec4(pow(col,vec3(.4545)),1.)*A;}";

function mul(a,b){var o=new Float32Array(16),i,j;for(i=0;i<4;i++)for(j=0;j<4;j++)o[i*4+j]=a[j]*b[i*4]+a[4+j]*b[i*4+1]+a[8+j]*b[i*4+2]+a[12+j]*b[i*4+3];return o}
function tr(x,y,z){return new Float32Array([1,0,0,0,0,1,0,0,0,0,1,0,x,y,z,1])}
function sc(s){return new Float32Array([s,0,0,0,0,s,0,0,0,0,s,0,0,0,0,1])}
function rx(a){var c=Math.cos(a),s=Math.sin(a);return new Float32Array([1,0,0,0,0,c,s,0,0,-s,c,0,0,0,0,1])}
function ry(a){var c=Math.cos(a),s=Math.sin(a);return new Float32Array([c,0,-s,0,0,1,0,0,s,0,c,0,0,0,0,1])}
function rz(a){var c=Math.cos(a),s=Math.sin(a);return new Float32Array([c,s,0,0,-s,c,0,0,0,0,1,0,0,0,0,1])}

/* outline with rounded corners -> points and outward normals (counter-clockwise in) */
function outline(v){var P=[],n=v.length,i,k,m=[];for(i=0;i<n;i++){var a=v[(i+n-1)%n],b=v[i],c=v[(i+1)%n],r=b[2],u=[b[0]-a[0],b[1]-a[1]],w=[c[0]-b[0],c[1]-b[1]],lu=Math.hypot(u[0],u[1]),lw=Math.hypot(w[0],w[1]);
    u=[u[0]/lu,u[1]/lu];w=[w[0]/lw,w[1]/lw];var n1=[u[1],-u[0]],n2=[w[1],-w[0]],cr=u[0]*w[1]-u[1]*w[0],s=cr>0?1:-1,th=Math.acos(cl(u[0]*w[0]+u[1]*w[1],-1,1)),t=r*Math.tan(th/2);
    var c0=[b[0]-u[0]*t-n1[0]*r*s,b[1]-u[1]*t-n1[1]*r*s],N=Math.max(3,Math.ceil(th*(r>.3?11:6)));
    for(k=0;k<=N;k++){var f=k/N,A=Math.sin((1-f)*th)/Math.sin(th),B=Math.sin(f*th)/Math.sin(th),q=[n1[0]*A+n2[0]*B,n1[1]*A+n2[1]*B];m.push([c0[0]+q[0]*r*s,c0[1]+q[1]*r*s,q[0],q[1]])}}
  for(i=0;i<m.length;i++){var g=m[i],h=m[(i+1)%m.length],l=Math.hypot(h[0]-g[0],h[1]-g[1]),S=Math.max(1,Math.round(l/.16));for(k=0;k<S;k++){var e=k/S;P.push([lerp(g[0],h[0],e),lerp(g[1],h[1],e),lerp(g[2],h[2],e),lerp(g[3],h[3],e)])}}
  return P}
/* a soft slab: rounded edge all round, gently domed faces */
function slab(v,z0,z1,b,puff,cx,cy){var P=outline(v),n=P.length,rings=[],i,k,V=[],I=[],RN=puff?7:1,BN=5;
  function face(z,sg){var a=[];for(k=0;k<RN;k++){var t=k/RN;a.push({t:t,z:z+sg*puff*(1-t*t)*(1-t*t),s:puff*4*t*(1-t*t),sg:sg})}return a}
  face(z0,-1).forEach(function(r){rings.push(r)});
  for(k=0;k<=BN;k++){var a=k/BN*Math.PI/2;rings.push({e:1,ins:b*(1-Math.sin(a)),z:z0+b*(1-Math.cos(a)),n:Math.sin(a),nz:-Math.cos(a)})}
  for(k=BN;k>=0;k--){a=k/BN*Math.PI/2;rings.push({e:1,ins:b*(1-Math.sin(a)),z:z1-b*(1-Math.cos(a)),n:Math.sin(a),nz:Math.cos(a)})}
  face(z1,1).reverse().forEach(function(r){rings.push(r)});
  rings.forEach(function(r){for(i=0;i<n;i++){var p=P[i];if(r.e)V.push(p[0]-p[2]*r.ins,p[1]-p[3]*r.ins,r.z,p[2]*r.n,p[3]*r.n,r.nz);
    else{var ex=p[0]-p[2]*b-cx,ey=p[1]-p[3]*b-cy,l=Math.hypot(ex,ey)||1,g=r.s/l,q=Math.hypot(g,1);V.push(cx+ex*r.t,cy+ey*r.t,r.z,ex/l*g/q,ey/l*g/q,r.sg/q)}}});
  for(k=0;k<rings.length-1;k++)for(i=0;i<n;i++){var j=(i+1)%n,x=k*n+i,y=k*n+j;I.push(x,y,x+n,y,y+n,x+n)}
  var o={n:I.length,a:gl.createVertexArray()};gl.bindVertexArray(o.a);gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(V),gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,3,gl.FLOAT,false,24,0);gl.enableVertexAttribArray(1);gl.vertexAttribPointer(1,3,gl.FLOAT,false,24,12);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(I),gl.STATIC_DRAW);return o}

function paper(draw){var w=small?1360:2040,h=Math.round(w*1.78/2.72),c=D.createElement("canvas"),x=c.getContext("2d");c.width=w;c.height=h;x.scale(w/1020,w/1020);x.fillStyle="#fff";x.fillRect(0,0,1020,680);draw(x);
  var t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);gl.texImage2D(gl.TEXTURE_2D,0,gl.SRGB8_ALPHA8,gl.RGBA,gl.UNSIGNED_BYTE,c);gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  var e=gl.getExtension("EXT_texture_filter_anisotropic");if(e)gl.texParameterf(gl.TEXTURE_2D,e.TEXTURE_MAX_ANISOTROPY_EXT,8);return t}
function wrap(x,s,X,Y,w,l){var line="";s.split(" ").forEach(function(k){if(x.measureText(line+k).width>w){x.fillText(line,X,Y);Y+=l;line=""}line+=k+" "});x.fillText(line,X,Y);return Y+l}
function email(x){var m=small?1.12:1;x.textBaseline="alphabetic";if("letterSpacing" in x)x.letterSpacing="-0.3px";
  x.fillStyle="#5c5c63";x.font="500 "+26*m+"px Inter,sans-serif";x.fillText("To the Lumeno team",64,96);
  if("letterSpacing" in x)x.letterSpacing="-2.4px";x.fillStyle="#000";x.font="700 "+62*m+"px 'Inter Tight',Inter,sans-serif";x.fillText("A 30-second film for Lumeno",62,186);
  if("letterSpacing" in x)x.letterSpacing="-0.5px";x.fillStyle="#1b1b1f";x.font="400 "+34*m+"px Inter,sans-serif";
  wrap(x,"Congrats on the launch. Turning a voice note into a task is hard to picture from text alone. We make 30-second films that show it. Worth a quick look?",64,274,880,52*m);
  x.fillStyle=BLUE;x.beginPath();x.moveTo(64,570);x.lineTo(95,570);x.arc(95,592,22,-Math.PI/2,Math.PI/2);x.lineTo(64,614);x.fill();
  x.fillStyle="#5c5c63";x.font="500 "+26*m+"px Inter,sans-serif";x.fillText("Waiting for your OK",134,601)}
function ls(x,v){if("letterSpacing" in x)x.letterSpacing=v+"px"}
function dmark(x,X,Y,h){x.beginPath();x.moveTo(X,Y);x.lineTo(X+h*.7,Y);x.arc(X+h*.7,Y+h/2,h/2,-Math.PI/2,Math.PI/2);x.lineTo(X,Y+h);x.fill()}
/* the address is drawn mirrored, because it is stuck to the back of the model */
function address(x){x.translate(1020,0);x.scale(-1,1);x.textBaseline="alphabetic";x.fillStyle=BLUE;x.fillRect(800,64,156,186);x.fillStyle="#fff";dmark(x,836,124,66);
  x.fillStyle="#5c5c63";ls(x,-.4);x.font="500 32px Inter,sans-serif";x.fillText("To",70,356);
  x.fillStyle="#000";ls(x,-5);x.font="700 120px 'Inter Tight',Inter,sans-serif";x.fillText("Lumeno",64,472);
  x.fillStyle="#0068d6";ls(x,-1.6);x.font="600 58px 'Inter Tight',Inter,sans-serif";x.fillText("hello@lumeno.io",68,572)}
function reply(x){x.textBaseline="alphabetic";ls(x,-.3);x.fillStyle="#5c5c63";x.font="500 32px Inter,sans-serif";x.fillText("From Lumeno",64,102);
  ls(x,-3);x.fillStyle="#000";x.font="700 78px 'Inter Tight',Inter,sans-serif";wrap(x,"Good timing. Can you send a few examples and a price?",62,214,880,84);
  x.fillStyle=BLUE;dmark(x,64,570,44);x.fillStyle="#5c5c63";ls(x,-.3);x.font="500 32px Inter,sans-serif";x.fillText("Your answer is drafted",148,603)}
function helloCard(x){x.save();x.translate(130,125);x.scale(1.1,1.1);x.strokeStyle=BLUE;x.lineWidth=19;x.lineCap=x.lineJoin="round";x.stroke(new Path2D(PATH));x.restore()}

function initGL(){
  var c=$("gl");gl=c.getContext("webgl2",{antialias:true,alpha:true,premultipliedAlpha:true,powerPreference:"high-performance"});if(!gl)return;
  function sh(t,s){var h=gl.createShader(t);gl.shaderSource(h,s);gl.compileShader(h);if(!gl.getShaderParameter(h,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(h));return h}
  var p=gl.createProgram();gl.attachShader(p,sh(gl.VERTEX_SHADER,VS));gl.attachShader(p,sh(gl.FRAGMENT_SHADER,FS));gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw new Error("link");gl.useProgram(p);
  var u={};["M","L","P","C","E","K","F","O","A","T","Z"].forEach(function(n){u[n]=gl.getUniformLocation(p,n)});
  G={u:u,
    back:slab([[-1.5,-1,.13],[1.5,-1,.13],[1.5,1,.13],[-1.5,1,.13]],-.15,-.04,.045,0,0,0),
    letter:slab([[-1.36,-.89,.05],[1.36,-.89,.05],[1.36,.89,.05],[-1.36,.89,.05]],-.02,-.004,.007,0,0,0),
    pocket:slab([[-1.5,-1,.13],[1.5,-1,.13],[1.5,.99,.045],[0,-.08,.12],[-1.5,.99,.045]],.02,.13,.045,0,0,-.6),
    bottom:slab([[-1.36,-.985,.06],[1.36,-.985,.06],[0,.12,.2]],.1,.2,.045,.03,0,-.62),
    flap:slab([[1.47,1,.09],[-1.47,1,.09],[0,-.32,.26]],.2,.31,.05,.05,0,.58),
    seal:slab([[-.2,.02,.02],[.03,.02,.175],[.21,.02,.175],[.21,.38,.175],[.03,.38,.175],[-.2,.38,.02]].map(function(q){return q}),.32,.4,.03,0,0,.2)};
  gl.enable(gl.DEPTH_TEST);gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);gl.clearColor(0,0,0,0);
  G.t1=paper(email);G.t2=paper(helloCard);G.t3=paper(address);G.t4=paper(reply);sizeGL();
  c.addEventListener("webglcontextlost",function(e){e.preventDefault();G=null;R.classList.remove("gl-on")});
}
var DIST=8,FOV=28*Math.PI/180;
function sizeGL(){if(!gl)return;dpr=Math.min(devicePixelRatio||1,small?1.75:2);var c=$("gl");cW=c.clientWidth;cH=c.clientHeight;c.width=Math.round(cW*dpr);c.height=Math.round(cH*dpr);gl.viewport(0,0,c.width,c.height);
  var f=1/Math.tan(FOV/2),n=1,z=40;G.P=mul(new Float32Array([f*cH/cW,0,0,0,0,f,0,0,0,0,(z+n)/(n-z),-1,0,0,2*z*n/(n-z),0]),tr(0,0,-DIST));G.ppu=cH/(2*DIST*Math.tan(FOV/2));gl.uniformMatrix4fv(G.u.P,false,G.P);gl.uniform3f(G.u.E,0,0,DIST)}
var ID=tr(0,0,0),EDGE=[.1,.265,.44,.66,.835,1];
function draw(o,M,L,k,c,O){gl.uniformMatrix4fv(G.u.M,false,M);gl.uniformMatrix4fv(G.u.L,false,L);gl.uniform1f(G.u.K,k);gl.uniform3f(G.u.C,c[0],c[1],c[2]);gl.uniform1f(G.u.O,O);gl.bindVertexArray(o.a);gl.drawElements(gl.TRIANGLES,o.n,gl.UNSIGNED_SHORT,0)}
var CB=[.004,.205,1],CW=[.92,.94,1],CP=[.8,.84,.92];
/* e: x,y in px, u px per unit, rotations, flap 0..1, letter lift, texture, opacity, lens */
function envelope(e){var M=e.M||mul(tr((e.x-cW/2)/G.ppu,(cH/2-e.y)/G.ppu,0),mul(mul(rz(e.rz||0),mul(ry(e.ry||0),rx(e.rx||0))),sc(e.u/G.ppu)));
  gl.uniform1f(G.u.A,e.a==null?1:e.a);gl.uniform1f(G.u.F,1-e.flap);var l=e.lens;gl.uniform4f(G.u.Z,l?l[0]*dpr:0,l?(cH-l[1])*dpr:0,l?l[2]*dpr:0,dpr);
  var F=mul(tr(0,1,.035),mul(rx(-e.flap*Math.PI),tr(0,-1,-.035)));
  var c=e.col||CB,sl=e.seal||CW;draw(G.back,M,ID,0,c,0);
  if(e.adr){gl.bindTexture(gl.TEXTURE_2D,e.adr);draw(G.letter,M,tr(0,0,-.15),1,CW,-.0001)}
  if(e.tex){gl.bindTexture(gl.TEXTURE_2D,e.tex);draw(G.letter,M,tr(0,e.lift,0),1,CW,e.lift)}
  draw(G.pocket,M,ID,2,c,0);draw(G.bottom,M,ID,2,c,0);draw(G.flap,M,F,2,c,1);draw(G.seal,M,F,l?2:3,sl,1)}

/* ---------- scenes ---------- */
var stage=$("stage"),story=$("story"),okB=$("okB"),slow=$("slow"),foot=$("foot"),ftA=$("ftA"),say=D.querySelector("[data-say]"),fst=D.querySelector("[data-first]"),heroB=$("heroB"),hSvg=$("heroHello"),lites=[].slice.call(D.querySelectorAll(".lite"));
var sm={},mx=-1,my=-1,lx=0,ly=0,lr=0,moved=0,busy=false;
function prog(el){var r=el.getBoundingClientRect();return{r:r,p:cl(-r.top/(r.height-H)),on:r.top<H&&r.bottom>0}}
/* smooth the wheel a little; touch scrolling is already smooth */
function soft(k,v){if(touch||calm||sm[k]==null){sm[k]=v;return v}var d=v-sm[k];if(Math.abs(d)<.0004){sm[k]=v}else{sm[k]+=d*.16;busy=true}return sm[k]}
addEventListener("pointermove",function(e){if(e.pointerType==="mouse"){mx=e.clientX;my=e.clientY;moved=1;kick()}},{passive:true});

function heroU(){return small?Math.min(W*.86/3,H*(H<=720?.12:.133)):Math.min(W*.40/3,H*.6/2.1)}
function frame(now){raf=0;busy=false;var t=now/1000,items=[],S=prog(stage),Z=prog(slow),F=foot.getBoundingClientRect();

  if(S.on){var p=soft("s",S.p),o=ease(seg(p,.015,.115)),idle=calm?0:1-seg(p,.02,.2);
    say.style.transform="translate3d("+(-o*(small?70:46))+"vw,0,0)";fst.style.transform="translate3d("+(o*(small?90:52))+"vw,0,0)";
    if(hIn<1){if(!hT0)hT0=now+350;hIn=cl((now-hT0)/1700);busy=true}
    hh.style.strokeDashoffset=hL*(1-ease(hIn));hSvg.style.opacity=1-seg(p,.03,.085);
    heroB.style.opacity=1-seg(p,.02,.08);heroB.style.visibility=p>.1?"hidden":"";
    /* the story. Each step owns a stretch of the scroll; the same envelope acts all of them out */
    var sv=seg(p,.105,.13);story.style.opacity=sv;story.style.visibility=sv?"visible":"hidden";
    var n2=0;while(n2<4&&p>=EDGE[n2+1])n2++;
    if(n2!==step){step=n2;stepLi.concat(stepC).forEach(function(x,i){i%=5;x.classList.toggle("on",i===step);x.classList.toggle("off",i<step)})}
    var k=lerp(n2?cuts[n2-1]:0,n2>3?1:cuts[n2],seg(p,EDGE[n2],EDGE[n2+1]-.015));r1.style.strokeDashoffset=rL*(1-k);var pt=r1.getPointAtLength(rL*k);dot.setAttribute("cx",pt.x);dot.setAttribute("cy",pt.y);
    if(G){var u0=heroU(),y0=small?H*(H<=720?.42:.46):H*.47,cx=small?W/2:W*.68,cy=small?H*.55:H*.5,us=small?Math.min(W*.8/3,H*.34/2):Math.min(W*.38/3,H*.5/2),ul=small?Math.min(W*.9/2.72,H*.4/1.78):Math.min(W*.52/2.72,H*.6/1.78),off=Math.min(0,S.r.bottom-H);
      var hx=moved&&!small?(mx/W-.5):0,hy=moved&&!small?(my/H-.5):0;sm.hx=lerp(sm.hx||0,hx,.08);sm.hy=lerp(sm.hy||0,hy,.08);
      var g=ease(seg(p,.03,.14)),fly=Math.pow(seg(p,.77,.85),1.7),turn=ease(seg(p,.26,.34))+ease(seg(p,.42,.49)),fl=ease(seg(p,.46,.54))-ease(seg(p,.715,.765)),li=ease(seg(p,.5,.59))-ease(seg(p,.665,.73)),lift=li*1.93,
        u=lerp(lerp(u0,us,g),ul,li)*(1-fly*.5),low=(1-ease(seg(p,.24,.3)))*g*us*(small?.75:.42);
      if(fly<1){var e={x:lerp(W/2,cx,g)+fly*W*.75,y:lerp(lerp(y0,cy,g),small?cy:H*.47,li)+lift*u+low-fly*H*.8+off,u:u,flap:fl,lift:lift,tex:G.t1,adr:turn>0&&turn<2?G.t3:0,clip:S.r.bottom,
        ry:(lerp(-.34,-.2,g)+sm.hx*.5+Math.sin(t*.6)*.05*idle+Math.sin(p*26)*.1*g)*(1-li)+Math.PI*turn+fly*.9,rx:(lerp(.26,.12,g)+sm.hy*.35+Math.sin(t*.8)*.03*idle)*(1-li)+Math.sin(g*Math.PI)*.2-fly*.4,rz:lerp(.1,.05,g)*(1-li)-fly*.45};
      e.y+=Math.sin(t*.9)*5*idle;
      /* lens: follows the mouse; on touch it drifts across the envelope by itself */
      var on=p<.08&&!calm,tx,ty,near=moved&&!small&&Math.abs(mx-e.x)<u*1.75&&Math.abs(my-e.y)<u*1.35;
      if(near){tx=mx;ty=my}else{tx=e.x+Math.sin(t*.55)*u*.95;ty=e.y-u*.25+Math.sin(t*.83+1)*u*.4}
      if(!lx){lx=tx;ly=ty}lx=lerp(lx,tx,near?.2:.05);ly=lerp(ly,ty,near?.2:.05);lr=lerp(lr,on&&hIn>.75?u*(near?.62:.5):0,.08);if(p>.12)lr=0;if(lr>1)e.lens=[lx,ly,lr];
      items.push(e)}
      /* the Approve button sits on the letter; once it is pressed the letter goes back in and leaves */
      var ov=seg(li,.93,1);okB.style.opacity=ov;if(ov){var ly2=e.y-lift*u;okB.classList.toggle("done",p>.632);okB.style.transform="translate3d("+(e.x+1.27*u-okB.offsetWidth)+"px,"+(ly2+.8*u-okB.offsetHeight)+"px,0) scale("+(1-.09*Math.sin(Math.PI*seg(p,.622,.642)))+")";}
      /* the answer comes back in their own white envelope */
      if(p>.83){var q=out(seg(p,.83,.91)),rl=ease(seg(p,.92,.985)),ru=lerp(us,ul,rl)*lerp(.4,1,q),rf=rl*1.93;
        items.push({x:lerp(W*1.25,cx,q),y:lerp(-H*.1,cy,q)*(1-rl)+rl*(small?cy:H*.47)+rf*ru+off,u:ru,flap:ease(seg(p,.89,.945)),lift:rf,tex:G.t4,col:CP,seal:CB,clip:S.r.bottom,ry:(1-q)*2.6-.22*(1-rl),rx:.14*(1-rl)+(1-q)*.6,rz:(1-q)*.7-.05*(1-rl)})}
      rt.style.opacity=small&&li+(p>.92?1:0)>.3?0:1;   /* on a phone the open envelope needs that corner */
      if(!calm&&p<.2)busy=true}$("poster").style.opacity=G?"":1-sv}

  flips.forEach(function(f){var fr=f.c.getBoundingClientRect();if(fr.top<H&&fr.bottom>0)drawFlip(f,cl((H-fr.top)/(H*.5+fr.height*.5)))});
  var hr=cards[0].parentNode.getBoundingClientRect();if(hr.top<H&&hr.bottom>0){var ns=calm?1:ease(cl((H-hr.top-H*.12)/(H*.5)));if(Math.abs(ns-spread)>.002){spread=ns;fan()}}

  if(Z.on){var z=soft("z",Z.p),n=Math.round(20*seg(z,.04,.96)),mins=540+480*seg(z,.04,.96);$("ckN").textContent=n;mins=Math.round(mins/5)*5;$("ckT").textContent=Math.floor(mins/60)+":"+("0"+mins%60).slice(-2);
    var act2=Math.min(2,Math.floor(z*3));slowLi.forEach(function(li,i){li.classList.toggle("on",i===act2);if(small)li.style.opacity=i===act2?1:0});
    if(G){var dy=Z.r.top>0?Z.r.top:Math.min(0,Z.r.bottom-H),i,vis=[],asp=cW/cH;
      for(i=0;i<26;i++){var v=(z*20-i+5)*.2;if(v>-.1&&v<1.25)vis.push(v)}
      vis.forEach(function(v){var X=small?lerp(-.55,.75,v)+Math.sin(v*4)*.15:lerp(.24,1.5,v)*asp*.62+.35+Math.max(0,1.65-asp)*.45,Y=(small?lerp(-1.12,.3,v):lerp(-1.3,1.25,v))+Math.sin(v*3.2)*.18,ZZ=lerp(small?.3:1,-9,Math.pow(cl(v,0,2),.8)),k=1-ZZ/DIST;
        items.push({M:mul(tr(X*k*(small?1:.8),Y*k*.8-dy/G.ppu,ZZ),mul(mul(ry(-.5+v*.5+Math.sin(v*9)*.12),mul(rx(-.28+Math.sin(v*7)*.1),rz(.12-v*.1))),sc(small?.44:Math.min(.78,.5*asp)))),flap:0,lift:0,a:cl((1.2-v)*3.2)*cl((v+.1)*8),z:ZZ,clip:Z.r.bottom})});
      items.sort(function(a,b){return (a.z||0)-(b.z||0)})}}

  if(F.top<H&&G){var A=ftA.getBoundingClientRect(),g=ease(cl((H-F.top)/F.height*1.25-.25)),uf=Math.min(A.width/3.3,A.height/3.15);
    items.push({x:A.left+A.width/2,y:A.top+A.height*.75,u:uf,flap:ease(seg(g,.1,.6)),lift:1.22*ease(seg(g,.5,1)),tex:G.t2,ry:(1-g)*-.9+(calm?0:Math.sin(t*.7)*.09),rx:.12+(1-g)*.5});if(!calm)busy=true}

  if(G){if(items.length||G.dirty){gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.uniform1f(G.u.T,t*1.6);items.forEach(function(e){if(e.clip){gl.enable(gl.SCISSOR_TEST);var y1=Math.max(0,Math.min(cH,e.clip));gl.scissor(0,Math.round((cH-y1)*dpr),Math.ceil(cW*dpr),Math.round(y1*dpr))}else gl.disable(gl.SCISSOR_TEST);envelope(e)});gl.disable(gl.SCISSOR_TEST);G.dirty=items.length;if(items.length)R.classList.add("gl-on")}}
  R.classList.toggle("at-hero",S.on&&scrollY<H*.5);
  var lt=lites.some(function(s){var r=s.getBoundingClientRect();return r.top<42&&r.bottom>42})||(F.top<42&&F.top>-20);
  var onM=false;flips.forEach(function(f){var r=f.c.getBoundingClientRect(),dk=f.k==="#000";if(r.top+r.height*(dk?.7:.55)<42&&r.bottom>42)lt=!dk;if(r.top<76&&r.bottom>12)onM=true});
  /* no colour reads well on top of the marks, so the bar steps aside while they pass under it */
  top.classList.toggle("on-marks",onM);top.classList.toggle("on-lite",lt);
  /* the bar steps aside while you scroll down through content, and returns as soon as you scroll up */
  var sy=scrollY;if(Math.abs(sy-lastY)>6||sy<H){top.classList.toggle("away",sy>lastY&&sy>S.r.bottom+sy-H*.9);lastY=sy}
  if(busy&&!D.hidden)kick()}
var raf=0,lastY=0;function kick(){if(!raf)raf=requestAnimationFrame(frame)}
function size(){W=innerWidth;H=$("stage").querySelector(".x-pin").offsetHeight;small=W<=900;step=-1;slowLi.forEach(function(li){li.style.opacity=""});
  var u0=heroU();$("poster").style.width=u0*4+"px";hSvg.style.width=small?u0*2.72+"px":"";
  sizeFlip();if(G)sizeGL();fan();kick()}
var lastW=W;addEventListener("resize",function(){if(touch&&innerWidth===lastW)return;lastW=innerWidth;size()});
addEventListener("scroll",kick,{passive:true});D.addEventListener("visibilitychange",kick);
size();if(D.fonts)D.fonts.ready.then(size);

/* the 3D part starts once the page is up; until then the picture stands in for it */
function start(){Promise.all(D.fonts?["500 26px Inter","400 34px Inter","700 62px 'Inter Tight'"].map(function(f){return D.fonts.load(f)}):[]).catch(function(){}).then(function(){try{initGL()}catch(e){G=null;console.warn(e)}kick()})}
if(D.readyState==="complete")setTimeout(start,30);else addEventListener("load",function(){(window.requestIdleCallback||setTimeout)(start,{timeout:600})});
if(/^(localhost|127)/.test(location.hostname))window.__v4={env:function(o){gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);envelope(o)},G:function(){return G},W:function(){return[W,H,small]}};
})();
