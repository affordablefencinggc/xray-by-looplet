import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { posix } from "node:path";
import { fileURLToPath } from "node:url";
import { readAssessment } from "../../../planning/professional-coverage/assessment.mjs";
import { checkRegisterExport, parseCsv } from "../../../scripts/register-status.mjs";

const root = fileURLToPath(new URL("../../../", import.meta.url));
const code = "c841e8dfdc68ac1f2c88c2a9be5aa05c92a8fd74";
const git = (...args) => execFileSync("git", args, { cwd: root, encoding: "utf8", maxBuffer: 16 * 1024 * 1024 }).trimEnd();
const register = git("show", code + ":PROFESSIONAL-A-Z-CHECKLIST.md");
const csv = git("show", code + ":public/industry-coverage/requirements.csv");
const report = checkRegisterExport(register, csv);
assert.equal(report.registerRows, 375);
assert.equal(report.csvRows, 375);
assert.deepEqual(report.differences.map(line => line.split(":")[0]), ["C-13 Acceptance test", "D-14 Acceptance test", "T-10 Acceptance test"]);
const { rows } = readAssessment(register, parseCsv(csv).map(row => row.ID));
const totals = {};
for (const row of rows.values()) {
  totals[row.state] = (totals[row.state] ?? 0) + 1;
  assert.equal(row.checked, row.state === "verified");
}
assert.deepEqual(totals, { gap: 146, partial: 107, verified: 102, "dependency-blocked": 19, failed: 1 });
const structural = [...rows].filter(([id]) => id.startsWith("S-"));
assert.equal(structural.length, 14);
assert.deepEqual(structural.filter(([, row]) => row.state === "partial").map(([id]) => id), ["S-01", "S-02", "S-03", "S-13", "S-14"]);
const proposals = readFileSync(new URL("./REGISTER-TEXT.md", import.meta.url), "utf8");
assert.doesNotMatch(proposals, /[^\x00-\x7F]/);
const groups = proposals.split(/^## (?:First|Second) handoff\r?$/m).slice(1);
const expectedOrder = [["S-05", "S-06", "S-07", "S-12"], ["S-08", "S-09", "S-10", "S-11"]];
assert.equal(groups.length, 2);
const trackedProof = new Set(git("ls-files", "--", "proof/growth/2026-12-04-*").split(/\r?\n/));
const integratedFiles = new Set(git("ls-tree", "-r", "--name-only", code, "--", "src/studio/industries/structural").split(/\r?\n/));
let codePaths = 0, proposed = 0, links = 0;
function checkPacket(path) {
  assert.ok(trackedProof.has(path), "Untracked packet document: " + path);
  const document = readFileSync(root + "/" + path, "utf8");
  assert.doesNotMatch(document, /[^\x00-\x7F]/, path);
  for (const [, href] of document.matchAll(/\[[^\]]*\]\(([^)]+)\)/g)) {
    if (href.startsWith("#") || href.includes("://")) continue;
    const target = posix.normalize(posix.join(posix.dirname(path), href.split("#")[0])).replace(/\/$/, "");
    assert.ok(trackedProof.has(target) || [...trackedProof].some(item => item.startsWith(target + "/")), path + " has a missing link: " + href);
    links++;
  }
  return document;
}
for (const [index, group] of groups.entries()) {
  const entries = [...group.matchAll(/^### (S-\d{2})\r?\n\r?\n([^\r\n]+)$/gm)];
  assert.deepEqual(entries.map(([, id]) => id), expectedOrder[index]);
  for (const [, id, paragraph] of entries) {
    assert.equal(rows.get(id).state, "gap");
    assert.equal(rows.get(id).checked, false);
    assert.ok(paragraph.startsWith("Update 2026-12-04 (codex-a, CX-A; this row stays partial; Jev review pending; " + id + "). "));
    const suffix = paragraph.match(/ Code commit `([a-f0-9]{40})`\. Code: (`[^`]+`(?:; `[^`]+`)*)\. Proof: `([^`]+)`\.$/);
    assert.ok(suffix, id + " has an invalid citation suffix");
    const [, pin, quotedPaths, proof] = suffix;
    git("merge-base", "--is-ancestor", pin, code);
    for (const [, path] of quotedPaths.matchAll(/`([^`]+)`/g)) {
      assert.match(path, /^src\/studio\/industries\/structural\//);
      assert.equal(git("rev-parse", "--verify", pin + ":" + path), git("rev-parse", "--verify", code + ":" + path), id + " changed after its pin: " + path);
      codePaths++;
    }
    assert.ok(proof.startsWith("proof/growth/") && proof.endsWith("/steps/" + id + ".md"));
    assert.equal(git("cat-file", "-t", code + ":" + proof), "blob");
    const folder = proof.slice(0, proof.lastIndexOf("/steps/"));
    const readme = checkPacket(folder + "/README.md");
    const localProposal = checkPacket(folder + "/REGISTER-TEXT.md");
    checkPacket(proof);
    assert.equal(localProposal.trimEnd().split("\n").at(-1), paragraph);
    assert.ok(readme.includes("## Decisions taken") && readme.includes("## Self-walk") && readme.includes("## Remaining scope"));
    const pinLine = readme.trimEnd().split("\n").at(-1);
    const prefix = "Pin: Code commit " + code + ". Code: ";
    const end = ". Re-proof: " + folder + "/README.md";
    assert.ok(pinLine.startsWith(prefix) && pinLine.endsWith(end));
    const dependencies = pinLine.slice(prefix.length, -end.length).split("; ");
    for (const path of dependencies) assert.ok(integratedFiles.has(path), id + " missing final source: " + path);
    for (const [, path] of quotedPaths.matchAll(/`([^`]+)`/g)) assert.ok(dependencies.includes(path), path);
    proposed++;
  }
}
assert.equal(proposed, 8);
assert.equal(codePaths, 27);
assert.equal(structural.filter(([id, row]) => row.state === "gap" && !expectedOrder.flat().includes(id)).map(([id]) => id).join(","), "S-04");
console.log("375 register and CSV rows; 102 verified, 107 partial, 146 gap, 19 dependency-blocked, 1 failed.");
console.log("Eight proposed partials in two lots of four; all eight named proofs exist and all 27 cited source blobs match their pins on " + code + ".");
console.log("Eight complete ASCII packet READMEs use the final integrated pin. Each local register paragraph matches the handoff; " + links + " relative link occurrences resolve to tracked proof.");
console.log("If accepted: 102 verified, " + (totals.partial + proposed) + " partial, " + (totals.gap - proposed) + " gap, 19 dependency-blocked, 1 failed; structural 13 partial and S-04 gap.");
console.log("Three previous export acceptance differences: C-13, D-14 and T-10. All structural register fields agree.");
