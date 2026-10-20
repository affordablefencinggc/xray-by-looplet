import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { projectBackupAccessForProject, type BackupSummary, type StoredProjectBackup } from "./projectBackupStorage.ts";
import type { ProjectBackup } from "./projectBackup.ts";

function summary(id: string, jobId: string): BackupSummary {
  return {
    id,
    name: `Synthetic ${jobId} backup`,
    createdAt: "2026-10-20T00:00:00.000Z",
    storedAt: "2026-10-20T00:00:00.000Z",
    archived: false,
    revision: 1,
    sha256: "a".repeat(64),
    sizeBytes: 1,
    jobName: `Synthetic ${jobId}`,
    jobId,
    jobRevision: 1,
    plans: 0,
    photos: 0,
    records: [],
  };
}

function stored(value: BackupSummary): StoredProjectBackup {
  return {
    summary: value,
    value: { job: { id: value.jobId } } as ProjectBackup,
    serialized: `{"project":"${value.jobId}"}`,
  };
}

describe("project-scoped backup library access", () => {
  it("keeps synthetic Project A backups unavailable to Project B lists, inspection and download while Project A retains access", async () => {
    const projectA = summary("00000000-0000-4000-8000-0000000000a1", "synthetic-project-a");
    const projectB = summary("00000000-0000-4000-8000-0000000000b2", "synthetic-project-b");
    const values = new Map([[projectA.id, stored(projectA)], [projectB.id, stored(projectB)]]);
    const port = {
      list: async () => [projectA, projectB],
      read: async (id: string) => values.get(id)!,
    };

    const a = projectBackupAccessForProject(projectA.jobId, port);
    const b = projectBackupAccessForProject(projectB.jobId, port);

    assert.deepEqual((await b.list()).map(item => item.id), [projectB.id], "Project B cannot list Project A's backup");
    await assert.rejects(b.inspect(projectA.id), /different project/, "Project B cannot inspect Project A's backup");
    await assert.rejects(b.download(projectA.id), /different project/, "Project B cannot download Project A's backup");
    assert.equal((await a.inspect(projectA.id)).value.job.id, projectA.jobId, "Project A can inspect its own backup");
    assert.equal((await a.download(projectA.id)).serialized, '{"project":"synthetic-project-a"}', "Project A can download its own backup");
  });
});
