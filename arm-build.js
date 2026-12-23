// The MS arm: the real printed parts, their screws and servos. createArm gives the finished arm (studio and landing page),
// createBuild the workbench of the build guide, where it comes together step by step.
// Everything inside `root` is in millimetres with z up: x forward, y to the arm's left.
// Part shapes: EEZYbotARM MK2 by daGHIZmo, CC BY-NC (files/ms-parts.bin, simplified from the original files). The MS logo on 006, 012 and 019 is ours.
import * as THREE from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';

const D=Math.PI/180, HO=94.25;

// joints at rest: upper arm straight up, forearm level
const J={O:[0,HO],E:[0,HO+135],W:[147,HO+135],T:[-57,HO+135],V:[-57,HO],F:[-37.97,114.44],A:[-37.97,249.44],C:[32.59,257.28],Q:[179.59,257.28]};
const CLAW=[180.2,-12.08,219.49], PIVR=[CLAW[0]+20.56,CLAW[1]+3.58], PIVL=[CLAW[0]+20.56,CLAW[1]+21.68], SHAFT=[CLAW[0]+37.9,CLAW[1]+12.63], FZ=CLAW[2]-3.4;

// the 19 printed parts, in the designer's own numbering: number, id, name, file, 1 = white
export const PARTS=[
  ['001','001','Turntable','001_turntable'],['002','002','Upper arm','002_upper_arm'],['003','003','Drive lever','003_drive_lever',1],['004','004','Straight link, 135 mm','004_straight_link_135',1],
  ['005','005','Angled link, 135 mm','005_angled_link_135',1],['006','006','Forearm','006_forearm'],['007','007','Elbow triangle','007_elbow_triangle',1],['008','008','Top link, 147 mm','008_top_link_147',1],
  ['009','009','Front bracket','009_front_bracket',1],['010','010','Small gear, 25 teeth','010_small_gear_25_teeth',1],['011','011','Big gear','011_big_gear',1],['012','012','Main base','012_main_base'],
  ['013','013','Ball track plate','013_ball_track_plate',1],['014','014','Claw plate','014_claw_plate',1],['015','015','Right finger','015_right_finger'],['016','016','Claw drive gear','016_claw_drive_gear',1],
  ['017','017','Left finger','017_left_finger'],['018','018','Claw driven gear','018_claw_driven_gear',1],['019','019','Base cover','019_base_cover',1],
];
const NUM=Object.fromEntries(PARTS.map(p=>[p[1],p[0]])),WHITE=new Set(PARTS.filter(p=>p[4]).map(p=>p[1]));

// which moving group each part belongs to
const GROUP={'001':'turret','011':'turret','002':'upper','003':'lever','004':'link4','005':'link5','006':'fore','007':'tri','008':'link8','009':'wrist','014':'claw','015':'fingR','016':'gearD','017':'fingL','018':'fingL','012':'base','013':'track','010':'gear1','019':'base'};

// the floor of the engraved MS logo, painted in the other colour: [paint, test on x, y, z]
const on=(v,w)=>Math.abs(v-w)<.08;
const LOGO={'012':['paint',(x,y)=>{const q=-.309*x+.951*Math.abs(y);return on(q,37.66)||on(q,37.86);}],'006':['paint',(x,y,z)=>on(x,11.2)&&y>12&&y<44&&z<0],'019':['accent',(x,y,z)=>on(z,-3.4)]};

// the shapes are read once and shared by the studio arm and the guide
const FILES={};
function load(url){return FILES[url]||(FILES[url]=fetch(url).then(r=>{if(!r.ok)throw Error(r.status);return r.arrayBuffer();}).then(buf=>({buf,geos:{}})).catch(e=>{delete FILES[url];throw e;}));}

/* ---------- the bench of the build guide, in mm: x to the right, y away from you ---------- */
const MAT={w:940,d:560};
const STAND=[25,95],WORK=[0,-115],WAIT=[305,-150];      // where the arm stands, where a group is put together, where it waits
const UPZ=[1,0,0,0,1,0,0,0,1],OVER=[1,0,0,0,-1,0,0,0,-1],LONG=[0,0,1,0,1,0,-1,0,0];   // which way a part lies: its own z up, z down, z along x
// part: place x, y, turn in degrees, which way up (printed parts lie as they came off the printer)
const PLACE={'012':[-372,205],'001':[-226,207],'013':[-408,110],'011':[-318,110],'019':[-228,112,0,OVER],'006':[-345,42,90],'010':[-196,42],'002':[-372,-8,90],'007':[-228,-8],'008':[-372,-50,90],'003':[-228,-52],
  '005':[-376,-86,90],'009':[-256,-92],'014':[-192,-92],'004':[-376,-124,90],'015':[-252,-132],'017':[-182,-132],'018':[-252,-172],'016':[-190,-172],
  servoB:[190,190,90],servoS:[230,190,90],servoE:[270,190,90],servoG:[306,190,90],bearing:[345,190],hornB:[185,125,90],hornS:[225,125,90],hornE:[265,125,90],rod60:[335,125,0,LONG],rod32:[400,125,0,LONG]};
// screws, nuts and balls lie in rows: kind, first x, y, how far apart, how many in a row
const ROWS={'M6 × 25':[165,75,10],'M4 × 40':[205,75,10],'M4 × 30':[245,75,10],'M4 × 20':[285,75,11],'M3 × 20':[165,5,8],'M3 × 16':[205,5,8],'M3 × 12':[238,5,8],'M3 × 10':[292,5,8],'M3 × 8':[325,5,8],'Servo screw':[355,5,9],
  'M3':[165,-45,10],'M4':[270,-45,12],'M6':[395,-45,10],'Small screw':[428,-40,9],'ball':[385,206,8,5]};
const MARKS=[...Object.entries({'012':[0,-54],'001':[52,0],'013':[0,-48],'011':[0,-48],'019':[46,0],'006':[118,0],'010':[32,0],'002':[92,0],'007':[52,0],'008':[92,0],'003':[50,0],'005':[87,0],'009':[0,-20],'014':[0,-21],'004':[87,0],'015':[0,-17],'017':[0,-20],'018':[22,0],'016':[20,0]}).map(([k,[x,y]])=>[k,PLACE[k][0]+x,PLACE[k][1]+y,11]),
  ['MG996R',230,150],['MG90S',306,150],['606ZZ',345,170],['6 mm',401,162],['4 × 60 mm',335,113,8],['4 × 32 mm',400,113,8],['M6 × 25',165,40,8],['M4 × 40',205,26,8],['M4 × 30',245,36,8],['M4 × 20',307,45,8],['M3 × 20',169,-22,8],['M3 × 16',207,-18,8],['M3 × 12',250,-14,8],['M3 × 10',292,-12,8],['M3 × 8',326,-10,8],['M3',200,-60,8],['M4',318,-62,8],['M6',395,-62,8]];
const GLOW=0x18b8f5;                                   // what the current step is about
const SEE=72;                                          // the camera stays on this side; the arm is turned instead

export function createBuild({url,env,armColor,bare=false,inside=true}){
  const scene=new THREE.Scene();scene.environment=env;scene.environmentIntensity=.9;
  const key=new THREE.DirectionalLight(0xfffaf2,2);
  if(!bare){
  key.position.set(2.2,6,3.2);key.castShadow=true;key.shadow.mapSize.set(2048,2048);
  Object.assign(key.shadow.camera,{left:-5,right:5,top:4,bottom:-4,near:1,far:14});key.shadow.bias=-.0005;key.shadow.normalBias=.015;key.shadow.radius=4;scene.add(key);
  const fill=new THREE.DirectionalLight(0xdfe8ff,.5);fill.position.set(-4,3,-3);scene.add(fill);}

  /* ---------- materials ---------- */
  const std=(color,roughness,metalness=0)=>new THREE.MeshStandardMaterial({color,roughness,metalness});
  const M={body:std(0xf1f0eb,.5),paint:std(0xf4f3ee,.5),accent:std(armColor,.55),steel:std(0xc9ced6,.3,1),dark:std(0x6b7077,.4,1),servo:std(0x24262a,.45),blue:std(0x2c5f9e,.35),white:std(0xeeeeea,.5),brass:std(0xb99a4e,.35,1),wire:std(0x8a4a22,.6),rub:std(0x101113,.9)};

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
  const made={};
  const once=(k,f)=>{const o=(made[k]||(made[k]=bare?f():lump(f()))).clone();return o;};      // one shape per kind, few meshes
  function lump(o){o.updateMatrixWorld(true);const m=new Map(),g=new THREE.Group();o.traverse(q=>{if(!q.isMesh)return;if(!m.has(q.material))m.set(q.material,[]);m.get(q.material).push([q.geometry,q.matrixWorld]);});for(const [mt,l] of m)g.add(mesh(join(l,false),mt));return g;}
  const screw=(d,len)=>{const o=once(`s${d}x${len}`,()=>screw1(d,len));o.userData.kind=`M${d} × ${len}`;return o;},nut=d=>{const o=once('n'+d,()=>nut1(d));o.userData.kind='M'+d;return o;},tap=(l=10)=>{const o=once('t'+l,()=>tap1(l));o.userData.kind=l===7?'Small screw':'Servo screw';return o;};
  function screw1(d,len){
    const o=new THREE.Group(),hd=d*.85,hh=d;o.add(cyl(hd,hh,hh/2,M.steel,28),cyl(hd*.52,.4,hh+.05,M.rub,6),cyl(d/2*.97,len,-len/2,M.steel,16));
    if(bare)return o;const g=new THREE.TorusGeometry(d/2*.95,d*.05,5,16);for(let z=-len*.35;z>-len;z-=d*.42){const t=new THREE.Mesh(g,M.dark);t.position.z=z;o.add(t);}
    return o;}
  function nut1(d){const af=({3:5.5,4:7,6:10})[d]/2/Math.cos(Math.PI/6),h=d*1.1,s=new THREE.Shape();for(let i=0;i<6;i++){const a=i*Math.PI/3;s[i?'lineTo':'moveTo'](Math.cos(a)*af,Math.sin(a)*af);}
    const p=new THREE.Path();p.absarc(0,0,d/2,0,Math.PI*2,true);s.holes.push(p);const o=new THREE.Group();const n=mesh(new THREE.ExtrudeGeometry(s,{depth:h*.72,bevelEnabled:true,bevelSize:.25,bevelThickness:.25,bevelSegments:1}),M.steel);n.position.z=.2;o.add(n);
    const rg=new THREE.TorusGeometry(d*.62,d*.14,8,24);const r=mesh(rg,M.blue);r.position.z=h*.86;o.add(r);return o;}
  function tap1(len=10){const o=new THREE.Group();o.add(cyl(2.6,1.4,.7,M.dark,20));const c=new THREE.CylinderGeometry(1.1,.4,len,10);c.rotateX(Math.PI/2);c.translate(0,0,-len/2);o.add(mesh(c,M.dark));return o;}

  function rod(len){const o=new THREE.Group();o.add(cyl(1.95,len,0,M.steel,16));if(bare)return o;const g=new THREE.TorusGeometry(1.9,.2,5,16);for(let z=-len/2+1;z<len/2;z+=1.8){const t=new THREE.Mesh(g,M.dark);t.position.z=z;o.add(t);}return o;}
  const label=(t,s,w,h)=>{const c=document.createElement('canvas');c.width=256;c.height=128;const g=c.getContext('2d');g.fillStyle='#d9dbde';g.fillRect(0,0,256,128);g.fillStyle='#17191c';g.textAlign='center';g.font='700 46px Arial';g.fillText(t,128,62);g.font='600 22px Arial';g.fillText(s,128,96);
    const x=new THREE.CanvasTexture(c);x.colorSpace=THREE.SRGBColorSpace;return new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshStandardMaterial({map:x,roughness:.6,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-8}));};
  // shaft at the origin along +z, case top at z = 0, long side toward -x
  function servo(micro){
    const o=new THREE.Group(),[L,B,H,ear,eh,off]=micro?[22.8,12.2,22.5,32.2,4.8,5.6]:[40.7,19.7,36.5,54,8.2,9.9],m=micro?M.blue:M.servo,cx=-(L/2-off);
    const b=mesh(new RoundedBoxGeometry(L,B,H,2,micro?.8:1.2),m);b.position.set(cx,0,-H/2);o.add(b);
    const s=new THREE.Shape();const w=ear/2,q=B/2-.3;s.moveTo(-w,-q);s.lineTo(w,-q);s.lineTo(w,q);s.lineTo(-w,q);for(const sx of [-1,1])for(const sy of micro?[0]:[-1,1]){const p=new THREE.Path();p.absarc(sx*(L/2+(ear-L)/4),sy*4.9,micro?1:2.2,0,Math.PI*2,true);s.holes.push(p);}
    const e=mesh(new THREE.ExtrudeGeometry(s,{depth:2.4,bevelEnabled:false}),m);e.position.set(cx,0,-eh-2.4);o.add(e);
    o.add(cyl(micro?5.7:9.4,micro?3:1.6,micro?1.5:.8,m,28),cyl(micro?2.3:2.9,micro?6:6,micro?3:3,M.brass,18));
    for(const f of [1,-1]){const l=label(micro?'MG90S':'MG996R',micro?'gripper':'servo',L*.72,H*.36);l.rotation.x=Math.PI/2;if(f>0)l.rotation.y=Math.PI;l.position.set(cx,f*(B/2+.15),-H*.55);o.add(l);}
    const cv=new THREE.CatmullRomCurve3([at(cx-L/2,0,-H+3),at(cx-L/2-9,0,-H+3),at(cx-L/2-16,3,-H+8)]);const w3=mesh(new THREE.TubeGeometry(cv,12,micro?1.1:1.7,6),M.wire);o.add(w3);
    return o;}
  function horn(len,r=4){const s=new THREE.Shape();s.absarc(0,0,r,Math.PI/2,Math.PI*1.5,false);s.lineTo(len,-2.2);s.absarc(len,0,2.2,-Math.PI/2,Math.PI/2,false);s.lineTo(0,r);const h=new THREE.Path();h.absarc(0,0,1.4,0,Math.PI*2,true);s.holes.push(h);
    for(let i=1;i<5;i++){const p=new THREE.Path();p.absarc(r+(len-r)*i/4.4,0,.7,0,Math.PI*2,true);s.holes.push(p);}const o=new THREE.Group();o.add(mesh(new THREE.ExtrudeGeometry(s,{depth:2.2,bevelEnabled:false}),M.white));return o;}
  function bearing(){const o=new THREE.Group(),s=new THREE.Shape();s.absarc(0,0,8.5,0,Math.PI*2);const p=new THREE.Path();p.absarc(0,0,3,0,Math.PI*2,true);s.holes.push(p);o.add(mesh(new THREE.ExtrudeGeometry(s,{depth:6,bevelEnabled:false,curveSegments:32}),M.steel));
    for(const z of [-.05,6.05]){const r=new THREE.Mesh(new THREE.RingGeometry(4.6,7,32),M.dark);r.position.z=z;if(z<0)r.rotation.x=Math.PI;o.add(r);}return o;}
  const ball=()=>{const o=once('ball',()=>{const g=new THREE.Group();g.add(mesh(new THREE.SphereGeometry(3,18,14),M.steel));return g;});o.userData.kind='ball';return o;};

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
      const m=mesh(geo,WHITE.has(h.id)?M.body:M.accent);if(logo)m.add(logo);
      if(!bare)m.userData.hull=geos[h.id+'!']||(geos[h.id+'!']=hull(Float32Array.from(new Int16Array(buf,o+h.o,h.v*3),x=>x/100),new Uint16Array(buf,o+h.o+Math.ceil(h.v*6/4)*4,h.i)));const Q=h.R;m.quaternion.setFromRotationMatrix(new THREE.Matrix4().set(Q[0],Q[1],Q[2],0,Q[3],Q[4],Q[5],0,Q[6],Q[7],Q[8],0,0,0,0,1));m.position.fromArray(h.p).sub(restOf(GROUP[h.id]));m.name=h.id;m.visible=false;m.userData.mat=m.material;G[GROUP[h.id]].add(m);
      P[h.id]={geo,mesh:m,s:h.s};}
    make();
  });

  /* ---------- the items of every step ---------- */
  // each: object in place, where it comes from (mm), the step that brings it, start and length in seconds
  const items=[];
  const add=(step,o,from,t,opt={})=>{const it={step,o,p1:o.position.clone(),from:at(...from),t,len:opt.len||.9,line:opt.line!==false,tag:opt.tag,num:opt.num,spin:opt.spin||0,q1:o.quaternion.clone()};o.visible=false;items.push(it);return it;};
  const big=(name,o)=>{o.name=name;return o;};                     // it has a place of its own on the mat
  const put=(g,o,x,y,z,rx=0,ry=0,rz=0)=>{o.position.set(x,y,z).sub(restOf(g));o.rotation.set(rx,ry,rz);G[g].add(o);return o;};
  const side=(g,o,x,y,z,dir)=>put(g,o,x,y,z,dir>0?-Math.PI/2:Math.PI/2);   // local +z toward +y (dir 1) or -y
  const Px=(step,id,from,t,opt={})=>add(step,P[id].mesh,from,t,{tag:PARTS.find(p=>p[1]===id)[2],num:id,...opt});
  // a screw through a joint: head outside, locknut on the other side
  const joint=(step,g,k,head,nutY,d,len,t,tag)=>{const s=Math.sign(head-nutY);add(step,side(g,screw(d,len),J[k][0],head,J[k][1],s),[0,s*45,0],t,{tag,spin:3});
    add(step,side(g,nut(d),J[k][0],nutY,J[k][1],-s),[0,-s*38,0],t+.5,{spin:-3});};

  function make(){
    let S;
    // base
    S='servoB';Px(S,'012',[0,0,90],0,{line:false});const sb=put('base',big('servoB',servo()),-56.25,0,40);add(S,sb,[0,0,110],.9,{tag:'MG996R'});
    for(const [x,y] of [[-41.2,-4.9],[-41.2,4.9],[-91.5,-4.9],[-91.5,4.9]])add(S,put('base',tap(),x,y,32),[0,0,60],1.8+(x<-60?.3:0)+(y>0?.15:0),{spin:4});
    [[-40.5,24],[-40.5,-24],[37.5,0]].forEach(([x,y],i)=>add(S,put('base',nut(3),x,y,30.6),[0,0,55],3+i*.25,{tag:i?0:'M3'}));
    S='bearing';Px(S,'013',[0,0,60],0,{line:false});add(S,put('track',big('bearing',bearing()),0,0,34),[0,0,-55],.9,{tag:'Bearing'});
    S='plate';[[-40.5,24],[-40.5,-24],[37.5,0]].forEach(([x,y],i)=>add(S,put('base',screw(3,12),x,y,38.4),[0,0,55],.9+i*.35,{tag:i?0:'M3 × 12',spin:4}));
    S='gear';const hb=put('gear1',big('hornB',horn(14,8)),-56.25,0,43.2);add(S,hb,[0,0,60],0,{tag:'Servo horn'});Px(S,'010',[0,0,75],.7);add(S,put('gear1',screw(3,8),-56.25,0,48.6),[0,0,70],1.5,{spin:4});
    S='balls';if(inside)for(let i=0;i<25;i++){const a=i/25*Math.PI*2;add(S,put('base',ball(),31*Math.cos(a),31*Math.sin(a),40.4),[0,0,70],i*.05,{line:false,tag:i===4?'Steel balls':0});}
    S='turn';Px(S,'001',[0,0,0],0,{line:false});add(S,put('turret',nut(6),0,0,53),[0,0,-60],.7,{tag:'M6'});Px(S,'011',[0,0,-60],1.4);
    for(const [i,y] of [[0,24],[1,-24]]){add(S,put('turret',screw(3,20),0,y,64),[0,0,75],2.2+i*.3,{tag:i?0:'M3 × 20',spin:4});add(S,put('turret',nut(3),0,y,44.4,Math.PI),[0,0,-45],2.5+i*.3,{spin:0});}
    S='m6';add(S,put('base',screw(6,25),0,0,34,Math.PI),[0,0,-80],1.1,{tag:'M6 × 25',spin:5});
    // arm
    S='upper';Px(S,'002',[0,0,110],0);Px(S,'003',[0,45,60],.8);const ro=side('turret',big('rod32',rod(32)),J.O[0],1.5,HO,1);add(S,ro,[0,80,0],1.7,{tag:'4 × 32 mm'});
    S='servoA';const se=side('turret',big('servoE',servo()),0,25,HO,-1);se.rotation.set(Math.PI/2,0,-Math.PI/2,'YXZ');orient(se,[0,-1,0],[0,0,1]);add(S,se,[0,90,0],.6,{tag:'MG996R'});
    const ss=big('servoS',servo());put('turret',ss,0,-25,HO);orient(ss,[0,1,0],[0,0,1]);add(S,ss,[0,-90,0],1.5,{tag:'MG996R'});
    const he=big('hornE',horn(24,6));put('lever',he,0,16.6,HO);orient(he,[0,1,0],[-1,0,0]);add(S,he,[0,60,0],0,{tag:'Servo horn'});const hs=big('hornS',horn(24,6));put('upper',hs,0,-16.6,HO);orient(hs,[0,-1,0],[0,0,1]);add(S,hs,[0,-60,0],.2);
    for(const s of [1,-1])for(const [i,x,z] of [[0,4.9,15],[1,-4.9,15],[2,4.9,-35],[3,-4.9,-35]]){const o=tap();put('turret',o,x,s*35.8,HO+z);orient(o,[0,s,0],[1,0,0]);add(S,o,[0,s*50,0],(s>0?1.5:2.4)+i*.12,{spin:4});}
    S='link4';Px(S,'004',[-70,0,20],0);joint(S,'lever','V',27.7,11.3,4,20,.9,'M4 × 20');
    S='link5';Px(S,'005',[-70,0,20],0);joint(S,'turret','F',-28.2,-12.9,4,20,.9,'M4 × 20');
    S='fore';Px(S,'006',[0,0,80],0);Px(S,'007',[0,-70,0],.8);add(S,side('tri',big('rod60',rod(60)),J.E[0],-4,J.E[1],1),[0,95,0],1.7,{tag:'4 × 60 mm'});
    add(S,side('tri',nut(4),0,20.5,J.E[1],1),[0,40,0],2.6,{tag:'M4',spin:4});add(S,side('tri',nut(4),0,-28.6,J.E[1],-1),[0,-40,0],2.8,{spin:-4});
    S='close';joint(S,'fore','T',27.7,9,4,20,0,'M4 × 20');joint(S,'tri','A',-28.6,-12.9,4,20,1,'M4 × 20');
    S='front';Px(S,'009',[80,0,0],0);joint(S,'wrist','W',-8,16.5,4,30,.8,'M4 × 30');Px(S,'008',[0,-60,20],1.7);joint(S,'tri','C',-28.6,-12.9,4,20,2.5,'M4 × 20');joint(S,'wrist','Q',-23.6,9.4,4,40,3.2,'M4 × 40');
    // gripper
    S='clawS';Px(S,'014',[70,0,0],0,{line:false});const sg=put('claw',big('servoG',servo(true)),SHAFT[0],SHAFT[1],CLAW[2]+.7);sg.rotation.set(Math.PI,0,0);add(S,sg,[0,0,60],.8,{tag:'MG90S'});
    for(const [i,x] of [[0,47.16],[1,18.96]])add(S,put('claw',tap(7),CLAW[0]+x,CLAW[1]+12.63,CLAW[2]+8),[0,0,45],1.7+i*.25,{spin:4});
    S='claw';Px(S,'016',[0,0,-45],0);Px(S,'018',[0,0,-60],.8);Px(S,'017',[0,0,-40],1.1);Px(S,'015',[0,0,-40],1.7);
    for(const [i,p,z] of [[0,PIVL,FZ-5],[1,PIVR,FZ]]){const b=put('claw',screw(3,i?12:16),p[0],p[1],z,Math.PI);add(S,b,[0,0,-50],2.5+i*.3,{tag:i?'M3 × 12':'M3 × 16',spin:4});add(S,put('claw',nut(3),p[0],p[1],CLAW[2]+5.4),[0,0,35],2.9+i*.3,{spin:-4});}
    S='clip';const bolt=put('claw',screw(3,10),CLAW[0]+.5,CLAW[1]+14.33,CLAW[2]+20.6);orient(bolt,[-1,0,0],[0,1,0]);add(S,bolt,[-40,0,0],1.5,{tag:'M3 × 10',spin:4});
    const bn=put('claw',nut(3),CLAW[0]+8.6,CLAW[1]+14.33,CLAW[2]+20.6);orient(bn,[1,0,0],[0,1,0]);add(S,bn,[40,0,0],1,{});
    // finish
    S='cables';const mk=(pts,r)=>{const o=mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts),60,r,7),M.wire);o.position.copy(restOf('turret')).multiplyScalar(-1);G.turret.add(o);return o;};
    if(!bare)cable=mk(cablePts(),1.3);if(cable)add(S,cable,[0,0,0],0,{line:false}).wire=1;Px(S,'019',[0,0,90],.9);
    for(const it of items)it.o.traverse(o=>{if(o.isMesh)o.frustumCulled=false;});
    if(!bare){bench();buildDur();}
  }
  // turn an object so its +z points along a, and its -x along b's opposite (b = where its +x goes)
  function orient(o,z,x){const Z=at(...z),X=at(...x),Y=Z.clone().cross(X);o.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(X,Y,Z));}
  let cable;
  const HOME={yaw:0,sh:100,el:-10};
  function cablePts(){                                  // gripper wire, at the home pose: through the forearm, down the back
    const a=(HOME.sh-90)*D,b=HOME.el*D,ex=-135*Math.sin(a),ez=HO+135*Math.cos(a),f=(x,z,y)=>at(ex+x*Math.cos(b)-z*Math.sin(b),y,ez+x*Math.sin(b)+z*Math.cos(b)),w=f(147,0,4);
    const c=at(CLAW[0]-147,0,CLAW[2]-229.25).add(at(w.x,0,w.z));
    return [at(c.x+16,2,c.z+26),at(c.x+4,3,c.z+31),at(c.x-10,4,c.z+22),f(140,14,4),f(90,14,4),f(30,16,4),f(-20,14,3),at(-62,-4,190),at(-60,-6,130),at(-52,-4,80),at(-70,0,62),at(-105,0,40),at(-150,-10,3)];}

  /* ---------- the bench ----------
     Nothing is ever hidden: a part lies in its place on the mat until its step, flies into the arm and stays there.
     Every item is moved by one matrix: `it.A` where it sits in the finished arm, `it.L` where it lies on the mat. */
  const TURN=.8,FLY=1.1,PUSH=.6,PACE=1.45;              // seconds: turn a group, bring a part, push it in; PACE spreads the starts
  const glow=new THREE.MeshBasicMaterial({color:GLOW,side:THREE.BackSide,depthWrite:false}),ghost=new THREE.MeshBasicMaterial({color:GLOW,transparent:true,opacity:.2,depthWrite:false}),hot=std(GLOW,.35,.3);
  const testers=[],M4=()=>new THREE.Matrix4(),v1=at(0,0,0),v2=at(0,0,0),q1=new THREE.Quaternion(),box=new THREE.Box3(),AY=at(0,1,0);
  const ez=x=>x<0?0:x>1?1:x*x*(3-2*x),mov=(x,y,z)=>M4().makeTranslation(x,y,z);
  const GK=Object.keys(G),zero={},live={};
  const groupM=k=>G[k].matrixWorld;
  const top=k=>k==='base'||k==='gear1'?'base':k==='track'?k:/^(claw|fing|gearD)/.test(k)?'claw':'turret';   // what is carried in one piece
  const S={i:0,t:0,defs:[],cur:null};
  function mats(out){G.base.parent.updateMatrixWorld(true);const inv=M4().copy(root.matrixWorld).invert();for(const k of GK)out[k]=M4().multiplyMatrices(inv,groupM(k));}
  // bought parts are made of several pieces: one shape for the ghost, and a fatter one for the outline
  function solidOf(o){const l=[];o.traverse(q=>{if(q.isMesh)l.push([q.geometry,q.matrixWorld.clone()]);});return join(l,false);}
  function fatter(g,b){const c=b.getCenter(at(0,0,0)),s=b.getSize(at(0,0,0)),k=v=>(v+2)/v;return g.clone().applyMatrix4(mov(c.x,c.y,c.z).multiply(M4().makeScale(k(s.x),k(s.y),k(s.z))).multiply(mov(-c.x,-c.y,-c.z)));}
  function bench(){
    root.updateMatrixWorld(true);pose(HOME.yaw,HOME.sh,HOME.el,10);mats(zero);const count={};
    for(const it of items){
      const o=it.o;let g=o.parent;while(!GK.some(k=>G[k]===g))g=g.parent;it.gk=GK.find(k=>G[k]===g);it.top=top(it.gk);
      it.id=P[o.name]?o.name:null;it.big=PLACE[o.name]?o.name:null;it.kind=it.big?null:o.userData.kind;
      o.updateMatrix();it.A=M4().multiplyMatrices(zero[it.gk],o.matrix);o.visible=true;
      it.box=new THREE.Box3();o.position.set(0,0,0);o.quaternion.identity();o.updateMatrixWorld(true);
      if(it.id){const ge=P[it.id].geo;ge.computeBoundingBox();it.box.copy(ge.boundingBox);}
      else{o.removeFromParent();o.updateMatrixWorld(true);it.box.setFromObject(o);}
      it.c=it.box.getCenter(at(0,0,0));
      if(it.wire){it.L=it.A.clone();root.add(o);o.matrixAutoUpdate=false;it.mats=[];continue;}
      // its place on the mat
      if(it.big){const [x,y,turn=0,R=UPZ]=PLACE[it.big],m=M4().set(R[0],R[1],R[2],0,R[3],R[4],R[5],0,R[6],R[7],R[8],0,0,0,0,1);
        box.copy(it.box).applyMatrix4(m);
        it.L=mov(x,y,0).multiply(M4().makeRotationZ(turn*D)).multiply(mov(-(box.min.x+box.max.x)/2,-(box.min.y+box.max.y)/2,-box.min.z+.2)).multiply(m);}
      else{const [x,y,dx,per=99]=ROWS[it.kind],n=count[it.kind]=(count[it.kind]??-1)+1;
        it.L=it.kind==='ball'?mov(x+n%per*dx,y-Math.floor(n/per)*dx,3.2):/^M\d$/.test(it.kind)?mov(x+n*dx,y,.2):mov(x+n*dx,y,it.kind[0]==='M'?+it.kind[1]*.85+.1:2.7).multiply(M4().makeRotationX(-Math.PI/2));}
      root.add(o);o.matrixAutoUpdate=false;
      it.mats=[];o.traverse(q=>{if(q.isMesh)it.mats.push([q,q.material]);});
      if(it.big){const own=it.id?P[it.id].geo:solidOf(o);it.hull=new THREE.Mesh(it.id?o.userData.hull:fatter(own,it.box),glow);o.add(it.hull);it.hull.renderOrder=1;it.ghost=new THREE.Mesh(own,ghost);it.ghost.matrixAutoUpdate=false;it.ghost.renderOrder=3;root.add(it.ghost);it.hull.frustumCulled=it.ghost.frustumCulled=false;it.hull.visible=it.ghost.visible=false;}
    }
    // a white bar on every servo shaft, for the step that sets them to the middle
    [['servoB','Base'],['servoS','Shoulder'],['servoE','Elbow'],['servoG','Gripper']].forEach(([id,n],i)=>{
      const it=items.find(q=>q.big===id),mi=i>2,p=at(0,0,0).applyMatrix4(it.L);box.copy(it.box).applyMatrix4(it.L);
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
    const KS=['base','track','turret','claw'],mount={base:0};S.defs.forEach((d,i)=>{if(d.bring)mount[d.bring[0]]=i;});
    for(const it of items)it.at=S.defs.findIndex(q=>q.k===it.step);
    let yaw=0;const last={};
    S.defs.forEach((d,i)=>{
      if(!d.solo&&!d.sheet&&!d.main)yaw=yawOf(d);
      d.X={};for(const k of KS){
        if(i>=mount[k]){d.X[k]=mov(STAND[0],STAND[1],0).multiply(M4().makeRotationZ(yaw));continue;}
        if(d.solo===k)last[k]=[d.rot,yawOf(d)];
        d.X[k]=last[k]?standing(k,i,d.solo===k?WORK:WAIT,last[k][0],d.solo===k?last[k][1]:0):null;}
      // everything that stands is turned over together, to reach it from below
      if(d.tip){const m=M4().makeRotationZ(yaw).multiply(M4().makeRotationY(-d.tip*D)),b=new THREE.Box3(),e=new THREE.Box3();for(const it of items)if(it.at<=i&&i>=mount[it.top])b.union(e.copy(it.box).applyMatrix4(M4().multiplyMatrices(m,it.A)));
        for(const k of KS)if(i>=mount[k])d.X[k]=mov(STAND[0]-(b.min.x+b.max.x)/2,STAND[1]-(b.min.y+b.max.y)/2,-b.min.z+.3).multiply(m);}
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
  const mid=k=>{const b=new THREE.Box3(),e=new THREE.Box3();for(const it of items)if(it.top===k&&!it.wire)b.union(e.copy(it.box).applyMatrix4(it.A));return b.getCenter(at(0,0,0));},MID={};
  function draw(i,t){
    const d=S.defs[i];if(!d||!d.X)return;
    S.i=i;S.t=t;S.cur=d;const pr=S.defs[i-1];
    // the arm itself moves only in the last steps
    if(d.free==='cal'){const w=Math.sin(Math.min(t,d.dur)/d.dur*Math.PI*2);pose(0,100+w*4,-10-w*3,10);}
    else if(d.free==='move'){const q=t/d.dur*Math.PI*2,s=1-Math.cos(q);pose(32*Math.sin(q),100-11*s,-10-11*Math.sin(q*2),10+12*Math.sin(q*3));}
    else pose(HOME.yaw,HOME.sh,HOME.el,10);
    mats(live);for(const k of GK)live[k].multiply(M4().copy(zero[k]).invert());
    // where every group is now
    const X={};
    for(const k in d.X){const to=d.X[k];if(!to)continue;const from=pr?.X[k],one=d.tip||pr?.tip?'base':k,c=MID[one]||(MID[one]=mid(one));
      if(!from||same(from,to)){X[k]=to;continue;}
      if(d.bring?.[0]===k){const near=M4().copy(to).multiply(mov(...d.bring[1]));X[k]=t<1.4?between(from,near,c,ez(t/1.4),60):between(near,to,c,ez((t-1.4)/.6));}
      else X[k]=between(from,to,c,ez(t/TURN),d.tip||pr?.tip?70:d.X[k].elements[14]>1||from.elements[14]>1||d.rot?35:0);}
    const pts=[];
    for(const it of items){
      if(it.wire){it.o.visible=it.at<i&&!d.free||it.at===i&&t>=it.t0;it.o.matrix.copy(M4().multiplyMatrices(X[it.top]||it.A,it.A));it.in=true;continue;}
      const now=it.at===i,o=it.o,home=it.at<=i&&X[it.top]?M4().multiplyMatrices(X[it.top],live[it.gk]).multiply(it.A):null;
      if(it.at<i&&home)o.matrix.copy(home);
      else if(!now||!home||t<it.t0)o.matrix.copy(it.L);
      else{const near=M4().copy(X[it.top]).multiply(mov(it.from.x,it.from.y,it.from.z)).multiply(it.A),far=it.from.lengthSq()>1,u=t-it.t0;
        if(!far)between(it.L,home,it.c,ez(u/(FLY+.2)),50,o.matrix);
        else if(u<FLY)between(it.L,near,it.c,ez(u/FLY),50,o.matrix);
        else{const w=ez((u-FLY)/PUSH);between(near,home,it.c,w,0,o.matrix);if(it.spin)o.matrix.multiply(M4().makeTranslation(it.c.x,it.c.y,it.c.z)).multiply(M4().makeRotationAxis(it.id?v1.copy(it.from).normalize():AZ,(1-w)*it.spin*Math.PI)).multiply(M4().makeTranslation(-it.c.x,-it.c.y,-it.c.z));}}
      it.in=now?t>=it.t0+FLY+PUSH:it.at<i;
      const lit=now&&!d.sheet||!!it.id&&it.at<i&&d.bring?.[0]===it.top;
      if(it.hull){it.hull.visible=lit;for(const [q] of it.mats)q.renderOrder=lit?1.5:0;   // drawn after its outline, so the outline shows only around it
        it.ghost.visible=lit&&(now?!it.in&&t>d.go-.3:t<2);if(it.ghost.visible)it.ghost.matrix.copy(now?home:M4().multiplyMatrices(d.X[it.top],it.A));
        if(lit&&!it.in){v1.copy(it.c).applyMatrix4(o.matrix);v2.copy(it.c).applyMatrix4(home);root.localToWorld(v1);root.localToWorld(v2);if(v1.distanceTo(v2)>.1)pts.push(v1.clone(),v2.clone());}}
      else if(it.lit!==lit){it.lit=lit;for(const [q,m] of it.mats)q.material=lit&&m===M.steel?hot:m;}
    }
    testers.forEach((h,k)=>{h.visible=d.k==='center';h.rotation.z=(1-ez(t/1.6))*(k%2?-70:60)*D+((S.homeDeg||[90,100,80,30])[k]-90)*D+Math.PI/2;});
    lines.geometry.dispose();lines.geometry=new THREE.BufferGeometry().setFromPoints(pts);if(pts.length)lines.computeLineDistances();lines.visible=!!pts.length;
  }
  const lines=new THREE.LineSegments(new THREE.BufferGeometry(),new THREE.LineDashedMaterial({color:GLOW,dashSize:.05,gapSize:.035,transparent:true,opacity:.9}));lines.frustumCulled=false;if(!bare)scene.add(lines);

  // where the camera should stand. far: the parts on the mat and where they go; otherwise close to where they go
  function view(i,aspect,fov,h0=600,far=false){
    const d=S.defs[i],slim=aspect*h0<560,low=52/h0,top=(slim?56:14)/h0,safe=1-low-top,b=new THREE.Box3(),e=new THREE.Box3(),X=it=>M4().multiplyMatrices(d.X[it.top],it.A),put=(it,m)=>b.union(e.copy(it.box).applyMatrix4(m));
    let el=(d.el??24)*D,az=SEE*D,r;
    if(d.sheet){const print=d.sheet==='print',ids=d.sheet==='center'?/^(servo|horn)/:null;for(const it of items)if(it.wire)continue;else if(ids?ids.test(it.big||''):!!it.id===print)put(it,it.L);az=90*D;}
    else if(d.free||!d.items.length&&!d.bring)for(const it of items){if(!it.wire&&d.X[it.top])put(it,X(it));}
    else{for(const it of d.items.length?d.items:items.filter(q=>q.top===d.bring[0]&&q.at<i))if(!it.wire)put(it,X(it));
      if(far){for(const it of items)if(!it.wire&&it.at<i&&it.top===(d.bring?.[0]||d.items[0]?.top))put(it,X(it));for(const it of d.items)if(it.t0<d.go+1&&!it.wire)put(it,it.L);if(d.bring)for(const it of items)if(it.top===d.bring[0]&&it.at<i)put(it,M4().multiplyMatrices(S.defs[i-1].X[it.top],it.A));el=Math.max(el,36*D);}}
    const c=b.getCenter(at(0,0,0)),s=b.getSize(at(0,0,0)),f=fov*D/2,h=Math.atan(Math.tan(f)*aspect);
    r=s.length()/200;
    let dist;
    if(d.sheet||far){const up=(s.y*Math.sin(el)+s.z*Math.cos(el))/200;dist=Math.max(s.x/200*1.1/Math.tan(h),up*1.12/safe/Math.tan(f))+s.y/200*Math.cos(el);}
    else{r=d.r||Math.max(.75,r);dist=r*(slim?.86:1.06)/Math.sin(Math.min(Math.atan(Math.tan(f)*safe),h));}
    dist=Math.min(16,Math.max(d.r<.75?1.1:1.6,dist));
    const t=at(c.x/100,c.z/100,-c.y/100);t.y-=dist*Math.tan(f)*(low-top);                    // between the title card and the play bar
    return {t:t.toArray(),p:[t.x+dist*Math.cos(el)*Math.cos(az),t.y+dist*Math.sin(el),t.z+dist*Math.cos(el)*Math.sin(az)]};
  }

  // names next to what the step is about
  function tags(camera,w,h){
    const d=S.cur;if(!d)return [];const out=[],put=(m,c,text,n,dy=0)=>{v1.copy(c).applyMatrix4(m);root.localToWorld(v1).project(camera);if(v1.z<1&&Math.abs(v1.x)<.98&&Math.abs(v1.y)<.98)out.push({text,n,x:(v1.x+1)/2*w,y:(1-v1.y)/2*h+dy});};
    if(d.k==='center')testers.forEach(o=>put(o.matrix,v2.set(0,0,0),o.userData.tag,0,-20));
    else if(d.sheet){const seen={};for(const it of items){const num=it.id&&NUM[it.id];if(d.sheet==='print'?num:!num){const k=num||(/^horn/.test(it.big||'')?'Servo horn':it.kind);if(!k||seen[k])continue;seen[k]=1;if(num){if(w>560)put(it.L,it.c,it.tag,num);}else if(/horn|screw/i.test(k))put(it.L,it.c,k,0,h*.03);}}}
    else for(const it of d.items)if(it.tag&&S.t>it.t0-.6){box.copy(it.box).applyMatrix4(it.o.matrix);put(M4(),v2.set((box.min.x+box.max.x)/2,(box.min.y+box.max.y)/2,box.max.z),it.tag,it.num,-16);}
    if(d.bring){const it=items.find(q=>q.id==={track:'013',turret:'001',claw:'014'}[d.bring[0]]);box.copy(it.box).applyMatrix4(it.o.matrix);put(M4(),v2.set((box.min.x+box.max.x)/2,(box.min.y+box.max.y)/2,box.max.z),{track:'Ball track plate',turret:'Turntable',claw:'Gripper'}[d.bring[0]],0,-16);}
    return out;
  }
  function setLook({armColor:c,shadows}){M.accent.color.set(c);key.castShadow=shadows;}
  return {scene,root,pose,M,ready,draw,view,tags,setLook,S,P,G,items,setDefs:d=>{S.defs=d;if(Object.keys(P).length)buildDur();},poly:()=>Object.values(P).reduce((a,p)=>a+p.geo.attributes.position.count/3,0)};
}
const AZ=new THREE.Vector3(0,0,1);

/* ---------- the finished arm ----------
   root goes into any scene (1 unit = 100 mm, y up). Every printed part and servo is one object in `bits`
   ('001'…'019', 'servoB', 'servoS', 'servoE', 'servoG'); the screws of a moving group are together in 'hw-<group>'. */
export function createArm({url,color,inside=false}){
  const B=createBuild({url,env:null,armColor:color,bare:true,inside}),{G,M,items,root}=B,bits={};
  M.accent.color.set(color);root.removeFromParent();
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
  return {root,ready,bits,G,pose:B.pose,print:M.accent,mats:M,setColor:c=>M.accent.color.set(c)};
}
function join(list,uv){
  const parts=list.map(([g,m])=>{const q=g.index?g.toNonIndexed():g.clone();q.applyMatrix4(m);return q;}),n=parts.reduce((a,p)=>a+p.attributes.position.count,0),out=new THREE.BufferGeometry();
  for(const [k,z] of uv?[['position',3],['normal',3],['uv',2]]:[['position',3],['normal',3]]){const a=new Float32Array(n*z);let o=0;for(const p of parts){a.set(p.attributes[k].array,o);o+=p.attributes[k].array.length;}out.setAttribute(k,new THREE.BufferAttribute(a,z));}
  parts.forEach(p=>p.dispose());return out;
}
