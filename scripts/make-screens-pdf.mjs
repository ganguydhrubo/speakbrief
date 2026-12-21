// Puts every screenshot in proof/ into one PDF (and refreshes the gallery page).
//   node scripts/make-screens-pdf.mjs
import { execFileSync } from 'node:child_process';
import { readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const chrome = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const proof = join(dirname(fileURLToPath(import.meta.url)), '..', 'proof');
const files = readdirSync(proof).filter((f) => f.endsWith('.png')).sort();
const caption = (f) => f.replace(/^\d+-/, '').replace('.png', '').replace(/-/g, ' ');
const when = new Date().toISOString().slice(0, 10);
const figures = files.map((f, i) => `<figure><img src="${f}" alt="${caption(f)}"><figcaption>${i + 1}. ${caption(f)}</figcaption></figure>`).join('');

const note = 'Captured from the Android emulator on this PC. Briefs were typed, not spoken. Screens 1 to 16 are the first run; the rest are sign-in, a locked lesson, a one-time code and the lesson opening.';

writeFileSync(
  join(proof, 'index.html'),
  `<!doctype html><meta charset=utf-8><title>SpeakBrief screens</title><style>body{font-family:system-ui;background:#14213D;color:#FBF7F0;margin:0;padding:24px}h1{font-size:22px}p{color:#C7CEDF;max-width:70ch}.g{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:20px}figure{margin:0}img{width:100%;border-radius:18px;display:block}figcaption{padding:8px 2px;font-weight:600;text-transform:capitalize}</style><h1>SpeakBrief: the app, screen by screen</h1><p>${note} ${when}.</p><div class=g>${figures}</div>`,
);

// Print layout: A4, three screens to a row, two rows to a page.
writeFileSync(
  join(proof, 'print.html'),
  `<!doctype html><meta charset=utf-8><title>SpeakBrief screens</title><style>@page{size:A4;margin:12mm}body{font-family:system-ui,Segoe UI,Arial;color:#14213D;margin:0}h1{font-size:18pt;margin:0 0 2mm}p{font-size:9.5pt;color:#4E5872;margin:0 0 5mm}.g{display:grid;grid-template-columns:repeat(3,1fr);gap:5mm 6mm}figure{margin:0;break-inside:avoid}img{width:100%;border:0.3mm solid #DDD3C2;border-radius:3mm;display:block}figcaption{font-size:8.5pt;font-weight:600;padding:1.5mm 0 0;text-transform:capitalize}</style><h1>SpeakBrief: the app, screen by screen</h1><p>${note} ${when}.</p><div class=g>${figures}</div>`,
);

const pdf = join(proof, 'SpeakBrief-screens.pdf');
execFileSync(chrome, ['--headless=new', '--disable-gpu', '--no-pdf-header-footer', `--print-to-pdf=${pdf}`, pathToFileURL(join(proof, 'print.html')).href], { stdio: 'ignore' });
console.log(`${files.length} screens -> ${pdf}`);
