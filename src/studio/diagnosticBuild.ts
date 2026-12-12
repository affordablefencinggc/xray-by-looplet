import { buildIdentityLabel, type BuildIdentity } from "./supportReport.ts";

/** The release ID identifies a package. A local preview may only have a source commit. */
export function diagnosticBuild(build: BuildIdentity) {
  const detail = buildIdentityLabel(build);
  if (build.development) return { id: "development", label: "Development", detail };
  if (build.releaseId) return { id: build.releaseId, label: `Build ${build.releaseId}`, detail };
  if (build.commit) {
    const id = build.commit.slice(0, 12);
    return { id, label: `Commit ${id}${build.changedFiles ? " + edits" : ""}`, detail };
  }
  return { id: "unknown", label: detail, detail };
}
