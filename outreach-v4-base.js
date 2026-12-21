/* Parts shared with the current Outreach page (outreach.html): the website demo, the app demo, plans, cost, sign-up. */
(function(){var m=location.search.match(/[?&]ref=([a-z0-9]{5,8})\b/i);if(!m)return;
document.querySelectorAll('a[href^="https://outreach.maded.studio"]').forEach(function(a){var u=new URL(a.href);u.searchParams.set("ref",m[1].toLowerCase());a.href=u.toString()})})();

/* "AI is writing" reveal for the demo: a dark card counts up, a light wave sweeps it, then a second wave
   uncovers a blue gradient and it fades into the email. One small WebGL shader, brand colours only.
   window.mgReveal(box) → {finish()} or null when WebGL isn't there (the demo then just waits as before). */
(function(){"use strict";
var VS="attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}";
var FS=["precision highp float;",
"uniform vec2 R;uniform float T,W1,W2,L1,L2,S1;",
"float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}",
"vec3 holo(float x){x=fract(x)*4.0;vec3 a=vec3(1.0),b=vec3(0.62,0.82,1.0),c=vec3(0.04,0.52,1.0),d=vec3(0.78,0.93,1.0);",
"  vec3 r=mix(a,b,clamp(x,0.,1.));r=mix(r,c,clamp(x-1.,0.,1.));r=mix(r,d,clamp(x-2.,0.,1.));return mix(r,a,clamp(x-3.,0.,1.));}",
"float sdBox(vec2 p,vec2 b,float r){vec2 q=abs(p)-b+r;return length(max(q,0.0))+min(max(q.x,q.y),0.0)-r;}",
"vec3 mesh(vec2 uv,float t){vec2 q=uv+0.03*vec2(sin(uv.y*3.1+t*0.35),cos(uv.x*2.7-t*0.28));",
"  vec2 P[7];vec3 C[7];",
"  P[0]=vec2(0.06,0.06);C[0]=vec3(0.02,0.05,0.15);P[1]=vec2(0.40,0.22);C[1]=vec3(0.00,0.25,0.68);",
"  P[2]=vec2(0.92,0.10);C[2]=vec3(0.04,0.52,1.00);P[3]=vec2(0.74,0.58);C[3]=vec3(0.42,0.72,1.00);",
"  P[4]=vec2(0.18,0.84);C[4]=vec3(0.00,0.42,0.88);P[5]=vec2(0.62,0.95);C[5]=vec3(0.72,0.87,1.00);",
"  P[6]=vec2(0.99,0.99);C[6]=vec3(0.93,0.96,1.00);",
"  vec3 s=vec3(0.0);float w=0.0;for(int i=0;i<7;i++){vec2 d=q-P[i]-0.02*vec2(sin(t*0.3+float(i)),cos(t*0.25+float(i)*1.7));",
"  float k=exp(-dot(d,d)/0.11);s+=C[i]*k;w+=k;}return s/max(w,1e-4);}",
"vec4 wave(vec2 p,vec2 o,float r,float wid,float seed){float d=length(p-o);float k=(d-r)/wid;float band=exp(-k*k*1.6);",
"  float ang=atan(p.y-o.y,p.x-o.x);vec3 c=holo(0.5+k*0.3+0.05*sin(ang*2.0)+seed)*band*0.8;",
"  float inner=exp(-max(r-d,0.0)/0.35)*step(d,r);c+=vec3(0.03,0.12,0.30)*inner*0.9;return vec4(c,r-d);}",
"float dust(vec2 fc,float lead,float t){vec2 g=floor(fc/5.0);float r=h21(g);float on=step(0.965,r);",
"  vec2 c=(g+0.5+0.35*vec2(h21(g+3.1)-0.5,h21(g+7.7)-0.5))*5.0;float pt=smoothstep(1.6,0.0,length(fc-c));",
"  return on*pt*(0.6+0.4*sin(t*25.0+r*60.0))*exp(-max(lead,0.0)/0.10)*step(0.0,lead+0.02);}",
"void main(){vec2 fc=vec2(gl_FragCoord.x,R.y-gl_FragCoord.y);vec2 uv=fc/R;float A=R.x/R.y;vec2 p=(uv-0.5)*vec2(A,1.0);float t=T;",
"  vec3 col=mix(vec3(0.075,0.078,0.09),vec3(0.055,0.058,0.068),uv.y);",
"  float on1=step(0.001,W1)*(1.0-smoothstep(0.92,1.0,W1));",
"  vec4 w1=wave(p,vec2(S1*(-0.5*A-0.12),S1*0.62),W1*(A+1.35),0.12,0.0);col+=w1.rgb*on1;col+=vec3(1.0)*dust(fc,w1.a,t)*on1*0.9;",
"  vec4 w2=wave(p,vec2(0.0,0.95),W2*(0.5*A+1.05),0.12,0.25);float in2=smoothstep(-0.02,0.10,w2.a)*step(0.001,W2);",
"  col=mix(col,mesh(uv,t),in2);float on2=step(0.001,W2)*(1.0-smoothstep(0.9,1.0,W2));",
"  col+=w2.rgb*on2;col+=vec3(1.0)*dust(fc,w2.a,t+3.0)*on2*0.8;",
"  float wob=0.028*sin(p.x*15.0+t*1.4)+0.022*sin(p.y*11.0-t*1.1)+0.008*sin((p.x-p.y)*29.0+t*2.0);",
"  float sd=sdBox(p,vec2(0.5*A,0.5),0.04)+wob;float ang=atan(p.y,p.x);float hu=0.25*sin(ang)+0.12*cos(2.0*ang)+0.08*sin(p.x*9.0+p.y*7.0);",
"  float th1=0.05*L1,th2=0.045*L2;",
"  if(th1>0.0)col+=holo(0.2+hu+t*0.04)*exp(min(sd,0.0)/th1)*L1*0.6;",
"  if(th2>0.0)col=mix(col,col+holo(0.5+hu)*0.3,exp(min(sd,0.0)/th2)*L2);",
"  col+=vec3(0.8)*dust(fc+vec2(31.,17.),0.03,t)*L1*(1.0-in2)*0.5;",
"  col+=(h21(fc+fract(t*7.3)*97.0)-0.5)*mix(0.028,0.05,in2);",
"  gl_FragColor=vec4(col,1.0);}"].join("\n");
function cl(x){return x<0?0:x>1?1:x}
function prog(gl){function sh(t,s){var o=gl.createShader(t);gl.shaderSource(o,s);gl.compileShader(o);if(!gl.getShaderParameter(o,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(o));return o}
  var p=gl.createProgram();gl.attachShader(p,sh(gl.VERTEX_SHADER,VS));gl.attachShader(p,sh(gl.FRAGMENT_SHADER,FS));gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw new Error("link");return p}
window.mgReveal=function(box){
  var cv=document.createElement("canvas"),gl=null,pg;
  try{gl=cv.getContext("webgl",{antialias:false,premultipliedAlpha:false});pg=prog(gl)}catch(e){return null}
  if(!gl)return null;
  var card=document.createElement("div");card.className="mg-rv";card.setAttribute("aria-hidden","true");
  card.innerHTML="<div class='mg-rv-ui'><span class='mg-rv-ring'><svg viewBox='0 0 36 36'><circle class='bg' cx='18' cy='18' r='16'/><circle class='fg' cx='18' cy='18' r='16' stroke-dasharray='100.5' stroke-dashoffset='100.5'/></svg><b>0%</b></span><span class='mg-rv-l'>Processing…</span></div>";
  card.insertBefore(cv,card.firstChild);box.innerHTML="";box.classList.add("mg-rvon");box.appendChild(card);
  gl.useProgram(pg);var b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
  var a=gl.getAttribLocation(pg,"a");gl.enableVertexAttribArray(a);gl.vertexAttribPointer(a,2,gl.FLOAT,false,0,0);
  var U={};["R","T","W1","W2","L1","L2","S1"].forEach(function(k){U[k]=gl.getUniformLocation(pg,k)});
  var fg=card.querySelector(".fg"),pc=card.querySelector("b"),lb=card.querySelector(".mg-rv-l"),ui=card.querySelector(".mg-rv-ui");
  function size(){var d=Math.min(devicePixelRatio||1,2),r=card.getBoundingClientRect();cv.width=Math.max(2,Math.round(r.width*d));cv.height=Math.max(2,Math.round(r.height*d));gl.viewport(0,0,cv.width,cv.height)}
  size();var ro=window.ResizeObserver?new ResizeObserver(size):null;if(ro)ro.observe(card);
  var MO=0,t0=performance.now(),F=-1,fP=0,done=null,lastL="",P=0,CAP=30,LB="Reading your site…",LT=0,WS=0,WN=0,ST=0;   // WS: when the current light wave started; WN: how many so far
  function frame(now){
    if(!card.isConnected){if(ro)ro.disconnect();if(!box.querySelector(".mg-rv"))box.classList.remove("mg-rvon");return}                       // the demo replaced it (error or restart)
    var s=(now-t0)/1000,p,dt=Math.min(.1,(now-(LT||now))/1000);LT=now;
    if(F<0){P+=(CAP-P)*Math.min(1,dt*1.6);p=P}else p=fP+(100-fP)*cl((s-F)/0.35);   // creeps towards the current step's cap, then 100% once the email is ready
    var f=F<0?1e9:F,W2=cl((s-f-0.35)/0.6);
    fg.style.strokeDashoffset=(100.5*(1-p/100)).toFixed(2);pc.textContent=Math.round(p)+"%";
    if(LB!==lastL){lb.textContent=LB;lastL=LB}
    ui.style.opacity=(cl(s/0.3)*(1-cl((s-f-0.3)/0.25))).toFixed(3);
    gl.uniform2f(U.R,cv.width,cv.height);gl.uniform1f(U.T,s);var ws=s-WS-(WN?0:0.3);gl.uniform1f(U.W1,cl(ws/0.5));gl.uniform1f(U.S1,WN%2?-1:1);gl.uniform1f(U.W2,W2);
    gl.uniform1f(U.L1,ws<0.42?0:Math.pow(cl(1-(ws-0.42)/1.0),1.5));gl.uniform1f(U.L2,s<f+0.8?0:cl(1-(s-f-0.8)/0.55));
    gl.drawArrays(gl.TRIANGLES,0,3);
    if(F>=0&&s>f+1.45&&!MO){MO=1;var h0=box.offsetHeight;
      try{card.style.background="#0a2a6a url("+cv.toDataURL("image/jpeg",0.92)+") center/cover no-repeat";cv.style.display="none"}catch(e){}   // freeze the last frame: it stretches into the email's shape as a picture
      done();   // the demo puts the email in now and hands the card back on top of it
      requestAnimationFrame(function(){card.classList.add("morph");box.classList.remove("mg-rvon");var h1=box.offsetHeight;
        if(box.animate&&Math.abs(h1-h0)>2)box.animate([{height:h0+"px",overflow:"hidden"},{height:h1+"px",overflow:"hidden"}],{duration:650,easing:"cubic-bezier(.22,1,.36,1)"});
        requestAnimationFrame(function(){card.classList.add("fade")});
        setTimeout(function(){if(ro)ro.disconnect();card.remove()},1150)})}
    if(card.isConnected&&!MO)requestAnimationFrame(frame)}
  requestAnimationFrame(frame);
  return {stage:function(cap,label,wave){CAP=cap;if(label)LB=label;var n=(performance.now()-t0)/1000;ST=n;if(wave){WS=n;WN++}},   // a new step: new cap, new words, and a new light wave from the other corner
    finish:function(){return new Promise(function(ok){done=ok;var s=(performance.now()-t0)/1000;
    var go=function(){var n=(performance.now()-t0)/1000;fP=P;F=n;LB="Done"};
    var at=Math.max(1.9,ST+1.6);if(s<at)setTimeout(go,(at-s)*1000);else go()})}};   // let the waves and the count play out, and give "Writing" a moment
};
})();

(function(){var form=document.getElementById("mgForm");if(!form)return;
var API=window.TRY_API||"https://outreach.maded.studio",inp=document.getElementById("mgSite"),panel=document.getElementById("mg"),alt=document.getElementById("mgAlt"),sell=document.getElementById("mgSell"),again=document.getElementById("mgAgain");
var reduce=matchMedia("(prefers-reduced-motion: reduce)").matches,busy=false;
function esc(t){return String(t==null?"":t).replace(/[&<>"']/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]})}
function wait(ms){return new Promise(function(r){setTimeout(r,reduce?0:ms)})}
function host(v){v=String(v||"").trim().replace(/^https?:\/\//i,"").replace(/^www\./i,"").split(/[?#\s]/)[0].replace(/\/+$/,"").toLowerCase();return /^([a-z0-9-]+\.)+[a-z]{2,}(\/[a-z0-9._~-]+)*$/.test(v)?v:""}
// one quiet retry: a cold server or a dropped connection shouldn't end the demo
function get(path,again,ms){var ac=window.AbortController?new AbortController():null,tm=ac?setTimeout(function(){ac.abort()},ms||7000):0;
  return fetch(API+path,{credentials:"omit",signal:ac?ac.signal:undefined}).then(function(r){clearTimeout(tm);if(r.status>=500&&!again)throw new Error("server "+r.status);return r.json()})
  .catch(function(e){clearTimeout(tm);if(window.console)console.warn("Outreach demo:",path.split("?")[0],e&&e.message);if(again||(e&&e.name==="AbortError"))throw e;return new Promise(function(ok){setTimeout(ok,500)}).then(function(){return get(path,true,ms)})})}
// start loading new startups as soon as someone touches the box, so the list is ready by the time they press Enter
var TRYP=null;function tryList(){if(!TRYP)TRYP=get("/api/public/try",false,8000).catch(function(){return {}});return TRYP}
/* example run: when someone hasn't typed anything, show what happens with a made-up studio, clearly marked as an example (no real calls) */
var EXRUN=false,EXDATA={
  read:{ok:true,title:"Northlight, a small motion design studio",description:"",services:["Launch films","App promos","Product animation"]},
  try:{ok:true,picks:[
    {name:"Subvocal",mark:"subvocal",tagline:"Talk to your computer without making a sound.",site:"",thumb:"",why:"Just launched"},
    {name:"Bayworks",mark:"bayworks",tagline:"Keeps vehicle fleets running.",site:"",thumb:"",why:"Just launched"},
    {name:"Volaren",mark:"volaren",tagline:"Software for small airlines.",site:"",thumb:"",why:"Hiring now"}]},
  write:{ok:true,subject:"Subvocal launch film",body:"Hi Subvocal team,\n\n\uE001Talking to your computer without a sound is a big idea\uE002, and it's hard to picture from text alone.\n\nI'm Sam, I run Northlight. We make \uE000short launch films\uE002 that show a product working in 30 seconds.\n\nWould a quick concept for your launch be useful?"}};
// ---------------------------------------------------------------- the email, written from templates (no AI): what they do decides the template,
// their site and the startup fill it in. Same site + same startup always gives the same email.
var BACKUP=[
  {name:"Fernway",mark:"fernway",tagline:"Plans group trips without the endless chat threads.",site:"",thumb:"",why:"Example"},
  {name:"Ledgerly",mark:"ledgerly",tagline:"Bookkeeping that runs itself for small shops.",site:"",thumb:"",why:"Example"},
  {name:"Quietdesk",mark:"quietdesk",tagline:"Turns support emails into answers in seconds.",site:"",thumb:"",why:"Example"},
  {name:"Patchwork",mark:"patchwork",tagline:"Lets teams test app changes before they ship.",site:"",thumb:"",why:"Example"},
  {name:"Greenroom",mark:"greenroom",tagline:"Booking software for small music venues.",site:"",thumb:"",why:"Example"}];
var KINDS=[
  ["video",/video|motion|animat|film|explainer|\b3d\b|editing|editor|reel|youtube|commercial/i,"short launch videos"],
  ["ux",/ui\s*\/\s*ux|\bux\b|\bui\b|user experience|user interface|product design|interaction design|app design|saas design|usability/i,"UI/UX and product design"],
  ["web",/web ?design|web ?develop|websites? for|landing page|webflow|framer|wordpress|shopify|front-?end/i,"websites and landing pages"],
  ["brand",/brand|logo|identity|packaging|graphic|illustrat|visual design/i,"brand identities"],
  ["dev",/develop|software|engineer|\bapps?\b|\bmvp\b|mobile|code|backend|full-?stack/i,"product development"],
  ["copy",/copy|content|writ|\bseo\b|blog|newsletter/i,"clear website copy"],
  ["growth",/marketing|\bads\b|growth|social media|ppc|paid|lead gen|outreach/i,"growth and marketing"]];
// not a creative service: say what they do in their own words (their site's description), never "design and video"
var INDUSTRY=[
  [/\bwater|wastewater|desalin|irrigat|pump|plumb|pipe/i,"water systems"],[/solar|energy|power|electric|battery|grid/i,"energy"],
  [/construct|building|contractor|architect|civil/i,"construction"],[/manufactur|industrial|factory|machin|engineering/i,"industrial work"],
  [/logistic|freight|shipping|transport|fleet|warehouse/i,"logistics"],[/legal|\blaw\b|lawyer|attorney/i,"legal work"],
  [/account|bookkeep|\btax|payroll|finance|audit/i,"finance and accounting"],[/clinic|medical|health|dental|pharma|care\b/i,"healthcare"],
  [/real estate|property|propert|rental/i,"property"],[/recruit|staffing|talent|\bhr\b|hiring/i,"hiring"],
  [/consult|advis/i,"consulting"],[/training|course|school|educat|academy/i,"training"],[/insur/i,"insurance"],
  [/security|cyber|\bit services|managed it|network/i,"IT and security"],[/clean|facility|maintenance/i,"facility services"],
  [/food|restaurant|cater|coffee|bakery/i,"food"],[/translat|localiz/i,"translation"],[/print|signage|merch/i,"printing"],
  [/agri|farm|crop/i,"agriculture"],[/travel|tour|hotel|hospitality/i,"travel and hospitality"]];
// what kind of startup it is decides the one line about their buyers, so two startups never get the same email
var CATS=[
  ["ai",/\bai\b|\bmodel|agent|inference|\bgpus?\b|\bllm|\bgpt|machine learning|neural|copilot/i,"With AI tools, people want proof it works on real input before they believe a word of the pitch."],
  ["dev",/developer|\bapi\b|\bcode|deploy|database|devops|open[- ]source|terminal|\bgit\b|\bci\b|testing|test app|debug|infra/i,"Developers want to see a tool run before they trust a single claim about it."],
  ["money",/\bpay|invoice|bookkeep|accounting|\bbank|financ|money|\btax|expense|payroll|crypto|wallet|budget|lend/i,"With money, people decide whether to trust a new name before they look at a single feature."],
  ["health",/health|clinic|patient|doctor|medical|therap|fitness|sleep|wellness|mental/i,"In health, people look for signs of care and trust long before they compare features."],
  ["hw",/robot|device|hardware|drone|sensor|vehicle|fleet|battery|3d print|wearable/i,"With hardware, people want to see it working in the real world, not just on a slide."],
  ["team",/\bteams?\b|support|sales|\bcrm\b|meeting|hiring|recruit|workflow|project|tasks?\b|customers?|inbox|emails?\b|docs|notes|calendar|agenc|freelanc|clinics?\b|venues?|shops?\b|small business/i,"Busy teams only switch tools when they can picture their own week getting easier."],
  ["life",/trip|travel|music|game|photo|friends|dating|food|recipe|fashion|kids|parent|\bpets?\b|home|learn|language|book|movie|podcast|voice|keyboard|phone|computer/i,"People give a new app a few seconds to show it's worth their time."]];
var DOUBT0="People give a new product a few seconds before deciding if it's for them.";
var TPL={
  video:[["{co} launch video","Hi {co} team,\n\nSaw {co} launch {when}. {P}\n\n{DOUBT} A 30-second clip of {co} in use, at the top of your homepage, answers that faster than any headline can.\n\n{IWORK}, recent work is at {site}. Want me to send a rough script for {co}? No call needed.\n\nBest,\n{brand}"],
         ["demo idea for {co}","Hi {co} team,\n\nCongrats on launching {co} {when}. {P}\n\n{DOUBT} Launch week is when most of them meet {co} for the first time, and a short product video explains it faster than text can.\n\n{IWORK} ({site}). I could sketch the first 10 seconds of a {co} video so you can judge the idea for yourself. Worth a look?\n\nBest,\n{brand}"]],
  ux:[["{co} first-run","Hi {co} team,\n\nSaw {co} launch {when}. {P}\n\n{DOUBT} So the first minute inside {co} decides who stays, and small fixes to sign-up and the first screen usually do more than a new feature.\n\n{IWORK} ({site}). Want three quick notes on {co}'s first-run experience? Free, no call needed.\n\nBest,\n{brand}"],
      ["UX idea for {co}","Hi {co} team,\n\nCongrats on launching {co} {when}. {P}\n\n{DOUBT} New users are also most honest in launch week about where they get stuck, so it's the best time to smooth the rough edges.\n\n{IWORK}, recent work at {site}. I could record a short walkthrough of {co} with what I'd change first. Want it?\n\nBest,\n{brand}"]],
  web:[["your homepage","Hi {co} team,\n\nSaw {co} launch {when}. {P}\n\n{DOUBT} Most of that happens on your first screen, before anyone scrolls, so the first line and the first picture carry the whole page.\n\n{IWORK}, examples at {site}. Want me to send two or three changes for that first screen? Use them with or without me.\n\nBest,\n{brand}"],
       ["homepage idea for {co}","Hi {co} team,\n\nCongrats on launching {co} {when}. {P}\n\n{DOUBT} The weeks after a launch also bring the most new visitors you'll get all year, so small homepage changes pay off fastest now.\n\n{IWORK} ({site}). I have one idea for your first screen that should lift sign-ups. Want me to send it over?\n\nBest,\n{brand}"]],
  brand:[["{co} brand","Hi {co} team,\n\nSaw {co} launch {when}. {P}\n\n{DOUBT} The look does a lot of that work, and right after a launch it often hasn't caught up with the product yet.\n\n{IWORK}, recent work at {site}. Want a few quick directions for {co}? I can send them this week.\n\nBest,\n{brand}"],
         ["a sharper look for {co}","Hi {co} team,\n\nCongrats on launching {co} {when}. {P}\n\n{DOUBT} A clear, confident identity answers that before anyone reads your homepage.\n\n{IWORK} ({site}). I could put together one direction for {co} so you can see it before deciding anything. Interested?\n\nBest,\n{brand}"]],
  dev:[["extra hands for {co}","Hi {co} team,\n\nSaw {co} launch {when}. {P}\n\nRight after a launch the list of fixes and requests usually grows faster than the team can ship. That's the gap I fill.\n\n{IWORK} ({site}), on short projects or ongoing. If something is stuck in your backlog, tell me what it is and I'll reply with a time and price.\n\nBest,\n{brand}"],
       ["{co} backlog","Hi {co} team,\n\nCongrats on launching {co} {when}. {P}\n\n{DOUBT} Every week after launch that a request sits unbuilt is a week those people wait.\n\n{IWORK}, recent work at {site}. Send me the one feature you'd ship next if you had another pair of hands, and I'll reply with how I'd build it.\n\nBest,\n{brand}"]],
  copy:[["{co} headline","Hi {co} team,\n\nSaw {co} launch {when}. {P}\n\n{DOUBT} Most of that comes down to the first line on your page, and most founders write it last, in a hurry.\n\n{IWORK}, examples at {site}. Want three headline options for {co}? Free, and you keep them either way.\n\nBest,\n{brand}"]],
  growth:[["{co} next month","Hi {co} team,\n\nSaw {co} launch {when}. {P}\n\nThe month after a launch is when attention is cheapest to get and easiest to lose. {DOUBT}\n\nI help startups with {svc} at {brand} ({site}). Would a one-page plan for {co}'s next 30 days be useful? I'll send it over.\n\nBest,\n{brand}"]],
  other:[["{brand} and {co}","Hi {co} team,\n\nSaw {co} launch {when}. {P}\n\n{ME} {WHAT}\n\nIf {co} ever needs help with {svc}, I'd be glad to talk. Would a short note on how we could work together be useful?\n\nBest,\n{brand}"],
         ["quick hello from {brand}","Hi {co} team,\n\nCongrats on launching {co} {when}. {P}\n\n{ME} {WHAT}\n\nNo pitch for now, just putting us on your radar in case you ever need help with {svc}. Happy to share how we usually work with new teams.\n\nBest,\n{brand}"]],
  // nothing readable on their site: say less, and never guess what they sell
  blank:[["hello from {brand}","Hi {co} team,\n\nSaw {co} launch {when}. {P}\n\n{DOUBT} We like working with startups right after launch, more at {site}.\n\nIs there one thing on your list this month you'd like help with? Happy to send an idea.\n\nBest,\n{brand}"]]};
// only real products: a short brand name with its own pitch and website, not a blog post title or a walkthrough
function isProduct(p){var n=String(p.name||"").trim(),t=String(p.tagline||"").trim(),site=String(p.site||"");
  if(!n||n.length>28||n.split(/\s+/).length>3)return false;
  if(t&&t.toLowerCase().replace(/\W/g,"")===n.toLowerCase().replace(/\W/g,""))return false;
  if(/^(i|we|my|how|why|what|show|ask|tell|launch)\b/i.test(n)||/[?!:]/.test(n))return false;
  if(/walkthrough|tutorial|guide|thoughts on|lessons/i.test(n))return false;
  if(/(^|\.)(github\.com|github\.io|medium\.com|substack\.com|youtube\.com|youtu\.be|reddit\.com|twitter\.com|x\.com|blogspot\.com|notion\.site)$/i.test(site))return false;
  /* companies only: no game mods or cheats, no code libraries or kits, no personal photos as the logo */
  if(/\b(mods?|mod menu|trainer|cheats?|hacks?|cracked|exploit|aimbot|gta|roblox|minecraft|fortnite|ui kit|ui library|component library|library|framework|sdk|cli|npm|package|dotfiles|boilerplate|template|starter kit|awesome|self[- ]hosted|homelab|wrapper|bindings|portfolio)\b/i.test(n+" "+t))return false;
  if(/avatars\.githubusercontent\.com|gravatar\.com|githubassets\.com/i.test(String(p.thumb||"")))return false;
  return true}
function hashOf(x){var n=0;for(var i=0;i<x.length;i++)n=(n*31+x.charCodeAt(i))>>>0;return n}
function lowFirst(x){return /^[A-Z][a-z]+(?![A-Za-z])/.test(x)?x.charAt(0).toLowerCase()+x.slice(1):x}
// parts that came from the visitor's site and parts that came from the startup are marked, so the page can show where each line came from
var YM="\uE000",TM="\uE001",EM="\uE002";function plain(x){return String(x||"").replace(/[\uE000-\uE002]/g,"")}
function compose(me,c){
  var text=[me.title,me.desc].concat(me.services||[]).join(" "),k=null,best=0;
  KINDS.forEach(function(x){var g=new RegExp(x[1].source,"gi"),n=function(t){return (String(t||"").match(g)||[]).length};
    var sc=n(me.title)*4+n(me.desc)*2+(me.services||[]).reduce(function(a,v){return a+n(v)},0);if(sc>best){best=sc;k=x}});
  var ind=k?null:INDUSTRY.filter(function(x){return x[0].test(text+" "+(me.host||""))})[0];
  var kind=k?k[0]:"other",svc=k?((me.services||[]).filter(function(v){return k[1].test(v)}).slice(0,2).map(lowFirst).join(" and ")||k[2]):(ind?ind[1]:"");
  var brand=String(me.title||"").split(/\s[-–—|:·]\s|,/)[0].trim();
  // "baseTOP UI/UX Design Agency" → "baseTOP": drop what describes the business, keep the name
  var bw=brand.split(/\s+/),DESC=/^(ui\/ux|ui|ux|design|designs|designer|agency|studio|studios|creative|digital|web|marketing|media|consulting|consultancy|services|solutions|llc|inc\.?|ltd\.?|official|website|home)$/i,cutAt=-1;
  for(var bi=1;bi<bw.length;bi++)if(DESC.test(bw[bi])){cutAt=bi;break}
  if(cutAt>0&&bw.slice(cutAt).every(function(x){return DESC.test(x)||/^(&|and|\/)$/.test(x)}))brand=bw.slice(0,cutAt).join(" ").replace(/\s+(&|and)$/i,"");
  if(!brand||brand.length>32)brand=String(me.host||"my site").replace(/^www\./,"");
  // a person's site ("Jane Doe") → "I'm Jane Doe"; a company ("AM Water") → "I'm with AM Water"
  var person=/^[A-Z][a-z]+( [A-Z][a-z'’-]+){1,2}$/.test(brand)&&String(me.host||"").toLowerCase().replace(/[^a-z]/g,"").indexOf(brand.toLowerCase().replace(/[^a-z]/g,""))>=0&&!/studio|lab|agency|water|group|media|design|works|systems|solutions|tech|digital|films|creative|partners|consult|energy|services/i.test(brand);
  var site0=String(me.host||"").replace(/^www\./,""),same=brand.toLowerCase()===site0.toLowerCase(),ME=(person?"I'm ":"I'm with ")+brand+(same||!site0?".":" ("+YM+site0+EM+").");
  // what they do, in their own words: the first sentence of their description, if it's short and reads like a sentence
  var d=String(me.desc||"").replace(/\s+/g," ").trim().split(/[.!?]\s/)[0].replace(/[.!?]+$/,""),WHAT="";
  if(d&&d.length>=20&&d.length<=150&&!/^(welcome|home|log ?in|sign|cookie|we use cookies)/i.test(d))WHAT=YM+(/^(we|our|i)\b/i.test(d)||d.toLowerCase().indexOf(brand.toLowerCase())===0?d:"What we do: "+lowFirst(d))+"."+EM;
  else if(ind)WHAT="We work in "+YM+ind[1]+EM+".";
  if(!k&&!ind&&!WHAT)kind="blank";
  var m=String(c.why||"").match(/today|yesterday|\d+ days ago/),when=m?TM+m[0]+EM:"recently";
  var tg=String(c.tagline||"").trim().replace(/[.!]+$/,""),fw="",P="";
  // say what they do in plain words: "Theta - a foundation model…" -> "Theta is a foundation model…"; "Lets teams test…" -> "It lets teams test…"
  tg=tg.replace(new RegExp("^"+c.name.replace(/[.*+?^${}()|[\]\\]/g,"\\$&")+"\\s*[-\u2013\u2014:|,]\\s*","i"),"").replace(/\s+[\u2013\u2014-]\s+/g,", ");fw=tg.split(" ")[0]||"";
  var VERB=/^(turns|helps|lets|makes|keeps|finds|builds|runs|gives|tracks|automates|connects|brings|shows|plans|books|sends|writes|checks|creates|manages|saves|puts|takes|replaces|monitors|detects|protects|simplifies|cuts|answers|organizes|organises|records|reads|matches|hosts|stores|syncs|schedules|translates|generates|analyzes|analyses|predicts|measures|delivers|handles|powers|launches)$/i;
  if(tg&&tg.length<=110){if(VERB.test(fw))P="It "+fw.toLowerCase()+tg.slice(fw.length)+".";
    else if(/^(a|an|the)\s/i.test(tg))P=c.name+" is "+lowFirst(tg)+".";
    else if(tg.length<=80)P="Love the pitch: \u201c"+tg+".\u201d";
    if(P)P=TM+P+EM}
  // the one line about their buyers comes from what the startup does
  var cat=CATS.filter(function(x){return x[1].test(c.name+" "+tg)})[0],DOUBT=TM+(cat?cat[2]:DOUBT0)+EM;
  var SVC=svc?YM+svc+EM:"";
  var list=TPL[kind],t=list[hashOf(me.host+c.name)%list.length],fill=function(x){return x.replace(/\{co\}/g,c.name).replace(/\{when\}/g,when).replace(/\{P\} /g,P?P+" ":"").replace(/\{P\}/g,P).replace(/\{DOUBT\}/g,DOUBT).replace(/\{svc\}/g,SVC).replace(/\{brand\}/g,brand).replace(/\{ME\}/g,ME).replace(/\{IWORK\}/g,person?"I'm "+brand+" and I work on "+SVC:"At "+brand+" we do "+SVC).replace(/\{WHAT\}/g,WHAT).replace(/\{site\}/g,YM+String(me.host||"my site").replace(/^www\./,"")+EM)};
  return {ok:true,subject:plain(fill(t[0])),body:fill(t[1]).replace(/ +\n/g,"\n").replace(/\n{3,}/g,"\n\n")}}
// how close a startup is to what the visitor does: shared words between their site and the startup's pitch
function overlap(me,p){var stop=/^(the|and|for|with|your|you|our|that|this|from|into|are|all|new|more|can|its|not|just|make|made|using|use|teams?|work|help|helps|small|best)$/,
  ws=function(x){return String(x||"").toLowerCase().match(/[a-z]{4,}/g)||[]},a={};ws([me.title,me.desc].concat(me.services||[]).join(" ")).forEach(function(w){if(!stop.test(w))a[w.slice(0,6)]=1});
  return ws(p.name+" "+p.tagline).filter(function(w){return a[w.slice(0,6)]}).length}
function gx(path){if(!EXRUN)return get(path);var k=/read/.test(path)?"read":/try/.test(path)?"try":"write";return new Promise(function(r){setTimeout(function(){r(EXDATA[k])},k==="read"?900:600)})}
var ref=(location.search.match(/[?&]ref=([a-z0-9]{5,8})\b/i)||[])[1];
var DEMO_ID="";function signup(h){var q=(h?"&site="+encodeURIComponent(h):"")+(DEMO_ID?"&demo="+DEMO_ID:"")+(ref?"&ref="+ref.toLowerCase():"");return "https://outreach.maded.studio/"+(q?"?"+q.slice(1):"")}   // opens on Log in; the tried site and demo still carry over
// the placeholder types example sites, like someone pasting theirs
(function(){var EX=["maded.studio","yourstudio.com","behance.net/you","dribbble.com/you","yourname.design"],pre=innerWidth<560?"e.g. ":"Paste your website, e.g. ";
  if(reduce){inp.placeholder=pre+EX[0];return}var ei=0,ci=0,del=false;
  (function tick(){if(document.activeElement===inp||inp.value)return setTimeout(tick,700);var w=EX[ei];
    if(!del){ci++;if(ci>w.length){del=true;return setTimeout(tick,1600)}}else{ci--;if(ci<=0){ci=0;del=false;ei=(ei+1)%EX.length;inp.placeholder=pre;return setTimeout(tick,350)}}
    inp.placeholder=pre+w.slice(0,ci);setTimeout(tick,del?28:70+Math.random()*50)})()})();
inp.addEventListener("input",function(){form.classList.remove("bad");form.classList.toggle("ok",!!host(inp.value))});
var steps=function(){return [].slice.call(panel.querySelectorAll(".mg-steps li"))};
function st(k,state){steps().forEach(function(li){if(li.dataset.k===k){li.classList.remove("run","ok");if(state)li.classList.add(state)}})}
var SELL={video:"Launch films and product videos",web:"Websites and landing pages",brand:"Brand identities",dev:"Product development"};
// the box grows into the panel: same spot, same corners, then it opens up
function morph(from){panel.hidden=false;document.body.classList.add("mg-on");if(reduce||!panel.animate||!from)return;
  var pr=panel.getBoundingClientRect(),t=Math.max(0,from.top-pr.top),l=Math.max(0,from.left-pr.left),r=Math.max(0,pr.right-from.right),b=Math.max(0,pr.bottom-from.bottom);
  panel.animate([{clipPath:"inset("+t+"px "+r+"px "+b+"px "+l+"px round 20px)"},{clipPath:"inset(0px 0px 0px 0px round 28px)"}],{duration:800,easing:"cubic-bezier(.22,1,.36,1)"});
  panel.querySelector(".mg-in").animate([{opacity:0,transform:"translateY(-8px)"},{opacity:0,offset:.3},{opacity:1,transform:"none"}],{duration:800,easing:"cubic-bezier(.22,1,.36,1)"})}
var PH=matchMedia("(max-width:760px)"),follow=false,TOP=92;
// a visitor's own swipe always wins: stop following as soon as they scroll themselves
["touchmove","wheel"].forEach(function(ev){addEventListener(ev,function(){follow=false},{passive:true})});
// phone: the learned card, the startups and the email box take turns in one spot, so nobody has to scroll
var PHID={rv:"mgMail",me:"mgMe",cos:"mgCos"},PHT=0,PHAT=0;
// keep the current part on screen for at least ms (phones only: on a computer everything stays visible anyway)
function hold(ms){if(!PH.matches||reduce)return Promise.resolve();var left=PHAT+ms-performance.now();return left>0?new Promise(function(r){setTimeout(r,left)}):Promise.resolve()}
function phase(k){var tok=++PHT;if(!PH.matches||!k){panel.removeAttribute("data-ph");return Promise.resolve()}
  var cur=panel.getAttribute("data-ph");if(cur===k)return Promise.resolve();var el=cur&&document.getElementById(PHID[cur]);
  return new Promise(function(ok){function set(){if(tok===PHT){panel.setAttribute("data-ph",k);PHAT=performance.now();var n=document.getElementById(PHID[k]);if(n&&n.animate&&!reduce)n.animate([{opacity:0,transform:"translateY(10px) scale(.985)",filter:"blur(8px)"},{opacity:1,transform:"none",filter:"none"}],{duration:650,easing:"cubic-bezier(.22,1,.36,1)"})}ok()}
    if(el&&el.animate&&!reduce&&getComputedStyle(el).display!=="none")el.animate([{opacity:1,filter:"none",transform:"none"},{opacity:0,filter:"blur(8px)",transform:"translateY(-8px) scale(.985)"}],{duration:280,easing:"ease-in",fill:"forwards"}).onfinish=function(a){set();try{this.cancel()}catch(e){}};
    else set()})}
function toView(el,instant){if(!follow||!el)return;var r=el.getBoundingClientRect(),dy=Math.min(r.bottom-(innerHeight-24),r.top-TOP);if(dy>4)scrollBy({top:dy,behavior:instant||reduce?"auto":"smooth"})}
function start(h,kind){if(busy)return;busy=true;var oi=document.querySelector(".mg-bar .mg-ic");if(oi)oi.remove();var from=(form.hidden?sell:form).getBoundingClientRect();if(!form.hidden)from=form.getBoundingClientRect();
  form.hidden=true;alt.hidden=true;sell.hidden=true;again.hidden=true;panel.classList.remove("done");
  steps().forEach(function(li){li.classList.remove("run","ok")});["mgMe","mgCos","mgMail"].forEach(function(id){document.getElementById(id).innerHTML=""});document.getElementById("mgMail").classList.remove("lit");
  document.getElementById("mgUrl").textContent=h||SELL[kind];document.getElementById("mgS1").textContent=h?"Reading "+h:"Learning what you sell";
  panel.classList.add("work");morph(from);
  // the box turns into the panel in place; on a phone the page then glides down to it and follows the work as it appears
  var keepY=scrollY;follow=PH.matches&&!EXRUN;if(follow)setTimeout(function(){if(follow)scrollTo({top:scrollY+panel.getBoundingClientRect().top-TOP,behavior:reduce?"auto":"smooth"})},350);requestAnimationFrame(function(){if(Math.abs(scrollY-keepY)>2)scrollTo(0,keepY)});setTimeout(function(){if(Math.abs(scrollY-keepY)>2&&!EXRUN)scrollTo(0,keepY)},60);
  var me={host:h||"yourstudio.com",title:"",desc:"",services:kind?[SELL[kind]]:[]};
  panel.removeAttribute("data-ph");phase("rv");
  var mail0=document.getElementById("mgMail"),rv=reduce||!window.mgReveal?null:window.mgReveal(mail0);   // the reveal starts as soon as the site is dropped
  (async function(){try{
    st("read","run");if(rv)rv.stage(32,h?"Reading your site…":"Learning what you sell…");var r=null;if(!EXRUN)tryList();
    if(h){try{r=EXRUN?await gx("/api/public/read"):await get("/api/public/read?site="+encodeURIComponent(h),false,6000)}catch(_){r={ok:false}}if(r.limit)r={ok:false,limited:true};/* over today's limit: keep going with just the site name */
      if(r.ok){me.title=r.title||"";me.desc=r.description||"";me.services=(r.services||[]).slice(0,4)}
      else if(!EXRUN&&!r.limited&&r.url){   // the server reached out and no site answered at that address
        busy=false;phase("");panel.hidden=true;panel.classList.remove("work");document.body.classList.remove("mg-on");form.hidden=false;alt.hidden=false;form.classList.remove("ok");
        showErr("We couldn't find "+h+". Check the address and try again.");inp.focus();return}}
    var icon=EXRUN?"":(r&&r.icon)||(h?"https://www.google.com/s2/favicons?sz=128&domain="+encodeURIComponent(h.split("/")[0]):"");me.icon=icon;
    if(icon){var bar=document.querySelector(".mg-bar"),old=bar.querySelector(".mg-ic");if(old)old.remove();var im=new Image();im.className="mg-ic";im.alt="";im.referrerPolicy="no-referrer";
      im.onerror=function(){if(!im.dataset.f&&h){im.dataset.f=1;im.src="https://www.google.com/s2/favicons?sz=128&domain="+encodeURIComponent(h.split("/")[0])}else im.remove()};im.src=icon;bar.insertBefore(im,document.getElementById("mgUrl"))}
    await wait(EXRUN?600:1300);st("read","ok");
    document.getElementById("mgMe").innerHTML="<span class='k' style='display:block;font-size:12.5px;font-weight:600;color:var(--mute);margin-bottom:8px'>What it learned</span><div class='mg-who'>"+(me.icon?"<img class='mg-ic' src='"+esc(me.icon)+"' alt='' referrerpolicy='no-referrer' onerror=\"this.remove()\">":"")+"<span style='min-width:0'><b>"+esc(me.host)+"</b>"+(me.title?"<small>"+esc(me.title)+"</small>":"")+"</span></div>"+(me.services.length?"<div class='mg-tags'>"+me.services.map(function(x){return "<span>"+esc(x)+"</span>"}).join("")+"</div>":(h&&!(r&&r.limited)?"<small>We couldn't read much from the site, so the email stays general.</small>":""));
    await phase("me");toView(document.getElementById("mgMe"));
    st("find","run");if(rv)rv.stage(68,"Finding startups…",1);var t;try{t=EXRUN?await gx("/api/public/try"):await tryList()}catch(_){t={}}TRYP=null;if(t.limit)t={};/* over today's limit: example startups */var ps=(t.picks||[]).filter(isProduct).sort(function(a,b){return (overlap(me,b)-overlap(me,a))*2+((b.thumb?1:0)-(a.thumb?1:0))}).slice(0,3);
    if(!ps.length)ps=BACKUP.slice().sort(function(){return Math.random()-.5}).slice(0,3);   // can't reach the list right now: show examples instead of stopping
    document.getElementById("mgCos").innerHTML=ps.map(function(p,i){var n=esc(p.name);return "<div class='mg-co' style='--n:"+i+"'><span class='mg-lg"+(p.mark?" mk":"")+"'>"+(p.mark?"<svg viewBox='0 0 32 32' aria-hidden='true'><use href='#m-"+esc(p.mark)+"'/></svg>":p.thumb?"<img src='"+esc(p.thumb)+"' alt='' loading='lazy' referrerpolicy='no-referrer' onerror=\"this.remove()\">":"")+(p.mark?"":n.charAt(0).toUpperCase())+"</span><span style='min-width:0'><b>"+n+"</b><small>"+esc(p.tagline)+"</small><em>"+esc(p.why)+"</em></span></div>"}).join("");
    await hold(2000);await phase("cos");setTimeout(function(){toView(document.getElementById("mgCos"))},60);
    // it weighs the three: a highlight hops between them, slows down, and lands on the best fit
    var cos=[].slice.call(document.querySelectorAll("#mgCos .mg-co"));
    if(!reduce&&cos.length>1){await wait(500);var seq=[0,1,2,1,0,1,2,2,1,0].filter(function(x){return x<cos.length}),gaps=[150,150,160,170,190,220,260,310,380,460];
      for(var q=0;q<seq.length;q++){cos.forEach(function(el,x){el.classList.toggle("eye",x===seq[q])});await wait(gaps[q]||300)}
      cos.forEach(function(el){el.classList.remove("eye")})}else await wait(EXRUN?450:800);
    if(cos[0]){cos[0].classList.add("pick");var tag=document.createElement("span");tag.className="mg-best";tag.textContent="Best fit";cos[0].appendChild(tag)}
    cos.slice(1).forEach(function(el){el.classList.add("pass")});
    await wait(350);st("find","ok");
    st("write","run");var c=ps[0];
    // the reveal has been playing in the email box since the start; now it writes, then the last wave opens the email
    await phase("rv");var mail=mail0;if(rv){rv.stage(96,"Writing your email…",1);setTimeout(function(){toView(mail)},60)}
    var w=EXRUN?await gx("/api/public/write"):compose(me,c);if(rv)await rv.finish();else await wait(EXRUN?0:1200);DEMO_ID="";st("write","ok");
    var rvC=mail.querySelector(".mg-rv");   // keep the reveal card: it goes back on top of the email and melts into it
    mail.innerHTML="<div class='mg-to'><span><span class='k'>To</span><b>The "+esc(c.name)+" team</b></span><span class='mg-lock'>Their email: found after you sign up</span></div><h3>"+esc(w.subject||"Quick idea for "+c.name)+"</h3><div class='mg-body' id='mgBody'></div><div class='mg-src' id='mgSrc'></div>"+
      (EXRUN?"<div class='mg-end'><p>This was an example. Sign up free to find startups that need your work and send emails like this from your Gmail.</p><a class='btn btn-mark mg-send' href='"+signup("")+"'><svg viewBox='0 0 24 24' aria-hidden='true'><path d='M21 3 10 14M21 3l-7 18-4-7-7-4z'/></svg>Send this email</a><button type='button' class='btn btn-line mg-edit'>Edit</button><small>Free account, no card needed.</small></div>":"<div class='mg-end'><p>Their email comes with your free account. It sends from your own Gmail, and you can find more startups like these.</p><a class='btn btn-mark mg-send' href='"+signup(h)+"'><svg viewBox='0 0 24 24' aria-hidden='true'><path d='M21 3 10 14M21 3l-7 18-4-7-7-4z'/></svg>Send this email</a><button type='button' class='btn btn-line mg-edit'>Edit</button><small>Free account, no card needed.</small></div>");
    if(rvC)mail.appendChild(rvC);
    mail.classList.add("wait");toView(mail.querySelector("h3"));var body=document.getElementById("mgBody"),txt=String(w.body),tn=document.createTextNode(""),car=document.createElement("i");car.className="tw-car";txt=plain(txt);body.appendChild(tn);body.appendChild(car);
    // typed by the clock, one paint per frame: smooth on phones too (about 70 letters a second, short pauses at full stops)
    await new Promise(function(done){var i=0,carry=0,last=performance.now(),pause=0,CPS=matchMedia("(max-width:760px)").matches?80:65;
      (function step(now){var dt=Math.min(100,now-last);last=now;if(pause>0){pause-=dt;requestAnimationFrame(step);return}
        carry+=dt*CPS/1000;var n=Math.floor(carry);if(n>0){carry-=n;var chunk=txt.slice(i,i+n);i+=n;tn.data+=chunk;var ch=chunk.charAt(chunk.length-1);if(ch==="\n"){pause=120;toView(car,true)}else if(/[.?!]/.test(ch))pause=90}
        if(i<txt.length)requestAnimationFrame(step);else done()})(last)});
    mail.classList.remove("wait");setTimeout(function(){car.remove();if(document.getElementById("mgBody")!==body)return;
      // once typed, show where each part came from: their site, the startup, and how short it is
      var raw=String(w.body),words=(txt.match(/\S+/g)||[]).length,src=document.getElementById("mgSrc");
      if(raw!==txt){body.innerHTML=esc(raw).replace(/\uE000/g,"<mark class='y'>").replace(/\uE001/g,"<mark class='t'>").replace(/\uE002/g,"</mark>");
        src.innerHTML=(raw.indexOf(YM)>=0?"<span class='y'><i></i>"+(h||EXRUN?"From your site":"From you")+"</span>":"")+(raw.indexOf(TM)>=0?"<span class='t'><i></i>From "+esc(c.name)+"</span>":"")+"<span>"+words+" words</span>";
        requestAnimationFrame(function(){requestAnimationFrame(function(){mail.classList.add("lit")})})}},1600);toView(mail.querySelector(".mg-end")||mail);
  }catch(e){if(!e||!e.quiet){var m=document.getElementById("mgMail");m.classList.remove("wait");m.innerHTML="<p class='mg-msg'>"+esc((e&&e.error)||"Something went wrong. Try again in a moment.")+(e&&!e.error&&e.message?"<small class='mg-why'>("+esc(String(e.message).slice(0,80))+")</small>":"")+"</p><div class='mg-end'><a class='btn btn-mark' href='"+signup(h)+"'>Sign up free</a></div>";steps().forEach(function(li){li.classList.remove("run")})}}
  panel.classList.add("done");panel.classList.remove("work");again.hidden=false;busy=false;setTimeout(function(){follow=false},900)})()}
inp.addEventListener("focus",function(){if(!EXRUN)tryList()},{once:true});
var errEl=document.getElementById("mgErr");
function showErr(m){errEl.textContent=m;errEl.classList.add("on");form.classList.add("bad")}
function clearErr(){errEl.textContent="";errEl.classList.remove("on");form.classList.remove("bad")}
inp.addEventListener("input",clearErr);
form.addEventListener("submit",function(e){e.preventDefault();if(document.activeElement===inp&&matchMedia("(hover:none)").matches)inp.blur();var h=host(inp.value);
  if(!h){showErr(inp.value.trim()?"That doesn't look like a website. Try something like yourstudio.com.":"Paste your website first, like yourstudio.com.");inp.focus();return}clearErr();start(h,"")});
document.getElementById("mgNoSite").onclick=function(){sell.hidden=false;alt.hidden=true};
sell.addEventListener("click",function(e){var b=e.target.closest("button");if(b)start("",b.dataset.v)});
panel.addEventListener("click",function(e){if(e.target.closest("[data-mine]"))again.onclick();var ed=e.target.closest(".mg-edit");if(ed){var b=document.getElementById("mgBody");if(!b)return;var on=b.contentEditable!=="true";b.contentEditable=on?"true":"false";ed.textContent=on?"Done":"Edit";if(on){b.focus();var r=document.createRange();r.selectNodeContents(b);r.collapse(false);var se=getSelection();se.removeAllRanges();se.addRange(r)}}});
// start the example run if the visitor hasn't touched the box after a few seconds, once per visit
(function(){var touched=false,done=false;try{done=sessionStorage.getItem("mgEx4")==="1"}catch(e){}if(done||reduce)return;
  ["focus","input","pointerdown"].forEach(function(ev){inp.addEventListener(ev,function(){touched=true})});
  document.getElementById("mgNoSite").addEventListener("click",function(){touched=true});
  function play(){var r=form.getBoundingClientRect();if(done||touched||busy||inp.value||form.hidden||r.bottom<0||r.top>innerHeight)return;
    done=true;try{sessionStorage.setItem("mgEx4","1")}catch(e){}
    var t="northlight.studio",i=0;(function ty(){if(touched){inp.value="";form.classList.remove("ok");return}if(i<=t.length){inp.value=t.slice(0,i++);form.classList.toggle("ok",i>t.length);return setTimeout(ty,70)}
      setTimeout(function(){if(touched)return;EXRUN=true;start(t,"");var u=document.getElementById("mgUrl"),x=document.createElement("em");x.className="mg-ex";x.textContent="Example";u.after(x)},400)})()}
  if(!("IntersectionObserver" in window))return;var vt=0;new IntersectionObserver(function(es){clearTimeout(vt);if(es[es.length-1].isIntersecting)vt=setTimeout(play,5000)},{threshold:1}).observe(form)})();
again.onclick=function(){phase("");EXRUN=false;var ex=document.querySelector(".mg-bar .mg-ex");if(ex)ex.remove();panel.hidden=true;document.body.classList.remove("mg-on");form.hidden=false;alt.hidden=false;inp.value="";form.classList.remove("ok");inp.focus()};
})();

/* hero lines: thin curves bend into the website box, and small blue marks (our logo shape) travel along them like new startups heading to you.
   They stay anchored to the box (and later the demo panel), glide when it moves, and speed up while the box is hovered or in use. */
(function(){var cv=document.getElementById("heroLines");if(!cv||!cv.getContext)return;var hero=cv.parentNode,ctx=cv.getContext("2d");
var reduce=matchMedia("(prefers-reduced-motion: reduce)").matches,R=document.documentElement,form=document.getElementById("mgForm"),inp=document.getElementById("mgSite");
var W=0,H=0,dpr=1,lines=[],ink="0,0,0",live=true,boost=1,last=0,S=null,hot=false,V=false;
function inkRGB(){ink=R.getAttribute("data-theme")==="dark"?"255,255,255":"0,0,0"}
function rnd(i){var x=Math.sin(i*127.1+311.7)*43758.5453;return x-Math.floor(x)}
function rect(el){var r=el.getBoundingClientRect(),c=cv.getBoundingClientRect();return {l:r.left-c.left,r:r.right-c.left,t:r.top-c.top,b:r.bottom-c.top}}
function target(){var on=document.body.classList.contains("mg-on"),T,stg=document.getElementById("try");if(stg){var c=rect(stg),fb=rect(on&&!document.getElementById("mg").hidden?(document.querySelector(".mg-bar")||form):form);return V?{l:c.l+24,r:c.r-24,y:c.b,b:c.b}:{l:c.l,r:c.r,y:fb.t+Math.min(fb.b-fb.t,64)/2,b:c.b}}
  if(V){var el=on?document.getElementById("mg"):document.getElementById("mgSell");if(!el||el.hidden)el=document.getElementById("mgAlt");if(!el||el.hidden)el=form;var q=rect(el);return {l:q.l+10,r:q.r-10,y:q.b,b:q.b+(on?0:10)}}
  var bar=on?document.querySelector(".mg-bar"):null,q2=rect(bar&&!document.getElementById("mg").hidden?bar:form);return {l:q2.l,r:q2.r,y:q2.t+Math.min(q2.b-q2.t,64)/2,b:q2.b}}
function build(){var c=cv.getBoundingClientRect();dpr=Math.min(c.width<760?1.5:2,devicePixelRatio||1);W=c.width;H=c.height;cv.width=W*dpr;cv.height=H*dpr;ctx.setTransform(dpr,0,0,dpr,0,0);
  V=W<760;lines=[];var n=V?9:W<1100?8:11,band=Math.min(620,Math.max(360,innerHeight*.75));
  if(V){for(var j=0;j<n;j++){var g=(j+.5)/n;lines.push({side:2,x0:W*(-.1+1.2*g),f:g,bend:.35+rnd(j+21)*.25,ticks:[.2+rnd(j+23)*.15,.45+rnd(j+25)*.15],parts:[{t:rnd(j+27),v:.07+rnd(j+29)*.06,on:rnd(j+31)<.7}]})}}
  else for(var side=0;side<2;side++)for(var i=0;i<n;i++){var f=(i+.5)/n,id=side*50+i;
    lines.push({side:side,dy:(f-.5)*band+(rnd(id)-.5)*30,spread:(f-.5)*40,bend:.18+rnd(id+7)*.22,ticks:[.18+rnd(id+3)*.15,.42+rnd(id+5)*.18],parts:[{t:rnd(id+9),v:.05+rnd(id+11)*.06,on:rnd(id+13)<.6}]})}
  S=null}
function pt(L,T,t){var u=1-t;
  if(L.side===2){var ex=T.l+(T.r-T.l)*(.12+.76*L.f),ey=T.b+3,y0=Math.max(H,ey+200),c1=y0-(y0-ey)*L.bend,c2=ey+Math.min(110,(y0-ey)*.45);
    return [u*u*u*L.x0+3*u*u*t*L.x0+3*u*t*t*ex+t*t*t*ex,u*u*u*y0+3*u*u*t*c1+3*u*t*t*c2+t*t*t*ey]}
  var sx=L.side?W:0,y0=T.y+L.dy,ex=L.side?T.r+2:T.l-2,ey=T.y+L.spread*1.15,dir=L.side?-1:1,gap=Math.max(40,Math.abs(ex-sx)),c1x=sx+dir*gap*L.bend*1.5,c2x=ex-dir*Math.min(gap*.35,180);   // controls stay inside the gap, so no loops
  return [u*u*u*sx+3*u*u*t*c1x+3*u*t*t*c2x+t*t*t*ex,u*u*u*y0+3*u*u*t*y0+3*u*t*t*ey+t*t*t*ey]}
function mark(x,y,a,sz,ang){ctx.save();ctx.translate(x,y);ctx.rotate(ang);ctx.fillStyle="rgba(10,132,255,"+a+")";var w=sz*1.45,h=sz;ctx.beginPath();ctx.moveTo(-w/2,-h/2);ctx.lineTo(w/2-h/2,-h/2);ctx.arc(w/2-h/2,0,h/2,-Math.PI/2,Math.PI/2);ctx.lineTo(-w/2,h/2);ctx.closePath();ctx.fill();ctx.restore()}
var REV=1,REV0=0;   // drawn in full from the first frame
function ease(x){return 1-Math.pow(1-x,3)}
var TC=null,TCt=0;function draw(dt){var nowT=performance.now();if(REV<1){if(!REV0)REV0=nowT;REV=Math.min(1,Math.max(0,(nowT-REV0)/650))}var rv=ease(REV);if(!TC||nowT-TCt>160){TC=target();TCt=nowT}var T=TC;
  if(!S)S={l:T.l,r:T.r,y:T.y,b:T.b};else{var k=Math.min(1,dt*5);S.l+=(T.l-S.l)*k;S.r+=(T.r-S.r)*k;S.y+=(T.y-S.y)*k;S.b+=(T.b-S.b)*k}   // glide when the box moves or grows
  var on=document.body.classList.contains("mg-on"),busy=on&&!document.getElementById("mg").classList.contains("done");
  var want=(hot||busy)?2.2:1;boost+=(want-boost)*Math.min(1,dt*2.5);
  ctx.clearRect(0,0,W,H);var la=.13+.05*(boost-1);
  lines.forEach(function(L,li){var lr=Math.min(1,Math.max(0,rv*1.25-(li%11)*.025));if(lr<=0)return;ctx.beginPath();for(var k2=0,K=V?22:40;k2<=K;k2++){var p=pt(L,S,k2/K*lr);k2?ctx.lineTo(p[0],p[1]):ctx.moveTo(p[0],p[1])}
    ctx.strokeStyle="rgba("+ink+","+la.toFixed(3)+")";ctx.lineWidth=1;ctx.stroke();
    L.ticks.forEach(function(t){if(t>lr)return;var p=pt(L,S,t);ctx.fillStyle="rgba("+ink+",.22)";ctx.fillRect(p[0]-1.5,p[1]-1.5,3,3)});
    L.parts.forEach(function(P){if(!reduce)P.t+=P.v*4*boost*dt;if(P.t>1){P.t=0;P.on=Math.random()<.65}if(!P.on)return;
      var tt=V?1-P.t:P.t;if(tt>lr)return;var p=pt(L,S,tt),q=V?pt(L,S,Math.max(0,tt-.01)):pt(L,S,Math.min(1,tt+.01)),a=P.t<.1?P.t/.1:P.t>.92?(1-P.t)/.08:1;mark(p[0],p[1],(.95*a).toFixed(3),6,Math.atan2(q[1]-p[1],q[0]-p[0]))})});
  // soft edges: fade the far ends, wherever the box is now
  ctx.save();ctx.globalCompositeOperation="destination-in";var g;
  if(V){g=ctx.createLinearGradient(0,S.b,0,H);g.addColorStop(0,"#000");g.addColorStop(.7,"#000");g.addColorStop(1,"rgba(0,0,0,0)")}
  else{var half=Math.min(340,Math.max(220,innerHeight*.42));g=ctx.createLinearGradient(0,S.y-half,0,S.y+half);g.addColorStop(0,"rgba(0,0,0,0)");g.addColorStop(.22,"#000");g.addColorStop(.78,"#000");g.addColorStop(1,"rgba(0,0,0,0)")}
  ctx.fillStyle=g;ctx.fillRect(0,0,W,H);ctx.restore()}
var ready=true;   // the lines show from the first frame on every screen (phones draw them at 30 fps)
function loop(now){if(!ready){last=0;return}if(V&&live&&last&&now-last<30){requestAnimationFrame(loop);return}   // phones: 30 frames a second is plenty for thin lines
  var dt=Math.min(.07,(now-(last||now))/1000);last=now;if(live){draw(dt);if(!reduce)requestAnimationFrame(loop)}else last=0}
inkRGB();build();setTimeout(function(){R.classList.add("hi-done")},2300);
// faster while the box is under the cursor or being typed in
[form,document.getElementById("mg")].forEach(function(el){if(!el)return;el.addEventListener("pointerenter",function(){hot=true});el.addEventListener("pointerleave",function(){hot=document.activeElement===inp})});
inp.addEventListener("focus",function(){hot=true});inp.addEventListener("blur",function(){hot=form.matches(":hover")});
new MutationObserver(inkRGB).observe(R,{attributes:true,attributeFilter:["data-theme"]});
if("ResizeObserver" in window)new ResizeObserver(function(){var keep=S;build();S=keep;if(reduce)draw(0)}).observe(hero);else addEventListener("resize",build);
if("IntersectionObserver" in window)new IntersectionObserver(function(es){var was=live;live=es[0].isIntersecting&&!document.hidden;if(live&&!was&&!reduce)requestAnimationFrame(loop)}).observe(hero);
document.addEventListener("visibilitychange",function(){var was=live;live=!document.hidden;if(live&&!was&&!reduce)requestAnimationFrame(loop)});
if(reduce){draw(0);addEventListener("scroll",function(){draw(0)},{passive:true})}else if(ready)requestAnimationFrame(loop);else{var st=function(){setTimeout(function(){ready=true;if(live)requestAnimationFrame(loop)},1200)};if(document.readyState==="complete")st();else addEventListener("load",st)}})();

/* the blue reveal: scroll-linked, only transforms (see the .bz styles) */
(function(){var sec=document.getElementById("all"),bz=sec&&sec.querySelector(".bz");if(!bz||matchMedia("(prefers-reduced-motion: reduce)").matches)return;
  var a=bz.querySelector(".bz-a"),b=bz.querySelector(".bz-c"),box=bz.querySelector(".bz-s"),H=0,qd=0,last=-1;
  function measure(){H=box.offsetHeight||innerHeight}
  function sm(t){return t*t*(3-2*t)}
  function draw(){qd=0;var r=sec.getBoundingClientRect();if(r.bottom<0||r.top>innerHeight)return;
    // the wave's edge rises from the bottom of the screen, always below the top of the section (no hard line);
    // once the section reaches the top it keeps rising until the whole screen is blue
    var p=Math.max(0,Math.min(1,(innerHeight-r.top)/(innerHeight*1.1))),x=Math.max(0,Math.min(1,-r.top/(innerHeight*.45)));
    var k=sm(p)*.95+sm(x)*.35;if(k===last&&r.top<0)return;last=k;
    var off=Math.max(0,r.top),ya=H-k*H-off,yb=ya+(1-x)*H*.05;
    a.style.transform="translate3d(0,"+ya.toFixed(1)+"px,0) scale(3)";b.style.transform="translate3d(0,"+yb.toFixed(1)+"px,0)"}
  function q(){if(!qd){qd=1;requestAnimationFrame(draw)}}
  measure();draw();addEventListener("scroll",q,{passive:true});addEventListener("resize",function(){measure();last=-1;q()},{passive:true});
})();

/* monthly / yearly: the highlight slides, each price rolls digit by digit to the new one (as in the app), the line under it slides over */
(function(){var per=document.querySelector(".per");if(!per)return;var ind=per.querySelector(".per-ind"),calmQ=matchMedia("(prefers-reduced-motion: reduce)");
function place(inst){var on=per.querySelector('button[aria-pressed="true"]');if(!on||!ind||!on.offsetWidth)return;if(inst)ind.style.transition="none";
  ind.style.width=on.offsetWidth+"px";ind.style.transform="translateX("+on.offsetLeft+"px)";if(inst){void ind.offsetWidth;ind.style.transition=""}}
function odo(el,to,inst){to=String(to);var calm=inst||calmQ.matches,old=el.dataset.v||el.textContent||"";el.dataset.v=to;
  var oldD=old.replace(/[^0-9]/g,""),h="",di=0,nd=to.replace(/[^0-9]/g,"").length;
  for(var i=0;i<to.length;i++){var c=to.charAt(i);if(!/[0-9]/.test(c)){h+="<span class='od-s'>"+c+"</span>";continue}
    var t=+c,from=oldD.length?+(oldD.charAt(Math.max(0,oldD.length-nd+di))||0):t,strip="";for(var k=0;k<30;k++)strip+="<i>"+(k%10)+"</i>";
    h+="<span class='od-d' data-t='"+(t+20)+"' data-f='"+from+"' style='--di:"+di+"'><span class='od-r'>"+strip+"</span><span class='od-g'>"+c+"</span></span>";di++}
  el.innerHTML=h;el.classList.add("odo-on");el.setAttribute("aria-label",to);
  [].forEach.call(el.querySelectorAll(".od-d"),function(d){var r=d.firstChild;r.style.transition="none";r.style.transform="translateY("+(-(calm?+d.dataset.t:+d.dataset.f))+"em)"});
  if(calm)return;void el.offsetWidth;
  [].forEach.call(el.querySelectorAll(".od-d"),function(d){var r=d.firstChild;r.style.transition="";r.style.transform="translateY("+(-(+d.dataset.t))+"em)"})}
[].forEach.call(document.querySelectorAll(".plans .price span[data-m]"),function(el){odo(el,el.textContent.trim(),true)});
place(true);addEventListener("resize",function(){place(true)});addEventListener("load",function(){place(true)});
if("IntersectionObserver" in window)new IntersectionObserver(function(es){if(es[0].isIntersecting)place(true)}).observe(per);
per.addEventListener("click",function(e){var b=e.target.closest("button");if(!b||b.getAttribute("aria-pressed")==="true")return;var y=b.dataset.per==="y";
  per.classList.toggle("y",y);[].forEach.call(per.querySelectorAll("button"),function(x){x.setAttribute("aria-pressed",String(x===b))});place();
  [].forEach.call(document.querySelectorAll(".plans [data-m]"),function(el){var to=el.dataset[y?"y":"m"];
    if(el.matches(".price span")){odo(el,to);return}
    if(el.matches(".bill")){el.classList.remove("bl-in");el.classList.add("bl-out");clearTimeout(el._t);el._t=setTimeout(function(){el.innerHTML=to;el.classList.remove("bl-out");void el.offsetWidth;el.classList.add("bl-in")},170);return}
    el.innerHTML=to})})})();

(function(){var reduce=matchMedia("(prefers-reduced-motion: reduce)").matches;
/* rise-in for each block below the hero; items side by side come in one after another */
var rvs=document.querySelectorAll(".blk>.sub,.ex>div,.leads,.feat>div,.who,.cs,.per,.plan,.aff>div,.faq details");
if(reduce||!("IntersectionObserver" in window))[].forEach.call(rvs,function(el){el.classList.add("rv-in")});
else{var rio=new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting){e.target.classList.add("rv-in");rio.unobserve(e.target)}})},{rootMargin:"0px 0px -8% 0px",threshold:.08});
 [].forEach.call(rvs,function(el){var sib=[].filter.call(el.parentNode.children,function(c){return c.matches&&c.matches(".ex>div,.feat>div,.plan,.aff>div,.faq details")}),k=sib.indexOf(el);
   if(k>0)el.style.setProperty("--d",Math.min(k*.09,.45)+"s");el.classList.add("rv");rio.observe(el)})}
var leads=document.querySelector(".leads");if(leads){if(reduce||!("IntersectionObserver" in window))leads.classList.add("seen");else new IntersectionObserver(function(es,o){es.forEach(function(e){if(e.isIntersecting){leads.classList.add("seen");o.disconnect()}})},{threshold:.3}).observe(leads)}
var who=document.getElementById("whoPick");if(who){var out=document.getElementById("whoTxt"),bs=[].slice.call(who.querySelectorAll("button"));
 bs.forEach(function(b){b.addEventListener("click",function(){if(b.getAttribute("aria-selected")==="true")return;bs.forEach(function(x){x.setAttribute("aria-selected",String(x===b))});
   if(reduce){out.textContent=b.dataset.t;return}out.classList.add("sw");setTimeout(function(){out.textContent=b.dataset.t;out.classList.remove("sw")},220)})})}
})();

/* big headings: each line rises out of a mask as it scrolls in, same move and timing as the home page hero */
(function(){if(!document.documentElement.classList.contains("go")||!("IntersectionObserver" in window))return;
var hs=document.querySelectorAll("#how h2,#proof h2,#safe>h2,#cost>h2,#plans>h2,#partners h2,#faq h2,#bnT,#finT");
function split(h){[].slice.call(h.childNodes).forEach(function(n){if(n.nodeType!==3)return;var f=document.createDocumentFragment();
  n.textContent.split(/(\s+)/).forEach(function(w){if(!w)return;if(/^\s+$/.test(w)){f.appendChild(document.createTextNode(w));return}
    var o=document.createElement("span"),i=document.createElement("span");o.className="rw";i.textContent=w;o.appendChild(i);f.appendChild(o)});
  h.replaceChild(f,n)})}
function lines(h){var top=null,l=-1;[].forEach.call(h.querySelectorAll(".rw"),function(w){var t=w.offsetTop;if(top===null||t>top+4){l++;top=t}w.style.setProperty("--l",l)})}
var io=new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting){lines(e.target);e.target.classList.add("rl-in");io.unobserve(e.target)}})},{rootMargin:"0px 0px -8% 0px",threshold:.2});
[].forEach.call(hs,function(h){h.setAttribute("aria-label",h.textContent.replace(/\s+/g," ").trim());split(h);h.classList.add("rl");io.observe(h)})})();

/* Look inside: a clickable copy of the app. All sample data and made-up companies; nothing is saved or sent. */
(function(){var ap=document.getElementById("ap");if(!ap)return;
var $=function(s,r){return (r||ap).querySelector(s)},$$=function(s,r){return Array.prototype.slice.call((r||ap).querySelectorAll(s))};
var reduce=matchMedia("(prefers-reduced-motion: reduce)").matches;
var lg=function(k){return "<span class='ap-lg' aria-hidden='true'><svg viewBox='0 0 32 32'><use href='#m-"+k+"'/></svg></span>"};
var esc=function(s){return String(s).replace(/[&<>"']/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]})};
var tt;function toast(m){var t=$("#apToast");t.textContent=m;t.classList.add("on");clearTimeout(tt);tt=setTimeout(function(){t.classList.remove("on")},2400)}
function go(p){$$(".ap-t").forEach(function(b){var on=b.dataset.p===p;b.setAttribute("aria-selected",on?"true":"false");b.tabIndex=on?0:-1;if(on&&b.scrollIntoView&&innerWidth<=860){var n=b.parentNode;n.scrollTo({left:b.offsetLeft-n.clientWidth/2+b.clientWidth/2,behavior:reduce?"auto":"smooth"})}});
  $$(".ap-p").forEach(function(x){x.classList.toggle("on",x.dataset.p===p)});
  if(innerWidth<=600){var r=ap.getBoundingClientRect();if(r.top<0)ap.scrollIntoView({block:"start",behavior:reduce?"auto":"smooth"})}
  if(p==="leads")drawLeads();if(p==="review")drawRv();if(p==="replies")drawRp()}
$$(".ap-t").forEach(function(b,i,all){b.tabIndex=i?-1:0;b.addEventListener("click",function(){go(b.dataset.p)});
  b.addEventListener("keydown",function(e){var d=e.key==="ArrowRight"||e.key==="ArrowDown"?1:e.key==="ArrowLeft"||e.key==="ArrowUp"?-1:0;if(!d)return;e.preventDefault();var n=all[(i+d+all.length)%all.length];n.focus();go(n.dataset.p)})});
ap.addEventListener("click",function(e){var g=e.target.closest("[data-go]");if(g)go(g.dataset.go)});

/* sample leads */
var LEADS=[
  {k:"lumeno",n:"Lumeno",d:"Turns voice notes into tasks",who:"Maya, founder",s:"Replied"},
  {k:"tidewell",n:"Tidewell",d:"Keeps delivery vans on the road",who:"Jon, co-founder",s:"Sent"},
  {k:"orvia",n:"Orvia",d:"Booking software for small clinics",who:"Priya, head of growth",s:"Draft ready"},
  {k:"quillo",n:"Quillo",d:"Meeting notes that write themselves",who:"Leo, founder",s:"Draft ready"},
  {k:"brightdock",n:"Brightdock",d:"Test servers in one click",who:"Ana, CTO",s:"Draft ready"},
  {k:"fennic",n:"Fennic",d:"Invoices for freelancers",who:"Noor, founder",s:"Sent"}];
var FOUND={
  "Video and motion":[{k:"pebblo",n:"Pebblo",d:"Turns spreadsheets into dashboards",t:"Just launched"},{k:"kitewave",n:"Kitewave",d:"Surf forecasts for your phone",t:"Just launched"},{k:"mintcart",n:"Mintcart",d:"Checkout for small online shops",t:"Just raised"}],
  "Web design":[{k:"kitewave",n:"Kitewave",d:"Surf forecasts for your phone",t:"Just launched"},{k:"mintcart",n:"Mintcart",d:"Checkout for small online shops",t:"Hiring now"},{k:"pebblo",n:"Pebblo",d:"Turns spreadsheets into dashboards",t:"Just launched"}],
  "Branding":[{k:"mintcart",n:"Mintcart",d:"Checkout for small online shops",t:"Just raised"},{k:"pebblo",n:"Pebblo",d:"Turns spreadsheets into dashboards",t:"Just launched"},{k:"kitewave",n:"Kitewave",d:"Surf forecasts for your phone",t:"Just launched"}]};
var TOPICS=Object.keys(FOUND),ti=0,WHEN=["This week","Today","This month"],wi=0,added=false;
$("#apTopic").onclick=function(){ti=(ti+1)%TOPICS.length;$("b",this).textContent=TOPICS[ti]};
$("#apWhen").onclick=function(){wi=(wi+1)%WHEN.length;$("b",this).textContent=WHEN[wi]};
$("#apFind").onclick=function(){var fl=$("#apFl"),b=this;b.disabled=true;fl.innerHTML="<div class='ap-scan'></div><div class='ap-empty' style='min-height:240px'><p>Outreach AI is searching new launches…</p></div>";
  setTimeout(function(){b.disabled=false;var L=FOUND[TOPICS[ti]];added=false;
    fl.innerHTML="<div class='ap-c'>"+L.map(function(x,i){return "<div class='ap-row' style='--i:"+i+"'>"+lg(x.k)+"<div><b>"+esc(x.n)+"</b><p>"+esc(x.d)+"</p></div><span class='ap-chip bl'>"+esc(x.t)+"</span><span class='ap-ok'>Email found</span></div>"}).join("")+"</div>"+
    "<div class='ap-foot'><p>3 new startups, each with a business email.</p><button type='button' class='ap-b pri' id='apAdd'>Add 3 to leads</button></div>";
    $("#apAdd").onclick=function(){if(added)return;added=true;FOUND[TOPICS[ti]].forEach(function(x){if(!LEADS.some(function(l){return l.n===x.n}))LEADS.unshift({k:x.k,n:x.n,d:x.d,who:"Email found",s:"New"})});
      $("#apLdN").textContent=LEADS.length;this.textContent="Added";this.disabled=true;toast("Added to your leads. Drafts are being written.")}},reduce?100:1100)};

var CH={"Replied":"gr","Sent":"","Draft ready":"bl","New":""};
function drawLeads(){$("#apLeads").innerHTML=LEADS.map(function(x){var go=x.s==="Draft ready"?" data-go='review'":x.s==="Replied"?" data-go='replies'":"";
  return "<div class='ap-row'>"+lg(x.k)+"<div><b>"+esc(x.n)+"</b><p>"+esc(x.d)+" · "+esc(x.who)+"</p></div>"+(go?"<button type='button' class='ap-chip "+CH[x.s]+"'"+go+">"+x.s+"</button>":"<span class='ap-chip "+CH[x.s]+"'>"+x.s+"</span>")+"</div>"}).join("")}

/* review: three drafts waiting */
var RV=[
  {k:"orvia",n:"Orvia",who:"Priya, head of growth",s:"A 30-second film for Orvia",t:"Hi Priya, congrats on the launch. Booking software is hard to picture from a list of features. I make 30-second films that show a product working, so a clinic owner gets it before the first scroll. Worth a quick look?"},
  {k:"quillo",n:"Quillo",who:"Leo, founder",s:"Showing Quillo in 30 seconds",t:"Hi Leo, saw Quillo launched this week. Notes that write themselves is a great idea, and it's even better when people see it happen. I make short product films for launches like yours. Want to see an idea?"},
  {k:"brightdock",n:"Brightdock",who:"Ana, CTO",s:"A launch film for Brightdock",t:"Hi Ana, congrats on the launch. A test server in one click is easy to show and hard to explain. I make short films that show a product working, in your colours. Open to a quick idea?"}];
var ri=0,ok=0;
function drawRv(){var w=$("#apRv"),n=RV.length-ri;$("#apRvN").textContent=n;$("#apRvN").hidden=!n;
  if(!n){$("#apRvPos").textContent="";w.innerHTML="<div class='ap-c ap-empty'><div><b>All done</b><p>"+ok+" approved. They go out from your Gmail, a few an hour.</p><p style='margin-top:12px'><button type='button' class='ap-b' id='apRvAgain'>See the drafts again</button></p></div></div>";
    $("#apRvAgain").onclick=function(){ri=0;ok=0;drawRv()};return}
  var x=RV[ri];$("#apRvPos").textContent=(ri+1)+" of "+RV.length;
  w.innerHTML="<div class='ap-c ap-rv'><div class='ap-to'>"+lg(x.k)+"<div><b>To "+esc(x.n)+"</b><p>"+esc(x.who)+"</p></div></div><p class='ap-subj'>"+esc(x.s)+"</p><p class='ap-tx' id='apTx'>"+esc(x.t)+"</p>"+
    "<p class='ap-fu'><svg viewBox='0 0 24 24'><path d='M3 12a9 9 0 1 0 3-6.7L3 8'/><path d='M3 3v5h5'/></svg>2 follow-ups, in 3 and 7 days. They stop on a reply.</p>"+
    "<div class='ap-acts'><button type='button' class='ap-b' id='apEd'>Edit</button><button type='button' class='ap-b' id='apSk'>Skip</button><button type='button' class='ap-b pri' id='apOk'>Approve</button></div></div>";
  $("#apEd").onclick=function(){var t=$("#apTx"),on=t.getAttribute("contenteditable")==="true";t.setAttribute("contenteditable",on?"false":"true");this.textContent=on?"Edit":"Done";if(!on){t.focus();var r=document.createRange();r.selectNodeContents(t);r.collapse(false);var s=getSelection();s.removeAllRanges();s.addRange(r)}};
  var next=function(m){var c=$(".ap-rv");c.classList.add("out");if(m)toast(m);setTimeout(function(){ri++;drawRv()},reduce?0:300)};
  $("#apOk").onclick=function(){ok++;next("Approved. Sends from your Gmail at "+["09:12","09:34","09:58"][ri]+".")};
  $("#apSk").onclick=function(){next("Skipped. It won't be sent.")}}

/* replies */
var RP=[
  {k:"lumeno",n:"Lumeno",who:"Maya, founder",m:"Hi Sam, good timing. We want a launch video for our next update. Can you send a few examples and a price?",a:"Hi Maya, thanks for getting back to me. Here are three short films I made this year. For a 30-second film like these, most projects take two weeks. Would a 15-minute call on Thursday work?"},
  {k:"fennic",n:"Fennic",who:"Noor, founder",m:"Thanks, not right now. Maybe after our next release in March.",a:"Thanks Noor, that makes sense. I'll check back in March. Good luck with the release."}];
var pi=0;
function drawRp(){$("#apRpL").innerHTML=RP.map(function(x,i){return "<button type='button' aria-pressed='"+(i===pi)+"' data-i='"+i+"'>"+lg(x.k)+"<span><b>"+esc(x.n)+"</b><p>"+esc(x.m)+"</p></span></button>"}).join("");
  $$("#apRpL button").forEach(function(b){b.onclick=function(){pi=+b.dataset.i;drawRp()}});
  var x=RP[pi];$("#apRp").innerHTML="<div class='ap-to'>"+lg(x.k)+"<div><b>"+esc(x.n)+" replied</b><p>"+esc(x.who)+" · follow-ups stopped</p></div></div><div class='ap-msg'>"+esc(x.m)+"</div>"+
    "<span class='ap-lab'>Your answer, drafted</span><p class='ap-tx' style='margin-top:6px'>"+esc(x.a)+"</p><div class='ap-acts'><button type='button' class='ap-b pri' id='apSend'>Send</button></div>";
  $("#apSend").onclick=function(){toast("In the app, this sends from your Gmail.")}}
drawLeads();
})();

/* Start free popup: every plain sign-up button on this page opens the sign-up box; without JS they still go to the app. */
(function(){var d=document.getElementById("start");if(!d||!d.showModal)return;var last=null;
  function open(){if(d.open)return;last=document.activeElement;d.showModal();document.documentElement.classList.add("su-lock");var g=d.querySelector(".su-b");if(g&&matchMedia("(hover:hover)").matches)g.focus();else d.querySelector(".su-x").focus()}
  function shut(){if(d.open)d.close()}
  d.addEventListener("close",function(){document.documentElement.classList.remove("su-lock");if(location.hash==="#start")history.replaceState(null,"",location.pathname+location.search);if(last&&last.focus)last.focus()});
  d.addEventListener("click",function(e){if(e.target===d||e.target.closest("[data-su-close]"))shut()});
  document.addEventListener("click",function(e){var a=e.target.closest&&e.target.closest("a[href]");if(!a||d.contains(a)||e.metaKey||e.ctrlKey||e.shiftKey||e.button)return;
    var u;try{u=new URL(a.href)}catch(x){return}
    var su=u.host==="outreach.maded.studio"&&u.pathname==="/"&&u.searchParams.has("signup")&&!u.searchParams.has("site")&&!u.searchParams.has("demo");
    var li=u.host==="outreach.maded.studio"&&u.pathname==="/"&&!u.search&&!u.hash;
    if(li){e.preventDefault();mode("login");open();return}
    if(su||(u.host===location.host&&u.hash==="#start")){e.preventDefault();mode("signup");open()}});
  if(location.hash==="#start")open();
  addEventListener("hashchange",function(){if(location.hash==="#start")open()});
  // Log in / Create account inside the same panel. Google signs in or makes the account right here, then the app opens signed in.
  var T={signup:["Create your account","Create account"],login:["Welcome back","Log in"]};
  function mode(m){d.dataset.mode=m;document.getElementById("suT").textContent=T[m][0];var g=document.getElementById("suGo");if(g)g.textContent=T[m][1];
    var pw=document.getElementById("suPw");if(pw){pw.autocomplete=m==="login"?"current-password":"new-password";pw.placeholder=m==="login"?"Your password":"10+ characters"}
    var er=document.getElementById("suErr");if(er)er.textContent="";
    [].forEach.call(d.querySelectorAll("[data-su-show]"),function(x){x.hidden=x.getAttribute("data-su-show")!==m})}
  d.addEventListener("click",function(e){var a=e.target.closest&&e.target.closest("[data-su-mode]");if(!a)return;e.preventDefault();mode(a.getAttribute("data-su-mode"));var i=document.getElementById("suEmail");if(i&&matchMedia("(hover:hover)").matches)i.focus()});
  d.addEventListener("close",function(){mode("signup")});mode("signup");
  // the slider and the email field at the bottom open this panel too (email filled in), instead of leaving the page
  window.mgStart=function(email){var w=document.querySelectorAll(".mg-splash,.mg-wipe");[].forEach.call(w,function(n){n.remove()});mode("signup");
    var i=document.getElementById("suEmail");if(i&&email)i.value=email;open();if(i&&email&&matchMedia("(hover:hover)").matches)setTimeout(function(){var b=document.getElementById("suGo");if(b)b.focus()},60);return true}})();

/* Google sign-in right in the sign-up box: Google's own button, then the app signs the visitor in and opens straight away.
   Until the app answers (or if Google's script can't load), the plain "Continue with Google" link stays. ?app=dev tries it against the test copy. */
(function(){var d=document.getElementById("start"),box=document.getElementById("suG");if(!d||!box||!window.fetch)return;
  var APP=/[?&]app=dev\b/.test(location.search)?"https://dev--madedstudio-outreach.netlify.app":"https://outreach.maded.studio";
  var link=box.nextElementSibling,note=d.querySelector(".su-box > .m"),ref=(location.search.match(/[?&]ref=([a-z0-9]{5,8})\b/i)||[])[1]||"";
  var KEY="os_gcid:"+APP,cid=null,lib=false,started=false,ready=false,drawn=false,failed=false,fb=0;
  try{cid=localStorage.getItem(KEY)}catch(e){}
  function hint(h){var l=document.createElement("link");l.rel="preconnect";l.href=h;document.head.appendChild(l)}
  function init(){if(ready||!lib||!cid||!window.google||!google.accounts)return;
    google.accounts.id.initialize({client_id:cid,ux_mode:"popup",callback:signIn});ready=true;if(d.open)draw()}
  function giveUp(){failed=true;if(drawn)return;box.hidden=true;box.classList.remove("wait");link.hidden=false;if(note)note.hidden=false}
  function start(){if(started)return;started=true;hint(APP);hint("https://accounts.google.com");
    var s=document.createElement("script");s.src="https://accounts.google.com/gsi/client";s.async=true;
    s.onload=function(){lib=true;init()};s.onerror=giveUp;document.head.appendChild(s);
    fetch(APP+"/api/auth/landing",{credentials:"omit"}).then(function(r){return r.ok?r.json():null}).then(function(c){
      if(!c||!c.google_client_id){if(!cid)giveUp();return}
      if(c.google_client_id!==cid){try{localStorage.setItem(KEY,c.google_client_id)}catch(e){}if(!ready)cid=c.google_client_id}
      init()}).catch(function(){if(!cid)giveUp()})}
  // the plain "Continue with Google" button stays on screen and works at once; Google's own button takes its place
  // only once it has fully drawn, so there is never an empty or loading box
  function show(){}
  function swap(){if(failed)return;box.classList.remove("pend");link.hidden=true;if(note)note.hidden=true}
  function draw(){if(drawn||!ready||failed)return;drawn=true;box.hidden=false;box.classList.add("pend");
    var dark=document.documentElement.getAttribute("data-theme")==="dark",w=Math.min(400,Math.max(200,box.clientWidth||320));
    new MutationObserver(function(m,o){var f=box.querySelector("iframe");if(!f)return;o.disconnect();
      f.addEventListener("load",function(){setTimeout(swap,150)})}).observe(box,{childList:true,subtree:true});
    google.accounts.id.renderButton(box,{theme:dark?"filled_black":"outline",size:"large",shape:"pill",text:"continue_with",width:w,logo_alignment:"center"})}
  function signIn(r){if(!r||!r.credential)return;var b=d.querySelector(".su-box");b.classList.add("busy");
    if(!b.querySelector(".su-wait")){var w=document.createElement("div");w.className="su-wait";w.setAttribute("role","status");w.innerHTML="<i aria-hidden='true'></i><span>Signing you in…</span>";b.appendChild(w)}
    var f=document.createElement("form");f.method="POST";f.action=APP+"/api/auth/google/landing";f.hidden=true;
    [["credential",r.credential],["ref",ref.toLowerCase()]].forEach(function(p){var i=document.createElement("input");i.type="hidden";i.name=p[0];i.value=p[1];f.appendChild(i)});
    document.body.appendChild(f);requestAnimationFrame(function(){requestAnimationFrame(function(){f.submit()})})}
  addEventListener("pageshow",function(e){var b=d.querySelector(".su-box");if(!b)return;b.classList.remove("busy");var w=b.querySelector(".su-wait");if(w)w.remove()});
  new MutationObserver(function(){if(d.open){start();if(ready)draw();else show()}}).observe(d,{attributes:true,attributeFilter:["open"]});
  ["pointerover","touchstart","focusin"].forEach(function(t){document.addEventListener(t,function h(e){var a=e.target.closest&&e.target.closest('a[href^="https://outreach.maded.studio"],a[href="#start"]');if(a){start();document.removeEventListener(t,h,true)}},{capture:true,passive:true})});
  function idle(){(window.requestIdleCallback||setTimeout)(start,{timeout:2500})}
  if(d.open)start();else if(document.readyState==="complete")setTimeout(idle,800);else addEventListener("load",function(){setTimeout(idle,800)})})();

/* The panel's email form. With the app's password sign-in available: Create account or Log in right here with
   email and password (a plain form post, so the app sets its own sign-in cookie), then the app opens signed in.
   Without it: the email is handed to the app's sign-in page (after #, so it never reaches a server log). */
(function(){var f=document.getElementById("suForm");if(!f)return;var i=document.getElementById("suEmail"),pw=document.getElementById("suPw"),er=document.getElementById("suErr"),dlg=document.getElementById("start");
  var APP=/[?&]app=dev\b/.test(location.search)?"https://dev--madedstudio-outreach.netlify.app":"https://outreach.maded.studio";
  var ref=(location.search.match(/[?&]ref=([a-z0-9]{5,8})\b/i)||[])[1]||"",PWOK=false;
  function ready(){PWOK=true;document.getElementById("suPwW").hidden=false;var m=dlg&&dlg.querySelector(".su-box > .m");if(m)m.hidden=true}
  if(window.fetch)fetch(APP+"/api/auth/landing",{credentials:"omit"}).then(function(r){return r.ok?r.json():null}).then(function(c){if(c&&c.email_landing)ready()}).catch(function(){});
  var eye=document.getElementById("suEye");if(eye)eye.onclick=function(){var on=pw.type==="password";pw.type=on?"text":"password";eye.setAttribute("aria-label",on?"Hide password":"Show password");eye.classList.toggle("on",on)};
  function bad(el,m){el.classList.add("bad");er.textContent=m;el.focus()}
  f.addEventListener("submit",function(e){e.preventDefault();var v=i.value.trim(),login=dlg&&dlg.dataset.mode==="login";
    if(!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(v))return bad(i,v?"Use the whole address, like you@gmail.com.":"Enter your email address.");
    if(!PWOK){var q=[];if(!login)q.push("signup");if(ref)q.push("ref="+ref.toLowerCase());location.href=APP+"/"+(q.length?"?"+q.join("&"):"")+"#su="+encodeURIComponent(v);return}
    var p=pw.value;if(!p)return bad(pw,login?"Enter your password.":"Choose a password.");
    if(!login&&p.length<10)return bad(pw,"Use at least 10 characters.");
    var b=document.getElementById("suGo");b.disabled=true;b.textContent=login?"Logging in…":"Creating your account…";
    var form=document.createElement("form");form.method="POST";form.action=APP+"/api/auth/email/landing";form.hidden=true;
    [["mode",login?"login":"signup"],["email",v],["password",p],["ref",ref.toLowerCase()]].forEach(function(x){var n=document.createElement("input");n.type="hidden";n.name=x[0];n.value=x[1];form.appendChild(n)});
    document.body.appendChild(form);form.submit()});
  [i,pw].forEach(function(x){if(x)x.addEventListener("input",function(){x.classList.remove("bad");er.textContent=""})});
  addEventListener("pageshow",function(){var b=document.getElementById("suGo");if(b){b.disabled=false;b.textContent=dlg&&dlg.dataset.mode==="login"?"Log in":"Create account"}})})();

/* cost slider: drag how many emails a month; the cheapest plan that covers it, the price per email (plan price split over the emails sent),
   and a reply estimate. Follows the Monthly / Yearly switch in the plans below. */
(function(){var r=document.getElementById("csRange");if(!r)return;
var $=function(id){return document.getElementById(id)},reduce=matchMedia("(prefers-reduced-motion: reduce)").matches,shown=0.06,anim=0;
function yearly(){var p=document.querySelector(".per");return !!(p&&p.classList.contains("y"))}
function emails(v){var t=v/1000,n=100*Math.pow(30,t);return n<1000?Math.round(n/50)*50:Math.round(n/100)*100}
function money(x){if(x<=0)return "$0";var d=x>=.1?2:x>=.01?3:4,t=x.toFixed(d);while(/\.\d\d+0$/.test(t))t=t.slice(0,-1);return "$"+t}
function whole(x){return "$"+(x%1?x.toFixed(2):x.toFixed(0))}
function tween(to){cancelAnimationFrame(anim);var pE=$("csPrice");if(reduce){shown=to;pE.textContent=money(to);return}
  var from=shown,t0=performance.now();(function f(now){var k=Math.min(1,(now-t0)/380),e=1-Math.pow(1-k,3);shown=from+(to-from)*e;pE.textContent=money(k<1?shown:to);if(k<1)anim=requestAnimationFrame(f)})(t0)}
var ticks=document.querySelectorAll(".cs-ticks span");
function up(){var v=+r.value,n=Math.max(100,Math.min(3000,emails(v))),y=yearly();
  var plan=n<=100?["Free",0,100]:n<=1000?["Pro",y?4.5:9,1000]:["Max",y?9.5:19,3000],per=plan[1]/n;
  r.style.setProperty("--k",v/1000);
  $("csN").innerHTML=n.toLocaleString("en-US")+"<small>emails</small>";$("csPrice").textContent=money(per);
  var lo=Math.max(1,Math.round(n*.01)),hi=Math.max(lo+1,Math.round(n*.03));$("csRep").textContent=lo+" to "+hi;
  $("csPer").textContent=plan[1]?(per<.01?"per email, under 1 cent":"per email"):"per email, free";
  [].forEach.call(ticks,function(t){t.classList.toggle("on",+t.textContent.replace(",","")===plan[2])});
  r.setAttribute("aria-valuetext",n+" emails a month, "+plan[0]+" plan, "+money(per)+" per email")}
r.addEventListener("input",up);
var per=document.querySelector(".per");if(per)per.addEventListener("click",function(){setTimeout(up,0)});
up()})();

/* one brand style: glass cards rise out of a blur in turn, lift with a light that follows the pointer; questions open smoothly */
(function(){var R=document.documentElement,reduce=matchMedia("(prefers-reduced-motion: reduce)").matches;
var cards=[].slice.call(document.querySelectorAll(".bn-c,.plan,.faq details,.fc,.win"));
cards.forEach(function(c){c.classList.add("gc");var l=document.createElement("i");l.className="gc-l";l.setAttribute("aria-hidden","true");c.insertBefore(l,c.firstChild);
  var sib=[].filter.call(c.parentNode.children,function(x){return x.matches(".bn-c,.plan,.faq details,.fc,.win")});c.style.setProperty("--gi",Math.min(sib.indexOf(c),6));
  c.addEventListener("pointermove",function(e){var r=c.getBoundingClientRect();c.style.setProperty("--mx",(e.clientX-r.left)+"px");c.style.setProperty("--my",(e.clientY-r.top)+"px")})});
function show(c){if(c.classList.contains("gc-in"))return;c.classList.add("gc-in");setTimeout(function(){c.classList.add("gc-done")},1200)}
if(reduce||!("IntersectionObserver" in window)){cards.forEach(show)}else{var io=new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting){show(e.target);io.unobserve(e.target)}})},{rootMargin:"0px 0px -8% 0px",threshold:.08});cards.forEach(function(c){io.observe(c)})}
setTimeout(function(){cards.forEach(function(c){var r=c.getBoundingClientRect();if(r.bottom<0)show(c)})},400);
if(!reduce&&Element.prototype.animate)document.querySelectorAll(".faq details").forEach(function(d){d.addEventListener("toggle",function(){if(!d.open)return;var p=d.querySelector("p");if(p)p.animate([{opacity:0,transform:"translateY(-8px)",filter:"blur(6px)"},{opacity:1,transform:"none",filter:"none"}],{duration:500,easing:"cubic-bezier(.22,1,.36,1)"})})});
})();

/* panels play only while on screen */
(function(){var a=document.getElementById("all");if(!a)return;if(!window.IntersectionObserver){a.classList.add("play");return}
  new IntersectionObserver(function(es){a.classList.toggle("play",es[es.length-1].isIntersecting)},{rootMargin:"80px 0px"}).observe(a)})();

/* common questions: one open at a time, like the home page */
(function(){var qs=[].slice.call(document.querySelectorAll("#faq .qa"));qs.forEach(function(q){var b=q.querySelector("button");b.addEventListener("click",function(){var open=!q.classList.contains("open");
  qs.forEach(function(x){x.classList.remove("open");x.querySelector("button").setAttribute("aria-expanded","false")});
  if(open){q.classList.add("open");b.setAttribute("aria-expanded","true")}})})})();

/* phones: animations pause while their section is off screen */
(function(){if(!matchMedia("(max-width:760px)").matches||!("IntersectionObserver" in window))return;
  var io=new IntersectionObserver(function(es){es.forEach(function(e){e.target.classList.toggle("zz",!e.isIntersecting)})},{rootMargin:"200px 0px"});
  [].forEach.call(document.querySelectorAll("main section, footer"),function(el){io.observe(el)})})();

/* sections rise in when they reach the screen */
(function(){var els=[].slice.call(document.querySelectorAll(".sx"));
if(matchMedia("(prefers-reduced-motion: reduce)").matches||!("IntersectionObserver" in window)){els.forEach(function(e){e.classList.add("seen")});return}
var io=new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting){e.target.classList.add("seen");io.unobserve(e.target)}})},{rootMargin:"0px 0px -10% 0px",threshold:.08});els.forEach(function(e){io.observe(e)})})();
