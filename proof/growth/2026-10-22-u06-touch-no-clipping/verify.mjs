// Commit-pinned verification for U-06. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 0a6cd146e4b16b4360449a9775497e37553278bc
// H1 (proof): b7400902c5395852900353cfdd8f0a3ef5811907
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["U-06"], h0: "0a6cd146e4b16b4360449a9775497e37553278bc", h1: "b7400902c5395852900353cfdd8f0a3ef5811907" });
