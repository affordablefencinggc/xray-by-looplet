// U-05 fixes F2, F4, F1 (2026-11-10): the numbers behind the README, read from the result files only (no browser). Every table in the README can be re-derived from this output.
//   run from the repository root:  node proof/growth/2026-11-10-u05-fix/probe/summarise-fix.mjs      writes summary.out.txt next to this file
//   1 F1 geometry: the toggle against the launcher on the tip (geometry-before.json, taken on the unchanged tree) and on the fixed tree (geometry-final.json)
//   2 F1 reach: the controlled before/after of f1-reach.mjs (tip = the tip's style sheets served by route override, fixed = as served)
//   3 F4 before/after: byte and pixel comparison of the tip's and the fixed navigation sheet (f4-ab-final.json)
//   4 F4 pixel-cue table: the analysis run on the tip (2026-11-09) against the same script on the fixed tree
//   5 F2 and the rest of the accessibility scan: the analysis summary against the fix summary, line by line
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const here = import.meta.dirname;
const G = join(here, "..", "..");
const lines = [];
const say = (t = "") => { lines.push(t); console.log(t); };
const read = (p) => JSON.parse(readFileSync(p, "utf8"));
const need = (p) => { if (!existsSync(p)) { say("MISSING " + p); return null; } return read(p); };

say("== 1. F1 geometry: the diagnostics toggle against the Live assistant launcher (boxes in px; covered = area of the toggle under the launcher box)");
const gb = need(join(here, "geometry-before.json")), gf = need(join(here, "geometry-final.json"));
if (gb && gf) {
  for (const r of gb.results) {
    const a = gf.results.find((x) => x.viewport === r.viewport && x.screen === r.screen);
    const f = (g) => (g && g.toggle ? `toggle ${g.toggle.x},${g.toggle.y} ${g.toggle.w}x${g.toggle.h}, covered ${g.coveredArea}/${g.toggleArea}, element at its centre: ${g.topAtToggleCentre}` : "no toggle");
    say(`${r.viewport} | ${r.screen.padEnd(34)} | tip: ${f(r)} || fixed: ${f(a)}`);
  }
  const coveredTip = gb.results.filter((r) => r.coveredArea > 0).map((r) => r.viewport.split("-")[0] + " " + r.screen);
  const coveredFixed = gf.results.filter((r) => r.coveredArea > 0).map((r) => r.viewport.split("-")[0] + " " + r.screen);
  say(`screens with the toggle under the launcher: tip ${coveredTip.length} (${coveredTip.join("; ") || "none"}), fixed ${coveredFixed.length} (${coveredFixed.join("; ") || "none"})`);
}

say();
say("== 2. F1 reach (f1-reach.mjs): keyboard = a real Tab walk then Enter; pointer = mouse click at 1280x800, real touch tap at 834x1112. grid = how many of 25 points over the focused toggle hit it (the cited focus walk's test)");
const rt = need(join(here, "f1-reach-tip.json")), rf = need(join(here, "f1-reach-fixed.json"));
if (rt && rf) {
  const cell = (r) => { const k = r.keyboard, p = r.pointer; return `Tab ${k.found ? k.tabPresses : "not reached"}, grid ${k.found ? k.focused.gridHitsOf25 : "-"}/25, Enter ${r.stateAtRest}->${k.afterEnter ?? "-"} | ${p.kind}: top "${p.topAtPoint ?? "-"}", strip ${p.afterFirst ?? "-"}${p.assistantOpenedByThePress ? ", OPENED THE ASSISTANT" : ""}, then ${p.afterSecond ?? "-"} (opened-strip toggle grid ${p.openedToggle ? p.openedToggle.gridHitsOf25 + "/25" : "-"}${p.openedToggle && p.openedToggle.cover ? ", under " + p.openedToggle.cover.tag + " " + p.openedToggle.cover.label : ""})`; };
  for (const r of rt.results) {
    const a = rf.results.find((x) => x.viewport === r.viewport && x.screen === r.screen);
    say(`${r.viewport} | ${r.screen}`);
    say(`   tip:   ${cell(r)}`);
    say(`   fixed: ${a ? cell(a) : "missing"}`);
  }
  const hidden = (run) => run.results.filter((r) => r.viewport.startsWith("desktop") && r.keyboard.found && r.keyboard.focused.gridHitsOf25 === 0).map((r) => r.screen);
  say(`desktop screens where the focused toggle has 0 of 25 points visible: tip ${hidden(rt).length} (${hidden(rt).join("; ") || "none"}); fixed ${hidden(rf).length} (${hidden(rf).join("; ") || "none"})`);
  const closes = (run) => run.results.filter((r) => r.viewport.startsWith("tablet") && r.pointer.afterSecond === "true").map((r) => r.screen);
  say(`tablet screens where a touch tap could NOT close the opened strip: tip ${closes(rt).length} (${closes(rt).join("; ") || "none"}); fixed ${closes(rf).length} (${closes(rf).join("; ") || "none"})`);
  say(`served rewritten in the tip run: ${JSON.stringify(rt.served)}`);
}

say();
say("== 3. F4 before/after (f4-ab.mjs): the tip's workflowNavigation.css against the fixed one, element screenshots, same session");
const ab = need(join(here, "f4-ab-final.json"));
if (ab) {
  for (const r of ab.results) say(`${r.mode.padEnd(13)} ${r.viewport} | ${r.element.padEnd(18)} | bytes ${r.byteIdentical ? "IDENTICAL" : "differ"} | differing pixels ${r.pixels.sameSize ? r.pixels.differingPixels : "(sizes differ)"}${r.pixels.bounds ? " within " + r.pixels.bounds.join(",") + " of " + r.pixels.size.join("x") : ""} | boxes of the buttons ${r.layoutIdentical ? "identical" : "DIFFER"}`);
  const normal = ab.results.filter((r) => r.mode === "normal"), forced = ab.results.filter((r) => r.mode === "forced-colors");
  say(`normal colours: ${normal.filter((r) => r.byteIdentical).length} of ${normal.length} byte-identical, ${normal.filter((r) => r.pixels.sameSize && r.pixels.differingPixels === 0).length} of ${normal.length} with 0 differing pixels, ${normal.filter((r) => r.layoutIdentical).length} of ${normal.length} with identical button boxes`);
  say(`forced colors: ${forced.filter((r) => !r.byteIdentical).length} of ${forced.length} differ (the frame), ${forced.filter((r) => r.layoutIdentical).length} of ${forced.length} with identical button boxes`);
  say(`page state: ${JSON.stringify(ab.served)}`);
}

say();
say("== 4. F4 pixel-cue table (forced-cues.mjs): largest channel difference of the current control against an inactive sibling, bottom/top/left/right/corner; a value over 12 is a visible cue");
const ct = need(join(G, "2026-11-09-u05-analysis-looks", "browser", "forced-cues-tip.json")), cf = need(join(G, "2026-11-10-u05-fix-looks", "browser", "forced-cues-fixed.json"));
if (ct && cf) {
  const f = (r) => (r && r.edgeAndCornerDifference ? ["bottom", "top", "left", "right", "corner"].map((k) => r.edgeAndCornerDifference[k]).join(", ") : r && r.skipped ? "skipped" : "missing");
  for (const r of cf.results) {
    const t = ct.results.find((x) => x.mode === r.mode && x.viewport === r.viewport && x.group === r.group);
    say(`${r.mode.padEnd(13)} ${r.viewport} | ${r.group.padEnd(36)} | tip: ${f(t).padEnd(22)} | fixed: ${f(r)}`);
  }
  const same = cf.results.filter((r) => r.mode === "normal").every((r) => { const t = ct.results.find((x) => x.mode === r.mode && x.viewport === r.viewport && x.group === r.group); return t && JSON.stringify(t.edgeAndCornerDifference) === JSON.stringify(r.edgeAndCornerDifference); });
  say(`normal-colour rows identical between the tip run and the fixed run: ${same}`);
  const target = ["main workflow tabs (current: Takeoff)", "Takeoff sub-tabs (current: Measure)", "Settings skin (Cream, Charcoal)"];
  for (const r of cf.results.filter((x) => x.mode === "forced-colors" && target.some((t) => x.group.startsWith(t.split(" (")[0])) && x.edgeAndCornerDifference)) {
    const min = Math.min(...Object.values(r.edgeAndCornerDifference));
    say(`forced ${r.viewport} | ${r.group}: smallest of the five values ${min} -> ${min > 12 ? "a cue on every edge and the corner" : "NOT a cue on every edge"}`);
  }
}

say();
say("== 5. accessibility scan: the analysis summary (tip, 2026-11-09) against the fix summary, line by line (lines only in one of them)");
const sa = join(G, "2026-11-09-u05-analysis-a11y", "probe", "summary.out.txt"), sb = join(G, "2026-11-10-u05-fix-a11y", "probe", "summary.out.txt");
if (existsSync(sa) && existsSync(sb)) {
  const A = readFileSync(sa, "utf8").split(/\r?\n/), B = readFileSync(sb, "utf8").split(/\r?\n/);
  const setA = new Set(A), setB = new Set(B);
  const onlyA = A.filter((l) => !setB.has(l)), onlyB = B.filter((l) => !setA.has(l));
  say(`lines in the analysis summary: ${A.length}, in the fix summary: ${B.length}; only in the analysis (before): ${onlyA.length}; only in the fix (after): ${onlyB.length}`);
  for (const l of onlyA) say("   before only: " + l.slice(0, 260));
  for (const l of onlyB) say("   after only:  " + l.slice(0, 260));
} else say("MISSING a summary file (" + sa + " or " + sb + ")");
writeFileSync(join(here, "summary.out.txt"), lines.join("\n") + "\n", "ascii");
