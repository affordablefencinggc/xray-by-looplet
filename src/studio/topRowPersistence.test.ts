import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { topRowStorageKey } from "./topRowPersistence.ts";

test("saved top-row layout is project-bound even when both projects use the same row", () => {
  const projectA = "synthetic-project-a";
  const projectB = "synthetic-project-b";
  const row = "mode";
  const stored = new Map<string, string>();
  stored.set(topRowStorageKey(projectA, row), JSON.stringify({ collapsed: true, height: 68 }));
  stored.set("xray:top-row:mode:v1", JSON.stringify({ collapsed: true, height: 68 }));

  assert.notEqual(
    topRowStorageKey(projectA, row),
    topRowStorageKey(projectB, row),
    "Project B cannot load Project A's collapsed or resized mode row.",
  );
  assert.equal(
    stored.get(topRowStorageKey(projectB, row)),
    undefined,
    "A->B receives no saved layout until Project B deliberately writes one.",
  );
  assert.notEqual(
    topRowStorageKey(projectA, row),
    topRowStorageKey(projectA, "navigation"),
    "Two rows in one project stay distinct.",
  );
  assert.equal(
    topRowStorageKey("project/a", "model:source"),
    "xray:top-row:v2:project%2Fa:model%3Asource",
    "Delimiter characters cannot merge project and row identities.",
  );
});

test("the row component uses the scoped v2 key and does not revive ownerless v1 layout", () => {
  const component = readFileSync(new URL("./AdjustableTopRow.tsx", import.meta.url), "utf8");
  const persistence = readFileSync(new URL("./topRowPersistence.ts", import.meta.url), "utf8");
  assert.match(component, /useStudio\(state => state\.job\.id\)/);
  assert.match(component, /topRowStorageKey\(projectId, id\)/);
  assert.match(component, /localStorage\.getItem\(key\)/);
  assert.doesNotMatch(component, /xray:top-row:\$\{id\}:v1/);
  assert.doesNotMatch(persistence, /v1/);
});
