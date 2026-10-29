import type { FencingJob } from "./domain";
import type { ReferencedFilesReport } from "./referencedFiles";
import "./referencedFiles.css";

const statusLabel = { present: "Stored and verified", missing: "Missing", mismatch: "Does not match", unreadable: "Could not be read" } as const;

/** I-10: every original file this project refers to, its status and what depends on it, shown in the Backups dialog before a package is saved. */
export function ReferencedFiles({ job, report, onCheck }: { job: FencingJob; report: ReferencedFilesReport | null; onCheck: () => void }) {
  const current = report?.projectId === job.id ? report : null;
  return (
    <section className="referenced-files" aria-label="Referenced files">
      <div className="referenced-files-head">
        <h3>Referenced files</h3>
        <button type="button" className="pill" onClick={onCheck}>Check again</button>
      </div>
      {!current && <p role="status">Checking the original files this project refers to...</p>}
      {current && <>
        <p role={current.missing.length ? "alert" : "status"} data-referenced-files={current.missing.length ? "problems" : "ok"}>{current.summary}</p>
        {current.entries.length > 0 && <ul>
          {current.entries.map((file) => (
            <li key={file.kind + file.id} data-reference={file.status} data-reference-name={file.name}>
              <strong>{file.name}</strong> <span className="referenced-files-kind">{file.kind === "plan" ? "drawing" : "photo"}</span> <span className="referenced-files-status">{statusLabel[file.status]}</span>
              <br /><small>{file.usedBy.length ? `Used by ${file.usedBy.join(", ")}.` : "Nothing in the project depends on it yet."}</small>
            </li>
          ))}
        </ul>}
      </>}
    </section>
  );
}
