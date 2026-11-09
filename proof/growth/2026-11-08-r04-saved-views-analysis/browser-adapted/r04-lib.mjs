// Helpers for the R-04 journey: driving the page with real input, reading what a 3D canvas really drew, and deciding from those pixels (with the
// independent geometry in design-model.mjs) which design objects are on screen. Nothing here reads the app's own record of what it drew except where a
// check says so (`app-ids`), and that is only ever compared with the independent reading, never trusted instead of it.
import { createHash } from "node:crypto";
import { makeCamera, designSolids, ownerMap, FIT_DIRECTION, expectedVisible } from "./design-model.mjs";

export const sha = (b) => createHash("sha256").update(b).digest("hex");
export const sorted = (xs) => [...xs].sort();
export const same = (a, b) => JSON.stringify(sorted(a)) === JSON.stringify(sorted(b));
export const fmt = (xs) => (xs.length ? sorted(xs).join(", ") : "(none)");

// ------------------------------------------------------------------------------------------------ canvas access
/** Camera, size, frame counter and the app's own list of drawn ids (a cross-check only). */
export const canvasInfo = (page, sel) => page.evaluate((s) => {
  const c = document.querySelector(s);
  return { w: c.width, h: c.height, pos: (c.dataset.cameraPosition ?? "").split(",").map(Number), target: (c.dataset.cameraTarget ?? "").split(",").map(Number), frame: Number(c.dataset.frameCount ?? 0),
    ids: JSON.parse(c.dataset.visibleObjectIds ?? "[]"), rev: c.dataset.projectRevision ?? null, projectId: c.dataset.projectId ?? null, scene: c.dataset.sceneSha256 ?? null };
}, sel);
/** RGB at the listed pixel indices of the canvas (row-major), read from the drawn pixels. */
export const pixelsAt = (page, sel, idx) => page.evaluate(({ s, idx }) => {
  const c = document.querySelector(s), o = document.createElement("canvas"); o.width = c.width; o.height = c.height;
  const x = o.getContext("2d", { willReadFrequently: true }); x.drawImage(c, 0, 0);
  const d = x.getImageData(0, 0, c.width, c.height).data, out = new Uint8Array(idx.length * 3);
  for (let p = 0; p < idx.length; p++) { const k = idx[p] * 4; out[p * 3] = d[k]; out[p * 3 + 1] = d[k + 1]; out[p * 3 + 2] = d[k + 2]; }
  let bin = ""; for (let i = 0; i < out.length; i += 0x8000) bin += String.fromCharCode.apply(null, out.subarray(i, i + 0x8000));
  return btoa(bin);
}, { s: sel, idx }).then((b64) => new Uint8Array(Buffer.from(b64, "base64")));

// ------------------------------------------------------------------------------------------------ the independent reader
/**
 * One reader per viewer and design. `calibrate` builds the owner map for the camera the page reports (the design workspace looks along the fixed Fit
 * direction; the Model viewer reports its target) and takes the two reference pictures: everything shown, everything hidden. `read` then decides for each
 * object, from the pixels that only that object can own, whether the picture looks like the everything-shown one or like the everything-hidden one.
 */
export class Reader {
  constructor({ viewer, design, sel }) { this.viewer = viewer; this.design = design; this.sel = sel; this.solids = designSolids(design); this.cache = new Map(); this.map = null; this.ref = null; }
  cameraFor(info) {
    const look = this.viewer === "design" ? FIT_DIRECTION.map((v) => -v) : info.target.map((v, i) => v - info.pos[i]);
    return makeCamera({ position: info.pos, look, fovDeg: this.viewer === "design" ? 38 : 36, width: info.w, height: info.h });
  }
  mapFor(info) {
    const key = [info.w, info.h, ...info.pos.map((v) => v.toFixed(6)), ...(this.viewer === "model" ? info.target.map((v) => v.toFixed(6)) : [])].join("|");
    if (!this.cache.has(key)) this.cache.set(key, ownerMap(this.cameraFor(info), this.solids, this.viewer === "design" ? -0.16 : -0.65));
    return { key, map: this.cache.get(key) };
  }
  /** Fix the reference camera and the two reference pictures (taken by the caller with everything shown, then everything hidden). */
  setReference(info, shown, hidden) {
    const { key, map } = this.mapFor(info);
    this.map = map; this.key = key; this.refInfo = info; this.ref = { shown, hidden };
    const n = map.idx.length; this.disc = new Uint8Array(n); this.ownerOf = new Int16Array(n);
    for (let p = 0; p < n; p++) {
      this.ownerOf[p] = map.owner[map.idx[p]];
      const d = Math.abs(shown[p * 3] - hidden[p * 3]) + Math.abs(shown[p * 3 + 1] - hidden[p * 3 + 1]) + Math.abs(shown[p * 3 + 2] - hidden[p * 3 + 2]);
      this.disc[p] = d >= 45 ? 1 : 0;
    }
  }
  /** Per object: how many of its separable pixels there are, and the picture's votes. */
  usable() {
    const stats = this.map.ids.map(() => ({ inner: 0, disc: 0 }));
    for (let p = 0; p < this.ownerOf.length; p++) { stats[this.ownerOf[p]].inner++; stats[this.ownerOf[p]].disc += this.disc[p]; }
    return this.map.ids.map((id, k) => ({ id, ...stats[k] }));
  }
  read(rgb, info) {
    const { key } = this.mapFor(info);
    const out = { cameraMatches: key === this.key, visible: [], hidden: [], ambiguous: [], stats: {} };
    const tally = this.map.ids.map(() => ({ vis: 0, hid: 0 }));
    for (let p = 0; p < this.ownerOf.length; p++) {
      if (!this.disc[p]) continue;
      const q = p * 3, d0 = Math.abs(rgb[q] - this.ref.shown[q]) + Math.abs(rgb[q + 1] - this.ref.shown[q + 1]) + Math.abs(rgb[q + 2] - this.ref.shown[q + 2]);
      const d1 = Math.abs(rgb[q] - this.ref.hidden[q]) + Math.abs(rgb[q + 1] - this.ref.hidden[q + 1]) + Math.abs(rgb[q + 2] - this.ref.hidden[q + 2]);
      if (d0 < d1) tally[this.ownerOf[p]].vis++; else tally[this.ownerOf[p]].hid++;
    }
    this.map.ids.forEach((id, k) => {
      const n = tally[k].vis + tally[k].hid, share = n ? tally[k].vis / n : NaN;
      out.stats[id] = { n, visibleShare: Number.isNaN(share) ? null : +share.toFixed(3) };
      if (share >= 0.85) out.visible.push(id); else if (share <= 0.15) out.hidden.push(id); else out.ambiguous.push(id);
    });
    out.visible.sort(); out.hidden.sort(); out.ambiguous.sort();
    return out;
  }
}

/** A picture settled: the same frame counter, camera and pixels twice in a row. */
export async function settled(page, sel, idx) {
  await page.waitForTimeout(400);
  let prev = null;
  for (let attempt = 0; attempt < 16; attempt++) {
    const info = await canvasInfo(page, sel), rgb = await pixelsAt(page, sel, idx);
    if (prev && prev.info.frame === info.frame && prev.info.pos.join() === info.pos.join() && Buffer.compare(Buffer.from(prev.rgb), Buffer.from(rgb)) === 0) return { info, rgb };
    prev = { info, rgb };
    await page.waitForTimeout(250);
  }
  return prev;
}

/** The mean absolute difference per channel between two readings of the same pixels. */
export function meanDiff(a, b) { let s = 0; for (let i = 0; i < a.length; i++) s += Math.abs(a[i] - b[i]); return s / a.length; }

// ------------------------------------------------------------------------------------------------ the controls and the stored records (read as a person or a file would)
export const facetButton = (page, key) => page.locator(`[data-visibility-facet="${key}"]`);
export async function controlsState(page) {
  return page.evaluate(() => {
    const root = document.querySelector('[data-testid="model-visibility"]');
    const facets = Object.fromEntries([...root.querySelectorAll("button[data-visibility-facet]")].map((b) => [b.getAttribute("data-visibility-facet"), b.getAttribute("aria-pressed")]));
    const groups = Object.fromEntries([...root.querySelectorAll("[data-visibility-group]")].map((g) => [g.getAttribute("data-visibility-group"), [...g.querySelectorAll("button")].map((b) => b.getAttribute("data-visibility-facet"))]));
    return { facets, groups, status: root.querySelector('[data-testid="model-visibility-hidden"]')?.textContent?.trim() ?? null, noLayerSaid: !!root.querySelector('[data-testid="model-visibility-no-layer"]'), noPhaseSaid: !!root.querySelector('[data-testid="model-visibility-no-phase"]'), text: root.innerText.replace(/\s+/g, " ").trim() };
  });
}
/** What the controls should say for a hidden set: pressed false exactly for hidden keys, and the status sentence the viewer writes ("hidden: 2 kinds"). */
export function expectedControls(facetKeys, hidden) {
  return { facets: Object.fromEntries(facetKeys.map((k) => [k, hidden.includes(k) ? "false" : "true"])), status: hidden.length === 0 ? null : `hidden: ${hidden.length} ${hidden.length === 1 ? "kind" : "kinds"}` };
}
/** The parts list is a closed "Show or hide parts" row since the wave 70 first-screen change: open every visible closed one with a real click before a chip is pressed. */
export async function openParts(page) {
  const closed = page.locator('[data-testid="model-visibility-details"]:not([open]) > summary'), n = await closed.count();
  for (let i = 0; i < n; i++) { const summary = closed.nth(i); if (await summary.isVisible()) { await summary.scrollIntoViewIfNeeded(); await summary.click(); await page.waitForTimeout(300); } }
}
/** Click (real pointer) every facet whose state differs from `hidden`, then return the number of clicks. */
export async function setHidden(page, hidden) {
  let clicks = 0;
  await openParts(page);
  const state = await controlsState(page);
  for (const [key, pressed] of Object.entries(state.facets)) {
    const wantHidden = hidden.includes(key), isHidden = pressed === "false";
    if (wantHidden !== isHidden) { await facetButton(page, key).click(); clicks++; await page.waitForTimeout(250); }
  }
  return clicks;
}
export const storedFilters = (page) => page.evaluate(() => Object.entries(localStorage).filter(([k]) => k.startsWith("xray.model-visibility/v1:")).map(([key, v]) => ({ key, value: JSON.parse(v) })));
export const storedViews = (page) => page.evaluate(() => Object.entries(localStorage).filter(([k]) => k.startsWith("xray:model-view-record:v2:")).map(([key, raw]) => ({ key, raw, value: JSON.parse(raw) })));

// ------------------------------------------------------------------------------------------------ driving
export const scrollTo = async (page, sel) => { await page.locator(sel).first().evaluate((el) => el.scrollIntoView({ block: "center", inline: "center", behavior: "instant" })); await page.waitForTimeout(400); };
/** Focus the canvas with a real click on empty ground (never on a part), then zoom with the + key. */
export async function zoomIn(page, sel, presses) {
  await scrollTo(page, sel);
  const b = await page.locator(sel).first().boundingBox();
  await page.mouse.click(b.x + b.width - 24, b.y + b.height * 0.3);
  await page.waitForTimeout(250);
  for (let i = 0; i < presses; i++) { await page.keyboard.press("+"); await page.waitForTimeout(160); }
  await page.waitForTimeout(600);
}

/** Entity ids from the Model viewer's part ids, by the naming the designed scene uses (wall-<id>-<hatch>, slab-<id>, roof-<id>[-fascia|-gutter], <id>, <id>-frame). */
export function entitiesOfParts(design, partIds) {
  const entities = [...design.walls.map((w) => w.id), ...design.openings.map((o) => o.id), ...design.slabs.map((s) => s.id), ...design.roofs.map((r) => r.id)];
  const partsOf = new Map(entities.map((e) => [e, new Set([e, e + "-frame", "slab-" + e, "roof-" + e, "roof-" + e + "-fascia", "roof-" + e + "-gutter", ...["brick", "timber", "concrete", "insulation", "none", "plaster"].map((h) => `wall-${e}-${h}`)])]));
  const found = new Set(), unknown = [];
  for (const part of partIds) { const owner = entities.find((e) => partsOf.get(e).has(part)); if (owner) found.add(owner); else unknown.push(part); }
  return { entities: [...found].sort(), unknown };
}
export { expectedVisible };
