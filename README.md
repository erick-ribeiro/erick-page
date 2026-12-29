# erick.page

[![CI](https://github.com/erick-ribeiro/erick-page/actions/workflows/ci.yml/badge.svg)](https://github.com/erick-ribeiro/erick-page/actions/workflows/ci.yml)
[![Synthetic monitoring](https://github.com/erick-ribeiro/erick-page/actions/workflows/synthetic.yml/badge.svg)](https://github.com/erick-ribeiro/erick-page/actions/workflows/synthetic.yml)

My personal site, in Portuguese, English and Spanish. It is a static site: hand-written HTML, pencil-style SVG sketches, no framework and no external JavaScript; the only scripts are inline ones for the language choice, the article release date and the figure lightbox. It is hosted on Cloudflare Pages.

I work in quality engineering, so the repository is built the way I would want a product repository to be: one source of truth, fast feedback, tests that fail for real reasons, and a synthetic check on production.

## How it works

```
src/
  pages/home.pt.html     the home page, written in Portuguese (the source)
  i18n/home.{en,es}.json translations, keyed by the Portuguese text
  articles/{pt,en,es}.html
  assets/                share images, article diagrams, icons
  site.config.mjs        languages, routes and the article launch date
  lang.mjs               language negotiation and launch gate (pure functions)
functions/_middleware.js Cloudflare Pages function
scripts/
  i18n.mjs               extracts translatable units, renders a language
  fingerprint.mjs        content-hash names for images and the HTML rewrite
  build.mjs              builds dist/
  serve.mjs              local server, optionally emulating Cloudflare Pages
tests/
  unit/                  node:test
  e2e/                   Playwright, against the built site
  synthetic/             Playwright, against production
```

### No language switcher: the device decides

There is no language menu. The visitor's device language decides:

- **Pages:** `/pt/`, `/en/` and `/es/` hold the home page and the article.
- **Neutral URLs:** `https://erick.page/` and the shared article link pick the language. Portuguese and Spanish go to their own version; anything else goes to English.
- **On Cloudflare:** the function reads `Accept-Language`, honouring q-values, and answers `302` with `Vary: Accept-Language`.
- **Without the function** (for example, a plain upload): the neutral page applies the same rule in the browser with `navigator.languages`. The rule is a single function in `src/lang.mjs`, serialised into the page at build time, so the two paths cannot drift apart.
- **Search engines:** each language URL is a normal indexable page, linked to the others with `hreflang` and listed in the sitemap.

### Translations that cannot go stale

The Portuguese home page is the only hand-edited page. The build splits it into about 190 units:

- every paragraph, heading and list item;
- every screen-reader label;
- every hand-drawn label inside the sketches.

Each unit is keyed by its Portuguese text. If a Portuguese sentence changes, its old translation no longer matches. The build then fails and lists exactly which units need a new translation and which ones are no longer used. A sentence can't stay untranslated without anyone noticing.

Sketch labels are re-rendered in the target language with the same hand-drawn jitter as the original: per-letter rotation and baseline wobble, cycled so the line never drifts.

### An article with a release date

The first article ships before its launch date (9 Dec 2026, 08:00 in São Paulo), closed:

- **In the list:** it shows "coming soon" and has no link.
- **At its URL:** the page sends the visitor back to the home page.
- **At the launch instant:** the link and the page open by themselves, with no new deploy.

The Cloudflare function enforces this on the server. The page enforces it in the browser too.

### Cache: HTML revalidates, assets keep a hash in the name

Source files keep stable names (`harness-esteira-celular.webp`). The build writes `harness-esteira-celular.<hash>.webp`, where `<hash>` is the first 8 hex characters of the file’s SHA-256, and rewrites every HTML reference (`src`, `srcset`, `<source>`, `<link>`, lightbox `href`, `og:image`) in Portuguese, English and Spanish. CSS and JavaScript stay inline, so they travel with the HTML.

HTML is served with `Cache-Control: no-cache`, so the next visit picks up the new names. Fingerprinted assets are served with `Cache-Control: public, max-age=31536000, immutable`. `/favicon.ico` and `/apple-touch-icon.png` stay at the well-known paths for browsers that ask for them directly; the pages themselves use the hashed copies.

## Tests

`npm test` runs everything below. CI runs it on every push and pull request.

| Layer | Tool | What it catches |
|---|---|---|
| Unit | `node:test` | Accept-Language parsing (q-values, ties, garbage headers), every redirect rule, the exact launch instant, the Cloudflare function as the Pages runtime calls it, translation coverage, markup and links kept in translated text, the hand-drawn label renderer. |
| HTML | `html-validate` | Invalid or inaccessible markup in every built page (duplicate ids, missing `alt`, wrong nesting). |
| Language | Playwright | Devices in pt-BR, pt-PT, es-AR, es-ES, en-US, fr-FR and ja-JP land on the right page. Language URLs never redirect. No language switcher exists. |
| Launch | Playwright clock | Before launch: "coming soon", no link, the article URL goes home. At launch: the link opens the article. |
| Accessibility | axe-core | WCAG 2.1 A/AA on all pages and the 404. Also checked: one `h1`, no skipped heading levels, a keyboard skip link, every sketch either described or hidden from screen readers. |
| SEO and previews | Playwright | Title and description length, self canonical, the full `hreflang` set with `x-default`, Open Graph card with a real 1200×630 PNG, sitemap and robots, icons. |
| Links | Playwright | Every internal link, image and stylesheet resolves; in-page anchors exist; external links are https and safe with `target=_blank`; unknown URLs get a real 404. |
| Sketches | Playwright | Measures every rendered label in every drawing, per language and device, and fails when a translation collides with another label or leaves the drawing. |
| Layout | Playwright | No horizontal scroll from 320 px to 1920 px, and the right article diagram for the screen size. |
| Figures | Playwright | The two home sketches keep a 640 px `<picture>` source, open in an accessible lightbox, and still link to the image when JavaScript is off. |
| Translation | Playwright | No Portuguese left in the English and Spanish pages: visible text, screen-reader labels and the page head. |
| Budgets | Playwright | Page weight per page type, no external scripts, cumulative layout shift under 0.1. |
| Synthetic | Playwright | Production every six hours and after each deploy. Covers language redirects over real HTTP, the launch gate, previews, icons, sitemap, 404, security headers and a real browser render. In CI it also runs against a local emulation of Cloudflare Pages, so the server function is tested over HTTP before it ships. |

The end-to-end suite runs on four profiles: desktop Chromium, desktop WebKit, iPhone (WebKit) and Pixel (Chromium). Checks that do not depend on the engine (SEO, links, accessibility, budgets) run once, on Chromium.

The suite is checked against planted defects: low contrast, a broken internal link and a Portuguese sentence left in the Spanish page each turn it red. Before release, the sketch test also caught two real label collisions in the English translation.

## Run it

```bash
npm ci
npx playwright install chromium webkit
npm test                 # build, unit, HTML validation, end-to-end
npm run serve            # http://localhost:4173, static only
node scripts/serve.mjs 4174 --pages   # with the Cloudflare function and headers
SITE_URL=http://localhost:4174 npm run test:synthetic
```

## Deploy

Cloudflare Pages connected to this repository:

- **Build command:** `npm run build`
- **Output directory:** `dist`
- **Function:** `functions/_middleware.js` is picked up automatically.

Synthetic monitoring stays off until the repository variable `SITE_LIVE` is set to `true`.

## Changing the text

1. Edit `src/pages/home.pt.html`.
2. Run `npm run build`. It lists the units whose translation is missing or no longer used.
3. Update `src/i18n/home.en.json` and `src/i18n/home.es.json`, then run `npm test`. The sketch test tells you if a new label does not fit.

## License

The code is open; the content is not.

- **Code, under the [MIT License](LICENSE):** the build and i18n scripts (`scripts/`), the Cloudflare function (`functions/`), `src/lang.mjs`, `src/site.config.mjs`, the tests (`tests/`) and the configuration files. Reuse it freely.
- **Content, © 2026 Erick Ribeiro, all rights reserved:** the texts, articles and translations (`src/pages/`, `src/articles/`, `src/i18n/`), the pencil sketches and self-portrait drawn in the pages, and the images in `src/assets/`. Please do not republish them. Linking to the site is always welcome.
