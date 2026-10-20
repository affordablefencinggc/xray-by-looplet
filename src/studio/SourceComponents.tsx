import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import {
  BUILDING_CATALOG,
  fetchBuildingBytes,
  parseSourceBuilding,
  sourceBytesMatch,
  type SourceBuilding,
} from "./sourceBuilding";
import { useStudio } from "./store";
import { floorKey, locationKey } from "./componentLocation";
import { ComponentLocationMaps } from "./ComponentLocationMaps";
type Context = {
  model: SourceBuilding | null;
  error: string;
  selected: string;
  select: (id: string) => void;
  available: boolean;
};
const SourceContext = createContext<Context>({
  model: null,
  error: "",
  selected: "",
  select: () => {},
  available: false,
});
export const useSourceComponents = () => useContext(SourceContext);

/**
 * The catalog scene is a convenience view, but it is still project-bound runtime state. A
 * copied drawing can have the same document id and SHA-256 in two projects, so those values by
 * themselves are not a safe identity for a loaded components list.
 */
type SourceComponentsScope = Readonly<{
  projectId: string;
  documentId: string;
  sourceSha256: string;
  key: string;
}>;

type SourceComponentsScopeState = {
  job: { id: string };
  activePlanProjectId: string | null;
  activePlanBinary: { documentId: string; sha256: string } | null;
};

/** Return a source scope only while the loaded bytes belong to the open project. */
function sourceComponentsScopeForState(
  state: SourceComponentsScopeState,
): SourceComponentsScope | null {
  const projectId = state.job?.id;
  const binary = state.activePlanBinary;
  if (
    typeof projectId !== "string" ||
    projectId.length === 0 ||
    state.activePlanProjectId !== projectId ||
    !binary ||
    typeof binary.documentId !== "string" ||
    binary.documentId.length === 0 ||
    typeof binary.sha256 !== "string" ||
    binary.sha256.length === 0
  ) {
    return null;
  }
  return Object.freeze({
    projectId,
    documentId: binary.documentId,
    sourceSha256: binary.sha256,
    key: `${projectId}\u0000${binary.documentId}\u0000${binary.sha256}`,
  });
}

/**
 * Recheck a captured request scope after an asynchronous catalog fetch. This is intentionally
 * project-sensitive even when the newly selected project owns an identical document and SHA.
 */
function sourceComponentsScopeIsCurrent(
  expected: SourceComponentsScope | null | undefined,
  state: SourceComponentsScopeState,
): boolean {
  const current = sourceComponentsScopeForState(state);
  return Boolean(expected && current && expected.key === current.key);
}

type LoadedSourceComponents = {
  scope: SourceComponentsScope;
  model: SourceBuilding;
};

export function SourceComponentsProvider({ children }: { children: ReactNode }) {
  const projectId = useStudio((s) => s.job.id),
    activePlanProjectId = useStudio((s) => s.activePlanProjectId),
    activePlanBinary = useStudio((s) => s.activePlanBinary),
    pane = useStudio((s) => s.pane);
  const sourceScope = useMemo(
    () => sourceComponentsScopeForState({
      job: { id: projectId },
      activePlanProjectId,
      activePlanBinary,
    }),
    [projectId, activePlanProjectId, activePlanBinary],
  );
  // Do not give a newly-opened project an outgoing project's bytes just because the source id
  // happens to be shared during the store transition.
  const binary = sourceScope ? activePlanBinary : null;
  const [loaded, setLoaded] = useState<LoadedSourceComponents | null>(null),
    [loadError, setLoadError] = useState<{ scopeKey: string; message: string } | null>(null),
    [selection, setSelection] = useState<{ scopeKey: string; id: string } | null>(null);
  const sourceScopeKey = sourceScope?.key ?? "";
  const model = loaded?.scope.key === sourceScopeKey ? loaded.model : null;
  const error = loadError?.scopeKey === sourceScopeKey ? loadError.message : "";
  const selected = selection?.scopeKey === sourceScopeKey ? selection.id : "";
  const select = (id: string) => {
    if (!model || !sourceScopeKey) return;
    setSelection({ scopeKey: sourceScopeKey, id });
  };
  const config = sourceScope
    ? BUILDING_CATALOG.find((candidate) => candidate.sha256 === sourceScope.sourceSha256)
    : undefined;
  useEffect(() => {
    if (pane !== "components") return;
    const abort = new AbortController();
    const requestedScope = sourceScope;
    setLoaded(null);
    setLoadError(null);
    setSelection(null);
    if (!config || !binary || !requestedScope) return;
    void fetchBuildingBytes(config.sceneUrl, 20 * 1024 * 1024, abort.signal)
      .then(async (bytes) => {
        const parsed = parseSourceBuilding(JSON.parse(new TextDecoder().decode(bytes)));
        if (!(await sourceBytesMatch(parsed, binary.bytes, binary.sha256)))
          throw Error("Model does not match this original drawing.");
        if (
          !abort.signal.aborted &&
          sourceComponentsScopeIsCurrent(requestedScope, useStudio.getState())
        ) {
          setLoaded({ scope: requestedScope, model: parsed });
          setSelection(
            parsed.objects[0]
              ? { scopeKey: requestedScope.key, id: parsed.objects[0].id }
              : null,
          );
        }
      })
      .catch((e) => {
        if (
          !abort.signal.aborted &&
          sourceComponentsScopeIsCurrent(requestedScope, useStudio.getState())
        ) {
          setLoadError({ scopeKey: requestedScope.key, message: String(e.message ?? e) });
        }
      });
    return () => abort.abort();
  }, [pane, sourceScope, config, binary]);
  return (
    <SourceContext.Provider value={{ model, error, selected, select, available: !!config && !!sourceScope }}>
      {children}
    </SourceContext.Provider>
  );
}
export function SourceComponentsList() {
  const { model, error, selected, select } = useSourceComponents();
  const [floor, setFloor] = useState("all"),
    [category, setCategory] = useState("all"),
    [search, setSearch] = useState("");
  const groups = useMemo(() => {
    const map = new Map<
      string,
      typeof model extends null ? never : NonNullable<typeof model>["objects"]
    >();
    for (const p of model?.objects ?? []) {
      if (
        (floor !== "all" && floorKey(p) !== floor) ||
        (category !== "all" && p.category !== category) ||
        (search && !`${p.label} ${p.id}`.toLowerCase().includes(search.toLowerCase()))
      )
        continue;
      const k = floorKey(p);
      map.set(k, [...(map.get(k) ?? []), p]);
    }
    return [...map];
  }, [model, floor, category, search]);
  if (error) return <p role="alert">{error}</p>;
  if (!model) return <p role="status">Checking source-linked components…</p>;
  return (
    <section className="source-components" aria-label="Source building components">
      <header>
        <span className="kicker">Source-linked model parts</span>
        <h1>{model.source.title ?? model.source.name}</h1>
        <p>
          Rendering parts with drawing references. Approximate geometry is not a verified physical
          stock count.
        </p>
      </header>
      <div className="component-filters">
        <label>
          Floor
          <select aria-label="Floor" value={floor} onChange={(e) => setFloor(e.target.value)}>
            <option value="all">All floors</option>
            {[...new Set(model.objects.map(floorKey))].map((k) => (
              <option key={k} value={k}>
                {model.storeys?.find((s) => s.id === k)?.label ?? k}
              </option>
            ))}
          </select>
        </label>
        <label>
          Category
          <select
            aria-label="Category"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
          >
            <option value="all">All categories</option>
            {[...new Set(model.objects.map((p) => p.category))].map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
        </label>
        <label>
          Search parts
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Column, slab, part ID…"
          />
        </label>
      </div>
      <p>
        {groups.reduce((n, [, p]) => n + p.length, 0)} matching model parts · select one to locate
        it in the right menu.
      </p>
      {groups.map(([key, parts]) => (
        <details
          className="source-component-floor"
          key={key}
          open={
            floor !== "all" ||
            category !== "all" ||
            !!search.trim() ||
            parts.some((p) => p.id === selected)
          }
        >
          <summary>
            {model.storeys?.find((s) => s.id === key)?.label ?? key}
            <span>{parts.length} parts</span>
          </summary>
          <div>
            {parts.map((p) => (
              <button
                key={p.id}
                className="source-component-row"
                aria-pressed={p.id === selected}
                onClick={() => select(p.id)}
              >
                <span>
                  <b>{p.label}</b>
                  <small>{p.id}</small>
                </span>
                <span>{p.category}</span>
                <span>{p.evidenceState}</span>
              </button>
            ))}
          </div>
        </details>
      ))}
      {!groups.length && <p>No parts match these filters.</p>}
    </section>
  );
}
export function SourceComponentsInspector() {
  const { model, error, selected } = useSourceComponents(),
    projectId = useStudio((s) => s.job.id),
    activePlanProjectId = useStudio((s) => s.activePlanProjectId),
    activePlanBinary = useStudio((s) => s.activePlanBinary);
  const part = model?.objects.find((p) => p.id === selected);
  const currentScope = sourceComponentsScopeForState({
    job: { id: projectId },
    activePlanProjectId,
    activePlanBinary,
  });
  const sourceScope = currentScope && model?.source.sha256 === currentScope.sourceSha256
    ? currentScope
    : null;
  return (
    <aside
      className="studio-right-rail source-component-inspector"
      aria-label="Component inspector"
    >
      {model && part ? (
        <>
          {sourceScope ? (
            <ComponentLocationMaps
              key={locationKey(projectId, sourceScope.documentId, model, part)}
              projectId={projectId}
              documentId={sourceScope.documentId}
              model={model}
              part={part}
            />
          ) : (
            <p role="status">Location annotations wait for the active project source to match this model.</p>
          )}
          <h2>{part.label}</h2>
          <dl>
            <dt>Part ID</dt>
            <dd>{part.id}</dd>
            <dt>Category</dt>
            <dd>{part.category}</dd>
            <dt>Evidence</dt>
            <dd>{part.evidenceState}</dd>
            <dt>Source pages</dt>
            <dd>{[...new Set(part.sourceRefs.map((r) => r.page))].join(", ")}</dd>
          </dl>
          <p>{part.note}</p>
          <details>
            <summary>Drawing references</summary>
            {part.sourceRefs.map((r, i) => (
              <p key={i}>
                Page {r.page}: {r.note}
              </p>
            ))}
          </details>
        </>
      ) : (
        <p>{error || "Select a source-linked part to inspect its location."}</p>
      )}
    </aside>
  );
}
