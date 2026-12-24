/* MS ARM Studio landing page. One WebGL canvas sits behind the words; each scene draws the same arm into its own part of the screen.
   Nothing is drawn while no scene is visible or nothing moves. */
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { buildArm, buildCell, mesh, beltTex, BINS, BELT, CUBE, COLORS, DEG, ik, clamp, lerp } from './arm-studio-model.js?v=7';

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
  A.ready.then(async()=>{if(small)await import('/ms-arm/light.js').then(m=>m.lighten(A.arm)).catch(()=>{});G.dirty=true;G.warm=0;G.ready=true;kick();},()=>R.classList.add('no-gl'));
  G={hid:false,ready:false,warm:0,r,scene,key,rim,A,C,ground,slab,cubes,ring,cam:new THREE.PerspectiveCamera(26,1,2,70),ray:new THREE.Raycaster()};
  size();
}
/* The canvas is higher than the screen by PAD above and below. Beside scrolling parts it hangs on the page itself (place('page')), so the
   3D moves with the words however fast you scroll; while a part stands still on the screen, so does the canvas. G.off: screen top to canvas top. */
const PAD=touch?220:140,SHARP=[1.75,1.4,1.1];let sharp=0,fine=0;const FINE=[2.5,2,1.5];$('gl').style.cssText=`top:${-PAD}px;height:calc(100lvh + ${2*PAD}px)`;
function sizeGL(){if(!G)return;const c=$('gl');G.cw=c.clientWidth;G.ch=c.clientHeight;G.off??=PAD;G.r.setPixelRatio(Math.min(devicePixelRatio||1,G.fine?FINE[fine]:SHARP[sharp]));G.r.setSize(G.cw,G.ch,false);G.dirty=true;}
function place(pinned){const st=$('gl').style;if(pinned){G.off=PAD;if(G.at!=='pin'){G.at='pin';st.position='fixed';st.top=-PAD+'px';st.transform='';}return;}
  const y=Math.min(scrollY-PAD,D.body.offsetHeight-G.ch);G.off=scrollY-y;if(G.at!==y){if(typeof G.at!=='number'){st.position='absolute';st.top='0';}G.at=y;st.transform=`translate3d(0,${y}px,0)`;}}
/* aim the renderer at a box of the screen, cut off at clip; false when nothing of it can be seen */
function window3(box,clip){const y1=Math.max(-G.off,clip.top),y2=Math.min(G.ch-G.off,clip.bottom);if(y2<=y1)return false;
  const x1=Math.max(0,box.left),x2=Math.min(G.cw,box.left+box.width),up=G.ch-G.off;G.r.setViewport(box.left,up-box.top-box.height,box.width,box.height);G.r.setScissor(x1,up-y2,x2-x1,y2-y1);return true;}
const V=(x,y,z)=>new THREE.Vector3(x,y,z),tmp=V(0,0,0);
/* ---------- on a phone every 3D scene answers to the hand that holds it ----------
   TL.x and TL.y (-1 to 1) are how far the phone is turned left-right and tilted up-down from how it was held a moment ago; that
   resting place slowly follows, so any way of holding the phone works. orbit() then moves the eye a little, like looking around the object. */
const TL={x:0,y:0,tx:0,ty:0,last:0},tq=new THREE.Quaternion(),tb=new THREE.Quaternion(),td=new THREE.Quaternion(),te=new THREE.Euler(),AWAY=V(0,0,0),UP=V(0,1,0),SIDE=V(0,0,0);
function tilted(e){
  if(e.beta==null||e.gamma==null||D.hidden)return;
  tq.setFromEuler(te.set(e.beta*DEG,e.gamma*DEG,(e.alpha||0)*DEG,'ZXY'));const n=performance.now(),dt=(n-TL.last)/1000;TL.last=n;
  if(dt>1)tb.copy(tq);else tb.slerp(tq,1-Math.exp(-dt/5));        // first reading, or back after a pause: this is the new resting place
  td.copy(tb).invert().multiply(tq);if(td.w<0)td.set(-td.x,-td.y,-td.z,-td.w);
  const s=(screen.orientation?.angle||0)*DEG,x=2*td.x,y=2*td.y,c=Math.cos(s),i=Math.sin(s),soft=v=>Math.tanh(v/(24*DEG));
  TL.tx=soft(-(x*i+y*c));TL.ty=soft(x*c-y*i);
  if(Math.abs(TL.tx-TL.x)+Math.abs(TL.ty-TL.y)>.012)kick();
}
if(touch&&!calm)addEventListener('deviceorientation',tilted,{passive:true});
const turned=()=>TL.last?` perspective(1100px) rotateX(${(-TL.y*7).toFixed(2)}deg) rotateY(${(-TL.x*11).toFixed(2)}deg)`:'';
function orbit(p,t,k=1){if(!TL.x&&!TL.y)return p;AWAY.subVectors(p,t).applyAxisAngle(UP,TL.x*.32*k);SIDE.crossVectors(UP,AWAY).normalize();
  return p.copy(AWAY.applyAxisAngle(SIDE,-TL.y*.16*k)).add(t);}
/* a pinned part is laid out for the small phone screen; when the browser's bars slide away it sits in the middle of the taller screen, and
   box.e is the strip above and below it that the 3D also fills, at the same scale */
function taller(c,fov,box){c.fov=2*Math.atan(Math.tan(fov/2*DEG)*box.height/(box.height-2*(box.e||0)))/DEG;c.aspect=box.width/box.height;c.clearViewOffset();}
/* draw the world into a rectangle of the page (box), cut off at clip */
function draw(box,clip,view,show){
  if(!window3(box,clip))return;
  G.ground.visible=show==='light';G.C.cell.visible=G.slab.visible=show==='cell';
  G.rim.intensity=show==='light'?0:1.5;G.A.mats.servo.color.setHex(show==='none'?0x2b2d31:0x1c1e21);G.key.intensity=show==='light'?2.1:2.4;
  const c=G.cam;taller(c,view.fov||26,box);if(view.dx||view.dy)c.setViewOffset(box.width,box.height,-(view.dx||0)*box.width,-(view.dy||0)*(box.height-2*(box.e||0)),box.width,box.height);
  c.position.copy(orbit(view.p,view.t));c.lookAt(view.t);c.updateProjectionMatrix();c.updateMatrixWorld();
  G.r.render(G.scene,c);
}
const heldPos=()=>G.A.tcpObj.getWorldPosition(tmp);
function pose(j,held){G.A.applyPose(j,held);G.scene.updateMatrixWorld(true);}
/* a list of [time, joints] → joints at time p; every joint eases like a servo */
function along(keys,p){let i=0;while(i<keys.length-2&&p>=keys[i+1][0])i++;const [a,A]=keys[i],[b,B]=keys[i+1],k=ease(seg(p,a,b)),o={};for(const n in A)o[n]=lerp(A[n],B[n],k);return o;}
const at=(yaw,r,y,grip)=>({...ik(yaw,r,y),grip});

/* ---------- scenes ---------- */
const heroK=[[0,at(0,2.49,1.05,1)],[.06,at(0,2.49,1.05,1)],[.26,at(0,2.49,.17,1)],[.33,at(0,2.49,.17,0)],[.36,at(0,2.49,.17,0)],[.6,at(-14,2.39,2.2,0)],[1,at(-45,2.59,1.75,0)]];
/* the start: IN.go and IN.arm run by themselves in time once the film is scrolled away, so nobody can stop at an empty screen */
const IN={go:0,arm:0,on:false,first:true},land=t=>1-(1-t)**4;
// every part flies in from the left or the right, turning, from the foot up to the gripper
const SWING=-.95,swing=t=>SWING*(1-land(t));
function assemble(t){const cs=Math.cos(swing(t)),sn=Math.sin(swing(t));APART.forEach(([ks],i)=>{const u=1-land(seg(t,i*.029,.44+i*.029));for(const k of ks.split(' ')){const x=(i%2?1:-1)*(small?5.2:9)*u;G.A.shift(k,x*cs,(i%3-1)*1.1*u,-x*sn);if(u>0)G.A.spin(k,(i%2?-1:1)*3.6*u,.35,.5,1);}});}
function hero(p,box,clip){
  const j=along(heroK,p),bt=IN.arm;
  if(!calm&&p<.1){const w=1-seg(p,.04,.1);j.yaw+=Math.sin(now*.9)*3*w;j.el+=Math.sin(now*1.3)*1.4*w;j.grip=clamp(j.grip-(.5+.5*Math.sin(now*1.7))*.25*w,0,1);}
  const held=p>=.33;pose(j,held);if(bt<1){assemble(bt);G.scene.updateMatrixWorld(true);}
  G.cubes.forEach((c,i)=>c.visible=i===0);const c=G.cubes[0];c.material.color.set(0xf04800);
  if(held){c.position.copy(heldPos());c.rotation.y=j.yaw*DEG;}else{const k=1-land(seg(bt,.6,1)),x=(small?6:12)*k;c.position.set(2.49+x*Math.cos(swing(bt)),CUBE/2,-x*Math.sin(swing(bt)));c.rotation.y=k*5;}
  G.ring.visible=false;
  const z=ease(seg(p,.5,1)),d=(small?21:13.2)*lerp(1.12,1,land(bt)),v={fov:small?22:24,p:V(lerp(1.2,2.6,z),lerp(2.5,3.0,z),lerp(d,d*.74,z)),t:V(small?.82:lerp(.95,.85,z),lerp(1.12,1.35,z),0),dx:small?0:-.02,dy:small?-.1:-.03}
  // while the arm builds itself, the eye swings around it
  if(bt<1){v.p.sub(v.t).applyAxisAngle(UP,swing(bt)).add(v.t);}
  draw(box,clip,v,'none');if(bt<1)G.A.reset();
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
const apart=e=>{for(const [ks,x,y,z] of APART)for(const k of ks.split(' '))G.A.shift(k,x*e,y*e,z*e);};
const tags=[...$('tags').children],lines=[...$('lead').children];
function explode(p,box,clip){
  const e=ease(seg(p,.06,.42))*(1-ease(seg(p,.93,1))*.0),j={yaw:lerp(-30,-8,ease(p)),sh:104,el:-12,grip:lerp(.2,.9,e)};
  pose(j,false);apart(e);
  G.scene.updateMatrixWorld(true);G.cubes.forEach(c=>c.visible=false);G.ring.visible=false;
  const d=small?27:16.8,view={fov:25,p:V(2.2,3.1,d),t:V(.55,1.55,0),dx:small?0:.06,dy:small?.02:.02};
  draw(box,clip,view,'none');
  // one line from each label to the part it names; phones show one label at a time
  ['006','servoG','servoE','servoS','012'].forEach((k,i)=>{G.A.spot(k,tmp.set(0,1,0)).project(G.cam);
    const x=(tmp.x+1)/2*box.width,y=(1-tmp.y)/2*box.height-box.e,g=tags[i],l=lines[i];
    const o=small?seg(p,.34+i*.12,.36+i*.12)*(i<4?1-seg(p,.44+i*.12,.46+i*.12):1):seg(p,.3+i*.05,.38+i*.05);
    const X=small?parseFloat(getComputedStyle(heroB).left):box.width*.82,Y=small?H*.285:box.height*[.17,.31,.45,.59,.75][i];
    g.style.opacity=l.style.opacity=o;g.style.transform=`translate(${X.toFixed(1)}px,${Y.toFixed(1)}px)`;
    l.setAttribute('d',small?`M${X+6} ${Y+48}V${y.toFixed(1)}H${x.toFixed(1)}`:`M${X-10} ${Y+10}H${(X-46).toFixed(1)}L${x.toFixed(1)} ${y.toFixed(1)}`);});
  G.A.reset();
}
let px=0,py=0,fx=0,fy=0;addEventListener('pointermove',e=>{px=e.clientX/W*2-1;py=e.clientY/H*2-1;kick();},{passive:true});
function footer(p,box,clip){
  fx=lerp(fx,calm?0:touch?TL.x:px,.07);fy=lerp(fy,calm?0:touch?TL.y:py,.07);
  const k=ease(seg(p,.35,.95)),j=at(-22+fx*18+(calm?0:Math.sin(now*.7)*4),lerp(2.14,2.44,k),lerp(.7,1.9,k)-fy*.3,0);
  pose(j,true);G.ring.visible=false;G.cubes.forEach((c,i)=>c.visible=i===0);const c=G.cubes[0];c.material.color.set(0xf04800);c.position.copy(heldPos());c.rotation.y=j.yaw*DEG;
  draw(box,clip,{fov:24,p:V(3,3,small?10.5:9.4),t:V(1.05,1.3,0)},'none');
}

/* ---------- the VR box ---------- */
const vrT=$('vrT'),VB={},EYE=.32;                       // half the distance between the eyes: 1 unit is about 10 cm
const slabShape=(w,h,r,s=new THREE.Shape())=>{const x=w/2,y=h/2;s.moveTo(-x+r,-y);s.lineTo(x-r,-y);s.absarc(x-r,-y+r,r,-Math.PI/2,0);s.lineTo(x,y-r);s.absarc(x-r,y-r,r,0,Math.PI/2);s.lineTo(-x+r,y);s.absarc(-x+r,y-r,r,Math.PI/2,Math.PI);s.lineTo(-x,-y+r);s.absarc(-x+r,-y+r,r,Math.PI,Math.PI*1.5);return s;};
function makeBox(){
  const s=new THREE.Scene(),g=new THREE.Group();s.environment=G.scene.environment;s.add(g);
  const key=new THREE.DirectionalLight(0xfffaf2,2);key.position.set(3,6,6);s.add(key);const rim=new THREE.DirectionalLight(0xffffff,2.2);rim.position.set(-5,4,-6);s.add(rim);
  const M=(c,r=.5,m=0)=>new THREE.MeshStandardMaterial({color:c,roughness:r,metalness:m}),white=M(0xf3f3f1,.42),dark=M(0x141416,.6),soft=M(0x1b1b1e,.95),orange=M(0xff5a14,.42);
  const add=(geo,m,x=0,y=0,z=0)=>{const o=new THREE.Mesh(geo,m);o.position.set(x,y,z);g.add(o);return o;};
  const slab=(w,h,r,d,b,hole)=>{const p=slabShape(w-2*b,h-2*b,r-b);if(hole)p.holes.push(hole);const q=new THREE.ExtrudeGeometry(p,{depth:d-2*b,bevelThickness:b,bevelSize:b,bevelSegments:5,curveSegments:20});q.translate(0,0,b);return q;};
  // from front to back: the tray that holds the phone, the body, the soft edge for the face
  add(slab(1.86,.98,.24,.2,.05),white,0,0,.34);add(slab(1.8,.92,.22,.06,.01),dark,0,0,.3);
  const face=add(slab(1.3,.5,.12,.03,.012),dark,0,0,.53);face.material=M(0x0b0b0d,.18);
  const mk=new THREE.Shape();mk.moveTo(-.13,-.12);mk.lineTo(.01,-.12);mk.absarc(.01,0,.12,-Math.PI/2,Math.PI/2);mk.lineTo(-.13,.12);add(new THREE.ExtrudeGeometry(mk,{depth:.012,bevelEnabled:false,curveSegments:24}),orange,0,0,.558);
  const inner=slabShape(1.58,.72,.2);add(slab(1.86,.98,.26,.72,.06,inner),white,0,0,-.4);
  // the nose goes in from below
  const pad=slabShape(1.84,.96,.27);const nose=new THREE.Path();const hole=slabShape(1.5,.66,.2,nose);pad.holes.push(hole);
  add(new THREE.ExtrudeGeometry(pad,{depth:.1,bevelThickness:.05,bevelSize:.03,bevelSegments:6,curveSegments:20}),soft,0,0,-.54);
  add(new THREE.PlaneGeometry(1.7,.84),M(0x101012,.9),0,0,-.412).rotation.y=Math.PI;
  const rt=VB.rt=new THREE.WebGLRenderTarget(small?1024:1536,small?512:768,{type:THREE.HalfFloatType,samples:4});
  const c=D.createElement('canvas');c.width=c.height=256;const x=c.getContext('2d'),gr=x.createRadialGradient(128,128,106,128,128,128);gr.addColorStop(0,'rgba(0,0,0,0)');gr.addColorStop(1,'rgba(0,0,0,.85)');x.fillStyle=gr;x.fillRect(0,0,256,256);const edge=new THREE.CanvasTexture(c);
  for(const e of [0,1]){                                      // e 0 is the left eye: it sits at +x, because we look at the box from behind
    const X=e?-.38:.38,geo=new THREE.CircleGeometry(.3,64),uv=geo.attributes.uv;for(let i=0;i<uv.count;i++)uv.setX(i,(uv.getX(i)+e)/2);
    const l=add(geo,new THREE.MeshBasicMaterial({map:rt.texture,color:new THREE.Color(1.17,1.17,1.17)}),X,0,-.44);l.rotation.y=Math.PI;
    const v=add(new THREE.CircleGeometry(.3,64),new THREE.MeshBasicMaterial({map:edge,transparent:true}),X,0,-.442);v.rotation.y=Math.PI;
    const ring=add(new THREE.CylinderGeometry(.335,.335,.2,64,1,true),M(0x232327,.5),X,0,-.35);ring.rotation.x=Math.PI/2;
    const lip=add(new THREE.TorusGeometry(.318,.02,16,72),M(0x2b2b30,.35),X,0,-.45);lip.castShadow=false;
  }
  for(const e of [-1,1]){const k=add(new THREE.CylinderGeometry(.11,.11,.07,40),orange,e*.95,0,.02);k.rotation.z=Math.PI/2;}
  // straps, they fade when you come close to the lenses
  const sm=VB.strap=new THREE.MeshStandardMaterial({color:0x232327,roughness:.95,side:THREE.DoubleSide,transparent:true});
  const band=(pts,w,up)=>{const cv=new THREE.CatmullRomCurve3(pts),N=60,pos=[],idx=[];for(let i=0;i<=N;i++){const p=cv.getPoint(i/N);pos.push(p.x-up.x*w/2,p.y-up.y*w/2,p.z,p.x+up.x*w/2,p.y+up.y*w/2,p.z);if(i<N){const a=i*2;idx.push(a,a+1,a+2,a+1,a+3,a+2);}}const q=new THREE.BufferGeometry();q.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));q.setIndex(idx);q.computeVertexNormals();add(q,sm);};
  band([V(-.93,0,-.2),V(-1.0,.02,-.7),V(-.82,.05,-1.4),V(-.3,.08,-1.85),V(.3,.08,-1.85),V(.82,.05,-1.4),V(1.0,.02,-.7),V(.93,0,-.2)],.26,V(0,1,0));
  band([V(0,.48,-.2),V(0,.74,-.6),V(0,.8,-1.1),V(0,.55,-1.6),V(0,.18,-1.86)],.26,V(1,0,0));
  Object.assign(VB,{s,g,cam:new THREE.PerspectiveCamera(26,1,.05,40)});
}
/* what both eyes see: the arm on a light floor. half(e) says where each eye is drawn */
const SKY=new THREE.Color(0xe9ebef);let gaze=null;
function gazeRing(){const m=(c,o)=>new THREE.MeshBasicMaterial({color:c,opacity:o,transparent:true,depthTest:false,depthWrite:false,side:THREE.DoubleSide}),a=(g,c,o,n)=>{const q=new THREE.Mesh(g,m(c,o));q.renderOrder=n;q.visible=false;q.frustumCulled=false;G.scene.add(q);return q;};
  const grid=new THREE.GridHelper(24,24,0xc4c8cf,0xd3d6dc);grid.position.y=.002;grid.visible=false;G.scene.add(grid);
  gaze={grid,back:a(new THREE.RingGeometry(.027,.036,40),0x0c0d0f,.28,20),fill:a(new THREE.RingGeometry(.027,.036,60,1,Math.PI/2,-Math.PI*2),0xf0560c,1,21),dot:a(new THREE.CircleGeometry(.006,16),0x0c0d0f,.75,22)};}
function eyes(c,full,far,half){
  if(!gaze)gazeRing();const d=c.getWorldDirection(tmp).clone(),p=c.position.clone(),right=V(1,0,0).applyQuaternion(c.quaternion);
  G.ground.visible=gaze.grid.visible=true;G.C.cell.visible=G.slab.visible=false;G.rim.intensity=0;G.key.intensity=2.1;G.scene.background=SKY;
  gaze.dot.visible=true;gaze.back.visible=gaze.fill.visible=full>0;gaze.fill.geometry.setDrawRange(0,Math.round(full*60)*6);
  for(const q of [gaze.dot,gaze.back,gaze.fill]){q.position.copy(p).addScaledVector(d,far);q.quaternion.copy(c.quaternion);q.scale.setScalar(far);}
  const auto=G.r.shadowMap.autoUpdate;for(const e of [0,1]){c.position.copy(p).addScaledVector(right,e?EYE:-EYE);c.updateMatrixWorld();half(e);G.r.render(G.scene,c);G.r.shadowMap.autoUpdate=false;}
  G.r.shadowMap.autoUpdate=auto;c.position.copy(p);G.scene.background=null;gaze.grid.visible=gaze.dot.visible=gaze.back.visible=gaze.fill.visible=false;
}
const VPOS=V(5.6,2.05,3),VSEE=V(1.35,1.15,0),vCube=V(2.36,CUBE/2,.62),VY=polarOf(vCube),vCam=new THREE.PerspectiveCamera(66,1,.5,60);
function polarOf(v){return{r:Math.hypot(v.x,v.z),yaw:Math.atan2(-v.z,v.x)/DEG};}
const vrK=[[0,at(18,2.3,1.6,1)],[.66,at(18,2.3,1.6,1)],[.75,at(VY.yaw,VY.r,.95,1)],[.81,at(VY.yaw,VY.r,CUBE/2,1)],[.84,at(VY.yaw,VY.r,CUBE/2,0)],[.96,at(24,2.45,1.7,0)],[1,at(24,2.45,1.7,0)]];
let vx=0,vy=0;
function vrScene(p,box,clip){
  if(!VB.s)makeBox();
  const turn=ease(seg(p,.1,.42)),zoom=ease(seg(p,.4,.62)),held=p>=.835,j=along(vrK,p);if(touch){vx=TL.x;vy=TL.y;}else{vx=lerp(vx,calm?0:px,.08);vy=lerp(vy,calm?0:py,.08);if(Math.abs(vx-px)+Math.abs(vy-py)>.01&&!calm)busy=true;}
  if(turn>.25){                                               // the picture inside the lenses
    pose(j,held);G.ring.visible=false;const spots=[vCube,V(2.9,CUBE/2,-.1),V(2.1,CUBE/2,-1.4)];G.cubes.forEach((c,i)=>{c.visible=true;c.material.color.set(COLORS[ORDER[i]]);if(i===0&&held){c.position.copy(heldPos());c.rotation.y=j.yaw*DEG;}else{c.position.copy(spots[i]);c.rotation.y=0;}});
    const look=V(0,0,0).lerpVectors(VSEE,vCube,ease(seg(p,.44,.54))*(1-ease(seg(p,.86,.98))*.7));look.x+=0;look.y-=vy*.5;look.z-=vx*.9;
    vCam.aspect=1;vCam.fov=66;vCam.position.copy(VPOS);vCam.lookAt(look);vCam.updateProjectionMatrix();vCam.updateMatrixWorld();
    G.r.setRenderTarget(VB.rt);const w=VB.rt.width/2,h=VB.rt.height;
    eyes(vCam,p<.7?seg(p,.55,.67):0,VPOS.distanceTo(vCube)-.3,e=>{VB.rt.viewport.set(e*w,0,w,h);VB.rt.scissor.set(e*w,0,w,h);VB.rt.scissorTest=true;G.r.setRenderTarget(VB.rt);});
    G.r.setRenderTarget(null);
  }
  const f=calm?0:Math.sin(now*.9)*.03*(1-zoom),c=VB.cam,bh=box.height-2*(box.e||0),asp=box.width/bh;
  VB.g.rotation.set(lerp(.14,0,turn)+vy*(touch?.2:.06)*(1-zoom),lerp(-.62,Math.PI,turn)-(touch?vx*.34:-vx*.14)*(1-zoom),lerp(-.05,0,turn));VB.g.position.y=f;VB.strap.opacity=1-seg(p,.36,.46);VB.strap.visible=VB.strap.opacity>0;
  // close enough that both lenses fill the width
  const near=.44+(small?1.44:1.56)/2/(Math.tan(13*DEG)*Math.min(asp,1.62)),d=lerp(small?6.7/Math.min(1,asp*1.42):6.6,near,zoom);
  taller(c,26,box);const tall=bh>box.width,low=tall&&bh<700?.045:0,dx=tall?0:lerp(.19,0,ease(seg(p,.3,.6))),dy=tall?.09+low:lerp(.02,-.02,zoom);c.setViewOffset(box.width,box.height,-dx*box.width,-dy*bh,box.width,box.height);
  c.near=Math.max(.05,d-2.2);c.far=d+8;c.position.set(0,lerp(.35,0,turn),d);c.lookAt(0,0,0);c.updateProjectionMatrix();
  if(window3(box,clip))G.r.render(VB.s,c);
}

/* ---------- hand control: the hand plays a short loop, the arm copies it a moment later ---------- */
const hdH=$('hdH'),hdA=$('hdA'),hdL=[...$('hdL').children],HN={t:0,dir:1};let hdNow=0;
// time, side, height, pinch, fist. The next loop goes the other way, so the cube comes back
const HK=[[0,1,1,0,0],[.7,1,1,0,0],[1.6,1,0,0,0],[2,1,0,1,0],[2.2,1,0,1,0],[3.1,1,1,1,0],[4.5,-1,1,1,0],[5.4,-1,0,1,0],[5.8,-1,0,0,0],[6.6,-1,1,0,0],[7,-1,1,0,1],[7.7,-.25,.85,0,1],[8.4,-1,1,0,1],[8.8,-1,1,0,0],[9.6,-1,1,0,0]],HT=9.6;
function handAt(t){t=clamp(t,0,HT);let i=0;while(i<HK.length-2&&t>=HK[i+1][0])i++;const a=HK[i],b=HK[i+1],k=ease(seg(t,a[0],b[0]));return a.map((v,n)=>lerp(v,b[n],k));}
async function loadHand(){
  const b=await (await fetch('files/ms-hand.bin')).arrayBuffer(),n=1360,g=new THREE.BufferGeometry();let o=0;const take=(T,k)=>{const a=new T(b.slice(o,o+k*T.BYTES_PER_ELEMENT));o+=k*T.BYTES_PER_ELEMENT;return a;};
  const mats=take(Float32Array,400);g.setAttribute('position',new THREE.BufferAttribute(take(Float32Array,n*3),3));g.setAttribute('normal',new THREE.BufferAttribute(take(Int8Array,n*3),3,true));
  const J=take(Uint8Array,n*4),Wt=take(Uint8Array,n*4);g.setAttribute('skinIndex',new THREE.BufferAttribute(J,4));g.setAttribute('skinWeight',new THREE.BufferAttribute(Wt,4,true));g.setIndex(new THREE.BufferAttribute(take(Uint16Array,6942),1));
  // thumb and index finger wear the color: these two close the gripper
  const col=new Float32Array(n*3),A=new THREE.Color(0x27272b),B=new THREE.Color(OR),c=new THREE.Color();for(let i=0;i<n;i++){let w=0;for(let k=0;k<4;k++)if([3,4,8,9].includes(J[i*4+k]))w+=Wt[i*4+k]/255;c.copy(A).lerp(B,ease(seg(w,.35,.65))).toArray(col,i*3);}
  g.setAttribute('color',new THREE.BufferAttribute(col,3));
  const world=[...Array(25)].map((_,i)=>new THREE.Matrix4().fromArray(mats,i*16)),bones=world.map(()=>new THREE.Bone()),up=i=>i===0?-1:[1,5,10,15,20].includes(i)?0:i-1;
  world.forEach((m,i)=>{const l=i?world[up(i)].clone().invert().multiply(m):m.clone();l.decompose(bones[i].position,bones[i].quaternion,bones[i].scale);if(i)bones[up(i)].add(bones[i]);});
  const skin=new THREE.SkinnedMesh(g,new THREE.MeshStandardMaterial({vertexColors:true,roughness:.5}));skin.frustumCulled=false;skin.add(bones[0]);skin.bind(new THREE.Skeleton(bones,world.map(m=>m.clone().invert())),new THREE.Matrix4());
  const s=new THREE.Scene(),turn=new THREE.Group(),hand=new THREE.Group();s.environment=G.scene.environment;s.environmentIntensity=.8;const k=new THREE.DirectionalLight(0xfffaf2,2.6);k.position.set(3,5,4);s.add(k);const r=new THREE.DirectionalLight(0xffffff,2);r.position.set(-4,3,-3);s.add(r);
  skin.rotation.z=Math.PI;skin.scale.setScalar(10);turn.add(skin);hand.add(turn);s.add(hand);   // fingers up, 1 unit is 10 cm
  Object.assign(HN,{sc:s,hand,turn,bones,base:bones.map(b=>b.quaternion.clone()),cam:new THREE.PerspectiveCamera(26,1,2,12)});if(G)G.dirty=true;kick();
}
const EU=new THREE.Euler(),QU=new THREE.Quaternion(),bend=(i,x,y=0,z=0)=>HN.bones[i].quaternion.copy(HN.base[i]).multiply(QU.setFromEuler(EU.set(x*DEG,y*DEG,z*DEG)));
function fingers(pinch,fist){
  const m=(a,b,c)=>lerp(lerp(a,b,pinch),c,fist);
  bend(6,-m(6,43,78),m(0,-7,0));bend(7,-m(8,72,95));bend(8,-m(5,23,60));
  bend(1,-m(0,22,30),0,m(0,-15,-22));bend(2,-m(0,37,38));bend(3,-m(0,1,48));
  [[11,12,13,20],[16,17,18,26],[21,22,23,32]].forEach(([a,b,c,k],i)=>{bend(a,-m(8+i*2,k,80));bend(b,-m(10,k+6,96));bend(c,-m(6,16,58));});
}
const HC=V(0,.1,0);
function handScene(dt){
  if(!calm){HN.t+=dt;busy=true;if(HN.t>HT){HN.t-=HT;HN.dir=-HN.dir;}}else HN.t=3.4;
  const dir=HN.dir,h=handAt(HN.t),t2=HN.t-.16,a=handAt(t2),fist=a[4]>.5,held=t2>1.95&&t2<5.5;
  // while the hand is a fist, the arm stays where it was
  const side=(t2>6.6?-1:a[1])*dir,high=t2>6.6?1:a[2],j=at(side*24,2.4,lerp(CUBE/2+.01,1.5,high),1-a[3]);pose(j,held);
  G.ring.visible=false;G.cubes.forEach((c,i)=>c.visible=i===0);const c=G.cubes[0];c.material.color.set(0xf04800);
  if(held){c.position.copy(heldPos());c.rotation.y=j.yaw*DEG;}else{const y=24*(t2<3?dir:-dir)*DEG;c.position.set(Math.cos(y)*2.4,CUBE/2,-Math.sin(y)*2.4);c.rotation.y=y;}
  const b=hdA.getBoundingClientRect();draw(b,b,{fov:24,p:V(9.6,3.4,3.1),t:V(.95,1.3,0),dy:.03},'light');
  const k=h[4]>.5?2:h[3]>.5?1:0;if(k!==hdNow){hdNow=k;hdL.forEach((l,i)=>l.classList.toggle('on',i===k));}
  if(!HN.sc)return;
  fingers(h[3],h[4]);const r=hdH.getBoundingClientRect(),x=h[1]*dir;HN.hand.position.set(x*.45,lerp(-.5,-.04,h[2]),0);HN.turn.rotation.set(0,(-46-x*10)*DEG,-x*7*DEG);
  const cm=HN.cam;cm.aspect=r.width/r.height;cm.position.set(0,.1,small?5.4:5.6);orbit(cm.position,HC,1.2);cm.lookAt(HC);cm.updateProjectionMatrix();
  if(!window3(r,r))return;G.r.clearDepth();G.r.render(HN.sc,cm);
}
new IntersectionObserver((e,o)=>{if(!e.some(x=>x.isIntersecting))return;o.disconnect();const go=()=>G?loadHand().catch(()=>{}):setTimeout(go,300);go();},{rootMargin:'150% 0px'}).observe($('hands'));

/* ---------- a game controller and a phone take turns ---------- */
const pdL=[...$('pdL').children],pdE=[$('pdP'),$('pdA'),$('pdF')],PD={t:0,who:0,on:[1,0]},PT=7.6;
const PK=[[0,1,1,0],[.5,1,1,0],[1.4,1,0,0],[1.8,1,0,1],[2.1,1,0,1],[3,1,1,1],[4.5,-1,1,1],[5.4,-1,0,1],[5.8,-1,0,0],[6.7,-1,1,0],[PT,-1,1,0]];
function padAt(t){t=clamp(t,0,PT);let i=0;while(i<PK.length-2&&t>=PK[i+1][0])i++;const a=PK[i],b=PK[i+1],k=ease(seg(t,a[0],b[0]));return a.map((v,n)=>lerp(v,b[n],k));}
async function loadPads(){
  // the controller of the second film: six smooth parts, made by pad_film_model.py (layout in its header)
  const b=await (await fetch('files/ms-pad-film.bin')).arrayBuffer(),hd=new Uint32Array(b,0,13),up4=x=>x+3&~3,geo=[];let at4=52;
  for(let k=0;k<hd[0];k++){
    const n=hd[1+k*2],m=hd[2+k*2],g=new THREE.BufferGeometry(),raw=new Int16Array(b,at4,n*3),pos=new Float32Array(n*3);for(let i=0;i<n*3;i++)pos[i]=raw[i]/16000;
    g.setAttribute('position',new THREE.BufferAttribute(pos,3));g.setAttribute('normal',new THREE.BufferAttribute(new Int8Array(b,at4+n*6,n*3),3,true));at4+=up4(n*9);
    g.setIndex(new THREE.BufferAttribute(new Uint16Array(b,at4,m),1));at4+=up4(m*2);geo.push(g);
  }
  const s=new THREE.Scene();s.environment=G.scene.environment;s.environmentIntensity=.85;const k=new THREE.DirectionalLight(0xfffaf2,2.6);k.position.set(2.5,6,4);s.add(k);const r=new THREE.DirectionalLight(0xffffff,1.6);r.position.set(-4,3,-3);s.add(r);
  const M=(c,ro)=>new THREE.MeshStandardMaterial({color:c,roughness:ro}),shell=M(0xd3d3d0,.4),blk=M(0x141416,.34),rub=M(0x1a1a1c,.62),gloss=M(0x0b0b0d,.12),orange=M(0xe84000,.4);
  const pad=new THREE.Group(),put=(p,geo,mat,x,y,z)=>{const o=new THREE.Mesh(geo,mat);o.position.set(x,y,z);p.add(o);return o;},cyl=(r,h)=>{const q=new THREE.CylinderGeometry(r,r,h,48);q.rotateX(Math.PI/2);return q;};
  put(pad,geo[0],shell,0,0,0);put(pad,geo[1],gloss,0,0,0);put(pad,geo[2],blk,0,0,0);
  const stick=(x,y)=>{const q=new THREE.Group();q.position.set(x,y,.085);pad.add(q);put(q,geo[3],rub,0,0,0);put(q,new THREE.SphereGeometry(.104,40,20),blk,0,0,-.055).scale.z=.75;put(pad,new THREE.TorusGeometry(.13,.0075,10,64),blk,x,y,.158);return q;};
  PD.sl=stick(-.4,.12);PD.sr=stick(.205,-.115);
  put(pad,geo[4],blk,-.205,-.115,.15);put(pad,cyl(.113,.012),blk,-.205,-.115,.127);
  const print=(w,h,f)=>{const v=D.createElement('canvas');v.width=w;v.height=h;f(v.getContext('2d'));const q=new THREE.CanvasTexture(v);q.colorSpace=THREE.SRGBColorSpace;q.anisotropy=4;return new THREE.MeshBasicMaterial({map:q,transparent:true,toneMapped:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2});};
  PD.btn={};for(const [t,x,y] of [['Y',0,.098],['X',-.098,0],['B',.098,0],['A',0,-.098]]){const q=new THREE.Group();q.position.set(.4+x,.12+y,.14);pad.add(q);put(q,geo[5],t==='A'?orange:blk,0,0,0);
    put(q,new THREE.PlaneGeometry(.066,.066),print(96,96,x=>{x.fillStyle='#ecece9';x.font='700 72px "Inter Tight",sans-serif';x.textAlign='center';x.textBaseline='middle';x.fillText(t,48,52);}),0,0,.0375);PD.btn[t]=q;}
  for(const x of [-.105,.105])put(pad,new RoundedBoxGeometry(.072,.038,.04,5,.018),blk,x,.115,.165);
  put(pad,cyl(.074,.03),blk,0,.235,.158);
  put(pad,new THREE.PlaneGeometry(.1,.1*100/292),print(292,100,x=>{x.fillStyle='#ff5a1f';x.fill(new Path2D('M26.4 0L133.6 0L160 26.4L160 100L138 100L138 35.6L124.4 22L35.6 22L22 35.6L22 100L0 100L0 26.4ZM205.6 39L271.6 39L292 59.4L292 79.6L271.6 100L176 100L198 78L262.4 78L270 70.4L270 68.6L262.4 61L196.4 61L176 40.6L176 20.4L196.4 0L292 0L270 22L205.6 22L198 29.6L198 31.4ZM69 36L91 36L91 78L69 100Z'));}),0,.235,.1745);
  pad.scale.setScalar(1.12);
  /* an iPhone lying on its side, 1 unit = 90 mm: titanium frame, black glass, island, buttons. The glass, its black edge and the picture are one
     surface that ignores the depth of the frame behind it: on real phones the two fought and the screen flickered dark. */
  const ph=new THREE.Group(),slab=(w,h,r)=>{const q=new THREE.Shape(),x=w/2,y=h/2,c=r*.42;q.moveTo(-x+r,-y);q.lineTo(x-r,-y);q.bezierCurveTo(x-c,-y,x,-y+c,x,-y+r);q.lineTo(x,y-r);q.bezierCurveTo(x,y-c,x-c,y,x-r,y);q.lineTo(-x+r,y);q.bezierCurveTo(-x+c,y,-x,y-c,-x,y-r);q.lineTo(-x,-y+r);q.bezierCurveTo(-x,-y+c,-x+c,-y,-x+r,-y);return q;};
  const metal=new THREE.MeshStandardMaterial({color:0xb5afa6,roughness:.32,metalness:.95}),fg=new THREE.ExtrudeGeometry(slab(1.6,.76,.13),{depth:.066,bevelThickness:.012,bevelSize:.012,bevelSegments:4,curveSegments:18});fg.translate(0,0,-.033);
  put(ph,fg,metal,0,0,0);const knob=(w,x,y)=>put(ph,new RoundedBoxGeometry(w,.02,.034,3,.009),metal,x,y,0);knob(.075,-.47,-.394);knob(.13,-.3,-.394);knob(.13,-.13,-.394);knob(.2,-.24,.394);
  const cv=PD.cv=D.createElement('canvas');cv.width=small?640:896;cv.height=Math.round(cv.width*GH/1024);PD.tx=new THREE.CanvasTexture(cv);PD.tx.colorSpace=THREE.SRGBColorSpace;PD.tx.generateMipmaps=false;PD.tx.minFilter=THREE.LinearFilter;
  const gg=new THREE.ShapeGeometry(slab(1.6,.76,.13),18),uv=gg.attributes.uv,gp=gg.attributes.position;for(let n=0;n<uv.count;n++)uv.setXY(n,gp.getX(n)/1.6+.5,gp.getY(n)/.76+.5);
  put(ph,gg,new THREE.MeshBasicMaterial({map:PD.tx,color:new THREE.Color(1.22,1.22,1.22),depthTest:false}),0,0,.046).renderOrder=2;
  const hp=new THREE.Group(),hf=new THREE.Group();hp.add(pad);hf.add(ph);s.add(hp,hf);Object.assign(PD,{hp,hf,cam:new THREE.PerspectiveCamera(24,1,3,9)});PD.sc=s;if(G)G.dirty=true;kick();
}
const GH=486;   // height of the phone's glass when it is 1024 wide
function phoneScreen(lx,ly,ry,grip){
  const key=[lx,ly,ry].map(v=>Math.round(v*40))+'|'+grip;if(key===PD.key)return;PD.key=key;
  const x=PD.cv.getContext('2d'),pill=(a,b,w,h,c)=>{x.fillStyle=c;x.beginPath();x.roundRect(a,b,w,h,Math.min(w,h)/2);x.fill();},disc=(cx,cy,r,c)=>pill(cx-r,cy-r,r*2,r*2,c);
  x.setTransform(PD.cv.width/1024,0,0,PD.cv.width/1024,0,0);x.fillStyle='#000';x.fillRect(0,0,1024,GH);x.fillStyle='#f4f4f6';x.beginPath();x.roundRect(17,17,990,GH-34,68);x.fill();
  pill(32,GH/2-54,34,108,'#000');pill(382,GH-34,260,8,'#0b0b0d');
  disc(232,250,142,'#fff');disc(232,250,106,'#e6e6ec');disc(232+lx*62,250-ly*62,64,OR);
  disc(806,250,142,'#fff');pill(756,144,100,212,'#e6e6ec');disc(806,250-ry*60,58,'#0b0b0d');
  pill(414,292,196,88,grip?OR:'#0b0b0d');x.fillStyle='#fff';x.font='700 38px "Inter Tight",sans-serif';x.textAlign='center';x.textBaseline='middle';x.fillText(grip?'Open':'Grip',512,338);
  x.fillStyle='#0b0b0d';x.font='700 84px "Inter Tight",sans-serif';x.fillText('MS',512,168);PD.tx.needsUpdate=true;
}
const PC=V(0,0,0);
function padScene(dt){
  if(!calm){PD.t+=dt;busy=true;if(PD.t>PT){PD.t-=PT;PD.who^=1;}}else PD.t=2.6;
  const t=PD.t,w=PD.who,dir=w?-1:1,a=padAt(t-.1),held=t>1.8&&t<5.55,j=at(a[1]*dir*24,2.4,lerp(CUBE/2+.01,1.5,a[2]),1-a[3]);pose(j,held);
  G.ring.visible=false;G.cubes.forEach((c,i)=>c.visible=i===0);const c=G.cubes[0];c.material.color.set(0xf04800);
  if(held){c.position.copy(heldPos());c.rotation.y=j.yaw*DEG;}else{const y=24*(t<3?dir:-dir)*DEG;c.position.set(Math.cos(y)*2.4,CUBE/2,-Math.sin(y)*2.4);c.rotation.y=y;}
  const bA=pdE[1].getBoundingClientRect();draw(bA,bA,{fov:24,p:V(11.4,3.6,1.2),t:V(1,1.3,0),dy:.03},'light');
  if(PD.shown!==w){PD.shown=w;pdL.forEach((l,i)=>l.classList.toggle('on',i===w));}
  if(!PD.sc)return;
  const p1=padAt(t+.06),p0=padAt(t-.06),sx=clamp((p1[1]-p0[1])/.12/2,-1,1)*dir,sy=clamp((p1[2]-p0[2])/.12/1.6,-1,1),gr=p1[3]!==p0[3],kk=calm?1:1-Math.exp(-dt*7);
  for(const i of [0,1])PD.on[i]=lerp(PD.on[i],i===w?1:0,kk);const [A,B]=PD.on,bob=calm?0:Math.sin(now*1.1)*.025;
  PD.sl.rotation.set(0,sx*.42*(w?0:1),0);PD.sr.rotation.set(-sy*.42*(w?0:1),0,0);PD.btn.A.position.z=.14-(gr&&!w?.018:0);phoneScreen(w?sx:0,0,w?sy:0,w?a[3]>.5:false);
  const cm=PD.cam;cm.position.set(0,.1,5.4);orbit(cm.position,PC,1.2);cm.lookAt(PC);
  [[PD.hp,pdE[0],A,.3,sx*(w?0:1)],[PD.hf,pdE[2],B,-.3,sx*(w?1:0)]].forEach(([g,el,o,ry,tilt],i)=>{
    PD.hp.visible=i===0;PD.hf.visible=i===1;g.position.y=lerp(-.16,.04,o)+bob*(i?1:-1);g.rotation.set(lerp(-.95,-.6,o),ry+tilt*.1,-tilt*.12);g.scale.setScalar(lerp(.86,1,o));
    const r=el.getBoundingClientRect();if(!window3(r,r))return;cm.aspect=r.width/r.height;const need=2.05/cm.aspect;cm.fov=2*Math.atan(Math.max(need,small?1.3:1.5)/2/5.4)/DEG;cm.updateProjectionMatrix();
    G.r.clearDepth();G.r.render(PD.sc,cm);});
}
new IntersectionObserver((e,o)=>{if(!e.some(x=>x.isIntersecting))return;o.disconnect();const go=()=>G?loadPads().catch(()=>{}):setTimeout(go,300);go();},{rootMargin:'150% 0px'}).observe($('pads'));

/* ---------- what else it can do ---------- */
const moreS=$('more'),moL=[...$('moL').children],moP=$('moP'),MO={now:0};
const MOT=['See all 19 printed parts, and put it back together.','Move it, save each pose, press play. A saved move also goes to a friend as a code.','It finds its own P, I and D. In simulation, eight tries took the error from 12.5 mm to 0.8 mm.','One button shows the arm, sorting, PID and VR, step by step.'];
moL.forEach((l,i)=>{l.classList.toggle('on',!i);l.firstElementChild.onclick=()=>{const r=moreS.getBoundingClientRect();scrollTo({top:scrollY+r.top+(r.height-H)*(i+.5)/4,behavior:calm?'instant':'smooth'});};});
const HOME=at(0,2.35,1.75,.6),cyl=(yaw,y,r=2.35)=>V(Math.cos(yaw*DEG)*r,y,-Math.sin(yaw*DEG)*r);
const TRY=4,wob=(a,k)=>{const e=[.34,.17,.07,0][k];return[19*Math.cos(a)+e*30*(Math.sin(2*a+1)*.6+.35),1.4+.6*Math.sin(a)+e*(Math.cos(3*a)*.7-.4*Math.sin(2*a))];};
const SAVE=[[-26,.75,1],[-14,2.1,1],[14,1.95,0],[27,.8,0]];
function makeMore(){
  const tube=(pts,r,c)=>{const m=new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts),140,r,8),new THREE.MeshBasicMaterial({color:c}));m.visible=false;G.scene.add(m);return m;},turnOf=k=>[...Array(73)].map((_,i)=>cyl(...wob(i/72*2*Math.PI+Math.PI/2,k)));
  MO.goal=tube(turnOf(3),.009,0xffffff);MO.tries=[0,1,2,3].map(k=>tube(turnOf(k),.017,OR));MO.path=tube([...Array(61)].map((_,i)=>{const j=savedAt(i/60*3);return cyl(j[0],j[1]);}),.01,0x8a8a92);
  MO.dots=SAVE.map(([y,h])=>{const m=new THREE.Mesh(new THREE.SphereGeometry(.07,24,16),new THREE.MeshBasicMaterial({color:OR}));m.position.copy(cyl(y,h));m.visible=false;G.scene.add(m);return m;});
}
function savedAt(x){const i=Math.min(2,Math.floor(x)),k=ease(x-i);return SAVE[i].map((v,n)=>lerp(v,SAVE[i+1][n],k));}
const mixJ=(a,b,k)=>{const o={};for(const n in a)o[n]=lerp(a[n],b[n],k);return o;};
function more(p,box,clip){
  if(!MO.goal)makeMore();const x=clamp(p,0,.9999)*4,i=Math.floor(x),q=x-i;if(i!==MO.now){MO.now=i;moL.forEach((l,k)=>l.classList.toggle('on',k===i));moP.textContent=MOT[i];}
  G.cubes.forEach(c=>c.visible=false);G.ring.visible=false;let j=HOME,e=0,a=0;const io=ease(seg(q,.02,.14))*(1-ease(seg(q,.88,1)));
  if(i===0)e=ease(seg(q,.08,.42))*(1-ease(seg(q,.68,.96)));
  if(i===1){const s=q<.55?seg(q,.14,.5)*3:seg(q,.62,.88)*3,[y,h,g]=savedAt(s);j=mixJ(HOME,at(y,2.35,h,g),q<.55?io:q<.62?1:io);if(q>=.55&&q<.62){const b=savedAt(lerp(3,0,ease(seg(q,.55,.62))));j=at(b[0],2.35,b[1],b[2]);}
    MO.dots.forEach((d,k)=>{d.visible=q<.55?s>=k-.02&&q>.13:io>.02;d.scale.setScalar(q>.62&&Math.abs(s-k)<.12?1.7:1);});MO.path.visible=q>.6&&io>.02;MO.path.geometry.setDrawRange(0,Math.floor(140*s/3)*48);}
  if(i===2){const s=seg(q,.12,.9)*TRY,k=Math.min(TRY-1,Math.floor(s)),u=s-k,[y,h]=wob(u*2*Math.PI+Math.PI/2,k);const on=q>.06;j=mixJ(HOME,at(y,2.35,h,.1),ease(seg(q,.02,.12))*(1-ease(seg(q,.92,1))));MO.goal.visible=on;
    MO.tries.forEach((m,n)=>{m.visible=on&&n<=k&&s>0;m.material.color.set(n===k?OR:['#5a5a62','#85858d','#b9b9c0','#fff'][n]);m.geometry.setDrawRange(0,n===k?Math.floor(140*u)*48:Infinity);});}
  if(i===3){a=ease(seg(q,.05,.95))*150;const b=Math.sin(Math.PI*seg(q,.1,.6));j=mixJ(HOME,at(0,2.45,.9,.1),b);}
  if(i===1||i===2)a=io*52;
  pose(j,false);if(e)apart(e);G.scene.updateMatrixWorld(true);
  const A=(80-a)*DEG,d=small?22:15.5,back=lerp(1,1.14,e);draw(box,clip,{fov:25,p:V(.7+Math.cos(A)*d*back,3.1,Math.sin(A)*d*back),t:V(lerp(.85,.55,e),1.5,0),dx:small?0:.2,dy:small?.19:.02},'none');
  if(e)G.A.reset();for(const m of [MO.goal,MO.path,...MO.tries,...MO.dots])m.visible=false;
}

/* one arm on two screens: you move it on the phone, the one far away follows a moment later, like over the internet */
const duo=$('duo'),dvL=$('dvL'),dvP=$('dvP'),DU={x:0,y:.5,on:false,cur:at(-14,2.3,1.5,.9),far:at(-14,2.3,1.5,.9)};
$('duoSay').textContent=touch?'Slide your finger here. The arm follows.':'Move across here. The arm follows.';
duo.addEventListener('pointermove',e=>{const b=duo.getBoundingClientRect();DU.x=clamp((e.clientX-b.left)/b.width*2-1,-1,1);DU.y=clamp((e.clientY-b.top)/b.height,0,1);DU.on=true;kick();});
for(const n of ['pointerleave','pointercancel'])duo.addEventListener(n,()=>{DU.on=false;kick();});
const sig=[...$('sig').children],SG={t:0,w:0,on:0};
function signal(dt){                                          // your moves travel from the phone to the arm
  const b=duo.getBoundingClientRect(),l=dvL.parentElement.getBoundingClientRect(),p=dvP.parentElement.getBoundingClientRect();
  if(b.width!==SG.w){SG.w=b.width;const x1=p.left+p.width/2-b.left,x2=l.left+l.width/2-b.left,y1=p.top-b.top-8,y2=l.top-b.top-8,up=Math.min(y1,y2)-(small?62:128);SG.up=p.top>l.bottom;sig[0].setAttribute('d',SG.up?`M${x1} ${y1}V${dvL.closest('.dv').getBoundingClientRect().bottom-b.top+10}`:`M${x1} ${y1}C${x1} ${up} ${x2} ${up} ${x2} ${y2}`);SG.n=sig[0].getTotalLength();}
  SG.t+=dt*.42;SG.on=clamp(SG.on+(dt?dt*4:-.05),0,1);const s=small?5:7;
  sig.slice(1).forEach((m,i)=>{const n=SG.up?2:5;if(i>=n){m.style.opacity=0;return;}const k=calm&&!DU.on?(i+.5)/n:(SG.t+i/n)%1,o=sig[0].getPointAtLength(k*SG.n);m.setAttribute('d',`M${-s} ${-s*.86}H0A${s*.86} ${s*.86} 0 0 1 0 ${s*.86}H${-s}Z`);m.setAttribute('transform',`translate(${o.x.toFixed(1)} ${o.y.toFixed(1)}) rotate(${SG.up?-90:180})`);m.style.opacity=Math.min(1,k*8,(1-k)*8)*(calm?1:.25+.75*SG.on);});
}
function rooms(dt){
  const auto=!DU.on&&!calm,x=auto?Math.sin(now*.7):DU.x,y=auto?.5+.4*Math.sin(now*.47+1):DU.y,g=at(clamp(-x*42,-44,44),2.25+.25*Math.cos(x*1.4),lerp(2.2,.55,y),auto?(Math.sin(now*.9)>0?1:.1):.9);
  const a=1-Math.exp(-dt*6),b=1-Math.exp(-dt*4);let m=auto?1:0;for(const k in DU.cur){if(!isFinite(g[k]))continue;DU.cur[k]+=(g[k]-DU.cur[k])*a;DU.far[k]+=(DU.cur[k]-DU.far[k])*b;m+=Math.abs(g[k]-DU.far[k])>.05?1:0;}
  if(m)busy=true;G.cubes.forEach(c=>c.visible=false);G.ring.visible=false;signal(m?dt:0);
  // the eye follows the arm a little, so it stays in the middle of the screen whichever way it turns
  for(const [el,j,x,y,z,f,h] of [[dvL,DU.far,4.6,1.9,8.6,24,1.52],[dvP,DU.cur,7.7,3.3,13,30.5,1.5]]){pose(j,false);const n=Math.hypot(x,z),h0=heldPos(),side=lerp(.4,((h0.x*z-h0.z*x)/n-.75)/2,.6),t=V(side*z/n,h,-side*x/n),r=el.getBoundingClientRect();
    draw(r,r,{fov:f,p:V(t.x+x,t.y+y,t.z+z),t},'light');}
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
  const f=(Math.round(a)%n5+n5)%n5;if(f!==front){front=f;cards.forEach((c,i)=>c.setAttribute('aria-pressed',i===f));marks.forEach((m,i)=>m.classList.toggle('on',i===f));}}
/* they turn by themselves until you touch them: tap a card or swipe */
const FA={to:0,at:0,mine:calm,x:0,moved:false},turnTo=n=>{FA.to=n;kick();};
cards.forEach((c,i)=>c.onclick=()=>{if(FA.moved)return;FA.mine=true;const d=((i-FA.to)%n5+n5*1.5)%n5-n5/2;turnTo(FA.to+(Math.abs(d)<.1?1:Math.round(d)));});
{const h=$('hand');h.addEventListener('pointerdown',e=>{FA.x=e.clientX;FA.moved=false;FA.down=true;});
 h.addEventListener('pointermove',e=>{if(FA.down&&Math.abs(e.clientX-FA.x)>34){FA.down=false;FA.moved=FA.mine=true;turnTo(FA.to+(e.clientX<FA.x?1:-1));}});for(const n of ['pointerup','pointercancel','pointerleave'])h.addEventListener(n,()=>{FA.down=false;});}
setInterval(()=>{const r=$('hand').getBoundingClientRect();if(!FA.mine&&!D.hidden&&r.top<H*.7&&r.bottom>H*.3)turnTo(FA.to+1);},3200);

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
const TXT={home:['The arm in front, five sections beside it.',"The studio's first screen: the arm in 3D and five sections"],drive:['Every joint, live. Drag the arm itself or use the sliders.','The Drive section: the arm with its joint angles and sliders'],sort:['One black button starts it. The counts follow every cube.','The Sort section: the arm sorting colored cubes from the belt'],lab:['Tune how each joint moves, and see why.','The Lab section with a step response chart'],present:['One button turns it into a presentation, step by step.','The presentation: the arm full screen with one line of text'],build:['Every wire, where it really goes. Get one wrong and it tells you.','The Build section: the Arduino, breadboard and wires in 3D']};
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
const S={stage:$('stage'),try:$('try'),sort:$('sort'),vr:$('vr'),hd:$('hd'),pd:$('pd'),more:moreS,build:$('build'),foot:$('foot'),ft:$('ftA'),duo,phone:$('phS'),tune:$('tune')},w1=D.querySelector('[data-w1]'),w2=D.querySelector('[data-w2]'),mq=$('mq'),mqP=[...mq.children],heroB=$('heroB'),bfoot=$('bfoot');
const FILM=.5,filmP=$('film'),filmV=$('filmBox'),filmB=$('filmB'),filmD=$('filmDn'),front0=S.stage.querySelector('.front');   // FILM: how many screens of scrolling pass before the arm moves on
const phones=[...$('phS').children];let mqW=[1,1],lastY=0,raf=0,lastT=performance.now();const sm={};
const soft=(k,v)=>{if(sm[k]==null||calm||Math.abs(v-sm[k])>.5)sm[k]=v;else sm[k]+=(v-sm[k])*(1-Math.exp(-DT*(touch?18:11)));if(Math.abs(v-sm[k])<.0004)sm[k]=v;else busy=true;return sm[k];};
let busy=false,DT=.016,slow=0,runs=0;
const seen=r=>r.top<H+PAD&&r.bottom>-PAD,PINS=['stage','sort','vr','more','build'],prog=r=>clamp(-r.top/Math.max(1,r.height-H),0,1);
const pins=$$('.pin');let MID=0;   // half of what the screen is taller than the pinned parts
const pinBox=r=>({left:0,top:(r.top>MID?r.top:Math.min(MID,r.bottom-H))-MID,width:W,height:H+2*MID,e:MID}),pinClip=r=>{const b=pinBox(r);return{top:Math.max(r.top,b.top),bottom:Math.min(r.bottom,b.top+b.height)};};
function frame(){
  const wasBusy=busy;raf=0;busy=false;const n=performance.now(),dt=clamp((n-lastT)/1000,0,.3);lastT=n;now=(n-t0)/1000;DT=Math.min(dt,.05);
  if(TL.last){const k=1-Math.exp(-DT*9);TL.x+=(TL.tx-TL.x)*k;TL.y+=(TL.ty-TL.y)*k;if(Math.abs(TL.tx-TL.x)+Math.abs(TL.ty-TL.y)>.006)busy=true;}
  // too slow for this device: draw a little less sharp
  if(wasBusy&&dt<.25){slow+=dt;if(++runs===45){if(slow/45>.0205){if(G?.fine){if(fine<FINE.length-1){fine++;sizeGL();}}else if(sharp<SHARP.length-1){sharp++;sizeGL();}}slow=runs=0;}}else slow=runs=0;
  const r={};for(const k in S)r[k]=S[k].getBoundingClientRect();const jobs=[];
  const mid=Math.round(soft('mid',clamp((innerHeight-H)/2,0,90)));if(mid!==MID){MID=mid;for(const e of pins)e.style.top=mid+'px';for(const k in S)r[k]=S[k].getBoundingClientRect();}
  if(G)place(PINS.some(k=>r[k].top<=MID&&r[k].bottom>=H+MID));
  if(seen(r.stage)){
    // a little scrolling sends the film away; the words and the arm come in by themselves, then the arm plays its part (p 0 to 1)
    const s=soft('h',clamp(-r.stage.top/H,0,99)),p=clamp((s-FILM)/Math.max(.1,r.stage.height/H-1-FILM),0,1),a=ease(seg(p,.24,.5)),far=small?1.15:.62;
    IN.on=s>(IN.on?.06:.14);const t=IN.on?1:0,run=(v,up,dn)=>calm||IN.first?t:clamp(v+(t?DT/up:-DT/dn),0,1);
    IN.go=run(IN.go,1.5,.6);if(G?.ready)IN.arm=run(IN.arm,2.3,.6);IN.first=false;if(IN.go!==t||(G?.ready&&IN.arm!==t))busy=true;
    const g=IN.go,away=ease(seg(g,0,.3)),gone=away>=1;
    filmP.style.display=gone?'none':'';                          // out of the way, the film also stops playing
    if(!gone){filmV.style.opacity=(1-away).toFixed(3);filmB.style.opacity=filmD.style.opacity=1-seg(g,0,.12);filmP.style.background=g?'none':'';}
    const side=(b,e)=>(1-land(seg(g,b,e)))*W*1.05,off=a*W*far,L=side(.1,.8)+off,O=side(.18,.88)+off;front0.style.visibility=g?'visible':'hidden';
    w1.style.visibility=w2.style.visibility=g?'visible':'hidden';w1.style.transform=`translate3d(${(-L).toFixed(1)}px,0,0)`;w2.style.transform=`translate3d(${O.toFixed(1)}px,0,0)`;
    heroB.children[0].style.transform=`translate3d(${(-side(.34,.95)).toFixed(1)}px,0,0)`;heroB.children[1].style.transform=side(.4,1)?`translate3d(${side(.4,1).toFixed(1)}px,0,0)`:'';
    glShow(g>0);
    heroB.style.opacity=1-seg(p,.05,.16);heroB.style.visibility=p>.16?'hidden':'';
    mq.style.opacity=seg(p,.36,.5)*(1-seg(p,.94,1));mqP.forEach((m,i)=>{const d=+m.dataset.dir,x=((p*1.5+(calm?0:now*.02))*mqW[i]*.5)%mqW[i];m.style.transform=`translate3d(${(d<0?-x:x-mqW[i]).toFixed(1)}px,0,0)`;});
    // while only the film shows, the arm is drawn a few times to get it ready, then waits
    if(g||G&&G.warm<4){if(!calm)busy=true;if(G){G.warm++;jobs.push(()=>hero(p,pinBox(r.stage),pinClip(r.stage)));}}}
  else{glShow(true);IN.go=IN.arm=1;IN.on=true;}
  if(seen(r.try)){let m=false;for(let k=dt;k>0;k-=.02)m=stepTry(Math.min(k,.02))||m;if(m)busy=true;if(G){const b=playBox();jobs.push(()=>tryScene(b,b));}}
  if(seen(r.sort)){const p=soft('s',prog(r.sort));if(G)jobs.push(()=>sorting(p,pinBox(r.sort),pinClip(r.sort)));}
  if(seen(r.vr)){const p=soft('v',prog(r.vr)),a=H>W?0:seg(p,.24,.36);vrT.style.opacity=1-a;vrT.style.visibility=a===1?'hidden':'';if(!calm&&p<.6)busy=true;if(G)jobs.push(()=>vrScene(p,pinBox(r.vr),pinClip(r.vr)));}
  if(seen(r.hd)&&G)jobs.push(()=>handScene(dt));
  if(seen(r.pd)&&G)jobs.push(()=>padScene(dt));
  if(seen(r.more)&&G){const p=soft('m',prog(r.more));jobs.push(()=>more(p,pinBox(r.more),pinClip(r.more)));}
  if(seen(r.build)){const p=soft('b',prog(r.build));bfoot.style.opacity=small?1:seg(p,.45,.58);if(G)jobs.push(()=>explode(p,pinBox(r.build),pinClip(r.build)));}
  if(G){const f=r.duo.top<H*.8&&r.duo.bottom>H*.2;if(f!==!!G.fine){G.fine=f;slow=runs=0;sizeGL();}}
  if(seen(r.duo)&&G)jobs.push(()=>rooms(dt));
  if(seen(r.phone)&&!calm){const p=soft('p',clamp((H-r.phone.top)/(H+r.phone.height),0,1));phones.forEach((m,i)=>{m.style.transform=`translate3d(0,${((i===1?-1:1)*(p-.5)*-70+(i===1?-14:14)).toFixed(1)}px,0)${turned()}`;});}
  if(seen(r.tune)&&!TN.used){const p=calm?1:soft('t',ease(seg((H-$('tnS').getBoundingClientRect().top)/H,.25,.95)));if(p!==TN.p){TN.p=p;tuneDraw();}}
  if(seen(r.foot)&&G){if(!calm)busy=true;const p=clamp((H-r.foot.top)/r.foot.height,0,1);jobs.push(()=>footer(p,{left:r.ft.left,top:r.ft.top-r.ft.height*.12,width:r.ft.width,height:r.ft.height*1.2},r.foot));}
  if(seen(fanS.getBoundingClientRect())){const f=fanS.getBoundingClientRect();if(calm||Math.abs(FA.to-FA.at)<.002)FA.at=FA.to;else{FA.at+=(FA.to-FA.at)*(1-Math.exp(-Math.min(dt,.05)*8));busy=true;}fan(FA.at,calm?1:ease(clamp((H-f.top-H*.12)/(H*.5),0,1)));if(TL.last)$('hand').style.transform=turned();}
  for(const f of flips){const b=f.c.getBoundingClientRect();if(seen(b))drawFlip(f,clamp((H-b.top)/(H*.5+b.height*.5),0,1));}
  if(G&&(jobs.length||G.dirty)){G.r.autoClear=false;G.r.setScissor(0,0,G.cw,G.ch);G.r.clear();jobs.forEach(j=>{G.r.clearDepth();j();});G.dirty=jobs.length>0;if(jobs.length)R.classList.add('gl-on');}
  R.classList.toggle('at-hero',r.stage.bottom>H&&scrollY<H*1.4);
  let lt=$$('.lite').some(s=>{const b=s.getBoundingClientRect();return b.top<42&&b.bottom>42;});
  for(const f of flips){const b=f.c.getBoundingClientRect(),dk=f.k==='#000';if(b.top<42&&b.bottom>42)lt=dk?b.top+b.height*.6>42:b.top+b.height*.6<42;}
  top.classList.toggle('on-lite',lt);
  const y=scrollY;if(Math.abs(y-lastY)>6||y<H){top.classList.toggle('away',y>lastY&&y>H*.6);lastY=y;}
  if(busy&&!D.hidden)kick();
}
// only the film may hide the 3D; every other part of the page always shows it
function glShow(on){if(G&&G.hid===on){G.hid=!on;const g=$('gl').style;g.transition='none';g.opacity=on?'':'0';}}
function kick(){if(!raf)raf=requestAnimationFrame(frame);}
function size(){W=R.clientWidth;H=S.stage.querySelector('.pin').offsetHeight;small=W<=900;sizeFlip();sizeGL();mqW=mqP.map(p=>p.firstElementChild.offsetWidth);mark();kick();}
let lw=innerWidth;addEventListener('resize',()=>{if(touch&&innerWidth===lw)return;lw=innerWidth;size();});
addEventListener('scroll',kick,{passive:true});D.addEventListener('visibilitychange',()=>{lastT=performance.now();kick();});
size();D.fonts?.ready.then(size);
function start(){t0=performance.now();try{init();}catch(e){G=null;R.classList.add('no-gl');console.warn(e);}kick();}
// the 3D starts with the first touch, scroll, key or mouse move after load (the film covers the page until then),
// so a visit that only opens the page, or a speed test, never pays for WebGL
const EV=['pointerdown','pointermove','touchstart','wheel','scroll','keydown'];let armed=0;
function go(){if(armed>1)return;armed=2;EV.forEach(n=>removeEventListener(n,go,true));start();}
function arm(){if(armed)return;armed=1;
  // the arm's model files load now (network only), so the 3D is ready soon after the first touch
  for(const u of ['files/ms-parts.bin?v=2','/ms-arm/arm-light.bin?v=1'])fetch(u,{priority:'low'}).catch(()=>{});
  EV.forEach(n=>addEventListener(n,go,{passive:true,capture:true}));if(scrollY>H*.5||calm)go();}
if(D.readyState==='complete')setTimeout(arm,30);else addEventListener('load',()=>setTimeout(arm,30));
if(/^(localhost|127)/.test(location.hostname))window.__land={T,FA,get sharp(){return sharp+(G?.fine?'/fine '+fine:'')},HN,PD,TL,IN,get G(){return G},sm,kick};

/* ---------- the Android app: the link downloads the file by itself, this panel says so and shows how to install it ---------- */
{const dl=D.querySelector('#dl'),qr=dl.querySelector('canvas');let drawn=false;
 // an iPhone can't install the Android file: there the button opens the same app in the browser
 const ios=/iPhone|iPad|iPod/.test(navigator.userAgent)||navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1;
 if(ios)D.querySelectorAll('[data-apk]').forEach(a=>{a.href='/ms-arm/';a.removeAttribute('download');a.lastChild.data='Open the app';});
 else for(const a of D.querySelectorAll('[data-apk]'))a.addEventListener('click',()=>{
   dl.showModal();dl.scrollTop=0;D.querySelector('#dlH').focus({preventScroll:true});
   fetch('/files/MS_ARM.apk',{method:'HEAD'}).then(r=>{const n=+r.headers.get('content-length');if(r.ok&&n>1e6)D.querySelector('#dlS').textContent=(n/1e6).toFixed(1)+' MB';}).catch(()=>{});
   if(drawn||!qr.checkVisibility())return;drawn=true;
   import('/vendor/qrcode/qrcode.js').then(({default:qrcode})=>{const q=qrcode(0,'M');q.addData('https://maded.studio/files/MS_ARM.apk');q.make();
     const n=q.getModuleCount(),g=qr.getContext('2d');qr.width=qr.height=n*8;for(let y=0;y<n;y++)for(let x=0;x<n;x++)if(q.isDark(y,x))g.fillRect(x*8,y*8,8,8);}).catch(()=>{D.querySelector('#dlQ').hidden=true;});
 });
 D.querySelector('#dlX').addEventListener('click',()=>dl.close());
 dl.addEventListener('click',e=>{if(e.target===dl)dl.close();});}
