// The MS arm: the real printed parts, their screws and servos. createArm gives the finished arm (studio and landing page),
// createBuild the workbench of the build guide, where it comes together step by step.
// Everything inside `root` is in millimetres with z up: x forward, y to the arm's left.
// Part shapes: EEZYbotARM MK2 by daGHIZmo, CC BY-NC (files/ms-parts.bin, simplified from the original files; the lettering on 006 and 019 is ours).
import * as THREE from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';

export const SOURCE='https://www.thingiverse.com/thing:1454048';
const D=Math.PI/180, HO=94.25;

// joints at rest: upper arm straight up, forearm level
const J={O:[0,HO],E:[0,HO+135],W:[147,HO+135],T:[-57,HO+135],V:[-57,HO],F:[-37.97,114.44],A:[-37.97,249.44],C:[32.59,257.28],Q:[179.59,257.28]};
const CLAW=[180.2,-12.08,219.49], PIVR=[CLAW[0]+20.56,CLAW[1]+3.58], PIVL=[CLAW[0]+20.56,CLAW[1]+21.68], SHAFT=[CLAW[0]+37.9,CLAW[1]+12.63], FZ=CLAW[2]-3.4;

// the 19 files, in the designer's own numbering
export const PARTS=[
  ['001','Turntable','001_base'],['002','Upper arm','002_mainarm'],['003','Drive lever','003_varm'],['004','Straight link, 135 mm','004_link135'],
  ['005','Angled link, 135 mm','005_link135angled'],['006','Forearm','006_horarm'],['007','Elbow triangle','007_trialink'],['008','Top link, 147 mm','008_link147_new'],
  ['009','Front bracket','009_trialinkfront'],['010','Small gear, 25 teeth','010_gearservo_25DENTI'],['011','Big gear','011_gearmast'],['012','Main base','012_mainbase'],
  ['013','Ball track plate','013_lower_base'],['014','Claw plate','014_claw_base'],['015','Right finger','015_claw_finger_dx'],['016','Claw drive gear','016_claw_gear_drive'],
  ['017','Left finger','017_claw_finger_sx'],['018','Claw driven gear','018_claw_gear_driven'],['019','Base cover','019_drive_cover'],
];

// which moving group each part belongs to
const GROUP={'001':'turret','011':'turret','002':'upper','003':'lever','004':'link4','005':'link5','006':'fore','007':'tri','008':'link8','009':'wrist','014':'claw','015':'fingR','016':'gearD','017':'fingL','018':'fingL','012':'base','013':'track','010':'gear1','019':'base'};

// the shapes are read once and shared by the studio arm and the guide
const FILES={};
function load(url){return FILES[url]||(FILES[url]=fetch(url).then(r=>{if(!r.ok)throw Error(r.status);return r.arrayBuffer();}).then(buf=>({buf,geos:{}})).catch(e=>{delete FILES[url];throw e;}));}

export function createBuild({url,env,armColor,bare=false,inside=true}){
  const scene=new THREE.Scene();scene.environment=env;scene.environmentIntensity=.9;
  const key=new THREE.DirectionalLight(0xfffaf2,2);
  if(!bare){
  key.position.set(2.2,6,3.2);key.castShadow=true;key.shadow.mapSize.set(1024,1024);
  Object.assign(key.shadow.camera,{left:-3.4,right:3.4,top:3.4,bottom:-3.4,near:1,far:14});key.shadow.bias=-.0005;key.shadow.normalBias=.015;key.shadow.radius=4;scene.add(key);
  const fill=new THREE.DirectionalLight(0xdfe8ff,.5);fill.position.set(-4,3,-3);scene.add(fill);}

  /* ---------- materials ---------- */
  const std=(color,roughness,metalness=0)=>new THREE.MeshStandardMaterial({color,roughness,metalness});
  const M={done:std(0xd4d2cc,.62),now:std(armColor,.55),steel:std(0xc9ced6,.3,1),dark:std(0x6b7077,.4,1),servo:std(0x1c1e21,.45),blue:std(0x1f4fb8,.35),white:std(0xeeeeea,.5),brass:std(0xb99a4e,.35,1),rub:std(0x101113,.9),wire:std(0x8a4a22,.6)};

  /* ---------- cutting mat ---------- */
  if(!bare){
  const MAT={w:620,d:450};
  const matTex=(()=>{const c=document.createElement('canvas');c.width=1240;c.height=860;const g=c.getContext('2d');g.fillStyle='#4a6461';g.fillRect(0,0,1240,860);
    for(let i=0;i<9000;i++){g.fillStyle=`rgba(${Math.random()>.5?'255,255,255':'0,0,0'},.03)`;g.fillRect(Math.random()*1240,Math.random()*860,2,2);}
    for(let i=0;i<=60;i++){g.strokeStyle=i%5?'rgba(220,235,230,.10)':'rgba(220,235,230,.30)';g.lineWidth=i%5?1:1.6;const x=20+i*20,y=30+i*20;
      g.beginPath();g.moveTo(x,30);g.lineTo(x,830);g.stroke();if(i<=40){g.beginPath();g.moveTo(20,y);g.lineTo(1220,y);g.stroke();}}
    const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=8;return t;})();
  const mat=new THREE.Mesh(new RoundedBoxGeometry(MAT.w/100,.04,MAT.d/100,2,.015),std(0x3e5653,.9));mat.position.y=-.021;mat.receiveShadow=true;scene.add(mat);
  const matTop=new THREE.Mesh(new THREE.PlaneGeometry(MAT.w/100-.04,MAT.d/100-.04),new THREE.MeshStandardMaterial({map:matTex,roughness:.92}));matTop.rotation.x=-Math.PI/2;matTop.position.y=.0005;matTop.receiveShadow=true;scene.add(matTop);
  const table=new THREE.Mesh(new THREE.PlaneGeometry(30,30),new THREE.ShadowMaterial({opacity:.18}));table.rotation.x=-Math.PI/2;table.position.y=-.042;table.receiveShadow=true;scene.add(table);}

  const root=new THREE.Group();root.scale.setScalar(.01);root.rotation.x=-Math.PI/2;scene.add(root);
  const flip=new THREE.Group();root.add(flip);                       // turns the whole build over
  const lay=new THREE.Group();root.add(lay);                         // things that lie on the mat

  /* ---------- moving groups ---------- */
  const at=(x,y,z)=>new THREE.Vector3(x,y,z), jp=k=>at(J[k][0],0,J[k][1]);
  const G={};
  for(const [k,p] of Object.entries({base:at(0,0,0),gear1:at(-56.25,0,0),turret:at(0,0,0),upper:jp('O'),lever:jp('O'),link4:jp('V'),link5:jp('F'),fore:jp('E'),tri:jp('E'),link8:jp('C'),wrist:jp('W'),claw:jp('W'),track:at(0,0,0),fingR:at(PIVR[0],PIVR[1],0),fingL:at(PIVL[0],PIVL[1],0),gearD:at(SHAFT[0],SHAFT[1],0)})){
    const g=new THREE.Group();g.position.copy(p);g.userData.p0=p.clone();G[k]=g;}
  flip.add(G.base,G.gear1,G.turret);
  G.turret.add(G.upper,G.lever,G.link4,G.link5,G.fore,G.tri,G.link8,G.wrist);
  G.base.add(G.track);G.wrist.add(G.claw);G.claw.position.set(0,0,0);
  for(const k of ['fingR','fingL','gearD']){G.claw.add(G[k]);G[k].position.sub(G.claw.userData.p0);}
  const restOf=k=>G[k].userData.p0;

  // sh, el: degrees from the table, as in the studio. yaw: base. claw: extra opening of the fingers
  function pose(yaw,sh,el,claw=0){
    const a=(sh-90)*D,b=el*D,R=(p,o,t)=>{const x=p[0]-o[0],z=p[1]-o[1],c=Math.cos(t),s=Math.sin(t);return [x*c-z*s,x*s+z*c];};
    const e=R(J.E,J.O,a),E=[J.O[0]+e[0],J.O[1]+e[1]],v=R(J.V,J.O,b),w=R(J.W,J.E,b);
    const set=(k,x,z,t)=>{G[k].position.set(x,0,z);G[k].rotation.y=-t;};
    G.turret.rotation.z=yaw*D;G.gear1.rotation.z=-2*yaw*D;
    G.upper.rotation.y=-a;G.lever.rotation.y=-b;G.link5.rotation.y=-a;
    set('link4',J.O[0]+v[0],J.O[1]+v[1],a);set('fore',E[0],E[1],b);set('tri',E[0],E[1],0);
    set('link8',E[0]+J.C[0]-J.E[0],E[1]+J.C[1]-J.E[1],b);set('wrist',E[0]+w[0],E[1]+w[1],0);
    G.fingL.rotation.z=claw*D;G.fingR.rotation.z=-claw*D;G.gearD.rotation.z=-claw*1.6*D;
  }

  /* ---------- hardware ---------- */
  const mesh=(g,m)=>{const o=new THREE.Mesh(g,m);o.castShadow=o.receiveShadow=true;return o;};
  const cyl=(r,h,z,m,n=24)=>{const g=new THREE.CylinderGeometry(r,r,h,n);g.rotateX(Math.PI/2);g.translate(0,0,z);return mesh(g,m);};
  // a screw along -z: the head sits on z = 0..head, the thread hangs below
  function screw(d,len){
    const o=new THREE.Group(),hd=d*.85,hh=d;o.add(cyl(hd,hh,hh/2,M.steel,28),cyl(hd*.52,.4,hh+.05,M.rub,6),cyl(d/2*.97,len,-len/2,M.steel,16));
    if(bare)return o;const g=new THREE.TorusGeometry(d/2*.95,d*.05,5,16);for(let z=-len*.35;z>-len;z-=d*.42){const t=new THREE.Mesh(g,M.dark);t.position.z=z;o.add(t);}
    return o;}
  function nut(d){const af=({3:5.5,4:7,6:10})[d]/2/Math.cos(Math.PI/6),h=d*1.1,s=new THREE.Shape();for(let i=0;i<6;i++){const a=i*Math.PI/3;s[i?'lineTo':'moveTo'](Math.cos(a)*af,Math.sin(a)*af);}
    const p=new THREE.Path();p.absarc(0,0,d/2,0,Math.PI*2,true);s.holes.push(p);const o=new THREE.Group();const n=mesh(new THREE.ExtrudeGeometry(s,{depth:h*.72,bevelEnabled:true,bevelSize:.25,bevelThickness:.25,bevelSegments:1}),M.steel);n.position.z=.2;o.add(n);
    const rg=new THREE.TorusGeometry(d*.62,d*.14,8,24);const r=mesh(rg,M.blue);r.position.z=h*.86;o.add(r);return o;}
  function tap(len=10){const o=new THREE.Group();o.add(cyl(2.6,1.4,.7,M.dark,20));const c=new THREE.CylinderGeometry(1.1,.4,len,10);c.rotateX(Math.PI/2);c.translate(0,0,-len/2);o.add(mesh(c,M.dark));return o;}
  function rod(len){const o=new THREE.Group();o.add(cyl(1.95,len,0,M.steel,16));if(bare)return o;const g=new THREE.TorusGeometry(1.9,.2,5,16);for(let z=-len/2+1;z<len/2;z+=1.8){const t=new THREE.Mesh(g,M.dark);t.position.z=z;o.add(t);}return o;}
  const label=(t,s,w,h)=>{const c=document.createElement('canvas');c.width=256;c.height=128;const g=c.getContext('2d');g.fillStyle='#d9dbde';g.fillRect(0,0,256,128);g.fillStyle='#17191c';g.textAlign='center';g.font='700 46px Arial';g.fillText(t,128,62);g.font='600 22px Arial';g.fillText(s,128,96);
    const x=new THREE.CanvasTexture(c);x.colorSpace=THREE.SRGBColorSpace;return new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshStandardMaterial({map:x,roughness:.6}));};
  // shaft at the origin along +z, case top at z = 0, long side toward -x
  function servo(micro){
    const o=new THREE.Group(),[L,B,H,ear,eh,off]=micro?[22.8,12.2,22.5,32.2,4.8,5.6]:[40.7,19.7,36.5,54,8.2,9.9],m=micro?M.blue:M.servo,cx=-(L/2-off);
    const b=mesh(new RoundedBoxGeometry(L,B,H,2,micro?.8:1.2),m);b.position.set(cx,0,-H/2);o.add(b);
    const s=new THREE.Shape();const w=ear/2,q=B/2-.3;s.moveTo(-w,-q);s.lineTo(w,-q);s.lineTo(w,q);s.lineTo(-w,q);for(const sx of [-1,1])for(const sy of micro?[0]:[-1,1]){const p=new THREE.Path();p.absarc(sx*(L/2+(ear-L)/4),sy*4.9,micro?1:2.2,0,Math.PI*2,true);s.holes.push(p);}
    const e=mesh(new THREE.ExtrudeGeometry(s,{depth:2.4,bevelEnabled:false}),m);e.position.set(cx,0,-eh-2.4);o.add(e);
    o.add(cyl(micro?5.7:9.4,micro?3:1.6,micro?1.5:.8,m,28),cyl(micro?2.3:2.9,micro?6:6,micro?3:3,M.brass,18));
    for(const f of [1,-1]){const l=label(micro?'MG90S':'MG996R',micro?'gripper':'servo',L*.72,H*.36);l.rotation.x=Math.PI/2;if(f>0)l.rotation.y=Math.PI;l.position.set(cx,f*(B/2+.06),-H*.55);o.add(l);}
    const cv=new THREE.CatmullRomCurve3([at(cx-L/2,0,-H+3),at(cx-L/2-9,0,-H+3),at(cx-L/2-16,3,-H+8)]);const w3=mesh(new THREE.TubeGeometry(cv,12,micro?1.1:1.7,6),M.wire);o.add(w3);
    return o;}
  function horn(len,r=4){const s=new THREE.Shape();s.absarc(0,0,r,Math.PI/2,Math.PI*1.5,false);s.lineTo(len,-2.2);s.absarc(len,0,2.2,-Math.PI/2,Math.PI/2,false);s.lineTo(0,r);const h=new THREE.Path();h.absarc(0,0,1.4,0,Math.PI*2,true);s.holes.push(h);
    for(let i=1;i<5;i++){const p=new THREE.Path();p.absarc(r+(len-r)*i/4.4,0,.7,0,Math.PI*2,true);s.holes.push(p);}const o=new THREE.Group();o.add(mesh(new THREE.ExtrudeGeometry(s,{depth:2.2,bevelEnabled:false}),M.white));return o;}
  function bearing(){const o=new THREE.Group(),s=new THREE.Shape();s.absarc(0,0,8.5,0,Math.PI*2);const p=new THREE.Path();p.absarc(0,0,3,0,Math.PI*2,true);s.holes.push(p);o.add(mesh(new THREE.ExtrudeGeometry(s,{depth:6,bevelEnabled:false,curveSegments:32}),M.steel));
    for(const z of [-.05,6.05]){const r=new THREE.Mesh(new THREE.RingGeometry(4.6,7,32),M.dark);r.position.z=z;if(z<0)r.rotation.x=Math.PI;o.add(r);}return o;}
  const ball=()=>mesh(new THREE.SphereGeometry(3,18,14),M.steel);

  /* ---------- printed parts ---------- */
  const P={};        // id → {geo, mesh, R, p, s}
  // smooth where faces meet gently, sharp at real edges
  function creased(pos,idx){
    const n=idx.length/3,fn=new Float32Array(n*3),inc=Array.from({length:pos.length/3},()=>[]),a=at(0,0,0),b=at(0,0,0),c=at(0,0,0);
    for(let i=0;i<n;i++){const [i0,i1,i2]=[idx[i*3],idx[i*3+1],idx[i*3+2]];a.fromArray(pos,i0*3);b.fromArray(pos,i1*3).sub(a);c.fromArray(pos,i2*3).sub(a);b.cross(c);fn.set([b.x,b.y,b.z],i*3);inc[i0].push(i);inc[i1].push(i);inc[i2].push(i);}
    const P3=new Float32Array(n*9),N3=new Float32Array(n*9);
    for(let i=0;i<n;i++){const x=fn[i*3],y=fn[i*3+1],z=fn[i*3+2],l=Math.hypot(x,y,z)||1;
      for(let k=0;k<3;k++){const v=idx[i*3+k];let nx=0,ny=0,nz=0;for(const f of inc[v]){const X=fn[f*3],Y=fn[f*3+1],Z=fn[f*3+2],q=Math.hypot(X,Y,Z)||1;if((X*x+Y*y+Z*z)/(q*l)>.82){nx+=X;ny+=Y;nz+=Z;}}
        const q=Math.hypot(nx,ny,nz)||1,o=(i*3+k)*3;N3[o]=nx/q;N3[o+1]=ny/q;N3[o+2]=nz/q;P3[o]=pos[v*3];P3[o+1]=pos[v*3+1];P3[o+2]=pos[v*3+2];}}
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(P3,3));g.setAttribute('normal',new THREE.BufferAttribute(N3,3));return g;}
  const ready=load(url).then(({buf,geos})=>{
    const n=new DataView(buf).getUint32(0,true),head=JSON.parse(new TextDecoder().decode(new Uint8Array(buf,4,n))),o=4+n;
    for(const h of head){
      let geo=geos[h.id];if(!geo){const v=new Int16Array(buf,o+h.o,h.v*3),i=new Uint16Array(buf,o+h.o+Math.ceil(h.v*6/4)*4,h.i);geo=geos[h.id]=creased(Float32Array.from(v,x=>x/100),i);}
      const m=mesh(geo,M.done),R=h.R,q=new THREE.Matrix4().set(R[0],R[1],R[2],0,R[3],R[4],R[5],0,R[6],R[7],R[8],0,0,0,0,1);
      m.quaternion.setFromRotationMatrix(q);m.position.fromArray(h.p).sub(restOf(GROUP[h.id]));m.name=h.id;m.visible=false;G[GROUP[h.id]].add(m);
      P[h.id]={geo,mesh:m,s:h.s};}
    make();
  });

  /* ---------- the items of every step ---------- */
  // each: object in place, where it comes from (mm), the step that brings it, start and length in seconds
  const items=[];
  const add=(step,o,from,t,opt={})=>{const it={step,o,p1:o.position.clone(),from:at(...from),t,len:opt.len||.9,line:opt.line!==false&&!opt.ball,tag:opt.tag,spin:opt.spin||0,q1:o.quaternion.clone()};o.visible=false;items.push(it);return it;};
  const put=(g,o,x,y,z,rx=0,ry=0,rz=0)=>{o.position.set(x,y,z).sub(restOf(g));o.rotation.set(rx,ry,rz);G[g].add(o);return o;};
  const side=(g,o,x,y,z,dir)=>put(g,o,x,y,z,dir>0?-Math.PI/2:Math.PI/2);   // local +z toward +y (dir 1) or -y
  const Px=(step,id,from,t,opt={})=>add(step,P[id].mesh,from,t,{tag:id,...opt});
  // a screw through a joint: head outside, locknut on the other side
  const joint=(step,g,k,head,nutY,d,len,t,tag)=>{const s=Math.sign(head-nutY);add(step,side(g,screw(d,len),J[k][0],head,J[k][1],s),[0,s*45,0],t,{tag,spin:3});
    add(step,side(g,nut(d),J[k][0],nutY,J[k][1],-s),[0,-s*38,0],t+.5,{spin:-3});};

  function make(){
    let S;
    // base
    S='servoB';Px(S,'012',[0,0,90],0,{line:false});const sb=put('base',servo(),-56.25,0,40);add(S,sb,[0,0,110],.9,{tag:'MG996R'});
    for(const [x,y] of [[-41.2,-4.9],[-41.2,4.9],[-91.5,-4.9],[-91.5,4.9]])add(S,put('base',tap(),x,y,32),[0,0,60],1.8+(x<-60?.3:0)+(y>0?.15:0),{spin:4});
    [[-40.5,24],[-40.5,-24],[37.5,0]].forEach(([x,y],i)=>add(S,put('base',nut(3),x,y,30.6),[0,0,55],3+i*.25,{tag:i?0:'M3'}));
    S='bearing';Px(S,'013',[0,0,60],0,{line:false});add(S,put('track',bearing(),0,0,34),[0,0,-55],.9,{tag:'606ZZ'});
    S='plate';[[-40.5,24],[-40.5,-24],[37.5,0]].forEach(([x,y],i)=>add(S,put('base',screw(3,12),x,y,38.4),[0,0,55],.9+i*.35,{tag:i?0:'M3 × 12',spin:4}));
    S='gear';const hb=put('gear1',horn(14,8),-56.25,0,43.2);add(S,hb,[0,0,60],0,{});Px(S,'010',[0,0,75],.7);add(S,put('gear1',screw(3,8),-56.25,0,48.6),[0,0,70],1.5,{spin:4});
    S='balls';if(inside)for(let i=0;i<25;i++){const a=i/25*Math.PI*2;add(S,put('base',ball(),31*Math.cos(a),31*Math.sin(a),40.4),[0,0,70],i*.09,{len:.55,ball:1,tag:i===4?'6 mm':0});}
    S='turn';Px(S,'001',[0,0,0],0,{line:false});add(S,put('turret',nut(6),0,0,53),[0,0,-60],.7,{tag:'M6'});Px(S,'011',[0,0,-60],1.4);
    for(const [i,y] of [[0,24],[1,-24]]){add(S,put('turret',screw(3,20),0,y,64),[0,0,75],2.2+i*.3,{tag:i?0:'M3 × 20',spin:4});add(S,put('turret',nut(3),0,y,44.4,Math.PI),[0,0,-45],2.5+i*.3,{spin:0});}
    S='m6';add(S,put('base',screw(6,25),0,0,34,Math.PI),[0,0,-80],1.1,{tag:'M6 × 25',spin:5});
    // arm
    S='upper';Px(S,'002',[0,0,110],0);Px(S,'003',[0,45,60],.8);const ro=side('turret',rod(32),J.O[0],1.5,HO,1);add(S,ro,[0,80,0],1.7,{tag:'4 × 32 mm'});
    S='servoA';const se=side('turret',servo(),0,25,HO,-1);se.rotation.set(Math.PI/2,0,-Math.PI/2,'YXZ');orient(se,[0,-1,0],[0,0,1]);add(S,se,[0,90,0],.6,{tag:'MG996R'});
    const ss=servo();put('turret',ss,0,-25,HO);orient(ss,[0,1,0],[0,0,1]);add(S,ss,[0,-90,0],1.5,{tag:'MG996R'});
    const he=horn(24,6);put('lever',he,0,16.6,HO);orient(he,[0,1,0],[-1,0,0]);add(S,he,[0,60,0],0);const hs=horn(24,6);put('upper',hs,0,-16.6,HO);orient(hs,[0,-1,0],[0,0,1]);add(S,hs,[0,-60,0],.2);
    for(const s of [1,-1])for(const [i,x,z] of [[0,4.9,15],[1,-4.9,15],[2,4.9,-35],[3,-4.9,-35]]){const o=tap();put('turret',o,x,s*35.8,HO+z);orient(o,[0,s,0],[1,0,0]);add(S,o,[0,s*50,0],(s>0?1.5:2.4)+i*.12,{spin:4});}
    S='link4';Px(S,'004',[-70,0,20],0);joint(S,'lever','V',27.7,11.3,4,20,.9,'M4 × 20');
    S='link5';Px(S,'005',[-70,0,20],0);joint(S,'turret','F',-28.2,-12.9,4,20,.9,'M4 × 20');
    S='fore';Px(S,'006',[0,0,80],0);Px(S,'007',[0,-70,0],.8);add(S,side('tri',rod(60),J.E[0],-4,J.E[1],1),[0,95,0],1.7,{tag:'4 × 60 mm'});
    add(S,side('tri',nut(4),0,20.5,J.E[1],1),[0,40,0],2.6,{tag:'M4',spin:4});add(S,side('tri',nut(4),0,-28.6,J.E[1],-1),[0,-40,0],2.8,{spin:-4});
    S='close';joint(S,'fore','T',27.7,9,4,20,0,'M4 × 20');joint(S,'tri','A',-28.6,-12.9,4,20,1,'M4 × 20');
    S='front';Px(S,'009',[80,0,0],0);joint(S,'wrist','W',-8,16.5,4,30,.8,'M4 × 30');Px(S,'008',[0,-60,20],1.7);joint(S,'tri','C',-28.6,-12.9,4,20,2.5,'M4 × 20');joint(S,'wrist','Q',-23.6,9.4,4,40,3.2,'M4 × 40');
    // gripper
    S='clawS';Px(S,'014',[70,0,0],0,{line:false});const sg=put('claw',servo(true),SHAFT[0],SHAFT[1],CLAW[2]+.7);sg.rotation.set(Math.PI,0,0);add(S,sg,[0,0,60],.8,{tag:'MG90S'});
    for(const [i,x] of [[0,47.16],[1,18.96]])add(S,put('claw',tap(7),CLAW[0]+x,CLAW[1]+12.63,CLAW[2]+8),[0,0,45],1.7+i*.25,{spin:4});
    S='claw';Px(S,'016',[0,0,-45],0);Px(S,'018',[0,0,-60],.8);Px(S,'017',[0,0,-40],1.1);Px(S,'015',[0,0,-40],1.7);
    for(const [i,p,z] of [[0,PIVL,FZ-5],[1,PIVR,FZ]]){const b=put('claw',screw(3,i?12:16),p[0],p[1],z,Math.PI);add(S,b,[0,0,-50],2.5+i*.3,{tag:i?'M3 × 12':'M3 × 16',spin:4});add(S,put('claw',nut(3),p[0],p[1],CLAW[2]+5.4),[0,0,35],2.9+i*.3,{spin:-4});}
    S='clip';const bolt=put('claw',screw(3,10),CLAW[0]+.5,CLAW[1]+14.33,CLAW[2]+20.6);orient(bolt,[-1,0,0],[0,1,0]);add(S,bolt,[-40,0,0],1.5,{tag:'M3 × 10',spin:4});
    const bn=put('claw',nut(3),CLAW[0]+8.6,CLAW[1]+14.33,CLAW[2]+20.6);orient(bn,[1,0,0],[0,1,0]);add(S,bn,[40,0,0],1,{});
    // finish
    S='cables';const mk=(pts,r)=>{const o=mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts),60,r,7),M.wire);o.position.copy(restOf('turret')).multiplyScalar(-1);G.turret.add(o);return o;};
    if(!bare)cable=mk(cablePts(),1.3);if(cable)add(S,cable,[0,0,0],0,{line:false});Px(S,'019',[0,0,90],.9);
    for(const it of items)it.o.traverse(o=>{if(o.isMesh)o.frustumCulled=false;});
    if(!bare){layout();buildDur();}
  }
  // turn an object so its +z points along a, and its -x along b's opposite (b = where its +x goes)
  function orient(o,z,x){const Z=at(...z),X=at(...x),Y=Z.clone().cross(X);o.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(X,Y,Z));}
  let cable;
  const HOME={yaw:0,sh:100,el:-10};
  function cablePts(){                                  // gripper wire, at the home pose: through the forearm, down the back
    const a=(HOME.sh-90)*D,b=HOME.el*D,ex=-135*Math.sin(a),ez=HO+135*Math.cos(a),f=(x,z,y)=>at(ex+x*Math.cos(b)-z*Math.sin(b),y,ez+x*Math.sin(b)+z*Math.cos(b)),w=f(147,0,4);
    const c=at(CLAW[0]-147,0,CLAW[2]-229.25).add(at(w.x,0,w.z));
    return [at(c.x+16,2,c.z+26),at(c.x+4,3,c.z+31),at(c.x-10,4,c.z+22),f(140,14,4),f(90,14,4),f(30,16,4),f(-20,14,3),at(-62,-4,190),at(-60,-6,130),at(-52,-4,80),at(-70,0,62),at(-105,0,40),at(-150,-10,3)];}

  /* ---------- things that lie on the mat ---------- */
  const sheets={};
  function layout(){
    // all printed parts, as they lie on the print bed
    const pr=new THREE.Group();let x=-218,y=205,row=0;
    const order=['012','001','013','011','006','002','007','019','004','005','008','003','010','009','014','015','017','018','016'].map(id=>({id,s:P[id].s}));
    for(const q of order){let [w,d]=q.s,r=0;if(d>w&&d>95){r=1;[w,d]=[d,w];}if(x+w>186){x=-218;y-=row+12;row=0;}
      const m=mesh(P[q.id].geo,M.now);m.position.set(x+w/2,y-d/2,q.s[2]/2);m.rotation.z=r*Math.PI/2;m.userData.tag=q.id;pr.add(m);x+=w+12;row=Math.max(row,d);}
    sheets.print=pr;
    // bought parts
    const bu=new THREE.Group(),pl=(o,x,y,z,tag,rx=0,ry=0,rz=0)=>{o.position.set(x,y,z);o.rotation.set(rx,ry,rz);o.userData.tag=tag;bu.add(o);return o;};
    for(let i=0;i<3;i++)pl(servo(),-128+i*62,62,37,i===1?'MG996R':0);pl(servo(true),54,62,23,'MG90S');
    pl(bearing(),88,62,.1,'606ZZ');for(let i=0;i<25;i++)pl(ball(),116+(i%5)*7,48+Math.floor(i/5)*7,3,i===12?'6 mm':0);
    const bolts=[[6,25,1],[4,40,1],[4,30,1],[4,20,5],[3,20,2],[3,16,1],[3,12,4],[3,10,1]];let bx=-150;for(const [d,l,n] of bolts){for(let i=0;i<n;i++)pl(screw(d,l),bx+i*(d*2.4),18,d*.85,i===(n>>1)?`M${d} × ${l}`:0,Math.PI/2);bx+=n*d*2.4+25;}
    pl(rod(60),-122,-52,2,'4 × 60 mm',0,Math.PI/2);pl(rod(32),-58,-52,2,'4 × 32 mm',0,Math.PI/2);
    [[6,1],[4,9],[3,8]].forEach(([d,n],k)=>{for(let i=0;i<n;i++)pl(nut(d),-10+k*52+(i%3)*(d*2.5),-44-Math.floor(i/3)*(d*2.5),0,i===Math.min(n-1,7)?`M${d}`:0);});
    sheets.buy=bu;
    // loose servos with their horns
    const sv=new THREE.Group();sheets.horns=[];[['Base',0],['Shoulder',0],['Elbow',0],['Gripper',1]].forEach(([n,mi],i)=>{const s=servo(!!mi),h=horn(mi?15:24,mi?3.4:6);s.position.set(-93+i*62,0,mi?23:37);h.position.set(-93+i*62,0,s.position.z+(mi?5:4.6));h.userData.tag=n;sv.add(s,h);sheets.horns.push(h);});
    sheets.center=sv;
    for(const k of ['print','buy','center']){sheets[k].visible=false;lay.add(sheets[k]);}
  }

  /* ---------- playing ---------- */
  const S={i:0,t:0,dur:1,defs:[],cur:null,extra:0};
  const lines=new THREE.LineSegments(new THREE.BufferGeometry(),new THREE.LineDashedMaterial({color:armColor,dashSize:.05,gapSize:.035,transparent:true,opacity:.9}));lines.frustumCulled=false;scene.add(lines);
  function buildDur(){for(const d of S.defs){const its=items.filter(i=>i.step===d.k);d.items=its;d.dur=d.len||(its.length?Math.max(...its.map(i=>i.t+i.len))+(d.flip?1.6:.7):2.4);}}
  const ez=x=>x<0?0:x>1?1:x*x*(3-2*x),v1=at(0,0,0),v2=at(0,0,0);
  function draw(i,t){
    const d=S.defs[i];if(!d||!Object.keys(P).length)return;
    S.i=i;S.t=t;S.cur=d;const free=d.free,all=!!free;
    for(const k of ['print','buy','center'])sheets[k].visible=d.sheet===k;
    flip.visible=!d.sheet;
    M.done.color.set(all?armColor:0xd4d2cc);
    for(const it of items){
      const at_=S.defs.findIndex(q=>q.k===it.step),past=at_<i,now=at_===i;
      const u=now?ez((t-it.t)/it.len):1,seen=past||(now&&t>=it.t-.001);it.o.visible=seen&&!(it.o===cable&&free);
      it.o.position.copy(it.p1).addScaledVector(it.from,1-u);
      if(it.spin){it.o.quaternion.copy(it.q1).multiply(Q.setFromAxisAngle(AZ,(1-u)*it.spin*Math.PI));}
      const s=now?Math.min(1,.4+.6*(t-it.t)/.18):1;it.o.scale.setScalar(s);
      if(it.o.isMesh&&P[it.o.name])it.o.material=now?M.now:M.done;
      it.u=u;
    }
    // the turntable is put together above the base, then lowered onto the balls
    G.turret.position.z=d.k==='m6'?95*(1-ez(t/.9)):0;G.track.position.z=d.k==='plate'?80*(1-ez(t/.8)):0;G.claw.position.z=d.k==='clip'?-75*(1-ez((t-.2)/1)):0;
    // a part that is put together on its own, away from the rest
    if(d.solo)for(const it of items){let g=it.o.parent;while(g&&g!==G[d.solo])g=g.parent;if(!g)it.o.visible=false;}
    // turning the build over
    const f=d.flip?ez((t-(d.k==='m6'?.0:0))/.8)*(1-ez((t-(d.dur-1))/.8)):0;flip.rotation.x=0;flip.position.set(0,0,0);
    if(d.flip){flip.rotation.y=-f*Math.PI*.62;flip.position.z=f*95;flip.position.x=f*20;}
    if(d.solo){flip.rotation.x=d.over?Math.PI:0;flip.position.set(...d.pos);}
    // motion
    if(free==='cal'){const w=Math.sin(Math.min(t,d.dur)/d.dur*Math.PI*2);pose(0,100+w*4,-10-w*3,10);}
    else if(free==='move'){const q=t/d.dur*Math.PI*2;pose(32*Math.sin(q),100-22*(1-Math.cos(q))/2,-10-18*Math.sin(q*2)*.6,10+12*Math.sin(q*3));}
    else if(d.solo)pose(0,90,0,10);
    else pose(HOME.yaw,HOME.sh,HOME.el,10);
    if(d.sheet==='center'){const e=ez(t/1.6),A=S.homeDeg||[90,100,80,30];sheets.horns.forEach((h,k)=>h.rotation.z=((1-e)*(k%2?-70:60)+(A[k]-90))*D+Math.PI/2);}
    // guide lines from where a part comes to where it goes
    const pts=[];if(!d.sheet){scene.updateMatrixWorld();for(const it of d.items||[])if(it.line&&it.o.visible&&it.u<.999&&it.from.lengthSq()>1){v1.copy(it.o.position);it.o.parent.localToWorld(v1);v2.copy(it.p1);it.o.parent.localToWorld(v2);pts.push(v1.clone(),v2.clone());}}
    lines.geometry.dispose();lines.geometry=new THREE.BufferGeometry().setFromPoints(pts);if(pts.length)lines.computeLineDistances();lines.visible=!!pts.length;
  }
  const Q=new THREE.Quaternion(),AZ=at(0,0,1);

  // where the camera should stand for a step: centre of what is new, seen from (az, el)
  const box=new THREE.Box3();
  function view(i,aspect,fov,h0=600){const bar=52/h0;
    const d=S.defs[i],t0=S.t,i0=S.i;let c=at(0,0,0),r=1;
    if(d.sheet){scene.updateMatrixWorld(true);box.setFromObject(sheets[d.sheet]);box.getCenter(c);r=box.getSize(v1).length()/2*.86;}
    else{draw(i,d.flip?d.dur/2:d.dur);scene.updateMatrixWorld(true);box.makeEmpty();if(d.items?.length&&!d.free){for(const it of d.items)box.expandByObject(it.o);}else flip.traverse(o=>{if(o.isMesh&&o.visible&&vis(o))box.expandByObject(o);});
      box.getCenter(c);r=Math.max(.55,box.getSize(v1).length()/2);if(d.r)r=d.r;if(d.look)c.add(at(...d.look));draw(i0,t0);}
    const f=fov*D/2,h=Math.atan(Math.tan(f)*aspect),dist=Math.min(12,Math.max(1.3,r*(1.1+bar)/Math.sin(Math.min(f,h))));const a=(d.az??35)*D,e=(d.el??24)*D;
    c.y-=dist*Math.tan(f)*bar;                          // room for the play bar
    return {t:c.toArray(),p:[c.x+dist*Math.cos(e)*Math.cos(a),c.y+dist*Math.sin(e),c.z+dist*Math.cos(e)*Math.sin(a)]};
  }
  const vis=o=>{for(;o;o=o.parent)if(!o.visible)return false;return true;};

  // short names next to what is moving
  function tags(camera,w,h){
    const d=S.cur;if(!d)return [];const out=[],put=(o,text)=>{const g=o.isMesh?o:null;if(g){if(!g.geometry.boundingBox)g.geometry.computeBoundingBox();g.geometry.boundingBox.getCenter(v1);}else v1.set(0,0,0);o.localToWorld(v1);v1.project(camera);if(v1.z<1&&Math.abs(v1.x)<.98&&Math.abs(v1.y)<.98)out.push({text,x:(v1.x+1)/2*w,y:(1-v1.y)/2*h});};
    if(d.sheet){sheets[d.sheet].children.forEach(o=>{if(o.userData.tag)put(o,o.userData.tag);});if(d.sheet!=='print')for(const o of out)o.y+=h*.055;}
    else for(const it of d.items||[])if(it.tag&&it.o.visible)put(it.o,it.tag);
    return out;
  }
  function setLook({armColor:c,shadows}){M.now.color.set(c);armColor=c;lines.material.color.set(c);key.castShadow=shadows;}
  return {scene,root,flip,pose,M,J,ready,draw,view,tags,setLook,S,P,G,items,setDefs:d=>{S.defs=d;if(Object.keys(P).length)buildDur();},poly:()=>Object.values(P).reduce((a,p)=>a+p.geo.attributes.position.count/3,0)};
}

/* ---------- the finished arm ----------
   root goes into any scene (1 unit = 100 mm, y up). Every printed part and servo is one object in `bits`
   ('001'…'019', 'servoB', 'servoS', 'servoE', 'servoG'); the screws of a moving group are together in 'hw-<group>'. */
export function createArm({url,color,inside=false}){
  const B=createBuild({url,env:null,armColor:color,bare:true,inside}),{G,M,items,root}=B,bits={};
  M.done.color.set(color);root.removeFromParent();
  const groupOf=o=>{while(o&&!GN.has(o))o=o.parent;return o;},GN=new Map(Object.entries(G).map(([k,g])=>[g,k]));
  const ready=B.ready.then(()=>{
    root.updateMatrixWorld(true);let n=0;const sv=['servoB','servoE','servoS','servoG'],sets=new Map(),inv=new THREE.Matrix4();
    for(const it of items){const o=it.o,g=groupOf(o.parent),mg=it.tag==='MG996R'||it.tag==='MG90S',k=B.P[o.name]?o.name:mg?sv[n++]:'hw-'+GN.get(g);
      if(!sets.has(k))sets.set(k,{g,m:new Map()});inv.copy(g.matrixWorld).invert();
      o.traverse(q=>{if(!q.isMesh)return;const l=sets.get(k).m;if(!l.has(q.material))l.set(q.material,[]);l.get(q.material).push([q.geometry,new THREE.Matrix4().multiplyMatrices(inv,q.matrixWorld)]);});}
    for(const it of items)it.o.removeFromParent();
    for(const [k,{g,m}] of sets){const b=bits[k]=new THREE.Group();b.name=k;for(const [mat,list] of m){const q=new THREE.Mesh(join(list,!!mat.map),mat);q.castShadow=q.receiveShadow=true;b.add(q);}g.add(b);}
    for(const b of Object.values(bits)){const c=b.userData.c=new THREE.Vector3();for(const q of b.children)q.geometry.computeBoundingBox();b.children[0].geometry.boundingBox.getCenter(c);}
  });
  return {root,ready,bits,G,pose:B.pose,print:M.done,mats:M,setColor:c=>M.done.color.set(c)};
}
function join(list,uv){
  const parts=list.map(([g,m])=>{const q=g.index?g.toNonIndexed():g.clone();q.applyMatrix4(m);return q;}),n=parts.reduce((a,p)=>a+p.attributes.position.count,0),out=new THREE.BufferGeometry();
  for(const [k,z] of uv?[['position',3],['normal',3],['uv',2]]:[['position',3],['normal',3]]){const a=new Float32Array(n*z);let o=0;for(const p of parts){a.set(p.attributes[k].array,o);o+=p.attributes[k].array.length;}out.setAttribute(k,new THREE.BufferAttribute(a,z));}
  parts.forEach(p=>p.dispose());return out;
}
