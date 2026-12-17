import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import { createDefaultJob, type FencingJob } from "./domain.ts";
import { MAX_PLAN_PAGES } from "./documentContract.ts";
import { inspectPlanBytes } from "./documents.ts";
import { importPhotoFile } from "./evidence.ts";
import { captureDocumentWorkspace, restoreDocumentWorkspace } from "./documentWorkspaces.ts";
import { demonstration } from "./architect/model.ts";
import { createEmptyInventory } from "./construction/inventory.ts";
import { changeAuthoredSheets, reviewAuthoredSheetArchive } from "./architect/authoredSheetSet.ts";
import { createSheetLifecycle, changeSheetLifecycle, sheetSourceIdentity } from "./sheetLifecycle.ts";
import { emptyPriceBookLibrary } from "./pricing/priceBooks.ts";
import { BACKUP_EXCLUSIONS, BACKUP_FORMAT, backupContents, backupImportProblem, backupDigest, captureProjectBackup, decodeBackupBytes, emptyBackupRecords, parseProjectBackup, validateProjectBackup, type BackupCapturePort } from "./projectBackup.ts";
import { addModelIssueComment, createModelIssue, filterModelIssues, modelIssueArchive, modelIssueStorageKey, modelIssuesCsv, parseModelIssueArchive, readModelIssues, writeModelIssues } from "./modelIssues.ts";
import { createFederationRecord } from "./modelFederation.ts";
import { bcfIssueStorageKey, createBcfIssue, saveBcfIssues, storedBcfIssuesForBackup } from "./architect/bcfExchange.ts";
import { createLot412BenchmarkDraft, siteSurveyStorageKey, storedSiteSurveyForBackup } from "./architect/siteSurvey.ts";
import { validateBackedUpProjectMemory } from "./assistant/contextLogStore.ts";
import { ifcGlobalId } from "./architect/ifc.ts";
import { parseStoredModelViewRecord } from "./modelViewSnapshot.ts";
import { browserRestorePorts } from "./workspaceRestoreStorage.ts";
import {
  applySupportingDocumentRegisterCommand,
  getSupportingDocumentRequirementStatus,
} from "./supportingDocumentRegisterModel.ts";

function minimalPdf(pageCount: number) {
  const pages = Array.from({ length: pageCount }, (_, index) => {
    const id = index + 3;
    return `${id} 0 obj\n<< /Type /Page /Parent 2 0 R >>\nendobj`;
  });
  const kids = pages.map((_, index) => `${index + 3} 0 R`).join(" ");
  return new TextEncoder().encode([
    "%PDF-1.4", "1 0 obj", "<< /Type /Catalog /Pages 2 0 R >>", "endobj", "2 0 obj",
    `<< /Type /Pages /Kids [${kids}] /Count ${pageCount} >>`, "endobj", ...pages,
    "trailer", "<< /Root 1 0 R >>", "%%EOF",
  ].join("\n"));
}

async function fixture() {
  const first = await inspectPlanBytes({ name: "Site.svg", bytes: new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0L10 0"/></svg>'), source: "web" });
  const second = await inspectPlanBytes({ name: "Level.svg", bytes: new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"><circle r="10"/></svg>'), source: "web" });
  const photo = await importPhotoFile(new File([new Uint8Array([255,216,255,224,0,0,255,217])], "Site.jpg", { type: "image/jpeg" }), 0);
  let job: FencingJob = { ...createDefaultJob(), documents: [first.revision, second.revision], activeDocumentId: first.revision.id, photos: [photo.record] };
  job = restoreDocumentWorkspace(captureDocumentWorkspace(job, 0), second.revision);
  const records = emptyBackupRecords(); records.architecture = JSON.stringify(demonstration(job.id));
  const port: BackupCapturePort = { records: async () => structuredClone(records), currentJob: () => job,
    plan: async (projectId, revision) => { const b = projectId === job.id ? [first, second].find(p => p.binary.documentId === revision.id)?.binary : undefined;
      return b ? { ...b, projectId, bytes: new Uint8Array(b.bytes).buffer } : null; },
    photo: async (projectId, id) => id === photo.content.id ? { ...photo.content, projectId } : null };
  const value = await captureProjectBackup(job, "Tender issue A", port);
  return { value, job, records, port, first, second, photo };
}
/** A synthetic BCF topic store exactly as the Design review panel saves it for a project. */
function syntheticBcfStore(projectId: string): string {
  const project = demonstration(projectId), wall = project.walls[0]!, storage = new Map<string, string>();
  const issue = createBcfIssue(project, { guid: "9a21d0bf-80ef-4c56-9c5a-12aebfd2c0b1", viewpointGuid: "43c11d32-76c8-4788-b8e1-1d7f403c20b1",
    title: "Synthetic engineering hold", description: "Synthetic test topic.", topicType: "Issue", topicStatus: "Open",
    createdAt: "2026-12-16T05:20:00.000Z", createdBy: "X-Ray reviewer", componentRefs: [{ ifcGuid: ifcGlobalId(wall.id), elementId: wall.id, label: wall.name }] });
  saveBcfIssues(projectId, [issue], { getItem: key => storage.get(key) ?? null, setItem: (key, value) => { storage.set(key, value); } });
  return storage.get(bcfIssueStorageKey(projectId))!;
}
function recordedView(projectId: string, documentId: string, sourceSha256: string, annotation = "Check the north corner") {
  return JSON.stringify({
    schema: "xray.model-view/v3", projectId, documentId, sourceSha256,
    sceneId: "synthetic-scene", sceneSha256: "c".repeat(64),
    view: { wireframe: false, roof: true, cutaway: false, explode: false, plan: false, level: "all" },
    capturedAt: "2026-10-27T00:00:00.000Z", selection: "wall-a", annotation,
    camera: { projection: "perspective", position: [1, 2, 3], target: [0, 0, 0], up: [0, 1, 0], zoom: 1, near: 0.05, far: 100,
      projectionMatrix: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1] },
  });
}
describe("portable main workspace backups", () => {
  it("keeps v1, v2 and v3 packages readable while version-binding newer records", async () => {
    const { value } = await fixture();
    const legacy = structuredClone(value); legacy.format = "xray.workspace-backup/v1";
    delete legacy.records.sheetMetadata; delete legacy.records.priceBooks; delete legacy.records.industryDrafts; delete legacy.records.modelViews; delete legacy.records.modelIssues; delete legacy.records.modelFederation;
    assert.deepEqual(await parseProjectBackup(JSON.stringify(legacy)), legacy);
    await assert.rejects(validateProjectBackup({ ...legacy, records: { ...legacy.records, priceBooks: null } }), /require backup format v2/);
    const previousV2 = structuredClone(value); previousV2.format = "xray.workspace-backup/v2"; delete previousV2.records.modelViews; delete previousV2.records.modelIssues; delete previousV2.records.modelFederation;
    assert.deepEqual(await parseProjectBackup(JSON.stringify(previousV2)), previousV2);
    await assert.rejects(validateProjectBackup({ ...previousV2, records: { ...previousV2.records, modelViews: null } }), /require backup format v3 or later/);
    const previousV3 = structuredClone(value); previousV3.format = "xray.workspace-backup/v3"; delete previousV3.records.modelIssues; delete previousV3.records.modelFederation;
    assert.deepEqual(await parseProjectBackup(JSON.stringify(previousV3)), previousV3);
    await assert.rejects(validateProjectBackup({ ...previousV3, records: { ...previousV3.records, modelIssues: null } }), /require backup format v4/);
  });
  it("version-binds the saved model alignment, keeps it optional in v4 and refuses another project's or damaged one", async () => {
    const { value } = await fixture();
    const record = createFederationRecord(value.job.id, [
      { modelId: "designed", title: "Design", sourceSha256: "a".repeat(64), sceneSha256: "1".repeat(64), version: "rev A", discipline: "Architecture", units: "m", origin: [0, 0, 0], rotationDeg: [0, 0, 0] },
      { modelId: "caroline", title: "Caroline", sourceSha256: "b".repeat(64), sceneSha256: "2".repeat(64), version: "issue 1", discipline: "Structure", units: "m", origin: [30, 0.5, -8], rotationDeg: [0, 90, 0] }], "2026-10-30T10:00:00.000Z");
    assert.equal(emptyBackupRecords().modelFederation, null);
    value.records.modelFederation = JSON.stringify(record);
    assert.deepEqual(await parseProjectBackup(JSON.stringify(value)), value);
    assert.ok(backupContents(value).records.includes("modelFederation"));
    const earlierV4 = structuredClone(value); delete earlierV4.records.modelFederation;
    assert.deepEqual(await parseProjectBackup(JSON.stringify(earlierV4)), earlierV4, "a v4 package written before the alignment was backed up stays valid");
    for (const format of ["xray.workspace-backup/v3", "xray.workspace-backup/v2", "xray.workspace-backup/v1"] as const) {
      const older = structuredClone(value); older.format = format; delete older.records.modelIssues;
      if (format !== "xray.workspace-backup/v3") delete older.records.modelViews;
      if (format === "xray.workspace-backup/v1") { delete older.records.sheetMetadata; delete older.records.priceBooks; delete older.records.industryDrafts; }
      await assert.rejects(validateProjectBackup(older), /alignment.*backup format v4/i, format);
    }
    const wrongProject = structuredClone(value);
    wrongProject.records.modelFederation = JSON.stringify({ ...record, projectId: "another-project" });
    await assert.rejects(validateProjectBackup(wrongProject), /different project/);
    const damaged = structuredClone(value); damaged.records.modelFederation = "{not json";
    await assert.rejects(validateProjectBackup(damaged), /not valid JSON/);
  });
  it("carries BCF design-review topics: optional in v4, refused in older formats, another project's or a damaged store", async () => {
    const { value } = await fixture();
    const raw = syntheticBcfStore(value.job.id);
    assert.equal(storedBcfIssuesForBackup(value.job.id, { getItem: key => key === bcfIssueStorageKey(value.job.id) ? raw : null }), raw, "the stored text is carried unchanged");
    assert.equal(storedBcfIssuesForBackup(value.job.id, { getItem: () => null }), null);
    value.records.bcfIssues = raw;
    assert.deepEqual(await parseProjectBackup(JSON.stringify(value)), value);
    assert.ok(backupContents(value).records.includes("bcfIssues"));
    const earlierV4 = structuredClone(value); delete earlierV4.records.bcfIssues;
    assert.deepEqual(await parseProjectBackup(JSON.stringify(earlierV4)), earlierV4, "a v4 package written before BCF topics were backed up stays valid");
    const v3 = structuredClone(value); v3.format = "xray.workspace-backup/v3"; delete v3.records.modelIssues; delete v3.records.modelFederation;
    await assert.rejects(validateProjectBackup(v3), /BCF design-review topics require backup format v4/);
    const wrongProject = structuredClone(value); wrongProject.records.bcfIssues = syntheticBcfStore("another-project");
    await assert.rejects(validateProjectBackup(wrongProject), /different project/);
    assert.throws(() => storedBcfIssuesForBackup(value.job.id, { getItem: () => syntheticBcfStore("another-project") }), /different project/, "a backup never carries another project's topics");
    const damaged = structuredClone(value); damaged.records.bcfIssues = "{not json";
    await assert.rejects(validateProjectBackup(damaged), /not valid JSON/);
  });
  it("carries siteSurvey and projectMemory: optional in v4, refused in older formats, another project's or damaged", async () => {
    const { value } = await fixture();
    const surveyRaw = JSON.stringify(createLot412BenchmarkDraft(value.job.id));
    const memoryRaw = JSON.stringify({
      jobId: value.job.id,
      updatedAt: "2026-12-17T06:00:00.000Z",
      notes: ["Lot 412 RP214890"],
      projectNotes: ["35% max site cover (284.20 m²)", "6.4 m Tallowwood TPZ zero-works"],
    });
    assert.equal(storedSiteSurveyForBackup(value.job.id, { getItem: key => key === siteSurveyStorageKey(value.job.id) ? surveyRaw : null }), surveyRaw);
    assert.equal(validateBackedUpProjectMemory(memoryRaw, value.job.id)?.projectNotes?.length, 2);
    value.records.siteSurvey = surveyRaw;
    value.records.projectMemory = memoryRaw;
    assert.deepEqual(await parseProjectBackup(JSON.stringify(value)), value);
    assert.ok(backupContents(value).records.includes("siteSurvey"));
    assert.ok(backupContents(value).records.includes("projectMemory"));

    const earlierV4 = structuredClone(value);
    delete earlierV4.records.siteSurvey;
    delete earlierV4.records.projectMemory;
    assert.deepEqual(await parseProjectBackup(JSON.stringify(earlierV4)), earlierV4, "earlier v4 backups remain valid");

    const v3Survey = structuredClone(value);
    v3Survey.format = "xray.workspace-backup/v3";
    delete v3Survey.records.modelIssues; delete v3Survey.records.modelFederation; delete v3Survey.records.projectMemory;
    await assert.rejects(validateProjectBackup(v3Survey), /Site survey boundaries and covenant rules require backup format v4/);

    const v3Mem = structuredClone(value);
    v3Mem.format = "xray.workspace-backup/v3";
    delete v3Mem.records.modelIssues; delete v3Mem.records.modelFederation; delete v3Mem.records.siteSurvey;
    await assert.rejects(validateProjectBackup(v3Mem), /Project memory notes require backup format v4/);

    const wrongSurvey = structuredClone(value);
    wrongSurvey.records.siteSurvey = JSON.stringify(createLot412BenchmarkDraft("another-project"));
    await assert.rejects(validateProjectBackup(wrongSurvey), /different project/);

    const wrongMem = structuredClone(value);
    wrongMem.records.projectMemory = memoryRaw.replace(JSON.stringify(value.job.id), JSON.stringify("another-project"));
    await assert.rejects(validateProjectBackup(wrongMem), /different project/);
  });
  it("captures only validated recorded views bound to the backed-up project's current document hashes", async () => {
    const { value, first } = await fixture();
    value.records.modelViews = JSON.stringify([recordedView(value.job.id, first.revision.id, first.revision.sha256!)]);
    assert.deepEqual(await parseProjectBackup(JSON.stringify(value)), value);
    assert.ok(backupContents(value).records.includes("modelViews"));
    const wrongProject = structuredClone(value);
    wrongProject.records.modelViews = JSON.stringify([recordedView("another-project", first.revision.id, first.revision.sha256!)]);
    await assert.rejects(validateProjectBackup(wrongProject), /recorded model view/i);
    const wrongDrawing = structuredClone(value);
    wrongDrawing.records.modelViews = JSON.stringify([recordedView(value.job.id, "not-in-project", first.revision.sha256!)]);
    await assert.rejects(validateProjectBackup(wrongDrawing), /recorded model view/i);
    const wrongHash = structuredClone(value);
    wrongHash.records.modelViews = JSON.stringify([recordedView(value.job.id, first.revision.id, "d".repeat(64))]);
    await assert.rejects(validateProjectBackup(wrongHash), /recorded model view/i);
    const duplicate = structuredClone(value);
    duplicate.records.modelViews = JSON.stringify([recordedView(value.job.id, first.revision.id, first.revision.sha256!), recordedView(value.job.id, first.revision.id, first.revision.sha256!, "Duplicate")]);
    await assert.rejects(validateProjectBackup(duplicate), /duplicate recorded view/i);
  });
  it("keeps model issues bound to their exact saved view and preserves threaded comments", async () => {
    const { value, first } = await fixture();
    const view = parseStoredModelViewRecord(recordedView(value.job.id, first.revision.id, first.revision.sha256!), value.job.id, first.revision.id, first.revision.sha256!)!;
    const issue = createModelIssue({ projectId: value.job.id, title: 'North wall, "west"', author: "Alex Builder", dueDate: "2026-11-04",
      references: ["wall-a", "opening-b"], modelView: view }, { id: "issue-1", now: "2026-10-28T09:00:00.000Z" });
    assert.equal(issue.modelRevision, view.sceneSha256);
    assert.equal(issue.modelView, JSON.stringify(view));
    const threaded = addModelIssueComment([issue], issue.id, { author: "Sam Reviewer", text: "Check the door junction." },
      { id: "comment-1", now: "2026-10-28T09:05:00.000Z" });
    assert.deepEqual(threaded[0]!.comments.map(comment => [comment.author, comment.text]), [["Sam Reviewer", "Check the door junction."]]);
    assert.deepEqual(filterModelIssues(threaded, { query: "door", status: "open", sort: "due-ascending" }).map(item => item.id), [issue.id]);
    const archive = modelIssueArchive(value.job.id, threaded);
    assert.deepEqual(parseModelIssueArchive(archive, value.job.id), threaded);
    const csv = modelIssuesCsv(threaded);
    assert.ok(csv.includes('"title","author","status","dueDate","modelRevision","references","comments"'));
    assert.match(csv, /"North wall, ""west"""/);
    assert.throws(() => createModelIssue({ projectId: "other-project", title: "Wrong source", author: "Alex", references: [], modelView: view }, { id: "issue-2", now: "2026-10-28T09:00:00.000Z" }), /project/i);
    assert.throws(() => createModelIssue({ projectId: value.job.id, title: "Missing author", author: " ", references: [], modelView: view }, { id: "issue-3", now: "2026-10-28T09:00:00.000Z" }), /author/i);
    const store = new Map<string, string>();
    const storage = { getItem: (key: string) => store.get(key) ?? null, setItem: (key: string, raw: string) => { store.set(key, raw); } };
    assert.equal(modelIssueStorageKey(value.job.id), `xray:model-issues:v1:${value.job.id}`);
    assert.equal(writeModelIssues(storage, value.job.id, threaded), true);
    assert.deepEqual(readModelIssues(storage, value.job.id), threaded);
    assert.deepEqual(readModelIssues(storage, "another-project"), []);
  });
  it("backs up and restores model issues only with their matching project and model view", async () => {
    const { value, first } = await fixture();
    const view = parseStoredModelViewRecord(recordedView(value.job.id, first.revision.id, first.revision.sha256!), value.job.id, first.revision.id, first.revision.sha256!)!;
    const issue = createModelIssue({ projectId: value.job.id, title: "Door clearance", author: "Alex Builder", references: ["door-1"], modelView: view },
      { id: "issue-backup-1", now: "2026-10-28T09:00:00.000Z" });
    assert.equal(emptyBackupRecords().modelIssues, null);
    value.records.modelIssues = modelIssueArchive(value.job.id, [issue]);
    assert.deepEqual(await parseProjectBackup(JSON.stringify(value)), value);
    assert.ok(backupContents(value).records.includes("modelIssues"));
    const wrongProject = structuredClone(value);
    wrongProject.records.modelIssues = JSON.stringify({ format: "xray.model-issues/v1", projectId: "another-project", issues: [issue] });
    await assert.rejects(validateProjectBackup(wrongProject), /issue.*project/i);
    const wrongView = structuredClone(value);
    wrongView.records.modelIssues = JSON.stringify({ format: "xray.model-issues/v1", projectId: value.job.id,
      issues: [{ ...issue, modelView: issue.modelView.replace(value.job.id, "another-project") }] });
    await assert.rejects(validateProjectBackup(wrongView), /issue|view|project/i);
  });
  it("round-trips source-bound sheet organisation and job-bound pricing without accepting mismatched records", async () => {
    const { value, first } = await fixture();
    const identity = sheetSourceIdentity(value.job.id, first.revision)!;
    const sheets = changeSheetLifecycle(createSheetLifecycle(identity), { type: "rename", pageIndex: 0, name: "Tender cover" });
    value.records.sheetMetadata = JSON.stringify([sheets]);
    value.records.priceBooks = JSON.stringify(emptyPriceBookLibrary(value.job.id));
    assert.deepEqual(await parseProjectBackup(JSON.stringify(value)), value);
    assert.ok(backupContents(value).records.includes("sheetMetadata"));
    const wrongSheets = structuredClone(value);
    wrongSheets.records.sheetMetadata = JSON.stringify([{ ...sheets, identity: { ...identity, sha256: "0".repeat(64) } }]);
    await assert.rejects(validateProjectBackup(wrongSheets));
    const wrongPrices = structuredClone(value); wrongPrices.records.priceBooks = JSON.stringify(emptyPriceBookLibrary("other-job"));
    await assert.rejects(validateProjectBackup(wrongPrices));
  });
  it("round-trips two source documents, inactive-plan photo evidence and the full architectural design", async () => {
    const { value, first, photo } = await fixture();
    const restored = await parseProjectBackup(JSON.stringify(value));
    assert.deepEqual(restored, value);
    assert.equal(restored.job.photos.length, 0);
    assert.equal(backupContents(restored).plans, 2);
    assert.equal(backupContents(restored).photos, 1);
    assert.deepEqual(new Uint8Array(decodeBackupBytes(restored.assets.find(a => a.id === first.binary.documentId)!.bytesBase64)), first.binary.bytes);
    assert.equal(await backupDigest(decodeBackupBytes(restored.assets.find(a => a.id === photo.record.id)!.bytesBase64)), photo.record.sha256);
    assert.equal(JSON.parse(restored.records.architecture!).walls.length, 5);
  });
  it("captures and restores an explicitly confirmed source-drawing revision chain with its project", async () => {
    const { job, port, first } = await fixture();
    const secondRevision = await inspectPlanBytes({
      name: "Revision P2.svg",
      bytes: new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0L20 0"/></svg>'),
      source: "web",
    });
    const withRegister: FencingJob = {
      ...job,
      documents: [...job.documents, secondRevision.revision],
      sourceDrawingRegister: {
        schemaVersion: 1,
        drawings: [{
          id: "synthetic-drawing-family",
          title: "Synthetic boundary plan",
          drawingNumber: "A-101",
          discipline: "Architectural",
          revisions: [
            {
              documentId: first.revision.id,
              sourceSha256: first.revision.sha256!,
              revisionLabel: "P1",
              issueDateText: "2026-01-02",
              metadataConfirmed: true,
              supersedesDocumentId: null,
            },
            {
              documentId: secondRevision.revision.id,
              sourceSha256: secondRevision.revision.sha256!,
              revisionLabel: "P2",
              issueDateText: "2026-02-03",
              metadataConfirmed: true,
              supersedesDocumentId: first.revision.id,
            },
          ],
          currentDocumentId: secondRevision.revision.id,
        }],
      },
    };
    const registerPort: BackupCapturePort = {
      ...port,
      currentJob: () => withRegister,
      plan: async (projectId, revision) => {
        if (revision.id === secondRevision.revision.id) {
          return {
            ...secondRevision.binary,
            projectId,
            bytes: new Uint8Array(secondRevision.binary.bytes).buffer,
          };
        }
        return port.plan(projectId, revision);
      },
    };

    const captured = await captureProjectBackup(withRegister, "Synthetic revision pair", registerPort);
    const restored = await parseProjectBackup(JSON.stringify(captured));
    assert.deepEqual(restored.job.sourceDrawingRegister, withRegister.sourceDrawingRegister);
    assert.equal(restored.job.sourceDrawingRegister?.drawings[0]?.currentDocumentId, secondRevision.revision.id);
    assert.equal(restored.job.sourceDrawingRegister?.drawings[0]?.revisions[0]?.documentId, first.revision.id);
  });
  it("round-trips supporting-document evidence bound to the exact registered drawing issue", async () => {
    const { job, port, first, second } = await fixture();
    const drawingId = "synthetic-drawing-a101";
    const scopedJob: FencingJob = {
      ...job,
      sourceDrawingRegister: {
        schemaVersion: 1,
        drawings: [{
          id: drawingId,
          title: "Synthetic site plan",
          drawingNumber: "A-101",
          discipline: "Architectural",
          revisions: [{
            documentId: first.revision.id,
            sourceSha256: first.revision.sha256!,
            revisionLabel: "P1",
            issueDateText: "2026-01-02",
            metadataConfirmed: true,
            supersedesDocumentId: null,
          }],
          currentDocumentId: first.revision.id,
        }],
      },
    };
    const now = "2026-10-18T00:00:00.000Z";
    const required = applySupportingDocumentRegisterCommand(scopedJob, {
      type: "require-supporting-document",
      documentType: "geotechnical-report",
      label: "Synthetic ground report for A-101",
      scope: { kind: "drawings", drawingIds: [drawingId] },
    }, now);
    const registered = applySupportingDocumentRegisterCommand(required, {
      type: "register-supporting-document",
      documentId: second.revision.id,
      documentType: "geotechnical-report",
      title: "Synthetic A-101 ground report",
      scope: { kind: "drawings", drawingIds: [drawingId] },
      drawingReferences: [{ drawingId, sourceDocumentId: first.revision.id, sourceSha256: first.revision.sha256! }],
      note: "Synthetic backup round-trip record.",
    }, now);
    const entry = registered.supportingDocumentRegister!.entries[0]!;
    const linked = applySupportingDocumentRegisterCommand(registered, {
      type: "link-supporting-document-evidence",
      requirementId: registered.supportingDocumentRegister!.requirements[0]!.id,
      evidenceEntryIds: [entry.id],
    }, now);
    const complete = applySupportingDocumentRegisterCommand(linked, {
      type: "update-supporting-document",
      entryId: entry.id,
      documentType: entry.type,
      title: entry.title,
      reviewState: "confirmed-current",
      scope: entry.scope,
      drawingReferences: entry.drawingReferences,
      note: entry.note,
    }, now);
    const capturePort: BackupCapturePort = { ...port, currentJob: () => complete };
    const backup = await captureProjectBackup(complete, "Synthetic supporting evidence", capturePort);
    const restored = await parseProjectBackup(JSON.stringify(backup));

    assert.deepEqual(restored.job.supportingDocumentRegister, complete.supportingDocumentRegister);
    assert.deepEqual(restored.job.sourceDrawingRegister, complete.sourceDrawingRegister);
    assert.equal(restored.job.supportingDocumentRegister?.entries[0]?.sourceSha256, second.revision.sha256,
      "supporting document keeps the exact imported source hash");
    assert.equal(restored.job.supportingDocumentRegister?.entries[0]?.drawingReferences[0]?.sourceSha256, first.revision.sha256);
    assert.equal(getSupportingDocumentRequirementStatus(restored.job)[0]?.status, "satisfied");
  });
  it("preserves every authored sheet layout, active selection, managed order and archived sheet through capture and parsing", async () => {
    const { job, port, records } = await fixture();
    let design = changeAuthoredSheets(demonstration(job.id), { type: "add" });
    design = changeAuthoredSheets(design, { type: "rename", sheetId: design.sheetSet!.activeId, name: "Structural details" });
    design = changeAuthoredSheets(design, { type: "duplicate", sheetId: design.sheetSet!.activeId });
    design = changeAuthoredSheets(design, { type: "move", sheetId: design.sheetSet!.activeId, direction: -1 });
    design = changeAuthoredSheets(design, { type: "archive", review: reviewAuthoredSheetArchive(design, "legacy-sheet") });
    const original = JSON.stringify(design);
    const captured = await captureProjectBackup(job, "Drawing issue", { ...port, records: async () => ({ ...records, architecture: original }) });
    const parsed = await parseProjectBackup(JSON.stringify(captured));
    assert.equal(parsed.records.architecture, original);
    const restored = JSON.parse(parsed.records.architecture!);
    assert.deepEqual(restored, design);
    assert.ok(restored.sheetSet);
    assert.equal(restored.sheetSet.sheets.length, 3);
    assert.equal(restored.sheetSet.sheets[0].archived, true);
    assert.equal(restored.sheetSet.sheets[1].name, "Structural details copy");
    assert.deepEqual(restored.sheet, restored.sheetSet.sheets[1].layout);
    assert.equal(JSON.stringify(design), original);
    const invalid = structuredClone(parsed), wrongProjection = JSON.parse(original);
    wrongProjection.sheet.number = "Not the active layout";
    invalid.records.architecture = JSON.stringify(wrongProjection);
    await assert.rejects(validateProjectBackup(invalid), /Active drawing sheet does not match/);
  });
  it("refuses a missing inactive-plan photo instead of producing an incomplete backup", async () => {
    const { job, port } = await fixture();
    await assert.rejects(captureProjectBackup(job, "Incomplete", { ...port, photo: async () => null }), /Original photo.*missing/);
  });
  it("rejects missing plans, duplicate assets and unreferenced assets", async () => {
    const { value } = await fixture();
    await assert.rejects(validateProjectBackup({ ...value, assets: value.assets.slice(1) }), /exactly every/);
    await assert.rejects(validateProjectBackup({ ...value, assets: [...value.assets, value.assets[0]] }), /Duplicate/);
    const changed = structuredClone(value); changed.assets[0].id = "wrong-id";
    await assert.rejects(validateProjectBackup(changed), /Unreferenced/);
  });
  it("rejects modified source bytes, mismatched MIME types and page counts", async () => {
    const { value } = await fixture();
    const corrupt = structuredClone(value); corrupt.assets[0].sha256 = "0".repeat(64);
    await assert.rejects(validateProjectBackup(corrupt), /verification/);
    const mime = structuredClone(value); mime.assets[0].mimeType = "text/html";
    await assert.rejects(validateProjectBackup(mime), /verification/);
    const page = structuredClone(value); page.job.documents[0].pageCount = 2;
    await assert.rejects(validateProjectBackup(page), /verification/);
    const kind = structuredClone(value); kind.job.documents[0].kind = "pdf";
    await assert.rejects(validateProjectBackup(kind), /verification/);
  });
  it("rejects an oversized original before the restore port opens the IndexedDB asset store", async () => {
    const { value } = await fixture();
    const oversized = structuredClone(value);
    const original = oversized.job.documents[0]!;
    const inspected = await inspectPlanBytes({ name: "Site.pdf", bytes: minimalPdf(MAX_PLAN_PAGES + 1), source: "web" });
    inspected.revision.id = original.id;
    inspected.binary.documentId = original.id;
    oversized.job.documents[0] = inspected.revision;
    oversized.job.documentWorkspaces![original.id]!.sourceSha256 = inspected.binary.sha256;
    const asset = oversized.assets.find(item => item.kind === "plan" && item.id === original.id)!;
    asset.name = inspected.binary.name;
    asset.mimeType = inspected.binary.mimeType;
    asset.sha256 = inspected.binary.sha256;
    asset.bytesBase64 = Buffer.from(inspected.binary.bytes).toString("base64");

    const previousIndexedDb = Object.getOwnPropertyDescriptor(globalThis, "indexedDB");
    let opens = 0;
    Object.defineProperty(globalThis, "indexedDB", { configurable: true,
      value: { open: () => { opens++; throw Error("Unexpected IndexedDB access."); } } as unknown as IDBFactory });
    try {
      await assert.rejects(browserRestorePorts().ensureAssets(JSON.stringify(oversized)), new RegExp(`exceeds the ${MAX_PLAN_PAGES}-page storage limit`));
      assert.equal(opens, 0, "invalid backup must be rejected before the restore asset store opens");
    } finally {
      if (previousIndexedDb) Object.defineProperty(globalThis, "indexedDB", previousIndexedDb);
      else Reflect.deleteProperty(globalThis, "indexedDB");
    }
  });
  it("rejects invalid encoding, future formats and unexpected top-level data", async () => {
    const { value } = await fixture();
    assert.throws(() => decodeBackupBytes("abc!"), /base64/);
    assert.throws(() => decodeBackupBytes("Zh=="), /canonical/);
    await assert.rejects(validateProjectBackup({ ...value, format: "xray.workspace-backup/v99" }));
    await assert.rejects(validateProjectBackup({ ...value, accessToken: "must-not-be-accepted" }));
  });
  it("rejects another project's design and corrupt saved modules", async () => {
    const { value } = await fixture();
    const changed = structuredClone(value); changed.records.architecture = JSON.stringify(demonstration("other-job"));
    await assert.rejects(validateProjectBackup(changed), /different project/);
    changed.records.architecture = "{broken";
    await assert.rejects(validateProjectBackup(changed));
    changed.records.architecture = null; changed.records.components = "{}";
    await assert.rejects(validateProjectBackup(changed));
  });
  it("rejects a schema-valid component inventory belonging to another project", async () => {
    const { value } = await fixture();
    value.records.components = JSON.stringify(createEmptyInventory("another-synthetic-project"));
    await assert.rejects(validateProjectBackup(value), /Component inventory belongs to a different project/);
  });
  it("rejects changes to the job or another saved module during capture", async () => {
    const { job, port, records } = await fixture();
    await assert.rejects(captureProjectBackup(job, "Race", { ...port, currentJob: () => ({ ...job, name: "Changed" }) }), /changed while/);
    let count = 0;
    await assert.rejects(captureProjectBackup(job, "Race", { ...port, records: async () => ++count === 1 ? records : { ...records, architecture: null } }), /changed while/);
  });
  it("rejects a job change that completes during the final asynchronous module read", async () => {
    const { job, port, records } = await fixture();
    let liveJob = job, reads = 0;
    await assert.rejects(captureProjectBackup(job, "Late edit", { ...port, currentJob: () => liveJob, records: async () => {
      if (++reads === 2) { await Promise.resolve(); liveJob = { ...job, name: "Edited while checking records", revision: job.revision + 1 }; }
      return structuredClone(records);
    } }), /changed while/);
    assert.equal(reads, 2);
    assert.equal(liveJob.name, "Edited while checking records");
  });
  it("refuses a removed or silently changed original even when job and module records stay unchanged", async () => {
    const { job, port, first } = await fixture();
    for (const change of ["removed", "bytes", "metadata"] as const) {
      let reads = 0;
      await assert.rejects(captureProjectBackup(job, "Original race", { ...port, plan: async (projectId, revision) => {
        const content = await port.plan(projectId, revision);
        if (revision.id !== first.revision.id || ++reads !== 2 || !content) return content;
        if (change === "removed") return null;
        if (change === "metadata") return { ...content, name: "Renamed.svg" };
        const bytes = content.bytes.slice(0); new Uint8Array(bytes)[0] ^= 1;
        return { ...content, bytes }; // unchanged declared SHA must not hide modified bytes
      } }), /originals changed while/);
      assert.equal(reads, 2);
    }
  });
  it("rechecks inactive-document photo bytes before returning the package", async () => {
    const { job, port } = await fixture();
    assert.equal(job.photos.length, 0);
    let reads = 0;
    await assert.rejects(captureProjectBackup(job, "Evidence race", { ...port, photo: async (projectId, id, expected) => {
      const content = await port.photo(projectId, id, expected);
      if (++reads !== 2 || !content) return content;
      const bytes = content.bytes.slice(0); new Uint8Array(bytes)[0] ^= 1;
      return { ...content, bytes };
    } }), /originals changed while/);
    assert.equal(reads, 2);
  });
  it("does not conceal a stored original's wrong identity, kind or byte length", async () => {
    const { job, port, first } = await fixture();
    for (const change of [{ documentId: "another-document" }, { kind: "pdf" as const }, { sizeBytes: 1 }]) {
      await assert.rejects(captureProjectBackup(job, "Bad original", { ...port, plan: async (projectId, revision) => {
        const content = await port.plan(projectId, revision);
        return content && revision.id === first.revision.id ? { ...content, ...change } : content;
      } }), /metadata or identity verification/);
    }
    await assert.rejects(captureProjectBackup(job, "Bad evidence", { ...port, photo: async (projectId, id, expected) => {
      const content = await port.photo(projectId, id, expected); return content && { ...content, id: "another-photo" };
    } }), /identity verification/);
  });
  it("refuses plan bytes returned from a different project namespace", async () => {
    const { job, port, first } = await fixture();
    await assert.rejects(captureProjectBackup(job, "Wrong project content", { ...port,
      plan: async (projectId, revision) => {
        const content = await port.plan(projectId, revision);
        return content && revision.id === first.revision.id ? { ...content, projectId: "another-project" } : content;
      },
    }), /metadata or identity verification/);
  });
  it("accepts an empty job with clear zero-original coverage and trims its backup label", async () => {
    const job = createDefaultJob();
    const value = await validateProjectBackup({ format: BACKUP_FORMAT, name: "  Empty study  ", job,
      createdAt: new Date().toISOString(), records: emptyBackupRecords(), assets: [] });
    assert.equal(value.name, "Empty study"); assert.equal(backupContents(value).plans, 0);
    await assert.rejects(validateProjectBackup({ ...value, name: " " }));
  });
});

it("captures industry drafts, validates project identity and retains omitted legacy records", async () => {
  const { job, records, port } = await fixture();
  records.industryDrafts = JSON.stringify({ format: "xray.industry-drafts/1", projectId: job.id, revision: 2,
    drafts: { "quantity-surveying": { revision: 2, form: { items: [{ quantity: "0.1", evidence: "unverified" }] } } } });
  const backup = await captureProjectBackup(job, "Draft inputs", port);
  assert.equal(backup.records.industryDrafts, records.industryDrafts);
  assert.equal((await parseProjectBackup(JSON.stringify(backup))).records.industryDrafts, records.industryDrafts);
  const wrong = structuredClone(backup);
  wrong.records.industryDrafts = records.industryDrafts.replace(job.id, "different-project");
  await assert.rejects(validateProjectBackup(wrong), /another project/);
  delete backup.records.industryDrafts;
  assert.equal(Object.hasOwn((await parseProjectBackup(JSON.stringify(backup))).records, "industryDrafts"), false);
});

it("captures scopeChecklist N/A decisions in v4 backups, rejects malformed payloads, and preserves omitted legacy records", async () => {
  const { job, records, port } = await fixture();
  const scopeRaw = JSON.stringify({
    jobType: "house",
    overrides: {
      gas: { status: "na", note: "All-electric house", updatedAt: "2026-12-17T00:00:00.000Z" },
      solar: { status: "na", note: "Client supplied post-handover", updatedAt: "2026-12-17T00:00:00.000Z" },
    },
  });
  records.scopeChecklist = scopeRaw;
  const backup = await captureProjectBackup(job, "Scope checklist backup", port);
  assert.equal(backup.records.scopeChecklist, scopeRaw);
  assert.equal((await parseProjectBackup(JSON.stringify(backup))).records.scopeChecklist, scopeRaw);

  const bad = structuredClone(backup);
  bad.records.scopeChecklist = JSON.stringify({ jobType: "invalid-type", overrides: {} });
  await assert.rejects(validateProjectBackup(bad), /invalid jobType/i);

  const badOverride = structuredClone(backup);
  badOverride.records.scopeChecklist = JSON.stringify({ jobType: "house", overrides: { gas: { status: "priced" } } });
  await assert.rejects(validateProjectBackup(badOverride), /invalid/i);

  delete backup.records.scopeChecklist;
  assert.equal(Object.hasOwn((await parseProjectBackup(JSON.stringify(backup))).records, "scopeChecklist"), false);
});

// B-09: a backup restored into a fresh profile was measured in a real browser (proof/growth/2026-10-29-b09-complete-restore). Every record
// family the sender had and the recipient did not get is listed here with the words the Backups screen must use for it, so the
// "Not included" list cannot again leave out something a backup does not carry.
describe("B-09 the Not included list names every record family a backup leaves behind", () => {
  const leftBehind: Array<[family: string, words: RegExp]> = [
    ["assistant conversations (IndexedDB xray-chat-history-v1)", /assistant conversations/i],
    ["assistant context notes (IndexedDB xray-assistant-context-v1)", /context notes/i],
    ["assistant files (IndexedDB xray-assistant-files-v1)", /attached files/i],
    ["assistant task records (IndexedDB xray-governed-work-v1)", /task records/i],
    ["saved site models (IndexedDB xray-project-sites-v1)", /saved site models/i],
    ["framing defaults (xray:framing-defaults:v3:<id>)", /framing defaults/i],
    ["workspace colour and layout (xray:project-workspace-settings:v1:<id>, xray:top-row:v2:...)", /workspace colour/i],
    ["the last screen shown (xray:last-pane:v1:<id>, xray:design-mode:v1:<id>)", /last screen shown/i],
    ["3D view display settings (xray.model-section/v1, xray.model-visibility/v1)", /3D view display settings/i],
    ["the design's undo history (xray:architect:history:v1:<id>)", /undo history/i],
    ["project reference rates unless chosen in the restore review (xray:reference-price-sheet:v2:<id>)", /reference rates, unless you choose to restore them/i],
    ["source-model location notes and appearance settings", /location notes and appearance settings/i],
  ];
  for (const [family, words] of leftBehind) it(`names ${family}`, () => {
    assert.ok(BACKUP_EXCLUSIONS.some((line) => words.test(line)), `Not included must name ${family}: ${BACKUP_EXCLUSIONS.join(" | ")}`);
  });
});

// Q-12: a file that is not a backup, opened through Backups > Import backup, is refused in words, never with the parser's own sentence.
describe("Q-12 importing a file that is not a backup says so in words", () => {
  const refuse = async (text: string) => { try { await parseProjectBackup(text); } catch (error) { return backupImportProblem(error); } return "accepted"; };
  it("a text file named .json", async () => {
    const message = await refuse("hello, this is a shopping list");
    assert.equal(message, "This file is not an X-Ray backup package (it is not a backup file). Nothing was imported and your backups are unchanged.");
  });
  it("a JSON file that is not a backup", async () => {
    const message = await refuse(JSON.stringify({ hello: 1 }));
    assert.equal(message, "This file is not an X-Ray backup package X-Ray can read (it does not match the backup format). Nothing was imported and your backups are unchanged.");
  });
  it("an empty file", async () => {
    assert.match(await refuse(""), /^This file is not an X-Ray backup package \(it is not a backup file\)/);
  });
  it("a refusal that is already in plain words is kept", () => {
    assert.equal(backupImportProblem(Error("Backup exceeds the 200 MB package limit.")), "Backup exceeds the 200 MB package limit.");
  });
  it("never shows the parser's own sentence", async () => {
    for (const text of ["{", "[1,2", String.fromCharCode(0, 1), "<html></html>"]) {
      const message = await refuse(text);
      assert.doesNotMatch(message, /Unexpected|JSON|token|position|Zod|expected/i, text);
    }
  });
});
