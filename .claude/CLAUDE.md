# growthx-plugin

The GrowthX plugin for Claude, ChatGPT and Codex. `plugin/` is the Claude plugin (`.claude-plugin/plugin.json`, `.mcp.json`, `hooks/`, `skills/`, `assets/`, `openai.json`, `LICENSE`), and the root `.claude-plugin/marketplace.json` points at it; `bin/package` derives the OpenAI package for ChatGPT and Codex from it into `dist/`. Everything outside `plugin/` (`bin/`, `script/`, `test/`, CI, these rules) is for working on the plugin and never ships: claude.ai refuses a plugin with a top-level `bin/`. The README covers install, the build and the skills table.

## Skills

Naming: `<area>-<verb>-<object>`. The area is a GrowthX product area, as `docs/product/areas/` in the atlas repo names them: `page-creation`, `pages-portfolio`, `strategy`, `context`, `writing`, `insights`, `toolbox`, `ai-visibility`, `workspace-admin`. Never a lifecycle phase, never a client. `growthx` is the one exception: the shared rules every skill reads first.

One job per skill.

A skill sequences GrowthX's MCP tools; it never copies a GrowthX feature. When a tool refuses, the skill reports it rather than rebuilding what the tool does.

Writes: every write previews first and applies only on the person's yes. A risky preview needs that yes in this conversation, not one carried over from an earlier request.

### Client-readable

Clients read every skill, and the repo goes public once listed. So a skill carries:

- No product internals: class names, infrastructure, model vendors, internal processes, plan or phase talk.
- No staff-only tools, and no statement about who is authorized. Authorization is the server's: a tool missing from a person's catalog is not there. Phrase an optional tool as "when X is available" only if a client can have it.
- No client or person names in examples. Use Acme.
- Public product terms only: GrowthX, Learned Rules, Voice Brief.

`script/forbidden-terms.txt` lists the terms CI rejects, each group with its reason. A legitimate use gets a more precise rule, not an exemption.

### Portable

`bin/package` ships the same skills to ChatGPT and Codex, which run no hooks. Claude-only pieces (`${CLAUDE_SKILL_DIR}`, `${CLAUDE_PLUGIN_ROOT}`, the check-in hook) stay in one place with a stated fallback; `page-creation-write-article` runs the check-in script itself where the hook does not fire.

### Budgets

Limits: `skills/lean-docs/BUDGETS.md` in the dev-skills repo (the `gx` plugin). CI checks two of them: `description` at most 200 characters, `description` plus `when_to_use` at most 400. It also checks that `name` equals the folder and that frontmatter is valid YAML, since Claude Code loads frontmatter no strict parser accepts.

## Version

Every change under `plugin/`, or to the root `.claude-plugin/marketplace.json`, bumps `version` in `plugin/.claude-plugin/plugin.json`. Claude Code offers an installed plugin an update only when that version changes, so an unbumped change reaches nobody. CI fails a PR that changes one without the bump.

`script/` holds the build and the CI checks; none of it ships to people's installs, so changing it alone needs no version bump.

## Commands

```
bin/test               node tests: the check-in scripts against a stub server, and the OpenAI build
bin/lint               skill frontmatter (needs yq) and the forbidden terms
bin/package            build dist/; warns on what a release would refuse
bin/release --dry-run  the release build with every check fatal, no tag or release
bin/release            from a clean main: tag v<version> and publish the GitHub release with the ZIP
script/validate-plugin.sh   claude plugin validate --strict, then install into a scratch config and require enabled
```

## Changing a skill

A skill's text is a prompt: it steers every session that loads it. The `gx` plugin (dev-skills) carries the tools; its `skill-authoring` house notes hold the conventions, linked rather than restated here.

- Prompt review: run the `gx:prompt-writer` agent on every changed `SKILL.md` and apply or answer its line-anchored replacements.
- Routing: a change to a `description` or its trigger phrases gets a `gx:blind-eval`: one real request that must reach the skill, old text against new.
- QA: run the changed skill from this checkout (`claude --plugin-dir plugin`), on a real workspace, as step 5 below says, and record what changed in the output in the PR body.
- Client-facing output: where a skill shapes what Claude writes for a person (an analysis, a report, a check result), its phrasing guidance follows `docs/forbidden-prose.md` in dev-skills.

## Suggestions arriving from another session

Most edits here start in an Atlas session: a handoff doc, a review write-up, a "change these skills" note. Treat each as testimony, not evidence, and run it through this before any edit.

1. Confirm each claim at its definition site. The note says a tool takes an argument or a skill does something; open the skill, or the tool's schema in a live catalog, and read the line.

2. Name what differs between the source environment and a client's. An Atlas session sees server code, staff-only tools and internal names; a client sees none of them. A suggestion carries its source's view invisibly: a tool name from the server code, a term from a plan doc, a step only staff can run. State the difference before adopting.

3. Justify every accepted change by its observable difference: what a person sees in a run that followed it versus one that ignored it. If the two runs look the same, the change is decoration; cut it.

4. Default to refusing. Prose is free to add and permanent to read.

5. QA before merge. Run the changed skill on a real workspace and say what the change did to the output. Run the files you edited, not the installed copy: `/growthx:<skill>` runs the cache under `~/.claude/plugins/cache/growthx/growthx/<version>/`, which holds the released version. Start Claude Code with `claude --plugin-dir plugin` from this checkout, or build with `bin/package` for Codex.

Findings that survive go in the PR body, including the suggestions refused and why, so the next note from that source doesn't propose them again.

## Reviewing changes

Before reviewing any diff here, local or CI, read this file, `script/forbidden-terms.txt` for the terms a client must not read, and `skills/lean-docs/BUDGETS.md` in dev-skills for the description and body caps. Those are this repo's review rules. The CI reviewer (`growthxai/ci-review-rb`) reads only the root `CLAUDE.md` and `REVIEW.md`, so the root `REVIEW.md` points it here and carries the severity calibration; a rule not reachable from those two files is a rule the CI reviewer never applies.

Findings a review files on sight:

- A shipped path changed and `version` did not. CI fails this; a finding means the job did not run.
- A skill rebuilds what a GrowthX tool does, or writes without a preview and a yes.
- A skill says something a client must not read: an internal name, a staff-only tool, a statement about who may do what. The forbidden-terms list catches the known terms; the rest needs reading.
- A Claude-only piece with no fallback for ChatGPT and Codex.
- A changed skill with no real run named in the PR body.

## Writing style

Every `.md` here and every skill: straight quotes, no em-dashes, no intensifiers, label then fact, one idea per paragraph, no hard-wrapped prose lines. Never the word "practitioner".
