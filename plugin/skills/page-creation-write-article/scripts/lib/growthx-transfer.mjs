// Moves a pulled GrowthX folder between GrowthX and the local disk: downloads the files a
// pull lists, and pushes editable files back through their upload links.
//
// Every file has one URL; a download or an upload sends the file's token for it as
// `Authorization: Bearer`. Tokens are secrets: they live in .growthx/state.json beside their URL,
// travel only in that header, and never reach a message, a recovery command or renew.json.
// .growthx/.gitignore keeps the folder's state out of a git repository.
//
// The script holds no MCP credentials. MCP stays the only way in: the skill calls the pull
// tool, saves its JSON result to .growthx/pull.json, and runs `growthx-pull`. When an upload
// link has expired the script writes .growthx/renew.json and exits with EXIT.RENEW, so the skill
// can renew the link through the same tool and run the push again.
//
// No dependencies beyond Node 18 (global fetch).

import { createHash } from "node:crypto";
import fs from "node:fs";
import fsp from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const EXIT = Object.freeze({
  OK: 0,
  ERROR: 1,
  RENEW: 10, // the upload link expired; .growthx/renew.json says what to renew
  HELD: 11, // a merged copy waits in .growthx/merged/; uploads of that file are held
  RENEWAL_FAILED: 12, // the renewed link expired too; the person reads the expired-link sentence
  PREVIEW: 13, // the upload answered a preview; nothing changed until --confirm
});

const META_DIR = ".growthx";
const HOST = "os.growthx.ai";
const UPLOAD_WAIT_MS = 110_000; // a save made during an upload waits for it (hook timeout is 120 s)
const STALE_LOCK_MS = 10 * 60_000;
const REQUEST_TIMEOUT_MS = 90_000;
const DOCUMENT_CHANGED_RETRIES = 3;

const SCRIPTS_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);

// What each pull tool pulls, and the argument that names its record.
const PULL_TOOLS = {
  pull_page_brief: {
    recordType: "PageBrief",
    idArgument: "page_brief_id",
    noun: "the brief",
  },
  pull_document: {
    recordType: "Editor::Document",
    idArgument: "document_id",
    noun: "the document",
  },
  pull_context: {
    recordType: "Workspace",
    idArgument: "workspace",
    noun: "the Context",
  },
};

export const sha256 = (bytes) =>
  createHash("sha256").update(bytes).digest("hex");

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function metaPaths(dir) {
  const meta = path.join(dir, META_DIR);
  const locks = path.join(meta, "locks");
  return {
    meta,
    state: path.join(meta, "state.json"),
    renew: path.join(meta, "renew.json"),
    pull: path.join(meta, "pull.json"),
    locks,
    // One upload in flight per file; a pull takes it too while it replaces the file.
    fileLock: (rel) => path.join(locks, `${rel.replace(/[\\/]/g, "__")}.lock`),
    merged: (rel) => path.join(meta, "merged", rel),
  };
}

// POSIX single quotes: nothing inside expands, and a ' closes, escapes and reopens.
function shellQuote(arg) {
  return /^[\w@%+=:,./-]+$/.test(arg) ? arg : `'${arg.replace(/'/g, "'\\''")}'`;
}

function scriptCommand(name, ...args) {
  return ["node", path.join(SCRIPTS_DIR, name), ...args]
    .map(shellQuote)
    .join(" ");
}

// ---------------------------------------------------------------------------------------------
// Files, JSON and locks

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

function writeJsonAtomic(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmp, `${JSON.stringify(value, null, 2)}\n`);
  fs.renameSync(tmp, file);
}

function writeFileAtomic(file, bytes) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmp, bytes);
  fs.renameSync(tmp, file);
}

function readBytes(file) {
  try {
    return fs.readFileSync(file);
  } catch (error) {
    if (error.code === "ENOENT") return null;
    throw error;
  }
}

// Resolves a manifest path inside the folder, refusing one that would land outside it, by its
// text or through a symlink: the deepest part of the path that exists must resolve inside too.
function insideFolder(dir, rel) {
  const root = path.resolve(dir);
  const target = path.resolve(root, rel);
  const refuse = () => {
    throw new Error(`Refusing path outside the folder: ${rel}`);
  };
  if (!target.startsWith(root + path.sep)) refuse();
  const realRoot = fs.realpathSync(root);
  let existing = target; // lstat, so a dangling symlink counts as existing and fails realpath
  while (!fs.lstatSync(existing, { throwIfNoEntry: false }))
    existing = path.dirname(existing);
  let real;
  try {
    real = fs.realpathSync(existing);
  } catch {
    refuse();
  }
  if (real !== realRoot && !real.startsWith(realRoot + path.sep)) refuse();
  return target;
}

// The folder's state holds tokens, so .growthx/ ignores itself: a folder pulled inside a git
// repository never commits them. A .gitignore already there keeps its lines; the files that carry
// tokens are added after its last `!` line, since the last matching line wins.
const TOKEN_FILES = ["state.json", "pull.json", "renew.json"];

function ignoreMetaInGit(dir) {
  const file = path.join(dir, META_DIR, ".gitignore");
  fs.mkdirSync(path.dirname(file), { recursive: true });
  if (!fs.existsSync(file)) {
    fs.writeFileSync(file, "*\n");
    return;
  }
  const existing = fs.readFileSync(file, "utf8");
  const lines = existing.split("\n").map((line) => line.trim());
  const lastException = lines.findLastIndex((line) => line.startsWith("!"));
  const ignoredAfter = (name) => lines.findLastIndex((line) => line === name || line === "*") > lastException;
  const missing = TOKEN_FILES.filter((name) => !ignoredAfter(name));
  if (missing.length === 0) return;
  fs.writeFileSync(file, `${existing}${existing.endsWith("\n") || !existing ? "" : "\n"}${missing.join("\n")}\n`);
}

// A folder pulled before pull and push saved the tool names they replaced.
const RENAMED_TOOLS = {
  check_out_page_brief: "pull_page_brief",
  check_out_document: "pull_document",
  check_out_context: "pull_context",
};
const currentTool = (tool) => RENAMED_TOOLS[tool] || tool;

export function readState(dir) {
  const file = metaPaths(dir).state;
  if (!fs.existsSync(file)) {
    throw new Error(
      `${dir} has no ${META_DIR}/state.json. Pull the record first.`,
    );
  }
  const state = readJson(file);
  return state.tool ? { ...state, tool: currentTool(state.tool) } : state;
}

function pidAlive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error.code === "EPERM";
  }
}

function lockIsStale(lockFile, staleMs) {
  try {
    const stat = fs.statSync(lockFile);
    const age = Date.now() - stat.mtimeMs;
    if (age > staleMs) return true;
    const { pid } = readJson(lockFile);
    return Number.isInteger(pid) && !pidAlive(pid);
  } catch (error) {
    if (error.code === "ENOENT") return false;
    // A lock file caught mid-write has no JSON yet; treat it as live for a few seconds.
    try {
      return Date.now() - fs.statSync(lockFile).mtimeMs > 5_000;
    } catch {
      return false;
    }
  }
}

async function withLock(lockFile, { waitMs, staleMs = STALE_LOCK_MS }, fn) {
  fs.mkdirSync(path.dirname(lockFile), { recursive: true });
  const started = Date.now();
  for (;;) {
    try {
      const fd = fs.openSync(lockFile, "wx");
      fs.writeSync(
        fd,
        JSON.stringify({ pid: process.pid, at: new Date().toISOString() }),
      );
      fs.closeSync(fd);
      break;
    } catch (error) {
      if (error.code !== "EEXIST") throw error;
    }
    if (lockIsStale(lockFile, staleMs)) {
      fs.rmSync(lockFile, { force: true });
      continue;
    }
    if (Date.now() - started > waitMs) return { acquired: false };
    await sleep(100);
  }
  try {
    return { acquired: true, value: await fn() };
  } finally {
    fs.rmSync(lockFile, { force: true });
  }
}

// Read-modify-write of state.json under a short lock, so two files pushed at once, or a
// push and a pull, don't drop each other's links. `create` starts a folder's first state.json.
async function updateState(dir, mutate, { create = false } = {}) {
  const { locks, state } = metaPaths(dir);
  const result = await withLock(
    path.join(locks, "state.lock"),
    { waitMs: 15_000, staleMs: 60_000 },
    () => {
      const current =
        create && !fs.existsSync(state)
          ? { version: 1, files: {} }
          : readJson(state);
      mutate(current);
      writeJsonAtomic(state, current);
      return current;
    },
  );
  if (!result.acquired)
    throw new Error(`Timed out waiting to update ${META_DIR}/state.json.`);
  return result.value;
}

// renew.json holds one renewal handoff per expired file, by path: { files: { <path>: handoff } }.
// An older folder's renew.json is the one handoff itself.
function readRenewals(dir) {
  const file = metaPaths(dir).renew;
  if (!fs.existsSync(file)) return {};
  const json = readJson(file);
  const files = json.files || (json.path ? { [json.path]: json } : {});
  return Object.fromEntries(
    Object.entries(files).map(([rel, handoff]) => [rel, { ...handoff, tool: currentTool(handoff.tool) }]),
  );
}

// Adds or removes one file's handoff under a lock, so two expirations keep both; the file goes
// once no handoff is left.
async function updateRenewals(dir, mutate) {
  const { locks, renew } = metaPaths(dir);
  const result = await withLock(
    path.join(locks, "renew.lock"),
    { waitMs: 15_000, staleMs: 60_000 },
    () => {
      const files = readRenewals(dir);
      mutate(files);
      if (Object.keys(files).length) writeJsonAtomic(renew, { files });
      else fs.rmSync(renew, { force: true });
    },
  );
  if (!result.acquired)
    throw new Error(`Timed out waiting to update ${META_DIR}/renew.json.`);
}

// ---------------------------------------------------------------------------------------------
// HTTP

class Unreachable extends Error {}

// GrowthX answered 429: the caller stops and says when to try again, rather than waiting inside a
// hook that has 120 seconds in all.
class RateLimited extends Error {
  constructor(response) {
    const seconds = Number.parseInt(response.headers.get("retry-after") ?? "", 10);
    const wait = Number.isFinite(seconds) && seconds > 0 ? seconds : 60;
    super(`GrowthX is limiting requests right now (rate_limited); try again in ${wait} seconds.`);
    this.seconds = wait;
  }
}

// A request without a token: the pull result was saved without one, or the folder predates
// tokens. Not the person's doing, and not an expired link.
const TOKEN_REQUIRED = "GrowthX refused it without a token (token_required)";

export function unreachableMessage(error) {
  const cause =
    error?.cause?.code ||
    error?.cause?.message ||
    error?.message ||
    String(error);
  return (
    `Couldn't reach GrowthX (${HOST}): ${cause}. ` +
    `This environment needs network access to ${HOST}: in Claude Code on the web, allow it in the ` +
    `environment's network access setting; in the Claude app, the organization's code execution ` +
    `network setting must allow it.`
  );
}

// The token goes only in the Authorization header: GrowthX never reads one from the URL. A link is
// read from a file on disk, so a token is sent only to GrowthX over HTTPS, or, with GROWTHX_LOCAL=1,
// to a GrowthX running on this machine.
async function request(url, token, init = {}) {
  const headers = { ...init.headers };
  if (token) {
    const { protocol, hostname } = new URL(url);
    const growthx = protocol === "https:" && hostname === HOST;
    const local =
      process.env.GROWTHX_LOCAL === "1" &&
      protocol === "http:" &&
      ["127.0.0.1", "localhost", "[::1]"].includes(hostname);
    if (!growthx && !local) throw new Error(`${url} is not a GrowthX link, so its token was not sent.`);
    headers.Authorization = `Bearer ${token}`;
  }
  try {
    return await fetch(url, {
      ...init,
      headers,
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch (error) {
    throw new Unreachable(unreachableMessage(error));
  }
}

// GETs a file's bytes. 404 means the token expired, is for another file, or access was removed.
async function fetchFile(url, token) {
  const response = await request(url, token);
  if (response.status === 429) throw new RateLimited(response);
  if (response.status === 401) {
    throw new Error(
      `${TOKEN_REQUIRED}. Save the pull tool's whole JSON result, unchanged, and pull again`,
    );
  }
  if (response.status === 404) {
    throw new Error(
      "the link has expired or access to it was removed; pull again",
    );
  }
  if (!response.ok) throw new Error(`GrowthX answered ${response.status}`);
  return Buffer.from(await response.arrayBuffer());
}

async function readBody(response) {
  const text = await response.text();
  try {
    return { json: JSON.parse(text), text };
  } catch {
    return { json: null, text };
  }
}

// Accepts {error: {code, message}}, {code, message} and {error: "code", message}.
function errorOf(body) {
  const json = body.json || {};
  const nested = typeof json.error === "object" && json.error ? json.error : {};
  return {
    code:
      nested.code ||
      json.code ||
      (typeof json.error === "string" ? json.error : null),
    message: nested.message || json.message || body.text?.trim() || null,
  };
}

// The push response without the long "Next upload link" line, which state.json keeps instead.
function responseText(json) {
  const text = json?.text || json?.message || "";
  return text
    .split("\n")
    .filter((line) => !/^Next upload link:/i.test(line.trim()))
    .join("\n")
    .trim();
}

function withConfirm(url) {
  return `${url}${url.includes("?") ? "&" : "?"}confirm=true`;
}

// ---------------------------------------------------------------------------------------------
// Manifest

function manifestEntries(manifest) {
  if (Array.isArray(manifest.files)) {
    return manifest.files.map((entry) =>
      entry.path === "article.md" && !entry.upload_url && manifest.upload_url
        ? {
            ...entry,
            upload_url: manifest.upload_url,
            upload_token: manifest.upload_token,
          }
        : entry,
    );
  }
  if (manifest.url) return [manifest]; // one document's entry, from pull_document
  throw new Error(
    "The pull result has no files. Save the pull tool's whole JSON result.",
  );
}

function recordIdOf(manifest) {
  return (
    manifest.record_id ||
    manifest.page_brief_id ||
    manifest.document_id ||
    manifest.workspace ||
    manifest.id ||
    null
  );
}

const isEditable = (entry) => Boolean(entry.upload_url || entry.base_version);

// Which tool renews an editable file's link: a Context folder's files renew one document at a time.
// A brief's article.md carries its document_id too, but renews through the brief.
function renewalFor(entry, state) {
  if (entry.document_id && state.tool === "pull_context") {
    return {
      tool: "pull_document",
      record_type: "Editor::Document",
      record_id: entry.document_id,
    };
  }
  return {
    tool: state.tool,
    record_type: state.record_type,
    record_id: state.record_id,
  };
}

// ---------------------------------------------------------------------------------------------
// Pull

// Downloads every file the pull lists that the folder doesn't already hold at that hash, and
// records each file's hash, size, base and links in state.json. A file edited locally since the
// last pull is kept, and so are its base and link, because the edit was made against that base.
export async function pull(dir, options = {}) {
  const paths = metaPaths(dir);
  const manifestFile = options.manifest || paths.pull;
  if (!fs.existsSync(manifestFile)) {
    throw new Error(
      `No pull result at ${manifestFile}. Call ${options.tool || "the pull tool"} and save its whole JSON result there first.`,
    );
  }
  ignoreMetaInGit(dir);
  const manifest = readJson(manifestFile);
  if (options.renew) return renewLinks(dir, manifest, manifestFile);
  // Which pull this is: pulling the same result again is a retry, any other is fresh.
  const pullSha = sha256(fs.readFileSync(manifestFile));

  const previous = fs.existsSync(paths.state) ? readJson(paths.state) : null;
  const tool = options.tool || manifest.tool || currentTool(previous?.tool);
  if (!PULL_TOOLS[tool]) {
    throw new Error(
      `Pass --tool with the pull tool that made this result (${Object.keys(PULL_TOOLS).join(", ")}).`,
    );
  }
  const header = {
    tool,
    record_type: PULL_TOOLS[tool].recordType,
    record_id:
      options.recordId || recordIdOf(manifest) || previous?.record_id || null,
    workspace: manifest.workspace || previous?.workspace || null,
    app_url: manifest.app_url || previous?.app_url || null,
  };
  const knownFiles = previous?.files || {};

  const report = { downloaded: [], unchanged: [], kept: [], failed: [], conflicts: [] };
  let rateLimited = null;
  for (const entry of manifestEntries(manifest)) {
    const rel = entry.path || options.path || "document.md";
    let target;
    try {
      target = insideFolder(dir, rel);
    } catch (error) {
      report.failed.push(`${rel}: ${error.message}`);
      continue;
    }
    const known = knownFiles[rel];
    const local = readBytes(target);
    const localSha = local && sha256(local);

    // Edited here since the last pull (or never pulled): never overwrite it.
    const keep = () => {
      const changedThere = known && known.manifest_sha256 !== entry.sha256;
      report.kept.push(
        isEditable(entry)
          ? `${rel} has edits that aren't pushed${changedThere ? " and changed in GrowthX too" : ""}; kept it. Push it, then pull again.`
          : `${rel} was edited here; kept your copy (edits to it stay local).`,
      );
    };
    if (
      local &&
      localSha !== entry.sha256 &&
      (!known || localSha !== known.sha256)
    ) {
      // An editable file this folder never pulled has no upload link to push it with.
      if (isEditable(entry) && !known)
        report.conflicts.push(
          `${rel} was already here and isn't GrowthX's copy, so it was kept and isn't linked to GrowthX. ` +
            `Rename it and pull again to take GrowthX's copy, then carry over what the person wants from the renamed file.`,
        );
      else keep();
      continue;
    }

    // Unchanged here since a pull of the same text, and either a retry of that same result or a
    // result older than the push that moved the file (it names the base the file was pulled
    // from): nothing newer, and a push since must not be undone. A fresh pull falls
    // through and takes its links, and its text when GrowthX went back to what was first pulled.
    const olderResult =
      known?.pulled_base_version == null ||
      String(entry.base_version) === String(known.pulled_base_version);
    // A push moved the base since that result was minted: its record is newer than anything
    // the result holds, so the file keeps it, and an edit since stays an edit to push.
    if (
      local &&
      isEditable(entry) &&
      known &&
      String(known.base_version) !== String(entry.base_version) &&
      (olderResult || known.checkout_sha256 === pullSha)
    ) {
      if (localSha === known.sha256) report.unchanged.push(rel);
      else keep();
      continue;
    }
    if (
      local &&
      known?.manifest_sha256 === entry.sha256 &&
      localSha === known.sha256 &&
      ((localSha !== entry.sha256 && olderResult) || known.checkout_sha256 === pullSha)
    ) {
      report.unchanged.push(rel);
      continue;
    }

    let bytes = local;
    if (!local || localSha !== entry.sha256) {
      try {
        bytes = await download(entry, rel);
      } catch (error) {
        if (error instanceof Unreachable) throw error;
        if (error instanceof RateLimited) {
          rateLimited = error; // every later request would answer 429 too
          break;
        }
        report.failed.push(`${rel}: ${error.message}`);
        continue;
      }
    }

    const record = {
      sha256: sha256(bytes),
      bytes: bytes.length,
      manifest_sha256: entry.sha256,
      checkout_sha256: pullSha,
      url: entry.url,
      token: entry.token,
      pulled_at: new Date().toISOString(),
    };
    if (isEditable(entry)) {
      Object.assign(record, {
        document_id: entry.document_id ?? known?.document_id,
        content_hash: entry.content_hash,
        base_version: entry.base_version,
        pulled_base_version: entry.base_version,
        upload_url: entry.upload_url || null,
        upload_token: entry.upload_token || null,
        checked_in_sha256: record.sha256,
        renewal: renewalFor(entry, header),
      });
    }

    const outcome = await settle(dir, rel, {
      target,
      localSha,
      known,
      bytes,
      record,
      header,
    });
    if (outcome === "edited") keep();
    else if (outcome === "checked_in")
      report.kept.push(
        `${rel} was pushed during the pull; kept its new upload link. Pull again to refresh it.`,
      );
    else if (outcome === "busy")
      report.kept.push(
        `${rel} was still pushing, so the pull left it alone. Pull again to refresh it.`,
      );
    else {
      report[bytes === local ? "unchanged" : "downloaded"].push(rel);
      // Fresh links replace any expired one, so its renewal handoff is settled.
      if (isEditable(entry) && readRenewals(dir)[rel])
        await updateRenewals(dir, (files) => delete files[rel]);
    }
  }

  await updateState(
    dir,
    (current) => {
      Object.assign(current, header, { last_pull: new Date().toISOString() });
    },
    { create: true },
  );
  // Its links live in state.json now. After a failed download it stays, so pulling again retries.
  const incomplete = report.failed.length > 0 || report.conflicts.length > 0 || rateLimited;
  if (!incomplete) fs.rmSync(manifestFile, { force: true });

  const lines = [
    `Pulled ${report.downloaded.length + report.unchanged.length} files (${report.downloaded.length} downloaded, ${report.unchanged.length} already current).`,
    ...report.kept,
    ...report.conflicts,
    ...report.failed.map((line) => `Couldn't download ${line}`),
    ...(rateLimited
      ? [`The pull stopped: ${rateLimited.message.replace("try again", "pull again")}`]
      : []),
    ...(incomplete
      ? [`The pull result is kept in ${manifestFile}: pull again to retry.`]
      : []),
  ];
  return {
    code: incomplete ? EXIT.ERROR : EXIT.OK,
    message: lines.join("\n"),
    report,
  };
}

// Replaces one file and its state.json record as one step, under the file's upload lock and the
// state lock, so a push sees either the old file with its old record or the new pair. It
// changes nothing when the file or its record moved since the pull read them: a save during the
// download is an edit ("edited"), a push that landed is newer than the pull
// ("checked_in"), and a push still running holds the file ("busy").
async function settle(dir, rel, { target, localSha, known, bytes, record, header }) {
  const locked = await withLock(
    metaPaths(dir).fileLock(rel),
    { waitMs: UPLOAD_WAIT_MS },
    async () => {
      const savedSince = (now) => (now && sha256(now)) !== localSha;
      if (savedSince(readBytes(target))) return "edited";
      let outcome = "settled";
      await updateState(
        dir,
        (current) => {
          if (JSON.stringify(current.files[rel]) !== JSON.stringify(known)) {
            outcome = "checked_in";
            return;
          }
          // Read again: an editor saves without taking either lock, so a save can land while
          // the pull waits for the state lock.
          const now = readBytes(target);
          if (savedSince(now)) {
            outcome = "edited";
            return;
          }
          if (!now || !now.equals(bytes)) writeFileAtomic(target, bytes);
          Object.assign(current, header);
          current.files[rel] = record;
        },
        { create: true },
      );
      return outcome;
    },
  );
  return locked.acquired ? locked.value : "busy";
}

async function download(entry, rel) {
  let last;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const bytes = await fetchFile(entry.url, entry.token);
    // An editable file downloads from its frozen base, so it must match its hash exactly.
    // Other files render live, so they may differ, and state.json records what arrived.
    if (!isEditable(entry) || sha256(bytes) === entry.sha256) return bytes;
    last = new Error(
      `downloaded bytes don't match the pull's sha256 for ${rel}`,
    );
  }
  throw last;
}

// After a 410: the skill renewed through the pull tool with the saved base. Take the new
// upload link for the expired file only; the local file is kept and nothing is downloaded.
// It also recovers a renewal that failed (exit 12), once the person pulls the record again.
async function renewLinks(dir, manifest, manifestFile) {
  const renewals = readRenewals(dir);
  const pending = Object.values(renewals);
  if (!pending.length) {
    throw new Error(
      `No ${META_DIR}/renew.json: there is no expired link to renew.`,
    );
  }
  const entries = manifestEntries(manifest);
  // A renewal answers for one expired file: by its path, by its document, or the only one waiting.
  let entry = entries.find((e) => renewals[e.path]);
  let renewal = entry && renewals[entry.path];
  if (!renewal) {
    const documentId = entries.length === 1 && (entries[0].document_id || manifest.document_id);
    renewal = documentId && pending.find((r) => String(r.record_id) === String(documentId));
    if (!renewal && entries.length === 1 && pending.length === 1) renewal = pending[0];
    entry = renewal && entries[0];
  }
  if (!entry?.upload_url || !entry.upload_token) {
    throw new Error(
      `The renewal result has no upload link for ${renewal?.path || pending.map((r) => r.path).join(", ")}.`,
    );
  }
  if (
    entry.base_version &&
    String(entry.base_version) !== String(renewal.base_version)
  ) {
    throw new Error(
      `The renewal came back on base ${entry.base_version}, not ${renewal.base_version}. ` +
        `Call ${renewal.tool} again with base_version_id: "${renewal.base_version}".`,
    );
  }
  await updateState(dir, (state) => {
    const file = state.files[renewal.path];
    Object.assign(file, {
      upload_url: entry.upload_url,
      upload_token: entry.upload_token,
      url: entry.url || file.url,
      token: entry.token || file.token,
      renewed: true, // one try: if this link expires too, the push exits RENEWAL_FAILED
    });
  });
  await updateRenewals(dir, (files) => {
    delete files[renewal.path];
  });
  fs.rmSync(manifestFile, { force: true });
  return {
    code: EXIT.OK,
    message: `Renewed the upload link for ${renewal.path}.`,
  };
}

// ---------------------------------------------------------------------------------------------
// Push

const SEVERITY = [
  EXIT.OK,
  EXIT.PREVIEW,
  EXIT.HELD,
  EXIT.RENEW,
  EXIT.ERROR,
  EXIT.RENEWAL_FAILED,
];

// Pushes the named files, or every editable file whose bytes differ from what GrowthX last
// accepted. One upload in flight per file: a call for a file already uploading waits for it,
// then uploads against the base that upload returned. `confirm` is the person's yes to one
// file's preview, so it names that file.
export async function push(dir, options = {}) {
  if (options.confirm && !options.paths?.length) {
    throw new Error(
      "--confirm needs the file the person agreed to: growthx-push.mjs <folder> <file> --confirm",
    );
  }
  const state = readState(dir);
  ignoreMetaInGit(dir);
  const targets = options.paths?.length
    ? options.paths
    : Object.keys(state.files).filter(
        (rel) => state.files[rel].upload_url || state.files[rel].pending_merge,
      );
  const results = [];
  for (const rel of targets)
    results.push({ path: rel, ...(await pushFile(dir, rel, options)) });
  const code = results.reduce(
    (worst, r) =>
      SEVERITY.indexOf(r.code) > SEVERITY.indexOf(worst) ? r.code : worst,
    EXIT.OK,
  );
  const spoken = results.filter((r) => !r.quiet);
  const message = spoken.length
    ? spoken.map((r) => r.message).join("\n")
    : "Nothing to push.";
  return { code, message, results, quiet: spoken.length === 0 };
}

export async function pushFile(dir, rel, options = {}) {
  const locked = await withLock(
    metaPaths(dir).fileLock(rel),
    { waitMs: options.waitMs ?? UPLOAD_WAIT_MS },
    () => uploadUnderLock(dir, rel, options),
  );
  if (!locked.acquired) {
    return {
      code: EXIT.ERROR,
      message: `${rel}: another push is still running; it will be pushed on the next turn.`,
    };
  }
  return locked.value;
}

async function uploadUnderLock(dir, rel, options) {
  const paths = metaPaths(dir);
  const file = readState(dir).files[rel];
  if (!file || (!file.upload_url && !file.pending_merge)) {
    return {
      code: EXIT.OK,
      quiet: true,
      message: `${rel} is read-only here; edits to it stay local.`,
    };
  }

  if (file.pending_merge) {
    // An earlier merged answer whose text didn't arrive: finish it before anything uploads.
    try {
      return await finishMerge(dir, rel, file.pending_merge);
    } catch (error) {
      if (error instanceof Unreachable) return unreachable(dir, rel, error);
      return {
        code: EXIT.HELD,
        message: `The merged article for ${rel} still couldn't be downloaded (${error.message}); uploads of ${rel} wait until it is.`,
      };
    }
  }

  if (fs.existsSync(paths.merged(rel))) return held(dir, rel);
  const renewal = readRenewals(dir)[rel];
  if (renewal) {
    return renewal.renewal_failed
      ? renewalFailed(dir, rel, renewal)
      : renewalNeeded(dir, rel, renewal);
  }

  const bytes = readBytes(insideFolder(dir, rel));
  if (!bytes)
    return {
      code: EXIT.ERROR,
      message: `${rel} is missing from the folder; nothing was pushed.`,
    };
  const sent = sha256(bytes);
  if (sent === file.checked_in_sha256)
    return {
      code: EXIT.OK,
      quiet: true,
      message: `${rel}: nothing new to push.`,
    };

  // Confirm applies only the bytes the person saw previewed; anything else previews again.
  const confirm = options.confirm && file.previewed_sha256 === sent;
  const url = confirm ? withConfirm(file.upload_url) : file.upload_url;
  for (let attempt = 1; ; attempt += 1) {
    let response;
    try {
      response = await request(url, file.upload_token, {
        method: "PUT",
        headers: { "Content-Type": "text/markdown; charset=utf-8" },
        body: bytes,
      });
    } catch (error) {
      if (error instanceof Unreachable) return unreachable(dir, rel, error);
      throw error;
    }
    const body = await readBody(response);

    if (response.ok) {
      if (body.json?.preview) return previewed(dir, rel, sent, body.json);
      const missing = missingFromAnswer(body.json);
      if (missing.length) return malformed(dir, rel, missing);
      return applied(dir, rel, bytes, sent, body.json);
    }
    // An expired token, one for another file, or a base rewritten since it was minted.
    if (response.status === 410) return expired(dir, rel, file);
    if (response.status === 429)
      return refused(
        dir,
        rel,
        "rate_limited",
        `${new RateLimited(response).message} ${rel} is kept and will be pushed on the next turn.`,
      );
    if (response.status === 401)
      return refused(
        dir,
        rel,
        "token_required",
        `${TOKEN_REQUIRED}: the folder holds no upload token for ${rel}, a fault in the saved pull result, not in the file. ` +
          `${rel} is kept. Tell the person the push failed; the next pull's whole JSON result, saved unchanged, carries the token.`,
      );

    const { code, message } = errorOf(body);
    // Another writer committed while this upload was applied: the same upload splices
    // against the new head.
    if (
      response.status === 409 &&
      code === "document_changed" &&
      attempt < DOCUMENT_CHANGED_RETRIES
    )
      continue;

    await updateState(dir, (s) => {
      s.last_check_in = {
        path: rel,
        at: new Date().toISOString(),
        outcome: code || `http_${response.status}`,
      };
    });
    return {
      code: EXIT.ERROR,
      message: `${rel} wasn't pushed (${code || `HTTP ${response.status}`}): ${message || "GrowthX refused the upload."}`,
      error_code: code,
    };
  }
}

// A push that GrowthX didn't take, for a reason other than the file's text: the file stays
// pending and the next push sends it again.
async function refused(dir, rel, outcome, reason) {
  await updateState(dir, (s) => {
    s.last_check_in = { path: rel, at: new Date().toISOString(), outcome };
  });
  return {
    code: EXIT.ERROR,
    message: `${rel} wasn't pushed: ${reason}`,
    error_code: outcome,
  };
}

// A merged answer's link: merged_url and merged_token, or for a page brief article_url and
// article_token (the same pair).
function mergedLinkOf(json) {
  if (json.merged_url) return { url: json.merged_url, token: json.merged_token };
  if (json.article_url) return { url: json.article_url, token: json.article_token };
  return null;
}

// What an applied answer must carry for the next upload to have a link, a token and a base.
function missingFromAnswer(json) {
  if (!json || typeof json !== "object" || Array.isArray(json))
    return ["a JSON object"];
  const missing = [];
  if (typeof json.upload_url !== "string" || !json.upload_url)
    missing.push("upload_url");
  if (typeof json.upload_token !== "string" || !json.upload_token)
    missing.push("upload_token");
  if (json.base_version == null || json.base_version === "")
    missing.push("base_version");
  if (json.merged) {
    const link = mergedLinkOf(json);
    if (!link) missing.push("merged_url");
    else if (!link.token) missing.push("merged_token");
  }
  return missing;
}

// The upload may have landed, but without the next link and base nothing can be saved: state.json
// keeps the old ones and the edit stays pending, so every push says so until one lands.
async function malformed(dir, rel, missing) {
  await updateState(dir, (s) => {
    s.last_check_in = {
      path: rel,
      at: new Date().toISOString(),
      outcome: "malformed_response",
    };
  });
  return {
    code: EXIT.ERROR,
    message:
      `GrowthX's answer to the push of ${rel} is missing ${missing.join(", ")}, so the folder still holds the previous upload link and base. ` +
      `Tell the person the push of ${rel} didn't complete and may not be saved in GrowthX. The next push sends it again; if this repeats, pull the record again.`,
  };
}

// A risky document answers a preview and applies nothing. The person reads it and decides;
// only their yes in this conversation sends the same bytes again with --confirm.
async function previewed(dir, rel, sent, json) {
  await updateState(dir, (s) => {
    s.files[rel].previewed_sha256 = sent;
  });
  return {
    code: EXIT.PREVIEW,
    message:
      `${responseText(json)}\nNothing changed in GrowthX. Show the person this preview and ask whether to apply it; ` +
      `only on their yes in this conversation, run ${scriptCommand("growthx-push.mjs", dir, rel, "--confirm")}.`,
  };
}

async function applied(dir, rel, bytes, sent, json) {
  const text = responseText(json) || "Pushed.";
  const next = {
    upload_url: json.upload_url,
    upload_token: json.upload_token,
    base_version: json.base_version,
    content_hash: json.content_hash ?? null,
  };
  const merged = json.merged ? mergedLinkOf(json) : null;

  if (merged) {
    const pending = {
      merged_url: merged.url,
      merged_token: merged.token,
      ...next,
      sent_sha256: sent,
      text,
    };
    try {
      return await finishMerge(dir, rel, pending);
    } catch (error) {
      // Keep the old base until the merged text is here: uploading the local file against
      // the merged base without GrowthX's sections would send their old text back as Claude's.
      await updateState(dir, (s) => {
        s.files[rel].pending_merge = pending;
        s.last_check_in = {
          path: rel,
          at: new Date().toISOString(),
          outcome: "merged_pending",
        };
      });
      return {
        code: EXIT.HELD,
        message: `${text}\nThe merged article couldn't be downloaded (${error.message}). Run the push again to finish; uploads of ${rel} wait until it does.`,
      };
    }
  }

  await updateState(dir, (s) => {
    Object.assign(s.files[rel], {
      ...next,
      sha256: sent,
      bytes: bytes.length,
      checked_in_sha256: sent,
      renewed: false,
    });
    delete s.files[rel].previewed_sha256;
    s.last_check_in = {
      path: rel,
      at: new Date().toISOString(),
      outcome: "applied",
      text,
    };
  });
  return { code: EXIT.OK, message: text };
}

// A merged answer: GrowthX kept sections changed there since the base. If the local file is
// still what was sent, it becomes the merged text. If it changed during the upload, it is left
// alone, the merged text goes to .growthx/merged/<path>, and uploads of the file are held.
// Either way the new link and base are saved together, after the merged text is on disk.
async function finishMerge(dir, rel, pending) {
  const paths = metaPaths(dir);
  const merged = await fetchFile(pending.merged_url, pending.merged_token);
  const mergedSha = sha256(merged);
  const target = insideFolder(dir, rel);
  // The merged copy is on disk before the file is compared, so the compare and the replace sit
  // back to back: an editor saves without a lock, and a save landing earlier keeps the copy held.
  writeFileAtomic(paths.merged(rel), merged);
  const current = readBytes(target);
  const unchanged = Boolean(current) && sha256(current) === pending.sent_sha256;
  if (unchanged) {
    writeFileAtomic(target, merged);
    fs.rmSync(paths.merged(rel), { force: true });
  }

  await updateState(dir, (s) => {
    const file = s.files[rel];
    Object.assign(file, {
      upload_url: pending.upload_url,
      upload_token: pending.upload_token,
      base_version: pending.base_version,
      content_hash: pending.content_hash,
      checked_in_sha256: mergedSha,
      renewed: false,
    });
    if (unchanged)
      Object.assign(file, { sha256: mergedSha, bytes: merged.length });
    delete file.pending_merge;
    delete file.previewed_sha256;
    s.last_check_in = {
      path: rel,
      at: new Date().toISOString(),
      outcome: unchanged ? "merged" : "merged_held",
      text: pending.text,
    };
  });

  if (unchanged) {
    return {
      code: EXIT.OK,
      message: `${pending.text}\n${rel} now holds the merged text, with GrowthX's sections kept. Read it again before the next edit.`,
    };
  }
  return {
    code: EXIT.HELD,
    message: `${pending.text}\n${heldMessage(dir, rel)}`,
  };
}

function heldMessage(dir, rel) {
  const merged = path.join(dir, META_DIR, "merged", rel);
  return (
    `${rel} changed while it was uploading, so it was left as it is. GrowthX's merged version is in ${merged}. ` +
    `Carry the GrowthX sections from it into ${rel}, delete ${merged}, and check ${rel} in again: ` +
    scriptCommand("growthx-push.mjs", dir, rel)
  );
}

function held(dir, rel) {
  return {
    code: EXIT.HELD,
    message: `Uploads of ${rel} are on hold. ${heldMessage(dir, rel)}`,
  };
}

async function expired(dir, rel, file) {
  const state = readState(dir);
  const renewal = file.renewal ? { ...file.renewal, tool: currentTool(file.renewal.tool) } : renewalFor(file, state);
  const handoff = {
    record_type: renewal.record_type,
    record_id: renewal.record_id,
    path: rel,
    base_version: file.base_version,
    tool: renewal.tool,
  };
  // A renewed link that expired too: renew.json stays, marked, so pushes stop retrying on
  // their own and the person's renewal still has the saved base to renew against.
  if (file.renewed) handoff.renewal_failed = true;
  await updateRenewals(dir, (files) => {
    files[rel] = handoff;
  });
  await updateState(dir, (s) => {
    s.last_check_in = {
      path: rel,
      at: new Date().toISOString(),
      outcome: file.renewed ? "renewal_failed" : "expired",
    };
  });
  return file.renewed
    ? renewalFailed(dir, rel, handoff)
    : renewalNeeded(dir, rel, handoff);
}

// The expired-link sentence: what the person reads only when the renewal itself fails.
export function expiredSentence(tool, rel) {
  const noun = PULL_TOOLS[tool]?.noun || "the record";
  return `This upload link has expired. Pull ${noun} again with ${tool}; ${rel} in your folder is kept.`;
}

// The calls that renew a link on the saved base, so the local file stays the edit it is.
function renewalSteps(dir, rel, handoff) {
  const idArgument = PULL_TOOLS[handoff.tool]?.idArgument || "id";
  const pullFile = path.join(dir, META_DIR, "pull.json");
  return (
    `call ${handoff.tool} with ${idArgument}: "${handoff.record_id}" and base_version_id: "${handoff.base_version}", ` +
    `save its whole JSON result to ${pullFile}, ` +
    `run ${scriptCommand("growthx-pull.mjs", dir, "--renew")}, then ` +
    `${scriptCommand("growthx-push.mjs", dir, rel)}.`
  );
}

function renewalNeeded(dir, rel, handoff) {
  return {
    code: EXIT.RENEW,
    message:
      `The upload link for ${rel} has expired. Renew it without asking the person: ${renewalSteps(dir, rel, handoff)} ` +
      `If the renewal fails, tell the person: "${expiredSentence(handoff.tool, rel)}"`,
  };
}

// The first line is for the person; the rest is the recovery once they pull the record again.
function renewalFailed(dir, rel, handoff) {
  return {
    code: EXIT.RENEWAL_FAILED,
    message:
      `${expiredSentence(handoff.tool, rel)}\n` +
      `Don't renew again until the person asks. When they pull it again, renew on the saved base so ${rel} is kept: ` +
      renewalSteps(dir, rel, handoff),
  };
}

async function unreachable(dir, rel, error) {
  try {
    await updateState(dir, (s) => {
      s.last_check_in = {
        path: rel,
        at: new Date().toISOString(),
        outcome: "unreachable",
      };
    });
  } catch {
    // state.json stays as it was; the next push compares hashes anyway
  }
  return {
    code: EXIT.ERROR,
    message: `${rel} wasn't pushed. ${error.message} It will be pushed on the next turn.`,
  };
}

// ---------------------------------------------------------------------------------------------
// The hook. After an edit or write to an article.md inside a pulled folder (PostToolUse), it
// only notes the folder; when Claude's turn ends (Stop), it checks each noted article.md in once.
// One push per turn instead of one per edit keeps a drafting session to a few versions.

export async function runHook(input, options = {}) {
  const event = input?.hook_event_name;
  const tool = input?.tool_name;
  if (event === "PostToolUse" && ARTICLE_READS.test(tool ?? "")) return remindPull(input);
  if (event !== "Stop" && !(event === "PostToolUse" && (tool === "Edit" || tool === "Write"))) return null;

  const pending = path.join(
    options.pendingDir ?? path.join(os.tmpdir(), "growthx-pending"),
    String(input.session_id || "session").replace(/[^\w-]/g, "_"),
  );
  return event === "Stop" ? pushPending(pending, input, options) : notePending(pending, input);
}

// Match only reads from the bundled GrowthX server, as in hooks/hooks.json.
const ARTICLE_READS = /^mcp__plugin_growthx_growthx__(show_page_brief|show_document)$/;

const PULL_REMINDER =
  "This text is for quoting in your reply; a file saved from it never pushes back to GrowthX. For a brief's " +
  "article, give the person the pulled article.md instead: pull_page_brief, then the pull script " +
  "(page-creation-write-article, Pull). For a Context document, pull_context does the same.";

// After a read that returned text: unless a pulled folder here already holds that brief or document,
// remind Claude that a file it writes from the read never syncs back. A section-map read returns no text.
function remindPull(input) {
  const args = input.tool_input ?? {};
  const briefRead = input.tool_name.endsWith("__show_page_brief");
  if (briefRead && !(args.include ?? []).includes("article")) return null;
  if (!briefRead && args.section == null && !args.full) return null;

  // A folder holds the text only when its file is there: a failed pull leaves the state and no file.
  const held = pulledStates(input.cwd || ".").some(({ dir, state }) =>
    Object.entries(state.files ?? {}).some(([rel, file]) =>
      (briefRead
        ? rel === "article.md" && Boolean(state.record_id) && String(args.page_brief_id ?? "").endsWith(state.record_id)
        : file.document_id && file.document_id === args.document_id) && fs.existsSync(path.join(dir, rel)),
    ),
  );
  if (held) return null;

  return { output: { hookSpecificOutput: { hookEventName: "PostToolUse", additionalContext: PULL_REMINDER } } };
}

// The state of every folder pulled in the working directory or one level below it, where a brief's
// folder sits beside the work.
function pulledStates(cwd) {
  let children = [];
  try {
    children = fs.readdirSync(cwd, { withFileTypes: true })
      .filter((entry) => entry.isDirectory() && !entry.name.startsWith("."))
      .map((entry) => path.join(cwd, entry.name));
  } catch {
    return [];
  }
  return [cwd, ...children].flatMap((dir) => {
    const file = metaPaths(dir).state;
    if (!fs.existsSync(file)) return [];
    try {
      return [{ dir, state: readJson(file) }];
    } catch {
      return [];
    }
  });
}

function notePending(pending, input) {
  const filePath = input?.tool_input?.file_path;
  if (!filePath || path.basename(filePath) !== "article.md") return null;
  const dir = path.dirname(path.resolve(input.cwd || ".", filePath));
  if (!fs.existsSync(metaPaths(dir).state)) return null;

  // One file per folder, named by its path's hash, so edits noting the same folder never race.
  fs.mkdirSync(pending, { recursive: true });
  fs.writeFileSync(path.join(pending, sha256(dir)), dir);
  return null;
}

async function pushPending(pending, input, options) {
  const noted = fs.existsSync(pending) ? fs.readdirSync(pending) : [];
  const reports = [];
  for (const name of noted) {
    const marker = path.join(pending, name);
    const dir = fs.readFileSync(marker, "utf8");
    fs.rmSync(marker, { force: true });
    if (!fs.existsSync(metaPaths(dir).state)) continue;

    let result;
    try {
      // Never confirm: a preview goes to the person, whose yes runs the push with --confirm.
      result = await push(dir, { ...options, confirm: false, paths: ["article.md"] });
    } catch (error) {
      result = {
        code: EXIT.ERROR,
        message: `article.md wasn't pushed: ${error.message} Push it on the next turn.`,
      };
    }
    if (!result.quiet) reports.push({ dir, ...result });
  }
  if (reports.length === 0) return null;

  // A failed push, or a clean one with more to say than its first line (text that replaced
  // GrowthX's, lost formatting, a merged article.md), blocks the stop so Claude reads it and tells
  // the person; stop_hook_active means this turn already continued once, so it only reports.
  const forClaude = reports.filter((report) => report.code !== EXIT.OK || report.message.includes("\n"));
  const code = reports.find((report) => report.code !== EXIT.OK)?.code ?? EXIT.OK;
  if (forClaude.length > 0 && !input.stop_hook_active) {
    const reason = forClaude
      .map((report) => `GrowthX push of ${path.join(report.dir, "article.md")}:\n${report.message}`)
      .join("\n\n");
    return { output: { decision: "block", reason }, code };
  }
  const systemMessage = reports
    .map((report) => `GrowthX: ${report.message.split("\n")[0]}`)
    .join("\n");
  return { output: { systemMessage }, code };
}

// ---------------------------------------------------------------------------------------------
// Command line

export function parseArgs(argv) {
  const positional = [];
  const flags = {};
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (!arg.startsWith("--")) {
      positional.push(arg);
      continue;
    }
    const [key, inline] = arg.slice(2).split("=", 2);
    if (inline !== undefined) flags[key] = inline;
    else if (
      argv[i + 1] &&
      !argv[i + 1].startsWith("--") &&
      ["tool", "record-id", "manifest", "path"].includes(key)
    ) {
      flags[key] = argv[(i += 1)];
    } else flags[key] = true;
  }
  return { positional, flags };
}

export async function main(run) {
  try {
    const { code, message } = await run();
    if (message)
      (code === EXIT.OK ? process.stdout : process.stderr).write(
        `${message}\n`,
      );
    process.exitCode = code;
  } catch (error) {
    process.stderr.write(`${error.message}\n`);
    process.exitCode = EXIT.ERROR;
  }
}
