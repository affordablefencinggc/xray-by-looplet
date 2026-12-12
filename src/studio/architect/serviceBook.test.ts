import assert from "node:assert/strict";
import { test } from "node:test";
import { createDefaultJob, parseFencingJob } from "../domain.ts";
import { emptyRegistry, planProjectDuplicate } from "../projectRegistry.ts";
import { emptyProject } from "./model.ts";
import { changeServiceBook, routeChanges, routeLength, serviceBookForCopy, serviceBookSchema } from "./serviceBook.ts";
import { serviceStudyCurrent } from "./serviceStudy.ts";
import { validatedStudy } from "./serviceStudy.fixture.ts";

const reopen = (book: unknown) => serviceBookSchema.parse(JSON.parse(JSON.stringify(book)));

test("saved route history supports one reversible step and replacement after undo discards the old redo", () => {
  const project = emptyProject("service-a");
  const a = validatedStudy(project), b = validatedStudy(project, 700), c = validatedStudy(project, 900);
  const first = changeServiceBook(undefined, { kind: "accept", study: a }, project);
  assert.equal(routeLength(first.current), 1200);
  assert.throws(() => changeServiceBook(first, { kind: "accept", study: a }, project));
  const second = changeServiceBook(reopen(first), { kind: "accept", study: b }, project);
  assert.deepEqual(routeChanges(first.current, second.current), [{id: "H1", state: "Changed", before: 1200, after: 1100, delta: -100}]);
  const undo = changeServiceBook(reopen(second), { kind: "undo" }, project);
  assert.deepEqual(undo.current, a);
  assert.deepEqual(undo.alternate, b);
  assert.throws(() => changeServiceBook(undo, { kind: "undo" }, project));
  assert.deepEqual(changeServiceBook(reopen(undo), { kind: "redo" }, project), second);
  const edited = changeServiceBook(undo, { kind: "accept", study: c }, project);
  assert.deepEqual(edited.current, c);
  assert.deepEqual(edited.alternate, a);
  assert.throws(() => changeServiceBook(reopen(edited), { kind: "redo" }, project));
  assert.deepEqual(first.current, a);
  assert.equal(first.alternate, null);
});

test("removing a set clears its active length, cannot promote an older set and is reversible", () => {
  const project = emptyProject("service-b");
  const a = validatedStudy(project), b = validatedStudy(project, 700);
  const first = changeServiceBook(undefined, { kind: "accept", study: a }, project);
  const second = changeServiceBook(first, { kind: "accept", study: b }, project);
  const removed = changeServiceBook(second, { kind: "remove" }, project);
  assert.equal(routeLength(removed.current), 0);
  assert.equal(serviceBookForCopy(removed), undefined);
  assert.deepEqual(routeChanges(b, removed.current), [{id: "H1", state: "Removed", before: 1100, after: undefined, delta: -1100}]);
  assert.throws(() => changeServiceBook(removed, { kind: "remove" }, project));
  const undone = changeServiceBook(reopen(removed), { kind: "undo" }, project);
  assert.deepEqual(undone.current, b);
  assert.deepEqual(changeServiceBook(reopen(undone), { kind: "redo" }, project), removed);
});

test("a duplicated project carries independent inputs and can only accept a calculation for the new design", () => {
  const job = createDefaultJob(), original = emptyProject(job.id);
  const study = validatedStudy(original);
  job.serviceBook = changeServiceBook(undefined, { kind: "accept", study }, original);
  const snapshot = structuredClone(job);
  const duplicate = planProjectDuplicate(job, {
    id: "duplicate", name: "Copied room", createdAt: job.createdAt, createPhotoId: () => "unused",
  }, emptyRegistry()).job;
  const copy = parseFencingJob(JSON.stringify(duplicate)).serviceBook!;
  assert.deepEqual(copy, {schema: "xray.service-book/v1", current: null, alternate: null, next: null, copiedInputs: study.spec});
  assert.notEqual(duplicate.serviceBook!.copiedInputs!.services[0].start, job.serviceBook.current!.spec.services[0].start);
  const newProject = emptyProject(duplicate.id);
  assert.throws(() => changeServiceBook(copy, { kind: "undo" }, newProject));
  assert.throws(() => changeServiceBook(copy, { kind: "accept", study }, newProject));
  const rebound = changeServiceBook(copy, { kind: "accept", study: validatedStudy(newProject) }, newProject);
  assert.equal(rebound.current?.designId, duplicate.id);
  assert.notEqual(rebound.current?.inputSha256, study.inputSha256);
  assert.deepEqual(changeServiceBook(rebound, { kind: "undo" }, newProject).copiedInputs, study.spec);
  assert.deepEqual(job, snapshot);
});

test("a stale set may be inspected in history but cannot be reaccepted, reused on another design or treated as current", () => {
  const project = emptyProject("review-a");
  const old = validatedStudy(project);
  const saved = changeServiceBook(undefined, { kind: "accept", study: old }, project);
  project.revision++;
  assert.ok(serviceStudyCurrent(old, project));
  assert.throws(() => changeServiceBook(undefined, { kind: "accept", study: old }, project));
  project.levels[0].elevation++;
  const current = changeServiceBook(saved, { kind: "accept", study: validatedStudy(project) }, project);
  const undone = changeServiceBook(reopen(current), { kind: "undo" }, project);
  assert.equal(serviceStudyCurrent(undone.current!, project), false);
  assert.ok(serviceStudyCurrent(undone.alternate!, project));
  const foreign = emptyProject("review-b");
  assert.throws(() => changeServiceBook(undone, { kind: "redo" }, foreign));
  const wrongId = { ...createDefaultJob(), id: foreign.id };
  for (const book of [saved, { ...saved, current: null, alternate: old }])
    assert.throws(() => parseFencingJob({ ...wrongId, serviceBook: book }));
});

test("the book rejects broken active, historical or copied geometry without falling back to the other set", () => {
  const project = emptyProject("review-c");
  const study = validatedStudy(project);
  const saved = changeServiceBook(undefined, { kind: "accept", study }, project);
  const damaged = structuredClone(study);
  damaged.routes[0].points[1][0]++;
  for (const book of [
    { ...saved, current: damaged, alternate: study }, { ...saved, alternate: damaged },
    { ...saved, current: null }, { ...saved, next: null }, { ...saved, next: "unknown" },
    { ...saved, copiedInputs: { ...study.spec, services: [] } }, { ...saved, extra: true },
  ]) assert.throws(() => reopen(book));
});
