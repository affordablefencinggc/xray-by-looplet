// U-05 analysis (2026-11-09), probe 1: the accessibility scan in numbers. Reads the result files only (no browser): ../browser/a11y-scan-tip.json (normal colours, final version of the probe) and ../browser/a11y-scan-forced.json
// (forced colors, state groups only), and prints, per viewport and screen, the counts, then the DISTINCT findings behind the counts, so every number in the README can be re-derived.
//   run from the repository root:  node proof/growth/2026-11-09-u05-analysis-a11y/probe/summarise-a11y.mjs      writes summary.out.txt next to this file
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const read = (f) => JSON.parse(readFileSync(join(here, "..", "browser", f), "utf8"));
const tip = read("a11y-scan-tip.json"), forced = read("a11y-scan-forced.json");
const lines = [];
const say = (t = "") => { lines.push(t); console.log(t); };
const distinct = (items, key) => { const m = new Map(); for (const it of items) { const k = key(it); if (!m.has(k)) m.set(k, { ...it, count: 0 }); m.get(k).count += 1; } return [...m.values()]; };

say("U-05 probe 1: the accessibility scan on the integration tip b6683c9d2 (synthetic drawing open, default cream skin)");
say("Per screen: AX = interactive nodes in Chromium's accessibility tree; empty/symbol = those with no name or a symbol-only or one-character name; focus classes of the controls sampled (ua = Chrome's own ring, outline, shadow, pseudo = a ::before/::after bar, changeOnly) and none;");
say("hidden = wholly hidden when focused (5x5 grid, none hits); partly = partly covered; cut = outline cut by a clipping ancestor; ring<3 = indicator under 3:1; text = distinct texts under AA of the texts judged; fields = text fields with a border under 3:1 of those measured.");
for (const run of tip.runs) {
  say();
  say(`=== ${run.viewport}`);
  for (const s of run.screens) {
    const f = s.focus, n = s.names, t = s.textContrast, c = s.nonTextContrast;
    say(`${s.path.padEnd(34)} AX ${String(n.interactiveNodes).padStart(3)} empty ${n.emptyName} symbol ${n.symbolOrOneCharName} | focus ${String(f.sampled).padStart(3)}: ua ${f.uaRing} outline ${f.outline} shadow ${f.shadow} pseudo ${f.pseudoElement} changeOnly ${f.changeOnly} none ${f.none}; hidden ${f.whollyHiddenWhenFocused} partly ${f.partlyCoveredWhenFocused} cut ${f.outlineCutByClippingAncestor} ring<3 ${f.indicatorUnder3to1} | text ${t.failingDistinct} of ${t.judged} (min ${t.minRatio}, ${t.uncertainBackground} on a background image) | fields ${c.fieldsUnder3} of ${c.fields} (min ${c.fieldMin}) icons<3 ${c.iconsUnder3}`);
  }
}
const all = (pick) => tip.runs.flatMap((r) => r.screens.flatMap((s) => pick(s).map((x) => ({ ...x, viewport: r.viewport, screen: s.path }))));
say();
say("=== DISTINCT FINDINGS");
say();
say("Wholly hidden when focused (the control cannot be seen while it has focus):");
for (const x of distinct(all((s) => s.focus.whollyHiddenExamples), (x) => x.viewport + "|" + x.el + "|" + x.label + "|" + x.coveredBy)) say(`  ${x.viewport} ${x.el} "${x.label}" is under ${x.coveredBy} on ${x.count} screen(s)`);
say();
say("Text under AA (effective colour with the opacity of its ancestors against the composited background):");
for (const x of distinct(all((s) => s.textContrast.worst), (x) => x.el + "|" + x.text)) say(`  ${x.el} "${x.text}" ${x.size}px: ${x.ratio}:1 (needs ${x.need}); without the opacity ${x.ratioIgnoringOpacity}:1; opacity ${x.opacity}; on ${x.count} screen(s) incl. both sizes`);
say();
say("Text fields whose border is under 3:1 (WCAG 1.4.11), border colour and ratio, as measured on each screen (first examples):");
for (const x of distinct(all((s) => s.nonTextContrast.fieldExamples), (x) => x.border + "|" + x.ratio)) say(`  border ${x.border}, ${x.width}px: ${x.ratio}:1 (${x.count} example(s) listed)`);
say("  totals per screen (desktop): " + tip.runs[0].screens.map((s) => `${s.path}: ${s.nonTextContrast.fieldsUnder3}/${s.nonTextContrast.fields}`).join("; "));
say();
say("Focus indicator under 3:1, and outlines cut by a clipping ancestor:");
for (const x of distinct(all((s) => s.focus.lowExamples), (x) => x.el + "|" + x.label)) say(`  low: ${x.el} "${x.label}" ${x.kind} ${x.ratio}:1 on ${x.count} screen(s)`);
for (const x of distinct(all((s) => s.focus.clippedExamples), (x) => x.el + "|" + x.label + "|" + x.by)) say(`  cut: ${x.el} "${x.label}" by ${x.by} (reach ${x.reach}px) on ${x.count} screen(s)`);
say();
say("Icon-only buttons under 3:1 (NOT counted as a defect: the one hit, the assistant rail toggle, draws its chip with a ::before gradient the probe does not read; the grayscale capture shows a dark chip with a light icon):");
for (const x of distinct(all((s) => s.nonTextContrast.iconExamples), (x) => x.el + "|" + x.label)) say(`  ${x.el} "${x.label}" ${x.ratio}:1 (colour ${x.color} on ${x.backdrop})`);
say();
say("Label in name (WCAG 2.5.3), controls whose aria-label does not contain their visible text (select, input and textarea excluded: their innerText is the option list):");
for (const x of distinct(all((s) => s.labelInName.examples).filter((x) => x.el !== "select" && x.el !== "input" && x.el !== "textarea"), (x) => x.el + "|" + x.ariaLabel)) say(`  ${x.el} aria-label "${x.ariaLabel}" but visible "${x.visibleText.slice(0, 44)}" on ${x.count} screen(s)`);
say();
say("Repeated accessible names (4 or more times on a screen): " + (JSON.stringify(distinct(all((s) => s.names.repeatedNames), (x) => x.role + "|" + x.name).map((x) => x.name + " x" + x.count)) || "none"));
say();
say("Structure (per screen, desktop): lang, title, main landmarks, h1, headings, skipped heading levels, skip links");
for (const s of tip.runs[0].screens) { const t = s.structure; say(`  ${s.path.padEnd(34)} lang ${t.lang} title ${JSON.stringify(t.title)} main ${t.main} h1 ${t.h1} headings ${t.headings} skipped ${t.skippedLevels} skipLinks ${t.skipLinks.length}; navs ${JSON.stringify(t.nav)}`); }
say();
say("State groups (controls that show a current or pressed state: aria-current, aria-pressed, aria-selected, aria-checked), normal colours: groups per screen, colour-only, no visible difference");
for (const r of tip.runs) say(`  ${r.viewport}: ` + r.screens.map((s) => `${s.stateGroups.groups}/${s.stateGroups.colourOnly}/${s.stateGroups.noVisibleDifference}`).join(" ") + "   (the style-name heuristic: every group has some non-colour property that differs; it is NOT a pixel measurement: see ../../2026-11-09-u05-analysis-looks forced-cues for the pixels)");
say("  distinct groups: " + distinct(all((s) => s.stateGroups.all), (g) => g.group + "|" + g.items.join(",")).length);
writeFileSync(join(here, "summary.out.txt"), lines.join("\n").split("").map((c) => (c.charCodeAt(0) > 126 ? "?" : c)).join("") + "\n", "ascii");
void forced;
