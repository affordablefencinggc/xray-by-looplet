import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  AUSTRALIAN_LAW_CLAUSES,
  NZ_LAW_CLAUSES,
  getLawClauses,
  evaluateDisciplineLawChecks,
} from "./standardsLawPack.ts";

describe("standardsLawPack — Australian & New Zealand Law Verification Gate", () => {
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
    assert.equal(res.jurisdiction, "AU");
    assert.equal(res.deterministicVerdict, "pass");
    assert.equal(res.failCount, 0);
    assert.equal(res.passCount, 5);
    assert.equal(res.checks.length, 5);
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

  it("evaluates New Zealand roof checks against NZS 3604:2011, MRM COP, and NZBC E2/AS1 without AU codes", () => {
    const res = evaluateDisciplineLawChecks({
      discipline: "roofs",
      jurisdiction: "NZ",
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
    assert.equal(res.jurisdiction, "NZ");
    assert.equal(res.packVersion, "xray-nz-law-pack/2026.1");
    assert.equal(res.deterministicVerdict, "pass");
    assert.equal(res.passCount, 5);
    const joined = JSON.stringify(res);
    assert.doesNotMatch(joined, /\b(NCC|AS 4055|AS 1684|AS 4440|AS 1562\.1)\b/);
    assert.match(joined, /NZS 3604:2011/);
    assert.match(joined, /NZBC E2\/AS1/);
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

  it("evaluates commercial (J·W·O) checks in both AU and NZ and flags blended Module D", () => {
    const auPass = evaluateDisciplineLawChecks({
      discipline: "commercial",
      jurisdiction: "AU",
      activeModule: "J",
      spi: 1.02,
      cpi: 0.98,
      moduleDExcluded: true,
      cobieAssetCount: 12,
    });
    assert.equal(auPass.deterministicVerdict, "pass");
    assert.equal(auPass.passCount, 3);

    const nzFail = evaluateDisciplineLawChecks({
      discipline: "commercial",
      jurisdiction: "NZ",
      activeModule: "W",
      spi: 0.95,
      cpi: 0.96,
      moduleDExcluded: false,
      cobieAssetCount: 8,
    });
    assert.equal(nzFail.deterministicVerdict, "fail");
    assert.equal(nzFail.failCount, 1);
  });

  it("evaluates High-Rise (> 25 m) checks in AU (NCC Vol 1) and NZ (NZBC C/AS2) and fails when sprinklers omitted", () => {
    const auReview = evaluateDisciplineLawChecks({
      discipline: "highrise",
      jurisdiction: "AU",
      storeys: 10,
      effectiveHeightM: 32.5,
      hasSprinklers: true,
      hasDualFireStairs: true,
      spandrelMm: 950,
      driftDenominator: 610,
    });
    assert.equal(auReview.deterministicVerdict, "review-required");
    assert.equal(auReview.failCount, 0);
    assert.doesNotMatch(JSON.stringify(auReview), /(?:^|[^/-])\b(NZBC|NZS)\b/);

    const auNoSprinkler = evaluateDisciplineLawChecks({
      discipline: "highrise",
      jurisdiction: "AU",
      storeys: 10,
      effectiveHeightM: 32.5,
      hasSprinklers: false,
      hasDualFireStairs: true,
      spandrelMm: 950,
      driftDenominator: 610,
    });
    assert.equal(auNoSprinkler.deterministicVerdict, "fail");
    assert.equal(auNoSprinkler.checks.find((c) => c.clauseId === "AU-NCC-V1-E1.5")?.status, "fail");

    const nzNoSprinkler = evaluateDisciplineLawChecks({
      discipline: "highrise",
      jurisdiction: "NZ",
      storeys: 10,
      effectiveHeightM: 32.5,
      hasSprinklers: false,
      hasDualFireStairs: true,
      spandrelMm: 950,
      driftDenominator: 610,
    });
    assert.equal(nzNoSprinkler.deterministicVerdict, "fail");
    assert.equal(nzNoSprinkler.checks.find((c) => c.clauseId === "NZ-NZS4541-SPRINKLER")?.status, "fail");
    assert.doesNotMatch(JSON.stringify(nzNoSprinkler), /\b(NCC|AS 2118|AS 1170\.4)\b/);
  });

  it("includes exact edition + AU jurisdiction on every bundled Australian law clause and strictly separates NZ codes", () => {
    assert.ok(AUSTRALIAN_LAW_CLAUSES.length >= 10);
    for (const c of AUSTRALIAN_LAW_CLAUSES) {
      assert.equal(c.jurisdiction, "AU");
      assert.match(c.standard, /\bAU\b/);
      const text = `${c.standard} ${c.title} ${c.summary} ${c.authorityNote ?? ""}`;
      assert.doesNotMatch(text, /(?:^|[^/])\b(NZBC|NZS)\b/);
    }
  });

  it("includes exact edition + NZ/AU-NZ jurisdiction on every bundled New Zealand law clause and strictly excludes AU-only codes", () => {
    assert.ok(NZ_LAW_CLAUSES.length >= 11);
    for (const c of NZ_LAW_CLAUSES) {
      assert.equal(c.jurisdiction, "NZ");
      assert.match(c.standard, /\b(NZ|AU\/NZ)\b/);
      const text = `${c.standard} ${c.title} ${c.summary} ${c.authorityNote ?? ""}`;
      assert.doesNotMatch(
        text,
        /\b(NCC|ABCB|AS 4055|AS 1684|AS 4440|AS 4678|AS 1170\.4|AS 3600|AS 4100|AS 1562\.1|SA HB 39|AS\/NZS 3008\.1\.1)\b/,
      );
    }
    assert.equal(getLawClauses("roofs", "AU").length, 5);
    assert.equal(getLawClauses("roofs", "NZ").length, 5);
    assert.equal(getLawClauses("commercial", "NZ").length, 1);
  });
});
