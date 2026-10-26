// Commit-pinned verification for E-01 and E-02. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): d20664a6b7181727e8cedee41cf3e3a0dd1a139e
// H1 (proof): f93d6f0a6b00e0f73cefc8be95a2f1a5b39cd7a6
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["E-01","E-02"], h0: "d20664a6b7181727e8cedee41cf3e3a0dd1a139e", h1: "f93d6f0a6b00e0f73cefc8be95a2f1a5b39cd7a6" });
