import assert from "node:assert/strict";
import { studyFixture } from "../2026-12-04-structural-studies/fixtures.mjs";
import { calculateStructuralForm, structuralFormSchema } from "../../../src/studio/industries/structural/structuralForm.ts";
import { buildStructuralCalculationRecord, recordStructuralReview, structuralFingerprint } from "../../../src/studio/industries/structural/structuralReport.ts";
import { evaluateModalStudy } from "../../../src/studio/industries/structural/modalStudy.ts";
import { createDefaultJob } from "../../../src/studio/domain.ts";
import { FENCING_JOB_STORAGE_KEY } from "../../../src/studio/persistence.ts";
import { captureProjectBackup, emptyBackupRecords } from "../../../src/studio/projectBackup.ts";
import { planRestoreMutations } from "../../../src/studio/workspaceRestorePlan.ts";

// A queue per key, shared by both synthetic tabs. The first callback starts on a microtask,
// so requests made on the same turn are already pending before either can read the value.
const queues = new Map(), held = new Set(), requests = [], writes = [];
const locks = {
  request(key, options, callback) {
    assert.equal(options.mode, "exclusive");
    requests.push(key);
    const pending = (queues.get(key) ?? Promise.resolve()).then(async () => {
      assert.ok(!held.has(key));
      held.add(key);
      try { return await callback({ name: key, mode: "exclusive" }); }
      finally { held.delete(key); }
    });
    queues.set(key, pending.catch(() => {}));
    return pending;
  },
};
const local = new Map(), session = new Map();
function storage(name, values) {
  return {
    getItem: key => values.get(key) ?? null,
    setItem(key, raw) {
      assert.ok(held.has(key), "Draft writes must hold the matching exclusive project lock");
      writes.push({ name, key });
      values.set(key, String(raw));
    },
  };
}
// Standalone Node process. All browser storage and lock surfaces below are in memory.
Object.defineProperties(globalThis, {
  localStorage: { value: storage("localStorage", local), configurable: true },
  sessionStorage: { value: storage("sessionStorage", session), configurable: true },
  navigator: { value: { locks }, configurable: true },
});

const openAdapter = sessionName => import(new URL("../../../src/studio/industries/draftStorage.ts?" + sessionName, import.meta.url));
const [tabA, tabB] = await Promise.all([openAdapter("a"), openAdapter("b")]);
assert.notEqual(tabA.saveIndustryDraft, tabB.saveIndustryDraft);
const alpha = "synthetic-structural-alpha", beta = "synthetic-structural-beta";
const alphaKey = "xray.industry-drafts.v1:" + alpha, betaKey = "xray.industry-drafts.v1:" + beta;
assert.equal(tabA.readIndustryDraftLibrary(alpha), null);
assert.equal(tabB.readIndustryDraftLibrary(beta), null);
const legacy = { sections: [], members: [], calculated: false };
const preStudy = {
  sections: [{ sectionId: "SEC-A", description: "Synthetic section" }],
  members: [{ memberId: "M-A", sectionId: "SEC-A", length: { value: "2", sourceReference: "Synthetic drawing A" } }],
  calculated: true,
};
const alphaLegacy = recordStructuralReview(preStudy, "Synthetic checker", "2026-12-04");
assert.equal(alphaLegacy.review.fingerprint, "9670c77380680ef7");
await Promise.all([
  tabA.saveIndustryDraft(alpha, "structural", 0, alphaLegacy, null),
  tabB.saveIndustryDraft(beta, "structural", 0, legacy, null),
]);
const alphaOpen = tabA.readIndustryDraftLibrary(alpha)?.drafts.structural;
const betaOpen = tabB.readIndustryDraftLibrary(beta)?.drafts.structural;
assert.ok(alphaOpen && betaOpen, "Both project drafts must be readable through the production localStorage adapter");
assert.equal(alphaOpen.revision, 1);
assert.deepEqual(alphaOpen.form, alphaLegacy);
assert.deepEqual(betaOpen.form, legacy);
assert.equal(structuralFingerprint(betaOpen.form), "3e4378741155504c");
for (const name of ["modalStudy", "steelMemberCheck", "concreteMember"]) {
  assert.equal(Object.hasOwn(structuralFormSchema.parse(alphaOpen.form), name), false);
}

const alphaNext = structuralFormSchema.parse({ ...studyFixture(), ...alphaOpen.form });
alphaNext.modalStudy.floors[0].massKg = "4000";
const stale = structuredClone(alphaNext);
stale.modalStudy.floors[0].massKg = "9000";
const betaNext = structuralFormSchema.parse({ ...studyFixture(), ...betaOpen.form });
betaNext.steelMemberCheck.memberId = "B-ST-7";
const competingRevision = tabB.readIndustryDraftLibrary(alpha).drafts.structural.revision;
const results = await Promise.allSettled([
  tabA.saveIndustryDraft(alpha, "structural", alphaOpen.revision, alphaNext, null),
  tabB.saveIndustryDraft(alpha, "structural", competingRevision, stale, null),
  tabB.saveIndustryDraft(beta, "structural", betaOpen.revision, betaNext, null),
  tabB.saveIndustryDraft(alpha, "roofing", 0, { reference: "Synthetic roof sibling" }, null),
]);
assert.deepEqual(results.map(result => result.status), ["fulfilled", "rejected", "fulfilled", "fulfilled"]);
assert.match(results[1].reason.message, /changed in another window/);
assert.deepEqual(results[0].value, { revision: 2, generation: null });
assert.deepEqual(results[2].value, { revision: 2, generation: null });
assert.deepEqual(results[3].value, { revision: 1, generation: null });
const immutableBeta = local.get(betaKey);
const reloaded = await openAdapter("reload");
assert.notEqual(reloaded.readIndustryDraftLibrary, tabA.readIndustryDraftLibrary);
const alphaSlot = reloaded.readIndustryDraftLibrary(alpha).drafts.structural;
assert.deepEqual(alphaSlot.form, alphaNext);
assert.deepEqual(reloaded.readIndustryDraftLibrary(beta).drafts.structural.form, betaNext);
assert.equal(reloaded.readIndustryDraftLibrary(alpha).revision, 3);
const afterReopen = structuredClone(alphaSlot.form);
afterReopen.concreteMember.memberId = "A-PC-41";
assert.deepEqual(await tabB.saveIndustryDraft(alpha, "structural", alphaSlot.revision, afterReopen, null), { revision: 3, generation: null });
const archivedRaw = local.get(alphaKey);

// Capture the actual adapter bytes, parse a fresh archive import, and obtain the production
// planner's local mutation. Apply that one address to memory and challenge an open old session.
const job = { ...createDefaultJob("2026-12-04T00:00:00Z"), id: alpha };
const archive = await captureProjectBackup(job, "Synthetic structural storage", {
  records: async id => ({ ...emptyBackupRecords(), industryDrafts: local.get("xray.industry-drafts.v1:" + id) }),
  currentJob: () => job,
  plan: () => assert.fail("No original plan in this synthetic job"),
  photo: () => assert.fail("No original photo in this synthetic job"),
});
const { parseProjectBackup } = await import("../../../src/studio/projectBackup.ts?fresh-import");
const imported = await parseProjectBackup(JSON.stringify(archive));
assert.equal(imported.records.industryDrafts, archivedRaw);
const generation = "c70a1e4e-0e80-4e18-9ccc-a69f9aa42a59";
const mutations = await planRestoreMutations(imported, false, async (store, key) =>
  key === FENCING_JOB_STORAGE_KEY ? JSON.stringify(job) : store === "local" ? local.get(key) ?? null : null, generation);
const mutation = mutations.find(item => item.key === alphaKey);
assert.equal(mutation.storage, "local");
assert.equal(mutation.before, archivedRaw);
assert.deepEqual(JSON.parse(mutation.after), { ...JSON.parse(archivedRaw), generation });
local.set(mutation.key, mutation.after);
await assert.rejects(tabA.saveIndustryDraft(alpha, "structural", 3, stale, null), /restored or replaced/);
assert.equal(local.get(alphaKey), mutation.after);
assert.throws(() => tabA.parseIndustryDraftLibrary(mutation.after, beta), /another project/);

const restored = (await openAdapter("after-import")).readIndustryDraftLibrary(alpha);
assert.deepEqual(restored.drafts.structural, { revision: 3, form: afterReopen });
assert.deepEqual(restored.drafts.roofing, { revision: 1, form: { reference: "Synthetic roof sibling" } });
assert.equal(restored.revision, 4);
assert.equal(restored.generation, generation);
assert.equal(local.get(betaKey), immutableBeta);
const betaLibrary = reloaded.readIndustryDraftLibrary(beta);
assert.deepEqual(betaLibrary.drafts, { structural: { revision: 2, form: betaNext } });
assert.equal(betaLibrary.revision, 2);
const alphaForm = structuralFormSchema.parse(restored.drafts.structural.form);
const betaForm = structuralFormSchema.parse(betaLibrary.drafts.structural.form);
const record = form => buildStructuralCalculationRecord(form, calculateStructuralForm(form));
assert.equal(record(alphaForm).review.status, "reviewed");
assert.equal(structuralFingerprint(alphaForm), alphaLegacy.review.fingerprint);
assert.equal(structuralFingerprint(betaForm), "3e4378741155504c");
const scheduleChange = structuredClone(alphaForm);
scheduleChange.members[0].length.value = "3";
assert.equal(record(scheduleChange).review.status, "review-out-of-date");
for (const [form, expectedPeriod] of [[alphaForm, 2 * Math.PI], [betaForm, Math.PI]]) {
  const modal = evaluateModalStudy(form.modalStudy);
  assert.equal(modal.ok, true);
  assert.ok(Math.abs(modal.modes[0].periodS - expectedPeriod) < 1e-13);
}
assert.deepEqual([...local.keys()].sort(), [alphaKey, betaKey].sort());
assert.equal(session.size, 0);
assert.deepEqual(writes.map(write => write.name), Array(6).fill("localStorage"));
for (const [key, expectedRequests, expectedWrites] of [[alphaKey, 6, 4], [betaKey, 2, 2]]) {
  assert.equal(requests.filter(item => item === key).length, expectedRequests);
  assert.equal(writes.filter(write => write.key === key).length, expectedWrites);
}
console.log("PASS 8 exclusive requests, 6 localStorage writes, 0 sessionStorage writes; stale revision and generation both refused.");
console.log("PASS alpha library/structural/roofing 4/3/1; mass 4000 kg, steel ST-24, concrete A-PC-41, period 2*pi s.");
console.log("PASS beta library/structural 2/2; mass 1000 kg, steel B-ST-7, concrete PC-14, period pi s.");
console.log("PASS archive import and planned local generation replacement; fingerprints", alphaLegacy.review.fingerprint, structuralFingerprint(betaForm));
