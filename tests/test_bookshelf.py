"""Every book's spine photo exists and has the proportions of the real book."""
import json
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
BOOKS = [
    item
    for item in json.loads((ROOT / "assets/data/library.json").read_text())
    if item["medium"] == "Book" and item.get("spine")
]


def test_shelf_has_spine_photos():
    assert BOOKS


@pytest.mark.parametrize("book", BOOKS, ids=lambda b: b["title"])
def test_spine_photo_exists(book):
    assert (ROOT / book["spine"].lstrip("/")).is_file()


@pytest.mark.parametrize("book", BOOKS, ids=lambda b: b["title"])
def test_spine_photo_is_not_stretched(book):
    image = pytest.importorskip("PIL.Image")
    if not (book.get("height_in") and book.get("thickness_in")):
        pytest.skip("no measurements: the shelf uses the photo's own proportions")
    with image.open(ROOT / book["spine"].lstrip("/")) as photo:
        width, height = photo.size
    assert width / height == pytest.approx(book["thickness_in"] / book["height_in"], rel=0.03)
