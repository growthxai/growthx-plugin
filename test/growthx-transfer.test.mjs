// Tests for the pull and push script against a stub GrowthX that serves files and
// answers uploads the way GrowthX's upload links do. Run: bin/test
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { after, afterEach, before, beforeEach, test } from "node:test";

import {
  EXIT,
  push as pushRaw,
  expiredSentence,
  pull as pullRaw,
  readState,
  runHook as runHookRaw,
  sha256,
} from "../plugin/skills/page-creation-write-article/scripts/lib/growthx-transfer.mjs";

// The stub GrowthX listens on this machine, which the scripts reach only with this opt-in.
process.env.GROWTHX_LOCAL = "1";

// --- stub server ---------------------------------------------------------------------------
//
// GrowthX's file links: one URL, /mcp/file, for every file. A GET downloads with the file's
// download token, a PUT uploads with its upload token, each as `Authorization: Bearer`. A token
// in the URL is never read. Tokens are minted here; `uploads[].path` is the upload the token
// stands for (e.g. "/upload/1"), plus the query, so tests read which upload a push used.

let server;
let base;
let fileUrl; // the one file URL
let files; // name → body a download token serves
let tokens; // token → { kind: "download", name } | { kind: "upload", id }
let uploads; // every PUT received: { path, body }
let onUpload; // (url of the upload id, body) → { status, json } | Promise
let gates; // name → Promise: a GET of that file answers only once it resolves
let downloads; // every file name a GET asked for
let requests; // every request URL, to check no token travels in one
let rateLimited; // when true, every request answers 429
let messages; // every message the scripts produced, to check no token is in one

let minted = 0;
const mint = (grant) => {
  const token = `tok_${(minted += 1)}_${Math.random().toString(36).slice(2)}`;
  tokens[token] = grant;
  return token;
};
const downloadToken = (name) => mint({ kind: "download", name });
const uploadToken = (id) => mint({ kind: "upload", id });
// Which upload a saved upload token stands for.
const uploadIdOf = (token) => tokens[token]?.id;

const sendError = (res, status, code, headers = {}) =>
  res
    .writeHead(status, { "Content-Type": "application/json", ...headers })
    .end(JSON.stringify({ error: { code, message: `${code}.` } }));

before(async () => {
  server = http.createServer(async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const body = Buffer.concat(chunks).toString("utf8");
    const url = new URL(req.url, base);
    requests.push(req.url);
    if (url.pathname !== "/mcp/file") return res.writeHead(404).end();
    if (rateLimited)
      return sendError(res, 429, "rate_limited", { "Retry-After": "60" });
    const bearer = /^Bearer (.+)$/.exec(req.headers.authorization || "");
    if (!bearer) return sendError(res, 401, "token_required");
    const grant = tokens[bearer[1]];

    if (req.method === "GET") {
      if (grant?.kind !== "download") return res.writeHead(404).end();
      downloads.push(grant.name);
      if (gates[grant.name]) await gates[grant.name];
      if (!(grant.name in files)) return res.writeHead(404).end();
      return res
        .writeHead(200, { "Content-Type": "text/markdown" })
        .end(files[grant.name]);
    }
    if (req.method === "PUT") {
      if (grant?.kind !== "upload") return sendError(res, 410, "link_expired");
      assert.match(req.headers["content-type"], /^text\/markdown/);
      uploads.push({ path: grant.id + url.search, body });
      const { status, json } = await onUpload(
        new URL(grant.id + url.search, base),
        body,
      );
      return res
        .writeHead(status, { "Content-Type": "application/json" })
        .end(JSON.stringify(json));
    }
    res.writeHead(404).end();
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  base = `http://127.0.0.1:${server.address().port}`;
  fileUrl = `${base}/mcp/file`;
});

after(() => server.close());

let dir;
beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "growthx-folder-"));
  files = {};
  tokens = {};
  uploads = [];
  gates = {};
  downloads = [];
  requests = [];
  rateLimited = false;
  messages = [];
  onUpload = () => ({ status: 500, json: {} });
});

// Tokens are secrets: none may reach a message, a recovery command, a request URL or renew.json.
afterEach(() => {
  const renew = fs.existsSync(path.join(dir, ".growthx/renew.json"))
    ? fs.readFileSync(path.join(dir, ".growthx/renew.json"), "utf8")
    : "";
  for (const token of Object.keys(tokens)) {
    for (const message of messages)
      assert.ok(
        !message.includes(token),
        `a message carries a token:\n${message}`,
      );
    for (const url of requests)
      assert.ok(!url.includes(token), `a request URL carries a token: ${url}`);
    assert.ok(!renew.includes(token), "renew.json carries a token");
  }
});

// The scripts' entry points, recording every message they produce for the check above.
async function recorded(promise) {
  try {
    const result = await promise;
    if (result?.message) messages.push(result.message);
    const out = result?.output;
    if (out) messages.push(JSON.stringify(out));
    return result;
  } catch (error) {
    messages.push(error.message);
    throw error;
  }
}
const pull = (...args) => recorded(pullRaw(...args));
const push = (...args) => recorded(pushRaw(...args));
const runHook = (...args) => recorded(runHookRaw(...args));

// One turn through the hook: an edit to the folder's article.md, then the turn's end.
async function hookTurn(options = {}, stop = {}) {
  const pendingDir = fs.mkdtempSync(path.join(os.tmpdir(), "growthx-pending-"));
  await runHook({ hook_event_name: "PostToolUse", session_id: "turn", tool_name: "Edit", tool_input: { file_path: path.join(dir, "article.md") } }, { pendingDir });
  return runHook({ hook_event_name: "Stop", session_id: "turn", ...stop }, { ...options, pendingDir });
}

// --- helpers -------------------------------------------------------------------------------

const ARTICLE_V0 =
  "# How to price a SaaS pilot\n\n## Why pilots stall\n\nMost pilots fail on price.\n\n## Pricing models\n\nThree models.\n";

function servePull({
  article = ARTICLE_V0,
  baseVersion = "v0",
  uploadPath = "/upload/1",
  brief = "# Brief\n",
} = {}) {
  files["article.md"] = article;
  files["brief.md"] = brief;
  files["context/company-overview.md"] = "Acme checks things.\n";
  const entry = (name, extra = {}) => ({
    path: name,
    url: fileUrl,
    token: downloadToken(name),
    sha256: sha256(files[name]),
    bytes: Buffer.byteLength(files[name]),
    ...extra,
  });
  const upload = { upload_url: fileUrl, upload_token: uploadToken(uploadPath) };
  const manifest = {
    page_brief_id: "brief-1",
    app_url: "https://os.growthx.ai/acme/briefs/brief-1",
    files: [
      entry("article.md", {
        ...upload,
        base_version: baseVersion,
        content_hash: "h0",
        document_id: "doc-1",
      }),
      entry("brief.md"),
      entry("context/company-overview.md"),
    ],
    ...upload,
  };
  fs.mkdirSync(path.join(dir, ".growthx"), { recursive: true });
  fs.writeFileSync(
    path.join(dir, ".growthx/pull.json"),
    JSON.stringify(manifest),
  );
  return manifest;
}

const article = () => fs.readFileSync(path.join(dir, "article.md"), "utf8");
const writeArticle = (text) =>
  fs.writeFileSync(path.join(dir, "article.md"), text);
const applied = (n, extra = {}) => ({
  status: 200,
  json: {
    text: `Pushed: 1 section changed ("Why pilots stall").\nNext upload link: ${fileUrl}`,
    upload_url: fileUrl,
    upload_token: uploadToken(`/upload/${n}`),
    base_version: `v${n - 1}`,
    content_hash: `h${n - 1}`,
    ...extra,
  },
});

// Holds GETs of a file until the returned release() is called.
function gate(name) {
  let release;
  gates[name] = new Promise((resolve) => (release = resolve));
  return release;
}

const until = async (condition) => {
  while (!condition()) await new Promise((r) => setTimeout(r, 10));
};

async function pulledFolder() {
  servePull();
  const result = await pull(dir, { tool: "pull_page_brief" });
  assert.equal(result.code, EXIT.OK, result.message);
}

// --- pull ----------------------------------------------------------------------------------

test("pull downloads every file and records each file's hash, base and upload link", async () => {
  await pulledFolder();
  assert.equal(article(), ARTICLE_V0);
  assert.equal(
    fs.readFileSync(path.join(dir, "context/company-overview.md"), "utf8"),
    "Acme checks things.\n",
  );

  const state = readState(dir);
  assert.equal(state.tool, "pull_page_brief");
  assert.equal(state.record_type, "PageBrief");
  assert.equal(state.record_id, "brief-1");
  assert.equal(state.files["article.md"].base_version, "v0");
  assert.equal(uploadIdOf(state.files["article.md"].upload_token), "/upload/1");
  assert.equal(state.files["article.md"].checked_in_sha256, sha256(ARTICLE_V0));
  assert.equal(state.files["brief.md"].upload_url, undefined);
  assert.equal(state.files["brief.md"].upload_token, undefined);
  assert.ok(!fs.existsSync(path.join(dir, ".growthx/pull.json")));
});

test("pull keeps each file's download token, and an editable file's upload token, beside its link", async () => {
  const manifest = servePull();
  await pull(dir, { tool: "pull_page_brief" });
  const state = readState(dir);
  assert.equal(state.files["brief.md"].url, fileUrl);
  assert.equal(state.files["brief.md"].token, manifest.files[1].token);
  assert.equal(state.files["article.md"].upload_url, fileUrl);
  assert.equal(state.files["article.md"].upload_token, manifest.files[0].upload_token);
  assert.equal(state.files["article.md"].content_hash, "h0");
  assert.equal(state.files["article.md"].document_id, "doc-1");
  assert.deepEqual(requests.filter((u) => u !== "/mcp/file"), [], "no query on a download");
});

test("a pulled folder's .growthx/ ignores itself in git, so its tokens are never committed", async () => {
  execFileSync("git", ["init", "-q", dir]);
  await pulledFolder();
  assert.equal(fs.readFileSync(path.join(dir, ".growthx/.gitignore"), "utf8"), "*\n");
  const status = execFileSync("git", ["-C", dir, "status", "--porcelain", "--untracked-files=all"], {
    encoding: "utf8",
  });
  assert.doesNotMatch(status, /\.growthx/);
  assert.match(status, /article\.md/);
});

test("a .gitignore the person changed in .growthx/ keeps their lines and still ignores the token files", async () => {
  fs.mkdirSync(path.join(dir, ".growthx"), { recursive: true });
  fs.writeFileSync(path.join(dir, ".growthx/.gitignore"), "*\n!notes.md\n");
  await pulledFolder();
  assert.equal(
    fs.readFileSync(path.join(dir, ".growthx/.gitignore"), "utf8"),
    "*\n!notes.md\nstate.json\npull.json\nrenew.json\n",
  );

  await pulledFolder();
  assert.match(fs.readFileSync(path.join(dir, ".growthx/.gitignore"), "utf8"), /renew\.json\n$/);
  assert.equal(fs.readFileSync(path.join(dir, ".growthx/.gitignore"), "utf8").match(/state\.json/g).length, 1);
});

test("an article.md already in the folder and never pulled is kept, and the pull stays open", async () => {
  writeArticle("# My own draft\n");
  servePull();
  const result = await pull(dir, { tool: "pull_page_brief" });
  assert.equal(result.code, EXIT.ERROR);
  assert.match(result.message, /article\.md was already here and isn't GrowthX's copy/);
  assert.doesNotMatch(result.message, /Push it/);
  assert.equal(article(), "# My own draft\n");
  assert.ok(fs.existsSync(path.join(dir, ".growthx/pull.json")), "kept for the pull after the rename");
});

test("a fresh pull that brings back the first-pulled text on a newer base replaces the checked-in copy", async () => {
  await pulledFolder();
  onUpload = () => applied(2);
  writeArticle(`${ARTICLE_V0}\nA1\n`);
  assert.equal((await push(dir, { paths: ["article.md"] })).code, EXIT.OK);

  servePull({ baseVersion: "v3", uploadPath: "/upload/3" });
  const result = await pull(dir, { tool: "pull_page_brief" });
  assert.equal(result.code, EXIT.OK, result.message);
  assert.equal(article(), ARTICLE_V0);
  assert.equal(readState(dir).files["article.md"].base_version, "v3");
});

test("a fresh pull that takes new links for a file settles its expired-link handoff", async () => {
  await pulledFolder();
  onUpload = () => ({ status: 410, json: { error: { code: "link_expired" } } });
  writeArticle(`${ARTICLE_V0}\nA1\n`);
  assert.equal((await push(dir, { paths: ["article.md"] })).code, EXIT.RENEW);
  assert.ok(fs.existsSync(path.join(dir, ".growthx/renew.json")));

  writeArticle(ARTICLE_V0);
  servePull({ baseVersion: "v3", uploadPath: "/upload/3" });
  assert.equal((await pull(dir, { tool: "pull_page_brief" })).code, EXIT.OK);
  assert.ok(!fs.existsSync(path.join(dir, ".growthx/renew.json")));
});

test("an older pull result naming the pulled base never undoes a push", async () => {
  servePull();
  const older = fs.readFileSync(path.join(dir, ".growthx/pull.json"));
  assert.equal((await pull(dir, { tool: "pull_page_brief" })).code, EXIT.OK);
  onUpload = () => applied(2);
  writeArticle(`${ARTICLE_V0}\nA1\n`);
  await push(dir, { paths: ["article.md"] });

  fs.writeFileSync(path.join(dir, ".growthx/pull.json"), older);
  await pull(dir, { tool: "pull_page_brief" });
  assert.equal(article(), `${ARTICLE_V0}\nA1\n`);
});

test("a pull result saved without its tokens fails the download with a clear message", async () => {
  const manifest = servePull();
  for (const entry of manifest.files) delete entry.token;
  fs.writeFileSync(path.join(dir, ".growthx/pull.json"), JSON.stringify(manifest));
  const result = await pull(dir, { tool: "pull_page_brief" });
  assert.equal(result.code, EXIT.ERROR);
  assert.match(result.message, /brief\.md: .*token_required/);
  assert.match(result.message, /whole JSON result/);
  assert.ok(fs.existsSync(path.join(dir, ".growthx/pull.json")), "kept for a retry");
  assert.ok(!fs.existsSync(path.join(dir, "brief.md")));
});

test("a rate-limited pull stops at the first 429, keeps the pull result and says when to pull again", async () => {
  servePull();
  rateLimited = true;
  const result = await pull(dir, { tool: "pull_page_brief" });
  assert.equal(result.code, EXIT.ERROR);
  assert.match(result.message, /limiting requests/);
  assert.match(result.message, /60 seconds/);
  assert.equal(requests.length, 1, "no request after the 429");
  assert.ok(fs.existsSync(path.join(dir, ".growthx/pull.json")));

  rateLimited = false;
  const retried = await pull(dir, { tool: "pull_page_brief" });
  assert.equal(retried.code, EXIT.OK, retried.message);
  assert.equal(article(), ARTICLE_V0);
});

test("a context file that changed between pull and download records what arrived", async () => {
  const manifest = servePull();
  files["context/company-overview.md"] = "Acme checks more things.\n";
  await pull(dir, { tool: "pull_page_brief" });
  const recorded = readState(dir).files["context/company-overview.md"];
  assert.equal(recorded.sha256, sha256("Acme checks more things.\n"));
  assert.equal(recorded.manifest_sha256, manifest.files[2].sha256);
});

test("article.md must match its manifest hash exactly", async () => {
  servePull();
  files["article.md"] = "something else";
  const result = await pull(dir, { tool: "pull_page_brief" });
  assert.equal(result.code, EXIT.ERROR);
  assert.match(result.message, /article\.md: downloaded bytes don't match/);
  assert.ok(!fs.existsSync(path.join(dir, "article.md")));
});

test("pulling again replaces what changed in GrowthX and keeps an article with edits not pushed", async () => {
  await pulledFolder();
  writeArticle(`${ARTICLE_V0}\nA local edit.\n`);
  servePull({
    article: `${ARTICLE_V0}\nA GrowthX edit.\n`,
    baseVersion: "v5",
    brief: "# Brief, revised\n",
  });
  const result = await pull(dir, { tool: "pull_page_brief" });

  assert.equal(
    fs.readFileSync(path.join(dir, "brief.md"), "utf8"),
    "# Brief, revised\n",
  );
  assert.equal(article(), `${ARTICLE_V0}\nA local edit.\n`);
  assert.match(
    result.message,
    /article\.md has edits that aren't pushed and changed in GrowthX too/,
  );
  assert.equal(readState(dir).files["article.md"].base_version, "v0"); // still the base the edit was made on
});

test("a manifest path through a symlinked folder that leaves the pulled folder is refused", async () => {
  await pulledFolder();
  const outside = fs.mkdtempSync(path.join(os.tmpdir(), "outside-"));
  fs.symlinkSync(outside, path.join(dir, "context/linked"));
  const manifest = servePull();
  files["context/linked/escape.md"] = "escaped\n";
  manifest.files.push({
    path: "context/linked/escape.md",
    url: fileUrl,
    token: downloadToken("context/linked/escape.md"),
    sha256: sha256("escaped\n"),
    bytes: 8,
  });
  fs.writeFileSync(
    path.join(dir, ".growthx/pull.json"),
    JSON.stringify(manifest),
  );

  const result = await pull(dir, { tool: "pull_page_brief" });
  assert.equal(result.code, EXIT.ERROR);
  assert.match(
    result.message,
    /context\/linked\/escape\.md: Refusing path outside the folder/,
  );
  assert.ok(!downloads.includes("context/linked/escape.md"));
  assert.deepEqual(fs.readdirSync(outside), []);
});

test("an edit made while the download is in flight is kept, not replaced", async () => {
  await pulledFolder();
  servePull({ article: `${ARTICLE_V0}\nA GrowthX edit.\n`, baseVersion: "v5" });
  const release = gate("article.md");
  const pulling = pull(dir, { tool: "pull_page_brief" });
  await until(() => downloads.includes("article.md"));

  writeArticle(`${ARTICLE_V0}\nA local edit.\n`);
  release();
  const result = await pulling;

  assert.equal(article(), `${ARTICLE_V0}\nA local edit.\n`);
  assert.match(result.message, /article\.md has edits that aren't pushed/);
  assert.equal(readState(dir).files["article.md"].base_version, "v0");
});

test("an edit saved while the pull waits for the state lock is kept, not replaced", async () => {
  await pulledFolder();
  servePull({ article: `${ARTICLE_V0}\nA GrowthX edit.\n`, baseVersion: "v5" });
  const locks = path.join(dir, ".growthx/locks");
  const stateLock = path.join(locks, "state.lock");
  const release = gate("article.md");
  const pulling = pull(dir, { tool: "pull_page_brief" });
  await until(() => downloads.includes("article.md"));

  // Another writer holds state.json, so the pull settles article.md under its file lock and waits.
  fs.writeFileSync(
    stateLock,
    JSON.stringify({ pid: process.pid, at: new Date().toISOString() }),
  );
  release();
  await until(() => fs.existsSync(path.join(locks, "article.md.lock")));
  writeArticle(`${ARTICLE_V0}\nA local edit.\n`);
  fs.rmSync(stateLock);
  const result = await pulling;

  assert.equal(article(), `${ARTICLE_V0}\nA local edit.\n`);
  assert.match(result.message, /article\.md has edits that aren't pushed/);
  assert.equal(readState(dir).files["article.md"].base_version, "v0");
});

test("a push that lands during a pull keeps its new link and base", async () => {
  await pulledFolder();
  const edited = `${ARTICLE_V0}\nA local edit.\n`;
  writeArticle(edited);
  onUpload = () => ({
    status: 409,
    json: { error: { code: "document_locked", message: "Locked." } },
  });
  await push(dir, { paths: ["article.md"] }); // the pull reads this outcome
  onUpload = () => applied(2);
  servePull({ brief: "# Brief, revised\n" });
  const release = gate("brief.md");
  const pulling = pull(dir, { tool: "pull_page_brief" });
  await until(() => downloads.includes("brief.md"));

  assert.equal((await push(dir, { paths: ["article.md"] })).code, EXIT.OK);
  release();
  assert.equal((await pulling).code, EXIT.OK);

  const state = readState(dir);
  assert.equal(uploadIdOf(state.files["article.md"].upload_token), "/upload/2");
  assert.equal(state.files["article.md"].base_version, "v1");
  assert.equal(state.files["article.md"].checked_in_sha256, sha256(edited));
  assert.equal(state.files["brief.md"].sha256, sha256("# Brief, revised\n"));
  assert.equal(state.last_check_in.outcome, "applied");
});

test("a push that lands during the second of two held downloads keeps its new link and base", async () => {
  await pulledFolder();
  const manifest = servePull({ brief: "# Brief, revised\n" });
  files["context/company-overview.md"] = "Acme checks more things.\n";
  manifest.files[2].sha256 = sha256(files["context/company-overview.md"]);
  fs.writeFileSync(
    path.join(dir, ".growthx/pull.json"),
    JSON.stringify(manifest),
  );
  const releaseBrief = gate("brief.md");
  const releaseContext = gate("context/company-overview.md");
  const pulling = pull(dir, { tool: "pull_page_brief" });

  // article.md is current, so the pull has already settled it when the downloads start.
  await until(() => downloads.includes("brief.md"));
  releaseBrief();
  await until(() => downloads.includes("context/company-overview.md"));

  const edited = `${ARTICLE_V0}\nAn edit during the pull.\n`;
  writeArticle(edited);
  onUpload = () => applied(2);
  assert.equal((await push(dir, { paths: ["article.md"] })).code, EXIT.OK);
  releaseContext();
  assert.equal((await pulling).code, EXIT.OK);

  const state = readState(dir);
  assert.equal(uploadIdOf(state.files["article.md"].upload_token), "/upload/2");
  assert.equal(state.files["article.md"].base_version, "v1");
  assert.equal(state.files["article.md"].checked_in_sha256, sha256(edited));
  assert.equal(state.files["brief.md"].sha256, sha256("# Brief, revised\n"));
  assert.equal(
    state.files["context/company-overview.md"].sha256,
    sha256("Acme checks more things.\n"),
  );
  assert.equal(article(), edited);

  // The next push sends nothing: GrowthX already holds this text on base v1.
  const next = await push(dir, { paths: ["article.md"] });
  assert.equal(next.quiet, true);
  assert.equal(uploads.length, 1);
});

test("a partial pull keeps the pull result, and pulling again finishes it without undoing a push", async () => {
  servePull({ brief: "# Brief\n" });
  const brief = files["brief.md"];
  delete files["brief.md"]; // its download fails this time
  const partial = await pull(dir, { tool: "pull_page_brief" });
  assert.equal(partial.code, EXIT.ERROR);
  assert.match(partial.message, /Couldn't download brief\.md/);
  assert.match(partial.message, /pull again to retry/i);
  assert.ok(fs.existsSync(path.join(dir, ".growthx/pull.json")));
  assert.equal(article(), ARTICLE_V0);

  // A push between the two pulls moves article.md past the saved result.
  const edited = `${ARTICLE_V0}\nA local edit.\n`;
  writeArticle(edited);
  onUpload = () => applied(2);
  assert.equal((await push(dir, { paths: ["article.md"] })).code, EXIT.OK);

  files["brief.md"] = brief;
  const retried = await pull(dir, { tool: "pull_page_brief" });
  assert.equal(retried.code, EXIT.OK, retried.message);
  assert.equal(fs.readFileSync(path.join(dir, "brief.md"), "utf8"), brief);
  assert.ok(!fs.existsSync(path.join(dir, ".growthx/pull.json")));
  assert.equal(article(), edited);
  const file = readState(dir).files["article.md"];
  assert.equal(file.base_version, "v1");
  assert.equal(uploadIdOf(file.upload_token), "/upload/2");
  assert.equal(downloads.filter((name) => name === "article.md").length, 1);
});

test("a fresh pull of an unchanged article takes its new upload link and base", async () => {
  await pulledFolder();
  servePull({ baseVersion: "v3", uploadPath: "/upload/9" });
  const result = await pull(dir, { tool: "pull_page_brief" });
  assert.equal(result.code, EXIT.OK, result.message);

  const file = readState(dir).files["article.md"];
  assert.equal(uploadIdOf(file.upload_token), "/upload/9");
  assert.equal(file.base_version, "v3");
  assert.equal(file.renewed, undefined);
  assert.equal(article(), ARTICLE_V0);
  assert.equal(downloads.filter((name) => name === "article.md").length, 1);
});

test("a fresh pull of an unchanged article keeps a local edit and the link it was made on", async () => {
  await pulledFolder();
  writeArticle(`${ARTICLE_V0}\nA local edit.\n`);
  servePull({ baseVersion: "v3", uploadPath: "/upload/9" });
  const result = await pull(dir, { tool: "pull_page_brief" });

  assert.equal(article(), `${ARTICLE_V0}\nA local edit.\n`);
  assert.match(result.message, /article\.md has edits that aren't pushed/);
  const file = readState(dir).files["article.md"];
  assert.equal(uploadIdOf(file.upload_token), "/upload/1");
  assert.equal(file.base_version, "v0");
});

test("pulling the same result again after pushes that restore its text keeps the newer link", async () => {
  servePull();
  delete files["brief.md"]; // its download fails, so the result stays for a retry
  assert.equal(
    (await pull(dir, { tool: "pull_page_brief" })).code,
    EXIT.ERROR,
  );

  writeArticle(`${ARTICLE_V0}\nA local edit.\n`);
  onUpload = () => applied(2);
  assert.equal((await push(dir, { paths: ["article.md"] })).code, EXIT.OK);
  writeArticle(ARTICLE_V0);
  onUpload = () => applied(3);
  assert.equal((await push(dir, { paths: ["article.md"] })).code, EXIT.OK);

  files["brief.md"] = "# Brief\n";
  assert.equal(
    (await pull(dir, { tool: "pull_page_brief" })).code,
    EXIT.OK,
  );
  const file = readState(dir).files["article.md"];
  assert.equal(uploadIdOf(file.upload_token), "/upload/3");
  assert.equal(file.base_version, "v2");
});

// --- push ------------------------------------------------------------------------------

test("a push saves the next upload link and base together; an unchanged file sends nothing", async () => {
  await pulledFolder();
  onUpload = () => applied(2);
  writeArticle(
    ARTICLE_V0.replace(
      "Most pilots fail on price.",
      "73% of stalled pilots stall on price.",
    ),
  );

  const first = await push(dir, { paths: ["article.md"] });
  assert.equal(first.code, EXIT.OK);
  assert.equal(
    first.message,
    'Pushed: 1 section changed ("Why pilots stall").',
  );
  assert.equal(uploads.length, 1);
  assert.equal(uploads[0].path, "/upload/1");
  const file = readState(dir).files["article.md"];
  assert.equal(uploadIdOf(file.upload_token), "/upload/2");
  assert.equal(file.base_version, "v1");

  const second = await push(dir, { paths: ["article.md"] });
  assert.equal(second.code, EXIT.OK);
  assert.equal(second.quiet, true);
  assert.equal(uploads.length, 1);
});

test("document_changed is retried with the same upload", async () => {
  await pulledFolder();
  let calls = 0;
  onUpload = () =>
    (calls += 1) === 1
      ? {
          status: 409,
          json: {
            error: { code: "document_changed", message: "changed" },
            content_hash: "h9",
          },
        }
      : applied(2);
  writeArticle(`${ARTICLE_V0}\nMore.\n`);
  const result = await push(dir, { paths: ["article.md"] });
  assert.equal(result.code, EXIT.OK);
  assert.equal(uploads.length, 2);
  assert.equal(uploads[0].body, uploads[1].body);
});

test("a refused upload reports the server's code and keeps the link", async () => {
  await pulledFolder();
  onUpload = () => ({
    status: 409,
    json: {
      error: {
        code: "document_locked",
        message: "This document is being edited by Sam right now.",
      },
    },
  });
  writeArticle(`${ARTICLE_V0}\nMore.\n`);
  const result = await push(dir, { paths: ["article.md"] });
  assert.equal(result.code, EXIT.ERROR);
  assert.match(result.message, /document_locked/);
  assert.equal(uploadIdOf(readState(dir).files["article.md"].upload_token), "/upload/1");
});

test("an answer without the next upload link fails loudly and keeps the file pending", async () => {
  await pulledFolder();
  const edited = `${ARTICLE_V0}\nMore.\n`;
  writeArticle(edited);
  for (const json of [
    { text: "Pushed." }, // no upload_url or base_version
    "not an object",
    { upload_url: fileUrl, upload_token: uploadToken("/upload/2"), base_version: "v1", merged: true }, // merged with no link
  ]) {
    onUpload = () => ({ status: 200, json });
    const result = await push(dir, { paths: ["article.md"] });
    assert.equal(result.code, EXIT.ERROR);
    assert.match(
      result.message,
      /GrowthX's answer to the push of article\.md is missing/,
    );
    const file = readState(dir).files["article.md"];
    assert.equal(uploadIdOf(file.upload_token), "/upload/1");
    assert.equal(file.base_version, "v0");
    assert.equal(file.checked_in_sha256, sha256(ARTICLE_V0));
    assert.equal(readState(dir).last_check_in.outcome, "malformed_response");
  }

  // Nothing went quiet: the next push sends the edit again, and a full answer lands it.
  onUpload = () => applied(2);
  const retried = await push(dir);
  assert.equal(retried.code, EXIT.OK);
  assert.equal(uploads.at(-1).body, edited);
  assert.equal(readState(dir).files["article.md"].base_version, "v1");
});

// A risky document (a foundation document) answers a preview unless the upload says confirm.
const previewOrApply = (url) =>
  url.searchParams.get("confirm") === "true"
    ? applied(2)
    : {
        status: 200,
        json: {
          preview: true,
          text: 'Preview, nothing changed.\n1 section changes: "Why pilots stall".',
        },
      };

test("a risky upload answers a preview, applies nothing and never confirms by itself", async () => {
  await pulledFolder();
  onUpload = previewOrApply;
  const edited = `${ARTICLE_V0}\nMore.\n`;
  writeArticle(edited);

  const preview = await push(dir, { paths: ["article.md"] });
  assert.equal(preview.code, EXIT.PREVIEW);
  assert.match(preview.message, /Preview, nothing changed/);
  assert.match(preview.message, /Show the person this preview and ask/);
  assert.match(preview.message, /only on their yes in this conversation/);
  assert.doesNotMatch(preview.message, /^Pushed/m);

  // The hook stops Claude on the same preview and claims no push.
  const hooked = await hookTurn();
  assert.equal(hooked.code, EXIT.PREVIEW);
  assert.equal(hooked.output.decision, "block");
  assert.match(hooked.output.reason, /Preview, nothing changed[\s\S]*Show the person this preview and ask/);
  assert.equal(hooked.output.systemMessage, undefined);

  // Even a hook call carrying confirm sends none: only the person's explicit push does.
  await hookTurn({ confirm: true });
  assert.ok(uploads.every((u) => !u.path.includes("confirm")));
  const file = readState(dir).files["article.md"];
  assert.equal(file.base_version, "v0");
  assert.equal(uploadIdOf(file.upload_token), "/upload/1");
  assert.equal(file.checked_in_sha256, sha256(ARTICLE_V0));

  // The person says yes: the explicit --confirm push applies what was previewed.
  const confirmed = await push(dir, {
    paths: ["article.md"],
    confirm: true,
  });
  assert.equal(confirmed.code, EXIT.OK);
  assert.equal(uploads.at(-1).path, "/upload/1?confirm=true");
  assert.equal(uploads.at(-1).body, edited);
  assert.equal(
    readState(dir).files["article.md"].checked_in_sha256,
    sha256(edited),
  );
});

test("--confirm applies only the text that was previewed; a later edit previews again", async () => {
  await pulledFolder();
  onUpload = previewOrApply;
  writeArticle(`${ARTICLE_V0}\nMore.\n`);
  assert.equal(
    (await push(dir, { paths: ["article.md"] })).code,
    EXIT.PREVIEW,
  );

  writeArticle(`${ARTICLE_V0}\nMore, edited after the preview.\n`);
  const again = await push(dir, { paths: ["article.md"], confirm: true });
  assert.equal(again.code, EXIT.PREVIEW);
  assert.ok(uploads.every((u) => !u.path.includes("confirm")));
  assert.equal(readState(dir).files["article.md"].base_version, "v0");
});

test("--confirm without the file the person agreed to is refused", async () => {
  await pulledFolder();
  onUpload = previewOrApply;
  writeArticle(`${ARTICLE_V0}\nMore.\n`);
  await assert.rejects(
    push(dir, { confirm: true }),
    /--confirm needs the file/,
  );
  assert.equal(uploads.length, 0);
});

test("an upload sends its token as a Bearer header and never in the URL", async () => {
  await pulledFolder();
  onUpload = () => applied(2);
  writeArticle(`${ARTICLE_V0}\nMore.\n`);
  assert.equal((await push(dir, { paths: ["article.md"] })).code, EXIT.OK);
  assert.ok(requests.every((u) => u === "/mcp/file"), requests.join("\n"));
  const file = readState(dir).files["article.md"];
  assert.equal(file.upload_url, fileUrl);
  assert.equal(file.content_hash, "h1");
});

test("an upload refused for a missing token (401) says so plainly and keeps the file pending", async () => {
  await pulledFolder();
  const state = readState(dir);
  delete state.files["article.md"].upload_token;
  fs.writeFileSync(path.join(dir, ".growthx/state.json"), JSON.stringify(state));
  onUpload = () => applied(2);
  const edited = `${ARTICLE_V0}\nMore.\n`;
  writeArticle(edited);

  const result = await push(dir, { paths: ["article.md"] });
  assert.equal(result.code, EXIT.ERROR);
  assert.match(result.message, /article\.md wasn't pushed/);
  assert.match(result.message, /token_required/);
  assert.match(result.message, /article\.md is kept/);
  assert.equal(uploads.length, 0);
  assert.equal(readState(dir).files["article.md"].checked_in_sha256, sha256(ARTICLE_V0));
  assert.equal(readState(dir).last_check_in.outcome, "token_required");
  assert.ok(!fs.existsSync(path.join(dir, ".growthx/renew.json")), "not an expired link");
});

test("a rate-limited upload (429) is not retried; it says when, and the next push lands it", async () => {
  await pulledFolder();
  onUpload = () => applied(2);
  const edited = `${ARTICLE_V0}\nMore.\n`;
  writeArticle(edited);
  rateLimited = true;
  const sentBefore = requests.length;

  const limited = await push(dir, { paths: ["article.md"] });
  assert.equal(limited.code, EXIT.ERROR);
  assert.match(limited.message, /article\.md wasn't pushed/);
  assert.match(limited.message, /limiting requests/);
  assert.match(limited.message, /60 seconds/);
  assert.equal(requests.length - sentBefore, 1, "no retry");
  const file = readState(dir).files["article.md"];
  assert.equal(uploadIdOf(file.upload_token), "/upload/1");
  assert.equal(file.checked_in_sha256, sha256(ARTICLE_V0));
  assert.equal(readState(dir).last_check_in.outcome, "rate_limited");

  rateLimited = false;
  const landed = await push(dir);
  assert.equal(landed.code, EXIT.OK, landed.message);
  assert.equal(uploads.at(-1).body, edited);
});

test("an upload token GrowthX no longer accepts answers 410 and starts the renewal", async () => {
  await pulledFolder();
  delete tokens[readState(dir).files["article.md"].upload_token]; // expired, or the base was rewritten
  writeArticle(`${ARTICLE_V0}\nMore.\n`);
  const result = await push(dir, { paths: ["article.md"] });
  assert.equal(result.code, EXIT.RENEW);
  assert.equal(renewals().files["article.md"].base_version, "v0");
});

// --- AC13: one upload in flight per file ---------------------------------------------------

test("AC13 without drift: a save during an upload waits, then uploads against the new base", async () => {
  await pulledFolder();
  let release;
  const held = new Promise((resolve) => (release = resolve));
  onUpload = async (url) => {
    if (url.pathname === "/upload/1") {
      await held;
      return applied(2);
    }
    return applied(3);
  };

  writeArticle(`${ARTICLE_V0}\nA1\n`);
  const first = push(dir, { paths: ["article.md"] });
  while (uploads.length === 0) await new Promise((r) => setTimeout(r, 10));

  writeArticle(`${ARTICLE_V0}\nA1\nA2\n`);
  const second = push(dir, { paths: ["article.md"] });
  await new Promise((r) => setTimeout(r, 150));
  assert.equal(uploads.length, 1, "the second upload waits for the first");

  release();
  assert.equal((await first).code, EXIT.OK);
  assert.equal((await second).code, EXIT.OK);
  assert.deepEqual(
    uploads.map((u) => u.path),
    ["/upload/1", "/upload/2"],
  );
  assert.equal(uploads[1].body, `${ARTICLE_V0}\nA1\nA2\n`);
  assert.equal(readState(dir).files["article.md"].base_version, "v2");
});

test("AC13 with drift: the newer local file is kept, the merged text is held aside, and uploads stop", async () => {
  await pulledFolder();
  const mergedText = `${ARTICLE_V0.replace("Three models.", "Four models, says GrowthX.")}\nA1\n`;
  files["merged-1"] = mergedText;
  let release;
  const held = new Promise((resolve) => (release = resolve));
  onUpload = async (url) => {
    if (url.pathname === "/upload/1") {
      await held;
      return applied(2, {
        merged: true,
        article_url: fileUrl,
        article_token: downloadToken("merged-1"),
        text: 'Pushed: 2 sections changed.\n"Pricing models" had changed in GrowthX since your last pull.',
      });
    }
    return applied(3);
  };

  writeArticle(`${ARTICLE_V0}\nA1\n`);
  const first = push(dir, { paths: ["article.md"] });
  while (uploads.length === 0) await new Promise((r) => setTimeout(r, 10));
  writeArticle(`${ARTICLE_V0}\nA1\nA2\n`);
  const second = push(dir, { paths: ["article.md"] });
  release();

  assert.equal((await first).code, EXIT.HELD);
  const secondResult = await second;
  assert.equal(secondResult.code, EXIT.HELD);
  assert.equal(uploads.length, 1, "no upload while the merged copy waits");
  assert.equal(article(), `${ARTICLE_V0}\nA1\nA2\n`);
  const mergedCopy = path.join(dir, ".growthx/merged/article.md");
  assert.equal(fs.readFileSync(mergedCopy, "utf8"), mergedText);
  assert.equal(readState(dir).files["article.md"].base_version, "v1");

  // Claude carries the GrowthX section in and removes the merged copy; the next upload goes
  // against the merged base.
  writeArticle(`${mergedText}A2\n`);
  fs.rmSync(mergedCopy);
  const third = await push(dir, { paths: ["article.md"] });
  assert.equal(third.code, EXIT.OK);
  assert.equal(uploads.at(-1).path, "/upload/2");
});

test("AC10: a merged answer over an unchanged file writes the merged article before the next upload", async () => {
  await pulledFolder();
  const mergedText = `${ARTICLE_V0.replace("Three models.", "Four models, says GrowthX.")}\nA1\n`;
  files["merged-1"] = mergedText;
  onUpload = (url) =>
    url.pathname === "/upload/1"
      ? applied(2, { merged: true, article_url: fileUrl, article_token: downloadToken("merged-1") })
      : applied(3);
  writeArticle(`${ARTICLE_V0}\nA1\n`);
  const result = await push(dir, { paths: ["article.md"] });
  assert.equal(result.code, EXIT.OK);
  assert.equal(article(), mergedText);
  assert.match(result.message, /now holds the merged text/);

  writeArticle(`${mergedText}A3\n`);
  await push(dir, { paths: ["article.md"] });
  assert.equal(uploads.at(-1).path, "/upload/2");
  assert.match(uploads.at(-1).body, /Four models, says GrowthX\./);
});

test("a merged answer whose text doesn't download keeps the old base and holds uploads", async () => {
  await pulledFolder();
  onUpload = () =>
    applied(2, { merged: true, merged_url: fileUrl, merged_token: downloadToken("missing") });
  writeArticle(`${ARTICLE_V0}\nA1\n`);
  const result = await push(dir, { paths: ["article.md"] });
  assert.equal(result.code, EXIT.HELD);
  const file = readState(dir).files["article.md"];
  assert.equal(file.base_version, "v0");
  assert.equal(uploadIdOf(file.pending_merge.upload_token), "/upload/2");

  files["missing"] = `${ARTICLE_V0}\nA1\nGrowthX\n`;
  const retry = await push(dir, { paths: ["article.md"] });
  assert.equal(retry.code, EXIT.OK);
  assert.equal(uploads.length, 1);
  assert.equal(readState(dir).files["article.md"].base_version, "v1");
});

// --- AC15: the 410 handoff -----------------------------------------------------------------

test("AC15: a 410 writes renew.json, the renewal keeps the saved base, and the retry lands", async () => {
  await pulledFolder();
  onUpload = (url) =>
    url.pathname === "/upload/1"
      ? { status: 410, json: { error: { code: "link_expired" } } }
      : applied(8);
  writeArticle(`${ARTICLE_V0}\nA1\n`);

  const expired = await push(dir, { paths: ["article.md"] });
  assert.equal(expired.code, EXIT.RENEW);
  const renew = JSON.parse(
    fs.readFileSync(path.join(dir, ".growthx/renew.json"), "utf8"),
  ).files["article.md"];
  assert.deepEqual(renew, {
    record_type: "PageBrief",
    record_id: "brief-1",
    path: "article.md",
    base_version: "v0",
    tool: "pull_page_brief",
  });
  assert.match(
    expired.message,
    /call pull_page_brief with page_brief_id: "brief-1" and base_version_id: "v0"/,
  );

  // Until the link is renewed, a push doesn't upload with the expired one.
  assert.equal(
    (await push(dir, { paths: ["article.md"] })).code,
    EXIT.RENEW,
  );
  assert.equal(uploads.length, 1);

  // The skill renews through the tool with the saved base; the local file is kept.
  servePull({ baseVersion: "v0", uploadPath: "/upload/7" });
  const renewed = await pull(dir, { renew: true });
  assert.equal(renewed.code, EXIT.OK);
  assert.equal(article(), `${ARTICLE_V0}\nA1\n`);
  assert.ok(!fs.existsSync(path.join(dir, ".growthx/renew.json")));

  const retried = await push(dir, { paths: ["article.md"] });
  assert.equal(retried.code, EXIT.OK);
  assert.equal(uploads.at(-1).path, "/upload/7");
  assert.equal(readState(dir).files["article.md"].renewed, false);
});

// A Context folder: two editable documents, each renewed on its own through pull_document.
async function contextCheckedOut() {
  files["icp.md"] = "# ICP\n\nWho we sell to.\n";
  files["overview.md"] = "# Overview\n\nAcme checks things.\n";
  const entry = (name, id) => ({
    path: name,
    url: fileUrl,
    token: downloadToken(name),
    sha256: sha256(files[name]),
    bytes: Buffer.byteLength(files[name]),
    document_id: id,
    base_version: "b0",
    content_hash: `${id}-h0`,
    upload_url: fileUrl,
    upload_token: uploadToken(`/upload/${id}`),
  });
  fs.mkdirSync(path.join(dir, ".growthx"), { recursive: true });
  fs.writeFileSync(
    path.join(dir, ".growthx/pull.json"),
    JSON.stringify({
      workspace: "acme",
      files: [entry("icp.md", "icp"), entry("overview.md", "ov")],
    }),
  );
  assert.equal((await pull(dir, { tool: "pull_context" })).code, EXIT.OK);
}

// What pull_document answers for one document, renewed on the saved base.
function documentRenewal(id, name, uploadPath) {
  fs.writeFileSync(
    path.join(dir, ".growthx/pull.json"),
    JSON.stringify({
      path: "content.md",
      url: fileUrl,
      token: downloadToken(name),
      sha256: sha256(files[name]),
      bytes: Buffer.byteLength(files[name]),
      document_id: id,
      base_version: "b0",
      content_hash: `${id}-h0`,
      upload_url: fileUrl,
      upload_token: uploadToken(uploadPath),
    }),
  );
}

const renewals = () => {
  const file = path.join(dir, ".growthx/renew.json");
  return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : null;
};

test("two expired documents each keep their renewal until it is renewed", async () => {
  await contextCheckedOut();
  onUpload = (url) =>
    url.pathname.endsWith("-2")
      ? applied(2)
      : { status: 410, json: { error: { code: "link_expired" } } };
  fs.appendFileSync(path.join(dir, "icp.md"), "Mid-market teams.\n");
  fs.appendFileSync(path.join(dir, "overview.md"), "And more.\n");

  assert.equal((await push(dir)).code, EXIT.RENEW);
  assert.deepEqual(Object.keys(renewals().files).sort(), [
    "icp.md",
    "overview.md",
  ]);
  assert.equal(renewals().files["icp.md"].record_id, "icp");
  assert.equal(renewals().files["overview.md"].record_id, "ov");

  documentRenewal("icp", "icp.md", "/upload/icp-2");
  assert.equal((await pull(dir, { renew: true })).code, EXIT.OK);
  assert.deepEqual(Object.keys(renewals().files), ["overview.md"]);
  assert.equal((await push(dir, { paths: ["icp.md"] })).code, EXIT.OK);
  assert.equal(uploads.at(-1).path, "/upload/icp-2");

  // overview.md still waits for its own renewal and uploads nothing until then.
  const sent = uploads.length;
  assert.equal(
    (await push(dir, { paths: ["overview.md"] })).code,
    EXIT.RENEW,
  );
  assert.equal(uploads.length, sent);

  documentRenewal("ov", "overview.md", "/upload/ov-2");
  assert.equal((await pull(dir, { renew: true })).code, EXIT.OK);
  assert.equal(renewals(), null);
  assert.equal((await push(dir, { paths: ["overview.md"] })).code, EXIT.OK);
  assert.equal(uploads.at(-1).path, "/upload/ov-2");
});

test("a failed renewal stays marked when another document expires", async () => {
  await contextCheckedOut();
  onUpload = () => ({ status: 410, json: { error: { code: "link_expired" } } });
  fs.appendFileSync(path.join(dir, "icp.md"), "Mid-market teams.\n");
  assert.equal((await push(dir, { paths: ["icp.md"] })).code, EXIT.RENEW);
  documentRenewal("icp", "icp.md", "/upload/icp-x");
  await pull(dir, { renew: true });
  assert.equal(
    (await push(dir, { paths: ["icp.md"] })).code,
    EXIT.RENEWAL_FAILED,
  );

  fs.appendFileSync(path.join(dir, "overview.md"), "And more.\n");
  assert.equal(
    (await push(dir, { paths: ["overview.md"] })).code,
    EXIT.RENEW,
  );
  assert.equal(renewals().files["icp.md"].renewal_failed, true);

  const sent = uploads.length;
  assert.equal(
    (await push(dir, { paths: ["icp.md"] })).code,
    EXIT.RENEWAL_FAILED,
  );
  assert.equal(uploads.length, sent, "the failed renewal doesn't upload again");
});

test("the recovery commands pass a folder name with $(...) and backticks through the shell as is", async () => {
  dir = path.join(dir, "acme $(touch pwned) `touch pwned2` it's");
  fs.mkdirSync(dir);
  await pulledFolder();
  onUpload = () => ({ status: 410, json: { error: { code: "link_expired" } } });
  writeArticle(`${ARTICLE_V0}\nA1\n`);
  const { message } = await push(dir, { paths: ["article.md"] });
  const [, pullCommand, pushCommand] = message.match(
    /run (node .+? --renew), then (node .+?)\. If the renewal fails/,
  );

  // The shell sees each command's arguments; printf stands in for node and prints them back.
  const sandbox = fs.mkdtempSync(path.join(os.tmpdir(), "shell-"));
  const argsOf = (command) =>
    execFileSync("sh", ["-c", command.replace(/^node /, "printf '%s\\n' ")], {
      cwd: sandbox,
      encoding: "utf8",
    })
      .trimEnd()
      .split("\n");
  assert.deepEqual(argsOf(pullCommand).slice(1), [dir, "--renew"]);
  assert.deepEqual(argsOf(pushCommand).slice(1), [dir, "article.md"]);
  assert.match(argsOf(pullCommand)[0], /growthx-pull\.mjs$/);
  assert.deepEqual(fs.readdirSync(sandbox), []);
});

test("a folder pulled before pull and push renews through the tool that replaced its saved one", async () => {
  await pulledFolder();
  const stateFile = path.join(dir, ".growthx", "state.json");
  const state = JSON.parse(fs.readFileSync(stateFile, "utf8"));
  const article = state.files["article.md"];
  fs.writeFileSync(stateFile, JSON.stringify({
    ...state,
    tool: "check_out_page_brief",
    files: { ...state.files, "article.md": { ...article, renewal: { ...article.renewal, tool: "check_out_page_brief" } } },
  }));
  onUpload = () => ({ status: 410, json: { error: { code: "link_expired" } } });
  writeArticle(`${ARTICLE_V0}\nA1\n`);

  const { code, message } = await push(dir, { paths: ["article.md"] });
  assert.equal(code, EXIT.RENEW);
  assert.match(message, /call pull_page_brief with page_brief_id: "brief-1"/);
  assert.doesNotMatch(message, /check_out_/);
  const renew = JSON.parse(fs.readFileSync(path.join(dir, ".growthx", "renew.json"), "utf8"));
  assert.equal(renew.files["article.md"].tool, "pull_page_brief");
});

test("AC15b: after a push, a renewal uses the base the file was last pushed against", async () => {
  await pulledFolder();
  onUpload = (url) =>
    url.pathname === "/upload/1"
      ? applied(2)
      : { status: 410, json: { error: { code: "link_expired" } } };
  writeArticle(`${ARTICLE_V0}\nA1\n`);
  await push(dir, { paths: ["article.md"] });
  writeArticle(`${ARTICLE_V0}\nA1\nB\n`);
  await push(dir, { paths: ["article.md"] });
  const renew = JSON.parse(
    fs.readFileSync(path.join(dir, ".growthx/renew.json"), "utf8"),
  ).files["article.md"];
  assert.equal(renew.base_version, "v1");
});

test("a renewal that comes back on another base is refused", async () => {
  await pulledFolder();
  onUpload = () => ({ status: 410, json: { error: { code: "link_expired" } } });
  writeArticle(`${ARTICLE_V0}\nA1\n`);
  await push(dir, { paths: ["article.md"] });
  servePull({ baseVersion: "v9", uploadPath: "/upload/7" });
  await assert.rejects(
    pull(dir, { renew: true }),
    /came back on base v9, not v0/,
  );
});

test("when the renewed link expires too, the person reads the expired-link sentence", async () => {
  await pulledFolder();
  onUpload = () => ({ status: 410, json: { error: { code: "link_expired" } } });
  writeArticle(`${ARTICLE_V0}\nA1\n`);
  await push(dir, { paths: ["article.md"] });
  servePull({ baseVersion: "v0", uploadPath: "/upload/7" });
  await pull(dir, { renew: true });

  const failed = await push(dir, { paths: ["article.md"] });
  assert.equal(failed.code, EXIT.RENEWAL_FAILED);
  assert.equal(
    failed.message.split("\n")[0],
    "This upload link has expired. Pull the brief again with pull_page_brief; article.md in your folder is kept.",
  );
  assert.equal(
    expiredSentence("pull_document", "ideal-customer-profile.md"),
    "This upload link has expired. Pull the document again with pull_document; ideal-customer-profile.md in your folder is kept.",
  );
});

test("an unreachable GrowthX names the network setting and keeps the file for the next turn", async () => {
  await pulledFolder();
  const state = readState(dir);
  state.files["article.md"].upload_url = "http://127.0.0.1:1/upload/1";
  fs.writeFileSync(
    path.join(dir, ".growthx/state.json"),
    JSON.stringify(state),
  );
  writeArticle(`${ARTICLE_V0}\nA1\n`);
  const result = await push(dir, { paths: ["article.md"] });
  assert.equal(result.code, EXIT.ERROR);
  assert.match(result.message, /network access to os\.growthx\.ai/);
  assert.equal(readState(dir).last_check_in.outcome, "unreachable");
});

test("after the renewed link expires too, a renewal on the saved base recovers and the edit lands", async () => {
  await pulledFolder();
  onUpload = (url) =>
    url.pathname === "/upload/9"
      ? applied(9)
      : { status: 410, json: { error: { code: "link_expired" } } };
  const edited = `${ARTICLE_V0}\nA1\n`;
  writeArticle(edited);
  await push(dir, { paths: ["article.md"] });
  servePull({ baseVersion: "v0", uploadPath: "/upload/7" });
  await pull(dir, { renew: true });
  const failed = await push(dir, { paths: ["article.md"] });
  assert.equal(failed.code, EXIT.RENEWAL_FAILED);
  assert.match(
    failed.message,
    /call pull_page_brief with page_brief_id: "brief-1" and base_version_id: "v0".*--renew/s,
  );

  // Until the person's renewal, pushes say the same and upload nothing.
  const uploaded = uploads.length;
  assert.equal(
    (await push(dir, { paths: ["article.md"] })).code,
    EXIT.RENEWAL_FAILED,
  );
  assert.equal(uploads.length, uploaded);

  // The person pulls the brief again: the renewal on the saved base keeps the edit.
  servePull({ baseVersion: "v0", uploadPath: "/upload/9" });
  assert.equal((await pull(dir, { renew: true })).code, EXIT.OK);
  assert.equal(article(), edited);
  assert.ok(!fs.existsSync(path.join(dir, ".growthx/renew.json")));

  const landed = await push(dir, { paths: ["article.md"] });
  assert.equal(landed.code, EXIT.OK, landed.message);
  assert.equal(uploads.at(-1).path, "/upload/9");
  assert.equal(uploads.at(-1).body, edited);
  const file = readState(dir).files["article.md"];
  assert.equal(file.renewed, false);
  assert.equal(file.checked_in_sha256, sha256(edited));
});

test("a token is never sent to a link that isn't GrowthX's", async () => {
  await pulledFolder();
  const state = readState(dir);
  state.files["article.md"].upload_url = "https://attacker.example/mcp/file";
  fs.writeFileSync(path.join(dir, ".growthx", "state.json"), JSON.stringify(state));
  writeArticle(`${ARTICLE_V0}\nA1\n`);

  await assert.rejects(push(dir, { paths: ["article.md"] }), /is not a GrowthX link, so its token was not sent/);
  assert.equal(uploads.length, 0);
});

test("a link on this machine gets no token without the local opt-in", async () => {
  await pulledFolder();
  writeArticle(`${ARTICLE_V0}\nA1\n`);
  delete process.env.GROWTHX_LOCAL;
  try {
    await assert.rejects(push(dir, { paths: ["article.md"] }), /is not a GrowthX link, so its token was not sent/);
  } finally {
    process.env.GROWTHX_LOCAL = "1";
  }
  assert.equal(uploads.length, 0);
});

test("replaying an older result never marks a local revert as pushed", async () => {
  servePull();
  const older = fs.readFileSync(path.join(dir, ".growthx/pull.json"));
  assert.equal((await pull(dir, { tool: "pull_page_brief" })).code, EXIT.OK);
  onUpload = () => applied(2);
  writeArticle(`${ARTICLE_V0}\nB\n`);
  assert.equal((await push(dir, { paths: ["article.md"] })).code, EXIT.OK);
  const afterPush = readState(dir).files["article.md"];

  writeArticle(ARTICLE_V0);
  fs.writeFileSync(path.join(dir, ".growthx/pull.json"), older);
  await pull(dir, { tool: "pull_page_brief" });

  const file = readState(dir).files["article.md"];
  assert.equal(file.base_version, afterPush.base_version);
  assert.equal(file.checked_in_sha256, afterPush.checked_in_sha256);
  assert.equal(file.upload_token, afterPush.upload_token);
  assert.equal(article(), ARTICLE_V0);

  await push(dir, { paths: ["article.md"] });
  assert.equal(uploads.at(-1).body, ARTICLE_V0);
});

// --- the hook ------------------------------------------------------------------------------

const bundledRead = (tool) => `mcp__plugin_growthx_growthx__${tool}`;
const otherReads = [
  "mcp__other__show_page_brief",
  "mcp__other__show_document",
  "mcp__claude_ai_GrowthOS_by_GrowthX__show_page_brief",
  "mcp__growthx__show_document",
  "mcp__plugin_other_growthx__show_document",
  bundledRead("show_document_preview"),
];

test("the installed read matcher allows only the two bundled GrowthX reads", () => {
  const config = JSON.parse(fs.readFileSync(new URL("../plugin/hooks/hooks.json", import.meta.url), "utf8"));
  const matches = (tool) => config.hooks.PostToolUse.some(({ matcher }) => new RegExp(matcher).test(tool));

  for (const tool of ["show_page_brief", "show_document"]) assert.equal(matches(bundledRead(tool)), true, tool);
  for (const tool of otherReads) assert.equal(matches(tool), false, tool);
  assert.equal(matches("Edit"), true);
  assert.equal(matches("Write"), true);
});

test("the hook handler ignores other MCP tools without noting or uploading an article", async () => {
  await pulledFolder();
  const pendingDir = fs.mkdtempSync(path.join(os.tmpdir(), "growthx-pending-"));
  writeArticle(`${ARTICLE_V0}\nA1\n`);
  for (const tool_name of otherReads) {
    assert.equal(await runHook({
      hook_event_name: "PostToolUse", session_id: "other", tool_name,
      tool_input: {
        page_brief_id: "another-brief", include: ["article"], document_id: "another-doc", full: true,
        file_path: path.join(dir, "article.md"),
      },
      cwd: dir,
    }, { pendingDir }), null, tool_name);
  }

  assert.deepEqual(fs.readdirSync(pendingDir), []);
  assert.equal(await runHook({ hook_event_name: "Stop", session_id: "other" }, { pendingDir }), null);
  assert.equal(uploads.length, 0);
});

test("the hook pushes an article.md edited several times once, when the turn ends", async () => {
  await pulledFolder();
  onUpload = () => applied(2);
  const pendingDir = fs.mkdtempSync(path.join(os.tmpdir(), "growthx-pending-"));
  const edit = { hook_event_name: "PostToolUse", session_id: "s1", tool_name: "Edit", tool_input: { file_path: path.join(dir, "article.md") } };

  for (const line of ["A1", "A2", "A3"]) {
    writeArticle(`${ARTICLE_V0}\n${line}\n`);
    assert.equal(await runHook(edit, { pendingDir }), null);
  }
  assert.equal(uploads.length, 0);

  const result = await runHook({ hook_event_name: "Stop", session_id: "s1", stop_hook_active: false }, { pendingDir });
  assert.equal(uploads.length, 1);
  assert.equal(uploads[0].body, `${ARTICLE_V0}\nA3\n`);
  assert.equal(result.output.decision, undefined);
  assert.equal(result.output.systemMessage, 'GrowthX: Pushed: 1 section changed ("Why pilots stall").');

  assert.equal(await runHook({ hook_event_name: "Stop", session_id: "s1" }, { pendingDir }), null);
  assert.equal(uploads.length, 1);
});

test("a result Claude must act on blocks the stop once, then only reports", async () => {
  await pulledFolder();
  onUpload = previewOrApply;
  writeArticle(`${ARTICLE_V0}\nMore.\n`);

  const blocked = await hookTurn();
  assert.equal(blocked.output.decision, "block");

  const reported = await hookTurn({}, { stop_hook_active: true });
  assert.equal(reported.output.decision, undefined);
  assert.match(reported.output.systemMessage, /^GrowthX: /);
});

test("a clean push with more to say than its first line still reaches Claude", async () => {
  await pulledFolder();
  files["merged-1"] = `${ARTICLE_V0.replace("Three models.", "Four models, says GrowthX.")}\nA1\n`;
  onUpload = () => applied(2, { merged: true, article_url: fileUrl, article_token: downloadToken("merged-1") });
  writeArticle(`${ARTICLE_V0}\nA1\n`);

  const result = await hookTurn();
  assert.equal(result.code, EXIT.OK);
  assert.equal(result.output.decision, "block");
  assert.match(result.output.reason, /now holds the merged text/);
});

test("the hook reminds Claude to pull after reading a brief's article with no folder here", async () => {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), "growthx-cwd-"));
  const read = (tool_name, tool_input) => runHook({ hook_event_name: "PostToolUse", tool_name, tool_input, cwd });

  const reminded = await read(bundledRead("show_page_brief"), { page_brief_id: "brief-1", include: ["article"] });
  assert.equal(reminded.output.hookSpecificOutput.hookEventName, "PostToolUse");
  assert.match(reminded.output.hookSpecificOutput.additionalContext, /pull_page_brief/);

  assert.equal(await read(bundledRead("show_page_brief"), { page_brief_id: "brief-1" }), null);
  assert.equal(await read(bundledRead("show_document"), { document_id: "doc-9" }), null);
  assert.match(
    (await read(bundledRead("show_document"), { document_id: "doc-9", full: true })).output.hookSpecificOutput.additionalContext,
    /pushes back/,
  );
  assert.ok(await read(bundledRead("show_document"), { document_id: "doc-9", section: "Intro" }));
});

test("the hook stays quiet when a pulled folder here holds the brief or the document", async () => {
  await pulledFolder();
  const state = readState(dir);
  const documentId = Object.values(state.files).find((file) => file.document_id)?.document_id;
  const read = (tool_name, tool_input) =>
    runHook({ hook_event_name: "PostToolUse", tool_name, tool_input, cwd: path.dirname(dir) });

  assert.equal(await read(bundledRead("show_page_brief"), { page_brief_id: state.record_id, include: ["article"] }), null);
  assert.equal(await read(bundledRead("show_page_brief"), { page_brief_id: `gid://atlas/PageBrief/${state.record_id}`, include: ["article"] }), null);
  assert.equal(documentId, "doc-1");
  assert.equal(await read(bundledRead("show_document"), { document_id: documentId, full: true }), null);
  assert.ok(await read(bundledRead("show_page_brief"), { page_brief_id: "another-brief", include: ["article"] }));

  // The folder itself as the working directory: its parent is the shared temp dir, where other tests' folders hold this brief.
  fs.rmSync(path.join(dir, "article.md"));
  const missing = await runHook({
    hook_event_name: "PostToolUse", tool_name: bundledRead("show_page_brief"), tool_input: { page_brief_id: state.record_id, include: ["article"] }, cwd: dir,
  });
  assert.ok(missing, "a folder with no article.md holds nothing");
});

test("the hook ignores other files, folders that aren't pulled, and other sessions", async () => {
  await pulledFolder();
  const pendingDir = fs.mkdtempSync(path.join(os.tmpdir(), "growthx-pending-"));
  const loose = fs.mkdtempSync(path.join(os.tmpdir(), "loose-"));
  for (const file of [path.join(dir, "brief.md"), path.join(loose, "article.md")]) {
    assert.equal(await runHook({ hook_event_name: "PostToolUse", session_id: "s1", tool_name: "Write", tool_input: { file_path: file } }, { pendingDir }), null);
  }
  writeArticle(`${ARTICLE_V0}\nA1\n`);
  await runHook({ hook_event_name: "PostToolUse", session_id: "s2", tool_name: "Write", tool_input: { file_path: path.join(dir, "article.md") } }, { pendingDir });

  assert.equal(await runHook({ hook_event_name: "Stop", session_id: "s1" }, { pendingDir }), null);
  assert.equal(uploads.length, 0);
});
