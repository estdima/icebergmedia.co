/* Draws og-image.jpg, the picture that shows when the site is shared as a link (1200 x 630): the page's own first screen,
   with the logo and the line about what we do instead of the menu and the buttons.
   Run from the site's folder, with Playwright installed: node tools/og-image.js [out.jpg] */
const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const SITE = path.resolve(__dirname, '..');
const OUT = process.argv[2] || path.join(SITE, 'og-image.jpg');
const TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.woff2': 'font/woff2' };

const CHANGES = `
  .site-nav, .header-book, .scroll-hint, .hero-cta, .dive-stage::after { display: none !important; }
  .brand { height: 78px; padding: 0 30px 0 36px; }
  .brand img { height: 43px; }
  :root { --pad: 36px !important; --head: 72px !important; }
  .dive-stage .what { position: absolute; left: var(--pad); top: calc(var(--base) + 0.17 * var(--fs)); margin: 0; font-size: 32px; font-weight: 500; line-height: 1.2; letter-spacing: -0.005em; color: var(--ink); }`;

(async () => {
  const server = http.createServer((req, res) => {
    const file = path.join(SITE, req.url === '/' ? 'index.html' : decodeURIComponent(req.url.split('?')[0]));
    if (!file.startsWith(SITE) || !fs.existsSync(file)) return res.writeHead(404).end();
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
    return fs.createReadStream(file).pipe(res);
  });
  await new Promise((done) => { server.listen(0, '127.0.0.1', done); });
  const browser = await chromium.launch();
  // twice the size, for photos and letters of full quality, then halved by the canvas below
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 2, reducedMotion: 'reduce' });
  await page.goto('http://127.0.0.1:' + server.address().port + '/', { waitUntil: 'networkidle' });
  await page.addStyleTag({ content: CHANGES });
  await page.evaluate(() => {
    const line = document.createElement('p');
    line.className = 'what';
    line.textContent = document.querySelector('.footer-tag').textContent;
    document.querySelector('.dive-stage').append(line);
    return document.fonts.ready;
  });
  await page.waitForTimeout(300);
  const png = await page.screenshot({ type: 'png' });
  const small = await page.evaluate(async (src) => {
    const im = new Image();
    im.src = src;
    await im.decode();
    const c = document.createElement('canvas');
    c.width = 1200;
    c.height = 630;
    const g = c.getContext('2d');
    g.imageSmoothingQuality = 'high';
    g.drawImage(im, 0, 0, 1200, 630);
    return c.toDataURL('image/jpeg', 0.88);
  }, 'data:image/png;base64,' + png.toString('base64'));
  fs.writeFileSync(OUT, Buffer.from(small.split(',')[1], 'base64'));
  await browser.close();
  server.close();
})();
