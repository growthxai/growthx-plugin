# Security

## Report a vulnerability

Email support@growthx.ai with "Security" at the start of the subject. Do not open a pull request or post the details anywhere public before we have replied.

Include:

- What you found and where: the file in this repository, or the GrowthX page or connector call.
- The steps to reproduce it.
- What someone could do with it.
- The plugin version, from `plugin/.claude-plugin/plugin.json`, and the tool you ran it in (Claude Code, the Claude app, ChatGPT, Codex).

Never send a password, an API key, a sign-in link or another person's data. If the report needs an account to reproduce, use your own.

## Scope

In scope:

- This repository: the skills, the hook and the scripts under `plugin/`, and the build under `bin/` and `script/`.
- The GrowthX connector at `https://os.growthx.ai/mcp` and the GrowthX product behind it. Reports about them go to the same address.

Out of scope:

- Claude, ChatGPT, Codex and other tools the plugin runs in. Report those to their makers.
- Findings that need access to the reporter's own machine or account to begin with.

## Supported versions

Fixes go into the latest version on `main`. Update the plugin before you report, and say which version you tested.

## What the plugin does on your machine

`plugin/README.md` lists what the plugin runs, sends and fetches: the connector, the two article scripts, the hook, the files it keeps and how file tokens travel. A behavior that differs from that list is worth a report.
