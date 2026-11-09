// F-14 analysis probes: calls of the worksheet's own field copy functions (src/studio/industries/construction/fieldCopies.ts) on synthetic forms. Nothing is changed or written.
// They answer questions that the browser journeys do not drive. Run from the repository root:
//   node --experimental-strip-types proof/growth/2026-11-09-f14-conflicts-analysis/unit/probes.mjs
import { createEmptyConstructionForm, createEmptyConstructionPunchTask } from "../../../../src/studio/industries/construction/constructionForm.ts";
import { bringBackFieldCopy, fieldSectionDifferences, openFieldCopy, parseFieldCopyFile, resolveFieldConflict, saveFieldCopy } from "../../../../src/studio/industries/construction/fieldCopies.ts";

const PROJECT = { projectId: "project-1", projectName: "Synthetic" };
let tick = 0;
const now = () => new Date(Date.UTC(2026, 10, 9, 0, 0, tick++)).toISOString();
const task = (id, assignee, over = {}) => ({ ...createEmptyConstructionPunchTask(), taskId: id, title: `Task ${id}`, area: "L1", assignee, ...over });
const base = (tasks) => ({ ...createEmptyConstructionForm(), fieldDeviceName: "Office", punchAsOf: "2026-11-09", punchTasks: tasks });
const issue = async (form) => { const s = await saveFieldCopy(form, { ...PROJECT, now: now() }); return { file: parseFieldCopyFile(s.text, "project-1"), form: s.form }; };
const open = async (device, file, name) => (await openFieldCopy({ ...device, fieldDeviceName: name }, file, { now: now() })).form;
const ret = async (form) => parseFieldCopyFile((await saveFieldCopy(form, { ...PROJECT, now: now() })).text, "project-1");
const out = {};

// Probe 1: one tablet removes every task while the office edits one of them (a deletion against an edit).
{
  let office = base([task("T1", "Lee"), task("T2", "Lee")]);
  const a = await issue(office); office = a.form;
  const tablet = await open(base([]), a.file, "Tablet");
  const r = await ret({ ...tablet, punchTasks: [] });
  office = { ...office, punchTasks: [task("T1", "Lee (office)"), task("T2", "Lee")] };
  const back = await bringBackFieldCopy(office, r, { now: now() });
  const kept = back.form.fieldKept.find((e) => e.state === "awaiting-review");
  out["1 deletion against an edit"] = { conflicts: back.exchange.conflicts, taken: back.exchange.taken, officeKeepsItsTasks: back.form.punchTasks.length, keptFieldVersionTasks: JSON.parse(kept.value).punchTasks.length, tableLines: fieldSectionDifferences(back.form, kept) };
}

// Probe 2: the office opens the field copy it issued itself; what can it save afterwards?
{
  let office = base([task("T1", "Lee")]);
  const a = await issue(office); office = a.form;
  const opened = await openFieldCopy(office, a.file, { now: now() });
  const next = await saveFieldCopy(opened.form, { ...PROJECT, now: now() });
  out["2 the office opens its own copy"] = { taken: opened.exchange.taken, same: opened.exchange.same.length, nextFileKind: JSON.parse(next.text).kind, deviceNowHolds: opened.form.fieldCopyOf?.takenBy };
}

// Probe 3: a device that opened a copy can only return it, never issue a copy of its own (a tablet handing work on to a second tablet).
{
  const office = (await issue(base([task("T1", "Lee")])));
  const tablet = await open(base([]), office.file, "Tablet");
  const next = await saveFieldCopy(tablet, { ...PROJECT, now: now() });
  out["3 a tablet that opened a copy"] = { nextFileKind: JSON.parse(next.text).kind, sameCopyId: JSON.parse(next.text).copyId === office.file.copyId };
}

// Probe 4: how many conflict exchanges does a punch list hold before the saved draft (2,000,000 characters for the project's drafts) cannot take the next choice?
// Each round: the office issues a copy, a tablet changes every task, the office changes every task, the return is brought back, the field copy's version is used.
const library = (form) => JSON.stringify({ format: "xray.industry-drafts/1", projectId: "p", revision: 1, drafts: { construction: { revision: 1, form } } }).length;
const tasks = (n, assignee, title) => Array.from({ length: n }, (_, i) => task(`T${i + 1}`, assignee, { title }));
async function rounds(n, titleLength) {
  const title = "x".repeat(titleLength);
  let office = base(tasks(n, "Lee", title));
  const single = library(office);
  for (let round = 1; round <= 60; round += 1) {
    const a = await issue(office); office = a.form;
    const tablet = await open(createEmptyConstructionForm(), a.file, "Tablet");
    const r = await ret({ ...tablet, punchTasks: tasks(n, `Sam ${round}`, title) });
    office = { ...office, punchTasks: tasks(n, `Lee ${round}`, title) };
    const back = await bringBackFieldCopy(office, r, { now: now() });
    const afterBringBack = library(back.form);
    const chosen = resolveFieldConflict(back.form, back.form.fieldKept.find((k) => k.state === "awaiting-review").keptId, "field-copy", now());
    const afterChoice = library(chosen);
    if (afterBringBack > 2_000_000 || afterChoice > 2_000_000) return { tasks: n, titleCharacters: titleLength, draftCharactersWithNoConflict: single, firstRoundThatDoesNotFit: round, bringBackFits: afterBringBack <= 2_000_000, choiceFits: afterChoice <= 2_000_000, afterBringBack, afterChoice };
    office = chosen;
  }
  return { tasks: n, titleCharacters: titleLength, draftCharactersWithNoConflict: single, noFailureWithin: 60 };
}
out["4 rounds until the draft is full"] = [await rounds(100, 40), await rounds(300, 40), await rounds(1000, 40)];
console.log(JSON.stringify(out, null, 1));
