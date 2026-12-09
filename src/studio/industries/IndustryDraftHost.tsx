import { useEffect, useMemo, useRef, useState, type ComponentType } from 'react';
import type { ZodType } from 'zod';
import type { IndustryDraftPanelProps } from './draftPanel.ts';
import type { ContainmentPlanRouteState } from './electrical/containmentRoute.ts';
import { industrySourceStateFrom } from './sourceBinding.ts';
import {
  industryDraftScopeKey,
  industryDraftScopeMatches,
  readIndustryDraftLibrary,
  saveIndustryDraft,
  type IndustryDraftId,
} from './draftStorage.ts';
import { dispatchOpenTakeoffPack, isEngineerDemoMode } from '../demo/engineerDemoMode.ts';
import { getDemoWorksheetSeed } from '../demo/demoWorksheetSeeds.ts';

export type IndustrySourceRecords = {
  sources: { id: string; sha256: string; name?: string }[];
  calibrations: { id: string; sourceRevisionId: string }[];
  /** The project's current source, used only until this worksheet binds a revision of its own. */
  currentSourceRevisionId: string | null;
};

/** A worksheet judges its binding against the revision it named, falling back to the project's
 * current source so an unbound worksheet can still offer to bind. */
function boundRevisionId(value: unknown, fallback: string | null): string | null {
  const binding = (value as { binding?: { sourceRevisionId?: unknown } } | null)?.binding;
  const id = binding?.sourceRevisionId;
  return typeof id === 'string' && id.length > 0 ? id : fallback;
}

/** Mount with a project/industry key. Saving continues for accepted edits when panes change. */
export function IndustryDraftHost<T extends Record<string, unknown>>({ projectId, projectName, industry, schema, createEmpty, Panel, sources, calibrations, currentSourceRevisionId, planRoutes, projectRecords, openSourceDocument, checkDeviceCopies, classificationInUse }: {
  projectId: string; projectName?: string; industry: IndustryDraftId; schema: ZodType<T>; createEmpty: () => T; Panel: ComponentType<IndustryDraftPanelProps<T>>; planRoutes?: ContainmentPlanRouteState;
  projectRecords?: IndustryDraftPanelProps<T>["projectRecords"]; openSourceDocument?: IndustryDraftPanelProps<T>["openSourceDocument"];
  checkDeviceCopies?: IndustryDraftPanelProps<T>["checkDeviceCopies"]; classificationInUse?: IndustryDraftPanelProps<T>["classificationInUse"];
} & IndustrySourceRecords) {
  const [value, setValue] = useState<T | null>(null), [error, setError] = useState(''), [pending, setPending] = useState(0);
  const scope = industryDraftScopeKey(projectId, industry);
  const current = useRef<{
    scope: string;
    revision: number;
    generation: string | null;
    failed: boolean;
    queue: Promise<void>;
  } | null>(null);
  useEffect(() => {
    // A prop change renders before this effect can load the next draft. Replace
    // the session here, and gate that intermediate render below, so Project B
    // can never paint Project A's fields even if a parent later stops keying us.
    const session = { scope, revision: 0, generation: null as string | null, failed: false, queue: Promise.resolve() };
    current.current = session;
    setValue(null);
    setError('');
    setPending(0);
    try {
      const library = readIndustryDraftLibrary(projectId);
      const saved = library?.drafts[industry];
      session.generation = library?.generation ?? null;
      session.revision = saved?.revision ?? 0;
      if (saved) {
        setValue(schema.parse(saved.form));
      } else if (isEngineerDemoMode()) {
        const demoSeed = getDemoWorksheetSeed(industry);
        setValue(demoSeed ? schema.parse(demoSeed) : createEmpty());
      } else {
        setValue(createEmpty());
      }
    } catch (failure) { session.failed = true; setError(failure instanceof Error ? failure.message : 'Saved draft could not be opened.'); }
  }, [projectId, industry, schema, createEmpty, scope]);

  const scoped = industryDraftScopeMatches(current.current?.scope, projectId, industry);
  const scopedValue = scoped ? value : null;
  const scopedError = scoped ? error : '';
  const scopedPending = scoped ? pending : 0;

  const source = useMemo(
    () => industrySourceStateFrom({ projectId, sources, calibrations }, boundRevisionId(scopedValue, currentSourceRevisionId)),
    [projectId, sources, calibrations, currentSourceRevisionId, scopedValue],
  );

  function change(next: T) {
    const session = current.current;
    if (!session || session.scope !== scope || session.failed) return;
    let parsed: T;
    try { parsed = schema.parse(next); }
    catch (failure) { setError(failure instanceof Error ? failure.message : 'These draft inputs could not be saved.'); session.failed = true; return; }
    setValue(parsed); setPending(n => n + 1);
    session.queue = session.queue.then(async () => {
      if (session.failed) return;
      const saved = await saveIndustryDraft(projectId, industry, session.revision, parsed, session.generation);
      session.revision = saved.revision;
      session.generation = saved.generation;
    }).catch(failure => {
      session.failed = true;
      if (current.current === session)
        setError(failure instanceof Error ? failure.message : 'Draft could not be saved. Keep this page open.');
    }).finally(() => {
      if (current.current === session) setPending(n => Math.max(0, n - 1));
    });
  }
  function downloadInputs() {
    if (!scopedValue) return;
    const blob = new Blob([JSON.stringify({ projectId, industry, form: scopedValue }, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob), link = document.createElement('a');
    link.href = url; link.download = `${industry}-draft-inputs.json`; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  const demoMode = isEngineerDemoMode();
  return <div className="industry-draft-host" data-topic-proof-surface="RBL.LAY.004.ERROR-RECOVERY" data-draft-industry={industry} data-draft-save={scopedError ? 'error' : scopedPending ? 'saving' : scopedValue ? 'saved' : 'loading'}>
    {demoMode && (
      <div className="engineer-demo-banner" role="status" data-demo-worksheet-banner="true">
        <span>
          <strong>Engineer Demo Dataset Active:</strong> Live AU/NZ calculations pre-populated for review (file upload disabled in demo mode; edit any value to recalculate).
        </span>
        <button type="button" className="pill" onClick={() => dispatchOpenTakeoffPack()}>
          All Takeoffs &amp; Calculations ↗
        </button>
      </div>
    )}
    {scopedError && <div className="industry-error" role="alert"><p>{scopedError}</p>{scopedValue && <button type="button" data-topic-control-id="CORE.ACT.003.CTRL" onClick={downloadInputs}>Download unsaved inputs</button>}</div>}
    {scopedValue ? <><Panel value={scopedValue} onChange={change} disabled={!!scopedError} projectId={projectId} projectName={projectName} draftRevision={current.current?.revision ?? 0} draftPending={scopedPending > 0} source={source} projectSources={sources} planRoutes={planRoutes} projectRecords={projectRecords} openSourceDocument={openSourceDocument} checkDeviceCopies={checkDeviceCopies} classificationInUse={classificationInUse} /><p className="industry-note" role="status">{scopedPending ? 'Saving draft inputs…' : scopedError ? 'Draft inputs are not saved.' : current.current?.revision ? 'Draft inputs saved on this device for this project.' : 'Inputs will be saved on this device for this project.'}</p></>
      : !scopedError && <p role="status">Opening draft inputs…</p>}
  </div>;
}
