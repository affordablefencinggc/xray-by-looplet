import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";

const root = import.meta.dirname;
const browserDir = join(root, "browser");
const fixturePath = join(root, "fixture", "Synthetic-B04-Source.svg");
const evidencePath = join(browserDir, "browser-restart.json");
const logPath = join(browserDir, "browser-restart.log");

const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
const pngDimensions = (bytes) => {
  if (bytes.length < 24 || bytes[0] !== 0x89 || bytes.toString("ascii", 1, 4) !== "PNG") {
    throw new Error("not a PNG");
  }
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
};

const evidence = JSON.parse(readFileSync(evidencePath, "utf8"));
const fixture = readFileSync(fixturePath);
const fixtureSha256 = sha256(fixture);
const failures = [];
const check = (name, run) => {
  try {
    run();
    console.log(`PASS ${name}`);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`FAIL ${name}: ${message}`);
    failures.push(`${name}: ${message}`);
  }
};

check("evidence result is PASS", () => {
  assert.equal(evidence.result, "PASS");
  assert.equal(evidence.schema, "xray.b04.restart-acceptance/v1");
});

check("source tree is pinned and has no src changes", () => {
  assert.match(evidence.source.commit, /^[0-9a-f]{40}$/);
  assert.equal(evidence.source.srcChanges, "");
  assert.equal(evidence.host, "Daniels");
  assert.match(evidence.node, /^v\d+\.\d+\.\d+$/);
});

check("fixture bytes match the registered source hash", () => {
  assert.equal(fixture.length, evidence.fixture.bytes);
  assert.equal(fixtureSha256, evidence.fixture.sha256);
  assert.equal(evidence.fixture.name, "Synthetic-B04-Source.svg");
  assert.equal(fixtureSha256, "c0bfbc2aeda5d1b4d4b29d068680b4c5e10d1db449b96d3c542af1615ed13c08");
});

check("three browser phases are distinct OS processes on one profile", () => {
  assert.deepEqual(evidence.phases.map((phase) => phase.phase), [
    "seed",
    "desktop-restart",
    "tablet-restart",
  ]);
  assert.deepEqual(evidence.phases[0].viewport, { width: 1280, height: 800 });
  assert.deepEqual(evidence.phases[1].viewport, { width: 1280, height: 800 });
  assert.deepEqual(evidence.phases[2].viewport, { width: 834, height: 1112 });
  for (const phase of evidence.phases) {
    assert.equal(phase.pidSource, "os");
    assert.ok(Number.isInteger(phase.pid), "browser PID should be an integer");
    assert.match(phase.browserVersion, /^\d+\.\d+\.\d+\.\d+$/);
  }
  const pids = evidence.phases.map((phase) => phase.pid);
  assert.equal(new Set(pids).size, 3, "each phase should use a new browser process");
  assert.equal(evidence.restart.sameProfile, true);
  assert.equal(evidence.restart.browserClosedBetweenPhases, true);
  assert.match(evidence.restart.pidEvidence, /distinct OS browser PIDs/);
  assert.equal(evidence.profileRemoved, true);
});

check("seed contains project A at revision 2 with the synthetic source", () => {
  const seed = evidence.checks.find((entry) => entry.id === "seed-synthetic-project-with-source");
  assert.ok(seed, "seed check is present");
  assert.equal(seed.pass, true);
  assert.equal(seed.projectName, "New project");
  assert.equal(seed.revision, 2);
  assert.equal(seed.savedRevision, 2);
  assert.equal(seed.sourceName, "Synthetic-B04-Source.svg");
  assert.equal(seed.sourceSha256, fixtureSha256);
  assert.match(seed.documentId, /^document-/);
  assert.equal(seed.projectId, evidence.finalState.projectA.id);
});

check("sibling project is revision 1", () => {
  const sibling = evidence.checks.find((entry) => entry.id === "seed-sibling-project");
  assert.ok(sibling, "sibling check is present");
  assert.equal(sibling.pass, true);
  assert.equal(sibling.projectName, "B04 Restart Sibling");
  assert.equal(sibling.revision, 1);
  assert.equal(sibling.savedRevision, 1);
  assert.equal(sibling.projectId, evidence.finalState.projectB.id);
});

check("desktop restart restored the sibling, then reopened A at revision 2", () => {
  const desktop = evidence.checks.find(
    (entry) => entry.id === "desktop-restart-reopens-latest-revision-and-source",
  );
  assert.ok(desktop, "desktop restart check is present");
  assert.equal(desktop.pass, true);
  assert.equal(desktop.restoredSibling, evidence.finalState.projectB.id);
  assert.equal(desktop.projectId, evidence.finalState.projectA.id);
  assert.equal(desktop.projectName, "New project");
  assert.equal(desktop.revision, 2);
  assert.equal(desktop.savedRevision, 2);
  assert.equal(desktop.sourceName, "Synthetic-B04-Source.svg");
  assert.equal(desktop.sourceSha256, fixtureSha256);
  assert.match(desktop.documentId, /^document-/);
  assert.equal(desktop.libraryRows.length, 2);
  assert.equal(desktop.libraryRows[0].id, evidence.finalState.projectA.id);
  assert.match(desktop.libraryRows[0].text, /Revision 2/);
  assert.equal(desktop.libraryRows[1].id, evidence.finalState.projectB.id);
  assert.match(desktop.libraryRows[1].text, /Open now/);
  assert.match(desktop.libraryRows[1].text, /Revision 1/);
});

check("tablet restart restored A at revision 2 and lists both projects", () => {
  const tablet = evidence.checks.find(
    (entry) => entry.id === "tablet-restart-reopens-latest-revision-and-source",
  );
  assert.ok(tablet, "tablet restart check is present");
  assert.equal(tablet.pass, true);
  assert.equal(tablet.projectId, evidence.finalState.projectA.id);
  assert.equal(tablet.projectName, "New project");
  assert.equal(tablet.revision, 2);
  assert.equal(tablet.savedRevision, 2);
  assert.equal(tablet.sourceName, "Synthetic-B04-Source.svg");
  assert.equal(tablet.sourceSha256, fixtureSha256);
  assert.match(tablet.documentId, /^document-/);
  assert.equal(tablet.libraryRows.length, 2);
  assert.match(tablet.libraryRows[0].text, /Open now/);
  assert.match(tablet.libraryRows[0].text, /Revision 2/);
  assert.match(tablet.libraryRows[1].text, /Revision 1/);
});

check("no browser console or page errors", () => {
  assert.deepEqual(evidence.browserErrors, []);
  const errors = evidence.checks.find((entry) => entry.id === "browser-errors");
  assert.ok(errors, "browser-errors check is present");
  assert.equal(errors.pass, true);
  assert.equal(errors.count, 0);
});

check("five screenshots exist at desktop 1280x800 and tablet 834x1112", () => {
  assert.deepEqual(
    evidence.screenshots.map((shot) => shot.file),
    [
      "desktop-seeded.png",
      "desktop-project-library.png",
      "desktop-reopened-project.png",
      "tablet-reopened-project.png",
      "tablet-project-library.png",
    ],
  );
  for (const shot of evidence.screenshots) {
    const path = join(browserDir, shot.file);
    assert.ok(existsSync(path), `${shot.file} exists`);
    const bytes = readFileSync(path);
    assert.equal(bytes.length, shot.bytes);
    assert.equal(sha256(bytes), shot.sha256);
    const dimensions = pngDimensions(bytes);
    assert.deepEqual(dimensions, { width: shot.width, height: shot.height });
    assert.deepEqual(shot.viewport, dimensions);
  }
  const [seeded, library, reopened, tabletWorkspace, tabletLibrary] = evidence.screenshots;
  assert.deepEqual({ width: seeded.width, height: seeded.height }, { width: 1280, height: 800 });
  assert.deepEqual({ width: library.width, height: library.height }, { width: 1280, height: 800 });
  assert.deepEqual({ width: reopened.width, height: reopened.height }, { width: 1280, height: 800 });
  assert.deepEqual({ width: tabletWorkspace.width, height: tabletWorkspace.height }, { width: 834, height: 1112 });
  assert.deepEqual({ width: tabletLibrary.width, height: tabletLibrary.height }, { width: 834, height: 1112 });
  assert.equal(seeded.sha256, reopened.sha256, "the same restored source frame should render identically");
});

check("captured log belongs to the passing run", () => {
  const log = readFileSync(logPath, "utf8");
  assert.match(log, /exit: 0/);
  assert.match(log, /"result": "PASS"/);
  assert.match(log, /desktop-restart/);
  assert.match(log, /tablet-restart/);
});

if (failures.length > 0) {
  console.error(`\nFAIL ${failures.length} check(s)`);
  process.exitCode = 1;
} else {
  console.log("\nPASS all B-04 restart evidence checks");
}
