import { loadBooks, buildSpine, spineMetrics } from './spines.js?v=5';

const SHELVES = [
  { status: 'Reading', title: 'Currently reading' },
  { status: 'Read', title: 'Read' },
  { status: 'To read', title: 'To read' },
];

const $ = (id) => document.getElementById(id);
const plural = (n) => `${n} ${n === 1 ? 'volume' : 'volumes'}`;

let books = [];
let visible = []; // books in on-screen order, for prev/next
let current = -1;
let lastFocus = null;
const filters = { status: 'all', query: '' };

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

function buildShelf(list) {
  const shelf = el('div', 'shelf');
  const row = el('div', 'shelf-row');
  list.forEach((book) => row.append(buildSpine(book)));
  shelf.append(el('div', 'shelf-fade shelf-fade--l'), el('div', 'shelf-fade shelf-fade--r'), row, el('div', 'shelf-plank'), el('div', 'shelf-shadow'));
  return shelf;
}

function matches(book) {
  if (filters.status !== 'all' && book.status !== filters.status) return false;
  if (!filters.query) return true;
  const hay = `${book.title} ${book.author || ''}`.toLowerCase();
  return hay.includes(filters.query);
}

const ORDER = SHELVES.map((x) => x.status);
const rank = (b) => { const i = ORDER.indexOf(b.status); return i === -1 ? ORDER.length : i; };

// One shelf: every book, Reading → Read → To read; filters just take books off it.
function render() {
  const root = $('shelves');
  root.replaceChildren();
  visible = books.filter(matches).sort((a, b) => rank(a) - rank(b));
  $('total-count').textContent = plural(visible.length);
  if (!visible.length) {
    root.append(el('p', 'empty', 'Nothing on the shelf matches that.'));
    return;
  }
  const section = el('section', 'shelf-section');
  section.setAttribute('aria-label', 'Bookshelf');
  section.append(buildShelf(visible));
  root.append(section);
}

const STATUS_LABEL = Object.fromEntries(SHELVES.map((x) => [x.status, x.title]));

// The 3D book wears the same spine photo and thickness as the one on the shelf,
// unless that photo is of a different edition than the cover.
function fillDetailSpine(book) {
  const face = $('detail-spine');
  const title = $('detail-spine-title');
  const { thickness, height } = spineMetrics(book);
  book3d().style.setProperty('--thick', (thickness / height).toFixed(4));
  title.textContent = book.title;
  title.hidden = false;
  face.querySelector('img')?.remove();
  if (!book.spine || book.spine_other_edition) return;
  const img = el('img');
  img.alt = '';
  img.addEventListener('load', () => { title.hidden = true; });
  img.addEventListener('error', () => img.remove());
  img.src = book.spine;
  face.append(img);
}

function fillDetail(book, index) {
  const detail = $('detail');
  const spine = document.querySelector(`.spine[data-slug="${book.slug}"]`);
  ['--spine', '--spine-ink'].forEach((prop) => {
    const value = spine ? spine.style.getPropertyValue(prop) : '';
    if (value) detail.style.setProperty(prop, value);
    else detail.style.removeProperty(prop);
  });
  const cover = $('detail-cover');
  cover.replaceChildren();
  if (book.cover) {
    const img = el('img');
    img.src = book.cover;
    img.alt = `Cover of ${book.title}`;
    img.addEventListener('load', () => {
      if (img.naturalWidth) book3d().style.setProperty('--ar', `${img.naturalWidth} / ${img.naturalHeight}`);
    });
    book3d().style.removeProperty('--ar');
    cover.append(img);
  } else {
    book3d().style.removeProperty('--ar');
    cover.append(el('span', 'placeholder', book.title));
  }
  fillDetailSpine(book);
  $('detail-pos').textContent = `${index + 1} / ${visible.length}`;
  $('detail-status').textContent = STATUS_LABEL[book.status] || book.status;
  $('detail-title').textContent = book.title;
  $('detail-author').textContent = book.author || '';
  $('detail-notes').textContent = book.notes || '';
  const tags = $('detail-tags');
  tags.replaceChildren();
  if (book.lindy) tags.append(el('span', null, 'All-time favorite'));
  if (book.notes_url) {
    const a = el('a', null, 'Read my full review ↗');
    a.href = book.notes_url;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    tags.append(a);
  }
  const q = encodeURIComponent(`${book.title} ${book.author || ''}`.trim());
  $('detail-lookup').href = book.url || `https://www.google.com/search?tbm=bks&q=${q}`;
  $('detail-prev').hidden = visible.length < 2;
  $('detail-next').hidden = visible.length < 2;
}

// The 3D book: spins in from spine-on, then follows the pointer across the
// window, and can be grabbed and spun. Numbers mirror the sipdrake library.
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const SPIN_MS = 900;
const MAX_DRAG_RX = 45;
const REST = { ry: 22, rx: 3 };
let shownAt = 0;
let drag = null;
let spun = false;

const book3d = () => $('detail-book3d');

function setAngles(book, ry, rx) {
  book.style.setProperty('--ry', `${ry.toFixed(1)}deg`);
  book.style.setProperty('--rx', `${rx.toFixed(1)}deg`);
}

function tiltBook(e) {
  if (drag) {
    const dx = e.clientX - drag.x;
    const rx = Math.max(-MAX_DRAG_RX, Math.min(MAX_DRAG_RX, drag.rx - (e.clientY - drag.y) * 0.35));
    setAngles(drag.book, drag.ry + dx * 0.6, rx);
    if (Math.abs(dx) > 4) spun = true;
    return;
  }
  if (reducedMotion.matches || e.pointerType === 'touch' || spun || Date.now() - shownAt < SPIN_MS) return;
  const book = book3d();
  book.classList.add('is-follow');
  setAngles(book, 20 + (e.clientX / innerWidth - 0.5) * 56, (e.clientY / innerHeight - 0.5) * -18);
}

function resetTilt() {
  if (drag || spun) return;
  const book = book3d();
  book.classList.remove('is-follow');
  book.style.removeProperty('--ry');
  book.style.removeProperty('--rx');
}

const currentAngle = (book, prop, fallback) => parseFloat(book.style.getPropertyValue(prop)) || fallback;

function startDrag(e) {
  if (e.button > 0) return;
  const book = book3d();
  drag = { book, x: e.clientX, y: e.clientY, ry: currentAngle(book, '--ry', REST.ry), rx: currentAngle(book, '--rx', REST.rx) };
  book.classList.add('is-follow', 'is-drag');
  e.currentTarget.classList.add('is-grabbing');
}

function endDrag() {
  if (!drag) return;
  drag.book.classList.remove('is-drag');
  $('detail-book').classList.remove('is-grabbing');
  drag = null;
}

// Each book spins in from spine-on, like pulling it off the shelf.
function spinIn() {
  const book = book3d();
  spun = false;
  shownAt = Date.now();
  book.classList.remove('is-follow');
  book.classList.add('is-drag');
  book.style.setProperty('--ry', '90deg');
  book.style.setProperty('--rx', '0deg');
  void book.offsetWidth;
  book.classList.remove('is-drag');
  book.style.removeProperty('--ry');
  book.style.removeProperty('--rx');
}

// Hover info: title + author floating above the spine.
function showTip(spine) {
  const book = visible.find((b) => b.slug === spine.dataset.slug);
  if (!book) return;
  const tip = $('spine-tip');
  tip.replaceChildren(document.createTextNode(book.title));
  if (book.author) tip.append(el('span', null, book.author));
  const r = spine.getBoundingClientRect();
  tip.style.left = `${r.left + r.width / 2}px`;
  tip.style.top = `${r.top}px`;
  tip.classList.add('show');
}

const hideTip = () => $('spine-tip').classList.remove('show');

function open(index, { push = true } = {}) {
  if (index < 0 || index >= visible.length) return;
  const detail = $('detail');
  if (current === -1) lastFocus = document.activeElement;
  current = index;
  hideTip();
  fillDetail(visible[index], index);
  spinIn();
  detail.hidden = false;
  requestAnimationFrame(() => detail.classList.add('open'));
  document.body.style.overflow = 'hidden';
  if (push) history.replaceState(null, '', `#${visible[index].slug}`);
  $('detail-close').focus({ preventScroll: true });
}

function close() {
  const detail = $('detail');
  if (current === -1) return;
  current = -1;
  detail.classList.remove('open');
  document.body.style.overflow = '';
  history.replaceState(null, '', location.pathname + location.search);
  setTimeout(() => { if (current === -1) detail.hidden = true; }, 350);
  if (lastFocus && document.contains(lastFocus)) lastFocus.focus({ preventScroll: true });
}

const step = (d) => open((current + d + visible.length) % visible.length);

function wire() {
  $('shelves').addEventListener('click', (e) => {
    const spine = e.target.closest('.spine');
    if (!spine) return;
    open(visible.findIndex((b) => b.slug === spine.dataset.slug));
  });
  $('detail-prev').addEventListener('click', () => step(-1));
  $('detail-next').addEventListener('click', () => step(1));
  $('detail-close').addEventListener('click', close);
  $('detail').addEventListener('pointermove', tiltBook);
  $('detail').addEventListener('pointerleave', resetTilt);
  $('detail-book').addEventListener('pointerdown', startDrag);
  $('detail').addEventListener('pointerup', endDrag);
  $('detail').addEventListener('pointercancel', endDrag);
  $('shelves').addEventListener('pointerover', (e) => {
    const spine = e.target.closest('.spine');
    if (spine && e.pointerType !== 'touch') showTip(spine);
  });
  $('shelves').addEventListener('pointerout', (e) => {
    if (!e.relatedTarget || !e.target.closest('.spine')?.contains(e.relatedTarget)) hideTip();
  });
  $('shelves').addEventListener('scroll', hideTip, true);
  addEventListener('scroll', hideTip, { passive: true });
  document.addEventListener('keydown', (e) => {
    if (current === -1) return;
    if (e.key === 'Escape') close();
    else if (e.key === 'ArrowRight') step(1);
    else if (e.key === 'ArrowLeft') step(-1);
  });
  document.querySelectorAll('.chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      filters.status = chip.dataset.filter;
      document.querySelectorAll('.chip').forEach((c) => c.setAttribute('aria-pressed', String(c === chip)));
      render();
    });
  });
  $('search').addEventListener('input', (e) => {
    filters.query = e.target.value.trim().toLowerCase();
    render();
  });
}

async function init() {
  wire();
  try {
    books = await loadBooks();
  } catch (err) {
    console.error('bookshelf: failed to load library', err);
    $('shelves').append(el('p', 'empty', 'The shelf didn’t load. Try refreshing.'));
    return;
  }
  render();
  const slug = location.hash.slice(1);
  if (slug) open(visible.findIndex((b) => b.slug === slug), { push: false });
}

init();
