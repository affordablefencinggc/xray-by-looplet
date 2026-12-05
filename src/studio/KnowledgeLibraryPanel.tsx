import { useState } from "react";
import {
  BAY_COUNT_TEMPLATE,
  DEFAULT_CATALOGUE,
  evaluateCalculationTemplate,
  insertDetailSymbol,
  instantiateAssembly,
  linkSpecificationClause,
  loadFavouritePalette,
  mapClassificationCode,
  resolveCatalogueProduct,
  roundTripPropertySet,
  saveFavouritePalette,
  searchKnowledgeLibrary,
  validateAssetName,
  type ClassificationSystem,
} from "./knowledgeLibrary";

const SEARCH_ITEMS = [
  { id: "1", title: "Galvanised Steel Post 65x65", tags: ["fencing", "steel"], requiredRole: "public" as const },
  { id: "2", title: "Internal Admin Margin Steel Sheet", tags: ["steel", "private"], requiredRole: "admin" as const },
];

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
    </div>
  );
}
