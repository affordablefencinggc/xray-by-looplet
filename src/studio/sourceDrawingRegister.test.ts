import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { describe, it } from "node:test";
import {
  createDefaultJob,
  fencingJobSchema,
  parseFencingJob,
  type DocumentRevision,
  type FencingJob,
  type SourceDrawingRecord,
  type SourceDrawingRevisionEntry,
} from "./domain.ts";
import {
  applySourceDrawingRegisterCommand,
  sourceDrawingRevisionStatus,
  unregisteredSourceDocumentIds,
} from "./sourceDrawingRegisterModel.ts";

const NOW = "2026-10-18T00:00:00.000Z";

function syntheticSource(id: string, content = `synthetic drawing bytes for ${id}`): {
  bytes: Uint8Array;
  document: DocumentRevision;
} {
  const bytes = new TextEncoder().encode(content);
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  return {
    bytes,
    document: {
      id,
      name: `${id}.svg`,
      kind: "svg" as const,
      importedAt: NOW,
      pageCount: 1,
      sha256,
      source: "web" as const,
    },
  };
}

function jobWithSources(
  ...documents: DocumentRevision[]
): FencingJob {
  const job = createDefaultJob(NOW);
  job.id = "synthetic-job";
  job.documents = [job.documents[0], ...documents];
  job.activeDocumentId = documents[0]?.id ?? job.documents[0].id;
  return fencingJobSchema.parse(job);
}

function jobWithProjectId(jobId: string, ...documents: DocumentRevision[]): FencingJob {
  return fencingJobSchema.parse({ ...jobWithSources(...documents), id: jobId });
}

function revision(
  documentId: string,
  sourceSha256: string,
  patch: Partial<SourceDrawingRevisionEntry> = {},
): SourceDrawingRevisionEntry {
  return {
    documentId,
    sourceSha256,
    revisionLabel: null,
    issueDateText: null,
    metadataConfirmed: false,
    supersedesDocumentId: null,
    ...patch,
  };
}

function drawing(
  id: string,
  revisions: SourceDrawingRevisionEntry[],
  currentDocumentId: string | null = revisions[0]?.documentId ?? null,
): SourceDrawingRecord {
  return {
    id,
    title: `Synthetic drawing ${id}`,
    drawingNumber: null,
    discipline: null,
    revisions,
    currentDocumentId,
  };
}

function withRegister(job: FencingJob, drawings: SourceDrawingRecord[]): FencingJob {
  return { ...job, sourceDrawingRegister: { schemaVersion: 1, drawings } };
}

function registerDocument(job: FencingJob, documentId: string): FencingJob {
  return applySourceDrawingRegisterCommand(
    job,
    {
      type: "register-document",
      documentId,
      title: "  Synthetic boundary plan  ",
      drawingNumber: "  A-101  ",
      discipline: "  Architectural  ",
      revisionLabel: "  P1  ",
      issueDateText: "  2026-01-02  ",
    },
    NOW,
  );
}

describe("source drawing register", () => {
  it("keeps legacy v2 jobs parseable and lists their imported sources as unregistered", () => {
    const first = syntheticSource("plan-a");
    const second = syntheticSource("plan-b");
    const job = jobWithSources(first.document, second.document);

    const parsed = parseFencingJob(JSON.stringify(job));
    assert.equal(parsed.schemaVersion, 2);
    assert.equal(parsed.sourceDrawingRegister, undefined);
    assert.deepEqual([...unregisteredSourceDocumentIds(parsed)].sort(), ["plan-a", "plan-b"]);
  });

  it("registers a hashed imported source and rejects sample, unknown, unhashed, or assigned sources", () => {
    const imported = syntheticSource("plan-a");
    const unhashed = { ...syntheticSource("plan-unhashed").document, sha256: null };
    const job = jobWithSources(imported.document, unhashed);
    const registered = registerDocument(job, imported.document.id);
    const parsed = fencingJobSchema.parse(registered);
    const record = parsed.sourceDrawingRegister!.drawings[0];

    assert.equal(record.title, "Synthetic boundary plan");
    assert.equal(record.drawingNumber, "A-101");
    assert.equal(record.discipline, "Architectural");
    assert.deepEqual(record.revisions, [
      revision(imported.document.id, imported.document.sha256!, {
        revisionLabel: "P1",
        issueDateText: "2026-01-02",
      }),
    ]);
    assert.equal(record.currentDocumentId, imported.document.id);
    assert.equal(sourceDrawingRevisionStatus(record, imported.document.id), "needs-review");
    assert.deepEqual([...unregisteredSourceDocumentIds(parsed)], ["plan-unhashed"]);

    assert.throws(() => registerDocument(job, "doc-sample"));
    assert.throws(() => registerDocument(job, "missing-plan"));
    assert.throws(() => registerDocument(job, unhashed.id));
    assert.throws(() => registerDocument(registered, imported.document.id));
  });

  it("confirms metadata and classifies only an explicitly linked current revision chain", () => {
    const a = syntheticSource("plan-a");
    const b = syntheticSource("plan-b");
    const c = syntheticSource("plan-c");
    let job = jobWithSources(a.document, b.document, c.document);
    job = registerDocument(job, a.document.id);
    const drawingId = job.sourceDrawingRegister!.drawings[0].id;

    job = applySourceDrawingRegisterCommand(
      job,
      {
        type: "confirm-revision",
        drawingId,
        documentId: a.document.id,
        revisionLabel: "P1",
        issueDateText: "2026-01-02",
        confirmed: true,
      },
      NOW,
    );
    assert.equal(
      sourceDrawingRevisionStatus(job.sourceDrawingRegister!.drawings[0], a.document.id),
      "current",
    );

    job = applySourceDrawingRegisterCommand(
      job,
      {
        type: "add-revision",
        drawingId,
        documentId: b.document.id,
        supersedesDocumentId: a.document.id,
        revisionLabel: "P2",
        issueDateText: "2026-02-03",
      },
      NOW,
    );
    let record = job.sourceDrawingRegister!.drawings[0];
    assert.equal(record.revisions[1].supersedesDocumentId, a.document.id);
    assert.equal(record.currentDocumentId, a.document.id);
    assert.equal(sourceDrawingRevisionStatus(record, a.document.id), "needs-review");

    job = applySourceDrawingRegisterCommand(
      job,
      {
        type: "confirm-revision",
        drawingId,
        documentId: b.document.id,
        revisionLabel: "P2",
        issueDateText: "2026-02-03",
        confirmed: true,
      },
      NOW,
    );
    record = job.sourceDrawingRegister!.drawings[0];
    assert.equal(sourceDrawingRevisionStatus(record, a.document.id), "needs-review");
    assert.equal(sourceDrawingRevisionStatus(record, b.document.id), "needs-review");

    job = applySourceDrawingRegisterCommand(
      job,
      { type: "set-current", drawingId, documentId: b.document.id },
      NOW,
    );
    record = job.sourceDrawingRegister!.drawings[0];
    assert.equal(sourceDrawingRevisionStatus(record, a.document.id), "superseded");
    assert.equal(sourceDrawingRevisionStatus(record, b.document.id), "current");

    job = applySourceDrawingRegisterCommand(
      job,
      {
        type: "add-revision",
        drawingId,
        documentId: c.document.id,
        supersedesDocumentId: b.document.id,
        revisionLabel: "P3",
        issueDateText: "2026-03-04",
      },
      NOW,
    );
    job = applySourceDrawingRegisterCommand(
      job,
      {
        type: "confirm-revision",
        drawingId,
        documentId: c.document.id,
        revisionLabel: "P3",
        issueDateText: "2026-03-04",
        confirmed: true,
      },
      NOW,
    );
    job = applySourceDrawingRegisterCommand(
      job,
      { type: "set-current", drawingId, documentId: c.document.id },
      NOW,
    );
    record = fencingJobSchema.parse(job).sourceDrawingRegister!.drawings[0];
    assert.deepEqual(
      record.revisions.map((item) => item.supersedesDocumentId),
      [null, a.document.id, b.document.id],
    );
    assert.equal(sourceDrawingRevisionStatus(record, a.document.id), "superseded");
    assert.equal(sourceDrawingRevisionStatus(record, b.document.id), "superseded");
    assert.equal(sourceDrawingRevisionStatus(record, c.document.id), "current");
  });

  it("leaves unlinked, branched, and incomplete lineages in needs-review", () => {
    const a = syntheticSource("plan-a");
    const b = syntheticSource("plan-b");
    const c = syntheticSource("plan-c");
    const job = jobWithSources(a.document, b.document, c.document);
    const confirmed = (id: string, hash: string, supersedesDocumentId: string | null = null) =>
      revision(id, hash, { metadataConfirmed: true, supersedesDocumentId });

    const unlinked = drawing(
      "unlinked",
      [confirmed(a.document.id, a.document.sha256!), confirmed(b.document.id, b.document.sha256!)],
      b.document.id,
    );
    assert.equal(
      fencingJobSchema.parse(withRegister(job, [unlinked])).sourceDrawingRegister!.drawings.length,
      1,
    );
    assert.equal(sourceDrawingRevisionStatus(unlinked, b.document.id), "current");
    assert.equal(sourceDrawingRevisionStatus(unlinked, a.document.id), "needs-review");

    const branch = drawing(
      "branch",
      [
        confirmed(a.document.id, a.document.sha256!),
        confirmed(b.document.id, b.document.sha256!, a.document.id),
        confirmed(c.document.id, c.document.sha256!, a.document.id),
      ],
      b.document.id,
    );
    assert.equal(sourceDrawingRevisionStatus(branch, a.document.id), "needs-review");
    assert.equal(sourceDrawingRevisionStatus(branch, b.document.id), "needs-review");

    const missingPredecessor = drawing(
      "missing",
      [
        confirmed(a.document.id, a.document.sha256!),
        confirmed(b.document.id, b.document.sha256!, "missing-plan"),
      ],
      b.document.id,
    );
    assert.equal(sourceDrawingRevisionStatus(missingPredecessor, a.document.id), "needs-review");
  });

  it("validates register identity, source hashes, and revision references at the job boundary", () => {
    const a = syntheticSource("plan-a");
    const b = syntheticSource("plan-b");
    const job = jobWithSources(a.document, b.document);
    const aRevision = revision(a.document.id, a.document.sha256!);
    const bRevision = revision(b.document.id, b.document.sha256!);
    const parse = (drawings: SourceDrawingRecord[]) =>
      fencingJobSchema.parse(withRegister(job, drawings));

    const exact = parse([drawing("drawing-a", [aRevision])]);
    assert.deepEqual(exact.sourceDrawingRegister, {
      schemaVersion: 1,
      drawings: [drawing("drawing-a", [aRevision])],
    });

    const invalidRegisters: SourceDrawingRecord[][] = [
      [drawing("duplicate", [aRevision]), drawing("duplicate", [bRevision])],
      [drawing("duplicate-document", [aRevision, { ...aRevision }])],
      [drawing("drawing-a", [aRevision]), drawing("drawing-b", [{ ...aRevision }])],
      [drawing("hash-mismatch", [revision(a.document.id, b.document.sha256!)])],
      [drawing("foreign-document", [revision("other-project-plan", a.document.sha256!)])],
      [drawing("dangling-current", [aRevision], "missing-plan")],
      [
        drawing("dangling-link", [
          revision(a.document.id, a.document.sha256!, { supersedesDocumentId: "missing-plan" }),
        ]),
      ],
      [
        drawing("family-a", [
          revision(a.document.id, a.document.sha256!, { supersedesDocumentId: b.document.id }),
        ]),
        drawing("family-b", [bRevision]),
      ],
      [
        drawing("self-link", [
          revision(a.document.id, a.document.sha256!, { supersedesDocumentId: a.document.id }),
        ]),
      ],
      [
        drawing("cycle", [
          revision(a.document.id, a.document.sha256!, { supersedesDocumentId: b.document.id }),
          revision(b.document.id, b.document.sha256!, { supersedesDocumentId: a.document.id }),
        ]),
      ],
    ];
    for (const invalid of invalidRegisters) assert.throws(() => parse(invalid));

    const extraRegisterField = {
      ...withRegister(job, [drawing("extra-field", [aRevision])]),
      sourceDrawingRegister: {
        schemaVersion: 1,
        drawings: [drawing("extra-field", [aRevision])],
        extra: true,
      },
    };
    assert.throws(() => fencingJobSchema.parse(extraRegisterField));

    const sampleReference = drawing("sample-source", [revision("doc-sample", "a".repeat(64))]);
    assert.throws(() => fencingJobSchema.parse(withRegister(job, [sampleReference])));
  });

  it("validates repeated document IDs within each project against that project's own bytes", () => {
    const projectOneSource = syntheticSource("shared-plan", "project one synthetic bytes");
    const projectTwoSource = syntheticSource("shared-plan", "project two synthetic bytes");
    assert.notEqual(projectOneSource.document.sha256, projectTwoSource.document.sha256);

    const projectOne = withRegister(jobWithProjectId("synthetic-project-one", projectOneSource.document), [
      drawing("shared-drawing", [revision("shared-plan", projectOneSource.document.sha256!)]),
    ]);
    const projectTwo = withRegister(jobWithProjectId("synthetic-project-two", projectTwoSource.document), [
      drawing("shared-drawing", [revision("shared-plan", projectTwoSource.document.sha256!)]),
    ]);

    assert.equal(
      fencingJobSchema.parse(projectOne).sourceDrawingRegister!.drawings[0].revisions[0]
        .sourceSha256,
      projectOneSource.document.sha256,
    );
    assert.equal(
      fencingJobSchema.parse(projectTwo).sourceDrawingRegister!.drawings[0].revisions[0]
        .sourceSha256,
      projectTwoSource.document.sha256,
    );
    assert.throws(() =>
      fencingJobSchema.parse(
        withRegister(jobWithProjectId("synthetic-project-one", projectOneSource.document), [
          drawing("shared-drawing", [revision("shared-plan", projectTwoSource.document.sha256!)]),
        ]),
      ),
    );
    assert.throws(() =>
      fencingJobSchema.parse(
        withRegister(jobWithProjectId("synthetic-project-two", projectTwoSource.document), [
          drawing("shared-drawing", [revision("shared-plan", projectOneSource.document.sha256!)]),
        ]),
      ),
    );
  });
});
