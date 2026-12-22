// The MS arm: our own design, 4 joints and a gripper, 14 printed parts. createArm gives the finished arm (studio and landing page),
// createBuild the workbench of the build guide, where it comes together step by step.
// Everything inside `root` is in millimetres with z up: x forward, y to the arm's left.
// files/ms-arm-parts.bin holds every part where it sits in the finished arm, with the upper arm up, the forearm level and the hand straight.
import * as THREE from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';

const D=Math.PI/180;
// sizes in mm: shoulder axis above the table, upper arm, forearm, wrist to the middle of the finger pads
export const SIZE={H:118.2,L1:100,L2:95,HAND:85};
const O=[0,SIZE.H],E=[0,SIZE.H+SIZE.L1],W=[SIZE.L2,E[1]],PIN=[0,-34],FA=[135,-12],FB=[135,12];

// the 14 printed parts: file number, id, name, file, share of infill
export const PARTS=[
  ['01','drum','Base drum','01_base_drum'],['02','deck','Base deck','02_base_deck'],['03','pinion','Base sensor gear','03_base_sensor_gear'],['04','turntable','Turntable','04_turntable'],
  ['05','shoulder','Shoulder block','05_shoulder_block'],['06','drive_plate','Upper arm, motor side','06_upper_arm_motor_side'],['07','sensor_plate','Upper arm, sensor side','07_upper_arm_sensor_side'],['08','spacer','Upper arm spacer','08_upper_arm_spacer'],
  ['09','forearm','Forearm','09_forearm'],['10','cover','MS cover','10_MS_cover'],['11','hand','Hand','11_hand'],['12','wrist_plate','Wrist, sensor side','12_wrist_sensor_side'],['13','finger_a','Driven finger','13_finger_driven'],['14','finger_b','Free finger','14_finger_free'],
];
const NUM=Object.fromEntries(PARTS.map(p=>[p[1],p[0]]));

// which moving group each part belongs to, and what it is made of
const GROUP={drum:'base',uno:'base',deck:'deck',base_servo:'deck',base_pot:'deck',base_nut:'deck',pinion:'pin',
  turntable:'turret',base_horn:'turret',shoulder:'turret',shoulder_servo:'turret',shoulder_pot:'turret',shoulder_nut:'turret',
  drive_plate:'upper',sensor_plate:'upper',spacer:'upper',shoulder_horn:'upper',elbow_horn:'upper',
  forearm:'fore',elbow_servo:'fore',elbow_pot:'fore',elbow_nut:'fore',wrist_servo:'fore',wrist_pot:'fore',wrist_nut:'fore',cover:'fore',
  hand:'hand',wrist_plate:'hand',grip_servo:'hand',wrist_horn:'hand',finger_a:'fingA',grip_horn:'fingA',finger_b:'fingB'};
const STUFF={pinion:'accent',cover:'accent',finger_a:'accent',finger_b:'accent',turntable:'grey',spacer:'grey',hand:'grey',wrist_plate:'grey',uno:'pcb',
  base_servo:'servo',shoulder_servo:'servo',elbow_servo:'servo',wrist_servo:'blue',grip_servo:'blue',base_horn:'steel',shoulder_horn:'steel',elbow_horn:'steel',wrist_horn:'white',grip_horn:'white',
  base_pot:'pot',shoulder_pot:'pot',elbow_pot:'pot',wrist_pot:'pot',base_nut:'steel',shoulder_nut:'steel',elbow_nut:'steel',wrist_nut:'steel'};
const BUY={uno:'Arduino Uno',base_servo:'MG996R',shoulder_servo:'MG996R',elbow_servo:'MG996R',wrist_servo:'MG90S',grip_servo:'MG90S',base_pot:'10k sensor',shoulder_pot:'10k sensor',elbow_pot:'10k sensor',wrist_pot:'10k sensor'};

// the shapes are read once and shared by the studio arm and the guide
const FILES={};
function load(url){return FILES[url]||(FILES[url]=fetch(url).then(r=>{if(!r.ok)throw Error(r.status);return r.arrayBuffer();}).then(buf=>({buf,geos:{}})).catch(e=>{delete FILES[url];throw e;}));}

export function createBuild({url,env,armColor,bare=false}){
  const scene=new THREE.Scene();scene.environment=env;scene.environmentIntensity=.9;
  const key=new THREE.DirectionalLight(0xfffaf2,2);
  if(!bare){
  key.position.set(2.2,6,3.2);key.castShadow=true;key.shadow.mapSize.set(1024,1024);
  Object.assign(key.shadow.camera,{left:-3.4,right:3.4,top:3.4,bottom:-3.4,near:1,far:14});key.shadow.bias=-.0005;key.shadow.normalBias=.015;key.shadow.radius=4;scene.add(key);
  const fill=new THREE.DirectionalLight(0xdfe8ff,.5);fill.position.set(-4,3,-3);scene.add(fill);}

  /* ---------- materials ---------- */
  const std=(color,roughness,metalness=0)=>new THREE.MeshStandardMaterial({color,roughness,metalness});
  const M={body:std(0xdcddd9,.6),grey:std(0x565b63,.6),accent:std(armColor,.55),now:std(armColor,.55),steel:std(0xc9ced6,.3,1),dark:std(0x6b7077,.4,1),servo:std(0x24262a,.45),blue:std(0x2c5f9e,.35),white:std(0xeeeeea,.5),pot:std(0xa08a55,.45,.5),pcb:std(0x147078,.5),rub:std(0x101113,.9)};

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
  const flip=new THREE.Group();root.add(flip);                       // lays a part of the build down on the mat
  const lay=new THREE.Group();root.add(lay);                         // things that lie on the mat

  /* ---------- moving groups ---------- */
  const at=(x,y,z)=>new THREE.Vector3(x,y,z),G={};
  for(const [k,p] of Object.entries({base:at(0,0,0),deck:at(0,0,0),pin:at(PIN[0],PIN[1],0),turret:at(0,0,0),upper:at(O[0],0,O[1]),fore:at(E[0],0,E[1]),hand:at(W[0],0,W[1]),fingA:at(FA[0],FA[1],W[1]),fingB:at(FB[0],FB[1],W[1])})){
    const g=new THREE.Group();g.position.copy(p);g.userData.p0=p.clone();G[k]=g;}
  flip.add(G.base,G.deck,G.turret);G.deck.add(G.pin);G.turret.add(G.upper,G.fore,G.hand);
  for(const k of ['fingA','fingB']){G.hand.add(G[k]);G[k].position.sub(G.hand.userData.p0);}
  const restOf=k=>G[k].userData.p0;

  // all in degrees. yaw: base; a, b, c: upper arm, forearm and hand, measured from level (hand down = -90); g: how far each finger turns in from straight ahead
  function pose(yaw,a,b,c=-90,g=0){
    const s=a*D,t=b*D,ex=SIZE.L1*Math.cos(s),ez=O[1]+SIZE.L1*Math.sin(s);
    G.turret.rotation.z=yaw*D;G.pin.rotation.z=-yaw*40/28*D;
    G.upper.rotation.y=-(a-90)*D;
    G.fore.position.set(ex,0,ez);G.fore.rotation.y=-t;
    G.hand.position.set(ex+SIZE.L2*Math.cos(t),0,ez+SIZE.L2*Math.sin(t));G.hand.rotation.y=-c*D;
    G.fingA.rotation.z=g*D;G.fingB.rotation.z=-g*D;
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

  /* ---------- parts ---------- */
  const P={};        // id → {geo, mesh, R, s}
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
      const m=mesh(geo,M[STUFF[h.id]||'body']);m.position.copy(restOf(GROUP[h.id])).multiplyScalar(-1);m.name=h.id;m.visible=false;m.userData.mat=m.material;G[GROUP[h.id]].add(m);
      P[h.id]={geo,mesh:m,R:h.R,s:h.s};}
    make();
  });

  /* ---------- the items of every step ---------- */
  // each: object in place, where it comes from (mm), the step that brings it, start and length in seconds
  const items=[];
  const add=(step,o,from,t,opt={})=>{const it={step,o,p1:o.position.clone(),from:at(...from),t,len:opt.len||.9,line:opt.line!==false,tag:opt.tag,spin:opt.spin||0,q1:o.quaternion.clone()};o.visible=false;items.push(it);return it;};
  // an object at a place in the finished arm, its +z pointing along `dir`: the head side of a screw
  const put=(g,o,p,dir=[0,0,1])=>{o.position.set(...p).sub(restOf(g));o.quaternion.setFromUnitVectors(AZ,at(...dir));G[g].add(o);return o;};
  const part=(step,id,from,t,opt={})=>add(step,P[id].mesh,from,t,{tag:NUM[id]||BUY[id],...opt});
  // several screws, each coming from where its head points
  function screws(step,g,d,len,dir,pts,t,tag=`M${d} × ${len}`,gap=.18){pts.forEach((p,i)=>add(step,put(g,screw(d,len),p,dir),dir.map(v=>v*55),t+i*gap,{tag:i?0:tag,spin:4,line:!i}));return t+pts.length*gap+.7;}
  const taps=(step,g,dir,pts,t)=>pts.forEach((p,i)=>add(step,put(g,tap(7),p,dir),dir.map(v=>v*42),t+i*.2,{spin:4}));
  const ring=(r,z,n=4)=>Array.from({length:n},(_,i)=>{const a=(45+i*90)*D;return [r*Math.cos(a),r*Math.sin(a),z];});
  const UP=[0,0,1],DOWN=[0,0,-1],LEFT=[0,1,0],RIGHT=[0,-1,0],BACK=[-1,0,0];

  function make(){
    let S;const grid=(x,dx,z,dz,y)=>[[x-dx,y,z-dz],[x+dx,y,z-dz],[x-dx,y,z+dz],[x+dx,y,z+dz]];
    // base
    S='uno';part(S,'drum',[0,0,80],0,{line:false});part(S,'uno',[0,0,110],.8);screws(S,'base',3,6,UP,[[-24.3,-24.2,10.7],[27.8,-19.1,10.7],[27.8,8.8,10.7]],1.8);
    S='bservo';part(S,'deck',[0,0,60],0,{line:false});part(S,'base_servo',[0,0,90],.8);
    const ears=[[-14.5,-5],[35,-5],[-14.5,5],[35,5]];screws(S,'deck',3,12,UP,ears.map(([x,y])=>[x,y,58.5]),1.8);
    ears.forEach(([x,y],i)=>add(S,put('deck',nut(3),[x,y,51.8],DOWN),[0,0,-45],2.3+i*.18,{spin:-3,line:false}));
    S='bpot';part(S,'base_pot',[0,0,-60],0);part(S,'base_nut',[0,0,60],.9,{spin:4});
    S='pinion';part(S,'pinion',[0,0,60],0);
    S='drum';screws(S,'deck',3,12,UP,ring(49,56.1),1.1);
    // turntable
    S='horn';part(S,'turntable',[0,0,0],0,{line:false});part(S,'base_horn',[0,0,-55],.5,{tag:'Disc horn'});screws(S,'turret',3,8,UP,ring(7,77.5),1.4);
    S='block';part(S,'shoulder',[0,0,75],0);screws(S,'turret',3,12,DOWN,[[25,-4,76.7],[-25,-4,76.7],[25,22,76.7],[-25,22,76.7]],.9);
    S='turn';add(S,put('turret',screw(3,8),[0,0,75.5]),[0,0,120],1.2,{tag:'Horn screw',spin:5});
    S='spot';part(S,'shoulder_pot',[0,-85,0],0);part(S,'shoulder_nut',[0,45,0],.9,{spin:4});
    S='sservo';part(S,'shoulder_servo',[0,-80,0],0);screws(S,'turret',3,10,RIGHT,grid(0,5,O[1]-10.25,24.75,-13.4),.9);
    // forearm
    S='fpots';part(S,'forearm',[0,0,0],0,{line:false});part(S,'elbow_pot',[0,-80,0],.5);part(S,'wrist_pot',[0,-80,0],.9);part(S,'elbow_nut',[0,45,0],1.6,{spin:4});part(S,'wrist_nut',[0,45,0],1.8,{spin:4});
    S='eservo';part(S,'elbow_servo',[0,-80,0],0);screws(S,'fore',3,10,RIGHT,grid(10.25,24.75,E[1],5,-13.4),.9);
    S='wservo';part(S,'wrist_servo',[0,-70,0],0);taps(S,'fore',RIGHT,[[75.6,-5.1,E[1]],[103.4,-5.1,E[1]]],.9);
    S='cover';part(S,'cover',[0,-55,0],0);screws(S,'fore',3,8,RIGHT,[[43.3,-4,E[1]],[69.6,-4,E[1]]],.8);
    // upper arm
    const r7=(z)=>ring(7,0).map(([x,q])=>[x,-32.4,z+q]);
    S='horns';part(S,'drive_plate',[0,0,0],0,{line:false});part(S,'shoulder_horn',[0,45,0],.4,{tag:'Disc horn'});part(S,'elbow_horn',[0,45,0],.6);screws(S,'upper',3,6,RIGHT,[...r7(O[1]),...r7(E[1])],1.3,undefined,.12);
    S='spacer';part(S,'spacer',[0,70,0],0);screws(S,'upper',3,12,RIGHT,[[0,-32.4,O[1]+30],[0,-32.4,O[1]+42]],.9);
    S='upper';add(S,put('upper',screw(3,8),[0,-30.5,O[1]],RIGHT),[0,-60,0],1.2,{tag:'Horn screw',spin:5});
    S='fore';add(S,put('upper',screw(3,8),[0,-30.5,E[1]],RIGHT),[0,-60,0],1.2,{tag:'Horn screw',spin:5});
    S='close';part(S,'sensor_plate',[0,75,0],0);screws(S,'upper',3,16,LEFT,[[0,35.6,O[1]+30],[0,35.6,O[1]+42]],.9);screws(S,'upper',3,10,BACK,[[-11.5,38.4,O[1]],[-11.5,38.4,E[1]]],1.8);
    // hand
    S='whorn';part(S,'hand',[0,0,0],0,{line:false});part(S,'wrist_horn',[0,45,0],.4,{tag:'Small horn'});taps(S,'hand',RIGHT,[[W[0]+9,-15.6,W[1]],[W[0]+13,-15.6,W[1]]],1.2);
    S='gservo';add(S,put('hand',nut(3),[FB[0],FB[1],W[1]+10.4]),[0,0,55],0,{tag:'M3'});part(S,'grip_servo',[0,0,70],.9);taps(S,'hand',UP,[[FA[0],-20.4,W[1]+18.2],[FA[0],7.4,W[1]+18.2]],1.8);
    S='fingA';part(S,'finger_a',[0,0,-60],.3);part(S,'grip_horn',[0,0,-30],0,{tag:'Small horn'});add(S,put('fingA',screw(3,6),[FA[0],FA[1],W[1]-.2],DOWN),[0,0,-50],1.4,{spin:4,tag:'Horn screw'});
    S='fingB';part(S,'finger_b',[0,0,-55],0);screws(S,'hand',3,16,DOWN,[[FB[0],FB[1],W[1]-5.2]],.9);
    S='hand';add(S,put('hand',screw(3,6),[W[0],-14,W[1]],RIGHT),[0,-55,0],1.2,{tag:'Horn screw',spin:5});
    S='wplate';part(S,'wrist_plate',[0,60,0],0);screws(S,'hand',3,16,LEFT,[[W[0]+22,35.6,W[1]-6],[W[0]+22,35.6,W[1]+5]],.9);screws(S,'hand',3,8,BACK,[[W[0]-9,38.4,W[1]]],1.7);
    if(!bare){S='board';screws(S,'base',4,16,UP,ring(61.5,5.1),.2,'4 × 16');}
    for(const it of items)it.o.traverse(o=>{if(o.isMesh)o.frustumCulled=false;});
    if(!bare){layout();buildDur();}
  }

  /* ---------- things that lie on the mat ---------- */
  const sheets={};
  // one part on its own, turned by the 3 × 3 matrix R, standing on the mat with its middle at x, y
  function lone(id,x,y,R=[1,0,0,0,1,0,0,0,1],turn=0,m=null){
    const o=new THREE.Group(),q=mesh(P[id].geo,m||P[id].mesh.userData.mat),mt=new THREE.Matrix4().set(R[0],R[1],R[2],0,R[3],R[4],R[5],0,R[6],R[7],R[8],0,0,0,0,1);
    q.quaternion.setFromRotationMatrix(mt);const b=new THREE.Box3().setFromBufferAttribute(P[id].geo.attributes.position).applyMatrix4(mt);
    q.position.set(-(b.min.x+b.max.x)/2,-(b.min.y+b.max.y)/2,-b.min.z);o.add(q);o.position.set(x,y,0);o.rotation.z=turn;o.userData.h=b.max.z-b.min.z;return o;}
  const OVER=[1,0,0,0,-1,0,0,0,-1];
  function layout(){
    // the printed parts, as they lie on the print bed
    const pr=new THREE.Group();
    for(const [id,x,y,r] of [['drum',-215,75],['deck',-90,75],['turntable',35,75],['shoulder',140,95],['spacer',197,95],['pinion',197,45],['hand',140,35],['drive_plate',-200,-32,0],['sensor_plate',-200,-86,0],['forearm',-45,-32],['wrist_plate',-90,-76],['cover',-40,-76],['finger_a',55,-32],['finger_b',55,-76]]){
      const o=lone(id,x,y,P[id].R,r===undefined?0:r);o.userData.tag=NUM[id];pr.add(o);}
    pr.position.set(5,0,0);sheets.print=pr;
    // bought parts
    const bu=new THREE.Group(),pl=(o,tag)=>{o.userData.tag=tag;bu.add(o);return o;};
    pl(lone('uno',-150,55),'Arduino Uno');for(let i=0;i<3;i++)pl(lone('base_servo',-75+i*32,55,undefined,Math.PI/2),i===1?'MG996R':0);for(let i=0;i<2;i++)pl(lone('grip_servo',32+i*22,55,OVER),i?0:'MG90S');
    for(let i=0;i<4;i++)pl(lone('base_pot',92+i*28,55),i===1?'10k sensor':0);for(let i=0;i<3;i++)pl(lone('base_horn',-160+i*26,-62),i===1?'Disc horn':0);
    const bolts=[[3,16,5],[3,12,14],[3,10,10],[3,8,7],[3,6,11],[4,16,4]];let bx=-175;for(const [d,l,n] of bolts){for(let i=0;i<n;i++){const o=screw(d,l);o.position.set(bx+i*(d*2),-5,d*.85);o.rotation.x=Math.PI/2;pl(o,i===(n>>1)?`${d===3?'M3':'4'} × ${l}`:0);}bx+=n*d*2+14;}
    for(let i=0;i<5;i++){const o=nut(3);o.position.set(-60+i*9,-62,0);pl(o,i===2?'M3':0);}
    sheets.buy=bu;
    // loose servos with their horns, all at the middle of their range
    const sv=new THREE.Group();sheets.horns=[];['Base','Shoulder','Elbow','Wrist','Gripper'].forEach((n,i)=>{const mi=i>2,s=lone(mi?'grip_servo':'base_servo',0,0,mi?OVER:undefined,mi?0:Math.PI/2),x=[-130,-68,-6,50,100][i];s.position.x=x;
      const h=new THREE.Group(),g=mesh(new RoundedBoxGeometry(mi?20:26,mi?4:6,2,2,.8),M.white);g.position.x=mi?7:9;h.add(g);h.position.set(x,0,s.userData.h+1);h.userData.tag=n;
      const q=s.children[0],p=mi?at(FA[0],FA[1],0):at(0,0,0);p.applyQuaternion(q.quaternion).add(q.position).applyAxisAngle(AZ,s.rotation.z);h.position.x+=p.x;h.position.y+=p.y;sv.add(s,h);sheets.horns.push(h);});
    sheets.center=sv;
    for(const k of ['print','buy','center']){sheets[k].visible=false;lay.add(sheets[k]);}
  }

  /* ---------- playing ---------- */
  const S={i:0,t:0,dur:1,defs:[],cur:null,extra:0};
  const lines=new THREE.LineSegments(new THREE.BufferGeometry(),new THREE.LineDashedMaterial({color:armColor,dashSize:.05,gapSize:.035,transparent:true,opacity:.9}));lines.frustumCulled=false;scene.add(lines);
  // the group each step is about: `solo` lies on the mat on its own, `bring` is carried to the arm
  const top=o=>{for(let g=o.parent;g;g=g.parent)for(const k of ['base','deck','turret','upper','fore','hand'])if(g===G[k])return k;};
  function buildDur(){S.mount={base:0};S.defs.forEach((d,i)=>{if(d.bring)S.mount[d.bring[0]]=i;d.at=null;});
    for(const it of items){it.at=S.defs.findIndex(q=>q.k===it.step);it.top=top(it.o);it.mat=it.o.isMesh?it.o.userData.mat:null;}
    for(const d of S.defs){const its=items.filter(i=>i.step===d.k);d.items=its;d.dur=d.len||(its.length?Math.max(...its.map(i=>i.t+i.len))+.7:2.4);}}
  const ez=x=>x<0?0:x>1?1:x*x*(3-2*x),v1=at(0,0,0),v2=at(0,0,0),box=new THREE.Box3();
  function draw(i,t){
    const d=S.defs[i];if(!d||!Object.keys(P).length)return;
    S.i=i;S.t=t;S.cur=d;const free=d.free;
    for(const k of ['print','buy','center'])sheets[k].visible=d.sheet===k;
    flip.visible=!d.sheet;
    for(const it of items){
      const past=it.at<i,now=it.at===i,here=d.solo?it.top===d.solo:i>=(S.mount[it.top]??0);
      const u=now?ez((t-it.t)/it.len):1,seen=past||(now&&t>=it.t-.001);it.o.visible=seen&&here;
      it.o.position.copy(it.p1).addScaledVector(it.from,1-u);
      if(it.spin)it.o.quaternion.copy(it.q1).multiply(Q.setFromAxisAngle(it.mat?v1.copy(AY):AZ,(1-u)*it.spin*Math.PI));
      it.o.scale.setScalar(now?Math.min(1,.4+.6*(t-it.t)/.18):1);
      if(it.mat)it.o.material=now&&NUM[it.o.name]?M.now:it.mat;
      it.u=u;
    }
    // motion
    if(free==='cal'){const w=Math.sin(Math.min(t,d.dur)/d.dur*Math.PI*2);pose(0,100+w*4,-10-w*3,-90,-18);}
    else if(free==='move'){const q=t/d.dur*Math.PI*2,s=1-Math.cos(q);pose(36*Math.sin(q),100-18*s,-10-9*s,-90,-14+13*Math.sin(q*3));}
    else pose(0,90,0,0,0);
    // a group that is put together on its own lies on the mat; later it is carried to the arm
    flip.rotation.set(0,0,0);flip.position.set(0,0,0);
    if(d.solo){flip.rotation.set(...(d.rot||[0,0,0]).map(x=>x*D));
      if(!d.at){const was=items.map(it=>it.o.visible);for(const it of items){it.o.visible=it.at<=i&&it.top===d.solo;if(it.at===i)it.o.position.copy(it.p1);}
        root.updateMatrixWorld(true);box.makeEmpty();for(const it of items)if(it.o.visible)box.expandByObject(it.o);d.at=[-(box.min.x+box.max.x)*50,(box.min.z+box.max.z)*50,-box.min.y*100+.3];
        items.forEach((it,k)=>{it.o.visible=was[k];if(it.at===i)it.o.position.copy(it.p1).addScaledVector(it.from,1-it.u);});}
      flip.position.set(...d.at);}
    for(const g of ['deck'])G[g].position.set(0,0,0);G.turret.position.set(0,0,0);
    if(d.bring){const [g,f]=d.bring,k=1-ez(t/1);G[g].position.add(v1.set(...f).multiplyScalar(k));}
    if(d.sheet==='center'){const e=ez(t/1.6);sheets.horns.forEach((h,k)=>h.rotation.z=(1-e)*(k%2?-70:60)*D+Math.PI/2);}
    // guide lines from where a part comes to where it goes
    const pts=[];if(!d.sheet){scene.updateMatrixWorld();for(const it of d.items||[])if(it.line&&it.o.visible&&it.u<.999&&it.from.lengthSq()>1){v1.copy(it.o.position);if(it.mat){it.o.geometry.boundingBox||it.o.geometry.computeBoundingBox();it.o.geometry.boundingBox.getCenter(v2);v1.add(v2);}else v2.set(0,0,0);it.o.parent.localToWorld(v1);v2.add(it.p1);it.o.parent.localToWorld(v2);pts.push(v1.clone(),v2.clone());}}
    lines.geometry.dispose();lines.geometry=new THREE.BufferGeometry().setFromPoints(pts);if(pts.length)lines.computeLineDistances();lines.visible=!!pts.length;
  }
  const Q=new THREE.Quaternion(),AY=at(0,1,0);

  // where the camera should stand for a step: centre of what is new, seen from (az, el)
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
  function setLook({armColor:c,shadows}){M.now.color.set(c);M.accent.color.set(c);armColor=c;lines.material.color.set(c);key.castShadow=shadows;}
  return {scene,root,flip,pose,M,ready,draw,view,tags,setLook,S,P,G,items,setDefs:d=>{S.defs=d;if(Object.keys(P).length)buildDur();},poly:()=>Object.values(P).reduce((a,p)=>a+p.geo.attributes.position.count/3,0)};
}
const AZ=new THREE.Vector3(0,0,1);

/* ---------- the finished arm ----------
   root goes into any scene (1 unit = 100 mm, y up). Every part is one object in `bits`, by its id
   ('drum', 'forearm', 'elbow_servo'…); the screws of a moving group are together in 'hw-<group>'. */
export function createArm({url,color}){
  const B=createBuild({url,env:null,armColor:color,bare:true}),{G,M,items,root}=B,bits={};
  root.removeFromParent();
  const GN=new Map(Object.entries(G).map(([k,g])=>[g,k])),groupOf=o=>{while(o&&!GN.has(o))o=o.parent;return o;};
  const ready=B.ready.then(()=>{
    B.pose(0,90,0,0,0);root.updateMatrixWorld(true);const sets=new Map(),inv=new THREE.Matrix4();
    for(const it of items){const o=it.o,g=groupOf(o.parent),k=B.P[o.name]?o.name:'hw-'+GN.get(g);
      if(!sets.has(k))sets.set(k,{g,m:new Map()});inv.copy(g.matrixWorld).invert();
      o.traverse(q=>{if(!q.isMesh)return;const l=sets.get(k).m;if(!l.has(q.material))l.set(q.material,[]);l.get(q.material).push([q.geometry,new THREE.Matrix4().multiplyMatrices(inv,q.matrixWorld)]);});}
    for(const it of items)it.o.removeFromParent();
    for(const [k,{g,m}] of sets){const b=bits[k]=new THREE.Group();b.name=k;for(const [mat,list] of m){const q=new THREE.Mesh(join(list,!!mat.map),mat);q.castShadow=q.receiveShadow=true;b.add(q);}g.add(b);}
    for(const b of Object.values(bits)){const c=b.userData.c=new THREE.Vector3();for(const q of b.children)q.geometry.computeBoundingBox();b.children[0].geometry.boundingBox.getCenter(c);}
    B.pose(0,100,-10);
  });
  return {root,ready,bits,G,pose:B.pose,print:M.accent,mats:M,setColor:c=>M.accent.color.set(c)};
}
function join(list,uv){
  const parts=list.map(([g,m])=>{const q=g.index?g.toNonIndexed():g.clone();q.applyMatrix4(m);return q;}),n=parts.reduce((a,p)=>a+p.attributes.position.count,0),out=new THREE.BufferGeometry();
  for(const [k,z] of uv?[['position',3],['normal',3],['uv',2]]:[['position',3],['normal',3]]){const a=new Float32Array(n*z);let o=0;for(const p of parts){a.set(p.attributes[k].array,o);o+=p.attributes[k].array.length;}out.setAttribute(k,new THREE.BufferAttribute(a,z));}
  parts.forEach(p=>p.dispose());return out;
}
