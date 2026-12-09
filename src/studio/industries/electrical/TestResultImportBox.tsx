import { safeErrorText } from "../../../lib/credentialShapes";
import { useId, useState } from "react";
import { IMPORT_COLUMNS, MAX_IMPORT_CHARS, OPTIONAL_IMPORT_COLUMNS, importSourceName, parseTestResultCsv, type ImportedTestResult } from "./testResultImport.ts";
import { nextPastedCsvName } from "./csvTable.ts";
import { isUploadDisabled } from "../../demo/engineerDemoMode";

/**
 * N-14: paste or upload a plain CSV of test results into the test records section. The file is checked in plain sentences; if any
 * row is wrong nothing is imported. Imported results land in the same list as typed ones and are judged by the same handover check.
 */
export function TestResultImportBox({ existingResultIds, existingSources, onImport }: { existingResultIds: readonly string[]; existingSources: readonly string[]; onImport: (rows: ImportedTestResult[]) => void }) {
  const id = useId();
  const [text, setText] = useState("");
  const [fileName, setFileName] = useState("");
  const [testedBy, setTestedBy] = useState("");
  const [message, setMessage] = useState<{ ok: boolean; lines: string[] } | null>(null);
  if (isUploadDisabled()) return null;
  const read = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > MAX_IMPORT_CHARS) { setText(""); setFileName(""); setMessage({ ok: false, lines: [`${importSourceName(file.name)} is larger than ${MAX_IMPORT_CHARS.toLocaleString("en-AU")} characters, which is more than this import reads. Nothing was imported.`] }); return; }
    setText(await file.text());
    setFileName(importSourceName(file.name));
    setMessage(null);
  };
  const run = () => {
    const result = parseTestResultCsv(text, { fileName: fileName || nextPastedCsvName(existingSources), testedBy, existingResultIds });
    if (!result.ok) { setMessage({ ok: false, lines: result.problems }); return; }
    onImport(result.rows);
    setText(""); setFileName("");
    setMessage({ ok: true, lines: [result.sentence] });
  };
  return <fieldset className="industry-import" data-test-result-import>
    <legend>Import test results from a CSV</legend>
    <p className="industry-note">Columns: {IMPORT_COLUMNS.join(", ")}; optionally {OPTIONAL_IMPORT_COLUMNS.join(", ")}. Values are read as written and are never converted. A blank or Unknown value is refused, not read as zero. If any row is wrong nothing is imported. This reads a table you supply: it uses no tester format and is not a certificate.</p>
    <label htmlFor={`${id}-csv`}>Test results CSV (paste)<textarea id={`${id}-csv`} rows={5} spellCheck={false} value={text} onChange={(event) => { setText(event.target.value); setFileName(""); }} /></label>
    <label htmlFor={`${id}-file`}>Or upload a CSV file<input id={`${id}-file`} type="file" accept=".csv,text/csv,text/plain" onChange={(event) => { void read(event.target.files?.[0]); event.target.value = ""; }} /></label>
    <label htmlFor={`${id}-by`}>Tested by for rows without a tester column<input id={`${id}-by`} value={testedBy} onChange={(event) => setTestedBy(event.target.value)} /></label>
    <div className="industry-actions"><button type="button" disabled={text.trim() === ""} onClick={run}>Import test results</button></div>
    <div role="status" aria-live="polite" data-test-import-status={message ? (message.ok ? "imported" : "refused") : undefined}>
      {message && (message.ok ? <p>{safeErrorText(message.lines[0], "")}</p> : <ul>{message.lines.map((line, index) => <li key={index}>{safeErrorText(line, "")}</li>)}</ul>)}
    </div>
  </fieldset>;
}
