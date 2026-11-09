// Q-10, second slice: a declared checker and limitations are frozen into every logged export and shown in Checks > Evidence & exports. Headless Chromium, real clicks and real
// downloads, fresh profile per size (desktop 1280x800 and tablet 834x1112). One journey:
//   1. Design > Architectural workspace > Load demonstration, Export DXF with no sign-off set: the entry says "No professional sign-off recorded for this export."
//   2. A name alone is refused in words, then limitations alone are refused in words; nothing is saved.
//   3. Both are typed and saved; Export DXF again (a real download): the new entry carries "Checked by ... (typed, not verified), signed <day> at architectural design revision N. Declared limitations: ...",
//      and the earlier entry still says it was made unsigned. The evidence manifest is downloaded too: it carries the sign-off at the project record revision.
//   4. The design is renamed (the design revision moves on) and exported again: the entry says the sign-off was typed at revision N but the export was made from N+1, so it may not cover the changes since.
//   5. The sign-off is changed (a second checker, other limitations) and exported again: the new entry carries the new one, every earlier entry keeps what it was made with. A reload keeps all of it.
//   node signoff.mjs <base url> [--expect-red] [--tag=name]
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { join } from "node:path";
import { chromium } from "playwright";
import { boot, clean, finish, makeEvidence, repoRootOf, shotWriter, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";

const repoRoot = repoRootOf(import.meta.url), packageDir = join(import.meta.dirname, "..");
const baseUrl = process.argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8125/";
const red = process.argv.includes("--expect-red");
const tag = (process.argv.find((a) => a.startsWith("--tag=")) ?? "").slice(6);
const resultPath = join(import.meta.dirname, red ? `signoff-red${tag ? "-" + tag : ""}.json` : "signoff.json");
const evidence = makeEvidence({ schema: "xray.q10.export-sign-off/v1", baseUrl, mode: red ? "red" : "green", repoRoot,
  sourcePaths: ["src/studio/exportSignOff.ts", "src/studio/exportLog.ts", "src/studio/ExportLogPanel.tsx", "src/studio/exportLog.css"] });
const shot = shotWriter({ packageDir, evidence, red, redDir: tag ? `runs-red-${tag}` : "runs-red" });
const sha = (b) => createHash("sha256").update(b).digest("hex");

const CHECKER = "A. Synthetic Checker", LIMITS = "Geometry and quantities only; not structural, not code compliance", CHECKER2 = "B. Synthetic Reviewer", LIMITS2 = "Quantities only; drawings not reviewed";
const log = (page) => page.locator('section[aria-label="Exports from this project"]');
const rows = (page) => log(page).locator("li").evaluateAll((els) => els.map((e) => ({ kind: e.querySelector("strong")?.innerText ?? "", sha: e.querySelector("code:nth-of-type(2)")?.innerText ?? "", state: e.getAttribute("data-export-state"),
  sign: e.querySelector("[data-signoff-state]")?.getAttribute("data-signoff-state") ?? "", text: e.innerText.replace(/\s+/g, " ") })));
const openEvidence = async (page) => {
  await page.getByRole("button", { name: "Checks", exact: true }).first().click(); await page.waitForTimeout(700);
  await page.getByRole("button", { name: "Evidence & exports", exact: true }).first().click(); await log(page).waitFor({ timeout: 20000 }); await page.waitForTimeout(700);
};
const openDesign = async (page) => {
  await page.getByRole("button", { name: "Design", exact: true }).first().click(); await page.waitForTimeout(1200);
  await page.getByRole("button", { name: "Architectural workspace", exact: true }).first().click(); await page.waitForTimeout(1200);
};
const download = async (page, button) => {
  const [dl] = await Promise.all([page.waitForEvent("download", { timeout: 60000 }), button.click()]);
  const bytes = readFileSync(await dl.path()); await page.waitForTimeout(1000); return { bytes, filename: dl.suggestedFilename() };
};
const entryShot = async (page, vp, file, caption, which) => {
  const li = log(page).locator("li")[which === "last" ? "last" : "nth"](which === "last" ? undefined : which); // the entry alone, centred so the fixed bars do not cover it
  await li.evaluate((el) => el.scrollIntoView({ block: "center" })); await page.waitForTimeout(300);
  await shot(page, vp.name, file, caption, li);
};
const exportDxf = async (page) => { await openDesign(page); return download(page, page.getByRole("button", { name: "Export DXF", exact: true })); };

let browser = null, failure = null;
const failures = [];
try {
  browser = await chromium.launch({ headless: true });
  for (const vp of viewports) {
    const errors = [], run = { name: vp.name, viewport: vp, steps: [] }; evidence.runs.push(run);
    let context = null, page = null;
    const note = (id, text, pass = true) => { run.steps.push({ id, pass, text }); if (!pass) throw Error(`${vp.name}: ${id}: ${text}`); };
    try {
      const booted = await boot(browser, vp, baseUrl, errors); context = booted.context; page = booted.page;
      await openDesign(page);
      await page.getByRole("button", { name: "Load demonstration" }).click(); await page.waitForTimeout(2500);

      // 1. Export with no sign-off set.
      const dxf1 = await exportDxf(page);
      await openEvidence(page);
      let list = await rows(page);
      let head = clean(await log(page).locator("> p").first().innerText()).replace(/\s+/g, " ");
      const current = clean(await log(page).locator("[data-signoff-current]").innerText()).replace(/\s+/g, " ");
      note("an-export-with-no-sign-off-says-so", `${list[0]?.text} || ${head}`, list.length === 1 && list[0].sign === "unsigned" && /No professional sign-off recorded for this export\./.test(list[0].text) && /1 recorded\. All current\. 1 without a professional sign-off\./.test(head));
      const explain = clean(await log(page).locator("[data-signoff-note]").innerText()).replace(/\s+/g, " ");
      note("the-form-says-none-is-set-and-what-the-name-is", `${current} || ${explain}`, current === "No sign-off is set, so exports are recorded as unsigned." && explain === "The name is typed by you; there are no accounts, so it is a declaration and not a verified identity. It is recorded in this list with each export; it is not written inside the exported file.");
      await shot(page, vp.name, "01-unsigned-export.png", "no sign-off set: the DXF entry says no professional sign-off was recorded for it", log(page));

      // 2. One half is refused in words; nothing is saved.
      const form = log(page).locator('[aria-label="Sign-off for exports"]');
      await form.getByLabel("Checked by").fill(CHECKER); await form.getByRole("button", { name: "Save sign-off" }).click(); await page.waitForTimeout(400);
      let alert = clean((await form.locator("[data-signoff-error]").allInnerTexts())[0] ?? "(no message was shown)");
      note("a-name-without-limitations-is-refused", alert, alert === "State what this check does not cover, or clear the checker name.");
      await form.getByLabel("Checked by").fill(""); await form.getByLabel("Declared limitations").fill(LIMITS); await form.getByRole("button", { name: "Save sign-off" }).click(); await page.waitForTimeout(400);
      alert = clean((await form.locator("[data-signoff-error]").allInnerTexts())[0] ?? "(no message was shown)");
      note("limitations-without-a-name-are-refused", alert, alert === "Name who checked, or clear the declared limitations.");
      note("nothing-was-saved", clean(await form.locator("[data-signoff-current]").innerText()).slice(0, 80), /^No sign-off is set, so exports are recorded as unsigned\./.test(clean(await form.locator("[data-signoff-current]").innerText())) && (await form.locator("[data-signoff-saved]").count()) === 0);
      await shot(page, vp.name, "02-one-half-refused.png", "limitations without a checker name: refused in words, nothing saved", log(page));

      // 3. Both are saved; the next export carries them.
      await form.getByLabel("Checked by").fill(CHECKER); await form.getByRole("button", { name: "Save sign-off" }).click(); await page.waitForTimeout(500);
      note("the-sign-off-is-saved", clean(await form.locator("[data-signoff-saved]").innerText()), (await form.locator("[data-signoff-saved]").innerText()).startsWith("Sign-off saved. Exports made from now on record it.") && (await form.locator("[data-signoff-error]").count()) === 0);
      const dxf2 = await exportDxf(page);
      const manifest = await (async () => { await openEvidence(page); return download(page, page.getByRole("button", { name: /Export current manifest/ })); })();
      await openEvidence(page); await page.waitForTimeout(600);
      list = await rows(page);
      const designRev = /architectural design revision (\d+)\./.exec(list.find((r) => /DXF/.test(r.kind) && r.sign === "signed")?.text ?? "")?.[1];
      note("the-new-dxf-entry-carries-the-sign-off", list[1]?.text ?? "",
        list.length === 3 && /Architectural design \(DXF\)/.test(list[1].kind) && list[1].sign === "signed"
        && new RegExp(`Checked by ${CHECKER} \\(typed, not verified\\), signed 20\\d\\d-\\d\\d-\\d\\d at architectural design revision \\d+\\. Declared limitations: ${LIMITS}`).test(list[1].text));
      note("the-manifest-entry-carries-it-at-the-project-revision", list[0]?.text ?? "",
        /Evidence manifest/.test(list[0].kind) && list[0].sign === "signed" && new RegExp(`Checked by ${CHECKER} \\(typed, not verified\\), signed 20\\d\\d-\\d\\d-\\d\\d at project record revision \\d+\\. Declared limitations: ${LIMITS}`).test(list[0].text));
      note("the-earlier-entry-keeps-saying-it-was-unsigned", list[2]?.text ?? "", list[2].sign === "unsigned" && list[2].sha.startsWith(sha(dxf1.bytes).slice(0, 12)));
      note("the-listed-hash-is-the-hash-of-the-downloaded-bytes", `${list[1].sha} against ${sha(dxf2.bytes).slice(0, 12)}; manifest ${list[0].sha} against ${sha(manifest.bytes).slice(0, 12)}`, list[1].sha === sha(dxf2.bytes).slice(0, 12) && list[0].sha === sha(manifest.bytes).slice(0, 12));
      head = clean(await log(page).locator("> p").first().innerText()).replace(/\s+/g, " ");
      note("the-header-counts-one-without-a-sign-off", head, /1 without a professional sign-off\./.test(head));
      await entryShot(page, vp, "03a-manifest-entry-signed.png", "the evidence manifest entry carries the sign-off at the project record revision", 0);
      await entryShot(page, vp, "03b-new-dxf-entry-signed.png", "the DXF exported after the sign-off was saved carries it at the architectural design revision", 1);
      await entryShot(page, vp, "03c-earlier-dxf-entry-unsigned.png", "the DXF exported before the sign-off stays unsigned", 2);

      // 4. The design moves on; the next export says the sign-off may not cover it.
      await openDesign(page);
      await page.getByRole("button", { name: "Drawing studio", exact: true }).first().click(); await page.waitForTimeout(800);
      await page.getByLabel("Design name", { exact: true }).first().fill("Renamed after the sign-off"); await page.keyboard.press("Tab"); await page.waitForTimeout(1500);
      const dxf3 = await exportDxf(page);
      await openEvidence(page);
      list = await rows(page);
      note("an-export-from-a-later-revision-says-the-sign-off-may-not-cover-it", list[0]?.text ?? "",
        list[0].sign === "signed-earlier" && new RegExp(`Checked by ${CHECKER} \\(typed, not verified\\), signed 20\\d\\d-\\d\\d-\\d\\d at architectural design revision ${designRev}, but this export was made from revision \\d+: the sign-off may not cover the changes since\\. Declared limitations: ${LIMITS}`).test(list[0].text));
      note("the-hash-matches-the-third-download", `${list[0].sha} against ${sha(dxf3.bytes).slice(0, 12)}`, list[0].sha === sha(dxf3.bytes).slice(0, 12));
      await entryShot(page, vp, "04-signed-before-the-change.png", "an export made after the design was renamed: the sign-off was typed at an earlier revision and may not cover it", 0);

      // 5. A new sign-off; earlier entries keep theirs; a reload keeps everything.
      const form2 = log(page).locator('[aria-label="Sign-off for exports"]');
      await form2.getByLabel("Checked by").fill(CHECKER2); await form2.getByLabel("Declared limitations").fill(LIMITS2); await form2.getByRole("button", { name: "Save sign-off" }).click(); await page.waitForTimeout(500);
      await exportDxf(page);
      await page.reload({ waitUntil: "domcontentloaded" }); await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 }); await page.waitForTimeout(2500);
      await openEvidence(page);
      list = await rows(page);
      const who = (r) => (/Checked by (.+?) \(typed, not verified\)/.exec(r.text) ?? [])[1] ?? null;
      note("the-new-sign-off-is-on-the-new-entry-and-the-earlier-ones-keep-theirs-after-a-reload", list.map((r) => `${r.kind.slice(0, 12)}:${who(r)}`).join(" | "),
        list.length === 5 && who(list[0]) === CHECKER2 && list[0].sign === "signed" && who(list[1]) === CHECKER && who(list[2]) === CHECKER && who(list[3]) === CHECKER && who(list[4]) === null
        && new RegExp(`Declared limitations: ${LIMITS2}$`).test(list[0].text) && new RegExp(`Declared limitations: ${LIMITS}$`).test(list[1].text));
      await entryShot(page, vp, "05a-newest-entry-new-checker.png", "after a new sign-off and a reload: the newest entry carries the second checker and the second limitations", 0);
      await entryShot(page, vp, "05b-the-first-export-is-still-unsigned.png", "the oldest entry, made before any sign-off was set, still says it was made unsigned", "last");

      await context.close();
      if (errors.length) throw Error(`${vp.name}: browser errors: ${errors.slice(0, 3).join(" | ")}`);
      evidence.browserErrors.push(...errors.map((e) => `${vp.name}: ${e}`));
    } catch (error) {
      run.failure = clean(error instanceof Error ? error.message : error); failures.push(run.failure);
      if (page) {
        await shot(page, vp.name, "99-state-at-the-failing-check.png", "what the panel showed at the check that failed", log(page)).catch(() => {});
        for (const [file, index] of [["99b-newest-entry.png", 0], ["99c-second-entry.png", 1]]) await entryShot(page, vp, file, "an entry at the check that failed", index).catch(() => {});
      }
      await context?.close().catch(() => {});
    }
  }
  if (failures.length) throw Error(failures.map((m) => m.slice(0, 900)).join(" || "));
} catch (error) { failure = error; }
finally { await browser?.close(); }
finish(evidence, resultPath, failure);
if (red) { console.log(failure ? `Sign-off red run failed as expected: ${evidence.failure}` : "Sign-off red run PASSED: the build under test is not the broken one"); process.exitCode = failure ? 0 : 1; }
else if (failure) { console.error(evidence.failure); process.exitCode = 1; }
else console.log(`Sign-off PASS: ${evidence.runs.length} runs, ${evidence.walks.reduce((a, r) => a + r.steps.length, 0)} checks, ${evidence.screenshots.length} captures`);
