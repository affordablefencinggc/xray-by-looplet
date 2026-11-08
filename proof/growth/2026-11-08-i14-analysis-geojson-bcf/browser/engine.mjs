// The case engine for the I-13 journey (wk-i13, 2026-11-06). One case = one real file chosen through a real file chooser (or one real paste and click),
// then the outcome on screen is read, a review (if the app shows one) is cancelled like a person would, and the SHA-256 of EVERY IndexedDB record and EVERY
// localStorage record is compared: before, right after, and again after the next tab click (so a late write is caught).
import { chromium } from "playwright";
import { bootPage } from "../../2026-10-27-lifecycle-lib/lib.mjs";
import { snapshotStorage, diffSnapshots, countRecords, projectState, sameJson, squash, includesAll, unreadable, sleep } from "./lib.mjs";

/** What a person must never be shown on a refusal: an exception name, a stack, a storage key, the parser's own voice. */
export const RAW = /QuotaExceeded|setItem|Failed to execute|DOMException|transaction was aborted|\bundefined\b|\[object |TypeError|RangeError|ReferenceError|SyntaxError|ZodError|\bat .*:\d+:\d+|xray:[a-z-]+:v\d|Unexpected (token|end)|in JSON at position|is not valid JSON|Cannot read properties|is not a function/i;

export const MAIN = (page, name) => page.getByRole("button", { name, exact: true }).first();
export async function timedTabClick(page, name, timeout = 30000) {
  const started = Date.now();
  await MAIN(page, name).click({ timeout });
  await page.waitForFunction((n) => [...document.querySelectorAll("button")].some((b) => b.textContent.trim() === n && b.getAttribute("aria-current") === "page"), name, { timeout, polling: "raf" });
  return Date.now() - started;
}

/**
 * Run one case. `c`:
 *   id, label
 *   open(page)            navigate to the screen that offers the import
 *   choose(page)          make the real choice (file chooser setFiles, or paste and click)
 *   read(page)            -> { text, review, ...extra } what is on screen now (text = the refusal or notice sentence; review = true when a review/confirmation is open)
 *   done(seen, before)    -> true when the outcome is on screen
 *   cancel(page)          (optional) dismiss a review like a person would
 *   shot, shotReview      (optional) capture file names
 */
export async function runCase(ctx, c, { shot, step }) {
  const { page, ignoreLs } = ctx;
  await c.open(page);
  const before = await snapshotStorage(page), stateBefore = await projectState(page), screenBefore = await c.read(page);
  const started = Date.now();
  await c.choose(page);
  let seen = null, settled = false;
  const deadline = Date.now() + (c.timeoutMs ?? 40000);
  while (Date.now() < deadline) {
    await page.waitForTimeout(100);
    seen = await Promise.race([c.read(page), sleep(15000).then(() => null)]);
    if (seen && c.done(seen, screenBefore)) { settled = true; break; }
  }
  const ms = Date.now() - started;
  seen = seen ?? { text: "", review: false };
  let reviewSeen = null;
  if (seen.review) {
    await page.waitForTimeout(400);
    reviewSeen = await c.read(page);
    if (c.shotReview) await shot(page, c.shotReview, c.id + " review");
    if (c.duringReview) await c.duringReview(page, reviewSeen);
    if (c.confirm) await c.confirm(page); else await c.cancel(page);
    await page.waitForTimeout(c.settleMs ?? 600);
  } else if (c.shot) {
    await c.reveal?.(page).catch(() => {});
    await shot(page, c.shot, c.id);
  }
  const afterOutcome = await snapshotStorage(page), stateAfter = await projectState(page);
  if (c.close) await c.close(page);
  const afterShot = c.shotAfter ? (await shot(page, c.shotAfter, c.id + " after"), true) : false;
  let tabMs = null, tabError = null;
  try { tabMs = await timedTabClick(page, c.tabName ?? "Takeoff"); } catch (error) { tabError = String(error.message ?? error).slice(0, 200); }
  await page.waitForTimeout(1500);
  const afterLate = await snapshotStorage(page), stateLate = await projectState(page);
  const dOutcome = diffSnapshots(before, afterOutcome, ignoreLs), dLate = diffSnapshots(before, afterLate, ignoreLs, true);
  return { c, settled, ms, seen, reviewSeen, screenBefore, stateBefore, stateAfter, stateLate, tabMs, tabError, afterShot,
    storage: { before: countRecords(before), afterOutcome: countRecords(afterOutcome), afterLate: countRecords(afterLate), diffOutcome: dOutcome, diffLate: dLate, unreadable: unreadable(afterLate) } };
}

/** The checks every case passes: the outcome words, no raw text, nothing stored changed (now and late), the project unchanged, the page still answers. */
export function standardChecks(check, r, expect, quality = check) {
  const { c } = r, text = squash(r.seen.text ?? ""), review = r.reviewSeen ? squash(r.reviewSeen.text ?? "") : "";
  if (expect === "refused") {
    check(c.id + "-refused-in-words", r.settled && !r.seen.review && text.length > 0 && includesAll(text, c.words ?? []), { says: text.slice(0, 300), expected: c.words, review: r.seen.review });
    // wording quality is reported separately from the acceptance (an unchanged project): a parser sentence on screen is a finding, not a changed byte
    quality(c.id + "-no-raw-text", !RAW.test(text), { says: text.slice(0, 300) });
  } else if (expect === "review") {
    check(c.id + "-review-shown", r.settled && r.seen.review && includesAll(review, c.reviewWords ?? []), { review: review.slice(0, 500), expected: c.reviewWords });
  } else if (expect === "applied") {
    // The positive control: the same path, confirmed instead of cancelled, DOES change what is stored. It shows the comparison can see a write.
    check(c.id + "-review-shown", r.settled && r.seen.review && includesAll(review, c.reviewWords ?? []), { review: review.slice(0, 500), expected: c.reviewWords });
    check(c.id + "-storage-changed-by-confirm", !r.storage.diffOutcome.same, { diff: r.storage.diffOutcome });
    check(c.id + "-revision-advanced", (r.stateAfter.revision ?? 0) > (r.stateBefore.revision ?? 0) || !sameJson(r.stateBefore.jobRaw, r.stateAfter.jobRaw) || c.appliedElsewhere === true, { revision: [r.stateBefore.revision, r.stateAfter.revision] });
    return;
  }
  check(c.id + "-storage-unchanged", r.storage.diffOutcome.same && !r.storage.unreadable.length, { diff: r.storage.diffOutcome, unreadable: r.storage.unreadable });
  check(c.id + "-storage-unchanged-late", r.storage.diffLate.same, { diff: r.storage.diffLate });
  check(c.id + "-project-unchanged", sameJson(r.stateBefore, r.stateLate), { revision: [r.stateBefore.revision, r.stateLate.revision], documents: [r.stateBefore.documents, r.stateLate.documents], photos: [r.stateBefore.photos, r.stateLate.photos] });
  check(c.id + "-page-still-answers", r.tabMs !== null && r.tabMs < 3000, { tabMs: r.tabMs, tabError: r.tabError });
}

export async function launch() { return chromium.launch({ headless: true }); }
export { bootPage, snapshotStorage, diffSnapshots, squash, sleep };
