import { useEffect, useRef, useState } from "react";
import { useStudio } from "../store.ts";
import { createBrowserPlanStore } from "../documents.ts";
import type { PlanContentStore } from "../documentContract.ts";
import type { ArchitectProject, ArchitectExternalReference } from "./model.ts";
import {
  checkArchitectExternalReferences,
  linkArchitectExternalReference,
  relinkArchitectExternalReference,
  type ExternalReferenceReport,
} from "./externalReferences.ts";
import "./externalReferences.css";

export function ArchitectExternalReferences({
  project,
  onProjectChange,
  confirm,
  onError,
}: {
  project: ArchitectProject;
  onProjectChange: (project: ArchitectProject) => boolean;
  confirm: (message: string) => Promise<boolean>;
  onError: (message: string) => void;
}) {
  const [report, setReport] = useState<ExternalReferenceReport | null>(null);
  const [checking, setChecking] = useState(true);
  const [checkGeneration, setCheckGeneration] = useState(0);
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [failure, setFailure] = useState("");
  const latest = useRef(project);
  const mounted = useRef(true);
  const generation = useRef(0);
  const store = useRef<PlanContentStore | null>(null);
  if (!store.current) store.current = createBrowserPlanStore();
  latest.current = project;

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  useEffect(() => {
    let live = true;
    setReport(null);
    setChecking(true);
    void checkArchitectExternalReferences(project).then((next) => {
      if (live && mounted.current && latest.current.id === project.id && latest.current.revision === project.revision)
        setReport(next);
    }).catch((error) => {
      if (live && mounted.current && latest.current.id === project.id && latest.current.revision === project.revision) {
        const message = error instanceof Error ? error.message : String(error);
        setFailure(message);
      }
    }).finally(() => {
      if (live && mounted.current && latest.current.id === project.id && latest.current.revision === project.revision)
        setChecking(false);
    });
    return () => { live = false; };
  }, [project.id, project.revision, checkGeneration]);

  useEffect(() => {
    generation.current += 1;
    setBusy(null);
    setNotice("");
    setFailure("");
    setReport(null);
    setChecking(true);
  }, [project.id]);

  const visibleReport = report?.projectId === project.id ? report : null;
  const references = project.externalReferences ?? [];

  function assertCurrent(snapshot: ArchitectProject, operation?: number) {
    if (
      !mounted.current ||
      latest.current.id !== snapshot.id ||
      latest.current.revision !== snapshot.revision ||
      (operation !== undefined && generation.current !== operation) ||
      useStudio.getState().job.id !== snapshot.id
    ) throw Error("The active design changed while the file was being read. Choose the source again for the current design.");
  }

  function saveReferences(snapshot: ArchitectProject, nextReferences: ArchitectExternalReference[], operation: number) {
    assertCurrent(snapshot, operation);
    const next = structuredClone(snapshot);
    next.externalReferences = nextReferences;
    if (!onProjectChange(next)) throw Error("The external reference was not saved. The stored design is unchanged.");
  }

  async function discardNewSource(projectId: string, reference: ArchitectExternalReference) {
    try { await store.current!.remove(projectId, reference.revision.id); } catch { /* The link is still guarded by the saved project record. */ }
  }

  function reportFailure(error: unknown, operation: number) {
    if (generation.current !== operation) return;
    const message = error instanceof Error ? error.message : String(error);
    setFailure(message);
    setNotice("");
    onError(message);
  }

  async function linkFile(file: File) {
    const snapshot = project;
    const operation = ++generation.current;
    setBusy("new"); setFailure(""); setNotice("");
    try {
      const reference = await linkArchitectExternalReference(
        snapshot.id,
        file,
        store.current!,
        () => assertCurrent(snapshot, operation),
      );
      try {
        saveReferences(snapshot, [...(snapshot.externalReferences ?? []), reference], operation);
      } catch (error) {
        await discardNewSource(snapshot.id, reference);
        throw error;
      }
      if (generation.current === operation) setNotice(`Linked ${reference.revision.name} at SHA-256 ${reference.revision.sha256.slice(0, 12)}…. Its source bytes are stored in this browser.`);
      if (generation.current === operation) setCheckGeneration((value) => value + 1);
    } catch (error) { reportFailure(error, operation); }
    finally { if (generation.current === operation) setBusy(null); }
  }

  async function relinkFile(reference: ArchitectExternalReference, file: File) {
    const snapshot = project;
    const operation = ++generation.current;
    setBusy(reference.id); setFailure(""); setNotice("");
    try {
      const result = await relinkArchitectExternalReference(
        snapshot.id,
        reference,
        file,
        store.current!,
        () => assertCurrent(snapshot, operation),
        async (previous, next) => confirm(
          `${file.name} has different contents or identity from the saved ${previous.revision.name} revision (${previous.revision.sha256!.slice(0, 12)}…). Reload this linked reference as a new revision (${next.sha256!.slice(0, 12)}…)? The existing source bytes will be kept in this browser.`,
        ),
      );
      if (result.outcome === "cancelled") return;
      if (result.outcome === "reloaded" || result.outcome === "repaired") {
        try {
          saveReferences(
            snapshot,
            (snapshot.externalReferences ?? []).map((item) => item.id === reference.id ? result.reference : item),
            operation,
          );
        } catch (error) {
          await discardNewSource(snapshot.id, result.reference);
          throw error;
        }
        if (generation.current === operation) {
          setNotice(result.outcome === "repaired"
            ? `Repaired the stored ${result.reference.revision.name} source from the exact selected bytes at SHA-256 ${result.reference.revision.sha256!.slice(0, 12)}…. The conflicting source record was retained.`
            : `Reloaded ${result.reference.revision.name} as SHA-256 ${result.reference.revision.sha256!.slice(0, 12)}…. The previous source is retained in this browser.`);
        }
      } else {
        assertCurrent(snapshot, operation);
        setNotice(`Verified ${reference.revision.name} against the exact saved revision. Its source bytes are available in this browser.`);
      }
      if (generation.current === operation) setCheckGeneration((value) => value + 1);
    } catch (error) { reportFailure(error, operation); }
    finally { if (generation.current === operation) setBusy(null); }
  }

  async function removeReference(reference: ArchitectExternalReference) {
    const snapshot = project;
    if (!(await confirm(`Remove the ${reference.revision.name} external reference and its stored source bytes from this browser's project storage?`))) return;
    const operation = ++generation.current;
    setBusy(reference.id); setFailure(""); setNotice("");
    try {
      saveReferences(snapshot, (snapshot.externalReferences ?? []).filter((item) => item.id !== reference.id), operation);
      try {
        await store.current!.remove(snapshot.id, reference.revision.id);
        if (generation.current === operation) setNotice(`Removed ${reference.revision.name} and its stored source bytes from this browser.`);
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        if (generation.current === operation) setNotice(`Removed the ${reference.revision.name} link. Its unreferenced source bytes could not be cleared: ${message}`);
      }
      if (generation.current === operation) setCheckGeneration((value) => value + 1);
    } catch (error) { reportFailure(error, operation); }
    finally { if (generation.current === operation) setBusy(null); }
  }

  return (
    <section className="arch-external-references" aria-labelledby="arch-external-references-title">
      <h3 id="arch-external-references-title">External CAD references</h3>
      <p>
        Link PDF, DXF, DWG or SVG source files to this design. X-Ray stores their bytes and SHA-256 revisions in this browser's project storage; it does not retain a computer folder path. Select a file again to verify, re-link or reload it.
      </p>
      <label className="arch-file-button arch-external-add">
        Link external source
        <input
          type="file"
          accept=".pdf,.dxf,.dwg,.svg,application/pdf,application/dxf,image/svg+xml,application/acad"
          hidden
          disabled={busy !== null}
          onChange={(event) => {
            const file = event.currentTarget.files?.[0];
            event.currentTarget.value = "";
            if (file) void linkFile(file);
          }}
        />
      </label>
      <button type="button" disabled={checking || busy !== null} onClick={() => setCheckGeneration((value) => value + 1)}>
        Check again
      </button>
      {checking && <p role="status">Checking linked source files…</p>}
      {!checking && visibleReport && <p role="status">{visibleReport.summary}</p>}
      {visibleReport?.unavailable.length ? (
        <p className="arch-external-alert" role="alert">
          Sheet PDF exports and issue creation are blocked until every linked source is current. Re-link the matching source or reload the intended revision.
        </p>
      ) : null}
      {references.length === 0 ? (
        <p>No external sources are linked to this design.</p>
      ) : (
        <ul className="arch-external-list">
          {references.map((reference) => {
            const check = visibleReport?.entries.find((entry) => entry.id === reference.id);
            return (
              <li key={reference.id}>
                <div className="arch-external-metadata">
                  <strong>{reference.revision.name}</strong>
                  <small>
                    {reference.revision.kind.toUpperCase()} · {reference.sizeBytes.toLocaleString()} bytes · SHA-256 {reference.revision.sha256!.slice(0, 16)}…
                  </small>
                  <small>Imported {new Date(reference.revision.importedAt).toLocaleString()} · source record {reference.revision.id}</small>
                  <span className={`arch-external-status arch-external-status-${check?.status ?? "checking"}`}>
                    {check?.status ?? "Checking"}
                  </span>
                </div>
                <div className="arch-external-actions">
                  <label className="arch-file-button">
                    Verify / relink / reload
                    <input
                      type="file"
                      accept=".pdf,.dxf,.dwg,.svg,application/pdf,application/dxf,image/svg+xml,application/acad"
                      hidden
                      disabled={busy !== null}
                      onChange={(event) => {
                        const file = event.currentTarget.files?.[0];
                        event.currentTarget.value = "";
                        if (file) void relinkFile(reference, file);
                      }}
                    />
                  </label>
                  <button type="button" disabled={busy !== null} onClick={() => void removeReference(reference)}>
                    Remove reference
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {(notice || failure) && <p className={failure ? "arch-external-alert" : "arch-note"} role={failure ? "alert" : "status"}>{failure || notice}</p>}
    </section>
  );
}
