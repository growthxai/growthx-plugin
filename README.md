# GrowthX plugin for Claude

Skills and a check-in hook for the GrowthX connector: one skill per job of a content program, so Claude knows the order to call GrowthX's tools in. Product logic stays in GrowthX; the skills sequence its tools.

## Install

The plugin for Claude, Codex and ChatGPT lives in `plugin/`: the root `.claude-plugin/marketplace.json` lists it, and Codex and ChatGPT read that file too. Each person signs in to GrowthX with their own account.

Requirements:

- Network access to `os.growthx.ai` from the environment the agent runs in. In Claude Code on the web, allow it in the environment's network access setting; in the Claude app, the organization's code execution network setting must allow it. Without it, the skills fall back to the MCP reads and `edit_document`.
- Node 18 or later on the path, for the check-out and check-in scripts and the hook.

### Claude Code

```
/plugin marketplace add growthxai/growthx-plugin
/plugin install growthx@growthx
```

The plugin declares the GrowthX connector (`https://os.growthx.ai/mcp`) in `plugin/.mcp.json`. Sign in from `/mcp`.

### Claude organization

An Owner syncs this repo under Organization settings > Plugins & skills with default access "Installed by default", and adds the GrowthX connector separately. Installing the plugin doesn't add or sign in the connector in the Claude app.

### Codex CLI and the ChatGPT desktop app

```
codex plugin marketplace add growthxai/growthx-plugin
codex plugin add growthx@growthx
codex mcp login growthx
```

Or, after adding the marketplace, open `/plugins` in the Codex CLI, or the Plugins Directory in the ChatGPT desktop app (restart it first), pick the GrowthX marketplace and install. Sign in to GrowthX when asked.

Codex has no check-in hook for this plugin: its edits don't name the file they changed, so the `page-creation-write-article` skill runs the check-in script itself once its edits to `article.md` for the turn are done. Codex lists the plugin's hook for review; trusting it or not changes nothing.

### ChatGPT workspace

1. A workspace admin opens Admin > Plugins > Add > Import marketplace.
2. Source: `https://github.com/growthxai/growthx-plugin`. Path: empty. Branch: `main`, so later merges sync.
3. Authorize GitHub with an account that can read this repo, then review Import results.
4. Open the GrowthX plugin, set its installation policy (Available or Installed) per role, and enable the apps it needs.

Members install it from Plugins and sign in to GrowthX. ChatGPT marks the plugin "Desktop only" because it declares an MCP server: it runs in the ChatGPT desktop app and Codex, not ChatGPT on the web. The marketplace syncs daily; Admin > Plugins > Marketplaces > Sync now pulls a change sooner.

## Build for the OpenAI directory

```
bin/package            # builds dist/ and warns on what a release would refuse
bin/release --dry-run  # the release build and every check, with no tag or release
bin/release            # tags v<version> and publishes a GitHub release with the ZIP
```

A release comes from a clean `main` at `origin/main` and needs a version that has no tag yet: bump `version` in `plugin/.claude-plugin/plugin.json` first. Claude Code offers an installed plugin an update only when that version changes. The GitHub release holds the ZIP submitted to OpenAI (`growthx-openai-<version>.zip`), so each submission traces to its commit. Claude org sync and ChatGPT workspace import read the branch, not releases.

Output: `dist/openai/growthx/` in the portable Agent Plugins layout (root `plugin.json` and `mcp.json`, `skills/`, `assets/`) and `dist/growthx-openai.zip` for the submission portal. The package leaves out `hooks/` (the OpenAI directory refuses plugins with lifecycle hooks) and the Claude manifests. It needs the `zip` command; `bin/package --no-zip` skips the ZIP.

Sources:

- `plugin/.claude-plugin/plugin.json`: name, version, author, homepage, repository, license, keywords. Claude's plugin format has no listing-URL keys, so the website, support, privacy and terms URLs live in `openai.json`; give them on Claude's directory submission form.
- `plugin/.mcp.json`: the server URL. The package declares it as `streamable-http` with OAuth through dynamic client registration.
- `plugin/openai.json`: what only OpenAI reads: the package description, and `interface` (display name, subtitle, long description, category, starter prompts, brand color, icons, listing URLs). A value starting with `TODO` is left out with a warning.
- `plugin/assets/`: `icon.png` and its source `icon.svg` (the X of the GrowthX wordmark, white on #080A0D) are the listing and composer icon, and Claude's directory icon. The full wordmarks sit beside them.

The build checks the documented limits: kebab-case name, display name and subtitle at most 30 characters, at most three starter prompts of 128 characters, square icons of 48 to 4096 px, brand color contrast, HTTPS listing URLs, name and description in every skill, file sizes, and strings that look like credentials. Errors fail the build; `bin/release` fails on warnings too (a TODO, a missing icon or license).

Before submitting, these pages must answer 200 on HTTPS: https://growthx.ai (website), https://growthx.ai/support (support, not live yet: create it before submission, with support@growthx.ai on it), https://growthx.ai/legal/privacy-policy and https://growthx.ai/legal/terms-of-service. The build checks that each is HTTPS, not that it answers.

## Skills

| Skill | Job |
| --- | --- |
| `growthx` | Routes a request to its job; workspace, links back, run handles, risky previews, error codes |
| `page-creation-start-brief` | The briefs to work on, and an idea turned into a brief after a demand check |
| `page-creation-write-article` | A brief through its stages on its working folder: outline, draft, iterate, notes, follow-up research, figures, meta tags, publish |
| `pages-portfolio-rewrite-page` | A rewrite of a live page, started as a new brief |
| `writing-check-draft` | The check of a draft against the workspace's Learned Rules (`run_toolbox_writing_check`) |
| `toolbox-run-tool` | The other Toolbox tools on a piece outside a brief: research, a chart, a cover, a copy edit |
| `writing-teach-rules` | Corrections that should become Learned Rules, and what they became |
| `context-update-documents` | Foundation documents, personas, competitors |
| `strategy-plan-content` | The map, the queue, clusters, taxonomy, the send to production |
| `insights-analyze-performance` | Search Console, Analytics, AI traffic and visibility, pages, health, cannibalization |
| `insights-create-report` | List, create, read, update and share reports |

Skill names follow `<area>-<verb>-<object>`, where the area is the GrowthX product area the skill acts on.

Each skill's description carries the asks that start it, so people ask in their own words; `/growthx:page-creation-write-article` and the others are shortcuts. A tool that isn't in a person's tool list isn't available to them; the skills say what to do instead.

## The working folder

`check_out_page_brief` returns a manifest of files (path, link and token, sha256, bytes) and an upload link and token for `article.md`. The `page-creation-write-article` skill saves that JSON to `<folder>/.growthx/checkout.json` and runs the pull script; the hook notes each edit to `article.md` and checks it in once when Claude's turn ends.

```
plugin/skills/page-creation-write-article/scripts/
  growthx-pull.mjs       download the manifest's files; --renew takes a renewed upload link only
  growthx-checkin.mjs    check editable files in; --confirm applies an upload that answered a preview
  growthx-hook.mjs       the PostToolUse and Stop hook in hooks/hooks.json
  lib/growthx-transfer.mjs
```

The scripts send a file token only to `https://os.growthx.ai`. Against a GrowthX running on your machine, set `GROWTHX_LOCAL=1` to allow `http://localhost` links.

What the scripts keep in the folder:

- `.growthx/state.json`: the record, the check-out tool, and per file its hash, size, the hash the manifest listed, its link and token, and for editable files the `base_version`, the upload link and token and the hash GrowthX last accepted. The upload link, its token and `base_version` are saved together after each check-in.
- `.growthx/.gitignore`: `*`, written when missing, so a folder checked out inside a git repository never commits its state.
- `.growthx/renew.json`: written on a 410, one entry per expired file under `files.<path>` (`record_type`, `record_id`, `path`, `base_version`, `tool`); a renewal removes only its own file's entry. The script holds no MCP credentials: the skill renews through that tool with `base_version_id: base_version`, runs the pull with `--renew`, and the check-in retries once. When the renewed link expires too, it stays with `renewal_failed: true`: check-ins exit 12 without uploading until the person checks the record out again and the skill renews the same way.
- `.growthx/merged/<path>`: written when a check-in answers `merged: true` while the file changed during the upload. Uploads of that file wait until the skill carries GrowthX's sections in and deletes the merged copy. When the file didn't change, the merged text replaces it in place.
- `.growthx/locks/`: one upload in flight per file. A save made during an upload waits for it, then uploads against the base it returned.

Check-in exit codes: 0 done or nothing to check in, 1 error (refused or unreachable), 10 link expired, 11 held on a merged copy, 12 the renewed link expired too, 13 preview only.

### What the scripts expect from GrowthX

Every file has one URL, `https://<host>/mcp/file`, and a token per file and purpose.

- Download: `GET` with `Authorization: Bearer <token>`.
- Upload: `PUT` with `Authorization: Bearer <upload_token>`, the file's raw Markdown as the body, `Content-Type: text/markdown`, at most 2 MB. `?confirm=true` is added on `--confirm`, after a preview.
- GrowthX never reads a token from the URL or its query, and the scripts never put one there.

Tokens are secrets. The scripts keep them in `.growthx/state.json` beside their URLs, send them only in the `Authorization` header, and never write one to a message, a recovery command, `renew.json` or a log.

Fields the scripts read:

- Every manifest entry (`check_out_document`, `check_out_page_brief`, `check_out_context` files, folder entries, `competitors.md`): `url`, `token`, `sha256`, `bytes`. An editable entry adds `upload_url`, `upload_token`, `base_version`, `content_hash` and `document_id`. `check_out_page_brief` also carries `upload_url` and `upload_token` at the top level, for `article.md`.
- A check-in answer, 200 with JSON: `text` (the check-in response), `upload_url`, `upload_token`, `base_version` and `content_hash` for the next upload; `preview: true` when nothing was applied. When GrowthX kept sections changed there: `merged: true` with `merged_url` and `merged_token`, and for a page brief also `article_url` and `article_token` (the same pair), fetched with a `GET` and that token. An applied answer without `upload_url`, `upload_token` and `base_version`, or `merged: true` without its link and token, exits 1 and keeps the previous link, token and base.
- `show_document` returns `download_url` and `download_token`, fetched the same way.

Errors, with bodies `{ "error": { "code", "message" } }`:

- 401 `token_required`: the request had no Bearer header. The saved check-out result lost its tokens; the scripts say so and keep the file.
- `GET` with an invalid, expired or wrong-purpose token, or after access was removed: 404 with an empty body. The pull reports the file and keeps the check-out result for a retry. `article.md` must match its manifest hash exactly; other files render live and may differ.
- `PUT` with an invalid, expired or wrong-purpose token: 410 `link_expired`, also when the base version was rewritten since the token was minted. It starts the renewal.
- 429 `rate_limited` with `Retry-After: 60`: not retried. A pull stops and keeps the check-out result, a check-in keeps the file pending, and both say how many seconds to wait.
- 409 `document_changed` (with `content_hash`) is retried with the same upload up to three times; 403 `permission_denied`, 409 `owner_busy` and `document_locked`, 413 `payload_too_large` and 422 `markdown_parse_failed` report their code.

## Tests

```
bin/test
```

Runs `test/growthx-transfer.test.mjs` against a stub GrowthX server: pull, check-in, one upload in flight per file with and without drift, merged answers, the 410 handoff and its renewal, previews, and the hook. `test/package.test.mjs` covers the OpenAI build: the generated manifests, what it leaves out, and the checks that fail it. No dependencies to install.
