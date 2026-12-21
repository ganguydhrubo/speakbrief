import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { bearer, cleanCoupon, cleanEmail, createCoupon, deleteAccount, finishSignIn, readProgress, redeemCoupon, signOut, startSignIn, userFor, writeProgress, type AccountDeps, type Db } from './account.ts';

// The real schema, on an in-memory SQLite database.
export function testDb(): Db & { raw: DatabaseSync } {
  const raw = new DatabaseSync(':memory:');
  raw.exec('PRAGMA foreign_keys = ON');
  raw.exec(readFileSync(new URL('../migrations/0001_init.sql', import.meta.url), 'utf8'));
  return {
    raw,
    async run(sql, ...params) {
      const r = raw.prepare(sql).run(...(params as never[]));
      return { changes: Number(r.changes) };
    },
    async first<T>(sql: string, ...params: unknown[]) {
      return (raw.prepare(sql).get(...(params as never[])) as T | undefined) ?? null;
    },
  };
}

function setup(over: Partial<AccountDeps> = {}) {
  const sent: { to: string; subject: string; text: string }[] = [];
  let clock = Date.UTC(2026, 11, 21, 10, 0, 0);
  const d: AccountDeps = {
    db: testDb(),
    mail: async (to, subject, text) => {
      sent.push({ to, subject, text });
      return true;
    },
    pepper: 'test-pepper',
    devAuth: false,
    now: () => clock,
    ...over,
  };
  const codeFrom = () => /(\d{6})/.exec(sent[sent.length - 1].text)![1];
  const signIn = async (email: string) => {
    await startSignIn({ email }, d);
    const r = await finishSignIn({ email, code: codeFrom() }, d);
    assert.ok(r.body.ok);
    return { token: r.body.token, user: (await userFor(r.body.token, d))! };
  };
  return { d, sent, codeFrom, signIn, tick: (minutes: number) => (clock += minutes * 60_000) };
}

test('sign-in: a code is emailed, works once, and opens a session', async () => {
  const { d, sent, codeFrom } = setup();
  const start = await startSignIn({ email: '  Test@Example.com ' }, d);
  assert.equal(start.status, 200);
  assert.ok(start.body.ok && start.body.devCode === undefined, 'the code is never in the reply when mail is on');
  assert.equal(sent[0].to, 'test@example.com');
  const code = codeFrom();

  const done = await finishSignIn({ email: 'test@example.com', code }, d);
  assert.ok(done.body.ok);
  assert.equal(done.body.isNew, true);
  assert.deepEqual(done.body.user, { email: 'test@example.com', plan: 'free', proUntil: null, proSource: null, billingStatus: null });
  assert.match(done.body.token, /^[0-9a-f]{64}$/);
  assert.equal((await userFor(done.body.token, d))!.email, 'test@example.com');

  // The same code cannot be used again.
  assert.equal((await finishSignIn({ email: 'test@example.com', code }, d)).status, 400);
});

test('sign-in: neither the code nor the token is stored in the clear', async () => {
  const { d, codeFrom } = setup();
  await startSignIn({ email: 'a@b.co' }, d);
  const code = codeFrom();
  const db = (d.db as ReturnType<typeof testDb>).raw;
  assert.ok(!JSON.stringify(db.prepare('SELECT * FROM login_codes').all()).includes(code));
  const r = await finishSignIn({ email: 'a@b.co', code }, d);
  assert.ok(r.body.ok);
  assert.ok(!JSON.stringify(db.prepare('SELECT * FROM sessions').all()).includes(r.body.token));
});

test('sign-in: a wrong code is refused, and five wrong tries lock the code', async () => {
  const { d, codeFrom } = setup({ randomCode: () => '123456' });
  await startSignIn({ email: 'a@b.co' }, d);
  for (let i = 0; i < 5; i++) assert.equal((await finishSignIn({ email: 'a@b.co', code: '000000' }, d)).body.ok, false);
  const locked = await finishSignIn({ email: 'a@b.co', code: codeFrom() }, d);
  assert.equal(locked.status, 429);
});

test('sign-in: a code runs out after ten minutes', async () => {
  const { d, codeFrom, tick } = setup();
  await startSignIn({ email: 'a@b.co' }, d);
  tick(11);
  const r = await finishSignIn({ email: 'a@b.co', code: codeFrom() }, d);
  assert.ok(!r.body.ok && r.body.error === 'code_expired');
});

test('sign-in: only four codes in half an hour for one address', async () => {
  const { d, tick } = setup();
  for (let i = 0; i < 4; i++) assert.equal((await startSignIn({ email: 'a@b.co' }, d)).status, 200);
  assert.equal((await startSignIn({ email: 'a@b.co' }, d)).status, 429);
  assert.equal((await startSignIn({ email: 'other@b.co' }, d)).status, 200);
  tick(31);
  assert.equal((await startSignIn({ email: 'a@b.co' }, d)).status, 200);
});

test('sign-in: with no mail service it is refused, unless this is a developer machine', async () => {
  assert.equal((await startSignIn({ email: 'a@b.co' }, setup({ mail: null }).d)).status, 503);
  const dev = await startSignIn({ email: 'a@b.co' }, setup({ mail: null, devAuth: true }).d);
  assert.ok(dev.body.ok && /^\d{6}$/.test(dev.body.devCode!));
});

test('sign-in: a failed email is reported, and bad addresses are refused', async () => {
  assert.equal((await startSignIn({ email: 'a@b.co' }, setup({ mail: async () => false }).d)).status, 502);
  for (const email of ['', 'nope', 'a@b', 'a b@c.com', 42, null]) assert.equal((await startSignIn({ email }, setup().d)).status, 400);
  assert.equal(cleanEmail(' A@B.Co '), 'a@b.co');
});

test('the same person signing in again gets the same account; sign-out ends the session', async () => {
  const { d, signIn } = setup();
  const a = await signIn('a@b.co');
  const b = await signIn('a@b.co');
  assert.equal(a.user.id, b.user.id);
  await signOut(a.token, d);
  assert.equal(await userFor(a.token, d), null);
  assert.ok(await userFor(b.token, d));
  assert.equal(await userFor('f'.repeat(64), d), null);
  assert.equal(bearer('Bearer ' + 'a'.repeat(64)), 'a'.repeat(64));
  assert.equal(bearer('Bearer nope'), null);
  assert.equal(bearer(null), null);
});

test('a session ends after ninety days', async () => {
  const { d, signIn, tick } = setup();
  const a = await signIn('a@b.co');
  tick(60 * 24 * 91);
  assert.equal(await userFor(a.token, d), null);
});

test('progress is saved and read back for the account', async () => {
  const { d, signIn } = setup();
  const a = await signIn('a@b.co');
  assert.equal(await readProgress(a.user, d), null);
  assert.equal((await writeProgress(a.user, { data: { xp: 40, attempts: [1, 2] }, rounds: 2 }, d)).status, 200);
  assert.equal((await writeProgress(a.user, { data: { xp: 70 }, rounds: 3 }, d)).status, 200);
  const back = await readProgress(a.user, d);
  assert.deepEqual(back!.data, { xp: 70 });
  assert.equal(back!.rounds, 3);
  assert.equal((await writeProgress(a.user, { data: 'x' }, d)).status, 400);
  assert.equal((await writeProgress(a.user, { data: { big: 'x'.repeat(300_000) } }, d)).status, 413);
});

test('a one-time coupon gives paid days once, to one account', async () => {
  const { d, signIn } = setup();
  const made = await createCoupon({ days: 30 }, d);
  assert.ok(made.body.ok);
  const code = made.body.code;
  assert.match(code, /^SB[A-Z2-9]{12}$/);

  const a = await signIn('a@b.co');
  const used = await redeemCoupon(a.user, { code: ` ${code.toLowerCase().slice(0, 6)}-${code.toLowerCase().slice(6)} ` }, d);
  assert.ok(used.body.ok, 'typing it in lower case with a dash still works');
  assert.equal(used.body.user.plan, 'pro');
  assert.equal(used.body.user.proSource, 'coupon');
  assert.equal(used.body.user.proUntil, Math.floor(d.now!() / 1000) + 30 * 86400);

  // The same account cannot use it twice, and a second account cannot use it at all.
  const again = await redeemCoupon((await userFor(a.token, d))!, { code }, d);
  assert.ok(!again.body.ok && again.body.error === 'coupon_used_by_you');
  const b = await signIn('b@b.co');
  const other = await redeemCoupon(b.user, { code }, d);
  assert.ok(!other.body.ok && other.body.error === 'coupon_invalid');
  assert.equal((await userFor(b.token, d))!.pro_until, null);
});

test('coupon: unknown, expired and malformed codes all fail without giving anything away', async () => {
  const { d, signIn, tick } = setup();
  const a = await signIn('a@b.co');
  const unknown = await redeemCoupon(a.user, { code: 'SBNOTAREALCODE' }, d);
  assert.ok(!unknown.body.ok && unknown.body.error === 'coupon_invalid');
  assert.equal((await redeemCoupon(a.user, { code: 'x' }, d)).status, 400);
  const made = await createCoupon({ days: 7, validDays: 1 }, d);
  assert.ok(made.body.ok);
  tick(60 * 25);
  const late = await redeemCoupon(a.user, { code: made.body.code }, d);
  assert.ok(!late.body.ok && late.body.error === 'coupon_invalid' && late.body.message === (unknown.body as { message: string }).message);
  assert.equal(cleanCoupon('sb-ab12 cd'), 'SBAB12CD');
});

test('coupon: days stack on paid time already there; a named code cannot be made twice', async () => {
  const { d, signIn } = setup();
  const a = await signIn('a@b.co');
  const one = await createCoupon({ days: 10, code: 'LAUNCH2026', maxUses: 2 }, d);
  const two = await createCoupon({ days: 5 }, d);
  assert.ok(one.body.ok && two.body.ok);
  assert.equal((await createCoupon({ code: 'launch-2026' }, d)).status, 409);
  await redeemCoupon(a.user, { code: one.body.code }, d);
  const r = await redeemCoupon((await userFor(a.token, d))!, { code: two.body.code }, d);
  assert.ok(r.body.ok);
  assert.equal(r.body.user.proUntil, Math.floor(d.now!() / 1000) + 15 * 86400);
  // The two-use code still has one use left for someone else.
  const b = await signIn('b@b.co');
  assert.ok((await redeemCoupon(b.user, { code: 'LAUNCH2026' }, d)).body.ok);
  const c = await signIn('c@b.co');
  assert.ok(!(await redeemCoupon(c.user, { code: 'LAUNCH2026' }, d)).body.ok);
});

test('deleting an account removes the person and everything kept about them', async () => {
  const { d, signIn } = setup();
  const a = await signIn('a@b.co');
  await writeProgress(a.user, { data: { xp: 1 }, rounds: 1 }, d);
  const made = await createCoupon({ days: 3 }, d);
  assert.ok(made.body.ok);
  await redeemCoupon(a.user, { code: made.body.code }, d);
  await deleteAccount(a.user, d);
  const db = (d.db as ReturnType<typeof testDb>).raw;
  for (const table of ['users', 'sessions', 'progress', 'coupon_uses', 'login_codes']) {
    assert.equal((db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get() as { n: number }).n, 0, table);
  }
  assert.equal(await userFor(a.token, d), null);
});
