import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { fencingJobSchema } from "./domain.ts";
import { projectFailureText } from "./projectFailureText.ts";

// B-03 (wk-b02, 2026-11-07): the Project library showed a ZodError's message, a JSON array, as the reason a copy or an open was refused.
// A refusal that comes from a record failing its checks is said in one plain sentence; every sentence the app already wrote itself passes through unchanged.
const zodFailure = () => {
  const result = fencingJobSchema.safeParse({ id: "x" });
  assert.equal(result.success, false);
  return (result as { error: Error }).error;
};

describe("project failure text", () => {
  it("says a failed record check in one plain sentence for a copy, and that nothing was written or changed", () => {
    const error = zodFailure();
    assert.match(error.message.trim(), /^\[/, "the raw message is a JSON array");
    const text = projectFailureText(error, "duplicate", "The project could not be duplicated.");
    assert.equal(text, "The copy was not made. This project's saved record did not pass its checks, so nothing was written and the original is unchanged.");
    assert.doesNotMatch(text, /[\[\]{}"]/);
  });
  it("has the equivalent sentence for opening a project, and for the other library actions", () => {
    const error = zodFailure();
    assert.equal(projectFailureText(error, "open", "Project could not be opened."), "The project was not opened. Its saved record did not pass its checks, so nothing was written and nothing was changed.");
    for (const action of ["bin", "delete", "purge", "archive"] as const) {
      const text = projectFailureText(error, action, "x");
      assert.match(text, /did not pass its checks/);
      assert.match(text, /nothing was (written|changed)/);
      assert.doesNotMatch(text, /[\[\]{}"]/);
    }
  });
  it("treats any message that is a JSON array of issues the same way, not only a ZodError instance", () => {
    const raw = JSON.stringify([{ code: "custom", path: ["documentWorkspaces", "doc-sample", "revisionHistory", 0], message: "Revision events require unique IDs." }], null, 2);
    assert.equal(projectFailureText(new Error(raw), "duplicate", "fallback"), projectFailureText(zodFailure(), "duplicate", "fallback"));
    assert.equal(projectFailureText(new Error("[{\"code\":\"custom\"}]"), "open", "fallback"), projectFailureText(zodFailure(), "open", "fallback"));
  });
  it("leaves every sentence the app already wrote itself exactly as it was", () => {
    const sentences = [
      "The source project changed while its copy was being prepared. Nothing was opened; try again.",
      "The new project already contains a source record for plan.pdf; refusing to overwrite it.",
      "The duplicate's design were not confirmed saved.",
      "Project storage is unavailable.",
      "[draft] a message that starts with a bracket but is not a list of issues",
      "",
    ];
    for (const sentence of sentences) for (const action of ["open", "duplicate", "bin", "delete", "purge", "archive"] as const)
      assert.equal(projectFailureText(new Error(sentence), action, "fallback"), sentence === "" ? "" : sentence);
  });
  it("uses the fallback sentence when the failure is not an Error", () => {
    assert.equal(projectFailureText("boom", "duplicate", "The project could not be duplicated."), "The project could not be duplicated.");
    assert.equal(projectFailureText(undefined, "open", "Project could not be opened."), "Project could not be opened.");
  });
});
