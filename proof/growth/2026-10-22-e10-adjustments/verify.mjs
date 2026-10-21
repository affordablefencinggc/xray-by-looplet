// Commit-pinned verification for E-10. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 49170190054bd15c94fe60ae4450b71ff028554b
// H1 (proof): 994c87c516f40f67af9df1c47684a0c2959b9ab0
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["E-10"], h0: "49170190054bd15c94fe60ae4450b71ff028554b", h1: "994c87c516f40f67af9df1c47684a0c2959b9ab0" });
