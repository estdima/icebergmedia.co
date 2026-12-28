# icebergmedia.co

The Iceberg Media one-page website. Plain HTML, CSS and JavaScript: no build step, no frameworks, no cookies or trackers.

```
index.html          the page: dive hero, sample ads, how it works, guarantee, FAQ, contact, footer
privacy.html        privacy policy
quiz/index.html     the quiz for people who come from Instagram, unlisted (see "The quiz")
404.html            page-not-found (uses /absolute paths on purpose)
assets/css/site.css all styles (the look, the colours and the fonts are at the top)
assets/js/site.js   the dive, the ads reel, the laptop scene, the coin's moves, button glides, the header, Book a call,
                    reveals, FAQ, contact form
assets/css/quiz.css, assets/js/quiz.js   the quiz's own styles and script
assets/js/gl/       the 3D scenes, plain WebGL 2 without a library, loaded after the page itself:
                    reel.js (the film), device.js (the laptop, the phone, the hooks), coin.js, water.js; core.js is shared
assets/img/         logos, the two iceberg photos (WebP + JPG in several sizes), the iceberg cut out of each of them
                    (iceberg-tip, iceberg-contact-tip), the laptop, the coin, the light in the water (caustic).
                    logo-sky.svg is the logo at the top of the page, over the sky; logo-dark.svg is for dark grounds.
                    email-logo.png is in the form's emails; logo-light.svg isn't used on the site
assets/fonts/       Special Gothic in three widths, self-hosted, with its licence
assets/ads/         the sample ads (still images, WebP)
tools/              the scripts that made the pictures and the fonts; not part of the page (see "The tools")
og-image.jpg        the preview image shown when the link is shared
favicon.*, icon-*   the site icon for browser tabs, Google and phones. Google only takes icons in multiples of 48px (or SVG), so keep every linked icon at 48, 96, 192... (favicon.ico is for tools that only look there)
CNAME, .nojekyll    GitHub Pages settings for icebergmedia.co
```

## The look

One dive from the sky to the deep and back. Poster lettering that fills the width of the screen, real light falling
through deep water, silver things in front of it, and flat, square blocks of navy and ice for the buttons. The logo and
the links in the header have no block: they float over the sky, and turn white when the bar goes solid further down.
No boxes round the sections, no glows, no pill shapes and no small labels above the headings.

The type is one family, Special Gothic: a narrow cut for the big headings, a wide one for the first line of each step,
and the normal one for text. Colours and sizes are variables at the top of `site.css`. Widths are in `--vw`, a hundredth
of the page's width, not in `vw`: `vw` also counts the scrollbar, which takes up room on Windows, and then headings as
wide as the page would run into its margin (a few lines at the top of `index.html` set it).

The first screen is three layers: the photo, the headline, and the iceberg cut out of the same photo in front of it, so
the peak stands between "truly" and "work." As the camera sinks, the iceberg rises over the words and they set behind the
horizon. Where everything sits is worked out in `site.css` (`.dive`) for any screen; browsers that can, run the dive in
CSS, and `site.js` moves it in the others.

The page ends as it began: back at the surface, "Contact us" stands in the sky behind the second iceberg in the same three
layers, and the form is written on fine lines in the sky beside it, like the lines between the questions above. It has no
panel, on purpose: a box on that sky looked hard and out of place. On phones the heading comes first, then the form, then
the iceberg.

## The motion

Everything that moves is made to stay smooth on a phone in the middle of a swipe:

- Nothing is made ready while the page moves. A 3D scene's pictures, its programs and its first frame take longer than one
  frame of the screen, so they are done one piece at a time while the page stands still, long before the scene comes up
  (`turns` and `prepare` in `site.js`; `warm()` in the modules draws everything once, unseen).
- What slides by itself (the steps, the guarantee's promise, the questions, the headings) moves finished layers, with
  transforms and opacity only, so the browser can do it without the page's script and without laying the page out again.
  An answer that opens slides the rest of the page down instead of growing (`initFaq`).
- What follows the scroll or the mouse (the view into the laptop, the hooks, the coin, the film) follows on springs that
  don't swing back and that look the same at any frame rate (`follower` in `site.js`).
- Fast things have a little motion blur, as a camera would give them: the film while it runs (`gl/reel.js`) and the titles
  of the steps while they slide (`.run` in `site.css`, painted once by `paint` in `site.js`).
- A scene that only floats draws every second frame, and one that can't keep up draws fewer pixels (`stageScene`).

## The sample ads

Still images only, with no captions. In `index.html` they are one row (`.ads-row`). With motion on, `site.js` turns the
row into a loop of see-through 35mm film with the ads as its frames (`gl/reel.js`), seen from a little above, with only
the front of the loop in view. A drag, a swipe, a sideways trackpad scroll, the arrow buttons, the arrow keys or a click
on a side ad turns it, and it settles on the nearest ad. With only a few ads the film shows each one more than once.
Without motion or 3D, the row is a flat strip of the same film.

The five samples are for made-up brands in five different niches: hot sauce (Loud Uncle), face cream (Ondée), running
shoes (Pronk), dog beds (Oaf) and sofas (Stayput). The first one in the row is the one that faces the visitor when the
film comes to rest, with the others on both sides. Neighbours have clearly different colours on purpose.

To add or swap an ad: save it as WebP without metadata (stills come as 1080x1350 for 4:5, 1080x1920 for 9:16). With
Python and Pillow: `Image.open('ad.png').save('assets/ads/name.webp', 'WEBP', quality=80, method=6)` (a WebP saved
this way carries no camera details; aim for under 200 KB). Then add or edit its `<figure class="ad">` in `.ads-row`,
with the picture's real `width` and `height` and an `alt` text that says what the ad shows. Any number of ads (up to
12), any shape, any order.

Under the ads, "Run Ads like all the big brands" shows the Mammut, The North Face, Arc'teryx, Nike and Adidas logos,
faint, in one line. On phones they stand one under the other like the credits of a film, each at its brightest in the
middle of the screen: a place to breathe between two busy scenes. They are shown as examples of big brands, not as clients. Each file in
assets/img/brands/ is the brand's own logo shape, painted white and cropped tight; the heights in site.css (.b-mammut and
so on) make them look the same size.

## How it works

Three steps (`.steps`), each with its title in two widths of the same family, set to the same length, a thin line icon
(inline SVG), what happens and a link. Without motion or 3D, and on screens too short for the scene, they are three rows,
each beside a big outlined number.

With motion, the section is pinned for four screens (`initHow` in `site.js`, `.h-pin` in `site.css`). It starts as a
plain screen with the heading: the screen of a laptop (a phone on phones held upright) seen from so close that it fills
the view. Scrolling pulls the view back into the deep, where the laptop floats with a blank screen, and the steps slide
past in front of it one after another. The scroll only says which step is in front (`NEXT` in `initHow`); it slides in by
itself, always at the same pace (`--slide` in `site.css`), so it never races past or stops halfway. With step 2, fishing hooks come down around it; with step 3 the losers are cut and
sink, and the winners stay. Then the guarantee's coin appears on the laptop's screen and the view goes back into it. The
timeline (in screens of scroll) is at the top of `initHow`.

If a step's words change, change `--w1` and `--w2` in `site.css` (how wide each line of the title is, in its own font
size), so that both lines keep the same length.

## The guarantee coin

A struck silver coin (`gl/coin.js`): the front shows the 3 months seal, the back the Iceberg logo. The section starts
while the view is still going into the laptop's screen, with the coin on it; then the coin turns over once on its way to
its place on the left, and the promise slides up beside it by itself. It tilts towards the mouse (on touch screens it sways a
little by itself). Until it has loaded, or without 3D, the same moves play with two pictures of it. On screens where the
whole promise doesn't fit, the section isn't pinned and the coin only turns over as it comes into view. There are no
lines above or below the section, on purpose: they made the coin's moves look crooked.

## The water

In the deep part (from the end of the dive to Contact) daylight falls through the water and slowly moves; the mouse
leaves ripples and a click drops a splash; on phones a finger does the same. It is one canvas behind those sections
(`gl/water.js`). The light changes on the way down the page (its plan is in `measure`): it dims behind small text and
gathers behind the laptop and the coin. The ripples are kept calm: they fade within a second or so, close to where they
were made, never come back from the edges of the screen, and look the same at any frame rate. To make them livelier or
calmer, change `SPEED`, `EVEN` and `LAST` in `gl/water.js`, and `hard` for the push of the mouse. The water lowers its own
resolution if the device can't keep up, and stops while off screen.

The 3D scenes only run on devices with a real graphics card, motion allowed and no data saver (`gpu()` in `site.js`); the
robots that test page speed and very old computers get the still versions. Add `?gl` to the address to force them on for
tests. If many frames come late, a scene draws fewer pixels (`stageScene`); it first measures how fast the browser runs
(`takePace`), so a phone or laptop that saves battery, at half the frame rate, still gets the sharp picture.

## Book a call, and button glides

Book a call is always there: in the header, in the hero, in the first step, in the guarantee, and as a block in the
bottom right corner while the header is away (from the end of the hero until Contact comes into view; it also waits while
the guarantee's own button is on the screen).

A button or link that jumps down the page glides there without playing the animations on the way: for the glide the
page switches to its finished, still version (`html.flat`, where the dive is its whole photo and each pinned section is
one still screen), then switches back where it lands. Contact lands with its first words just under the header, and on a
phone so that the whole form is on the screen (`landing`). A link from another page to a section (`/#faq`) lands in the same
place as the button would. After a reload, or on coming back from another page, visitors are where they were (`initPlace`):
the browser can't do that by itself, because the page grows while it is set up. The place is kept with the page in the
browser's own history, not in a cookie or in storage.

## The tools

Nothing here is needed to run or change the page. They remake its pictures and fonts, and each says at the top what it
needs and how to run it:

```
fonts.py            cuts Special Gothic down to the characters and widths the site uses
iceberg-tip.py      cuts the iceberg out of the hero photo and out of Contact's
laptop.py           models and renders the laptop (Blender)
coin-relief.py      draws the coin's two faces as reliefs
coin-stills.js      takes the two still pictures of the finished coin
caustic.py          works out the light that moving water throws on things
og-image.js         draws the preview image for shared links from the page itself; run it again if the hero changes
```

## Speed

Everything below the first screen is set up right after the first paint, and fonts swap in. The ads load as
they come near the screen; the Contact photo, the water and the 3D scenes load once the page is idle (or sooner, when
their section comes near), and a scene gives its graphics memory back when its section is far away. A page-speed check
(Lighthouse, 2026-12-22, on a local server that compresses like GitHub Pages) gave 95 to 97 out of 100 on a slow phone and
100 on a computer, with no layout shifts, and 100 for accessibility.

## The contact form

Connected (2026-11-19). The Google Sheet and Apps Script were set up from `form-backend/SETUP.md` (kept outside the
website folder), and the web app URL is in `assets/js/site.js`:

```js
const FORM_ENDPOINT = 'https://script.google.com/macros/s/.../exec';
```

If it is ever emptied, the form opens a pre-filled email to dimitrius@icebergmedia.co instead. After changing the
script, publish it as a new version of the same deployment (see SETUP.md) so this URL stays the same.

## The quiz

https://icebergmedia.co/quiz/ asks about the visitor's business and ads, one question per screen, and says whether we're a
great fit. Great fits get a button to Calendly with their name and email filled in; the others get a short no. The screen
starts above the water and sinks a little with every answer; a great fit comes back up.

It is unlisted: nothing links to it, it isn't in the sitemap, and it asks search engines to leave it out. It isn't secret:
anyone with the link can open it, and this repository is public, the rule for a great fit included.

The questions, the wording, the fit rule (`ENOUGH`, `isFit`) and the Calendly link are at the top of
`assets/js/quiz.js`. The answers go to the contact form's Apps Script, into the sheet's "Quiz" tab; the script needs the
version with `saveQuiz_` in it. To see which reel someone came from, add `?from=` and a word to the link, such as
`/quiz/?from=hooks`: it is saved in the Source column. Keep the slash before the question mark.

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
