import { loadBooks, buildSpine } from './spines.js';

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

function render() {
  const root = $('shelves');
  root.replaceChildren();
  visible = [];
  SHELVES.forEach((s) => {
    const list = books.filter((b) => b.status === s.status && matches(b));
    if (!list.length) return;
    visible.push(...list);
    const section = el('section', 'shelf-section');
    section.setAttribute('aria-label', s.title);
    const head = el('div', 'shelf-head');
    head.append(el('h2', null, s.title), el('p', 'count mono', plural(list.length)));
    section.append(head, buildShelf(list));
    root.append(section);
  });
  if (!visible.length) root.append(el('p', 'empty', 'Nothing on the shelf matches that.'));
}

const STATUS_LABEL = { Reading: 'Currently reading', Read: 'Read', 'To read': 'To read' };

function fillDetail(book) {
  const cover = $('detail-cover');
  cover.replaceChildren();
  const spine = document.querySelector(`.spine[data-slug="${book.slug}"]`);
  if (spine) cover.style.setProperty('--spine', spine.style.getPropertyValue('--spine'));
  if (book.cover) {
    const img = el('img');
    img.src = book.cover;
    img.alt = `Cover of ${book.title}`;
    cover.append(img);
  } else {
    cover.append(el('span', 'placeholder', book.title));
  }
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

function open(index, { push = true } = {}) {
  if (index < 0 || index >= visible.length) return;
  const detail = $('detail');
  if (current === -1) lastFocus = document.activeElement;
  current = index;
  fillDetail(visible[index]);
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
  $('detail').addEventListener('click', (e) => { if (e.target === e.currentTarget) close(); });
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
  $('total-count').textContent = plural(books.length);
  render();
  const slug = location.hash.slice(1);
  if (slug) open(visible.findIndex((b) => b.slug === slug), { push: false });
}

init();
