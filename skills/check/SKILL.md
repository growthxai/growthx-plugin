---
name: check
description: Checks a draft against the workspace's Learned Rules in GrowthX and fixes what it finds. Use when the person asks to check writing against their rules or voice: "check this against our rules", "does this sound like us", "run the rule check", "draft a LinkedIn post in our voice, then check it", and before handing over any draft written outside a brief.
---

# Check: the rule check on a draft

Read the `growthx` skill's rules first. The check reports where a piece breaks the Learned Rules and never rewrites it; fixing is your job.

## Before writing

- In a brief folder, read `writing/guidelines.md`: the Voice Brief, then the sections of the Learned Rules you are writing.
- Outside a brief, read the guidelines through `show_context_writing_guidelines` with `detail: "index"` (the Voice Brief and each section with its rule count), then `section:` for the sections the piece needs. A workspace without Learned Rules yet answers `rulebook_not_law` to both: read it without `detail` or `section` for its writing guidance.

## Run the check

1. Call `run_toolbox_writing_check` with the workspace and either `text` (the draft) or `page_brief_id` (the brief's current article). Pass `genre` or `content_template_id` when the piece has one, so the rules scoped to it apply. If it answers a preview, call it again with `confirm: true`: a check isn't on the risk list.
2. It answers with a run handle:

   ```
   Checking against 48 rules. Check again in 20 seconds with show_toolbox_run.
   ```

3. Follow the handle with `show_toolbox_run` until it's done. The report reads:

   ```
   3 findings, 45 rules passed, 0 not evaluated.
   Openings · Never open with a question · "Ever wondered why pilots…" · paragraph 1
   Claims and evidence · Name the source for every number · "73% of pilots" · paragraph 3
   Style · No intensifiers · "really", "genuinely" · paragraphs 2, 4
   ```

4. Fix each finding in the draft (in a brief, edit `article.md`; the hook checks it in). Tell the person what you fixed, one line per finding: the rule in quotes, its section, the quote.

A report that reads "The rule check couldn't finish: <reason>. Nothing was checked; run it again." checked nothing: say so and run it again once.

On a workspace without Learned Rules yet (error code `rulebook_not_law`), say exactly:

```
This workspace hasn't switched to the rule book yet, so there are no Learned Rules to check against.
Use show_context_writing_guidelines for its writing guidance.
```

## The other Toolbox tools

A draft outside a brief (a newsletter, a post) can use the rest of the Toolbox, each answering with the same run handle read by `show_toolbox_run`: `run_toolbox_deep_research` for sourced research, `run_toolbox_figure` for a chart in the workspace's figure style, `run_toolbox_cover_image` for a cover, `run_toolbox_copy_editor` for a copy edit. An image tool returns a public URL to place in Markdown as it is. `list_toolbox_runs` finds earlier runs.

A change to the voice itself goes to GrowthX: give the person `voice_brief_app_url` from the guidelines read, as the `write` skill says.
