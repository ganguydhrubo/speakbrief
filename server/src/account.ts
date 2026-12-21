// Accounts: sign-in by a one-time code sent by email, sessions, saved progress, coupons.
// Everything here talks to the database through the small Db interface below, so the same
// code runs on Cloudflare D1 in the Worker and on SQLite in the tests.

export type Db = {
  run(sql: string, ...params: unknown[]): Promise<{ changes: number }>;
  first<T>(sql: string, ...params: unknown[]): Promise<T | null>;
};

export type Mailer = (to: string, subject: string, text: string) => Promise<boolean>;

export type AccountDeps = {
  db: Db;
  // Null when no mail service is set up.
  mail: Mailer | null;
  // Mixed into every hash so a copy of the database alone cannot be used to test guesses.
  pepper: string;
  // True only on a developer's machine: the sign-in code is returned in the reply instead of
  // being emailed. The Worker refuses to turn this on when a mail key is present.
  devAuth: boolean;
  now?: () => number;
  randomCode?: () => string;
};

export type User = {
  id: string;
  email: string;
  created_at: number;
  pro_until: number | null;
  pro_source: string | null;
  billing_customer_id: string | null;
  billing_subscription_id: string | null;
  billing_status: string | null;
};

export type PublicUser = { email: string; plan: 'free' | 'pro'; proUntil: number | null; proSource: string | null; billingStatus: string | null };

export type Reply<T> = { status: number; body: ({ ok: true } & T) | { ok: false; error: string; message: string } };

const CODE_MINUTES = 10;
const CODE_TRIES = 5;
const CODES_PER_WINDOW = 4;
const WINDOW_MINUTES = 30;
const SESSION_DAYS = 90;

const seconds = (d: AccountDeps) => Math.floor((d.now ?? Date.now)() / 1000);
const fail = (status: number, error: string, message: string): Reply<never> => ({ status, body: { ok: false, error, message } });

export async function sha256(text: string): Promise<string> {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function randomHex(bytes: number): string {
  return [...crypto.getRandomValues(new Uint8Array(bytes))].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function sixDigits(): string {
  // Rejection sampling, so every code from 000000 to 999999 is equally likely.
  for (;;) {
    const n = crypto.getRandomValues(new Uint32Array(1))[0];
    if (n < 4_294_000_000) return String(n % 1_000_000).padStart(6, '0');
  }
}

export function cleanEmail(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  const e = v.trim().toLowerCase();
  return e.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e) ? e : null;
}

export function publicUser(u: User, now: number): PublicUser {
  const pro = u.pro_until !== null && u.pro_until > now;
  return { email: u.email, plan: pro ? 'pro' : 'free', proUntil: pro ? u.pro_until : null, proSource: pro ? u.pro_source : null, billingStatus: u.billing_status };
}

// Step 1 of sign-in: make a code and send it.
export async function startSignIn(body: unknown, d: AccountDeps): Promise<Reply<{ sent: true; devCode?: string }>> {
  const email = cleanEmail((body as { email?: unknown } | null)?.email);
  if (!email) return fail(400, 'bad_email', 'That does not look like an email address.');
  if (!d.mail && !d.devAuth) return fail(503, 'mail_off', 'Sign-in by email is not set up yet.');

  const now = seconds(d);
  const old = await d.db.first<{ sent_count: number; window_start: number }>('SELECT sent_count, window_start FROM login_codes WHERE email = ?', email);
  const sameWindow = old !== null && now - old.window_start < WINDOW_MINUTES * 60;
  if (sameWindow && old.sent_count >= CODES_PER_WINDOW) return fail(429, 'too_many_codes', 'Too many codes were asked for. Please wait half an hour and try again.');

  const code = (d.randomCode ?? sixDigits)();
  await d.db.run(
    `INSERT INTO login_codes (email, code_hash, expires_at, attempts, sent_count, window_start) VALUES (?, ?, ?, 0, ?, ?)
     ON CONFLICT(email) DO UPDATE SET code_hash = excluded.code_hash, expires_at = excluded.expires_at, attempts = 0, sent_count = excluded.sent_count, window_start = excluded.window_start`,
    email,
    await sha256(`${d.pepper}:code:${email}:${code}`),
    now + CODE_MINUTES * 60,
    sameWindow ? old.sent_count + 1 : 1,
    sameWindow ? old.window_start : now,
  );

  if (d.mail) {
    const sent = await d.mail(email, `${code} is your SpeakBrief sign-in code`, `Your SpeakBrief sign-in code is ${code}.\n\nIt works for ${CODE_MINUTES} minutes. If you did not ask for it, you can ignore this email.`);
    if (!sent) return fail(502, 'mail_failed', 'The email could not be sent. Please try again in a minute.');
    return { status: 200, body: { ok: true, sent: true } };
  }
  return { status: 200, body: { ok: true, sent: true, devCode: code } };
}

// Step 2 of sign-in: check the code and open a session.
export async function finishSignIn(body: unknown, d: AccountDeps): Promise<Reply<{ token: string; user: PublicUser; isNew: boolean }>> {
  const b = (body ?? {}) as { email?: unknown; code?: unknown };
  const email = cleanEmail(b.email);
  const code = typeof b.code === 'string' ? b.code.replace(/\D/g, '') : '';
  if (!email || code.length !== 6) return fail(400, 'bad_code', 'Enter the six-digit code from the email.');

  const now = seconds(d);
  const row = await d.db.first<{ code_hash: string; expires_at: number; attempts: number }>('SELECT code_hash, expires_at, attempts FROM login_codes WHERE email = ?', email);
  if (!row || row.expires_at < now) return fail(400, 'code_expired', 'That code has run out. Ask for a new one.');
  if (row.attempts >= CODE_TRIES) return fail(429, 'code_locked', 'Too many tries with that code. Ask for a new one.');
  if (row.code_hash !== (await sha256(`${d.pepper}:code:${email}:${code}`))) {
    await d.db.run('UPDATE login_codes SET attempts = attempts + 1 WHERE email = ?', email);
    return fail(400, 'bad_code', 'That code does not match. Check the email and try again.');
  }
  // A code works once.
  await d.db.run('DELETE FROM login_codes WHERE email = ?', email);

  let user = await d.db.first<User>('SELECT * FROM users WHERE email = ?', email);
  const isNew = user === null;
  if (!user) {
    await d.db.run('INSERT INTO users (id, email, created_at) VALUES (?, ?, ?)', randomHex(16), email, now);
    user = (await d.db.first<User>('SELECT * FROM users WHERE email = ?', email))!;
  }
  const token = randomHex(32);
  await d.db.run('INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)', await sha256(`${d.pepper}:session:${token}`), user.id, now, now + SESSION_DAYS * 86400);
  await d.db.run('DELETE FROM sessions WHERE expires_at < ?', now);
  return { status: 200, body: { ok: true, token, user: publicUser(user, now), isNew } };
}

export function bearer(header: string | null): string | null {
  const m = /^Bearer ([0-9a-f]{64})$/.exec(header ?? '');
  return m ? m[1] : null;
}

export async function userFor(token: string | null, d: AccountDeps): Promise<User | null> {
  if (!token) return null;
  return d.db.first<User>('SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires_at > ?', await sha256(`${d.pepper}:session:${token}`), seconds(d));
}

export async function signOut(token: string | null, d: AccountDeps): Promise<void> {
  if (token) await d.db.run('DELETE FROM sessions WHERE token_hash = ?', await sha256(`${d.pepper}:session:${token}`));
}

// Removes the account and everything kept about it.
export async function deleteAccount(user: User, d: AccountDeps): Promise<void> {
  await d.db.run('DELETE FROM coupon_uses WHERE user_id = ?', user.id);
  await d.db.run('DELETE FROM progress WHERE user_id = ?', user.id);
  await d.db.run('DELETE FROM sessions WHERE user_id = ?', user.id);
  await d.db.run('DELETE FROM login_codes WHERE email = ?', user.email);
  await d.db.run('DELETE FROM users WHERE id = ?', user.id);
}

const MAX_PROGRESS_BYTES = 200_000;

export async function readProgress(user: User, d: AccountDeps): Promise<{ data: unknown; rounds: number; updatedAt: number } | null> {
  const row = await d.db.first<{ data: string; rounds: number; updated_at: number }>('SELECT data, rounds, updated_at FROM progress WHERE user_id = ?', user.id);
  return row ? { data: JSON.parse(row.data), rounds: row.rounds, updatedAt: row.updated_at } : null;
}

export async function writeProgress(user: User, body: unknown, d: AccountDeps): Promise<Reply<{ updatedAt: number }>> {
  const b = (body ?? {}) as { data?: unknown; rounds?: unknown };
  if (typeof b.data !== 'object' || b.data === null) return fail(400, 'bad_request', 'There is no progress to save.');
  const text = JSON.stringify(b.data);
  if (text.length > MAX_PROGRESS_BYTES) return fail(413, 'too_large', 'That is too much to save.');
  const rounds = typeof b.rounds === 'number' && Number.isFinite(b.rounds) ? Math.max(0, Math.floor(b.rounds)) : 0;
  const now = seconds(d);
  await d.db.run(
    'INSERT INTO progress (user_id, data, rounds, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET data = excluded.data, rounds = excluded.rounds, updated_at = excluded.updated_at',
    user.id,
    text,
    rounds,
    now,
  );
  return { status: 200, body: { ok: true, updatedAt: now } };
}

export function cleanCoupon(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  const c = v.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  return c.length >= 6 && c.length <= 40 ? c : null;
}

// Makes a coupon. Only the owner can call this (the Worker checks the admin token).
export async function createCoupon(body: unknown, d: AccountDeps): Promise<Reply<{ code: string; days: number; maxUses: number; expiresAt: number | null }>> {
  const b = (body ?? {}) as { days?: unknown; maxUses?: unknown; validDays?: unknown; note?: unknown; code?: unknown };
  const days = typeof b.days === 'number' && b.days >= 1 && b.days <= 3660 ? Math.floor(b.days) : 30;
  const maxUses = typeof b.maxUses === 'number' && b.maxUses >= 1 && b.maxUses <= 100000 ? Math.floor(b.maxUses) : 1;
  const now = seconds(d);
  const expiresAt = typeof b.validDays === 'number' && b.validDays > 0 ? now + Math.floor(b.validDays) * 86400 : null;
  // Letters and digits that cannot be mistaken for each other when read aloud or typed.
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const made = [...crypto.getRandomValues(new Uint8Array(12))].map((x) => alphabet[x % alphabet.length]).join('');
  const code = cleanCoupon(b.code) ?? `SB${made}`;
  const existing = await d.db.first<{ code_hash: string }>('SELECT code_hash FROM coupons WHERE code_hash = ?', await sha256(`${d.pepper}:coupon:${code}`));
  if (existing) return fail(409, 'exists', 'A coupon with that code already exists.');
  await d.db.run('INSERT INTO coupons (code_hash, days, max_uses, used, expires_at, note, created_at) VALUES (?, ?, ?, 0, ?, ?, ?)', await sha256(`${d.pepper}:coupon:${code}`), days, maxUses, expiresAt, typeof b.note === 'string' ? b.note.slice(0, 200) : null, now);
  return { status: 200, body: { ok: true, code, days, maxUses, expiresAt } };
}

// Uses a coupon for the signed-in account. A one-time coupon works once, for one account.
export async function redeemCoupon(user: User, body: unknown, d: AccountDeps): Promise<Reply<{ user: PublicUser; days: number }>> {
  const code = cleanCoupon((body as { code?: unknown } | null)?.code);
  if (!code) return fail(400, 'bad_coupon', 'That code does not look right. Check it and try again.');
  const hash = await sha256(`${d.pepper}:coupon:${code}`);
  const now = seconds(d);
  const c = await d.db.first<{ days: number; max_uses: number; used: number; expires_at: number | null }>('SELECT days, max_uses, used, expires_at FROM coupons WHERE code_hash = ?', hash);
  // The same reply for "no such code" and "used up", so codes cannot be probed.
  const gone = fail(400, 'coupon_invalid', 'That code is not valid or has already been used.');
  if (!c || (c.expires_at !== null && c.expires_at < now)) return gone;
  if (await d.db.first('SELECT 1 AS x FROM coupon_uses WHERE code_hash = ? AND user_id = ?', hash, user.id)) return fail(400, 'coupon_used_by_you', 'You have already used this code.');
  // The count goes up only while there is room, in one statement, so two people redeeming the
  // last use at the same moment cannot both get it.
  const claim = await d.db.run('UPDATE coupons SET used = used + 1 WHERE code_hash = ? AND used < max_uses', hash);
  if (claim.changes !== 1) return gone;
  await d.db.run('INSERT INTO coupon_uses (code_hash, user_id, used_at) VALUES (?, ?, ?)', hash, user.id, now);
  // Days are added on top of any paid time the account already has.
  const from = user.pro_until !== null && user.pro_until > now ? user.pro_until : now;
  await d.db.run('UPDATE users SET pro_until = ?, pro_source = COALESCE(CASE WHEN pro_until > ? THEN pro_source END, ?) WHERE id = ?', from + c.days * 86400, now, 'coupon', user.id);
  const fresh = (await d.db.first<User>('SELECT * FROM users WHERE id = ?', user.id))!;
  return { status: 200, body: { ok: true, user: publicUser(fresh, now), days: c.days } };
}
