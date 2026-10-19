import { auditCrosswalkRelations } from "./audit-crosswalk-relations.mjs";
import { xrayExtensions } from "./extensions.mjs";

const refs = (prefix, count) => Array.from({ length: count }, (_, index) => `${prefix}${String(index + 1).padStart(2, "0")}`);

export const requiredAuditRefs = [
  ...refs("E", 10),
  ...refs("S1-G", 7), ...refs("S1-A", 4), ...refs("S1-W", 3),
  ...refs("S2-G", 6), ...refs("S2-A", 5),
  ...refs("S3-G", 5), ...refs("S3-A", 4),
  ...refs("S4-G", 7), ...refs("S4-A", 4),
  ...refs("S5-G", 5), ...refs("S5-A", 4), ...refs("S5-S", 2),
  ...refs("S6-G", 5), ...refs("S6-A", 4),
  ...refs("C-G", 5), ...refs("C-A", 4),
  ...refs("L", 12),
  "L13",
  "R-P0-01", "R-P0-02", "R-P0-03",
  "R-P1-01", "R-P1-02",
  "R-P2-01", "R-P2-02", "R-P2-03",
  "R-P3-01", "R-P3-02", "R-P3-03",
  "R-P4-01", "R-P4-02",
];

// Privacy-safe crosswalk from the generalized 2026-10-18 app audit to the
// existing A–Z requirements. The classified links distinguish direct matches
// from related scope and explicit unrepresented acceptance. This never changes
// a requirement's state or claims that a finding is implemented.
const auditCrosswalkSource = [
  { id: "AF-01", area: "Calibration", finding: "Use one per-sheet calibration record and show its source, revision, and conflicts wherever the sheet is used.", refs: ["E01", "S1-G04", "S1-A02", "S2-G01", "R-P0-02"] },
  { id: "AF-02", area: "Project and source identity", finding: "Keep documents, derived geometry, measurements, and tool proposals bound to the active project and source revision; fail closed on mismatch.", refs: ["E09", "S5-G01", "S5-A01", "R-P0-01"] },
  { id: "AF-03", area: "Trace-to-design continuity", finding: "Seed editable design from reviewed traced geometry while preserving original trace identity and separate quantity provenance; version and attribute authored edits, and show which parts changed versus remain source-linked.", refs: ["E02", "S3-G01", "S3-A01", "S3-A02", "R-P2-01"] },
  { id: "AF-04", area: "Takeoff reconciliation", finding: "Reconcile fragmented, duplicated, missing, and unclassified geometry before totals are shown, with the exact source page and region for every quantity.", refs: ["E03", "S2-G02", "S2-A01", "S2-A03", "R-P0-03"] },
  { id: "AF-05", area: "Sheet register and classification", finding: "Extract and confirm canonical drawing titles, disciplines, roles, numbers, and revisions from title blocks and drawing registers.", refs: ["E04", "S1-G01", "S1-G02", "S1-A01", "S1-A03", "R-P1-01"] },
  { id: "AF-06", area: "Drawing revisions", finding: "Track revision information and compare revisions without losing the source links used by dependent work.", refs: ["S1-G03"] },
  { id: "AF-07", area: "Searchable specifications", finding: "Make extracted specification and schedule text searchable and linked to the exact page and region that supplied it.", refs: ["S1-G05", "S1-A04"] },
  { id: "AF-08", area: "Related project documents", finding: "Support typed multi-file project document sets with explicit links between plans, reports, and supporting files.", refs: ["S1-G06"] },
  { id: "AF-09", area: "Missing-document review", finding: "Flag missing, superseded, or outdated documents for review instead of filling gaps with silent assumptions.", refs: ["S1-G07"] },
  { id: "AF-10", area: "Whole-building quantities", finding: "Cover the material and work families needed for a whole-building estimate, including site, concrete, structure, services, linings, finishes, and fixtures.", refs: ["S2-G03"] },
  { id: "AF-11", area: "Component classification", finding: "Classify components by what they are and by their trade or work package, not by a convenient but misleading label.", refs: ["S2-G04"] },
  { id: "AF-12", area: "Quantity provenance", finding: "Keep traced, dimensioned, inferred, and user-entered values distinct; leave unsupported types, heights, grades, and treatments as reviewable assumptions.", refs: ["S2-G05", "S2-A02"] },
  { id: "AF-13", area: "Evidence-bearing exports", finding: "Include item, quantity, unit, evidence state, source reference, and related part identities in exports.", refs: ["S2-G06"] },
  { id: "AF-14", area: "Reviewable assemblies", finding: "Show assembly components, stock lengths, waste basis, and unresolved assumptions before quantities are used for ordering.", refs: ["S2-A04"] },
  { id: "AF-15", area: "Stable measured quantities", finding: "Keep source takeoff values unchanged when presentation geometry is adjusted.", refs: ["S2-A05"] },
  { id: "AF-16", area: "Project datums and levels", finding: "Bind project identity, levels, floor references, and vertical datums to source evidence or an explicit user-confirmed assumption.", refs: ["S3-G02", "S3-A03"] },
  { id: "AF-17", area: "Renovation states", finding: "Represent existing, retained, removed, and new elements so renovation work can be scheduled and quantified separately.", refs: ["S3-G03"] },
  { id: "AF-18", area: "Design checks", finding: "Run design checks against current model objects and user-selected rule references, and show the evidence behind each result.", refs: ["S3-G04", "S3-A04"] },
  { id: "AF-19", area: "Exchange loss reports", finding: "Explain which identities, dimensions, layers, and source links survive each supported export and re-import path.", refs: ["S3-G05"] },
  { id: "AF-20", area: "Site workflow and active-project source", finding: "Use the active project's site information for boundary, levels, services, access, and constraints; link interpreted data to its source and keep unsupported assumptions explicit.", refs: ["E05", "S4-G01", "S4-A01", "R-P2-03"] },
  { id: "AF-21", area: "Site and survey records", finding: "Keep project-scoped records for boundaries, contours, survey points, levels, existing structures, access, setbacks, and service locations.", refs: ["S4-G02"] },
  { id: "AF-22", area: "Ground model and earthworks", finding: "Keep surveyed and interpreted site data in separate layers; calculate cut, fill, batter, retaining, and spoil only from a declared ground model with visible confidence and limits.", refs: ["S4-G03", "S4-A02"] },
  { id: "AF-23", area: "Setout and survey hold points", finding: "Represent site setout and survey hold points in the construction sequence, with the evidence required before dependent work proceeds.", refs: ["S4-G04"] },
  { id: "AF-24", area: "Services coordination", finding: "Keep water, sewer, stormwater, power, communications, and other service routes editable, trade-specific, and explicit about their connection assumptions.", refs: ["S4-G05", "S4-A03"] },
  { id: "AF-25", area: "External works quantities", finding: "Measure access, paving, fencing, landscape, and retaining work from active-project evidence.", refs: ["S4-G06"] },
  { id: "AF-26", area: "Site constraints and reports", finding: "Link geotechnical and site-constraint flags, required reports, and hold points to supplied or authoritative evidence; keep missing evidence visible as a blocker or assumption.", refs: ["S4-G07", "S4-A04"] },
  { id: "AF-27", area: "Visual source relationship", finding: "Keep traced, authored, and estimated parts visually distinct and counted, with each part tied to its source region, quantity basis, assumptions, and revision; preserve live tracing for unrecognized drawings with visible source identity and limitations.", refs: ["S5-G02", "S5-G03", "S5-A02", "S5-A03"] },
  { id: "AF-28", area: "Construction sequence visualization", finding: "Animate a reversible, cumulative construction sequence from foundation upward; each stage keeps completed pieces visible and adds only its next evidence-backed, counted components.", refs: ["E06", "S5-G04", "S5-A04", "R-P2-02"] },
  { id: "AF-29", area: "Model inspection controls", finding: "Keep camera, clipping, roof, wall, and framing controls attached to the selected source model and its evidence state.", refs: ["S5-G05"] },
  { id: "AF-30", area: "Estimate structure", finding: "Separate material, labour, preliminaries, equipment, waste, margin, tax, allowances, exclusions, and contingencies into reviewable estimate lines, alongside versioned rate libraries.", refs: ["E07", "S6-G01", "S6-A01", "R-P3-01"] },
  { id: "AF-31", area: "Rate provenance", finding: "Use versioned rates and show their source and effective date; keep them separate from measured quantities.", refs: ["S6-G02"] },
  { id: "AF-32", area: "Estimate readiness and explainable totals", finding: "Recalculate totals deterministically, explain every subtotal, and qualify or block totals when quantities, assumptions, or scope are missing or unreviewed; never present an estimate as a supplier quote, engineering approval, or construction instruction.", refs: ["S6-G03", "S6-A02", "S6-A04"] },
  { id: "AF-33", area: "Construction cost packages", finding: "Align estimate stages with the source-backed construction sequence and work packages.", refs: ["S6-G04"] },
  { id: "AF-34", area: "Frozen quote revisions", finding: "Preserve issued estimate revisions and the exact quantities, rates, exclusions, and decisions that changed.", refs: ["S6-G05", "S6-A03", "R-P3-03"] },
  { id: "AF-35", area: "Content-aware checks", finding: "Checks must inspect actual project contents and report missing evidence, source conflicts, and unresolved decisions.", refs: ["E08", "C-G01", "C-A02"] },
  { id: "AF-36", area: "Local construction rules", finding: "Let users select and update local rules with jurisdiction, edition, and effective date, and connect each check to the selected reference.", refs: ["C-G02", "R-P3-02"] },
  { id: "AF-37", area: "Clickable evidence citations", finding: "Show compact clickable citations that open the exact plan or rule passage and collapse without covering the workspace.", refs: ["C-G03", "C-A01"] },
  { id: "AF-38", area: "Assistant action boundaries", finding: "Bind tool proposals to the active project and source; require user review before edits are applied and record approval and outcome.", refs: ["C-G04", "C-A03"] },
  { id: "AF-39", area: "Safe diagnostics", finding: "Explain failures without exposing credentials or unrelated project data, and show unavailable providers as unavailable.", refs: ["C-G05", "C-A04"] },
  { id: "AF-40", area: "Project setup and document register", finding: "Start with project identity, typed document sets, stable source IDs, and links between plans and supporting files; run project-scoped checks for missing or superseded required documents before later stages consume them.", refs: ["L01", "R-P1-02"] },
  { id: "AF-41", area: "Site review and setout stage", finding: "Place survey, site constraints, and setout before earthworks and slab work in the construction sequence.", refs: ["L02"] },
  { id: "AF-42", area: "Preparation and earthworks stage", finding: "Show erosion controls, site access, temporary work, and earthworks before below-ground services and foundations.", refs: ["L03"] },
  { id: "AF-43", area: "Below-ground services stage", finding: "Coordinate below-ground service routes before the foundation and slab stage.", refs: ["L04"] },
  { id: "AF-44", area: "Foundations and slab stage", finding: "Show footings, slab preparation, reinforcement, and concrete with their required evidence and counted components.", refs: ["L05"] },
  { id: "AF-45", area: "Ground structure and framing stage", finding: "Build the ground-level structure and wall framing from the active project's evidence.", refs: ["L06"] },
  { id: "AF-46", area: "Roof and weatherproofing stage", finding: "Show roof structure, tie-downs, cladding, and weatherproofing after framing with their relevant source links.", refs: ["L07"] },
  { id: "AF-47", area: "External envelope stage", finding: "Place windows, doors, external envelope, and drainage in the sequence after roof structure.", refs: ["L08"] },
  { id: "AF-48", area: "Above-ground services stage", finding: "Sequence electrical, plumbing, ventilation, and other above-ground services with the work they depend on.", refs: ["L09"] },
  { id: "AF-49", area: "Internal linings and finishes stage", finding: "Show insulation, linings, wet-area protection, and internal finishes as separate cumulative stages.", refs: ["L10"] },
  { id: "AF-50", area: "Fitout and commissioning stage", finding: "Include fixtures, joinery, appliances, external work, and commissioning before final handover.", refs: ["L11"] },
  { id: "AF-51", area: "Inspection and closeout stage", finding: "Make inspections, defects, evidence handover, and closeout explicit final hold points.", refs: ["L12"] },
  { id: "AF-52", area: "Workspace layout", finding: "Protect drawing and model space, prevent persisted panels from clipping controls, and keep assistant UI from covering source evidence.", refs: ["E10"] },
  { id: "AF-53", area: "End-to-end revalidation", finding: "Recheck multi-document and revision workflows, new-project isolation, exports, reloads, and the generalized audit on a synthetic or explicitly approved public fixture.", refs: ["R-P4-01", "R-P4-02"] },
  { id: "AF-54", kind: "strength", area: "Drawing intake — observed strength", finding: "Imported source files retain their content identity and page count across the workflow.", refs: ["S1-W01"] },
  { id: "AF-55", kind: "strength", area: "Drawing evidence — observed strength", finding: "Page-level evidence can be connected to measurements and model elements.", refs: ["S1-W02"] },
  { id: "AF-56", kind: "strength", area: "Project continuity — observed strength", finding: "Source pages remain available while users work in other stages.", refs: ["S1-W03"] },
  { id: "AF-57", kind: "strength", area: "Source-linked geometry — observed strength", finding: "Source-linked geometry and inferred labels are useful for inspection.", refs: ["S5-S01"] },
  { id: "AF-58", kind: "strength", area: "Live trace — observed strength", finding: "The live trace helps users understand what the engine extracted from the active drawing.", refs: ["S5-S02"] },
  { id: "AF-59", area: "Stage-by-stage evidence and piece counts", finding: "Every construction stage must show its source requirement, each counted component, installation order, assumptions, and hold points; generic visual objects alone cannot satisfy a stage.", refs: ["L13"] },
];

const relationById = new Map(auditCrosswalkRelations.map((entry) => [entry.id, entry]));
export const auditCrosswalk = auditCrosswalkSource.map((entry) => {
  const relation = relationById.get(entry.id);
  if (!relation) throw new Error(`${entry.id}: missing direct/related/uncovered classification`);
  return {
    ...entry,
    ...relation,
    directExtensions: [...(relation.directExtensions ?? [])],
    relatedExtensions: [...(relation.relatedExtensions ?? [])],
    requirements: [...new Set([...relation.directRequirements, ...relation.relatedRequirements])],
    extensions: [...new Set([...(relation.directExtensions ?? []), ...(relation.relatedExtensions ?? [])])],
  };
});

export function validateAuditCrosswalk(requirementIds, extensionIds = new Set(xrayExtensions.map((extension) => extension.id))) {
  const ids = new Set(auditCrosswalk.map((entry) => entry.id));
  if (ids.size !== auditCrosswalk.length) throw new Error("Duplicate audit crosswalk ID");
  if (relationById.size !== auditCrosswalkSource.length || [...relationById.keys()].some((id) => !ids.has(id))) {
    throw new Error("Audit finding classifications do not exactly match the crosswalk");
  }
  const refs = auditCrosswalk.flatMap((entry) => entry.refs);
  const mappedRefs = new Set(refs);
  if (mappedRefs.size !== refs.length) throw new Error("Duplicate audit reference mapping");
  const missing = requiredAuditRefs.filter((ref) => !mappedRefs.has(ref));
  const extra = [...mappedRefs].filter((ref) => !requiredAuditRefs.includes(ref));
  if (missing.length || extra.length) throw new Error(`Audit refs incomplete: missing=${missing.join(",")}; extra=${extra.join(",")}`);
  let directLinks = 0;
  let relatedLinks = 0;
  let directExtensionLinks = 0;
  let relatedExtensionLinks = 0;
  let uncoveredGaps = 0;
  for (const entry of auditCrosswalk) {
    if (!entry.finding || !Array.isArray(entry.directRequirements) || !Array.isArray(entry.relatedRequirements) || !Array.isArray(entry.directExtensions) || !Array.isArray(entry.relatedExtensions) || !Array.isArray(entry.uncovered)) {
      throw new Error(`${entry.id}: missing finding classification`);
    }
    const direct = new Set(entry.directRequirements);
    const related = new Set(entry.relatedRequirements);
    const directExtensions = new Set(entry.directExtensions);
    const relatedExtensions = new Set(entry.relatedExtensions);
    if (direct.size !== entry.directRequirements.length || related.size !== entry.relatedRequirements.length) {
      throw new Error(`${entry.id}: duplicate direct or related requirement`);
    }
    if (directExtensions.size !== entry.directExtensions.length || relatedExtensions.size !== entry.relatedExtensions.length) {
      throw new Error(`${entry.id}: duplicate direct or related extension`);
    }
    if ([...direct].some((id) => related.has(id))) throw new Error(`${entry.id}: requirement is both direct and related`);
    if ([...directExtensions].some((id) => relatedExtensions.has(id))) throw new Error(`${entry.id}: extension is both direct and related`);
    if (entry.uncovered.some((gap) => !gap.trim())) throw new Error(`${entry.id}: empty uncovered acceptance gap`);
    if (!entry.requirements.length && !entry.extensions.length && !entry.uncovered.length) throw new Error(`${entry.id}: no mapping or uncovered scope`);
    directLinks += direct.size;
    relatedLinks += related.size;
    directExtensionLinks += directExtensions.size;
    relatedExtensionLinks += relatedExtensions.size;
    uncoveredGaps += entry.uncovered.length;
    for (const requirement of entry.requirements) {
      if (!requirementIds.has(requirement)) throw new Error(`${entry.id}: unknown A–Z requirement ${requirement}`);
    }
    for (const extension of entry.extensions) {
      if (!extensionIds.has(extension)) throw new Error(`${entry.id}: unknown X-Ray extension ${extension}`);
    }
  }
  const strengths = auditCrosswalk.filter((entry) => entry.kind === "strength").length;
  return {
    entries: auditCrosswalk.length,
    actionableFindings: auditCrosswalk.length - strengths,
    strengths,
    references: mappedRefs.size,
    directLinks,
    relatedLinks,
    directExtensionLinks,
    relatedExtensionLinks,
    uncoveredGaps,
  };
}

const auditReferenceSections = [
  ["E", 10, "Highest-priority product gaps"],
  ["S1-G", 7, "Stage 1 — Drawings: gaps to close"], ["S1-A", 4, "Stage 1 — Drawings: recommended acceptance"],
  ["S1-W", 3, "Stage 1 — Drawings: what is working"],
  ["S2-G", 6, "Stage 2 — Takeoff: gaps to close"], ["S2-A", 5, "Stage 2 — Takeoff: recommended acceptance"],
  ["S3-G", 5, "Stage 3 — Design: gaps to close"], ["S3-A", 4, "Stage 3 — Design: recommended acceptance"],
  ["S4-G", 7, "Stage 4 — Site: gaps to close"], ["S4-A", 4, "Stage 4 — Site: recommended acceptance"],
  ["S5-G", 5, "Stage 5 — Visualise: gaps to close"], ["S5-A", 4, "Stage 5 — Visualise: recommended acceptance"],
  ["S5-S", 2, "Stage 5 — Visualise: strengths"],
  ["S6-G", 5, "Stage 6 — Estimate: gaps to close"], ["S6-A", 4, "Stage 6 — Estimate: recommended acceptance"],
  ["C-G", 5, "Checks, assistant, diagnostics, and MCP: gaps to close"], ["C-A", 4, "Checks, assistant, diagnostics, and MCP: recommended acceptance"],
  ["L", 12, "Construction lifecycle gap map"],
];

export const auditReferenceIndex = requiredAuditRefs.map((id) => {
  const roadmap = /^R-P([0-4])-(\d{2})$/.exec(id);
  if (roadmap) return { id, section: `Prioritised roadmap — P${roadmap[1]}`, item: Number(roadmap[2]) };
  if (id === "L13") return { id, section: "Lifecycle completeness paragraph", item: 1, paragraph: 2 };
  for (const [prefix, count, section] of auditReferenceSections) {
    if (id.startsWith(prefix)) {
      const item = Number(id.slice(prefix.length));
      if (item >= 1 && item <= count) return { id, section, item };
    }
  }
  throw new Error(`No audit reference section for ${id}`);
});
