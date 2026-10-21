// Commit-pinned verification for B-08. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 49170190054bd15c94fe60ae4450b71ff028554b
// H1 (proof): a83cc030576a15c694db077edcffe54c2e4a6486
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["B-08"], h0: "49170190054bd15c94fe60ae4450b71ff028554b", h1: "a83cc030576a15c694db077edcffe54c2e4a6486" });
