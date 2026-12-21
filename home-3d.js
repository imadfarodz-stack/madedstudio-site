/* 3D homepage (preview). One scroll loop drives everything; the 3D is real geometry drawn with a small
   WebGL2 renderer (no library) on one fixed canvas, and it only draws while a 3D part is on screen. */
(function(){
"use strict";
var D=document,R=D.documentElement,$=function(i){return D.getElementById(i)};
var calm=matchMedia("(prefers-reduced-motion: reduce)").matches,touch=matchMedia("(hover: none)").matches;
var net=navigator.connection,slowNet=!!(net&&(net.saveData||/(^|-)(2g|3g)$/.test(net.effectiveType||"")));
var BLUE="#0a84ff",PI=Math.PI;
function cl(x,a,b){return x<(a=a||0)?a:x>(b=b==null?1:b)?b:x}
function lerp(a,b,t){return a+(b-a)*t}
function seg(p,a,b){return cl((p-a)/(b-a))}
function ease(t){return t*t*(3-2*t)}
function outc(t){return 1-Math.pow(1-t,3)}
var W=innerWidth,H=innerHeight,small=W<=900;

/* the films: same list as index.html */
var P=[
 {full:"Binance product launch",k:"Product launch film",f:"binance",yt:"https://www.youtube.com/watch?v=siYGsG7hyM8"},
 {full:"Gemini AI integration",k:"SaaS motion design",f:"gemini",yt:"https://www.youtube.com/watch?v=TGOlhSHScu0"},
 {full:"addx studio launch campaign",k:"Launch campaign",f:"addx",yt:""},
 {full:"Web3 AI platform launch",k:"Launch film",f:"project4",yt:"https://youtu.be/DqqNMYOyTHQ"},
 {full:"Claude AI product launch",k:"SaaS launch film",f:"project5",yt:"https://youtu.be/6P8sesXsebE"}
];
P.forEach(function(p){p.vid="videos/"+p.f+".mp4"});
$("wk").innerHTML=P.map(function(p,i){return '<a href="'+(p.yt||p.vid)+'" data-i="'+i+'"><img src="videos/loops/'+p.f+'.webp" alt="" loading="lazy"><span><small>'+p.k+'</small><b>'+p.full+'</b></span><span class="btn btn-mark">Watch with sound</span></a>'}).join("");
var wkA=[].slice.call($("wk").children);
$("wk").addEventListener("click",function(e){var a=e.target.closest("a");if(!a||e.metaKey||e.ctrlKey||e.shiftKey)return;e.preventDefault();window.openVideo(P[+a.dataset.i])});

/* services: the open row shows its text */
var svcLi=[].slice.call($("svcL").children);
svcLi.forEach(function(li){var x=D.createElement("div"),y=D.createElement("div");x.className="x";y.append(li.querySelector("p"),li.querySelector("small"));x.append(y);li.append(x)});

/* menu */
var top=$("top"),menu=$("menu"),burger=$("burger");
function setMenu(o){menu.classList.toggle("open",o);top.classList.toggle("open",o);menu.inert=!o;burger.setAttribute("aria-expanded",o);D.body.style.overflow=o?"hidden":"";kick()}
burger.onclick=function(){setMenu(!menu.classList.contains("open"))};
menu.addEventListener("click",function(e){if(e.target.closest("a"))setMenu(false)});
addEventListener("keydown",function(e){if(e.key==="Escape"&&menu.classList.contains("open")){setMenu(false);burger.focus()}});

/* ---------- WebGL ---------- */
var gl=null,G=null,dpr=1,cW,cH,DIST=8,FOV=28*PI/180;
/* H: how far the corners of the base shape are pushed out, so one screen can take any format and keep its corner radius */
var VS="#version 300 es\nlayout(location=0)in vec3 p;layout(location=1)in vec3 n;layout(location=2)in vec4 q;uniform mat4 M,P;uniform vec2 X;out vec3 vL,vN,vW,vO;flat out float vG;"+
"void main(){vec3 l=p;l.xy+=clamp(l.xy*8.,-1.,1.)*X;l.z*=q.z;l.xy+=q.xy;vG=q.w;vO=p;vec4 w=M*vec4(l,1.);vL=l;vW=w.xyz;vN=mat3(M)*n;gl_Position=P*w;}";
var FS="#version 300 es\nprecision highp float;in vec3 vL,vN,vW,vO;flat in float vG;out vec4 o;uniform vec3 C;uniform float K,A,B,F,U;uniform vec2 S,Y,Z;uniform sampler2D T;"+
"float box(vec3 r,vec3 d,float w,float h,float s){d=normalize(d);vec3 x=normalize(cross(vec3(0,1,.001),d)),y=cross(d,x);float k=dot(r,d);if(k<=0.)return 0.;vec2 q=abs(vec2(dot(r,x),dot(r,y))/k);return smoothstep(w+s,w-s,q.x)*smoothstep(h+s,h-s,q.y);}"+
"vec3 lin(vec3 c){return pow(c,vec3(2.2));}"+
"void main(){"+
"if(K==3.){float d=length(vO.xy);float a=pow(max(0.,1.-d),1.8)*.42;o=vec4(0,0,0,a*A);return;}"+
"vec3 N=normalize(vN),V=normalize(vec3(0,0,8.)-vW);if(dot(N,V)<0.)N=-N;vec3 r=reflect(-V,N);float up=N.y*.5+.5,fr=pow(1.-max(dot(N,V),0.),4.);"+
"float s1=box(r,vec3(-.2,.9,.55),1.,.3,.16),s2=box(r,vec3(-.95,.2,.3),.18,1.2,.08),s3=box(r,vec3(.95,.3,.15),.24,1.2,.1);"+
"vec3 e=mix(vec3(.015,.02,.03),mix(vec3(.42,.45,.5),vec3(1.),smoothstep(-.4,.5,r.y)),B)+s1*1.5+s2*vec3(.8,.9,1.)*2.2+s3*vec3(.7,.86,1.)*2.;"+
"float key=max(dot(N,normalize(vec3(-.35,.75,.65))),0.),side=max(dot(N,normalize(vec3(.9,-.1,.35))),0.);float a=A;vec3 c;"+
/* a mirrored copy under the floor fades with depth */
"if(F>-90.)a*=.34*smoothstep(1.35,0.,F-vW.y);"+
"if(K==1.&&vO.z>Z.x){vec2 u=vL.xy/(2.*Y);u=vec2(u.x,-u.y)*S+.5;vec3 t=lin(texture(T,u).rgb)*U;c=t+e*(mix(.012,.005,B)+.42*fr)*(1.-.75*max(max(t.r,t.g),t.b));}"+
"else{vec3 b=C;if(K==2.)b=mix(C,vec3(.01,.23,1.),vG);c=b*(mix(.1,.42,B)+.2*up+.8*key+.2*side)+e*(.035+.4*fr);if(K==2.)c+=b*vG*.5*smoothstep(0.,1.,vO.z);c=c/(1.+max(max(c.r,c.g),c.b)*.12);}"+
"o=vec4(pow(c,vec3(.4545))*a,a);}";

function mul(a,b){var o=new Float32Array(16),i,j;for(i=0;i<4;i++)for(j=0;j<4;j++)o[i*4+j]=a[j]*b[i*4]+a[4+j]*b[i*4+1]+a[8+j]*b[i*4+2]+a[12+j]*b[i*4+3];return o}
function tr(x,y,z){return new Float32Array([1,0,0,0,0,1,0,0,0,0,1,0,x,y,z,1])}
function sc(x,y,z){return new Float32Array([x,0,0,0,0,y,0,0,0,0,z,0,0,0,0,1])}
function rx(a){var c=Math.cos(a),s=Math.sin(a);return new Float32Array([1,0,0,0,0,c,s,0,0,-s,c,0,0,0,0,1])}
function ry(a){var c=Math.cos(a),s=Math.sin(a);return new Float32Array([c,0,-s,0,0,1,0,0,s,0,c,0,0,0,0,1])}
function rz(a){var c=Math.cos(a),s=Math.sin(a);return new Float32Array([c,s,0,0,-s,c,0,0,0,0,1,0,0,0,0,1])}
function rot(e){return mul(rz(e.rz||0),mul(rx(e.rx||0),ry(e.ry||0)))}

/* outline with rounded corners -> points and outward normals (counter-clockwise in) */
function outline(v,fine){var m=[],n=v.length,i,k;for(i=0;i<n;i++){var a=v[(i+n-1)%n],b=v[i],c=v[(i+1)%n],r=b[2],u=[b[0]-a[0],b[1]-a[1]],w=[c[0]-b[0],c[1]-b[1]],lu=Math.hypot(u[0],u[1]),lw=Math.hypot(w[0],w[1]);
    u=[u[0]/lu,u[1]/lu];w=[w[0]/lw,w[1]/lw];var n1=[u[1],-u[0]],n2=[w[1],-w[0]],c0=[b[0]-u[0]*r-n1[0]*r,b[1]-u[1]*r-n1[1]*r],N=r>.3?fine*3:fine;
    for(k=0;k<=N;k++){var t=k/N*PI/2,q=[n1[0]*Math.cos(t)+n2[0]*Math.sin(t),n1[1]*Math.cos(t)+n2[1]*Math.sin(t)];m.push([c0[0]+q[0]*r,c0[1]+q[1]*r,q[0],q[1]])}}
  return m}
/* slab: flat faces, rounded edge all round */
function slab(v,z0,z1,b,fine){var Q=outline(v,fine||8),n=Q.length,V=[],I=[],rings=[],i,k,BN=fine&&fine<5?2:5;
  function face(z,sg){var c=V.length/6;V.push(0,0,z,0,0,sg);for(i=0;i<n;i++)V.push(Q[i][0]-Q[i][2]*b,Q[i][1]-Q[i][3]*b,z,0,0,sg);for(i=0;i<n;i++)I.push(c,c+1+i,c+1+(i+1)%n)}
  face(z0,-1);face(z1,1);
  for(k=0;k<=BN;k++){var a=k/BN*PI/2;rings.push([b*(1-Math.sin(a)),z0+b*(1-Math.cos(a)),Math.sin(a),-Math.cos(a)])}
  for(k=BN;k>=0;k--){a=k/BN*PI/2;rings.push([b*(1-Math.sin(a)),z1-b*(1-Math.cos(a)),Math.sin(a),Math.cos(a)])}
  var s=V.length/6;rings.forEach(function(r){for(i=0;i<n;i++){var p=Q[i];V.push(p[0]-p[2]*r[0],p[1]-p[3]*r[0],r[1],p[2]*r[2],p[3]*r[2],r[3])}});
  for(k=0;k<rings.length-1;k++)for(i=0;i<n;i++){var j=(i+1)%n,x=s+k*n+i,y=s+k*n+j;I.push(x,y,x+n,y,y+n,x+n)}
  var o={n:I.length,a:gl.createVertexArray(),front:z1-.0005};gl.bindVertexArray(o.a);gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(V),gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,3,gl.FLOAT,false,24,0);gl.enableVertexAttribArray(1);gl.vertexAttribPointer(1,3,gl.FLOAT,false,24,12);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(I),gl.STATIC_DRAW);return o}
/* the brand mark as an outline, flat on the left and round on the right */
function mark(w,h,r){return[[-w,-h,r],[w,-h,h*.985],[w,h,h*.985],[-w,h,r]]}

function texture(src,mip){var t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);
  if(src)gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,src);else gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array([6,6,9,255]));
  if(mip)gl.generateMipmap(gl.TEXTURE_2D);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,mip?gl.LINEAR_MIPMAP_LINEAR:gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  var e=gl.getExtension("EXT_texture_filter_anisotropic");if(e&&mip)gl.texParameterf(gl.TEXTURE_2D,e.TEXTURE_MAX_ANISOTROPY_EXT,8);return t}

/* films as textures: a still first, then a short light loop while that film is in view */
function film(p){var o={t:texture(),asp:16/9,p:p,want:0,last:-1},im=new Image();im.onload=function(){if(o.last<0&&gl){gl.bindTexture(gl.TEXTURE_2D,o.t);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,im);kick()}};im.src="videos/loops/"+p.f+".webp";return o}
function useFilm(o){o.want=performance.now();if(calm||slowNet)return;
  if(!o.v){var v=o.v=D.createElement("video");v.muted=true;v.loop=true;v.playsInline=true;v.setAttribute("playsinline","");v.preload="auto";v.src="videos/loops/"+o.p.f+".mp4"}
  if(o.v.paused&&!o.try){o.try=1;var r=o.v.play();if(r)r.catch(function(){}).then(function(){setTimeout(function(){o.try=0},400)})}
  if(o.v.readyState>=2&&o.v.currentTime!==o.last){o.last=o.v.currentTime;gl.bindTexture(gl.TEXTURE_2D,o.t);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,o.v)}
  busy=true}
function restFilms(now){G.films.forEach(function(o){if(o.v&&!o.v.paused&&now-o.want>250)o.v.pause()})}

/* ---------- the layers of one film, drawn on mark-shaped sheets (2.9 x 2) ---------- */
function sheet(bg,draw){var s=small?.75:1.15,c=D.createElement("canvas"),x=c.getContext("2d");c.width=1160*s;c.height=800*s;x.scale(s,s);x.fillStyle=bg;x.fillRect(0,0,1160,800);if("letterSpacing" in x)x.letterSpacing="-0.5px";draw(x);return texture(c,true)}
function T(x,s,X,Y,f,c,ls){x.font=f;x.fillStyle=c;if("letterSpacing" in x)x.letterSpacing=(ls||0)+"px";x.fillText(s,X,Y)}
var TI="'Inter Tight',Inter,sans-serif";
function dee(x,X,Y,w,h){x.beginPath();x.moveTo(X,Y);x.lineTo(X+w-h/2,Y);x.arc(X+w-h/2,Y+h/2,h/2,-PI/2,PI/2);x.lineTo(X,Y+h);x.closePath()}
function dScript(x){
  T(x,"Motion that converts.",84,150,"600 68px "+TI,"#000",-3);
  [["0:00","Black. One key is pressed."],["0:02","The words arrive, one at a time."],["0:05","They lock. The screen turns blue."],["0:08","“Converts.” stays on its own."],["0:10","Logo. Silence."]].forEach(function(r,i){var y=262+i*98;
    T(x,r[0],84,y,"500 36px Inter,sans-serif",BLUE,-1);T(x,r[1],196,y,"400 38px Inter,sans-serif","#16161a",-1)});
  x.strokeStyle=BLUE;x.lineWidth=5;x.lineCap="round";x.beginPath();x.moveTo(198,574);x.bezierCurveTo(290,584,360,566,400,576);x.stroke()}
function dBoard(x){x.lineCap=x.lineJoin="round";
  function fr(X,Y,i){x.fillStyle="#fff";x.strokeStyle="#101014";x.lineWidth=4;x.beginPath();x.rect(X,Y,400,232);x.fill();x.stroke();T(x,String(i),X+2,Y+276,"500 30px Inter,sans-serif","#55555c",0)}
  function ar(a,b,c,d){var t=Math.atan2(d-b,c-a);x.strokeStyle=BLUE;x.lineWidth=7;x.beginPath();x.moveTo(a,b);x.lineTo(c,d);x.moveTo(c-26*Math.cos(t-.6),d-26*Math.sin(t-.6));x.lineTo(c,d);x.lineTo(c-26*Math.cos(t+.6),d-26*Math.sin(t+.6));x.stroke()}
  fr(84,84,1);fr(536,84,2);fr(84,434,3);fr(536,434,4);
  x.strokeStyle="#101014";x.lineWidth=6;dee(x,236,152,104,84);x.stroke();ar(286,108,286,140);
  T(x,"Motion",566,196,"600 62px "+TI,"#101014",-3);x.globalAlpha=.3;T(x,"that",566,262,"600 62px "+TI,"#101014",-3);x.globalAlpha=1;ar(860,250,780,250);
  x.fillStyle=BLUE;x.globalAlpha=.16;x.fillRect(86,436,396,228);x.globalAlpha=1;T(x,"converts.",136,570,"600 82px "+TI,"#101014",-4);
  x.strokeStyle="#101014";x.lineWidth=6;dee(x,560,512,66,54);x.stroke();x.lineWidth=6;x.beginPath();x.moveTo(650,540);x.lineTo(820,540);x.stroke();ar(890,600,800,600)}
function dAnim(x){var i;x.strokeStyle="#1c1f28";x.lineWidth=2;for(i=1;i<15;i++){x.beginPath();x.moveTo(i*80,0);x.lineTo(i*80,800);x.moveTo(0,i*80);x.lineTo(1160,i*80);x.stroke()}
  x.lineJoin="round";x.font="600 168px "+TI;if("letterSpacing" in x)x.letterSpacing="-9px";x.strokeStyle="#fff";x.lineWidth=3;x.strokeText("Motion",80,226);x.fillStyle="#fff";x.fillText("converts.",80,392);
  x.strokeStyle=BLUE;x.lineWidth=3;x.strokeRect(68,262,690,162);x.fillStyle="#fff";[[68,262],[758,262],[68,424],[758,424]].forEach(function(p){x.fillRect(p[0]-8,p[1]-8,16,16);x.strokeRect(p[0]-8,p[1]-8,16,16)});
  /* speed curve with its two handles */
  x.strokeStyle=BLUE;x.lineWidth=8;x.beginPath();x.moveTo(84,730);x.bezierCurveTo(330,730,300,490,640,490);x.stroke();
  x.strokeStyle="#7d8494";x.lineWidth=3;x.beginPath();x.moveTo(84,730);x.lineTo(330,730);x.moveTo(640,490);x.lineTo(390,490);x.stroke();x.fillStyle="#fff";[[330,730],[390,490]].forEach(function(p){x.beginPath();x.arc(p[0],p[1],10,0,7);x.fill()});
  [[84,730],[640,490]].forEach(function(p){x.save();x.translate(p[0],p[1]);x.rotate(PI/4);x.fillRect(-13,-13,26,26);x.restore()});
  [[700,560,250,"#fff"],[760,622,190,BLUE],[700,684,140,"#3b4150"]].forEach(function(b){x.fillStyle=b[3];dee(x,b[0],b[1],b[2],38);x.fill()})}
function dSound(x){T(x,"Whoosh",84,140,"500 38px Inter,sans-serif","#fff",-1);T(x,"Key press",84,722,"500 38px Inter,sans-serif","#fff",-1);T(x,"Sub drop",600,722,"500 38px Inter,sans-serif","#fff",-1)}

/* the screen in "What we make": the same words, laid out again for every format */
var fmt=D.createElement("canvas"),fc=fmt.getContext("2d");
function drawFmt(asp,t){var h=asp>1?Math.round(720/asp):720,w=asp>1?720:Math.round(720*asp),k=1-ease(seg(asp,1.02,1.5)),x=fc;if(fmt.width!==w||fmt.height!==h){fmt.width=w;fmt.height=h}
  x.fillStyle="#000";x.fillRect(0,0,w,h);var s=calm?2.4:t%4.6,g=x.createRadialGradient(w*(.5+.3*Math.sin(t*.7)),h*1.12,0,w*.5,h*1.12,Math.max(w,h)*.85);g.addColorStop(0,"#2b9bff");g.addColorStop(.35,"#0a5fe0");g.addColorStop(1,"rgba(0,20,80,0)");x.globalAlpha=ease(seg(s,.2,1.4));x.fillStyle=g;x.fillRect(0,0,w,h);x.globalAlpha=1;
  var f=lerp(w*.158,w*.222,k),lh=f*.94,x0=w*.075;x.font="600 "+f+"px "+TI;if("letterSpacing" in x)x.letterSpacing=(-f*.055)+"px";x.fillStyle="#fff";x.textBaseline="alphabetic";
  var ww=x.measureText("Motion ").width,rows=lerp(2,3,k),y0=h/2-rows*lh/2+lh*.78,o=ease(seg(s,4,4.5));
  [["Motion",0,0,0],["that",ww*(1-k),k,1],["converts.",0,1+k,2]].forEach(function(r){var e=outc(seg(s,.15+r[3]*.22,.95+r[3]*.22)),y=y0+r[2]*lh;x.save();x.beginPath();x.rect(0,y-lh*.86,w,lh*1.12);x.clip();x.fillText(r[0],x0+r[1],y+lh*1.15*(1-e)-lh*1.15*o);x.restore()});
  gl.bindTexture(gl.TEXTURE_2D,G.tF);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,fmt)}

/* fields of small marks: one draw call each */
function field(shape,n){var o=slab(shape,0,1,.02,3);o.count=n;o.d=new Float32Array(n*4);o.b=gl.createBuffer();gl.bindVertexArray(o.a);gl.bindBuffer(gl.ARRAY_BUFFER,o.b);gl.bufferData(gl.ARRAY_BUFFER,o.d,gl.DYNAMIC_DRAW);gl.enableVertexAttribArray(2);gl.vertexAttribPointer(2,4,gl.FLOAT,false,16,0);gl.vertexAttribDivisor(2,1);return o}
function drawField(o,M,c,a,B){gl.uniformMatrix4fv(G.u.M,false,M);gl.uniform1f(G.u.K,2);gl.uniform3f(G.u.C,c[0],c[1],c[2]);gl.uniform1f(G.u.A,a);gl.uniform1f(G.u.B,B);gl.uniform1f(G.u.F,-99);gl.uniform2f(G.u.X,0,0);
  gl.bindVertexArray(o.a);gl.bindBuffer(gl.ARRAY_BUFFER,o.b);gl.bufferSubData(gl.ARRAY_BUFFER,0,o.d);gl.drawElementsInstanced(gl.TRIANGLES,o.n,gl.UNSIGNED_SHORT,0,o.count)}

var NX_=small?11:23,NZ_=small?11:11;
function initGL(){
  var c=$("gl");gl=c.getContext("webgl2",{antialias:true,alpha:true,premultipliedAlpha:true,powerPreference:"high-performance"});if(!gl){R.classList.add("no-gl");return}
  function sh(t,s){var h=gl.createShader(t);gl.shaderSource(h,s);gl.compileShader(h);if(!gl.getShaderParameter(h,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(h));return h}
  var p=gl.createProgram();gl.attachShader(p,sh(gl.VERTEX_SHADER,VS));gl.attachShader(p,sh(gl.FRAGMENT_SHADER,FS));gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw new Error("link");gl.useProgram(p);
  var u={};["M","P","X","C","K","A","B","F","U","S","Y","Z","T"].forEach(function(n){u[n]=gl.getUniformLocation(p,n)});
  gl.vertexAttrib4f(2,0,0,1,0);
  G={u:u,
    mark:slab(mark(1.45,1,.12),-.055,.055,.03,12),
    rect:slab([[-.3,-.3,.075],[.3,-.3,.075],[.3,.3,.075],[-.3,.3,.075]],-.05,.05,.018,8),
    blob:slab([[-1,-1,.4],[1,-1,.4],[1,1,.4],[-1,1,.4]],0,.001,.0005,8),
    bars:field(mark(.034,.05,.008),30),keys:field(mark(.19,.14,.02),NX_*NZ_)};
  gl.enable(gl.DEPTH_TEST);gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);gl.clearColor(0,0,0,0);
  G.films=P.map(film);G.tF=texture();G.sheets=[sheet("#fff",dScript),sheet("#eef1f6",dBoard),sheet("#07080c",dAnim),sheet("#0a2f86",dSound)];sizeGL();
  c.addEventListener("webglcontextlost",function(e){e.preventDefault();G=null;R.classList.remove("gl-on");R.classList.add("no-gl")});
}
function sizeGL(){if(!gl)return;dpr=Math.min(devicePixelRatio||1,small?1.75:2);var c=$("gl");cW=c.clientWidth;cH=c.clientHeight;c.width=Math.round(cW*dpr);c.height=Math.round(cH*dpr);gl.viewport(0,0,c.width,c.height);
  var f=1/Math.tan(FOV/2),n=.3,z=60;G.P=mul(new Float32Array([f*cH/cW,0,0,0,0,f,0,0,0,0,(z+n)/(n-z),-1,0,0,2*z*n/(n-z),0]),tr(0,0,-DIST));G.ppu=cH/(2*DIST*Math.tan(FOV/2));gl.uniformMatrix4fv(G.u.P,false,G.P)}
/* px on screen -> world, at depth 0 */
function wx(x){return(x-cW/2)/G.ppu}function wy(y){return(cH/2-y)/G.ppu}
var CB=[.004,.2,1],CK=[.02,.022,.028];
/* o: mesh, M, tex, tex aspect, half size, colour, alpha, brightness of the room, floor, light, extra corner push */
function draw(o,M,e){var u=G.u,h=e.h,x=e.x||[0,0];gl.uniformMatrix4fv(u.M,false,M);gl.uniform1f(u.K,e.k!=null?e.k:e.t?1:0);var c=e.c||CB;gl.uniform3f(u.C,c[0],c[1],c[2]);gl.uniform1f(u.A,e.a==null?1:e.a);gl.uniform1f(u.B,e.b||0);gl.uniform1f(u.F,e.floor==null?-99:e.floor);gl.uniform1f(u.U,e.l==null?1:e.l);gl.uniform2f(u.X,x[0],x[1]);
  if(e.t){var A=h[0]/h[1],r=e.asp||A;gl.uniform2f(u.Y,h[0],h[1]);gl.uniform2f(u.Z,o.front,0);gl.uniform2f(u.S,A<r?A/r:1,A<r?1:r/A);gl.bindTexture(gl.TEXTURE_2D,e.t)}
  gl.bindVertexArray(o.a);gl.vertexAttrib4f(2,0,0,1,0);gl.drawElements(gl.TRIANGLES,o.n,gl.UNSIGNED_SHORT,0)}
function clip(r,oy){var a=Math.max(0,r.top),b=Math.min(cH,r.bottom);gl.enable(gl.SCISSOR_TEST);gl.scissor(0,Math.round((cH-b)*dpr),Math.ceil(cW*dpr),Math.max(0,Math.round((b-a)*dpr)));gl.clear(gl.DEPTH_BUFFER_BIT)}

/* ---------- scenes ---------- */
var stage=$("stage"),work=$("work"),sound=$("sound"),svc=$("services"),foot=$("foot"),foot3=$("foot3"),hA=$("hA"),hB=$("hB"),heroB=$("heroB"),grab=$("grab"),lay=[].slice.call($("layers").children),ratio=$("ratio"),darks=[work,sound,foot];
var sm={},busy=false,mx=0,my=0,sx=0,sy_=0,raf=0,lastY=0,t0=0,intro=calm?1:0;
function prog(el){var r=el.getBoundingClientRect();return{r:r,p:cl(-r.top/(r.height-H)),on:r.top<H&&r.bottom>0,dy:r.top>0?r.top:Math.min(0,r.bottom-H)}}
/* smooth the wheel a little; touch scrolling is already smooth */
function soft(k,v){if(touch||calm||sm[k]==null){sm[k]=v;return v}var d=v-sm[k];if(Math.abs(d)<.0003)sm[k]=v;else{sm[k]+=d*.15;busy=true}return sm[k]}
addEventListener("pointermove",function(e){if(e.pointerType==="mouse"){mx=e.clientX/W-.5;my=e.clientY/H-.5;kick()}},{passive:true});

/* drag the mark to spin it, tap it to watch */
var spin={y:0,v:0,drag:0};
(function(){var x0=0,moved=0,l=0;
  grab.addEventListener("pointerdown",function(e){spin.drag=1;x0=l=e.clientX;moved=0;grab.setPointerCapture(e.pointerId);kick()});
  grab.addEventListener("pointermove",function(e){if(!spin.drag)return;var d=e.clientX-l;l=e.clientX;moved=Math.max(moved,Math.abs(e.clientX-x0));spin.y+=d*.009;spin.v=d*.009;kick()});
  function end(){spin.drag=0;kick()}grab.addEventListener("pointerup",end);grab.addEventListener("pointercancel",end);
  grab.addEventListener("click",function(e){if(moved<6||!e.detail)window.openVideo(P[0])})})();
function spinStep(){if(!spin.drag){spin.v*=.96;spin.y+=spin.v;var home=Math.round(spin.y/(2*PI))*2*PI;if(Math.abs(spin.v)<.02){spin.v+=(home-spin.y)*.006}if(Math.abs(spin.v)>.0004||Math.abs(home-spin.y)>.002)busy=true}else busy=true}

function pose(e){return mul(tr(wx(e.x),wy(e.y),e.z||0),mul(rot(e),sc(e.u/G.ppu,e.u/G.ppu,e.u/G.ppu)))}
function mix(a,b,t){var o={};for(var k in a)o[k]=lerp(a[k],b[k],t);return o}
var HM=[1.45,1];

function heroPose(){return small?{x:W*.5,y:H*(H<700?.455:.475),u:Math.min(W*.27,H*.17)}:{x:W*.7,y:H*.43,u:Math.min(W*.158,H*.285)}}
function sceneStage(S,t){
  var p=soft("s",S.p),apart=ease(seg(p,.08,.2)),join=ease(seg(p,.8,.88)),fly=ease(seg(p,.88,.985)),ex=apart*(1-join),idle=calm?0:1-seg(p,.02,.12),h=heroPose(),i;
  var away=ease(seg(p,.04,.16));
  hA.style.transform="translate3d("+(-away*(small?110:75))+"vw,0,0)";hB.style.transform="translate3d("+(away*(small?110:75))+"vw,0,0)";
  heroB.style.opacity=1-seg(p,.02,.07);heroB.style.visibility=p>.07?"hidden":"";
  grab.style.display=p>.05?"none":"";
  /* which layer is out: four stops between .2 and .8 */
  var q=(p-.2)/.15,show=[];
  lay.forEach(function(li,i){var a=ease(seg(q,i-.12,i+.24)),b=i===3?ease(seg(p,.785,.83)):ease(seg(q,i+.8,i+1.02)),v=a*(1-b);show[i]={a:a,b:b,v:v};li.style.opacity=ease(seg(v,.35,1));li.style.transform="translate3d(0,calc("+(small?"0px":"-50%")+" + "+((1-a)*46-b*46).toFixed(1)+"px),0)"});
  if(!G)return;
  spinStep();sx=lerp(sx,small?0:mx,.08);sy_=lerp(sy_,small?0:my,.08);if(Math.abs(sx-mx)>.002&&!small)busy=true;if(idle>0)busy=true;
  if(intro<1){if(!t0)t0=t;intro=cl((t-t0)/1.5);busy=true}var In=outc(intro);
  var hero={x:h.x,y:h.y+Math.sin(t*1.1)*6*idle,z:0,u:h.u*lerp(.7,1,In),rx:.2+sy_*.35*idle+Math.sin(t*.8)*.03*idle,ry:-.56+sx*.7*idle+Math.sin(t*.6)*.07*idle+spin.y*(1-apart)-(1-In)*2.4,rz:.07};
  var stack=small?{x:W*.54,y:H*.36,z:-.6,u:W*.2,rx:.42,ry:-.92,rz:.0}:{x:W*.72,y:H*.5,z:-1,u:Math.min(W*.135,H*.24),rx:.42,ry:-.95,rz:0};
  var out=small?{x:W*.5,y:H*.36,z:.4,u:Math.min(W*.27,H*.165),rx:.06,ry:-.2,rz:0}:{x:W*.645,y:H*.57,z:1,u:Math.min(W*.14,H*.25),rx:.1+sy_*.2,ry:-.3+sx*.4,rz:.0};
  var front={x:W*.5,y:H*.5,z:0,u:h.u*1.15,rx:0,ry:0,rz:0},g=mix(mix(hero,stack,apart),front,join);
  if(fly>0){var big=Math.max(W*.62,H*1.15);g.u=lerp(front.u,big,fly*fly);g.x=lerp(W*.5,W*.5+big*.12,fly)}
  g.y+=S.dy;out.y+=S.dy;
  clip(S.r);
  /* soft shadow on the white floor */
  var sh=(1-fly)*(1-fly)*In;if(sh>0){var fy=wy(g.y)-(1.55*g.u/G.ppu),w=g.u/G.ppu*(1.9+ex*.9);draw(G.blob,mul(tr(wx(g.x),fy,g.z||0),mul(rx(-PI/2+.16),sc(w,w*.42,1))),{k:3,a:sh*(.55+.45*apart)})}
  var gap=lerp(.115,.56,ex);
  /* back to front: script, storyboard, animation, sound, film */
  var out_=show.reduce(function(m,s){return Math.max(m,s.v)},0);
  for(i=0;i<5;i++){var zc=(i-2)*gap,m=mix(g,g,0),r=rot(g),s=g.u/G.ppu,k=i<4?ease(show[i].v):0;
    m.x+=r[8]*zc*s*G.ppu;m.y-=r[9]*zc*s*G.ppu;m.z=(g.z||0)+r[10]*zc*s;
    /* the rest of the stack steps back and to the right while one layer is out */
    var bk=ex*out_*(1-k);m.x+=bk*(small?W*.12:W*.13);m.y-=bk*(small?H*.12:H*.2);m.z-=bk*1.8;
    if(k>0){var to=i===3?mix(out,out,0):out;if(i===3){to.ry-=.42;to.rx+=.2}m=mix(m,to,k);m.y-=Math.sin(k*PI)*H*.1;m.z+=Math.sin(k*PI)*.8}
    var M=pose(m),tex=i<4?G.sheets[i]:G.films[0].t;
    draw(G.mark,M,{t:tex,h:HM,asp:i<4?1.45:16/9,b:1-fly,l:i<4?1:1-.99*ease(seg(fly,.55,1))});
    if(i===3&&ex>.02){var d=G.bars.d,j;for(j=0;j<30;j++){var e=Math.sin(j/29*PI),b=.1+1.15*e*Math.abs(Math.sin(j*1.7)*.6+Math.sin(j*.63+(calm?0:t*2.2))*.4);d[j*4]=-1.18+j*.083;d[j*4+1]=0;d[j*4+2]=Math.max(.03,b*ex*(.25+.75*k));d[j*4+3]=0}
      drawBars(M,ex)}}
  if(show[3].v>0&&!calm)busy=true;
  if(p<.2||p>.78)useFilm(G.films[0]);
  /* the area you can grab */
  if(p<=.05){var gw=h.u*2.7,gh=h.u*2;grab.style.cssText="left:"+(h.x-gw/2)+"px;top:"+(h.y-gh/2)+"px;width:"+gw+"px;height:"+gh+"px"}
}
/* sound bars stand up in tall columns on the sheet, so stack three marks per column */
function drawBars(M,ex){var y=[-.42,0,.42];y.forEach(function(v,i){var d=G.bars.d,j,keep=[];for(j=0;j<30;j++){keep.push(d[j*4+2]);d[j*4+1]=v*.5;if(i!==1)d[j*4+2]*=.55}drawField(G.bars,mul(M,tr(0,0,.05)),[.9,.93,1],1,1);for(j=0;j<30;j++)d[j*4+2]=keep[j]})}

var wAct=-1;
function sceneWork(S,t){var p=soft("w",S.p),f=p*(P.length-1),act=Math.round(f),i;
  /* rest a little on every film */
  var fr=f-Math.floor(f),pos=Math.floor(f)+ease(seg(fr,.22,.78));
  if(act!==wAct){wAct=act;wkA.forEach(function(a,i){a.classList.toggle("on",i===act)})}
  if(!G)return;
  var w=small?W*.88:Math.min(W*.6,H*.62*16/9),hw=w/2/G.ppu,hh=hw*9/16,Rr=small?hw*3.4:hw*3.3,st=small?.66:.68,cy=wy((small?H*.37:H*.415)+S.dy),floor=cy-hh-.1,enter=outc(seg(S.r.top,H,0));
  sx=lerp(sx,small?0:mx,.08);if(Math.abs(sx-mx)>.002&&!small)busy=true;
  clip(S.r);
  function one(i,flip){var a=(i-pos)*st;if(Math.abs(a)>1.5)return;var M=mul(tr(Math.sin(a)*Rr,0,(1-Math.cos(a))*Rr*.92-Math.min(1,Math.abs(a)/st)*.9),mul(ry(-a*1.05+(sx*.14)*(1-Math.min(1,Math.abs(a)))),tr(0,0,0)));
    M=mul(flip?mul(tr(0,2*floor-cy,0),sc(1,-1,1)):tr(0,cy,0),M);
    draw(G.rect,M,{t:G.films[i].t,h:[hw,hh],x:[hw-.3,hh-.3],asp:16/9,c:CK,floor:flip?floor:null,l:lerp(1,.4,Math.min(1,Math.abs(a)/st))*lerp(.2,1,enter)})}
  for(i=0;i<P.length;i++)one(i,true);gl.clear(gl.DEPTH_BUFFER_BIT);for(i=0;i<P.length;i++)one(i,false);
  if(Math.abs(act-pos)<.45)useFilm(G.films[act]);if(S.r.top<H*.5&&act+1<P.length&&fr>.12)useFilm(G.films[act+1]);
  grabW.style.cssText="left:"+(W-w)/2+"px;top:"+((small?H*.37:H*.415)-w*9/32)+"px;width:"+w+"px;height:"+w*9/16+"px";
}
var grabW=$("grabW");
/* click the screen to watch, drag it sideways to change film */
(function(){var x0=0,on=0,y0=0;grabW.addEventListener("pointerdown",function(e){on=1;x0=e.clientX;y0=scrollY});
  addEventListener("pointerup",function(e){if(!on)return;on=0;var d=e.clientX-x0;if(Math.abs(d)>40)goWork(wAct+(d<0?1:-1))});
  grabW.addEventListener("click",function(e){if(Math.abs(e.clientX-x0)<8)window.openVideo(P[Math.max(0,wAct)])})})();
function goWork(i){i=cl(i,0,P.length-1);var r=work.getBoundingClientRect();scrollTo({top:scrollY+r.top+i/(P.length-1)*(r.height-H),behavior:calm?"auto":"smooth"})}
wkA.forEach(function(a,i){a.addEventListener("focus",function(){if(i!==wAct&&a.matches(":focus-visible"))goWork(i)})});

/* sound */
var au=$("sample"),play=$("play"),playT=$("playT"),an=null,buf=null,ac=null,lv=[],pulse=[];
play.addEventListener("click",function(){
  if(!au.paused){au.pause();return}
  if(!ac){try{ac=new (window.AudioContext||window.webkitAudioContext)();var s=ac.createMediaElementSource(au);an=ac.createAnalyser();an.fftSize=512;an.smoothingTimeConstant=.72;buf=new Uint8Array(an.frequencyBinCount);s.connect(an);an.connect(ac.destination)}catch(e){an=null}}
  if(ac&&ac.state==="suspended")ac.resume();
  au.play().then(function(){if(window.nxTrack)nxTrack("sound_sample_play")}).catch(function(){st()});st()});
function st(){var on=!au.paused;play.classList.toggle("on",on);play.setAttribute("aria-label",on?"Pause the sound sample":"Play the sound sample");if(!on)playT.textContent="Hear the difference";kick()}
["play","pause","ended"].forEach(function(n){au.addEventListener(n,st)});
function sceneSound(S,t){var on=!au.paused,z,x,d;if(on){var s=Math.floor(au.currentTime);playT.textContent=Math.floor(s/60)+":"+("0"+s%60).slice(-2)}
  if(!G)return;
  if(on&&an)an.getByteFrequencyData(buf);
  /* the newest sound is the front row; older sound travels back, row by row */
  var row=[];for(x=0;x<NX_;x++){var c=Math.abs(x-(NX_-1)/2)/((NX_-1)/2),v=on?(an?Math.pow(buf[Math.floor(2+c*c*110)]/255,1.7):.3+.3*Math.sin(t*6+x)):0;row.push(v)}
  if(on||pulse.length){if(!pulse.t||t-pulse.t>.045){pulse.t=t;pulse.unshift(row);if(pulse.length>NZ_*2)pulse.pop();if(!on&&pulse.every(function(r){return r.every(function(v){return v<.01})}))pulse.length=0}}
  var px=.47,pz=.42;d=G.keys.d;
  for(z=0;z<NZ_;z++)for(x=0;x<NX_;x++){var i=z*NX_+x,r=pulse[z*2]||pulse[z],v2=r?r[x]:0,tg=.1+(calm?.08:.09*(1+Math.sin(t*1.3+x*.42-z*.5)))+v2*(small?1.3:1.15)*(1-z/NZ_*.55);
    lv[i]=lerp(lv[i]||.05,tg,.3);d[i*4]=(x-(NX_-1)/2)*px;d[i*4+1]=z*pz;d[i*4+2]=lv[i];d[i*4+3]=cl(v2*1.5)}
  clip(S.r);var en=outc(cl((H-S.r.top)/H));
  var M=mul(tr(0,-S.dy/G.ppu-(small?1.15:1.5),small?-1.2:-.6),mul(rx(-PI/2+.42),tr(0,0,-1+en)));
  drawField(G.keys,M,[.74,.78,.88],1,0);if(!calm)busy=true}

/* services */
var FM=[[16/9,"16:9","Websites and YouTube"],[1,"1:1","Feeds and paid ads"],[4/5,"4:5","Instagram and LinkedIn feeds"],[9/16,"9:16","Reels, TikTok and Stories"]],sAct=-1;
function sceneSvc(S,t){var p=soft("v",S.p),f=p*3.999,a=Math.min(3,Math.floor(f)),q=cl(f-.5,0,3),i=Math.min(2,Math.floor(q)),k=ease(seg(q-i,.25,.75)),asp=lerp(FM[i][0],FM[i+1][0],k);
  if(a!==sAct){sAct=a;svcLi.forEach(function(l,j){l.classList.toggle("on",j===a)});ratio.firstElementChild.textContent=FM[a][1];ratio.lastElementChild.textContent=FM[a][2]}
  if(!G)return;
  sx=lerp(sx,small?0:mx,.08);sy_=lerp(sy_,small?0:my,.08);
  var area=small?W*H*.13:Math.min(W*W*.115,H*H*.29),h=Math.sqrt(area/asp),w=h*asp,mxh=H*(small?.4:.74);if(h>mxh){w*=mxh/h;h=mxh}var mw=small?W*.8:W*.47;if(w>mw){h*=mw/w;w=mw}
  var hw=w/2/G.ppu,hh=h/2/G.ppu,x=small?W*.5:W*.73,y=small?H*.36:H*.48,idle=calm?0:1;drawFmt(asp,t);
  clip(S.r);y+=S.dy;draw(G.blob,mul(tr(wx(x),wy(y)-hh-.32,-.3),mul(rx(-PI/2+.16),sc(hw*1.5,.5,1))),{k:3,a:.9});
  var turn=Math.sin((q-i>.25&&q-i<.75?(q-i-.25)*2:0)*PI);
  draw(G.rect,mul(tr(wx(x),wy(y)+Math.sin(t)*.02*idle,0),rot({rx:.07+sy_*.25,ry:-.42+sx*.5+turn*.75+Math.sin(t*.5)*.06*idle,rz:.02})),{t:G.tF,h:[hw,hh],x:[hw-.3,hh-.3],b:1});if(!calm)busy=true}

function sceneFoot(F,t){if(!G)return;var r=foot3.getBoundingClientRect();if(r.top>H||r.bottom<0)return;var g=cl((H-r.top)/(H*.9)),u=Math.min(r.height*.33,W*.24);
  clip(F);sx=lerp(sx,small?0:mx,.08);var e={x:W/2,y:r.top+r.height*.5,u:u,rx:.16,ry:lerp(-2.6,-.42,outc(g))+sx*.7+(calm?0:Math.sin(t*.7)*.1),rz:.05},i,q=rot(e),s=u/G.ppu;
  for(i=0;i<5;i++){var z=(i-2)*.115,m=mix(e,e,0);m.x+=q[8]*z*u;m.y-=q[9]*z*u;m.z=q[10]*z*s;draw(G.mark,pose(m),{t:i===4?G.films[4].t:G.sheets[i],h:HM,asp:i===4?16/9:1.45,b:.12})}
  useFilm(G.films[4]);if(!calm)busy=true}

function frame(now){raf=0;busy=false;var t=now/1000,S=prog(stage),Wk=prog(work),So=prog(sound),V=prog(svc),F=foot.getBoundingClientRect();
  if(G){gl.disable(gl.SCISSOR_TEST);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT)}
  if(S.on)sceneStage(S,t);if(Wk.on)sceneWork(Wk,t);if(So.on)sceneSound(So,t);if(V.on)sceneSvc(V,t);if(F.top<H)sceneFoot(F,t);
  if(!So.on&&!au.paused)au.pause();
  if(G){restFilms(now);if(!R.classList.contains("gl-on"))R.classList.add("gl-on")}
  var fly=S.on&&S.p>.955;top.classList.toggle("dark",menu.classList.contains("open")||fly||darks.some(function(s){var r=s.getBoundingClientRect();return r.top<40&&r.bottom>40}));
  R.classList.toggle("at-hero",S.on&&S.p<.06);R.classList.toggle("in-3d",S.on||Wk.on||So.on||V.on);
  /* the bar steps aside while you scroll down and returns as soon as you scroll up */
  var y=scrollY;if(Math.abs(y-lastY)>6||y<H){top.classList.toggle("away",y>lastY&&y>H*.9);lastY=y}
  if(busy&&!D.hidden&&!R.classList.contains("modal-on"))kick()}
function kick(){if(!raf)raf=requestAnimationFrame(frame)}
new MutationObserver(kick).observe(R,{attributes:true,attributeFilter:["class"]});
function size(){W=innerWidth;H=stage.querySelector(".pin").offsetHeight;small=W<=900;if(G)sizeGL();kick()}
var lastW=W;addEventListener("resize",function(){if(touch&&innerWidth===lastW)return;lastW=innerWidth;size()});
addEventListener("scroll",kick,{passive:true});D.addEventListener("visibilitychange",kick);
size();if(D.fonts)D.fonts.ready.then(size);
/* the 3D starts as soon as the page and its fonts are in */
Promise.all(D.fonts?["600 60px 'Inter Tight'","400 38px Inter","500 36px Inter"].map(function(f){return D.fonts.load(f)}):[]).catch(function(){}).then(function(){try{initGL()}catch(e){G=null;R.classList.add("no-gl");console.warn(e)}kick()});
if(/^(localhost|127)/.test(location.hostname))window.__h={stop:function(){kick=function(){};cancelAnimationFrame(raf);raf=0;intro=1},at:function(t){sm={};frame(t)}};
})();
