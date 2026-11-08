// N-01 fix (2026-11-08), probe: the advance of every printable ASCII character in Arial Bold and Arial Regular at 1000 px, measured in headless Chromium with the font rule the diagram's SVG style uses
// (font-family Arial,sans-serif; the node label rule is font-weight 700), compared with the Helvetica-Bold and Helvetica AFM advances (1/1000 em) the diagram code carries. Arial is metric-compatible with Helvetica,
// so each character should agree within a unit or two; a larger difference means a wrong number in a table.
//
//   run from the repository root: node proof/growth/2026-11-08-n01-fix-labels/probe/bold-advances.mjs [--write]      prints the table; with --write also writes bold-advances.out.txt next to this file
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const here = dirname(fileURLToPath(import.meta.url));
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage();
await page.setContent("<!doctype html><body></body>");
const chars = Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i));
const measured = await page.evaluate((list) => {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  document.body.appendChild(svg);
  const out = {};
  for (const weight of ["400", "700"]) {
    out[weight] = {};
    for (const ch of list) {
      const t = document.createElementNS(ns, "text");
      t.setAttribute("font-family", "Arial,sans-serif");
      t.setAttribute("font-size", "1000");
      t.setAttribute("font-weight", weight);
      t.style.whiteSpace = "pre";
      t.textContent = ch;
      svg.appendChild(t);
      out[weight][ch] = t.getComputedTextLength();
      svg.removeChild(t);
    }
  }
  return out;
}, chars);
await browser.close();
const lines = [];
const say = (t = "") => { lines.push(t); console.log(t); };
say("Arial advance per printable ASCII character at 1000 px (headless Chromium), regular 400 and bold 700");
say(chars.map((ch) => `${JSON.stringify(ch)}: ${Math.round(measured["400"][ch])}/${Math.round(measured["700"][ch])}`).join("  "));
const table = (weight) => `{ ${chars.map((ch) => `${JSON.stringify(ch)}: ${Math.round(measured[weight][ch])}`).join(", ")} }`;
say("");
say("bold table (700): " + table("700"));
say("");
say("regular array (400), code 32 to 126 in order: [" + chars.map((ch) => Math.round(measured["400"][ch])).join(", ") + "]");
say("bold array (700), code 32 to 126 in order: [" + chars.map((ch) => Math.round(measured["700"][ch])).join(", ") + "]");
if (process.argv.includes("--write")) writeFileSync(join(here, "bold-advances.out.txt"), lines.join("\n").replace(/[^\x00-\x7e\n]/g, "?") + "\n", "ascii");
