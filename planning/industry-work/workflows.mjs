import { categories } from "../professional-coverage/catalogue.mjs";
import { industries } from "../professional-coverage/industries.mjs";
import { auditCrosswalk } from "../professional-coverage/audit-crosswalk.mjs";
import { xrayExtensions } from "../professional-coverage/extensions.mjs";

const reviewedAt = "2026-10-19";
const requirementIds = new Set(
  categories.flatMap((category) => category.items.map((item) => item.id)),
);
const crosswalkById = new Map(auditCrosswalk.map((finding) => [finding.id, finding]));

function registryCrosswalkMapping(finding) {
  return {
    findingId: finding.id,
    // Preserve the entire published finding verbatim before applying registry-only overlays.
    sourceFinding: {
      ...finding,
      refs: [...finding.refs],
      requirements: [...finding.requirements],
      directRequirements: [...finding.directRequirements],
      relatedRequirements: [...finding.relatedRequirements],
      directExtensions: [...finding.directExtensions],
      relatedExtensions: [...finding.relatedExtensions],
      uncovered: [...finding.uncovered],
    },
    directRequirements: [...finding.directRequirements],
    relatedRequirements: [...finding.relatedRequirements],
    directExtensions: [...finding.directExtensions],
    relatedExtensions: [...finding.relatedExtensions],
    uncovered: [...finding.uncovered],
  };
}

// Stable mnemonic identities are explicit. IND-## values remain compatibility aliases only.
const codebook = [
  ["IND-01", "RAR", "built"], ["IND-02", "CAR", "built"], ["IND-03", "HMX", "built"],
  ["IND-04", "DDT", "documentation"], ["IND-05", "BIM", "documentation"], ["IND-06", "IDF", "built"],
  ["IND-07", "HCO", "built"], ["IND-08", "UDP", "site-land"], ["IND-09", "LAR", "site-land"],
  ["IND-10", "AEC", "site-land"], ["IND-11", "SUR", "site-land"], ["IND-12", "RCB", "documentation"],
  ["IND-13", "CLD", "site-land"], ["IND-14", "EEX", "site-land"], ["IND-15", "RDH", "civil-infrastructure"],
  ["IND-16", "RLT", "civil-infrastructure"], ["IND-17", "AVI", "civil-infrastructure"], ["IND-18", "PCM", "civil-infrastructure"],
  ["IND-19", "TTP", "site-land"], ["IND-20", "SDF", "civil-infrastructure"], ["IND-21", "WWU", "civil-infrastructure"],
  ["IND-22", "GEO", "site-land"], ["IND-23", "STB", "built"], ["IND-24", "CPC", "fabrication"],
  ["IND-25", "TMB", "fabrication"], ["IND-26", "MTR", "built"], ["IND-27", "BSS", "civil-infrastructure"],
  ["IND-28", "FGE", "built"], ["IND-29", "ROC", "built"], ["IND-30", "HVC", "building-systems"],
  ["IND-31", "PGS", "building-systems"], ["IND-32", "FPS", "building-systems"], ["IND-33", "EBS", "building-systems"],
  ["IND-34", "CTL", "building-systems"], ["IND-35", "ICT", "building-systems"], ["IND-36", "REV", "building-systems"],
  ["IND-37", "EDS", "energy-performance"], ["IND-38", "QSC", "commercial-delivery"], ["IND-39", "RBL", "built", ["IND-69", "BGC", "Builders and general contractors"]],
  ["IND-40", "SSC", "commercial-delivery"], ["IND-41", "JKF", "fabrication"], ["IND-42", "MWF", "fabrication"],
  ["IND-43", "FGB", "built"], ["IND-44", "FTF", "built"], ["IND-45", "DRH", "demolition-circular"],
  ["IND-46", "MPC", "fabrication"], ["IND-47", "MIM", "fabrication"], ["IND-48", "ARP", "fabrication"],
  ["IND-49", "MDP", "fabrication"], ["IND-50", "IPC", "civil-infrastructure"], ["IND-51", "MQM", "civil-infrastructure"],
  ["IND-52", "PGT", "civil-infrastructure"], ["IND-53", "OGP", "civil-infrastructure"], ["IND-54", "TEL", "civil-infrastructure"],
  ["IND-55", "ARI", "site-land"], ["IND-56", "ETE", "temporary-events"], ["IND-57", "FPM", "operations-assets"],
  ["IND-58", "PSO", "operations-assets"], ["IND-59", "DOP", "commercial-delivery"], ["IND-60", "BCI", "assurance-forensic"],
  ["IND-61", "ILA", "assurance-forensic"], ["IND-62", "ERT", "documentation"], ["IND-63", "HLC", "built"],
  ["IND-64", "DCC", "built"], ["IND-65", "RHR", "built"], ["IND-66", "WLI", "built"],
  ["IND-67", "SMB", "fabrication"], ["IND-68", "RWC", "demolition-circular"],
];

const familyTemplates = {
  built: {
    title: "Built environment delivery",
    focus: "Design and construction evidence stays tied to the selected drawing/model revision.",
    layout: { primaryPane: "source-and-model", leftRail: "project-sheets-stages", rightRail: "sources-settings-review", visualization: "drawing-model-paired" },
    stages: [
      ["existing", "Record existing conditions and design constraints"],
      ["coordinate", "Coordinate discipline packages, detail, and issue set"],
    ],
    actionVerb: "Coordinate design and build evidence",
  },
  documentation: {
    title: "Digital and document delivery",
    focus: "Source identity, model/data exchange, review findings, and issue history.",
    layout: { primaryPane: "source-review", leftRail: "document-tree-revisions", rightRail: "metadata-validation-issues", visualization: "source-and-diff" },
    stages: [
      ["ingest", "Register source files, coordinates, and exchange requirements"],
      ["issue", "Check, coordinate, and publish a controlled information package"],
    ],
    actionVerb: "Manage source and revision evidence",
  },
  "site-land": {
    title: "Land, survey, and site delivery",
    focus: "Survey control, coordinate reference systems, terrain, boundaries, and site constraints.",
    layout: { primaryPane: "site-map-and-survey", leftRail: "layers-control-points", rightRail: "datums-constraints-reports", visualization: "plan-profile-surface" },
    stages: [
      ["control", "Establish survey control, boundary, and vertical datum"],
      ["surface", "Build a traceable terrain and constraints interpretation"],
    ],
    actionVerb: "Review site and survey evidence",
  },
  "civil-infrastructure": {
    title: "Civil and infrastructure delivery",
    focus: "Corridor/network geometry, levels, interfaces, construction staging, and asset handover.",
    layout: { primaryPane: "corridor-network-model", leftRail: "alignment-assets-packages", rightRail: "levels-interfaces-review", visualization: "plan-profile-section" },
    stages: [
      ["basis", "Set design basis, corridor/network limits, and operating constraints"],
      ["integrate", "Coordinate interfaces, staged construction, and asset records"],
    ],
    actionVerb: "Coordinate infrastructure package",
  },
  "building-systems": {
    title: "Building systems and services",
    focus: "Routes, equipment, penetrations, discipline interfaces, testing, and commissioning evidence.",
    layout: { primaryPane: "services-model", leftRail: "systems-and-zones", rightRail: "loads-routes-clashes-tests", visualization: "service-routing" },
    stages: [
      ["design", "Define system basis, equipment, zones, and connection points"],
      ["install", "Coordinate routes, interfaces, tests, and commissioning"],
    ],
    actionVerb: "Coordinate services and test evidence",
  },
  "energy-performance": {
    title: "Energy and performance assessment",
    focus: "Scenario inputs, model boundary, versioned calculations, uncertainty, and comparison.",
    layout: { primaryPane: "performance-model", leftRail: "scenarios-inputs", rightRail: "assumptions-results-review", visualization: "scenario-comparison" },
    stages: [
      ["baseline", "Declare baseline, boundary conditions, and data quality"],
      ["compare", "Run and review alternatives with recorded assumptions"],
    ],
    actionVerb: "Compare reviewed performance scenarios",
  },
  "commercial-delivery": {
    title: "Commercial and project delivery",
    focus: "Scope, estimate basis, procurement decisions, variations, progress, and closeout.",
    layout: { primaryPane: "scope-cost-package", leftRail: "work-packages-estimate", rightRail: "rates-assumptions-approvals", visualization: "cost-and-progress" },
    stages: [
      ["scope", "Define package scope, exclusions, quantities, and estimate basis"],
      ["procure", "Review rates, procurement choices, changes, and site records"],
    ],
    actionVerb: "Prepare and reconcile delivery package",
  },
  fabrication: {
    title: "Fabrication and product release",
    focus: "Configuration, detail, material, fabrication/assembly sequence, QA, and release evidence.",
    layout: { primaryPane: "assembly-and-drawing", leftRail: "parts-operations-revisions", rightRail: "materials-tolerances-inspection", visualization: "exploded-assembly" },
    stages: [
      ["detail", "Resolve configuration, interfaces, materials, and detail"],
      ["release", "Plan fabrication, inspection, installation, and controlled release"],
    ],
    actionVerb: "Prepare and verify fabrication release",
  },
  "demolition-circular": {
    title: "Demolition, remediation, and circular works",
    focus: "Existing-asset evidence, service isolation, hazards, salvage, waste streams, and clearance.",
    layout: { primaryPane: "existing-asset-map", leftRail: "retained-removed-inventory", rightRail: "hazards-isolations-waste", visualization: "selective-demolition" },
    stages: [
      ["investigate", "Survey existing assets, hazards, and service isolation needs"],
      ["remove", "Sequence removal, salvage, waste tracking, and clearance"],
    ],
    actionVerb: "Record controlled removal and recovery evidence",
  },
  "temporary-events": {
    title: "Temporary works and event delivery",
    focus: "Venue/site limits, temporary configuration, installation, operating checks, and demobilisation.",
    layout: { primaryPane: "venue-and-rigging", leftRail: "assets-zones-sequence", rightRail: "loads-access-inspection", visualization: "temporary-configuration" },
    stages: [
      ["fit", "Check venue/site geometry, inventory, and setup constraints"],
      ["operate", "Coordinate installation, operation, strike, and asset return"],
    ],
    actionVerb: "Verify temporary setup and strike",
  },
  "operations-assets": {
    title: "Operations and asset ownership",
    focus: "Asset identity, as-built handover, condition, maintenance, renewal, and operational records.",
    layout: { primaryPane: "asset-register-and-model", leftRail: "assets-systems-maintenance", rightRail: "warranties-inspections-condition", visualization: "asset-location-and-history" },
    stages: [
      ["baseline", "Register asset identity, condition, and supplied records"],
      ["maintain", "Plan inspections, work orders, renewals, and verified updates"],
    ],
    actionVerb: "Maintain asset and condition evidence",
  },
  "assurance-forensic": {
    title: "Assurance and forensic review",
    focus: "Question, evidence provenance, applicable criteria, findings, limitations, and authorized decisions.",
    layout: { primaryPane: "evidence-and-findings", leftRail: "criteria-documents", rightRail: "citations-limitations-actions", visualization: "evidence-overlay" },
    stages: [
      ["criteria", "Define review question, applicable criteria, and evidence scope"],
      ["findings", "Record source-linked findings, limitations, and disposition"],
    ],
    actionVerb: "Review evidence against selected criteria",
  },
};

const coreStages = [
  { id: "CORE.STG.001", order: 10, title: "Set project scope and jurisdiction", applies: "required", inputs: ["project identity", "primary industry", "jurisdiction", "scope and intended use"], outputs: ["scope record", "jurisdiction selection", "applicability questions"], stageState: "not-started", researchState: "jurisdiction-dependent" },
  { id: "CORE.STG.002", order: 20, title: "Register source documents and revisions", applies: "required", inputs: ["drawings", "specifications", "supporting reports", "source revisions"], outputs: ["source register", "revision identity", "missing-document flags"], stageState: "not-started", researchState: "project-evidence-dependent" },
  { id: "CORE.STG.003", order: 30, title: "Choose the work package and stage route", applies: "required", inputs: ["scope record", "registered sources", "selected profile"], outputs: ["ordered stage route", "cross-industry links", "hold points"], stageState: "not-started", researchState: "profile-dependent" },
  { id: "CORE.STG.004", order: 900, title: "Review stage evidence and unresolved decisions", applies: "required", inputs: ["stage outputs", "sources", "assumptions", "review rules"], outputs: ["review record", "open issues", "authorized decisions"], stageState: "not-started", researchState: "jurisdiction-dependent" },
  { id: "CORE.STG.005", order: 910, title: "Prepare closeout and handover records", applies: "required", inputs: ["reviewed evidence", "as-built/update records", "recipient/scope"], outputs: ["handover package", "open-item list", "receipt record if supported"], stageState: "not-started", researchState: "profile-dependent" },
  { id: "CORE.STG.006", order: 920, title: "Record operation and maintenance follow-up", applies: "conditional", condition: "Apply where the work creates or changes an asset requiring operations or maintenance records.", inputs: ["handover package", "asset identity", "warranties and maintenance information"], outputs: ["asset/maintenance record", "follow-up evidence"], stageState: "not-started", researchState: "asset-dependent" },
].map((stage) => ({
  ...stage,
  kind: "shared-template",
  evidenceRefs: [], settingRefs: [], toolRefs: ["CORE.TOOL.001", "CORE.TOOL.005"],
  actionRefs: ["CORE.ACT.001", "CORE.ACT.002"], controlRefs: ["CORE.ACT.001", "CORE.ACT.002"],
  aZCategoryRefs: ["A", "B", "D", "I", "Q", "U", "V", "Z"],
  directRequirementRefs: [], relatedRequirementRefs: [], directExtensionRefs: [], relatedExtensionRefs: [], uncovered: [], crosswalkFindings: [],
  sourceRefs: [], workflowState: "template", capabilityState: "not-assessed",
}));

const familyStages = Object.entries(familyTemplates).flatMap(([familyId, family]) => family.stages.map(([key, title], index) => ({
  id: `FAM.${familyId.toUpperCase()}.STG.${String(index + 1).padStart(3, "0")}`,
  order: 100 + index * 10,
  title,
  familyId,
  templateKey: key,
  kind: "family-template",
  applies: "required",
  inputs: ["project-scoped source data", "profile-specific brief", "declared assumptions"],
  outputs: ["source-linked work package", "reviewable assumptions", "stage evidence set"],
  evidenceRefs: [], settingRefs: [], toolRefs: ["CORE.TOOL.001", "CORE.TOOL.002", `FAM.${familyId.toUpperCase()}.TOOL.001`],
  actionRefs: [], controlRefs: [], aZCategoryRefs: [], directRequirementRefs: [], relatedRequirementRefs: [], directExtensionRefs: [], relatedExtensionRefs: [], uncovered: [],
  crosswalkFindings: [], sourceRefs: [], stageState: "not-started", capabilityState: "not-assessed",
  researchState: "research-needed", workflowState: "starter-template",
})));

const officialSources = [
  {
    id: "RBL.SRC.ICSM-AGRS-METADATA", issuer: "Intergovernmental Committee on Surveying and Mapping",
    jurisdiction: "Australia", title: "Preparing metadata for GDA2020 and the Australian Geospatial Reference System", edition: "Version 2 technical metadata guidance",
    effectiveDate: "Public technical guidance; not legislation or a survey certification standard",
    effectiveCondition: "Metadata-field reference only. The actual source, project applicability, datum realization and responsible survey professional remain project-specific and must be checked independently.",
    reviewedAt, currentAsOf: reviewedAt, access: "Public ICSM PDF. Capture source links and operator-reported metadata; do not copy document content into the app.",
    researchState: "metadata-field-reference-only; no survey-quality-validation-claim", url: "https://www.icsm.gov.au/sites/default/files/Preparing%20metadata%20for%20the%20Australian%20Geospatial%20Reference%20System_v2.pdf",
  },
  {
    id: "RBL.SRC.QG-BUILD-LAWS", issuer: "Queensland Department of Housing and Public Works / Business Queensland",
    jurisdiction: "Queensland, Australia", title: "Building laws and codes", edition: "Official current web guidance; NCC transition information",
    effectiveDate: "NCC 2022 commenced 2023-05-01; QLD NCC 2025 commencement is delayed to 2027-05-01",
    effectiveCondition: "For Queensland projects, use the code edition and transition rules applicable to the project's approval/date; NCC 2022 remains current in QLD until the announced 2027-05-01 NCC 2025 commencement, subject to later updates.",
    reviewedAt, currentAsOf: reviewedAt, access: "Public government page; it links to code materials. Code text reuse/licence permissions have not been verified; store links and user-provided lawful copies, not copied extracts.",
    researchState: "reviewed-for-jurisdiction-overview", url: "https://www.business.qld.gov.au/industries/building-property-development/building-construction/laws-codes-standards/building",
  },
  {
    id: "RBL.SRC.NCC-ADOPTION", issuer: "Queensland Department of Housing and Public Works / Business Queensland",
    jurisdiction: "Queensland, Australia", title: "Delayed adoption of NCC 2025 in Queensland", edition: "Official current adoption notice reviewed 2026-10-19",
    effectiveDate: "Queensland NCC 2025 adoption delayed to 2027-05-01; NCC 2022 continues before that date, subject to applicable transition rules",
    effectiveCondition: "Resolve the code edition and transitional provisions using the project approval/application date and any applicable Queensland variation; verify the official notice again when the project is assessed.",
    reviewedAt, currentAsOf: reviewedAt, access: "Public government guidance linking code adoption. Cite the edition and effective date; do not reproduce code text without confirming permission.",
    researchState: "reviewed-for-Queensland-adoption-date; project-date-applicability-open", url: "https://www.business.qld.gov.au/industries/building-property-development/building-construction/laws-codes-standards/delayed-adoption-ncc",
  },
  {
    id: "RBL.SRC.QDC", issuer: "Queensland Department of Housing and Public Works / Business Queensland",
    jurisdiction: "Queensland, Australia", title: "Queensland Development Code", edition: "Official current web page and mandatory parts",
    effectiveDate: "QHC transition period 2026-09-01 through 2029-09-01; MP 1.1 publication 2026-08-14",
    effectiveCondition: "During QHC transition, applicability depends on whether a local government planning scheme specifies adoption; otherwise earlier QDC siting provisions or local planning provisions may continue.",
    reviewedAt, currentAsOf: reviewedAt, access: "Public government page and linked documents. Confirm applicable local planning scheme and project approval date; document reuse terms for linked code PDFs are not assessed.",
    researchState: "reviewed-with-local-applicability-open", url: "https://www.business.qld.gov.au/industries/building-property-development/building-construction/laws-codes-standards/queensland-development-code",
  },
  {
    id: "RBL.SRC.EXCAVATION", issuer: "Workplace Health and Safety Queensland",
    jurisdiction: "Queensland, Australia", title: "Excavation work Code of Practice 2021", edition: "Queensland approved code; commencement and variation listed as 2021-02-23",
    effectiveDate: "2021-02-23", effectiveCondition: "This is Queensland's approved excavation code of practice under WHS Act s274. Section 3.6, PDF page 24 (footer: Page 24 of 62), says a SWMS must be prepared for managing risks associated with excavation work involving underground services. Section 3.3, PDF page 18, describes the WHS Regulation HRCW-based SWMS duty and says a SWMS is not required for other construction activities under that rule. WHS Act s26A requires a PCBU to comply with an approved code or manage work hazards and risks by a different method providing an equivalent or higher health-and-safety standard. WHS Regulation ss291 and 299 separately require a SWMS before HRCW starts when a trigger applies. Assess the actual work, method and duty-holder role; the app does not determine applicability or assess/approve a SWMS.",
    reviewedAt, currentAsOf: reviewedAt, access: "Public official PDF; link to source rather than redistributing text. Check latest code and legal amendments before each project.",
    researchState: "reviewed-for-excavation-workflow", url: "https://www.worksafe.qld.gov.au/__data/assets/pdf_file/0018/72630/excavation-work-cop-2021.pdf",
  },
  {
    id: "RBL.SRC.EXCAVATION-LEGAL", issuer: "Workplace Health and Safety Queensland",
    jurisdiction: "Queensland, Australia", title: "Excavations: duties and legislation summary", edition: "Official current web guidance",
    effectiveDate: "WHS Regulation 2011, current in-force version; confirm version for project date",
    effectiveCondition: "Summary references include WHS Regulation ss 291, 299, 304–306. Duty application depends on work type, depth, risks, and duty holder role.",
    reviewedAt, currentAsOf: reviewedAt, access: "Public government guidance; use underlying legislation and project-specific safe-work review as controlling references.",
    researchState: "reviewed-for-topic-map", url: "https://www.worksafe.qld.gov.au/safety-and-prevention/hazards/workplace-hazards/construction/excavations",
  },
  {
    id: "RBL.SRC.WHS-ACT", issuer: "Queensland Parliamentary Counsel / Queensland Government",
    jurisdiction: "Queensland, Australia", title: "Work Health and Safety Act 2011", edition: "Current in-force consolidation reviewed 2026-10-20; text current as at 2026-03-29",
    effectiveDate: "Current in-force version as at 2026-03-29", effectiveCondition: "Section 26A requires a PCBU, where the Minister approves a code of practice for the Act, either to comply with that code or manage work hazards and risks by a different method providing an equivalent or higher health-and-safety standard. Sections 274–275 govern code approval and its evidentiary role in offence proceedings, including evidence of a different method providing an equivalent or higher standard. The Excavation Work Code of Practice 2021 is an approved code. Verify the current Act, code, duties, and work-specific applicability for the actual project.",
    reviewedAt: "2026-10-20", currentAsOf: "2026-10-20", access: "Official public Queensland legislation. The source link is provided for direct reference; use the current point-in-time version for the project.",
    researchState: "reviewed-for-approved-code-effect; current-duty-holder-and-project-check-required", url: "https://www.legislation.qld.gov.au/view/whole/html/inforce/current/act-2011-018",
  },
  {
    id: "RBL.SRC.WHS-REGULATION", issuer: "Queensland Parliamentary Counsel / Queensland Government",
    jurisdiction: "Queensland, Australia", title: "Work Health and Safety Regulation 2011", edition: "Current in-force consolidation reviewed 2026-10-20; text current as at 2026-03-29",
    effectiveDate: "Current in-force version as at 2026-03-29", effectiveCondition: "Section 304(1)–(4): before directing or allowing excavation to start, the person with management or control must take all reasonable steps to obtain current information for the workplace part being excavated and adjacent areas, give that information to any person they engage to excavate, and have regard to it; a receiving PCBU must also have regard to it. Section 304(5)–(6) requires the information to be available for inspection under the Act until excavation completes, or for at least 2 years after a related notifiable incident. Section 304(7) defines affected services, location including depth, and proposed-work conditions. Sections 291 and 299 define high-risk construction work and the pre-start SWMS duty for work that meets a trigger. Sections 301 and 303 add conditional principal-contractor-copy and retention/access duties. The approved Excavation Code section 3.6, PDF page 24, separately says a SWMS must be prepared for managing risks associated with excavation work involving underground services; WHS Act s26A provides the approved-code compliance or equivalent/higher-standard alternative. Check current law, code and actual work/duty-holder applicability; the app only records the operator's report of a duty-holder assessment and linked evidence.",
    reviewedAt: "2026-10-20", currentAsOf: "2026-10-20", access: "Official public Queensland legislation. Keep a current point-in-time copy/reference for the project; do not treat this workflow as a permit, clearance, or safety determination.",
    researchState: "reviewed-for-Queensland-excavation-duties; project-duty-holder-and-work-type-check-required", url: "https://www.legislation.qld.gov.au/view/whole/pdf/inforce/current/sl-2011-0240",
  },
  {
    id: "RBL.SRC.ELECTRICAL-SAFETY-REG-2026", issuer: "Queensland Parliamentary Counsel / Queensland Government",
    jurisdiction: "Queensland, Australia", title: "Electrical Safety Regulation 2026", edition: "Official current in-force consolidation reviewed 2026-10-20; commenced 2026-09-01",
    effectiveDate: "2026-09-01", effectiveCondition: "Sections 14–15 prohibit damage to underground electric lines so far as reasonably practicable and require a risk assessment and controls consistent with that assessment and electricity-entity requirements when proposed workplace work involves risk of contact. Confirm current consolidation and work-specific applicability.",
    reviewedAt: "2026-10-20", currentAsOf: "2026-10-20", access: "Official public Queensland legislation. The regulation is the legal source; asset-owner conditions are separate and must be identified for the affected network.",
    researchState: "reviewed-for-current-Queensland-underground-electric-line-duties; asset-owner-and-site-check-required", url: "https://www.legislation.qld.gov.au/view/whole/html/inforce/current/sl-2026-0113",
  },
  {
    id: "RBL.SRC.ESO-UNDERGROUND-CABLES", issuer: "Queensland Electrical Safety Office",
    jurisdiction: "Queensland, Australia", title: "Powerlines and underground cables", edition: "Official regulator web guidance reviewed 2026-10-20",
    effectiveDate: "Current web guidance reviewed 2026-10-20", effectiveCondition: "Guidance recommends non-mechanical potholing (hydrovac or hand tools) to visually prove the exact underground electrical cable location. If an underground electrical cable is encountered or contacted, do not move it; contact the electricity distributor immediately and follow its advice. Give cable location information to anyone engaged to excavate. Private cables may not appear in BYDA. Do not generalize this cable-specific instruction to other utility types; apply current regulation and electricity-entity requirements to the actual work.",
    reviewedAt: "2026-10-20", currentAsOf: "2026-10-20", access: "Public Queensland regulator guidance; link to the source. It does not locate or clear a specific cable.",
    researchState: "reviewed-for-guidance; project-and-electricity-entity-check-required", url: "https://www.electricalsafety.qld.gov.au/electrical-safety-outside-home/powerlines-and-underground-cables",
  },
  {
    id: "RBL.SRC.BYDA", issuer: "Before You Dig Australia",
    jurisdiction: "Australia", title: "Before You Dig Australia · For Homeowners", edition: "Current public guidance reviewed 2026-10-20",
    effectiveDate: "Current web guidance reviewed 2026-10-20", effectiveCondition: "BYDA says homeowner plans are indicative only, may show lead-ins or mains within property boundaries without specific details inside the property, and recommends considering a skilled locator for private-property assets. Never assume depth. Not all network owners participate, so this page does not establish complete asset-owner coverage or provide dig clearance. Check the owner details and any expiry in the actual response.",
    reviewedAt: "2026-10-20", currentAsOf: "2026-10-20", access: "Public referral-service guidance. Follow the actual asset-owner response and project-specific locating requirements; record the owner, expiry and conditions shown in each response.",
    researchState: "reviewed-for-homeowner-plan-limitations; property-specific-owner-and-field-location-check-required", url: "https://www.byda.com.au/before-you-dig/for-homeowners/",
  },
  {
    id: "RBL.SRC.BUILDING-REG", issuer: "Queensland Parliamentary Counsel / Queensland Government",
    jurisdiction: "Queensland, Australia", title: "Building Regulation 2021", edition: "Current in-force online consolidation; inspect point-in-time version for the project",
    effectiveDate: "2021-09-01 commencement; official current consolidated legislation must be resolved at use time",
    effectiveCondition: "Section 44 prescribes assessable-work inspection stages, including class 1a excavation, footing and slab pre-pour stages and framing conditions. Approval conditions and local exemptions affect the applicable schedule; section 46 restricts who may sign specified certificates.",
    reviewedAt, currentAsOf: reviewedAt, access: "Official public Queensland legislation. Cite sections/link and do not treat an app checklist as an inspection certificate or certifier decision.",
    researchState: "reviewed-for-class-1a-stage-reference; current-point-in-time-check-required", url: "https://www.legislation.qld.gov.au/view/whole/html/inforce/current/sl-2021-0126",
  },
  {
    id: "RBL.SRC.PLUMBING-ACT", issuer: "Queensland Parliamentary Counsel / Queensland Government",
    jurisdiction: "Queensland, Australia", title: "Plumbing and Drainage Act 2018", edition: "Current in-force consolidation reviewed 2026-10-20; current as at 2026-02-01",
    effectiveDate: "Current in-force version as at 2026-02-01", effectiveCondition: "Sections 3 and 6–9 set the purpose, categories and code framework for plumbing and drainage work; licensing, permits, the Plumbing Code of Australia, Queensland Plumbing and Wastewater Code, and local rules depend on the work and applicable approvals.",
    reviewedAt: "2026-10-20", currentAsOf: "2026-10-20", access: "Official public Queensland legislation. Check current amendments, work category, applicable NCC edition and local requirements before project use.",
    researchState: "reviewed-for-source-pointer; project-work-category-and-approval-check-required", url: "https://www.legislation.qld.gov.au/view/whole/html/inforce/current/act-2018-017",
  },
  {
    id: "RBL.SRC.PLUMBING-REGULATION", issuer: "Queensland Parliamentary Counsel / Queensland Government",
    jurisdiction: "Queensland, Australia", title: "Plumbing and Drainage Regulation 2019", edition: "Official in-force consolidation current from 2026-01-02 per page; reconfirm on use",
    effectiveDate: "Current reprint from 2026-01-02; regulation scheduled to expire 2029-09-01",
    effectiveCondition: "Plumbing/drainage licensing, permit, code and work categories vary. A building workflow can record requirements and evidence, but must not authorize unlicensed work or substitute for approvals.",
    reviewedAt: "2026-10-20", currentAsOf: "2026-10-20", access: "Official public legislation. Check the current version and relevant Plumbing and Drainage Act, PCA, and Queensland Plumbing and Wastewater Code for the project.",
    researchState: "reviewed-for-current-source-pointer; work-category-applicability-needs-review", url: "https://www.legislation.qld.gov.au/view/whole/html/inforce/current/sl-2019-0042",
  },
  {
    id: "RBL.SRC.PLUMBING-CODES", issuer: "Queensland Department of Housing and Public Works / Business Queensland",
    jurisdiction: "Queensland, Australia", title: "Plumbing laws and codes", edition: "Official current web index for Plumbing Code of Australia and Queensland Plumbing and Wastewater Code",
    effectiveDate: "Verify linked document edition and commencement against the project's approval and work date",
    effectiveCondition: "PCA and Queensland variations apply according to the work category, applicable NCC edition, and state/local rules.",
    reviewedAt, currentAsOf: reviewedAt, access: "Public government index. Technical code text may have copyright/licensing conditions; reference links and edition metadata only unless reuse is permitted.",
    researchState: "reviewed-for-source-discovery; exact-part-mapping-needed", url: "https://www.business.qld.gov.au/industries/building-property-development/building-construction/laws-codes-standards/plumbing/current",
  },
  {
    id: "RBL.SRC.INSPECTIONS", issuer: "Queensland Department of Housing and Public Works / Business Queensland",
    jurisdiction: "Queensland, Australia", title: "Stages of a building inspection", edition: "Official current web guidance",
    effectiveDate: "Current web guidance reviewed 2026-10-19; project approval schedule controls",
    effectiveCondition: "New detached class 1a work has described excavation, footing, slab, frame, and final inspection stages; approval conditions, building class and local exemptions must be resolved per project.",
    reviewedAt, currentAsOf: reviewedAt, access: "Public government guidance. Inspection remains the certifier/authorized inspector's responsibility.",
    researchState: "reviewed-for-stage-map", url: "https://www.business.qld.gov.au/industries/building-property-development/building-construction/approvals-inspections/stages",
  },
  {
    id: "RBL.SRC.QBCC-INSPECTIONS", issuer: "Queensland Building and Construction Commission",
    jurisdiction: "Queensland, Australia", title: "Building inspections and approvals", edition: "Official current worksite guidance reviewed 2026-10-19",
    effectiveDate: "Current official web guidance reviewed 2026-10-19; the project approval and current legislation control",
    effectiveCondition: "QBCC describes excavation, footing, slab, frame and final inspection stages; conditions, class, approval documents and authorized certifier instructions determine what applies to a specific project.",
    reviewedAt, currentAsOf: reviewedAt, access: "Public official regulator guidance. It is not a substitute for the building approval, certifier directions or point-in-time legislation.",
    researchState: "reviewed-for-stage-map; project-approval-gates-open", url: "https://acquia.qbcc.qld.gov.au/worksite-building-practice/site-responsibilities/building-inspections-approvals",
  },
];

const rblSettings = [
  ["RBL.SET.001", "Jurisdiction and adopted rulebook", "project", "Required; user-selected/uploaded and dated local rules outrank device profile defaults.", "No automatic jurisdiction guess may determine compliance."],
  ["RBL.SET.002", "Measurement units and drawing scale", "project", "Source-calibrated value with calibration evidence.", "Scale is project/source scoped and revision-bound."],
  ["RBL.SET.003", "Horizontal coordinate reference system", "project", "Survey/source coordinate reference system.", "Unknown CRS blocks surveyed offset/position comparisons."],
  ["RBL.SET.004", "Vertical datum and project levels", "project", "Surveyed datum or explicitly user-confirmed assumption.", "Never infer elevations from an uncalibrated picture."],
  ["RBL.SET.005", "Ground model and confidence", "project", "Geotechnical/survey evidence and confidence limits.", "Cut/fill and foundation presentation remain blocked/estimated when no ground model is supported."],
  ["RBL.SET.006", "Underground services source and trade scope", "project", "Utility records, site evidence, connection points, and source revisions.", "Unknown routes, depth, invert and clearance remain unknown; no synthetic service geometry."],
  ["RBL.SET.007", "Foundation and floor system", "project", "Approved drawing, engineer detail, or user-confirmed design input.", "Does not size or engineer footings."],
  ["RBL.SET.008", "Wet-area slab recess", "project", "Drawing detail or explicit user-confirmed dimension and jurisdiction.", "No default recess: 20–50 mm is a user observation only, not an assumed code value."],
  ["RBL.SET.009", "Residential framing recipe", "project", "User-stated residential default: include a continuous ribbon/top plate and staggered noggings; copy the named profile seed into this project and revision it on change.", "Use the selected plan and approved detail where they differ. This is a counted presentation/ordering recipe only; member sizes, lintels, bracing and connections need source/engineering review."],
  ["RBL.SET.010", "Roof pitch and framing display assumptions", "project", "Drawing evidence or labelled user-approved presentation assumption.", "Display assumptions never flow into takeoff or structural verification."],
  ["RBL.SET.011", "Presentation geometry display preference", "user-device-view", "Device-local preference only.", "Cannot mutate quantities or another user's/project's settings."],
  ["RBL.SET.012", "Estimate price basis, currency, and tax", "project", "Selected price book and effective date.", "Rates stay separate from measured source quantities."],
].map(([id, title, scope, source, boundary]) => ({
  id, title, scope, source, boundary, profileDefault: true,
  persistence: scope === "project" ? "project-record" : "user-device-view",
  mutationBoundary: scope === "project" ? ["expectedProjectId", "expectedIndustryCode", "expectedProjectRevision"] : ["expectedUserDeviceScope"],
  state: "proposed-not-implemented",
}));

const coreTools = [
  ["CORE.TOOL.001", "Source register and revision resolver", "Resolve source IDs, revisions, page references, and project ownership."],
  ["CORE.TOOL.002", "Evidence index and citation resolver", "Find exact source/page/region and rule references within the selected scope."],
  ["CORE.TOOL.003", "Profile workflow and A–Z crosswalk lookup", "Resolve exact mnemonic/legacy IDs and unchanged A–Z requirement references."],
  ["CORE.TOOL.004", "Quantity and evidence register", "Associate a takeoff line with source, unit, quantity basis, and review state."],
  ["CORE.TOOL.005", "Topic proof/snapshot registrar", "Record test/browser/snapshot/commit evidence and SHA-256 manifest for a topic."],
  ["CORE.TOOL.006", "Project scope guard", "Reject stale or mismatched project, industry, stage, user and revision mutation context."],
].map(([id, title, purpose]) => ({ id, title, purpose, state: "planning-only-not-assessed" }));

const familyTools = Object.keys(familyTemplates).map((familyId) => ({
  id: `FAM.${familyId.toUpperCase()}.TOOL.001`,
  title: `${familyTemplates[familyId].title} specialist capability`,
  purpose: `Profile-specific specialist checks for ${familyId}; inventory and acceptance still require practitioner research.`,
  state: "research-needed",
}));

const commonAZCategories = ["A", "B", "D", "E", "I", "J", "Q", "U", "V", "Z"];
const familyIds = new Set(Object.keys(familyTemplates));
const codeEntryByLegacy = new Map(codebook.flatMap(([legacyAlias, code, familyId, compatibilityAliases = []]) => {
  const entry = { legacyAlias, code, familyId, compatibilityAliases };
  return [legacyAlias, ...compatibilityAliases].map((alias) => [alias, entry]);
}));
const industryByCode = new Map();

const rblCrosswalkByStage = {
  1: ["AF-02", "AF-35", "AF-36", "AF-40"], 2: ["AF-05", "AF-06", "AF-08", "AF-09", "AF-40"],
  3: ["AF-20", "AF-21"], 4: ["AF-22", "AF-26"], 5: ["AF-41", "AF-42"], 6: ["AF-23", "AF-41"],
  7: ["AF-17", "AF-42"], 8: ["AF-24", "AF-43"], 9: ["AF-22", "AF-42"], 10: ["AF-24", "AF-43"],
  11: ["AF-44"], 12: ["AF-44"], 13: ["AF-43", "AF-44"], 14: ["AF-44"], 15: ["AF-44"], 16: ["AF-44"],
  17: ["AF-45"], 18: ["AF-45"], 19: ["AF-27", "AF-28", "AF-29", "AF-45"], 20: ["AF-46"],
  21: ["AF-46", "AF-47"], 22: ["AF-48"], 23: ["AF-49"], 24: ["AF-25", "AF-50"],
  25: ["AF-18", "AF-51"], 26: ["AF-51", "AF-53"],
};

const rblStageTitles = [
  "Scope and jurisdiction", "Source register and revision control", "Boundary, survey, and levels", "Ground conditions and constraints",
  "Site establishment and protection", "Survey setout", "Clearing, demolition, and retained assets", "Locate and verify underground services",
  "Cut, fill, and excavation", "Below-ground service installation", "Footings and retaining", "Subgrade and base preparation",
  "Under-slab services", "Footing formwork and reinforcement", "Slab reinforcement and recesses", "Concrete placement and curing",
  "Deck or raised-floor branch", "Floor platform", "Wall framing and openings", "Roof framing and tie-down",
  "Roofing, windows, doors, and envelope", "Above-ground service rough-in", "Insulation, waterproofing, and linings",
  "Fitout and external works", "Inspections and commissioning", "Closeout and handover",
];

const coreActions = [
  { id: "CORE.ACT.001", key: "open-scope", label: "Open active project scope", purpose: "Show active project and industry identity, source register, and selected workflow.", expectedObservableResult: "The active project and industry, selected source name, revision ID and full SHA-256, plus the current topic/stage are visible; no project data changes.", controlKind: "button-or-menu-action", state: "planned-not-implemented", mutates: false, scope: "selected-project" },
  { id: "CORE.ACT.002", key: "record-evidence", label: "Record scoped evidence", purpose: "Attach selected evidence to the active project, industry, stage, source revision, and expected project revision.", expectedObservableResult: "Submitting evidence opens the new saved record in this project's industry/stage review and shows the current save state; unrelated project and industry records remain unchanged.", controlKind: "button-or-menu-action", state: "planned-not-implemented", mutates: true, scope: "selected-project-and-stage", savesTo: "project-record", mutationGuard: ["expectedUserScope", "expectedProjectId", "expectedIndustryCode", "expectedStageId", "expectedProjectRevision"] },
];

const familyActions = Object.entries(familyTemplates).flatMap(([familyId, family]) => [
  { id: `FAM.${familyId.toUpperCase()}.ACT.001`, familyId, key: "inspect", label: `Inspect ${family.title} stage`, purpose: family.focus, expectedObservableResult: `The selected ${family.title.toLocaleLowerCase()} view and project/industry scope are shown with the chosen source evidence.`, controlKind: "button-or-menu-action", state: "planned-not-implemented", mutates: false, scope: "selected-project-and-industry" },
  { id: `FAM.${familyId.toUpperCase()}.ACT.002`, familyId, key: "record", label: `Record ${family.title} evidence`, purpose: `Record scoped evidence for ${family.title.toLocaleLowerCase()} workflow stages.`, expectedObservableResult: `The selected evidence appears in the active project, industry and stage record; unrelated project records remain unchanged.`, controlKind: "button-or-menu-action", state: "planned-not-implemented", mutates: true, scope: "selected-project-and-industry-stage", savesTo: "project-record", mutationGuard: ["expectedUserScope", "expectedProjectId", "expectedIndustryCode", "expectedStageId", "expectedProjectRevision"] },
]);

const rblStageInputs = [
  ["Project brief; intended work class; local authority; approval/permit status; adopted codes and editions."],
  ["Architectural/structural/services drawings; schedules; specifications; prior revisions; linked reports."],
  ["Boundary and topographic survey; lot identifiers; horizontal CRS; vertical datum; survey date and accuracy."],
  ["Geotechnical report; existing structures; groundwater; contamination/asbestos reports; constraints register."],
  ["Approved access/traffic plan where required; erosion/stormwater controls; temporary works and safety records."],
  ["Survey control, approved setout information, boundary offsets, design footprint, and datum."],
  ["Existing conditions survey; retained/demolition scope; vegetation/heritage constraints; service isolation evidence."],
  ["Current underground service plans/search results covering the proposed excavation area and adjacent areas; affected services, source-reported location including depth, and proposed work conditions; field-method evidence; person engaged to excavate and distribution date; how the controlling person and receiving PCBU had regard to the information; inspection-availability reminder under WHS Regulation s304(5)–(6); utility authority directions."],
  ["Existing/proposed ground surfaces; geotechnical limits; cut/fill design; approved footprint and levels."],
  ["Approved service layouts; source-derived route/size/level/inverts; connection approvals; crossings and sleeve details."],
  ["Approved footing/foundation design; ground report; excavation inspection schedule; retaining detail if applicable."],
  ["Approved subgrade/subbase detail; compaction/ground improvement criteria; moisture/termite/vapour requirements."],
  ["Approved under-slab plumbing/electrical layouts; sleeves/penetrations; drain test requirements and setout."],
  ["Approved footing reinforcement and formwork schedule; cover/specification; engineer/certifier inspection requirements."],
  ["Approved slab plan/sections/reinforcement; levels; joint/edge/penetration details; wet-area recess only when recorded."],
  ["Approved concrete specification; pre-pour check/inspection evidence; weather and placement/cure records."],
  ["Approved deck/raised-floor choice; footing/pier details; framing levels and engineer/builder-approved interfaces."],
  ["Approved floor joist/bearer/truss/platform schedule; openings; load paths; fixing details."],
  ["Approved framing plans/elevations/schedules; timber/steel species/grade; stud/plate/nogging/lintel/hold-down details."],
  ["Roof plan/sections; truss/rafter design; bracing/tie-down/strapping schedule; engineering and wind classification evidence."],
  ["Roofing/window/door/cladding specifications; flashing/junction details; tested weatherproofing systems."],
  ["Above-ground services plans; equipment schedules; penetration/clash locations; licensed trade coordination."],
  ["Approved insulation/lining/waterproofing specifications; wet-area details; inspection and test requirements."],
  ["Finish/fixture/appliance schedules; external works, drainage and access details; supplier selections."],
  ["Approval inspection schedule; certifier instructions; inspection/test records; open-item register."],
  ["As-built/redline records; commissioning and maintenance requirements; warranties; certificates and handover recipients."],
];

const rblAssumptions = [
  "Classification, planning and approval pathway must be selected/verified for this job; the registry is not a building approval.",
  "A filename is not a drawing number, revision, or source identity; revision metadata must come from the document/register.",
  "Never transform or compare coordinates until CRS, units, vertical datum, survey date and accuracy are known.",
  "Ground conditions and bearing capacity are not inferred from a plan image; request geotechnical evidence or leave unresolved.",
  "Temporary access, erosion and sediment controls vary by site and approval; show missing plans as blockers, not defaults.",
  "Survey setout authority/accuracy and boundary clearance must be verified by the relevant qualified surveyor/certifier.",
  "Do not prescribe demolition or hazard controls from image recognition alone; require competent assessment and approved scope.",
  "A utility-search plan is indicative, not a verified exact service location/depth; obtain current information, provide it to the excavation contractor, consider it in planning, retain it for inspection as required and verify service location before excavation.",
  "No cut/fill or retaining quantity is treated as measured unless based on declared existing/proposed surfaces and datum.",
  "Do not invent a service route, depth, invert, fall, clearance, pipe size, or connection point absent an approved source.",
  "Footing size, reinforcing, retaining system, and bearing assumptions must come from approved design/qualified review.",
  "Compaction, termite, damp, vapour and subbase requirements are project/jurisdiction/specification dependent.",
  "The model may display below-slab service runs only when sourced; presentation geometry cannot be read as installation instruction.",
  "This is an inspection evidence stage; the app cannot sign a statutory certificate or replace the building certifier/engineer.",
  "A 20–50 mm wet-area recess is not a universal rule. No recess is created without drawing detail or explicit user confirmation.",
  "Concrete strength, thickness, reinforcement, cure time and pour readiness are not inferred or engineered by the workflow.",
  "Deck/floor choice is conditional on the project drawings; no slab/deck choice is guessed from a rendered view.",
  "Member sizes, spans, load capacity and structural connections require approved engineering/design evidence.",
  "The user-stated ribbon plate and alternating nogging pattern are residential recipe defaults, not a code or engineering determination. Approved drawings/details and qualified review govern conflicts, sizes, spacing and connections.",
  "Roof pitch, member sizes and bracing must be source-confirmed or explicitly labelled display assumptions; estimates do not feed takeoff.",
  "Weatherproofing depends on selected products, details, exposure and jurisdiction; visual geometry is not a compliance assessment.",
  "Service rough-in routes and installation must be reviewed by the relevant licensed/qualified trade and project coordinator.",
  "Wet-area and fire/acoustic requirements depend on use, code edition, tested system and approval; never infer a pass from appearance.",
  "Estimate allowances and quantities remain distinct from supplier quotations, contracts and construction instructions.",
  "Inspection is performed and signed by authorized people under the approval schedule; an app record is evidence support only.",
  "Handover completeness, certification and ongoing duties depend on approval, contract, state law and asset owner requirements.",
];

const rblDescriptions = [
  "Lock the project boundary, building class, local rules, approval path and intended takeoff/visualization use before deriving work.",
  "Build the typed drawing/revision register; compare issues and identify missing or superseded documents without substituting files.",
  "Establish property boundary, survey date, horizontal CRS, vertical datum, benchmarks, levels and confidence from source evidence.",
  "Review site/ground constraints, existing assets and reports; expose absent surveys, geotechnical data and hazards as blockers.",
  "Prepare the site-stage plan, access and protection controls, sequencing and hold points for this project.",
  "Bind proposed house/deck footprint and levels to approved survey control; record the responsible setout evidence.",
  "Sequence clearing or demolition only where scoped; preserve retained objects and document isolation/hazard evidence.",
  "Collect current underground-service information and field verification before excavating; keep indicative search lines distinct and record no-go constraints.",
  "Prepare cut/fill and foundation excavation quantities only against an explicit surface model and datum.",
  "Show source-linked service components below grade before foundation/slab work; record crossings, test and backfill evidence.",
  "Prepare footing and retaining excavations from approved design, geotechnical basis and inspection conditions.",
  "Record prepared founding surface, subbase, moisture/termite/vapour layers and embeds in the documented order.",
  "Sequence documented plumbing/electrical below-slab rough-ins, sleeves and tests before reinforcement/pour stages.",
  "Show every source-specified footing component and pre-pour inspection evidence before concrete placement.",
  "Show every source-specified slab mesh/bar, edge, joint, opening and any confirmed recess; preserve piece counts and levels.",
  "Record approved placement, finish, cure and level evidence; do not claim concrete properties without supplied records.",
  "If a deck or raised floor is specified, show its support/foundation branch; otherwise use the slab/floor route.",
  "Build the specified floor platform from counted source-linked members and openings, with assumptions visibly separate.",
  "Show framing piece-by-piece from above and in elevation: include the configured continuous ribbon plate by default, alternate noggings above/below their centre line, show studs/openings/lintels/jacks/tie-downs individually, and flag plan conflicts while preserving each part ID and count.",
  "Sequence roof trusses/rafters, bracing and tie-downs above the frame; display inferred pitch only as a labelled assumption.",
  "Sequence roof cover, windows, doors, flashings and external skin using the referenced installation details and evidence.",
  "Coordinate above-ground plumbing, electrical, HVAC/fire/ICT as applicable, with source-linked routes and inspection points.",
  "Apply specified insulation, membrane, wet-area protection and linings only after the relevant service/inspection hold points.",
  "Coordinate fixtures, finishes, joinery, appliances, drainage, paths, fences and external work with their own stage evidence.",
  "Collect required inspections, tests, reports, authorized certificates and unresolved issues at the approval-specified stages.",
  "Assemble source-linked as-builts, manuals, warranties, certificates, open issues and maintenance handover records.",
];

const rblEvidenceKinds = [
  "scope-and-jurisdiction-record", "registered-document-and-revision-set", "survey-boundary-and-level-register", "geotechnical-and-constraint-review", "site-establishment-and-control-record", "approved-setout-record", "demolition-and-retained-asset-record", "current-utility-search-and-field-verification", "surface-model-and-earthwork-calculation", "service-installation-test-and-backfill-record", "foundation-excavation-inspection-record", "subgrade-preparation-and-treatment-record", "under-slab-service-layout-and-test-record", "footing-pre-pour-review-and-authorized-inspection", "slab-pre-pour-geometry-and-inspection-evidence", "concrete-placement-and-cure-record", "deck-or-raised-floor-branch-evidence", "floor-platform-member-register", "frame-piece-register-and-inspection-record", "roof-frame-and-tie-down-evidence", "weather-envelope-installation-record", "above-ground-service-test-and-inspection-record", "insulation-waterproofing-and-lining-record", "fitout-external-works-and-procurement-register", "authorized-inspection-and-closeout-record", "as-built-certificate-warranty-and-handover-register",
];

const rblActionSpecs = [
  ["select", "Set project scope and local rulebook", "Choose jurisdiction, approval date, project class and user-supplied governing documents."],
  ["register", "Register a drawing or revision", "Attach an explicitly selected source file and enter issue details read from the source."],
  ["trace", "Trace the selected drawing", "Run/inspect source-linked geometry for the active source revision only."],
  ["site", "Record survey and ground evidence", "Attach survey/geotechnical evidence with datum, CRS, date and confidence."],
  ["setout", "Review site setout hold point", "Record source setout geometry and authorized review reference."],
  ["services", "Review underground service evidence", "Bind utility information and field verification to active project/source revisions."],
  ["stage", "Open the next construction stage", "Reveal the next cumulative stage only after recorded dependencies are satisfied or visibly blocked."],
  ["piece", "Inspect a counted construction part", "Select a visible piece to inspect its stable part ID, count, source and assumption state."],
  ["assumption", "Confirm or reject a presentation assumption", "Record explicit user confirmation without treating it as source evidence or quantity input."],
  ["review", "Review evidence and conflicts", "Resolve one exact citation, checklist item, unresolved assumption or conflict."],
  ["takeoff", "Reconcile stage quantities", "Show the source/page/measurement basis and keep rates separate."],
  ["procure", "Prepare a work-package export", "Export an explicit selection of project-scoped quantities/evidence."],
  ["handover", "Prepare closeout and handover", "Collect project-revision-bound closeout documents and open items."],
];

const expectedResultByRblAction = {
  select: "The active project shows the selected jurisdiction, approval date, building class and chosen rulebook sources; unconfirmed or out-of-date items remain visibly unresolved.",
  register: "The explicitly selected source and entered revision details appear in this project’s register; filename alone does not assign drawing identity or revision.",
  trace: "A source-linked geometry result appears for the active drawing revision, with source page and confidence visible; other project drawings remain unchanged.",
  site: "Survey/ground evidence appears with project, source revision, CRS/datum and confidence; unknown coordinate values remain blocked.",
  setout: "The selected footprint and levels are compared to declared survey control, and the authorized review reference is visible.",
  services: "Each service record shows its project/source revision, area covered including adjacent areas, affected service, source-reported location/depth and work conditions, field method/observation, person engaged to excavate and sharing date, and how the controlling person and receiving PCBU had regard to it. Missing, future-dated or stale evidence remains a hold. The statutory inspection-availability period is displayed as a reminder; the app does not guarantee retention. Routes and depths are never inferred and excavation is never cleared.",
  stage: "The cut/fill preview shows this project's current missing service evidence, including sharing and planning consideration, and remains on a qualified-review hold; opening it does not release or advance the work.",
  piece: "The selected visible part highlights and displays one stable part ID, counted quantity, source/page and assumption status.",
  assumption: "The user’s confirmed/rejected presentation assumption and attribution are shown; measured quantities remain unchanged.",
  review: "The active project's service records show their exact source reference, saved review state and evidence gaps; no compliance decision or excavation clearance is made.",
  takeoff: "A quantity line shows its source/page, unit, measurement basis, waste/estimate label and review status; rates remain separate.",
  procure: "Only the explicitly selected project work package and its linked quantities/evidence appear in the export preview.",
  handover: "The closeout preview lists project-revision-bound records and unresolved items without implying statutory approval.",
};

const rblTools = [
  ["RBL.TOOL.001", "Survey and level evidence binding", "Bind lot boundary, coordinate system, levels, datum and source revision."],
  ["RBL.TOOL.002", "Ground model and cut/fill calculation", "Calculate only from declared existing/proposed surfaces and confidence limits."],
  ["RBL.TOOL.003", "Underground service register", "Track sourced/field-verified routes and tests without generating absent depths or routes."],
  ["RBL.TOOL.004", "Foundation/slab stage model", "Represent only source-supported footing, slab, layers, embeds and service components."],
  ["RBL.TOOL.005", "Foundation-up piece sequence viewer", "Reveal cumulative counted parts stage by stage; source-traced, authored and assumed classes remain distinct."],
  ["RBL.TOOL.006", "Residential framing takeoff recipe", "Count frame members from selected project framing settings and source geometry; not structural design."],
].map(([id, title, purpose]) => ({ id, title, purpose, state: "planned-not-assessed", requiresSourceIdentity: true }));

const rblStages = rblDescriptions.map((description, index) => {
  const seq = index + 1;
  const id = `RBL.STG.${String(seq).padStart(3, "0")}`;
  const afRefs = rblCrosswalkByStage[seq] ?? [];
  const crosswalkFindings = afRefs.map((findingId) => {
    const finding = crosswalkById.get(findingId);
    return registryCrosswalkMapping(finding);
  });
  const directRequirementRefs = [...new Set(crosswalkFindings.flatMap((f) => f.directRequirements))];
  const relatedRequirementRefs = [...new Set(crosswalkFindings.flatMap((f) => f.relatedRequirements))];
  const directExtensionRefs = [...new Set(crosswalkFindings.flatMap((f) => f.directExtensions))];
  const relatedExtensionRefs = [...new Set(crosswalkFindings.flatMap((f) => f.relatedExtensions))];
  const allAZ = [...new Set([...directRequirementRefs, ...relatedRequirementRefs])];
  const evidenceRef = `RBL.EVD.${String(seq).padStart(3, "0")}`;
  const actionRefs = seq <= 2 ? ["RBL.ACT.001", "RBL.ACT.002"]
    : seq <= 6 ? ["RBL.ACT.004", "RBL.ACT.005", "RBL.ACT.010"]
      : seq <= 10 ? ["RBL.ACT.006", "RBL.ACT.007", "RBL.ACT.010"]
        : seq <= 18 ? ["RBL.ACT.007", "RBL.ACT.008", "RBL.ACT.009", "RBL.ACT.010"]
          : seq <= 23 ? ["RBL.ACT.007", "RBL.ACT.008", "RBL.ACT.009", "RBL.ACT.011"]
            : ["RBL.ACT.010", "RBL.ACT.012", "RBL.ACT.013"];
  const toolRefs = seq <= 2 ? ["CORE.TOOL.001", "CORE.TOOL.002", "CORE.TOOL.003"]
    : seq <= 7 ? ["RBL.TOOL.001", "RBL.TOOL.002", "CORE.TOOL.005"]
      : [8, 10].includes(seq) ? ["RBL.TOOL.003", "CORE.TOOL.006"]
        : seq === 9 ? ["RBL.TOOL.001", "RBL.TOOL.002", "CORE.TOOL.005", "CORE.TOOL.006"]
        : seq <= 16 ? ["RBL.TOOL.004", "CORE.TOOL.005", "CORE.TOOL.006"]
          : seq <= 20 ? ["RBL.TOOL.005", "RBL.TOOL.006", "CORE.TOOL.004"]
            : ["RBL.TOOL.005", "CORE.TOOL.004", "CORE.TOOL.005"];
  const settingRefs = seq <= 2 ? ["RBL.SET.001", "RBL.SET.002"]
    : seq <= 4 ? ["RBL.SET.003", "RBL.SET.004", "RBL.SET.005"]
      : seq <= 7 ? ["RBL.SET.003", "RBL.SET.004", "RBL.SET.005"]
        : [8, 10].includes(seq) ? ["RBL.SET.003", "RBL.SET.004", "RBL.SET.006"]
          : seq === 9 ? ["RBL.SET.003", "RBL.SET.004", "RBL.SET.005"]
            : seq <= 18 ? ["RBL.SET.007", "RBL.SET.008", "RBL.SET.009"]
            : seq <= 20 ? ["RBL.SET.009", "RBL.SET.010"]
              : seq <= 24 ? ["RBL.SET.012"] : ["RBL.SET.001", "RBL.SET.012"];
  const sourceRefs = seq <= 2 ? ["RBL.SRC.QG-BUILD-LAWS", "RBL.SRC.NCC-ADOPTION", "RBL.SRC.QDC"]
    : seq <= 7 ? ["RBL.SRC.EXCAVATION", "RBL.SRC.EXCAVATION-LEGAL", "RBL.SRC.WHS-REGULATION", "RBL.SRC.QDC"]
      : [8, 10].includes(seq) ? ["RBL.SRC.EXCAVATION", "RBL.SRC.EXCAVATION-LEGAL", "RBL.SRC.WHS-REGULATION", "RBL.SRC.ELECTRICAL-SAFETY-REG-2026", "RBL.SRC.ESO-UNDERGROUND-CABLES", "RBL.SRC.BYDA", "RBL.SRC.PLUMBING-ACT", "RBL.SRC.PLUMBING-REGULATION", "RBL.SRC.PLUMBING-CODES"]
        : seq === 9 ? ["RBL.SRC.EXCAVATION", "RBL.SRC.EXCAVATION-LEGAL", "RBL.SRC.QDC"]
        : seq <= 16 ? ["RBL.SRC.QG-BUILD-LAWS", "RBL.SRC.QDC", "RBL.SRC.BUILDING-REG", "RBL.SRC.INSPECTIONS", "RBL.SRC.QBCC-INSPECTIONS"]
          : seq <= 24 ? ["RBL.SRC.QG-BUILD-LAWS", "RBL.SRC.QDC", "RBL.SRC.PLUMBING-ACT", "RBL.SRC.PLUMBING-REGULATION", "RBL.SRC.PLUMBING-CODES"]
            : ["RBL.SRC.BUILDING-REG", "RBL.SRC.INSPECTIONS", "RBL.SRC.QBCC-INSPECTIONS", "RBL.SRC.QG-BUILD-LAWS"];
  const applies = [7, 11, 17, 23].includes(seq) ? "conditional" : "required";
  const condition = seq === 7 ? "Apply clearing/demolition only where in approved project scope; otherwise mark not applicable with evidence."
    : seq === 11 ? "Apply where approved foundation/retaining design calls for this footing/retaining branch."
      : seq === 17 ? "Apply when project documents specify a deck, pier or raised-floor system; otherwise follow the documented slab/floor branch."
        : seq === 23 ? "Apply specified wet-area membrane, linings, insulation and fire/acoustic measures for the approved building class and detail."
          : seq === 24 ? "External/site work varies by project scope; each selected package retains its own evidence." : undefined;
  return {
    id, order: seq * 10, title: rblStageTitles[index], description,
    industryCode: "RBL", kind: "industry-stage", applies, ...(condition ? { condition } : {}),
    dependsOnRefs: [seq === 1 ? "CORE.STG.003" : `RBL.STG.${String(seq - 1).padStart(3, "0")}`],
    requiredInputs: rblStageInputs[index], assumptions: [rblAssumptions[index]],
    expectedOutputs: [rblEvidenceKinds[index], "stage-specific source-linked part/count register", "open assumptions and hold points"],
    evidenceRefs: [evidenceRef], settingRefs, toolRefs, actionRefs, controlRefs: actionRefs,
    aZCategoryRefs: [...new Set([...allAZ.map((id) => id.split("-")[0]), "Q", "R", "T"])],
    directRequirementRefs, relatedRequirementRefs, directExtensionRefs, relatedExtensionRefs,
    uncovered: crosswalkFindings.flatMap((f) => f.uncovered), crosswalkFindings,
    sourceRefs, stageState: "not-started", capabilityState: "not-assessed",
    researchState: "partial-official-source-review", workflowState: "structured-starter",
    quantityRule: "Only measured source-backed or explicitly authored inputs may drive takeoff; display assumptions do not alter quantities.",
    ownerScope: "project-and-source-revision",
  };
});

const actionProfiles = [];
const settingsProfiles = [];
const evidenceProfiles = [];
const profileStageRecords = [];

function buildProfileActions(profile, family) {
  if (profile.code === "RBL") {
    return rblActionSpecs.map(([key, label, purpose], index) => ({
      id: `RBL.ACT.${String(index + 1).padStart(3, "0")}`, industryCode: "RBL", key, label, purpose,
      expectedObservableResult: expectedResultByRblAction[key],
      controlKind: "button-or-menu-action", state: "planned-not-implemented", mutates: ["register", "setout", "services", "stage", "assumption", "procure", "handover"].includes(key),
      scope: "selected-project-and-work-package",
      mutationGuard: ["expectedUserScope", "expectedProjectId", "expectedIndustryCode", "expectedStageId", "expectedProjectRevision"],
      savesTo: "project-record", requiresExplicitSelection: true,
    }));
  }
  const singularRole = profile.sourceProfile.roles.replace(/\s*\/\s*/g, " / ");
  const verbs = [
    ["open", `${profile.name}: open work package`, `Open the ${profile.name} focus for the active scoped project.`, "The selected work package opens with the project code, industry code, source identity and profile-specific focus visible.", false],
    ["capture", `Record ${singularRole} evidence`, `Attach evidence relevant to: ${profile.scenario}.`, "The selected evidence is saved only to the active user/project/industry/stage/revision and is visible after reopening that record.", true],
    ["review", `Review ${profile.name} assumptions`, `Inspect sources and assumptions for: ${profile.outputs}.`, "The review view lists the selected sources, assumptions, gaps and review state for this profile.", false],
    ["advance", `Advance ${profile.name} stage`, `Advance only after this profile's explicit dependencies/evidence are satisfied.`, "The next stage appears only when prerequisites are met; otherwise the missing dependency and hold point remain visible.", true],
  ];
  return verbs.map(([key, label, purpose, expectedObservableResult, mutates], index) => ({
    id: `${profile.code}.ACT.${String(index + 1).padStart(3, "0")}`, industryCode: profile.code, key, label, purpose,
    expectedObservableResult, controlKind: "button-or-menu-action", state: "planned-not-implemented", mutates,
    scope: "selected-project-and-industry-work-package",
    ...(mutates ? { mutationGuard: ["expectedUserScope", "expectedProjectId", "expectedIndustryCode", "expectedStageId", "expectedProjectRevision"], savesTo: "project-record" } : {}),
  }));
}

function buildProfileSettings(profile) {
  if (profile.code === "RBL") return rblSettings;
  return [
    {
      id: `${profile.code}.SET.001`, title: `${profile.name} jurisdiction, standards and source pack`, scope: "project",
      source: "Project-selected documents and officially researched jurisdiction pack; pending profile-specific research.",
      boundary: "Project-specific effective dates and source revisions; never a global compliance default.",
      persistence: "project-record", mutationBoundary: ["expectedProjectId", "expectedIndustryCode", "expectedProjectRevision"], state: "research-needed",
    },
    {
      id: `${profile.code}.SET.002`, title: `${profile.name} measurement and work-package basis`, scope: "project",
      source: "Explicit source calibration and project scope; pending practitioner validation.",
      boundary: "Does not determine technical design or approval; measured/source and estimated data remain distinct.",
      persistence: "project-record", mutationBoundary: ["expectedProjectId", "expectedIndustryCode", "expectedProjectRevision"], state: "research-needed",
    },
    {
      id: `${profile.code}.SET.003`, title: `${profile.name} layout and panel focus`, scope: "user-device-view",
      source: "User/device presentation choice only.", boundary: "Presentation preference cannot alter project quantities, source data or another user's data.",
      persistence: "user-device-view", mutationBoundary: ["expectedUserDeviceScope"], state: "proposed-not-implemented",
    },
  ].map((setting) => ({ ...setting, profileDefault: true }));
}

function buildIndustryEvidence(profile) {
  if (profile.code === "RBL") return rblEvidenceKinds.map((kind, index) => ({
    id: `RBL.EVD.${String(index + 1).padStart(3, "0")}`, industryCode: "RBL",
    evidenceKind: kind, title: kind.replaceAll("-", " "), requiredScope: "project-and-source-revision",
    verification: "Evidence must identify source/revision, author or issuer, date and review state where applicable.",
    state: "planned-not-assessed",
  }));
  return [{
    id: `${profile.code}.EVD.001`, industryCode: profile.code,
    evidenceKind: "profile-specific-source-linked-output", title: `${profile.name} source-linked output and review evidence`,
    requiredScope: "project-and-source-revision", verification: "Record the exact source, revision, assumption, output and qualified review appropriate to this work.",
    state: "research-needed",
  }];
}

function buildCrossIndustryLinks(profile, allProfiles) {
  if (profile.code === "RBL") {
    return [
      ["SUR", "survey/boundary/topographic data required to place the project footprint", "candidate-dependency"],
      ["GEO", "ground conditions/geotechnical evidence for excavation and foundation coordination", "candidate-dependency"],
      ["EEX", "cut/fill and excavation work package when applicable", "candidate-work-package"],
      ["PGS", "plumbing/gas service interface when applicable", "candidate-work-package"],
      ["EBS", "electrical service interface when applicable", "candidate-work-package"],
      ["HVC", "mechanical/HVAC interface when applicable", "candidate-work-package"],
      ["FPS", "fire services interface when required by building type/approval", "candidate-work-package"],
      ["LAR", "landscape and external works interface when in scope", "candidate-work-package"],
      ["SSC", "specialty subcontractor work package coordination where applicable", "candidate-handoff"],
      ["BCI", "independent certification/inspection role; no authority transfer to the app", "candidate-handoff"],
    ].map(([code, reason, relationship]) => ({ targetIndustryCode: code, relationship, reason, basis: "Residential workflow topic map; validate scope/role per project.", state: "planning-candidate" }));
  }
  const specialistCategories = profile.categories.filter((category) => !commonAZCategories.includes(category));
  const shared = allProfiles.filter((other) => other.code !== profile.code && other.familyId !== profile.familyId)
    .map((other) => ({ other, overlap: specialistCategories.filter((category) => other.categories.includes(category) && !commonAZCategories.includes(category)).length }))
    .filter(({ overlap }) => overlap > 0)
    .sort((a, b) => b.overlap - a.overlap || a.other.code.localeCompare(b.other.code))
    .slice(0, 2);
  return shared.map(({ other, overlap }) => ({
    targetIndustryCode: other.code, relationship: "candidate-cross-industry-link",
    reason: `The profiles share ${overlap} specialist A–Z categor${overlap === 1 ? "y" : "ies"}; this is only a search/discovery hint, not a workflow dependency.`,
    basis: "Specialist-category overlap with common platform categories excluded; specialist validation required.", state: "research-needed",
  }));
}

let actionByIdForProof = new Map();

function plannedBrowserControlInventory(actionRefs) {
  return [...new Set(actionRefs)].map((actionId) => {
    const action = actionByIdForProof.get(actionId);
    if (!action) throw new Error(`Cannot create browser control inventory for missing action ${actionId}`);
    return {
      stableControlId: `${actionId}.CTRL`,
      selector: `[data-topic-control-id="${actionId}.CTRL"]`,
      actionId,
      action: action.key,
      visibleLabel: action.label,
      controlKind: action.controlKind,
      expectedObservableResult: action.expectedObservableResult,
      scope: action.scope,
    };
  });
}

const undergroundServiceReferenceHrefs = Object.freeze({
  "RBL.TOP.002.REF.ICSM-METADATA": "https://www.icsm.gov.au/sites/default/files/Preparing%20metadata%20for%20the%20Australian%20Geospatial%20Reference%20System_v2.pdf",
  "RBL.TOP.004.REF.WHS": "https://www.legislation.qld.gov.au/view/whole/pdf/inforce/current/sl-2011-0240",
  "RBL.TOP.004.REF.WHS-ACT": "https://www.legislation.qld.gov.au/view/whole/html/inforce/current/act-2011-018",
  "RBL.TOP.004.REF.EXCAVATION": "https://www.worksafe.qld.gov.au/__data/assets/pdf_file/0018/72630/excavation-work-cop-2021.pdf#page=24",
  "RBL.TOP.004.REF.EXCAVATION-LEGAL": "https://www.worksafe.qld.gov.au/safety-and-prevention/hazards/workplace-hazards/construction/excavations",
  "RBL.TOP.004.REF.BYDA": "https://www.byda.com.au/before-you-dig/for-homeowners/",
  "RBL.TOP.004.REF.BYDA-COVERAGE": "https://www.byda.com.au/faqs/",
  "RBL.TOP.004.REF.ELECTRICAL": "https://www.electricalsafety.qld.gov.au/electrical-safety-outside-home/powerlines-and-underground-cables",
  "RBL.TOP.004.REF.ESR": "https://www.legislation.qld.gov.au/view/whole/html/inforce/current/sl-2026-0113",
  "RBL.TOP.004.REF.PLUMBING": "https://www.legislation.qld.gov.au/view/whole/html/inforce/current/act-2018-017",
  "RBL.TOP.004.REF.PLUMBING-REG": "https://www.legislation.qld.gov.au/view/whole/html/inforce/current/sl-2019-0042",
  "RBL.TOP.004.REF.PLUMBING-CODES": "https://www.business.qld.gov.au/industries/building-property-development/building-construction/laws-codes-standards/plumbing/current",
  ...Object.fromEntries(["H-01", "H-02", "H-06", "H-08", "N-01", "N-08", "N-10", "N-12", "Y-05", "Y-10"].map((id) => [
    `RBL.TOP.004.REF.AZ.${id.replace("-", ".")}`,
    `/industry-coverage/index.html#requirement-${id}`,
  ])),
});

const topicControlInventory = {
  "RBL.TOP.002": [
    { stableControlId: "RBL.TOP.002.SURVEY.TOGGLE", action: "toggle-worksheet", visibleLabel: "Boundary, survey and levels evidence", controlKind: "button", expectedObservableResult: "The survey-evidence section opens and closes without changing its saved data, project identity or other industry drafts." },
    { stableControlId: "RBL.TOP.002.FIELD.SURVEY-TYPE", action: "select-survey-type", visibleLabel: "Survey type", controlKind: "select", expectedObservableResult: "The selected survey type remains an operator-reported label in the active project's draft; it does not infer survey scope." },
    { stableControlId: "RBL.TOP.002.FIELD.SOURCE-DOCUMENT", action: "select-project-source", visibleLabel: "Project source document", controlKind: "select", expectedObservableResult: "Only hash-addressable source files registered to the active project are selectable for the survey record." },
    { stableControlId: "RBL.TOP.002.SURVEY.LOT.REFERENCE", action: "fill-lot-reference", visibleLabel: "Lot / parcel reference", controlKind: "input", expectedObservableResult: "The entered parcel label remains attached to the active project's survey draft without being resolved against a title or cadastral database." },
    { stableControlId: "RBL.TOP.002.SURVEY.SURVEYOR.COMPANY", action: "fill-surveyor-company", visibleLabel: "Surveyor / issuing company", controlKind: "input", expectedObservableResult: "The source-reported surveyor or issuing company remains visible as supplied and is not credential-verified." },
    { stableControlId: "RBL.TOP.002.SURVEY.DATE", action: "fill-survey-date", visibleLabel: "Survey date", controlKind: "input", expectedObservableResult: "The source-reported survey date remains visible; the app does not judge whether it is current for this project." },
    { stableControlId: "RBL.TOP.002.SURVEY.REVISION", action: "fill-survey-revision", visibleLabel: "Survey issue / revision", controlKind: "input", expectedObservableResult: "The stated survey issue or revision remains attached to the selected project source." },
    { stableControlId: "RBL.TOP.002.SURVEY.SOURCE.REFERENCE", action: "fill-source-page-region", visibleLabel: "Exact source page, drawing, table or region", controlKind: "input", expectedObservableResult: "The exact source locator stays with the evidence record; no boundary or level geometry is extracted from it in this slice." },
    { stableControlId: "RBL.TOP.002.SURVEY.HORIZONTAL.CRS", action: "fill-horizontal-crs", visibleLabel: "Horizontal CRS / coordinate reference system", controlKind: "input", expectedObservableResult: "The coordinate reference label is stored verbatim; the app performs no coordinate transformation or comparison." },
    { stableControlId: "RBL.TOP.002.FIELD.HORIZONTAL-UNITS", action: "select-horizontal-units", visibleLabel: "Horizontal coordinate units", controlKind: "select", expectedObservableResult: "The source-reported horizontal units remain explicit; an unstated unit keeps dependent site work on hold." },
    { stableControlId: "RBL.TOP.002.SURVEY.VERTICAL.DATUM", action: "fill-vertical-datum", visibleLabel: "Vertical datum / height reference", controlKind: "input", expectedObservableResult: "The stated height datum remains verbatim; missing datum is not inferred from the location or source appearance." },
    { stableControlId: "RBL.TOP.002.SURVEY.BENCHMARK", action: "fill-benchmark-reference", visibleLabel: "Benchmark / control reference", controlKind: "input", expectedObservableResult: "The source-reported benchmark or control reference is recorded without claiming an independent control check." },
    { stableControlId: "RBL.TOP.002.SURVEY.HORIZONTAL.ACCURACY", action: "fill-horizontal-accuracy", visibleLabel: "Horizontal accuracy / uncertainty as stated", controlKind: "input", expectedObservableResult: "The source-stated horizontal accuracy or uncertainty is recorded verbatim and is not numerically validated." },
    { stableControlId: "RBL.TOP.002.SURVEY.VERTICAL.ACCURACY", action: "fill-vertical-accuracy", visibleLabel: "Vertical accuracy / uncertainty as stated", controlKind: "input", expectedObservableResult: "The source-stated vertical accuracy or uncertainty is recorded verbatim and is not numerically validated." },
    { stableControlId: "RBL.TOP.002.SURVEY.COVERAGE", action: "fill-survey-coverage", visibleLabel: "Surveyed area / coverage", controlKind: "input", expectedObservableResult: "The operator's source-reported coverage note stays visible; the app does not treat it as a complete site boundary." },
    { stableControlId: "RBL.TOP.002.SURVEY.LIMITATIONS", action: "fill-survey-limitations", visibleLabel: "Limitations, exclusions or unreported items", controlKind: "input", expectedObservableResult: "Survey limitations and omissions remain explicit; missing or incomplete metadata leaves the stage on hold." },
    { stableControlId: "RBL.TOP.002.SURVEY.RECORD", action: "record-survey-evidence", visibleLabel: "Record survey evidence · stays on hold", controlKind: "button", expectedObservableResult: "The source ID and SHA-256 plus the entered survey metadata save under the active project and RBL.STG.003; review remains on hold and no geometry, quantities or A–Z checkoff are created." },
    { stableControlId: "RBL.TOP.002.REF.ICSM-METADATA", action: "open-reference", visibleLabel: "ICSM · Preparing metadata for GDA2020 and the Australian Geospatial Reference System · PDF", controlKind: "link", expectedObservableResult: "The link opens the official ICSM metadata guidance in a new tab; it is labelled as metadata guidance, not a law or survey approval." },
  ],
  "RBL.TOP.004": [
    { stableControlId: "RBL.TOP.004.WORKSHEET.TOGGLE", action: "toggle-worksheet", visibleLabel: "Industry worksheets", controlKind: "button", expectedObservableResult: "The existing worksheet disclosure opens and closes without changing the selected project or another industry draft." },
    { stableControlId: "RBL.TOP.004.WORKSHEET.SELECT", action: "select-industry-topic", visibleLabel: "Industry worksheet", controlKind: "select", expectedObservableResult: "The selected industry worksheet shows only that industry's own project-scoped draft; changing the selector does not copy or expose Residential Building data." },
    { stableControlId: "RBL.TOP.004.FIELD.SERVICE-TYPE", action: "select-service-type", visibleLabel: "Service type", controlKind: "select", expectedObservableResult: "The chosen utility type remains visible in the active project's draft." },
    { stableControlId: "RBL.TOP.004.FIELD.EVIDENCE-TYPE", action: "select-evidence-type", visibleLabel: "Evidence type", controlKind: "select", expectedObservableResult: "The chosen evidence class remains visible in the active project's draft." },
    { stableControlId: "RBL.TOP.004.FIELD.SOURCE-DOCUMENT", action: "select-project-source", visibleLabel: "Project source document", controlKind: "select", expectedObservableResult: "Only source documents registered to the active project are selectable; an empty selection stays declared-reference only." },
    { stableControlId: "RBL.TOP.004.FIELD.SWMS-STATUS", action: "select-swms-status", visibleLabel: "SWMS status · duty holder assessment", controlKind: "select", expectedObservableResult: "The duty-holder-reported SWMS status and applicability basis remain in this project's draft; no status releases excavation or represents approval." },
    { stableControlId: "RBL.TOP.004.FIELD.SWMS-SOURCE-DOCUMENT", action: "select-swms-project-source", visibleLabel: "Project source reported as SWMS", controlKind: "select", expectedObservableResult: "Only files registered to this active project can be selected as a duty-holder-reported SWMS source; the source revision hash is retained but the file contents are not inspected or verified." },
    { stableControlId: "RBL.TOP.004.SERVICE.ASSET.OWNER", action: "fill-asset-owner", visibleLabel: "Asset owner / issuer", controlKind: "input", expectedObservableResult: "The supplied asset-owner name is shown in this project's unsaved evidence draft." },
    { stableControlId: "RBL.TOP.004.SERVICE.SOURCE.REFERENCE", action: "fill-source-reference", visibleLabel: "Plan page / enquiry / location reference", controlKind: "input", expectedObservableResult: "The exact source or enquiry reference is shown in this project's unsaved evidence draft." },
    { stableControlId: "RBL.TOP.004.SERVICE.SWMS.REFERENCE", action: "fill-swms-reference", visibleLabel: "SWMS page / section / document reference", controlKind: "input", expectedObservableResult: "The exact page, section or document reference for the linked project SWMS remains visible in this project's draft." },
    { stableControlId: "RBL.TOP.004.SERVICE.SWMS.BASIS", action: "fill-swms-applicability-basis", visibleLabel: "Duty-holder applicability basis / project-specific reason", controlKind: "input", expectedObservableResult: "The supplied duty-holder basis for the recorded SWMS status remains visible and is not presented as an independent legal or safety determination." },
    { stableControlId: "RBL.TOP.004.SERVICE.RECEIVED.DATE", action: "fill-received-date", visibleLabel: "Information received date", controlKind: "input", expectedObservableResult: "The selected received date is shown in this project's unsaved evidence draft." },
    { stableControlId: "RBL.TOP.004.SERVICE.SOURCE.VALID.UNTIL", action: "fill-source-valid-until", visibleLabel: "Asset-owner validity / expiry date (if supplied)", controlKind: "input", expectedObservableResult: "The owner-stated validity or expiry date is visible in this project's evidence draft; a missing date stays an unresolved currentness check." },
    { stableControlId: "RBL.TOP.004.SERVICE.WORK.AREA", action: "fill-work-area", visibleLabel: "Proposed excavation area and adjacent areas covered by this information", controlKind: "input", expectedObservableResult: "The proposed excavation area and any adjacent areas covered by the selected service information remain attached to this project's evidence; the app does not infer work-area boundaries." },
    { stableControlId: "RBL.TOP.004.SERVICE.LOCATION.DEPTH.NOTE", action: "fill-location-depth", visibleLabel: "Location and depth as shown by the source", controlKind: "input", expectedObservableResult: "Only the source-reported location/depth note is captured; the application does not derive or estimate service alignment or depth." },
    { stableControlId: "RBL.TOP.004.SERVICE.SHARED.WITH", action: "fill-shared-recipient", visibleLabel: "Excavation contractor / receiving work team", controlKind: "input", expectedObservableResult: "The named excavation contractor or receiving work team stays attached to this project's service evidence as the recipient of the information." },
    { stableControlId: "RBL.TOP.004.SERVICE.SHARED.DATE", action: "fill-shared-date", visibleLabel: "Date shared with the excavation team", controlKind: "input", expectedObservableResult: "The date the source information was shared with the receiving excavation team stays attached to this project's service evidence." },
    { stableControlId: "RBL.TOP.004.SERVICE.CONTROLLER.CONSIDERATION", action: "fill-controller-consideration", visibleLabel: "How did the person with management or control have regard to this information?", controlKind: "input", expectedObservableResult: "The supplied self-report about how the person with management or control had regard to the service information remains attached to this project's evidence; it does not prove the duty was satisfied or release work." },
    { stableControlId: "RBL.TOP.004.SERVICE.RECEIVING.PCBU.CONSIDERATION", action: "fill-receiving-pcbu-consideration", visibleLabel: "How did the receiving PCBU have regard to this information?", controlKind: "input", expectedObservableResult: "The supplied self-report about how a receiving PCBU had regard to the service information remains attached to this project's evidence; it does not prove the duty was satisfied or release work." },
    { stableControlId: "RBL.TOP.004.SERVICE.CONSIDERATION.NOTE", action: "fill-consideration-note", visibleLabel: "How was this information considered in planning the excavation?", controlKind: "input", expectedObservableResult: "The supplied note on how service information was considered in excavation planning remains attached to this project's evidence; it does not itself release work." },
    { stableControlId: "RBL.TOP.004.FIELD.FIELD-STATUS", action: "select-field-status", visibleLabel: "Field check status", controlKind: "select", expectedObservableResult: "The field-check status remains visible and does not clear any excavation hold." },
    { stableControlId: "RBL.TOP.004.FIELD.FIELD-METHOD", action: "select-field-method", visibleLabel: "Field-location method", controlKind: "select", expectedObservableResult: "The selected field method remains visible as a self-reported record and does not certify the service location." },
    { stableControlId: "RBL.TOP.004.SERVICE.FIELD.REFERENCE", action: "fill-field-reference", visibleLabel: "Field observation / reason", controlKind: "input", expectedObservableResult: "The field observation or not-applicable reason is shown in this project's unsaved evidence draft." },
    { stableControlId: "RBL.TOP.004.SERVICE.WORK.CONDITIONS", action: "fill-work-conditions", visibleLabel: "Work conditions / asset-owner instructions", controlKind: "input", expectedObservableResult: "The supplied work conditions and asset-owner directions stay attached to this project's service evidence." },
    { stableControlId: "RBL.TOP.004.SERVICE.CONSTRAINTS", action: "fill-owner-constraints", visibleLabel: "Owner restrictions / conflicts / notes", controlKind: "input", expectedObservableResult: "The owner constraints and conflicts remain attached to this project's draft." },
    { stableControlId: "RBL.TOP.004.REF.WHS", action: "open-reference", visibleLabel: "WHS Regulation 2011 · excavation s304 and SWMS ss291, 299, 301, 303", controlKind: "link", expectedObservableResult: "The click targets the official current Queensland WHS Regulation source in a separate tab." },
    { stableControlId: "RBL.TOP.004.REF.WHS-ACT", action: "open-reference", visibleLabel: "WHS Act 2011 · approved-code duty and evidentiary role ss26A, 274–275", controlKind: "link", expectedObservableResult: "The click targets the official current Queensland WHS Act source for the approved-code duty, code approval, and the evidentiary role of approved codes in a separate tab." },
    { stableControlId: "RBL.TOP.004.REF.EXCAVATION", action: "open-reference", visibleLabel: "Excavation Code of Practice 2021 · §3.6 underground services · PDF page 24", controlKind: "link", expectedObservableResult: "The click opens the official Queensland Excavation Code PDF at section 3.6 on PDF page 24 in a separate tab." },
    { stableControlId: "RBL.TOP.004.REF.EXCAVATION-LEGAL", action: "open-reference", visibleLabel: "WorkSafe Queensland · excavations and duties", controlKind: "link", expectedObservableResult: "The click targets the official WorkSafe Queensland excavation guidance in a separate tab." },
    { stableControlId: "RBL.TOP.004.REF.BYDA", action: "open-reference", visibleLabel: "BYDA · plan limits and private services", controlKind: "link", expectedObservableResult: "The click targets the current Before You Dig Australia plan-limit guidance in a separate tab." },
    { stableControlId: "RBL.TOP.004.REF.BYDA-COVERAGE", action: "open-reference", visibleLabel: "BYDA · asset-owner coverage and plan accuracy", controlKind: "link", expectedObservableResult: "The click targets current Before You Dig Australia guidance about plan accuracy, private services, and asset-owner coverage in a separate tab." },
    { stableControlId: "RBL.TOP.004.REF.ELECTRICAL", action: "open-reference", visibleLabel: "Electrical Safety Office · underground cables", controlKind: "link", expectedObservableResult: "The click targets Queensland Electrical Safety Office underground-cable guidance in a separate tab." },
    { stableControlId: "RBL.TOP.004.REF.ESR", action: "open-reference", visibleLabel: "Electrical Safety Regulation 2026 · current from 1 September 2026", controlKind: "link", expectedObservableResult: "The click targets the official Queensland Electrical Safety Regulation 2026 in-force text in a separate tab." },
    { stableControlId: "RBL.TOP.004.REF.PLUMBING", action: "open-reference", visibleLabel: "Plumbing and Drainage Act 2018 · current reprint", controlKind: "link", expectedObservableResult: "The click targets the official Queensland Plumbing and Drainage Act in-force text in a separate tab." },
    { stableControlId: "RBL.TOP.004.REF.PLUMBING-REG", action: "open-reference", visibleLabel: "Plumbing and Drainage Regulation 2019 · current reprint", controlKind: "link", expectedObservableResult: "The click targets the official Queensland Plumbing and Drainage Regulation in-force text in a separate tab." },
    { stableControlId: "RBL.TOP.004.REF.PLUMBING-CODES", action: "open-reference", visibleLabel: "Queensland plumbing laws and codes index", controlKind: "link", expectedObservableResult: "The click targets the Queensland government index for the current plumbing laws and code documents in a separate tab." },
    ...["H-01", "H-02", "H-06", "H-08", "N-01", "N-08", "N-10", "N-12", "Y-05", "Y-10"].map((id) => ({
      stableControlId: `RBL.TOP.004.REF.AZ.${id.replace("-", ".")}`,
      action: "open-related-acceptance-row",
      visibleLabel: `Open related A–Z requirement ${id}`,
      controlKind: "link",
      expectedObservableResult: `The click targets the exact A–Z acceptance row ${id}; related scope does not change that row's checked status.`,
    })),
  ],
};

const conditionalTopicControlInventory = {
  "RBL.TOP.004": [
    {
      stableControlId: "CORE.ACT.003.CTRL",
      action: "download-unsaved-inputs",
      visibleLabel: "Download unsaved inputs",
      controlKind: "button",
      surface: "IndustryDraftHost.error-recovery",
      scenarioId: "RBL.TOP.004.ERR.001",
      failureDisabledControlIds: [
        "CORE.ACT.002.CTRL",
        ...topicControlInventory["RBL.TOP.004"]
          .filter((control) => control.controlKind === "input" || control.controlKind === "select")
          .map((control) => control.stableControlId),
      ],
      visibilityCondition: "Visible only when IndustryDraftHost shows a save/lock error and unsaved draft values are available.",
      expectedObservableResult: "A user-triggered export contains only the active industry's synthetic unsaved draft; it does not create a project record, clear the draft, expose another project's data, or initiate an operating-system download during automated proof.",
    },
  ],
};

function topicControlSelector(control) {
  const { stableControlId, action, controlKind } = control;
  const tag = action === "toggle-worksheet" ? "summary"
    : action === "select-industry-topic" || action.startsWith("select-") ? "select"
      : action.startsWith("fill-") ? "input"
        : action === "open-reference" || action === "open-related-acceptance-row" ? "a"
          : controlKind === "button" || controlKind === "button-or-menu-action" ? "button" : "";
  return `${tag}[data-topic-control-id="${stableControlId}"]`;
}

const requiredDeepResearchCitationFields = [
  "sourceRef", "claimOrRequirement", "issuingBody", "jurisdiction", "titleAndEdition",
  "effectiveDateOrInForceVersion", "specificLocator", "officialUrlOrLocalDocumentId",
  "accessAndLicensingNote", "reviewedDate", "applicabilityAndLimitations",
];

const surveyMetadataClaimCitations = [
  {
    sourceRef: "RBL.SRC.ICSM-AGRS-METADATA",
    claimOrRequirement: "The Australian Geospatial Reference System metadata guidance is a field reference for describing coordinate reference systems, dates, lineage and source/method information, and stated or estimated horizontal and vertical accuracy. The app only captures operator-entered metadata against a source; it does not validate the survey or its fitness for design.",
    issuingBody: "Intergovernmental Committee on Surveying and Mapping",
    jurisdiction: "Australia",
    titleAndEdition: "Preparing metadata for GDA2020 and the Australian Geospatial Reference System, version 2",
    effectiveDateOrInForceVersion: "Version 2 public technical guidance; not legislation and not a survey approval",
    specificLocator: "Metadata examples and fields for reference systems, lineage, time extent, source/method and estimated/known horizontal and vertical accuracy",
    officialUrlOrLocalDocumentId: "https://www.icsm.gov.au/sites/default/files/Preparing%20metadata%20for%20the%20Australian%20Geospatial%20Reference%20System_v2.pdf",
    accessAndLicensingNote: "Public ICSM PDF; link to the source and capture only project-reported metadata rather than reproducing document text.",
    reviewedDate: "2026-10-20",
    applicabilityAndLimitations: "Metadata guidance does not verify a particular survey, boundary, CRS realization, datum conversion, accuracy statement, completeness or suitability for a building project. Project-date law, local planning and a suitably qualified surveyor remain separate checks.",
  },
];

const undergroundServicesClaimCitations = [
  {
    sourceRef: "RBL.SRC.WHS-REGULATION",
    claimOrRequirement: "Before directing or allowing excavation to start, the person with management or control must take all reasonable steps to obtain current essential-services information for the excavation area and adjacent areas, provide it to any person engaged to excavate, and have regard to it; a receiving PCBU must also have regard to it.",
    issuingBody: "Queensland Parliamentary Counsel / Queensland Government",
    jurisdiction: "Queensland, Australia",
    titleAndEdition: "Work Health and Safety Regulation 2011, current in-force consolidation reviewed 2026-10-20",
    effectiveDateOrInForceVersion: "Current in-force text as at 2026-03-29; verify the point-in-time law for the project",
    specificLocator: "Sections 304(1)–(4), including s304(7) definitions of essential services, location including depth, and proposed-work conditions",
    officialUrlOrLocalDocumentId: "https://www.legislation.qld.gov.au/view/whole/pdf/inforce/current/sl-2011-0240",
    accessAndLicensingNote: "Official public legislation; link directly to the Queensland legislation source and use the project-date version.",
    reviewedDate: "2026-10-20",
    applicabilityAndLimitations: "Applies according to the actual workplace, excavation and duty-holder roles. The application captures a self-report and evidence reference only; it does not prove compliance or authorize excavation.",
  },
  {
    sourceRef: "RBL.SRC.WHS-REGULATION",
    claimOrRequirement: "Essential-services information must be available for inspection until excavation is complete, or for at least two years after a notifiable incident that occurs in connection with that excavation.",
    issuingBody: "Queensland Parliamentary Counsel / Queensland Government",
    jurisdiction: "Queensland, Australia",
    titleAndEdition: "Work Health and Safety Regulation 2011, current in-force consolidation reviewed 2026-10-20",
    effectiveDateOrInForceVersion: "Current in-force text as at 2026-03-29; verify the point-in-time law for the project",
    specificLocator: "Section 304(5)–(6)",
    officialUrlOrLocalDocumentId: "https://www.legislation.qld.gov.au/view/whole/pdf/inforce/current/sl-2011-0240",
    accessAndLicensingNote: "Official public legislation; this project-local draft store does not guarantee the statutory inspection-availability period.",
    reviewedDate: "2026-10-20",
    applicabilityAndLimitations: "The two-year minimum is conditional on a related notifiable incident; do not state that every excavation record has a universal two-year retention period.",
  },
  {
    sourceRef: "RBL.SRC.EXCAVATION",
    claimOrRequirement: "The approved Excavation Work Code of Practice says a SWMS must be prepared for managing the risks associated with excavation work involving underground services. WHS Act s26A permits a different method only when it provides an equivalent or higher health-and-safety standard; WHS Regulation ss291 and 299 separately set the statutory SWMS duty for HRCW that meets a trigger.",
    issuingBody: "Workplace Health and Safety Queensland",
    jurisdiction: "Queensland, Australia",
    titleAndEdition: "Excavation Work Code of Practice 2021, Queensland approved code",
    effectiveDateOrInForceVersion: "Code commenced 2021-02-23; check amendments and project-date version",
    specificLocator: "Excavation Work Code of Practice 2021, section 3.6, PDF page 24 (footer: Page 24 of 62); compare section 3.3, PDF page 18",
    officialUrlOrLocalDocumentId: "https://www.worksafe.qld.gov.au/__data/assets/pdf_file/0018/72630/excavation-work-cop-2021.pdf",
    accessAndLicensingNote: "Official public code PDF; link to the source rather than reproducing substantial text.",
    reviewedDate: "2026-10-20",
    applicabilityAndLimitations: "Read the service-specific code statement with WHS Act s26A and the code's section 3.3 explanation of the HRCW-based Regulation duty. The actual PCBU/duty holder assesses the work and method. The app cannot decide applicability or create, assess, approve or certify a SWMS.",
  },
  {
    sourceRef: "RBL.SRC.WHS-ACT",
    claimOrRequirement: "Under WHS Act s26A, a PCBU must comply with an approved code or manage work hazards and risks by a different method providing an equivalent or higher health-and-safety standard. Sections 274–275 govern code approval and the code's evidentiary role in proceedings; s275(4) also preserves evidence of an equivalent-or-higher-standard method.",
    issuingBody: "Queensland Parliamentary Counsel / Queensland Government",
    jurisdiction: "Queensland, Australia",
    titleAndEdition: "Work Health and Safety Act 2011, current in-force consolidation reviewed 2026-10-20",
    effectiveDateOrInForceVersion: "Current in-force text as at 2026-03-29; verify the point-in-time law for the project",
    specificLocator: "Sections 26A, 274–275",
    officialUrlOrLocalDocumentId: "https://www.legislation.qld.gov.au/view/whole/html/inforce/current/act-2011-018",
    accessAndLicensingNote: "Official public Queensland legislation. Section 26A states the approved-code duty and its equivalent-or-higher-standard alternative; use the exact approved code and applicable point-in-time law for the project.",
    reviewedDate: "2026-10-20",
    applicabilityAndLimitations: "Section 26A applies where a code is approved for the Act and provides an alternative only where a different method achieves an equivalent or higher health-and-safety standard. Sections 274–275 address approval and evidentiary use. Confirm the applicable approved code, current point-in-time law, duty-holder role and actual work; a UI record is not a compliance finding.",
  },
  {
    sourceRef: "RBL.SRC.WHS-REGULATION",
    claimOrRequirement: "Sections 291 and 299 set the high-risk-construction-work triggers and require the relevant PCBU to ensure a SWMS is prepared before the work starts; ss301 and 303 add conditional principal-contractor-copy and retention/access duties.",
    issuingBody: "Queensland Parliamentary Counsel / Queensland Government",
    jurisdiction: "Queensland, Australia",
    titleAndEdition: "Work Health and Safety Regulation 2011, current in-force consolidation reviewed 2026-10-20",
    effectiveDateOrInForceVersion: "Current in-force text as at 2026-03-29; verify the point-in-time law for the project",
    specificLocator: "Sections 291, 299, 301 and 303",
    officialUrlOrLocalDocumentId: "https://www.legislation.qld.gov.au/view/whole/pdf/inforce/current/sl-2011-0240",
    accessAndLicensingNote: "Official public Queensland legislation; link to the underlying provisions instead of relying on summaries.",
    reviewedDate: "2026-10-20",
    applicabilityAndLimitations: "The SWMS duty applies when the actual work meets a s291 trigger. The principal-contractor-copy duty is conditional on HRCW being connected with a construction project; s303's two-year period is conditional on a related notifiable incident. The UI records duty-holder-reported status only.",
  },
  {
    sourceRef: "RBL.SRC.ESO-UNDERGROUND-CABLES",
    claimOrRequirement: "For underground electrical cables, regulator guidance recommends non-mechanical potholing to prove exact location; if a cable is found or contacted, do not move it and contact the electricity distributor immediately for advice.",
    issuingBody: "Queensland Electrical Safety Office",
    jurisdiction: "Queensland, Australia",
    titleAndEdition: "Powerlines and underground cables, official regulator web guidance reviewed 2026-10-20",
    effectiveDateOrInForceVersion: "Current web guidance reviewed 2026-10-20; recheck before project use",
    specificLocator: "Underground cables guidance, paragraphs on proving location and encountering/contacting a cable",
    officialUrlOrLocalDocumentId: "https://www.electricalsafety.qld.gov.au/electrical-safety-outside-home/powerlines-and-underground-cables",
    accessAndLicensingNote: "Public Queensland regulator guidance; link to the original page.",
    reviewedDate: "2026-10-20",
    applicabilityAndLimitations: "Electrical-cable-specific only. Do not generalize to gas, water, wastewater, stormwater or communications services; the advice does not identify or clear a cable at a particular site.",
  },
  {
    sourceRef: "RBL.SRC.BYDA",
    claimOrRequirement: "BYDA homeowner plans are indicative only and may not contain specific details within the property boundary; BYDA recommends considering a skilled locator for assets on private property, and says never assume service depth.",
    issuingBody: "Before You Dig Australia",
    jurisdiction: "Australia; asset-owner participation and coverage vary by location",
    titleAndEdition: "Before You Dig Australia, For Homeowners, current public guidance reviewed 2026-10-20",
    effectiveDateOrInForceVersion: "Current web guidance reviewed 2026-10-20; owner response expiry and project-date coverage must be checked",
    specificLocator: "For Homeowners · Useful tips for homeowners, bullets on depth, indicative plans, property-boundary detail and skilled locator",
    officialUrlOrLocalDocumentId: "https://www.byda.com.au/before-you-dig/for-homeowners/",
    accessAndLicensingNote: "Public referral-service guidance; link to BYDA and each actual asset-owner response separately.",
    reviewedDate: "2026-10-20",
    applicabilityAndLimitations: "This homeowner guidance does not establish that all network owners participate or provide an exhaustive asset inventory. Follow the actual asset-owner responses, investigate missing/private-property services and select a competent locating method for the specific site; a BYDA response does not authorize excavation.",
  },
];

function topicProofContract({ id, industryCode, title, stageRefs, actionRefs, crosswalkRefs, sourceRefs, researchState }) {
  const additionalBrowserControlInventory = (topicControlInventory[id] ?? []).map((control) => ({
    ...control,
    ...(undergroundServiceReferenceHrefs[control.stableControlId] ? { href: undergroundServiceReferenceHrefs[control.stableControlId] } : {}),
    selector: topicControlSelector(control),
  }));
  const conditionalBrowserControlInventory = (conditionalTopicControlInventory[id] ?? []).map((control) => ({
    ...control,
    selector: topicControlSelector(control),
  }));
  return {
    id, industryCode, title, stageRefs, actionRefs,
    browserControlInventory: plannedBrowserControlInventory(actionRefs),
    additionalBrowserControlInventory,
    conditionalBrowserControlInventory,
    exactAZLinks: crosswalkRefs,
    deepResearch: {
      sourceRefs,
      state: researchState,
      claimCitations: id === "RBL.TOP.004" ? undergroundServicesClaimCitations : id === "RBL.TOP.002" ? surveyMetadataClaimCitations : [],
      jurisdictionAndEffectiveDatesRequired: true,
      unresolvedRulesMustStayResearchNeeded: true,
      primarySourcesRequiredForLegalClaims: true,
      claimLevelCitationsRequired: true,
      requiredCitationFields: [...requiredDeepResearchCitationFields],
      sourceClaimsMustRemainWithinSourceScope: true,
    },
    requiredArtifacts: {
      changedSurfaceFiles: [], focusedExecutedChecks: [], browserScenarioId: null,
      browserCheckEveryChangedControl: true, verifyResultingState: true, verifySaveAndReopenWhenStateChanges: true,
      verifyUnrelatedPersistentStateUnchanged: true,
      syntheticProjectIndustryIsolation: true, responsiveLayoutRegression: true, browserConsoleErrors: "must-be-zero",
      enumerateEveryVisibleChangedButtonInputToggleMenuAndNavigationControl: true,
      interactionCoverage: {
        everyVisibleActionableControl: true,
        requiredViewports: ["desktop", "tablet"],
        actionAndIndependentStateAssertionPerControl: true,
        nativePointerOrTouchInteractionRequired: true,
        programmaticDomClickCannotSubstituteForUserAction: true,
        disabledStateAndEnablementTransitionWhenApplicable: true,
      },
      conditionalSurfaceScenarios: conditionalBrowserControlInventory.map(({ scenarioId, surface, stableControlId, visibilityCondition }) => ({
        id: scenarioId, surface, controlIds: [stableControlId], trigger: visibilityCondition,
        syntheticDataOnly: true, operatingSystemDownloadMustBePrevented: true,
        requiredViewports: ["desktop", "tablet"],
        userLikeInteractionAtEachViewport: true,
        independentExportContentAssertion: true,
        downloadCaptureMethod: "controlled-browser-download-handler",
      })),
      controlEvidenceFields: ["stableControlId", "action", "expectedObservableResult", "observedResult", "passFail", "evidenceRef"],
      desktopTabletBeforeAfterSnapshots: {
        desktop: { before: true, after: true, pathAndSHA256Required: true },
        tablet: { before: true, after: true, pathAndSHA256Required: true },
      },
      desktopTabletBeforeAfterVisualSnapshots: {
        desktop: { before: true, after: true, pathAndSHA256Required: true, viewportDimensionsRequired: true },
        tablet: { before: true, after: true, pathAndSHA256Required: true, viewportDimensionsRequired: true },
        compareBeforeAndAfterForUnintendedLayoutChanges: true,
      },
      screenshotsAndReports: [], snapshotPathAndSHA256: "required-before-topic-passes", codeCommit: null,
      commitCheckpoint: "required-before-AZ-check", commitMustExistBeforeAZCheckoff: true,
      postCommitReverification: true, postCommitBrowserProofRequired: true,
    },
    topicEvidenceState: "pending", aZCheckAllowed: false, existingAZCheckedStatesMustRemainUnchanged: true,
    note: "This registry entry is a proof contract only. It contains no executed browser proof, commit, or A–Z completion claim.",
  };
}

const topicDefinitions = [
  { id: "RBL.TOP.001", title: "Project rulebook, source register, and revision", stageRange: [1, 2], actions: ["RBL.ACT.001", "RBL.ACT.002"], af: ["AF-02", "AF-05", "AF-06", "AF-08", "AF-09", "AF-35", "AF-36", "AF-40"], sources: ["RBL.SRC.QG-BUILD-LAWS", "RBL.SRC.NCC-ADOPTION", "RBL.SRC.QDC"], research: "partial-official-source-review" },
  { id: "RBL.TOP.002", title: "Survey, ground model, and setout", stageRange: [3, 6], actions: ["RBL.ACT.004", "RBL.ACT.005"], af: ["AF-20", "AF-21", "AF-22", "AF-23", "AF-26", "AF-41"], sources: ["RBL.SRC.ICSM-AGRS-METADATA", "RBL.SRC.QDC", "RBL.SRC.BUILDING-REG"], research: "survey-metadata-fields-referenced; local-survey-and-planning-rules-and-survey-validation-still-research-needed" },
  { id: "RBL.TOP.003", title: "Site establishment and excavation", stageRange: [7, 9], actions: ["RBL.ACT.007", "RBL.ACT.010"], af: ["AF-17", "AF-22", "AF-42"], sources: ["RBL.SRC.EXCAVATION", "RBL.SRC.EXCAVATION-LEGAL", "RBL.SRC.WHS-REGULATION"], research: "reviewed-for-Queensland-excavation-overview" },
  { id: "RBL.TOP.004", title: "Underground services", stageRange: [8, 10], omitStageRefs: ["RBL.STG.009"], actions: ["RBL.ACT.006", "RBL.ACT.007", "RBL.ACT.010"], af: ["AF-24", "AF-43"], sources: ["RBL.SRC.EXCAVATION", "RBL.SRC.EXCAVATION-LEGAL", "RBL.SRC.WHS-ACT", "RBL.SRC.WHS-REGULATION", "RBL.SRC.ELECTRICAL-SAFETY-REG-2026", "RBL.SRC.ESO-UNDERGROUND-CABLES", "RBL.SRC.BYDA", "RBL.SRC.PLUMBING-ACT", "RBL.SRC.PLUMBING-REGULATION", "RBL.SRC.PLUMBING-CODES"], research: "reviewed-for-Queensland-statute-sharing-consideration-retention-and-regulator-guidance; asset-owner-documents-and-site-applicability-required" },
  { id: "RBL.TOP.005", title: "Footings, subgrade, reinforcement, and slab", stageRange: [11, 16], actions: ["RBL.ACT.007", "RBL.ACT.008", "RBL.ACT.009", "RBL.ACT.010"], af: ["AF-43", "AF-44"], sources: ["RBL.SRC.QG-BUILD-LAWS", "RBL.SRC.QDC", "RBL.SRC.BUILDING-REG", "RBL.SRC.INSPECTIONS", "RBL.SRC.QBCC-INSPECTIONS"], research: "partial-official-source-review" },
  { id: "RBL.TOP.006", title: "Floor systems and vertical framing", stageRange: [17, 20], actions: ["RBL.ACT.007", "RBL.ACT.008", "RBL.ACT.009", "RBL.ACT.010"], af: ["AF-27", "AF-28", "AF-29", "AF-45", "AF-46"], sources: ["RBL.SRC.QG-BUILD-LAWS", "RBL.SRC.BUILDING-REG"], research: "research-needed-for-structural-standards-and-state-specific-framing-rules" },
  { id: "RBL.TOP.007", title: "Roof, envelope, and above-ground services", stageRange: [21, 22], actions: ["RBL.ACT.007", "RBL.ACT.008", "RBL.ACT.010"], af: ["AF-46", "AF-47", "AF-48"], sources: ["RBL.SRC.QG-BUILD-LAWS", "RBL.SRC.QDC", "RBL.SRC.PLUMBING-CODES"], research: "research-needed-for-product-systems-and-service-specific-standards" },
  { id: "RBL.TOP.008", title: "Linings, fitout, and external works", stageRange: [23, 24], actions: ["RBL.ACT.007", "RBL.ACT.008", "RBL.ACT.011", "RBL.ACT.012"], af: ["AF-25", "AF-49", "AF-50"], sources: ["RBL.SRC.QG-BUILD-LAWS", "RBL.SRC.QDC", "RBL.SRC.PLUMBING-REGULATION"], research: "research-needed-for-project-specific-specifications" },
  { id: "RBL.TOP.009", title: "Inspection, commissioning, closeout, and handover", stageRange: [25, 26], actions: ["RBL.ACT.010", "RBL.ACT.013"], af: ["AF-18", "AF-51", "AF-53"], sources: ["RBL.SRC.BUILDING-REG", "RBL.SRC.INSPECTIONS", "RBL.SRC.QBCC-INSPECTIONS", "RBL.SRC.QG-BUILD-LAWS"], research: "reviewed-for-Queensland-stage-overview; approval-specific-check-required" },
];

const codeEntryForIndustry = (industry) => codeEntryByLegacy.get(industry.id);
const baseProfiles = industries.map((industry) => {
  const codeEntry = codeEntryForIndustry(industry);
  if (!codeEntry) throw new Error(`No permanent codebook entry for ${industry.id}`);
  const family = familyTemplates[codeEntry.familyId];
  if (!family) throw new Error(`Unknown workflow family ${codeEntry.familyId}`);
  const profile = {
    code: codeEntry.code,
    legacyAlias: codeEntry.legacyAlias,
    compatibilityAliases: [...(codeEntry.compatibilityAliases ?? [])],
    name: industry.name,
    aliases: [...new Set([industry.name, industry.roles, industry.scenario, ...(codeEntry.compatibilityAliases ?? []), ...(codeEntry.code === "RBL" ? ["Residential Building", "house builder", "low-rise", "decks to low-rise"] : [])])],
    familyId: codeEntry.familyId,
    sourceProfile: { scenario: industry.scenario, roles: industry.roles, inputs: industry.inputs, outputs: industry.outputs },
    categories: [...industry.categories],
    azCategoryRefs: [...industry.categories],
    azRowMappingState: codeEntry.code === "RBL" ? "exact-row-crosswalk-where-listed; uncovered-gaps-preserved" : "category-scope-only-row-level-mapping-not-yet-researched",
    workflowCompleteness: codeEntry.code === "RBL" ? "structured-starter-not-complete" : "starter-only",
    researchState: codeEntry.code === "RBL" ? "partial-official-source-review-plus-open-specialist-research" : "research-needed",
    productCapabilityState: "not-assessed",
    projectProgressState: "not-started-template-only-no-project-state-stored",
    crossIndustryLinks: [],
    topicProofRefs: [],
  };
  return profile;
});
for (const profile of baseProfiles) industryByCode.set(profile.code, profile);

const allIndustryProfiles = baseProfiles.map((profile) => ({
  ...profile,
  layout: {
    id: `${profile.code}.LAY.001`, state: "proposed-not-implemented", shell: "common-X-Ray-project-shell",
    ...familyTemplates[profile.familyId].layout,
    profileFocus: profile.sourceProfile.scenario,
    primaryWorkProduct: profile.sourceProfile.outputs,
    leftRailFocus: familyTemplates[profile.familyId].layout.leftRail,
    rightRailFocus: familyTemplates[profile.familyId].layout.rightRail,
    stageNavigationRefs: [], actionBarRefs: [],
    exactSearchBehavior: "mnemonic-or-legacy-ID-first; show project/industry scope with every result",
  },
}));

const industryByCodeFinal = new Map(allIndustryProfiles.map((profile) => [profile.code, profile]));
const allIndustryLinks = allIndustryProfiles.map((profile) => ({
  ...profile,
  crossIndustryLinks: buildCrossIndustryLinks(profile, allIndustryProfiles),
}));
const industryMap = new Map(allIndustryLinks.map((profile) => [profile.code, profile]));

for (const profile of allIndustryLinks) {
  const family = familyTemplates[profile.familyId];
  const actions = buildProfileActions(profile, family);
  const settings = buildProfileSettings(profile);
  const evidence = buildIndustryEvidence(profile);
  actionProfiles.push(...actions);
  settingsProfiles.push(...settings);
  evidenceProfiles.push(...evidence);
  const specialistStage = {
    id: `${profile.code}.STG.900`, order: 500, industryCode: profile.code,
    title: profile.sourceProfile.scenario,
    description: `Industry-specific starter stage for ${profile.name}: ${profile.sourceProfile.outputs}`,
    kind: "industry-stage", applies: "required", dependsOnRefs: [`FAM.${profile.familyId.toUpperCase()}.STG.002`],
    requiredInputs: [profile.sourceProfile.inputs], assumptions: ["This profile-specific workflow is a research starter, not an exhaustive industry rulebook or claim of product capability."],
    expectedOutputs: [profile.sourceProfile.outputs], evidenceRefs: [evidence[0].id],
    settingRefs: settings.filter((setting) => setting.scope === "project").map((setting) => setting.id),
    toolRefs: [`FAM.${profile.familyId.toUpperCase()}.TOOL.001`, "CORE.TOOL.006"],
    actionRefs: actions.map((action) => action.id), controlRefs: actions.map((action) => action.id),
    aZCategoryRefs: profile.categories, directRequirementRefs: [], relatedRequirementRefs: [], directExtensionRefs: [], relatedExtensionRefs: [], uncovered: [], crosswalkFindings: [],
    sourceRefs: [], stageState: "not-started", capabilityState: "not-assessed", researchState: "research-needed", workflowState: "starter-only",
    ownerScope: "project-and-source-revision",
  };
  const familyActionRefs = profile.code === "RBL" ? [] : [`FAM.${profile.familyId.toUpperCase()}.ACT.001`, `FAM.${profile.familyId.toUpperCase()}.ACT.002`];
  const workflowActionRefs = [...coreActions.map((action) => action.id), ...familyActionRefs, ...actions.map((action) => action.id)];
  profile.layout.stageNavigationRefs = profile.code === "RBL" ? rblStages.map((stage) => stage.id) : [`${profile.code}.STG.900`];
  profile.layout.actionBarRefs = workflowActionRefs;
  const familyStageIds = [1, 2].map((index) => `FAM.${profile.familyId.toUpperCase()}.STG.${String(index).padStart(3, "0")}`);
  profile.workflow = {
    id: `${profile.code}.WF.001`, state: profile.workflowCompleteness,
    templateRefs: ["CORE.WF.001", `FAM.${profile.familyId.toUpperCase()}.WF.001`],
    stageRefs: profile.code === "RBL"
      ? [...coreStages.slice(0, 3).map((stage) => stage.id), ...rblStages.map((stage) => stage.id), ...coreStages.slice(3).map((stage) => stage.id)]
      : [...coreStages.map((stage) => stage.id), ...familyStageIds, specialistStage.id],
    evidenceRefs: evidence.map((item) => item.id),
    settingRefs: settings.map((setting) => setting.id),
    toolRefs: profile.code === "RBL"
      ? [...coreTools.map((tool) => tool.id), ...rblTools.map((tool) => tool.id)]
      : [...coreTools.map((tool) => tool.id), `FAM.${profile.familyId.toUpperCase()}.TOOL.001`],
    actionRefs: workflowActionRefs,
    layoutRef: profile.layout.id,
    crossIndustryLinks: profile.crossIndustryLinks,
    edges: profile.code === "RBL"
      ? [
          ["CORE.STG.001", "CORE.STG.002"], ["CORE.STG.002", "CORE.STG.003"],
          ["CORE.STG.003", rblStages[0].id],
          ...rblStages.slice(1).map((stage, index) => [rblStages[index].id, stage.id]),
          [rblStages.at(-1).id, "CORE.STG.004"], ["CORE.STG.004", "CORE.STG.005"], ["CORE.STG.005", "CORE.STG.006"],
        ]
      : [
          ["CORE.STG.001", "CORE.STG.002"], ["CORE.STG.002", "CORE.STG.003"],
          ["CORE.STG.003", familyStageIds[0]], [familyStageIds[0], familyStageIds[1]],
          [familyStageIds[1], specialistStage.id], [specialistStage.id, "CORE.STG.004"],
          ["CORE.STG.004", "CORE.STG.005"], ["CORE.STG.005", "CORE.STG.006"],
        ],
  };
  profile.topicProofRefs = profile.code === "RBL"
    ? [...topicDefinitions.map((topic) => topic.id), "RBL.TOP.010"]
    : [`${profile.code}.TOP.001`];
  profile.azCoverage = profile.code === "RBL"
    ? "AF row-level crosswalk is preserved by finding with direct, related and uncovered fields. The links remain mapping evidence, not implementation acceptance."
    : "Only the catalogue profile's A–Z category scope is known here. Exact row-level direct/related/uncovered distinctions remain research-needed.";
  profile.actions = actions;
  profile.settings = settings;
  profile.workflow.specialistStageRef = specialistStage.id;
  profileStageRecords.push(specialistStage);
}

const allActions = [...coreActions, ...familyActions, ...actionProfiles];
actionByIdForProof = new Map(allActions.map((action) => [action.id, action]));

const genericIndustryTopics = allIndustryLinks.filter((profile) => profile.code !== "RBL").map((profile) => topicProofContract({
  id: `${profile.code}.TOP.001`, industryCode: profile.code,
  title: `${profile.name} starter workflow and research`,
  stageRefs: profile.workflow.stageRefs,
  actionRefs: profile.workflow.actionRefs,
  crosswalkRefs: [], sourceRefs: [], researchState: "research-needed",
}));

const rblTopics = topicDefinitions.map((definition) => {
  const stageRefs = rblStages.slice(definition.stageRange[0] - 1, definition.stageRange[1])
    .map((stage) => stage.id)
    .filter((stageId) => !(definition.omitStageRefs ?? []).includes(stageId));
  const crosswalkRefs = definition.af.map((findingId) => {
    const finding = crosswalkById.get(findingId);
    return registryCrosswalkMapping(finding);
  });
  return topicProofContract({
    id: definition.id, industryCode: "RBL", title: definition.title, stageRefs,
    actionRefs: [...coreActions.map((action) => action.id), ...definition.actions],
    crosswalkRefs, sourceRefs: definition.sources, researchState: definition.research,
  });
});

const rblProfileScopeTopic = topicProofContract({
  id: "RBL.TOP.010",
  industryCode: "RBL",
  title: "Residential building profile scope and end-to-end deliverable",
  stageRefs: [industryMap.get("RBL").workflow.specialistStageRef],
  actionRefs: industryMap.get("RBL").actions.map((action) => action.id),
  crosswalkRefs: [],
  sourceRefs: [],
  researchState: "research-needed-for-full-residential-scope",
});

const profileActions = new Map(allIndustryLinks.map((profile) => [profile.code, profile.actions]));
const profileSettings = new Map(allIndustryLinks.map((profile) => [profile.code, profile.settings]));
const allSettings = [...settingsProfiles];
const allEvidence = [...evidenceProfiles];
const familyStageCatalog = familyStages.map((template) => ({
  ...template,
  actionRefs: [`FAM.${template.familyId.toUpperCase()}.ACT.001`, `FAM.${template.familyId.toUpperCase()}.ACT.002`],
  controlRefs: [`FAM.${template.familyId.toUpperCase()}.ACT.001`, `FAM.${template.familyId.toUpperCase()}.ACT.002`],
}));

// Later the generic family stage's profile-specific action lists are resolved by family member at render time.
const catalogStageRecords = [
  ...coreStages,
  ...familyStageCatalog,
  ...rblStages,
  ...profileStageRecords,
];
const stageBrowserProofRequirement = {
  enumerateEveryRelevantVisibleChangedControl: true,
  controlKinds: ["button", "input", "toggle", "menu", "navigation", "other-visible-interaction"],
  evidenceFields: ["stableControlId", "action", "expectedObservableResult", "observedResult", "passFail", "evidenceRef"],
  resultingStateAndSaveReopenWhenRelevant: true,
  desktopAndTabletBeforeAfterSnapshotsWithSHA256: true,
};
for (const stage of catalogStageRecords) {
  stage.browserControlInventory = plannedBrowserControlInventory(stage.actionRefs);
  stage.browserProofRequirement = { ...stageBrowserProofRequirement, controlKinds: [...stageBrowserProofRequirement.controlKinds], evidenceFields: [...stageBrowserProofRequirement.evidenceFields] };
}

const workflowRegistry = {
  schema: "xray-industry-workflows/v1",
  createdAt: reviewedAt,
  contractRef: "planning/industry-work/registry-contract-v1.md",
  status: "planning-registry-not-application-implementation",
  invariants: {
    existingAZIdsAreUnchanged: true,
    existingAZCheckedStatesMustRemainUnchanged: true,
    legacyIndustryIdsAreAliasesOnly: true,
    orderIsNotIdentity: true,
    exactIDLookupPrecedesAliasAndText: true,
    sourceDocumentFilenameIsNeverProjectOwnership: true,
    noCustomerDocumentsOrSampleProjectsIncluded: true,
    displayEstimatesNeverDriveMeasuredTakeoff: true,
    constructionProgressSeparateFromProductCapability: true,
    accountStateClaim: "verified-user-scope-required; absent that, local-device-only; no multi-user isolation claim",
  },
  aZCategories: categories.map(({ id, title }) => ({ id, title })),
  sourceIndustryProfileCount: industries.length,
  permanentCodebook: codebook.map(([legacyAlias, code, familyId, compatibilityAliases = []]) => ({ legacyAlias, compatibilityAliases: [...compatibilityAliases], code, familyId })),
  extensions: xrayExtensions,
  families: Object.entries(familyTemplates).map(([id, family]) => ({
    id, title: family.title, focus: family.focus,
    templateRef: `FAM.${id.toUpperCase()}.WF.001`,
    stageRefs: family.stages.map((_, index) => `FAM.${id.toUpperCase()}.STG.${String(index + 1).padStart(3, "0")}`),
    specialistToolRef: `FAM.${id.toUpperCase()}.TOOL.001`,
    researchState: "family-template-only; each profile still requires its own specialist map",
  })),
  sharedTemplates: [{ id: "CORE.WF.001", stageRefs: coreStages.map((stage) => stage.id), purpose: "Lifecycle shell from project scope/source register through review, handover and operations." }],
  officialReferences: officialSources,
  tools: [...coreTools, ...familyTools, ...rblTools],
  settings: allSettings,
  actions: allActions,
  evidenceRequirements: allEvidence,
  stages: catalogStageRecords,
  industries: allIndustryLinks,
  topics: [...rblTopics, rblProfileScopeTopic, ...genericIndustryTopics],
  proofContract: {
    topicMustHaveExactAZLinks: true,
    deepResearchRecordRequired: true,
    browserEveryChangedControl: true,
    resultingStateCheckRequired: true,
    saveReopenRequiredWhenRelevant: true,
    projectIndustryIsolationScenarioRequired: true,
    responsiveLayoutRegressionRequired: true,
    zeroBrowserConsoleErrorsRequired: true,
    savedSnapshotAndSHA256Required: true,
    commitRequiredBeforeAZCheck: true,
    postCommitProofRequired: true,
    aZStatusesAreNotMutatedByPlanningOrMapping: true,
  },
};

export const industryWorkflowRegistry = workflowRegistry;
export const validAZRequirementIds = requirementIds;
export const validAZCategoryIds = new Set(categories.map((category) => category.id));
export const validCrosswalkIds = new Set(auditCrosswalk.map((finding) => finding.id));
export const officialRBLReferences = officialSources;

function hasCycle(nodes, edges) {
  const adjacency = new Map(nodes.map((node) => [node, []]));
  for (const [from, to] of edges) {
    if (!adjacency.has(from) || !adjacency.has(to)) return true;
    adjacency.get(from).push(to);
  }
  const visiting = new Set();
  const visited = new Set();
  const visit = (node) => {
    if (visiting.has(node)) return true;
    if (visited.has(node)) return false;
    visiting.add(node);
    for (const next of adjacency.get(node)) if (visit(next)) return true;
    visiting.delete(node);
    visited.add(node);
    return false;
  };
  return nodes.some(visit);
}

export function validateWorkflowRegistry(registry = workflowRegistry) {
  const errors = [];
  const unique = (values, label) => {
    const seen = new Set();
    for (const value of values) {
      if (seen.has(value)) errors.push(`Duplicate ${label}: ${value}`);
      seen.add(value);
    }
  };
  const codebookCodes = registry.permanentCodebook.map((entry) => entry.code);
  const legacyAliases = registry.permanentCodebook.flatMap((entry) => [entry.legacyAlias, ...(entry.compatibilityAliases ?? [])]);
  unique(codebookCodes, "permanent industry code");
  unique(legacyAliases, "legacy industry alias");
  unique(registry.industries.map((profile) => profile.code), "industry profile code");
  unique(registry.stages.map((stage) => stage.id), "stage ID");
  unique(registry.actions.map((action) => action.id), "action ID");
  unique(registry.settings.map((setting) => setting.id), "setting ID");
  unique(registry.evidenceRequirements.map((evidence) => evidence.id), "evidence ID");
  unique(registry.tools.map((tool) => tool.id), "tool ID");
  unique(registry.topics.map((topic) => topic.id), "topic ID");

  const expectedCount = industries.length;
  if (registry.industries.length !== expectedCount) errors.push(`Expected ${expectedCount} industry profiles, found ${registry.industries.length}`);
  if (registry.permanentCodebook.length !== expectedCount) errors.push(`Expected ${expectedCount} explicit mnemonic codebook entries`);
  const residentialCompatibility = registry.industries.find((profile) => profile.code === "RBL" && profile.legacyAlias === "IND-39");
  if (!residentialCompatibility || !["IND-69", "BGC", "Builders and general contractors"].every((alias) => residentialCompatibility.compatibilityAliases.includes(alias))) {
    errors.push("Missing Residential Building IND-39 mapping or legacy IND-69/BGC compatibility aliases");
  }
  unique(registry.extensions.map((extension) => extension.id), "X-Ray extension ID");
  const extensionAliases = registry.extensions.flatMap((extension) => [extension.id, extension.legacyAlias].filter(Boolean));
  unique(extensionAliases, "X-Ray extension ID or alias");
  const extensionIds = new Set(registry.extensions.map((extension) => extension.id));
  const stageIds = new Set(registry.stages.map((stage) => stage.id));
  const actionIds = new Set(registry.actions.map((action) => action.id));
  const settingIds = new Set(registry.settings.map((setting) => setting.id));
  const evidenceIds = new Set(registry.evidenceRequirements.map((evidence) => evidence.id));
  const toolIds = new Set(registry.tools.map((tool) => tool.id));
  const profileCodes = new Set(registry.industries.map((profile) => profile.code));
  const topicIds = new Set(registry.topics.map((topic) => topic.id));
  const categoryIds = new Set(registry.aZCategories.map((category) => category.id));

  for (const profile of registry.industries) {
    if (!familyIds.has(profile.familyId)) errors.push(`${profile.code} references unknown family ${profile.familyId}`);
    if (profile.azCategoryRefs.some((id) => !categoryIds.has(id))) errors.push(`${profile.code} references unknown A–Z category`);
    for (const ref of profile.workflow.stageRefs) if (!stageIds.has(ref)) errors.push(`${profile.code} references unknown stage ${ref}`);
    for (const ref of profile.workflow.actionRefs) if (!actionIds.has(ref)) errors.push(`${profile.code} references unknown action ${ref}`);
    for (const ref of profile.workflow.settingRefs) if (!settingIds.has(ref)) errors.push(`${profile.code} references unknown setting ${ref}`);
    for (const ref of profile.workflow.evidenceRefs) if (!evidenceIds.has(ref)) errors.push(`${profile.code} references unknown evidence ${ref}`);
    for (const ref of profile.workflow.toolRefs) if (!toolIds.has(ref)) errors.push(`${profile.code} references unknown tool ${ref}`);
    if (!profileCodes.has(profile.crossIndustryLinks[0]?.targetIndustryCode) && profile.crossIndustryLinks.length) errors.push(`${profile.code} has invalid cross-industry link`);
    for (const link of profile.crossIndustryLinks) if (!profileCodes.has(link.targetIndustryCode)) errors.push(`${profile.code} cross-links to unknown industry ${link.targetIndustryCode}`);
    for (const ref of profile.topicProofRefs) if (!topicIds.has(ref)) errors.push(`${profile.code} references unknown proof topic ${ref}`);
    const graphNodes = new Set(profile.workflow.stageRefs);
    const graphEdges = profile.workflow.edges;
    for (const [from, to] of graphEdges) {
      if (!graphNodes.has(from) || !graphNodes.has(to)) errors.push(`${profile.code} edge is outside workflow: ${from} -> ${to}`);
    }
    if (hasCycle([...graphNodes], graphEdges)) errors.push(`${profile.code} workflow graph contains a cycle`);
    const reachable = new Set();
    const outgoing = new Map([...graphNodes].map((id) => [id, []]));
    for (const [from, to] of graphEdges) outgoing.get(from)?.push(to);
    const walk = (id) => { if (reachable.has(id)) return; reachable.add(id); for (const next of outgoing.get(id) ?? []) walk(next); };
    walk("CORE.STG.001");
    if (profile.workflow.stageRefs.some((id) => !reachable.has(id))) errors.push(`${profile.code} contains an unreachable stage`);
  }

  for (const stage of registry.stages) {
    for (const ref of stage.aZCategoryRefs) if (!categoryIds.has(ref)) errors.push(`${stage.id} references unknown A–Z category ${ref}`);
    for (const ref of [...stage.directRequirementRefs, ...stage.relatedRequirementRefs]) if (!requirementIds.has(ref)) errors.push(`${stage.id} references unknown A–Z requirement ${ref}`);
    for (const ref of [...stage.directExtensionRefs, ...stage.relatedExtensionRefs]) if (!extensionIds.has(ref)) errors.push(`${stage.id} references unknown X-Ray extension ${ref}`);
    for (const ref of stage.dependsOnRefs ?? []) if (!stageIds.has(ref)) errors.push(`${stage.id} depends on unknown stage ${ref}`);
    for (const finding of stage.crosswalkFindings) {
      if (!crosswalkById.has(finding.findingId)) errors.push(`${stage.id} references unknown crosswalk ${finding.findingId}`);
      for (const id of [...finding.directRequirements, ...finding.relatedRequirements]) if (!requirementIds.has(id)) errors.push(`${stage.id} crosswalk has unknown A–Z ID ${id}`);
      for (const id of [...finding.directExtensions, ...finding.relatedExtensions]) if (!extensionIds.has(id)) errors.push(`${stage.id} crosswalk has unknown extension ID ${id}`);
      if (finding.directRequirements.some((id) => finding.relatedRequirements.includes(id))) errors.push(`${stage.id} crosswalk classifies an A–Z row as both direct and related`);
    }
    for (const ref of stage.sourceRefs ?? []) if (!registry.officialReferences.some((source) => source.id === ref)) errors.push(`${stage.id} references unknown source ${ref}`);
    for (const ref of stage.evidenceRefs) if (!evidenceIds.has(ref)) errors.push(`${stage.id} references unknown evidence ${ref}`);
    for (const ref of stage.settingRefs) if (!settingIds.has(ref)) errors.push(`${stage.id} references unknown setting ${ref}`);
    for (const ref of stage.toolRefs) if (!toolIds.has(ref)) errors.push(`${stage.id} references unknown tool ${ref}`);
    for (const ref of stage.actionRefs) if (!actionIds.has(ref)) errors.push(`${stage.id} references unknown action ${ref}`);
    const industryTopicOwners = registry.topics.filter((topic) => topic.stageRefs.includes(stage.id) && (!stage.industryCode || topic.industryCode === stage.industryCode));
    if (!industryTopicOwners.length) errors.push(`${stage.id} has no industry-scoped topic owner`);
    const inventory = stage.browserControlInventory ?? [];
  if (inventory.length !== stage.actionRefs.length) errors.push(`${stage.id} browser control inventory does not cover every planned action`);
    if (!stage.browserProofRequirement?.enumerateEveryRelevantVisibleChangedControl || !stage.browserProofRequirement?.resultingStateAndSaveReopenWhenRelevant || !stage.browserProofRequirement?.desktopAndTabletBeforeAfterSnapshotsWithSHA256) errors.push(`${stage.id} is missing a stage-level browser proof requirement`);
    for (const control of inventory) {
      const action = registry.actions.find((item) => item.id === control.actionId);
      if (!action) errors.push(`${stage.id} browser inventory references unknown action ${control.actionId}`);
      if (control.stableControlId !== `${control.actionId}.CTRL`) errors.push(`${stage.id} has unstable browser control ID ${control.stableControlId}`);
      if (!control.action || !control.expectedObservableResult) errors.push(`${stage.id} browser control ${control.stableControlId} lacks an action or expected observable result`);
    }
  }

  for (const topic of registry.topics) {
    const profile = registry.industries.find((item) => item.code === topic.industryCode);
    if (!profile) errors.push(`${topic.id} references unknown industry ${topic.industryCode}`);
    for (const ref of topic.stageRefs) if (!stageIds.has(ref)) errors.push(`${topic.id} references unknown stage ${ref}`);
    for (const ref of topic.actionRefs) if (!actionIds.has(ref)) errors.push(`${topic.id} references unknown action ${ref}`);
    for (const crosswalk of topic.exactAZLinks) {
      if (!crosswalkById.has(crosswalk.findingId)) errors.push(`${topic.id} references unknown crosswalk ${crosswalk.findingId}`);
      for (const id of [...crosswalk.directRequirements, ...crosswalk.relatedRequirements]) if (!requirementIds.has(id)) errors.push(`${topic.id} has unknown A–Z link ${id}`);
      for (const id of [...crosswalk.directExtensions, ...crosswalk.relatedExtensions]) if (!extensionIds.has(id)) errors.push(`${topic.id} has unknown extension link ${id}`);
      if (crosswalk.directRequirements.some((id) => crosswalk.relatedRequirements.includes(id))) errors.push(`${topic.id} classifies an A–Z row as both direct and related`);
      for (const id of [...crosswalk.sourceFinding.directRequirements, ...crosswalk.sourceFinding.relatedRequirements]) if (!requirementIds.has(id)) errors.push(`${topic.id} source crosswalk has unknown A–Z link ${id}`);
      for (const id of [...crosswalk.sourceFinding.directExtensions, ...crosswalk.sourceFinding.relatedExtensions]) if (!extensionIds.has(id)) errors.push(`${topic.id} source crosswalk has unknown extension ID ${id}`);
      if (crosswalk.mappingCorrection?.checkedStatusMutation !== undefined && crosswalk.mappingCorrection.checkedStatusMutation !== false) errors.push(`${topic.id} crosswalk correction claims to mutate checked state`);
      if (crosswalk.mappingCorrection?.sourceFindingPreserved !== undefined && crosswalk.mappingCorrection.sourceFindingPreserved !== true) errors.push(`${topic.id} crosswalk correction does not preserve the complete source finding`);
    }
    for (const ref of topic.deepResearch.sourceRefs) if (!registry.officialReferences.some((source) => source.id === ref)) errors.push(`${topic.id} references unknown source ${ref}`);
    const artifacts = topic.requiredArtifacts;
    if (!artifacts.browserCheckEveryChangedControl || !artifacts.enumerateEveryVisibleChangedButtonInputToggleMenuAndNavigationControl || !artifacts.verifySaveAndReopenWhenStateChanges || !artifacts.syntheticProjectIndustryIsolation || !artifacts.responsiveLayoutRegression || !artifacts.snapshotPathAndSHA256 || !artifacts.commitCheckpoint || !artifacts.commitMustExistBeforeAZCheckoff || !artifacts.postCommitReverification || !artifacts.postCommitBrowserProofRequired) errors.push(`${topic.id} is missing a required topic proof gate`);
    if (!artifacts.desktopTabletBeforeAfterSnapshots?.desktop?.before || !artifacts.desktopTabletBeforeAfterSnapshots?.desktop?.after || !artifacts.desktopTabletBeforeAfterSnapshots?.tablet?.before || !artifacts.desktopTabletBeforeAfterSnapshots?.tablet?.after) errors.push(`${topic.id} does not require before/after layout snapshots at both viewports`);
    const requiredVisualViewports = artifacts.desktopTabletBeforeAfterVisualSnapshots;
    for (const viewport of ["desktop", "tablet"]) {
      if (!requiredVisualViewports?.[viewport]?.before || !requiredVisualViewports?.[viewport]?.after || !requiredVisualViewports?.[viewport]?.pathAndSHA256Required || !requiredVisualViewports?.[viewport]?.viewportDimensionsRequired) errors.push(`${topic.id} does not require hash-locked before/after visual snapshots for ${viewport}`);
    }
    if (requiredVisualViewports?.compareBeforeAndAfterForUnintendedLayoutChanges !== true) errors.push(`${topic.id} does not require visual comparison for unwanted layout changes`);
    const interactions = artifacts.interactionCoverage;
    if (interactions?.everyVisibleActionableControl !== true || interactions?.actionAndIndependentStateAssertionPerControl !== true || interactions?.nativePointerOrTouchInteractionRequired !== true || interactions?.programmaticDomClickCannotSubstituteForUserAction !== true || interactions?.disabledStateAndEnablementTransitionWhenApplicable !== true || JSON.stringify(interactions?.requiredViewports) !== JSON.stringify(["desktop", "tablet"])) errors.push(`${topic.id} is missing full desktop/tablet interaction coverage`);
    for (const field of requiredDeepResearchCitationFields) if (!topic.deepResearch.requiredCitationFields?.includes(field)) errors.push(`${topic.id} deep research is missing required citation field ${field}`);
    if (topic.deepResearch.primarySourcesRequiredForLegalClaims !== true || topic.deepResearch.claimLevelCitationsRequired !== true || topic.deepResearch.sourceClaimsMustRemainWithinSourceScope !== true) errors.push(`${topic.id} deep research is missing source-quality and claim-level citation rules`);
    if (topic.id === "RBL.TOP.004") {
      const citations = topic.deepResearch.claimCitations ?? [];
      if (citations.length < 7) errors.push(`${topic.id} is missing claim-level research citations for the implemented legal and source-limit claims`);
      const uniqueClaims = new Set();
      for (const [citationIndex, citation] of citations.entries()) {
        const citationField = `${topic.id}.deepResearch.claimCitations[${citationIndex}]`;
        for (const field of requiredDeepResearchCitationFields) {
          if (typeof citation[field] !== "string" || !citation[field].trim()) errors.push(`${citationField} is missing ${field}`);
        }
        const citedSource = registry.officialReferences.find((source) => source.id === citation.sourceRef);
        if (!citedSource) errors.push(`${citationField} references unknown official source ${citation.sourceRef}`);
        else if (citation.officialUrlOrLocalDocumentId !== citedSource.url) errors.push(`${citationField} URL does not match its registered official source ${citation.sourceRef}`);
        if (!topic.deepResearch.sourceRefs.includes(citation.sourceRef)) errors.push(`${citationField} source is not listed in topic deepResearch.sourceRefs`);
        if (uniqueClaims.has(citation.claimOrRequirement)) errors.push(`${citationField} duplicates another claim citation`);
        uniqueClaims.add(citation.claimOrRequirement);
      }
    }
    const inventory = topic.browserControlInventory ?? [];
    if (inventory.length !== topic.actionRefs.length) errors.push(`${topic.id} browser control inventory does not cover every planned action`);
    for (const control of inventory) {
      if (!actionIds.has(control.actionId)) errors.push(`${topic.id} browser inventory references unknown action ${control.actionId}`);
      if (control.stableControlId !== `${control.actionId}.CTRL`) errors.push(`${topic.id} has unstable browser control ID ${control.stableControlId}`);
      if (!control.action || !control.expectedObservableResult || control.selector !== `[data-topic-control-id="${control.stableControlId}"]`) errors.push(`${topic.id} browser control ${control.stableControlId} lacks an action, expected observable result, or exact stable-ID selector`);
    }
    const additionalControls = topic.additionalBrowserControlInventory ?? [];
    const conditionalControls = topic.conditionalBrowserControlInventory ?? [];
    const allControlIds = [...inventory, ...additionalControls, ...conditionalControls].map((control) => control.stableControlId);
    if (new Set(allControlIds).size !== allControlIds.length) errors.push(`${topic.id} has duplicate stable browser control IDs`);
    for (const control of [...additionalControls, ...conditionalControls]) {
      if (!/^[A-Z][A-Z0-9-]*(?:\.[A-Z0-9-]+){2,}$/.test(control.stableControlId ?? "")) errors.push(`${topic.id} has invalid additional browser control ID ${control.stableControlId}`);
      if (!new Set(["button", "input", "select", "link"]).has(control.controlKind)) errors.push(`${topic.id} has unsupported additional browser control kind ${control.controlKind}`);
      if (!control.action || !control.visibleLabel || !control.expectedObservableResult || control.selector !== topicControlSelector(control)) errors.push(`${topic.id} has an incomplete additional browser control record or mismatched current-UI selector ${control.stableControlId}`);
    }
    for (const control of conditionalControls) {
      if (!control.visibilityCondition?.trim() || !control.surface || !control.scenarioId) errors.push(`${topic.id} has an incomplete conditional control scenario ${control.stableControlId}`);
      if ((artifacts.conditionalSurfaceScenarios ?? []).filter((scenario) => scenario.id === control.scenarioId && scenario.surface === control.surface && scenario.controlIds?.includes(control.stableControlId)).length !== 1) errors.push(`${topic.id} conditional control ${control.stableControlId} lacks one exact error-state scenario`);
    }
    for (const scenario of artifacts.conditionalSurfaceScenarios ?? []) {
      if (!scenario.syntheticDataOnly || !scenario.operatingSystemDownloadMustBePrevented || !scenario.userLikeInteractionAtEachViewport || !scenario.independentExportContentAssertion || scenario.downloadCaptureMethod !== "controlled-browser-download-handler" || JSON.stringify(scenario.requiredViewports) !== JSON.stringify(["desktop", "tablet"]) || scenario.controlIds?.some((id) => !conditionalControls.some((control) => control.stableControlId === id))) errors.push(`${topic.id} conditional surface scenario ${scenario.id} is not isolated or does not map to conditional controls`);
    }
    if (topic.topicEvidenceState !== "pending" || topic.aZCheckAllowed !== false) errors.push(`${topic.id} incorrectly claims topic proof or permits an A–Z check`);
  }

  for (const action of registry.actions) {
    if (action.mutates && (!action.mutationGuard || !["expectedUserScope", "expectedProjectId", "expectedIndustryCode", "expectedStageId", "expectedProjectRevision"].every((key) => action.mutationGuard.includes(key)))) {
      errors.push(`${action.id} mutation is missing project/industry/user/stage/revision scope guards`);
    }
  }
  for (const setting of registry.settings) {
    if (!(["project", "user-device-view"].includes(setting.scope))) errors.push(`${setting.id} has invalid setting scope`);
    if (setting.scope === "project" && setting.persistence !== "project-record") errors.push(`${setting.id} project setting has non-project persistence`);
    if (setting.scope === "user-device-view" && setting.persistence !== "user-device-view") errors.push(`${setting.id} view preference leaks into project scope`);
  }

  return errors;
}

export function searchWorkflowRegistry(query, { industryCode = null, includeDrafts = true } = {}) {
  const term = String(query ?? "").trim();
  const normalized = term.toLocaleLowerCase();
  const scopedProfiles = industryCode ? [industryMap.get(industryCode)].filter(Boolean) : allIndustryLinks;
  const scope = industryCode ? { kind: "industry", industryCode, visibleLabel: industryMap.get(industryCode)?.name ?? "Unknown industry" } : { kind: "all-industries", visibleLabel: "All industries" };
  const results = [];
  const exactProfile = scopedProfiles.find((profile) => profile.code === term.toUpperCase() || profile.legacyAlias.toUpperCase() === term.toUpperCase() || profile.compatibilityAliases.some((alias) => alias.toLocaleLowerCase() === normalized));
  if (exactProfile) {
    results.push({ kind: "industry", id: exactProfile.code, legacyAlias: exactProfile.legacyAlias, compatibilityAliases: [...exactProfile.compatibilityAliases], title: exactProfile.name, scope, profile: exactProfile });
    return results;
  }
  const exactExtension = xrayExtensions.find((extension) => extension.id === term || extension.legacyAlias?.toLocaleLowerCase() === normalized);
  if (exactExtension && (!industryCode || exactExtension.industryCode === industryCode)) {
    results.push({ kind: "extension", id: exactExtension.id, legacyAlias: exactExtension.legacyAlias, title: exactExtension.title, industryCode: exactExtension.industryCode, scope, item: exactExtension });
    return results;
  }
  for (const profile of scopedProfiles) {
    if (!includeDrafts && profile.workflowCompleteness !== "structured-starter-not-complete") continue;
    const stageRefs = new Set([...profile.workflow.stageRefs, profile.workflow.specialistStageRef].filter(Boolean));
    const profileItems = [
      profile.layout,
      ...profile.actions,
      ...profile.settings,
      ...[...stageRefs].map((id) => catalogStageRecords.find((stage) => stage.id === id)).filter(Boolean),
      ...profile.crossIndustryLinks,
    ];
    const exact = profileItems.find((item) => item.id === term || item.targetIndustryCode === term);
    if (exact) {
      results.push({ kind: "registry-item", id: exact.id ?? exact.targetIndustryCode, title: exact.title ?? exact.label ?? exact.reason, industryCode: profile.code, scope, item: exact });
      continue;
    }
    const haystack = [profile.name, profile.code, profile.legacyAlias, ...profile.aliases, profile.sourceProfile.scenario, profile.sourceProfile.inputs, profile.sourceProfile.outputs].join(" ").toLocaleLowerCase();
    const itemMatch = profileItems.find((item) => [item.title, item.label, item.description, item.purpose, item.reason].filter(Boolean).join(" ").toLocaleLowerCase().includes(normalized));
    if (haystack.includes(normalized) || itemMatch) {
      results.push({ kind: itemMatch ? "registry-item" : "industry", id: itemMatch?.id ?? profile.code, title: itemMatch?.title ?? itemMatch?.label ?? profile.name, industryCode: profile.code, scope, item: itemMatch ?? profile });
    }
  }
  return results;
}

const validationErrors = validateWorkflowRegistry(workflowRegistry);
if (validationErrors.length) throw new Error(`Invalid industry workflow registry:\n- ${validationErrors.join("\n- ")}`);
