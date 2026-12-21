# SpeakBrief website: build brief

For the builder of the website. Read `HANDOFF.md` first; it is the source of truth for what the product does. This file tells you what the website must do, how it talks to the application, and where every button leads.

**Leave the application alone.** Do not change anything under `app/`, `shared/`, `server/`, `content/` or `eval/`. Build the website in its own folder (suggested: `website/`) or its own repository.

**Do not invent.** If something is marked "not built" or "not verified" in `HANDOFF.md`, the website must not present it as working. Where a value is not decided yet (name, price, domain, server address, download link), read it from configuration; do not make one up.

---

## 1. The product in four lines

- A mobile app (Android first) that coaches people to explain a job to an AI by speaking.
- The learner speaks a brief, sees what an AI makes of it, sees the brief scored on eight parts with their own words quoted, tries again, and sees the two results side by side.
- It works fully on the phone with no AI account and no network. Connecting your own AI is optional.
- Promise: "Say it once, get it right."

Working name: **SpeakBrief**. The owner has not chosen the final name. Keep the name in one configuration value.

## 2. The objective for the site

The owner wants one of the most beautiful and visually captivating websites anywhere:

- A wow from the first screen: striking graphics, real 3D elements, immersive interaction.
- Fluid motion and premium animation, with scroll-driven animation through the whole site and seamless transitions between sections.
- Mobile first. The phone experience must be as impressive as the desktop one, on Android phones, iPhones, tablets, laptops and desktops, with natural touch scrolling.
- Fast loading and smooth on weak phones. Ship a lighter path for low-power devices and honour "reduce motion".
- Every interaction must reflect what the product really does.

### A natural centrepiece

The product's own key moment is the side by side: the same job, a weak brief and a strong brief, and the score rising (the proof run shows 17 to 83, "Up 66 points"). A scroll-driven or 3D telling of that moment is true to the product. The eight parts filling in one by one (Goal, Context, Reader, Output, Limits, Example, Done check, Order) is the other honest visual.

### Brand material that exists

- Colours (`app/src/palette.ts`): ink `#14213D`, paper `#FBF7F0`, saffron accent `#FFB454` (dark ground) and `#9A4508` (light ground), good `#17694A`. All text pairs in the app meet AA contrast; keep that standard.
- Icon: `app/assets/images/icon.png` (a saffron speech bubble holding three rising bars on ink). The drawing code is `scripts/make-icons.mjs`.
- Real screenshots: `proof/*.png` (1080 x 2400, from the Android emulator). Use these, or redraw them faithfully. Do not mock up screens the app does not have.
- Lesson content for true examples: `content/missions/*.json` (each has a weak brief, a model brief, both results and both scores).
- The app's wording: `app/src/strings.ts`. Its typeface is the system font; the site is free to choose its own.

## 3. What the site may and may not say

**True today (see the evidence column in `HANDOFF.md`):**
- 60 lessons in six tracks: Everyday life, Student, Office work, Data, Building, AI agents and teams.
- Four ways to practise: Mission, Fix the brief, The AI asks back, Spot the mistake. Plus free practice on your own job.
- Scoring happens on the phone. No audio is stored or sent. No ads, no trackers.
- No sign-up is needed to start.
- You can connect your own AI by pasting a key (Groq, Gemini, OpenRouter, OpenAI, Claude, Grok, Mistral).

**Do not say:**
- Any accuracy figure as a selling point. The engine agrees exactly with labelled briefs about 70% of the time on unseen briefs.
- "Sign in with ChatGPT", "Sign in with Grok" or "Sign in with Claude". Not built.
- That it is on Google Play, the App Store, or iPhone. It is not.
- That results are made by AI from your exact words, without adding "when you connect your own AI". In lessons the result shown is a prepared sample.
- Any number of users, ratings, reviews, awards, press or partners. There are none.
- Any language list. The app uses whichever languages the phone can listen in; only English lessons exist.
- A price, until the owner sets one. Read `priceLabel` from `GET /config`.

## 4. How the site talks to the application

There is one server (a Cloudflare Worker). The site calls it from the browser with `fetch`. **It is not deployed yet**, so its address must be a configuration value (for example `PUBLIC_API_BASE`). For local work run it from `server/` (see `HANDOFF.md` section 7) at `http://127.0.0.1:8787`.

- All bodies are JSON. Errors look like `{ "ok": false, "error": "<code>", "message": "<plain words>" }`. Show `message` to the user as it is; it is written for people.
- Signed-in calls send `Authorization: Bearer <token>`. There are no cookies. CORS allows any origin.
- Keep the token in the browser (`localStorage`) and send it on each call. If any call returns `error: "signed_out"`, forget the token and show the sign-in form.
- The full route table is `HANDOFF.md` section 6. The site needs these:

| Call | When |
|---|---|
| `GET /config` | On load. Returns `signIn` (`off`, `email`, `dev`), `billing` (`off`, `test`, `live`), `priceLabel`, `websiteUrl`, `paywall`, `limits`. Drive the page from this. |
| `POST /auth/start` `{ email }` | "Send me a code". On success show the code field. If the reply has `devCode`, the server is in developer mode: show it, clearly marked as test mode. |
| `POST /auth/verify` `{ email, code }` | "Sign in". Save `token`. Reply has `user`. |
| `GET /me` | After sign-in and on each visit. `user.plan` is `free` or `pro`; `user.proUntil` is Unix seconds; `user.proSource` is `coupon` or `dodo`. |
| `POST /billing/checkout` | "Subscribe". Reply `{ url }`: send the browser to it. `503 billing_off` means payments are not open: say so. |
| `POST /billing/portal` | "Manage subscription". Reply `{ url }`: send the browser to it. `400 no_subscription` if there is none. |
| `POST /coupon/redeem` `{ code }` | "Use code". Reply `{ user, days }`. |
| `POST /auth/signout` | "Sign out", then forget the token. |
| `DELETE /me` | "Delete my account", after a clear confirmation. Then forget the token. |

The site never calls `/coach`, `/progress`, `/admin/coupon` or `/billing/webhook`.

### The payment flow, exactly

1. The visitor signs in on the site with the email they use in the app (same account).
2. They press Subscribe. The site calls `POST /billing/checkout` and sends the browser to the returned `url` (Dodo's hosted page).
3. After paying, Dodo sends the browser to the site's return page. The owner sets that address on the server as `BILLING_RETURN_URL`; tell the owner the path you built (suggested: `/thanks`). Dodo adds `status`, `subscription_id` and `email` to the address.
4. **Those values are not proof of payment.** The return page must call `GET /me` and wait, checking every two seconds for up to about a minute, until `user.plan` is `pro`. Dodo tells the server through a signed webhook, which can arrive a few seconds late. If it does not turn `pro` in time, say the payment is being confirmed and to check again shortly.
5. The app picks up the new plan by itself the next time it is opened.

The checkout has not been run against Dodo (the owner's account is pending). Build to this contract and test with `billing: "off"`, where the right behaviour is a plain "Subscriptions are not open yet".

## 5. Where every button leads

| Button or link | Leads to |
|---|---|
| Get the app / Download for Android | A configuration value for the APK or store link. **No public download exists yet.** While it is empty, show "Coming soon" and no dead link. Do not show Google Play or App Store badges. |
| See how it works | Scroll to the walkthrough section on the same page |
| Pricing | The pricing section. Free and Pro as in `HANDOFF.md` section 3 ("Plans"). Price text from `priceLabel`; if empty, show no price. |
| Sign in | The sign-in form (email, then code). Hide it if `signIn` is `off`. |
| Subscribe / Go Pro | Signed out: the sign-in form first, then continue. Signed in: `POST /billing/checkout`, then its `url`. `billing: "off"`: the button is disabled with "Not open yet". |
| Manage subscription | `POST /billing/portal`, then its `url`. Show it only when `user.proSource` is `dodo`. |
| Have a code? | A field and "Use code", calling `POST /coupon/redeem`. Signed-in only. |
| Account | A page with the email, the plan, the date Pro runs until, and where it came from |
| Sign out | `POST /auth/signout`, forget the token, return to the home page |
| Delete my account | Confirm, `DELETE /me`, forget the token |
| Privacy | A page built from the eight points in `app/src/strings.ts` (`S.privacy.points`), plus what the site itself stores (the session token in the browser) |
| Open the app | Not available. The app has no public deep link for opening from the web. Do not add one. |
| Source code | https://github.com/ganguydhrubo/speakbrief |

## 6. Pages

1. **Home**: the promise, the walkthrough of one round, the eight parts, the six tracks, the four modes, "works on your phone, your voice never leaves it", connect your own AI (optional), pricing, download.
2. **Account**: sign in, plan, code, subscribe or manage, sign out, delete.
3. **Thanks** (payment return): waits for the plan as described above.
4. **Privacy.**

A terms page and a refund policy will be needed before payments go live; the owner must supply their content. Do not write legal terms on the owner's behalf.

## 7. Technical expectations

- The owner's other sites are built with Astro and hosted on Vercel. Either that or another static-first setup is fine; the site has no server of its own.
- Keep 3D and heavy animation off the critical path: text and the main button must appear at once, with the rich layer loading after.
- Test on a low-end Android phone profile. Keep the layout stable while things load.
- Accessibility: keyboard use, visible focus, AA contrast, text alternatives for the visuals, and a reduced-motion path that still tells the story.
- No analytics or trackers unless the owner asks; the product promises none in the app.

## 8. What to hand back

A short note listing: the pages built and their paths (so the owner can set `BILLING_RETURN_URL` and `WEBSITE_URL`), the configuration values the site needs, and anything in this brief you could not do.
