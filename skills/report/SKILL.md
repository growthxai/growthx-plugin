---
name: report
description: Creates, reads, updates and shares the reports GrowthX generates (Progress Report, AI Engine Visibility, Competitive Landscape, Content Audit, SEO Overview and the rest). Use when the person asks "create a Progress Report for October", "what does the SEO Overview say", "show me the competitive landscape report", "update the report's period", "regenerate the report", "share the report", "what reports do we have".
---

# Report: the reports GrowthX generates

Read the `growthx` skill's rules first.

## Reads and writes

- What exists: `list_reports`; which kinds can be made: `list_report_types`.
- Create: `create_report` with the workspace, the report type and the period (`period_start_date` and its end). It answers a preview; confirm when the person asked for the report. For "what did GrowthX change", create a Progress Report with `scope_kind: growthos_pages` (only the pages GrowthX created or rewrote); `analysis_zone` with an `analysis_zone_id` scopes it to one zone. It returns a run handle: follow it (`growthx` skill) and read the report when it says `done: true`. Reports take minutes to generate: say so and link the report.
- Read: `show_report` answers a section index first (a `version` reads an earlier one). Read the sections the question needs with `section`, one at a time; don't pull the whole report. Quote numbers as the report gives them, with its period.
- Update: `update_report` (title, period, cover).
- Regenerate: when `regenerate_report` is available, call it with the report id and a `comment` saying what to change (`section_index` for one section); it answers a preview, then a run handle. Otherwise send the person to the report's screen in GrowthX.
- Delete: `delete_report` is risky; preview, then confirm only on the person's yes in this conversation.
- Share: give the person the report's `app_url`; sharing settings live on the report in GrowthX.

For what the pages did over a window without a report, answer from the `analyze` skill's reads.

End every answer about a report with its link: "Open it in GrowthX: <app_url>".
