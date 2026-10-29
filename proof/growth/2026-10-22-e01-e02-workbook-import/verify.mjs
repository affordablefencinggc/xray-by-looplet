// Commit-pinned verification for E-01 and E-02. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 1bd755fa8e23d18fff0485a3edb6a0c008320677
// H1 (proof): f16b935958f85eefa23bae53f81a5f279ad817bf
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["E-01","E-02"], h0: "1bd755fa8e23d18fff0485a3edb6a0c008320677", h1: "f16b935958f85eefa23bae53f81a5f279ad817bf" });
