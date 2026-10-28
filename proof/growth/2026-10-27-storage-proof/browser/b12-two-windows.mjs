// B-12: two windows share one browser profile. Two kinds of journey, each per store, at 1280x800 and 834x1112, real clicks in both windows:
//  P (ping-pong, the lease honoured): window A edits, window B takes the session over and edits a different thing, A takes it back and edits a third thing.
//     Every edit must still be there at the end: a window that was away must not put its older copy of anything over what the other window saved.
//  N (a writer WITHOUT the lease, standing in for another tab on an older build): a newer record appears in storage while this window is open, and this window's next real-click
//     edit must not overwrite it: the newer bytes survive byte for byte, the person is told in words, and what they typed is not lost. Choices that are merged field by field
//     (display choices, framing defaults) keep BOTH windows' changes instead.
//   node b12-two-windows.mjs <base url> [--only=a,b] [--viewport=desktop] [--expect-fail=a,b] [--tag=name]
import { assert, finishRun, openDrawing, openPage, readLocal, runCases, squash, start, storeState } from "./lib.mjs";
import { recipes, traceRun } from "./recipes.mjs";

const run = start({ meta: import.meta.url, schema: "xray.b12.two-window-modules/v2", name: "b12-two-windows",
  sourcePaths: ["src/studio/store.ts", "src/studio/projectWorkspaceSettings.ts", "src/studio/framingDefaultsStore.ts", "src/studio/framingDefaults.ts", "src/studio/fencingRecipePersistence.ts", "src/studio/Studio.tsx",
    "src/studio/bomPersistence.ts", "src/studio/projectMaterialsPersistence.ts", "src/studio/pricing/referencePriceSheet.ts", "src/studio/architect/sheetReferenceRules.ts", "src/studio/construction/connectionTrial.ts",
    "src/studio/ProjectMaterialsPanel.tsx", "src/studio/ConnectionTrialPanel.tsx", "src/studio/architect/SheetReferences.tsx"] });

const READ_ONLY = "Project is currently open in another window (Read-Only Mode)";
const ready = (page) => page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 });
async function secondWindow(ctx, baseUrl) {
  const B = await ctx.context.newPage(); B.setDefaultTimeout(60000);
  B.on("pageerror", (e) => ctx.errors.push(`B pageerror: ${e.message}`));
  B.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|status of 422/i.test(m.text())) ctx.errors.push(`B console: ${m.text()}`); });
  await B.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120000 });
  await B.getByText(READ_ONLY).waitFor({ timeout: 30000 });
  return B;
}
async function takeOver(page) {
  await page.getByRole("button", { name: "Take Over Session" }).click();
  await ready(page); await page.waitForTimeout(2500);
}
async function waitReadOnly(page) { await page.getByText(READ_ONLY).waitFor({ timeout: 30000 }); }
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// ---------------- P: ping-pong ----------------
async function settingsPingPong({ ctx, note, check, shot, caseRun, baseUrl }, { fallback = false } = {}) {
      const r = recipes.settings;
      const A = await openPage(ctx, baseUrl, { name: "A" });
      if (fallback) check("web-locks-absent", "this browser has no Web Locks: the session is arbitrated over a BroadcastChannel", await A.evaluate(() => navigator.locks === undefined));
      const aside = await r.setup(A);
      await aside.getByLabel("Snap to vectors").click(); await A.waitForTimeout(500);                       // A: snapping off
      const B = await secondWindow(ctx, baseUrl);
      if (fallback) {
        // The BroadcastChannel-only path (a browser without Web Locks, for example the app opened over plain http on a LAN address). Measured: the takeover is granted, B then
        // loads the saved project, its project id changes, the page releases the lease it was just given and reopens one for the new id, and the other window takes the released
        // lease first. So the person who clicks Take Over Session ends up read-only again within seconds. Recorded as a finding; it turns into the full journey when the path is fixed.
        await B.getByRole("button", { name: "Take Over Session" }).click();
        let stable = false;
        try { await B.waitForSelector('[data-hydration-status="ready"]', { timeout: 40000 }); await B.waitForTimeout(15000); stable = (await B.locator('[data-hydration-status="ready"]').count()) > 0 && (await A.getByText(READ_ONLY).count()) > 0; } catch { stable = false; }
        if (!stable) {
          const bText = squash(await B.evaluate(() => document.body.innerText.slice(0, 120))), aText = squash(await A.evaluate(() => document.body.innerText.slice(0, 60)));
          note("known-gap-fallback-takeover-does-not-hold", `KNOWN GAP (the session lease, BroadcastChannel path): after Take Over Session window B reads "${bText}" while window A is back to "${aText}"; the takeover did not hold. See the README for the measured timeline and the cause.`, true);
          await shot(B, caseRun, "00-fallback-takeover-flaps-window-B.png", "window B, 55 seconds after Take Over Session in a browser without Web Locks: read-only again");
          await shot(A, caseRun, "00-fallback-takeover-flaps-window-A.png", "window A at the same moment: editing again, the takeover did not hold");
          return;
        }
      } else await takeOver(B);
      const asideB = await r.setup(B);
      await asideB.getByLabel("Show manual markups").click(); await B.waitForTimeout(500);                  // B: manual markups off
      await waitReadOnly(A);
      // The old window has nothing to click: the editing screen is gone. Keys pressed in it change nothing either (the old test could only call the store).
      const settingsBefore = JSON.stringify(await readLocal(A, "xray:project-workspace-settings:v1:"));
      check("old-window-has-no-controls", `window A, now read-only, offers ${await A.getByRole("button", { name: "Settings", exact: true }).count()} Settings buttons and ${await A.getByRole("button", { name: "Takeoff", exact: true }).count()} Takeoff buttons`, (await A.getByRole("button", { name: "Settings", exact: true }).count()) === 0 && (await A.getByRole("button", { name: "Takeoff", exact: true }).count()) === 0);
      for (const key of ["Control+z", "Delete", "Enter", "s", "m"]) { await A.keyboard.press(key); await A.waitForTimeout(150); }
      check("keys-in-the-old-window-change-nothing", "keys pressed in the read-only window left the stored choices exactly as they were", JSON.stringify(await readLocal(A, "xray:project-workspace-settings:v1:")) === settingsBefore);
      await shot(A, caseRun, fallback ? "00-settings-old-window-read-only-fallback.png" : "00-settings-old-window-read-only.png", "the old window after the takeover: it says the project is open in another window and offers no editing tools");
      await takeOver(A);
      const asideA = await r.setup(A);
      const shown = await A.evaluate(() => [...document.querySelectorAll('aside[aria-label="Settings"] input[type=checkbox]')].map((c) => c.parentElement.innerText.trim() + "=" + c.checked));
      check("window-A-shows-what-B-changed", `after taking the session back, window A's Measurement choices read: ${shown.join(", ")} (B turned manual markups off)`, shown.some((x) => x === "Show manual markups=false"));
      await asideA.getByLabel("Show source vectors").click(); await A.waitForTimeout(600);                  // A: source vectors off
      const stored = JSON.parse(Object.values(await readLocal(A, "xray:project-workspace-settings:v1:"))[0]);
      check("every-edit-survived", `stored choices: snapping=${stored.snappingEnabled} (A), manual markups=${stored.showMan} (B), source vectors=${stored.showSrc} (A again)`, stored.snappingEnabled === false && stored.showMan === false && stored.showSrc === false);
      await shot(A, caseRun, fallback ? "01-settings-after-take-back-fallback.png" : "01-settings-after-take-back.png", "window A after taking the session back and changing a third choice: all three choices are off", A.locator('aside[aria-label="Settings"]'));
      void B; void note;
}
const pingPong = {
  settings: { id: "P-settings", label: "Display and measurement choices, two windows taking the session back and forth", fn: (c) => settingsPingPong(c) },
  settingsFallback: { id: "P-settings-no-web-locks", label: "The same, in a browser without Web Locks (the BroadcastChannel fallback of the session lease)", fn: (c) => settingsPingPong(c, { fallback: true }) },
  framing: {
    id: "P-framing", label: "Framing defaults, two windows taking the session back and forth",
    async fn({ ctx, note, check, shot, caseRun, baseUrl }) {
      const r = recipes.framing;
      const set = async (page, key, value) => { const input = page.locator(`#framing-default-${key}`); await input.scrollIntoViewIfNeeded(); await input.click(); await input.fill(String(value)); await input.press("Enter"); await page.waitForTimeout(500); };
      const A = await openPage(ctx, baseUrl, { name: "A" });
      await r.setup(A); await set(A, "wallHeightM", 2.77);                                                   // A: wall height
      const B = await secondWindow(ctx, baseUrl); await takeOver(B);
      await r.setup(B); await set(B, "maxNoggingGapM", 1.1);                                                 // B: noggin gap
      await waitReadOnly(A); await takeOver(A);
      await r.setup(A); await set(A, "kerfM", 0.003);                                                        // A: saw kerf
      const stored = JSON.parse(Object.values(await readLocal(A, "xray:framing-defaults:v3:"))[0]).values;
      check("every-edit-survived", `stored framing values: wall height=${stored.wallHeightM} (A), noggin gap=${stored.maxNoggingGapM} (B), kerf=${stored.kerfM} (A again)`, stored.wallHeightM === 2.77 && stored.maxNoggingGapM === 1.1 && stored.kerfM === 0.003);
      const onScreen = await A.locator("#framing-default-maxNoggingGapM").inputValue();
      check("window-A-shows-what-B-changed", `window A's Maximum noggin gap field reads ${onScreen} (B set 1.1)`, Number(onScreen) === 1.1);
      await shot(A, caseRun, "01-framing-after-take-back.png", "window A after taking the session back: B's noggin gap is shown and kept", A.getByTestId("framing-setting-maxNoggingGapM"));
    },
  },
  refsheet: {
    id: "P-refsheet", label: "Reference rates, two windows taking the session back and forth (a control: the panel reads storage whenever it opens)",
    async fn({ ctx, check, shot, caseRun, baseUrl }) {
      const r = recipes.refsheet;
      const A = await openPage(ctx, baseUrl, { name: "A" });
      await r.setup(A); await r.edit(A, "RATE-FROM-A");
      const B = await secondWindow(ctx, baseUrl); await takeOver(B);
      await r.setup(B); await r.edit(B, "RATE-FROM-B");
      await waitReadOnly(A); await takeOver(A);
      await r.setup(A); await r.edit(A, "RATE-FROM-A-AGAIN");
      const stored = Object.values(await r.stored(A))[0];
      check("every-edit-survived", `stored rates: ${(JSON.parse(stored).rows).map((x) => x.description).join(", ")}`, ["RATE-FROM-A", "RATE-FROM-B", "RATE-FROM-A-AGAIN"].every((t) => stored.includes(t)));
      await shot(A, caseRun, "01-refsheet-after-take-back.png", "window A after taking the session back: the sheet lists all three rates", A.locator('aside[aria-label="Settings"]'));
    },
  },
  materials: {
    id: "P-materials", label: "Material register, two windows taking the session back and forth (a control: IndexedDB, compare-and-write)",
    async fn({ ctx, check, shot, caseRun, baseUrl }) {
      const r = recipes.materials;
      const A = await openPage(ctx, baseUrl, { name: "A" });
      await openDrawing(A, "pingpong-materials.svg"); await r.setup(A); await r.edit(A, "MAT-FROM-A", { pad: false });
      const B = await secondWindow(ctx, baseUrl); await takeOver(B);
      await B.getByRole("button", { name: "Takeoff", exact: true }).first().click(); await B.waitForTimeout(800);
      await B.getByRole("button", { name: "Quantities & components", exact: true }).first().click(); await B.waitForTimeout(800);
      await B.getByRole("button", { name: "Project material takeoff", exact: true }).first().click();
      await B.locator('section[aria-label="Project material takeoff"]').getByRole("button", { name: "Materials", exact: true }).click();
      await r.edit(B, "MAT-FROM-B", { pad: false });
      await waitReadOnly(A); await takeOver(A);
      await A.getByRole("button", { name: "Takeoff", exact: true }).first().click(); await A.waitForTimeout(800);
      await A.getByRole("button", { name: "Quantities & components", exact: true }).first().click(); await A.waitForTimeout(800);
      await A.getByRole("button", { name: "Project material takeoff", exact: true }).first().click();
      await A.locator('section[aria-label="Project material takeoff"]').getByRole("button", { name: "Materials", exact: true }).click();
      await r.edit(A, "MAT-FROM-A-AGAIN", { pad: false });
      const stored = Object.values(await r.stored(A))[0];
      check("every-edit-survived", `the stored register holds all three materials: ${["MAT-FROM-A", "MAT-FROM-B", "MAT-FROM-A-AGAIN"].map((t) => t + "=" + stored.includes(t)).join(", ")}`, ["MAT-FROM-A", "MAT-FROM-B", "MAT-FROM-A-AGAIN"].every((t) => stored.includes(t)));
      await shot(A, caseRun, "01-materials-after-take-back.png", "window A after taking the session back: the register lists all three materials", A.locator('section[aria-label="Project material takeoff"]'));
    },
  },
  recipes: {
    id: "P-recipes", label: "Recipe decisions, two windows taking the session back and forth",
    async fn({ ctx, check, shot, caseRun, baseUrl }) {
      const r = recipes.recipes;
      const A = await openPage(ctx, baseUrl, { name: "A" });
      await openDrawing(A, "pingpong-recipes.svg"); await r.setup(A);
      await r.edit(A, "DECIDED-BY-A");
      const B = await secondWindow(ctx, baseUrl); await takeOver(B);
      await B.getByRole("button", { name: "Estimate", exact: true }).first().click(); await B.waitForTimeout(2500);
      await B.locator('section[aria-label="Fencing bay layout"]').waitFor({ timeout: 30000 });
      await r.edit(B, "DECIDED-BY-B");
      await waitReadOnly(A); await takeOver(A);
      await A.getByRole("button", { name: "Estimate", exact: true }).first().click(); await A.waitForTimeout(2500);
      await A.locator('section[aria-label="Fencing bay layout"]').waitFor({ timeout: 30000 });
      await r.edit(A, "DECIDED-BY-A-AGAIN");
      const stored = Object.values(await r.stored(A)).join("");
      check("every-decision-survived", `the stored decisions name: ${["DECIDED-BY-A", "DECIDED-BY-B", "DECIDED-BY-A-AGAIN"].map((t) => t + "=" + stored.includes(t)).join(", ")}`, ["DECIDED-BY-A", "DECIDED-BY-B", "DECIDED-BY-A-AGAIN"].every((t) => stored.includes(t)));
      await shot(A, caseRun, "01-recipes-after-take-back.png", "window A after taking the session back: it carries on from the decisions window B saved");
    },
  },
};

// ---------------- N: a newer record from a writer without the lease ----------------
function newerCase(recipe, { setupDrawing = false, edited = "edit" } = {}) {
  return {
    id: `N-${recipe.id}`, label: `${recipe.label}: a newer record appears from a writer without the lease, then this window edits`,
    async fn({ ctx, check, shot, caseRun, baseUrl, note }) {
      const TAG = `stale-${recipe.id}`;
      const page = await openPage(ctx, baseUrl);
      if (recipe.needsDrawing || setupDrawing) await openDrawing(page, `${TAG}.svg`);
      await recipe.setup(page);
      const newerRaw = await recipe.newer(page);
      const afterNewer = await recipe.stored(page);
      note("newer-record-written", `a newer record is now in storage (${Object.keys(afterNewer).length} record(s), ${String(newerRaw).length} characters)`);
      await recipe[edited](page, TAG);
      const message = await recipe.failureText(page);
      const during = await recipe.stored(page);
      const bytesSurvive = same(afterNewer, during);
      check("newer-bytes-untouched", `the newer record is ${bytesSurvive ? "byte for byte as the other writer left it" : "CHANGED by this window's edit"}`, bytesSurvive);
      check("told-in-words", `the person reads: "${message}"`, recipe.staleWords.test(message));
      check("no-raw-exception", `no browser exception text and no bare colon in: "${message}"`, !/QuotaExceeded|setItem|Failed to execute|\[object /i.test(message) && !/:\s*$/.test(message.trim()));
      const target = recipe.screenshotTarget ? await recipe.screenshotTarget(page) : null;
      if (target && (await target.count())) await target.first().evaluate((el) => el.scrollIntoView({ block: "center" })).catch(() => {});
      await shot(page, caseRun, `01-${recipe.id}-newer-record-refused.png`, `${recipe.label}: this window's edit is refused, the other writer's record is kept`);
      if (recipe.keepsTyped) {
        const kept = await recipe.keepsTyped(page, TAG);
        check("typed-work-kept", `what was typed is still there (after the reload offered, where one is offered): ${kept}`, kept);
        const after = await recipe.stored(page);
        check("reload-did-not-write", "reloading the saved copy changed nothing in storage", same(afterNewer, after));
        await shot(page, caseRun, `02-${recipe.id}-after-reload-offered.png`, `${recipe.label}: the saved copy is read again, what was typed is kept`);
      }
    },
  };
}

// Merge-class stores keep BOTH windows' changes instead of refusing.
const mergeCases = {
  settings: {
    id: "N-settings", label: "Display and measurement choices: the other writer's change and this window's change are both kept",
    async fn({ ctx, check, shot, caseRun, baseUrl }) {
      const r = recipes.settings;
      const page = await openPage(ctx, baseUrl);
      const aside = await r.setup(page);
      const key = Object.keys(await readLocal(page, "xray:project-workspace-settings:v1:"))[0] ?? ("xray:project-workspace-settings:v1:" + encodeURIComponent(await storeState(page, (s) => s.job.id)));
      // another writer (no lease, no event reaches this window) changes the skin, turns snapping off and manual markups on
      await page.evaluate(([k, id]) => localStorage.setItem(k, JSON.stringify({ projectId: id, skin: "navy", snappingEnabled: false, showSrc: true, showMan: true })), [key, await storeState(page, (s) => s.job.id)]);
      await aside.getByLabel("Show manual markups").click(); await page.waitForTimeout(600);               // this window: manual markups off
      const stored = JSON.parse(await page.evaluate((k) => localStorage.getItem(k), key));
      check("both-changes-kept", `stored: skin=${stored.skin} and snapping=${stored.snappingEnabled} from the other writer, manual markups=${stored.showMan} from this window`, stored.skin === "navy" && stored.snappingEnabled === false && stored.showMan === false);
      const skin = await storeState(page, (s) => s.skin);
      check("screen-follows", `this window now shows the other writer's skin (${skin}) as well`, skin === "navy");
      await shot(page, caseRun, "01-settings-merged.png", "the display choices after this window's change on top of the other writer's: both kept", page.locator('aside[aria-label="Settings"]'));
    },
  },
  framing: {
    id: "N-framing", label: "Framing defaults: the other writer's change and this window's change are both kept",
    async fn({ ctx, check, shot, caseRun, baseUrl }) {
      const r = recipes.framing;
      const page = await openPage(ctx, baseUrl);
      await r.setup(page);
      await r.edit(page, "x");                                                                              // wall height 2.77 (this window's first change, so a record exists)
      const key = Object.keys(await readLocal(page, "xray:framing-defaults:v3:"))[0];
      await page.evaluate((k) => { const v = JSON.parse(localStorage.getItem(k)); v.values.maxNoggingGapM = 1.1; localStorage.setItem(k, JSON.stringify(v)); }, key);
      const input = page.locator("#framing-default-kerfM"); await input.scrollIntoViewIfNeeded(); await input.click(); await input.fill("0.003"); await input.press("Enter"); await page.waitForTimeout(600);
      const stored = JSON.parse(await page.evaluate((k) => localStorage.getItem(k), key)).values;
      check("both-changes-kept", `stored: noggin gap=${stored.maxNoggingGapM} from the other writer, kerf=${stored.kerfM} and wall height=${stored.wallHeightM} from this window`, stored.maxNoggingGapM === 1.1 && stored.kerfM === 0.003 && stored.wallHeightM === 2.77);
      const shown = await page.locator("#framing-default-maxNoggingGapM").inputValue();
      check("screen-follows", `this window's Maximum noggin gap field now reads ${shown}`, Number(shown) === 1.1);
      await shot(page, caseRun, "01-framing-merged.png", "framing defaults after this window's change on top of the other writer's: both kept", page.getByTestId("framing-setting-maxNoggingGapM"));
    },
  },
};

const all = [pingPong.settings, pingPong.settingsFallback, pingPong.framing, pingPong.refsheet, pingPong.materials, pingPong.recipes, mergeCases.settings, mergeCases.framing,
  newerCase(recipes.recipes), newerCase(recipes.refsheet), newerCase(recipes.sheetrefs), newerCase(recipes.connection), newerCase(recipes.srctakeoff), newerCase(recipes.materials)];
const idbCases = new Set([]);
const noLockCases = new Set(["P-settings-no-web-locks"]);
void assert; void squash; void traceRun;
const summary = await runCases(run, all, { idbCases, noLockCases });
finishRun(run, summary);
