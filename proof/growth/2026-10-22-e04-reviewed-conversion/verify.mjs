// Commit-pinned verification for E-04. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 49170190054bd15c94fe60ae4450b71ff028554b
// H1 (proof): 5dfaa9be7bfcc5983252f23379de684e6ad45a0b
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["E-04"], h0: "49170190054bd15c94fe60ae4450b71ff028554b", h1: "5dfaa9be7bfcc5983252f23379de684e6ad45a0b" });
