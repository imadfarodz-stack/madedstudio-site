/* Parts copied from home-classic.html (video window, questions, brief, package request, booking, rolling prices). Change them there and here. */
(function(){
"use strict";
var d=document,R=d.documentElement,$=function(s,c){return (c||d).querySelector(s)},$$=function(s,c){return [].slice.call((c||d).querySelectorAll(s))};
var RM=matchMedia("(prefers-reduced-motion: reduce)").matches,FINE=matchMedia("(hover: hover) and (pointer: fine)").matches,WA="213556622466";
window.NX=window.NX||{cal:"madeffect/30min"};window.dataLayer=window.dataLayer||[];
function track(n,x){try{window.dataLayer.push(Object.assign({event:n},x||{}));if(window.gtag)gtag("event",n,x||{})}catch(e){}}
window.nxTrack=track;function menu(){}
/* ---------- video modal ---------- */
var vM=$("#vModal"),vEl=$("#vEl"),lastFocus=null;
function openModal(m){lastFocus=d.activeElement;m.classList.add("open");R.classList.add("modal-on");d.body.style.overflow="hidden";setTimeout(function(){var f=m.querySelector(".vclose")||m.querySelector("[data-close]");if(f)f.focus({preventScroll:true})},60)}
function closeModal(m){m.classList.remove("open");R.classList.remove("modal-on");d.body.style.overflow="";if(m===vM){vEl.pause();setTimeout(function(){if(!vM.classList.contains("open"))vEl.removeAttribute("src"),vEl.load()},400)}if(lastFocus)lastFocus.focus()}
function openVideo(p){
  var list=["videos/full/"+p.vid.split("/").pop(),p.vid],k=0;
  $("#vTitle").textContent=p.full;$("#vYt").href=p.yt||"#";$("#vYt").hidden=!p.yt;$("#vFbLink").href=p.yt||"#";$("#vFbLink").hidden=!p.yt;$("#vFb p").textContent=p.yt?"This video isn’t available here yet.":"This video is coming soon.";$("#vFb").classList.remove("on");vEl.classList.remove("gone");
  vEl.onerror=function(){k++;if(k<list.length){vEl.src=list[k];vEl.play().catch(function(){})}else{$("#vFb").classList.add("on");vEl.classList.add("gone")}};
  vEl.src=list[0];vEl.muted=false;openModal(vM);vEl.play().catch(function(){});
  track("video_open",{video:p.full});
}
$$(".modal").forEach(function(m){m.addEventListener("click",function(e){if(e.target===m||e.target.closest("[data-close]"))closeModal(m)})});
addEventListener("keydown",function(e){if(e.key!=="Escape")return;var m=$(".modal.open");if(m)closeModal(m);else if(R.classList.contains("menu-open"))menu(false)});
window.openVideo=openVideo;

/* ---------- FAQ ---------- */
$$(".qa button").forEach(function(b){b.addEventListener("click",function(){var q=b.parentElement,open=!q.classList.contains("open");
  $$(".qa").forEach(function(x){x.classList.remove("open");x.querySelector("button").setAttribute("aria-expanded","false")});
  if(open){q.classList.add("open");b.setAttribute("aria-expanded","true")}})});

/* ---------- shared send helpers ---------- */
function markBad(el){el.classList.add("bad");el.addEventListener("input",function(){el.classList.remove("bad")},{once:true})}
function waOpen(text){var a=d.createElement("a");a.href="https://wa.me/"+WA+"?text="+encodeURIComponent(text);a.target="_blank";a.rel="noopener";d.body.appendChild(a);a.click();a.remove()}
function busy(btn,on){var s=btn.querySelector("span");if(on){btn.dataset.l=s.textContent;s.textContent="Sending…";btn.classList.add("loading")}else{s.textContent=btn.dataset.l||s.textContent;btn.classList.remove("loading")}}
function mailOk(){return typeof window.mdSendEmail==="function"}

/* ---------- brief form ---------- */
var bf=$("#briefForm");
bf.addEventListener("submit",function(e){
  e.preventDefault();var via=(e.submitter&&e.submitter.value)||"email",err=$("#briefErr");err.hidden=true;
  var name=$("#fName"),con=$("#fContact"),desc=$("#fDesc"),bad=[name,con,desc].filter(function(x){return !x.value.trim()});
  var bud=bf.querySelector('input[name="budget"]:checked');
  bad.forEach(markBad);
  if(!bud){$("#budget").classList.add("bad");var h=$("#budgetHint");h.classList.add("bad");h.textContent="Choose a budget range, or “Let’s discuss it”."}
  if(bad.length||!bud){(bad[0]||$("#budget")).scrollIntoView({behavior:RM?"auto":"smooth",block:"center"});if(bad[0])bad[0].focus({preventScroll:true});return}
  var svc=$$('input[name="svc"]:checked',bf).map(function(x){return x.value}).join(", ")||"Not specified";
  var F={Name:name.value.trim(),Contact:con.value.trim(),Services:svc,Budget:bud.value,Length:$("#fLen").value.trim()||"Not specified",Deadline:$("#fDue").value||"Flexible",Description:desc.value.trim()};
  if(via==="whatsapp"){waOpen("*New project brief*\n*Name:* "+F.Name+"\n*Contact:* "+F.Contact+"\n*Services:* "+F.Services+"\n*Budget:* "+F.Budget+"\n*Length:* "+F.Length+"\n*Deadline:* "+F.Deadline+"\n\n*Description:* "+F.Description);track("brief_whatsapp");return}
  var subject="New project brief from "+F.Name+" ("+F.Budget+")",btn=e.submitter||bf.querySelector(".btn-blue");
  if(!mailOk()){err.innerHTML='Email sending isn’t loaded. <a href="mailto:help@maded.studio">Email us directly</a> or use WhatsApp.';err.hidden=false;return}
  busy(btn,true);
  window.mdSendEmail(F,subject).then(function(){bf.hidden=true;var dn=$("#briefDone");dn.hidden=false;$("#briefDoneP").textContent="It’s in our inbox. We’ll reply to "+F.Contact+" within 2 hours.";dn.scrollIntoView({behavior:RM?"auto":"smooth",block:"center"});track("brief_email")})
  .catch(function(){err.innerHTML='Your brief didn’t send. <a href="'+window.mdMailto(F,subject)+'">Open it in your email app</a> or send it on WhatsApp.';err.hidden=false})
  .finally(function(){busy(btn,false)});
});
$("#budget").addEventListener("change",function(){this.classList.remove("bad");var h=$("#budgetHint");h.classList.remove("bad");h.textContent="Not sure yet? Choose “Let’s discuss it”."});
$("#briefAgain").addEventListener("click",function(){bf.reset();bf.hidden=false;$("#briefDone").hidden=true;$("#fName").focus()});

/* ---------- package modal ---------- */
var PK={Starter:"$300",Launch:"$800",Retainer:"$1,500/mo"},pM=$("#pModal"),pBox=$("#pBox"),pf=$("#pForm"),pack="Launch";
function setPack(n){pack=n;$$('input[name="pack"]',pf).forEach(function(r){r.checked=r.value===n});$("#pTitle").textContent="Start with "+n;$("#pSub").textContent=PK[n]+(n==="Retainer"?". Billed monthly.":" starting price. The final quote depends on length, 3D and sound.")}
$$("[data-pack]").forEach(function(b){b.addEventListener("click",function(){pBox.classList.remove("sent");$("#pErr").hidden=true;setPack(b.dataset.pack);openModal(pM);setTimeout(function(){if(FINE)$("#pName").focus()},120);track("pack_open",{pack:b.dataset.pack})})});
$("#pPacks").addEventListener("change",function(e){setPack(e.target.value)});
pf.addEventListener("submit",function(e){
  e.preventDefault();var via=(e.submitter&&e.submitter.value)||"email",err=$("#pErr");err.hidden=true;
  var bad=[$("#pName"),$("#pContact"),$("#pDesc")].filter(function(x){return !x.value.trim()});bad.forEach(markBad);if(bad.length){bad[0].focus();return}
  var F={Package:pack+" ("+PK[pack]+")",Name:$("#pName").value.trim(),Contact:$("#pContact").value.trim(),Deadline:$("#pDue").value||"Flexible",Brief:$("#pDesc").value.trim()};
  var subject="Package request: "+pack+" from "+F.Name;
  if(via==="whatsapp"){waOpen("New project request\nPackage: "+F.Package+"\nName: "+F.Name+"\nContact: "+F.Contact+"\nDeadline: "+F.Deadline+"\nBrief: "+F.Brief);
    $("#pDoneT").textContent="WhatsApp is open";$("#pDoneP").textContent="Press send in WhatsApp and we’ll reply within 2 hours.";pBox.classList.add("sent");pf.reset();track("pack_whatsapp",{pack:pack});return}
  if(!mailOk()){err.innerHTML='Email sending isn’t loaded. <a href="mailto:help@maded.studio">Email us directly</a>.';err.hidden=false;return}
  var btn=e.submitter||pf.querySelector(".btn-blue");busy(btn,true);
  window.mdSendEmail(F,subject).then(function(){$("#pDoneT").textContent="Request sent";$("#pDoneP").textContent="It’s in our inbox. We’ll reply to "+F.Contact+" within 2 hours.";pBox.classList.add("sent");pf.reset();track("pack_email",{pack:pack})})
  .catch(function(){err.innerHTML='Your request didn’t send. <a href="'+window.mdMailto(F,subject)+'">Open it in your email app</a> or use WhatsApp.';err.hidden=false})
  .finally(function(){busy(btn,false)});
});

/* ---------- Cal.com (lazy) ---------- */
(function(){var link=(window.NX.cal||"").replace(/^https?:\/\/(app\.)?cal\.com\//,"");if(!link)return;var card=$("#book-card");
  function th(){return R.dataset.theme==="dark"?"dark":"light"}
  function boot(){
    (function(C,A,L){var p=function(a,ar){a.q.push(ar)},dd=C.document;C.Cal=C.Cal||function(){var cal=C.Cal,ar=arguments;if(!cal.loaded){cal.ns={};cal.q=cal.q||[];dd.head.appendChild(dd.createElement("script")).src=A;cal.loaded=true}if(ar[0]===L){var api=function(){p(api,arguments)},ns=ar[1];api.q=api.q||[];if(typeof ns==="string"){cal.ns[ns]=cal.ns[ns]||api;p(cal.ns[ns],ar);p(cal,["initNamespace",ns])}else p(cal,ar);return}p(cal,ar)}})(window,"https://app.cal.com/embed/embed.js","init");
    Cal("init",{origin:"https://app.cal.com"});
    Cal("inline",{elementOrSelector:"#cal-inline",calLink:link,layout:"month_view",config:{layout:"month_view",theme:th()}});
    Cal("ui",{theme:th(),layout:"month_view",hideEventTypeDetails:true,cssVarsPerTheme:{light:{"cal-brand":"#0a84ff","cal-brand-text":"#ffffff","cal-bg":"#ffffff","cal-bg-emphasis":"#eaf3ff","cal-border-booker":"transparent","cal-text-emphasis":"#000000"},dark:{"cal-brand":"#0a84ff","cal-brand-text":"#ffffff","cal-bg":"#16161b","cal-bg-emphasis":"#1b2a40","cal-border-subtle":"rgba(255,255,255,0.08)","cal-border-booker":"transparent","cal-text-emphasis":"#ffffff"}}});
    Cal("on",{action:"linkReady",callback:function(){card.classList.add("ready")}});setTimeout(function(){card.classList.add("ready")},9000);
    new MutationObserver(function(){Cal("ui",{theme:th(),hideEventTypeDetails:true})}).observe(R,{attributes:true,attributeFilter:["data-theme"]});
  }
  if(!("IntersectionObserver" in window)){boot();return}
  var io=new IntersectionObserver(function(es){if(es[0].isIntersecting){io.disconnect();boot()}},{rootMargin:"600px 0px"});io.observe(card);
})();

})();
(function(){var reduce=matchMedia("(prefers-reduced-motion: reduce)").matches;
function roll(el,txt){el.textContent="";var box=document.createElement("span");box.className="rl";box.setAttribute("aria-label",txt);var reels=[];
  txt.split("").forEach(function(ch){if(/\d/.test(ch)){var rd=document.createElement("span");rd.className="rd";rd.setAttribute("aria-hidden","true");var col=document.createElement("span");for(var r=0;r<3;r++)for(var d=0;d<10;d++){var c=document.createElement("span");c.textContent=d;col.appendChild(c)}rd.appendChild(col);box.appendChild(rd);reels.push([col,+ch])}else{var s=document.createElement("span");s.setAttribute("aria-hidden","true");s.textContent=ch;box.appendChild(s)}});
  el.appendChild(box);reels.forEach(function(x){var m=document.createElement("span");m.style.cssText="position:absolute;visibility:hidden;letter-spacing:0";m.textContent=x[1];box.appendChild(m);x[0].parentNode.style.width=m.getBoundingClientRect().width+"px";m.remove()});reels.forEach(function(x){x[0].style.transition="none";x[0].style.transform=reduce?"translateY(-"+((20+x[1])*1.2)+"em)":"translateY(0)";if(!reduce)x[0].style.filter="blur(2px)"});if(reduce)return;void el.offsetWidth;
  reels.forEach(function(x,i){x[0].style.transition="";x[0].style.transitionDelay=(i*.07)+"s";x[0].style.transform="translateY(-"+((20+x[1])*1.2)+"em)";x[0].style.filter="blur(0)"})}
if(!("IntersectionObserver" in window))return;var io=new IntersectionObserver(function(es){es.forEach(function(x){if(x.isIntersecting){roll(x.target,x.target.dataset.roll);io.unobserve(x.target)}})},{threshold:.6});
[].forEach.call(document.querySelectorAll("[data-roll]"),function(e){io.observe(e)})})();
