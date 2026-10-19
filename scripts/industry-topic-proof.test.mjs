import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { deflateSync } from "node:zlib";
import test from "node:test";
import { categories } from "../planning/professional-coverage/catalogue.mjs";
import { industryWorkflowRegistry } from "../planning/industry-work/workflows.mjs";
import { TOPIC_PROOF_CONTROL_SELECTOR, scenarioOperationMatchesControl, validateTopicProof } from "./industry-topic-proof.mjs";

const sha256 = (value) => createHash("sha256").update(value).digest("hex");
const commitSha = "a".repeat(40);
const baselineSha = "b".repeat(40);
const registryTopic = industryWorkflowRegistry.topics.find((entry) => entry.id === "RBL.TOP.001");
const surfaceId = "RBL.LAY.001";
const conditionalRegistryControl = industryWorkflowRegistry.topics.find((entry) => entry.id === "RBL.TOP.004")
  .conditionalBrowserControlInventory.find((entry) => entry.stableControlId === "CORE.ACT.003.CTRL");
function controlsFor(topic) {
  return [...(topic.browserControlInventory ?? []), ...(topic.additionalBrowserControlInventory ?? [])].map((entry) => ({
    id: entry.stableControlId,
    kind: entry.controlKind === "button-or-menu-action" ? "button" : entry.controlKind,
    label: entry.visibleLabel,
    target: entry.controlKind === "button-or-menu-action" ? entry.visibleLabel : (entry.selector ?? entry.visibleLabel),
    expectedState: entry.expectedObservableResult,
    ...(entry.href ? { expectedHref: entry.href } : {}),
    visibleViewports: ["desktop", "tablet"],
    actionable: true,
    disabled: false,
  }));
}

function worksheetDisclosureAssertion(controlId, open) {
  const selector = `summary[data-topic-control-id="${controlId}"]`;
  return `(()=>{const summary=document.querySelector(${JSON.stringify(selector)});const details=summary?.closest('details');return !!summary&&!!details&&details.open===${open}})()`;
}

function isWorksheetToggle(topic, controlId) {
  return [
    ...(topic.browserControlInventory ?? []),
    ...(topic.additionalBrowserControlInventory ?? []),
  ].some((entry) => entry.stableControlId === controlId && entry.action === "toggle-worksheet");
}

const registryControls = controlsFor(registryTopic);
const topicFile = "src/topic-fixture.ts";
const baselineDesktopPath = "proof/before-desktop.png";
const baselineTabletPath = "proof/before-tablet.png";
const currentDesktopPath = "proof/after-desktop.png";
const currentTabletPath = "proof/after-tablet.png";
const baselineScenarioPath = "proof/baseline-scenario.json";
const baselineReportPath = "proof/baseline-results.json";
const scenarioPath = "proof/scenario.json";
const reportPath = "proof/browser-results.json";
const machinePath = "proof/machine-check.txt";
const baselineTime = "2026-10-19T10:00:00.000Z";
const scenarioTime = "2026-10-19T12:00:00.000Z";
const azRequirementIds = [...new Set(registryTopic.exactAZLinks.flatMap((link) => [
  ...(link.directRequirements ?? []), ...(link.relatedRequirements ?? []),
]))].sort();

function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const typeBytes = Buffer.from(type, "ascii");
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBytes, data])));
  return Buffer.concat([length, typeBytes, data, crc]);
}

function makePng(width, height, changedFirstPixel = false) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8;
  header[9] = 2;
  const rows = Buffer.alloc(height * (width * 3 + 1));
  for (let y = 0; y < height; y += 1) {
    const row = y * (width * 3 + 1);
    rows[row] = 0;
    rows.fill(220, row + 1, row + 1 + width * 3);
  }
  if (changedFirstPixel) rows.fill(0, 1, 4);
  return Buffer.concat([
    Buffer.from("89504e470d0a1a0a", "hex"),
    pngChunk("IHDR", header),
    pngChunk("IDAT", deflateSync(rows)),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

function inventoryExpression() {
  return `(()=>{const root=document.querySelector('[data-topic-proof-surface="${surfaceId}"]');if(!root)throw Error('topic proof surface missing');const selector='${TOPIC_PROOF_CONTROL_SELECTOR}';const nodes=[...(root.matches(selector)?[root]:[]),...root.querySelectorAll(selector)].filter(n=>root.contains(n)&&n.getClientRects().length&&getComputedStyle(n).visibility!=='hidden');const untaggedCount=nodes.filter(n=>!n.hasAttribute('data-topic-control-id')).length;return {surfaceId:'${surfaceId}',surfaceFound:true,untaggedCount,controls:nodes.map(n=>({id:n.getAttribute('data-topic-control-id'),kind:'button',label:n.innerText.trim(),visible:true,disabled:!!n.disabled}))}})()`;
}

function layoutExpression() {
  return `(()=>{const root=document.querySelector('[data-topic-proof-surface="${surfaceId}"]');if(!root)throw Error('topic proof surface missing');const style=getComputedStyle(root);const rect=root.getBoundingClientRect();const viewportWidth=innerWidth;const viewportHeight=innerHeight;const documentWidth=document.documentElement.scrollWidth;const surfaceClipped=((style.overflowX==='hidden'||style.overflowX==='clip')&&root.scrollWidth>root.clientWidth)||((style.overflowY==='hidden'||style.overflowY==='clip')&&root.scrollHeight>root.clientHeight);return {surfaceId:'${surfaceId}',surfaceFound:true,surfaceClipped,rect:{left:rect.left,top:rect.top,width:rect.width,height:rect.height},viewportWidth,viewportHeight,documentWidth,horizontalOverflow:documentWidth>viewportWidth}})()`;
}

function makeFastCdpRun({ root, commit, time, operations, screenshotPaths, inventoryIndexes, layoutIndexes, controls = registryControls }) {
  const scenario = { operations };
  const scenarioBytes = Buffer.from(JSON.stringify(scenario, null, 2));
  const screenshotRecords = screenshotPaths.map((file) => ({ file, sha256: sha256(readFileSync(join(root, file))) }));
  const popupFor = (beforeIndex) => {
    const clickIndex = operations.slice(0, beforeIndex).findLastIndex((operation) => operation[0] === "click-selector");
    const click = operations[clickIndex];
    const control = controls.find((entry) => entry.kind === "link" && entry.target === click?.[2]);
    const viewport = operations.slice(0, beforeIndex).findLast((operation) => operation[0] === "viewport");
    if (!control || !viewport) return null;
    const url = new URL(control.expectedHref, "http://127.0.0.1:8080/").href;
    return { targetId: `fixture-popup-${control.id}-${viewport[2]}`, type: "page", url, openerId: "fixture-opener", scenarioCreated: true };
  };
  const receipts = operations.map((op, index) => {
    const receipt = { index, opcode: op[0], value: true };
    if (inventoryIndexes.includes(index)) receipt.value = {
      surfaceId,
      surfaceFound: true,
      untaggedCount: 0,
      controls: controls.map(({ id, kind, label, disabled }) => ({ id, kind, label, visible: true, disabled })),
    };
    if (op[0] === "viewport") receipt.value = { width: Number(op[2]), height: Number(op[3]) };
    if (op[0] === "click-selector") {
      const control = controls.find((entry) => op[2] === entry.target);
      receipt.value = { selector: op[2], count: Number(op[3] ?? 1), method: "Input.dispatchMouseEvent", label: control?.label ?? "" };
    }
    if (op[0] === "target-list") receipt.value = { browserContextId: "fixture-context", openerTargetId: "fixture-opener", targets: [{ targetId: "fixture-opener", type: "page", url: "http://127.0.0.1:8080/" }] };
    if (op[0] === "target-wait") receipt.value = popupFor(index);
    if (op[0] === "target-close-origin") {
      const waitIndex = operations.slice(0, index).findLastIndex((prior) => prior[0] === "target-wait");
      const opened = popupFor(waitIndex);
      receipt.value = { targetId: opened?.targetId, url: opened?.url, closed: true };
    }
    if (layoutIndexes.includes(index)) {
      const viewportIndex = operations.slice(0, index).findLastIndex((entry) => entry[0] === "viewport");
      const viewportWidth = Number(operations[viewportIndex]?.[2]);
      const viewportHeight = Number(operations[viewportIndex]?.[3]);
      receipt.value = { surfaceId, surfaceFound: true, surfaceClipped: false, viewportWidth, viewportHeight, documentWidth: viewportWidth, horizontalOverflow: false };
    }
    if (op[0] === "tap") receipt.value = { selector: op[2], count: Number(op[3] ?? 1), method: "Input.dispatchTouchEvent", label: controls.find((entry) => entry.target === op[2])?.label ?? "" };
    if (op[0] === "screenshot") receipt.value = screenshotRecords.find((entry) => entry.file === op[2]);
    if (op[0] === "errors") receipt.value = { count: 0 };
    return receipt;
  });
  const scenarioHash = sha256(scenarioBytes);
  const report = {
    verdict: "PASS",
    completedAt: time,
    plannedOperations: operations.length,
    completedOperations: operations.length,
    scenarioSha256: scenarioHash,
    sourceCommitSha: commit,
    sourceTreeClean: true,
    sourceHashes: { "scenario:scenario.json": scenarioHash },
    browserErrorCount: 0,
    browserErrors: [],
    receipts,
    screenshots: screenshotRecords,
  };
  return { commitSha: commit, executedAt: time, scenario, scenarioBytes, report };
}

function pushOperation(operations, opcode, ...args) {
  const index = operations.length;
  operations.push([opcode, ...args]);
  return index;
}

function makeRunOperations({ screenshotByViewport, includeActions, topic = registryTopic, controls = registryControls }) {
  const operations = [];
  const inventories = {};
  const layouts = {};
  const screenshots = {};
  const checks = [];
  for (const [viewport, width, height, screenshot] of [
    ["desktop", 1280, 800, screenshotByViewport.desktop],
    ["tablet", 834, 1112, screenshotByViewport.tablet],
  ]) {
    pushOperation(operations, "viewport", "default", width, height);
    inventories[viewport] = pushOperation(operations, "eval", "default", inventoryExpression());
    if (includeActions) {
      for (const control of controls) {
        let actionOperationIndex;
        let toggleCloseActionOperationIndex;
        let toggleClosedStateAssertionOperationIndex;
        let popupBaselineOperationIndex;
        let popupOpenOperationIndex;
        let popupCloseOperationIndex;
        let popupExpectedUrl;
        if (isWorksheetToggle(topic, control.id)) {
          const selector = control.target;
          actionOperationIndex = pushOperation(operations, "click-selector", "default", selector, 1);
        } else if (control.kind === "link") {
          const expectedUrl = new URL(control.expectedHref, "http://127.0.0.1:8080/").href;
          const expectedOrigin = new URL(expectedUrl).origin;
          popupBaselineOperationIndex = pushOperation(operations, "target-list", "default");
          actionOperationIndex = pushOperation(operations, "click-selector", "default", control.target, 1);
          popupOpenOperationIndex = pushOperation(operations, "target-wait", "default", expectedOrigin, 10000);
          popupCloseOperationIndex = pushOperation(operations, "target-close-origin", "default", expectedOrigin);
          popupExpectedUrl = expectedUrl;
        } else if (["button", "tab", "menuitem"].includes(control.kind) && control.target.includes("[data-topic-control-id=")) {
          actionOperationIndex = pushOperation(operations, "click-selector", "default", control.target, 1);
        } else if (["button", "link", "tab", "menuitem"].includes(control.kind)) {
          actionOperationIndex = pushOperation(operations, "find", "default", "role", control.kind === "button" ? "button" : control.kind, "click", "--name", control.target, "--exact");
        } else if (["select", "combobox", "listbox"].includes(control.kind)) {
          actionOperationIndex = pushOperation(operations, "select", "default", control.target, "synthetic-choice");
        } else {
          actionOperationIndex = pushOperation(operations, "fill", "default", control.target, "synthetic-value");
        }
        const linkAssertion = control.kind === "link"
          ? `(()=>{const anchor=document.querySelector(${JSON.stringify(control.target)});return !!anchor&&anchor.href===${JSON.stringify(popupExpectedUrl)}&&anchor.target==='_blank'&&anchor.rel.split(/\\s+/).includes('noreferrer')&&${JSON.stringify(control.expectedState)}.length>0&&${JSON.stringify(control.expectedHref)}.length>0})()`
          : `document.body.innerText.includes(${JSON.stringify(control.expectedState)})`;
        const stateAssertionOperationIndex = pushOperation(operations, "assert", "default", isWorksheetToggle(topic, control.id)
          ? worksheetDisclosureAssertion(control.id, true)
          : linkAssertion);
        if (isWorksheetToggle(topic, control.id)) {
          toggleCloseActionOperationIndex = pushOperation(operations, "click-selector", "default", `summary[data-topic-control-id="${control.id}"]`, 1);
          toggleClosedStateAssertionOperationIndex = pushOperation(operations, "assert", "default", worksheetDisclosureAssertion(control.id, false));
        }
        checks.push({ controlId: control.id, viewport, actionOperationIndex, stateAssertionOperationIndex,
          ...(popupBaselineOperationIndex === undefined ? {} : { popupBaselineOperationIndex, popupOpenOperationIndex, popupCloseOperationIndex, popupExpectedUrl }),
          ...(toggleCloseActionOperationIndex === undefined ? {} : { toggleCloseActionOperationIndex, toggleClosedStateAssertionOperationIndex }) });
      }
    }
    layouts[viewport] = pushOperation(operations, "eval", "default", layoutExpression());
    screenshots[viewport] = pushOperation(operations, "screenshot", "default", screenshot);
  }
  const topicDetailAssertionOperationIndex = includeActions
    ? pushOperation(operations, "assert", "default", `(()=>{const n=[...document.querySelectorAll('[data-topic-proof-id]')].find(e=>e.getAttribute('data-topic-proof-id')==='${topic.id}');return !!n&&n.getClientRects().length>0&&getComputedStyle(n).visibility!=='hidden'&&n.innerText.includes('${topic.id}')&&n.innerText.includes('${topic.industryCode}')&&n.innerText.includes('${topic.title}')})()`)
    : null;
  let saveReopen = null;
  if (includeActions) {
    const saveReload = pushOperation(operations, "navigate", "default", "http://127.0.0.1:8080/");
    const saveAssertion = pushOperation(operations, "assert", "default", `(()=>${JSON.stringify("a saved synthetic service record remains visible after a real page reload")})()`);
    saveReopen = { actionOperationIndex: saveReload, stateAssertionOperationIndex: saveAssertion, expectedState: "a saved synthetic service record remains visible after a real page reload" };
  }
  const errors = pushOperation(operations, "errors", "default");
  const isolation = [];
  if (includeActions) {
    const projectAction = pushOperation(operations, "eval", "default", "switchToSyntheticProjects('synthetic:project-a','synthetic:project-b')");
    const projectAssertion = pushOperation(operations, "assert", "default", "projectsRemainIsolated('synthetic:project-a','synthetic:project-b')");
    isolation.push({ scope: "project", outcome: "pass", synthetic: true, fixtureIds: ["synthetic:project-a", "synthetic:project-b"], actionOperationIndex: projectAction, stateAssertionOperationIndex: projectAssertion });
    const industryAction = pushOperation(operations, "eval", "default", "switchToSyntheticIndustries('synthetic:industry-a','synthetic:industry-b')");
    const industryAssertion = pushOperation(operations, "assert", "default", "industriesRemainIsolated('synthetic:industry-a','synthetic:industry-b')");
    isolation.push({ scope: "industry", outcome: "pass", synthetic: true, fixtureIds: ["synthetic:industry-a", "synthetic:industry-b"], actionOperationIndex: industryAction, stateAssertionOperationIndex: industryAssertion });
    const contextNames = ["proof-project-context-a", "proof-project-context-b"];
    const contextActionOperationIndices = [];
    const contextAssertionOperationIndices = [];
    pushOperation(operations, "context", contextNames[0]);
    contextActionOperationIndices.push(pushOperation(operations, "eval", contextNames[0], "localStorage.setItem('topic-proof-project','synthetic:project-shared');localStorage.setItem('topic-proof-record','synthetic:project-record');true"));
    contextAssertionOperationIndices.push(pushOperation(operations, "assert", contextNames[0], "localStorage.getItem('topic-proof-project')==='synthetic:project-shared'&&localStorage.getItem('topic-proof-record')==='synthetic:project-record'"));
    pushOperation(operations, "context", contextNames[1]);
    contextActionOperationIndices.push(pushOperation(operations, "eval", contextNames[1], "localStorage.getItem('topic-proof-project')===null&&localStorage.getItem('topic-proof-record')===null"));
    contextAssertionOperationIndices.push(pushOperation(operations, "assert", contextNames[1], "localStorage.getItem('topic-proof-project')===null&&localStorage.getItem('topic-proof-record')===null&&'synthetic:project-shared'!==localStorage.getItem('topic-proof-project')&&'synthetic:project-record'!==localStorage.getItem('topic-proof-record')"));
    isolation.push({ scope: "browser-context", outcome: "pass", synthetic: true, fixtureIds: ["synthetic:project-shared", "synthetic:project-record"], actionOperationIndex: contextActionOperationIndices[0], stateAssertionOperationIndex: contextAssertionOperationIndices[0], browserContextNames: contextNames, browserContextActionOperationIndices: contextActionOperationIndices, browserContextAssertionOperationIndices: contextAssertionOperationIndices });
    const settingsAction = pushOperation(operations, "eval", "default", "window.sessionStorage.setItem('synthetic-device-settings','settings-snapshot');window.sessionStorage.setItem('synthetic-project-record','synthetic:project-record');true");
    const settingsAssertion = pushOperation(operations, "assert", "default", "sessionStorage.getItem('synthetic-device-settings')==='settings-snapshot'&&sessionStorage.getItem('synthetic-project-record')==='synthetic:project-record'");
    isolation.push({ scope: "settings", outcome: "pass", synthetic: true, fixtureIds: ["synthetic-device-settings", "synthetic:project-record"], actionOperationIndex: settingsAction, stateAssertionOperationIndex: settingsAssertion });
  }
  return { operations, inventories, layouts, screenshots, checks, errors, isolation, saveReopen, topicDetailAssertionOperationIndex };
}

function makeFixture({ topicId = registryTopic.id } = {}) {
  const topic = industryWorkflowRegistry.topics.find((entry) => entry.id === topicId);
  const controls = controlsFor(topic);
  const topicAzRequirementIds = [...new Set(topic.exactAZLinks.flatMap((link) => [
    ...(link.directRequirements ?? []), ...(link.relatedRequirements ?? []),
  ]))].sort();
  const root = mkdtempSync(join(tmpdir(), "xray-topic-proof-"));
  mkdirSync(join(root, "src"), { recursive: true });
  mkdirSync(join(root, "proof"), { recursive: true });
  const topicBytes = Buffer.from("export const topicProofFixture = true;\n");
  writeFileSync(join(root, topicFile), topicBytes);
  writeFileSync(join(root, baselineDesktopPath), makePng(1280, 800));
  writeFileSync(join(root, baselineTabletPath), makePng(834, 1112));
  writeFileSync(join(root, currentDesktopPath), makePng(1280, 800));
  writeFileSync(join(root, currentTabletPath), makePng(834, 1112));
  writeFileSync(join(root, machinePath), "focused check passed\n");

  const baselineOps = makeRunOperations({ screenshotByViewport: { desktop: baselineDesktopPath, tablet: baselineTabletPath }, includeActions: false, topic, controls });
  const currentOps = makeRunOperations({ screenshotByViewport: { desktop: currentDesktopPath, tablet: currentTabletPath }, includeActions: true, topic, controls });
  const baseline = makeFastCdpRun({ root, commit: baselineSha, time: baselineTime, operations: baselineOps.operations, screenshotPaths: [baselineDesktopPath, baselineTabletPath], inventoryIndexes: Object.values(baselineOps.inventories), layoutIndexes: Object.values(baselineOps.layouts), controls });
  const current = makeFastCdpRun({ root, commit: commitSha, time: scenarioTime, operations: currentOps.operations, screenshotPaths: [currentDesktopPath, currentTabletPath], inventoryIndexes: Object.values(currentOps.inventories), layoutIndexes: Object.values(currentOps.layouts), controls });
  const baselineReportBytes = Buffer.from(JSON.stringify(baseline.report, null, 2));
  const baselineScenarioBytes = baseline.scenarioBytes;
  const currentReportBytes = Buffer.from(JSON.stringify(current.report, null, 2));
  const currentScenarioBytes = current.scenarioBytes;
  writeFileSync(join(root, baselineScenarioPath), baselineScenarioBytes);
  writeFileSync(join(root, baselineReportPath), baselineReportBytes);
  writeFileSync(join(root, scenarioPath), currentScenarioBytes);
  writeFileSync(join(root, reportPath), currentReportBytes);

  const beforeSha = {
    desktop: sha256(readFileSync(join(root, baselineDesktopPath))),
    tablet: sha256(readFileSync(join(root, baselineTabletPath))),
  };
  const afterSha = {
    desktop: sha256(readFileSync(join(root, currentDesktopPath))),
    tablet: sha256(readFileSync(join(root, currentTabletPath))),
  };
  const record = {
    schemaVersion: 4,
    topic: {
      id: topic.id,
      industryCode: topic.industryCode,
      title: topic.title,
      changedPaths: [{ path: topicFile, sha256: sha256(topicBytes) }],
    },
    azRequirementIds: topicAzRequirementIds,
    researchRecords: [{
      id: "REF-01",
      issuingBody: "Australian Building Codes Board",
      jurisdiction: "Australia / Queensland",
      title: "National Construction Code",
      edition: "NCC 2022, Volume Two",
      effectiveDate: "2023-10-01",
      reviewedAt: "2026-10-19",
      sourceType: "official",
      status: "reviewed",
      url: "https://ncc.abcb.gov.au/",
      accessNote: "Public official code information; verify the project adoption date and local variations.",
    }],
    commitSha,
    machineChecks: [{
      id: "focused-topic-test",
      status: "pass",
      executedAt: scenarioTime,
      report: { path: machinePath, sha256: sha256(readFileSync(join(root, machinePath))) },
    }],
    browser: {
      executedAt: scenarioTime,
      scenario: { path: scenarioPath, sha256: sha256(currentScenarioBytes) },
      report: { path: reportPath, sha256: sha256(currentReportBytes) },
      topicDetailAssertionOperationIndex: currentOps.topicDetailAssertionOperationIndex,
      baseline: {
        commitSha: baselineSha,
        executedAt: baselineTime,
        scenario: { path: baselineScenarioPath, sha256: sha256(baselineScenarioBytes) },
        report: { path: baselineReportPath, sha256: sha256(baselineReportBytes) },
      },
      consoleErrorCount: 0,
      controlSurfaces: [{
        id: surfaceId,
        inventories: [
          { viewport: "desktop", baselineOperationIndex: baselineOps.inventories.desktop, operationIndex: currentOps.inventories.desktop },
          { viewport: "tablet", baselineOperationIndex: baselineOps.inventories.tablet, operationIndex: currentOps.inventories.tablet },
        ],
        expectedControls: controls.map((control) => ({ ...control, visibleViewports: [...control.visibleViewports] })),
        checks: currentOps.checks,
        conditionalControls: [],
      }],
      layoutSnapshots: [
        { surfaceId, viewport: "desktop", phase: "before", sourceCommitSha: baselineSha, capturedAt: baselineTime, path: baselineDesktopPath, sha256: beforeSha.desktop, width: 1280, height: 800, layoutCheckOperationIndex: baselineOps.layouts.desktop, screenshotOperationIndex: baselineOps.screenshots.desktop },
        { surfaceId, viewport: "tablet", phase: "before", sourceCommitSha: baselineSha, capturedAt: baselineTime, path: baselineTabletPath, sha256: beforeSha.tablet, width: 834, height: 1112, layoutCheckOperationIndex: baselineOps.layouts.tablet, screenshotOperationIndex: baselineOps.screenshots.tablet },
        { surfaceId, viewport: "desktop", phase: "after", sourceCommitSha: commitSha, capturedAt: scenarioTime, path: currentDesktopPath, sha256: afterSha.desktop, width: 1280, height: 800, layoutCheckOperationIndex: currentOps.layouts.desktop, screenshotOperationIndex: currentOps.screenshots.desktop },
        { surfaceId, viewport: "tablet", phase: "after", sourceCommitSha: commitSha, capturedAt: scenarioTime, path: currentTabletPath, sha256: afterSha.tablet, width: 834, height: 1112, layoutCheckOperationIndex: currentOps.layouts.tablet, screenshotOperationIndex: currentOps.screenshots.tablet },
      ],
      visualComparisons: [
        { surfaceId, viewport: "desktop", beforeSha256: beforeSha.desktop, afterSha256: afterSha.desktop, channelThreshold: 0, maxChangedPixelRatio: 0, changedPixelRatio: 0, diffHash: sha256(Buffer.alloc(1280 * 800)), status: "match" },
        { surfaceId, viewport: "tablet", beforeSha256: beforeSha.tablet, afterSha256: afterSha.tablet, channelThreshold: 0, maxChangedPixelRatio: 0, changedPixelRatio: 0, diffHash: sha256(Buffer.alloc(834 * 1112)), status: "match" },
      ],
      saveReopen: currentOps.saveReopen,
      isolation: {
        stateExists: true,
        authEnabled: false,
        accountIsolation: "not-implemented",
        reason: "Authentication is disabled, so these checks prove browser-context separation only; account isolation is not implemented.",
        cases: currentOps.isolation,
      },
    },
    azUpdateGate: { requestedIds: [], acceptedRows: [] },
  };
  const context = {
    root,
    currentCommitSha: commitSha,
    commitDate: "2026-10-19T11:00:00.000Z",
    isAncestor: (ancestor, descendant) => ancestor === baselineSha && descendant === commitSha,
    readCommitDate: (sha) => sha === baselineSha ? "2026-10-19T09:30:00.000Z" : null,
    commitChangedPaths: new Set([topicFile]),
    dirtyPaths: new Set(),
    readCommittedFile: (path) => path === topicFile ? topicBytes : null,
  };
  return { root, record, context, azId: topicAzRequirementIds[0], current, baseline, currentOps, baselineOps, topic, controls };
}

function rewriteCurrentReport(fixture) {
  const bytes = Buffer.from(JSON.stringify(fixture.current.report, null, 2));
  writeFileSync(join(fixture.root, reportPath), bytes);
  fixture.record.browser.report.sha256 = sha256(bytes);
}

function rewriteCurrentScenario(fixture) {
  const bytes = Buffer.from(JSON.stringify(fixture.current.scenario, null, 2));
  fixture.current.scenarioBytes = bytes;
  const scenarioSha256 = sha256(bytes);
  fixture.current.report.scenarioSha256 = scenarioSha256;
  fixture.current.report.sourceHashes["scenario:scenario.json"] = scenarioSha256;
  writeFileSync(join(fixture.root, scenarioPath), bytes);
  fixture.record.browser.scenario.sha256 = scenarioSha256;
  rewriteCurrentReport(fixture);
}

function appendOperation(fixture, operation, value = true) {
  const index = fixture.current.scenario.operations.length;
  fixture.current.scenario.operations.push(operation);
  fixture.current.report.receipts.push({ index, opcode: operation[0], value });
  fixture.current.report.plannedOperations += 1;
  fixture.current.report.completedOperations += 1;
  return index;
}

function addConditionalLockFailureProof(fixture) {
  const registered = fixture.topic.conditionalBrowserControlInventory.find((entry) => entry.stableControlId === "CORE.ACT.003.CTRL");
  const conditional = {
    id: registered.stableControlId,
    kind: "button",
    label: registered.visibleLabel,
    target: registered.visibleLabel,
    selector: registered.selector,
    expectedState: registered.expectedObservableResult,
    condition: registered.visibilityCondition,
    surface: registered.surface,
    scenarioId: registered.scenarioId,
    activationMarker: "synthetic:lock-failure-branch",
    activationExpectedState: "synthetic draft-save lock failure is active",
    blobCaptureExpectedState: "synthetic unsaved draft Blob captured in memory; browser download count remains zero",
    failureDisabledControlIds: [...registered.failureDisabledControlIds],
    visibleViewports: ["desktop", "tablet"],
    actionable: true,
    disabled: false,
    checks: [],
  };
  for (const [viewport, width, height] of [["desktop", 1280, 800], ["tablet", 834, 1112]]) {
    appendOperation(fixture, ["viewport", "default", width, height], { width, height });
    const normalStateInventoryOperationIndex = fixture.current.scenario.operations.length;
    appendOperation(fixture, ["eval", "default", inventoryExpression()], {
      surfaceId,
      surfaceFound: true,
      untaggedCount: 0,
      controls: fixture.controls.map(({ id, kind, label }) => ({ id, kind, label, visible: true, disabled: false })),
    });
    const triggerOperationIndex = appendOperation(fixture, ["eval", "default", `window.__topicProofScenario='${conditional.activationMarker}';true`]);
    const triggerStateAssertionOperationIndex = appendOperation(fixture, ["assert", "default", `document.body.innerText.includes(${JSON.stringify(conditional.activationExpectedState)})`]);
    const inventoryOperationIndex = appendOperation(fixture, ["eval", "default", inventoryExpression()], {
      surfaceId,
      surfaceFound: true,
      untaggedCount: 0,
      controls: [
        ...fixture.controls.map(({ id, kind, label }) => ({ id, kind, label, visible: true, disabled: conditional.failureDisabledControlIds.includes(id) })),
        { id: conditional.id, kind: conditional.kind, label: conditional.label, visible: true, disabled: false },
      ],
    });
    const actionOperationIndex = fixture.current.scenario.operations.length;
    fixture.current.scenario.operations.push(["click-selector", "default", conditional.selector, 1]);
    fixture.current.report.receipts.push({ index: actionOperationIndex, opcode: "click-selector", value: { selector: conditional.selector, count: 1, method: "Input.dispatchMouseEvent", label: conditional.label } });
    fixture.current.report.plannedOperations += 1;
    fixture.current.report.completedOperations += 1;
    const stateAssertionOperationIndex = appendOperation(fixture, ["assert", "default", `document.body.innerText.includes(${JSON.stringify(conditional.expectedState)})`]);
    const blobCaptureOperationIndex = appendOperation(fixture, ["eval", "default", "window.__topicProofCapturedBlob.text().then(blobText=>({captureMode:'in-memory',blobText,downloadCount:window.__topicProofBrowserDownloadCount}))"], {
      captureMode: "in-memory",
      blobText: "synthetic unsaved draft Blob contains synthetic:project-a and no other project's content",
      downloadCount: 0,
    });
    const blobCaptureAssertionOperationIndex = appendOperation(fixture, ["assert", "default", `(()=>{const downloadCount=window.__topicProofBrowserDownloadCount;return !!window.__topicProofCapturedBlob&&window.__topicProofBlobText.includes('synthetic:project-a')&&downloadCount===0&&${JSON.stringify(conditional.blobCaptureExpectedState)}})()`]);
    conditional.checks.push({ viewport, normalStateInventoryOperationIndex, triggerOperationIndex, triggerStateAssertionOperationIndex, inventoryOperationIndex, actionOperationIndex, stateAssertionOperationIndex, blobCaptureOperationIndex, blobCaptureAssertionOperationIndex });
  }
  fixture.record.browser.controlSurfaces[0].conditionalControls = [conditional];
  rewriteCurrentScenario(fixture);
  return conditional;
}

function receiptFor(fixture, viewport, phase, opcode) {
  const run = phase === "before" ? fixture.baseline : fixture.current;
  const map = phase === "before" ? fixture.baselineOps : fixture.currentOps;
  const index = opcode === "inventory" ? map.inventories[viewport] : opcode === "layout" ? map.layouts[viewport] : map.screenshots[viewport];
  return run.report.receipts[index];
}

function changeDesktopAfterImage(fixture) {
  const changedImage = makePng(1280, 800, true);
  writeFileSync(join(fixture.root, currentDesktopPath), changedImage);
  const afterSha = sha256(changedImage);
  fixture.current.report.screenshots.find((entry) => entry.file === currentDesktopPath).sha256 = afterSha;
  receiptFor(fixture, "desktop", "after", "screenshot").value.sha256 = afterSha;
  fixture.record.browser.layoutSnapshots.find((entry) => entry.phase === "after" && entry.viewport === "desktop").sha256 = afterSha;
  const comparison = fixture.record.browser.visualComparisons.find((entry) => entry.viewport === "desktop");
  comparison.afterSha256 = afterSha;
  comparison.changedPixelRatio = 1 / (1280 * 800);
  const difference = Buffer.alloc(1280 * 800);
  difference[0] = 1;
  comparison.diffHash = sha256(difference);
}

test("a complete registry-linked topic packet passes without changing A–Z state", (t) => {
  const fixture = makeFixture();
  t.after(() => rmSync(fixture.root, { recursive: true, force: true }));
  const result = validateTopicProof(fixture.record, fixture.context);
  assert.equal(result.ok, true, result.errors.join("\n"));
  assert.equal(result.azUpdateEligible, false);
  assert.deepEqual(result.eligibleRequirementIds, []);
  assert.equal(result.aToZWritePerformed, false);
  assert.deepEqual(result.openLinkedRequirementIds, azRequirementIds);
});

test("browser evidence must render the exact registered topic visibly", (t) => {
  const fixture = makeFixture();
  t.after(() => rmSync(fixture.root, { recursive: true, force: true }));
  fixture.record.browser.topicDetailAssertionOperationIndex = null;
  const result = validateTopicProof(fixture.record, fixture.context);
  assert.equal(result.ok, false);
  assert.match(result.errors.join("\n"), /topicDetailAssertionOperationIndex/);
  assert.match(result.errors.join("\n"), /must visibly assert the exact registry topic/);
});

test("native disclosure controls accept only an exact selector-backed DOM click", () => {
  const target = ".industry-workbench > summary";
  const control = { kind: "button", target };
  const exactClick = ["eval", "default", `(()=>{const element=document.querySelector(${JSON.stringify(target)});if(!element)throw Error('disclosure missing');element.click();})()`];
  const wrongTarget = ["eval", "default", `(()=>{const element=document.querySelector(${JSON.stringify(".other-summary")});element.click();})()`];
  const noClick = ["eval", "default", `document.querySelector(${JSON.stringify(target)})`];
  assert.equal(scenarioOperationMatchesControl(exactClick, control), true);
  assert.equal(scenarioOperationMatchesControl(wrongTarget, control), false);
  assert.equal(scenarioOperationMatchesControl(noClick, control), false);
});

test("button controls can use an exact stable-ID tap", () => {
  const control = registryControls[0];
  assert.equal(scenarioOperationMatchesControl(["tap", "default", control.target, 1], control), true);
  assert.equal(scenarioOperationMatchesControl(["tap", "default", "[data-topic-control-id=\"RBL.ACT.999.CTRL\"]", 1], control), false);
  assert.equal(scenarioOperationMatchesControl(["find", "default", "role", "button", "click", "--name", control.target, "--exact"], control), true);
});

test("draft-save failure export is inventoried separately and captured as an in-memory Blob", (t) => {
  const fixture = makeFixture({ topicId: "RBL.TOP.004" });
  t.after(() => rmSync(fixture.root, { recursive: true, force: true }));
  const conditional = addConditionalLockFailureProof(fixture);
  const regularInventories = fixture.record.browser.controlSurfaces[0].inventories;
  for (const inventory of regularInventories) {
    const liveIds = receiptFor(fixture, inventory.viewport, "after", "inventory").value.controls.map((control) => control.id);
    assert.equal(liveIds.includes(conditional.id), false);
  }
  assert.equal(conditional.checks.length, 2);
  for (const check of conditional.checks) {
    const normal = new Map(fixture.current.report.receipts[check.normalStateInventoryOperationIndex].value.controls.map((control) => [control.id, control]));
    const failure = new Map(fixture.current.report.receipts[check.inventoryOperationIndex].value.controls.map((control) => [control.id, control]));
    for (const id of conditional.failureDisabledControlIds) {
      assert.equal(normal.get(id)?.disabled, false, `${id} is enabled before the synthetic failure`);
      assert.equal(failure.get(id)?.disabled, true, `${id} is disabled in the failure branch`);
    }
    for (const control of fixture.controls) {
      if (conditional.failureDisabledControlIds.includes(control.id)) continue;
      assert.equal(failure.get(control.id)?.disabled, normal.get(control.id)?.disabled, `${control.id} retains its normal disabled state`);
    }
  }
  const result = validateTopicProof(fixture.record, fixture.context);
  assert.equal(result.ok, true, result.errors.join("\n"));
  assert.equal(result.azUpdateEligible, false);
});

test("conditional failure inventory rejects missing, extra, or pre-disabled base controls", (t) => {
  const mutations = [
    (fixture, conditional) => { conditional.failureDisabledControlIds.pop(); },
    (fixture, conditional, check) => {
      const receipt = fixture.current.report.receipts[check.inventoryOperationIndex];
      receipt.value.controls.find((control) => control.id === conditional.failureDisabledControlIds[0]).disabled = false;
    },
    (fixture, conditional, check) => {
      const id = fixture.controls.find((control) => !conditional.failureDisabledControlIds.includes(control.id)).id;
      fixture.current.report.receipts[check.inventoryOperationIndex].value.controls.find((control) => control.id === id).disabled = true;
    },
    (fixture, conditional, check) => {
      fixture.current.report.receipts[check.normalStateInventoryOperationIndex].value.controls.find((control) => control.id === conditional.failureDisabledControlIds[0]).disabled = true;
    },
  ];
  for (const mutate of mutations) {
    const fixture = makeFixture({ topicId: "RBL.TOP.004" });
    t.after(() => rmSync(fixture.root, { recursive: true, force: true }));
    const conditional = addConditionalLockFailureProof(fixture);
    const check = conditional.checks[0];
    mutate(fixture, conditional, check);
    rewriteCurrentReport(fixture);
    const result = validateTopicProof(fixture.record, fixture.context);
    assert.equal(result.ok, false);
    assert.match(result.errors.join("\n"), /failureDisabledControlIds|must be enabled in the immediately preceding normal state|does not exactly match the declared expected controls|kind, label or disabled state differs/);
  }
});

test("conditional disabled-control IDs must come from the registry", (t) => {
  const fixture = makeFixture({ topicId: "RBL.TOP.004" });
  t.after(() => rmSync(fixture.root, { recursive: true, force: true }));
  addConditionalLockFailureProof(fixture);
  const saved = conditionalRegistryControl.failureDisabledControlIds;
  delete conditionalRegistryControl.failureDisabledControlIds;
  try {
    const result = validateTopicProof(fixture.record, fixture.context);
    assert.equal(result.ok, false);
    assert.match(result.errors.join("\n"), /registry must declare a nonempty, duplicate-free set/);
  } finally {
    conditionalRegistryControl.failureDisabledControlIds = saved;
  }
});

test("the residential worksheet toggle is physically opened and closed on desktop and tablet", (t) => {
  const fixture = makeFixture({ topicId: "RBL.TOP.004" });
  t.after(() => rmSync(fixture.root, { recursive: true, force: true }));
  addConditionalLockFailureProof(fixture);
  const toggleId = "RBL.TOP.004.WORKSHEET.TOGGLE";
  const checks = fixture.record.browser.controlSurfaces[0].checks.filter((check) => check.controlId === toggleId);
  assert.deepEqual(checks.map((check) => check.viewport).sort(), ["desktop", "tablet"]);
  for (const check of checks) {
    assert.ok(check.actionOperationIndex < check.stateAssertionOperationIndex);
    assert.ok(check.stateAssertionOperationIndex < check.toggleCloseActionOperationIndex);
    assert.ok(check.toggleCloseActionOperationIndex < check.toggleClosedStateAssertionOperationIndex);
    assert.match(fixture.current.scenario.operations[check.stateAssertionOperationIndex][2], /details\.open===true/);
    assert.match(fixture.current.scenario.operations[check.toggleClosedStateAssertionOperationIndex][2], /details\.open===false/);
  }
  const result = validateTopicProof(fixture.record, fixture.context);
  assert.equal(result.ok, true, result.errors.join("\n"));
});

test("worksheet disclosure proof fails if its open-close sequence or exact state is missing", (t) => {
  for (const mutate of [
    (fixture, check) => { delete check.toggleCloseActionOperationIndex; delete check.toggleClosedStateAssertionOperationIndex; },
    (fixture, check) => { fixture.current.scenario.operations[check.toggleClosedStateAssertionOperationIndex][2] = worksheetDisclosureAssertion(check.controlId, true); },
    (fixture, check) => { fixture.current.scenario.operations[check.toggleCloseActionOperationIndex][2] = 'summary[data-topic-control-id="RBL.TOP.999.WORKSHEET.TOGGLE"]'; },
  ]) {
    const fixture = makeFixture({ topicId: "RBL.TOP.004" });
    t.after(() => rmSync(fixture.root, { recursive: true, force: true }));
    addConditionalLockFailureProof(fixture);
    const check = fixture.record.browser.controlSurfaces[0].checks.find((entry) => entry.controlId === "RBL.TOP.004.WORKSHEET.TOGGLE" && entry.viewport === "desktop");
    mutate(fixture, check);
    rewriteCurrentScenario(fixture);
    const result = validateTopicProof(fixture.record, fixture.context);
    assert.equal(result.ok, false);
    assert.match(result.errors.join("\n"), /click the worksheet disclosure again|exact worksheet disclosure is closed|same exact stable-ID worksheet disclosure/);
  }
});

test("controller and receiving-PCBU consideration controls are independently checked on desktop and tablet", (t) => {
  const fixture = makeFixture({ topicId: "RBL.TOP.004" });
  t.after(() => rmSync(fixture.root, { recursive: true, force: true }));
  addConditionalLockFailureProof(fixture);
  const requiredIds = [
    "RBL.TOP.004.SERVICE.CONTROLLER.CONSIDERATION",
    "RBL.TOP.004.SERVICE.RECEIVING.PCBU.CONSIDERATION",
    "RBL.TOP.004.SERVICE.CONSIDERATION.NOTE",
  ];
  const controls = fixture.record.browser.controlSurfaces[0].expectedControls;
  const checks = fixture.record.browser.controlSurfaces[0].checks;
  for (const id of requiredIds) {
    assert.ok(controls.some((control) => control.id === id), `${id} must be inventoried from the topic registry`);
    assert.deepEqual(checks.filter((check) => check.controlId === id).map((check) => check.viewport).sort(), ["desktop", "tablet"]);
  }
  const result = validateTopicProof(fixture.record, fixture.context);
  assert.equal(result.ok, true, result.errors.join("\n"));
});

test("conditional export proof fails if the physical pointer receipt or zero-download Blob capture is missing", (t) => {
  for (const mutate of [
    (fixture) => {
      const check = fixture.record.browser.controlSurfaces[0].conditionalControls[0].checks[0];
      fixture.current.report.receipts[check.actionOperationIndex].value.method = "Input.dispatchTouchEvent";
    },
    (fixture) => { fixture.current.report.receipts.find((entry) => typeof entry.value?.blobText === "string").value.downloadCount = 1; },
  ]) {
    const fixture = makeFixture({ topicId: "RBL.TOP.004" });
    t.after(() => rmSync(fixture.root, { recursive: true, force: true }));
    addConditionalLockFailureProof(fixture);
    mutate(fixture);
    rewriteCurrentReport(fixture);
    const result = validateTopicProof(fixture.record, fixture.context);
    assert.equal(result.ok, false);
    assert.match(result.errors.join("\n"), /physical mouse input|physical pointer click|zero browser downloads/);
  }
});

test("auth-disabled storage checks remain browser-context-only and cannot claim account isolation", (t) => {
  const fixture = makeFixture();
  t.after(() => rmSync(fixture.root, { recursive: true, force: true }));
  const caseRecord = fixture.record.browser.isolation.cases.find((entry) => entry.scope === "browser-context");
  assert.equal(fixture.record.browser.isolation.authEnabled, false);
  assert.equal(fixture.record.browser.isolation.accountIsolation, "not-implemented");
  assert.equal(caseRecord.browserContextNames.length, 2);
  caseRecord.scope = "user";
  const result = validateTopicProof(fixture.record, fixture.context);
  assert.equal(result.ok, false);
  assert.match(result.errors.join("\n"), /cannot be claimed while authentication is disabled|must not mislabel browser-context checks as user\/account isolation/);
});

test("visible-control inventory fails closed when its selector names another surface", (t) => {
  const fixture = makeFixture();
  t.after(() => rmSync(fixture.root, { recursive: true, force: true }));
  const index = fixture.currentOps.inventories.desktop;
  fixture.current.scenario.operations[index][2] = fixture.current.scenario.operations[index][2]
    .replace(`[data-topic-proof-surface="${surfaceId}"]`, '[data-topic-proof-surface="RBL.LAY.999"]');
  rewriteCurrentScenario(fixture);
  const result = validateTopicProof(fixture.record, fixture.context);
  assert.equal(result.ok, false);
  assert.match(result.errors.join("\n"), /exact declared surface root/);
});

test("visible-control inventory must include the declared root when the root is interactive", (t) => {
  const fixture = makeFixture();
  t.after(() => rmSync(fixture.root, { recursive: true, force: true }));
  const index = fixture.currentOps.inventories.desktop;
  fixture.current.scenario.operations[index][2] = fixture.current.scenario.operations[index][2]
    .replace("...(root.matches(selector)?[root]:[]),", "");
  rewriteCurrentScenario(fixture);
  const result = validateTopicProof(fixture.record, fixture.context);
  assert.equal(result.ok, false);
  assert.match(result.errors.join("\n"), /include it if interactive/);
});

test("layout evidence must measure the exact surface and reject clipped content", (t) => {
  const fixture = makeFixture();
  t.after(() => rmSync(fixture.root, { recursive: true, force: true }));
  const index = fixture.currentOps.layouts.tablet;
  const layoutReceipt = fixture.current.report.receipts[index];
  layoutReceipt.value.surfaceId = "RBL.LAY.999";
  layoutReceipt.value.surfaceClipped = true;
  rewriteCurrentReport(fixture);
  const result = validateTopicProof(fixture.record, fixture.context);
  assert.equal(result.ok, false);
  assert.match(result.errors.join("\n"), /exact surface, matching viewport dimensions, no horizontal overflow, and no clipped surface content/);
});

test("the topic cannot pass without before and after desktop and tablet snapshots and comparisons", (t) => {
  const fixture = makeFixture();
  t.after(() => rmSync(fixture.root, { recursive: true, force: true }));
  fixture.record.browser.layoutSnapshots = fixture.record.browser.layoutSnapshots.filter((entry) => entry.viewport !== "tablet");
  fixture.record.browser.visualComparisons = fixture.record.browser.visualComparisons.filter((entry) => entry.viewport !== "tablet");
  const result = validateTopicProof(fixture.record, fixture.context);
  assert.equal(result.ok, false);
  assert.match(result.errors.join("\n"), /missing its before tablet screenshot/);
  assert.match(result.errors.join("\n"), /missing a tablet pixel-diff comparison/);
});

test("a stale before/after screenshot is rejected by its hash", (t) => {
  const fixture = makeFixture();
  t.after(() => rmSync(fixture.root, { recursive: true, force: true }));
  fixture.record.browser.layoutSnapshots[0].sha256 = "0".repeat(64);
  const result = validateTopicProof(fixture.record, fixture.context);
  assert.equal(result.ok, false);
  assert.match(result.errors.join("\n"), /hash mismatch|exact before\/after screenshot hashes|hash-locked/);
});

test("every enabled visible control is clicked and state-asserted in each viewport", (t) => {
  const fixture = makeFixture();
  t.after(() => rmSync(fixture.root, { recursive: true, force: true }));
  fixture.record.browser.controlSurfaces[0].checks = fixture.record.browser.controlSurfaces[0].checks.filter((check) => !(check.controlId === registryControls[0].id && check.viewport === "tablet"));
  const result = validateTopicProof(fixture.record, fixture.context);
  assert.equal(result.ok, false);
  assert.match(result.errors.join("\n"), new RegExp(`not clicked and state-asserted on tablet`));
});

test("an unlisted visible button in the live DOM inventory is rejected", (t) => {
  const fixture = makeFixture();
  t.after(() => rmSync(fixture.root, { recursive: true, force: true }));
  receiptFor(fixture, "tablet", "after", "inventory").value.controls.push({ id: "RBL.ACT.999.CTRL", kind: "button", label: "Delete", visible: true, disabled: false });
  rewriteCurrentReport(fixture);
  const result = validateTopicProof(fixture.record, fixture.context);
  assert.equal(result.ok, false);
  assert.match(result.errors.join("\n"), /does not exactly match the declared expected controls/);
});

test("disabled and non-action controls need an explicit reason", (t) => {
  const fixture = makeFixture();
  t.after(() => rmSync(fixture.root, { recursive: true, force: true }));
  const control = fixture.record.browser.controlSurfaces[0].expectedControls[0];
  control.actionable = false;
  control.disabled = true;
  fixture.record.browser.controlSurfaces[0].checks = fixture.record.browser.controlSurfaces[0].checks.filter((check) => check.controlId !== control.id);
  delete control.nonActionReason;
  delete control.disabledReason;
  receiptFor(fixture, "desktop", "after", "inventory").value.controls.find((entry) => entry.id === control.id).disabled = true;
  receiptFor(fixture, "tablet", "after", "inventory").value.controls.find((entry) => entry.id === control.id).disabled = true;
  rewriteCurrentReport(fixture);
  const result = validateTopicProof(fixture.record, fixture.context);
  assert.equal(result.ok, false);
  assert.match(result.errors.join("\n"), /nonActionReason|disabledReason/);
});

test("responsive overflow and browser console errors fail the gate", (t) => {
  const fixture = makeFixture();
  t.after(() => rmSync(fixture.root, { recursive: true, force: true }));
  receiptFor(fixture, "tablet", "after", "layout").value.horizontalOverflow = true;
  receiptFor(fixture, "desktop", "after", "errors").value.count = 1;
  fixture.current.report.browserErrorCount = 1;
  fixture.current.report.browserErrors.push("uncaught test error");
  rewriteCurrentReport(fixture);
  fixture.record.browser.consoleErrorCount = 1;
  const result = validateTopicProof(fixture.record, fixture.context);
  assert.equal(result.ok, false);
  assert.match(result.errors.join("\n"), /no horizontal overflow/);
  assert.match(result.errors.join("\n"), /consoleErrorCount/);
});

test("visual changes beyond the declared tolerance require named approval", (t) => {
  const fixture = makeFixture();
  t.after(() => rmSync(fixture.root, { recursive: true, force: true }));
  changeDesktopAfterImage(fixture);
  rewriteCurrentReport(fixture);
  const result = validateTopicProof(fixture.record, fixture.context);
  assert.equal(result.ok, false);
  assert.match(result.errors.join("\n"), /must be approved-change|require a named, dated approval/);
});

test("a measured visual change passes only with a dated approval between captures", (t) => {
  const fixture = makeFixture();
  t.after(() => rmSync(fixture.root, { recursive: true, force: true }));
  changeDesktopAfterImage(fixture);
  const comparison = fixture.record.browser.visualComparisons.find((entry) => entry.viewport === "desktop");
  comparison.status = "approved-change";
  comparison.approval = {
    reference: "layout-review-2026-10-19-01",
    approvedBy: "Daniel",
    approvedAt: "2026-10-19T11:30:00.000Z",
    reason: "The approved topic intentionally adds the save confirmation banner.",
  };
  rewriteCurrentReport(fixture);
  const result = validateTopicProof(fixture.record, fixture.context);
  assert.equal(result.ok, true, result.errors.join("\n"));
  assert.equal(result.aToZWritePerformed, false);
});

test("visual comparison cannot claim a no-change match when its pixels differ", (t) => {
  const fixture = makeFixture();
  t.after(() => rmSync(fixture.root, { recursive: true, force: true }));
  changeDesktopAfterImage(fixture);
  rewriteCurrentReport(fixture);
  const result = validateTopicProof(fixture.record, fixture.context);
  assert.equal(result.ok, false);
  assert.match(result.errors.join("\n"), /does not match the computed pixel comparison|does not match the computed visual-difference bitmap hash|must be approved-change/);
});

test("visual tolerance cannot be widened to suppress a layout review", (t) => {
  const fixture = makeFixture();
  t.after(() => rmSync(fixture.root, { recursive: true, force: true }));
  fixture.record.browser.visualComparisons[0].maxChangedPixelRatio = 1;
  const result = validateTopicProof(fixture.record, fixture.context);
  assert.equal(result.ok, false);
  assert.match(result.errors.join("\n"), /no greater than 0\.02/);
});

test("unknown A–Z IDs are rejected against the real catalogue", (t) => {
  const fixture = makeFixture();
  t.after(() => rmSync(fixture.root, { recursive: true, force: true }));
  fixture.record.azRequirementIds = ["ZZ-99"];
  const result = validateTopicProof(fixture.record, fixture.context);
  assert.equal(result.ok, false);
  assert.match(result.errors.join("\n"), /not an ID in planning\/professional-coverage\/catalogue.mjs/);
  assert.match(result.errors.join("\n"), /exactly match this topic's direct and related A–Z registry links/);
});

test("unknown or mismatched registry topic IDs are rejected", (t) => {
  const fixture = makeFixture();
  t.after(() => rmSync(fixture.root, { recursive: true, force: true }));
  fixture.record.topic.id = "RBL.TOP.999";
  const result = validateTopicProof(fixture.record, fixture.context);
  assert.equal(result.ok, false);
  assert.match(result.errors.join("\n"), /exact stable ID in planning\/industry-work\/workflows.mjs/);
});

test("registry-planned controls and their observable results cannot be omitted or rewritten", (t) => {
  const fixture = makeFixture();
  t.after(() => rmSync(fixture.root, { recursive: true, force: true }));
  const controls = fixture.record.browser.controlSurfaces[0].expectedControls;
  controls.pop();
  controls[0].expectedState = "It looked okay";
  const result = validateTopicProof(fixture.record, fixture.context);
  assert.equal(result.ok, false);
  assert.match(result.errors.join("\n"), /missing registry-planned control/);
  assert.match(result.errors.join("\n"), /observable result does not match its registry control inventory/);
});

test("registry-linked reference controls cannot substitute a different destination", (t) => {
  const fixture = makeFixture({ topicId: "RBL.TOP.004" });
  t.after(() => rmSync(fixture.root, { recursive: true, force: true }));
  const link = fixture.record.browser.controlSurfaces[0].expectedControls.find((control) => control.kind === "link");
  assert.ok(link, "underground services exposes registered A–Z and primary-source links");
  link.expectedHref = "https://example.invalid/substituted-reference";
  const result = validateTopicProof(fixture.record, fixture.context);
  assert.equal(result.ok, false);
  assert.match(result.errors.join("\n"), new RegExp(`${link.id} href does not match its registered destination`));
});

test("missing research and machine-check evidence is rejected", (t) => {
  const fixture = makeFixture();
  t.after(() => rmSync(fixture.root, { recursive: true, force: true }));
  fixture.record.researchRecords = [];
  fixture.record.machineChecks[0].report.sha256 = "0".repeat(64);
  const result = validateTopicProof(fixture.record, fixture.context);
  assert.equal(result.ok, false);
  assert.match(result.errors.join("\n"), /at least one reviewed deep-research reference/);
  assert.match(result.errors.join("\n"), /file hash mismatch/);
});

test("missing commit identity prevents the topic and A–Z gate from passing", (t) => {
  const fixture = makeFixture();
  t.after(() => rmSync(fixture.root, { recursive: true, force: true }));
  fixture.record.commitSha = "";
  const result = validateTopicProof(fixture.record, fixture.context);
  assert.equal(result.ok, false);
  assert.equal(result.azUpdateEligible, false);
  assert.match(result.errors.join("\n"), /uncommitted topic work cannot pass/);
});

test("browser evidence must bind its independent report to the served clean source commit", (t) => {
  for (const [field, value] of [["sourceCommitSha", baselineSha], ["sourceTreeClean", false]]) {
    const fixture = makeFixture();
    t.after(() => rmSync(fixture.root, { recursive: true, force: true }));
    fixture.current.report[field] = value;
    writeFileSync(join(fixture.root, reportPath), JSON.stringify(fixture.current.report, null, 2));
    const result = validateTopicProof(fixture.record, fixture.context);
    assert.equal(result.ok, false);
    assert.match(result.errors.join("\n"), /browser\.current\.report\./);
  }
});

test("A–Z eligibility requires exact acceptance and evidence, but never writes a tick", (t) => {
  const fixture = makeFixture();
  t.after(() => rmSync(fixture.root, { recursive: true, force: true }));
  const item = categories.flatMap((category) => category.items).find((entry) => entry.id === fixture.azId);
  const control = registryControls[0];
  fixture.record.azUpdateGate.requestedIds = [fixture.azId];
  fixture.record.azUpdateGate.acceptedRows = [{
    requirementId: fixture.azId,
    criterion: item.acceptance,
    result: "pass",
    browserAssertionOperationIndices: fixture.currentOps.checks.filter((check) => check.controlId === control.id).map((check) => check.stateAssertionOperationIndex),
    evidence: [{ path: currentDesktopPath, sha256: sha256(readFileSync(join(fixture.root, currentDesktopPath))) }],
  }];
  const result = validateTopicProof(fixture.record, fixture.context);
  assert.equal(result.ok, true, result.errors.join("\n"));
  assert.equal(result.azUpdateEligible, true);
  assert.deepEqual(result.eligibleRequirementIds, [fixture.azId]);
  assert.equal(result.aToZWritePerformed, false);
});
