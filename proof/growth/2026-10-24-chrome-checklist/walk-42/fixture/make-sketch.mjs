// Walk 42 fixture: a plain synthetic sketch of a rectangular back yard (14.0 m x 12.0 m) with a pool fence on three sides (12.0 + 14.0 + 12.0 = 38.0 m)
// and the house on the fourth, drawn at 1:100 on A4 landscape with the dimensions printed. Two 1.0 m gates (gate 1 self-closing) and an existing corner
// post are marked. Synthetic only: no real site, address or customer. Usage: node make-sketch.mjs <out.pdf>
import { chromium } from "playwright";

const out = process.argv[2] ?? "Synthetic-Backyard-Fence-Sketch.pdf";
// Yard origin (back-left corner) at x=40 mm, y=52 mm on the page; 1 m = 10 mm at 1:100.
const X0 = 40, Y0 = 52, W = 140, D = 120;
const html = `<!doctype html><html><head><meta charset="utf-8"><style>
  @page { size: A4 landscape; margin: 0; } html, body { margin: 0; font-family: Arial, sans-serif; width: 297mm; height: 210mm; overflow: hidden; }
  svg { display: block; width: 297mm; height: 210mm; } text { font-size: 3.6px; fill: #111; } .small { font-size: 2.8px; }
</style></head><body>
<svg viewBox="0 0 297 210" xmlns="http://www.w3.org/2000/svg">
  <text x="20" y="14" style="font-size:5px">Synthetic back yard - pool fence sketch</text>
  <text x="20" y="20" class="small">Synthetic test fixture, not a real site. Drawn at 1:100 on A4. Fence 1.2 m high, posts at 2.4 m maximum spacing.</text>
  <!-- house along the front (bottom) side -->
  <rect x="${X0}" y="${Y0 + D}" width="${W}" height="18" fill="none" stroke="#111" stroke-width="0.35"/>
  <text x="${X0 + W / 2 - 8}" y="${Y0 + D + 11}">HOUSE</text>
  <!-- fence: left side, back side, right side, with gaps for the gates -->
  <line x1="${X0}" y1="${Y0 + D}" x2="${X0}" y2="${Y0}" stroke="#111" stroke-width="0.9"/>
  <line x1="${X0}" y1="${Y0}" x2="${X0 + 60}" y2="${Y0}" stroke="#111" stroke-width="0.9"/>
  <line x1="${X0 + 70}" y1="${Y0}" x2="${X0 + W}" y2="${Y0}" stroke="#111" stroke-width="0.9"/>
  <line x1="${X0 + W}" y1="${Y0}" x2="${X0 + W}" y2="${Y0 + 70}" stroke="#111" stroke-width="0.9"/>
  <line x1="${X0 + W}" y1="${Y0 + 80}" x2="${X0 + W}" y2="${Y0 + D}" stroke="#111" stroke-width="0.9"/>
  <!-- gates as swing arcs -->
  <path d="M ${X0 + 60} ${Y0} A 10 10 0 0 1 ${X0 + 70} ${Y0 + 10}" fill="none" stroke="#111" stroke-width="0.3"/>
  <text x="${X0 + 52}" y="${Y0 - 4}" class="small">Gate 1: 1.0 m, self-closing</text>
  <path d="M ${X0 + W} ${Y0 + 70} A 10 10 0 0 0 ${X0 + W - 10} ${Y0 + 80}" fill="none" stroke="#111" stroke-width="0.3"/>
  <text x="${X0 + W + 3}" y="${Y0 + 76}" class="small">Gate 2: 1.0 m</text>
  <!-- existing corner post -->
  <circle cx="${X0}" cy="${Y0}" r="1.6" fill="#111"/>
  <text x="${X0 - 30}" y="${Y0 - 4}" class="small">Existing corner post</text>
  <!-- dimensions -->
  <line x1="${X0}" y1="${Y0 - 12}" x2="${X0 + W}" y2="${Y0 - 12}" stroke="#111" stroke-width="0.2"/>
  <text x="${X0 + W / 2 - 6}" y="${Y0 - 14}">14.0 m</text>
  <line x1="${X0 - 12}" y1="${Y0}" x2="${X0 - 12}" y2="${Y0 + D}" stroke="#111" stroke-width="0.2"/>
  <text x="${X0 - 26}" y="${Y0 + D / 2}">12.0 m</text>
  <line x1="${X0 + W + 30}" y1="${Y0}" x2="${X0 + W + 30}" y2="${Y0 + D}" stroke="#111" stroke-width="0.2"/>
  <text x="${X0 + W + 32}" y="${Y0 + D / 2 + 10}">12.0 m</text>
  <text x="${X0 + 10}" y="${Y0 + D / 2}">BACK YARD (pool area)</text>
  <text x="200" y="200" class="small">SCALE 1:100 at A4. Fence total 12.0 + 14.0 + 12.0 = 38.0 m.</text>
</svg></body></html>`;
const browser = await chromium.launch({ headless: true });
try { const page = await browser.newPage(); await page.setContent(html); await page.pdf({ path: out, width: "297mm", height: "210mm", printBackground: true, pageRanges: "1" }); console.log("wrote", out); }
finally { await browser.close(); }
