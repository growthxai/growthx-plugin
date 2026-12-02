---
name: pages-portfolio-suggest-internal-links
description: Suggests internal links for one draft or live article, with exact anchors and sentences. Use for "what should this article link to?", "find internal links", and "suggest anchor text".
---

# Suggest internal links

Read the `growthx` skill first. Return suggestions in the reply. Do not edit the article, save files, publish, or send the text elsewhere.

## Identify the source

Resolve one workspace, one website, and one version of the article. Use the link or text the person explicitly provides. For an ambiguous reference, search `list_page_briefs` first. Prefer a matching active brief (Briefing, Writing, Reviewing, Editing, or Ready) to the published page. If several active drafts match, ask which. If the selected draft has no article, ask for its text or permission to use the live page.

- Draft brief: use an already pulled `article.md` if it is clearly the selected current draft. Otherwise use `show_page_brief` with `include: ["article"]` to quote placements in the reply.
- Published page: use `show_page` for an exact URL or path, or `search_pages` for a title. Read the stored body with `show_page_content` and `section: "all"`. If the body is missing or stale, ask for the current text.
- Pasted text or supplied file: use that exact text.

## Find links

1. Start with `list_link_candidates`. Pass the same `workspace` and one source: `content` for draft or supplied Markdown, or `page_id` or `url` for the stored live page. For Markdown in a workspace with several websites, resolve the intended site with `list_workspace_websites` and pass its ID as `website`. Ask if several sites fit.
2. If the candidate tool is missing or returns too few results, use `search_pages` for one relevant subtopic at a time. Keep only results from the selected website. Report a refusal rather than working around it. Verify live status and the absolute URL with `show_page` for shortlisted targets.
3. Keep targets that expand on a specific passage. Exclude the source, its live counterpart, already-linked pages, duplicate destinations and utility pages. Resolve aliases to the same page when possible. Body and metadata similarity scores are not directly comparable. Prefer editorial pages; include product pages only where they answer a reader's need. When candidates fit equally, use available coverage, health or search performance to order them.
4. Aim for ten unless the person asks for another number. Return fewer when only a few links fit. Spread links across sections and use distinct, descriptive anchors. Quote the exact source sentence and show the linked anchor. If an otherwise relevant sentence needs a change, quote it as Before and give the smallest linked After using only facts in that sentence. Without a relevant sentence, omit the target.

Name the source version. Give each target's absolute URL, section, anchor, placement, and one reason. Use only supported metrics. Link back to the GrowthX record when available.
