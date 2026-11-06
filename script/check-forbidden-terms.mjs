#!/usr/bin/env node
// Fails when a file a client reads carries a term from script/forbidden-terms.txt. The list
// says what each group bans and why; this script only matches it.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const TARGETS = ["skills", "README.md", "openai.json", ".claude-plugin"];
const TEXT = /\.(md|mjs|js|json|txt|ya?ml|sh)$/;

function loadRules(file) {
  const rules = [];
  let group = "";
  let inComment = false;
  for (const [index, raw] of fs.readFileSync(file, "utf8").split(/\r?\n/).entries()) {
    const line = raw.trim();
    if (!line) {
      inComment = false;
      continue;
    }
    if (line.startsWith("#")) {
      // A new comment block after a rule starts a new group.
      if (!inComment) group = "";
      group += (group ? " " : "") + line.replace(/^#\s?/, "");
      inComment = true;
      continue;
    }
    inComment = false;
    const caseSensitive = line.startsWith("(?-i)");
    const source = caseSensitive ? line.slice(5) : line;
    try {
      rules.push({ source: line, group, regex: new RegExp(source, caseSensitive ? "gm" : "gim") });
    } catch (error) {
      console.error(`${path.relative(root, file)}:${index + 1}: not a valid regex: ${error.message}`);
      process.exit(2);
    }
  }
  return rules;
}

function* walk(target) {
  if (!fs.existsSync(target)) return;
  if (fs.statSync(target).isFile()) {
    if (TEXT.test(target)) yield target;
    return;
  }
  for (const entry of fs.readdirSync(target, { withFileTypes: true })) {
    yield* walk(path.join(target, entry.name));
  }
}

const rules = loadRules(path.join(root, "script/forbidden-terms.txt"));
let hits = 0;
for (const target of TARGETS) {
  for (const file of walk(path.join(root, target))) {
    const lines = fs.readFileSync(file, "utf8").split(/\r?\n/);
    for (const [index, line] of lines.entries()) {
      for (const rule of rules) {
        rule.regex.lastIndex = 0;
        for (const match of line.matchAll(rule.regex)) {
          hits += 1;
          console.log(`${path.relative(root, file)}:${index + 1}: "${match[0]}" matches ${rule.source}`);
          console.log(`  ${rule.group}`);
        }
      }
    }
  }
}

if (hits > 0) {
  console.log(`\n${hits} forbidden term${hits === 1 ? "" : "s"}. Rewrite the text, or make the rule in script/forbidden-terms.txt more precise.`);
  process.exit(1);
}
console.log(`no forbidden terms: ${rules.length} rules over ${TARGETS.join(", ")}`);
