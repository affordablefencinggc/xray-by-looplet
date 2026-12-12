import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  AI_DATA_FLOW_STATEMENT,
  AI_OFF_KEY_PREFIX,
  AI_OFF_MESSAGE,
  aiOffStorageKey,
  getActivePrivacyProjectId,
  isProjectAiOff,
  setActivePrivacyProjectId,
  setProjectAiOff,
  subscribeAiPrivacy,
} from "./aiPrivacy.ts";
import { assistantStatus, assistantTurn } from "./assistant/transport.ts";
import { AssistantTransportError } from "./assistant/providerRetry.ts";
import { sourceGeometryArgs } from "./assistant/sourceGeometry.ts";

function fakeStorage(initial: Record<string, string> = {}) {
  const map = new Map<string, string>(Object.entries(initial));
  return {
    map,
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
    removeItem: (key: string) => {
      map.delete(key);
    },
  };
}

test("SEC: per-project AI-off switch persists under xray:ai-off:<projectId> and isolates projects", () => {
  const storage = fakeStorage();
  assert.equal(aiOffStorageKey("proj-a"), `${AI_OFF_KEY_PREFIX}proj-a`);
  assert.equal(isProjectAiOff("proj-a", storage), false);
  assert.equal(isProjectAiOff("proj-b", storage), false);

  let notified = 0;
  const unsub = subscribeAiPrivacy(() => {
    notified += 1;
  });
  try {
    assert.equal(setProjectAiOff("proj-a", true, storage), true);
    assert.equal(storage.getItem("xray:ai-off:proj-a"), "1");
    assert.equal(isProjectAiOff("proj-a", storage), true);
    assert.equal(isProjectAiOff("proj-b", storage), false, "other projects stay unaffected");
    assert.ok(notified >= 1);

    assert.equal(setProjectAiOff("proj-a", false, storage), true);
    assert.equal(storage.getItem("xray:ai-off:proj-a"), null);
    assert.equal(isProjectAiOff("proj-a", storage), false);
  } finally {
    unsub();
  }

  const broken = {
    getItem: () => {
      throw Error("blocked");
    },
    setItem: () => {
      throw Error("quota");
    },
    removeItem: () => {
      throw Error("blocked");
    },
  };
  assert.equal(isProjectAiOff("proj-a", broken), false);
  assert.equal(setProjectAiOff("proj-a", true, broken), false);
});

test("SEC: Data-Flow Statement names Google Gemini, MiniMax and ChatGPT and confirms zero bytes leave when AI is off", () => {
  assert.match(AI_DATA_FLOW_STATEMENT.summary, /zero drawing/i);
  assert.match(AI_DATA_FLOW_STATEMENT.summary, /leave this machine/i);
  const names = AI_DATA_FLOW_STATEMENT.providers.map((p) => p.name);
  assert.ok(names.includes("Google Gemini"), "must name Google Gemini");
  assert.ok(names.includes("MiniMax"), "must name MiniMax");
  assert.ok(names.includes("ChatGPT"), "must name ChatGPT");
});

test("SEC: assistantStatus and assistantTurn make zero outbound AI requests when AI is off for the project", async () => {
  const originalFetch = globalThis.fetch;
  const originalStorage = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  const prevActive = getActivePrivacyProjectId();
  const storage = fakeStorage();
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: storage });

  let fetchCalls = 0;
  globalThis.fetch = async () => {
    fetchCalls += 1;
    throw Error("Network must not be called when AI is off");
  };

  try {
    setActivePrivacyProjectId("proj-offline");
    setProjectAiOff("proj-offline", true, storage);

    const geminiStatus = await assistantStatus("gemini", "proj-offline");
    const minimaxStatus = await assistantStatus("minimax");
    assert.equal(geminiStatus.available, false);
    assert.equal(geminiStatus.message, AI_OFF_MESSAGE);
    assert.equal(minimaxStatus.available, false);
    assert.equal(minimaxStatus.message, AI_OFF_MESSAGE);
    assert.equal(fetchCalls, 0);

    const controller = new AbortController();
    await assert.rejects(
      () =>
        assistantTurn(
          {
            schema: "xray.assistant-request/v1",
            requestId: "11111111-1111-4111-8111-111111111111",
            contents: [{ role: "user", parts: [{ text: "Current X-Ray project ID: proj-offline\nHello" }] }],
            declarations: [],
            webSearch: false,
          },
          controller.signal,
          "minimax",
        ),
      (err: unknown) =>
        err instanceof AssistantTransportError &&
        err.retryable === false &&
        err.message === AI_OFF_MESSAGE,
    );
    assert.equal(fetchCalls, 0, "zero outbound AI calls when AI is off");
  } finally {
    globalThis.fetch = originalFetch;
    setActivePrivacyProjectId(prevActive);
    if (originalStorage) Object.defineProperty(globalThis, "localStorage", originalStorage);
    else Reflect.deleteProperty(globalThis, "localStorage");
  }
});

test("SEC: SettingsRail, RenderStudio, AiMaterialReviewPanel, ArchitectAi and transports enforce isProjectAiOff", () => {
  const read = (rel: string) => readFileSync(new URL(rel, import.meta.url), "utf8");
  assert.match(read("./SettingsRail.tsx"), /project-ai-off-toggle/);
  assert.match(read("./SettingsRail.tsx"), /ai-data-flow-statement/);
  assert.match(read("./AiMaterialReviewPanel.tsx"), /isProjectAiOff\(projectId\)/);
  assert.match(read("./materialAiTransport.ts"), /isProjectAiOff\(projectId\)/);
  assert.match(read("./architect/ArchitectAi.tsx"), /isProjectAiOff\(p\.id\)/);
  assert.match(read("./architect/layoutTransport.ts"), /isProjectAiOff\(r\.projectId\)/);
  assert.match(read("./RenderStudio.tsx"), /isProjectAiOff\(s\.job\.id\)/);
  assert.match(read("./voiceTransport.ts"), /isProjectAiOff\(projectId\)/);
  assert.match(read("./assistant/useAssistantChat.ts"), /isProjectAiOff\(jobId\)/);
});

test("#190: sourceGeometryArgs accepts sheet 120 up to 2000 and rejects 2001", () => {
  assert.equal(sourceGeometryArgs.safeParse({ expectedJobId: "job-1", page: 120 }).success, true);
  assert.equal(sourceGeometryArgs.safeParse({ expectedJobId: "job-1", page: 2000 }).success, true);
  assert.equal(sourceGeometryArgs.safeParse({ expectedJobId: "job-1", page: 2001 }).success, false);
});

test("#192: read-only window blocks Rotate left / Rotate right in WorkspaceStartup and Studio", () => {
  const read = (rel: string) => readFileSync(new URL(rel, import.meta.url), "utf8");
  const startup = read("./WorkspaceStartup.tsx");
  assert.match(startup, /rotate left\|rotate right/i);
  assert.match(startup, /\.document-page-rotation-button/);
  const studio = read("./Studio.tsx");
  assert.match(studio, /canRotate:\s*\(sheet:\s*number\)\s*=>\s*\{\s*if\s*\(readOnlyWindow\)\s*return false;/);
});
