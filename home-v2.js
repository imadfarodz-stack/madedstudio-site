/* Homepage. One scroll loop. Drawings are 2D canvas; the only 3D is CSS perspective on the film screens. */
(function(){
"use strict";
var D=document,R=D.documentElement,$=function(i){return D.getElementById(i)};
var calm=matchMedia("(prefers-reduced-motion: reduce)").matches,touch=matchMedia("(hover: none)").matches;
var net=navigator.connection,slowNet=!!(net&&(net.saveData||/(^|-)(2g|3g)$/.test(net.effectiveType||"")));
var BLUE="#0a84ff",INK="#000",PI=Math.PI,TI="'Inter Tight',Inter,sans-serif";
function cl(x,a,b){return x<(a=a||0)?a:x>(b=b==null?1:b)?b:x}
function lerp(a,b,t){return a+(b-a)*t}
function seg(p,a,b){return cl((p-a)/(b-a))}
function ease(t){return t*t*(3-2*t)}
function outc(t){return 1-Math.pow(1-t,3)}
function back(t){t=cl(t);return 1+2.4*Math.pow(t-1,3)+1.4*Math.pow(t-1,2)}
var W=innerWidth,H=innerHeight,small=W<=900,dpr=1;

/* the films: same list as home-classic.html */
var P=[
 {full:"Binance product launch",k:"Product launch film",f:"binance",yt:"https://www.youtube.com/watch?v=siYGsG7hyM8"},
 {full:"Gemini AI integration",k:"SaaS motion design",f:"gemini",yt:"https://www.youtube.com/watch?v=TGOlhSHScu0"},
 {full:"addx studio launch campaign",k:"Launch campaign",f:"addx",yt:""},
 {full:"Web3 AI platform launch",k:"Launch film",f:"project4",yt:"https://youtu.be/DqqNMYOyTHQ"},
 {full:"Claude AI product launch",k:"SaaS launch film",f:"project5",yt:"https://youtu.be/6P8sesXsebE"}
];
P.forEach(function(p){p.vid="videos/"+p.f+".mp4"});
$("wk").innerHTML=P.map(function(p,i){return '<a href="'+(p.yt||p.vid)+'" data-i="'+i+'" aria-label="Watch '+p.full+'"><span><small>'+p.k+'</small><b>'+p.full.split(" ").map(function(w,n){return '<span><i style="--n:'+n+'">'+w+'</i></span>'}).join(" ")+'</b></span><span class="btn">Watch with sound</span></a>'}).join("");
$("room").innerHTML=P.map(function(p,i){return '<button class="scr" type="button" tabindex="-1" aria-hidden="true" data-i="'+i+'"><img src="videos/loops/'+p.f+'.webp" alt=""'+(i?' loading="lazy"':'')+'></button>'}).join("");
var wkA=[].slice.call($("wk").children),scr=[].slice.call($("room").children),stage=$("stage");
stage.addEventListener("click",function(e){var a=e.target.closest("[data-i]");if(!a||e.metaKey||e.ctrlKey||e.shiftKey)return;e.preventDefault();var i=+a.dataset.i;if(a.classList.contains("scr")&&act>=0&&i!==act)goFilm(i);else window.openVideo(P[i])});
function useFilm(i,on){var s=scr[i],v=s._v;if(!on){if(v&&!v.paused)v.pause();return}
  if(calm||slowNet)return;
  if(!v){v=s._v=D.createElement("video");v.muted=true;v.loop=true;v.playsInline=true;v.setAttribute("playsinline","");v.src="videos/loops/"+P[i].f+".mp4";v.addEventListener("playing",function(){s.classList.add("live")});s.appendChild(v)}
  if(v.paused&&!s._t){s._t=1;var r=v.play();if(r)r.catch(function(){}).then(function(){setTimeout(function(){s._t=0},400)})}}

/* services: the open row shows its text */
var svcLi=[].slice.call($("svcL").children);
svcLi.forEach(function(li){var x=D.createElement("div"),y=D.createElement("div");x.className="x";y.append(li.querySelector("p"),li.querySelector("small"));x.append(y);li.append(x)});

/* menu */
var top=$("top"),menu=$("menu"),burger=$("burger");
function setMenu(o){menu.classList.toggle("open",o);top.classList.toggle("open",o);menu.inert=!o;burger.setAttribute("aria-expanded",o);D.body.style.overflow=o?"hidden":"";kick()}
burger.onclick=function(){setMenu(!menu.classList.contains("open"))};
menu.addEventListener("click",function(e){if(e.target.closest("a"))setMenu(false)});
addEventListener("keydown",function(e){if(e.key==="Escape"&&menu.classList.contains("open")){setMenu(false);burger.focus()}});

/* ---------- scroll helpers ---------- */
var sm={},busy=false,raf=0,lastY=0,mx=0,my=0,sx=0,sy=0;
function prog(el){var r=el.getBoundingClientRect();return{r:r,p:cl(-r.top/(r.height-H)),on:r.top<H&&r.bottom>0}}
function soft(k,v){if(touch||calm||sm[k]==null){sm[k]=v;return v}var d=v-sm[k];if(Math.abs(d)<.0003)sm[k]=v;else{sm[k]+=d*.15;busy=true}return sm[k]}
addEventListener("pointermove",function(e){if(e.pointerType==="mouse"){mx=e.clientX/W-.5;my=e.clientY/H-.5;kick()}},{passive:true});

/* ---------- 1. the opening ---------- */
var h1=$("h1"),lines=[].slice.call(h1.querySelectorAll(".l")),ghosts=[],mv=$("mv"),sel=mv.querySelector(".sel"),heroB=$("heroB"),night=$("night"),t0=0,act=-1,F0=160,mvW=0,A={},B={};
(function(){for(var i=0;i<4;i++){var g=D.createElement("span");g.className="move";g.textContent="move.";g.style.webkitTextStrokeColor=["#d3e7ff","#a9d1ff","#74b6ff","#3d9bff"][i];$("ghosts").appendChild(g);ghosts.push(g)}})();
/* the word travels along this curve and leaves its earlier frames behind */
function path(t){var u=1-t,cx=lerp(A.x,B.x,.45),cy=Math.max(A.y,B.y)+F0*(small?.1:.32);return{x:u*u*A.x+2*u*t*cx+t*t*B.x,y:u*u*A.y+2*u*t*cy+t*t*B.y}}
function layout(){F0=parseFloat(getComputedStyle(h1).fontSize);var r=h1.getBoundingClientRect(),pin=stage.firstElementChild.getBoundingClientRect(),y=r.top-pin.top,x=r.left;
  stage.style.setProperty("--mf",F0+"px");mvW=mv.offsetWidth;
  A={x:x,y:y+F0*(small?1.76:1.84)};B={x:W-mvW-Math.max(small?26:46,W*.035),y:A.y+(small?F0*.62:F0*.02)};
  var w=cardW();scr.forEach(function(s){s.style.width=w+"px";s.style.height=w*9/16+"px"})}
function cardW(){return small?W*.88:Math.min(W*.62,H*.66*16/9)}
function put(s,x,y,k,rx,ry,rz,z,r){var w=s.offsetWidth,h=w*9/16;s.style.transform="translate3d("+(x-w/2).toFixed(1)+"px,"+(y-h/2).toFixed(1)+"px,"+z.toFixed(1)+"px) rotateZ("+rz.toFixed(2)+"deg) rotateX("+rx.toFixed(2)+"deg) rotateY("+ry.toFixed(2)+"deg) scale("+k.toFixed(4)+")";s.style.borderRadius=(r/k).toFixed(1)+"px"}
function sceneStage(S,t){var p=soft("s",S.p),w=cardW(),grow=ease(seg(p,.03,.15)),shrink=ease(seg(p,.19,.29)),f=seg(p,.29,.97)*(P.length-1),fl=Math.floor(f),pos=fl+ease(seg(f-fl,.24,.76)),i,q;
  if(!t0)t0=t;var go=calm?1:seg(t,t0+.35,t0+1.75),e=go<1?ease(go):1;if(go<1)busy=true;
  /* words */
  lines.forEach(function(l,i){var a=calm?1:outc(seg(t,t0+.05+i*.09,t0+.75+i*.09));l.style.transform="translate3d("+(-grow*(small?120:70)*(1+i*.25)).toFixed(2)+"vw,"+((1-a)*40).toFixed(1)+"px,0)";l.style.opacity=a});
  q=path(e);var off=grow*W*.9;mv.style.transform="translate3d("+(q.x+off).toFixed(1)+"px,"+q.y.toFixed(1)+"px,0)";mv.style.visibility=p>.16?"hidden":"";
  ghosts.forEach(function(g,i){var k=i/4,c=path(k*.94),v=seg(e,k+.02,k+.12)*(1-seg(p,.01,.08));g.style.transform="translate3d("+(c.x+grow*W*.9*(i+1)/6).toFixed(1)+"px,"+c.y.toFixed(1)+"px,0)";g.style.opacity=v.toFixed(3)});
  sel.classList.toggle("on",p<.04);
  heroB.style.opacity=1-seg(p,.02,.07);heroB.style.visibility=p>.07?"hidden":"";
  night.style.opacity=seg(p,.13,.15);
  sx=lerp(sx,small?0:mx,.09);sy=lerp(sy,small?0:my,.09);if(!small&&(Math.abs(sx-mx)>.002||Math.abs(sy-my)>.002))busy=true;
  /* the first film: tilted in the opening, fills the page, then takes its place in the row */
  var hx=small?W*.5:W*.77,hy=small?hyS:H*.32,hk=small?scrK:Math.min(W*.35,H*.6)/w,full=Math.max(W/w,H/(w*9/16))*1.01,cy=small?H*.37:H*.42,inn=calm?1:outc(seg(t,t0+.2,t0+1.3)),bob=calm?0:Math.sin(t*1.1)*5*(1-grow);
  if(inn<1||(!calm&&p<.15))busy=true;
  scr.forEach(function(s,i){var u=i-pos;
    if(i===0&&shrink<1){var x=lerp(hx,W/2,grow),y=lerp(hy+bob+(1-inn)*90,H/2,grow),k=lerp(hk*lerp(.86,1,inn),full,grow);x=lerp(x,W/2,shrink);y=lerp(y,cy,shrink);k=lerp(k,1,shrink);
      put(s,x,y,k,(9-sy*12)*(1-grow),(-20+sx*18)*(1-grow)-(1-inn)*30,2.5*(1-grow),0,lerp(lerp(18,0,grow),18,shrink));s.style.opacity=inn;s.style.visibility="";s.style.zIndex=20;s.style.setProperty("--sh",0);return}
    var a=Math.abs(u);if(a>1.7||shrink<.02){s.style.visibility="hidden";return}s.style.visibility="";s.style.opacity=1;s.style.zIndex=10-Math.round(a*2);
    put(s,W/2+u*w*(small?1.02:.93)+(1-shrink)*W*.5*(u>0?1:0),cy,1,0,-cl(u,-1,1)*42+sx*6*(1-Math.min(1,a)),0,-Math.min(1,a)*w*.22,18);s.style.setProperty("--sh",(Math.min(1,a)*.45).toFixed(3))});
  var n=shrink>.7?Math.round(pos):-1;if(n!==act){act=n;wkA.forEach(function(a,i){a.classList.toggle("on",i===act)})}
  /* every film on screen keeps playing while you scroll; the next one starts before it comes into view */
  scr.forEach(function(s,i){useFilm(i,p<.04?i===0:Math.abs(i-pos)<2.1)})}
var hyS=0;
function goFilm(i,now){i=cl(i,0,P.length-1);var r=stage.getBoundingClientRect();scrollTo({top:scrollY+r.top+(.29+.68*i/(P.length-1))*(r.height-H),behavior:calm||now?"auto":"smooth"})}
D.addEventListener("click",function(e){var a=e.target.closest('a[href="#work"]');if(a){e.preventDefault();goFilm(0)}});
wkA.forEach(function(a,i){a.addEventListener("focus",function(){if(i!==act&&a.matches(":focus-visible"))goFilm(i)})});

/* ---------- drawing helpers ---------- */
function T(x,s,X,Y,f,c,ls,al){x.font=f;x.fillStyle=c;x.textAlign=al||"left";if("letterSpacing" in x)x.letterSpacing=(ls||0)+"px";x.fillText(s,X,Y)}
function rr(x,X,Y,w,h,r){x.beginPath();if(x.roundRect)x.roundRect(X,Y,w,h,r);else x.rect(X,Y,w,h)}
function arrow(x,X,Y,s,press,fill,line){x.save();x.translate(X,Y);x.scale(s*(1-press*.14),s*(1-press*.14));x.beginPath();x.moveTo(0,0);x.lineTo(0,84);x.lineTo(20,66);x.lineTo(34,98);x.lineTo(51,90);x.lineTo(37,60);x.lineTo(64,58);x.closePath();x.fillStyle=fill||"#fff";x.lineJoin="round";x.lineWidth=7;x.strokeStyle=line||"#000";x.stroke();if(fill!=="none")x.fill();x.restore()}
function fit(c,w,h){var a=Math.round(w*dpr),b=Math.round(h*dpr);if(c.width!==a||c.height!==b){c.width=a;c.height=b}}

/* ---------- 2. one frame, four stages of the same shot ---------- */
var make=$("make"),mc=$("mk"),mg=mc.getContext("2d"),lay=[].slice.call($("layers").children),LOOP=4.4;
function shot(t){var s=t%LOOP,mv=ease(seg(s,.25,1.15)),press=seg(s,1.15,1.25)*(1-seg(s,1.3,1.45)),on=back(seg(s,1.28,1.75)),fill=outc(seg(s,1.3,2.1)),up=ease(seg(s,1.8,2.4)),say=outc(seg(s,2.05,2.7)),end=ease(seg(s,4.05,4.4)),leave=ease(seg(s,1.7,2.5));
  return{s:s,cx:lerp(lerp(1380,890,mv),1500,leave),cy:lerp(lerp(860,470,mv)-Math.sin(mv*PI)*60,1000,leave),press:press,on:on*(1-end),fill:fill*(1-end),up:up*(1-end),say:say*(1-end)}}
function sScript(x,q){x.fillStyle="#fff";x.fillRect(0,0,1600,900);
  var L=[["0:00","A dark screen. One switch."],["0:01","A cursor comes in and taps it."],["0:02","Blue fills the frame."],["0:03","“And you’re live.”"]],n=Math.floor(q*118),i,c;
  for(i=0;i<4;i++){var y=226+i*166;if(n<=0)break;T(x,L[i][0],120,y,"500 62px Inter,sans-serif",BLUE,-2);c=L[i][1].slice(0,n);T(x,c,330,y,"500 72px "+TI,"#0b0b0d",-2);if(n<L[i][1].length||i===3){x.fillStyle=BLUE;x.fillRect(338+x.measureText(c).width,y-60,6,76)}n-=L[i][1].length}}
function rough(x,fn,k){for(var j=0;j<2;j++){x.save();x.translate(Math.sin(k*7+j*3)*3,Math.cos(k*5+j*4)*3);x.rotate(Math.sin(k*3+j*5)*.0035);fn();x.stroke();x.restore()}}
function sBoard(x,t){var k=calm?1:Math.floor(t*6);x.fillStyle="#f4f1ea";x.fillRect(0,0,1600,900);x.lineCap=x.lineJoin="round";x.strokeStyle="#1b1b1f";x.lineWidth=6;
  rough(x,function(){rr(x,520,310,560,280,140)},k);rough(x,function(){x.beginPath();x.arc(660,450,106,0,7)},k+1);x.globalAlpha=.4;x.lineWidth=5;x.setLineDash([16,18]);rough(x,function(){x.beginPath();x.arc(940,450,106,0,7)},k+2);x.setLineDash([]);x.globalAlpha=1;
  x.strokeStyle=BLUE;x.lineWidth=8;rough(x,function(){x.beginPath();x.moveTo(1390,820);x.quadraticCurveTo(1250,560,1010,540);x.moveTo(1052,512);x.lineTo(1008,540);x.lineTo(1050,574)},k+3);
  rough(x,function(){x.beginPath();x.moveTo(690,250);x.lineTo(910,250);x.moveTo(876,222);x.lineTo(912,250);x.lineTo(876,278)},k+4);
  x.strokeStyle="#1b1b1f";x.lineWidth=5;arrow(x,1392,790,1.15,0,"#f4f1ea","#1b1b1f");
  T(x,"slides on",800,192,"500 50px "+TI,BLUE,-1,"center");T(x,"tap",1300,560,"500 50px "+TI,BLUE,-1);T(x,"then blue fills everything",120,810,"500 50px "+TI,BLUE,-1);
  x.strokeStyle="#1b1b1f";x.lineWidth=4;x.globalAlpha=.55;[0,1,2,3,4,5,6,7].forEach(function(i){var a=i/8*2*PI+.2;x.beginPath();x.moveTo(800+Math.cos(a)*400,450+Math.sin(a)*235);x.lineTo(800+Math.cos(a)*470,450+Math.sin(a)*285);x.stroke()});x.globalAlpha=1}
function sFilm(x,s){x.fillStyle="#08080a";x.fillRect(0,0,1600,900);var y=450-s.up*110;
  if(s.fill>0){x.fillStyle=BLUE;x.beginPath();x.arc(940,y,s.fill*1250,0,7);x.fill()}
  x.save();x.translate(800,y);x.scale(1-s.up*.18,1-s.up*.18);x.fillStyle=s.fill>.05?"#fff":"#26262b";rr(x,-280,-140,560,280,140);x.fill();x.fillStyle=s.fill>.05?BLUE:"#fff";x.beginPath();x.arc(-140+s.on*280,0,106,0,7);x.fill();x.restore();
  if(s.say>0){x.save();x.beginPath();x.rect(0,590,1600,190);x.clip();T(x,"And you’re live.",800,732+(1-s.say)*170,"600 150px "+TI,"#fff",-8,"center");x.restore()}
  arrow(x,s.cx,s.cy,1.25,s.press)}
function sTools(x,s){x.strokeStyle=s.fill>.5?"#fff":BLUE;x.lineWidth=4;x.setLineDash([12,12]);x.beginPath();x.moveTo(1380,860);x.quadraticCurveTo(1190,560,890,470);x.stroke();x.setLineDash([]);
  var y=450-s.up*110,k=1-s.up*.18,a=800-300*k,b=y-160*k,w=600*k,h=320*k;x.strokeRect(a,b,w,h);x.fillStyle="#fff";[[a,b],[a+w,b],[a,b+h],[a+w,b+h]].forEach(function(p){x.fillRect(p[0]-10,p[1]-10,20,20);x.strokeRect(p[0]-10,p[1]-10,20,20)});
  [[1380,860],[890,470]].forEach(function(p){x.save();x.translate(p[0],p[1]);x.rotate(PI/4);x.fillRect(-13,-13,26,26);x.strokeRect(-13,-13,26,26);x.restore()})}
function sceneMake(S,t){var p=soft("m",S.p),f=p*4.25-.1,x=mg,w=mc.clientWidth,h=mc.clientHeight,i,wipe=[0,1,2,3].map(function(i){return i?ease(seg(f,i-.22,i+.2)):1}),s=shot(calm?3:t);
  lay.forEach(function(li,i){var a=i?seg(f,i-.02,i+.2):1,b=i<3?seg(f,i+.8,i+.98):0;li.style.opacity=(a*(1-b)).toFixed(3);li.style.transform="translate3d(0,calc("+(small?"0px":"-50%")+" + "+((1-ease(a))*40-ease(b)*40).toFixed(1)+"px),0)"});
  fit(mc,w,h);var k=Math.min(mc.width/1600,mc.height/1180);x.setTransform(k,0,0,k,(mc.width-1600*k)/2,0);x.clearRect(-400,0,2400,1180);x.textBaseline="alphabetic";
  x.save();rr(x,2,2,1596,896,34);x.clip();
  var top=0;for(i=0;i<4;i++)if(wipe[i]>=1)top=i;
  function paint(i){if(i===0)sScript(x,calm?1:seg(f,-.1,.55));else if(i===1)sBoard(x,t);else{sFilm(x,s);if(i===2)sTools(x,s)}}
  paint(top);if(top<3&&wipe[top+1]>0){var X=1600*wipe[top+1];x.save();x.beginPath();x.rect(0,0,X,900);x.clip();paint(top+1);x.restore();x.fillStyle=BLUE;x.fillRect(X-4,0,8,900)}
  x.restore();x.strokeStyle="#d9d9de";x.lineWidth=3;rr(x,2,2,1596,896,34);x.stroke();
  /* the timeline under the frame fills up as the film gets made */
  var hx=1600*s.s/LOOP;x.fillStyle="#b9b9c1";for(i=0;i<=44;i++)x.fillRect(i*1600/44-1.5,934,3,i%10?12:24);
  var a3=wipe[2],a4=wipe[3];
  function clipR(X,Y,W0,c){x.fillStyle=c;rr(x,X,Y,Math.max(0,W0),58,12);x.fill()}
  x.save();x.beginPath();x.rect(0,930,1600*a3,250);x.clip();clipR(0,974,470,"#0b0b0d");clipR(480,974,1120,BLUE);clipR(720,1042,740,"#c9dcf7");
  T(x,"Switch",24,1014,"600 30px Inter,sans-serif","#fff",-.5);T(x,"Blue",504,1014,"600 30px Inter,sans-serif","#fff",-.5);T(x,"Title",744,1082,"600 30px Inter,sans-serif","#0b0b0d",-.5);x.restore();
  if(a4>0){x.fillStyle="#0b0b0d";for(i=0;i<160;i++){var X2=i*10,u=X2/1600*LOOP,v=(Math.exp(-Math.abs(u-1.3)*16)*1+Math.exp(-Math.pow((u-1.8)*2.4,2))*.75+Math.exp(-Math.pow((u-2.9)*1,2))*.4)*(.55+.45*Math.abs(Math.sin(i*2.3)))+.05,bh=66*Math.min(1,v)*seg(a4,i/160*.6,i/160*.6+.4);x.fillStyle=X2<hx?BLUE:"#0b0b0d";x.fillRect(X2,1144-bh/2,6,bh)}}
  if(a3>.5){x.fillStyle="#ff453a";x.fillRect(hx-2.5,930,5,248);x.beginPath();x.moveTo(hx-14,926);x.lineTo(hx+14,926);x.lineTo(hx,950);x.fill()}
  if(!calm)busy=true}

/* ---------- 3. sound: the real waveform of the sample ---------- */
var PK=[10,25,36,32,23,26,39,33,28,30,52,53,36,27,64,53,56,71,65,65,56,42,37,47,49,51,54,37,45,55,46,36,44,36,37,28,42,34,43,43,34,38,47,50,42,46,43,44,35,41,40,46,49,50,48,45,43,51,49,42,35,35,55,54,51,47,64,79,78,68,72,73,61,71,70,81,94,83,71,59,44,61,79,78,98,100,79,68,71,77,79,79,78,96,90,64,61,76,77,74,68,88,97,88,74,71,74,68,75,72,90,92,74,67,53,45,73,73,78,99,92,71,70,68,67,74,66,85,96,80,61,53,40,45,54,48,59,48,41,40,31,24,23,22,25,31,26,14,18,15,15,15,16,16,18,21,16,11,11,16,14,11,14,8,12,7,10,10,8,7,7,7,6,6,5,5,5,5,4,2,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0];
var sound=$("sound"),wc=$("wave"),wg=wc.getContext("2d"),au=$("sample"),play=$("play"),playT=$("playT"),lift=0,an=null,buf=null,ac=null,lv=[];
function toggle(){if(!au.paused){au.pause();return}
  if(!ac){try{ac=new (window.AudioContext||window.webkitAudioContext)();var s=ac.createMediaElementSource(au);an=ac.createAnalyser();an.fftSize=256;buf=new Uint8Array(an.frequencyBinCount);s.connect(an);an.connect(ac.destination)}catch(e){an=null}}
  if(ac&&ac.state==="suspended")ac.resume();
  au.play().then(function(){if(window.nxTrack)nxTrack("sound_sample_play")}).catch(function(){st()});st()}
play.addEventListener("click",toggle);
wc.addEventListener("click",function(e){var r=wc.getBoundingClientRect(),k=(e.clientX-r.left)/r.width;if(au.duration)au.currentTime=k*au.duration;if(au.paused)toggle();kick()});
function st(){var on=!au.paused;play.classList.toggle("on",on);play.setAttribute("aria-label",on?"Pause the sound sample":"Play the sound sample");if(!on)playT.textContent=au.currentTime>0&&!au.ended?"Keep listening":"Turn it on";kick()}
["play","pause","ended"].forEach(function(n){au.addEventListener(n,st)});
function sceneSound(r,t){var on=!au.paused,w=wc.clientWidth,h=wc.clientHeight,x=wg,n=small?66:200,g=w/n,bw=g*.56,i,k=au.duration?au.currentTime/au.duration:0,lvl=0;fit(wc,w,h);x.setTransform(dpr,0,0,dpr,0,0);x.clearRect(0,0,w,h);
  if(on){var s=Math.floor(au.currentTime);playT.textContent="0:"+("0"+s).slice(-2);if(an){an.getByteFrequencyData(buf);for(i=2;i<40;i++)lvl+=buf[i]/255/38}else lvl=.5}
  /* muted it lies almost flat; it stands up when you play it */
  lift=lerp(lift,on?1:0,.09);if(Math.abs(lift-(on?1:0))>.003)busy=true;
  for(i=0;i<n;i++){var j=Math.floor(i*PK.length/n),v=PK[j]/100,d=Math.abs(i/n-k),near=on?Math.exp(-d*d*260)*lvl*.7:0,idle=.05+v*.16+(calm?0:.02*Math.sin(t*1.6+i*.35)),q=cl(lerp(idle,.06+v*.82+near,lift)),bh=Math.max(bw,q*h);
    x.fillStyle=i/n<k?"#fff":"rgba(0,0,0,.88)";rr(x,i*g+(g-bw)/2,(h-bh)/2,bw,bh,bw/2);x.fill()}
  if(on||!calm)busy=true}

/* ---------- 4. services: one flat frame, four formats ---------- */
var svc=$("services"),sc=$("fmt"),sg=sc.getContext("2d"),sAct=-1;
var FM=[{a:16/9,n:"16:9",l:["See how","it works."],b:"#0b0b0d",c:"#fff"},{a:1,n:"1:1",l:["Oh. Now","I get it."],b:"#dbeaff",c:"#0b0b0d"},{a:4/5,n:"4:5",l:["It’s live","today."],b:BLUE,c:"#fff"},{a:9/16,n:"9:16",l:["Try","it","free."],b:"#0b0b0d",c:"#fff"}];
function sceneSvc(S,t){var p=soft("v",S.p),f=p*3.999,a=Math.min(3,Math.floor(f)),q=cl(f-.5,0,3),i=Math.min(2,Math.floor(q)),k=ease(seg(q-i,.22,.78)),x=sg,w=sc.clientWidth,h=sc.clientHeight,n;
  if(a!==sAct){sAct=a;svcLi.forEach(function(l,j){l.classList.toggle("on",j===a)})}
  fit(sc,w,h);x.setTransform(dpr,0,0,dpr,0,0);x.clearRect(0,0,w,h);
  function dim(as){var ar=small?Math.min(w*w*.32,h*h*.62):Math.min(w*w*.36,h*h*.36),b=Math.sqrt(ar/as),c=b*as,mh=h*(small?.9:.76),mw=w*.86;if(b>mh){c*=mh/b;b=mh}if(c>mw){b*=mw/c;c=mw}return[c,b]}
  var cx=w*.5,cy=h*(small?.5:.52),d0=dim(FM[i].a),d1=dim(FM[i+1].a),bw=lerp(d0[0],d1[0],k),bh=lerp(d0[1],d1[1],k),s=k<.5?FM[i]:FM[i+1],vis=k<.5?1-ease(seg(k,0,.42)):outc(seg(k,.5,1)),dir=k<.5?-1:1;
  /* the other formats stay as outlines behind it */
  x.lineWidth=1.5;x.strokeStyle="#c9c9d1";x.setLineDash([6,7]);FM.forEach(function(m){var d=dim(m.a);rr(x,cx-d[0]/2,cy-d[1]/2,d[0],d[1],14);x.stroke()});x.setLineDash([]);
  x.save();rr(x,cx-bw/2,cy-bh/2,bw,bh,16);x.clip();x.fillStyle=FM[i].b;x.fillRect(cx-bw/2,cy-bh/2,bw,bh);if(k>0){x.fillStyle=FM[i+1].b;x.fillRect(cx-bw/2,cy+bh/2-bh*k,bw,bh*k+1)}
  x.translate(cx-bw/2,cy-bh/2);var u=bw/100,T0=calm?1.6:t%4,L=s.l,fs=s===FM[0]?u*16.5:s===FM[3]?u*31:u*20.5,lh=fs*.95,y0=bh-u*7-(L.length-1)*lh;
  x.globalAlpha=1;L.forEach(function(l,j){var y=y0+j*lh;x.save();x.beginPath();x.rect(0,y-lh*.84,bw,lh*1.12);x.clip();T(x,l,u*6.5,y+(1-vis)*lh*1.15*dir,"600 "+fs+"px "+TI,s.c,-fs*.055);x.restore()});
  x.globalAlpha=vis;
  if(s===FM[0]){/* a list you can follow: the cursor picks one row after another */
    var row=Math.floor(T0/4*3),tr=T0/4*3-row,prev=(row+2)%3,m=ease(cl(tr*2.4)),yy=function(r){return u*(5+r*5.2)};for(n=0;n<3;n++){x.fillStyle="#2a2a30";rr(x,u*52,yy(n),u*41,u*4.2,u*1.3);x.fill();x.fillStyle="#4b4b55";rr(x,u*54,yy(n)+u*1.5,u*(16+n*5),u*1.2,u*.6);x.fill()}
    x.fillStyle=BLUE;rr(x,u*52,lerp(yy(prev),yy(row),m),u*41,u*4.2,u*1.3);x.fill();x.fillStyle="#fff";rr(x,u*54,lerp(yy(prev),yy(row),m)+u*1.5,u*18,u*1.2,u*.6);x.fill();arrow(x,u*84,lerp(yy(prev),yy(row),m)+u*2.6,u*.075,tr>.42&&tr<.55?1:0)}
  else if(s===FM[1]){/* scattered pieces fall into order */
    var o=ease(seg(T0,.6,1.7))*(1-ease(seg(T0,3.4,3.9)));for(n=0;n<9;n++){var gx=u*(58+(n%3)*13),gy=u*(12+Math.floor(n/3)*13),ex=u*(14+((n*37)%74)),ey=u*(8+((n*53)%38));x.fillStyle=n===4?BLUE:"#0b0b0d";x.beginPath();x.arc(lerp(ex,gx,o),lerp(ey,gy,o),u*4.6,0,7);x.fill()}}
  else if(s===FM[2]){/* launch: bars shoot up out of the headline */
    for(n=0;n<9;n++){var g=outc(seg((T0+n*.09)%2,.05,.9)),z=ease(seg((T0+n*.09)%2,1.2,1.9)),hh=bh*(.2+.36*Math.abs(Math.sin(n*1.9+.6)));x.fillStyle=n%4===2?"#000":"#fff";rr(x,u*(6.5+n*10),bh*.62-hh*g,u*6,Math.max(0,hh*(g-z)),u*3);x.fill()}}
  else{/* a story: the progress runs along the top */
    for(n=0;n<3;n++){x.fillStyle="#3a3a42";rr(x,u*(6.5+n*29.6),u*6.5,u*27.6,u*1.8,u);x.fill();x.fillStyle="#fff";rr(x,u*(6.5+n*29.6),u*6.5,u*27.6*cl(T0/4*3-n),u*1.8,u);if(T0/4*3>n)x.fill()}
    var b=1+.05*Math.sin(t*5);x.save();x.translate(bw/2,bh*.29);x.scale(b,b);x.fillStyle=BLUE;x.beginPath();x.arc(0,0,u*21,0,7);x.fill();x.fillStyle="#fff";x.beginPath();x.moveTo(-u*7,-u*10);x.lineTo(u*11,0);x.lineTo(-u*7,u*10);x.closePath();x.fill();x.restore()}
  x.restore();x.globalAlpha=1;T(x,FM[k<.5?i:i+1].n,small?w-20:cx+bw/2,small?22:cy-bh/2-16,"600 "+(small?18:20)+"px "+TI,"#000",-.5,"right");
  if(!calm)busy=true}

/* ---------- the loop ---------- */
var foot=$("foot"),make_=make;
function frame(now){raf=0;busy=false;var t=now/1000,S=prog(stage),M=prog(make_),V=prog(svc),So=sound.getBoundingClientRect(),F=foot.getBoundingClientRect(),so=So.top<H&&So.bottom>0;
  if(S.on)sceneStage(S,t);else scr.forEach(function(s,i){useFilm(i,false)});
  if(M.on)sceneMake(M,t);if(so)sceneSound(So,t);else if(!au.paused)au.pause();if(V.on)sceneSvc(V,t);
  function at(r){return r.top<40&&r.bottom>40}
  var blue=at(So);top.classList.toggle("onblue",blue);top.classList.toggle("dark",menu.classList.contains("open")||blue||at(F)||(at(S.r)&&(sm.s||0)>.085));
  R.classList.toggle("at-hero",S.on&&S.p<.05);R.classList.toggle("in-pin",S.on||M.on||V.on||so);
  var y=scrollY;if(Math.abs(y-lastY)>6||y<H){top.classList.toggle("away",y>lastY&&y>H*.9);lastY=y}
  if(busy&&!D.hidden&&!R.classList.contains("modal-on"))kick()}
function kick(){if(!raf)raf=requestAnimationFrame(frame)}
new MutationObserver(kick).observe(R,{attributes:true,attributeFilter:["class"]});
function size(){W=innerWidth;H=stage.firstElementChild.offsetHeight;small=W<=900;dpr=Math.min(devicePixelRatio||1,2);layout();
  if(small){var b=B.y+F0*.95,c=H-heroB.offsetHeight-24;hyS=(b+c)/2;var room=(c-b-24)/(cardW()*9/16);scrK=Math.min(.94,room*.88)}kick()}
var scrK=.94;
var lastW=W;addEventListener("resize",function(){if(touch&&innerWidth===lastW)return;lastW=innerWidth;size()});
addEventListener("scroll",kick,{passive:true});D.addEventListener("visibilitychange",kick);
size();if(D.fonts)Promise.all(["600 60px 'Inter Tight'","500 38px Inter","600 30px Inter"].map(function(f){return D.fonts.load(f)})).catch(function(){}).then(size);
/* arriving from another page on /#work */
if(location.hash==="#work")addEventListener("load",function(){setTimeout(function(){goFilm(0,true)},60)});
if(/^(localhost|127)/.test(location.hostname))window.__h={stop:function(){kick=function(){};cancelAnimationFrame(raf);raf=0;t0=1},at:function(t){sm={};frame(t)}};
})();
