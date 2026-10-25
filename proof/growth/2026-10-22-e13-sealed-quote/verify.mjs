// Commit-pinned verification for E-13. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): f4834a6f34ef0fb4c4d051e83f19cf5a9ae8b396
// H1 (proof): 05037db9fef1a8a808e856cb7ef815a7ba4b5798
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["E-13"], h0: "f4834a6f34ef0fb4c4d051e83f19cf5a9ae8b396", h1: "05037db9fef1a8a808e856cb7ef815a7ba4b5798" });
