import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { digestHeldFor, traceDigestKey, type HeldDigest } from "./traceDigestState.ts";
import { traceRestoreAction, traceSceneDigest, traceSceneId, type TraceBinding, type TraceMode } from "./traceRecord.ts";
import type { ModelViewSnapshot } from "./modelViewSnapshot.ts";

// R-08: a saved view of the generated wall framing was refused as "taken of an earlier trace" in the same session. The viewer reopens in plan-trace (the framing is not computed yet),
// then flips to framing when the outcome arrives; in the commit where the mode flipped, its restore effect still held the PREVIOUS mode's digest and handed it to traceRestoreAction,
// which said stale and cleared the pending record 120 ms before the right digest arrived. The digest the viewer holds is now tied to what it was computed for.
const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");
const SHA = "b".repeat(64);
const binding: TraceBinding = { projectId: "job-1", documentId: "doc-1", sourceSha256: SHA };
const pendingFor = (mode: TraceMode, sceneSha256: string) => ({ schema: "xray.model-view/v5", projectId: binding.projectId, documentId: binding.documentId, sourceSha256: SHA, sceneId: traceSceneId(mode), sceneSha256 }) as unknown as ModelViewSnapshot;
const held = async (mode: TraceMode, revision: string | number | undefined, sha = SHA): Promise<HeldDigest> => ({ digest: await traceSceneDigest(sha, revision, mode), key: traceDigestKey(sha, revision, mode) });

test("the key names what a digest was computed for: the drawing, the revision and the mode, and nothing is confusable with anything else", () => {
  const a = traceDigestKey(SHA, "1:705:framed", "framing");
  assert.equal(a, traceDigestKey(SHA, "1:705:framed", "framing"));
  assert.notEqual(a, traceDigestKey("c".repeat(64), "1:705:framed", "framing"), "another drawing");
  assert.notEqual(a, traceDigestKey(SHA, "1:0:framed", "framing"), "another revision");
  assert.notEqual(a, traceDigestKey(SHA, "1:705:framed", "plan-trace"), "another mode");
  assert.equal(traceDigestKey(SHA, 1, "plan-trace"), traceDigestKey(SHA, "1", "plan-trace"), "traceSceneDigest writes the revision into a string, so 1 and '1' are the same trace");
  assert.equal(traceDigestKey(SHA, undefined, "components"), traceDigestKey(SHA, "", "components"), "no revision is the empty revision, as in the digest");
  assert.notEqual(traceDigestKey("a:b", "c", "framing"), traceDigestKey("a", "b:c", "framing"), "a separator inside a part cannot make two keys alike");
});

test("a held digest is handed on only for the key it was computed for", async () => {
  const framing = await held("framing", "1:705:framed");
  assert.equal(digestHeldFor(framing, traceDigestKey(SHA, "1:705:framed", "framing")), framing.digest);
  assert.equal(digestHeldFor(null, traceDigestKey(SHA, "1:705:framed", "framing")), null, "nothing held");
  assert.equal(digestHeldFor(framing, traceDigestKey(SHA, "1:705:framed", "plan-trace")), null, "held for framing, asked for plan-trace");
  assert.equal(digestHeldFor(framing, traceDigestKey(SHA, "1:704:framed", "framing")), null, "held for another revision");
  assert.equal(digestHeldFor(framing, traceDigestKey("c".repeat(64), "1:705:framed", "framing")), null, "held for another drawing");
});

test("the reported case: a framed record, the viewer reopens in plan-trace and then flips to framing; the record is waited for, then applied", async () => {
  const framedDigest = (await held("framing", "1:705:framed")).digest;
  const pending = pendingFor("framing", framedDigest);
  const keyFraming = traceDigestKey(SHA, "1:705:framed", "framing");
  const plainHeld = await held("plan-trace", "1:0:framed"); // what the viewer holds while it is still showing the unframed trace
  // while it shows the plain trace, a framed record is not for this view yet
  assert.equal(traceRestoreAction(pending, binding, "plan-trace", digestHeldFor(plainHeld, traceDigestKey(SHA, "1:0:framed", "plan-trace"))), "wait");
  // the commit where the mode has flipped and the held digest is still the plain trace's
  assert.equal(traceRestoreAction(pending, binding, "framing", plainHeld.digest), "stale", "the digest of the previous mode handed straight on is what refused the record");
  assert.equal(traceRestoreAction(pending, binding, "framing", digestHeldFor(plainHeld, keyFraming)), "wait", "tied to its key it is not handed on, so the record waits");
  // the digest for the framed trace arrives
  assert.equal(traceRestoreAction(pending, binding, "framing", digestHeldFor(await held("framing", "1:705:framed"), keyFraming)), "apply");
});

test("a record of another trace is still refused: another revision, another drawing, another mode's record", async () => {
  const keyFraming = traceDigestKey(SHA, "1:705:framed", "framing");
  const nowHeld = await held("framing", "1:705:framed");
  const earlierTrace = pendingFor("framing", (await held("framing", "1:700:framed")).digest); // the framing came out differently since
  assert.equal(traceRestoreAction(earlierTrace, binding, "framing", digestHeldFor(nowHeld, keyFraming)), "stale");
  const otherDrawing = { ...pendingFor("framing", nowHeld.digest), sourceSha256: "c".repeat(64) } as ModelViewSnapshot;
  assert.equal(traceRestoreAction(otherDrawing, binding, "framing", digestHeldFor(nowHeld, keyFraming)), "ignore", "a record of another drawing is not for this viewer at all");
  const plainRecord = pendingFor("plan-trace", (await held("plan-trace", "1:0:framed")).digest);
  assert.equal(traceRestoreAction(plainRecord, binding, "framing", digestHeldFor(nowHeld, keyFraming)), "wait", "a plain-trace record waits for the plain trace and is never applied to the framed one");
});

test("the plain plan trace, which never flips, restores as before", async () => {
  const keyPlain = traceDigestKey(SHA, "1:0:framed", "plan-trace");
  const nowHeld = await held("plan-trace", "1:0:framed");
  assert.equal(traceRestoreAction(pendingFor("plan-trace", nowHeld.digest), binding, "plan-trace", digestHeldFor(null, keyPlain)), "wait", "the digest is not ready yet");
  assert.equal(traceRestoreAction(pendingFor("plan-trace", nowHeld.digest), binding, "plan-trace", digestHeldFor(nowHeld, keyPlain)), "apply");
});

test("the viewer holds the digest with its key and hands the restore effect and the review controls only the digest of the view they are showing", () => {
  const viewer = read("./SourceModelViewer.tsx");
  assert.match(viewer, /from "\.\/traceDigestState\.ts"/);
  assert.doesNotMatch(viewer, /\[sceneDigest, setSceneDigest\] = useState/, "the digest is not a bare state value any more");
  assert.match(viewer, /const sceneDigest = digestHeldFor\(digestHeld, traceDigestKey\(binding\?\.sourceSha256, recordRevision, traceMode\)\)/);
  assert.match(viewer, /setDigestHeld\(\{ digest, key: forKey \}\)/);
  assert.match(viewer, /traceRestoreAction\(pending, binding, traceMode, sceneDigest\)/);
  assert.match(viewer, /\{model && binding && sceneDigest && <ModelReviewControls/);
});
