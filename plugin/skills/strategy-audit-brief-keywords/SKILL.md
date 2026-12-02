---
name: strategy-audit-brief-keywords
description: Audit primary keywords on existing GrowthX briefs. Use to check brief and page target mismatches, Search Console evidence, or overlap with pages that already cover the intent.
---

# Audit brief keywords

Read the `growthx` skill's rules first. This audit uses GrowthX reads only. Report recommendations in chat; do not change records, start runs, or create deliverables elsewhere.

## Scope and evidence

Use the requested workspace and briefs. For a workspace-wide audit without a status filter, cover published, ready, reviewing and editing. Use `list_page_briefs` with `query` for a named brief and `status` plus `limit` and `offset` for a roster. Match the brief in the selected workspace before passing its ID to `show_page_brief` with `include: ["outline", "article"]` as needed. Record stage, `work_type`, primary keyword, intended audience and intent. Treat rewrite and refresh as existing-page work. For imports, establish whether the work adds a URL; if unclear, say so.

Resolve an existing page with `show_page` using `page_id` (ID, path or full URL) and workspace. Prefer a known ID or full URL. If a published brief has no resolvable page, report it as unlinked or unresolved, not proof of external publication. Keep the brief keyword and the page's stored target separate. For copy, use the brief's draft or `show_page_content` with `section: "all"` for the stored crawl. Label the source and crawl date if available. Distinguish missing text from an observed absence.

For verified pages, use `list_gsc_keyword_rankings` with workspace, page path and a common date range; paginate when needed. Report observed query impressions and average position for current and plausible targets. If a path is ambiguous across hosts, do not attribute its rows without a verified match. Missing, stale, incomplete or empty data is not zero or evidence of no demand. One or two impressions in the window are a weak signal. The audit does not check current search results or estimate market-wide demand.

## Decide

Use `search_pages` for the target and relevant variants. Use `list_cannibalization_candidates` or `list_similar_pages` for candidate URLs, not proof. With a stored page use its ID; with draft `content` use `website` from `list_workspace_websites` when there is more than one site. Verify candidate intent and coverage against available copy and page-level queries.

- **Duplicate:** Distinct URLs demonstrably cover substantially the same audience, intent and content. Give both URLs and the evidence. Resolve this before recommending keyword polish.
- **Coverage conflict:** A proposed new URL would serve the same intent as an existing page with verified coverage or query evidence. Suggest folding in or differentiating. On a rewrite or refresh, sibling rankings alone are context, not a conflict verdict.
- **Keep, change or needs evidence:** Explain fit to title, headings and prose. For a change, check the proposed wording against the text; distinguish headings-only, absent and unavailable. Say whether the brief field, page target or copy needs attention.

Report audited scope, one finding per brief, evidence gaps, and the next decision for flagged items. Link records using their returned `app_url`. Check that every scoped brief is accounted for or marked unread.
