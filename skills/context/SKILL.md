---
name: context
description: Keeps a workspace's GrowthX Context current: the foundation documents (Company Overview, Product Features, Ecosystem Map, Ideal Customer Profile), personas, competitors and Knowledge. Use when the person asks "update our ICP", "our ICP now includes Series A fintechs", "review our personas", "add a persona", "any new competitors?", "add acme.com as a competitor", "what does our company overview say", "save this to Knowledge", "find what we know about X".
---

# Context: what steers every article

Read the `growthx` skill's rules first. A foundation document steers every article GrowthX writes, so a change to one is risky: show what changes and wait for the person's yes before it applies. Persona and competitor changes apply without the extra step.

## Read

- Foundation documents: `show_context_company_overview`, `show_context_product_features`, `show_context_ecosystem_map`, `show_context_ideal_customer_profile`.
- Personas: `list_context_personas`, `show_context_persona`.
- Competitors: `list_context_competitors`, `show_context_competitor` (its brief runs long; read it only when the work compares against that competitor).
- Knowledge (GrowthX staff only; the tools aren't listed to anyone else): `search_knowledge` to find entries, `show_knowledge_entry` to read one, `list_knowledge_collections` and `show_knowledge_collection` to browse.
- The writing voice: `show_context_writing_guidelines`. The Voice Brief is edited in GrowthX: give the person the `voice_brief_app_url` it returns.

## Change

**Today.** A foundation document changes whole: `update_context_company_overview`, `update_context_product_features`, `update_context_ecosystem_map`, `update_context_ideal_customer_profile` replace the document. Read it first, change only the part the person asked for, keep the rest word for word, preview, show the person what changes, and confirm on their yes. Personas: `create_context_persona`, `update_context_persona`, `delete_context_persona`. Competitors: `create_context_competitor` with its domain, `update_context_competitor`, `archive_context_competitor` and `restore_context_competitor`. `run_context_agent` regenerates a Context document; follow its run handle.

If a tool named in this paragraph isn't in your tool list yet, use the one above it or send the person to the Context screen in GrowthX.

**Arriving with the Context phase.** These replace whole-document writes when they appear in your tool list:

- Section by section: `show_document` on a Context document returns its section map; `show_document` with `section:` returns one section; `edit_document` changes one passage and previews which sections change:

  ```
  Preview, nothing changed.
  Ideal Customer Profile · 1 section changes: "Who we sell to".
  This changes what steers every article. Call again with confirm: true to apply.
  ```

  Say which sections change and wait for a yes before `confirm: true`. Use `update_context_*` only to create or replace a whole document.

- The Context folder, for a review or a change across several documents: `check_out_context` checks out `<workspace>-context/` (foundation documents, `personas/`, `competitors.md`, competitor briefs on request through `competitor_ids`). Save its whole JSON result to `<folder>/.growthx/checkout.json` and run `node "${CLAUDE_PLUGIN_ROOT}/skills/write/scripts/growthx-pull.mjs" <folder> --tool check_out_context`. Grep across personas, diff two competitor briefs, edit in place. Context files are not checked in after each edit: show the person what changed, then check in one file with `node "${CLAUDE_PLUGIN_ROOT}/skills/write/scripts/growthx-checkin.mjs" <folder> <file>`. A foundation document answers a preview (exit 13) naming the sections that would change; check it in again with `--confirm` only after the person agrees. An expired link (exit 10) renews one document through `check_out_document` with the saved `base_version`, as the script's message says.
- Competitor suggestions: `list_context_competitors` with stage `suggested`; accept one with `create_context_competitor` and its domain, dismiss one with `archive_context_competitor`.
- Knowledge writes, calibration sample notes (`create_writing_calibration_sample_note`) and run handles on `run_context_agent` and `run_workspace_setup`.

## Review a Context

For "review our Context": read each foundation document (its section map once section reads arrive), list personas, competitors and suggestions, and propose the three changes most worth making, each with the section it touches. Make none until the person picks.

End with the Context screen's link: "Open it in GrowthX: <app_url>".
