// Usage: node scripts/proof-expiry.mjs [--json]
// Lists every row the pricing-rows register calls verified, the code commit its proof was pinned to, and whether any file the row depends on
// has changed since. Exit 1 when a verified row has expired or has no pin: that row must be re-proved (run its harness and verify again)
// or put back to partial before the register keeps claiming it. It reports; it never edits the register.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { evaluateExpiry, evaluateRegisterExpiry, parseVerifyPin, registerRows, summarise, summariseRegister } from "./proof-expiry-lib.mjs";

const root = resolve(import.meta.dirname, "..");
const git = (args) => execFileSync("git", args, { cwd: root, encoding: "utf8", maxBuffer: 1 << 26 }).trim();
const { rows } = await import(new URL("../proof/growth/2026-10-22-az-pricing-rows/rows.mjs", import.meta.url));

const pins = {};
for (const row of Object.values(rows)) {
  if (pins[row.pkg]) continue;
  const file = join(root, row.pkg, "verify.mjs");
  const pin = existsSync(file) ? parseVerifyPin(readFileSync(file, "utf8")) : null;
  if (pin) pins[row.pkg] = pin;
}
const changedFiles = (h0, paths) => (git(["diff", "--name-only", h0, "HEAD", "--", ...paths]) || "").split(/\r?\n/).filter(Boolean);
const results = evaluateExpiry(rows, pins, changedFiles);
for (const r of results.filter(x => x.status === "expired" || x.status === "stale")) r.commits = git(["log", "--format=%h %s", `${r.h0}..HEAD`, "--", ...r.changed]).split(/\r?\n/).filter(Boolean).slice(0, 6);
const summary = summarise(results);

// Register-wide (Z-12): the ticked rows outside the pricing-rows package are judged from the code commit and file list their own register text names. Report only: the standing exit
// code stays the pricing-rows rule unless --strict-register is given.
const strictRegister = process.argv.includes("--strict-register");
let register = null;
if (process.argv.includes("--register") || strictRegister) {
  // Of several commits in one citation, the newest (by commit date) is the one the claim rests on.
  const newest = (shas) => { if (shas.length < 2) return shas[0]; try { return git(["rev-list", "--no-walk=sorted", ...shas]).split(/\r?\n/)[0] || shas.at(-1); } catch { return shas.at(-1); } };
  const ticked = registerRows(readFileSync(join(root, "PROFESSIONAL-A-Z-CHECKLIST.md"), "utf8"), newest);
  const commitExists = (sha) => { try { execFileSync("git", ["cat-file", "-e", `${sha}^{commit}`], { cwd: root, stdio: "ignore" }); return true; } catch { return false; } };
  const registerResults = evaluateRegisterExpiry(ticked, new Set(Object.keys(rows)), changedFiles, commitExists);
  for (const r of registerResults.filter((x) => x.status === "expired")) r.commits = git(["log", "--format=%h %s", `${r.h0}..HEAD`, "--", ...r.changed]).split(/\r?\n/).filter(Boolean).slice(0, 3);
  register = { summary: summariseRegister(registerResults), results: registerResults };
}

if (process.argv.includes("--json")) console.log(JSON.stringify({ summary, results, ...(register ? { register } : {}) }, null, 2));
else {
  for (const r of results) {
    console.log(`${r.id.padEnd(5)} ${r.status.padEnd(9)} ${r.status === "expired" || r.status === "stale" ? "changed since " + r.h0.slice(0, 8) + ": " + r.changed.join(", ") : r.status === "current" || r.status === "fresh" ? "code unchanged since " + r.h0.slice(0, 8) : "no pinned verify.mjs for " + r.pkg}`);
    for (const c of r.commits ?? []) console.log("        " + c);
  }
  console.log(`
${summary.verified} verified rows: ${summary.current} current, ${summary.expired} expired, ${summary.unpinned} unpinned. ${summary.partialFresh + summary.partialStale} partial rows with a pinned proof: ${summary.partialFresh} fresh, ${summary.partialStale} stale (they still say partial; what they were proved against has moved).`);
  if (summary.expired || summary.unpinned) console.log("An expired row's proof no longer describes the code it depends on: re-run its harness and verify.mjs, or put the row back to partial.");
}
if (register && !process.argv.includes("--json")) {
  console.log("\nTicked rows outside the pricing-rows package (judged from the code commit and files their register text names):");
  for (const r of register.results.filter((x) => x.status !== "current")) {
    const why = r.status === "expired" ? "changed since " + r.h0.slice(0, 8) + ": " + r.changed.slice(0, 4).join(", ")
      : r.status === "no-pin" ? "the row names no code commit: nothing can expire it"
      : r.status === "no-deps" ? "the row names a code commit but lists no files"
      : "the code commit " + r.h0 + " is not in this repository";
    console.log(`${r.id.padEnd(5)} ${r.status.padEnd(9)} ${why}`);
    for (const c of r.commits ?? []) console.log("        " + c);
  }
  const g = register.summary;
  console.log(`\n${g.ticked} ticked rows outside the pricing-rows package: ${g.current} current, ${g.expired} expired (a file they list changed since their proof: the behaviour may be fine, the proof is not current), ${g.noPin} name no code commit, ${g.noDeps} list no files, ${g.badPin} name a commit this repository does not have.`);
}
const registerFails = strictRegister && register && (register.summary.expired || register.summary.noPin || register.summary.noDeps || register.summary.badPin);
process.exitCode = summary.expired || summary.unpinned || registerFails ? 1 : 0;
