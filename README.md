# icebergmedia.co

The Iceberg Media one-page website. Plain HTML, CSS and JavaScript: no build step, no frameworks, no cookies or trackers.

```
index.html          the page: dive hero, sample ads, how it works, guarantee, FAQ, contact, footer
privacy.html        privacy policy
404.html            page-not-found (uses /absolute paths on purpose)
assets/css/site.css all styles (brand colours are at the top)
assets/js/site.js   the dive, the ads reel, the laptop scene, the coin's moves, button glides, the header, Book a call,
                    reveals, FAQ, contact form
assets/js/water.js  the water that ripples under the mouse (WebGL 2, loaded once the page is idle)
assets/js/coin.js   the 3D guarantee coin (three.js), built from src/ (see "The guarantee coin")
src/                the coin's source and build (npm), not part of the site
assets/img/         logos and the two iceberg photos (WebP + JPG in several sizes)
assets/fonts/       Outfit and Instrument Serif (the steps' titles), self-hosted; Instrument Serif's licence is beside it
assets/ads/         the sample ads (still images, WebP)
og-image.jpg        the preview image shown when the link is shared
favicon.*, icon-*   the site icon for browser tabs, Google and phones. Google only takes icons in multiples of 48px (or SVG), so keep every linked icon at 48, 96, 192... (favicon.ico is for tools that only look there)
CNAME, .nojekyll    GitHub Pages settings for icebergmedia.co
```
## The sample ads

Still images only (no video in this section), with no box and no captions. In `index.html` they are one row
(`.ads-row`): the 9:16 ad, then the 4:5 ones (marked with the `ad-feed` class). With motion on, `site.js` turns the row
into a reel: the ads stand on a ring of see-through film (drawn on a canvas, with sprocket holes), seen from a little
above, and only the front of the ring is in view. A drag, a swipe, a sideways trackpad scroll, the arrow buttons, the
arrow keys or a click on a side ad turns it, and it settles on the nearest ad. With only a few ads the ring shows each
one more than once (the copies are hidden from screen readers). Without motion (reduced motion in the device's
settings) the row stays a plain row, and on phones the ads stack.

- `outerwear` (9:16, 720x1280), `black-friday` and `boot-fit` (4:5, 1080x1350), all in `assets/ads/` as WebP.

To add or swap an ad: save it as WebP without metadata (stills come as 1080x1350 for 4:5, 1080x1920 for 9:16). With
Python and Pillow: `Image.open('ad.jpg').save('assets/ads/name.webp', 'WEBP', quality=86, method=6)` (a WebP saved
this way carries no camera details). Then add or edit its `<figure>` in `.ads-row` with an `alt` text that says what
the ad shows; give 4:5 ads the `ad-feed` class. The reel takes any number of ads in any order. For the plain row
(without motion), also set the column sizes in `site.css` (`.ads-row`: 0.5625fr for a 9:16 ad, 0.8fr for a 4:5 one).

(`initAds` in `site.js` still plays a video ad if a figure has `data-video`, muted and only while visible, for later.)

Under the ads, "Run Ads like all the big brands" shows the Mammut, The North Face, Arc'teryx, Nike and Adidas logos,
faint, in one line (wrapping on phones). They are shown as examples of big brands, not as clients. Each file in
assets/img/brands/ is the brand's own logo shape, painted white and cropped tight; the heights in site.css (.b-mammut and
so on) make them look the same size.

## How it works

Three steps (`.steps`). Each has a big outlined number, a thin line icon (inline SVG), the title in two faces
(Instrument Serif, then its italic in ice blue), what happens and a link. Without motion, and on screens too short for
the scene, they sit in one framed row of three columns (stacked on phones).

With motion, the section is pinned for about four screens (`initHow` in `site.js`, `.h-pin` in `site.css`). It starts
as a plain screen with the heading: the screen of a laptop (a phone on phones held upright) seen from so close that it
fills the view. Scrolling pulls the view back into the deep, where the laptop floats with a blank screen; the steps slide
past in front of that screen one after another, with a progress line under it; then the view goes back into the screen
and the guarantee follows. The laptop and phone are drawn on a canvas (no pictures), only when the view moves; the slow
float is a CSS animation. The timeline (in screens of scroll) is at the top of `initHow`.

## The guarantee coin

A 3D silver coin (`assets/js/coin.js`): the front shows the 3 months seal, the back the Iceberg logo, engraved. With
motion, the section is pinned for about a screen: the coin starts a little bigger in the middle, turns over once on its
way to its place on the left, and the promise slides up beside it. It tilts towards the mouse (on touch screens it sways
a little by itself). Until the coin has loaded, or without WebGL, the same moves play with the flat seal in
`index.html`.

coin.js is built from `src/coin.js` with three.js: `cd src && npm install && npm run build` (writes
`assets/js/coin.js`). It loads once the page is idle, only on devices that get the WebGL parts (below).

## The water

In the deep part (from the end of the dive to Contact) the water moves: the mouse leaves ripples and a click drops a
splash; on phones a finger does the same. It is one WebGL 2 canvas behind those sections (`assets/js/water.js`), with
soft drifting light. It lowers its own resolution if the device can't keep up, and stops while off screen.

The WebGL parts (water and the 3D coin) only run on devices with a real graphics card and motion allowed (`gpu()` in
`site.js`); the robots that test page speed and very old computers get the plain navy and the flat seal. Add `?gl` to
the address to force WebGL on for tests.

## Book a call, and button glides

Book a call is always there: in the header, in the hero, in the first step, in the guarantee, and as a floating button
at the bottom right while the header is away (from the end of the hero until Contact comes into view).

A button or link that jumps down the page glides there without playing the animations on the way: for the glide the
page switches to its finished, still version (`html.flat`, where the dive is its whole photo and each pinned section is
one still screen), then switches back where it lands. A link from another page to a section (`/#faq`) lands in the same
place as the button would.

## Speed

Everything below the first screen is set up right after the first paint, and fonts swap in. The ads load as they come
near the screen; the Contact photo, the water and the coin load when the page is idle. A page-speed check (Lighthouse,
2026-12-19) gave 98/100 on a slow phone and 100/100 on a computer, with no layout shifts.

## The contact form

Connected (2026-11-19). The Google Sheet and Apps Script were set up from `form-backend/SETUP.md` (kept outside the
website folder), and the web app URL is in `assets/js/site.js`:

```js
const FORM_ENDPOINT = 'https://script.google.com/macros/s/.../exec';
```

If it is ever emptied, the form opens a pre-filled email to dimitrius@icebergmedia.co instead. After changing the
script, publish it as a new version of the same deployment (see SETUP.md) so this URL stays the same.

## Put it live (GitHub Pages)

1. Push this folder to the root of the public repository `estdima/icebergmedia.co` (created 2026-11-19).
2. Repository **Settings > Pages**: Source **Deploy from a branch**, branch `main`, folder `/ (root)`.
   The custom domain `icebergmedia.co` comes from the `CNAME` file.
3. At GoDaddy, **DNS** for icebergmedia.co: add four `A` records for `@` pointing to
   `185.199.108.153`, `185.199.109.153`, `185.199.110.153`, `185.199.111.153`,
   and a `CNAME` record `www` pointing to `estdima.github.io`.
   Remove GoDaddy's parked-page `A` record for `@` if there is one. Leave the email records (MX, TXT) as they are.
4. When GitHub shows the domain as verified, tick **Enforce HTTPS**.

## Later

- Adding analytics or ad pixels (Meta Pixel, Google tag) means updating `privacy.html` and adding a cookie banner for EU and UK visitors.
- Once the company is registered, add its legal name and address to "Who we are" in `privacy.html`.
- To preview locally: `python3 -m http.server` in this folder, then open http://localhost:8000.
