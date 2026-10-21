// Commit-pinned verification for E-13. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 49170190054bd15c94fe60ae4450b71ff028554b
// H1 (proof): c80e09945b234c8532605c82b660b0a0d4bdeea1
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["E-13"], h0: "49170190054bd15c94fe60ae4450b71ff028554b", h1: "c80e09945b234c8532605c82b660b0a0d4bdeea1" });
