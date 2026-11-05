---
name: write
description: Works a GrowthX brief through its stages, from an idea to a published article, on the brief's working folder. Use when the person wants to work on a brief or an article: "show me the briefs I should work on", "I have an idea for a topic", "is there demand for this", "open the brief on pilot pricing", "rewrite /pricing", "refresh this page", "write the draft", "address the comments on the draft", "back this claim up", "add a chart", "write the meta tags", "publish it".
allowed-tools: Bash(node ${CLAUDE_SKILL_DIR}/scripts/*)
---

# Write: a brief through its stages

Read the `growthx` skill's rules first (workspace, links, run handles, risky previews, error codes). This skill sequences the content tools; GrowthX does the work.

The stages of a brief: outline and coverage, draft, iterate, figures and cover, meta tags, publish. `show_page_brief` says which stage a brief is at and what comes next.

## Find the work

- "Show me the briefs I should work on": `list_page_briefs` with `assignee` set to the person's user id. Say where each one stands (outline ready with its coverage, draft ready for an edit, published with notes open) and offer to open the first.
- A brief by name: `list_page_briefs` with `query`.

## From an idea to a brief

1. `list_questions` with `like: "<the idea in the person's words>"`. It ranks the map's questions by meaning, nearest first, with `distance`.
2. When the nearest `distance` is 0.35 or less, the map has it. Say so with its `search_volume`, `priority`, cluster and whether a page answers it, then ask one question:

   ```
   Your map has it: "What does procurement need before approving a SaaS pilot?" 880 searches a month, priority High, in the Buying a pilot cluster. No page answers it yet. Create a brief from it?
   ```

3. When nothing is that close, say exactly: `Nothing on your map matches. I can check demand for it with Add Questions; it takes a few minutes and adds the questions it finds for your review. Start it?` On yes, hand over to the `strategy` skill's Add Questions steps.
4. On yes to the brief: `add_questions_to_basket`, then `send_basket_to_production`. The person's yes covers both writes. Each brief in the answer carries a run handle for its outline; follow it (`growthx` skill). A handle that answers `outcome: "outline_not_started"` is over: say "The outline didn't start. Open the brief in GrowthX to start it." with its `app_url`, and stop polling.
5. Check the brief out (below) once the outline is saved.

## Rewrite a page

For an existing page the person wants rewritten or refreshed ("rewrite /pricing", "this page is out of date"):

1. Read the page first when the person hasn't said what to change: `show_page` for its question and keyword, `list_page_targets` for the questions it's meant to answer, `show_page_performance` for how it's doing. Say what you found in two or three lines.
2. `create_page_rewrite_brief` with `page_id` (the path is enough, "/pricing"). Pass `carry_outline: true` when the person wants to keep the page's structure. It answers a preview; confirm when the person asked for the rewrite. A page can have more than one rewrite running.
3. The rewrite is a brief like any other: `show_page_brief` says its stage, and the stages below apply. The draft keeps the live page's internal links; GrowthX flags any it drops.
4. Publishing the rewrite updates the live page: the publish preview names the URL, and publishing live needs the person's yes.

## The working folder

Where you can run commands on the person's files (Claude Code, Codex), a brief checks out as a folder:

```
<brief-slug>/
  article.md                  checked in to GrowthX after every edit
  brief.md                    title, keyword, intent, direction, outline, coverage
  research/                   00-drafting.md (the research report), then one file per follow-up
  context/                    company-overview.md, product-features.md, competitors.md, personas/
  writing/                    guidelines.md, trusted-facts.md, voice-samples.md
  .growthx/state.json         record, hash and base per file, upload link, last check-in
```

`context/` and `writing/` are what GrowthX drafts from, so read them before writing. Edits to them stay local: Context changes go through the `context` skill, a correction that should last through the `teach` skill.

### Check out

Scripts: `${CLAUDE_SKILL_DIR}` is this skill's folder, the one that holds this SKILL.md and `scripts/`. Claude Code fills it in; elsewhere, put that folder's path in its place.

1. Call `check_out_page_brief` with `page_brief_id`. Add `add: ["persona:<id>", "competitor:<id>", "context:ecosystem_map", "context:ideal_customer_profile"]` for files the work needs beyond the default ten.
2. Save the tool's whole JSON result, unchanged, to `<brief-slug>/.growthx/checkout.json` (create the folder; use the result's `folder` when it has one).
3. Run `node ${CLAUDE_SKILL_DIR}/scripts/growthx-pull.mjs <brief-slug> --tool check_out_page_brief --record-id <page_brief_id>` from the folder that holds `<brief-slug>/`.
4. Tell the person what's there and what the open step is, ending with "Open it in GrowthX: <app_url>".

The script downloads each file it doesn't already hold at that hash and keeps any `article.md` with edits not checked in. Check out after a long run (outline, draft, rewrite) finishes, not before it starts, so the links are minted when editing begins. Pull again at the start of a session; only what changed in GrowthX is replaced.

Links last 8 hours. Network access to os.growthx.ai is required; when the pull script says it can't reach GrowthX, tell the person the setting it names, and work through the MCP reads instead (below).

### Check in

- At the start of each turn, run `node ${CLAUDE_SKILL_DIR}/scripts/growthx-checkin.mjs <brief-slug>`. It compares each editable file with the hash GrowthX last accepted and checks in what the person changed by hand.
- After every edit or write to `article.md`: in Claude Code, the plugin's hook checks it in and reports the result as additional context, for example `Checked in: 1 section changed ("Why pilots stall").` Everywhere else there is no hook, so run the check-in script yourself after each edit. In Claude Code, run it yourself when no hook result appears after an edit.
- Before a publish preview, run the check-in, so the published text is the folder's text.

What the check-in script's exit code means, and what to do:

| Exit | Meaning                                                                                          | Do                                                                                                                                                                                                                                                                                           |
| ---- | ------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0    | Checked in, or nothing to check in                                                               | Relay the response line when there is one. A merged answer rewrote `article.md`: read it again before the next edit.                                                                                                                                                                         |
| 10   | The upload link expired; `.growthx/renew.json` names the tool, record and base                   | Renew without asking the person: call the tool it names with the record id and `base_version_id` set to its `base_version`, save the whole result to `.growthx/checkout.json`, run the pull script with `--renew`, then the check-in again. The script's message spells out the exact calls. |
| 11   | GrowthX kept sections changed there since the base, while `article.md` changed during the upload | Open `.growthx/merged/article.md`, carry the GrowthX sections the response names into `article.md`, keep the person's newer text, delete the merged copy, then check in again.                                                                                                               |
| 12   | The renewed link expired too                                                                     | Tell the person: "This upload link has expired. Check the brief out again with check_out_page_brief; article.md in your folder is kept."                                                                                                                                                     |
| 1    | GrowthX refused it or couldn't be reached                                                        | Say what the message says. `document_locked`: someone is editing the article in GrowthX; ask before taking over. Unreachable: check in on the next turn.                                                                                                                                     |

When a check-in reports a section that "had changed in GrowthX since your last pull", say which one and that its earlier text is saved as the version "Replaced by Claude". When it reports formatting removed, say which section lost what; the other sections keep their formatting.

### Without the folder

Where you can't run commands on the person's files, or without network access, work through the MCP reads and writes: `show_page_brief`, `show_page_brief_research` (read the research report in parts), `show_document` for the article's section map or one section, and `edit_document` to change a passage (preview, then `confirm: true`).

## The stages

**Outline and coverage.** `generate_page_brief_outline` starts the outline (a run handle). `run_page_brief_coverage_analysis` scores how much of the brief's questions the outline covers; `show_page_brief_coverage` reads the result; `auto_improve_page_brief_coverage` raises it. Pull again when a run finishes, or read the outline with `show_page_brief` (`include: outline`).

**Draft.** Before writing, read `writing/guidelines.md` (the Voice Brief and the sections of the Learned Rules you are writing), `writing/trusted-facts.md` and `research/`. `generate_page_brief_article` writes the draft in GrowthX (about an hour; a run handle); check out or pull again when it's done. To write the draft yourself, write `article.md` and let it check in.

**Iterate.** The person edits `article.md` in code mode or comments on its lines, and tells you what to change. Edit the file; the hook checks it in, and the open GrowthX editor reloads with the change. Name the section you changed and where its source is (a file in `research/`).

**Review notes.** `list_page_brief_reviews` and `show_page_brief_review` read a reviewer's notes on the draft. Answer each note in the text, leave your own notes where a reviewer would with `create_page_brief_annotation`, and finish with `complete_page_brief_review` when the person agrees.

**Back a claim (follow-up research).** First search `research/` for the claim. When it needs more, call `add_page_brief_research` with one question and a depth (`fast` takes about 10 minutes). It answers:

```
Follow-up research started for "How to price a SaaS pilot". Run 9c1a…: running.
Fast research takes about 10 minutes. Check again in 60 seconds with show_toolbox_run.
When it's done, it's listed with the brief's research and the next rewrite uses it.
```

Follow the handle with `show_toolbox_run`. When it's done, pull again: the follow-up arrives as `research/NN-<slug>.md`. Change the claim, cite the new sources, and say that the next rewrite uses the research too. `show_page_brief_research` lists the brief's research report and follow-ups.

**Check against the Learned Rules.** Hand over to the `check` skill with the brief's id; fix what it finds in `article.md`.

**Figures and cover.** `run_toolbox_figure` makes a chart from data and sources in the workspace's figure style; it returns the image's public URL, which you place in `article.md` as Markdown. To pick between several figure options, send the person to the figure chooser in GrowthX instead. For the cover: `generate_page_brief_cover_images`, `list_page_brief_cover_images`, `pick_page_brief_cover_image`.

**Meta tags.** `update_page_brief` with the meta title, meta description and slug. Say each one's length.

**Publish.** Check `article.md` in first. `publish_page_brief_to_cms` answers a preview: show the title, the URL and whether it goes live. Publishing live is risky: ask "Publish it live?" and confirm only on the person's yes in this conversation. A draft push to the CMS isn't risky and doesn't ask. The publish returns a handle read with `list_page_brief_cms_publications`; when it's done, report "The publish request finished. GrowthX shows this page as <state>, last published <published_at>." with the published URL, and send the person to the publish screen when the state isn't what they expected.

## The voice

To change how the writing sounds, give the person `voice_brief_app_url`; never rewrite the Voice Brief for a client. Say:

```
The Voice Brief is edited in GrowthX, where it's scored as you edit.
Open it here: <app_url>
Once you've saved it, I'll pull writing/guidelines.md again and redo this draft.
```

## After a run of edits

When the person has corrected the writing several times in a session, hand over to the `teach` skill, which asks which corrections should hold beyond this article.
