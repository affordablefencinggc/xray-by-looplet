// Narrow-width follow-up (2026-11-10): the numbers behind the README, read from the result files only (no browser).
//   run from the repository root:  node proof/growth/2026-11-10-narrow-strip-fix/probe/summarise-narrow.mjs      writes summary.out.txt next to this file
//   1 real touch, tip against fix (strip-touch-tip.json, strip-touch-fixed.json)   2 the strip's buttons against the launcher across widths (strip-widths-before.json, strip-widths-final.json)
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
const here = import.meta.dirname;
const read = (f) => JSON.parse(readFileSync(join(here, f), "utf8"));
const lines = []; const say = (t = "") => { lines.push(t); console.log(t); };
const tip = read("strip-touch-tip.json"), fixed = read("strip-touch-fixed.json");
say("== 1. Real touch (page.touchscreen.tap, no scrolling). closed = the closed toggle at rest: in the viewport?, points of 25 that hit it. open = did a tap on it open the strip. opened = the opened toggle: points of 25, element at its centre. close = did a tap on it close the strip (the strip's state after).");
const cell = (r) => `closed ${r.closed.inViewport ? "in view" : "OUTSIDE the viewport"} ${r.closed.gridHitsOf25}/25 | open: ${r.tapOpen.attempted ? "tap -> " + (r.tapOpen.stripNow === "true" ? "opened" : "did NOT open") : "tap not possible"} | opened (by ${r.openedBy.slice(0, 6)}): ${r.opened.gridHitsOf25}/25, top "${r.opened.topAtCentre}", strip bottom ${r.opened.stripBottom}/${r.opened.viewportHeight} | close: ${r.tapClose.attempted ? "tap -> " + (r.tapClose.stripNow === "false" ? "closed" : "STILL OPEN") : "tap not possible"}`;
for (const r of tip.results) { const f = fixed.results.find((x) => x.viewport === r.viewport && x.screen === r.screen); say(`${r.viewport} | ${r.screen}`); say("   tip:   " + cell(r)); say("   fixed: " + cell(f)); }
const works = (run) => run.results.filter((r) => r.closed.inViewport && r.closed.gridHitsOf25 === 25 && r.tapOpen.attempted && r.tapOpen.stripNow === "true" && r.opened.gridHitsOf25 === 25 && r.tapClose.attempted && r.tapClose.stripNow === "false").map((r) => r.viewport.split("-")[0] + " " + r.screen);
const total = tip.results.length;
say(`screens where a tap opens AND a tap closes the strip with the toggle fully visible both times: tip ${works(tip).length} of ${total}; fixed ${works(fixed).length} of ${total}`);
say("not working in the fixed run: " + (fixed.results.filter((r) => !works({ results: [r] }).length).map((r) => r.viewport.split("-")[0] + " " + r.screen).join("; ") || "none"));
say(`tip served with the three new blocks cut out: ${JSON.stringify(tip.served)}`);
say();
say("== 2. The closed strip's two buttons against the closed launcher, Drawings, by viewport width (px; under = area of the toggle under the launcher, px2; grid = points of 25 that hit the toggle)");
const before = read("strip-widths-before.json"), final = read("strip-widths-final.json");
for (const b of before.results) { const a = final.results.find((x) => x.width === b.width); say(`${String(b.width).padStart(4)} px | before: toggle ${b.toggle.w} wide, bar room ${b.barContentWidth} for ${b.buttonsWidth}, under the launcher ${b.toggleUnderLauncher} px2, grid ${b.toggleGridOf25}/25 | after: toggle ${a.toggle.w} wide, report ${a.report.w} wide (text cut ${a.reportTextCut}), bar room ${a.barContentWidth} for ${a.buttonsWidth}, under ${a.toggleUnderLauncher} px2, grid ${a.toggleGridOf25}/25`); }
const bad = final.results.filter((r) => r.toggleUnderLauncher > 0 || r.toggleGridOf25 < 25 || r.reportGridOf25 < 25);
say(`widths with the toggle under the launcher or under 25 of 25 after the change: ${bad.length ? bad.map((r) => r.width).join(", ") : "none"}; before: ${before.results.filter((r) => r.toggleUnderLauncher > 0).map((r) => r.width).join(", ")}`);
writeFileSync(join(here, "summary.out.txt"), lines.join("\n") + "\n", "ascii");
