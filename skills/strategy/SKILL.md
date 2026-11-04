---
name: strategy
description: Plans what a GrowthX workspace writes next from its strategy map of questions, clusters and opportunities, and sends questions to production as briefs. Use when the person asks "what should we write next", "what's in the queue", "which clusters are we weak in", "who beats us on pricing questions", "show me the biggest prizes", "add questions about X", "tag these topics", "merge these topics", "dismiss these questions", "send these to production".
---

# Strategy: the map, the queue and the send

Read the `growthx` skill's rules first. The map's runs are GrowthX's to start; this skill reads the map, decides questions and sends them to production.

## Read the map

- What to write next: `list_opportunity_queue` (filter by `topic_cluster_id`), or `list_questions` over the map with its filters. Lead with the map's freshness when the answer carries it ("Map updated Oct 28, next refresh Nov 28").
- An idea in other words: `list_questions` with `like`; a `distance` of 0.35 or less is a match (the `write` skill's idea steps).
- One question: `show_question` (its opportunities, coverage, pages).
- Clusters: `list_topic_clusters`, `show_topic_cluster` (questions, coverage, pages). Topics: `list_topics`, `show_topic`.
- Taxonomy and groupings slice the map and the portfolio: `list_taxonomy_categories`, `list_taxonomy_values`, `list_groupings`, `show_grouping`.

## Decide and send

- Send to production: `add_questions_to_basket`, then `send_basket_to_production` (preview, then confirm; more than about 10 briefs at once is a bulk change and needs the person's yes). `show_basket` reads what's waiting. Each created brief carries a run handle for its outline:

  ```
  2 briefs created. Outline runs: 7f3c…, 91ab…: running.
  Check again in 60 seconds with show_agent_run.
  ```

  One question straight to a brief: `accept_page_creation_opportunity`.
- Decide questions: `decide_questions` with question ids. Remove from the map with `remove_questions_from_map`; put back with `restore_questions_to_map`.
- Questions the map missed: `start_add_questions` (Add Questions) for a topic or idea; follow it with `show_add_questions_run`; it adds the questions it finds for the person's review. `undo_add_questions` takes a run's additions back.
- Taxonomy and groupings: `classify_content`, `create_taxonomy_value`, `update_taxonomy_value`, `create_grouping`, `update_grouping`; topics: `create_topic`, `move_questions_to_topic`, `merge_topic_clusters`.

## Arriving with the strategy phase

These appear in your tool list as the phase ships; until then, answer with the reads above or send the person to the Strategy screen in GrowthX.

- One filter set on `list_questions` and `list_opportunity_queue` (funnel stage, search volume, difficulty, taxonomy, the run that added a question) and three views: `view: "do_next"`, `"biggest_prizes"`, `"easy_wins"`, the same views the Questions grid and Opportunities queue show.
- Which competitor leads each cluster, and the map's freshness, on the cluster reads.
- The cluster brief as a document: `show_document` and `edit_document` (preview, then confirm).
- Run handles on Add Questions and on each sent brief.
- The v1 opportunity tools retire: use `list_opportunity_queue` instead of `list_page_creation_opportunities`, and `decide_questions` instead of `update_page_creation_opportunity_status`.

## Answer shape

Lead with the map's state, then the top few questions with search volume and whether a page answers them, then one question: "Send 1 and 2 to production?". End with "Open it in GrowthX: <app_url>".
