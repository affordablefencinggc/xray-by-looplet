// Z-05: the app ships its third-party notices and a person can open them from Settings > About this build.
// Real headless Chromium, fresh context, desktop 1280x800 and tablet 834x1112, real clicks; the link opens a new tab.
//
//   node z05-notices.mjs <base url> [--expect-red] [--viewport=desktop|tablet]
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { makeEvidence, shotWriter, finish, clean, sha, selectedViewports, viewportFilter, bootPage } from "../../2026-10-27-lifecycle-lib/lib.mjs";

const baseUrl = process.argv[2] ?? "http://127.0.0.1:8126/";
const red = process.argv.includes("--expect-red");
const packageDir = join(import.meta.dirname, ".."), repoRoot = join(packageDir, "..", "..", "..");
const vpSuffix = viewportFilter() ? "-" + viewportFilter() : "";
const resultPath = join(import.meta.dirname, `z05-notices${red ? "-red" : ""}${vpSuffix}.json`);
const evidence = makeEvidence({ schema: "xray.z05.notices/v1", baseUrl, mode: red ? "red" : "green", repoRoot,
  sourcePaths: ["scripts/licence-inventory.mjs", "public/third-party-notices.txt", "public/third-party-inventory.json", "src/studio/AboutBuildSection.tsx"] });
const shot = shotWriter({ packageDir, evidence, red });
const inventory = JSON.parse(readFileSync(join(repoRoot, "public/third-party-inventory.json"), "utf8"));
const lock = readFileSync(join(repoRoot, "package-lock.json"));
evidence.inventory = { packages: inventory.packages.length, problems: inventory.problems.length, lockfileSha256: inventory.lockfileSha256, lockfileNow: sha(lock) };

let browser = null;
try {
  assert.equal(evidence.inventory.lockfileNow, inventory.lockfileSha256, "the inventory was made from this lockfile");
  browser = await chromium.launch({ headless: true });
  evidence.browser = { channel: "chromium", headless: true, version: browser.version() };
  for (const vp of selectedViewports()) {
    const errors = [], found = {};
    const { context, page } = await bootPage(browser, vp, baseUrl, errors);
    await page.getByRole("button", { name: "Settings", exact: true }).first().click();
    await page.getByRole("button", { name: "About this build", exact: true }).click();
    const link = page.locator('[data-testid="about-third-party-notices"]');
    await link.waitFor({ timeout: 30000 });
    await link.scrollIntoViewIfNeeded();
    await shot(page, vp.name, "01-about-notices-link.png", "Settings > About this build with the Third-party software notices link");
    const noticeResponses = [];
    context.on("response", (r) => { if (new URL(r.url()).pathname === "/third-party-notices.txt") noticeResponses.push(r); });
    const [tab] = await Promise.all([context.waitForEvent("page"), link.click()]);
    await tab.waitForLoadState("domcontentloaded");
    await tab.waitForFunction(() => document.body && document.body.innerText.length > 1000, null, { timeout: 30000 }).catch(() => {});
    found.tabUrl = new URL(tab.url()).pathname;
    found.status = noticeResponses.length ? noticeResponses[noticeResponses.length - 1].status() : null;
    const text = await tab.evaluate(() => document.body.innerText);
    found.firstLine = clean(text.split("\n")[0]);
    found.packagesLine = clean(text.split("\n").find((l) => l.startsWith("Packages:")) ?? "");
    found.mentionsLockfile = text.includes(inventory.lockfileSha256);
    found.sample = ["react", "pdfjs-dist", "three", "zod"].map((name) => clean(text.split("\n").find((l) => l.startsWith(name + " ")) ?? "(missing) " + name));
    // The licence texts are UTF-8 with curly quotes and dashes: they must read as written, not as mojibake.
    // Written with escapes so this file stays ASCII: an em dash, curly double quotes, and the mojibake a Windows-1252 reading gives.
    const armsLine = text.split("\n").find((l) => l.startsWith("PSX First Person Arms")) ?? null;
    const ch = (...codes) => String.fromCharCode(...codes);
    found.nonAscii = { arms: clean(armsLine), armsReadsAsWritten: armsLine === "PSX First Person Arms " + ch(0x2014) + " Drillimpact",
      quotes: text.includes("(the " + ch(0x201c) + "Software" + ch(0x201d) + ")"), mojibake: text.includes(ch(0xe2, 0x20ac)) };
    found.publicSection = text.includes("== Files served from public/ ==");
    found.needsReview = (text.split("\n\n").find((block) => block.startsWith("Needs review:")) ?? "").split("\n").length - 1;
    await shot(tab, vp.name, "02-notices-opened.png", "the notices file opened from the link, in a new tab");
    assert.equal(found.status, 200, "the notices file is served");
    assert.equal(found.firstLine, "X-Ray by Looplet: third-party software notices");
    assert.match(found.packagesLine, new RegExp(`^Packages: ${inventory.packages.length} production packages`));
    assert.equal(found.mentionsLockfile, true, "the file names the lockfile it was made from");
    for (const line of found.sample) assert.doesNotMatch(line, /^\(missing\)/, line);
    assert.equal(found.nonAscii.armsReadsAsWritten, true, "a dash reads as written: " + found.nonAscii.arms);
    assert.equal(found.nonAscii.quotes, true, "curly quotes read as written");
    assert.equal(found.nonAscii.mojibake, false, "no UTF-8 read as Windows-1252");
    assert.equal(found.publicSection, true, "the file accounts for public/");
    assert.equal(found.needsReview, inventory.problems.length, "every item needing review is listed at the top");
    await context.close();
    evidence.runs.push({ name: vp.name, viewport: { width: vp.width, height: vp.height }, found, browserErrors: errors.map(clean) });
    evidence.browserErrors.push(...errors.map((e) => vp.name + ": " + clean(e)));
    console.log("[" + vp.name + "] " + JSON.stringify(found));
  }
  finish(evidence, resultPath, null);
} catch (error) { finish(evidence, resultPath, error); }
finally { if (browser) await browser.close(); }
if (red) { console.log(evidence.result === "FAIL" ? `Z-05 red run failed as expected: ${evidence.failure}` : "Z-05 red run PASSED: the build under test is not the broken one"); process.exitCode = evidence.result === "FAIL" ? 0 : 1; }
else if (evidence.result === "FAIL") { console.error("Z-05 FAIL: " + evidence.failure); process.exitCode = 1; }
else console.log(`Z-05 PASS: ${evidence.runs.length} viewports, ${evidence.screenshots.length} captures`);
process.exit(process.exitCode ?? 0);
