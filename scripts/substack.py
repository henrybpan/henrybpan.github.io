"""Read the Substack feed and turn a post's HTML into plain markup for our own pages."""
import html
import json
import re
import urllib.request
import xml.etree.ElementTree as ET
from email.utils import parsedate_to_datetime
from html.parser import HTMLParser

FEED_URL = "https://henrybpan.substack.com/feed"
_CONTENT = "{http://purl.org/rss/1.0/modules/content/}encoded"
_POST_LINK = re.compile(r"https://[\w.-]+/p/([a-z0-9][a-z0-9-]*)")

VOID = {"img", "br", "hr", "input", "source", "meta", "link", "embed", "wbr", "col"}
KEEP = {"p", "em", "strong", "i", "b", "s", "a", "blockquote", "ul", "ol", "li", "hr", "br", "code",
        "pre", "sup", "sub", "figure", "figcaption", "h2", "h3"}
RENAME = {"h1": "h2", "h4": "h3", "h5": "h3", "h6": "h3", "del": "s"}
DROP = {"script", "style", "form", "button", "svg", "iframe", "noscript", "input"}
DROP_CLASS = re.compile(r"\b(subscription-widget|button-wrapper|captioned-button-wrap|image-link-expand|footnote-number)")
EMBED_CLASS = re.compile(r"(-embed|-wrap|embedded-publication)\b")


def fetch_feed():
    # Substack refuses Python's default client name.
    request = urllib.request.Request(FEED_URL, headers={"User-Agent": "feed-reader/1.0"})
    with urllib.request.urlopen(request, timeout=30) as response:
        return response.read().decode("utf-8")


def parse_feed(xml_text):
    """The feed's posts, oldest first: [{slug, url, title, description, date, body}]."""
    try:
        items = ET.fromstring(xml_text).findall("./channel/item")
    except ET.ParseError as err:
        raise ValueError(f"Substack did not return its feed: {err}") from err
    if not items:
        raise ValueError("Substack's feed has no posts in it")
    posts = []
    for item in items:
        url = item.findtext("link") or ""
        link = _POST_LINK.fullmatch(url)
        if not link:
            raise ValueError(f"unexpected post address: {url!r}")
        posts.append({
            "slug": link.group(1),
            "url": url,
            "title": (item.findtext("title") or "").strip(),
            "description": (item.findtext("description") or "").strip(),
            "date": parsedate_to_datetime(item.findtext("pubDate")),
            "body": item.findtext(_CONTENT) or "",
        })
    return sorted(posts, key=lambda p: p["date"])


def _web(url):
    return url if re.match(r"(https?://|mailto:)", url or "") else None


def _attrs(**values):
    return "".join(f' {k}="{html.escape(str(v))}"' for k, v in values.items() if v is not None)


class _Cleaner(HTMLParser):
    """Keeps a short list of tags. Everything else is unwrapped or dropped."""

    def __init__(self, post_url):
        super().__init__(convert_charrefs=True)
        self.post_url = post_url
        self.main = self.out = []
        self.notes = []
        self.open = []  # (tag, text to write when it closes)
        self.skip_from = None  # depth of the element being dropped

    def handle_starttag(self, tag, attrs):
        opening, closing, drop = "", "", False
        if self.skip_from is None:
            opening, closing, drop = self._convert(tag, dict(attrs))
            self.out.append(opening)
        if tag in VOID:
            return
        self.open.append((tag, closing))
        if drop:
            self.skip_from = len(self.open)

    def _convert(self, tag, a):
        """(text for the start tag, text for the end tag, drop everything inside)"""
        cls = a.get("class") or ""
        if tag in DROP or DROP_CLASS.search(cls):
            return "", "", True
        if tag == "div" and EMBED_CLASS.search(cls):
            return self._embed(a), "", True
        if "footnote-anchor" in cls:
            n = int(re.search(r"\d+", a.get("href") or a.get("id") or "0").group())
            return f'<sup><a href="#fn{n}" id="fnref{n}">{n}</a></sup>', "", True
        if tag == "div" and cls == "footnote":
            self.out = []
            return "", "</note>", False
        if tag == "img":
            return self._image(a), "", False
        tag = RENAME.get(tag, tag)
        if tag not in KEEP or "image-link" in cls:
            return "", "", False
        if tag in VOID:
            return f"<{tag}>", "", False
        if tag == "a":
            href = _web(a.get("href"))
            outside = {"target": "_blank", "rel": "noopener noreferrer"} if (href or "").startswith("http") else {}
            return f"<a{_attrs(href=href, **outside)}>", "</a>", False
        return f"<{tag}>", f"</{tag}>", False

    def handle_endtag(self, tag):
        if tag not in [t for t, _ in self.open]:
            return
        while True:
            depth = len(self.open)
            name, closing = self.open.pop()
            if self.skip_from == depth:
                self.skip_from = None
            elif self.skip_from is None:
                self._close(closing)
            if name == tag:
                return

    def _close(self, closing):
        if closing == "</note>":
            self.notes.append("".join(self.out))
            self.out = self.main
        else:
            self.out.append(closing)

    def handle_data(self, data):
        if self.skip_from is None:
            self.out.append(html.escape(data, quote=False))

    @staticmethod
    def _image(a):
        src = _web(a.get("src"))
        if not src:
            return ""
        size = {k: int(float(a[k])) for k in ("width", "height") if re.fullmatch(r"\d+(\.\d+)?", a.get(k) or "")}
        return f'<img{_attrs(src=src, alt=a.get("alt") or "", **size, loading="lazy")}>'

    def _embed(self, a):
        try:
            data = json.loads(a.get("data-attrs") or "{}")
        except ValueError:
            data = {}
        if data.get("videoId") and "youtube" in (a.get("class") or ""):
            url, text = f'https://www.youtube.com/watch?v={data["videoId"]}', "Watch on YouTube ↗"
        else:
            url = _web(data.get("url")) or self.post_url
            text = data.get("title") or ("See this on Substack ↗" if url == self.post_url else url)
        link = _attrs(href=url, target="_blank", rel="noopener noreferrer")
        return f"<p><a{link}>{html.escape(str(text))}</a></p>"


def clean_body(body, post_url):
    """Post HTML -> our markup, with footnotes (if any) in the site's own list at the end."""
    cleaner = _Cleaner(post_url)
    cleaner.feed(body)
    cleaner.close()
    text = re.sub(r"<p>\s*</p>", "", "".join(cleaner.main)).strip()
    text = re.sub(r"(\s*<hr>)+$", "", text)  # the line above a removed signup box
    if not cleaner.notes:
        return text
    notes = "".join(
        f'<li id="fn{n}">{note} <a href="#fnref{n}" aria-label="Back to text">↩</a></li>'
        for n, note in enumerate(cleaner.notes, 1))
    return f'{text}<div class="footnotes"><ol>{notes}</ol></div>'
