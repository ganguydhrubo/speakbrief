# SpeakBrief handoff, 21 December 2026 (evening)

This adds to `HANDOFF.md`, which still describes the product, engine and server. Read that first. This file covers only what changed on the evening of 21 December and what is left.

## Where things stand

| Item | State |
|---|---|
| App version | 1.1.0 (versionCode 2), the redesigned app |
| App code | `C:\sb`, branch `main` at `4c21d20`, pushed to github.com/ganguydhrubo/speakbrief |
| Release | `v1.1.0-test1` (test release) with phone and emulator APKs. `v1.0.0-test1` kept for rollback |
| Website | https://speakbrief.dhruboai.agency/ is live and its download buttons give the 1.1.0 phone APK |
| Emulator | 1.1.0 installed on the `aira34` emulator and opens |
| Real phone | **Never tested.** The phone APK has not been installed on any phone |
| Coach server | Not deployed. No live AI output, sign-in or coupons for real users |
| Play Store | Nothing submitted. No AAB built |

Links:
- Release: https://github.com/ganguydhrubo/speakbrief/releases/tag/v1.1.0-test1
- Phone APK: https://github.com/ganguydhrubo/speakbrief/releases/download/v1.1.0-test1/SpeakBrief-1.1.0-phone-arm64.apk
- Emulator APK: https://github.com/ganguydhrubo/speakbrief/releases/download/v1.1.0-test1/SpeakBrief-1.1.0-emulator-x86_64.apk

Local copies of both APKs, the old 1.0.0 phone APK and a pre-integration backup patch are in `C:\sb\dist` (not in the repository).

## What was done

1. **App would not open on the emulator.** The phone-only (arm64) APK had been installed on an x86_64 emulator, so it crashed at start. The emulator needs the x86_64 APK.
2. **Voice not heard.** The emulator was not using the PC microphone. `adb emu avd hostmicon` turns it on. It resets every time the emulator starts.
3. **Read-aloud voice.** New file `app/src/voice.ts`: the model brief is read in the most natural English voice the phone has (enhanced and network voices first), falling back to the default voice offline. Not judged by ear.
4. **Brand pass, then full redesign.** A first brand pass (Inter and Instrument Serif fonts, logo, orange buttons) was replaced by a fuller redesign from another AI: 24 files, with a 3D bubble image, floating navigation, new score and speak visuals, and a progress chart. It added no new native libraries. It was integrated, checked and released as 1.1.0.
5. **Design brief.** `C:\sb\DESIGN_PROMPT.md` (copy in `Desktop\lms 111`) is the brief the redesign was built from.
6. **Website link.** `config.mjs` in the website repository now points to the 1.1.0 APK, and the site was redeployed.

## Evidence

| Check | Result |
|---|---|
| TypeScript, Expo lint | Clean |
| Automated tests | 80 of 80 pass |
| First run on the emulator (scripted, typed input) | Completes, welcome to Home, 159 s. Screenshots and `first-run.mp4` in `C:\sb\proof` |
| Cold start, emulator | 488, 814, 728 ms |
| Memory on Home, emulator | 104 MB |
| Scrolling Home, emulator | 7.7% janky frames, median frame 18 ms. Not a fair measure of a phone |
| Dark mode | Home and Progress looked right. Other screens not checked |
| Live site | Serves the 1.1.0 link; the APK link downloads |

## Not done or not tested

- A real phone: install, speech, read-aloud sound, notifications.
- The owner could not hear the read-aloud on the emulator. The log shows Android's speech engine starting each time, so the cause is likely emulator or PC volume, but this is unconfirmed.
- Account sign-in, coupon and locked lessons on the new design (last proven on the old design).
- Account, settings, connect, practice and track screens in dark mode; large text; TalkBack; a small screen.
- Frame rate on a real device.
- A Play Store bundle (AAB).
- The owner's second brief: worldwide market research, pricing evidence, a next-generation scoring engine and enterprise features. Nothing started. It should begin with an independent measurement of the current engine (`eval/`), which stands at about 70% exact agreement on unseen briefs.

## Things to know before working on this

- **Build from `C:\sb`** with JDK 17 in `C:\sb\tools`. One architecture at a time: `gradlew.bat app:assembleRelease -PreactNativeArchitectures=x86_64` (or `arm64-v8a`), then `gradlew.bat --stop`. A two-architecture build was killed once when the PC ran out of memory.
- **Version** is set in `app/app.json` and also in the generated `app/android/app/build.gradle` (not in git). Change both, or run prebuild.
- **Website deploys** are done by hand from `Desktop\git\SpeakBrief-Website`: `vercel build --prod` then `vercel deploy --prebuilt --prod`. Commit with the repository's own identity (`dhrubojyoti.gangopadhyay@gmail.com`, the Vercel account's email). Commits under `gangulydhrubo@gmail.com` are blocked there with "team access required". Three blocked deployments from finding this out remain in Vercel's list.
- **Rollback:** point `download` in the website's `config.mjs` back to `v1.0.0-test1/SpeakBrief-1.0.0-phone-arm64.apk` and redeploy.
- **Lesson outputs are prepared samples**, not live AI answers, until an AI is connected and the server is deployed. The owner expects real output; this needs the server work in `NEXT_STEPS.md`.
- **Owner's view of value:** the owner wants a product people pay a high price for. The honest position given so far is that a self-serve practice app will not carry a $1,000 price per user; that price belongs to team and company training with real AI output and measurable results. The second brief is where this gets tested.
- The round "A" bubble in emulator screenshots is another app's overlay, not part of SpeakBrief.

## Suggested next steps, in order

1. Install the 1.1.0 phone APK on a real phone and run one full round by voice. Roll the website link back if it fails.
2. Re-run the account and coupon proof (`scripts/proof-account.mjs`) on the new design.
3. Deploy the coach server so results come from the learner's own words.
4. Start the second brief with the engine baseline, then the market and pricing research.
