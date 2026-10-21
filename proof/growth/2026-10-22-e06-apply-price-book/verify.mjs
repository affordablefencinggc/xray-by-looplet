// Commit-pinned verification for E-06. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 49170190054bd15c94fe60ae4450b71ff028554b
// H1 (proof): 3a8706917d5728ce77499f067fea36b49e5370b0
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["E-06"], h0: "49170190054bd15c94fe60ae4450b71ff028554b", h1: "3a8706917d5728ce77499f067fea36b49e5370b0" });
