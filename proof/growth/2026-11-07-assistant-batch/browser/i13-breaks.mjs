// The deliberate breaks for the I-13 expected-red runs. Each is ONE edit of ONE single-occurrence anchor; the harness applies it, waits until the dev server serves the edited module,
// runs the named group and case(s) at both sizes, requires EXACTLY the declared checks to fail, then puts the file back byte for byte (git blob hash compared, `git status -- src` empty).
// `expectFail` was written from reading the code before any run: a break that applies a change when the person cancels must change what is stored, so the three storage checks of that
// case fail and nothing else.
const storageChecks = (id, extra = []) => [id + "-storage-unchanged", id + "-storage-unchanged-late", ...extra];
export const BREAKS = {
  "geojson-applies-despite-cancel": { file: "src/studio/architect/ArchitectCadExchange.tsx", from: "      if (!(await confirm(message))) return;", to: "      await confirm(message);",
    groups: ["design"], only: ["geojson-valid-cancel"], expectFail: storageChecks("geojson-valid-cancel", ["geojson-valid-cancel-design-record-bytes-unchanged"]) },
  "landxml-applies-despite-cancel": { file: "src/studio/architect/ArchitectCadExchange.tsx", from: "      if (!(await confirm(summary, detail))) return;", to: "      await confirm(summary, detail);",
    groups: ["design"], only: ["landxml-valid-cancel"], expectFail: storageChecks("landxml-valid-cancel", ["landxml-valid-cancel-design-record-bytes-unchanged"]) },
  "design-restore-applies-despite-cancel": { file: "src/studio/architect/ArchitectWorkspace.tsx", from: "                if (!accepted) return;", to: "                void accepted;",
    groups: ["design"], only: ["restore-valid-cancel"], expectFail: storageChecks("restore-valid-cancel", ["restore-valid-cancel-design-record-bytes-unchanged"]) },
  "backup-import-stores-before-review": { file: "src/studio/ProjectBackups.tsx", from: "      setPreview({ projectId, value, imported: true, label: value.name });", to: "      await storeProjectBackup(value); setPreview({ projectId, value, imported: true, label: value.name });",
    groups: ["projectlib"], only: ["backup-valid-cancel-import"], expectFail: storageChecks("backup-valid-cancel-import") },
  "ncc-keeps-the-orphan-original": { file: "src/studio/assistant/nccLibrary.ts", from: "const document = await discardStoredOriginalOnFailure(LIBRARY, stored.id, async () => {", to: "const document = await (async (_p: string, _i: string, work: () => Promise<NccDocument>) => work())(LIBRARY, stored.id, async () => {",
    groups: ["assistant"], only: ["ncc-pdf-header-broken"], expectFail: storageChecks("ncc-pdf-header-broken") },
  // 2026-11-07 (this copy only): the assistant batch hook removed. Without it the first file is stored and the sentence has no "No file from this selection was saved." ending.
  "assistant-batch-hook-removed": { file: "src/studio/LiveAssistant.tsx", from: "        await assertAssistantBatchStorable(Array.from(files));", to: "        // hook removed",
    groups: ["assistant"], only: ["assistant-mixed-batch"], expectFail: ["assistant-mixed-batch-refused-in-words", "assistant-mixed-batch-no-file-stored", "assistant-mixed-batch-storage-unchanged", "assistant-mixed-batch-storage-unchanged-late"] },
  "electrical-applies-on-file-choose": { file: "src/studio/industries/electrical/LoadScheduleImportBox.tsx", from: "    setText(await file.text());",
    to: "    { const t = await file.text(); setText(t); const r = parseLoadScheduleCsv(t, { fileName: importSourceName(file.name), existingLoadSources, existingAssignmentCount }); if (r.ok) onImport(r.loads, r.ways); }",
    groups: ["electrical"], only: ["electrical-loads-valid-not-applied"], expectFail: storageChecks("electrical-loads-valid-not-applied") },
};
