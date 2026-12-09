import { safeErrorText } from "../../../lib/credentialShapes";
import { useId, useState } from "react";
import { importSourceName, nextPastedCsvName } from "./csvTable.ts";
import { isUploadDisabled } from "../../demo/engineerDemoMode";

/**
 * A paste-or-upload box for one bounded CSV import. The parent supplies what the file is called in words and a `run` that parses the
 * text and, when it is good, applies it. If anything is wrong the parent returns the problem sentences and applies nothing.
 */
export function CsvImportBox({ marker, legend, note, pasteLabel, uploadLabel, buttonLabel, maxChars, existingSources, clearOnRefusal = false, run }: {
  /** A data attribute name that identifies this box and its status line, for example "board-import". */
  marker: string;
  legend: string;
  note: string;
  pasteLabel: string;
  uploadLabel: string;
  buttonLabel: string;
  maxChars: number;
  existingSources: readonly string[];
  /** For data that must not remain visible after a refused import. */
  clearOnRefusal?: boolean;
  run: (text: string, fileName: string) => { ok: boolean; lines: string[] };
}) {
  const id = useId();
  const [text, setText] = useState("");
  const [fileName, setFileName] = useState("");
  const [message, setMessage] = useState<{ ok: boolean; lines: string[] } | null>(null);
  if (isUploadDisabled()) return null;
  const read = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > maxChars) { setText(""); setFileName(""); setMessage({ ok: false, lines: [`${importSourceName(file.name)} is larger than ${maxChars.toLocaleString("en-AU")} characters, which is more than this import reads. Nothing was imported.`] }); return; }
    setText(await file.text());
    setFileName(importSourceName(file.name));
    setMessage(null);
  };
  const apply = () => {
    const result = run(text, fileName || nextPastedCsvName(existingSources));
    if (result.ok || clearOnRefusal) { setText(""); setFileName(""); }
    setMessage(result);
  };
  const boxProps = { [`data-${marker}`]: "" } as Record<string, string>;
  const statusProps = { [`data-${marker}-status`]: message ? (message.ok ? "imported" : "refused") : undefined } as Record<string, string | undefined>;
  return <fieldset className="industry-import" {...boxProps}>
    <legend>{legend}</legend>
    <p className="industry-note">{note}</p>
    <label htmlFor={`${id}-csv`}>{pasteLabel}<textarea id={`${id}-csv`} rows={5} spellCheck={false} value={text} onChange={(event) => { setText(event.target.value); setFileName(""); }} /></label>
    <label htmlFor={`${id}-file`}>{uploadLabel}<input id={`${id}-file`} type="file" accept=".csv,text/csv,text/plain" onChange={(event) => { void read(event.target.files?.[0]); event.target.value = ""; }} /></label>
    <div className="industry-actions"><button type="button" disabled={text.trim() === ""} onClick={apply}>{buttonLabel}</button></div>
    <div role="status" aria-live="polite" {...statusProps}>
      {message && (message.ok ? <p>{safeErrorText(message.lines[0], "")}</p> : <ul>{message.lines.map((line, index) => <li key={index}>{safeErrorText(line, "")}</li>)}</ul>)}
    </div>
  </fieldset>;
}
