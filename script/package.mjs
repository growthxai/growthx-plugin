#!/usr/bin/env node
// Builds the OpenAI (ChatGPT and Codex) package from the Claude plugin in plugin/.
//
//   bin/package             build dist/openai/growthx/ and dist/growthx-openai.zip; warnings print
//   bin/release             the same, and any warning fails the build
//   bin/package --no-zip    skip the ZIP
//
// plugin/ is the Claude plugin and needs no build. The OpenAI package is the portable Agent
// Plugins layout: root plugin.json and mcp.json, skills/ and assets/, and no hooks (a plugin with
// lifecycle hooks can't be submitted to the OpenAI directory). OpenAI-only metadata lives in
// openai.json; the listing URLs Claude's directory also reads stay in .claude-plugin/plugin.json.
//
// The build also writes plugin/.codex-plugin/plugin.json, the native manifest that ChatGPT
// workspace import and Codex read from the plugin folder ahead of .claude-plugin/plugin.json.
// It is committed, because an import reads the branch, not a build: a stale one is a warning,
// so the release build in CI fails until the regenerated file is committed.
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const PLUGIN_SCHEMA =
  "https://agent-plugins.org/schemas/1.0.0/plugin.schema.json";
const MCP_SCHEMA = "https://agent-plugins.org/schemas/1.0.0/mcp.schema.json";

// Limits from developers.openai.com/plugins/deploy/submission and .../submission-errors.
const LIMITS = {
  name: 64,
  displayName: 30,
  shortDescription: 30,
  longDescription: 4000,
  description: 4000,
  developerName: 80,
  capabilities: 20,
  capability: 120,
  defaultPrompts: 3,
  defaultPrompt: 128,
  url: 1024,
  skillDescription: 1024,
  skillIdentity: 64,
  imageBytes: 5 * 1024 * 1024,
  imageMinPx: 48,
  imageMaxPx: 4096,
  memberBytes: 100 * 1024 * 1024,
  totalBytes: 512 * 1024 * 1024,
  pathSegments: 20,
};

const CATEGORIES = [
  "Productivity",
  "Creativity",
  "Developer Tools",
  "Business & Operations",
  "Data & Analytics",
  "Communication",
  "Education & Research",
  "Security",
  "Finance",
  "Healthcare",
  "Travel",
  "Entertainment",
  "Other",
];

// Required for MCP review. They live in openai.json only: Claude's plugin.json has no listing-URL
// keys, and claude.ai strips unknown ones on sync.
const LISTING_URLS = [
  "websiteURL",
  "supportURL",
  "privacyPolicyURL",
  "termsOfServiceURL",
];

const SECRET_PATTERNS = [
  [/sk-[A-Za-z0-9_-]{20,}/, "an API key (sk-...)"],
  [/gh[pousr]_[A-Za-z0-9]{30,}/, "a GitHub token"],
  [/AKIA[0-9A-Z]{16}/, "an AWS access key"],
  [/xox[abprs]-[A-Za-z0-9-]{10,}/, "a Slack token"],
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----/, "a private key"],
  [
    /["']?(client_?secret|api_?key|access_?token|password)["']?\s*[:=]\s*["'][^"'\s]{12,}["']/i,
    "a hard-coded credential",
  ],
];

// The interface keys the native manifest accepts. supportURL is not one: it goes to the
// directory submission only, through the portable package.
const NATIVE_INTERFACE_KEYS = [
  "displayName",
  "shortDescription",
  "longDescription",
  "developerName",
  "category",
  "capabilities",
  "websiteURL",
  "privacyPolicyURL",
  "termsOfServiceURL",
  "brandColor",
  "composerIcon",
  "logo",
  "logoDark",
  "screenshots",
  "defaultPrompt",
];
const NATIVE_MANIFEST = ".codex-plugin/plugin.json";

const isTodo = (value) =>
  typeof value === "string" && /^\s*TODO\b/i.test(value);
const readJson = (file) => JSON.parse(fs.readFileSync(file, "utf8"));

export function build({
  root = process.cwd(),
  outDir,
  release = false,
  zip = true,
} = {}) {
  outDir ??= path.join(root, "dist");
  const errors = [];
  const warnings = [];
  const warn = (message) => warnings.push(message);
  const fail = (message) => errors.push(message);

  const claude = readJson(path.join(root, ".claude-plugin/plugin.json"));
  const claudeMcp = readJson(path.join(root, ".mcp.json"));
  const openaiFile = path.join(root, "openai.json");
  const openai = fs.existsSync(openaiFile) ? readJson(openaiFile) : {};
  if (!fs.existsSync(openaiFile))
    warn("openai.json is missing: the package has no listing metadata.");

  const name = claude.name;
  const pluginDir = path.join(outDir, "openai", name);
  fs.rmSync(path.join(outDir, "openai"), { recursive: true, force: true });
  fs.rmSync(path.join(outDir, `${name}-openai.zip`), { force: true });
  fs.mkdirSync(pluginDir, { recursive: true });

  // plugin.json
  const interfaceFields = {};
  const todo = new Set();
  for (const [key, value] of Object.entries(openai.interface ?? {})) {
    if (isTodo(value)) todo.add(key);
    if (isTodo(value))
      warn(
        `openai.json interface.${key} is a TODO: ${value.replace(/^\s*TODO:?\s*/i, "")}`,
      );
    else interfaceFields[key] = value;
  }

  const manifest = { $schema: PLUGIN_SCHEMA };
  for (const key of [
    "name",
    "version",
    "description",
    "author",
    "homepage",
    "repository",
    "license",
    "keywords",
  ]) {
    const value =
      key === "description" && openai.description
        ? openai.description
        : claude[key];
    if (value !== undefined) manifest[key] = value;
  }
  manifest.extensions = { "com.openai": { interface: interfaceFields } };

  // mcp.json
  const servers = {};
  for (const [serverName, server] of Object.entries(
    claudeMcp.mcpServers ?? {},
  )) {
    if (!server.url) {
      fail(
        `.mcp.json server "${serverName}" has no url: the OpenAI directory takes remote HTTPS servers only.`,
      );
      continue;
    }
    if (server.type && server.type !== "http")
      fail(
        `.mcp.json server "${serverName}" has type "${server.type}"; only "http" maps to "streamable-http".`,
      );
    if (!server.url.startsWith("https://"))
      fail(`.mcp.json server "${serverName}" url must be HTTPS.`);
    if (server.headers)
      fail(
        `.mcp.json server "${serverName}" sets headers; keep credentials out of the package.`,
      );
    servers[serverName] = {
      type: "streamable-http",
      url: server.url,
      extensions: {
        "com.openai": { auth: { type: "oauth", client: { mode: "dcr" } } },
      },
    };
  }
  fs.writeFileSync(
    path.join(pluginDir, "mcp.json"),
    `${JSON.stringify({ $schema: MCP_SCHEMA, mcpServers: servers }, null, 2)}\n`,
  );

  // skills/ and assets/
  copyDir(path.join(root, "skills"), path.join(pluginDir, "skills"));
  if (fs.existsSync(path.join(root, "assets")))
    copyDir(path.join(root, "assets"), path.join(pluginDir, "assets"));

  validate({ pluginDir, manifest, servers, todo, fail, warn });
  // Written after validation, which drops icon paths whose file is missing.
  fs.writeFileSync(
    path.join(pluginDir, "plugin.json"),
    `${JSON.stringify(manifest, null, 2)}\n`,
  );
  // Scans every file the package holds, plugin.json included, so it runs once all are written.
  checkFiles(pluginDir, { fail });

  writeNativeManifest({
    root,
    manifest,
    hasMcp: Object.keys(claudeMcp.mcpServers ?? {}).length > 0,
    warn,
  });

  let zipPath = null;
  if (zip && errors.length === 0 && !(release && warnings.length))
    zipPath = makeZip(outDir, name, fail);

  const failed = errors.length > 0 || (release && warnings.length > 0);
  return { pluginDir, zipPath, errors, warnings, failed };
}

// Same identity and interface as the portable package, minus what the native manifest refuses.
// Paths resolve against plugin/, where .mcp.json, skills/ and assets/ already sit.
function writeNativeManifest({ root, manifest, hasMcp, warn }) {
  const ui = manifest.extensions["com.openai"].interface;
  const native = {};
  for (const key of [
    "name",
    "version",
    "description",
    "author",
    "homepage",
    "repository",
    "license",
    "keywords",
  ])
    if (manifest[key] !== undefined) native[key] = manifest[key];
  native.skills = "./skills/";
  if (hasMcp) native.mcpServers = "./.mcp.json";
  native.interface = Object.fromEntries(
    Object.entries(ui).filter(([key]) => NATIVE_INTERFACE_KEYS.includes(key)),
  );

  const file = path.join(root, NATIVE_MANIFEST);
  const text = `${JSON.stringify(native, null, 2)}\n`;
  const current = fs.existsSync(file) ? fs.readFileSync(file, "utf8") : null;
  if (current === text) return;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
  warn(
    `${NATIVE_MANIFEST} was ${current === null ? "missing" : "out of date"} and is now regenerated: commit it, since ChatGPT and Codex read it from the branch.`,
  );
}

function validate({ pluginDir, manifest, servers, todo, fail, warn }) {
  const ui = manifest.extensions["com.openai"].interface;

  if (
    !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(manifest.name ?? "") ||
    manifest.name.length > LIMITS.name
  )
    fail(
      `name "${manifest.name}" must be kebab-case and at most ${LIMITS.name} characters.`,
    );
  if (!/^\d+\.\d+\.\d+([-+][0-9A-Za-z.-]+)?$/.test(manifest.version ?? ""))
    fail(`version "${manifest.version}" must be a semantic version.`);
  checkText(manifest.description, "description", LIMITS.description, {
    fail,
    warn,
    multiline: true,
  });
  if (manifest.license === undefined)
    warn(
      "plugin.json has no license (set `license` in .claude-plugin/plugin.json).",
    );

  checkText(ui.displayName, "interface.displayName", LIMITS.displayName, {
    fail,
    warn,
  });
  checkText(
    ui.shortDescription,
    "interface.shortDescription",
    LIMITS.shortDescription,
    { fail, warn },
  );
  checkText(
    ui.longDescription,
    "interface.longDescription",
    LIMITS.longDescription,
    { fail, warn, multiline: true },
  );
  checkText(ui.developerName, "interface.developerName", LIMITS.developerName, {
    fail,
    warn,
  });

  if (ui.category === undefined) warn("interface.category is missing.");
  else if (!CATEGORIES.includes(ui.category))
    fail(
      `interface.category "${ui.category}" must be one of: ${CATEGORIES.join(", ")}.`,
    );

  // The native manifest requires both; the portable package does not.
  if (ui.capabilities === undefined && !todo.has("capabilities"))
    warn("interface.capabilities is missing.");
  if (ui.defaultPrompt === undefined && !todo.has("defaultPrompt"))
    warn("interface.defaultPrompt is missing.");

  if (ui.capabilities !== undefined) {
    if (
      !Array.isArray(ui.capabilities) ||
      ui.capabilities.length > LIMITS.capabilities
    )
      fail(
        `interface.capabilities must be an array of at most ${LIMITS.capabilities}.`,
      );
    else
      ui.capabilities.forEach((c, i) =>
        checkText(c, `interface.capabilities[${i}]`, LIMITS.capability, {
          fail,
          warn,
        }),
      );
  }

  if (ui.defaultPrompt !== undefined) {
    const prompts = Array.isArray(ui.defaultPrompt)
      ? ui.defaultPrompt
      : [ui.defaultPrompt];
    if (prompts.length > LIMITS.defaultPrompts)
      fail(
        `interface.defaultPrompt has ${prompts.length} prompts; at most ${LIMITS.defaultPrompts}.`,
      );
    prompts.forEach((p, i) => {
      checkText(p, `interface.defaultPrompt[${i}]`, LIMITS.defaultPrompt, {
        fail,
        warn,
      });
      if (typeof p === "string" && p.includes("@"))
        fail(`interface.defaultPrompt[${i}] must not @mention a server.`);
    });
    const normalized = prompts.map((p) =>
      String(p).normalize("NFKC").replace(/\s+/g, " ").trim().toLowerCase(),
    );
    if (new Set(normalized).size !== normalized.length)
      fail("interface.defaultPrompt entries must be unique.");
  }

  for (const key of ["brandColor", "brandColorDark"]) {
    const color = ui[key];
    if (color === undefined) {
      if (key === "brandColor" && !todo.has(key))
        warn("interface.brandColor is not set.");
      continue;
    }
    if (!/^#[0-9A-Fa-f]{6}$/.test(color))
      fail(`interface.${key} "${color}" must be #RRGGBB.`);
    else {
      const against = key === "brandColor" ? "#FFFFFF" : "#212121";
      if (contrast(color, against) < 2)
        fail(
          `interface.${key} ${color} needs at least 2:1 contrast against ${against}.`,
        );
    }
  }

  // MCP review needs all four listing URLs when the package has an MCP server.
  for (const key of LISTING_URLS) {
    const url = ui[key];
    if (url === undefined) {
      if (Object.keys(servers).length && !todo.has(key))
        warn(`interface.${key} is missing; MCP review requires it.`);
      continue;
    }
    if (!/^https:\/\/[^/@\s]+/.test(url) || url.length > LIMITS.url)
      fail(
        `interface.${key} must be an HTTPS URL of at most ${LIMITS.url} characters.`,
      );
  }

  for (const key of ["logo", "composerIcon", "logoDark", "composerIconDark"]) {
    const ref = ui[key];
    if (ref === undefined) {
      if ((key === "logo" || key === "composerIcon") && !todo.has(key))
        warn(`interface.${key} is not set.`);
      continue;
    }
    if (!ref.startsWith("./"))
      fail(`interface.${key} must be a ./-prefixed path.`);
    const file = path.join(pluginDir, ref);
    if (!fs.existsSync(file)) {
      warn(
        `interface.${key} points at ${ref}, which doesn't exist: add a square PNG to assets/. Left out of the package.`,
      );
      delete ui[key];
      continue;
    }
    checkImage(file, `interface.${key} (${ref})`, { fail, warn });
  }

  checkSkills(pluginDir, manifest.name, { fail, warn });
}

function checkText(value, label, max, { fail, warn, multiline = false }) {
  if (value === undefined) return warn(`${label} is missing.`);
  if (typeof value !== "string" || value.trim() === "")
    return fail(`${label} must be non-empty text.`);
  if (value.length > max)
    fail(`${label} is ${value.length} characters; at most ${max}.`);
  if (!multiline && /[\r\n]/.test(value)) fail(`${label} must be one line.`);
}

function checkImage(file, label, { fail, warn }) {
  const bytes = fs.readFileSync(file);
  if (bytes.length > LIMITS.imageBytes)
    fail(`${label} is ${bytes.length} bytes; at most 5 MiB.`);
  const dims = pngSize(bytes);
  if (!dims) {
    if (!/\.(jpe?g|webp|svg)$/i.test(file))
      fail(`${label} must be PNG, JPEG, WebP or SVG.`);
    else warn(`${label} isn't a PNG, so its size wasn't checked.`);
    return;
  }
  const { width, height } = dims;
  if (width !== height)
    fail(`${label} is ${width}x${height}; icons must be square.`);
  if (
    Math.min(width, height) < LIMITS.imageMinPx ||
    Math.max(width, height) > LIMITS.imageMaxPx
  )
    fail(
      `${label} is ${width}x${height}; it must be ${LIMITS.imageMinPx} to ${LIMITS.imageMaxPx} px.`,
    );
}

export function pngSize(bytes) {
  const signature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (bytes.length < 24 || !signature.every((b, i) => bytes[i] === b))
    return null;
  if (bytes.toString("ascii", 12, 16) !== "IHDR") return null;
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
}

function checkSkills(pluginDir, pluginName, { fail }) {
  const skillsDir = path.join(pluginDir, "skills");
  if (!fs.existsSync(skillsDir))
    return fail("skills/ is missing: a package needs at least one skill.");
  const seen = new Set();
  for (const entry of fs.readdirSync(skillsDir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const label = `skills/${entry.name}`;
    if (entry.name.startsWith("."))
      fail(`${label}: skill folders must not start with a dot.`);
    const file = path.join(skillsDir, entry.name, "SKILL.md");
    if (!fs.existsSync(file)) {
      fail(`${label}: SKILL.md is missing.`);
      continue;
    }
    const { frontmatter, body } = parseFrontmatter(
      fs.readFileSync(file, "utf8"),
    );
    if (!frontmatter) {
      fail(
        `${label}/SKILL.md must start with YAML frontmatter between --- lines.`,
      );
      continue;
    }
    if (!frontmatter.name) fail(`${label}/SKILL.md has no name.`);
    if (!frontmatter.description) fail(`${label}/SKILL.md has no description.`);
    else if (frontmatter.description.length > LIMITS.skillDescription)
      fail(
        `${label}/SKILL.md description is ${frontmatter.description.length} characters; at most ${LIMITS.skillDescription}.`,
      );
    if (!body.trim()) fail(`${label}/SKILL.md has no instructions.`);
    if (frontmatter.name) {
      if (seen.has(frontmatter.name))
        fail(`Two skills are named "${frontmatter.name}".`);
      seen.add(frontmatter.name);
      if (`${pluginName}:${frontmatter.name}`.length > LIMITS.skillIdentity)
        fail(
          `${pluginName}:${frontmatter.name} is longer than ${LIMITS.skillIdentity} characters.`,
        );
    }
  }
  if (seen.size === 0) fail("skills/ has no skill with a SKILL.md.");
}

// Reads the top-level `key: value` lines of a SKILL.md frontmatter. Enough for name and
// description; it doesn't validate the rest of the YAML.
export function parseFrontmatter(text) {
  const match = text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!match) return { frontmatter: null, body: text };
  const frontmatter = {};
  for (const line of match[1].split(/\r?\n/)) {
    const pair = line.match(/^([A-Za-z0-9_-]+):\s*(.*)$/);
    if (!pair) continue;
    let value = pair[2].trim();
    if (/^(["']).*\1$/.test(value)) value = value.slice(1, -1);
    frontmatter[pair[1]] = value;
  }
  return { frontmatter, body: match[2] };
}

function checkFiles(pluginDir, { fail }) {
  let total = 0;
  for (const file of walk(pluginDir)) {
    const rel = path
      .relative(path.dirname(pluginDir), file)
      .split(path.sep)
      .join("/");
    const size = fs.statSync(file).size;
    total += size;
    if (size > LIMITS.memberBytes) fail(`${rel} is larger than 100 MiB.`);
    if (rel.split("/").length > LIMITS.pathSegments)
      fail(`${rel} is nested deeper than ${LIMITS.pathSegments} segments.`);
    if (/\.(png|jpe?g|webp|gif|ico|zip)$/i.test(file)) continue;
    const text = fs.readFileSync(file, "utf8");
    for (const [pattern, what] of SECRET_PATTERNS)
      if (pattern.test(text))
        fail(
          `${rel} looks like it holds ${what}; keep secrets out of the package.`,
        );
  }
  if (total > LIMITS.totalBytes)
    fail("The package is larger than 512 MiB uncompressed.");
}

function makeZip(outDir, name, fail) {
  const zipPath = path.join(outDir, `${name}-openai.zip`);
  fs.rmSync(zipPath, { force: true });
  try {
    execFileSync("zip", ["-q", "-r", "-X", zipPath, name, "-x", "*.DS_Store"], {
      cwd: path.join(outDir, "openai"),
    });
  } catch (error) {
    if (error.code === "ENOENT")
      fail(
        "The zip command isn't installed; install it (e.g. apt install zip) or run with --no-zip.",
      );
    else fail(`zip failed: ${error.message}`);
    return null;
  }
  return zipPath;
}

function contrast(a, b) {
  const luminance = (hex) => {
    const [r, g, b2] = [1, 3, 5].map((i) => {
      const c = parseInt(hex.slice(i, i + 2), 16) / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b2;
  };
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

function copyDir(from, to) {
  fs.cpSync(from, to, {
    recursive: true,
    filter: (src) => path.basename(src) !== ".DS_Store",
  });
}

function* walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) yield* walk(full);
    else if (entry.isFile()) yield full;
  }
}

if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  const args = new Set(process.argv.slice(2));
  const release = args.has("--release");
  const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const result = build({
    root: path.join(repo, "plugin"),
    outDir: path.join(repo, "dist"),
    release,
    zip: !args.has("--no-zip"),
  });
  for (const message of result.warnings)
    console.warn(`${release ? "error" : "warning"}: ${message}`);
  for (const message of result.errors) console.error(`error: ${message}`);
  if (result.failed) {
    console.error(
      release && !result.errors.length
        ? "Release build failed: resolve the warnings above."
        : "Build failed.",
    );
    process.exitCode = 1;
  } else {
    console.log(
      `Built ${path.relative(repo, result.pluginDir)}${result.zipPath ? ` and ${path.relative(repo, result.zipPath)}` : ""}.`,
    );
  }
}
