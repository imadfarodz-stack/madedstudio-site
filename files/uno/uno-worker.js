/* MS ARM Studio · virtual Arduino Uno worker. Runs a compiled sketch on avr8js. */
importScripts('avr8js.js');
// Virtual Arduino Uno: runs a compiled sketch (Intel HEX) on avr8js, 16 MHz.
// In:  {t:'load',hex} {t:'bytes',data:[..]} {t:'pause',v} {t:'reset'}
//      {t:'env',col,pot:[B,S,E]}: what the color sensor sees (0 red, 1 green, 2 blue, 3 empty belt)
//      and where the arm's base, shoulder and elbow really are, in servo degrees
//      {t:'servo',on}: for the validation tests and the PID, the position wires follow servos that take time to move
//      {t:'fault',f}: what is wrong with those servos: 'jam' base, 'weak' shoulder, 'loose' elbow, 'wire' shoulder wire off
// Out: {t:'line',s} {t:'state',us:{B,S,E,G},belt,speed,simMs,run} {t:'err',s}
(function(){
const F=16e6, PINS=[['D',3,'B'],['D',5,'S'],['D',6,'E'],['B',1,'G']];
let cpu=null,ports=null,env={col:3,pot:[90,100,80]},sim=null,fault='',ee=new Uint8Array(1024).fill(255),usart=null,hex=null,paused=false,q=[],line='',rise={},width={},lastEdge={},simMs=0,speed=0,runT=null;
const post=m=>self.postMessage(m);
function parseHex(src){
  const mem=new Uint8Array(0x8000);let base=0,any=false;
  for(const raw of src.split(/\r?\n/)){
    const l=raw.trim();if(!l)continue;if(l[0]!==':')throw new Error('This is not an Intel HEX file.');
    const n=parseInt(l.slice(1,3),16),a=parseInt(l.slice(3,7),16),t=parseInt(l.slice(7,9),16);
    if(t===0){for(let i=0;i<n;i++){const ad=base+a+i;if(ad>=mem.length)throw new Error('The program is larger than an Uno\'s 32 KB.');mem[ad]=parseInt(l.slice(9+i*2,11+i*2),16);}any=true;}
    else if(t===1)break;
    else if(t===2)base=parseInt(l.slice(9,13),16)*16;
    else if(t===4)base=parseInt(l.slice(9,13),16)*65536;
  }
  if(!any)throw new Error('The HEX file has no program in it.');
  return mem;
}
function boot(){
  const mem=parseHex(hex);
  cpu=new AVR.CPU(new Uint16Array(mem.buffer));
  new AVR.AVRTimer(cpu,AVR.timer0Config);new AVR.AVRTimer(cpu,AVR.timer1Config);new AVR.AVRTimer(cpu,AVR.timer2Config);
  ports={B:new AVR.AVRIOPort(cpu,AVR.portBConfig),C:new AVR.AVRIOPort(cpu,AVR.portCConfig),D:new AVR.AVRIOPort(cpu,AVR.portDConfig)};
  usart=new AVR.AVRUSART(cpu,AVR.usart0Config,F);
  usart.onByteTransmit=b=>{if(b===10){post({t:'line',s:line.replace(/\r$/,'')});line='';}else if(line.length<200)line+=String.fromCharCode(b);};
  usart.onRxComplete=pump;
  eeprom();adc();sensor();sim=null;
  q=[];line='';rise={};width={};lastEdge={};simMs=0;
  for(const name of ['B','D']){
    let old=0;
    ports[name].addListener(v=>{
      for(const [p,bit,k] of PINS){if(p!==name)continue;const m=1<<bit;
        if((v&m)&&!(old&m)){rise[k]=cpu.cycles;lastEdge[k]=cpu.cycles;}
        else if(!(v&m)&&(old&m)&&rise[k]!=null){width[k]=(cpu.cycles-rise[k])/16;lastEdge[k]=cpu.cycles;}}
      old=v;});
  }
}
/* ---------- the parts avr8js leaves out: EEPROM, analog pins, and a TCS3200 on A2, A3 and D4 ---------- */
function eeprom(){   // writes finish at once; what is learned survives a reset
  const EECR=0x3F,EEDR=0x40,EEARL=0x41;
  cpu.writeHooks[EECR]=v=>{const a=(cpu.data[EEARL]|cpu.data[EEARL+1]<<8)&1023;
    if(v&1)cpu.data[EEDR]=ee[a];
    if((v&2)&&(cpu.data[EECR]&4)){ee[a]=cpu.data[EEDR];v&=~4;}
    cpu.data[EECR]=v&~3;return true;};
}
// position wires: base A4, shoulder A5, elbow A0. A servo potentiometer gives about 0.4 V to 2.6 V of the Uno's 5 V
const POT_CH={4:0,5:1,0:2};
function adc(){
  const ADCL=0x78,ADCSRA=0x7A,ADMUX=0x7C;
  const me=cpu;
  cpu.writeHooks[ADCSRA]=v=>{
    if((v&0x40)&&!(cpu.data[ADCSRA]&0x40)){const ch=cpu.data[ADMUX]&7;   // a conversion takes 13 ADC clocks, and interrupts still run meanwhile
      cpu.addClockEvent(()=>{if(cpu!==me)return;const i=POT_CH[ch],volt=i==null||(fault==='wire'&&i===1)?0:0.4+(sim?simPot(i):env.pot[i])/180*2.2;
        const r=Math.max(0,Math.min(1023,Math.round(volt/5*1023+(Math.random()-.5)*2)));
        cpu.data[ADCL]=r&255;cpu.data[ADCL+1]=r>>8;cpu.data[ADCSRA]&=~0x40;},1664);}
    cpu.data[ADCSRA]=v;return true;};
}
// a pretend servo: waits, closes the gap with a lag, has a top speed, and stops a little short like a real one
const LOAD=[1.4,-2.6,2.1];   // degrees each servo gives way in the accuracy test, like a real one under load
const SERVO={wait:.012,lag:[.07,.095,.085],top:[290,210,240],dead:.5};
function simPot(i){
  const s=sim[i],t=cpu.cycles/F,w=width['BSE'[i]],goal=w?(w-544)/1856*180:s.goal;
  if(Math.abs(goal-s.goal)>.3){s.q.push([t+SERVO.wait,goal]);s.goal=goal;}
  for(let n=Math.min(2000,Math.round((t-s.t)*1000));n-->0;){
    s.t+=.001;while(s.q.length&&s.q[0][0]<=s.t){s.now=s.q.shift()[1];s.dead=Math.random()*SERVO.dead;}
    const e=s.now+s.load-(fault==='weak'&&i===1?6:0)-s.y;if(Math.abs(e)>s.dead&&!(fault==='jam'&&i===0))s.y+=Math.max(-SERVO.top[i],Math.min(SERVO.top[i],e/SERVO.lag[i]))*.001;}
  if(t-s.t>.002)s.t=t;
  return s.y+(fault==='loose'&&i===2?(Math.random()-.5)*8:0);
}
// half periods in µs through the red, green and blue filter
const TCS=[[50,150,120],[130,80,110],[150,110,60],[220,240,200]];
function sensor(){
  let hi=false;const me=cpu;
  const tick=()=>{if(cpu!==me)return;
    const c=cpu.data[0x28],f=c&4?(c&8?1:null):(c&8?2:0);   // PORTC: S2 is A2, S3 is A3
    hi=!hi;ports.D.setPin(4,hi);
    const h=f==null?40:TCS[env.col][f]*(0.97+Math.random()*0.06);
    cpu.addClockEvent(tick,Math.round(h*16));};
  cpu.addClockEvent(tick,1000);
}
// one byte at a time, only when the Uno's receive register is free (writeByte refuses before Serial.begin)
// and the sketch has read the last one (RXC clear), so no byte is lost while its interrupts are off
const UCSR0A=0xC0;
function pump(){if(q.length&&usart&&!usart.rxBusy&&!(cpu.data[UCSR0A]&0x80)&&usart.writeByte(q[0]))q.shift();}
let lastState=0;
function loop(){
  runT=null;if(!cpu||paused)return;
  const t0=performance.now();
  const want=Math.min((t0-(loop.last||t0))*F/1000,F*0.1);   // never fall more than 100 ms behind
  loop.last=t0;
  const end=cpu.cycles+want;let n=0;
  try{
    while(cpu.cycles<end){AVR.avrInstruction(cpu);cpu.tick();if(++n%64===0){if(q.length)pump();if(n%19968===0&&performance.now()-t0>14)break;}}
  }catch(e){post({t:'err',s:'The program crashed: '+(e.message||e)});paused=true;return;}
  if(q.length)pump();
  const ran=Math.max(0,cpu.cycles-(end-want));
  const el=performance.now()-t0;
  speed=speed*0.9+0.1*Math.min(1,(ran/F*1000)/Math.max(1,(want/F*1000)));
  simMs=cpu.cycles/16000;
  if(t0-lastState>33){
    lastState=t0;const us={};
    for(const [,,k] of PINS) us[k]=(lastEdge[k]!=null&&cpu.cycles-lastEdge[k]<F*0.06&&width[k])?Math.round(width[k]*2)/2:null;
    post({t:'state',us,belt:!!(cpu.data[0x2B]&0x80)&&!(cpu.data[0x25]&1),speed:Math.round(speed*100),simMs:Math.round(simMs),run:true});
  }
  runT=setTimeout(loop,Math.max(0,4-el));
}
function start(){if(!runT&&!paused){loop.last=performance.now();runT=setTimeout(loop,0);}}
self.onmessage=e=>{
  const m=e.data;
  try{
    if(m.t==='load'){hex=m.hex;paused=false;boot();speed=1;start();}
    else if(m.t==='reset'){if(hex){boot();start();}}
    else if(m.t==='bytes'){for(const b of m.data)q.push(b&255);if(q.length>4096)q.splice(0,q.length-4096);pump();}
    else if(m.t==='env')env={col:m.col,pot:m.pot};
    else if(m.t==='servo')sim=m.on?env.pot.map((y,i)=>({y,now:y,goal:y,load:m.load?LOAD[i]:0,t:cpu.cycles/F,q:[],dead:0})):null;
    else if(m.t==='fault')fault=m.f||'';
    else if(m.t==='pause'){paused=!!m.v;if(!paused)start();else post({t:'state',us:{},speed:0,simMs:Math.round(simMs),run:false});}
  }catch(err){post({t:'err',s:err.message||String(err)});}
};
})();
