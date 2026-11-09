// U-06 fixes (2026-11-08), probe 1: one table from the result files of the collecting journey run BEFORE the fix (2026-11-08-u06-fix-red, on the tip 79c416509) and AFTER it (2026-11-08-u06-fix-green, on the fix commit),
// the same file in both folders (cmp), the same real taps, the same viewports. For each viewport: how many of the 15 journey steps worked, and per screen the HARD-CLIPPED controls (cut off and no scroller reaches them), the
// clipped controls a person can swipe to, the targets under 24 px (the cited rule) and the controls covered at their centre. Then a before/after line per viewport. Reads only the files; no browser.
//
//   run from the repository root:  node proof/growth/2026-11-08-u06-fix/probe/summarise-fix.mjs      writes matrix.out.txt next to this file
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const lines = [];
const say = (t = "") => { lines.push(t); console.log(t); };
const phases = ["red", "green", "e"]; // red: the tip; green: the fix of (a) and (c); e: the fix with (e) added (2026-11-09-u06-fix-e)
const summary = {};
for (const phase of phases) {
  const folder = phase === "e" ? "2026-11-09-u06-fix-e" : `2026-11-08-u06-fix-${phase}`;
  const dir = join(here, "..", "..", folder, "browser");
  const files = readdirSync(dir).filter((f) => new RegExp(`^u06-collect-${phase}-.*\\.json$`).test(f)).sort();
  say(`=== ${phase.toUpperCase()}: ${files.length} result file(s) in ${folder}/browser`);
  for (const file of files) {
    const j = JSON.parse(readFileSync(join(dir, file), "utf8"));
    say(`  ${file}: ${j.result} at commit ${String(j.source?.commit).slice(0, 9)}; uncommitted changes to the fix files: ${JSON.stringify(j.source?.changes ?? "")}`);
    for (const c of j.checks) {
      const failed = c.steps.filter((s) => !s.ok);
      const scan = j.scan.find((s) => s.viewport === c.viewport);
      let hard = 0, swipe = 0, small = 0, covered = 0, clean = 0;
      say();
      say(`${c.viewport} (${c.inputMode}): steps ${c.steps.length - failed.length} of ${c.steps.length}${failed.length ? "; failed: " + failed.map((s) => s.name).join(", ") : ""}`);
      for (const r of scan.screens) {
        const h = (r.clippedReach ?? []).filter((x) => x.includes("HARD-CLIPPED"));
        const s = (r.clippedReach ?? []).filter((x) => x.includes("-> swipe") || x.includes("page scroll"));
        hard += h.length; swipe += s.length; small += (r.small ?? []).length; covered += r.cover ? r.cover.coveredCount : 0;
        if (!(r.clipped ?? []).length && !(r.small ?? []).length && r.overflow <= 0) clean += 1;
        say(`  ${r.path.padEnd(36)} scrollW-innerW ${String(r.overflow).padStart(2)} | clipped ${String((r.clipped ?? []).length).padStart(2)} (swipe ${s.length}, HARD ${h.length}) | <24px ${String((r.small ?? []).length).padStart(2)} | covered ${r.cover ? r.cover.coveredCount : "-"}`);
        for (const x of h) say(`      HARD  ${x}`);
        for (const x of r.small ?? []) say(`      <24   ${x}`);
      }
      (summary[c.viewport] ??= {})[phase] = { steps: `${c.steps.length - failed.length}/${c.steps.length}`, hard, swipe, small, covered, clean, screens: scan.screens.length };
    }
  }
  say();
}
say("=== BEFORE (red, tip 79c416509), AFTER (a) and (c) (green) and AFTER (a), (c) and (e) (e) per viewport, totals over the nine scanned screens");
say("viewport".padEnd(20) + "phase".padEnd(7) + "steps".padEnd(8) + "HARD-clipped".padEnd(14) + "swipeable".padEnd(11) + "<24px".padEnd(8) + "covered".padEnd(9) + "screens clean by the cited rule");
for (const [viewport, byPhase] of Object.entries(summary)) {
  for (const phase of phases) {
    const x = byPhase[phase];
    if (x) say(viewport.padEnd(20) + phase.padEnd(7) + x.steps.padEnd(8) + String(x.hard).padEnd(14) + String(x.swipe).padEnd(11) + String(x.small).padEnd(8) + String(x.covered).padEnd(9) + `${x.clean} of ${x.screens}`);
  }
}
writeFileSync(join(here, "matrix.out.txt"), lines.join("\n").split("").map((c) => (c.charCodeAt(0) > 126 ? "?" : c)).join("") + "\n", "ascii");
