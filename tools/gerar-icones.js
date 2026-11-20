// Gera os ícones do app (SVG da marca → PNGs) na pasta icons/.
// Uso: node tools/gerar-icones.js   (requer Playwright: npm i -D playwright && npx playwright install chromium)
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const OUT = process.argv[2] || path.join(__dirname, '..', 'icons');

// Símbolo: haltere verde com pegada dourada + brilho dourado. Canvas 512.
const symbol = `
  <g fill="#00E676">
    <rect x="92"  y="231" width="24" height="50"  rx="9"/>
    <rect x="396" y="231" width="24" height="50"  rx="9"/>
    <rect x="112" y="199" width="38" height="114" rx="13"/>
    <rect x="362" y="199" width="38" height="114" rx="13"/>
    <rect x="148" y="178" width="40" height="156" rx="14"/>
    <rect x="324" y="178" width="40" height="156" rx="14"/>
    <rect x="186" y="243" width="140" height="26" rx="13"/>
  </g>
  <rect x="222" y="240" width="68" height="32" rx="16" fill="#FFD700"/>
  <g fill="#FFD700" opacity=".55">
    <rect x="236" y="240" width="5" height="32"/><rect x="253.5" y="240" width="5" height="32"/><rect x="271" y="240" width="5" height="32"/>
  </g>
  <path fill="#FFD700" d="M398 96 L407 125 L436 134 L407 143 L398 172 L389 143 L360 134 L389 125 Z"/>`;

const defs = `<defs>
    <radialGradient id="glow" cx="50%" cy="50%" r="50%">
      <stop offset="0" stop-color="#00E676" stop-opacity=".16"/>
      <stop offset="1" stop-color="#00E676" stop-opacity="0"/>
    </radialGradient>
  </defs>`;

// any: cantos arredondados; full: quadrado cheio (iOS/maskable recortam sozinhos)
const svg = ({ rounded, scale }) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  ${defs}
  <rect width="512" height="512" ${rounded ? 'rx="112"' : ''} fill="#080C14"/>
  <circle cx="256" cy="256" r="230" fill="url(#glow)"/>
  <g transform="translate(256 256) scale(${scale}) translate(-256 -256)">${symbol}
  </g>
</svg>
`;

const files = {
  'icon.svg':          svg({ rounded: true,  scale: 1 }),
  'icon-maskable.svg': svg({ rounded: false, scale: 0.74 }), // tudo dentro da zona segura (raio 40%)
  'icon-apple.svg':    svg({ rounded: false, scale: 0.9 }),
};
for (const [f, c] of Object.entries(files)) fs.writeFileSync(path.join(OUT, f), c);

const jobs = [
  ...[72, 96, 128, 144, 152, 192, 384, 512].map(s => ['icon.svg', `icon-${s}.png`, s]),
  ['icon-maskable.svg', 'icon-maskable-192.png', 192],
  ['icon-maskable.svg', 'icon-maskable-512.png', 512],
  ['icon-apple.svg', 'apple-touch-icon.png', 180],
  ['icon.svg', 'favicon-32.png', 32],
];

(async () => {
  const browser = await chromium.launch();
  for (const [src, dst, size] of jobs) {
    const page = await browser.newPage({ viewport: { width: size, height: size }, deviceScaleFactor: 1 });
    const data = 'data:image/svg+xml;base64,' + Buffer.from(files[src]).toString('base64');
    await page.setContent(`<html><body style="margin:0;background:transparent"><img src="${data}" width="${size}" height="${size}" style="display:block"></body></html>`);
    await page.waitForFunction(() => document.images[0].complete);
    await page.screenshot({ path: path.join(OUT, dst), omitBackground: true, clip: { x: 0, y: 0, width: size, height: size } });
    await page.close();
  }
  await browser.close();
  console.log('ok', jobs.length);
})();
