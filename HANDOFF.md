# SpeakBrief: handoff

Written 21 December 2026. This file describes the product exactly as it is in this repository. Nothing here is planned-as-if-built: each feature is marked **Verified**, **Built, not verified**, or **Not built**. "Verified" means a test or a run on the emulator showed it working; the evidence is named.

- Project folder: `C:\sb` (a short path is required for the Android build on Windows; the old folder `C:\Users\Dhrubo\projects\speakbrief` holds only a note pointing here)
- Repository: https://github.com/ganguydhrubo/speakbrief (public, branch `main`)
- Working name: SpeakBrief. The owner has not picked a final name; five candidates are in `RESEARCH.md`.
- The website is a separate job for a separate builder. Its brief is `WEBSITE_BUILD.md`.

`RESEARCH.md` and `PLAN.md` were written at the start. The owner changed the product afterwards (accounts, payments, engine-first, international). Where they differ from this file, this file is right.

---

## 1. What the product is

A mobile app (Android first) that teaches people to explain a job to an AI by speaking. One round takes two to four minutes:

1. A mission card gives a real situation.
2. The learner speaks a brief (or types it).
3. The app shows what an AI makes from a brief like that.
4. The brief is scored on eight parts, with the learner's own words quoted.
5. The learner tries again.
6. The first and second results are shown side by side with the score change.
7. A model brief is read aloud.
8. One line to remember, streak and points.

Promise: "Say it once, get it right."

### The skill model

Eight parts of a brief, each scored 0 to 3: Goal, Context, Reader, Output, Limits, Example, Done check, Order.
Six conversation skills: Answer well, Correct without restarting, Break it down, Steer the AI, Check the result, Brief a team.
The scoring rule for every level is in `shared/prompt.ts` (`RUBRIC`).

---

## 2. Architecture and wiring

```
app/      Expo SDK 58, React Native 0.88, TypeScript. Android first; iOS-ready code, never built for iOS.
shared/   Skill model, trained engine, coach prompt, reply checker, AI provider calls.
          Plain TypeScript with no dependencies. Imported by the app, the server and the tests.
server/   One Cloudflare Worker: accounts, saved progress, coupons, payments, the shared AI coach.
          Database: Cloudflare D1 (SQLite). Daily counters: a Durable Object.
content/  60 lessons as JSON, six tracks of ten.
eval/     Labelled briefs, the engine trainer, measurement reports.
scripts/  Content checker, server and account smoke tests, emulator proof runs, icon maker.
proof/    Screenshots from the emulator runs. Open proof/index.html.
```

### Who scores a round (the routing rule, `app/src/coach.ts`)

1. If the learner connected their own AI, every round goes to it, straight from the phone to the provider.
2. Otherwise a **lesson** is scored by the **engine on the phone**. No network is used.
3. Otherwise **free practice** (the learner's own job) asks the **shared coach** on the server, if a server address is set.
4. Whenever an AI cannot answer, the engine does the round. Nothing is lost.

The owner's direction is that the engine does nearly all the work and outside AI is an optional extra. The app is complete with no AI and no network.

### The engine (`shared/engine.ts`, `shared/rules.ts`, `shared/features.ts`, `shared/model.ts`)

- A small trained model (softmax regression over hashed word features plus what hand-written rules see), 152 KB, shipped inside the app.
- Trained by `eval/train.ts` on 450 labelled briefs in `eval/train/`. The labels were written by an AI following the rubric, not by a human panel.
- It scores seven parts; Order is worked out by rule from those.
- Quotes are always cut from the learner's transcript, so the engine cannot invent one.
- With lesson samples it shows the lesson's weak or strong sample result. With no samples (free practice) it shows "What an AI would have to guess" and builds a ready-to-paste brief from the learner's own sentences with `[add: ...]` blanks.

### The server (`server/src`)

| File | Job |
|---|---|
| `index.ts` | Routes, CORS, the Durable Object counter, D1 and Resend adapters |
| `coach.ts` | One coaching call: limits, model call, reply check, one retry, refund on failure |
| `providers.ts` | Picks Groq, Gemini or the mock coach from the keys present |
| `account.ts` | Email-code sign-in, sessions, saved progress, coupons, account deletion |
| `billing.ts` | Dodo Payments checkout, customer portal, signed webhook |
| `migrations/0001_init.sql` | Tables: users, login_codes, sessions, progress, coupons, coupon_uses, billing_events |

### What is stored where

| Data | Where |
|---|---|
| Progress, streak, settings | On the phone (`expo-sqlite/kv-store`). Also on the server if signed in. |
| Session token, the learner's own AI key | The phone's encrypted store (`expo-secure-store`). Never in app state, never on our server. |
| Email, plan, saved progress | Server database |
| Sign-in codes, session tokens, coupon codes | Server database, as SHA-256 hashes with a secret pepper. Never in the clear. |
| Audio | Nowhere. The app handles text only. |
| The learner's words | Not logged by the server. |

---

## 3. Features and what each really does

| Feature | Status | Evidence |
|---|---|---|
| First run with no sign-up, straight into a mission | Verified | `scripts/proof-first-run.mjs`, 16 screenshots in `proof/` |
| The eight-step round | Verified (typed input) | Same run: 17 to 83, "Up 66 points" |
| Speaking a brief (phone's own recogniser, 90 seconds, restarts after pauses) | **Built, not verified** | The speak screen opens on the emulator. No real speech has been tested. |
| Type or edit instead of speaking; button stays above the keyboard | Verified | Proof run |
| Filler words tidied in what is shown; scoring uses what was said | Verified | Unit test |
| 60 lessons, six tracks, easy to hard | Verified | `node scripts/check-content.ts` |
| Four modes: Mission, Fix the brief, The AI asks back, Spot the mistake | Built; Mission verified on the emulator, the other three by unit tests only | |
| Free practice with a ready-to-paste brief | Built, not run on the emulator | Unit tests for the engine's brief builder |
| Side by side of first and second try | Verified | `proof/10-side-by-side.png` |
| Model brief read aloud (phone's own voice) | Built, not verified (no audio check) | |
| Progress: 14 skills, level, streak with rest days, week score | Logic verified by unit tests; Home verified on the emulator; Progress screen not opened in a proof run | |
| Daily reminder (one local notification) | Built, not verified | |
| Share card (before and after as an image) | Built, not verified | |
| Light and dark, large text, screen reader labels | Colour contrast AA verified by test for both themes. Dark mode, large text and TalkBack not run. | `app/src/app.test.ts` |
| Language list from the phone | Verified it lists the emulator's languages | Account proof run |
| Sign-in by email code | Verified in test mode (code shown on screen). **Real email not verified: no Resend key.** | `scripts/proof-account.mjs`, `scripts/smoke-account.mjs` |
| Saved progress per account | Verified on the server. App-side sync built, not verified across two phones. | `smoke-account.mjs` |
| One-time coupon gives Pro | Verified end to end on the emulator | `proof/27-account-pro.png` |
| Locked lessons on the free plan when the paywall is on | Verified | `proof/25-track-locked.png`, `28-lesson-unlocked.png` |
| Payments (Dodo) | **Built, not verified against Dodo. No keys.** Webhook logic verified with self-signed test events. | `server/src/billing.test.ts` |
| Connect your own AI by key | Built. Request shapes verified with fake servers. **Not verified against any real provider.** | `shared/ai.test.ts` |
| Sign in with OpenRouter | Built, not verified. Needs the server online at an https address. | |
| Sign in with a ChatGPT or Grok account | **Not built.** The app says so on the connect screen. | |
| Sign in with a Claude account | **Will not be built.** Anthropic does not allow its consumer sign-in in other apps. Claude is offered by API key. | |
| Shared AI coach on the server (free Groq key) | Server path verified with the mock coach. **Never run with a real model: no key.** | `smoke-server.mjs` |
| iOS | Not built | |

### Plans

- **Free:** level 1 lessons (24 of 60), one free-practice round a day, 15 shared-coach tries a day.
- **Pro:** all 60 lessons, unlimited free practice, 100 shared-coach tries a day.
- The paywall is a server setting (`PAYWALL`). It is **off** by default, which opens everything to everyone.
- The price is whatever is set on the product in Dodo. The server only passes on a label (`PRICE_LABEL`).

---

## 4. User journeys

**New user.** Welcome screen, "Try your first one", mission card, speak or type, result, the gap, try again, side by side, model brief, takeaway, then two choices (reminder time, speaking language), then Home. No account is asked for.

**Daily.** Home shows today's drill (one main button), the streak, the week's score and the six tracks. One round keeps the streak. Five days in a row earn a rest day that covers one missed day (at most two held).

**Sign in.** Home, account icon, enter email, "Send me a code", enter the six digits, signed in. Progress is then kept on the server and follows the account.

**Go Pro with a code.** Account screen, "Have a code?", enter it, "Use code". Pro is on for the coupon's days.

**Go Pro by paying.** Not possible inside the app, on purpose (see section 9, Google Play). The Account screen says subscriptions are sold on the website and shows its address as plain text. The website runs the checkout; the app sees the new plan next time it opens.

**Connect your own AI.** Settings, "Your own AI", pick a provider, paste a key, "Test and save". The app asks the provider for its model list and picks one; the learner can change it. From then on every round uses it.

---

## 5. How users connect their own AI

| Way | Status | How it works |
|---|---|---|
| Paste an API key: Groq, Google Gemini, OpenRouter, OpenAI, Claude (Anthropic), Grok (xAI), Mistral | Built, not verified against the real providers | The key is stored in the phone's encrypted store. Calls go from the phone straight to the provider. Our server never sees the key. Presets are in `shared/ai.ts` (`AI_PRESETS`). |
| Sign in with OpenRouter | Built, not verified | OpenRouter's own sign-in for third-party apps with PKCE. The app opens `https://openrouter.ai/auth` with `callback_url` set to the server route `GET /oauth/openrouter`. That route redirects to `speakbrief://connect?provider=openrouter&code=...&state=...`. The app then exchanges the code and its secret verifier at `https://openrouter.ai/api/v1/auth/keys` for a key of the user's own. The server never holds the verifier, so it cannot obtain the key. |
| Sign in with ChatGPT | Not built | The owner's other app, Aira, does this in Kotlin using OpenAI's route for open-source local apps. It needs a small web listener on the phone at `http://127.0.0.1:<port>/auth/callback`, which this app does not have yet. |
| Sign in with Grok | Not built | Aira does this by borrowing the sign-in of xAI's command-line tool. Aira's own guide warns that xAI did not set this up for other apps and may restrict it. |
| Sign in with Claude | Will not be built | Not permitted by Anthropic for other apps. |
| Gemini by Google sign-in, Antigravity, others | Not built | Gemini works by API key. |

Model names: Groq (`openai/gpt-oss-120b`) and Gemini (`gemini-3.5-flash-lite`) were read from the providers' documents on 21 December 2026. For the other providers the app asks the provider for its list rather than assuming a name. The Claude default (`claude-haiku-5-5`) was not checked against Anthropic's documents.

---

## 6. Server API

Base address: wherever the Worker is deployed. **It is not deployed.** Locally it runs at `http://127.0.0.1:8787`.

All bodies are JSON. Errors are `{ "ok": false, "error": "<code>", "message": "<plain words>" }`. Signed-in calls send `Authorization: Bearer <token>`; there are no cookies. CORS allows any origin.

| Route | Auth | Purpose |
|---|---|---|
| `GET /health` | none | `{ ok, coach: "mock" or "live" }` |
| `GET /config` | none | `{ ok, coach, signIn: "off"/"email"/"dev", billing: "off"/"test"/"live", priceLabel, websiteUrl, paywall, limits: { free, pro } }` |
| `POST /auth/start` | none | Body `{ email }`. Emails a six-digit code (10 minutes, 5 tries, 4 codes per half hour). In developer mode only, returns `devCode`. |
| `POST /auth/verify` | none | Body `{ email, code }`. Returns `{ token, user, isNew }`. The token lasts 90 days. |
| `POST /auth/signout` | bearer | Ends this session |
| `GET /me` | bearer | `{ user: { email, plan: "free"/"pro", proUntil, proSource: "coupon"/"dodo"/null, billingStatus }, quota: { used, limit } }`. `proUntil` is Unix seconds. |
| `DELETE /me` | bearer | Deletes the account and everything kept about it |
| `GET /progress` | bearer | `{ progress: { data, rounds, updatedAt } or null }` |
| `PUT /progress` | bearer | Body `{ data, rounds }` (the app's own progress JSON, up to 200 KB) |
| `POST /coupon/redeem` | bearer | Body `{ code }`. Returns `{ user, days }`. Errors: `coupon_invalid`, `coupon_used_by_you`, `bad_coupon`. |
| `POST /billing/checkout` | bearer | Returns `{ url }`, the Dodo payment page for this account. `503 billing_off` until Dodo keys are set. |
| `POST /billing/portal` | bearer | Returns `{ url }`, Dodo's page to change card or cancel. `400 no_subscription` if there is none. |
| `POST /billing/webhook` | Dodo signature | Dodo calls this. Grants or ends Pro. |
| `POST /admin/coupon` | header `x-admin-token` | Owner only. Body `{ days?, maxUses?, validDays?, note?, code? }`. Returns `{ code, days, maxUses, expiresAt }`. Returns 404 without the token. |
| `POST /coach` | optional bearer | Body: `CoachRequest` in `shared/types.ts`. Returns `{ coach, quota, droppedQuotes }`. `429 limit` when the day's tries are used. |
| `GET /quota?deviceId=` | optional bearer | `{ quota }` |
| `GET /oauth/openrouter?code=&state=` | none | Redirects to the app's deep link (section 5) |

### Dodo Payments wiring (`server/src/billing.ts`)

Read from docs.dodopayments.com on 21 December 2026; **not run against Dodo.**

- Checkout: `POST {base}/checkouts` with `product_cart: [{ product_id, quantity: 1 }]`, `customer: { email }`, `return_url`, `metadata: { user_id }`. The reply's `checkout_url` is returned to the caller. Base is `https://test.dodopayments.com`, or `https://live.dodopayments.com` when `DODO_MODE` is `live`.
- Webhook: Standard Webhooks signature (`webhook-id`, `webhook-timestamp`, `webhook-signature`; HMAC-SHA256 over `id.timestamp.body`; 5 minute tolerance). The same event sent twice is applied once.
- `subscription.active`, `renewed`, `updated`, `plan_changed`, `unpaused` with status `active`: Pro until the next billing date plus two days.
- `subscription.on_hold`, `failed`, `expired`, `paused`: Pro ends now, but only if it came from Dodo. Coupon time is never removed.
- `subscription.cancelled`: nothing changes; paid time runs out by itself.
- Access is granted only from the signed webhook, never from the page the buyer lands on.

### Server settings

Vars in `server/wrangler.jsonc`: `PROVIDER`, `DAILY_LIMIT`, `PRO_DAILY_LIMIT`, `GLOBAL_DAILY_LIMIT`, `MAIL_FROM`, `PRICE_LABEL`, `WEBSITE_URL`, `PAYWALL`, `DODO_MODE`, `DODO_PRODUCT_ID`, `BILLING_RETURN_URL`.
Secrets (never in the repository): `PEPPER`, `GROQ_API_KEY` or `GEMINI_API_KEY`, `RESEND_API_KEY`, `ADMIN_TOKEN`, `DODO_API_KEY`, `DODO_WEBHOOK_SECRET`.
`DEV_AUTH=1` (local only) returns the sign-in code in the reply. The server ignores it whenever a mail key is present.

### App links

- Package: `com.speakbrief.app`. Deep link scheme: `speakbrief://`.
- Routes inside the app: `/` (home), `/welcome`, `/setup`, `/round/[id]` (lesson ids such as `office-01`), `/free`, `/track/[id]` (a track id, or `mode-fix`, `mode-askback`, `mode-spot`, `mode-mission`), `/practice`, `/progress`, `/account`, `/connect`, `/settings`, `/privacy`.
- The only deep link the app handles from outside today is `speakbrief://connect` (OpenRouter sign-in).

---

## 7. How to run it

```
# Tests (80, all passing): no install needed beyond Node 24
node --test "shared/*.test.ts" "server/src/*.test.ts" "app/src/*.test.ts"
node scripts/check-content.ts

# Server, locally
cd server && npm install
copy .dev.vars.example .dev.vars        (then edit the values)
npx wrangler d1 migrations apply speakbrief --local
npx wrangler dev --port 8787 --ip 0.0.0.0
node ../scripts/smoke-server.mjs http://127.0.0.1:8787 15
node ../scripts/smoke-account.mjs

# Engine: retrain and re-measure
node eval/train.ts

# App, Android (Windows). JDK 17 is in tools/ (not in the repository).
cd app && npm install
set JAVA_HOME=C:\sb\tools\jdk-17.0.21.1+2
set ANDROID_HOME=%LOCALAPPDATA%\Android\Sdk
npx expo prebuild --platform android
cd android && gradlew.bat app:assembleRelease -PreactNativeArchitectures=arm64-v8a
```

In the app, Settings has a "Coach server" field. On the emulator use `http://10.0.2.2:8787`.

Windows build notes, learned the hard way:
- The project must sit at a short path (`C:\sb`). The native build folder is moved to `C:\sb\x` by `app/plugins/short-native-path.js`.
- `react-native-gesture-handler` is left out of the Android build (`app/react-native.config.js` and `expo.autolinking.exclude`). The app does not use it and its file paths are too long for Windows.

---

## 8. What was measured

| Measure | Number | Conditions |
|---|---|---|
| Unit tests | 80 pass, 0 fail | Node 24 |
| Lessons | 60, all pass the checker | 42 mission, 6 fix, 6 ask-back, 6 spot |
| Engine, held-out briefs (90, never trained on) | 69.5% exact, 88.9% within one point | Seven parts. Rules alone: 51.7% exact. |
| Engine, separate set (40 briefs) | 80.7% exact, 91.4% within one | The shipped model was trained on all 450, so only this set is untouched by it |
| Engine by language, held-out | English 71%, Bengali 71%, Hindi 58% exact | Small samples (63, 15, 12) |
| Live AI coach against the 85% target | **Not measured. No key.** | `node eval/run.ts --live` does it once a key exists |
| Server smoke | 11 of 11 | Real Worker runtime, local |
| Account smoke | 24 of 24 | Real Worker runtime and local D1 |
| First run on the emulator | Completes; 234 s driven by script with typing | Android 14, x86_64, 1080 x 2400 |
| Cold start | 989, 1068, 1546 ms | Emulator, while a build was running on the PC |
| Memory | 109 MB (PSS) on Home | Emulator |
| Smooth scrolling | 42% of frames late | Emulator with software graphics during a build. **Not a fair test. 60 frames a second is not proven.** |
| APK size | 34.8 MB for phones (arm64), 35.5 MB for the emulator (x86_64) | Both in `dist/` on this PC (not in the repository). **The phone APK was built and inspected but never installed on a phone.** |

**Never tested:** a real phone; real speech; text-to-speech sound; notifications; the share sheet; dark mode; large text; a 5-inch screen; TalkBack; weak or no network on a device; microphone refused; iOS.

---

## 9. Things the owner must know

1. **Google Play and payments.** Play requires its own billing for digital subscriptions bought inside an app and forbids leading users to another payment method. That is why the app has no pay button and no link, only a plain statement. Subscriptions are sold on the website. For users in the United States, Play allows outside payment after enrolling in its programme. Using a coupon code inside a Play app may also be questioned; check before listing.
2. **Free AI is small.** Groq's published free allowance is about 100 requests a day. The server caps shared tries at 45 a day across everyone. The engine carries the product.
3. **Engine accuracy.** About 70% exact agreement with the labels on unseen briefs, and the labels themselves were written by an AI. It is good enough to show which parts are missing; it is not a precise marker. More labelled data is the way to raise it.
4. **Lesson results are samples.** In a lesson, the "what the AI made" result is the lesson's prepared sample, picked by the learner's score. It can name details the learner did not say (the proof run shows "FibreLink" where the learner typed "FastNet"). The screen says it is a sample. Only a connected AI makes a result from the learner's exact words.
5. **Resend** will only email the account owner's own address until a domain is verified.
6. **Age.** The first plan was "13 and up, no sign-up". Accounts and payments change that: collecting emails from under-18s and selling to them has legal weight in most countries. Gemini's terms also bar apps likely to be used by minors.
7. **The release APK is signed with the debug key** and allows plain `http` traffic (needed to reach a local server). Both must change before any store release.
8. **Abuse limits.** Sign-in codes are limited per email, not per network address. Resetting the app gives a new device id and new free tries; the cap across everyone bounds the cost.
9. A build folder was committed and pushed by mistake once (5 MB) and removed in the next commit. It is still in the repository's history.

---

## 10. What the owner must do next

1. Try the app on a real Android phone: install `C:\sb\dist\SpeakBrief-1.0.0-phone-arm64.apk` (Android 7 or newer, 64-bit) and speak a brief. This is the largest unproven thing.
2. Pick the name.
3. Cloudflare: create an account, `npx wrangler d1 create speakbrief`, paste the id into `server/wrangler.jsonc`, `npx wrangler d1 migrations apply speakbrief --remote`, set the secrets, `npx wrangler deploy`.
4. Resend: verify a domain, set `RESEND_API_KEY` and `MAIL_FROM`.
5. Groq: make a free key, set `GROQ_API_KEY`, then run `node eval/run.ts --live` and read the score.
6. Dodo, once approved: create the monthly product, set `DODO_API_KEY`, `DODO_PRODUCT_ID`, `DODO_WEBHOOK_SECRET`, `BILLING_RETURN_URL`; register the webhook at `<server>/billing/webhook`; make one test payment.
7. Decide whether the paywall is on (`PAYWALL`), and the price.
8. Make a coupon for testing: `POST /admin/coupon` with the admin token (the account smoke script shows how).

## 11. The ten things to improve next, in order

1. Prove voice on a real phone and fix what breaks (pauses, the 90-second restart, languages).
2. Run the live coach against the 40 test briefs and tune the prompt to 85%.
3. More labelled briefs, with a human checking a sample, to lift the engine above 80% on unseen data.
4. Make lesson results respond to the learner's own details instead of fixed samples.
5. ChatGPT sign-in (port from Aira; needs a small local listener on the phone).
6. A design pass on a real device: dark mode, large text, a 5-inch screen, TalkBack, frame rate.
7. Limit sign-in codes per network address; add a way to block abuse of the shared coach.
8. A proper release key, `https` only, and a Play-ready build.
9. Emulator proof runs for the other three modes, free practice, share card and reminder.
10. iOS build.
