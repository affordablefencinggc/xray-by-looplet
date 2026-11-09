// U-06 fixes (2026-11-08), look only: no click, no typing, no save. Which limit should the wrapped header row have? Candidates are tried by injecting a style tag on top of the code the dev server serves (no source file is edited),
// at six phone widths, and for each the page records: the header height, how many rows the four actions use, how much of each action is on the screen, and whether any action overlaps the header's collapse handle
// (button.top-row-toggle, in a 44 px column at the right of the header) or the other header items.
//   A  as committed:  flex 0 1 auto; max-width 100%                    (the limit is the header's own box, which leaves out the handle column)
//   B  the screen:    flex 0 0 auto; max-width calc(100vw - 20px)      (the limit is the screen less the header's side padding; the row may run under the handle column, as the tip's row does at 414)
//   T  the tip:       no override and the committed wrap switched off  (flex 0 0 auto; no wrap; no max-width), to compare with what the tip did
//   K  hint hidden:   A plus display: none on the Ctrl+K hint (kbd) inside the Commands button, which says nothing to a finger and costs 43 px of the row
// Usage: node header-variants-look.mjs <baseUrl> --tag=<name>      writes header-variants-look-<tag>.json next to this file and captures in ../runs/variants-<tag>/
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { chromium } from "playwright";

const here = import.meta.dirname;
const packageDir = dirname(here);
const argv = process.argv.slice(2);
const baseUrl = argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8127/";
const tag = argv.find((a) => a.startsWith("--tag="))?.slice(6) ?? "run";
const asciiJson = (value) => JSON.stringify(value, null, 2).split("").map((c) => (c.charCodeAt(0) > 126 ? String.fromCharCode(92) + "u" + c.charCodeAt(0).toString(16).padStart(4, "0") : c)).join("");
const widths = [[440, 956], [430, 932], [428, 926], [414, 896], [410, 896], [400, 860], [390, 844], [375, 812], [360, 740], [320, 568]];
const variants = {
  A: "",
  K: "@media (max-width: 760px) { .studio-header-actions kbd { display: none; } }",
  B: "@media (max-width: 760px) { .studio-header-actions { flex: 0 0 auto; max-width: calc(100vw - 20px); } }",
  T: "@media (max-width: 760px) { .studio-header-actions { flex: 0 0 auto; flex-wrap: nowrap; max-width: none; } .studio-header-actions > :not(:last-child) { display: inline-flex; } }",
};
const out = { schema: "xray.u06-fix.header-variants/v1", tag, baseUrl, startedAt: new Date().toISOString(), variants, rows: [], captures: [] };
const browser = await chromium.launch({ headless: true });
for (const [name, css] of Object.entries(variants)) {
  for (const [width, height] of widths) {
    const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
    const page = await context.newPage();
    await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120_000 });
    await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 });
    await page.waitForTimeout(1800);
    if (css) { await page.addStyleTag({ content: css }); await page.waitForTimeout(300); }
    const r = await page.evaluate(() => {
      const header = document.querySelector("header.studio-header");
      const actions = header.querySelector(".studio-header-actions");
      const toggle = header.closest(".adjustable-top-row")?.querySelector(".top-row-toggle");
      const box = (el) => { const b = el.getBoundingClientRect(); return { left: Math.round(b.left), right: Math.round(b.right), top: Math.round(b.top), bottom: Math.round(b.bottom), width: Math.round(b.width), height: Math.round(b.height) }; };
      const overlap = (a, b) => Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
      const items = [...actions.children].filter((el) => el.getBoundingClientRect().width > 0).map((el) => {
        const b = box(el);
        return { name: (el.getAttribute("aria-label") || el.textContent || "").trim().replace(/\s+/g, " ").slice(0, 20), ...b, visiblePercent: Math.round(Math.max(0, Math.min(b.right, innerWidth) - Math.max(b.left, 0)) / b.width * 100) };
      });
      const tb = toggle ? box(toggle) : null;
      const siblings = [...header.children].filter((el) => el !== actions && el.getBoundingClientRect().width > 0).map((el) => ({ el: el.className.toString().trim().split(/\s+/)[0] || el.tagName.toLowerCase(), ...box(el) }));
      return {
        headerHeight: Math.round(header.getBoundingClientRect().height), tops: [...new Set(items.map((i) => i.top))].length, items, toggle: tb,
        overlapWithToggle: tb ? items.filter((i) => overlap(i, tb) > 0).map((i) => i.name + " " + overlap(i, tb) + " px2") : [],
        overlapWithSiblings: siblings.flatMap((s) => items.filter((i) => overlap(i, s) > 0).map((i) => i.name + " x " + s.el + " " + overlap(i, s) + " px2")),
        logIn: items.find((i) => /log in/i.test(i.name))?.visiblePercent ?? null, actionsBox: box(actions),
      };
    });
    out.rows.push({ variant: name, viewport: width + "x" + height, ...r });
    const relative = `runs/variants-${tag}/${name}-${width}x${height}.png`;
    mkdirSync(dirname(join(packageDir, relative)), { recursive: true });
    await page.screenshot({ path: join(packageDir, relative), clip: { x: 0, y: 0, width, height: Math.min(height, 200) } });
    out.captures.push(relative);
    console.log(`${name} ${String(width).padStart(3)}x${String(height).padEnd(3)} header ${String(r.headerHeight).padStart(3)} px, ${r.tops} row(s); Log in ${String(r.logIn).padStart(3)}%; handle ${r.toggle ? r.toggle.left + ".." + r.toggle.right + " x " + r.toggle.top + ".." + r.toggle.bottom : "none"}; overlaps with the handle: ${r.overlapWithToggle.join(", ") || "none"}; with siblings: ${r.overlapWithSiblings.join(", ") || "none"}`);
    await context.close();
  }
}
await browser.close();
out.finishedAt = new Date().toISOString();
writeFileSync(join(here, `header-variants-look-${tag}.json`), asciiJson(out) + String.fromCharCode(10));
