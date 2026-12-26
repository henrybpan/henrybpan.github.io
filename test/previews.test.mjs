import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { kindOf, tidyPath, joinText, place } from '../assets/previews.js';

const HERE = 'https://henrybpan.com/now/';
const saved = { 'https://www.launchpointhq.com': { title: 'Launchpoint' } };
const kind = (href, from = HERE) => kindOf(new URL(href, from), new URL(from), saved);

test('paths match with or without the slash or index.html', () => {
  for (const p of ['/now', '/now/', '/now/index.html']) assert.equal(tidyPath(p), '/now/');
  assert.equal(tidyPath('/'), '/');
});

test('other pages on the site get a popup, the current page does not', () => {
  assert.equal(kind('/writings/'), 'page');
  assert.equal(kind('/'), 'page');
  assert.equal(kind('/now'), null);
  assert.equal(kind('/assets/now/the-met.jpg'), null);
});

test('footnotes get a popup, the arrows back to the text do not', () => {
  assert.equal(kind('#fn1'), 'note');
  assert.equal(kind('#fnref1'), null);
});

test('outside links get one only if there is something to show', () => {
  assert.equal(kind('https://www.launchpointhq.com/'), 'saved');
  assert.equal(kind('https://www.youtube.com/watch?v=38huYlZqCOE'), 'video');
  assert.equal(kind('https://example.com/'), null);
  assert.equal(kind('mailto:a@example.com'), null);
});

test('short paragraphs are joined until there is enough to read', () => {
  assert.equal(joinText(['I want  to be\n great.', '', 'I mean it.'], 100), 'I want to be great. I mean it.');
  assert.equal(joinText(['one', 'two', 'three'], 4), 'one two');
});

const view = { width: 1440, height: 900 };
const card = { width: 340, height: 200 };
const inside = (p) => p.left >= 0 && p.left + card.width <= view.width && p.top >= 0 && p.top + card.height <= view.height;

test('the popup sits under the link, or above it near the bottom', () => {
  const under = place({ left: 400, right: 500, top: 100, bottom: 130 }, card, view, 450);
  assert.equal(under.side, 'below');
  assert.ok(under.top >= 130 && inside(under));
  const above = place({ left: 400, right: 500, top: 800, bottom: 830 }, card, view, 450);
  assert.equal(above.side, 'above');
  assert.ok(above.top + card.height <= 800 && inside(above));
});

test('the popup never leaves the window', () => {
  for (const x of [0, 5, 700, 1435]) {
    for (const y of [0, 300, 870]) {
      const at = { left: x, right: x + 5, top: y, bottom: y + 28 };
      assert.ok(inside(place(at, card, view, x)), `${x},${y}`);
      assert.ok(inside(place(at, card, view, x, x + 5)), `beside ${x},${y}`);
    }
  }
});

test('on a full-width row it sits right of the words, so the other rows stay readable', () => {
  const row = { left: 408, right: 1032, top: 300, bottom: 360 };
  const p = place(row, card, view, 500, 760);
  assert.equal(p.side, 'beside');
  assert.ok(p.left > 760);
});

test('every saved preview is complete and its picture exists', () => {
  const all = JSON.parse(readFileSync(new URL('../assets/data/link-previews.json', import.meta.url)));
  assert.ok(Object.keys(all).length > 0);
  for (const [url, p] of Object.entries(all)) {
    assert.ok(url.startsWith('https://') && !url.endsWith('/'), url);
    assert.ok(p.title, url);
    if (p.image) assert.ok(existsSync(new URL(`..${p.image}`, import.meta.url)), p.image);
  }
  assert.doesNotMatch(JSON.stringify(all), /family/i);
});

test('social links have no saved popup', () => {
  const all = readFileSync(new URL('../assets/data/link-previews.json', import.meta.url), 'utf8');
  assert.doesNotMatch(all, /instagram|x\.com|linkedin|substack|tiktok/);
});

test('project popups use the name on the Projects page', () => {
  const all = JSON.parse(readFileSync(new URL('../assets/data/link-previews.json', import.meta.url)));
  const page = readFileSync(new URL('../projects/index.html', import.meta.url), 'utf8');
  const projects = [...page.matchAll(/<h2>(.*?)<\/h2>[\s\S]*?<\/article>/g)];
  const named = projects.flatMap(([html, name]) => [...html.matchAll(/href="([^"]+)"/g)].filter(([, url]) => all[url]).map(([, url]) => [name, all[url].title]));
  assert.equal(named.length, 2);
  for (const [name, title] of named) assert.equal(title, name);
});
