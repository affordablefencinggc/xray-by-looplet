// Commit-pinned verification shared by the per-package verify.mjs files of this lane.
// Everything is read from git blobs at the pinned H0 (code) and H1 (proof) commits, never from the working tree, so the
// result cannot change when later commits or uncommitted edits touch the same files.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { resolve } from "node:path";
import { rows } from "../rows.mjs";

const root = resolve(import.meta.dirname, "..", "..", "..", "..");
const NL = String.fromCharCode(10);
const git = (args, options = {}) => execFileSync("git", args, { cwd: root, maxBuffer: 1 << 28, ...options });
const blob = (commit, path) => git(["show", `${commit}:${path}`]);
const text = (commit, path) => blob(commit, path).toString("utf8");
const sha256 = (buffer) => createHash("sha256").update(buffer).digest("hex");

export function verifyRows({ ids, h0, h1 }) {
  const checks = [];
  let failures = 0;
  const check = (name, fn) => {
    try { const detail = fn(); checks.push({ name, ok: true, detail }); console.log(`PASS ${name}${detail ? " - " + detail : ""}`); }
    catch (error) { failures++; checks.push({ name, ok: false }); console.log(`FAIL ${name} - ${error.message}`); }
  };
  const need = (condition, message) => { if (!condition) throw Error(message); };
  const full = (rev) => git(["rev-parse", "--verify", rev + "^{commit}"]).toString().trim();
  let H0 = "", H1 = "";
  check("pinned commits exist and H0 is an ancestor of H1", () => {
    H0 = full(h0); H1 = full(h1);
    git(["merge-base", "--is-ancestor", H0, H1]);
    return `H0 ${H0.slice(0, 8)} -> H1 ${H1.slice(0, 8)}`;
  });
  if (failures) return finish();

  const register = text(H1, "PROFESSIONAL-A-Z-CHECKLIST.md").split(/\r?\n/);
  const states = new Map(), tickedIds = [];
  for (const line of register) {
    const m = line.match(/^- \[([ x])\] \*\*([A-Z]{1,2}-\d{2}) [^*]+\*\*.*?State: ([a-z-]+)/);
    if (m) { states.set(m[2], m[3]); if (m[1] === "x") tickedIds.push(m[2]); }
  }
  const counts = {};
  for (const state of states.values()) counts[state] = (counts[state] ?? 0) + 1;
  const done = new Set();

  for (const id of ids) {
    const row = rows[id];
    const pkg = row.pkg, stepsPath = `${pkg}/steps/${id}.md`;
    const evidencePath = `${pkg}/browser/${row.harness}.json`;
    let evidence = null;

    check(`${id}: the browser result passed, with no console errors, on a tree whose code for this row is H0's`, () => {
      evidence = JSON.parse(text(H1, evidencePath));
      need(evidence.result === "PASS", "result is " + evidence.result);
      need(row.browserless || evidence.runs.length === 2, "expected 2 runs (desktop 1280x800 and tablet 834x1112)");
      need(evidence.browserErrors.length === 0, evidence.browserErrors.length + " browser errors");
      const src = evidence.source?.commit;
      need(src && git(["merge-base", "--is-ancestor", H0, src], { stdio: "ignore" }) !== undefined, "source.commit does not contain H0");
      need(git(["diff", "--name-only", H0, src, "--", ...row.code]).toString().trim() === "", "this row's code differs between H0 and the run's source commit");
      need(git(["merge-base", "--is-ancestor", src, H1], { stdio: "ignore" }) !== undefined, "source.commit is not an ancestor of H1");
      need(!evidence.source?.changes, "source.changes is not empty: " + evidence.source?.changes);
      return `${evidence.runs.length} runs, ${evidence.screenshots.length} captures, 0 errors`;
    });
    if (!done.has(pkg)) {
      done.add(pkg);
      check(`${id}: every fixture matches its recorded SHA-256`, () => {
        const list = Object.values(evidence.fixtures ?? (evidence.fixture ? { f: evidence.fixture } : {})).filter(f => f?.path);
        for (const f of list) need(sha256(blob(H1, f.path)) === f.sha256, `${f.path} hash differs`);
        return `${list.length} fixture(s)`;
      });
      check(`${id}: every capture is a PNG at its viewport size with the recorded SHA-256`, () => {
        for (const shot of evidence.screenshots) {
          const bytes = blob(H1, `${pkg}/${shot.file}`);
          need(bytes.toString("ascii", 1, 4) === "PNG", shot.file + " is not a PNG");
          need(bytes.readUInt32BE(16) === shot.viewport.width && bytes.readUInt32BE(20) === shot.viewport.height, `${shot.file} is not ${shot.viewport.width}x${shot.viewport.height}`);
          need(sha256(bytes) === shot.sha256, shot.file + " hash differs");
        }
        const sizes = new Set(evidence.screenshots.map(s => `${s.viewport.width}x${s.viewport.height}`));
        need(row.browserless || (sizes.has("1280x800") && sizes.has("834x1112")), "both viewports are required");
        return `${evidence.screenshots.length} captures`;
      });
      check(`${id}: suite logs passed with no failures`, () => {
        for (const suite of row.suites) {
          const log = text(H1, `${pkg}/${suite.log}`);
          const n = (k) => Number((log.match(new RegExp("^ℹ " + k + " (\\d+)", "m")) ?? [])[1]);
          need(n("tests") > 0 && n("fail") === 0 && n("pass") === n("tests"), `${suite.log}: ${n("pass")}/${n("tests")} passed, ${n("fail")} failed`);
        }
        return row.suites.map(s => s.log).join(", ");
      });
      check(`${id}: typecheck and build exited 0 at the H0 commit; the standing suite had no failures`, () => {
        const tc = text(H1, `${pkg}/tests/typecheck-and-build.log`);
        const mark = "source.commit: ", at = tc.indexOf(mark);
        need(at >= 0, "typecheck log has no source.commit");
        const logged = tc.slice(at + mark.length, at + mark.length + 40).trim();
        need(git(["merge-base", "--is-ancestor", H0, logged], { stdio: "ignore" }) !== undefined && git(["diff", "--name-only", H0, logged, "--", ...row.code]).toString().trim() === "", "the gate log is not for a tree with H0's code");
        const exits = [...tc.matchAll(/^exit: (\d+)/gm)].map(m => m[1]);
        need(exits.length === 2 && exits.every(e => e === "0"), "exits " + exits.join(","));
        const suite = text(H1, `${pkg}/tests/src-tests.log`);
        need(/^exit: 0/m.test(suite), "standing suite did not exit 0");
        const fails = [...suite.matchAll(/^ℹ fail (\d+)/gm)].map(m => Number(m[1]));
        need(fails.length > 0 && fails.every(f => f === 0), "failures " + fails.join(","));
        return `${[...suite.matchAll(/^ℹ tests (\d+)/gm)].reduce((s, m) => s + Number(m[1]), 0)} tests in ${fails.length} batches`;
      });
    }
    check(`${id}: the proof commit did not change this row's code`, () => {
      for (const path of row.code) need(git(["rev-parse", `${H0}:${path}`]).toString() === git(["rev-parse", `${H1}:${path}`]).toString(), path + " differs between H0 and H1");
      return `${row.code.length} code paths identical at H0 and H1`;
    });
    check(`${id}: the register row is ${row.state === "verified" ? "ticked and verified" : "unticked and partial"} and names this proof`, () => {
      need(states.get(id) === row.state, `register state is ${states.get(id)}`);
      need(tickedIds.includes(id) === (row.state === "verified"), "tick does not match the state");
      const line = register.find(l => new RegExp("^- \\[[ x]\\] \\*\\*" + id + " ").test(l));
      need(line.includes(stepsPath), "row does not cite " + stepsPath);
      need(line.includes("`" + H0.slice(0, 8) + "`"), "row does not cite the H0 commit");
      return `state ${row.state}`;
    });
    check(`${id}: the register totals are internally consistent and the generated catalogue agrees`, () => {
      need(counts.verified === tickedIds.length, `verified rows ${counts.verified} vs ticked ${tickedIds.length}`);
      const validation = JSON.parse(text(H1, "planning/professional-coverage/validation.json"));
      need(validation.verifiedRequirements === counts.verified, `validation.json says ${validation.verifiedRequirements}`);
      const catalogue = JSON.parse(text(H1, "public/industry-coverage/catalogue.json"));
      const item = catalogue.categories.flatMap(c => c.items).find(i => i.id === id);
      need(item && item.state === row.state && Boolean(item.checked) === (row.state === "verified"), "catalogue row is " + JSON.stringify(item && { state: item.state, checked: item.checked }));
      return `verified ${counts.verified}, partial ${counts.partial}`;
    });
    check(`${id}: the steps file quotes the acceptance, names both commits and states its limits`, () => {
      const steps = text(H1, stepsPath);
      need(steps.includes(row.acceptance), "acceptance text is missing");
      need(steps.includes(H0), "H0 is not named");
      need(steps.includes("## Limits") && steps.includes("No production, native or hardware claim"), "limits section is missing");
      for (const limit of row.limits) need(steps.includes(limit), "limit not recorded: " + limit.slice(0, 50));
      return stepsPath;
    });
    check(`${id}: the walkthrough records this row`, () => {
      const walk = text(H1, "walkthrough.md");
      need(walk.includes(`${id} ${row.title}: `), "no walkthrough entry");
      return "entry present";
    });
  }
  return finish();

  function finish() {
    console.log(`${NL}${failures ? "FAIL" : "PASS"} ${checks.length - failures}/${checks.length} checks, ${failures} failures`);
    process.exitCode = failures ? 1 : 0;
    return { checks, failures };
  }
}
