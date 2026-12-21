/* =====================================================
   madedstudio — shared site script (all pages)
   - Cookie banner + settings (analytics loads ONLY after consent)
   - Footer social icons
   - Footer year
   - Sound effects (clicks, buttons, theme whoosh, intro riser)
   - Menu bar state + theme switch on inner pages
   ===================================================== */
(function () {
  /* ---------- EDIT HERE ---------- */
  var SITE = {
    email: "help@maded.studio",  // shown as the fallback address
    web3formsKey: "03747bba-af3c-44f6-a63a-7d5aadabe8b4", // Web3Forms public access key (delivers briefs to your inbox)
    ga: "",          // Google Analytics 4 ID, e.g. "G-XXXXXXX" (leave empty if unused)
    plausible: "",   // Plausible domain, e.g. "maded.studio" (leave empty if unused)
    posthog: { key: "phc_p9VYG97J6kDc4QQHhREcxYdPfoMaW8WGDu9USXHWQMFU", host: "https://us.i.posthog.com" }, // Outreach visit counts, Outreach page only (public key)
    social: {        // paste full URLs; empty ones are hidden automatically
      instagram: "",
      tiktok: "",
      x: "",
      linkedin: "https://www.linkedin.com/in/imadeddine-mesrati",
      youtube: "https://www.youtube.com/@madedstudio",
      whatsapp: "https://wa.me/213556622466",
      email: "mailto:help@maded.studio"
    }
  };
  /* -------------------------------- */

  var d = document, R = d.documentElement, KEY = "md-consent";
  var N = window.NX || {};
  if (N.ga) SITE.ga = N.ga;
  if (N.plausible) SITE.plausible = N.plausible;
  var onLegal = /privacy|terms/.test(location.pathname);

  /* ---------- consent storage ---------- */
  function getC() { try { return JSON.parse(localStorage.getItem(KEY)); } catch (e) { return null; } }
  function setC(analytics) {
    var v = { analytics: !!analytics, v: 1, ts: new Date().toISOString() };
    try { localStorage.setItem(KEY, JSON.stringify(v)); } catch (e) {}
    if (window.nxTrack) window.nxTrack("cookie_choice", { analytics: !!analytics });
    if (v.analytics) loadAnalytics();
    else if (window.posthog && window.posthog.opt_out_capturing) window.posthog.opt_out_capturing();
    return v;
  }

  /* ---------- analytics (consent-gated) ---------- */
  var loaded = false;
  function ld(src, attrs) {
    var s = d.createElement("script"); s.async = true; s.src = src;
    for (var k in attrs || {}) s.setAttribute(k, attrs[k]);
    d.head.appendChild(s);
  }
  function loadAnalytics() {
    if (loaded) return; loaded = true;
    if (SITE.ga) {
      window.dataLayer = window.dataLayer || [];
      window.gtag = function () { window.dataLayer.push(arguments); };
      window.gtag("js", new Date()); window.gtag("config", SITE.ga, { anonymize_ip: true });
      ld("https://www.googletagmanager.com/gtag/js?id=" + encodeURIComponent(SITE.ga));
    }
    if (SITE.posthog.key && /^\/outreach/.test(location.pathname)) {
      // PostHog's own loader, as in its docs; same project as outreach.maded.studio, so a visit and a sign-up join up
      !function(t,e){var o,n,p,r;e.__SV||(window.posthog=e,e._i=[],e.init=function(i,s,a){function g(t,e){var o=e.split(".");2==o.length&&(t=t[o[0]],e=o[1]),t[e]=function(){t.push([e].concat(Array.prototype.slice.call(arguments,0)))}}(p=t.createElement("script")).type="text/javascript",p.crossOrigin="anonymous",p.async=!0,p.src=s.api_host.replace(".i.posthog.com","-assets.i.posthog.com")+"/static/array.js",(r=t.getElementsByTagName("script")[0]).parentNode.insertBefore(p,r);var u=e;for(void 0!==a?u=e[a]=[]:a="posthog",u.people=u.people||[],Object.defineProperty(u,"toString",{configurable:!0,enumerable:!0,writable:!0,value:function(t){var e="posthog";return"posthog"!==a&&(e+="."+a),t||(e+=" (stub)"),e}}),Object.defineProperty(u.people,"toString",{configurable:!0,enumerable:!0,writable:!0,value:function(){return u.toString(1)+".people (stub)"}}),o="init capture register register_once register_for_session unregister unregister_for_session getFeatureFlag getFeatureFlagResult isFeatureEnabled reloadFeatureFlags updateEarlyAccessFeatureEnrollment getEarlyAccessFeatures on onFeatureFlags onSessionId getSurveys getActiveMatchingSurveys renderSurvey canRenderSurvey getNextSurveyStep identify setPersonProperties group resetGroups setPersonPropertiesForFlags resetPersonPropertiesForFlags setGroupPropertiesForFlags resetGroupPropertiesForFlags reset get_distinct_id getGroups get_session_id get_session_replay_url alias set_config startSessionRecording stopSessionRecording sessionRecordingStarted captureException loadToolbar get_property getSessionProperty createPersonProfile opt_in_capturing opt_out_capturing has_opted_in_capturing has_opted_out_capturing clear_opt_in_out_capturing debug".split(" "),n=0;n<o.length;n++)g(u,o[n]);e._i.push([i,s,a])},e.__SV=1)}(document,window.posthog||[]);
      window.posthog.init(SITE.posthog.key, { api_host: SITE.posthog.host, defaults: "2026-08-30", person_profiles: "identified_only" });
    }
    if (SITE.plausible) {
      window.plausible = window.plausible || function () { (window.plausible.q = window.plausible.q || []).push(arguments); };
      ld("https://plausible.io/js/script.js", { "data-domain": SITE.plausible, defer: "" });
    }
  }
  var saved = getC();
  if (saved && saved.analytics) loadAnalytics();

  /* ---------- send brief by email (Web3Forms, falls back to mail app) ---------- */
  window.mdEmail = SITE.email;
  window.mdMailto = function (fields, subject) {
    var body = Object.keys(fields).map(function (k) { return k + ": " + fields[k]; }).join("\n");
    return "mailto:" + SITE.email + "?subject=" + encodeURIComponent(subject) + "&body=" + encodeURIComponent(body);
  };
  window.mdSendEmail = function (fields, subject) {
    var data = {
      access_key: SITE.web3formsKey,
      subject: subject || "New message from maded.studio",
      from_name: "madedstudio website",
      botcheck: ""
    };
    for (var k in fields) data[k] = fields[k];
    var c = fields.Contact || fields.Email || "";
    if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c)) { data.email = c; data.replyto = c; }
    data.Page = location.href;
    return fetch("https://api.web3forms.com/submit", {
      method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify(data)
    }).then(function (r) { return r.json(); }).then(function (j) {
      if (!j || j.success !== true) throw new Error((j && j.message) || "Email failed");
      if (window.nxTrack) window.nxTrack("brief_email_sent", { subject: subject });
      return j;
    });
  };
  window.mdToast = function (html, kind) {
    var t = d.createElement("div"); t.className = "md-toast" + (kind ? " " + kind : ""); t.setAttribute("role", "status"); t.innerHTML = html;
    d.body.appendChild(t); requestAnimationFrame(function () { t.classList.add("on"); });
    setTimeout(function () { t.classList.remove("on"); setTimeout(function () { t.remove(); }, 500); }, kind === "err" ? 7000 : 4200);
  };

  /* ---------- sound effects ----------
     Set SFX to false to turn every click / riser / whoosh sound off.
     A page whose <html> has data-no-sfx (the Outreach landing page) plays no sounds at all. */
  var SFX = !d.documentElement.hasAttribute("data-no-sfx");
  function mkA(u, v) { var a = new Audio(); a.preload = "none"; a.src = u; a.volume = v; return a; }
  var sfx = {
    click: mkA("audio/sfx/mouse-click.wav", .6),
    button: mkA("audio/sfx/button-click.wav", .7),
    riser: mkA("audio/sfx/riser-transition.wav", .5)
  };
  function playA(a) { if (!SFX) return; try { a.currentTime = 0; var p = a.play(); if (p && p.catch) p.catch(function () {}); } catch (e) {} }
  var warmed = false;
  function warm() { if (warmed) return; warmed = true; [sfx.click, sfx.button, sfx.riser].forEach(function (a) { a.preload = "auto"; a.load(); }); }
  d.addEventListener("pointerdown", function (e) {
    if (!SFX) return; warm(); playA(sfx.click);
    if (e.target.closest && e.target.closest("a,button,.btn,.pill,.clip,[role='tab'],label.row,.seg label")) playA(sfx.button);
  }, { passive: true, capture: true });
  function whoosh(holdMs, vol) {   /* holdMs: how long before it fades out */
    if (!SFX) return;
    try {
      var start = vol || .45, a = sfx.riser.cloneNode(true); a.volume = start; a.play().catch(function () {});
      setTimeout(function () { var v = start, iv = setInterval(function () { v -= .05; if (v <= 0) { clearInterval(iv); a.pause(); } else a.volume = v; }, 40); }, holdMs || 600);
    } catch (e) {}
  }
  d.addEventListener("click", function (e) { if (e.target.closest && e.target.closest("#th")) whoosh(); }, true);
  window.mdSfx = { riser: function () { playA(sfx.riser); }, whoosh: whoosh, enabled: function () { return SFX; } };

  /* ---------- styles ---------- */
  var css = '' +
  ':root{--md-bg:rgba(236,236,241,.92);--md-ink:#1d1d1f;--md-mut:#5f5f66;--md-btn:#fff;--md-line:rgba(0,0,0,.08);--md-tile:rgba(255,255,255,.85);--md-acc:#0A84FF;--md-link:#0066cc}' +
  ':root[data-theme="dark"]{--md-bg:rgba(30,30,36,.92);--md-ink:#f5f5f7;--md-mut:#a1a1a6;--md-btn:rgba(255,255,255,.08);--md-line:rgba(255,255,255,.12);--md-tile:rgba(255,255,255,.08);--md-link:#0A84FF}' +
  '.md-ck{position:fixed;left:50%;bottom:calc(16px + env(safe-area-inset-bottom,0px));z-index:9000;width:min(980px,calc(100% - 24px));display:flex;align-items:center;gap:22px;padding:22px 24px;border-radius:26px;background:var(--md-bg);color:var(--md-ink);border:1px solid var(--md-line);-webkit-backdrop-filter:blur(24px) saturate(180%);backdrop-filter:blur(24px) saturate(180%);box-shadow:0 24px 60px rgba(0,0,0,.18);font-family:Inter,-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;translate:-50% 140%;opacity:0;transition:translate .7s cubic-bezier(.22,1,.36,1),opacity .45s ease}' +
  '.md-ck.on{translate:-50% 0;opacity:1}' +
  '.md-ck-ic{width:48px;height:48px;flex-shrink:0;border-radius:14px;background:var(--md-tile);display:grid;place-items:center;color:var(--md-mut);box-shadow:0 2px 8px rgba(0,0,0,.06)}' +
  '.md-ck-ic svg{width:24px;height:24px}' +
  '.md-ck-tx{flex:1;min-width:0}.md-ck-tx strong{display:block;font-size:1.05rem;font-weight:700;letter-spacing:-.015em;margin-bottom:4px}' +
  '.md-ck-tx p{margin:0;font-size:.88rem;line-height:1.5;color:var(--md-mut);max-width:60ch}.md-ck-tx a{color:var(--md-link,var(--md-acc));font-weight:600}' +
  '.md-ck-ac{display:flex;gap:10px;flex-shrink:0}' +
  '.md-b{display:inline-flex;align-items:center;justify-content:center;gap:8px;padding:12px 22px;border-radius:999px;border:1px solid var(--md-line);background:var(--md-btn);color:var(--md-ink);font:600 .92rem Inter,-apple-system,sans-serif;cursor:pointer;white-space:nowrap;transition:transform .15s,background .25s,box-shadow .25s}' +
  '.md-b:hover{box-shadow:0 6px 18px rgba(0,0,0,.1)}.md-b:active{transform:scale(.95)}.md-b svg{width:15px;height:15px}' +
  '.md-b.pri{background:linear-gradient(180deg,#3d9bff,#0A84FF);border-color:transparent;color:#fff;box-shadow:0 8px 22px rgba(10,132,255,.35),inset 0 1px 0 rgba(255,255,255,.4)}' +
  '.md-ck-open .nx-cta,.md-ck-open .nx-top{opacity:0!important;pointer-events:none!important}' +
  '@media(max-width:760px){.md-ck{flex-direction:column;align-items:stretch;gap:14px;padding:18px;border-radius:22px}.md-ck-ic{display:none}.md-ck-ac{display:grid;grid-template-columns:1fr 1fr}}' +
  '.md-cm{position:fixed;inset:0;z-index:9100;display:grid;place-items:center;padding:20px;background:rgba(0,0,0,.4);opacity:0;visibility:hidden;transition:opacity .35s,visibility .35s;font-family:Inter,-apple-system,sans-serif}' +
  '.md-cm.on{opacity:1;visibility:visible}' +
  '.md-cm-box{width:min(520px,100%);border-radius:28px;padding:28px;background:var(--md-bg);color:var(--md-ink);border:1px solid var(--md-line);-webkit-backdrop-filter:blur(28px) saturate(180%);backdrop-filter:blur(28px) saturate(180%);box-shadow:0 40px 100px rgba(0,0,0,.35);scale:.95;translate:0 16px;transition:scale .5s cubic-bezier(.22,1,.36,1),translate .5s cubic-bezier(.22,1,.36,1)}' +
  '.md-cm.on .md-cm-box{scale:1;translate:0 0}' +
  '.md-cm-box h3{margin:0 0 6px;font-size:1.4rem;letter-spacing:-.03em}.md-cm-box>p{margin:0 0 18px;color:var(--md-mut);font-size:.92rem;line-height:1.5}' +
  '.md-row{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:16px 0;border-top:1px solid var(--md-line)}' +
  '.md-row b{display:block;font-size:.98rem}.md-row small{display:block;color:var(--md-mut);font-size:.84rem;line-height:1.4;margin-top:2px}' +
  '.md-sw{position:relative;width:50px;height:30px;flex-shrink:0}.md-sw input{position:absolute;inset:0;width:100%;height:100%;opacity:0;margin:0;cursor:pointer;z-index:2}' +
  '.md-sw i{position:absolute;inset:0;border-radius:15px;background:rgba(120,120,128,.32);transition:background .25s;pointer-events:none}' +
  '.md-sw i::after{content:"";position:absolute;top:3px;left:3px;width:24px;height:24px;border-radius:50%;background:#fff;box-shadow:0 2px 6px rgba(0,0,0,.25);transition:transform .4s cubic-bezier(.34,1.4,.64,1)}' +
  '.md-sw input:checked+i{background:#30D158}.md-sw input:checked+i::after{transform:translateX(20px)}.md-sw input:disabled{cursor:not-allowed}.md-sw input:disabled+i{opacity:.55}' +
  '.md-sw input:focus-visible+i{outline:2px solid var(--md-acc);outline-offset:2px}' +
  '.md-cm-ac{display:flex;gap:10px;margin-top:20px;flex-wrap:wrap}.md-cm-ac .md-b{flex:1}' +
  '.md-toast{position:fixed;left:50%;top:calc(84px + env(safe-area-inset-top,0px));z-index:9200;translate:-50% -20px;opacity:0;max-width:calc(100% - 24px);padding:13px 20px;border-radius:999px;background:var(--md-bg);color:var(--md-ink);border:1px solid var(--md-line);-webkit-backdrop-filter:blur(24px);backdrop-filter:blur(24px);box-shadow:0 16px 40px rgba(0,0,0,.18);font:600 .92rem Inter,-apple-system,sans-serif;transition:translate .5s cubic-bezier(.22,1,.36,1),opacity .35s}' +
  '.md-toast.on{translate:-50% 0;opacity:1}.md-toast.ok::before{content:"✓";display:inline-grid;place-items:center;width:20px;height:20px;margin-right:8px;border-radius:50%;background:#30D158;color:#fff;font-size:.72rem}.md-toast.err{border-color:rgba(255,69,58,.4)}.md-toast a{color:var(--md-acc)}' +
  '.md-top{position:fixed;right:clamp(14px,2.4vw,28px);bottom:calc(var(--md-top-b,20px) + env(safe-area-inset-bottom,0px));z-index:85;width:52px;height:52px;border:0;padding:0;border-radius:50%;background:var(--paper,#fff);color:var(--ink,#000);box-shadow:0 0 0 1px var(--line,rgba(0,0,0,.1)),0 10px 30px rgba(0,0,0,.14);display:grid;place-items:center;cursor:pointer;opacity:0;visibility:hidden;transform:translateY(16px) scale(.9);transition:opacity .35s,visibility .35s,transform .5s cubic-bezier(.22,1,.36,1),background .25s,color .25s}' +
  '.md-top.on{opacity:1;visibility:visible;transform:none}' +
  '.md-top:hover{background:var(--ink,#000);color:var(--paper,#fff)}' +
  '.md-top:active{transform:scale(.92)}' +
  '.md-top:focus-visible{outline:2px solid #0a84ff;outline-offset:3px}' +
  '.md-top svg.ar{width:20px;height:20px;position:relative;z-index:1;transition:transform .35s cubic-bezier(.22,1,.36,1)}.md-top:hover svg.ar{transform:translateY(-2px)}' +
  '.md-top svg.ring{position:absolute;inset:0;width:100%;height:100%;transform:rotate(-90deg);pointer-events:none;box-shadow:none!important}' +
  '.md-top .ring circle{fill:none;stroke-width:2.5}.md-top .ring .tr{stroke:transparent}.md-top .ring .pr{stroke:#0a84ff;stroke-linecap:round;transition:stroke-dashoffset .15s linear}' +
  '.md-ck-open .md-top,.modal-on .md-top,.menu-open .md-top{opacity:0!important;visibility:hidden!important}' +
  '@media(max-width:980px){.has-dock{--md-top-b:96px}}' +
  '@media (prefers-reduced-motion:reduce){.md-ck,.md-cm,.md-cm-box,.md-toast,.md-top{transition:opacity .2s}}';
  var st = d.createElement("style"); st.textContent = css; d.head.appendChild(st);

  /* ---------- icons ---------- */
  var I = {
    cookie: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.5A9 9 0 1 1 11.5 3a3 3 0 0 0 3.5 3.5 3 3 0 0 0 3.5 3.5 3 3 0 0 0 2.5 2.5z"/><circle cx="8.5" cy="10" r=".6" fill="currentColor"/><circle cx="9" cy="15.5" r=".6" fill="currentColor"/><circle cx="14.5" cy="15" r=".6" fill="currentColor"/></svg>',
    gear: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1"/></svg>',
    check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
    instagram: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.3" cy="6.7" r=".9" fill="currentColor" stroke="none"/></svg>',
    tiktok: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3v11.5a3.5 3.5 0 1 1-3.5-3.5"/><path d="M14 3c.4 2.9 2.4 4.8 5 5"/></svg>',
    x: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M17.75 3h3.07l-6.7 7.66L22 21h-6.17l-4.83-6.32L5.47 21H2.4l7.17-8.2L2 3h6.33l4.37 5.78L17.75 3zm-1.08 16.17h1.7L7.4 4.73H5.58l11.09 14.44z"/></svg>',
    linkedin: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="4"/><path d="M8 10.5V16M8 7.8v.01M12 16v-3.2a2.3 2.3 0 0 1 4.6 0V16M12 10.5V16"/></svg>',
    youtube: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><rect x="2.5" y="5.5" width="19" height="13" rx="4"/><path d="M10.2 9.3l4.6 2.7-4.6 2.7z" fill="currentColor"/></svg>',
    whatsapp: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 20.5l1.3-4A8.5 8.5 0 1 1 8 19.6z"/><path d="M9 8.5c0 3.5 3 6.5 6.5 6.5l1-1.6-2-1-1 .9a5 5 0 0 1-2.8-2.8l.9-1-1-2z"/></svg>'
  };
  I.email = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="3"/><path d="M4 7l8 6 8-6"/></svg>';
  var LABEL = { email: "Email", instagram: "Instagram", tiktok: "TikTok", x: "X (Twitter)", linkedin: "LinkedIn", youtube: "YouTube", whatsapp: "WhatsApp" };

  function ready(fn) { if (d.readyState === "loading") d.addEventListener("DOMContentLoaded", fn); else fn(); }

  ready(function () {
    /* footer socials */
    [].forEach.call(d.querySelectorAll("[data-social]"), function (box) {
      box.innerHTML = Object.keys(SITE.social).filter(function (k) { return SITE.social[k]; }).map(function (k) {
        return '<a href="' + SITE.social[k] + '" target="_blank" rel="noopener" aria-label="' + LABEL[k] + '" title="' + LABEL[k] + '">' + I[k] + "</a>";
      }).join("");
    });
    /* year */
    [].forEach.call(d.querySelectorAll("[data-year]"), function (e) { e.textContent = new Date().getFullYear(); });

    /* banner */
    var privacyHref = "/privacy#cookies";
    var ck = d.createElement("div");
    ck.className = "md-ck"; ck.setAttribute("role", "region"); ck.setAttribute("aria-label", "Cookie consent");
    ck.innerHTML = '<div class="md-ck-ic">' + I.cookie + '</div>' +
      '<div class="md-ck-tx"><strong>We use cookies</strong><p>We use essential storage to remember your theme and choices, and, only if you agree, analytics to understand which work people watch. <a href="' + privacyHref + '">How we use cookies</a></p></div>' +
      '<div class="md-ck-ac"><button type="button" class="md-b" data-ck="settings">' + I.gear + 'Settings</button><button type="button" class="md-b pri" data-ck="all">' + I.check + 'Accept all</button></div>';

    var cm = d.createElement("div");
    cm.className = "md-cm"; cm.setAttribute("role", "dialog"); cm.setAttribute("aria-modal", "true"); cm.setAttribute("aria-labelledby", "mdCmT");
    cm.innerHTML = '<div class="md-cm-box"><h3 id="mdCmT">Cookie settings</h3><p>Choose what madedstudio may use. You can change this anytime from “Cookie settings” in the footer.</p>' +
      '<div class="md-row"><div><b>Strictly necessary</b><small>Theme, your cookie choice and basic site features. Always on.</small></div><span class="md-sw"><input type="checkbox" checked disabled aria-label="Strictly necessary, always on"><i></i></span></div>' +
      '<div class="md-row"><div><b>Analytics</b><small>Visit stats (PostHog on the Outreach page) so we can see what’s working.</small></div><span class="md-sw"><input type="checkbox" id="mdAn" aria-label="Analytics"><i></i></span></div>' +
      '<div class="md-cm-ac"><button type="button" class="md-b" data-ck="reject">Reject non-essential</button><button type="button" class="md-b pri" data-ck="save">Save choices</button></div></div>';

    d.body.appendChild(ck); d.body.appendChild(cm);
    var an = cm.querySelector("#mdAn");

    function showBanner() { R.classList.add("md-ck-open"); requestAnimationFrame(function () { ck.classList.add("on"); }); }
    function hideBanner() { ck.classList.remove("on"); R.classList.remove("md-ck-open"); }
    function openSettings() { var c = getC(); an.checked = c ? !!c.analytics : false; cm.classList.add("on"); setTimeout(function () { an.focus(); }, 200); }
    function closeSettings() { cm.classList.remove("on"); }

    ck.addEventListener("click", function (e) {
      var b = e.target.closest("[data-ck]"); if (!b) return;
      if (b.dataset.ck === "all") { setC(true); hideBanner(); }
      else openSettings();
    });
    cm.addEventListener("click", function (e) {
      if (e.target === cm) return closeSettings();
      var b = e.target.closest("[data-ck]"); if (!b) return;
      setC(b.dataset.ck === "save" ? an.checked : false);
      closeSettings(); hideBanner();
    });
    addEventListener("keydown", function (e) { if (e.key === "Escape" && cm.classList.contains("on")) closeSettings(); });
    d.addEventListener("click", function (e) {
      var t = e.target.closest && e.target.closest("[data-cookie-settings]");
      if (t) { e.preventDefault(); openSettings(); }
    });

    window.mdConsent = { open: openSettings, get: getC };

    /* back-to-top arrow with scroll progress ring (all pages) */
    var top = d.createElement("button"), C = 2 * Math.PI * 24;
    top.type = "button"; top.className = "md-top"; top.setAttribute("aria-label", "Back to top");
    top.innerHTML = '<svg class="ring" viewBox="0 0 52 52" aria-hidden="true"><circle class="tr" cx="26" cy="26" r="24"/><circle class="pr" cx="26" cy="26" r="24" stroke-dasharray="' + C.toFixed(1) + '" stroke-dashoffset="' + C.toFixed(1) + '"/></svg>' +
      '<svg class="ar" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19V5M5.5 11.5L12 5l6.5 6.5"/></svg>';
    d.body.appendChild(top);
    if (d.querySelector(".sum")) R.classList.add("has-dock");   /* estimate page: sit above the price bar on phones */
    var ring = top.querySelector(".pr"), tTick = 0;
    var docH = R.scrollHeight;   /* page height, kept fresh without measuring on every scroll frame */
    if ("ResizeObserver" in window) new ResizeObserver(function () { docH = R.scrollHeight; }).observe(d.body); else addEventListener("load", function () { docH = R.scrollHeight; });
    function topState() {
      tTick = 0;
      var max = Math.max(1, docH - innerHeight), p = Math.min(1, scrollY / max);
      ring.setAttribute("stroke-dashoffset", (C * (1 - p)).toFixed(1));
      top.classList.toggle("on", scrollY > innerHeight * .8);
    }
    addEventListener("scroll", function () { if (!tTick) { tTick = 1; requestAnimationFrame(topState); } }, { passive: true });
    addEventListener("resize", topState);
    top.addEventListener("click", function () {
      var rm = matchMedia("(prefers-reduced-motion: reduce)").matches;
      scrollTo({ top: 0, behavior: rm ? "auto" : "smooth" });
      var first = d.querySelector(".nav a, a, button"); if (first) setTimeout(function () { first.focus({ preventScroll: true }); }, rm ? 0 : 700);
    });
    topState();

    /* menu bar background once you scroll (all pages) */
    var sTick = 0;
    function navState() { sTick = 0; R.classList.toggle("scrolled", scrollY > 10); }
    addEventListener("scroll", function () { if (!sTick) { sTick = 1; requestAnimationFrame(navState); } }, { passive: true });
    navState();

    /* theme switch for pages that don't bind their own (index binds its own) */
    var th = d.getElementById("th");
    if (th && !window.mdThemeBound) {
      window.mdThemeBound = true;
      var RMq = matchMedia("(prefers-reduced-motion: reduce)").matches;
      th.addEventListener("click", function () {
        var next = R.dataset.theme === "dark" ? "light" : "dark";
        function go() { R.dataset.theme = next; try { localStorage.setItem("md-theme", next); } catch (e) {} }
        if (d.startViewTransition && !RMq) {
          var r = th.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2,
              end = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
          d.startViewTransition(go).ready.then(function () {
            R.animate({ clipPath: ["circle(0 at " + x + "px " + y + "px)", "circle(" + end + "px at " + x + "px " + y + "px)"] },
              { duration: 650, easing: "cubic-bezier(.22,1,.36,1)", pseudoElement: "::view-transition-new(root)" });
          }).catch(function () {});
        } else go();
      });
    }

    /* legal pages: highlight the section you're reading */
    var toc = [].slice.call(d.querySelectorAll(".toc a"));
    if (toc.length && "IntersectionObserver" in window) {
      var tio = new IntersectionObserver(function (es) {
        es.forEach(function (e) { if (e.isIntersecting) toc.forEach(function (a) { a.classList.toggle("on", a.getAttribute("href") === "#" + e.target.id); }); });
      }, { rootMargin: "-30% 0px -60% 0px" });
      toc.forEach(function (a) { var t = d.querySelector(a.getAttribute("href")); if (t) tio.observe(t); });
    }

    if (!getC()) {
      var introOn = d.getElementById("site-intro") && !R.classList.contains("no-intro");
      setTimeout(showBanner, introOn ? 2400 : (onLegal ? 300 : 900));
    }
  });
})();
