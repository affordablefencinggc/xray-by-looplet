// Commit-pinned verification for E-08. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 49170190054bd15c94fe60ae4450b71ff028554b
// H1 (proof): b15ab6d8de928b3588677d499e6b7bd58d8cd2e7
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["E-08"], h0: "49170190054bd15c94fe60ae4450b71ff028554b", h1: "b15ab6d8de928b3588677d499e6b7bd58d8cd2e7" });
