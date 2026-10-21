// Commit-pinned verification for E-05. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 49170190054bd15c94fe60ae4450b71ff028554b
// H1 (proof): 293bdaf35fa71ae9d18cd7597a460280dd290abd
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["E-05"], h0: "49170190054bd15c94fe60ae4450b71ff028554b", h1: "293bdaf35fa71ae9d18cd7597a460280dd290abd" });
