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
  "R-P0-01", "R-P0-02", "R-P0-03",
  "R-P1-01", "R-P1-02",
  "R-P2-01", "R-P2-02", "R-P2-03",
  "R-P3-01", "R-P3-02", "R-P3-03",
  "R-P4-01", "R-P4-02",
];

// Privacy-safe crosswalk from the generalized 2026-10-18 app audit to the
// existing A–Z requirements. This records alignment only; it never changes
// a requirement's state or claims that the finding is implemented.
export const auditCrosswalk = [
  { id: "AF-01", area: "Calibration", finding: "Use one per-sheet calibration record and show its source, revision, and conflicts wherever the sheet is used.", refs: ["E01", "S1-G04", "S1-A02", "S2-G01", "R-P0-02"], requirements: ["T-01", "T-10", "T-12", "D-08", "Q-07"] },
  { id: "AF-02", area: "Project and source identity", finding: "Keep documents, derived geometry, measurements, and tool proposals bound to the active project and source revision; fail closed on mismatch.", refs: ["E09", "S5-G01", "S5-A01", "R-P0-01"], requirements: ["A-05", "B-05", "D-01", "Q-01", "R-05", "U-13", "X-10", "Z-06"] },
  { id: "AF-03", area: "Trace-to-design continuity", finding: "Seed editable design from reviewed traced geometry while preserving original trace identity, authored edits, and separate quantity provenance.", refs: ["E02", "S3-G01", "S3-A01", "S3-A02", "R-P2-01"], requirements: ["C-08", "D-12", "PH-01", "R-05", "T-12", "X-06"] },
  { id: "AF-04", area: "Takeoff reconciliation", finding: "Reconcile fragmented, duplicated, missing, and unclassified geometry before totals are shown, with source regions for every quantity.", refs: ["E03", "S2-G02", "S2-A03", "R-P0-03"], requirements: ["Q-01", "Q-07", "T-03", "T-08", "T-10", "T-13"] },
  { id: "AF-05", area: "Sheet register and classification", finding: "Extract and confirm canonical drawing titles, disciplines, roles, numbers, and revisions from title blocks and drawing registers.", refs: ["E04", "S1-G01", "S1-G02", "S1-A01", "S1-A03", "R-P1-01"], requirements: ["D-02", "D-07", "D-09", "D-11", "D-12", "T-06"] },
  { id: "AF-06", area: "Drawing revisions", finding: "Track revision information and compare revisions without losing the source links used by dependent work.", refs: ["S1-G03"], requirements: ["D-09", "D-10", "D-15", "T-09", "V-02"] },
  { id: "AF-07", area: "Searchable specifications", finding: "Make extracted specification and schedule text searchable and linked to the exact page and region that supplied it.", refs: ["S1-G05", "S1-A04"], requirements: ["D-11", "K-06", "Q-01", "T-10"] },
  { id: "AF-08", area: "Related project documents", finding: "Support typed multi-file project document sets with explicit links between plans, reports, and supporting files.", refs: ["S1-G06"], requirements: ["D-01", "I-10", "I-13", "J-02"] },
  { id: "AF-09", area: "Missing-document review", finding: "Flag missing, superseded, or outdated documents for review instead of filling gaps with silent assumptions.", refs: ["S1-G07"], requirements: ["D-09", "D-12", "Q-05", "U-09"] },
  { id: "AF-10", area: "Whole-building quantities", finding: "Cover the material and work families needed for a whole-building estimate, including site, concrete, structure, services, linings, finishes, and fixtures.", refs: ["E05", "S2-G03"], requirements: ["E-08", "H-06", "H-08", "L-03", "N-01", "S-07", "S-10", "T-06", "T-07", "Y-05"] },
  { id: "AF-11", area: "Component classification", finding: "Classify components by what they are and by their trade or work package, not by a convenient but misleading label.", refs: ["S2-G04"], requirements: ["K-05", "T-06", "T-07", "T-15"] },
  { id: "AF-12", area: "Quantity provenance", finding: "Keep traced, dimensioned, inferred, and user-entered values distinct; leave unsupported types, heights, grades, and treatments as reviewable assumptions.", refs: ["S2-G05", "S2-A02"], requirements: ["Q-14", "T-12", "T-13"] },
  { id: "AF-13", area: "Evidence-bearing exports", finding: "Include item, quantity, unit, evidence state, source reference, and related part identities in exports.", refs: ["S2-G06", "S2-A01"], requirements: ["I-08", "I-09", "Q-01", "T-13"] },
  { id: "AF-14", area: "Reviewable assemblies", finding: "Show assembly components, stock lengths, waste basis, and unresolved assumptions before quantities are used for ordering.", refs: ["S2-A04"], requirements: ["E-08", "E-09", "T-07", "T-11", "T-12"] },
  { id: "AF-15", area: "Stable measured quantities", finding: "Keep source takeoff values unchanged when presentation geometry is adjusted.", refs: ["S2-A05"], requirements: ["R-05", "T-12", "T-14"] },
  { id: "AF-16", area: "Project datums and levels", finding: "Bind project identity, levels, floor references, and vertical datums to source evidence or an explicit user-confirmed assumption.", refs: ["S3-G02", "S3-A03"], requirements: ["G-01", "J-01", "Q-01", "T-05"] },
  { id: "AF-17", area: "Renovation states", finding: "Represent existing, retained, removed, and new elements so renovation work can be scheduled and quantified separately.", refs: ["S3-G03"], requirements: ["PH-01", "PH-02", "PH-03"] },
  { id: "AF-18", area: "Design checks", finding: "Run design checks against current model objects and user-selected rule references, and show the evidence behind each result.", refs: ["S3-G04", "S3-A04"], requirements: ["Q-05", "Q-07", "Q-09", "Q-10"] },
  { id: "AF-19", area: "Exchange loss reports", finding: "Explain which identities, dimensions, layers, and source links survive each supported export and re-import path.", refs: ["S3-G05"], requirements: ["I-03", "I-14", "C-06", "D-12", "V-13"] },
  { id: "AF-20", area: "Active-project site source", finding: "Build site work from a site page in the active project and keep each interpreted boundary or level linked to its source region and revision.", refs: ["S4-G01", "S4-A01", "R-P2-03"], requirements: ["D-01", "G-05", "L-01", "Q-01", "T-10"] },
  { id: "AF-21", area: "Site and survey records", finding: "Keep project-scoped records for boundaries, contours, survey points, levels, existing structures, access, setbacks, and service locations.", refs: ["S4-G02"], requirements: ["G-02", "G-05", "G-06", "G-07", "L-01", "T-05"] },
  { id: "AF-22", area: "Ground model and earthworks", finding: "Calculate cut, fill, batter, retaining, and spoil only from a declared ground model with visible confidence and limits.", refs: ["S4-G03", "S4-A02"], requirements: ["L-02", "L-03", "Q-04", "T-05"] },
  { id: "AF-23", area: "Setout and survey hold points", finding: "Represent site setout and survey hold points in the construction sequence, with the evidence required before dependent work proceeds.", refs: ["S4-G04"], requirements: ["F-06", "G-02", "G-13", "Q-01", "SO-01"] },
  { id: "AF-24", area: "Services coordination", finding: "Keep water, sewer, stormwater, power, communications, and other service routes editable, trade-specific, and explicit about their connection assumptions.", refs: ["S4-G05", "S4-A03"], requirements: ["H-06", "H-08", "N-08", "N-10", "Y-05"] },
  { id: "AF-25", area: "External works quantities", finding: "Measure access, paving, fencing, landscape, and retaining work from active-project evidence.", refs: ["S4-G06"], requirements: ["L-01", "L-06", "L-07", "T-04", "T-06"] },
  { id: "AF-26", area: "Site constraints and reports", finding: "Link geotechnical and site-constraint flags to the supplied source document or an authoritative selected reference, and keep missing reports visible.", refs: ["S4-G07", "S4-A04"], requirements: ["G-12", "L-01", "Q-08", "Q-09", "Q-10", "S-10"] },
  { id: "AF-27", area: "Visual source relationship", finding: "Keep traced, authored, and estimated parts visually distinct and counted, with each part tied to its source region, assumptions, and revision.", refs: ["S5-G02", "S5-G03", "S5-A02", "S5-A03"], requirements: ["Q-01", "Q-14", "R-04", "R-05", "T-10", "T-12"] },
  { id: "AF-28", area: "Construction sequence visualization", finding: "Build a reversible, cumulative construction sequence from foundation upward; each stage keeps completed pieces visible and adds only its next evidence-backed, counted components.", refs: ["E06", "S5-G04", "S5-A04", "R-P2-02"], requirements: ["F-05", "PH-01", "Q-04", "R-04", "R-05", "T-03", "T-07"] },
  { id: "AF-29", area: "Model inspection controls", finding: "Keep camera, clipping, roof, wall, and framing controls attached to the selected source model and its evidence state.", refs: ["S5-G05"], requirements: ["R-01", "R-02", "R-03", "R-06", "R-07", "U-04"] },
  { id: "AF-30", area: "Estimate structure", finding: "Separate material, labour, preliminaries, equipment, waste, margin, tax, allowances, exclusions, and contingencies into reviewable estimate lines.", refs: ["E07", "S6-G01", "S6-A01", "R-P3-01"], requirements: ["E-08", "E-09", "E-10", "E-15", "J-03"] },
  { id: "AF-31", area: "Rate provenance", finding: "Use versioned rates and show their source and effective date; keep them separate from measured quantities.", refs: ["S6-G02"], requirements: ["E-03", "E-04", "E-12", "P-07", "K-12"] },
  { id: "AF-32", area: "Estimate readiness blockers", finding: "Qualify or block totals when quantities, assumptions, or scope are missing or unreviewed; never present an estimate as a supplier quote, engineering approval, or construction instruction.", refs: ["S6-G03", "S6-A02", "S6-A04"], requirements: ["E-09", "E-11", "E-13", "J-03", "Q-14"] },
  { id: "AF-33", area: "Construction cost packages", finding: "Align estimate stages with the source-backed construction sequence and work packages.", refs: ["S6-G04"], requirements: ["E-08", "E-15", "J-04", "J-10", "T-06"] },
  { id: "AF-34", area: "Frozen quote revisions", finding: "Preserve issued estimate revisions and the exact quantities, rates, exclusions, and decisions that changed.", refs: ["S6-G05", "S6-A03", "R-P3-03"], requirements: ["B-12", "E-13", "E-14", "J-09", "Q-11", "V-01"] },
  { id: "AF-35", area: "Content-aware checks", finding: "Checks must inspect actual project contents and report missing evidence, source conflicts, and unresolved decisions.", refs: ["E08", "C-G01", "C-A02"], requirements: ["Q-01", "Q-05", "Q-07", "Q-14"] },
  { id: "AF-36", area: "Local construction rules", finding: "Let users select and update local rules with jurisdiction, edition, and effective date, and connect each check to the selected reference.", refs: ["C-G02", "R-P3-02"], requirements: ["J-02", "K-06", "Q-09", "Q-10"] },
  { id: "AF-37", area: "Clickable evidence citations", finding: "Show compact clickable citations that open the exact plan or rule passage and collapse without covering the workspace.", refs: ["C-G03", "C-A01"], requirements: ["Q-01", "Q-11", "U-03", "U-05"] },
  { id: "AF-38", area: "Assistant action boundaries", finding: "Bind tool proposals to the active project and source; require user review before edits are applied and record approval and outcome.", refs: ["C-G04", "C-A03"], requirements: ["X-10", "X-12", "X-13", "Z-06"] },
  { id: "AF-39", area: "Safe diagnostics", finding: "Explain failures without exposing credentials or unrelated project data, and show unavailable providers as unavailable.", refs: ["C-G05", "C-A04"], requirements: ["Q-11", "U-14", "X-10", "Z-08"] },
  { id: "AF-40", area: "Project setup and document register", finding: "Start with project identity, document register, stable source IDs, and typed references before later stages consume the data.", refs: ["L01", "R-P1-02"], requirements: ["B-01", "D-01", "D-02", "J-02", "Q-01", "Z-06"] },
  { id: "AF-41", area: "Site review and setout stage", finding: "Place survey, site constraints, and setout before earthworks and slab work in the construction sequence.", refs: ["L02"], requirements: ["F-06", "G-02", "G-05", "L-01", "Q-09", "SO-01"] },
  { id: "AF-42", area: "Preparation and earthworks stage", finding: "Show erosion controls, site access, temporary work, and earthworks before below-ground services and foundations.", refs: ["L03"], requirements: ["F-12", "L-03", "L-11", "Q-04"] },
  { id: "AF-43", area: "Below-ground services stage", finding: "Coordinate below-ground service routes before the foundation and slab stage.", refs: ["L04"], requirements: ["H-06", "H-08", "N-10", "Y-05"] },
  { id: "AF-44", area: "Foundations and slab stage", finding: "Show footings, slab preparation, reinforcement, and concrete with their required evidence and counted components.", refs: ["L05"], requirements: ["E-08", "Q-04", "S-07", "S-10", "T-05", "T-07"] },
  { id: "AF-45", area: "Ground structure and framing stage", finding: "Build the ground-level structure and wall framing from the active project's evidence.", refs: ["L06"], requirements: ["PH-01", "R-04", "S-08", "T-07"] },
  { id: "AF-46", area: "Roof and weatherproofing stage", finding: "Show roof structure, tie-downs, cladding, and weatherproofing after framing with their relevant source links.", refs: ["L07"], requirements: ["E-08", "H-08", "R-06", "S-08", "T-07"] },
  { id: "AF-47", area: "External envelope stage", finding: "Place windows, doors, external envelope, and drainage in the sequence after roof structure.", refs: ["L08"], requirements: ["D-12", "H-08", "R-06", "T-06"] },
  { id: "AF-48", area: "Above-ground services stage", finding: "Sequence electrical, plumbing, ventilation, and other above-ground services with the work they depend on.", refs: ["L09"], requirements: ["H-06", "N-01", "N-08", "Y-05"] },
  { id: "AF-49", area: "Internal linings and finishes stage", finding: "Show insulation, linings, wet-area protection, and internal finishes as separate cumulative stages.", refs: ["L10"], requirements: ["E-08", "J-02", "PH-01", "R-04", "T-07"] },
  { id: "AF-50", area: "Fitout and commissioning stage", finding: "Include fixtures, joinery, appliances, external work, and commissioning before final handover.", refs: ["L11"], requirements: ["E-08", "L-06", "N-14", "O-02", "O-03"] },
  { id: "AF-51", area: "Inspection and closeout stage", finding: "Make inspections, defects, evidence handover, and closeout explicit final hold points.", refs: ["L12"], requirements: ["F-06", "J-14", "O-03", "Q-01", "Q-11"] },
  { id: "AF-52", area: "Workspace layout", finding: "Protect drawing and model space, prevent persisted panels from clipping controls, and keep assistant UI from covering source evidence.", refs: ["E10"], requirements: ["U-03", "U-04", "U-05", "U-08", "U-09"] },
  { id: "AF-53", area: "End-to-end revalidation", finding: "Recheck multi-document and revision workflows, new-project isolation, exports, reloads, and the generalized audit on a synthetic or explicitly approved public fixture.", refs: ["R-P4-01", "R-P4-02"], requirements: ["Q-02", "Q-11", "Q-12", "U-13", "Z-06", "Z-14"] },
  { id: "AF-54", kind: "strength", area: "Drawing intake — observed strength", finding: "Imported source files retain their content identity and page count across the workflow.", refs: ["S1-W01"], requirements: ["D-01", "Q-01"] },
  { id: "AF-55", kind: "strength", area: "Drawing evidence — observed strength", finding: "Page-level evidence can be connected to measurements and model elements.", refs: ["S1-W02"], requirements: ["Q-01", "R-05", "T-10"] },
  { id: "AF-56", kind: "strength", area: "Project continuity — observed strength", finding: "Source pages remain available while users work in other stages.", refs: ["S1-W03"], requirements: ["D-01", "R-05", "U-03"] },
  { id: "AF-57", kind: "strength", area: "Source-linked geometry — observed strength", finding: "Source-linked geometry and inferred labels are useful for inspection.", refs: ["S5-S01"], requirements: ["Q-01", "R-05", "T-12"] },
  { id: "AF-58", kind: "strength", area: "Live trace — observed strength", finding: "The live trace helps users understand what the engine extracted from the active drawing.", refs: ["S5-S02"], requirements: ["D-01", "R-04", "R-05"] },
];

export function validateAuditCrosswalk(requirementIds) {
  const ids = new Set(auditCrosswalk.map((entry) => entry.id));
  if (ids.size !== auditCrosswalk.length) throw new Error("Duplicate audit crosswalk ID");
  const refs = auditCrosswalk.flatMap((entry) => entry.refs);
  const mappedRefs = new Set(refs);
  if (mappedRefs.size !== refs.length) throw new Error("Duplicate audit reference mapping");
  const missing = requiredAuditRefs.filter((ref) => !mappedRefs.has(ref));
  const extra = [...mappedRefs].filter((ref) => !requiredAuditRefs.includes(ref));
  if (missing.length || extra.length) throw new Error(`Audit refs incomplete: missing=${missing.join(",")}; extra=${extra.join(",")}`);
  for (const entry of auditCrosswalk) {
    if (!entry.finding || !entry.requirements.length) throw new Error(`${entry.id}: missing finding or A–Z mapping`);
    for (const requirement of entry.requirements) {
      if (!requirementIds.has(requirement)) throw new Error(`${entry.id}: unknown A–Z requirement ${requirement}`);
    }
  }
  const strengths = auditCrosswalk.filter((entry) => entry.kind === "strength").length;
  return {
    entries: auditCrosswalk.length,
    actionableFindings: auditCrosswalk.length - strengths,
    strengths,
    references: mappedRefs.size,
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
  for (const [prefix, count, section] of auditReferenceSections) {
    if (id.startsWith(prefix)) {
      const item = Number(id.slice(prefix.length));
      if (item >= 1 && item <= count) return { id, section, item };
    }
  }
  throw new Error(`No audit reference section for ${id}`);
});
