// Inside the Android app, this gives the page what the phone's own browser part lacks: Bluetooth, gamepad, sharing,
// full screen for VR, a screen that stays on, and updates. The other half is Java, see the app's source (MainActivity.java).
// In a normal browser it does nothing and `native` is null.
const N = window.MSNative;
export const native = N ? {version: N.version(), site: N.site(), ready: () => N.ready(), update: () => N.openUpdate(), web: u => N.web(u), hz: 0, head: null} : null;
const on = {};                                                // what Java tells the page
export const hear = (what, f) => { on[what] = f; };
if (N) {
  window.__native = (what, v) => { try { on[what]?.(v); } catch (e) { console.error(e); } };
  const set = (o, k, v) => Object.defineProperty(o, k, {value: v, configurable: true});

  /* the screen: VR lies on its side without bars, a room or VR keeps it on */
  let awake = 0; const hold = n => { awake += n; N.awake(awake > 0); };
  set(navigator, 'wakeLock', {request: async () => { let mine = true; hold(1); return {release: async () => { if (mine) { mine = false; hold(-1); } }}; }});
  set(document.documentElement, 'requestFullscreen', undefined);
  if (screen.orientation) { set(screen.orientation, 'lock', async () => N.vr(true)); set(screen.orientation, 'unlock', () => N.vr(false)); }
  set(navigator, 'share', async d => N.share(d.title || '', [d.text, d.url].filter(Boolean).join('\n')));

  // app 2.1: the head's turn straight from the sensors, and how fast the screen is
  if (N.head) native.head = () => { const s = N.head(); return s ? s.split(',').map(Number) : null; };
  // app 2.3: the bars in the color of the page, and a page that lies on its side
  if (N.look) native.look = (a, b, dark) => N.look(a, b, dark); if (N.side) native.side = on => N.side(on);
  if (N.hz) { const ask = () => { native.hz = Math.round(N.hz()); }; ask(); setInterval(ask, 2000); }

  /* gamepad: asking Java takes time, so without one it is asked only twice a second */
  let none = -1e4;
  set(navigator, 'getGamepads', () => { const now = performance.now(); if (now - none < 500) return []; const s = N.pad(); if (!s) { none = now; return []; } const p = JSON.parse(s); return [{id: p.id, axes: p.a, buttons: Array.from({length: 16}, (_, i) => ({pressed: !!(p.b >> i & 1), value: p.b >> i & 1}))}]; });

  /* Bluetooth, in the shape of the browser's own: app.js uses the same lines for both */
  const wait = (what, ms) => new Promise((ok, no) => { const end = f => v => { clearTimeout(t); on[what] = null; f(v); }, t = setTimeout(end(no), ms, new Error('slow')); on[what] = v => v?.error ? end(no)(new Error(v.error)) : end(ok)(v); });
  let dev = null, chr = null;
  on.bleData = b64 => { const b = Uint8Array.from(atob(b64), c => c.charCodeAt(0)), e = new Event('characteristicvaluechanged'); Object.defineProperty(e, 'target', {value: {value: new DataView(b.buffer)}}); chr?.dispatchEvent(e); };
  on.bleGone = () => { const d = dev; dev = chr = null; on.bleOpen?.({error: 'gone'}); on.bleSent?.({error: 'gone'}); d?.dispatchEvent(new Event('gattserverdisconnected')); };
  const bluetooth = {
    pick: null,                                               // app.js shows the list of what is near
    async requestDevice() {
      const go = wait('bleReady', 60000); N.bleScan(); const no = (n, m) => Object.assign(new Error(m), {name: n});
      try { await go; } catch (e) { throw no(e.message === 'cancel' ? 'NotFoundError' : 'NotAllowedError', e.message); }
      const got = await this.pick(f => on.bleFound = f); on.bleFound = null; N.bleScanStop(); if (!got) throw no('NotFoundError', 'none');
      const d = Object.assign(new EventTarget(), {name: got.name, id: got.id}); let kind = '';
      const server = {
        disconnect: () => N.bleClose(),
        getPrimaryService: async u => { if (u.slice(4, 8) !== kind) throw no('NotFoundError', 'service'); return {getCharacteristic: async () => chr}; }
      };
      d.gatt = {disconnect: () => { if (dev === d) { dev = chr = null; } N.bleClose(); }, connect: async () => {
        dev = d; const w = wait('bleOpen', 20000); N.bleOpen(got.id); kind = await w;           // 'ffe0' HM-10, '0001' Nordic
        chr = Object.assign(new EventTarget(), {properties: {writeWithoutResponse: true}, startNotifications: async () => {}, writeValueWithoutResponse: async p => { const s = wait('bleSent', 4000); N.bleWrite(btoa(String.fromCharCode(...p))); await s; }});
        return server;
      }};
      return d;
    }
  };
  set(navigator, 'bluetooth', bluetooth);
}
