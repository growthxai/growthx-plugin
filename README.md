# GrowthX plugin for Claude

Skills and a check-in hook for the GrowthX connector: one skill per job of a content program, so Claude knows the order to call GrowthX's tools in. Product logic stays in GrowthX; the skills sequence its tools.

## Install

In Claude Code:

```
/plugin marketplace add growthxai/growthx-plugin
/plugin install growthx@growthx
```

The plugin declares the GrowthX connector (`https://os.growthx.ai/mcp`) in `.mcp.json`. Sign in from `/mcp`; each person connects their own GrowthX account.

For GrowthX's Claude organization, an Owner syncs this private repo under Organization settings > Plugins & skills with default access "Installed by default", and adds the GrowthX connector separately. Installing the plugin doesn't add or sign in the connector in the Claude app.

Requirements:

- Network access to `os.growthx.ai` from the environment Claude runs in. In Claude Code on the web, allow it in the environment's network access setting; in the Claude app, the organization's code execution network setting must allow it. Without it, the skills fall back to the MCP reads and `edit_document`.
- Node 18 or later on the path, for the check-out and check-in scripts and the hook.

## Skills

| Skill      | Job                                                                                                                                              | Ships with                                                     |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------- |
| `growthx`  | Routes a request to its job; workspace, links back, run handles, risky previews, error codes                                                     | Phase 1                                                        |
| `write`    | A brief through its stages on its working folder: idea to brief, outline, draft, iterate, notes, follow-up research, figures, meta tags, publish | Phase 1                                                        |
| `check`    | The rule check on a draft (`run_toolbox_writing_check`) and the other Toolbox tools                                                              | Phase 1                                                        |
| `teach`    | Corrections that should become rules, and what they became                                                                                       | Phase 1                                                        |
| `analyze`  | Search Console, Analytics, AI traffic and visibility, pages, health, cannibalization                                                             | Phase 1; new reads in phase 4                                  |
| `report`   | List, create, read, update and share reports                                                                                                     | Phase 1; scoped reports and section reads in phase 4           |
| `context`  | Foundation documents, personas, competitors, Knowledge (staff only)                                                                                          | Today's tools; section edits and the Context folder in phase 2 |
| `strategy` | The map, the queue, clusters, taxonomy, the send to production                                                                                   | Today's tools; views, filters and the cluster brief in phase 3 |

Each skill's description carries the asks that start it, so people ask in their own words; `/growthx:write` and the others are shortcuts. A skill that names a tool from a later phase says what to do until it ships.

## The working folder

`check_out_page_brief` returns a manifest of files (path, signed link, sha256, bytes) and an upload link for `article.md`. The `write` skill saves that JSON to `<folder>/.growthx/checkout.json` and runs the pull script; after every edit to `article.md` the hook runs the check-in script.

```
skills/write/scripts/
  growthx-pull.mjs       download the manifest's files; --renew takes a renewed upload link only
  growthx-checkin.mjs    check editable files in; --confirm applies an upload that answered a preview
  growthx-hook.mjs       the PostToolUse hook in hooks/hooks.json
  lib/growthx-transfer.mjs
```

What the scripts keep in the folder:

- `.growthx/state.json`: the record, the check-out tool, and per file its hash, size, the hash the manifest listed, and for editable files the `base_version`, the upload link and the hash GrowthX last accepted. The upload link and `base_version` are saved together after each check-in.
- `.growthx/renew.json`: written on a 410 (`record_type`, `record_id`, `path`, `base_version`, `tool`). The script holds no MCP credentials: the skill renews through that tool with `base_version_id: base_version`, runs the pull with `--renew`, and the check-in retries once.
- `.growthx/merged/<path>`: written when a check-in answers `merged: true` while the file changed during the upload. Uploads of that file wait until the skill carries GrowthX's sections in and deletes the merged copy. When the file didn't change, the merged text replaces it in place.
- `.growthx/locks/`: one upload in flight per file. A save made during an upload waits for it, then uploads against the base it returned.

Check-in exit codes: 0 done or nothing to check in, 1 error (refused or unreachable), 10 link expired, 11 held on a merged copy, 12 the renewed link expired too, 13 preview only.

### What the scripts expect from GrowthX

The upload is a `PUT` of the file's Markdown to its upload link (`?confirm=true` added on `--confirm`). The scripts read:

- 200 with JSON: `text` (the check-in response), `upload_url` and `base_version` for the next upload, `merged: true` with `merged_url` or `article_url` when GrowthX kept sections changed there, `preview: true` when nothing was applied.
- Errors as JSON `{ "error": { "code", "message" } }` (`{ "code", "message" }` also works): 409 `document_changed` is retried with the same upload up to three times; 410 `link_expired` starts the renewal; 403, 409, 413 and 422 report their code.
- Downloads: 200 with the file's bytes, 404 for an expired or revoked link. `article.md` must match its manifest hash exactly; other files render live and may differ.

## Tests

```
node --test
```

Runs `test/growthx-transfer.test.mjs` against a stub GrowthX server: pull, check-in, one upload in flight per file with and without drift, merged answers, the 410 handoff and its renewal, previews, and the hook. No dependencies to install.

## Related

The tools the skills call ship in Atlas on the branch `daniel/growthx-connector`; the plan is `docs/plans/growthx-connector/` there.
