-- Accounts, sessions, saved progress, subscriptions and coupons.
-- Times are Unix seconds. Emails are stored lower-case.

CREATE TABLE users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  created_at INTEGER NOT NULL,
  -- Paid access runs until this time, whatever granted it. NULL means never paid.
  pro_until INTEGER,
  -- 'coupon' or 'dodo'
  pro_source TEXT,
  billing_customer_id TEXT,
  billing_subscription_id TEXT,
  billing_status TEXT
);

-- One-time sign-in codes. Only a hash of the code is kept.
CREATE TABLE login_codes (
  email TEXT PRIMARY KEY,
  code_hash TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  -- For the limit on how many codes one address can ask for.
  sent_count INTEGER NOT NULL DEFAULT 1,
  window_start INTEGER NOT NULL
);

-- Signed-in phones. Only a hash of the token is kept.
CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX sessions_user ON sessions(user_id);

-- The learner's progress, as the app's own JSON, so it follows them to a new phone.
CREATE TABLE progress (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  data TEXT NOT NULL,
  rounds INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL
);

-- Codes that give paid access for a number of days. Only a hash of the code is kept.
CREATE TABLE coupons (
  code_hash TEXT PRIMARY KEY,
  days INTEGER NOT NULL,
  max_uses INTEGER NOT NULL DEFAULT 1,
  used INTEGER NOT NULL DEFAULT 0,
  expires_at INTEGER,
  note TEXT,
  created_at INTEGER NOT NULL
);

CREATE TABLE coupon_uses (
  code_hash TEXT NOT NULL REFERENCES coupons(code_hash),
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  used_at INTEGER NOT NULL,
  PRIMARY KEY (code_hash, user_id)
);

-- Payment events already handled, so a webhook sent twice is applied once.
CREATE TABLE billing_events (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL,
  received_at INTEGER NOT NULL
);
