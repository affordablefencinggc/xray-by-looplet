import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const HOOK_CALL_RE = /\buse(?:State|Effect|LayoutEffect|Memo|Callback|Ref|Reducer|Context|Id|Studio|LiveAssistant|SyncExternalStore|Transition|DeferredValue)\s*\(/g;

function extractFunctionBody(source: string, marker: string): string {
  const start = source.indexOf(marker);
  assert.ok(start >= 0, `Could not find ${marker}`);
  const braceStart = source.indexOf("{", start);
  assert.ok(braceStart >= 0, `Could not find opening brace for ${marker}`);
  let depth = 0;
  for (let i = braceStart; i < source.length; i += 1) {
    const ch = source[i];
    if (ch === "{") depth += 1;
    else if (ch === "}") {
      depth -= 1;
      if (depth === 0) return source.slice(braceStart, i + 1);
    }
  }
  throw new Error(`Unterminated body for ${marker}`);
}

test("LiveAssistant invokes all React hooks unconditionally before early return (!panel.rect)", () => {
  const source = readFileSync(new URL("./LiveAssistant.tsx", import.meta.url), "utf8");
  const body = extractFunctionBody(source, "export function LiveAssistant(");
  const guardIndex = body.indexOf("if (!panel.rect) return null;");
  assert.ok(guardIndex > 0, "Expected early guard if (!panel.rect) return null; in LiveAssistant");

  const afterGuard = body.slice(guardIndex + "if (!panel.rect) return null;".length);
  const hooksAfterGuard = [...afterGuard.matchAll(HOOK_CALL_RE)].map((m) => m[0]);
  assert.deepEqual(
    hooksAfterGuard,
    [],
    `Found hook call(s) after early return (!panel.rect): ${hooksAfterGuard.join(", ")}`,
  );
});

test("LiveAssistant gates launcher aria-controls on open state", () => {
  const source = readFileSync(new URL("./LiveAssistant.tsx", import.meta.url), "utf8");
  assert.match(source, /aria-controls=\{open \? "live-assistant-panel" : undefined\}/);
  assert.doesNotMatch(source, /aria-controls="live-assistant-panel"/);
});

test("M7 integration hygiene: Studio project-tabs ARIA, tour stays open on video play in Live Assistant, IndustryDraftWorkbench trade init, appTools displayProjectName", () => {
  const studio = readFileSync(new URL("./Studio.tsx", import.meta.url), "utf8");
  assert.match(studio, /<nav className="project-tabs-bar"[^>]*aria-label="Open project tabs">/);
  assert.doesNotMatch(studio, /project-tabs-bar[^>]*role="tablist"/);
  assert.match(studio, /onPlayStageVideo=\{[\s\S]*?xray:play-walkthrough-video/);
  assert.doesNotMatch(studio, /onPlayStageVideo=\{[\s\S]*?setTourOpen\(false\)/);

  const appTools = readFileSync(new URL("./assistant/appTools.ts", import.meta.url), "utf8");
  assert.match(appTools, /projectName:\s*displayProjectName\(state\.job\.name\)/);

  const workbench = readFileSync(new URL("./industries/IndustryDraftWorkbench.tsx", import.meta.url), "utf8");
  assert.match(workbench, /const \[industry, setIndustry\] = useState<IndustryDraftId>\(\(\) => \{[\s\S]*?readSelectedTrade\(\)/);
});

test("#150 LiveAssistant keeps the conversation visible and blocks Skills/Help/drawer switches while a turn is running", () => {
  const source = readFileSync(new URL("./LiveAssistant.tsx", import.meta.url), "utf8");
  assert.match(source, /if \(chat\.busy && drawer !== null\)\s*\{\s*setDrawer\(null\);/);
  assert.match(source, /const openDrawer = \(value: typeof drawer\) => \{\s*if \(chat\.busy && value !== null\) return;/);
  assert.match(source, /if \(chatBusyRef\.current\) return;/);
});
