import test from "node:test";
import assert from "node:assert/strict";
import { emptyProject } from "./model.ts";
import { layoutPrompt, layoutResultSchema, validateLayoutProposal } from "./layoutAi.ts";
import { proposeArchitectAi } from "../../lib/architectAi.server.ts";
import { materialAiStatus } from "../../lib/materialAi.server.ts";

function makeRequest(overrides: Record<string, unknown> = {}) {
  return {
    schema: "xray.architect-ai-request/v1" as const,
    requestId: crypto.randomUUID(),
    projectId: "proj-ai-98",
    designRevision: 1,
    levelId: "lvl-ground",
    width: 9000,
    depth: 6000,
    height: 2700,
    brief: "Open-plan studio with stacker door to patio, cavity slider to bathroom, and awning windows.",
    ...overrides,
  };
}

function makeProject() {
  const p = emptyProject("proj-ai-98");
  p.levels[0].id = "lvl-ground";
  return p;
}

test("#98: passes openingType through schema and validateLayoutProposal and assigns unique wall names", () => {
  const project = makeProject();
  const request = makeRequest({ preferredOpeningType: "stacker" });
  assert.match(layoutPrompt(request), /stacker/);
  const rawResult = {
    name: "Studio layout",
    assumptions: ["Envelope 9000 x 6000 mm used."],
    walls: [
      { a: [0, 0], b: [9000, 0] },
      { a: [9000, 0], b: [9000, 6000] },
      { a: [9000, 6000], b: [0, 6000] },
      { a: [0, 6000], b: [0, 0] },
    ],
    openings: [
      { wallIndex: 0, kind: "door" as const, openingType: "stacker" as const, offset: 4500, width: 3600, height: 2100, sill: 0 },
      { wallIndex: 1, kind: "door" as const, openingType: "hinged" as const, offset: 2000, width: 870, height: 2100, sill: 0 },
      { wallIndex: 2, kind: "window" as const, openingType: "awning" as const, offset: 4500, width: 1200, height: 1200, sill: 900 },
    ],
    rooms: [{ name: "Studio", point: [4500, 3000] }],
  };
  assert.equal(layoutResultSchema.parse(rawResult).openings[0].openingType, "stacker");
  const validated = validateLayoutProposal(project, request, rawResult);
  assert.deepEqual(validated.project.walls.map((w) => w.name), ["Wall 1", "Wall 2", "Wall 3", "Wall 4"]);
  assert.deepEqual(
    validated.project.openings.map((o) => o.openingType),
    ["stacker", "hinged", "awning"],
  );
});

test("#98: rejects single hinged door leaf wider than 1200 mm while allowing double/sliding/bifold", () => {
  const project = makeProject();
  const request = makeRequest();
  const baseWalls = [
    { a: [0, 0], b: [9000, 0] },
    { a: [9000, 0], b: [9000, 6000] },
    { a: [9000, 6000], b: [0, 6000] },
    { a: [0, 6000], b: [0, 0] },
  ];
  assert.throws(
    () =>
      validateLayoutProposal(project, request, {
        name: "Wide hinged",
        assumptions: [],
        walls: baseWalls,
        openings: [{ wallIndex: 0, kind: "door", openingType: "hinged", offset: 4500, width: 1500, height: 2100, sill: 0 }],
        rooms: [{ name: "Studio", point: [4500, 3000] }],
      }),
    /wider than 1,?200 mm/,
  );
  // Omitted openingType on a door defaults to single hinged, so > 1200 mm is also rejected
  assert.throws(
    () =>
      validateLayoutProposal(project, request, {
        name: "Wide default hinged",
        assumptions: [],
        walls: baseWalls,
        openings: [{ wallIndex: 0, kind: "door", offset: 4500, width: 1400, height: 2100, sill: 0 }],
        rooms: [{ name: "Studio", point: [4500, 3000] }],
      }),
    /wider than 1,?200 mm/,
  );
  // Double / sliding / bifold > 1200 mm are accepted
  const wideDouble = validateLayoutProposal(project, request, {
    name: "Double door",
    assumptions: [],
    walls: baseWalls,
    openings: [{ wallIndex: 0, kind: "door", openingType: "double", offset: 4500, width: 1800, height: 2100, sill: 0 }],
    rooms: [{ name: "Studio", point: [4500, 3000] }],
  });
  assert.equal(wideDouble.project.openings[0].openingType, "double");
});

test("#98: snaps corners within 25 mm, clamps minor opening overhangs, resolves off-wall room labels, and notes envelope differences", () => {
  const project = makeProject();
  const request = makeRequest({ width: 9000, depth: 6000 });
  const validated = validateLayoutProposal(project, request, {
    name: "Snapped studio",
    assumptions: ["Open studio plan"],
    walls: [
      { a: [0, 0], b: [7000, 0] },
      { a: [7015, 8], b: [7000, 5000] }, // 17 mm off corner -> snaps to [7000, 0]
      { a: [7000, 5000], b: [0, 5012] },
      { a: [-10, 5000], b: [5, -6] }, // snaps to [0, 5000] and [0, 0]
    ],
    openings: [
      // Overhangs past end of 7000 mm wall by 40 mm -> clamped to 7000 - 450 = 6550
      { wallIndex: 0, kind: "door", openingType: "hinged", offset: 6590, width: 900, height: 2100, sill: 0 },
    ],
    rooms: [
      // Slightly outside/on-wall at (-120, 2500) -> resolved to closed polygon centroid
      { name: "Studio", point: [-120, 2500] },
    ],
  });
  assert.equal(validated.project.openings[0].offset, 6550);
  assert.ok(validated.result.assumptions.some((a) => /Envelope note:/.test(a)));
  assert.ok(validated.project.roomTags[0].point[0] > 0 && validated.project.roomTags[0].point[1] > 0);
});

test("#98: architectAi.server strips markdown JSON fences and reports MAX_TOKENS clearly; materialAiStatus avoids misleading phrasing", async () => {
  const env = { GEMINI_API_KEY: "fixture-secret-not-live", XRAY_AI_WEB_ENABLED: "true" };
  const req = makeRequest();
  const reply = {
    name: "Fenced",
    assumptions: [],
    walls: [
      { a: [0, 0], b: [9000, 0] },
      { a: [9000, 0], b: [9000, 6000] },
      { a: [9000, 6000], b: [0, 6000] },
      { a: [0, 6000], b: [0, 0] },
    ],
    openings: [],
    rooms: [{ name: "Room", point: [4500, 3000] }],
  };
  const fenced = await proposeArchitectAi(JSON.stringify(req), {
    env,
    fetcher: async () =>
      Response.json({
        candidates: [
          {
            finishReason: "STOP",
            content: { parts: [{ text: "```json\n" + JSON.stringify(reply) + "\n```" }] },
          },
        ],
      }),
  });
  assert.equal(fenced.result.name, "Fenced");
  await assert.rejects(
    () =>
      proposeArchitectAi(JSON.stringify(req), {
        env,
        fetcher: async () => Response.json({ candidates: [{ finishReason: "MAX_TOKENS" }] }),
      }),
    /incomplete \(MAX_TOKENS/,
  );
  assert.doesNotMatch(materialAiStatus(env).message, /Selected drawing images will be sent/);
});
