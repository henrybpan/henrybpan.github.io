/* ============================================================
   PREVIEWS — Wikipedia-style popups when you rest the mouse on a link.
   - Links to other pages here: title, first lines and first photo, read
     from that page, so they are never out of date.
   - Footnote numbers: the footnote.
   - Outside links: only those in /assets/data/link-previews.json, plus
     YouTube videos.
   Not on social icons, buttons, email or "← back" links. Mouse and keyboard
   only; phones never load anything. Loaded by the shared footer
   (scripts/dashboard_lib.py) and by /index.html.
============================================================ */

const SHOW_AFTER = 350;
const HIDE_AFTER = 250;
const GAP = 10;
const EDGE = 12;
const ENOUGH_TEXT = 220;
const SAVED_URL = '/assets/data/link-previews.json';
const SKIP = '.home-link, .button, .socials a, .card-name, .badge, [data-no-preview]';

/* ---- Rules, no page needed (test/previews.test.mjs) ---- */

export const tidyPath = (path) => path.replace(/index\.html$/, '').replace(/\/*$/, '/');

const savedKey = (url) => (url.origin + url.pathname).replace(/\/+$/, '');

const videoId = (url) => (/(^|\.)youtube\.com$/.test(url.hostname) && url.pathname === '/watch' ? url.searchParams.get('v') : null);

/** What a link can show: 'note' | 'page' | 'video' | 'saved' | null */
export function kindOf(url, here, saved) {
  if (url.origin === here.origin) {
    const samePage = tidyPath(url.pathname) === tidyPath(here.pathname);
    if (samePage) return /^#fn\d/.test(url.hash) ? 'note' : null;
    return /\.(?!html$)\w+$/.test(url.pathname) ? null : 'page';
  }
  if (!url.protocol.startsWith('http')) return null;
  if (videoId(url)) return 'video';
  return saved[savedKey(url)] ? 'saved' : null;
}

/** Joins paragraphs until there is enough to read. */
export function joinText(parts, enough = ENOUGH_TEXT) {
  return parts
    .map((part) => part.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .reduce((text, part) => (text.length >= enough ? text : `${text} ${part}`.trim()), '');
}

const clamp = (n, low, high) => Math.max(low, Math.min(n, high));

/**
 * Where the popup goes, in window coordinates.
 * wordsEnd: for full-width rows, where the row's words end. The popup then sits
 * to the right of them, so the rows above and below stay readable.
 */
export function place(link, card, view, pointerX, wordsEnd = null) {
  const maxLeft = view.width - card.width - EDGE;
  const maxTop = view.height - card.height - EDGE;
  if (wordsEnd !== null && wordsEnd + 2 * GAP <= maxLeft) {
    const middle = (link.top + link.bottom - card.height) / 2;
    return { side: 'beside', left: clamp(link.right + 2 * GAP, wordsEnd + 2 * GAP, maxLeft), top: clamp(middle, EDGE, maxTop) };
  }
  const below = link.bottom + GAP;
  const above = link.top - GAP - card.height;
  const goAbove = below > maxTop && link.top > view.height - link.bottom;
  return {
    side: goAbove ? 'above' : 'below',
    left: clamp(pointerX - 28, EDGE, maxLeft),
    top: clamp(goAbove ? above : below, EDGE, maxTop),
  };
}

/* ---- What to show ---- */

const siteName = (url) => url.hostname.replace(/^www\./, '');

function plainText(element) {
  const copy = element.cloneNode(true);
  copy.querySelectorAll('sup, br').forEach((el) => el.replaceWith(el.matches('br') ? ' ' : ''));
  copy.querySelectorAll('a[href^="#fnref"]').forEach((el) => el.remove());
  return copy.textContent.replace(/\s+/g, ' ').trim();
}

/** Title, first lines and picture of one of our own pages. */
function readPage(doc) {
  const all = (selector) => [...doc.querySelectorAll(selector)];
  const meta = (name) => doc.querySelector(`meta[name="${name}"], meta[property="${name}"]`)?.content || '';
  const heading = doc.querySelector('h1.title:not(:has(span)), .letter h1.name');
  const photo = doc.querySelector('.prose figure img');
  const rows = [...new Set(all('.list .row-title').map(plainText))].slice(0, 4).join(' · ');
  const image = photo
    ? { src: photo.getAttribute('src'), tall: Number(photo.getAttribute('height')) > Number(photo.getAttribute('width')) }
    : { src: meta('og:image') && new URL(meta('og:image')).pathname, tall: false };
  return {
    title: heading ? plainText(heading) : doc.title.split(' — ')[0],
    text: joinText(all('.lede, .prose > p, .words > p').map(plainText)) || rows || meta('description'),
    ...(image.src ? { image: image.src, tall: image.tall } : {}),
  };
}

async function get(address) {
  const reply = await fetch(address);
  if (!reply.ok) throw new Error(`${reply.status} for ${address}`);
  return reply;
}

const loaders = {
  note: (url) => {
    const note = document.getElementById(url.hash.slice(1));
    return note && { text: plainText(note), note: true };
  },
  page: async (url) => readPage(new DOMParser().parseFromString(await (await get(url.pathname)).text(), 'text/html')),
  saved: (url, saved) => ({ ...saved[savedKey(url)], site: siteName(url) }),
  video: async (url) => {
    const { title } = await (await get(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(url.href)}`)).json();
    return { title, site: siteName(url), image: `https://i.ytimg.com/vi/${videoId(url)}/mqdefault.jpg` };
  },
};

/** Waits for the picture, so the popup never opens with a hole. A missing picture is left out. */
async function withPicture(preview) {
  if (!preview?.image) return preview;
  const picture = new Image();
  picture.src = preview.image;
  try {
    await picture.decode();
    return preview;
  } catch {
    const { image, tall, ...words } = preview;
    return words;
  }
}

/* ---- The popup ---- */

const STYLE = `
.preview { position: absolute; z-index: 50; display: flex; flex-direction: column; width: 21rem; max-width: calc(100vw - 24px);
  background: var(--paper); border: 1px solid var(--mut); color: var(--ink); font: 400 1.0625rem/1.4 var(--body); text-align: left; text-decoration: none; }
.preview:hover { color: var(--ink); }
.preview[data-tall] { flex-direction: row-reverse; width: 27rem; }
.preview img { display: block; width: 100%; aspect-ratio: 1.9; object-fit: cover; }
.preview[data-tall] img { flex: none; width: 10.5rem; aspect-ratio: 4 / 5; }
.preview-words { flex: 1; min-width: 0; padding: 0.9rem 1rem 1rem; }
.preview-title { display: block; font: 700 1.3rem/1.12 var(--head); letter-spacing: -0.01em; text-wrap: balance; }
.preview-text { display: -webkit-box; overflow: hidden; -webkit-box-orient: vertical; -webkit-line-clamp: 5; }
.preview[data-tall] .preview-text { -webkit-line-clamp: 6; }
.preview-title + .preview-text { margin-top: 0.4rem; }
.preview-site { display: block; margin-top: 0.4rem; color: var(--mut); font-size: 0.9375rem; }
.preview[data-small] { width: auto; max-width: min(21rem, calc(100vw - 24px)); }
.preview[data-small] .preview-words { padding: 0.65rem 0.9rem 0.7rem; }
.preview[data-small] .preview-text { display: block; }
@media (prefers-reduced-motion: no-preference) {
  .preview { animation: preview-in 0.16s ease-out; }
  @keyframes preview-in { from { opacity: 0; transform: translateY(4px); } }
}`;

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

/** The popup repeats what the link leads to, so screen readers and Tab skip it. */
function buildCard(link, preview) {
  const card = el(preview.note ? 'div' : 'a', 'preview');
  card.setAttribute('aria-hidden', 'true');
  if (preview.note || !(preview.text || preview.image)) card.dataset.small = '';
  if (!preview.note) {
    card.href = link.href;
    card.tabIndex = -1;
    if (link.target) Object.assign(card, { target: link.target, rel: link.rel });
  }
  if (preview.tall) card.dataset.tall = '';
  if (preview.image) {
    const image = el('img');
    image.alt = '';
    image.src = preview.image;
    card.append(image);
  }
  const words = el('span', 'preview-words');
  if (preview.title) words.append(el('span', 'preview-title', preview.title));
  if (preview.text) words.append(el('span', 'preview-text', preview.text));
  if (preview.site) words.append(el('span', 'preview-site', preview.site));
  card.append(words);
  return card;
}

/** Where the words of a full-width row end, or null for a link inside a sentence. */
function wordsEnd(link) {
  if (getComputedStyle(link).display === 'inline' || link.closest('nav')) return null;
  const range = document.createRange();
  range.selectNodeContents(link.querySelector('.row-title') || link);
  return range.getBoundingClientRect().right;
}

function start() {
  document.head.append(el('style', '', STYLE));
  const loaded = new Map();
  let saved = null;
  let current = null; // the link the popup is for
  let card = null;
  let showTimer;
  let hideTimer;

  const getSaved = () => {
    saved = saved || get(SAVED_URL).then((reply) => reply.json());
    return saved;
  };

  async function load(link) {
    const url = new URL(link.href);
    const list = url.origin === location.origin ? {} : await getSaved();
    const kind = kindOf(url, new URL(location.href), list);
    return kind && withPicture(await loaders[kind](url, list));
  }

  function preview(link) {
    if (!loaded.has(link.href)) {
      const pending = load(link).catch((error) => {
        // The link still works, so readers only miss the popup. Try again next time.
        console.warn('No preview:', error.message);
        loaded.delete(link.href);
        return null;
      });
      loaded.set(link.href, pending);
    }
    return loaded.get(link.href);
  }

  function close() {
    clearTimeout(showTimer);
    clearTimeout(hideTimer);
    card?.remove();
    card = null;
    current = null;
  }

  function show(link, content, pointer) {
    card?.remove();
    card = buildCard(link, content);
    document.body.append(card);
    // A link that wraps has one box per line: use the one under the mouse.
    const boxes = [...link.getClientRects()];
    const box = boxes.find((b) => pointer && pointer.y >= b.top && pointer.y <= b.bottom) || boxes[0];
    const view = { width: document.documentElement.clientWidth, height: window.innerHeight };
    const size = { width: card.offsetWidth, height: card.offsetHeight };
    const spot = place(box, size, view, pointer ? pointer.x : box.left + 28, wordsEnd(link));
    card.style.left = `${spot.left + window.scrollX}px`;
    card.style.top = `${spot.top + window.scrollY}px`;
    card.addEventListener('pointerenter', () => clearTimeout(hideTimer));
    card.addEventListener('pointerleave', closeSoon);
  }

  function closeSoon() {
    clearTimeout(showTimer);
    clearTimeout(hideTimer);
    hideTimer = setTimeout(close, HIDE_AFTER);
  }

  function open(link, pointer) {
    clearTimeout(hideTimer);
    if (link === current && card) return;
    clearTimeout(showTimer);
    current = link;
    const content = preview(link);
    showTimer = setTimeout(async () => {
      const ready = await content;
      if (current !== link) return;
      if (ready) show(link, ready, pointer());
      else close();
    }, SHOW_AFTER);
  }

  const linkAt = (target) => {
    const link = target.closest?.('a[href]');
    return link && !link.matches(`${SKIP}, .preview`) ? link : null;
  };

  let mouse = null;
  document.addEventListener('pointermove', (event) => { mouse = { x: event.clientX, y: event.clientY }; }, { passive: true });
  document.addEventListener('pointerover', (event) => {
    const link = event.pointerType === 'mouse' && linkAt(event.target);
    if (link) open(link, () => mouse);
  });
  document.addEventListener('pointerout', (event) => {
    const link = linkAt(event.target);
    if (link && !link.contains(event.relatedTarget)) closeSoon();
  });
  document.addEventListener('focusin', (event) => {
    const link = linkAt(event.target);
    if (link?.matches(':focus-visible')) open(link, () => null);
  });
  document.addEventListener('focusout', closeSoon);
  document.addEventListener('click', (event) => { if (!card?.contains(event.target)) close(); });
  document.addEventListener('keydown', (event) => { if (event.key === 'Escape') close(); });
  window.addEventListener('pagehide', close);
}

if (typeof document !== 'undefined' && matchMedia('(any-hover: hover)').matches) start();
