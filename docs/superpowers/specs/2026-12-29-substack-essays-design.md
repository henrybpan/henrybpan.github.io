# Essays synced from Substack

**Why:** Henry writes once on Substack (free: it holds the email list and sends the emails) and `henrybpan.com/essays` shows the same essay in the site's own design.

**Approaches:** (1) Substack as the source, site copies it: picked. (2) Substack on a custom domain: $50, cannot be `/essays`, looks like Substack. (3) Another email tool: own email design, but loses Substack's discovery.
**Signup box:** our own (picked), which opens Substack with the email filled in; or Substack's embed, which can't be restyled.

**Design**
- `scripts/sync_essays.py` reads the public feed, writes `essays/<slug>/index.html` for posts the site doesn't have, and adds a row to `/writings` and `/essays`. A page it wrote carries a marker comment and follows later edits on Substack. Pages without the marker (the first six) are never changed by it.
- Only plain text markup, photos, footnotes and links get through; embeds become a link.
- `scripts/publish_essays.sh` runs it from Henry's computer, commits and pushes. An hourly GitHub job was tried first; Substack blocks GitHub's servers (403).
- One signup form (`SIGNUP` in `dashboard_lib.py`), kept the same everywhere by `sync_footer.py`.
- `/newsletter` is the signup page, `/subscribe` redirects to it. The old email scripts and the public `subscribers.json` are removed.

**Not now:** the community link (waiting for a Discord or Substack chat link). Deleting a post on Substack does not delete it here.
