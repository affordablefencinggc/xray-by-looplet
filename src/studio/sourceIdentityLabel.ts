/**
 * Z-01: which source this copy of the app was built from, in words. The build wrapper (scripts/with-app-env.mjs, through
 * scripts/source-identity.mjs) puts the commit, the number of uncommitted changed files and a SHA-256 of those changes into VITE_ variables.
 */
export type SourceIdentityEnv = { VITE_XRAY_SOURCE_COMMIT?: unknown; VITE_XRAY_SOURCE_CHANGED_FILES?: unknown; VITE_XRAY_SOURCE_DIFF_SHA256?: unknown };
/** `text` is the sentence (abbreviated hashes); `full` gives the whole commit and changes SHA-256, to match against a build record. */
export type SourceIdentityLabel = { known: boolean; commit?: string; clean?: boolean; text: string; full?: string };

const UNKNOWN = "The source this copy was built from was not recorded (it was not built through the project's build wrapper).";

export function describeSourceIdentity(env: SourceIdentityEnv): SourceIdentityLabel {
  const commit = typeof env.VITE_XRAY_SOURCE_COMMIT === "string" ? env.VITE_XRAY_SOURCE_COMMIT : "";
  const changed = typeof env.VITE_XRAY_SOURCE_CHANGED_FILES === "string" && /^\d+$/.test(env.VITE_XRAY_SOURCE_CHANGED_FILES) ? Number(env.VITE_XRAY_SOURCE_CHANGED_FILES) : NaN;
  const diff = typeof env.VITE_XRAY_SOURCE_DIFF_SHA256 === "string" && /^[0-9a-f]{64}$/.test(env.VITE_XRAY_SOURCE_DIFF_SHA256) ? env.VITE_XRAY_SOURCE_DIFF_SHA256 : "";
  if (!/^[0-9a-f]{40}$/.test(commit) || !Number.isInteger(changed)) return { known: false, text: UNKNOWN };
  if (changed === 0) return { known: true, commit, clean: true, text: `Built from commit ${commit.slice(0, 12)}, with no uncommitted changes.`, full: `Commit ${commit}` };
  if (!diff) return { known: false, text: UNKNOWN };
  const files = `${changed} ${changed === 1 ? "file" : "files"}`;
  return { known: true, commit, clean: false, text: `Built from commit ${commit.slice(0, 12)} plus uncommitted changes in ${files} (changes SHA-256 ${diff.slice(0, 12)}).`,
    full: `Commit ${commit}; ${changed} changed ${changed === 1 ? "file" : "files"}; changes SHA-256 ${diff}` };
}

/** This copy's own label, from the variables the build put in. */
export function thisCopySource(): SourceIdentityLabel {
  return describeSourceIdentity({
    VITE_XRAY_SOURCE_COMMIT: import.meta.env.VITE_XRAY_SOURCE_COMMIT,
    VITE_XRAY_SOURCE_CHANGED_FILES: import.meta.env.VITE_XRAY_SOURCE_CHANGED_FILES,
    VITE_XRAY_SOURCE_DIFF_SHA256: import.meta.env.VITE_XRAY_SOURCE_DIFF_SHA256,
  });
}
