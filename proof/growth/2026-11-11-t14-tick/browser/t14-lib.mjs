// Helpers for the T-14 journeys. Everything here is a real pointer or key event on the page, or a read of what the page drew or stored.
import { createHash } from "node:crypto";

export const sha256 = (text) => createHash("sha256").update(text).digest("hex");

/** Open Takeoff > Measure and wait for the Takeoff items section. */
export async function openMeasure(page) {
  await page.getByRole("button", { name: "Takeoff", exact: true }).first().click(); await page.waitForTimeout(800);
  await page.getByRole("button", { name: "Measure", exact: true }).first().click().catch(() => {}); await page.waitForTimeout(1500);
  await page.locator('section[aria-label="Takeoff items"]').waitFor({ timeout: 60000 });
}

/**
 * Read what the plan canvas DREW (not what the store says): horizontal runs as rows of the stroke colour 28,110,164. Returns the canvas rect on the page
 * and, per row, the pixel extent. The caller maps document units to the screen from two known runs.
 */
export async function drawnRuns(page) {
  return page.evaluate(() => {
    const c = document.querySelector('canvas[aria-label="Plan drawing canvas"]'); const ctx = c.getContext("2d"); const r = c.getBoundingClientRect();
    const w = c.width, h = c.height, data = ctx.getImageData(0, 0, w, h).data, rows = [];
    for (let y = 0; y < h; y += 1) {
      let min = -1, max = -1, n = 0;
      for (let x = 0; x < w; x += 1) { const k = (y * w + x) * 4; if (data[k] === 28 && data[k + 1] === 110 && data[k + 2] === 164 && data[k + 3] > 200) { if (min < 0) min = x; max = x; n += 1; } }
      if (n >= 30) rows.push({ y, min, max, n });
    }
    // Merge neighbouring rows into one line each.
    const lines = [];
    for (const row of rows) { const last = lines.at(-1); if (last && row.y - last.y1 <= 2) { last.y1 = row.y; last.min = Math.min(last.min, row.min); last.max = Math.max(last.max, row.max); } else lines.push({ y0: row.y, y1: row.y, min: row.min, max: row.max }); }
    return { rect: { x: r.x, y: r.y, width: r.width, height: r.height }, scale: w / r.width, lines: lines.map((l) => ({ y: (l.y0 + l.y1) / 2, min: l.min, max: l.max })) };
  });
}

/** Scroll the canvas to the middle of the page scroller so a click lands on it, clear of the sticky bars. */
export async function centrePlan(page) {
  await page.locator('canvas[aria-label="Plan drawing canvas"]').evaluate((el) => { el.scrollIntoView({ block: "center" }); });
  await page.waitForTimeout(400);
}

/** Document coordinates to screen, from the two seeded runs: A (100..500 at y 120) and B (100..420 at y 280). */
export async function planMap(page) {
  await centrePlan(page);
  const drawn = await drawnRuns(page);
  if (drawn.lines.length < 2) throw Error(`expected the two seeded runs drawn on the plan canvas, found ${drawn.lines.length} lines`);
  const [a, b] = drawn.lines.sort((p, q) => p.y - q.y);
  const px = (a.max - a.min) / 400, py = (b.y - a.y) / 160;
  const rel = (docX, docY) => ({ x: a.min + (docX - 100) * px, y: a.y + (docY - 120) * py });
  return { rect: drawn.rect, rel, at: (docX, docY) => ({ x: drawn.rect.x + rel(docX, docY).x, y: drawn.rect.y + rel(docX, docY).y }), pxPerUnit: px, lines: drawn.lines };
}

/** The job as the app stored it: raw localStorage text of the project's job record, parsed here (not by the app). */
export async function storedJob(page, projectId) {
  const raw = await page.evaluate(async (id) => {
    const keys = Object.keys(localStorage).filter((k) => k.includes(id));
    return keys.map((k) => ({ key: k, text: localStorage.getItem(k) }));
  }, projectId);
  return raw;
}

/** Choose a value in a native select with the keyboard, as a person would. */
export async function chooseByKeyboard(locator, wanted) {
  const values = await locator.evaluate((el) => [...el.options].filter((o) => !o.disabled).map((o) => o.value));
  if (!values.includes(wanted)) throw Error(`option ${wanted} not offered: ${values.join(",")}`);
  await locator.scrollIntoViewIfNeeded(); await locator.focus();
  for (let i = 0; i < values.length + 1 && (await locator.inputValue()) !== wanted; i++) await locator.press(values.indexOf(wanted) > values.indexOf(await locator.inputValue()) ? "ArrowDown" : "ArrowUp");
  await locator.press("Enter");
  await locator.evaluate((el) => el.blur());
}
export const valueOf = (select, text) => select.evaluate((el, t) => [...el.options].find((o) => o.text.replace(/\s+/g, " ").trim() === t)?.value ?? "", text);
export async function typeText(locator, value) { await locator.scrollIntoViewIfNeeded(); await locator.click(); await locator.press("Control+A"); await locator.pressSequentially(String(value), { delay: 1 }); }

/**
 * Scroll a locator to the middle of the viewport (window or its nearest scroller) and prove it is really visible there: the element at its centre point
 * must be the element or inside it. A capture of something a sticky bar covers would be worthless, so this throws instead.
 */
export async function centreOn(page, locator, fraction = 0.5) {
  let covered = true;
  for (const f of [fraction, 0.6, 0.45, 0.7, 0.35]) {
    await locator.first().evaluate((el, fr) => {
      el.scrollIntoView({ block: "center" });
      let scroller = el.parentElement;
      while (scroller && !(scroller.scrollHeight > scroller.clientHeight && /auto|scroll/.test(getComputedStyle(scroller).overflowY))) scroller = scroller.parentElement;
      const r = el.getBoundingClientRect(), want = window.innerHeight * fr, delta = r.top + Math.min(r.height, 140) / 2 - want;
      if (scroller) scroller.scrollTop += delta; else window.scrollBy(0, delta);
    }, f);
    await page.waitForTimeout(250);
    covered = await locator.first().evaluate((el) => {
      // The part of the element that is on screen: its rectangle cut down by the window and by every scrolling ancestor. Probe its middle.
      let box = el.getBoundingClientRect(); let left = box.left, right = box.right, top = box.top, bottom = box.bottom;
      for (let p = el.parentElement; p; p = p.parentElement) {
        const st = getComputedStyle(p);
        if (/auto|scroll|hidden/.test(st.overflowX + st.overflowY)) { const r = p.getBoundingClientRect(); left = Math.max(left, r.left); right = Math.min(right, r.right); top = Math.max(top, r.top); bottom = Math.min(bottom, r.bottom); }
      }
      left = Math.max(left, 0); top = Math.max(top, 0); right = Math.min(right, window.innerWidth); bottom = Math.min(bottom, window.innerHeight);
      if (right - left < 4 || bottom - top < 4) return true;
      const x = (left + right) / 2, y = (top + bottom) / 2, hit = document.elementFromPoint(x, y);
      return !(hit && (el === hit || el.contains(hit) || hit.contains(el)));
    });
    if (!covered) return;
  }
  throw Error("the element to capture is covered by something else at its centre");
}

/** Click the plan at a document point (optionally with Control held): the canvas is scrolled to the middle first and its rectangle read again, so the click lands where the point is drawn now. */
export async function clickPlan(page, map, docX, docY, { control = false } = {}) {
  await centrePlan(page);
  const rect = await page.locator('canvas[aria-label="Plan drawing canvas"]').evaluate((el) => { const r = el.getBoundingClientRect(); return { x: r.x, y: r.y }; });
  const p = map.rel(docX, docY);
  await page.mouse.move(rect.x + p.x, rect.y + p.y); await page.waitForTimeout(120);
  if (control) await page.keyboard.down("Control");
  await page.mouse.click(rect.x + p.x, rect.y + p.y);
  if (control) await page.keyboard.up("Control");
  await page.waitForTimeout(500);
}
