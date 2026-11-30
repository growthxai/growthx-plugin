---
name: insights-create-report
description: Creates, reads, updates and shares GrowthX reports (Progress Report, SEO Overview, AEO Overview and more). Use for "create a Progress Report for October", "what does the SEO Overview say".
---

# Create a report: the reports GrowthX generates

Read the `growthx` skill's rules first.

## Reads and writes

- What exists: `list_reports`; which kinds can be made: `list_report_types`.
- Create: `create_report` with the workspace, the report type, the website (`website_id`, from `list_workspace_websites`) and the period (`period_start_date` and its end). It answers a preview; confirm when the person asked for the report. For "what did GrowthX change", create a Progress Report with `scope_kind: growthx_pages` (only the pages GrowthX created or rewrote); `scope_kind: watch_list` with a `watch_list_id` (from `list_watch_lists`) scopes it to one watch list. It returns a run handle: follow it (`growthx` skill) and read the report when it says `done: true`. Reports take minutes to generate: say so and link the report.
- Which kind: the SEO Overview for search, the AEO Overview for how AI engines name the company in each Category. A Progress Report carries an AI engines section beside Traffic and Search.
- Read: `show_report` answers a section index first (a `version` reads an earlier one). Read the sections the question needs with `section`, one at a time; don't pull the whole report. Quote numbers as the report gives them, with its period.
- Update: `update_report` (title, period, watch list, weekly recurrence).
- Regenerate: send the person to the report's screen in GrowthX.
- Delete: `delete_report` is risky; preview, then confirm only on the person's yes in this conversation.
- Share: give the person the report's `app_url`; sharing settings live on the report in GrowthX.

For what the pages did over a window without a report, answer from the `insights-analyze-performance` skill's reads; for AI engines without a report, from the `insights-analyze-ai-engines` skill's.

End every answer about a report with its link: "Open it in GrowthX: <app_url>".
