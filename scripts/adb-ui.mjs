// Small helpers to drive the app on an emulator or phone through adb, for the proof runs.
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

export const ADB = process.env.ADB ?? `${process.env.LOCALAPPDATA}/Android/Sdk/platform-tools/adb.exe`;
export const SERIAL = process.env.SERIAL ?? 'emulator-5580';
export const PKG = 'com.speakbrief.app';

export function adb(args, opts = {}) {
  return execFileSync(ADB, ['-s', SERIAL, ...args], { encoding: opts.binary ? 'buffer' : 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] });
}
export const shell = (cmd) => adb(['shell', cmd]);
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Every node on screen with its text, label and centre point.
export function nodes() {
  let xml = '';
  for (let i = 0; i < 4 && !xml.includes('<hierarchy'); i++) {
    try {
      xml = adb(['exec-out', 'uiautomator', 'dump', '/dev/tty']);
    } catch {
      xml = '';
    }
  }
  const out = [];
  for (const m of xml.matchAll(/<node [^>]*>/g)) {
    const attr = (k) => (m[0].match(new RegExp(` ${k}="([^"]*)"`)) ?? [])[1] ?? '';
    const b = attr('bounds').match(/\[(\d+),(\d+)\]\[(\d+),(\d+)\]/);
    if (!b) continue;
    const un = (s) => s.replace(/&amp;/g, '&').replace(/&#10;/g, '\n').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)));
    out.push({ text: un(attr('text')), desc: un(attr('content-desc')), cls: attr('class'), clickable: attr('clickable') === 'true', x: (Number(b[1]) + Number(b[3])) / 2, y: (Number(b[2]) + Number(b[4])) / 2, top: Number(b[2]), bottom: Number(b[4]) });
  }
  return out;
}

export const texts = () => nodes().flatMap((n) => [n.text, n.desc]).filter(Boolean);

export function find(label, list = nodes()) {
  // Labels are drawn in capitals in places, so matching ignores case.
  const low = typeof label === 'string' ? label.toLowerCase() : null;
  const has = (n) => (low !== null ? n.text.toLowerCase().startsWith(low) || n.desc.toLowerCase().startsWith(low) : label.test(n.text) || label.test(n.desc));
  // An exact match wins over a longer text that merely starts the same way.
  const exact = low !== null ? list.find((n) => n.text.toLowerCase() === low || n.desc.toLowerCase() === low) : undefined;
  return exact ?? list.find(has);
}

export async function waitFor(label, ms = 20000) {
  const end = Date.now() + ms;
  for (;;) {
    const n = find(label);
    if (n) return n;
    if (Date.now() > end) throw new Error(`not on screen: ${label}\nseen: ${texts().slice(0, 40).join(' | ')}`);
    await sleep(400);
  }
}

export async function tap(label, ms = 20000) {
  let n = await waitFor(label, ms);
  // Bring a button that is below the fold into view.
  for (let i = 0; i < 6 && n.y > 2250; i++) {
    shell('input swipe 540 1700 540 900 250');
    await sleep(500);
    n = await waitFor(label, ms);
  }
  shell(`input tap ${Math.round(n.x)} ${Math.round(n.y)}`);
  await sleep(350);
}

export function type(text) {
  // One word at a time: a whole sentence sent at once gets mangled by the keyboard's suggestions.
  for (const word of text.split(' ')) {
    if (word) shell(`input text '${word.replace(/'/g, '').replace(/([()&|;<>$`"\\])/g, '\\$1')}'`);
    shell('input keyevent 62');
  }
}

export function shot(file) {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, adb(['exec-out', 'screencap', '-p'], { binary: true }));
  return file;
}

export const swipeUp = () => shell('input swipe 540 1800 540 700 300');
export const back = () => shell('input keyevent 4');
