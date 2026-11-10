// F12 fix (2026-11-10): the verdict of the size matrix. Reads the result file of a run on the fix tree (or of a deliberately broken variant) and the result file of the same state with the sheet cut out (the tip's behaviour), and checks, per window size:
//   inside the rule (portrait, at least 761 px wide, at most 1155 px tall):
//     E1 uncalibrated: all eight toolbar buttons fully reachable (25 of 25 points) and the plan at least 200 px tall; E2 (information) whether the tip was already clear there
//     E3 calibrated: the same two conditions, and the plan height change is reported
//     E5 where the window is a touch window, a real tap on Zoom in and on Snap works and is undone
//   outside the rule: E4 every measurement identical to the tip's (toolbar, preview, strip, the eight boxes and their grids): "exactly as on the tip"
// Usage: node compare-f12.mjs --fix=<json> --tip=<json> [--expect-red]     prints a table; exit 1 if anything the fix must satisfy fails (with --expect-red: exit 1 if NOTHING fails, for the deliberate breaks)
import { readFileSync } from "node:fs";
import { join } from "node:path";
const here = import.meta.dirname;
const argv = process.argv.slice(2);
const arg = (k) => argv.find((a) => a.startsWith("--" + k + "="))?.slice(k.length + 3);
const expectRed = argv.includes("--expect-red");
const load = (f) => JSON.parse(readFileSync(join(here, f), "utf8"));
const fix = load(arg("fix")), tip = load(arg("tip"));
if (fix.refused || tip.refused) { console.log("REFUSED run file: " + (fix.refused || tip.refused)); process.exit(2); }
const calibrated = Boolean(fix.runs[0]?.calibrated);
const inside = (W, H) => H >= W && W >= 761 && H <= 1155;
const reach = (r) => r.toolbars[0] ? r.toolbars[0].buttons.filter((b) => b.gridOf25 === 25).length : 0;
const total = (r) => r.toolbars[0] ? r.toolbars[0].buttons.length : 0;
const plan = (r) => r.toolbars[0]?.positionedParent?.box?.[3] ?? null;
const sig = (r) => JSON.stringify({ toolbars: r.toolbars.map((t) => ({ box: t.box, parent: t.positionedParent?.box, buttons: t.buttons.map((b) => [b.box, b.gridOf25, b.gridInViewport]) })), strip: r.strip?.box, launcher: r.launcher?.box });
const failures = [];
const lines = [];
for (const f of fix.runs) {
  const t = tip.runs.find((x) => x.size === f.size);
  if (!t) continue;
  const [W, H] = f.size.split("x").map(Number);
  const inn = inside(W, H);
  const tag = inn ? "INSIDE " : "outside";
  let verdict = "";
  if (inn) {
    const okReach = reach(f) === total(f) && total(f) === 8, okPlan = plan(f) >= 200;
    const tipWas = reach(t) === 8 ? "already clear on the tip" : `tip ${reach(t)} of ${total(t)}${t.toolbars[0]?.buttons.every((b) => b.gridInViewport === 0) ? " (below the fold)" : " (covered)"}`;
    verdict = `${okReach ? "reach 8 of 8" : "REACH " + reach(f) + " of " + total(f) + " (E" + (calibrated ? 3 : 1) + " FAILS)"}; plan ${plan(t)} -> ${plan(f)} px${okPlan ? "" : " (UNDER 200: FAILS)"}; ${tipWas}`;
    if (!okReach) failures.push(`${f.size} E${calibrated ? 3 : 1} reach ${reach(f)} of ${total(f)}`);
    if (!okPlan) failures.push(`${f.size} plan ${plan(f)} px under 200`);
    if (f.touch && f.tapResult) {
      const z = f.tapResult.zoomIn, s = f.tapResult.snap;
      const okTap = Boolean(z?.worked && s?.worked && f.tapResult.restored);
      verdict += `; real taps: zoom in ${z?.worked ? "worked" : "DID NOT WORK"}, snap ${s?.worked ? "worked" : "DID NOT WORK"}, undone ${f.tapResult.restored}`;
      if (!okTap) failures.push(`${f.size} E5 taps`);
    }
  } else {
    const same = sig(f) === sig(t);
    verdict = same ? `identical to the tip (plan ${plan(f)} px, ${reach(f)} of ${total(f)} reachable)` : `DIFFERS FROM THE TIP (plan ${plan(t)} -> ${plan(f)} px; reach ${reach(t)} -> ${reach(f)}) (E4 FAILS)`;
    if (!same) failures.push(`${f.size} E4 differs from the tip`);
  }
  lines.push(`  ${tag} ${f.size.padEnd(9)} ${verdict}`);
}
console.log(`== ${arg("fix")} against ${arg("tip")} (${calibrated ? "calibrated" : "uncalibrated"} drawing)`);
for (const l of lines) console.log(l);
console.log(failures.length ? `${failures.length} failure(s): ${failures.join("; ")}` : "no failures");
if (expectRed) { console.log(failures.length ? "EXPECTED RED: the break is caught" : "NOT CAUGHT: the break left every expectation green"); process.exit(failures.length ? 0 : 1); }
process.exit(failures.length ? 1 : 0);
