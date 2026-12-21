/* Start free press effect: see press.css. The link opens once the effect ends (about 1.6 s). */
(function(){
  var rm=window.matchMedia&&matchMedia("(prefers-reduced-motion: reduce)").matches;
  function reset(){[].forEach.call(document.querySelectorAll(".px-go"),function(a){a.classList.remove("px-run","px-done","px-out");a.style.width="";var b=a.querySelector(".px-b");if(b)b.style.width=""});
    [].forEach.call(document.querySelectorAll(".px-lens"),function(l){l.remove()})}
  addEventListener("pageshow",reset);
  document.addEventListener("click",function(e){var a=e.target.closest&&e.target.closest("a.px-go");if(!a||rm||e.metaKey||e.ctrlKey||e.shiftKey||a.target==="_blank")return;
    e.preventDefault();if(a.classList.contains("px-run"))return;
    var b=a.querySelector(".px-b"),k=a.querySelector(".px-k");
    if(!a.querySelector(".px-l"))a.insertAdjacentHTML("afterbegin","<span class='px-l' aria-live='polite'>Opening</span>");
    if(!k.querySelector(".px-sp"))k.insertAdjacentHTML("beforeend","<i class='px-sp' aria-hidden='true'></i><svg class='px-ok' viewBox='0 0 24 24' aria-hidden='true'><path d='M5 12.5l4.5 4.5L19 7.5'/></svg>");
    a.style.width=a.offsetWidth+"px";b.style.width=b.offsetWidth+"px";void b.offsetWidth;
    a.classList.add("px-run");b.style.width=k.offsetWidth+12+"px";
    setTimeout(function(){a.classList.add("px-done")},850);
    setTimeout(function(){a.classList.add("px-out");
      var r=k.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2,far=Math.hypot(Math.max(x,innerWidth-x),Math.max(y,innerHeight-y));
      var l=document.createElement("div");l.className="px-lens";l.style.left=x+"px";l.style.top=y+"px";l.style.setProperty("--px-s",String(Math.ceil(far*2/40)+2));document.body.appendChild(l);
      void l.offsetWidth;l.classList.add("on")},1300);
    setTimeout(function(){location.href=a.href},1900)});
})();
