/**
 * What the Project library says when a project action is refused.
 *
 * B-03 (wk-b02, 2026-11-07): the library put `failure.message` on the screen, and the message of a record that fails its checks (a ZodError) is a JSON array of issues.
 * A refusal that comes from a record failing its checks is said in one plain sentence that says what did not happen and that nothing was written or changed; every sentence the
 * app already wrote itself passes through unchanged, and a failure that is not an Error uses the fallback sentence the caller names.
 */
export type ProjectAction = "open" | "duplicate" | "bin" | "delete" | "purge" | "archive";

const RECORD_CHECK_SENTENCES: Record<ProjectAction, string> = {
  open: "The project was not opened. Its saved record did not pass its checks, so nothing was written and nothing was changed.",
  duplicate: "The copy was not made. This project's saved record did not pass its checks, so nothing was written and the original is unchanged.",
  bin: "The recycle bin change was not made. A saved record did not pass its checks, so nothing was written and nothing was changed.",
  delete: "The project was not deleted. A saved record did not pass its checks, so nothing was removed and nothing was changed.",
  purge: "The expired projects were not deleted. A saved record did not pass its checks, so nothing was removed and nothing was changed.",
  archive: "The archive change was not made. A saved record did not pass its checks, so nothing was written and nothing was changed.",
};

/** A ZodError, or any message that is a JSON array of issue objects. */
function isRecordCheckFailure(failure: unknown): boolean {
  if (typeof failure !== "object" || failure === null) return false;
  if ((failure as { name?: unknown }).name === "ZodError" && Array.isArray((failure as { issues?: unknown }).issues)) return true;
  const message = (failure as { message?: unknown }).message;
  return typeof message === "string" && /^\s*\[\s*\{/.test(message);
}

export function projectFailureText(failure: unknown, action: ProjectAction, fallback: string): string {
  if (isRecordCheckFailure(failure)) return RECORD_CHECK_SENTENCES[action];
  return failure instanceof Error ? failure.message : fallback;
}
