// Locks the arm studio with a password. Needs Node 20 or newer, no packages.
//
//   node tools/lock.mjs open       arm.enc -> private/arm.html, ready to edit
//   node tools/lock.mjs close      private/arm.html -> arm.enc, same password as before
//   node tools/lock.mjs password   sets a new password (typed, or piped in) and locks everything again
//
// "open" and "close" use the key file (--key FILE or MSARM_KEY, default below). Without it, "open"
// and "close" ask for the password. Never commit private/, the key file or the password.
//
// A locked file is: "MSL1" | rounds u32 | salt 16 | iv 12 | wrapped key 48 | iv 12 | AES-GCM(gzip(file)).
// The random file key is wrapped with PBKDF2-SHA256(password). arm.html opens the same format.
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync, gunzipSync } from 'node:zlib';
import { createInterface } from 'node:readline/promises';
import { pbkdf2Sync, randomBytes, createCipheriv, createDecipheriv } from 'node:crypto';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
// every file behind the login: [readable copy, locked copy]
const FILES = [
  ['private/arm.html', 'arm.enc'],
  ['private/MS_arm_files.zip', 'files/ms-arm-files.enc'],
];
const ROUNDS = 600000, HEAD = 84;

const args = process.argv.slice(2), cmd = args[0];
const at = args.indexOf('--key');
const KEYFILE = at > 0 ? args[at + 1] : process.env.MSARM_KEY || '/mnt/project-files/arm-access/studio.key';
const die = m => { console.error(m); process.exit(1); };
const abs = p => join(ROOT, p);
const clean = s => s.normalize('NFC').trim().toLowerCase();   // capitals don't matter; arm.html does the same

const seal = (key, data) => {
  const iv = randomBytes(12), c = createCipheriv('aes-256-gcm', key, iv);
  return Buffer.concat([iv, c.update(data), c.final(), c.getAuthTag()]);
};
const unseal = (key, box) => {
  const d = createDecipheriv('aes-256-gcm', key, box.subarray(0, 12));
  d.setAuthTag(box.subarray(-16));
  return Buffer.concat([d.update(box.subarray(12, -16)), d.final()]);
};
const derive = (pw, salt, rounds) => pbkdf2Sync(clean(pw), salt, rounds, 32, 'sha256');

async function ask(q) {
  if (!process.stdin.isTTY) return readFileSync(0, 'utf8');
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const a = await rl.question(q); rl.close(); return a;
}
const readLocked = p => {
  const b = readFileSync(abs(p));
  if (b.subarray(0, 4).toString() !== 'MSL1') die(p + ' is not a locked file');
  return b;
};
// the current file key, checked against the first locked file
async function currentKey() {
  const b = readLocked(FILES[0][1]);
  let key;
  if (existsSync(KEYFILE)) key = Buffer.from(readFileSync(KEYFILE, 'utf8').trim(), 'base64');
  else {
    try { key = unseal(derive(await ask('Password: '), b.subarray(8, 24), b.readUInt32BE(4)), b.subarray(24, HEAD)); }
    catch { die('Wrong password'); }
  }
  try { unseal(key, b.subarray(HEAD)); } catch { die('This key does not open ' + FILES[0][1] + '. Was the password changed?'); }
  return key;
}
const lockAll = (head, key) => {
  for (const [src, out] of FILES) {
    writeFileSync(abs(out), Buffer.concat([head, seal(key, gzipSync(readFileSync(abs(src)), { level: 9 }))]));
    console.log('locked', out);
  }
};

if (cmd === 'open') {
  const key = await currentKey();
  for (const [src, out] of FILES) {
    if (existsSync(abs(src)) && !args.includes('--force')) { console.log('kept  ', src, '(already there; --force replaces it)'); continue; }
    mkdirSync(dirname(abs(src)), { recursive: true });
    writeFileSync(abs(src), gunzipSync(unseal(key, readLocked(out).subarray(HEAD))));
    console.log('opened', src);
  }
} else if (cmd === 'close') {
  lockAll(readLocked(FILES[0][1]).subarray(0, HEAD), await currentKey());
} else if (cmd === 'password') {
  for (const [src] of FILES) if (!existsSync(abs(src))) die(src + ' is missing. Run "open" first.');
  const pw = clean(await ask('New password: '));
  if (!pw) die('No password given');
  if (pw.length < 10) console.warn('Short password: anyone can download the locked files and guess it.');
  const key = randomBytes(32), salt = randomBytes(16), rounds = Buffer.alloc(4);
  rounds.writeUInt32BE(ROUNDS);
  lockAll(Buffer.concat([Buffer.from('MSL1'), rounds, salt, seal(derive(pw, salt, ROUNDS), key)]), key);
  mkdirSync(dirname(KEYFILE), { recursive: true });
  writeFileSync(KEYFILE, key.toString('base64') + '\n', { mode: 0o600 });
  console.log('key saved in', KEYFILE);
} else die('Use: node tools/lock.mjs open | close | password');
