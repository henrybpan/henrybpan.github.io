import re
import shutil
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))

from substack import clean_body, parse_feed  # noqa: E402
from sync_essays import MARKER, sync  # noqa: E402

POST = "https://henrybpan.substack.com/p/a-new-one"


def feed(body="<p>Hello.</p>", title="a new one", slug="a-new-one"):
    return f"""<rss xmlns:content="http://purl.org/rss/1.0/modules/content/"><channel>
<item><title><![CDATA[{title}]]></title><description><![CDATA[A "line".]]></description>
<link>https://henrybpan.substack.com/p/{slug}</link><pubDate>Fri, 01 Jan 2027 10:00:00 GMT</pubDate>
<content:encoded><![CDATA[{body}]]></content:encoded></item></channel></rss>"""


@pytest.fixture
def site(tmp_path):
    for name in ("writings", "essays"):
        shutil.copytree(ROOT / name, tmp_path / name)
    return tmp_path


def test_new_essay_gets_a_page_and_one_row_on_top_of_both_lists(site):
    assert sync(feed(), site) == ["a-new-one"]
    page = (site / "essays/a-new-one/index.html").read_text()
    assert MARKER in page and "<p>Hello.</p>" in page and "Jan 1, 2027" in page
    assert 'class="signup"' in page and POST in page
    for name in ("writings", "essays"):
        rows = re.findall(r'<li><a href="/essays/([\w-]+)/">', (site / name / "index.html").read_text())
        assert rows[0] == "a-new-one" and rows.count("a-new-one") == 1


def test_running_again_changes_nothing(site):
    sync(feed(), site)
    assert sync(feed(), site) == []


def test_edits_on_substack_are_picked_up(site):
    sync(feed(), site)
    assert sync(feed("<p>Fixed.</p>", title="a newer one"), site) == ["a-new-one"]
    assert "<p>Fixed.</p>" in (site / "essays/a-new-one/index.html").read_text()
    listing = (site / "writings/index.html").read_text()
    assert "a newer one" in listing and listing.count("/essays/a-new-one/") == 1


def test_pages_written_by_hand_are_left_alone(site):
    page = site / "essays/on-burnout/index.html"
    before = page.read_text()
    assert sync(feed(title="On Burnout", slug="on-burnout"), site) == []
    assert page.read_text() == before


def test_titles_are_escaped(site):
    sync(feed(title="<b>me & you</b>"), site)
    assert "<b>me" not in (site / "essays/a-new-one/index.html").read_text()


@pytest.mark.parametrize("text", ["<html>blocked</html>", "not xml", "<rss><channel/></rss>"])
def test_a_page_that_is_not_the_feed_is_an_error(site, text):
    with pytest.raises(ValueError):
        sync(text, site)


def test_unsafe_addresses_are_refused():
    with pytest.raises(ValueError):
        parse_feed(feed(slug="../../evil"))


def test_signup_and_share_widgets_are_removed():
    body = ('<p>Hi</p><div class="subscription-widget-wrap-editor"><div><p>Subscribe!</p>'
            '<form><input type="text"><input type="submit"></form></div></div>'
            '<p class="button-wrapper"><a class="button primary" href="https://x.com">Share</a></p><p>Bye</p><hr>')
    assert clean_body(body, POST) == "<p>Hi</p><p>Bye</p>"


def test_scripts_and_handlers_do_not_get_through():
    body = '<script>x()</script><p onclick="x()" style="a">Hi <a href="javascript:x()">you</a></p>'
    assert clean_body(body, POST) == "<p>Hi <a>you</a></p>"


def test_photos_keep_their_caption_and_drop_substacks_buttons():
    body = ('<div class="captioned-image-container"><figure><a class="image-link" href="https://substackcdn.com/x">'
            '<div class="image2-inset"><picture><source srcset="y"><img src="https://substackcdn.com/x.png" width="10" '
            'height="5.5" alt="a cat"></picture><div class="image-link-expand"><button><svg><path></path></svg></button>'
            '</div></div></a><figcaption class="image-caption">my cat</figcaption></figure></div>')
    assert clean_body(body, POST) == (
        '<figure><img src="https://substackcdn.com/x.png" alt="a cat" width="10" height="5" loading="lazy">'
        "<figcaption>my cat</figcaption></figure>")


def test_footnotes_match_the_sites_own():
    body = ('<p>Hi<a class="footnote-anchor" id="footnote-anchor-1" href="#footnote-1" target="_self">1</a></p>'
            '<div class="footnote"><a id="footnote-1" href="#footnote-anchor-1" class="footnote-number">1</a>'
            '<div class="footnote-content"><p>a note</p></div></div>')
    out = clean_body(body, POST)
    assert '<sup><a href="#fn1" id="fnref1">1</a></sup>' in out
    assert '<li id="fn1"><p>a note</p> <a href="#fnref1" aria-label="Back to text">↩</a></li>' in out


def test_embeds_become_a_link():
    body = ('<div id="youtube2-abc" class="youtube-wrap" data-attrs="{&quot;videoId&quot;:&quot;abc&quot;}"><div><iframe>'
            '</iframe></div></div><div class="twitter-embed" data-attrs="{&quot;url&quot;:&quot;https://x.com/a/1&quot;}"></div>')
    out = clean_body(body, POST)
    assert 'href="https://www.youtube.com/watch?v=abc"' in out and 'href="https://x.com/a/1"' in out
    assert "iframe" not in out


def test_headings_start_below_the_page_title():
    assert clean_body("<h1>A</h1><h4>B</h4>", POST) == "<h2>A</h2><h3>B</h3>"
