---
name: growthx
description: Routes a GrowthX request to its job and holds the rules every GrowthX call follows. Use when GrowthX comes up with no job named, for "which workspace" or "what is running", and before the first call.
---

# GrowthX

GrowthX runs a company's content program: the strategy map, briefs and articles, the Context that steers writing, and the site's results. The GrowthX connector's tools reach it; this plugin's skills say in what order to call them. Product logic stays in GrowthX: never work around a refusal by rebuilding what a tool does.

## Route the request to its job

| The person wants to | Skill | Starts with |
| --- | --- | --- |
| Find the work or start from an idea: "show me the briefs I should work on", "I have an idea for a topic", "is there demand for this" | `page-creation-start-brief` | `list_page_briefs`, `list_questions` with `like` |
| Work a brief to a published article: "open the brief on pilot pricing", "can I read the draft here", "show me the article", "write the draft", "let me edit it", "address the comments on the draft", "add sources", "add more detail", "add a chart", "publish it" | `page-creation-write-article` | `pull_page_brief`, `show_page_brief` |
| Rewrite a live page: "rewrite /pricing", "refresh this page" | `pages-portfolio-rewrite-page` | `show_page`, `create_page_rewrite_brief` |
| Check a draft against the Learned Rules: "check this against our rules", "does this sound like us" | `writing-check-draft` | `run_toolbox_writing_check` |
| Use the Toolbox outside a brief: "research this for my newsletter", "make a chart of this", "copy edit this post" | `toolbox-run-tool` | `run_toolbox_deep_research`, `run_toolbox_figure` |
| Make a style preference how we write: "we don't like X", "don't do X in our articles", "stop name-dropping", "always/never …", "remember this for next time", or after a run of edits | `writing-teach-rules` | `write_writing_rule`, `submit_writing_corrections` |
| Keep the Context current: "update our ICP", "review our personas", "any new competitors?" | `context-update-documents` | `show_context_*` |
| Plan the strategy: "what should we write next", "which clusters are we weak in", "who beats us on pricing questions" | `strategy-plan-content` | `list_opportunity_queue`, `list_questions` |
| Analyze performance: "what did our blog do last month", "which pages lost clicks", "how much traffic does ChatGPT send us" | `insights-analyze-performance` | `list_pages`, `show_gsc_site_traffic` |
| See how AI engines treat the company: "how is our AI visibility", "do ChatGPT and Perplexity recommend us", "what do AI engines cite", "how do they rate us" | `insights-analyze-ai-engines` | `list_insights_categories` |
| Compare with one competitor: "how do we compare to Acme", "where does Acme outrank us", "do AI engines name Acme over us" | `insights-compare-competitors` | `list_context_competitors`, `list_keyword_gap` |
| Report: "create a Progress Report", "what does the SEO Overview say", "share the report" | `insights-create-report` | `list_reports`, `create_report` |

`/growthx:page-creation-write-article` and the other commands are shortcuts. People ask in their own words; match the words to the table.

## Rules for every GrowthX call

**Workspace.** Each person can reach one or more client workspaces. Call `list_workspaces` once per session when the workspace isn't obvious, and ask which one when the request could mean several. Never mix two clients' data in one answer.

**Link back.** Reads and writes return `app_url`. End an answer about a record with "Open it in GrowthX: <app_url>", so the person can see it where the team works.

**Run handles.** A tool that starts work (an outline, a draft, research, a check, a report, a publish) returns `run: { id, status, read_with, read_arguments, poll_after_seconds, app_url }`. `status` is `queued`, `running` or `done`. Following it is your work, not the person's: tell them what started, then call `read_with` with `read_arguments` exactly as given after `poll_after_seconds`, until its answer says `done: true`. Long runs (a draft takes about an hour) don't need you to wait in a loop: say when to check back and read it then. The person never needs the run id, the tool you poll with or the run's `app_url`: link the record the run works on (the brief, the report), and give the run's link only when they ask to watch it.

Frame for a handle:

```
GrowthX is writing the outline. I'll bring it in when it's done.
Open the brief in GrowthX: <the brief's app_url>
```

**Style corrections go to Learned Rules first.** When the person corrects how something is written, fix the draft, then send the corrections that hold beyond this piece to GrowthX (`writing-teach-rules`). GrowthX decides whether each is a rule, the voice or neither, words it, scopes it and merges it with the rules already there; you don't. Learned Rules apply across templates and are what `writing-check-draft` checks. Changing a template is rare and usually about structure (its sections, their order, the questions the piece answers); style goes there when it belongs to that one article type. Setting a template's `post_processing_instructions` replaces the workspace's default post-processing, so show the person the default it replaces (`effective_post_processing_instructions` from `show_content_template`) and ask first.

**Previews and risky actions.** A write tool answers a preview first and applies with `confirm: true`. Four kinds of action are risky: a tool that can take one lists those kinds in its `_meta["ai.growthx/risky"]`, and its preview says when this call is one. The kinds: publishing live, unpublishing or changing a live page's slug; deleting or archiving records; changing what steers every article (foundation documents, the Writing Profile and its Learned Rules); bulk changes of more than about 10 records. A preview that says the call is risky needs the person's yes in this conversation before confirm: true, even when they asked for the outcome earlier. A preview without it can be confirmed when the person asked for that outcome. Risky means the person says yes to the preview; it doesn't make a Learned Rule a last resort.

**Errors.** Tool errors carry a `code`. Branch on it, don't retry blindly: `not_found` (wrong id or no access), `permission_denied` (tell the person they can't do this here and to ask their GrowthX team; name no role or person), `document_locked` (someone is editing; ask before `force_lock_takeover: true`), `document_changed` (read again, then retry), `rulebook_not_law` (the workspace has no Learned Rules yet), `link_expired` (renew through the pull tool; the `page-creation-write-article` skill says how).

**Working folders.** Where you can run commands on the person's files (Claude Code, Codex), a record you work on is pulled as a folder of files (a brief, or the Context). Read with your file tools, search with grep, edit in place; `.growthx/state.json` tracks each file's hash, base and upload link. `state.json` and `pull.json` carry the links' tokens: never show either file or a token to the person, and never commit `.growthx/`. The `page-creation-write-article` skill holds the folder rules.

**The article lives in one place.** Where you can run commands on the person's files, a brief's article, a rewrite's draft included, is read and edited only in its pulled `<brief-slug>/article.md`. `show_page_brief` and `show_document` give text to quote in a reply, never text to save as a file: a file made that way never pushes back.

**Names.** The product is GrowthX. Article review comments are "notes". Research Claude adds to a brief is "follow-up research"; the drafting run's research is the "research report".

## When a tool is missing

If a tool a skill names isn't in your tool list, it isn't available on this connection: use the route the skill gives for today, or hand the person the GrowthX screen (`app_url`). Never invent a tool name.
