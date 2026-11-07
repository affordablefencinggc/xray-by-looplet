// Project library layout at phone width (wk-b12, 2026-11-07; chief GO, answers ROAD question 75). The Project library rows were broken at 390 px: the four buttons of the open
// project's row took the whole row and squeezed its name and id into a column one character wide, and the "Find a project" box was cut to "Name or pro".
// Headless Chromium, a fresh profile per size, real clicks and typing. Four sizes: the two GATED sizes (1280x800, 834x1112) and, LOOK-ONLY because the repository does not gate on them
// and the multi-view device frame cannot host this app headless (blank framed page and a bootstrap error), plain viewports at 390x844 and 820x1180.
//
//   node library-layout.mjs <base url> [--label=before|after] [--expect-red=css-media-disabled]
//
// Assertions (soft: each is recorded and the journey carries on), for the Active view (the open project's row and a second row) and the Recycle bin view (a binned row):
//   nameNotSqueezed   every row's name is at most two lines high and at least 60 px wide (not one character per line)
//   idNotSqueezed     every row's project id is at most three lines high
//   buttonsInside     every row button lies inside the dialog's width
//   findProjectNotCut the "Find a project" box is wide enough to show its whole placeholder "Name or project ID"
//   noSidewaysScroll  the library dialog does not scroll sideways
// PREDICTION (written before the fix): on the current CSS only the 390 px size fails, and it fails exactly active-nameNotSqueezed, active-idNotSqueezed, active-findProjectNotCut and
// bin-findProjectNotCut; the other three sizes pass everything. After the fix every size passes. With the fix broken on purpose (--expect-red=css-media-disabled: the fix's media
// query is switched off by one line) the failing set is the same as before the fix. Captures of both views at the gated sizes are kept per label for the before/after pixel comparison.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { makeEvidence, finish, clean, bootPage } from "../../2026-10-27-lifecycle-lib/lib.mjs";

const baseUrl = process.argv[2] ?? "http://127.0.0.1:8128/";
const label = (process.argv.find((a) => a.startsWith("--label=")) ?? "--label=after").slice(8);
const redArg = (process.argv.find((a) => a.startsWith("--expect-red=")) ?? "").slice(13);
const red = Boolean(redArg);
const packageDir = join(import.meta.dirname, ".."), repoRoot = join(packageDir, "..", "..", "..");
const tag = red ? "red-" + redArg : label;
const resultPath = join(import.meta.dirname, `library-layout-${tag}.json`);
const SIZES = [
  { name: "desktop-1280x800", width: 1280, height: 800, gated: true }, { name: "tablet-834x1112", width: 834, height: 1112, gated: true },
  { name: "phone-390x844", width: 390, height: 844, gated: false }, { name: "small-tablet-820x1180", width: 820, height: 1180, gated: false },
];
const PREDICTED_BEFORE = { "phone-390x844": ["active-findProjectNotCut", "active-idNotSqueezed", "active-nameNotSqueezed", "bin-findProjectNotCut"] };
const BREAKS = { "css-media-disabled": { file: "src/studio/projectLibrary.css", from: "@media (max-width: 520px) {", to: "@media (max-width: 0px) {", why: "the narrow-screen rules of the library are switched off" } };
const brk = red ? BREAKS[redArg] : null;
if (red && !brk) { console.error("unknown break; one of " + Object.keys(BREAKS).join(", ")); process.exit(2); }
const original = brk ? { path: join(repoRoot, brk.file), bytes: readFileSync(join(repoRoot, brk.file)), blob: execFileSync("git", ["hash-object", brk.file], { cwd: repoRoot, encoding: "utf8" }).trim() } : null;
if (brk) {
  const text = original.bytes.toString("utf8");
  if (text.split(brk.from).length !== 2) { console.error("the line to break must occur exactly once in " + brk.file); process.exit(2); }
  writeFileSync(original.path, text.replace(brk.from, () => brk.to));
}
const evidence = makeEvidence({ schema: "xray.library-layout/v1", baseUrl, mode: red ? "red" : label, repoRoot, sourcePaths: ["src/studio/projectLibrary.css", "src/studio/ProjectLibrary.tsx"] });
evidence.break = redArg || null; evidence.breakWhy = brk?.why ?? null; evidence.predictedBefore = PREDICTED_BEFORE; evidence.checks = []; evidence.metrics = [];
const squash = (t) => clean(t).replace(/\s+/g, " ").trim();
const MAIN = (page, name) => page.getByRole("button", { name, exact: true }).first();
const DIALOGS = 'dialog[open], [role="dialog"]';
async function closeDialogs(page) {
  for (let i = 0; i < 6; i++) {
    const open = page.locator(DIALOGS);
    if (!(await open.count())) return;
    const closer = open.last().getByRole("button", { name: /^Close/ }).first();
    if (await closer.count()) await closer.click().catch(() => {}); else await page.keyboard.press("Escape");
    await page.waitForTimeout(500);
  }
}
const jobIdOf = (page) => page.evaluate(() => { try { return JSON.parse(localStorage.getItem("xray:fencing-job:v2")).id; } catch { return null; } });
async function openLibrary(page) { await closeDialogs(page); await MAIN(page, "Project").click(); await page.waitForTimeout(700); await page.getByRole("dialog").getByRole("button", { name: "Project library", exact: true }).first().click(); await page.waitForSelector(".project-library"); await page.waitForTimeout(900); }
/** The measurements the assertions need, read from the page. */
const measure = (page) => page.evaluate(() => {
  const dialog = [...document.querySelectorAll("dialog[open]")].at(-1), lib = document.querySelector(".project-library"), dr = dialog.getBoundingClientRect();
  const lines = (el) => { const cs = getComputedStyle(el), lh = parseFloat(cs.lineHeight) || 1.3 * parseFloat(cs.fontSize); return Math.round((el.getBoundingClientRect().height / lh) * 10) / 10; };
  const rows = [...document.querySelectorAll(".project-library-list li")].map((li) => {
    const s = li.querySelector("strong"), c = li.querySelector("code"), sr = s.getBoundingClientRect(), cr = c.getBoundingClientRect();
    return { name: s.textContent, nameWidth: Math.round(sr.width), nameLines: lines(s), idWidth: Math.round(cr.width), idLines: lines(c), liHeight: Math.round(li.getBoundingClientRect().height),
      buttonsOutside: [...li.querySelectorAll("button")].filter((b) => b.getBoundingClientRect().right > dr.right + 1 || b.getBoundingClientRect().left < dr.left - 1).map((b) => b.textContent.trim()) };
  });
  const input = lib.querySelector('input[aria-label="Find a project"]'), ics = getComputedStyle(input), ctx = document.createElement("canvas").getContext("2d");
  ctx.font = `${ics.fontStyle} ${ics.fontWeight} ${ics.fontSize} ${ics.fontFamily}`;
  const need = ctx.measureText(input.placeholder).width, have = input.clientWidth - parseFloat(ics.paddingLeft) - parseFloat(ics.paddingRight);
  return { dialogWidth: Math.round(dr.width), dialogScrollWidth: dialog.scrollWidth, dialogClientWidth: dialog.clientWidth, rows, find: { placeholder: input.placeholder, inputWidth: Math.round(input.getBoundingClientRect().width), placeholderNeeds: Math.round(need), contentHas: Math.round(have) } };
});
function judge(view, m) {
  const out = [];
  const add = (id, ok, detail) => out.push({ id: view + "-" + id, ok, detail });
  add("nameNotSqueezed", m.rows.length > 0 && m.rows.every((r) => r.nameLines <= 2.2 && r.nameWidth >= 60), m.rows.map((r) => ({ name: r.name, width: r.nameWidth, lines: r.nameLines })));
  add("idNotSqueezed", m.rows.every((r) => r.idLines <= 3.2), m.rows.map((r) => ({ name: r.name, width: r.idWidth, lines: r.idLines })));
  add("buttonsInside", m.rows.every((r) => r.buttonsOutside.length === 0), m.rows.map((r) => ({ name: r.name, outside: r.buttonsOutside })));
  add("findProjectNotCut", m.find.placeholderNeeds <= m.find.contentHas + 1, m.find);
  add("noSidewaysScroll", m.dialogScrollWidth <= m.dialogClientWidth + 1, { scrollWidth: m.dialogScrollWidth, clientWidth: m.dialogClientWidth });
  return out;
}
/** Volatile text is replaced before a capture so two runs of the same layout are pixel comparable (the ids are random). */
const maskForCapture = (page) => page.evaluate(() => { for (const c of document.querySelectorAll(".project-library-list code")) c.textContent = "job-00000000-0000-0000-0000-000000000000"; });

let browser = null;
try {
  browser = await chromium.launch({ headless: true });
  evidence.browser = { channel: "chromium", headless: true, version: browser.version() };
  for (const size of SIZES) {
    const errors = [];
    const { context, page } = await bootPage(browser, size, baseUrl, errors);
    page.setDefaultTimeout(30000);
    const shot = async (view) => { await maskForCapture(page); const path = join(packageDir, "captures", tag, size.name, view + ".png"); mkdirSync(join(packageDir, "captures", tag, size.name), { recursive: true }); await page.screenshot({ path }); return "captures/" + tag + "/" + size.name + "/" + view + ".png"; };
    // two projects: the open one (typed name) and a second, which is then binned
    await page.locator(".project-name").click();
    await page.getByLabel("Project name", { exact: true }).fill("Open project");
    await page.getByRole("button", { name: "Save project name" }).click();
    await page.waitForFunction(async () => (await import("/src/studio/store.ts")).useStudio.getState().job.name === "Open project", null, { timeout: 30000 });
    await closeDialogs(page);
    const job1 = await jobIdOf(page);
    await MAIN(page, "Project").click(); await page.waitForTimeout(600);
    await page.getByRole("dialog").getByRole("button", { name: /^New/ }).first().click(); await page.waitForTimeout(600);
    await page.getByRole("button", { name: /Save and start new project/ }).first().click(); await page.waitForTimeout(2500);
    await closeDialogs(page);
    await page.locator(".project-name").click();
    await page.getByLabel("Project name", { exact: true }).fill("Second project");
    await page.getByRole("button", { name: "Save project name" }).click();
    await page.waitForFunction(async () => (await import("/src/studio/store.ts")).useStudio.getState().job.name === "Second project", null, { timeout: 30000 });
    await closeDialogs(page);
    await openLibrary(page);
    const activeM = await measure(page);
    const activeShot = await shot("active");

    evidence.checks.push(...judge("active", activeM).map((c) => ({ viewport: size.name, ...c })));
    // bin the first project (the open one is the second), then look at the bin
    const entry = page.locator(`li[data-project-id="${job1}"]`); // by attribute: the capture masks the visible ids
    await entry.getByRole("button", { name: "Move to bin" }).click(); await page.waitForTimeout(1200);
    await page.getByRole("button", { name: "Recycle bin", exact: true }).last().click(); await page.waitForTimeout(900);
    const binM = await measure(page);
    const binShot = await shot("bin");

    evidence.checks.push(...judge("bin", binM).map((c) => ({ viewport: size.name, ...c })));
    // Rows captures come LAST, so the scrolling they need cannot change the two pixel-compared captures above: the bin list scrolled into view, then Restore (the project is back under Active), then the Active list scrolled into view.
    await page.locator(".project-library-list").first().scrollIntoViewIfNeeded(); await page.waitForTimeout(300);
    const binRowsShot = await shot("bin-rows");
    await page.getByRole("button", { name: "Restore", exact: true }).first().click(); await page.waitForTimeout(1200);
    await page.getByRole("button", { name: "Active", exact: true }).last().click(); await page.waitForTimeout(800);
    await page.locator(".project-library-list").first().scrollIntoViewIfNeeded(); await page.waitForTimeout(300);
    const activeRowsShot = await shot("active-rows");
    evidence.metrics.push({ viewport: size.name, gated: size.gated, active: activeM, bin: binM, captures: [activeShot, binShot, activeRowsShot, binRowsShot] });
    for (const c of evidence.checks.filter((x) => x.viewport === size.name)) console.log(`[${size.name}] ${c.ok ? "ok  " : "RED "} ${c.id}${c.ok ? "" : " " + JSON.stringify(c.detail).slice(0, 200)}`);
    evidence.browserErrors = [...(evidence.browserErrors ?? []), ...errors.map((e) => size.name + ": " + clean(e))];
    await context.close();
  }
  const failedPerSize = Object.fromEntries(SIZES.map((s) => [s.name, evidence.checks.filter((c) => c.viewport === s.name && !c.ok).map((c) => c.id).sort()]));
  evidence.failedPerSize = failedPerSize;
  const expected = (label === "before" || red) ? Object.fromEntries(SIZES.map((s) => [s.name, [...(PREDICTED_BEFORE[s.name] ?? [])].sort()])) : Object.fromEntries(SIZES.map((s) => [s.name, []]));
  evidence.expected = expected;
  assert.deepEqual(failedPerSize, expected, `failed checks per size must equal the prediction for ${tag}`);
  assert.deepEqual((evidence.browserErrors ?? []).filter((e) => !/quota/i.test(e)), [], "no browser errors");
  finish(evidence, resultPath, null);
} catch (error) { finish(evidence, resultPath, error); }
finally {
  await browser?.close();
  if (original) {
    writeFileSync(original.path, original.bytes);
    const restored = execFileSync("git", ["hash-object", brk.file], { cwd: repoRoot, encoding: "utf8" }).trim() === original.blob && execFileSync("git", ["diff", "--stat", "--", brk.file], { cwd: repoRoot, encoding: "utf8" }) === "";
    evidence.restored = { [brk.file]: restored };
    evidence.result = evidence.result === "PASS" && restored ? "RED AS EXPECTED" : "UNEXPECTED";
    writeFileSync(resultPath, JSON.stringify(evidence, null, 2) + "\n");
    if (!restored) { console.error("THE BREAK WAS NOT RESTORED: " + brk.file); process.exitCode = 3; }
  }
}
console.log(`library-layout ${tag}: ${evidence.result}` + (evidence.failure ? " " + evidence.failure.slice(0, 400) : ""));
process.exit(evidence.result === "PASS" || evidence.result === "RED AS EXPECTED" ? (process.exitCode ?? 0) : 1);
