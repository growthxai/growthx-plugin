# Review rules

The CI reviewer (`growthxai/ci-review-rb`) reads this file and the files it names. The repo's working rules live in [.claude/CLAUDE.md](.claude/CLAUDE.md): read it in full before judging a change. The forbidden terms are in [script/forbidden-terms.txt](script/forbidden-terms.txt).

## Severity

Rule text here overrides the reviewer's default calibration for the named case; quote the line you apply.

- A skill, the README, `plugin/openai.json` or a `.claude-plugin/` manifest names a staff-only tool, a client or person, a product internal (class names, infrastructure, model vendors, our build plans or phases; not a client's plan or its page limit) or states who is authorized: required.
- A skill write that applies without a preview, or a risky action confirmed without the person's yes in the conversation: required.
- A change under `plugin/`, or to the root `.claude-plugin/marketplace.json`, with no `version` bump in `plugin/.claude-plugin/plugin.json`: required.
- Anything added at the top of `plugin/` that claude.ai refuses to host, such as a `bin/` directory: required.
- A Claude-only piece (`${CLAUDE_SKILL_DIR}`, `${CLAUDE_PLUGIN_ROOT}`, the hook) used with no fallback for ChatGPT and Codex: required.
- A skill named outside `<area>-<verb>-<object>` (the one exception is `growthx`), or a description over 200 characters: strong.
- A skill that reimplements what a GrowthX tool already does instead of calling it: strong.
- A tool name in a skill that the GrowthX server doesn't register: strong.
- A changed `SKILL.md` whose PR body names no `gx:prompt-writer` pass: strong.
- A changed `description` or trigger phrase with no `gx:blind-eval` result in the PR body: strong.
- A changed skill with no run from this checkout (`claude --plugin-dir plugin`) recorded in the PR body: strong.
- Client-facing phrasing a skill prescribes that uses a pattern from dev-skills' `docs/forbidden-prose.md`: strong.
- Wording, ordering or formatting in a skill body that changes no behaviour: optional.
- A change under `script/`, `bin/` or `test/` alone: judge the code; it ships to no install, so no version bump is due.
