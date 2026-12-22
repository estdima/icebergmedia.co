/* The coin as two still pictures (assets/img/coin-front.webp and coin-back.webp), taken from the page's own 3D coin.
   They stand in for it until it has loaded, and where 3D isn't available. Run it again if gl/coin.js or the reliefs change.

       npm install playwright && npx playwright install chromium
       node tools/coin-stills.js [folder to save in] */
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
const OUT = process.argv[2] || path.join(ROOT, 'assets/img');
const TYPES = { '.js': 'text/javascript', '.webp': 'image/webp' };

(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage();
  await page.route('http://site/**', (route) => {
    const file = path.join(ROOT, new URL(route.request().url()).pathname);
    if (file === path.join(ROOT, '/')) return route.fulfill({ contentType: 'text/html', body: '<!doctype html>' });
    return route.fulfill({ contentType: TYPES[path.extname(file)], body: fs.readFileSync(file) });
  });
  await page.goto('http://site/');
  for (const [side, turned] of [['front', 0], ['back', Math.PI]]) {
    const still = await page.evaluate(async (turn) => {
      const { createCoin } = await import('/assets/js/gl/coin.js');
      const { picture } = await import('/assets/js/gl/core.js');
      const canvas = document.createElement('canvas');
      const coin = await createCoin(canvas, { map: await picture('/assets/img/coin-1024.webp'), caustic: await picture('/assets/img/caustic.webp') });
      coin.size(1600);
      coin.draw(turn, -0.03, 0.06, 2);
      const small = Object.assign(document.createElement('canvas'), { width: 640, height: 640 }).getContext('2d');
      small.imageSmoothingQuality = 'high';
      small.drawImage(canvas, 0, 0, 640, 640);
      return small.canvas.toDataURL('image/webp', 0.86);
    }, turned);
    const file = path.join(OUT, `coin-${side}.webp`);
    fs.writeFileSync(file, Buffer.from(still.split(',')[1], 'base64'));
    console.log(file, fs.statSync(file).size);
  }
  await browser.close();
})();
