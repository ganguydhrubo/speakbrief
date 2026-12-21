# SpeakBrief: work order for the next builder

Written 21 December 2026. This is the ordered list of work that takes SpeakBrief from "runs on an emulator and a local server" to "live for real users, at no running cost". Read `HANDOFF.md` first; it says what exists and what is proven.

Project folder: `C:\sb`. Repository: https://github.com/ganguydhrubo/speakbrief (branch `main`).

## Where things stand

Login, the database, coupons, plans, the payment code, the on-phone engine and "connect your own AI" are **already written**. What is missing is not code to invent; it is:

1. putting the server online,
2. proving each part against the real service it talks to,
3. hardening for real users,
4. the two sign-ins the owner asked for that are not built (ChatGPT, Grok).

## Rules

- **Free to run.** Use only free plans: Cloudflare Workers, D1 and Durable Objects (free), Resend (free: 100 emails a day), Groq (free key), GitHub. Dodo takes a cut per sale and has no monthly fee. Do not add any service that bills monthly.
- **Do not invent.** Confirm every API detail from the provider's own documents on the day you use it.
- **Never create an account in the owner's name, and never put a key in the code or a commit.** Where an account or key is needed, stop, tell the owner exactly what to do, and carry on with the rest.
- Keep all tests passing: `node --test "shared/*.test.ts" "server/src/*.test.ts" "app/src/*.test.ts"` (80 today) and `node scripts/check-content.ts`.
- Commit as `gangulydhrubo@gmail.com`. No AI co-author lines.
- After each step, update the status tables in `HANDOFF.md`. Mark a thing "Verified" only with evidence.
- The app is international and English first. The engine on the phone does the scoring; outside AI is an optional extra.

---

## Step 1. Prove the app on a real phone (no accounts needed)

The largest unknown. Nothing below matters if this fails.

- Install the phone build (`dist/SpeakBrief-1.0.0-phone-arm64.apk`, or the GitHub release `v1.0.0-test1`) on a real Android phone.
- Speak a brief. Check: the microphone permission prompt; live words appearing; a pause of several seconds does not end the recording; it stops at 90 seconds; "Type instead" works; the model brief is read aloud.
- Check each in turn and fix what breaks: microphone refused; no network; dark mode; the phone's largest text size; a small (5-inch) screen; TalkBack reads every button; the daily reminder arrives; the share card opens the share sheet.
- Run the other three modes (Fix the brief, The AI asks back, Spot the mistake) and Free practice start to finish.
- Measure cold start, memory and scrolling on the phone.

**Done when:** a screen recording of a spoken first run exists in `proof/`, and each item above is marked verified or has a fix committed.

## Step 2. Put the server online (owner: free Cloudflare account)

Owner does: create a Cloudflare account and run `npx wrangler login` on this PC.

Then, in `server/`:
1. `npx wrangler d1 create speakbrief`, and paste the id it prints into `wrangler.jsonc`.
2. `npx wrangler d1 migrations apply speakbrief --remote`
3. `npx wrangler secret put PEPPER` (long random text; never change it afterwards) and `npx wrangler secret put ADMIN_TOKEN`.
4. `npx wrangler deploy`
5. Run both smoke scripts against the live address. `smoke-account.mjs` relies on developer sign-in, so either run it before the mail key is set or give it a mode that reads the code from a real inbox.
6. Put the live `https://` address into `app/app.json` (`extra.coachUrl`) and rebuild the app.

**Done when:** `GET <server>/health` answers from the internet and the app on a phone signs in against it.

## Step 3. Real login emails (owner: free Resend account and a domain)

Owner does: create a Resend account, verify a domain the owner controls, make an API key. Until a domain is verified Resend only sends to the owner's own address.

- `npx wrangler secret put RESEND_API_KEY`; set `MAIL_FROM` in `wrangler.jsonc` to an address on the verified domain; deploy.
- Make sure `DEV_AUTH` is not set on the live server. (The code already ignores it when a mail key is present; confirm with a test.)
- Sign in from a phone with a real inbox. Check the email is not marked as spam; add the SPF and DKIM records Resend asks for.

**Done when:** a stranger's email address can sign in, and `/config` reports `signIn: "email"`.

## Step 4. Harden login for the public

Not built yet. All free.

- Limit `POST /auth/start` per network address as well as per email (a Durable Object counter keyed by address, like the daily counter).
- Limit `POST /auth/verify` attempts per network address.
- Limit `POST /coupon/redeem` attempts per account, so codes cannot be guessed at speed.
- Add a "sign out everywhere" route (delete all sessions for the user).
- Add tests for each.

**Done when:** tests show each limit holds, and the limits are listed in `HANDOFF.md`.

## Step 5. The free shared AI (owner: free Groq key)

Owner does: make a free key at console.groq.com.

- `npx wrangler secret put GROQ_API_KEY`; deploy. `/health` should say `coach: "live"`.
- Confirm today's free limits in the Groq console and set `GLOBAL_DAILY_LIMIT` to stay inside them.
- Run `GROQ_API_KEY=... node eval/run.ts --live`. Target: 85% exact agreement on the 40 test briefs and zero invented quotes. Tune `shared/prompt.ts` (bump `PROMPT_VERSION`) until it gets there or report the best it reaches.
- Do one Free practice round on a phone and check the result is made from the learner's own words.

**Done when:** `eval/report-live.txt` is committed with the numbers.

## Step 6. Prove "connect your own AI"

- With a real free key each for Groq, Gemini and OpenRouter: paste it in the app, "Test and save", run a round, and check the result uses the learner's words. Fix any request shape that a provider rejects.
- Sign in with OpenRouter (needs Step 2, since OpenRouter must be able to reach the server's `https` address). Confirm in OpenRouter's documents that the callback address form is allowed.
- Confirm the default Claude model name against Anthropic's documents, or switch that preset to pick from the list like the others.

**Done when:** each provider is marked verified or not in `HANDOFF.md` section 5, with the date.

## Step 7. ChatGPT and Grok sign-in (the owner asked for both)

Port from the owner's Aira app (https://github.com/ganguydhrubo/Aira). Read these files there first:
`core/src/main/kotlin/com/ganguydhrubo/aira/core/model/chatgpt/ChatGptAuth.kt`, `ChatGptSession.kt`, `core/.../oauth/LoopbackCallback.kt`, `Pkce.kt`, `DeviceCode.kt`, `XaiAuth.kt`, and `docs/models.md`.

- **ChatGPT:** Aira's code describes it as OpenAI's route for open-source, locally run apps: a public client, authorization code with PKCE, a callback that must be `http://127.0.0.1:<port>/auth/callback`, an ID token checked against the published keys, and token refresh. The phone therefore needs a small local web listener, which this app does not have. That means a native module (an Expo module in Kotlin, or a maintained socket library). Calls then go to the Responses API with the plan's allowance.
- **Grok:** Aira uses a device-code sign-in borrowed from xAI's command-line tool. Aira's own guide says xAI did not set this up for other apps and may restrict it. Show the same warning in the app before the user starts.
- Keep tokens in the phone's secure store, never on the server. Add both to the routing in `app/src/coach.ts` as kinds of "own AI".
- **Do not build a Claude account sign-in.** Anthropic does not permit it in other apps. Claude stays key-only.
- Each needs a real paid account to test. If the owner has none, build it, mark it "built, not verified", and say so on the connect screen.

**Done when:** the connect screen offers both, with honest wording, and `HANDOFF.md` says what was and was not tested.

## Step 8. Payments (owner: approved Dodo account)

The code is in `server/src/billing.ts`. It has never talked to Dodo.

- Re-read docs.dodopayments.com and compare with the code; fix any drift.
- In Dodo test mode: create the monthly subscription product; set `DODO_API_KEY`, `DODO_PRODUCT_ID`, `DODO_WEBHOOK_SECRET` (secrets) and `BILLING_RETURN_URL`; register the webhook at `<server>/billing/webhook`.
- Pay with a Dodo test card from the website. Check: the account turns Pro within seconds; a renewal extends it; cancel lets the paid time run out; a failed payment ends access; the customer portal link opens.
- Only then set `DODO_MODE` to `live`.
- The app must keep having no pay button and no link to payment (Google Play's rule). The website sells; the app only shows the plan.
- Ask the owner for the terms, refund policy and price before going live. Do not write legal terms for them.

**Done when:** one full test subscription has gone through and each webhook event above was seen to do the right thing.

## Step 9. A releasable app

- Make a real signing key (the owner keeps it safe; it must never be committed) and sign the release with it.
- Turn off plain `http` in release builds (`usesCleartextTraffic` in `app/app.json`); keep it for debug.
- Build an App Bundle (`gradlew app:bundleRelease`) if the owner wants Google Play, and check the current Play payments policy for the owner's countries first.
- Set the final name and package once the owner has chosen (`app/app.json`, `app/src/strings.ts`). Changing the package later means a new app for existing users.
- Decide with the owner whether the app is for adults only. Accounts and payments make "13 and up" a legal question; do not decide it for them.
- Write the store listing from `HANDOFF.md` only. No claim that was not tested.

**Done when:** a signed build installs on a phone, refuses `http`, and passes the first run.

## Step 10. Make the engine better (free, no keys)

It does nearly all the scoring and agrees with labelled briefs about 70% of the time on unseen briefs.

- Add labelled briefs to `eval/train/` (same line format). Have a person check a random hundred of the existing labels and fix the ones that break the rubric; three different labellers wrote them and their habits differ.
- Retrain: `node eval/train.ts`. It reports agreement on held-out briefs and writes `shared/model.ts`.
- Make lesson results respond to what the learner said (today they are one of two prepared samples), for example by filling the sample's details from the learner's own words.
- Keep the rule: no quote that is not in the transcript, and length earns nothing. Tests cover both.

**Done when:** held-out agreement is above 80% exact and `eval/report-engine.txt` shows it.

---

## What only the owner can do

| Needed for | The owner must |
|---|---|
| Step 1 | Lend a real Android phone, or test and report |
| Step 2 | Create a Cloudflare account and log in on this PC |
| Step 3 | Create a Resend account and verify a domain |
| Step 5 | Make a free Groq key |
| Step 7 | Have a ChatGPT Plus and a Grok subscription to test with, or accept "not verified" |
| Step 8 | Finish Dodo approval; supply price, terms and refund policy |
| Step 9 | Choose the name; create and keep the signing key; decide the age rule |

## Honest limits of "free"

- The shared AI is tiny on a free key (about 100 requests a day in total). The engine carries the product; anyone who wants a live AI result in every round connects their own.
- Resend's free plan is 100 emails a day, so about 100 sign-ins a day. D1's free plan allows 100,000 row writes a day.
- Past those numbers something must be paid for, or the limit shown to users plainly.
