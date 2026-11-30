---
name: insights-analyze-performance
description: Analyzes how a GrowthX site and any of its pages perform in search, Analytics and AI answers. Use for "what did our blog do last month", "which pages lost clicks", "how is our AI visibility".
---

# Analyze performance: the site and its pages

Read the `growthx` skill's rules first. Every number comes from a tool; never estimate one. Say the dates each number covers.

## Reads

- Pages: `list_pages` (filter by `watch_list_id`, `grouping_id`, `topic_cluster_id`, `growthx` with `published_since` and `published_until`, traffic, health or coverage, and sort), `search_pages`, `show_page`, `show_page_content`, `show_page_health_audit`, `show_page_coverage`, `list_page_keywords`. The portfolio at a glance: `show_portfolio_summary`.
- Watch lists (saved page filters, the tabs on Pages Portfolio): `list_watch_lists`, `show_watch_list`, `show_watch_list_summary`. The content GrowthX looks after, and the plan's limit: `show_content_program`.
- One page slice: the site reads take the same watch list, grouping, topic cluster and GrowthX arguments as `list_pages`, so "the Blog", "pages GrowthX published in Q3" and "the pricing grouping" are one argument, not a hand-built page list.
- Search Console: `show_gsc_site_traffic` for the site or a slice over a window against the period before, `list_gsc_keywords` (`brand` keeps branded or non-branded queries), `list_gsc_keyword_rankings`, `show_gsc_page_traffic` for one page.
- Analytics: `show_ga4_site_traffic` (same slice and comparison), `list_ga4_source_traffic`, `list_ga4_referrer_traffic`, `list_traffic_by_channel`, `show_ga4_page_traffic`.
- One page over time: `show_page_performance` for a page against a previous period (`compare_to`) or around a date (`compare_to: change_date` with `change_date`, or `compare_to: growthx_publish` for the day GrowthX published it). `show_page_traffic` and `show_estimated_page_traffic` still read a page's own series; `show_page_change_effects` still answers before and after.
- Market: `list_keyword_gap` for keywords other sites win that this one doesn't, `show_domain_overview` for the website against its competitors, `show_insights_summary` for the Insights home in one read. `track_context_competitor` and `untrack_context_competitor` star and unstar a competitor there; `list_context_competitors` with `tracked: true` lists the starred ones.
- AI: `list_ai_traffic` for visits from AI assistants. `list_ai_visibility_categories` for how often AI engines name the company in each Category, then `show_ai_visibility_category` for one; `show_ai_visibility_perception` for how they score it against its competitors; `show_ai_visibility_sources` for the sites and pages they cite; `list_tracked_questions` for whether they cite its pages on the questions it tracks, then `show_tracked_question` for one. `show_page_ai_visibility` for one page.
- Problems: `list_page_insights`, `show_page_insights`, `list_cannibalization_candidates` (pages competing for the same queries).

For "what did the pages GrowthX published do", use `growthx: published` with the dates on a site read or `list_pages`; each page row carries `growthx_published_at` and `growthx_page_brief_id`. For one page's before and after, `show_page_performance` with `compare_to: growthx_publish`.

On a whole-site question, check for pages with traffic outside the content program: `list_pages` with `part: other_pages` and `traffic: with_traffic`. When it returns pages, list them and suggest asking GrowthX to bring them into the program.

## Rules for the site reads

- The pages table comes 250 rows at a time. When `pages.total` is larger, call the same read again with `pages_offset` and every other argument unchanged until you have them all, so each batch shares one window. Answer "which pages lost the most" only after you have them all.
- When an answer says `current_measured: false`, the window isn't fully measured yet: report the dates as incomplete and draw no branded, non-branded or hidden conclusion from it.

## Answer shape

Lead with the finding and its number, then the pages behind it with links, then the one action the numbers suggest (a rewrite, pages to bring into the program, a report to create). Offer a Progress Report when the question is about GrowthX's work.
