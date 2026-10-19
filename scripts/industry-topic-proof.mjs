#!/usr/bin/env node
/**
 * Validate the evidence package for one implementation topic. This command is
 * deliberately read-only: it can report that exact A–Z rows are eligible for
 * a later update, but it never edits the catalogue or changes a row's state.
 *
 * See planning/industry-work/registry-contract-v1.md for the topic/A–Z
 * relationship. Fast CDP scenarios and their browser-results.json receipts are
 * the browser evidence format consumed here.
 */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, realpathSync } from "node:fs";
import { basename, isAbsolute, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { inflateSync } from "node:zlib";
import { categories } from "../planning/professional-coverage/catalogue.mjs";
import { industryWorkflowRegistry } from "../planning/industry-work/workflows.mjs";

const SCRIPT_ROOT = resolve(fileURLToPath(new URL("..", import.meta.url)));
const SHA256_RE = /^[a-f0-9]{64}$/i;
const COMMIT_RE = /^[a-f0-9]{40}$/i;
const TOPIC_ID_RE = /^[A-Z][A-Z0-9-]*(?:\.[A-Z0-9-]+){1,}$/;
const INDUSTRY_CODE_RE = /^[A-Z][A-Z0-9]{1,4}$/;
const PLACEHOLDER_RE = /^(?:tbd|todo|unknown|none|n\/a|na|placeholder|example|test|pending)$/i;
const CONTROL_KINDS = new Set([
  "button", "link", "input", "select", "textarea", "switch", "checkbox",
  "radio", "tab", "menuitem", "combobox", "listbox", "option", "slider",
  "spinbutton", "searchbox", "treeitem", "gridcell", "control",
]);
const INPUT_ACTIONS = new Set(["fill", "select", "press"]);
const CLICK_ACTIONS = new Set(["click", "find"]);
export const TOPIC_PROOF_CONTROL_SELECTOR = "button,summary,a[href],input,select,textarea,[role=button],[role=link],[role=tab],[role=menuitem],[role=switch],[role=checkbox],[role=radio],[role=combobox],[role=listbox],[role=option],[role=slider],[role=spinbutton],[role=searchbox],[role=treeitem],[role=gridcell]";
const DESKTOP_MIN_WIDTH = 1024;
const TABLET_MIN_WIDTH = 601;
const TABLET_MAX_WIDTH = 1023;
const REQUIRED_VIEWPORTS = Object.freeze(["desktop", "tablet"]);
const MAX_VISUAL_TOLERANCE = 0.02;
const MAX_SCREENSHOT_PIXELS = 25_000_000;

export const TOPIC_PROOF_SCHEMA_VERSION = 4;

/**
 * Record contract (runtime validation below adds cross-file and receipt checks):
 * {
 *   schemaVersion: 2,
 *   topic: { id, industryCode, title, changedPaths: [{ path, sha256 }] },
 *   azRequirementIds: ["F-15"],
 *   researchRecords: [{ id, issuingBody, jurisdiction, title, edition,
 *     effectiveDate, reviewedAt, sourceType, status, url, accessNote }],
 *   commitSha: "<full 40-character SHA>",
 *   machineChecks: [{ id, status: "pass", executedAt, report: { path, sha256 } }],
 *   browser: { executedAt, scenario: { path, sha256 }, report: { path, sha256 }, topicDetailAssertionOperationIndex,
 *     baseline: { commitSha, executedAt, scenario: { path, sha256 }, report: { path, sha256 } },
 *     consoleErrorCount: 0, controlSurfaces: [{ id,
 *       inventories: [{ viewport: "desktop"|"tablet", baselineOperationIndex, operationIndex }],
 *       expectedControls: [{ id, kind, label, target, expectedState, visibleViewports,
 *         actionable, disabled, disabledReason?, nonActionReason? }], checks: [{ controlId,
 *       viewport, actionOperationIndex, stateAssertionOperationIndex }], conditionalControls: [{
 *       id, condition, scenarioId, activationMarker, failureDisabledControlIds,
 *       checks: [{ viewport, normalStateInventoryOperationIndex, triggerOperationIndex,
 *       triggerStateAssertionOperationIndex, inventoryOperationIndex, actionOperationIndex,
 *       stateAssertionOperationIndex, blobCaptureOperationIndex, blobCaptureAssertionOperationIndex }] }] }],
 *     layoutSnapshots: [{ surfaceId, viewport: "desktop"|"tablet", phase: "before"|"after",
 *       sourceCommitSha, capturedAt, path, sha256, width, height, layoutCheckOperationIndex,
 *       screenshotOperationIndex }], visualComparisons: [{ surfaceId, viewport,
 *       beforeSha256, afterSha256, channelThreshold, maxChangedPixelRatio,
 *       changedPixelRatio, diffHash, status: "match"|"approved-change", approval? }],
 *     isolation: { stateExists, reason?, cases: [...] } },
 *   azUpdateGate: { requestedIds: [], acceptedRows: [{ requirementId,
 *     criterion, result: "pass", browserAssertionOperationIndices: [3],
 *     evidence: [{ path, sha256 }] }] }
 * }
 */

export const topicProofRecordSchema = Object.freeze({
  $schema: "https://json-schema.org/draft/2020-12/schema",
  title: "X-Ray industry topic proof record",
  description: "Structural contract only. industry-topic-proof.mjs adds cross-file, Git, browser receipt, catalogue, PNG-diff, and A–Z non-mutation checks.",
  type: "object",
  additionalProperties: false,
  required: ["schemaVersion", "topic", "azRequirementIds", "researchRecords", "commitSha", "machineChecks", "browser", "azUpdateGate"],
  properties: {
    schemaVersion: { const: TOPIC_PROOF_SCHEMA_VERSION },
    topic: {
      type: "object", additionalProperties: false, required: ["id", "industryCode", "title", "changedPaths"],
      properties: {
        id: { type: "string", pattern: "^[A-Z][A-Z0-9-]*(?:\\.[A-Z0-9-]+){1,}$" },
        industryCode: { type: "string", pattern: "^[A-Z][A-Z0-9]{1,4}$" },
        title: { type: "string", minLength: 1 },
        changedPaths: { type: "array", minItems: 1, items: { $ref: "#/$defs/hashedPath" } },
      },
    },
    azRequirementIds: { type: "array", minItems: 1, uniqueItems: true, items: { type: "string" } },
    researchRecords: {
      type: "array", minItems: 1, items: {
        type: "object", additionalProperties: false,
        required: ["id", "issuingBody", "jurisdiction", "title", "edition", "effectiveDate", "reviewedAt", "sourceType", "status", "accessNote"],
        properties: {
          id: { type: "string", minLength: 1 }, issuingBody: { type: "string", minLength: 1 },
          jurisdiction: { type: "string", minLength: 1 }, title: { type: "string", minLength: 1 },
          edition: { type: "string", minLength: 1 }, effectiveDate: { $ref: "#/$defs/date" },
          reviewedAt: { $ref: "#/$defs/date" }, sourceType: { enum: ["official", "standard", "supplier", "secondary", "local-upload"] },
          status: { const: "reviewed" }, url: { type: "string", format: "uri" },
          localDocumentId: { type: "string", minLength: 1 }, accessNote: { type: "string", minLength: 1 },
        },
        anyOf: [{ required: ["url"] }, { required: ["localDocumentId"] }],
      },
    },
    commitSha: { type: "string", pattern: "^[a-fA-F0-9]{40}$" },
    machineChecks: {
      type: "array", minItems: 1, items: {
        type: "object", additionalProperties: false, required: ["id", "status", "executedAt", "report"],
        properties: { id: { type: "string", minLength: 1 }, status: { const: "pass" }, executedAt: { type: "string", format: "date-time" }, report: { $ref: "#/$defs/hashedPath" } },
      },
    },
    browser: {
      type: "object", additionalProperties: false,
      required: ["executedAt", "scenario", "report", "topicDetailAssertionOperationIndex", "baseline", "consoleErrorCount", "controlSurfaces", "layoutSnapshots", "visualComparisons", "saveReopen", "isolation"],
      properties: {
        executedAt: { type: "string", format: "date-time" }, scenario: { $ref: "#/$defs/hashedPath" },
        report: { $ref: "#/$defs/hashedPath" }, topicDetailAssertionOperationIndex: { type: "integer", minimum: 0 }, consoleErrorCount: { const: 0 },
        baseline: {
          type: "object", additionalProperties: false, required: ["commitSha", "executedAt", "scenario", "report"],
          properties: { commitSha: { type: "string", pattern: "^[a-fA-F0-9]{40}$" }, executedAt: { type: "string", format: "date-time" }, scenario: { $ref: "#/$defs/hashedPath" }, report: { $ref: "#/$defs/hashedPath" } },
        },
        controlSurfaces: {
          type: "array", minItems: 1, items: {
            type: "object", additionalProperties: false, required: ["id", "inventories", "expectedControls", "checks", "conditionalControls"],
            properties: {
              id: { type: "string", minLength: 1 },
              inventories: { type: "array", minItems: 2, items: { type: "object", additionalProperties: false, required: ["viewport", "baselineOperationIndex", "operationIndex"], properties: { viewport: { enum: REQUIRED_VIEWPORTS }, baselineOperationIndex: { type: "integer", minimum: 0 }, operationIndex: { type: "integer", minimum: 0 } } } },
              expectedControls: { type: "array", items: { $ref: "#/$defs/expectedControl" } },
              checks: { type: "array", items: { type: "object", additionalProperties: false, required: ["controlId", "viewport", "actionOperationIndex", "stateAssertionOperationIndex"], properties: { controlId: { type: "string" }, viewport: { enum: REQUIRED_VIEWPORTS }, actionOperationIndex: { type: "integer", minimum: 0 }, stateAssertionOperationIndex: { type: "integer", minimum: 0 }, toggleCloseActionOperationIndex: { type: "integer", minimum: 0 }, toggleClosedStateAssertionOperationIndex: { type: "integer", minimum: 0 }, popupBaselineOperationIndex: { type: "integer", minimum: 0 }, popupOpenOperationIndex: { type: "integer", minimum: 0 }, popupCloseOperationIndex: { type: "integer", minimum: 0 }, popupExpectedUrl: { type: "string", format: "uri" } } } },
              conditionalControls: {
                type: "array", items: { $ref: "#/$defs/conditionalControl" },
              },
            },
          },
        },
        layoutSnapshots: { type: "array", minItems: 4, items: { $ref: "#/$defs/layoutSnapshot" } },
        visualComparisons: { type: "array", minItems: 2, items: { $ref: "#/$defs/visualComparison" } },
        saveReopen: { type: "object", additionalProperties: false, required: ["actionOperationIndex", "stateAssertionOperationIndex", "expectedState"], properties: { actionOperationIndex: { type: "integer", minimum: 0 }, stateAssertionOperationIndex: { type: "integer", minimum: 0 }, expectedState: { type: "string", minLength: 1 } } },
        isolation: {
          type: "object", required: ["stateExists", "authEnabled", "accountIsolation", "cases"], properties: {
            stateExists: { type: "boolean" }, authEnabled: { type: "boolean" }, accountIsolation: { enum: ["not-implemented", "proven"] }, reason: { type: "string", minLength: 1 },
            cases: { type: "array", items: { type: "object", required: ["scope", "outcome", "synthetic", "fixtureIds", "actionOperationIndex", "stateAssertionOperationIndex"], properties: {
              scope: { enum: ["project", "industry", "user", "browser-context", "settings"] }, outcome: { const: "pass" }, synthetic: { const: true }, fixtureIds: { type: "array", minItems: 2, items: { type: "string", minLength: 1 } }, actionOperationIndex: { type: "integer", minimum: 0 }, stateAssertionOperationIndex: { type: "integer", minimum: 0 },
              browserContextNames: { type: "array", minItems: 2, uniqueItems: true, items: { type: "string", minLength: 1 } }, browserContextActionOperationIndices: { type: "array", minItems: 2, items: { type: "integer", minimum: 0 } }, browserContextAssertionOperationIndices: { type: "array", minItems: 2, items: { type: "integer", minimum: 0 } },
            } } },
          },
        },
      },
    },
    azUpdateGate: {
      type: "object", additionalProperties: false, required: ["requestedIds", "acceptedRows"],
      properties: {
        requestedIds: { type: "array", uniqueItems: true, items: { type: "string" } },
        acceptedRows: { type: "array", items: { type: "object", additionalProperties: false, required: ["requirementId", "criterion", "result", "browserAssertionOperationIndices", "evidence"], properties: { requirementId: { type: "string" }, criterion: { type: "string", minLength: 1 }, result: { const: "pass" }, browserAssertionOperationIndices: { type: "array", minItems: 1, items: { type: "integer", minimum: 0 } }, evidence: { type: "array", minItems: 1, items: { $ref: "#/$defs/hashedPath" } } } } },
      },
    },
  },
  $defs: {
    date: { type: "string", format: "date" },
    hashedPath: { type: "object", additionalProperties: false, required: ["path", "sha256"], properties: { path: { type: "string", minLength: 1 }, sha256: { type: "string", pattern: "^[a-fA-F0-9]{64}$" } } },
    expectedControl: {
      type: "object", additionalProperties: false, required: ["id", "kind", "label", "visibleViewports", "actionable", "disabled"],
      properties: {
        id: { type: "string", minLength: 1 }, kind: { enum: [...CONTROL_KINDS] }, label: { type: "string", minLength: 1 }, target: { type: "string" }, expectedState: { type: "string" }, expectedHref: { type: "string", minLength: 1 },
        visibleViewports: { type: "array", minItems: 1, uniqueItems: true, items: { enum: REQUIRED_VIEWPORTS } },
        actionable: { type: "boolean" }, disabled: { type: "boolean" }, disabledReason: { type: "string" }, nonActionReason: { type: "string" },
      },
    },
    conditionalControl: {
      type: "object", additionalProperties: false,
      required: ["id", "kind", "label", "target", "selector", "expectedState", "condition", "surface", "scenarioId", "activationMarker", "activationExpectedState", "blobCaptureExpectedState", "failureDisabledControlIds", "visibleViewports", "actionable", "disabled", "checks"],
      properties: {
        id: { type: "string", minLength: 1 }, kind: { enum: [...CONTROL_KINDS] }, label: { type: "string", minLength: 1 }, target: { type: "string", minLength: 1 }, selector: { type: "string", minLength: 1 }, expectedState: { type: "string", minLength: 1 },
        condition: { type: "string", minLength: 1 }, surface: { type: "string", minLength: 1 }, scenarioId: { type: "string", minLength: 1 }, activationMarker: { type: "string", minLength: 1 }, activationExpectedState: { type: "string", minLength: 1 }, blobCaptureExpectedState: { type: "string", minLength: 1 }, failureDisabledControlIds: { type: "array", minItems: 1, uniqueItems: true, items: { type: "string", minLength: 1 } },
        visibleViewports: { type: "array", minItems: 1, uniqueItems: true, items: { enum: REQUIRED_VIEWPORTS } }, actionable: { const: true }, disabled: { const: false },
        checks: { type: "array", minItems: 2, items: { type: "object", additionalProperties: false, required: ["viewport", "normalStateInventoryOperationIndex", "triggerOperationIndex", "triggerStateAssertionOperationIndex", "inventoryOperationIndex", "actionOperationIndex", "stateAssertionOperationIndex", "blobCaptureOperationIndex", "blobCaptureAssertionOperationIndex"], properties: {
          viewport: { enum: REQUIRED_VIEWPORTS }, normalStateInventoryOperationIndex: { type: "integer", minimum: 0 }, triggerOperationIndex: { type: "integer", minimum: 0 }, triggerStateAssertionOperationIndex: { type: "integer", minimum: 0 }, inventoryOperationIndex: { type: "integer", minimum: 0 }, actionOperationIndex: { type: "integer", minimum: 0 }, stateAssertionOperationIndex: { type: "integer", minimum: 0 }, blobCaptureOperationIndex: { type: "integer", minimum: 0 }, blobCaptureAssertionOperationIndex: { type: "integer", minimum: 0 },
        } } },
      },
    },
    layoutSnapshot: {
      type: "object", additionalProperties: false,
      required: ["surfaceId", "viewport", "phase", "sourceCommitSha", "capturedAt", "path", "sha256", "width", "height", "layoutCheckOperationIndex", "screenshotOperationIndex"],
      properties: { surfaceId: { type: "string" }, viewport: { enum: REQUIRED_VIEWPORTS }, phase: { enum: ["before", "after"] }, sourceCommitSha: { type: "string", pattern: "^[a-fA-F0-9]{40}$" }, capturedAt: { type: "string", format: "date-time" }, path: { type: "string", minLength: 1 }, sha256: { type: "string", pattern: "^[a-fA-F0-9]{64}$" }, width: { type: "integer", minimum: 1 }, height: { type: "integer", minimum: 1 }, layoutCheckOperationIndex: { type: "integer", minimum: 0 }, screenshotOperationIndex: { type: "integer", minimum: 0 } },
    },
    visualComparison: {
      type: "object", additionalProperties: false, required: ["surfaceId", "viewport", "beforeSha256", "afterSha256", "channelThreshold", "maxChangedPixelRatio", "changedPixelRatio", "diffHash", "status"],
      properties: {
        surfaceId: { type: "string" }, viewport: { enum: REQUIRED_VIEWPORTS }, beforeSha256: { type: "string", pattern: "^[a-fA-F0-9]{64}$" }, afterSha256: { type: "string", pattern: "^[a-fA-F0-9]{64}$" },
        channelThreshold: { type: "integer", minimum: 0, maximum: 255 }, maxChangedPixelRatio: { type: "number", minimum: 0, maximum: 0.02 }, changedPixelRatio: { type: "number", minimum: 0, maximum: 1 }, diffHash: { type: "string", pattern: "^[a-fA-F0-9]{64}$" }, status: { enum: ["match", "approved-change"] },
        approval: { type: "object", additionalProperties: false, required: ["reference", "approvedBy", "approvedAt", "reason"], properties: { reference: { type: "string", minLength: 1 }, approvedBy: { type: "string", minLength: 1 }, approvedAt: { type: "string", format: "date-time" }, reason: { type: "string", minLength: 1 } } },
      },
    },
  },
});

export function getKnownAzRequirementIds() {
  return new Set(categories.flatMap((category) => category.items.map((item) => item.id)));
}

function findRegistryTopic(topicId) {
  return industryWorkflowRegistry.topics.find((topic) => topic.id === topicId) ?? null;
}

function findRegistryControl(topicId, controlId) {
  const topic = findRegistryTopic(topicId);
  return [
    ...(topic?.browserControlInventory ?? []),
    ...(topic?.additionalBrowserControlInventory ?? []),
  ].find((entry) => entry.stableControlId === controlId) ?? null;
}

function worksheetDisclosureAssertion(controlId, open) {
  const selector = `summary[data-topic-control-id="${controlId}"]`;
  return `(()=>{const summary=document.querySelector(${JSON.stringify(selector)});const details=summary?.closest('details');return !!summary&&!!details&&details.open===${open}})()`;
}

function registryTopicRequirementIds(topic) {
  return [...new Set((topic?.exactAZLinks ?? []).flatMap((link) => [...(link.directRequirements ?? []), ...(link.relatedRequirements ?? [])]))].sort();
}

function validateRegistryTopicLinks(record, issues) {
  const topic = findRegistryTopic(record.topic?.id);
  if (!topic) {
    addIssue(issues, "topic.id", "must match an exact stable ID in planning/industry-work/workflows.mjs");
    return null;
  }
  if (topic.industryCode !== record.topic?.industryCode) addIssue(issues, "topic.industryCode", "does not match the owning workflow registry topic");
  if (topic.title !== record.topic?.title) addIssue(issues, "topic.title", "does not match the owning workflow registry topic");
  const catalogLinks = registryTopicRequirementIds(topic);
  const declaredLinks = [...new Set(record.azRequirementIds ?? [])].sort();
  if (JSON.stringify(catalogLinks) !== JSON.stringify(declaredLinks)) addIssue(issues, "azRequirementIds", "must exactly match this topic's direct and related A–Z registry links");
  const expectedControls = new Map([
    ...(topic.browserControlInventory ?? []),
    ...(topic.additionalBrowserControlInventory ?? []),
    ...(topic.conditionalBrowserControlInventory ?? []),
  ].map((entry) => [entry.stableControlId, entry]));
  const actualControls = (record.browser?.controlSurfaces ?? []).flatMap((surface) => [
    ...(surface.expectedControls ?? []),
    ...(surface.conditionalControls ?? []),
  ]);
  const actualIds = new Set(actualControls.map((control) => control.id));
  for (const [id, control] of expectedControls) {
    if (!actualIds.has(id)) addIssue(issues, "browser.controlSurfaces.expectedControls", `missing registry-planned control ${id}`);
    for (const actual of actualControls.filter((entry) => entry.id === id)) {
      const allowedKinds = control.controlKind === "button-or-menu-action" ? new Set(["button", "menuitem"]) : new Set([control.controlKind]);
      if (!allowedKinds.has(actual.kind)) addIssue(issues, "browser.controlSurfaces.expectedControls", `${id} kind does not match its registry control kind`);
      if (actual.label !== control.visibleLabel) addIssue(issues, "browser.controlSurfaces.expectedControls", `${id} label does not match its registry visible label`);
      if (actual.expectedState !== control.expectedObservableResult) addIssue(issues, "browser.controlSurfaces.expectedControls", `${id} observable result does not match its registry control inventory`);
      if (control.controlKind === "link" && actual.expectedHref !== control.href) addIssue(issues, "browser.controlSurfaces.expectedControls", `${id} href does not match its registered destination`);
    }
  }
  return { topic, expectedControlIds: expectedControls };
}

function nonEmpty(value) {
  return typeof value === "string" && value.trim().length > 0 && !PLACEHOLDER_RE.test(value.trim());
}

function isIsoDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.valueOf()) && date.toISOString().slice(0, 10) === value;
}

function addIssue(issues, field, message) {
  issues.push(`${field}: ${message}`);
}

function safeRelativePath(root, pathValue, field, issues) {
  if (!nonEmpty(pathValue) || isAbsolute(pathValue)) {
    addIssue(issues, field, "must be a nonempty relative path inside the repository");
    return null;
  }
  const full = resolve(root, pathValue);
  const rel = relative(resolve(root), full);
  if (!rel || rel === "." || rel === ".." || rel.startsWith(`..${sep}`) || isAbsolute(rel)) {
    addIssue(issues, field, "must resolve to a file inside the repository");
    return null;
  }
  try {
    const canonicalRoot = realpathSync(root);
    const canonicalFile = realpathSync(full);
    const canonicalRel = relative(canonicalRoot, canonicalFile);
    if (!canonicalRel || canonicalRel === ".." || canonicalRel.startsWith(`..${sep}`) || isAbsolute(canonicalRel)) {
      addIssue(issues, field, "must not escape the repository through a symlink");
      return null;
    }
    return canonicalFile;
  } catch {
    addIssue(issues, field, "file does not exist or cannot be resolved inside the repository");
    return null;
  }
}

function sha256(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function readEvidence(root, evidence, field, issues) {
  if (!evidence || typeof evidence !== "object" || Array.isArray(evidence)) {
    addIssue(issues, field, "must include path and SHA-256");
    return null;
  }
  if (!SHA256_RE.test(evidence.sha256 ?? "")) addIssue(issues, `${field}.sha256`, "must be a 64-character SHA-256 hash");
  const full = safeRelativePath(root, evidence.path, `${field}.path`, issues);
  if (!full) return null;
  try {
    const bytes = readFileSync(full);
    if (SHA256_RE.test(evidence.sha256 ?? "") && sha256(bytes) !== evidence.sha256.toLowerCase()) {
      addIssue(issues, field, "file hash mismatch; evidence is stale or altered");
    }
    return { full, bytes };
  } catch {
    addIssue(issues, field, "evidence file does not exist or cannot be read");
    return null;
  }
}

function readJsonEvidence(root, evidence, field, issues) {
  const loaded = readEvidence(root, evidence, field, issues);
  if (!loaded) return null;
  try {
    return JSON.parse(loaded.bytes.toString("utf8"));
  } catch {
    addIssue(issues, field, "must point to valid JSON");
    return null;
  }
}

function getOperation(scenario, index, field, issues) {
  const op = scenario?.operations?.[index];
  if (!Number.isInteger(index) || index < 0 || !Array.isArray(op) || typeof op[0] !== "string") {
    addIssue(issues, field, "must refer to a real operation in the browser scenario");
    return null;
  }
  return op;
}

function getReceipt(report, index, field, issues) {
  const receipt = report?.receipts?.find((entry) => entry?.index === index);
  if (!receipt) {
    addIssue(issues, field, "has no executed browser receipt");
    return null;
  }
  if (receipt.error || receipt.status === "failed" || receipt.value === false) addIssue(issues, field, "browser operation failed");
  return receipt;
}

function assertReceipt(report, scenario, index, field, issues) {
  const op = getOperation(scenario, index, field, issues);
  const receipt = getReceipt(report, index, field, issues);
  if (op && op[0] !== "assert") addIssue(issues, field, "must point to an explicit browser assert operation");
  if (receipt && (receipt.opcode !== "assert" || receipt.value !== true)) {
    addIssue(issues, field, "browser assertion did not return true");
  }
}

function validateResearch(records, issues) {
  if (!Array.isArray(records) || records.length === 0) {
    addIssue(issues, "researchRecords", "at least one reviewed deep-research reference is required");
    return;
  }
  const seen = new Set();
  let authoritativeReviewed = false;
  records.forEach((record, index) => {
    const field = `researchRecords[${index}]`;
    if (!record || typeof record !== "object" || Array.isArray(record)) {
      addIssue(issues, field, "must be a reference record");
      return;
    }
    for (const key of ["id", "issuingBody", "jurisdiction", "title", "edition", "accessNote"]) {
      if (!nonEmpty(record[key])) addIssue(issues, `${field}.${key}`, "is required and cannot be a placeholder");
    }
    if (!isIsoDate(record.effectiveDate)) addIssue(issues, `${field}.effectiveDate`, "must be an actual YYYY-MM-DD effective date");
    if (!isIsoDate(record.reviewedAt)) addIssue(issues, `${field}.reviewedAt`, "must be an actual YYYY-MM-DD review date");
    if (!new Set(["official", "standard", "supplier", "secondary", "local-upload"]).has(record.sourceType)) {
      addIssue(issues, `${field}.sourceType`, "must identify the source class");
    }
    if (record.status !== "reviewed") addIssue(issues, `${field}.status`, "must be reviewed before the topic can pass");
    if (record.url !== undefined && (!nonEmpty(record.url) || !/^https?:\/\//i.test(record.url))) {
      addIssue(issues, `${field}.url`, "must be an http(s) source URL when provided");
    }
    if (record.localDocumentId !== undefined && !nonEmpty(record.localDocumentId)) {
      addIssue(issues, `${field}.localDocumentId`, "cannot be empty or a placeholder");
    }
    if (!record.url && !record.localDocumentId) addIssue(issues, field, "must include a source URL or scoped local-document identity");
    if (record.sourceType === "official" || record.sourceType === "standard") {
      if (record.status === "reviewed") authoritativeReviewed = true;
    }
    const id = record.id;
    if (nonEmpty(id) && seen.has(id)) addIssue(issues, `${field}.id`, "is duplicated");
    seen.add(id);
  });
  if (!authoritativeReviewed) addIssue(issues, "researchRecords", "include at least one reviewed official or standard reference");
}

function decodePngRgba(bytes) {
  if (bytes.length < 33 || bytes.subarray(0, 8).toString("hex") !== "89504e470d0a1a0a") return null;
  let offset = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = -1;
  let interlace = -1;
  const imageData = [];
  let foundEnd = false;
  while (offset + 12 <= bytes.length) {
    const length = bytes.readUInt32BE(offset);
    const end = offset + 12 + length;
    if (end > bytes.length) return null;
    const type = bytes.toString("ascii", offset + 4, offset + 8);
    const data = bytes.subarray(offset + 8, offset + 8 + length);
    if (bytes.readUInt32BE(offset + 8 + length) !== crc32(bytes.subarray(offset + 4, offset + 8 + length))) return null;
    if (type === "IHDR") {
      if (length !== 13) return null;
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      bitDepth = data[8];
      colorType = data[9];
      interlace = data[12];
    } else if (type === "IDAT") imageData.push(data);
    else if (type === "IEND") {
      foundEnd = true;
      break;
    }
    offset = end;
  }
  if (!foundEnd || width < 1 || height < 1 || width * height > MAX_SCREENSHOT_PIXELS || bitDepth !== 8 || interlace !== 0 || ![2, 6].includes(colorType) || imageData.length === 0) return null;
  const channels = colorType === 6 ? 4 : 3;
  const stride = width * channels;
  let inflated;
  try {
    inflated = inflateSync(Buffer.concat(imageData), { maxOutputLength: height * (stride + 1) });
  } catch {
    return null;
  }
  if (inflated.length !== height * (stride + 1)) return null;
  const decoded = Buffer.alloc(height * stride);
  const paeth = (a, b, c) => {
    const p = a + b - c;
    const pa = Math.abs(p - a);
    const pb = Math.abs(p - b);
    const pc = Math.abs(p - c);
    return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
  };
  for (let y = 0; y < height; y += 1) {
    const rowOffset = y * (stride + 1);
    const filter = inflated[rowOffset];
    if (filter > 4) return null;
    for (let x = 0; x < stride; x += 1) {
      const raw = inflated[rowOffset + 1 + x];
      const left = x >= channels ? decoded[y * stride + x - channels] : 0;
      const up = y > 0 ? decoded[(y - 1) * stride + x] : 0;
      const upperLeft = y > 0 && x >= channels ? decoded[(y - 1) * stride + x - channels] : 0;
      let predictor = 0;
      if (filter === 1) predictor = left;
      else if (filter === 2) predictor = up;
      else if (filter === 3) predictor = Math.floor((left + up) / 2);
      else if (filter === 4) predictor = paeth(left, up, upperLeft);
      decoded[y * stride + x] = (raw + predictor) & 0xff;
    }
  }
  const rgba = Buffer.alloc(width * height * 4);
  for (let pixel = 0; pixel < width * height; pixel += 1) {
    const src = pixel * channels;
    const dest = pixel * 4;
    rgba[dest] = decoded[src];
    rgba[dest + 1] = decoded[src + 1];
    rgba[dest + 2] = decoded[src + 2];
    rgba[dest + 3] = channels === 4 ? decoded[src + 3] : 255;
  }
  return { width, height, rgba };
}

function comparePngs(beforeBytes, afterBytes, channelThreshold) {
  const before = decodePngRgba(beforeBytes);
  const after = decodePngRgba(afterBytes);
  if (!before || !after || before.width !== after.width || before.height !== after.height) return null;
  const changed = Buffer.alloc(before.width * before.height);
  let changedPixels = 0;
  for (let index = 0; index < changed.length; index += 1) {
    const pixelOffset = index * 4;
    const differs = [0, 1, 2, 3].some((channel) => Math.abs(before.rgba[pixelOffset + channel] - after.rgba[pixelOffset + channel]) > channelThreshold);
    if (differs) {
      changed[index] = 1;
      changedPixels += 1;
    }
  }
  return {
    width: before.width,
    height: before.height,
    changedPixelRatio: changedPixels / changed.length,
    diffHash: sha256(changed),
  };
}

export function scenarioOperationMatchesControl(op, control) {
  const opcode = op[0];
  const text = op.map((part) => String(part)).join(" ");
  if (opcode === "tap" || opcode === "click-selector") {
    const interactiveKinds = ["button", "link", "switch", "checkbox", "radio", "tab", "menuitem"];
    return interactiveKinds.includes(control.kind)
      && typeof control.target === "string"
      && op[2] === control.target
      && Number(op[3] ?? 1) === 1;
  }
  const targetPresent = text.includes(control.target);
  if (!targetPresent) return false;
  if (["button", "switch", "checkbox", "tab", "menuitem", "link"].includes(control.kind)) {
    // Native <summary> disclosure controls are not consistently exposed as
    // accessible buttons in Chromium's AX tree. Allow a real DOM click only
    // when the scenario targets the exact inventoried selector, then require
    // a later independent assertion just like accessible clicks.
    if (opcode === "eval") {
      const exactSelectorClick = text.includes(`document.querySelector(${JSON.stringify(control.target)})`)
        && /\.click\s*\(\s*\)/.test(text);
      return control.kind === "button" && exactSelectorClick;
    }
    if (!CLICK_ACTIONS.has(opcode)) return false;
    if (opcode === "find") {
      const lower = text.toLowerCase();
      const role = control.kind === "button" ? "button" : control.kind;
      return lower.includes(role) && lower.includes("click");
    }
    return true;
  }
  if (["input", "textarea", "searchbox", "spinbutton"].includes(control.kind)) return INPUT_ACTIONS.has(opcode);
  if (["select", "combobox", "listbox"].includes(control.kind)) return opcode === "select" || opcode === "fill";
  return CLICK_ACTIONS.has(opcode) || INPUT_ACTIONS.has(opcode);
}

function validateFastCdpRun(run, root, field, issues, expectedCommitSha) {
  if (!run || typeof run !== "object" || Array.isArray(run)) {
    addIssue(issues, field, "must include an executed Fast CDP scenario and report");
    return null;
  }
  if (!COMMIT_RE.test(run.commitSha ?? "")) addIssue(issues, `${field}.commitSha`, "must identify the exact full source commit shown in the browser");
  if (expectedCommitSha && run.commitSha !== expectedCommitSha) addIssue(issues, `${field}.commitSha`, "does not match the required source commit");
  if (!Number.isFinite(Date.parse(run.executedAt ?? ""))) addIssue(issues, `${field}.executedAt`, "must be a valid timestamp");
  const scenario = readJsonEvidence(root, run.scenario, `${field}.scenario`, issues);
  const report = readJsonEvidence(root, run.report, `${field}.report`, issues);
  if (!scenario || !report) return null;
  if (!Array.isArray(scenario.operations)) {
    addIssue(issues, `${field}.scenario`, "must be a Fast CDP scenario object with an operations array");
    return null;
  }
  if (report.verdict !== "PASS" || report.error) addIssue(issues, `${field}.report`, "must be a clean PASS report with no run error");
  if (!COMMIT_RE.test(report.sourceCommitSha ?? "")) addIssue(issues, `${field}.report.sourceCommitSha`, "must independently identify the full Git commit served by the preview");
  if (report.sourceCommitSha !== run.commitSha) addIssue(issues, `${field}.report.sourceCommitSha`, "does not match the run's declared source commit");
  if (expectedCommitSha && report.sourceCommitSha !== expectedCommitSha) addIssue(issues, `${field}.report.sourceCommitSha`, "does not match the required source commit");
  if (report.sourceTreeClean !== true) addIssue(issues, `${field}.report.sourceTreeClean`, "the browser run must use a clean source worktree");
  if (report.completedOperations !== report.plannedOperations || !Number.isInteger(report.plannedOperations)) {
    addIssue(issues, `${field}.report`, "planned and completed operation counts must match");
  }
  const scenarioEvidence = readEvidence(root, run.scenario, `${field}.scenario`, []);
  if (scenarioEvidence) {
    const exactHash = sha256(scenarioEvidence.bytes);
    if (report.scenarioSha256 !== exactHash || !Object.values(report.sourceHashes ?? {}).includes(exactHash)) {
      addIssue(issues, `${field}.report`, "does not identify the exact scenario file hash");
    }
  }
  if (report.completedAt !== run.executedAt) addIssue(issues, `${field}.executedAt`, "must match the browser report completion timestamp");
  if (!Number.isInteger(report.browserErrorCount) || report.browserErrorCount !== 0 || (report.browserErrors?.length ?? 0) !== 0) {
    addIssue(issues, `${field}.report`, "must record zero uncaught browser errors");
  }
  const errorReceipt = report.receipts?.find((entry) => entry?.opcode === "errors");
  if (!errorReceipt || errorReceipt.value?.count !== 0) addIssue(issues, `${field}.report`, "must contain an executed zero-error browser receipt");
  return { ...run, commitSha: report.sourceCommitSha, scenario, report };
}

function viewportBeforeOperation(scenario, operationIndex) {
  return scenario.operations.slice(0, operationIndex).map((op) => op).reverse().find((op) => op?.[0] === "viewport" || (op?.[0] === "set" && op?.[1] === "viewport")) ?? null;
}

function viewportBeforeOperationIndex(scenario, operationIndex) {
  return scenario.operations.slice(0, operationIndex).findLastIndex((op) => op?.[0] === "viewport" || (op?.[0] === "set" && op?.[1] === "viewport"));
}

function viewportDimensions(operation) {
  if (operation?.[0] === "viewport") return { width: Number(operation[2]), height: Number(operation[3]), mode: operation[4] ?? "desktop" };
  if (operation?.[0] === "set" && operation?.[1] === "viewport") return { width: Number(operation[2]), height: Number(operation[3]), mode: "desktop" };
  return null;
}

function validateViewport(run, operationIndex, viewport, field, issues) {
  const viewportIndex = viewportBeforeOperationIndex(run.scenario, operationIndex);
  const operation = viewportBeforeOperation(run.scenario, operationIndex);
  const dimensions = viewportDimensions(operation);
  if (!Number.isInteger(viewportIndex) || viewportIndex < 0 || !dimensions
    || !Number.isInteger(dimensions.width) || !Number.isInteger(dimensions.height)) {
    addIssue(issues, field, "must follow a valid explicit responsive viewport operation");
    return null;
  }

  const viewportReceipt = getReceipt(run.report, viewportIndex, field, issues);
  const receiptValue = viewportReceipt?.value;
  if (viewportReceipt && (receiptValue?.width !== dimensions.width || receiptValue?.height !== dimensions.height)) {
    addIssue(issues, field, "viewport receipt dimensions do not match the declared scenario dimensions");
  }
  if (viewport === "desktop" && dimensions.width < DESKTOP_MIN_WIDTH) addIssue(issues, field, "was not executed at the declared desktop width");
  if (viewport === "tablet" && (dimensions.width < TABLET_MIN_WIDTH || dimensions.width > TABLET_MAX_WIDTH)) addIssue(issues, field, "was not executed at the declared tablet width");
  return dimensions;
}

function validateInventory(run, operationIndex, surface, viewport, expectedControls, field, issues, compareExpected) {
  const op = getOperation(run.scenario, operationIndex, `${field}.operationIndex`, issues);
  const receipt = getReceipt(run.report, operationIndex, `${field}.operationIndex`, issues);
  const source = op?.map((part) => String(part)).join(" ") ?? "";
  const exactSurfaceSelector = `[data-topic-proof-surface="${surface.id}"]`;
  if (op && (op[0] !== "eval" || !source.includes("document.querySelector") || !source.includes(exactSurfaceSelector)
    || !source.includes("root.matches(selector)") || !source.includes("root.querySelectorAll(selector)")
    || !source.includes("data-topic-control-id") || !source.includes("untaggedCount")
    || !source.includes(TOPIC_PROOF_CONTROL_SELECTOR) || !source.includes("getClientRects") || !source.includes("getComputedStyle"))) {
    addIssue(issues, `${field}.operationIndex`, "must select the exact declared surface root, include it if interactive, then inventory every visible interactive descendant and count controls without stable IDs");
  }
  const value = receipt?.value;
  const controls = value?.controls;
  if (!Array.isArray(controls)) {
    addIssue(issues, `${field}.operationIndex`, "must return the executed visible-control inventory");
    return;
  }
  if (value.surfaceId !== surface.id || value.surfaceFound !== true) addIssue(issues, `${field}.operationIndex`, "must confirm the exact declared surface root exists in the executed DOM");
  if (value.untaggedCount !== 0) addIssue(issues, `${field}.operationIndex`, "found visible interactive controls without stable IDs");
  const ids = controls.map((control) => control?.id);
  if (ids.some((id) => !nonEmpty(id)) || new Set(ids).size !== ids.length) addIssue(issues, `${field}.operationIndex`, "contains missing or duplicate control IDs");
  for (const live of controls) {
    if (!CONTROL_KINDS.has(live?.kind) || !nonEmpty(live?.label) || live?.visible !== true || typeof live?.disabled !== "boolean") {
      addIssue(issues, `${field}.operationIndex`, `control ${live?.id ?? "(missing ID)"} must report kind, label, visible=true and its actual disabled state`);
    }
  }
  const liveIds = [...ids].sort();
  if (compareExpected) {
    const expectedIds = expectedControls.map((control) => control.id).sort();
    if (JSON.stringify(liveIds) !== JSON.stringify(expectedIds)) addIssue(issues, `${field}.operationIndex`, `${viewport} visible DOM inventory does not exactly match the declared expected controls`);
    const expectedById = new Map(expectedControls.map((control) => [control.id, control]));
    for (const live of controls) {
      const expected = expectedById.get(live?.id);
      if (expected && (expected.kind !== live.kind || expected.label !== live.label || expected.disabled !== live.disabled)) {
        addIssue(issues, `${field}.operationIndex`, `control ${live.id} kind, label or disabled state differs from the live DOM`);
      }
    }
  }
  validateViewport(run, operationIndex, viewport, `${field}.operationIndex`, issues);
}

function validateBrowserSnapshot(snapshot, field, run, expectedCommitSha, surface, inventoryIndex, root, issues) {
  if (snapshot.sourceCommitSha !== expectedCommitSha) addIssue(issues, `${field}.sourceCommitSha`, "does not match the baseline/current source commit for this snapshot phase");
  if (snapshot.capturedAt !== run.executedAt) addIssue(issues, `${field}.capturedAt`, "must match the executed browser run; older/stale screenshots are rejected");
  if (!Number.isInteger(snapshot.width) || !Number.isInteger(snapshot.height) || snapshot.width < 1 || snapshot.height < 1) addIssue(issues, field, "must record positive viewport dimensions");
  if (snapshot.viewport === "desktop" && snapshot.width < DESKTOP_MIN_WIDTH) addIssue(issues, field, "desktop viewport is too narrow");
  if (snapshot.viewport === "tablet" && (snapshot.width < TABLET_MIN_WIDTH || snapshot.width > TABLET_MAX_WIDTH)) addIssue(issues, field, "tablet viewport must be between 601px and 1023px wide");
  const image = readEvidence(root, snapshot, field, issues);
  if (image) {
    const decoded = decodePngRgba(image.bytes);
    if (!decoded) addIssue(issues, field, "must be a valid non-interlaced 8-bit RGB/RGBA PNG screenshot");
    else if (decoded.width !== snapshot.width || decoded.height !== snapshot.height) addIssue(issues, field, "PNG dimensions do not match the recorded viewport size");
  }
  const layoutOp = getOperation(run.scenario, snapshot.layoutCheckOperationIndex, `${field}.layoutCheckOperationIndex`, issues);
  const layoutReceipt = getReceipt(run.report, snapshot.layoutCheckOperationIndex, `${field}.layoutCheckOperationIndex`, issues);
  const layoutSource = layoutOp?.map(String).join(" ") ?? "";
  const exactSurfaceSelector = `[data-topic-proof-surface="${surface.id}"]`;
  if (layoutOp && (layoutOp[0] !== "eval" || !layoutSource.includes("document.querySelector") || !layoutSource.includes(exactSurfaceSelector)
    || !layoutSource.includes("getBoundingClientRect") || !layoutSource.includes("scrollWidth") || !layoutSource.includes("clientWidth")
    || !layoutSource.includes("scrollHeight") || !layoutSource.includes("clientHeight") || !layoutSource.includes("innerWidth")
    || !layoutSource.includes("surfaceClipped"))) {
    addIssue(issues, `${field}.layoutCheckOperationIndex`, "must measure viewport overflow and clipping inside the exact declared surface root");
  }
  const layout = layoutReceipt?.value;
  if (!layout || layout.surfaceId !== surface.id || layout.surfaceFound !== true || layout.surfaceClipped !== false
    || layout.horizontalOverflow !== false || layout.viewportWidth !== snapshot.width || layout.viewportHeight !== snapshot.height
    || !Number.isFinite(layout.documentWidth) || layout.documentWidth > snapshot.width) {
    addIssue(issues, `${field}.layoutCheckOperationIndex`, "must report the exact surface, matching viewport dimensions, no horizontal overflow, and no clipped surface content");
  }
  const screenshotIndex = snapshot.screenshotOperationIndex;
  const screenshotOp = getOperation(run.scenario, screenshotIndex, `${field}.screenshotOperationIndex`, issues);
  const screenshotReceipt = getReceipt(run.report, screenshotIndex, `${field}.screenshotOperationIndex`, issues);
  if (screenshotOp && (screenshotOp[0] !== "screenshot" || !screenshotOp.map(String).join(" ").includes(basename(snapshot.path ?? "")))) addIssue(issues, `${field}.screenshotOperationIndex`, "does not capture the referenced screenshot");
  const reportScreenshot = run.report.screenshots?.find((entry) => basename(entry?.file ?? "") === basename(snapshot.path ?? ""));
  if (!reportScreenshot || reportScreenshot.sha256 !== snapshot.sha256 || screenshotReceipt?.value?.sha256 !== snapshot.sha256) addIssue(issues, field, "screenshot is not hash-locked to the executed browser report");
  if (Number.isInteger(screenshotIndex) && Number.isInteger(snapshot.layoutCheckOperationIndex) && screenshotIndex <= snapshot.layoutCheckOperationIndex) addIssue(issues, field, "screenshot must follow its responsive layout measurement");
  const dimensions = validateViewport(run, screenshotIndex, snapshot.viewport, field, issues);
  if (!dimensions || dimensions.width !== snapshot.width || dimensions.height !== snapshot.height) addIssue(issues, field, "scenario viewport does not match the captured screenshot dimensions");
  if (Number.isInteger(inventoryIndex) && inventoryIndex >= screenshotIndex) addIssue(issues, field, "screenshot must follow its visible-control inventory");
}

function validateConditionalControl(run, surface, conditional, baseControls, topicId, field, assertionIndices, issues) {
  const topic = findRegistryTopic(topicId);
  const registryControl = topic?.conditionalBrowserControlInventory?.find((entry) => entry.stableControlId === conditional?.id);
  if (!registryControl) addIssue(issues, `${field}.id`, "must match an exact conditional control in the topic registry");
  else {
    const expectedKind = registryControl.controlKind === "button-or-menu-action" ? new Set(["button", "menuitem"]) : new Set([registryControl.controlKind]);
    if (!expectedKind.has(conditional.kind)) addIssue(issues, `${field}.kind`, "does not match the registered conditional control kind");
    if (conditional.label !== registryControl.visibleLabel) addIssue(issues, `${field}.label`, "does not match the registered conditional control label");
    if (conditional.expectedState !== registryControl.expectedObservableResult) addIssue(issues, `${field}.expectedState`, "does not match the registered conditional control result");
    if (conditional.condition !== registryControl.visibilityCondition) addIssue(issues, `${field}.condition`, "must preserve the exact registered visibility condition");
    if (conditional.surface !== registryControl.surface || conditional.scenarioId !== registryControl.scenarioId) addIssue(issues, field, "must preserve the registered conditional surface and scenario ID");
    if (conditional.target !== registryControl.visibleLabel) addIssue(issues, `${field}.target`, "must use the registered accessible target label");
    if (conditional.selector !== registryControl.selector) addIssue(issues, `${field}.selector`, "must use the exact registered stable-ID selector");
    const registeredDisabledIds = registryControl.failureDisabledControlIds;
    const recordedDisabledIds = conditional.failureDisabledControlIds;
    if (!Array.isArray(registeredDisabledIds) || registeredDisabledIds.length === 0 || registeredDisabledIds.some((id) => !nonEmpty(id)) || new Set(registeredDisabledIds).size !== registeredDisabledIds.length) {
      addIssue(issues, `${field}.failureDisabledControlIds`, "the registry must declare a nonempty, duplicate-free set of controls disabled by this failure state");
    }
    if (!Array.isArray(recordedDisabledIds) || JSON.stringify([...recordedDisabledIds].sort()) !== JSON.stringify([...(registeredDisabledIds ?? [])].sort())) {
      addIssue(issues, `${field}.failureDisabledControlIds`, "must exactly match the conditional control's registry-declared failureDisabledControlIds");
    }
  }

  if (!TOPIC_ID_RE.test(conditional?.id ?? "")) addIssue(issues, `${field}.id`, "must be a stable typed control ID");
  if (conditional?.actionable !== true || conditional?.disabled !== false) addIssue(issues, field, "conditional recovery control must be enabled and actionable in its declared failure state");
  if (!nonEmpty(conditional?.activationMarker)) addIssue(issues, `${field}.activationMarker`, "must identify the synthetic failure branch in the executed trigger operation");
  if (!nonEmpty(conditional?.activationExpectedState)) addIssue(issues, `${field}.activationExpectedState`, "must name the independently asserted failure state");
  if (!nonEmpty(conditional?.blobCaptureExpectedState)) addIssue(issues, `${field}.blobCaptureExpectedState`, "must name the independently asserted in-memory export result");
  if (!Array.isArray(conditional?.failureDisabledControlIds) || conditional.failureDisabledControlIds.length === 0 || conditional.failureDisabledControlIds.some((id) => !nonEmpty(id)) || new Set(conditional.failureDisabledControlIds).size !== conditional.failureDisabledControlIds.length) {
    addIssue(issues, `${field}.failureDisabledControlIds`, "must identify each declared base control disabled by the synthetic failure state exactly once");
  }
  const failureDisabledIds = new Set(conditional?.failureDisabledControlIds ?? []);
  for (const id of failureDisabledIds) if (!baseControls.some((control) => control.id === id)) addIssue(issues, `${field}.failureDisabledControlIds`, `disabled control ${id} is not in this surface's base control inventory`);
  const visibleViewports = conditional?.visibleViewports;
  if (!Array.isArray(visibleViewports) || visibleViewports.length === 0 || visibleViewports.some((viewport) => !REQUIRED_VIEWPORTS.includes(viewport)) || new Set(visibleViewports).size !== visibleViewports.length) {
    addIssue(issues, `${field}.visibleViewports`, "must list each desktop or tablet viewport where the failure-state control appears");
  }

  const checks = conditional?.checks;
  if (!Array.isArray(checks)) addIssue(issues, `${field}.checks`, "must exercise the synthetic failure state and export action at every declared viewport");
  const seenViewports = new Set();
  const allowedControl = {
    id: conditional?.id,
    kind: conditional?.kind,
    label: conditional?.label,
    target: conditional?.target,
    expectedState: conditional?.expectedState,
    actionable: conditional?.actionable,
    disabled: conditional?.disabled,
    visibleViewports,
  };
  for (const [index, check] of (checks ?? []).entries()) {
    const cf = `${field}.checks[${index}]`;
    const viewport = check?.viewport;
    if (!visibleViewports?.includes(viewport)) addIssue(issues, `${cf}.viewport`, "must be one of this conditional control's visible viewports");
    if (seenViewports.has(viewport)) addIssue(issues, `${cf}.viewport`, "conditional state can be proved only once per viewport");
    seenViewports.add(viewport);

    const normalInventoryIndex = check?.normalStateInventoryOperationIndex;
    const regularChecks = (surface.checks ?? []).filter((entry) => entry.viewport === viewport);
    const latestRegularAssertion = Math.max(-1, ...regularChecks.map((entry) => entry.stateAssertionOperationIndex).filter(Number.isInteger));
    if (!Number.isInteger(normalInventoryIndex) || normalInventoryIndex <= latestRegularAssertion) addIssue(issues, `${cf}.normalStateInventoryOperationIndex`, "must capture the enabled normal state after all ordinary control tests for this viewport");
    if (Number.isInteger(check?.triggerOperationIndex) && normalInventoryIndex >= check.triggerOperationIndex) addIssue(issues, `${cf}.normalStateInventoryOperationIndex`, "must occur before the failure trigger");
    const normalControls = baseControls.filter((control) => control.visibleViewports?.includes(viewport));
    validateInventory(run, normalInventoryIndex, surface, viewport, normalControls, `${cf}.normalStateInventory`, issues, true);
    const normalReceipt = getReceipt(run.report, normalInventoryIndex, `${cf}.normalStateInventoryOperationIndex`, issues);
    const normalInventoryControls = new Map((normalReceipt?.value?.controls ?? []).map((control) => [control.id, control]));
    for (const disabledId of failureDisabledIds) {
      if (!normalControls.some((control) => control.id === disabledId)) addIssue(issues, `${cf}.normalStateInventory`, `declared failure-disabled control ${disabledId} is not visible in this viewport's normal state`);
      if (normalInventoryControls.get(disabledId)?.disabled !== false) addIssue(issues, `${cf}.normalStateInventory`, `failure-disabled control ${disabledId} must be enabled in the immediately preceding normal state`);
    }

    const trigger = getOperation(run.scenario, check?.triggerOperationIndex, `${cf}.triggerOperationIndex`, issues);
    const triggerReceipt = getReceipt(run.report, check?.triggerOperationIndex, `${cf}.triggerOperationIndex`, issues);
    const triggerSource = trigger?.map(String).join(" ") ?? "";
    if (trigger?.[0] !== "eval" || !triggerSource.includes(conditional.activationMarker)) addIssue(issues, `${cf}.triggerOperationIndex`, "must execute the declared synthetic draft-save failure marker");
    if (triggerReceipt && triggerReceipt.opcode !== trigger?.[0]) addIssue(issues, `${cf}.triggerOperationIndex`, "receipt opcode does not match the synthetic failure trigger");
    validateViewport(run, check?.triggerOperationIndex, viewport, `${cf}.triggerOperationIndex`, issues);

    const triggerAssertIndex = check?.triggerStateAssertionOperationIndex;
    if (!Number.isInteger(triggerAssertIndex) || triggerAssertIndex <= check?.triggerOperationIndex) addIssue(issues, `${cf}.triggerStateAssertionOperationIndex`, "must independently assert the synthetic failure state after activation");
    else {
      assertReceipt(run.report, run.scenario, triggerAssertIndex, `${cf}.triggerStateAssertionOperationIndex`, issues);
      const assertion = run.scenario.operations?.[triggerAssertIndex];
      const source = assertion?.map(String).join(" ") ?? "";
      if (!source.includes(conditional.activationExpectedState)) addIssue(issues, `${cf}.triggerStateAssertionOperationIndex`, "must assert the declared failure-state evidence");
      if (assertionIndices.has(triggerAssertIndex)) addIssue(issues, `${cf}.triggerStateAssertionOperationIndex`, "must be unique to this conditional control proof");
      assertionIndices.add(triggerAssertIndex);
    }

    if (check?.inventoryOperationIndex <= triggerAssertIndex) addIssue(issues, `${cf}.inventoryOperationIndex`, "must inventory the conditional control only after the failure state has been asserted");
    const failureBaseControls = normalControls.map((control) => {
      const normal = normalInventoryControls.get(control.id);
      return { ...control, disabled: failureDisabledIds.has(control.id) ? true : normal?.disabled ?? control.disabled };
    });
    validateInventory(run, check?.inventoryOperationIndex, surface, viewport,
      [...failureBaseControls, allowedControl],
      `${cf}.inventory`, issues, true);

    if (check?.actionOperationIndex <= check?.inventoryOperationIndex) addIssue(issues, `${cf}.actionOperationIndex`, "must click after the isolated conditional-state inventory");
    const action = getOperation(run.scenario, check?.actionOperationIndex, `${cf}.actionOperationIndex`, issues);
    const actionReceipt = getReceipt(run.report, check?.actionOperationIndex, `${cf}.actionOperationIndex`, issues);
    if (action && (action?.[0] !== "click-selector" || action?.[2] !== conditional.selector || Number(action?.[3] ?? 1) !== 1)) {
      addIssue(issues, `${cf}.actionOperationIndex`, "must use one physical pointer click on the exact registered stable-ID selector");
    }
    if (action && actionReceipt && actionReceipt.opcode !== action[0]) addIssue(issues, `${cf}.actionOperationIndex`, "receipt opcode does not match the conditional control action");
    if (actionReceipt && (actionReceipt.value?.selector !== conditional.selector || actionReceipt.value?.method !== "Input.dispatchMouseEvent" || actionReceipt.value?.label !== conditional.label)) {
      addIssue(issues, `${cf}.actionOperationIndex`, "must prove an exact registered selector, physical mouse input, and matching visible label");
    }
    validateViewport(run, check?.actionOperationIndex, viewport, `${cf}.actionOperationIndex`, issues);

    const actionAssertIndex = check?.stateAssertionOperationIndex;
    if (!Number.isInteger(actionAssertIndex) || actionAssertIndex <= check?.actionOperationIndex) addIssue(issues, `${cf}.stateAssertionOperationIndex`, "must be a later independent assertion of the conditional action result");
    else {
      assertReceipt(run.report, run.scenario, actionAssertIndex, `${cf}.stateAssertionOperationIndex`, issues);
      const assertion = run.scenario.operations?.[actionAssertIndex];
      if (!assertion?.map(String).join(" ").includes(conditional.expectedState)) addIssue(issues, `${cf}.stateAssertionOperationIndex`, "must assert the registered observable result of the conditional control");
      if (assertionIndices.has(actionAssertIndex)) addIssue(issues, `${cf}.stateAssertionOperationIndex`, "must be unique to this conditional control proof");
      assertionIndices.add(actionAssertIndex);
    }

    const captureIndex = check?.blobCaptureOperationIndex;
    if (captureIndex <= check?.actionOperationIndex) addIssue(issues, `${cf}.blobCaptureOperationIndex`, "must capture the generated export after clicking the conditional control");
    const capture = getOperation(run.scenario, captureIndex, `${cf}.blobCaptureOperationIndex`, issues);
    const captureReceipt = getReceipt(run.report, captureIndex, `${cf}.blobCaptureOperationIndex`, issues);
    const captureSource = capture?.map(String).join(" ") ?? "";
    if (capture?.[0] !== "eval" || !captureSource.includes("window.__topicProofCapturedBlob") || !captureSource.includes(".text()")) {
      addIssue(issues, `${cf}.blobCaptureOperationIndex`, "must read the generated Blob text in memory without invoking a download");
    }
    if (captureReceipt && captureReceipt.opcode !== capture?.[0]) addIssue(issues, `${cf}.blobCaptureOperationIndex`, "receipt opcode does not match the in-memory Blob capture");
    const captureValue = captureReceipt?.value;
    if (captureValue?.captureMode !== "in-memory" || typeof captureValue?.blobText !== "string" || captureValue?.blobText.length === 0 || captureValue?.downloadCount !== 0) {
      addIssue(issues, `${cf}.blobCaptureOperationIndex`, "must retain non-empty Blob text in memory and prove zero browser downloads");
    }
    validateViewport(run, captureIndex, viewport, `${cf}.blobCaptureOperationIndex`, issues);

    const blobAssertionIndex = check?.blobCaptureAssertionOperationIndex;
    if (!Number.isInteger(blobAssertionIndex) || blobAssertionIndex <= captureIndex) addIssue(issues, `${cf}.blobCaptureAssertionOperationIndex`, "must be a later independent Blob-content/download assertion");
    else {
      assertReceipt(run.report, run.scenario, blobAssertionIndex, `${cf}.blobCaptureAssertionOperationIndex`, issues);
      const assertion = run.scenario.operations?.[blobAssertionIndex];
      const source = assertion?.map(String).join(" ") ?? "";
      if (!source.includes(conditional.blobCaptureExpectedState) || !source.includes("window.__topicProofCapturedBlob") || !source.includes("downloadCount")) {
        addIssue(issues, `${cf}.blobCaptureAssertionOperationIndex`, "must independently assert the captured Blob contents and zero-download result");
      }
      if (assertionIndices.has(blobAssertionIndex)) addIssue(issues, `${cf}.blobCaptureAssertionOperationIndex`, "must be unique to this conditional control proof");
      assertionIndices.add(blobAssertionIndex);
    }
  }
  for (const viewport of visibleViewports ?? []) if (!seenViewports.has(viewport)) addIssue(issues, `${field}.checks`, `conditional control is missing its failure-state, click, and Blob-content proof on ${viewport}`);
  for (const viewport of seenViewports) if (!visibleViewports?.includes(viewport)) addIssue(issues, `${field}.checks`, `unexpected conditional-control viewport ${viewport}`);
}

function validateBrowser(record, root, context, issues) {
  const browser = record.browser;
  if (!browser || typeof browser !== "object" || Array.isArray(browser)) {
    addIssue(issues, "browser", "is required");
    return null;
  }
  const current = validateFastCdpRun({ commitSha: record.commitSha, executedAt: browser.executedAt, scenario: browser.scenario, report: browser.report }, root, "browser.current", issues, record.commitSha);
  const baseline = validateFastCdpRun(browser.baseline, root, "browser.baseline", issues, browser.baseline?.commitSha);
  if (baseline) {
    if (!COMMIT_RE.test(baseline.commitSha ?? "")) addIssue(issues, "browser.baseline.commitSha", "must be a full baseline commit SHA");
    if (baseline.commitSha === record.commitSha) addIssue(issues, "browser.baseline.commitSha", "must identify the pre-change baseline commit, not the implementation commit");
    else if (typeof context.isAncestor !== "function") addIssue(issues, "browser.baseline.commitSha", "cannot be accepted without verifying its ancestry in Git");
    else if (!context.isAncestor(baseline.commitSha, record.commitSha)) addIssue(issues, "browser.baseline.commitSha", "must be an ancestor of the topic implementation commit");
    if (current && Date.parse(baseline.executedAt) >= Date.parse(current.executedAt)) addIssue(issues, "browser.baseline.executedAt", "baseline screenshots must predate the current implementation run");
    if (Number.isFinite(Date.parse(context.commitDate ?? "")) && Date.parse(baseline.executedAt) >= Date.parse(context.commitDate)) addIssue(issues, "browser.baseline.executedAt", "baseline run must predate the topic implementation commit");
    const baselineCommitDate = context.readCommitDate?.(baseline.commitSha);
    if (typeof context.readCommitDate !== "function") addIssue(issues, "browser.baseline.commitSha", "cannot verify that its source commit predates the baseline capture");
    if (baselineCommitDate && Date.parse(baseline.executedAt) < Date.parse(baselineCommitDate)) addIssue(issues, "browser.baseline.executedAt", "baseline run predates the source commit it claims to capture");
  }
  if (!Number.isInteger(browser.consoleErrorCount) || browser.consoleErrorCount !== 0 || current?.report?.browserErrorCount !== 0 || (current?.report?.browserErrors?.length ?? 0) !== 0) {
    addIssue(issues, "browser.consoleErrorCount", "must be zero in both the record and current executed browser report");
  }
  if (!current || !baseline) return null;

  const topicDetailField = "browser.topicDetailAssertionOperationIndex";
  assertReceipt(current.report, current.scenario, browser.topicDetailAssertionOperationIndex, topicDetailField, issues);
  const topicDetailAssertion = current.scenario.operations?.[browser.topicDetailAssertionOperationIndex];
  const topicDetailSource = topicDetailAssertion?.map(String).join(" ") ?? "";
  for (const [key, value] of [["id", record.topic?.id], ["industryCode", record.topic?.industryCode], ["title", record.topic?.title]]) {
    if (!nonEmpty(value) || !topicDetailSource.includes(value)) addIssue(issues, topicDetailField, `must visibly assert the exact registry topic ${key}`);
  }
  if (!topicDetailSource.includes("getClientRects") || !topicDetailSource.includes("getComputedStyle") || (!topicDetailSource.includes("innerText") && !topicDetailSource.includes("textContent"))) {
    addIssue(issues, topicDetailField, "must assert the topic detail is visible in the DOM and shows its registry identity");
  }

  const surfaces = browser.controlSurfaces;
  const surfaceIds = new Set();
  const controlInventoryOps = new Map();
  if (!Array.isArray(surfaces) || surfaces.length === 0) addIssue(issues, "browser.controlSurfaces", "at least one changed UI surface inventory is required");
  else surfaces.forEach((surface, surfaceIndex) => {
    const field = `browser.controlSurfaces[${surfaceIndex}]`;
    if (!surface || !TOPIC_ID_RE.test(surface.id ?? "")) addIssue(issues, `${field}.id`, "must be a stable typed surface ID");
    if (surface?.id && !String(surface.id).startsWith(`${record.topic?.industryCode}.`)) addIssue(issues, `${field}.id`, "must belong to the topic's industry namespace");
    if (surfaceIds.has(surface.id)) addIssue(issues, `${field}.id`, "is duplicated");
    surfaceIds.add(surface.id);
    if (!Array.isArray(surface.expectedControls)) addIssue(issues, `${field}.expectedControls`, "must list every visible interactive control after the change");
    const controls = surface.expectedControls ?? [];
    const controlsById = new Map();
    for (const [controlIndex, control] of controls.entries()) {
      const cf = `${field}.expectedControls[${controlIndex}]`;
      if (!control || !TOPIC_ID_RE.test(control.id ?? "")) addIssue(issues, `${cf}.id`, "must be a stable typed control ID");
      if (control?.id && !String(control.id).startsWith(`${record.topic?.industryCode}.`) && !findRegistryTopic(record.topic?.id)?.browserControlInventory?.some((entry) => entry.stableControlId === control.id)) addIssue(issues, `${cf}.id`, "must belong to the topic industry namespace or exactly match its stable registry control ID");
      if (!CONTROL_KINDS.has(control?.kind)) addIssue(issues, `${cf}.kind`, "is not a supported interactive control kind");
      if (!nonEmpty(control?.label)) addIssue(issues, `${cf}.label`, "is required and cannot be a placeholder");
      if (!Array.isArray(control?.visibleViewports) || control.visibleViewports.length === 0 || control.visibleViewports.some((viewport) => !REQUIRED_VIEWPORTS.includes(viewport)) || new Set(control?.visibleViewports ?? []).size !== (control?.visibleViewports ?? []).length) addIssue(issues, `${cf}.visibleViewports`, "must list each desktop or tablet viewport in which the control is visible");
      if (typeof control?.actionable !== "boolean" || typeof control?.disabled !== "boolean") addIssue(issues, cf, "must explicitly declare actionable and disabled state");
      if (control?.actionable && control?.disabled) addIssue(issues, cf, "a disabled control cannot be declared actionable");
      if (control?.actionable) {
        for (const key of ["target", "expectedState"]) if (!nonEmpty(control?.[key])) addIssue(issues, `${cf}.${key}`, "is required for an actionable control and cannot be a placeholder");
      } else if (!nonEmpty(control?.nonActionReason)) addIssue(issues, `${cf}.nonActionReason`, "disabled or non-action controls must state why no click test applies");
      if (control?.disabled && !nonEmpty(control?.disabledReason)) addIssue(issues, `${cf}.disabledReason`, "every disabled control needs an explicit reason");
      if (controlsById.has(control?.id)) addIssue(issues, `${cf}.id`, "is duplicated within the surface");
      controlsById.set(control?.id, control);
    }

    const inventories = surface.inventories;
    if (!Array.isArray(inventories)) addIssue(issues, `${field}.inventories`, "must inventory visible controls before and after on desktop and tablet");
    const inventoryViewports = new Set();
    for (const [inventoryIndex, inventory] of (inventories ?? []).entries()) {
      const inf = `${field}.inventories[${inventoryIndex}]`;
      const viewport = inventory?.viewport;
      if (!REQUIRED_VIEWPORTS.includes(viewport)) addIssue(issues, `${inf}.viewport`, "must be desktop or tablet");
      if (inventoryViewports.has(viewport)) addIssue(issues, `${inf}.viewport`, "must be inventoried once per viewport");
      inventoryViewports.add(viewport);
      validateInventory(baseline, inventory?.baselineOperationIndex, surface, viewport, [], `${inf}.baseline`, issues, false);
      validateInventory(current, inventory?.operationIndex, surface, viewport, controls.filter((control) => control.visibleViewports?.includes(viewport)), `${inf}.current`, issues, true);
      controlInventoryOps.set(`${surface.id}:${viewport}`, inventory?.operationIndex);
    }
    for (const viewport of REQUIRED_VIEWPORTS) if (!inventoryViewports.has(viewport)) addIssue(issues, `${field}.inventories`, `missing ${viewport} before/after DOM inventory`);

    const checks = surface.checks;
    if (!Array.isArray(checks)) addIssue(issues, `${field}.checks`, "must exercise every enabled visible control per viewport");
    const checkedKeys = new Set();
    const assertionIndices = new Set();
    for (const [checkIndex, check] of (checks ?? []).entries()) {
      const cf = `${field}.checks[${checkIndex}]`;
      const control = controlsById.get(check?.controlId);
      const viewport = check?.viewport;
      const key = `${check?.controlId}:${viewport}`;
      if (!control) addIssue(issues, `${cf}.controlId`, "does not match an expected visible control");
      if (!control?.actionable || control?.disabled) addIssue(issues, cf, "disabled/non-action controls cannot have a click check");
      if (!control?.visibleViewports?.includes(viewport)) addIssue(issues, `${cf}.viewport`, "control is not visible in this viewport");
      if (checkedKeys.has(key)) addIssue(issues, cf, "duplicates a control test for this viewport");
      checkedKeys.add(key);
      const inventoryIndex = controlInventoryOps.get(`${surface.id}:${viewport}`);
      if (Number.isInteger(inventoryIndex) && check?.actionOperationIndex <= inventoryIndex) addIssue(issues, `${cf}.actionOperationIndex`, "must run after the exact viewport's current visible-control inventory");
      const action = getOperation(current.scenario, check?.actionOperationIndex, `${cf}.actionOperationIndex`, issues);
      const actionReceipt = getReceipt(current.report, check?.actionOperationIndex, `${cf}.actionOperationIndex`, issues);
      const registryControl = findRegistryControl(record.topic?.id, check?.controlId);
      const requiresWorksheetToggle = registryControl?.action === "toggle-worksheet";
      if (action && control && !scenarioOperationMatchesControl(action, control)) addIssue(issues, `${cf}.actionOperationIndex`, "does not perform the declared action on this exact control");
      if (action && actionReceipt && actionReceipt.opcode !== action[0]) addIssue(issues, `${cf}.actionOperationIndex`, "receipt opcode does not match the scenario action");
      if (action?.[0] === "click-selector" && actionReceipt && (actionReceipt.value?.selector !== action[2] || actionReceipt.value?.count !== 1 || actionReceipt.value?.method !== "Input.dispatchMouseEvent" || actionReceipt.value?.label !== control?.label)) {
        addIssue(issues, `${cf}.actionOperationIndex`, "must prove one physical pointer click on the exact stable-ID control with its visible label");
      }
      if (action?.[0] === "tap" && actionReceipt && (actionReceipt.value?.selector !== action[2] || actionReceipt.value?.count !== 1 || actionReceipt.value?.method !== "Input.dispatchTouchEvent" || actionReceipt.value?.label !== control?.label)) {
        addIssue(issues, `${cf}.actionOperationIndex`, "must prove one physical touch tap on the exact stable-ID control with its visible label");
      }
      if (control?.kind === "link") {
        const baselineIndex = check?.popupBaselineOperationIndex;
        const openIndex = check?.popupOpenOperationIndex;
        const closeIndex = check?.popupCloseOperationIndex;
        const expectedHref = control.expectedHref;
        let expectedUrl = "";
        try {
          const start = current.scenario.operations?.find((operation) => operation?.[0] === "navigate" && typeof operation?.[2] === "string")?.[2];
          if (!nonEmpty(expectedHref) || !nonEmpty(start)) throw new Error("missing expected link or isolated preview origin");
          expectedUrl = new URL(expectedHref, start).href;
        } catch {
          addIssue(issues, `${cf}.popupExpectedUrl`, "must resolve the link's registry href against the isolated preview URL");
        }
        const before = getOperation(current.scenario, baselineIndex, `${cf}.popupBaselineOperationIndex`, issues);
        const beforeReceipt = getReceipt(current.report, baselineIndex, `${cf}.popupBaselineOperationIndex`, issues);
        const open = getOperation(current.scenario, openIndex, `${cf}.popupOpenOperationIndex`, issues);
        const openReceipt = getReceipt(current.report, openIndex, `${cf}.popupOpenOperationIndex`, issues);
        const close = getOperation(current.scenario, closeIndex, `${cf}.popupCloseOperationIndex`, issues);
        const closeReceipt = getReceipt(current.report, closeIndex, `${cf}.popupCloseOperationIndex`, issues);
        let expectedOrigin = "";
        try { expectedOrigin = new URL(expectedUrl).origin; } catch { /* reported above */ }
        if (!Number.isInteger(baselineIndex) || baselineIndex >= check?.actionOperationIndex || before?.[0] !== "target-list") addIssue(issues, `${cf}.popupBaselineOperationIndex`, "must capture the isolated browser target IDs before clicking this reference");
        if (!Array.isArray(beforeReceipt?.value?.targets)) addIssue(issues, `${cf}.popupBaselineOperationIndex`, "must record target IDs in this isolated browser context");
        if (!Number.isInteger(openIndex) || openIndex <= check?.actionOperationIndex || open?.[0] !== "target-wait" || open?.[2] !== expectedOrigin) addIssue(issues, `${cf}.popupOpenOperationIndex`, "must wait for the new reference tab at the exact expected origin after the click");
        const opened = openReceipt?.value;
        if (!opened?.scenarioCreated || !nonEmpty(opened?.targetId) || !nonEmpty(opened?.url) || (() => { try { return new URL(opened.url).origin !== expectedOrigin; } catch { return true; } })()) addIssue(issues, `${cf}.popupOpenOperationIndex`, "must prove a newly created page in this isolated context opened at the exact reference origin");
        if (Array.isArray(beforeReceipt?.value?.targets) && opened?.targetId && beforeReceipt.value.targets.some((target) => target?.targetId === opened.targetId)) addIssue(issues, `${cf}.popupOpenOperationIndex`, "must prove the new tab target did not exist before the link click");
        if (!Number.isInteger(closeIndex) || closeIndex <= openIndex || close?.[0] !== "target-close-origin" || close?.[2] !== expectedOrigin || closeIndex >= check?.stateAssertionOperationIndex) addIssue(issues, `${cf}.popupCloseOperationIndex`, "must close the uniquely observed reference tab before the independent link assertion");
        if (closeReceipt?.value?.closed !== true || closeReceipt?.value?.targetId !== opened?.targetId || closeReceipt?.value?.url !== opened?.url) addIssue(issues, `${cf}.popupCloseOperationIndex`, "must prove the same exact new reference tab was closed");
        const assertion = getOperation(current.scenario, check?.stateAssertionOperationIndex, `${cf}.stateAssertionOperationIndex`, issues);
        if (assertion && (!assertion.map(String).join(" ").includes(expectedUrl) || !assertion.map(String).join(" ").includes(expectedHref))) addIssue(issues, `${cf}.stateAssertionOperationIndex`, "must assert the exact registered href and target-blank link attributes");
        for (const operationIndex of [baselineIndex, openIndex, closeIndex]) validateViewport(current, operationIndex, viewport, `${cf}.popupOperationIndex`, issues);
        if (check?.popupExpectedUrl !== expectedUrl) addIssue(issues, `${cf}.popupExpectedUrl`, "does not match the exact expected link URL");
      } else if (check?.popupBaselineOperationIndex !== undefined || check?.popupOpenOperationIndex !== undefined || check?.popupCloseOperationIndex !== undefined || check?.popupExpectedUrl !== undefined) {
        addIssue(issues, cf, "reference-tab proof fields are reserved for declared link controls");
      }
      validateViewport(current, check?.actionOperationIndex, viewport, `${cf}.actionOperationIndex`, issues);
      if (!Number.isInteger(check?.stateAssertionOperationIndex) || check.stateAssertionOperationIndex <= check?.actionOperationIndex) addIssue(issues, `${cf}.stateAssertionOperationIndex`, "must be a later independent state assertion");
      else {
        assertReceipt(current.report, current.scenario, check.stateAssertionOperationIndex, `${cf}.stateAssertionOperationIndex`, issues);
        const assertion = current.scenario.operations?.[check.stateAssertionOperationIndex];
        const assertionSource = assertion?.map(String).join(" ") ?? "";
        if (requiresWorksheetToggle) {
          if (assertion?.[0] !== "assert" || assertion?.[2] !== worksheetDisclosureAssertion(check.controlId, true)) addIssue(issues, `${cf}.stateAssertionOperationIndex`, "must assert the exact worksheet disclosure is open after the first click");
        } else if (control && !assertionSource.includes(control.expectedState)) addIssue(issues, `${cf}.stateAssertionOperationIndex`, "must assert the declared observable result of the click");
        if (assertionIndices.has(check.stateAssertionOperationIndex)) addIssue(issues, `${cf}.stateAssertionOperationIndex`, "must be unique to this control test");
        assertionIndices.add(check.stateAssertionOperationIndex);
      }
      if (requiresWorksheetToggle) {
        const closeActionIndex = check?.toggleCloseActionOperationIndex;
        const closeAssertionIndex = check?.toggleClosedStateAssertionOperationIndex;
        if (!Number.isInteger(closeActionIndex) || closeActionIndex <= check?.stateAssertionOperationIndex) addIssue(issues, `${cf}.toggleCloseActionOperationIndex`, "must click the worksheet disclosure again after asserting it opened");
        const closeAction = getOperation(current.scenario, closeActionIndex, `${cf}.toggleCloseActionOperationIndex`, issues);
        const closeReceipt = getReceipt(current.report, closeActionIndex, `${cf}.toggleCloseActionOperationIndex`, issues);
        if (closeAction && control && !scenarioOperationMatchesControl(closeAction, control)) addIssue(issues, `${cf}.toggleCloseActionOperationIndex`, "must physically click the same exact stable-ID worksheet disclosure");
        if (closeAction && closeReceipt && closeReceipt.opcode !== closeAction[0]) addIssue(issues, `${cf}.toggleCloseActionOperationIndex`, "receipt opcode does not match the closing click");
        if (closeAction?.[0] !== "click-selector" || closeReceipt?.value?.selector !== closeAction?.[2] || closeReceipt?.value?.count !== 1 || closeReceipt?.value?.method !== "Input.dispatchMouseEvent" || closeReceipt?.value?.label !== control?.label) {
          addIssue(issues, `${cf}.toggleCloseActionOperationIndex`, "must prove one physical pointer click on the same worksheet disclosure and its visible label");
        }
        validateViewport(current, closeActionIndex, viewport, `${cf}.toggleCloseActionOperationIndex`, issues);
        if (!Number.isInteger(closeAssertionIndex) || closeAssertionIndex <= closeActionIndex) addIssue(issues, `${cf}.toggleClosedStateAssertionOperationIndex`, "must independently assert the worksheet disclosure closed after the second click");
        else {
          assertReceipt(current.report, current.scenario, closeAssertionIndex, `${cf}.toggleClosedStateAssertionOperationIndex`, issues);
          const closeAssertion = current.scenario.operations?.[closeAssertionIndex];
          if (closeAssertion?.[0] !== "assert" || closeAssertion?.[2] !== worksheetDisclosureAssertion(check.controlId, false)) addIssue(issues, `${cf}.toggleClosedStateAssertionOperationIndex`, "must assert the exact worksheet disclosure is closed");
          if (assertionIndices.has(closeAssertionIndex)) addIssue(issues, `${cf}.toggleClosedStateAssertionOperationIndex`, "must be unique to this control test");
          assertionIndices.add(closeAssertionIndex);
        }
        validateViewport(current, closeAssertionIndex, viewport, `${cf}.toggleClosedStateAssertionOperationIndex`, issues);
      } else if (check?.toggleCloseActionOperationIndex !== undefined || check?.toggleClosedStateAssertionOperationIndex !== undefined) {
        addIssue(issues, cf, "worksheet open/close proof fields are reserved for registered toggle controls");
      }
    }
    for (const [controlId, control] of controlsById) {
      if (!control.actionable || control.disabled) continue;
      for (const viewport of control.visibleViewports ?? []) if (!checkedKeys.has(`${controlId}:${viewport}`)) addIssue(issues, `${field}.checks`, `visible control ${controlId} was not clicked and state-asserted on ${viewport}`);
    }
    for (const key of checkedKeys) {
      const [controlId] = key.split(":");
      if (!controlsById.has(controlId)) addIssue(issues, `${field}.checks`, `unexpected control ${controlId} was tested`);
    }

    const conditionalControls = surface.conditionalControls;
    if (!Array.isArray(conditionalControls)) addIssue(issues, `${field}.conditionalControls`, "must list conditional controls separately from the normal visible-control inventory");
    const conditionalIds = new Set();
    for (const [conditionalIndex, conditional] of (conditionalControls ?? []).entries()) {
      const cf = `${field}.conditionalControls[${conditionalIndex}]`;
      if (conditionalIds.has(conditional?.id) || controlsById.has(conditional?.id)) addIssue(issues, `${cf}.id`, "duplicates a control in this surface");
      conditionalIds.add(conditional?.id);
      validateConditionalControl(current, surface, conditional, controls, record.topic?.id, cf, assertionIndices, issues);
    }
  });

  const snapshots = browser.layoutSnapshots;
  if (!Array.isArray(snapshots)) addIssue(issues, "browser.layoutSnapshots", "before and after desktop and tablet screenshots are required");
  const snapshotMap = new Map();
  for (const [index, snapshot] of (snapshots ?? []).entries()) {
    const field = `browser.layoutSnapshots[${index}]`;
    if (!surfaceIds.has(snapshot?.surfaceId)) addIssue(issues, `${field}.surfaceId`, "must identify a changed control surface");
    if (!REQUIRED_VIEWPORTS.includes(snapshot?.viewport)) addIssue(issues, `${field}.viewport`, "must be desktop or tablet");
    if (!new Set(["before", "after"]).has(snapshot?.phase)) addIssue(issues, `${field}.phase`, "must be before or after");
    const key = `${snapshot?.surfaceId}:${snapshot?.viewport}:${snapshot?.phase}`;
    if (snapshotMap.has(key)) addIssue(issues, field, "duplicate surface/viewport/phase screenshot");
    snapshotMap.set(key, snapshot);
    const surface = surfaces?.find((entry) => entry.id === snapshot?.surfaceId);
    const inventory = surface?.inventories?.find((entry) => entry.viewport === snapshot?.viewport);
    const run = snapshot?.phase === "before" ? baseline : current;
    const expectedCommit = snapshot?.phase === "before" ? baseline.commitSha : record.commitSha;
    const inventoryIndex = snapshot?.phase === "before" ? inventory?.baselineOperationIndex : inventory?.operationIndex;
    validateBrowserSnapshot(snapshot, field, run, expectedCommit, surface, inventoryIndex, root, issues);
  }
  for (const surfaceId of surfaceIds) for (const viewport of REQUIRED_VIEWPORTS) {
    for (const phase of ["before", "after"]) if (!snapshotMap.has(`${surfaceId}:${viewport}:${phase}`)) addIssue(issues, "browser.layoutSnapshots", `${surfaceId} is missing its ${phase} ${viewport} screenshot`);
  }

  const comparisons = browser.visualComparisons;
  if (!Array.isArray(comparisons)) addIssue(issues, "browser.visualComparisons", "must record a computed before/after visual regression comparison for each surface and viewport");
  const comparisonKeys = new Set();
  for (const [index, comparison] of (comparisons ?? []).entries()) {
    const field = `browser.visualComparisons[${index}]`;
    const key = `${comparison?.surfaceId}:${comparison?.viewport}`;
    if (!surfaceIds.has(comparison?.surfaceId) || !REQUIRED_VIEWPORTS.includes(comparison?.viewport)) addIssue(issues, field, "must identify a changed surface at desktop or tablet size");
    if (comparisonKeys.has(key)) addIssue(issues, field, "duplicate visual comparison");
    comparisonKeys.add(key);
    const beforeSnapshot = snapshotMap.get(`${key}:before`);
    const afterSnapshot = snapshotMap.get(`${key}:after`);
    if (!beforeSnapshot || !afterSnapshot) {
      addIssue(issues, field, "requires matching before and after screenshots");
      continue;
    }
    if (comparison.beforeSha256 !== beforeSnapshot.sha256 || comparison.afterSha256 !== afterSnapshot.sha256) addIssue(issues, field, "must bind the exact retained before/after screenshot hashes");
    if (!Number.isInteger(comparison.channelThreshold) || comparison.channelThreshold < 0 || comparison.channelThreshold > 255) addIssue(issues, `${field}.channelThreshold`, "must be an integer from 0 to 255");
    if (typeof comparison.maxChangedPixelRatio !== "number" || comparison.maxChangedPixelRatio < 0 || comparison.maxChangedPixelRatio > MAX_VISUAL_TOLERANCE) addIssue(issues, `${field}.maxChangedPixelRatio`, `must be a declared tolerance no greater than ${MAX_VISUAL_TOLERANCE}; larger visual changes require explicit approval`);
    const beforeImage = readEvidence(root, beforeSnapshot, `${field}.before`, issues);
    const afterImage = readEvidence(root, afterSnapshot, `${field}.after`, issues);
    const computed = beforeImage && afterImage && Number.isInteger(comparison.channelThreshold)
      ? comparePngs(beforeImage.bytes, afterImage.bytes, comparison.channelThreshold)
      : null;
    if (!computed) addIssue(issues, field, "cannot compare the PNGs; both must be valid equal-size RGB/RGBA images");
    else {
      if (comparison.changedPixelRatio !== computed.changedPixelRatio) addIssue(issues, `${field}.changedPixelRatio`, "does not match the computed pixel comparison");
      if (comparison.diffHash !== computed.diffHash) addIssue(issues, `${field}.diffHash`, "does not match the computed visual-difference bitmap hash");
      const requiresApproval = computed.changedPixelRatio > (comparison.maxChangedPixelRatio ?? 0);
      const expectedStatus = requiresApproval ? "approved-change" : "match";
      if (comparison.status !== expectedStatus) addIssue(issues, `${field}.status`, `must be ${expectedStatus} for the measured visual difference`);
      if (requiresApproval) {
        const approval = comparison.approval;
        if (!nonEmpty(approval?.reference) || !nonEmpty(approval?.approvedBy) || !nonEmpty(approval?.reason) || !Number.isFinite(Date.parse(approval?.approvedAt ?? ""))) addIssue(issues, `${field}.approval`, "visual/layout changes beyond the declared threshold require a named, dated approval and reason");
        else if (Date.parse(approval.approvedAt) < Date.parse(baseline.executedAt) || Date.parse(approval.approvedAt) > Date.parse(current.executedAt)) addIssue(issues, `${field}.approval.approvedAt`, "must fall between the baseline and current browser captures");
      }
    }
  }
  for (const surfaceId of surfaceIds) for (const viewport of REQUIRED_VIEWPORTS) if (!comparisonKeys.has(`${surfaceId}:${viewport}`)) addIssue(issues, "browser.visualComparisons", `${surfaceId} is missing a ${viewport} pixel-diff comparison`);

  const saveReopen = browser.saveReopen;
  if (!saveReopen || typeof saveReopen !== "object") addIssue(issues, "browser.saveReopen", "must prove a saved topic record survives a real page reload");
  else {
    const reloadAction = getOperation(current.scenario, saveReopen.actionOperationIndex, "browser.saveReopen.actionOperationIndex", issues);
    const reloadReceipt = getReceipt(current.report, saveReopen.actionOperationIndex, "browser.saveReopen.actionOperationIndex", issues);
    const actionText = reloadAction?.map(String).join(" ") ?? "";
    if (reloadAction?.[0] !== "navigate" && !(reloadAction?.[0] === "eval" && /location\.(reload|assign|replace)/.test(actionText))) addIssue(issues, "browser.saveReopen.actionOperationIndex", "must trigger an actual page reload or same-origin navigation");
    if (reloadAction && reloadReceipt && reloadReceipt.opcode !== reloadAction[0]) addIssue(issues, "browser.saveReopen.actionOperationIndex", "receipt opcode does not match the reload action");
    assertReceipt(current.report, current.scenario, saveReopen.stateAssertionOperationIndex, "browser.saveReopen.stateAssertionOperationIndex", issues);
    const assertion = current.scenario.operations?.[saveReopen.stateAssertionOperationIndex];
    const assertionText = assertion?.map(String).join(" ") ?? "";
    if (assertion?.[0] !== "assert" || !nonEmpty(saveReopen.expectedState) || !assertionText.includes(saveReopen.expectedState)) addIssue(issues, "browser.saveReopen.stateAssertionOperationIndex", "must assert the exact expected saved record after the reload");
    if (saveReopen.stateAssertionOperationIndex <= saveReopen.actionOperationIndex) addIssue(issues, "browser.saveReopen.stateAssertionOperationIndex", "must follow the actual reload action");
  }

  const isolation = browser.isolation;
  if (!isolation || typeof isolation.stateExists !== "boolean") addIssue(issues, "browser.isolation", "must explicitly state whether project/industry state exists");
  else {
    if (typeof isolation.authEnabled !== "boolean") addIssue(issues, "browser.isolation.authEnabled", "must disclose whether real account authentication is enabled");
    if (!new Set(["not-implemented", "proven"]).has(isolation.accountIsolation)) addIssue(issues, "browser.isolation.accountIsolation", "must say whether account isolation is proven or not implemented");
    if (isolation.authEnabled === false && isolation.accountIsolation !== "not-implemented") addIssue(issues, "browser.isolation.accountIsolation", "cannot claim account isolation while authentication is disabled");
    if (isolation.authEnabled === false && !/auth(?:entication)?[^.]{0,40}disabled|disabled[^.]{0,40}auth(?:entication)?/i.test(isolation.reason ?? "")) addIssue(issues, "browser.isolation.reason", "must keep the authentication-disabled account-isolation limitation visible");
    if (isolation.stateExists) {
    const cases = isolation.cases;
    if (!Array.isArray(cases)) addIssue(issues, "browser.isolation.cases", "project and industry isolation cases are required");
    const scopes = new Set();
    for (const [index, entry] of (cases ?? []).entries()) {
      const field = `browser.isolation.cases[${index}]`;
      if (!new Set(["project", "industry", "user", "browser-context", "settings"]).has(entry?.scope)) addIssue(issues, `${field}.scope`, "must identify project, industry, user, browser-context, or device-settings isolation");
      scopes.add(entry?.scope);
      if (entry?.outcome !== "pass" || entry?.synthetic !== true || !Array.isArray(entry?.fixtureIds) || entry.fixtureIds.length < 2 || entry.fixtureIds.some((id) => !nonEmpty(id))) addIssue(issues, field, "must pass using at least two explicitly synthetic isolated-state fixtures");
      const action = getOperation(current.scenario, entry?.actionOperationIndex, `${field}.actionOperationIndex`, issues);
      const actionReceipt = getReceipt(current.report, entry?.actionOperationIndex, `${field}.actionOperationIndex`, issues);
      if (action && actionReceipt && actionReceipt.opcode !== action[0]) addIssue(issues, `${field}.actionOperationIndex`, "receipt opcode does not match the scenario");
      assertReceipt(current.report, current.scenario, entry?.stateAssertionOperationIndex, `${field}.stateAssertionOperationIndex`, issues);
      const assertion = current.scenario.operations?.[entry?.stateAssertionOperationIndex];
      const evidenceText = `${action?.map(String).join(" ") ?? ""} ${assertion?.map(String).join(" ") ?? ""}`;
      for (const fixtureId of entry?.fixtureIds ?? []) if (!evidenceText.includes(fixtureId)) addIssue(issues, field, `browser action/assertion does not reference synthetic fixture ${fixtureId}`);
      if (entry?.scope === "user" && isolation.authEnabled !== true) addIssue(issues, `${field}.scope`, "user/account isolation cannot be claimed while authentication is disabled; use browser-context only");
      if (entry?.scope === "browser-context") {
        const names = entry.browserContextNames;
        const actionIndices = entry.browserContextActionOperationIndices;
        const assertionIndices = entry.browserContextAssertionOperationIndices;
        if (!Array.isArray(names) || names.length !== 2 || new Set(names).size !== 2) addIssue(issues, `${field}.browserContextNames`, "must name two distinct isolated Fast CDP browser contexts");
        if (!Array.isArray(actionIndices) || actionIndices.length !== 2 || !Array.isArray(assertionIndices) || assertionIndices.length !== 2) addIssue(issues, field, "must include app-state operations and assertions for both named browser contexts");
        for (let contextIndex = 0; contextIndex < 2; contextIndex += 1) {
          const contextName = names?.[contextIndex];
          const createIndex = current.scenario.operations.findIndex((op) => op?.[0] === "context" && op?.[1] === contextName);
          if (createIndex < 0) addIssue(issues, `${field}.browserContextNames`, `browser context ${contextName ?? "(missing)"} was not created by the executed scenario`);
          const contextActionIndex = actionIndices?.[contextIndex];
          const contextAction = getOperation(current.scenario, contextActionIndex, `${field}.browserContextActionOperationIndices[${contextIndex}]`, issues);
          const contextActionReceipt = getReceipt(current.report, contextActionIndex, `${field}.browserContextActionOperationIndices[${contextIndex}]`, issues);
          if (contextAction?.[0] !== "eval" || contextAction?.[1] !== contextName || contextActionIndex <= createIndex) addIssue(issues, `${field}.browserContextActionOperationIndices[${contextIndex}]`, "must execute in the corresponding created browser context");
          if (contextAction && contextActionReceipt && contextActionReceipt.opcode !== contextAction[0]) addIssue(issues, `${field}.browserContextActionOperationIndices[${contextIndex}]`, "receipt opcode does not match the browser-context state operation");
          const contextAssertionIndex = assertionIndices?.[contextIndex];
          assertReceipt(current.report, current.scenario, contextAssertionIndex, `${field}.browserContextAssertionOperationIndices[${contextIndex}]`, issues);
          const contextAssertion = current.scenario.operations?.[contextAssertionIndex];
          if (contextAssertion?.[1] !== contextName || contextAssertionIndex <= contextActionIndex) addIssue(issues, `${field}.browserContextAssertionOperationIndices[${contextIndex}]`, "must assert app state in the same browser context after its operation");
          const contextSource = contextAssertion?.map(String).join(" ") ?? "";
          if (!contextSource.includes("localStorage") && !contextSource.includes("sessionStorage")) addIssue(issues, `${field}.browserContextAssertionOperationIndices[${contextIndex}]`, "must inspect app storage in that isolated browser context");
          for (const fixtureId of entry?.fixtureIds ?? []) if (!contextSource.includes(fixtureId)) addIssue(issues, `${field}.browserContextAssertionOperationIndices[${contextIndex}]`, `must inspect synthetic project fixture ${fixtureId} in each browser context`);
          if (contextIndex === 0 && /null|undefined|not\s+present|absent/i.test(contextSource)) addIssue(issues, `${field}.browserContextAssertionOperationIndices[${contextIndex}]`, "first browser context must assert the synthetic project data is present");
          if (contextIndex === 1 && !/null|undefined|not\s+present|absent|===\s*null|!/.test(contextSource)) addIssue(issues, `${field}.browserContextAssertionOperationIndices[${contextIndex}]`, "second browser context must assert the same synthetic project data is absent");
        }
      }
    }
    const requiredScopes = isolation.authEnabled === false || isolation.accountIsolation !== "proven"
      ? ["project", "industry", "browser-context", "settings"]
      : ["project", "industry", "user", "settings"];
    for (const scope of requiredScopes) if (!scopes.has(scope)) addIssue(issues, "browser.isolation.cases", `missing ${scope} isolation case`);
    if (isolation.authEnabled === false && scopes.has("user")) addIssue(issues, "browser.isolation.cases", "must not mislabel browser-context checks as user/account isolation while authentication is disabled");
    if (isolation.accountIsolation === "proven" && isolation.authEnabled !== true) addIssue(issues, "browser.isolation.accountIsolation", "requires enabled authentication and a real user-isolation case");
    } else {
      if (!nonEmpty(isolation.reason)) addIssue(issues, "browser.isolation.reason", "explain why the topic has no project/industry state");
      if (Array.isArray(isolation.cases) && isolation.cases.length > 0) addIssue(issues, "browser.isolation.cases", "must be empty when stateExists is false");
    }
  }
  return { scenario: current.scenario, report: current.report, baseline, current };
}

function validateCommit(record, root, context, issues) {
  if (!COMMIT_RE.test(record.commitSha ?? "")) {
    addIssue(issues, "commitSha", "must be a full 40-character commit SHA; uncommitted topic work cannot pass");
    return;
  }
  if (context.currentCommitSha !== record.commitSha) addIssue(issues, "commitSha", "does not match the current repository HEAD; regenerate proof for the tested commit");
  if (!isIsoDate(String(context.commitDate ?? "").slice(0, 10)) || Number.isNaN(Date.parse(context.commitDate))) {
    addIssue(issues, "commitSha", "commit date could not be read");
  }
  for (const [index, entry] of (record.topic?.changedPaths ?? []).entries()) {
    const field = `topic.changedPaths[${index}]`;
    if (!entry || !SHA256_RE.test(entry.sha256 ?? "")) addIssue(issues, `${field}.sha256`, "must lock the committed file contents with SHA-256");
    const full = safeRelativePath(root, entry?.path, `${field}.path`, issues);
    if (!full) continue;
    const rel = relative(root, full).split(sep).join("/");
    if (!context.commitChangedPaths?.has(rel)) addIssue(issues, `${field}.path`, "is not changed by the referenced topic commit");
    if (context.dirtyPaths?.has(rel)) addIssue(issues, `${field}.path`, "has uncommitted changes; commit before producing the proof record");
    try {
      const bytes = readFileSync(full);
      if (SHA256_RE.test(entry.sha256 ?? "") && sha256(bytes) !== entry.sha256.toLowerCase()) addIssue(issues, `${field}.path`, "working-tree file no longer matches the recorded committed hash");
      const committed = context.readCommittedFile?.(rel);
      if (!committed) addIssue(issues, `${field}.path`, "does not exist in the referenced commit");
      else if (sha256(committed) !== sha256(bytes)) addIssue(issues, `${field}.path`, "working-tree content differs from the committed topic version");
    } catch {
      addIssue(issues, `${field}.path`, "committed file cannot be read");
    }
  }
  const declaredPaths = new Set((record.topic?.changedPaths ?? []).map((entry) => entry?.path?.replaceAll("\\", "/")).filter(Boolean));
  for (const path of context.commitChangedPaths ?? []) {
    if (!declaredPaths.has(path.replaceAll("\\", "/"))) addIssue(issues, "topic.changedPaths", `committed topic file ${path} is missing from the declared changed-path list`);
  }
  const commitTime = Date.parse(context.commitDate ?? "");
  for (const [index, check] of (record.machineChecks ?? []).entries()) {
    if (Date.parse(check?.executedAt ?? "") < commitTime) addIssue(issues, `machineChecks[${index}].executedAt`, "must be executed against or after the referenced commit");
  }
  if (Date.parse(record.browser?.executedAt ?? "") < commitTime) addIssue(issues, "browser.executedAt", "browser proof must run against or after the referenced commit");
}

function validateMachineChecks(checks, root, issues) {
  if (!Array.isArray(checks) || checks.length === 0) {
    addIssue(issues, "machineChecks", "at least one focused executed machine check is required");
    return;
  }
  const ids = new Set();
  checks.forEach((check, index) => {
    const field = `machineChecks[${index}]`;
    if (!nonEmpty(check?.id)) addIssue(issues, `${field}.id`, "is required");
    if (ids.has(check?.id)) addIssue(issues, `${field}.id`, "is duplicated");
    ids.add(check?.id);
    if (check?.status !== "pass") addIssue(issues, `${field}.status`, "must be pass");
    if (!Number.isFinite(Date.parse(check?.executedAt ?? ""))) addIssue(issues, `${field}.executedAt`, "must be a valid timestamp");
    readEvidence(root, check?.report, `${field}.report`, issues);
  });
}

function validateAzGate(record, knownIds, root, browserResult, issues) {
  const gate = record.azUpdateGate;
  if (!gate || typeof gate !== "object" || Array.isArray(gate) || !Array.isArray(gate.requestedIds) || !Array.isArray(gate.acceptedRows)) {
    addIssue(issues, "azUpdateGate", "must explicitly list requested A–Z rows and acceptance evidence");
    return { eligibleIds: [] };
  }
  const links = new Set(record.azRequirementIds ?? []);
  const requested = new Set();
  gate.requestedIds.forEach((id, index) => {
    if (!knownIds.has(id)) addIssue(issues, `azUpdateGate.requestedIds[${index}]`, "is not a current catalogue requirement");
    if (!links.has(id)) addIssue(issues, `azUpdateGate.requestedIds[${index}]`, "was not linked to this topic");
    if (requested.has(id)) addIssue(issues, `azUpdateGate.requestedIds[${index}]`, "is duplicated");
    requested.add(id);
  });
  const catalogueAcceptance = new Map(categories.flatMap((category) => category.items.map((item) => [item.id, item.acceptance])));
  const accepted = new Map();
  gate.acceptedRows.forEach((row, index) => {
    const field = `azUpdateGate.acceptedRows[${index}]`;
    if (!requested.has(row?.requirementId)) addIssue(issues, `${field}.requirementId`, "must match an explicitly requested linked row");
    if (row?.criterion !== catalogueAcceptance.get(row?.requirementId)) addIssue(issues, `${field}.criterion`, "must exactly match the current A–Z row acceptance text");
    if (row?.result !== "pass") addIssue(issues, `${field}.result`, "must pass the exact row acceptance case");
    if (!Array.isArray(row?.evidence) || row.evidence.length === 0) addIssue(issues, `${field}.evidence`, "must include hashed acceptance evidence");
    for (const [evidenceIndex, evidence] of (row?.evidence ?? []).entries()) readEvidence(root, evidence, `${field}.evidence[${evidenceIndex}]`, issues);
    if (!Array.isArray(row?.browserAssertionOperationIndices) || row.browserAssertionOperationIndices.length === 0) addIssue(issues, `${field}.browserAssertionOperationIndices`, "must cite a passed browser assertion for the exact row acceptance");
    for (const [assertionIndex, operationIndex] of (row?.browserAssertionOperationIndices ?? []).entries()) {
      assertReceipt(browserResult?.report ?? {}, browserResult?.scenario ?? {}, operationIndex, `${field}.browserAssertionOperationIndices[${assertionIndex}]`, issues);
    }
    accepted.set(row?.requirementId, row);
  });
  const eligibleIds = [...requested].filter((id) => accepted.has(id));
  for (const id of requested) if (!accepted.has(id)) addIssue(issues, "azUpdateGate.acceptedRows", `requested row ${id} has no passing acceptance record`);
  return { eligibleIds };
}

export function validateTopicProof(record, context = {}) {
  const issues = [];
  const root = resolve(context.root ?? SCRIPT_ROOT);
  const knownIds = context.knownAzRequirementIds ?? getKnownAzRequirementIds();
  if (!record || typeof record !== "object" || Array.isArray(record)) {
    return { ok: false, errors: ["record: must be a JSON object"], azUpdateEligible: false, eligibleRequirementIds: [], aToZWritePerformed: false };
  }
  if (record.schemaVersion !== TOPIC_PROOF_SCHEMA_VERSION) addIssue(issues, "schemaVersion", `must equal ${TOPIC_PROOF_SCHEMA_VERSION}`);
  if (!record.topic || typeof record.topic !== "object") addIssue(issues, "topic", "is required");
  if (!TOPIC_ID_RE.test(record.topic?.id ?? "")) addIssue(issues, "topic.id", "must be a stable typed registry ID such as RBL.STG.001");
  if (!INDUSTRY_CODE_RE.test(record.topic?.industryCode ?? "")) addIssue(issues, "topic.industryCode", "must be a registered uppercase industry code");
  if (INDUSTRY_CODE_RE.test(record.topic?.industryCode ?? "") && !String(record.topic?.id ?? "").startsWith(`${record.topic.industryCode}.`)) addIssue(issues, "topic.id", "must belong to the declared industry code namespace");
  if (!nonEmpty(record.topic?.title)) addIssue(issues, "topic.title", "is required and cannot be a placeholder");
  if (!Array.isArray(record.topic?.changedPaths) || record.topic.changedPaths.length === 0) addIssue(issues, "topic.changedPaths", "must list every changed source path with its committed hash");
  const changed = new Set();
  for (const [index, entry] of (record.topic?.changedPaths ?? []).entries()) {
    const key = entry?.path;
    if (changed.has(key)) addIssue(issues, `topic.changedPaths[${index}].path`, "is duplicated");
    changed.add(key);
  }
  if (!Array.isArray(record.azRequirementIds) || record.azRequirementIds.length === 0) addIssue(issues, "azRequirementIds", "must list exact linked A–Z requirement IDs");
  validateRegistryTopicLinks(record, issues);
  const linkedAzIds = new Set();
  for (const [index, id] of (record.azRequirementIds ?? []).entries()) {
    if (!knownIds.has(id)) addIssue(issues, `azRequirementIds[${index}]`, "is not an ID in planning/professional-coverage/catalogue.mjs");
    if (linkedAzIds.has(id)) addIssue(issues, `azRequirementIds[${index}]`, "is duplicated");
    linkedAzIds.add(id);
  }
  validateResearch(record.researchRecords, issues);
  validateMachineChecks(record.machineChecks, root, issues);
  const browserResult = validateBrowser(record, root, context, issues);
  const gateResult = validateAzGate(record, knownIds, root, browserResult, issues);
  validateCommit(record, root, context, issues);
  const azUpdateEligible = issues.length === 0 && gateResult.eligibleIds.length > 0;
  return {
    ok: issues.length === 0,
    errors: issues,
    topicId: record.topic.id,
    commitSha: record.commitSha ?? null,
    browserVerdict: browserResult?.report?.verdict ?? "INVALID",
    azUpdateEligible,
    eligibleRequirementIds: azUpdateEligible ? gateResult.eligibleIds : [],
    openLinkedRequirementIds: (record.azRequirementIds ?? []).filter((id) => !azUpdateEligible || !gateResult.eligibleIds.includes(id)),
    aToZWritePerformed: false,
  };
}

function readGit(root, args) {
  return execFileSync("git", ["-C", root, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
}

function getGitContext(root, commitSha) {
  const currentCommitSha = readGit(root, ["rev-parse", "HEAD"]);
  const requestedCommit = commitSha || currentCommitSha;
  const parents = readGit(root, ["rev-list", "--parents", "-n", "1", requestedCommit]).split(/\s+/).slice(1);
  const changedLines = parents.length
    ? parents.flatMap((parent) => readGit(root, ["diff", "--name-only", parent, requestedCommit]).split(/\r?\n/).filter(Boolean))
    : readGit(root, ["diff-tree", "--no-commit-id", "--name-only", "-r", requestedCommit]).split(/\r?\n/).filter(Boolean);
  const dirtyText = readGit(root, ["status", "--porcelain", "--untracked-files=all"]);
  const dirtyPaths = new Set(dirtyText.split(/\r?\n/).filter(Boolean).map((line) => line.slice(3).trim().replaceAll("\\", "/")));
  const commitDate = readGit(root, ["show", "-s", "--format=%cI", requestedCommit]);
  return {
    currentCommitSha,
    commitDate,
    isAncestor: (ancestor, descendant) => {
      try {
        execFileSync("git", ["-C", root, "merge-base", "--is-ancestor", ancestor, descendant], { stdio: "ignore" });
        return true;
      } catch {
        return false;
      }
    },
    readCommitDate: (sha) => {
      try {
        return readGit(root, ["show", "-s", "--format=%cI", sha]);
      } catch {
        return null;
      }
    },
    commitChangedPaths: new Set(changedLines.map((path) => path.replaceAll("\\", "/"))),
    dirtyPaths,
    readCommittedFile: (path) => {
      try {
        return execFileSync("git", ["-C", root, "show", `${requestedCommit}:${path}`], { stdio: ["ignore", "pipe", "pipe"] });
      } catch {
        return null;
      }
    },
  };
}

export function validateTopicProofFile(recordPath, { root = SCRIPT_ROOT, commitSha } = {}) {
  const absoluteRoot = realpathSync(root);
  const absoluteRecordPath = resolve(absoluteRoot, recordPath);
  const rel = relative(absoluteRoot, absoluteRecordPath);
  if (rel === ".." || rel.startsWith(`..${sep}`) || isAbsolute(rel)) {
    return { ok: false, errors: ["record path must be inside the repository"], azUpdateEligible: false, eligibleRequirementIds: [], aToZWritePerformed: false };
  }
  let record;
  try {
    record = JSON.parse(readFileSync(absoluteRecordPath, "utf8"));
  } catch {
    return { ok: false, errors: ["record file is missing or invalid JSON"], azUpdateEligible: false, eligibleRequirementIds: [], aToZWritePerformed: false };
  }
  const context = getGitContext(absoluteRoot, commitSha ?? record.commitSha);
  return validateTopicProof(record, { root: absoluteRoot, ...context });
}

function usage() {
  return "Usage: node scripts/industry-topic-proof.mjs <repo-relative-topic-proof.json> [--root <repo-root>] [--commit <sha>]";
}

function parseArgs(args) {
  const parsed = { record: null, root: SCRIPT_ROOT, commit: null };
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === "--root") parsed.root = args[++index];
    else if (arg === "--commit") parsed.commit = args[++index];
    else if (!parsed.record) parsed.record = arg;
    else throw new Error(`Unexpected argument: ${arg}`);
  }
  if (!parsed.record) throw new Error(usage());
  return parsed;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const args = parseArgs(process.argv.slice(2));
    const result = validateTopicProofFile(args.record, { root: args.root, commitSha: args.commit });
    process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
    process.exitCode = result.ok ? 0 : 1;
  } catch (error) {
    process.stderr.write(`${error?.message ?? String(error)}\n${usage()}\n`);
    process.exitCode = 2;
  }
}
