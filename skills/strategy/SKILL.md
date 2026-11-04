---
name: strategy
description: Plans what a GrowthX workspace writes next from its strategy map of questions, clusters and opportunities, and sends questions to production as briefs. Use when the person asks "what should we write next", "what's in the queue", "which clusters are we weak in", "who beats us on pricing questions", "show me the biggest prizes", "add questions about X", "tag these topics", "merge these topics", "dismiss these questions", "send these to production".
---

# Strategy: the map, the queue and the send

Read the `growthx` skill's rules first. The map's runs are GrowthX's to start; this skill reads the map, decides questions and sends them to production.

## Read the map

- What to write next: `list_opportunity_queue` with `view: "do_next"`, `"biggest_prizes"` or `"easy_wins"` (the views the Opportunities queue shows), narrowed by `topic_cluster_id`; or `list_questions` with the same views and filters (funnel stage, search volume, difficulty, taxonomy, the run that added a question). Lead with the map's freshness when the answer carries it ("Map updated Oct 28, next refresh Nov 28").
- An idea in other words: `list_questions` with `like`; a `distance` of 0.35 or less is a match (the `write` skill's idea steps). `list_similar_questions` finds the neighbours of one question.
- One question: `show_question` (its opportunities, coverage, pages).
- Clusters: `list_topic_clusters`, `show_topic_cluster` (questions, coverage, pages, and the competitor that leads most of its questions). Read a cluster's brief with `show_document` and edit it with `edit_document` (preview, then confirm). Topics: `list_topics`, `show_topic`.
- Who beats us on a topic: the cluster's `leading_competitor`, then `list_questions` filtered to that cluster for the questions behind it.
- Taxonomy and groupings slice the map and the portfolio: `list_taxonomy_categories`, `list_taxonomy_values`, `list_groupings`, `show_grouping`.

## Decide and send

- Send to production: `add_questions_to_basket`, then `send_basket_to_production` (preview, then confirm; more than about 10 briefs at once is a bulk change and needs the person's yes). `show_basket` reads what's waiting. Each created brief carries a run handle for its outline:

  ```
  2 briefs created. Outline runs: 7f3c…, 91ab…: running.
  Check again in 60 seconds with show_agent_run.
  ```

  One question straight to a brief: `accept_page_creation_opportunity`.
- Decide questions: `decide_questions` with question ids or opportunity ids (dismiss, restore, add to or remove from the Basket). Remove from the map with `remove_questions_from_map`; put back with `restore_questions_to_map`.
- Questions the map missed: `start_add_questions` (Add Questions) for a topic or idea. It answers a run handle per run: read it with `show_add_questions_run` until it says done. A manual run that stops at `held` returns its candidates; `add_questions_to_map` with their ids applies them. `undo_add_questions` takes a run's additions back. The map's own runs are GrowthX's to start; send the person to the Strategy screen in GrowthX.
- Tag topics: `list_taxonomy_categories` and `list_taxonomy_values` for the ids, `create_taxonomy_category`, `create_taxonomy_value` and `update_taxonomy_value` when one is missing, then `classify_content` to apply values to topics or pages (a bulk change above about 10 ids needs the person's yes).
- Groupings: `create_grouping`, `update_grouping`, `delete_grouping`.
- Merge or move topics: `merge_topics` and `merge_topic_clusters` (a delete; show the preview and wait for a yes), `move_questions_to_topic` (a null `topic_id` clears the topic), `create_topic`, `create_topic_cluster`, `update_topic_cluster`.
- Retired v1 tools: `list_opportunity_queue` replaces `list_page_creation_opportunities`, and `decide_questions` replaces `update_page_creation_opportunity_status`.

## Answer shape

Lead with the map's state, then the top few questions with search volume and whether a page answers them, then one question: "Send 1 and 2 to production?". End with "Open it in GrowthX: <app_url>".
