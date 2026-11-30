// Shared book-spine renderer for /bookshelf and the homepage preview box.
// Books come from assets/data/library.json (edited in Pages CMS). Each spine
// is the left strip of the cover, tinted with the cover's dominant colour,
// with cloth texture, hairlines and shading layered on top.

const LIBRARY_URL = '/assets/data/library.json';
const FALLBACK_COLORS = ['#5b4636', '#2f3e46', '#7a2e2e', '#3d5a40', '#1f2a44', '#8a6d3b', '#4a3b52'];
const TITLE_FONTS = ['sans', 'serif', 'mono'];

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
    .map((b) => ({ ...b, slug: slugify(b.title), status: b.status || 'Read' }));
}

export function spineMetrics(book) {
  const seed = hash(book.title);
  const lenBias = Math.min(book.title.length, 40) / 40; // longer titles → a bit wider
  return {
    width: Math.round(pick(seed, 0, 22, 34) + lenBias * 8),
    height: Math.round(pick(seed, 7, 205, 250)),
    lean: (pick(seed, 13, -2.2, 2.2)).toFixed(2),
    depth: Math.round(pick(seed, 19, -8, 6)),
    font: TITLE_FONTS[seed % TITLE_FONTS.length],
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
    return [Math.round(r / total), Math.round(g / total), Math.round(b / total)];
  } catch (err) {
    console.warn('spines: could not sample cover colour', err);
    return null;
  }
}

const luminance = ([r, g, b]) => (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
const hexToRgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

function applyColor(spine, rgb) {
  const light = luminance(rgb) > 0.6;
  spine.style.setProperty('--spine', `rgb(${rgb.join(',')})`);
  spine.style.setProperty('--spine-ink', light ? '#1d1a16' : '#faf7f0');
  spine.style.setProperty('--spine-rule', light ? 'rgba(0,0,0,.28)' : 'rgba(255,255,255,.4)');
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

const surname = (author) => (author ? author.split(/\s+/).pop() : '');

/**
 * Build one spine. `tag` is 'button' on /bookshelf (opens the detail view) and
 * 'span' in the homepage preview, which is already wrapped in a link.
 */
export function buildSpine(book, { tag = 'button', scale = 1 } = {}) {
  const m = spineMetrics(book);
  const spine = el(tag, `spine spine--${m.font}`);
  if (tag === 'button') {
    spine.type = 'button';
    spine.setAttribute('aria-label', `${book.title}${book.author ? ` by ${book.author}` : ''}`);
    spine.dataset.slug = book.slug;
  }
  spine.style.width = `${Math.round(m.width * scale)}px`;
  spine.style.height = `${Math.round(m.height * scale)}px`;
  spine.style.setProperty('--lean', `${m.lean}deg`);
  spine.style.setProperty('--depth', `${m.depth}px`);
  applyColor(spine, hexToRgb(m.fallback));

  const body = el('span', 'spine-body');
  const face = el('span', 'spine-face');
  if (book.cover) {
    const img = el('img', 'spine-cover');
    img.alt = '';
    img.decoding = 'async';
    img.loading = 'lazy';
    img.addEventListener('load', () => {
      const rgb = coverColor(img);
      if (rgb) applyColor(spine, rgb);
    });
    img.addEventListener('error', () => img.remove());
    img.src = book.cover;
    face.append(img);
  }
  face.append(el('span', 'spine-tint'), el('span', 'spine-rule spine-rule--top'), el('span', 'spine-rule spine-rule--bottom'));
  const titleWrap = el('span', 'spine-title-wrap');
  titleWrap.append(el('span', 'spine-title', book.title));
  face.append(titleWrap, el('span', 'spine-foot', surname(book.author)));
  face.append(el('span', 'spine-cloth'), el('span', 'spine-shade'), el('span', 'spine-gloss'));
  body.append(face);
  spine.append(body);
  return spine;
}
