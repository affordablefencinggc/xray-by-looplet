import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";

const packageDir = import.meta.dirname;
const repoRoot = resolve(packageDir, "..", "..", "..");
const codeCommit = "93bb33fbcf2721ee9f3e945412c372d563dd4c72";
const seedLineId = "c14-line-seed";
const intent = { start: [-1500, 1200], end: [1500, 1200] };
const expectedViewports = {
  "desktop-1280x800": { width: 1280, height: 800 },
  "tablet-834x1112": { width: 834, height: 1112 },
};
const expectedShotNames = ["01-after-edit.png", "02-after-reload.png", "03-after-undo.png", "04-after-redo.png"];
const evidence = JSON.parse(readFileSync(join(packageDir, "browser", "undo-history.json"), "utf8"));
const fixtureText = readFileSync(join(packageDir, "fixture", "C14-Synthetic-Undo-Fixture.json"), "utf8");
const fixture = JSON.parse(fixtureText);
const checks = [];

function sha256(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

function git(args) {
  try {
    return execFileSync("git", args, {
      cwd: repoRoot,
      encoding: "utf8",
      timeout: 30_000,
      maxBuffer: 8 * 1024 * 1024,
    }).trim();
  } catch {
    return null;
  }
}

function pngDimensions(bytes) {
  if (bytes.length < 24 || bytes[0] !== 0x89 || bytes.toString("ascii", 1, 4) !== "PNG") {
    throw new Error("screenshot is not a PNG");
  }
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
}

function isAscii(text) {
  return [...text].every((character) => character.codePointAt(0) <= 126);
}

function assertNear(actual, expected, label) {
  assert.ok(
    Array.isArray(actual) && actual.length === 2,
    `${label}: expected a point, got ${JSON.stringify(actual)}`,
  );
  assert.ok(
    Math.abs(actual[0] - expected[0]) <= 2 && Math.abs(actual[1] - expected[1]) <= 2,
    `${label}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`,
  );
}

function check(id, fn) {
  try {
    fn();
    checks.push({ id, pass: true });
  } catch (error) {
    checks.push({ id, pass: false, error: error instanceof Error ? error.message : String(error) });
    throw error;
  }
}

check("evidence-envelope", () => {
  assert.equal(evidence.schema, "xray.c14.undo-history/v1");
  assert.equal(evidence.result, "PASS");
  assert.equal(evidence.baseUrl, "http://127.0.0.1:8080/");
  assert.equal(evidence.browser.channel, "chrome");
  assert.equal(evidence.browser.headless, true);
  assert.match(evidence.browser.version, /^\d+\.\d+\.\d+\.\d+$/);
  assert.match(evidence.completedAt, /^2026-10-21T/);
  assert.deepEqual(evidence.browserErrors, []);
});

check("source-commit", () => {
  assert.equal(evidence.source.commit, codeCommit);
  assert.equal(evidence.source.srcChanges, "");
  assert.equal(git(["cat-file", "-t", codeCommit]), "commit");
  assert.notEqual(git(["merge-base", "--is-ancestor", codeCommit, "HEAD"]), null);
  assert.equal(
    git(["show", "-s", "--format=%s", codeCommit]),
    "feat(c14): persist architect undo history across project loads",
  );
  const files = git(["show", "--name-only", "--format=", codeCommit]).split(/\r?\n/).filter(Boolean).sort();
  assert.deepEqual(
    files,
    [
      "src/studio/architect/ArchitectWorkspace.tsx",
      "src/studio/architect/history.test.ts",
      "src/studio/architect/history.ts",
    ].sort(),
  );
});

check("source-integration", () => {
  const historySource = git(["show", codeCommit + ":src/studio/architect/history.ts"]);
  assert.match(historySource, /MAX_ARCHITECT_HISTORY_STEPS = 60/);
  assert.match(historySource, /MAX_ARCHITECT_HISTORY_CHARS = 1_000_000/);
  assert.match(historySource, /export function loadArchitectHistory/);
  assert.match(historySource, /export function saveArchitectHistory/);
  assert.match(historySource, /baseRevision !== project\.revision/);
  assert.match(historySource, /isSnapshot/);
  const workspaceSource = git(["show", codeCommit + ":src/studio/architect/ArchitectWorkspace.tsx"]);
  assert.match(workspaceSource, /loadArchitectHistory\(s\.value, window\.localStorage\)/);
  assert.match(
    workspaceSource,
    /saveArchitectHistory\(saved\.value, undo\.current, redo\.current, window\.localStorage\)/,
  );
  assert.match(
    workspaceSource,
    /saveArchitectHistory\(sessionRef\.current\.value, undo\.current, redo\.current, window\.localStorage\)/,
  );
  assert.match(workspaceSource, /MAX_ARCHITECT_HISTORY_STEPS/);
});

check("fixture-is-synthetic-and-hashed", () => {
  assert.equal(evidence.fixture.bytes, Buffer.byteLength(fixtureText));
  assert.equal(evidence.fixture.sha256, sha256(Buffer.from(fixtureText)));
  assert.equal(evidence.fixture.placeholder, "<runtime-job-id>");
  assert.equal(fixture.id, "<runtime-job-id>");
  assert.equal(fixture.revision, 1);
  assert.equal(fixture.lines.length, 1);
  assert.equal(fixture.lines[0].id, seedLineId);
  assert.equal(fixture.address, "");
  assert.equal(fixture.name, "C-14 synthetic undo-history fixture");
  assert.match(fixture.notes, /Synthetic C-14 undo-history fixture/);
  assert.match(fixture.notes, /no customer plan, address, or imagery/);
});

check("two-viewports", () => {
  assert.equal(evidence.runs.length, 2);
  assert.deepEqual(evidence.runs.map((run) => run.name), Object.keys(expectedViewports));
});

for (const run of evidence.runs) {
  const expected = expectedViewports[run.name];
  const project = { ...structuredClone(fixture), id: run.jobId };
  const projectText = JSON.stringify(project);
  let drawnLineId = null;

  check(`${run.name}-seed`, () => {
    assert.deepEqual(run.viewport, expected);
    assert.match(run.jobId, /^job-[0-9a-f-]+$/);
    assert.equal(run.seededProject.bytes, Buffer.byteLength(projectText));
    assert.equal(run.seededProject.sha256, sha256(Buffer.from(projectText)));
    assert.equal(run.seededProject.revision, 1);
    assert.equal(run.seededProject.lineId, seedLineId);
  });

  check(`${run.name}-before-draw`, () => {
    assert.equal(run.beforeDraw.project.id, run.jobId);
    assert.equal(run.beforeDraw.project.revision, 1);
    assert.equal(run.beforeDraw.project.lineCount, 1);
    assert.deepEqual(run.beforeDraw.project.lineIds, [seedLineId]);
    assert.equal(run.beforeDraw.history, null);
    assert.deepEqual(run.beforeDraw.ui, {
      designRevision: "1",
      undoDisabled: true,
      redoDisabled: true,
    });
  });

  check(`${run.name}-pointer-draw`, () => {
    assert.equal(run.draw.tool, "Line");
    assert.equal(run.draw.pointer, "mouseMove/mouseDown/mouseUp");
    assert.deepEqual(run.draw.intent, intent);
    assert.match(run.draw.viewBox, /^-?\d+(\.\d+)? -?\d+(\.\d+)? -?\d+(\.\d+)? -?\d+(\.\d+)?$/);
    assert.equal(run.draw.points.start.y, run.draw.points.end.y);
    assert.ok(run.draw.points.end.x > run.draw.points.start.x);
    assert.deepEqual(run.afterEdit.project.lineIds.slice(0, 1), [seedLineId]);
    const newLine = run.afterEdit.project.lines.find((line) => line.id !== seedLineId);
    assert.ok(newLine, "the pointer draw should add exactly one line");
    assertNear(newLine.a, intent.start, "drawn line start");
    assertNear(newLine.b, intent.end, "drawn line end");
    drawnLineId = newLine.id;
  });

  check(`${run.name}-edit`, () => {
    assert.equal(run.afterEdit.project.id, run.jobId);
    assert.equal(run.afterEdit.project.revision, 2);
    assert.equal(run.afterEdit.project.lineCount, 2);
    assert.equal(run.afterEdit.history.projectId, run.jobId);
    assert.equal(run.afterEdit.history.baseRevision, 2);
    assert.deepEqual(run.afterEdit.history.undoRevisions, [1]);
    assert.deepEqual(run.afterEdit.history.redoRevisions, []);
    assert.deepEqual(run.afterEdit.ui, {
      designRevision: "2",
      undoDisabled: false,
      redoDisabled: true,
    });
  });

  check(`${run.name}-reload-restores-history`, () => {
    assert.equal(run.afterReload.project.revision, 2);
    assert.deepEqual(run.afterReload.project.lineIds, run.afterEdit.project.lineIds);
    assert.equal(run.afterReload.history.projectId, run.jobId);
    assert.equal(run.afterReload.history.baseRevision, 2);
    assert.deepEqual(run.afterReload.history.undoRevisions, [1]);
    assert.deepEqual(run.afterReload.history.redoRevisions, []);
    assert.deepEqual(run.afterReload.ui, {
      designRevision: "2",
      undoDisabled: false,
      redoDisabled: true,
    });
  });

  check(`${run.name}-keyboard-undo`, () => {
    assert.deepEqual(run.keyboardEvents, ["Control+z", "Control+y"]);
    assert.equal(run.afterUndo.project.revision, 3);
    assert.equal(run.afterUndo.project.lineCount, 1);
    assert.deepEqual(run.afterUndo.project.lineIds, [seedLineId]);
    assert.equal(run.afterUndo.history.baseRevision, 3);
    assert.deepEqual(run.afterUndo.history.undoRevisions, []);
    assert.deepEqual(run.afterUndo.history.redoRevisions, [2]);
    assert.deepEqual(run.afterUndo.ui, {
      designRevision: "3",
      undoDisabled: true,
      redoDisabled: false,
    });
  });

  check(`${run.name}-keyboard-redo`, () => {
    assert.equal(run.afterRedo.project.revision, 4);
    assert.equal(run.afterRedo.project.lineCount, 2);
    assert.deepEqual(run.afterRedo.project.lineIds, run.afterEdit.project.lineIds);
    assert.ok(drawnLineId, "the drawn line identity must be known");
    assert.equal(run.afterRedo.project.lineIds.includes(drawnLineId), true);
    const redoneLine = run.afterRedo.project.lines.find((line) => line.id === drawnLineId);
    assert.ok(redoneLine, "redo should restore the same drawn line");
    assertNear(redoneLine.a, intent.start, "redone line start");
    assertNear(redoneLine.b, intent.end, "redone line end");
    assert.equal(run.afterRedo.history.baseRevision, 4);
    assert.deepEqual(run.afterRedo.history.undoRevisions, [3]);
    assert.deepEqual(run.afterRedo.history.redoRevisions, []);
    assert.deepEqual(run.afterRedo.ui, {
      designRevision: "4",
      undoDisabled: false,
      redoDisabled: true,
    });
  });

  check(`${run.name}-screenshots`, () => {
    assert.equal(run.screenshots.length, 4);
    assert.deepEqual(
      run.screenshots,
      expectedShotNames.map((name) => "runs/" + run.name + "/" + name),
    );
    for (const file of run.screenshots) {
      const record = evidence.screenshots.find((candidate) => candidate.file === file);
      assert.ok(record, `missing screenshot record for ${file}`);
      assert.deepEqual(record.viewport, expected);
      assert.equal(record.width, expected.width);
      assert.equal(record.height, expected.height);
      const bytes = readFileSync(join(packageDir, record.file));
      assert.equal(record.bytes, bytes.length);
      assert.equal(record.sha256, sha256(bytes));
      assert.deepEqual(pngDimensions(bytes), { width: record.width, height: record.height });
    }
  });
}

check("all-screenshots", () => {
  assert.equal(evidence.screenshots.length, 8);
  assert.equal(new Set(evidence.screenshots.map((shot) => shot.file)).size, 8);
  const expectedFiles = evidence.runs.flatMap((run) => run.screenshots);
  assert.deepEqual(evidence.screenshots.map((shot) => shot.file), expectedFiles);
  for (const shot of evidence.screenshots) {
    const expected = shot.file.startsWith("runs/desktop-")
      ? expectedViewports["desktop-1280x800"]
      : expectedViewports["tablet-834x1112"];
    assert.deepEqual(shot.viewport, expected);
    assert.equal(shot.width, expected.width);
    assert.equal(shot.height, expected.height);
  }
});

check("browser-log", () => {
  const text = readFileSync(join(packageDir, "browser", "undo-history.log"), "utf8");
  assert.match(text, /^\$ git rev-parse HEAD\n93bb33fbcf2721ee9f3e945412c372d563dd4c72$/m);
  assert.match(text, /^\$ git status --porcelain -- src\n\(clean\)$/m);
  assert.match(text, /^exit: 0$/m);
  assert.match(text, /C-14 PASS: 2 viewports, 8 screenshots, keyboard undo\/redo survived reload/);
  assert.match(text, /^\[desktop-1280x800\] edit r2, reload r2, undo r3, redo r4$/m);
  assert.match(text, /^\[tablet-834x1112\] edit r2, reload r2, undo r3, redo r4$/m);
  assert.equal(isAscii(text), true);
});

check("test-log", () => {
  const text = readFileSync(join(packageDir, "tests", "history-and-architect-tests.log"), "utf8");
  assert.match(text, /^\$ git rev-parse HEAD\n93bb33fbcf2721ee9f3e945412c372d563dd4c72$/m);
  assert.match(text, /^\$ git status --porcelain -- src\n\(clean\)$/m);
  assert.match(text, /^INFO tests 31$/m);
  assert.match(text, /^INFO pass 31$/m);
  assert.match(text, /^INFO fail 0$/m);
  assert.match(text, /^exit: 0$/m);
  assert.equal(isAscii(text), true);
});

const summary = {
  result: "PASS",
  checks: checks.length,
  source: evidence.source,
  fixture: { bytes: evidence.fixture.bytes, sha256: evidence.fixture.sha256 },
  browser: evidence.browser,
  runs: evidence.runs.map((run) => ({
    name: run.name,
    viewport: run.viewport,
    jobId: run.jobId,
    edit: run.afterEdit.project.revision,
    reload: run.afterReload.project.revision,
    undo: run.afterUndo.project.revision,
    redo: run.afterRedo.project.revision,
    keyboard: run.keyboardEvents,
  })),
  screenshots: evidence.screenshots.map((shot) => ({
    file: shot.file,
    width: shot.width,
    height: shot.height,
    sha256: shot.sha256,
  })),
  checksList: checks,
};
console.log(JSON.stringify(summary, null, 2));
