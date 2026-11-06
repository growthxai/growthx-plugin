#!/usr/bin/env bash
# The manifest by its own schema, then the plugin by whether it loads. Installs into a scratch
# CLAUDE_CONFIG_DIR, so it cannot touch a real install.
set -euo pipefail
cd "$(dirname "$0")/.."

if ! command -v claude >/dev/null 2>&1; then
  echo "the claude CLI is required: npm install -g @anthropic-ai/claude-code"
  exit 2
fi

repo=$PWD

claude plugin validate "$repo" --strict
claude plugin validate "$repo/plugin" --strict

scratch=$(mktemp -d "${RUNNER_TEMP:-${TMPDIR:-/tmp}}/claude-validate.XXXXXX")
trap 'rm -rf "$scratch"' EXIT
export CLAUDE_CONFIG_DIR="$scratch"

claude plugin marketplace add "$repo"
claude plugin install growthx@growthx
claude plugin list | tee "$scratch/plugin-list.txt"

if ! grep -q "✔ enabled" "$scratch/plugin-list.txt"; then
  echo "the plugin installed from this checkout did not reach enabled"
  exit 1
fi

echo "plugin loads from this checkout"
