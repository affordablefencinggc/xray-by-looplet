import assert from "node:assert/strict";
import test from "node:test";
import { recordStructuralReview, structuralFingerprint } from "./structuralReport.ts";
import { calculateStructuralForm, createEmptyStructuralForm } from "./structuralForm.ts";
import {
  addSectionRevision, applySectionRevision, createEmptySectionRevisionLibrary,
  inspectSectionRevision, previewSectionRevision, sectionRevisionKey, sectionRevisionLibrarySchema,
} from "./sectionRevisionLibrary.ts";

const project = "synthetic-section-alpha";
const imperial = { source: "Synthetic section catalogue", designation: "D-17", revision: "A", location: "Table 4 row 2", originalValue: "10.000", unit: "lb/ft" } as const;
const metric = { ...imperial, revision: "B", originalValue: "20.0050", unit: "kg/m" } as const;
const sections = [{ sectionId: "SEC-A", description: "Synthetic section A" }];
const members = [{ memberId: "M-A", sectionId: "SEC-A", length: { value: "2", sourceReference: "Synthetic schedule" } }];
const add = (entry = imperial) => addSectionRevision({ ...createEmptySectionRevisionLibrary(), draft: entry, targetSectionId: "SEC-A" }, project);

test("imperial source spelling and quantity survive an actual member-schedule application", () => {
  const { library, sections: next } = applySectionRevision(add(), sections, project);
  const selected = inspectSectionRevision(library, next, project);
  assert.deepEqual(selected.record, imperial);
  assert.equal(selected.scheduleKgPerM, "14.882");
  assert.equal(selected.rounded, true);
  assert.ok(next[0].massKgPerM?.sourceReference.includes("10.000 lb/ft"));
  assert.ok(next[0].massKgPerM?.sourceReference.includes("Table 4 row 2"));
  const form = { ...createEmptyStructuralForm(), sections: next, members };
  assert.equal(calculateStructuralForm(form).memberSchedule?.totalMassKg, 29.764);
  assert.deepEqual(sections, [{ sectionId: "SEC-A", description: "Synthetic section A" }]);
  const before = recordStructuralReview({ ...form, sections }, "Synthetic checker", "2026-12-04");
  assert.notEqual(structuralFingerprint(form), before.review?.fingerprint);
});

test("a new revision never retargets an existing schedule selection", () => {
  const first = applySectionRevision(add(), sections, project);
  const second = addSectionRevision({ ...first.library, draft: metric }, project);
  assert.deepEqual(inspectSectionRevision(second, first.sections, project).record, imperial);
  const next = applySectionRevision(second, first.sections, project);
  assert.equal(next.library.entries.length, 2);
  assert.equal(next.library.links.length, 1);
  assert.deepEqual(inspectSectionRevision(next.library, next.sections, project).record, metric);
  assert.equal(next.sections[0].massKgPerM?.value, "20.005");
  assert.equal(previewSectionRevision(metric).rounded, false);
  assert.deepEqual(first.library.links[0].record, imperial);
});

test("recording the same source revision twice is idempotent; a conflicting original is refused", () => {
  const original = add();
  const repeated = addSectionRevision({ ...original, draft: imperial }, project);
  assert.equal(repeated.entries.length, 1);
  for (const patch of [{ originalValue: "10" }, { location: "Table 5" }, { unit: "kg/m" as const }]) {
    assert.throws(() => addSectionRevision({ ...original, draft: { ...imperial, ...patch } }, project), /already exists.*another revision/i);
  }
  assert.notEqual(sectionRevisionKey({ ...imperial, source: "ABC|D", designation: "17" }), sectionRevisionKey({ ...imperial, source: "ABC", designation: "D|17" }));
});

test("missing or ambiguous sections, foreign projects and changed evidence cannot display a current selection", () => {
  const library = add();
  assert.throws(() => applySectionRevision(library, [], project), /exactly one/);
  assert.throws(() => applySectionRevision(library, [...sections, { ...sections[0], sectionId: " SEC-A " }], project), /exactly one/);
  assert.throws(() => applySectionRevision(library, sections, "another"), /another project/);
  assert.throws(() => addSectionRevision(library, ""), /current project/);
  const selected = applySectionRevision(library, sections, project);
  assert.throws(() => inspectSectionRevision(selected.library, selected.sections, "another"), /another project/);
  assert.throws(() => inspectSectionRevision(selected.library, sections, project), /schedule mass or source changed/);
  const changedSource = [{ ...selected.sections[0], massKgPerM: { value: "14.882", sourceReference: "unrelated weight" } }];
  assert.throws(() => inspectSectionRevision(selected.library, changedSource, project), /schedule mass or source changed/);
  const changedLibrary = { ...selected.library, entries: [{ ...imperial, originalValue: "20" }] };
  assert.throws(() => inspectSectionRevision(changedLibrary, selected.sections, project), /revision has changed/);
});

test("drafts can be incomplete; published revisions require valid original units, value and source fields", () => {
  const draft = createEmptySectionRevisionLibrary();
  assert.deepEqual(sectionRevisionLibrarySchema.parse(JSON.parse(JSON.stringify(draft))), draft);
  for (const patch of [{ location: " " }, { source: "" }, { revision: "" }, { designation: "" },
    { originalValue: "-1" }, { originalValue: "2e1" }, { originalValue: "0" }, { originalValue: "0.0001" },
    { originalValue: "100000.00001", unit: "kg/m" }, { unit: "lbf/ft" }]) {
    assert.throws(() => previewSectionRevision({ ...imperial, ...patch }));
  }
  assert.equal(previewSectionRevision({ ...metric, originalValue: "1.2345" }).scheduleKgPerM, "1.235");
  assert.equal(previewSectionRevision({ ...metric, originalValue: ".0005" }).scheduleKgPerM, "0.001");
  assert.equal(previewSectionRevision({ ...metric, originalValue: "100000.000" }).scheduleKgPerM, "100000");
  assert.throws(() => sectionRevisionLibrarySchema.parse({ ...draft, unrelated: true }));
  assert.throws(() => sectionRevisionLibrarySchema.parse({ ...add(), entries: [imperial, imperial] }), /Duplicate/);
});
