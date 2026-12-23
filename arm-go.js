// The way between the landing page (/arm) and the studio (/arm-studio). Going in, the studio slides over the
// landing page from left to right; going back it slides off to the left and fades. Loaded in the head of arm.html,
// arm-studio.html and private/arm.html, because both pages must ask for it before they are drawn.
// Browsers without cross-page view transitions, and people who want less motion, simply change page.
(function(){
  var css=document.createElement('style');
  css.textContent=
    '@media (prefers-reduced-motion:no-preference){@view-transition{navigation:auto}}'+
    '::view-transition{background:#000}'+
    '::view-transition-group(root),::view-transition-old(root),::view-transition-new(root){animation-duration:.62s;animation-timing-function:cubic-bezier(.7,0,.16,1);animation-fill-mode:both}'+
    '::view-transition-old(root),::view-transition-new(root){mix-blend-mode:normal}'+
    'html:active-view-transition-type(arm-in)::view-transition-new(root){animation-name:arm-on}'+
    'html:active-view-transition-type(arm-in)::view-transition-old(root){animation-name:arm-under}'+
    'html:active-view-transition-type(arm-out)::view-transition-old(root){z-index:1;animation-name:arm-off}'+
    'html:active-view-transition-type(arm-out)::view-transition-new(root){animation-name:arm-back}'+
    '@keyframes arm-on{from{transform:translateX(-100%)}}'+
    '@keyframes arm-under{to{transform:translateX(24%)}}'+
    '@keyframes arm-off{45%{opacity:1}to{transform:translateX(-100%);opacity:0}}'+
    '@keyframes arm-back{from{transform:translateX(24%)}}';
  document.head.appendChild(css);

  function page(u){var p=u?new URL(u).pathname.replace(/\.html$/,''):'';return p==='/arm'?'out':p==='/arm-studio'?'in':''}
  function way(from,to){from=page(from);to=page(to);return from&&to&&from!==to?to:''}

  // the login page waits for this before it puts the opened studio in its place, which would cut the slide short
  var done;window.armGo=new Promise(function(r){done=r});
  var a=window.navigation&&navigation.activation;
  if(window.PageRevealEvent&&a&&a.from&&way(a.from.url,location.href)&&!document.hidden)setTimeout(done,1600);else done();

  addEventListener('pageswap',function(e){
    if(e.viewTransition&&!(e.activation&&way(location.href,e.activation.entry.url)))e.viewTransition.skipTransition();
  });
  addEventListener('pagereveal',function(e){
    var t=e.viewTransition;if(!t)return done();
    var a=navigation.activation,w=a&&a.from?way(a.from.url,location.href):'';
    if(!w){t.skipTransition();return done()}
    t.types.add('arm-'+w);t.finished.then(done,done);
  });
})();
