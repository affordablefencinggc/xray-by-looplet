import test from "node:test";
import assert from "node:assert/strict";
import { demonstration, emptyProject, removeEntity, revise, validateProject, type ArchitectProject, type Point } from "./model.ts";
import { primitives, projectBounds } from "./drawing.ts";
import { NOTE_DEFAULT_HEIGHT_MM } from "./noteSchema.ts";
import { NOTE_ARROW_DEGREES, NOTE_LINE_SPACING, NOTE_REFERENCE_SCALE, addNote, changeNote, leaderGeometry, noteHeightMm, noteLines, noteSize, noteTitle, parseNoteHeight, parseNotePoint } from "./notes.ts";

// C-12 (a): a note is text placed on a level at a point, with an optional leader; its letters are sized on paper.
const ID = "00000000-0000-4000-8000-0000000000a1";
const withNote = (over: Record<string, unknown> = {}): ArchitectProject => {
  const p = demonstration("job-c12-notes");
  return { ...p, placedNotes: [{ id: ID, revision: 1, levelId: p.levels[0].id, point: [4500, -800], text: "Fire-rated wall", ...over }] } as ArchitectProject;
};
const near = (a: number, b: number, tolerance = 1e-9) => Math.abs(a - b) <= tolerance;
const textsOf = (p: ArchitectProject, levelId = p.levels[0].id) => primitives(p, levelId, "plan").filter((i) => i.kind === "text" && i.id === ID);
const linesOf = (p: ArchitectProject, levelId = p.levels[0].id) => primitives(p, levelId, "plan").filter((i) => i.kind === "line" && i.id === ID);

test("a design without notes stays valid, and a note validates and round-trips with the height defaulting to 2.5 mm on paper", () => {
  assert.doesNotThrow(() => validateProject(emptyProject("job-c12-notes")));
  const p = validateProject(withNote());
  assert.equal(p.placedNotes?.length, 1);
  assert.equal(noteHeightMm(p.placedNotes![0]!), NOTE_DEFAULT_HEIGHT_MM);
  assert.deepEqual(validateProject(JSON.parse(JSON.stringify(p))).placedNotes, p.placedNotes);
  assert.equal(validateProject(withNote({ heightMm: 5, leaderTo: [4500, 0] })).placedNotes![0]!.heightMm, 5);
});

test("a note with no text, control characters, too many lines or characters, a height outside 1.5 to 25 mm, a leader under 1 mm, an unknown field, a missing level or a repeated id is refused in words", () => {
  assert.throws(() => validateProject(withNote({ text: "   " })), /A note needs some text/);
  assert.throws(() => validateProject(withNote({ text: "bell\u0007" })), /control characters/);
  assert.throws(() => validateProject(withNote({ text: Array.from({ length: 11 }, (_, i) => `line ${i}`).join("\n") })), /at most 10 lines/);
  assert.doesNotThrow(() => validateProject(withNote({ text: Array.from({ length: 10 }, (_, i) => `line ${i}`).join("\n") })));
  assert.throws(() => validateProject(withNote({ text: "x".repeat(501) })), /at most 500 characters/);
  assert.throws(() => validateProject(withNote({ heightMm: 1.4 })), /too_small|greater than or equal/i);
  assert.throws(() => validateProject(withNote({ heightMm: 25.1 })), /too_big|less than or equal/i);
  assert.doesNotThrow(() => validateProject(withNote({ heightMm: 1.5 })));
  assert.doesNotThrow(() => validateProject(withNote({ heightMm: 25 })));
  assert.throws(() => validateProject(withNote({ leaderTo: [4500.5, -800] })), /leader must be at least 1 mm/);
  assert.doesNotThrow(() => validateProject(withNote({ leaderTo: [4501, -800] })));
  assert.throws(() => validateProject(withNote({ colour: "red" })), /Unrecognized key/);
  assert.throws(() => validateProject(withNote({ levelId: "00000000-0000-4000-8000-00000000dead" })), /missing level/);
  const p = demonstration("job-c12-notes");
  assert.throws(() => validateProject({ ...p, placedNotes: [{ id: p.walls[0].id, revision: 1, levelId: p.levels[0].id, point: [0, 0], text: "x" }] }), /Duplicate physical identity/);
});

test("removing a note takes it and nothing else; a change to its text is a new revision and an unchanged note keeps its revision", () => {
  const p = withNote();
  const q = removeEntity(p, ID);
  assert.equal((q.placedNotes ?? []).length, 0);
  assert.equal(q.walls.length, p.walls.length);
  const same = revise(p, structuredClone(p));
  assert.equal(same.placedNotes![0]!.revision, 1);
  const edited = revise(p, { ...structuredClone(p), placedNotes: [{ ...p.placedNotes![0]!, text: "Fire-rated wall, 60 min" }] });
  assert.equal(edited.placedNotes![0]!.revision, 2);
});

test("the size of a note's letters is its height on paper at the editor's 1:50 reference scale, and its lines stack downward from its point", () => {
  assert.equal(noteSize({}), NOTE_DEFAULT_HEIGHT_MM * NOTE_REFERENCE_SCALE);
  assert.equal(noteSize({ heightMm: 5 }), 250);
  const lines = noteLines({ text: "one\ntwo\nthree", point: [100, 200], heightMm: 2 });
  assert.deepEqual(lines.map((l) => l.text), ["one", "two", "three"]);
  const size = 2 * NOTE_REFERENCE_SCALE;
  assert.deepEqual(lines[0]!.at, [100, 200]);
  assert.ok(near(lines[1]!.at[1], 200 + size * NOTE_LINE_SPACING) && lines[1]!.at[0] === 100);
  assert.ok(near(lines[2]!.at[1], 200 + 2 * size * NOTE_LINE_SPACING));
});

test("a leader runs from the note's point to the point it is about, with two arrowhead wings at that point turned 25 degrees either side of the leader", () => {
  assert.equal(leaderGeometry({ point: [0, 0] }), null);
  const g = leaderGeometry({ point: [0, 0], leaderTo: [4000, 3000], heightMm: 2.5 })!;
  assert.deepEqual(g.from, [0, 0]);
  assert.deepEqual(g.to, [4000, 3000]);
  const head = noteSize({ heightMm: 2.5 }) * 0.9, lead = Math.atan2(0 - 3000, 0 - 4000);
  for (const wing of g.wings) {
    assert.ok(near(Math.hypot(wing[0] - 4000, wing[1] - 3000), head, 1e-6), "each wing is as long as the arrowhead");
    const angle = Math.atan2(wing[1] - 3000, wing[0] - 4000), off = Math.abs(((angle - lead + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
    assert.ok(near(off, Math.PI - (NOTE_ARROW_DEGREES * Math.PI) / 180, 1e-9) || near(Math.abs(angle - lead), (NOTE_ARROW_DEGREES * Math.PI) / 180, 1e-9), "turned 25 degrees off the leader");
  }
  assert.ok(near(g.wings[0][0] + g.wings[1][0], 2 * (4000 + head * Math.cos(lead) * Math.cos((NOTE_ARROW_DEGREES * Math.PI) / 180)), 1e-6), "the wings are mirror images about the leader");
});

test("the plan draws a note as its lines of text at the size it was given and a leader as three lines in the role of a dimension, every mark carrying the note's id, only on its own level and only in the plan", () => {
  const p = withNote({ text: "Fire-rated wall\n60 min", leaderTo: [4500, 0] });
  const t = textsOf(p);
  assert.deepEqual(t.map((x) => x.text), ["Fire-rated wall", "60 min"]);
  assert.ok(t.every((x) => x.role === "text" && x.size === 125 && x.paperMm === 2.5), "role text, 125 mm in the editor, 2.5 mm on paper");
  const l = linesOf(p);
  assert.equal(l.length, 3, "the leader and its two wings");
  assert.ok(l.every((x) => x.role === "dimension"));
  assert.deepEqual(l[0]!.points, [[4500, -800], [4500, 0]]);
  assert.equal(textsOf(withNote({ heightMm: 7 }))[0]!.paperMm, 7);
  assert.equal(textsOf(withNote({ heightMm: 7 }))[0]!.size, 350);
  const two = structuredClone(p), level2 = { ...two.levels[0]!, id: "00000000-0000-4000-8000-0000000000b2", name: "First floor", elevation: 2700 };
  two.levels.push(level2);
  assert.equal(textsOf(two, level2.id).length, 0, "not on another level");
  assert.equal(primitives(p, p.levels[0].id, "north").filter((i) => i.id === ID).length, 0, "not in an elevation");
  assert.equal(primitives(withNote(), withNote().levels[0].id, "plan").filter((i) => i.id === ID && i.kind === "line").length, 0, "no leader, no lines");
});

test("the view takes in a note and its leader, so one placed outside the building is not cut off", () => {
  const far = withNote({ point: [30000, 20000], leaderTo: [31000, 20500] });
  const b = projectBounds(far);
  assert.ok(b.max[0] >= 31000 && b.max[1] >= 20500);
  assert.ok(projectBounds(withNote()).max[0] < 30000);
});

test("a typed point reads as two numbers in millimetres, and what cannot be read is refused in words", () => {
  assert.deepEqual(parseNotePoint("4500,1200", "the place"), [4500, 1200] as Point);
  assert.deepEqual(parseNotePoint(" -300 , 12.5 ", "the place"), [-300, 12.5] as Point);
  for (const bad of ["", "5", "1,2,3", "a,b", "1,", ",2", "1;2"]) assert.throws(() => parseNotePoint(bad, "the place"), /Give the place as two numbers in millimetres/, bad);
  assert.throws(() => parseNotePoint("2000000,0", "the place"), /at most 1,000,000 mm/);
  assert.equal(parseNoteHeight(""), undefined);
  assert.equal(parseNoteHeight("3.5"), 3.5);
  for (const bad of ["abc", "1.4", "25.5", "-2"]) assert.throws(() => parseNoteHeight(bad), /from 1.5 to 25 mm/, bad);
});

test("adding a note puts it on the level with a new id, a first revision and its text without the blank space at its ends; changing a note keeps its id and removes a leader or a height with null", () => {
  const p = demonstration("job-c12-notes"), level = p.levels[0].id;
  const q = addNote(p, { levelId: level, point: [100, 200], text: "  Bin store  \n", leaderTo: [100, 900], heightMm: 3.5 });
  assert.equal(q.placedNotes!.length, 1);
  const note = q.placedNotes![0]!;
  assert.ok(/^[0-9a-f-]{36}$/.test(note.id) && note.revision === 1 && note.levelId === level && note.text === "Bin store" && note.heightMm === 3.5);
  assert.equal(p.placedNotes, undefined, "the design given is not changed");
  const r = addNote(q, { levelId: level, point: [0, 0], text: "Second" });
  assert.equal(r.placedNotes!.length, 2);
  assert.notEqual(r.placedNotes![0]!.id, r.placedNotes![1]!.id);
  assert.ok(!("heightMm" in r.placedNotes![1]!) && !("leaderTo" in r.placedNotes![1]!));
  assert.throws(() => addNote(p, { levelId: level, point: [0, 0], text: "   " }), /A note needs some text/);
  assert.throws(() => addNote(p, { levelId: "no-such-level", point: [0, 0], text: "x" }), /missing level/);
  assert.throws(() => addNote(p, { levelId: level, point: [0, 0], text: "x", leaderTo: [0, 0.4] }), /leader must be at least 1 mm/);
  const c = changeNote(r, note.id, { text: "Bin store, covered", point: [150, 250], heightMm: null, leaderTo: null });
  const changed = c.placedNotes!.find((n) => n.id === note.id)!;
  assert.ok(changed.text === "Bin store, covered" && changed.point[0] === 150 && !("heightMm" in changed) && !("leaderTo" in changed) && changed.revision === 2);
  assert.deepEqual(c.placedNotes!.find((n) => n.id !== note.id), r.placedNotes!.find((n) => n.id !== note.id), "the other note is untouched");
  assert.throws(() => changeNote(r, "no-such-note", { text: "x" }), /not in the design/);
});

test("a note is titled by its first line, cut to a length a list can show", () => {
  assert.equal(noteTitle({ text: "Bin store\nsecond line" }), "Bin store");
  assert.equal(noteTitle({ text: "x".repeat(50) }, 10), `${"x".repeat(9)}…`);
});
