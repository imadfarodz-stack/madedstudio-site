// The same password as the studio (/arm). arm-login.txt holds a key locked with it; opening that key proves the password.
// Once opened here or in the studio, this browser remembers it until the password changes.
const db = (mode, run) => new Promise((ok, no) => {
  const o = indexedDB.open('msarm-gate', 1);
  o.onupgradeneeded = () => o.result.createObjectStore('k');
  o.onerror = () => no(o.error);
  o.onsuccess = () => {
    const d = o.result, x = d.transaction('k', mode), q = run(x.objectStore('k'));
    x.oncomplete = () => { d.close(); ok(q.result); };
    x.onabort = x.onerror = () => { d.close(); no(x.error); };
  };
});
async function line() {
  const r = await fetch('/arm-login.txt', {cache: 'no-cache'});
  if (!r.ok) throw new Error('net');
  return (await r.text()).replace(/\s/g, '');
}
const bytes = t => Uint8Array.from(atob(t), c => c.charCodeAt(0));
const aes = raw => crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['decrypt']);

// true when nobody needs to type anything
export async function known() {
  const t = await line();
  if (bytes(t)[3] === 48) return true;                       // password turned off
  try { const got = await db('readonly', s => s.get('key')); return !!got && got.line === t; } catch { return false; }
}
// true when the password is right
export async function open(password) {
  const t = await line(), b = bytes(t).buffer;
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(password.normalize('NFC').trim().toLowerCase()), 'PBKDF2', false, ['deriveKey']);
  const k = await crypto.subtle.deriveKey({name: 'PBKDF2', hash: 'SHA-256', salt: new Uint8Array(b, 8, 16), iterations: new DataView(b).getUint32(4)}, base, {name: 'AES-GCM', length: 256}, false, ['decrypt']);
  let raw;
  try { raw = await crypto.subtle.decrypt({name: 'AES-GCM', iv: new Uint8Array(b, 24, 12)}, k, new Uint8Array(b, 36, 48)); } catch { return false; }
  const key = await aes(raw);
  try { await db('readwrite', s => s.put({key, line: t}, 'key')); localStorage.setItem('msarm.user', '1'); } catch {}
  return true;
}
