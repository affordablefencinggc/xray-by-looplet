// Batch fix (c): Discard on Visualise > Renders, pressed from the keyboard. Before the fix the focused Discard button was removed with the render, keyboard focus fell to the page body
// and nothing said what had happened (RenderStudio.tsx drew its status line only while a camera was recorded or a render existed). The journey makes a synthetic AI render through the
// app's own assistant tool (scripted provider routes, as in proof/growth/2026-11-06-r14-export-a11y), reaches Discard with Tab, presses Space and reads: the render is gone, focus is on a
// named element on the page (not the body), a role=status sentence says what happened, Tab goes on from there, a new render clears the sentence, and a reload leaves no sentence.
//   node discard-journey.mjs [<base url>] [--tag=<name>] [--viewport=desktop|tablet]
import { chromium } from "playwright";
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { boot, openDesignWorkspace, openDrawing, SYNTHETIC_SVG, viewports, makeEvidence, sha } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";
import { installProviders, askForRender, backToDesign } from "../../2026-11-06-r14-export-a11y/browser/render-journey.mjs";
import { activeInfo, collapseAssistant, openVisualiseTab, tabUntil } from "../../2026-11-06-r14-export-a11y/browser/common.mjs";
import { axNodesIn, visible } from "../../2026-11-06-r14-export-a11y/browser/ax.mjs";

const repoRoot = resolve(import.meta.dirname, "..", "..", "..", "..");
const packageDir = resolve(import.meta.dirname, "..");
const args = process.argv.slice(2);
const baseUrl = args.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8121/";
const tag = args.find((a) => a.startsWith("--tag="))?.slice(6) ?? "run";
const only = args.find((a) => a.startsWith("--viewport="))?.slice(11);
const sizes = only ? viewports.filter((v) => v.name.startsWith(only)) : viewports;
const shotDir = join(packageDir, "runs", tag);
mkdirSync(shotDir, { recursive: true });
const SENTENCE = "AI render discarded from session memory.";

const regionText = (page) => page.evaluate(() => document.querySelector('section[aria-label="Latest AI render"]')?.innerText ?? "");
const statusTexts = (page) => page.evaluate(() => [...document.querySelectorAll('[role="status"]')].filter((e) => e.getClientRects().length > 0).map((e) => e.textContent.trim()).filter(Boolean));
function makeRecorder(evidence, walk) {
  return (stage, id, pass, detail) => {
    walk.checks.push({ stage, id, pass: !!pass, detail });
    evidence.checks.push({ viewport: walk.name, stage, id, pass: !!pass, detail });
    console.log(`  ${pass ? "ok  " : "FAIL"} ${walk.name.split("-")[0]} ${stage} ${id}: ${detail}`);
    return !!pass;
  };
}
async function shot(page, evidence, walk, name) {
  const path = join(shotDir, `${name}-${walk.name}.png`);
  const bytes = await page.screenshot({ path, fullPage: false });
  evidence.screenshots.push({ file: `runs/${tag}/${name}-${walk.name}.png`, viewport: walk.name, bytes: bytes.length, sha256: sha(bytes) });
}

async function walkOne(browser, vp, evidence) {
  const errors = [], { context, page } = await boot(browser, vp, baseUrl, errors);
  const walk = { name: vp.name, viewport: { width: vp.width, height: vp.height }, checks: [] };
  evidence.runs.push(walk);
  const record = makeRecorder(evidence, walk), state = {};
  try {
    await openDrawing(page, "viewpoint-source.svg", "image/svg+xml", Buffer.from(SYNTHETIC_SVG), 3000);
    await openDesignWorkspace(page);
    await installProviders(page, state);
    const made = await askForRender(page, state, "png");
    await collapseAssistant(page);
    await openVisualiseTab(page, "Renders");
    await page.locator('section[aria-label="Latest AI render"] img').waitFor({ timeout: 30000 });
    record("R0", "render-is-present", made.posted === 1 && (await regionText(page)).includes("AI VISUALISATION"), `the assistant made a render (${made.posted} service request); the Renders page shows it`);

    // Discard by keyboard
    const tabs = await tabUntil(page, { tag: "BUTTON", label: "Discard" });
    record("D1", "discard-is-reached-by-tab", tabs > 0, `${tabs} Tab presses from the top of the page`);
    await shot(page, evidence, walk, "D1-discard-focused");
    await page.keyboard.press("Space");
    await page.waitForTimeout(700);
    const gone = await regionText(page);
    record("D1", "render-is-removed", gone.includes("NONE") && gone.includes("No AI render in this session") && (await page.getByRole("button", { name: "Download image" }).count()) === 0, "the page reads NONE / No AI render in this session and Download image is gone");
    const info = await activeInfo(page);
    record("D1", "focus-stays-on-the-page", info.tag !== "BODY" && info.onScreen, `focus is on ${info.tag} "${info.label}" (on screen ${info.onScreen}); BODY would send the keyboard user back to the top of the page`);
    record("D1", "focus-is-on-a-named-element", info.label.length > 3 && /latest ai render/i.test(info.label), `the focused element is named "${info.label}"`);
    const focusedNode = await page.evaluate(() => { const e = document.activeElement; return e ? { name: e.getAttribute("aria-label"), tabindex: e.getAttribute("tabindex") } : null; });
    const ax = visible((await axNodesIn(page, 'section[aria-label="Latest AI render"]')).nodes).find((n) => n.name === "Latest AI render");
    record("D1", "accessibility-tree-names-the-focused-region", !!ax && ax.focusable, ax ? `role ${ax.role}; name "${ax.name}"; focusable ${ax.focusable}; element tabindex ${focusedNode?.tabindex}` : "no accessibility node named Latest AI render");
    record("D1", "focus-has-a-visible-indicator", info.outline, `outline or shadow drawn on the focused element: ${info.outline}`);
    const said = await statusTexts(page);
    record("D1", "status-says-what-happened", said.some((t) => t === SENTENCE), `visible role=status texts: ${said.map((t) => t.slice(0, 70)).join(" | ")}`);
    await shot(page, evidence, walk, "D1-after-discard");

    // Tab goes on from there
    await page.keyboard.press("Tab"); await page.waitForTimeout(250);
    const next = await activeInfo(page);
    const order = await page.evaluate(() => { const r = document.querySelector('section[aria-label="Latest AI render"]')?.getBoundingClientRect(), a = document.activeElement?.getBoundingClientRect(); return r && a && document.activeElement !== document.body ? { regionTop: Math.round(r.top), nextTop: Math.round(a.top) } : null; });
    record("D2", "tab-continues-from-the-region", next.tag !== "BODY" && next.label !== info.label && !!order && order.nextTop >= order.regionTop, `Tab from the region lands on ${next.tag} "${next.label}" ${order ? `at ${order.nextTop}px, the region starts at ${order.regionTop}px` : "(no element)"}: it must come after the region, not at the top of the page`);

    // a new render clears the sentence
    await backToDesign(page);
    await askForRender(page, state, "png");
    await collapseAssistant(page);
    await openVisualiseTab(page, "Renders");
    await page.locator('section[aria-label="Latest AI render"] img').waitFor({ timeout: 30000 });
    const again = await statusTexts(page);
    record("D3", "new-render-clears-the-sentence", !again.includes(SENTENCE) && (await regionText(page)).includes("AI VISUALISATION"), `with a new render present the visible status texts are: ${again.map((t) => t.slice(0, 60)).join(" | ") || "(none)"}`);

    // a reload leaves nothing
    await page.reload({ waitUntil: "domcontentloaded" }); await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 }); await page.waitForTimeout(2000);
    await openVisualiseTab(page, "Renders");
    const afterReload = await statusTexts(page);
    record("D4", "reload-leaves-no-sentence-and-no-render", !afterReload.includes(SENTENCE) && (await regionText(page)).includes("NONE"), "after a reload the page reads NONE and shows no discard sentence");
    record("end", "no-browser-errors", errors.length === 0, errors.length ? errors.join(" | ").slice(0, 300) : "no page errors or console errors");
  } finally { await context.close(); }
}

const evidence = makeEvidence({ schema: "xray.fix3d.discard/v1", baseUrl, mode: tag, repoRoot, sourcePaths: ["src/studio/RenderStudio.tsx"], fixtures: {} });
const browser = await chromium.launch({ headless: true });
let failure = null;
try { for (const vp of sizes) { console.log(`--- ${vp.name}`); await walkOne(browser, vp, evidence); } } catch (error) { failure = error; console.error(error); } finally { await browser.close(); }
const failed = evidence.checks.filter((c) => !c.pass);
evidence.result = failure ? "ERROR" : failed.length ? "CHECKS-FAILED" : "PASS";
evidence.failedIds = Object.fromEntries(evidence.runs.map((w) => [w.name, w.checks.filter((c) => !c.pass).map((c) => `${c.stage}:${c.id}`)]));
evidence.summary = { total: evidence.checks.length, failed: failed.length };
if (failure) evidence.failure = String(failure.stack ?? failure).slice(0, 1500);
evidence.runs = evidence.runs.map((w) => ({ name: w.name, viewport: w.viewport, checks: w.checks.length, passed: w.checks.filter((c) => c.pass).length }));
evidence.finishedAt = new Date().toISOString();
writeFileSync(join(packageDir, "browser", `discard-${tag}.json`), JSON.stringify(evidence, null, 2) + "\n");
console.log(`discard ${tag}: ${evidence.result}; ${evidence.checks.length - failed.length}/${evidence.checks.length} checks pass`);
for (const f of failed) console.log("  FAIL", f.viewport.split("-")[0], `${f.stage}:${f.id}`);
process.exit(evidence.result === "PASS" ? 0 : 1);
