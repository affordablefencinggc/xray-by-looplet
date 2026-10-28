// Commit-pinned verification for R-01. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 7c4fd672b4738d453bdad229c18bac98f826bdd5
// H1 (proof): f98598670147a0b6eb267b1e5415ca9bd3994616
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["R-01"], h0: "7c4fd672b4738d453bdad229c18bac98f826bdd5", h1: "f98598670147a0b6eb267b1e5415ca9bd3994616" });
