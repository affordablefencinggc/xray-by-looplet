// B-12 remaining stores (wk-b12, 2026-11-06): a stale window must not silently replace a newer record in the saved model alignment (federation), the recorded model view
// (camera), the BCF issue store, the capabilities checklist and a part's location details. Same scenario as the 2026-11-04 and 2026-11-05 proofs, with real clicks, in ONE
// browser profile with TWO pages (they share storage and the lease):
//   window A (holds the lease) opens the authored design; its 'storage' events are muted by an init script, so the save path's own guard is all that stands in the way.
//   a second page B (no lease, read-only; stand-in for another tab on an older build) stores NEWER records straight into storage with the app's own plain writers.
//   window A, which still shows what it read, makes ONE MORE real click of the same kind. The stored bytes are then read back by the harness's own reader (localStorage.getItem in
//   the page, compared as strings) and compared with what B stored.
// Single records (alignment, camera, location) are REFUSED: the newer bytes stay exactly as they were, the screen shows the newer record and says so in a plain sentence, the typed
//   work stays in its box, and the same click then goes through. Lists (BCF topics, checklist ticks) are MERGED: both windows' work is stored and one sentence says so.
// Each single record is walked in two phases: PHASE 1 the writer stores before window A has saved anything (window A only READ), PHASE 2 after window A has saved (it WROTE).
//
// Modes:   node b12-remaining-stores.mjs <baseUrl> [out-name] [--viewport=desktop|tablet] [--stores=federation,camera,bcf,capabilities,location] [--look]
//          node b12-remaining-stores.mjs <baseUrl> red-<layer> --expect-red=<layer>   (one deliberate single-line break, restored byte for byte; exactly the layer's checks must fail at each size)
//          --look: the same journeys at 390x844 and 820x1180, look-only (checks are recorded, never fail the run); captures are filed for reading.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { openDesignWithButton } from "../../2026-11-06-r11-r12/browser/button-lib.mjs";

const browserDir = import.meta.dirname, packageDir = dirname(browserDir), repoRoot = resolve(packageDir, "..", "..", "..");
const folderRel = "proof/growth/2026-11-06-b12-remaining-stores";
const argv = process.argv.slice(2);
const flag = (name) => argv.find((a) => a.startsWith("--" + name + "="))?.slice(name.length + 3) ?? null;
const positional = argv.filter((a) => !a.startsWith("--"));
const baseUrl = positional[0] ?? "http://127.0.0.1:8128/", outName = positional[1] ?? "green";
const expectRed = flag("expect-red"), viewportOnly = flag("viewport"), look = argv.includes("--look");
const wantStores = (flag("stores") ?? "federation,camera,bcf,capabilities,location,sheets").split(",");
const ALL = [
  { name: "desktop-1280x800", width: 1280, height: 800, short: "desktop" }, { name: "tablet-834x1112", width: 834, height: 1112, short: "tablet" },
  { name: "phone-390x844", width: 390, height: 844, short: "phone" }, { name: "tablet-820x1180", width: 820, height: 1180, short: "tablet2" },
];
const viewports = ALL.filter((v) => (look ? ["phone", "tablet2"] : ["desktop", "tablet"]).includes(v.short) && (!viewportOnly || v.short === viewportOnly));
const sha = (b) => createHash("sha256").update(b).digest("hex");
const clean = (t) => String(t ?? "").replace(/[–—]/g, "-").replace(/·/g, "|").replace(/×/g, "x").replace(/→/g, "->").replace(/…/g, "...").replace(/[^\x09\x0A\x0D\x20-\x7E]/g, "?");
const git = (args) => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 30_000 }).trim(); } catch { return null; } };
const pause = (page, ms) => page.waitForTimeout(ms);

// The sentences the person is shown (the same text as in src/studio/staleRecordGuards.ts and singleRecordGuard.ts; a check compares the screen with these).
const S = {
  fed: "The saved alignment changed in another window, so this alignment was not saved and the newer one was kept. The newer saved alignment is shown now; calculate and save again if yours is still needed.",
  cam: "The recorded camera for this drawing changed in another window, so this recording was not saved and the newer one was kept. The newer record is shown now; record again if you still want this view.",
  loc: "This part's location details changed in another window, so yours were not saved and the newer ones were kept. The newer details are shown below. Save again to replace them with what is in the box.",
  bcf: "Another window saved changes to the BCF topics while this one was open. They were kept and are shown with your change.",
  caps: "Another window ticked other items while this one was open. Those ticks were kept and are shown with yours.",
};

// ---------------------------------------------------------------------------------------------------------------------------------------------------------------
// Expected-red breaks: each removes ONE layer's guard (a single replacement), nothing else. `red` lists the checks that must fail, at each size, and only those.
const BREAKS = {
  "federation-guard": { file: "src/studio/ModelFederationControls.tsx",
    find: "      const result = writeUnlessChangedElsewhere(storage(), federationStorageKey(projectId), () => writeFederationRecord(storage(), record));",
    replace: "      const result = writeFederationRecord(storage(), record) ? { saved: true as const } : { saved: false as const, newer: false }; /* B12-RED: the alignment is saved without the stale-record check */",
    token: "writeUnlessChangedElsewhere(storage(),federationStorageKey(projectId)",
    red: ["fed1-refusal-shown", "fed1-newer-bytes-preserved", "fed1-screen-shows-newer", "fed2-refusal-shown", "fed2-newer-bytes-preserved", "fed2-screen-shows-newer"] },
  "federation-read": { file: "src/studio/ModelFederationControls.tsx",
    find: "    try { rememberRead(storage(), federationStorageKey(projectId)); setSaved(",
    replace: "    try { /* B12-RED: the bytes read are not remembered */ setSaved(",
    token: "rememberRead(storage(),federationStorageKey(projectId));setSaved(",
    // The first declared set (the three phase 1 checks) was written from reading and was one check short: the same line also remembers the newer bytes after a refusal (a refusal calls loadSaved),
    // so without it a window that was refused once is refused for ever and phase 2's way forward cannot save. The run showed it (red-federation-read-attempt1-PREDICTION-INCOMPLETE.json).
    red: ["fed1-refusal-shown", "fed1-newer-bytes-preserved", "fed1-screen-shows-newer", "fed2-way-forward-saves"] },
  "camera-guard": { file: "src/studio/modelViewSnapshot.ts",
    find: "  const result = writeUnlessChangedElsewhere(storage, modelViewRecordKey(next.projectId, next.documentId, next.sourceSha256), () => writeStoredModelView(storage, next));",
    replace: "  const result: { saved: boolean; newer: boolean } = { saved: writeStoredModelView(storage, next), newer: false }; /* B12-RED: the recording is saved without the stale-record check */",
    token: "writeUnlessChangedElsewhere(storage,modelViewRecordKey(next.projectId,next.documentId,next.sourceSha256)",
    red: ["cam1-refusal-shown", "cam1-newer-bytes-preserved", "cam1-screen-shows-newer", "cam2-refusal-shown", "cam2-newer-bytes-preserved", "cam2-screen-shows-newer"] },
  "camera-read": { file: "src/studio/modelViewSnapshot.ts",
    find: "    rememberStoredBytes(storage, key, raw);\n    return parseRecord(raw, projectId, documentId, sourceSha256);",
    replace: "    /* B12-RED: the bytes read are not remembered */\n    return parseRecord(raw, projectId, documentId, sourceSha256);",
    token: "rememberStoredBytes(storage,key,raw);returnparseRecord(raw,projectId,documentId,sourceSha256);",
    // As for federation-read: a refusal re-reads the newer record through this function, so without the remembering the window stays refused (red-camera-read-attempt1-PREDICTION-INCOMPLETE.json).
    red: ["cam1-refusal-shown", "cam1-newer-bytes-preserved", "cam1-screen-shows-newer", "cam2-way-forward-saves"] },
  "bcf-merge": { file: "src/studio/staleRecordGuards.ts",
    find: "  const stored = loadBcfIssueStore(projectId, storage);",
    replace: "  const stored = shown; void loadBcfIssueStore; /* B12-RED: the stored BCF store is not re-read */",
    token: "conststored=loadBcfIssueStore(projectId,storage);",
    red: ["bcf-newer-topic-kept", "bcf-newer-comment-on-shared-topic-kept", "bcf-screen-shows-all", "bcf-kept-note-shown", "bcf-comment-keeps-both", "bcf-comment-kept-note-shown"] },
  "capabilities-merge": { file: "src/studio/staleRecordGuards.ts",
    find: "  const stored = readCapabilitiesChecklist(projectId, storage).checks;",
    replace: "  const stored = shown; void readCapabilitiesChecklist; /* B12-RED: the stored ticks are not re-read */",
    token: "conststored=readCapabilitiesChecklist(projectId,storage).checks;",
    red: ["caps-newer-tick-kept", "caps-screen-shows-all", "caps-kept-note-shown"] },
  "location-guard": { file: "src/studio/ComponentLocationMaps.tsx",
    find: "      const result = writeUnlessChangedElsewhere(localStorage, key, () => {",
    replace: "      const result = ((write: () => boolean) => ({ saved: write(), newer: false }) as { saved: boolean; newer: boolean })(() => { /* B12-RED: the details are saved without the stale-record check */",
    token: "writeUnlessChangedElsewhere(localStorage,key,()=>{",
    red: ["loc1-refusal-shown", "loc1-newer-bytes-preserved", "loc1-screen-shows-newer", "loc2-refusal-shown", "loc2-newer-bytes-preserved", "loc2-screen-shows-newer"] },
  "location-read": { file: "src/studio/ComponentLocationMaps.tsx",
    find: "      rememberRead(localStorage, key);\n      next = readLocation(",
    replace: "      /* B12-RED: the bytes read are not remembered */\n      next = readLocation(",
    token: "rememberRead(localStorage,key);next=readLocation(",
    red: ["loc1-refusal-shown", "loc1-newer-bytes-preserved", "loc1-screen-shows-newer"] },
  "sheets-guard": { file: "src/studio/sheetLifecycle.ts",
    find: '  if (JSON.stringify(current) !== JSON.stringify(previous)) throw Error("Sheet organisation changed in another window. Reload the list before trying again.");',
    replace: "  /* B12-RED: the stored sheet organisation is not compared with the one this window holds */",
    token: 'if(JSON.stringify(current)!==JSON.stringify(previous))throwError("Sheetorganisationchangedinanotherwindow.Reloadthelistbeforetryingagain.");',
    red: ["sheets-refusal-shown", "sheets-newer-bytes-preserved"] },
  "shared-compare": { file: "src/studio/lastSeenStoredBytes.ts",
    find: "  if (storage.getItem(key) !== keys.get(key)) throw new ChangedInAnotherWindowError(message);",
    replace: "  /* B12-RED: the stored bytes are not compared with what this window read */",
    token: "if(storage.getItem(key)!==keys.get(key))thrownewChangedInAnotherWindowError(message);",
    red: ["fed1-refusal-shown", "fed1-newer-bytes-preserved", "fed1-screen-shows-newer", "fed2-refusal-shown", "fed2-newer-bytes-preserved", "fed2-screen-shows-newer",
      "cam1-refusal-shown", "cam1-newer-bytes-preserved", "cam1-screen-shows-newer", "cam2-refusal-shown", "cam2-newer-bytes-preserved", "cam2-screen-shows-newer",
      "loc1-refusal-shown", "loc1-newer-bytes-preserved", "loc1-screen-shows-newer", "loc2-refusal-shown", "loc2-newer-bytes-preserved", "loc2-screen-shows-newer"] },
};

const evidence = {
  schema: "xray.b12.remaining-stores/v1", mode: expectRed ? "expect-red:" + expectRed : look ? "look-only" : "green", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  harness: { file: "browser/b12-remaining-stores.mjs", sha256: sha(readFileSync(fileURLToPath(import.meta.url))) }, runs: [], screenshots: [], browserErrors: [], observations: [], result: "RUNNING",
};
const sourceState = () => ({ commit: git(["rev-parse", "HEAD"]), subject: git(["log", "-1", "--format=%s"]),
  changes: git(["status", "--porcelain", "--", "src"]) ?? "", changesOutsideFolder: (git(["status", "--porcelain"]) ?? "").split("\n").filter((l) => l && !l.includes(folderRel)).join("\n") });
evidence.source = sourceState();

let broken = null, servedBefore = false;
function applyBreak(name) {
  const spec = BREAKS[name]; assert.ok(spec, "unknown break " + name);
  const path = join(repoRoot, spec.file), original = readFileSync(path), text = original.toString("utf8");
  assert.equal(text.split(spec.find).length - 1, 1, "the break target must occur exactly once in " + spec.file);
  writeFileSync(path, text.replace(spec.find, () => spec.replace), "utf8");
  broken = { name, path, original, sha256: sha(original), file: spec.file, blobBefore: git(["rev-parse", "HEAD:" + spec.file]) };
  evidence.break = { layer: name, file: spec.file, find: clean(spec.find), replace: clean(spec.replace), originalSha256: broken.sha256, diffWhileBroken: clean(git(["diff", "--stat", "--", "src"]) ?? "") };
}
function restoreBreak() {
  if (!broken) return;
  writeFileSync(broken.path, broken.original);
  const after = sha(readFileSync(broken.path)), blob = git(["hash-object", broken.file]);
  evidence.restore = { file: broken.file, sha256Equal: after === broken.sha256, hashObject: blob, headBlob: broken.blobBefore, blobEqual: blob === broken.blobBefore, diffStatAfter: clean(git(["diff", "--stat", "--", "src"]) ?? "") };
  broken = null;
}
async function servedText(file) { const r = await fetch(baseUrl.replace(/\/$/, "") + "/" + file + "?b12rem=" + Date.now()); return (await r.text()).replace(/\s+/g, ""); }
async function waitServedGuard(file, token, present) { for (let i = 0; i < 80; i++) { if ((await servedText(file)).includes(token) === present) return true; await new Promise((r) => setTimeout(r, 500)); } return false; }

// ---------------------------------------------------------------------------------------------------------------------------------------------------------------
const checks = []; let current = null;
async function check(name, fn) {
  let ok = false, detail = "";
  try { const r = await fn(); ok = r === undefined ? true : r === true || (r && r.ok === true); detail = r && typeof r === "object" && r.detail ? clean(r.detail) : ""; if (r === false) detail = "returned false"; }
  catch (e) { ok = false; detail = clean(e instanceof Error ? e.message : e).slice(0, 400); }
  checks.push({ ...current, name, ok, detail });
  console.log("   " + (ok ? "ok  " : "FAIL") + " " + name + (detail ? " :: " + detail.slice(0, 220) : ""));
  return ok;
}
async function shot(page, file, label, reveal) {
  if (reveal) await reveal().catch(() => {});
  await page.evaluate(() => { for (const el of document.querySelectorAll("*")) if (el.scrollLeft) el.scrollLeft = 0; }).catch(() => {});
  await pause(page, 500);
  const relative = "runs-" + outName + "/" + current.viewport + "/" + file, path = join(packageDir, relative);
  mkdirSync(dirname(path), { recursive: true });
  const bytes = await page.screenshot({ path, fullPage: false }), vp = page.viewportSize();
  assert.equal(bytes.readUInt32BE(16), vp.width); assert.equal(bytes.readUInt32BE(20), vp.height);
  evidence.screenshots.push({ viewport: current.viewport, label, file: relative, bytes: bytes.length, sha256: sha(bytes) });
}
const centre = (...locators) => async () => { for (const l of locators) if (await l.count()) { await l.first().evaluate((el) => el.scrollIntoView({ block: "center", inline: "start" })); return; } };
const bodyText = (page) => page.evaluate(() => document.body.innerText);
const textOf = async (locator) => (await locator.count()) ? (await locator.first().innerText()).replace(/\s+/g, " ").trim() : null;
async function typeInto(page, locator, text) {
  await locator.scrollIntoViewIfNeeded(); await locator.click(); await page.keyboard.press("Control+A"); await page.keyboard.type(String(text));
  if ((await locator.inputValue()) !== String(text)) throw Error(`typed "${text}" but the field holds "${await locator.inputValue()}"`);
}
// The harness's own reader: the stored bytes of every key under a prefix, as strings, straight from localStorage in the page.
const stored = (page, prefix) => page.evaluate((p) => { const keys = Object.keys(localStorage).filter((k) => k.startsWith(p)).sort(); return { keys, raws: keys.map((k) => localStorage.getItem(k)) }; }, prefix);
const storedOne = async (page, prefix) => { const s = await stored(page, prefix); return s.raws.length === 1 ? { key: s.keys[0], raw: s.raws[0] } : { key: s.keys[0] ?? null, raw: s.raws[0] ?? null, count: s.raws.length }; };

// ---------------------------------------------------------------------------------------------------------------------------------------------------------------
// FEDERATION: the saved model alignment (Visualise, Federate model extents). Single record: refused.
const FED = "xray:model-federation:v1:";
async function federation(A, B, jobId) {
  current = { ...current, store: "federation" };
  const fed = A.getByTestId("model-federation-controls");
  await fed.scrollIntoViewIfNeeded();
  if (!(await fed.locator("details").evaluate((el) => el.open))) await fed.locator("summary").first().click();
  await A.getByTestId("federation-align").waitFor({ state: "visible" });
  await A.getByTestId("federation-model-b").selectOption("caroline");
  await A.waitForFunction(() => { const e = [...document.querySelectorAll("[data-federation-identity]")].map((n) => n.getAttribute("data-federation-identity")); return e.length === 2 && e.every((v) => /^[a-f0-9]{64}$/.test(v ?? "")); }, null, { timeout: 60_000 });
  const fsA = A.locator('fieldset[aria-label$="current model federation metadata"]'), fsB = A.locator('fieldset[aria-label$="loaded model federation metadata"]');
  const alert = () => A.locator('[data-testid="model-federation-controls"] [role="alert"]');
  const savedCard = () => A.getByTestId("federation-saved");
  const align = async () => { await A.getByTestId("federation-align").click(); await A.getByTestId("federation-summary").waitFor({ state: "visible", timeout: 20_000 }); };
  const writeNewer = (version, discipline, originX) => B.evaluate(async ([id, version, discipline, originX]) => {
    const mf = await import("/src/studio/modelFederation.ts"), rec = mf.readFederationRecord(localStorage, id);
    const members = rec ? rec.members : null;
    if (!members) return "no-record-to-copy";
    return mf.writeFederationRecord(localStorage, mf.createFederationRecord(id, [members[0], { ...members[1], version, discipline, origin: [originX, 0, 0] }], new Date().toISOString()));
  }, [jobId, version, discipline, originX]);
  // PHASE 1: window A has READ (the panel mounted with no alignment saved) and has saved nothing. B stores the first alignment.
  const first = await B.evaluate(async ([id]) => {
    const mf = await import("/src/studio/modelFederation.ts"), sha = (c) => c.repeat(64);
    const m = (modelId, version) => ({ modelId, title: modelId, sourceSha256: sha("a"), sceneSha256: sha("b"), version, discipline: "Structure", units: "m", origin: [3, 0, 0], rotationDeg: [0, 0, 0] });
    return mf.writeFederationRecord(localStorage, mf.createFederationRecord(id, [m("designed", "B-newer-1"), m("caroline", "B-newer-1")], new Date().toISOString()));
  }, [jobId]);
  const r1 = await storedOne(A, FED);
  await typeInto(A, fsA.getByLabel("Version", { exact: true }), "A-first"); await typeInto(A, fsB.getByLabel("Version", { exact: true }), "B-first");
  await align();
  await check("fed1-setup-newer-stored-and-not-shown", async () => ({ ok: first === true && !!r1.raw && (await savedCard().count()) === 0, detail: `writer stored ${first}; stored bytes ${r1.raw ? r1.raw.length : 0}; saved card shown ${await savedCard().count()}` }));
  await A.getByTestId("federation-save").click(); await pause(A, 1200);
  const afterStale1 = await storedOne(A, FED);
  await check("fed1-refusal-shown", async () => { const t = await textOf(alert()); return { ok: t === S.fed, detail: String(t) }; });
  await check("fed1-newer-bytes-preserved", async () => ({ ok: afterStale1.raw === r1.raw, detail: "stored versions " + (afterStale1.raw ? JSON.parse(afterStale1.raw).members.map((m) => m.version).join("/") : "none") }));
  await check("fed1-screen-shows-newer", async () => { const t = (await textOf(savedCard())) ?? ""; return { ok: t.includes("B-newer-1") && t.includes("Structure"), detail: t.slice(0, 200) }; });
  await check("fed1-typed-values-kept", async () => { const a = await fsA.getByLabel("Version", { exact: true }).inputValue(), b = await fsB.getByLabel("Version", { exact: true }).inputValue(); return { ok: a === "A-first" && b === "B-first", detail: `fields hold ${a} / ${b}` }; });
  await shot(A, "01a-federation-phase1-newer-saved-card.png", "window A (had only read) after Save alignment: the Saved alignment card now shows the newer alignment (version B-newer-1, Structure)", centre(savedCard()));
  await shot(A, "01b-federation-phase1-refusal-sentence.png", "window A (had only read) after Save alignment: the sentence under the Save alignment button", centre(alert()));
  await check("fed1-way-forward-saves", async () => {
    await A.getByTestId("federation-save").click(); await pause(A, 1200);
    const s = await storedOne(A, FED), versions = s.raw ? JSON.parse(s.raw).members.map((m) => m.version) : [];
    const gone = (await alert().count()) === 0, card = (await textOf(savedCard())) ?? "";
    return { ok: versions.join("/") === "A-first/B-first" && gone && card.includes("A-first"), detail: `stored versions ${versions.join("/")}; sentence gone ${gone}` };
  });
  // PHASE 2: window A has WRITTEN (the click above). B stores a newer alignment over A's.
  const second = await writeNewer("B-newer-2", "Civil", 7);
  const r2 = await storedOne(A, FED);
  await check("fed2-setup-newer-stored-over-this-windows", async () => ({ ok: second === true && JSON.parse(r2.raw).members[1].version === "B-newer-2", detail: `writer stored ${second}` }));
  await typeInto(A, fsA.getByLabel("Version", { exact: true }), "A-second"); await align();
  await A.getByTestId("federation-save").click(); await pause(A, 1200);
  const afterStale2 = await storedOne(A, FED);
  await check("fed2-refusal-shown", async () => { const t = await textOf(alert()); return { ok: t === S.fed, detail: String(t) }; });
  await check("fed2-newer-bytes-preserved", async () => ({ ok: afterStale2.raw === r2.raw, detail: "stored versions " + JSON.parse(afterStale2.raw).members.map((m) => m.version).join("/") }));
  await check("fed2-screen-shows-newer", async () => { const t = (await textOf(savedCard())) ?? ""; return { ok: t.includes("B-newer-2") && t.includes("Civil"), detail: t.slice(0, 200) }; });
  await shot(A, "02a-federation-phase2-newer-saved-card.png", "window A (had saved) after a second stale Save alignment: the Saved alignment card shows the newer alignment (B-newer-2, Civil)", centre(savedCard()));
  await shot(A, "02b-federation-phase2-refusal-sentence.png", "window A (had saved) after a second stale Save alignment: the sentence", centre(alert()));
  await check("fed2-way-forward-saves", async () => {
    await A.getByTestId("federation-save").click(); await pause(A, 1200);
    const s = await storedOne(A, FED), versions = JSON.parse(s.raw).members.map((m) => m.version);
    return { ok: versions[0] === "A-second" && (await alert().count()) === 0, detail: `stored versions ${versions.join("/")}` };
  });
}

// ---------------------------------------------------------------------------------------------------------------------------------------------------------------
// CAMERA: the recorded model view (Renders, Record camera). Single record: refused.
const CAM = "xray:model-view-record:v2:";
async function camera(A, B, jobId) {
  current = { ...current, store: "camera" };
  // The Model viewer's published view is read while the viewer is still on screen (leaving Visualise clears it); B needs it to store a first record.
  // (the app's own module instance: the URL the Render page imports it from)
  const latest = await A.evaluate(async () => {
    const app = await (await fetch("/src/studio/RenderStudio.tsx")).text(), url = app.match(/from "([^"]*\/modelViewSnapshot\.ts(?:\?[^"]*)?)"/)[1];
    const m = await import(url), l = m.latestModelView(); return l ? JSON.parse(JSON.stringify(l)) : null;
  });
  assert.ok(latest, "the Model viewer published a view for the design");
  await A.getByRole("button", { name: "Renders", exact: true }).click(); await pause(A, 1500);
  const record = A.getByRole("button", { name: "Record camera", exact: true }), note = A.getByLabel("Snapshot note");
  await record.waitFor({ state: "visible" });
  const status = () => A.locator('span[role="status"]');
  const writeNewer = (annotation, base) => B.evaluate(async ([base, annotation]) => {
    const mv = await import("/src/studio/modelViewSnapshot.ts"), key = Object.keys(localStorage).find((k) => k.startsWith(mv.MODEL_VIEW_RECORD_KEY));
    const rec = key ? JSON.parse(localStorage.getItem(key)) : base;
    return mv.writeStoredModelView(localStorage, { ...rec, annotation, capturedAt: new Date().toISOString() });
  }, [base, annotation]);
  // PHASE 1: window A has READ (the Render page mounted with no record) and has recorded nothing. B stores the first record.
  const first = await writeNewer("Note from the newer writer 1", latest);
  const r1 = await storedOne(A, CAM);
  await check("cam1-setup-newer-stored-and-not-shown", async () => ({ ok: first === true && !!r1.raw && (await A.getByText("Model camera recorded", { exact: true }).count()) === 0, detail: `writer stored ${first}` }));
  await note.fill("Note from window A, first"); await record.click(); await pause(A, 900);
  const afterStale1 = await storedOne(A, CAM);
  await check("cam1-refusal-shown", async () => { const t = await textOf(status().filter({ hasText: "changed in another window" })); return { ok: t === S.cam, detail: String(t) }; });
  await check("cam1-newer-bytes-preserved", async () => ({ ok: afterStale1.raw === r1.raw, detail: "stored note " + (afterStale1.raw ? JSON.parse(afterStale1.raw).annotation : "none") }));
  await check("cam1-screen-shows-newer", async () => { const t = (await textOf(A.locator("[data-snapshot-selection]"))) ?? ""; return { ok: t.includes("Note from the newer writer 1"), detail: t }; });
  await check("cam1-typed-note-kept", async () => ({ ok: (await note.inputValue()) === "Note from window A, first" }));
  await shot(A, "03-camera-phase1-refusal.png", "window A (had only read) after Record camera: the sentence and the newer record's note", centre(A.locator("[data-snapshot-selection]"), status()));
  await check("cam1-way-forward-saves", async () => {
    await record.click(); await pause(A, 900);
    const s = await storedOne(A, CAM), gone = (await status().filter({ hasText: "changed in another window" }).count()) === 0;
    return { ok: !!s.raw && JSON.parse(s.raw).annotation === "Note from window A, first" && gone, detail: `stored note ${s.raw ? JSON.parse(s.raw).annotation : "none"}; sentence gone ${gone}` };
  });
  // PHASE 2: window A has WRITTEN. B stores a newer record over A's.
  const second = await writeNewer("Note from the newer writer 2", latest);
  const r2 = await storedOne(A, CAM);
  await check("cam2-setup-newer-stored-over-this-windows", async () => ({ ok: second === true && JSON.parse(r2.raw).annotation === "Note from the newer writer 2", detail: `writer stored ${second}` }));
  await note.fill("Note from window A, second"); await record.click(); await pause(A, 900);
  const afterStale2 = await storedOne(A, CAM);
  await check("cam2-refusal-shown", async () => { const t = await textOf(status().filter({ hasText: "changed in another window" })); return { ok: t === S.cam, detail: String(t) }; });
  await check("cam2-newer-bytes-preserved", async () => ({ ok: afterStale2.raw === r2.raw, detail: "stored note " + JSON.parse(afterStale2.raw).annotation }));
  await check("cam2-screen-shows-newer", async () => { const t = (await textOf(A.locator("[data-snapshot-selection]"))) ?? ""; return { ok: t.includes("Note from the newer writer 2"), detail: t }; });
  await shot(A, "04-camera-phase2-refusal.png", "window A (had recorded) after a second stale Record camera: the sentence and the newer record's note", centre(A.locator("[data-snapshot-selection]"), status()));
  await check("cam2-way-forward-saves", async () => {
    await record.click(); await pause(A, 900);
    const s = await storedOne(A, CAM);
    return { ok: JSON.parse(s.raw).annotation === "Note from window A, second", detail: "stored note " + JSON.parse(s.raw).annotation };
  });
}

// ---------------------------------------------------------------------------------------------------------------------------------------------------------------
// BCF issues (Design, BCF issues). List: merged.
const BCFK = "xray:architect:bcf:v1:";
async function bcf(A, B, jobId) {
  current = { ...current, store: "bcf" };
  await A.getByRole("button", { name: "Design", exact: true }).first().click(); await pause(A, 1500);
  await A.getByRole("button", { name: "BCF issues", exact: true }).click(); await pause(A, 800);
  const create = async (title) => {
    const boxes = A.locator('input[aria-label^="Include "]');
    assert.ok((await boxes.count()) >= 1, "the design offers IFC parts");
    if (!(await boxes.first().isChecked())) await boxes.first().check();
    await typeInto(A, A.getByLabel("BCF topic title"), title);
    await A.getByRole("button", { name: "Create issue", exact: true }).click(); await pause(A, 800);
  };
  const topics = (raw) => (raw ? JSON.parse(raw).issues : []);
  const kept = () => A.getByTestId("bcf-kept-others");
  await create("BCF topic from window A first");
  const afterA1 = await storedOne(A, BCFK);
  const written = await B.evaluate(async (id) => {
    const bx = await import("/src/studio/architect/bcfExchange.ts"), ap = await import("/src/studio/architect/persistence.ts");
    const project = ap.loadArchitect(id, localStorage).value, store = bx.loadBcfIssueStore(id, localStorage), refs = bx.ifcComponentsForProject(project).filter((c) => c.elementId).slice(0, 1);
    const newTopic = bx.createBcfIssue(project, { title: "BCF topic from the newer writer", description: "", createdBy: "Other Writer", componentRefs: refs });
    const commented = store.issues.map((i) => i.title === "BCF topic from window A first" ? bx.addBcfComment(i, { author: "Other Writer", text: "Comment from the newer writer on the shared topic" }) : i);
    bx.saveBcfIssueStore(id, { ...store, issues: [newTopic, ...commented] }, localStorage);
    return bx.loadBcfIssueStore(id, localStorage).issues.length;
  }, jobId);
  const newerRaw = (await storedOne(A, BCFK)).raw, newerTopics = topics(newerRaw);
  await check("bcf-setup-newer-stored-and-not-shown", async () => ({ ok: written === 2 && newerRaw !== afterA1.raw && (await A.getByText("BCF topic from the newer writer").count()) === 0, detail: `topics stored ${written}` }));
  await create("BCF topic from window A second");
  const after = await storedOne(A, BCFK), now = topics(after.raw);
  await check("bcf-newer-topic-kept", async () => { const mine = now.find((i) => i.title === "BCF topic from the newer writer"), theirs = newerTopics.find((i) => i.title === "BCF topic from the newer writer"); return { ok: !!mine && JSON.stringify(mine) === JSON.stringify(theirs), detail: "stored titles: " + now.map((i) => i.title).join(" | ") }; });
  await check("bcf-newer-comment-on-shared-topic-kept", async () => { const mine = now.find((i) => i.title === "BCF topic from window A first"); return { ok: !!mine && mine.comments.some((c) => c.text === "Comment from the newer writer on the shared topic"), detail: mine ? mine.comments.length + " comments" : "topic missing" }; });
  await check("bcf-own-topics-stored", async () => ({ ok: ["BCF topic from window A first", "BCF topic from window A second"].every((t) => now.some((i) => i.title === t)), detail: now.length + " stored" }));
  await check("bcf-screen-shows-all", async () => { const t = await bodyText(A); return { ok: now.length === 3 && ["BCF topic from window A first", "BCF topic from window A second", "BCF topic from the newer writer"].every((s) => t.includes(s)), detail: "stored " + now.length }; });
  await check("bcf-kept-note-shown", async () => { const t = await textOf(kept()); return { ok: t === S.bcf, detail: String(t) }; });
  await check("bcf-no-error-shown", async () => ({ ok: (await A.locator(".bcf-error").count()) === 0 }));
  await shot(A, "05-bcf-after-stale-create.png", "window A after its stale Create issue click: three topics and the note", centre(kept(), A.locator(".bcf-topics")));
  // a comment: the window shows the detail of its newest topic; B adds a comment to it; A adds its own from the detail it still shows
  const commentB = await B.evaluate(async (id) => {
    const bx = await import("/src/studio/architect/bcfExchange.ts"), store = bx.loadBcfIssueStore(id, localStorage);
    bx.saveBcfIssueStore(id, { ...store, issues: store.issues.map((i) => i.title === "BCF topic from window A second" ? bx.addBcfComment(i, { author: "Other Writer", text: "Second comment from the newer writer" }) : i) }, localStorage);
    return bx.loadBcfIssueStore(id, localStorage).issues.find((i) => i.title === "BCF topic from window A second").comments.length;
  }, jobId);
  await A.getByRole("button", { name: /^BCF topic from window A second/ }).click(); await pause(A, 400);
  await typeInto(A, A.getByLabel("BCF discussion comment"), "Comment from window A");
  await A.getByRole("button", { name: "Add comment", exact: true }).click(); await pause(A, 800);
  const afterComment = topics((await storedOne(A, BCFK)).raw).find((i) => i.title === "BCF topic from window A second");
  await check("bcf-comment-keeps-both", async () => { const texts = afterComment.comments.map((c) => c.text); return { ok: commentB === 1 && texts.includes("Second comment from the newer writer") && texts.includes("Comment from window A"), detail: texts.join(" | ") }; });
  await check("bcf-comment-kept-note-shown", async () => { const t = await textOf(kept()); return { ok: t === S.bcf, detail: String(t) }; });
}


// ---------------------------------------------------------------------------------------------------------------------------------------------------------------
// CAPABILITIES CHECKLIST (Settings, Administration, Capabilities & live checklist). List: merged.
const CAPK = "xray.capabilities-checklist.v1:";
const checklistRowId = (title) => {
  const source = readFileSync(join(repoRoot, "src/studio/CapabilitiesChecklist.tsx"), "utf8"), escaped = title.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const m = source.match(new RegExp('"([a-z0-9-]+)",\\s*"' + escaped + '"'));
  assert.ok(m, "the checklist row id behind '" + title + "' is in the source");
  return m[1];
};
async function capabilities(A, B, jobId) {
  current = { ...current, store: "capabilities" };
  await A.getByRole("button", { name: "Settings", exact: true }).click(); await pause(A, 800);
  await A.getByRole("button", { name: "Administration", exact: true }).click().catch(() => {}); await pause(A, 500);
  await A.getByRole("button", { name: "Capabilities & live checklist" }).click(); await pause(A, 1200);
  const boxes = A.locator('input[type="checkbox"][aria-label^="I checked "]:not([disabled])');
  assert.ok((await boxes.count()) >= 3, "at least three checklist boxes can be ticked");
  const names = [await boxes.nth(0).getAttribute("aria-label"), await boxes.nth(1).getAttribute("aria-label"), await boxes.nth(2).getAttribute("aria-label")];
  const ids = names.map((n) => checklistRowId(n.replace(/^I checked /, "")));
  const kept = () => A.getByTestId("capabilities-kept-others");
  await A.getByLabel(names[0], { exact: true }).check(); await pause(A, 500);
  const afterA1 = await storedOne(A, CAPK);
  const written = await B.evaluate(async ([id, rowId]) => {
    const cs = await import("/src/studio/capabilitiesChecklistStorage.ts"), cur = cs.readCapabilitiesChecklist(id, localStorage).checks;
    return cs.saveCapabilitiesChecklist(id, id, { ...cur, [rowId]: true }, localStorage);
  }, [jobId, ids[1]]);
  const newerRaw = (await storedOne(A, CAPK)).raw;
  await check("caps-setup-newer-stored-and-not-shown", async () => ({ ok: written === true && newerRaw !== afterA1.raw && !(await A.getByLabel(names[1], { exact: true }).isChecked()), detail: `stored keys ${Object.keys(JSON.parse(newerRaw)).join(",")}` }));
  await A.getByLabel(names[2], { exact: true }).check(); await pause(A, 600);
  const after = await storedOne(A, CAPK), now = JSON.parse(after.raw);
  await check("caps-newer-tick-kept", async () => ({ ok: now[ids[1]] === true, detail: "stored ticks " + Object.keys(now).filter((k) => now[k]).join(",") }));
  await check("caps-own-ticks-stored", async () => ({ ok: now[ids[0]] === true && now[ids[2]] === true, detail: "stored ticks " + Object.keys(now).filter((k) => now[k]).join(",") }));
  await check("caps-screen-shows-all", async () => { const v = await Promise.all([0, 1, 2].map((i) => A.getByLabel(names[i], { exact: true }).isChecked())); return { ok: v.every(Boolean), detail: "boxes checked " + v.join("/") }; });
  await check("caps-kept-note-shown", async () => { const t = await textOf(kept()); return { ok: t === S.caps, detail: String(t) }; });
  await check("caps-no-error-shown", async () => ({ ok: (await A.locator(".capability-error").count()) === 0 }));
  await shot(A, "06-capabilities-after-stale-tick.png", "window A after its stale tick: the note and the three ticks", centre(kept(), A.getByLabel(names[2], { exact: true })));
}

// ---------------------------------------------------------------------------------------------------------------------------------------------------------------
// LOCATION DETAILS (Takeoff, Quantities & components, a part, Locate this part, Save location details). Single record: refused. Its own context: the bundled Ruffles sample is the source.
async function location(browser, vp) {
  const { openRuffles } = await import("../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs");
  const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1, acceptDownloads: true });
  await context.addInitScript(() => { Element.prototype.requestPointerLock = function () { return Promise.reject(new DOMException("Pointer lock is off in automated runs", "NotSupportedError")); }; });
  const A = await context.newPage(); A.setDefaultTimeout(60_000);
  await A.addInitScript(() => window.addEventListener("storage", (event) => event.stopImmediatePropagation(), true));
  const errors = [];
  A.on("pageerror", (e) => errors.push("A pageerror: " + e.message));
  A.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errors.push("A console: " + m.text()); });
  try {
    current = { viewport: vp.name, store: "location" };
    await A.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120_000 }); await A.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 }); await pause(A, 2500);
    await openRuffles(A, repoRoot);
    await A.getByRole("button", { name: "Takeoff", exact: true }).first().click(); await pause(A, 1000);
    await A.getByRole("button", { name: "Quantities & components", exact: true }).click(); await pause(A, 1500);
    const B = await context.newPage(); B.setDefaultTimeout(60_000);
    await B.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120_000 });
    await B.getByText("Project is currently open in another window (Read-Only Mode)").waitFor({ timeout: 40_000 });
    const ctx = await A.evaluate(async () => { const s = (await import("/src/studio/store.ts")).useStudio.getState(); return { projectId: s.job.id, documentId: s.job.activeDocumentId, sha: s.activePlanBinary?.sha256 ?? "" }; });
    const rows = A.locator(".source-component-row");
    assert.ok((await rows.count()) >= 3, "the Ruffles sample lists parts");
    const partId = async (i) => (await rows.nth(i).locator("small").innerText()).trim();
    const note = () => A.getByLabel("Component / location notes"), save = () => A.getByRole("button", { name: "Save location details" }), alert = () => A.getByRole("alert").filter({ hasText: "location details" });
    const openDialog = async () => { await A.locator(".location-tile").first().click(); await note().waitFor({ state: "visible" }); };
    const keyOf = (part) => "xray.component-location.v2:" + JSON.stringify([ctx.projectId, ctx.documentId, ctx.sha, part]);
    const write = (part, text) => B.evaluate(async ([p, d, sha, pid, text]) => {
      const cl = await import("/src/studio/componentLocation.ts"), model = { source: { sha256: sha } }, partRef = { id: pid };
      cl.writeLocation(localStorage, p, d, model, partRef, { roomName: "", roomBounds: null, note: text, updatedAt: new Date().toISOString() });
      return localStorage.getItem(cl.locationKey(p, d, model, partRef));
    }, [ctx.projectId, ctx.documentId, ctx.sha, part, text]);
    const read = (key) => A.evaluate((k) => localStorage.getItem(k), key);
    const shown = async () => (await textOf(A.getByTestId("location-newer-details"))) ?? "";
    // PHASE 1: window A has READ part 2's details (selecting the part mounts the details reader: none saved) and has saved nothing. B stores the first details for it.
    await rows.nth(1).click(); await pause(A, 1000);
    const part2 = await partId(1), key2 = keyOf(part2);
    const first = await write(part2, "Details from the newer writer 1");
    await openDialog();
    await check("loc1-setup-newer-stored-and-not-shown", async () => ({ ok: !!first && (await note().inputValue()) === "", detail: `part ${part2}; box holds "${await note().inputValue()}"` }));
    await note().fill("Details from window A, first"); await save().click(); await pause(A, 900);
    const afterStale1 = await read(key2);
    await check("loc1-refusal-shown", async () => { const t = await textOf(alert()); return { ok: t === S.loc, detail: String(t) }; });
    await check("loc1-newer-bytes-preserved", async () => ({ ok: afterStale1 === first, detail: "stored note " + (afterStale1 ? JSON.parse(afterStale1).note : "none") }));
    await check("loc1-screen-shows-newer", async () => { const t = await shown(); return { ok: t.includes("Details from the newer writer 1"), detail: t }; });
    await check("loc1-typed-note-kept", async () => ({ ok: (await note().inputValue()) === "Details from window A, first" }));
    await shot(A, "07-location-phase1-refusal.png", "window A (had only read) after Save location details: the sentence, the newer details and the typed note", centre(alert(), A.getByTestId("location-newer-details")));
    await check("loc1-way-forward-saves", async () => {
      await save().click(); await pause(A, 900);
      const raw = await read(key2), gone = (await alert().count()) === 0;
      return { ok: !!raw && JSON.parse(raw).note === "Details from window A, first" && gone, detail: `stored note ${raw ? JSON.parse(raw).note : "none"}; sentence gone ${gone}` };
    });
    // PHASE 2: window A has WRITTEN. B stores newer details over A's.
    const second = await write(part2, "Details from the newer writer 2");
    await check("loc2-setup-newer-stored-over-this-windows", async () => ({ ok: JSON.parse(second).note === "Details from the newer writer 2" }));
    await note().fill("Details from window A, second"); await save().click(); await pause(A, 900);
    const afterStale2 = await read(key2);
    await check("loc2-refusal-shown", async () => { const t = await textOf(alert()); return { ok: t === S.loc, detail: String(t) }; });
    await check("loc2-newer-bytes-preserved", async () => ({ ok: afterStale2 === second, detail: "stored note " + JSON.parse(afterStale2).note }));
    await check("loc2-screen-shows-newer", async () => { const t = await shown(); return { ok: t.includes("Details from the newer writer 2"), detail: t }; });
    await shot(A, "08-location-phase2-refusal.png", "window A (had saved) after a second stale save: the sentence and the newer details", centre(alert(), A.getByTestId("location-newer-details")));
    await check("loc2-way-forward-saves", async () => {
      await save().click(); await pause(A, 900);
      const raw = await read(key2);
      return { ok: JSON.parse(raw).note === "Details from window A, second", detail: "stored note " + JSON.parse(raw).note };
    });
  } finally {
    evidence.browserErrors.push(...errors.map((e) => vp.name + " " + clean(e)));
    await context.close();
  }
}


// ---------------------------------------------------------------------------------------------------------------------------------------------------------------
// SHEET ORGANISATION (Drawings, Manage sheets: rename, archive, recover, group). It already refuses a stale save (sheetLifecycle.ts: saveSheetLifecycle compares the stored record with the
// one the window holds, inside the key's Web Lock); no earlier proof walked it with two windows. Walked here, not changed. Its own context: the bundled Ruffles sample has 24 pages.
async function sheets(browser, vp) {
  const { openRuffles } = await import("../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs");
  const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1, acceptDownloads: true });
  await context.addInitScript(() => { Element.prototype.requestPointerLock = function () { return Promise.reject(new DOMException("Pointer lock is off in automated runs", "NotSupportedError")); }; });
  const A = await context.newPage(); A.setDefaultTimeout(60_000);
  await A.addInitScript(() => window.addEventListener("storage", (event) => event.stopImmediatePropagation(), true));
  const errors = [];
  A.on("pageerror", (e) => errors.push("A pageerror: " + e.message));
  A.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errors.push("A console: " + m.text()); });
  try {
    current = { viewport: vp.name, store: "sheets" };
    await A.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120_000 }); await A.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 }); await pause(A, 2500);
    await openRuffles(A, repoRoot);
    await A.getByRole("button", { name: "Drawings", exact: true }).first().click(); await pause(A, 1500);
    const manager = A.locator('section[aria-label="Manage source sheets"]');
    await manager.waitFor({ state: "visible", timeout: 30_000 });
    const B = await context.newPage(); B.setDefaultTimeout(60_000);
    await B.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120_000 });
    await B.getByText("Project is currently open in another window (Read-Only Mode)").waitFor({ timeout: 40_000 });
    const downs = manager.locator('button[aria-label$=" down"]:not([disabled])');
    await downs.first().click(); await pause(A, 1200);
    const SHEETK = "xray.sheet-lifecycle.v1:";
    const afterA = await storedOne(A, SHEETK);
    const written = await B.evaluate(async () => {
      const sl = await import("/src/studio/sheetLifecycle.ts"), key = Object.keys(localStorage).find((k) => k.startsWith("xray.sheet-lifecycle.v1:"));
      const prev = sl.readSheetLifecycle(JSON.parse(localStorage.getItem(key)).identity, localStorage);
      sl.saveSheetLifecycle(prev, { type: "move", pageIndex: prev.pages.find((p) => !p.archived && p.pageIndex >= 4).pageIndex, direction: 1 }, localStorage);
      return localStorage.getItem(key);
    });
    await check("sheets-setup-newer-stored", async () => ({ ok: !!afterA.raw && !!written && written !== afterA.raw, detail: `stored revision ${JSON.parse(afterA.raw).revision} then ${JSON.parse(written).revision}` }));
    await downs.nth(1).click(); await pause(A, 1200);
    const after = await storedOne(A, SHEETK);
    await check("sheets-refusal-shown", async () => { const t = await textOf(manager.getByRole("alert")); return { ok: t === "Sheet organisation changed in another window. Reload the list before trying again.", detail: String(t) }; });
    await check("sheets-newer-bytes-preserved", async () => ({ ok: after.raw === written, detail: "stored revision " + JSON.parse(after.raw).revision }));
    await shot(A, "09-sheets-refusal.png", "window A after a stale Move sheet click: the sentence in the sheet manager", centre(manager.getByRole("alert")));
  } finally {
    evidence.browserErrors.push(...errors.map((e) => vp.name + " " + clean(e)));
    await context.close();
  }
}

// ---------------------------------------------------------------------------------------------------------------------------------------------------------------
async function sizeRun(browser, vp) {
  const designStores = ["federation", "camera", "bcf", "capabilities"].filter((n) => wantStores.includes(n));
  if (designStores.length) {
    const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1, acceptDownloads: true });
    await context.addInitScript(() => { Element.prototype.requestPointerLock = function () { return Promise.reject(new DOMException("Pointer lock is off in automated runs", "NotSupportedError")); }; });
    const A = await context.newPage(); A.setDefaultTimeout(60_000);
    await A.addInitScript(() => window.addEventListener("storage", (event) => event.stopImmediatePropagation(), true));
    const errors = [];
    A.on("pageerror", (e) => errors.push("A pageerror: " + e.message));
    A.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errors.push("A console: " + m.text()); });
    try {
      current = { viewport: vp.name, store: "setup" };
      await A.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120_000 });
      await A.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 }); await pause(A, 2500);
      await openDesignWithButton(A);
      const jobId = await A.evaluate(async () => (await import("/src/studio/store.ts")).useStudio.getState().job.id);
      const B = await context.newPage(); B.setDefaultTimeout(60_000);
      await B.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120_000 });
      await B.getByText("Project is currently open in another window (Read-Only Mode)").waitFor({ timeout: 40_000 });
      for (const name of designStores) await journeys[name](A, B, jobId);
      evidence.observations.push({ viewport: vp.name, headerStatusAfterRefusals: clean((await bodyText(A)).match(/Saved on this device|Not saved[^\n]*/)?.[0] ?? "(no header status text found)") });
    } finally {
      evidence.browserErrors.push(...errors.map((e) => vp.name + " " + clean(e)));
      await context.close();
    }
  }
  if (wantStores.includes("location")) await location(browser, vp);
  if (wantStores.includes("sheets")) await sheets(browser, vp);
}

const journeys = { federation, camera, bcf, capabilities };
const STORE_OF = { fed: "federation", cam: "camera", bcf: "bcf", cap: "capabilities", loc: "location", she: "sheets" };
let browser = null;
try {
  if (expectRed) {
    assert.ok(BREAKS[expectRed], "unknown --expect-red layer " + expectRed);
    assert.equal(evidence.source.changes, "", "refusing to start: src has uncommitted changes before the break:\n" + evidence.source.changes);
    assert.equal(evidence.source.changesOutsideFolder, "", "refusing to start: the working tree has changes outside this folder:\n" + evidence.source.changesOutsideFolder);
    const spec = BREAKS[expectRed];
    assert.equal(await waitServedGuard(spec.file, spec.token, true), true, "before the break the dev server serves the guard");
    applyBreak(expectRed); servedBefore = true;
    evidence.break.servedWithBreak = await waitServedGuard(spec.file, spec.token, false);
    assert.ok(evidence.break.servedWithBreak, "the dev server must serve the module without its guard");
  }
  browser = await chromium.launch({ headless: true });
  evidence.browser = { channel: "chromium", headless: true, version: browser.version() };
  for (const vp of viewports) {
    console.log("[" + vp.name + "]");
    // A run that cannot get going at all (the page never became ready, a timeout before the first check) is tried once more in a fresh context; both attempts are recorded.
    for (let attempt = 1; attempt <= 2; attempt++) {
      const mark = { checks: checks.length, shots: evidence.screenshots.length, errors: evidence.browserErrors.length, obs: evidence.observations.length };
      try { await sizeRun(browser, vp); break; }
      catch (e) {
        const detail = clean(e instanceof Error ? e.message : e).slice(0, 400);
        if (attempt === 1) {
          evidence.retries = [...(evidence.retries ?? []), { viewport: vp.name, attempt, error: detail, checksDiscarded: checks.splice(mark.checks).map((c) => c.name) }];
          evidence.screenshots.splice(mark.shots); evidence.browserErrors.splice(mark.errors); evidence.observations.splice(mark.obs);
          console.log("   RETRY after: " + detail.slice(0, 200));
        } else { checks.push({ viewport: vp.name, store: "run", name: "size-run-aborted", ok: false, detail }); console.log("   FAIL size-run-aborted :: " + detail.slice(0, 300)); }
      }
    }
  }
  evidence.checks = checks;
  const failed = checks.filter((c) => !c.ok);
  if (expectRed) {
    const redSet = BREAKS[expectRed].red.filter((n) => wantStores.includes(STORE_OF[n.slice(0, 3).replace(/[0-9]$/, "")]));
    evidence.redSummary = { expected: redSet };
    for (const vp of viewports) {
      const here = failed.filter((c) => c.viewport === vp.name).map((c) => c.name).sort();
      evidence.redSummary[vp.name] = here;
      assert.deepEqual(here, [...redSet].sort(), "at " + vp.name + " exactly the layer's checks must fail with the break in; failed: " + here.join(", "));
    }
    evidence.result = "EXPECTED-RED-CONFIRMED";
  } else if (look) {
    evidence.result = failed.length ? "LOOK-ONLY: " + failed.length + " check(s) not satisfied (look-only, see checks)" : "LOOK-ONLY: all checks satisfied";
  } else {
    assert.deepEqual(failed.map((c) => c.viewport + " " + c.store + " " + c.name + " " + c.detail), [], "every check passes");
    evidence.result = "PASS";
  }
  assert.deepEqual(evidence.browserErrors, [], "no browser console or page errors");
} catch (error) {
  evidence.result = expectRed ? "EXPECTED-RED-NOT-CONFIRMED" : "FAIL";
  evidence.failure = clean(error instanceof Error ? error.message : error);
  console.error(evidence.failure);
  process.exitCode = 1;
} finally {
  try { await browser?.close(); } catch { /* closed */ }
  restoreBreak();
  if (servedBefore) evidence.restore = { ...evidence.restore, servedRestored: await waitServedGuard(BREAKS[expectRed].file, BREAKS[expectRed].token, true) };
  evidence.sourceAfter = sourceState();
  evidence.checks = checks;
  evidence.checkTotals = Object.fromEntries(viewports.map((vp) => [vp.name, { total: checks.filter((c) => c.viewport === vp.name).length, passed: checks.filter((c) => c.viewport === vp.name && c.ok).length }]));
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(join(browserDir, outName + ".json"), JSON.stringify(evidence, null, 2).replace(/[^\x00-\x7F]/g, (c) => "\\u" + c.charCodeAt(0).toString(16).padStart(4, "0")) + "\n");
  console.log(evidence.result + " (" + outName + ".json)");
}
