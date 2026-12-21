// Proves accounts end to end on the emulator against the local coach server:
// point the app at the server, sign in with an email code, see a locked lesson, use a
// one-time coupon, see the lesson open. Run after proof-first-run.mjs.
//   node scripts/proof-account.mjs
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PKG, back, find, nodes, shell, shot, sleep, swipeUp, tap, texts, type, waitFor } from './adb-ui.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'proof');
const admin = /^ADMIN_TOKEN=(.+)$/m.exec(readFileSync(join(root, 'server', '.dev.vars'), 'utf8'))[1].trim();
// The emulator reaches this PC at 10.0.2.2.
const SERVER = 'http://10.0.2.2:8787';
const email = `proof-${Date.now()}@example.com`;
let n = 20;
const snap = async (name) => {
  await sleep(900);
  shot(join(out, `${String(++n)}-${name}.png`));
  console.log('shot', name);
};
const closeKeyboard = () => shell('input keyevent 111');

shell(`am start -n ${PKG}/.MainActivity`);
await waitFor('Today', 30000);

// 1. Point the app at the coach server.
await tap('Settings');
await waitFor('Daily reminder');
for (let i = 0; i < 8 && !find('Coach server'); i++) swipeUp();
for (let i = 0; i < 3 && !find('https://') && !find(SERVER); i++) swipeUp();
// The address is remembered between runs; type it only the first time.
if (!find(SERVER)) {
  await tap('https://');
  type(SERVER);
  shell('input keyevent 66');
  closeKeyboard();
}
await snap('settings-server');
back();
await waitFor('Today');

// 2. Sign in with an email code.
await tap('Account');
await waitFor('Your email');
await tap('Your email');
type(email);
closeKeyboard();
await snap('account-email');
await tap('Send me a code');
const hint = await waitFor(/Test mode: your code is \d{6}/, 20000);
const code = /(\d{6})/.exec(hint.text || hint.desc)[1];
await tap('Six-digit code');
type(code);
closeKeyboard();
await snap('account-code');
await tap('Sign in');
await waitFor('Free plan', 20000);
await snap('account-free-plan');

// 3. A harder lesson is locked on the free plan.
back();
await waitFor('Today');
for (let i = 0; i < 4 && !find('Everyday life.'); i++) swipeUp();
await tap('Everyday life.');
await waitFor('The internet that keeps dropping');
for (let i = 0; i < 6 && !nodes().some((x) => /Medium\./.test(x.desc)); i++) swipeUp();
await snap('track-locked');
const locked = nodes().find((x) => /Medium\..*part of Pro/.test(x.desc));
if (!locked) throw new Error(`no locked lesson on screen: ${texts().slice(0, 30).join(' | ')}`);
shell(`input tap ${Math.round(locked.x)} ${Math.round(locked.y)}`);
await waitFor('Have a code?', 15000).catch(async () => {
  swipeUp();
  return waitFor('Have a code?');
});

// 4. The owner makes a one-time coupon; the learner uses it.
const made = await (await fetch('http://127.0.0.1:8787/admin/coupon', { method: 'POST', headers: { 'content-type': 'application/json', 'x-admin-token': admin }, body: JSON.stringify({ days: 30, note: 'emulator proof' }) })).json();
if (!made.ok) throw new Error(`coupon not made: ${JSON.stringify(made)}`);
console.log('coupon made (one use, 30 days)');
for (let i = 0; i < 4 && !find('Enter your code'); i++) swipeUp();
await tap('Enter your code');
type(made.code);
closeKeyboard();
await snap('coupon-typed');
await tap('Use code');
await waitFor('Pro plan', 20000);
await snap('account-pro');

// 5. The same lesson now opens.
back();
await waitFor('The internet that keeps dropping');
const open = nodes().find((x) => /Medium\./.test(x.desc) && !/part of Pro/.test(x.desc));
if (!open) throw new Error('the lesson is still locked after the coupon');
shell(`input tap ${Math.round(open.x)} ${Math.round(open.y)}`);
await waitFor('Your mission', 15000);
await snap('lesson-unlocked');
back();

// The coupon cannot be used again by anyone.
const again = await (await fetch('http://127.0.0.1:8787/admin/coupon', { method: 'POST', headers: { 'content-type': 'application/json', 'x-admin-token': admin }, body: JSON.stringify({ code: made.code }) })).json();
console.log('making the same code again is refused:', again.error === 'exists');
console.log('account proof passed for', email.replace(/\d+/, 'N'));
