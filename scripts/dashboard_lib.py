import html
import re
import xml.etree.ElementTree as ET
from urllib.parse import quote


def slugify(text):
    text = text.strip().lower()
    text = re.sub(r"[^a-z0-9]+", "-", text)
    return text.strip("-")


def parse_frontmatter(raw):
    """Return (meta_dict, body). Frontmatter is a leading --- ... --- block of key: value lines."""
    if not raw.startswith("---"):
        return {}, raw
    parts = raw.split("---", 2)
    if len(parts) < 3:
        return {}, raw
    _, fm, body = parts
    meta = {}
    for line in fm.strip().splitlines():
        if ":" in line:
            key, _, value = line.partition(":")
            meta[key.strip()] = value.strip()
    return meta, body.lstrip("\n")


_ATOM = "{http://www.w3.org/2005/Atom}"
_YT = "{http://www.youtube.com/xml/schemas/2015}"


def parse_youtube_rss(xml_text):
    """Parse a YouTube channel Atom feed -> {latestVideo:{id,title}, lastVideo:'YYYY-MM-DD'}."""
    root = ET.fromstring(xml_text)
    entries = root.findall(f"{_ATOM}entry")
    parsed = []
    for e in entries:
        vid = e.findtext(f"{_YT}videoId")
        title = e.findtext(f"{_ATOM}title")
        published = e.findtext(f"{_ATOM}published")  # ISO 8601
        if vid and published:
            parsed.append((published, vid, title))
    if not parsed:
        return {"latestVideo": None, "lastVideo": None}
    parsed.sort(reverse=True)  # newest published first
    published, vid, title = parsed[0]
    return {"latestVideo": {"id": vid, "title": title}, "lastVideo": published[:10]}


def build_dates(devotionals, feed, last_essay):
    """devotionals: list of {date,title,slug,excerpt}. Returns the dates.json payload."""
    ordered = sorted(devotionals, key=lambda d: d["date"])
    latest = ordered[-1] if ordered else None
    return {
        "devotionalDates": [d["date"] for d in ordered],
        "latestDevotional": latest,
        "latestVideo": feed.get("latestVideo"),
        "lastVideo": feed.get("lastVideo"),
        "lastEssay": last_essay,
    }


SITE_CSS_HREF = "/assets/site.css?v=5"
PREVIEWS_SRC = "/assets/previews.js?v=2"  # link popups; index.html has its own tag

SUBSTACK = "https://henrybpan.substack.com"

# The footer on every page. After changing it, run: python3 scripts/sync_footer.py
# The homepage has its own copy of these links; keep the two the same.
EMAIL = "henry@launchpointhq.com"
FOOTER_PAGES = (
    ("Home", "/"),
    ("Now", "/now/"),
    ("Writings", "/writings/"),
    ("Projects", "/projects/"),
    ("UGC Deals", "/ugc-deals/"),
    ("Bookshelf", "/bookshelf/"),
    ("Book a call", "/call/"),
)
SOCIALS = (  # icon id in /assets/icons.svg, label, link
    ("instagram", "Instagram", "https://www.instagram.com/henrybpan"),
    ("youtube", "YouTube", "https://www.youtube.com/@henrybpan"),
    ("x", "X", "https://x.com/henrybpan"),
    ("substack", "Substack", f"{SUBSTACK}/"),
    ("linkedin", "LinkedIn", "https://www.linkedin.com/in/henrybpan/"),
    ("tiktok", "TikTok", "https://www.tiktok.com/@henrybpan"),
    ("email", "Email", f"mailto:{EMAIL}"),
)


def _footer():
    pages = "\n".join(f'        <a href="{href}">{label}</a>' for label, href in FOOTER_PAGES)
    icons = "\n".join(
        f'        <li><a href="{href}"'
        + ("" if href.startswith("mailto:") else ' target="_blank" rel="noopener noreferrer"')
        + f' aria-label="{label}"><svg aria-hidden="true"><use href="/assets/icons.svg#{name}"/></svg></a></li>'
        for name, label, href in SOCIALS
    )
    return f"""    <footer class="site-foot">
      <nav aria-label="Pages">
{pages}
      </nav>
      <ul class="socials">
{icons}
      </ul>
      <script type="module" src="{PREVIEWS_SRC}"></script>
    </footer>"""


FOOTER = _footer()

# The email signup box. Substack holds the list: this opens its page with the
# email filled in. After changing it, run: python3 scripts/sync_footer.py
SIGNUP = f"""    <form class="signup" action="{SUBSTACK}/subscribe" method="get" target="_blank">
      <label for="signup-email">Get new essays by email</label>
      <div class="signup-row">
        <input type="email" id="signup-email" name="email" placeholder="Your email" required autocomplete="email">
        <button class="button" type="submit">Subscribe</button>
      </div>
    </form>"""
FONT_HREF = (
    "https://fonts.googleapis.com/css2?family=Newsreader:ital,opsz,wght@"
    "0,6..72,400;0,6..72,600;1,6..72,400&display=swap"
)


def _shell(title, inner, back=("/", "back home"), description=None):
    about = f'  <meta name="description" content="{html.escape(description)}">\n' if description else ""
    return f"""<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <link rel="icon" type="image/png" href="/favicon.png?v=6">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
{about}  <title>{title}</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link rel="stylesheet" href="{FONT_HREF}">
  <link rel="stylesheet" href="{SITE_CSS_HREF}">
</head>
<body>
  <main class="wrap">
    <a class="home-link" href="{back[0]}">← {back[1]}</a>
{inner}
{FOOTER}
  </main>
</body>
</html>
"""


def render_essay_page(post, body_html, marker):
    """An essay from Substack (scripts/sync_essays.py), in the site's own design."""
    title = html.escape(post["title"])
    date = f'{post["date"]:%b} {post["date"].day}, {post["date"].year}'
    inner = f"""    {marker}
    <h1 class="title">{title}</h1>
    <div class="meta">
      <span>{date}</span>
      <a href="{html.escape(post["url"])}" target="_blank" rel="noopener noreferrer">Read on Substack ↗</a>
    </div>
    <div class="prose">
{body_html}
    </div>
{SIGNUP}"""
    return _shell(f"{title} — Henry Pan", inner, ("/writings/", "writings"), post["description"] or None)


def render_devotional_page(title, date, body_html):
    safe_title = html.escape(title)
    safe_date = html.escape(date)
    inner = f"""    <h1 class="title">{safe_title}</h1>
    <p class="meta">{safe_date}</p>
    <div class="prose">{body_html}</div>
    <nav class="more"><a href="/devotionals">all devotionals</a></nav>"""
    return _shell(safe_title, inner)


def render_archive_page(entries):
    rows = sorted(entries, key=lambda e: e["date"], reverse=True)
    items = "\n".join(
        f'      <li><a href="/devotionals/{quote(e["slug"])}">'
        f'<span class="row-title">{html.escape(e["title"])}</span>'
        f'<span class="row-meta">{html.escape(e["date"])}</span></a></li>'
        for e in rows
    )
    inner = f"""    <h1 class="title">Devotionals</h1>
    <ul class="list">
{items}
    </ul>"""
    return _shell("Devotionals", inner)
