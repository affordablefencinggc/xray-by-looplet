// I-04 "BCF issue exchange": "Viewpoint, object references and discussion survive a second application." Analysis journey, real clicks, ONE project (the demonstration design), every archive read by Python's standard library
// (../verify/read_bcf_deep.py) and every IFC read by web-ifc (../verify/read-ifc-deep.mjs): nothing of the app's own reader. Expectations are computed here from the design the app stored and from the other file, never from the file under test.
//   S1 create a topic with FIVE referenced parts (a storey, a wall, a door, the slab, the roof) and a comment (real clicks)
//   S2 export the BCF, then export the IFC of the same design: the archive holds one topic, one viewpoint and five components
//   S3 CROSS-FORMAT IDENTITY: the BCF project and each selected component IfcGuid equal the GlobalId web-ifc reads for the same element of the IFC; the camera is checked in the IFC coordinate system
//   S4 A SECOND APPLICATION: six packages written by another program (../fixture/make_second_app_bcf.py, standard library, hand-written XML) are imported through the real file chooser: the full package with xml namespace declarations on its root elements (as .NET serializers write them), then without: a text-only topic, a topic without a description,
//      a component named by tool id only, a good topic with a text-only one, and the full package (perspective camera, coloring, exceptions, line, clipping plane, snapshot, comments, labels, priority, assignee, due date, link, an unknown part);
//      refused packages must leave the saved store byte for byte as it was; the full package must come back out of the next export with its markup, viewpoints and snapshot byte for byte, and a comment added in the app joins it without losing a field
//   node i04-bcf-deep-journey.mjs [<base url>] --tag=<name> [--viewport=desktop|tablet|phone] [--mutate=<name>]     phone 390x844 is a look only (checks recorded as observations)
import { chromium } from "playwright";
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { boot, clean, makeEvidence, repoRootOf, sha, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";

const repoRoot = repoRootOf(import.meta.url), packageDir = resolve(import.meta.dirname, "..");
const args = process.argv.slice(2);
const baseUrl = args.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8121/";
const tag = args.find((a) => a.startsWith("--tag=")).slice(6);
const only = args.find((a) => a.startsWith("--viewport="))?.slice(11);
const mutateName = args.find((a) => a.startsWith("--mutate="))?.slice(9) ?? null; // an expected-red run: ONE served module is changed in flight by a browser route; no source file is edited
const MUTATION = mutateName ? JSON.parse(readFileSync(join(import.meta.dirname, "predictions-breaks.json"), "utf8")).breaks[mutateName] : null;
if (mutateName && !MUTATION) throw new Error(`no such mutation ${mutateName}`);
const PHONE = { name: "phone-390x844", width: 390, height: 844, lookOnly: true };
const sizes = [...viewports, PHONE].filter((v) => (only ? v.name.startsWith(only) : !v.lookOnly));
const shotDir = join(packageDir, "runs", tag);
mkdirSync(shotDir, { recursive: true });
const flat = (t) => String(t ?? "").replace(/\s+/g, " ").trim();
const PARTS = ["Ground (storey)", "Wall 3", "D01", "Ground slab", "Main roof"];
const TOPIC_TITLE = "BCF identity review", FIRST_COMMENT = "Check these five parts against the IFC of the same design.", LATER_COMMENT = "A comment added in X-Ray after the import.";
const SECOND = { topic: "5b3d9c1e-1111-4a10-9f01-0000000000a1", title: "Wall 3 clashes with the services route", viewpoints: ["viewpoint-perspective.bcfv", "viewpoint-plan.bcfv"], snapshot: "snapshot-perspective.png" };

const designOf = (page) => page.evaluate(() => { const k = Object.keys(localStorage).find((key) => /^xray:architect:v1:[^:]+$/.test(key)); return k ? JSON.parse(localStorage.getItem(k)) : null; });
const storeKeyRaw = (page) => page.evaluate(() => { const key = Object.keys(localStorage).find((entry) => entry.startsWith("xray:architect:bcf:v1:")); return { key, raw: key ? localStorage.getItem(key) : null }; });
const readBcf = (file) => JSON.parse(execFileSync("python", ["-I", join(packageDir, "verify", "read_bcf_deep.py"), file], { cwd: repoRoot, encoding: "utf8", maxBuffer: 1 << 27, timeout: 120000 }).trim().split("\n").at(-1));
const readIfc = (file) => JSON.parse(execFileSync(process.execPath, [join(packageDir, "verify", "read-ifc-deep.mjs"), file], { cwd: repoRoot, encoding: "utf8", maxBuffer: 1 << 27, timeout: 180000 }).trim().split("\n").at(-1));
const entryHash = (read, name) => read.entries.find((e) => e.name === name)?.sha256 ?? null;

function makeRecorder(evidence, walk, lookOnly) {
  return (stage, id, pass, detail) => {
    walk.checks.push({ stage, id, pass: !!pass, detail });
    const r = { viewport: walk.name, stage, id, pass: !!pass, detail: clean(detail) };
    if (lookOnly) { evidence.observations.push(r); console.log(`  look ${pass ? "ok  " : "NOTE"} ${walk.name} ${stage} ${id}: ${r.detail}`); }
    else { evidence.checks.push(r); console.log(`  ${pass ? "ok  " : "FAIL"} ${walk.name} ${stage} ${id}: ${r.detail}`); }
    return !!pass;
  };
}
const observe = (evidence, walk, stage, id, data, says) => { evidence.observations.push({ viewport: walk.name, stage, id, data, says: clean(says) }); console.log(`  obs  ${walk.name} ${stage} ${id}: ${clean(says)}`); };
async function shot(page, evidence, walk, name, locator) {
  if (MUTATION && !name.startsWith("S4")) return; // expected-red runs keep one capture per size
  if (locator) { await locator.evaluate((el) => el.scrollIntoView({ block: "start" })); await page.waitForTimeout(350); }
  const file = `${walk.name}-${name}.png`, path = join(shotDir, file), bytes = await page.screenshot({ path, fullPage: false });
  evidence.screenshots.push({ file: `runs/${tag}/${file}`, viewport: walk.name, bytes: bytes.length, sha256: sha(bytes) });
}

async function walkOne(browser, vp, evidence) {
  const errors = [], { context, page } = await boot(browser, vp, baseUrl, errors);
  const walk = { name: vp.name, viewport: { width: vp.width, height: vp.height }, checks: [] };
  evidence.runs.push(walk);
  const record = makeRecorder(evidence, walk, !!vp.lookOnly);
  let served = 0;
  if (MUTATION) {
    await context.route((url) => url.pathname.endsWith(MUTATION.module), async (route) => {
      const resp = await route.fetch(); const body = await resp.text(); const n = body.split(MUTATION.from).length - 1;
      if (n !== 1) { console.error(`mutation ${mutateName}: the served ${MUTATION.module} contains the old text ${n} times`); await route.fulfill({ response: resp, body }); return; }
      served += 1; await route.fulfill({ response: resp, body: body.replace(MUTATION.from, () => MUTATION.to) });
    });
    await page.reload({ waitUntil: "domcontentloaded" }); await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 }); await page.waitForTimeout(1500);
  }
  const panelOf = () => page.getByRole("region", { name: "BCF issue exchange" });
  const openBcfTab = async () => {
    await page.getByRole("button", { name: "Design", exact: true }).first().click();
    await page.getByRole("button", { name: "Architectural workspace", exact: true }).click();
    await page.locator("svg.architect-plan").waitFor();
    await page.getByRole("button", { name: "BCF issues", exact: true }).click();
    await panelOf().waitFor({ state: "visible", timeout: 60000 });
    return panelOf();
  };
  const reopen = async () => { await page.reload({ waitUntil: "domcontentloaded" }); await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 }); await page.waitForTimeout(1500); return openBcfTab(); };
  const download = async (label, button) => {
    const [dl] = await Promise.all([page.waitForEvent("download", { timeout: 30000 }), button.click()]);
    const file = join(shotDir, `${walk.name}-${label}`); await dl.saveAs(file);
    return { file, suggested: dl.suggestedFilename() };
  };
  const exportBcf = async (label) => { const d = await download(`${label}.bcf`, panelOf().getByRole("button", { name: "Export BCF 2.1" })); return { ...d, read: readBcf(d.file) }; };
  const exportIfc = async (label) => {
    const footer = page.locator("footer.arch-exchange"); await footer.scrollIntoViewIfNeeded(); await page.waitForTimeout(300);
    const d = await download(`${label}.ifc`, footer.getByRole("button", { name: "Export IFC", exact: true }));
    return { ...d, read: readIfc(d.file) };
  };
  const importFile = async (file) => {
    await reopen(); // a fresh page first: the panel keeps an earlier refusal on screen, which would be mistaken for this import's
    const panel = panelOf();
    const [chooser] = await Promise.all([page.waitForEvent("filechooser", { timeout: 30000 }), panel.getByRole("button", { name: "Import BCF 2.1" }).click()]);
    await chooser.setFiles(file);
    const outcome = await Promise.race([
      panel.getByRole("alert").first().waitFor({ state: "visible", timeout: 30000 }).then(() => "alert"),
      panel.getByRole("status").filter({ hasText: "Imported" }).first().waitFor({ state: "visible", timeout: 30000 }).then(() => "imported"),
    ]);
    const message = outcome === "alert" ? flat(await panel.getByRole("alert").first().innerText()) : flat(await panel.getByRole("status").filter({ hasText: "Imported" }).first().innerText());
    return { outcome, message };
  };
  try {
    console.log(`--- ${vp.name}`);
    await page.getByRole("button", { name: "Design", exact: true }).first().click();
    await page.getByRole("button", { name: "Architectural workspace", exact: true }).click();
    await page.locator("svg.architect-plan").waitFor();
    await page.getByRole("button", { name: "Load demonstration", exact: true }).click(); await page.waitForTimeout(800);
    const confirm = page.getByRole("button", { name: "Confirm design change", exact: true }); if (await confirm.count()) await confirm.click();
    await page.waitForTimeout(1500);
    const design = await designOf(page);
    record("S0", "the-demonstration-is-loaded", !!design && design.walls.length === 5 && design.openings.length === 3, `walls ${design?.walls.length}, openings ${design?.openings.length}; project "${design?.name}"`);
    let panel = await openBcfTab();

    // ---------------------------------------------------------------- S1 create a topic with five parts
    const checkboxes = panel.getByRole("checkbox");
    const labels = await checkboxes.evaluateAll((els) => els.map((e) => e.getAttribute("aria-label")));
    for (const part of PARTS) { const box = panel.getByRole("checkbox", { name: `Include ${part}`, exact: true }); await box.scrollIntoViewIfNeeded(); await box.click(); }
    const ticked = await checkboxes.evaluateAll((els) => els.filter((e) => e.checked).map((e) => e.getAttribute("aria-label")));
    await panel.getByRole("textbox", { name: "BCF topic title" }).click(); await page.keyboard.type(TOPIC_TITLE, { delay: 1 });
    await panel.getByRole("textbox", { name: "BCF topic description" }).click(); await page.keyboard.type("Five parts of the demonstration, referenced by their IFC GlobalIds.", { delay: 1 });
    await panel.getByRole("button", { name: "Create issue" }).click();
    await panel.getByRole("status").filter({ hasText: "Created BCF topic" }).waitFor({ state: "visible", timeout: 30000 });
    await panel.getByRole("textbox", { name: "BCF discussion comment" }).click(); await page.keyboard.type(FIRST_COMMENT, { delay: 1 });
    await panel.getByRole("button", { name: "Add comment" }).click();
    await panel.getByText(FIRST_COMMENT, { exact: true }).waitFor({ state: "visible", timeout: 30000 });
    record("S1", "the-topic-was-created-with-five-referenced-parts-and-a-comment", ticked.length === 5 && PARTS.every((p) => ticked.includes(`Include ${p}`)), `parts offered: ${labels.length}; ticked by real clicks: ${ticked.join(", ")}`);
    await shot(page, evidence, walk, "S1-topic-created", null);

    // ---------------------------------------------------------------- S2 export both files of the same design
    const bcf1 = await exportBcf("export-1");
    const ifc = await exportIfc("ifc");
    const topicFolders = Object.keys(bcf1.read.topics), first = bcf1.read.topics[topicFolders[0]];
    const viewFile = first ? Object.keys(first.viewpointFiles)[0] : null, view = first?.viewpointFiles[viewFile];
    record("S2", "the-BCF-archive-is-version-2.1-with-one-topic-one-viewpoint-and-five-selected-components", bcf1.read.versionId === "2.1" && topicFolders.length === 1 && Object.keys(first.viewpointFiles).length === 1 && view?.selection.length === 5, `version ${bcf1.read.versionId}; ${topicFolders.length} topic; ${Object.keys(first?.viewpointFiles ?? {}).length} viewpoint file; ${view?.selection.length} selected components; ${bcf1.read.entries.length} entries; download named ${bcf1.suggested}`);
    observe(evidence, walk, "S2", "the-names-of-the-two-downloads", { bcf: bcf1.suggested, ifc: ifc.suggested, headerFilename: first?.markup.header[0]?.filename }, `the BCF header names its IFC "${first?.markup.header[0]?.filename}" (isExternal ${first?.markup.header[0]?.isExternal}); the IFC downloaded from the same screen is named "${ifc.suggested}"`);
    const reportText = flat(await panelOf().locator("details").first().evaluate((el) => el.textContent ?? "").catch(() => ""));
    observe(evidence, walk, "S2", "what-the-BCF-report-says-it-keeps-and-does-not-carry", { text: reportText.slice(0, 900) }, `the panel's own report: "${reportText.slice(0, 420)}"`);

    // ---------------------------------------------------------------- S3 cross-format identity
    const projectGuid = ifc.read.globalIds[0], header = first?.markup.header[0];
    record("S3", "the-BCF-header-names-the-IFC-project-by-the-GlobalId-the-IFC-file-gives-it", header?.ifcProject === projectGuid, `BCF Header/File IfcProject ${header?.ifcProject}; IFC project GlobalId ${projectGuid}`);
    const wall3 = design.walls.find((w) => w.name === "Wall 3"), d01 = design.openings.find((o) => o.tag === "D01"), slab = design.slabs[0], roof = design.roofs[0], level = design.levels[0];
    const ifcGuidOf = {
      "Ground (storey)": ifc.read.storeys.find((s) => s.name === level.name)?.globalId, "Wall 3": ifc.read.walls.find((w) => w.tag === wall3.id)?.globalId, D01: ifc.read.doors.find((d) => d.tag === d01.id)?.globalId,
      "Ground slab": ifc.read.slabs.find((s) => s.tag === slab.id)?.globalId, "Main roof": ifc.read.roofs.find((r) => r.tag === roof.id)?.globalId,
    };
    const selected = (view?.selection ?? []).map((c) => c.ifcGuid);
    const inIfc = selected.filter((g) => ifc.read.globalIds.includes(g));
    record("S3", "every-selected-component-is-the-GlobalId-of-an-element-in-the-IFC-file", selected.length === 5 && inIfc.length === 5, `${selected.length} selected in the BCF, ${inIfc.length} of them are GlobalIds in the IFC file`);
    const mismatch = PARTS.filter((p) => !selected.includes(ifcGuidOf[p]));
    record("S3", "each-selected-component-is-the-same-part-in-the-IFC-file-by-name-and-design-id", selected.length === 5 && mismatch.length === 0, mismatch.length ? `not matching their IFC element: ${mismatch.join(", ")}` : `storey, Wall 3, D01, slab and roof: each BCF IfcGuid equals the GlobalId web-ifc reads for the element with that design id (or storey name)`);
    const cam = view?.camera, up = cam?.up, dir = cam?.direction, p = cam?.point, scale = cam?.viewToWorldScale;
    const boxes = [...ifc.read.walls, ...ifc.read.slabs].map((x) => x.box);
    const modelX = [Math.min(...boxes.map((b) => b.min[0])) / 1000, Math.max(...boxes.map((b) => b.max[0])) / 1000];
    const modelYifc = [-Math.max(...boxes.map((b) => b.max[1])) / 1000, -Math.min(...boxes.map((b) => b.min[1])) / 1000]; // the reader reports design y; the file negates it: IFC y = -design y
    const topZ = Math.max(...boxes.map((b) => b.max[2])) / 1000;
    record("S3", "the-camera-looks-straight-down-from-above-the-model-with-north-up", cam?.kind === "OrthogonalCamera" && dir?.X === 0 && dir?.Y === 0 && dir?.Z === -1 && up?.X === 0 && up?.Y === 1 && up?.Z === 0 && p?.Z > topZ, `${cam?.kind}; direction ${JSON.stringify(dir)}; up ${JSON.stringify(up)}; height ${p?.Z} m over a model top of ${topZ} m`);
    const centre = [(modelX[0] + modelX[1]) / 2, (modelYifc[0] + modelYifc[1]) / 2];
    record("S3", "the-camera-is-over-the-model-in-the-IFC-coordinate-system", p?.X >= modelX[0] && p?.X <= modelX[1] && p?.Y >= modelYifc[0] && p?.Y <= modelYifc[1], `camera x,y = ${p?.X}, ${p?.Y} m; the IFC file's walls and slab span x ${modelX.map((v) => v.toFixed(2)).join(" to ")} and y ${modelYifc.map((v) => v.toFixed(2)).join(" to ")} m (centre ${centre.map((v) => v.toFixed(2)).join(", ")}): ${Math.abs(p?.Y - centre[1]).toFixed(2)} m apart in y`);
    const half = (scale ?? 0) / 2;
    record("S3", "the-model-plan-fits-inside-the-view-at-the-stated-scale-in-the-IFC-coordinate-system", p?.X - half <= modelX[0] && p?.X + half >= modelX[1] && p?.Y - half <= modelYifc[0] && p?.Y + half >= modelYifc[1], `a square of side ViewToWorldScale ${scale} m centred on the camera spans x ${(p?.X - half).toFixed(2)} to ${(p?.X + half).toFixed(2)}, y ${(p?.Y - half).toFixed(2)} to ${(p?.Y + half).toFixed(2)} m; the model spans x ${modelX.map((v) => v.toFixed(2)).join(" to ")}, y ${modelYifc.map((v) => v.toFixed(2)).join(" to ")} m (the most generous reading of the scale)`);
    record("S3", "the-camera-centre-is-the-design-plan-centre-as-the-2026-10-30-reader-asserts", near(p?.X, 4.5) && near(p?.Y, 3.0), `camera ${p?.X}, ${p?.Y} m; the cited read_bcf.py asserts X 4.5, Y 3.0 as 'checked by hand'`);

    // ---------------------------------------------------------------- S4 a second application
    const fixDir = join(shotDir, `${walk.name}-second-app`); mkdirSync(fixDir, { recursive: true });
    execFileSync("python", ["-I", join(packageDir, "fixture", "make_second_app_bcf.py"), fixDir, JSON.stringify({ wall: ifcGuidOf["Wall 3"], door: ifcGuidOf.D01 })], { cwd: repoRoot, encoding: "utf8" });
    const baseline = await storeKeyRaw(page);
    // 4a the same full package as another application writes it, WITH the xml namespace declarations on its root elements
    {
      const before = await storeKeyRaw(page), res = await importFile(join(fixDir, "second-app-full.bcf")), after = await storeKeyRaw(page);
      record("S4", "a-package-written-with-xml-namespace-declarations-is-accepted", res.outcome === "imported", `${res.outcome}: "${res.message.slice(0, 220)}"; store ${before.raw === after.raw ? "byte-identical" : "changed"}`);
      observe(evidence, walk, "S4", "the-namespaced-package", { outcome: res.outcome, message: res.message, storeUnchanged: before.raw === after.raw }, `the full package with xmlns:xsi and xmlns:xsd on its root elements: ${res.outcome}; the app says "${res.message.slice(0, 240)}"`);
      if (before.raw !== after.raw) { await page.evaluate(([k, v]) => localStorage.setItem(k, v), [before.key, before.raw]); }
    }
    // 4b the same content without any namespace declaration
    const variants = [
      ["no-viewpoint", "plain-no-viewpoint.bcf", "a-text-only-topic-with-no-viewpoint"],
      ["no-description", "plain-no-description.bcf", "a-topic-without-a-description"],
      ["no-ifcguid", "plain-no-ifcguid.bcf", "a-component-named-by-tool-id-only"],
      ["good-and-bad", "plain-good-and-bad.bcf", "a-good-topic-and-a-text-only-topic-in-one-package"],
    ];
    const outcomes = {};
    for (const [key, file, words] of variants) {
      const before = await storeKeyRaw(page), res = await importFile(join(fixDir, file)), after = await storeKeyRaw(page);
      outcomes[key] = { ...res, unchanged: before.raw === after.raw };
      record("S4", `${words}-is-refused-in-words-and-the-saved-store-is-unchanged`, res.outcome === "alert" && /\.$/.test(res.message) && before.raw === after.raw, `${res.outcome}: "${res.message.slice(0, 200)}"; store ${before.raw === after.raw ? "byte-identical" : "CHANGED"}`);
      observe(evidence, walk, "S4", `refusal-of-${key}`, { outcome: res.outcome, message: res.message, storeUnchanged: before.raw === after.raw }, `${words}: ${res.outcome}; the app says "${res.message.slice(0, 220)}"`);
      if (before.raw !== after.raw) { await page.evaluate(([k, v]) => localStorage.setItem(k, v), [before.key, before.raw]); } // put the store back so one accepted variant cannot change the next one
    }
    const resFull = await importFile(join(fixDir, "plain-full.bcf"));
    const article = panelOf().getByRole("article", { name: `BCF topic ${SECOND.title}` });
    const listed = (await article.count()) === 1;
    const articleText = listed ? flat(await article.innerText()) : "";
    record("S4", "the-full-second-application-package-is-accepted-and-its-topic-is-listed", resFull.outcome === "imported" && listed, `${resFull.outcome}: "${resFull.message.slice(0, 200)}"; topic listed: ${listed}`);
    const unmatched = (articleText.match(/Unmatched IFC component/g) ?? []).length;
    record("S4", "its-three-components-show-two-design-parts-and-one-unmatched-component", listed && /Wall 3/.test(articleText) && /D01/.test(articleText) && unmatched === 1, `the card names Wall 3: ${/Wall 3/.test(articleText)}, D01: ${/D01/.test(articleText)}, and says "Unmatched IFC component" ${unmatched} time(s)`);
    await shot(page, evidence, walk, "S4-second-application-topic-imported", article);
    const bcf2 = await exportBcf("export-2-after-import"), fixRead = readBcf(join(fixDir, "plain-full.bcf"));
    const sameBytes = [`${SECOND.topic}/markup.bcf`, ...SECOND.viewpoints.map((v) => `${SECOND.topic}/${v}`), `${SECOND.topic}/${SECOND.snapshot}`].map((name) => [name.split("/")[1], entryHash(fixRead, name) !== null && entryHash(fixRead, name) === entryHash(bcf2.read, name)]);
    record("S4", "the-next-export-returns-the-second-application-markup-viewpoints-and-snapshot-byte-for-byte", sameBytes.every((x) => x[1]), sameBytes.map(([n, ok]) => `${n}: ${ok ? "identical" : "DIFFERENT"}`).join("; "));
    const firstAgain = bcf2.read.topics[topicFolders[0]], viewAgain = firstAgain && Object.values(firstAgain.viewpointFiles)[0];
    record("S4", "the-first-topic-is-still-there-with-the-same-five-GlobalIds", !!firstAgain && JSON.stringify((viewAgain?.selection ?? []).map((c) => c.ifcGuid).sort()) === JSON.stringify([...selected].sort()), `${Object.keys(bcf2.read.topics).length} topics in the archive; first topic ${firstAgain ? "present" : "MISSING"} with ${viewAgain?.selection.length ?? 0} components`);
    await panelOf().getByRole("textbox", { name: "BCF discussion comment" }).click(); await page.keyboard.type(LATER_COMMENT, { delay: 1 });
    await panelOf().getByRole("button", { name: "Add comment" }).click();
    await panelOf().getByText(LATER_COMMENT, { exact: true }).waitFor({ state: "visible", timeout: 30000 });
    const bcf3 = await exportBcf("export-3-after-comment"), second3 = bcf3.read.topics[SECOND.topic], m3 = second3?.markup, orig = bcf2.read.topics[SECOND.topic]?.markup;
    const origOk = !!m3 && orig.comments.every((oc) => m3.comments.some((c) => c.guid === oc.guid && c.comment === oc.comment && c.viewpointGuid === oc.viewpointGuid && c.date === oc.date && c.author === oc.author));
    const newComment = m3?.comments.find((c) => c.comment === LATER_COMMENT);
    const kept = m3 && ["ReferenceLink", "Priority", "Index", "ModifiedDate", "ModifiedAuthor", "DueDate", "AssignedTo", "Description", "CreationDate", "CreationAuthor"].every((f) => m3.topic[f] === orig.topic[f]) && JSON.stringify(m3.topic.Labels) === JSON.stringify(orig.topic.Labels) && m3.topic.type === orig.topic.type && m3.topic.status === orig.topic.status && m3.header[0]?.filename === orig.header[0]?.filename;
    const viewsSame = SECOND.viewpoints.every((v) => entryHash(bcf3.read, `${SECOND.topic}/${v}`) === entryHash(fixRead, `${SECOND.topic}/${v}`)) && entryHash(bcf3.read, `${SECOND.topic}/${SECOND.snapshot}`) === entryHash(fixRead, `${SECOND.topic}/${SECOND.snapshot}`);
    record("S4", "a-comment-added-in-the-app-joins-the-two-original-comments-and-every-other-field-viewpoint-and-snapshot-stays", !!m3 && m3.comments.length === 3 && !!newComment && origOk && !!kept && viewsSame, `${m3?.comments.length} comments; the two originals unchanged (guid, text, date, author, viewpoint link): ${origOk}; the new one is tied to viewpoint ${newComment?.viewpointGuid ?? "none"} (the topic's last: ${orig?.viewpoints.at(-1)?.guid}); topic fields kept: ${!!kept}; viewpoint and snapshot bytes unchanged: ${viewsSame}`);
    observe(evidence, walk, "S4", "what-came-back-for-the-second-application-topic", { markup: m3 ? { topic: m3.topic, comments: m3.comments.length, viewpoints: m3.viewpoints } : null, camera: second3 ? Object.values(second3.viewpointFiles).map((v) => v.camera?.kind) : null }, `after the comment the archive holds the topic with Priority ${m3?.topic.Priority}, Labels ${JSON.stringify(m3?.topic.Labels)}, AssignedTo ${m3?.topic.AssignedTo}, DueDate ${m3?.topic.DueDate}, ${m3?.comments.length} comments and viewpoint cameras ${JSON.stringify(second3 ? Object.values(second3.viewpointFiles).map((v) => v.camera?.kind) : null)}`);
    if (MUTATION) record("end", "the-changed-module-was-served", served >= 1, `${mutateName}: ${MUTATION.module} was served changed ${served} time(s)`);
    record("end", "no-browser-errors", errors.length === 0, errors.length ? errors.join(" | ").slice(0, 300) : "no page errors or console errors");
  } catch (error) {
    record("run", "journey-completed", false, String(error.message ?? error).split("\n")[0].slice(0, 300));
  } finally { await context.close(); }
}
function near(a, b) { return typeof a === "number" && Math.abs(a - b) < 1e-9; }

const evidence = makeEvidence({ schema: "xray.i04-bcf-deep/v1", baseUrl, mode: tag, repoRoot, sourcePaths: ["src/studio/architect/bcfExchange.ts", "src/studio/architect/BcfIssuesPanel.tsx", "src/studio/architect/ifc.ts"] });
evidence.observations = [];
const browser = await chromium.launch({ headless: true });
let failure = null;
try { for (const vp of sizes) await walkOne(browser, vp, evidence); } catch (error) { failure = error; console.error(error); } finally { await browser.close(); }
const failed = evidence.checks.filter((c) => !c.pass);
evidence.result = failure ? "ERROR" : failed.length ? "CHECKS-FAILED" : "PASS";
evidence.failedIds = Object.fromEntries(evidence.runs.filter((w) => !w.name.startsWith("phone")).map((w) => [w.name, w.checks.filter((c) => !c.pass).map((c) => `${c.stage}:${c.id}`)]));
evidence.summary = { total: evidence.checks.length, failed: failed.length, observations: evidence.observations.length };
if (failure) evidence.failure = String(failure.stack ?? failure).slice(0, 1500);
evidence.finishedAt = new Date().toISOString();
writeFileSync(join(packageDir, "browser-new", `i04-bcf-deep-${tag}${only ? "-" + only : ""}.json`), JSON.stringify(evidence, null, 2) + "\n");
console.log(`i04-bcf-deep ${tag}: ${evidence.result}; ${evidence.checks.length - failed.length}/${evidence.checks.length} checks pass (observations: ${evidence.observations.length})`);
for (const [name, ids] of Object.entries(evidence.failedIds)) for (const id of ids) console.log(`  FAIL ${name} ${id}`);
process.exit(failure ? 2 : failed.length ? 1 : 0);
