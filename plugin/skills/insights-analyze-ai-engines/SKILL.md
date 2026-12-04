---
name: insights-analyze-ai-engines
description: Analyzes how AI engines name, rate and cite a company in GrowthX. Use for "how is our AI visibility", "do ChatGPT and Perplexity recommend us", "what do AI engines cite".
---

# Analyze AI engines: Visibility, Perception, Sources and tracked questions

Read the `growthx` skill's rules first. Every number comes from a tool; never estimate one. The reads take `period` (28 or 90 days of answers): pass the same one to every read in an answer, and give each read's `window` dates and when engines were last asked. `show_ai_perception` takes no period: give its `surveyed_on` date instead.

## Reads, in order

1. `list_insights_categories`: each Category the company is measured in, with its mention rate, its rank among the watch-list brands engines named, its Perception score and when engines were last asked. Start here for any "do AI engines recommend us".
2. `show_ai_visibility` with a Category's slug: Visibility in that Category on each engine, the watch-list brands engines named with their rates, the whole market, and the Category's own questions with the rate on each. Read the Categories the person names, or the ones with the most answers.
3. `show_ai_perception` with the same slug: how engines score the company and its watch-list competitors from 0 to 5 on Value, Performance, Trust, Risk and Ease, against the survey before.
4. `show_ai_answer_sources`: the sites and pages engines cite. `scope: category` with the slug for one Category; `scope: your_questions` for the answers to the tracked questions, with how often the company's own pages are among the sources.
5. `list_tracked_questions`: the questions the company tracks, each with how often answers cite its pages and mention it, then `show_tracked_question` for one question's engines, cited pages, named brands and the page idea the answers raised. `show: not_asked` lists what engines are not asked: the questions of pages past the plan's page limit, and covered pages with no question.

One page: `show_page_ai_visibility`. Visits AI engines send are site traffic: the `insights-analyze-performance` skill reads them.

## Reading the numbers

- Mention rate: the share of answers that name the company. Null under 10 answers: say there are too few answers yet, never that engines ignore the company. The answer state says why a rate is missing.
- Rank: the company's place among the watch-list brands engines named. The whole market (how many brands engines named, the company's place among them, the 10 named most) comes with `show_ai_visibility`.
- Mention and citation: a mention names the company in the answer; a citation links to its site. A tracked question that names the company (`answer_goal: citations_only`) is judged on citations alone.
- A Category's questions are a fixed survey, not the tracked questions. A tracked question is read on its own, never ranked across brands.
- A Perception score is null under 10 scored answers. Read a change against `previous`, the survey before, and give the survey date (`surveyed_on`).

## What to do next

Close with the one action the numbers point to:

- A tracked question whose answers raised a page idea: start a brief from it (`page-creation-start-brief`).
- Engines cite another of the company's pages instead of the question's own page: rewrite the question's page (`pages-portfolio-rewrite-page`).
- Competitors named where the company isn't, in a Category: the Category's questions with the lowest rates are where to plan pages (`strategy-plan-content`).
- Pages past the plan's limit in `not_asked`: engines aren't asked their questions until the limit is raised in GrowthX.
- A question worth watching that no one tracks: track it on screen, below.

## Track a question

No tool tracks a question. Send the person to Insights › AI Engines › Questions (the `app_url` of `list_tracked_questions`), or to "Track AI answers" on the question in Strategy. Questions added by hand count against the plan's limit (`by_hand_left` says how many are left); questions tracked from pages don't.

## Refusals

- `aeo_not_open`: AEO isn't open for this workspace yet, and retrying won't change that. When `list_ai_visibility_segments` is available, answer from it (then `show_ai_visibility_segment` for one segment) and say the reading is by segment; otherwise tell the person to ask their GrowthX team.
- `category_required` or `category_not_found`: the error lists the measured slugs. Pick from them.

## Answer shape

Lead with the finding and its number (rate, engine, window), then who engines name instead and what they cite, then the one action. End with "Open it in GrowthX: <app_url>" for the screen behind the finding.
