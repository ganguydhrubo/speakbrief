// Runs the whole account flow against a running local coach server (wrangler dev with
// DEV_AUTH=1 in server/.dev.vars): sign-in, saved progress, a one-time coupon, plan limits,
// sign-out and account deletion.
//   node scripts/smoke-account.mjs [http://127.0.0.1:8787]
import { readFileSync } from 'node:fs';

const base = process.argv[2] ?? 'http://127.0.0.1:8787';
const vars = Object.fromEntries(
  readFileSync(new URL('../server/.dev.vars', import.meta.url), 'utf8')
    .split('\n')
    .filter((l) => l.includes('=') && !l.startsWith('#'))
    .map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).trim()]),
);

let failed = 0;
const check = (name, ok, detail = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  ' + detail : ''}`);
  if (!ok) failed++;
};
const call = async (method, path, body, headers = {}) => {
  const r = await fetch(`${base}${path}`, { method, headers: { 'content-type': 'application/json', ...headers }, body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: r.status, json: await r.json().catch(() => ({})) };
};
const auth = (t) => ({ authorization: `Bearer ${t}` });

async function signIn(email) {
  const start = await call('POST', '/auth/start', { email });
  const done = await call('POST', '/auth/verify', { email, code: start.json.devCode });
  return { start, done, token: done.json.token };
}

const stamp = Date.now();
const emailA = `test-a-${stamp}@example.com`;
const emailB = `test-b-${stamp}@example.com`;

const config = await call('GET', '/config');
check('config', config.json.ok && config.json.signIn === 'dev', JSON.stringify(config.json));

const a = await signIn(emailA);
check('sign-in start returns a code in developer mode', /^\d{6}$/.test(a.start.json.devCode ?? ''));
check('sign-in verify opens a session', a.done.status === 200 && /^[0-9a-f]{64}$/.test(a.token ?? ''), `isNew=${a.done.json.isNew}`);
check('a wrong code is refused', (await call('POST', '/auth/verify', { email: emailA, code: '000000' })).status === 400);

const me = await call('GET', '/me', undefined, auth(a.token));
check('me: free plan, 15 tries', me.json.user?.plan === 'free' && me.json.quota?.limit === 15, JSON.stringify(me.json.user));
check('me without a token is refused', (await call('GET', '/me')).status === 401);

check('progress is empty at first', (await call('GET', '/progress', undefined, auth(a.token))).json.progress === null);
check('progress saves', (await call('PUT', '/progress', { data: { xp: 40, attempts: [{ missionId: 'office-01' }] }, rounds: 1 }, auth(a.token))).status === 200);
const back = await call('GET', '/progress', undefined, auth(a.token));
check('progress reads back', back.json.progress?.data?.xp === 40 && back.json.progress?.rounds === 1);

check('making a coupon needs the admin token', (await call('POST', '/admin/coupon', { days: 30 })).status === 404);
const coupon = await call('POST', '/admin/coupon', { days: 30, note: 'smoke test' }, { 'x-admin-token': vars.ADMIN_TOKEN });
check('the owner can make a one-time coupon', coupon.status === 200 && /^SB[A-Z2-9]{12}$/.test(coupon.json.code ?? ''), coupon.json.code);

const used = await call('POST', '/coupon/redeem', { code: coupon.json.code }, auth(a.token));
check('the coupon gives the paid plan', used.json.user?.plan === 'pro' && used.json.days === 30, JSON.stringify(used.json.user));
check('the same account cannot use it twice', (await call('POST', '/coupon/redeem', { code: coupon.json.code }, auth(a.token))).json.error === 'coupon_used_by_you');
const b = await signIn(emailB);
check('a second account cannot use it at all', (await call('POST', '/coupon/redeem', { code: coupon.json.code }, auth(b.token))).json.error === 'coupon_invalid');
check('a made-up code is refused', (await call('POST', '/coupon/redeem', { code: 'SBNOTAREALCODE1' }, auth(b.token))).json.error === 'coupon_invalid');

const brief = { deviceId: `smoke-${stamp}-0000-0001`, mode: 'mission', transcript: 'I need five slides on last month sales for my manager, who only cares about the total.', mission: 'x', resultKind: 'slides', extraSkills: [] };
const paid = await call('POST', '/coach', brief, auth(a.token));
check('a paid account gets the paid daily limit', paid.json.quota?.limit === 100 && paid.json.quota?.used === 1, JSON.stringify(paid.json.quota));
const free = await call('POST', '/coach', brief, auth(b.token));
check('a free account gets the free daily limit', free.json.quota?.limit === 15, JSON.stringify(free.json.quota));
const guest = await call('POST', '/coach', brief);
check('a phone with no account still works', guest.status === 200 && guest.json.quota?.limit === 15);

const checkout = await call('POST', '/billing/checkout', undefined, auth(a.token));
check('payments say plainly that they are not open yet', checkout.status === 503 && checkout.json.error === 'billing_off', checkout.json.message);
check('an unsigned payment webhook is refused', [401, 503].includes((await call('POST', '/billing/webhook', { type: 'subscription.active' })).status));

await call('POST', '/auth/signout', undefined, auth(b.token));
check('sign-out ends the session', (await call('GET', '/me', undefined, auth(b.token))).status === 401);
check('delete account', (await call('DELETE', '/me', undefined, auth(a.token))).status === 200);
check('a deleted account is gone', (await call('GET', '/me', undefined, auth(a.token))).status === 401);
const again = await signIn(emailA);
check('signing in again after deletion starts fresh', again.done.json.isNew === true && again.done.json.user?.plan === 'free');
await call('DELETE', '/me', undefined, auth(again.token));
const b2 = await signIn(emailB);
await call('DELETE', '/me', undefined, auth(b2.token));

console.log(failed ? `\n${failed} check(s) failed` : '\nAll checks passed');
process.exit(failed ? 1 : 0);
