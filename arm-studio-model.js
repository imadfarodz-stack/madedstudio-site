/* The robot arm of MS ARM Studio (arm.html) as a module, for the landing page: same printed parts (arm-build.js), same kinematics. */
import * as THREE from 'three';
import { createArm } from './arm-build.js?v=5';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const H0 = 0.95;              // shoulder axis height above the table
const L1 = 1.35;              // upper arm (shoulder → elbow)
const L2 = 1.47;              // forearm (elbow → wrist)
const GX = 1.04, GY = -0.12;  // wrist → middle of a held cube (gripper stays level)
const CUBE = 0.32;
const LIM = { yaw:[-45,45], sh:[30,150], el:[-80,40], rel:[22,165] };
const DEG = Math.PI/180;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const lerp=(a,b,t)=>a+(b-a)*t;
const BELT = { x:2.74, w:0.8, top:0.55, z0:-3.6, z1:3.4, pickZ:0.0, sensorZ:-0.55 };
const BINS = [
  { name:'Red',   color:0xc8342b, yaw:45,  r:1.85 },
  { name:'Green', color:0x2b8a4b, yaw:-16, r:1.85 },
  { name:'Blue',  color:0x2a62b8, yaw:-45, r:1.85 },
].map(b=>({ ...b, x:Math.cos(b.yaw*DEG)*b.r, z:-Math.sin(b.yaw*DEG)*b.r, size:0.7, h:0.46, count:0 }));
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
/* ---------- materials ---------- */

export const M={
  steel:new THREE.MeshStandardMaterial({color:0xc9ced6,roughness:0.28,metalness:1}),
  darkSteel:new THREE.MeshStandardMaterial({color:0x6f757e,roughness:0.35,metalness:1}),
  servo:new THREE.MeshStandardMaterial({color:0x17181a,roughness:0.42,metalness:0.05}),
  rubber:new THREE.MeshStandardMaterial({color:0x101113,roughness:0.95}),
  frame:new THREE.MeshStandardMaterial({color:0xb4b9be,roughness:0.38,metalness:0.85}),
  belt:new THREE.MeshStandardMaterial({map:beltTex,roughness:0.92}),
  ledOff:new THREE.MeshStandardMaterial({color:0x2a2d33,emissive:0x000000,roughness:0.4}),
};
const mesh=(g,m,cast=true,recv=true)=>{const o=new THREE.Mesh(g,m);o.castShadow=cast;o.receiveShadow=recv;return o;};

export { mesh, beltTex };
export function buildArm(color='#f05a12',url='files/ms-parts.bin?v=2'){
  const A=createArm({url,color,inside:true}),arm=new THREE.Group();arm.add(A.root);A.root.position.y=.0075;
  const tcpObj=new THREE.Object3D();tcpObj.position.set(GX*100,0,GY*100);A.G.wrist.add(tcpObj);
  // half the opening between the fingertips goes from 0.035 (shut) to 0.33 (open); they stop on a held cube
  function applyPose(j,held){let h=.035+j.grip*.295;if(held)h=Math.max(h,CUBE/2+.005);A.pose(j.yaw,j.sh,j.el,(h*100-6.3)/.66);}
  // move one part away from its place: x forward, y up, z to the right of the arm, in scene units, whatever its own angle is
  const q=new THREE.Quaternion(),v=new THREE.Vector3();
  function shift(k,x,y,z){const b=A.bits[k];if(!b)return;q.identity();for(let o=b.parent;o&&o!==A.G.turret&&o!==A.G.base&&o!==A.root;o=o.parent)if(o!==A.G.gear1)q.premultiply(o.quaternion);b.position.copy(v.set(x*100,-z*100,y*100).applyQuaternion(q.invert()));}
  const reset=()=>{for(const b of Object.values(A.bits)){b.position.set(0,0,0);b.quaternion.identity();}};
  // turn a part around its own middle, after shift()
  const ax=new THREE.Vector3(),mid=new THREE.Vector3();
  function spin(k,a,x,y,z){const b=A.bits[k];if(!b)return;b.quaternion.setFromAxisAngle(ax.set(x,y,z).normalize(),a);b.position.add(mid.copy(b.userData.c)).sub(v.copy(b.userData.c).applyQuaternion(b.quaternion));}
  const spot=(k,out)=>{const b=A.bits[k];return b?b.localToWorld(out.copy(b.userData.c)):out;};
  return {arm,applyPose,tcpObj,shift,spin,reset,spot,ready:A.ready,mats:A.mats};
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
for(const s of [-1,1]){const p=mesh(new RoundedBoxGeometry(0.05,0.5,0.07,2,0.015),M.frame);p.position.set(s*(BELT.w/2+0.09),0.21,0);bridge.add(p);}
const bar=mesh(new RoundedBoxGeometry(BELT.w+0.25,0.06,0.09,2,0.02),M.frame);bar.position.y=0.48;bridge.add(bar);
const sensorHead=mesh(new RoundedBoxGeometry(0.2,0.1,0.14,2,0.02),M.servo);sensorHead.position.y=0.41;bridge.add(sensorHead);
const sensorLight=new THREE.Mesh(new THREE.ConeGeometry(0.17,0.34,24,1,true),new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:0.07,depthWrite:false,side:THREE.DoubleSide}));
sensorLight.position.y=0.19;bridge.add(sensorLight);
const sensorLed=mesh(new THREE.SphereGeometry(0.025,10,8),new THREE.MeshStandardMaterial({color:0xffffff,emissive:0xffffff,emissiveIntensity:1.5}),false,false);sensorLed.position.set(0,0.36,0);bridge.add(sensorLed);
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
