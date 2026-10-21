// Commit-pinned verification for B-14. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 49170190054bd15c94fe60ae4450b71ff028554b
// H1 (proof): 3e972d91d8c97f8a9c907142c7bdb8ee5135403a
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["B-14"], h0: "49170190054bd15c94fe60ae4450b71ff028554b", h1: "3e972d91d8c97f8a9c907142c7bdb8ee5135403a" });
