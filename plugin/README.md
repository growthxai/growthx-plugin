# GrowthX

GrowthX runs a company's content program: the strategy map of the questions its audience asks, briefs and articles written in the company's voice, and how every page performs in search and AI answers. This plugin connects Claude to a GrowthX workspace and gives it one skill per job, so it calls GrowthX's tools in the right order.

## What you can ask

- "What should we write next?"
- "Show me the briefs I should work on."
- "Open the brief and write the draft."
- "Check this draft against our rules."
- "Which pages lost the most clicks last month?"
- "Create a Progress Report for October."

## Install

In Claude Code:

```
/plugin install growthx --marketplace growthxai/growthx-plugin
```

## Requirements

- A GrowthX account. Each person signs in with their own account and sees only the workspaces they belong to.
- Node 18 or later on the path, for the article scripts and the hook.
- Network access to `os.growthx.ai` from the environment Claude runs in.

## Sign in

The plugin declares the GrowthX connector at `https://os.growthx.ai/mcp/claude-plugin`. In Claude Code, sign in from `/mcp`. In the Claude app, add the GrowthX connector and sign in there. Sign-in is OAuth in the browser; the plugin holds no password and no API key.

## Skills

| Skill | Job |
| --- | --- |
| `growthx` | Routes a request to its job and holds the rules every GrowthX call follows |
| `page-creation-start-brief` | The briefs to work on, and an idea turned into a brief |
| `page-creation-write-article` | A brief from outline to published article |
| `pages-portfolio-rewrite-page` | A rewrite of a live page, started as a new brief |
| `writing-check-draft` | A draft checked against the workspace's Learned Rules |
| `writing-teach-rules` | Style preferences and corrections turned into Learned Rules |
| `toolbox-run-tool` | Research or a copy edit on a piece outside a brief |
| `context-update-documents` | Foundation documents, personas and competitors |
| `strategy-plan-content` | The strategy map, the queue and the send to production |
| `insights-analyze-performance` | Search Console, Analytics, AI traffic and visibility, page health |
| `insights-create-report` | Reports: list, create, read, update and share |

Changes that can't be undone, such as publishing live, show a preview first and apply only on your yes.

## What the plugin runs, sends and fetches

Connector. Every read and write goes to `https://os.growthx.ai/mcp/claude-plugin` with your GrowthX sign-in. The plugin talks to no other service. This connector supports text workflows and does not generate standalone media.

Scripts. The `page-creation-write-article` skill runs two Node scripts from the plugin folder, with no dependencies beyond Node:

- `growthx-pull.mjs` downloads a brief's files from `os.growthx.ai` into a working folder you choose.
- `growthx-push.mjs` uploads `article.md` from that folder back to `os.growthx.ai`.

Hook. The plugin registers one hook script, `growthx-hook.mjs`, on three events:

- After an Edit or Write: when the file is `article.md` in a working folder, it notes the folder. It reads nothing else and sends nothing.
- After a read of a brief's article or a document through the bundled GrowthX connector in Claude Code: it reminds Claude to use the working folder, so a file saved from the read isn't mistaken for the synced one. With a custom connector, follow the skill's pull steps directly.
- When Claude's turn ends: it uploads each noted `article.md` to `os.growthx.ai` once. An upload that needs confirmation is shown to you and waits for your yes.

The hook only queues files in a working folder. The read reminder does not upload anything.

Files on your machine. A working folder holds the brief's files and a `.growthx/` folder with the sync state: file hashes, links and the per-file tokens GrowthX issued for them. `.growthx/` ignores itself in git, so the tokens are never committed. The hook also keeps a short-lived note of edited folders in the system's temporary directory.

Tokens. A file token is sent only to `https://os.growthx.ai`, only in the `Authorization` header, and never appears in a message or a URL.

The plugin collects no analytics and sends nothing about your other files, your conversation or your machine.

## Troubleshooting

- "Couldn't reach GrowthX": the environment has no network access to `os.growthx.ai`. Allow it in the environment's network setting. Without it, the skills still read and edit through the connector.
- "This upload link has expired": ask Claude to open the brief again. Your `article.md` is kept.
- Tools missing after install: sign in to the GrowthX connector, then start a new session.

## Support and legal

- Support: support@growthx.ai
- Website: https://growthx.ai
- Privacy policy: https://growthx.ai/legal/privacy-policy
- Terms of service: https://growthx.ai/legal/terms-of-service

Copyright GrowthX. See `LICENSE`.
