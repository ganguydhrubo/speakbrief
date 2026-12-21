// Walks the first-run flow on the emulator, typing the briefs, and saves a screenshot of
// every step to proof/. Add --record to also save a screen recording.
//   node scripts/proof-first-run.mjs [--record]
import { spawn } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ADB, PKG, SERIAL, adb, shell, shot, sleep, swipeUp, tap, texts, type, waitFor } from './adb-ui.mjs';

const out = join(dirname(fileURLToPath(import.meta.url)), '..', 'proof');
const record = process.argv.includes('--record');
let n = 0;
const snap = async (name) => {
  await sleep(900);
  shot(join(out, `${String(++n).padStart(2, '0')}-${name}.png`));
  console.log('shot', name);
};

// With the keyboard open the first tap only closes it, so tap until the next screen shows.
async function send(next) {
  for (let i = 0; i < 4; i++) {
    await tap('See what the AI makes');
    try {
      return await waitFor(next, 9000);
    } catch {
      // Still on the speak screen: tap again.
    }
  }
  return waitFor(next, 20000);
}

shell(`pm clear ${PKG}`);
let rec;
if (record) {
  rec = spawn(ADB, ['-s', SERIAL, 'shell', 'screenrecord', '--bit-rate', '3000000', '--time-limit', '170', '/sdcard/first-run.mp4'], { stdio: 'ignore' });
  await sleep(1200);
}
const started = Date.now();
shell(`am start -n ${PKG}/.MainActivity`);

await waitFor('Try your first one', 40000);
await snap('welcome');
await tap('Try your first one');

await waitFor('Your mission', 15000);
await snap('mission-card');
await tap('Speak your brief');

// The microphone's idle pulse never stops, so the screen cannot be read as text here;
// 'Type instead' is tapped by position (1080 x 2400 screen).
await sleep(2500);
await snap('speak');
shell('input tap 576 2068');
await sleep(600);
type('Write a complaint about my internet.');
await sleep(500);
shell('input keyevent 111'); // close the keyboard
await snap('speak-typed');
await send('What the AI made');
await snap('result');
await tap('See what was missing');

await waitFor('Your brief, part by part');
await sleep(1500);
await snap('gap');
swipeUp();
await snap('gap-missing-parts');
await tap('Try again');

await sleep(2500);
await snap('try-again');
shell('input tap 576 2068');
await sleep(600);
type('Please write an email to my internet company, FastNet, asking them to fix my connection this week. It has dropped every evening for ten days and I work from home. Keep it polite and firm, under 120 words, with a clear subject line. It is right if they can reply with a date for the repair.');
await sleep(500);
shell('input keyevent 111');
await snap('second-try-typed');
await send('Same job. Two briefs.');
await sleep(3200);
await snap('side-by-side');
swipeUp();
await snap('side-by-side-results');
await tap('Hear a model brief');

await waitFor('A model brief');
await snap('model-brief');
await tap('Finish');

await waitFor('Remember this');
await snap('round-end');
await tap('Continue');

await waitFor('Nice work. Two quick choices.');
await snap('setup');
await tap('Go to home');

await waitFor("Today's 3-minute drill", 15000).catch(() => waitFor('Done for today'));
await snap('home');
swipeUp();
await snap('home-tracks');
console.log(`first run took ${Math.round((Date.now() - started) / 1000)} s by script`);

if (rec) {
  shell('pkill -INT screenrecord || true');
  await sleep(2500);
  adb(['pull', '/sdcard/first-run.mp4', join(out, 'first-run.mp4')]);
  console.log('saved proof/first-run.mp4');
}
console.log('on screen at the end:', texts().slice(0, 12).join(' | '));
