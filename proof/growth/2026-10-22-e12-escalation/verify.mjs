// Commit-pinned verification for E-12. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 49170190054bd15c94fe60ae4450b71ff028554b
// H1 (proof): 15f784541a9b8f28bbe14f0af9a6c4dd812aa112
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["E-12"], h0: "49170190054bd15c94fe60ae4450b71ff028554b", h1: "15f784541a9b8f28bbe14f0af9a6c4dd812aa112" });
