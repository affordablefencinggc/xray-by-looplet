// Shared helpers for the R-14 export and keyboard proof (wk-r14, 2026-11-06). Real pointer and keyboard events only; files are read after the download by
// png-tools.mjs (own reader) and read_image.py (Pillow, already installed; nothing was installed for this proof).
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { clean } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";
import { readPng } from "./png-tools.mjs";

export { clean };
export const here = import.meta.dirname;
export const packageDir = join(here, "..");

/** A run collects every named check instead of stopping at the first failure, so a deliberate break shows exactly which checks it turns red. */
export function makeRun(name, viewport) {
  const run = { name, viewport, checks: [] };
  const check = (id, pass, text) => { run.checks.push({ id, pass: !!pass, text: clean(text) }); return !!pass; };
  const group = async (label, fn) => { try { await fn(); } catch (error) { check(label + ":aborted", false, error instanceof Error ? error.message.split("\n")[0] : String(error)); } };
  return { run, check, group };
}

export const labelOf = `(e) => (e.getAttribute("aria-label") || e.textContent || "").replace(/\\s+/g, " ").trim()`;

/** What has keyboard focus right now: tag, role, accessible-ish label, and whether a focus indicator is drawn (outline or box shadow). */
export async function activeInfo(page) {
  return page.evaluate(() => {
    const e = document.activeElement, cs = e ? getComputedStyle(e) : null;
    if (!e || e === document.body) return { tag: "BODY", label: "", outline: false };
    const r = e.getBoundingClientRect();
    return { tag: e.tagName, role: e.getAttribute("role"), label: (e.getAttribute("aria-label") || e.textContent || "").replace(/\s+/g, " ").trim().slice(0, 80),
      outline: (cs.outlineStyle !== "none" && parseFloat(cs.outlineWidth) > 0) || cs.boxShadow !== "none", onScreen: r.width > 0 && r.height > 0 && r.bottom > 0 && r.right > 0 && r.top < innerHeight && r.left < innerWidth };
  });
}

/** Tab (or Shift+Tab) from the top of the page, or from where focus is, until an element satisfying `match` has focus. Returns the number of presses, or -1. */
export async function tabUntil(page, match, { fromTop = true, backwards = false, max = 260 } = {}) {
  if (fromTop) {
    await page.evaluate(() => { document.activeElement?.blur?.(); });
    await page.locator("body").evaluate(() => { const s = document.createElement("span"); s.tabIndex = 0; s.id = "__tab-origin"; document.body.prepend(s); s.focus(); window.scrollTo(0, 0); });
  }
  for (let i = 1; i <= max; i++) {
    await page.keyboard.press(backwards ? "Shift+Tab" : "Tab");
    const hit = await page.evaluate((m) => {
      const e = document.activeElement; if (!e || e === document.body) return false;
      const label = (e.getAttribute("aria-label") || e.textContent || "").replace(/\s+/g, " ").trim();
      if (m.tag && e.tagName !== m.tag) return false;
      if (m.selector && !e.matches(m.selector)) return false;
      if (m.label !== undefined && label !== m.label) return false;
      if (m.labelIncludes !== undefined && !label.includes(m.labelIncludes)) return false;
      return true;
    }, match);
    if (hit) { await page.evaluate(() => document.getElementById("__tab-origin")?.remove()); return i; }
  }
  await page.evaluate(() => document.getElementById("__tab-origin")?.remove());
  return -1;
}

/** Click or press something that starts a download and save the file under outDir. Throws if no download starts within `wait` ms. */
export async function saveDownload(page, outDir, trigger, { wait = 30000, rename } = {}) {
  mkdirSync(outDir, { recursive: true });
  const [download] = await Promise.all([page.waitForEvent("download", { timeout: wait }), trigger()]);
  const name = download.suggestedFilename(), path = join(outDir, rename ?? name);
  await download.saveAs(path);
  return { name, path, bytes: readFileSync(path) };
}

/** Pillow's reading of a file (python -I). */
export function pillow(path, tolerance = 120) {
  return JSON.parse(execFileSync("python", ["-I", join(here, "read_image.py"), path, String(tolerance)], { encoding: "utf8", maxBuffer: 1 << 24, timeout: 120000 }).trim().split("\n").at(-1));
}
export function tryReadPng(bytes) { try { return { png: readPng(bytes) }; } catch (error) { return { error: error.message }; } }

export async function openVisualiseTab(page, tab) {
  for (const l of ["Visualise", tab]) { await page.getByRole("button", { name: l, exact: true }).first().click(); await page.waitForTimeout(900); }
}
export async function collapseAssistant(page) {
  const b = page.getByRole("button", { name: "Collapse live assistant" });
  if (await b.count()) { await b.first().click(); await page.waitForTimeout(500); }
}
