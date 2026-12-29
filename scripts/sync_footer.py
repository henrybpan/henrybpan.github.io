#!/usr/bin/env python3
"""Put the shared footer (FOOTER in dashboard_lib.py) at the end of every live page,
and update the email signup box (SIGNUP) on the pages that have one.

Usage: python3 scripts/sync_footer.py
"""
import re
import subprocess
from pathlib import Path

from dashboard_lib import FOOTER, SIGNUP

ROOT = Path(__file__).resolve().parent.parent
OLD_FOOTER = re.compile(r'    <footer class="site-foot">.*?</footer>', re.S)
OLD_SIGNUP = re.compile(r'    <form class="signup".*?</form>', re.S)


def with_footer(text):
    """The page with the current footer, or None if it has no place for one."""
    text = OLD_SIGNUP.sub(lambda _: SIGNUP, text)
    if OLD_FOOTER.search(text):
        return OLD_FOOTER.sub(lambda _: FOOTER, text)
    if text.count("\n  </main>") == 1:
        return text.replace("\n  </main>", f"\n{FOOTER}\n  </main>")
    return None


def main():
    listed = subprocess.check_output(
        ["git", "ls-files", "-co", "--exclude-standard", "*.html"], cwd=ROOT, text=True)
    for name in listed.splitlines():
        page = ROOT / name
        if name.startswith("_archive/") or not page.exists():
            continue
        text = page.read_text()
        if "/assets/site.css" not in text:
            continue  # homepage, /card, redirects and old pages
        new = with_footer(text)
        if new is None:
            print(f"no place for the footer: {name}")
        elif new != text:
            page.write_text(new)
            print(f"updated {name}")


if __name__ == "__main__":
    main()
