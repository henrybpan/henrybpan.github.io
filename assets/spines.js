// Shared book-spine renderer for /bookshelf and the homepage preview box.
// Books come from assets/data/library.json (edited in Pages CMS). A book with a
// `spine` photo shows that photo; otherwise the spine is typeset in a solid
// bookcloth colour sampled from its cover.

const LIBRARY_URL = '/assets/data/library.json';
// Bump when cover files are replaced in place, so browsers and Cloudflare refetch them.
const COVER_VERSION = 2;
const versioned = (src) => (src && src.startsWith('/') && !src.includes('?') ? `${src}?v=${COVER_VERSION}` : src);
const FALLBACK_COLORS = ['#5b4636', '#2f3e46', '#7a2e2e', '#3d5a40', '#1f2a44', '#8a6d3b', '#4a3b52'];

export const slugify = (s) =>
  String(s).toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/[\s_-]+/g, '-');

// Small deterministic hash so each book keeps the same size/lean on every visit.
function hash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

const pick = (seed, shift, min, max) => min + ((seed >>> shift) % 1000) / 1000 * (max - min);

export async function loadBooks() {
  const res = await fetch(LIBRARY_URL, { cache: 'no-cache' });
  if (!res.ok) throw new Error(`library.json ${res.status}`);
  const items = await res.json();
  if (!Array.isArray(items)) throw new Error('library.json is not a list');
  return items
    .filter((b) => b && b.medium === 'Book' && typeof b.title === 'string' && b.title.trim())
    .map((b) => ({ ...b, cover: versioned(b.cover), spine: versioned(b.spine), slug: slugify(b.title), status: b.status || 'Read' }));
}

export function spineMetrics(book) {
  const seed = hash(book.title);
  const lenBias = Math.min(book.title.length, 40) / 40; // longer titles → a bit wider
  const inches = (value, fallback) => (Number(value) > 0 ? Number(value) : fallback);
  // Real books stand straight; only typeset spines get a small random lean.
  return {
    thickness: inches(book.thickness_in, pick(seed, 0, 0.9, 1.2) + lenBias * 0.25),
    height: inches(book.height_in, pick(seed, 7, 7.7, 8.8)),
    lean: book.spine ? 0 : (pick(seed, 13, -1.2, 1.2)).toFixed(2),
    depth: book.spine ? 0 : Math.round(pick(seed, 19, -6, 4)),
    fallback: FALLBACK_COLORS[seed % FALLBACK_COLORS.length],
  };
}

// Dominant colour of the cover: an average weighted toward saturated pixels,
// so a white title band doesn't wash every spine out to grey.
function coverColor(img) {
  try {
    const c = document.createElement('canvas');
    c.width = 16;
    c.height = 24;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(img, 0, 0, 16, 24);
    const { data } = ctx.getImageData(0, 0, 16, 24);
    let r = 0; let g = 0; let b = 0; let total = 0;
    for (let i = 0; i < data.length; i += 4) {
      const max = Math.max(data[i], data[i + 1], data[i + 2]);
      const min = Math.min(data[i], data[i + 1], data[i + 2]);
      const sat = max ? (max - min) / max : 0;
      const w = 0.05 + sat * sat;
      r += data[i] * w; g += data[i + 1] * w; b += data[i + 2] * w; total += w;
    }
    return clothTone([r / total, g / total, b / total]);
  } catch (err) {
    console.warn('spines: could not sample cover colour', err);
    return null;
  }
}

// Pull a sampled colour into the range of real bookcloth: no neon, no near-white.
function clothTone([r, g, b]) {
  const [h, s, l] = rgbToHsl(r / 255, g / 255, b / 255);
  return hslToRgb(h, Math.min(s, 0.5), Math.min(Math.max(l, 0.16), 0.58));
}

function rgbToHsl(r, g, b) {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h;
  if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
  else if (max === g) h = ((b - r) / d + 2) / 6;
  else h = ((r - g) / d + 4) / 6;
  return [h, s, l];
}

function hslToRgb(h, s, l) {
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const ch = (t) => {
    const u = (t + 1) % 1;
    if (u < 1 / 6) return p + (q - p) * 6 * u;
    if (u < 1 / 2) return q;
    if (u < 2 / 3) return p + (q - p) * (2 / 3 - u) * 6;
    return p;
  };
  return [ch(h + 1 / 3), ch(h), ch(h - 1 / 3)].map((v) => Math.round(v * 255));
}

const luminance = ([r, g, b]) => (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
const hexToRgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

function applyColor(spine, rgb) {
  const light = luminance(rgb) > 0.55;
  spine.style.setProperty('--spine', `rgb(${rgb.join(',')})`);
  spine.style.setProperty('--spine-ink', light ? '#1d1a16' : '#f3ecdd');
  spine.style.setProperty('--spine-rule', light ? 'rgba(0,0,0,.3)' : 'rgba(243,236,221,.45)');
}

// Sample the cover off-screen; the cover itself never shows on the spine.
function tintFromCover(spine, src) {
  const img = new Image();
  img.decoding = 'async';
  img.addEventListener('load', () => {
    const rgb = coverColor(img);
    if (rgb) applyColor(spine, rgb);
  });
  img.src = src;
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

const surname = (author) => (author ? author.split(/\s+/).pop() : '');

// A real spine photo (book.spine), shown as-is. Without a measured thickness,
// the photo's own proportions set how thick the book looks.
function photoFace(face, book, { onSize, onFail }) {
  const img = el('img', 'spine-photo');
  img.alt = '';
  img.decoding = 'async';
  img.loading = 'lazy';
  img.addEventListener('error', onFail);
  if (!(Number(book.thickness_in) > 0)) {
    img.addEventListener('load', () => onSize(img.naturalWidth / img.naturalHeight));
  }
  img.src = book.spine;
  face.append(img, el('span', 'spine-edge'));
}

// The typeset spine: solid bookcloth colour, one typeface, two hairlines.
function typeFace(face, book) {
  face.append(el('span', 'spine-rule spine-rule--top'), el('span', 'spine-rule spine-rule--bottom'));
  const titleWrap = el('span', 'spine-title-wrap');
  titleWrap.append(el('span', 'spine-title', book.title));
  face.append(titleWrap, el('span', 'spine-foot', surname(book.author)), el('span', 'spine-edge'));
}

/**
 * Build one spine. `tag` is 'button' on /bookshelf (opens the detail view) and
 * 'span' in the homepage preview, which is already wrapped in a link.
 */
export function buildSpine(book, { tag = 'button' } = {}) {
  const m = spineMetrics(book);
  const spine = el(tag, 'spine');
  if (tag === 'button') {
    spine.type = 'button';
    spine.setAttribute('aria-label', `${book.title}${book.author ? ` by ${book.author}` : ''}`);
    spine.dataset.slug = book.slug;
  }
  // Sizes are in real inches; spines.css sets how many pixels an inch is (--in).
  spine.style.setProperty('--h', m.height);
  spine.style.setProperty('--t', m.thickness);
  spine.style.setProperty('--lean', `${m.lean}deg`);
  spine.style.setProperty('--depth', `${m.depth}px`);
  applyColor(spine, hexToRgb(m.fallback));

  const body = el('span', 'spine-body');
  const face = el('span', 'spine-face');
  if (book.cover) tintFromCover(spine, book.cover);
  if (book.spine) {
    spine.classList.add('spine--photo');
    photoFace(face, book, {
      onSize: (ratio) => spine.style.setProperty('--t', m.height * ratio),
      onFail: () => {
        console.warn(`spines: no photo at ${book.spine}`);
        spine.classList.remove('spine--photo');
        face.replaceChildren();
        typeFace(face, book);
      },
    });
  } else {
    typeFace(face, book);
  }
  body.append(face);
  spine.append(body);
  return spine;
}
