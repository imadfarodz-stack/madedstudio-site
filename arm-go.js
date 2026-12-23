// The way between the landing page (/arm) and the studio (/arm-studio). Going in, an orange panel sweeps over the
// landing page from left to right and leaves the studio behind it; going back it sweeps from right to left and fades. Loaded in the head of arm.html,
// arm-studio.html and private/arm.html, because both pages must ask for it before they are drawn.
// Browsers without cross-page view transitions, and people who want less motion, simply change page.
(function(){
  var css=document.createElement('style');
  css.textContent=
    '@media (prefers-reduced-motion:no-preference){@view-transition{navigation:auto}}'+
    '::view-transition-group(root),::view-transition-image-pair(root),::view-transition-new(root){animation:none}'+
    '::view-transition-old(root),::view-transition-new(root){mix-blend-mode:normal}'+
    // the old page stays under the panel until it is covered, then it is gone
    '::view-transition-old(root){z-index:1;animation:arm-old 1s linear both}'+
    '@keyframes arm-old{0%,49.9%{opacity:1}50%,to{opacity:0}}'+
    '::view-transition-group(arm-panel){animation:none;z-index:9}'+
    '::view-transition-new(arm-panel){animation:arm-in 1s both}'+
    'html:active-view-transition-type(arm-out)::view-transition-new(arm-panel){animation-name:arm-out}'+
    '@keyframes arm-in{0%{transform:translateX(-101%);animation-timing-function:cubic-bezier(.65,0,.2,1)}46%,54%{transform:none;animation-timing-function:cubic-bezier(.7,0,.25,1)}to{transform:translateX(101%)}}'+
    '@keyframes arm-out{0%{transform:translateX(101%);animation-timing-function:cubic-bezier(.65,0,.2,1)}46%,54%{transform:none;opacity:1;animation-timing-function:cubic-bezier(.7,0,.25,1)}to{transform:translateX(-101%);opacity:0}}';
  document.head.appendChild(css);

  function page(u){var p=u?new URL(u).pathname.replace(/\.html$/,''):'';return p==='/arm'?'out':p==='/arm-studio'?'in':''}
  function way(from,to){from=page(from);to=page(to);return from&&to&&from!==to?to:''}

  // the login page waits for this before it puts the opened studio in its place, which would cut the slide short
  var done;window.armGo=new Promise(function(r){done=r});
  var a=window.navigation&&navigation.activation;
  if(window.PageRevealEvent&&a&&a.from&&way(a.from.url,location.href)&&!document.hidden)setTimeout(done,2200);else done();

  addEventListener('pageswap',function(e){
    if(e.viewTransition&&!(e.activation&&way(location.href,e.activation.entry.url)))e.viewTransition.skipTransition();
  });
  addEventListener('pagereveal',function(e){
    var t=e.viewTransition;if(!t)return done();
    var a=navigation.activation,w=a&&a.from?way(a.from.url,location.href):'';
    if(!w){t.skipTransition();return done()}
    t.types.add('arm-'+w);
    var p=document.createElement('div');p.style.cssText='position:fixed;inset:0;z-index:2147483647;background:#ff5a14;pointer-events:none;view-transition-name:arm-panel';
    document.documentElement.appendChild(p);
    function end(){p.remove();done()}
    t.finished.then(end,end);
  });
})();
