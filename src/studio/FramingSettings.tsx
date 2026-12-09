import { useEffect, useState } from "react";
import { FRAMING_FIELDS, FRAMING_RESEARCH_DATE, PROVENANCE_LABEL, changedFields, fieldAccepts, researchedFramingDefaults, type FieldSpec, type FramingDefaults, type FramingGroup } from "./framingDefaults.ts";
import { useStudio } from "./store.ts";
import {
  isAuStateOrNz,
  NCC_JURISDICTION_OPTIONS,
  normalizeReferenceDateIso,
  readProjectNccSelection,
  resolveNccEdition,
  writeProjectNccSelection,
  type AuStateOrNz,
} from "./engineering/nccByState.ts";
import {
  canCopyLegacyFramingDefaultsForCurrentProject,
  copyLegacyFramingDefaultsForCurrentProject,
  resetAllFramingDefaults,
  resetFramingDefault,
  setFramingDefault,
  useFramingDefaults,
  useFramingSaveError,
} from "./framingDefaultsStore.ts";

const GROUPS: FramingGroup[] = ["Walls", "Corners and junctions", "Doors", "Windows", "Carport and garage openings", "Finding corners and openings"];
const touch = { minHeight: 44 } as const;

function limitText(spec: FieldSpec): string {
  if (spec.type === "number" || spec.type === "integer") return `${spec.min} to ${spec.max}${spec.unit ? ` ${spec.unit}` : ""}`;
  return "";
}

/** One setting: a field that only accepts a value the engine can use, with where the starting value came from and a way back to it. */
function FieldRow({ spec, values }: { spec: FieldSpec; values: FramingDefaults }) {
  const value = values[spec.key];
  const researched = researchedFramingDefaults()[spec.key];
  const [draft, setDraft] = useState<string | null>(null);
  const [problem, setProblem] = useState("");
  const id = `framing-default-${spec.key}`;
  const changed = value !== researched;

  function commit(text: string) {
    const parsed = spec.type === "number" || spec.type === "integer" ? Number(text) : text;
    if (text.trim() === "" || (typeof parsed === "number" && !Number.isFinite(parsed)) || !fieldAccepts(spec.key, parsed)) {
      setProblem(`Use a ${spec.type === "integer" ? "whole number" : "number"} from ${limitText(spec)}.`);
      return;
    }
    setProblem("");
    setDraft(null);
    setFramingDefault(spec.key, parsed as never);
  }

  return (
    <div className="grid grid-cols-[minmax(0,1fr)_minmax(90px,1fr)] items-center gap-x-3 gap-y-1 border-b border-line py-2 last:border-b-0" data-testid={`framing-setting-${spec.key}`}>
      <label className="min-w-0" htmlFor={id}>
        {spec.label}
        {spec.unit && spec.type !== "boolean" ? <span className="takeoff-muted"> ({spec.unit})</span> : null}
      </label>
      {spec.type === "boolean" ? (
        <input
          id={id}
          type="checkbox"
          style={{ width: 28, height: 28 }}
          checked={Boolean(value)}
          disabled={spec.fixedByRule}
          aria-label={spec.fixedByRule ? `${spec.label}, fixed by your rule` : spec.label}
          title={spec.fixedByRule ? "This is a fixed rule you asked the app to apply to every generated wall." : undefined}
          onChange={(event) => setFramingDefault(spec.key, event.target.checked as never)}
        />
      ) : spec.type === "choice" ? (
        <select id={id} className="min-w-0 w-full" style={touch} value={String(value)} onChange={(event) => setFramingDefault(spec.key, event.target.value as never)}>
          {spec.options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
        </select>
      ) : (
        <input
          id={id} className="min-w-0 w-full" style={touch} type="number" inputMode="decimal" min={spec.min} max={spec.max} step={spec.type === "integer" ? 1 : spec.step}
          value={draft ?? String(value)} aria-invalid={problem ? true : undefined} aria-describedby={`${id}-basis`}
          onChange={(event) => setDraft(event.target.value)} onBlur={(event) => (draft !== null ? commit(event.target.value) : undefined)}
          onKeyDown={(event) => { if (event.key === "Enter") commit((event.target as HTMLInputElement).value); if (event.key === "Escape") { setDraft(null); setProblem(""); } }}
        />
      )}
      <span className={`inline-flex w-fit rounded-full border border-line px-2 py-1 font-mono text-[11px] ${spec.provenance === "your-rule" ? "font-semibold text-ink" : "text-muted"}`} data-testid={`framing-source-${spec.key}`} title={spec.basis}>{PROVENANCE_LABEL[spec.provenance]}</span>
      {changed ? (
        <button type="button" className="pill" style={touch} onClick={() => { setDraft(null); setProblem(""); resetFramingDefault(spec.key); }} aria-label={`Put ${spec.label} back to ${String(researched)}`}>
          Reset
        </button>
      ) : <span aria-hidden="true" />}
      <p id={`${id}-basis`} className="takeoff-muted col-span-full">
        {spec.basis}
        {spec.reference && <> <a className="underline underline-offset-2" href={spec.reference.href} target="_blank" rel="noreferrer">{spec.reference.label}</a></>}
      </p>
      {problem && <p role="alert" className="takeoff-warning col-span-full">{problem}</p>}
    </div>
  );
}

/** Settings > Framing: every number the wall framing list starts from, where it came from, and the way to change it. */
export function FramingSettingsSection() {
  const values = useFramingDefaults();
  const saveError = useFramingSaveError();
  const projectId = useStudio((state) => state.job.id);
  const changed = changedFields(values);
  const [legacyAvailable, setLegacyAvailable] = useState(false);
  const [legacyMessage, setLegacyMessage] = useState("");
  const [jurisdiction, setJurisdiction] = useState<AuStateOrNz>(() => readProjectNccSelection(projectId).jurisdiction);
  const [referenceDateIso, setReferenceDateIso] = useState<string>(() => readProjectNccSelection(projectId).referenceDateIso);

  // Read localStorage only after hydration. This also clears the message when
  // a person switches projects, so no project's status appears in another.
  useEffect(() => {
    setLegacyAvailable(canCopyLegacyFramingDefaultsForCurrentProject());
    setLegacyMessage("");
    const saved = readProjectNccSelection(projectId);
    setJurisdiction(saved.jurisdiction);
    setReferenceDateIso(saved.referenceDateIso);
  }, [projectId]);
  const ncc = resolveNccEdition(jurisdiction, referenceDateIso);

  function copyPreviousDeviceDefaults() {
    const result = copyLegacyFramingDefaultsForCurrentProject();
    setLegacyAvailable(canCopyLegacyFramingDefaultsForCurrentProject());
    setLegacyMessage(result.copied
      ? "Previous device-wide defaults were copied into this project. They remain unchanged in the old backup."
      : result.message ?? "The previous device-wide defaults could not be copied into this project.");
  }

  return (
    <div data-testid="framing-settings">
      <h3>Framing defaults</h3>
      <p>
        These are the starting values for the wall framing list. They were set up from a search of Australian framing guides and supplier listings on {FRAMING_RESEARCH_DATE}, plus your own rules.
        Each one says where it came from. <strong>Your rule</strong> is something you stated; <strong>researched</strong> was found in a source but is not yet checked against your supplier or the standard;
        <strong> assumed</strong> is common practice with no source. Adjustable choices are kept with this project and applied to every new generated live frame for this project. The ribbon plate, two staggered stud faces and alternating noggings stay on as you requested. Existing saved models keep the framing they already contain until you build them again from the active drawing.
      </p>
      <p className="takeoff-muted">Your framing rules are defaults for visual framing and recipe estimates. They do not verify compliance with local building codes, standards, engineering or the project drawings.</p>
      <p className="takeoff-muted">This is a recipe estimate for ordering, not a structural design. Lintel sizes come from your own table and are not checked against AS 1684 or an engineer.</p>
      <div className="my-2 rounded-panel border border-line bg-context-surface p-3" data-framing-jurisdiction-aid={jurisdiction}>
        <div className="flex flex-wrap items-center gap-3">
          <label className="flex flex-wrap items-center gap-2 text-xs font-medium text-ink" htmlFor="framing-jurisdiction-select">
            <span>State / jurisdiction</span>
            <select
              id="framing-jurisdiction-select"
              aria-label="Framing jurisdiction reference"
              className="min-w-0"
              style={touch}
              value={jurisdiction}
              onChange={(event) => {
                if (isAuStateOrNz(event.target.value)) {
                  const next = event.target.value;
                  setJurisdiction(next);
                  writeProjectNccSelection(projectId, { jurisdiction: next, referenceDateIso });
                }
              }}
            >
              {NCC_JURISDICTION_OPTIONS.map((opt) => (
                <option key={opt.code} value={opt.code}>{opt.label}</option>
              ))}
            </select>
          </label>
          <label className="flex flex-wrap items-center gap-2 text-xs font-medium text-ink" htmlFor="framing-ncc-date">
            <span>Project / approval date</span>
            <input
              id="framing-ncc-date"
              type="date"
              aria-label="Framing code reference date"
              style={touch}
              value={referenceDateIso}
              onChange={(event) => {
                const nextDate = normalizeReferenceDateIso(event.target.value);
                setReferenceDateIso(nextDate);
                writeProjectNccSelection(projectId, { jurisdiction, referenceDateIso: nextDate });
              }}
            />
          </label>
          <span className="font-mono text-xs font-semibold text-ink" data-framing-ncc-edition={ncc.codeLabel}>
            {ncc.codeLabel}
          </span>
        </div>
        <p className="takeoff-muted mt-2 mb-0">
          {ncc.referenceAidSummary}{" "}
          {jurisdiction === "NZ"
            ? "Timber framing reference in New Zealand: NZS 3604:2011 (New Zealand) & beforeUdig utility clearance (New Zealand)."
            : `Timber framing reference in ${ncc.jurisdictionName}: AS 1684.2:2021 (Non-Cyclonic, Australia) & AS 1684.3:2021 (Cyclonic, Australia), AS 4440:2004 (Australia) & BYDA utility clearance (Australia).`}{" "}
          {ncc.sourceNote}
        </p>
      </div>
      {saveError && <p role="alert" className="takeoff-warning" data-testid="framing-save-error">Your last change was not made: the setting is as it was. {saveError}</p>}
      <div className="takeoff-actions">
        <button type="button" className="pill" style={touch} disabled={changed.length === 0} onClick={resetAllFramingDefaults} data-testid="framing-reset-all">
          Put every default back{changed.length ? ` (${changed.length} changed)` : ""}
        </button>
        {legacyAvailable ? (
          <button type="button" className="pill" style={touch} onClick={copyPreviousDeviceDefaults} data-testid="framing-copy-legacy">
            Copy previous device defaults into this project
          </button>
        ) : null}
      </div>
      {legacyAvailable ? <p className="takeoff-muted">A previous device-wide framing profile was found. It is not used here unless you explicitly copy it into this project.</p> : null}
      {legacyMessage ? <p className="takeoff-muted" role="status">{legacyMessage}</p> : null}
      {GROUPS.map((group) => (
        <fieldset key={group} className="min-w-0 rounded-panel border border-line px-3 pb-3 pt-1">
          <legend className="px-2 font-mono text-[11px] uppercase tracking-widest text-muted">{group}</legend>
          {FRAMING_FIELDS.filter((spec) => spec.group === group).map((spec) => <FieldRow key={spec.key} spec={spec} values={values} />)}
        </fieldset>
      ))}
    </div>
  );
}
