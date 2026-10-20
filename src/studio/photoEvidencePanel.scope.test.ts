import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import {
  ProjectActivityBusyError,
  useProjectActivity,
  withProjectActivity,
  withProjectLifecycleLock,
} from "./projectActivity.ts";

const source = readFileSync(fileURLToPath(new URL("./PhotoEvidencePanel.tsx", import.meta.url)), "utf8");

test("a deferred photo import holds the project activity lease until it settles", async () => {
  let resolveImport!: () => void;
  let markImportStarted!: () => void;
  const importStarted = new Promise<void>((resolve) => { markImportStarted = resolve; });
  const importMayFinish = new Promise<void>((resolve) => { resolveImport = resolve; });
  const pendingImport = withProjectActivity(async () => {
    markImportStarted();
    await importMayFinish;
  });

  await importStarted;
  try {
    assert.equal(useProjectActivity.getState().activeActivities, 1);
    let switchRan = false;
    await assert.rejects(
      withProjectLifecycleLock(async () => { switchRan = true; }),
      (error: unknown) => error instanceof ProjectActivityBusyError,
    );
    assert.equal(switchRan, false, "the project switch cannot begin while Project A's photo work is pending");
  } finally {
    resolveImport();
    await pendingImport;
  }

  let switchRanAfterImport = false;
  await withProjectLifecycleLock(async () => { switchRanAfterImport = true; });
  assert.equal(switchRanAfterImport, true, "the activity lease is released after the photo work settles");
});

test("the photo panel wires the lease and closes source-specific UI while a project changes", () => {
  assert.match(
    source,
    /await withProjectActivity\(\(\) => onAddPhotos\(Array\.from\(files\)\)\)/,
    "imports must claim the project activity lease before touching photo storage",
  );
  assert.match(
    source,
    /await withProjectActivity\(\(\) => onRemovePhoto\(photoId, expectedRevision\)\)/,
    "removals must claim the project activity lease before deleting photo bytes",
  );
  assert.match(
    source,
    /const projectSwitching = useProjectActivity\(\(state\) => state\.switching\)/,
    "the viewer must observe the project lifecycle switch state",
  );
  assert.match(
    source,
    /\{activePhoto && !projectSwitching && \(/,
    "an open Project A viewer cannot remain visible while another project loads",
  );
  assert.match(
    source,
    /const visibleError = projectSwitching \? null : error \?\? actionError/,
    "an outgoing project's import error cannot remain visible during the switch",
  );
  assert.match(
    source,
    /Download paused while project changes/,
    "the original download affordance must be removed during a switch",
  );
});
