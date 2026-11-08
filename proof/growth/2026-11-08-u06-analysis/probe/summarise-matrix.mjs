// U-06 analysis (2026-11-08), probe 1: one table from the result files of the collecting journey (2026-11-08-u06-analysis-taps/browser/u06-collect-*.json): per viewport and input, how many journey steps worked, and
// per screen the clipped controls (split into the ones a person can swipe to and the HARD-CLIPPED ones nothing can scroll to), the targets under 24 px (the cited rule) and under 44 px (information), the controls
// whose centre is covered by another element, and the page overflow measure (document.scrollWidth minus innerWidth). Reads only the files; no browser.
//
//   run from the repository root:  node proof/growth/2026-11-08-u06-analysis/probe/summarise-matrix.mjs      writes matrix.out.txt next to this file
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const dir = join(here, "..", "..", "2026-11-08-u06-analysis-taps", "browser");
const lines = [];
const say = (t = "") => { lines.push(t); console.log(t); };
const order = ["mouse-desktop-tablet", "tap-desktop-tablet", "tap-phones-414-360", "tap-phone-390", "tap-phone-320"];
const files = readdirSync(dir).filter((f) => /^u06-collect-.*\.json$/.test(f)).sort((a, b) => order.findIndex((o) => a.includes(o + ".")) - order.findIndex((o) => b.includes(o + ".")));
say("U-06 probe 1: the collecting journey on the tip, one block per viewport and input (steps = the 15 steps of the cited journey; scan = the cited scan plus reach and cover)");
for (const file of files) {
  const j = JSON.parse(readFileSync(join(dir, file), "utf8"));
  for (const c of j.checks) {
    const failed = c.steps.filter((s) => !s.ok);
    say();
    say(`${c.viewport} (${c.inputMode}): steps ${c.steps.length - failed.length} of ${c.steps.length}${failed.length ? "; failed: " + failed.map((s) => s.name).join(", ") : ""}  [${file}]`);
    const scan = j.scan.find((s) => s.viewport === c.viewport);
    for (const r of scan.screens) {
      const hard = (r.clippedReach ?? []).filter((x) => x.includes("HARD-CLIPPED"));
      const swipe = (r.clippedReach ?? []).filter((x) => x.includes("-> swipe") || x.includes("page scroll"));
      say(`  ${r.path.padEnd(36)} scrollW-innerW ${String(r.overflow).padStart(2)} | clipped ${String((r.clipped ?? []).length).padStart(2)} (swipe ${swipe.length}, HARD ${hard.length}) | <24px ${String((r.small ?? []).length).padStart(2)} | <44px ${String(r.small44Count ?? 0).padStart(3)} | covered ${r.cover ? r.cover.coveredCount : "-"}`);
      for (const x of hard) say(`      HARD  ${x}`);
      for (const x of r.small ?? []) say(`      <24   ${x}`);
    }
  }
}
writeFileSync(join(here, "matrix.out.txt"), lines.join("\n").split("").map((c) => (c.charCodeAt(0) > 126 ? "?" : c)).join("") + "\n", "ascii");
