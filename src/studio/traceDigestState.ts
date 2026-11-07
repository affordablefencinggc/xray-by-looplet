import type { TraceMode } from "./traceRecord.ts";

/**
 * R-08: the digest the trace viewer holds says which trace it is showing (the drawing, the revision and the mode, see traceSceneDigest). It is computed after the viewer renders, so for a
 * moment the viewer is showing a NEW mode or revision while the digest it holds still belongs to the previous one (a viewer that reopens in plan-trace and flips to framing when the framing
 * outcome arrives). A saved view being restored in that moment was judged against the previous mode's digest, found different and refused as "taken of an earlier trace". So the digest is held
 * together with what it was computed for, and is handed on only while that is what the viewer is showing. Pure, so it is tested without a browser.
 */
export type HeldDigest = Readonly<{ digest: string; key: string }>;

/** What a digest is computed for. The revision is written into a string by traceSceneDigest, so it is here too (1 and "1" are the same trace); JSON keeps one part from running into the next. */
export const traceDigestKey = (sourceSha256: string | undefined, revision: string | number | undefined, mode: TraceMode): string => JSON.stringify([sourceSha256 ?? "", String(revision ?? ""), mode]);

/** The held digest, only if it was computed for this key; null while the digest for the current view is still being computed. */
export const digestHeldFor = (held: HeldDigest | null, key: string): string | null => (held && held.key === key ? held.digest : null);
