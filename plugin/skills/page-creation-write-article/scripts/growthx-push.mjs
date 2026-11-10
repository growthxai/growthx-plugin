#!/usr/bin/env node
// Pushes editable files in a pulled folder to GrowthX.
//
//   node growthx-push.mjs <dir>                 every editable file that changed since GrowthX last accepted it
//   node growthx-push.mjs <dir> article.md      one file
//   node growthx-push.mjs <dir> <file> --confirm   the person said yes to that file's preview: apply it
//
// Exit codes: 0 done (or nothing to push), 1 error, 10 link expired (see .growthx/renew.json),
// 11 held (a merged copy waits in .growthx/merged/), 12 the renewed link expired too, 13 preview only.
import { push, main, parseArgs } from "./lib/growthx-transfer.mjs";

const { positional, flags } = parseArgs(process.argv.slice(2));
main(() => {
  if (!positional[0]) throw new Error("Usage: growthx-push.mjs <folder> [file ...] [--confirm]");
  return push(positional[0], { paths: positional.slice(1), confirm: Boolean(flags.confirm) });
});
