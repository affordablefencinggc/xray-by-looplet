import { useState } from "react";
import {
  applyMasterUpdateDecision,
  BAY_COUNT_TEMPLATE,
  DEFAULT_CATALOGUE,
  evaluateCalculationTemplate,
  evaluateRedistributionPackage,
  insertDetailSymbol,
  instantiateAssembly,
  linkSpecificationClause,
  loadFavouritePalette,
  mapClassificationCode,
  resolveCatalogueProduct,
  roundTripPropertySet,
  saveFavouritePalette,
  searchKnowledgeLibrary,
  stageMasterLibraryUpdate,
  validateAndImportTemplateBundle,
  validateAssetName,
  type AvailableDependency,
  type ClassificationSystem,
  type LibraryInstanceRecord,
  type LicensedLibraryItem,
  type MasterLibraryRecord,
  type OrgTemplateBundle,
  type RedistributionResult,
  type StagedMasterUpdate,
  type TemplateImportReport,
} from "./knowledgeLibrary";

const SEARCH_ITEMS = [
  { id: "1", title: "Galvanised Steel Post 65x65", tags: ["fencing", "steel"], requiredRole: "public" as const },
  { id: "2", title: "Internal Admin Margin Steel Sheet", tags: ["steel", "private"], requiredRole: "admin" as const },
];

const K11_MASTER_R1: MasterLibraryRecord = {
  id: "asm-1",
  name: "Colorbond 1800 Bay",
  unit: "m",
  revision: "R1",
  payload: { panelHeightMm: 1800, finish: "Surfmist", postSpacingMm: 2400 },
};

const K11_MASTER_R2: MasterLibraryRecord = {
  id: "asm-1",
  name: "Colorbond 1800 Bay",
  unit: "m",
  revision: "R2",
  payload: { panelHeightMm: 1800, finish: "Basalt", postSpacingMm: 2350 },
};

const K11_INITIAL_INSTANCES: readonly LibraryInstanceRecord[] = [
  {
    instanceId: "inst-1",
    masterId: "asm-1",
    pinnedRevision: "R1",
    snapshot: { panelHeightMm: 1800, finish: "Surfmist", postSpacingMm: 2400 },
    status: "current",
  },
  {
    instanceId: "inst-2",
    masterId: "asm-1",
    pinnedRevision: "R1",
    snapshot: { panelHeightMm: 1800, finish: "Surfmist", postSpacingMm: 2400 },
    status: "current",
  },
];

const K12_ITEMS: readonly LicensedLibraryItem[] = [
  {
    id: "lib-open-1",
    title: "Standard Galvanised Post Detail",
    licenseClass: "open",
    attribution: "X-Ray Community Library",
    originUri: "https://library.xray.local/open/post-65",
  },
  {
    id: "lib-restricted-1",
    title: "Lysaght Proprietary Fixing Schedule",
    licenseClass: "licensed-restricted",
    attribution: "BlueScope Lysaght",
    originUri: "https://vendor.example/lysaght-fixing-r2",
  },
  {
    id: "lib-internal-1",
    title: "Internal Estimator Cost Factor Sheet",
    licenseClass: "internal-only",
    attribution: "Org Internal Standards",
    originUri: "internal://org/cost-factors-v4",
  },
];

const K14_EXISTING_IDS: readonly string[] = ["asm-1", "det-1", "pset-1"];

const K14_AVAILABLE_DEPS: readonly AvailableDependency[] = [
  { kind: "classification", id: "FNC-POST-65", revision: "R1" },
  { kind: "assembly", id: "asm-1", revision: "R3" },
  { kind: "property-set", id: "pset-1", revision: "R1" },
];

const K14_CONFLICTING_BUNDLE: OrgTemplateBundle = {
  schema: "xray.org-template-bundle/v1",
  templateId: "tpl-org-conflict",
  templateName: "Org Fencing Bundle (Conflicting)",
  revision: "2026.2",
  dependencies: [
    { kind: "classification", id: "FNC-POST-65", requiredRevision: "R1" },
    { kind: "assembly", id: "asm-missing-99", requiredRevision: "R1" },
  ],
  entryIds: ["asm-1", "asm-new-101"],
};

const K14_VALID_BUNDLE: OrgTemplateBundle = {
  schema: "xray.org-template-bundle/v1",
  templateId: "tpl-org-valid",
  templateName: "Org Fencing Bundle (Portable)",
  revision: "2026.3",
  dependencies: [
    { kind: "classification", id: "FNC-POST-65", requiredRevision: "R1" },
    { kind: "assembly", id: "asm-1", requiredRevision: "R3" },
  ],
  entryIds: ["asm-portable-201", "asm-portable-202"],
};

export function KnowledgeLibraryPanel() {
  const [assembly] = useState(() =>
    instantiateAssembly({ id: "asm-1", name: "Colorbond 1800 Bay", source: "AFGC Standard", unit: "m", revision: "R3" }, "inst-1"),
  );
  const [sku, setSku] = useState("LYS-NEET-1800");
  const product = resolveCatalogueProduct(sku, DEFAULT_CATALOGUE);
  const [detail] = useState(() =>
    insertDetailSymbol({ id: "det-1", title: "Post Footing Detail", discipline: "fencing", attribution: "AFGC Drafting Std" }, "pl-1"),
  );
  const [assetName, setAssetName] = useState("plan final v2");
  const nameCheck = validateAssetName(assetName);

  const [classSystem, setClassSystem] = useState<ClassificationSystem>("Uniclass");
  const mappedCode = mapClassificationCode("FNC-POST-65", classSystem);
  const clause = linkSpecificationClause("wall-1", "NATSPEC 0221", "Metal fencing", "2026-A");

  const [tplLen, setTplLen] = useState("10");
  const tplResult = evaluateCalculationTemplate(BAY_COUNT_TEMPLATE, Number(tplLen), 2.4);

  const [props] = useState(() =>
    roundTripPropertySet({ setId: "pset-1", properties: { fireRating: "FRL 60/60/60", heightMm: 1800, loadBearing: false } }),
  );

  const [query, setQuery] = useState("steel");
  const searchHits = searchKnowledgeLibrary(SEARCH_ITEMS, query, ["public"]);

  const [palette, setPalette] = useState<readonly string[]>(() => loadFavouritePalette());
  const toggleTool = (tool: string) => {
    const next = palette.includes(tool) ? palette.filter((t) => t !== tool) : [...palette, tool];
    setPalette(next);
    saveFavouritePalette(next);
  };

  const [k11Instances, setK11Instances] = useState<readonly LibraryInstanceRecord[]>(K11_INITIAL_INSTANCES);
  const [k11Staged, setK11Staged] = useState<StagedMasterUpdate | null>(null);
  const [k11Decisions, setK11Decisions] = useState<Readonly<Record<string, "accept" | "keep-pinned">>>({});

  const stageK11Update = () => {
    setK11Staged(stageMasterLibraryUpdate(K11_MASTER_R1, K11_MASTER_R2, k11Instances));
    setK11Decisions({});
  };

  const decideK11Instance = (instanceId: string, decision: "accept" | "keep-pinned") => {
    const activeStaged = k11Staged ?? stageMasterLibraryUpdate(K11_MASTER_R1, K11_MASTER_R2, k11Instances);
    if (!k11Staged) {
      setK11Staged(activeStaged);
    }
    const nextDecisions = { ...k11Decisions, [instanceId]: decision };
    setK11Decisions(nextDecisions);
    setK11Instances((prev) => applyMasterUpdateDecision(prev, activeStaged, nextDecisions, K11_MASTER_R2));
  };

  const [excludeRestricted, setExcludeRestricted] = useState(false);
  const [exportResult, setExportResult] = useState<RedistributionResult | null>(null);

  const [importReport, setImportReport] = useState<{
    readonly bundleName: string;
    readonly report: TemplateImportReport;
  } | null>(null);

  const runBundleImport = (bundle: OrgTemplateBundle) => {
    setImportReport({
      bundleName: bundle.templateName,
      report: validateAndImportTemplateBundle(bundle, K14_EXISTING_IDS, K14_AVAILABLE_DEPS),
    });
  };

  return (
    <div className="knowledge-library-panel" data-knowledge-library-panel="true">
      <h3>Knowledge library, naming &amp; classification (K-01..K-10)</h3>
      <p data-k01-assembly="true">
        <strong>K-01 Assembly:</strong> {assembly.name} · source {assembly.source} · unit {assembly.unit} · rev {assembly.revision}
      </p>
      <div className="settings-actions">
        <label>
          K-02 Catalogue SKU
          <input aria-label="Catalogue SKU" value={sku} onChange={(e) => setSku(e.target.value)} />
        </label>
        <span data-k02-product="true">
          {product ? `${product.manufacturer} ${product.model} (${product.revision})` : "No matching catalogue SKU"}
        </span>
      </div>
      <p data-k03-detail="true">
        <strong>K-03 Detail:</strong> {detail.title} · discipline {detail.discipline} · attribution {detail.attribution}
      </p>
      <div className="settings-actions">
        <label>
          K-04 Asset name check
          <input aria-label="Asset name check" value={assetName} onChange={(e) => setAssetName(e.target.value)} />
        </label>
        <span role="status" data-k04-valid={String(nameCheck.ok)}>
          {nameCheck.ok ? `Valid: ${nameCheck.normalized}` : nameCheck.message}
        </span>
      </div>
      <div className="settings-actions">
        <label>
          K-05 Classification system
          <select aria-label="Classification system" value={classSystem} onChange={(e) => setClassSystem(e.target.value as ClassificationSystem)}>
            <option value="Uniclass">Uniclass</option>
            <option value="Omniclass">Omniclass</option>
            <option value="NATSPEC">NATSPEC</option>
          </select>
        </label>
        <span data-k05-mapped="true">FNC-POST-65 -&gt; {mappedCode ?? "Unmapped"}</span>
      </div>
      <p data-k06-clause="true">
        <strong>K-06 Spec clause:</strong> {clause.objectId} linked to {clause.clauseCode} ({clause.issuedRevision})
      </p>
      <div className="settings-actions">
        <label>
          K-07 Template length (m)
          <input aria-label="Template length (m)" value={tplLen} onChange={(e) => setTplLen(e.target.value)} />
        </label>
        <span data-k07-result={tplResult.ok ? String(tplResult.result) : "invalid"}>
          {tplResult.ok
            ? `${tplResult.formula} = ${tplResult.result} ${tplResult.unit} (range ${tplResult.validatedRange})`
            : tplResult.error}
        </span>
      </div>
      <p data-k08-props="true">
        <strong>K-08 Property set ({props.setId}):</strong> {JSON.stringify(props.properties)}
      </p>
      <div className="settings-actions">
        <label>
          K-09 Library search
          <input aria-label="Library search" value={query} onChange={(e) => setQuery(e.target.value)} />
        </label>
        <span data-k09-hits={searchHits.length}>
          {searchHits.length} permitted result(s): {searchHits.map((h) => h.title).join(", ") || "none"}
        </span>
      </div>
      <div className="settings-actions" data-k10-palette={palette.join(",")}>
        <span><strong>K-10 Favourite palette:</strong></span>
        {["Run", "Area", "Count", "Gate", "Post"].map((tool) => (
          <button
            key={tool}
            type="button"
            className="pill"
            aria-pressed={palette.includes(tool)}
            onClick={() => toggleTool(tool)}
          >
            {tool}
          </button>
        ))}
      </div>

      <section
        data-k11-panel="true"
        style={{ display: "flex", flexDirection: "column", gap: "8px", minWidth: 0, overflowWrap: "anywhere" }}
      >
        <h4>K-11 Library change control</h4>
        <div className="settings-actions">
          <button type="button" className="pill" onClick={stageK11Update}>
            Stage master update
          </button>
        </div>
        {k11Staged && (
          <div data-k11-diff="true" role="status">
            <strong>
              Staged {k11Staged.masterId} ({k11Staged.fromRevision} -&gt; {k11Staged.toRevision}, {k11Staged.affectedInstances.length} pending review):
            </strong>{" "}
            {k11Staged.diffs.map((d) => `${d.field}: ${String(d.before ?? "none")} -> ${String(d.after ?? "none")}`).join("; ")}
          </div>
        )}
        <div style={{ display: "flex", flexDirection: "column", gap: "6px", minWidth: 0 }}>
          {k11Instances.map((inst) => (
            <div
              key={inst.instanceId}
              data-k11-instance={inst.instanceId}
              data-k11-revision={inst.pinnedRevision}
              data-k11-status={inst.status}
              style={{ display: "flex", flexDirection: "column", gap: "4px", minWidth: 0 }}
            >
              <span>
                <strong>{inst.instanceId}</strong> · rev {inst.pinnedRevision} · status {inst.status} ·{" "}
                {String(inst.snapshot.finish)} · {String(inst.snapshot.postSpacingMm)} mm
              </span>
              <div className="settings-actions">
                <button
                  type="button"
                  className="pill"
                  disabled={!k11Staged || inst.pinnedRevision === K11_MASTER_R2.revision}
                  onClick={() => decideK11Instance(inst.instanceId, "accept")}
                >
                  Accept update {inst.instanceId}
                </button>
                <button
                  type="button"
                  className="pill"
                  disabled={!k11Staged || inst.pinnedRevision === K11_MASTER_R2.revision}
                  onClick={() => decideK11Instance(inst.instanceId, "keep-pinned")}
                >
                  Keep pinned {inst.instanceId}
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section
        data-k12-panel="true"
        style={{ display: "flex", flexDirection: "column", gap: "8px", minWidth: 0, overflowWrap: "anywhere" }}
      >
        <h4>K-12 Content provenance &amp; licensing</h4>
        <div className="settings-actions">
          <label>
            <input
              type="checkbox"
              checked={excludeRestricted}
              onChange={(e) => setExcludeRestricted(e.target.checked)}
            />{" "}
            Exclude restricted items
          </label>
          <button
            type="button"
            className="pill"
            onClick={() => setExportResult(evaluateRedistributionPackage(K12_ITEMS, { excludeRestricted }))}
          >
            Attempt redistribution export
          </button>
        </div>
        {exportResult && (
          <div
            role="status"
            data-k12-export-status="true"
            data-k12-ok={String(exportResult.ok)}
            data-k12-exported={exportResult.exported.length}
            data-k12-refused={exportResult.refused.length}
          >
            {exportResult.ok ? (
              <span>
                Exported {exportResult.exported.length} permitted item(s); excluded {exportResult.refused.length} restricted item(s):{" "}
                {exportResult.refused.map((r) => `${r.id} (${r.reason})`).join(" | ") || "none"}.
              </span>
            ) : (
              <span>{exportResult.error}</span>
            )}
          </div>
        )}
      </section>

      <section
        data-k14-panel="true"
        style={{ display: "flex", flexDirection: "column", gap: "8px", minWidth: 0, overflowWrap: "anywhere" }}
      >
        <h4>K-14 Organization template portability</h4>
        <div className="settings-actions">
          <button type="button" className="pill" onClick={() => runBundleImport(K14_CONFLICTING_BUNDLE)}>
            Import conflicting bundle
          </button>
          <button type="button" className="pill" onClick={() => runBundleImport(K14_VALID_BUNDLE)}>
            Import valid bundle
          </button>
        </div>
        {importReport && (
          <div
            role="status"
            data-k14-report="true"
            data-k14-ok={String(importReport.report.ok)}
            data-k14-missing={importReport.report.missingDependencies.length}
            data-k14-conflicts={importReport.report.conflictingIds.length}
          >
            {importReport.report.ok ? (
              <span>
                Imported {importReport.report.importedCount} entries from {importReport.bundleName} (0 conflicts, 0 missing dependencies).
              </span>
            ) : (
              <span>
                {importReport.bundleName}: {importReport.report.error}
              </span>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
