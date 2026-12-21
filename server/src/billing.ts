// Subscriptions through Dodo Payments, as read from docs.dodopayments.com on 21 Dec 2026:
//   POST {base}/checkouts                                    -> { session_id, checkout_url }
//   POST {base}/customers/{id}/customer-portal/session       -> { link }
//   Webhooks follow the Standard Webhooks spec: headers webhook-id, webhook-timestamp and
//   webhook-signature; the signed text is "{id}.{timestamp}.{raw body}", HMAC-SHA256, base64;
//   a secret starting "whsec_" is base64 after that prefix.
// None of this has been run against Dodo itself: there are no keys yet. The tests sign their
// own webhooks with the same scheme.
import type { AccountDeps, Reply, User } from './account.ts';

export type BillingEnv = {
  DODO_API_KEY?: string;
  DODO_WEBHOOK_SECRET?: string;
  DODO_PRODUCT_ID?: string;
  // "live" uses live.dodopayments.com. Anything else uses the test site.
  DODO_MODE?: string;
  // Where Dodo sends the buyer after paying: a page on the website.
  BILLING_RETURN_URL?: string;
};

export type BillingState = 'off' | 'test' | 'live';

export function billingState(env: BillingEnv): BillingState {
  if (!env.DODO_API_KEY || !env.DODO_PRODUCT_ID || !env.DODO_WEBHOOK_SECRET) return 'off';
  return env.DODO_MODE === 'live' ? 'live' : 'test';
}

const base = (env: BillingEnv) => (env.DODO_MODE === 'live' ? 'https://live.dodopayments.com' : 'https://test.dodopayments.com');
const fail = (status: number, error: string, message: string): Reply<never> => ({ status, body: { ok: false, error, message } });
const OFF = () => fail(503, 'billing_off', 'Payments are not open yet.');

type Fetch = typeof fetch;

async function dodo(env: BillingEnv, path: string, init: RequestInit, doFetch: Fetch): Promise<Record<string, unknown> | null> {
  try {
    const res = await doFetch(`${base(env)}${path}`, { ...init, headers: { authorization: `Bearer ${env.DODO_API_KEY}`, 'content-type': 'application/json' } });
    if (!res.ok) return null;
    return (await res.json()) as Record<string, unknown>;
  } catch {
    return null;
  }
}

// Starts a purchase for the signed-in account and returns the page where they pay.
export async function createCheckout(user: User, env: BillingEnv, doFetch: Fetch = fetch): Promise<Reply<{ url: string }>> {
  if (billingState(env) === 'off') return OFF();
  const body = {
    product_cart: [{ product_id: env.DODO_PRODUCT_ID, quantity: 1 }],
    customer: user.billing_customer_id ? { customer_id: user.billing_customer_id } : { email: user.email },
    return_url: env.BILLING_RETURN_URL || undefined,
    // The webhook finds the account by this, not by the email typed at checkout.
    metadata: { user_id: user.id },
  };
  const out = await dodo(env, '/checkouts', { method: 'POST', body: JSON.stringify(body) }, doFetch);
  const url = out?.checkout_url;
  if (typeof url !== 'string' || !url.startsWith('https://')) return fail(502, 'billing_failed', 'The payment page could not be opened. Please try again in a minute.');
  return { status: 200, body: { ok: true, url } };
}

// A page where the subscriber changes their card or cancels.
export async function createPortal(user: User, env: BillingEnv, doFetch: Fetch = fetch): Promise<Reply<{ url: string }>> {
  if (billingState(env) === 'off') return OFF();
  if (!user.billing_customer_id) return fail(400, 'no_subscription', 'There is no subscription on this account.');
  const out = await dodo(env, `/customers/${encodeURIComponent(user.billing_customer_id)}/customer-portal/session`, { method: 'POST' }, doFetch);
  const url = out?.link;
  if (typeof url !== 'string' || !url.startsWith('https://')) return fail(502, 'billing_failed', 'The subscription page could not be opened. Please try again in a minute.');
  return { status: 200, body: { ok: true, url } };
}

function b64ToBytes(b64: string): Uint8Array<ArrayBuffer> {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function bytesToB64(bytes: ArrayBuffer): string {
  let s = '';
  for (const b of new Uint8Array(bytes)) s += String.fromCharCode(b);
  return btoa(s);
}

export async function sign(secret: string, id: string, timestamp: string, rawBody: string): Promise<string> {
  const keyBytes: Uint8Array<ArrayBuffer> = secret.startsWith('whsec_') ? b64ToBytes(secret.slice(6)) : new Uint8Array(new TextEncoder().encode(secret));
  const key = await crypto.subtle.importKey('raw', keyBytes, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return bytesToB64(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${id}.${timestamp}.${rawBody}`)));
}

function sameText(a: string, b: string): boolean {
  // Compares every character whatever happens, so timing tells an attacker nothing.
  let diff = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return diff === 0;
}

const TOLERANCE_SECONDS = 5 * 60;

export async function verifyWebhook(secret: string, headers: { id: string | null; timestamp: string | null; signature: string | null }, rawBody: string, nowSeconds: number): Promise<boolean> {
  if (!headers.id || !headers.timestamp || !headers.signature) return false;
  const t = Number(headers.timestamp);
  if (!Number.isFinite(t) || Math.abs(nowSeconds - t) > TOLERANCE_SECONDS) return false;
  const expected = await sign(secret, headers.id, headers.timestamp, rawBody);
  // The header may carry several signatures, space separated, each "v1,<base64>".
  return headers.signature.split(' ').some((part) => {
    const [version, value] = part.split(',');
    return version === 'v1' && typeof value === 'string' && sameText(value, expected);
  });
}

const ENDS_ACCESS = new Set(['subscription.on_hold', 'subscription.failed', 'subscription.expired', 'subscription.paused']);
const KEEPS_ACCESS = new Set(['subscription.active', 'subscription.renewed', 'subscription.updated', 'subscription.plan_changed', 'subscription.unpaused']);
// Paid time runs a little past the billing date, so a renewal that lands late does not lock anyone out.
const GRACE_SECONDS = 2 * 86400;

// Handles one webhook from Dodo. Access is only ever granted here, from a signed event,
// never from the page the buyer lands on after paying.
export async function handleWebhook(rawBody: string, headers: { id: string | null; timestamp: string | null; signature: string | null }, env: BillingEnv, d: AccountDeps): Promise<{ status: number; body: { ok: boolean; note: string } }> {
  if (!env.DODO_WEBHOOK_SECRET) return { status: 503, body: { ok: false, note: 'billing is off' } };
  const now = Math.floor((d.now ?? Date.now)() / 1000);
  if (!(await verifyWebhook(env.DODO_WEBHOOK_SECRET, headers, rawBody, now))) return { status: 401, body: { ok: false, note: 'bad signature' } };

  let event: { type?: unknown; data?: Record<string, unknown> };
  try {
    event = JSON.parse(rawBody);
  } catch {
    return { status: 400, body: { ok: false, note: 'bad json' } };
  }
  const type = typeof event.type === 'string' ? event.type : '';
  const data = event.data ?? {};

  // The same event sent twice is applied once.
  const firstTime = await d.db.run('INSERT INTO billing_events (id, type, received_at) VALUES (?, ?, ?) ON CONFLICT(id) DO NOTHING', headers.id, type, now);
  if (firstTime.changes !== 1) return { status: 200, body: { ok: true, note: 'already handled' } };

  if (!type.startsWith('subscription.')) return { status: 200, body: { ok: true, note: 'ignored' } };
  if (env.DODO_PRODUCT_ID && typeof data.product_id === 'string' && data.product_id !== env.DODO_PRODUCT_ID) return { status: 200, body: { ok: true, note: 'other product' } };

  const customer = (data.customer ?? {}) as { customer_id?: unknown; email?: unknown };
  const metadata = (data.metadata ?? {}) as { user_id?: unknown };
  const email = typeof customer.email === 'string' ? customer.email.trim().toLowerCase() : null;
  let user = typeof metadata.user_id === 'string' ? await d.db.first<User>('SELECT * FROM users WHERE id = ?', metadata.user_id) : null;
  if (!user && email) user = await d.db.first<User>('SELECT * FROM users WHERE email = ?', email);
  if (!user) return { status: 200, body: { ok: true, note: 'no matching account' } };

  const status = typeof data.status === 'string' ? data.status : type.slice('subscription.'.length);
  const subscriptionId = typeof data.subscription_id === 'string' ? data.subscription_id : user.billing_subscription_id;
  const customerId = typeof customer.customer_id === 'string' ? customer.customer_id : user.billing_customer_id;
  const nextBilling = typeof data.next_billing_date === 'string' ? Math.floor(Date.parse(data.next_billing_date) / 1000) : NaN;

  let proUntil = user.pro_until;
  let proSource = user.pro_source;
  if (KEEPS_ACCESS.has(type) && status === 'active' && Number.isFinite(nextBilling)) {
    // Never shortens time the account already has, for example from a coupon.
    proUntil = Math.max(user.pro_until ?? 0, nextBilling + GRACE_SECONDS);
    proSource = 'dodo';
  } else if (ENDS_ACCESS.has(type) && user.pro_source === 'dodo') {
    proUntil = Math.min(user.pro_until ?? now, now);
  }
  // "cancelled" changes nothing here: the time already paid for runs out by itself.

  await d.db.run('UPDATE users SET pro_until = ?, pro_source = ?, billing_customer_id = ?, billing_subscription_id = ?, billing_status = ? WHERE id = ?', proUntil, proSource, customerId, subscriptionId, status, user.id);
  return { status: 200, body: { ok: true, note: `applied ${type}` } };
}
