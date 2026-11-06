#!/usr/bin/env node
// PostToolUse hook: after an Edit or Write to an article.md inside a checked-out folder, check it in
// and pass the result to Claude as additional context. Anything else exits quietly.
import { runHook } from "./lib/growthx-transfer.mjs";

let raw = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (chunk) => (raw += chunk));
process.stdin.on("end", async () => {
  try {
    const result = await runHook(JSON.parse(raw || "{}"));
    if (result) process.stdout.write(`${JSON.stringify(result.output)}\n`);
  } catch (error) {
    process.stdout.write(
      `${JSON.stringify({
        hookSpecificOutput: {
          hookEventName: "PostToolUse",
          additionalContext: `GrowthX check-in failed: ${error.message} Check article.md in on the next turn.`,
        },
      })}\n`,
    );
  }
  process.exitCode = 0;
});
