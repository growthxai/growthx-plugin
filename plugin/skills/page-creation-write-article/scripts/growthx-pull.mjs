#!/usr/bin/env node
// Downloads a pulled folder's files from the pull result saved in <dir>/.growthx/pull.json.
//
//   node growthx-pull.mjs <dir> --tool pull_page_brief [--record-id <id>]
//   node growthx-pull.mjs <dir> --renew      after a 410: take the renewed upload link only
//
// Exit codes: 0 done, 1 error.
import { main, parseArgs, pull } from "./lib/growthx-transfer.mjs";

const { positional, flags } = parseArgs(process.argv.slice(2));
main(() => {
  if (!positional[0]) throw new Error("Usage: growthx-pull.mjs <folder> --tool <pull tool> [--record-id <id>] [--renew]");
  return pull(positional[0], {
    tool: flags.tool,
    recordId: flags["record-id"],
    manifest: flags.manifest,
    path: flags.path,
    renew: Boolean(flags.renew),
  });
});
