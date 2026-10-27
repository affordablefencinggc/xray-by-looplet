import { useState } from "react";
import { FENCING_JOB_STORAGE_KEY, LEGACY_FENCING_JOB_STORAGE_KEY } from "../persistence.ts";
import { DISCARD_ORIGINAL_CONFIRMATION, discardMigrationOriginal, discardModuleOriginal, originalRetention, readMigrationAudit, reverseModuleMigration, reverseProjectMigration, type MigrationAuditEntry } from "./migrationAudit.ts";
import { describeRetention } from "./retention.ts";

const slots = { main: FENCING_JOB_STORAGE_KEY, legacy: LEGACY_FENCING_JOB_STORAGE_KEY };
const statusText = { pending: "Upgrade started, not confirmed", applied: "Upgraded", reversed: "Reversed", "original-discarded": "Original discarded" } as const;
const moduleNames: Record<string, string> = { "source-takeoff": "Source takeoff" };
const entryName = (entry: MigrationAuditEntry) => entry.kind === "module-record" ? moduleNames[entry.module ?? ""] ?? entry.module ?? "Module record" : "Project record";

/** B-14: the upgrade history of the open project (its record and its module records), with guarded reversals, a retention period for each kept original and a confirmed discard. */
export function MigrationAuditPanel({ projectId, busy }: { projectId: string; busy: boolean }) {
  const [version, setVersion] = useState(0), [message, setMessage] = useState(""), [confirmFor, setConfirmFor] = useState<string | null>(null), [typed, setTyped] = useState("");
  void version;
  let entries: ReturnType<typeof readMigrationAudit> = [];
  try { entries = readMigrationAudit(localStorage, projectId); } catch { entries = []; }
  if (!entries.length) return <p className="price-help" data-conditional-hint="upgrades">Project record upgrades: none yet. If an older project record is upgraded it is listed here, with a way to reverse it.</p>;
  const latestProject = [...entries].reverse().find(entry => entry.kind === "project-record");
  const now = new Date();
  const refresh = () => setVersion(v => v + 1);
  const fail = (error: unknown, fallback: string) => setMessage(error instanceof Error ? error.message : fallback);
  const reverse = (entry: MigrationAuditEntry, discardLaterEdits: boolean) => {
    try {
      const at = new Date().toISOString();
      const result = entry.kind === "module-record"
        ? reverseModuleMigration(localStorage, projectId, entry.id, at, { discardLaterEdits })
        : reverseProjectMigration(localStorage, slots, projectId, at, { discardLaterEdits });
      if (!result.reversed) { setMessage(result.reason ?? "The upgrade could not be reversed."); setConfirmFor(/edited since/i.test(result.reason ?? "") ? entry.id : null); refresh(); return; }
      setMessage("Upgrade reversed. Reloading so the original record is loaded again."); window.location.reload();
    } catch (error) { fail(error, "The upgrade could not be reversed."); }
  };
  const discard = (entry: MigrationAuditEntry) => {
    try {
      const at = new Date().toISOString();
      if (entry.kind === "module-record") discardModuleOriginal(localStorage, projectId, entry.id, typed, at);
      else discardMigrationOriginal(localStorage, slots, projectId, typed, at);
      setTyped(""); setMessage("The original record was discarded. This upgrade can no longer be reversed."); refresh();
    } catch (error) { fail(error, "The original could not be discarded."); }
  };
  const anyApplied = entries.some(entry => entry.status === "applied" && (entry.kind === "module-record" || entry === latestProject));
  return <section className="price-review" aria-label="Project record upgrades">
    <h3>Project record upgrades</h3>
    <p className="price-help">When an older record is upgraded, X-Ray keeps the original bytes and records what changed. You can reverse an upgrade while its original is kept; edits made after the upgrade are only discarded if you confirm, and they are archived first. A kept original has a 90 day retention period: when it has passed, discarding is due, but nothing is ever discarded automatically.</p>
    <ul>{entries.map(entry => {
      const retention = originalRetention(entry, now);
      const canReverse = entry.status === "applied" && (entry.kind === "module-record" || entry === latestProject);
      return <li key={entry.id} data-migration-status={entry.status} data-migration-kind={entry.kind}>
        <strong>{statusText[entry.status]}</strong> | {entryName(entry)} | version {entry.fromVersion} to {entry.toVersion} | {entry.migratedAt}<br />
        <span className="price-help">Original SHA-256 <code>{entry.originalSha256}</code> ({entry.originalBytes} bytes) | result revision {entry.resultRevision}{entry.reversedAt ? ` | reversed ${entry.reversedAt}` : ""}{entry.discardedAt ? ` | original discarded ${entry.discardedAt}` : ""}{entry.laterEditsKey ? " | later edits archived" : ""}</span>
        {retention && <><br /><span className="price-help" data-original-retention={retention.expired ? "expired" : "kept"}>Original: {describeRetention(retention)}</span></>}
        {canReverse && <div className="price-actions">
          <button className="pill" disabled={busy} onClick={() => reverse(entry, false)}>{entry.kind === "module-record" ? `Reverse ${entryName(entry).toLowerCase()} upgrade` : "Reverse latest upgrade"}</button>
          {confirmFor === entry.id && <button className="pill" disabled={busy} onClick={() => reverse(entry, true)}>Reverse and archive my later edits</button>}
          <button className="pill" disabled={busy || typed !== DISCARD_ORIGINAL_CONFIRMATION} onClick={() => discard(entry)}>Discard original permanently</button>
        </div>}
      </li>;
    })}</ul>
    {anyApplied && <div className="price-actions">
      <label>Type {DISCARD_ORIGINAL_CONFIRMATION} to remove an original record<input aria-label="Discard original confirmation" value={typed} onChange={e => setTyped(e.target.value)} autoComplete="off" /></label>
    </div>}
    {message && <p role="status">{message}</p>}
  </section>;
}
