// Z-01: Settings > About this build says which source this copy came from: the commit, the number of uncommitted changed files and
// the SHA-256 of those changes, in a sentence and in full. Real headless Chromium, a fresh context per size, desktop 1280x800 and
// tablet 834x1112, real clicks.
//
//   node z01-about-this-copy.mjs <base url> --expected=<measure-tree json> [--label=name] [--out=<dir>] [--expect-red] [--viewport=desktop|tablet]
//                                [--server=dev|built]
//
// --expected is what measure-tree.mjs (this package's own implementation) measured when the server or the build started. For a
// development server the tree is measured again here and must still be the same (nothing changed since the server started), so the
// page is compared with the tree it was started from. For a built copy (--server=built) the identity was fixed when the build ran.
// --out writes the evidence and captures to another folder (used while a build must keep the tree untouched); default: this package.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "playwright";
import { makeEvidence, shotWriter, finish, clean, selectedViewports, viewportFilter, bootPage } from "../../2026-10-27-lifecycle-lib/lib.mjs";
import { measureTree } from "./measure-tree.mjs";

const baseUrl = process.argv[2] ?? "http://127.0.0.1:8126/";
const red = process.argv.includes("--expect-red");
const arg = (name) => (process.argv.find((a) => a.startsWith(`--${name}=`)) ?? "").slice(name.length + 3);
const repoRoot = join(import.meta.dirname, "..", "..", "..", "..");
const packageDir = arg("out") ? resolve(arg("out")) : join(import.meta.dirname, "..");
const label = arg("label") || "dev";
const server = arg("server") || "dev";
const vpSuffix = viewportFilter() ? "-" + viewportFilter() : "";
const resultDir = arg("out") ? packageDir : import.meta.dirname;
const resultPath = join(resultDir, `z01-about-this-copy-${label}${red ? "-red" : ""}${vpSuffix}.json`);
const expected = JSON.parse(readFileSync(resolve(arg("expected")), "utf8"));
const evidence = makeEvidence({ schema: "xray.z01.about-this-copy/v2", baseUrl, mode: red ? "red" : "green", repoRoot,
  sourcePaths: ["scripts/with-app-env.mjs", "scripts/source-identity.mjs", "src/studio/sourceIdentityLabel.ts", "src/studio/AboutBuildSection.tsx"] });
evidence.server = server; evidence.label = label;
evidence.expected = { measuredAt: expected.measuredAt, commit: expected.commit, changedFiles: expected.changedFiles, diffSha256: expected.diffSha256, entries: expected.entries };
const shot = shotWriter({ packageDir, evidence, red });

const sentence = (m) => m.changedFiles === 0
  ? `This copy: Built from commit ${m.commit.slice(0, 12)}, with no uncommitted changes.`
  : `This copy: Built from commit ${m.commit.slice(0, 12)} plus uncommitted changes in ${m.changedFiles} ${m.changedFiles === 1 ? "file" : "files"} (changes SHA-256 ${m.diffSha256.slice(0, 12)}).`;
const fullLine = (m) => m.changedFiles === 0 ? `Commit ${m.commit}` : `Commit ${m.commit}; ${m.changedFiles} changed ${m.changedFiles === 1 ? "file" : "files"}; changes SHA-256 ${m.diffSha256}`;

let browser = null;
try {
  if (server === "dev") {
    // Measured before this run writes anything: the tree must be the one the server started from.
    const now = measureTree(repoRoot);
    evidence.treeNow = { commit: now.commit, changedFiles: now.changedFiles, diffSha256: now.diffSha256 };
    assert.deepEqual(evidence.treeNow, { commit: expected.commit, changedFiles: expected.changedFiles, diffSha256: expected.diffSha256 }, "the tree is unchanged since the server started");
  }
  browser = await chromium.launch({ headless: true });
  evidence.browser = { channel: "chromium", headless: true, version: browser.version() };
  for (const vp of selectedViewports()) {
    const errors = [], found = {};
    const { context, page } = await bootPage(browser, vp, baseUrl, errors);
    await page.getByRole("button", { name: "Settings", exact: true }).first().click();
    await page.getByRole("button", { name: "About this build", exact: true }).click();
    const line = page.locator('[data-testid="about-this-copy"]');
    await line.waitFor({ timeout: 30000 });
    await line.scrollIntoViewIfNeeded();
    found.thisCopy = clean(await line.innerText()).trim();
    found.known = await line.getAttribute("data-source-known");
    const full = page.locator('[data-testid="about-this-copy-full"]');
    found.full = (await full.count()) ? clean(await full.innerText()).trim() : null;
    // The full line wraps inside the page at both sizes (no sideways scroll).
    found.fullBox = (await full.count()) ? await full.evaluate((el) => { const r = el.getBoundingClientRect(); return { left: Math.round(r.left), right: Math.round(r.right), viewport: innerWidth, scrollWidth: el.scrollWidth, clientWidth: el.clientWidth }; }) : null;
    await shot(page, vp.name, `01-about-this-copy-${label}.png`, `Settings > About this build: the source this copy was built from (${label})`);
    assert.equal(found.thisCopy, sentence(expected), "About names this copy's source in its sentence");
    assert.equal(found.full, fullLine(expected), "About gives the whole commit, the changed-file count and the whole changes SHA-256");
    assert.equal(found.known, "true");
    assert.ok(found.fullBox.right <= found.fullBox.viewport && found.fullBox.scrollWidth <= found.fullBox.clientWidth, "the full line stays inside the page: " + JSON.stringify(found.fullBox));
    await context.close();
    evidence.runs.push({ name: vp.name, viewport: { width: vp.width, height: vp.height }, found, browserErrors: errors.map(clean) });
    evidence.browserErrors.push(...errors.map((e) => vp.name + ": " + clean(e)));
    console.log("[" + vp.name + "] " + JSON.stringify(found));
  }
  assert.deepEqual(evidence.browserErrors, [], "no browser errors");
  finish(evidence, resultPath, null);
} catch (error) { finish(evidence, resultPath, error); }
finally { if (browser) await browser.close(); }
if (red) { console.log(evidence.result === "FAIL" ? `Z-01 red run failed as expected: ${evidence.failure}` : "Z-01 red run PASSED: the build under test is not the broken one"); process.exitCode = evidence.result === "FAIL" ? 0 : 1; }
else if (evidence.result === "FAIL") { console.error("Z-01 FAIL: " + evidence.failure); process.exitCode = 1; }
else console.log(`Z-01 PASS: ${evidence.runs.length} viewports, ${evidence.screenshots.length} captures`);
process.exit(process.exitCode ?? 0);
