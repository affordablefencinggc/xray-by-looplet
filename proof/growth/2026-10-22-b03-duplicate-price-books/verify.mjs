// Commit-pinned verification for B-03. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 49170190054bd15c94fe60ae4450b71ff028554b
// H1 (proof): 98354bc1c405b7272cbd32eeb374690d8216931d
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["B-03"], h0: "49170190054bd15c94fe60ae4450b71ff028554b", h1: "98354bc1c405b7272cbd32eeb374690d8216931d" });
