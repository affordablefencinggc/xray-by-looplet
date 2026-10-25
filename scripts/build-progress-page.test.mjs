import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { cleanSubject, escapeHtml, isNoise, parseCountdown, pickCaptures, renderPage, toDataUri, whoMade } from "./build-progress-page.mjs";

// A 1x1 PNG, so a "picture" exists on disk without committing an image.
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");

test("a merge subject is cleaned for a reader: no checkpoint tag, no Merge, no branch name, capped", () => {
  assert.equal(cleanSubject("Merge checker walk 45 (the benchmark re-run) # checkpoint: checker-walk45-merge"), "Checker walk 45 (the benchmark re-run)");
  assert.equal(cleanSubject("Merge feature/owner-journey: what to do next after the plan opens # checkpoint: x"), "What to do next after the plan opens");
  assert.equal(cleanSubject("Merge codex feature/electrical-walk39-a (walk 39 item A: identity check) # checkpoint: y"), "(walk 39 item A: identity check)".replace(/^\((.*)\)$/, "$1").replace(/^./, c => c.toUpperCase()));
  const long = cleanSubject("Merge " + "word ".repeat(80));
  assert.ok(long.length <= 170 && long.endsWith("..."));
});

test("Codex's work is told from Claude's by the merge subject, and merges of integration into a branch are left out", () => {
  assert.equal(whoMade("Merge codex feature/electrical-n01-label-fit-2 (N-01) # checkpoint: z"), "codex");
  assert.equal(whoMade("Merge feature/typed-rate-2: wording"), "claude");
  assert.equal(whoMade("Merge checker walk 44"), "claude");
  assert.equal(isNoise("Merge integration dd08d36c into feature/typed-rate-2 # checkpoint: a"), true);
  assert.equal(isNoise("Merge branch 'codex/automatic-live-plan-trace-20261017' of C:/repos/xray-engine into feature/x"), true);
  assert.equal(isNoise("Merge countdown refresh at 7d04c53d # checkpoint: countdown-merge"), true);
  assert.equal(isNoise("Merge feature/r08-trace-record (R-08a)"), false);
});

test("the countdown block printed by build-countdown is read for its numbers", () => {
  const counts = parseCountdown("Measured 26 Oct 2026, 2:02 am Brisbane at 7d04c53d.\n\n**319 of 375 rows to go** (56 verified, 14.9% complete).\n");
  assert.deepEqual(counts, { toGo: 319, total: 375, verified: 56, percent: 14.9, measuredAt: "26 Oct 2026, 2:02 am Brisbane", measuredSha: "7d04c53d" });
  assert.equal(parseCountdown("nothing useful"), null);
});

test("the newest pictures come from each check's own evidence, desktop first, with its own caption, skipping red runs and missing files", () => {
  const root = mkdtempSync(join(tmpdir(), "progress-page-"));
  const pkg = (name, evidence, files = []) => {
    const dir = join(root, "proof", "growth", name);
    mkdirSync(join(dir, "browser"), { recursive: true });
    for (const [file, buffer] of files) { mkdirSync(join(dir, file, ".."), { recursive: true }); writeFileSync(join(dir, file), buffer); }
    for (const [json, body] of Object.entries(evidence)) writeFileSync(join(dir, "browser", json), JSON.stringify(body));
  };
  pkg("2026-10-25-older", { "a.json": { screenshots: [{ file: "runs/desktop-1280x800/01.png", label: "older picture" }] } }, [["runs/desktop-1280x800/01.png", PNG]]);
  pkg("2026-10-26-newer", {
    "b.json": { screenshots: [{ file: "runs/desktop-1280x800/01.png", label: "the newer picture" }, { file: "runs/tablet-834x1112/01.png", label: "tablet one" }, { file: "runs/desktop-1280x800/gone.png", label: "missing" }, { file: "runs/desktop-1280x800/02.png", kind: "second desktop one" }, { file: "runs/desktop-1280x800/03.png", label: "third, over the per-package limit" }] },
    "b-red.json": { screenshots: [{ file: "runs/desktop-1280x800/red.png", label: "a red run" }] },
  }, [["runs/desktop-1280x800/01.png", PNG], ["runs/tablet-834x1112/01.png", PNG], ["runs/desktop-1280x800/02.png", PNG], ["runs/desktop-1280x800/03.png", PNG], ["runs/desktop-1280x800/red.png", PNG]]);
  const picks = pickCaptures(root, { max: 10, perPackage: 2 });
  assert.deepEqual(picks.map(p => [p.pkg, p.caption]), [["2026-10-26-newer", "the newer picture"], ["2026-10-26-newer", "second desktop one"], ["2026-10-25-older", "older picture"]]);
  assert.equal(picks[0].rel, "proof/growth/2026-10-26-newer/runs/desktop-1280x800/01.png");
  assert.equal(picks[0].tablet, "proof/growth/2026-10-26-newer/runs/tablet-834x1112/01.png");
  assert.equal(picks[2].tablet, null);
  assert.equal(pickCaptures(root, { max: 1 }).length, 1);
  assert.deepEqual(pickCaptures(join(root, "nowhere")), []);
});

const journey = { title: "X-Ray test page", intro: "Intro <b>text</b>", people: { "codex-t2": "Codex (electrical)", "xray-engine-fc": "Claude 89" },
  benchmark: { title: "Benchmark", note: "Same plan.", columns: ["", "Before", "After"], rows: [["Clicks", "34", "17"]] },
  walks: [{ id: "walk-1", audience: "A tester", date: "26 Oct", headline: "It works.", found: ["Found <script>alert(1)</script>"], images: [{ file: "proof/growth/p/a.png", caption: "a caption" }] }],
  open: ["Decide the fence question."] };
const merges = [
  { sha: "aaaaaaa", when: new Date().toISOString(), subject: "Merge codex feature/electrical-x (electrical thing) # checkpoint: q" },
  { sha: "bbbbbbb", when: new Date().toISOString(), subject: "Merge feature/design-y: <img src=x onerror=alert(1)> drawing thing # checkpoint: r" },
];
const board = [{ chat: "codex-t2", branch: "feature/electrical-walk39-b", plan: "Boards fed from boards", since: null }, { chat: "xray-engine-fc", branch: "feature/r08", plan: "Record camera", since: null }];
const page = renderPage({ generatedAt: "Monday 26 October, 8:00 am", tip: "abcd1234", counts: { toGo: 318, total: 375, verified: 57, percent: 15.2 }, merges, journey, captures: [{ rel: "proof/growth/p/b.png", caption: "gallery one", pkg: "p" }], board });

test("the page is plain, safe to open from disk, and shows Claude's and Codex's work in separate places", () => {
  assert.match(page, /<h1>X-Ray test page<\/h1>/);
  assert.match(page, /57<\/b>rows proven of 375/);
  assert.match(page, /318<\/b>rows still to go/);
  assert.match(page, /Claude: working on now[\s\S]*Claude 89[\s\S]*Codex: working on now[\s\S]*Codex \(electrical\)/);
  assert.match(page, /Codex: landed lately[\s\S]*Electrical thing/);
  assert.match(page, /Claude: landed lately[\s\S]*drawing thing/);
  assert.match(page, /Clicks<\/th><td>34<\/td><td>17<\/td>/);
  assert.match(page, /<img src="\.\.\/proof\/growth\/p\/a\.png"/, "pictures are linked relative to planning/");
  assert.match(page, /Decide the fence question\./);
  assert.doesNotMatch(page, /https?:\/\//, "nothing is fetched from anywhere");
  assert.doesNotMatch(page, /<script/i, "no script at all");
});

test("whatever a subject, caption or finding contains is shown as text, never as markup", () => {
  assert.equal(escapeHtml(`<a href="x">'&'</a>`), "&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;");
  assert.doesNotMatch(page, /<img src=x onerror/);
  assert.match(page, /&lt;img src=x onerror=alert\(1\)&gt;/);
  assert.match(page, /Found &lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.match(page, /Intro &lt;b&gt;text&lt;\/b&gt;/);
});

test("the portable copy puts every picture inside the file", () => {
  const root = mkdtempSync(join(tmpdir(), "progress-portable-"));
  writeFileSync(join(root, "one.png"), PNG);
  assert.match(toDataUri(join(root, "one.png")), /^data:image\/png;base64,iVBORw0KGgo/);
  const portable = renderPage({ generatedAt: "now", tip: "t", counts: null, merges: [], journey: { title: "T", walks: [{ id: "w", audience: "a", date: "d", headline: "h", images: [{ file: "one.png", caption: "c" }] }] }, captures: [], board: [], imageSrc: (rel) => toDataUri(join(root, rel)) });
  assert.match(portable, /<img src="data:image\/png;base64,/);
  assert.match(portable, /Row counts were not available/);
});
