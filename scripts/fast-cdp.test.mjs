import assert from "node:assert/strict";
import test from "node:test";
import { runInNewContext } from "node:vm";
import { assertScenarioOrigin, assertScenarioPopupAtOriginClosable, assertScenarioPopupClosable, clickSelectorSource, controlValueSource, FastCdpCampaign, findScenarioPopupForOrigin, matchesExpectedCancellation, proofFixtureRelativePath, resolveProofFixtureFile, normalizeExpectedPopupOrigin, normalizeLoopbackOrigin, scenarioAssertionSource, scenarioTargetSnapshot, touchEmulationParameters, waitForFunctionSource, waitAcrossNavigation } from "./fast-cdp.mjs";

test("touch emulation disables without an invalid zero touch-point count", () => {
  assert.deepEqual(touchEmulationParameters(false), { enabled: false });
  assert.deepEqual(touchEmulationParameters(true), { enabled: true, maxTouchPoints: 1 });
});

test("set-files uses one native file input and only a local proof fixture", async () => {
  const fixture = "proof/growth/2026-10-22-u13-onboarding-sample-isolation/fixtures/u13-onboarding.svg";
  assert.equal(proofFixtureRelativePath(fixture), fixture);
  assert.throws(() => proofFixtureRelativePath("C:/private/customer.pdf"), /repo-relative proof fixture/);
  assert.throws(() => proofFixtureRelativePath("proof/growth/../../private/customer.pdf"), /only PDF, DXF or SVG/);
  assert.throws(() => proofFixtureRelativePath("proof/growth/campaign/browser/customer.pdf"), /only PDF, DXF or SVG/);
  const calls = [];
  const socket = {
    onEvent: () => () => {},
    call: async (method, params, sessionId) => {
      calls.push({ method, params, sessionId });
      if (method === "DOM.getDocument") return { root: { nodeId: 1 } };
      if (method === "DOM.querySelectorAll") return { nodeIds: [7] };
      if (method === "DOM.describeNode") return { node: { localName: "input", backendNodeId: 19, attributes: ["type", "file"] } };
      if (method === "DOM.resolveNode") return { object: { objectId: "file-input-object" } };
      if (method === "DOM.setFileInputFiles") return {};
      if (method === "Runtime.callFunctionOn") return { result: { value: { attached: true, fileCount: 1, dispatched: true } } };
      throw new Error("Unexpected CDP method " + method);
    },
  };
  const campaign = new FastCdpCampaign(socket, ".");
  campaign.contexts.set("qa", { name: "qa", sessionId: "qa-session", mobile: false, mouse: { x: 0, y: 0, button: "none", buttons: 0 } });
  const receipt = await campaign.execute(["set-files", "qa", "input[type=file]", fixture]);
  const selected = calls.find(call => call.method === "DOM.setFileInputFiles");
  assert.deepEqual(receipt, { selector: "input[type=file]", files: [fixture], changeEventObserved: false, dispatched: ["input", "change"] });
  assert.deepEqual(selected.params, { backendNodeId: 19, files: [await resolveProofFixtureFile(process.cwd(), fixture)] });
  assert.equal(selected.sessionId, "qa-session");
  const resolveNode = calls.find(call => call.method === "DOM.resolveNode");
  assert.deepEqual(resolveNode.params, { backendNodeId: 19 });
  const dispatch = calls.find(call => call.method === "Runtime.callFunctionOn");
  assert.equal(dispatch.params.objectId, "file-input-object");
  assert.match(dispatch.params.functionDeclaration, /dispatchEvent\(new Event\("input"/);
  assert.match(dispatch.params.functionDeclaration, /dispatchEvent\(new Event\("change"/);
  assert.equal(dispatch.sessionId, "qa-session");
});

test("file chooser interception is an explicit page-scoped boolean", async () => {
  const calls = [];
  const socket = {
    onEvent: () => () => {},
    call: async (method, params, sessionId) => { calls.push({ method, params, sessionId }); return {}; },
  };
  const campaign = new FastCdpCampaign(socket, ".");
  campaign.contexts.set("qa", { name: "qa", sessionId: "qa-session", mobile: false, mouse: { x: 0, y: 0, button: "none", buttons: 0 } });
  assert.deepEqual(await campaign.execute(["intercept-file-chooser", "qa", true]), { enabled: true });
  assert.deepEqual(await campaign.execute(["intercept-file-chooser", "qa", false]), { enabled: false });
  assert.deepEqual(calls, [
    { method: "Page.setInterceptFileChooserDialog", params: { enabled: true }, sessionId: "qa-session" },
    { method: "Page.setInterceptFileChooserDialog", params: { enabled: false }, sessionId: "qa-session" },
  ]);
  await assert.rejects(campaign.execute(["intercept-file-chooser", "qa", "true"]), /explicit boolean/);
});

test("browser scenarios stay bound to the isolated loopback preview origin", () => {
  const origin = "http://127.0.0.1:8085/";
  assert.equal(normalizeLoopbackOrigin(origin), "http://127.0.0.1:8085");
  assert.equal(assertScenarioOrigin([["navigate", "default", "http://127.0.0.1:8085/"], ["open", "http://127.0.0.1:8085/help"]], origin), "http://127.0.0.1:8085");
  assert.throws(() => assertScenarioOrigin([["navigate", "default", "http://127.0.0.1:8080/"]], origin), /does not match its isolated preview origin/);
  assert.throws(() => assertScenarioOrigin([["navigate", "default", "http://localhost:8085/"]], origin), /does not match its isolated preview origin/);
  assert.throws(() => assertScenarioOrigin([["navigate", "default", "http://127.0.0.1:8085/"]]), /origin is required/);
  assert.throws(() => normalizeLoopbackOrigin("http://127.0.0.1:8085/other"), /plain HTTP loopback origin/);
  assert.throws(() => normalizeLoopbackOrigin("https://example.com/"), /plain HTTP loopback origin/);
});

const scenarioBrowserContextId = "isolated-context-1";
const scenarioOpenerTargetId = "scenario-page-1";
const scenarioTargets = [
  { targetId: scenarioOpenerTargetId, type: "page", url: "http://127.0.0.1:8095/", title: "X-Ray", browserContextId: scenarioBrowserContextId },
  { targetId: "reference-popup-1", type: "page", url: "https://www.worksafe.qld.gov.au/safety-and-prevention/hazards/workplace-hazards/dangerous-goods-and-substances/excavation", title: "Excavation", browserContextId: scenarioBrowserContextId, openerId: scenarioOpenerTargetId },
  { targetId: "other-context-page", type: "page", url: "https://private.example/", title: "Other context", browserContextId: "unrelated-context", openerId: scenarioOpenerTargetId },
  { targetId: "other-context-reference", type: "page", url: "https://www.worksafe.qld.gov.au/outside-scenario", title: "Other context reference", browserContextId: "unrelated-context", openerId: scenarioOpenerTargetId },
  { targetId: "unrelated-page", type: "page", url: "https://elsewhere.example/", title: "Unrelated opener", browserContextId: scenarioBrowserContextId, openerId: "other-opener" },
  { targetId: "scenario-worker", type: "service_worker", url: "https://www.worksafe.qld.gov.au/worker.js", title: "Worker", browserContextId: scenarioBrowserContextId, openerId: scenarioOpenerTargetId },
];

test("target inventory is limited to this isolated context and marks only direct page popups", () => {
  const snapshot = scenarioTargetSnapshot(scenarioTargets, scenarioBrowserContextId, scenarioOpenerTargetId);
  assert.deepEqual(snapshot.targets.map(target => target.targetId), [scenarioOpenerTargetId, "reference-popup-1", "unrelated-page", "scenario-worker"]);
  assert.deepEqual(snapshot.popups.map(target => target.targetId), ["reference-popup-1"]);
  assert.equal(snapshot.targets.find(target => target.targetId === scenarioOpenerTargetId).isScenarioPopup, false);
  assert.equal(snapshot.targets.find(target => target.targetId === "scenario-worker").isScenarioPopup, false);
});

test("popup wait matches HTTPS and isolated loopback origins, rejecting arbitrary HTTP hosts", () => {
  const snapshot = scenarioTargetSnapshot(scenarioTargets, scenarioBrowserContextId, scenarioOpenerTargetId);
  assert.equal(normalizeExpectedPopupOrigin("https://www.worksafe.qld.gov.au/"), "https://www.worksafe.qld.gov.au");
  assert.equal(normalizeExpectedPopupOrigin("http://127.0.0.1:8095/"), "http://127.0.0.1:8095");
  assert.equal(normalizeExpectedPopupOrigin("http://localhost:8095/"), "http://localhost:8095");
  assert.equal(findScenarioPopupForOrigin(snapshot, "https://www.worksafe.qld.gov.au")?.targetId, "reference-popup-1");
  assert.equal(findScenarioPopupForOrigin(snapshot, "https://www.byda.com.au"), null);
  assert.throws(() => normalizeExpectedPopupOrigin("http://www.worksafe.qld.gov.au"), /HTTPS or plain HTTP on 127.0.0.1\/localhost/);
  assert.throws(() => normalizeExpectedPopupOrigin("https://www.worksafe.qld.gov.au/reference"), /HTTPS or plain HTTP on 127.0.0.1\/localhost/);
});

test("popup close requires an exact previously observed direct popup still in the scenario context", () => {
  const snapshot = scenarioTargetSnapshot(scenarioTargets, scenarioBrowserContextId, scenarioOpenerTargetId);
  const observed = new Set(["reference-popup-1"]);
  assert.equal(assertScenarioPopupClosable(snapshot, "reference-popup-1", observed).url, scenarioTargets[1].url);
  assert.throws(() => assertScenarioPopupClosable(snapshot, scenarioOpenerTargetId, observed), /previously observed/);
  assert.throws(() => assertScenarioPopupClosable(snapshot, "unrelated-page", observed), /previously observed/);
  assert.throws(() => assertScenarioPopupClosable(snapshot, "other-context-page", observed), /previously observed/);
  assert.throws(() => assertScenarioPopupClosable(snapshot, "reference-popup-1", new Set()), /previously observed/);
});

test("origin-based popup close requires one previously observed popup in this context", () => {
  const snapshot = scenarioTargetSnapshot(scenarioTargets, scenarioBrowserContextId, scenarioOpenerTargetId);
  const observed = new Set(["reference-popup-1"]);
  assert.equal(assertScenarioPopupAtOriginClosable(snapshot, "https://www.worksafe.qld.gov.au", observed).targetId, "reference-popup-1");
  assert.throws(() => assertScenarioPopupAtOriginClosable(snapshot, "https://www.byda.com.au", observed), /No observed scenario-created page/);
  assert.throws(() => assertScenarioPopupAtOriginClosable(snapshot, "https://www.worksafe.qld.gov.au", new Set()), /No observed scenario-created page/);
  const onlyOtherContext = scenarioTargetSnapshot([scenarioTargets.find(target => target.targetId === "other-context-reference")], scenarioBrowserContextId, scenarioOpenerTargetId);
  assert.deepEqual(onlyOtherContext.popups, []);
  assert.throws(() => assertScenarioPopupAtOriginClosable(onlyOtherContext, "https://www.worksafe.qld.gov.au", observed), /No observed scenario-created page/);
  const multipleObserved = new Set([...observed, "reference-popup-2"]);
  assert.throws(() => assertScenarioPopupAtOriginClosable({
    ...snapshot,
    targets: [...snapshot.targets, { ...snapshot.popups[0], targetId: "reference-popup-2" }],
  }, "https://www.worksafe.qld.gov.au", multipleObserved), /Multiple observed/);
});

test("scenario target operations list popups and close only the exact popup already observed", async () => {
  const calls = [];
  let popupOpened = false;
  const socket = {
    onEvent: () => () => {},
    call: async (method, params) => {
      calls.push({ method, params });
      if (method === "Target.getTargets") return { targetInfos: popupOpened
        ? scenarioTargets
        : scenarioTargets.filter(target => target.targetId !== "reference-popup-1") };
      if (method === "Target.closeTarget") return { success: true };
      throw Error(`Unexpected CDP call ${method}`);
    },
  };
  const campaign = new FastCdpCampaign(socket, ".");
  campaign.contexts.set("qa", {
    name: "qa",
    browserContextId: scenarioBrowserContextId,
    targetId: scenarioOpenerTargetId,
    sessionId: "scenario-session",
    observedPopupIds: new Set(),
    mobile: false,
    mouse: { x: 0, y: 0, button: "none", buttons: 0 },
  });

  await assert.rejects(campaign.execute(["target-close-created", "qa", scenarioOpenerTargetId]), /previously observed/);
  assert.equal(calls.some(call => call.method === "Target.closeTarget"), false);
  await assert.rejects(campaign.execute(["target-close-origin", "qa", "https://www.worksafe.qld.gov.au"]), /No observed scenario-created page/);
  await assert.rejects(campaign.execute(["target-close-origin", "qa", "https://www.byda.com.au"]), /No observed scenario-created page/);
  assert.equal(calls.some(call => call.method === "Target.closeTarget"), false);

  const beforeClick = await campaign.execute(["target-list", "qa"]);
  assert.deepEqual(beforeClick.popups, []);
  popupOpened = true;
  const popup = await campaign.execute(["target-wait", "qa", "https://www.worksafe.qld.gov.au", 1_000]);
  assert.equal(popup.targetId, "reference-popup-1");
  const inventory = await campaign.execute(["target-list", "qa"]);
  assert.deepEqual(inventory.popups.map(popup => popup.targetId), ["reference-popup-1"]);
  const closed = await campaign.execute(["target-close-origin", "qa", "https://www.worksafe.qld.gov.au"]);
  assert.deepEqual(closed, {
    targetId: "reference-popup-1",
    url: scenarioTargets[1].url,
    closed: true,
  });
  assert.deepEqual(calls.filter(call => call.method === "Target.closeTarget"), [
    { method: "Target.closeTarget", params: { targetId: "reference-popup-1" } },
  ]);
  await assert.rejects(campaign.execute(["target-close-origin", "qa", "https://www.worksafe.qld.gov.au"]), /No observed scenario-created page/);
  assert.equal(calls.filter(call => call.method === "Target.closeTarget").length, 1);
});

test("a reload restarts the readiness predicate with the remaining deadline", async () => {
  const deadlines = [];
  const result = await waitAcrossNavigation(async (source, deadline) => {
    deadlines.push(deadline);
    assert.match(source, /hydrated/);
    if (deadlines.length === 1) throw Error("Runtime.evaluate: Inspected target navigated or closed");
    return true;
  }, "window.hydrated", 1000);
  assert.equal(result, true);
  assert.equal(deadlines.length, 2);
  assert.ok(deadlines[1] <= deadlines[0]);
});

test("readiness rejects product failures and bounds repeated navigation loss", async () => {
  let calls = 0;
  await assert.rejects(waitAcrossNavigation(async () => { calls++; throw Error("Product assertion failed"); }, "false", 1000), /Product assertion failed/);
  assert.equal(calls, 1);
  calls = 0;
  await assert.rejects(waitAcrossNavigation(async () => { calls++; throw Error("Runtime.evaluate: Inspected target navigated or closed"); }, "false", 1000), /navigated or closed/);
  assert.equal(calls, 4);
});

test("scenario assertions await async predicates and reject false results", async () => {
  const assertion = predicate => runInNewContext(scenarioAssertionSource(predicate, "Project isolation failed"));
  assert.equal(await assertion("async () => true"), true);
  assert.equal(await assertion("async () => ({ isolated: true })").then(value => value.isolated), true);
  assert.equal(await assertion("true"), true);
  await assert.rejects(assertion("async () => false"), /Project isolation failed/);
  await assert.rejects(assertion("false"), /Project isolation failed/);
  await assert.rejects(assertion("async () => { throw Error('predicate failed'); }"), /predicate failed/);
});

const request = { url: "http://127.0.0.1:8080/api/pricing-research", method: "GET" };
const event = { canceled: true, errorText: "net::ERR_ABORTED", type: "Fetch" };
const expectation = { url: request.url, observed: 0, maximum: 2 };
test("only the reviewed exact GET/HEAD fetch cancellation is recognized", () => {
  assert.equal(matchesExpectedCancellation(event, request, expectation), true);
  for (const altered of [{ canceled: false }, { errorText: "net::ERR_FAILED" }, { type: "Script" }, { type: "Stylesheet" }, { type: "Document" }]) {
    assert.equal(matchesExpectedCancellation({ ...event, ...altered }, request, expectation), false);
  }
  // HEAD availability probes (wireframe-SVG checks) are idempotent reads and
  // are expectable; side-effectful verbs never are.
  assert.equal(matchesExpectedCancellation(event, { ...request, method: "HEAD" }, expectation), true);
  assert.equal(matchesExpectedCancellation(event, { ...request, method: "POST" }, expectation), false);
  assert.equal(matchesExpectedCancellation(event, { ...request, method: "PUT" }, expectation), false);
  assert.equal(matchesExpectedCancellation(event, { ...request, method: "DELETE" }, expectation), false);
  assert.equal(matchesExpectedCancellation(event, { ...request, url: request.url + "?search=1" }, expectation), false);
  assert.equal(matchesExpectedCancellation(event, undefined, expectation), false);
  assert.equal(matchesExpectedCancellation(event, request, { ...expectation, observed: 2 }), false);
});

function runWait(predicate, values = {}, timeout = 500) {
  return runInNewContext(waitForFunctionSource(predicate, timeout), {
    ...values, document: {}, setTimeout, clearTimeout,
    requestAnimationFrame: fn => setTimeout(fn, 1), cancelAnimationFrame: clearTimeout,
    MutationObserver: class { observe() {} disconnect() {} },
  });
}
test("DOM-object readiness returns a serializable boolean, never the element graph", async () => {
  const node = {}; node.parent = node;
  assert.equal(await runWait("node", { node }), true);
});
test("asynchronous false predicates keep waiting until actual readiness", async () => {
  const counter = { calls: 0 };
  assert.equal(await runWait("async () => ++counter.calls >= 3", { counter }), true);
  assert.equal(counter.calls, 3);
});
test("asynchronous predicate rejection and deadline fail closed", async () => {
  await assert.rejects(runWait("async () => { throw Error('predicate failed'); }"), /predicate failed/);
  await assert.rejects(runWait("async () => false", {}, 25), /deadline/);
});

function runControlValue(opcode, selector, value, node) {
  class Input { }
  class TextArea { }
  class Select { }
  const prototype = opcode === "select" ? Select.prototype : Input.prototype;
  Object.defineProperty(prototype, "value", {
    get() { return this._value; },
    set(next) { this._value = next; },
  });
  Object.setPrototypeOf(node, prototype);
  node.tagName = opcode === "select" ? "SELECT" : "INPUT";
  const observedEvents = [];
  node.focus = () => { node.focused = true; };
  node.dispatchEvent = event => { observedEvents.push(event.type); };
  const actual = runInNewContext(controlValueSource(opcode, selector, value), {
    document: { querySelector: requested => requested === selector ? node : null },
    window: { HTMLInputElement: Input, HTMLTextAreaElement: TextArea, HTMLSelectElement: Select },
    Event: class { constructor(type, options) { this.type = type; this.bubbles = options.bubbles; } },
    Array,
  });
  return { actual, node, observedEvents };
}

test("fill uses the native setter and bubbles input/change for controlled fields", () => {
  const { actual, node, observedEvents } = runControlValue("fill", "#asset-owner", "Synthetic utility", { type: "text", _value: "" });
  assert.equal(actual.selector, "#asset-owner");
  assert.equal(actual.value, "Synthetic utility");
  assert.equal(actual.tagName, "input");
  assert.equal(actual.action, "fill");
  assert.equal(node.focused, true);
  assert.deepEqual(observedEvents, ["input", "change"]);
});

test("select chooses an existing option and dispatches both framework events", () => {
  const { actual, node, observedEvents } = runControlValue("select", "#service-type", "water", { _value: "", options: [{ value: "water" }, { value: "gas" }] });
  assert.equal(actual.value, "water");
  assert.equal(actual.tagName, "select");
  assert.deepEqual(observedEvents, ["input", "change"]);
  assert.equal(node.focused, true);
});

test("control value actions reject missing selectors, unsupported elements and absent options", () => {
  assert.throws(() => controlValueSource("click", "#button", "x"), /Unsupported/);
  assert.throws(() => controlValueSource("fill", "", "x"), /selector/);
  assert.throws(() => runInNewContext(controlValueSource("fill", "#missing", "x"), { document: { querySelector: () => null } }), /No control matches/);
  assert.throws(() => runControlValue("select", "#service-type", "unknown", { _value: "", options: [{ value: "water" }] }), /No select option has value/);
});

function runClickSelector(selector, nodes) {
  const node = nodes[0];
  if (node) {
    node.matches = value => value.includes("button") && node.tagName === "BUTTON" || value.includes("summary") && node.tagName === "SUMMARY";
    node.getAttribute ??= name => name === "aria-label" ? node.ariaLabel ?? null : name === "aria-disabled" ? node.ariaDisabled ?? null : null;
    node.scrollIntoView = () => { node.scrolled = true; };
    node.getBoundingClientRect = () => node.rect ?? { left: 10, top: 20, width: 80, height: 30 };
    node.getClientRects = () => node.hidden ? [] : [{}];
    node.contains = candidate => candidate === node;
  }
  return runInNewContext(clickSelectorSource(selector), {
    document: { querySelectorAll: value => value === selector ? nodes : [] , elementFromPoint: () => node?.hit ?? node },
    getComputedStyle: target => target.style ?? { display: "block", visibility: "visible", pointerEvents: "auto" },
    innerWidth: 1024,
    innerHeight: 768,
  });
}

test("click-selector resolves exactly one real, visible, unoccluded pointer target", () => {
  const button = { tagName: "BUTTON", innerText: "Save", disabled: false, style: { display: "block", visibility: "visible", pointerEvents: "auto" } };
  const target = runClickSelector("#save", [button]);
  assert.equal(target.x, 50);
  assert.equal(target.y, 35);
  assert.equal(target.label, "Save");
  assert.equal(button.scrolled, true);
});

test("click-selector refuses ambiguous, disabled, hidden, offscreen, occluded or noninteractive targets", () => {
  const makeButton = () => ({ tagName: "BUTTON", disabled: false, style: { display: "block", visibility: "visible", pointerEvents: "auto" } });
  assert.throws(() => runClickSelector("#save", [makeButton(), makeButton()]), /exactly one/);
  const disabled = makeButton(); disabled.disabled = true;
  assert.throws(() => runClickSelector("#save", [disabled]), /disabled/);
  const hidden = makeButton(); hidden.hidden = true;
  assert.throws(() => runClickSelector("#save", [hidden]), /hidden/);
  const offscreen = makeButton(); offscreen.rect = { left: -40, top: 0, width: 20, height: 20 };
  assert.throws(() => runClickSelector("#save", [offscreen]), /outside the visible viewport/);
  const occluded = makeButton(); occluded.hit = {};
  assert.throws(() => runClickSelector("#save", [occluded]), /occluded/);
  const noninteractive = { tagName: "DIV" };
  assert.throws(() => runClickSelector("#target", [noninteractive]), /requires a button/);
});

test("context-scoped key operations dispatch Ctrl+Z as real CDP down and up events", async () => {
  const calls = [];
  const socket = {
    onEvent: () => () => {},
    call: async (method, params, sessionId) => { calls.push({ method, params, sessionId }); return {}; },
  };
  const campaign = new FastCdpCampaign(socket, ".");
  campaign.contexts.set("desktop", { sessionId: "desktop-session" });
  const receipt = await campaign.execute(["key", "desktop", "z", 2]);
  assert.deepEqual(receipt, { key: "z", modifiers: 2, method: "Input.dispatchKeyEvent down/up" });
  assert.deepEqual(calls, [
    { method: "Input.dispatchKeyEvent", sessionId: "desktop-session", params: { key: "z", code: "KeyZ", windowsVirtualKeyCode: 90, nativeVirtualKeyCode: 90, modifiers: 2, isKeypad: false, type: "keyDown", text: "z", unmodifiedText: "z", autoRepeat: false } },
    { method: "Input.dispatchKeyEvent", sessionId: "desktop-session", params: { key: "z", code: "KeyZ", windowsVirtualKeyCode: 90, nativeVirtualKeyCode: 90, modifiers: 2, isKeypad: false, type: "keyUp" } },
  ]);
  campaign.removeEventListener();
});

test("context-scoped key operations dispatch Ctrl+K and digit shortcuts as real CDP down and up events", async () => {
  const calls = [];
  const socket = {
    onEvent: () => () => {},
    call: async (method, params, sessionId) => { calls.push({ method, params, sessionId }); return {}; },
  };
  const campaign = new FastCdpCampaign(socket, ".");
  campaign.contexts.set("desktop", { sessionId: "desktop-session" });
  const ctrlK = await campaign.execute(["key", "desktop", "k", 2]);
  const digit = await campaign.execute(["key", "desktop", "3", 0]);
  assert.deepEqual(ctrlK, { key: "k", modifiers: 2, method: "Input.dispatchKeyEvent down/up" });
  assert.deepEqual(digit, { key: "3", modifiers: 0, method: "Input.dispatchKeyEvent down/up" });
  assert.deepEqual(calls, [
    { method: "Input.dispatchKeyEvent", sessionId: "desktop-session", params: { key: "k", code: "KeyK", windowsVirtualKeyCode: 75, nativeVirtualKeyCode: 75, modifiers: 2, isKeypad: false, type: "keyDown", text: "k", unmodifiedText: "k", autoRepeat: false } },
    { method: "Input.dispatchKeyEvent", sessionId: "desktop-session", params: { key: "k", code: "KeyK", windowsVirtualKeyCode: 75, nativeVirtualKeyCode: 75, modifiers: 2, isKeypad: false, type: "keyUp" } },
    { method: "Input.dispatchKeyEvent", sessionId: "desktop-session", params: { key: "3", code: "Digit3", windowsVirtualKeyCode: 51, nativeVirtualKeyCode: 51, modifiers: 0, isKeypad: false, type: "keyDown", text: "3", unmodifiedText: "3", autoRepeat: false } },
    { method: "Input.dispatchKeyEvent", sessionId: "desktop-session", params: { key: "3", code: "Digit3", windowsVirtualKeyCode: 51, nativeVirtualKeyCode: 51, modifiers: 0, isKeypad: false, type: "keyUp" } },
  ]);
  campaign.removeEventListener();
});
