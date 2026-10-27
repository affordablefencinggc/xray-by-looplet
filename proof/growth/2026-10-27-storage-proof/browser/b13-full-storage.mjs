// B-13: the browser is FULL. For each store that keeps a person's work (localStorage: display choices, framing defaults, reference rates, sheet references, connection review,
// source takeoff, recipe decisions, export list; IndexedDB: material register, drawing import, site photos, saved 3D sites, project backups), at 1280x800 and 834x1112:
//   open the screen, fill the browser's storage for real (localStorage to its 5 MB; IndexedDB through a browser-enforced origin quota), make ONE real-click edit, then read
//   what the person is told, whether the stored bytes are exactly as they were, what is still on screen, then free the space and retry, and reload.
//   node b13-full-storage.mjs <base url> [--only=a,b] [--viewport=desktop] [--expect-fail=a,b] [--tag=name]
import { FULL_WORDS, RAW, bareColon, finishRun, openDrawing, openPage, runCases, serveBackupsPatch, squash, start, fillLocal, freeLocal, goFreeIdb, goFullIdb, storeState } from "./lib.mjs";
import { recipes } from "./recipes.mjs";

const run = start({ meta: import.meta.url, schema: "xray.b13.full-storage-modules/v2", name: "b13-full-storage",
  sourcePaths: ["src/lib/storageFailure.ts", "src/studio/projectMaterialsPersistence.ts", "src/studio/documents.ts", "src/studio/evidence.ts", "src/studio/siteLibrary.ts", "src/studio/SiteImport.tsx", "src/studio/construction/connectionTrial.ts",
    "src/studio/construction/takeoffTransfer.ts", "src/studio/architect/sheetReferenceRules.ts", "src/studio/pricing/referencePriceSheet.ts", "src/studio/SettingsRail.tsx", "src/studio/store.ts", "src/studio/framingDefaultsStore.ts",
    "src/studio/framingDefaults.ts", "src/studio/FramingSettings.tsx", "src/studio/Studio.tsx", "src/studio/TakeoffItemsPanel.tsx", "src/studio/exportLogBrowser.ts", "src/studio/SourceTakeoffPanel.tsx", "src/studio/ProjectMaterialsPanel.tsx", "src/studio/ConnectionTrialPanel.tsx"] });

const order = ["settings", "framing", "rolepreset", "refsheet", "sheetrefs", "connection", "srctakeoff", "recipes", "exportlog", "materials", "plan", "photo", "site", "backups"];
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

function fullCase(recipe) {
  return {
    id: recipe.id, label: recipe.label,
    async fn({ ctx, vp, note, check, shot, caseRun, baseUrl, run }) {
      const idb = recipe.kind === "idb";
      if (recipe.id === "backups" && run.patchBackups) { await serveBackupsPatch(ctx.context); note("backups-patch-served", "ProjectBackups.tsx is served with the proposed wording (the file in the repository is not edited)"); }
      const TAG = `full-${recipe.id}-${vp.width}`;
      const page = await openPage(ctx, baseUrl);
      if (recipe.needsDrawing) await openDrawing(page, `${TAG}.svg`);
      await recipe.setup(page);
      const before = await recipe.stored(page);
      note("opened", `${recipe.label}: screen open, ${Object.keys(before).length} stored record(s) before the edit`);

      // 1. full
      if (idb) note("storage-full", `IndexedDB origin quota reached (browser-enforced), took ${await goFullIdb(ctx, page)} s`);
      else { const f = await fillLocal(page); note("storage-full", `localStorage filled: ${f.chunks} chunks, ${f.taken} tail characters, writes that grow a record can still fit: ${f.anySlackLeft}`, !f.anySlackLeft); }

      // 2. one real-click edit while full
      const docsBefore = recipe.projectDocs ? await recipe.projectDocs(page) : null;
      const outcome = await recipe.edit(page, TAG);
      const message = await recipe.failureText(page);
      const during = await recipe.stored(page);
      const unchanged = same(before, during) || (recipe.id === "exportlog" && same(before, during));
      check("stored-bytes-unchanged", `stored records after the refused edit: ${unchanged ? "byte for byte as they were" : "CHANGED: " + squash(JSON.stringify(during)).slice(0, 200)}`, unchanged);
      const gapOpen = Boolean(recipe.knownGap) && (message === "" || message === null);
      if (gapOpen) {
        note("known-gap", `KNOWN GAP (${recipe.knownGap}): outcome=${outcome}; message the person read: NOTHING`, true);
      } else {
        check("says-so-in-words", `the person reads: "${message}"`, recipe.words.test(message));
        check("no-raw-exception", `no browser exception text, no empty reason, no bare colon in: "${message}"`, !RAW.test(message) && !bareColon(message));
      }
      if (recipe.id === "plan") {
        const docs = await recipe.projectDocs(page);
        check("no-half-stored-drawing", `the project lists ${JSON.stringify(docs)} after the refused import; before it listed ${JSON.stringify(docsBefore)} (no drawing was added whose bytes were not stored)`, outcome !== "imported" && same(docs, docsBefore));
      }
      const target = recipe.screenshotTarget ? await recipe.screenshotTarget(page) : null;
      if (target && (await target.count())) { await target.first().evaluate((el) => el.scrollIntoView({ block: "center" })).catch(() => {}); await page.waitForTimeout(300); }
      await shot(page, caseRun, `01-${recipe.id}-full-refused.png`, `${recipe.label}: the browser is full, the edit is refused`);

      // 3. typed work must survive pressing Retry restore (a store that offers it)
      if (recipe.pressRetryRestore) {
        await recipe.pressRetryRestore(page);
        check("typed-work-kept-through-retry-restore", `after Retry restore the text typed before the refusal is still on screen: ${await recipe.typedKept(page, TAG)}`, await recipe.typedKept(page, TAG));
        if (recipe.typedTarget) await (await recipe.typedTarget(page)).first().evaluate((el) => el.scrollIntoView({ block: "center" })).catch(() => {});
        await shot(page, caseRun, `02-${recipe.id}-after-retry-restore.png`, `${recipe.label}: Retry restore pressed while still full, the typed work is kept`);
      }
      if (recipe.keepsTyped) check("typed-label-kept", `the label typed before the refusal is still in the form: ${await recipe.keepsTyped(page, TAG)}`, await recipe.keepsTyped(page, TAG));

      // 4. free the space, retry
      if (idb) note("storage-freed", `IndexedDB limit lifted, took ${await goFreeIdb(ctx, page)} s`); else await freeLocal(page);
      if (recipe.knownGap) { await recipe.edit(page, TAG); } else if (recipe.retry) await recipe.retry(page, TAG); else await recipe.edit(page, TAG);
      await page.waitForTimeout(800);
      const after = await recipe.stored(page);
      const ok = recipe.applied ? recipe.applied(after, TAG) : JSON.stringify(after).includes(TAG);
      check("retry-stores-it", `after the space is freed the same edit is stored: ${ok}`, ok);
      const afterMessage = await recipe.failureText(page);
      if (!gapOpen) check("failure-notice-cleared", `the refusal notice is gone after the save worked: "${afterMessage}"`, !recipe.words.test(afterMessage));
      await shot(page, caseRun, `03-${recipe.id}-after-retry.png`, `${recipe.label}: space freed, the retry is stored`);

      // 5. reload
      await page.reload({ waitUntil: "domcontentloaded" });
      await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 }); await page.waitForTimeout(2500);
      const reloaded = await recipe.stored(page);
      const survives = recipe.applied ? recipe.applied(reloaded, TAG) : JSON.stringify(reloaded).includes(TAG);
      check("survives-reload", `after a reload the stored records still hold the edit: ${survives}`, survives);
      void storeState;
    },
  };
}

const cases = order.filter((id) => recipes[id]).map((id) => fullCase(recipes[id]));
const idbCases = new Set(order.filter((id) => recipes[id]?.kind === "idb"));
const summary = await runCases(run, cases, { idbCases });
finishRun(run, summary);
