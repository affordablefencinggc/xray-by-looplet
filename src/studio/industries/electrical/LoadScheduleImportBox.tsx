import { safeErrorText } from "../../../lib/credentialShapes";
import { useId, useState } from "react";
import {
  LOAD_IMPORT_COLUMNS, MAX_LOAD_IMPORT_CHARS, OPTIONAL_LOAD_IMPORT_COLUMNS, importSourceName, parseLoadScheduleCsv,
  type ImportedLoad, type ImportedWay,
} from "./loadScheduleImport.ts";
import { nextPastedCsvName } from "./csvTable.ts";
import { isUploadDisabled } from "../../demo/engineerDemoMode";

/**
 * N-02 and N-07: paste or upload a plain CSV of circuit loads and board ways. One row is one circuit: its board, its way, its connected
 * load and optionally a diversity. If any row is wrong nothing is imported. Imported rows land in the same lists as typed ones, with
 * their file and line as the source reference of each value, and are judged by the same load schedule, board schedule and join.
 */
export function LoadScheduleImportBox({ existingLoadSources, existingAssignmentCount, onImport }: {
  existingLoadSources: readonly string[];
  existingAssignmentCount: number;
  onImport: (loads: ImportedLoad[], ways: ImportedWay[]) => void;
}) {
  const id = useId();
  const [text, setText] = useState("");
  const [fileName, setFileName] = useState("");
  const [message, setMessage] = useState<{ ok: boolean; lines: string[] } | null>(null);
  if (isUploadDisabled()) return null;
  const read = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > MAX_LOAD_IMPORT_CHARS) { setText(""); setFileName(""); setMessage({ ok: false, lines: [`${importSourceName(file.name)} is larger than ${MAX_LOAD_IMPORT_CHARS.toLocaleString("en-AU")} characters, which is more than this import reads. Nothing was imported.`] }); return; }
    setText(await file.text());
    setFileName(importSourceName(file.name));
    setMessage(null);
  };
  const run = () => {
    const result = parseLoadScheduleCsv(text, { fileName: fileName || nextPastedCsvName(existingLoadSources), existingLoadSources, existingAssignmentCount });
    if (!result.ok) { setMessage({ ok: false, lines: result.problems }); return; }
    onImport(result.loads, result.ways);
    setText(""); setFileName("");
    setMessage({ ok: true, lines: [result.sentence] });
  };
  return <fieldset className="industry-import" data-load-schedule-import>
    <legend>Import circuit loads and board ways from a CSV</legend>
    <p className="industry-note">Columns: {LOAD_IMPORT_COLUMNS.join(", ")}; optionally {OPTIONAL_LOAD_IMPORT_COLUMNS.join(", ")}. One row is one circuit: its board, way and connected load in kW. Missing phase columns on older files become not stated, never guessed. A blank diversity means not supplied; a blank or Unknown load or way is refused, never read as zero or 1. Equipment details need a device, rating, rating source and revision together. Pasted batches get a distinct source name such as pasted CSV 1, pasted CSV 2; uploaded files keep their file name. If any row is wrong nothing is imported. Boards and way counts are still entered by you. This table uses no standard or column aliases.</p>
    <label htmlFor={`${id}-csv`}>Circuit loads CSV (paste)<textarea id={`${id}-csv`} rows={5} spellCheck={false} value={text} onChange={(event) => { setText(event.target.value); setFileName(""); }} /></label>
    <label htmlFor={`${id}-file`}>Or upload a loads CSV file<input id={`${id}-file`} type="file" accept=".csv,text/csv,text/plain" onChange={(event) => { void read(event.target.files?.[0]); event.target.value = ""; }} /></label>
    <div className="industry-actions"><button type="button" disabled={text.trim() === ""} onClick={run}>Import circuit loads</button></div>
    <div role="status" aria-live="polite" data-load-import-status={message ? (message.ok ? "imported" : "refused") : undefined}>
      {message && (message.ok ? <p>{safeErrorText(message.lines[0], "")}</p> : <ul>{message.lines.map((line, index) => <li key={index}>{safeErrorText(line, "")}</li>)}</ul>)}
    </div>
  </fieldset>;
}
