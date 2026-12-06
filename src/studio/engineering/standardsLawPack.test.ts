import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  AUSTRALIAN_LAW_CLAUSES,
  evaluateDisciplineLawChecks,
} from "./standardsLawPack.ts";

describe("standardsLawPack — Australian Law Verification Gate", () => {
  it("passes roof reference audit when AS 4440 Speedbrace, AS 1684.2 cyclone strap return, birdsmouth <= 1/3 D, top batten, and 50mm crest screws are present", () => {
    const res = evaluateDisciplineLawChecks({
      discipline: "roofs",
      battenProfile: "bluescope-tophat-40mm",
      battenSpacingMm: 900,
      eavesOverhangMm: 450,
      pitchDeg: 22.5,
      hasTopRidgeBatten: true,
      hasDiagonalSpeedbrace: true,
      speedbraceAngleDeg: 38,
      hasCycloneStrapReturnToStud: true,
      birdsmouthNotchPct: 31,
      crestScrewLengthMm: 50,
      hasAnticonBlanket: true,
      hasValley: true,
    });
    assert.equal(res.deterministicVerdict, "pass");
    assert.equal(res.failCount, 0);
    assert.equal(res.passCount, 5);
  });

  it("fails AS 4440:2004 §4.4 when diagonal Speedbrace strapping is omitted", () => {
    const res = evaluateDisciplineLawChecks({
      discipline: "roofs",
      battenProfile: "bluescope-tophat-40mm",
      battenSpacingMm: 900,
      eavesOverhangMm: 450,
      pitchDeg: 22.5,
      hasTopRidgeBatten: true,
      hasDiagonalSpeedbrace: false,
      speedbraceAngleDeg: 38,
      hasCycloneStrapReturnToStud: true,
      birdsmouthNotchPct: 31,
      crestScrewLengthMm: 50,
      hasAnticonBlanket: true,
      hasValley: true,
    });
    assert.equal(res.deterministicVerdict, "fail");
    const brace = res.checks.find((c) => c.clauseId === "AU-AS4440-4.4");
    assert.equal(brace?.status, "fail");
  });

  it("fails AS 1684.2:2021 §9.6 when cyclone strap does not return down to wall stud and fails AS 1562.1 when 20mm screw is used over Anticon", () => {
    const res = evaluateDisciplineLawChecks({
      discipline: "roofs",
      battenProfile: "bluescope-tophat-40mm",
      battenSpacingMm: 900,
      eavesOverhangMm: 450,
      pitchDeg: 22.5,
      hasTopRidgeBatten: true,
      hasDiagonalSpeedbrace: true,
      speedbraceAngleDeg: 38,
      hasCycloneStrapReturnToStud: false,
      birdsmouthNotchPct: 45,
      crestScrewLengthMm: 20,
      hasAnticonBlanket: true,
      hasValley: true,
    });
    assert.equal(res.deterministicVerdict, "fail");
    assert.equal(res.failCount, 3);
  });

  it("flags AS 4678 retaining wall > 1.0 m for RPEQ review and fails when geotextile/cover missing", () => {
    const ok = evaluateDisciplineLawChecks({
      discipline: "civil",
      retainedHeightM: 2.2,
      earthFaceCoverMm: 50,
      hasGeotextileWrap: true,
      hasAgPipeAndWeepholes: true,
      weepholeSpacingMm: 1500,
    });
    assert.equal(ok.deterministicVerdict, "review-required");
    assert.equal(ok.failCount, 0);

    const bad = evaluateDisciplineLawChecks({
      discipline: "civil",
      retainedHeightM: 2.2,
      earthFaceCoverMm: 25,
      hasGeotextileWrap: false,
      hasAgPipeAndWeepholes: true,
      weepholeSpacingMm: 2400,
    });
    assert.equal(bad.deterministicVerdict, "fail");
  });

  it("includes exact edition + AU jurisdiction on every bundled law clause", () => {
    assert.ok(AUSTRALIAN_LAW_CLAUSES.length >= 10);
    for (const c of AUSTRALIAN_LAW_CLAUSES) {
      assert.equal(c.jurisdiction, "AU");
      assert.match(c.standard, /\bAU\b/);
    }
  });
});
