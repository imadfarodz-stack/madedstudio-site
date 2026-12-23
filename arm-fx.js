/* Effects of the studio: the arm that opens into its parts, the light trail behind the gripper,
   the showroom light and the servo sounds. Nothing here moves the arm or talks to it: every effect
   only reads what is on screen. No sound files, no extra lights, no extra passes, so VR stays fast. */
import * as THREE from 'three';

const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),lerp=(a,b,t)=>a+(b-a)*t;

/* ---------- the open arm ----------
   x (forward), y (the arm's left) and z (up) in mm: where the middle of each part goes, seen from the camera `open`. */
const AT={
  '012':[-20,0,27],servoB:[-172,0,26],'019':[-168,0,104],'010':[-152,0,176],'013':[0,0,88],'011':[0,0,148],'001':[0,0,220],
  servoS:[98,-30,140],servoE:[158,-30,140],'003':[-100,0,238],'004':[-156,0,332],'005':[-98,0,336],'002':[14,0,344],
  '007':[-60,0,440],'006':[172,0,396],'008':[156,0,452],'009':[312,0,392],servoG:[388,0,396],'014':[396,0,330],
  '018':[318,0,318],'016':[318,0,280],'017':[352,0,226],'015':[414,0,226]};
// flat parts lean toward the eye, in degrees, so their shape shows
const LEAN={'019':52,'010':52,'013':38,'011':38,'014':58,'018':62,'016':62,'017':62,'015':62};
// screws stay in the part they hold
const WITH={'hw-base':'012','hw-track':'013','hw-gear1':'010','hw-turret':'001','hw-upper':'002','hw-lever':'003','hw-tri':'007','hw-fore':'006','hw-wrist':'009','hw-claw':'014'};
// what each part is called and what it does
export const ABOUT={
  '012':['Main base','Stands on the table and holds the base servo.'],
  '019':['Base cover','Closes the base over the wires.'],
  '010':['Small gear, 25 teeth','Sits on the base servo and turns the big gear.'],
  '011':['Big gear, 50 teeth','Twice the teeth, so twice the force to turn the arm.'],
  '013':['Ball track plate','Steel balls run on it, so the arm turns easily.'],
  '001':['Turntable','Turns left and right and carries two servos.'],
  '002':['Upper arm','Leans forward and back with the shoulder servo.'],
  '003':['Drive lever','Passes the push of the elbow servo to the straight link.'],
  '004':['Straight link, 135 mm','Lifts and lowers the forearm.'],
  '005':['Angled link, 135 mm','Keeps the elbow triangle level.'],
  '007':['Elbow triangle','Stays level while the arm bends.'],
  '008':['Top link, 147 mm','Keeps the gripper level.'],
  '006':['Forearm','Reaches out and carries the gripper.'],
  '009':['Front bracket','Joins the gripper to the forearm.'],
  '014':['Claw plate','Holds the gripper servo and both fingers.'],
  '016':['Claw drive gear','Sits on the gripper servo and moves the fingers.'],
  '018':['Claw driven gear','Turns the left finger.'],
  '017':['Left finger','Holds the cube from the left.'],
  '015':['Right finger','Holds the cube from the right.'],
  servoB:['Base servo','Turns the whole arm left and right.'],
  servoS:['Shoulder servo','Moves the upper arm.'],
  servoE:['Elbow servo','Moves the forearm through the drive lever.'],
  servoG:['Gripper servo','Opens and closes the fingers.']};
const LATE=.5,OPEN_T=1.15,SHUT_T=.6;           // seconds: how far apart the parts start, how long one flies

export function createOpen(MS,home,calm){
  const root=MS.root,V=()=>new THREE.Vector3(),M=()=>new THREE.Matrix4(),X={on:false,k:0,pick:null,busy:false};
  let parts=null,all=[],t=0,clock=0;
  const inv=M(),gm=M(),gi=M(),T=M(),m1=M(),m2=M(),q=new THREE.Quaternion(),UP=new THREE.Vector3(0,0,1),SIDE=new THREE.Vector3(1,0,0),q2=new THREE.Quaternion(),v=V(),toCam=V(),one=V();
  // softly out, with a small overshoot; softly back
  const out=x=>{x=clamp(x,0,1)-1;return 1+2.1*x*x*x+1.1*x*x;},back=x=>{x=clamp(x,0,1);return x*x*(3-2*x);};
  function prepare(){
    MS.pose(home.yaw,home.sh,home.el,30);root.updateWorldMatrix(true,true);inv.copy(root.matrixWorld).invert();
    const list=Object.keys(AT).filter(k=>MS.bits[k]),box=new THREE.Box3(),b1=new THREE.Box3();parts=new Map();
    for(const k of list){
      const b=MS.bits[k],c=V();box.makeEmpty();
      for(const o of b.children){m1.multiplyMatrices(inv,o.matrixWorld);b1.copy(o.geometry.boundingBox||(o.geometry.computeBoundingBox(),o.geometry.boundingBox)).applyMatrix4(m1);box.union(b1);}
      box.getCenter(c);const p=AT[k];
      parts.set(k,{k,c,d:new THREE.Vector3(p[0],p[1],p[2]).sub(c),lean:(LEAN[k]||0)*Math.PI/180,e:0,s:0,a:0,ph:c.x*.03+c.z*.05,late:0});
    }
    // the gripper leaves first and the base last, as you would take it apart
    [...parts.values()].sort((a,b)=>b.c.x+b.c.z-a.c.x-a.c.z).forEach((p,i,l)=>p.late=i/(l.length-1)*LATE);
    all=Object.entries(MS.bits).map(([k,b])=>({b,p:parts.get(WITH[k]||k)})).filter(x=>x.p);
    for(const {b,p} of all)b.traverse(o=>{if(o.isMesh)o.userData.part=p.k;});
  }
  X.set=on=>{if(on===X.on)return;if(on&&!parts)prepare();X.on=on;X.pick=null;t=calm?9:0;if(on)X.busy=true;for(const p of parts.values())p.from=p.e;};
  X.choose=k=>{X.pick=k&&k!==X.pick&&parts.has(k)?k:null;};
  // the pose on screen: the arm swings to its home pose while it opens. The real joints don't change
  X.pose=j=>{if(!X.k)return j;const o={};for(const k in home)o[k]=lerp(j[k],home[k],X.k);return {...j,...o};};
  // after the pose is set
  X.step=(dt,cam)=>{
    if(!X.busy)return;t+=dt;clock+=dt;
    X.k=X.on?Math.max(X.k,back(t/.7)):Math.min(X.k,1-back((t-.35)/.6));if(calm)X.k=+X.on;
    root.updateWorldMatrix(true,true);inv.copy(root.matrixWorld).invert();
    toCam.copy(cam.position).applyMatrix4(inv);let live=X.on||X.k>0;const f=1-Math.exp(-dt*9);
    for(const p of parts.values()){
      p.e=X.on?lerp(p.from,1,calm?1:out((t-p.late)/OPEN_T)):lerp(p.from,0,back((t-(LATE-p.late)*.4)/SHUT_T));
      const mine=X.pick===p.k;p.s+=((mine?1:0)-p.s)*(calm?1:f);
      if(mine)p.a+=dt*.9*(calm?0:1);else if(p.a){p.a%=2*Math.PI;if(p.a>Math.PI)p.a-=2*Math.PI;p.a*=1-f;if(Math.abs(p.a)<.002)p.a=0;}
      if(p.e>.0005||p.s>.001)live=true;
      v.copy(p.c).addScaledVector(p.d,p.e);if(!calm)v.z+=Math.sin(clock*1.1+p.ph)*2.2*clamp(p.e,0,1);
      if(p.s>.001)v.addScaledVector(one.copy(toCam).sub(v).normalize(),p.s*90);
      const s=1+p.s*.45;p.m=(p.m||M()).compose(v,q.setFromAxisAngle(SIDE,p.lean*clamp(p.e,0,1)).multiply(q2.setFromAxisAngle(UP,p.a)),one.setScalar(s)).multiply(m2.makeTranslation(-p.c.x,-p.c.y,-p.c.z));p.w=(p.w||V()).copy(v);
    }
    // the same move, said in the frame of the moving group the part hangs on
    for(const {b,p} of all){gm.multiplyMatrices(inv,b.parent.matrixWorld);gi.copy(gm).invert();b.matrixAutoUpdate=false;b.matrix.copy(gi).multiply(p.m).multiply(gm);b.matrixWorldNeedsUpdate=true;}
    if(!live){X.busy=false;for(const {b} of all){b.matrix.identity();b.matrixAutoUpdate=true;b.matrixWorldNeedsUpdate=true;}}
  };
  // the part under a point of the picture; small ones may be missed by a few pixels
  const ray=new THREE.Raycaster(),n2=new THREE.Vector2();
  X.hit=(x,y,w,h,cam,near=26)=>{
    if(!X.on)return null;ray.setFromCamera(n2.set(x/w*2-1,1-y/h*2),cam);
    const o=ray.intersectObjects(all.map(a=>a.b),true)[0];if(o)return o.object.userData.part;
    let best=null,bd=near;for(const p of parts.values()){v.copy(p.w).applyMatrix4(root.matrixWorld).project(cam);const d=Math.hypot((v.x+1)/2*w-x,(1-v.y)/2*h-y);if(d<bd){bd=d;best=p.k;}}
    return best;};
  return X;
}

/* ---------- the light trail: one ribbon, always facing the eye, that fades with time ---------- */
export function createTrail(N=160,LIFE=2.2){
  const geo=new THREE.BufferGeometry(),A=(k,n)=>{const a=new THREE.BufferAttribute(new Float32Array(N*2*n),n);a.setUsage(THREE.DynamicDrawUsage);geo.setAttribute(k,a);return a;};
  const pos=A('position',3),prv=A('prv',3),nxt=A('nxt',3),age=A('age',1),side=new Float32Array(N*2),idx=[];
  for(let i=0;i<N;i++){side[i*2]=-1;side[i*2+1]=1;if(i<N-1)idx.push(i*2,i*2+1,i*2+2,i*2+1,i*2+3,i*2+2);}
  geo.setAttribute('side',new THREE.BufferAttribute(side,1));geo.setIndex(idx);
  const mat=new THREE.ShaderMaterial({transparent:true,depthWrite:false,side:THREE.DoubleSide,blending:THREE.CustomBlending,blendSrc:THREE.OneFactor,blendDst:THREE.OneMinusSrcAlphaFactor,
    uniforms:{glow:{value:0}},
    vertexShader:`attribute vec3 prv,nxt;attribute float side,age;varying float s,a;
void main(){mat4 m=projectionMatrix*modelViewMatrix;vec4 c=m*vec4(position,1.),p=m*vec4(prv,1.),n=m*vec4(nxt,1.);
vec2 k=vec2(projectionMatrix[1][1]/projectionMatrix[0][0],1.),d=(n.xy/n.w-p.xy/p.w)*k;float l=length(d);d=l>1e-6?d/l:vec2(1.,0.);
c.xy+=vec2(-d.y,d.x)/k*side*projectionMatrix[1][1]*.085*(.35+.65*age);s=side;a=age;gl_Position=c;}`,
    fragmentShader:`uniform float glow;varying float s,a;
void main(){float x=abs(s),c=smoothstep(.3,.16,x),g=pow(1.-x,2.)*mix(.28,.6,glow),f=a*a*(3.-2.*a),o=max(c,g)*f;
vec3 k=mix(vec3(.94,.35,.07),vec3(1.,.8,.6),smoothstep(.14,.0,x)*a*a*(.35+.5*glow));gl_FragColor=vec4(k*o,o*(1.-glow*.6*(1.-c)));}`});
  const mesh=new THREE.Mesh(geo,mat);mesh.frustumCulled=false;mesh.renderOrder=4;
  const P=new Float32Array(N*3),T=new Float64Array(N);let n=0,now=0;geo.setDrawRange(0,0);
  // p: where the tool is
  mesh.step=(dt,p,on)=>{
    now+=dt;if(!on){n=0;geo.setDrawRange(0,0);return;}
    const i=(n-1)*3,d=n?Math.hypot(p.x-P[i],p.y-P[i+1],p.z-P[i+2]):9;
    if(n&&d>.6)n=0;                                    // a jump (a room, a replay) is not a move
    if(!n||d>.012&&now-T[n-1]>1/75){if(n===N){P.copyWithin(0,3);T.copyWithin(0,1);n--;}P[n*3]=p.x;P[n*3+1]=p.y;P[n*3+2]=p.z;T[n++]=now;}
    let o=0;while(o<n-1&&now-T[o]>LIFE)o++;if(o){P.copyWithin(0,o*3,n*3);T.copyWithin(0,o,n);n-=o;}
    if(n<2&&d<.002){geo.setDrawRange(0,0);if(n)T[0]=now;return;}
    const m=n+1;let c=0;                               // the last point is the tool itself
    const at=(k,a,w)=>{const live=k>=n;a[w]=live?p.x:P[k*3];a[w+1]=live?p.y:P[k*3+1];a[w+2]=live?p.z:P[k*3+2];};
    const L=Math.min(m,N);for(let k=m-L;k<m;k++,c++)for(let s=0;s<2;s++){const w=(c*2+s)*3;at(k,pos.array,w);at(Math.max(k-1,0),prv.array,w);at(Math.min(k+1,n),nxt.array,w);age.array[c*2+s]=k===0?0:clamp(1-(now-(k>=n?T[n-1]:T[k]))/LIFE,0,1);}
    for(const a of [pos,prv,nxt,age]){a.clearUpdateRanges();a.addUpdateRange(0,c*2*a.itemSize);a.needsUpdate=true;}
    geo.setDrawRange(0,Math.max(0,(c-1)*6));
  };
  return mesh;
}

/* ---------- the showroom light: the two lamps of the studio move and dim, so nothing has to be compiled again ---------- */
export function createShow({scene,key,fill,ground,backdrop,dim=[]},calm){
  const S={on:false,k:0},room={key:key.intensity,fill:fill.intensity,env:scene.environmentIntensity,kp:key.position.clone(),fp:fill.position.clone(),ground:ground.material.opacity,back:backdrop.clone(),dim:dim.map(m=>m.color.clone())};
  const kp=new THREE.Vector3(-2.2,11,3.6),fp=new THREE.Vector3(-7,4.5,-6),dark=new THREE.Color('#101013');
  const c=document.createElement('canvas');c.width=c.height=256;const g=c.getContext('2d'),d=g.createRadialGradient(128,128,0,128,128,128);
  for(const [p,a] of [[0,.62],[.35,.46],[.62,.2],[.82,.06],[1,0]])d.addColorStop(p,`rgba(255,250,244,${a})`);g.fillStyle=d;g.fillRect(0,0,256,256);
  const tex=new THREE.CanvasTexture(c);tex.colorSpace=THREE.SRGBColorSpace;
  const pool=new THREE.Mesh(new THREE.PlaneGeometry(9.6,8.4),new THREE.MeshBasicMaterial({map:tex,transparent:true,depthWrite:false,opacity:0}));pool.rotation.x=-Math.PI/2;pool.position.set(.7,-.006,0);pool.renderOrder=-2;pool.visible=false;scene.add(pool);
  function put(k){
    key.intensity=lerp(room.key,3.1,k);fill.intensity=lerp(room.fill,2.2,k);scene.environmentIntensity=lerp(room.env,.26,k);key.position.lerpVectors(room.kp,kp,k);fill.position.lerpVectors(room.fp,fp,k);
    ground.material.opacity=lerp(room.ground,.8,k);backdrop.copy(room.back).lerp(dark,k);dim.forEach((m,i)=>m.color.copy(room.dim[i]).multiplyScalar(lerp(1,.16,k)));pool.visible=k>0;pool.material.opacity=k*.5;}
  S.look=(back,op)=>{room.back.set(back);room.ground=op;put(S.k);};      // the theme changed
  S.set=on=>{S.on=on;if(calm)put(S.k=+on);};
  S.step=dt=>{const w=+S.on;if(S.k===w)return;S.k=w>S.k?Math.min(w,S.k+dt*1.3):Math.max(w,S.k-dt*1.6);put(S.k*S.k*(3-2*S.k));};
  S.plain=f=>{put(0);try{return f();}finally{put(S.k);}};                 // for a picture on white paper
  return S;
}

/* ---------- sounds, made in the browser: a soft whine for each servo and a click for the gripper ---------- */
const VOICE={yaw:[70,7.2,.9],sh:[95,8.6,1],el:[110,9.4,.9],grip:[210,4.2,.55]};   // Hz at rest, Hz per degree a second, how loud
export function servoSound(ac,out){
  const m=ac.createGain();m.gain.value=.5;m.connect(out);
  const lp=ac.createBiquadFilter();lp.type='lowpass';lp.frequency.value=2600;lp.Q.value=.4;const bp=ac.createBiquadFilter();bp.type='peaking';bp.frequency.value=900;bp.gain.value=5;bp.Q.value=.8;bp.connect(lp);lp.connect(m);
  const nb=ac.createBuffer(1,ac.sampleRate,ac.sampleRate),nd=nb.getChannelData(0);for(let i=0;i<nd.length;i++)nd[i]=Math.random()*2-1;
  const noise=ac.createBufferSource();noise.buffer=nb;noise.loop=true;const nf=ac.createBiquadFilter();nf.type='bandpass';nf.frequency.value=1700;nf.Q.value=1.1;const ng=ac.createGain();ng.gain.value=0;noise.connect(nf);nf.connect(ng);ng.connect(m);noise.start();
  const J={};for(const k in VOICE){const o=ac.createOscillator(),o2=ac.createOscillator(),g=ac.createGain(),g2=ac.createGain();o.type='sawtooth';o2.type='triangle';g.gain.value=0;g2.gain.value=.7;o.frequency.value=VOICE[k][0];o2.frequency.value=VOICE[k][0]*2.02;o.connect(g);o2.connect(g2);g2.connect(g);g.connect(bp);o.start();o2.start();J[k]={o,o2,g};}
  return {
    // v: degrees a second of every joint
    move(v,t=ac.currentTime){let sum=0;for(const k in J){const [f0,f1,l]=VOICE[k],s=Math.abs(v[k]||0),a=s<1.5?0:Math.min(1,s/45)**.6*l,f=Math.min(f0+s*f1,1500);sum+=a;J[k].g.gain.setTargetAtTime(a*.055,t,a?.035:.05);if(a){J[k].o.frequency.setTargetAtTime(f,t,.04);J[k].o2.frequency.setTargetAtTime(f*2.02,t,.04);}}
      ng.gain.setTargetAtTime(Math.min(sum,1.5)*.03,t,.05);return sum>0;},
    click(soft,t=ac.currentTime){
      const e=ac.createGain(),n=ac.createBufferSource(),f=ac.createBiquadFilter(),o=ac.createOscillator(),og=ac.createGain(),a=soft?.16:.34;n.buffer=nb;f.type='bandpass';f.frequency.value=soft?1500:2600;f.Q.value=1.4;
      e.gain.setValueAtTime(0,t);e.gain.linearRampToValueAtTime(a,t+.001);e.gain.exponentialRampToValueAtTime(.0005,t+.035);n.connect(f);f.connect(e);e.connect(m);n.start(t,Math.random()*.8,.05);
      o.type='sine';o.frequency.setValueAtTime(soft?320:620,t);o.frequency.exponentialRampToValueAtTime(soft?160:260,t+.05);og.gain.setValueAtTime(0,t);og.gain.linearRampToValueAtTime(a*.8,t+.002);og.gain.exponentialRampToValueAtTime(.0005,t+.07);o.connect(og);og.connect(m);o.start(t);o.stop(t+.09);}
  };
}
export function createSound(){
  const S={on:true};let ac=null,s=null,p0=null,held=false,shut=true,quiet=0;const v={yaw:0,sh:0,el:0,grip:0};
  // browsers only allow sound after a touch or a key
  const wake=()=>{if(!S.on)return;if(!ac){const C=window.AudioContext||window.webkitAudioContext;if(!C)return;try{ac=new C();s=servoSound(ac,ac.destination);}catch{ac=null;return;}}if(ac.state!=='running')ac.resume().catch(()=>{});quiet=0;};
  for(const e of ['pointerup','keydown'])addEventListener(e,wake,{capture:true,passive:true});
  const rest=()=>{if(ac&&ac.state==='running'){s.move({});ac.suspend().catch(()=>{});}};
  document.addEventListener('visibilitychange',()=>{if(document.hidden)rest();});
  S.set=on=>{S.on=on;if(!on)rest();else if(navigator.userActivation?.hasBeenActive)wake();};
  // j: the pose on screen, h: a cube is held. `mute` while the real arm makes its own sound
  S.step=(dt,j,h,mute)=>{
    if(!p0){p0={...j};held=h;shut=j.grip<.03;}
    if(dt>0)for(const k in v){const d=(j[k]-p0[k])*(k==='grip'?60:1)/dt;v[k]=Math.abs(d)>500?0:lerp(v[k],d,.5);p0[k]=j[k];}
    const c=h!==held?(h?1:2):!h&&j.grip<.03&&!shut?2:0;held=h;shut=j.grip<.03;
    if(!s||!S.on)return;if(mute){rest();return;}
    const moves=Object.values(v).some(x=>Math.abs(x)>=1.5);
    if(moves||c){quiet=0;if(ac.state!=='running')ac.resume().catch(()=>{});}else if((quiet+=dt)>2){rest();return;}
    if(ac.state==='running'){s.move(v);if(c)s.click(c===2);}
  };
  return S;
}
