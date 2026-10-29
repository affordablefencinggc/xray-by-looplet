import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { currentBomIssues, REVIEWER_NEEDED_TO_ACCEPT } from "./bomCurrentIssues.ts";
import type { BomIssue } from "./bomContract.ts";

// B-02 follow-up (2026-10-30): "Resolve before generating" drops an assumption once it is accepted, and a missing reviewer name is said
// plainly, not as a failed build.
const issue = (code: BomIssue["code"], path: string | null, message = "m"): BomIssue => ({ code, message, entityId: null, path } as BomIssue);
const spacing = issue("assumption", "recipeSet.recipe-a.assumptions.cb-spacing");
const material = issue("assumption", "recipeSet.recipe-a.assumptions.cb-material");
const otherRecipe = issue("assumption", "recipeSet.recipe-b.assumptions.cb-spacing");
const allowance = issue("assumption", "recipeSet.recipe-a.allowances.waste");
const review = issue("review", "runs.approval");
const recipesWith = (statuses: Record<string, string>) => [{ id: "recipe-a", assumptions: Object.entries(statuses).map(([id, status]) => ({ id, status })) }];

describe("Resolve before generating", () => {
  it("drops an assumption the reviewer has accepted since the check, and keeps everything else", () => {
    const all = [spacing, material, otherRecipe, allowance, review];
    assert.deepEqual(currentBomIssues(all, recipesWith({ "cb-spacing": "accepted", "cb-material": "unresolved" })), [material, otherRecipe, allowance, review]);
    assert.deepEqual(currentBomIssues(all, recipesWith({ "cb-spacing": "accepted", "cb-material": "accepted" })), [otherRecipe, allowance, review]);
    assert.equal(currentBomIssues(all, recipesWith({ "cb-spacing": "unresolved" })), all, "nothing accepted: the same list");
    assert.deepEqual(currentBomIssues([spacing, material], recipesWith({ "cb-spacing": "unresolved", "cb-material": "unresolved" })), [spacing, material]);
  });

  it("once every listed assumption is accepted the list is empty, so the panel leaves its issue list", () => {
    const accepted = recipesWith({ "cb-spacing": "accepted", "cb-material": "accepted" });
    assert.deepEqual(currentBomIssues([spacing, material], accepted), []);
    // BomPanel.tsx shows the issue list only while it has issues to list (or a stored check failed); with none it shows the next state.
    const panel = readFileSync(new URL("./BomPanel.tsx", import.meta.url), "utf8");
    assert.match(panel, /if \(compileIssues\.length > 0 \|\| state\.lastFailure\?\.kind === "domain"\) return "domain-issues";/);
  });

  it("the panel is given the current list, and a missing reviewer is a recipe notice, not a failed build", () => {
    const studio = readFileSync(new URL("./Studio.tsx", import.meta.url), "utf8");
    assert.match(studio, /compileIssues=\{currentBomIssues\(compileIssues, activeRecipes\)\}/);
    const accept = studio.slice(studio.indexOf("async function acceptAssumption("), studio.indexOf("async function reopenAssumption("));
    assert.match(accept, /if \(!actor\) \{\s*setRecipePersistenceError\(REVIEWER_NEEDED_TO_ACCEPT\); setRecipeStale\(false\);\s*return;\s*\}/);
    assert.doesNotMatch(accept, /if \(!actor\) \{\s*setTransportStatus/);
    assert.match(REVIEWER_NEEDED_TO_ACCEPT, /^Enter your name under Responsible estimator first\./);
    assert.match(studio, /<span>Responsible estimator<\/span>/, "the words name the field the person can see");
  });
});
