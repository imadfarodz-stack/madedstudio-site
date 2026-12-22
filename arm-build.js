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

// the 14 printed parts: file number, id, name, file, 1 = white
export const PARTS=[
  ['01','drum','Base drum','01_base_drum'],['02','deck','Base deck','02_base_deck',1],['03','pinion','Base sensor gear','03_base_sensor_gear',1],['04','turntable','Turntable','04_turntable',1],
  ['05','shoulder','Shoulder block','05_shoulder_block'],['06','drive_plate','Upper arm, motor side','06_upper_arm_motor_side'],['07','sensor_plate','Upper arm, sensor side','07_upper_arm_sensor_side'],['08','spacer','Upper arm spacer','08_upper_arm_spacer',1],
  ['09','forearm','Forearm','09_forearm'],['10','cover','MS cover','10_MS_cover',1],['11','hand','Hand','11_hand',1],['12','wrist_plate','Wrist, sensor side','12_wrist_sensor_side',1],['13','finger_a','Driven finger','13_finger_driven'],['14','finger_b','Free finger','14_finger_free'],
];
const NUM=Object.fromEntries(PARTS.map(p=>[p[1],p[0]]));

// which moving group each part belongs to, and what it is made of
const GROUP={drum:'base',uno:'base',deck:'deck',base_servo:'deck',base_pot:'deck',base_nut:'deck',pinion:'pin',
  turntable:'turret',base_horn:'turret',shoulder:'turret',shoulder_servo:'turret',shoulder_pot:'turret',shoulder_nut:'turret',
  drive_plate:'upper',sensor_plate:'upper',spacer:'upper',shoulder_horn:'upper',elbow_horn:'upper',
  forearm:'fore',elbow_servo:'fore',elbow_pot:'fore',elbow_nut:'fore',wrist_servo:'fore',wrist_pot:'fore',wrist_nut:'fore',cover:'fore',
  hand:'hand',wrist_plate:'hand',grip_servo:'hand',wrist_horn:'hand',finger_a:'fingA',grip_horn:'fingA',finger_b:'fingB'};
// printed parts not listed here are white
const STUFF={drum:'accent',shoulder:'accent',drive_plate:'accent',sensor_plate:'accent',forearm:'accent',finger_a:'accent',finger_b:'accent',uno:'pcb',
  base_servo:'servo',shoulder_servo:'servo',elbow_servo:'servo',wrist_servo:'blue',grip_servo:'blue',base_horn:'steel',shoulder_horn:'steel',elbow_horn:'steel',wrist_horn:'white',grip_horn:'white',
  base_pot:'pot',shoulder_pot:'pot',elbow_pot:'pot',wrist_pot:'pot',base_nut:'steel',shoulder_nut:'steel',elbow_nut:'steel',wrist_nut:'steel'};
const BUY={uno:'Arduino Uno',base_servo:'MG996R',shoulder_servo:'MG996R',elbow_servo:'MG996R',wrist_servo:'MG90S',grip_servo:'MG90S',base_pot:'10k sensor',shoulder_pot:'10k sensor',elbow_pot:'10k sensor',wrist_pot:'10k sensor'};

// the floor of the engraved MS logo, painted in the other colour: [paint, test on x, y, z]
const on=(v,w)=>Math.abs(v-w)<.06;
const LOGO={drum:['paint',(x,y)=>x>0&&on(Math.hypot(x,y),56.2)],drive_plate:['paint',(x,y)=>on(y,-33.7)],sensor_plate:['paint',(x,y)=>on(y,34.7)],cover:['accent',(x,y)=>on(y,-4.7)]};

// the shapes are read once and shared by the studio arm and the guide
const FILES={};
function load(url){return FILES[url]||(FILES[url]=fetch(url).then(r=>{if(!r.ok)throw Error(r.status);return r.arrayBuffer();}).then(buf=>({buf,geos:{}})).catch(e=>{delete FILES[url];throw e;}));}

/* ---------- the bench of the build guide, in mm: x to the right, y away from you ---------- */
const MAT={w:940,d:560};
const STAND=[0,95],WORK=[0,-115],WAIT=[305,-150];      // where the arm stands, where a group is put together, where it waits
const UPZ=[1,0,0,0,1,0,0,0,1],OVER=[1,0,0,0,-1,0,0,0,-1],YUP=[1,0,0,0,0,-1,0,1,0],YDOWN=[1,0,0,0,0,1,0,-1,0];   // which way a part lies: its own z, -z, y or -y is up
// part: place x, y, turn in degrees, which way up (printed parts lie as they came off the printer)
const PLACE={drum:[-380,170],deck:[-245,175],turntable:[-380,35],shoulder:[-272,55],spacer:[-205,58],pinion:[-205,8],drive_plate:[-370,-65],sensor_plate:[-370,-125],forearm:[-370,-185],
  hand:[-250,-45],wrist_plate:[-178,-50],cover:[-178,-105],finger_a:[-250,-110],finger_b:[-250,-160],
  uno:[205,185],base_servo:[285,190,90,UPZ],shoulder_servo:[323,190,90,YDOWN],elbow_servo:[361,190,90,YDOWN],wrist_servo:[398,190,90,YDOWN],grip_servo:[430,190,90,OVER],
  base_pot:[180,100,0,UPZ],shoulder_pot:[215,100,0,YUP],elbow_pot:[250,100,0,YUP],wrist_pot:[285,100,0,YUP],base_nut:[180,78,0,UPZ],shoulder_nut:[212,78,0,YUP],elbow_nut:[244,78,0,YUP],wrist_nut:[276,78,0,YUP],
  base_horn:[330,95,0,UPZ],shoulder_horn:[358,95,0,YUP],elbow_horn:[386,95,0,YUP],wrist_horn:[415,102,0,YUP],grip_horn:[415,86,0,OVER]};
// screws and nuts lie in rows: kind, first x, y, how far apart
const ROWS={'M3 × 16':[165,30,8],'M3 × 12':[218,30,8],'M3 × 10':[345,30,8],'M3 × 8':[165,-20,8],'M3 × 6':[236,-20,8],'Horn screw':[340,-20,9],'Small screw':[396,-20,8],'M3':[165,-60,10],'4 × 16':[236,-60,10]};
const MARKS=[...Object.entries({drum:[0,-76],deck:[0,-68],turntable:[0,-66],shoulder:[0,-38],spacer:[0,-19],pinion:[0,-23],drive_plate:[88,0],sensor_plate:[88,0],forearm:[88,0],hand:[0,-35],wrist_plate:[0,-22],cover:[0,-18],finger_a:[-48,0],finger_b:[-48,0]}).map(([k,[x,y]])=>[NUM[k],PLACE[k][0]+x,PLACE[k][1]+y,12]),
  ['UNO',205,147],['MG996R',323,150],['MG90S',414,150],['10k',232,60],['M3 × 16',181,8,9],['M3 × 12',270,8,9],['M3 × 10',381,8,9],['M3 × 8',189,-40,9],['M3 × 6',276,-40,9],['M3',185,-74,9],['4 × 16',251,-84,9]];
const GLOW=0x18b8f5;                                   // what the current step is about
const SEE=72;                                          // the camera stays on this side; the arm is turned instead

export function createBuild({url,env,armColor,bare=false}){
  const scene=new THREE.Scene();scene.environment=env;scene.environmentIntensity=.9;
  const key=new THREE.DirectionalLight(0xfffaf2,2);
  if(!bare){
  key.position.set(2.2,6,3.2);key.castShadow=true;key.shadow.mapSize.set(2048,2048);
  Object.assign(key.shadow.camera,{left:-5,right:5,top:4,bottom:-4,near:1,far:14});key.shadow.bias=-.0005;key.shadow.normalBias=.015;key.shadow.radius=4;scene.add(key);
  const fill=new THREE.DirectionalLight(0xdfe8ff,.5);fill.position.set(-4,3,-3);scene.add(fill);}

  /* ---------- materials ---------- */
  const std=(color,roughness,metalness=0)=>new THREE.MeshStandardMaterial({color,roughness,metalness});
  const M={body:std(0xe9e8e3,.55),paint:std(0xf4f3ee,.5),accent:std(armColor,.55),steel:std(0xc9ced6,.3,1),dark:std(0x6b7077,.4,1),servo:std(0x24262a,.45),blue:std(0x2c5f9e,.35),white:std(0xeeeeea,.5),pot:std(0xa08a55,.45,.5),pcb:std(0x147078,.5),rub:std(0x101113,.9)};

  /* ---------- cutting mat ---------- */
  if(!bare){
  const px=2.2,cw=MAT.w*px,ch=MAT.d*px;
  const matTex=(()=>{const c=document.createElement('canvas');c.width=cw;c.height=ch;const g=c.getContext('2d');g.fillStyle='#3f4b52';g.fillRect(0,0,cw,ch);
    for(let i=0;i<9000;i++){g.fillStyle=`rgba(${Math.random()>.5?'255,255,255':'0,0,0'},.03)`;g.fillRect(Math.random()*cw,Math.random()*ch,2,2);}
    const X=x=>(x+MAT.w/2)*px,Y=y=>(MAT.d/2-y)*px;
    for(let x=-MAT.w/2+10;x<MAT.w/2;x+=10){g.strokeStyle=x%50?'rgba(225,235,240,.05)':'rgba(225,235,240,.16)';g.beginPath();g.moveTo(X(x),Y(MAT.d/2-10));g.lineTo(X(x),Y(10-MAT.d/2));g.stroke();}
    for(let y=-MAT.d/2+10;y<MAT.d/2;y+=10){g.strokeStyle=y%50?'rgba(225,235,240,.05)':'rgba(225,235,240,.16)';g.beginPath();g.moveTo(X(10-MAT.w/2),Y(y));g.lineTo(X(MAT.w/2-10),Y(y));g.stroke();}
    // every part has its own place, marked with its number
    g.fillStyle='rgba(240,245,248,.8)';g.textAlign='center';g.textBaseline='middle';
    for(const [t,x,y,z=11] of MARKS){g.font=`600 ${z*px}px "IBM Plex Sans",sans-serif`;g.fillText(t,X(x),Y(y));}
    const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=8;return t;})();
  const mat=new THREE.Mesh(new RoundedBoxGeometry(MAT.w/100,.04,MAT.d/100,2,.015),std(0x343f45,.9));mat.position.y=-.021;mat.receiveShadow=true;scene.add(mat);
  const matTop=new THREE.Mesh(new THREE.PlaneGeometry(MAT.w/100-.04,MAT.d/100-.04),new THREE.MeshStandardMaterial({map:matTex,roughness:.92}));matTop.rotation.x=-Math.PI/2;matTop.position.y=.0005;matTop.receiveShadow=true;scene.add(matTop);
  const table=new THREE.Mesh(new THREE.PlaneGeometry(30,30),new THREE.ShadowMaterial({opacity:.18}));table.rotation.x=-Math.PI/2;table.position.y=-.042;table.receiveShadow=true;scene.add(table);}

  const root=new THREE.Group();root.scale.setScalar(.01);root.rotation.x=-Math.PI/2;scene.add(root);
  const flip=new THREE.Group();root.add(flip);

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
  const made={};
  const once=(k,f)=>{const o=(made[k]||(made[k]=bare?f():lump(f()))).clone();return o;};      // one shape per kind, few meshes
  function lump(o){o.updateMatrixWorld(true);const m=new Map(),g=new THREE.Group();o.traverse(q=>{if(!q.isMesh)return;if(!m.has(q.material))m.set(q.material,[]);m.get(q.material).push([q.geometry,q.matrixWorld]);});for(const [mt,l] of m)g.add(mesh(join(l,false),mt));return g;}
  const screw=(d,len)=>{const o=once(`s${d}x${len}`,()=>screw1(d,len));o.userData.kind=`${d===3?'M3':'4'} × ${len}`;return o;},nut=d=>{const o=once('n'+d,()=>nut1(d));o.userData.kind='M3';return o;},tap=l=>{const o=once('t'+l,()=>tap1(l));o.userData.kind='Small screw';return o;};
  function screw1(d,len){
    const o=new THREE.Group(),hd=d*.85,hh=d;o.add(cyl(hd,hh,hh/2,M.steel,28),cyl(hd*.52,.4,hh+.05,M.rub,6),cyl(d/2*.97,len,-len/2,M.steel,16));
    if(bare)return o;const g=new THREE.TorusGeometry(d/2*.95,d*.05,5,16);for(let z=-len*.35;z>-len;z-=d*.42){const t=new THREE.Mesh(g,M.dark);t.position.z=z;o.add(t);}
    return o;}
  function nut1(d){const af=({3:5.5,4:7,6:10})[d]/2/Math.cos(Math.PI/6),h=d*1.1,s=new THREE.Shape();for(let i=0;i<6;i++){const a=i*Math.PI/3;s[i?'lineTo':'moveTo'](Math.cos(a)*af,Math.sin(a)*af);}
    const p=new THREE.Path();p.absarc(0,0,d/2,0,Math.PI*2,true);s.holes.push(p);const o=new THREE.Group();const n=mesh(new THREE.ExtrudeGeometry(s,{depth:h*.72,bevelEnabled:true,bevelSize:.25,bevelThickness:.25,bevelSegments:1}),M.steel);n.position.z=.2;o.add(n);
    const rg=new THREE.TorusGeometry(d*.62,d*.14,8,24);const r=mesh(rg,M.blue);r.position.z=h*.86;o.add(r);return o;}
  function tap1(len=10){const o=new THREE.Group();o.add(cyl(2.6,1.4,.7,M.dark,20));const c=new THREE.CylinderGeometry(1.1,.4,len,10);c.rotateX(Math.PI/2);c.translate(0,0,-len/2);o.add(mesh(c,M.dark));return o;}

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
  // the same shape, a little fatter: seen from inside it draws a line around the part
  function hull(pos,idx){
    const n=new Float32Array(pos.length),a=at(0,0,0),b=at(0,0,0),c=at(0,0,0),q=new Float32Array(pos.length);
    for(let i=0;i<idx.length;i+=3){a.fromArray(pos,idx[i]*3);b.fromArray(pos,idx[i+1]*3).sub(a);c.fromArray(pos,idx[i+2]*3).sub(a);b.cross(c).normalize();for(let k=0;k<3;k++){const o=idx[i+k]*3;n[o]+=b.x;n[o+1]+=b.y;n[o+2]+=b.z;}}
    for(let i=0;i<pos.length;i+=3){const l=Math.hypot(n[i],n[i+1],n[i+2])||1;for(let k=0;k<3;k++)q[i+k]=pos[i+k]+n[i+k]/l;}
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(q,3));g.setIndex(new THREE.BufferAttribute(Uint16Array.from(idx),1));return g;}
  const ready=load(url).then(({buf,geos})=>{
    const n=new DataView(buf).getUint32(0,true),head=JSON.parse(new TextDecoder().decode(new Uint8Array(buf,4,n))),o=4+n;
    for(const h of head){
      let geo=geos[h.id];if(!geo){const v=new Int16Array(buf,o+h.o,h.v*3),i=new Uint16Array(buf,o+h.o+Math.ceil(h.v*6/4)*4,h.i);geo=geos[h.id]=creased(Float32Array.from(v,x=>x/100),i);}
      let logo=null;const L=LOGO[h.id];if(L){if(!geos[h.id+'*']){const v=new Int16Array(buf,o+h.o,h.v*3),i=new Uint16Array(buf,o+h.o+Math.ceil(h.v*6/4)*4,h.i),a=[],b=[],P0=Float32Array.from(v,x=>x/100),in_=k=>L[1](P0[k*3],P0[k*3+1],P0[k*3+2]);
          for(let k=0;k<i.length;k+=3)(in_(i[k])&&in_(i[k+1])&&in_(i[k+2])?b:a).push(i[k],i[k+1],i[k+2]);geo=geos[h.id]=creased(P0,a);geos[h.id+'*']=creased(P0,b);}
        logo=mesh(geos[h.id+'*'],M[L[0]]);}
      const m=mesh(geo,M[STUFF[h.id]||'body']);if(logo)m.add(logo);
      if(!bare)m.userData.hull=geos[h.id+'!']||(geos[h.id+'!']=hull(Float32Array.from(new Int16Array(buf,o+h.o,h.v*3),x=>x/100),new Uint16Array(buf,o+h.o+Math.ceil(h.v*6/4)*4,h.i)));m.position.copy(restOf(GROUP[h.id])).multiplyScalar(-1);m.name=h.id;m.visible=false;m.userData.mat=m.material;G[GROUP[h.id]].add(m);
      P[h.id]={geo,mesh:m,R:h.R,s:h.s};}
    make();
  });

  /* ---------- the items of every step ---------- */
  // each: object in place, where it comes from (mm), the step that brings it, start and length in seconds
  const items=[];
  const add=(step,o,from,t,opt={})=>{const it={step,o,p1:o.position.clone(),from:at(...from),t,len:opt.len||.9,line:opt.line!==false,tag:opt.tag,num:opt.num,spin:opt.spin||0,q1:o.quaternion.clone()};o.visible=false;items.push(it);return it;};
  // an object at a place in the finished arm, its +z pointing along `dir`: the head side of a screw
  const put=(g,o,p,dir=[0,0,1])=>{o.position.set(...p).sub(restOf(g));o.quaternion.setFromUnitVectors(AZ,at(...dir));G[g].add(o);return o;};
  const part=(step,id,from,t,opt={})=>add(step,P[id].mesh,from,t,{tag:BUY[id]||PARTS.find(p=>p[1]===id)?.[2],num:NUM[id],...opt});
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
    S='gservo';add(S,put('hand',nut(3),[FB[0],FB[1],W[1]+10.4]),[0,0,55],0,{tag:'M3 nut'});part(S,'grip_servo',[0,0,70],.9);taps(S,'hand',UP,[[FA[0],-20.4,W[1]+18.2],[FA[0],7.4,W[1]+18.2]],1.8);
    S='fingA';part(S,'finger_a',[0,0,-60],.3);part(S,'grip_horn',[0,0,-30],0,{tag:'Small horn'});add(S,put('fingA',screw(3,6),[FA[0],FA[1],W[1]-.2],DOWN),[0,0,-50],1.4,{spin:4,tag:'Horn screw'});
    S='fingB';part(S,'finger_b',[0,0,-55],0);screws(S,'hand',3,16,DOWN,[[FB[0],FB[1],W[1]-5.2]],.9);
    S='hand';add(S,put('hand',screw(3,6),[W[0],-14,W[1]],RIGHT),[0,-55,0],1.2,{tag:'Horn screw',spin:5});
    S='wplate';part(S,'wrist_plate',[0,60,0],0);screws(S,'hand',3,16,LEFT,[[W[0]+22,35.6,W[1]-6],[W[0]+22,35.6,W[1]+5]],.9);screws(S,'hand',3,8,BACK,[[W[0]-9,38.4,W[1]]],1.7);
    if(!bare){S='board';screws(S,'base',4,16,UP,ring(61.5,5.1),.2,'4 × 16');}
    for(const it of items)it.o.traverse(o=>{if(o.isMesh)o.frustumCulled=false;});
    if(!bare){bench();buildDur();}
  }

  /* ---------- the bench ----------
     Nothing is ever hidden: a part lies in its place on the mat until its step, flies into the arm and stays there.
     Every item is moved by one matrix: `it.A` where it sits in the finished arm, `it.L` where it lies on the mat. */
  const TURN=.8,FLY=1.1,PUSH=.6,PACE=1.7;              // seconds: turn a group, bring a part, push it in; PACE spreads the starts
  const glow=new THREE.MeshBasicMaterial({color:GLOW,side:THREE.BackSide,depthWrite:false}),ghost=new THREE.MeshBasicMaterial({color:GLOW,transparent:true,opacity:.2,depthWrite:false}),hot=std(GLOW,.35,.3);
  const testers=[],M4=()=>new THREE.Matrix4(),v1=at(0,0,0),v2=at(0,0,0),q1=new THREE.Quaternion(),box=new THREE.Box3(),AY=at(0,1,0);
  const ez=x=>x<0?0:x>1?1:x*x*(3-2*x),mov=(x,y,z)=>M4().makeTranslation(x,y,z);
  const GK=Object.keys(G),zero={},live={};
  const groupM=k=>G[k].matrixWorld;
  const top=k=>k==='pin'?'deck':k==='fingA'||k==='fingB'?'hand':k;
  const S={i:0,t:0,defs:[],cur:null};
  function mats(out){G.base.parent.updateMatrixWorld(true);const inv=M4().copy(root.matrixWorld).invert();for(const k of GK)out[k]=M4().multiplyMatrices(inv,groupM(k));}
  function bench(){
    root.updateMatrixWorld(true);pose(0,90,0,0,0);mats(zero);const count={};
    for(const it of items){
      const o=it.o;let g=o.parent;while(!GK.some(k=>G[k]===g))g=g.parent;it.gk=GK.find(k=>G[k]===g);it.top=top(it.gk);
      it.id=P[o.name]?o.name:null;it.kind=it.id?null:it.tag==='Horn screw'?'Horn screw':o.userData.kind;
      o.updateMatrix();it.A=M4().multiplyMatrices(zero[it.gk],o.matrix);o.visible=true;
      it.box=new THREE.Box3();o.position.set(0,0,0);o.quaternion.identity();o.updateMatrixWorld(true);
      if(it.id){const ge=P[it.id].geo;ge.computeBoundingBox();it.box.copy(ge.boundingBox);it.A=M4();}
      else{o.removeFromParent();o.updateMatrixWorld(true);it.box.setFromObject(o);}
      it.c=it.box.getCenter(at(0,0,0));
      // its place on the mat
      if(it.id){const [x,y,turn=0,R0]=PLACE[it.id],R=R0||P[it.id].R||UPZ,m=M4().set(R[0],R[1],R[2],0,R[3],R[4],R[5],0,R[6],R[7],R[8],0,0,0,0,1);
        box.setFromBufferAttribute(P[it.id].geo.attributes.position).applyMatrix4(m);
        it.L=mov(x,y,0).multiply(M4().makeRotationZ(turn*D)).multiply(mov(-(box.min.x+box.max.x)/2,-(box.min.y+box.max.y)/2,-box.min.z+.2)).multiply(m);}
      else{const [x,y,dx]=ROWS[it.kind],n=count[it.kind]=(count[it.kind]??-1)+1;
        it.L=it.kind==='M3'?mov(x+n*dx,y,.2):mov(x+n*dx,y,it.kind==='4 × 16'?3.5:2.7).multiply(M4().makeRotationX(-Math.PI/2));}
      root.add(o);o.matrixAutoUpdate=false;
      it.mats=[];o.traverse(q=>{if(q.isMesh)it.mats.push([q,q.material]);});
      if(it.id){it.hull=new THREE.Mesh(o.userData.hull,glow);o.add(it.hull);it.hull.renderOrder=1;it.ghost=new THREE.Mesh(P[it.id].geo,ghost);it.ghost.matrixAutoUpdate=false;it.ghost.renderOrder=3;root.add(it.ghost);it.hull.frustumCulled=it.ghost.frustumCulled=false;it.hull.visible=it.ghost.visible=false;}
    }
    // a white bar on every servo shaft, for the step that sets them to the middle
    const shaft={base_servo:at(0,0,0),shoulder_servo:at(O[0],0,O[1]),elbow_servo:at(E[0],0,E[1]),wrist_servo:at(W[0],0,W[1]),grip_servo:at(FA[0],FA[1],0)};
    [['base_servo','Base'],['shoulder_servo','Shoulder'],['elbow_servo','Elbow'],['wrist_servo','Wrist'],['grip_servo','Gripper']].forEach(([id,n],i)=>{
      const it=items.find(q=>q.id===id),mi=i>2,p=shaft[id].clone().applyMatrix4(it.L);box.copy(it.box).applyMatrix4(it.L);
      const h=new THREE.Group(),b=mesh(new RoundedBoxGeometry(mi?20:26,mi?4:6,2,2,.8),M.white);b.position.x=mi?7:9;h.add(b);h.position.set(p.x,p.y,box.max.z+1);h.userData.tag=n;h.visible=false;root.add(h);testers.push(h);});
  }

  /* ---------- what happens in a step ---------- */
  // a group while it is not in the arm yet: turned by `rot`, standing on the mat at `spot`
  const yawOf=d=>((d.az??SEE)-SEE)*D;
  function standing(k,i,spot,rot,yaw){
    const q=new THREE.Quaternion().setFromAxisAngle(AZ,yaw).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(...(rot||[0,0,0]).map(x=>x*D)))),m=M4().makeRotationFromQuaternion(q);
    const b=new THREE.Box3(),e=new THREE.Box3();for(const it of items)if(it.top===k&&it.at<=i)b.union(e.copy(it.box).applyMatrix4(M4().multiplyMatrices(m,it.A)));
    return mov(spot[0]-(b.min.x+b.max.x)/2,spot[1]-(b.min.y+b.max.y)/2,-b.min.z+.3).multiply(m);}
  function buildDur(){
    const KS=['base','deck','turret','upper','fore','hand'],mount={base:0};S.defs.forEach((d,i)=>{if(d.bring)mount[d.bring[0]]=i;});
    for(const it of items)it.at=S.defs.findIndex(q=>q.k===it.step);
    let yaw=0;const last={};
    S.defs.forEach((d,i)=>{
      if(!d.solo&&!d.sheet&&!d.main)yaw=yawOf(d);
      d.X={};for(const k of KS){
        if(i>=mount[k]){d.X[k]=mov(STAND[0],STAND[1],0).multiply(M4().makeRotationZ(yaw));continue;}
        if(d.solo===k)last[k]=[d.rot,yawOf(d)];
        d.X[k]=last[k]?standing(k,i,d.solo===k?WORK:WAIT,last[k][0],d.solo===k?last[k][1]:0):null;}
      const its=d.items=items.filter(q=>q.at===i),t0=its.length?Math.min(...its.map(q=>q.t)):0,p=S.defs[i-1]?.X;
      const turned=p&&KS.some(k=>d.X[k]&&p[k]&&!same(d.X[k],p[k]));
      d.go=d.bring?2.1:turned?TURN+.1:.2;
      for(const q of its)q.t0=d.go+(q.t-t0)*PACE;
      d.near=d.bring?1.5:d.go+FLY+.2;                                    // when the camera comes closer
      d.dur=d.len||(its.length?Math.max(...its.map(q=>q.t0))+FLY+PUSH+.9:2.4);});
  }
  const same=(a,b)=>a.elements.every((v,i)=>Math.abs(v-b.elements[i])<.01);
  // from matrix a to b, turning around the point c, lifted on the way
  const pa=at(0,0,0),pb=at(0,0,0),qa=new THREE.Quaternion(),qb=new THREE.Quaternion(),one=at(1,1,1),tm=M4();
  function between(a,b,c,u,lift=0,out=M4()){
    pa.copy(c).applyMatrix4(a);pb.copy(c).applyMatrix4(b);qa.setFromRotationMatrix(a);qb.setFromRotationMatrix(b);
    pa.lerp(pb,u);pa.z+=lift*Math.sin(Math.PI*u);qa.slerp(qb,u);out.compose(pa,qa,one);return out.multiply(tm.makeTranslation(-c.x,-c.y,-c.z));}
  const mid=k=>{const b=new THREE.Box3(),e=new THREE.Box3();for(const it of items)if(it.top===k)b.union(e.copy(it.box).applyMatrix4(it.A));return b.getCenter(at(0,0,0));},MID={};
  function draw(i,t){
    const d=S.defs[i];if(!d||!d.X)return;
    S.i=i;S.t=t;S.cur=d;const pr=S.defs[i-1];
    // the arm itself moves only in the last steps
    if(d.free==='cal'){const w=Math.sin(Math.min(t,d.dur)/d.dur*Math.PI*2);pose(0,100+w*4,-10-w*3,-90,-18);}
    else if(d.free==='move'){const q=t/d.dur*Math.PI*2,s=1-Math.cos(q);pose(36*Math.sin(q),100-18*s,-10-9*s,-90,-14+13*Math.sin(q*3));}
    else pose(0,90,0,0,0);
    mats(live);for(const k of GK)live[k].multiply(M4().copy(zero[k]).invert());
    // where every group is now
    const X={};
    for(const k in d.X){const to=d.X[k];if(!to)continue;const from=pr?.X[k],c=MID[k]||(MID[k]=mid(k));
      if(!from||same(from,to)){X[k]=to;continue;}
      if(d.bring?.[0]===k){const near=M4().copy(to).multiply(mov(...d.bring[1]));X[k]=t<1.4?between(from,near,c,ez(t/1.4),60):between(near,to,c,ez((t-1.4)/.6));}
      else X[k]=between(from,to,c,ez(t/TURN),d.X[k].elements[14]>1||from.elements[14]>1||d.rot?35:0);}
    const pts=[];
    for(const it of items){
      const now=it.at===i,o=it.o,home=it.at<=i&&X[it.top]?M4().multiplyMatrices(X[it.top],live[it.gk]).multiply(it.A):null;
      if(it.at<i&&home)o.matrix.copy(home);
      else if(!now||!home||t<it.t0)o.matrix.copy(it.L);
      else{const near=M4().copy(X[it.top]).multiply(mov(it.from.x,it.from.y,it.from.z)).multiply(it.A),far=it.from.lengthSq()>1,u=t-it.t0;
        if(!far)between(it.L,home,it.c,ez(u/(FLY+.2)),50,o.matrix);
        else if(u<FLY)between(it.L,near,it.c,ez(u/FLY),50,o.matrix);
        else{const w=ez((u-FLY)/PUSH);between(near,home,it.c,w,0,o.matrix);if(it.spin)o.matrix.multiply(M4().makeTranslation(it.c.x,it.c.y,it.c.z)).multiply(M4().makeRotationAxis(it.id?v1.copy(it.from).normalize():AZ,(1-w)*it.spin*Math.PI)).multiply(M4().makeTranslation(-it.c.x,-it.c.y,-it.c.z));}}
      it.in=now?t>=it.t0+FLY+PUSH:it.at<i;
      const lit=now&&!d.sheet||!!NUM[it.id]&&it.at<i&&d.bring?.[0]===it.top;
      if(it.hull){it.hull.visible=lit;for(const [q] of it.mats)q.renderOrder=lit?1.5:0;   // drawn after its outline, so the outline shows only around it
        it.ghost.visible=lit&&(now?!it.in&&t>d.go-.3:t<2);if(it.ghost.visible)it.ghost.matrix.copy(now?home:M4().multiplyMatrices(d.X[it.top],it.A));
        if(lit&&!it.in){v1.copy(it.c).applyMatrix4(o.matrix);v2.copy(it.c).applyMatrix4(home);root.localToWorld(v1);root.localToWorld(v2);if(v1.distanceTo(v2)>.1)pts.push(v1.clone(),v2.clone());}}
      else if(it.lit!==lit){it.lit=lit;for(const [q,m] of it.mats)q.material=lit&&m===M.steel?hot:m;}
    }
    testers.forEach((h,k)=>{h.visible=d.k==='center';h.rotation.z=(1-ez(t/1.6))*(k%2?-70:60)*D+Math.PI/2;});
    lines.geometry.dispose();lines.geometry=new THREE.BufferGeometry().setFromPoints(pts);if(pts.length)lines.computeLineDistances();lines.visible=!!pts.length;
  }
  const lines=new THREE.LineSegments(new THREE.BufferGeometry(),new THREE.LineDashedMaterial({color:GLOW,dashSize:.05,gapSize:.035,transparent:true,opacity:.9}));lines.frustumCulled=false;if(!bare)scene.add(lines);

  // where the camera should stand. far: the parts on the mat and where they go; otherwise close to where they go
  function view(i,aspect,fov,h0=600,far=false){
    const d=S.defs[i],slim=aspect*h0<560,low=52/h0,top=(slim?56:14)/h0,safe=1-low-top,b=new THREE.Box3(),e=new THREE.Box3(),X=it=>M4().multiplyMatrices(d.X[it.top],it.A),put=(it,m)=>b.union(e.copy(it.box).applyMatrix4(m));
    let el=(d.el??24)*D,az=SEE*D,r;
    if(d.sheet){const print=d.sheet==='print',ids=d.sheet==='center'?/_servo$|_pot$/:null;for(const it of items)if(ids?ids.test(it.id||''):it.id?!!NUM[it.id]===print:!print)put(it,it.L);az=90*D;}
    else if(d.free||!d.items.length)for(const it of items)put(it,X(it));
    else{for(const it of d.items)put(it,X(it));
      if(far){for(const it of items)if(it.at<i&&it.top===(d.bring?.[0]||d.items[0].top))put(it,X(it));for(const it of d.items)if(it.t0<d.go+1)put(it,it.L);if(d.bring)for(const it of items)if(it.top===d.bring[0]&&it.at<i)put(it,M4().multiplyMatrices(S.defs[i-1].X[it.top],it.A));el=Math.max(el,36*D);}}
    const c=b.getCenter(at(0,0,0)),s=b.getSize(at(0,0,0)),f=fov*D/2,h=Math.atan(Math.tan(f)*aspect);
    r=s.length()/200;
    let dist;
    if(d.sheet||far){const up=(s.y*Math.sin(el)+s.z*Math.cos(el))/200;dist=Math.max(s.x/200*1.1/Math.tan(h),up*1.12/safe/Math.tan(f))+s.y/200*Math.cos(el);}
    else{r=Math.max(.75,d.r||r);dist=r*(slim?.86:1.06)/Math.sin(Math.min(Math.atan(Math.tan(f)*safe),h));}
    dist=Math.min(16,Math.max(1.6,dist));
    const t=at(c.x/100,c.z/100,-c.y/100);t.y-=dist*Math.tan(f)*(low-top);                    // between the title card and the play bar
    return {t:t.toArray(),p:[t.x+dist*Math.cos(el)*Math.cos(az),t.y+dist*Math.sin(el),t.z+dist*Math.cos(el)*Math.sin(az)]};
  }

  // names next to what the step is about
  function tags(camera,w,h){
    const d=S.cur;if(!d)return [];const out=[],put=(m,c,text,n,dy=0)=>{v1.copy(c).applyMatrix4(m);root.localToWorld(v1).project(camera);if(v1.z<1&&Math.abs(v1.x)<.98&&Math.abs(v1.y)<.98)out.push({text,n,x:(v1.x+1)/2*w,y:(1-v1.y)/2*h+dy});};
    if(d.k==='center')testers.forEach(o=>put(o.matrix,v2.set(0,0,0),o.userData.tag,0,-20));
    else if(d.sheet){const seen={};for(const it of items){const num=it.id&&NUM[it.id];if(d.sheet==='print'?num:!num){const k=num||(it.id?BUY[it.id]||(/horn/.test(it.id)?(/^(wrist|grip)/.test(it.id)?'Small horn':'Disc horn'):null):it.kind);if(!k||seen[k])continue;seen[k]=1;if(num){if(w>560)put(it.L,it.c,it.tag,num);}else if(/horn|small|10k/i.test(k))put(it.L,it.c,k,0,h*.03);}}}
    else for(const it of d.items)if(it.tag&&S.t>it.t0-.6){box.copy(it.box).applyMatrix4(it.o.matrix);put(M4(),v2.set((box.min.x+box.max.x)/2,(box.min.y+box.max.y)/2,box.max.z),it.tag,it.num,-16);}
    if(d.bring){const it=items.find(q=>q.id==={deck:'deck',turret:'turntable',upper:'drive_plate',fore:'forearm',hand:'hand'}[d.bring[0]]);box.copy(it.box).applyMatrix4(it.o.matrix);put(M4(),v2.set((box.min.x+box.max.x)/2,(box.min.y+box.max.y)/2,box.max.z),{deck:'Base deck',turret:'Turntable',upper:'Upper arm',fore:'Forearm',hand:'Hand'}[d.bring[0]],0,-16);}
    return out;
  }
  function setLook({armColor:c,shadows}){M.accent.color.set(c);key.castShadow=shadows;}
  return {scene,root,pose,M,ready,draw,view,tags,setLook,S,P,G,items,setDefs:d=>{S.defs=d;if(Object.keys(P).length)buildDur();},poly:()=>Object.values(P).reduce((a,p)=>a+p.geo.attributes.position.count/3,0)};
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
