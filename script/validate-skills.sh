#!/usr/bin/env bash
# Every SKILL.md frontmatter, judged by a real YAML parser rather than by whether Claude Code
# happened to load it. The runtime's reader is lenient, and so is script/package.mjs; a
# marketplace, Codex or ChatGPT may not be. Caps are skills/lean-docs/BUDGETS.md in dev-skills.
set -uo pipefail
cd "$(dirname "$0")/.."

if ! command -v yq >/dev/null 2>&1; then
  echo "yq is required; without it every skill below would be reported as invalid YAML"
  exit 2
fi

status=0

for skill in plugin/skills/*/SKILL.md; do
  dir=$(basename "$(dirname "$skill")")
  frontmatter=$(awk 'NR==1 && /^---/ {inside=1; next} inside && /^---/ {exit} inside' "$skill")

  if [ -z "$frontmatter" ]; then
    echo "$skill: no frontmatter block"
    status=1
    continue
  fi

  if ! printf '%s\n' "$frontmatter" | yq -e '.' >/dev/null 2>&1; then
    reason=$(printf '%s\n' "$frontmatter" | yq -e '.' 2>&1 | head -1)
    echo "$skill: frontmatter is not valid YAML: $reason"
    status=1
    continue
  fi

  name=$(printf '%s\n' "$frontmatter" | yq -r '.name // ""')
  description=$(printf '%s\n' "$frontmatter" | yq -r '.description // ""')
  when_to_use=$(printf '%s\n' "$frontmatter" | yq -r '.when_to_use // ""')

  if [ "$name" != "$dir" ]; then
    echo "$skill: name '$name' does not match its directory '$dir'"
    status=1
  fi

  if [ -z "$description" ]; then
    echo "$skill: description is missing or empty"
    status=1
    continue
  fi

  # Both fields load every turn, so the pair is capped, not one field.
  if [ "${#description}" -gt 200 ]; then
    echo "$skill: description is ${#description} characters; at most 200"
    status=1
  fi
  listed=$(( ${#description} + ${#when_to_use} ))
  if [ "$listed" -gt 400 ]; then
    echo "$skill: description + when_to_use is $listed characters; at most 400"
    status=1
  fi
done

if [ "$status" -eq 0 ]; then
  echo "frontmatter valid: $(ls -d plugin/skills/*/ | wc -l | tr -d ' ') skills"
fi

exit "$status"
