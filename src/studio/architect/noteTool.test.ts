import { test } from "node:test";
import assert from "node:assert/strict";
import { demonstration, validateProject, type Point } from "./model.ts";
import { NOTE_SAME_SPOT_MM, checkNoteDraft, noteToolHint, placeNoteFromClicks } from "./noteTool.ts";
import { addLayer, layerIdOf } from "./drawingLayers.ts";

/**
 * C-12 (c): the Note tool. The words come from the Notes panel; the first click puts the text, a second click puts the end of the leader, and a second click on the same spot places the note without one.
 */

const design = () => validateProject(demonstration("note-tool"));
const draft = (text: string, height = "") => ({ text, height });
const A: Point = [4500, -800];

test("one click places the note: its text at the click, the letter height typed or the default, no leader, and the design is one revision on", () => {
  const p = design(), level = p.levels[0].id;
  const { draft: next, id } = placeNoteFromClicks(p, level, draft("Fire-rated wall\n60 min", "3.5"), A, null);
  const note = next.placedNotes!.find((n) => n.id === id)!;
  assert.deepEqual(note.point, A);
  assert.equal(note.text, "Fire-rated wall\n60 min");
  assert.equal(note.heightMm, 3.5);
  assert.equal(note.levelId, level);
  assert.equal("leaderTo" in note, false);
  assert.equal(next.revision, p.revision + 1);
  assert.equal(p.placedNotes, undefined, "the design that was clicked on is untouched");
  const plain = placeNoteFromClicks(p, level, draft("Bin store"), A, null).draft.placedNotes![0];
  assert.equal("heightMm" in plain, false, "an empty height is the default, not a stored number");
});

test("a second click away from the first ends the leader there; a second click on the same spot, or within the same-spot distance, places the note with no leader", () => {
  const p = design(), level = p.levels[0].id;
  const lead = placeNoteFromClicks(p, level, draft("Bin store"), [1000, 7000], [1000, 6200]).draft.placedNotes![0];
  assert.deepEqual(lead.leaderTo, [1000, 6200]);
  const same = placeNoteFromClicks(p, level, draft("Bin store"), [1000, 7000], [1000, 7000]).draft.placedNotes![0];
  assert.equal("leaderTo" in same, false, "the same spot");
  const near = placeNoteFromClicks(p, level, draft("Bin store"), [1000, 7000], [1000, 7000 - NOTE_SAME_SPOT_MM]).draft.placedNotes![0];
  assert.equal("leaderTo" in near, false, "exactly at the same-spot distance is still the same spot");
  const apart = placeNoteFromClicks(p, level, draft("Bin store"), [1000, 7000], [1000, 7000 - NOTE_SAME_SPOT_MM - 1]).draft.placedNotes![0];
  assert.ok(apart.leaderTo, "one millimetre further is a leader");
});

test("text or a height that cannot be placed is refused in the panel's own words and nothing is placed", () => {
  const p = design(), level = p.levels[0].id;
  for (const [text, height, words] of [["", "", /A note needs some text/], ["   \n ", "", /A note needs some text/], ["Hello", "0.5", /letter height on paper as a number from 1.5 to 25 mm/], ["Hello", "abc", /letter height on paper as a number/], ["x".repeat(501), "", /at most 500 characters/], ["a\n".repeat(11) + "b", "", /at most 10 lines/]] as const) {
    assert.throws(() => checkNoteDraft(draft(text, height)), words, `${JSON.stringify(text.slice(0, 12))} ${height}`);
    assert.throws(() => placeNoteFromClicks(p, level, draft(text, height), A, null), words);
  }
  assert.doesNotThrow(() => checkNoteDraft(draft("Fine", "25")));
  assert.equal(p.placedNotes, undefined);
});

test("the note goes on the layer being drawn on, like every drawn object, and on the default layer when there is none", () => {
  let p = design();
  const level = p.levels[0].id, added = addLayer(p, "Annotation", () => "00000000-0000-4000-8000-000000000901");
  p = validateProject(added.draft);
  const onLayer = placeNoteFromClicks(p, level, draft("Layered"), A, null, "00000000-0000-4000-8000-000000000901");
  assert.equal(layerIdOf(onLayer.draft, onLayer.id), "00000000-0000-4000-8000-000000000901");
  const plain = placeNoteFromClicks(p, level, draft("Default"), A, null);
  assert.notEqual(layerIdOf(plain.draft, plain.id), "00000000-0000-4000-8000-000000000901");
  const gone = placeNoteFromClicks(p, level, draft("Gone layer"), A, null, "deleted-layer");
  assert.equal(gone.draft.placedNotes![0].layerId, undefined, "a layer that no longer exists puts it on the default layer");
});

test("the hint tells the person what to do at each step", () => {
  assert.match(noteToolHint("text"), /Type the note in the Notes panel/);
  assert.match(noteToolHint("first"), /Click where the note goes/);
  assert.match(noteToolHint("second"), /leader ends/);
  assert.match(noteToolHint("second"), /same spot or press Enter/);
  assert.match(noteToolHint("second"), /Esc cancels/);
});

test("the refusal is said in plain words, not as a validation dump", () => {
  const p = design();
  assert.throws(() => placeNoteFromClicks(p, p.levels[0].id, draft("  "), A, null), (error: Error) => error.message === "A note needs some text.");
});

test("blank space around the text is not counted against the 500 characters, and a second note is the one that is returned", () => {
  const p = design(), level = p.levels[0].id;
  const first = placeNoteFromClicks(p, level, draft("x".repeat(500) + "   "), A, null);
  assert.equal(first.draft.placedNotes![0].text.length, 500);
  const second = placeNoteFromClicks(first.draft, level, draft("Second"), [10, 10], null);
  assert.equal(second.draft.placedNotes!.length, 2);
  assert.equal(second.draft.placedNotes!.find((n) => n.id === second.id)!.text, "Second");
  assert.notEqual(second.id, first.id);
});
