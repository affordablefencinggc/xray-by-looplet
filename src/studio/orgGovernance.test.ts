import test from "node:test";
import assert from "node:assert/strict";
import {
  applyTemplateUpgrade,
  buildAuthorizedNotification,
  CUSTOM_FIELDS_BUNDLE_SCHEMA,
  exportCustomFieldBundle,
  importCustomFieldBundle,
  previewTemplateUpgrade,
  publishOrgTemplateRevision,
  validateCustomFieldRecord,
  type CustomFieldDef,
  type CustomFieldRecord,
  type OrgTemplate,
  type ProjectTaskRecord,
  type ProjectTemplatePin,
} from "./orgGovernance.ts";

const FIELD_DEFS: readonly CustomFieldDef[] = [
  { key: "fireRating", label: "Fire rating", type: "enum", required: true, options: ["FRL 60/60/60", "FRL 120/120/120"] },
  { key: "heightMm", label: "Height (mm)", type: "number", required: true },
  { key: "notes", label: "Notes", type: "text", required: false },
];

test("A-13: custom field validation enforces required fields, finite numbers, enum options, and classification codes", () => {
  const valid: CustomFieldRecord = {
    id: "rec-1",
    classification: { system: "Uniclass", code: "Pr_20_85_32_30", title: "Barrier post" },
    values: { fireRating: "FRL 60/60/60", heightMm: 0 },
  };
  assert.deepEqual(validateCustomFieldRecord(FIELD_DEFS, valid), { ok: true });

  const invalid = validateCustomFieldRecord(FIELD_DEFS, {
    id: "rec-bad",
    classification: { system: "Uniclass", code: "   ", title: "Barrier" },
    values: { fireRating: "INVALID_OPTION", heightMm: Number.NaN },
  });
  assert.equal(invalid.ok, false);
  if (!invalid.ok) {
    assert.ok(invalid.errors.some((e) => /Classification code/i.test(e)));
    assert.ok(invalid.errors.some((e) => /fireRating/.test(e)));
    assert.ok(invalid.errors.some((e) => /heightMm/.test(e)));
  }

  const missingReq = validateCustomFieldRecord(FIELD_DEFS, {
    id: "rec-missing",
    classification: { system: "NATSPEC", code: "0221", title: "Fencing" },
    values: { notes: "Optional only" },
  });
  assert.equal(missingReq.ok, false);
  if (!missingReq.ok) {
    assert.equal(missingReq.errors.length, 2);
  }
});

test("A-13: custom field JSON bundle export/import round-trips valid data and refuses invalid or missing-required bundles", () => {
  const records: readonly CustomFieldRecord[] = [
    {
      id: "rec-1",
      classification: { system: "Omniclass", code: "23-13 35 11", title: "Metal post" },
      values: { fireRating: "FRL 120/120/120", heightMm: 1800, notes: "Zone A" },
    },
  ];
  const json = exportCustomFieldBundle(FIELD_DEFS, records);
  const imported = importCustomFieldBundle(json);
  assert.equal(imported.ok, true);
  if (imported.ok) {
    assert.equal(imported.bundle.schema, CUSTOM_FIELDS_BUNDLE_SCHEMA);
    assert.equal(imported.bundle.records.length, 1);
    assert.equal(imported.bundle.records[0].values.heightMm, 1800);
  }

  const corruptedJson = importCustomFieldBundle("{bad json");
  assert.equal(corruptedJson.ok, false);

  const missingRequiredJson = JSON.stringify({
    schema: CUSTOM_FIELDS_BUNDLE_SCHEMA,
    definitions: FIELD_DEFS,
    records: [
      records[0],
      {
        id: "rec-2",
        classification: { system: "Uniclass", code: "Pr_20_85_32_30", title: "Post" },
        values: { notes: "Missing fireRating and heightMm" },
      },
    ],
  });
  const refused = importCustomFieldBundle(missingRequiredJson);
  assert.equal(refused.ok, false);
  if (!refused.ok) {
    assert.ok(refused.errors.some((e) => e.includes("rec-2")));
  }
});

test("A-14: immutable template revisions leave pinned projects untouched until explicit upgrade apply", () => {
  const tpl1: OrgTemplate = {
    templateId: "tpl-1",
    name: "Standard Commercial",
    revisions: [
      {
        revision: 1,
        createdAt: "2026-12-01T00:00:00Z",
        note: "Initial",
        defaults: { wallHeightMm: 1800, defaultUnit: "mm", taxRatePct: 10 },
      },
    ],
  };
  const pin1: ProjectTemplatePin = {
    projectId: "proj-a",
    templateId: "tpl-1",
    pinnedRevision: 1,
    appliedDefaults: { wallHeightMm: 1800, defaultUnit: "mm", taxRatePct: 10 },
  };

  const tpl2 = publishOrgTemplateRevision(
    tpl1,
    { wallHeightMm: 2100, defaultUnit: "m", taxRatePct: 15 },
    "Rev 2 metric heights",
    "2026-12-06T00:00:00Z",
  );
  assert.equal(tpl1.revisions.length, 1);
  assert.equal(tpl2.revisions.length, 2);
  assert.equal(tpl2.revisions[1].revision, 2);
  // Existing pin untouched
  assert.equal(pin1.pinnedRevision, 1);
  assert.equal(pin1.appliedDefaults.wallHeightMm, 1800);

  const preview = previewTemplateUpgrade(pin1, tpl2);
  assert.equal(preview.hasUpgrade, true);
  assert.equal(preview.currentRevision, 1);
  assert.equal(preview.targetRevision, 2);
  assert.equal(preview.diffs.length, 3);
  // Preview does not mutate pin
  assert.equal(pin1.pinnedRevision, 1);

  const upgradedPin = applyTemplateUpgrade(pin1, tpl2, 2);
  assert.equal(pin1.pinnedRevision, 1);
  assert.equal(upgradedPin.pinnedRevision, 2);
  assert.equal(upgradedPin.appliedDefaults.wallHeightMm, 2100);
  assert.equal(upgradedPin.appliedDefaults.defaultUnit, "m");
  assert.equal(upgradedPin.appliedDefaults.taxRatePct, 15);
});

test("V-08: role/ownership-scoped notification enforces non-empty IDs and strips confidential fields", () => {
  const task: ProjectTaskRecord = {
    taskId: "T-10",
    title: "Install acoustic panels",
    assigneeId: "installer-07",
    scopeSummary: "South boundary 1800mm",
    dueDate: "2026-12-20",
    internalMarginAud: 3200,
    executiveAuditNote: "Confidential supplier rebate 14%",
  };

  const emptyViewer = buildAuthorizedNotification(task, "   ", "task-owner-installer");
  assert.equal(emptyViewer.authorized, false);
  assert.equal(emptyViewer.payload, null);
  assert.equal(emptyViewer.reason, "Task assignee and recipient ID are required.");

  const emptyAssignee = buildAuthorizedNotification({ ...task, assigneeId: "" }, "installer-07", "estimator");
  assert.equal(emptyAssignee.authorized, false);
  assert.equal(emptyAssignee.reason, "Task assignee and recipient ID are required.");

  const guest = buildAuthorizedNotification(task, "guest-1", "unauthorized-guest");
  assert.equal(guest.authorized, false);
  assert.equal(guest.payload, null);

  const wrongOwner = buildAuthorizedNotification(task, "installer-99", "task-owner-installer");
  assert.equal(wrongOwner.authorized, false);
  assert.equal(wrongOwner.payload, null);

  const owner = buildAuthorizedNotification(task, " installer-07 ", "task-owner-installer");
  assert.equal(owner.authorized, true);
  if (owner.authorized) {
    assert.deepEqual(owner.redactedFields, ["internalMarginAud", "executiveAuditNote"]);
    assert.equal("internalMarginAud" in owner.payload, false);
    assert.equal("executiveAuditNote" in owner.payload, false);
    assert.equal(owner.payload.taskId, "T-10");
  }

  const estimator = buildAuthorizedNotification(task, "est-01", "estimator");
  assert.equal(estimator.authorized, true);
  if (estimator.authorized) {
    assert.deepEqual(estimator.redactedFields, ["executiveAuditNote"]);
    assert.equal("internalMarginAud" in estimator.payload, true);
    if ("internalMarginAud" in estimator.payload) {
      assert.equal(estimator.payload.internalMarginAud, 3200);
    }
    assert.equal("executiveAuditNote" in estimator.payload, false);
  }
});

test("A-13 regression: exportCustomFieldBundle rejects duplicate record IDs and validateCustomFieldRecord rejects array values", () => {
  const rec: CustomFieldRecord = {
    id: "rec-dup",
    classification: { system: "Uniclass", code: "Pr_20_85_32_30", title: "Barrier post" },
    values: { fireRating: "FRL 60/60/60", heightMm: 1800 },
  };
  assert.throws(() => exportCustomFieldBundle(FIELD_DEFS, [rec, rec]), /Duplicate record ID/i);

  const optionalOnly: readonly CustomFieldDef[] = [{ key: "notes", label: "Notes", type: "text", required: false }];
  const arrayValues = validateCustomFieldRecord(optionalOnly, {
    id: "rec-arr",
    classification: { system: "Uniclass", code: "Pr_20_85_32_30", title: "Barrier post" },
    values: [] as unknown as Record<string, string | number>,
  });
  assert.equal(arrayValues.ok, false);
});

test("V-08 regression: buildAuthorizedNotification fails closed for unrecognized runtime viewerRole", () => {
  const task: ProjectTaskRecord = {
    taskId: "T-10",
    title: "Install acoustic panels",
    assigneeId: "installer-07",
    scopeSummary: "South boundary 1800mm",
    dueDate: "2026-12-20",
    internalMarginAud: 3200,
    executiveAuditNote: "Confidential supplier rebate 14%",
  };
  const unknownRole = buildAuthorizedNotification(task, "guest-1", "unknown-role" as unknown as Parameters<typeof buildAuthorizedNotification>[2]);
  assert.equal(unknownRole.authorized, false);
  assert.equal(unknownRole.payload, null);
});
