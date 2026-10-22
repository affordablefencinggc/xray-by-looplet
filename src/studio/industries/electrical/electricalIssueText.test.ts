import assert from "node:assert/strict";
import test from "node:test";
import { electricalIssueSentence } from "./electricalIssueText.ts";

test("each known electrical issue reads as one plain sentence naming what to look at", () => {
  assert.equal(electricalIssueSentence({ kind: "duplicate-circuit", circuitId: "C1" }), "Circuit C1 is listed more than once. Only the first entry is counted.");
  assert.equal(electricalIssueSentence({ kind: "declared-total-mismatch", boardId: "DB-1", declaredKw: 3.5, computedKw: 4 }), "Board DB-1: the declared total is 3.5 kW but the circuits add up to 4 kW.");
  assert.equal(electricalIssueSentence({ kind: "declared-total-unknown-board", boardId: "DB-9" }), "A declared total names board DB-9, which has no circuits.");
  assert.equal(electricalIssueSentence({ kind: "duplicate-declared-total", boardId: "DB-1" }), "Board DB-1 has more than one declared total.");
  assert.equal(electricalIssueSentence({ kind: "duplicate-board", boardId: "DB-1" }), "Board DB-1 is listed more than once. Only the first entry is used.");
  assert.equal(electricalIssueSentence({ kind: "unknown-board", boardId: "DB-9", circuitId: "C1" }), "Circuit C1 is placed on board DB-9, which is not in the list of boards.");
  assert.equal(electricalIssueSentence({ kind: "way-out-of-range", boardId: "DB-1", circuitId: "C1", wayNumber: 9, totalWays: 6 }), "Circuit C1 is on way 9, but board DB-1 only has 6 ways.");
  assert.equal(electricalIssueSentence({ kind: "way-used-twice", boardId: "DB-1", wayNumber: 1, circuitIds: ["C1", "C2"] }), "Board DB-1 way 1 is used by C1 and C2.");
  assert.match(electricalIssueSentence({ kind: "circuit-on-several-ways", circuitId: "C1" }), /^Circuit C1 is placed on more than one way\./);
});

test("the lighting issues read as plain sentences too", () => {
  assert.equal(electricalIssueSentence({ kind: "duplicate-fixture-type-id", fixtureTypeId: "LED-A" }), "Fixture type LED-A is listed more than once. Only the first entry is used.");
  assert.equal(electricalIssueSentence({ kind: "duplicate-room-id", roomId: "R1" }), "Room R1 is listed more than once. Only the first entry is counted.");
  assert.equal(electricalIssueSentence({ kind: "room-uses-unknown-fixture-type", roomId: "R1", fixtureTypeId: "LED-Z" }), "Room R1 uses fixture type LED-Z, which is not in the list of fixture types.");
  assert.equal(electricalIssueSentence({ kind: "average-lux-below-target", roomId: "R1", averageLux: 234.56789, targetLux: 300 }), "Room R1: the average is 234.6 lux, below your target of 300 lux.");
  assert.equal(electricalIssueSentence({ kind: "factors-missing-result-unknown", roomId: "R1" }), "Room R1: no result, because the utilisation or maintenance factor was not entered. It is not assumed to be 1.");
});

test("a way used twice still reads sensibly when the circuit list is missing", () => {
  assert.equal(electricalIssueSentence({ kind: "way-used-twice", boardId: "DB-1", wayNumber: 2 }), "Board DB-1 way 2 is used by two circuits.");
});

test("an issue this does not know is still shown by its kind and fields, never hidden or blank", () => {
  assert.equal(electricalIssueSentence({ kind: "something-new", circuitId: "C7", value: 3 }), "something-new (circuitId: C7, value: 3)");
  assert.equal(electricalIssueSentence({ kind: "something-bare" }), "something-bare");
});

test("no known sentence contains raw JSON or the issue kind", () => {
  const kinds = ["duplicate-circuit", "declared-total-mismatch", "declared-total-unknown-board", "duplicate-declared-total", "duplicate-board", "unknown-board", "way-out-of-range", "way-used-twice", "circuit-on-several-ways"];
  for (const kind of kinds) {
    const text = electricalIssueSentence({ kind, circuitId: "C1", boardId: "DB-1", wayNumber: 1, totalWays: 6, declaredKw: 1, computedKw: 2, circuitIds: ["C1", "C2"] });
    assert.ok(!text.includes(kind) && !text.includes("{"), `${kind}: ${text}`);
  }
});
