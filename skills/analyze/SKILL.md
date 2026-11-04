---
name: analyze
description: Analyzes how a GrowthX workspace's site performs, any page in the portfolio and not only GrowthX's, from Search Console, Analytics, AI traffic and AI visibility. Use when the person asks "what did our blog do last month", "which pages lost the most clicks since August", "what did the pages we published in Q3 do", "how is our AI visibility", "where does our traffic come from", "which pages compete for the same keyword", "how healthy is this page", "what changed after we rewrote it".
---

# Analyze: the site and its pages

Read the `growthx` skill's rules first. Every number comes from a tool; never estimate one. Say the dates each number covers.

## Reads today

- Pages: `list_pages` (filter by `analysis_zone_id`, `grouping_id`, `topic_cluster_id`, traffic, health or coverage, and sort), `search_pages`, `show_page`, `show_page_content`, `show_page_health_audit`, `show_page_coverage`, `list_page_keywords`. The portfolio at a glance: `show_portfolio_summary`.
- Analysis zones (the sections of the site GrowthX tracks): `list_analysis_zones`, `show_analysis_zone`, `show_zone_summary`.
- Search Console: `show_gsc_site_traffic` for the site over a window, `list_gsc_keywords`, `list_gsc_keyword_rankings`, `show_gsc_page_traffic` for one page.
- Analytics: `show_ga4_site_traffic`, `list_ga4_source_traffic`, `list_ga4_referrer_traffic`, `list_traffic_by_channel`, `show_ga4_page_traffic`, `query_analytics`.
- One page over time: `show_page_traffic`, `show_estimated_page_traffic`; before and after a change: `show_page_change_effects`.
- AI: `list_ai_traffic` for visits from AI assistants; `list_ai_visibility_segments`, `show_ai_visibility_segment` and `show_page_ai_visibility` for how often AI answers cite the site.
- Problems: `list_page_insights`, `show_page_insights`, `list_cannibalization_candidates` (pages competing for the same queries).

For "what did the pages GrowthX published do", list the published briefs with `list_page_briefs` (`status`), then read each page's traffic before and after with `show_page_change_effects`.

When you see pages with data outside every zone, say so: GrowthX doesn't track their content or health yet. List the pages and suggest asking GrowthX to add them to a zone.

## What today's reads can't answer

Keyword Gap (keywords other sites win that this one doesn't), a Domain Overview of a competitor, and a GrowthX-scoped Progress Report aren't readable here yet. Say so in one line and offer the GrowthX screen: "Keyword Gap is on the Insights screen in GrowthX: <app_url>". A report the workspace already has may answer it: see the `report` skill.

## Arriving with the analysis phase

When these appear in your tool list, use them instead of the routes above:

- One page slice on every read: `list_pages` and the site reads take a zone, a grouping or GrowthX's work (`growthos: published` with dates) as the same slice arguments.
- `show_page_performance` for one page or a set of pages against a previous period (`compare_to`) or around a date (`change_date`, `compare_to: growthos_publish`).
- `list_keyword_gap` for keyword opportunities, `show_domain_overview` and `show_insights_summary` for the market, and tracked competitors.
- The site reads return the pages table 250 rows at a time. When `pages.total` is larger, call the same read again with `pages_offset` and every other argument unchanged until you have them all, so each batch shares one window.
- When an answer says `current_measured: false`, the window isn't fully measured yet: report the dates as incomplete and draw no branded, non-branded or hidden conclusion from it.

## Answer shape

Lead with the finding and its number, then the pages behind it with links, then the one action the numbers suggest (a rewrite, a zone to add, a report to create). Offer a Progress Report when the question is about GrowthX's work.
