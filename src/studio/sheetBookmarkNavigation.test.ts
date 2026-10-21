import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createDefaultJob } from "./domain.ts";
import { captureSheetBookmark, restoreSheetBookmark, type SheetBookmark } from "./sheetBookmarks.ts";
import { sourceViewport } from "./documentViewport.ts";
import { changeSheetLifecycle, createSheetLifecycle, parseSheetLifecycle, readSheetLifecycle, saveSheetLifecycle, sheetLifecycleStorageKey, sheetSourceIdentity, type SheetLifecycle, type SheetStorage } from "./sheetLifecycle.ts";

const ASPECT = 297 / 210;

function fixture(pageCount = 3) {
  const job = createDefaultJob();
  job.documents = [{ id: "d14-plan", name: "Synthetic D-14 plan.pdf", kind: "pdf", source: "web", importedAt: "2026-10-21T00:00:00.000Z", sha256: "d".repeat(64), pageCount }];
  const identity = sheetSourceIdentity(job.id, job.documents[0])!;
  const map = new Map<string, string>();
  const storage: SheetStorage = { getItem: key => map.get(key) ?? null, setItem: (key, value) => { map.set(key, value); } };
  return { identity, storage, map, key: sheetLifecycleStorageKey(identity) };
}

/** Save a view the way the UI does: the page is rendered into a viewport, then its zoom and pan are captured. */
function viewAt(name: string, zoom: number, pan: { x: number; y: number }, viewport: { width: number; height: number }) {
  const frame = sourceViewport({ x: 0, y: 0, width: ASPECT, height: 1 }, viewport.width, viewport.height, zoom)!;
  return captureSheetBookmark(name, zoom, pan, { width: ASPECT * frame.scale, height: frame.scale });
}

/** The source-page centre the restored view actually shows in this viewport. */
function shownCentre(bookmark: SheetBookmark, viewport: { width: number; height: number }) {
  const view = restoreSheetBookmark(bookmark, viewport);
  const frame = sourceViewport({ x: 0, y: 0, width: bookmark.aspect, height: 1 }, viewport.width, viewport.height, view.zoom, view.pan)!;
  return { zoom: view.zoom, x: (viewport.width / 2 - frame.x) / (bookmark.aspect * frame.scale), y: (viewport.height / 2 - frame.y) / frame.scale };
}

/** Resolve a saved view by identity from freshly read storage, as the Open action does. */
function openSaved(identity: Parameters<typeof readSheetLifecycle>[0], storage: SheetStorage, id: string) {
  const latest = readSheetLifecycle(identity, storage);
  const hit = latest.pages.flatMap(page => (page.bookmarks ?? []).map(bookmark => ({ page, bookmark }))).find(row => row.bookmark.id === id);
  assert.ok(hit, `saved view ${id} must still resolve`);
  return hit;
}

describe("D-14 saved views restore the correct page and viewport", () => {
  it("restores views on two different pages after a reload, a reorder and a grouping, at a different window size", () => {
    const { identity, storage, map, key } = fixture();
    const desktop = { width: 1280 - 360, height: 800 - 120 }, tablet = { width: 834 - 40, height: 1112 - 360 };
    const stair = viewAt("Stair detail", 3, { x: 240, y: -110 }, desktop);
    const drain = viewAt("Drainage junction", 1.75, { x: -60, y: 95 }, desktop);
    let value = saveSheetLifecycle(createSheetLifecycle(identity), { type: "bookmark", pageIndex: 0, bookmark: stair }, storage);
    value = saveSheetLifecycle(value, { type: "bookmark", pageIndex: 2, bookmark: drain }, storage);

    // Reload: a new session reads the stored text only.
    const reloaded = readSheetLifecycle(identity, { getItem: k => map.get(k) ?? null });
    assert.deepEqual(reloaded, value);

    // Reorder and group the sheets; original page identity must not move with the managed order.
    let reordered = saveSheetLifecycle(reloaded, { type: "move", pageIndex: 2, direction: -1 }, storage);
    reordered = saveSheetLifecycle(reordered, { type: "move", pageIndex: 2, direction: -1 }, storage);
    reordered = saveSheetLifecycle(reordered, { type: "discipline", pageIndex: 0, discipline: "Structural" }, storage);
    reordered = saveSheetLifecycle(reordered, { type: "discipline", pageIndex: 2, discipline: "Civil" }, storage);
    reordered = saveSheetLifecycle(reordered, { type: "group" }, storage);
    assert.deepEqual(reordered.pages.map(p => p.pageIndex), [2, 0, 1]);
    assert.equal(JSON.parse(map.get(key)!).revision, reordered.revision);

    for (const [saved, pageIndex] of [[stair, 0], [drain, 2]] as const) {
      const hit = openSaved(identity, storage, saved.id);
      assert.equal(hit.page.pageIndex, pageIndex, `${saved.name} opens its original page, not its managed slot`);
      assert.deepEqual(hit.bookmark, saved);
      for (const viewport of [desktop, tablet]) {
        const shown = shownCentre(hit.bookmark, viewport);
        assert.equal(shown.zoom, saved.zoom);
        assert.ok(Math.abs(shown.x - saved.center.x) < 1e-9 && Math.abs(shown.y - saved.center.y) < 1e-9, `${saved.name} centre at ${viewport.width}x${viewport.height}`);
      }
    }
    const same = restoreSheetBookmark(stair, desktop);
    assert.ok(Math.abs(same.pan.x - 240) < 1e-8 && Math.abs(same.pan.y + 110) < 1e-8, "same window size returns the exact captured pan");
  });

  it("removing one view leaves the other page's view restorable and survives a reload", () => {
    const { identity, storage } = fixture();
    const a = viewAt("A", 2, { x: 10, y: 20 }, { width: 900, height: 600 }), b = viewAt("B", 4, { x: -30, y: 5 }, { width: 900, height: 600 });
    let value = saveSheetLifecycle(createSheetLifecycle(identity), { type: "bookmark", pageIndex: 1, bookmark: a }, storage);
    value = saveSheetLifecycle(value, { type: "bookmark", pageIndex: 2, bookmark: b }, storage);
    value = saveSheetLifecycle(value, { type: "remove-bookmark", pageIndex: 1, bookmarkId: a.id }, storage);
    const reloaded = readSheetLifecycle(identity, storage);
    assert.equal(reloaded.pages.find(p => p.pageIndex === 1)!.bookmarks, undefined);
    assert.equal(openSaved(identity, storage, b.id).page.pageIndex, 2);
    assert.throws(() => changeSheetLifecycle(reloaded, { type: "remove-bookmark", pageIndex: 1, bookmarkId: a.id }), /no longer exists/);
  });

  it("refuses saved views that belong to a different source revision", () => {
    const { identity, storage, map, key } = fixture();
    const view = viewAt("Entry", 2, { x: 0, y: 0 }, { width: 900, height: 600 });
    const value = saveSheetLifecycle(createSheetLifecycle(identity), { type: "bookmark", pageIndex: 1, bookmark: view }, storage);
    for (const patch of [{ sha256: "e".repeat(64) }, { importedAt: "2026-10-22T00:00:00.000Z" }, { pageCount: 4 }, { documentId: "other-plan" }, { jobId: "other-job" }]) {
      const other = { ...identity, ...patch };
      assert.throws(() => parseSheetLifecycle(JSON.stringify(value), other), /different source/, JSON.stringify(patch));
      // The other revision never sees these views, even if the stored text is copied under its key.
      assert.equal(readSheetLifecycle(other, storage).pages.flatMap(p => p.bookmarks ?? []).length, 0);
      const copied = new Map([[sheetLifecycleStorageKey(other), map.get(key)!]]);
      assert.throws(() => readSheetLifecycle(other, { getItem: k => copied.get(k) ?? null }), /different source/);
    }
  });

  it("refuses tampered or duplicated saved views and does not overwrite the stored text", () => {
    const { identity, storage, map, key } = fixture();
    const view = viewAt("Entry", 2, { x: 0, y: 0 }, { width: 900, height: 600 }), other = viewAt("Rear", 3, { x: 4, y: 4 }, { width: 900, height: 600 });
    const good = saveSheetLifecycle(saveSheetLifecycle(createSheetLifecycle(identity), { type: "bookmark", pageIndex: 0, bookmark: view }, storage), { type: "bookmark", pageIndex: 1, bookmark: other }, storage);
    const tamper = (edit: (copy: SheetLifecycle & { pages: Record<string, unknown>[] }) => void) => { const copy = structuredClone(good) as SheetLifecycle & { pages: Record<string, unknown>[] }; edit(copy); return JSON.stringify(copy); };
    const bm = (copy: SheetLifecycle, page = 0) => copy.pages[page].bookmarks![0] as Record<string, unknown>;
    const cases: [string, string, RegExp?][] = [
      ["duplicate id across pages", tamper(c => { (c.pages[1].bookmarks as SheetBookmark[])[0].id = view.id; }), /duplicate identities/],
      ["duplicate id on one page", tamper(c => { (c.pages[0].bookmarks as SheetBookmark[]).push(structuredClone(view)); }), /duplicate identities/],
      ["zoom beyond range", tamper(c => { bm(c).zoom = 25; })],
      ["centre far off the page", tamper(c => { bm(c).center = { x: 1e9, y: 0 }; })],
      ["non-uuid identity", tamper(c => { bm(c).id = "not-a-uuid"; })],
      ["blank name", tamper(c => { bm(c).name = "   "; })],
      ["unknown field", tamper(c => { bm(c).page = 3; })],
      ["missing aspect", tamper(c => { delete bm(c).aspect; })],
      ["more than 20 views on a page", tamper(c => { c.pages[2].bookmarks = Array.from({ length: 21 }, (_, i) => ({ ...view, id: crypto.randomUUID(), name: `V${i}` })); })],
      ["view moved onto a page outside the source", tamper(c => { c.pages[2].pageIndex = 3; })],
    ];
    for (const [label, raw, pattern] of cases) {
      map.set(key, raw);
      assert.throws(() => readSheetLifecycle(identity, storage), pattern ?? Error, label);
      assert.throws(() => saveSheetLifecycle(good, { type: "remove-bookmark", pageIndex: 0, bookmarkId: view.id }, storage), Error, label);
      assert.equal(map.get(key), raw, `${label}: stored text is left untouched`);
    }
    assert.throws(() => changeSheetLifecycle(good, { type: "bookmark", pageIndex: 2, bookmark: view }), /already exists/);
    assert.throws(() => changeSheetLifecycle(good, { type: "bookmark", pageIndex: 2, bookmark: { ...view, id: crypto.randomUUID(), zoom: 0 } }));
  });
});
