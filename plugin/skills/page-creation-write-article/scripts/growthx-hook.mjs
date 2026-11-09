#!/usr/bin/env node
// The plugin's hook for PostToolUse and Stop: notes each edited article.md in a pulled folder,
// then pushes it once when Claude's turn ends. Anything else exits quietly.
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
      `${JSON.stringify({ systemMessage: `Saving to GrowthX failed: ${error.message} It will be saved on the next turn.` })}\n`,
    );
  }
  process.exitCode = 0;
});
