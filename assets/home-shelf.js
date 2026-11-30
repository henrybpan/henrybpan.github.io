// Homepage /bookshelf box: a zoomed-down copy of the real shelf, spines out.
import { loadBooks, buildSpine } from './spines.js?v=2';

const ORDER = { Reading: 0, Read: 1, 'To read': 2 };
const SPINE_HEIGHT = 260; // tallest spine plus a little headroom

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
  plank.style.display = 'block';
  wrap.append(row, plank);
  slot.replaceChildren(wrap);

  const fit = () => {
    const h = slot.clientHeight;
    if (h) row.style.zoom = String(Math.min(1, (h - 4) / SPINE_HEIGHT));
  };
  fit();
  new ResizeObserver(fit).observe(slot);
}

init();
