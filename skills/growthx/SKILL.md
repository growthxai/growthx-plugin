---
name: growthx
description: Routes a GrowthX request to its job and holds the rules every GrowthX tool call follows (workspace, links back to GrowthX, run handles, risky actions, error codes). Use whenever the person mentions GrowthX or their content program without naming a job, or asks "what can GrowthX do here", "which workspace", "what's running", "is my draft done yet", and before the first GrowthX tool call of a session.
---

# GrowthX

GrowthX runs a company's content program: the strategy map, briefs and articles, the Context that steers writing, and the site's results. The GrowthX connector's tools reach it; this plugin's skills say in what order to call them. Product logic stays in GrowthX: never work around a refusal by rebuilding what a tool does.

## Route the request to its job

| The person wants to                                                                                                                                                               | Skill      | Starts with                                      |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- | ------------------------------------------------ |
| Work on a brief or an article: "show me the briefs I should work on", "I have an idea for a topic", "is there demand for this", "address the comments on the draft", "rewrite /pricing", "publish it" | `write`    | `list_page_briefs`, `list_questions` with `like`, `create_page_rewrite_brief` |
| Check a draft against the Learned Rules: "check this against our rules", "does this sound like us"                                                                              | `check`    | `run_toolbox_writing_check`                      |
| Turn corrections into rules: "remember this for next time", or after a run of edits                                                                                               | `teach`    | `submit_writing_corrections`                     |
| Keep the Context current: "update our ICP", "review our personas", "any new competitors?"                                                               | `context`  | `show_context_*`                                 |
| Plan the strategy: "what should we write next", "which clusters are we weak in", "who beats us on pricing questions"                                                              | `strategy` | `list_opportunity_queue`, `list_questions`       |
| Analyze performance: "what did our blog do last month", "which pages lost clicks", "how is our AI visibility"                                                                     | `analyze`  | `list_pages`, `show_gsc_site_traffic`            |
| Report: "create a Progress Report", "what does the SEO Overview say", "share the report"                                                                                          | `report`   | `list_reports`, `create_report`                  |

`/growthx:write` and the other commands are shortcuts. People ask in their own words; match the words to the table.

## Rules for every GrowthX call

**Workspace.** Each person can reach one or more client workspaces. Call `list_workspaces` once per session when the workspace isn't obvious, and ask which one when the request could mean several. Never mix two clients' data in one answer.

**Link back.** Reads and writes return `app_url`. End an answer about a record with "Open it in GrowthX: <app_url>", so the person can see it where the team works.

**Run handles.** A tool that starts work (an outline, a draft, research, a check, a report, a publish) returns `run: { id, status, read_with, read_arguments, poll_after_seconds, app_url }`. `status` is `queued`, `running` or `done`. Tell the person what started and where to watch it, then call `read_with` with `read_arguments` exactly as given after `poll_after_seconds`, until its answer says `done: true`. Long runs (a draft takes about an hour) don't need you to wait in a loop: say when to check back and read it then.

Frame for a handle:

```
Outline started in GrowthX. Run 7f3c…: running.
Watch it in GrowthX: <app_url>
Check again in 30 seconds with show_agent_run.
When it's done, pull the brief again or read the outline with show_page_brief (include: outline).
```

**Previews and risky actions.** A write tool answers a preview first and applies with `confirm: true`. Four kinds of action are risky: a tool that can take one lists those kinds in its `_meta["growthx/risky"]`, and its preview says when this call is one. The kinds: publishing live, unpublishing or changing a live page's slug; deleting or archiving records; changing what steers every article (foundation documents, the Writing Profile and its Learned Rules); bulk changes of more than about 10 records. A preview that says the call is risky needs the person's yes in this conversation before confirm: true, even when they asked for the outcome earlier. A preview without it can be confirmed when the person asked for that outcome.

**Errors.** Tool errors carry a `code`. Branch on it, don't retry blindly: `not_found` (wrong id or no access), `permission_denied` (this role can't; say who can), `document_locked` (someone is editing; ask before `force_lock_takeover: true`), `document_changed` (read again, then retry), `rulebook_not_law` (the workspace has no Learned Rules yet), `link_expired` (renew through the check-out tool; the write skill says how).

**Working folders.** Where you can run commands on the person's files (Claude Code, Codex), a record you work on checks out as a folder of files (a brief, or the Context). Read with your file tools, search with grep, edit in place; `.growthx/state.json` tracks each file's hash, base and upload link. The `write` skill holds the folder rules.

**Names.** The product is GrowthX. Article review comments are "notes". Research Claude adds to a brief is "follow-up research"; the drafting run's research is the "research report".

## When a tool is missing

If a tool a skill names isn't in your tool list, it isn't available on this connection: use the route the skill gives for today, or hand the person the GrowthX screen (`app_url`). Never invent a tool name.
