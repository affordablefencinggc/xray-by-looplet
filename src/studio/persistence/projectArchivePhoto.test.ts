import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { unzipSync, zipSync } from "fflate";
import { createDefaultJob, type FencingJob } from "../domain.ts";
import { importPhotoFile } from "../evidence.ts";
import { backupDigest, captureProjectBackup, decodeBackupBytes, emptyBackupRecords, type BackupCapturePort } from "../projectBackup.ts";
import { archiveSealInput, canonicalJson } from "./portableArchive.ts";
import { createProjectArchive, parseProjectArchive } from "./projectArchive.ts";

/**
 * I-13: an archive the app itself exported from a project that holds a photo was refused when it was imported back ("Archive validation failed"):
 * captureProjectBackup writes `projectId` on a photo's asset entry, and the archive reader's asset schema was strict without that key. The other archive
 * suites all captured with `photo: async () => null`, so no test ever put a photo through createProjectArchive and parseProjectArchive.
 */
const encoder = new TextEncoder(), decoder = new TextDecoder();
const JPEG = new Uint8Array([255, 216, 255, 224, 0, 16, 74, 70, 73, 70, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0, 255, 217]);
async function projectWithPhoto() {
  const photo = await importPhotoFile(new File([JPEG], "Site.jpg", { type: "image/jpeg" }), 0);
  const job: FencingJob = { ...createDefaultJob(), photos: [photo.record] };
  const port: BackupCapturePort = { records: async () => emptyBackupRecords(), currentJob: () => job, plan: async () => null,
    photo: async (projectId, id) => id === photo.content.id ? { ...photo.content, projectId } : null };
  const backup = await captureProjectBackup(job, "Photo archive", port);
  return { job, photo, backup, archive: await createProjectArchive(backup, null) };
}
/** Re-seal the manifest after a test edits the archive's files, so only the edit under test can make the reader refuse it. */
async function reseal(files: Record<string, Uint8Array>) {
  const manifest = JSON.parse(decoder.decode(files["manifest.json"]));
  for (const entry of manifest.entries) if (files[entry.path]) {
    entry.sizeBytes = files[entry.path].length;
    entry.sha256 = await backupDigest(Uint8Array.from(files[entry.path]).buffer);
  }
  manifest.totalBytes = manifest.entries.reduce((n: number, e: { sizeBytes: number }) => n + e.sizeBytes, 0);
  manifest.sealSha256 = await backupDigest(archiveSealInput(manifest));
  files["manifest.json"] = encoder.encode(canonicalJson(manifest));
  return zipSync(files, { level: 0 });
}
async function withEditedAssets(archiveBytes: Uint8Array, edit: (asset: Record<string, unknown>) => void) {
  const files = unzipSync(archiveBytes), records = JSON.parse(decoder.decode(files["data/workspace.json"]));
  edit(records.assets[0]);
  files["data/workspace.json"] = encoder.encode(canonicalJson(records));
  return reseal(files);
}

describe("portable archive of a project that holds a photo", () => {
  it("is accepted by the reader and restores the photo's bytes (SHA-256 equal)", async () => {
    const { photo, backup, archive } = await projectWithPhoto();
    assert.equal(backup.assets.length, 1);
    assert.equal(backup.assets[0].projectId, backup.job.id, "the writer puts projectId on a photo's asset entry");
    const files = unzipSync(archive.bytes);
    assert.deepEqual(files["photos/0.bin"], JPEG, "the archive stores the photo's bytes verbatim");
    const parsed = await parseProjectArchive(archive.bytes);
    assert.deepEqual(parsed.backup, backup);
    const restored = new Uint8Array(decodeBackupBytes(parsed.backup.assets[0].bytesBase64));
    assert.deepEqual(restored, JPEG);
    assert.equal(await backupDigest(restored.buffer as ArrayBuffer), photo.record.sha256);
  });

  it("still refuses any OTHER unknown key in an asset entry", async () => {
    const { archive } = await projectWithPhoto();
    await assert.rejects(parseProjectArchive(await withEditedAssets(archive.bytes, (a) => { a.notes = "extra"; })), /./, "an unknown key is refused");
    await assert.rejects(parseProjectArchive(await withEditedAssets(archive.bytes, (a) => { a.projectIdentity = "x"; })), /./, "a near-miss key name is refused");
  });

  it("still refuses a projectId that is not text, or that names another project", async () => {
    const { archive } = await projectWithPhoto();
    await assert.rejects(parseProjectArchive(await withEditedAssets(archive.bytes, (a) => { a.projectId = 5; })), /./, "a number is refused");
    await assert.rejects(parseProjectArchive(await withEditedAssets(archive.bytes, (a) => { a.projectId = "another-project"; })), /different project/, "another project's id is refused");
  });

  it("the reader's asset schema names projectId once and nothing else new (pinned in the source)", () => {
    const source = readFileSync(new URL("./projectArchive.ts", import.meta.url), "utf8");
    const schema = source.slice(source.indexOf("const assetMetadata"), source.indexOf("const workspaceEnvelope"));
    assert.match(schema, /projectId: z\.string\(\)\.optional\(\)/);
    assert.match(schema, /\}\)\.strict\(\);/, "the schema stays strict");
  });
});
