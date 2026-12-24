// Homepage /bookshelf box: a zoomed-down copy of the real shelf, spines out.
import { loadBooks, buildSpine } from './spines.js?v=5';

const ORDER = { Reading: 0, Read: 1, 'To read': 2 };
const HEADROOM = 15;
const SPINE_GAP = 2;
const SHADOW_HEIGHT = 14;

async function init() {
  const slot = document.querySelector('[data-mini-shelf]');
  if (!slot) return;
  let books;
  try {
    books = await loadBooks();
  } catch (err) {
    console.error('home shelf: failed to load library', err);
    return;
  }
  const sorted = [...books].sort((a, b) => (ORDER[a.status] ?? 3) - (ORDER[b.status] ?? 3));
  const wrap = document.createElement('span');
  wrap.className = 'mini-shelf';
  const row = document.createElement('span');
  row.className = 'shelf-row';
  sorted.forEach((book) => row.append(buildSpine(book, { tag: 'span' })));
  const plank = document.createElement('span');
  plank.className = 'shelf-plank';
  const shadow = document.createElement('span');
  shadow.className = 'shelf-shadow';
  wrap.append(row, plank, shadow);
  slot.replaceChildren(wrap);

  // Same shelf as /bookshelf, scaled down so every spine fits the box.
  const naturalWidth = [...row.children].reduce((sum, s) => sum + s.offsetWidth + SPINE_GAP, 0);
  const naturalHeight = Math.max(0, ...[...row.children].map((s) => s.offsetHeight)) + HEADROOM;
  const fit = () => {
    const h = slot.clientHeight - SHADOW_HEIGHT;
    const w = slot.clientWidth - 8;
    if (h > 0 && w > 0) row.style.zoom = String(Math.min(1, h / naturalHeight, w / naturalWidth));
  };
  fit();
  new ResizeObserver(fit).observe(slot);
}

init();
