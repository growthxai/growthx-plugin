---
name: insights-compare-competitors
description: Compares a company with one competitor across search and AI engines in GrowthX. Use for "how do we compare to Acme", "where does Acme outrank us", "do AI engines name Acme over us".
---

# Compare competitors: one competitor across search and AI engines

Read the `growthx` skill's rules first. Every number comes from a tool; never estimate one. Search and AI engines read different windows: say each one's dates.

## Find the competitor

`list_context_competitors` gives its id, domain and whether it is on the watch list. A competitor not on the list yet is added through the `context-update-documents` skill. Read `show_context_competitor` only when the person wants its research brief; it runs long.

## Search

- `show_domain_overview`: the leaderboard of organic traffic and keywords with year-over-year change, the company's site beside each competitor. Third-party estimates, not Search Console: say so.
- `list_keyword_gap` with `competitors: [<its domain or id>]`: `tab: missing` for keywords it ranks for and the company doesn't, then `weak` and `strong`. Each keyword carries the ranking pages on both sides.

## AI engines

Per-engine rates and Perception scores cover the watch-list competitors only; for any other, `show_ai_visibility` gives at most its place among the 10 brands engines name most. When the competitor isn't on the watch list, say so, and offer to watch it with `mark_context_competitor_tracked` (preview, then confirm on the person's yes).

1. `list_insights_categories`, then `show_ai_visibility` for the Categories the person names, or the ones with the most answers: the competitor's mention rate on each engine beside the company's.
2. `show_ai_perception` with the same slug: its scores beside the company's on Value, Performance, Trust, Risk and Ease.
3. `show_ai_answer_sources` with `scope: category` and `types: [competitor]`: whether engines cite its domain, and how often the answers that cite it name the company.

A refusal with `aeo_not_open` means AEO isn't open for this workspace yet: give the search side, and the AI side from `list_ai_visibility_segments` when it is available.

## Answer shape

Lead with where the competitor beats the company and where the company beats it, each with its number and window. Then the pages behind the gap and one action: keywords it wins become pages to plan (`strategy-plan-content`); a Category where engines name it and not the company goes to the `insights-analyze-ai-engines` skill's next steps. End with "Open it in GrowthX: <app_url>" for the screen behind the finding.
