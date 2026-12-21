import { test } from 'node:test';
import assert from 'node:assert/strict';
import { finishSignIn, startSignIn, userFor, createCoupon, redeemCoupon, type AccountDeps, type User } from './account.ts';
import { testDb } from './account.test.ts';
import { billingState, createCheckout, createPortal, handleWebhook, sign, verifyWebhook, type BillingEnv } from './billing.ts';

const SECRET = 'whsec_' + Buffer.from('a-test-signing-key-of-32-bytes!!').toString('base64');
const ENV: BillingEnv = { DODO_API_KEY: 'dodo_test_x', DODO_WEBHOOK_SECRET: SECRET, DODO_PRODUCT_ID: 'pdt_pro', BILLING_RETURN_URL: 'https://example.com/thanks' };
const NOW = Date.UTC(2026, 11, 21, 10, 0, 0);
const nowS = Math.floor(NOW / 1000);

async function setup() {
  const codes: string[] = [];
  const d: AccountDeps = { db: testDb(), mail: async (_to, _s, text) => (codes.push(/(\d{6})/.exec(text)![1]), true), pepper: 'p', devAuth: false, now: () => NOW };
  await startSignIn({ email: 'buyer@example.com' }, d);
  const r = await finishSignIn({ email: 'buyer@example.com', code: codes[0] }, d);
  assert.ok(r.body.ok);
  const token = r.body.token;
  const me = async () => (await userFor(token, d)) as User;
  return { d, me };
}

async function send(d: AccountDeps, id: string, event: unknown, over: { secret?: string; timestamp?: number } = {}) {
  const raw = JSON.stringify(event);
  const timestamp = String(over.timestamp ?? nowS);
  const signature = `v1,${await sign(over.secret ?? SECRET, id, timestamp, raw)}`;
  return handleWebhook(raw, { id, timestamp, signature }, ENV, d);
}

const sub = (type: string, userId: string, over: Record<string, unknown> = {}) => ({
  business_id: 'bus_1',
  type,
  timestamp: new Date(NOW).toISOString(),
  data: { payload_type: 'Subscription', subscription_id: 'sub_1', status: 'active', product_id: 'pdt_pro', next_billing_date: new Date(NOW + 30 * 86400_000).toISOString(), customer: { customer_id: 'cus_1', email: 'buyer@example.com', name: 'B' }, metadata: { user_id: userId }, ...over },
});

test('billing is off until all three Dodo settings are present', () => {
  assert.equal(billingState({}), 'off');
  assert.equal(billingState({ DODO_API_KEY: 'k', DODO_PRODUCT_ID: 'p' }), 'off');
  assert.equal(billingState(ENV), 'test');
  assert.equal(billingState({ ...ENV, DODO_MODE: 'live' }), 'live');
});

test('checkout asks Dodo for a payment page for this account', async () => {
  const { me } = await setup();
  const user = await me();
  const calls: { url: string; init: RequestInit }[] = [];
  const fake = (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return new Response(JSON.stringify({ session_id: 'cks_1', checkout_url: 'https://test.checkout.dodopayments.com/session/cks_1' }), { status: 200 });
  }) as unknown as typeof fetch;
  const r = await createCheckout(user, ENV, fake);
  assert.ok(r.body.ok);
  assert.equal(r.body.url, 'https://test.checkout.dodopayments.com/session/cks_1');
  assert.equal(calls[0].url, 'https://test.dodopayments.com/checkouts');
  assert.equal((calls[0].init.headers as Record<string, string>).authorization, 'Bearer dodo_test_x');
  assert.deepEqual(JSON.parse(calls[0].init.body as string), { product_cart: [{ product_id: 'pdt_pro', quantity: 1 }], customer: { email: 'buyer@example.com' }, return_url: 'https://example.com/thanks', metadata: { user_id: user.id } });
  // Live mode goes to the live site.
  await createCheckout(user, { ...ENV, DODO_MODE: 'live' }, fake);
  assert.equal(calls[1].url, 'https://live.dodopayments.com/checkouts');
});

test('checkout fails kindly when billing is off or Dodo does not answer', async () => {
  const { me } = await setup();
  assert.equal((await createCheckout(await me(), {})).status, 503);
  const down = (async () => new Response('no', { status: 500 })) as unknown as typeof fetch;
  assert.equal((await createCheckout(await me(), ENV, down)).status, 502);
  const odd = (async () => new Response(JSON.stringify({ checkout_url: 'javascript:alert(1)' }), { status: 200 })) as unknown as typeof fetch;
  assert.equal((await createCheckout(await me(), ENV, odd)).status, 502);
  assert.equal((await createPortal(await me(), ENV, down)).status, 400, 'no subscription yet');
});

test('a signed "active" event gives paid access until the next billing date', async () => {
  const { d, me } = await setup();
  const r = await send(d, 'evt_1', sub('subscription.active', (await me()).id));
  assert.deepEqual(r, { status: 200, body: { ok: true, note: 'applied subscription.active' } });
  const u = await me();
  assert.equal(u.pro_source, 'dodo');
  assert.equal(u.billing_status, 'active');
  assert.equal(u.billing_customer_id, 'cus_1');
  assert.equal(u.billing_subscription_id, 'sub_1');
  assert.equal(u.pro_until, nowS + 32 * 86400, 'the billing date plus two days of grace');
});

test('a webhook with a bad signature, an old timestamp or no headers changes nothing', async () => {
  const { d, me } = await setup();
  const event = sub('subscription.active', (await me()).id);
  assert.equal((await send(d, 'evt_1', event, { secret: 'whsec_' + Buffer.from('some-other-key').toString('base64') })).status, 401);
  assert.equal((await send(d, 'evt_2', event, { timestamp: nowS - 600 })).status, 401);
  assert.equal((await handleWebhook(JSON.stringify(event), { id: null, timestamp: null, signature: null }, ENV, d)).status, 401);
  // A body changed after signing fails too.
  const raw = JSON.stringify(event);
  const signature = `v1,${await sign(SECRET, 'evt_3', String(nowS), raw)}`;
  assert.equal((await handleWebhook(raw.replace('buyer@', 'thief@'), { id: 'evt_3', timestamp: String(nowS), signature }, ENV, d)).status, 401);
  assert.equal((await me()).pro_until, null);
  assert.equal(await verifyWebhook(SECRET, { id: 'a', timestamp: String(nowS), signature: `v0,zzz v1,${await sign(SECRET, 'a', String(nowS), 'x')}` }, 'x', nowS), true, 'any v1 signature in the list may match');
});

test('the same event delivered twice is applied once', async () => {
  const { d, me } = await setup();
  const id = (await me()).id;
  await send(d, 'evt_1', sub('subscription.active', id));
  const again = await send(d, 'evt_1', sub('subscription.expired', id));
  assert.equal(again.body.note, 'already handled');
  assert.equal((await me()).billing_status, 'active');
});

test('a renewal moves the date on; a failed payment ends access; a cancel lets paid time run out', async () => {
  const { d, me } = await setup();
  const id = (await me()).id;
  await send(d, 'evt_1', sub('subscription.active', id));
  await send(d, 'evt_2', sub('subscription.renewed', id, { next_billing_date: new Date(NOW + 60 * 86400_000).toISOString() }));
  assert.equal((await me()).pro_until, nowS + 62 * 86400);

  await send(d, 'evt_3', sub('subscription.cancelled', id, { status: 'cancelled' }));
  assert.equal((await me()).pro_until, nowS + 62 * 86400);
  assert.equal((await me()).billing_status, 'cancelled');

  await send(d, 'evt_4', sub('subscription.on_hold', id, { status: 'on_hold' }));
  assert.equal((await me()).pro_until, nowS);
});

test('a payment problem does not take away time that came from a coupon', async () => {
  const { d, me } = await setup();
  const made = await createCoupon({ days: 30 }, d);
  assert.ok(made.body.ok);
  await redeemCoupon(await me(), { code: made.body.code }, d);
  await send(d, 'evt_1', sub('subscription.failed', (await me()).id, { status: 'failed' }));
  const u = await me();
  assert.equal(u.pro_until, nowS + 30 * 86400);
  assert.equal(u.pro_source, 'coupon');
});

test('events for another product, another kind or an unknown person are accepted and ignored', async () => {
  const { d, me } = await setup();
  const id = (await me()).id;
  assert.equal((await send(d, 'evt_1', sub('subscription.active', id, { product_id: 'pdt_other' }))).body.note, 'other product');
  assert.equal((await send(d, 'evt_2', { type: 'payment.succeeded', data: {} })).body.note, 'ignored');
  assert.equal((await send(d, 'evt_3', sub('subscription.active', 'nobody', { customer: { customer_id: 'c', email: 'stranger@example.com' } }))).body.note, 'no matching account');
  assert.equal((await me()).pro_until, null);
  // With no user id in the metadata, the account is found by the buyer's email.
  assert.equal((await send(d, 'evt_4', sub('subscription.active', id, { metadata: {} }))).body.note, 'applied subscription.active');
  assert.equal((await me()).pro_source, 'dodo');
});
