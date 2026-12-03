---
name: context-update-documents
description: 'Keeps GrowthX Context current: foundation documents, categories, personas, competitors. Use for "update our ICP", "track a category", "add a persona", "any new competitors?", "review our Context".'
---

# Update the Context: what steers every article

Read the `growthx` skill's rules first. A foundation document steers every article GrowthX writes, so a change to one is risky: show what changes and wait for the person's yes before it applies. Edits to a persona or competitor apply without the extra step; deleting a persona or archiving a competitor is risky too.

## Read

- Foundation documents: `show_context_company_overview`, `show_context_product_features`, `show_context_ideal_customer_profile`.
- Categories, the buying categories the client competes in: `list_categories` (each with its relationship, the client's own strategic lanes in it and its competitors; the markets no category measures yet; open requests), `search_categories` to find one in the catalogue.
- Personas: `list_context_personas`, `show_context_persona`.
- Competitors: `list_context_competitors`, `show_context_competitor` (its brief runs long; read it only when the work compares against that competitor).
- The writing voice: `show_context_writing_guidelines`. The Voice Brief is edited in GrowthX: give the person the `voice_brief_app_url` it returns.

## Change

Pick the route by the size of the change:

- One section of a foundation document, a persona description or a competitor brief: the document tools. `show_document` on a Context document (its `document_id` comes with every read) returns the section map, and with `section:` one section. `edit_document` changes one passage and previews which sections change:

  ```
  Preview, nothing changed.
  Ideal Customer Profile · 1 section changes: "Who we sell to".
  This changes what steers every article. Call again with confirm: true to apply.
  ```

  Say which sections change and wait for a yes before `confirm: true`. A persona or competitor description changes without the wait; a foundation document never does.

- A review, or a change across several documents: pull the Context folder. `pull_context` pulls `<workspace>-context/` (foundation documents, `personas/`, `competitors.md`, competitor briefs on request through `competitor_ids`). Save its whole JSON result to `<folder>/.growthx/pull.json` and run `node ${CLAUDE_PLUGIN_ROOT}/skills/page-creation-write-article/scripts/growthx-pull.mjs <folder> --tool pull_context`. Grep across personas, diff two competitor briefs, edit in place. Context files are not pushed after each edit: show the person what changed, then push one file with `node ${CLAUDE_PLUGIN_ROOT}/skills/page-creation-write-article/scripts/growthx-push.mjs <folder> <file>` only after they agree. A foundation document answers a preview (exit 13) naming the sections that would change; show it, ask, and push again with `--confirm` only on the person's yes in this conversation. The script never adds `--confirm` itself. An expired link (exit 10) renews one document through `pull_document` with the saved `base_version`, as the script's message says. `${CLAUDE_PLUGIN_ROOT}` is the plugin's folder, two levels above this SKILL.md, and the scripts belong to the `page-creation-write-article` skill; Claude Code fills it in, elsewhere put that folder's path in its place.

- A whole document, to create or replace it: `update_context_company_overview`, `update_context_product_features`, `update_context_ideal_customer_profile`. Read it first, keep what the person did not ask to change word for word, preview, and confirm on their yes.

- Categories: `add_category` tracks one `search_categories` found; `update_category` moves it to another relationship, removes it, renames or describes a strategic lane by its `description_id`, or adds or removes a company; `request_category` asks the GrowthX team for one the catalogue lacks, with at least 3 companies as websites and the ids search showed as `turned_down`. Each previews first: show it and confirm on the person's yes.
- Personas: `create_context_persona`, `update_context_persona`, `delete_context_persona`. A deletion is risky: show its preview and wait for the person's yes in this conversation before `confirm: true`.
- Competitors: `create_context_competitor` with its domain, `update_context_competitor`, `archive_context_competitor` and `restore_context_competitor`. Suggested competitors, the brands AI engines name in the workspace's Categories that are not on its list, have no tool: send the person to the Suggested competitors page in GrowthX (the Competitors page menu) to review or dismiss them, and add one only when they ask to add it, with `create_context_competitor` and its domain. An archive is risky: show its preview and wait for the person's yes in this conversation before `confirm: true`, even when they asked to archive it earlier.
- Regenerate: `run_context_agent` regenerates a Context document; follow the run handle it returns.
- Calibration samples: `create_writing_calibration_sample_note` leaves a note on a sample the person is reviewing.
- Voice: the Voice Brief and its learned observations are edited in GrowthX, not through a tool. Give the person the `voice_brief_app_url` that `show_context_writing_guidelines` returns.

## Review a Context

For "review our Context": read each foundation document (its section map first), list personas and competitors, and propose the three changes most worth making, each with the section it touches. Make none until the person picks.

End with the Context screen's link: "Open it in GrowthX: <app_url>".
