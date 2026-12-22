/* The robot arm of MS ARM Studio (arm.html) as a module, for the landing page: same geometry, same materials, same kinematics. */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const H0 = 0.95;              // shoulder axis height above the table
const L1 = 1.35;              // upper arm (shoulder → elbow)
const L2 = 1.47;              // forearm (elbow → wrist)
const GX = 0.60, GY = -0.12;  // wrist → tool point (gripper stays level)
const CUBE = 0.32;
const LIM = { yaw:[-90,90], sh:[30,150], el:[-80,40], rel:[22,165] };
const DEG = Math.PI/180;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const lerp=(a,b,t)=>a+(b-a)*t;
const BELT = { x:2.3, w:0.8, top:0.55, z0:-3.6, z1:3.4, pickZ:0.0, sensorZ:-0.55 };
const BINS = [
  { name:'Red',   color:0xc8342b, yaw:90,  r:2.05 },
  { name:'Green', color:0x2b8a4b, yaw:58,  r:2.15 },
  { name:'Blue',  color:0x2a62b8, yaw:-90, r:2.05 },
].map(b=>({ ...b, x:Math.cos(b.yaw*DEG)*b.r, z:-Math.sin(b.yaw*DEG)*b.r, size:0.92, h:0.46, count:0 }));
const COLORS = [0xc8342b,0x2b8a4b,0x2a62b8];

/* =========================================================================
   Kinematics
   ========================================================================= */
// joint angles: yaw (base, deg), sh (upper arm angle from the table, deg), el (forearm angle from the table, deg), grip (0 closed … 1 open)
function fk(j){
  const a=j.sh*DEG, b=j.el*DEG;
  const ex=L1*Math.cos(a), ey=H0+L1*Math.sin(a);
  const wx=ex+L2*Math.cos(b), wy=ey+L2*Math.sin(b);
  const r=wx+GX, y=wy+GY;
  return { ex,ey,wx,wy,r,y, x:r*Math.cos(j.yaw*DEG), z:-r*Math.sin(j.yaw*DEG) };
}
function jointsOk(j){
  return j.yaw>=LIM.yaw[0]-1e-6&&j.yaw<=LIM.yaw[1]+1e-6&&j.sh>=LIM.sh[0]-1e-6&&j.sh<=LIM.sh[1]+1e-6&&j.el>=LIM.el[0]-1e-6&&j.el<=LIM.el[1]+1e-6&&(j.sh-j.el)>=LIM.rel[0]&&(j.sh-j.el)<=LIM.rel[1];
}
// tool point (yaw, radial distance, height) → joints, elbow up. null if out of reach or past a limit
function ik(yaw,r,y){
  const wx=r-GX, wy=y-GY-H0;
  const d=Math.hypot(wx,wy);
  if(d>L1+L2-0.005||d<Math.abs(L1-L2)+0.05) return null;
  const phi=Math.atan2(wy,wx);
  const psi=Math.acos(clamp((L1*L1+d*d-L2*L2)/(2*L1*d),-1,1));
  const a=phi+psi;
  const ex=L1*Math.cos(a), ey=L1*Math.sin(a);
  const b=Math.atan2(wy-ey,wx-ex);
  const j={ yaw, sh:a/DEG, el:b/DEG };
  return jointsOk(j)?j:null;
}
// height of whatever is under a point on the table
function surfaceAt(x,z){
  if(Math.abs(x-BELT.x)<=BELT.w/2+0.06&&z>=BELT.z0&&z<=BELT.z1) return BELT.top;
  for(const b of BINS){ if(Math.abs(x-b.x)<=b.size/2&&Math.abs(z-b.z)<=b.size/2) return b.h; }
  return 0;
}


export { H0,L1,L2,GX,GY,CUBE,DEG,BELT,BINS,COLORS,clamp,lerp,fk,ik,jointsOk,surfaceAt };
function canvasTex(w,h,draw,repeat){
  const c=document.createElement('canvas');c.width=w;c.height=h;draw(c.getContext('2d'),w,h);
  const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=8;
  if(repeat){t.wrapS=t.wrapT=THREE.RepeatWrapping;}
  return t;
}
// fine print lines, the look of a 3D printed part
const printBump=canvasTex(8,256,(g,w,h)=>{g.fillStyle='#808080';g.fillRect(0,0,w,h);for(let y=0;y<h;y+=4){g.fillStyle='#9a9a9a';g.fillRect(0,y,w,1);g.fillStyle='#6a6a6a';g.fillRect(0,y+2,w,1);}},true);
printBump.colorSpace=THREE.NoColorSpace;printBump.repeat.set(1,10);
const beltTex=canvasTex(128,256,(g,w,h)=>{
  g.fillStyle='#26282b';g.fillRect(0,0,w,h);
  for(let i=0;i<3000;i++){g.fillStyle=`rgba(255,255,255,${Math.random()*0.05})`;g.fillRect(Math.random()*w,Math.random()*h,1,1);}
  g.fillStyle='#1d1f21';for(let y=0;y<h;y+=32)g.fillRect(0,y,w,3);
},true);
beltTex.repeat.set(1,9);
function labelTex(text,sub,bg,fg){
  return canvasTex(512,256,(g,w,h)=>{g.fillStyle=bg;g.fillRect(0,0,w,h);g.fillStyle=fg;g.font='700 82px Arial';g.textAlign='center';g.fillText(text,w/2,h/2+18);if(sub){g.globalAlpha=.6;g.font='600 34px Arial';g.fillText(sub,w/2,h/2+72);}});
}

/* ---------- materials ---------- */

export const M={
  pla:new THREE.MeshStandardMaterial({color:0xe9e8e4,roughness:0.55,bumpMap:printBump,bumpScale:0.5}),
  plaDark:new THREE.MeshStandardMaterial({color:0x2c2f33,roughness:0.55,bumpMap:printBump,bumpScale:0.5}),
  orange:new THREE.MeshStandardMaterial({color:'#f05a12',roughness:0.55,bumpMap:printBump,bumpScale:0.5}),
  steel:new THREE.MeshStandardMaterial({color:0xc9ced6,roughness:0.28,metalness:1}),
  darkSteel:new THREE.MeshStandardMaterial({color:0x6f757e,roughness:0.35,metalness:1}),
  servo:new THREE.MeshStandardMaterial({color:0x17181a,roughness:0.42,metalness:0.05}),
  servoBlue:new THREE.MeshPhysicalMaterial({color:0x2563eb,roughness:0.25,metalness:0,transmission:0.15,transparent:true,opacity:0.92}),
  rubber:new THREE.MeshStandardMaterial({color:0x101113,roughness:0.95}),
  frame:new THREE.MeshStandardMaterial({color:0xb4b9be,roughness:0.38,metalness:0.85}),
  belt:new THREE.MeshStandardMaterial({map:beltTex,roughness:0.92}),
  ledOff:new THREE.MeshStandardMaterial({color:0x2a2d33,emissive:0x000000,roughness:0.4}),
};
const mesh=(g,m,cast=true,recv=true)=>{const o=new THREE.Mesh(g,m);o.castShadow=cast;o.receiveShadow=recv;return o;};

export { mesh, beltTex };
export function buildArm(){
// flat printed link with round ends and holes, from (0,0) to (len,0), thickness t (centered on z)
function plateGeo(len,w,t,{holes=true,slots=0,hole=0.055}={}){
  const r=w/2, s=new THREE.Shape();
  s.absarc(0,0,r,Math.PI/2,Math.PI*1.5,false);
  s.lineTo(len,-r);
  s.absarc(len,0,r,-Math.PI/2,Math.PI/2,false);
  s.lineTo(0,r);
  if(holes){
    for(const x of [0,len]){const p=new THREE.Path();p.absarc(x,0,hole,0,Math.PI*2,true);s.holes.push(p);}
  }
  for(let i=0;i<slots;i++){
    const cx=len*(i+1)/(slots+1), sl=len/(slots+1)*0.55, sr=w*0.2;
    const p=new THREE.Path();
    p.moveTo(cx-sl/2,-sr);p.lineTo(cx+sl/2,-sr);p.absarc(cx+sl/2,0,sr,-Math.PI/2,Math.PI/2,false);p.lineTo(cx-sl/2,sr);p.absarc(cx-sl/2,0,sr,Math.PI/2,Math.PI*1.5,false);
    s.holes.push(p);
  }
  const g=new THREE.ExtrudeGeometry(s,{depth:t,bevelEnabled:true,bevelThickness:0.008,bevelSize:0.008,bevelSegments:2,curveSegments:20});
  g.translate(0,0,-t/2);
  return g;
}
function pin(len,r=0.035,mat=M.steel){const g=new THREE.CylinderGeometry(r,r,len,16);g.rotateX(Math.PI/2);return mesh(g,mat,true,false);}
function servoBody(label,w=0.4,h=0.2,d=0.2,blue=false){
  const grp=new THREE.Group();
  const body=mesh(new RoundedBoxGeometry(w,h,d,3,0.018),blue?M.servoBlue:M.servo);grp.add(body);
  const ears=mesh(new RoundedBoxGeometry(w*1.36,0.03,d,2,0.01),blue?M.servoBlue:M.servo);ears.position.y=h*0.22;grp.add(ears);
  if(label){const lab=mesh(new THREE.PlaneGeometry(w*0.8,h*0.42),new THREE.MeshStandardMaterial({map:labelTex(label,'SERVO','#111214','#e7e9ec'),roughness:0.5}),false,false);lab.position.set(0,-h*0.05,d/2+0.002);grp.add(lab);}
  return grp;
}

const arm=new THREE.Group();

// base housing (lathe profile)
const baseProfile=[[0,0],[0.82,0],[0.84,0.02],[0.84,0.08],[0.78,0.14],[0.74,0.36],[0.70,0.40],[0,0.40]].map(p=>new THREE.Vector2(p[0],p[1]));
const base=mesh(new THREE.LatheGeometry(baseProfile,64),M.pla);arm.add(base);
const baseRing=mesh(new THREE.TorusGeometry(0.72,0.018,10,64),M.plaDark);baseRing.rotation.x=Math.PI/2;baseRing.position.y=0.36;arm.add(baseRing);
const statusLed=mesh(new THREE.BoxGeometry(0.16,0.035,0.02),new THREE.MeshStandardMaterial({color:0x34d399,emissive:0x34d399,emissiveIntensity:2}),false,false);
statusLed.position.set(0.76,0.24,0);statusLed.rotation.y=Math.PI/2;statusLed.rotation.z=-0.08;arm.add(statusLed);
// bearing balls under the turntable
for(let i=0;i<18;i++){const b=mesh(new THREE.SphereGeometry(0.028,10,8),M.steel,false,false);const a=i/18*Math.PI*2;b.position.set(Math.cos(a)*0.55,0.43,Math.sin(a)*0.55);arm.add(b);}

const yawG=new THREE.Group();yawG.position.y=0.42;arm.add(yawG);   // everything below turns with the base
const H=H0-0.42;                                                    // shoulder height inside yawG
const turnt=mesh(new THREE.CylinderGeometry(0.64,0.66,0.1,64),M.pla);turnt.position.y=0.05;yawG.add(turnt);
const turnRim=mesh(new THREE.CylinderGeometry(0.645,0.645,0.025,64),M.plaDark);turnRim.position.y=0.1;yawG.add(turnRim);
// shoulder towers
for(const z of [-0.29,0.29]){
  const tw=new THREE.Shape();tw.moveTo(-0.34,0);tw.lineTo(0.3,0);tw.lineTo(0.16,H-0.02);tw.absarc(0,H,0.17,0,Math.PI,false);tw.lineTo(-0.34,0);
  const hp=new THREE.Path();hp.absarc(0,H,0.06,0,Math.PI*2,true);tw.holes.push(hp);
  const g=new THREE.ExtrudeGeometry(tw,{depth:0.07,bevelEnabled:true,bevelThickness:0.01,bevelSize:0.01,bevelSegments:2,curveSegments:24});g.translate(0,0.1,-0.035);
  const m=mesh(g,M.pla);m.position.z=z;yawG.add(m);
}
// shoulder and elbow-drive servos on the sides
const servoS=servoBody('MG996R');servoS.rotation.y=Math.PI/2;servoS.rotation.x=Math.PI/2;servoS.position.set(-0.02,H,0.46);yawG.add(servoS);
const servoE=servoBody('MG996R');servoE.rotation.y=-Math.PI/2;servoE.rotation.x=Math.PI/2;servoE.position.set(-0.02,H,-0.46);yawG.add(servoE);
const shAxle=pin(1.02,0.045);shAxle.position.set(0,H,0);yawG.add(shAxle);
// rear point of the levelling link, fixed to the turret
const D1={x:-0.26,y:-0.1};
const rearPost=mesh(plateGeo(0.24,0.12,0.06,{holes:false}),M.pla);rearPost.position.set(D1.x,H+D1.y,-0.4);rearPost.rotation.z=-Math.PI/2;yawG.add(rearPost);

// moving links (positions updated every frame)
const upperA=mesh(plateGeo(L1,0.2,0.06,{slots:2}),M.orange);upperA.position.z=0.17;yawG.add(upperA);
const upperB=mesh(plateGeo(L1,0.2,0.06,{slots:2}),M.orange);upperB.position.z=-0.17;yawG.add(upperB);
const upperRib=mesh(new RoundedBoxGeometry(L1*0.7,0.06,0.3,2,0.02),M.plaDark);yawG.add(upperRib);
const TAIL=0.36;  // forearm extends behind the elbow; the drive rod pushes on this tail
const fore=mesh(plateGeo(L2+TAIL,0.18,0.07,{slots:3}),M.orange);fore.position.z=0;yawG.add(fore);
const foreAccent=mesh(plateGeo(L2*0.6,0.07,0.075,{holes:false}),M.orange);yawG.add(foreAccent);foreAccent.visible=false;
const elbowPin=pin(0.46,0.04);yawG.add(elbowPin);
const horn=mesh(plateGeo(TAIL,0.13,0.05),M.plaDark);horn.position.z=-0.35;yawG.add(horn);
const driveRod=mesh(plateGeo(L1,0.08,0.04),M.plaDark);driveRod.position.z=-0.35;yawG.add(driveRod);
const tailPin=pin(0.42,0.03);yawG.add(tailPin);
const hornPin=pin(0.1,0.03);yawG.add(hornPin);
// levelling parallelogram: rear post → triangle at the elbow → gripper bracket
const D2={x:0.02,y:0.26};
const levRod1=mesh(plateGeo(L1,0.07,0.04),M.plaDark);levRod1.position.z=-0.3;yawG.add(levRod1);
const triShape=new THREE.Shape();triShape.moveTo(0,0);triShape.lineTo(D1.x,D1.y);triShape.lineTo(D2.x,D2.y);triShape.lineTo(0,0);
const tri=mesh(new THREE.ExtrudeGeometry(triShape,{depth:0.05,bevelEnabled:true,bevelThickness:0.02,bevelSize:0.045,bevelSegments:3}),M.plaDark);tri.position.z=-0.27;yawG.add(tri);
const levRod2=mesh(plateGeo(L2,0.07,0.04),M.plaDark);levRod2.position.z=-0.24;yawG.add(levRod2);
const levPins=[0,1,2,3].map(()=>{const p=pin(0.16,0.026);yawG.add(p);return p;});

// gripper (stays level)
const grip=new THREE.Group();yawG.add(grip);
const bracket=mesh(new RoundedBoxGeometry(0.18,0.34,0.26,3,0.03),M.pla);bracket.position.set(0.02,0.08,0);grip.add(bracket);
const palm=mesh(new RoundedBoxGeometry(0.34,0.08,0.42,3,0.025),M.pla);palm.position.set(0.22,GY+0.06,0);grip.add(palm);
const gServo=servoBody('MG90S',0.24,0.13,0.12,true);gServo.position.set(0.2,GY+0.17,0);grip.add(gServo);
const gHorn=mesh(new THREE.CylinderGeometry(0.03,0.03,0.04,12),M.steel);gHorn.position.set(0.28,GY+0.255,0);grip.add(gHorn);
// two meshing gears drive the claws
function gearGeo(r,teeth,t){
  const s=new THREE.Shape(),n=teeth*2;
  for(let i=0;i<=n;i++){const a=i/n*Math.PI*2,rr=i%2?r:r*0.82;const p=[Math.cos(a)*rr,Math.sin(a)*rr];i?s.lineTo(...p):s.moveTo(...p);}
  const h=new THREE.Path();h.absarc(0,0,r*0.3,0,Math.PI*2,true);s.holes.push(h);
  const g=new THREE.ExtrudeGeometry(s,{depth:t,bevelEnabled:false});g.rotateX(-Math.PI/2);return g;
}
const PIVX=0.36, PIVZ=0.085, FL=0.32;      // claw pivots and claw length
const gearL=mesh(gearGeo(0.088,10,0.04),M.plaDark);gearL.position.set(PIVX,GY+0.01,-PIVZ);grip.add(gearL);
const gearR=mesh(gearGeo(0.088,10,0.04),M.plaDark);gearR.position.set(PIVX,GY+0.01,PIVZ);grip.add(gearR);
function clawGeo(side){
  // curved claw drawn flat, then laid down; inner edge faces the other claw
  const s=new THREE.Shape(),k=side;
  s.moveTo(0,-0.045*k);s.quadraticCurveTo(FL*0.55,-0.10*k,FL,-0.035*k);s.lineTo(FL+0.02,0.01*k);s.quadraticCurveTo(FL*0.6,-0.02*k,0,0.045*k);s.lineTo(0,-0.045*k);
  const g=new THREE.ExtrudeGeometry(s,{depth:0.07,bevelEnabled:true,bevelThickness:0.01,bevelSize:0.01,bevelSegments:2,curveSegments:16});
  g.translate(0,0,-0.035);g.rotateX(Math.PI/2);return g;
}
const clawL=new THREE.Group();clawL.position.set(PIVX,GY,-PIVZ);grip.add(clawL);
const clawR=new THREE.Group();clawR.position.set(PIVX,GY,PIVZ);grip.add(clawR);
clawL.add(mesh(clawGeo(1),M.pla));clawR.add(mesh(clawGeo(-1),M.pla));
const padL=mesh(new RoundedBoxGeometry(0.1,0.06,0.02,2,0.008),M.rubber);padL.position.set(FL-0.06,0,0.03);clawL.add(padL);
const padR=mesh(new RoundedBoxGeometry(0.1,0.06,0.02,2,0.008),M.rubber);padR.position.set(FL-0.06,0,-0.03);clawR.add(padR);
const tcpObj=new THREE.Object3D();tcpObj.position.set(GX,GY,0);grip.add(tcpObj);
// claw angle from opening: tip distance from centre goes from 0.035 (shut) to 0.33 (open)
const halfGap=g=>0.035+g*(0.33-0.035);
const clawAng=h=>Math.asin(clamp((h-PIVZ+0.03)/FL,-0.9,0.9));


function place(m,p,ang,z){m.position.set(p.x,p.y,z??m.position.z);m.rotation.z=ang;}
function applyPose(j,held){
  yawG.rotation.y=j.yaw*DEG;
  const a=j.sh*DEG,b=j.el*DEG, ca=Math.cos(a),sa=Math.sin(a),cb=Math.cos(b),sb=Math.sin(b);
  const S={x:0,y:H}, E={x:L1*ca,y:H+L1*sa}, W={x:E.x+L2*cb,y:E.y+L2*sb};
  const T={x:E.x-TAIL*cb,y:E.y-TAIL*sb}, Hn={x:-TAIL*cb,y:H-TAIL*sb};
  place(upperA,S,a);place(upperB,S,a);
  upperRib.position.set(E.x*0.5,(S.y+E.y)/2,0);upperRib.rotation.z=a;
  place(fore,T,b);
  foreAccent.position.set(E.x+cb*L2*0.18,E.y+sb*L2*0.18,0);foreAccent.rotation.z=b;
  elbowPin.position.set(E.x,E.y,0);
  place(horn,Hn,b);place(driveRod,Hn,a);
  hornPin.position.set(Hn.x,Hn.y,-0.35);tailPin.position.set(T.x,T.y,-0.17);
  const P1={x:D1.x,y:H+D1.y}, P2={x:E.x+D1.x,y:E.y+D1.y}, P3={x:E.x+D2.x,y:E.y+D2.y}, P4={x:W.x+D2.x,y:W.y+D2.y};
  place(levRod1,P1,a);tri.position.set(E.x,E.y,-0.27);place(levRod2,P3,b);
  levPins[0].position.set(P1.x,P1.y,-0.3);levPins[1].position.set(P2.x,P2.y,-0.28);levPins[2].position.set(P3.x,P3.y,-0.24);levPins[3].position.set(P4.x,P4.y,-0.2);
  grip.position.set(W.x,W.y,0);
  // claws: stop on a held cube
  let h=halfGap(j.grip); if(held) h=Math.max(h,CUBE/2+0.005);
  const ang=clawAng(h);
  clawL.rotation.y=ang;clawR.rotation.y=-ang;
  gearL.rotation.y=ang*1.0;gearR.rotation.y=-ang*1.0;
}


return {arm,yawG,applyPose,tcpObj,parts:{base,baseRing,turnt,turnRim,servoS,servoE,shAxle,rearPost,upperA,upperB,upperRib,fore,elbowPin,horn,driveRod,tailPin,hornPin,levRod1,tri,levRod2,levPins,grip,palm,gServo,gHorn,gearL,gearR,clawL,clawR}};
}

// the belt, the color sensor and the three bins
export function buildCell(){
const cell=new THREE.Group();
const beltLen=BELT.z1-BELT.z0, beltMid=(BELT.z0+BELT.z1)/2;
const beltTop=mesh(new THREE.BoxGeometry(BELT.w,0.04,beltLen),M.belt,false,true);beltTop.position.set(BELT.x,BELT.top-0.02,beltMid);cell.add(beltTop);
for(const s of [-1,1]){
  const rail=mesh(new RoundedBoxGeometry(0.06,0.16,beltLen+0.2,2,0.02),M.frame);rail.position.set(BELT.x+s*(BELT.w/2+0.05),BELT.top-0.02,beltMid);cell.add(rail);
  const lip=mesh(new THREE.BoxGeometry(0.02,0.05,beltLen+0.2),M.darkSteel,false,false);lip.position.set(BELT.x+s*(BELT.w/2+0.05),BELT.top+0.075,beltMid);cell.add(lip);
}
for(const z of [BELT.z0,BELT.z1]){const rl=mesh(new THREE.CylinderGeometry(0.1,0.1,BELT.w+0.04,24),M.darkSteel);rl.rotation.z=Math.PI/2;rl.position.set(BELT.x,BELT.top-0.1,z);cell.add(rl);}
for(const z of [BELT.z0+0.2,beltMid,BELT.z1-0.2]) for(const s of [-1,1]){const lg=mesh(new THREE.BoxGeometry(0.07,BELT.top-0.1,0.07),M.frame);lg.position.set(BELT.x+s*(BELT.w/2+0.05),(BELT.top-0.1)/2,z);cell.add(lg);}
const motor=mesh(new THREE.CylinderGeometry(0.11,0.11,0.3,24),M.servo);motor.rotation.z=Math.PI/2;motor.position.set(BELT.x+BELT.w/2+0.26,BELT.top-0.1,BELT.z1);cell.add(motor);
// colour sensor bridge over the pick point
const bridge=new THREE.Group();bridge.position.set(BELT.x,BELT.top,BELT.sensorZ);cell.add(bridge);
for(const s of [-1,1]){const p=mesh(new RoundedBoxGeometry(0.05,0.62,0.07,2,0.015),M.frame);p.position.set(s*(BELT.w/2+0.09),0.27,0);bridge.add(p);}
const bar=mesh(new RoundedBoxGeometry(BELT.w+0.25,0.06,0.09,2,0.02),M.frame);bar.position.y=0.6;bridge.add(bar);
const sensorHead=mesh(new RoundedBoxGeometry(0.2,0.1,0.14,2,0.02),M.servo);sensorHead.position.y=0.52;bridge.add(sensorHead);
const sensorLight=new THREE.Mesh(new THREE.ConeGeometry(0.17,0.42,24,1,true),new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:0.07,depthWrite:false,side:THREE.DoubleSide}));
sensorLight.position.y=0.26;bridge.add(sensorLight);
const sensorLed=mesh(new THREE.SphereGeometry(0.025,10,8),new THREE.MeshStandardMaterial({color:0xffffff,emissive:0xffffff,emissiveIntensity:1.5}),false,false);sensorLed.position.set(0,0.47,0);bridge.add(sensorLed);
// pick marker on the belt
const pickMark=new THREE.Mesh(new THREE.RingGeometry(0.2,0.235,48),new THREE.MeshBasicMaterial({color:0xe8590c,transparent:true,opacity:0.85,depthWrite:false}));
pickMark.rotation.x=-Math.PI/2;pickMark.position.set(BELT.x,BELT.top+0.003,BELT.pickZ);cell.add(pickMark);
// bins
for(const b of BINS){
  const g=new THREE.Group();g.position.set(b.x,0,b.z);g.rotation.y=b.yaw*DEG;cell.add(g);
  const s=b.size,h=b.h,t=0.05;
  const binMat=new THREE.MeshStandardMaterial({color:b.color,roughness:0.55,bumpMap:printBump,bumpScale:0.4});
  const fl=mesh(new THREE.BoxGeometry(s,t,s),binMat);fl.position.y=t/2;g.add(fl);
  for(const [x,z,w,d] of [[0,s/2-t/2,s,t],[0,-s/2+t/2,s,t],[s/2-t/2,0,t,s],[-s/2+t/2,0,t,s]]){const wl=mesh(new THREE.BoxGeometry(w,h,d),binMat);wl.position.set(x,h/2,z);g.add(wl);}
  const tint=mesh(new THREE.PlaneGeometry(s-2*t,s-2*t),new THREE.MeshStandardMaterial({color:new THREE.Color(b.color).multiplyScalar(0.6),roughness:0.8}),false,true);tint.rotation.x=-Math.PI/2;tint.position.y=t+0.002;g.add(tint);
}

return {cell,sensorLight,sensorLed,pickMark};
}
