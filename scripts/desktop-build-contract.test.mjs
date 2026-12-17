import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const root = new URL("../", import.meta.url);
const readJson = async (path) => JSON.parse(await readFile(new URL(path, root), "utf8"));
const stepBlock = (workflow, name) => workflow.match(
  new RegExp(`- name: ${name}\\r?\\n([\\s\\S]*?)(?=\\r?\\n\\s*- name:|$)`),
)?.[1];

test("default desktop hook builds the SPA without invoking the Windows-only DWG compiler", async () => {
  const config = await readJson("src-tauri/tauri.conf.json");
  assert.equal(config.build.beforeBuildCommand, "npm run build:desktop");
  assert.equal(config.build.frontendDist, "../dist");
});

test("Windows platform overlay retains CAD compilation before the SPA build", async () => {
  const config = await readJson("src-tauri/tauri.windows.conf.json");
  assert.equal(config.build.beforeBuildCommand, "npm run build:cad && npm run build:desktop");
  assert.equal(config.bundle, undefined, "the overlay must preserve the base bundle resources");
});

test("desktop build commands resolve to declared local scripts", async () => {
  const pkg = await readJson("package.json");
  assert.equal(pkg.scripts["build:cad"], "node scripts/build-cad.mjs");
  assert.match(pkg.scripts["build:desktop"], /vite build --config vite\.config\.spa\.ts/);
});

test("web release upload includes required hidden build metadata within the output directory", async () => {
  const workflow = await readFile(new URL(".github/workflows/ci.yml", root), "utf8");
  const block = stepBlock(workflow, "Upload Web Release Artifact");
  assert.ok(block, "web artifact upload step must exist");
  assert.match(block, /path: \.vercel\/output\//);
  assert.match(block, /include-hidden-files: true/);
  assert.match(block, /if-no-files-found: error/);
});

test("matrix host and Tauri suites each have their own exit-propagating step", async () => {
  const workflow = await readFile(new URL(".github/workflows/ci.yml", root), "utf8");
  const host = stepBlock(workflow, "Execute Rust host transport tests on [^\\r\\n]+");
  const tauri = stepBlock(workflow, "Execute Tauri transport tests on [^\\r\\n]+");
  assert.ok(host);
  assert.ok(tauri);
  assert.match(host, /run: cargo test --manifest-path engine\/host\/Cargo\.toml transport -- --nocapture/);
  assert.match(tauri, /run: cargo test --manifest-path src-tauri\/Cargo\.toml -- --nocapture/);
  assert.equal((host.match(/cargo test/g) || []).length, 1);
  assert.equal((tauri.match(/cargo test/g) || []).length, 1);
});

test("Linux upload carries a mode-preserving archive instead of raw bundle files", async () => {
  const workflow = await readFile(new URL(".github/workflows/ci.yml", root), "utf8");
  const archive = stepBlock(workflow, "Archive Linux desktop bundles preserving executable permissions");
  const upload = stepBlock(workflow, "Upload Desktop Artifacts \\(Linux\\)");
  assert.ok(archive);
  assert.ok(upload);
  assert.match(archive, /tar -czf xray-desktop-linux\.tar\.gz -C src-tauri\/target\/release bundle/);
  assert.match(upload, /path: xray-desktop-linux\.tar\.gz/);
  assert.match(upload, /if-no-files-found: error/);
});

test("Rust cache maps both independent Cargo manifests rather than the nonexistent root manifest", async () => {
  const workflow = await readFile(new URL(".github/workflows/ci.yml", root), "utf8");
  const cacheBlocks = [...workflow.matchAll(/- name: Cache Cargo dependencies\r?\n([\s\S]*?)(?=\r?\n\s*- name:|$)/g)];
  assert.equal(cacheBlocks.length, 2);
  for (const [, block] of cacheBlocks) {
    assert.match(block, /engine\/host -> target/);
    assert.match(block, /src-tauri -> target/);
  }
});

test("Linux RPM overlay uses declared Zstd compression without removing package targets or resources", async () => {
  const config = await readJson("src-tauri/tauri.linux.conf.json");
  const schema = await readJson("node_modules/@tauri-apps/cli/config.schema.json");
  assert.deepEqual(config.bundle.linux.rpm.compression, { type: "zstd", level: 3 });
  assert.ok(schema.definitions.RpmCompression.oneOf.some((variant) => variant.properties?.type?.enum?.includes("zstd")));
  assert.equal(config.bundle.targets, undefined);
  assert.equal(config.bundle.resources, undefined);
});

test("Linux bundling has a hard deadline and heartbeat diagnostics rather than indefinite silent work", async () => {
  const workflow = await readFile(new URL(".github/workflows/ci.yml", root), "utf8");
  const block = stepBlock(workflow, "Build Linux desktop bundles with bounded progress diagnostics");
  assert.ok(block);
  assert.match(block, /timeout-minutes: 25/);
  assert.match(block, /bash scripts\/ci-run-bounded\.sh 20m npm run tauri:build -- --verbose/);
  const script = await readFile(new URL("scripts/ci-run-bounded.sh", root), "utf8");
  assert.match(script, /timeout --kill-after=30s/);
  assert.match(script, /NATIVE_BUILD_HEARTBEAT/);
  assert.match(script, /exit "\$result"/);
  assert.match(script, /trap cleanup EXIT/);
});
test("the screen smoke gate is a step of the web audit job, after the browser install, and its captures are uploaded even when it fails", async () => {
  const workflow = await readFile(new URL(".github/workflows/ci.yml", root), "utf8");
  const step = stepBlock(workflow, "Smoke every screen in every state");
  assert.ok(step, "the screen smoke step must exist");
  assert.match(step, /run: node scripts\/smoke-screens-run\.mjs --port 8130 --out smoke-screens-out --sheets/);
  assert.doesNotMatch(step, /continue-on-error/);
  const upload = stepBlock(workflow, "Upload screen smoke captures");
  assert.ok(upload, "the capture upload step must exist");
  assert.match(upload, /if: always\(\)/);
  assert.match(upload, /path: smoke-screens-out\//);
  const at = (name) => workflow.indexOf(`- name: ${name}`);
  assert.ok(at("Install Playwright Chromium") > 0 && at("Install Playwright Chromium") < at("Smoke every screen in every state"), "the browser is installed first");
  assert.ok(at("Smoke every screen in every state") < at("Validate Sidecar Packager"));
  const wrapper = await readFile(new URL("scripts/smoke-screens-run.mjs", root), "utf8");
  assert.match(wrapper, /--strictPort/, "the wrapper never binds a different port than the one it was told");
  assert.match(wrapper, /process\.exit\(status\)/);
});

test("desktop entry wraps Studio in WorkspaceStartup, CadSheetProvider, and LineworkProvider so backup restores execute on reload", async () => {
  const desktop = await readFile(new URL("src/desktop.tsx", root), "utf8");
  assert.match(desktop, /<WorkspaceStartup>/);
  assert.match(desktop, /<CadSheetProvider>/);
  assert.match(desktop, /<LineworkProvider\s*\/>/);
  assert.match(desktop, /<Studio\s*\/>/);
});
