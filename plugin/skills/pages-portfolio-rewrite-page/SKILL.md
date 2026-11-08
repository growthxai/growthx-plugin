---
name: pages-portfolio-rewrite-page
description: Starts a GrowthX rewrite of a live page as a new brief. Use for "rewrite /pricing", "refresh this page", "this page is out of date", "redo this article and keep its structure".
---

# Rewrite a page

Read the `growthx` skill's rules first (workspace, links, run handles, risky previews, error codes).

For an existing page the person wants rewritten or refreshed ("rewrite /pricing", "this page is out of date"):

1. Read the page first when the person hasn't said what to change: `show_page` for its question and keyword, `list_page_targets` for the questions it's meant to answer, `show_page_performance` for how it's doing. Say what you found in two or three lines.
2. `create_page_rewrite_brief` with `page_id` (the path is enough, "/pricing"). Pass `carry_outline: true` when the person wants to keep the page's structure. It answers a preview; confirm when the person asked for the rewrite. A page can have more than one rewrite running.
3. The rewrite is a brief like any other: `show_page_brief` says its stage, and the `page-creation-write-article` skill's stages apply. When its draft run is done, check the brief out before the person reads or edits it. The draft keeps the live page's internal links; GrowthX flags any it drops.
4. Publishing the rewrite updates the live page: the publish preview names the URL, and publishing live needs the person's yes.
