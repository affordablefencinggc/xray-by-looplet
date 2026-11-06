// B-01 and B-07 re-proof (2026-10-28, w-reprove). New Playwright harness; the 2026-09-11 proofs used a CDP scenario that
// clicked with element.click() and set input values in script. This run uses real mouse clicks, keyboard typing and the real
// file chooser at 1280x800 and 834x1112, with the synthetic B-04 SVG reused unchanged.
// B-01: two projects with the same display name get distinct ids and each reopens as itself.
// B-07: archiving a project removes it from Active; restoring returns it intact (id, revision, source record, drawing bytes),
//       and only the registry marker changes while the project's stored record stays byte-identical.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { hostname, tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";

const browserDir = import.meta.dirname, packageDir = dirname(browserDir), repoRoot = resolve(packageDir, "..", "..", "..");
const fixtureRel = "proof/growth/2026-10-21-b04-browser-restart/fixture/Synthetic-B04-Source.svg";
const svg = readFileSync(join(repoRoot, fixtureRel), "utf8"), sha = v => createHash("sha256").update(v).digest("hex"), svgSha = sha(svg);
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8137/";
const NAME = "Library proof";
const RUNS = [{ name: "desktop-1280x800", viewport: { width: 1280, height: 800 } }, { name: "tablet-834x1112", viewport: { width: 834, height: 1112 } }];
const git = args => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 20_000 }).trim(); } catch { return null; } };
const evidence = { schema: "xray.b01-b07.project-library-reprove/v1", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  source: { commit: git(["rev-parse", "HEAD"]), srcChanges: git(["status", "--porcelain", "--", "src"]) },
  fixture: { path: fixtureRel, bytes: Buffer.byteLength(svg), sha256: svgSha }, input: "real file chooser, Playwright locator clicks (CDP mouse), keyboard typing", runs: [], browserErrors: [] };
const pngInfo = b => { assert.ok(b.length > 24 && b[0] === 0x89 && b.toString("ascii", 1, 4) === "PNG"); return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) }; };

async function runOne(spec) {
  const runDir = join(packageDir, "runs", spec.name); mkdirSync(runDir, { recursive: true });
  const run = { name: spec.name, viewport: spec.viewport, checks: [], screenshots: [] }; evidence.runs.push(run);
  const context = await chromium.launchPersistentContext(mkdtempSync(join(tmpdir(), "xray-b01-profile-")), { headless: true, channel: "chrome", viewport: spec.viewport, args: ["--no-first-run", "--no-default-browser-check"] });
  const page = context.pages()[0] ?? await context.newPage(); page.setDefaultTimeout(20_000);
  page.on("console", m => { if (m.type() === "error") evidence.browserErrors.push(`console[${spec.name}]: ${m.text()}`); });
  page.on("pageerror", e => evidence.browserErrors.push(`page[${spec.name}]: ${e.message}`));
  // page.waitForFunction returned before an async predicate was true here (seen 2026-10-28: it returned before the import had
  // happened), so every state wait polls page.evaluate from node instead.
  const until = async (pred, arg, opts) => { const end = Date.now() + (opts?.timeout ?? 30_000); while (Date.now() < end) { if (await page.evaluate(pred, arg)) return; await page.waitForTimeout(150); } throw new Error("timed out waiting for " + String(pred).slice(0, 160)); };
  const check = (id, d) => run.checks.push({ id, pass: true, ...d });
  const shot = async (file, label) => { const bytes = await page.screenshot({ path: join(runDir, file) }); run.screenshots.push({ file: `runs/${spec.name}/${file}`, label, bytes: bytes.length, sha256: sha(bytes), ...pngInfo(bytes) }); };
  const state = () => page.evaluate(async () => { const s = (await import("/src/studio/store.ts")).useStudio.getState();
    return { id: s.job.id, name: s.job.name, revision: s.job.revision, saved: s.lastSavedJobRevision, error: s.persistenceError,
      documents: s.job.documents.filter(d => d.source !== "sample").map(d => ({ id: d.id, name: d.name, sha256: d.sha256 })),
      plan: s.activePlanBinary ? { sha256: s.activePlanBinary.sha256, text: new TextDecoder().decode(s.activePlanBinary.bytes) } : null }; });
  const saved = () => until(async () => { const s = (await import("/src/studio/store.ts")).useStudio.getState(); return s.lastSavedJobRevision === s.job.revision && s.persistenceError === null; }, null, { timeout: 30_000 });
  const settle = async () => { await page.locator('.workbench[data-hydration-status="ready"]').waitFor({ timeout: 30_000 }); await page.waitForTimeout(800); };
  const library = page.getByRole("dialog", { name: "Project library" });
  const openLibrary = async () => {
    if (await library.isVisible().catch(() => false)) return;
    if (!(await page.getByRole("dialog", { name: "Project" }).isVisible().catch(() => false))) await page.getByRole("button", { name: "Project", exact: true }).click();
    await page.getByRole("button", { name: "Project library", exact: true }).click(); await library.waitFor();
  };
  const closeDialogs = async () => { for (let i = 0; i < 3; i++) { const close = page.getByRole("button", { name: "Close", exact: true }).last(); if (!(await close.isVisible().catch(() => false))) break; await close.click(); await page.waitForTimeout(200); } };
  const createProject = async (excludeIds) => {
    await openLibrary();
    await library.getByLabel("New project name").click(); await page.keyboard.type(NAME);
    await library.getByRole("button", { name: "Create project", exact: true }).click();
    await until(async ([n, ex]) => { const s = (await import("/src/studio/store.ts")).useStudio.getState(); return s.job.name === n && !ex.includes(s.job.id); }, [NAME, excludeIds], { timeout: 30_000 });
    await saved(); return state();
  };
  const row = id => library.locator(`li[data-project-id="${id}"]`);
  const listed = () => library.locator("ul.project-library-list > li").evaluateAll(lis => lis.map(li => ({ id: li.dataset.projectId, name: li.querySelector("strong")?.textContent })));
  const openFromLibrary = async id => {
    await openLibrary(); await row(id).getByRole("button", { name: "Open", exact: true }).click();
    await until(async w => (await import("/src/studio/store.ts")).useStudio.getState().job.id === w, id, { timeout: 30_000 }); await saved(); return state();
  };
  const shelf = id => page.evaluate(i => localStorage.getItem("xray:project-shelf:v1:" + i), id);
  const registryEntry = id => page.evaluate(i => (JSON.parse(localStorage.getItem("xray:projects:v1") ?? "null")?.entries ?? []).find(p => p.id === i) ?? null, id);

  try {
    await page.goto(baseUrl); await settle();
    // B-01: project A named NAME, with the synthetic drawing.
    const a0 = await createProject([]);
    await closeDialogs();
    const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Open drawing", exact: true }).click()]);
    await chooser.setFiles({ name: "Synthetic-B04-Source.svg", mimeType: "image/svg+xml", buffer: Buffer.from(svg) });
    await until(async w => (await import("/src/studio/store.ts")).useStudio.getState().activePlanBinary?.sha256 === w, svgSha, { timeout: 30_000 }); await saved();
    const A = await state();
    assert.equal(A.id, a0.id); assert.equal(A.plan.sha256, svgSha); assert.equal(A.plan.text, svg);
    // Project B with exactly the same name.
    const B = await createProject([A.id]);
    assert.equal(B.name, NAME); assert.notEqual(B.id, A.id);
    await openLibrary(); await row(A.id).waitFor(); await row(B.id).waitFor();
    const rows = await listed();
    const same = rows.filter(r => r.name === NAME);
    assert.equal(same.length, 2, "two active projects carry the same display name"); assert.equal(new Set(same.map(r => r.id)).size, 2, "with distinct ids");
    await row(A.id).scrollIntoViewIfNeeded(); await shot("01-two-same-name-projects.png", `Two projects named "${NAME}" with different ids in the library`);
    check("same-name-distinct-ids", { a: A.id, b: B.id, rows });
    const reA = await openFromLibrary(A.id);
    assert.equal(reA.revision, A.revision); assert.equal(reA.plan?.sha256, svgSha); assert.equal(reA.plan?.text, svg);
    const reB = await openFromLibrary(B.id);
    assert.equal(reB.documents.length, 0, "B opens as itself, without A's drawing");
    await page.reload(); await settle();
    const afterReload = await state();
    assert.equal(afterReload.id, B.id);
    const reA2 = await openFromLibrary(A.id);
    assert.equal(reA2.plan?.sha256, svgSha);
    await closeDialogs(); await shot("02-reopened-a.png", "Project A reopened after a reload: its own drawing and revision");
    check("each-reopens-as-itself", { aRevision: reA.revision, aSha256: reA.plan?.sha256, bDocuments: reB.documents.length, afterReloadOpen: afterReload.id, aAfterReload: { revision: reA2.revision, sha256: reA2.plan?.sha256 } });

    // B-07: open B, archive A, check Active/Archived, restore A, reopen it.
    await openFromLibrary(B.id);
    await openLibrary();
    const shelfBefore = await shelf(A.id), regBefore = await registryEntry(A.id);
    assert.ok(shelfBefore, "A is parked on the shelf while B is open");
    await row(A.id).getByRole("button", { name: "Archive", exact: true }).click();
    await library.getByRole("region", { name: "Archive project review" }).getByRole("button", { name: "Confirm archive", exact: true }).click();
    await row(A.id).waitFor({ state: "detached" });
    const activeAfter = await listed();
    assert.ok(!activeAfter.some(r => r.id === A.id), "A has left the Active list");
    await library.getByRole("button", { name: "Archived", exact: true }).click();
    await row(A.id).waitFor();
    const shelfArchived = await shelf(A.id), regArchived = await registryEntry(A.id);
    assert.equal(shelfArchived, shelfBefore, "A's stored record is byte-identical while archived");
    await row(A.id).scrollIntoViewIfNeeded(); await shot("03-a-archived.png", "A listed under Archived, gone from Active");
    check("archived", { activeIds: activeAfter.map(r => r.id), registryBefore: regBefore, registryArchived: regArchived, shelfSha256: sha(shelfBefore) });
    await page.reload(); await settle(); await openLibrary();
    assert.ok(!(await listed()).some(r => r.id === A.id), "A stays out of Active after a reload");
    await library.getByRole("button", { name: "Archived", exact: true }).click();
    await row(A.id).getByRole("button", { name: "Restore", exact: true }).click();
    await row(A.id).waitFor({ state: "detached" });
    await library.getByRole("button", { name: "Active", exact: true }).click();
    await row(A.id).waitFor();
    const shelfRestored = await shelf(A.id), regRestored = await registryEntry(A.id);
    assert.equal(shelfRestored, shelfBefore, "A's stored record is byte-identical after restore");
    assert.ok(regBefore && regArchived && regRestored, "A has a registry entry throughout");
    assert.ok(regArchived.archived, "the registry marks A archived"); assert.ok(!regRestored.archived, "the registry marks A active again");
    const strip = e => Object.fromEntries(Object.entries(e).filter(([k]) => !/archiv|updatedAt/i.test(k)));
    assert.deepEqual(strip(regRestored), strip(regBefore), "apart from the archive marker the registry entry is unchanged");
    const restoredA = await openFromLibrary(A.id);
    assert.equal(restoredA.id, A.id); assert.equal(restoredA.revision, A.revision); assert.equal(restoredA.plan?.sha256, svgSha); assert.equal(restoredA.plan?.text, svg);
    assert.deepEqual(restoredA.documents, A.documents);
    await closeDialogs(); await shot("04-a-restored-and-open.png", "A restored and reopened: same id, revision and drawing bytes");
    check("restored-intact", { projectId: restoredA.id, revision: restoredA.revision, documents: restoredA.documents, sha256: restoredA.plan?.sha256, registryRestored: regRestored });
    check("browser-errors", { count: evidence.browserErrors.length });
  } finally { await context.close(); }
}
try { for (const spec of RUNS) await runOne(spec); }
finally { evidence.finishedAt = new Date().toISOString(); writeFileSync(join(browserDir, "b01-b07-project-library.json"), JSON.stringify(evidence, null, 2) + "\n"); }
assert.deepEqual(evidence.browserErrors, []);
console.log(`B-01 and B-07 acceptance passed at ${RUNS.map(r => r.name).join(" and ")}.`);
