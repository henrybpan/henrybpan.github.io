"""Every live page uses the one shared stylesheet, so the site can't drift apart again."""
import re
import subprocess
from pathlib import Path

from scripts.dashboard_lib import EMAIL, FOOTER, FOOTER_PAGES, PREVIEWS_SRC, SITE_CSS_HREF, SOCIALS

ROOT = Path(__file__).resolve().parent.parent
SITE_CSS = re.compile(r'href="/assets/site\.css\?v=(\d+)"')
# Kept on purpose in an older look, or not part of the live site.
KEPT = ("_archive/", "archive/", "card/", "graph/", "mockups/", "sandbox/", "docs/")
HOME = "index.html"
OLD = ("minimal.css", "mobile.css", "theme.css", "theme.js", "fontshare", "Satoshi",
       "Garamond", "pack-frame", "theme-toggle", "cartouche")


def live_pages():
    listed = subprocess.check_output(
        ["git", "ls-files", "-co", "--exclude-standard", "*.html"], cwd=ROOT, text=True).split("\n")
    for name in filter(None, listed):
        if name == HOME or name.startswith(KEPT) or not (ROOT / name).exists():
            continue
        text = (ROOT / name).read_text()
        if "location.replace" in text or 'http-equiv="refresh"' in text:
            continue  # redirect, never seen
        yield name, text


def tokens(css):
    block = re.search(r":root\s*\{(.*?)\}", css, re.S).group(1)
    return dict(re.findall(r"--(paper|ink|mut|rule|rust|head|body):\s*([^;]+);", block))


def test_every_live_page_links_the_same_site_css():
    versions = {name: SITE_CSS.findall(text) for name, text in live_pages()}
    assert len(versions) > 20
    assert {n: v for n, v in versions.items() if len(v) != 1} == {}
    assert {f"/assets/site.css?v={v[0]}" for v in versions.values()} == {SITE_CSS_HREF}


def test_no_live_page_uses_the_old_looks():
    found = {name: [o for o in OLD if o in text] for name, text in live_pages()}
    assert {n: o for n, o in found.items() if o} == {}


def test_homepage_and_site_css_share_colours_and_fonts():
    home = tokens((ROOT / HOME).read_text())
    assert len(home) == 7
    assert tokens((ROOT / "assets/site.css").read_text()) == home


def test_every_live_page_links_home():
    assert [n for n, text in live_pages() if "home-link" not in text] == []


def test_every_live_page_ends_with_the_shared_footer():
    assert [n for n, text in live_pages() if text.count(FOOTER) != 1] == []


def test_footer_links_and_icons_exist():
    icons = (ROOT / "assets/icons.svg").read_text()
    for name, _, _ in SOCIALS:
        assert f'id="{name}"' in icons
    for _, href in FOOTER_PAGES:
        assert (ROOT / href.strip("/") / "index.html").exists()


def test_homepage_has_the_same_socials_as_the_footer_in_the_same_order():
    home = (ROOT / HOME).read_text()
    lists = re.findall(r'<ul class="socials">(.*?)</ul>', home, re.S)
    assert len(lists) == 1
    assert re.findall(r'<a href="([^"]+)"', lists[0]) == [href for _, _, href in SOCIALS]


def test_homepage_cover_pictures_exist_and_the_name_is_there_once():
    home = (ROOT / HOME).read_text()
    pictures = set(re.findall(r"/assets/home/[\w.-]+\.(?:jpg|webp)", home))
    assert pictures == {f"/assets/home/{n}" for n in ("wanderer.jpg", "wanderer-phone.webp", "fog.webp")}
    assert all((ROOT / p.strip("/")).exists() for p in pictures)
    assert home.count("<h1") == 1


def test_every_page_loads_the_link_popups_once():
    tag = f'<script type="module" src="{PREVIEWS_SRC}"></script>'
    pages = [*live_pages(), (HOME, (ROOT / HOME).read_text())]
    assert [n for n, text in pages if text.count(tag) != 1 or text.count("previews.js") != 1] == []


def test_nothing_links_to_removed_pages():
    pages = [*live_pages(), (HOME, (ROOT / HOME).read_text())]
    gone = re.compile(r'href="/(contact|affiliates)\b')
    assert [n for n, text in pages if gone.search(text)] == []
    for old, new in (("contact", "/"), ("affiliates", "/ugc-deals/")):
        assert f"url={new}\"" in (ROOT / old / "index.html").read_text()


def test_only_one_email_address():
    pages = [*live_pages(), (HOME, (ROOT / HOME).read_text())]
    found = {a for _, text in pages for a in re.findall(r'mailto:([^"?]+)', text)}
    assert found == {EMAIL}


def test_projects_page_gives_nothing_away_about_the_family_tree():
    text = (ROOT / "projects/index.html").read_text()
    for private in ("pan-family-tree", "github.com/henrybpan/pan"):
        assert private not in text


CAL_LINK = re.compile(r"cal\.com/henrypan/([\w-]+)")
PAID_CALLS = {"clarity-call", "content-consulting-call"}


def test_homepage_book_a_call_goes_to_the_call_page():
    assert '<a href="/call/">Book a call</a>' in (ROOT / HOME).read_text()


def test_call_page_offers_each_paid_call_both_ways():
    text = (ROOT / "call/index.html").read_text()
    assert set(CAL_LINK.findall(text)) == PAID_CALLS | {c + "-direct" for c in PAID_CALLS}
    for price in ("$100", "$97", "$300", "$297"):
        assert price in text


def test_call_page_says_what_the_consulting_call_includes():
    text = (ROOT / "call/index.html").read_text()
    for part in ("Custom roadmap", "Live call breakdown", "3 reels minimum", "Call notes"):
        assert part in text


def test_no_page_gives_away_a_free_call():
    allowed = PAID_CALLS | {c + "-direct" for c in PAID_CALLS}
    pages = [*live_pages(), (HOME, (ROOT / HOME).read_text())]
    found = {name: set(CAL_LINK.findall(text)) - allowed for name, text in pages}
    assert {n: s for n, s in found.items() if s} == {}
