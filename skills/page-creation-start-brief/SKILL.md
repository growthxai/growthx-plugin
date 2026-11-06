---
name: page-creation-start-brief
description: Finds the GrowthX briefs to work on and turns an idea into a brief after a demand check. Use for "show me the briefs I should work on", "I have an idea for a topic", "is there demand for this".
---

# Start a brief: find the work, or turn an idea into a brief

Read the `growthx` skill's rules first (workspace, links, run handles, risky previews, error codes). Once a brief is open, the `page-creation-write-article` skill works it through its stages.

## Find the work

- "Show me the briefs I should work on": `list_page_briefs` with `assignee` set to the person's user id. Say where each one stands (outline ready with its coverage, draft ready for an edit, published with notes open) and offer to open the first.
- A brief by name: `list_page_briefs` with `query`.

To open a brief, check it out as the `page-creation-write-article` skill says.

## From an idea to a brief

1. `list_questions` with `like: "<the idea in the person's words>"`. It ranks the map's questions by meaning, nearest first, with `distance`.
2. When the nearest `distance` is 0.35 or less, the map has it. Say so with its `search_volume`, `priority`, cluster and whether a page answers it, then ask one question:

   ```
   Your map has it: "What does procurement need before approving a SaaS pilot?" 880 searches a month, priority High, in the Buying a pilot cluster. No page answers it yet. Create a brief from it?
   ```

3. When nothing is that close, say exactly: `Nothing on your map matches. I can check demand for it with Add Questions; it takes a few minutes and adds the questions it finds for your review. Start it?` On yes, hand over to the `strategy-plan-content` skill's Add Questions steps.
4. On yes to the brief: `add_questions_to_basket`, then `send_basket_to_production`. The person's yes covers both writes. Each brief in the answer carries a run handle for its outline; follow it (`growthx` skill). A handle that answers `outcome: "outline_not_started"` is over: say "The outline didn't start. Open the brief in GrowthX to start it." with its `app_url`, and stop polling.
5. Check the brief out once the outline is saved, as the `page-creation-write-article` skill says.
