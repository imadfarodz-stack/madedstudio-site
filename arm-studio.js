/* MS ARM Studio landing page. One WebGL canvas sits behind the words; each scene draws the same arm into its own part of the screen.
   Nothing is drawn while no scene is visible or nothing moves. */
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { buildArm, buildCell, mesh, beltTex, BINS, BELT, CUBE, COLORS, DEG, ik, clamp, lerp } from './arm-studio-model.js?v=6';

const D=document,R=D.documentElement,$=i=>D.getElementById(i),$$=s=>[...D.querySelectorAll(s)];
const calm=matchMedia('(prefers-reduced-motion: reduce)').matches,touch=matchMedia('(hover: none)').matches;
const OR='#ff5a14';
const seg=(p,a,b)=>clamp((p-a)/(b-a),0,1),ease=t=>t*t*(3-2*t),out=t=>1-(1-t)**3;
let W=innerWidth,H=innerHeight,small=W<=900,now=0,t0=performance.now();

/* ---------- menu ---------- */
const top=$('top'),menu=$('menu'),burger=$('burger');
function setMenu(o){menu.classList.toggle('open',o);top.classList.toggle('open',o);menu.inert=!o;burger.setAttribute('aria-expanded',o);D.body.style.overflow=o?'hidden':'';}
burger.onclick=()=>setMenu(!menu.classList.contains('open'));
menu.addEventListener('click',e=>{if(e.target.closest('a'))setMenu(false);});
addEventListener('keydown',e=>{if(e.key==='Escape'&&menu.classList.contains('open')){setMenu(false);burger.focus();}});

/* ---------- 3D ---------- */
let G=null;
const floorMat=()=>new THREE.MeshStandardMaterial({color:0x101012,roughness:0.85,metalness:0,envMapIntensity:0.35});
function init(){
  const r=new THREE.WebGLRenderer({canvas:$('gl'),antialias:true,alpha:true,powerPreference:'high-performance'});
  r.outputColorSpace=THREE.SRGBColorSpace;r.toneMapping=THREE.NeutralToneMapping;r.toneMappingExposure=0.8;
  r.shadowMap.enabled=true;r.shadowMap.type=THREE.PCFSoftShadowMap;r.setClearColor(0,0);r.setScissorTest(true);
  const scene=new THREE.Scene(),pm=new THREE.PMREMGenerator(r);scene.environment=pm.fromScene(new RoomEnvironment(),0.04).texture;
  const key=new THREE.DirectionalLight(0xfffaf2,2.4);key.position.set(3,9,5.5);key.castShadow=true;key.shadow.mapSize.set(small?1024:2048,small?1024:2048);
  Object.assign(key.shadow.camera,{left:-5,right:5,top:5,bottom:-5,near:1,far:22});key.shadow.bias=-0.0004;key.shadow.normalBias=0.02;key.shadow.radius=5;scene.add(key);
  // on black, a light from behind draws the edge of the dark parts
  const rim=new THREE.DirectionalLight(0xffffff,1.5);rim.position.set(-5,4,-6);scene.add(rim);
  const A=buildArm();scene.add(A.arm);
  const C=buildCell();scene.add(C.cell);C.pickMark.visible=false;
  const ground=mesh(new THREE.PlaneGeometry(40,40),new THREE.ShadowMaterial({opacity:0.2}),false,true);ground.rotation.x=-Math.PI/2;scene.add(ground);
  const slab=mesh(new RoundedBoxGeometry(6.6,0.12,8.2,3,0.05),floorMat(),false,true);slab.position.set(0.5,-0.06,-0.1);scene.add(slab);
  const cg=new RoundedBoxGeometry(CUBE,CUBE,CUBE,3,0.03),cube=c=>{const m=mesh(cg,new THREE.MeshStandardMaterial({color:c,roughness:0.42}));scene.add(m);return m;};
  const cubes=[cube(COLORS[0]),cube(COLORS[2]),cube(COLORS[1])];
  const ring=new THREE.Mesh(new THREE.RingGeometry(0.24,0.27,48),new THREE.MeshBasicMaterial({color:0xff5a14,transparent:true,depthWrite:false}));ring.rotation.x=-Math.PI/2;scene.add(ring);
  A.ready.then(()=>{G.dirty=true;kick();},()=>{});
  G={r,scene,key,rim,A,C,ground,slab,cubes,ring,cam:new THREE.PerspectiveCamera(26,1,0.1,80),ray:new THREE.Raycaster()};
  size();
}
function sizeGL(){if(!G)return;const c=$('gl');G.cw=c.clientWidth;G.ch=c.clientHeight;G.r.setPixelRatio(Math.min(devicePixelRatio||1,small?2:1.75));G.r.setSize(G.cw,G.ch,false);G.dirty=true;}
const V=(x,y,z)=>new THREE.Vector3(x,y,z),tmp=V(0,0,0);
/* draw the world into a rectangle of the page (box), cut off at clip */
function draw(box,clip,view,show){
  const y1=Math.max(0,clip.top),y2=Math.min(G.ch,clip.bottom);if(y2<=y1)return;
  G.ground.visible=show==='light';G.C.cell.visible=G.slab.visible=show==='cell';
  G.rim.intensity=show==='light'?0:1.5;G.A.mats.servo.color.setHex(show==='none'?0x2b2d31:0x1c1e21);G.key.intensity=show==='light'?2.1:2.4;
  const c=G.cam;c.fov=view.fov||26;c.aspect=box.width/box.height;c.clearViewOffset();
  if(view.dx||view.dy)c.setViewOffset(box.width,box.height,-(view.dx||0)*box.width,-(view.dy||0)*box.height,box.width,box.height);
  c.position.copy(view.p);c.lookAt(view.t);c.updateProjectionMatrix();c.updateMatrixWorld();
  G.r.setViewport(box.left,G.ch-box.top-box.height,box.width,box.height);G.r.setScissor(0,G.ch-y2,G.cw,y2-y1);
  G.r.render(G.scene,c);
}
const heldPos=()=>G.A.tcpObj.getWorldPosition(tmp);
function pose(j,held){G.A.applyPose(j,held);G.scene.updateMatrixWorld(true);}
/* a list of [time, joints] → joints at time p; every joint eases like a servo */
function along(keys,p){let i=0;while(i<keys.length-2&&p>=keys[i+1][0])i++;const [a,A]=keys[i],[b,B]=keys[i+1],k=ease(seg(p,a,b)),o={};for(const n in A)o[n]=lerp(A[n],B[n],k);return o;}
const at=(yaw,r,y,grip)=>({...ik(yaw,r,y),grip});

/* ---------- scenes ---------- */
const REST={yaw:-18,sh:128,el:-58,grip:0.3};
const heroK=[[0,at(0,2.49,1.05,1)],[.06,at(0,2.49,1.05,1)],[.26,at(0,2.49,.17,1)],[.33,at(0,2.49,.17,0)],[.36,at(0,2.49,.17,0)],[.6,at(-14,2.39,2.2,0)],[1,at(-45,2.59,1.75,0)]];
function hero(p,box,clip){
  const intro=calm?1:ease(seg(now,.15,1.5));
  let j=along(heroK,p);
  if(intro<1)for(const k in j)j[k]=lerp(REST[k],j[k],intro);
  if(!calm&&p<.1){const w=1-seg(p,.04,.1);j.yaw+=Math.sin(now*.9)*3*w*intro;j.el+=Math.sin(now*1.3)*1.4*w*intro;j.grip=clamp(j.grip-(.5+.5*Math.sin(now*1.7))*.25*w,0,1);}
  const held=p>=.33;pose(j,held);
  G.cubes.forEach((c,i)=>c.visible=i===0);const c=G.cubes[0];c.material.color.set(0xf04800);
  if(held){c.position.copy(heldPos());c.rotation.y=j.yaw*DEG;}else{c.position.set(2.49,CUBE/2,0);c.rotation.y=0;}
  G.ring.visible=false;
  const z=ease(seg(p,.5,1)),d=small?21:13.2;
  draw(box,clip,{fov:small?22:24,p:V(lerp(1.2,2.6,z),lerp(2.5,3.0,z),lerp(d,d*.74,z)),t:V(small?.82:lerp(.95,.85,z),lerp(1.12,1.35,z),0),dx:small?0:-.02,dy:small?-.1:-.03},'none');
}
// three cubes, one after the other
const ABOVE=at(0,BELT.x,BELT.top+.95,1),PICK=at(0,BELT.x,BELT.top+.17,1),ORDER=[0,2,1];
const sortK=ORDER.map(b=>{const B=BINS[b],bin=at(B.yaw,B.r,B.h+.8,0),up=at(0,BELT.x,BELT.top+1.0,0);
  return [[0,ABOVE],[.24,ABOVE],[.36,PICK],[.41,{...PICK,grip:0}],[.53,up],[.74,bin],[.79,{...bin,grip:1}],[1,ABOVE]];});
const sortL=[...$('sortL').children],countP=[...$('count').children];let sortNow='';
function sorting(p,box,clip){
  const x=clamp(p,0,.9999)*3,i=Math.floor(x),q=x-i,ride=out(seg(q,0,.22)),j=along(sortK[i],q),held=q>=.41&&q<.77;
  pose(j,held);G.ring.visible=false;
  const gap=1.55;beltTex.offset.y=-((i+ride)*gap)/7*9;
  G.cubes.forEach((c,k)=>{c.visible=true;c.material.color.set(COLORS[ORDER[k]]);const B=BINS[ORDER[k]];
    if(k<i||(k===i&&q>=.77)){const f=k<i?1:seg(q,.77,.82);c.position.set(B.x,lerp(B.h+.8,.05+CUBE/2,f*f),B.z);c.rotation.y=B.yaw*DEG;}
    else if(k===i&&held){c.position.copy(heldPos());c.rotation.y=j.yaw*DEG;}
    else{c.position.set(BELT.x,BELT.top+CUBE/2,Math.min(0,-gap*(k-i)-gap*(1-ride)));c.rotation.y=0;}});
  const c=G.cubes[i],see=Math.abs(c.position.z-BELT.sensorZ)<.3&&c.position.x>2.6&&q<.3||(q>=.13&&q<.26),col=see?COLORS[ORDER[i]]:0xffffff;
  G.C.sensorLight.material.color.setHex(col);G.C.sensorLight.material.opacity=see?.4:.08;G.C.sensorLed.material.color.setHex(col);G.C.sensorLed.material.emissive.setHex(col);
  const a=(38+p*22)*DEG,d=small?23:14.8;
  draw(box,clip,{fov:small?26:27,p:V(.7+Math.cos(a)*d*.86,small?8.6:6.4,Math.sin(a)*d*.86),t:V(.7,small?.5:.6,-.1),dx:small?0:.17,dy:small?.11:.03},'cell');
  const s=q<.13?0:q<.26?1:q<.53?2:3,done=i+(q>=.8?1:0),k=s+'|'+done;
  if(k!==sortNow){sortNow=k;sortL.forEach((l,n)=>l.classList.toggle('on',n===s));countP.forEach((c,n)=>{const v=n<done;c.classList.toggle('on',v);c.firstElementChild.textContent=v?1:0;});}
}
// the arm comes apart: which parts move, and how far (forward, up, right)
const APART=[['012 019 hw-base',0,-.95,0],['servoB 010 hw-gear1',-.75,-.5,0],['013 hw-track',0,-.5,0],['011',0,-.2,0],['001 hw-turret',0,.05,0],
  ['servoS',-.1,.05,1.0],['servoE',.8,.05,-.6],['002 hw-upper',-.05,.55,.1],['003 hw-lever',-.5,.3,-.6],['004 hw-link4',-.95,.35,-.5],['005 hw-link5',-.9,.45,.5],
  ['007 hw-tri',-.3,1.1,.45],['006 hw-fore',.12,1.0,0],['008 hw-link8',.2,1.4,.4],['009 hw-wrist',.5,.75,0],['014 hw-claw',.85,.55,0],['servoG',.85,1.0,0],['016 018 hw-gearD hw-fingL',.85,.2,0],['015 hw-fingR',1.15,.3,.12],['017',1.15,.3,-.12]];
const tags=[...$('tags').children],lines=[...$('lead').children];
function explode(p,box,clip){
  const e=ease(seg(p,.06,.42))*(1-ease(seg(p,.93,1))*.0),j={yaw:lerp(-30,-8,ease(p)),sh:104,el:-12,grip:lerp(.2,.9,e)};
  pose(j,false);for(const [ks,x,y,z] of APART)for(const k of ks.split(' '))G.A.shift(k,x*e,y*e,z*e);
  G.scene.updateMatrixWorld(true);G.cubes.forEach(c=>c.visible=false);G.ring.visible=false;
  const d=small?27:16.8,view={fov:25,p:V(2.2,3.1,d),t:V(.55,1.55,0),dx:small?0:.06,dy:small?.02:.02};
  draw(box,clip,view,'none');
  // one line from each label to the part it names; phones show one label at a time
  ['006','servoG','servoE','servoS','012'].forEach((k,i)=>{G.A.spot(k,tmp.set(0,1,0)).project(G.cam);
    const x=(tmp.x+1)/2*box.width,y=(1-tmp.y)/2*box.height,g=tags[i],l=lines[i];
    const o=small?seg(p,.34+i*.12,.36+i*.12)*(i<4?1-seg(p,.44+i*.12,.46+i*.12):1):seg(p,.3+i*.05,.38+i*.05);
    const X=small?parseFloat(getComputedStyle(heroB).left):box.width*.82,Y=small?H*.285:box.height*[.17,.31,.45,.59,.75][i];
    g.style.opacity=l.style.opacity=o;g.style.transform=`translate(${X.toFixed(1)}px,${Y.toFixed(1)}px)`;
    l.setAttribute('d',small?`M${X+6} ${Y+48}V${y.toFixed(1)}H${x.toFixed(1)}`:`M${X-10} ${Y+10}H${(X-46).toFixed(1)}L${x.toFixed(1)} ${y.toFixed(1)}`);});
  G.A.reset();
}
let px=0,py=0,fx=0,fy=0;addEventListener('pointermove',e=>{px=e.clientX/W*2-1;py=e.clientY/H*2-1;kick();},{passive:true});
function footer(p,box,clip){
  fx=lerp(fx,calm||touch?0:px,.07);fy=lerp(fy,calm||touch?0:py,.07);
  const k=ease(seg(p,.35,.95)),j=at(-22+fx*18+(calm?0:Math.sin(now*.7)*4),lerp(2.14,2.44,k),lerp(.7,1.9,k)-fy*.3,0);
  pose(j,true);G.ring.visible=false;G.cubes.forEach((c,i)=>c.visible=i===0);const c=G.cubes[0];c.material.color.set(0xf04800);c.position.copy(heldPos());c.rotation.y=j.yaw*DEG;
  draw(box,clip,{fov:24,p:V(3,3,small?10.5:9.4),t:V(1.05,1.3,0)},'none');
}

/* one arm on two screens: the second one follows a moment later, like over the internet */
const duo=$('duo'),dvL=$('dvL'),dvP=$('dvP'),DU={x:0,y:.5,on:false,cur:at(-14,2.3,1.5,.9),far:at(-14,2.3,1.5,.9)};
$('duoSay').textContent=touch?'Slide your finger across the screens.':'Move across the screens.';
duo.addEventListener('pointermove',e=>{const b=duo.getBoundingClientRect();DU.x=clamp((e.clientX-b.left)/b.width*2-1,-1,1);DU.y=clamp((e.clientY-b.top)/b.height,0,1);DU.on=true;kick();});
for(const n of ['pointerleave','pointercancel'])duo.addEventListener(n,()=>{DU.on=false;kick();});
function rooms(dt){
  const auto=!DU.on&&!calm,x=auto?Math.sin(now*.7):DU.x,y=auto?.5+.4*Math.sin(now*.47+1):DU.y,g=at(clamp(-x*42,-44,44),2.25+.25*Math.cos(x*1.4),lerp(2.2,.55,y),auto?(Math.sin(now*.9)>0?1:.1):.9);
  const a=1-Math.exp(-dt*6),b=1-Math.exp(-dt*4);let m=auto?1:0;for(const k in DU.cur){if(!isFinite(g[k]))continue;DU.cur[k]+=(g[k]-DU.cur[k])*a;DU.far[k]+=(DU.cur[k]-DU.far[k])*b;m+=Math.abs(g[k]-DU.far[k])>.05?1:0;}
  if(m)busy=true;G.cubes.forEach(c=>c.visible=false);G.ring.visible=false;
  for(const [el,j,v] of [[dvL,DU.cur,{fov:24,p:V(5.4,3.1,small?8.6:7.1),t:V(small?.8:.75,1.2,0),dy:.05}],[dvP,DU.far,{fov:31,p:V(8.6,4.6,13),t:V(.92,1.3,0),dy:.02}]]){pose(j,false);const r=el.getBoundingClientRect();draw(r,r,v,'light');}
}

/* ---------- the arm you can use ---------- */
const T={cur:{...at(-20,2.34,1.4,1)},vel:{},q:[],held:-1,cubes:[],say:$('say')};
T.cubes=[[2.08,1.16],[2.69,.14],[2.14,-1.1]].map(([x,z])=>({x,y:CUBE/2,z,vy:0}));for(const k in T.cur)T.vel[k]=0;
const tell=s=>{if(T.say.textContent!==s)T.say.textContent=s;};
const polar=(x,z)=>({r:Math.hypot(x,z),yaw:Math.atan2(-z,x)/DEG});
const reach=(yaw,r,y)=>{for(let k=r;k>1.44;k-=.04){const j=ik(yaw,k,y);if(j)return j;}return null;};
function stackY(x,z,not){let y=0;T.cubes.forEach((c,i)=>{if(i!==not&&Math.abs(c.x-x)<.27&&Math.abs(c.z-z)<.27)y=Math.max(y,c.y+CUBE/2);});return y+CUBE/2;}
function plan(...steps){T.q.push(...steps);kick();}
function pickUp(i){const c=T.cubes[i],{r,yaw}=polar(c.x,c.z);
  plan({j:()=>({...reach(yaw,r,c.y+.75),grip:1})},{j:()=>({...ik(yaw,r,c.y),grip:1})},{j:()=>({grip:0}),w:.12,f:()=>{T.held=i;}},{j:()=>({...reach(yaw,r,c.y+.95)}),f:()=>tell('Now tap where it goes.')});}
function putDown(x,z){let {r,yaw}=polar(x,z);yaw=clamp(yaw,-44,44);r=clamp(r,1.64,3.04);const X=Math.cos(yaw*DEG)*r,Z=-Math.sin(yaw*DEG)*r;
  let snap=null;T.cubes.forEach((c,i)=>{if(i!==T.held&&Math.hypot(c.x-X,c.z-Z)<.36)snap=c;});
  const tx=snap?snap.x:X,tz=snap?snap.z:Z,p=polar(tx,tz),y=stackY(tx,tz,T.held);
  if(!ik(p.yaw,p.r,y+.02)||y>1.5){tell('Too high there. Try another spot.');return;}
  plan({j:()=>({...reach(p.yaw,p.r,y+.7)})},{j:()=>({...ik(p.yaw,p.r,y+.02)})},{j:()=>({grip:1}),w:.1,f:()=>{const c=T.cubes[T.held];if(c){c.x=tx;c.z=tz;c.vy=0;c.rest=y;}T.held=-1;}},{j:()=>({...reach(p.yaw,p.r,y+.8)}),f:()=>tell(T.cubes.some(c=>c.y>CUBE)?'Nice. Keep going.':'Tap a cube.')});}
function stepTry(dt){
  const s=T.q[0];let moving=false;
  if(s){if(!s.g){s.g={...T.cur,...s.j()};s.w=s.w||0;}
    let done=true;for(const k in s.g){const vm=k==='grip'?2.6:k==='yaw'?150:125,am=vm*5,e=s.g[k]-T.cur[k],want=clamp(e*7,-vm,vm);T.vel[k]+=clamp(want-T.vel[k],-am*dt,am*dt);let n=T.cur[k]+T.vel[k]*dt;if((e>0&&n>s.g[k])||(e<0&&n<s.g[k])){n=s.g[k];T.vel[k]=0;}T.cur[k]=n;
      const near=k==='grip'?.03:.6;if(Math.abs(s.g[k]-n)>near)done=false;}
    if(done){s.w-=dt;if(s.w<=0){s.f?.();T.q.shift();}}moving=true;}
  T.cubes.forEach((c,i)=>{if(i===T.held)return;const y=c.rest??c.y;if(c.y>y+1e-3){c.vy+=9*dt;c.y=Math.max(y,c.y-c.vy*dt);moving=true;}});
  return moving;
}
// the picture reaches up behind the words, so a tall arm isn't cut off
const play=$('play'),playBox=()=>{const b=play.getBoundingClientRect(),u=b.height*.3;return{left:b.left,top:b.top-u,width:b.width,height:b.height+u,bottom:b.bottom};};
let tryView=null,hover=null;
function tryScene(box,clip){
  pose(T.cur,T.held>=0);
  G.cubes.forEach((c,i)=>{const s=T.cubes[i];c.visible=true;c.material.color.set(COLORS[ORDER[i]]);if(i===T.held){const h=heldPos();s.x=h.x;s.y=h.y;s.z=h.z;s.rest=null;c.rotation.y=T.cur.yaw*DEG;}c.position.set(s.x,s.y,s.z);});
  G.ring.visible=!!hover;if(hover)G.ring.position.set(hover.x,.01,hover.z);
  tryView={fov:small?34.7:27.1,p:V(small?8.4:8.6,small?6:5,small?4.4:6),t:V(1.15,.9,small?0:.05),dy:small?.115:.15};draw(box,clip,tryView,'light');
}
function hit(e){
  const b=playBox(),c=G.cam;c.fov=tryView.fov;c.aspect=b.width/b.height;c.clearViewOffset();if(tryView.dy)c.setViewOffset(b.width,b.height,0,-tryView.dy*b.height,b.width,b.height);c.position.copy(tryView.p);c.lookAt(tryView.t);c.updateProjectionMatrix();c.updateMatrixWorld();
  G.ray.setFromCamera({x:(e.clientX-b.left)/b.width*2-1,y:1-(e.clientY-b.top)/b.height*2},c);
  G.cubes.forEach((m,i)=>{const s=T.cubes[i];m.position.set(s.x,s.y,s.z);m.updateMatrixWorld();});
  let best=-1,bd=.36;const pt=V(0,0,0);T.cubes.forEach((s,i)=>{if(i===T.held)return;const d=G.ray.ray.distanceToPoint(pt.set(s.x,s.y,s.z));if(d<bd){bd=d;best=i;}});
  const o=G.ray.ray.intersectPlane(new THREE.Plane(V(0,1,0),0),V(0,0,0));return{cube:best,x:o?.x??2.4,z:o?.z??0};
}
play.addEventListener('click',e=>{if(!G||!tryView||T.q.length)return;const h=hit(e);
  if(T.held<0){if(h.cube>=0){if(stackY(T.cubes[h.cube].x,T.cubes[h.cube].z,h.cube)>T.cubes[h.cube].y+.01){tell('Take the top one first.');return;}pickUp(h.cube);tell('Picking it up.');}else tell('Tap a cube.');}
  else if(h.cube>=0)putDown(T.cubes[h.cube].x,T.cubes[h.cube].z);else putDown(h.x,h.z);});
play.addEventListener('pointermove',e=>{if(touch||!G||!tryView)return;const h=hit(e);hover=T.held>=0?{x:h.cube>=0?T.cubes[h.cube].x:h.x,z:h.cube>=0?T.cubes[h.cube].z:h.z}:h.cube>=0?{x:T.cubes[h.cube].x,z:T.cubes[h.cube].z}:null;G.dirty=true;kick();});
play.addEventListener('pointerleave',()=>{hover=null;if(G)G.dirty=true;kick();});
$('stack').onclick=()=>{if(!G||T.q.length)return;
  // everything goes on the tallest pile, one by one; a finished pile is taken apart first
  const X_=T.cubes.filter((c,i)=>i!==T.held).sort((a,b)=>b.y-a.y||Math.abs(a.z)-Math.abs(b.z))[0],X=X_.x,Z=X_.z,top=i=>stackY(T.cubes[i].x,T.cubes[i].z,i)<=T.cubes[i].y+.01,free=[[2.08,1.16],[2.14,-1.1]];
  tell('Watch.');
  const on=()=>T.cubes.map((c,i)=>i).filter(i=>i!==T.held&&Math.hypot(T.cubes[i].x-X,T.cubes[i].z-Z)<.05);
  const next=()=>{if(T.held>=0){putDown(X,Z);plan({j:()=>({}),f:next});return;}
    if(on().length===3){tell('Your turn.');return;}
    const i=T.cubes.map((c,i)=>i).filter(i=>!on().includes(i)&&top(i)).sort((a,b)=>T.cubes[b].y-T.cubes[a].y)[0];if(i==null)return;pickUp(i);plan({j:()=>({}),f:next});};
  if(on().length===3){let n=0;const apart=()=>{if(n>=2){tell('Tap a cube.');return;}const [x,z]=free[n++],c=on().sort((a,b)=>T.cubes[b].y-T.cubes[a].y)[0];pickUp(c);plan({j:()=>({}),f:()=>{putDown(x,z);plan({j:()=>({}),f:apart});}});};apart();}
  else next();};

/* ---------- fan of cards ---------- */
const fanS=$('drive'),cards=[...$('hand').children],marks=[...$('handN').children],n5=cards.length;let front=-1;
function fan(a,s){cards.forEach((c,i)=>{const d=((i-a)%n5+n5*1.5)%n5-n5/2,A=Math.abs(d);c.style.zIndex=Math.round(20-A*4);c.style.opacity=clamp((2.45-A)*3,0,1);
    c.style.transform=`rotate(${(d*(small?7:9.5)*s).toFixed(2)}deg) translate3d(${(d*(small?20:34)*s).toFixed(1)}px,0,0) scale(${(1-A*.045).toFixed(4)})`;});
  const f=Math.round(a)%n5;if(f!==front){front=f;cards.forEach((c,i)=>c.setAttribute('aria-pressed',i===f));marks.forEach((m,i)=>m.classList.toggle('on',i===f));}}
const fanAt=p=>{const x=seg(p,.04,.94)*(n5-1),k=Math.min(n5-2,Math.floor(x));return k+ease(seg(x-k,.22,.78));};
cards.forEach((c,i)=>c.onclick=()=>{const r=fanS.getBoundingClientRect();scrollTo({top:scrollY+r.top+(r.height-H)*(.04+.9*i/(n5-1)),behavior:calm?'instant':'smooth'});});

/* ---------- black to white and back: the maded mark fills in, row by row ---------- */
const rnd=i=>{const x=Math.sin(i*127.1+3.7)*43758.5453;return x-Math.floor(x);};
const flips=$$('.flip').map(c=>({c,x:c.getContext('2d'),last:-1,k:c.classList.contains('dark')?'#000':'#fff'}));
function sizeFlip(){const d=Math.min(devicePixelRatio||1,2);for(const f of flips){f.w=f.c.clientWidth;f.h=f.c.clientHeight;f.c.width=f.w*d;f.c.height=f.h*d;f.x.setTransform(d,0,0,d,0,0);f.last=-1;}}
function drawFlip(f,p){const x=f.x;p=Math.round(p*200)/200;if(p===f.last)return;f.last=p;x.clearRect(0,0,f.w,f.h);
  const c=f.w/Math.round(f.w/(small?33:58)),rows=Math.ceil(f.h/c),cols=Math.round(f.w/c);
  for(let r=0;r<rows;r++)for(let i=0;i<cols;i++){const k=r*cols+i,q=(r+1)/rows;let t=clamp((p*2.05-(1-q)*.95-rnd(k)*.75)*3,0,1);if(q<.35&&rnd(k+900)>q*2.4)t=0;if(r===rows-1)t=Math.max(t,clamp(p*4,0,1));if(t<=0)continue;
    const close=ease(clamp((q-.4)/.18,0,1))*seg(p,.25,.62),s=c*lerp(.82*out(t),1.02,close*t),h=s*lerp(.86,1,close),R=h/2*(1-close);
    if(close>.96&&t>.9){x.fillStyle=f.k;x.fillRect(Math.floor(i*c),Math.floor(r*c),Math.ceil(c)+1,Math.ceil(c)+1);continue;}
    x.fillStyle=close<.3&&rnd(k+77)>.93?OR:f.k;x.beginPath();x.roundRect(i*c+(c-s)/2,r*c+(c-h)/2,s,h,[0,R,R,0]);x.fill();}}

/* ---------- look inside ---------- */
const TXT={home:['The arm in front, five sections beside it.',"The studio's first screen: the arm in 3D and five sections"],drive:['Every joint, live. Drag the arm itself or use the sliders.','The Drive section: the arm with its joint angles and sliders'],sort:['One black button starts it. The counts follow every cube.','The Sort section: the arm sorting colored cubes from the belt'],lab:['Tune how each joint moves, and see why.','The Lab section with a step response chart'],build:['Every wire, where it really goes. Get one wrong and it tells you.','The Build section: the Arduino, breadboard and wires in 3D']};
const tabs=$$('.ap-t button'),apM=$('apM'),apV=$('apV');let tabI=0;
function mark(){const b=tabs[tabI];apM.style.width=b.offsetWidth+'px';apM.style.transform=`translateX(${b.offsetLeft}px)`;}
async function showTab(n,focus){
  const b=tabs[n],s=b.dataset.s,dir=Math.sign(n-tabI);if(!dir)return;tabI=n;tabs.forEach(x=>{x.setAttribute('aria-selected',x===b);x.tabIndex=x===b?0:-1;});if(focus)b.focus();mark();$('apP').textContent=TXT[s][0];
  const pic=apV.lastElementChild.cloneNode(true),img=pic.querySelector('img');img.loading='eager';pic.querySelector('source').srcset=`images/arm/in-${s}-p.webp`;img.src=`images/arm/in-${s}-d.webp`;img.alt=TXT[s][1];
  try{await img.decode();}catch{}if(tabI!==n)return;
  const old=[...apV.children];pic.style.setProperty('--from',(calm?0:dir*36)+'px');pic.className='in';apV.append(pic);pic.getBoundingClientRect();pic.className='';setTimeout(()=>old.forEach(o=>o.remove()),450);
}
tabs.forEach((b,i)=>{b.tabIndex=i?-1:0;b.onclick=()=>showTab(i);b.onkeydown=e=>{const d={ArrowRight:1,ArrowLeft:-1}[e.key];if(d)showTab((i+d+tabs.length)%tabs.length,true);};});

/* ---------- tuning: P and D on a motor 1/(s(0.08s+1)), the kind of model the Lab uses ---------- */
const tnP=$('tnP'),tnK=$('tnK'),TN={y:[],p:0};
function tuneSim(){
  const P=+tnP.value,K=+tnK.value/100,t=.08,h=.002,N=750;let y=0,v=0,max=0,last=0;TN.y=[];
  for(let i=0;i<=N;i++){if(i%5===0)TN.y.push(y);if(y>max)max=y;if(Math.abs(y-1)>.05)last=i*h;v+=(P*(1-y)-(1+K)*v)/t*h;y+=v*h;}
  $('tnO').textContent=Math.round(Math.max(0,max-1)*100)+'%';$('tnT').textContent=last>=1.49?'too long':last.toFixed(2)+' s';
  for(const r of [tnP,tnK])r.style.setProperty('--f',(r.value-r.min)/(r.max-r.min)*100+'%');tuneDraw();
}
function tuneDraw(){const n=Math.max(1,Math.round(TN.p*(TN.y.length-1))),X=i=>8+i/(TN.y.length-1)*624,Y=v=>320-v*210;let d='';for(let i=0;i<=n;i++)d+=(i?'L':'M')+X(i).toFixed(1)+' '+Y(TN.y[i]).toFixed(1);$('tnC').setAttribute('d',d);$('tnD').setAttribute('cx',X(n));$('tnD').setAttribute('cy',Y(TN.y[n]));}
for(const r of [tnP,tnK])r.addEventListener('input',()=>{TN.p=1;TN.used=true;tuneSim();});
tuneSim();

/* ---------- one loop for everything that follows the scroll ---------- */
const S={stage:$('stage'),try:$('try'),sort:$('sort'),build:$('build'),foot:$('foot'),ft:$('ftA'),duo,phone:$('phS'),tune:$('tune')},w1=D.querySelector('[data-w1]'),w2=D.querySelector('[data-w2]'),mq=$('mq'),mqP=[...mq.children],heroB=$('heroB'),bfoot=$('bfoot');
const phones=[...$('phS').children];let mqW=[1,1],lastY=0,raf=0,lastT=performance.now();const sm={};
const soft=(k,v)=>{if(sm[k]==null||calm||Math.abs(v-sm[k])>.5)sm[k]=v;else sm[k]+=(v-sm[k])*.16;if(Math.abs(v-sm[k])<.0004)sm[k]=v;else busy=true;return sm[k];};
let busy=false;
const seen=r=>r.top<H+2&&r.bottom>-2,prog=r=>clamp(-r.top/Math.max(1,r.height-H),0,1);
const pinBox=r=>({left:0,top:r.top>0?r.top:Math.min(0,r.bottom-H),width:W,height:H});
function frame(){
  raf=0;busy=false;const n=performance.now(),dt=clamp((n-lastT)/1000,0,.3);lastT=n;now=(n-t0)/1000;
  const r={};for(const k in S)r[k]=S[k].getBoundingClientRect();const jobs=[];
  if(seen(r.stage)){const p=soft('h',prog(r.stage)),a=ease(seg(p,.24,.5)),far=small?1.15:.62;
    w1.style.transform=`translate3d(${(-a*W*far).toFixed(1)}px,0,0)`;w2.style.transform=`translate3d(${(a*W*far).toFixed(1)}px,0,0)`;
    heroB.style.opacity=1-seg(p,.05,.16);heroB.style.visibility=p>.16?'hidden':'';
    mq.style.opacity=seg(p,.36,.5)*(1-seg(p,.94,1));mqP.forEach((m,i)=>{const d=+m.dataset.dir,x=((p*1.5+(calm?0:now*.02))*mqW[i]*.5)%mqW[i];m.style.transform=`translate3d(${(d<0?-x:x-mqW[i]).toFixed(1)}px,0,0)`;});
    if(!calm)busy=true;if(G)jobs.push(()=>hero(p,pinBox(r.stage),r.stage));}
  if(seen(r.try)){let m=false;for(let k=dt;k>0;k-=.02)m=stepTry(Math.min(k,.02))||m;if(m)busy=true;if(G){const b=playBox();jobs.push(()=>tryScene(b,b));}}
  if(seen(r.sort)){const p=soft('s',prog(r.sort));if(G)jobs.push(()=>sorting(p,pinBox(r.sort),r.sort));}
  if(seen(r.build)){const p=soft('b',prog(r.build));bfoot.style.opacity=small?1:seg(p,.45,.58);if(G)jobs.push(()=>explode(p,pinBox(r.build),r.build));}
  if(seen(r.duo)&&G)jobs.push(()=>rooms(dt));
  if(seen(r.phone)&&!calm){const p=soft('p',clamp((H-r.phone.top)/(H+r.phone.height),0,1));phones.forEach((m,i)=>{m.style.transform=`translate3d(0,${((i===1?-1:1)*(p-.5)*-70+(i===1?-14:14)).toFixed(1)}px,0)`;});}
  if(seen(r.tune)&&!TN.used){const p=calm?1:soft('t',ease(seg((H-$('tnS').getBoundingClientRect().top)/H,.25,.95)));if(p!==TN.p){TN.p=p;tuneDraw();}}
  if(seen(r.foot)&&G){if(!calm)busy=true;const p=clamp((H-r.foot.top)/r.foot.height,0,1);jobs.push(()=>footer(p,{left:r.ft.left,top:r.ft.top-r.ft.height*.12,width:r.ft.width,height:r.ft.height*1.2},r.foot));}
  if(seen(fanS.getBoundingClientRect())){const f=fanS.getBoundingClientRect();fan(fanAt(soft('f',prog(f))),calm?1:ease(clamp((H-f.top-H*.12)/(H*.5),0,1)));}
  for(const f of flips){const b=f.c.getBoundingClientRect();if(seen(b))drawFlip(f,clamp((H-b.top)/(H*.5+b.height*.5),0,1));}
  if(G&&(jobs.length||G.dirty)){G.r.setScissor(0,0,G.cw,G.ch);G.r.clear();G.r.autoClear=false;jobs.forEach(j=>{G.r.clearDepth();j();});G.dirty=jobs.length>0;if(jobs.length)R.classList.add('gl-on');}
  R.classList.toggle('at-hero',r.stage.bottom>H&&scrollY<H*.5);
  let lt=$$('.lite').some(s=>{const b=s.getBoundingClientRect();return b.top<42&&b.bottom>42;});
  for(const f of flips){const b=f.c.getBoundingClientRect(),dk=f.k==='#000';if(b.top<42&&b.bottom>42)lt=dk?b.top+b.height*.6>42:b.top+b.height*.6<42;}
  top.classList.toggle('on-lite',lt);
  const y=scrollY;if(Math.abs(y-lastY)>6||y<H){top.classList.toggle('away',y>lastY&&y>H*.6);lastY=y;}
  if(busy&&!D.hidden)kick();
}
function kick(){if(!raf)raf=requestAnimationFrame(frame);}
function size(){W=R.clientWidth;H=S.stage.querySelector('.pin').offsetHeight;small=W<=900;sizeFlip();sizeGL();mqW=mqP.map(p=>p.firstElementChild.offsetWidth);mark();kick();}
let lw=innerWidth;addEventListener('resize',()=>{if(touch&&innerWidth===lw)return;lw=innerWidth;size();});
addEventListener('scroll',kick,{passive:true});D.addEventListener('visibilitychange',()=>{lastT=performance.now();kick();});
size();D.fonts?.ready.then(size);
function start(){t0=performance.now();try{init();}catch(e){G=null;console.warn(e);}kick();}
if(D.readyState==='complete')setTimeout(start,30);else addEventListener('load',()=>setTimeout(start,30));
if(/^(localhost|127)/.test(location.hostname))window.__land={T,get G(){return G},sm,kick};

/* ---------- the Android app: the link downloads the file by itself, this panel says so and shows how to install it ---------- */
{const dl=D.querySelector('#dl'),qr=dl.querySelector('canvas');let drawn=false;
 D.querySelector('#apk').addEventListener('click',()=>{
   dl.showModal();dl.scrollTop=0;D.querySelector('#dlH').focus({preventScroll:true});
   fetch('/files/MS_ARM.apk',{method:'HEAD'}).then(r=>{const n=+r.headers.get('content-length');if(r.ok&&n>1e6)D.querySelector('#dlS').textContent=(n/1e6).toFixed(1)+' MB';}).catch(()=>{});
   if(drawn||!qr.checkVisibility())return;drawn=true;
   import('/vendor/qrcode/qrcode.js').then(({default:qrcode})=>{const q=qrcode(0,'M');q.addData('https://maded.studio/files/MS_ARM.apk');q.make();
     const n=q.getModuleCount(),g=qr.getContext('2d');qr.width=qr.height=n*8;for(let y=0;y<n;y++)for(let x=0;x<n;x++)if(q.isDark(y,x))g.fillRect(x*8,y*8,8,8);}).catch(()=>{D.querySelector('#dlQ').hidden=true;});
 });
 D.querySelector('#dlX').addEventListener('click',()=>dl.close());
 dl.addEventListener('click',e=>{if(e.target===dl)dl.close();});}
