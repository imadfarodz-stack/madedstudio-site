// Locks the arm studio with a password. Needs Node 20 or newer, no packages.
//
//   node tools/lock.mjs open       arm.enc -> private/arm.html, ready to edit
//   node tools/lock.mjs close      private/arm.html -> arm.enc, same password as before
//   node tools/lock.mjs password   sets a new password (typed, or piped in) and locks everything again
//
// "open" and "close" use the key file (--key FILE or MSARM_KEY, else private/studio.key). Without it, "open"
// and "close" ask for the password. Never commit private/, the key file or the password.
//
// A locked file is "MSL2" | iv 12 | AES-GCM(gzip(file)), all with one random key.
// arm-login.txt is that key, locked with the password, as one line of base64:
// "MSL1" | rounds u32 | salt 16 | iv 12 | wrapped key 48, using PBKDF2-SHA256(password).
// With the password turned off it is "MSL0" | key.
// The owner's private MS_arm_password.html makes a new line for the same key, for a change without this tool.
// "password" here also makes a new key, so nobody who had the old password can open newer files.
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
  ['private/talk.html', 'arm-talk.enc'],
  ['private/MS_arm_files.zip', 'files/ms-arm-files.enc'],
];
const ROUNDS = 600000;

const args = process.argv.slice(2), cmd = args[0];
const at = args.indexOf('--key');
const KEYFILE = at > 0 ? args[at + 1] : process.env.MSARM_KEY ||
  (existsSync(join(ROOT, 'private/studio.key')) ? join(ROOT, 'private/studio.key') : '/mnt/project-files/arm-access/studio.key');
const die = m => { console.error(m); process.exit(1); };
const abs = p => join(ROOT, p);
const clean = s => s.normalize('NFC').trim().toLowerCase();   // capitals don't matter; arm-studio.html does the same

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
const LOGIN = 'arm-login.txt';
const readLocked = p => {
  const b = readFileSync(abs(p));
  if (b.subarray(0, 4).toString() !== 'MSL2') die(p + ' is not a locked file');
  return b.subarray(4);
};
// the current file key, checked against the first locked file
async function currentKey() {
  let key;
  if (existsSync(KEYFILE)) key = Buffer.from(readFileSync(KEYFILE, 'utf8').trim(), 'base64');
  else {
    const b = Buffer.from(readFileSync(abs(LOGIN), 'utf8').trim(), 'base64');
    if (b.subarray(0, 4).toString() === 'MSL0') key = b.subarray(4);
    else try { key = unseal(derive(await ask('Password: '), b.subarray(8, 24), b.readUInt32BE(4)), b.subarray(24)); }
    catch { die('Wrong password'); }
  }
  try { unseal(key, readLocked(FILES[0][1])); } catch { die('This key does not open ' + FILES[0][1] + '. Use the newest studio.key.'); }
  return key;
}
const lockAll = key => {
  for (const [src, out] of FILES) {
    writeFileSync(abs(out), Buffer.concat([Buffer.from('MSL2'), seal(key, gzipSync(readFileSync(abs(src)), { level: 9 }))]));
    console.log('locked', out);
  }
};

if (cmd === 'open') {
  const key = await currentKey();
  for (const [src, out] of FILES) {
    if (existsSync(abs(src)) && !args.includes('--force')) { console.log('kept  ', src, '(already there; --force replaces it)'); continue; }
    mkdirSync(dirname(abs(src)), { recursive: true });
    writeFileSync(abs(src), gunzipSync(unseal(key, readLocked(out))));
    console.log('opened', src);
  }
} else if (cmd === 'close') {
  lockAll(await currentKey());
} else if (cmd === 'password') {
  for (const [src] of FILES) if (!existsSync(abs(src))) die(src + ' is missing. Run "open" first.');
  const pw = clean(await ask('New password: '));
  if (!pw) die('No password given');
  if (pw.length < 10) console.warn('Short password: anyone can download arm-login.txt and guess it.');
  const key = randomBytes(32), salt = randomBytes(16), rounds = Buffer.alloc(4);
  rounds.writeUInt32BE(ROUNDS);
  lockAll(key);
  writeFileSync(abs(LOGIN), Buffer.concat([Buffer.from('MSL1'), rounds, salt, seal(derive(pw, salt, ROUNDS), key)]).toString('base64') + '\n');
  console.log('wrote ', LOGIN);
  mkdirSync(dirname(KEYFILE), { recursive: true });
  writeFileSync(KEYFILE, key.toString('base64') + '\n', { mode: 0o600 });
  console.log('key saved in', KEYFILE);
} else die('Use: node tools/lock.mjs open | close | password');
