import { useState } from "react";
import { FENCING_JOB_STORAGE_KEY, LEGACY_FENCING_JOB_STORAGE_KEY } from "../persistence.ts";
import { DISCARD_ORIGINAL_CONFIRMATION, discardMigrationOriginal, readMigrationAudit, reverseProjectMigration } from "./migrationAudit.ts";

const slots = { main: FENCING_JOB_STORAGE_KEY, legacy: LEGACY_FENCING_JOB_STORAGE_KEY };
const statusText = { pending: "Upgrade started, not confirmed", applied: "Upgraded", reversed: "Reversed", "original-discarded": "Original discarded" } as const;

/** B-14: the upgrade history of the open project, with a guarded reversal and a confirmed discard of the original. */
export function MigrationAuditPanel({ projectId, busy }: { projectId: string; busy: boolean }) {
  const [version, setVersion] = useState(0), [message, setMessage] = useState(""), [needsConfirm, setNeedsConfirm] = useState(false), [typed, setTyped] = useState("");
  void version;
  let entries: ReturnType<typeof readMigrationAudit> = [];
  try { entries = readMigrationAudit(localStorage, projectId); } catch { entries = []; }
  if (!entries.length) return <p className="price-help" data-conditional-hint="upgrades">Project record upgrades: none yet. If an older project record is upgraded it is listed here, with a way to reverse it.</p>;
  const latest = entries[entries.length - 1];
  const refresh = () => setVersion(v => v + 1);
  const reverse = (discardLaterEdits: boolean) => {
    try {
      const result = reverseProjectMigration(localStorage, slots, projectId, new Date().toISOString(), { discardLaterEdits });
      if (!result.reversed) { setMessage(result.reason ?? "The upgrade could not be reversed."); setNeedsConfirm(/edited since/i.test(result.reason ?? "")); refresh(); return; }
      setMessage("Upgrade reversed. Reloading so the original record is loaded again."); window.location.reload();
    } catch (error) { setMessage(error instanceof Error ? error.message : "The upgrade could not be reversed."); }
  };
  const discard = () => {
    try { discardMigrationOriginal(localStorage, slots, projectId, typed, new Date().toISOString()); setTyped(""); setMessage("The original record was discarded. This upgrade can no longer be reversed."); refresh(); }
    catch (error) { setMessage(error instanceof Error ? error.message : "The original could not be discarded."); }
  };
  return <section className="price-review" aria-label="Project record upgrades">
    <h3>Project record upgrades</h3>
    <p className="price-help">When an older project record is upgraded, X-Ray keeps the original bytes and records what changed. You can reverse the latest upgrade while the original is kept; edits made after the upgrade are only discarded if you confirm, and they are archived first.</p>
    <ul>{entries.map(entry => <li key={entry.id} data-migration-status={entry.status}>
      <strong>{statusText[entry.status]}</strong> | schema {entry.fromVersion} to {entry.toVersion} | {entry.migratedAt}<br />
      <span className="price-help">Original SHA-256 <code>{entry.originalSha256}</code> ({entry.originalBytes} bytes) | result revision {entry.resultRevision}{entry.reversedAt ? ` | reversed ${entry.reversedAt}` : ""}{entry.discardedAt ? ` | original discarded ${entry.discardedAt}` : ""}{entry.laterEditsKey ? " | later edits archived" : ""}</span>
    </li>)}</ul>
    {latest.status === "applied" && <div className="price-actions">
      <button className="pill" disabled={busy} onClick={() => reverse(false)}>Reverse latest upgrade</button>
      {needsConfirm && <button className="pill" disabled={busy} onClick={() => reverse(true)}>Reverse and archive my later edits</button>}
    </div>}
    {latest.status === "applied" && <div className="price-actions">
      <label>Type {DISCARD_ORIGINAL_CONFIRMATION} to remove the original record<input aria-label="Discard original confirmation" value={typed} onChange={e => setTyped(e.target.value)} autoComplete="off" /></label>
      <button className="pill" disabled={busy || typed !== DISCARD_ORIGINAL_CONFIRMATION} onClick={discard}>Discard original permanently</button>
    </div>}
    {message && <p role="status">{message}</p>}
  </section>;
}
