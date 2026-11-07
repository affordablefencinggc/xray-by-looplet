// The real round trip the chief asked for: export a portable archive from a project that holds a drawing AND a photo, import that same file back through the real chooser,
// review it and restore it ("Restore this snapshot and reload"), and compare every stored record before the export with every stored record after the restore.
import { join } from "node:path";
import { MAIN } from "./engine.mjs";
import { snapshotStorage, diffSnapshots, projectState, squash, sha256 } from "./lib.mjs";

const TMP = join(import.meta.dirname, "..", "..", "..", "..", "node_modules", ".cache", "w-tmp");

async function openLibrary(page) {
  if (await page.getByRole("button", { name: "Close Project library" }).count()) return;
  const trigger = page.locator("button.project-menu-trigger").first();
  if ((await trigger.getAttribute("aria-expanded")) !== "true") { await trigger.click(); await page.waitForTimeout(400); }
  await page.getByRole("button", { name: "Project library", exact: true }).first().click(); await page.waitForTimeout(900);
}

export async function groupRoundTrip(env) {
  const { check, observe, shot, evidence, vp, step } = env;
  const ctx = await env.freshContext({ drawing: true, photo: true });
  const { page } = ctx;
  const archivePath = join(TMP, `i13-${vp.name.slice(0, 3)}-roundtrip.xray`);
  // 0: the state of the project before anything is exported
  const state0 = await projectState(page);
  const S0 = await snapshotStorage(page);
  check("roundtrip-project-holds-a-drawing-and-a-photo", state0.documents === 1 && state0.photos === 1, { documents: state0.documents, photos: state0.photos });
  // 1: export the portable archive from this project
  await openLibrary(page);
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: /Export Portable Archive/ }).click()]);
  await download.saveAs(archivePath);
  await page.getByRole("status").filter({ hasText: /Archive prepared/ }).first().waitFor({ timeout: 60000 });
  await page.waitForTimeout(1500);
  const S1 = await snapshotStorage(page);
  const exportDiff = diffSnapshots(S0, S1, ctx.ignoreLs, true);
  observe("roundtrip-what-the-export-itself-adds", exportDiff);
  // 2: import that same file back through the real chooser
  const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByLabel("Import portable archive file").evaluate((i) => i.click())]);
  await chooser.setFiles(archivePath);
  const review = page.locator('section[aria-label="Portable archive contents"]');
  await review.waitFor({ timeout: 60000 });
  const reviewText = squash(await review.innerText());
  check("roundtrip-own-archive-with-photo-reaches-the-review", /1 original drawings · 1 photos · file hashes verified/.test(reviewText.replace(/·/g, "·")) || /1 original drawings/.test(reviewText) && /1 photos/.test(reviewText), { review: reviewText.slice(0, 300) });
  await shot(page, "70-roundtrip-archive-review.png", "the archive exported from a project with a photo, imported back: the review");
  const S2 = await snapshotStorage(page);
  check("roundtrip-nothing-stored-by-reaching-the-review", diffSnapshots(S1, S2, ctx.ignoreLs, true).same, { diff: diffSnapshots(S1, S2, ctx.ignoreLs, true) });
  // 3: review the restore impact, then restore
  await review.getByRole("button", { name: "Review restore impact" }).click();
  await review.getByText(/Integrity review complete/).waitFor({ timeout: 60000 });
  const impact = squash(await review.locator(".backup-restore-review").innerText());
  observe("roundtrip-restore-impact-review", impact);
  check("roundtrip-review-finds-no-conflict", /Integrity review complete\. Workspace unchanged\./.test(impact) && !/Conflicts need attention/.test(impact), { impact: impact.slice(0, 500) });
  await shot(page, "71-roundtrip-restore-impact.png", "the restore impact review of the round trip");
  await Promise.all([page.waitForNavigation({ waitUntil: "domcontentloaded", timeout: 120000 }), review.getByRole("button", { name: "Restore this snapshot and reload" }).click()]);
  // After the reload the app finishes the staged restore and says so; the person opens the workspace.
  await page.getByText("Restored project and original files verified.").waitFor({ timeout: 120000 });
  observe("roundtrip-restore-screen", await page.evaluate(() => document.body.innerText.slice(0, 600)));
  await shot(page, "73-roundtrip-restore-finished-screen.png", "the restore screen after the reload");
  await page.getByRole("button", { name: "Open workspace", exact: true }).click();
  try { await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 60000 }); }
  catch (error) {
    observe("roundtrip-page-after-reload-not-ready", await page.evaluate(() => ({ status: document.querySelector("[data-hydration-status]")?.getAttribute("data-hydration-status") ?? null, text: document.body.innerText.slice(0, 1500) })));
    await shot(page, "73-roundtrip-not-ready.png", "the page after the restore reload, hydration not ready");
    throw error;
  }
  await page.waitForTimeout(4000);
  const state3 = await projectState(page);
  const S3 = await snapshotStorage(page);
  await shot(page, "72-roundtrip-after-restore.png", "the workspace after the restore");
  // 4: compare. The project and its photo are intact; what differs between the stored records before the export and after the restore is listed and explained.
  check("roundtrip-same-project-after-restore", state3.jobId === state0.jobId, { before: state0.jobId, after: state3.jobId });
  check("roundtrip-drawing-and-photo-still-there", state3.documents === 1 && state3.photos === 1, { documents: state3.documents, photos: state3.photos });
  const photoBytes = (S) => Object.entries(S.idbBytes).filter(([k]) => /photo/i.test(k)).map(([k, v]) => k.replace(/\/"[^"]*"$/, "") + "=" + v).sort();
  const planBytes = (S) => Object.entries(S.idbBytes).filter(([k]) => /plan|document/i.test(k)).map(([k, v]) => k.replace(/\/"[^"]*"$/, "") + "=" + v).sort();
  check("roundtrip-photo-bytes-equal-before-and-after", photoBytes(S0).length >= 1 && JSON.stringify(photoBytes(S0)) === JSON.stringify(photoBytes(S3)), { before: photoBytes(S0), after: photoBytes(S3) });
  check("roundtrip-drawing-bytes-equal-before-and-after", planBytes(S0).length >= 1 && JSON.stringify(planBytes(S0)) === JSON.stringify(planBytes(S3)), { before: planBytes(S0), after: planBytes(S3) });
  const diff = diffSnapshots(S0, S3, ctx.ignoreLs, true);
  const label = (k) => k.replace(/^(idb|ls):/, (m) => m).replace(/\/"[0-9a-f-]{8,}[^"]*"/g, '/"<id>"');
  const summarise = (list) => { const counts = {}; for (const k of list) counts[label(k)] = (counts[label(k)] ?? 0) + 1; return counts; };
  const differs = { added: summarise(diff.added), removed: summarise(diff.removed), changed: summarise(diff.changed) };
  evidence.roundTrip = { archive: { name: archivePath.split(/[\\/]/).pop(), bytes: 0 }, exportAdds: { added: exportDiff.added.map(label), removed: exportDiff.removed.map(label), changed: exportDiff.changed.map(label) }, differs, records: { before: Object.keys(S0.idb).length + "+" + Object.keys(S0.ls).length, after: Object.keys(S3.idb).length + "+" + Object.keys(S3.ls).length } };
  observe("roundtrip-what-differs-before-export-vs-after-restore", differs);
  step(`${vp.name} round trip: added ${diff.added.length}, removed ${diff.removed.length}, changed ${diff.changed.length}`);
  await ctx.context.close();
}
