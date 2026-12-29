#!/usr/bin/env python3
"""Copy new Substack posts to /essays in our own design, and list them on /writings and /essays.

Usage: python3 scripts/sync_essays.py [saved-feed.xml]

A page this script wrote has MARKER in it and follows later edits on Substack.
A page without it was written by hand and is never touched. To take over a
synced page by hand, delete the marker line.
"""
import html
import re
import sys
from pathlib import Path

from dashboard_lib import render_essay_page
from substack import clean_body, fetch_feed, parse_feed

ROOT = Path(__file__).resolve().parent.parent
MARKER = "<!-- synced from Substack: edit it there (scripts/sync_essays.py) -->"
LISTS = ("writings/index.html", "essays/index.html")
LIST_START = '<ul class="list">\n'


def with_row(listing, post):
    """The list page with this essay's row: updated in place, or added on top."""
    row = (f'      <li><a href="/essays/{post["slug"]}/"><span class="row-title">{html.escape(post["title"])}</span>'
           f'<span class="row-meta">{post["date"]:%b %Y}</span></a></li>\n')
    old = re.compile(rf'      <li><a href="/essays/{post["slug"]}/">.*?</li>\n')
    if old.search(listing):
        return old.sub(lambda _: row, listing)
    if listing.count(LIST_START) != 1:
        raise ValueError("the essay list was not found on the page")
    return listing.replace(LIST_START, LIST_START + row)


def write_if_changed(path, text):
    if path.exists() and path.read_text() == text:
        return False
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text)
    return True


def sync(feed_xml, root=ROOT):
    """Write what changed. Returns the slugs of new or edited essays."""
    changed = []
    for post in parse_feed(feed_xml):
        page = root / "essays" / post["slug"] / "index.html"
        if page.exists() and MARKER not in page.read_text():
            continue
        body = clean_body(post["body"], post["url"])
        updates = [write_if_changed(page, render_essay_page(post, body, MARKER))]
        for name in LISTS:
            listing = root / name
            updates.append(write_if_changed(listing, with_row(listing.read_text(), post)))
        if any(updates):
            changed.append(post["slug"])
    return changed


def main():
    feed_xml = Path(sys.argv[1]).read_text() if len(sys.argv) > 1 else fetch_feed()
    changed = sync(feed_xml)
    print("\n".join(f"synced {slug}" for slug in changed) or "nothing new on Substack")


if __name__ == "__main__":
    main()
