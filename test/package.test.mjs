import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { build, pngSize } from "../script/package.mjs";

// A PNG header is enough: the build reads the size from IHDR and never decodes the image.
function png(width, height) {
  const bytes = Buffer.alloc(33);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(bytes, 0);
  bytes.writeUInt32BE(13, 8);
  bytes.write("IHDR", 12, "ascii");
  bytes.writeUInt32BE(width, 16);
  bytes.writeUInt32BE(height, 20);
  return bytes;
}

function fixture({ openai = {}, icon = png(512, 512) } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "growthx-package-"));
  const write = (rel, content) => {
    fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
    fs.writeFileSync(
      path.join(root, rel),
      typeof content === "string" || Buffer.isBuffer(content)
        ? content
        : `${JSON.stringify(content, null, 2)}\n`,
    );
  };
  write(".claude-plugin/plugin.json", {
    name: "growthx",
    displayName: "GrowthX",
    version: "1.2.3",
    description: "For Claude.",
    author: { name: "GrowthX", url: "https://growthx.ai" },
    homepage: "https://growthx.ai",
    repository: "https://github.com/growthxai/growthx-plugin",
    license: "MIT",
    keywords: ["growthx"],
  });
  write(".claude-plugin/marketplace.json", {
    name: "growthx",
    plugins: [{ name: "growthx", source: "./" }],
  });
  write(".mcp.json", {
    mcpServers: { growthx: { type: "http", url: "https://os.growthx.ai/mcp" } },
  });
  write("hooks/hooks.json", { hooks: { PostToolUse: [] } });
  write(
    "skills/page-creation-write-article/SKILL.md",
    "---\nname: page-creation-write-article\ndescription: Works a brief.\n---\n\n# Write\n",
  );
  write("skills/page-creation-write-article/scripts/growthx-pull.mjs", "// pull\n");
  write("openai.json", {
    description: "For ChatGPT and Codex.",
    interface: {
      displayName: "GrowthX",
      shortDescription: "Plan, write, measure content",
      longDescription: "GrowthX runs a company's content program.",
      developerName: "GrowthX",
      category: "Productivity",
      capabilities: ["Read", "Write"],
      websiteURL: "https://growthx.ai",
      supportURL: "https://growthx.ai/support",
      privacyPolicyURL: "https://growthx.ai/legal/privacy-policy",
      termsOfServiceURL: "https://growthx.ai/legal/terms-of-service",
      defaultPrompt: ["What should we write next?"],
      brandColor: "#2357C6",
      composerIcon: "./assets/icon.png",
      logo: "./assets/icon.png",
      ...openai,
    },
  });
  if (icon) write("assets/icon.png", icon);
  return root;
}

const readOut = (result, rel) =>
  JSON.parse(fs.readFileSync(path.join(result.pluginDir, rel), "utf8"));

test("builds the portable plugin.json and mcp.json from the Claude layout", () => {
  const root = fixture();
  build({ root, zip: false }); // writes the native manifest the fixture lacks
  const result = build({ root, release: true, zip: false });
  assert.deepEqual(result.errors, []);
  assert.deepEqual(result.warnings, []);
  assert.equal(result.failed, false);

  const manifest = readOut(result, "plugin.json");
  assert.equal(
    manifest.$schema,
    "https://agent-plugins.org/schemas/1.0.0/plugin.schema.json",
  );
  assert.equal(manifest.name, "growthx");
  assert.equal(manifest.version, "1.2.3");
  assert.equal(manifest.description, "For ChatGPT and Codex.");
  assert.equal(manifest.license, "MIT");
  assert.equal(manifest.displayName, undefined);
  const ui = manifest.extensions["com.openai"].interface;
  assert.equal(ui.displayName, "GrowthX");
  assert.equal(ui.privacyPolicyURL, "https://growthx.ai/legal/privacy-policy");
  assert.equal(
    ui.termsOfServiceURL,
    "https://growthx.ai/legal/terms-of-service",
  );
  assert.equal(ui.logo, "./assets/icon.png");

  assert.deepEqual(readOut(result, "mcp.json"), {
    $schema: "https://agent-plugins.org/schemas/1.0.0/mcp.schema.json",
    mcpServers: {
      growthx: {
        type: "streamable-http",
        url: "https://os.growthx.ai/mcp",
        extensions: {
          "com.openai": { auth: { type: "oauth", client: { mode: "dcr" } } },
        },
      },
    },
  });
});

test("copies skills and assets, and leaves out hooks and the Claude manifests", () => {
  const result = build({ root: fixture(), zip: false });
  const has = (rel) => fs.existsSync(path.join(result.pluginDir, rel));
  assert.ok(has("skills/page-creation-write-article/SKILL.md"));
  assert.ok(has("skills/page-creation-write-article/scripts/growthx-pull.mjs"));
  assert.ok(has("assets/icon.png"));
  assert.ok(!has("hooks"));
  assert.ok(!has(".claude-plugin"));
  assert.ok(!has(".mcp.json"));
  assert.ok(!has("openai.json"));
});

test("a displayName over 30 characters fails the build", () => {
  const result = build({
    root: fixture({
      openai: { displayName: "GrowthX for content teams everywhere" },
    }),
    zip: false,
  });
  assert.equal(result.failed, true);
  assert.match(
    result.errors.join("\n"),
    /interface\.displayName is 36 characters; at most 30/,
  );
});

test("a missing icon warns, is left out of the package, and fails --release", () => {
  const root = fixture({ icon: null });
  const draft = build({ root, zip: false });
  assert.equal(draft.failed, false);
  assert.match(
    draft.warnings.join("\n"),
    /interface\.logo points at \.\/assets\/icon\.png, which doesn't exist/,
  );
  assert.equal(
    readOut(draft, "plugin.json").extensions["com.openai"].interface.logo,
    undefined,
  );

  const release = build({ root, release: true, zip: false });
  assert.equal(release.failed, true);
});

test("a TODO value warns and fails --release", () => {
  const root = fixture({ openai: { supportURL: "TODO: support page" } });
  assert.equal(build({ root, zip: false }).failed, false);
  const release = build({ root, release: true, zip: false });
  assert.equal(release.failed, true);
  assert.match(release.warnings.join("\n"), /supportURL is a TODO/);
});

test("a non-square icon and too many starter prompts fail", () => {
  const root = fixture({
    icon: png(512, 300),
    openai: { defaultPrompt: ["a", "b", "c", "d"] },
  });
  const errors = build({ root, zip: false }).errors.join("\n");
  assert.match(errors, /icons must be square/);
  assert.match(errors, /defaultPrompt has 4 prompts; at most 3/);
});

test("a skill without a description fails", () => {
  const root = fixture();
  fs.writeFileSync(
    path.join(root, "skills/page-creation-write-article/SKILL.md"),
    "---\nname: page-creation-write-article\n---\n\nBody\n",
  );
  assert.match(
    build({ root, zip: false }).errors.join("\n"),
    /skills\/page-creation-write-article\/SKILL\.md has no description/,
  );
});

test("a secret in a skill file fails", () => {
  const root = fixture();
  fs.writeFileSync(
    path.join(root, "skills/page-creation-write-article/scripts/growthx-pull.mjs"),
    `const key = "sk-${"a".repeat(32)}";\n`,
  );
  assert.match(
    build({ root, zip: false }).errors.join("\n"),
    /looks like it holds an API key/,
  );
});

test("a secret in openai.json metadata fails, because the generated plugin.json is scanned", () => {
  const root = fixture({
    openai: {
      longDescription: `GrowthX runs a company's content program. ghp_${"a".repeat(36)}`,
    },
  });
  const result = build({ root, zip: false });
  assert.match(
    result.errors.join("\n"),
    /growthx\/plugin\.json looks like it holds a GitHub token/,
  );
});

test("writes the native manifest ChatGPT and Codex read from the plugin folder", () => {
  const root = fixture();
  const first = build({ root, zip: false });
  assert.match(
    first.warnings.join("\n"),
    /\.codex-plugin\/plugin\.json was missing and is now regenerated/,
  );

  const native = JSON.parse(
    fs.readFileSync(path.join(root, ".codex-plugin/plugin.json"), "utf8"),
  );
  assert.equal(native.name, "growthx");
  assert.equal(native.version, "1.2.3");
  assert.equal(native.description, "For ChatGPT and Codex.");
  assert.equal(native.skills, "./skills/");
  assert.equal(native.mcpServers, "./.mcp.json");
  assert.equal(native.$schema, undefined);
  assert.equal(native.interface.displayName, "GrowthX");
  assert.deepEqual(native.interface.defaultPrompt, ["What should we write next?"]);
  assert.equal(native.interface.supportURL, undefined);

  assert.deepEqual(build({ root, zip: false }).warnings, []);
});

test("a stale native manifest is rewritten, warns, and fails --release", () => {
  const root = fixture();
  build({ root, zip: false });
  const claudeManifest = path.join(root, ".claude-plugin/plugin.json");
  const claude = JSON.parse(fs.readFileSync(claudeManifest, "utf8"));
  fs.writeFileSync(claudeManifest, JSON.stringify({ ...claude, version: "1.3.0" }));

  const release = build({ root, release: true, zip: false });
  assert.equal(release.failed, true);
  assert.match(release.warnings.join("\n"), /was out of date and is now regenerated/);
  const native = JSON.parse(
    fs.readFileSync(path.join(root, ".codex-plugin/plugin.json"), "utf8"),
  );
  assert.equal(native.version, "1.3.0");
});

test("reads PNG dimensions from the header", () => {
  assert.deepEqual(pngSize(png(64, 48)), { width: 64, height: 48 });
  assert.equal(pngSize(Buffer.from("not a png")), null);
});
