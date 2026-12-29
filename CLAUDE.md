# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Overview

Static personal website for Henry Pan (henrybpan.com), deployed via GitHub Pages. No build system — all files are plain HTML/CSS/JS served directly.

## Deployment

Push to `main` → GitHub Pages auto-deploys. The custom domain `henrybpan.com` is configured via `CNAME`. The `.nojekyll` file disables Jekyll processing so GitHub Pages serves files as-is.

## Architecture

The site is a collection of standalone HTML files. Every live page except the homepage and `/card` links one shared stylesheet, `/assets/site.css`. Layout used by a single page stays in that page's `<style>`, and JS is inlined.

**Page structure:**
- `index.html` — Landing page (Friedrich painting cover, then a letter; see "Home page" below)
- `card/index.html` — The old flip business card, preserved as an easter egg. `noindex`. Keeps its own cinematic dark aesthetic.
- `director/index.html` — Paid offer page (DWY $750 / DFY $1,500). Has FAQ, testimonials grid, inverted final CTA block.
- `director/welcome/index.html` — Post-payment welcome page (GitHub username capture form). `noindex`.
- `text/index.html` — SMS list signup page.
- `call/index.html` — "Book a call" from the homepage. Embeds four Cal.com calendars: two calls, each by card (Stripe, $100 / $300) or by Venmo/Zelle/wire (`-direct`, $97 / $297, Henry confirms by hand once paid). Prices live in Cal.com and are repeated on this page. The repo is public: never put a free call's Cal link in it (a test checks the pages).
- `community/index.html` — Two rooms (free Bible study + paid content review). `noindex` — hidden until deliverable is defined.
- `projects/index.html` — Projects. The family tree entry must stay without links or names (it is private).
- `writings/index.html`, `essays/index.html` — the same essay list, with and without an intro. New essays come from Substack (see below); a hand-written one must be added to both.
- `newsletter/index.html` — email signup page. `subscribe/` redirects to it. Never store subscriber emails in this repo (it is public); Substack holds the list.
- `about/` — archived; redirects to the homepage's "About me" (`/#about`). Original kept in `_archive/`.
- `contact/`, `affiliates/` — removed; redirect to `/` and `/ugc-deals/`. People email `henry@launchpointhq.com` (envelope icon).
- `ugc-deals/index.html` — UGC Deals: Launchpoint brand deals, the only affiliate page.
- `library/`, `lindy-library/` — archived; both redirect to `/bookshelf/`. Originals kept in `_archive/`.
- `testimonies-results/index.html` — video testimonial grid. `noindex` — accessible via direct link from `/director` only, not listed in nav.
- `work-with-me/index.html` — Instant redirect to `/director` (`<meta http-equiv="refresh">` + JS `location.replace`). Not themed because it never renders for long.
- Legacy redirects: `essays.html`, `recommendations.html`, `work-with-me.html` may exist alongside the directory versions.

**Design system (`/assets/site.css`):**
- Colours and fonts are the homepage's: `--paper --ink --mut --rule --rust`, `--head` (Advercase, page titles only), `--body` (Newsreader; its italic is every smaller header and link row). The values are repeated in `:root` in `index.html`; a test keeps them equal.
- Left-aligned 39rem column (`.wrap`, or `.wrap--wide` for grids). Small back link (`.home-link`: "← back home", or "← writings" on essays), then `h1.title`, then an optional `.meta` or `.lede`.
- Shared parts: `.prose`, `.footnotes`, `.list` (ruled link rows), `.dashes`, `.steps`, `.button` (`--line`), `.field`, `.box` (`--ink`), `.cross`, `.more`. Use these before writing new CSS.
- Footer: every live page ends with the same `.site-foot` (page links, socials, email). It is written once, in `FOOTER_PAGES` / `SOCIALS` / `EMAIL` in `scripts/dashboard_lib.py`; after a change run `python3 scripts/sync_footer.py`. Icons are in `/assets/icons.svg`. The homepage has its own copy of the links. `tests/test_pages.py` fails if a page is missing the footer.
- Link popups (like Wikipedia): `/assets/previews.js`, loaded by the shared footer and by `index.html`. Henry wants them on few links: only those inside `.prose` / `.words`, project links and the latest video (`WHERE` in the script), never menus, essay lists or social links. Popups for our own pages are read live from the page (title, first lines, first photo in `.prose`), footnotes from the note. Outside links only get one if they are in `/assets/data/link-previews.json` (pictures in `/assets/previews/`, about 700px wide; a project's title must match its name on `/projects/`); YouTube videos work on their own. Add `data-no-preview` to a link to turn it off. After changing the script, bump `PREVIEWS_SRC` in `scripts/dashboard_lib.py`, run `sync_footer.py`, and bump the tag in `index.html`. Tests: `test/previews.test.mjs`.
- One light look, no dark mode. No tracked caps, rounded pills or shadows.
- The `/card` page keeps its cinematic dark aesthetic (`#1C0A06`); that's intentional and must stay.
- `archive/`, `sandbox/`, `graph/` and `_archive/` are old and unlinked. They keep their old look; only they use `/assets/theme.css`.

**Home page (`index.html`) — "Wanderer above the Sea of Fog":**
- Self-contained: does not link `site.css`. Advercase headings, Newsreader body. Colours are taken from the painting (fog, coat, rock).
- **Phone (< 900px):** a smaller version of the desktop cover (`/assets/home/wanderer-phone.webp`, 1600px wide, made from `wanderer.jpg`), fading into the page, then the letter: About me, three links (video / essays / call), small link row, socials. It does not move, and phones do not download the fog or the big painting. Sizes are variables on `.cover` (`--tall`, `--f`, `--shift`); desktop overrides them.
- **Desktop (≥ 900px):** full-screen painting (`/assets/home/wanderer.jpg`) with "Henry" and "Pan" either side of the man. Scrolling raises `/assets/home/fog.webp` over it (`--rise`, 0 to 1) and the same letter comes up out of the fog.
- `--paper` must match the solid colour baked into `fog.webp` (`#e8eaf0`), or a seam shows.
- `.fog-rises` on `<html>` turns the effect on. Without JS or with reduced motion, the cover is still and the text sits below it.
- The letter opens with "About me". On desktop the column (53rem) is wide enough to keep each bullet on a single line; longer asides go in the footnotes (`.notes`).
- The latest video ID is hardcoded in the "Watch my latest video" link (both `href` and `data-youtube-video`). Phones try the YouTube app first.

**Card page (`/card/index.html`) — preserved easter egg:**
- Verbatim copy of the pre-redesign homepage.
- Adds `<meta name="robots" content="noindex, nofollow">`.
- Adds small muted `← home` link top-left so it's not a dead end.
- Keeps its dark `#1C0A06` palette, flip-card UX, "see more" popup with scattered mini-cards.

## Conventions

- When `site.css` changes, bump `?v=N` on every page and in `SITE_CSS_HREF` (`scripts/dashboard_lib.py`). `tests/test_pages.py` fails if any live page is missed or uses an old stylesheet.
- Responsive sizing uses `clamp()` and `min()` — avoid fixed pixel values for layout dimensions.
- Font sizes on the card use `em` relative to the card's root `font-size` (set via `clamp()` on `.card-face`).
- `@media (prefers-reduced-motion: reduce)` blocks must be included when adding any animation.
- Social links use `target="_blank" rel="noopener noreferrer"` — maintain this on all external links.
- Logo: the HP monogram with a cross, the site's `--paper` `#e8eaf0` on its `--ink` `#16211d`, with rounded corners on the letters and the tile. Vector files are in `/assets/logo/`. `/favicon.png` (root) is a copy of `/assets/logo/hp-tile.png`; every page links it as `/favicon.png?v=6`. Bump that number on every page and in `scripts/dashboard_lib.py` when it changes.
- Open Graph + Twitter Card meta tags live only on `index.html`; preview image is `/preview.jpg` (a 1200x630 screenshot of the desktop cover; retake it if the cover changes); canonical URL is `https://henrybpan.com/`.
- New page: copy the `<head>` and shell from `writings/index.html`, footer included. For photos beside the text, see the `<style>` in `now/index.html` (photos in `/assets/now/`, 1200px wide).

## Essays from Substack

Henry publishes on Substack, then `scripts/publish_essays.sh` is run on Henry's computer: it runs `scripts/sync_essays.py`, commits and pushes. (Not a GitHub Action: Substack answers GitHub's servers with 403.) The sync writes `essays/<slug>/index.html` in our design and adds a row to `/writings` and `/essays`. Every Substack post becomes an essay here.

- Pages with the "synced from Substack" comment follow edits made on Substack: change the text there, not here. Pages without it (the first six) are never touched by the sync.
- `scripts/substack.py` turns Substack's HTML into ours (only tags in `KEEP` get through; embeds become links). Tests: `tests/test_sync_essays.py`.
- To only write the files, without publishing: `python3 scripts/sync_essays.py`. Deleting a post on Substack does not delete it here.
- The signup box is `SIGNUP` in `scripts/dashboard_lib.py`; after a change run `python3 scripts/sync_footer.py`. It opens Substack's page with the email filled in.

## Accountability dashboard

The homepage used to be a Camel-pack accountability dashboard. It no longer renders this data; the build below still publishes devotionals.

**Publishing a devotional:** add `_devotionals/YYYY-MM-DD-slug.md` with frontmatter
`title:` + `date:` (YYYY-MM-DD), body in markdown. Then run
`cd scripts && python3 build_dashboard.py` (omit `--offline` to refresh the latest
YouTube video). Commit the new `devotionals/<slug>/` + `devotionals/index.html` +
`assets/data/dates.json`. Push → GitHub Pages deploys.

**Data flow:** the build writes `assets/data/dates.json`
(`devotionalDates`, `latestDevotional`, `latestVideo`, `lastVideo`, `lastEssay`).
`assets/home.js` fetches it and renders the scoreboard (via `assets/scoreboard.js`),
the engraved video plate (click-to-play), and the latest devotional. The scoreboard
streak/status is computed client-side from today's date, so a missed day shows as
broken without a rebuild.

**Commitments config:** `_commitments.json` holds `youtubeChannelId` and `lastEssay`
(bump `lastEssay` when a new essay ships so the monthly cell stays accurate).

**Tests:** `python3 -m pytest tests` and
`node --test test/*.test.mjs`.

## Testimonies & Results page

**File:** `testimonies-results/index.html`

- 2-column CSS grid of client cards (1-column on phones)
- Each card: circular profile photo (52px), `@username` linking to Instagram, IG/TikTok follower badges, HTML5 `<video>` testimonial
- Profile photos downloaded from Instagram and stored at `/testimonials/photos/{safe_username}.jpg` — safe name replaces `.` with `_` (e.g. `leogibson_mp4.jpg`)
- Testimonial videos live at `/testimonials/{username}_testimonial.MOV`
- `justtonch` card has no video (Instagram + TikTok stats only)
- Scraper script at `scripts/scrape_photos.py` — requires `playwright` + `playwright install chromium`; run once to refresh photos

**Client social data (hardcoded — update manually when counts change):**

| Username | Instagram | TikTok |
|---|---|---|
| seb.e.kho | 25.8k | — |
| rohabits | 101k | 65.6k |
| sheancreates | 10.3k | — |
| ericvwrld | 5.9k | — |
| lifeofdiegogabriel | 13.2k | — |
| leogibson.mp4 | 16.4k | 27.3k |
| jaqoea | 10k | 13.5k |
| justtonch | 17.5k | 28.2k |

## Card page popup cards (mini navigation — easter egg)

*Lives at `/card/index.html` — the preserved old flip-card homepage, no longer the site's landing page.*

- 5 mini business cards fly out from center on "more info" click: About, Essays, Recommendations, Work with Me, Results
- Scatter placement hits all four quadrants (lower-left, upper-right, upper-left, lower-right, top-center) — "cards tossed on a table" feel
- `homePos()` clamps all positions to viewport bounds (8px margin) — handles mobile safely
- Positions defined in `placements[]` array as `{ dx, dy, rot, delay }` — dx/dy are fractions of viewport

**Popup card structure:**
- Each card is a `<div class="popup-card">` wrapping an `<a class="popup-card-link">` — NOT a bare anchor
- `.popup-card-link` uses `position: absolute; inset: 25%` — only the center 50% of the card triggers navigation
- The outer `<div>` handles all drag events; cursor never changes during drag (no `grab`/`grabbing`)
- `is-dragging` class: disables transitions + scale(1.05) + elevated shadow + z-index bump — no cursor change
- Drag threshold is 6px before `hasMoved` is set; `hasMoved` reset deferred with `requestAnimationFrame`
- Navigation blocked via `click` listener on the inner `<a>` (not the card div) when `hasMoved` is true
- Both `pointerup` and `pointercancel` call the shared `endDrag` function

## Bookshelf (`/bookshelf`)

Virtual-library style: books render as 3D spines on shelves (Currently reading / Read / To read), click a spine for the detail view (deep-linkable via `#slug`). Spines are real photos (`spine`, in `/assets/books/spines/`): one flat, upright crop per book, title reading downwards. `height_in` / `thickness_in` are the real book's inches and set its size on the shelf (`--in` in `spines.css` is one inch); without them the photo's proportions are used. `spine_other_edition: true` means the photo is a different edition from the cover, so the detail view keeps the drawn spine. Photo sources: `docs/bookshelf-spine-sources.md`. Data is `assets/data/library.json` (only `medium: "Book"` entries); add a `cover` path (`/assets/books/*.jpg`, editable in Pages CMS) for the detail view; a book with no spine photo gets a typeset spine in its cover's colour. Shared renderer: `assets/spines.js` + `assets/spines.css`; page logic in `assets/bookshelf.js`.
