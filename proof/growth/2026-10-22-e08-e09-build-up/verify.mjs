// Commit-pinned verification for E-08 and E-09. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 49170190054bd15c94fe60ae4450b71ff028554b
// H1 (proof): 5f281c3ca5c954e8afa81d26bfda0fc071aa9307
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["E-08","E-09"], h0: "49170190054bd15c94fe60ae4450b71ff028554b", h1: "5f281c3ca5c954e8afa81d26bfda0fc071aa9307" });
