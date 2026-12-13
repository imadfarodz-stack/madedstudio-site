/* MS ARM Studio · virtual Arduino Uno worker. Runs a compiled sketch on avr8js. */
importScripts('avr8js.js');
// Virtual Arduino Uno: runs a compiled sketch (Intel HEX) on avr8js, 16 MHz.
// In:  {t:'load',hex} {t:'bytes',data:[..]} {t:'pause',v} {t:'reset'}
// Out: {t:'line',s} {t:'state',us:{B,S,E,G},speed,simMs,run} {t:'err',s}
(function(){
const F=16e6, PINS=[['D',3,'B'],['D',5,'S'],['D',6,'E'],['B',1,'G']];
let cpu=null,usart=null,hex=null,paused=false,q=[],line='',rise={},width={},lastEdge={},simMs=0,speed=0,runT=null;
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
  const ports={B:new AVR.AVRIOPort(cpu,AVR.portBConfig),C:new AVR.AVRIOPort(cpu,AVR.portCConfig),D:new AVR.AVRIOPort(cpu,AVR.portDConfig)};
  usart=new AVR.AVRUSART(cpu,AVR.usart0Config,F);
  usart.onByteTransmit=b=>{if(b===10){post({t:'line',s:line.replace(/\r$/,'')});line='';}else if(line.length<200)line+=String.fromCharCode(b);};
  usart.onRxComplete=pump;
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
    post({t:'state',us,speed:Math.round(speed*100),simMs:Math.round(simMs),run:true});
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
    else if(m.t==='pause'){paused=!!m.v;if(!paused)start();else post({t:'state',us:{},speed:0,simMs:Math.round(simMs),run:false});}
  }catch(err){post({t:'err',s:err.message||String(err)});}
};
})();
