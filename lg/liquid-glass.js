/* Liquid glass action button: on press the droplet melts into the body, then the link opens. */
(function(){
  var rm=window.matchMedia&&matchMedia("(prefers-reduced-motion: reduce)").matches;
  document.addEventListener("click",function(e){var a=e.target.closest&&e.target.closest("a.lg-act");if(!a||rm||e.metaKey||e.ctrlKey||e.shiftKey||a.target==="_blank")return;
    if(a.classList.contains("lg-go"))return;e.preventDefault();
    if(!a.querySelector(".lg-in")){var b=a.querySelector(".lg-body");if(b)b.insertAdjacentHTML("beforeend","<span class='lg-in' aria-hidden='true'><svg viewBox='0 0 24 24'><path d='M5 12h14M13 6l6 6-6 6'/></svg></span>")}
    void a.offsetWidth;a.classList.add("lg-go");setTimeout(function(){location.href=a.href},480);
    setTimeout(function(){a.classList.remove("lg-go")},1600)});
})();
