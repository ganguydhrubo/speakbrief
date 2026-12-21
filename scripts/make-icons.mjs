// Draws the app icon, the Android adaptive layers and the splash mark with headless Chrome.
//   node scripts/make-icons.mjs
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const chrome = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const out = join(dirname(fileURLToPath(import.meta.url)), '..', 'app', 'assets', 'images');
const INK = '#14213D';
const SAFFRON = '#FFB454';

// A speech bubble holding three bars that rise: a spoken brief getting better.
const mark = (fill, bars, scale) => `
  <g transform="translate(512 512) scale(${scale}) translate(-512 -512)">
    <path fill="${fill}" d="M262 250h500a90 90 0 0 1 90 90v290a90 90 0 0 1-90 90H520L368 842c-14 11-34 1-34-17V720h-72a90 90 0 0 1-90-90V340a90 90 0 0 1 90-90z"/>
    <rect fill="${bars}" x="322" y="500" width="92" height="130" rx="30"/>
    <rect fill="${bars}" x="466" y="420" width="92" height="210" rx="30"/>
    <rect fill="${bars}" x="610" y="340" width="92" height="290" rx="30"/>
  </g>`;

const page = (size, bg, inner) => `<!doctype html><html><body style="margin:0;background:${bg}">
<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 1024 1024">${inner}</svg></body></html>`;

const files = {
  'icon.png': [1024, INK, mark(SAFFRON, INK, 0.92)],
  'android-icon-foreground.png': [1024, 'transparent', mark(SAFFRON, INK, 0.6)],
  'android-icon-monochrome.png': [1024, 'transparent', mark('#FFFFFF', '#000000', 0.6).replace(/<rect fill="#000000"[^>]*>/g, '')],
  'splash-icon.png': [512, 'transparent', mark(SAFFRON, INK, 0.92)],
  'favicon.png': [64, INK, mark(SAFFRON, INK, 0.92)],
};

const tmp = mkdtempSync(join(tmpdir(), 'sb-icons-'));
for (const [name, [size, bg, inner]] of Object.entries(files)) {
  const html = join(tmp, `${name}.html`);
  writeFileSync(html, page(size, bg, inner));
  execFileSync(chrome, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--default-background-color=00000000', `--window-size=${size},${size}`, `--screenshot=${join(out, name)}`, pathToFileURL(html).href], { stdio: 'ignore' });
  console.log('wrote', name);
}
rmSync(tmp, { recursive: true, force: true });
