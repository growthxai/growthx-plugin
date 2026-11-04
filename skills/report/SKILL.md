---
name: report
description: Creates, reads, updates and shares the reports GrowthX generates (Progress Report, AI Engine Visibility, Competitive Landscape, Content Audit, SEO Overview and the rest). Use when the person asks "create a Progress Report for October", "what does the SEO Overview say", "show me the competitive landscape report", "update the report's period", "regenerate the report", "share the report", "what reports do we have".
---

# Report: the reports GrowthX generates

Read the `growthx` skill's rules first.

## Today

- What exists: `list_reports`; which kinds can be made: `list_report_types`.
- Create: `create_report` with the workspace, the report type and the period (`period_start_date` and its end). It answers a preview; confirm when the person asked for the report. Reports take minutes to generate: say so, link the report, and read it when it's ready.
- Read: `show_report` (a `version` reads an earlier one). Summarize the sections the person asked about; quote numbers as the report gives them, with its period.
- Update: `update_report` (title, period, cover). Regenerate: `regenerate_report`, where this connection lists it.
- Delete: `delete_report` is risky; preview, then confirm only on the person's yes in this conversation.
- Share: give the person the report's `app_url`; sharing settings live on the report in GrowthX.

## What today's reads can't answer

A Progress Report scoped to GrowthX's own work ("what did GrowthX change") isn't available here yet: say so and offer the report in GrowthX, or answer from the `analyze` skill's reads. If `regenerate_report` isn't in your tool list, send the person to the report's screen to regenerate it.

## Arriving with the analysis phase

When they appear in your tool list:

- `create_report` takes `scope_kind: growthos_pages` for "what did GrowthX change".
- `show_report` reads one section at a time; read the section map first, then the sections the question needs.
- `create_report` and `regenerate_report` return a run handle; follow it (`growthx` skill) and read the report when it says `done: true`.
- Regeneration opens to clients.

End every answer about a report with its link: "Open it in GrowthX: <app_url>".
