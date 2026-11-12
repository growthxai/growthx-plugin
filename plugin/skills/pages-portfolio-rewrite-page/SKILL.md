---
name: pages-portfolio-rewrite-page
description: Starts a GrowthX rewrite of a live page as a new brief. Use for "rewrite /pricing", "refresh this page", "this page is out of date", "redo this article and keep its structure".
---

# Rewrite a page

Read the `growthx` skill's rules first (workspace, links, run handles, risky previews, error codes).

For an existing page the person wants rewritten or refreshed ("rewrite /pricing", "this page is out of date"):

1. Read the page first when the person hasn't said what to change: `show_page` for its question and keyword, `list_page_targets` for the questions it's meant to answer, `show_page_performance` for how it's doing. Say what you found in two or three lines.
2. `create_page_rewrite_brief` with `page_id` (the path is enough, "/pricing"). `start` sets where the rewrite begins:
   - `page` ("Refresh this page" in GrowthX): keeps the live article and changes only what needs it. Articles only.
   - `outline` ("Keep the outline, rewrite the text"): keeps the page's headings and writes new text. Use it when the person wants to keep the page's structure.
   - `fresh` ("Start fresh"): writes a new article for the same keyword and URL.

   When the person hasn't named a start, omit `start`: the preview names the page's recommended start and the reason. Tell the person that start and its reason, and confirm only on their yes. When GrowthX refuses `page`, say why and offer the ways forward the refusal names. A page can have more than one rewrite running.
3. The rewrite is a brief like any other: `show_page_brief` says its stage, and the `page-creation-write-article` skill's stages apply from where the start leaves it.
   - `outline` or `fresh`: when its draft run is done, pull the brief before the person reads or edits it. The draft keeps the live page's internal links; GrowthX flags any it drops.
   - `page`: the brief opens on the live article, so there is no outline or draft run to start (GrowthX refuses both). Pull the brief and go straight to Iterate and Review notes; `auto_improve_page_brief_coverage` closes coverage gaps.
4. Publishing the rewrite updates the live page: the publish preview names the URL, and publishing live needs the person's yes.
