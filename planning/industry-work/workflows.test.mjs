import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { auditCrosswalk } from "../professional-coverage/audit-crosswalk.mjs";
import { industries } from "../professional-coverage/industries.mjs";
import {
  industryWorkflowRegistry as registry,
  searchWorkflowRegistry,
  validateWorkflowRegistry,
  validAZCategoryIds,
  validAZRequirementIds,
} from "./workflows.mjs";

const rbl = registry.industries.find((profile) => profile.code === "RBL");
const stageById = new Map(registry.stages.map((stage) => [stage.id, stage]));
const topicById = new Map(registry.topics.map((topic) => [topic.id, topic]));
const actionById = new Map(registry.actions.map((action) => [action.id, action]));
const sourceCrosswalkById = new Map(auditCrosswalk.map((finding) => [finding.id, finding]));

test("registry validates without mutating A–Z status or checked-state data", () => {
  assert.deepEqual(validateWorkflowRegistry(), []);
  assert.equal(registry.status, "planning-registry-not-application-implementation");
  assert.equal(registry.invariants.existingAZCheckedStatesMustRemainUnchanged, true);
  assert.equal(registry.invariants.aZStatusesAreNotMutatedByPlanningOrMapping, undefined);
  assert.equal(registry.proofContract.aZStatusesAreNotMutatedByPlanningOrMapping, true);
  assert.equal(registry.permanentCodebook.length, industries.length);
  assert.equal(registry.industries.length, industries.length);
  assert.equal(registry.sourceIndustryProfileCount, industries.length);
  assert.ok(registry.industries.every((profile) => !Object.hasOwn(profile, "checked")));
});

test("all 68 profiles have unique permanent mnemonic codes and legacy aliases", () => {
  const codes = registry.permanentCodebook.map((entry) => entry.code);
  const aliases = registry.permanentCodebook.map((entry) => entry.legacyAlias);
  assert.equal(new Set(codes).size, 68);
  assert.equal(new Set(aliases).size, 68);
  assert.ok(codes.every((code) => /^[A-Z]{3}$/.test(code)));
  assert.ok(codes.every((code) => !/^IND-/.test(code)));
  assert.deepEqual(
    registry.industries.map(({ legacyAlias, name, categories }) => [legacyAlias, name, categories]),
    industries.map(({ id, name, categories }) => [id, name, categories]),
  );
  for (const profile of registry.industries) {
    assert.ok(profile.azCategoryRefs.length > 0, `${profile.code} has no A–Z category links`);
    assert.ok(profile.azCategoryRefs.every((id) => validAZCategoryIds.has(id)), `${profile.code} has an invalid A–Z category`);
    assert.ok(profile.workflow.stageRefs.length >= 8, `${profile.code} needs the shared lifecycle plus specialist stage`);
    assert.ok(profile.workflow.actionRefs.length >= 4, `${profile.code} needs a profile-specific action set`);
    assert.ok(profile.layout.profileFocus);
    assert.ok(profile.layout.leftRailFocus);
    assert.ok(profile.layout.rightRailFocus);
    assert.ok(profile.layout.visualization);
    assert.ok(profile.settings.length >= 3);
    assert.ok(profile.crossIndustryLinks.every((link) => registry.industries.some((item) => item.code === link.targetIndustryCode)));
  }
});

test("RBL.TOP.004 inventory covers every visible control on the underground-services topic", () => {
  const topic = topicById.get("RBL.TOP.004");
  const controls = [...topic.browserControlInventory, ...topic.additionalBrowserControlInventory];
  const controlsById = new Map(controls.map((control) => [control.stableControlId, control]));
  assert.equal(controls.length, 51);
  assert.equal(new Set(controls.map((control) => control.stableControlId)).size, controls.length);
  assert.deepEqual(
    Object.fromEntries(["button-or-menu-action", "button", "select", "input", "link"].map((kind) => [kind, controls.filter((control) => control.controlKind === kind).length])),
    { "button-or-menu-action": 5, button: 1, select: 8, input: 16, link: 21 },
  );
  assert.ok(controls.some((control) => control.stableControlId === "CORE.ACT.001.CTRL"));
  assert.ok(controls.some((control) => control.stableControlId === "CORE.ACT.002.CTRL"));
  assert.match(actionById.get("CORE.ACT.001").expectedObservableResult, /revision ID and full SHA-256/i);
  assert.match(actionById.get("CORE.ACT.002").expectedObservableResult, /opens the new saved record/i);
  assert.match(actionById.get("RBL.ACT.010").expectedObservableResult, /exact source reference, saved review state and evidence gaps/i);
  for (const id of [
    "RBL.TOP.004.SERVICE.SOURCE.VALID.UNTIL",
    "RBL.TOP.004.SERVICE.LOCATION.DEPTH.NOTE",
    "RBL.TOP.004.SERVICE.SHARED.WITH",
    "RBL.TOP.004.SERVICE.SHARED.DATE",
    "RBL.TOP.004.SERVICE.CONTROLLER.CONSIDERATION",
    "RBL.TOP.004.SERVICE.RECEIVING.PCBU.CONSIDERATION",
    "RBL.TOP.004.SERVICE.CONSIDERATION.NOTE",
    "RBL.TOP.004.FIELD.FIELD-METHOD",
    "RBL.TOP.004.SERVICE.WORK.CONDITIONS",
    "RBL.TOP.004.REF.PLUMBING-CODES",
    "RBL.TOP.004.REF.BYDA-COVERAGE",
  ]) assert.ok(controls.some((control) => control.stableControlId === id), `${id} is in the declared browser inventory`);
  assert.equal(controlsById.get("RBL.TOP.004.WORKSHEET.TOGGLE").selector, 'summary[data-topic-control-id="RBL.TOP.004.WORKSHEET.TOGGLE"]');
  assert.equal(controlsById.get("RBL.TOP.004.FIELD.SERVICE-TYPE").selector, 'select[data-topic-control-id="RBL.TOP.004.FIELD.SERVICE-TYPE"]');
  assert.equal(controlsById.get("RBL.TOP.004.SERVICE.CONTROLLER.CONSIDERATION").selector, 'input[data-topic-control-id="RBL.TOP.004.SERVICE.CONTROLLER.CONSIDERATION"]');
  assert.equal(controlsById.get("RBL.TOP.004.SERVICE.RECEIVING.PCBU.CONSIDERATION").selector, 'input[data-topic-control-id="RBL.TOP.004.SERVICE.RECEIVING.PCBU.CONSIDERATION"]');
  assert.equal(controlsById.get("RBL.TOP.004.REF.WHS").selector, 'a[data-topic-control-id="RBL.TOP.004.REF.WHS"]');
  assert.equal(controlsById.get("RBL.TOP.004.REF.WHS-ACT").selector, 'a[data-topic-control-id="RBL.TOP.004.REF.WHS-ACT"]');
  assert.equal(controlsById.get("RBL.TOP.004.REF.AZ.H.01").selector, 'a[data-topic-control-id="RBL.TOP.004.REF.AZ.H.01"]');
  const linkedRequirements = new Set(topic.exactAZLinks.flatMap((link) => [
    ...(link.directRequirements ?? []), ...(link.relatedRequirements ?? []),
  ]));
  assert.deepEqual([...linkedRequirements].sort(), ["H-01", "H-02", "H-06", "H-08", "N-01", "N-08", "N-10", "N-12", "Y-05", "Y-10"]);
  for (const requirementId of linkedRequirements) {
    const control = controlsById.get(`RBL.TOP.004.REF.AZ.${requirementId.replace("-", ".")}`);
    assert.ok(control, `${requirementId} has a topic-level quick link`);
    assert.equal(control.href, `/industry-coverage/index.html#requirement-${requirementId}`);
  }
  assert.equal(controlsById.get("RBL.TOP.004.SERVICE.CONTROLLER.CONSIDERATION").visibleLabel, "How did the person with management or control have regard to this information?");
  assert.equal(controlsById.get("RBL.TOP.004.SERVICE.RECEIVING.PCBU.CONSIDERATION").visibleLabel, "How did the receiving PCBU have regard to this information?");
  assert.equal(controlsById.get("RBL.TOP.004.FIELD.SWMS-SOURCE-DOCUMENT").visibleLabel, "Project source reported as SWMS");
  assert.ok(controls.every((control) => control.selector.includes(`[data-topic-control-id="${control.stableControlId}"]`)));
  assert.equal(topic.requiredArtifacts.browserCheckEveryChangedControl, true);
  assert.equal(topic.requiredArtifacts.verifyUnrelatedPersistentStateUnchanged, true);
  assert.equal(topic.aZCheckAllowed, false);
  assert.equal(controlsById.has("CORE.ACT.003.CTRL"), false, "error-only recovery control stays out of the normal workbench inventory");
  assert.deepEqual(topic.conditionalBrowserControlInventory.map(({ stableControlId, selector, visibleLabel, surface, scenarioId }) => ({ stableControlId, selector, visibleLabel, surface, scenarioId })), [{
    stableControlId: "CORE.ACT.003.CTRL",
    selector: 'button[data-topic-control-id="CORE.ACT.003.CTRL"]',
    visibleLabel: "Download unsaved inputs",
    surface: "IndustryDraftHost.error-recovery",
    scenarioId: "RBL.TOP.004.ERR.001",
  }]);
  assert.deepEqual(topic.requiredArtifacts.conditionalSurfaceScenarios, [{
    id: "RBL.TOP.004.ERR.001",
    surface: "IndustryDraftHost.error-recovery",
    controlIds: ["CORE.ACT.003.CTRL"],
    trigger: "Visible only when IndustryDraftHost shows a save/lock error and unsaved draft values are available.",
    syntheticDataOnly: true,
    operatingSystemDownloadMustBePrevented: true,
    requiredViewports: ["desktop", "tablet"],
    userLikeInteractionAtEachViewport: true,
    independentExportContentAssertion: true,
    downloadCaptureMethod: "controlled-browser-download-handler",
  }]);
});

test("RBL.TOP.002 survey intake inventories every changed control and stays outside A–Z checkoff", () => {
  const topic = topicById.get("RBL.TOP.002");
  assert.ok(topic);
  const controls = [...topic.browserControlInventory, ...topic.additionalBrowserControlInventory];
  const ids = new Set(controls.map(control => control.stableControlId));
  for (const id of [
    "RBL.TOP.002.SURVEY.TOGGLE",
    "RBL.TOP.002.FIELD.SURVEY-TYPE",
    "RBL.TOP.002.FIELD.SOURCE-DOCUMENT",
    "RBL.TOP.002.SURVEY.LOT.REFERENCE",
    "RBL.TOP.002.SURVEY.SURVEYOR.COMPANY",
    "RBL.TOP.002.SURVEY.DATE",
    "RBL.TOP.002.SURVEY.REVISION",
    "RBL.TOP.002.SURVEY.SOURCE.REFERENCE",
    "RBL.TOP.002.SURVEY.HORIZONTAL.CRS",
    "RBL.TOP.002.FIELD.HORIZONTAL-UNITS",
    "RBL.TOP.002.SURVEY.VERTICAL.DATUM",
    "RBL.TOP.002.SURVEY.BENCHMARK",
    "RBL.TOP.002.SURVEY.HORIZONTAL.ACCURACY",
    "RBL.TOP.002.SURVEY.VERTICAL.ACCURACY",
    "RBL.TOP.002.SURVEY.COVERAGE",
    "RBL.TOP.002.SURVEY.LIMITATIONS",
    "RBL.TOP.002.SURVEY.RECORD",
    "RBL.TOP.002.REF.ICSM-METADATA",
  ]) assert.ok(ids.has(id), `missing survey control ${id}`);

  assert.equal(new Set(controls.map(control => control.stableControlId)).size, controls.length);
  assert.equal(topic.additionalBrowserControlInventory.find(control => control.stableControlId === "RBL.TOP.002.SURVEY.TOGGLE").selector,
    'summary[data-topic-control-id="RBL.TOP.002.SURVEY.TOGGLE"]');
  const reference = topic.additionalBrowserControlInventory.find(control => control.stableControlId === "RBL.TOP.002.REF.ICSM-METADATA");
  assert.equal(reference.href, "https://www.icsm.gov.au/sites/default/files/Preparing%20metadata%20for%20the%20Australian%20Geospatial%20Reference%20System_v2.pdf");
  assert.equal(topic.deepResearch.claimCitations.length, 1);
  assert.match(topic.deepResearch.claimCitations[0].applicabilityAndLimitations, /does not verify a particular survey/i);
  assert.equal(topic.aZCheckAllowed, false);
  assert.equal(topic.topicEvidenceState, "pending");
});

test("RBL.TOP.004 has complete claim-level citations that resolve to the linked primary sources", () => {
  const topic = topicById.get("RBL.TOP.004");
  const claims = topic.deepResearch.claimCitations;
  assert.equal(claims.length, 7);
  for (const claim of claims) {
    for (const field of ["sourceRef", "claimOrRequirement", "issuingBody", "jurisdiction", "titleAndEdition", "effectiveDateOrInForceVersion", "specificLocator", "officialUrlOrLocalDocumentId", "accessAndLicensingNote", "reviewedDate", "applicabilityAndLimitations"]) {
      assert.ok(claim[field], `${claim.sourceRef} claim has ${field}`);
    }
    const source = registry.officialReferences.find((entry) => entry.id === claim.sourceRef);
    assert.ok(source, `${claim.sourceRef} is in the source register`);
    assert.equal(claim.officialUrlOrLocalDocumentId, source.url, `${claim.sourceRef} claim links to its registered primary source`);
    assert.ok(topic.deepResearch.sourceRefs.includes(claim.sourceRef));
  }
  assert.ok(claims.some((claim) => claim.sourceRef === "RBL.SRC.WHS-ACT" && /274–275/.test(claim.specificLocator)));
  assert.ok(claims.some((claim) => claim.sourceRef === "RBL.SRC.WHS-REGULATION" && /304\(5\)–\(6\)/.test(claim.specificLocator)));
  const undergroundServicesSwms = claims.find((claim) => claim.sourceRef === "RBL.SRC.EXCAVATION");
  assert.match(undergroundServicesSwms.specificLocator, /section 3\.6, PDF page 24 \(footer: Page 24 of 62\)/i);
  assert.match(undergroundServicesSwms.applicabilityAndLimitations, /WHS Act s26A/i);
  const codeReference = [...topic.browserControlInventory, ...topic.additionalBrowserControlInventory].find((control) => control.stableControlId === "RBL.TOP.004.REF.EXCAVATION");
  assert.equal(codeReference.href, "https://www.worksafe.qld.gov.au/__data/assets/pdf_file/0018/72630/excavation-work-cop-2021.pdf#page=24");
  assert.match(codeReference.visibleLabel, /§3\.6 underground services · PDF page 24/i);
  assert.ok(claims.some((claim) => claim.sourceRef === "RBL.SRC.ESO-UNDERGROUND-CABLES" && /electrical-cable-specific only/i.test(claim.applicabilityAndLimitations)));
});

test("all stage dependencies, tools, settings, actions, evidence and A–Z refs resolve", () => {
  const actionIds = new Set(registry.actions.map((action) => action.id));
  const settingIds = new Set(registry.settings.map((setting) => setting.id));
  const toolIds = new Set(registry.tools.map((tool) => tool.id));
  const evidenceIds = new Set(registry.evidenceRequirements.map((evidence) => evidence.id));
  const sourceIds = new Set(registry.officialReferences.map((source) => source.id));
  assert.equal(new Set(registry.stages.map((stage) => stage.id)).size, registry.stages.length);
  for (const stage of registry.stages) {
    assert.ok(stage.actionRefs.every((id) => actionIds.has(id)), stage.id);
    assert.ok(stage.settingRefs.every((id) => settingIds.has(id)), stage.id);
    assert.ok(stage.toolRefs.every((id) => toolIds.has(id)), stage.id);
    assert.ok(stage.evidenceRefs.every((id) => evidenceIds.has(id)), stage.id);
    assert.ok(stage.sourceRefs.every((id) => sourceIds.has(id)), stage.id);
    assert.ok((stage.dependsOnRefs ?? []).every((id) => stageById.has(id)), stage.id);
    assert.ok(stage.aZCategoryRefs.every((id) => validAZCategoryIds.has(id)), stage.id);
    assert.ok([...stage.directRequirementRefs, ...stage.relatedRequirementRefs].every((id) => validAZRequirementIds.has(id)), stage.id);
  }
  for (const profile of registry.industries) {
    assert.ok(profile.workflow.toolRefs.every((id) => toolIds.has(id)), profile.code);
    assert.ok(profile.workflow.stageRefs.every((id) => stageById.has(id)), profile.code);
    assert.ok(profile.workflow.actionRefs.every((id) => actionIds.has(id)), profile.code);
  }
});

test("every stage/topic declares stable browser controls and observable expected outcomes", () => {
  for (const stage of registry.stages) {
    assert.equal(stage.browserControlInventory.length, stage.actionRefs.length, stage.id);
    assert.equal(stage.browserProofRequirement.enumerateEveryRelevantVisibleChangedControl, true);
    assert.ok(stage.browserProofRequirement.controlKinds.includes("other-visible-interaction"));
    assert.equal(stage.browserProofRequirement.resultingStateAndSaveReopenWhenRelevant, true);
    assert.equal(stage.browserProofRequirement.desktopAndTabletBeforeAfterSnapshotsWithSHA256, true);
    for (const control of stage.browserControlInventory) {
      const action = actionById.get(control.actionId);
      assert.ok(action, `${stage.id}: ${control.actionId}`);
      assert.equal(control.stableControlId, `${control.actionId}.CTRL`);
      assert.equal(control.action, action.key);
      assert.equal(control.visibleLabel, action.label);
      assert.equal(control.expectedObservableResult, action.expectedObservableResult);
      assert.ok(control.expectedObservableResult.length > 20);
    }
  }
  for (const topic of registry.topics) {
    assert.equal(topic.browserControlInventory.length, topic.actionRefs.length, topic.id);
    for (const control of topic.browserControlInventory) {
      assert.equal(control.stableControlId, `${control.actionId}.CTRL`);
      assert.ok(control.action);
      assert.ok(control.expectedObservableResult);
    }
    const proof = topic.requiredArtifacts;
    assert.equal(proof.browserCheckEveryChangedControl, true);
    assert.equal(proof.enumerateEveryVisibleChangedButtonInputToggleMenuAndNavigationControl, true);
    assert.deepEqual(proof.controlEvidenceFields, ["stableControlId", "action", "expectedObservableResult", "observedResult", "passFail", "evidenceRef"]);
    assert.equal(proof.verifySaveAndReopenWhenStateChanges, true);
    assert.equal(proof.verifyUnrelatedPersistentStateUnchanged, true);
    assert.equal(proof.syntheticProjectIndustryIsolation, true);
    assert.equal(proof.responsiveLayoutRegression, true);
    assert.equal(proof.browserConsoleErrors, "must-be-zero");
    assert.deepEqual(proof.desktopTabletBeforeAfterSnapshots, {
      desktop: { before: true, after: true, pathAndSHA256Required: true },
      tablet: { before: true, after: true, pathAndSHA256Required: true },
    });
    assert.deepEqual(proof.desktopTabletBeforeAfterVisualSnapshots, {
      desktop: { before: true, after: true, pathAndSHA256Required: true, viewportDimensionsRequired: true },
      tablet: { before: true, after: true, pathAndSHA256Required: true, viewportDimensionsRequired: true },
      compareBeforeAndAfterForUnintendedLayoutChanges: true,
    });
    assert.deepEqual(proof.interactionCoverage.requiredViewports, ["desktop", "tablet"]);
    assert.equal(proof.interactionCoverage.nativePointerOrTouchInteractionRequired, true);
    assert.equal(proof.interactionCoverage.programmaticDomClickCannotSubstituteForUserAction, true);
    assert.equal(proof.commitMustExistBeforeAZCheckoff, true);
    assert.equal(proof.postCommitBrowserProofRequired, true);
    assert.equal(topic.topicEvidenceState, "pending");
    assert.equal(topic.aZCheckAllowed, false);
    assert.ok(topic.deepResearch.primarySourcesRequiredForLegalClaims);
    assert.ok(topic.deepResearch.claimLevelCitationsRequired);
    assert.ok(topic.deepResearch.sourceClaimsMustRemainWithinSourceScope);
    assert.deepEqual(topic.deepResearch.requiredCitationFields, [
      "sourceRef", "claimOrRequirement", "issuingBody", "jurisdiction", "titleAndEdition",
      "effectiveDateOrInForceVersion", "specificLocator", "officialUrlOrLocalDocumentId",
      "accessAndLicensingNote", "reviewedDate", "applicabilityAndLimitations",
    ]);
  }
});

test("mutating actions and settings preserve user/project/industry/stage isolation", () => {
  for (const action of registry.actions.filter((item) => item.mutates)) {
    assert.deepEqual(action.mutationGuard, ["expectedUserScope", "expectedProjectId", "expectedIndustryCode", "expectedStageId", "expectedProjectRevision"]);
    assert.equal(action.savesTo, "project-record");
  }
  for (const setting of registry.settings) {
    if (setting.scope === "project") {
      assert.equal(setting.persistence, "project-record");
      assert.ok(setting.mutationBoundary.includes("expectedProjectId"));
      assert.ok(setting.mutationBoundary.includes("expectedIndustryCode"));
    } else {
      assert.equal(setting.scope, "user-device-view");
      assert.equal(setting.persistence, "user-device-view");
      assert.ok(setting.mutationBoundary.includes("expectedUserDeviceScope"));
    }
  }
  assert.equal(rbl.settings.find((setting) => setting.id === "RBL.SET.011").scope, "user-device-view");
  assert.equal(rbl.settings.find((setting) => setting.id === "RBL.SET.009").persistence, "project-record");
});

test("residential flow verifies underground services before cut/fill and excavation", () => {
  const locate = stageById.get("RBL.STG.008");
  const earthworks = stageById.get("RBL.STG.009");
  const installation = stageById.get("RBL.STG.010");
  assert.equal(locate.title, "Locate and verify underground services");
  assert.equal(earthworks.title, "Cut, fill, and excavation");
  assert.equal(installation.title, "Below-ground service installation");
  assert.deepEqual(earthworks.dependsOnRefs, [locate.id]);
  assert.deepEqual(installation.dependsOnRefs, [earthworks.id]);
  assert.ok(locate.requiredInputs.some((input) => /current underground service/i.test(input)));
  assert.ok(locate.requiredInputs.some((input) => /person engaged to excavate and distribution date/i.test(input)));
  assert.ok(locate.requiredInputs.some((input) => /inspection-availability reminder under WHS Regulation s304\(5\)–\(6\)/i.test(input)));
  assert.match(registry.actions.find((action) => action.id === "RBL.ACT.006").expectedObservableResult, /how the controlling person and receiving PCBU had regard to it/i);
  assert.ok(locate.assumptions.some((assumption) => /before excavation/i.test(assumption)));
  assert.ok(locate.sourceRefs.includes("RBL.SRC.EXCAVATION"));
  assert.ok(locate.sourceRefs.includes("RBL.SRC.PLUMBING-ACT"));
  assert.ok(locate.sourceRefs.includes("RBL.SRC.PLUMBING-REGULATION"));
  assert.ok(locate.sourceRefs.includes("RBL.SRC.PLUMBING-CODES"));
  for (const sourceId of [
    "RBL.SRC.WHS-REGULATION",
    "RBL.SRC.ELECTRICAL-SAFETY-REG-2026",
    "RBL.SRC.ESO-UNDERGROUND-CABLES",
    "RBL.SRC.BYDA",
  ]) assert.ok(locate.sourceRefs.includes(sourceId), `underground-service location includes ${sourceId}`);
  for (const sourceId of ["RBL.SRC.WHS-REGULATION", "RBL.SRC.ELECTRICAL-SAFETY-REG-2026", "RBL.SRC.BYDA"]) {
    assert.ok(installation.sourceRefs.includes(sourceId), `service installation includes ${sourceId}`);
  }
  assert.ok(locate.toolRefs.includes("RBL.TOOL.003"));
  assert.ok(earthworks.requiredInputs.some((input) => /existing\/proposed ground surfaces/i.test(input)));
  assert.ok(earthworks.assumptions.some((assumption) => /No cut\/fill/i.test(assumption)));
  assert.deepEqual(topicById.get("RBL.TOP.003").stageRefs, ["RBL.STG.007", "RBL.STG.008", "RBL.STG.009"]);
  assert.deepEqual(topicById.get("RBL.TOP.004").stageRefs, ["RBL.STG.008", "RBL.STG.010"]);
  assert.ok(topicById.get("RBL.TOP.004").stageRefs.includes("RBL.STG.008"));
  assert.ok(!topicById.get("RBL.TOP.004").stageRefs.includes("RBL.STG.009"));
});

test("residential stages cover slab and vertical build-up while preserving conditional branches", () => {
  const titles = rbl.workflow.stageRefs.map((id) => stageById.get(id)?.title).filter(Boolean);
  const expectedInOrder = [
    "Boundary, survey, and levels", "Ground conditions and constraints", "Survey setout",
    "Locate and verify underground services", "Cut, fill, and excavation", "Below-ground service installation",
    "Footings and retaining", "Subgrade and base preparation", "Under-slab services",
    "Footing formwork and reinforcement", "Slab reinforcement and recesses", "Concrete placement and curing",
    "Deck or raised-floor branch", "Floor platform", "Wall framing and openings", "Roof framing and tie-down",
    "Roofing, windows, doors, and envelope", "Above-ground service rough-in", "Insulation, waterproofing, and linings",
    "Fitout and external works", "Inspections and commissioning", "Closeout and handover",
  ];
  let lastIndex = -1;
  for (const title of expectedInOrder) {
    const index = titles.indexOf(title);
    assert.ok(index > lastIndex, `${title} should be sequenced after its prior prerequisites`);
    lastIndex = index;
  }
  assert.ok(stageById.get("RBL.STG.015").assumptions.some((assumption) => /20–50 mm wet-area recess is not a universal rule/i.test(assumption)));
  assert.ok(stageById.get("RBL.STG.017").condition.includes("when project documents specify"));
  assert.ok(stageById.get("RBL.STG.019").description.includes("continuous ribbon plate"));
  assert.ok(stageById.get("RBL.STG.019").description.includes("alternate noggings above/below their centre line"));
  assert.ok(stageById.get("RBL.STG.019").expectedOutputs.some((output) => /part\/count register/.test(output)));
  assert.match(rbl.settings.find((setting) => setting.id === "RBL.SET.009").source, /user-stated residential default/i);
  assert.match(rbl.settings.find((setting) => setting.id === "RBL.SET.009").boundary, /engineering review/i);
});

test("AF-45 marks the framing extension as related scope and preserves open findings and A–Z status", () => {
  const sourceAF45 = sourceCrosswalkById.get("AF-45");
  const mappedAF45 = topicById.get("RBL.TOP.006").exactAZLinks.find((finding) => finding.findingId === "AF-45");
  assert.ok(mappedAF45);
  assert.deepEqual(mappedAF45.sourceFinding, sourceAF45);
  assert.equal(mappedAF45.directRequirements.includes("F-15"), false);
  assert.deepEqual(mappedAF45.directExtensions, []);
  assert.deepEqual(mappedAF45.relatedExtensions, ["XRAY.EXT.001"]);
  assert.deepEqual(mappedAF45.uncovered, sourceAF45.uncovered, "extension proof does not close any A–Z acceptance gap");
  assert.deepEqual(mappedAF45.directRequirements, sourceAF45.directRequirements);
  assert.deepEqual(mappedAF45.relatedRequirements, sourceAF45.relatedRequirements);
  assert.ok(["RBL.STG.017", "RBL.STG.018", "RBL.STG.019"].every((id) => !stageById.get(id).directExtensionRefs.includes("XRAY.EXT.001")));
  assert.ok(["RBL.STG.017", "RBL.STG.018", "RBL.STG.019"].some((id) => stageById.get(id).relatedExtensionRefs.includes("XRAY.EXT.001")));
  assert.equal(stageById.get("RBL.STG.019").capabilityState, "not-assessed");
});

test("topic proof contract requires exact A–Z links, research, layout snapshots, and commit proof", () => {
  assert.equal(registry.topics.length, 68 + 9);
  for (const topic of registry.topics) {
    assert.ok(topic.deepResearch.jurisdictionAndEffectiveDatesRequired);
    assert.ok(topic.deepResearch.unresolvedRulesMustStayResearchNeeded);
    assert.ok(topic.requiredArtifacts.commitCheckpoint);
    assert.equal(topic.requiredArtifacts.postCommitReverification, true);
    assert.equal(topic.requiredArtifacts.snapshotPathAndSHA256, "required-before-topic-passes");
    for (const finding of topic.exactAZLinks) {
      assert.ok([...finding.directRequirements, ...finding.relatedRequirements].every((id) => validAZRequirementIds.has(id)));
      assert.equal(finding.directRequirements.filter((id) => finding.relatedRequirements.includes(id)).length, 0);
    }
  }
  assert.equal(rbl.topicProofRefs.length, 10);
  assert.ok(topicById.get("RBL.TOP.010").stageRefs.includes("RBL.STG.900"));
  assert.equal(topicById.get("RBL.TOP.010").industryCode, "RBL");
  for (const profile of registry.industries.filter((item) => item.code !== "RBL")) {
    const topic = topicById.get(`${profile.code}.TOP.001`);
    assert.equal(topic.deepResearch.state, "research-needed");
    assert.equal(topic.exactAZLinks.length, 0);
    assert.equal(topic.aZCheckAllowed, false);
  }
});

test("official source records include jurisdiction, review/effective date, conditions, and research limits", () => {
  assert.ok(registry.officialReferences.length >= 8);
  for (const source of registry.officialReferences) {
    assert.ok(source.jurisdiction);
    assert.ok(source.reviewedAt);
    assert.ok(source.currentAsOf);
    assert.ok(source.effectiveDate);
    assert.ok(source.effectiveCondition);
    assert.ok(source.researchState);
    assert.ok(source.url.startsWith("https://"));
  }
  const ncc = registry.officialReferences.find((source) => source.id === "RBL.SRC.QG-BUILD-LAWS");
  const excavation = registry.officialReferences.find((source) => source.id === "RBL.SRC.EXCAVATION");
  const whsRegulation = registry.officialReferences.find((source) => source.id === "RBL.SRC.WHS-REGULATION");
  const whsAct = registry.officialReferences.find((source) => source.id === "RBL.SRC.WHS-ACT");
  const electricalRegulation = registry.officialReferences.find((source) => source.id === "RBL.SRC.ELECTRICAL-SAFETY-REG-2026");
  const plumbingAct = registry.officialReferences.find((source) => source.id === "RBL.SRC.PLUMBING-ACT");
  const plumbingRegulation = registry.officialReferences.find((source) => source.id === "RBL.SRC.PLUMBING-REGULATION");
  const byda = registry.officialReferences.find((source) => source.id === "RBL.SRC.BYDA");
  const inspection = registry.officialReferences.find((source) => source.id === "RBL.SRC.INSPECTIONS");
  assert.match(ncc.effectiveCondition, /2027-05-01/);
  assert.match(excavation.effectiveCondition, /WHS Regulation ss291 and 299 separately require a SWMS before HRCW starts when a trigger applies/i);
  assert.match(excavation.effectiveCondition, /section 3\.6, PDF page 24 \(footer: Page 24 of 62\)/i);
  assert.match(excavation.effectiveCondition, /section 3\.3, PDF page 18/i);
  assert.match(excavation.effectiveCondition, /WHS Act s26A/i);
  assert.match(whsAct.effectiveCondition, /section 26A/i);
  assert.match(whsAct.effectiveCondition, /equivalent or higher/i);
  assert.match(whsAct.effectiveCondition, /sections? 274–275/i);
  assert.match(whsRegulation.effectiveCondition, /section 304\(1\)–\(4\)/i);
  assert.match(whsRegulation.effectiveCondition, /any person they engage to excavate/i);
  assert.match(whsRegulation.effectiveCondition, /available for inspection under the Act until excavation completes/i);
  assert.match(whsRegulation.effectiveCondition, /at least 2 years after a related notifiable incident/i);
  assert.equal(electricalRegulation.effectiveDate, "2026-09-01");
  assert.match(electricalRegulation.effectiveCondition, /sections 14–15/i);
  assert.match(electricalRegulation.url, /inforce\/current/);
  assert.match(plumbingAct.title, /Plumbing and Drainage Act 2018/);
  assert.match(plumbingAct.url, /inforce\/current/);
  assert.match(plumbingRegulation.title, /Plumbing and Drainage Regulation 2019/);
  assert.match(plumbingRegulation.url, /inforce\/current/);
  assert.match(byda.effectiveCondition, /not all network owners participate/i);
  assert.match(byda.effectiveCondition, /not.*dig clearance/i);
  assert.match(inspection.effectiveCondition, /approval conditions/i);
  assert.ok(registry.industries.filter((profile) => profile.code !== "RBL").every((profile) => profile.researchState === "research-needed"));
});

test("mnemonic, compatibility, industry, stage and setting searches resolve in scoped context", () => {
  assert.equal(searchWorkflowRegistry("RBL")[0].id, "RBL");
  assert.equal(searchWorkflowRegistry("IND-69")[0].id, "RBL");
  assert.equal(searchWorkflowRegistry("BGC")[0].id, "RBL");
  assert.equal(searchWorkflowRegistry("Builders and general contractors")[0].id, "RBL");
  assert.equal(searchWorkflowRegistry("IND-42")[0].id, "MWF");
  assert.equal(searchWorkflowRegistry("F-15")[0].id, "XRAY.EXT.001");
  assert.equal(searchWorkflowRegistry("house builder").some((item) => item.id === "RBL"), true);
  assert.equal(searchWorkflowRegistry("RBL.STG.019", { industryCode: "RBL" })[0].id, "RBL.STG.019");
  assert.equal(searchWorkflowRegistry("RBL.SET.009", { industryCode: "RBL" })[0].id, "RBL.SET.009");
  assert.equal(searchWorkflowRegistry("RBL.STG.019", { industryCode: "RAR" }).length, 0);
  assert.equal(searchWorkflowRegistry("RBL.STG.900", { industryCode: "RBL" })[0].id, "RBL.STG.900");
});

test("every stage has an industry-scoped topic owner, including the residential scope stage", () => {
  for (const stage of registry.stages) {
    const owners = registry.topics.filter((topic) => topic.stageRefs.includes(stage.id)
      && (!stage.industryCode || topic.industryCode === stage.industryCode));
    assert.ok(owners.length >= 1, `${stage.id} has no industry-scoped topic owner`);
  }

  const topicsWithoutScopeOwner = registry.topics.map((topic) => topic.id === "RBL.TOP.010"
    ? { ...topic, stageRefs: [] }
    : topic);
  const ownershipErrors = validateWorkflowRegistry({ ...registry, topics: topicsWithoutScopeOwner });
  assert.ok(ownershipErrors.includes("RBL.STG.900 has no industry-scoped topic owner"));
});

test("all industries have one topic and workflow actions do not leak profile data", () => {
  assert.equal(registry.industries.length, 68);
  assert.equal(registry.topics.filter((topic) => topic.industryCode !== "RBL").length, 67);
  for (const profile of registry.industries) {
    assert.equal(profile.topicProofRefs.length, profile.code === "RBL" ? 10 : 1);
    assert.ok(profile.workflow.actionRefs.every((id) => {
      const action = actionById.get(id);
      return action && (!action.industryCode || action.industryCode === profile.code || action.familyId === profile.familyId || action.id.startsWith("CORE."));
    }), `${profile.code} action refs include an unrelated profile action`);
  }
});

test("workflow source does not read customer/project documents or store user project state", () => {
  const source = readFileSync(new URL("./workflows.mjs", import.meta.url), "utf8");
  assert.doesNotMatch(source, /C:\\Users\\danie\\Documents\\|LOT 31 WARDOO|04 WARDOO STREET/i);
  assert.equal(registry.invariants.sourceDocumentFilenameIsNeverProjectOwnership, true);
  assert.equal(registry.invariants.noCustomerDocumentsOrSampleProjectsIncluded, true);
  assert.equal(registry.invariants.displayEstimatesNeverDriveMeasuredTakeoff, true);
});

test("SO-01..SO-05 and PH-01..PH-03 are explicitly linked in topics, stages, and matching industry profiles", () => {
  const topicLinks = new Set(
    registry.topics.flatMap((topic) =>
      topic.exactAZLinks.flatMap((link) => [...link.directRequirements, ...link.relatedRequirements]),
    ),
  );
  for (const id of ["SO-01", "SO-02", "SO-03", "SO-04", "SO-05", "PH-01", "PH-02", "PH-03"]) {
    assert.ok(topicLinks.has(id), `${id} is linked in workflow topic exactAZLinks`);
  }
  const top3Links = new Set(
    topicById.get("RBL.TOP.003").exactAZLinks.flatMap((l) => [...l.directRequirements, ...l.relatedRequirements]),
  );
  for (const id of ["PH-01", "PH-02", "PH-03"]) {
    assert.ok(top3Links.has(id), `RBL.TOP.003 covers ${id}`);
  }
  const soCodes = registry.industries.filter((p) => p.azCategoryRefs.includes("SO")).map((p) => p.code).sort();
  const phCodes = registry.industries.filter((p) => p.azCategoryRefs.includes("PH")).map((p) => p.code).sort();
  assert.deepEqual(soCodes, ["FGB", "FTF", "JKF", "MTR", "RBL", "ROC"]);
  assert.deepEqual(phCodes, ["DRH", "HCO", "RAR", "RBL", "RWC"]);
});
